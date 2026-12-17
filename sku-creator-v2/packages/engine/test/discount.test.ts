// The standard discount (10 Nov 2026): bands by quote value, lowered where a line's own headroom is smaller.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MARKET_RATES } from '@v2/geometry';
import { bandAt, classHeadroom, cleanSchedule, lineHeadroom, scheduleFromOffer, scheduleProblems, standardDiscount, versionFromCard } from '../src/index.ts';

const v = versionFromCard(MARKET_RATES);
// made-up bands in this public copy; the real schedule is in the price version
const sched = cleanSchedule({ bands: { modular: [{ from: 300000, pct: 0.2 }, { from: 0, pct: 0.1 }, { from: 1000000, pct: 0.3 }], '*': [{ from: 0, pct: 0.05 }] } });
const M = v.policy.classes.modular as { discount: { min: number; max: number }; margin: { floor: number } };

test('a schedule is made whole: bands sorted, the first at 0, no discount past the most', () => {
  assert.deepEqual(sched.bands.modular.map((b) => b.from), [0, 300000, 1000000]);
  assert.throws(() => cleanSchedule({ bands: { modular: [{ from: 1000, pct: 0.1 }] } }), /first band starts at 0/);
  assert.throws(() => cleanSchedule({ bands: { modular: [{ from: 0, pct: 25 }] } }), /0 to 60%/);
  assert.throws(() => cleanSchedule({ bands: { modular: [{ from: 0, pct: 0.1 }, { from: 0, pct: 0.2 }] } }), /two bands start/);
  assert.throws(() => cleanSchedule({ bands: {} }), /at least one class/);
});

test('the band is the last that has begun; a class without bands takes the star row', () => {
  const b = sched.bands.modular;
  assert.equal(bandAt(b, 0), 0.1);
  assert.equal(bandAt(b, 299999), 0.1);
  assert.equal(bandAt(b, 300000), 0.2);
  assert.equal(bandAt(b, 5_000_000), 0.3);
  const d = standardDiscount(sched, v.policy, [{ class: 'furniture', mrp: 100000 }]);
  assert.equal(d.lines[0].scheduled, 0.05, 'furniture has no bands of its own: the star row');
});

test('a larger quote earns a larger discount on the same line', () => {
  const small = standardDiscount(sched, v.policy, [{ class: 'modular', mrp: 250000 }]);
  const big = standardDiscount(sched, v.policy, [{ class: 'modular', mrp: 450000 }]);
  assert.equal(small.overall, 0.1);
  assert.equal(big.overall, 0.2);
  assert.equal(big.off, 90000);
});

test('headroom: each class holds its floor to a discount past its deepest band, as the class markup is built', () => {
  // the class policies are the price version's (not in this public copy): only their shape is checked here
  const H = classHeadroom(v.policy.classes.modular)!;
  assert.ok(H > M.discount.max - 1e-9 && H < 1, `${H}`);
  // a made-up floor of 40%: margin on net at d is 1 - cost*1.18/(mrp*(1-d)), the floor where 1 - d = cost*1.18/(mrp*0.6)
  assert.equal(lineHeadroom(100000, 30000, 0.4, 18), 0.41);
  assert.equal(lineHeadroom(100000, null, 0.4, 18), null, 'no cost: no headroom');
});

test('a line is lowered to its own headroom, and the quote says how many were', () => {
  // two modular lines on a ₹4.5L quote: the scheduled band fits the first, the second costs so much that it has 15% only
  const d = standardDiscount(sched, v.policy, [
    { id: 'a', class: 'modular', mrp: 300000, cost: 30000 },
    { id: 'b', class: 'modular', mrp: 150000, cost: (0.85 * 150000 * (1 - M.margin.floor)) / 1.18 },
  ]);
  assert.equal(d.value, 450000);
  assert.equal(d.lines[0].applied, 0.2);
  assert.equal(d.lines[0].capped, false);
  assert.ok(d.lines[1].capped);
  assert.equal(d.lines[1].applied, 0.15);
  assert.equal(d.capped, 1);
  assert.equal(d.overall, 0.1833);
});

test('a line with no cost takes the scheduled discount and says it is uncosted; no schedule: none', () => {
  const d = standardDiscount(sched, v.policy, [{ class: 'modular', mrp: 450000 }]);
  assert.equal(d.lines[0].applied, 0.2);
  assert.equal(d.lines[0].uncosted, true);
  const none = standardDiscount(undefined, v.policy, [{ class: 'modular', mrp: 450000 }]);
  assert.equal(none.overall, 0);
  assert.equal(none.scheduled, false);
});

test('problems: a larger quote that earns less, a class the version lacks, a band past the class\'s headroom', () => {
  assert.deepEqual(scheduleProblems(sched, v.policy), []);
  const H = (c: string) => +(classHeadroom(v.policy.classes[c] as never)! * 100).toFixed(1);
  const bad = cleanSchedule({ bands: { modular: [{ from: 0, pct: 0.3 }, { from: 300000, pct: 0.2 }, { from: 900000, pct: 0.59 }], flooring: [{ from: 0, pct: 0.1 }], appliances: [{ from: 0, pct: 0.59 }] } });
  const why = scheduleProblems(bad, v.policy).map((p) => `${p.class}@${p.from}: ${p.why}`);
  assert.ok(why.some((w) => /modular@300000: a larger quote earns less/.test(w)), why.join('\n'));
  assert.ok(why.some((w) => w.startsWith(`modular@900000: 59% is past the ${H('modular')}%`)), why.join('\n'));
  assert.ok(why.some((w) => /flooring@0: the price version has no class flooring/.test(w)), why.join('\n'));
  assert.ok(why.some((w) => w.startsWith(`appliances@0: 59% is past the ${H('appliances')}%`)), why.join('\n'));
});

test('the starting schedule is the offer\'s own bands: its share under the order minimum, the class\'s default from it', () => {
  const s = scheduleFromOffer(v.policy);
  const offer = v.policy.order!.offer!, at = (c: string) => (v.policy.classes[c] as { discount: { min: number } }).discount.min;
  for (const c of ['modular', 'appliances']) assert.deepEqual(s.bands[c], [{ from: 0, pct: +(at(c) * offer.below).toFixed(4) }, { from: offer.min_order, pct: +at(c).toFixed(4) }]);
  assert.deepEqual(scheduleProblems(s, v.policy), [], 'it breaks no floor');
});
