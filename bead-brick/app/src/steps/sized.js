import { toBeads } from '../lib/picture.js';
import { pictures } from '../lib/store.js';
/** A new cover size: pictures are converted again, anything else keeps its beads and is stretched or trimmed. */
export function getSized(d, n, levels, resize) {
  const c = d.src.kind === 'picture' && pictures.get(d.src.img);
  return { ...d, n, rows: c ? toBeads(c, d.src, n, levels, d.size, d.box) : resize(d.rows, n, levels) };
}
