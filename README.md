# Dope

A React and WebGL tool that turns three dopamine states into motion.
Each stimulus starts at the centre of the grid and travels outwards, and the
columns meander in the shape of its response curve.

- **Stacking:** stimuli come faster and faster, and the grid starts to shake
- **Fried:** each response is weaker, and the dots shrink and lose colour
- **Grounded:** varied swells with rest between them, always back to baseline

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
