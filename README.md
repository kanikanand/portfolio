# Dope

A React and WebGL tool that turns four dopamine states into motion.
The canvas is 1080 × 1350 px. One slider raises the dopamine load through four
states that lead into each other, blending their graphs and motion in between.

1. **Regulated:** at rest. Each stimulus is a stone in water, spreading and settling
2. **Anticipating:** the ring is still there, with subtle bands pulling at its sides
3. **Stacking:** thick and thin bands pile outwards from the core, above and below in turn
4. **Fried:** maxed out. Every layer runs everywhere, and cells split into receptors

The ends are steady and the middle two are unstable.

Spacing and amplitude are artistic choices, not experimental values.

Open `index.html` in a browser to use it. That file is generated, so don't edit
it by hand.

To change the source in `app/`, run:

```bash
npm install
npm run dev
```

Then `npm run build` regenerates `index.html` and `dist/`.

- `app/src/states.js` holds the four graphs and their motion
- `app/src/shaders.js` draws the effect
- `app/src/renderer.js` runs the animation, media textures and exports
- `app/src/settings.js` holds the sliders and the shareable link format
