# Dope

A React and WebGL tool that turns two dopamine states into motion.
The canvas is 1080 × 1350 px. One slider raises the dopamine load from one state
to the other, blending their graphs and motion in between.

The graph is laid out from the centre to the edges and flows outwards at one
steady speed. Nothing pulses: highs and lows show in which parts of the grid are
affected.

1. **Regulated:** one slow swell sends out a thick ring, then thinner ones, then calm
2. **Fried:** every layer runs everywhere, and cells split into receptors

Dark forms fuse with their dark neighbours like drops of liquid, while the light
forms stay separate. The Fuse darks slider sets how far.

The forms are then melted into a height map, and the height picks a colour, which
gives acid contour lines and pools. In Regulated that is one outline and one pool over
a smooth wave of near circles. The layers join on the way to Fried. The Acid slider
blends it with the plain picture.

Spacing and amplitude are artistic choices, not experimental values.

Open `index.html` in a browser to use it. That file is generated, so don't edit
it by hand.

To change the source in `app/`, run:

```bash
npm install
npm run dev
```

Then `npm run build` regenerates `index.html` and `dist/`.

- `app/src/states.js` holds the two graphs and their motion
- `app/src/shaders.js` draws the effect
- `app/src/renderer.js` runs the animation, media textures and exports
- `app/src/settings.js` holds the sliders and the shareable link format
