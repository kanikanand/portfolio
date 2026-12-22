import { STATES } from "./states.js";

// [label, min, max, step]
export const SLIDERS = {
  Response: {
    distortion: ["Distortion", 0, 1, 0.01],
    trail: ["Trail", 0.1, 1, 0.01],
    strain: ["Strain", 0, 1, 0.01],
    sway: ["Sway", 0, 1, 0.01],
    loop: ["Loop length", 4, 30, 0.5],
  },
  Grid: {
    cols: ["Columns", 2, 20, 0.5],
    rows: ["Rows", 5, 50, 0.5],
    pinch: ["Pinch", 0, 12, 0.1],
    size: ["Dot size", 0.3, 1, 0.01],
    bands: ["Bands", 0.5, 12, 0.1],
    core: ["Core", 0, 1, 0.01],
    fade: ["Edge fade", 0, 1, 0.01],
  },
};

export const COLORS = { bg: "Background", ink: "Dark dots", paper: "Light dots" };

export const RATIOS = { "9:16": [9, 16], "4:5": [4, 5], "1:1": [1, 1], "16:9": [16, 9] };

export const DEFAULTS = {
  state: "stacking",
  distortion: 0.8, trail: 0.5, strain: 0.7, sway: 0.3,
  cols: 5, rows: 15, pinch: 5, size: 0.95, bands: 5, core: 0.6, fade: 0.6,
  ratio: "9:16",
  ...STATES.stacking.look,
};

const ALL_SLIDERS = Object.assign({}, ...Object.values(SLIDERS));

// Settings live in the URL hash. Anything missing or invalid falls back to the
// default look of the chosen state.
export function fromHash(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const state = Object.hasOwn(STATES, params.get("state") ?? "") ? params.get("state") : DEFAULTS.state;
  const s = { ...DEFAULTS, ...STATES[state].look, state };
  for (const [key, [, min, max]] of Object.entries(ALL_SLIDERS)) {
    const n = parseFloat(params.get(key));
    if (Number.isFinite(n)) s[key] = Math.min(max, Math.max(min, n));
  }
  for (const key of Object.keys(COLORS)) {
    if (/^[0-9a-f]{6}$/i.test(params.get(key) ?? "")) s[key] = "#" + params.get(key);
  }
  if (Object.hasOwn(RATIOS, params.get("ratio") ?? "")) s.ratio = params.get("ratio");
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
    cols: between(3, 11, 0.5), rows: between(8, 30, 0.5), pinch: between(1, 10, 0.1),
    size: between(0.75, 1, 0.01), bands: between(2, 10, 0.1),
    core: Math.random() < 0.4 ? 0 : between(0.3, 0.9, 0.01),
  };
}
