// One code per family (packages/core/src/families.ts): a library-module SKU is coded by its module, never a width.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codeOfModule, familyCode, familyName, rangeText, resolveParams } from '@sku/core';

test('a family code is its module code, without a width: -OT with its own top, -T as a loft frame on tall units', () => {
  assert.equal(familyCode({ code: 'B3DR' }), 'B3DR');
  assert.equal(familyCode({ code: 'B2S', own_top: true }), 'B2S-OT');
  assert.equal(familyCode({ code: 'LF&S-1S' }, { frameLoft: true, bay_mm: 560 }), 'LF-S-1S-T');
  assert.equal(familyCode({ code: 'LF&S-1S' }, { frameLoft: true, bay_mm: 330 }), 'LF-S-1S');
  assert.equal(codeOfModule('SP-D2-Lunar B'), 'SP-D2-LUNAR-B');
  assert.equal(familyCode({ code: 'OW' }), 'OW-UNIT', 'a code is three characters at the least');
  assert.equal(codeOfModule('TO1FS3RSB-Upto 600mm-S'), 'TO1FS3RSB-S', 'sizes in a library code are not the family');
  assert.equal(codeOfModule('WP- HP-SQ -Front Paneling (200-2100 To 200-1200)'), 'WP-HP-SQ');
});

test('a family name has no width; its sizes are its ranges and steps', () => {
  assert.equal(familyName('Base Cabinet 3 Drawer, 600 wide (B3DR)'), 'Base Cabinet 3 Drawer (B3DR)');
  assert.equal(familyName('Loft Frame and Shutter-1S, 525 wide, on tall units (LF&S-1S)'), 'Loft Frame and Shutter-1S, on tall units (LF&S-1S)');
  assert.equal(familyName('Gola Base Cabinet 2 Shutter 1 Drawer 800'), 'Gola Base Cabinet 2 Shutter 1 Drawer');
  assert.equal(rangeText({ min_value: 400, max_value: 900, step: 5 }, 'wide'), '400 to 900 mm wide in 5 mm steps');
});

test('a size asked for lands on the steps; the default stays as it is', () => {
  const w = { key: 'width_mm', label: 'Width', type: 'number' as const, scope: 'sku' as const, unit: 'mm', min_value: 650, max_value: 950, step: 300, default_value: 950 };
  assert.equal(resolveParams([w], { width_mm: 700 }).width_mm, 650);
  assert.equal(resolveParams([w], { width_mm: 900 }).width_mm, 950);
  assert.equal(resolveParams([w]).width_mm, 950);
  const fine = { ...w, min_value: 400, max_value: 900, step: 5, default_value: 600 };
  assert.equal(resolveParams([fine], { width_mm: 612 }).width_mm, 610);
});
