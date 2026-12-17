// SKU Creator V3: loop K2's tests (the kitchen base unit with a full top), and its regression against K1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as K2 from '../src/loops/k2.mjs';
import { runLoop, regress } from '../src/loop.mjs';
import { RULES } from '../src/rules/kitchen-base.mjs';

const run = runLoop(K2);
const at = (c) => K2.build({ opening: 'Handle', maker: 'hettich', H: 700, ...c });

test('every K2 configuration holds every must', () => {
  const fails = run.checks.filter((c) => c.severity === 'must' && c.fail).map((c) => `${c.id}: ${c.fails[0]}`);
  assert.deepEqual(fails, []);
  assert.equal(run.pass, run.configs);
});
test('K2 repeats no configuration or module of a live loop', () => {
  const r = regress(run);
  assert.ok(r.ok, JSON.stringify(r).slice(0, 400));
});
test('the full top joins at the bottom\'s places, so the side panel is the same part turned', () => {
  const u = at({ layout: 'O', opening: 'None', W: 600 });
  const j = u.side.L.holes.filter((h) => h.purpose === 'joint bolt');
  const top = j.filter((h) => h.v > u.H - u.t).map((h) => h.u).sort(), bot = j.filter((h) => h.v < u.t).map((h) => h.u).sort();
  assert.deepEqual(top, bot);
  assert.ok(u.side.L.symmetric);
});
test('a bottle pull-out is made at 150, 200 and 300 only', () => {
  const ws = new Set(run.results ? run.results.filter((r) => r.c.layout === 'P').map((r) => r.c.W) : K2.configs().filter((c) => c.layout === 'P').map((c) => c.W));
  assert.deepEqual([...ws].sort((a, b) => a - b), RULES.pullout.widths);
});
test('a fitted blind corner keeps the fitting\'s door and grows the blind panel (PD, 10 Dec 2026)', () => {
  for (const W of [900, 1100, 1250]) {
    const u = at({ layout: 'B:S', W, hand: 'L', door: 450, fitting: 'magic' });
    assert.equal(u.doors[0].w, 448);
    assert.equal(u.fronts.find((f) => f.kind === 'panel').w, W - 450);
    assert.equal(u.corner.article, '9346281');
  }
  const c = at({ layout: 'B:S', opening: 'G-profile', W: 1200, hand: 'R', door: 500, fitting: 'cargoman' });
  assert.equal(c.doors[0].w, 498);
  assert.equal(c.corner.article, '9218027');
});
test("Nucleus's blind corner door is W - D - 92, hinged away from the blind part", () => {
  const u = at({ layout: 'B:S', W: 1100, hand: 'L', door: 'run' });
  assert.equal(u.doors[0].w, 1100 - 560 - 92);
  assert.equal(u.corner.side, 'R');
});
test('an open space over a drawer has a fixed shelf, and baskets only at 450 and 600', () => {
  const u = at({ layout: '[O/D]', W: 600, baskets: 1 });
  assert.ok(u.parts.some((p) => p.id === 'shelfOver'));
  const bw = new Set(K2.configs().filter((c) => c.baskets).map((c) => c.W));
  assert.deepEqual([...bw].sort((a, b) => a - b), RULES.basket.widths);
});
test('every assumed fitting number is flagged, never passed quietly', () => {
  const c = run.checks.find((x) => x.id === 'K2.fitting.data');
  assert.equal(c.severity, 'should');
  assert.equal(c.pass, 0);
});
test('every K2 module is covered', () => {
  assert.equal(run.coverageSummary['not covered']?.modules ?? 0, 0);
});
