import { useEffect, useRef, useState } from 'react';
import { Chip, Inks, Seg, Slide, Stepper } from '../bits.jsx';
import { coverRows } from '../lib/box.js';
import { findBeads, guessLevels, readPhoto } from '../lib/photo.js';
import { areaCols, place, toBeads } from '../lib/picture.js';
import { prepare } from '../lib/draw.js';
import { openPicture, pictures } from '../lib/store.js';
import { SIZES, fitLevels, rowsOf } from '../lib/weave.js';
import { useSize } from '../useSize.js';

const pixels = (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height);
const getPicture = (id) => pictures.get(id);
const PLACED = { place: 'both', zoom: 1, x: 0, y: 0, rot: 0, light: 0, contrast: 1, colours: 5, tidy: true };

export default function Picture(p) {
  const { doc, change } = p, { src } = doc, [msg, setMsg] = useState(null), [ask, setAsk] = useState(null), job = useRef(0);
  const open = async (f) => {
    if (!f) return; const me = ++job.current; setAsk(null); setMsg({ t: 'Opening your photo…' });
    try { const id = await openPicture(f, (t) => setMsg({ t })); if (me === job.current) { setMsg(null); setAsk(id); } }
    catch (e) { if (me !== job.current) return; console.warn(e); setMsg({ bad: true, t: e?.message === 'format' ? 'That file is not a picture this browser can open. Try a JPG or PNG, or upload a screenshot of it.' : 'That photo could not be converted. Take a screenshot of it and upload that instead.' }); }
  };
  useEffect(() => {
    const paste = (e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (f) open(f); }, over = (e) => e.preventDefault(), drop = (e) => { e.preventDefault(); open(e.dataTransfer.files[0]); };
    addEventListener('paste', paste); addEventListener('dragover', over); addEventListener('drop', drop);
    return () => { removeEventListener('paste', paste); removeEventListener('dragover', over); removeEventListener('drop', drop); };
  });
  const asCover = (id) => { const c = pictures.get(id), img = pixels(c), quad = findBeads(img), s = { kind: 'photo', img: id, quad, used: [], striped: true }; setAsk(null); change((d) => read(d, s, guessLevels(quad, c.width, c.height, d.size))); };
  const asPicture = (id) => { const c = getPicture(id), s = { kind: 'picture', img: id, ...PLACED, place: c.width / c.height > 0.7 ? 'around' : 'both' }; setAsk(null); setMsg(null); change((d) => convert(d, s, fitLevels(d.size))); };
  const shot = ask && pictures.get(ask);
  return (
    <section>
      <div className={'drop' + (src.kind === 'cover' && !ask ? '' : ' small')}><b>{ask || src.kind === 'photo' || src.kind === 'picture' ? 'Upload another photo' : 'Upload a photo'}</b><span>A beaded cover to copy, or any picture to turn into beads</span>
        <input type="file" id="file" accept="image/*,.heic,.heif" aria-label="Upload a photo" onChange={(e) => { const f = e.target.files[0]; open(f); setTimeout(() => { e.target.value = ''; }, 0); }} /></div>
      {msg && <p className={'status' + (msg.bad ? ' bad' : '')} role="status">{msg.t}</p>}
      {ask && <div className="ask"><Shot canvas={shot} /><h2>What is in this photo?</h2>
        <button className="choice main" onClick={() => asCover(ask)}><b>A beaded cover</b><span>Read its rows and colours so I can make it again</span></button>
        <button className="choice" onClick={() => asPicture(ask)}><b>Something else</b><span>Turn the picture into beads</span></button></div>}
      {!ask && src.kind === 'photo' && <Read {...p} />}
      {!ask && src.kind === 'picture' && <Place {...p} />}
      {!ask && src.kind === 'cover' && <p className="status">Showing your striped cover, counted from your photos. The yellow band at the top is the hardest part to count, so check it against the real one.</p>}
      <div><h3>Or start from</h3><div className="row">
        <button aria-pressed={src.kind === 'cover'} onClick={() => { setAsk(null); setMsg(null); change((d) => ({ ...d, size: '8', n: 26, rows: coverRows(26), src: { kind: 'cover' } })); }}>My striped cover</button>
        <button aria-pressed={src.kind === 'plain'} onClick={() => { setAsk(null); setMsg(null); change((d) => ({ ...d, rows: Array.from({ length: d.rows.length }, () => new Array(d.n / 2).fill((d.box.find((b) => b.have) || d.box[0]).id)), src: { kind: 'plain' } })); }}>Blank</button></div></div>
    </section>
  );
}
function Shot({ canvas }) { const r = useRef(); useEffect(() => { const c = r.current; c.width = canvas.width; c.height = canvas.height; c.getContext('2d').drawImage(canvas, 0, 0); }, [canvas]); return <canvas ref={r} className="shot" role="img" aria-label="Your photo" />; }

/* ---------- a photo of a finished cover ---------- */
function read(d, src, levels) {
  const c = pictures.get(src.img); if (!c) return d;
  const box = src.used.length > 1 ? d.box.map((b) => ({ ...b, have: src.used.includes(b.id) })) : d.box, r = readPhoto(pixels(c), src.quad, levels, d.n, d.size, src.striped, box, src.used.length > 1);
  return { ...d, src, rows: r.labels.map((x) => x.map((k) => r.map[k])) };
}
function Read({ doc, change, bead, total, say }) {
  const { src } = doc, c = pictures.get(src.img), again = (patch, levels = doc.rows.length, tag) => change((d) => read(d, { ...d.src, ...patch }, levels), tag);
  if (!c) return <p className="status">The photo itself was not kept in this browser. Your pattern is safe; upload the photo again to re-read it.</p>;
  const tap = (id) => { const used = src.used.includes(id) ? src.used.filter((x) => x !== id) : [...src.used, id]; again({ used }); if (used.length === 1) say('Keep going: tap every colour you can see.'); };
  return (
    <>
      <div><h2>Drag the corners to the edges of the beads</h2><Corners canvas={c} quad={src.quad} done={(quad) => again({ quad }, guessLevels(quad, c.width, c.height, doc.size))} /></div>
      <div><h2>Tap the beads you used</h2><p className="note">This makes the reading much more accurate, because indoor light changes how colours look.</p><Inks label="Beads used in the photo" box={doc.box} bead={bead} value={src.used} set={tap} /></div>
      <Stepper label="Rows" hint="Tip: count the beads down one column and double it" value={total} min={4} max={118} set={(v) => again({}, v + 1)} />
      <Seg label="Kind of pattern" value={src.striped} set={(striped) => again({ striped })} options={[[true, 'Plain stripes'], [false, 'Has shapes']]} />
      <Stripes doc={doc} change={change} bead={bead} />
    </>
  );
}
function Corners({ canvas, quad, done }) {
  const box = useRef(), [q, setQ] = useState(quad), hold = useRef(-1); useEffect(() => setQ(quad), [quad]);
  const move = (e) => { if (hold.current < 0) return; const b = box.current.getBoundingClientRect(), f = (v) => Math.min(1, Math.max(0, v)), p = [f((e.clientX - b.left) / b.width), f((e.clientY - b.top) / b.height)]; setQ((o) => o.map((x, i) => (i === hold.current ? p : x))); };
  const end = () => { if (hold.current >= 0) { hold.current = -1; done(q); } };
  const key = (e, i) => { const s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!s) return; e.preventDefault(); done(q.map((x, k) => (k === i ? [x[0] + s[0] * 0.005, x[1] + s[1] * 0.005] : x))); };
  return (
    <div className="corners" ref={box} onPointerMove={move} onPointerUp={end} onPointerCancel={end}><Shot canvas={canvas} />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d={`M0 0H100V100H0Z M${q.map((p) => p.map((v) => v * 100).join(' ')).join(' L')}Z`} fillRule="evenodd" fill="#1d1324" opacity=".5" /><path d={`M${q.map((p) => p.map((v) => v * 100).join(' ')).join(' L')}Z`} fill="none" stroke="#ffd21f" strokeWidth="2.5" vectorEffect="non-scaling-stroke" /></svg>
      {q.map((p, i) => <button key={i} aria-label={['Top left', 'Top right', 'Bottom right', 'Bottom left'][i] + ' corner. Use arrow keys to move.'} style={{ left: p[0] * 100 + '%', top: p[1] * 100 + '%' }} onKeyDown={(e) => key(e, i)} onPointerDown={(e) => { hold.current = i; box.current.setPointerCapture(e.pointerId); }} />)}</div>
  );
}
/** When every row is one colour, the pattern can be fixed as a short list. */
function Stripes({ doc, change, bead }) {
  if (!doc.rows.every((r) => r.every((x) => x === r[0]))) return null;
  const list = []; doc.rows.forEach((r) => { const e = list.at(-1); if (e && e[0] === r[0]) e[1]++; else list.push([r[0], 1]); });
  const set = (next) => change((d) => { const rows = next.flatMap(([id, k]) => Array.from({ length: k }, () => new Array(d.n / 2).fill(id))); return rows.length < 5 || rows.length > 119 ? d : { ...d, rows }; });
  return (
    <div><h2>Stripes found, top to bottom</h2><p className="note">Compare with your cover and fix anything that is off.</p>
      <ol className="stripes">{list.map(([id, k], i) => <li key={i}><Chip b={bead(id)} /><select aria-label={`Colour of stripe ${i + 1}`} value={id} onChange={(e) => set(list.map((x, j) => (j === i ? [+e.target.value, k] : x)))}>{doc.box.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        <button aria-label={`Fewer rows in stripe ${i + 1}`} onClick={() => set(list.flatMap((x, j) => (j !== i ? [x] : k > 1 ? [[id, k - 1]] : [])))}>−</button><output>{rowsOf(k + 1) - (i === 0 && k > 1 ? 1 : 0)}</output><button aria-label={`More rows in stripe ${i + 1}`} onClick={() => set(list.map((x, j) => (j === i ? [id, k + 1] : x)))}>+</button></li>)}</ol></div>
  );
}

/* ---------- any other picture ---------- */
function convert(d, src, levels) { const c = getPicture(src.img); return c ? { ...d, src, rows: toBeads(c, src, d.n, levels, d.size, d.box) } : d; }
const WRAPS = [['both', 'Front and back'], ['around', 'Once around'], ['mirror', 'Mirrored'], ['front', 'Front only']];
function Place({ doc, change }) {
  const { src } = doc, c = getPicture(src.img), set = (patch, tag) => change((d) => convert(d, { ...d.src, ...patch }, d.rows.length), tag), wrap = useRef(), cv = useRef(), size = useSize(wrap), last = useRef(null), frame = useRef([1, 1]);
  useEffect(() => {
    if (!c || size.w < 60) return; const w = size.w, h = 250, { w: bw, h: bh } = SIZES[doc.size], as = (areaCols(src, doc.n) * bw) / (((doc.rows.length + 1) / 2) * bh); let H = h - 20, W = H * as; if (W > w - 20) { W = w - 20; H = W / as; } frame.current = [W, H];
    const g = prepare(cv.current, w, h), x = (w - W) / 2, y = (h - H) / 2; g.save(); g.translate(x, y); g.globalAlpha = 0.25; place(g, c, src, W, H); g.globalAlpha = 1; g.beginPath(); g.rect(0, 0, W, H); g.clip(); place(g, c, src, W, H); g.restore(); g.strokeStyle = '#1d1324'; g.lineWidth = 5; g.strokeRect(x, y, W, H); g.strokeStyle = '#ffd21f'; g.lineWidth = 2.5; g.strokeRect(x, y, W, H);
  });
  if (!c) return <p className="status">The picture itself was not kept in this browser. Your pattern is safe; upload the picture again to move or resize it.</p>;
  const lim = (v) => Math.max(-2, Math.min(2, v));
  return (
    <>
      <div><h2>Drag the picture into the frame</h2><div ref={wrap}><canvas ref={cv} className="crop" role="img" aria-label="Your picture, with a frame around the part that becomes beads" style={{ touchAction: 'none' }}
        onPointerDown={(e) => { last.current = [e.clientX, e.clientY]; try { cv.current.setPointerCapture(e.pointerId); } catch { /* fine */ } }}
        onPointerMove={(e) => { if (!last.current) return; const [x, y] = last.current; last.current = [e.clientX, e.clientY]; const dx = (e.clientX - x) / frame.current[0], dy = (e.clientY - y) / frame.current[1]; change((d) => convert(d, { ...d.src, x: lim(d.src.x + dx), y: lim(d.src.y + dy) }, d.rows.length), 'move'); }}
        onPointerUp={() => { last.current = null; }} onPointerCancel={() => { last.current = null; }} /></div></div>
      <Slide label="Size" low="Smaller" high="Larger" min="0.3" max="4" step="0.01" value={src.zoom} set={(zoom) => set({ zoom }, 'zoom')} />
      <div><h3>Where it goes</h3><div className="grid2">{WRAPS.map(([k, name]) => <button key={k} aria-pressed={src.place === k} onClick={() => set({ place: k })}>{name}</button>)}</div></div>
      <Slide label="Number of colours" low="Simple" high="Detailed" min="2" max="12" step="1" value={src.colours} set={(colours) => set({ colours }, 'colours')} />
      <details><summary>Fine-tune the picture</summary><div className="stack">
        <Slide label="Brightness" min="-0.4" max="0.4" step="0.01" value={src.light} set={(light) => set({ light }, 'light')} /><Slide label="Contrast" min="0.4" max="2.5" step="0.01" value={src.contrast} set={(contrast) => set({ contrast }, 'contrast')} />
        <Slide label="Turn" min="-180" max="180" step="1" value={src.rot} set={(rot) => set({ rot }, 'rot')} /><label className="check"><input type="checkbox" checked={src.tidy} onChange={(e) => set({ tidy: e.target.checked })} />Remove single stray beads</label></div></details>
      <p className="note">Changing these settings redraws the beads, so do your touch-ups last.</p>
    </>
  );
}
