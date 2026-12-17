// A TV wall from the builder, translated for a home in the backend (engine/tv-wall.mjs, 13 Dec 2026)
import test from 'node:test';
import assert from 'node:assert/strict';
import { walls, translate } from '../tv-wall.mjs';

const ROOM = { clear_mm: 4720, length_mm: 7315, ceiling_mm: 2743, tv_centre_mm: 2360, usable: { from: 0, len: 4720, cut: [] } };

test('PD\'s ten and the study\'s 24 are served with the catalogue release, the ten first', async () => {
  const w = await walls('v2');
  assert.equal(w.ok, true); assert.equal(w.refs.length, 34); assert.ok(w.release && w.release.id);
  assert.deepEqual(w.refs.filter((r) => r.ten).map((r) => r.name), ['D01', 'D02', 'D03', 'D04', 'D05', 'D06', 'D07', 'D08', 'D09', 'D10']);
  assert.ok(w.refs.slice(0, 10).every((r) => r.ten));
});

// PD, 14 Dec 2026: "the shelf placements can be moved ... the drawer types can be changed ... add a panel over a panel"
test('an edited wall: a panel on the panel stands proud, the fronts go as bays, shelves hang at their height', async () => {
  const { refs } = await walls('v2'), d3 = refs.find((r) => r.name === 'D03');
  const spec = JSON.parse(JSON.stringify(d3.spec));
  spec.overlay = { kind: 'on', w: 1500, h: 900, bottom: 800, material: 'oak' };
  spec.console = Object.assign({}, spec.console, { front: 'mixed', sections: 5, endFront: 'drawers', innerFront: 'flapdown', midFront: 'liftup' });
  spec.ledge = { kind: 'shelf', at: 2300, len: 1800, material: 'oak' };
  const t = await translate({ name: 'D03, edited', spec }, ROOM, 'v2');
  assert.equal(t.ok, true, t.error);
  const L = t.comp.tv_wall.columns[0].layers;
  const over = L.filter((l) => l.proud_mm > 0);
  assert.equal(over.length, 1); assert.equal(over[0].kind, 'backdrop_panel');
  const consoles = L.filter((l) => /^console/.test(l.kind));
  assert.deepEqual(consoles.flatMap((l) => l.bays), ['drawers', 'flapdown', 'liftup', 'flapdown', 'drawers']);
  const ledge = L.find((l) => l.kind === 'open_shelves' && l.mount_mm > 2000);
  assert.ok(ledge, 'the shelf over the TV hangs at its own height'); assert.ok(!t.notes.some((n) => /1\.7 m/.test(n)));
});

test('every reference translates into catalogue parts that stay on the usable stretch', async () => {
  const { refs } = await walls('v2');
  for (const r of refs) {
    const t = await translate(r, ROOM, 'v2');
    assert.equal(t.ok, true, `${r.name}: ${t.error}`);
    const L = t.comp.tv_wall.columns[0].layers;
    assert.ok(L.length > 0, r.name);
    L.forEach((l) => { assert.ok(l.at_mm - l.width_mm / 2 >= -1 && l.at_mm + l.width_mm / 2 <= ROOM.usable.len + 1, `${r.name}: ${l.kind} off the wall`); assert.ok(l.code, `${r.name}: ${l.kind} has no shade`); });
    assert.deepEqual(t.fitted, [4720, 2743]);
  }
});

test('a door swing narrows the wall; too little left is said, not laid', async () => {
  const { refs } = await walls('v2');
  const t = await translate(refs[0], { ...ROOM, usable: { from: 1000, len: 2600, cut: ["the foyer's door"] } }, 'v2');
  assert.equal(t.ok, true);
  t.comp.tv_wall.columns[0].layers.forEach((l) => assert.ok(l.at_mm - l.width_mm / 2 >= 999 && l.at_mm + l.width_mm / 2 <= 3601, `${l.kind} on the swing`));
  assert.ok(t.notes.some((n) => /swing/.test(n)));
  const no = await translate(refs[0], { ...ROOM, usable: { from: 0, len: 1500, cut: ["the foyer's door"] } }, 'v2');
  assert.equal(no.ok, false); assert.match(no.error, /1800 mm/);
});

// PD, 14 Dec 2026, on his left wall: the units stood mirrored from the builder's drawing. The builder draws left to right as one
// faces the wall; on a bottom or left wall the plan runs the other way, so each place there is the top wall's turned round
test('a bottom or left wall lays the drawing as faced: each place the mirror of a top wall\'s', async () => {
  const { refs } = await walls('v2');
  for (const r of refs.filter((x) => x.ten)) {
    const room = Object.assign({}, ROOM, { tv_centre_mm: 2000, usable: { from: 300, len: 4200, cut: [] } });
    const top = await translate(r, Object.assign({ side: 'T' }, room), 'v2');
    const left = await translate(r, Object.assign({}, room, { side: 'L', tv_centre_mm: ROOM.clear_mm - room.tv_centre_mm, usable: { from: ROOM.clear_mm - 300 - 4200, len: 4200, cut: [] } }), 'v2');
    assert.equal(top.ok && left.ok, true, r.name);
    const T = top.comp.tv_wall.columns[0].layers, L = left.comp.tv_wall.columns[0].layers;
    assert.equal(T.length, L.length, r.name);
    T.forEach((l) => assert.ok(L.some((m) => m.kind === l.kind && m.width_mm === l.width_mm && Math.abs((ROOM.clear_mm - l.at_mm) - m.at_mm) <= 3), `${r.name}: ${l.kind} at ${l.at_mm} has no mirror on the left wall`));
    const tvT = top.comp.tv_wall, tvL = left.comp.tv_wall, w = tvT.columns[0].width_mm;
    assert.ok(Math.abs((ROOM.clear_mm - tvT.start_mm - w) - tvL.start_mm) <= 3, `${r.name}: the TV's column`);
  }
});
