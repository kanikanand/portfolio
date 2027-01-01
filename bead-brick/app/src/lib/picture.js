/* Turning any picture into beads from the box. */
import { dist, hexLab, lab, linear } from './color.js';
import { SIZES, colOf, neighbours } from './weave.js';

export const areaCols = (s, n) => (s.place === 'around' ? n : n / 2);
export function place(g, img, s, w, h) { // zoom 1 just fills the area
  const k = Math.max(w / img.width, h / img.height) * s.zoom;
  g.save(); g.translate(w / 2 + s.x * w, h / 2 + s.y * h); g.rotate((s.rot * Math.PI) / 180); g.imageSmoothingQuality = 'high';
  g.drawImage(img, (-img.width * k) / 2, (-img.height * k) / 2, img.width * k, img.height * k); g.restore();
}
export function toBeads(img, s, n, levels, size, box) {
  const { w: bw, h: bh } = SIZES[size], cw = 8, ch = 2 * Math.round((4 * bh) / bw), cols = areaCols(s, n), W = cols * cw, H = ((levels + 1) / 2) * ch;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d', { willReadFrequently: true }); place(g, img, s, W, H);
  const px = g.getImageData(0, 0, W, H).data, pts = new Array(W * H), cache = new Map();
  for (let i = 0; i < pts.length; i++) {
    if (px[i * 4 + 3] < 128) continue;
    const a = px[i * 4] & 252, b = px[i * 4 + 1] & 252, c = px[i * 4 + 2] & 252, k = (a << 16) | (b << 8) | c; let v = cache.get(k);
    if (!v) { v = { p: lab(linear(a), linear(b), linear(c)), k: -1 }; v.p[0] = (v.p[0] - 0.6) * s.contrast + 0.6 + s.light; cache.set(k, v); } pts[i] = v;
  }
  let beads = box.filter((b) => b.have).map((b) => ({ id: b.id, p: hexLab(b.hex) }));
  const near = (p, list) => list.reduce((m, b, i) => { const d = dist(p, b.p, 1, 1.4); return d < m[0] ? [d, i] : m; }, [1e9, 0])[1];
  const used = beads.map(() => 0); for (const v of pts) if (v) used[near1(v)]++;
  function near1(v) { return v.k < 0 ? (v.k = near(v.p, beads)) : v.k; }
  beads = beads.map((b, i) => [used[i], b]).sort((a, b) => b[0] - a[0]).slice(0, s.colours).map((x) => x[1]); for (const v of cache.values()) v.k = -1;
  const bg = beads[0].id;
  const rows = Array.from({ length: levels }, (_, l) => Array.from({ length: n / 2 }, (_, i) => {
    let c = colOf(l, i); if (c >= cols) { if (s.place === 'front') return bg; c = s.place === 'mirror' ? n - 1 - c : c - cols; }
    const vote = beads.map(() => 0), y0 = (l * ch) / 2; let t = 0;
    for (let y = y0; y < y0 + ch; y++) for (let x = c * cw; x < (c + 1) * cw; x++) { const v = pts[y * W + x]; if (v) { vote[near1(v)]++; t++; } }
    return t < (cw * ch) / 2 ? bg : beads[vote.indexOf(Math.max(...vote))].id;
  }));
  if (!s.tidy) return rows;
  return rows.map((r, l) => r.map((id, i) => { // a bead alone among another colour joins it
    const m = {}; for (const [a, b] of neighbours(l, i, n, levels)) m[rows[a][b]] = (m[rows[a][b]] || 0) + 1;
    if (m[id]) return id; const [k, v] = Object.entries(m).sort((a, b) => b[1] - a[1])[0]; return v >= 3 ? +k : id;
  }));
}
