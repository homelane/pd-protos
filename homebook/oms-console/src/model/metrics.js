// Metric registry. One definition per business term. The AI may only report a
// metric that exists here, and it reports the definition alongside the number.
import { TASKS, SCOPE_STATES, DATE_DRIVER_KINDS } from './vocab.js'
import { fmtD } from './rules.js'
export const METRICS = {
  days_to_breach: {
    label: 'Days to breach',
    unit: 'days',
    definition: 'Handover planned date minus Handover expected date. Negative means late.',
    fn: (s) => s.handover.daysToBreach,
  },
  health: {
    label: 'Health',
    unit: 'state',
    definition:
      'breach if handover is forecast later than planned; risk if a gate is blocked, a task is overdue or a P1 item is open; ok otherwise.',
    fn: (s) => s.handover.health,
  },
  collected_pct: {
    label: 'Collected',
    unit: '%',
    definition: 'Payments received as a percentage of current order value.',
    fn: (s) => s.money.collectedPct,
  },
  outstanding: {
    label: 'Outstanding',
    unit: '₹',
    definition: 'Current order value minus payments received.',
    fn: (s) => s.money.outstanding,
    pii: false,
    sensitive: 'money',
  },
  dispatch_gate: {
    label: 'Dispatch gate',
    unit: 'state',
    definition: 'Cleared when the balance is paid, site readiness is complete and the order is produced.',
    fn: (s) => (s.gates.dispatch.cleared ? 'cleared' : 'blocked'),
  },
  production_gate: {
    label: 'Production gate',
    unit: 'state',
    definition: 'Cleared when the pre‑production tranche is paid and factory files are reviewed.',
    fn: (s) => (s.gates.production_start.cleared ? 'cleared' : 'blocked'),
  },
  qc_rejections: {
    label: 'Design QC rejections',
    unit: 'count',
    definition: 'Final 2D drawing sets rejected on this order.',
    fn: (s) => s.artefacts.drawings.filter((d) => d.set === '2d' && d.status === 'rejected').length,
  },
  open_snags: {
    label: 'Open snags',
    unit: 'count',
    definition: 'Snags with status open.',
    fn: (s) => s.snags.filter((x) => x.status === 'open').length,
  },
  delay_added: {
    label: 'Delay added',
    unit: 'days',
    definition: 'Sum over tasks of delay this task added, net of what it inherited from its predecessor.',
    fn: (s) => s.delayLedger.total,
  },
  unconfirmed_expected: {
    label: 'Unconfirmed expected dates',
    unit: 'count',
    definition: 'Pending tasks whose expected date is derived, not set by a person.',
    fn: (s) => s.taskList.filter((t) => t.status !== 'done' && t.planned && t.expectedSource === 'derived').length,
  },
  material_pct: {
    label: 'Material available',
    unit: '%',
    definition: 'Latest material availability read from SAP.',
    fn: (s) => s.material.pct,
  },
  phase_progress: {
    label: 'Phase progress',
    unit: 'tasks',
    definition: 'Tasks done over tasks in the current phase.',
    fn: (s) => {
      const p = Object.values(s.phases).find((x) => !x.complete && x.total)
      return p ? `${p.label}: ${p.done} of ${p.total}` : 'complete'
    },
  },
  versions_to_book: {
    label: 'Quote versions to book',
    unit: 'count',
    definition: 'Quote versions generated up to and including the booking day. The alignment metric; target 2 to 4 with voice capture.',
    fn: (s) => s.iterations.versionsToBook,
  },
  versions_to_r2p: {
    label: 'Quote versions to R2P',
    unit: 'count',
    definition: 'Quote versions generated up to request for production.',
    fn: (s) => s.iterations.versionsToR2P,
  },
  voice_captured: {
    label: 'Voice captured before booking',
    unit: 'state',
    definition: 'Whether the pre‑OB sessions were transcribed and a persona extracted. The alignment thesis is tested on this flag.',
    fn: (s) => (s.iterations.voiceCaptured ? 'yes' : 'no'),
  },
  voice_coverage: {
    label: 'Voice coverage',
    unit: '%',
    definition: 'Transcribed sessions over all sessions the customer was in: meetings, site visits and calls, across the whole journey.',
    fn: (s) => s.voice.coveragePct,
  },
  open_expectations: {
    label: 'Expectation changes open',
    unit: 'count',
    definition:
      'Changes the customer voiced in a session that nothing on the ledger has yet reflected: no new quote version, decision, drawing or plan change since.',
    fn: (s) => s.expectations.filter((x) => x.status === 'open').length,
  },
  commitments_at_risk: {
    label: 'Spoken commitments at risk',
    unit: 'count',
    definition: 'Dates one of our people said aloud to the customer that the plan now expects to miss.',
    fn: (s) => s.commitments.filter((c) => c.status === 'at_risk' || c.status === 'missed').length,
  },
  timeline_type: {
    label: 'Timeline commitment',
    unit: 'state',
    definition: '55 days, or Estimated Timeline Commitment when certain quote categories are present.',
    fn: (s) => s.timeline.type,
  },
  // Ideal‑experience metrics [PROPOSED]
  promise_drift: {
    label: 'Promise drift',
    unit: 'days',
    definition:
      'Expected handover minus the handover date the customer was last told. Positive means the customer is about to be surprised.',
    fn: (s) => s.promise.drift,
  },
  customer_pulse: {
    label: 'Customer pulse',
    unit: 'state',
    definition:
      'Mood heard at the last customer contact: delighted, engaged, calm, anxious, frustrated. From calls, messages and touchpoint feedback.',
    fn: (s) => s.pulse.latest || 'not recorded',
  },
  silence_days: {
    label: 'Days since last contact',
    unit: 'days',
    definition: 'Days since the last message, call, visit or meeting with the customer, either direction.',
    fn: (s) => s.touch.silenceDays,
  },
  next_touch: {
    label: 'Next customer touch',
    unit: 'date',
    definition: 'The next planned call, visit or meeting with the customer. Every active home must have one.',
    fn: (s) => (s.touch.next ? fmtD(s.touch.next.at) : 'none planned'),
  },
  driver_slack: {
    label: 'Slack to the date that matters',
    unit: 'days',
    definition:
      "The customer's own deadline (move in, lease end, ceremony) minus expected handover. Negative means we miss the reason they bought.",
    fn: (s) => (s.dateDriver && s.dateDriver.by ? s.dateDriver.slack : null),
  },
  waiting_on_customer: {
    label: 'Waiting on the customer',
    unit: 'count',
    definition: 'Things only the customer can do that a gate is waiting on: payments, signatures, site scope, keys, approvals.',
    fn: (s) => s.customerActions.length,
  },
  open_escalations: {
    label: 'Open escalations',
    unit: 'count',
    definition: 'Escalations raised and not resolved.',
    fn: (s) => s.escalations.filter((x) => !x.resolvedAt).length,
  },
  handoffs: {
    label: 'Team handoffs',
    unit: 'count',
    definition: 'Times a stakeholder role changed hands on this order. Each one costs the customer a retelling.',
    fn: (s) => s.handoffs.length,
  },
  decisions_recorded: {
    label: 'Decisions recorded',
    unit: 'count',
    definition: 'Decisions with alternatives and a reason on the ledger.',
    fn: (s) => s.decisions.length,
  },
  design_versions: {
    label: 'Design versions',
    unit: 'count',
    definition: 'SpaceCraft design versions on this order. A quote version without a new design version is a price change only.',
    fn: (s) => s.design.versions,
  },
  modules_placed: {
    label: 'Modules placed',
    unit: 'count',
    definition: 'Catalogue modules placed in the current design version.',
    fn: (s) => s.design.modulesPlaced,
  },
  design_fit_issues: {
    label: 'Design against persona',
    unit: 'count',
    definition: 'Places where the current design uses a catalogue layer the customer said to avoid.',
    fn: (s) => s.designFit.length,
  },
  notifications_sent: {
    label: 'Notifications sent',
    unit: 'count',
    definition: 'Messages pushed to the customer by SMS, email or app. Proof that we told them, distinct from conversation.',
    fn: (s) => s.notified.length,
  },
  open_rework: {
    label: 'Open rework',
    unit: 'count',
    definition: 'Rework items raised and not done, distinct from snags. Open rework blocks Ready for Handover.',
    fn: (s) => s.rework.filter((x) => !x.doneAt).length,
  },
  customer_tasks_open: {
    label: 'Customer tasks open',
    unit: 'count',
    definition: 'Work the customer owns that gates ours, not yet done.',
    fn: (s) => s.customerTasks.filter((x) => !x.actual).length,
  },
  material_idle_days: {
    label: 'Material waiting at the factory',
    unit: 'days',
    definition: 'Days between Produced and Dispatch. A cost of whatever held dispatch; never a factory delay.',
    fn: (s) => s.waiting.materialIdleDays,
  },
  sop_compliance: {
    label: 'Asks answered in time',
    unit: '%',
    definition:
      'Share of the asks the system raised on this home that the owner closed within the SOP hours (24 for a reason, 48 for telling the customer).',
    fn: (s) => s.sop.compliancePct,
  },
  time_to_reason: {
    label: 'Hours to answer an ask',
    unit: 'hours',
    definition: 'Median hours between the system raising an ask and the owner closing it.',
    fn: (s) => s.sop.medianHours,
  },
  asks_escalated: {
    label: 'Asks escalated',
    unit: 'count',
    definition: 'Asks that passed their SLA and moved up to the installation manager.',
    fn: (s) => s.sop.escalated,
  },
  sequence_violations: {
    label: 'Site rules broken',
    unit: 'count',
    definition:
      'Construction sequencing rules broken on this home: ceiling before delivery, plaster before paint, fixtures after paint, and the rest.',
    fn: (s) => s.violations.length,
  },
  coordination_gap: {
    label: 'Ceiling to delivery gap',
    unit: 'days',
    definition: 'Days between the false ceiling being done and modular material arriving. Target 3.',
    fn: (s) => (s.coordination ? s.coordination.gapDays : null),
  },
  unrecorded_calls: {
    label: 'Calls not recorded',
    unit: 'count',
    definition:
      'Customer calls that were not recorded. Every call is recorded by default; the exception is a call on an unregistered number.',
    fn: (s) => s.voice.unrecorded,
  },
  explained_pct: {
    label: 'Slips explained',
    unit: '%',
    definition: 'Tasks that added delay and carry a reason from the vocabulary, recorded or deduced, over all tasks that added delay.',
    fn: (s) => s.delayLedger.explainedPct,
  },
  unexplained_days: {
    label: 'Unexplained days',
    unit: 'days',
    definition: 'Days added by tasks with no reason on the ledger. These cannot be attributed and do not appear in the RCA.',
    fn: (s) => s.delayLedger.byAttribution.unexplained,
  },
  days_customer: {
    label: 'Days attributed to the customer',
    unit: 'days',
    definition: 'Delay added by tasks whose reason attributes to the customer.',
    fn: (s) => s.delayLedger.byAttribution.customer,
  },
  scope_installed: {
    label: 'Scope items installed',
    unit: 'items',
    definition: 'Items we deliver that are installed, snagged or complete, over all items we deliver.',
    fn: (s) => {
      const ours = s.scopeStatus.filter((x) => x.path !== 'customer_scope')
      return `${ours.filter((x) => ['installed', 'snagged', 'complete'].includes(x.state)).length} of ${ours.length}`
    },
  },
}
export function evaluateMetrics(state) {
  return Object.fromEntries(
    Object.entries(METRICS).map(([k, m]) => [k, { label: m.label, unit: m.unit, value: m.fn(state), definition: m.definition }])
  )
}
