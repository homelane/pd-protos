// Availability (src/switches.mjs): everything on to start, a set off and on by a named person, undone as one, never by
// Claude. Runs on a throwaway file (V3_SWITCHES), never data/switches.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v3-switches-'));
process.env.V3_SWITCHES = path.join(dir, 'switches.json');
const S = await import('../src/switches.mjs');

test('everything is on to start', () => {
  const I = S.inventory();
  assert.ok(I.total > 100000); assert.equal(I.off, 0);
  assert.ok(I.rows.some((r) => r.key === 'carcass' && r.value === 'base'), 'the base carcass is a row'); // the public copy carries no homes counts
});
test('a set off, by a person, counted and refused by Claude', () => {
  assert.throws(() => S.change({ action: 'off', items: [{ key: 'maker', value: 'hafele' }], by: 'Claude' }), /person/);
  assert.throws(() => S.change({ action: 'off', items: [{ key: 'maker', value: 'hafele' }] }), /who/);
  const p = S.preview({ action: 'off', items: [{ key: 'maker', value: 'hafele' }, { key: 'front', value: 'membrane', carcass: 'wall' }] });
  const r = S.change({ action: 'off', items: [{ key: 'maker', value: 'hafele' }, { key: 'front', value: 'membrane', carcass: 'wall' }], by: 'Test person', why: 'test' });
  assert.equal(r.added, 2);
  const I = S.inventory();
  assert.equal(I.off, p.changed);
  assert.ok(S.offFor({ carcass: 'wall', layout: 'S', maker: 'hettich', front: 'membrane' }));
  assert.ok(!S.offFor({ carcass: 'base', layout: 'S', maker: 'hettich', front: 'membrane' }), 'membrane is off on wall units only');
  assert.match(S.why(S.offFor({ carcass: 'base', maker: 'hafele' })), /Häfele, switched off by Test person/);
});
test('on everywhere lifts it; undo puts each set back', () => {
  const on = S.change({ action: 'on', items: [{ key: 'maker', value: 'hafele' }], by: 'Test person' });
  assert.equal(on.removed, 1);
  assert.ok(!S.offFor({ carcass: 'base', maker: 'hafele' }));
  S.undo({ set: on.set, by: 'Test person' });
  assert.ok(S.offFor({ carcass: 'base', maker: 'hafele' }));
  const first = S.read().sets.find((s) => s.action === 'off');
  S.undo({ set: first.id, by: 'Test person' });
  assert.equal(S.inventory().off, 0);
  assert.throws(() => S.undo({ set: first.id, by: 'Test person' }), /already/);
});
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
