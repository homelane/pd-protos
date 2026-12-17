// Loop WI: the wardrobe internals, their own layer over a bare W2 box; composed from a purpose, or set bay by bay
import test from 'node:test';
import assert from 'node:assert/strict';
import { configs, build, check, refusals, grammar } from '../src/loops/wi.mjs';
import { build as box } from '../src/loops/w2.mjs';
import * as W3 from '../src/loops/w3.mjs';
import { layInternals, compose, layPurpose, specFits, plansFor, baysOf } from '../src/internals.mjs';
import { PURPOSES, FIT, LIFTS, specOf } from '../src/rules/internals.mjs';

const C = (o = {}) => ({ layout: '(S|S)', opening: 'Handle', maker: 'hettich', H: 2000, W: 900, D: 560, hand: 'L', ...o });
const musts = (m) => check(m).filter((r) => !r.ok && r.severity === 'must').map((r) => `${r.id}: ${r.what}`);

test('every WI configuration holds every must', () => {
  for (const c of configs()) assert.deepEqual(musts(build(c)), [], JSON.stringify(c));
});
test('the internals leave the box as it was: its own parts and holes untouched', () => {
  const u = box(C()), before = JSON.stringify(u);
  layInternals(u, ['hang', 'drawers']); layPurpose(u, 'locker'); compose(u, 'his-hers'); assert.equal(JSON.stringify(u), before);
});
test("a hanging bay: a top shelf, the rail 50 under it with a shirt's drop, shelves under", () => {
  const m = build(C({ layout: 'S', W: 600, plans: ['hang'] }));
  const [top, hang, sh] = m.internals.bays[0].zones;
  assert.equal(top.kind, 'top'); assert.ok(hang.drop >= 900 && hang.reach <= 1850); assert.ok(sh.shelves >= 1);
  assert.equal(m.side.L.holes.filter((h) => h.purpose === 'rail bracket').length, 2);
});
test("two bays share a divider; internal drawers ride on packers on the maker's runners", () => {
  const m = build(C({ maker: 'hafele', plans: ['long', 'drawers'] }));
  assert.ok(m.parts.some((p) => p.id === 'divider'));
  const d = m.internals.bays[1].zones.find((z) => z.kind === 'drawers'); assert.equal(d.drawers.length, 2); assert.ok(d.runner > 0);
  assert.equal(m.parts.filter((p) => p.role === 'packer').length, 2);
});
test('the grammar: a top half, 0 to 3 drawers, what is under them, and the split', () => {
  const G = grammar(); assert.ok(G.length > 300);
  for (const k of ['top', 'drawers', 'under', 'split']) assert.ok(new Set(G.map((s) => s[k])).size >= 3, k);
  // the split moves to give a half what it needs, and says so
  const m = build(C({ layout: 'S', W: 600, plans: [{ top: 'hang', drop: 'short', drawers: 1, under: 'shelves', split: 'bottom' }] })), b = m.internals.bays[0];
  assert.ok(b.fit); assert.ok(/the split at/.test(b.moved ?? ''), b.moved);
});
test('every purpose composes a bay spec per bay and holds its musts where the box takes it', () => {
  const u = box(C({ H: 2128, W: 1200 }));
  for (const k of Object.keys(PURPOSES)) {
    const c = compose(u, k); if (c.refused) { assert.equal(k, 'double-hang', `${k}: ${c.refused}`); continue; }
    const m = build(C({ H: 2128, W: 1200, purpose: k })); assert.deepEqual(musts(m), [], k);
    assert.ok(c.held.filter((h) => h.must).every((h) => h.held), k);
  }
});
test('his and hers: a bay each where the box takes a divider; one bay in a single door, and why', () => {
  const two = compose(box(C()), 'his-hers'); assert.equal(two.specs.length, 2); assert.ok(two.specs.some((s) => s.drop === 'long'));
  const one = compose(box(C({ layout: 'S', W: 600 })), 'his-hers'); assert.equal(one.specs.length, 1);
  assert.ok(one.why.some((w) => /one bay: a divider needs a box at least 800 wide/.test(w)), one.why.join(' | '));
});
test("a child's wardrobe: the rail within the child's reach, the shelves up high", () => {
  const m = build(C({ layout: 'S', W: 600, purpose: 'child' })), z = m.internals.bays[0].zones;
  const rail = z.find((x) => x.kind === 'hang'); assert.equal(rail.dropKind, 'child'); assert.ok(rail.reach <= 1200, `${rail.reach}`);
  assert.equal(z[0].kind, 'shelves');
});
test('linen: deep drawers for quilts, shelves for sheets, no hanging', () => {
  const m = build(C({ layout: 'S', W: 600, purpose: 'linen' })), z = m.internals.bays.flatMap((b) => b.zones);
  assert.ok(z.some((x) => x.kind === 'drawers' && x.deep && x.drawers.length === 2)); assert.ok(!z.some((x) => x.kind === 'hang'));
});
test("the trouser holder takes Hettich's numbers; a sliding wardrobe's box is too shallow for it, by rule", () => {
  const m = build(C({ layout: 'S', W: 600, purpose: 'accessories' })), z = m.internals.bays.flatMap((b) => b.zones).find((x) => x.kind === 'pullouts');
  assert.ok(z.trouser && z.inside >= FIT.trouser.minInsideW && z.deep >= FIT.trouser.minInsideD);
  assert.equal(m.side.L.holes.filter((h) => h.purpose === 'trouser holder').length, 3);
  const sc = W3.configs()[0], u = W3.build(sc).boxes[0].u;
  assert.ok(!specFits(u, { top: 'shelves', under: 'pullouts' }).ok); assert.ok(/510 deep/.test(compose(u, 'accessories').refused ?? ''));
});
test("the pull-down lift, the customer's choice: Häfele's in its bands on the rear row, Hettich's Duo Lift on the front row", () => {
  // Häfele: its width bands, each arm's bracket in the rear row on the grid
  const u = box(C({ layout: 'S', W: 600, H: 2128 })), s = { top: 'lift', lift: 'hafele', under: 'shelves' };
  assert.ok(specFits(u, s).ok); const m = build(C({ layout: 'S', W: 600, H: 2128, plans: [s] }));
  const br = m.side.L.holes.filter((h) => h.purpose === 'lift bracket'); assert.equal(br.length, 2); assert.ok(br.every((h) => h.u === m.rows.at(-1) && m.lines.includes(h.v)));
  assert.ok(!specFits(box(C({ layout: 'S', W: 450 })), s).ok); // 418 inside: under Häfele's 440
  // Hettich Duo Lift 15: 750 to 1,150 inside, its housing's holes on the front row clear of the hinge plates', 530 under the top
  const h = { top: 'lift', lift: 'hettich', under: 'shelves' };
  assert.ok(!specFits(u, h).ok); // 568 inside: under Hettich's 750
  const m2 = build(C({ layout: 'S', W: 800, H: 2128, plans: [h] })), z = m2.internals.bays[0].zones.find((x) => x.kind === 'lift');
  assert.ok(z.ok && z.maker === 'hettich');
  const hh = m2.side.L.holes.filter((x) => x.purpose === 'lift bracket'); assert.equal(hh.length, 2);
  assert.ok(hh.every((x) => x.u === m2.rows[0] && m2.lines.includes(x.v) && m2.side.L.holes.filter((p) => p.purpose === 'hinge plate').every((p) => Math.abs(p.v - x.v) >= 12)));
  const housing = m2.internals.parts.find((p) => p.cad); assert.equal(housing.cad.id, LIFTS.hettich.cad);
  // a brief with a lift: Hettich's by default, Häfele's where Hettich's won't go, and the reason said
  const two = compose(box(C({ W: 1000 })), 'double-hang'); assert.ok(!two.refused);
  assert.equal(two.specs.find((x) => x.top === 'lift').lift, 'hafele'); assert.ok(two.why.some((w) => /Häfele Dresscode lift, not Hettich Duo Lift 15/.test(w)));
});
test('the stacks: mostly shelves, no drawers or fittings', () => {
  for (const k of ['stack', 'stack-hang', 'stack-long']) assert.ok(PURPOSES[k].value);
  for (const [W, layout] of [[600, 'S'], [900, '(S|S)'], [1200, '(S|S)']]) {
    const c = compose(box(C({ layout, W })), 'stack'); assert.ok(!c.refused); assert.ok(c.specs.every((s) => s.top === 'shelves' && !s.drawers && s.under === 'shelves'));
    const h = compose(box(C({ layout, W })), 'stack-hang'); assert.ok(!h.refused, h.refused); assert.ok(h.specs.every((s) => !s.drawers && !['deep', 'pullouts', 'safe'].includes(s.under) && s.top !== 'lift'));
  }
});
test('the safe stands on a fixed panel, bolted through it; a locked drawer has its cam lock', () => {
  const m = build(C({ layout: 'S', W: 600, purpose: 'locker' })), int = m.internals;
  const sz = int.bays[0].zones.find((z) => z.kind === 'safe'); assert.ok(sz.safe.on && sz.safe.onRole !== 'adjustable shelf');
  assert.equal(int.holes.filter((h) => h.purpose === 'safe bolt' && h.on === sz.safe.on).length, 4);
  assert.equal(int.holes.filter((h) => h.purpose === 'cam lock').length, 1);
});
test('a bay composed from a purpose can still be set by hand', () => {
  const u = box(C()), m = layPurpose(u, 'everyday', { 1: { top: 'shelves', drawers: 3, under: 'deep' } });
  assert.deepEqual(m.overridden, [1]); assert.equal(m.specs[1].drawers, 3); assert.equal(m.specs[1].under, 'deep');
});
test('a box too short, narrow or shallow refuses by rule, and the reason is listed', () => {
  const r = Object.keys(refusals()).join('\n');
  assert.match(r, /long-hang: it can't hold coats, dresses and saris \(a shirt's 900 drop/);
  assert.match(r, /deep inside, under the 500 a hanger or a drawer needs/);
  assert.match(r, /the lift comes for inside widths/);
});
test("the named bay specs W3's page offers still lay", () => {
  const sc = W3.configs()[0], u = W3.build(sc).boxes[0].u;
  assert.ok(plansFor(u).includes('hang')); assert.ok(layInternals(u, ['hang']).bays[0].fit);
  assert.equal(specOf('hang').top, 'hang'); assert.equal(baysOf(u).length, 1);
});
