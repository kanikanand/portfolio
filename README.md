# Dope

A React and WebGL tool that turns four dopamine states into motion.
The canvas is 1080 × 1350 px. One slider raises the dopamine load through four
states that lead into each other, blending their graphs and motion in between.

The graph is laid out from the centre to the edges and flows outwards at one
steady speed. Nothing pulses: highs and lows show in which parts of the grid are
affected.

Each state is made out of the one before it:

1. **Regulated:** one slow swell sends out a thick ring, then thinner ones, then calm
2. **Anticipating:** a sharp spike does the same faster, then drops below baseline
3. **Stacking:** highs come sooner and sooner, and every drop is deeper
4. **Fried:** vertical bands cut through the same pile

Dark forms fuse with their dark neighbours like drops of liquid, while the light
forms stay separate. The Fuse darks slider sets how far.

The pace builds too. Anticipating runs at the pace of Regulated with surges,
Stacking holds the pace of those surges and stutters up to that of Fried.

On this branch the forms are melted into a height map and the height picks a colour,
which gives acid contour lines and pools. The colour layers build up with the
states: Regulated has one line and one solid pool, and Fried has the full sequence.
The Acid slider blends it with the plain picture.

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
