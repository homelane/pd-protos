// Made to measure: the widths a unit's SKU allows, where it snaps, and the widths the SpaceCraft export prices it at
// (packages/core/src/sizes.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { allowedWidths, rangeOf, sampleWidths, snapWidth } from '@sku/core';

test('a one-size unit has no range', () => {
  assert.equal(rangeOf({ min_value: 600, max_value: 600, step: 1, default_value: 600 }), null);
  assert.equal(rangeOf({ min_value: null, max_value: 900, step: 1, default_value: 600 }), null);
  assert.deepEqual(rangeOf({ min_value: 700, max_value: 1200, step: 5, default_value: 1000 }), { min: 700, max: 1200, step: 5 });
});

test('a coarse step lists its sizes, with the max and the width it is built at', () => {
  // the corner base unit: 650 or 950; the slim pull-out: 150 or 400 on its steps, and built at 200
  assert.deepEqual(allowedWidths({ min: 650, max: 950, step: 300 }, 950), [650, 950]);
  assert.deepEqual(allowedWidths({ min: 150, max: 400, step: 250 }, 200), [150, 200, 400]);
  assert.equal(snapWidth({ min: 150, max: 400, step: 250 }, 200, 260), 200);
  // the sliding wardrobe: 1500 to 2200 in 50s is 15 sizes, priced at each
  assert.equal(sampleWidths({ min: 1500, max: 2200, step: 50 }, 1800).length, 15);
});

test('a fine step snaps inside the range, and is priced about every 50 mm with both ends and the built width', () => {
  const r = { min: 700, max: 1200, step: 5 };
  assert.equal(snapWidth(r, 1000, 1153), 1155);
  assert.equal(snapWidth(r, 1000, 1400), 1200);
  assert.equal(snapWidth(r, 1000, 300), 700);
  const s = sampleWidths(r, 1000);
  assert.equal(s[0], 700); assert.equal(s[s.length - 1], 1200);
  assert.ok(s.includes(1000));
  assert.ok(s.every((w, i) => i === 0 || w - s[i - 1] <= 50), 'no gap wider than 50 mm');
  assert.ok(s.every((w) => (w - 700) % 5 === 0), 'on its steps');
  // a 1 mm step: every 50 mm, the built width off the grid kept
  const t = sampleWidths({ min: 600, max: 900, step: 1 }, 864);
  assert.deepEqual(t, [600, 650, 700, 750, 800, 850, 864, 900]);
});

test('a model at another size, part by part: only the sizes the straight lines need are kept', async () => {
  const { simplifyShape, shapeExtent } = await import('@sku/core');
  // a side panel (keeps 18 mm, moves with the edge) and a door (grows with the unit), straight from 700 to 1200
  const v = [700, 800, 900, 1000, 1100, 1200];
  const at = (w: number): [number, number][] => [[w / 2 - 18, w / 2], [-(w / 2 - 18), w / 2 - 18]];
  const keep = simplifyShape(v, v.map(at), [3]);
  assert.deepEqual(keep, [0, 3, 5], 'straight lines: the ends and the built size');
  const s = { v: keep.map((i) => v[i]), e: [0, 1].map((p) => keep.flatMap((i) => at(v[i])[p])) };
  assert.deepEqual(shapeExtent(s, 0, 1150), [557, 575]);
  assert.deepEqual(shapeExtent(s, 1, 1150), [-557, 557]);
  // a kink (a part that stops growing at 1000) keeps the size where it turns
  const kinked = (w: number): [number, number][] => [[0, Math.min(w, 1000)]];
  assert.ok(simplifyShape(v, v.map(kinked)).includes(3));
});
