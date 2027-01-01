import { textOn } from './lib/color.js';

export const Chip = ({ b }) => <span className="chip" style={{ background: b.hex, color: textOn(b.hex) }}>{b.no}</span>;
export function Stepper({ label, value, set, step = 1, min, max, hint }) {
  const to = (v) => set(Math.min(max, Math.max(min, v)));
  return (
    <div className="stepper" role="group" aria-label={label}><span>{label}{hint && <small>{hint}</small>}</span>
      <button aria-label={`Fewer: ${label}`} disabled={value <= min} onClick={() => to(value - step)}>−</button><output>{value}</output><button aria-label={`More: ${label}`} disabled={value >= max} onClick={() => to(value + step)}>+</button></div>
  );
}
export const Slide = ({ label, low, high, ...p }) => <label className="slide">{label}<input type="range" {...p} onChange={(e) => p.set(+e.target.value)} set={undefined} />{low && <span><i>{low}</i><i>{high}</i></span>}</label>;
export const Seg = ({ label, value, set, options }) => <div className="seg" role="group" aria-label={label}>{options.map(([k, name]) => <button key={String(k)} aria-pressed={k === value} onClick={() => set(k)}>{name}</button>)}</div>;
export const Inks = ({ box, bead, value, set, label }) => <div className="inks" role="group" aria-label={label}>{box.filter((b) => b.have).map((b) => { const on = Array.isArray(value) ? value.includes(b.id) : value === b.id; return <button key={b.id} aria-pressed={on} onClick={() => set(b.id)}><Chip b={bead(b.id)} /><span>{b.name}</span></button>; })}</div>;
