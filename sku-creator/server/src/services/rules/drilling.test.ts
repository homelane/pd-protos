// Guardrails for drilling and its review drawings. Run: npm test -w server

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGeometry, drilling, drillingReviewHtml, elevationSvg, hingeLayout, panelSheetSvg, partExtent, type ParamValue } from '@sku/core';
import { fillVariantPositions } from '../nucleus/read.js';

const unit = (generator_key: string, overrides: Record<string, ParamValue> = {}) =>
  buildGeometry({ generator_key, parameters: [], width_mm: null, depth_mm: null, height_mm: null }, overrides)!;

test('wardrobe: every hinge has a cup and two plate holes, and nothing clashes', () => {
  const d = drilling(unit('modular.wardrobe@1'));
  const count = (p: string) => d.summary.find((s) => s.purpose === p)?.count ?? 0;
  assert.ok(d.hinges > 0);
  assert.equal(count('hinge cup'), d.hinges);
  assert.equal(count('hinge plate'), 2 * d.hinges);
  assert.equal(d.hinge_marks.length, d.hinges);
  assert.deepEqual(d.issues.map((i) => i.message), []);
});

test('on a line-bored side, the hinge plate screws into the line holes', () => {
  const d = drilling(unit('modular.wardrobe@1'));
  for (const p of d.panels.filter((x) => /side panel/i.test(x.ref) && !/loft/i.test(x.ref))) {
    const pins = p.ops.filter((o) => o.purpose === 'shelf pin' && o.side === 'A').map((o) => o.x);
    const plates = p.ops.filter((o) => o.purpose === 'hinge plate');
    assert.ok(plates.length > 0, p.ref);
    // the line row continues through the plate holes on the 32 mm pitch
    const row = [...pins, ...plates.map((o) => o.x)].filter((x, i, a) => a.indexOf(x) === i).sort((a, b) => a - b);
    const front = row.filter((x) => plates.some((o) => o.x === x) || pins.includes(x));
    assert.ok(plates.every((o) => front.includes(o.x)));
    assert.ok(plates.every((o) => (o.x - row[0]) % 32 === 0), `${p.ref}: plate holes off the 32 mm grid`);
  }
});

test('a partition with doors on both faces: plate holes never meet inside the board', () => {
  const d = drilling(unit('modular.wardrobe@1'));
  const part = d.panels.find((p) => /partition/i.test(p.ref));
  assert.ok(part);
  const a = part.ops.filter((o) => o.purpose === 'hinge plate' && o.side === 'A');
  const b = part.ops.filter((o) => o.purpose === 'hinge plate' && o.side === 'B');
  assert.ok(a.length && b.length);
  for (const x of a) for (const y of b) assert.ok(Math.hypot(x.x - y.x, x.y - y.y) >= 5, `meet at ${x.x}`);
});

test('drawings: hinges on the elevation, dimensions on the panel sheet, a printable pack', () => {
  const ir = unit('modular.wardrobe@1');
  const d = drilling(ir);
  const elev = elevationSvg(ir, { colorFor: () => '#ccc', drilling: d });
  assert.match(elev, /class="drill-overlay"/);
  assert.equal((elev.match(/stroke-dasharray="10 6"/g) ?? []).length, d.doors.length, 'one swing mark per door');
  const door = d.panels.find((p) => p.ops.some((o) => o.purpose === 'hinge cup'))!;
  const sheet = panelSheetSvg(door);
  for (const m of d.hinge_marks.filter((x) => x.door === door.ref)) assert.ok(sheet.includes(`>${m.from_bottom}<`), `cup at ${m.from_bottom} dimensioned`);
  const html = drillingReviewHtml({ title: 'Test', drilling: d, elevationSvg: elev, configuration: '', generated: 'now' });
  assert.equal((html.match(/class="sheet"/g) ?? []).length, d.panels.length);
  assert.match(html, /No clashes found/);
});

// ---- library units (20 Oct 2026: the module library checked clean, 103 issues to none)
const lib = (code: string, module_class: string, construction: string, fronts: { name: string; type?: string; w: string; h: string; x: string; z: string; y?: string }[], flags: Record<string, boolean> = {}) => ({
  source: 'nucleus', id: 1, code, name: code, module_class, construction, front_combo: code, skirt_mm: null,
  fronts: fronts.map((f) => ({ type: 'PS', y: '-D', ...f })),
  flags: { wall: false, tall: false, base: true, gola: false, suspended: false, alu_frame: false, legs: false, corner: false, countertop: false, no_hinge_holes: false, ...flags },
});
const build = (spec: object, W: number, H: number, D: number) => buildGeometry({ generator_key: 'nucleus.module@1', parameters: [], geometry: { module: spec } as never, width_mm: null, depth_mm: null, height_mm: null }, { width_mm: W, height_mm: H, depth_mm: D })!;

test('a short door takes its two hinges nearer its ends, never too close together', () => {
  const ys = hingeLayout(262);
  assert.equal(ys.length, 2);
  assert.ok(ys[0] >= 50 && 262 - ys[1] >= 50, 'at least 50 mm from the ends');
  assert.ok(ys[1] - ys[0] >= 120, `${ys[1] - ys[0]} mm apart`);
  assert.deepEqual(hingeLayout(720), [100, 620], 'a full door keeps 100 mm from the ends');
});

test('a suspended unit has no plinth: its door starts at its bottom, and its hinges clear its top', () => {
  const spec = lib('GP-S1S', 'Other Suspended Modules', 'Other Module Suspended shutter', [{ name: 'G Profile Plain Shutter', w: 'W-2', h: 'H-2-36', x: '1', z: 'F+S+1' }], { suspended: true });
  const ir = build(spec, 500, 400, 430);
  const carcass = ir.parts.filter((p) => p.cut?.group === 'carcass').map(partExtent), door = partExtent(ir.parts.find((p) => p.cut?.group === 'front')!);
  assert.equal(Math.round(door.min[1] - Math.min(...carcass.map((e) => e.min[1]))), 1, 'the door starts 1 mm up its carcass');
  assert.deepEqual(drilling(ir).issues.map((i) => i.message), []);
});

test('a front the library puts where another already is, is drawn once and said', () => {
  const spec = lib('DBB', 'Other Base Modules', 'Drawer Below Bed', [{ name: 'Drawer Facia 1', type: 'DF', w: 'W-2', h: '150-2', x: '1', z: '1' }, { name: 'Drawer Facia 2', type: 'DF', w: 'W-2', h: '150-2', x: '1', z: '1' }]);
  const ir = build(spec, 750, 150, 860);
  assert.equal(ir.parts.filter((p) => p.cut?.group === 'front').length, 1);
  assert.ok((ir.notes ?? []).some((n) => /same place/.test(n) && /Drawer Facia 2/.test(n)), (ir.notes ?? []).join(' | '));
  assert.deepEqual(drilling(ir).issues.map((i) => i.message), [], 'nothing drilled twice');
});

test('a small open box jointed on every edge: a joint with no room for a cam is dowelled, and nothing clashes', () => {
  const spec = lib('SWOP', 'Other Wall Module', 'Other Module Salvis Wall Open Vertical', [{ name: 'No Shutter', type: 'NS', w: '0', h: '0', x: '0', z: '0' }], { wall: true });
  const d = drilling(build(spec, 150, 375, 200));
  assert.deepEqual(d.issues.map((i) => i.message), []);
  assert.ok(d.notes.some((n) => /dowelled and glued/.test(n)), d.notes.join(' | '));
});

test('a material variant of a front layout takes each front\'s size and place from its plain layout', () => {
  const fronts = new Map([
    ['OM-2S-DC', [{ name: 'Plain Shutter Bottom', type: 'PS', w: 'W-2', h: '500-2', x: '1', y: '-D', z: 'F+S+1' }, { name: 'Filler', type: 'FL', w: 'W-2', h: '100', x: '1', y: '-D', z: 'F+S+500' }, { name: 'Plain Shutter Top', type: 'PS', w: 'W-2', h: 'H-F-700-2', x: '1', y: '-D', z: 'F+S+700+1' }]],
    ['OM-2S-ALU-CNR1-DC', [{ name: 'Aluminium Profile Shutter Bottom', type: 'AS', w: 'W-3', h: '500-3', x: '1.5', y: '-D', z: '0' }, { name: 'Aluminium Profile Shutter Top', type: 'AS', w: 'W-3', h: '100', x: '1.5', y: '-D', z: '0' }, { name: 'Infill Glass Top', type: 'IG', w: 'W-8', h: 'H-26', x: '0', y: '-D', z: '0' }]],
  ]);
  fillVariantPositions(fronts);
  const alu = fronts.get('OM-2S-ALU-CNR1-DC')!;
  const top = alu.find((f) => f.name === 'Aluminium Profile Shutter Top')!;
  assert.equal(top.z, 'F+S+700+1'); assert.equal(top.h, 'H-F-700-3', 'its height from the plain layout, at the frame\'s 3 mm gap');
  assert.equal(alu.find((f) => f.name === 'Aluminium Profile Shutter Bottom')!.z, 'F+S+1');
  assert.ok(alu.some((f) => f.name === 'Filler'), 'the filler the variant left out comes back');
  assert.equal(alu.find((f) => f.name === 'Infill Glass Top')!.z, '0', 'infills are sized by their frames');
});
