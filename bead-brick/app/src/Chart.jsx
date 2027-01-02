import { useEffect, useRef } from 'react';
import { chartSize, drawChart, hitChart, prepare } from './lib/draw.js';
import { SIZES, neighbours, rowOfLevel, levelsOfRow } from './lib/weave.js';
import { useSize } from './useSize.js';

export default function Chart({ doc, change, ui, put, pattern, row, ink }) {
  const wrap = useRef(), cv = useRef(), size = useSize(wrap), drag = useRef(null), { rows, n } = doc;
  const room = window.innerWidth < 720 ? size.vh * 0.55 : Math.max(380, size.vh - 330), ratio = SIZES[doc.size].h / SIZES[doc.size].w;
  let cw = Math.min(30, (size.w - 42) / n, (room - 30) / (((rows.length + 1) / 2) * ratio)); if (ui.big) cw = Math.max(23, cw * 1.5); cw = Math.max(5, cw);
  const geo = { ...pattern, cw };
  useEffect(() => {
    if (size.w < 60) return; const { w, h } = chartSize(n, rows.length, cw, doc.size);
    drawChart(prepare(cv.current, w, h), { ...geo, numbers: true, current: ui.tool === 'follow' ? row : 0, ink: getComputedStyle(document.body).color });
  });
  const paint = (e) => {
    const b = cv.current.getBoundingClientRect(), h = hitChart(e.clientX - b.left, e.clientY - b.top, geo); if (!h) return; const [l, i] = h;
    if (ui.tool === 'follow') return put({ row: rowOfLevel(l) });
    const id = drag.current;
    change((d) => {
      if (ui.tool === 'bead') return d.rows[l][i] === ink ? d : { ...d, rows: d.rows.map((r, a) => (a === l ? r.map((x, k) => (k === i ? ink : x)) : r)) };
      if (ui.tool === 'row') { const ls = levelsOfRow(rowOfLevel(l)); return ls.every((a) => d.rows[a].every((x) => x === ink)) ? d : { ...d, rows: d.rows.map((r, a) => (ls.includes(a) ? r.map(() => ink) : r)) }; }
      const from = d.rows[l][i]; if (from === ink) return d;
      const next = d.rows.map((r) => r.slice()), q = [[l, i]]; next[l][i] = ink;
      while (q.length) { const [a, k] = q.pop(); for (const [x, y] of neighbours(a, k, d.n, next.length)) if (next[x][y] === from) { next[x][y] = ink; q.push([x, y]); } }
      return { ...d, rows: next };
    }, 'paint' + id);
  };
  const paints = ui.tool !== 'follow';
  return (
    <div id="chartbox" ref={wrap}><canvas ref={cv} role="img" aria-label="Peyote bead chart. Every row is written out in words below." style={{ cursor: paints ? 'crosshair' : 'pointer', touchAction: paints && !ui.big ? 'none' : 'auto' }}
      onPointerDown={(e) => { if (e.button) return; drag.current = Date.now(); if (ui.big && e.pointerType === 'touch') return; try { cv.current.setPointerCapture(e.pointerId); } catch { /* fine */ } paint(e); }}
      onPointerMove={(e) => { if (drag.current && paints && ui.tool !== 'patch' && !(ui.big && e.pointerType === 'touch')) paint(e); }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
      onClick={(e) => { if (ui.big && e.nativeEvent.pointerType === 'touch') { drag.current = Date.now(); paint(e); drag.current = null; } }} /></div>
  );
}
