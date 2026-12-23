// The states of the dopamine load slider. Each leads to the next: regulated
// dopamine builds anticipation, which leads to stacking and finally to fried
// receptors. Regulated, Stacking and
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

// Every state applies its graph the same way: time runs up the canvas, and each
// peak pushes the columns outwards at its own height. These are the things that
// differ. Anything a stop leaves out takes the value here.
const STILL = {
  settle: 1,    // how much of a peak stays once it has passed
  ripple: 0,    // waves run up and down from each peak
  lean: 0,      // rows gather at the next peak, then spring open
  stack: 0,     // rows tighten towards the top
  everywhere: 0, // layers run over the whole canvas, not just where the graph has been
  soft: 0,      // shapes shrink where light turns to dark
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
  regulated: {
    number: "01", name: "Regulated", note: "A stone in water. It spreads, then settles.",
    events: [
      [0.103, 1.217, 0.045, 0.092],
      [0.355, 0.75, 0.051, 0.092],
      [0.654, 1.034, 0.055, 0.094],
      [0.89, 0.614, 0.053, 0.11],
    ],
    shape: swell,
    loop: 16, motion: { settle: 0.5, ripple: 1, soft: 1 },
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
    number: "02", name: "Anticipation", note: "Tightens before each reward, then springs open.",
    events: [[0.2, 0.75, 0.17, 0.05], [0.45, 0.85, 0.18, 0.05], [0.68, 0.95, 0.16, 0.05], [0.9, 1.1, 0.15, 0.05]],
    shape: (x) => (x < 0 ? Math.max(0, 1 + x) ** 2.4 : swell(x)),
    loop: 14, motion: { settle: 0.8, lean: 1, soft: 0.4 },
    // Builds with the wait, then overshoots the other way as the reward lands
    lean([peak, amp, rise], t) {
      const past = t - peak;
      if (past <= 0) return amp * clamp(1 + past / rise) ** 1.6;
      return amp * Math.exp(-past * 38) * Math.cos(past * 75) * (1 - smooth(0.05, 0.09, past));
    },
    layersAt(t) {
      const wait = clamp(curveOf(this, t));
      return { weights: layers((k) => (k < 4 ? 0.3 * wait : 0)), fine: 0.12 * wait, chaos: 0 };
    },
    colors: { bg: "#d0a63c", ink: "#1c1404", paper: "#fff3d1", accent: "#e8502a" },
  },
  stacking: {
    number: "03", name: "Stacking", note: "Hits pile up the canvas, closer and closer.",
    events: [0.073, 0.246, 0.387, 0.497, 0.585, 0.654, 0.713, 0.764, 0.812, 0.859, 0.905, 0.954]
      .map((t) => [t, 0.67, 0.022, 0.022]),
    shape: parabola,
    loop: 14, motion: { stack: 1 },
    // Wider than the graph, so highs meet: 1 at each and 0 halfway between two
    outline(t) {
      const times = this.events.map(([peak]) => peak);
      const next = times.findIndex((time) => time > t);
      if (next === 0) return swell((times[0] - t) / times[0]);
      if (next === -1) return swell((t - times.at(-1)) / (1 - times.at(-1)));
      return (1 + Math.cos((2 * Math.PI * (t - times[next - 1])) / (times[next] - times[next - 1]))) / 2;
    },
    layersAt(t) {
      const weights = this.events.map((e) => hold(e, t));
      const load = mean(weights);
      return { weights: weights.map((w) => 0.7 * w), fine: 0.55 * load ** 1.6, chaos: 0.25 * load ** 2 };
    },
    colors: { bg: "#e8742a", ink: "#1a0b04", paper: "#ffe6cc", accent: "#ffd23f" },
  },
  fried: {
    number: "04", name: "Fried", note: "Everything fires at once. Each hit registers less.",
    events: [0.705, 0.541, 0.415, 0.304, 0.232, 0.164, 0.121, 0.087, 0.063, 0.043]
      .map((amp, i) => [0.072 + i * 0.0944, amp, 0.0255, 0.0255]),
    shape: parabola,
    // Taller and wider than the graph, to be seen through the noise
    outline(t) {
      return this.events.reduce((sum, [peak, amp]) => sum + 1.42 * amp * parabola((t - peak) / 0.044), 0);
    },
    loop: 10, motion: { everywhere: 1, speed: 3, detail: 1.45 },
    layersAt(t) {
      const load = mean(this.events.map((e) => hold(e, t)));
      return { weights: layers(() => 0.8 + 0.2 * load), fine: 0.65 + 0.3 * load, chaos: 0.6 + 0.4 * load };
    },
    colors: { bg: "#9a918c", ink: "#1b1b1b", paper: "#f1ece6", accent: "#e8742a" },
  },
};

export const STOPS = Object.values(STATES);

const lerp = (a, b, f) => a + (b - a) * f;

// The two stops around a load, and how far it is from the first to the second
function between(load) {
  const i = Math.min(STOPS.length - 2, Math.floor(load));
  return [STOPS[i], STOPS[i + 1], load - i];
}

// Pulses never overlap within one graph, so a sum keeps every peak
const curveOf = (state, t) => state.events.reduce((sum, e) => sum + pulse(e, state.shape, t), 0);

export function response(load, t) {
  const [a, b, f] = between(load);
  const x = curveOf(a, t) * (1 - f), y = curveOf(b, t) * f;
  return Math.max(x, y);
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

// How far the columns are pushed out at each height
function outline(load, t) {
  const [a, b, f] = between(load);
  const of = (state) => (state.outline ? state.outline(t) : curveOf(state, t));
  return Math.max(of(a) * (1 - f), of(b) * f);
}

// Everything the shader needs to know about movement at this moment
export function motionAt(load, t) {
  const [a, b, f] = between(load);
  const m = Object.fromEntries(Object.entries(STILL).map(([key, still]) =>
    [key, lerp(a.motion[key] ?? still, b.motion[key] ?? still, f)]));
  const { regulated, anticipation } = STATES;
  const height = ([peak]) => peak * 2 - 1;          // on screen, -1..1
  return {
    ...m,
    speed: Math.round(m.speed),                     // whole turns, so loops still join
    ripples: regulated.ripples(t).map(([age, strength], i) => [age, strength * m.ripple, height(regulated.events[i])]),
    leans: anticipation.events.map((e) => [m.lean * anticipation.lean(e, t), height(e)]),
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

// Lookup texture for the shader. Row 0 is [response, fine, chaos, outline] and the
// other rows hold the layer weights, four to a pixel.
export function curveData(load) {
  const data = new Float32Array(CURVE_SAMPLES * CURVE_ROWS * 4);
  for (let i = 0; i < CURVE_SAMPLES; i++) {
    const t = (i + 0.5) / CURVE_SAMPLES;
    const { weights, fine, chaos } = layersAt(load, t);
    [response(load, t), fine, chaos, outline(load, t), ...weights].forEach((value, n) => {
      data[(Math.floor(n / 4) * CURVE_SAMPLES + i) * 4 + (n % 4)] = value;
    });
  }
  return data;
}
