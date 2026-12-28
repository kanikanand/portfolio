import { STOPS } from "./states.js";

export const CANVAS = { width: 1080, height: 1350 };

// [label, min, max, step]
export const SLIDERS = {
  Effect: {
    distortion: ["Rush", 0, 1, 0.01],      // how far highs push the forms
    complexity: ["Triggers", 0, 1, 0.01],     // how many of the graph's highs count
    spread: ["Frequency", 0.4, 2, 0.05],           // how much of the graph fits on the canvas
    melt: ["Flood", 0, 1, 0.01],                 // how far forms run together
    contours: ["Receptors", 0.4, 3, 0.05],         // how many colour bands the liquid has
    land: ["Baseline", 0, 2, 0.05],                // how strong the slow waves under it are
  },
  Grid: {
    cols: ["Columns", 2, 14, 0.5],
    rows: ["Rows", 4, 24, 0.5],
    pinch: ["Density", 0, 12, 0.1],
    size: ["Shape size", 0.3, 1, 0.01],
    bands: ["Bands", 0.5, 8, 0.1],
    core: ["Centre size", 0, 0.9, 0.01],
    fade: ["Edge fade", 0, 1, 0.01],
  },
};

// One loop takes LOOP seconds at speed 1
export const LOOP = 36;
export const SPEED = ["Speed", 0.2, 3, 0.05];
export const loopSeconds = (s) => LOOP / s.speed;

// In the order the liquid runs through them, from its surface to its depth
export const COLORS = {
  ink: "Backdrop", warm: "Backdrop detail", paper: "Halo", accent: "Outline",
  soft: "Shallow pool", bg: "Deep pool", spark: "Pool detail",
};

const palette = (ink, warm, paper, accent, soft, bg, spark) => ({ ink, warm, paper, accent, soft, bg, spark });

// Every palette draws on these, so a pink or a brown is the same one everywhere
const black = "#1c1314", plum = "#382d43", darkBrown = "#502b15";
const brown = "#8d714c", olive = "#636057", grey = "#c0b7b7";
const cream = "#eae6cd", mint = "#c9dfca";
const lightPink = "#fb9fbe", hotPink = "#ec4a9e", purple = "#9966cc";
const orange = "#f7603e", amber = "#f9ae51", yellow = "#efe949";
const royal = "#3461bb", sky = "#2bb4d3";

export const PALETTES = {
  Sex: palette(grey, brown, brown, hotPink, plum, black, hotPink),
  Rave: palette(sky, royal, yellow, orange, hotPink, plum, royal),
  Sugar: palette(grey, amber, amber, purple, lightPink, sky, purple),
  Caffeine: palette(mint, cream, cream, olive, mint, darkBrown, olive),
  Doomscroll: palette(brown, orange, orange, royal, hotPink, royal, hotPink),
  Munchies: palette(lightPink, yellow, grey, darkBrown, yellow, royal, darkBrown),
};

// Swaps the two ends of a palette: the backdrop trades places with the pools, and the
// outline stays. Doing it twice brings the original back.
export const inverted = (c) => ({ ink: c.bg, warm: c.spark, paper: c.soft, accent: c.accent, soft: c.paper, bg: c.ink, spark: c.warm });

const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const apart = (a, b) => Math.hypot(...channels(a).map((v, i) => v - channels(b)[i]));

// Regions that touch, and so need different colours for forms to stay visible
const TOUCHING = [["ink", "bg"], ["ink", "accent"], ["accent", "bg"], ["paper", "accent"], ["soft", "accent"], ["ink", "soft"]];

// Deals the colours in use out to other regions. All of them stay in use. Of a few
// random deals it takes the one whose touching regions differ most clearly, up to a
// point, so the result still varies.
export function shuffleShades(s) {
  const keys = Object.keys(COLORS), shades = [...new Set(keys.map((k) => s[k]))];
  const mix = (list) => list.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  let best = null, most = -1;
  for (let i = 0; i < 40; i++) {
    const extra = Array.from({ length: keys.length - shades.length }, () => shades[Math.floor(Math.random() * shades.length)]);
    const dealt = Object.fromEntries(mix([...shades, ...extra]).map((v, k) => [keys[k], v]));
    if (dealt.ink === s.ink && dealt.bg === s.bg) continue;
    const clear = Math.min(90, ...TOUCHING.map(([a, b]) => apart(dealt[a], dealt[b])));
    if (clear > most) [best, most] = [dealt, clear];
  }
  return { ...s, ...best };
}

export const DEFAULTS = {
  load: 0, auto: true,                // auto: the load drifts to fried and back by itself
  melt: 0.35, contours: 1, land: 1,
  distortion: 0.9, complexity: 0.8, spread: 1, speed: 3,
  cols: 5.5, rows: 9, pinch: 4.5, size: 0.97, bands: 2.2, core: 0.5, fade: 0.35,
  invert: false,
  ...PALETTES.Sex,
};

const ALL_SLIDERS = Object.assign({ speed: SPEED }, ...Object.values(SLIDERS));

// Settings live in the URL hash. Anything missing or invalid falls back to the
// default for the chosen load.
export function fromHash(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const wanted = parseFloat(params.get("load"));
  const load = Number.isFinite(wanted) ? Math.min(STOPS.length - 1, Math.max(0, wanted)) : DEFAULTS.load;
  const auto = params.has("auto") ? params.get("auto") === "true" : !params.has("load");
  const s = { ...DEFAULTS, load, auto };
  for (const [key, [, min, max]] of Object.entries(ALL_SLIDERS)) {
    const n = parseFloat(params.get(key));
    if (Number.isFinite(n)) s[key] = Math.min(max, Math.max(min, n));
  }
  for (const key of Object.keys(COLORS)) {
    if (/^[0-9a-f]{6}$/i.test(params.get(key) ?? "")) s[key] = "#" + params.get(key).toLowerCase();
  }
  s.invert = params.get("invert") === "true";
  // Links from before the speed slider have the length of a loop instead
  const loop = parseFloat(params.get("loop"));
  if (loop > 0) s.speed = Math.min(SPEED[2], Math.max(SPEED[1], +(LOOP / loop).toFixed(2)));
  return s;
}

export function toHash(s) {
  return "#" + new URLSearchParams(Object.entries(s).map(([k, v]) => [k, String(v).replace("#", "")]));
}

const between = (min, max, step) => +(min + Math.round((Math.random() * (max - min)) / step) * step).toFixed(2);

// The ranges Shuffle picks from, a little narrower than the sliders
const SHUFFLE = {
  melt: [0, 0.7], contours: [0.7, 1.7], land: [0, 1.5],
  distortion: [0.3, 1], complexity: [0.2, 1], spread: [0.5, 1.5],
  cols: [3, 9], rows: [5, 15], pinch: [1, 8], size: [0.7, 1], bands: [1.5, 5], core: [0, 0.75], fade: [0, 0.6],
};

// Every slider but the speed. The state and the colours stay as they are too.
export function shuffleAll(s) {
  const sliders = Object.fromEntries(Object.entries(SHUFFLE).map(([key, [min, max]]) => [key, between(min, max, ALL_SLIDERS[key][3])]));
  return { ...s, ...sliders };
}
