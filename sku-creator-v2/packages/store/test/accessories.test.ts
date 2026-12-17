// Accessories in bulk (PD, 8 Nov 2026): the edit on one version, offline: a kit part replaced wherever it is (the kit and
// each internal set's), a drawer system swapped, a hinge line's make changed, a part added, and what the item has after.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accessoriesOf, applyAccessories, type ResolvedEdit } from '../src/accessories.ts';

const unit = () => ({
  generator_key: 'nucleus.module@1',
  geometry: { module: { kit: [{ part: 1, code: 'hettich-a', name: 'A', qty: 2 }], drawers: [10, 11], internals: [{ section: 'S1', kit: [{ part: 1, code: 'hettich-a', name: 'A', qty: 1 }] }] } },
  hardware: [{ component: 'hinge', hardware_code: 'hettich', part_no: 'X', model: 'Sensys', qty_rule: '4 piece' }],
}) as never;

test("one edit on a module: replaced wherever it is, swapped, its hinge's make changed, a part added", () => {
  const v = unit() as { geometry: { module: { kit: { code: string; qty: number }[]; drawers: number[]; internals: { kit: { code: string }[] }[] } }; hardware: { hardware_code: string; part_no: string; qty_rule: string }[] };
  const e: ResolvedEdit = {
    remove: [],
    replace: [
      { from: { kind: 'part', key: 'part:hettich-a', name: 'A', part: 1, code: 'hettich-a' }, to: { kind: 'part', key: 'part:blum-b', name: 'B', part: 2, code: 'blum-b' } },
      { from: { kind: 'drawer', key: 'drawer:10', name: 'D10', id: 10 }, to: { kind: 'drawer', key: 'drawer:12', name: 'D12', id: 12 } },
      { from: { kind: 'fitting', key: 'fitting:hinge|hettich|X', name: 'Hinge, hettich X', line: { component: 'hinge', hardware_code: 'hettich', part_no: 'X' } }, to: { kind: 'fitting', key: 'fitting:hinge|blum|Y', name: 'Hinge, blum Y', line: { component: 'hinge', hardware_code: 'blum', part_no: 'Y', model: 'Clip top' } } },
    ],
    add: [{ to: { kind: 'part', key: 'part:ebco-c', name: 'C', part: 3, code: 'ebco-c' }, qty: 6 }],
  };
  applyAccessories(v as never, e, 'T');
  assert.deepEqual(v.geometry.module.kit.map((k) => [k.code, k.qty]), [['blum-b', 2], ['ebco-c', 6]]);
  assert.equal(v.geometry.module.internals[0].kit[0].code, 'blum-b', "an internal set's kit too");
  assert.deepEqual(v.geometry.module.drawers, [12, 11]);
  assert.deepEqual([v.hardware[0].hardware_code, v.hardware[0].part_no, v.hardware[0].qty_rule], ['blum', 'Y', '4 piece'], 'the line keeps its count');
  assert.deepEqual(accessoriesOf({ version: v } as never).map((a) => a.key).sort(), ['drawer:11', 'drawer:12', 'fitting:hinge|blum|Y', 'part:blum-b', 'part:ebco-c']);
  // removed: the part from every kit, the drawer system, the line
  applyAccessories(v as never, { remove: [{ kind: 'part', key: 'part:blum-b', name: 'B', part: 2, code: 'blum-b' }, { kind: 'drawer', key: 'drawer:11', name: 'D11', id: 11 }, { kind: 'fitting', key: 'fitting:hinge|blum|Y', name: 'Hinge', line: { component: 'hinge', hardware_code: 'blum', part_no: 'Y' } }], add: [], replace: [] }, 'T');
  assert.deepEqual(accessoriesOf({ version: v } as never).map((a) => a.key).sort(), ['drawer:12', 'part:ebco-c']);
});

test('an item that is not a library module: an error for one item, passed over across many', () => {
  const v = { generator_key: 'kitchen.base@1', geometry: {}, hardware: [] } as never;
  const e: ResolvedEdit = { remove: [{ kind: 'drawer', key: 'drawer:1', name: 'D1', id: 1 }], add: [], replace: [] };
  assert.throws(() => applyAccessories(v, e, 'K'), /K is not a library module/);
  assert.doesNotThrow(() => applyAccessories(v, e, 'K', { lenient: true }));
});
