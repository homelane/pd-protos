// loop FX: front types on every kitchen and storage unit, and the offer SpaceCraft reads
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOPS } from '../src/loop.mjs';
import { offerFor, applyFront, liftFor } from '../src/fronts.mjs';
import { classOf, classAllows, OFFER } from '../src/rules/fronts-offer.mjs';
import { offer } from '../src/fronts-api.mjs';

const first = (id, f = () => true) => LOOPS[id].configs().find(f);

test('a kitchen base unit is never offered anything with glass (PD, 11 Dec 2026)', () => {
  for (const id of ['K1', 'K2', 'K3', 'K4', 'K5', 'K6']) {
    const o = offerFor(id, LOOPS[id], first(id)), shown = o.types.filter((t) => !t.hidden).map((t) => t.finish);
    assert.ok(!shown.includes('alu') && !shown.includes('mirror'), `${id} shows ${shown}`);
  }
  assert.ok(!OFFER['kitchen-base'].types.some((k) => k === 'mirror' || k === 'alu'));
});

test('every other class takes every type, and a glass shutter layout takes the aluminium frame only', () => {
  for (const cls of ['kitchen-wall', 'kitchen-tall', 'loft', 'wardrobe', 'storage']) assert.ok(OFFER[cls].types.includes('alu') && OFFER[cls].types.includes('mirror'));
  assert.equal(classAllows('kitchen-wall', { finish: 'pu', glass: null }, 'A').ok, false);
  assert.equal(classAllows('kitchen-wall', { finish: 'alu', glass: 'frosted' }, '(A|A)').ok, true);
  assert.equal(classOf('W4'), 'storage');
});

test('a wall unit takes frosted glass; its doors get the frame hinge and nothing is drilled in the front', () => {
  const u = applyFront('K7', LOOPS.K7, first('K7', (c) => c.layout === 'S' && c.opening === 'Handle'), { finish: 'alu', glass: 'frosted' });
  assert.deepEqual(u.refused, []);
  assert.equal(u.finish.kind, 'frame');
  assert.ok(u.fronts.every((f) => !u.holes.some((h) => h.part === f.id && h.purpose === 'handle')));
});

test("a lift-up's fitting is re-picked for the front type's weight", () => {
  const c = first('K11', (x) => x.layout === 'T' && x.H === 400 && x.W >= 900);
  const lam = applyFront('K11', LOOPS.K11, c, { finish: 'laminate', glass: null }), alu = applyFront('K11', LOOPS.K11, c, { finish: 'alu', glass: 'clear' });
  assert.notEqual(alu.lift.kg, lam.lift.kg);
  for (const u of [lam, alu]) { assert.equal(u.lift.picked, 'for this front type'); assert.equal(u.lift.pf, Math.round(400 * u.lift.kg)); assert.ok(u.lift.pf >= u.lift.range[0] && u.lift.pf <= u.lift.range[1]); }
  assert.equal(liftFor('stay', 400, 50).name, null); // nothing carries 20,000
});

test("PD's calls: a glass L corner is two doors, a bi-fold lift-up folds on the frame's accessory; membrane on a wall G-profile only", () => {
  const L = first('K10', (c) => c.layout === 'L'), u = applyFront('K10', LOOPS.K10, L, { finish: 'alu', glass: 'clear' });
  assert.deepEqual(u.refused, []);
  assert.equal(u.doorsKind, 'split');
  assert.equal(u.holes.filter((h) => h.purpose === 'fold hinge').length, 0);
  assert.ok(u.holes.some((h) => h.side === 'B' && h.purpose === 'hinge plate'));
  assert.deepEqual(u.fronts.map((f) => f.closes), ['first', 'second']);
  assert.equal(applyFront('K10', LOOPS.K10, L, { finish: 'laminate', glass: null }).doorsKind, 'fold'); // a board L still folds
  const T = applyFront('K11', LOOPS.K11, first('K11', (c) => c.layout === 'TT'), { finish: 'alu', glass: 'frosted' });
  assert.deepEqual(T.refused, []);
  assert.equal(T.fold.drilled, false);
  const wall = applyFront('K7', LOOPS.K7, first('K7', (c) => c.layout === 'S' && c.opening === 'G-profile'), { finish: 'membrane', glass: null });
  const base = applyFront('K1', LOOPS.K1, first('K1', (c) => c.layout === 'S' && c.opening === 'G-profile'), { finish: 'membrane', glass: null });
  assert.deepEqual(wall.refused, []);
  assert.ok(base.refused.some((w) => /G-profile/.test(w)));
});

test("FX's sweep holds every must and the offer API answers for SpaceCraft", () => {
  const F = LOOPS.FX;
  for (const c of F.configs().filter((_, i) => i % 97 === 0)) {
    const bad = F.check(F.build(c)).filter((r) => r.severity === 'must' && !r.ok);
    assert.deepEqual(bad.map((r) => `${r.id}: ${r.what}`), [], F.configKey(c));
  }
  const o = offer({ loop: 'K1', layout: 'S', opening: 'Handle', W: '600' });
  assert.equal(o.cls, 'kitchen-base');
  assert.ok(o.types.length >= 5 && o.types.every((t) => t.offered));
  assert.throws(() => offer({ loop: 'K13' }));
});
