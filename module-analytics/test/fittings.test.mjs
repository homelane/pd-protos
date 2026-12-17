// the fittings a module needs, by rule (src/fittings.mjs), and the kind of each accessory (src/accessories.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { fittingsFor, hingesFor } from '../src/fittings.mjs';
import { kindOf, fittingOf } from '../src/accessories.mjs';

const mod = (o = {}) => ({ name: 'X', remarks: '', type: 'Kitchen Base Modules', kind: 'Base', ...o });
const by = (list, f) => list.find((x) => x.fitting === f);

test('a hinged shutter gets hinges by its height; a drawer gets a pair of channels', () => {
  assert.deepEqual([hingesFor(718), hingesFor(1200), hingesFor(2000), hingesFor(2100)], [2, 3, 4, 5]);
  const f = fittingsFor(mod(), { fronts: [['Plain Shutter', 'PS', 598, 718], ['1st Drawer Facia', 'DF', 598, 150]], legs: 4 });
  assert.match(by(f, 'Hinge').need, /^2 concealed soft-close hinges/);
  assert.match(by(f, 'Drawer channel').need, /^1 pair of drawer channels/);
  assert.match(by(f, 'Handle').need, /^2 handles/);
  assert.equal(by(f, 'Leg or skirting').listed, 'kit');
});

test('push to open, lift-up, Gola and sliding each bring their own fitting, and no hinge where none swings', () => {
  const po = fittingsFor(mod({ remarks: 'Base 1 Shutter Push To Open' }), { fronts: [['Push To Open Plain Shutter', 'POPS', 598, 718]] });
  assert.ok(by(po, 'Push to open')); assert.ok(!by(po, 'Handle'));
  const lift = fittingsFor(mod({ kind: 'Wall', remarks: 'Wall 1 Top Lift Shutter' }), { construction: 'Wall Cabinet Lift Up Unit', fronts: [['Lift Up Shutter', 'LU', 898, 400]] }, { accessories: [{ kind: 'Lift-up or lift-down fitting' }] });
  assert.equal(by(lift, 'Lift-up fitting').listed, 'accessories'); assert.ok(!by(lift, 'Hinge')); assert.ok(by(lift, 'Wall hanger'));
  const gola = fittingsFor(mod({ type: 'Kitchen Gola Base Modules' }), { fronts: [['Gola Drawer Facia', 'GDF', 598, 300]] }, { kit: [{ fitting: 'Handleless profile' }] });
  assert.equal(by(gola, 'Handleless profile').listed, 'kit');
  const sl = fittingsFor(mod({ type: 'Inset Sliding Wardrobe', kind: 'Tall' }), { construction: { sliding: true }, fronts: [['Plain Shutter', 'PS', 900, 2100], ['Plain Shutter', 'PS', 900, 2100]] });
  assert.ok(by(sl, 'Sliding system')); assert.ok(!by(sl, 'Hinge'));
});

test('an accessory\'s kind comes from the hardware it is built from, then its name; hardware falls into a fitting', () => {
  assert.equal(kindOf('Tyrox 3 Inner basket -600mm', ['Basket - SS']), 'Basket');
  assert.equal(kindOf('Something', ['Drawer System - Innotech']), 'Drawer system');
  assert.equal(kindOf('Pan Hanging Rack'), 'Plate, pan or dish rack');
  assert.equal(fittingOf({ Name: 'Clip top hinge', Category: 'Hinge - Soft-Close', IsHinge: 1 }), 'Hinge');
  assert.equal(fittingOf({ Name: 'TANDEM 500', Category: 'Channel - Soft-Close', IsChannel: 1 }), 'Drawer channel');
});
