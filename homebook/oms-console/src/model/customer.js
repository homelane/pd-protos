// The customer's projection. This is the headless payload: everything the
// customer's page may show, and nothing else. Built from the same derived state
// the console reads; the selection here IS the customer permission set.
// Not in it: pulse and mood, the delay ledger and its reasons, attention, the
// team's asks, escalation text beyond their own, staff contact details, any
// other home. In it: the truth about dates, money, rooms, decisions, and what
// we need from them, in their words.
import { TASK_BY_ID, ROLE_BY_ID, MEETING_LABELS, SCOPE_STATES, EXPECTATION_IMPACTS, ORDER_TAGS } from './vocab.js'
import { moveInOf } from './outlook.js'
import { quoteForCustomer } from './quoteview.js'

const JOURNEY = [
  { id: 'order_booked', label: 'Booked' },
  { id: 'site_measurement', label: 'Site measured' },
  { id: 'design_3d_quote_finalisation', label: 'Design and quote finalised' },
  { id: 'design_sign_off', label: 'Design signed off' },
  { id: 'ready_to_produce', label: 'Released to the factory' },
  { id: 'production_start', label: 'Production started' },
  { id: 'produced', label: 'Produced and packed' },
  { id: 'dispatch', label: 'Dispatched' },
  { id: 'deliver_at_site', label: 'Delivered to your home' },
  { id: 'installation', label: 'Installation complete' },
  { id: 'installation_quality_check', label: 'Quality check' },
  { id: 'handover', label: 'Handover' },
]
const firstName = (n) => (n || '').split(' ')[0]

// The whole journey as the customer lives it, from the first question to the keys: each phase is done when its
// last task is, and is dated by that task (done, or expected once planned).
const PHASES_C = [
  { id: 'ask', label: 'Your first question', tasks: ['lead_received'] },
  { id: 'visit', label: 'Experience Centre visit', tasks: ['ec_visit'] },
  { id: 'design', label: 'Design and quote', tasks: ['design_session', 'quote_sent'] },
  { id: 'book', label: 'Booking', tasks: ['order_booked'] },
  { id: 'final', label: 'Final design', tasks: ['site_measurement', 'design_sign_off'] },
  { id: 'make', label: 'Made in our factory', tasks: ['production_start', 'produced'] },
  { id: 'deliver', label: 'Delivered', tasks: ['dispatch', 'deliver_at_site'] },
  { id: 'install', label: 'Installed', tasks: ['installation', 'installation_quality_check'] },
  { id: 'keys', label: 'Handover', tasks: ['handover'] },
]
// Every step the customer takes part in or would ask about, in their words: as done, and as still to come
const STEPS_C = [
  ['lead_received', 'You asked for an estimate'],
  ['ec_visit', 'Experience Centre visit'],
  ['design_session', 'Design session'],
  ['quote_sent', 'Your first quote'],
  ['order_booked', 'You booked your home', 'Booking'],
  ['site_measurement', 'We measured your home', 'Site measurement'],
  ['site_masking', 'We marked the layout on your walls and floor', 'Layout marked on your walls and floor'],
  ['design_sign_off', 'You signed off the design', 'Design sign-off'],
  ['works_contract_sign_off', 'Works contract signed', 'Works contract'],
  ['production_start', 'Production started', 'Production starts'],
  ['produced', 'Made and packed'],
  ['dispatch', 'Dispatched', 'Dispatch'],
  ['deliver_at_site', 'Delivered to your home', 'Delivery to your home'],
  ['installation', 'Installed', 'Installation'],
  ['installation_quality_check', 'Quality check'],
  ['handover', 'Handover'],
]
// The files a customer is given, and the floor plan they shared: designs and their 3D views, quotes, their timeline, receipts, the contract,
// site photos, the QC report and the certificate. Never transcripts, BOMs, cut lists, cutting plans, packing lists or items raised.
const CUSTOMER_FILES = ['floor_plan', 'presentation', 'drawing', 'render', 'quote', 'timeline', 'receipt', 'contract', 'photo', 'qc_report', 'certificate']
const fileLabel = (n) =>
  String(n || '')
    .replace(/^Ben-[A-Z]-\d+\s*·\s*/, '')
    .replace(/\.(pdf|png|jpe?g|svg|html|csv|txt)$/i, '')
    .replace(/\s*\(placeholder\)/i, '')
    .replace(/\bA\d+, /, '')
const asList = (x) => (Array.isArray(x) ? x : x ? [x] : [])
// Which phase each step belongs to, for the journey's chapters.
const CV_STEP_PHASE = Object.fromEntries([
  ...PHASES_C.flatMap((p) => p.tasks.map((t) => [t, p.id])),
  ['site_masking', 'final'],
  ['works_contract_sign_off', 'final'],
])
// Up to a week later than planned reads as slightly delayed; more than that, as delayed. Never red: the customer is
// told the truth, not alarmed.
const CV_SLIGHT_DAYS = 7
const cvDay = (iso) => new Date(`${iso}T09:00:00`)
const cvToneOf = (late) => (late > CV_SLIGHT_DAYS ? 'behind' : late > 0 ? 'slight' : 'on')
const cvDayDiff = (a, b) => {
  const d = (x) => {
    const y = new Date(x)
    y.setHours(0, 0, 0, 0)
    return y
  }
  return Math.round((d(a) - d(b)) / 86400000)
}
// The person who answers the customer's messages: the community manager once named, the designer before that.
const CV_ANSWERS = ['community_manager', 'designer_1', 'project_manager']
// The payment tranches in the customer's words
const CV_TRANCHE = { booking: 'Booking', a1: 'Measurement', a2: 'Design sign-off', pre_production: 'Start of production', balance: 'Balance before dispatch' }
// The team's roles in the customer's words
const CV_ROLE = { designer_1: 'Designer', community_manager: 'Community manager', project_manager: 'Project manager', installation_manager: 'Installation manager' }

// Options the customer is not shown, for a demo (PD, 18 Oct 2026): journey 02's customer sees only Option B. Homebook
// and SpaceCraft keep Option A as it is; the customer's copy of the home is derived without its designs, quotes, BOMs
// and papers, so no page, answer or document in the app shows it. In the conversation, a message that opens on that
// option goes, and elsewhere only the sentences and cards that name it; Homebook keeps every message as it was said.
export const CV_HIDDEN_OPTIONS = { 'Ben-T-3020000002': ['Option A'] }
const cvNames = (hide, t) => hide.some((o) => new RegExp(`\\b${o}\\b`).test(String(t || '')))
export function customerEventsOf(orderId, events) {
  const hide = CV_HIDDEN_OPTIONS[orderId]
  if (!hide || !events) return events
  // its versions: SpaceCraft's note ("Option A in SpaceCraft"), or a paper filed for the version under its name
  const gone = new Set()
  for (const e of events) {
    const d = e.data || {}
    if (e.type === 'design.version' && cvNames(hide, d.note)) gone.add(d.version)
    if (e.type === 'file.stored' && d.about && /^(design|quote)$/.test(d.about.type) && cvNames(hide, d.name)) gone.add(d.about.version)
  }
  return events
    .filter((e) => {
      const d = e.data || {}
      if (/^(design|quote|bom)\.version$/.test(e.type) && (gone.has(d.version) || gone.has(d.designVersion))) return false
      if (e.type === 'file.stored' && (cvNames(hide, d.name) || (d.about && /^(design|quote)$/.test(d.about.type) && gone.has(d.about.version)))) return false
      return true
    })
    .map((e) => {
      const d = e.data || {}
      if (e.type !== 'message' || !(cvNames(hide, d.text) || (d.cards || []).some((c) => cvNames(hide, c.name)))) return e
      const said = String(d.text || '').split(/(?<=[.!?])\s+/)
      if (cvNames(hide, said[0])) return null
      const text = said.filter((x) => !cvNames(hide, x)).join(' ')
      return { ...e, data: { ...d, text, cards: (d.cards || []).filter((c) => !cvNames(hide, c.name)) } }
    })
    .filter(Boolean)
}
export const cvHides = (orderId, t) => !!CV_HIDDEN_OPTIONS[orderId] && cvNames(CV_HIDDEN_OPTIONS[orderId], t)

// `outlook`: what outlook.js worked out for a home with no plan of record yet (the customer app passes it in)
export function customerView(s, { outlook = null } = {}) {
  const team = ['designer_1', 'community_manager', 'project_manager', 'installation_manager']
    .map((r) => s.stakeholders[r])
    .filter(Boolean)
    .map((x) => ({ roleId: x.role, role: CV_ROLE[x.role] || ROLE_BY_ID[x.role].label, name: x.name, since: x.since, handedOver: !!x.handoffs }))
  const told = s.promise.current
  return {
    id: s.id,
    orderId: s.orderId,
    brand: s.brand,
    asOf: s.today,
    home: { config: s.site.config, project: s.site.project, city: s.site.city, showroom: s.obShowroom },
    customer: { name: s.customer.name },
    team,
    line: s.customerLine,
    status: s.statusLabel,
    booked: !!s.bookedAt,
    handover: told
      ? {
          told: told.date,
          toldAt: told.at,
          reason: told.reason,
          expected: s.handover.expected,
          moved: s.promise.stale,
          actual: s.handover.actual,
          daysMoved: s.promise.drift,
        }
      : { told: null, expected: s.handover.expected, actual: s.handover.actual },
    dateDriver: s.dateDriver ? { label: s.dateDriver.label, by: s.dateDriver.by } : null,
    // what we said aloud, tracked. Honest by design: the page shows the plan's date beside the spoken one.
    saidToYou: s.commitments.map((c) => ({
      who: ROLE_BY_ID[c.byRole] ? ROLE_BY_ID[c.byRole].label : c.byRole,
      what: c.taskId ? TASK_BY_ID[c.taskId].label : c.what,
      said: c.by,
      on: c.at,
      now: c.taskId ? s.tasks[c.taskId].actual || s.tasks[c.taskId].expected : null,
      status: c.status,
    })),
    journey: JOURNEY.map((j) => {
      const t = s.tasks[j.id]
      return {
        id: j.id,
        label: j.label,
        done: !!t.actual,
        at: t.actual || null,
        expected: t.actual ? null : t.planned ? t.expected : null,
        current: false,
      }
    }),
    yourTurn: s.customerActions.map((a) => ({
      kind: a.kind,
      what: a.what,
      due: a.due,
      unlocks: a.unlocks,
      amount: a.amount != null ? a.amount : null,
      linkSentAt: a.linkSentAt || null,
      milestoneId: a.milestoneId || null,
    })),
    nextContact: s.touch.next ? { at: s.touch.next.at, about: s.touch.next.about } : null,
    lastContact: s.touch.last ? { at: s.touch.last.at, how: String(s.touch.last.kind).replace(/_/g, ' ') } : null,
    rooms: s.rooms.map((r) => ({
      room: r.room,
      items: r.items.map((it) => ({ label: it.label.replace(/,.*$/, ''), state: it.state, stateLabel: it.stateLabel, snags: it.snags })),
      design: (s.design.rooms.find((d) => d.room === r.room) || { modules: [] }).modules.map((m) => ({
        qty: m.qty,
        label: m.label,
        finish: m.finishFrom === 'design' ? m.finishLabel : null,   // the design's own finish, never the catalogue's default as if chosen
        dims: m.dims || null,
      })),
    })),
    designVersion: s.design.version,
    designVersions: s.design.versions,
    money: s.value
      ? {
          value: s.value,
          paid: s.money.paid,
          outstanding: s.money.outstanding,
          collectedPct: s.money.collectedPct,
          schedule: s.milestones.map((m) => ({
            id: m.id,
            label: m.label,
            title: CV_TRANCHE[m.id] || String(m.label || '').replace(/^A\d+,\s*/, '').replace(/,?\s*(to\s*)?\d+%$/, '').trim(),
            pct: m.pct,
            amountDue: m.amountDue,
            paid: m.paid,
            paidAt: m.paidAt,
            paidAmount: m.paidAmount,
            linkSentAt: m.linkSentAt,
            dueAround: s.tasks[m.triggerTask] ? s.tasks[m.triggerTask].actual || s.tasks[m.triggerTask].expected : null,
          })),
        }
      : null,
    heard: {
      persona: s.persona
        ? { budget: s.persona.budget, style: s.persona.style, mustHave: s.persona.mustHave || [], avoid: s.persona.avoid || [] }
        : null,
      sessions: s.voice.captured,
      decisions: s.decisions.map((d) => ({
        at: d.at,
        topic: d.topic,
        chosen: d.chosen,
        alternatives: d.alternatives,
        reason: d.reason,
        yours: d.byRole === 'customer',
      })),
      asked: s.expectations.map((x) => ({
        at: x.at,
        topic: x.topic,
        now: x.now,
        reflected: x.status === 'reflected',
        reflectedBy: x.reflectedBy,
        needs: EXPECTATION_IMPACTS[x.impact],
      })),
    },
    documents: [
      ...(s.quoteUsed
        ? [
            {
              kind: 'quote',
              label: `Quote v${s.quoteUsed}`,
              note: s.value ? 'current price version' : '',
              at: (s.artefacts.quotes.find((q) => q.version === s.quoteUsed) || {}).at,
            },
          ]
        : []),
      ...s.artefacts.drawings
        .filter((d) => d.status === 'approved')
        .slice(-1)
        .map((d) => ({
          kind: 'drawing',
          label: `${d.set === 'first_cut_2d' ? 'First‑cut 2D' : 'Final 2D'} v${d.version}`,
          note: 'approved by our quality check',
          at: d.statusAt || d.at,
        })),
      ...(s.tasks.works_contract_sign_off.actual
        ? [{ kind: 'contract', label: 'Works contract', note: 'signed', at: s.tasks.works_contract_sign_off.actual }]
        : []),
      ...(s.materialDeckAcceptedAt
        ? [{ kind: 'deck', label: 'Material and process deck', note: 'accepted', at: s.materialDeckAcceptedAt }]
        : []),
    ],
    site: s.constraints
      ? {
          occupied: !!s.constraints.occupied,
          workDays: s.constraints.workDays,
          workHours: s.constraints.workHours,
          societyPermission: s.constraints.societyPermission,
          blackoutDates: s.constraints.blackoutDates || [],
        }
      : null,
    readiness:
      s.tasks.production_start.actual && !s.tasks.dispatch.actual
        ? { yourSiteWork: s.readiness.fields.customerSow || 'pending', keys: s.readiness.fields.keyHandover || 'pending' }
        : null,
    snags: s.snags.map((x) => ({
      id: x.id,
      room: x.room,
      product: x.product,
      type: x.type,
      status: x.status,
      approval: x.approval,
      raisedAt: x.raisedAt,
    })),
    escalations: s.escalations.map((x) => ({
      id: x.id,
      about: x.about,
      raisedAt: x.raisedAt,
      resolvedAt: x.resolvedAt,
      resolution: x.resolution,
      owner: ROLE_BY_ID[x.owner] ? ROLE_BY_ID[x.owner].label : x.owner,
    })),
    changes: s.changes.map((c) => ({ id: c.id, what: c.what, status: c.status, costDelta: c.costDelta, daysDelta: c.daysDelta })),
    messages: s.messages.slice(-6).map((m) => ({
      at: m.at,
      from: m.speakerRole === 'customer' ? 'You' : ROLE_BY_ID[m.speakerRole] ? ROLE_BY_ID[m.speakerRole].label : m.speakerRole,
      text: m.text,
    })),
    ...wholeJourney(s, outlook),
  }
}

// What the customer app adds: the journey from the first question, what we heard, every design with its quote,
// and the customer's own files. The same record, read for the customer.
function wholeJourney(s, ol) {
  const T = (id) => s.tasks[id]
  // Before the plan of record, the outlook (Timeline's planner, outlook.js) gives every step to come an estimated
  // date, and, when the customer has given us a move-in date, the date each step is needed by for it.
  const olAt = (id) => (ol && ol.tasks[id]) || null
  const visitAt = (s.meetings.find((x) => x.kind === 'ec_visit' && !x.done && x.scheduledFor) || {}).scheduledFor || null
  // the visit, the design and the first quote come as soon as the outlook can have them, or at the visit once fixed
  const preAt = (id) => (['ec_visit', 'design_session', 'quote_sent'].includes(id) && ol ? visitAt || ol.asOf : null)
  const dateOf = (id) => {
    const t = T(id)
    if (!t) return null
    if (t.actual) return t.actual
    if (t.planned) return t.expected
    if (id === 'ec_visit' && visitAt) return visitAt
    // booking comes no sooner than the visit
    if (id === 'order_booked' && visitAt && olAt(id) && olAt(id).estimate < visitAt) return visitAt
    return (olAt(id) && olAt(id).estimate) || preAt(id)
  }
  const phases = PHASES_C.map((p) => {
    const last = T(p.tasks[p.tasks.length - 1])
    const done = p.tasks.every((id) => T(id) && T(id).actual)
    const at = done
      ? last.actual
      : p.id === 'visit' && visitAt
        ? visitAt
        : p.tasks
            .map(dateOf)
            .filter(Boolean)
            .pop() || null
    return { id: p.id, label: p.label, done, at, estimated: !done && !!at && !p.tasks.some((id) => T(id).planned) && !(p.id === 'visit' && visitAt) }
  })
  const cur = phases.findIndex((p) => !p.done)
  phases.forEach((p, i) => (p.current = i === cur))
  // the handover is measured against the date we told them, not the plan behind it
  const promised = s.promise.current ? s.promise.current.date : null
  // Each step against the plan of record: done on the day it was planned or later; to come, on schedule or a few
  // days behind. With no plan of record, against the move-in date: the estimate, and whether it holds.
  const steps = STEPS_C.filter(([id]) => T(id)).map(([id, label, coming]) => {
    const t = T(id)
    const done = !!t.actual
    // a date is fixed when it is done, planned, or a visit booked; anything else to come is an estimate
    const fixed = done || !!t.planned || (id === 'ec_visit' && !!visitAt)
    const e = !fixed ? olAt(id) : null
    const at = dateOf(id)
    const estimated = !fixed && !!at
    const needBy = e ? e.needBy : null
    const late =
      id === 'handover' && promised
        ? Math.max(0, cvDayDiff(t.actual || t.expected, promised))
        : t.planned
          ? Math.max(0, t.delayDays || 0)
          : needBy && at
            ? Math.max(0, cvDayDiff(at, needBy))
            : 0
    return {
      id,
      label: done ? label : coming || label,
      phase: CV_STEP_PHASE[id] || null,
      done,
      at,
      planned: t.planned || null,
      estimated,
      needBy,
      late,
      tone: done
        ? late > 0
          ? 'done_late'
          : 'done'
        : t.planned
          ? cvToneOf(late)
          : fixed
            ? 'on'
            : estimated
              ? needBy
                ? cvToneOf(late)
                : 'estimate'
              : 'unplanned',
    }
  })
  // Parts that came damaged or short at delivery are made again and fitted before the quality check, on the plan's date
  // (Timeline fits them within a week of finding them: PD, 15 Oct 2026). Said plainly, without the delivery's own notes.
  const short = s.shortfalls.filter((x) => !x.resolvedAt)
  const raised = s.itemRequests.filter((x) => x.status === 'raised')
  if (s.shortfalls.length || raised.length) {
    // the shortfall decides when there is one (items raised from site have no closing event of their own)
    const fitted = s.shortfalls.length > 0 && !short.length
    const fittedAt = fitted && s.shortfalls.length ? s.shortfalls[s.shortfalls.length - 1].resolvedAt : null
    const due = s.planOfRecord ? s.planOfRecord.replacementDue : null
    const late = !fitted && due && cvDayDiff(s.today, due) > 0 ? cvDayDiff(s.today, due) : 0
    const qcAt = steps.findIndex((x) => x.id === 'installation_quality_check')
    steps.splice(qcAt < 0 ? steps.length : qcAt, 0, {
      id: 'replacement',
      label: fitted ? 'Replacement parts fitted' : 'Replacement parts',
      note: fitted ? 'Some parts came damaged or short at delivery; new ones were made and fitted.' : 'Some parts came damaged or short at delivery. New ones are made and fitted before the quality check.',
      phase: CV_STEP_PHASE.installation || null,
      done: fitted,
      at: fitted ? fittedAt : due,
      planned: due,
      estimated: false,
      needBy: null,
      late,
      tone: fitted ? 'done' : due ? cvToneOf(late) : 'unplanned',
    })
  }
  // what is done, in the order it happened; what is to come, in the order it will
  const doneSteps = steps.filter((x) => x.done).sort((a, b) => new Date(a.at) - new Date(b.at))
  steps.splice(0, steps.length, ...doneSteps, ...steps.filter((x) => !x.done))
  const upcoming = steps.filter((x) => !x.done && x.at).sort((a, b) => new Date(a.at) - new Date(b.at))
  // The date that matters, against what we told them: on schedule, slightly delayed, or delayed, and the first step
  // that is behind if the handover still holds. Before the plan of record, the outlook's handover against the
  // move-in date.
  const ho = T('handover')
  const moved = !!s.promise.stale
  const behind = upcoming.filter((x) => x.late > 0)
  const firstBehind = behind.length ? { id: behind[0].id, label: behind[0].label, late: behind[0].late } : null
  const schedule = ho.actual
    ? { tone: 'done', at: ho.actual, days: 0 }
    : !s.bookedAt || (!ho.planned && !promised)
      ? ol && ol.handover.estimate
        ? {
            tone: ol.target ? cvToneOf(ol.late) : 'estimate',
            at: ol.handover.estimate,
            days: ol.late,
            estimated: true,
            booked: !!s.bookedAt,
            basis: ol.basis,
            config: ol.config,
            atVisit: ol.atVisit,
            asOf: ol.asOf,
            needBy: ol.handover.needBy,
            spare: ol.spare,
            earliestMoveIn: ol.earliestMoveIn,
            bookBy: s.bookedAt ? null : ol.bookBy,
            stepsBehind: behind.length,
            firstBehind,
          }
        : { tone: 'unplanned', at: null, days: 0, booked: !!s.bookedAt }
      : (() => {
          const at = promised && !moved ? promised : s.handover.expected
          const days = promised ? Math.max(0, cvDayDiff(s.handover.expected, promised)) : Math.max(0, ho.delayDays || 0)
          return { tone: cvToneOf(days), at, days, told: promised, moved, stepsBehind: behind.length, firstBehind }
        })()
  // the date the customer is working to, and how the handover sits against it: days to spare, or days short
  const tg = moveInOf(s)
  const target = tg
    ? {
        at: cvDay(tg.date),
        kind: tg.kind,
        label: tg.label,
        source: tg.source,
        room: schedule.at ? cvDayDiff(cvDay(tg.date), schedule.at) : null,
      }
    : null
  // the conversation, whole: the customer, the assistant and the team in one thread
  const ROLE_NAME = (r) => (s.stakeholders[r] ? s.stakeholders[r].name : null)
  const roleLabel = (r) => CV_ROLE[r] || (ROLE_BY_ID[r] ? ROLE_BY_ID[r].label : String(r || '').replace(/_/g, ' '))
  const thread = s.messages.map((m) => ({
    id: m.eid,
    at: m.at,
    from: m.speakerRole === 'customer' ? 'you' : m.speakerRole === 'assistant' ? 'assistant' : 'team',
    roleId: m.speakerRole,
    role: m.speakerRole === 'customer' || m.speakerRole === 'assistant' ? null : roleLabel(m.speakerRole),
    name: m.speakerRole === 'customer' || m.speakerRole === 'assistant' ? null : ROLE_NAME(m.speakerRole),
    text: m.text,
    cards: m.cards || [],
    handoff: m.handoff
      ? { roleId: m.handoff.role, role: roleLabel(m.handoff.role), name: m.handoff.name || ROLE_NAME(m.handoff.role), with: m.handoff.with || null }
      : null,
    replyTo: m.replyTo || null,
    request: m.request || null,
  }))
  const ans = CV_ANSWERS.find((r) => s.stakeholders[r])
  // The move-in date's standing for the customer: theirs to set until the home books, agreed from then (only the
  // team moves it, on their request), committed with the programme at All-Set-Go. Never earlier than the plan allows:
  // its handover plus Timeline's buffer, or before a plan, Timeline's earliest achievable move-in.
  const mi = s.moveIn || {}
  // answered by a person's reply or a change of the date after it, in ledger order
  const askedAt = thread.map((m) => !!(m.request && m.request.kind === 'move_in')).lastIndexOf(true)
  const asked = askedAt >= 0 ? thread[askedAt] : null
  const answered =
    !!asked && (thread.slice(askedAt + 1).some((m) => m.from === 'team') || (!!s.dateDriver && s.dateDriver.afterMessages > askedAt))
  const moveInRule = {
    canSet: !s.bookedAt,
    agreed: !!mi.agreed,
    committed: !!mi.committed,
    setByYou: mi.setBy === 'customer',
    earliest: mi.earliest || (ol && ol.earliestMoveIn) || null,
    earliestFrom: mi.earliest ? 'plan' : ol && ol.earliestMoveIn ? 'estimate' : null,
    handover: mi.earliest ? mi.handover : null,
    plannedFor: mi.plannedFor || null,
    // moved after booking (a later day than the booking): when, and whether the customer had asked for it
    movedOn: s.bookedAt && s.dateDriver && cvDayDiff(s.dateDriver.at, s.bookedAt) > 0 ? s.dateDriver.at : null,
    movedAsAsked: !!asked && answered,
    request: asked && !answered ? { to: asked.request.to, from: asked.request.from || null, at: asked.at, handoff: asked.handoff } : null,
  }
  // a question the assistant passed on, still waiting for a person
  const lastPerson = [...thread].reverse().find((m) => m.from === 'team')
  const waiting = thread.filter((m) => m.handoff && (!lastPerson || new Date(m.at) > new Date(lastPerson.at)))
  const est = s.lead && s.lead.estimate
  const p = s.persona
  // only what a customer would really be given: never a stand-in or a placeholder the prototype made in its place
  const files = s.artefacts.files
    .filter((f) => CUSTOMER_FILES.includes(f.kind) && !/stand-in|placeholder/i.test(`${f.note || ''} ${f.name || ''}`))
    .map((f) => ({ name: fileLabel(f.name), kind: f.kind, mime: f.mime || '', sha256: f.sha256, at: f.at, about: f.about || null, by: cvByOf(s, f.about) }))
  const quotes = s.artefacts.quotes
  // the quote the home was booked at: the latest one at the booked value (none before booking)
  const atValue = s.bookedAt ? quotes.filter((q) => q.value === s.value) : []
  const bookedQuote = atValue.length ? atValue[atValue.length - 1].version : s.bookedAt ? s.quoteUsed : null
  const designs = [...new Set(quotes.map((q) => q.designVersion).filter((x) => x != null))].map((dv) => {
    const q = quotes.filter((x) => x.designVersion === dv).pop()
    const mine = files.filter((f) => f.about && f.about.type === 'design' && f.about.version === dv)
    const named = (mine.find((f) => /Option [A-Z]/.test(f.name)) || {}).name || ''
    return {
      version: dv,
      option: (named.match(/Option [A-Z]/) || [null])[0],
      quote: q ? { version: q.version, value: q.value, at: q.at } : null,
      booked: !!(q && q.version === bookedQuote),
      plan: mine.find((f) => f.kind === 'drawing' && f.mime.startsWith('image/')) || null,
      presentation: mine.find((f) => f.kind === 'presentation') || null,
      quoteFile: files.find((f) => f.kind === 'quote' && f.about && f.about.type === 'quote' && q && f.about.version === q.version) || null,
    }
  })
  return {
    phases,
    steps,
    upcoming,
    schedule,
    target,
    moveInRule,
    moveInSaid: s.persona && s.persona.moveIn && !/^\d{4}-\d{2}-\d{2}/.test(String(s.persona.moveIn)) ? String(s.persona.moveIn) : null,
    thread,
    answers: ans ? { roleId: ans, role: roleLabel(ans), name: ROLE_NAME(ans) } : null,
    waitingOnTeam: waiting.length ? { since: waiting[0].at, to: waiting[waiting.length - 1].handoff } : null,
    warrantyYears: s.after && s.after.warranty ? s.after.warranty.years || null : null,
    start: {
      askedAt: (s.lead && s.lead.enquiryAt) || (T('lead_received') && T('lead_received').actual) || null,
      estimate:
        est && est.range ? { range: est.range, config: est.config || s.site.config, rooms: est.rooms || [], sqft: est.sqft || null } : null,
    },
    brief: p
      ? {
          feel: p.style || null,
          yes: asList(p.liked || p.likedDesigns),
          maybe: asList(p.maybe),
          no: asList(p.disliked),
          mustHave: asList(p.mustHave),
          avoid: asList(p.avoid),
          household: p.household || null,
          budget: p.budget || null,
          moveIn: p.moveIn || null,
          keys: p.keys || null,
          firstHome: p.situation === 'first-home',
          leaning: p.leaning && !cvHides(s.id, p.leaning) ? p.leaning : null,
          yours: asList(p.scope && p.scope.customer),
        }
      : null,
    conversations: s.meetings
      .filter((m) => m.done)
      .map((m) => ({
        what: MEETING_LABELS[m.kind] || String(m.kind).replace(/_/g, ' '),
        at: m.doneAt || m.at,
        minutes: m.durationMin || null,
      })),
    // newest first, by when each design's quote was sent (SpaceCraft's version numbers are not always in time order)
    designs: designs.reverse().sort((a, b) => new Date((b.quote || {}).at || 0) - new Date((a.quote || {}).at || 0)),
    // the design the customer is looking at (the booked one, else the newest), as its quote reads room by room, and
    // the 3D views SpaceCraft filed for it (else for the newest version that has them, said so)
    ...shownDesign(s, files, bookedQuote),
    // before booking, with two or more options on the table: each option's newest design, its quote room by room
    options: bookedQuote ? [] : cvOptionsOf(s, designs),
    designRooms: (s.design.rooms || []).map((r) => ({
      room: r.room,
      units: (r.modules || []).map((m) => ({ qty: m.qty, label: m.label, finish: m.finishFrom === 'design' ? m.finishLabel : null })),
    })),
    latestQuote: quotes.length
      ? { version: quotes[quotes.length - 1].version, value: quotes[quotes.length - 1].value, at: quotes[quotes.length - 1].at }
      : null,
    files,
  }
}
// who took a photo, in the customer's words: the team member by name, or the vendor
function cvByOf(s, about) {
  const b = about && about.by
  if (!b) return null
  if (b.vendor) return b.vendor
  const p = b.role && s.stakeholders[b.role]
  return p ? `${p.name}, ${(CV_ROLE[b.role] || (ROLE_BY_ID[b.role] || {}).label || '').toLowerCase()}` : null
}
function cvOptionsOf(s, designs) {
  const byOption = new Map()
  for (const d of designs) if (d.option && d.quote && !byOption.has(d.option)) byOption.set(d.option, d) // designs come newest first
  if (byOption.size < 2) return []
  const qe = (s.events || []).filter((e) => e.type === 'quote.version' && e.data && e.data.quote)
  return [...byOption.values()].map((d) => {
    const e = qe.filter((x) => x.data.version === d.quote.version).pop()
    return { option: d.option, version: d.version, value: d.quote.value, quote: e ? { version: d.quote.version, booked: false, ...quoteForCustomer(e.data.quote, e.data.overview) } : null }
  })
}
function shownDesign(s, files, bookedQuote) {
  const qe = (s.events || []).filter((e) => e.type === 'quote.version' && e.data && e.data.quote)
  const pick = (bookedQuote && qe.filter((e) => e.data.version === bookedQuote).pop()) || qe[qe.length - 1] || null
  const version = pick ? pick.data.version : null
  const renders = files
    .filter((f) => f.kind === 'render' && f.about && f.about.version != null)
    .map((f) => ({ ...f, version: f.about.version, view: f.about.view || null, cap: f.about.cap || null }))
  const own = renders.filter((r) => r.version === version)
  const newest = renders.length ? renders.reduce((a, r) => (new Date(r.at) > new Date(a.at) ? r : a)).version : null
  const shown = own.length ? own : renders.filter((r) => r.version === newest)
  // the whole home first, then the rooms in the order SpaceCraft took them
  shown.sort((a, b) => (a.view === 'hero' ? -1 : b.view === 'hero' ? 1 : 0))
  return {
    quote: pick ? { version, booked: version === bookedQuote, ...quoteForCustomer(pick.data.quote, pick.data.overview) } : null,
    views: shown,
    viewsFrom: shown.length && shown[0].version !== version ? shown[0].version : null,
  }
}
// Fields that must never appear in the payload. Asserted by the model check.
export const CUSTOMER_FORBIDDEN = [
  'pulse',
  'mood',
  'delayLedger',
  'attention',
  'actions',
  'obligation',
  'tier',
  'health',
  'daysToBreach',
  'hay',
  'inspector',
  'phone',
  'email',
  'pan',
  'bank',
  'upi',
]
