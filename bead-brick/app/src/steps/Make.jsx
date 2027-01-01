import { Chip } from '../bits.jsx';
import { inWords, runs } from '../lib/weave.js';

export default function Make({ doc, bead, see, row, total, put }) {
  const half = doc.n / 2, list = runs(doc.rows, row, doc.n, see), one = list.length === 1;
  return (
    <section>
      <div className="now"><p className="note">Row</p><p className="rowno" aria-live="polite">{row}<span> of {total}</span></p><progress max={total} value={row} aria-label="Progress" />
        <h2>{row === 1 ? `Thread ${doc.n} beads` : `Add ${half} beads`}{one ? ', all the same:' : ', in this order:'}</h2>
        <ol>{list.map(([id, k], i) => <li key={i}><b>{k}</b><Chip b={bead(id)} /><span>{bead(id).name}</span></li>)}</ol>
        <div className="row two"><button disabled={row <= 1} onClick={() => put({ row: row - 1 })}>Back</button><button className="main" disabled={row >= total} onClick={() => put({ row: row + 1 })}>{row >= total ? 'Finished' : 'Done, next row'}</button></div></div>
      <div><h3>{row === 1 ? 'The first ring' : 'How to add a row'}</h3>
        <p>{row === 1 ? `Close the ${doc.n} beads into a ring around the lighter. They settle into a zigzag, which is why row 1 looks two beads deep.` : `Add one bead, skip one, go through the next. Do that ${half} times, then go through the first bead of this row again.`}{!one && ' The arrow on the pattern shows where this row starts.'}</p></div>
      <details><summary>See every row in words</summary><ol className="words">{inWords(doc.rows, doc.n, see, (id) => bead(id).name).map((e) => <li key={e.from}><button aria-current={row >= e.from && row <= e.to} onClick={() => { put({ row: e.from }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><b>{e.to > e.from ? `Rows ${e.from} to ${e.to}` : `Row ${e.from}`}</b><span>{e.text}{e.to > e.from ? ' in each' : ''}</span></button></li>)}</ol></details>
    </section>
  );
}
