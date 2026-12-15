// HomeLane's own beds (packages/core/src/generators/hlBed.ts, hlbed/): every design is modelled (no stand-in), every
// size and headboard height it is sold in builds to the size data.ts gives it (the page's size, plus the headboard where
// the page gives the base alone), every SKU in the catalogue file is a
// size and height its design is sold in, nothing is white, and each stays light enough for SpaceCraft to load.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { getGenerator, partMesh } from '@sku/core';
import { BEDS, overallOf } from '../../../../packages/core/src/generators/hlbed/data.js';

const gen = getGenerator('furniture.hlBed@1')!;
const build = (design: string, size: string, headboard: number, finish = '', dressing = true) =>
  gen.build({ dims: {}, params: { design, size, headboard: String(headboard), finish, dressing } });

test('every bed design is modelled and builds to its size at every size and headboard height', () => {
  for (const spec of BEDS) for (const size of Object.keys(spec.sizes)) for (const h of spec.heights) {
    const out = build(spec.id, size, h), foot = overallOf(spec, size as 'queen' | 'king');
    assert.ok(!(out.notes ?? []).some((n) => /not modelled/.test(n)), `${spec.id} is a stand-in`);
    const got = [out.bounds.w, out.bounds.d, out.bounds.h].map(Math.round), want = [foot!.w, foot!.d, h];
    got.forEach((g, i) => assert.ok(Math.abs(g - want[i]) <= 2, `${spec.id} ${size} ${h}: ${got.join(' x ')}, want ${want.join(' x ')}`));
  }
});

test('the mattress and bedding stay inside the bed, and the bed is the same without them', () => {
  for (const spec of BEDS) {
    const size = Object.keys(spec.sizes)[0], h = spec.heights[0];
    const dressed = build(spec.id, size, h, '', true).bounds, bare = build(spec.id, size, h, '', false).bounds;
    for (const k of ['w', 'd', 'h'] as const) assert.ok(Math.abs(dressed[k] - bare[k]) <= 2, `${spec.id}: bedding changes the ${k}`);
  }
});

test('beds are never white, in any fabric or finish they are sold in', () => {
  const white = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].every((c) => c > 232); };
  for (const spec of BEDS) for (const finish of spec.finishes) {
    const out = build(spec.id, Object.keys(spec.sizes)[0], spec.heights[0], finish);
    for (const p of out.parts) if (p.color) assert.ok(!white(p.color), `${spec.id} in ${finish}: a white part (${p.color})`);
  }
});

test('each bed stays under 70k triangles, bedding included', () => {
  for (const spec of BEDS) for (const size of Object.keys(spec.sizes)) {
    const out = build(spec.id, size, Math.max(...spec.heights));
    const tris = out.parts.reduce((a, p) => a + partMesh(p).idx.length / 3, 0);
    assert.ok(tris <= 70000, `${spec.id} ${size}: ${Math.round(tris / 1000)}k triangles`);
  }
});

test('every SKU in the beds catalogue file is a size and headboard its design is sold in, priced', () => {
  const file = path.resolve(import.meta.dirname, '../../../../catalogues/hl-beds-2026-10-16.json');
  const { items } = JSON.parse(fs.readFileSync(file, 'utf8')) as { items: { code: string; design: string; size: string; headboard: number | null; price: number }[] };
  assert.equal(items.length, 41);
  assert.equal(new Set(items.map((i) => i.code)).size, items.length, 'codes are unique');
  for (const it of items) {
    const spec = BEDS.find((d) => d.id === it.design);
    assert.ok(spec, `${it.code}: no design ${it.design}`);
    assert.ok(spec!.sizes[it.size as 'queen' | 'king'], `${it.code}: ${it.design} is not sold as ${it.size}`);
    assert.ok(it.headboard == null ? spec!.heights.length === 1 : spec!.heights.includes(it.headboard), `${it.code}: headboard ${it.headboard}`);
    assert.ok(it.price > 0, `${it.code}: no price`);
  }
});
