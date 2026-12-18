/* Orb story: pins the stage, maps scroll progress to a morph state and to the four text beats.
   Native scroll only (no wheel hijack), fully reversible. Without JS, GSAP, WebGL or with
   reduced motion, the section stays an ordinary dark list in document flow. */
(function () {
  "use strict";
  function init() {
    var root = document.querySelector("[data-orb-story]");
    if (!root) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.gsap || !window.ScrollTrigger) return;
    var gsap = window.gsap, ST = window.ScrollTrigger;
    gsap.registerPlugin(ST);
    ST.config({ ignoreMobileResize: true });

    var stage = root.querySelector(".orb-pin");
    var canvas = root.querySelector(".orb-canvas");
    var beats = [].slice.call(root.querySelectorAll(".beat"));
    var dots = [].slice.call(root.querySelectorAll(".orb-rail i"));
    var nav = document.getElementById("nav");
    var N = beats.length;
    var orb = null, orbState = 0, inView = false, loading = false;

    root.classList.add("is-live");
    function navH() { return nav ? Math.round(nav.getBoundingClientRect().height) : 68; }
    function setNav() { root.style.setProperty("--navh", navH() + "px"); }
    setNav();

    function ss(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
    function stateOf(p) {
      var t = p * (N - 1), i = Math.min(N - 2, Math.floor(t)), f = t - i;
      var e = f < 0.3 ? 0 : f > 0.7 ? 1 : ss(0, 1, (f - 0.3) / 0.4);
      return i + e;
    }

    function apply(p) {
      var s = stateOf(p);
      for (var i = 0; i < N; i++) {
        var d = Math.abs(s - i);
        var o = 1 - ss(0.12, 0.5, d);
        var b = beats[i];
        b.style.opacity = o.toFixed(3);
        b.style.transform = "translate3d(0," + ((i - s) * 36).toFixed(1) + "px,0)";
        b.style.visibility = o < 0.02 ? "hidden" : "visible";
        if (o < 0.5) b.setAttribute("inert", ""); else b.removeAttribute("inert");
        if (dots[i]) dots[i].classList.toggle("on", Math.round(s) === i);
      }
      orbState = s;
      if (orb) orb.setState(s);
    }

    function loadOrb() {
      if (orb || loading) return;
      loading = true;
      var src = root.getAttribute("data-orb-src");
      var el = document.createElement("script");
      el.src = src; el.async = true;
      el.onload = function () {
        try { orb = window.ZdtOrb && window.ZdtOrb.create(canvas); } catch (e) { orb = null; }
        if (!orb) return;
        root.classList.add("has-orb");
        canvas.classList.add("on");
        resize(); orb.setState(orbState);
        if (inView && !document.hidden) orb.start();
      };
      el.onerror = function () { loading = false; };
      document.head.appendChild(el);
    }
    function resize() { if (orb) { var r = stage.getBoundingClientRect(); orb.resize(Math.max(1, r.width), Math.max(1, r.height)); } }

    new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) loadOrb();
      });
    }, { rootMargin: "900px 0px" }).observe(root);
    new IntersectionObserver(function (es) {
      inView = es[0].isIntersecting;
      if (orb) { if (inView && !document.hidden) orb.start(); else orb.stop(); }
    }, { rootMargin: "80px 0px" }).observe(stage);
    document.addEventListener("visibilitychange", function () {
      if (!orb) return;
      if (document.hidden) orb.stop(); else if (inView) orb.start();
    });
    if (window.ResizeObserver) new ResizeObserver(resize).observe(stage);

    // The stage is CSS position:sticky inside a tall section, so the browser pins it on the
    // compositor (no pin-spacer, no jitter, no layout shift). ScrollTrigger only reads progress.
    var trig = ST.create({
      trigger: root,
      start: function () { return "top " + navH(); },
      end: "bottom bottom",
      scrub: true,
      onUpdate: function (self) { apply(self.progress); },
      onRefresh: function (self) { setNav(); apply(self.progress); }
    });
    apply(trig.progress);

    if (window.matchMedia("(hover:hover) and (pointer:fine)").matches) {
      window.addEventListener("pointermove", function (e) {
        if (orb && inView) orb.setPointer((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
      }, { passive: true });
    }
  }
  // Deferred scripts all finish before DOMContentLoaded, so GSAP (loaded later in the page) is ready then.
  if (document.readyState === "complete") init(); else document.addEventListener("DOMContentLoaded", init);
})();
