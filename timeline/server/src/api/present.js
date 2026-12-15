// Shapes a quote, a plan or a saved run for the API.

export const titleCase = (s) => String(s || '').toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

export const quoteHeader = (q) => ({
  quoteUuid: q.quoteUuid, customerId: q.customerId, customerName: q.customerName, versionLabel: q.versionLabel, createdAt: q.createdAt,
  source: q.source, property: q.property, designer: q.designer, priceVersion: q.priceVersion, validTill: q.validTill, status: q.status,
  summary: q.summary, woodwork: q.woodwork, payments: q.payments, onlineUrl: q.onlineUrl,
  checks: { allRoomsReconcile: q.checks.allRoomsReconcile, rooms: q.checks.rooms, warnings: q.checks.warnings },
});

// What a saved plan remembers about its last run.
export const lastRunOf = (plan, customer) => ({
  today: plan.today, tier: plan.tier, programmeDays: plan.programme?.days ?? null, verdict: plan.verdict, earliestMoveIn: plan.earliestMoveIn, slackDays: plan.slackDays, stage: customer?.stage ?? null,
});

const COMPARE_DATES = ['booking', 'masking', 'r2p', 'delivery', 'install_complete', 'handover', 'move_in'];

// One column of the compare screen.
export function compareOption({ quote, plan }) {
  const m = Object.fromEntries(plan.milestones.map((x) => [x.id, x]));
  return {
    quote: { quoteUuid: quote.quoteUuid, versionLabel: quote.versionLabel, createdAt: quote.createdAt, finalQuoteValue: quote.summary.finalQuoteValue, woodwork: quote.woodwork, rooms: quote.summary.rooms.length },
    tier: plan.tier, window: plan.window, programme: { days: plan.programme.days, bucket: plan.programme.bucket, exception: plan.programme.exception, natural: plan.programme.natural, risk: plan.programme.risk.days, outside: plan.programme.mix.outside, contract: plan.programme.contract }, verdict: plan.verdict, earliestMoveIn: plan.earliestMoveIn, slackDays: plan.slackDays, feasible: plan.feasible,
    dates: Object.fromEntries(COMPARE_DATES.map((k) => [k, m[k] ? { latest: m[k].latest, earliest: m[k].earliest, done: m[k].done } : null])),
    drivers: plan.drivers?.each?.slice(0, 6) ?? [], groups: plan.drivers?.groups ?? [],
    counts: plan.classification.counts,
  };
}
