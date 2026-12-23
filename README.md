# Dope

A React and WebGL tool that turns four dopamine states into motion.
The canvas is 1080 × 1350 px. One slider raises the dopamine load through four
states that lead into each other, blending their graphs and motion in between.

The graph is laid out from the centre to the edges and flows outwards at one
steady speed. Nothing pulses: highs and lows show in which parts of the grid are
affected.

Each state is made out of the one before it:

1. **Regulated:** broad rings that thin out, slow down and fade
2. **Anticipating:** the same rings, disturbed by small bands that dissolve again
3. **Stacking:** the bands no longer dissolve, and pile up all over
4. **Fried:** vertical bands cut through the same pile

Dark forms fuse with their dark neighbours like drops of liquid, while the light
forms stay separate. The Fuse darks slider sets how far.

The pace builds too. Anticipating runs at the pace of Regulated with surges,
Stacking holds the pace of those surges and stutters up to that of Fried.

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
