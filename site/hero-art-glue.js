
/* Hero canvas glue: sizes the canvas, runs the loop, and stays quiet when it should. */
(function () {
  "use strict";
  var cv = document.querySelector("canvas[data-hero-art]");
  if (!cv || !window.ZdtFlow || !cv.getContext) return;
  var ctx = cv.getContext("2d");
  if (!ctx) return;
  var hero = cv.parentElement;
  var flow = window.ZdtFlow.create({ seed: parseInt(cv.getAttribute("data-seed"), 10) || 19 });
  var conn = navigator.connection;
  var still = matchMedia("(prefers-reduced-motion: reduce)").matches || !!(conn && conn.saveData);
  var w = 0, h = 0, visible = true, raf = 0, last = 0, sizeRaf = 0;

  function size() {
    sizeRaf = 0;
    var r = hero.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    var nw = Math.round(r.width), nh = Math.round(r.height);
    if (!nw || !nh) return;
    if (nw === w && nh === h) return;
    w = nw; h = nh;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    flow.resize(w, h); flow.update(0); flow.draw(ctx);
  }
  function queueSize() { if (!sizeRaf) sizeRaf = requestAnimationFrame(size); }

  function frame(now) {
    raf = 0;
    if (!visible || document.hidden) return;
    var gap = (now - last) / 1000;
    // Hold to about 40 frames a second: smooth enough for a slow current, kind to phones.
    if (gap < 0.024) { raf = requestAnimationFrame(frame); return; }
    last = now;
    flow.update(Math.min(0.05, gap)); flow.draw(ctx);
    raf = requestAnimationFrame(frame);
  }
  function start() { if (still || raf || !visible || document.hidden) return; last = performance.now(); raf = requestAnimationFrame(frame); }

  function init() {
    size();
    if ("ResizeObserver" in window) new ResizeObserver(queueSize).observe(hero); else window.addEventListener("resize", queueSize);
    if (!still) {
      hero.addEventListener("pointermove", function (e) {
        if (e.pointerType === "touch") return;
        var r = hero.getBoundingClientRect(); flow.pointer(e.clientX - r.left, e.clientY - r.top, true);
      });
      hero.addEventListener("pointerleave", function () { flow.pointer(0, 0, false); });
      if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) start(); }).observe(hero);
      document.addEventListener("visibilitychange", start);
      start();
    }
    cv.classList.add("on");
  }
  // Start after the page has painted so the headline and buttons are never waiting on the art.
  if (document.readyState === "complete") init(); else window.addEventListener("load", init, { once: true });
})();
