import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Chart from './Chart.jsx';
import Lighter from './Lighter.jsx';
import Picture from './steps/Picture.jsx';
import Beads from './steps/Beads.jsx';
import TouchUp from './steps/TouchUp.jsx';
import Make from './steps/Make.jsx';
import { count, rowsOf } from './lib/weave.js';
import { seer } from './lib/box.js';
import { useDesign, useSave } from './lib/store.js';
import { Chip } from './bits.jsx';

const STEPS = [['picture', 'Picture', Picture], ['beads', 'Beads', Beads], ['touch', 'Touch up', TouchUp], ['make', 'Make it', Make]];

export default function App({ saved }) {
  const d = useDesign(saved), { doc } = d;
  const [ui, setUi] = useState({ step: 'picture', view: 'pattern', big: false, row: 1, brush: 'bead', ink: 2, turn: -14, colour: '#e9c916', ...(saved?.ui || {}) });
  const [note, setNote] = useState(''), [pdf, setPdf] = useState('idle'), timer = useRef();
  const put = useCallback((p) => setUi((u) => ({ ...u, ...p })), []);
  const say = useCallback((m) => { setNote(m); clearTimeout(timer.current); timer.current = setTimeout(() => setNote(''), 5000); }, []);
  useSave(doc, ui);
  const live = useRef(); live.current = { doc, ui };
  useEffect(() => { window.claude?.hot?.snapshot?.(() => live.current); }, []);

  const see = useMemo(() => seer(doc.box), [doc.box]);
  const bead = useMemo(() => { const m = new Map(doc.box.map((b, i) => [b.id, { ...b, no: i + 1 }])); return (id) => m.get(id) || { ...doc.box[0], no: 1 }; }, [doc.box]);
  const counts = useMemo(() => count(doc.rows, see), [doc.rows, see]);
  const total = rowsOf(doc.rows.length), row = Math.min(total, ui.row);
  const ctx = { ...d, ui, put, say, see, bead, counts, total, row, pattern: { rows: doc.rows, n: doc.n, size: doc.size, bead, see } };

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
  const go = (step) => { put({ step }); window.scrollTo(0, 0); };
  const i = Math.max(0, STEPS.findIndex((s) => s[0] === ui.step)), Step = STEPS[i][2], used = doc.box.filter((b) => counts[b.id]);

  useEffect(() => {
    const k = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/^(text|number)$/.test(e.target.type || '')) { e.preventDefault(); e.shiftKey ? d.redo() : d.undo(); } };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [d.undo, d.redo]);

  return (
    <>
      <header>
        <h1>Lighter bead pattern</h1>
        <div className="row"><button onClick={d.undo} disabled={!d.canUndo}>Undo</button><button onClick={d.redo} disabled={!d.canRedo}>Redo</button>
          <button className="sun" onClick={download} disabled={pdf === 'busy'}>{pdf === 'busy' ? 'Making PDF…' : 'Download PDF'}</button></div>
      </header>
      <nav aria-label="Steps">{STEPS.map(([k, name], j) => <button key={k} aria-current={j === i ? 'step' : undefined} onClick={() => go(k)}><b>{j + 1}</b>{name}</button>)}</nav>
      <main data-view={ui.view} data-step={ui.step}>
        <div id="panel"><Step {...ctx} go={go} />{i < 3 && <button className="main next" onClick={() => go(STEPS[i + 1][0])}>Next: {STEPS[i + 1][1].toLowerCase()}</button>}</div>
        <div id="view">
          <div className="row bar"><div className="seg toggle"><button aria-pressed={ui.view === 'pattern'} onClick={() => put({ view: 'pattern' })}>Pattern</button><button aria-pressed={ui.view === 'lighter'} onClick={() => put({ view: 'lighter' })}>On lighter</button></div>
            <button className="zoom" aria-pressed={ui.big} onClick={() => put({ big: !ui.big })}>{ui.big ? 'Fit to screen' : 'Bigger'}</button></div>
          <section id="pattern" aria-label="Bead chart">
            <Chart {...ctx} />
            <p className="read">The number on a bead is its colour. The number at the side is the row. Start at the top.{!ui.big && <span className="hint"> Tap Bigger to see the numbers.</span>}</p>
            <ul className="key">{used.map((b) => <li key={b.id}><Chip b={bead(b.id)} />{b.name}</li>)}</ul>
          </section>
          <section id="lighter" aria-label="Preview on the lighter"><Lighter {...ctx} /></section>
        </div>
      </main>
      {note && <div id="toast" role="status">{note}</div>}
    </>
  );
}
