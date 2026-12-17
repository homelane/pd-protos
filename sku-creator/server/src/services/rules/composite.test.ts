// A composite TV unit is drawn as the Composite TV unit CID draws it (packages/core/src/generators/nucleus.ts,
// compositeTv): a hanging drawer console, the Salvis back panel over it and an open top row with a lift-up; not one
// 430 mm deep box around the TV.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getGenerator, partExtent, type GeneratorContext, type ModuleSpec } from '@sku/core';

const nucleusModule = getGenerator('nucleus.module@1')!;

// module 12446 as the module library exports it (FES-2DRWSWP-W1TLW2OSH)
const spec: ModuleSpec = {
  source: 'nucleus', id: 12446, code: 'FES-2DRWSWP-W1TLW2OSH',
  name: 'Fusion Entertainment Suspended Cabinet 2 Drawer With Salvis Wall Panel and Liftup With 2 Open Shelves Horizontal',
  module_class: 'Other Suspended Modules - Composite',
  construction: 'Composite Entertainment Suspended Cabinet 2 Drawer With Salvis Wall Panel And Liftup With 2 Open Shelves Horizontal',
  front_combo: 'COM-2D+Lift Up Plain Shutter', skirt_mm: null,
  flags: { base: true, gola: false, legs: false, tall: false, wall: false, corner: false, alu_frame: false, suspended: true, countertop: false, no_hinge_holes: false },
  fronts: [
    { name: 'Drawer Facia 1', type: 'DF', w: '(W/2)-2', h: '200-2', x: '1', y: '-D', z: '1' },
    { name: 'Drawer Facia 2', type: 'DF', w: '(W/2)-2', h: '200-2', x: '(W/2)+1', y: '-D', z: '1' },
    { name: 'Lift Up Plain Shutter', type: 'LPS', w: '450-2', h: '300-2', x: '750+1', y: '-200', z: 'H-300+1' },
  ],
};

test('a composite TV unit: console, Salvis back panel and a top row with a lift-up, as the CID draws it', () => {
  const out = nucleusModule.build({ spec, params: { width_mm: 1200, height_mm: 1418, depth_mm: 430 } } as unknown as GeneratorContext);
  const named = (re: RegExp) => out.parts.filter((p) => re.test((p as { cut?: { name?: string } }).cut?.name ?? ''));
  const y0 = Math.min(...out.parts.filter((p) => !p.context).map((p) => partExtent(p).min[1]));
  // nothing full-depth above the console: only the 200 mm deep top row and the thin panel
  const deep = out.parts.filter((p) => !p.hidden && partExtent(p).min[1] > y0 + 230 && partExtent(p).max[2] - partExtent(p).min[2] > 220);
  assert.equal(deep.length, 0, 'no full-depth box over the console');
  const panel = named(/Salvis back panel/);
  assert.equal(panel.length, 1);
  const pe = partExtent(panel[0]);
  assert.equal(Math.round(pe.max[2] - pe.min[2]), 9, 'the back panel is thin');
  assert.equal(Math.round(pe.min[1] - y0), 218, 'it starts on the console');
  assert.equal(Math.round(pe.max[1] - pe.min[1]), 900, 'the TV zone between the console and the top row');
  const lift = named(/Lift Up Plain Shutter/);
  assert.equal(lift.length, 1);
  assert.equal(Math.round(partExtent(lift[0]).min[2]), 200, 'the lift-up stands at the top row\'s 200 mm depth');
  assert.equal(named(/Drawer Facia/).length, 2);
  assert.equal(out.metrics.flaps, 1);
  assert.equal(out.metrics.drawers, 2);
  assert.equal(Math.round(out.bounds.h), 1418);
});
