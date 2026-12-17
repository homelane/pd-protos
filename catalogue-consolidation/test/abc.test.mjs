// The working catalogue (src/abc.mjs): its pre-work holds the 1 Dec review (the 6 boards, A for both brands; one prelam range,
// A for HomeLane and B for DesignCafe; the inside colours never picked), every row is in one category once, rows run in order of the projects that used
// them, and a change needs a known row, a brand, a tier and a name, and can be taken back to the pre-work.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { applyChoice, boardGroup, PRELAM_15, PRELAM_INSIDE, SIX, CATS } from '../src/abc.mjs';

const F = path.resolve(import.meta.dirname, '../.data/abc.json');
const ready = fs.existsSync(F);

test('the pre-work holds the 1 Dec review', { skip: !ready }, () => {
  const d = JSON.parse(fs.readFileSync(F, 'utf8')), cat = (id) => d.cats.find((c) => c.id === id);
  assert.deepEqual(d.cats.map((c) => c.id), CATS.map(([id]) => id));
  const six = cat('boards').rows.filter((r) => r.k.startsWith('boards|six:'));
  assert.equal(six.length, SIX.length); for (const r of six) { assert.deepEqual(r.p, ['A', 'A'], r.n); assert.ok(r.of?.length, `${r.n} folds in today's codes`); }
  assert.ok(cat('boards').rows.filter((r) => !r.k.startsWith('boards|six:')).every((r) => r.p[0] == null && r.p[1] == null), 'every other board is left open');
  const col = cat('prelam-colours').rows, picked = col.filter((r) => r.p[0] === 'A' && r.p[1] === 'B').map((r) => r.n).sort();
  assert.deepEqual(picked, [...PRELAM_15].sort(), 'one range of 15 for both brands: A for HomeLane, B for DesignCafe');
  for (const r of col.filter((x) => PRELAM_INSIDE.includes(x.n))) assert.deepEqual(r.p, [null, null], `${r.n} is an inside colour`);
  const keys = d.cats.flatMap((c) => c.rows.map((r) => r.k)); assert.equal(new Set(keys).size, keys.length, 'each row once');
  for (const c of d.cats) for (let i = 1; i < c.rows.length; i++) assert.ok(c.rows[i - 1].h[0] + c.rows[i - 1].h[1] >= c.rows[i].h[0] + c.rows[i].h[1], `${c.id}: in order of projects`);
  for (const c of d.cats) for (const r of c.rows) for (const t of r.p) assert.ok(t === 'A' || t === 'B' || t === null, `${r.k}: A, B or none`);
});

test('boards fold into the 6 by grade and job', () => {
  const g = (name, type, finish, thickness) => boardGroup({ name, thickness }, { type: { name: type }, finish, thickness }, type).g;
  assert.equal(g('Hydroguard Plus HDF, Raw, 16 mm', 'HGP-HDF', 'Raw', 16), 'hdhmr16');
  assert.equal(g('HYDMR 12mm, Raw, 12 mm', 'HYDMR 12mm', '', 12), 'hdhmr16', "DesignCafe's 12 mm shutters fold into HDHMR 16");
  assert.equal(g('Q Upgrade Waterproof  Ply, Raw, 16 mm', 'Q BWR Ply 16mm', '', 16), 'bwr16', 'Q Upgrade Waterproof Ply is BWR');
  assert.equal(g('Q Upgrade Waterproof + Ply, Raw, 16 mm', 'Q BWP Ply 16mm', '', 16), 'bwp16');
  assert.equal(g('Gold Commercial Ply, Raw, 12 mm', 'Commercial Ply 12mm', '', 12), 'bwr16', 'the 12 mm backing ply folds into BWR 16');
  assert.equal(g('Aqua Shield-MDF-R, Raw, 16 mm', 'AQS-MDF-R', 'Raw', 16), 'mdfr16');
  assert.equal(g('Commercial Ply 6mm, Raw, 6 mm', 'Commercial Ply 6mm', '', 6), 'back6dry');
  assert.equal(g('BWP Ply 8mm, Raw, 6 mm', 'BWP Ply 6mm', '', 6), 'back6wet');
  assert.equal(g('Commercial Ply, Raw, 23.5 mm', 'Commercial Ply', 'Raw', 23.5), 'other', 'the top board is left open');
  assert.equal(g('HDHMR-OSL, Raw, 18 mm, OSL', 'HDHMR-OSL', 'OSL', 18), 'other', 'front cores go with the fronts');
  assert.equal(g('Aria MDF, Vanilla White, 18 mm, BSL', 'Prelam MDF 18mm', 'BSL', 18), 'prelam');
});

test('a change needs a known row, a brand, a tier and a name, and can be taken back', () => {
  const keys = new Set(['boards|six:mdfr16']);
  assert.throws(() => applyChoice({}, { key: 'nope', brand: 'HL', tier: 'A', as: 'Asha' }, keys), /no such row/);
  assert.throws(() => applyChoice({}, { key: 'boards|six:mdfr16', brand: 'XX', tier: 'A', as: 'Asha' }, keys), /brand/);
  assert.throws(() => applyChoice({}, { key: 'boards|six:mdfr16', brand: 'HL', tier: 'C', as: 'Asha' }, keys), /tier/);
  assert.throws(() => applyChoice({}, { key: 'boards|six:mdfr16', brand: 'HL', tier: 'A', as: '' }, keys), /name/);
  let c = applyChoice({}, { key: 'boards|six:mdfr16', brand: 'DC', tier: null, as: 'Asha' }, keys);
  assert.equal(c.rows['boards|six:mdfr16'].DC.t, null); assert.equal(c.rows['boards|six:mdfr16'].DC.by, 'Asha');
  c = applyChoice(c, { key: 'boards|six:mdfr16', brand: 'HL', tier: 'B', as: 'Ravi' }, keys);
  assert.equal(c.rows['boards|six:mdfr16'].HL.t, 'B'); assert.equal(c.log.length, 2);
  c = applyChoice(c, { key: 'boards|six:mdfr16', brand: 'DC', reset: true, as: 'Asha' }, keys);
  assert.equal(c.rows['boards|six:mdfr16'].DC, undefined, 'back to the pre-work'); assert.equal(c.rows['boards|six:mdfr16'].HL.t, 'B');
  c = applyChoice(c, { key: 'boards|six:mdfr16', brand: 'HL', reset: true, as: 'Ravi' }, keys);
  assert.equal(c.rows['boards|six:mdfr16'], undefined); assert.equal(c.log.at(-1).to, 'pre-work');
});
