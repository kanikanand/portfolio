import { STOPS } from "./states.js";

export const CANVAS = { width: 1080, height: 1350 };

// [label, min, max, step]
export const SLIDERS = {
  Response: {
    distortion: ["Distortion", 0, 1, 0.01],
    complexity: ["Complexity", 0, 1, 0.01],
    spread: ["Graph spread", 0.4, 2, 0.05],
    loop: ["Loop length", 10, 120, 1],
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
export const SHAPES = { circle: "Circle", rib: "Rib", block: "Block", diamond: "Diamond" };

// Shown with the image
export const IMAGE_SLIDERS = {
  shift: ["Colour lines", 0, 1, 0.01],
  bend: ["Shape shift", 0, 1, 0.01],
};

// Replaces the light shapes' colour with soft halos
export const GLOW = ["Glow", 0, 1, 0.01];

export const COLORS = { bg: "Background", ink: "Dark shapes", paper: "Light shapes", accent: "Accent" };

// "Graph" is added in the interface, from the chosen state's own colours
export const PALETTES = {
  Aura: { bg: "#000000", ink: "#050308", paper: "#f3c9dc", accent: "#ff7a14", glow: 1 },
  Magenta: { bg: "#ff0066", ink: "#000000", paper: "#f0d5ee", accent: "#ffd23f", glow: 0 },
  Ultramarine: { bg: "#1b2bff", ink: "#05061f", paper: "#ffe9c9", accent: "#ff5a36", glow: 0 },
  Vermilion: { bg: "#ff3b1f", ink: "#1d0b1e", paper: "#ffd9c0", accent: "#5ce0d2", glow: 0 },
  Moss: { bg: "#0f4a35", ink: "#04130e", paper: "#d8f26b", accent: "#ff7ab8", glow: 0 },
  Mono: { bg: "#8c8c8c", ink: "#0a0a0a", paper: "#f7f7f7", accent: "#ffffff", glow: 0 },
};

export const DEFAULTS = {
  load: 0, shape: "circle",
  distortion: 0.9, complexity: 0.8, spread: 1, loop: 60,
  cols: 5.5, rows: 9, pinch: 4.5, size: 0.97, shine: 0, bands: 2.2, core: 0.5, fade: 0.35, shift: 0.5, bend: 0.5,
  ...PALETTES.Aura,
};

const ALL_SLIDERS = Object.assign({ glow: GLOW }, IMAGE_SLIDERS, ...Object.values(SLIDERS));

// Settings live in the URL hash. Anything missing or invalid falls back to the
// default for the chosen load.
export function fromHash(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const wanted = parseFloat(params.get("load"));
  const load = Number.isFinite(wanted) ? Math.min(STOPS.length - 1, Math.max(0, wanted)) : DEFAULTS.load;
  const s = { ...DEFAULTS, load };
  for (const [key, [, min, max]] of Object.entries(ALL_SLIDERS)) {
    const n = parseFloat(params.get(key));
    if (Number.isFinite(n)) s[key] = Math.min(max, Math.max(min, n));
  }
  for (const key of Object.keys(COLORS)) {
    if (/^[0-9a-f]{6}$/i.test(params.get(key) ?? "")) s[key] = "#" + params.get(key).toLowerCase();
  }
  if (params.has("bg") && !params.has("glow")) s.glow = 0;     // links from before the glow
  if (Object.hasOwn(SHAPES, params.get("shape") ?? "")) s.shape = params.get("shape");
  return s;
}

export function toHash(s) {
  return "#" + new URLSearchParams(Object.entries(s).map(([k, v]) => [k, String(v).replace("#", "")]));
}

const between = (min, max, step) => +(min + Math.round((Math.random() * (max - min)) / step) * step).toFixed(2);

// New grid, same load, colours and response
export function shuffleGrid(s) {
  return {
    ...s,
    cols: between(3, 9, 0.5), rows: between(5, 15, 0.5), pinch: between(1, 8, 0.1),
    size: between(0.75, 1, 0.01), bands: between(1.5, 5, 0.1), core: between(0, 0.75, 0.01),
  };
}
