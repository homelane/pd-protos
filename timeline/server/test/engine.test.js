import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseQuotePdf } from '../src/parse/quotePdf.js';
import { classifyQuote } from '../src/classify/classify.js';
import { makePlan } from '../src/schedule/plan.js';
import { add, sub, toDay, toIso, weekday } from '../src/schedule/calendar.js';

const here = dirname(fileURLToPath(import.meta.url));
const data = join(here, '..', 'data');
const rulebook = JSON.parse(readFileSync(join(data, 'rulebook.json'), 'utf8'));
const assumptions = JSON.parse(readFileSync(join(data, 'assumptions.default.json'), 'utf8'));
const seed = (uuid) => JSON.parse(readFileSync(join(data, 'seed', 'quotes', `${uuid}.json`), 'utf8'));

const Q = {
  flow: 'a36bcf36-5ba3-4d08-9e8d-afa866a4a852',
  sampleB: 'b020117c-0acd-453c-9e3f-cf92a6c80d16',
  pdA: 'f3dc569a-e607-413c-ad77-35b5f665acec',
  pdB: '86470839-4481-4845-b36a-1a6a4dae96c5',
};

// ---------- parser (golden set: the four sample PDFs) ----------
const SAMPLES = join(process.env.HOME, 'Downloads', 'Homelane Quote Samples');
test('parser: every room reconciles to its printed total, on all sample PDFs', { skip: !existsSync(SAMPLES) && 'sample PDFs not on this machine' }, async () => {
  for (const f of readdirSync(SAMPLES).filter((x) => x.endsWith('.pdf'))) {
    const q = await parseQuotePdf(readFileSync(join(SAMPLES, f)), { fileName: f });
    const bad = q.checks.rooms.filter((r) => !r.ok);
    assert.deepEqual(bad, [], `${f}: rooms that don't reconcile`);
    assert.match(q.customerId, /^Ben-[A-Za-z]-\d+$/);
    assert.equal(q.summary.rooms.length, q.rooms.length, `${f}: room count vs page-2 summary`);
    assert.equal(q.payments.length, 4, `${f}: payment stages`);
  }
});

test('parser: seed quotes carry the header fields the app shows', () => {
  const q = seed(Q.pdB);
  assert.equal(q.customerId, 'Ben-T-3020000099');
  assert.equal(q.property.config, '3 BHK');
  assert.equal(q.property.city, 'Bengaluru');
  assert.ok(q.summary.finalQuoteValue > 0); // exact figure removed for the public copy
  assert.ok(q.woodwork.payable > 0); // exact figure removed for the public copy
  const walk = (i) => [...i.tags, ...(i.children || []).flatMap(walk)];
  const tags = q.rooms.flatMap((r) => r.sections.flatMap((s) => s.groups.flatMap((g) => g.items.flatMap(walk))));
  assert.equal(tags.filter((t) => t === 'soft_close').length, 143);
  assert.equal(tags.filter((t) => t === 'custom_service').length, 10);
});

// ---------- classifier ----------
test('classifier: sample quotes land in the tiers the T&C rules give', () => {
  const tier = (u) => classifyQuote(seed(u), rulebook, { assumptions }).tier;
  assert.equal(tier(Q.flow), 'B');        // lighting, wall cladding, loose furniture
  assert.equal(tier(Q.sampleB), 'B');  // lighting, hob + chimney, cladding, loose furniture
  assert.equal(tier(Q.pdA), 'C');         // custom carpentry + civil
  assert.equal(tier(Q.pdB), 'C');         // custom carpentry; woodwork over ₹15L
});

test('classifier: every B or C line gives a T&C reason; woodwork over ₹15L is a quote-level driver', () => {
  const c = classifyQuote(seed(Q.pdB), rulebook, { assumptions });
  for (const l of c.lines.filter((x) => x.tier !== 'A')) assert.ok(l.tc && l.label, `${l.name} has no reason`);
  assert.ok(c.drivers.some((d) => d.id === 'woodwork_over_15l'));
});

test('classifier: excluding the Type C lines drops the quote to B; a manual override lifts a line', () => {
  const base = classifyQuote(seed(Q.pdB), rulebook, { assumptions });
  const items = Object.fromEntries(base.lines.filter((l) => l.tier === 'C').map((l) => [l.id, { excluded: true }]));
  assert.equal(classifyQuote(seed(Q.pdB), rulebook, { assumptions, overrides: { items } }).tier, 'B');
  const flow = classifyQuote(seed(Q.flow), rulebook, { assumptions });
  const anyLine = flow.lines.find((l) => l.tier === 'A');
  const lifted = classifyQuote(seed(Q.flow), rulebook, { assumptions, overrides: { items: { [anyLine.id]: { tier: 'C' } } } });
  assert.equal(lifted.tier, 'C');
  assert.ok(lifted.lines.find((l) => l.id === anyLine.id).overridden);
});

// ---------- calendar ----------
test('calendar: site days skip Sundays; add and sub are inverses on work days', () => {
  const sat = toDay('2026-10-03');
  assert.equal(weekday(sat), 6);
  assert.equal(toIso(add(sat, 1, 'site')), '2026-10-05'); // Sat + 1 site day = Mon
  assert.equal(toIso(sub(toDay('2026-10-05'), 1, 'site')), '2026-10-03');
  assert.equal(toIso(add(sat, 1, 'cal')), '2026-10-04');
  for (let d = toDay('2026-10-01'); d < toDay('2026-10-20'); d++) {
    if (weekday(d) === 0) continue;
    assert.equal(sub(add(d, 5, 'site'), 5, 'site'), d);
  }
});

// ---------- scheduler ----------
const plan = (uuid, extra = {}) => makePlan({ quote: seed(uuid), rulebook, assumptions, today: '2026-09-29', ...extra });

test('scheduler: no site task falls on a Sunday', () => {
  const p = plan(Q.sampleB, { moveIn: '2027-01-15' });
  for (const t of p.tasks.filter((x) => x.cal === 'site')) {
    assert.notEqual(weekday(toDay(t.earliest)), 0, `${t.id} earliest on a Sunday`);
    assert.notEqual(weekday(toDay(t.latest)), 0, `${t.id} latest on a Sunday`);
  }
});

test('scheduler: booking on the latest-by date still makes the move-in date', () => {
  for (const uuid of Object.values(Q)) {
    const p = plan(uuid, { moveIn: '2027-03-01' });
    const bookBy = p.milestones.find((m) => m.id === 'booking').latest;
    const again = plan(uuid, { moveIn: '2027-03-01', today: bookBy });
    assert.equal(again.feasible, true, `${uuid}: booking on ${bookBy} misses the date`);
    assert.ok(again.slackDays >= 0 && again.slackDays <= 3, `${uuid}: slack ${again.slackDays}`);
  }
});

test('scheduler: handover is never promised earlier than All-Set-Go + the programme', () => {
  const p = plan(Q.flow, { moveIn: '2027-01-15' });
  const r2p = p.tasks.find((t) => t.id === 'r2p');
  const done = p.tasks.find((t) => t.id === 'handover');
  assert.equal(p.window.endsAt, 'handover');
  assert.equal(p.window.days, p.programme.days);
  assert.ok(toDay(done.earliest) - toDay(r2p.earliest) >= p.programme.days);
});

test('scheduler: site rules hold (electrical → ceiling; services done by installation complete, not before delivery; painting after modular)', () => {
  const p = plan(Q.flow);
  const at = (id) => toDay(p.tasks.find((t) => t.id === id).earliest);
  assert.ok(at('electrical') <= at('false_ceiling'));
  assert.ok(at('false_ceiling') <= at('install_complete'));
  assert.ok(!p.tasks.find((t) => t.id === 'delivery').deps.some((d) => ['civil', 'electrical', 'false_ceiling'].includes(d.from)), 'services no longer hold the delivery (PD, 15 Oct 2026)');
  const pd = plan(Q.pdB);
  const at2 = (id) => toDay(pd.tasks.find((t) => t.id === id).earliest);
  assert.ok(at2('painting') > at2('modular_done'));
  assert.ok(at2('wallpaper') > at2('painting'));
});

test('scheduler: an unreachable date returns the earliest date and names the drivers', () => {
  const p = plan(Q.pdB, { moveIn: '2027-01-15' });
  assert.equal(p.feasible, false);
  assert.equal(p.verdict.status, 'at_risk');
  assert.ok(p.earliestMoveIn > '2027-01-15');
  const custom = p.drivers.each.find((d) => d.id === 'custom_carpentry');
  assert.ok(custom.daysSaved > 0);
  assert.equal(custom.tierWithout, 'B');
  assert.ok(p.drivers.groups.find((g) => g.id === 'as_type_a').daysSaved >= custom.daysSaved);
});

test('scheduler: actual dates are respected and nothing pending is scheduled before today', () => {
  const actuals = { booking: '2026-09-12', measurement: '2026-09-18', space_planning: '2026-09-23' };
  const p = plan(Q.sampleB, { moveIn: '2026-12-20', actuals });
  const m = p.tasks.find((t) => t.id === 'measurement');
  assert.equal(m.done, true);
  assert.equal(m.earliest, '2026-09-18');
  for (const t of p.tasks.filter((x) => !x.done)) assert.ok(t.earliest >= '2026-09-29', `${t.id} before today`);
});

test('scheduler: payments carry the quote amounts and due dates', () => {
  const p = plan(Q.flow, { moveIn: '2027-01-15' });
  assert.deepEqual(p.payments.map((x) => x.stage), ['Book Order', 'Design Validation', 'Production Start', 'Delivery of Materials']);
  // The printed stage amounts are rounded; they sum to the final value within a few rupees.
  assert.ok(Math.abs(p.payments.reduce((a, x) => a + x.amount, 0) - seed(Q.flow).summary.finalQuoteValue) <= 5);
  for (const x of p.payments) assert.ok(x.dueLatest);
});
