// The tools (src/tools.mjs, src/prices.mjs): a structure's width steps, its prices the same as Nucleus's bill in the module
// lists, a finish priced over the reference one; the comparator's distance, higher and lower A, and the swaps.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { gridOf, buyingOf, lineCost, ROW } from '../src/prices.mjs';
import { featuresOf, distance, higherA, placeOf, compare, swaps, structureList, structureDetail } from '../src/tools.mjs';

test('a structure\'s width steps: every listed width and every 50 mm across its range', () => {
  const g = gridOf([{ size: { w: [600, 900], widths: [600, 650, 675, 900] } }, { size: { w: [300, 600], widths: [] } }]);
  assert.deepEqual(g, [300, 350, 400, 450, 500, 550, 600, 650, 675, 700, 750, 800, 850, 900]);
  assert.ok(gridOf([{ size: { w: [300, 2400], widths: [] } }]).length <= 23, 'a long range goes in 100 mm steps');
});

test('a bill line\'s cost: an item\'s own SAP price, else its type\'s ratio of the base rate; a front by its three parts', () => {
  const unit = buyingOf({ ratios: { 'Core Material': 0.4, 'Family & Variant': 0.5, Hardware: 0.3, all: 0.35 }, items: [{ nid: 4510446, buy: 60, base: 150 }, { nid: 2512345, buy: 20, base: 90 }] });
  const d = { core: new Map([[10446, 150], [10500, 100]]), series: new Map([[10003, 128], [10050, 40]]) };
  assert.deepEqual(lineCost({ key: 'core.10446', qty: 2, rate: 150 }, d, unit), { cost: 120, own: 120 }, 'own price, not the base rate');
  assert.deepEqual(lineCost({ key: 'core.10500', qty: 2, rate: 100 }, d, unit), { cost: 80, own: 0 }, 'the boards\' ratio');
  assert.deepEqual(lineCost({ key: 'hw.12345', qty: 3, rate: 90 }, d, unit), { cost: 60, own: 60 });
  assert.equal(lineCost({ key: 'eb.77', qty: 10, rate: 20 }, d, unit).cost, 70, 'edge bands at every line\'s ratio');
  const fr = lineCost({ key: 'front.10446+10003+10050', qty: 2, rate: 318 }, d, unit);
  assert.equal(fr.cost, 2 * (60 + 64 + 20), 'core at its own price, face and balancer at the laminates\' ratio'); assert.equal(fr.own, 120);
  assert.equal(ROW.length, 3 + 7 + 7 + 3);
});

const C = (m) => new Map(Object.entries(m).map(([k, c]) => [k, { c }]));
const lam = [
  { key: 'a', name: 'Frosty White', sub: 'Decorative laminate · Plain solids', hex: '#f5f5f0', q: 900, units: 900, projects: 90 },
  { key: 'b', name: 'Natural Teak', sub: 'Decorative laminate · Woodgrains', hex: '#a07850', q: 800, units: 800, projects: 80 },
  { key: 'c', name: 'Snow White', sub: 'Decorative laminate · Plain solids', hex: '#f6f6f1', q: 100, units: 100, projects: 10 },
  { key: 'd', name: 'Rustic Oak', sub: 'Decorative laminate · Woodgrains', hex: '#a37a52', q: 60, units: 60, projects: 6 },
  { key: 'e', name: 'Lime', sub: 'Decorative laminate · Plain solids', hex: '#a3c84a', q: 20, units: 20, projects: 2 },
];

test('the comparator: photo colour, then pattern; a woodgrain never sits next to a plain colour of the same shade', () => {
  const F = featuresOf('laminates', lam), [a, b, c, d] = F;
  assert.ok(distance('laminates', c, a).d < 1, 'two whites look the same');
  assert.ok(distance('laminates', d, b).d < 3, 'two teaks look alike');
  const plainTan = featuresOf('laminates', [{ key: 'x', name: 'Tan', sub: 'Plain solids', hex: '#a07850' }])[0];
  assert.ok(distance('laminates', plainTan, b).d >= 25, 'the same colour in another pattern is far');
  const r = compare('laminates', lam, C({ a: 'A', b: 'A', c: 'A', d: 'A', e: 'B' }), 'c', { n: 2 });
  assert.equal(r.near[0].key, 'a'); assert.equal(r.near[0].higher, true, 'a higher-A lookalike can take its place');
  // PD, 1 Dec 2026: Frosty White prelam named no pattern, so Lucent Acacia (a woodgrain 7.5 apart in colour) was its lookalike
  const [fw, acacia, wool] = featuresOf('prelam', [{ key: 'fw', name: 'Prelam Aqua Shield MDF-R, Frosty White, 18 mm, BSL, 8X4', hex: '#fcfcf6' }, { key: 'la', name: 'Prelam Aqua Shield-MDF-Clr-BSL, Lucent Acacia, 18 mm, BSL, 8X4', hex: '#f9f0df' }, { key: 'wo', name: 'Prelam Aqua Shield-MDF-Clr-BSL, Wool, 18 mm, BSL, 8X4', hex: '#fafbf5' }]);
  assert.equal(fw.pattern, 'solid colour', 'a name that only names a colour is a solid colour');
  assert.ok(distance('prelam', fw, acacia).d > 15, 'a woodgrain is never a plain white\'s lookalike');
  assert.ok(distance('prelam', fw, wool).d < 3, 'two plain whites look alike');
  const unread = featuresOf('laminates', [{ key: 'u', name: 'Mocha Nordic 1234', hex: '#f9f0df' }])[0];
  assert.ok(distance('laminates', unread, acacia).d >= 12, 'a woodgrain and a finish that names no pattern are kept apart');
});

test('higher and lower A, and the swaps from what sits low to its closest in higher A', () => {
  const cats = C({ a: 'A', b: 'A', c: 'A', d: 'A', e: 'B' }), F = featuresOf('laminates', lam), hi = higherA(F, cats);
  assert.deepEqual([...hi], ['a', 'b'], 'the first half of A by units');
  assert.equal(placeOf(F[2], cats, hi), 'lower A'); assert.equal(placeOf(F[4], cats, hi), 'B');
  const s = swaps('laminates', lam, cats, { from: 'lower A', max: 8 });
  assert.deepEqual(s.pairs.map((p) => [p.from.key, p.to.key]), [['c', 'a'], ['d', 'b']]);
  assert.equal(s.moved, 160); assert.equal(s.into, 2);
  assert.equal(swaps('laminates', lam, cats, { from: 'B', max: 8 }).pairs.length, 0, 'lime has no lookalike in higher A');
});

test('the comparator for modules: the same structure and facade first; another kind of cabinet far', () => {
  const rows = [
    { key: 's1|[]|2 x PS|0', lead: 1, parts: { structure: 's1', inner: '[]', facade: '2 x PS|0' }, sub: 'Base box; no inner set; 2 x Plain Shutter', q: 50, projects: 9 },
    { key: 's1|[]|2 x GS|0', lead: 2, parts: { structure: 's1', inner: '[]', facade: '2 x GS|0' }, sub: 'Base box; no inner set; 2 x Glass Shutter', q: 10, projects: 2 },
    { key: 's1|[]|2 x DF|2', lead: 3, parts: { structure: 's1', inner: '[]', facade: '2 x DF|2' }, sub: 'Base box; no inner set; 2 x Drawer Fascia · 2 drawer boxes', q: 8, projects: 2 },
    { key: 's9|[]|2 x PS|0', lead: 4, parts: { structure: 's9', inner: '[]', facade: '2 x PS|0' }, sub: 'Wall box; no inner set; 2 x Plain Shutter', q: 30, projects: 5 },
  ];
  const mods = new Map([[1, { kind: 'Base', group: 'Base', frontSet: ['2 x PS'], drawers: 0, size: { w: [600, 900] } }], [2, { kind: 'Base', group: 'Base', frontSet: ['2 x GS'], drawers: 0, size: { w: [600, 900] } }], [3, { kind: 'Base', group: 'Base', frontSet: ['2 x DF'], drawers: 2, size: { w: [600, 900] } }], [4, { kind: 'Wall', group: 'Wall', frontSet: ['2 x PS'], drawers: 0, size: { w: [600, 900] } }]]);
  const r = compare('combinations', rows, C({}), 's1|[]|2 x GS|0', { modules: mods });
  assert.deepEqual(r.near.map((x) => x.key), ['s1|[]|2 x PS|0', 's1|[]|2 x DF|2', 's9|[]|2 x PS|0']);
  assert.ok(r.near[1].d >= 16, 'two drawers are not two shutters');
});

const PF = path.resolve(import.meta.dirname, '../.data/prices.json'), KF = path.resolve(import.meta.dirname, '../.data/modules-kitchen.json');
test('the built prices: a module\'s bill at every width is Nucleus\'s bill in the module lists, layer by layer', { skip: !fs.existsSync(PF) || !fs.existsSync(KF) }, () => {
  const P = JSON.parse(fs.readFileSync(PF, 'utf8')), K = JSON.parse(fs.readFileSync(KF, 'utf8'));
  const byId = new Map(K.modules.map((m) => [m.id, m])), sum = (row) => P.layers.reduce((a, _, i) => a + row[3 + i], 0);
  let checked = 0;
  for (const s of P.structures) for (const m of s.modules) {
    const k = byId.get(m.id); if (!m.priced || !k?.byWidth?.length) continue;
    // the module lists price at the module's own height and depth; the tool at the structure's, the same where they agree
    if (m.ladder[0][1] !== k.ref.H || m.ladder[0][2] !== k.ref.D) continue;
    for (const [w, p] of k.byWidth) { const row = m.ladder.find((r) => r[0] === w); if (row && p != null) { assert.ok(Math.abs(sum(row) - p) <= P.layers.length, `${m.code} at ${w}: ${sum(row)} against ${p}`); checked++; } }
  }
  assert.ok(checked > 1000, `checked ${checked} widths`);
  for (const s of P.structures) for (const m of s.modules) {
    assert.ok(m.ladder.length >= 1 && m.small && m.large, `${m.code}: a ladder and both corners`);
    assert.ok(m.finishes != null && P.finishLists[m.finishes].length > 0, `${m.code}: its finishes`);
    if (m.priced) assert.ok(sum(m.small) <= sum(m.large), `${m.code}: the smallest size costs no more than the largest`);
  }
  // every bill has a buying cost by layer, under its list price where it has one (the materials, not the base rate)
  const ci = P.layers.map((k) => P.row.indexOf(`${k} cost`)), cost = (row) => ci.reduce((a, i) => a + row[i], 0);
  assert.ok(ci.every((i) => i > 0), 'a cost column for every layer');
  let costed = 0;
  for (const s of P.structures) for (const m of s.modules) for (const row of [...m.ladder, m.small, m.large]) {
    assert.ok(cost(row) > 0, `${m.code} at ${row[0]}: a cost`); costed++;
    if (m.priced) assert.ok(cost(row) < sum(row), `${m.code} at ${row[0]}: cost ${cost(row)} under list ${sum(row)}`);
    assert.ok(row[P.row.indexOf('known inner')] + row[P.row.indexOf('known front')] <= cost(row) + 2, `${m.code}: own-price cost within the cost`);
  }
  assert.ok(costed > 20000);
  assert.ok(P.refFace.cost > 0 && P.refFace.cost < P.refFace.rate, 'the reference finish costs less than its base rate');
});

const UF = path.resolve(import.meta.dirname, '../.data/consumption.json');
test('the structure list and one structure in full, with utilisation and the finishes its modules allow', { skip: !fs.existsSync(PF) || !fs.existsSync(UF) }, async () => {
  const { categoriseAll, USE_LINES } = await import('../src/consumption.mjs');
  const P = JSON.parse(fs.readFileSync(PF, 'utf8')), U = JSON.parse(fs.readFileSync(UF, 'utf8')), cats = categoriseAll(U, USE_LINES);
  const L = structureList(P, U, cats);
  assert.equal(L.length, P.structures.length);
  assert.ok(L.every((x) => x.cost && x.cost[0] > 0 && x.cost[0] <= x.cost[1]), 'every structure has a cost range, DesignCafe\'s too');
  const top = [...L].sort((a, b) => b.units - a.units)[0];
  assert.ok(top.units > 0 && top.c, 'the most used structure carries its utilisation and category');
  const d = structureDetail(P, top.sig, U, cats);
  for (const m of d.modules) for (const id of d.finishLists[m.finishes]) assert.ok(d.finishes[id], `finish ${id} described`);
  assert.ok(d.use.combos.length > 0 && d.use.structure.units === top.units);
  assert.equal(structureDetail(P, 'no-such', U, cats), null);
});
