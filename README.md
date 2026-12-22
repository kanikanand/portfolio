# Dope

A React and WebGL tool that turns three dopamine states into motion.
The canvas is 1080 × 1350 px. One slider raises the dopamine load through the
three states, blending their graphs and motion in between.

1. **Regulated:** each stimulus is a stone in water, spreading out and settling
2. **Stacking:** the graph runs up the canvas, so its highs pile up closer and closer
3. **Fried:** every layer of motion runs everywhere, and cells split into receptors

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
