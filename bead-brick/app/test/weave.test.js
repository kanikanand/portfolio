import test from 'node:test';
import assert from 'node:assert/strict';
import { colOf, count, fitAround, inWords, neighbours, rowsOf, runs, slotOf, stitchOrder } from '../src/lib/weave.js';
import { BOX, coverRows, seer } from '../src/lib/box.js';

const n = 26, rows = coverRows(n), name = (id) => BOX[id - 1].name;
test('first row is the full ring, later rows are half', () => {
  assert.equal(stitchOrder(1, n).length, 26);
  for (let r = 2; r <= rowsOf(rows.length); r++) assert.equal(stitchOrder(r, n).length, 13);
});
test('every bead is stitched exactly once', () => {
  const seen = new Set(); for (let r = 1; r <= rowsOf(rows.length); r++) for (const [l, i] of stitchOrder(r, n)) { assert.ok(i >= 0 && i < 13 && Number.isInteger(i)); seen.add(l + ',' + i); }
  assert.equal(seen.size, rows.length * 13);
});
test('each added bead sits between two raised beads of the row before', () => {
  for (let r = 2; r < 60; r++) for (const [l, i] of stitchOrder(r, n)) for (const c of [colOf(l, i) - 1, colOf(l, i) + 1]) assert.ok(slotOf(l - 1, (c + n) % n) >= 0);
  assert.equal(neighbours(5, 3, n, 46).length, 6);
});
test('words add up to the bead count', () => {
  const total = inWords(rows, n, (x) => x, name).reduce((a, e) => a + (e.to - e.from + 1) * [...e.text.matchAll(/(\d+) /g)].reduce((s, m) => s + +m[1], 0), 0);
  assert.equal(total, Object.values(count(rows)).reduce((a, b) => a + b)); assert.equal(runs(rows, 1, n).length, 1);
});
test('a bead that ran out is swapped for one that is in the box', () => {
  const box = BOX.map((b) => (b.id === 4 ? { ...b, have: false } : b)), see = seer(box);
  assert.notEqual(see(4), 4); assert.equal(see(2), 2); assert.equal(fitAround('8'), 26);
});
