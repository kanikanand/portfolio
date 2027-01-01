import { mix, textOn } from './color.js';
import { AROUND, LIGHTER, SIZES, colOf, coverTall, outline, rowOfLevel, stitchOrder } from './weave.js';

export function prepare(cv, w, h, k = Math.min(3, window.devicePixelRatio || 1)) {
  cv.width = Math.round(w * k); cv.height = Math.round(h * k); cv.style.width = w + 'px'; cv.style.height = h + 'px';
  const g = cv.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); return g;
}
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, Math.max(0.1, w), Math.max(0.1, h), Math.max(0, Math.min(r, w / 2, h / 2))); };

export const CHART = { left: 34, top: 24 };
export const chartSize = (n, levels, cw, size) => ({ w: CHART.left + n * cw + 6, h: CHART.top + ((levels + 1) / 2) * cw * (SIZES[size].h / SIZES[size].w) + 6 });
export function drawChart(g, { rows, n, size, cw, bead, see, numbers, current = 0, ink }) {
  const ch = (cw * SIZES[size].h) / SIZES[size].w, { left: X, top: Y } = CHART, half = ch / 2, every = half >= 11.5 ? 1 : half >= 6 ? 2 : 5;
  g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = ink; g.font = '500 13px Rubik,sans-serif';
  g.fillText('Front', X + (n / 4) * cw, 11); g.fillText('Back', X + ((3 * n) / 4) * cw, 11);
  rows.forEach((r, l) => {
    const row = rowOfLevel(l), y = Y + l * half; g.globalAlpha = current && row > current ? 0.32 : 1;
    r.forEach((id, i) => {
      const u = see(id), hex = bead(u).hex, x = X + colOf(l, i) * cw;
      g.fillStyle = hex; rr(g, x + 0.5, y + 0.5, cw - 1, ch - 1, cw * 0.32); g.fill(); g.strokeStyle = mix(hex, '#1d1324', 0.38); g.lineWidth = 0.9; g.stroke();
      if (numbers && cw >= 12.5) { g.fillStyle = textOn(hex); g.font = `500 ${Math.min(14, cw * 0.62)}px Rubik,sans-serif`; g.fillText(bead(u).no, x + cw / 2, y + ch * 0.53); }
    });
    g.globalAlpha = 1;
    if (l > 0 && (row === current || ((row === 1 || row % every === 0) && Math.abs(row - current) * half > 12))) { g.font = `${row === current ? 700 : 400} 12px Rubik,sans-serif`; g.fillStyle = ink; g.textAlign = 'right'; g.fillText(row, X - 7, y + half * (row === 1 ? 0.9 : 1)); g.textAlign = 'center'; }
  });
  g.strokeStyle = ink; g.lineWidth = 1; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(X + (n / 2) * cw, Y - 4); g.lineTo(X + (n / 2) * cw, Y + (rows.length + 1) * half + 3); g.stroke(); g.setLineDash([]);
  if (current) {
    const cells = stitchOrder(current, n);
    for (const [l, i] of cells) { rr(g, X + colOf(l, i) * cw, Y + l * half, cw, ch, cw * 0.34); g.strokeStyle = '#1d1324'; g.lineWidth = 3.6; g.stroke(); g.strokeStyle = '#ffd21f'; g.lineWidth = 2; g.stroke(); }
    const [l, i] = cells[0], x = X + (colOf(l, i) + 0.5) * cw, y = Y + l * half + ch / 2, r = Math.max(4, cw * 0.36);
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#1d1324'; g.fill(); g.fillStyle = '#ffd21f'; g.beginPath(); g.moveTo(x - r * 0.35, y - r * 0.55); g.lineTo(x + r * 0.6, y); g.lineTo(x - r * 0.35, y + r * 0.55); g.fill();
  }
}
export function hitChart(x, y, { rows, n, size, cw }) {
  const half = (cw * SIZES[size].h) / SIZES[size].w / 2, c = Math.floor((x - CHART.left) / cw), v = (y - CHART.top) / half;
  if (c < 0 || c >= n) return null;
  for (let l = c % 2; l < rows.length; l += 2) if (v >= l && v < l + 2) return [l, (c - (l % 2)) / 2];
  return null;
}

function glass(g, x, y, w, h, hex, finish, dim) { // a bead lying on its side: bright silver core, darker glass round it
  if (w < 0.6) return;
  const edge = mix(hex, '#150c1a', (finish === 'silver' ? 0.42 : finish === 'clear' ? 0.25 : 0.12) + dim * 0.42), core = mix(mix(hex, '#ffffff', finish === 'silver' ? 0.3 : 0.1), '#150c1a', dim * 0.45);
  g.fillStyle = edge; rr(g, x, y, w, h, Math.min(w, h) * 0.42); g.fill();
  g.fillStyle = core; rr(g, x + w * 0.13, y + h * (finish === 'silver' ? 0.27 : 0.16), w * 0.74, h * (finish === 'silver' ? 0.42 : 0.6), h * 0.16); g.fill();
  if (finish !== 'matte') { g.fillStyle = `rgba(255,255,255,${0.5 * (1 - dim)})`; rr(g, x + w * 0.24, y + h * 0.33, w * 0.3, h * 0.1, h * 0.05); g.fill(); }
}
/** The cover on its lighter, turned by `turn` degrees. 0 shows the front. */
export function drawLighter(g, w, h, { rows, n, size, bead, see, turn, colour }) {
  const t = (turn * Math.PI) / 180, cs = Math.cos(t), sn = Math.sin(t), { w: bw, h: bh } = SIZES[size], scale = (n * bw) / AROUND, tall = coverTall(rows.length, size);
  const long = Math.max(LIGHTER.tall, tall), k = Math.min((h - 26) / (long + LIGHTER.hood), (w - 24) / (2 * (LIGHTER.flat / 2 + LIGHTER.r) * Math.max(1, scale) + 3.5)), X = w / 2, Y = (h - 10 - (long + LIGHTER.hood) * k) / 2, top = Y + LIGHTER.hood * k;
  // the lighter itself is slimmer than the cover: about 19 x 10.5 mm
  const a = 4.3, r = 5.2, hw = (a * Math.abs(cs) + r) * k, side = (f) => { const q = g.createLinearGradient(X - hw, 0, X + hw, 0); f.forEach(([p, c]) => q.addColorStop(p, c)); return q; };
  const plastic = side([[0, mix(colour, '#150c1a', 0.45)], [0.22, mix(colour, '#ffffff', 0.28)], [0.5, colour], [1, mix(colour, '#150c1a', 0.5)]]), metal = side([[0, '#6d6c70'], [0.25, '#efeeec'], [0.5, '#aaa9ab'], [0.78, '#dddcda'], [1, '#69686d']]);
  g.fillStyle = 'rgba(20,10,26,.35)'; g.beginPath(); g.ellipse(X + 6, top + long * k + 3, hw * 1.35, 7, 0, 0, 7); g.fill();
  g.fillStyle = plastic; rr(g, X - hw, top - 1, hw * 2, LIGHTER.tall * k, 4); g.fill();
  const cut = Math.max(-hw, Math.min(hw, (0.6 * cs + r * sn) * k)), left = cs >= 0, m = left ? [X - hw, X + cut] : [X + cut, X + hw], b = left ? [X + cut, X + hw] : [X - hw, X + cut];
  if (Math.abs(cs) < 0.25) { g.fillStyle = sn > 0 ? metal : plastic; rr(g, X - hw, Y, hw * 2, LIGHTER.hood * k, 7); g.fill(); if (sn > 0) { g.fillStyle = colour; for (const d of [-0.42, 0, 0.42]) { rr(g, X + d * hw - 1.5, Y + 3 * k, 3, 5 * k, 2); g.fill(); } } }
  else {
    const lip = 0.9 * k;
    if (b[1] - b[0] > 1) { g.fillStyle = plastic; g.fillRect(b[0], Y + 3, b[1] - b[0], LIGHTER.hood * k); rr(g, b[0] - (left ? 0 : lip), Y, b[1] - b[0] + lip, 3 * k, 5); g.fill(); }
    if (m[1] - m[0] > 1) { g.fillStyle = metal; rr(g, m[0], Y, m[1] - m[0], LIGHTER.hood * k, 5); g.fill(); g.fillRect(m[0], Y + 6, m[1] - m[0], LIGHTER.hood * k - 6); g.strokeStyle = '#77767a'; g.lineWidth = 1; g.strokeRect((m[0] + m[1]) / 2 - k, Y + 7 * k, 2 * k, 2 * k); }
  }
  const px = (s) => { const o = outline(s, scale, 1.1); return [X + (o.x * cs + o.z * sn) * k, -o.nx * sn + o.nz * cs]; }, cols = [];
  for (let c = 0; c < n; c++) { const p = px((c - n / 4) * bw), q = px((c + 1 - n / 4) * bw), z = px((c + 0.5 - n / 4) * bw)[1]; if (z > 0.04 && q[0] > p[0]) cols.push([c, p[0], q[0], z]); }
  cols.sort((p, q) => p[3] - q[3]);
  for (const [c, x0, x1, z] of cols) { g.fillStyle = '#1d1324'; g.fillRect(x0, top + ((c % 2) / 2 + 0.3) * bh * k, x1 - x0, ((rows.length - 1 - (c % 2)) >> 1) * bh * k); for (let l = c % 2; l < rows.length; l += 2) { const d = bead(see(rows[l][(c - (l % 2)) / 2])); glass(g, x0 + 0.3, top + (l / 2) * bh * k + 0.3, x1 - x0 - 0.6, bh * k - 0.6, d.hex, d.finish, 1 - z); } }
}
