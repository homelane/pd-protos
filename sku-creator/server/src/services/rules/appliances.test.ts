// Kitchen appliance proxies (generators/proxies.ts, proxy.appliance@1): OTGs, countertop microwaves, hot plates,
// induction, built-in hobs and cooktops, and the chimney styles each build to the size their source states, mount
// where they belong, and leave SKUs made before these were added drawing as they did. No database.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGeometry, getGenerator, resolveParams, type Parameter, type ParamValue } from '@sku/core';
import { inspectGlb, irToGlb } from '../glb.js';

const gen = getGenerator('proxy.appliance@1')!;
const build = (params: Record<string, ParamValue>, w: number, d: number, h: number) =>
  buildGeometry({ generator_key: gen.key, width_mm: w, depth_mm: d, height_mm: h, parameters: gen.params }, params)!;

// [appliance params, W, D, H, mount]
const CASES: [Record<string, ParamValue>, number, number, number, string][] = [
  [{ appliance: 'otg', colorway: 'black', dials: 3 }, 645, 397, 372, 'countertop'],
  [{ appliance: 'otg', colorway: 'black', dials: 2 }, 525, 380, 335, 'countertop'],
  [{ appliance: 'microwave', install: 'countertop', colorway: 'black' }, 523, 449, 300, 'countertop'],
  [{ appliance: 'microwave' }, 595, 401, 388, 'hosted'],
  [{ appliance: 'hot_plate', burners: 1, fuel: 'electric' }, 272, 252, 78, 'countertop'],
  [{ appliance: 'hot_plate', burners: 2, fuel: 'gas' }, 600, 330, 110, 'countertop'],
  [{ appliance: 'hob', burners: 2, hob_style: 'cooktop' }, 630, 370, 130, 'countertop'],
  [{ appliance: 'hob', burners: 4, hob_style: 'cooktop' }, 690, 500, 148, 'countertop'],
  [{ appliance: 'hob', burners: 3, hob_style: 'built_in' }, 780, 525, 130, 'countertop'],
  [{ appliance: 'hob', burners: 5, hob_style: 'built_in' }, 900, 510, 130, 'countertop'],
  [{ appliance: 'induction', burners: 1 }, 280, 350, 55, 'countertop'],
  [{ appliance: 'induction', burners: 2 }, 288, 520, 62, 'countertop'],
  [{ appliance: 'induction', burners: 4 }, 590, 520, 55, 'countertop'],
  [{ appliance: 'chimney', chimney_style: 'straight', colorway: 'black' }, 600, 500, 685, 'wall'],
  [{ appliance: 'chimney', chimney_style: 'pyramid', colorway: 'black' }, 600, 500, 685, 'wall'],
  [{ appliance: 'chimney', chimney_style: 'curved_glass', colorway: 'black' }, 900, 515, 600, 'wall'],
  [{ appliance: 'chimney', chimney_style: 'island' }, 900, 600, 1100, 'ceiling'],
  [{ appliance: 'chimney', chimney_style: 'filterless', colorway: 'black' }, 900, 390, 830, 'wall'],
];

test('every kitchen appliance builds to its stated W x D x H and mounts where it belongs', () => {
  for (const [p, w, d, h, mount] of CASES) {
    const ir = build(p, w, d, h);
    const label = JSON.stringify(p);
    assert.ok(ir.parts.length >= 3, `${label} has parts`);
    assert.ok(ir.parts.every((x) => x.size.every(Number.isFinite) && x.at.every(Number.isFinite) && x.size.every((v) => v > 0)), `${label} has no empty or NaN parts`);
    for (const [k, v] of [['w', w], ['d', d], ['h', h]] as const) assert.ok(Math.abs(ir.bounds[k] - v) < 0.6, `${label} ${k} ${ir.bounds[k]} = ${v}`);
    assert.equal(gen.mountFor!(resolveParams(gen.params, p)), mount, `${label} mounts ${mount}`);
  }
});

test('a SKU saved before the new parameters existed draws exactly as it did', () => {
  // the parameter list a hob, chimney or microwave SKU was created with: no hob_style, chimney_style, install ...
  const old: Parameter[] = gen.params.filter((x) => ['appliance', 'colorway', 'fridge_layout', 'burners'].includes(x.key));
  const strip = (ir: ReturnType<typeof build>) => ({ b: ir.bounds, p: ir.parts.map(({ id, ...x }) => x) });
  for (const [appliance, w, d, h] of [['hob', 760, 510, 50], ['chimney', 900, 480, 750], ['microwave', 595, 400, 390], ['oven', 595, 548, 595]] as const) {
    const before = buildGeometry({ generator_key: gen.key, width_mm: w, depth_mm: d, height_mm: h, parameters: old }, { appliance })!;
    assert.deepEqual(strip(before), strip(build({ appliance }, w, d, h)), `${appliance} at the new defaults matches its old drawing`);
  }
  assert.equal(gen.mountFor!(resolveParams(old, { appliance: 'microwave' })), 'hosted');
  assert.equal(gen.mountFor!(resolveParams(old, { appliance: 'chimney' })), 'wall');
});

test('each appliance shows only the settings that apply to it', () => {
  const hidden = (p: Record<string, ParamValue>) => new Set(gen.hiddenParams!(resolveParams(gen.params, p)));
  assert.ok(!hidden({ appliance: 'chimney' }).has('chimney_style') && hidden({ appliance: 'hob' }).has('chimney_style'));
  assert.ok(!hidden({ appliance: 'hob' }).has('hob_style') && !hidden({ appliance: 'hob' }).has('burners') && hidden({ appliance: 'hob' }).has('colorway'));
  assert.ok(!hidden({ appliance: 'otg' }).has('dials') && hidden({ appliance: 'otg' }).has('burners'));
  assert.ok(!hidden({ appliance: 'hot_plate' }).has('fuel') && !hidden({ appliance: 'hot_plate' }).has('burners'));
  assert.ok(!hidden({ appliance: 'microwave' }).has('install') && hidden({ appliance: 'oven' }).has('install'));
  assert.ok(hidden({ appliance: 'refrigerator' }).has('burners') && !hidden({ appliance: 'refrigerator' }).has('fridge_layout'));
});

test('side-on parts (curved glass visor, angled glass front) bake into a GLB of the stated size', async () => {
  for (const style of ['curved_glass', 'filterless', 'pyramid']) {
    const ir = build({ appliance: 'chimney', chimney_style: style }, 900, 515, 600);
    const info = await inspectGlb(Buffer.from(await irToGlb(ir, (p) => p.color ?? '#999999', style, { originAtBottom: true })));
    const [w, h, d] = [info.bbox_m.x, info.bbox_m.y, info.bbox_m.z].map((m) => m * 1000);
    assert.ok(Math.abs(w - 900) < 1 && Math.abs(d - 515) < 1 && Math.abs(h - 600) < 1, `${style} GLB ${JSON.stringify(info.bbox_m)}`);
  }
});
