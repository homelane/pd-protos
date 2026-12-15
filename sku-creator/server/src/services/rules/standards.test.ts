// The standards on record and their rules (PD, 19 Oct 2026): hinges by door size, shelf sag, the units of cost and
// their CSV, the margin window, fixings, sliding doors without hinges, and the 2440 x 1220 sheet.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  boardOptions, buildGeometry, classifyFront, fixingsOf, hingesNeeded, HL_SPEC, MARKET_RATES, priceCheck, priceWindow, rateCardFromCsv, rateCardToCsv, SHEET, shelfSag, maxShelfSpan, shelfUse, shelfSupports, shelfBays,
  RULEBOOK, STANDARD_RULES, STANDARDS, validateRateCard, type GeometryIR,
} from '@sku/core';

test('a door has the hinges its height and width need (Hettich by height, one more past 600 mm wide)', () => {
  assert.equal(hingesNeeded(720, 450), 2);
  assert.equal(hingesNeeded(900, 600), 2);
  assert.equal(hingesNeeded(1200, 500), 3);
  assert.equal(hingesNeeded(1600, 500), 3);
  assert.equal(hingesNeeded(2000, 500), 4);
  assert.equal(hingesNeeded(2100, 450), 5);
  assert.equal(hingesNeeded(2100, 650), 6, 'a wide door takes one more');
});

test('a sliding shutter has no hinge; a sliding-folding one does', () => {
  const f = (name: string) => classifyFront({ name, type: 'S', w: 'W/2', h: 'H', x: '0', z: '0' } as never);
  assert.equal(f('Inset Sliding Wardrobe Plain Shutter Left').hinge, null);
  assert.equal(f('Over Lay Sliding Wardrobe Plain Shutter Left').sliding, true);
  assert.equal(f('Sliding Folding Shutter Left').hinge, 'left');
  assert.equal(f('Plain Shutter Right').hinge, 'right');
});

test('shelf sag at L/200 under the load for its use, and the span a board carries', () => {
  // 18 mm plywood (5,000 MPa) in a kitchen: 1.5 kg/dm2 = 1,471 Pa; sag = 5qL^4/(32Et^3)
  const ok = shelfSag(800, 18, 5000, 'kitchen'), bad = shelfSag(1164, 18, 5000, 'kitchen');
  assert.ok(ok.sag <= ok.allowed, `800 mm: ${ok.sag} vs ${ok.allowed}`);
  assert.ok(bad.sag > bad.allowed, `1164 mm: ${bad.sag} vs ${bad.allowed}`);
  assert.equal(shelfSag(1000, 18, 5000).allowed, 5, 'L/200');
  assert.equal(shelfSag(800, 18, 5000, 'kitchen').creep, Math.round(shelfSag(800, 18, 5000, 'kitchen').sag * 15) / 10, 'creep is half again');
  const max = maxShelfSpan(18, 5000, 'kitchen');
  assert.ok(max > 840 && max < 880, `kitchen plywood span ${max}`);
  assert.ok(maxShelfSpan(18, 5000, 'heavy') < max && max < maxShelfSpan(18, 5000, 'wardrobe'), 'books need the shortest span, wardrobes the longest');
  assert.ok(maxShelfSpan(18, 2400, 'kitchen') < max, 'MDF spans less than plywood');
  assert.equal(shelfUse('Kitchen Base Units'), 'kitchen');
  assert.equal(shelfUse('Hinged Wardrobe'), 'wardrobe');
  assert.equal(shelfUse('Crockery Unit'), 'heavy');
});

test('a wide shelf unit stands support partitions at its door joints, else in equal bays', () => {
  // two doors meeting at 0 across an 864 mm interior: one support at the joint
  assert.deepEqual(shelfSupports(-432, 432, 859, 18, [0]), [0]);
  // within the span: none
  assert.deepEqual(shelfSupports(-400, 400, 859, 18, [0]), []);
  // no joints: equal bays, each within the span
  const xs = shelfSupports(-882, 882, 859, 18);
  assert.equal(xs.length, 2);
  for (const [a, b] of shelfBays(-882, 882, xs, 18)) assert.ok(b - a <= 859, `bay ${b - a}`);
  // four doors on 1,764: the joints that serve
  const js = shelfSupports(-882, 882, 859, 18, [-441, 0, 441]);
  for (const [a, b] of shelfBays(-882, 882, js, 18)) assert.ok(b - a <= 859, `bay ${b - a}`);
  assert.ok(js.every((x) => [-441, 0, 441].includes(x)), 'at door joints');
});

test('the market card passes the units-of-cost contract, with hanging, anti-tip and sliding fittings and toughened glass', () => {
  const issues = validateRateCard(MARKET_RATES);
  assert.deepEqual(issues.filter((i) => i.level === 'error'), []);
  assert.equal(MARKET_RATES.hardware.wall_hanger.unit, 'pair');
  assert.equal(MARKET_RATES.hardware.anti_tip.unit, 'set');
  assert.equal(MARKET_RATES.hardware.slide_set.unit, 'set');
  assert.match(MARKET_RATES.finishes.glass.label, /toughened/i);
});

test('a card with a rate in the wrong unit, or a bad range, is refused', () => {
  const bad = structuredClone(MARKET_RATES);
  bad.hardware.hinge = { ...bad.hardware.hinge, unit: 'pair' };
  bad.edge_band.thin = { ...bad.edge_band.thin, low: 30, typical: 15 };
  const errs = validateRateCard(bad).filter((i) => i.level === 'error').map((i) => i.path);
  assert.ok(errs.includes('hardware.hinge') && errs.includes('edge_band.thin'), errs.join(', '));
});

test('a rate card goes out as a CSV and comes back the same; a row replaces one rate, a wrong unit is refused', () => {
  const csv = rateCardToCsv(MARKET_RATES);
  const back = rateCardFromCsv(csv, MARKET_RATES, { id: 'round-trip', title: 'Round trip', compiled: '2026-10-19' });
  assert.deepEqual(back.issues.filter((i) => i.level === 'error'), []);
  assert.equal(back.card.hardware.hinge.typical, MARKET_RATES.hardware.hinge.typical);
  assert.equal(back.card.boards['bwr-plywood'][18].typical, MARKET_RATES.boards['bwr-plywood'][18].typical);
  const one = 'path,unit,low,typical,high,sources\nhardware.hinge,piece,90,120,150,procurement Nov 2026\nedge_band.thin,piece,1,2,3,x\n';
  const r = rateCardFromCsv(one, MARKET_RATES, { id: 'procurement-test', title: 'Procurement test', compiled: '2026-10-19', effective_from: '2026-11-01' });
  assert.equal(r.card.hardware.hinge.typical, 120);
  assert.equal(r.card.edge_band.thin.typical, MARKET_RATES.edge_band.thin.typical, 'the refused row keeps the base rate');
  assert.ok(r.issues.some((i) => i.path === 'edge_band.thin' && i.level === 'error' && /must be per m/.test(i.message)));
  assert.equal(r.card.effective_from, '2026-11-01');
  assert.equal(r.replaced, 1);
});

test('the margin window: the prices that earn the floor, target and ceiling at the deepest discount', () => {
  const p = MARKET_RATES.pricing.policy!, full = 10000, g = MARKET_RATES.gst_pct;
  const w = priceWindow(full, p, g);
  assert.ok(w.low < w.target && w.target < w.high);
  // 10,000 x 1.18 / (0.6 x 0.5) = 39,333; / (0.6 x 0.45) = 43,704; / (0.6 x 0.4) = 49,167
  assert.equal(w.low, 39330); assert.equal(w.target, 43700); assert.equal(w.high, 49170);
  assert.equal(priceCheck(36000, full, p, g).status, 'under');
  assert.equal(priceCheck(44000, full, p, g).status, 'in');
  assert.equal(priceCheck(52000, full, p, g).status, 'over');
});

test('a wall-hung unit hangs on brackets, a tall one is fixed against tipping, a loose piece needs neither', () => {
  const box = (h: number, notes: string[] = []): GeometryIR => ({ parts: [], bounds: { w: 600, h, d: 560 }, metrics: {}, notes });
  const unitCl = { panels: [{ group: 'back', name: 'Back panel', length: 600, width: 500, thickness: 8, qty: 1 }], hardware: [], glass: [], profiles: [] } as never;
  const pieceCl = { panels: [{ group: 'carcass', name: 'Filler', length: 700, width: 50, thickness: 18, qty: 1 }], hardware: [], glass: [], profiles: [] } as never;
  assert.deepEqual(fixingsOf(box(720), unitCl, null, { mount: 'wall' }), { wall_hanger: 1, anti_tip: 0 });
  assert.deepEqual(fixingsOf(box(2100), unitCl, null), { wall_hanger: 0, anti_tip: 1 });
  assert.deepEqual(fixingsOf(box(720), unitCl, null), { wall_hanger: 0, anti_tip: 0 });
  assert.deepEqual(fixingsOf(box(720), pieceCl, null, { mount: 'wall' }), { wall_hanger: 0, anti_tip: 0 });
});

test('the register: every rule names a tier, standards rules cite standards on record, the sheet is 2440 x 1220', () => {
  const ids = new Set(STANDARDS.map((s) => s.id));
  for (const r of STANDARD_RULES) {
    assert.ok(r.tier === 'must' || r.tier === 'good', `${r.id} has a tier`);
    for (const s of r.standards ?? []) assert.ok(ids.has(s), `${r.id} cites ${s}, which is on record`);
  }
  assert.ok(STANDARD_RULES.filter((r) => r.tier === 'must').length >= 5);
  assert.deepEqual([SHEET.length, SHEET.width], [2440, 1220]);
  assert.deepEqual([HL_SPEC.sheet.length, HL_SPEC.sheet.width], [2440, 1220]);
});

test('a sink or vanity carcass is BWP plywood only: HDHMR resists moisture but is a wet zone\'s front board', () => {
  const r = STANDARD_RULES.find((x) => x.id === 'std.wet-zone')!;
  const f = (c: string) => ({ spec: { name: 'Sink unit', module_class: 'Kitchen Base Modules' }, slots: [{ slot_key: 'carcass', label: 'Carcass', substrate_code: c, options: [] }] }) as never;
  assert.equal(r.check!(f('bwp-plywood')).length, 0);
  assert.equal(r.check!(f('hdhmr')).length, 1);
  assert.equal(r.check!(f('bwr-plywood')).length, 1);
});

test('board options: a wet zone BWP carcass; PU fronts on HDHMR or MDF; glass in a frame; fronts on the carcass board where they can be', () => {
  const wet = boardOptions({ moduleClass: 'Kitchen Base Modules', name: 'Sink unit', finish: 'laminate' });
  assert.deepEqual(wet.carcass.options, ['bwp-plywood']); assert.equal(wet.carcass.default, 'bwp-plywood'); assert.equal(wet.shutter.default, 'bwp-plywood');
  const dry = boardOptions({ moduleClass: 'Hinged Wardrobe', finish: 'pu' });
  assert.deepEqual(dry.shutter.options, ['hdhmr', 'mdf']); assert.equal(dry.shutter.default, 'hdhmr');
  assert.equal(boardOptions({ moduleClass: 'Hinged Wardrobe', finish: 'glass' }).shutter.default, null, 'framed: no board');
  assert.deepEqual(boardOptions({ moduleClass: 'Kitchen Base Modules', finish: 'prelam' }).shutter.options, [], 'pre-lam fronts are not for the kitchen');
  assert.equal(boardOptions({ moduleClass: 'Hinged Wardrobe', finish: 'laminate' }).shutter.default, 'bwr-plywood');
});

test('wardrobes and storage plan their shelves for years of load; kitchen units to the limit (PD, 19 Oct 2026)', () => {
  const spec = (module_class: string, name: string) => ({ source: 'nucleus', id: 1, code: 'X2S', name, module_class, construction: `${name}, 1 fixed shelf`, front_combo: 'X', skirt_mm: null,
    fronts: [{ name: 'Plain Shutter Left', type: 'PS', w: '(W/2)-2', h: 'H-2', x: '1', y: '-D', z: '1' }, { name: 'Plain Shutter Right', type: 'PS', w: '(W/2)-2', h: 'H-2', x: '(W/2)+1', y: '-D', z: '1' }],
    flags: { wall: false, tall: false, base: true, gola: false, suspended: false, alu_frame: false, legs: false, corner: false, countertop: false, no_hinge_holes: false } });
  const p = (key: string, v: number) => ({ key, label: key, type: 'number' as const, scope: 'sku' as const, unit: 'mm', min_value: v, max_value: v, step: 1, default_value: v });
  const supports = (cls: string, name: string, W: number) => buildGeometry({ generator_key: 'nucleus.module@1', parameters: [p('width_mm', W), p('height_mm', 720), p('depth_mm', 560)], geometry: { module: spec(cls, name) } })!
    .parts.filter((x) => x.cut?.name === 'Support partition').length;
  // a 764 mm shelf of 18 mm plywood: inside L/200 everywhere, past it with creep in a wardrobe (859 mm)
  assert.equal(supports('Kitchen Base Modules', 'Base Cabinet 2 Shutter', 800), 0, 'a kitchen unit to the limit');
  assert.equal(supports('Hinged Wardrobe', 'Hinged Wardrobe 2 Shutter', 1000), 1, 'a wardrobe allows for creep: one partition');
});

test('one code per family: a library SKU carries its family\'s code, a second one in the family is refused', () => {
  const r = STANDARD_RULES.find((x) => x.id === 'policy.family-code')!;
  const f = (code: string, spec: object, params: object = {}) => ({ code, params, spec: { code: 'B3DR', module_class: 'Kitchen Base Modules', construction: 'Base Cabinet 3 Drawer', ...spec } }) as never;
  assert.equal(r.check!(f('B3DR', {})).length, 0);
  assert.equal(r.check!(f('B3DR-600', {})).length, 1, 'a width in the code');
  assert.equal(r.check!(f('B3DR-OT', { own_top: true })).length, 0, 'its own top is its own family');
  assert.equal(r.check!(f('LF-S-1S-T', { code: 'LF&S-1S', module_class: 'Loft', construction: 'Loft Frame and Shutter' }, { bay_mm: 560 })).length, 0, 'a frame loft on tall units');
});

test('the sizes a unit is made at: its standard size inside its range, its steps reaching the top; a standard size off the steps is fine', () => {
  const r = RULEBOOK.find((x) => x.id === 'lib.steps')!;
  const p = (min: number, max: number, step: number, d: number) => ({ key: 'height_mm', label: 'Height', type: 'number', scope: 'sku', min_value: min, max_value: max, step, default_value: d });
  const f = (q: object) => ({ paramDefs: [q] }) as never;
  assert.equal(r.check!(f(p(550, 750, 25, 720))).length, 0, '720 is the standard height, the steps run 550, 575 ... 750');
  assert.equal(r.check!(f(p(550, 750, 25, 800))).length, 1, 'outside its range');
  assert.equal(r.check!(f(p(550, 750, 30, 720))).length, 1, 'steps of 30 from 550 never reach 750');
});
