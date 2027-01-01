import { Inks, Seg, Stepper } from '../bits.jsx';

const HELP = { bead: 'Tap a bead on the pattern, or drag across several.', row: 'Tap anywhere on a row to colour all of it.', patch: 'Tap a shape to change all the touching beads of that colour.' };
export default function TouchUp({ doc, change, ui, put, bead, total }) {
  const rows = (v) => change((d) => ({ ...d, rows: v + 1 > d.rows.length ? [...d.rows, d.rows.at(-1).slice()] : d.rows.slice(0, v + 1) }));
  return (
    <section>
      <div><h2>Pick a colour</h2><Inks label="Bead colour" box={doc.box} bead={bead} value={ui.ink} set={(ink) => put({ ink })} /></div>
      <div><h2>Then change</h2><Seg label="What to change" value={ui.brush} set={(brush) => put({ brush, view: 'pattern' })} options={[['bead', 'One bead'], ['row', 'Whole row'], ['patch', 'A shape']]} /><p className="note gap">{HELP[ui.brush]} Made a mistake? Press Undo.</p></div>
      <Stepper label="Rows" hint="Adds or removes at the bottom edge" value={total} min={4} max={118} set={rows} />
    </section>
  );
}
