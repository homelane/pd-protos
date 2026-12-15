// The beaded TV wall (PD, 17 Oct 2026, from a photo: "add beaded wall paneling in the catalog and actually add this in
// the 02 client home"): the beaded panel builds to its size with its cove measured along the edges it lights (the price
// takes the LED profile by the metre and the strip by the 5 m roll), and the rounded-end console builds to its stated
// size with a cut list to cost it by.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutList, getGenerator, partMesh, resolveParams } from '@sku/core';

const build = (key: string, over: Record<string, string | number | boolean> = {}) => {
  const g = getGenerator(key)!;
  return g.build({ dims: { w: 0, d: 0, h: 0 }, params: resolveParams(g.params, over) });
};
const tris = (out: ReturnType<typeof build>) => out.parts.reduce((a, p) => a + partMesh(p).idx.length / 3, 0);

test('a beaded panel builds to its size, its cove along the top and both sides', () => {
  const out = build('wall.beadedPanel@1', { width_mm: 2600, height_mm: 2300, bead_mm: 45, radius_mm: 320, bottom_radius_mm: 0 });
  assert.ok(Math.abs(out.bounds.w - 2600) <= 1 && Math.abs(out.bounds.h - 2300) <= 1 && out.bounds.d <= 75, `${out.bounds.w} x ${out.bounds.h} x ${out.bounds.d}`);
  // the top (less its two rounded corners) and both sides: about 2510 + 2 x 2210, the corners' arcs a little shorter
  const straight = (2600 - 90) + 2 * (2300 - 90), m = out.metrics.cove_m * 1000;
  assert.ok(m > straight * 0.93 && m < straight, `cove ${m} mm against ${straight} mm`);
  assert.equal(out.metrics.led_rolls, 2);
  assert.equal(Math.round(out.metrics.area_sqft), 64);
  assert.ok(tris(out) < 20000);
});

test('a cove all round is longer, none prices no light', () => {
  const sides = build('wall.beadedPanel@1').metrics.cove_m, round = build('wall.beadedPanel@1', { cove: 'all_round' }).metrics.cove_m;
  assert.ok(round > sides, `${round} m all round against ${sides} m`);
  const none = build('wall.beadedPanel@1', { cove: 'none' });
  assert.equal(none.metrics.cove_m, 0);
  assert.equal(none.metrics.led_rolls, 0);
  assert.ok(!none.parts.some((p) => p.finish === 'emissive'));
});

test('the rounded-end console builds to its size, with drawers and a cut list to cost', () => {
  for (const drawers of [1, 2, 3]) {
    const out = build('living.roundedConsole@1', { width_mm: 2700, height_mm: 420, depth_mm: 430, drawers });
    assert.deepEqual([out.bounds.w, out.bounds.h, out.bounds.d], [2700, 420, 430]);
    assert.equal(out.metrics.drawers, drawers);
    const cl = cutList(out, { materialFor: () => 'BWR plywood', finishFor: () => 'Laminate', hardware: [] });
    assert.equal(cl.panels.filter((p) => p.name === 'Drawer front').reduce((a, p) => a + p.qty, 0), drawers);
    assert.ok(cl.panels.some((p) => /Rounded end skin/.test(p.name)), 'the rounded ends are costed');
    assert.ok(cl.profiles.some((p) => /Gold aluminium trim/.test(p.name)), 'the gold trim is costed');
    assert.ok(tris(out) < 20000);
  }
  const plain = build('living.roundedConsole@1', { fronts: 'flat', trim: false });
  assert.ok(!plain.parts.some((p) => p.cut?.name === 'Gold aluminium trim'));
});
