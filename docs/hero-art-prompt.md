# Hero art prompt for zionstand.com

Use the algorithmic-art skill (installed at `.claude/skills/algorithmic-art`). Create an original generative background for the zionstand.com homepage hero.

**Concept: complexity resolving into order.** Thousands of thin lines start as a tangled, turbulent field on the left and settle into clean, parallel streams toward the right, the way Zionstand turns a business's scattered tools and processes into one working system. The field is driven by layered noise whose turbulence falls off across the width. A small share of lines, about 3 to 5 percent, run in the brand red and carry through to the right edge as the "impact". The lines should gently bend away from the mouse cursor and ease back when it leaves.

**Palette (site tokens):** ink `#0b0c10` background, paper `#f5f4f0` lines at low opacity, red `#c0141f` for the accent lines. No gradients, no glow, no blur, no extra colours.

**Seeded and repeatable:** one seeded random generator, so the same seed always gives the same artwork, including the noise field.

**Explorer first:** build a standalone explorer page (`tools/hero-art/viewer.html`, not deployed to the site) with live controls for seed, speed, line count, turbulence and the accent-line share, plus the skill's seed and download actions. The explorer may keep the skill's template styling. I will pick a seed from it.

**Then embed:** once I name a seed, write a lean, dependency-free canvas version (no p5 on the live site) and place it full-width behind the hero in `site/pages/index.html`, with its code in `site/static/assets/`.

**Hard requirements for the embed**
- The headline, lead text and both buttons must stay perfectly readable: lines near the text column are capped at low opacity, and measured text contrast is at least 4.5:1 against the busiest part of the canvas.
- The page must not move or flash: the canvas is absolutely positioned, the hero text paints first, and the canvas starts after load. CLS stays 0.
- Phones: fewer lines (about a third), device pixel ratio capped at 2, and touch drag does not scroll-jack.
- Pause when the hero is off screen or the tab is hidden. With "reduce motion" on, draw one still frame and do not animate.
- Keep the first screen light: the script stays under about 8 KB gzipped, with no new network requests.
- Obey the existing site CSP (scripts from self only) and the design-taste rules already used on this site: no decorative glow, no extra labels.

**Test in the browser before declaring completion:** screenshots at 1440, 1024, 768 and 390 px; headline contrast measured; no horizontal overflow; no console errors; reduced-motion still frame; frame rate steady on a throttled CPU; cursor bend visible; the same seed gives an identical screenshot twice.
