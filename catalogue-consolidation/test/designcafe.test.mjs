// DesignCafe's own costs, stocking and conversion (src/designcafe.mjs; PD, 1 Dec 2026: "plug all four in the most relevant
// place"): its quote keys matched to its own codes (hardware by code and name, boards by kind and thickness, laminates and
// edge bands by shade code), a match only where quantities a home agree, never a front at a ratio; HomeLane untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { boardOf, lamCode, edgeOf, nameScore, periodOf, skuRow, applyDesignCafe } from '../src/designcafe.mjs';

test('a board, a laminate and an edge band read from their names', () => {
  assert.deepEqual(boardOf('Q Commercial Ply 16mm_Raw_16_BSL_22291 SF_22291 SF_4SEB-DC'), { kind: 'commercial', t: 16 });
  assert.deepEqual(boardOf('16.0 MM SUPER SD HMR 2.44 X 1.22'), { kind: 'HDHMR', t: 16 });
  assert.deepEqual(boardOf('Prelam Hydrgaurd 16mm_Vanilla White_18_BSL'), { kind: 'prelam HDHMR', t: 18 }, 'its own thickness field, pressed');
  assert.deepEqual(boardOf('16mm BWR 8*4'), { kind: 'BWR', t: 16 });
  assert.equal(boardOf('Solid Wood-50X75_Natural Wood_75_BSL'), null);
  assert.deepEqual(lamCode('22291 SF'), { n: '22291', l: ['SF'] }); assert.equal(lamCode('SM7095').n, '7095'); assert.equal(lamCode('108Smr').n, '108');
  assert.deepEqual(edgeOf('0.8*22_75701_Frosty White.'), { t: 0.8, w: 22, codes: ['75701'] });
  const r = edgeOf('Rehau 445P , Linen5 22*0.8'); assert.equal(r.t, 0.8); assert.ok(r.codes.includes('445P'));
  assert.ok(nameScore('3 PART MINIFIX', '3 PART MINIFIX') >= 2); assert.equal(nameScore('MACHT - SOFTCLOSE 0 CRANK HINGE-90(105)', 'KAFF CRH603 3 burner built-in HOB'), 0);
  assert.equal(periodOf(['Apr26', 'May26', 'Oct26']), 'April to October 2026');
});

test('a SKU Insights row: cost a Nucleus unit from a sheet\'s cost over its square feet', () => {
  const x = skuRow({ m: { Apr26: [64000, 50, 10, 1280, 40], May26: [32000, 25, 5, 1280, 40], Apr25: [1, 1, 1, 1, 1] } }, ['Apr26', 'May26']);
  assert.equal(x.fac, 32); assert.equal(x.perU, 40); assert.equal(x.qty, 75);
});

const F = path.resolve(import.meta.dirname, '../.data/designcafe.json'), K = path.resolve(import.meta.dirname, '../.data/modules-use/r2p-keys.json');
test('DesignCafe on its own prices: sources, fronts, conversion; HomeLane untouched', { skip: !fs.existsSync(F) || !fs.existsSync(K) }, () => {
  const D = JSON.parse(fs.readFileSync(F, 'utf8')), keys = Object.entries(D.keys);
  for (const [mk, x] of keys) {
    assert.ok([undefined, null, 'd', 'e'].includes(x.src), `${mk}: a known source`);
    if (x.src === 'd') { assert.ok(x.codes.length && x.unit > 0, `${mk}: its own price names its codes`); assert.equal(x.cost, Math.round(x.unit * x.q)); }
    if (mk.startsWith('x:')) assert.notEqual(x.src, 'e', `${mk}: a front is never at a class ratio (SKU Insights carries them as prelam boards)`);
    if (!x.src) assert.equal(x.cost, x.was, `${mk}: no match, as before`);
  }
  assert.ok(D.total.d / D.total.cost > 0.5, 'most of DesignCafe\'s material cost is on its own prices');
  const c = D.conversion; assert.ok(c.allOfModular > 0 && c.allOfModular < 0.5, 'conversion a plausible share of modular value');
  for (const k of ['factory', 'installation', 'logistics']) assert.ok(c[k] > 0, `${k} has a lump sum`);
  const R0 = JSON.parse(fs.readFileSync(K, 'utf8')), hl = JSON.stringify(R0.keys.filter((k) => k.br === 'HL')), R1 = applyDesignCafe(structuredClone(R0), D);
  assert.equal(JSON.stringify(R1.keys.filter((k) => k.br === 'HL')), hl, 'HomeLane\'s keys untouched');
  assert.equal(R1.totals.DC.cost, R1.keys.filter((k) => k.br === 'DC').reduce((a, k) => a + k.cost, 0), 'DesignCafe\'s total adds up');
  assert.doesNotMatch(JSON.stringify(D), /@|\+91|customer_name/i, 'no contact or customer name');
});
