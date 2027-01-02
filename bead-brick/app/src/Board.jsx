import { useEffect, useRef, useState } from 'react';

/** Keep a saved arrangement usable when cards are added or dropped in a later version. */
export function tidyLayout(saved, home) {
  if (!Array.isArray(saved) || saved.length !== home.length) return home;
  const all = home.flat(), seen = new Set(), cols = saved.map((c) => c.filter((id) => all.includes(id) && !seen.has(id) && seen.add(id)));
  home.forEach((c, i) => c.forEach((id) => { if (!seen.has(id)) cols[i].push(id); }));
  return cols;
}
const moved = (cols, id, c, i) => { const from = cols.findIndex((x) => x.includes(id)), at = cols[from].indexOf(id), next = cols.map((x) => x.filter((y) => y !== id)); next[c].splice(from === c && at < i ? i - 1 : i, 0, id); return next; };

/** Three columns of cards. Drag a card by its grip, or focus the grip and use the arrow keys. */
export default function Board({ cards, layout, setLayout, closed, setClosed }) {
  const root = useRef(), [drag, setDrag] = useState(null), focus = useRef(null);
  useEffect(() => { if (focus.current) { root.current.querySelector(`[data-card="${focus.current}"] .grip`)?.focus(); focus.current = null; } });
  const aim = (e) => {
    const cols = [...root.current.children]; let c = 0, best = Infinity;
    cols.forEach((el, i) => { const b = el.getBoundingClientRect(), d = Math.max(b.left - e.clientX, e.clientX - b.right, 0); if (d < best) { best = d; c = i; } });
    const list = [...cols[c].querySelectorAll('[data-card]')]; let i = list.findIndex((el) => { const b = el.getBoundingClientRect(); return e.clientY < b.top + Math.min(b.height / 2, 120); }); if (i < 0) i = list.length;
    return { c, i: layout[c].indexOf(list[i]?.dataset.card) < 0 ? layout[c].length : layout[c].indexOf(list[i].dataset.card) };
  };
  const key = (e, id, c, i) => {
    const t = { ArrowUp: [c, i - 1], ArrowDown: [c, i + 2], ArrowLeft: [c - 1, 0], ArrowRight: [c + 1, 0] }[e.key]; if (!t) return; e.preventDefault();
    if (t[0] < 0 || t[0] >= layout.length || t[1] < 0 || (t[0] === c && t[1] > layout[c].length)) return; focus.current = id; setLayout(moved(layout, id, ...t));
  };
  return (
    <main ref={root} className={drag ? 'dragging' : ''}>{layout.map((ids, c) => (
      <div className="col" key={c}>{ids.map((id, i) => {
        const k = cards[id]; if (!k) return null; const shut = closed.includes(id);
        return (
          <section key={id} data-card={id} className={`card ${k.look || ''}${shut ? ' shut' : ''}${drag?.id === id ? ' held' : ''}${drag && drag.c === c && drag.i === i ? ' before' : ''}${drag && drag.c === c && drag.i === ids.length && i === ids.length - 1 ? ' after' : ''}`} aria-label={k.title}>
            <div className="cardhead">
              <button className="grip" aria-label={`Move ${k.title}. Drag, or use the arrow keys.`} title="Drag to move" onKeyDown={(e) => key(e, id, c, i)}
                onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); setDrag({ id, c, i }); }}
                onPointerMove={(e) => { if (!drag) return; if (e.clientY > innerHeight - 50) scrollBy(0, 14); else if (e.clientY < 90) scrollBy(0, -14); setDrag({ id, ...aim(e) }); }}
                onPointerUp={() => { if (drag) { setLayout(moved(layout, id, drag.c, drag.i)); setDrag(null); } }} onPointerCancel={() => setDrag(null)}><svg viewBox="0 0 12 18" aria-hidden="true">{[3, 9, 15].flatMap((y) => [3, 9].map((x) => <circle key={x + '-' + y} cx={x} cy={y} r="1.7" />))}</svg></button>
              <h2>{k.title}</h2>{k.aside && <span className="aside">{k.aside}</span>}
              <button className="fold" aria-expanded={!shut} aria-label={`${shut ? 'Open' : 'Fold'} ${k.title}`} onClick={() => setClosed(shut ? closed.filter((x) => x !== id) : [...closed, id])}><svg viewBox="0 0 14 14" aria-hidden="true"><path d={shut ? 'M2 5l5 5 5-5' : 'M2 9l5-5 5 5'} /></svg></button>
            </div>
            {!shut && <div className="cardbody">{k.body}</div>}
          </section>);
      })}{!ids.some((id) => cards[id]) && <div className={'emptycol' + (drag?.c === c ? ' on' : '')}>Drop a card here</div>}</div>))}</main>
  );
}
