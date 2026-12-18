# ZDT Flow: hero art explorer

Internal tools for choosing the generative background of the zionstand.com hero. Nothing in this folder is deployed.

- `zdt-flow.js`: the algorithm. Dependency free, one seeded generator, shared by the explorer and the live hero.
- `viewer.html`: the explorer, built from the `algorithmic-art` skill template (p5.js loaded from cdnjs). Seed navigation, live controls for line count, speed, turbulence, streams, accent share, weight, cursor push and text protection, colour pickers, frame sizes (desktop, tablet, phone), pause, PNG download.
- `hero-preview.html`: the real homepage hero text over the artwork, using the site's own CSS and fonts, with the explorer's current settings.
- `PHILOSOPHY.md`: the written philosophy the algorithm expresses.

## Run it

From the repository root:

```bash
python3 -m http.server 8123
```

Then open `http://localhost:8123/tools/hero-art/viewer.html`. Pick a seed, then press "Open hero preview" to see it behind the real headline. The settings travel in the URL hash, so the address bar is the record of your choice.

## Choosing a seed

Tell me the number (for example "seed 42") and any slider values that differ from the defaults. The live hero will embed exactly that, with the lean canvas version of `zdt-flow.js` and no p5.
