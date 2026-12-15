// One plan = classify the quote → build the task network → forward and backward passes → the views
// (latest-by milestones, Gantt rows, payments, customer to-dos, drivers, verdict).
// makePlan is used from outside Timeline too (Roster's showcase.js): keep its arguments and output shape as they are.
import { classifyQuote, TIER_ORDER } from '../classify/classify.js';
import { buildNetwork, PHASES } from './network.js';
import { computeProgramme, withWindow } from './programme.js';
import { schedule } from './cpm.js';
import { add, snapForward, toDay, toIso } from './calendar.js';

const PAYMENT_TASK = {
  'Book Order': { task: 'booking', unlocks: 'Site measurement needs 10% paid' },
  'Design Validation': { task: 'design_payment', unlocks: 'Site masking and design finalisation' },
  'Production Start': { task: 'r2p', unlocks: 'Production (with the signed works contract)' },
  'Delivery of Materials': { task: 'balance', unlocks: 'Dispatch of your furniture' },
};

const fmt = (iso) => {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
};
const days = (n, cal) => `${n} ${cal === 'site' ? 'site day' : 'day'}${n === 1 ? '' : 's'}`;
const inr = (n) => (n ? `₹${Number(n).toLocaleString('en-IN')}` : '');
const plural = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

// ---------- reasons ----------

const END_LABEL = { handover: 'handover', install_complete: 'installation complete' };

function latestReason(row, byId, win) {
  const b = row.latestBy;
  if (!b) return '';
  if (b.kind === 'target') return row.id === 'move_in' ? 'Your move-in date' : 'Nothing later depends on this';
  const succ = byId[b.to];
  if (b.kind === 'window') {
    return win.exception
      ? `Estimated programme: ${win.days} days from All-Set-Go to ${END_LABEL[win.endsAt]}, beyond the ${win.buckets[win.buckets.length - 1]}-day programme`
      : `${win.days}-day programme from All-Set-Go to ${END_LABEL[win.endsAt]}, set by the work mix`;
  }
  if (!b.gap) return `Before "${succ.short || succ.label}" (due ${fmt(succ.latest)})`;
  return `${days(b.gap, b.cal)} before "${succ.short || succ.label}" (due ${fmt(succ.latest)})`;
}

function earliestReason(row, byId) {
  const b = row.earliestBy;
  if (!b) return '';
  if (b.kind === 'actual') return `Done ${fmt(row.actual)}`;
  if (b.kind === 'today') return 'Can start now';
  if (b.kind === 'notBefore') {
    if (row.heldFor === 'programme') return 'Timed so installation, QC and handover run straight to the end of the programme';
    if (row.foundOn) return `Found ${fmt(row.foundOn)}; new parts are fitted within ${row.work} days`;
    return `Not before ${fmt(b.date)}, when the keys are in hand`;
  }
  if (b.kind === 'window') return `${b.gap} days after All-Set-Go (the programme)`;
  const p = byId[b.from];
  if (!b.gap) return `After "${p.short || p.label}"`;
  return `${days(b.gap, b.cal ?? row.cal)} after "${p.short || p.label}"`;
}

// ---------- drivers: what the plan would be without the things that raise the tier ----------

function runOnce(quote, rulebook, assumptions, overrides, ctx) {
  const cls = classifyQuote(quote, rulebook, { overrides, assumptions });
  const built = buildNetwork(cls, assumptions, { replacement: ctx.replacement });
  const programme = computeProgramme(cls, built, assumptions);
  if (!programme.applied) return { cls, net: built, sch: schedule(built, ctx), programme };
  // Once the furniture has left the factory, nothing holds the work back: it runs straight to handover (PD, 15 Oct 2026).
  if (['dispatch', 'delivery', 'segregation', 'carcass', 'modular_done'].some((id) => ctx.actuals && ctx.actuals[id])) return { cls, net: built, sch: schedule(built, ctx), programme };
  // Before that, the programme sets the day the work ends, and dispatch is timed as late as still makes it: installation,
  // QC and handover then run straight through, and the days held back for risk sit before dispatch.
  const net = { ...withWindow(built, programme), modularDays: built.modularDays };
  const first = schedule(net, ctx);
  const row = (sch, id) => sch.rows.find((r) => r.id === id);
  const back = schedule(net, { ...ctx, target: row(first, 'move_in').earliest });
  const by = row(back, 'dispatch').latest;
  if (by <= row(first, 'dispatch').earliest) return { cls, net, sch: first, programme };
  const held = { ...net, tasks: net.tasks.map((t) => (t.id === 'dispatch' ? { ...t, notBefore: by, heldFor: 'programme' } : t)) };
  const sch = schedule(held, ctx);
  sch.windowBinding = row(sch, 'dispatch').earliestBy?.kind === 'notBefore';
  return { cls, net: held, sch, programme };
}

const withoutWoodworkRule = (assumptions) => ({
  ...assumptions,
  values: { ...assumptions.values, woodworkThreshold: { ...assumptions.values.woodworkThreshold, value: Number.MAX_SAFE_INTEGER } },
});

// The overrides and assumptions that take the given drivers out: their lines left out, their toggles off,
// and the ₹15 lakh rule lifted.
function without(drivers, overrides, assumptions) {
  const items = { ...(overrides.items || {}) };
  const toggles = { ...(overrides.toggles || {}) };
  let nextAssumptions = assumptions;
  for (const d of drivers) {
    for (const id of d.lineIds) items[id] = { ...(items[id] || {}), excluded: true };
    if (d.source === 'toggle') toggles[d.id] = false;
    if (d.source === 'quote') nextAssumptions = withoutWoodworkRule(assumptions);
  }
  return { overrides: { ...overrides, items, toggles }, assumptions: nextAssumptions };
}

function computeDrivers(quote, rulebook, assumptions, overrides, ctx, base) {
  if (base.cls.tier === 'A' && !base.cls.drivers.length) return [];
  const baseDay = toDay(base.sch.earliestMoveIn);

  // The plan with these drivers taken out: how many days sooner, and at which tier.
  const whatIf = (drivers) => {
    const w = without(drivers, overrides, assumptions);
    const alt = runOnce(quote, rulebook, w.assumptions, w.overrides, ctx);
    return { daysSaved: baseDay - toDay(alt.sch.earliestMoveIn), tierAfter: alt.cls.tier, earliestMoveIn: alt.sch.earliestMoveIn };
  };

  const each = base.cls.drivers.map((d) => {
    const r = whatIf([d]);
    return { ...d, daysSaved: r.daysSaved, tierWithout: r.tierAfter };
  });

  // Drivers rarely act alone (three Type B classes keep a quote at B even if one goes), so also
  // remove them by tier: without the Type C items, and without everything above Type A.
  const byTier = (id, label, minTier) => {
    const picked = base.cls.drivers.filter((d) => TIER_ORDER[d.tier] >= TIER_ORDER[minTier]);
    return { id, label, ids: picked.map((d) => d.id), ...whatIf(picked) };
  };
  const groups = [];
  if (base.cls.tier === 'C') groups.push(byTier('without_c', 'Without the estimated-timeline (Type C) items', 'C'));
  if (base.cls.tier !== 'A') groups.push(byTier('as_type_a', 'As a Type A (45-day) order', 'B'));

  each.sort((x, y) => y.daysSaved - x.daysSaved || TIER_ORDER[y.tier] - TIER_ORDER[x.tier]);
  return { each, groups };
}

// ---------- levers: what would shorten the programme ----------

// Each outside crew taken out of the scope in turn, and then all of them: how many days the programme needs less, and what it then fits in.
function computeLevers(quote, rulebook, assumptions, overrides, ctx, base) {
  const p = base.programme;
  if (!p.exception && p.bucket === p.buckets[0]) return [];
  const crews = base.cls.profile.teams
    .filter((t) => t.outside && t.coordinates)
    .map((t) => ({ ...t, ids: base.cls.lines.filter((l) => !l.excluded && l.team === t.id).map((l) => l.id) }))
    .filter((t) => t.ids.length); // a crew that is only there because of a customer-scope toggle has no lines to take out
  const without = (ids) => {
    const items = { ...(overrides.items || {}) };
    for (const id of ids) items[id] = { ...(items[id] || {}), excluded: true };
    return runOnce(quote, rulebook, assumptions, { ...overrides, items }, ctx).programme;
  };
  const levers = [];
  const add = (team, label, ids, value) => {
    const alt = without(ids);
    const daysSaved = p.required - alt.required;
    if (daysSaved > 0) levers.push({ team, label, lines: ids.length, value, daysSaved, daysAfter: alt.days, bucketAfter: alt.bucket, exceptionAfter: alt.exception });
  };
  for (const t of crews) add(t.id, t.label, t.ids, t.value);
  levers.sort((x, y) => y.daysSaved - x.daysSaved);
  if (crews.length > 1) add('all', 'Every outside crew', crews.flatMap((t) => t.ids), crews.reduce((s, t) => s + t.value, 0)); // last: the whole mix
  return levers;
}

// ---------- the views ----------

function buildMilestones(rows, rowById) {
  const ids = ['booking', 'measurement', 'masking', 'r2p', 'production_start',
    ...rows.filter((r) => r.phase === 'services').map((r) => r.id),
    'delivery', 'modular_done', 'install_complete', 'handover', 'move_in'];
  return ids.filter((id) => rowById[id]).map((id) => {
    const r = rowById[id];
    return {
      id, label: r.short || r.label, customer: r.customer ?? null, phase: r.phase, latest: r.latest, earliest: r.earliest,
      slack: r.slack, done: r.done, actual: r.actual, overdue: r.overdue, lateActual: r.lateActual, driving: r.driving,
      latestReason: r.latestReason, earliestReason: r.earliestReason, source: r.source, estimate: Boolean(r.estimate),
    };
  });
}

function buildPayments(quote, rowById) {
  return (quote.payments || []).map((p) => {
    const map = PAYMENT_TASK[p.stage];
    const r = map && rowById[map.task];
    return {
      stage: p.stage, amount: p.total, woodworkPct: p.woodwork?.cumulativePct ?? null, decorPct: p.decor?.cumulativePct ?? null,
      task: map?.task ?? null, dueLatest: r?.latest ?? null, dueEarliest: r?.earliest ?? null, done: r?.done ?? false,
      overdue: r?.overdue ?? false, unlocks: map?.unlocks ?? null,
    };
  });
}

// What the customer has to do, and by when. A customer-scope toggle adds its own step at the task it gates.
function buildTodos(rowById, payments, rulebook, overrides) {
  const pay = (stage) => payments.find((p) => p.stage === stage);
  const todos = [];
  const todo = (taskId, text, extra = {}) => {
    const r = rowById[taskId];
    if (!r) return;
    todos.push({ task: taskId, text, dueLatest: r.latest, dueEarliest: r.earliest, done: r.done, overdue: r.overdue, ...extra });
  };
  todo('booking', `Book your order and pay ${inr(pay('Book Order')?.amount)} (10%)`, { kind: 'payment' });
  todo('measurement', 'Keep the home open for measurement: keys, possession, and the society\'s permission for our visit', { kind: 'site' });
  todo('design_final', 'Come in for the final design walkthrough', { kind: 'meeting' });
  todo('design_payment', `Pay ${inr(pay('Design Validation')?.amount)} (design validation, 20% in all)`, { kind: 'payment' });
  todo('masking', 'Be at the site for masking, when we mark the layout on the walls and floor', { kind: 'meeting' });
  todo('r2p', `Approve the final design, sign the works contract and pay ${inr(pay('Production Start')?.amount)}`, { kind: 'payment' });
  todo('site_ready', 'Get the site ready for delivery: society permission for work and material movement, rooms cleared, power and water on, lift booked', { kind: 'site' });
  for (const t of rulebook.toggles || []) {
    if (!overrides.toggles?.[t.id] || !t.todo) continue;
    const at = t.id === 'customer_granite' ? (rowById.countertop ? 'countertop' : 'modular_done')
      : t.id === 'customer_hob_chimney' ? (rowById.appliances_install ? 'appliances_install' : rowById.countertop ? 'countertop' : 'modular_done')
        : 'delivery';
    todo(at, t.todo, { kind: 'customer_scope' });
  }
  todo('balance', `Pay the balance of ${inr(pay('Delivery of Materials')?.amount)} before dispatch`, { kind: 'payment' });
  todo('handover', 'Walk through your home with us and sign the handover', { kind: 'meeting' });
  return todos.sort((a, b) => a.dueLatest.localeCompare(b.dueLatest));
}

function buildVerdict(sch, moveIn, booked, rowById) {
  if (!moveIn) return { status: 'no_target', headline: `Earliest move-in: ${fmt(sch.earliestMoveIn)}` };
  if (sch.feasible) {
    return {
      status: 'on_track',
      headline: `On track: ${plural(sch.slackDays, 'day')} to spare`,
      detail: booked
        ? `Earliest move-in ${fmt(sch.earliestMoveIn)} against ${fmt(moveIn)}.`
        : `Book by ${fmt(rowById.booking.latest)} and sign off (All-Set-Go) by ${fmt(rowById.r2p.latest)} to move in on ${fmt(moveIn)}.`,
    };
  }
  return {
    status: 'at_risk',
    headline: `Can't make ${fmt(moveIn)}`,
    detail: `Earliest move-in is ${fmt(sch.earliestMoveIn)}, ${-sch.slackDays} days later.`,
  };
}

// The three journeys a home goes through, each re-anchored on the actual date its predecessor ended:
// before booking (book by when?), booking → All-Set-Go (design), All-Set-Go → handover (the programme).
function buildJourneys(rowById, p, moveIn) {
  const r = (id) => rowById[id];
  const span = (a, b) => (a && b ? toDay(b) - toDay(a) : null);
  const status = (done, prevDone) => (done ? 'done' : prevDone ? 'active' : 'next');
  const bookingDone = Boolean(r('booking')?.done);
  const r2pDone = Boolean(r('r2p')?.done);
  const handoverDone = Boolean(r('handover')?.done);
  const committed = r2pDone ? toIso(snapForward(add(toDay(r('r2p').actual), p.days, 'cal'), 'site')) : null;
  return [
    {
      id: 'pre_ob', label: 'Before booking', question: 'By when must the order be booked?', status: status(bookingDone, true),
      from: null, to: 'booking', start: null, earliest: r('booking')?.earliest ?? null, latest: moveIn ? r('booking')?.latest ?? null : null, actual: r('booking')?.actual ?? null, days: null,
    },
    {
      id: 'ob_to_r2p', label: 'Booking to All-Set-Go', question: 'Design, sign-off and the works contract', status: status(r2pDone, bookingDone),
      from: 'booking', to: 'r2p', start: r('booking')?.actual ?? r('booking')?.earliest ?? null, earliest: r('r2p')?.earliest ?? null, latest: moveIn ? r('r2p')?.latest ?? null : null, actual: r('r2p')?.actual ?? null,
      days: span(r('booking')?.actual ?? r('booking')?.earliest, r('r2p')?.actual ?? r('r2p')?.earliest),
    },
    {
      id: 'r2p_to_handover', label: 'All-Set-Go to handover', question: `The ${p.exception ? 'estimated' : `${p.days}-day`} programme`, status: status(handoverDone, r2pDone),
      from: 'r2p', to: 'handover', start: r('r2p')?.actual ?? r('r2p')?.earliest ?? null, earliest: r('handover')?.earliest ?? null, latest: moveIn ? r('handover')?.latest ?? null : null, actual: r('handover')?.actual ?? null,
      days: p.days, natural: p.natural, committed: r2pDone, committedTo: committed,
      slipDays: committed && r('handover') && !r('handover').done ? span(committed, r('handover').earliest) : null,
    },
  ];
}

const taskView = (r) => ({
  id: r.id, label: r.label, short: r.short ?? null, customer: r.customer ?? null, phase: r.phase, cal: r.cal, owner: r.owner,
  milestone: Boolean(r.milestone), work: r.work, barStart: r.barStart, earliest: r.earliest, latest: r.latest, slack: r.slack,
  done: r.done, actual: r.actual, overdue: r.overdue, lateActual: r.lateActual, driving: r.driving, presence: Boolean(r.presence),
  estimate: Boolean(r.estimate), source: r.source ?? null, payment: r.payment ?? null, customerTask: Boolean(r.customerTask), team: r.team ?? null,
  deps: r.deps, latestReason: r.latestReason, earliestReason: r.earliestReason, foundOn: r.foundOn ?? null,
});

/**
 * @param args { quote, rulebook, assumptions, overrides?, moveIn?, today, actuals?, stage? }
 */
export function makePlan({ quote, rulebook, assumptions, overrides = {}, moveIn = null, today, actuals = {}, stage = null, replacement = null }) {
  // replacement: { found, fitted } when a part came damaged or missing (Roster's delivery shortfall)
  const ctx = { today, target: moveIn, actuals: replacement && replacement.fitted ? { ...actuals, replacement: replacement.fitted } : actuals, replacement };
  const base = runOnce(quote, rulebook, assumptions, overrides, ctx);
  const { cls, net, sch, programme: p } = base;
  const win = { days: p.days, source: p.exception ? 'assumed' : 'sop', estimate: p.exception, extra: [], tier: cls.tier, applied: p.applied, bucket: p.bucket, exception: p.exception, endsAt: p.endsAt };

  const byId = Object.fromEntries(sch.rows.map((r) => [r.id, r]));
  const rows = sch.rows.map((r) => ({ ...r, latestReason: latestReason(r, byId, p), earliestReason: earliestReason(r, byId) }));
  const rowById = Object.fromEntries(rows.map((r) => [r.id, r]));

  const payments = buildPayments(quote, rowById);

  return {
    today,
    moveIn,
    stage,
    tier: cls.tier,
    window: win,
    programme: {
      applied: p.applied, endsAt: p.endsAt, days: p.days, bucket: p.bucket, buckets: p.buckets, exception: p.exception,
      natural: p.natural, required: p.required, spare: p.spare, risk: p.risk, contract: p.contract,
      mix: {
        ...cls.profile.mix, outside: cls.profile.outside, custom: cls.profile.custom,
        teams: cls.profile.teams.map(({ id, label, outside, coordinates, kinds, lines, value }) => ({ id, label, outside, coordinates, kinds, lines, value })),
      },
      levers: computeLevers(quote, rulebook, assumptions, overrides, ctx, base),
    },
    journeys: buildJourneys(rowById, p, moveIn),
    verdict: buildVerdict(sch, moveIn, Boolean(actuals.booking), rowById),
    earliestMoveIn: sch.earliestMoveIn,
    slackDays: sch.slackDays,
    feasible: sch.feasible,
    windowBinding: sch.windowBinding,
    modularDays: net.modularDays,
    phases: PHASES,
    milestones: buildMilestones(rows, rowById),
    tasks: rows.map(taskView),
    payments,
    todos: buildTodos(rowById, payments, rulebook, overrides),
    drivers: computeDrivers(quote, rulebook, assumptions, overrides, ctx, base),
    classification: cls,
  };
}
