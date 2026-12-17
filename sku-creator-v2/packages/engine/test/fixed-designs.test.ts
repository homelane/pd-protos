// The fixed-size designs (PD, 9 Nov 2026: "we need to get to a place where we have the 3D available for all the
// non-parametric items"): every design of the large-appliance and bedroom generators is built to the size it is asked,
// at its own size and at another, with no part inside out and no number that is not one, and its drawings draw. A
// ceiling fan's sweep is its width; its three blades reach a little less front to back.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildGeometry, elevationSvg, getGenerator, sideElevationSvg, type Part } from '@v2/geometry';

const numbers = (p: Part): number[] => [...p.size, ...p.at, ...(p.rot ?? []), ...(p.path ?? []).flat(), ...(p.lathe ?? []).flat(),
  ...(p.profile ? [...p.profile.outer.flat(), ...(p.profile.holes ?? []).flat(2)] : []), ...(p.top != null ? [p.top] : []), ...(p.radius != null ? [p.radius] : [])];

for (const key of ['appliance.storeLarge@1', 'furniture.storeBedroom@1']) {
  const g = getGenerator(key)!;
  test(`${key}: every design built to the size asked`, () => {
    assert.ok(g, `${key} is registered`);
    const designs = (g.params.find((p) => p.key === 'design')!.options ?? []).map((o) => o.value as string);
    assert.ok(designs.length >= 11, `${designs.length} designs`);
    for (const design of designs) {
      const def = g.build({ params: { design }, dims: {} }).bounds;
      const fan = design === 'fan_ceiling';
      for (const asked of [def, fan ? { w: def.w * 1.15, d: def.d * 1.15, h: def.h * 1.15 } : { w: def.w * 1.2, d: def.d * 0.9, h: def.h * 1.1 }]) {
        const out = buildGeometry({ generator_key: key, width_mm: asked.w, depth_mm: asked.d, height_mm: asked.h, parameters: [] }, { design })!;
        assert.ok(out.parts.length > 4, `${design}: ${out.parts.length} parts`);
        for (const p of out.parts) for (const x of numbers(p)) assert.ok(Number.isFinite(x), `${design}: a part ${p.id} has a number that is not one`);
        for (const p of out.parts) assert.ok(p.size.every((x) => x > 0), `${design}: a part ${p.id} is inside out`);
        const b = out.bounds, near = (got: number, want: number, axis: string) => assert.ok(Math.abs(got - want) <= want * 0.02, `${design} ${axis}: ${Math.round(got)} asked ${Math.round(want)}`);
        near(b.w, asked.w, 'width'); near(b.h, asked.h, 'height');
        if (fan) assert.ok(b.d <= asked.d * 1.02 && b.d >= asked.d * 0.85, `${design} depth: ${Math.round(b.d)} asked ${Math.round(asked.d)}`);
        else near(b.d, asked.d, 'depth');
        assert.ok(out.notes?.[0]?.includes('built to'), `${design}: says what it drew`);
        const colorFor = (p: Part) => p.color ?? '#999999';
        for (const svg of [elevationSvg(out as never, { colorFor, showDims: true }), sideElevationSvg(out as never, { colorFor, showDims: true })]) assert.ok(!svg.includes('NaN'), `${design}: its drawing draws`);
      }
    }
  });
}

test('each design says how it is mounted', () => {
  const large = getGenerator('appliance.storeLarge@1')!, bed = getGenerator('furniture.storeBedroom@1')!;
  assert.equal(large.mountFor!({ design: 'fan_ceiling' }), 'ceiling');
  assert.equal(large.mountFor!({ design: 'ac_split' }), 'wall');
  assert.equal(large.mountFor!({ design: 'oven_built_in' }), 'hosted');
  assert.equal(large.mountFor!({ design: 'microwave_solo' }), 'countertop');
  assert.equal(large.mountFor!({ design: 'fridge_double_door' }), 'floor');
  assert.equal(bed.mountFor!({ design: 'headboard_channel' }), 'wall');
  assert.equal(bed.mountFor!({ design: 'wardrobe_free_standing' }), 'floor');
});
