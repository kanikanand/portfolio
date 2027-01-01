import test from 'node:test';
import assert from 'node:assert/strict';
import { readPhoto } from '../src/lib/photo.js';
import { BOX } from '../src/lib/box.js';
import { linear, rgb } from '../src/lib/color.js';

test('stripes photographed in warm, dim light are read back in order', () => {
  const plan = [[2, 6], [11, 4], [4, 4], [7, 6], [2, 4]], levels = plan.flatMap(([id, k]) => Array(k).fill(id)), W = 200, H = 500, data = new Uint8ClampedArray(W * H * 4);
  const srgb = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  for (let y = 0; y < H; y++) { const l = Math.min(levels.length - 1, Math.max(0, Math.round((y / H) * (levels.length + 1) - 1))), c = rgb(BOX[levels[l] - 1].hex).map(linear); for (let x = 0; x < W; x++) data.set([srgb(c[0] * 0.7), srgb(c[1] * 0.6), srgb(c[2] * 0.42), 255], (y * W + x) * 4); }
  const r = readPhoto({ data, width: W, height: H }, [[0, 0], [1, 0], [1, 1], [0, 1]], levels.length, 26, '8', true, BOX.filter((b) => [2, 4, 7, 11].includes(b.id)), true);
  const got = []; r.labels.forEach((x) => { if (got.at(-1) !== r.map[x[0]]) got.push(r.map[x[0]]); });
  assert.deepEqual(got, plan.map((p) => p[0]));
});
