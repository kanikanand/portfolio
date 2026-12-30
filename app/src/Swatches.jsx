import { useRef, useState } from "react";
import { COLORS, FEWEST, coloursOf, layOut, recolour } from "./settings.js";

const ROLES = Object.keys(COLORS);

const moved = (list, from, to) => {
  const next = [...list];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

// The colours in use, as one strip. A click opens the colour picker, dragging sideways (or
// the left and right arrow keys) moves a colour, and the button under it takes it out.
export default function Swatches({ colors, onChange }) {
  const list = coloursOf(colors);
  const [removed, setRemoved] = useState([]);  // { colour, at }, so they can be put back
  const row = useRef(null), start = useRef(null), dragged = useRef(false);
  const [held, setHeld] = useState(null); // { at, shift }: the place the held colour is over
  const arrange = (next) => onChange(recolour(colors, next));

  const remove = (at) => {
    if (list.length <= FEWEST) return;
    setRemoved([...(list.length === ROLES.length ? [] : removed), { colour: list[at], at }]);
    onChange(layOut(list.toSpliced(at, 1)));
  };
  const last = list.length < ROLES.length && removed.findLast((r) => !list.includes(r.colour));
  const putBack = () => {
    setRemoved(removed.slice(0, removed.indexOf(last)));
    onChange(layOut(list.toSpliced(last.at, 0, last.colour)));
  };

  const down = (e, from) => {
    if (e.button !== 0 || start.current) return;
    dragged.current = false;
    const centres = [...row.current.querySelectorAll(".swatch")].map((el) => el.offsetLeft + el.offsetWidth / 2);
    start.current = { id: e.pointerId, x: e.clientX, from, at: from, centres, list };
  };

  const move = (e) => {
    const s = start.current;
    if (!s || e.pointerId !== s.id) return;
    if (!dragged.current) {
      if (Math.abs(e.clientX - s.x) < 5) return;
      dragged.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const ends = [s.centres[0], s.centres[s.list.length - 1]];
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
    if (e.key === "Delete" || e.key === "Backspace") return remove(from);
    const to = from + ({ ArrowLeft: -1, ArrowRight: 1 }[e.key] ?? 0);
    if (to === from || start.current) return;
    e.preventDefault();
    if (to < 0 || to >= list.length) return;
    arrange(moved(list, from, to));
    row.current.querySelectorAll("input")[to].focus();
  };

  return (
    <div className="swatches" ref={row}>
      {list.map((colour, i) => {
        const label = COLORS[ROLES.find((k) => colors[k] === colour)], style = held?.at === i ? { transform: `translateX(${held.shift}px)` } : undefined;
        return (
          <div key={i} className={held?.at === i ? "swatch held" : "swatch"} style={style}>
            <input type="color" aria-label={label} title={`${label}. Drag to reorder`} value={colour}
              onChange={(e) => arrange(list.with(i, e.target.value))}
              onPointerDown={(e) => down(e, i)} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
              onClick={(e) => { if (dragged.current) e.preventDefault(); }}
              onKeyDown={(e) => key(e, i)} />
            {list.length > FEWEST && <button aria-label={`Remove ${label}`} title="Remove this colour" onClick={() => remove(i)}>×</button>}
          </div>
        );
      })}
      {last && <button className="back" aria-label="Put the last colour back" title="Put the last colour back" onClick={putBack}>+</button>}
    </div>
  );
}
