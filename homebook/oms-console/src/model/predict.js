// Prediction. Which homes are at risk next, at which stage, why, and what it costs if nothing is done.
// Deterministic and explainable: each driver is a fact on the ledger with a weight. The weights are
// hand‑set [ASSUMED]; the production model trains them on closed homes and recalibrates monthly.
import { diffDays } from '../lib/dates.js'
import { MOOD_BY_ID, CANCEL_BASE } from './vocab.js'
// Queries run on redacted state, where dates arrive as ISO strings; every date read goes through this.
const asDate = (d) => (d instanceof Date ? d : new Date(d))

export const RISK_DRIVERS = [
  {
    id: 'root_no_date',
    w: 28,
    test: (s) => s.roots.some((r) => !r.known && !r.soon),
    label: (s) =>
      `Something is holding the home with no date behind it: ${s.roots
        .filter((r) => !r.known && !r.soon)
        .map((r) => r.label)
        .join(', ')}`,
  },
  {
    id: 'root_customer',
    w: 14,
    test: (s) => s.roots.some((r) => r.owner === 'customer'),
    label: () => 'The block sits with the customer (payment, their own work, or keys)',
  },
  { id: 'root_vendor', w: 12, test: (s) => s.roots.some((r) => r.owner === 'vendor'), label: () => 'A vendor holds the next step' },
  {
    id: 'mood_down',
    w: 16,
    test: (s) => ['anxious', 'frustrated', 'angry'].includes(s.pulse.latest),
    label: (s) =>
      `Customer ${MOOD_BY_ID[s.pulse.latest] ? MOOD_BY_ID[s.pulse.latest].label.toLowerCase() : s.pulse.latest} at the last contact${s.pulse.trend === 'worsening' ? ', and worsening' : ''}`,
  },
  { id: 'promise_stale', w: 18, test: (s) => s.promise.stale, label: () => 'The handover moved and the customer has not been told' },
  {
    id: 'silence',
    w: 10,
    test: (s) => (s.touch.silenceDays || 0) >= 10 && !s.tasks.handover.actual,
    label: (s) => `${s.touch.silenceDays} days since the last contact`,
  },
  { id: 'no_next_touch', w: 6, test: (s) => !s.touch.next && s.bookedAt && !s.tasks.handover.actual, label: () => 'No next touch planned' },
  {
    id: 'expectation_open',
    w: 8,
    test: (s) => s.expectations.some((x) => x.status === 'open' && x.openDays > 7),
    label: (s) =>
      `${s.expectations.filter((x) => x.status === 'open').length} customer expectation${s.expectations.filter((x) => x.status === 'open').length === 1 ? '' : 's'} not yet reflected in the design or plan`,
  },
  {
    id: 'qc_rejections',
    w: 10,
    test: (s) => s.artefacts.drawings.filter((d) => d.set === '2d' && d.status === 'rejected').length >= 2,
    label: (s) => `${s.artefacts.drawings.filter((d) => d.set === '2d' && d.status === 'rejected').length} drawing rejections at QC`,
  },
  {
    id: 'versions',
    w: 6,
    test: (s) => (s.iterations.versionsToBook || 0) >= 7,
    label: (s) => `${s.iterations.versionsToBook} quote versions to book: a customer still deciding`,
  },
  {
    id: 'scope_unrevised',
    w: 20,
    test: (s) => s.unrevisedScope.length > 0,
    label: () => 'Scope changed after finalisation and the design was never revised: rework likely at installation',
  },
  {
    id: 'sequence',
    w: 14,
    test: (s) => s.violations.length > 0,
    label: (s) => `Site sequence broken: ${s.violations.map((v) => v.label.toLowerCase()).join('; ')}`,
  },
  {
    id: 'coordination',
    w: 6,
    test: (s) => s.coordination && s.coordination.gapDays > s.coordination.target,
    label: (s) => `Material waited ${s.coordination.gapDays} days after the ceiling`,
  },
  {
    id: 'vendor_late',
    w: 10,
    test: (s) => Object.values(s.vendorItems).some((v) => !v.deliveredAt && v.eta && v.eta < s.today),
    label: () => 'A direct‑ship item is past its date',
  },
  {
    id: 'driver_tight',
    w: 12,
    test: (s) => s.dateDriver && s.dateDriver.slack != null && s.dateDriver.slack <= 5 && !s.tasks.handover.actual,
    label: (s) =>
      `${s.dateDriver.label} on ${s.dateDriver.by ? asDate(s.dateDriver.by).toISOString().slice(0, 10) : ''} leaves ${s.dateDriver.slack} day${s.dateDriver.slack === 1 ? '' : 's'} of room`,
  },
  { id: 'escalation_open', w: 14, test: (s) => s.escalations.some((x) => !x.resolvedAt), label: () => 'An escalation is open' },
  {
    id: 'asks_open',
    w: 8,
    test: (s) => s.actions.filter((a) => a.tier === 'P1').length >= 2,
    label: (s) => `${s.actions.filter((a) => a.tier === 'P1').length} P1 asks open on the home`,
  },
  {
    id: 'rework_open',
    w: 12,
    test: (s) => s.rework.some((r) => !r.doneAt),
    label: (s) =>
      `${s.rework.filter((r) => !r.doneAt).length} rework item${s.rework.filter((r) => !r.doneAt).length === 1 ? '' : 's'} open`,
  },
  {
    id: 'unanswered',
    w: 18,
    test: (s) => unansweredHours(s) >= 24,
    label: (s) =>
      `The customer reached out ${Math.round(unansweredHours(s) / 24)} day${Math.round(unansweredHours(s) / 24) === 1 ? '' : 's'} ago and nobody has gone back to them`,
  },
  {
    id: 'harsh_message',
    w: 16,
    test: (s) =>
      s.messages.some((m) => m.speakerRole === 'customer' && ['angry', 'frustrated'].includes(m.mood) && diffDays(s.today, m.at) <= 14),
    label: () => 'A harsh message from the customer in the Space this fortnight',
  },
  {
    id: 'readiness',
    w: 8,
    test: (s) => s.tasks.produced.actual && !s.tasks.dispatch.actual && !s.readiness.complete,
    label: () => 'Produced, but the site is not ready for dispatch',
  },
]
// Expected further slip per point of risk, by stage, in days. [ASSUMED] Trained on closed homes in production.
const SLIP_PER_POINT = { design: 0.1, production: 0.12, installation: 0.09, pre_ob: 0.05 }
const REWORK_P_PER_POINT = 0.006

// Hours since the customer's last inbound contact or message with nothing from us after it. The customer's
// assistant answers for us only when it answered from the record; when it passed the question to a person, the
// question waits for that person.
export function unansweredHours(s) {
  const inbound = [
    ...s.contacts.filter((c) => c.direction === 'inbound').map((c) => c.at),
    ...s.messages.filter((m) => m.speakerRole === 'customer').map((m) => m.at),
  ].sort((a, b) => b - a)[0]
  if (!inbound) return 0
  const ours = [
    ...s.contacts.filter((c) => c.direction !== 'inbound').map((c) => c.at),
    ...s.messages.filter((m) => m.speakerRole !== 'customer' && !(m.speakerRole === 'assistant' && m.handoff)).map((m) => m.at),
    ...s.notified.map((n) => n.at),
  ].filter((d) => d > inbound)
  if (ours.length) return 0
  return Math.max(0, Math.round((s.today - inbound) / 3600000))
}

// Cancellation risk on the order book: nothing is a sale until R2P and dispatch. Under 20% paid the customer
// who walks to a local vendor without GST is ahead even after forfeiting the booking amount. [ASSUMED weights]
export function cancelRisk(s) {
  if (!s.bookedAt || s.tasks.ready_to_produce.actual || s.status === 'cancelled') return { p: 0, level: 'none', stage: 'safe', drivers: [] }
  const paid = s.money.collectedPct || 0
  const stage =
    paid >= 20
      ? 'paid_20'
      : s.tasks.design_3d_quote_finalisation.actual
        ? 'design_finalised'
        : s.tasks.site_measurement.actual
          ? 'measured'
          : 'booked_unmeasured'
  let p = CANCEL_BASE[stage]
  const drivers = [{ id: 'stage', label: `${stage.replace(/_/g, ' ')}, ${paid}% paid: ${Math.round(CANCEL_BASE[stage] * 100)}% base` }]
  const since = diffDays(s.today, s.bookedAt)
  if (paid < 20 && since > 21 && !s.tasks.design_3d_quote_finalisation.actual) {
    p += 0.12
    drivers.push({ id: 'stalled', label: `${since} days since booking and the design is not finalised` })
  }
  if ((s.touch.silenceDays || 0) >= 10) {
    p += 0.1
    drivers.push({ id: 'silence', label: `${s.touch.silenceDays} days of silence` })
  }
  if ((s.iterations.versionsToBook || 0) >= 7) {
    p += 0.05
    drivers.push({ id: 'versions', label: `${s.iterations.versionsToBook} quote versions to book` })
  }
  if (s.expectations.some((x) => /discount|price|cheaper/i.test(`${x.topic} ${x.now}`))) {
    p += 0.1
    drivers.push({ id: 'discount', label: 'Asked for a bigger discount after booking' })
  }
  if (
    s.messages.some(
      (m) => m.speakerRole === 'customer' && /carpenter|local vendor|another vendor|quote from|cheaper elsewhere/i.test(m.text)
    )
  ) {
    p += 0.15
    drivers.push({ id: 'competitor', label: 'Mentioned a local vendor or another quote' })
  }
  if (paid < 10 && s.milestones.some((m) => m.id === 'a1' && m.linkSentAt && !m.paid && diffDays(s.today, m.linkSentAt) >= 5)) {
    p += 0.08
    drivers.push({ id: 'a1_unpaid', label: 'Measurement tranche link sent, unpaid for 5 days or more' })
  }
  if (['anxious', 'frustrated', 'angry'].includes(s.pulse.latest)) {
    p += 0.06
    drivers.push({ id: 'mood', label: `Customer ${s.pulse.latest} at the last contact` })
  }
  if (unansweredHours(s) >= 24) {
    p += 0.08
    drivers.push({ id: 'unanswered', label: 'Reached out and not answered within a day' })
  }
  p = Math.min(0.9, +p.toFixed(2))
  const level = p >= 0.45 ? 'high' : p >= 0.25 ? 'medium' : p > 0 ? 'low' : 'none'
  const marginAtRisk = Math.round((s.value || 0) * 0.42 * p)
  const action = drivers.some((d) => d.id === 'competitor' || d.id === 'discount')
    ? 'Talk today; a targeted discount or a design change beats losing the home'
    : drivers.some((d) => d.id === 'unanswered' || d.id === 'silence')
      ? 'Call today; the silence is the risk'
      : drivers.some((d) => d.id === 'a1_unpaid')
        ? 'Collect the measurement tranche; get them past 20%'
        : stage === 'booked_unmeasured'
          ? 'Measure this week; the design in hand is what keeps them'
          : 'Move the design to finalisation and collect to 20%'
  return { p, level, stage, drivers, marginAtRisk, action, paid }
}

export function riskFor(s, R) {
  if (!s.bookedAt || s.tasks.handover.actual || s.status === 'cancelled')
    return {
      score: 0,
      level: 'none',
      drivers: [],
      stage: s.chapter,
      predictedSlipDays: 0,
      predictedHandover: s.handover.expected,
      reworkP: 0,
      costAtRisk: 0,
    }
  const drivers = RISK_DRIVERS.filter((d) => {
    try {
      return d.test(s)
    } catch (e) {
      return false
    }
  }).map((d) => ({ id: d.id, w: d.w, label: d.label(s) }))
  const score = Math.min(
    100,
    drivers.reduce((a, d) => a + d.w, 0)
  )
  const level = score >= 45 ? 'high' : score >= 20 ? 'medium' : score > 0 ? 'low' : 'none'
  const stage =
    s.chapter === 'build' ? (s.tasks.deliver_at_site.actual ? 'installation' : 'production') : s.chapter === 'design' ? 'design' : 'pre_ob'
  const predictedSlipDays = Math.round(score * (SLIP_PER_POINT[stage] || 0.1))
  const predictedHandover = new Date(new Date(s.handover.expected).getTime() + predictedSlipDays * 86400000)
  const reworkP = Math.min(
    0.9,
    +(score * REWORK_P_PER_POINT + (drivers.some((d) => d.id === 'scope_unrevised' || d.id === 'sequence') ? 0.25 : 0)).toFixed(2)
  )
  const costAtRisk = Math.round(
    predictedSlipDays * (R ? R.delayCostPerDay : 950) +
      reworkP * 9000 * 0.6 +
      (drivers.some((d) => d.id === 'promise_stale' || d.id === 'mood_down') ? 0.15 * ((s.value || 0) * 0.02) : 0)
  )
  const owner = s.roots[0]
    ? s.roots[0].owner === 'customer'
      ? 'customer'
      : s.roots[0].owner === 'vendor'
        ? 'vendor'
        : s.roots[0].owner || 'us'
    : stage === 'design'
      ? 'designer_1'
      : 'project_manager'
  return {
    score,
    level,
    drivers,
    stage,
    predictedSlipDays,
    predictedHandover,
    reworkP,
    costAtRisk,
    owner,
    daysToHandover: diffDays(s.handover.expected, s.today),
  }
}
export const RISK_LEVELS = { high: 'High', medium: 'Medium', low: 'Low', none: 'None' }
