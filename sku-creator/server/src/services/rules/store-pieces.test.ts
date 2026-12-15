// The HomeLane Store pieces modelled to their photos (PD, 25 Oct 2026: "bring forward 3-5 diverse ones per category.
// Make sure that there is sufficient detail that's visible"): every design builds at every setting it is offered, each
// piece in catalogues/store-pieces-2026-10-25.json builds at its own size with real detail (not a box), stays within
// its stated size, and goes out as a model SpaceCraft can load.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { buildGeometry, buildIssues, getGenerator, partMesh, type BuildInput, type Parameter } from '@sku/core';
import { irToGlb } from '../glb.js';

const KEYS = ['furniture.storeSofa@1', 'furniture.storeChair@1', 'furniture.storeTable@1', 'furniture.storeMandir@1', 'appliance.storeKitchen@1', 'appliance.storeHome@1', 'light.store@1'];
interface Item { code: string; generator_key: string; params: Record<string, string | number | boolean>; dims: { w: number; d: number; h: number } }
const items = (JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../../../../catalogues/store-pieces-2026-10-25.json'), 'utf8')) as { items: Item[] }).items;

/** the version a piece is saved as: its generator's settings at its own values, its design the only one it offers */
function versionOf(it: Item): BuildInput {
  const g = getGenerator(it.generator_key)!;
  const parameters: Parameter[] = g.params.map((p) => {
    const v = it.params[p.key];
    if (p.key === 'design') return { ...p, default_value: String(v), options: (p.options ?? []).filter((o) => o.value === v) };
    return v === undefined ? p : { ...p, default_value: v };
  });
  return { generator_key: g.key, width_mm: it.dims.w, depth_mm: it.dims.d, height_mm: it.dims.h, parameters };
}

test('every store design builds at every setting it offers, at its own size', () => {
  for (const key of KEYS) {
    const g = getGenerator(key)!;
    assert.ok(g, `${key} is registered`);
    for (const o of g.params.find((p) => p.key === 'design')!.options!) {
      const v: BuildInput = { generator_key: key, width_mm: null, depth_mm: null, height_mm: null, parameters: g.params.map((p) => (p.key === 'design' ? { ...p, default_value: o.value } : p)) };
      assert.deepEqual(buildIssues(v), [], `${key} ${o.value}`);
    }
  }
});

test('each piece brought forward builds in detail, within its stated size, and goes out as a model', async () => {
  assert.equal(items.length, 65);
  for (const it of items) {
    const v = versionOf(it);
    assert.deepEqual(buildIssues(v), [], it.code);
    const ir = buildGeometry(v)!;
    // detail: more than a few blocks, and a mesh with real shape to it
    const tris = ir.parts.reduce((n, p) => n + partMesh(p).idx.length / 3, 0);
    assert.ok(ir.parts.length >= 2 && tris >= 150, `${it.code}: ${ir.parts.length} parts, ${tris} triangles`);
    // its size as stated: a handle, a lip or an overhang may reach a little past it
    for (const [k, s] of [['w', it.dims.w], ['d', it.dims.d], ['h', it.dims.h]] as const) {
      const got = ir.bounds[k], tol = Math.max(45, s * 0.12);
      assert.ok(Math.abs(got - s) <= tol, `${it.code}: ${k} ${Math.round(got)} mm against ${s} stated`);
    }
    const glb = await irToGlb(ir, (p) => p.color ?? '#999999', it.code, { originAtBottom: true });
    assert.ok(glb.byteLength > 2000, `${it.code}: a model of ${glb.byteLength} bytes`);
  }
});
