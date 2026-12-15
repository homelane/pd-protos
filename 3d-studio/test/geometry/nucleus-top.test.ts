// An open-topped Nucleus box takes a top in its shutter finish (PD, 15 Nov 2026: "the wooden tops are mostly calibrated
// and produced separately"); a shelf, a panel, a wall unit or one with its own top row does not.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openTopped, ownTopOf } from '../../geometry/generators/nucleus.ts';

const row = (name: string, type: string) => ({ name, type });
const sideTable = { module_class: 'HL Junior', construction: 'Alice-Side Table With Drawer', name: 'HLJ-Side Table With Drawer-IN', flags: { base: true } as never,
  fronts: [{ name: 'Drawer Facia', type: 'DF' }] as never, panels: [row('Side Panel Left', 'Left Side'), row('Side Panel Right', 'Right Side'), row('Fixed Shelf 1', 'Horizontal Fixed Shelf'), row('Drawer Side Left', 'Drawer Left')] };
test('an HL Junior side table built with no top takes a board top', () => {
  assert.equal(openTopped(sideTable), true);
  assert.deepEqual(ownTopOf(sideTable), { top: 'board', basin: null });
});
test('a box with its top row, a wall unit, a shelf with no sides and a unit with no fronts keep theirs', () => {
  assert.equal(openTopped({ ...sideTable, panels: [...sideTable.panels, row('Top Panel', 'Top')] }), false);
  assert.equal(openTopped({ ...sideTable, flags: { wall: true } as never }), false);
  assert.equal(openTopped({ ...sideTable, panels: [row('Open Shelf', 'Shelf')] }), false);
  assert.equal(openTopped({ ...sideTable, fronts: [] as never }), false);
});
