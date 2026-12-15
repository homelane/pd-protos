// The work-mix model: which programme a quote needs, and what in its mix decides that.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyQuote } from '../src/classify/classify.js';
import { makePlan } from '../src/schedule/plan.js';
import { TL_TO_ROSTER } from '../src/roster/map.js';
import { add, toDay, toIso } from '../src/schedule/calendar.js';

const data = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const rulebook = JSON.parse(readFileSync(join(data, 'rulebook.json'), 'utf8'));
const defaults = JSON.parse(readFileSync(join(data, 'assumptions.default.json'), 'utf8'));
const seed = (uuid) => JSON.parse(readFileSync(join(data, 'seed', 'quotes', `${uuid}.json`), 'utf8'));
const withValues = (changes = {}) => ({ ...defaults, values: Object.fromEntries(Object.entries(defaults.values).map(([k, x]) => [k, k in changes ? { ...x, value: changes[k] } : x])) });

const Q = { flow: 'a36bcf36-5ba3-4d08-9e8d-afa866a4a852', pras: 'b020117c-0acd-453c-9e3f-cf92a6c80d16', pdA: 'f3dc569a-e607-413c-ad77-35b5f665acec', pdB: '86470839-4481-4845-b36a-1a6a4dae96c5' };
const plan = (uuid, o = {}) => makePlan({ quote: seed(uuid), rulebook, assumptions: withValues(o.values), today: '2026-10-14', ...o.args, overrides: o.overrides });
const task = (p, id) => p.tasks.find((t) => t.id === id);
const gap = (p, a, b) => toDay(task(p, b).earliest) - toDay(task(p, a).earliest);

// Every line outside the fitted (modular) section left out: a purely modular home.
const modularOnly = (uuid) => {
  const lines = classifyQuote(seed(uuid), rulebook, { assumptions: defaults }).lines.filter((l) => l.section !== 'fitted');
  return { items: Object.fromEntries(lines.map((l) => [l.id, { excluded: true }])) };
};

test('programme: the smallest of 45 / 55 / 75 that covers the work plus its risk', () => {
  for (const uuid of Object.values(Q)) {
    const { programme: p } = plan(uuid);
    assert.equal(p.required, p.natural + p.risk.days);
    assert.ok(p.risk.items.some((i) => i.id === 'snags' && i.days === 3), 'a snag-order allowance is always held back');
    if (p.exception) { assert.equal(p.bucket, null); assert.ok(p.required > 75); assert.equal(p.days, Math.ceil(p.required)); continue; }
    assert.ok(p.required <= p.bucket, `${uuid}: ${p.required} does not fit ${p.bucket}`);
    const smaller = p.buckets.filter((b) => b < p.bucket);
    assert.ok(smaller.every((b) => p.required > b), `${uuid}: a smaller programme fits`);
  }
});

test('programme: a purely modular home gets the short programme; custom work and many crews lengthen it', () => {
  const modular = plan(Q.flow, { overrides: modularOnly(Q.flow) }).programme;
  assert.equal(modular.bucket, 45);
  assert.equal(modular.mix.outside, 0);
  const mixed = plan(Q.flow).programme;
  assert.ok(mixed.required > modular.required, 'extra trades add time');
  assert.ok(mixed.mix.outside >= 3);
  const custom = plan(Q.pdB).programme;
  assert.equal(custom.exception, true);
  assert.ok(custom.mix.custom.site.count > 0 && custom.mix.custom.factory.count > 0);
});

test('programme: value is not a driver; the same work at ten times the price gets the same programme', () => {
  const q = seed(Q.flow);
  const rich = JSON.parse(JSON.stringify(q));
  for (const r of rich.rooms) for (const s of r.sections) for (const g of s.groups) for (const i of g.items) i.price *= 10;
  rich.woodwork = { ...rich.woodwork, payable: 1, gross: 1 }; // keep the ₹15 lakh rule out of it; it only moves the T&C tier
  const a = makePlan({ quote: q, rulebook, assumptions: defaults, today: '2026-10-14' });
  const b = makePlan({ quote: rich, rulebook, assumptions: defaults, today: '2026-10-14' });
  assert.equal(b.programme.days, a.programme.days);
  assert.equal(b.programme.natural, a.programme.natural);
});

test('programme: the programme runs from All-Set-Go to handover, and the plan holds to it', () => {
  for (const uuid of Object.values(Q)) {
    const p = plan(uuid);
    const days = gap(p, 'r2p', 'handover');
    assert.ok(days >= p.programme.days, `${uuid}: handover ${days} days after All-Set-Go, programme ${p.programme.days}`);
    assert.ok(days <= p.programme.days + 1, `${uuid}: ${days} vs ${p.programme.days}`); // a Sunday can push it by a day
    assert.equal(p.windowBinding, true);
  }
  // on task durations alone it is the natural length (give or take the Sundays that fall differently from the programme's reference week)
  const op = plan(Q.flow, { values: { planBasis: 'operational' } });
  assert.ok(Math.abs(gap(op, 'r2p', 'handover') - op.programme.natural) <= 2);
});

test('handover: QC and handover take a day each, and move-in follows by the buffer', () => {
  const p = plan(Q.flow, { values: { planBasis: 'operational' } });
  const day = (id) => toDay(task(p, id).earliest);
  assert.equal(day('iqc'), add(day('install_complete'), 1, 'site'));
  assert.equal(day('handover'), add(day('iqc'), 1, 'site'));
  assert.equal(day('move_in'), day('handover') + 3);
});

test('exceptions: more than 75 days is flagged, with its own estimate', () => {
  const p = plan(Q.pdB);
  assert.equal(p.programme.exception, true);
  assert.equal(p.window.estimate, true);
  assert.ok(p.programme.days > 75);
  assert.ok(gap(p, 'r2p', 'handover') >= p.programme.days);
  assert.ok(p.programme.levers.find((l) => l.team === 'custom').daysSaved > 20);
});

test('crews: every hand-off between two crews costs a site day; more outside crews mean more risk', () => {
  const tight = plan(Q.pras, { values: { handoffGap: 0, planBasis: 'operational' } }).programme;
  const loose = plan(Q.pras, { values: { handoffGap: 1, planBasis: 'operational' } }).programme;
  assert.ok(loose.natural > tight.natural);
  const few = plan(Q.pras, { overrides: { items: Object.fromEntries(classifyQuote(seed(Q.pras), rulebook, { assumptions: defaults }).lines.filter((l) => ['electrical', 'false_ceiling', 'countertop'].includes(l.kind)).map((l) => [l.id, { excluded: true }])) } }).programme;
  assert.ok(few.mix.outside < loose.mix.outside);
  assert.ok(few.risk.days < loose.risk.days);
});

test('custom work: partitions are made in a factory, panelling is built on site, and a line can be moved', () => {
  const c = classifyQuote(seed(Q.pdB), rulebook, { assumptions: defaults });
  const by = (re) => c.lines.find((l) => re.test(l.name));
  assert.equal(by(/Other Wall Partitions/).where, 'factory');
  assert.equal(by(/MDF Beading/).where, 'site');
  assert.equal(by(/Pelmet/).where, 'site');
  assert.equal(by(/Other Carpentry/).whereBy, 'default');
  assert.ok(by(/Other Carpentry/).flags.includes('where_check'));
  const moved = classifyQuote(seed(Q.pdB), rulebook, { assumptions: defaults, overrides: { items: { [by(/Other Wall Partitions/).id]: { where: 'site' } } } });
  assert.equal(moved.profile.custom.factory.count, 0);
  assert.equal(moved.profile.custom.site.count, c.profile.custom.site.count + 1);
  // factory-made custom items are made in parallel and fitted; site-built work is a serial block after the modular work
  const p = plan(Q.pdB);
  assert.ok(task(p, 'vendor_custom') && task(p, 'custom_install') && task(p, 'custom_site'));
  assert.ok(toDay(task(p, 'custom_site').earliest) > toDay(task(p, 'custom_install').earliest));
  assert.ok(toDay(task(p, 'painting').earliest) > toDay(task(p, 'custom_site').earliest));
  const onlySite = plan(Q.pdB, { overrides: { items: { [by(/Other Wall Partitions/).id]: { where: 'site' } } } });
  assert.equal(task(onlySite, 'vendor_custom'), undefined);
});

test('contract: the quote\'s own T&C is set beside the computed programme', () => {
  const b = plan(Q.flow).programme.contract;
  assert.equal(b.tier, 'B'); assert.equal(b.days, 55); assert.equal(b.status, 'covered');
  assert.equal(plan(Q.pdB).programme.contract.status, 'no_guarantee');
  const squeezed = plan(Q.flow, { values: { windowB: 30 } }).programme.contract;
  assert.equal(squeezed.status, 'will_miss');
  assert.ok(squeezed.exposureDays > 0 && squeezed.exposure === squeezed.exposureDays * 1000);
});

test('site: nothing that needs the keys is planned before possession; measurement waits only if it must', () => {
  const free = plan(Q.pras, { args: { moveIn: '2027-06-01' } });
  const held = plan(Q.pras, { args: { moveIn: '2027-06-01' }, overrides: { site: { possession: '2027-01-10' } } });
  for (const id of ['masking', 'delivery', 'electrical']) assert.ok(task(held, id).earliest >= '2027-01-10', `${id} before possession`);
  assert.equal(task(held, 'measurement').earliest, task(free, 'measurement').earliest);
  // the keys move dates, not the programme: it is worked out from the work alone
  assert.equal(held.programme.natural, free.programme.natural);
  assert.equal(held.programme.days, free.programme.days);
  // with no site services in the quote, delivery still follows the keys: it comes after masking, which waits for them
  const bare = plan(Q.flow, { overrides: { ...modularOnly(Q.flow), site: { possession: '2027-05-03' } } });
  assert.equal(task(bare, 'electrical'), undefined);
  assert.ok(task(bare, 'delivery').earliest >= '2027-05-03');
  const noMeasure = plan(Q.pras, { overrides: { site: { possession: '2027-01-10', measurementAllowed: false } } });
  assert.ok(task(noMeasure, 'measurement').earliest >= '2027-01-10');
  assert.equal(task(noMeasure, 'measurement').earliestReason.startsWith('Not before'), true);
});

test('snag orders: the programme holds float for one; a what-if shows whether it absorbs it or slips', () => {
  const base = plan(Q.pras);
  const snag = plan(Q.pras, { overrides: { snagOrders: true } });
  assert.equal(snag.programme.days, base.programme.days);
  assert.ok(task(snag, 'snag_orders'));
  assert.ok(toDay(task(snag, 'ready_handover').earliest) >= toDay(task(snag, 'iqc').earliest) + 7); // PD, 15 Oct 2026: 7 days at most
  assert.equal(task(snag, 'handover').earliest, task(base, 'handover').earliest); // absorbed by the programme's float
  // a part that takes a month to arrive is more than the float: handover slips, the promise does not change
  const slow = { values: { snagOrderDays: 30, snagOrderChance: 0 } };
  const late = plan(Q.pras, { ...slow, overrides: { snagOrders: true } });
  const none = plan(Q.pras, slow);
  assert.equal(late.programme.days, none.programme.days);
  assert.ok(toDay(task(late, 'handover').earliest) > toDay(task(none, 'handover').earliest));
});

// PD, 15 Oct 2026: installation takes a week at most, services happen alongside it, a replacement part adds at most 7
// days, and the work at site runs straight through to handover.
const siteDays = (p, a, b) => { let n = 0; for (let d = toDay(task(p, a).earliest); d < toDay(task(p, b).earliest); d++) if (new Date(d * 86400000).getUTCDay() !== 0) n++; return n; };

test('installation week: material at site to everything installed in a week at most, then QC and handover a day each', () => {
  for (const uuid of [Q.flow, Q.pras]) {
    const p = plan(uuid);
    assert.ok(siteDays(p, 'delivery', 'install_complete') <= 6, `${uuid}: ${siteDays(p, 'delivery', 'install_complete')} site days to install`);
    assert.equal(task(p, 'iqc').earliest, toIso(add(toDay(task(p, 'install_complete').earliest), 1, 'site')));
    assert.equal(task(p, 'handover').earliest, toIso(add(toDay(task(p, 'iqc').earliest), 1, 'site')));
    // the programme still sets the handover: dispatch is timed for it, so nothing waits after QC
    assert.ok(gap(p, 'r2p', 'handover') >= p.programme.days);
    assert.ok(gap(p, 'r2p', 'handover') <= p.programme.days + 1);
    assert.ok(task(p, 'dispatch').earliestReason.startsWith('Timed so installation'), task(p, 'dispatch').earliestReason);
  }
  // a big home in sequence would take longer: the week still holds (more hands on site)
  const slow = plan(Q.pras, { values: { installPerRoom: 2 } });
  assert.ok(siteDays(slow, 'delivery', 'install_complete') <= 6);
});

test('replacement parts: found at unpacking, fitted within 7 days; installation waits for them, QC and handover follow', () => {
  const booked = plan(Q.pras);
  const at = (id) => task(booked, id).earliest;
  const actuals = { booking: at('booking'), r2p: at('r2p'), dispatch: at('dispatch'), delivery: at('delivery'), segregation: at('segregation') };
  const today = at('segregation');
  const clean = plan(Q.pras, { args: { actuals, today } });
  const short = plan(Q.pras, { args: { actuals, today, replacement: { found: at('delivery'), fitted: null } } });
  const fitted = toDay(task(short, 'replacement').earliest);
  assert.equal(fitted, toDay(at('delivery')) + 7);
  assert.ok(toDay(task(short, 'install_complete').earliest) >= fitted);
  assert.ok(toDay(task(short, 'install_complete').earliest) - toDay(task(clean, 'install_complete').earliest) <= 7, 'adds 7 days at most');
  assert.equal(task(short, 'iqc').earliest, toIso(add(toDay(task(short, 'install_complete').earliest), 1, 'site')));
  // once the furniture has left the factory, nothing holds the handover back to the programme
  assert.equal(task(clean, 'handover').earliest, toIso(add(toDay(task(clean, 'iqc').earliest), 1, 'site')));
  // a part already fitted is a date done
  const done = plan(Q.pras, { args: { actuals, today, replacement: { found: at('delivery'), fitted: at('segregation') } } });
  assert.equal(task(done, 'replacement').done, true);
});

test('journeys: before booking, booking to All-Set-Go, All-Set-Go to handover; each re-anchors on what is done', () => {
  const fresh = plan(Q.pras, { args: { moveIn: '2027-03-01' } });
  assert.deepEqual(fresh.journeys.map((j) => [j.id, j.status]), [['pre_ob', 'active'], ['ob_to_r2p', 'next'], ['r2p_to_handover', 'next']]);
  assert.equal(fresh.journeys[0].latest, task(fresh, 'booking').latest);
  const booked = plan(Q.pras, { args: { moveIn: '2027-03-01', actuals: { booking: '2026-10-10' } } });
  assert.deepEqual(booked.journeys.map((j) => j.status), ['done', 'active', 'next']);
  const live = plan(Q.pras, { args: { moveIn: '2027-03-01', actuals: { booking: '2026-10-01', measurement: '2026-10-05', space_planning: '2026-10-08', design_final: '2026-10-12', design_payment: '2026-10-13', masking: '2026-10-14', final_qc: '2026-10-14', scope_approval: '2026-10-14', r2p: '2026-10-14' } } });
  assert.deepEqual(live.journeys.map((j) => j.status), ['done', 'done', 'active']);
  const j = live.journeys[2];
  assert.equal(j.committed, true);
  assert.ok(j.committedTo >= toIso(add(toDay('2026-10-14'), j.days, 'cal')));
  assert.equal(j.slipDays, toDay(task(live, 'handover').earliest) - toDay(j.committedTo));
});

test('design time grows with what there is to design, within the SOP range', () => {
  const small = plan(Q.flow); const big = plan(Q.pras);
  assert.ok(big.programme.mix.fittedRooms > small.programme.mix.fittedRooms);
  assert.ok(gap(big, 'measurement', 'design_final') > gap(small, 'measurement', 'design_final'));
  const capped = plan(Q.pras, { values: { designMax: 8 } });
  assert.ok(gap(capped, 'measurement', 'design_final') <= 8 + 2); // the Sunday after a Saturday measurement
});

test('roster: every task Roster maps is still in the plan', () => {
  for (const uuid of Object.values(Q)) {
    const ids = new Set(plan(uuid).tasks.map((t) => t.id));
    for (const id of Object.keys(TL_TO_ROSTER)) assert.ok(ids.has(id), `${uuid} lacks ${id}`);
  }
});
