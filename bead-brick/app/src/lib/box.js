import { dist, hexLab } from './color.js';
import { stripes } from './weave.js';

export const FINISHES = { silver: 'Silver-lined', clear: 'See-through', solid: 'Solid', matte: 'Matte' };
// The 12-compartment box, in the order the compartments sit: left to right, top to bottom
export const BOX = [
  ['Green', '#3f8f5c'], ['Yellow', '#ecd02c'], ['Champagne', '#c0a271'],
  ['Teal', '#2f93a3'], ['Crystal', '#dfe3dc'], ['Bronze', '#94682b'],
  ['Blue', '#2431ab'], ['Purple', '#65409f'], ['Dark brown', '#4b3219'],
  ['Ruby', '#9d2233'], ['Plum', '#9a3a86'], ['Orange', '#e7572c'],
].map(([name, hex], i) => ({ id: i + 1, name, hex, finish: 'silver', have: true, swap: 0 }));

export const nearest = (box, bead) => {
  const L = hexLab(bead.hex), ok = box.filter((b) => b.have && b.id !== bead.id);
  return ok.length ? ok.reduce((a, b) => (dist(hexLab(b.hex), L, 1, 2.5) < dist(hexLab(a.hex), L, 1, 2.5) ? b : a)) : bead;
};
/** id -> the id actually used, once beads that have run out are swapped for something in the box. */
export function seer(box) {
  const m = new Map(box.map((b) => {
    if (b.have) return [b.id, b.id];
    const s = box.find((x) => x.id === b.swap && x.have);
    return [b.id, (s || nearest(box, b)).id];
  }));
  const first = (box.find((b) => b.have) || box[0]).id;
  return (id) => m.get(id) ?? first;
}

// The finished striped cover, read bead by bead from photos of both faces. [colour, levels], top to bottom
export const COVER = [[2, 6], [11, 2], [2, 2], [3, 5], [5, 4], [4, 2], [7, 2], [11, 6], [2, 2], [11, 2], [7, 2], [4, 2], [5, 2], [3, 2], [2, 2], [11, 2], [2, 1]];
export const coverRows = (n = 26) => stripes(COVER, n);
