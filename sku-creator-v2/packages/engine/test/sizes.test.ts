// Sizes in 5 mm steps, but a unit whose sizes follow another part's (PD, 8 Nov 2026: "certain models where there's a
// dependency, like sliding door groups. We can't do them in steps of 5 because of the door sizes"): only the axes its part
// sets keep their own; a composite run is never one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CUT_TO_SITE, onSteps, sizedBy, stepLock } from '@v2/geometry';

test("a unit sized by its part keeps its own sizes on that part's axes only", () => {
  assert.equal(sizedBy('Inset Sliding Wardrobe - 2 Door (INSW-2DR)', 'width_mm'), 'its sliding or folding doors');
  assert.equal(sizedBy('Inset Sliding Wardrobe - 2 Door (INSW-2DR)', 'height_mm'), 'its sliding or folding doors');
  assert.equal(sizedBy('Inset Sliding Wardrobe - 2 Door (INSW-2DR)', 'depth_mm'), null, 'its depth goes in 5 mm steps');
  assert.equal(sizedBy('Sliding Folding Wardrobe - 4 Door (4DSF)', 'width_mm'), 'its sliding or folding doors');
  assert.equal(sizedBy('Base Cabinet Bottle Pull Out (B1SPO)', 'width_mm'), 'its pull-out fitting');
  assert.equal(sizedBy('Base Cabinet Bottle Pull Out (B1SPO)', 'height_mm'), null, "a bottle pull-out's height adjusts");
  assert.equal(sizedBy('Base Cabinet with Wicker Basket & shutter', 'width_mm'), 'its basket');
  assert.equal(sizedBy('Tall Cabinet Shutter- Built In Oven And Built In Microwave', 'height_mm'), 'the appliance it houses');
  assert.equal(sizedBy('Composite-Base 2 Shutter 1 Bottle Pull Out Base 3 Drawer', 'width_mm'), null, 'a composite run takes up any width');
  assert.equal(sizedBy('Composite-Base Hob 3 Drawer With Tyrox Tandem drawer', 'width_mm'), null);
  assert.equal(sizedBy('Base Cylinder unit 1 Shutter', 'width_mm'), null, 'a cylinder cabinet fits any width over its least');
  assert.equal(sizedBy('Base Cabinet 2 Shutter', 'width_mm'), null);
  assert.ok(CUT_TO_SITE.test('Kitchen Wall Filler'), 'a filler is cut to the site, as before');
});

test('a size put on any step a person picks: widths on its grid, heights and depths round the standard; locked where cut to the site or sized by a part', () => {
  assert.deepEqual(onSteps('width_mm', 650, 950, 950, 50), { min: 650, max: 950, step: 50, default: 950 });
  assert.deepEqual(onSteps('width_mm', 412, 903, 600, 25), { min: 425, max: 900, step: 25, default: 600 });
  assert.deepEqual(onSteps('height_mm', 300, 375, 300, 25), { min: 300, max: 375, step: 25, default: 300 });
  assert.deepEqual(onSteps('depth_mm', 400, 560, 560, 50), { min: 410, max: 560, step: 50, default: 560 });
  assert.equal(onSteps('width_mm', 610, 640, 620, 50), null, 'no step of 50 inside 610 to 640');
  assert.deepEqual(onSteps('width_mm', 400, 900, 400), { min: 400, max: 900, step: 50, default: 400 }, 'the standard steps when none is picked');
  assert.equal(stepLock('Sliding Wardrobe 2 Door', 'width_mm'), 'its sizes follow its sliding or folding doors');
  assert.equal(stepLock('Sliding Wardrobe 2 Door', 'depth_mm'), null, "a door doesn't set its depth");
  assert.equal(stepLock('Kitchen Wall Filler', 'height_mm'), 'cut to the site, to the millimetre');
  assert.equal(stepLock('Base Cabinet 1 Shutter', 'width_mm'), null);
});

test("an L corner's top and bottom are one board each, drawn as two arms with the inner corner open (Spacecraft Max v3, 8 Nov 2026)", async () => {
  const { rowParts } = await import('../../geometry/src/generators/nucleus.ts');
  // GOLA-BLC2S as Nucleus's rows give it: a 932 x 932 top and bottom, cut from their full size and shaped
  const row = (name: string, z: string) => ({ name, type: 'Horizontal', thickness: 18, w: 'W-T', h: 'T', d: 'W-T', x: '0', y: '0', z, symbol: true });
  const vars = { W: 950, H: 720, D: 560, T: 18, F: 100, S: 0 };
  const { parts } = rowParts([row('Top', 'H-T'), row('Bottom', '0'), { name: 'Side', type: 'Vertical', thickness: 18, w: 'T', h: 'H', d: 'D', x: 'W-T', y: '0', z: '0' }], vars, 100, true, undefined, { xn: -475 + 560, D: 560 });
  const top = parts.find((p) => /^Top/.test(p.cut?.name ?? ''))!;
  assert.equal(top.shape, 'extrude');
  assert.deepEqual(top.size, [932, 18, 932], 'its box is still the blank it is cut from');
  // the outline, back in the unit's own place: the main arm full width to the front at 560, the return arm to x 85
  const at = (u: number, v: number) => [Math.round(top.at[0] + u), Math.round(top.at[2] + v)];
  assert.deepEqual(top.profile!.outer.map(([u, v]) => at(u, v)), [[-475, 0], [457, 0], [457, 560], [85, 560], [85, 932], [-475, 932]]);
  assert.equal(parts.find((p) => p.cut?.name === 'Side')!.shape, 'box', 'an upright panel is as it was');
  // a unit that is not a corner: its top is the plain board
  assert.equal(rowParts([row('Top', 'H-T')], vars, 100, true).parts[0].shape, 'box');
});
