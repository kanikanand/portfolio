/* Reading a photo of finished beadwork back into a pattern. Pure functions over pixels, so they can be tested. */
import { hexLab, lab, linear, toHex } from './color.js';
import { AROUND, SIZES, colOf, outline } from './weave.js';

const at = (q, u, v) => [0, 1].map((k) => q[0][k] * (1 - u) * (1 - v) + q[1][k] * u * (1 - v) + q[2][k] * u * v + q[3][k] * (1 - u) * v);

/** Find the beads: the area with the most fine, sharp detail. Returns four corners as fractions, clockwise from top left. */
export function findBeads({ data, width, height }) {
  const S = 180, k = S / Math.max(width, height), W = Math.round(width * k), H = Math.round(height * k), e = new Float32Array(W * H);
  const Y = (x, y) => { const i = (Math.min(height - 1, y) * width + Math.min(width - 1, x)) * 4; return data[i] + data[i + 1] + data[i + 2]; };
  const d = Math.max(2, Math.round(Math.max(width, height) * 0.004));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { const px = Math.floor((x + a / 3) / k), py = Math.floor((y + b / 3) / k); s += Math.abs(Y(px, py) - Y(px, py + d)) + 0.5 * Math.abs(Y(px, py) - Y(px + d, py)); }
    e[y * W + x] = s;
  }
  const blur = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) if (x + i >= 0 && x + i < W && y + j >= 0 && y + j < H) { s += e[(y + j) * W + x + i]; n++; } blur[y * W + x] = s / n; }
  const top = [...blur].sort((a, b) => b - a)[Math.floor(W * H * 0.03)], on = blur.map((v) => (v > top * 0.42 ? 1 : 0));
  let best = []; const seen = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) if (on[i] && !seen[i]) {
    const q = [i], c = []; seen[i] = 1;
    while (q.length) { const p = q.pop(); c.push(p); const x = p % W; for (const t of [x && p - 1, x < W - 1 && p + 1, p - W, p + W]) if (t !== false && t >= 0 && t < W * H && on[t] && !seen[t]) { seen[t] = 1; q.push(t); } }
    if (c.length > best.length) best = c;
  }
  // trim stragglers: keep the columns, then the rows, that hold nearly as much detail as the busiest ones
  const inside = new Set(best), span = (len, sum, share) => {
    const p = Array.from({ length: len }, (_, i) => sum(i)), hi = p.slice().sort((x, y) => y - x)[Math.floor(len * 0.05)] * share, m = p.indexOf(Math.max(...p)); let lo = m, up = m;
    while (lo > 0 && p[lo - 1] >= hi) lo--; while (up < len - 1 && p[up + 1] >= hi) up++; return [lo, up + 1];
  };
  const [x0, x1] = span(W, (x) => { let s = 0; for (let y = 0; y < H; y++) if (inside.has(y * W + x)) s += blur[y * W + x]; return s; }, 0.35);
  const [y0, y1] = span(H, (y) => { let s = 0; for (let x = x0; x < x1; x++) if (inside.has(y * W + x)) s += blur[y * W + x]; return s; }, 0.3);
  let l = x0 / W, r = x1 / W, t = y0 / H, b = y1 / H;
  if (best.length < W * H * 0.01 || r - l < 0.05 || b - t < 0.1) [l, r, t, b] = [0.35, 0.65, 0.15, 0.85];
  return [[l, t], [r, t], [r, b], [l, b]];
}

/** How many levels the cover probably has, from its shape in the photo. */
export function guessLevels(quad, width, height, size) {
  const P = quad.map(([x, y]) => [x * width, y * height]), len = (a, b) => Math.hypot(P[a][0] - P[b][0], P[a][1] - P[b][1]);
  const w = (len(0, 1) + len(3, 2)) / 2, h = (len(0, 3) + len(1, 2)) / 2, mm = 24 / Math.max(1, w);
  return Math.min(119, Math.max(5, Math.round((2 * h * mm) / SIZES[size].h)));
}

function sample(img, quad, u, v, du, dv, across = 3) {
  const px = [];
  for (let a = -across; a <= across; a++) for (let b = -3; b <= 3; b++) {
    const [x, y] = at(quad, u + (a / across) * du, v + (b / 3) * dv), X = Math.floor(x * img.width), Yy = Math.floor(y * img.height);
    if (X < 0 || Yy < 0 || X >= img.width || Yy >= img.height) continue;
    const i = (Yy * img.width + X) * 4; px.push([img.data[i], img.data[i + 1], img.data[i + 2]]);
  }
  if (!px.length) return [0, 0, 0];
  px.sort((p, q) => q[0] + q[1] + q[2] - p[0] - p[1] - p[2]); // the lit core of a bead shows its colour best
  const k = Math.ceil(px.length * 0.4), m = [0, 0, 0];
  for (let i = 0; i < k; i++) for (let j = 0; j < 3; j++) m[j] += linear(px[i][j]) / k;
  return m;
}

/* Indoor light mutes colours and pulls them towards yellow. So the light (how dim, how muted, which tint) and the
   beads are worked out together: the best light is the one under which the beads in the box explain the photo. */
// Settled by comparing with a cover whose stripes were counted by hand, photographed from two sides
export const T = { wL: 0.5, wC: 8, edge: 0.002, prior: 0.0005 };
function fit(points, beads, path, weight = points.map(() => 1), all = false) {
  const P = beads.map((b) => hexLab(b.hex)); let best = { cost: Infinity };
  for (const mute of [0.25, 0.33, 0.42, 0.55, 0.75, 1]) for (const dim of [0.55, 0.65, 0.75, 0.85, 1]) for (const ta of [0, 0.01, 0.02]) for (const tb of [0, 0.015, 0.03, 0.045, 0.06]) {
    const wC = 1 / (mute + 0.12) ** 2, Q = P.map((p) => [p[0] * dim, p[1] * mute + ta, p[2] * mute + tb]);
    const r = path(points.map((p, i) => Q.map((q) => weight[i] * (T.wL * (p[0] - q[0]) ** 2 + wC * ((p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2)))));
    r.cost += points.length * T.prior * (1 - mute + tb * 8 + ta * 8); // prefer plain daylight when it explains things as well
    if (all) r.cost += 0.02 * (beads.length - new Set(r.ids).size); // every colour the person tapped should turn up somewhere
    if (r.cost < best.cost) best = r;
  }
  return best.ids.map((k) => beads[k].id);
}
const nearestEach = (cost) => { let t = 0; const ids = cost.map((c) => { const m = Math.min(...c); t += m; return c.indexOf(m); }); return { cost: t, ids }; };
function neverTwice(cost) { // the cheapest naming of stripes in which no two neighbours share a colour
  let prev = cost[0]; const back = [];
  for (let l = 1; l < cost.length; l++) {
    const o = prev.map((v, k) => [v, k]).sort((a, b) => a[0] - b[0]), from = (k) => (o[0][1] === k && o[1] ? o[1] : o[0]);
    back.push(cost[l].map((_, k) => from(k)[1])); prev = cost[l].map((c, k) => c + from(k)[0]);
  }
  let k = prev.indexOf(Math.min(...prev)); const ids = [k], total = prev[k];
  for (let l = back.length - 1; l >= 0; l--) { k = back[l][k]; ids.unshift(k); }
  return { cost: total, ids };
}
/** Cut the cover into stripes: [[start, end, mean colour], ...]. Each extra stripe has to earn its place. */
function cutStripes(pts) {
  const w = [0.3, T.wC, T.wC], N = pts.length, best = [0], cut = [0];
  const part = (a, b) => { const m = [0, 1, 2].map((k) => { let s = 0; for (let i = a; i < b; i++) s += pts[i][k]; return s / (b - a); }); let e = 0; for (let i = a; i < b; i++) for (let k = 0; k < 3; k++) e += w[k] * (pts[i][k] - m[k]) ** 2; return [e, m]; };
  for (let b = 1; b <= N; b++) { best[b] = Infinity; for (let a = Math.max(0, b - 30); a < b; a++) { const c = best[a] + part(a, b)[0] + T.edge + (b - a === 1 ? T.edge * 0.6 : 0); if (c < best[b]) { best[b] = c; cut[b] = a; } } }
  const out = []; for (let b = N; b > 0; b = cut[b]) out.unshift([cut[b], b, part(cut[b], b)[1]]);
  return out;
}

/** Returns { labels: levels x slots of group numbers, found: [hex seen in the photo], map: [bead id] }. */
export function readPhoto(img, quad, levels, n, size, striped, box, told = false) {
  const half = n / 2, scale = (n * SIZES[size].w) / AROUND, pitch = SIZES[size].w, wide = outline(AROUND / 4, 1, 1.1).x * scale, beads = box.filter((b) => b.have);
  const cols = Array.from({ length: half }, (_, c) => { const o = outline((c + 0.5 - half / 2) * pitch, scale, 1.1); return { c, u: 0.5 + o.x / wide / 2, z: o.nz }; });
  const shown = cols.filter((c) => c.z > 0.35 && c.u > 0.03 && c.u < 0.97), dv = 0.42 / ((levels + 1) / 2);
  const cell = (l, c) => sample(img, quad, c.u, (l / 2 + 0.5) / ((levels + 1) / 2), ((0.38 * pitch) / (2 * wide)) * Math.max(0.5, c.z), dv);
  let seen, labels;
  if (striped) {
    // one thin band straight across the flat of the cover per level, judged by its lit part
    seen = Array.from({ length: levels }, (_, l) => sample(img, quad, 0.5, (l / 2 + 0.5) / ((levels + 1) / 2), 0.28, dv * 0.48, 30));
    const cuts = cutStripes(seen.map((p) => lab(...p))), ids = fit(cuts.map((c) => c[2]), beads, neverTwice, cuts.map((c) => Math.sqrt(c[1] - c[0])), told);
    labels = cuts.flatMap(([a, b], k) => Array.from({ length: b - a }, () => new Array(half).fill(ids[k])));
  } else {
    const where = []; for (let l = 0; l < levels; l++) for (const c of shown) if (c.c % 2 === l % 2) where.push([l, c]);
    seen = where.map(([l, c]) => cell(l, c));
    const ids = fit(seen.map((p) => lab(...p)), beads, nearestEach, undefined, told), grid = {}; where.forEach(([l, c], i) => (grid[l + ',' + c.c] = ids[i]));
    const pick = (l, c) => { for (let k = 0; k <= half; k++) for (const t of [c - k, c + k]) if (grid[l + ',' + t] !== undefined) return grid[l + ',' + t]; return beads[0].id; };
    labels = Array.from({ length: levels }, (_, l) => Array.from({ length: half }, (_, i) => pick(l, colOf(l, i) % half)));
    seen = { where, seen };
  }
  const map = [...new Set(labels.flat())], sum = map.map(() => [0, 0, 0, 0]), add = (id, p) => { const s = sum[map.indexOf(id)]; if (s) { p.forEach((v, i) => (s[i] += v)); s[3]++; } };
  if (striped) seen.forEach((p, l) => add(labels[l][0], p)); else seen.where.forEach(([l, c], i) => add(labels[l][(c.c - (l % 2)) / 2], seen.seen[i]));
  const srgb = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  return { labels: labels.map((r) => r.map((id) => map.indexOf(id))), found: sum.map((s) => toHex(s.slice(0, 3).map((v) => srgb(v / (s[3] || 1))))), map };
}
