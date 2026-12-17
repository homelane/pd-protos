// Semantic model v1: rules. Gates, health, timeline, tranches, obligations.
// Thresholds tagged [ASSUMED] await ratification.
import { TASKS, TASK_BY_ID, TIMELINE_FLIP_REASON, READINESS_FIELDS, ESCALATION_LEVELS } from './vocab.js'
import { diffDays, addDays } from '../lib/dates.js'

// What must be true before a gated task can complete.
export const GATES = {
  site_measurement: [{ kind: 'milestone', id: 'a1' }],
  design_finalize_payment_milestone: [{ kind: 'milestone', id: 'a2' }],
  ready_to_produce: [
    { kind: 'drawing_approved', set: '2d' },
    { kind: 'task_done', id: 'design_sign_off' },
    { kind: 'task_done', id: 'works_contract_sign_off' },
  ],
  production_start: [
    { kind: 'milestone', id: 'pre_production' },
    { kind: 'task_done', id: 'reviewed_files' },
  ],
  dispatch_payment_milestone: [{ kind: 'milestone', id: 'balance' }],
  dispatch: [
    { kind: 'task_done', id: 'dispatch_payment_milestone' },
    { kind: 'readiness' },
    { kind: 'task_done', id: 'produced' },
    { kind: 'customer_tasks', gate: 'dispatch' },
  ],
  installation: [{ kind: 'customer_tasks', gate: 'installation' }],
  ready_for_handover: [
    { kind: 'task_done', id: 'installation_quality_check' },
    { kind: 'no_open_snags' },
    { kind: 'no_open_rework' },
    { kind: 'customer_tasks', gate: 'ready_for_handover' },
  ],
}

// The payment schedule for a home booked from a locked quote (PD, 12 Oct 2026): cumulative, with modular (woodwork)
// and services paid in their own steps. Booking covers measurement; production starts on 50% of modular and all of
// services; the rest before dispatch. Each milestone's parts are its own step (modular 10 → 20 → 50 → 100, services
// 10 → 20 → 100 → 100); its tranchePct is that step on the whole value, at the quote's modular share.
export const SPLIT_SCHEDULE = [
  {
    id: 'booking',
    label: 'Booking and measurement, 10%',
    parts: { modular: 10, services: 10 },
    triggerTask: 'order_booked',
    gatesTask: null,
  },
  {
    id: 'a2',
    label: 'Design final, to R2P, to 20%',
    parts: { modular: 10, services: 10 },
    triggerTask: 'design_3d_quote_finalisation',
    gatesTask: 'design_finalize_payment_milestone',
  },
  {
    id: 'pre_production',
    label: 'Production start: 50% of modular, all of services',
    parts: { modular: 30, services: 80 },
    triggerTask: 'ready_to_produce',
    gatesTask: 'production_start',
  },
  { id: 'balance', label: 'Balance before dispatch', parts: { modular: 50, services: 0 }, triggerTask: 'produced', gatesTask: 'dispatch' },
]
export function splitSchedule(modularShare) {
  const share = modularShare == null ? 1 : modularShare
  let cum = 0
  return SPLIT_SCHEDULE.map((m) => {
    const step = Math.round((share * m.parts.modular + (1 - share) * m.parts.services) * 10) / 10
    cum = Math.round((cum + step) * 10) / 10
    return { ...m, tranchePct: step, pct: cum }
  })
}

// Health. Breach when handover is forecast late. Risk when nothing is late yet
// but something is blocked or overdue that will make it late if left alone.
// Ok otherwise. Slack is not a threshold here: an on‑plan order is ok.
export function healthFor(daysToBreach, attention) {
  if (daysToBreach == null) return 'unknown'
  if (daysToBreach < 0) return 'breach'
  const hot = (attention || []).some((a) => a.tier === 'P1' || a.kind === 'root')
  return hot ? 'risk' : 'ok'
}

// Timeline type: the presence of certain categories flips a committed day
// count to an estimate. The category list is [to confirm]; customer‑scope items
// and source_direct items are used as the trigger here.
export function timelineTypeFor(scopeItems) {
  const trips = (scopeItems || []).some((s) => s.path === 'customer_scope' || s.path === 'source_direct')
  return trips ? { type: 'etc', reason: TIMELINE_FLIP_REASON } : { type: 'days_55', reason: null }
}

// Pre‑production tranche. Told as 50% of woodwork + 100% of services; does not
// reproduce the observed 59% on the Bengaluru order. Kept as a function so the
// ratified rule can replace it; orders carry their own schedule via
// milestones.set until then. [to confirm]
export function tranchePctTold(scopeItems, orderValue) {
  const wood = scopeItems.filter((s) => s.path === 'make').reduce((a, s) => a + (s.value || 0), 0)
  const rest = scopeItems.filter((s) => s.path !== 'make' && s.path !== 'customer_scope').reduce((a, s) => a + (s.value || 0), 0)
  return orderValue ? Math.round(((0.5 * wood + rest) / orderValue) * 100) : null
}

export const READINESS_GATE_FIELDS = READINESS_FIELDS.filter((f) => f.gate).map((f) => f.id)

// Obligations: for this role, at this stage, this must be true by this time.
// Each returns an action or null. Order of the list is the order of the queue
// when consequences tie. PM first, then Designer, per D5.
export const OBLIGATIONS = [
  {
    id: 'pm_site_readiness',
    role: 'project_manager',
    tier: 'P1',
    label: 'Site readiness submitted 7 days before expected dispatch',
    evaluate(s, today) {
      const d = s.tasks.dispatch
      if (!d || d.status === 'done' || !s.tasks.produced) return null
      const due = addDays(d.expected, -7)
      if (!s.readiness.complete && diffDays(due, today) <= 3)
        return {
          title: 'Complete site readiness',
          due,
          reason: `Dispatch expected ${fmtD(d.expected)}; ${s.readiness.missing.length} readiness items missing (${s.readiness.missing.slice(0, 3).join(', ')})`,
          response:
            'Confirm civil, electrical and key handover with the customer. Fill the checklist. Dispatch cannot be released until it is complete.',
        }
      return null
    },
  },
  {
    id: 'desk_measurement_gate',
    role: 'order_desk',
    tier: 'P2',
    label: 'Collected to 10% before measurement',
    evaluate(s, today) {
      const m = s.milestones.find((x) => x.id === 'a1')
      const t = s.tasks.site_measurement
      if (!m || m.paid || !t || t.status === 'done' || !t.planned) return null
      if (diffDays(t.expected, today) <= 7)
        return {
          title: 'Collect to 10% before measurement',
          due: t.expected,
          reason: `Booking was ${s.milestones[0] ? s.milestones[0].pct : 5}%; measurement ${fmtD(t.expected)}; ${m.label} ${m.linkSentAt ? `link sent ${fmtD(m.linkSentAt)}` : 'link not sent'}`,
          response: 'Send the link for the balance to 10%. Measurement cannot be booked against an unpaid tranche.',
        }
      return null
    },
  },
  {
    id: 'desk_dispatch_gate',
    role: 'order_desk',
    tier: 'P1',
    label: 'Balance collected before expected dispatch',
    evaluate(s, today) {
      const m = s.milestones.find((x) => x.id === 'balance')
      const d = s.tasks.dispatch
      if (!m || m.paid || !d || d.status === 'done' || !s.tasks.produced || s.tasks.produced.status !== 'done') return null
      if (diffDays(d.expected, today) <= 7)
        return {
          title: 'Collect the pre‑dispatch balance',
          due: d.expected,
          reason: `${m.label} unpaid; link ${m.linkSentAt ? `sent ${fmtD(m.linkSentAt)}` : 'not yet sent'}; dispatch expected ${fmtD(d.expected)}`,
          response: 'Send or resend the payment link. Call the customer if unpaid 3 days after the link. Hold dispatch until received.',
        }
      return null
    },
  },
  {
    id: 'pm_kom_before_production',
    role: 'project_manager',
    tier: 'P2',
    label: 'Kick‑off meeting completed before production start',
    evaluate(s, today) {
      const k = s.tasks.kom_task,
        p = s.tasks.production_start
      if (!k || k.status === 'done' || !p) return null
      if (p.status === 'done' || diffDays(p.expected, today) <= 2)
        return {
          title: 'Hold the kick‑off meeting',
          due: p.expected,
          reason: `Production ${p.status === 'done' ? `started ${fmtD(p.actual)}` : `expected ${fmtD(p.expected)}`}, KOM not done`,
          response: 'Schedule the KOM with the customer and the installation manager. Record it in the plan.',
        }
      return null
    },
  },
  {
    id: 'pm_iqc_after_install',
    role: 'project_manager',
    tier: 'P1',
    label: 'Installation QC held within 7 days of Installed',
    evaluate(s, today) {
      const i = s.tasks.installation,
        q = s.tasks.installation_quality_check
      if (!i || i.status !== 'done' || !q || q.status === 'done') return null
      const days = diffDays(today, i.actual)
      const iqc = s.meetings.filter((m) => m.kind === 'iqc')
      const reschedules = Math.max(0, iqc.length - 1)
      if ((days >= 3 && iqc.length === 0) || reschedules >= 2 || days >= 7)
        return {
          title: 'Hold the installation quality check',
          due: addDays(i.actual, 7),
          reason: `Installed ${fmtD(i.actual)}, ${days} days ago; IQC ${iqc.length ? `rescheduled ${reschedules} times, now ${fmtD(iqc[iqc.length - 1].scheduledFor)}` : 'not scheduled'}`,
          response: 'Fix the IQC date with Install QC and the customer. Do not reschedule again without a recorded reason.',
        }
      return null
    },
  },
  {
    id: 'pm_snags_for_approval',
    role: 'project_manager',
    tier: 'P2',
    label: 'Snags sent for approval within 2 days of being raised',
    evaluate(s, today) {
      const stale = s.snags.filter((x) => x.approval === 'not_sent' && diffDays(today, x.raisedAt) >= 2)
      if (!stale.length) return null
      return {
        title: `Send ${stale.length} snags for approval`,
        due: today,
        reason: `${stale.length} snags raised ${fmtD(stale[0].raisedAt)} still not sent for approval`,
        response: 'Attach fixed photos where done, send the list for approval, schedule rework for the rest.',
      }
    },
  },
  {
    id: 'pm_handover_reason',
    role: 'project_manager',
    tier: 'P1',
    label: 'Handover expected past planned needs a delay reason',
    evaluate(s, today) {
      const h = s.tasks.handover
      if (!h || h.status === 'done' || !(h.expected > h.planned) || h.delayReason) return null
      if (!(s.tasks.production_start && s.tasks.production_start.actual)) return null
      if (s.delayLedger && s.delayLedger.rows.length && s.delayLedger.unexplained.length === 0) return null // every slip behind the move already carries a reason
      return {
        title: 'Record why handover is late',
        due: today,
        reason: `Handover planned ${fmtD(h.planned)}, expected ${fmtD(h.expected)}, no reason recorded`,
        response: 'Record the delay reason against Handover so the customer message and the report say the same thing.',
      }
    },
  },
  {
    id: 'designer_final_qc',
    role: 'designer_1',
    tier: 'P1',
    label: 'Final Design QC approved by the Design due date',
    evaluate(s, today) {
      const q = s.tasks.drawings_quality_check
      if (!q || q.status === 'done') return null
      const rejected = s.artefacts.drawings.filter((d) => d.set === '2d' && d.status === 'rejected')
      const latest = s.artefacts.drawings.filter((d) => d.set === '2d').slice(-1)[0]
      if (rejected.length || diffDays(s.phases.design.due, today) <= 3)
        return {
          title: latest && latest.status === 'rejected' ? `Fix and re‑upload 2D: ${latest.reason}` : 'Get Final Design QC approved',
          due: s.phases.design.due,
          reason: `${rejected.length} rejection${rejected.length === 1 ? '' : 's'} so far${latest && latest.reason ? `, last: ${latest.reason}` : ''}; Design due ${fmtD(s.phases.design.due)}`,
          response: 'Reconcile quote and drawings before uploading. Run the drawings checklist. One upload, one approval.',
        }
      return null
    },
  },
  {
    id: 'designer_pre_production_link',
    role: 'designer_1',
    tier: 'P2',
    label: 'Pre‑production payment link sent within a day of design finalised',
    evaluate(s, today) {
      const m = s.milestones.find((x) => x.id === 'pre_production')
      const f = s.tasks.design_3d_quote_finalisation
      if (!m || m.paid || m.linkSentAt || !f || f.status !== 'done') return null
      if (diffDays(today, f.actual) >= 1)
        return {
          title: 'Send the pre‑production payment link',
          due: addDays(f.actual, 1),
          reason: `Design finalised ${fmtD(f.actual)}, link not sent`,
          response: 'Send the link for the pre‑production tranche. Production cannot start until it is paid.',
        }
      return null
    },
  },
  {
    id: 'cm_google_space',
    role: 'community_manager',
    tier: 'P2',
    label: 'Customer on the communication channel within 2 days of booking',
    evaluate(s, today) {
      const n = s.notifications.find((x) => x.code === 'google_space_not_joined' && !x.clearedAt)
      if (!n) return null
      return {
        title: 'Get the customer onto the Google Space',
        due: addDays(s.bookedAt, 2),
        reason: `Booked ${fmtD(s.bookedAt)}; customer has not joined; all communication must go through it`,
        response: 'Send the reminder. Confirm the added email is the one the customer uses.',
      }
    },
  },
  // ---- Ideal‑experience obligations [PROPOSED]. The role is resolved per order:
  // the delivery owner after production starts, the community manager before.
  {
    id: 'record_reasons',
    role: 'project_manager',
    tier: 'P2',
    label: 'Every slip has a reason on the ledger within a day',
    evaluate(s, today) {
      const un = s.delayLedger.unexplained.filter((r) => r.days > 0)
      if (!un.length) return null
      const design = un.every((r) => r.phase === 'design')
      const owner = design
        ? s.stakeholders.measurement_executive && un.every((r) => ['site_measurement', 'site_masking'].includes(r.taskId))
          ? 'measurement_executive'
          : 'designer_1'
        : s.stakeholders.site_inspector && !s.stakeholders.project_manager
          ? 'site_inspector'
          : 'project_manager'
      const visible = (r) => addDays(s.tasks[r.taskId].planned, Math.max(0, (r.totalSlip || 0) - r.days)) // the day the slip surfaced, net of what it inherited
      const oldest = un.slice().sort((a, b) => visible(a) - visible(b))[0]
      return {
        role: owner,
        title: `Record why ${un.length === 1 ? un[0].label : `${un.length} tasks`} slipped`,
        due: addDays(visible(oldest), 1),
        reason: `${un.reduce((a, r) => a + r.days, 0)} days added without a reason: ${un
          .slice(0, 3)
          .map((r) => `${r.label} +${r.days}`)
          .join(', ')}${un.length > 3 ? '…' : ''}`,
        response:
          'Pick the cause from the list; attribution follows. The system fills in what it can deduce; you correct it where it is wrong.',
      }
    },
  },
  {
    id: 'record_reasons_im',
    role: 'installation_manager',
    tier: 'P2',
    label: 'Unexplained slips older than two days reach the installation manager',
    evaluate(s, today) {
      if (!s.tasks.production_start.actual || !s.stakeholders.installation_manager) return null
      const un = s.delayLedger.unexplained.filter(
        (r) =>
          r.days > 0 &&
          r.phase !== 'design' &&
          diffDays(today, addDays(s.tasks[r.taskId].planned, Math.max(0, (r.totalSlip || 0) - r.days))) >= 2
      )
      if (!un.length) return null
      return {
        title: `${un.length === 1 ? 'One slip' : `${un.length} slips`} on this home still have no reason`,
        due: today,
        reason: `${un.map((r) => `${r.label} +${r.days}`).join(', ')}; the project manager has not recorded why`,
        response:
          'Record the cause yourself or make sure the PM does today. Unexplained days cannot be attributed and will not appear in the RCA.',
      }
    },
  },
  {
    id: 'pm_vendor_new_date',
    role: 'project_manager',
    tier: 'P2',
    label: 'A vendor past its date gives a new one the same day',
    evaluate(s, today) {
      const late = Object.values(s.vendorItems).filter((v) => !v.deliveredAt && v.eta && v.eta < today && !(v.newEta && v.newEta >= today))
      if (!late.length) return null
      const v = late[0]
      const item = (s.scope.find((x) => x.id === v.itemId) || { label: v.itemId }).label.replace(/,.*$/, '')
      return {
        title: `Get a new date from ${v.vendor || 'the vendor'} for the ${item.toLowerCase()}`,
        due: today,
        reason: `Due ${fmtD(v.eta)}, not delivered, no new date; installation ${fmtD(s.tasks.installation.expected)} needs it`,
        response:
          'Call the vendor, record the new date on the PO. If it lands after installation, plan the fit as a return visit and tell the customer.',
      }
    },
  },
  {
    id: 'owner_tell_customer',
    role: 'project_manager',
    tier: 'P1',
    label: 'Customer told the same day the expected handover moves past what they were told',
    evaluate(s, today) {
      if (!s.promise || !s.promise.stale) return null
      const told = s.promise.current
      const owner = s.tasks.production_start.actual && s.stakeholders.project_manager ? 'project_manager' : 'community_manager'
      return {
        role: owner,
        title: 'Tell the customer the handover date has moved',
        due: today,
        reason: `Told ${fmtD(told.date)} on ${fmtD(told.at)} by ${told.channel || 'us'}; now expected ${fmtD(s.handover.expected)}, ${s.promise.drift} days later. Nothing said since.`,
        response:
          'Call first, then confirm on the Google Space with the reason. Record the revised promise so every surface, and the customer, hold the same date.',
      }
    },
  },
  {
    id: 'owner_next_touch',
    role: 'community_manager',
    tier: 'P2',
    label: 'A next customer touch is always planned',
    evaluate(s, today) {
      if (s.tasks.handover.actual || s.status === 'cancelled' || s.status === 'on_hold' || !s.bookedAt) return null
      if (s.touch.next) return null
      const owner = s.tasks.production_start.actual && s.stakeholders.project_manager ? 'project_manager' : 'community_manager'
      const last = s.touch.last
      return {
        role: owner,
        title: 'Plan the next customer touch',
        due: today,
        reason: last
          ? `Last contact ${fmtD(last.at)} (${last.kind.replace('_', ' ')}), ${s.touch.silenceDays} days ago; nothing planned next`
          : 'No contact recorded and nothing planned',
        response: 'Fix the next call, visit or meeting and record it. The customer should always know when they will next hear from us.',
      }
    },
  },
  {
    id: 'escalation_response',
    role: 'project_manager',
    tier: 'P1',
    label: 'Escalation resolved within its level SLA',
    evaluate(s, today) {
      const open = s.escalations.filter((x) => !x.resolvedAt)
      if (!open.length) return null
      const x = open[0]
      const lvl = ESCALATION_LEVELS[x.level] || ESCALATION_LEVELS.L1
      const age = diffDays(today, x.raisedAt)
      if (age < lvl.slaDays) return null
      return {
        role: x.owner,
        title: `Resolve escalation ${x.id} (${x.level})`,
        due: addDays(x.raisedAt, lvl.slaDays),
        reason: `Raised ${fmtD(x.raisedAt)} by the ${x.raisedBy}, ${age} day${age === 1 ? '' : 's'} ago, SLA ${lvl.slaDays}: ${x.about}`,
        response:
          'Call the customer, agree the fix and the date, record the resolution. If it cannot be fixed at this level, raise it to the next.',
      }
    },
  },
]

const M3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function fmtD(d) {
  if (!d) return '·'
  const x = d instanceof Date ? d : new Date(d)
  return Number.isNaN(x.getTime()) ? '·' : `${String(x.getDate()).padStart(2, '0')} ${M3[x.getMonth()]}`
}
