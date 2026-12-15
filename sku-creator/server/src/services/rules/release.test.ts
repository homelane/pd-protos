// Catalogue releases: what changed since the last one, and which SKUs are retired (services/releaseDiff.ts).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diffRelease, type ReleaseEntry } from '../releaseDiff.js';

const e = (code: string, version_id: string, price = 100): ReleaseEntry => ({ code, sku_id: `id-${code}`, version_id, price, canvas_id: `hl_${code.toLowerCase()}`, kind: 'unit' });

test('the first release adds everything and retires nothing', () => {
  const r = diffRelease(null, [e('A', 'a1'), e('B', 'b1')], 1, () => 'discontinued');
  assert.deepEqual(r.changes.added.map((x) => x.code), ['A', 'B']);
  assert.equal(r.retired.length, 0);
});

test('a new version or price is a change; a SKU that left is removed and retired with why and since when', () => {
  const prev = { entries: [e('A', 'a1'), e('B', 'b1'), e('C', 'c1', 50)], retired: [] };
  const r = diffRelease(prev, [e('A', 'a2'), e('C', 'c1', 60), e('D', 'd1')], 7, (x) => (x.code === 'B' ? 'discontinued' : 'not live'));
  assert.deepEqual(r.changes.added.map((x) => x.code), ['D']);
  assert.deepEqual(r.changes.changed.map((x) => [x.code, x.price_from, x.price_to]), [['A', 100, 100], ['C', 50, 60]]);
  assert.deepEqual(r.changes.removed.map((x) => x.code), ['B']);
  assert.deepEqual(r.retired.map((x) => [x.code, x.reason, x.since, x.version_id]), [['B', 'discontinued', 7, 'b1']], 'at the version it last went out at');
});

test('a retired SKU stays retired, keeps when it left, and is no longer retired once it is back', () => {
  const prev = { entries: [e('A', 'a1')], retired: [{ ...e('B', 'b1'), reason: 'discontinued', since: 3 }] };
  const still = diffRelease(prev, [e('A', 'a1')], 4, () => 'x');
  assert.deepEqual(still.retired.map((x) => [x.code, x.since]), [['B', 3]]);
  const back = diffRelease(prev, [e('A', 'a1'), e('B', 'b2')], 5, () => 'x');
  assert.equal(back.retired.length, 0);
  assert.deepEqual(back.changes.added.map((x) => x.code), ['B']);
});

import { impactOf, rosterActionId, usesId } from '../releaseDiff.js';

test('a home uses a retired SKU through the unit itself, a loft made to it or a closure on it', () => {
  assert.ok(usesId('hl_b2s_800', 'hl_b2s_800'));
  assert.ok(usesId('hl_lf_s_1s_525-d330-t1850', 'hl_lf_s_1s_525'));
  assert.ok(usesId('hl_lsp_left_665@hl_lf_s_1s_525', 'hl_lf_s_1s_525'));
  assert.ok(!usesId('hl_b2s_8000', 'hl_b2s_800'), 'not a longer code that starts the same');
  const retired = [{ code: 'B2S-800', sku_id: 's', version_id: 'v', name: 'Base 2 Shutter', canvas_id: 'hl_b2s_800', kind: 'unit', reason: 'discontinued', since: 4 }];
  const homes = [
    { file: 'a.json', home: { id: 'a', project: { designer: 'Karan', rosterId: 'Ben-T-1' }, design: { modules: [{ t: 'hl_b2s_800' }, { t: 'hl_b2s_800' }, { t: 'hl_w2s_900' }] }, locks: [{}] } },
    { file: 'b.json', home: { id: 'b', design: { modules: [{ t: 'hl_w2s_900' }] } } },
  ];
  const r = impactOf(homes, retired);
  assert.deepEqual(r.map((h) => [h.id, h.designer, h.roster_id, h.locked, h.items[0].count]), [['a', 'Karan', 'Ben-T-1', 1, 2]]);
  assert.equal(rosterActionId('B2S-800', 4), 'CAT-B2S-800-r4');
});

test('a kind the last release did not list starts its list instead of counting as added', () => {
  const prev = { entries: [e('A', 'a1')], retired: [] };
  const prop = (code: string): ReleaseEntry => ({ ...e(code, `${code.toLowerCase()}1`), kind: 'prop' });
  const first = diffRelease(prev, [e('A', 'a1'), prop('P1'), prop('P2')], 2, () => 'discontinued');
  assert.deepEqual(first.changes.added, []);
  const next = diffRelease({ entries: [e('A', 'a1'), prop('P1'), prop('P2')], retired: [] }, [e('A', 'a1'), prop('P1'), prop('P2'), prop('P3')], 3, () => 'discontinued');
  assert.deepEqual(next.changes.added.map((x) => x.code), ['P3']);
});

test('a SKU re-coded to its family code is the same SKU: a change with its old code, not removed, added or retired', () => {
  const prev = { entries: [e('B2S-800', 'v1')], retired: [] };
  const r = diffRelease(prev, [{ ...e('B2S-800', 'v1'), code: 'B2S' }], 9, () => 'x');
  assert.deepEqual(r.changes.added, []);
  assert.deepEqual(r.changes.removed, []);
  assert.deepEqual(r.retired, []);
  assert.deepEqual(r.changes.changed.map((x) => [x.code, x.code_from]), [['B2S', 'B2S-800']]);
});
