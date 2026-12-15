// Hardware by make and model (core hardware.ts, rules/hardware.ts; PD's list, 20 Oct 2026). Run: npm test -w server
// A unit's drawer systems, lift-ups and hinges come from what the module library fits it, by make: InnoTech by the CID,
// regular or pot-and-pan by the fascia; the Hepo gas lift or a Free Fold sized to the cabinet; Hettich Onsys hinges.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyDerived, drawerSystemFor, evaluateRules, factsFor, liftUpFor, makeCode, modelOf, RULEBOOK, type LibAccessory, type LibFitting, type ModuleSpec, type Parameter, type VersionBody } from '@sku/core';

const ACC: LibAccessory[] = [
  { id: 1, name: 'Innotech Drawer - 470 mm - 30 kgs', make: 'Hettich', minH: 130, maxH: 200, minD: 535, maxD: 560 },
  { id: 2, name: 'Innotech Pot n Pan Drawer - 470 mm - 30 kgs', make: 'Hettich', minH: 230, maxH: 748, minD: 535, maxD: 580 },
  { id: 3, name: 'Innotech Drawer - 350 mm - 30 kgs', make: 'Hettich', minH: 130, maxH: 200, minD: 400, maxD: 534 },
  { id: 4, name: 'ANTARO D-HEIGHT SILK WHITE 30 KG - 500 MM', make: 'Blum', minH: 130, maxH: 200, minD: 535, maxD: 560 },
  { id: 5, name: 'Hepo -Gas Lift-up 1 pair', make: 'Hepo' },
  { id: 6, name: 'Tyrox-Gas Lift-up', make: 'Tyrox' },
  { id: 7, name: 'Free Fold E3FO 580-650MM-4.3-9.2KG Gry-1', make: 'Hafele' },
  { id: 8, name: 'Free Fold F3FO 650-730MM-3.9-8.3KG Gry-3', make: 'Hafele' },
];
const FIT: LibFitting[] = [
  { id: 10709, name: 'HETTICH - ONSYS 25MM SOFTCLOSE 0 CRANK HINGE-90+MOUNTING PLATE', make: 'Hettich', part_no: '9281433+9281438', category: 'Hinge - Soft-Close', motion: 'Soft-close' },
  { id: 11643, name: 'TYROX - 25MM SOFT CLOSE 9 CRANK HINGE-90-DEGREE CLIP', make: 'Tyrox', part_no: 'TH3308', category: 'Hinge - Soft-Close', motion: 'Soft-close' },
  { id: 10702, name: 'HETTICH - SOFT CLOSE TELE RUNNER 500 MM 40 KG', make: 'Hettich', part_no: '9114276', category: 'Channel - Soft-Close', motion: 'Soft-close' },
];

test('a make as the catalogue knows it, and a model without its make', () => {
  assert.equal(makeCode('Black Hettich'), 'hettich');
  assert.equal(makeCode('AvanTech'), 'hettich');
  assert.equal(makeCode('Everyday /Spitze'), 'everyday');
  assert.equal(makeCode('Everaday'), 'everyday');
  assert.equal(makeCode('NA'), null);
  assert.equal(modelOf('Hepo -Gas Lift-up 1 pair', 'Hepo'), 'Gas Lift-up 1 pair');
});

test('a drawer runs on InnoTech (CID V4): regular or pot-and-pan by its fascia, 350 mm in a shallow unit', () => {
  assert.equal(drawerSystemFor(ACC, 560, 180)?.pick.id, 1);
  assert.equal(drawerSystemFor(ACC, 560, 300)?.pick.id, 2);
  assert.equal(drawerSystemFor(ACC, 450, 180)?.pick.id, 3);
  assert.equal(drawerSystemFor([ACC[3]], 560, 180)?.cid, false, 'only Blum fits: Blum, not from the CID');
});

test('a top lift-up on the Hepo gas lift; a fold-up on the Free Fold for the cabinet height', () => {
  assert.equal(liftUpFor(ACC, 700, false)?.id, 5);
  assert.equal(liftUpFor(ACC, 700, true)?.id, 8);
  assert.equal(liftUpFor(ACC, 600, true)?.id, 7);
});

// a three-drawer base unit as the library defines it, with the library's accessories for it
const num = (key: string, v: number): Parameter => ({ key, label: key, type: 'number', scope: 'sku', unit: 'mm', min_value: v, max_value: v, step: 1, default_value: v });
const b3dr = {
  source: 'nucleus', id: 10008, code: 'B3DR', name: 'Base Cabinet 3 Drawer', module_class: 'Kitchen Base Modules', construction: 'Base Cabinet 3 Drawer', front_combo: 'KIT-3DR', skirt_mm: 100,
  flags: { wall: false, tall: false, base: true, gola: false, suspended: false, alu_frame: false, legs: true, corner: false, countertop: true, no_hinge_holes: false },
  fronts: [
    { name: 'Drawer Facia 1', type: 'DF', w: 'W-2', h: '178', x: '1', y: '-D', z: 'H-178' },
    { name: 'Drawer Facia 2', type: 'DF', w: 'W-2', h: '178', x: '1', y: '-D', z: 'H-358' },
    { name: 'Drawer Facia 3', type: 'DF', w: 'W-2', h: 'H-362', x: '1', y: '-D', z: '1' },
  ],
} as ModuleSpec;
const body: VersionBody = {
  generator_key: 'nucleus.module@1', mount: 'floor', placement: {}, geometry: { module: b3dr } as never, pricing: {}, pricing_model: 'fixed',
  parameters: [num('width_mm', 600), num('height_mm', 720), num('depth_mm', 560)], slots: [], hardware: [], interfaces: [], evidence: [],
};

test('a three-drawer unit: two InnoTech drawers and a pot-and-pan, recorded by make, model and count', () => {
  const o = evaluateRules(factsFor({ code: 'B3DR', kind: 'parametric', category_code: 'modular-kitchen' }, body, { accessories: ACC, fittings: FIT }), RULEBOOK);
  const hw = o.results.find((r) => r.rule.id === 'hw.drawers')!;
  assert.deepEqual(hw.derived.filter((d) => d.field.startsWith('hardware.')).map((d) => d.display), [
    'Hettich Innotech Drawer - 470 mm - 30 kgs, 2 sets', 'Hettich Innotech Pot n Pan Drawer - 470 mm - 30 kgs, 1 set',
  ]);
  const choice = o.results.find((r) => r.rule.id === 'hw.choices')!.allowed.find((a) => a.field === 'hardware.drawer system')!;
  assert.deepEqual(choice.options.map((x) => x.label), ['Hettich Innotech Drawer - 470 mm - 30 kgs', 'Blum ANTARO D-HEIGHT SILK WHITE 30 KG - 500 MM'], 'what fits a 178 mm fascia in a 560 deep unit');
  const after = applyDerived(body, o);
  assert.deepEqual(after.hardware.map((h) => [h.hardware_code, h.component, h.qty_rule, h.model]), [
    ['hettich', 'drawer system', '2 set', 'Innotech Drawer - 470 mm - 30 kgs'],
    ['hettich', 'drawer system, pot and pan', '1 set', 'Innotech Pot n Pan Drawer - 470 mm - 30 kgs'],
  ]);
  assert.equal(o.results.some((r) => r.rule.id === 'kb.drawer-system'), false, 'the hard-coded drawer system is retired');
});

test('without the library (a SKU not from it) the hardware rules stay out', () => {
  const o = evaluateRules(factsFor({ code: 'B3DR', kind: 'parametric', category_code: 'modular-kitchen' }, body, {}), RULEBOOK);
  assert.equal(o.results.some((r) => r.rule.id.startsWith('hw.')), false);
});
