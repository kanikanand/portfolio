// The dopamine load, 0..1, and its three stops. All of it is about cheap dopamine. Hit:
// one extreme high, and the emptiness right after it. Stack: hit upon hit, each before
// the last one has settled, each a little lower and with a deeper drop. Fried: the
// burnout that leaves, traced from the concept chart. Everything between is a blend.
// Time runs 0..1 over one loop and amplitude 1 is the top gridline. Spacing and
// amplitude are artistic choices, not experimental values.
//
// Between two stops the peaks and bands of one move and grow into those of the
// next, so the change is gradual and each stop keeps its own pattern.
//
// Nothing pulses. The graph is laid out from the centre to the edges and flows
// outwards at one steady speed, so highs and lows show in which parts of the
// grid are affected, not in how it moves.
export const LAYERS = 12;

const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const parabola = (x) => Math.max(0, 1 - x * x);
const swell = (x) => (Math.abs(x) < 1 ? (1 + Math.cos(Math.PI * x)) / 2 : 0);

// hit: [time of peak, amplitude, rise, fall, dip, length of the dip, length of the ring train]
// The dip is how far it drops below baseline afterwards, before it recovers.
function pulse([peak, amp, rise, fall, dip, dipLength], shape, t) {
  const x = t - peak, high = amp * shape(x / (x < 0 ? rise : fall));
  const y = (x - fall * 0.6) / dipLength;
  return high - (y > 0 && y < 1 ? dip * smooth(0, 0.3, y) * (1 - smooth(0.35, 1, y)) : 0);
}

// What a hit sends out: one thick band, then thinner and thinner ones, each weaker
// than the last, until nothing is left. Above 0 is light, below 0 dark.
function train([peak, amp, rise, , , , length], t) {
  const u = ((((t - peak + rise * 0.6) % 1) + 1) % 1) / length;
  if (!(u < 1)) return 0;
  return amp * Math.sin(2 * Math.PI * 1.5 * u ** 1.25) * (1 - smooth(0.2, 1, u));
}

// Rises gently with its event and stays on
const hold = ([peak, , rise], t) => smooth(peak - rise * 3, peak + rise * 3, t);

// How a stop uses the grid. Anything it leaves out takes the value here.
const STILL = {
  round: 0,     // rings instead of a tall core
  rings: 0,     // the graph's highs travel as rings that thin out and fade
  stack: 0,     // bands above and below the centre
  push: 0.34,   // how far a band moves the form
  pile: 0,      // a second run of bands comes in over the first
  cross: 0,     // vertical bands cut through the horizontal ones
  flow: 0.6,    // how much of the graph fits between the centre and the edge
  speed: 1,     // whole turns of each layer per loop
  detail: 1,    // fineness of the layers
  fine: 0,      // share of cells that are split into smaller ones
  chaos: 0,     // broken symmetry, receptors and accent colour
  allover: 0,   // resists the edge fade
};

// The complexity setting works on the graph: at 0 only its biggest hit is left,
// and smaller ones join in order of size.
function shown(events, i, complexity) {
  const rank = events.filter(([, amp], k) => amp > events[i][1] || (amp === events[i][1] && k < i)).length;
  if (rank === 0) return 1;
  const place = (rank / Math.max(4, events.length - 1)) * 0.75;
  return smooth(place - 0.05, place + 0.25, complexity);
}
const atComplexity = (events, complexity) =>
  events.map(([peak, amp, rise, fall, dip, ...rest], i) => {
    const seen = shown(events, i, complexity);
    return [peak, amp * seen, rise, fall, dip * seen, ...rest];
  });

// Bands along the graph as [place, reach, half-thickness]. Hits land above and
// below the centre in turn (side 0 and 1), and a bigger hit leaves a thicker,
// deeper band. There is also a thin answer to every hit on the
// other side, and slivers between hits.
function bandsFrom({ events }, side, complexity) {
  const biggest = Math.max(...events.map(([, amp]) => amp));
  const marks = events.flatMap(([peak, amp], i) => {
    const size = amp / biggest, near = i % 2 === side, next = events[i + 1]?.[0];
    const sliver = next - peak > 0.045 && (i % 3 !== 1 || near) ? [[(peak + next) / 2, near ? 0.3 : 0.12, smooth(0.5, 1, complexity)]] : [];
    return [[peak, near ? 0.45 + 0.55 * size : 0.4 * size, shown(events, i, complexity)], ...sliver];
  });
  return marks.map(([place, size, seen], i) => {
    const before = marks[i - 1]?.[0] ?? -place, after = marks[i + 1]?.[0] ?? 2 - place;
    const room = Math.min(place - before, after - place) / 2;
    return [place, (0.55 + 0.45 * size) * seen, Math.min(0.085, room * (0.55 + 0.7 * size))];
  });
}

// Bands rise and fall like a wave, so their ends step in and out from row to row
// Highs push out and dips pull in.
function bandAt(bands, t) {
  let high = 0, low = 0;
  for (const [place, reach, half] of bands) {
    const away = Math.abs(t - place), near = Math.min(away, Math.abs(1 - away));
    const here = reach * (1 - smooth(0, half * 1.15, near));
    high = Math.max(high, here);
    low = Math.min(low, here);
  }
  return high + low;
}

const layers = (fn) => Array.from({ length: LAYERS }, (_, k) => fn(k));
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

// `layersAt` returns the strength of each layer, 0..1, along the graph.
export const STATES = {
  hit: {
    name: "Hit", note: "One extreme high, then straight into emptiness.",
    events: [[0.13, 1, 0.07, 0.08, 0.62, 0.66, 0.45]],
    shape: swell,
    motion: { round: 1, rings: 1, flow: 0.5 },
    layersAt: () => layers(() => 0),
    colors: { bg: "#5f9e86", ink: "#0c1f18", paper: "#e9f5ee", accent: "#ffd9a0" },
  },
  // Halfway in every way, so it looks like Hit breaking up into Fried
  stack: {
    name: "Stack", note: "Hit upon hit, with no time to recover in between.",
    events: [1, 0.95, 0.88, 0.8, 0.7, 0.58].map((amp, i) => [0.09 + i * 0.155, amp, 0.055, 0.06, 0.16 + 0.06 * i, 0.13, 0.16]),
    shape: swell,
    motion: { round: 0.5, rings: 0.6, stack: 0.5, pile: 0.3, push: 0.39, cross: 0.5, flow: 0.55, speed: 1.5, fine: 0.22, chaos: 0.35, allover: 0.5 },
    layersAt(t) { return layers((k) => (k < 5 ? 0.22 : 0.05) + 0.06 * mean(this.events.map((e) => hold(e, t)))); },
    colors: { bg: "#c99a4a", ink: "#1c1a16", paper: "#f3eee4", accent: "#f0a040" },
  },
  fried: {
    name: "Fried", note: "Burnt out. Hardly a high left, and noise in every direction.",
    events: [0.705, 0.541, 0.415, 0.304, 0.232, 0.164, 0.121, 0.087, 0.063, 0.043]
      .map((amp, i) => [0.072 + i * 0.0944, amp, 0.0255, 0.0255, 0, 0.05, 0.05]),
    shape: parabola,
    motion: { stack: 1, pile: 0.6, push: 0.4408, cross: 1, flow: 0.6, speed: 2, fine: 0.45, chaos: 0.7, allover: 1 },
    layersAt(t) { return layers((k) => (k < 5 ? 0.45 : 0.1) + 0.1 * mean(this.events.map((e) => hold(e, t)))); },
    colors: { bg: "#9a918c", ink: "#1b1b1b", paper: "#f1ece6", accent: "#e8742a" },
  },
};

export const STOPS = Object.values(STATES);

const lerp = (a, b, f) => a + (b - a) * f;

// The two stops around a load, and how far it is from the first to the second
function between(load) {
  const at = load * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(at));
  return [STOPS[i], STOPS[i + 1], at - i];
}

// The load a stop sits at
export const loadOf = (i) => i / (STOPS.length - 1);

// Turns one list of marks into another, each mark being [place, size, ...]. Marks
// move into their nearest counterpart, in order. The ones left over in the longer
// list grow in place, one after another, so nothing is swapped.
function pairUp(few, many) {
  // cost[i][j]: the least total movement for the first i of few within the first j of many
  const cost = few.map(() => []);
  const at = (i, j) => (i < 0 ? 0 : j < i ? Infinity : cost[i][j]);
  few.forEach((a, i) => many.forEach((b, j) => {
    cost[i][j] = Math.min(at(i, j - 1), at(i - 1, j - 1) + Math.abs(a[0] - b[0]));
  }));
  const partner = new Map();
  for (let i = few.length - 1, j = many.length - 1; i >= 0; j--) {
    if (j > i && at(i, j - 1) === at(i, j)) continue;
    partner.set(j, few[i--]);
  }
  return partner;
}

function morph(from, to, f) {
  if (f === 0) return from;
  if (f === 1) return to;
  if (from.length > to.length) return morph(to, from, 1 - f);
  const partner = pairUp(from, to), extra = to.length - from.length;
  let k = 0;
  return to.map((mark, j) => {
    const old = partner.get(j);
    if (old) return mark.map((v, n) => lerp(old[n], v, f));
    const start = extra > 1 ? (0.5 * k++) / (extra - 1) : 0, grown = clamp((f - start) / 0.5);
    return mark.map((v, n) => (n === 0 ? v : v * grown));
  });
}

// The peaks at this load, as they turn from one stop's into the next's
function eventsAt(load, complexity) {
  const [a, b, f] = between(load);
  return morph(atComplexity(a.events, complexity), atComplexity(b.events, complexity), f);
}

// The graph itself, ready to be read at any time
function graphAt(load, complexity) {
  const [a, b, f] = between(load);
  const events = eventsAt(load, complexity).filter(([, amp, rise, fall, , dipLength]) => amp > 0 && rise > 0 && fall > 0 && dipLength > 0);
  const shape = (x) => lerp(a.shape(x), b.shape(x), f);
  const at = (t) => events.reduce((sum, e) => sum + pulse(e, shape, t), 0);
  return (t) => at(t) + at(t + 1) + at(t - 1);      // a dip may run on into the next loop
}

function trainAt(load, complexity) {
  const events = eventsAt(load, complexity).filter(([, amp, , , , , length]) => amp > 0 && length > 0);
  return (t) => events.reduce((sum, e) => sum + train(e, t), 0);
}

export const CURVE_SAMPLES = 1024;

// The layers of each stop along the graph, worked out once. They build up, then ease
// off again so the end meets the start.
const layerTables = STOPS.map((stop) => {
  const start = stop.layersAt(0);
  return Array.from({ length: CURVE_SAMPLES }, (_, i) => {
    const t = (i + 0.5) / CURVE_SAMPLES, end = smooth(0.86, 1, t);
    return stop.layersAt(t).map((w, k) => lerp(w, start[k], end));
  });
});

function layersAt(load, t) {
  const [a, b, f] = between(load), i = Math.min(CURVE_SAMPLES - 1, Math.floor(t * CURVE_SAMPLES));
  const x = layerTables[STOPS.indexOf(a)][i], y = layerTables[STOPS.indexOf(b)][i];
  return x.map((w, k) => lerp(w, y[k], f));
}

// The load when it drifts on its own: from Hit through Stack to Fried and back once a
// loop, resting a while at both ends
export function driftAt(t) {
  const x = 0.5 - 0.5 * Math.cos(2 * Math.PI * t);
  return smooth(0.06, 0.94, x);
}

// [time, strength] of every stimulus that shows at this load
export function stimuli(load, complexity) {
  const all = eventsAt(load, 1);
  return eventsAt(load, complexity).map(([t, amp], i) => [t, all[i][1] > 0 ? 0.2 + 0.8 * Math.min(1, amp / all[i][1]) : 0]);
}

export function motionAt(load) {
  const [a, b, f] = between(load);
  const m = Object.fromEntries(Object.entries(STILL).map(([key, still]) =>
    [key, lerp(a.motion[key] ?? still, b.motion[key] ?? still, f)]));
  return m;
}

// How the liquid behaves, from Hit to Fried. melt: soft edges, land: waves, contours: outlines
export const liquidAt = (load) => ({ melt: lerp(0.5, 0.2, load), land: lerp(0.5, 0, load), contours: lerp(1, 3, load) });

export function colorsAt(load) {
  const [a, b, f] = between(load);
  const channel = (hex, i) => parseInt(hex.slice(i, i + 2), 16);
  return Object.fromEntries(Object.keys(a.colors).map((key) => [key, "#" + [1, 3, 5].map((i) =>
    Math.round(lerp(channel(a.colors[key], i), channel(b.colors[key], i), f)).toString(16).padStart(2, "0")).join("")]));
}

// How far the bands reach along the graph, above or below the centre
function outlineAt(load, side, complexity) {
  const [a, b, f] = between(load);
  const of = (stop) => (stop.motion.stack ? bandsFrom(stop, side, complexity) : []);
  const [x, y] = [of(a), of(b)];
  // Hit has no bands. The whole set grows in with the load.
  const bands = x.length ? morph(x, y, f) : y;
  const visible = bands.filter(([, , half]) => half > 0);
  return (t) => bandAt(visible, t);
}

export const layerGain = (complexity) => 0.25 + 0.95 * complexity;

// For the panel: the graph as a line, and how busy the image is as a fill
export function timeline(load, complexity) {
  const graph = graphAt(load, complexity), { fine, chaos } = motionAt(load);
  const busy = (t) => 0.5 * mean(layersAt(load, t)) * layerGain(complexity) + 0.2 * fine + 0.3 * chaos + 0.12 * Math.max(0, graph(t));
  return [graph, busy];
}

export const CURVE_ROWS = 2 + LAYERS / 4;

// Lookup texture for the shader. Row 0 is [graph, rings, 0, 0], the next rows hold the
// layer strengths, four to a pixel, and the last is [bands above, bands below, 0, 0].
export function curveData(load, complexity) {
  const data = new Float32Array(CURVE_SAMPLES * CURVE_ROWS * 4);
  const graph = graphAt(load, complexity), rings = trainAt(load, complexity), gain = layerGain(complexity);
  const [above, below] = [0, 1].map((side) => outlineAt(load, side, complexity));
  for (let i = 0; i < CURVE_SAMPLES; i++) {
    const t = (i + 0.5) / CURVE_SAMPLES;
    const put = (n, value) => { data[((n >> 2) * CURVE_SAMPLES + i) * 4 + (n & 3)] = value; };
    put(0, graph(t));
    put(1, rings(t));
    layersAt(load, t).forEach((w, k) => put(4 + k, w * gain));
    put(4 + LAYERS, above(t));
    put(5 + LAYERS, below(t));
  }
  return data;
}
