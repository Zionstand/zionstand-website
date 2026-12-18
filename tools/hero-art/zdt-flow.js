/*
 * ZDT FLOW: "Complexity resolving into order"
 * The generative core shared by the explorer (viewer.html) and the live hero.
 * No dependencies. All randomness comes from one seeded generator, so a seed always
 * gives the same artwork. Geometry lives in unit space (0..1) and is scaled to the canvas.
 */
(function (root) {
  "use strict";

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Improved Perlin noise, permutation table shuffled by the seeded generator.
  function makeNoise(rand) {
    const base = new Uint8Array(256);
    for (let i = 0; i < 256; i++) base[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = base[i]; base[i] = base[j]; base[j] = t; }
    const p = new Uint8Array(512);
    for (let i = 0; i < 512; i++) p[i] = base[i & 255];
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const lerp = (a, b, t) => a + (b - a) * t;
    const grad = (h, x, y, z) => {
      h &= 15;
      const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z;
      return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
    };
    return function (x, y, z) {
      const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
      x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
      const u = fade(x), v = fade(y), w = fade(z);
      const A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z, B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
      return lerp(
        lerp(lerp(grad(p[AA], x, y, z), grad(p[BA], x - 1, y, z), u), lerp(grad(p[AB], x, y - 1, z), grad(p[BB], x - 1, y - 1, z), u), v),
        lerp(lerp(grad(p[AA + 1], x, y, z - 1), grad(p[BA + 1], x - 1, y, z - 1), u), lerp(grad(p[AB + 1], x, y - 1, z - 1), grad(p[BB + 1], x - 1, y - 1, z - 1), u), v),
        w
      );
    };
  }

  const DEFAULTS = {
    seed: 7,
    lines: 1100,      // lines on a full desktop canvas
    speed: 0.35,      // how fast the current moves (0 = still)
    turbulence: 1,    // strength of the tangle on the left
    streams: 44,      // parallel lanes the lines settle into
    resolve: 0.72,    // where (0..1 across the width) the tangle is fully resolved
    accent: 4,        // percent of lines drawn in the accent colour
    weight: 1,        // line width in CSS pixels
    spread: 0.6,      // how wide each lane's ribbon of lines is (0..1 of the lane)
    veil: 0.5,        // ink laid over the whole artwork to protect text (0..0.9)
    scrim: 0.3,       // extra ink on the left, where the text sits, fading out by 70% of the width (0..0.9)
    push: 0.6,        // how far lines bend away from the cursor (0..1)
    ink: "#0b0c10",
    paper: "#f5f4f0",
    red: "#c0141f"
  };

  const GW = 80, GH = 45, SEG = 64, PAPER_ALPHA = [0.05, 0.09, 0.15], RED_ALPHA = 0.6;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")";
  }

  function create(opts) {
    const P = Object.assign({}, DEFAULTS, opts || {});
    let w = 1280, h = 720, noise, n = 0, dirty = true;
    let y0, off, cls, pts, grid = new Float32Array(GW * GH);
    let t = 0;
    const ptr = { x: 0, y: 0, tx: 0, ty: 0, on: 0, ton: 0 };

    function effectiveLines() { return Math.max(60, Math.round(P.lines * Math.min(1, Math.max(0.33, w / 1440)))); }

    function build() {
      const rand = mulberry32((P.seed * 2654435761) >>> 0);
      noise = makeNoise(mulberry32((P.seed * 40503 + 17) >>> 0));
      n = effectiveLines();
      y0 = new Float32Array(n); off = new Float32Array(n); cls = new Uint8Array(n);
      pts = new Float32Array(n * (SEG + 1) * 2);
      for (let i = 0; i < n; i++) {
        y0[i] = -0.2 + 1.4 * (i + rand()) / n;
        off[i] = rand() - 0.5;
        const r = rand();
        cls[i] = r * 100 < P.accent ? 3 : r < 0.45 ? 0 : r < 0.8 ? 1 : 2;
      }
      dirty = false;
    }

    const turb = (x) => Math.pow(1 - smooth(0.02, Math.max(0.1, P.resolve), x), 1.2);

    function field() {
      const aspect = w / h, z = t * 0.25;
      for (let j = 0; j < GH; j++) {
        for (let i = 0; i < GW; i++) {
          const x = i / (GW - 1), y = j / (GH - 1);
          const fx = x * aspect * 2.5, fy = y * 2.5;
          const nv = noise(fx, fy, z) * 0.65 + noise(fx * 2.1 + 7.3, fy * 2.1 - 3.1, z * 1.4) * 0.35;
          const theta = nv * (1.4 * turb(x) * P.turbulence + 0.06);
          grid[j * GW + i] = Math.tan(theta);
        }
      }
    }

    function sample(x, y) {
      let gx = Math.min(GW - 1.001, Math.max(0, x * (GW - 1))), gy = Math.min(GH - 1.001, Math.max(0, y * (GH - 1)));
      const i = gx | 0, j = gy | 0, fx = gx - i, fy = gy - j, k = j * GW + i;
      return (grid[k] * (1 - fx) + grid[k + 1] * fx) * (1 - fy) + (grid[k + GW] * (1 - fx) + grid[k + GW + 1] * fx) * fy;
    }

    function trace() {
      const aspect = w / h, L = Math.max(1, P.streams | 0), lane = 1 / L, dx = 1.06 / SEG;
      for (let i = 0; i < n; i++) {
        let x = -0.03, y = y0[i];
        let o = i * (SEG + 1) * 2;
        pts[o++] = x; pts[o++] = y;
        for (let s = 0; s < SEG; s++) {
          y += sample(Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))) * dx * aspect;
          x += dx;
          const calm = 1 - turb(x);
          if (calm > 0) {
            const c = (Math.floor(y * L) + 0.5) * lane + off[i] * lane * P.spread;
            y += (c - y) * Math.min(1, 9 * calm * calm * dx);
          }
          pts[o++] = x; pts[o++] = y;
        }
      }
    }

    function rebuildIfNeeded() { if (dirty) build(); }

    return {
      params: P,
      set(next) {
        for (const k in next) {
          if (P[k] !== next[k]) {
            P[k] = next[k];
            if (k === "seed") t = 0;
            if (k === "seed" || k === "lines" || k === "accent") dirty = true;
          }
        }
      },
      restart() { t = 0; dirty = true; },
      resize(nw, nh) { w = nw; h = nh; if (n !== effectiveLines()) dirty = true; },
      pointer(x, y, on) { ptr.tx = x; ptr.ty = y; ptr.ton = on ? 1 : 0; if (on && !ptr.on) { ptr.x = x; ptr.y = y; } },
      // dt moves the current; ptrDt (defaults to dt) eases the cursor, so the cursor still responds while paused
      update(dt, ptrDt) {
        rebuildIfNeeded();
        t += dt * P.speed;
        const k = 1 - Math.pow(0.001, ptrDt === undefined ? dt : ptrDt);
        ptr.x += (ptr.tx - ptr.x) * k; ptr.y += (ptr.ty - ptr.y) * k; ptr.on += (ptr.ton - ptr.on) * k;
        field(); trace();
      },
      get linesDrawn() { return n; },
      draw(ctx) {
        rebuildIfNeeded();
        ctx.save();
        ctx.fillStyle = P.ink; ctx.fillRect(0, 0, w, h);
        ctx.lineWidth = P.weight; ctx.lineJoin = "round"; ctx.lineCap = "round";
        const R = Math.min(w, h) * 0.22, strength = P.push * R * 0.55 * ptr.on, px = ptr.x, py = ptr.y;
        for (let c = 0; c < 4; c++) {
          ctx.strokeStyle = c === 3 ? rgba(P.red, RED_ALPHA) : rgba(P.paper, PAPER_ALPHA[c]);
          ctx.beginPath();
          for (let i = 0; i < n; i++) {
            if (cls[i] !== c) continue;
            let o = i * (SEG + 1) * 2;
            for (let s = 0; s <= SEG; s++, o += 2) {
              let X = pts[o] * w, Y = pts[o + 1] * h;
              if (strength > 0.01) {
                const ddx = X - px, ddy = Y - py, d = Math.hypot(ddx, ddy);
                if (d < R && d > 0.001) { const f = 1 - d / R, e = f * f * (3 - 2 * f) * strength / d; X += ddx * e; Y += ddy * e; }
              }
              if (s === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
            }
          }
          ctx.stroke();
        }
        if (P.veil > 0) { ctx.fillStyle = rgba(P.ink, P.veil); ctx.fillRect(0, 0, w, h); }
        if (P.scrim > 0) {
          const g = ctx.createLinearGradient(0, 0, w * 0.7, 0);
          g.addColorStop(0, rgba(P.ink, P.scrim)); g.addColorStop(0.55, rgba(P.ink, P.scrim * 0.6)); g.addColorStop(1, rgba(P.ink, 0));
          ctx.fillStyle = g; ctx.fillRect(0, 0, w * 0.7, h);
        }
        ctx.restore();
      }
    };
  }

  root.ZdtFlow = { create, DEFAULTS, mulberry32 };
})(typeof window !== "undefined" ? window : globalThis);
