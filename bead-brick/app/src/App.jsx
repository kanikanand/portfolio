import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Board, { tidyLayout } from './Board.jsx';
import Chart from './Chart.jsx';
import Lighter from './Lighter.jsx';
import Picture, { Stripes, isStriped } from './cards/Picture.jsx';
import { BeadBox, Size } from './cards/Beads.jsx';
import { Need, Now, Words } from './cards/Rows.jsx';
import { count, coverTall, rowsOf } from './lib/weave.js';
import { seer } from './lib/box.js';
import { useDesign, useSave } from './lib/store.js';
import { Chip, Seg } from './bits.jsx';

const HOME = [['picture', 'box', 'size'], ['pattern', 'words', 'need'], ['now', 'lighter', 'stripes']];
const TOOLS = [['follow', 'Follow rows'], ['bead', 'Paint a bead'], ['row', 'Paint a row'], ['patch', 'Paint a shape']];
const HELP = { follow: 'Tap a row to jump to it.', bead: 'Tap a bead, or drag across several.', row: 'Tap a row to colour all of it.', patch: 'Tap a shape to change all its touching beads.' };

export default function App({ saved }) {
  const d = useDesign(saved), { doc } = d;
  const [ui, setUi] = useState({ tool: 'follow', big: false, row: 1, ink: 2, turn: -14, colour: '#e9c916', closed: [], ...(saved?.ui || {}), layout: tidyLayout(saved?.ui?.layout, HOME) });
  const [note, setNote] = useState(''), [pdf, setPdf] = useState('idle'), timer = useRef();
  const put = useCallback((p) => setUi((u) => ({ ...u, ...p })), []);
  const say = useCallback((m) => { setNote(m); clearTimeout(timer.current); timer.current = setTimeout(() => setNote(''), 5000); }, []);
  useSave(doc, ui);
  const live = useRef(); live.current = { doc, ui };
  useEffect(() => { window.claude?.hot?.snapshot?.(() => live.current); }, []);

  const see = useMemo(() => seer(doc.box), [doc.box]);
  const bead = useMemo(() => { const m = new Map(doc.box.map((b, i) => [b.id, { ...b, no: i + 1 }])); return (id) => m.get(id) || { ...doc.box[0], no: 1 }; }, [doc.box]);
  const counts = useMemo(() => count(doc.rows, see), [doc.rows, see]);
  const total = rowsOf(doc.rows.length), row = Math.min(total, ui.row), ink = see(ui.ink), used = doc.box.filter((b) => counts[b.id]);
  const ctx = { ...d, ui, put, say, see, bead, counts, total, row, ink, used, pattern: { rows: doc.rows, n: doc.n, size: doc.size, bead, see } };

  // saving files: claude.ai pages ask the viewer first, an ordinary page just downloads
  const [saver, setSaver] = useState(null), framed = !!window.claude?.use;
  useEffect(() => { if (framed) window.claude.use('downloads').then((x) => setSaver(() => x)).catch(() => {}); }, [framed]);
  const download = async () => {
    setPdf('busy');
    try {
      const { makePdf } = await import('./lib/pdf.js'), blob = makePdf({ ...ctx.pattern, box: doc.box, colour: ui.colour }), filename = 'lighter-bead-pattern.pdf';
      if (framed) { if (!saver) { say('Saving files is not available in this view. Open the page in a browser.'); return; } await saver.save({ filename, data: blob }); }
      else { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(u), 9000); }
    } catch (e) { if (e?.code !== 'declined') { console.warn(e); say('The PDF could not be saved. Please try again.'); } } finally { setPdf('idle'); }
  };
  useEffect(() => {
    const k = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/^(text|number)$/.test(e.target.type || '')) { e.preventDefault(); e.shiftKey ? d.redo() : d.undo(); } };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [d.undo, d.redo]);

  const cards = {
    picture: { title: 'Picture', body: <Picture {...ctx} /> },
    box: { title: 'Bead box', aside: `${doc.box.filter((b) => b.have).length} colours`, body: <BeadBox {...ctx} /> },
    size: { title: 'Size', body: <Size {...ctx} /> },
    pattern: { title: 'Pattern', look: 'wide', aside: `${total} rows, ${(coverTall(doc.rows.length, doc.size) / 10).toFixed(1)} cm tall`, body: (
      <>
        <div className="row apart tools"><Seg label="What tapping the pattern does" value={ui.tool} set={(tool) => put({ tool })} options={TOOLS} /><button aria-pressed={ui.big} onClick={() => put({ big: !ui.big })}>{ui.big ? 'Fit' : 'Bigger'}</button></div>
        <p className="note hint">{HELP[ui.tool]}{ui.tool !== 'follow' && <span className="with">Painting with <Chip b={bead(ink)} /> {bead(ink).name}. Pick another in the bead box.</span>}</p>
        <Chart {...ctx} />
        <ul className="key">{used.map((b) => <li key={b.id}><Chip b={bead(b.id)} />{b.name}</li>)}</ul>
        <p className="note read">The number on a bead is its colour. The number at the side is the row. Start at the top.</p>
      </>) },
    words: { title: 'Every row in words', body: <Words {...ctx} /> },
    now: { title: 'Stitch this row', look: 'sunny', body: <Now {...ctx} /> },
    lighter: { title: 'On the lighter', look: 'plum', body: <Lighter {...ctx} /> },
    stripes: isStriped(doc.rows) && { title: 'Stripes', aside: 'top to bottom', body: <Stripes {...ctx} /> },
    need: { title: 'Beads to gather', body: <Need {...ctx} /> },
  };
  const changed = ui.closed.length || JSON.stringify(ui.layout) !== JSON.stringify(HOME);
  return (
    <>
      <header>
        <h1>Lighter bead pattern</h1>
        <div className="row">{!!changed && <button className="reset" onClick={() => put({ layout: HOME, closed: [] })}>Reset cards</button>}<button onClick={d.undo} disabled={!d.canUndo}>Undo</button><button onClick={d.redo} disabled={!d.canRedo}>Redo</button>
          <button className="sun" onClick={download} disabled={pdf === 'busy'}>{pdf === 'busy' ? 'Making PDF…' : 'Download PDF'}</button></div>
      </header>
      <Board cards={cards} layout={ui.layout} setLayout={(layout) => put({ layout })} closed={ui.closed} setClosed={(closed) => put({ closed })} />
      {note && <div id="toast" role="status">{note}</div>}
    </>
  );
}
