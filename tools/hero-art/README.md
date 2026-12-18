# ZDT Flow: hero art explorer

Internal tools for choosing the generative background of the zionstand.com hero. Nothing in this folder is deployed.

- `zdt-flow.js`: the algorithm (the site build also bundles it with `site/hero-art-glue.js` into `assets/hero-art.js`). Dependency free, one seeded generator, shared by the explorer and the live hero.
- `viewer.html`: the explorer, built from the `algorithmic-art` skill template (p5.js loaded from cdnjs). Seed navigation, live controls for line count, speed, turbulence, streams, accent share, weight, cursor push and text protection, colour pickers, frame sizes (desktop, tablet, phone), pause, PNG download.
- `hero-preview.html`: the real homepage hero text over the artwork, using the site's own CSS and fonts, with the explorer's current settings.
- `PHILOSOPHY.md`: the written philosophy the algorithm expresses.

## Run it

From the repository root:

```bash
python3 -m http.server 8123
```

Then open `http://localhost:8123/tools/hero-art/viewer.html`. Pick a seed, then press "Open hero preview" to see it behind the real headline. The settings travel in the URL hash, so the address bar is the record of your choice.

## The live hero

The homepage hero runs seed 19 with the default settings. To change it, edit `data-seed` on the `<canvas data-hero-art>` in `site/pages/index.html`, then build and deploy. The build bundles `zdt-flow.js` and `site/hero-art-glue.js` into `assets/hero-art.js` (about 4 KB gzipped).
