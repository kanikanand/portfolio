# Dope

A React and WebGL tool that turns three dopamine states into motion.
The canvas is 1080 × 1350 px. The image is built from up to 12 layers of motion,
and each state decides how its stimuli switch them on.

- **Stacking:** starts simple and symmetrical, and every hit adds a layer that stays
- **Fried:** every layer is on, dots split into receptors, and each hit registers less
- **Grounded:** a spurt wakes a few layers, which then settle back to balance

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
