// The three states, traced from the concept charts. Time runs 0..1 over one
// loop and amplitude 1 is the top gridline. Spacing and amplitude are artistic
// choices, not experimental values.
//
// The image is built from up to 12 layers of motion. Each state decides how its
// stimuli switch those layers on:
//   Stacking   every stimulus adds a layer that stays
//   Fried      every layer is already on, and each stimulus only adds overload
//   Grounded   a stimulus wakes a few layers, which then fade back to nothing
export const LAYERS = 12;

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const parabola = (x) => Math.max(0, 1 - x * x);
const swell = (x) => (Math.abs(x) < 1 ? (1 + Math.cos(Math.PI * x)) / 2 : 0);

// event: [time of peak, amplitude, rise, fall]
const pulse = ([peak, amp, rise, fall], shape, t) => amp * shape((t - peak) / (t < peak ? rise : fall));

// Rises with its event and stays on
const hold = ([peak, , rise], t) => smooth(peak - rise, peak + rise, t);

// The end of the loop, where everything eases back to how it began, so the next
// loop starts clean. The shader does the same with uLetGo.
export const letGo = (t) => smooth(0.965, 1, t);

const layers = (fn) => Array.from({ length: LAYERS }, (_, k) => fn(k));
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

// Each `layersAt` returns, all 0..1:
//   weights  strength of each layer
//   fine     share of dots that split into smaller dots
//   chaos    broken symmetry, twitching, receptors and accent colour
export const STATES = {
  stacking: {
    number: "01", name: "Stacking", note: "Starts simple. Every hit adds a layer that stays.",
    events: [0.073, 0.246, 0.387, 0.497, 0.585, 0.654, 0.713, 0.764, 0.812, 0.859, 0.905, 0.954]
      .map((t) => [t, 0.67, 0.022, 0.022]),
    shape: parabola,
    loop: 14, speed: 1, detail: 1,
    layersAt(t) {
      const weights = this.events.map((e) => hold(e, t));
      const load = mean(weights);
      return { weights, fine: 0.55 * load ** 1.6, chaos: 0.25 * load ** 2 };
    },
    colors: { bg: "#e8742a", ink: "#1a0b04", paper: "#ffe6cc", accent: "#ffd23f" },
  },
  fried: {
    number: "02", name: "Fried", note: "Everything fires at once. Each hit registers less.",
    events: [0.705, 0.541, 0.415, 0.304, 0.232, 0.164, 0.121, 0.087, 0.063, 0.043]
      .map((amp, i) => [0.072 + i * 0.0944, amp, 0.0255, 0.0255]),
    shape: parabola,
    loop: 10, speed: 3, detail: 1.45,
    layersAt(t) {
      const load = mean(this.events.map((e) => hold(e, t)));
      return { weights: layers(() => 0.8 + 0.2 * load), fine: 0.65 + 0.3 * load, chaos: 0.6 + 0.4 * load };
    },
    colors: { bg: "#9a918c", ink: "#1b1b1b", paper: "#f1ece6", accent: "#e8742a" },
  },
  grounded: {
    number: "03", name: "Grounded", note: "A spurt, then back to balance.",
    events: [
      [0.103, 1.217, 0.045, 0.092],
      [0.355, 0.75, 0.051, 0.092],
      [0.654, 1.034, 0.055, 0.094],
      [0.89, 0.614, 0.053, 0.11],
    ],
    shape: swell,
    loop: 16, speed: 1, detail: 1,
    layersAt(t) {
      // Each spurt wakes its own pair of layers, so no two look the same
      const spurts = this.events.map((e) => pulse(e, this.shape, t));
      const weights = layers((k) => (k < 8 ? clamp(spurts[k % 4] * (k < 4 ? 0.9 : 0.6)) : 0));
      return { weights, fine: 0.12 * clamp(Math.max(...spurts)), chaos: 0 };
    },
    colors: { bg: "#5f9e86", ink: "#0c1f18", paper: "#e9f5ee", accent: "#ffd9a0" },
  },
};

export const response = (state, t) => Math.max(...state.events.map((e) => pulse(e, state.shape, t)));

// 0..1, for the fill behind the graph
export function complexity(state, t) {
  const amount = ({ weights, fine, chaos }) => 0.4 * mean(weights) + 0.3 * fine + 0.3 * chaos;
  const now = amount(state.layersAt(t)), start = amount(state.layersAt(0));
  return now + (start - now) * letGo(t);
}

export const CURVE_SAMPLES = 1024;
export const CURVE_ROWS = 1 + LAYERS / 4;

// Lookup texture for the shader. Row 0 is [response, fine, chaos, 0] and the
// other rows hold the layer weights, four to a pixel.
export function curveData(state) {
  const data = new Float32Array(CURVE_SAMPLES * CURVE_ROWS * 4);
  for (let i = 0; i < CURVE_SAMPLES; i++) {
    const t = (i + 0.5) / CURVE_SAMPLES;
    const { weights, fine, chaos } = state.layersAt(t);
    [response(state, t), fine, chaos, 0, ...weights].forEach((value, n) => {
      data[(Math.floor(n / 4) * CURVE_SAMPLES + i) * 4 + (n % 4)] = value;
    });
  }
  return data;
}
