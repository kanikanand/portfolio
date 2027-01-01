import { useEffect, useRef } from 'react';
import { drawLighter, prepare } from './lib/draw.js';
import { coverTall } from './lib/weave.js';
import { useSize } from './useSize.js';

export default function Lighter({ doc, ui, put, pattern }) {
  const wrap = useRef(), cv = useRef(), size = useSize(wrap), last = useRef(null);
  const h = window.innerWidth < 720 ? 400 : Math.max(380, Math.min(640, size.vh - 300));
  useEffect(() => { if (size.w > 60) drawLighter(prepare(cv.current, size.w, h), size.w, h, { ...pattern, turn: ui.turn, colour: ui.colour }); });
  const spin = (t) => put({ turn: ((((t + 180) % 360) + 360) % 360) - 180 });
  return (
    <>
      <div ref={wrap}><canvas ref={cv} role="img" aria-label="The beaded cover on a lighter. Drag to turn it." style={{ touchAction: 'pan-y', cursor: 'grab' }}
        onPointerDown={(e) => { last.current = e.clientX; try { cv.current.setPointerCapture(e.pointerId); } catch { /* fine */ } }}
        onPointerMove={(e) => { if (last.current === null) return; spin(ui.turn + (e.clientX - last.current) * 0.8); last.current = e.clientX; }}
        onPointerUp={() => { last.current = null; }} onPointerCancel={() => { last.current = null; }} /></div>
      <label className="slide">Turn it<input type="range" min="-180" max="180" value={Math.round(ui.turn)} onChange={(e) => put({ turn: +e.target.value })} /></label>
      <div className="row mid"><button onClick={() => put({ turn: 0 })}>Front</button><button onClick={() => put({ turn: 180 })}>Back</button><label className="swatch" title="Lighter colour"><input type="color" value={ui.colour} onChange={(e) => put({ colour: e.target.value })} aria-label="Lighter colour" /></label></div>
      <p>{(coverTall(doc.rows.length, doc.size) / 10).toFixed(1)} cm tall</p>
    </>
  );
}
