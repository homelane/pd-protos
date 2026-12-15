// Construction principles: how one box is measured.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measure } from '../src/principles.mjs';

// B2S as Nucleus builds it at 600 x 720 x 560: [name, type, board, w, h, d, x, y, z, inside]
const b2s = {
  std: [['Side Panel Left', 'Left Side', 18, 18, 720, 560, 0, 0, 0, 0], ['Side Panel Right', 'Right Side', 18, 18, 720, 560, 582, 0, 0, 0],
    ['Top Horizontal Ripper Rear', 'Top Ripper Back', 18, 564, 18, 100, 18, 0, 702, 0], ['Top Horizontal Ripper Front', 'Top Ripper Front', 18, 564, 18, 100, 18, -460, 702, 0],
    ['Bottom Panel', 'Bottom', 18, 564, 18, 560, 18, 0, 0, 0], ['Back Panel', 'Back Panel', 9, 574, 694, 18, 13, -10, 13, 0]],
  stdFronts: [['Plain Shutter Left', 'PS', 298, 718, 1, 1], ['Plain Shutter Right', 'PS', 298, 718, 301, 1]],
  flags: { legs: true },
};
test('a standard base unit reads as the principles say', () => {
  const r = measure({ kind: 'Base' }, b2s);
  assert.equal(r.board, '18 mm');
  assert.equal(r.sides, 'reach the top of the unit');
  assert.equal(r.bottom, 'between the sides');
  assert.equal(r.top, '2 rails at the top, no full top');
  assert.equal(r.back, '9 mm');
  assert.equal(r.backFit, 'grooved into the sides');
  assert.equal(r.backSet, '10 mm in from the rear');
  assert.equal(r.plinth, 'legs');
  assert.equal(r.overlay, 'full overlay (fronts cover the sides)');
  assert.equal(r.gap, '2 mm between fronts');
  assert.equal(r.edge, '1 mm in from the left edge');
});
test('a panel is not a box', () => {
  assert.equal(measure({ kind: 'Base' }, { std: [['End Panel', 'Other', 18, 18, 720, 560, 0, 0, 0, 0]] }), null);
});
test('a box that follows every core principle has nothing broken; a 25 mm board is a break', async () => {
  const { conform } = await import('../src/principles-page.mjs');
  const r = measure({ kind: 'Base' }, b2s);
  assert.deepEqual(conform({ kind: 'Base' }, r), []);
  const thick = { ...b2s, std: b2s.std.map((p) => (/side/i.test(p[0]) ? [p[0], p[1], 25, ...p.slice(3)] : p)) };
  assert.ok(conform({ kind: 'Base' }, measure({ kind: 'Base' }, thick)).some((b) => b.startsWith('board')));
});
