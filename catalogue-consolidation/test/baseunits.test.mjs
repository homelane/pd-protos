// Base units, bundled by look (src/looks.mjs, src/baseunits.mjs): a look is how the fronts sit, mirror images and a
// skirting drawer's height don't split one, a skirting look is only a unit named for one, and a look's homes count a
// home once however many of its units the home has.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { lookOf } from '../src/looks.mjs';
import { buildBaseUnits, isKitchenBase } from '../src/baseunits.mjs';

// a front: [name, type, w, h, x, z]
const C = (W, H, fronts, extra = {}) => ({ size: { W, H, D: 560 }, fronts, ...extra });
const key = (c, m) => lookOf(c, m).key;

test('one shutter, two shutters, and how they open does not split a look', () => {
  assert.equal(lookOf(C(600, 720, [['Plain Shutter', 'PS', 598, 718, 1, 1]])).label, '1 shutter');
  const two = (t) => C(900, 720, [['L', t, 448, 718, 1, 1], ['R', t, 448, 718, 451, 1]]);
  assert.equal(lookOf(two('PS')).label, '2 shutters');
  assert.equal(key(two('PS')), key(two('GPS')), 'Gola');
  assert.equal(key(two('PS')), key(two('GPRPS')), 'G-profile');
  assert.deepEqual([lookOf(two('PS')).grip, lookOf(two('GPS')).grip, lookOf(two('GPRPS')).grip], ['Handle', 'Gola', 'G-profile']);
});

test('a left and a right version are one look', () => {
  const left = C(1200, 720, [['S', 'PS', 598, 718, 1, 1], ['D1', 'DF', 598, 178, 601, 541], ['D2', 'DF', 598, 538, 601, 1]]);
  const right = C(1200, 720, [['D1', 'DF', 598, 178, 1, 541], ['D2', 'DF', 598, 538, 1, 1], ['S', 'PS', 598, 718, 601, 1]]);
  assert.equal(key(left), key(right));
});

test('drawers: equal or graduated; a skirting drawer only on a unit named for one, whatever its height', () => {
  assert.equal(lookOf(C(600, 720, [['1', 'DF', 598, 178, 1, 541], ['2', 'DF', 598, 178, 1, 361], ['3', 'DF', 598, 358, 1, 1]])).label, '3 drawers, graduated');
  assert.equal(lookOf(C(600, 720, [['1', 'DF', 598, 358, 1, 361], ['2', 'DF', 598, 358, 1, 1]])).label, '2 drawers, equal');
  const sk = (h) => C(800, 800, [['K', 'PODF', 798, h, 1, 1], ['L', 'PS', 398, 698, 1, h + 3], ['R', 'PS', 398, 698, 401, h + 3]]);
  const m = { code: 'B2S1SKTDR-DC', name: 'Base Module 2 Shutter with Skirting Drawer' };
  assert.equal(lookOf(sk(98), m).label, '2 shutters, with a skirting drawer');
  assert.equal(key(sk(98), m), key(sk(148), m), '100 mm and 150 mm');
  // a G-profile stack whose lowest drawer is short is four drawers, not a skirting drawer
  const gp = C(600, 700, [['1', 'GPRDF', 598, 137, 1, 526], ['2', 'GPRDF', 598, 137, 1, 351], ['3', 'GPRDF', 598, 137, 1, 176], ['4', 'GPRDF', 598, 137, 1, 1]]);
  assert.equal(lookOf(gp, { code: 'GP-B4DR', name: 'G Profile Base 4 Drawer' }).label, '4 drawers, equal');
});

test("a blind corner, with its panel or without, is one look; a unit raised on a skirting has no open space under it", () => {
  const panel = C(900, 720, [['P', 'PL', 450, 710, 0, 0], ['F', 'FL', 70, 595, 450, 91], ['S', 'GPS', 448, 595, 451, 91]]);
  const bare = C(950, 720, [['F', 'FL', 90, 718, 560, 1], ['S', 'PS', 298, 718, 651, 1]]);
  assert.equal(key(panel, { name: 'Sink Base Blind Corner' }), key(bare, { name: 'Base Blind Corner Module 1 Shutter - Left' }));
  assert.equal(lookOf(bare, { name: 'Base Blind Corner' }).label, 'Blind corner, 1 shutter');
  assert.equal(lookOf(C(600, 720, [['S', 'PS', 598, 568, 1, 151]], { skirt: 150 })).label, '1 shutter', 'on a 150 mm skirting');
  assert.equal(lookOf(C(600, 720, [['D', 'DF', 598, 358, 1, 1]])).label, 'Open over 1 drawer', 'a wicker basket above');
  assert.equal(lookOf(C(600, 720, [])).label, 'Open, no front');
});

test("a look's homes count a home once, however many of its units the home has", () => {
  const mod = (id, code, brand) => ({ id, code, name: code, brand, live: true, carcass: true, kind: 'Base', type: 'Kitchen Base Modules' });
  const one = C(600, 720, [['S', 'PS', 598, 718, 1, 1]]), drawer = C(600, 720, [['D', 'DF', 598, 718, 1, 1]]);
  const r = buildBaseUnits({
    kitchen: { modules: [mod(1, 'B1S', 'HL'), mod(2, 'S1S', 'HL'), mod(3, 'B1S-DC', 'DC'), mod(4, 'B1DR', 'HL'), { ...mod(5, 'OFF', 'HL'), live: false }] },
    construction: { 1: one, 2: one, 3: one, 4: drawer, 5: one },
    year: { overview: { homes: { HL: 3, DC: 1, all: 4 } }, modules: [{ id: 1, homes: { HL: 2, DC: 0 }, pieces: 3 }, { id: 2, homes: { HL: 1, DC: 0 }, pieces: 1 }, { id: 3, homes: { HL: 0, DC: 1 }, pieces: 1 }] },
    coverage: { lists: ['boards', 'cabinets'], keys: { cabinets: ['1', '2', '3', '4'] }, projects: [['HL', [], [0, 1]], ['HL', [], [0]], ['HL', [], []], ['DC', [], [2]]] },
  });
  assert.equal(r.units.length, 4, 'live only');
  const g = r.looks.find((x) => x.label === '1 shutter');
  assert.deepEqual(g.homes, { HL: 2, DC: 1, all: 3 }, 'the first home has two of its units, counted once');
  assert.equal(g.share.HL, 2 / 3);
  assert.deepEqual(r.withBase, { HL: 2, DC: 1 });
  assert.equal(r.units.find((u) => u.id === 1).share, 2 / 3);
  assert.equal(r.looks.find((x) => x.label === '1 drawer').homes.all, 0);
});

test('the built file: every live base unit in one look, and each look between its busiest unit and the sum of its units', (t) => {
  const f = path.resolve(import.meta.dirname, '../.data/base-units.json'), k = path.resolve(import.meta.dirname, '../.data/modules-kitchen.json');
  if (!fs.existsSync(f) || !fs.existsSync(k)) return t.skip('not built: npm run baseunits');
  const r = JSON.parse(fs.readFileSync(f, 'utf8')), kitchen = JSON.parse(fs.readFileSync(k, 'utf8'));
  assert.equal(r.units.length, kitchen.modules.filter(isKitchenBase).length);
  assert.ok(r.units.every((u) => /kitchen/i.test(u.type ?? '')), 'kitchen units only: no bed, study or reception table');
  const seen = r.looks.flatMap((g) => g.units);
  assert.equal(seen.length, r.units.length); assert.equal(new Set(seen).size, r.units.length);
  const U = new Map(r.units.map((u) => [u.id, u]));
  for (const g of r.looks) {
    const hs = g.units.map((id) => U.get(id).homes.HL + U.get(id).homes.DC);
    assert.ok(g.homes.all >= Math.max(...hs) && g.homes.all <= hs.reduce((a, b) => a + b, 0), g.label);
  }
});
