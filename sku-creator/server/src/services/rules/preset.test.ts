// Guardrails for presets: live SKUs put together. Run: npm test -w server
// Parts are placed against each other, the price is the sum of theirs, an appliance has to fit the opening its
// maker's cutout asks for, and nothing may overlap.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrangePreset, evaluatePresetRules, fitPreset, nicheOf, presetFacts, type ModuleSpec, type Parameter, type PresetComponent, type PresetPlace, type PresetSpec } from '@sku/core';

const num = (key: string, v: number): Parameter => ({ key, label: key, type: 'number', scope: 'sku', unit: 'mm', min_value: v, max_value: v, step: 1, default_value: v });
const lib = (name: string, module_class: string, construction: string, fronts: ModuleSpec['fronts'], flags: Partial<ModuleSpec['flags']> = {}): ModuleSpec => ({
  source: 'nucleus', id: 1, code: name, name, module_class, construction, front_combo: name, skirt_mm: null, fronts,
  flags: { wall: false, tall: false, base: true, gola: false, suspended: false, alu_frame: false, legs: false, corner: false, countertop: false, no_hinge_holes: false, ...flags },
});
let n = 0;
const part = (code: string, spec: ModuleSpec, W: number, H: number, D: number, price: number, place: PresetPlace, more: Partial<PresetComponent> = {}): PresetComponent => ({
  sku_id: `s${++n}`, code, name: code, kind: 'parametric', version_id: `v${n}`, version_no: 1, price, place,
  build: { generator_key: 'nucleus.module@1', geometry: { module: spec }, parameters: [num('width_mm', W), num('height_mm', H), num('depth_mm', D)], width_mm: W, depth_mm: D, height_mm: H },
  ...more,
});
const tvUnit = lib('B2SPO-S', 'Other Base Modules', 'Other Module Base 2 Shutter -Push Open-S', [
  { name: 'Push To Open Plain Shutter Left', type: 'POPS', w: '(W/2)-2', h: 'H-2', x: '1', y: '-D', z: '1' },
  { name: 'Push To Open Plain Shutter Right', type: 'POPS', w: '(W/2)-2', h: 'H-2', x: '(W/2)+1', y: '-D', z: '1' },
]);
const panel = lib('Linea-H', 'Other Wall Modules', 'Other Module Wall Linea Horizontal Panel', [{ name: 'Panel', type: 'PNL', w: 'W', h: 'H', x: '0', y: '-D', z: '0' }], { wall: true });
const tall = lib('T1BS1TSO', 'Kitchen Tall Modules', 'Tall Cabinet With Built In Oven', [
  { name: 'Plain Shutter Bottom', type: 'PS', w: 'W-2', h: '698', x: '1', y: '-D', z: '1' },
  { name: 'Filler', type: 'FL', w: 'W-2', h: '40+60', x: '1', y: '-D', z: '1300' },
  { name: 'Plain Shutter Top', type: 'PS', w: 'W-2', h: 'H-1340-2', x: '1', y: '-D', z: '1340+1' },
], { tall: true, legs: true });
const oven: PresetComponent = {
  sku_id: 'oven', code: 'APL-OVN-60', name: 'Built-in oven', kind: 'fixed', version_id: 'vo', version_no: 1, price: 54990, place: { at: 'inside', of: 0 },
  build: { generator_key: 'proxy.appliance@1', geometry: null, parameters: [{ key: 'appliance', label: 'Appliance', type: 'enum', scope: 'sku', options: [{ value: 'oven', label: 'Oven' }], default_value: 'oven' }], width_mm: 595, depth_mm: 548, height_mm: 595 },
  interfaces: [{ interface_code: 'cutout.built-in-oven', role: 'requires', spec: { w_mm: 560, h_mm: 585, d_mm: 550 } }],
};
const run = (spec: PresetSpec) => evaluatePresetRules(presetFacts({ code: 'P' }, { generator_key: 'preset.assembly@1', geometry: { preset: spec }, evidence: [] },
  { preset: Object.fromEntries(spec.components.map((c) => [c.sku_id, { version_id: c.version_id, version_no: 1, price: c.price, status: 'current' }])) }));
const findings = (o: ReturnType<typeof run>) => o.results.flatMap((r) => r.findings.map((f) => `${r.rule.id}: ${f.message}`));

test('a TV wall: two units side by side, the panel on the wall over both, priced as the sum of its parts', () => {
  const spec: PresetSpec = { components: [
    part('TV', tvUnit, 900, 500, 560, 12658, { at: 'start' }), part('TV', tvUnit, 900, 500, 560, 12658, { at: 'right', of: 0 }),
    part('PANEL', panel, 1800, 1000, 20, 20100, { at: 'wall', of: 0, to: 1 }),
  ] };
  const [a, b, p] = arrangePreset(spec);
  assert.equal(Math.round(a.max[0]), Math.round(b.min[0]), 'the units touch');
  assert.equal(Math.round(p.min[0]), Math.round(a.min[0]));
  assert.equal(Math.round(p.max[0]), Math.round(b.max[0]), 'the panel spans both units');
  assert.ok(p.min[1] >= a.max[1], 'the panel is above the units');
  const o = run(spec);
  assert.equal(o.results.find((r) => r.rule.id === 'ps.price')?.derived[0]?.value, 45416);
  assert.deepEqual(findings(o), []);
});

test('a TV wall preset carries no TV: the TV is added on its own, so the preset is priced as the unit alone', () => {
  const tv: PresetComponent = { sku_id: 'tv', code: 'LF-TV-55-NEOQLED', name: '55 inch Neo QLED TV', kind: 'fixed', version_id: 'vt', version_no: 1, price: 88290, place: { at: 'on', of: 0 },
    build: { generator_key: 'proxy.appliance@1', geometry: null, parameters: [], width_mm: 1230, depth_mm: 30, height_mm: 710 } };
  const unit = part('TV', tvUnit, 1800, 500, 560, 25316, { at: 'start' });
  assert.deepEqual(findings(run({ components: [unit] })).filter((f) => f.startsWith('ps.no-tv')), []);
  const o = run({ components: [unit, tv] });
  assert.match(findings(o).join('\n'), /ps\.no-tv: .*is a TV: it comes out of the preset/);
  assert.equal(o.results.find((r) => r.rule.id === 'ps.no-tv')?.findings[0]?.level, 'error', 'a must-have');
});

// a foyer box: fixed widths (450 or 600), its height made to measure (PD, 2 Nov 2026)
const shoeBox = lib('FB-1S-V-S', 'Other Base Modules', 'Foyer Base Unit Shutter With Ventilation-S', [{ name: 'Plain Shutter', type: 'PS', w: 'W-2', h: 'H-2', x: '1', y: '-D', z: '1' }]);
const range = (key: string, v: number, lo: number, hi: number, step: number): Parameter => ({ ...num(key, v), min_value: lo, max_value: hi, step });
const box = (place: PresetPlace, sku = 'fb'): PresetComponent => ({ ...part('FB-1S-V-S', shoeBox, 600, 900, 380, 20000, place), sku_id: sku, version_id: `v-${sku}`,
  build: { generator_key: 'nucleus.module@1', geometry: { module: shoeBox }, parameters: [range('width_mm', 600, 450, 600, 150), range('height_mm', 900, 500, 900, 50), num('depth_mm', 380)], width_mm: 600, depth_mm: 380, height_mm: 900 } });
const mirror = (place: PresetPlace, y: number) => part('MSOCPW50VF', panel, 600, 900, 23, 10861, place, { y });
const foyer = (): PresetSpec => ({ room: 'foyer', role: 'foyer',
  components: [box({ at: 'start' }), box({ at: 'right', of: 0 }), box({ at: 'right', of: 1 }), mirror({ at: 'wall', of: 1 }, 1150)],
  fit: { run: [0, 1, 2], widths: [450, 600], min: 2, max: 5, over: [{ part: 3, follow: 'centre' }], filler_max_mm: 150, wall_mm: { min: 900, max: 3150 } } });

test('a foyer preset fits its wall: as many fixed-width boxes as the wall takes, the mirror over the middle, its height made to measure', () => {
  const spec = foyer();
  assert.deepEqual(findings(run(spec)), [], 'the preset and its fit hold');
  const f = fitPreset(spec, 2000)!;
  assert.deepEqual([...f.boxes].sort(), [450, 450, 450, 600], 'four boxes cover the most of a 2000 mm wall');
  assert.equal(f.run_mm, 1950);
  assert.deepEqual([f.filler_mm, f.scribe_mm], [50, 0], 'a 50 mm filler closes the rest');
  const laid = arrangePreset(f.spec), boxes = laid.filter((p) => p.c.code === 'FB-1S-V-S'), m = laid.find((p) => p.c.code === 'MSOCPW50VF')!;
  assert.equal(boxes.length, 4);
  for (let i = 1; i < boxes.length; i++) assert.equal(Math.round(boxes[i].min[0]), Math.round(boxes[i - 1].max[0]), 'the boxes touch');
  assert.equal(Math.round((m.min[0] + m.max[0]) / 2), Math.round((boxes[0].min[0] + boxes[3].max[0]) / 2), 'the mirror stays over the middle of the run');
  assert.deepEqual(findings(run(f.spec)), [], 'laid out, nothing overlaps or gaps');
  // a lower run: the boxes made 700 high, the mirror moved down with them
  const low = fitPreset(spec, 1200, { height_mm: 700 })!;
  assert.deepEqual(low.boxes, [600, 600]);
  const ll = arrangePreset(low.spec);
  assert.equal(Math.round(ll[0].max[1] - ll[0].min[1]), 700);
  assert.equal(Math.round(ll.find((p) => p.c.code === 'MSOCPW50VF')!.min[1]), 950);
  // too narrow for two boxes, too wide for five: no fit
  assert.equal(fitPreset(spec, 800), null);
  assert.equal(fitPreset(spec, 3400), null);
});

test('a foyer preset keeps the parts at its ends and puts a wall box over every box when told to', () => {
  const tallBox = lib('FT2S-S', 'Other Tall Modules', 'Foyer Tall Cabinet 2 Shutter-S', [
    { name: 'Plain Shutter Left', type: 'PS', w: '(W/2)-2', h: 'H-2', x: '1', y: '-D', z: '1' }, { name: 'Plain Shutter Right', type: 'PS', w: '(W/2)-2', h: 'H-2', x: '(W/2)+1', y: '-D', z: '1' }], { tall: true, base: false });
  const ow: PresetComponent = { ...part('OW-UNIT', panel, 600, 590, 330, 17200, { at: 'wall', of: 1 }, { y: 1510 }), build: { generator_key: 'nucleus.module@1', geometry: { module: panel }, parameters: [range('width_mm', 600, 200, 900, 50), num('height_mm', 590), num('depth_mm', 330)], width_mm: 600, depth_mm: 330, height_mm: 590 } };
  // as built, a wall box over each of its two boxes: the second a copy of the first, which goes over every box
  const spec: PresetSpec = { components: [
    part('FT2S-S', tallBox, 900, 2100, 380, 60000, { at: 'start' }), box({ at: 'right', of: 0 }), box({ at: 'right', of: 1 }), ow, { ...ow, place: { at: 'wall', of: 2 } },
  ], fit: { run: [1, 2], widths: [450, 600], min: 2, max: 4, over: [{ part: 3, follow: 'each' }], filler_max_mm: 150, wall_mm: { min: 1800, max: 3300 } } };
  assert.deepEqual(findings(run(spec)), []);
  const f = fitPreset(spec, 2400)!;
  assert.equal(f.ends_mm, 900, 'the tall stays');
  assert.deepEqual([...f.boxes].sort(), [450, 450, 600], 'and the boxes take the 1500 mm left');
  const laid = arrangePreset(f.spec);
  assert.equal(laid[0].c.code, 'FT2S-S', 'the tall first, at the left');
  assert.equal(laid.filter((p) => p.c.code === 'OW-UNIT').length, 3, 'a wall box over each box');
  assert.deepEqual(findings(run(f.spec)), []);
});

test('a fit that can\'t hold is a must-have error: widths off the box\'s steps, a wall too narrow for its fewest boxes', () => {
  const off = { ...foyer(), fit: { ...foyer().fit!, widths: [500] } };
  assert.match(findings(run(off)).join('\n'), /ps\.wall-fit: FB-1S-V-S comes in 150 mm steps from 450, not 500/);
  const narrow = { ...foyer(), fit: { ...foyer().fit!, wall_mm: { min: 600, max: 3150 } } };
  const o = run(narrow);
  assert.match(findings(o).join('\n'), /ps\.wall-fit: It doesn't fit a 600 mm wall/);
  assert.equal(o.results.find((r) => r.rule.id === 'ps.wall-fit')?.findings[0]?.level, 'error', 'a must-have');
  const stiff: PresetSpec = { ...foyer(), components: [...foyer().components.slice(0, 3), part('OW-UNIT', panel, 600, 590, 330, 17200, { at: 'wall', of: 1 }, { y: 1510 })],
    fit: { ...foyer().fit!, over: [{ part: 3, follow: 'each' }] } };
  assert.match(findings(run(stiff)).join('\n'), /ps\.wall-fit: OW-UNIT goes over every box but is made 600 to 600 mm wide, so not 450/);
  const stray: PresetSpec = { ...foyer(), components: [...foyer().components, mirror({ at: 'wall', of: 0 }, 1150)] };
  assert.match(findings(run(stray)).join('\n'), /ps\.wall-fit: MSOCPW50VF \(2\) sits on a box in the run but its fit doesn't say how it follows the run/);
  const mixed = { ...foyer(), components: [box({ at: 'start' }), box({ at: 'right', of: 0 }, 'other'), box({ at: 'right', of: 1 }), mirror({ at: 'wall', of: 1 }, 1150)] };
  assert.match(findings(run(mixed)).join('\n'), /ps\.wall-fit: The run must be copies of one box/);
  // one width only: the walls between its multiples are told, as a warning
  const single = { ...foyer(), fit: { ...foyer().fit!, widths: [600], min: 1, wall_mm: { min: 600, max: 1950 } } };
  const w = run(single).results.find((r) => r.rule.id === 'ps.wall-fit')!.findings;
  assert.deepEqual(w.map((x) => x.level), ['warning']);
  assert.match(w[0].message, /fits walls 600 to 1950 mm except 800 to 1150, 1400 to 1750 mm/);
});

test('a panel made as wide as the run keeps the run within the widest panel made', () => {
  const panelPart = { ...part('WP-HP-SQ', panel, 1800, 1200, 18, 21500, { at: 'wall', of: 0, to: 2 }, { y: 900 }), build: { generator_key: 'nucleus.module@1', geometry: { module: panel }, parameters: [range('width_mm', 1800, 200, 2100, 1), num('height_mm', 1200), num('depth_mm', 18)], width_mm: 1800, depth_mm: 18, height_mm: 1200 } };
  const spec: PresetSpec = { components: [box({ at: 'start' }), box({ at: 'right', of: 0 }), box({ at: 'right', of: 1 }), panelPart],
    fit: { run: [0, 1, 2], widths: [450, 600], min: 2, max: 4, over: [{ part: 3, follow: 'span' }], filler_max_mm: 150, wall_mm: { min: 900, max: 2250 } } };
  assert.deepEqual(findings(run(spec)), []);
  const f = fitPreset(spec, 2250)!;
  assert.equal(f.run_mm, 2100, 'not 2250: the panel is made 2100 wide at most');
  assert.equal(f.filler_mm, 150);
  const laid = arrangePreset(f.spec), pn = laid.find((p) => p.c.code === 'WP-HP-SQ')!;
  assert.equal(Math.round(pn.max[0] - pn.min[0]), 2100, 'the panel spans the run');
});

test('a built-in oven sits in the tall unit\'s opening, and one too big for it is caught by its stated cutout', () => {
  const spec: PresetSpec = { components: [part('TALL', tall, 600, 1920, 560, 59800, { at: 'start' }), oven] };
  const [t, o] = arrangePreset(spec);
  const niche = nicheOf(t)!;
  assert.ok(niche && niche.max[1] - niche.min[1] > 585, 'the oven gap is found');
  assert.ok(o.min[1] >= niche.min[1] - 1 && o.max[1] <= niche.max[1] + 1, 'the oven is in it');
  assert.deepEqual(findings(run(spec)), []);
  const big = { ...oven, interfaces: [{ interface_code: 'cutout.built-in-oven', role: 'requires' as const, spec: { w_mm: 560, h_mm: 700, d_mm: 550 } }] };
  assert.match(findings(run({ components: [spec.components[0], big] })).join('\n'), /ps\.fit: APL-OVN-60 needs 700 mm high/);
});

test('parts that overlap, or a part no longer live at its version, stop the preset', () => {
  const spec: PresetSpec = { components: [part('A', tvUnit, 900, 500, 560, 100, { at: 'start' }), part('B', tvUnit, 900, 500, 560, 100, { at: 'wall', of: 0 })] };
  assert.match(findings(run(spec)).join('\n'), /ps\.overlap: A and B overlap/);
  const o = evaluatePresetRules(presetFacts({ code: 'P' }, { generator_key: 'preset.assembly@1', geometry: { preset: spec }, evidence: [] },
    { preset: { [spec.components[0].sku_id]: { version_id: 'newer', version_no: 2, price: 100, status: 'current' }, [spec.components[1].sku_id]: null } }));
  const f = findings(o).join('\n');
  assert.match(f, /A has a newer live version \(v2/);
  assert.match(f, /B isn't live yet: it is approved first/);
});

test('a loft in a preset with an open end and nothing under it is told it needs a side panel and a base', () => {
  const loft = lib('LF&S-2S', 'Loft', 'Loft Frame and Shutter', [
    { name: 'Plain Shutter Left', type: 'PS', w: '(W/2)-2', h: 'H-100-2', x: '1', y: '-D', z: '1' },
    { name: 'Plain Shutter Right', type: 'PS', w: '(W/2)-2', h: 'H-100-2', x: '(W/2)+1', y: '-D', z: '1' },
  ], { wall: true, base: false });
  const spec: PresetSpec = { components: [part('LF-S-2S-1000', loft, 1000, 600, 560, 9000, { at: 'start' })] };
  const f = findings(run(spec)).join('\n');
  assert.match(f, /ps\.loft-ends: LF-S-2S-1000: its left and right ends take a loft side panel/);
  assert.match(f, /no unit under it: it takes a loft base/);
});

// a part still being made (a new version in Category check) can be put in; the preset waits for its approval
test('a part at a version still being made holds the preset until it is approved', () => {
  const spec: PresetSpec = { components: [part('A', tvUnit, 900, 500, 560, 100, { at: 'start' })] };
  spec.components[0].version_no = 2;
  const o = evaluatePresetRules(presetFacts({ code: 'P' }, { generator_key: 'preset.assembly@1', geometry: { preset: spec }, evidence: [] },
    { preset: { [spec.components[0].sku_id]: { version_id: 'v1-live', version_no: 1, price: 100, status: 'current' } } }));
  assert.match(findings(o).join('\n'), /A uses v2, still being made \(v1 is live\)/);
});

test('a TV on its wall panel: in front of the panel, centred on it, not counted as an overlap', () => {
  const tv: PresetComponent = {
    sku_id: 'tv55', code: 'LF-TV-55', name: '55-inch TV', kind: 'fixed', version_id: 'vtv', version_no: 1, price: 53222, place: { at: 'on', of: 1 }, y: 900,
    build: { generator_key: 'furniture.modern@1', geometry: null, parameters: [{ key: 'piece', label: 'Piece', type: 'enum', scope: 'sku', options: [{ value: 'tv_55', label: 'TV 55' }], default_value: 'tv_55' }], width_mm: 1232, depth_mm: 115, height_mm: 832 },
  };
  const spec: PresetSpec = { components: [part('TV', tvUnit, 1800, 500, 450, 30000, { at: 'start' }), part('PANEL', panel, 1800, 1200, 20, 20100, { at: 'wall', of: 0 }), tv] };
  const [, p, t] = arrangePreset(spec);
  assert.ok(t, 'the TV is built');
  assert.ok(t.min[2] >= p.max[2] - 1, 'the TV stands in front of the panel');
  assert.ok(Math.abs((t.min[0] + t.max[0]) / 2 - (p.min[0] + p.max[0]) / 2) < 2, 'centred on it');
  assert.ok(Math.abs(t.min[1] - 900) < 2, 'at the height it is given');
  assert.ok(!findings(run(spec)).some((f) => f.startsWith('ps.overlap')), findings(run(spec)).join('; '));
});

test('loose furniture (LF-TV-55) is not taken for a loft frame (LF-S-...)', () => {
  const tv: PresetComponent = {
    sku_id: 'tv65', code: 'LF-TV-65', name: '65-inch TV', kind: 'fixed', version_id: 'vtv65', version_no: 1, price: 75600, place: { at: 'on', of: 1 },
    build: { generator_key: 'furniture.modern@1', geometry: null, parameters: [{ key: 'piece', label: 'Piece', type: 'enum', scope: 'sku', options: [{ value: 'tv_55', label: 'TV 55' }], default_value: 'tv_55' }], width_mm: 1232, depth_mm: 115, height_mm: 832 },
  };
  const spec: PresetSpec = { components: [part('TV', tvUnit, 1800, 500, 450, 30000, { at: 'start' }), part('PANEL', panel, 1800, 1200, 20, 20100, { at: 'wall', of: 0 }), tv] };
  assert.ok(!findings(run(spec)).some((f) => f.startsWith('ps.loft-ends')), findings(run(spec)).join('; '));
});

test('a part made to measure is built at the size the preset gives it, its own size where it gives none', () => {
  const range = (key: string, lo: number, hi: number, v: number): Parameter => ({ ...num(key, v), min_value: lo, max_value: hi });
  const base = part('B3DR', tvUnit, 600, 720, 560, 30000, { at: 'start' });
  base.build.parameters = [range('width_mm', 400, 900, 600), range('height_mm', 500, 900, 720), range('depth_mm', 400, 600, 560)];
  const [own] = arrangePreset({ components: [base] });
  const [sized] = arrangePreset({ components: [{ ...base, params: { width_mm: 900, height_mm: 710, depth_mm: 430 } }] });
  assert.equal(Math.round(own.max[0] - own.min[0]), 600);
  assert.equal(Math.round(sized.max[0] - sized.min[0]), 900, 'made 900 wide');
  assert.ok(Math.abs(sized.max[2] - sized.min[2] - 430) < 30, 'and about 430 deep');
});

// the construction documents on parts side by side: fillers at least 50 mm, 100 beside a tall unit with baskets or
// drawers (CID V4 p24 to p26); a gap narrower than a filler closes, one wider than the widest filler takes a unit
const filler = lib('KTF', 'Kitchen Panels', 'Kitchen Tall Filler', [{ name: 'Filler', type: 'FL', w: 'W', h: 'H', x: '0', y: '-D', z: '0' }], { tall: true });
const pantry = lib('TPAPO', 'Kitchen Tall Modules', 'Tall Pantry Pullout', [{ name: 'Plain Shutter', type: 'PS', w: 'W-2', h: 'H-2', x: '1', y: '-D', z: '1' }], { tall: true, legs: true });

test('a filler beside a tall pantry pull-out is at least 100 mm; 50 mm beside anything else', () => {
  const at = (w: number, host = pantry) => findings(run({ components: [
    part('Tall Pantry Pullout', host, 450, 2100, 560, 100, { at: 'start' }), part('Kitchen Tall Filler', filler, w, 2100, 560, 100, { at: 'right', of: 0 }),
  ] })).filter((f) => f.startsWith('ps.tall-filler'));
  assert.match(at(70).join('\n'), /Kitchen Tall Filler is 70 mm wide; beside Tall Pantry Pullout, a tall unit with baskets or drawers, a filler is at least 100 mm/);
  assert.deepEqual(at(100), []);
  const shelves = lib('T1S', 'Kitchen Tall Modules', 'Tall Cabinet 1 Shutter', pantry.fronts, { tall: true, legs: true });
  const plain = (w: number) => findings(run({ components: [
    part('Tall Cabinet 1 Shutter', shelves, 450, 2100, 560, 100, { at: 'start' }), part('Kitchen Tall Filler', filler, w, 2100, 560, 100, { at: 'right', of: 0 }),
  ] })).filter((f) => f.startsWith('ps.tall-filler'));
  assert.deepEqual(plain(70), [], 'a tall unit with shelves only takes the 50 mm filler');
  assert.match(plain(40).join('\n'), /is 40 mm wide; a filler is at least 50 mm/);
  const res = run({ components: [part('Tall Pantry Pullout', pantry, 450, 2100, 560, 100, { at: 'start' }), part('Kitchen Tall Filler', filler, 70, 2100, 560, 100, { at: 'right', of: 0 })] });
  assert.equal(res.results.find((r) => r.rule.id === 'ps.tall-filler')?.findings[0]?.level, 'error', 'a must-have from the construction document');
});

test('a gap between parts: under 50 mm it closes, up to the widest filler it takes one, wider it takes a unit', () => {
  const gap = (g: number) => findings(run({ components: [part('A', tvUnit, 900, 500, 560, 100, { at: 'start' }), part('B', tvUnit, 900, 500, 560, 100, { at: 'right', of: 0, gap: g })] }))
    .filter((f) => f.startsWith('ps.gaps')).join('\n');
  assert.match(gap(30), /30 mm between A and B: too narrow for a filler \(at least 50 mm\)/);
  assert.match(gap(120), /120 mm between A and B: it takes a filler/);
  assert.match(gap(250), /250 mm between A and B: an open gap wider than a filler \(up to 200 mm\): it takes a unit/);
  assert.equal(gap(0), '');
});
