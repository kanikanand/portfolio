import { useEffect, useRef } from 'react';
import { Chip } from '../bits.jsx';
import { inWords, runs } from '../lib/weave.js';

export function Now({ doc, bead, see, row, total, put }) {
  const half = doc.n / 2, list = runs(doc.rows, row, doc.n, see), one = list.length === 1;
  const go = (r) => put({ row: r, tool: 'follow' });
  return (
    <>
      <p className="rowno" aria-live="polite">{row}<span> of {total}</span></p><progress max={total} value={row} aria-label="Progress" />
      <h3>{row === 1 ? `Thread ${doc.n} beads` : `Add ${half} beads`}{one ? ', all the same' : ', in this order'}</h3>
      <ol className="runs">{list.map(([id, k], i) => <li key={i}><b>{k}</b><Chip b={bead(id)} /><span>{bead(id).name}</span></li>)}</ol>
      <div className="two"><button disabled={row <= 1} onClick={() => go(row - 1)}>Back</button><button className="main" disabled={row >= total} onClick={() => go(row + 1)}>{row >= total ? 'Finished' : 'Done, next'}</button></div>
      <p className="how">{row === 1 ? 'Close them into a ring around the lighter. They settle into a zigzag, so row 1 looks two beads deep.' : `Add one bead, skip one, go through the next. Do that ${half} times, then go through this row’s first bead again.`}{!one && ' The arrow on the pattern shows where to start.'}</p>
    </>
  );
}
export function Words({ doc, bead, see, row, put }) {
  const box = useRef(); useEffect(() => { const b = box.current, e = b.querySelector('[aria-current=true]'); if (e) b.scrollTop = e.offsetTop - b.clientHeight / 2 + 20; }, [row]);
  return <div className="words" ref={box}><ol>{inWords(doc.rows, doc.n, see, (id) => bead(id).name).map((e) => <li key={e.from}><button aria-current={row >= e.from && row <= e.to} onClick={() => put({ row: e.from, tool: 'follow' })}><b>{e.to > e.from ? `Rows ${e.from} to ${e.to}` : `Row ${e.from}`}</b><span>{e.text}{e.to > e.from ? ' in each' : ''}</span></button></li>)}</ol></div>;
}
export function Need({ used, bead, counts }) {
  const most = Math.max(...used.map((b) => counts[b.id]));
  return <><ul className="need">{used.map((b) => <li key={b.id}><Chip b={bead(b.id)} /><span>{b.name}</span><i><u style={{ width: (counts[b.id] / most) * 100 + '%', background: b.hex }} /></i><b>{counts[b.id]}</b></li>)}</ul><p className="note">Pick up about 10% extra of each.</p></>;
}
