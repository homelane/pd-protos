// Things that move, in a concept (PD, 18 Oct 2026, after Create could not draw the Amara recliner: a footrest pulled out
// reaches past the stated closed depth, and the tool refused it, so the model folded it away and the sofa came out as
// a plain three-seater). A part can now belong to one pose: the stated size is the closed one, the open one may reach
// past it. A part can also tilt (an angled headrest, a raised footrest). And a turn's reply is its last text.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composedParts, getGenerator, hasPoses, partExtent, type ComposedSpec } from '@sku/core';
import { foldText } from '../creator/fold.js';

const gen = getGenerator('concept.composed@1')!;
// a small recliner, 2000 wide, 900 deep closed, 1400 deep with the footrest out
const spec: ComposedSpec = {
  design: { w: 2000, h: 900, d: 900 },
  parts: [
    { name: 'seat', shape: 'box', x: 0, y: 300, z: 0, w: 2000, h: 150, d: 900, look: 'body' },
    { name: 'back', shape: 'box', x: 0, y: 450, z: 0, w: 2000, h: 450, d: 200, look: 'body' },
    { name: 'folded footrest panel', shape: 'box', x: 1300, y: 200, z: 820, w: 600, h: 200, d: 80, look: 'accent', pose: 'closed' },
    { name: 'extended footrest', shape: 'box', x: 1300, y: 330, z: 900, w: 600, h: 90, d: 500, look: 'accent', pose: 'open' },
    { name: 'headrest', shape: 'box', x: 800, y: 800, z: 60, w: 400, h: 120, d: 100, look: 'body', tilt: 15 },
  ],
};
const build = (params: Record<string, string> = {}) => gen.build({ dims: { w: 2000, h: 900, d: 900 }, params, spec } as never);

test('closed is the stated size, with the folded panel and no extended footrest', () => {
  const out = build();
  const names = composedParts(spec, { w: 2000, h: 900, d: 900 }, 'closed').length;
  assert.equal(out.parts.length, names);
  assert.equal(out.parts.length, 4);
  assert.ok(Math.abs(out.bounds.d - 900) <= 1, `closed depth ${out.bounds.d}`);
});

test('open reaches past the stated depth, swaps the folded panel for the footrest, and keeps the rest', () => {
  const open = build({ pose: 'open' }), closed = build();
  assert.equal(open.parts.length, 4);
  assert.ok(open.bounds.d > 1390 && open.bounds.d < 1410, `open depth ${open.bounds.d}`);
  const ids = (o: typeof open) => new Set(o.parts.map((p) => p.id));
  assert.ok(ids(open).has('cp0') && ids(closed).has('cp0'), 'a part with no pose is in both');
  assert.ok(ids(closed).has('cp2') && !ids(open).has('cp2'), 'the closed-only panel goes when open');
  assert.ok(ids(open).has('cp3') && !ids(closed).has('cp3'), 'the open-only footrest shows only when open');
  assert.ok(ids(open).has('cp4') && ids(closed).has('cp4'), 'ids follow the spec, so a pose does not rename the others');
});

test('a spec with no moving parts ignores a pose', () => {
  const plain: ComposedSpec = { design: spec.design, parts: spec.parts.filter((p) => !p.pose) };
  assert.equal(hasPoses(plain), false);
  assert.equal(hasPoses(spec), true);
  const a = gen.build({ dims: { w: 2000, h: 900, d: 900 }, params: { pose: 'open' }, spec: plain } as never), b = gen.build({ dims: { w: 2000, h: 900, d: 900 }, params: {}, spec: plain } as never);
  assert.equal(a.parts.length, b.parts.length);
  assert.ok(!(a.notes ?? []).some((n) => /open|closed/i.test(n)));
});

test('a tilted part is rotated about its left-right axis and its height grows', () => {
  const parts = composedParts(spec, { w: 2000, h: 900, d: 900 });
  const head = parts[parts.length - 1]!, flat = composedParts({ ...spec, parts: spec.parts.map((p) => (p.name === 'headrest' ? { ...p, tilt: 0 } : p)) }, { w: 2000, h: 900, d: 900 }).pop()!;
  assert.deepEqual(head.rot, [15, 0, 0]);
  assert.equal(flat.rot, undefined, 'no tilt, no rotation');
  assert.ok(partExtent(head).max[1] - partExtent(head).min[1] > partExtent(flat).max[1] - partExtent(flat).min[1], 'tilting a flat box makes it taller');
});

test('the build says which pose it shows', () => {
  assert.ok((build().notes ?? []).some((n) => /closed/i.test(n) && /Pose/.test(n)));
  assert.ok((build({ pose: 'open' }).notes ?? []).some((n) => /open/i.test(n) && /1400|139\d|140\d/.test(n)));
});

test("a turn's reply is its last text; the rest is working", () => {
  const m = { text: '', progress: [] as string[] };
  foldText(m, 'Footrest z+d exceeded 990 (700+400). Fix to 590 start.');
  foldText(m, undefined);
  foldText(m, '');
  foldText(m, 'I made the Amara sofa with its footrest out.');
  assert.equal(m.text, 'I made the Amara sofa with its footrest out.');
  assert.deepEqual(m.progress, ['Footrest z+d exceeded 990 (700+400). Fix to 590 start.']);
  const one = { text: '' }; foldText(one, 'Only text.');
  assert.deepEqual(one, { text: 'Only text.' });
});
