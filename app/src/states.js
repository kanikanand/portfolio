// The states of the dopamine load slider, lowest first. Regulated, Stacking and
// Fried are traced from the concept charts, and the others follow their style.
// Time runs 0..1 over one loop and amplitude 1 is the top gridline. Spacing and
// amplitude are artistic choices, not experimental values.
//
// Between two stops, one graph shrinks while the next grows, so each stop keeps
// its own pattern of peaks. `motion` says which ways of moving a stop uses.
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

// Everything a stop can use. Anything it leaves out takes the value here.
const STILL = {
  round: 0,     // rest in circles instead of a tall core
  ripple: 0,    // rings spread from each stimulus
  breathe: 0,   // slow swelling of the whole grid
  lean: 0,      // tighten before a peak, then spring open
  stack: 0,     // the graph climbs the canvas
  chase: 0,     // the grid is drawn to a target that keeps moving
  sag: 0,       // the grid drops and hollows out
  dark: 0,      // patches stop responding
  speed: 1,     // whole turns of each layer per loop
  detail: 1,    // fineness of the layers
};

const layers = (fn) => Array.from({ length: LAYERS }, (_, k) => fn(k));
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

// Each `layersAt` returns, all 0..1:
//   weights  strength of each layer
//   fine     share of dots that split into smaller dots
//   chaos    broken symmetry, twitching, receptors and accent colour
export const STATES = {
  baseline: {
    number: "01", name: "Baseline", note: "A steady low hum. The whole grid breathes.",
    events: [0.125, 0.375, 0.625, 0.875].map((t) => [t, 0.2, 0.125, 0.125]),
    shape: swell,
    loop: 16, motion: { round: 1, breathe: 1 },
    layersAt: () => ({ weights: layers(() => 0), fine: 0, chaos: 0 }),
    colors: { bg: "#4f86a8", ink: "#081a26", paper: "#e6f1f7", accent: "#ffd9a0" },
  },
  regulated: {
    number: "02", name: "Regulated", note: "A stone in water. It spreads, then settles.",
    events: [
      [0.103, 1.217, 0.045, 0.092],
      [0.355, 0.75, 0.051, 0.092],
      [0.654, 1.034, 0.055, 0.094],
      [0.89, 0.614, 0.053, 0.11],
    ],
    shape: swell,
    loop: 16, motion: { round: 1, ripple: 1 },
    layersAt: () => ({ weights: layers(() => 0), fine: 0, chaos: 0 }),
    // [age, strength] of the ripple from each stimulus. Ages wrap around the
    // loop, and each ripple has faded before the next stone lands.
    ripples(t) {
      return this.events.map(([peak, amp, rise]) => {
        const age = (((t - peak + rise) % 1) + 1) % 1;
        return [age, amp * smooth(0, rise, age) * (1 - smooth(0.12, 0.25, age))];
      });
    },
    colors: { bg: "#5f9e86", ink: "#0c1f18", paper: "#e9f5ee", accent: "#ffd9a0" },
  },
  anticipation: {
    number: "03", name: "Anticipation", note: "Tightens before each reward, then springs open.",
    events: [[0.2, 0.75, 0.17, 0.05], [0.45, 0.85, 0.18, 0.05], [0.68, 0.95, 0.16, 0.05], [0.9, 1.1, 0.15, 0.05]],
    shape: (x) => (x < 0 ? Math.max(0, 1 + x) ** 2.4 : swell(x)),
    loop: 14, motion: { round: 0.5, lean: 1 },
    // Builds with the wait, then overshoots the other way as the reward lands
    lean(t) {
      return this.events.reduce((sum, [peak, amp, rise]) => {
        if (t <= peak) return sum + amp * clamp(1 + (t - peak) / rise) ** 1.6;
        return sum + amp * Math.exp(-(t - peak) * 38) * Math.cos((t - peak) * 75) * (1 - smooth(0.05, 0.09, t - peak));
      }, 0);
    },
    layersAt(t) {
      const wait = clamp(this.lean(t));
      return { weights: layers((k) => (k < 4 ? 0.3 * wait : 0)), fine: 0.12 * wait, chaos: 0 };
    },
    colors: { bg: "#d0a63c", ink: "#1c1404", paper: "#fff3d1", accent: "#e8502a" },
  },
  stacking: {
    number: "04", name: "Stacking", note: "Hits pile up the canvas, closer and closer.",
    events: [0.073, 0.246, 0.387, 0.497, 0.585, 0.654, 0.713, 0.764, 0.812, 0.859, 0.905, 0.954]
      .map((t) => [t, 0.67, 0.022, 0.022]),
    shape: parabola,
    loop: 14, motion: { stack: 1 },
    // 1 at every high and 0 halfway between two, however far apart they are
    wave(t) {
      const times = this.events.map(([peak]) => peak);
      const next = times.findIndex((time) => time > t);
      if (next === 0) return swell((times[0] - t) / times[0]);
      if (next === -1) return swell((t - times.at(-1)) / (1 - times.at(-1)));
      return (1 + Math.cos((2 * Math.PI * (t - times[next - 1])) / (times[next] - times[next - 1]))) / 2;
    },
    layersAt(t) {
      const weights = this.events.map((e) => hold(e, t));
      const load = mean(weights);
      return { weights, fine: 0.55 * load ** 1.6, chaos: 0.25 * load ** 2 };
    },
    colors: { bg: "#e8742a", ink: "#1a0b04", paper: "#ffe6cc", accent: "#ffd23f" },
  },
  chasing: {
    number: "05", name: "Chasing", note: "Wanting grows, reward shrinks. The target keeps moving.",
    // Pairs: a rising want, then a smaller and smaller reward
    events: [0.08, 0.27, 0.46, 0.65, 0.84].flatMap((t, i) => [
      [t, 0.5 + i * 0.14, 0.045, 0.03], [t + 0.07, 0.42 - i * 0.09, 0.025, 0.03],
    ]),
    shape: swell,
    loop: 14, motion: { chase: 1 },
    // A closed path, so the chase never ends
    target: (t) => [0.62 * Math.sin(4 * Math.PI * t), 0.66 * Math.sin(6 * Math.PI * t + 0.6)],
    layersAt(t) {
      const want = clamp(curveOf(this, t));
      return { weights: layers((k) => (k < 7 ? 0.4 + 0.25 * want : 0.2)), fine: 0.35, chaos: 0.2 };
    },
    colors: { bg: "#e0503f", ink: "#1f0806", paper: "#ffe0d6", accent: "#5ce0d2" },
  },
  crash: {
    number: "06", name: "Crash", note: "The high ends and falls below baseline.",
    events: [
      [0.1, 1.15, 0.05, 0.05], [0.24, -0.45, 0.09, 0.14],
      [0.55, 0.85, 0.05, 0.05], [0.7, -0.6, 0.1, 0.2],
    ],
    shape: swell,
    loop: 14, motion: { sag: 1 },
    sag(t) {
      return this.events.filter(([, amp]) => amp < 0).reduce((sum, e) => sum - pulse(e, this.shape, t), 0) / 0.6;
    },
    layersAt(t) {
      const low = clamp(this.sag(t));
      return { weights: layers(() => 0.65 - 0.3 * low), fine: 0.5, chaos: 0.4 - 0.2 * low };
    },
    colors: { bg: "#6d62b5", ink: "#0f0b22", paper: "#e9e5fb", accent: "#ff8f6b" },
  },
  fried: {
    number: "07", name: "Fried", note: "Everything fires at once. Each hit registers less.",
    events: [0.705, 0.541, 0.415, 0.304, 0.232, 0.164, 0.121, 0.087, 0.063, 0.043]
      .map((amp, i) => [0.072 + i * 0.0944, amp, 0.0255, 0.0255]),
    shape: parabola,
    loop: 10, motion: { speed: 3, detail: 1.45 },
    layersAt(t) {
      const load = mean(this.events.map((e) => hold(e, t)));
      return { weights: layers(() => 0.8 + 0.2 * load), fine: 0.65 + 0.3 * load, chaos: 0.6 + 0.4 * load };
    },
    colors: { bg: "#9a918c", ink: "#1b1b1b", paper: "#f1ece6", accent: "#e8742a" },
  },
  shutdown: {
    number: "08", name: "Shutdown", note: "Receptors switch off, patch by patch.",
    events: layers((i) => [0.06 + i * 0.08, Math.max(0, 0.16 - i * 0.022), 0.025, 0.025]),
    shape: parabola,
    loop: 14, motion: { dark: 1, speed: 2, detail: 1.45 },
    dark: (t) => 0.25 + 0.6 * smooth(0, 0.93, t) * (1 - letGo(t)),
    layersAt: () => ({ weights: layers(() => 0.95), fine: 0.85, chaos: 0.8 }),
    colors: { bg: "#5a5755", ink: "#0d0d0d", paper: "#c9c4bf", accent: "#9a918c" },
  },
};

export const STOPS = Object.values(STATES);

const lerp = (a, b, f) => a + (b - a) * f;

// The two stops around a load, and how far it is from the first to the second
function between(load) {
  const i = Math.min(STOPS.length - 2, Math.floor(load));
  return [STOPS[i], STOPS[i + 1], load - i];
}

// Pulses never overlap within one graph, so a sum keeps every peak and dip
const curveOf = (state, t) => state.events.reduce((sum, e) => sum + pulse(e, state.shape, t), 0);

export function response(load, t) {
  const [a, b, f] = between(load);
  const x = curveOf(a, t) * (1 - f), y = curveOf(b, t) * f;
  return Math.max(0, x, y) + Math.min(0, x, y);
}

function layersAt(load, t) {
  const [a, b, f] = between(load);
  const x = a.layersAt(t), y = b.layersAt(t);
  return {
    weights: x.weights.map((w, k) => lerp(w, y.weights[k], f)),
    fine: lerp(x.fine, y.fine, f),
    chaos: lerp(x.chaos, y.chaos, f),
  };
}

// [time, strength] of every stimulus that shows at this load
export function stimuli(load) {
  const [a, b, f] = between(load);
  return [...a.events.map(([t]) => [t, 1 - f]), ...b.events.map(([t]) => [t, f])].filter(([, s]) => s > 0);
}

// Everything the shader needs to know about movement at this moment
export function motionAt(load, t) {
  const [a, b, f] = between(load);
  const m = Object.fromEntries(Object.entries(STILL).map(([key, still]) =>
    [key, lerp(a.motion[key] ?? still, b.motion[key] ?? still, f)]));
  const { regulated, anticipation, chasing, crash, shutdown } = STATES;
  return {
    round: m.round,
    stack: m.stack,
    speed: Math.round(m.speed),                     // whole turns, so loops still join
    detail: m.detail,
    ripples: regulated.ripples(t).map(([age, strength]) => [age, strength * m.ripple]),
    breath: m.breathe * Math.sin(4 * Math.PI * t),
    lean: m.lean * anticipation.lean(t),
    chase: m.chase,
    target: chasing.target(t),
    pull: chasing.target(t - 0.025),                // the grid is always a step behind
    sag: m.sag * crash.sag(t),
    dark: m.dark * shutdown.dark(t),
  };
}

export function loopAt(load) {
  const [a, b, f] = between(load);
  return Math.round(lerp(a.loop, b.loop, f) * 2) / 2;
}

export function colorsAt(load) {
  const [a, b, f] = between(load);
  const channel = (hex, i) => parseInt(hex.slice(i, i + 2), 16);
  return Object.fromEntries(Object.keys(a.colors).map((key) => [key, "#" + [1, 3, 5].map((i) =>
    Math.round(lerp(channel(a.colors[key], i), channel(b.colors[key], i), f)).toString(16).padStart(2, "0")).join("")]));
}

// 0..1, for the fill behind the graph
export function complexity(load, t) {
  const amount = ({ weights, fine, chaos }) => 0.4 * mean(weights) + 0.3 * fine + 0.3 * chaos;
  const layered = lerp(amount(layersAt(load, t)), amount(layersAt(load, 0)), letGo(t));
  const { ripples } = motionAt(load, t);
  return layered + 0.35 * Math.max(...ripples.map(([, strength]) => strength));
}

export const CURVE_SAMPLES = 1024;
export const CURVE_ROWS = 1 + LAYERS / 4;

// Lookup texture for the shader. Row 0 is [response, fine, chaos, wave] and the
// other rows hold the layer weights, four to a pixel.
export function curveData(load) {
  const data = new Float32Array(CURVE_SAMPLES * CURVE_ROWS * 4);
  for (let i = 0; i < CURVE_SAMPLES; i++) {
    const t = (i + 0.5) / CURVE_SAMPLES;
    const { weights, fine, chaos } = layersAt(load, t);
    [response(load, t), fine, chaos, STATES.stacking.wave(t), ...weights].forEach((value, n) => {
      data[(Math.floor(n / 4) * CURVE_SAMPLES + i) * 4 + (n % 4)] = value;
    });
  }
  return data;
}
