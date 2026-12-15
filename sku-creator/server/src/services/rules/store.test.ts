// The HomeLane Store as a source (services/store.ts; PD, 20 Oct 2026). Run: npm test -w server
// Sizes read as the store states them, labelled or not; each product to our category; each drawn by its kind.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { categoryFor, drawingFor, nameOf, orderFor, parseDims } from '../storeMap.js';

test('the size as the store states it: labels before or after, any unit, three numbers in order when unlabelled', () => {
  assert.deepEqual(parseDims('(W)450mm X (D)450mm X (H)470mm'), { w: 450, d: 450, h: 470, labelled: true });
  assert.deepEqual(parseDims('990 mm (H) x 1625 mm (W) x 2035 mm (D)'), { w: 1625, d: 2035, h: 990, labelled: true });
  assert.deepEqual(parseDims('188 W x 220 D x 107.5 H cm'), { w: 1880, d: 2200, h: 1075, labelled: true });
  assert.deepEqual(parseDims('(W1200mm X (D)600mm X (H)460mm'), { w: 1200, d: 600, h: 460, labelled: true });
  assert.deepEqual(parseDims('Width: 60 cm, Depth: 52 cm, Height: 85 cm'), { w: 600, d: 520, h: 850, labelled: true });
  assert.deepEqual(parseDims('373 x 373 x 277 mm'), { w: 373, d: 373, h: 277, labelled: false });
  assert.equal(parseDims('29in x 16in'), null, 'two numbers are not a size');
  assert.equal(parseDims('78x72x8'), null, 'an 8 mm side is not a size');
  assert.equal(parseDims(null), null);
  // each number in its own unit, inch marks too, the metric figures where both are given (21 Oct 2026)
  assert.deepEqual(parseDims('63.00 cm x 1.71 m x 74.00 cm'), { w: 630, d: 1710, h: 740, labelled: false });
  assert.deepEqual(parseDims('35"x54"x36"|88.9cmx1.37mx91.4cm'), { w: 889, d: 1370, h: 914, labelled: false });
  assert.deepEqual(parseDims('37" x 18" x 9" (947x458x225mm)'), { w: 947, d: 458, h: 225, labelled: false });
  assert.deepEqual(parseDims('40" x 20" x 9" (1015X505X225)'), { w: 1015, d: 505, h: 225, labelled: false });
  // no unit at all: the unit its category fits, said so
  assert.deepEqual(parseDims('48x20x16', 'furniture.coffee-tables'), { w: 1219, d: 508, h: 406, labelled: false, unit: 'in' });
  assert.deepEqual(parseDims('60x60x110', 'appliances.chimneys'), { w: 600, d: 600, h: 1100, labelled: false, unit: 'cm' });
  assert.deepEqual(parseDims('29.52 x 12.79 x 33.26', 'appliances.chimneys'), { w: 750, d: 325, h: 845, labelled: false, unit: 'in' });
  assert.deepEqual(parseDims('600 x 415 x 470 (W x D x H)', 'appliances.chimneys'), { w: 600, d: 415, h: 470, labelled: false }, 'millimetres that fit stay');
  assert.deepEqual(parseDims('300*22*25', 'furniture.lighting'), { w: 300, d: 22, h: 25, labelled: false }, 'a profile light is small');
  assert.deepEqual(parseDims('68x68x13.5', 'furniture.lighting'), { w: 68, d: 68, h: 14, labelled: false }, 'a puck light too');
  assert.deepEqual(parseDims('48x20x16'), { w: 48, d: 20, h: 16, labelled: false }, 'no category, read as given');
});

test('our category: tables and appliances by their type; office chairs to study', () => {
  assert.equal(categoryFor('spacecraft/furniture/tables', 'spacecraft/furniture/tables/all-tables', 'Kai Coffee Table', {}), 'furniture.coffee-tables');
  assert.equal(categoryFor('spacecraft/furniture/tables', null, 'Ripple Chest Of Drawer', { table_type: 'Chest of drawer' }), 'furniture.storage');
  assert.equal(categoryFor('spacecraft/furniture/tables', null, 'Elanor Side Table', { table_type: 'Side Table' }), 'furniture.side-tables');
  assert.equal(categoryFor('spacecraft/appliance-decor/appliances', 'spacecraft/appliance-decor/appliances/geyser', 'Glen 25L Water Heater', {}), 'appliances.geysers');
  assert.equal(categoryFor('spacecraft/appliance-decor/appliances', 'spacecraft/appliance-decor/appliances/chimney', 'Faber Chimney 90', {}), 'appliances.chimneys');
  assert.equal(categoryFor('spacecraft/furniture/chairs', null, 'Ergonomic Office Chair', {}), 'furniture.study');
});

test('each drawn by its kind, at the store size: beds, sofas by their seats, tables, appliances, else a block where it goes', () => {
  assert.equal(drawingFor('furniture.beds', 'Ripple Queen Bed').generator, 'furniture.bedRecipe@1');
  assert.deepEqual(drawingFor('furniture.sofas', 'Mavaro 2 Seater Sofa').params, { seats: 2 });
  assert.deepEqual(drawingFor('furniture.sofas', 'Oslo L-Shape Sofa').params, { seats: 3 });
  assert.equal(drawingFor('furniture.coffee-tables', 'Kai Coffee Table').generator, 'proxy.table@1');
  assert.deepEqual(drawingFor('appliances.chimneys', 'Faber Chimney'), { generator: 'proxy.appliance@1', params: { appliance: 'chimney' }, mount: 'wall' });
  assert.equal(drawingFor('appliances.hobs', 'Elica Induction Hob').params.appliance, 'induction');
  assert.equal(drawingFor('appliances.geysers', 'Glen Geyser').mount, 'wall');
  assert.equal(drawingFor('furniture.lighting', 'Brass Pendant Light').mount, 'ceiling');
  assert.equal(drawingFor('furniture.decor', 'Round Wall Mirror').mount, 'wall');
});

test("a bed's unlabelled size by its sides; an option named where the store leaves it out", () => {
  assert.deepEqual(orderFor('furniture.beds', parseDims('918 x 1882 x 2238')), { w: 1882, d: 2238, h: 918, labelled: false });
  assert.deepEqual(orderFor('furniture.beds', parseDims('(W)1950mm X (D)2300mm X (H)1120mm')), { w: 1950, d: 2300, h: 1120, labelled: true }, 'labelled: as stated');
  assert.deepEqual(orderFor('furniture.side-tables', parseDims('373 x 373 x 277 mm')), { w: 373, d: 373, h: 277, labelled: false });
  assert.deepEqual(orderFor('furniture.sofas', parseDims('89 x 191 x 89 (cm)')), { w: 1910, d: 890, h: 890, labelled: false }, "a sofa's width is its longest side");
  assert.deepEqual(orderFor('furniture.sofas', parseDims('81 x 79 x 102 (cm)')), { w: 810, d: 790, h: 1020, labelled: false }, 'an armchair stays as listed');
  assert.deepEqual(orderFor('furniture.coffee-tables', parseDims('16X36X36', 'furniture.coffee-tables')), { w: 914, d: 914, h: 406, labelled: false, unit: 'in' });
  assert.equal(nameOf('Ashtanga Queen Bed  With Leatherette', { color: 'Brown' }), 'Ashtanga Queen Bed With Leatherette (Brown)');
  assert.equal(nameOf('Durian Ripple Beige Fabric Queen Bed', { size: 'Queen' }), 'Durian Ripple Beige Fabric Queen Bed');
});

// how a store piece looks (21 Oct 2026: sofas and chairs had shown black, chairs as blocks)
import { colourHex, colorwayOf, lookFor } from '../storeMap.js';
import { buildGeometry, getGenerator } from '@sku/core';
test('a store colour name is a colour, word by word', () => {
  assert.equal(colourHex('Twilight Blue'), '#3e5d8a');
  assert.equal(colourHex('Pink & White'), colourHex('Pink'));
  assert.equal(colourHex('Engineered Wood'), null, '"engineered" is not red');
  assert.equal(colorwayOf('Midnight Black'), 'black');
  assert.equal(colorwayOf('Grey', 'Granite'), 'grey');
});
test('each piece is drawn as what it is, in its colours', () => {
  const sofa = lookFor('furniture.sofas', 'Zivo Plus 3 Seater (Twilight Blue)', { leg_material: 'Solid Wood' }, { color: 'Twilight Blue' });
  assert.deepEqual(sofa.slots.map((s) => [s.slot_key, s.finish, s.name]), [['upholstery', 'fabric', 'Twilight Blue'], ['legs', 'veneer', 'Natural wood']]);
  assert.equal(lookFor('furniture.chairs', 'Wabi Accent Chair', { color: 'Blue' }).generator, 'proxy.chair@1');
  assert.equal(lookFor('furniture.chairs', 'Alba High Black Mesh Chair', { color: 'Black' }).params.style, 'office');
  assert.equal(lookFor('furniture.sofas', 'Loki Fabric Ottoman with Metal Base', { color: 'Black', secondary_material: 'Base: Metal' }).params.style, 'stool');
  const table = lookFor('furniture.coffee-tables', 'Adilon White Marble Coffee Table', { color: 'White', primary_material: 'Composite Marble', secondary_material: 'Engineered Wood, Laminate' });
  assert.deepEqual(table.slots.map((s) => [s.slot_key, s.finish, s.name]), [['top', 'stone', 'White'], ['legs', 'veneer', 'White']]);
  assert.equal(lookFor('furniture.storage', 'Gourie Console Table (Brown)', { color: 'Brown' }).params.style, 'console');
  assert.equal(lookFor('furniture.kids', 'Boston Study Table', { color: 'Blue & White' }, {}, { h: 1900 }).params.style, 'bookshelf', 'a desk with its shelves over it');
  assert.deepEqual(lookFor('appliances.sinks', 'Glen Double Bowl Sink', { color: 'Silver', number_of_bowl: '2' }).params, { appliance: 'sink', bowls: 2, drainboard: false, colorway: 'steel' });
  assert.equal(lookFor('furniture.lighting', 'Wipro 10W Magnetic Profile Light', {}).params.style, 'strip');
});
test('a store bed builds at the size the store gives it, overall', () => {
  const g = getGenerator('furniture.bedRecipe@1')!;
  for (const [name, attrs] of [['Arlo Wooden Single Bed', { color: 'Brown', primary_material: 'Engineered Wood' }], ['Ripple Queen Bed with Hydraulic Storage', { color: 'Beige' }]] as const) {
    const look = lookFor('furniture.beds', name, attrs);
    const ir = buildGeometry({ generator_key: g.key, parameters: g.params, width_mm: 1025, height_mm: 990, depth_mm: 2170, geometry: { recipe: look.recipe } } as never)!;
    assert.deepEqual([ir.bounds.w, ir.bounds.d], [1025, 2170], name);
  }
});
