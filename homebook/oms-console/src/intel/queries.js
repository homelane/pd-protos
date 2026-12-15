// The query registry. Every list, count and sentence on any screen is the
// answer to a named query here, and Ask runs the same queries. So a screen and
// an answer can never disagree, and every sentence can be asked "why".
// A query: label, definition, and run(states, params, ctx) → { rows, cites, text }.
// Filters compose: a book query is a filter chain over scoped states.
import { marginFor, costByArea, lossesByParty, lossesByKind, qualityMetrics } from '../data/bill.js'
import { RATE_CARD } from '../data/rates.js'
import { riskFor, cancelRisk, unansweredHours } from '../model/predict.js'
import { FAULT_AREAS, FAULT_OF_FAMILY, PARTIES, LOSS_KINDS } from '../model/vocab.js'
import { TASK_BY_ID, ROLE_BY_ID, MOOD_BY_ID, MEETING_LABELS, REASON_FAMILIES, ATTRIBUTIONS } from '../model/vocab.js'
import { METRICS } from '../model/metrics.js'
import { PAYMENT_VIEW } from '../model/permissions.js'
import { fmtD } from '../model/rules.js'
import { diffDays } from '../lib/dates.js'

const inrQ = (n) => (n == null ? '·' : n >= 1e5 ? `₹${(n / 1e5).toFixed(n % 1e5 === 0 ? 0 : 1)}L` : `₹${Number(n).toLocaleString('en-IN')}`)
const first = (s) => (s.customer.name || s.id).split(' ')[0]
const who = (s) => `${s.customer.name} · ${s.site.city}`
const n = (k, one, many) => `${k} ${k === 1 ? one : many || one + 's'}`

// ---- Filters. Each takes a state and returns true. Named so the planner can compose them from words.
export const FILTERS = {
  active: { words: ['active'], test: (s) => !['handed_over', 'cancelled'].includes(s.status) },
  late: { words: ['late', 'breach', 'behind', 'slipping', 'overdue'], test: (s) => s.handover.health === 'breach' },
  at_risk: { words: ['risk', 'at risk', 'blocked'], test: (s) => s.handover.health === 'risk' },
  not_ok: { words: ['trouble', 'attention', 'problem'], test: (s) => s.handover.health !== 'ok' },
  not_told: { words: ['not told', 'not been told', 'untold', 'drift'], test: (s) => s.promise.stale },
  no_next_touch: { words: ['no next', 'next touch', 'silent', 'nothing planned'], test: (s) => !s.touch.next && !s.tasks.handover.actual },
  unhappy: { words: ['unhappy', 'frustrated', 'anxious', 'upset'], test: (s) => ['frustrated', 'anxious'].includes(s.pulse.latest) },
  escalated: { words: ['escalat'], test: (s) => s.escalations.some((x) => !x.resolvedAt) },
  snags_open: { words: ['snag'], test: (s) => s.snags.some((x) => x.status === 'open') },
  rework_open: { words: ['rework'], test: (s) => s.rework.some((x) => !x.doneAt) },
  sequence_broken: { words: ['sequence', 'out of sequence', 'rule broken', 'site rule'], test: (s) => s.violations.length > 0 },
  ceiling_gap: {
    words: ['ceiling gap', 'coordination', 'idle site', 'material waited', 'material wait', 'after the ceiling', 'ceiling to delivery'],
    test: (s) => !!s.coordination && s.coordination.gapDays > 3,
  },
  scope_unrevised: { words: ['descoped', 'scope changed', 'not revised', 'unrevised'], test: (s) => s.unrevisedScope.length > 0 },
  short_shipment: { words: ['short shipment', 'missing items', 'delivery short'], test: (s) => s.shortfalls.some((x) => !x.resolvedAt) },
  unrecorded: { words: ['unrecorded', 'not recorded'], test: (s) => s.voice.unrecorded > 0 },
  escalated_ask: {
    words: ['escalated ask', 'missed the sla', 'escalated to the installation manager', 'asks escalated'],
    test: (s) => s.sop.escalated > 0,
  },
  open_ask: { words: ['open ask', 'unanswered ask', 'asks open'], test: (s) => s.sop.open > 0 },
  waiting_on_customer: {
    words: ['waiting on', 'waiting for the customer', 'customer to do', 'owe'],
    test: (s) => s.customerActions.length > 0,
  },
  money_gate: {
    words: ['payment', 'unpaid', 'money', 'collect', 'balance', 'waiting on money'],
    test: (s) =>
      Object.values(s.gates).some((g) => !g.cleared && s.tasks[g.taskId].status !== 'done' && g.blockers.some((b) => /unpaid/.test(b))),
  },
  gates_blocked: {
    words: ['gate', 'threshold', 'not met'],
    test: (s) =>
      Object.values(s.gates).some(
        (g) => !g.cleared && s.tasks[g.taskId].status !== 'done' && diffDays(s.tasks[g.taskId].expected, s.today) <= 10
      ),
  },
  spoken_at_risk: {
    words: ['spoken', 'said', 'commitment'],
    test: (s) => s.commitments.some((c) => c.status === 'at_risk' || c.status === 'missed'),
  },
  expectation_open: { words: ['expectation', 'unreflected'], test: (s) => s.expectations.some((x) => x.status === 'open') },
  deadline_tight: {
    words: ['deadline', 'ceremony', 'lease', 'move in', 'moving'],
    test: (s) => s.dateDriver && s.dateDriver.slack != null && s.dateDriver.slack <= 7,
  },
  handover_30: {
    words: ['handover', 'this month', 'coming', 'next 30'],
    test: (s) => s.handover.planned && diffDays(s.handover.planned, s.today) >= 0 && diffDays(s.handover.planned, s.today) <= 30,
  },
  handover_7: {
    words: ['this week', 'next 7', 'seven days'],
    test: (s) => s.handover.expected && diffDays(s.handover.expected, s.today) >= 0 && diffDays(s.handover.expected, s.today) <= 7,
  },
  in_design: {
    words: ['design', 'designing'],
    test: (s) => s.status === 'design_in_progress' || s.status === 'order_booked' || s.status === 'design_signed_off',
  },
  in_production: {
    words: ['production', 'factory', 'producing'],
    test: (s) => ['r2p_done', 'in_production', 'dispatched'].includes(s.status),
  },
  installing: { words: ['install', 'installing', 'on site'], test: (s) => ['delivered_at_site', 'installed'].includes(s.status) },
  voice_pre_ob: { words: ['voice', 'captured', 'transcri'], test: (s) => s.iterations.voiceCaptured },
  designcafe: { words: ['designcafe', 'design cafe', 'dc '], test: (s) => s.brand === 'designcafe' },
  homelane: { words: ['homelane'], test: (s) => s.brand === 'homelane' },
}
export function applyFilters(states, names, city) {
  return states.filter(
    (s) => (!city || (s.site.city || '').toLowerCase() === city.toLowerCase()) && names.every((k) => FILTERS[k] && FILTERS[k].test(s))
  )
}
export function filtersFromWords(q) {
  const ql = q.toLowerCase()
  return Object.entries(FILTERS)
    .filter(([k, f]) => k !== 'active' && f.words.some((w) => ql.includes(w)))
    .map(([k]) => k)
}

// ---- Home queries. One home, one question. Return blocks plus cites; the same code the profile sentences use.
const cite = (set, ...eids) => eids.filter(Boolean).forEach((e) => set.add(e))
export const HOME_QUERIES = {
  standing: {
    label: 'Where it stands',
    definition: 'Status, the customer line, handover planned and expected, health.',
    run: (s, ctx) => {
      const c = new Set()
      s.taskList
        .filter((t) => t.actualEid)
        .slice(-3)
        .forEach((t) => cite(c, t.actualEid))
      s.promises.forEach((p) => cite(c, p.eid))
      return {
        text: `${who(s)}: ${s.statusLabel}. ${s.customerLine}`,
        kv: [
          ['Health', s.handover.health],
          [
            'Handover',
            s.handover.planned ? `planned ${fmtD(s.handover.planned)}, expected ${fmtD(s.handover.expected)}` : 'set at booking',
          ],
          ['Told', s.promise.current ? fmtD(s.promise.current.date) : 'nothing yet'],
          ['Pulse', s.pulse.latest || 'not recorded'],
          ['Next contact', s.touch.next ? fmtD(s.touch.next.at) : 'none planned'],
        ],
        cites: [...c],
      }
    },
  },
  why: {
    label: 'Why it is where it is',
    definition: 'Delay added per task net of what it inherited, with the reason on the ledger; thresholds not met; customer changes.',
    run: (s) => {
      const c = new Set()
      for (const t of s.taskList) {
        ;(t.delayEvents || []).forEach((d) => cite(c, d.eid))
        if (t.expectedEid && t.status !== 'done') cite(c, t.expectedEid)
      }
      s.artefacts.drawings.filter((d) => d.status === 'rejected').forEach((d) => cite(c, d.statusEid))
      s.changes.forEach((x) => cite(c, x.eid))
      s.linksSent.forEach((l) => cite(c, l.eid))
      const late = s.handover.daysToBreach < 0
      const blocked = Object.values(s.gates).filter((g) => !g.cleared && s.tasks[g.taskId].status !== 'done')
      return {
        text: late
          ? `${who(s)} is ${n(-s.handover.daysToBreach, 'day')} late on the ${fmtD(s.handover.planned)} handover; ${s.delayLedger.total} days were added across ${n(s.delayLedger.rows.length, 'task')}, ${s.delayLedger.recoverable} still recoverable.`
          : s.handover.health === 'risk'
            ? `${who(s)} is on time so far, but something is blocked.`
            : `${who(s)} is on plan.`,
        table: {
          cols: ['Where', 'Days added', 'Why', 'Who absorbs', 'Status'],
          rows: s.delayLedger.rows
            .slice(0, 8)
            .map((x) => ({
              cells: [
                x.label,
                `+${x.days}`,
                x.reason
                  ? `${x.reason.familyLabel}: ${x.reason.label}${x.reason.source === 'system' ? ' (deduced)' : ''}`
                  : 'no reason recorded',
                ATTRIBUTIONS[x.attribution] || x.attribution,
                x.recoverable ? 'recoverable' : 'sunk',
              ],
            })),
        },
        note: s.delayLedger.total
          ? `Of ${s.delayLedger.total} days added: ${Object.entries(s.delayLedger.byAttribution)
              .filter(([, v]) => v)
              .map(([k, v]) => `${v} ${ATTRIBUTIONS[k].toLowerCase()}`)
              .join(', ')}.`
          : null,
        kv: blocked.map((g) => [TASK_BY_ID[g.taskId].label, g.blockers.join('; ')]),
        kvTitle: blocked.length ? 'Gates blocked' : null,
        cites: [...c],
      }
    },
  },
  heard: {
    label: 'What the customer said',
    definition: 'Transcript excerpts, decisions, expectation changes, customer messages and contact notes matching the words asked.',
    run: (s, ctx, params) => {
      const kw = params.kw || []
      const m = (t) => !kw.length || kw.some((w) => (t || '').toLowerCase().includes(w))
      const items = []
      s.transcripts
        .filter((t) => m(t.excerpt) || (t.themes || []).some(m))
        .forEach((t) =>
          items.push({ at: t.at, label: `${MEETING_LABELS[t.kind] || t.kind}${t.mood ? ` · ${t.mood}` : ''}`, text: t.excerpt, eid: t.eid })
        )
      s.decisions
        .filter((d) => m(d.topic) || m(d.chosen) || m(d.reason))
        .forEach((d) =>
          items.push({
            at: d.at,
            label: `Decision · ${d.topic}`,
            text: `${d.chosen}. ${d.reason || ''}${d.alternatives.length ? ` Not: ${d.alternatives.join(', ')}.` : ''}`,
            eid: d.eid,
          })
        )
      s.expectations
        .filter((x) => m(x.topic) || m(x.now))
        .forEach((x) =>
          items.push({
            at: x.at,
            label: `Expectation changed · ${x.status}`,
            text: `${x.topic}: ${x.now}${x.was ? ` (was ${x.was})` : ''}`,
            eid: x.eid,
          })
        )
      s.messages
        .filter((x) => x.speakerRole === 'customer' && m(x.text))
        .forEach((x) => items.push({ at: x.at, label: 'Customer message', text: x.text, eid: x.eid }))
      s.contacts
        .filter((x) => m(x.summary))
        .forEach((x) => items.push({ at: x.at, label: `${x.channel}${x.mood ? ` · ${x.mood}` : ''}`, text: x.summary, eid: x.eid }))
      items.sort((a, b) => a.at - b.at)
      return {
        text: items.length
          ? `${who(s)}: ${n(items.length, 'thing')} on the ledger${kw.length ? ` about “${kw.join(' ')}”` : ''}.`
          : `${who(s)}: nothing on the ledger matches${kw.length ? ` “${kw.join(' ')}”` : ''}. ${s.voice.captured} of ${s.voice.sessions} sessions were transcribed.`,
        persona: s.persona,
        quotes: items.slice(0, 8),
        fit: s.designFit,
        cites: items.map((x) => x.eid),
      }
    },
  },
  promise: {
    label: 'What the customer was told',
    definition: 'The written promise and its revisions, spoken commitments against the plan, the customer’s own deadline.',
    run: (s) => {
      const p = s.promise
      return {
        text: p.current
          ? `${who(s)} was told handover ${fmtD(p.current.date)} on ${fmtD(p.current.at)} by ${p.current.channel || 'us'}${p.revisions ? ` after ${n(p.revisions, 'revision')}` : ''}. We now expect ${fmtD(s.handover.expected)}${p.stale ? `, ${p.drift} days later, and the customer has not been told` : ', which holds'}.`
          : `${who(s)}: no promise recorded.`,
        table: s.commitments.length
          ? {
              cols: ['Who said', 'Date said', 'For', 'On', 'Now'],
              rows: s.commitments.map((c) => ({
                cells: [
                  ROLE_BY_ID[c.byRole] ? ROLE_BY_ID[c.byRole].label : c.byRole,
                  fmtD(c.by),
                  c.taskId ? TASK_BY_ID[c.taskId].label : c.what,
                  fmtD(c.at),
                  c.status.replace('_', ' '),
                ],
              })),
            }
          : null,
        note: s.dateDriver
          ? `Why the date matters: ${s.dateDriver.label}${s.dateDriver.by ? ` on ${fmtD(s.dateDriver.by)}, ${s.dateDriver.slack < 0 ? `missed by ${-s.dateDriver.slack}` : `${s.dateDriver.slack} days after expected handover`}` : ''}.`
          : null,
        cites: [
          ...s.promises.map((x) => x.eid),
          ...s.commitments.map((x) => x.eid),
          ...s.notified.filter((x) => /handover|sign/.test(x.about || '')).map((x) => x.eid),
        ],
      }
    },
  },
  waiting: {
    label: 'Waiting on the customer',
    definition: 'Things only the customer can do that a threshold is waiting on, and what each unlocks.',
    run: (s, ctx) => {
      const money = PAYMENT_VIEW[ctx.persona] || 'gates'
      return {
        text: s.customerActions.length
          ? `${who(s)}: ${n(s.customerActions.length, 'thing')} only the customer can do.`
          : `${who(s)}: nothing is waiting on the customer.`,
        table: s.customerActions.length
          ? {
              cols: ['What', 'By', 'Unlocks'],
              rows: s.customerActions.map((a) => ({
                cells: [
                  a.what + (a.amount != null && (money === 'full' || money === 'totals') ? ` (${inrQ(a.amount)})` : ''),
                  a.due ? fmtD(a.due) : '',
                  a.unlocks || '',
                ],
              })),
            }
          : null,
        note: `What the customer sees: “${s.customerLine}”`,
        cites: [...s.linksSent.map((l) => l.eid), s.readiness.eid, ...s.customerTasks.map((x) => x.eid)].filter(Boolean),
      }
    },
  },
  money: {
    label: 'Payments',
    definition: 'Collected against value; tranche schedule; links sent. Amounts only for roles that may see them.',
    run: (s, ctx) => {
      const money = PAYMENT_VIEW[ctx.persona] || 'gates'
      if (money === 'none') return { text: `Payments are hidden for ${ctx.persona.replace('_', ' ')}.`, cites: [] }
      if (money === 'gates' || money === 'own_tranches')
        return {
          text: `${who(s)}: payment thresholds (amounts not shown for ${ctx.persona.replace('_', ' ')}).`,
          kv: s.milestones.map((m) => [
            m.label,
            m.paid ? `cleared ${fmtD(m.paidAt)}` : m.linkSentAt ? `pending, link ${fmtD(m.linkSentAt)}` : 'not yet due',
          ]),
          cites: s.payments.map((p) => p.eid),
        }
      return {
        text: `${who(s)}: collected ${s.money.collectedPct}% of ${inrQ(s.money.approved)}; outstanding ${inrQ(s.money.outstanding)}.`,
        table: {
          cols: ['Tranche', 'Due', 'Paid', 'Link'],
          rows: s.milestones.map((m) => ({
            cells: [
              m.label,
              inrQ(m.amountDue),
              m.paid ? `${inrQ(m.paidAmount)} · ${fmtD(m.paidAt)}` : '·',
              m.linkSentAt ? fmtD(m.linkSentAt) : '·',
            ],
          })),
        },
        cites: [...s.payments.map((p) => p.eid), ...s.linksSent.map((l) => l.eid)],
      }
    },
  },
  snags: {
    label: 'Snags and rework',
    definition: 'Snags by status and approval; rework items with cause and due date.',
    run: (s) => {
      const open = s.snags.filter((x) => x.status === 'open')
      return {
        text: `${who(s)}: ${n(open.length, 'open snag')} of ${s.snags.length}; ${open.filter((x) => x.approval === 'not_sent').length} not yet sent for approval${s.rework.length ? `; ${n(s.rework.filter((x) => !x.doneAt).length, 'rework item')} open` : ''}.`,
        table: s.snags.length
          ? {
              cols: ['Snag', 'Room', 'Product', 'Type', 'Status', 'Approval'],
              rows: s.snags.map((x) => ({ cells: [x.id, x.room, x.product, x.type, x.status, x.approval.replace('_', ' ')] })),
            }
          : null,
        note: s.rework.length
          ? s.rework
              .map((x) => `Rework ${x.id}, ${x.cause}: ${x.what}${x.dueBy ? `, due ${fmtD(x.dueBy)}` : ''}${x.doneAt ? ', done' : ''}`)
              .join(' · ')
          : null,
        cites: [...s.snags.map((x) => x.eid), ...s.rework.map((x) => x.eid)],
      }
    },
  },
  who: {
    label: 'The team',
    definition: 'Stakeholders by role, and handoffs.',
    run: (s) => ({
      text: `${who(s)}: ${Object.values(s.stakeholders).length} people in roles${s.handoffs.length ? `, ${n(s.handoffs.length, 'handoff')}` : ''}.`,
      kv: Object.values(s.stakeholders).map((x) => [ROLE_BY_ID[x.role] ? ROLE_BY_ID[x.role].label : x.role, x.name]),
      note: s.handoffs.length
        ? s.handoffs
            .map(
              (h) => `${ROLE_BY_ID[h.role] ? ROLE_BY_ID[h.role].label : h.role} changed ${fmtD(h.at)}${h.reason ? ` (${h.reason})` : ''}`
            )
            .join('; ')
        : null,
      cites: [],
    }),
  },
  touch: {
    label: 'Contact',
    definition: 'Last contact in either direction, and the next planned; notifications sent.',
    run: (s) => ({
      text: `${who(s)}: last contact ${s.touch.last ? `${fmtD(s.touch.last.at)} (${String(s.touch.last.kind).replace(/_/g, ' ')}), ${n(s.touch.silenceDays, 'day')} ago` : 'none recorded'}. Next: ${s.touch.next ? `${fmtD(s.touch.next.at)}, ${s.touch.next.about}` : 'nothing planned'}. ${n(s.notified.length, 'notification')} sent.`,
      cites: [...s.contacts.map((c) => c.eid), ...s.messages.slice(-3).map((m) => m.eid), ...s.notified.slice(-3).map((x) => x.eid)],
    }),
  },
  rooms: {
    label: 'Room by room',
    definition: 'One state per scope item, with the placed modules and finishes from the current design version.',
    run: (s, ctx, params) => {
      const kw = params.kw || []
      const m = (t) => !kw.length || kw.some((w) => (t || '').toLowerCase().includes(w))
      const rooms = s.rooms.filter((r) => m(r.room) || r.items.some((it) => m(it.label)))
      return {
        text: `${who(s)}: design v${s.design.version || '·'} of ${s.design.versions}, ${n(s.design.modulesPlaced, 'module')} placed; ${s.scopeStatus.filter((x) => ['installed', 'snagged', 'complete'].includes(x.state) && x.path !== 'customer_scope').length} of ${s.scopeStatus.filter((x) => x.path !== 'customer_scope').length} items we deliver are installed or beyond.`,
        table: {
          cols: ['Room', 'Item', 'State', 'In the design'],
          rows: (rooms.length ? rooms : s.rooms).flatMap((r) =>
            r.items.map((it) => ({
              cells: [
                r.room,
                it.label.replace(/,.*$/, ''),
                it.stateLabel,
                (s.design.rooms.find((d) => d.room === r.room) || { modules: [] }).modules
                  .map((mm) => `${mm.qty > 1 ? mm.qty + '× ' : ''}${mm.label}${mm.finishLabel ? ' · ' + mm.finishLabel + (mm.finishFrom === 'catalogue default' ? ' (catalogue default)' : '') : ''}`)
                  .join('; ') || '',
              ],
            }))
          ),
        },
        cites: [...s.artefacts.designs.map((d) => d.eid), ...s.snags.filter((x) => x.status === 'open').map((x) => x.eid)],
      }
    },
  },
  asks: {
    label: 'What the system is asking',
    definition: 'Obligations not yet met on this home, by role, with the reason and the defined response.',
    run: (s) => ({
      text: s.actions.length
        ? `${who(s)}: ${n(s.actions.length, 'ask')} open, ${s.actions.filter((a) => a.tier === 'P1').length} P1.`
        : `${who(s)}: nothing asked; every obligation is met or not yet due.`,
      table: s.actions.length
        ? {
            cols: ['Tier', 'Ask', 'Role', 'Due', 'Why'],
            rows: s.actions.map((a) => ({
              cells: [a.tier, a.title, ROLE_BY_ID[a.role] ? ROLE_BY_ID[a.role].label : a.role, fmtD(a.due), a.reason],
            })),
          }
        : null,
      cites: [],
    }),
  },
  recent: {
    label: 'What changed recently',
    definition: 'The last events on this home, in plain words.',
    run: (s, ctx, params) => {
      const k = params.limit || 6
      const evs = (s.events || []).slice(-k).reverse()
      return {
        text: `${who(s)}: ${n(evs.length, 'recent event')}.`,
        list: evs.map((e) => ({ at: e.at, text: describeEvent(e, s), eid: e.id })),
        cites: evs.map((e) => e.id),
      }
    },
  },
}

// Plain words for an event. Used by "recently" and by the customer page.
export function describeEvent(e, s) {
  const d = e.data || {}
  const A =
    e.actor.kind === 'customer'
      ? 'Customer'
      : e.actor.kind === 'system'
        ? { salesforce: 'Salesforce', spacecraft: 'SpaceCraft', sap: 'SAP', oms: 'OMS', gateway: 'Gateway', asr: 'Voice' }[e.actor.ref] ||
          e.actor.ref
        : ROLE_BY_ID[e.actor.ref]
          ? ROLE_BY_ID[e.actor.ref].label
          : e.actor.ref
  const T = (id) => (TASK_BY_ID[id] ? TASK_BY_ID[id].label : id)
  const item = (id) => {
    const it = (s.scope || []).find((x) => x.id === id)
    return it ? it.label.replace(/,.*$/, '') : id
  }
  switch (e.type) {
    case 'task.done':
      return `${A} marked ${T(d.taskId)} done`
    case 'plan.expected_set':
      return `${A} moved ${T(d.taskId)} to ${fmtD(new Date(d.expected))}${e.reason ? `: ${e.reason}` : ''}`
    case 'task.delayed':
      return `${A} recorded ${T(d.taskId)} delayed to ${fmtD(new Date(d.to))}: ${e.reason || ''}`
    case 'payment.received':
      return `Payment received for ${d.milestoneId}`
    case 'payment.link_sent':
      return `${A} sent the ${d.milestoneId} payment link`
    case 'quote.version':
      return `SpaceCraft generated quote v${d.version}`
    case 'design.version':
      return `SpaceCraft saved design v${d.version}${d.note ? `: ${d.note}` : ''}`
    case 'drawing.version':
      return `SpaceCraft uploaded ${d.set} v${d.version}`
    case 'drawing.status':
      return `Design QC ${d.status} ${d.set} v${d.version}${e.reason ? `: ${e.reason}` : ''}`
    case 'meeting.scheduled':
      return `${A} scheduled ${MEETING_LABELS[d.kind] || d.kind} for ${fmtD(new Date(d.at))}`
    case 'meeting.done':
      return `${MEETING_LABELS[d.kind] || d.kind} held`
    case 'meeting.transcribed':
      return `Session transcribed (${MEETING_LABELS[d.kind] || d.kind}${d.mood ? `, ${d.mood}` : ''})`
    case 'message':
      return `${d.speakerRole === 'customer' ? 'Customer' : A} wrote: ${d.text}`
    case 'customer.contacted':
      return `${A} ${d.direction === 'inbound' ? 'took a call from' : 'called'} the customer${d.mood ? `, ${d.mood}` : ''}: ${d.summary}`
    case 'customer.touch_planned':
      return `Next contact planned ${fmtD(new Date(d.at))}: ${d.about}`
    case 'promise.made':
      return `Customer told handover ${fmtD(new Date(d.handover))}`
    case 'promise.revised':
      return `Customer told handover moved to ${fmtD(new Date(d.handover))}: ${e.reason || ''}`
    case 'snag.raised':
      return `Snag ${d.snagId} raised: ${d.room}, ${d.product}, ${d.type}`
    case 'snag.status':
      return `Snag ${d.snagId} ${d.status || ''} ${d.approval ? `approval ${d.approval}` : ''}`.trim()
    case 'readiness.updated':
      return `${A} updated site readiness (${Object.keys(d.fields || {}).length} fields)`
    case 'notification.sent':
      return `${(d.channel || 'sms').toUpperCase()} sent: ${d.about}`
    case 'escalation.raised':
      return `Escalation ${d.id} raised (${d.level}): ${d.about}`
    case 'escalation.resolved':
      return `Escalation ${d.id} resolved`
    case 'expectation.changed':
      return `Customer changed expectation: ${d.topic}, ${d.now}`
    case 'commitment.heard':
      return `${ROLE_BY_ID[d.byRole] ? ROLE_BY_ID[d.byRole].label : d.byRole} said ${fmtD(new Date(d.by))} for ${T(d.taskId) || d.what}`
    case 'decision.recorded':
      return `Decided ${d.topic}: ${d.chosen}`
    case 'rework.raised':
      return `Rework ${d.id} raised (${d.cause}): ${d.what}`
    case 'delivery.leg':
      return `Delivery: ${d.leg.replace(/_/g, ' ')}${d.lot ? ` (${d.lot})` : ''}`
    case 'vendor.dispatched':
      return `Vendor shipped ${item(d.itemId)}${d.eta ? `, expected ${fmtD(new Date(d.eta))}` : ''}`
    case 'vendor.delivered':
      return `${item(d.itemId)} delivered to the site by the vendor`
    case 'vendor.po_raised':
      return `SAP raised a vendor PO for ${item(d.itemId)}`
    case 'customer_task.done':
      return `Customer task done: ${d.id}`
    case 'rework.done':
      return `Rework ${d.id} done`
    case 'customer_task.set':
      return `Customer task set: ${d.label}${d.expected ? `, now ${fmtD(new Date(d.expected))}` : ''}`
    case 'action.snoozed':
      return `${A} snoozed an ask until ${fmtD(new Date(d.until))}: ${e.reason || ''}`
    case 'stakeholder.assigned':
      return `${d.name || '[person]'} assigned as ${ROLE_BY_ID[d.role] ? ROLE_BY_ID[d.role].label : d.role}${d.replaces ? ` (replacing ${d.replaces})` : ''}`
    case 'order.booked':
      return 'Order booked'
    case 'order.created':
      return 'Customer created in Salesforce'
    default:
      return `${A}: ${e.type.replace(/[._]/g, ' ')}`
  }
}

// ---- Book queries. A filter chain and a shape of answer.
export const BOOK_QUERIES = {
  list: {
    label: 'Homes',
    definition: 'Homes in scope that pass every filter, one line each.',
    run: (states, ctx, p) => {
      const rows = applyFilters(states, ['active', ...(p.filters || [])], p.city).sort(
        (a, b) => (a.handover.daysToBreach ?? 999) - (b.handover.daysToBreach ?? 999)
      )
      return {
        text: `${n(rows.length, 'home')}${p.filters && p.filters.length ? ` ${p.filters.map((f) => f.replace(/_/g, ' ')).join(', ')}` : ''}${p.city ? ` in ${p.city}` : ''} of ${states.length} in your scope.`,
        table: {
          cols: ['Home', 'Where it stands', 'Told', 'Expected', 'Fix'],
          rows: rows.map((s) => ({
            href: `#/orders/${encodeURIComponent(s.id)}`,
            cells: [
              who(s),
              s.statusLabel,
              s.promise.current ? fmtD(s.promise.current.date) : '·',
              fmtD(s.handover.expected),
              s.actions[0] ? s.actions[0].title : '·',
            ],
          })),
        },
        cites: [],
      }
    },
  },
  count: {
    label: 'How many',
    definition: 'The number of homes in scope passing every filter.',
    run: (states, ctx, p) => {
      const k = applyFilters(states, ['active', ...(p.filters || [])], p.city).length
      return {
        text: `${n(k, 'home')}${p.filters && p.filters.length ? ` ${p.filters.map((f) => f.replace(/_/g, ' ')).join(', ')}` : ''}${p.city ? ` in ${p.city}` : ''}, of ${states.length} in your scope.`,
        cites: [],
      }
    },
  },
  disappoint: {
    label: 'Who will be disappointed this week',
    definition:
      'Homes where the expected handover is past what the customer was told, or the customer’s own deadline is within 7 days of it, or the last contact was unhappy; with the one action that would help.',
    run: (states) => {
      const rows = applyFilters(states, ['active'])
        .filter((s) => s.promise.stale || FILTERS.deadline_tight.test(s) || FILTERS.unhappy.test(s))
        .slice(0, 5)
      return {
        text: rows.length
          ? `${n(rows.length, 'home')} could disappoint a customer this week.`
          : 'No home is set to disappoint a customer this week.',
        list: rows.map((s) => ({
          href: `#/orders/${encodeURIComponent(s.id)}`,
          text: `${who(s)}: ${s.promise.stale ? `told ${fmtD(s.promise.current.date)}, expected ${fmtD(s.handover.expected)}, not yet told` : FILTERS.unhappy.test(s) ? `${s.pulse.latest} at last contact` : `${s.dateDriver.label} ${fmtD(s.dateDriver.by)}, ${s.dateDriver.slack} days of slack`}. ${s.actions[0] ? `Fix: ${s.actions[0].title.toLowerCase()}.` : ''}`,
          home: s.id,
          action: s.actions[0] || null,
        })),
        cites: [],
      }
    },
  },
  money_gates: {
    label: 'Thresholds waiting on money',
    definition: 'Homes where a threshold within 10 days is held by an unpaid tranche.',
    run: (states) => {
      const rows = applyFilters(states, ['active', 'money_gate'])
      return {
        text: rows.length ? `${n(rows.length, 'threshold')} waiting on money.` : 'No threshold is waiting on money.',
        list: rows.map((s) => {
          const m = s.milestones.find((x) => !x.paid)
          return {
            href: `#/orders/${encodeURIComponent(s.id)}`,
            text: `${who(s)}: ${m ? m.label : 'tranche'} ${m && m.linkSentAt ? `link sent ${fmtD(m.linkSentAt)}` : 'link not sent'}; ${Object.values(s.gates).find((g) => !g.cleared && g.blockers.some((b) => /unpaid/.test(b))) ? TASK_BY_ID[Object.values(s.gates).find((g) => !g.cleared && g.blockers.some((b) => /unpaid/.test(b))).taskId].label : 'gate'} waits.`,
            home: s.id,
            milestoneId: m ? m.id : null,
          }
        }),
        cites: [],
      }
    },
  },
  versions: {
    label: 'Quote versions to book',
    definition: METRICS.versions_to_book.definition,
    run: (states) => {
      const l = states.filter((s) => s.iterations.versionsToBook)
      const avg = (list) => (list.length ? (list.reduce((a, s) => a + s.iterations.versionsToBook, 0) / list.length).toFixed(1) : '·')
      const v = l.filter((s) => s.iterations.voiceCaptured),
        nv = l.filter((s) => !s.iterations.voiceCaptured)
      return {
        text: `Quote versions to book: ${avg(v)} with voice capture before booking (${n(v.length, 'home')}), ${avg(nv)} without (${n(nv.length, 'home')}). Voice coverage across the journey ${Math.round(states.reduce((a, s) => a + s.voice.coveragePct, 0) / Math.max(1, states.length))}%.`,
        table: {
          cols: ['Home', 'To book', 'To R2P', 'Total', 'Pre‑OB captured'],
          rows: states.map((s) => ({
            href: `#/orders/${encodeURIComponent(s.id)}`,
            cells: [
              who(s),
              String(s.iterations.versionsToBook ?? '·'),
              String(s.iterations.versionsToR2P ?? '·'),
              String(s.iterations.versionsTotal),
              s.iterations.voiceCaptured ? 'yes' : 'no',
            ],
          })),
        },
        cites: [],
      }
    },
  },
  on_time: {
    label: 'On time against what the customer was told',
    definition: 'Homes whose expected handover is on or before the date the customer was last told, over active homes.',
    run: (states) => {
      const act = applyFilters(states, ['active'])
      const ok = act.filter((s) => s.promise.current && !s.promise.stale)
      const late = act.filter((s) => s.handover.daysToBreach < 0)
      return {
        text: `${ok.length} of ${n(act.length, 'active home')} ${ok.length === 1 ? 'is' : 'are'} on time against what the customer was told; ${late.length} ${late.length === 1 ? 'is' : 'are'} late against the plan${late.length ? `, by ${Math.round(late.reduce((a, s) => a - s.handover.daysToBreach, 0) / late.length)} days on average` : ''}.`,
        cites: [],
      }
    },
  },
  not_told: {
    label: 'Customers not yet told',
    definition: 'Homes where the expected handover moved past the date the customer was last told.',
    run: (states) => {
      const rows = applyFilters(states, ['active', 'not_told'])
      return {
        text: rows.length
          ? `${n(rows.length, 'customer')} ${rows.length === 1 ? 'has' : 'have'} not been told the handover moved: ${rows.map((s) => `${first(s)} (${s.promise.drift} days)`).join(', ')}.`
          : 'Every customer has been told the date we are working to.',
        list: rows.map((s) => ({
          href: `#/orders/${encodeURIComponent(s.id)}`,
          text: `${who(s)}: told ${fmtD(s.promise.current.date)}, expected ${fmtD(s.handover.expected)}`,
          home: s.id,
          action: s.actions.find((a) => a.obligationId === 'owner_tell_customer') || null,
        })),
        cites: rows.flatMap((s) => s.promises.map((p) => p.eid)),
      }
    },
  },
  waiting_on_customers: {
    label: 'Waiting on customers',
    definition: 'Everything only customers can do across the scope.',
    run: (states) => {
      const rows = applyFilters(states, ['active', 'waiting_on_customer'])
      return {
        text: `${rows.reduce((a, s) => a + s.customerActions.length, 0)} things waiting on customers across ${n(rows.length, 'home')}.`,
        list: rows.flatMap((s) =>
          s.customerActions.map((a) => ({
            href: `#/orders/${encodeURIComponent(s.id)}`,
            text: `${first(s)}: ${a.what}${a.unlocks ? ` (unlocks ${a.unlocks})` : ''}`,
            home: s.id,
          }))
        ),
        cites: [],
      }
    },
  },
  losses_party: {
    label: 'Who caused our losses, and who paid',
    definition: 'Gross loss by the party that caused it, what vendors were debited, and what stayed with us.',
    run: (states) => {
      const P = lossesByParty(states)
      const rows = Object.entries(P).sort((a, b) => b[1].gross - a[1].gross)
      const gross = rows.reduce((a, [, v]) => a + v.gross, 0),
        rec = rows.reduce((a, [, v]) => a + v.recovered, 0)
      return {
        text: `${inr(gross)} of loss across ${new Set(rows.flatMap(([, v]) => [...v.homes])).size} homes; ${inr(rec)} debited to vendors; ${inr(gross - rec)} stayed with us. ${rows[0] ? `${PARTIES[rows[0][0]] ? PARTIES[rows[0][0]].label : rows[0][0]} caused the most.` : ''}`,
        table: {
          cols: ['Party', 'Homes', 'Gross', 'Vendor paid', 'Net to us'],
          rows: rows.map(([k, v]) => ({
            href: `#/homes?party=${k}&status=all`,
            cells: [PARTIES[k] ? PARTIES[k].label : k, String(v.homes.size), inr(v.gross), inr(v.recovered), inr(v.net)],
          })),
        },
        cites: [],
      }
    },
  },
  quality: {
    label: 'On time, first time right, first time complete',
    definition:
      'Share of handed‑over homes on time when the customer added no delay; share of installed homes with no rework, no failed service and at most three snags; share completed in one visit with nothing short and one quality check.',
    run: (states) => {
      const q = qualityMetrics(states)
      return {
        text: `On time with no customer delay: ${q.otdClean.pct == null ? '·' : q.otdClean.pct + '%'} of ${q.otdClean.n} handed over. First time right: ${q.ftr.pct == null ? '·' : q.ftr.pct + '%'} of ${q.ftr.n} installed. First time complete: ${q.ftc.pct == null ? '·' : q.ftc.pct + '%'}.`,
        table: {
          cols: ['Measure', 'Homes judged', 'Share'],
          rows: [
            ['On time, no customer delay', q.otdClean, 'otd=yes'],
            ['On time, all', q.otd, ''],
            ['First time right', q.ftr, 'ftr=yes'],
            ['First time complete', q.ftc, ''],
          ].map(([l, v, f]) => ({
            href: `#/homes?status=all${f ? '&' + f : ''}`,
            cells: [l, String(v.n), v.pct == null ? '·' : `${v.pct}%`],
          })),
        },
        cites: [],
      }
    },
  },
  fault_cost: {
    label: 'Which fault area costs us most',
    definition:
      'Rupees of unplanned cost and guarantee exposure by fault area, with homes touched. The guarantee does not pay for the customer’s own delays, so their days carry no rupees.',
    run: (states) => {
      const A = costByArea(states)
      const rows = Object.entries(A)
        .map(([k, v]) => [k, { homes: v.homes, days: v.days, rupees: v.total }])
        .sort((a, b) => b[1].rupees - a[1].rupees)
      return {
        text: `${rows[0] ? `${FAULT_AREAS[rows[0][0]].label} costs most: ${inr(rows[0][1].rupees)} across ${rows[0][1].homes.size} homes.` : 'No cost.'} Total ${inr(rows.reduce((a, [, v]) => a + v.rupees, 0))}.`,
        table: {
          cols: ['Area', 'Homes', 'Days', 'Rupees'],
          rows: rows.map(([k, v]) => ({
            href: `#/homes?issue=${k}`,
            cells: [FAULT_AREAS[k].label, String(v.homes.size), String(v.days), inr(v.rupees)],
          })),
        },
        cites: [],
      }
    },
  },
  cancel_forecast: {
    label: 'Likely to lose on the order book',
    definition: 'Homes booked and not yet at R2P by cancellation risk level, expected losses and margin exposed.',
    run: (states) => {
      const ob = states
        .filter((s) => s.bookedAt && !s.tasks.ready_to_produce.actual && s.status !== 'cancelled')
        .map((s) => ({ s, c: cancelRisk(s) }))
      const high = ob.filter((x) => x.c.level === 'high')
      const exp = ob.reduce((a, x) => a + x.c.p, 0)
      return {
        text: `${ob.length} homes on the order book before R2P; ${high.length} likely to cancel; expected losses about ${Math.round(exp)} homes; ${inr(ob.reduce((a, x) => a + (x.c.marginAtRisk || 0), 0))} of margin exposed.`,
        table: {
          cols: ['Paid', 'Homes', 'Likely', 'Margin exposed'],
          rows: [
            ['5', 'Booking only'],
            ['10', '10%'],
            ['20+', '20% and above'],
          ].map(([k, l]) => {
            const list = ob.filter((x) => (x.c.paid >= 20 ? '20+' : x.c.paid >= 10 ? '10' : '5') === k)
            return {
              href: `#/homes?paid=${encodeURIComponent(k)}`,
              cells: [
                l,
                String(list.length),
                String(list.filter((x) => x.c.level === 'high').length),
                inr(list.reduce((a, x) => a + (x.c.marginAtRisk || 0), 0)),
              ],
            }
          }),
        },
        cites: [],
      }
    },
  },
  cancelled: {
    label: 'Lost to cancellations',
    definition: 'Homes cancelled after booking, where they left, and the margin gone.',
    run: (states) => {
      const c = states.filter((s) => s.status === 'cancelled')
      const by = { 'before measurement': 0, 'after measurement': 0, 'after design finalised': 0 }
      for (const s of c)
        by[
          s.tasks.design_3d_quote_finalisation.actual
            ? 'after design finalised'
            : s.tasks.site_measurement.actual
              ? 'after measurement'
              : 'before measurement'
        ]++
      return {
        text: `${c.length} homes cancelled; ${inr(c.reduce((a, s) => a + Math.round((s.value || 0) * 0.42), 0))} of planned margin gone; none after R2P.`,
        table: {
          cols: ['Where they left', 'Homes'],
          rows: Object.entries(by).map(([k, n]) => ({ href: '#/homes?status=cancelled', cells: [k, String(n)] })),
        },
        cites: [],
      }
    },
  },
  risk_city: {
    label: 'Delivery risk by city',
    definition: 'High delivery‑risk homes and money at stake by city.',
    run: (states) => {
      const by = {}
      for (const s of states.filter((s) => s.bookedAt && !s.tasks.handover.actual && s.status !== 'cancelled')) {
        const r = riskFor(s, RATE_CARD)
        const k = s.site.city
        by[k] = by[k] || { n: 0, high: 0, cost: 0 }
        by[k].n++
        if (r.level === 'high') by[k].high++
        by[k].cost += r.costAtRisk
      }
      const rows = Object.entries(by).sort((a, b) => b[1].cost - a[1].cost)
      return {
        text: `${rows[0] ? `${rows[0][0]} carries the most at stake: ${inr(rows[0][1].cost)} on ${rows[0][1].high} high‑risk homes.` : 'No live homes.'}`,
        table: {
          cols: ['City', 'Live', 'High risk', 'At stake'],
          rows: rows
            .slice(0, 12)
            .map(([k, v]) => ({
              href: `#/prediction?city=${encodeURIComponent(k)}`,
              cells: [k, String(v.n), String(v.high), inr(v.cost)],
            })),
        },
        cites: [],
      }
    },
  },
  sop: {
    label: 'SOP compliance by project manager',
    definition:
      'Asks the system raised, share answered within the SOP hours, median hours to answer, and asks escalated, per project manager.',
    run: (states) => {
      const by = {}
      for (const s of states) {
        const k = s.stakeholders.project_manager ? s.stakeholders.project_manager.name : 'before a PM is assigned'
        by[k] = by[k] || { asks: 0, closed: 0, within: 0, esc: 0, hrs: [] }
        for (const x of s.trail) {
          by[k].asks++
          if (x.closedAt) {
            by[k].closed++
            by[k].hrs.push(x.hours)
            if (x.withinSla) by[k].within++
          }
          if (x.escalatedAt) by[k].esc++
        }
      }
      const all = Object.values(by)
      const asks = all.reduce((a, v) => a + v.asks, 0),
        closed = all.reduce((a, v) => a + v.closed, 0),
        within = all.reduce((a, v) => a + v.within, 0)
      return {
        text: `${asks} asks raised across the scope; ${closed ? Math.round((within / closed) * 100) : 0}% answered within the SOP hours; ${all.reduce((a, v) => a + v.esc, 0)} escalated.`,
        table: {
          cols: ['Project manager', 'Asks', 'In time', 'Median hours', 'Escalated'],
          rows: Object.entries(by)
            .sort((a, b) => b[1].asks - a[1].asks)
            .map(([k, v]) => {
              const h = v.hrs.slice().sort((a, b) => a - b)
              return {
                href: `#/homes?q=${encodeURIComponent(k.startsWith('before') ? '' : k)}`,
                cells: [
                  k,
                  String(v.asks),
                  v.closed ? `${Math.round((v.within / v.closed) * 100)}%` : '·',
                  h.length ? String(h[Math.floor(h.length / 2)]) : '·',
                  String(v.esc),
                ],
              }
            }),
        },
        cites: [],
      }
    },
  },
  by_pm: {
    label: 'Load by project manager',
    definition: 'Homes, late homes and open asks per project manager.',
    run: (states) => {
      const by = {}
      for (const s of applyFilters(states, ['active'])) {
        const k = s.stakeholders.project_manager ? s.stakeholders.project_manager.name : 'unassigned'
        by[k] = by[k] || { homes: 0, late: 0, asks: 0 }
        by[k].homes++
        if (s.handover.health === 'breach') by[k].late++
        by[k].asks += s.actions.length
      }
      return {
        text: `${Object.keys(by).length} project managers.`,
        table: {
          cols: ['Project manager', 'Homes', 'Late', 'Asks'],
          rows: Object.entries(by)
            .sort((a, b) => b[1].asks - a[1].asks)
            .map(([k, v]) => ({
              href: `#/homes?q=${encodeURIComponent(k === 'unassigned' ? '' : k)}`,
              cells: [k, String(v.homes), String(v.late), String(v.asks)],
            })),
        },
        cites: [],
      }
    },
  },
  recent: {
    label: 'Recently on your homes',
    definition: 'The latest events across the scope, in plain words.',
    run: (states, ctx, p) => {
      const evs = states
        .flatMap((s) => (s.events || []).slice(-4).map((e) => ({ e, s })))
        .sort((a, b) => b.e.at - a.e.at)
        .slice(0, p.limit || 6)
      return {
        text: `${n(evs.length, 'recent event')}.`,
        list: evs.map(({ e, s }) => ({
          href: `#/orders/${encodeURIComponent(s.id)}`,
          text: `${first(s)}: ${describeEvent(e, s)}`,
          at: e.at,
          eid: e.id,
        })),
        cites: evs.map((x) => x.e.id),
      }
    },
  },
  causes: {
    label: 'Why homes slip',
    definition: 'Days of delay added across the scope, by cause family and by who absorbs them: customer, us, vendor, or unexplained.',
    run: (states) => {
      const act = applyFilters(states, ['active'])
      const fam = {},
        att = { customer: 0, us: 0, vendor: 0, unexplained: 0 }
      let total = 0
      for (const s of act) {
        total += s.delayLedger.total
        for (const [k, v] of Object.entries(s.delayLedger.byFamily || {})) fam[k] = (fam[k] || 0) + v
        for (const [k, v] of Object.entries(s.delayLedger.byAttribution || {})) att[k] = (att[k] || 0) + v
      }
      const rows = Object.entries(fam).sort((a, b) => b[1] - a[1])
      return {
        text: total
          ? `${total} days of delay across ${n(act.filter((s) => s.delayLedger.total).length, 'home')}: ${att.customer} on the customer, ${att.us} on us, ${att.vendor} on vendors, ${att.unexplained} unexplained.`
          : 'No delay recorded in scope.',
        table: {
          cols: ['Cause', 'Days', 'Share', 'Absorbed by'],
          rows: rows
            .map(([k, v]) => ({
              href: `#/homes?health=issue`,
              cells: [
                REASON_FAMILIES[k] ? REASON_FAMILIES[k].label : k,
                String(v),
                `${Math.round((v / Math.max(1, total)) * 100)}%`,
                ATTRIBUTIONS[(REASON_FAMILIES[k] || {}).attribution] || '',
              ],
            }))
            .concat(
              att.unexplained
                ? [
                    {
                      href: '#/attention?issue=plan',
                      cells: [
                        'Unexplained',
                        String(att.unexplained),
                        `${Math.round((att.unexplained / Math.max(1, total)) * 100)}%`,
                        'nobody yet',
                      ],
                    },
                  ]
                : []
            ),
        },
        cites: [],
      }
    },
  },
  my_asks: {
    label: 'What I do today',
    definition: 'The system’s asks of this role across the scope, by consequence.',
    run: (states, ctx) => {
      const acts = states
        .flatMap((s) => s.actions.filter((a) => !a.snoozed && (!ctx.role || a.role === ctx.role)).map((a) => ({ ...a, s })))
        .sort((a, b) => (a.tier > b.tier ? 1 : a.tier < b.tier ? -1 : a.due - b.due))
      return {
        text: acts.length
          ? `${n(acts.length, 'ask')} today, ${acts.filter((a) => a.tier === 'P1').length} P1.`
          : 'Nothing asked of you today. Every obligation on your homes is met or not yet due.',
        list: acts.map((a) => ({
          href: `#/orders/${encodeURIComponent(a.s.id)}`,
          text: `${first(a.s)}: ${a.title.toLowerCase()}. ${a.reason}`,
          home: a.s.id,
          action: a,
          tier: a.tier,
        })),
        cites: [],
      }
    },
  },
}

export function runHome(name, s, ctx, params = {}) {
  const q = HOME_QUERIES[name]
  if (!q) return null
  return { name, label: q.label, definition: q.definition, ...q.run(s, ctx, params) }
}
export function runBook(name, states, ctx, params = {}) {
  const q = BOOK_QUERIES[name]
  if (!q) return null
  return { name, label: q.label, definition: q.definition, ...q.run(states, ctx, params) }
}

// What the book is saying today: a few sentences with the question that opens each. Leadership scope.
export function insightsFor(states) {
  const live = states.filter((s) => s.bookedAt && !s.tasks.handover.actual && s.status !== 'cancelled')
  const out = []
  const ob = live.filter((s) => !s.tasks.ready_to_produce.actual).map((s) => ({ s, c: cancelRisk(s) }))
  const high = ob.filter((x) => x.c.level === 'high')
  if (high.length)
    out.push({
      text: `${high.length} homes on the order book are likely to cancel; ${high.filter((x) => x.c.paid < 10).length} are at the booking amount only. ${inr(high.reduce((a, x) => a + (x.c.marginAtRisk || 0), 0))} of margin exposed.`,
      ask: 'How many homes are we likely to lose on the order book',
      href: '#/homes?cancel=high',
    })
  const P = lossesByParty(states)
  const top = Object.entries(P).sort((a, b) => b[1].net - a[1].net)[0]
  if (top)
    out.push({
      text: `${PARTIES[top[0]] ? PARTIES[top[0]].label : top[0]} caused the most loss that stayed with us: ${inr(top[1].net)} across ${top[1].homes.size} homes.`,
      ask: 'Who caused our losses, and who paid',
      href: `#/homes?party=${top[0]}&status=all`,
    })
  const K = lossesByKind(states)
  const topK = Object.entries(K)
    .filter(([k]) => k !== 'waiting')
    .sort((a, b) => b[1].n - a[1].n)[0]
  if (topK)
    out.push({
      text: `The most common failure is “${(LOSS_KINDS[topK[0]] || { label: topK[0] }).label.toLowerCase()}”: ${topK[1].n} times, ${inr(topK[1].gross)} gross.`,
      ask: 'Which fault area costs us most',
      href: `#/homes?loss=${topK[0]}&status=all`,
    })
  const q = qualityMetrics(states)
  if (q.otdClean.n)
    out.push({
      text: `On time when the customer added no delay: ${q.otdClean.pct}% of ${q.otdClean.n} handed over. First time right: ${q.ftr.pct}%.`,
      ask: 'On time, first time right, first time complete',
      href: '#/homes?status=closed&otd=no',
    })
  const un = live.filter((s) => unansweredHours(s) >= 24)
  if (un.length)
    out.push({
      text: `${un.length} customers reached out more than a day ago and nobody has gone back to them.`,
      ask: 'Where is delivery risk highest by city',
      href: '#/homes?issue=coordination',
    })
  return out.slice(0, 4)
}
// After an answer, the next questions that follow from it.
export const FOLLOW_UPS = {
  fault_cost: ['Who caused our losses, and who paid', 'Which homes broke a site rule', 'Where is delivery risk highest by city'],
  losses_party: ['Which fault area costs us most', 'On time, first time right, first time complete'],
  cancel_forecast: ['What did we lose to cancellations', 'Which customers have not been told'],
  cancelled: ['How many homes are we likely to lose on the order book'],
  risk_city: ['Which customers have not been told', 'SOP compliance by role'],
  quality: ['Who caused our losses, and who paid', 'Which fault area costs us most'],
  sop: ['Which asks were escalated to the installation manager'],
  causes: ['Which fault area costs us most', 'Who caused our losses, and who paid'],
}
