// Guardrails for the construction rulebook. Run: npm test -w server
// The rules must work out what the documents settle, flag what breaks them, leave a person's own
// statement alone, and never let an inferred convention block anything.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyDerived, evaluateRules, factsFor, OVERRIDE, RULEBOOK, type ModuleSpec, type Parameter, type VersionBody } from '@sku/core';

const num = (key: string, v: number, lo: number, hi: number): Parameter => ({ key, label: key, type: 'number', scope: 'sku', unit: 'mm', min_value: lo, max_value: hi, step: 1, default_value: v });
// Base Blind Corner Module 1 Shutter - Left, as the module library defines it (formula-sized door)
const blindLeft: ModuleSpec = {
  source: 'nucleus', id: 10027, code: 'BBC1S-Left', name: 'Base Blind Corner Module 1 Shutter - Left', module_class: 'Kitchen Base Modules',
  construction: 'Base Blind Corner', front_combo: 'BBC1S', skirt_mm: 100,
  flags: { wall: false, tall: false, base: true, gola: false, suspended: false, alu_frame: false, legs: true, corner: false, countertop: true, no_hinge_holes: false },
  fronts: [
    { name: 'Filler 1', type: 'FL', w: '90', h: 'H-2', x: 'W-(W-D-92)-92', y: '-D', z: '1' },
    { name: 'Filler 2', type: 'FL', w: '70', h: 'H-2', x: 'W-(W-D-92)-92+T', y: '-D-T', z: '1' },
    { name: 'Plain Shutter Left', type: 'PS', w: 'W-D-92', h: 'H-2', x: 'W-(W-D-92)-1', y: '-D', z: '1' },
  ],
} as ModuleSpec;
const body = (W: number, extra: Partial<VersionBody> = {}): VersionBody => ({
  generator_key: 'nucleus.module@1', mount: 'floor', placement: {}, geometry: { module: blindLeft } as never, pricing: {}, pricing_model: 'fixed',
  parameters: [num('width_mm', W, 950, 1250), num('height_mm', 720, 550, 750), num('depth_mm', 560, 330, 560), num('board_mm', 18, 12, 25)],
  slots: [{ slot_key: 'shutter', label: 'Shutters', default_shade_code: null, options: [] }, { slot_key: 'carcass', label: 'Carcass', substrate_code: null, default_shade_code: null, options: [] }],
  hardware: [], interfaces: [], evidence: [], ...extra,
});
const sku = { code: 'T', kind: 'parametric' as const, category_code: 'modular-kitchen' };
const run = (b: VersionBody, ctx = {}) => evaluateRules(factsFor(sku, b, ctx), RULEBOOK);
const finding = (o: ReturnType<typeof run>, id: string) => o.results.find((r) => r.rule.id === id)?.findings ?? [];

test('a kitchen base module is covered, in its line', () => {
  const o = run(body(1050));
  assert.equal(o.family, 'kitchen-base');
  assert.equal(o.line, 'handle');
});

test('a blind-corner door that is not 450 mm breaks the 2026 construction document', () => {
  const [f] = finding(run(body(1050)), 'kb.blind-door-450');
  assert.equal(f.level, 'error');
  assert.match(f.message, /398 mm/);
  assert.equal(finding(run(body(1102)), 'kb.blind-door-450').length, 0, 'W-D-92 = 450 at 1102');
});

test('the rules write their values in, citing the rule; blind corners stand on 6 legs', () => {
  const b = applyDerived(body(1102), run(body(1102)));
  const legs = b.evidence.find((e) => e.field_path === 'spec.legs');
  assert.equal(legs?.value, 6);
  assert.equal(legs?.method, 'derived');
  assert.match(legs?.locator ?? '', /rule kb\.legs/);
  assert.equal(b.slots.find((s) => s.slot_key === 'carcass')?.substrate_code, 'bwr-plywood');
});

test("a person's own statement and an override stay as they set them; the override is shown to the checker", () => {
  const stated = body(1102, { evidence: [
    { field_path: 'spec.legs', value: 8, method: 'manual', confirmed_by: 'PD', confirmed_at: '2026-10-09', locator: `${OVERRIDE} kb.legs`, quote: 'heavy stone top' },
  ] });
  const o = run(stated);
  const after = applyDerived(stated, o);
  assert.equal(after.evidence.find((e) => e.field_path === 'spec.legs')?.value, 8);
  assert.match(finding(o, 'kb.legs')[0]?.message ?? '', /heavy stone top/);
});

test('a good-to-have advises but never blocks', () => {
  const o = run(body(1102, { parameters: [num('width_mm', 1102, 950, 1250), num('height_mm', 700, 700, 700), num('depth_mm', 560, 330, 560)] }),
    { lineHeight: { mm: 720, count: 6 } });
  const [f] = finding(o, 'kb.line-height');
  assert.equal(f.level, 'warning');
  assert.match(f.message, /20 mm packer/);
});

// ---- model checks: the rules read against the 3D model itself
const lib = (name: string, module_class: string, construction: string, fronts: ModuleSpec['fronts'], flags: Partial<ModuleSpec['flags']> = {}): ModuleSpec => ({
  source: 'nucleus', id: 1, code: name, name, module_class, construction, front_combo: name, skirt_mm: null, fronts,
  flags: { wall: false, tall: false, base: true, gola: false, suspended: false, alu_frame: false, legs: false, corner: false, countertop: false, no_hinge_holes: false, ...flags },
});
const unit = (spec: ModuleSpec, W: number, H: number, D: number, more: Parameter[] = []): VersionBody => ({
  generator_key: 'nucleus.module@1', mount: 'floor', placement: {}, geometry: { module: spec } as never, pricing: {}, pricing_model: 'fixed',
  parameters: [num('width_mm', W, W, W), num('height_mm', H, H, H), num('depth_mm', D, D, D), ...more], slots: [], hardware: [], interfaces: [], evidence: [],
});
const wardrobe = lib('HW-2S', 'Hinged Wardrobe', 'Hinged Wardrobe 2 shutter', [
  { name: 'Hinged Wardrobe Plain Shutter Left', type: 'HWPS', w: '(W/2)-2', h: 'H-F-(S+3)', x: '1', y: '-D', z: 'F+S+2' },
  { name: 'Hinged Wardrobe Plain Shutter Right', type: 'HWPS', w: '(W/2)-2', h: 'H-F-(S+3)', x: '(W/2)+1', y: '-D', z: 'F+S+2' },
]);
const sideTable = lib('HLJ-ST1DR', 'HL Junior', 'Alice-Side Table With Drawer', [{ name: 'Drawer Facia', type: 'DF', w: 'W-2', h: '275-2', x: '1', y: '-D', z: '10+1' }]);
const study = lib('STPDR', 'Other Base Modules', 'Other Module Study Table Pencile Drawer', [
  { name: 'Drawer Facia Left', type: 'PODF', w: '((W-(2*18))/2)-2', h: '100-2', x: '18+1', y: '-D+18', z: 'H-18-100+1' },
  { name: 'Inbuilt Countertop-18mm', type: 'INCT-18mm', w: 'W', h: 'D', x: '0', y: '0', z: 'H-T' },
]);
const vanitySink = lib('VSSB2S', 'Vanity Suspended Modules', 'Vanity Suspended Sink With Bottom-Version 1', [
  { name: 'Plain Shutter Left', type: 'PS', w: '(W/2)-2', h: 'H-2', x: '1', y: '-D', z: '1' },
], { suspended: true });
const mc = (o: ReturnType<typeof run>) => o.results.filter((r) => r.rule.id.startsWith('mc.')).flatMap((r) => r.findings.map((x) => `${r.rule.id}: ${x.message}`));

test('a wardrobe door takes its handle 1042 mm from the floor, and the check says so when it does not', () => {
  const b = unit(wardrobe, 1000, 2100, 560, [num('base_mm', 100, 100, 100)]);
  const f = factsFor(sku, b, {})!;
  const handles = f.ir!.parts.filter((p) => /handle/i.test(p.cut?.name ?? ''));
  assert.equal(handles.length, 2);
  for (const h of handles) assert.equal(h.at[1], 1042);
  assert.deepEqual(mc(evaluateRules(f, RULEBOOK)), []);
  for (const h of handles) h.at = [h.at[0], 1879, h.at[2]];   // where the kitchen rule put it
  assert.match(mc(evaluateRules(f, RULEBOOK)).join('\n'), /mc\.handle: .*1879 mm from the floor.*1042/);
});

test('a side table has a top and a shelf between its open niche and the drawer; take them away and the checks fail', () => {
  const f = factsFor(sku, unit(sideTable, 500, 500, 330), {})!;
  const names = f.ir!.parts.map((p) => p.cut?.name);
  assert.ok(names.includes('Top') && names.includes('Fixed shelf (over the drawer)'));
  assert.deepEqual(mc(evaluateRules(f, RULEBOOK)), []);
  for (const p of f.ir!.parts) { if (p.cut?.name === 'Top') p.cut.name = 'Back ripper'; if (/Fixed shelf/.test(p.cut?.name ?? '')) p.size = [p.size[0], 60, p.size[2]]; }
  const found = mc(evaluateRules(f, RULEBOOK)).join('\n');
  assert.match(found, /mc\.top: The top is open/);
  assert.match(found, /mc\.drawer-space: "Drawer Facia" opens onto open space above it/);
});

test("a study table's inbuilt counter top lies flat on it, and a front outside the unit is caught", () => {
  const f = factsFor(sku, unit(study, 1200, 750, 580), {})!;
  assert.equal(f.ir!.bounds.h, 750);
  const top = f.ir!.parts.find((p) => p.cut?.name === 'Inbuilt Countertop-18mm')!;
  assert.deepEqual(top.size, [1200, 18, 580]);
  assert.deepEqual(mc(evaluateRules(f, RULEBOOK)), []);
  const front = f.ir!.parts.find((p) => p.of === 'Drawer Facia Left' && p.cut?.group === 'front')!;
  front.at = [front.at[0], front.at[1] + 600, front.at[2]];
  assert.match(mc(evaluateRules(f, RULEBOOK)).join('\n'), /mc\.fronts-inside: "Drawer Facia Left" reaches outside the unit/);
});

test('a vanity sink unit carries its own granite top, with its counter-mount basin and tap', () => {
  const o = run(unit(vanitySink, 800, 550, 560));
  assert.equal(o.results.find((r) => r.rule.id === 'mc.counter-top'), undefined, 'nothing is laid over it');
  const d = o.results.find((r) => r.rule.id === 'mc.own-top')?.derived[0];
  assert.equal(d?.value, 'vanity+counter-mount');
  assert.match(d?.display ?? '', /granite.*basin/);
  const f = factsFor(sku, unit(vanitySink, 800, 550, 560), {})!, names = f.ir!.parts.map((p) => p.cut?.name);
  const top = f.ir!.parts.find((p) => p.cut?.name === 'Vanity top, 20 mm granite')!;
  assert.deepEqual(top.size.map(Math.round), [800, 20, 560 + 18 + 40], '40 mm past the shutters');
  assert.ok(names.some((n) => /basin \(sanitaryware/i.test(n ?? '')) && names.some((n) => /^Basin tap/.test(n ?? '')));
  assert.deepEqual(mc(o), []);
});

// only a kitchen unit waits for a counter laid over it: a TV unit closes its own top in the shutter finish
test('a TV unit closes its own top: an 18 mm counter top in the shutter finish on its rippers', () => {
  const tv = lib('B2SPO-S', 'Other Base Modules', 'Base 2 Shutter Push Open-S', [
    { name: 'Push To Open Plain Shutter Left', type: 'POPS', w: '(W/2)-2', h: 'H-2', x: '1', y: '-D', z: '1' },
    { name: 'Push To Open Plain Shutter Right', type: 'POPS', w: '(W/2)-2', h: 'H-2', x: '(W/2)+1', y: '-D', z: '1' }]);
  const f = factsFor(sku, unit(tv, 900, 500, 560), {})!;
  const top = f.ir!.parts.find((p) => p.cut?.name === 'Counter top (shutter finish)')!;
  assert.equal(top.slot, 'shutter');
  assert.deepEqual(top.size.map(Math.round), [900, 18, 578], 'over the unit and its shutters');
  assert.equal(f.ir!.bounds.h, 518);
  const o = evaluateRules(f, RULEBOOK);
  assert.equal(o.results.find((r) => r.rule.id === 'mc.own-top')?.derived[0]?.value, 'board');
  assert.deepEqual(mc(o), []);
});

test("a blind corner's blind part is closed by a blind panel; without it the check fails", () => {
  const f = factsFor(sku, body(1102), {})!;
  const panel = f.ir!.parts.find((p) => p.cut?.name === 'Blind panel');
  assert.ok(panel, 'blind panel drawn');
  assert.equal(Math.round(panel!.size[0]), 560);
  assert.deepEqual(mc(evaluateRules(f, RULEBOOK)), []);
  f.ir!.parts = f.ir!.parts.filter((p) => p !== panel);
  assert.match(mc(evaluateRules(f, RULEBOOK)).join('\n'), /mc\.blind-panel: 5\d\d mm of the face is open/);
});

// ---- loft closures (Frame and Shutter Loft CID V3): panels, not boxes
test('a loft side panel is a side frame with the visible panel on its outer face; a loft base with vertical has its upright', () => {
  const side = lib('LSP-Left', 'Loft', 'Loft Side Panel-Left', [{ name: 'No Shutter', type: 'NS', w: '0', h: '0', x: '0', y: '0', z: '0' }], { wall: true, base: false });
  const f = factsFor(sku, unit(side, 118, 665, 600), {})!;
  const names = f.ir!.parts.map((p) => p.cut?.name);
  assert.ok(names.includes('Loft side panel (visible)') && names.includes('Side frame, front upright'));
  assert.ok(!names.includes('Bottom') && !names.includes('Back panel'), 'not a box');
  const panel = f.ir!.parts.find((p) => p.cut?.name === 'Loft side panel (visible)')!;
  assert.equal(panel.slot, 'shutter', 'in the shutter material');
  assert.equal(panel.at[0] - panel.size[0] / 2, -59, 'on the outer (left) face');
  assert.deepEqual(mc(evaluateRules(f, RULEBOOK)), []);
  const base = lib('LBP-K-EP-WV', 'Loft', 'Loft Base Panel With Vertical', [{ name: 'NS', type: 'NS', w: '0', h: '0', x: '0', y: '0', z: '0' }], { wall: true, base: false });
  const b = factsFor(sku, { ...unit(base, 2000, 660, 348), geometry: { module: { ...base, name: 'Kitchen Loft Base Panel With Visible With Verical Panel Support' } } as never }, {})!;
  const bn = b.ir!.parts.map((p) => p.cut?.name);
  assert.equal(bn.filter((n) => n === 'Loft vertical (at the door joint)').length, 1);
  assert.ok(bn.includes('Loft base, visible panel'));
});

// the library gives a top filler by its cut size, grain first (w "H", h "W"): it is a strip along the module's width
test('a loft top filler lies along its width, as high as the module, in the shutter material', () => {
  const ltf = lib('LTF', 'Loft', 'No Cabinet-Loft Top Filler', [{ name: 'Loft Top Filler', type: 'FL', w: 'H', h: 'W', x: '0', y: '0', z: '0' }], { wall: true, base: false });
  const f = factsFor(sku, unit(ltf, 1000, 150, 18), {})!;
  assert.deepEqual(f.ir!.bounds, { w: 1000, d: 18, h: 150 });
  const p = f.ir!.parts.find((x) => x.of === 'Loft Top Filler')!;
  assert.deepEqual(p.size.map(Math.round), [1000, 150, 18]);
  assert.equal(p.slot, 'shutter');
  assert.deepEqual(mc(evaluateRules(f, RULEBOOK)), []);
});

// a kitchen base unit made for another room closes with its own counter top, and is priced from the estimate
test('a kitchen base unit with own_top closes with a counter top in the shutter finish, not the kitchen counter', () => {
  const b2s = lib('B2S', 'Kitchen Base Modules', 'Base Cabinet 2 Shutter', [
    { name: 'Plain Shutter Left', type: 'PS', w: '(W/2)-2', h: 'H-F-S-2', x: '1', y: '-D', z: 'F+S+1' },
    { name: 'Plain Shutter Right', type: 'PS', w: '(W/2)-2', h: 'H-F-S-2', x: '(W/2)+1', y: '-D', z: 'F+S+1' }], { legs: true });
  const kitchen = run(unit(b2s, 800, 820, 560));
  assert.ok(kitchen.results.find((r) => r.rule.id === 'mc.counter-top'), 'in the kitchen it waits for the counter');
  const ctx = { quote: { price: 20000, locator: 'Q1', reference_id: null }, estimate: { mrp: 15000, gap: 1.7, locator: 'rates', reference_id: null } };
  const o = run(unit({ ...b2s, own_top: true }, 800, 820, 560), ctx);
  assert.equal(o.results.find((r) => r.rule.id === 'mc.counter-top'), undefined);
  assert.equal(o.results.find((r) => r.rule.id === 'mc.own-top')?.derived[0]?.value, 'board');
  const f = factsFor(sku, unit({ ...b2s, own_top: true }, 800, 820, 560), {})!;
  assert.ok(f.ir!.parts.some((p) => p.cut?.name === 'Counter top (shutter finish)' && p.slot === 'shutter'));
  assert.equal(o.results.find((r) => r.rule.id === 'kb.price')?.derived[0]?.value, 25500, 'from the estimate, not the quote of the open unit');
  assert.deepEqual(mc(o), []);
});
