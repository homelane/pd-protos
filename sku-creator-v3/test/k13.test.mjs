// Loop K13: the kitchen run's parts
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, refusals, build, check } from '../src/loops/k13.mjs';
import { RUN } from '../src/rules/kitchen-run.mjs';
import { solveRun } from '../src/run.mjs';

test('every K13 run holds every must, each unit by its own loop', () => {
  for (const c of configs()) assert.deepEqual(check(build(c)).filter((r) => !r.ok && r.severity === 'must').map((r) => r.id), [], JSON.stringify(c));
});
test('a run that cannot be filled is refused with its reason, never forced', () => {
  for (const c of refusals()) { const r = build(c); assert.equal(r.ok, false); assert.match(r.notes.join(' '), /left over|too long/); }
});
test('fillers only at a wall, at most 50; drawer units stay standard', () => {
  for (const c of configs()) {
    const r = build(c);
    for (const f of r.fillers) assert.ok(f.w >= RUN.filler.minAtWall && f.w <= RUN.filler.max);
    for (const u of r.units) if (u.std) assert.ok(u.std.includes(u.W));
    assert.equal(r.endPanels.length, c.ends.filter((e) => e === 'open').length);
  }
});
test('the counter stops at a tall unit and keeps its joints clear of the cut-outs', () => {
  const r = build({ layout: 'tallSink', ends: ['wall', 'open'], length: 2900, maker: 'hettich' });
  assert.equal(r.counter.length, 1); assert.equal(r.counter[0].x0, r.units[1].x0);
  const u = (id, W, role) => ({ id, W, std: [W], H: 700, D: 560, role });
  const long = solveRun({ kind: 'base', length: 4036, ends: ['open', 'open'], units: [u('a', 600), u('b', 800, 'sink'), u('c', 600), u('e', 800), u('d', 600, 'hob'), u('f', 600)] });
  assert.ok(long.ok); assert.deepEqual(long.counter[0].joints, [2018]);
  // with the hob where no joint can go, the run says so and the check fails it
  const stuck = solveRun({ kind: 'base', length: 4036, ends: ['open', 'open'], units: [u('a', 600), u('b', 800, 'sink'), u('c', 600), u('d', 600, 'hob'), u('e', 800), u('f', 600)] });
  assert.match(stuck.notes.join(' '), /no joint fits/);
  for (const c of long.counter) { assert.ok(c.pieces.every((p) => p <= RUN.counter.piece)); for (const j of c.joints) for (const k of c.cutouts) assert.ok(j <= k.x0 - RUN.counter.jointClear || j >= k.x1 + RUN.counter.jointClear); }
});
