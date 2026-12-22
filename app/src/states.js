// The three states, traced from the concept charts. Time runs 0..1 over one
// loop and amplitude 1 is the top gridline. Spacing and amplitude are artistic
// choices, not experimental values.
//
// event: [time of peak, amplitude, rise, fall]
const stacking = [0.073, 0.246, 0.387, 0.497, 0.585, 0.654, 0.713, 0.764, 0.812, 0.859, 0.905, 0.954]
  .map((t) => [t, 0.67, 0.022, 0.022]);

const fried = [0.705, 0.541, 0.415, 0.304, 0.232, 0.164, 0.121, 0.087, 0.063, 0.043]
  .map((amp, i) => [0.072 + i * 0.0944, amp, 0.0255, 0.0255]);

const grounded = [
  [0.103, 1.217, 0.045, 0.092],
  [0.355, 0.75, 0.051, 0.092],
  [0.654, 1.034, 0.055, 0.094],
  [0.89, 0.614, 0.053, 0.11],
];

const parabola = (x) => 1 - x * x;
const swell = (x) => (1 + Math.cos(Math.PI * x)) / 2;

// strain(i, events) is the slow after-effect of repetition, 0..1 at each event.
// `strainType` picks how the shader shows it.
export const STATES = {
  stacking: {
    number: "01", name: "Stacking", note: "Increasing frequency of stimulation",
    events: stacking, shape: parabola,
    strainType: "agitation",             // the shorter the gap, the more the grid shakes
    strain: (i, ev) => (i === 0 ? 0 : 1 - (ev[i][0] - ev[i - 1][0] - 0.046) / 0.127),
    loop: 10,
    colors: { bg: "#e8742a", ink: "#1a0b04", paper: "#ffe6cc" },
  },
  fried: {
    number: "02", name: "Fried", note: "Repeated stimulation, diminishing response",
    events: fried, shape: parabola,
    strainType: "drain",                 // the weaker the response, the more dots shrink and grey out
    strain: (i, ev) => 1 - ev[i][1] / ev[0][1],
    loop: 10,
    colors: { bg: "#9a918c", ink: "#1b1b1b", paper: "#f1ece6" },
  },
  grounded: {
    number: "03", name: "Grounded", note: "Variable responses to spaced experiences",
    events: grounded, shape: swell,
    strainType: null,                    // always returns to baseline
    strain: () => 0,
    loop: 14,
    colors: { bg: "#5f9e86", ink: "#0c1f18", paper: "#e9f5ee" },
  },
};

export function response(state, t) {
  let level = 0;
  for (const [peak, amp, rise, fall] of state.events) {
    const x = (t - peak) / (t < peak ? rise : fall);
    if (Math.abs(x) < 1) level = Math.max(level, amp * state.shape(x));
  }
  return level;
}

function strain(state, t) {
  const points = [[0, 0], ...state.events.map((e, i) => [e[0], state.strain(i, state.events)]), [1, 0]];
  const i = points.findIndex(([time]) => time >= t);
  if (i <= 0) return 0;
  const [t0, a] = points[i - 1], [t1, b] = points[i];
  return a + ((b - a) * (t - t0)) / (t1 - t0);
}

export const CURVE_SAMPLES = 1024;

// Interleaved [response, strain] samples for the shader's lookup texture
export function curveData(state) {
  const data = new Float32Array(CURVE_SAMPLES * 2);
  for (let i = 0; i < CURVE_SAMPLES; i++) {
    const t = (i + 0.5) / CURVE_SAMPLES;
    data[i * 2] = response(state, t);
    data[i * 2 + 1] = strain(state, t);
  }
  return data;
}
