// Use what is live, and make it closed (PD, 18 Oct 2026). A live unit made to measure already covers a request for it at
// another size inside its range, so Create points to it instead of making a new one; and a wardrobe, loft or TV wall is
// closed (a side panel each end, a top, fronts over the opening), not a frame or an open box.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { closureOf, coverOf, rangesText, type Axes, type GeometryIR } from '@sku/core';

const axes = (w: [number, number, number], h?: [number, number, number], d?: [number, number, number]): Axes => ({
  width_mm: { range: w[0] === w[1] ? null : { min: w[0], max: w[1], step: w[2] }, built: w[0] },   // a real unit is built at a size on its steps, here its smallest
  ...(h ? { height_mm: { range: { min: h[0], max: h[1], step: h[2] }, built: h[0] } } : {}),
  ...(d ? { depth_mm: { range: { min: d[0], max: d[1], step: d[2] }, built: d[1] } } : {}),
});

test('a size inside a made-to-measure range is covered, at that size', () => {
  const b3dr = axes([400, 900, 5], [600, 750, 5], [400, 560, 1]);   // B3DR, the 3-drawer base
  const c = coverOf(b3dr, { width_mm: 900 });
  assert.equal(c.covers, true);
  assert.deepEqual(c.made_at, { width_mm: 900 });
  assert.equal(coverOf(b3dr, { width_mm: 900, height_mm: 720, depth_mm: 473 }).covers, true);
});

test('a size outside the range, or off its steps, is not covered, and says why', () => {
  const b3dr = axes([400, 900, 5], [600, 750, 5]);
  const wide = coverOf(b3dr, { width_mm: 1100 });
  assert.equal(wide.covers, false);
  assert.match(wide.misses[0], /width 1100 is outside 400 to 900/);
  assert.equal(coverOf(b3dr, { height_mm: 800 }).covers, false);
  // one axis in, one out: not covered, and only the one that misses is named
  const mixed = coverOf(b3dr, { width_mm: 800, height_mm: 800 });
  assert.equal(mixed.covers, false);
  assert.equal(mixed.misses.length, 1);
  assert.deepEqual(mixed.made_at, { width_mm: 800 });
  // the Fusion cabinet comes in 1200 or 1500 only
  const fes = axes([1200, 1500, 300]);
  assert.equal(coverOf(fes, { width_mm: 1500 }).covers, true);
  assert.equal(coverOf(fes, { width_mm: 1350 }).covers, false);
  assert.match(coverOf(fes, { width_mm: 1350 }).misses[0], /not one of its sizes/);
});

test('a unit that comes in one size covers only that size, and nothing asked means covered', () => {
  const one = axes([1800, 1800, 1]);
  assert.equal(coverOf(one, { width_mm: 1800 }).covers, true);
  assert.equal(coverOf(one, { width_mm: 1700 }).covers, false);
  assert.equal(coverOf(one, {}).covers, true);
});

test('the ranges read in words', () => {
  assert.equal(rangesText(axes([400, 900, 5], [600, 750, 5], [400, 560, 1])), 'width 400 to 900 in steps of 5, height 600 to 750 in steps of 5, depth 400 to 560 mm');
  assert.equal(rangesText(axes([1200, 1500, 300])), 'width 1200 to 1500 in steps of 300 mm');
  assert.equal(rangesText(axes([1800, 1800, 1])), 'width 1800 mm');
});

// ---- closed or open: the parts the library really builds, as boards (mm)
const board = (group: string, name: string, size: [number, number, number], at: [number, number, number]) => ({ id: name + at.join(','), shape: 'box', size, at, cut: { group, name } }) as never;
const unit = (parts: unknown[], w: number, h: number, d: number) => ({ parts, bounds: { w, h, d }, metrics: {} }) as unknown as GeometryIR;

test('a loft box (LBL-2S) is closed: a side each end, a top, two shutters', () => {
  const c = closureOf(unit([
    board('carcass', 'Side panel', [18, 700, 430], [-441, 350, 215]), board('carcass', 'Side panel', [18, 700, 430], [441, 350, 215]),
    board('carcass', 'Bottom', [864, 18, 430], [0, 9, 215]), board('carcass', 'Top', [864, 18, 430], [0, 691, 215]), board('back', 'Back panel', [864, 664, 8], [0, 350, 4]),
    board('front', 'Shutter L', [448, 698, 18], [-225, 350, 439]), board('front', 'Shutter R', [448, 698, 18], [225, 350, 439]),
  ], 900, 700, 430));
  assert.equal(c.closed, true);
  assert.deepEqual(c.open, []);
});

test('a loft frame and shutter (LF&S-2S) is open from the side and above: a frame, not a box', () => {
  // stiles and rails 100 mm deep at the front of a bay 603 deep (the unit below), with two shutters
  const c = closureOf(unit([
    board('carcass', 'Frame stile', [18, 620, 100], [-441, 310, 510]), board('carcass', 'Frame stile', [18, 620, 100], [441, 310, 510]),
    board('carcass', 'Frame top rail', [864, 18, 100], [0, 611, 510]), board('carcass', 'Frame bottom rail', [864, 18, 100], [0, 9, 510]),
    board('front', 'Shutter L', [448, 618, 18], [-225, 310, 569]), board('front', 'Shutter R', [448, 618, 18], [225, 310, 569]),
  ], 900, 720, 603));
  assert.equal(c.closed, false);
  assert.ok(c.open.includes('no side panels') && c.open.includes('no top'), c.open.join('; '));
});

test('an open base has no fronts; a base with shutters waits for its counter and is closed', () => {
  const shell = [
    board('carcass', 'Side panel', [18, 700, 560], [-441, 350, 280]), board('carcass', 'Side panel', [18, 700, 560], [441, 350, 280]),
    board('carcass', 'Bottom', [864, 18, 560], [0, 109, 280]), board('carcass', 'Back ripper', [864, 18, 100], [0, 691, 50]), board('carcass', 'Front ripper', [864, 18, 100], [0, 691, 510]),
  ];
  const open = closureOf(unit(shell, 900, 700, 560));
  assert.equal(open.closed, false);
  assert.match(open.open.join('; '), /open front, no doors or drawers/);
  const shut = closureOf(unit([...shell, board('front', 'Shutter L', [448, 600, 18], [-225, 400, 569]), board('front', 'Shutter R', [448, 600, 18], [225, 400, 569])], 900, 700, 578));
  assert.equal(shut.closed, true, shut.open.join('; '));
});

test('a flat panel or filler has no inside to be open', () => {
  const c = closureOf(unit([board('carcass', 'Panel', [900, 300, 18], [0, 150, 9])], 900, 300, 18));
  assert.equal(c.applies, false);
  assert.equal(c.closed, true);
});
