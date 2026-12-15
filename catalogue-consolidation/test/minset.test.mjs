// The minimum set of base units (src/minset.mjs): units that do the same job stand in for each other, the unit most homes
// chose stays, another only for widths it is not made in, and to reach a target short of every home the groups the fewest
// homes need go first.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { useOf, buildOf, handOf, groupOf, minimumSet, DEFAULTS } from '../src/minset.mjs';

const unit = (id, o = {}) => ({ id, code: `U${id}`, name: 'Base Cabinet 1 Shutter', brand: 'HL', look: 'S', use: 'plain', grip: 'Handle', build: 'modular', homes: { HL: 0, DC: 0 }, pieces: 0, w: [300, 600], widths: [], ...o });

test('what a unit is for, and how its box is built, from its name and code', () => {
  assert.equal(useOf({ name: 'Sink Unit 2 Shutter With Bottom', code: 'SB2S-v1' }), 'sink');
  assert.equal(useOf({ name: 'Hob Cabinet 3 Drawer', code: 'H3DR' }), 'hob');
  assert.equal(useOf({ name: 'Base Cabinet Bottle Pull Out', code: 'B1SPO' }), 'pull-out');
  assert.equal(useOf({ name: 'Base Cabinet 1 Shutter', code: 'B1S' }), 'plain', 'a cabinet is not a bin');
  assert.equal(buildOf({ name: 'Semi Modular Base 1 Shutter', code: 'B1S-Regular', type: 'Semi Modular Kitchen Base Modules-Regular' }), 'semi-modular');
  assert.equal(buildOf({ name: 'Doowup-Base Hob Cabinet', code: 'DW-H3DR-v1' }), 'Doowup');
});

test('a left and a right hand unit never stand in for each other while hands are kept apart', () => {
  assert.equal(handOf({ code: 'BBC1S-Left', name: 'Base Blind Corner Module 1 Shutter - Left' }), 'L');
  assert.equal(handOf({ code: 'SBBC1S- Right', name: 'Sink Base Blind Corner' }), 'R');
  assert.equal(handOf({ code: 'B1S', name: 'Base Cabinet 1 Shutter' }), '');
  const units = [unit(1, { look: 'B:S', hand: 'L', homes: { HL: 9, DC: 0 } }), unit(2, { look: 'B:S', hand: 'R', homes: { HL: 2, DC: 0 } })];
  const homes = [['HL', [0]], ['HL', [1]]];
  assert.deepEqual([...minimumSet(units, homes).keep].sort(), [0, 1]);
  assert.deepEqual(minimumSet(units, homes, { hand: false }).keep, [0], 'switched off, one hand stands in for the other');
});

test('a group is the look, use and opening by default; brand and build only when switched on', () => {
  const a = unit(1), b = unit(2, { brand: 'DC', build: 'semi-modular' }), c = unit(3, { grip: 'Gola' });
  assert.equal(groupOf(a), groupOf(b));
  assert.notEqual(groupOf(a), groupOf(c));
  assert.equal(groupOf(a, { ...DEFAULTS, grip: false }), groupOf(c, { ...DEFAULTS, grip: false }));
  assert.notEqual(groupOf(a, { ...DEFAULTS, brand: true }), groupOf(b, { ...DEFAULTS, brand: true }));
});

test('in a group the unit most homes chose stays, and the rest stand in by it', () => {
  const units = [unit(1, { homes: { HL: 5, DC: 0 } }), unit(2, { brand: 'DC', homes: { HL: 0, DC: 9 } }), unit(3)];
  const r = minimumSet(units, [['HL', [0]], ['DC', [1]], ['DC', [1]]]);
  assert.deepEqual(r.keep, [1]);
  assert.equal(r.standIn.get(0), 1); assert.equal(r.standIn.get(2), 1);
  assert.equal(r.served, 3); assert.equal(r.unused, 0, 'a unit no home used in a kept group stands in, it is not left out');
});

test('a second unit stays only for widths homes ordered that the first is not made in', () => {
  const units = [unit(1, { homes: { HL: 9, DC: 0 }, w: [300, 600], widths: [[450, 20]] }), unit(2, { homes: { HL: 2, DC: 0 }, w: [600, 1200], widths: [[900, 5]] }), unit(3, { homes: { HL: 1, DC: 0 }, w: [300, 600], widths: [[500, 1]] })];
  const r = minimumSet(units, [['HL', [0]], ['HL', [1]], ['HL', [2]]]);
  assert.deepEqual([...r.keep].sort(), [0, 1]);
  assert.equal(r.standIn.get(2), 0);
});

test('to reach a target short of every home, the groups the fewest homes need go first; a home with a group left out is not served', () => {
  const units = [unit(1, { homes: { HL: 3, DC: 0 } }), unit(2, { look: 'SS', homes: { HL: 1, DC: 0 } }), unit(3, { look: 'D' })];
  const homes = [['HL', [0]], ['HL', [0]], ['HL', [0, 1]]];
  assert.equal(minimumSet(units, homes).keep.length, 2);
  const r = minimumSet(units, homes, { target: 0.6 });
  assert.deepEqual(r.keep, [0]); assert.equal(r.served, 2); assert.equal(r.dropped.length, 1);
  assert.equal(r.unused, 1, 'the group no home used is left out with no loss');
});

test('the built files: at its starting rules every home is served, and every unit is kept, stands in, or was used by no home', (t) => {
  const b = path.resolve(import.meta.dirname, '../.data/base-units.json'), h = path.resolve(import.meta.dirname, '../.data/base-units-homes.json');
  if (!fs.existsSync(b) || !fs.existsSync(h)) return t.skip('not built: npm run baseunits');
  const bu = JSON.parse(fs.readFileSync(b, 'utf8')), homes = JSON.parse(fs.readFileSync(h, 'utf8')).homes;
  const r = minimumSet(bu.units, homes);
  assert.equal(r.served, r.homes); assert.equal(r.homes, bu.withBase.HL + bu.withBase.DC);
  assert.equal(r.keep.length + r.standIn.size + r.unused, bu.units.length);
  for (const [i, j] of r.standIn) { assert.equal(groupOf(bu.units[i]), groupOf(bu.units[j])); assert.equal(bu.units[i].hand, bu.units[j].hand, `${bu.units[i].code} by ${bu.units[j].code}`); }
  assert.ok(r.keep.every((i) => bu.units[i].homes.HL + bu.units[i].homes.DC > 0), 'only units homes chose are kept');
});
