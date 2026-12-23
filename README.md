# Dope

A React and WebGL tool that turns five dopamine states into motion.
The canvas is 1080 × 1350 px. One slider raises the dopamine load through five
states that lead into each other, blending their graphs and motion in between.

1. **Regulated:** each stimulus is a stone in water, spreading out and settling
2. **Anticipation:** the grid tightens before each reward, then springs open
3. **Stacking:** the graph runs up the canvas, so its highs pile up closer and closer
4. **Fried:** every layer of motion runs everywhere, and cells split into receptors
5. **Crash:** the overload drops out in deeper and deeper dips

Spacing and amplitude are artistic choices, not experimental values.

Open `index.html` in a browser to use it. That file is generated, so don't edit
it by hand.

To change the source in `app/`, run:

```bash
npm install
npm run dev
```

Then `npm run build` regenerates `index.html` and `dist/`.

- `app/src/states.js` holds the five graphs and their motion
- `app/src/shaders.js` draws the effect
- `app/src/renderer.js` runs the animation, media textures and exports
- `app/src/settings.js` holds the sliders and the shareable link format
