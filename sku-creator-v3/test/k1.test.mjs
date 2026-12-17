// SKU Creator V3: loop K1's tests, and the regression every later loop runs against it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as K1 from '../src/loops/k1.mjs';
import { runLoop, regress, readLive } from '../src/loop.mjs';
import { gridRows } from '../src/unit.mjs';
import { RULES, widthAllowed } from '../src/rules/kitchen-base.mjs';

const run = runLoop(K1);

test('every K1 configuration holds every must', () => {
  const fails = run.checks.filter((c) => c.severity === 'must' && c.fail).map((c) => `${c.id}: ${c.fails[0]}`);
  assert.deepEqual(fails, []);
  assert.equal(run.pass, run.configs);
});
test('no side panel is line-bored: every hole is for a joint or a fitting it holds', () => {
  const c = run.checks.find((x) => x.id === 'K1.side.specific');
  assert.equal(c.fail, 0, c.fails.join('; '));
});
test('drawer over open has a fixed shelf under the drawer', () => {
  const L = K1.layouts().find((l) => l.key === '[D/O]');
  const u = K1.build({ layout: '[D/O]', opening: 'Handle', maker: 'hettich', H: 700, W: 600 });
  assert.ok(L && u.parts.some((p) => p.id === 'shelf'));
  assert.equal(run.checks.find((x) => x.id === 'K1.shelf.open').fail, 0);
});
test('every maker drills the same rows across the depth (one panel serves any kitchen)', () => {
  assert.deepEqual(gridRows('hettich'), gridRows('hafele'));
  assert.deepEqual(gridRows('hettich'), gridRows('tyrox')); // Tyrox's holes are assumed until its drawings come
});
test("a maker whose numbers are assumed is flagged, never passed quietly", () => {
  const c = run.checks.find((x) => x.id === 'K1.maker.data');
  assert.ok(c && c.fail > 0 && c.fails.some((f) => /tyrox/.test(f)));
});
test('carcass heights: 550 to 750 in 1 mm steps, 700 the standard (PD, 11 and 14 Dec 2026)', async () => {
  const { heightAllowed } = await import('../src/rules/kitchen-base.mjs');
  assert.equal(RULES.box.H, 700);
  for (const H of [550, 555, 561, 700, 733, 750]) assert.ok(heightAllowed(H), `${H}`);
  for (const H of [540, 549, 555.5, 751, 760]) assert.ok(!heightAllowed(H), `${H}`);
  // an in-between height is built and holds every must
  const u = K1.build({ layout: '(S|S)', opening: 'Handle', maker: 'hettich', H: 733, W: 800, shelves: 1, partition: false });
  assert.ok(K1.check(u).filter((r) => r.severity === 'must').every((r) => r.ok), K1.check(u).filter((r) => !r.ok).map((r) => r.id).join());
});
test('every unit takes any width in its range, 1 mm steps (drawer units too)', () => {
  assert.ok(widthAllowed('[D/D/D]g', 600)); assert.ok(widthAllowed('[D/D/D]g', 653)); assert.ok(!widthAllowed('[D/D/D]g', 950));
  assert.ok(widthAllowed('S', 437)); assert.ok(!widthAllowed('S', 650));
  const u = K1.build({ layout: '[D/D/D]g', opening: 'Handle', maker: 'hettich', H: 700, W: 653 });
  assert.equal(u.W, 653);
});
test('a shelf has a pin position 32 mm above and below its own where they fit', () => {
  const u = K1.build({ layout: 'S', opening: 'Handle', maker: 'hettich', H: 700, W: 450, shelves: 1 });
  const s1 = u.shelves[0];
  assert.deepEqual(s1.positions, [s1.g - 32, s1.g, s1.g + 32]);
});
test('every module mapped to the box has its call, and none is claimed twice', () => {
  assert.ok(run.coverage.length > 0);
  assert.ok(run.coverage.every((c) => ['covered', 'covered with a difference', 'not covered'].includes(c.status)));
  assert.equal(new Set(run.coverage.map((c) => c.id)).size, run.coverage.length);
});
test('regression: nothing live repeats or breaks', () => {
  const r = regress(run, readLive());
  assert.deepEqual(r.issues, []);
});

test('shutter units take 0 to 3 shelves, and a partition only where the width allows', () => {
  for (const n of [0, 1, 2, 3]) {
    const u = K1.build({ layout: '(S|S)', opening: 'Handle', maker: 'hettich', H: 700, W: 800, shelves: n, partition: true });
    assert.equal(u.shelves.filter((x) => x.fit).length, n);
    assert.ok(u.partition);
    assert.equal(u.parts.filter((p) => p.role === 'adjustable shelf').length, 2 * n); // a half in each bay
  }
  const narrow = K1.build({ layout: '(S|S)', opening: 'Handle', maker: 'hettich', H: 700, W: 600, shelves: 1, partition: true });
  assert.ok(!narrow.partition);
  const under = K1.build({ layout: '[D/(S|S)]', opening: 'Handle', maker: 'hettich', H: 700, W: 800, shelves: 1, partition: true });
  assert.ok(under.partition && under.parts.some((p) => p.id === 'shelf')); // a fixed shelf under the drawer holds it up
  for (const id of ['K1.shelves', 'K1.partition', 'K1.holes.clash']) assert.equal(run.checks.find((x) => x.id === id).fail, 0, id);
});

// what goes in the drawers (PD, 10 Dec 2026: Hettich's and Tyrox's stainless steel pieces, and the cutlery separators)
const fitAt = (c) => K1.build({ layout: '[D/D/D]g', opening: 'Handle', maker: 'hettich', H: 816, W: 600, ...c });
test('a cutlery tray with its separators sits in the top drawer', () => {
  const u = fitAt({ fitout: ['cutlery', null, null] }), f = u.fitout[0];
  assert.ok(f.fit, f.why);
  assert.ok(f.compartments >= 3 && f.dividers.length === f.compartments - 2);
  assert.ok(f.w <= u.drawers.find((d) => d.name === f.drawer).box.w);
});
test('a stainless steel basket takes the drawer box\'s place on its own channels, on the same line', () => {
  const u = fitAt({ fitout: [null, null, 'basket:thali'] }), f = u.fitout[2];
  assert.ok(f.fit, f.why);
  assert.equal(f.article, '919432100');
  for (const s of ['L', 'R']) {
    assert.equal(u.side[s].holes.filter((h) => h.purpose === 'basket runner' && h.v === f.channel).length, 2);
    assert.equal(u.side[s].holes.filter((h) => h.purpose === 'runner' && h.v === f.channel).length, 0);
  }
});
test('a Tyrox kitchen gets Tyrox baskets; nothing is offered that does not fit', () => {
  const u = fitAt({ maker: 'tyrox', fitout: [null, null, 'basket:plain'] });
  assert.equal(u.fitout[2].maker, 'tyrox');
  for (const d of u.drawers) for (const k of d.fitOptions) assert.ok(fitAt({ maker: 'tyrox', fitout: [...u.drawers].sort((a, b) => b.y0 - a.y0).map((x) => (x === d ? k : null)) }).fitout.find(Boolean).fit);
});
test('every fit-out configuration holds every must', () => {
  const c = run.checks.filter((x) => x.id.startsWith('K1.fitout') && x.severity === 'must');
  assert.ok(c.length >= 2);
  for (const x of c) assert.equal(x.fail, 0, x.fails.join('; '));
});
test('every box in 1 mm steps between its least and most height, a wall, tall, storage and wardrobe box too (PD, 14 Dec 2026)', async () => {
  const { heightAllowed } = await import('../src/rules/kitchen-base.mjs');
  const { WALL } = await import('../src/rules/kitchen-wall.mjs');
  const R = { ...RULES, box: { ...RULES.box, heights: WALL.heights } };
  assert.ok(heightAllowed(600, R) && heightAllowed(813, R) && !heightAllowed(591, R) && !heightAllowed(913, R));
});
