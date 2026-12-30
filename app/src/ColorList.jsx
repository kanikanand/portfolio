import { useEffect, useRef, useState } from "react";
import { COLORS } from "./settings.js";

const REGIONS = Object.keys(COLORS);

const moved = (list, from, to) => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

// Typing only applies once it is a full six-digit colour, and an unfinished value is
// dropped on leaving the field
function Hex({ label, value, onChange }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  const type = (input) => {
    setText(input);
    const match = input.trim().match(/^#?([0-9a-f]{6})$/i);
    if (match) onChange("#" + match[1].toLowerCase());
  };
  return (
    <input type="text" aria-label={`${label} hex`} value={text} maxLength={9} spellCheck={false}
      onChange={(e) => type(e.target.value)} onBlur={() => setText(value)} />
  );
}

// Every region of the sketch with its colour. The regions stay where they are. Dragging
// a row, or the arrow keys on its handle, moves its colour to another region.
export default function ColorList({ colors, onChange }) {
  const list = useRef(null), start = useRef(null);
  const [held, setHeld] = useState(null);           // { at, shift }: the region the held colour is over
  const values = REGIONS.map((k) => colors[k]);
  const arrange = (next) => onChange(Object.fromEntries(REGIONS.map((k, i) => [k, next[i]])));

  const down = (e, from) => {
    if (e.button !== 0 || start.current) return;
    const centres = [...list.current.children].map((el) => el.offsetTop + el.offsetHeight / 2);
    start.current = { id: e.pointerId, y: e.clientY, from, at: from, centres, values };
    e.currentTarget.setPointerCapture(e.pointerId);
    setHeld({ at: from, shift: 0 });
  };

  const move = (e) => {
    const s = start.current;
    if (!s || e.pointerId !== s.id) return;
    const y = Math.min(s.centres.at(-1), Math.max(s.centres[0], s.centres[s.from] + e.clientY - s.y));
    const at = s.centres.reduce((best, c, i) => (Math.abs(c - y) < Math.abs(s.centres[best] - y) ? i : best), 0);
    // Always worked out from the order at the start, so going back undoes it
    if (at !== s.at) arrange(moved(s.values, s.from, at));
    s.at = at;
    setHeld({ at, shift: y - s.centres[at] });
  };

  const end = (e) => {
    const s = start.current;
    if (!s || e.pointerId !== s.id) return;
    // The browser took over, for example to scroll
    if (e.type === "pointercancel" && s.at !== s.from) arrange(s.values);
    start.current = null;
    setHeld(null);
  };

  const key = (e, from) => {
    const to = from + ({ ArrowUp: -1, ArrowDown: 1 }[e.key] ?? 0);
    if (to === from || start.current) return;
    e.preventDefault();
    if (to < 0 || to >= values.length) return;
    arrange(moved(values, from, to));
    list.current.querySelectorAll(".grip")[to].focus();
  };

  return (
    <ul className="colors" ref={list}>
      {REGIONS.map((region, i) => {
        const label = COLORS[region], set = (value) => onChange({ [region]: value }), here = held?.at === i;
        return (
          <li key={region} className={here ? "held" : undefined}>
            <span className="region">{label}</span>
            <div className="colour" style={here ? { transform: `translateY(${held.shift}px)` } : undefined}>
              <input type="color" aria-label={label} value={colors[region]} onChange={(e) => set(e.target.value)} />
              <Hex label={label} value={colors[region]} onChange={set} />
              <button className="grip" aria-label={`Move ${label} colour`} title="Drag to another region"
                onPointerDown={(e) => down(e, i)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onKeyDown={(e) => key(e, i)}>
                <svg viewBox="0 0 16 10" aria-hidden="true"><path d="M2 2h12M2 5h12M2 8h12" /></svg>
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
