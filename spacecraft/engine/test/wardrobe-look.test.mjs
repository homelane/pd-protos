// The wardrobe builder's rulebook (prototype-3/js/wardrobe_rules.js, PD 14 Dec 2026: the TV wall's way for wardrobes):
// its numbers are SKU Creator V3's, its starts hold every must, and a run that breaks V3's sizes is caught.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import * as WM from '../v3/src/wardrobe-model.mjs';
const require = createRequire(import.meta.url);
const W = require('../../prototype-3/js/wardrobe_rules.js');

test('the builder\'s run is V3\'s: heights, plinth, depths, lofts, shutter and sliding widths', () => {
  assert.deepEqual(W.V3.heights, [WM.HEIGHTS[0], WM.HEIGHTS.at(-1)]);
  assert.equal(W.V3.hStd, WM.HEIGHT_STD); assert.equal(W.V3.plinth, WM.PLINTH);
  assert.equal(W.V3.depth.hinged, WM.DEPTHS.hinged[0]); assert.equal(W.V3.depth.sliding, WM.DEPTHS.sliding[0]);
  assert.deepEqual(W.V3.loft, [WM.LOFT_HEIGHTS[0], WM.LOFT_HEIGHTS.at(-1)]);
  const one = WM.boxLayouts(1).find((l) => l.key === 'S'), two = WM.boxLayouts(2).find((l) => l.key === '(S|S)'), open = WM.boxLayouts(1).find((l) => l.key === 'O');
  assert.deepEqual(W.V3.one, one.widths); assert.deepEqual(W.V3.two, two.widths); assert.deepEqual(W.V3.open, open.widths);
  for (const l of WM.slidingLayouts()) assert.deepEqual(W.V3.slide[l.key], l.widths);
});

test('PD\'s ten hold every must, in every colour combination', () => {
  assert.equal(W.TEN.length, 10);
  for (const s of W.TEN) {
    assert.deepEqual(W.check(s.spec).filter((r) => !r.ok && r.level === 'must').map((r) => r.id), [], s.id);
    for (const c of W.COMBOS) assert.deepEqual(W.check(W.recolour(s.spec, c)).filter((r) => !r.ok && r.level === 'must').map((r) => r.id), [], `${s.id} in ${c.id}`);
  }
});

test('a colour combination moves the fronts to its main shade and the parts in another shade to its second', () => {
  const w = W.recolour(W.TEN.find((t) => t.id === 'W08').spec, W.COMBOS.find((c) => c.id === 'sage-cream'));
  assert.equal(w.front.shade, 'sage'); assert.equal(w.boxes[0].shade, 'cream'); assert.equal(w.frame.mat, 'cream');
});

test('a run V3 does not make, a loft over the ceiling and a knob on glass are caught', () => {
  const s = W.blank(); s.run.w = 2400; s.run.doors = 3;   // 800 mm shutters
  assert.ok(W.check(s).find((r) => r.id === 'wd.shutters' && !r.ok));
  const t = W.blank(); t.wall.h = 2600; t.loft.h = 592;
  assert.ok(W.check(t).find((r) => r.id === 'wd.ceiling' && !r.ok));
  const u = W.blank(); u.boxes = [{ type: 'glass' }]; u.handle.kind = 'knob';
  assert.ok(W.check(u).find((r) => r.id === 'wd.handle' && !r.ok));
});
