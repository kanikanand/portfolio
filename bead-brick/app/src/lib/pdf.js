import { jsPDF } from 'jspdf';
import { mix, rgb, textOn } from './color.js';
import { SIZES, colOf, count, inWords, rowOfLevel, rowsOf } from './weave.js';
import { drawLighter, prepare } from './draw.js';

const INK = [29, 19, 36], GREY = [105, 92, 112];
/** A4: the chart with its colour key, then what to gather and how to stitch, then every row in words with tick boxes. */
export function makePdf({ rows, n, size, box, bead, see, colour }) {
  const d = new jsPDF({ unit: 'mm', format: 'a4', compress: true }), m = count(rows, see), used = box.filter((b) => m[b.id]), total = rowsOf(rows.length);
  const t = (s, x, y, pt = 10, bold = false, c = INK, o) => { d.setFont('helvetica', bold ? 'bold' : 'normal'); d.setFontSize(pt); d.setTextColor(...c); d.text(s, x, y, o); };
  const chip = (b, x, y, w = 6, h = 7) => { d.setFillColor(...rgb(b.hex)); d.setDrawColor(...rgb(mix(b.hex, '#1d1324', 0.4))); d.setLineWidth(0.2); d.roundedRect(x, y, w, h, 1.5, 1.5, 'FD'); t(String(bead(b.id).no), x + w / 2, y + h / 2 + 1.25, 9, true, rgb(textOn(b.hex)), { align: 'center' }); };

  t('Lighter bead pattern', 15, 17, 20, true); t(`${total} rows. Row 1 is a ring of ${n} beads; every other row adds ${n / 2}.`, 15, 24, 10.5, false, GREY);
  const ratio = SIZES[size].h / SIZES[size].w, keyRows = Math.ceil(used.length / 4), room = 297 - 36 - 16 - keyRows * 9.5, cw = Math.min(170 / n, room / (((rows.length + 1) / 2) * ratio)), ch = cw * ratio, X = 15 + 8 + (172 - n * cw) / 2, Y = 36;
  t('Front', X + (n / 4) * cw, Y - 3, 10, true, INK, { align: 'center' }); t('Back', X + ((3 * n) / 4) * cw, Y - 3, 10, true, INK, { align: 'center' });
  d.setLineWidth(0.12);
  rows.forEach((r, l) => {
    const y = Y + (l * ch) / 2, row = rowOfLevel(l);
    r.forEach((id, i) => { const b = bead(see(id)), x = X + colOf(l, i) * cw; d.setFillColor(...rgb(b.hex)); d.setDrawColor(...rgb(mix(b.hex, '#1d1324', 0.45))); d.roundedRect(x + 0.1, y + 0.1, cw - 0.2, ch - 0.2, cw * 0.28, cw * 0.28, 'FD'); t(String(b.no), x + cw / 2, y + ch / 2 + cw * 0.17, Math.min(9, cw * 1.35), false, rgb(textOn(b.hex)), { align: 'center' }); });
    if (l > 0 && (ch / 2 > 2.9 || row === 1 || row % 2 === 0)) t(String(row), X - 2, y + ch / 2 + 1, Math.min(8, ch * 1.3), false, INK, { align: 'right' });
  });
  const KY = Y + ((rows.length + 1) / 2) * ch + 7;
  used.forEach((b, i) => { const x = 15 + (i % 4) * 46, y = KY + Math.floor(i / 4) * 9.5; chip(b, x, y); t(d.splitTextToSize(b.name, 36)[0], x + 8, y + 4.7, 10); });

  d.addPage(); t('What you need', 15, 20, 16, true);
  used.forEach((b, i) => { const y = 27 + i * 9.5; chip(b, 15, y); t(b.name, 24, y + 4.8, 11); t(`${m[b.id]} beads (get about ${Math.ceil((m[b.id] * 1.1) / 5) * 5})`, 100, y + 4.8, 11, false, INK, { align: 'right' }); });
  let y = 27 + used.length * 9.5 + 6; t(`Bead size: ${SIZES[size].name}`, 15, y, 11); y += 14;
  const cv = document.createElement('canvas'); drawLighter(prepare(cv, 240, 560, 3), 240, 560, { rows, n, size, bead, see, turn: -14, colour }); d.addImage(cv.toDataURL('image/png'), 'PNG', 128, 14, 52, 121, undefined, 'FAST');
  y = Math.max(y, 146); t('How to read the chart', 15, y, 16, true); y += 8;
  const para = (s) => { d.setFont('helvetica', 'normal'); d.setFontSize(11); const L = d.splitTextToSize(s, 180); t(L, 15, y, 11); y += L.length * 5.4 + 3; };
  para('The number on a bead is its colour, the same as in the list above. The number at the side is the row. Start at the top and work down.');
  y += 5; t('How to stitch it', 15, y, 16, true); y += 8;
  para(`1.  Row 1: thread all ${n} beads and close them into a ring around the lighter. They settle into a zigzag, so row 1 looks two beads deep on the chart.`);
  para(`2.  Every row after that: add one bead, skip one bead, go through the next. Do that ${n / 2} times to get round.`);
  para('3.  To finish a row, go through its first bead again so the thread is ready for the next row. Each row therefore starts one bead further along. If a whole row is one colour you can start anywhere.');

  d.addPage(); t('Row by row', 15, 20, 16, true); t('Tick each line as you finish it.', 15, 26, 10, false, GREY); y = 35;
  for (const e of inWords(rows, n, see, (id) => bead(id).name)) {
    d.setFont('helvetica', 'normal'); d.setFontSize(11); const L = d.splitTextToSize(e.text + (e.to > e.from ? ' in each row' : ''), 140); if (y + L.length * 5 > 284) { d.addPage(); y = 20; }
    d.setDrawColor(...GREY); d.setLineWidth(0.3); d.rect(15, y - 3.4, 4, 4); t(e.to > e.from ? `Rows ${e.from} to ${e.to}` : `Row ${e.from}`, 23, y, 11, true); t(L, 55, y, 11); y += L.length * 5 + 2.6;
  }
  const p = d.getNumberOfPages(); for (let i = 1; i <= p; i++) { d.setPage(i); t(`${i} of ${p}`, 195, 291, 9, false, GREY, { align: 'right' }); }
  return d.output('blob');
}
