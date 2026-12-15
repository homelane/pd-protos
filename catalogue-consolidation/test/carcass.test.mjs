// Kitchen base units by carcass (src/carcass.mjs): a carcass type is the box (sides, top, bottom, back) read from each unit's
// panels in Nucleus; what is inside and the settings don't split it; a rule is one front layout on one type, and the rules
// make exactly today's catalogue.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { partOf, recipeOf, nameOf, insideWords, buildCarcasses } from '../src/carcass.mjs';

test('each panel goes to its slot by name, whatever Nucleus files it under', () => {
  const is = (name, type, slot, kind) => assert.deepEqual(partOf(name, type), { slot, kind }, `${name} (${type})`);
  is('Side Panel Left', 'Left Side - 100', 'side', 'panel');
  is('Side Frame Right', 'Other', 'side', 'frame');
  is('Top Horizontal Ripper Front', 'Top Ripper Front', 'top', 'flat rails');
  is('Top Vertical Ripper Rear', 'Back Ripper', 'top', 'upright rails');
  is('Top Panel', 'Top', 'top', 'panel'); // "panel top" is not an L-shaped top
  is('L Corner Top Panel', 'L Top', 'top', 'L panel');
  is('Bottom Panel', 'Bottom', 'bottom', 'panel');
  is('Bottom Horizontal Ripper Front', 'Bottom Ripper', 'bottom', 'rails');
  is('Back Vertical Ripper Top', 'Back Ripper', 'back', 'rails'); // a back rail, though its name says top
  is('Bottom Vertical Ripper Rear', 'Back Ripper', 'back', 'rails');
  is('Back Panel', 'Back Panel-90', 'back', 'panel');
  is('Blind Corner Panel', 'Dummy Panel', 'inside', 'blind panel');
  is('Mid Vertical', 'Vertical Fixed Shelf', 'inside', 'partition');
  is('Tyrox Back 2', 'Other', 'inside', 'drawer box');
  is('Tyrox Bottom 2', 'Other', 'inside', null); // a drawer box is counted once, by its back
  is('Removable Shelf', 'Removable Shelf', 'inside', 'removable shelf');
});

test('a box recipe: the strongest kind in each slot, inside apart', () => {
  const B1S = [['Side Panel Left', 'Left Side'], ['Side Panel Right', 'Right Side'], ['Top Horizontal Ripper Rear', 'Top Ripper Back'], ['Top Horizontal Ripper Front', 'Top Ripper Front'], ['Bottom Panel', 'Bottom'], ['Back Panel', 'Back Panel']];
  const r = recipeOf(B1S);
  assert.equal(r.key, 'box|panel|flat rails|panel|panel');
  assert.equal(nameOf(r), 'Flat top rails, bottom, back');
  // a fixed shelf and a blind panel inside don't change the box
  const withShelf = recipeOf([...B1S, ['Fixed Shelf', 'Horizontal Fixed Shelf'], ['Blind Corner Panel', 'Dummy Panel']]);
  assert.equal(withShelf.key, r.key);
  assert.equal(insideWords(withShelf.inside), '1 blind panel, 1 fixed shelf');
  // a sink box: upright rails, a bottom, only a low rail at the back
  const SB = recipeOf([['Side Panel Left', 'Left Side'], ['Side Panel Right', 'Right Side'], ['Top Vertical Ripper Rear', 'Back Ripper'], ['Top Vertical Ripper Front', 'Front Ripper'], ['Bottom Panel', 'Bottom'], ['Bottom Vertical Ripper Rear', 'Back Ripper']]);
  assert.equal(nameOf(SB), 'Upright top rails, bottom, back rails');
  // a composite is boxes joined, a type of its own
  assert.notEqual(recipeOf(B1S, true).key, r.key);
});

const unit = (id, o = {}) => ({ id, code: `U${id}`, name: 'Unit', brand: 'HL', look: 'S', grip: 'Handle', use: 'plain', build: 'modular', hand: '', homes: { HL: 0, DC: 0 }, pieces: 0, w: [300, 600], widths: [], ...o });
const box = (extra = []) => ({ size: { W: 600, H: 720, D: 560 }, flags: { legs: true }, legs: 4, skirt: null, carcassKey: 'k', construction: 'Base', panels: [['Side Panel Left', 'Left Side'], ['Side Panel Right', 'Right Side'], ['Top Horizontal Ripper Rear', 'Top Ripper Back'], ['Top Horizontal Ripper Front', 'Top Ripper Front'], ['Bottom Panel', 'Bottom'], ['Back Panel', 'Back Panel'], ...extra] });
const open = { size: { W: 600, H: 720, D: 560 }, flags: {}, legs: 0, skirt: 100, carcassKey: 'n', construction: 'Sink', panels: [['Side Panel Left', 'Left Side'], ['Side Panel Right', 'Right Side'], ['Top Vertical Ripper Rear', 'Back Ripper'], ['Bottom Horizontal Ripper Rear', 'Bottom Ripper']] };

test('every unit is one rule on one type; settings and what is inside do not split a type; homes count once', () => {
  const bu = {
    looks: [{ key: 'S', n: 1, label: '1 shutter' }, { key: 'D', n: 2, label: '1 drawer' }],
    units: [unit(1, { homes: { HL: 2, DC: 0 } }), unit(2, { grip: 'Gola', brand: 'DC', homes: { HL: 0, DC: 1 } }), unit(3, { look: 'D', homes: { HL: 1, DC: 0 } }), unit(4, { use: 'sink' })],
  };
  const built = { 1: box(), 2: box([['Fixed Shelf', 'Horizontal Fixed Shelf']]), 3: box(), 4: open };
  const r = buildCarcasses({ bu, built, homes: [['HL', [0, 2]], ['HL', [0]], ['DC', [1]]], keep: new Set([1]) });
  assert.equal(r.types.length, 2);
  const [t1] = r.types;
  assert.deepEqual(t1.codes, [1, 2, 3], 'a Gola unit with a fixed shelf is the same box');
  assert.deepEqual(t1.homes, { HL: 2, DC: 1, all: 3 }, 'the first home has two of its units, counted once');
  assert.deepEqual(r.rules.map((x) => [x.id, x.codes]), [['C1.1', [1, 2]], ['C1.2', [3]], ['C2.1', [4]]]);
  assert.deepEqual(r.rules[0].opening, [['Gola', 1], ['Handle', 1]]);
  assert.equal(r.rules[0].combos.today, 2); assert.equal(r.rules[0].combos.allowed, 2);
  assert.equal(r.levels.types.used, 1, 'no home used the sink box');
  assert.deepEqual(r.served.map((s) => s.homes), [3, 3]);
});

test('the built file: every kitchen base unit on one type and one rule, the rules make the catalogue exactly', (t) => {
  const f = path.resolve(import.meta.dirname, '../.data/base-units-carcass.json'), b = path.resolve(import.meta.dirname, '../.data/base-units.json');
  if (!fs.existsSync(f) || !fs.existsSync(b)) return t.skip('not built: npm run carcass');
  const r = JSON.parse(fs.readFileSync(f, 'utf8')), bu = JSON.parse(fs.readFileSync(b, 'utf8'));
  assert.equal(r.units.length, bu.units.length);
  const byRule = r.rules.flatMap((x) => x.codes), byType = r.types.flatMap((x) => x.codes);
  assert.equal(byRule.length, r.units.length); assert.equal(new Set(byRule).size, r.units.length);
  assert.equal(byType.length, r.units.length); assert.equal(new Set(byType).size, r.units.length);
  for (const u of r.units) assert.ok(r.rules.find((x) => x.id === u.rule)?.type === u.type, u.code);
  assert.equal(r.served.at(-1).homes, r.homes, 'all the types together serve every home');
  assert.ok(r.levels.types.n <= r.levels.families.n && r.levels.families.n <= r.levels.constructions.n && r.levels.constructions.n <= r.levels.codes.n, 'each level folds the one before');
  assert.equal(r.combos.today, r.levels.configured.n);
});
