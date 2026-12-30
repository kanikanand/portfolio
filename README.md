# Dopamine

A React and WebGL tool that turns two dopamine states into motion.
The canvas is 1080 × 1350 px. One slider raises the dopamine load from one state
to the other, blending their graphs and motion in between. The loop button drifts there and back once a loop.

The graph is laid out from the centre to the edges and flows outwards at one
steady speed. Nothing pulses: highs and lows show in which parts of the grid are
affected.

1. **Hit:** one extreme high, then straight into emptiness
2. **Stack:** hit upon hit, none of them settled before the next, halfway to Fried
3. **Fried:** every layer runs everywhere, and cells split into receptors

The forms are melted into a height map, and the height picks a colour, which gives
acid contour lines and pools. In Hit that is one outline and one pool over a
smooth wave of near circles. The layers join on the way to Fried.

Save video records the canvas live, changes included, until you press Stop. Left alone
it stops after exactly one loop.
Every frame is then drawn again at 2160 × 2700, 60 a second, so nothing is dropped.

Spacing and amplitude are artistic choices, not experimental values.

Open `index.html` in a browser to use it. That file is generated, so don't edit
it by hand.

To change the source in `app/`, run:

```bash
npm install
npm run dev
```

To use it on a phone, run `npm run phone` and open the Network address it prints on a
phone on the same Wi-Fi. The browser warns about the certificate once.

Then `npm run build` regenerates `index.html` and `dist/`.

- `app/src/states.js` holds the two graphs and their motion
- `app/src/shaders.js` draws the effect
- `app/src/renderer.js` runs the animation, media textures and exports
- `app/src/settings.js` holds the sliders and the shareable link format
