import { useRef, useState } from "react";
import { COLORS } from "./settings.js";

const KEYS = Object.keys(COLORS);

const moved = (list, from, to) => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

// The colours in use. A click opens the colour picker, dragging sideways (or the left and
// right arrow keys) moves a colour to another place. onChange takes the colours to set.
export default function Swatches({ colors, onChange }) {
  const row = useRef(null), start = useRef(null), dragged = useRef(false);
  const [held, setHeld] = useState(null); // { at, shift }: the place the held colour is over
  const arrange = (list) => onChange(Object.fromEntries(KEYS.map((key, i) => [key, list[i]])));

  const down = (e, from) => {
    if (e.button !== 0 || start.current) return;
    dragged.current = false;
    const centres = [...row.current.children].map((el) => el.offsetLeft + el.offsetWidth / 2);
    start.current = { id: e.pointerId, x: e.clientX, from, at: from, centres, list: KEYS.map((key) => colors[key]) };
  };

  const move = (e) => {
    const s = start.current;
    if (!s || e.pointerId !== s.id) return;
    if (!dragged.current) {
      if (Math.abs(e.clientX - s.x) < 5) return;
      dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const ends = [s.centres[0], s.centres[KEYS.length - 1]];
    const x = Math.min(ends[1], Math.max(ends[0], s.centres[s.from] + e.clientX - s.x));
    const at = s.centres.reduce((best, c, i) => (Math.abs(c - x) < Math.abs(s.centres[best] - x) ? i : best), 0);
    // Always worked out from the order at the start, so going back undoes it
    if (at !== s.at) arrange(moved(s.list, s.from, at));
    s.at = at;
    setHeld({ at, shift: x - s.centres[at] });
  };

  const end = (e) => {
    const s = start.current;
    if (!s || e.pointerId !== s.id) return;
    // The browser took over, for example to scroll
    if (e.type === "pointercancel" && s.at !== s.from) arrange(s.list);
    start.current = null;
    setHeld(null);
    // The click that ends a drag comes right after this, and must not open the picker
    setTimeout(() => { dragged.current = false; });
  };

  const key = (e, from) => {
    const to = from + ({ ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0);
    if (to === from || start.current) return;
    e.preventDefault();
    if (to < 0 || to >= KEYS.length) return;
    arrange(moved(KEYS.map((k) => colors[k]), from, to));
    row.current.children[to].focus();
  };

  return (
    <div className="swatches" ref={row}>
      {KEYS.map((name, i) => (
        <input key={name} type="color" aria-label={COLORS[name]} title={`${COLORS[name]}. Drag to reorder`} value={colors[name]}
          className={held?.at === i ? "held" : undefined}
          style={held?.at === i ? { transform: `translateX(${held.shift}px) scale(1.12)` } : undefined}
          onChange={(e) => onChange({ [name]: e.target.value })}
          onPointerDown={(e) => down(e, i)} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
          onClick={(e) => { if (dragged.current) e.preventDefault(); }}
          onKeyDown={(e) => key(e, i)} />
      ))}
    </div>
  );
}
