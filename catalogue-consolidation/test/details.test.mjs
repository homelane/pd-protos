// The most used base units in detail (src/details.mjs): hardware drawn where the drilling places it (a hinge's cup, arm
// and plate; a runner's two members), a drill pattern read from the panel's nearest edges, and the drillings a panel role
// takes across units.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { roleOf, patternOf, hardwareOf, buildDetails } from '../src/details.mjs';

const side = (name, ops, length = 720, width = 560) => ({ part: name, name, group: 'carcass', length, width, thickness: 18, ops });
const bottom = (length) => side('Bottom Panel', [['joint cam', 'top face', 34, 37, 15, 13, [0, 0, 0]], ['joint cam', 'top face', length - 34, 37, 15, 13, [0, 0, 0]]], length, 560);

test('a panel role is the same across units: shape marks, ordinals and brand words aside', () => {
  assert.equal(roleOf({ name: 'Side Panel Left (shaped)', group: 'carcass' }), 'Side panel, left');
  assert.equal(roleOf({ name: 'Top Horizontal Ripper Rear', group: 'carcass' }), 'Top rail, rear');
  assert.equal(roleOf({ name: 'G Profile Plain Shutter Left', group: 'front' }), 'Door, left');
  assert.equal(roleOf({ name: '2nd Gola Drawer Facia', group: 'front' }), 'Drawer front');
  assert.equal(roleOf({ name: 'Gola Pull Out Plain Shutter', group: 'front' }), 'Pull-out front');
});

test('a drill pattern is read from the nearest edges: a 600 and a 900 bottom drilled alike are one pattern', () => {
  assert.equal(patternOf(bottom(564)), patternOf(bottom(864)));
  const moved = bottom(564); moved.ops[1][2] = 500;
  assert.notEqual(patternOf(bottom(564)), patternOf(moved));
});

test("a hinge is drawn where its holes are: the cup in the door, the arm and plate on the side panel's plate holes", () => {
  const d = {
    parts: [{ id: 'p1', of: 'Plain Shutter', cut: { name: 'Plain Shutter', group: 'front' } }],
    drilling: { panels: [
      { part: 'p1', name: 'Plain Shutter', group: 'front', ops: [['hinge cup', 'back face', 100, 22.5, 35, 13, [-276.5, 201, 560]]] },
      side('Side Panel Left', [['hinge plate', 'right face', 85, 523, 5, 12, [-282, 185, 523]], ['hinge plate', 'right face', 117, 523, 5, 12, [-282, 217, 523]]]),
    ] },
  };
  const hw = hardwareOf(d), [cup, arm, plate] = hw;
  assert.deepEqual(hw.map((h) => h.cut.name), ['Hinge cup, 35 mm', 'Hinge arm', 'Hinge mounting plate']);
  assert.equal(cup.of, 'Plain Shutter', 'the cup turns with the door'); assert.equal(arm.of, undefined); assert.equal(plate.of, undefined, 'the arm and plate stay on the box');
  assert.deepEqual(plate.at, [-279, 201, 523], 'on the plate holes, inside the panel');
  assert.equal(cup.at[2], 566.5, 'bored into the back of the door');
});

test('a runner is drawn on each row of runner holes: a cabinet member that stays, a drawer member that goes', () => {
  const row = (y) => [75, 299, 523].map((z) => ['runner', 'right face', y - 100, z, 5, 12, [-282, y, z]]);
  const hw = hardwareOf({ parts: [], drilling: { panels: [side('Side Panel Left', [...row(151), ...row(511)])] } });
  assert.deepEqual(hw.map((h) => h.cut.name), ['Runner, cabinet member', 'Runner, drawer member', 'Runner, cabinet member', 'Runner, drawer member']);
  assert.equal(hw[0].size[2], 523 - 75 + 60);
  assert.ok(hw.every((h) => !h.of));
});

test('the units over the line, each role\'s drillings lettered, and a pull-out without runner holes said', () => {
  const bu = { units: [{ id: 1, code: 'A', pieces: 2000, homes: {} }, { id: 2, code: 'B', pieces: 1500, homes: {} }, { id: 3, code: 'C', pieces: 10, homes: {} }] };
  const unit = (front, length) => ({ parts: [{ id: 'f', cut: { name: front, group: 'front' } }], drilling: { notes: ['typical'], panels: [bottom(length)] } });
  const r = buildDetails(bu, (id) => (id === 1 ? unit('Plain Shutter', 564) : unit('Pullout Plain Shutter', 864)), 1000);
  assert.deepEqual(r.units.map((u) => u.code), ['A', 'B']);
  assert.deepEqual(r.compare.find((c) => c.role === 'Bottom').patterns.map((p) => p.units), [[1, 2]], 'one drilling at two widths');
  assert.equal(r.units[1].kind, 'Pull-out'); assert.equal(r.units[1].gaps.length, 1);
});

test('the built file: the units over 1,000 pieces (and the minimum set), every hinge cup drawn as a hinge', (t) => {
  const f = path.resolve(import.meta.dirname, '../.data/base-units-detail.json'), b = path.resolve(import.meta.dirname, '../.data/base-units.json');
  if (!fs.existsSync(f) || !fs.existsSync(b)) return t.skip('not built: npm run details');
  const r = JSON.parse(fs.readFileSync(f, 'utf8')), bu = JSON.parse(fs.readFileSync(b, 'utf8')), ids = new Set(r.units.map((u) => u.id));
  const over = bu.units.filter((u) => u.pieces > r.min).map((u) => u.id);
  assert.deepEqual([...r.top].sort(), [...over].sort());
  assert.ok(over.every((id) => ids.has(id)), 'every unit over the line is in it');
  if (r.set !== 'minimum') assert.equal(ids.size, over.length);
  for (const u of r.units) {
    assert.equal(u.hardware.filter((h) => h.cut.name.startsWith('Hinge cup')).length, u.holes['hinge cup'], u.code);
    const rows = u.hardware.filter((h) => h.cut.name === 'Runner, cabinet member').length;
    assert.equal(rows > 0, u.holes.runner > 0, u.code); assert.ok(rows * 2 <= u.holes.runner, `${u.code}: each runner on at least 2 holes`);
  }
});
