# Orb story prompt, rewritten for Zionstand (ZDT)

Original (Driftwave): a scroll-driven section below the hero with a glowing, liquid 3D orb in Three.js that breathes and morphs per soundscape (Rain, Forest, Deep Space), GSAP ScrollTrigger, text animated in sync, existing colours, type and generative hero untouched, tested at desktop and mobile widths.

## Rewritten prompt

Use the MengTo skills (scroll-world-storytelling in Three.js mode, scroll-3d-scene-tour for pacing, no-ai-design-slop as the quality gate, optimize-web-animations for the performance pass).

Below the generative hero on zionstand.com, replace the "What we do" list with one scroll-driven stage. A liquid black-metal orb, built with Three.js, tells the Zionstand story as it changes form:

1. Opening, "What we do": a turbulent, lumpy mass. This is complexity. Copy: the existing heading and paragraph, unchanged and still editable in the admin.
2. Architecture-as-a-Service: the mass resolves into a paneled, ordered block. Structure replaces noise.
3. DevOps transformation: the block opens into a continuous ring. Delivery becomes a loop.
4. Digital transformation: the ring closes into one calm, resolved sphere.

Rules:
- Keep the existing colours, typography and hero art exactly as they are. Ink background, paper text, one red accent used only as a thin rim light on the orb. No bloom and no outer glow (the site's design rules forbid decorative glow); "premium" comes from the reflections, the restraint and the motion quality.
- The orb breathes slowly at rest. Scroll position drives the morph through GSAP ScrollTrigger, and the four text beats cross-fade and rise in sync with it. Scrolling back reverses everything exactly.
- Native scroll only. Never capture the wheel. The stage is pinned with CSS `position: sticky`, so it is smooth and causes no layout shift.
- One primary action per beat (the existing "See details" links, which stay focusable only while their beat is visible).
- Honest fallbacks: with reduced motion, no JavaScript, no GSAP or no WebGL, the section stays an ordinary dark list in document flow (with a static CSS orb when only WebGL is missing). Nothing is hidden behind the animation.
- Performance: Three.js is bundled locally and loaded only when the section is near the viewport. Device pixel ratio capped at 2. The render loop stops when the stage is off screen or the tab is hidden.
- Before calling it done: test forward, reverse and a fast flick at 1440, 1024, 768 and 390 px wide, check the console is clean, layout shift is 0 and there is no sideways scroll.

## What "feels like $10M" means here

A budget does not buy the feeling; restraint and finish do. The effort went into: one signature moment (this orb) instead of many effects, copy that is real and specific, motion that explains something (complexity resolving into structure), zero layout shift, instant-feeling page changes (cross-document view transitions), self-hosted fonts and scripts, and graceful fallbacks. Things that would need real assets or money, such as custom photography, client case studies with results, and a bespoke logo animation, are not faked.
