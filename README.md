# Dope

A React and WebGL tool that turns four dopamine states into motion.
The canvas is 1080 × 1350 px. One slider raises the dopamine load through four
states that lead into each other, blending their graphs and motion in between.

In every state the graph runs up the canvas, and each peak pushes the columns
outwards at its own height. What differs is the distortion around it:

1. **Regulated:** soft waves run up and down from each peak, then it settles
2. **Anticipation:** rows gather at the next peak, then spring open
3. **Stacking:** peaks and rows crowd together towards the top, and layers build up
4. **Fried:** noise runs everywhere, and each hit cuts a weaker band through it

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
