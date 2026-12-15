// The build check and the settings it holds the generators to (PD, 21 Oct 2026: "make the system check fail a piece
// whose part has negative or zero size"; "make the store generators limit their settings"; the ceiling, beaded panel
// and curtain faults the catalogue check found).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGeometry, buildIssues, computePrice, cutList, cutListContext, getGenerator, resolveParams, shapeFault, type BuildInput, type Parameter } from '@sku/core';

const proxy = (key: string, w: number, h: number, d: number, params: Parameter[] = []): BuildInput =>
  ({ generator_key: key, width_mm: w, height_mm: h, depth_mm: d, parameters: params.length ? params : getGenerator(key)!.params });
const noneBelowNothing = (v: BuildInput, o: Record<string, string | number | boolean> = {}) => shapeFault(buildGeometry(v, o));

test('a part of no size fails the system check, at its own settings or at one it is offered', () => {
  // a fridge read 18 mm deep (the store's "1.78 m" read as 18 mm): its body is inside out at its own settings
  const fridge = proxy('proxy.appliance@1', 912, 716, 18);
  const own = buildIssues({ ...fridge, parameters: resolveParamsAs(fridge, { appliance: 'refrigerator' }) });
  assert.equal(own[0]?.code, 'E_BUILD_SHAPE');
  // a well-sized one passes, at every setting it is offered
  assert.deepEqual(buildIssues(proxy('proxy.appliance@1', 912, 1780, 716)), []);
  // a preset with no parts
  assert.equal(buildIssues({ generator_key: 'preset.assembly@1', parameters: [], geometry: { preset: { components: [] } } })[0]?.code, 'E_BUILD_SHAPE');
});

/** its parameters with these defaults */
function resolveParamsAs(v: BuildInput, defaults: Record<string, string | number | boolean>): Parameter[] {
  return v.parameters.map((p) => (p.key in defaults ? { ...p, default_value: defaults[p.key] } : p));
}

test('the store proxies hold a setting to what the size takes', () => {
  const ok = (v: BuildInput, o: Record<string, string | number | boolean>) => assert.equal(noneBelowNothing(v, o), null, JSON.stringify(o));
  ok(proxy('proxy.box@1', 152, 320, 220), { corner_radius_mm: 100 });                  // a plinth recess inside its size
  ok(proxy('proxy.table@1', 406, 660, 254), { base: 'trestle' });                      // a trestle on a narrow table
  ok(proxy('proxy.table@1', 1200, 60, 600), { top_mm: 80 });                           // a top no thicker than half its height
  ok(proxy('proxy.sofa@1', 410, 450, 410), { arm_width_mm: 300 });                     // arms leave a seat
  ok(proxy('proxy.sofa@1', 530, 430, 530), { seats: 4 });                              // an ottoman: no back, no arms
  const ottoman = buildGeometry(proxy('proxy.sofa@1', 530, 430, 530))!;
  assert.ok(ottoman.bounds.h <= 430, `an ottoman as tall as it is (${ottoman.bounds.h} mm), not with arms over it`);
  for (const a of ['oven', 'microwave', 'otg', 'refrigerator', 'dishwasher']) ok(proxy('proxy.appliance@1', 590, 55, 520), { appliance: a });   // a hob switched to another kind
});

test('false ceilings: a shallow drop and a wide band still build, and one priced by the running foot has a price', () => {
  const g = getGenerator('ceiling.falseCeiling@1')!;
  const v: BuildInput = { generator_key: g.key, parameters: g.params };
  for (const o of [{ layout: 'island', drop_mm: 100 }, { layout: 'island', drop_mm: 125 }, { layout: 'stepped', band_mm: 1200 }] as Record<string, string | number>[]) assert.equal(noneBelowNothing(v, o), null, JSON.stringify(o));
  // FC-GFC, PD: a rate per running foot of cove: 2 x (2400 + 1800) mm of cove round a 3600 x 3000 room's island
  const m = buildGeometry(v, { layout: 'island' })!.metrics;
  const p = computePrice('per_length', { rate_per_rft: 338 }, m);
  assert.ok(p.complete && Math.abs(p.total - Math.round(Math.round((8400 / 304.8) * 10) / 10 * 338)) <= 1, `₹${p.total}`);
});

test('the beaded panel holds its thickness to its construction and costs its MDF', () => {
  const g = getGenerator('wall.beadedPanel@1')!;
  const v: BuildInput = { generator_key: g.key, parameters: g.params };
  assert.equal(noneBelowNothing(v, { depth_mm: 40 }), null);
  const ir = buildGeometry(v)!;
  const cl = cutList(ir, cutListContext({ materials: [{ code: 'mdf', name: 'MDF' }], shades: [], finishes: [] }, []));
  assert.ok(cl.panels.filter((x) => /frame|batten|face/i.test(x.name)).every((x) => x.material === 'MDF'), 'its frame, battens and face on MDF');
});

test('a carcass panel on its finish\'s slot is cut from the carcass board', () => {
  const g = getGenerator('living.roundedConsole@1')!;
  const ir = buildGeometry({ generator_key: g.key, parameters: g.params })!;
  const cl = cutList(ir, cutListContext({ materials: [{ code: 'bwr-plywood', name: 'BWR Plywood' }], shades: [], finishes: [] }, [{ slot_key: 'carcass', substrate_code: 'bwr-plywood' }]));
  const top = cl.panels.find((x) => x.name === 'Top');
  assert.equal(top?.material, 'BWR Plywood');
});

test('resolveParams keeps a setting the version does not have out', () => {
  assert.equal('bay_1' in resolveParams(getGenerator('proxy.box@1')!.params), false);
});
