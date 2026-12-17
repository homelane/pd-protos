// The authority ladder, the quota rule and the effective limit (discount system step 3, 10 Nov 2026).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MARKET_RATES } from '@v2/geometry';
import { cleanLadder, cleanQuota, cleanSchedule, effectiveLimit, floorRoom, ladderProblems, ladderStart, periodBefore, periodOf, quotaStart, standardDiscount, versionFromCard } from '../src/index.ts';

const v = versionFromCard(MARKET_RATES);
// made-up bands in this public copy; the real schedule is in the price version
const sched = cleanSchedule({ bands: { modular: [{ from: 0, pct: 0.1 }, { from: 300000, pct: 0.2 }] } });
const F = (v.policy.classes.modular as { margin: { floor: number } }).margin.floor;
const ladder = cleanLadder(ladderStart());

test('a ladder has a row for each approver level and authority never falls as you go up', () => {
  assert.throws(() => cleanLadder({ levels: { '2': { pct: 0.02 }, '3': { pct: 0.04 } } }), /needs a row for level 4/);
  assert.throws(() => cleanLadder({ levels: { '2': { pct: 0.05, rs: null }, '3': { pct: 0.04, rs: null }, '4': { pct: 0.06, rs: null } } }), /level 3 has 4%, level 2 has 5%/);
  assert.throws(() => cleanLadder({ levels: { '2': { pct: 0.02, rs: 50000 }, '3': { pct: 0.04, rs: 40000 }, '4': { pct: 0.06, rs: null } } }), /level 3 has ₹40000, level 2 has ₹50000/);
  assert.throws(() => cleanLadder({ levels: { '2': { pct: 0.02, rs: null }, '3': { pct: 0.04, rs: 90000 }, '4': { pct: 0.06, rs: 90000 } } }), /rupee cap and level 2 has none/);
  assert.throws(() => cleanLadder({ ...ladderStart(), floor_override: [1] }), /levels 2, 3 or 4/);
  assert.throws(() => cleanLadder({ levels: { '2': { pct: 2, rs: null }, '3': { pct: 0.04 }, '4': { pct: 0.06 } } }), /fraction from 0 to 0.6/);
  assert.deepEqual(ladder.floor_override, [], 'no level goes under a floor to start');
});

test('a quota rule names its period and what each level holds', () => {
  assert.throws(() => cleanQuota({ ...quotaStart(), period: 'week' }), /month or quarter/);
  assert.throws(() => cleanQuota({ ...quotaStart(), per_level: { '1': 1, '2': -5, '3': 1, '4': 1 } }), /0 rupees or more/);
  const q = cleanQuota(quotaStart());
  assert.equal(q.per_level['2'], 50000);
  assert.equal(q.rollover, false);
});

test('periods are named by month or quarter, and the one before wraps the year', () => {
  assert.equal(periodOf('2026-11-10T09:00:00Z', 'month'), '2026-11');
  assert.equal(periodOf('2026-11-10T09:00:00Z', 'quarter'), '2026-Q4');
  assert.equal(periodBefore('2026-01', 'month'), '2025-12');
  assert.equal(periodBefore('2026-Q1', 'quarter'), '2025-Q4');
});

test('a person\'s own cap is never above their layer\'s', () => {
  const m = (id: string, level: number, cap_pct: number | null, cap_rs: number | null) => ({ id, name: id, level, cap_pct, cap_rs, state: 'active' });
  assert.deepEqual(ladderProblems(ladder, [m('a', 2, 2, 25000), m('b', 3, null, null)]), []);
  const why = ladderProblems(ladder, [m('a', 2, 3, null), m('b', 3, null, 70000), { ...m('c', 2, 90, null), state: 'off' }]).map((p) => p.why);
  assert.equal(why.length, 2, 'a switched-off member is not counted');
  assert.match(why[0], /a's cap of 3% is above their level's 2%/);
  assert.match(why[1], /b's cap of ₹70000 is above their level's ₹60000/);
});

test('the effective limit is the lowest of the layer, the person, the floor and the quota, and says which', () => {
  const quote = standardDiscount(sched, v.policy, [{ id: 'a', class: 'modular', mrp: 500000, cost: (500000 * 0.6 * (1 - F)) / 1.18 }]);
  // ₹5L at the ₹3L band: 20% given; this cost leaves 40% of room before the floor, so 20 points (₹1,00,000) past what is given
  const room = floorRoom(quote);
  assert.deepEqual([room.rs, room.unchecked], [100000, false]);
  const m2 = effectiveLimit({ ladder, level: 2, person: { cap_pct: null, cap_rs: null }, quote });
  assert.equal(m2.parts.level_pct, 10000, '2% of ₹5L');
  assert.equal(m2.rs, 10000);
  assert.equal(m2.binding, 'level_pct');
  // a person's own cap lowers it
  const own = effectiveLimit({ ladder, level: 2, person: { cap_pct: 1, cap_rs: null }, quote });
  assert.equal(own.rs, 5000);
  assert.equal(own.binding, 'person_pct');
  // a rupee cap lowers it past the percent
  const rs = effectiveLimit({ ladder, level: 3, person: { cap_pct: null, cap_rs: null }, quote });
  assert.equal(rs.parts.level_pct, 20000);
  assert.equal(rs.rs, 20000);
  // the quota left lowers it
  const q = effectiveLimit({ ladder, level: 4, person: { cap_pct: null, cap_rs: null }, quote, quota_left: 1200 });
  assert.equal(q.rs, 1200);
  assert.equal(q.binding, 'quota');
  assert.equal(q.pct, 0.0024);
  // zero quota: nothing alone
  assert.equal(effectiveLimit({ ladder, level: 4, quote, quota_left: 0 }).rs, 0);
});

test('the floor lowers it, unless the level may override; a line with no cost leaves it unchecked', () => {
  // a line with almost no room: cost so high that the floor sits at the standard discount already
  const tight = standardDiscount(sched, v.policy, [{ class: 'modular', mrp: 500000, cost: (0.75 * 500000 * (1 - F)) / 1.18 }]);
  assert.equal(tight.lines[0].headroom, 0.25, 'room before the floor is 25%');
  assert.equal(tight.lines[0].applied, 0.2);
  const l = effectiveLimit({ ladder, level: 4, quote: tight });
  assert.equal(l.parts.floor, 25000, '5% of room left past the 20% given, on ₹5L');
  assert.equal(l.rs, 25000, 'the level\'s 6% (₹30k) is above the room, so the floor binds');
  assert.equal(l.binding, 'floor');
  const over = effectiveLimit({ ladder, level: 4, quote: tight, override: true });
  assert.equal(over.parts.floor, null);
  assert.equal(over.rs, 30000);
  const none = standardDiscount(sched, v.policy, [{ class: 'modular', mrp: 500000 }]);
  assert.equal(effectiveLimit({ ladder, level: 2, quote: none }).unchecked, true);
});
