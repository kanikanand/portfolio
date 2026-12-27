// The states of the dopamine load slider. Each leads to the next: regulated
// dopamine builds anticipation, which leads to stacking and finally to fried
// receptors. Regulated is a slow rise that settles. Anticipating is a spike that
// drops below baseline. Stacking repeats that, deeper each time. Fried is traced
// from the concept chart.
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
  return amp * Math.sin(2 * Math.PI * 3.5 * u ** 2.2) * (1 - smooth(0.3, 1, u));
}

// Rises gently with its event and stays on
const hold = ([peak, , rise], t) => smooth(peak - rise * 3, peak + rise * 3, t);

// How a stop uses the grid. Anything it leaves out takes the value here.
const STILL = {
  round: 0,     // rings instead of a tall core
  rings: 0,     // the graph's highs travel as rings that thin out and fade
  stack: 0,     // bands above and below the centre
  push: 0.34,   // how far a band moves the form
  dissolve: 0,  // bands fade away again on their way out
  pile: 0,      // a second run of bands comes in over the first
  cross: 0,     // vertical bands cut through the horizontal ones
  flow: 0.6,    // how much of the graph fits between the centre and the edge
  speed: 1,     // whole turns of each layer per loop
  detail: 1,    // fineness of the layers
  fine: 0,      // share of cells that are split into smaller ones
  chaos: 0,     // broken symmetry, receptors and accent colour
  allover: 0,   // resists the edge fade
  rich: 0,      // acid: how many colour layers show, and how finely the dots do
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
// deeper band. An intricate state also gets a thin answer to every hit on the
// other side, and slivers between hits.
function bandsFrom({ events, intricate }, side, complexity) {
  const biggest = Math.max(...events.map(([, amp]) => amp));
  const marks = events.flatMap(([peak, amp], i) => {
    const size = amp / biggest, near = i % 2 === side, next = events[i + 1]?.[0];
    if (!intricate) return near ? [[peak, size, shown(events, i, complexity)]] : [];
    const sliver = next - peak > 0.045 && (i % 3 !== 1 || near) ? [[(peak + next) / 2, near ? 0.3 : 0.12, smooth(0.5, 1, complexity)]] : [];
    return [[peak, near ? 0.45 + 0.55 * size : 0.4 * size, shown(events, i, complexity)], ...sliver];
  });
  return marks.map(([place, size, seen], i) => {
    const before = marks[i - 1]?.[0] ?? -place, after = marks[i + 1]?.[0] ?? 2 - place;
    const room = Math.min(place - before, after - place) / 2;
    return [place, (0.55 + 0.45 * size) * seen, Math.min(0.085, room * (0.55 + 0.7 * size))];
  });
}

// Bands for a state whose hits have a full course: a thick band, two or three thin
// ones after it, and then the dip, where the form closes in. Hits lead above and
// below the centre in turn, and answer more quietly on the other side.
function courseFrom({ events }, side, complexity) {
  return events.flatMap(([peak, amp, , fall, dip, dipLength], i) => {
    const near = i % 2 === side, seen = shown(events, i, complexity), size = Math.min(1, amp / 1.2) * (near ? 1 : 0.55);
    const half = 0.016 + 0.03 * size, thin = seen * size * smooth(0.2, 0.7, complexity);
    return [
      [peak, (0.45 + 0.55 * size) * seen, half],
      [peak + half + 0.02, 0.6 * thin, 0.011],
      [peak + half + 0.042, 0.38 * thin, 0.008],
      [peak + fall * 0.6 + dipLength * 0.42, -dip * seen * (near ? 1 : 0.7), dipLength * 0.5],
    ];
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
// Each state is made out of the one before it. Regulated is rings that settle.
// Anticipating adds small bands that disturb them and dissolve. In Stacking the
// bands no longer dissolve and pile up all over. Fried cuts vertical bands through
// that same pile.
export const STATES = {
  regulated: {
    number: "01", name: "Regulated", note: "One full swell. It thins out and settles.",
    // One slow build with a broad top, which never drops below baseline
    events: [[0.3, 1, 0.26, 0.45, 0, 0.05, 0.55]],
    shape: swell,
    motion: { round: 1, rings: 1, flow: 0.55 },
    layersAt: () => layers(() => 0),
    colors: { bg: "#5f9e86", ink: "#0c1f18", paper: "#e9f5ee", accent: "#ffd9a0" },
  },
  anticipation: {
    number: "02", name: "Anticipating", ease: 1.3, note: "A sharp spike, then a drop below baseline.",
    // A sharp spike, then a drop below baseline and a slow way back. A smaller one follows.
    events: [[0.12, 1.25, 0.05, 0.11, 0.42, 0.4, 0.3], [0.64, 0.7, 0.045, 0.09, 0.26, 0.28, 0.22]],
    shape: swell,
    motion: { rich: 0.33, round: 1, rings: 1, stack: 0.35, dissolve: 1, flow: 0.55, fine: 0.03, chaos: 0.02 },
    layersAt(t) { return layers((k) => 0.07 * hold(this.events[k % 2], t)); },
    // Regulated's pace, with a surge of spreading as each build comes in
    tempo(t) { return 1 + 1.7 * Math.min(1, Math.max(0, ...this.events.map((e) => pulse(e, this.shape, t))) / 1.25); },
    colors: { bg: "#d0a63c", ink: "#1c1404", paper: "#fff3d1", accent: "#e8502a" },
  },
  stacking: {
    number: "03", name: "Stacking", note: "High after high, and every drop is deeper.",
    // Highs that come sooner and sooner, each with a deeper drop than Anticipating's
    events: [
      [0.07, 1.05, 0.03, 0.05, 0.6, 0.13, 0.1], [0.23, 0.6, 0.03, 0.045, 0.7, 0.12, 0.1], [0.37, 1.15, 0.03, 0.045, 0.8, 0.11, 0.1],
      [0.5, 0.55, 0.025, 0.04, 0.65, 0.1, 0.09], [0.62, 1, 0.025, 0.04, 0.9, 0.095, 0.09], [0.73, 0.7, 0.025, 0.04, 0.75, 0.09, 0.08],
      [0.84, 1.2, 0.025, 0.04, 1, 0.13, 0.08],
    ],
    shape: swell,
    motion: { rich: 0.6, stack: 1, pile: 0.25, push: 0.6, flow: 0.7, fine: 0.2, chaos: 0.08, allover: 0.6 },
    layersAt(t) { return layers((k) => 0.4 * hold(this.events[k % 7], t)); },
    // So much moves here that a slower playhead looks as fast as those surges. After four
    // of its big hits it stutters up to Fried's pace, in three quick beats.
    tempo(t) {
      const beats = [0.09, 0.39, 0.64, 0.86].flatMap((at) => [at, at + 0.015, at + 0.03]);
      return 0.55 + 1.75 * beats.reduce((sum, at) => sum + swell((t - at) / 0.0075), 0);
    },
    colors: { bg: "#e8742a", ink: "#1a0b04", paper: "#ffe6cc", accent: "#ffd23f" },
  },
  fried: {
    number: "04", name: "Fried", note: "The pile collapses in on itself, in every direction.",
    events: [0.705, 0.541, 0.415, 0.304, 0.232, 0.164, 0.121, 0.087, 0.063, 0.043]
      .map((amp, i) => [0.072 + i * 0.0944, amp, 0.0255, 0.0255, 0, 0.05, 0.05]),
    shape: parabola,
    motion: { rich: 1, stack: 1, pile: 0.6, push: 0.4408, cross: 1, flow: 0.6, speed: 2, fine: 0.45, chaos: 0.7, allover: 1 }, intricate: true,
    layersAt(t) { return layers((k) => (k < 5 ? 0.45 : 0.1) + 0.1 * mean(this.events.map((e) => hold(e, t)))); },
    colors: { bg: "#9a918c", ink: "#1b1b1b", paper: "#f1ece6", accent: "#e8742a" },
  },
};

export const STOPS = Object.values(STATES);

const lerp = (a, b, f) => a + (b - a) * f;

// The two stops around a load, and how far it is from the first to the second.
// `ease` starts a change sooner where it would otherwise all happen at the end.
function between(load) {
  const i = Math.min(STOPS.length - 2, Math.floor(load));
  return [STOPS[i], STOPS[i + 1], 1 - (1 - (load - i)) ** (STOPS[i].ease ?? 1)];
}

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

// Layers build along the graph, then ease off again so its end meets its start
function layersAt(load, t) {
  const [a, b, f] = between(load), end = smooth(0.86, 1, t);
  const of = (stop) => stop.layersAt(t).map((w, k) => lerp(w, stop.layersAt(0)[k], end));
  const y = of(b);
  return of(a).map((w, k) => lerp(w, y[k], f));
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

// How fast the playhead moves at a point in the loop, where 1 is Regulated and Fried.
// Only the pace varies, so every moment of the loop looks the same at any speed.
export function tempoAt(load, t) {
  const [a, b, f] = between(load);
  return lerp(a.tempo?.(t) ?? 1, b.tempo?.(t) ?? 1, f);
}

// How long one loop really takes, in seconds
export function loopSeconds(load, loop) {
  const steps = 400;
  return loop * mean(Array.from({ length: steps }, (_, i) => 1 / tempoAt(load, (i + 0.5) / steps)));
}

export function colorsAt(load) {
  const [a, b, f] = between(load);
  const channel = (hex, i) => parseInt(hex.slice(i, i + 2), 16);
  return Object.fromEntries(Object.keys(a.colors).map((key) => [key, "#" + [1, 3, 5].map((i) =>
    Math.round(lerp(channel(a.colors[key], i), channel(b.colors[key], i), f)).toString(16).padStart(2, "0")).join("")]));
}

// How far the bands reach along the graph, above or below the centre
function outlineAt(load, side, complexity) {
  const [a, b, f] = between(load);
  const of = (stop) => (!stop.motion.stack ? [] : (stop.intricate ? bandsFrom : courseFrom)(stop, side, complexity));
  const [x, y] = [of(a), of(b)];
  // Before Anticipating there are no bands yet. Its own set comes in as a whole.
  const bands = x.length ? morph(x, y, f) : y;
  return (t) => bandAt(bands.filter(([, , half]) => half > 0), t);
}

export const layerGain = (complexity) => 0.25 + 0.95 * complexity;

// For the panel: the graph as a line, and how busy the image is as a fill
export function timeline(load, complexity) {
  const graph = graphAt(load, complexity), { fine, chaos } = motionAt(load);
  const busy = (t) => 0.5 * mean(layersAt(load, t)) * layerGain(complexity) + 0.2 * fine + 0.3 * chaos + 0.12 * Math.max(0, graph(t));
  return [graph, busy];
}

// The graph as one soft wave, for the acid effect: smoothed, centred on 0 and
// brought to about the same strength in every state. It stays gentler where highs
// crowd together, so it never competes with the bands.
function waveAt(load, complexity) {
  const graph = graphAt(load, complexity), steps = 256, reach = 33;
  const raw = Array.from({ length: steps }, (_, i) => graph(i / steps));
  const soft = raw.map((_, i) => {
    let sum = 0, total = 0;
    for (let k = -reach; k <= reach; k++) {
      const w = Math.exp(-0.5 * (k / 11) ** 2);
      sum += w * raw[(i + k + steps) % steps];
      total += w;
    }
    return sum / total;
  });
  const middle = mean(soft), spread = Math.sqrt(mean(soft.map((v) => (v - middle) ** 2)));
  const gain = Math.min(6, 1 / (spread || 1));
  return (t) => {
    const x = t * steps, i = Math.floor(x) % steps;
    return (lerp(soft[i], soft[(i + 1) % steps], x % 1) - middle) * gain;
  };
}

export const CURVE_SAMPLES = 1024;
export const CURVE_ROWS = 2 + LAYERS / 4;

// Lookup texture for the shader. Row 0 is [graph, rings, wave, 0], the next rows hold the
// layer strengths, four to a pixel, and the last is [bands above, bands below, 0, 0].
export function curveData(load, complexity) {
  const data = new Float32Array(CURVE_SAMPLES * CURVE_ROWS * 4);
  const graph = graphAt(load, complexity), rings = trainAt(load, complexity), gain = layerGain(complexity), wave = waveAt(load, complexity);
  const [above, below] = [0, 1].map((side) => outlineAt(load, side, complexity));
  for (let i = 0; i < CURVE_SAMPLES; i++) {
    const t = (i + 0.5) / CURVE_SAMPLES;
    [graph(t), rings(t), wave(t), 0, ...layersAt(load, t).map((w) => w * gain), above(t), below(t)].forEach((value, n) => {
      data[(Math.floor(n / 4) * CURVE_SAMPLES + i) * 4 + (n % 4)] = value;
    });
  }
  return data;
}
