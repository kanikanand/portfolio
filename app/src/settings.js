import { STATES } from "./states.js";

export const CANVAS = { width: 1080, height: 1350 };

// [label, min, max, step]
export const SLIDERS = {
  Response: {
    distortion: ["Distortion", 0, 1, 0.01],
    complexity: ["Complexity", 0, 1, 0.01],
    trail: ["Ripple delay", 0, 0.4, 0.01],
    loop: ["Loop length", 4, 30, 0.5],
  },
  Grid: {
    cols: ["Columns", 2, 14, 0.5],
    rows: ["Rows", 4, 24, 0.5],
    pinch: ["Pinch", 0, 12, 0.1],
    size: ["Shape size", 0.3, 1, 0.01],
    shine: ["Shine", 0, 1, 0.01],
    bands: ["Bands", 0.5, 8, 0.1],
    core: ["Core", 0, 0.9, 0.01],
    fade: ["Edge fade", 0, 1, 0.01],
  },
};

// The order matches uShape in the shader
export const SHAPES = { circle: "Circle", rib: "Rib", capsule: "Capsule", block: "Block", diamond: "Diamond" };
export const SHINY = ["rib", "capsule"];

export const COLORS = { bg: "Background", ink: "Dark shapes", paper: "Light shapes", accent: "Accent" };

// "Graph" is added in the interface, from the chosen state's own colours
export const PALETTES = {
  Magenta: { bg: "#ff0066", ink: "#000000", paper: "#f0d5ee", accent: "#ffd23f" },
  Ultramarine: { bg: "#1b2bff", ink: "#05061f", paper: "#ffe9c9", accent: "#ff5a36" },
  Vermilion: { bg: "#ff3b1f", ink: "#1d0b1e", paper: "#ffd9c0", accent: "#5ce0d2" },
  Moss: { bg: "#0f4a35", ink: "#04130e", paper: "#d8f26b", accent: "#ff7ab8" },
  Mono: { bg: "#8c8c8c", ink: "#0a0a0a", paper: "#f7f7f7", accent: "#ffffff" },
};

export const DEFAULTS = {
  state: "stacking", shape: "rib",
  distortion: 0.9, complexity: 1, trail: 0.06, loop: STATES.stacking.loop,
  cols: 5.5, rows: 9, pinch: 4.5, size: 0.97, shine: 0.85, bands: 2.2, core: 0.5, fade: 1,
  ...PALETTES.Magenta,
};

const ALL_SLIDERS = Object.assign({}, ...Object.values(SLIDERS));

// Settings live in the URL hash. Anything missing or invalid falls back to the
// default look of the chosen state.
export function fromHash(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const state = Object.hasOwn(STATES, params.get("state") ?? "") ? params.get("state") : DEFAULTS.state;
  const s = { ...DEFAULTS, loop: STATES[state].loop, state };
  for (const [key, [, min, max]] of Object.entries(ALL_SLIDERS)) {
    const n = parseFloat(params.get(key));
    if (Number.isFinite(n)) s[key] = Math.min(max, Math.max(min, n));
  }
  for (const key of Object.keys(COLORS)) {
    if (/^[0-9a-f]{6}$/i.test(params.get(key) ?? "")) s[key] = "#" + params.get(key).toLowerCase();
  }
  if (Object.hasOwn(SHAPES, params.get("shape") ?? "")) s.shape = params.get("shape");
  return s;
}

export function toHash(s) {
  return "#" + new URLSearchParams(Object.entries(s).map(([k, v]) => [k, String(v).replace("#", "")]));
}

const between = (min, max, step) => +(min + Math.round((Math.random() * (max - min)) / step) * step).toFixed(2);

// New grid, same state, colours and response
export function shuffleGrid(s) {
  return {
    ...s,
    cols: between(3, 9, 0.5), rows: between(5, 15, 0.5), pinch: between(1, 8, 0.1),
    size: between(0.75, 1, 0.01), bands: between(1.5, 5, 0.1), core: between(0, 0.75, 0.01),
  };
}
