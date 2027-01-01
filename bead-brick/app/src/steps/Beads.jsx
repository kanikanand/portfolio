import { useState } from 'react';
import { Chip, Stepper } from '../bits.jsx';
import { FINISHES, nearest } from '../lib/box.js';
import { textOn } from '../lib/color.js';
import { SIZES, fitAround, fitLevels, resize, rowsOf } from '../lib/weave.js';
import { getSized } from './sized.js';

export default function Beads({ doc, change, bead, counts, see, total, say }) {
  const [at, setAt] = useState(null), cur = doc.box.find((b) => b.id === at);
  const edit = (patch, tag) => change((d) => ({ ...d, box: d.box.map((b) => (b.id === at ? { ...b, ...patch } : b)) }), tag);
  const have = (v) => { if (!v && doc.box.filter((b) => b.have).length < 2) return say('Keep at least one colour in the box.'); edit({ have: v }); };
  const add = () => { const id = Math.max(...doc.box.map((b) => b.id)) + 1; change((d) => ({ ...d, box: [...d.box, { id, name: 'New colour', hex: '#e08fb0', finish: 'silver', have: true, swap: 0 }] })); setAt(id); };
  const remove = () => { if (doc.box.filter((b) => b.have && b.id !== at).length < 1) return say('Keep at least one colour in the box.'); const to = see(at) === at ? nearest(doc.box, cur).id : see(at); change((d) => ({ ...d, box: d.box.filter((b) => b.id !== at), rows: d.rows.map((r) => r.map((x) => (x === at ? to : x))) })); setAt(null); };
  const fit = fitAround(doc.size), ideal = rowsOf(fitLevels(doc.size)), off = doc.n - fit;
  const sized = (n, levels, size = doc.size) => change((d) => getSized({ ...d, size }, n, levels, resize));
  return (
    <section>
      <div><h2>Your bead box</h2><p className="note">Tap a colour to change it, or to say it has run out.</p>
        <div className="box">{doc.box.map((b) => <button key={b.id} className={b.have ? '' : 'out'} aria-pressed={b.id === at} style={{ '--c': b.hex, color: textOn(b.hex) }} onClick={() => setAt(b.id === at ? null : b.id)}><b>{bead(b.id).no}</b><span>{b.name}</span><small>{b.have ? (counts[b.id] ? `${counts[b.id]} beads` : 'Not used') : 'Run out'}</small></button>)}
          {doc.box.length < 24 && <button className="add" onClick={add}>Add a colour</button>}</div></div>
      {cur && <div className="editor"><div className="row apart"><h3><Chip b={bead(cur.id)} /> {cur.name}</h3><button onClick={() => setAt(null)}>Done</button></div>
        <label className="check"><input type="checkbox" checked={cur.have} onChange={(e) => have(e.target.checked)} />I have this bead</label>
        {!cur.have && <label>Use this instead<select value={see(cur.id)} onChange={(e) => edit({ swap: +e.target.value })}>{doc.box.filter((b) => b.have).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
        <div className="two"><label>Name<input type="text" maxLength="24" value={cur.name} onChange={(e) => edit({ name: e.target.value }, 'name' + at)} /></label><label>Colour<input type="color" value={cur.hex} onChange={(e) => edit({ hex: e.target.value }, 'hex' + at)} /></label>
          <label>Type of bead<select value={cur.finish} onChange={(e) => edit({ finish: e.target.value })}>{Object.entries(FINISHES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label></div>
        <button onClick={remove}>Remove from box</button></div>}
      <div className="stack"><h2>Size</h2>
        <label>Bead size<select value={doc.size} onChange={(e) => { const s = e.target.value; sized(fitAround(s), fitLevels(s), s); say('Changed the number of beads so the cover still fits the lighter.'); }}>{Object.entries(SIZES).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></label>
        <Stepper label="Beads in the first ring" value={doc.n} step={2} min={8} max={80} set={(n) => sized(n, doc.rows.length)} />
        <Stepper label="Rows" value={total} min={4} max={118} set={(v) => sized(doc.n, v + 1)} />
        <p className={'status' + (Math.abs(off) > 2 ? ' warn' : '')}>{Math.abs(off) <= 2 ? 'This should fit a standard disposable lighter.' : off > 0 ? 'This will be loose on a standard lighter.' : 'This will be too tight for a standard lighter.'} Each row after the first adds {doc.n / 2} beads.</p>
        {(off !== 0 || total !== ideal) && <button onClick={() => sized(fit, fitLevels(doc.size))}>Use the usual size: {fit} beads, {ideal} rows</button>}</div>
    </section>
  );
}
