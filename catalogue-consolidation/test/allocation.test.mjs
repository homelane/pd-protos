// Room budgets (src/allocation.mjs): a home's scope from the rooms it did; BHK and city read plainly; homes like a new one
// read from the most specific group with enough homes, dropping the least telling factor first, and saying so.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scopeOf, bhkOf, cityOf, buildModel, allocate, MIN } from '../src/allocation.mjs';

test('scope: the rooms a home did; a full home did every bedroom its BHK has', () => {
  assert.equal(scopeOf({ K: 1, L: 1, B: 1, beds: 2, bhkN: 2 }), 'full');
  assert.equal(scopeOf({ K: 1, L: 1, B: 1, beds: 1, bhkN: 3 }), 'klb');
  assert.equal(scopeOf({ K: 1, L: 1, B: 1, beds: 1, bhkN: null }), 'full', 'BHK not recorded: read as full');
  assert.equal(scopeOf({ K: 1, L: 0, B: 1, beds: 2, bhkN: 2 }), 'kb');
  assert.equal(scopeOf({ K: 1, L: 0, B: 0, beds: 0, bhkN: 2 }), 'k');
  assert.equal(scopeOf({ K: 0, L: 1, B: 0, beds: 0, bhkN: 2 }), 'l');
  assert.equal(scopeOf({ K: 0, L: 0, B: 0, beds: 0, bhkN: 2 }), 'o');
});

test('BHK and city read plainly', () => {
  assert.deepEqual(bhkOf('2.5 BHK'), { label: '2 BHK', n: 2 });
  assert.deepEqual(bhkOf('5 BHK'), { label: '4 BHK or more', n: 5 });
  assert.deepEqual(bhkOf('Villa'), { label: '4 BHK or more', n: 4 });
  assert.deepEqual(bhkOf('3'), { label: '3 BHK', n: 3 });
  assert.deepEqual(bhkOf('No Data'), { label: null, n: null });
  assert.equal(cityOf('Bangalore'), 'Bengaluru'); assert.equal(cityOf('calcutta'), 'Kolkata'); assert.equal(cityOf('delhi'), 'Delhi'); assert.equal(cityOf(''), null);
});

// a made-up year: Bengaluru 2 BHK full homes (enough to answer), Kolkata full homes (too few with the city)
const home = (o) => ({ scope: 'full', bhk: '2 BHK', city: 'Bengaluru', sqft: 1100, order: 8e5, kitchen: 0.4, bedrooms: 0.45, living: 0.15, other: 0, kitchenRs: 3.2e5, perBedroomRs: 1.8e5, beds: 2, baseRunM: 4.2, wallRunM: 3, talls: 0, kitchenPerBaseM: 76000, wardrobePerBedM: 1.9, ...o });
const year = [...Array.from({ length: MIN }, () => home()), ...Array.from({ length: 5 }, () => home({ city: 'Kolkata', sqft: 800, kitchen: 0.3, bedrooms: 0.55, baseRunM: 2.8 }))];

test('homes like this one: the closest group with enough homes, and which factor was dropped', () => {
  const m = buildModel(year, { made: 'test' });
  assert.ok(Object.values(m.cells).every((c) => Object.values(c).every((x) => x.n >= MIN)), 'no group answers with fewer than MIN homes');
  const a = allocate(m, { city: 'Bangalore', bhk: '2 BHK' });
  assert.equal(a.budget.rs, 8e5); assert.equal(a.budget.given, false);
  assert.equal(a.split.basis.exact, true); assert.equal(a.split.rooms.kitchen.rs, 320000); assert.equal(a.split.perBedroomRs, 180000);
  assert.equal(a.kitchen.baseRunM.median, 4.2); assert.equal(a.wardrobe.perBedroomM.median, 1.9);
  // Kolkata has too few homes: read without the city, and say so
  const k = allocate(m, { city: 'Kolkata', bhk: '2 BHK', budget: 6e5 });
  assert.equal(k.budget.given, true); assert.equal(k.budget.rs, 6e5);
  assert.ok(!k.split.basis.exact && k.split.basis.dropped.includes('city'), 'the split was read without the city');
  assert.ok(Math.abs(k.split.rooms.kitchen.share - (MIN * 0.4 + 5 * 0.3) / (MIN + 5)) < 1e-3, 'every home counts once the city is dropped');
  // a kitchen alone has no bedrooms and no wardrobe
  const none = allocate(m, { bhk: '2 BHK', scope: 'k' });
  assert.ok(none.error, 'no kitchen-only homes in this year: an honest no');
});

test('the built model: every group has enough homes, the shares add up, and a full 3 BHK reads more than a 2 BHK', (t) => {
  const f = path.resolve(import.meta.dirname, '../.data/allocation.json');
  if (!fs.existsSync(f)) return t.skip('not built: npm run budget-split');
  const m = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const c of Object.values(m.cells.split)) { assert.ok(c.n >= m.min); const s = Object.values(c.share).reduce((a, x) => a + x, 0); assert.ok(Math.abs(s - 1) < 0.002, `shares add to ${s}`); }
  const two = allocate(m, { city: 'Bengaluru', bhk: '2 BHK' }), three = allocate(m, { city: 'Bengaluru', bhk: '3 BHK' });
  assert.ok(three.budget.rs > two.budget.rs);
  assert.equal(three.split.beds, 3);
  // nothing in the model names a home, customer or quote
  assert.doesNotMatch(JSON.stringify(m), /Ben-|DC-\d|HL-\d|[0-9a-f]{8}-[0-9a-f]{4}-/);
});
