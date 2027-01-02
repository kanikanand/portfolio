import { useState } from 'react';
import { Stepper } from '../bits.jsx';
import { FINISHES, nearest } from '../lib/box.js';
import { textOn } from '../lib/color.js';
import { SIZES, fitAround, fitLevels, resize, rowsOf } from '../lib/weave.js';
import { getSized } from './sized.js';

export function BeadBox({ doc, change, bead, counts, see, say, ui, put }) {
  const [open, setOpen] = useState(false), at = doc.box.some((b) => b.id === ui.ink) ? ui.ink : doc.box[0].id, cur = doc.box.find((b) => b.id === at), pick = (ink) => put({ ink });
  const edit = (patch, tag) => change((d) => ({ ...d, box: d.box.map((b) => (b.id === at ? { ...b, ...patch } : b)) }), tag);
  const have = (v) => { if (!v && doc.box.filter((b) => b.have).length < 2) return say('Keep at least one colour in the box.'); edit({ have: v }); };
  const add = () => { const id = Math.max(...doc.box.map((b) => b.id)) + 1; change((d) => ({ ...d, box: [...d.box, { id, name: 'New colour', hex: '#e08fb0', finish: 'silver', have: true, swap: 0 }] })); pick(id); setOpen(true); };
  const remove = () => { if (doc.box.filter((b) => b.have && b.id !== at).length < 1) return say('Keep at least one colour in the box.'); const to = see(at) === at ? nearest(doc.box, cur).id : see(at); change((d) => ({ ...d, box: d.box.filter((b) => b.id !== at), rows: d.rows.map((r) => r.map((x) => (x === at ? to : x))) })); pick(to); setOpen(false); };
  return (
    <>
      <div className="box">{doc.box.map((b) => <button key={b.id} className={b.have ? '' : 'out'} aria-pressed={b.id === at} style={{ background: b.hex, color: textOn(b.hex) }} onClick={() => pick(b.id)}><b>{bead(b.id).no}</b><span>{b.name}</span><small>{b.have ? (counts[b.id] ? `${counts[b.id]} beads` : 'Not used') : 'Run out'}</small></button>)}</div>
      <div className="two"><button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : `Edit ${cur.name}`}</button><button onClick={add} disabled={doc.box.length >= 24}>Add a colour</button></div>
      {open && <div className="editor">
        <label className="check"><input type="checkbox" checked={cur.have} onChange={(e) => have(e.target.checked)} />I have {cur.name}</label>
        {!cur.have && <label>Use this instead<select value={see(cur.id)} onChange={(e) => edit({ swap: +e.target.value })}>{doc.box.filter((b) => b.have).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
        <div className="two"><label>Name<input type="text" maxLength="24" value={cur.name} onChange={(e) => edit({ name: e.target.value }, 'name' + at)} /></label><label>Colour<input type="color" value={cur.hex} onChange={(e) => edit({ hex: e.target.value }, 'hex' + at)} /></label>
          <label>Type of bead<select value={cur.finish} onChange={(e) => edit({ finish: e.target.value })}>{Object.entries(FINISHES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label><button className="low" onClick={remove}>Remove</button></div></div>}
    </>
  );
}
export function Size({ doc, change, total, say }) {
  const fit = fitAround(doc.size), ideal = rowsOf(fitLevels(doc.size)), off = doc.n - fit;
  const sized = (n, levels, size = doc.size) => change((d) => getSized({ ...d, size }, n, levels, resize));
  return (
    <>
        <label>Bead size<select value={doc.size} onChange={(e) => { const s = e.target.value; sized(fitAround(s), fitLevels(s), s); say('Changed the number of beads so the cover still fits the lighter.'); }}>{Object.entries(SIZES).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></label>
        <Stepper label="Beads in the first ring" value={doc.n} step={2} min={8} max={80} set={(n) => sized(n, doc.rows.length)} />
        <Stepper label="Rows" value={total} min={4} max={118} set={(v) => sized(doc.n, v + 1)} />
        <p className={'status' + (Math.abs(off) > 2 ? ' warn' : '')}>{Math.abs(off) <= 2 ? 'This should fit a standard disposable lighter.' : off > 0 ? 'This will be loose on a standard lighter.' : 'This will be too tight for a standard lighter.'} Each row after the first adds {doc.n / 2} beads.</p>
        {(off !== 0 || total !== ideal) && <button onClick={() => sized(fit, fitLevels(doc.size))}>Use the usual size: {fit} beads, {ideal} rows</button>}
    </>
  );
}
