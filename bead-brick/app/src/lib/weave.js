/* How a peyote tube is laid out.
   The first ring of n beads settles into two "levels" (every other bead drops half a bead),
   and every later row of n/2 beads adds one more level. People count the ring as row 1, so:
     level 0 and 1 = row 1, level 2 = row 2, level 3 = row 3 ...
   A design is an array of levels, each an array of n/2 colour ids, left to right. */
export const SIZES = {
  8: { name: 'Seed beads 8/0 (medium)', w: 2.3, h: 2.9 },
  11: { name: 'Seed beads 11/0 (small)', w: 1.6, h: 2.2 },
  d: { name: 'Delica 11/0 (tiny cylinders)', w: 1.35, h: 1.65 },
  6: { name: 'Seed beads 6/0 (large)', w: 3, h: 4 },
};
// A standard disposable lighter, in mm, measured through the middle of the beads around it
export const LIGHTER = { flat: 8.5, r: 6.75, tall: 68, hood: 13.6 };
export const AROUND = 2 * LIGHTER.flat + 2 * Math.PI * LIGHTER.r;

export const fitAround = (size) => 2 * Math.round(AROUND / SIZES[size].w / 2);
export const fitLevels = (size) => Math.round((2 * LIGHTER.tall) / SIZES[size].h) - 1;
export const rowsOf = (levels) => levels - 1;
export const rowOfLevel = (l) => Math.max(1, l);
export const levelsOfRow = (row) => (row === 1 ? [0, 1] : [row]);
export const colOf = (level, i) => 2 * i + (level % 2);
export const slotOf = (level, col) => (col % 2 === level % 2 ? (col - (level % 2)) / 2 : -1);
export const coverTall = (levels, size) => ((levels + 1) / 2) * SIZES[size].h;

/** Beads of a row in the order they are added, as [level, slot]. Each row starts one bead further round. */
export function stitchOrder(row, n) {
  if (row === 1) return Array.from({ length: n }, (_, c) => [c % 2, (c - (c % 2)) / 2]);
  const start = (row - 1) % n;
  return Array.from({ length: n / 2 }, (_, k) => { const c = (start + 2 * k + (start % 2 === row % 2 ? 0 : 1)) % n; return [row, (c - (row % 2)) / 2]; });
}
export function neighbours(l, i, n, levels) {
  const c = colOf(l, i);
  return [[l - 1, c - 1], [l - 1, c + 1], [l + 1, c - 1], [l + 1, c + 1], [l - 2, c], [l + 2, c]]
    .filter(([a]) => a >= 0 && a < levels).map(([a, b]) => [a, slotOf(a, (b + n) % n)]);
}
/** Runs of one colour along a row: [[id, count], ...] */
export function runs(rows, row, n, see = (x) => x) {
  const out = [];
  for (const [l, i] of stitchOrder(row, n)) { const id = see(rows[l][i]), e = out.at(-1); if (e && e[0] === id) e[1]++; else out.push([id, 1]); }
  return out;
}
/** The whole pattern in words, joining rows that are the same. */
export function inWords(rows, n, see, name) {
  const out = [];
  for (let r = 1; r <= rowsOf(rows.length); r++) {
    const u = runs(rows, r, n, see), same = u.length === 1, text = u.map(([id, k]) => `${k} ${name(id)}`).join(', ');
    const e = out.at(-1);
    if (e && same && e.same && r > 2 && e.text === text) e.to = r; else out.push({ from: r, to: r, text, same });
  }
  return out;
}
export function count(rows, see = (x) => x) { const m = {}; for (const r of rows) for (const x of r) { const id = see(x); m[id] = (m[id] || 0) + 1; } return m; }
/** Keep a hand-made or photo-read design when the cover size changes. */
export function resize(rows, n, levels) {
  const half = n / 2;
  return Array.from({ length: levels }, (_, l) => { const src = rows[Math.min(l, rows.length - 1)]; return Array.from({ length: half }, (_, i) => src[Math.floor((i * src.length) / half)]); });
}
export const stripes = (list, n) => list.flatMap(([id, k]) => Array.from({ length: k }, () => new Array(n / 2).fill(id)));

/** Where a point s mm round from the middle of the front sits: x sideways, z towards you, nx/nz which way it faces. */
export function outline(s, scale = 1, grow = 0) {
  const A = (LIGHTER.flat / 2) * scale, r = LIGHTER.r * scale, B = r + grow, arc = Math.PI * r, per = 4 * A + 2 * arc;
  s = ((s % per) + per) % per;
  if (s < A) return { x: s, z: B, nx: 0, nz: 1 };
  s -= A;
  if (s < arc) { const a = s / r; return { x: A + B * Math.sin(a), z: B * Math.cos(a), nx: Math.sin(a), nz: Math.cos(a) }; }
  s -= arc;
  if (s < 2 * A) return { x: A - s, z: -B, nx: 0, nz: -1 };
  s -= 2 * A;
  if (s < arc) { const a = s / r; return { x: -A - B * Math.sin(a), z: -B * Math.cos(a), nx: -Math.sin(a), nz: -Math.cos(a) }; }
  return { x: s - arc - A, z: B, nx: 0, nz: 1 };
}
