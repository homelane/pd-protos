// The programme: how many days from All-Set-Go to handover this quote's work mix needs, promised as 45, 55 or 75.
//
// The network is first run on its own (no promise window, no actual dates, no site holds), which says how long the
// work takes in sequence: trades, crews handing over to one another, custom items made off-site. Then the risk for
// that mix is added (crews to coordinate, custom vendors, snag orders), and the smallest of the three programmes that
// covers the total is the promise. More than the longest is an exception: no programme fits, and the estimate stands
// on its own. The quote's T&C tier is worked out separately and shown beside it.
import { schedule } from './cpm.js';
import { toDay } from './calendar.js';
import { v } from './values.js';
import { riskFor, chooseProgramme, contractFor } from './workmix.js';

// A Monday, so the same work gives the same programme whatever day it is planned on.
const REFERENCE_MONDAY = '2026-01-05';

// The network as it stands before any date matters: no site holds, and no replacement part (one QC finds is a what-if
// on a plan, one found at unpacking is a fact on it, while the programme only carries an allowance for one).
const EXTRA = new Set(['snag_orders', 'replacement']);
const structural = (net) => ({
  tasks: net.tasks
    .filter((t) => !EXTRA.has(t.id))
    .map(({ notBefore, ...t }) => ({ ...t, deps: t.deps.filter((d) => !EXTRA.has(d.from)) })),
});

export function computeProgramme(cls, net, a) {
  const endsAt = v(a, 'promiseEnd');
  const sch = schedule(structural(net), { today: REFERENCE_MONDAY, target: null, actuals: {} });
  const at = Object.fromEntries(sch.rows.map((r) => [r.id, toDay(r.earliest)]));
  const natural = at[endsAt] - at.r2p;
  const naturalToInstall = at.install_complete - at.r2p;

  const risk = riskFor(cls.profile, a);
  const required = natural + risk.days;
  const choice = chooseProgramme(required, a);

  return {
    applied: v(a, 'planBasis') === 'promise',
    endsAt,
    natural,
    risk,
    required,
    ...choice,
    spare: choice.exception ? 0 : choice.days - required,
    // Snag orders come after installation, so only the other risks count against the T&C's installation-done date.
    contract: contractFor(cls.tier, a, naturalToInstall, Math.ceil(risk.items.filter((i) => i.id !== 'snags').reduce((s, i) => s + i.days, 0))),
  };
}

/**
 * The network with the promise window added: the end of the programme is no earlier than All-Set-Go + the programme's days.
 * plan.js then times the dispatch so the work at site runs straight to that end: the days the programme holds back for
 * risk are float before dispatch, where a late factory or crew uses them, not a wait between QC and handover.
 */
export function withWindow(net, p) {
  return {
    ...net,
    windowEnd: p.endsAt,
    tasks: net.tasks.map((t) => (t.id === p.endsAt ? { ...t, deps: [...t.deps, { from: 'r2p', gap: p.days, window: true, cal: 'cal' }] } : t)),
  };
}
