// Step 2, the modules: the layer rules (the same as scripts/modules-use.sql), the box in plain words, the quote rows,
// and the built file's shape when it is there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { panelLayer, hardwareLayer } from '../src/layers.mjs';
import { boxDescription, useRow, brandOf, lightList, categoryOf, mergeUse, SETS } from '../src/modules.mjs';

test('panels go to their layer', () => {
  assert.equal(panelLayer('Side Panel Left'), 'box');
  assert.equal(panelLayer('Top Horizontal Ripper Front'), 'box');
  assert.equal(panelLayer('Back Panel'), 'box');
  assert.equal(panelLayer('Removable Shelf - For Gola Tall Shutter'), 'inner');
  assert.equal(panelLayer('Blind Corner Panel'), 'inner');
  assert.equal(panelLayer('1st Drawer Facia'), 'drawer front');
  assert.equal(panelLayer('Tyrox Bottom'), 'drawer');
  assert.equal(panelLayer('Spitze Innotech D Back'), 'drawer');
  assert.equal(panelLayer('G Profile Plain Shutter Left'), 'front');
  assert.equal(panelLayer('Plain Shutte Right'), 'front');
  assert.equal(panelLayer('Filler Support'), 'filler');
});

test('hardware goes to its layer', () => {
  assert.equal(hardwareLayer('Hinge - Soft-Close'), 'front');
  assert.equal(hardwareLayer('Handleless System - Base'), 'front');
  assert.equal(hardwareLayer('Drawer System - Tyrox'), 'drawer');
  assert.equal(hardwareLayer('Pull Out - Base'), 'accessory');
  assert.equal(hardwareLayer('Fitting - Shelf'), 'inner');
  assert.equal(hardwareLayer('LEGS'), 'box');
  assert.equal(hardwareLayer('', 'HETTICH - CABINET CONNECTORS VHS 32/27 28-36MM'), 'box', 'cabinet is not a bin');
  assert.equal(hardwareLayer('', 'TYROX - 25MM SOFT CLOSE HINGE'), 'front');
  // wardrobes: sliding door systems hang the fronts; hanging rails belong to the inner set
  assert.equal(hardwareLayer('Sliding System- SL 16'), 'front');
  assert.equal(hardwareLayer('Brush Strip'), 'front');
  assert.equal(hardwareLayer('Fitting - Wardrobe'), 'inner');
  assert.equal(hardwareLayer('Light'), 'accessory');
  assert.equal(hardwareLayer('Midway'), 'accessory');
});

test('wardrobe and loft panels go to their layer', () => {
  assert.equal(panelLayer('Front Skirting'), 'box', 'a skirting is not a front');
  assert.equal(panelLayer('Left Side Vertical'), 'box', "a loft's sides");
  assert.equal(panelLayer('Right Shutter Right Side Vertical'), 'front');
  assert.equal(panelLayer('Partion Panel'), 'inner');
  assert.equal(panelLayer('Removable 1'), 'inner');
  assert.equal(panelLayer('HInged Wardrobe Plain Left -3'), 'front');
  assert.equal(panelLayer('Internal Drawer Facia 1'), 'drawer front');
  assert.equal(panelLayer('Internal Drawer Side Left 1'), 'drawer');
  assert.equal(panelLayer('Loft Top Filler'), 'filler');
  assert.equal(panelLayer('Vertical Panel 3'), 'inner');
});

test('each module in one set: its quotes, else its type, else its name', () => {
  const mods = [{ id: 1, type: 'Other Wall Modules' }, { id: 2, type: 'Other Wall Modules' }, { id: 3, type: 'Kitchen Wall Modules' }, { id: 4, type: 'Budget Loft' }, { id: 5, type: 'HL Beds' }];
  const c = categoryOf(mods, { 1: { Storage: 90, Kitchen: 3 }, 3: { Kitchen: 10 } });
  assert.deepEqual([c.get(1).cat, c.get(2).cat, c.get(3).cat, c.get(4).cat, c.get(5).cat], ['Storage', 'Storage', 'Kitchen', 'Loft', 'Miscelleneous']);
  assert.equal(categoryOf([{ id: 9, type: 'Other Pet Module' }], {}).get(9).cat, null, 'a type that names no set: the last set takes it');
  assert.deepEqual([c.get(1).from, c.get(2).from, c.get(4).from], ['its quotes', 'its type', 'its name']);
  assert.ok(SETS.wardrobes.cats.includes('Loft') && SETS.kitchen.cats.includes('Kitchen'));
});

test("a module's quotes add up across categories", () => {
  const a = useRow(['HL', '10817', 'LTF', '600', '300', '1800', '1000', 'filler:Core Material:100:40:5', '900x18x300:500', '', 'Loft']);
  const b = useRow(['HL', '10817', 'LTF', '677', '340', '1880', '1000', 'filler:Core Material:50:20:2;box:Hardware:5:5:1', '900x18x300:400;600x18x300:100', '']);
  const m = mergeUse(a, b);
  assert.equal(m.pieces, 3680); assert.equal(m.layers.filler.sp, 150); assert.equal(m.layers.box.sp, 5);
  assert.deepEqual(m.sizes[0], ['900x18x300', 900]); assert.equal(b.cat, 'Kitchen');
});

test('a box in plain words', () => {
  const b1s = ['Back Panel:9:674x574', 'Bottom Panel:18:564x560', 'Side Panel Left:18:700x560', 'Side Panel Right:18:700x560', 'Top Horizontal Ripper Front:18:564x100', 'Top Horizontal Ripper Rear:18:564x100'];
  assert.equal(boxDescription(b1s, { legs: true }), 'flat top rails, back, on legs');
  assert.equal(boxDescription(['Side Panel Left:18:1', 'Side Panel Right:18:1', 'Bottom Panel:18:1', 'Top Vertical Ripper Front:18:1'], { legs: true }), 'upright top rails, no back, on legs');
  assert.equal(boxDescription(['Side Panel Left:18:1', 'Side Panel Right:18:1', 'Top Panel:18:1', 'Back Panel:9:1', 'Bottom Panel:18:1'], { gola: true }), 'full top, back, Gola channel');
});

test('a quote row unpacks', () => {
  const u = useRow(['HL', '10002', 'B1S', '120', '60', '200', '1000', 'box:Core Material:100:40:5.5;front:Hardware:20:20:2', '600x560x700:266;450x560x700:120', '2210017|Frosty White_75701~300']);
  assert.equal(u.homes, 120); assert.equal(u.layers.box.sp, 100); assert.equal(u.layers.front.byType.Hardware.qty, 2);
  assert.deepEqual(u.sizes[0], ['600x560x700', 266]); assert.deepEqual(u.shades[0], ['2210017|Frosty White_75701', 300]);
});

test('brands: QP is its own tag', () => {
  assert.equal(brandOf({ name: 'SB2S-QP', brands: ['DC', 'QP'], group: 'DesignCafe' }), 'QP');
  assert.equal(brandOf({ name: 'B1S-DC', brands: ['DC'], group: 'DesignCafe' }), 'DC');
  assert.equal(brandOf({ name: 'B1S', brands: ['HomeLane'], group: 'HomeLane' }), 'HL');
});

const F = path.resolve(import.meta.dirname, '../.data/modules-kitchen.json'), FW = path.resolve(import.meta.dirname, '../.data/modules-wardrobes.json');
test('the built kitchen modules, when built', { skip: !fs.existsSync(F) }, () => {
  const r = JSON.parse(fs.readFileSync(F, 'utf8')), live = r.modules.filter((m) => m.live);
  assert.ok(live.length > 1000, 'every live kitchen module');
  const b1s = live.find((m) => m.code === 'B1S');
  assert.ok(b1s.bill.total > 0 && b1s.bill.cost > 0 && b1s.bill.cost < b1s.bill.total, 'B1S priced above its cost');
  assert.equal(Math.round(b1s.bill.lines.reduce((a, l) => a + l.amount, 0)), b1s.bill.total, 'the lines add up to the price');
  assert.ok(b1s.boxMates > 1 && b1s.carcass);
  assert.ok(live.filter((m) => m.brand !== 'HL').every((m) => m.bill?.total == null), 'DesignCafe modules carry no markup: cost only');
  assert.ok(live.every((m) => !m.carcass || m.box), 'every cabinet sits on a box');
  const l = lightList(r);
  assert.ok(!('pieces' in l.modules[0]) && l.principles.principles.length >= 15, 'the light list leaves pieces out and carries the principles');
  assert.ok(r.principles.principles.every((p) => p.status === 'draft'), 'no principle is confirmed on PD\'s behalf');
});

test('the built wardrobes, lofts and storage, when built', { skip: !fs.existsSync(FW) || !fs.existsSync(F) }, () => {
  const r = JSON.parse(fs.readFileSync(FW, 'utf8')), k = JSON.parse(fs.readFileSync(F, 'utf8')), live = r.modules.filter((m) => m.live);
  assert.ok(live.length > 1000 && new Set(live.map((m) => m.group)).size === 3, 'wardrobes, lofts and storage');
  const kid = new Set(k.modules.map((m) => m.id));
  assert.ok(r.modules.every((m) => !kid.has(m.id)), 'no module in two sets');
  const hw = live.find((m) => m.code === 'HW-2S-S'), lf = live.find((m) => m.code === 'LF&S-2S');
  assert.ok(hw.carcass && hw.boxMates > 10 && hw.group === 'Wardrobes', 'the hinged wardrobe box carries its configurations');
  assert.ok(lf.carcass && lf.group === 'Lofts' && lf.alsoBox?.some((a) => a.set === 'kitchen'), 'the loft frame is a box, shared with kitchen lofts');
  assert.ok(live.filter((m) => m.carcass).every((m) => m.box), 'every cabinet sits on a box');
  assert.ok(r.checks.every((c) => c.ok !== false), 'no check fails');
  assert.ok(r.principles.principles.length >= 15 && r.principles.principles.every((p) => p.status === 'draft'), 'principles, all draft');
});

const FO = path.resolve(import.meta.dirname, '../.data/modules-other.json');
test('the built beds, jaali and the rest, when built', { skip: !fs.existsSync(FO) || !fs.existsSync(F) || !fs.existsSync(FW) }, () => {
  const r = JSON.parse(fs.readFileSync(FO, 'utf8')), live = r.modules.filter((m) => m.live);
  const ids = new Set([F, FW].flatMap((f) => JSON.parse(fs.readFileSync(f, 'utf8')).modules.map((m) => m.id)));
  assert.ok(r.modules.every((m) => !ids.has(m.id)), 'no module in two sets');
  const jaali = live.filter((m) => m.group === 'Jaali');
  assert.ok(jaali.length > 40 && new Set(jaali.map((m) => m.box)).size === 1, 'every jaali on one frame box');
  assert.ok(live.find((m) => m.code === 'HL-HBHB-QS-N')?.carcass, "a HomeLane bed's side panels make it a box");
  assert.ok(r.checks.every((c) => c.ok !== false) && r.principles.principles.every((p) => p.status === 'draft'));
});
