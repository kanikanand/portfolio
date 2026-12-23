// The states of the dopamine load slider. Each leads to the next: regulated
// dopamine builds anticipation, which leads to stacking and finally to fried
// receptors. Regulated and Fried are traced from the concept charts. Stacking
// keeps its chart's timing with uneven heights, and Anticipating follows the style.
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
  lean: 0,      // tighten before a peak, then spring open
  stack: 0,     // the graph runs outwards from the centre
  speed: 1,     // whole turns of each layer per loop
  detail: 1,    // fineness of the layers
  allover: 0,   // fill the corners
  jolt: 0,      // the whole grid lurches with each hit
};

// Bands along the graph as [place, reach, half-thickness]. Hits land above and
// below the centre in turn (side 0 and 1), and a bigger hit leaves a thicker,
// deeper band. An intricate state also gets a thin answer to every hit on the
// other side, and slivers between hits.
function bandsFrom(events, side, intricate) {
  const biggest = Math.max(...events.map(([, amp]) => amp));
  const marks = events.flatMap(([peak, amp], i) => {
    const size = amp / biggest, near = i % 2 === side, next = events[i + 1]?.[0];
    if (!intricate) return near ? [[peak, size]] : [];
    const sliver = next - peak > 0.045 && (i % 3 !== 1 || near) ? [[(peak + next) / 2, near ? 0.3 : 0.12]] : [];
    return [[peak, near ? 0.45 + 0.55 * size : 0.4 * size], ...sliver];
  });
  return marks.map(([place, size], i) => {
    const before = marks[i - 1]?.[0] ?? -place, after = marks[i + 1]?.[0] ?? 2 - place;
    const room = Math.min(place - before, after - place) / 2;
    return [place, 0.55 + 0.45 * size, Math.min(0.085, room * (0.55 + 0.7 * size))];
  });
}

// Bands rise and fall like a wave, so their ends step in and out from row to row
const bandAt = (bands, t) => bands.reduce((most, [place, reach, half]) =>
  Math.max(most, reach * (1 - smooth(0, half * 1.15, Math.abs(t - place)))), 0);

const layers = (fn) => Array.from({ length: LAYERS }, (_, k) => fn(k));
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

// Each `layersAt` returns, all 0..1:
//   weights  strength of each layer
//   fine     share of dots that split into smaller dots
//   chaos    broken symmetry, twitching, receptors and accent colour
// The two ends are steady: one at rest, one maxed out. The two in the middle are
// unstable, with abrupt builds and an uneven mix of highs and lows.
export const STATES = {
  regulated: {
    number: "01", name: "Regulated", note: "At rest. A ripple, then back to calm.",
    events: [
      [0.103, 1.217, 0.045, 0.092],
      [0.355, 0.75, 0.051, 0.092],
      [0.654, 1.034, 0.055, 0.094],
      [0.89, 0.614, 0.053, 0.11],
    ],
    shape: swell,
    loop: 16, motion: { round: 1, ripple: 1, allover: 0.75 },
    layersAt: () => ({ weights: layers(() => 0), fine: 0, chaos: 0 }),
    // [age, strength] of the ripple from each stimulus. Ages wrap around the
    // loop, and each ripple has faded before the next stone lands.
    ripples(t) {
      return this.events.map(([peak, amp, rise]) => {
        const age = (((t - peak + rise) % 1) + 1) % 1;
        return [age, amp * smooth(0, rise, age) * (1 - smooth(0.16, 0.29, age))];
      });
    },
    colors: { bg: "#5f9e86", ink: "#0c1f18", paper: "#e9f5ee", accent: "#ffd9a0" },
  },
  anticipation: {
    number: "02", name: "Anticipating", note: "Small pulls at the edges. Something is coming.",
    // Teases and false starts around two real builds, each cut off short
    events: [
      [0.1, 0.35, 0.08, 0.02], [0.2, 0.7, 0.08, 0.02], [0.3, 0.22, 0.05, 0.02], [0.47, 1.1, 0.15, 0.025],
      [0.56, 0.4, 0.05, 0.02], [0.66, 0.85, 0.08, 0.02], [0.73, 0.25, 0.04, 0.02], [0.92, 1.18, 0.17, 0.03],
    ],
    shape: (x) => (x < 0 ? Math.max(0, 1 + x) ** 2.4 : swell(x)),
    loop: 14, motion: { round: 0.7, ripple: 0.55, lean: 0.6, stack: 0.42, allover: 0.3 },
    // Builds with the wait, then overshoots the other way as the reward lands
    lean(t) {
      return this.events.reduce((sum, [peak, amp, rise]) => {
        if (t <= peak) return sum + amp * clamp(1 + (t - peak) / rise) ** 1.6;
        return sum + amp * Math.exp(-(t - peak) * 38) * Math.cos((t - peak) * 75) * (1 - smooth(0.05, 0.09, t - peak));
      }, 0);
    },
    layersAt(t) {
      const held = this.events.map((e) => hold(e, t)), load = mean(held);
      return { weights: layers((k) => 0.32 * (held[k] ?? 0)), fine: 0.16 * load, chaos: 0.12 * load };
    },
    colors: { bg: "#d0a63c", ink: "#1c1404", paper: "#fff3d1", accent: "#e8502a" },
  },
  stacking: {
    number: "03", name: "Stacking", note: "Thick hits and thin ones, piling up faster and faster.",
    events: [0.073, 0.246, 0.387, 0.497, 0.585, 0.654, 0.713, 0.764, 0.812, 0.859, 0.905, 0.954]
      .map((t, i) => [t, [0.5, 0.25, 0.8, 0.35, 1.0, 0.3, 0.65, 1.15, 0.4, 0.9, 0.3, 1.18][i], 0.022, 0.022]),
    shape: parabola,
    loop: 14, motion: { stack: 1 }, intricate: true,
    layersAt(t) {
      const weights = this.events.map((e) => hold(e, t));
      const load = mean(weights);
      return { weights, fine: 0.55 * load ** 1.6, chaos: 0.25 * load ** 2 };
    },
    colors: { bg: "#e8742a", ink: "#1a0b04", paper: "#ffe6cc", accent: "#ffd23f" },
  },
  fried: {
    number: "04", name: "Fried", note: "Maxed out. Everything fires and nothing lands.",
    events: [0.705, 0.541, 0.415, 0.304, 0.232, 0.164, 0.121, 0.087, 0.063, 0.043]
      .map((amp, i) => [0.072 + i * 0.0944, amp, 0.0255, 0.0255]),
    shape: parabola,
    loop: 10, motion: { speed: 3, detail: 1.45, allover: 1, jolt: 1 },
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

// Everything the shader needs to know about movement at this moment
export function motionAt(load, t) {
  const [a, b, f] = between(load);
  const m = Object.fromEntries(Object.entries(STILL).map(([key, still]) =>
    [key, lerp(a.motion[key] ?? still, b.motion[key] ?? still, f)]));
  const { regulated, anticipation } = STATES;
  return {
    round: m.round,
    stack: m.stack,
    speed: Math.round(m.speed),                     // whole turns, so loops still join
    detail: m.detail,
    ripples: regulated.ripples(t).map(([age, strength]) => [age, strength * m.ripple]),
    allover: m.allover,
    lean: m.lean * anticipation.lean(t) - 0.25 * m.jolt * curveOf(STATES.fried, t),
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

const BANDS = STOPS.map((stop) => stop.motion.stack && [0, 1].map((side) => bandsFrom(stop.events, side, stop.intricate)));

// How far the bands reach at each distance from the centre, above or below it
function outline(load, side, t) {
  const [a, b, f] = between(load);
  const of = (state) => (state.motion.stack ? bandAt(BANDS[STOPS.indexOf(state)][side], t) : 0);
  const share = [a.motion.stack ? 1 - f : 0, b.motion.stack ? f : 0];
  const total = share[0] + share[1];
  return total ? (of(a) * share[0] + of(b) * share[1]) / total : 0;
}

// 0..1, for the fill behind the graph
export function complexity(load, t) {
  const amount = ({ weights, fine, chaos }) => 0.4 * mean(weights) + 0.3 * fine + 0.3 * chaos;
  const layered = lerp(amount(layersAt(load, t)), amount(layersAt(load, 0)), letGo(t));
  const { ripples } = motionAt(load, t);
  return layered + 0.35 * Math.max(...ripples.map(([, strength]) => strength));
}

export const CURVE_SAMPLES = 1024;
export const CURVE_ROWS = 2 + LAYERS / 4;

// Lookup texture for the shader. Row 0 is [response, fine, chaos, 0], the next
// rows hold the layer weights, four to a pixel, and the last is [bands above,
// bands below, 0, 0].
export function curveData(load) {
  const data = new Float32Array(CURVE_SAMPLES * CURVE_ROWS * 4);
  for (let i = 0; i < CURVE_SAMPLES; i++) {
    const t = (i + 0.5) / CURVE_SAMPLES;
    const { weights, fine, chaos } = layersAt(load, t);
    [response(load, t), fine, chaos, 0, ...weights, outline(load, 0, t), outline(load, 1, t)].forEach((value, n) => {
      data[(Math.floor(n / 4) * CURVE_SAMPLES + i) * 4 + (n % 4)] = value;
    });
  }
  return data;
}
