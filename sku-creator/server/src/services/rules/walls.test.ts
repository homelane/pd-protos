// Walls and windows (PD, 15 Oct 2026): the Shoji jaali screen the library generator now draws, profiled wall
// panelling (beaded, ribbed, fluted, moulding trims), curtains and blinds, the curtain box, and a wallpaper whose
// own shade is not in the finish list yet. No database.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { buildGeometry, computePrice, getGenerator, resolveParams, signedArea, type ComposedSpec, type ModuleSpec } from '@sku/core';

const build = (key: string, over: Record<string, string | number | boolean> = {}, spec?: unknown) => {
  const g = getGenerator(key)!;
  // a library module's SKU carries its own size ranges, so its sizes go in as they are
  return g.build({ params: spec ? over : resolveParams(g.params, over), dims: {}, spec });
};
const shoji = (pattern: string): ModuleSpec => ({
  source: 'nucleus', id: 10997, code: `Shoji_Jaali_${pattern}_1200x2100`, name: `Shoji_Jaali_${pattern}_1200x2100`, module_class: 'Shoji Jaali',
  construction: 'Shoji Jaali Frame', front_combo: `Shoji Jaali ${pattern}-2100`, skirt_mm: null,
  flags: { wall: false, tall: false, base: true, gola: false, suspended: false, alu_frame: false, legs: false, corner: false, countertop: false, no_hinge_holes: false },
  fronts: [{ name: `Shoji Jaali ${pattern}-2100`, type: 'SJC', w: 'W-100', h: '2100', x: '0', y: '0', z: '0' }],
});
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return Math.min(n >> 16, (n >> 8) & 255, n & 255) > 225; };

test('a Shoji jaali is a rubber wood frame floor to ceiling round a cut jaali, not a box', () => {
  const out = build('nucleus.module@1', { width_mm: 1200, height_mm: 2400, depth_mm: 44 }, shoji('Clover'));
  assert.deepEqual([out.bounds.w, out.bounds.h, out.bounds.d], [1200, 2400, 44]);
  const jaali = out.parts.filter((p) => p.shape === 'extrude');
  assert.equal(jaali.length, 1, 'one jaali panel');
  assert.deepEqual(jaali[0].size.slice(0, 2), [1100, 2100], 'W-100 wide and 2100 high, as the front states');
  assert.equal(jaali[0].slot, 'shutter', 'the jaali takes the shutter finish');
  assert.ok((jaali[0].profile?.holes?.length ?? 0) > 20, 'the pattern is cut through it');
  assert.ok(jaali[0].profile!.holes!.every((h) => signedArea(h) < 0));
  const frame = out.parts.filter((p) => /rubber wood frame/i.test(p.cut?.name ?? ''));
  assert.ok(frame.filter((p) => /post/.test(p.cut!.name)).every((p) => p.size[1] === 2400), 'posts run floor to ceiling');
  assert.ok(frame.length >= 4 && frame.every((p) => p.color && !light(p.color)), 'a dark stained frame, not white');
  assert.ok(!out.parts.some((p) => p.slot === 'carcass'), 'no carcass box');
  // the pattern follows the design name
  const diamond = build('nucleus.module@1', { width_mm: 1200, height_mm: 2400, depth_mm: 44 }, shoji('Diamond')).parts.find((p) => p.shape === 'extrude')!;
  assert.notDeepEqual(diamond.profile!.holes![0], jaali[0].profile!.holes![0]);
});

test('beaded panelling: a bead at every joint, a cap rail, priced by its area or its run', () => {
  const out = build('wall.profiled@1', { profile: 'beaded', width_mm: 1200, height_mm: 1050, pitch_mm: 100, cap: true });
  const beads = out.parts.filter((p) => p.shape === 'cylinder');
  assert.equal(beads.length, 12);
  assert.ok(out.parts.some((p) => /cap rail/i.test(p.cut?.name ?? '')));
  assert.equal(out.bounds.h, 1050);
  assert.ok(Math.abs(out.metrics.area_sqft - (1200 * 1050) / 92903) < 0.01);
  assert.ok(Math.abs(out.metrics.length_rft - 1200 / 304.8) < 0.01);
  assert.equal(computePrice('per_length', { rate_per_rft: 570 }, out.metrics).total, Math.round(3.9 * 570));
  assert.equal(getGenerator('wall.profiled@1')!.slots[0].default_shade, 'paint-sage-green', 'a colour, not white, to start');
});

test('moulding trims: frames on the painted wall, two rows on a full-height wall', () => {
  const out = build('wall.profiled@1', { profile: 'trims', width_mm: 2400, height_mm: 2700, cap: true });
  const trims = out.parts.filter((p) => /moulding trim/i.test(p.cut?.name ?? ''));
  assert.equal(trims.length, 3 * 2 * 4, 'three columns, a frame under and over the dado, four sides each');
  assert.ok(out.parts.some((p) => /dado rail/i.test(p.cut?.name ?? '')));
  assert.ok(out.metrics.trim_rft > 0);
});

test('curtains: a pair counted in fabric panels for the width and fullness; sheer shows through', () => {
  const eyelet = build('furnishing.curtain@1', { style: 'eyelet', fabric: 'regular', width_mm: 1500, drop_mm: 2130, fullness: 2, panel_width_mm: 762 });
  assert.equal(eyelet.metrics.panels, 4, '750 mm of track a side at 2x is 1500 mm of fabric: two 762 mm panels a side');
  assert.equal(computePrice('composite', { terms: [{ label: 'panel', metric: 'panels', rate: 1516 }] }, eyelet.metrics).total, 4 * 1516);
  const pair = build('furnishing.curtain@1', { style: 'pleated', width_mm: 1450, panel_width_mm: 1450, fullness: 2 });
  assert.equal(pair.metrics.panels, 2, 'one 145 cm pair covers 1450 mm at 2x');
  assert.ok(eyelet.parts.some((p) => p.finish === 'fabric') && eyelet.parts.some((p) => p.context), 'fabric, with the window behind as context');
  assert.ok(eyelet.bounds.h >= 2130 && eyelet.bounds.w >= 1500);
  const sheer = build('furnishing.curtain@1', { fabric: 'sheer' });
  assert.ok(sheer.parts.filter((p) => p.finish === 'fabric').every((p) => (p.opacity ?? 1) < 1));
  const def = getGenerator('furnishing.curtain@1')!.params.find((p) => p.key === 'fabric_color')!.default_value as string;
  assert.ok(!light(def), 'the default fabric is not white');
});

test('blinds: roman and roller cover the window recess and price by its area', () => {
  for (const style of ['roman', 'roller']) {
    const out = build('furnishing.curtain@1', { style, width_mm: 1200, drop_mm: 1500, drawn: 'closed' });
    assert.ok(Math.abs(out.metrics.area_sqft - (1200 * 1500) / 92903) < 0.01, style);
    assert.equal(out.bounds.w, 1200, style);
    assert.ok(out.parts.some((p) => /headrail|cassette/i.test(p.cut?.name ?? '')), style);
    assert.equal(computePrice('per_area', { rate_per_sqft: 120 }, out.metrics).total, Math.round(19.4 * 120));
  }
  assert.ok(getGenerator('furnishing.curtain@1')!.hiddenParams!({ style: 'roller' }).includes('fullness'));
});

test('a curtain box: fascia, top and ends in the face finish, by its run', () => {
  const out = build('furnishing.pelmet@1', { width_mm: 1800, fascia_mm: 200, depth_mm: 180 });
  assert.deepEqual([out.bounds.w, out.bounds.h], [1800, 200]);
  assert.equal(out.parts.filter((p) => p.slot === 'shutter').length, 4);
  assert.ok(Math.abs(out.metrics.length_rft - 1800 / 304.8) < 0.01);
});

test('a wallpaper whose shade is not in yet shows its ground colour; without one, its shade', () => {
  const waiting = build('surface.swatch@1', { pattern: 'tropical', accent: '#6f9a5a', ground: '#2f4a35' });
  assert.equal(waiting.parts[0].color, '#2f4a35');
  assert.equal(waiting.parts[0].slot, undefined);
  const pinned = build('surface.swatch@1', { pattern: 'tropical' });
  assert.equal(pinned.parts[0].slot, 'surface');
});

test('wood-and-glass partitions: a wooden frame round panes that read as glass, priced by their area', () => {
  const file = path.resolve(import.meta.dirname, '../../../../catalogues/partitions-store-2026-10.json');
  const items = (JSON.parse(fs.readFileSync(file, 'utf8')) as { items: { code: string; dims: { w: number; h: number; d: number }; geometry: { composed: ComposedSpec }; pricing: { rate_per_sqft?: number } }[] }).items
    .filter((i) => i.code.startsWith('WGP-'));
  assert.equal(items.length, 3);
  for (const it of items) {
    const out = buildGeometry({ generator_key: 'concept.composed@1', width_mm: it.dims.w, height_mm: it.dims.h, depth_mm: it.dims.d,
      parameters: getGenerator('concept.composed@1')!.params, geometry: { composed: it.geometry.composed } })!;
    const glass = out.parts.filter((p) => p.finish === 'glass');
    const glassArea = glass.filter((p) => p.size[2] >= 8).reduce((a, p) => a + p.size[0] * p.size[1], 0);
    assert.ok(glass.length && glass.every((p) => (p.opacity ?? 1) < 1), `${it.code}: see-through glass`);
    assert.ok(glassArea > 0.4 * it.dims.w * it.dims.h, `${it.code}: glass over much of the face`);
    assert.ok(out.parts.some((p) => p.slot === 'body' || p.slot === 'accent'), `${it.code}: wood in the finish slots`);
    assert.ok(Math.abs(out.metrics.area_sqft - 31) < 0.1, `${it.code}: 1200 x 2400 is 31 sq ft`);
    assert.ok((it.pricing.rate_per_sqft ?? 0) > 0);
  }
});
