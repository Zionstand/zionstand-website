// ZDT orb: a liquid-metal object that morphs between four forms as the page scrolls.
// Bundled with three.js (tree-shaken) into assets/orb-three.js and loaded only when the section is near the viewport.
import { WebGLRenderer, Scene, PerspectiveCamera, SphereGeometry, ShaderMaterial, Mesh, Color, Vector3 } from "three";

const VERT = /* glsl */ `
uniform float uState;
uniform float uTime;
uniform float uLiquid;
varying vec3 vN;
varying vec3 vW;
const float PI = 3.141592653589793;

vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}

// Four forms, all parametrised by the same (u,v) so they can morph into each other.
// 0 and 3: sphere. 1: engineered superellipsoid. 2: continuous loop (torus).
vec3 shape(int k, vec2 uv){
  float th = uv.x * 2.0 * PI;
  if (k == 2) {
    float ph = -uv.y * 2.0 * PI;
    float ring = 0.74 + 0.30 * cos(ph);
    return vec3(ring * cos(th), 0.30 * sin(ph), ring * sin(th));
  }
  float ph = uv.y * PI;
  vec3 d = vec3(sin(ph) * cos(th), cos(ph), sin(ph) * sin(th));
  if (k == 1) {
    vec3 a = pow(abs(d), vec3(6.0));
    return d * pow(a.x + a.y + a.z, -1.0 / 6.0) * 0.80;
  }
  return d;
}

vec3 base(vec2 uv){
  float i = floor(uState);
  float f = uState - i;
  int a = int(i);
  int b = int(min(i + 1.0, 3.0));
  return mix(shape(a, uv), shape(b, uv), f);
}

vec3 surf(vec2 uv){
  vec3 p = base(uv);
  float e = 0.002;
  vec3 pu = base(uv + vec2(e, 0.0)) - p;
  vec3 pv = base(uv + vec2(0.0, e)) - p;
  vec3 n = cross(pu, pv);
  float l = length(n);
  n = l > 1e-9 ? n / l : normalize(p);
  float t = uTime * 0.14;
  float nz = snoise(p * 1.35 + vec3(0.0, t, t * 0.6)) * 0.55 + snoise(p * 2.7 - vec3(t * 0.8, 0.0, t)) * 0.22;
  p += n * nz * uLiquid * 0.30;
  // fine panel seams while the form is the engineered one
  float w1 = 1.0 - clamp(abs(uState - 1.0), 0.0, 1.0);
  float du = abs(fract(uv.x * 8.0 + 0.5) - 0.5);
  float dv = abs(fract(uv.y * 6.0 + 0.5) - 0.5);
  float groove = 1.0 - smoothstep(0.0, 0.035, min(du, dv));
  p -= n * groove * 0.022 * w1;
  return p;
}

void main(){
  vec2 uv2 = vec2(uv.x, clamp(uv.y, 0.004, 0.996));
  float e = 0.003;
  vec3 p = surf(uv2);
  vec3 pu = surf(uv2 + vec2(e, 0.0)) - p;
  vec3 pv = surf(uv2 + vec2(0.0, e)) - p;
  vec3 n = normalize(cross(pu, pv));
  p *= 1.0 + 0.02 * sin(uTime * 0.9);
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vW = wp.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FRAG = /* glsl */ `
uniform vec3 uInk;
uniform vec3 uPaper;
uniform vec3 uRedC;
uniform float uRed;
varying vec3 vN;
varying vec3 vW;
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 R = reflect(-V, N);
  float top = smoothstep(0.1, 0.95, R.y);
  float strip1 = smoothstep(0.07, 0.0, abs(R.x * 0.9 + R.y * 0.25 - 0.35)) * smoothstep(-0.4, 0.4, R.z);
  float strip2 = smoothstep(0.05, 0.0, abs(R.x * 0.8 - R.z * 0.3 + 0.55)) * 0.6;
  float spec = pow(max(dot(R, normalize(vec3(-0.4, 0.7, 0.6))), 0.0), 60.0);
  vec3 col = uInk;
  col += uPaper * (top * 0.34 + strip1 * 0.85 + strip2 * 0.45 + spec * 0.6);
  col += uRedC * fres * uRed * 1.15;
  col *= 0.6 + 0.4 * smoothstep(-1.0, 1.0, N.y);
  gl_FragColor = vec4(col, 1.0);
}
`;

const REDS = [0.55, 0.5, 1.0, 0.8];
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function create(canvas) {
  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) { return null; }
  if (!renderer.getContext()) return null;
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 0, 4.8);
  const geo = new SphereGeometry(1, 192, 144);
  const mat = new ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: {
      uState: { value: 0 }, uTime: { value: 0 }, uLiquid: { value: 1 }, uRed: { value: 0.55 },
      uInk: { value: new Color(0.043, 0.047, 0.063) }, uPaper: { value: new Color(0.96, 0.955, 0.94) }, uRedC: { value: new Color(0.9, 0.08, 0.12) }
    }
  });
  const mesh = new Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);

  let w = 1, h = 1, target = 0, cur = 0, time = 0, raf = 0, last = 0, running = false, disposed = false;
  const px = { x: 0, y: 0, tx: 0, ty: 0 };

  function layout() {
    const aspect = w / h, halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z, halfW = halfH * aspect;
    if (aspect > 1.05) { mesh.position.set(halfW * 0.34, 0, 0); mesh.scale.setScalar(Math.min(0.88, halfH / 1.5)); }
    else { mesh.position.set(0, halfH * 0.34, 0); mesh.scale.setScalar(Math.min(1, halfW / 1.35, halfH / 2.2)); }
  }
  function render() {
    const u = mat.uniforms, i = Math.min(2, Math.floor(cur)), f = cur - i;
    u.uState.value = cur; u.uTime.value = time;
    u.uLiquid.value = cur < 1 ? 1 - 0.86 * ss(0.05, 0.95, cur) : 0.14 - 0.08 * ss(2, 3, cur);
    u.uRed.value = REDS[i] + (REDS[Math.min(3, i + 1)] - REDS[i]) * f;
    mesh.rotation.y = time * 0.1 + cur * 0.55 + px.x * 0.25;
    mesh.rotation.x = Math.sin(time * 0.17) * 0.08 + px.y * 0.15 + 1.05 * ss(1.6, 1.95, cur) * (1 - ss(2.05, 2.4, cur));
    renderer.render(scene, camera);
  }
  function frame(now) {
    raf = 0;
    if (!running || disposed) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    time += dt; cur += (target - cur) * Math.min(1, dt * 7);
    px.x += (px.tx - px.x) * Math.min(1, dt * 3); px.y += (px.ty - px.y) * Math.min(1, dt * 3);
    render();
    raf = requestAnimationFrame(frame);
  }

  return {
    setState(s) { target = s; if (!running) { cur = s; render(); } },
    setPointer(x, y) { px.tx = x; px.ty = y; },
    resize(cw, ch) {
      w = Math.max(1, cw); h = Math.max(1, ch);
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); layout();
      if (!running) render();
    },
    start() { if (running || disposed) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
    stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
    dispose() { disposed = true; running = false; geo.dispose(); mat.dispose(); renderer.dispose(); }
  };
}
