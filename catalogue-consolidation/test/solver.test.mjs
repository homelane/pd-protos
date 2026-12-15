// The scenario solver (src/solver.mjs) and store (src/simapi.mjs): goals solved for the fewest items, per brand; thresholds,
// volume and pins kept; caps that can break a goal say so; the tail never holds a home back; lookalikes, cabinets that fit
// and one board per group stand in; depth keeps what a brand uses thinly out of A without holding its homes back; a stock
// gate keeps a stocking type out and still holds homes back; thresholds can be held to a stocking type; the stocking view
// counts SAP stock code by code; only a scenario's author changes it. Each brand gets its own A, B and C; the parts nobody
// sees are one shared catalogue; the Brand Key's principles (one make per function, what DesignCafe protects) move items
// and say so; a pin can hold for one brand.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { solve, solveBrands, checkRules, defaultRules } from '../src/solver.mjs';

// a small base: 4 laminates (l2 looks like l1 at closeness 4), 2 boards in one group, 2 cabinets of one family (c2 fits
// where c1 was built); 4 HomeLane homes and 2 DesignCafe homes
const el = (list, key, hl, dc, units, extra = {}) => ({ list, key, name: key, homes: { HL: hl, DC: dc }, units: { HL: units, DC: 0 }, value: units, ...extra });
const BASE = {
  homes: { HL: 4, DC: 2 },
  lists: [{ id: 'laminates', label: 'Laminates', unit: 'sq ft' }, { id: 'boards', label: 'Boards', unit: 'sq ft' }, { id: 'cabinets', label: 'Cabinets', unit: 'pieces' }],
  elements: [el('laminates', 'l1', 3, 1, 100), el('laminates', 'l2', 1, 0, 10), el('laminates', 'l3', 0, 2, 50), el('laminates', 'l4', 1, 0, 1),
    el('boards', 'b1', 4, 2, 500, { grade: 'HDHMR', job: 'core', thickness: 16 }), el('boards', 'b2', 1, 0, 20, { grade: 'HDHMR', job: 'core', thickness: 18 }),
    el('cabinets', 'c1', 2, 0, 3, { brand: 'HL', module: 1 }), el('cabinets', 'c2', 1, 2, 4, { brand: 'DC', module: 2 })],
  // needs: one per material (0..5), cabinets: c1 at a size c2 fits (6), c2 (7)
  needs: [[0], [1], [2], [3], [4], [5], [6, [7], 600, 560, 700, 2, 0], [7, [], 600, 560, 700, 1, 2]],
  looks: { 0: [[1, 4]], 1: [[0, 4]] },
  homeNeeds: [['HL', [0, 4, 6]], ['HL', [0, 1, 4, 5]], ['HL', [0, 3, 4, 6]], ['HL', [4, 7]], ['DC', [2, 4, 7]], ['DC', [0, 2, 4, 7]]],
};
const R = (rules) => [{ id: 'k', kind: 'check', lists: ['laminates', 'boards', 'cabinets'] }, ...rules];
const tiers = (r) => Object.fromEntries(r.placements.map((p) => [BASE.elements[p.e].key, p.t]));

test('a goal is solved for the fewest items; each brand on its own', () => {
  // every HL and DC home in full: without stand-ins, every item a home used
  const all = solve(BASE, R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'both' }]));
  assert.deepEqual(tiers(all), { l1: 'A', l2: 'A', l3: 'A', l4: 'A', b1: 'A', b2: 'A', c1: 'A', c2: 'A' });
  assert.equal(all.goals[0].met, true);
  // DesignCafe's two homes only: l1, l3, b1, c2
  const dc = solve(BASE, R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'DC' }]));
  assert.deepEqual(['l1', 'l3', 'b1', 'c2'].map((k) => tiers(dc)[k]), ['A', 'A', 'A', 'A']);
  assert.equal(tiers(dc).l4, 'C'); assert.equal(dc.served.A.DC, 2);
});

test('lookalikes, cabinets that fit and one board per group stand in', () => {
  const r = solve(BASE, R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'both' }, { id: 's1', kind: 'substitution', list: 'laminates', closeness: 5 }, { id: 's2', kind: 'substitution', list: 'cabinets', crossBrand: true }, { id: 'st', kind: 'structure', list: 'boards', by: 'grade-job' }]));
  const t = tiers(r);
  assert.equal(t.l2, 'C', 'l1 stands in for l2'); assert.equal(t.b2, 'C', 'b1 stands in for b2 (same grade and job)'); assert.equal(t.c1, 'C', 'c2 fits where c1 was built');
  assert.ok(r.placements[1].why.some((w) => /stood in for by l1/.test(w)));
  // not across brands: c1 (HomeLane) is not replaced by c2 (DesignCafe)
  const nb = solve(BASE, R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'both' }, { id: 's2', kind: 'substitution', list: 'cabinets', crossBrand: false }]));
  assert.equal(tiers(nb).c1, 'A');
});

test('thresholds, volume and pins put items in; the tail never holds a home back; caps say what they break', () => {
  const th = solve(BASE, R([{ id: 't', kind: 'threshold', tier: 'A', list: 'laminates', homes: 3, mode: 'any' }]));
  assert.equal(tiers(th).l1, 'A'); assert.equal(tiers(th).l3, 'C');
  const vol = solve(BASE, R([{ id: 'v', kind: 'volume', tier: 'A', list: 'laminates', pct: 80 }]));
  assert.deepEqual(['l1', 'l3', 'l2'].map((k) => tiers(vol)[k]), ['A', 'A', 'C'], '100 + 50 of 161 units reach 80%');
  const pin = solve(BASE, R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'both' }]), { 'laminates|l4': { tier: 'retire', reason: 'test' } });
  assert.equal(tiers(pin).l4, 'X'); assert.equal(pin.goals[0].met, false, 'a retired item a home needs breaks a 100% goal');
  // l4 (1 home, 1 unit) in the tail: the home that used it is served without it
  const tail = solve(BASE, R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'both' }, { id: 'tl', kind: 'tail', list: 'laminates', unitsPct: 1, homesPct: 20 }]));
  assert.equal(tiers(tail).l4, 'T'); assert.equal(tail.goals[0].met, true);
  const cap = solve(BASE, R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'both' }, { id: 'c', kind: 'cap', tier: 'A', list: 'laminates', max: 2 }]));
  assert.equal(cap.lists[0].A, 2); assert.equal(cap.goals[0].met, false);
  assert.ok(cap.placements.some((p) => p.why.some((w) => /past A's cap of 2/.test(w))));
});

test('rules are checked: kinds, brands, lists and numbers', () => {
  assert.throws(() => checkRules([{ kind: 'nope' }], ['laminates']), /kind one of/);
  assert.throws(() => checkRules([{ kind: 'goal', tier: 'A', pct: 150 }], ['laminates']), /at most 100/);
  assert.throws(() => checkRules([{ kind: 'goal', tier: 'A', pct: 50, brand: 'XX' }], ['laminates']), /brand/);
  assert.throws(() => checkRules([{ kind: 'cap', tier: 'A', list: 'x', max: 1 }], ['laminates']), /list x unknown/);
  assert.throws(() => checkRules([{ id: 'a', kind: 'goal', tier: 'A', pct: 1 }, { id: 'a', kind: 'goal', tier: 'A', pct: 1 }], ['laminates']), /twice/);
  assert.ok(checkRules(defaultRules(), ['boards', 'prelam', 'laminates', 'fronts', 'edgebands', 'hardware', 'handles', 'glass', 'cabinets', 'parts']).length > 5);
});

// the same base with stocking: l1 and l3 bought just in time on one shared code, l2 held to a minimum stock level, l4
// unknown; both boards on one MSL code
const STOCKED = (() => {
  const b = structuredClone(BASE), st = { l1: ['JIT', [0]], l2: ['MSL', [1]], l3: ['JIT', [0]], l4: [null, []], b1: ['MSL', [2]], b2: ['MSL', [2]] };
  for (const e of b.elements) if (st[e.key]) { const [t, c] = st[e.key]; e.stock = { t, src: t ? 'sap' : null, value: c.reduce((a, i) => a + [1000, 500, 200][i], 0) }; if (c.length) e.sap = c; }
  b.codes = [['RM1', 'JIT', 10, 1000, 0, 5], ['RM2', 'MSL', 5, 500, 0, 1], ['RM3', 'MSL', 2, 200, 0, 0]]; b.stock = { made: 'test', codes: 3, value: 1700 };
  return b;
})();
const tiersOf = (b, r) => Object.fromEntries(r.placements.map((p) => [b.elements[p.e].key, p.t]));

test('depth: what a brand uses thinly stays out of A and never holds its homes back in A; it may be in B', () => {
  // HomeLane's laminate units: l1 100, l3 50, l2 10, l4 1 of 161; its last 10% starts at 90.6%: l2 and l4
  const r = solve(BASE, R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'both' }, { id: 'g2', kind: 'goal', tier: 'AB', pct: 100, brand: 'both' }, { id: 'd', kind: 'depth', list: 'laminates', brand: 'HL', unitsPct: 10 }]));
  const t = tiers(r);
  assert.equal(t.l2, 'B'); assert.equal(t.l4, 'B'); assert.equal(t.l1, 'A');
  assert.equal(r.goals[0].met, true, 'the homes that used l2 and l4 are served in A without them');
  assert.equal(r.served.A.HL, 4); assert.equal(r.served.A.judge.HL, 2, 'two of them had a thin item nothing in A stands in for');
  assert.equal(r.lists[0].held.depth, 2);
  assert.ok(r.placements[1].why.some((w) => /HomeLane uses it thinly \(in its last 10% of units\)/.test(w)));
  // both brands, each by its own use: under 5 sq ft a home, l1 is thin for DesignCafe only (HomeLane needs it in A), l3 for
  // DesignCafe, the only brand that uses it, so out of A
  const both = solve(BASE, R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'both' }, { id: 'd', kind: 'depth', list: 'laminates', brand: 'both', perHome: 5 }]));
  assert.equal(tiers(both).l1, 'A'); assert.notEqual(tiers(both).l3, 'A'); assert.equal(both.goals[0].met, true);
});

test('a stock gate keeps a stocking type out of A and still holds homes back; a threshold can be held to a stocking type', () => {
  const g = solve(STOCKED, R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'both' }, { id: 'gt', kind: 'gate', tier: 'A', list: 'laminates', stock: 'JIT', homes: 3 }]));
  assert.notEqual(tiersOf(STOCKED, g).l3, 'A', 'l3 is JIT in 2 homes, under 3'); assert.equal(tiersOf(STOCKED, g).l1, 'A', 'l1 is JIT in 4 homes');
  assert.equal(g.goals[0].met, false, 'the DesignCafe homes that used l3 are held back');
  assert.ok(g.placements[2].why.some((w) => /gate \(gt\): JIT, in 2 homes, under 3/.test(w)));
  const th = solve(STOCKED, R([{ id: 't', kind: 'threshold', tier: 'A', list: 'laminates', homes: 1, stock: 'MSL' }]));
  assert.deepEqual(['l1', 'l2', 'l3'].map((k) => tiersOf(STOCKED, th)[k]), ['C', 'A', 'C'], 'only the MSL item meets it');
  assert.throws(() => checkRules([{ kind: 'gate', stock: 'XYZ' }], ['laminates']), /stock/);
});

test('stocking: A items on JIT, and MSL stock held outside A counted code by code', () => {
  const r = solve(STOCKED, R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'both' }, { id: 's1', kind: 'substitution', list: 'laminates', closeness: 5 }, { id: 'st', kind: 'structure', list: 'boards', by: 'grade-job' }]));
  const t = tiersOf(STOCKED, r), s = r.stocking;
  assert.equal(t.l2, 'C'); assert.equal(t.b2, 'C'); assert.equal(t.b1, 'A');
  assert.equal(s.toMSL.n, 2, 'l1 and l3: in A, bought just in time');
  assert.equal(s.release.valueC, 500, 'l2\'s code; b2\'s code is b1\'s too, and b1 is in A');
  assert.equal(s.release.valueB, 0);
  assert.deepEqual(s.release.items.map((x) => [x.key, x.held]), [['l2', 500], ['b2', 0]]);
  assert.equal(s.unknownA.n, 1, 'l4 has no stocking type'); assert.equal(s.by.A.JIT, 2);
  assert.equal(solve(BASE, R([])).stocking, null, 'no SAP stock pulled: no stocking view');
});

const SB = path.resolve(import.meta.dirname, '../.data/sim-base.json');
test('scenarios: anyone makes one, only its author changes it, every scenario is readable and comparable', { skip: !fs.existsSync(SB) }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atom-sim-')); process.env.CC_STATE = dir;
  const { simGet, simPost } = await import(`../src/simapi.mjs?t=${Date.now()}`);
  const [s1, a] = simPost('/api/sim/scenarios', { as: 'Tester One', from: 'default', name: 'One' }); assert.equal(s1, 200);
  const [, b] = simPost('/api/sim/scenarios', { as: 'Tester Two', from: a.scenario.id }); assert.equal(b.scenario.from, a.scenario.id);
  assert.equal(simPost(`/api/sim/scenarios/${a.scenario.id}`, { as: 'Tester Two', name: 'x' })[0], 403);
  assert.equal(simPost(`/api/sim/scenarios/${a.scenario.id}`, { as: 'Tester One', name: 'One, renamed' })[0], 200);
  const [, list] = simGet('/api/sim/scenarios', new URLSearchParams()); assert.equal(list.scenarios.length, 2);
  const [cs, cmp] = simGet('/api/sim/compare', new URLSearchParams({ ids: `${a.scenario.id},${b.scenario.id}` })); assert.equal(cs, 200); assert.deepEqual(cmp.movedCount, { HL: 0, DC: 0 }, 'a copy places every item the same');
  assert.throws(() => simPost('/api/sim/scenarios', { as: '' }), /your name/);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------- each brand on its own, the shared core, the Brand Key's principles (PD, 1 Dec 2026)
const brandTiers = (r, b) => Object.fromEntries(r.placements.map((p) => [BASE.elements[p.e].key, p[b]]));
test('each brand gets its own A, B and C; what a brand never used is not in its catalogue', () => {
  const r = solveBrands(BASE, R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'HL' }, { id: 'g2', kind: 'goal', tier: 'A', pct: 100, brand: 'DC' }]));
  assert.deepEqual(brandTiers(r, 'HL'), { l1: 'A', l2: 'A', l3: null, l4: 'A', b1: 'A', b2: 'A', c1: 'A', c2: 'A' });
  assert.deepEqual(brandTiers(r, 'DC'), { l1: 'A', l2: null, l3: 'A', l4: null, b1: 'A', b2: null, c1: null, c2: 'A' });
  assert.equal(r.brands.HL.served.A.n, 4); assert.equal(r.brands.DC.served.A.n, 2); assert.equal(r.brands.DC.totals.A, 4);
  assert.ok(r.brands.HL.goals.every((g) => g.met && g.brand === 'HL') && r.brands.DC.goals.every((g) => g.brand === 'DC'));
  assert.equal(r.shared.on, false, 'no one-spec rule, no shared core');
});
test('one spec: the parts nobody sees are one catalogue for both brands', () => {
  const r = solveBrands(BASE, R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'HL' }, { id: 'g2', kind: 'goal', tier: 'A', pct: 50, brand: 'DC' }, { id: 'e1', kind: 'ethos', principle: 'one-spec' }]));
  const sh = Object.fromEntries(r.placements.filter((p) => p.shared).map((p) => [BASE.elements[p.e].key, p.shared]));
  assert.deepEqual(sh, { b1: 'A', b2: 'A' }, 'boards are invisible: the best tier either brand gives');
  assert.deepEqual(r.shared.lists.map((l) => [l.id, l.A]), [['boards', 2]]);
  assert.equal(r.placements[5].DC, 'A', 'the shared core is in both catalogues: DesignCafe holds b2, which only HomeLane used');
  assert.match(r.placements[5].why.DC.join(' '), /one spec for both brands/); assert.equal(r.brands.DC.lists.find((l) => l.id === 'boards').A, 2);
});
test("the Brand Key's principles: one make per function for HomeLane, what DesignCafe protects", () => {
  const h = (key, hl, dc, extra) => ({ list: 'hardware', key, name: key, sub: 'Hinges', homes: { HL: hl, DC: dc }, units: { HL: hl, DC: dc }, value: 1, ...extra });
  const B2 = { homes: { HL: 4, DC: 2 }, lists: [{ id: 'hardware', label: 'Hardware' }, { id: 'laminates', label: 'Laminates' }],
    elements: [h('h1', 3, 0, { make: { HL: 'Hettich' } }), h('h2', 1, 1, { make: { HL: 'Tyrox', DC: 'Tyrox' } }),
      { list: 'laminates', key: 's1', name: 's1', sub: 'Decorative', homes: { HL: 0, DC: 1 }, units: { HL: 0, DC: 5 }, value: 1, range: { DC: 'Signature Solids' } },
      { list: 'laminates', key: 'p1', name: 'p1', sub: 'Decorative', homes: { HL: 0, DC: 1 }, units: { HL: 0, DC: 5 }, value: 1 }],
    needs: [[0], [1], [2], [3]], looks: {}, homeNeeds: [['HL', [0]], ['HL', [0]], ['HL', [0]], ['HL', [1]], ['DC', [1, 2]], ['DC', [3]]] };
  const rules = [{ id: 'k', kind: 'check', lists: [] }, { id: 't', kind: 'threshold', tier: 'A', list: 'hardware', homes: 1 }];
  const off = solveBrands(B2, rules), on = solveBrands(B2, [...rules, { id: 'e1', kind: 'ethos', principle: 'one-make' }, { id: 'e2', kind: 'ethos', principle: 'signature' }]);
  const t = (r, b, i) => r.placements[i][b];
  assert.deepEqual([t(off, 'HL', 0), t(off, 'HL', 1)], ['A', 'A']);
  assert.deepEqual([t(on, 'HL', 0), t(on, 'HL', 1)], ['A', 'B'], "Hettich is HomeLane's main make for hinges: Tyrox moves to B");
  assert.match(on.placements[1].why.HL.join(' '), /one make per function/);
  assert.equal(t(on, 'DC', 1), 'A', "one make is HomeLane's principle: DesignCafe keeps its hinge");
  assert.equal(t(off, 'DC', 2), 'C'); assert.equal(t(on, 'DC', 2), 'B', 'a Signature look never falls below B');
  assert.match(on.placements[2].why.DC.join(' '), /Signature/); assert.equal(t(on, 'DC', 3), 'C', 'not Signature: no change');
});
test('a pin can hold for one brand', () => {
  const rules = R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'HL' }, { id: 'g2', kind: 'goal', tier: 'A', pct: 100, brand: 'DC' }]);
  const r = solveBrands(BASE, rules, { 'DC:laminates|l1': { tier: 'C', reason: 'test' } });
  assert.equal(r.placements[0].DC, 'C'); assert.equal(r.placements[0].HL, 'A');
  assert.match(r.placements[0].why.DC.join(' '), /pinned to C/);
});
test('room kits: what a brand\'s common rooms are built from goes in its A', () => {
  const B = { ...BASE, kitNeeds: { HL: { 'laminates|l4': ['Kitchen: Straight or parallel, base run under 3 m'] }, DC: {} } };
  const rules = R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 50, brand: 'HL' }]);
  assert.notEqual(solveBrands(B, rules).placements[3].HL, 'A', 'without the rule, l4 (one home) is not needed for half the homes');
  const r = solveBrands(B, [...rules, { id: 'k1', kind: 'kits' }]);
  assert.equal(r.placements[3].HL, 'A'); assert.match(r.placements[3].why.HL.join(' '), /room kits \(k1\).*Kitchen: Straight/);
  assert.equal(r.placements[3].DC, null, 'a HomeLane kit does not put anything in DesignCafe\'s catalogue');
});

// order size (PD, 1 Dec 2026): what homes chose mostly in larger orders stays out of A; DesignCafe's own stocking
test('order size: what homes chose mostly in larger orders stays out of A, still holds homes back, and says why', () => {
  const b = structuredClone(BASE), ob = { l1: { HL: [1, 1, 0, 0, 1], DC: [0, 1, 0, 0, 0] }, l2: { HL: [0, 0, 0, 0, 1], DC: [0, 0, 0, 0, 0] } };
  for (const e of b.elements) if (ob[e.key]) e.ob = ob[e.key];
  const rules = [{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'both' }, { id: 'z', kind: 'size', list: 'laminates', from: 12, pct: 60 }];
  const r = solve(b, R(rules)), t = tiersOf(b, r);
  assert.notEqual(t.l2, 'A', 'l2: its one home ordered ₹16L'); assert.equal(t.l1, 'A', 'l1: one of four homes at ₹12L or more');
  assert.equal(r.goals[0].met, false, 'the home that used l2 is held back from A');
  assert.ok(r.placements[1].why.some((w) => /order size \(z\): 100% of the homes that chose it ordered ₹12L or more/.test(w)));
  assert.equal(tiersOf(b, solve(b, R([{ ...rules[0] }, { ...rules[1], homes: 2 }]))).l2, 'A', 'an item in fewer homes than the rule asks is left alone');
  assert.throws(() => checkRules([{ kind: 'size', from: 10 }], ['laminates']), /from one of 4, 8, 12, 16/);
  assert.ok(defaultRules().some((x) => x.kind === 'size' && x.on === false), 'in the platform rules, switched off');
});

test('DesignCafe stocks by its own tagging: each brand moves to MSL by its own A, and its MSL outside its A is counted', () => {
  const b = structuredClone(STOCKED);
  for (const e of b.elements) if (e.key === 'l1' || e.key === 'l3') e.stockDC = { t: 'MSL', keys: 1, health: 'No Movement (held stock)' };
  const goals = (dc) => R([{ id: 'g1', kind: 'goal', tier: 'A', pct: 100, brand: 'HL' }, { id: 'g2', kind: 'goal', tier: 'A', pct: dc, brand: 'DC' }]);
  const r = solveBrands(b, goals(100)), s = r.stocking, l1 = s.toMSL.items.find((x) => x.key === 'l1');
  assert.deepEqual(l1?.for, ['HL'], 'l1 is JIT in HomeLane\'s SAP and in its A; DesignCafe holds it MSL');
  assert.ok(!s.toMSL.items.some((x) => x.key === 'l3'), 'l3 is DesignCafe\'s only, and it holds it MSL');
  assert.equal(s.toMSL.dc, 0); assert.equal(s.release.dc.n, 0);
  const r0 = solveBrands(b, goals(0)), d = r0.stocking.release.dc;
  assert.ok(d.items.some((x) => x.key === 'l3'), 'outside DesignCafe\'s A, held MSL by DesignCafe'); assert.ok(d.noMovement >= 1);
  const plain = solveBrands(STOCKED, goals(100)).stocking;
  assert.ok(plain.toMSL.items.find((x) => x.key === 'l3')?.for.includes('DC'), 'without its tagging, l3 is JIT and moves to MSL for DesignCafe');
});
