// Guardrails for the module library generator. Run: npm test -w server
// Fixtures are copied from real Nucleus rows (All_Cabinets + Shutter_combinations).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGeometry, classifyFront, costSku, cutList, cutListContext, drilling, evalFormula, MARKET_RATES, type ModuleSpec } from '@sku/core';
import { modulesById, parseCsv, type NucleusModuleRow } from './read.js';

const flags = { wall: false, tall: false, base: true, gola: false, suspended: false, alu_frame: false, legs: true, corner: false, countertop: false, no_hinge_holes: false };
const B2S: ModuleSpec = {
  source: 'nucleus', id: 10005, code: 'B2S', name: 'Base Cabinet 2 Shutter', module_class: 'Kitchen Base Modules',
  construction: 'Base Cabinet with Horizontal Ripper Top', front_combo: 'KIT-2S', flags, skirt_mm: null,
  fronts: [
    { name: 'Plain Shutter Left', type: 'PS', w: '(W/2)-2', h: 'H-2', x: '1', y: '-D', z: '1' },
    { name: 'Plain Shutter Right', type: 'PS', w: '(W/2)-2', h: 'H-2', x: '(W/2)+1', y: '-D', z: '1' },
  ],
};
const BLC2S: ModuleSpec = {
  ...B2S, id: 10050, code: 'BLC2S', name: 'Base Cabinet L Corner Module 2 Shutter', construction: 'Base Cabinet L Corner', front_combo: 'KIT-2S L Corner',
  flags: { ...flags, corner: true },
  fronts: [
    { name: 'Plain Shutter L Corner Right', type: 'PSLC', w: 'W-D-2', h: 'H-2', x: 'D+1', y: 'D', z: '1' },
    { name: 'Plain Shutter Left', type: 'PS', w: 'W-D-20-2', h: 'H-2', x: 'D', y: 'W-1', z: '1' },
  ],
};
const build = (spec: ModuleSpec, size: Record<string, number>) =>
  buildGeometry({ generator_key: 'nucleus.module@1', parameters: [], geometry: { module: spec } }, size)!;

test('formulas: arithmetic over named sizes, never code', () => {
  assert.equal(evalFormula('(W/2)-2', { W: 800 }), 398);
  assert.equal(evalFormula('H-F-(S+3)', { H: 2100, F: 100, S: 0 }), 1997);
  assert.equal(evalFormula('W-(2*T)-2', { W: 600, T: 18 }), 562);
  assert.equal(evalFormula('100+8+2+598+2', {}), 710);
  assert.ok(Number.isNaN(evalFormula('Shoji Jaali Shiism-1800', { W: 1 })));
  assert.ok(Number.isNaN(evalFormula('W*(', { W: 1 })));
  assert.ok(Number.isNaN(evalFormula('process.exit()', {})));
});

test('fronts are classified from their names and type codes', () => {
  const k = (name: string, type: string) => classifyFront({ name, type, w: '', h: '', x: '', y: '', z: '' });
  assert.deepEqual([k('Plain Shutter Left', 'PS').kind, k('Plain Shutter Left', 'PS').hinge], ['shutter', 'left']);
  assert.equal(k('2nd Drawer Facia', 'DF').kind, 'drawer');
  assert.equal(k('Infill Glass', 'INF-G').kind, 'infill');
  assert.equal(k('Lift Up Wooden Frame', 'WFLU').kind, 'flap');
  assert.equal(k('Filler 1', 'FL').kind, 'filler');
  assert.equal(k('Push to Open Drawer facia', 'PODF').push, true);
  assert.equal(k('Aluminium Profile Shutter Right', 'APS').alu, true);
});

test('a 2-shutter base unit: fronts from the formulas, hinged outward, cut list and drilling', () => {
  const ir = build(B2S, { width_mm: 800, height_mm: 720, depth_mm: 560 });
  const doors = ir.parts.filter((p) => p.cut?.group === 'front');
  assert.equal(doors.length, 2);
  assert.deepEqual(doors.map((p) => p.cut!.hinge), ['left', 'right']);
  assert.deepEqual(doors.map((p) => Math.round(p.size[0])), [398, 398]);
  assert.equal(ir.metrics.shutters, 2);
  const cl = cutList(ir, { materialFor: () => null, finishFor: () => null, hardware: [] });
  assert.ok(cl.panels.some((p) => p.name === 'Side panel' && p.qty === 2));
  const d = drilling(ir);
  assert.equal(d.hinges, 4);
  assert.deepEqual(d.issues, []);
});

test('an L corner builds both arms and puts the second door on the return', () => {
  const ir = build(BLC2S, { width_mm: 950, height_mm: 720, depth_mm: 560 });
  const doors = ir.parts.filter((p) => p.cut?.group === 'front');
  assert.equal(doors.length, 2);
  // one door faces forward (thin in z), the other faces the return (thin in x)
  assert.ok(doors.some((p) => p.size[2] === 18) && doors.some((p) => p.size[0] === 18));
  assert.ok(ir.parts.some((p) => p.cut?.name === 'Bottom (return)'));
});

test('CSV reader: quoted fields, doubled quotes, commas and new lines inside quotes', () => {
  const rows = parseCsv('a,b,c\n1,"x, y","he said ""hi"""\n2,"line\nbreak",3\n');
  assert.deepEqual(rows, [{ a: '1', b: 'x, y', c: 'he said "hi"' }, { a: '2', b: 'line\nbreak', c: '3' }]);
});

test('costing: every part priced at a sourced rate, and the price follows the stated formula', () => {
  const ir = build(B2S, { width_mm: 800, height_mm: 720, depth_mm: 560 });
  const vocab = { materials: [{ code: 'bwr-plywood', name: 'BWR Plywood' }], shades: [{ code: 'c', name: 'Frosty White', finish_code: 'prelam' }, { code: 's', name: 'Suede', finish_code: 'laminate' }], finishes: [{ code: 'prelam', name: 'Prelam' }, { code: 'laminate', name: 'Laminate' }] };
  const cl = cutList(ir, cutListContext(vocab, [{ slot_key: 'carcass', substrate_code: 'bwr-plywood', default_shade_code: 'c' }, { slot_key: 'shutter', default_shade_code: 's' }]));
  const c = costSku(ir, cl, drilling(ir), MARKET_RATES);
  assert.deepEqual(c.gaps, []);
  for (const g of ['Board', 'Finish', 'Edge band', 'Hardware', 'Fabrication']) assert.ok(c.lines.some((l) => l.group === g), g);
  assert.equal(c.lines.find((l) => l.rate_key === 'hardware.hinge')?.qty, 4);
  // every rate used has at least one source
  for (const l of c.lines) {
    const [grp, a, b] = l.rate_key.split('.');
    const r = grp === 'boards' ? MARKET_RATES.boards[a][Number(b)] : grp === 'liner' ? MARKET_RATES.liner : (MARKET_RATES as any)[grp][a];
    assert.ok(r?.sources.length, l.rate_key);
  }
  // the price rule (PD, 21 Oct 2026): what it costs made, delivered and fitted, times the woodwork's markup
  // the market benchmark is shown beside it, not held to (the rule prices well over IKEA's list)
  assert.ok(Math.abs(c.mrp - Math.round((c.full * c.multiplier) / 10) * 10) <= 10);
  assert.ok(Number.isFinite(c.multiplier));
  assert.ok(c.check?.detail, 'compared with the market');
});

const glassSpec = (code: string, name: string, fronts: ModuleSpec['fronts']): ModuleSpec =>
  ({ ...B2S, code, name, construction: 'Wall Cabinet Shutter', module_class: 'Kitchen Wall Modules', flags: { ...flags, base: false, wall: true, legs: false }, fronts });

test('aluminium profile doors: a frame you can see through, the infill glass in its groove, profile cut to full length', () => {
  const spec = glassSpec('W2S', 'Wall Cabinet 2 Shutter', [
    { name: 'Aluminium Profile Shutter Left', type: 'APS', w: '(W/2)-3', h: 'H-3', x: '1.5', y: '-D', z: '1.5' },
    { name: 'Aluminium Profile Shutter Right', type: 'APS', w: '(W/2)-3', h: 'H-3', x: '(W/2)+1.5', y: '-D', z: '1.5' },
    { name: 'Infill Glass left', type: 'INF-G', w: 'W-7', h: 'H-7', x: '0', y: '0', z: '0' },
    { name: 'Infill Glass Right', type: 'INF-G', w: 'W-7', h: 'H-7', x: '0', y: '0', z: '0' },
  ]);
  const ir = build(spec, { width_mm: 800, height_mm: 720, depth_mm: 330 });
  const panes = ir.parts.filter((p) => p.finish === 'glass');
  assert.equal(panes.length, 2);
  // the pane is the infill size read against its door (397 - 7), and no solid part covers its face
  assert.deepEqual(panes.map((p) => Math.round(p.size[0])), [390, 390]);
  const doorFace = ir.parts.filter((p) => p.cut?.group === 'profile' && p.size[0] > 100 && p.size[1] > 100);
  assert.deepEqual(doorFace, [], 'no solid slab in front of the glass');
  const cl = cutList(ir, { materialFor: () => null, finishFor: () => null, hardware: [] });
  assert.equal(cl.glass.reduce((a, g) => a + g.qty, 0), 2);
  // four mitred pieces per door: 2 x (397 + 717) mm
  const metres = cl.profiles.reduce((a, p) => a + p.metres, 0);
  assert.ok(Math.abs(metres - 2 * 2 * (0.397 + 0.717)) < 0.02, String(metres));
  const d = drilling(ir);
  assert.equal(d.hinges, 4);
  assert.deepEqual(d.doors.map((x) => Math.round(x.x1 - x.x0)), [397, 397], 'hinge marks cover the whole leaf');
});

test('dual lift-ups listing alternatives draw the one the module names; lacquered glass is opaque', () => {
  const at = (n: string, t: string, top: boolean) => ({ name: n, type: t, w: 'W-2', h: '(H/2)-2', x: '1', y: '-D', z: top ? '(H/2)+1' : '1' });
  const fronts = [
    at('Dual Liftup Alu Shutter Bottom', 'DLAS', false), at('Dual Liftup Alu Shutter Top', 'DLAS', true),
    at('Dual Liftup Glass Shutter Bottom', 'DLGS', false), at('Dual Liftup Glass Shutter Top', 'DLGS', true),
    at('1st Dual Lift Up Lacquered Glass Shutter', 'DLLGS', true), at('2nd Dual Lift Up Lacquered Glass Shutter', 'DLLGS', false),
    at('Dual Liftup Plain Shutter Bottom', 'DLPS', false), at('Dual Liftup Plain Shutter Top', 'DLPS', true),
  ];
  const glass = build(glassSpec('WDLG', 'Wall Cabinet 2 Glass Shutter Dual Lift Up', fronts), { width_mm: 600, height_mm: 720, depth_mm: 330 });
  assert.equal(glass.metrics.flaps, 2);
  assert.equal(glass.parts.filter((p) => p.finish === 'glass').length, 2);
  assert.ok((glass.notes ?? []).some((n) => /other fronts at the same place/.test(n)));
  const plain = build(glassSpec('WDL', 'Wall Cabinet Dual Lift Up', fronts), { width_mm: 600, height_mm: 720, depth_mm: 330 });
  assert.equal(plain.parts.filter((p) => p.finish === 'glass').length, 0);
  const lac = build(glassSpec('LG', 'Wall Lacquered Glass Dual Lift Up', fronts), { width_mm: 600, height_mm: 720, depth_mm: 330 });
  const lacPanes = lac.parts.filter((p) => p.cut?.group === 'glass');
  assert.equal(lacPanes.length, 2);
  assert.ok(lacPanes.every((p) => p.finish === 'gloss' && p.slot === 'shutter'), 'painted glass takes the shutter colour, not see-through');
});

test('a module listed once per front layout is one module with every layout, none dropped (28 Oct 2026)', () => {
  const row = (front_combo: string): NucleusModuleRow => ({ id: 10026, code: 'W1S', name: 'Wall Cabinet 1 Shutter', module_class: 'Kitchen Wall Modules', shutter_class: '1 Shutter',
    front_combo, construction: 'Wall Cabinet', flags, min_w: 300, max_w: 600, min_h: 300, max_h: 900, min_d: 300, max_d: 350, steps: { w: 1, h: 1, d: 1 },
    allow_accessories: false, skirt_mm: null, brands: [], applicable: '', enabled: true, modified: null });
  const out = modulesById([row('KIT-1S'), row('KIT-1S-ALU'), row('KIT-1S-Wooden'), { ...row('KIT-2S'), id: 10027, code: 'W2S' }, row('KIT-1S-ALU')]);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0].front_combos, ['KIT-1S', 'KIT-1S-ALU', 'KIT-1S-Wooden']);
  assert.equal(out[0].front_combo, 'KIT-1S', 'its first layout stays its default');
  assert.deepEqual(out[1].front_combos, ['KIT-2S']);
});
