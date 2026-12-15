// A, B and C at a person's lines on the year (src/lines.mjs): homes, units, shares and caps; any or all; either brand;
// what A leaves goes to B, the rest to C; the homes check over the lists picked.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { categoriseYear, checkLines, yearLines, PLATFORM, YEAR_LISTS } from '../src/lines.mjs';

const it = (key, hl, dc, units) => ({ key, homes: { HL: hl, DC: dc }, units });
const ITEMS = [it('a', 900, 50, 500), it('b', 300, 300, 300), it('c', 120, 0, 150), it('d', 10, 90, 40), it('e', 5, 2, 10)];
const HOMES = { HL: 1000, DC: 500, all: 1500 };
const L = (A, B, brand = 'both') => ({ A: { homes: null, units: null, unitsPct: null, homesPct: null, cap: null, mode: 'any', ...A }, B: { homes: null, units: null, unitsPct: null, homesPct: null, cap: null, mode: 'any', ...B }, brand });
const tiers = (r) => Object.fromEntries([...r.cats].map(([k, v]) => [k, v.c]));

test('a number of homes, a number of units, any or all', () => {
  assert.deepEqual(tiers(categoriseYear(ITEMS, L({ homes: 500 }, { homes: 100 }), HOMES)), { a: 'A', b: 'A', c: 'B', d: 'B', e: 'C' });
  assert.deepEqual(tiers(categoriseYear(ITEMS, L({ units: 300 }, { units: 100 }), HOMES)), { a: 'A', b: 'A', c: 'B', d: 'C', e: 'C' });
  // all: both lines met
  assert.deepEqual(tiers(categoriseYear(ITEMS, L({ homes: 500, units: 400, mode: 'all' }, { homes: 100 }), HOMES)), { a: 'A', b: 'B', c: 'B', d: 'B', e: 'C' });
  // blank lines are not used: no line, no item in the tier
  assert.deepEqual(tiers(categoriseYear(ITEMS, L({}, {}), HOMES)), { a: 'C', b: 'C', c: 'C', d: 'C', e: 'C' });
});

test('shares of units and of homes, and homes in either brand', () => {
  // the first 60% of 1,000 units: a starts at 0, b at 50%; c at 80% is past it
  assert.deepEqual(tiers(categoriseYear(ITEMS, L({ unitsPct: 60 }, { unitsPct: 95 }), HOMES)), { a: 'A', b: 'A', c: 'B', d: 'C', e: 'C' });
  // 18% of DesignCafe's 500 homes is 90: d qualifies in either brand, not on both together (100 of 1,500)
  assert.equal(tiers(categoriseYear(ITEMS, L({ homesPct: 18 }, {}, 'either'), HOMES)).d, 'A');
  assert.equal(tiers(categoriseYear(ITEMS, L({ homesPct: 18 }, {}, 'both'), HOMES)).d, 'C');
  assert.equal(tiers(categoriseYear(ITEMS, L({ homes: 90 }, {}, 'either'), HOMES)).d, 'A');
});

test('a cap keeps the most homes and lets the rest fall to the next tier', () => {
  const r = categoriseYear(ITEMS, L({ homes: 100, cap: 2 }, { homes: 100, cap: 1 }), HOMES);
  assert.deepEqual(tiers(r), { a: 'A', b: 'A', c: 'B', d: 'C', e: 'C' });
  const r2 = categoriseYear(ITEMS, L({ homes: 100, cap: 1 }, { homes: 1000 }), HOMES);
  assert.deepEqual(r2.cats.get('b'), { c: 'C', why: ["past A's cap of 1"] });
});

test('lines are checked as the page sends them', () => {
  assert.deepEqual(checkLines({}).boards, PLATFORM);
  assert.throws(() => checkLines({ nope: {} }), /no list nope/);
  assert.throws(() => checkLines({ boards: { A: { homesPct: 120 } } }), /at most 100/);
  assert.throws(() => checkLines({ boards: { A: { cap: 2.5 } } }), /whole/);
  assert.throws(() => checkLines({ boards: { brand: 'one' } }), /both or either/);
});

const YF = path.resolve(import.meta.dirname, '../.data/year.json'), CF = path.resolve(import.meta.dirname, '../.data/year-coverage.json');
test('the year at the platform\'s lines: every item in one tier, the homes check in order', { skip: !fs.existsSync(YF) || !fs.existsSync(CF) }, () => {
  const Y = JSON.parse(fs.readFileSync(YF, 'utf8')), C = JSON.parse(fs.readFileSync(CF, 'utf8'));
  assert.deepEqual(C.lists, YEAR_LISTS.map(([id]) => id)); assert.equal(C.projects.length, Y.overview.homes.all);
  const r = yearLines(Y, C, {});
  for (const l of r.lists) { assert.equal(l.A + l.B + l.C, l.items, l.id); assert.ok(l.unitsA <= l.unitsAB + 1e-9); }
  assert.ok(r.check.both.A.share <= r.check.both.AB.share);
  assert.equal(r.check.HL.projects + r.check.DC.projects, r.check.both.projects);
  // every list's items in the homes file are the year's own
  for (const [id] of YEAR_LISTS) assert.equal(C.keys[id].length, r.cats[id].size, id);
  // with nothing in A the homes check serves only homes that used none of the lists
  const none = Object.fromEntries(YEAR_LISTS.map(([id]) => [id, { A: {}, B: {} }]));
  assert.equal(yearLines(Y, C, none).check.both.A.projects, C.projects.filter((p) => [1, 2, 3, 9].every((i) => !p[i].length)).length);
});
