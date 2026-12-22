# Dope

A React and WebGL tool that turns three dopamine states into motion.
The canvas is 1080 × 1350 px, and each state applies its graph in its own way.

- **Stacking:** the graph runs up the canvas, so its highs pile up closer and closer
- **Fried:** every layer of motion runs everywhere, and dots split into receptors
- **Grounded:** each stimulus is a stone in water, spreading out and settling

Spacing and amplitude are artistic choices, not experimental values.

Open `index.html` in a browser to use it. That file is generated, so don't edit
it by hand.

To change the source in `app/`, run:

```bash
npm install
npm run dev
```

Then `npm run build` regenerates `index.html` and `dist/`.

- `app/src/states.js` holds the three curves
- `app/src/shaders.js` draws the effect
- `app/src/renderer.js` runs the animation, media textures and exports
- `app/src/settings.js` holds the sliders and the shareable link format
