import { useMemo } from "react";
import { colorsAt, stimuli, timeline } from "./states.js";

const W = 280, BASE = 66, UNIT = 48;    // UNIT is the height of amplitude 1

// The response curve at this load with a scrubber. The render loop moves the
// scrubber through the ref, so playback doesn't re-render React.
export default function Timeline({ load, complexity, playhead, onSeek }) {
  const [line, fill] = useMemo(() => timeline(load, complexity).map((fn) => {
    const points = Array.from({ length: 561 }, (_, i) => {
      const t = i / 560;
      return `${(t * W).toFixed(1)},${(BASE - fn(t) * UNIT).toFixed(1)}`;
    });
    return "M" + points.join("L");
  }), [load, complexity]);

  return (
    <div className="timeline" style={{ "--curve": colorsAt(load).bg }}>
      <svg viewBox={`0 0 ${W} 132`} aria-hidden="true">
        {[0, 1, 2, 3].map((i) => <line key={i} className="grid" x2={W} y1={BASE - i * UNIT / 3} y2={BASE - i * UNIT / 3} />)}
        <path className="fill" d={`${fill}L${W},${BASE}L0,${BASE}Z`} />
        <path className="curve" d={line} />
        {stimuli(load, complexity).map(([t, strength], i) => <line key={i} className="tick" opacity={strength} x1={t * W} x2={t * W} y1="120" y2="130" />)}
      </svg>
      <input ref={playhead} type="range" min="0" max="1" step="0.001" defaultValue="0"
        aria-label="Position in the loop" onInput={(e) => onSeek(+e.target.value)} />
      <p>Line: response. Fill: complexity.</p>
    </div>
  );
}
