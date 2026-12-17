// Derived state. One function turns an order's events into everything the
// surfaces and the AI need. Nothing here is stored; change an event and the
// state changes with it. Dates are Dates; money is integer rupees.
import {
  TASKS,
  TASK_BY_ID,
  TASK_INDEX,
  PHASES,
  PHASE_LAST_TASK,
  ORDER_STATUSES,
  STATUS_BY_ID,
  READINESS_FIELDS,
  TIMELINE_TYPES,
  MILESTONE_IDS,
  MOOD_BY_ID,
  MEETING_LABELS,
  DATE_DRIVER_KINDS,
  MOVE_IN_AFTER_HANDOVER_DAYS,
  SCOPE_STATES,
  ESCALATION_LEVELS,
  EXPECTATION_IMPACTS,
  DELIVERY_LEGS,
  REASONS,
  LEGACY_REASON_MAP,
} from './vocab.js'
import { GATES, healthFor, READINESS_GATE_FIELDS, OBLIGATIONS, fmtD } from './rules.js'
import { diffDays, addDays, startOfDay } from '../lib/dates.js'
import { SITE_RULES, COORDINATION_TARGET_DAYS, SERVICE_KINDS, NUDGE_SLA_HOURS, VISIT_PURPOSES, PHOTO_KINDS } from './vocab.js'
import { compositionOf, finishOf, itemOf } from '../data/catalogue.js'
import { CATALOGUE_RELEASE } from '../data/hl-catalogue.js'

const D = (s) => (s instanceof Date ? s : new Date(s + (String(s).length === 10 ? 'T09:00:00' : '')))

// a work order's own record, made on its first event: the firm's side of the job (the service's fields stay on the service)
function woRecord(s, id) {
  if (!s.workOrders[id]) s.workOrders[id] = { id, log: [], checks: [], crew: [], lead: null }
  return s.workOrders[id]
}

export function deriveOrder(events, todayDate) {
  const today = startOfDay(todayDate)
  const s = {
    id: null,
    orderId: null,
    brand: null,
    customer: {},
    site: {},
    obShowroom: null,
    installShowroom: null,
    lead: {},
    spacecraft: {},
    customerType: null,
    orderType: null,
    bookedAt: null,
    bookingValue: null,
    value: null,
    quoteUsed: null,
    explicitStatus: null,
    stakeholders: {},
    scope: [],
    timeline: { type: 'days_55', days: 55, history: [] },
    planOfRecord: null,
    tasks: {},
    artefacts: { designs: [], quotes: [], drawings: [], boms: [], factoryFiles: [], files: [] },
    factory: null,
    material: { pct: null, pos: [] },
    milestoneSchedule: [],
    payments: [],
    linksSent: [],
    readiness: { fields: {}, complete: false, missing: [] },
    meetings: [],
    snags: [],
    notifications: [],
    messages: [],
    episodes: [],
    customisations: [],
    services: [],
    procurement: [],
    materialDeckAcceptedAt: null,
    transcripts: [],
    persona: null,
    promises: [],
    tags: [],
    dateDriver: null,
    constraints: null,
    contacts: [],
    touchPlans: [],
    decisions: [],
    escalations: [],
    changes: [],
    feedback: [],
    handoffs: [],
    expectations: [],
    commitments: [],
    snoozes: {},
    customerTasks: [],
    vendorItems: {},
    deliveryLegs: [],
    notified: [],
    rework: [],
    after: { signedAt: null, warranty: null, nps: null },
    reasonsRecorded: {},
    scopeChanges: [],
    shortfalls: [],
    visits: [],
    photos: [],
    itemRequests: [],
    ratings: [],
    notifiedBy: [],
    coordinations: [],
    handoverDone: null,
    proposals: [],
    contextApplied: null,
    trail: [],
    payCommits: [],
    costs: [],
    workOrders: {},
    events,
  }
  for (const t of TASKS)
    s.tasks[t.id] = {
      id: t.id,
      phase: t.phase,
      label: t.label,
      owner: t.owner,
      presence: !!t.presence,
      planned: null,
      expected: null,
      expectedSource: null,
      actual: null,
      delayReason: null,
      delayEvents: [],
    }

  for (const e of events) {
    const d = e.data
    const actorRole = e.actor.kind === 'customer' ? 'customer' : e.actor.kind === 'system' ? `sys:${e.actor.ref}` : e.actor.ref
    switch (e.type) {
      case 'order.created':
        Object.assign(s, {
          id: d.customerId,
          orderId: d.orderId,
          brand: d.brand,
          customer: d.customer || {},
          site: d.site || {},
          obShowroom: d.obShowroom,
          installShowroom: d.installShowroom,
          lead: d.lead || {},
          spacecraft: d.spacecraft || {},
          customerType: d.customerType,
          orderType: d.orderType,
        })
        s.tasks.lead_received.actual = d.lead && d.lead.enquiryAt ? D(d.lead.enquiryAt) : e.at
        break
      case 'lead.contacted':
        s.tasks.contacted.actual = e.at
        break
      case 'meeting.transcribed':
        s.transcripts.push({
          eid: e.id,
          at: e.at,
          kind: d.kind,
          mode: d.mode || 'in_person',
          participants: d.participants || ['customer'],
          durationMin: d.durationMin || null,
          excerpt: d.excerpt,
          themes: d.themes || [],
          mood: d.mood || null,
          linkedTask: d.linkedTask || null,
          phase: d.linkedTask && TASK_BY_ID[d.linkedTask] ? TASK_BY_ID[d.linkedTask].phase : d.phase || 'pre_ob',
        })
        break
      case 'expectation.changed':
        s.expectations.push({
          eid: e.id,
          id: d.id,
          at: e.at,
          topic: d.topic,
          was: d.was || null,
          now: d.now,
          impact: d.impact || 'quote',
          heardAt: d.kind || null,
          byRole: actorRole,
          reflectedAt: null,
          reflectedBy: null,
        })
        break
      case 'commitment.heard':
        s.commitments.push({
          eid: e.id,
          at: e.at,
          byRole: d.byRole,
          what: d.what,
          by: d.by ? D(d.by) : null,
          taskId: d.taskId || null,
          heardAt: d.kind || null,
        })
        break
      case 'customer.persona_updated':
        s.persona = { ...(s.persona || {}), ...d, updatedAt: e.at, sources: ((s.persona && s.persona.sources) || 0) + 1 }
        break
      case 'appointment.booked':
        s.tasks.appointment_booked.actual = e.at
        s.meetings.push({ kind: 'ec_visit', scheduledFor: D(d.at), with: d.with || null, at: e.at, done: false, bookedBy: e.actor.kind })
        break
      case 'design.customisation_requested':
        s.customisations.push({ id: d.id, what: d.what, at: e.at, decided: null })
        break
      case 'design.customisation_decided': {
        const c = s.customisations.find((x) => x.id === d.id)
        if (c) {
          c.decided = d.permissible ? 'permissible' : 'not permissible'
          c.decidedAt = e.at
          c.reason = e.reason
        }
        break
      }
      case 'design.material_deck_accepted':
        s.materialDeckAcceptedAt = e.at
        break
      case 'service.ordered':
        s.services.push({
          eid: e.id,
          id: d.id,
          kind: d.kind || null,
          label: d.label,
          vendor: d.vendor || null,
          when: d.when || 'before_install',
          orderedAt: e.at,
          scheduledFor: null,
          startedAt: null,
          doneAt: null,
          inspectedAt: null,
        })
        break
      case 'service.scheduled': {
        const sv = s.services.find((x) => x.id === d.id)
        if (sv) sv.scheduledFor = D(d.at)
        break
      }
      case 'service.done': {
        const sv = s.services.find((x) => x.id === d.id)
        if (sv) {
          sv.doneAt = e.at
          sv.awaitingCheck = false
          sv.inspected = d.inspected !== false
          if (sv.inspected) sv.inspectedAt = e.at
          else {
            sv.failedAt = e.at
            sv.failReason = e.reason || null
            if (s.workOrders[sv.id]) s.workOrders[sv.id].completedAt = null
          }
        }
        break
      }
      case 'service.started': {
        const sv = s.services.find((x) => x.id === d.id)
        if (sv) {
          if (sv.doneAt && !sv.inspected) {
            sv.redo = true
            sv.doneAt = null
          }
          sv.startedAt = e.at
        }
        break
      }
      case 'scope.changed':
        s.scopeChanges.push({
          eid: e.id,
          at: e.at,
          itemId: d.itemId,
          change: d.change,
          label: d.label || d.itemId,
          reason: e.reason || null,
          byRole: actorRole,
        })
        if (d.change === 'removed') s.scope = s.scope.filter((x) => x.id !== d.itemId)
        else if (d.change === 'added' && d.item) s.scope.push(d.item)
        break
      case 'delivery.shortfall':
        s.shortfalls.push({
          eid: e.id,
          at: e.at,
          items: d.items || [],
          damaged: d.damaged || 0,
          missing: d.missing || (d.items || []).length,
          kind: d.kind || (d.damaged ? 'transit_damage' : 'short_shipment'),
          note: d.note || null,
          resolvedAt: null,
        })
        break
      case 'cost.incurred': {
        const R = d.reasonId && REASONS[d.reasonId]
        s.costs.push({
          eid: e.id,
          at: e.at,
          kind: d.kind,
          what: d.what,
          amount: d.amount || 0,
          lineId: d.lineId || null,
          reasonId: d.reasonId || null,
          family: R ? R.family : null,
          familyLabel: R ? R.familyLabel : null,
          attribution: R ? R.attribution : 'unexplained',
          note: e.reason || null,
          byRole: actorRole,
        })
        break
      }
      case 'delivery.shortfall_resolved': {
        const x = [...s.shortfalls].reverse().find((z) => !z.resolvedAt)
        if (x) {
          x.resolvedAt = e.at
          x.resolution = d.how || e.reason || null
        }
        break
      }
      case 'action.raised':
        s.trail.push({
          eid: e.id,
          id: d.actionId,
          obligationId: d.obligationId,
          role: d.role,
          taskId: d.taskId || null,
          title: d.title || d.obligationId,
          raisedAt: e.at,
          due: d.due ? D(d.due) : null,
          escalatedAt: null,
          escalatedTo: null,
          closedAt: null,
          closedBy: null,
          hours: null,
        })
        break
      case 'action.escalated': {
        const x = s.trail.find((z) => z.id === d.actionId)
        if (x) {
          x.escalatedAt = e.at
          x.escalatedTo = d.to || 'installation_manager'
        }
        break
      }
      case 'action.closed': {
        const x = s.trail.find((z) => z.id === d.actionId)
        if (x) {
          x.closedAt = e.at
          x.closedBy = actorRole
          x.hours = d.hours != null ? d.hours : Math.round((e.at - x.raisedAt) / 3600000)
        }
        break
      }
      case 'procurement.ordered':
        s.procurement.push({ ...d, at: e.at })
        break
      case 'order.booked':
        s.bookedAt = e.at
        s.bookingValue = d.value
        s.value = d.value
        s.tasks.order_booked.actual = e.at
        break
      case 'order.value_set':
        s.value = d.value
        if (d.quoteVersion) s.quoteUsed = d.quoteVersion
        break
      case 'order.status_set':
        s.explicitStatus = d.status
        break
      case 'stakeholder.assigned': {
        const prev = s.stakeholders[d.role]
        if (prev && prev.name !== d.name)
          s.handoffs.push({ role: d.role, from: prev.name, to: d.name, at: e.at, reason: e.reason || d.reason || null })
        s.stakeholders[d.role] = {
          role: d.role,
          group: d.group,
          name: d.name,
          since: e.at,
          handoffs: prev ? (prev.handoffs || 0) + (prev.name !== d.name ? 1 : 0) : 0,
        }
        break
      }
      case 'scope.set':
        s.scope = d.items
        break
      case 'plan.set':
        // the plan of record: who made it, and the move-in date it was made against (Timeline sends it since 15 Oct 2026)
        s.planOfRecord = {
          at: e.at,
          by: d.by || null,
          moveIn: d.moveIn ? D(d.moveIn) : null,
          earliestMoveIn: d.earliestMoveIn ? D(d.earliestMoveIn) : null,
          // parts that came damaged or short: the day the plan has them fitted (Roster has no task for it)
          replacementDue: d.replacement && d.replacement.due ? D(d.replacement.due) : null,
        }
        for (const p of d.tasks) {
          const t = s.tasks[p.id]
          if (!t) continue
          t.planned = D(p.planned)
          if (p.expected) {
            t.expected = D(p.expected)
            t.expectedSource = p.source || 'baseline'
          }
          if (p.presence != null) t.presence = p.presence
        }
        break
      case 'plan.expected_set': {
        const t = s.tasks[d.taskId]
        if (t) {
          t.expected = D(d.expected)
          t.expectedSource = d.source || 'manual'
          t.expectedEid = e.id
          if (e.reason) t.delayReason = e.reason
          if (d.reasonId && REASONS[d.reasonId])
            s.reasonsRecorded[d.taskId] = {
              ...REASONS[d.reasonId],
              note: e.reason || null,
              source: 'person',
              byRole: actorRole,
              at: e.at,
              eid: e.id,
              overrode: null,
            }
          // a reason in free text maps through the vocabulary; a later correction's text replaces an earlier text, never a coded reason
          else if (e.reason && (!s.reasonsRecorded[d.taskId] || s.reasonsRecorded[d.taskId].fromText)) {
            const m = LEGACY_REASON_MAP.find(([re]) => re.test(e.reason))
            s.reasonsRecorded[d.taskId] = {
              ...REASONS[m ? m[1] : 'process.other'],
              fromText: true,
              note: e.reason,
              source: 'person',
              byRole: actorRole,
              at: e.at,
              eid: e.id,
              legacy: true,
              overrode: null,
            }
          }
        }
        break
      }
      case 'task.done': {
        const t = s.tasks[d.taskId]
        if (t) {
          t.actual = d.actual ? D(d.actual) : e.at
          t.actualEid = e.id
        }
        if (d.taskId === 'quote_sent' || d.taskId === 'first_meeting') {
        }
        break
      }
      case 'task.delayed': {
        const t = s.tasks[d.taskId]
        if (t) {
          t.delayEvents.push({ eid: e.id, at: e.at, from: D(d.from), to: D(d.to), reason: e.reason })
          t.delayReason = e.reason
          t.expected = D(d.to)
          t.expectedSource = 'manual'
          const rid =
            d.reasonId && REASONS[d.reasonId]
              ? d.reasonId
              : (LEGACY_REASON_MAP.find(([re]) => re.test(e.reason || '')) || [null, 'process.other'])[1]
          s.reasonsRecorded[d.taskId] = {
            ...REASONS[rid],
            note: e.reason || null,
            source: 'person',
            byRole: actorRole,
            at: e.at,
            eid: e.id,
            legacy: !d.reasonId,
            overrode: null,
          }
        }
        break
      }
      case 'timeline.updated':
        s.timeline.history.push({ at: e.at, from: s.timeline.type, to: d.type, reason: e.reason })
        s.timeline.type = d.type
        if (d.days) s.timeline.days = d.days
        break
      case 'design.version':
        s.artefacts.designs.push({
          reflects: d.reflects || [],
          eid: e.id,
          version: d.version,
          catalogueVersion: d.catalogueVersion || null,
          rooms: d.rooms || [],
          note: d.note || null,
          at: e.at,
        })
        break
      case 'quote.version':
        s.artefacts.quotes.push({
          eid: e.id,
          version: d.version,
          value: d.value,
          discount: d.discount,
          status: d.status,
          summary: d.quote ? d.quote.summary : null,
          // the modular (woodwork) share of the quote, for milestones that split modular and services
          modularShare:
            d.quote && d.quote.woodwork && d.quote.summary && d.quote.summary.payable
              ? Math.min(1, d.quote.woodwork.payable / d.quote.summary.payable)
              : null,
          at: e.at,
          designVersion:
            d.designVersion ||
            (s.artefacts.designs.some((x) => x.version === d.version)
              ? d.version
              : s.artefacts.designs.length
                ? s.artefacts.designs[s.artefacts.designs.length - 1].version
                : null),
        })
        if (!s.tasks.quote_sent.actual && d.status === 'emailed') s.tasks.quote_sent.actual = e.at
        break
      case 'quote.used':
        s.quoteUsed = d.version
        break
      case 'drawing.version':
        s.artefacts.drawings.push({
          eid: e.id,
          set: d.set,
          version: d.version,
          rooms: d.rooms || null,
          status: 'uploaded',
          at: e.at,
          reason: null,
        })
        break
      case 'drawing.status': {
        const dr = [...s.artefacts.drawings].reverse().find((x) => x.set === d.set && x.version === d.version)
        if (dr) {
          dr.status = d.status
          dr.reason = e.reason
          dr.statusAt = e.at
          dr.statusEid = e.id
        }
        break
      }
      case 'bom.version':
        s.artefacts.boms.push({
          version: d.version,
          source: d.source,
          records: d.records,
          fileStatus: d.fileStatus,
          at: e.at,
          synced: null,
          designVersion:
            d.designVersion || (s.artefacts.designs.length ? s.artefacts.designs[s.artefacts.designs.length - 1].version : null),
        })
        break
      case 'bom.synced': {
        const b = s.artefacts.boms.find((x) => x.version === d.version)
        if (b) b.synced = { target: d.target, at: e.at }
        break
      }
      case 'factory_file.synced':
        s.artefacts.factoryFiles.push({ type: d.type, records: d.records, scRef: d.scRef, sapRef: d.sapRef || null, at: e.at })
        break
      case 'factory.assigned':
        s.factory = { ...d, at: e.at }
        break
      case 'material.availability':
        s.material.pct = d.pct
        s.material.at = e.at
        break
      case 'po.status':
        s.material.pos.push({ ...d, at: e.at })
        break
      case 'milestones.set':
        s.milestoneSchedule = d.schedule
        break
      case 'payment.link_sent':
        s.linksSent.push({ eid: e.id, milestoneId: d.milestoneId, at: e.at })
        break
      case 'payment.committed':
        s.payCommits.push({ eid: e.id, milestoneId: d.milestoneId, by: D(d.by), at: e.at, how: d.how || null })
        break
      case 'payment.received':
        s.payments.push({
          eid: e.id,
          milestoneId: d.milestoneId,
          amount: d.amount,
          method: d.method || null,
          bank: d.bank || null,
          at: e.at,
        })
        break
      case 'readiness.updated':
        Object.assign(s.readiness.fields, d.fields)
        s.readiness.updatedAt = e.at
        s.readiness.eid = e.id
        break
      case 'meeting.scheduled':
        s.meetings.push({ kind: d.kind, scheduledFor: D(d.at), with: d.with || null, at: e.at, done: false })
        break
      case 'meeting.done': {
        const m = [...s.meetings].reverse().find((x) => x.kind === d.kind && !x.done)
        if (m) {
          m.done = true
          m.doneAt = e.at
          m.durationMin = d.durationMin
          m.stage = d.stage
        } else s.meetings.push({ kind: d.kind, at: e.at, done: true, doneAt: e.at, durationMin: d.durationMin, stage: d.stage })
        if (d.kind === 'pre_ob') {
          if (!s.tasks.ec_visit.actual) s.tasks.ec_visit.actual = e.at
          else if (!s.tasks.design_session.actual) s.tasks.design_session.actual = e.at
          else s.tasks.alignment.actual = e.at
        }
        break
      }
      case 'snag.raised':
        s.snags.push({
          eid: e.id,
          id: d.snagId,
          module: d.module,
          product: d.product,
          type: d.type,
          room: d.room,
          note: d.note || null,
          raisedAt: e.at,
          status: 'open',
          approval: 'not_sent',
        })
        break
      case 'snag.status': {
        const sn = s.snags.find((x) => x.id === d.snagId)
        if (sn) {
          if (d.status) sn.status = d.status
          if (d.approval) sn.approval = d.approval
          sn.updatedAt = e.at
        }
        break
      }
      case 'notification.raised':
        s.notifications.push({ eid: e.id, code: d.code, text: d.text, raisedAt: e.at, clearedAt: null })
        break
      case 'notification.cleared': {
        const n = s.notifications.find((x) => x.code === d.code && !x.clearedAt)
        if (n) n.clearedAt = e.at
        break
      }
      case 'message':
        s.messages.push({
          eid: e.id,
          at: e.at,
          speakerRole: d.speakerRole,
          text: d.text,
          channel: d.channel || 'google_space',
          linkedTask: d.linkedTask || null,
          mood: d.mood || null,
          // the customer's assistant: who it passed the question to, what it showed, which message it answered
          handoff: d.handoff || null,
          cards: Array.isArray(d.cards) ? d.cards : null,
          replyTo: d.replyTo || null,
          // a change the customer asked for through the assistant (a move-in date), waiting for a person
          request: d.request || null,
          // who in the family wrote it, what they sent with it, what the thread is about, and the team member's name
          speaker: d.speaker || null,
          attachments: Array.isArray(d.attachments) ? d.attachments : null,
          about: d.about || null,
          name: (e.actor && e.actor.name) || null,
        })
        break
      // the customer's episodic memory: one episode per conversation (journey 10, 16 Oct 2026)
      case 'memory.episode':
        s.episodes.push({ ...d, when: d.at ? new Date(d.at) : e.at, eid: e.id, at: e.at })   // when: the conversation it remembers
        break
      // ---- ideal‑experience events [PROPOSED]
      case 'promise.made':
      case 'promise.revised':
        s.promises.push({
          eid: e.id,
          at: e.at,
          date: D(d.handover),
          channel: d.channel || null,
          byRole: actorRole,
          reason: e.reason || null,
          revised: e.type === 'promise.revised',
        })
        break
      case 'order.tagged':
        for (const t of d.tags || []) if (!s.tags.includes(t)) s.tags.push(t)
        for (const t of d.remove || []) s.tags = s.tags.filter((x) => x !== t)
        break
      case 'order.date_driver_set':
        // afterMessages: where it fell in the conversation, so a move-in request counts as answered by a later change
        s.dateDriver = { kind: d.kind, by: d.by ? D(d.by) : null, note: d.note || null, at: e.at, setBy: actorRole, afterMessages: s.messages.length }
        break
      case 'site.constraints_set':
        s.constraints = { ...(s.constraints || {}), ...d, at: e.at }
        break
      case 'customer.contacted':
        s.contacts.push({
          eid: e.id,
          at: e.at,
          channel: d.channel || 'call',
          direction: d.direction || 'outbound',
          purpose: d.purpose || null,
          byRole: actorRole,
          summary: d.summary || null,
          mood: d.mood || null,
          linkedTask: d.linkedTask || null,
          recorded: d.recorded !== false,
          unrecordedReason: d.unrecordedReason || null,
        })
        break
      case 'customer.touch_planned':
        s.touchPlans.push({ at: D(d.at), byRole: d.byRole || actorRole, about: d.about || null, plannedAt: e.at })
        break
      case 'decision.recorded':
        s.decisions.push({
          eid: e.id,
          at: e.at,
          topic: d.topic,
          chosen: d.chosen,
          alternatives: d.alternatives || [],
          reason: d.reason || e.reason || null,
          byRole: d.by || actorRole,
          phase: d.phase || null,
          quoteVersion: d.quoteVersion || null,
        })
        break
      case 'escalation.raised':
        s.escalations.push({
          eid: e.id,
          id: d.id,
          level: d.level || 'L1',
          about: d.about,
          owner: d.owner || 'project_manager',
          raisedAt: e.at,
          raisedBy: actorRole,
          resolvedAt: null,
          resolution: null,
        })
        break
      case 'escalation.resolved': {
        const x = s.escalations.find((z) => z.id === d.id)
        if (x) {
          x.resolvedAt = e.at
          x.resolution = d.resolution || e.reason || null
        }
        break
      }
      case 'change.requested':
        s.changes.push({
          eid: e.id,
          id: d.id,
          what: d.what,
          costDelta: d.costDelta || 0,
          daysDelta: d.daysDelta || 0,
          affectsTask: d.affectsTask || null,
          requestedAt: e.at,
          byRole: actorRole,
          status: 'requested',
          decidedAt: null,
          reason: null,
        })
        break
      case 'change.decided': {
        const c = s.changes.find((z) => z.id === d.id)
        if (c) {
          c.status = d.status
          c.decidedAt = e.at
          c.reason = e.reason || null
        }
        break
      }
      // ---- Part D [PROPOSED]
      case 'customer_task.set': {
        const ex = s.customerTasks.find((x) => x.id === d.id)
        const row = {
          eid: e.id,
          id: d.id,
          kind: d.kind || null,
          label: d.label,
          gates: d.gates || 'dispatch',
          planned: d.planned ? D(d.planned) : null,
          expected: d.expected ? D(d.expected) : d.planned ? D(d.planned) : null,
          actual: null,
          setAt: e.at,
          reason: e.reason || null,
        }
        if (ex) Object.assign(ex, row)
        else s.customerTasks.push(row)
        break
      }
      case 'customer_task.done': {
        const x = s.customerTasks.find((z) => z.id === d.id)
        if (x) {
          x.actual = d.actual ? D(d.actual) : e.at
          x.doneEid = e.id
        }
        break
      }
      case 'vendor.po_raised':
        s.vendorItems[d.itemId] = {
          eid: e.id,
          itemId: d.itemId,
          vendor: d.vendor || null,
          ref: d.ref || null,
          eta: d.eta ? D(d.eta) : null,
          raisedAt: e.at,
          dispatchedAt: null,
          deliveredAt: null,
        }
        break
      case 'vendor.dispatched': {
        const x = s.vendorItems[d.itemId]
        if (x) {
          if (d.eta) x.newEta = D(d.eta)
          x.dispatchedAt = e.at
          if (d.eta) x.eta = D(d.eta)
        }
        break
      }
      case 'vendor.delivered': {
        const x = s.vendorItems[d.itemId]
        if (x) x.deliveredAt = e.at
        break
      }
      case 'delivery.leg':
        s.deliveryLegs.push({ eid: e.id, leg: d.leg, lot: d.lot || null, vehicle: d.vehicle || null, at: e.at })
        break
      case 'notification.sent':
        s.notified.push({
          eid: e.id,
          at: e.at,
          channel: d.channel || 'sms',
          template: d.template || null,
          about: d.about || null,
          linkedTask: d.linkedTask || null,
        })
        break
      case 'rework.raised':
        s.rework.push({
          eid: e.id,
          id: d.id,
          what: d.what,
          room: d.room || null,
          cause: d.cause || 'site',
          kind: d.kind || null,
          party: d.party || null,
          debit: d.debit || null,
          panels: d.panels || null,
          dueBy: d.dueBy ? D(d.dueBy) : null,
          raisedAt: e.at,
          doneAt: null,
        })
        break
      case 'rework.done': {
        const x = s.rework.find((z) => z.id === d.id)
        if (x) x.doneAt = e.at
        break
      }
      case 'site.visit':
        s.visits.push({
          eid: e.id,
          at: e.at,
          purpose: d.purpose,
          serviceId: d.serviceId || null,
          stage: d.stage || null,
          photos: d.photos || 0,
          photoIds: d.photoIds || [],
          passed: d.passed == null ? null : !!d.passed,
          allReceived: d.allReceived == null ? null : !!d.allReceived,
          approved: d.approved == null ? null : !!d.approved,
          geo: d.geo || null,
          by: actorRole,
          note: d.note || null,
        })
        if (d.purpose === 'service_check' && d.serviceId && d.passed != null) {
          const sv = s.services.find((x) => x.id === d.serviceId)
          if (sv && sv.doneAt && !sv.inspected && !sv.failedAt) {
            sv.awaitingCheck = false
            if (d.passed) {
              sv.inspected = true
              sv.inspectedAt = e.at
            } else {
              sv.failedAt = e.at
              sv.failReason = d.note || null
              // the vendor's "done" no longer stands: its work order goes back for the redo
              if (s.workOrders[sv.id]) s.workOrders[sv.id].completedAt = null
            }
          }
        }
        break
      case 'file.stored':
        s.artefacts.files.push({
          eid: e.id,
          at: e.at,
          app: (e.actor && e.actor.app) || null,
          name: d.name,
          kind: d.kind || 'other',
          mime: d.mime,
          bytes: d.bytes || 0,
          sha256: d.sha256,
          about: d.about || null,
          note: d.note || null,
          made: d.made || null,
        })
        break
      case 'photos.uploaded':
        s.photos.push({ eid: e.id, at: e.at, kind: d.kind, count: d.count || 0, photoIds: d.photoIds || [], note: d.note || null })
        break
      case 'items.requested':
        s.itemRequests.push({
          eid: e.id,
          at: e.at,
          id: d.id,
          type: d.type,
          moduleId: d.moduleId || null,
          part: d.part || null,
          qty: d.qty || 1,
          note: d.note || null,
          status: 'raised',
        })
        break
      case 'vendor.rated':
        s.ratings.push({
          eid: e.id,
          at: e.at,
          party: d.party,
          partyLabel: d.partyLabel || d.party,
          serviceId: d.serviceId || null,
          stars: d.stars,
          note: d.note || null,
        })
        break
      case 'customer.notified':
        s.notifiedBy.push({ eid: e.id, at: e.at, milestone: d.milestone, channel: d.channel || 'call', by: actorRole, note: d.note || null })
        break
      case 'coordination.confirmed':
        s.coordinations.push({ eid: e.id, at: e.at, what: d.what, note: d.note || null })
        break
      case 'handover.completed':
        s.handoverDone = {
          eid: e.id,
          at: e.at,
          otp: !!d.otp,
          gift: !!d.gift,
          photos: d.photos || 0,
          photoIds: d.photoIds || [],
          geo: d.geo || null,
        }
        if (!s.tasks.handover.actual) {
          s.tasks.handover.actual = e.at
          s.tasks.handover.actualEid = e.id
        }
        break
      case 'service.assigned': {
        const sv = s.services.find((x) => x.id === d.id)
        if (sv) {
          sv.vendor = d.vendor
          sv.assignedAt = e.at
        }
        break
      }
      case 'context.applied':
        // a correction is a new row naming the one it corrects; the latest stands
        s.contextApplied = { eid: e.id, at: e.at, version: d.version, items: d.items || [], corrects: d.corrects || null }
        break
      case 'lead.estimate':
        s.lead = { ...(s.lead || {}), estimate: { ...d, at: e.at } }
        break
      case 'proposal.raised':
        s.proposals.push({
          eid: e.id,
          id: d.id,
          kind: d.kind,
          value: d.value,
          label: d.label || d.value,
          serviceId: d.serviceId || null,
          team: d.team,
          rule: d.rule || null,
          reasons: d.reasons || [],
          at: e.at,
          status: 'pending',
          decidedAt: null,
          decidedBy: null,
          final: d.value,
          changeReason: null,
        })
        break
      case 'proposal.confirmed': {
        const p = s.proposals.find((x) => x.id === d.id)
        if (p) {
          p.status = 'confirmed'
          p.decidedAt = e.at
          p.decidedBy = actorRole
          p.final = p.value
        }
        break
      }
      case 'proposal.changed': {
        const p = s.proposals.find((x) => x.id === d.id)
        if (p) {
          p.status = 'changed'
          p.decidedAt = e.at
          p.decidedBy = actorRole
          p.final = d.value
          p.finalLabel = d.label || d.value
          p.changeReason = d.reason || null
        }
        break
      }
      case 'handover.signed':
        s.after.signedAt = e.at
        s.after.signedRef = d.docRef || null
        break
      case 'warranty.issued':
        s.after.warranty = { years: d.years || null, ref: d.ref || null, at: e.at }
        break
      case 'nps.received':
        s.after.nps = { score: d.score, comment: d.comment || null, at: e.at }
        s.feedback.push({
          eid: e.id,
          at: e.at,
          touchpoint: 'handover',
          score: Math.max(1, Math.min(5, Math.round((d.score || 0) / 2))),
          comment: d.comment || null,
        })
        break
      case 'delay.reason_recorded': {
        const R = REASONS[d.reasonId]
        if (!R) break
        const prev = s.reasonsRecorded[d.taskId]
        s.reasonsRecorded[d.taskId] = {
          ...R,
          note: d.note || null,
          source: e.actor.kind === 'system' ? 'system' : 'person',
          byRole: actorRole,
          at: e.at,
          eid: e.id,
          overrode: prev && prev.source === 'system' && prev.id !== R.id ? prev.id : null,
        }
        break
      }
      case 'action.snoozed':
        s.snoozes[d.obligationId] = { until: D(d.until), reason: e.reason || null, at: e.at, eid: e.id }
        break
      case 'feedback.received':
        s.feedback.push({ eid: e.id, at: e.at, touchpoint: d.touchpoint, score: d.score, comment: d.comment || null })
        break
      // ---- vendor work orders (16 Oct 2026). A site service's work order goes under the service's id and keeps the
      // service's own fields in step (its window, start, done, inspection), so the site rules read the same facts.
      case 'work_order.raised': {
        const w = woRecord(s, d.id)
        Object.assign(w, {
          eid: e.id,
          raisedAt: e.at,
          vendor: d.vendor || w.vendor,
          party: d.party || 'installer',
          kind: d.kind || null,
          title: d.title || null,
          scope: d.scope || [],
          amount: d.amount == null ? null : d.amount,
          basis: d.basis || null,
          po: d.po || null,
          from: d.from ? D(d.from) : null,
          days: d.days || null,
          rule: d.rule || null,
        })
        break
      }
      case 'work_order.accepted':
        woRecord(s, d.id).acceptedAt = e.at
        break
      case 'work_order.crew_assigned': {
        const w = woRecord(s, d.id)
        w.crew = (d.crew || []).filter(Boolean)
        w.lead = d.lead || w.crew[0] || null
        w.crewAt = e.at
        break
      }
      case 'work_order.scheduled': {
        const w = woRecord(s, d.id)
        w.from = d.from ? D(d.from) : w.from
        w.scheduledAt = e.at
        const sv = s.services.find((x) => x.id === d.id)
        if (sv && d.from) sv.scheduledFor = D(d.from)
        break
      }
      case 'work_order.day_logged': {
        const w = woRecord(s, d.id)
        w.log.push({ eid: e.id, at: e.at, photos: d.photos || 0, photoIds: d.photoIds || [], note: d.note || null, geo: d.geo || null, done: d.done || null })
        if (!w.startedAt) w.startedAt = e.at
        // back at the site after a redo was asked: the redo is under way (the check stays in w.checks)
        if (w.passed === false) w.passed = null
        const sv = s.services.find((x) => x.id === d.id)
        if (sv) {
          if (sv.doneAt && !sv.inspected && sv.failedAt) {
            sv.redo = true
            sv.doneAt = null
            sv.startedAt = e.at
          } else if (!sv.startedAt) sv.startedAt = e.at
        }
        break
      }
      case 'work_order.completed': {
        const w = woRecord(s, d.id)
        w.completedAt = e.at
        w.completedPhotos = d.photos || 0
        w.completedNote = d.note || null
        w.checkedAt = null
        w.passed = null
        const sv = s.services.find((x) => x.id === d.id)
        if (sv && !(sv.doneAt && sv.inspected)) {
          sv.doneAt = e.at
          sv.inspected = false
          sv.failedAt = null
          sv.redo = false
          sv.awaitingCheck = true
        }
        break
      }
      case 'work_order.checked': {
        const w = woRecord(s, d.id)
        w.checkedAt = e.at
        w.passed = d.passed !== false
        w.checkNote = d.note || null
        w.checkedBy = actorRole
        w.checks.push({ eid: e.id, at: e.at, passed: w.passed, note: d.note || null, photos: d.photos || 0, geo: d.geo || null })
        if (!w.passed) w.completedAt = null
        const sv = s.services.find((x) => x.id === d.id)
        if (sv && sv.doneAt && !sv.inspected) {
          sv.awaitingCheck = false
          if (w.passed) {
            sv.inspected = true
            sv.inspectedAt = e.at
          } else {
            sv.failedAt = e.at
            sv.failReason = d.note || null
          }
        }
        break
      }
      case 'work_order.paid': {
        const w = woRecord(s, d.id)
        w.paidAt = e.at
        w.paidAmount = d.amount == null ? w.amount : d.amount
        w.paidRef = d.ref || null
        break
      }
      case 'items.status': {
        const x = s.itemRequests.find((z) => z.id === d.id)
        if (x) {
          x.status = d.status
          x.statusAt = e.at
          if (d.eta) x.eta = D(d.eta)
          x.history = [...(x.history || []), { status: d.status, at: e.at, by: actorRole, note: d.note || null }]
        }
        break
      }
      default:
        break
    }
  }

  // Expected dates: explicit where set, otherwise planned shifted by the
  // predecessor's delay. Status per task.
  // Milestones: schedule with amounts, paid state, link state.
  // before booking, the quote in use is the value a booking is paid against
  const usedQuote = s.artefacts.quotes.find((q) => q.version === s.quoteUsed) || null
  const shareQuote = [usedQuote, ...[...s.artefacts.quotes].reverse()].find((q) => q && q.modularShare != null)
  s.modularShare = shareQuote ? shareQuote.modularShare : null
  s.milestones = s.milestoneSchedule.map((m) => {
    const base = (m.id === 'booking' ? s.bookingValue || s.value : s.value) || (usedQuote ? usedQuote.value : null)
    // a milestone that splits modular and services (PD, 12 Oct 2026): each part's own share of the value
    const pct =
      m.parts && s.modularShare != null
        ? s.modularShare * (m.parts.modular || 0) + (1 - s.modularShare) * (m.parts.services || 0)
        : m.tranchePct || 0
    const pays = s.payments.filter((p) => p.milestoneId === m.id)
    const paidAmount = pays.reduce((a, p) => a + p.amount, 0)
    const link = [...s.linksSent].reverse().find((l) => l.milestoneId === m.id)
    const commit = [...s.payCommits].reverse().find((c) => c.milestoneId === m.id)
    return {
      ...m,
      committedBy: commit ? commit.by : null,
      committedAt: commit ? commit.at : null,
      amountDue: Math.round(((base || 0) * pct) / 100),
      paidAmount,
      paid: pays.length > 0,
      paidAt: pays.length ? pays[pays.length - 1].at : null,
      linkSentAt: link ? link.at : null,
    }
  })
  s.money = { approved: s.value, paid: s.payments.reduce((a, p) => a + p.amount, 0) }
  s.money.outstanding = Math.max(0, (s.value || 0) - s.money.paid)
  s.money.collectedPct = s.value ? Math.round((s.money.paid / s.value) * 100) : 0

  // Readiness.
  s.readiness.missing = READINESS_GATE_FIELDS.filter((f) => !s.readiness.fields[f] || s.readiness.fields[f] === 'pending')
  s.readiness.complete = s.readiness.missing.length === 0 && READINESS_GATE_FIELDS.every((f) => s.readiness.fields[f] !== undefined)
  s.readiness.filled = READINESS_FIELDS.filter((f) => s.readiness.fields[f.id] !== undefined).length

  // Customer tasks: the customer's own work that gates ours.
  for (const x of s.customerTasks) {
    x.status = x.actual ? 'done' : x.expected && x.expected < today ? 'overdue' : 'pending'
    if (!x.actual && x.expected && x.expected < today) x.expected = today
  }
  // Gates.
  s.gates = {}
  for (const [taskId, reqs] of Object.entries(GATES)) {
    const blockers = []
    for (const r of reqs) {
      if (r.kind === 'milestone') {
        const m = s.milestones.find((x) => x.id === r.id)
        // a schedule without this milestone has no such payment to wait for (the booking covers measurement)
        if (m ? !m.paid : !s.milestoneSchedule.length) blockers.push(`${m ? m.label : r.id} unpaid`)
      }
      if (r.kind === 'task_done' && !(s.tasks[r.id] && s.tasks[r.id].actual)) blockers.push(`${TASK_BY_ID[r.id].label} not done`)
      if (r.kind === 'readiness' && !s.readiness.complete) blockers.push(`site readiness incomplete (${s.readiness.missing.length} items)`)
      if (r.kind === 'drawing_approved' && !s.artefacts.drawings.some((d) => d.set === r.set && d.status === 'approved'))
        blockers.push('final 2D not approved')
      if (r.kind === 'no_open_snags' && s.snags.some((x) => x.status === 'open'))
        blockers.push(`${s.snags.filter((x) => x.status === 'open').length} snags open`)
      if (r.kind === 'no_open_rework' && s.rework.some((x) => !x.doneAt))
        blockers.push(`${s.rework.filter((x) => !x.doneAt).length} rework open`)
      if (r.kind === 'customer_tasks') {
        const open = s.customerTasks.filter((x) => x.gates === r.gate && !x.actual)
        if (open.length) blockers.push(`${open.map((x) => x.label).join(', ')} (customer) not done`)
      }
    }
    s.gates[taskId] = { taskId, cleared: blockers.length === 0, blockers }
  }

  // What, other than the plan, decides when a task can happen: an unpaid milestone (the customer's committed date),
  // a customer task, site readiness, a before‑install service not yet inspected, an approval, open snags or rework.
  const latest = (arr) => arr.reduce((a, d) => (d && (!a || d > a) ? d : a), null)
  const constraintOf = (t) => {
    const cands = []
    for (const r of GATES[t.id] || []) {
      if (r.kind === 'milestone') {
        const m = s.milestones.find((z) => z.id === r.id)
        if (m && !m.paid) {
          const known = !!(m.committedBy && m.committedBy >= today)
          cands.push({ kind: 'payment', id: m.id, label: m.label, date: known ? m.committedBy : today, owner: 'customer', known })
        }
      }
      if (r.kind === 'task_done') {
        const p = s.tasks[r.id]
        if (p && !p.actual && p.expected)
          cands.push({ kind: 'task', id: r.id, label: p.label, date: p.expected, owner: p.owner, inherited: true })
      }
      if (r.kind === 'readiness' && !s.readiness.complete) {
        const ct = s.customerTasks.filter((z) => !z.actual && z.gates === t.id)
        const d = latest(ct.map((z) => z.expected))
        cands.push({
          kind: 'readiness',
          id: 'readiness',
          label: `site readiness: ${s.readiness.missing.join(', ')}`,
          date: d && d >= today ? d : today,
          owner: 'customer',
          known: !!(d && d >= today),
        })
      }
      if (r.kind === 'customer_tasks')
        for (const z of s.customerTasks.filter((c) => c.gates === r.gate && !c.actual))
          cands.push({
            kind: 'customer_task',
            id: z.id,
            label: z.label,
            date: z.expected && z.expected >= today ? z.expected : today,
            owner: 'customer',
            known: !!(z.expected && z.expected >= today),
          })
      if (r.kind === 'drawing_approved' && !s.artefacts.drawings.some((d) => d.set === r.set && d.status === 'approved'))
        cands.push({ kind: 'drawing', id: '2d', label: 'final 2D approval', date: today, owner: 'design_qc', known: false })
      if (r.kind === 'no_open_snags') {
        const open = s.snags.filter((z) => z.status === 'open')
        if (open.length)
          cands.push({
            kind: 'snags',
            id: 'snags',
            label: `${open.length} snags open`,
            date: today,
            owner: 'project_manager',
            known: false,
          })
      }
      if (r.kind === 'no_open_rework') {
        const open = s.rework.filter((z) => !z.doneAt)
        if (open.length) {
          const d = latest(open.map((z) => z.dueBy))
          cands.push({
            kind: 'rework',
            id: open[0].id,
            label: `rework ${open.map((z) => z.id).join(', ')}`,
            date: d && d >= today ? d : today,
            owner: 'project_manager',
            known: !!(d && d >= today),
          })
        }
      }
    }
    if (t.id === 'deliver_at_site')
      for (const sv of s.services.filter((z) => z.when === 'before_install' && !(z.doneAt && z.inspected))) {
        const known = !!(sv.scheduledFor && sv.scheduledFor >= today)
        cands.push({
          kind: 'service',
          id: sv.id,
          label: sv.label,
          date: known ? addDays(sv.scheduledFor, 1) : today,
          owner: 'vendor',
          vendor: sv.vendor || null,
          known,
          redo: !!(sv.redo || sv.failedAt),
        })
      }
    if (t.id === 'installation')
      for (const v of Object.values(s.vendorItems).filter((z) => !z.deliveredAt && z.eta && z.eta < today)) {
        const item = s.scope.find((x) => x.id === v.itemId) || { label: v.itemId }
        const known = !!(v.newEta && v.newEta >= today)
        cands.push({
          kind: 'vendor',
          id: v.itemId,
          label: `${item.label.replace(/,.*$/, '')} from ${v.vendor || 'the vendor'}`,
          date: known ? v.newEta : today,
          owner: 'vendor',
          vendor: v.vendor || null,
          known,
        })
      }
    if (!cands.length) return null
    return cands.reduce((a, c) => (c.date > a.date ? c : a))
  }
  for (const t of TASKS) {
    const x = s.tasks[t.id]
    if (x.actual) {
      x.status = 'done'
      x.delayDays = x.planned ? diffDays(x.actual, x.planned) : 0
      continue
    }
    if (!x.planned) {
      x.status = 'unplanned'
      x.delayDays = 0
      continue
    }
    const pred = t.after ? s.tasks[t.after] : null
    const predDelay = pred ? Math.max(0, pred.delayDays || 0) : 0
    const rolled = addDays(x.planned, predDelay)
    x.shiftFrom = predDelay > 0 ? { kind: 'task', id: pred.id, label: pred.label, inherited: true } : null
    if (!x.expected || x.expectedSource === 'baseline') {
      x.expected = rolled
      x.expectedSource = predDelay > 0 ? 'derived' : 'baseline'
    } else {
      const floor = pred ? pred.actual || pred.expected : null
      if (floor && x.expected < floor) {
        x.expected = floor
        x.expectedSource = 'derived'
      }
    } // a set date may compress the plan, but cannot precede what it waits on
    const c = constraintOf(t)
    x.constraint = c
    if (c && c.date > x.expected) {
      x.expected = c.date
      x.expectedSource = 'constraint'
      x.shiftFrom = c
    } else if (c && c.kind !== 'task' && x.expectedSource === 'manual') x.shiftFrom = c // the owner set the date with this constraint in mind
    if (x.expected < today) {
      x.expected = today
      x.expectedSource = x.expectedSource === 'manual' ? 'manual' : 'derived'
      if (!x.shiftFrom || x.shiftFrom.inherited) x.shiftFrom = { kind: 'self', id: t.id, label: t.label }
    }
    x.status = x.planned < today ? 'overdue' : 'pending'
    x.delayDays = diffDays(x.expected, x.planned)
    if (x.delayDays > 0 && !x.shiftFrom) x.shiftFrom = { kind: 'self', id: t.id, label: t.label }
  }
  for (const q of s.artefacts.quotes) if (s.artefacts.designs.some((d) => d.version === q.version)) q.designVersion = q.version
  s.taskList = TASKS.map((t) => s.tasks[t.id])

  // Phases: due = planned of the last task; progress.
  s.phases = {}
  for (const p of PHASES) {
    const ts = s.taskList.filter((t) => t.phase === p.id)
    const last = s.tasks[PHASE_LAST_TASK[p.id]]
    s.phases[p.id] = {
      id: p.id,
      label: p.label,
      due: last ? last.planned : null,
      expected: last ? last.actual || last.expected : null,
      done: ts.filter((t) => t.status === 'done').length,
      total: ts.length,
      complete: last ? !!last.actual : false,
    }
  }

  // Status: explicit wins, then the highest ladder step whose task is done.
  if (s.explicitStatus) s.status = s.explicitStatus
  else {
    s.status = 'lead'
    for (const st of ORDER_STATUSES) if (st.byTask && s.tasks[st.byTask] && s.tasks[st.byTask].actual) s.status = st.id
  }
  s.statusLabel = STATUS_BY_ID[s.status].label

  // Iterations: how many quote versions and sessions it took. The alignment
  // metric. Hypothesis under test: with voice capture and a persona, versions
  // to book fall from five to ten down to two to four.
  const bookedAt = s.bookedAt,
    r2pAt = s.tasks.ready_to_produce.actual
  s.iterations = {
    versionsToBook: bookedAt ? s.artefacts.quotes.filter((q) => q.at <= bookedAt).length : null,
    versionsToR2P: r2pAt ? s.artefacts.quotes.filter((q) => q.at <= r2pAt).length : null,
    versionsTotal: s.artefacts.quotes.length,
    sessionsToBook: bookedAt ? s.meetings.filter((m) => m.kind === 'pre_ob' && m.done && (m.doneAt || m.at) <= bookedAt).length : null,
    voiceCaptured: s.transcripts.some((t) => t.phase === 'pre_ob'),
  }

  // Handover and health.
  const h = s.tasks.handover
  s.handover = { planned: h.planned, expected: h.actual || h.expected, actual: h.actual }
  s.handover.daysToBreach = h.planned ? diffDays(h.planned, s.handover.expected) : null

  // Site sequencing rules: check every home against the construction principles.
  const svc = (kind) =>
    s.services.find((x) => (x.kind || x.id) === kind || (x.label || '').toLowerCase().startsWith(kind.replace('_', ' ')))
  const when = (ref, at) => {
    if (ref.kind === 'task') {
      const t = s.tasks[ref.id]
      return t ? t.actual : null
    }
    if (ref.kind === 'service') {
      const v = svc(ref.id)
      if (v) return at === 'start' ? v.startedAt || v.doneAt : v.doneAt
      const c = s.customerTasks.find((x) => x.kind === ref.id)
      return c ? c.actual : undefined
    }
    if (ref.kind === 'customer_task') {
      const c = s.customerTasks.find((x) => (x.kind || x.id) === ref.id || (x.label || '').toLowerCase().includes(ref.id))
      if (!c) return undefined
      return c.actual
    }
    return undefined
  }
  s.ruleChecks = SITE_RULES.map((r) => {
    const b = when(r.before),
      a = when(r.after, r.after.at)
    if (b === undefined || a === undefined) return { ...r, status: 'not_applicable' }
    if (!a) return { ...r, status: b ? 'holding' : 'pending' }
    if (!b)
      return {
        ...r,
        status: 'violated',
        by: null,
        detail: `${r.after.id.replace(/_/g, ' ')} done ${fmtD(a)} before ${r.before.id.replace(/_/g, ' ')} was done at all`,
      }
    return b <= a
      ? { ...r, status: 'kept', detail: `${fmtD(b)} then ${fmtD(a)}` }
      : {
          ...r,
          status: 'violated',
          by: diffDays(b, a),
          detail: `${r.after.id.replace(/_/g, ' ')} ${fmtD(a)} came ${diffDays(b, a)} days before ${r.before.id.replace(/_/g, ' ')} ${fmtD(b)}`,
        }
  })
  s.violations = s.ruleChecks.filter((r) => r.status === 'violated')
  // Coordination: how long modular material waited after the ceiling was done, or how long the site sat idle.
  const ceiling = svc('false_ceiling'),
    deliv = s.tasks.deliver_at_site
  s.coordination =
    ceiling && ceiling.doneAt && ceiling.inspected
      ? {
          ceilingDone: ceiling.doneAt,
          delivery: deliv.actual || deliv.expected,
          gapDays: diffDays(deliv.actual || deliv.expected, ceiling.doneAt),
          target: COORDINATION_TARGET_DAYS,
        }
      : null
  // Scope changed after design finalisation with no design revision since.
  const fin = s.tasks.design_3d_quote_finalisation.actual
  for (const c of s.scopeChanges) {
    c.afterFinal = !!(fin && c.at >= fin)
    const key = new RegExp(`${String(c.itemId).replace(/_/g, '[ _]')}|${String(c.label || c.itemId).split(' ')[0]}`, 'i')
    const rev = s.artefacts.designs.find((d) => d.at > c.at && ((d.reflects || []).includes(c.itemId) || key.test(d.note || '')))
    c.revisedBy = rev ? `design v${rev.version}` : null
    c.unrevised = c.afterFinal && !rev
  }
  s.unrevisedScope = s.scopeChanges.filter((c) => c.unrevised)

  // Delay ledger: incremental delay per task, net of what it inherited.
  const rows = []
  let cascade = 0
  for (const t of TASKS) {
    const x = s.tasks[t.id]
    if (!x.planned || x.delayDays <= 0) continue
    const pred = t.after ? s.tasks[t.after] : null
    const waitsOn = x.shiftFrom && x.shiftFrom.kind === 'task' ? s.tasks[x.shiftFrom.id] : null
    const inherited = Math.max(pred ? Math.max(0, pred.delayDays || 0) : 0, waitsOn ? Math.max(0, waitsOn.delayDays || 0) : 0)
    const inc = Math.max(0, x.delayDays - inherited)
    if (inc === 0) {
      cascade++
      continue
    }
    const reasons = []
    if (x.delayReason) reasons.push(x.delayReason)
    if (t.id === 'drawings_quality_check' || t.id === 'final_design_qc_uploaded')
      s.artefacts.drawings.filter((d) => d.set === '2d' && d.status === 'rejected').forEach((d) => reasons.push(`QC rejected: ${d.reason}`))
    if (t.id === 'dispatch' || t.id === 'dispatch_payment_milestone') {
      const g = s.gates[t.id]
      if (g && !g.cleared) reasons.push(...g.blockers)
    }
    if (t.id === 'installation_quality_check' && s.meetings.filter((m) => m.kind === 'iqc').length > 1)
      reasons.push(`IQC rescheduled ${s.meetings.filter((m) => m.kind === 'iqc').length - 1} times`)
    s.changes
      .filter((c) => c.status === 'approved' && c.affectsTask === t.id && c.daysDelta > 0)
      .forEach((c) => reasons.push(`Customer change ${c.id}: ${c.what} (+${c.daysDelta} days)`))
    // The structured reason: recorded by a person, else deduced by the system where the evidence is unambiguous.
    let reason = s.reasonsRecorded[t.id] || null
    if (!reason) {
      const g = s.gates[t.id]
      const deduce = (id, note) => ({ ...REASONS[id], note, source: 'system', byRole: 'sys:oms', at: null, eid: null, overrode: null })
      const sf = !x.actual && x.shiftFrom && !['task', 'self'].includes(x.shiftFrom.kind) ? x.shiftFrom : null
      if (sf) {
        reason = deduce(
          sf.kind === 'payment'
            ? 'customer.payment_held'
            : sf.kind === 'customer_task' || sf.kind === 'readiness'
              ? 'customer.site_not_ready'
              : sf.kind === 'service'
                ? sf.redo
                  ? 'supply.service_redo'
                  : 'supply.vendor_late'
                : sf.kind === 'vendor'
                  ? 'supply.direct_ship_missing'
                  : sf.kind === 'drawing'
                    ? 'design.qc_rejection'
                    : sf.kind === 'rework'
                      ? 'site.damage_transit_site'
                      : 'process.other',
          `${sf.label}${sf.known && sf.date ? `, ${fmtD(sf.date)}` : ', no date yet'}`
        )
        reason.root = sf
      } else if (g && !g.cleared && g.blockers.some((b) => /unpaid|Payment Milestone not done/.test(b)))
        reason = deduce('customer.payment_held', g.blockers.filter((b) => /unpaid/.test(b)).join('; ') || 'payment threshold')
      else if (
        s.unrevisedScope.length &&
        [
          'design_sign_off',
          'works_contract_sign_off',
          'ready_to_produce',
          'carcass_assembly',
          'shutter_assembly',
          'installation',
          'installation_quality_check',
          'ready_for_handover',
        ].includes(t.id) &&
        (t.id !== 'ready_for_handover' || s.rework.some((r) => /scope|height|loft|ceiling/i.test(r.what)))
      )
        reason = deduce('design.scope_unrevised', s.unrevisedScope.map((c) => c.label).join(', '))
      else if (
        (t.id === 'drawings_quality_check' ||
          t.id === 'final_design_qc_uploaded' ||
          t.id === 'scope_of_work_approval' ||
          t.id === 'design_sign_off' ||
          t.id === 'works_contract_sign_off' ||
          t.id === 'ready_to_produce') &&
        s.artefacts.drawings.some((d) => d.set === '2d' && d.status === 'rejected')
      )
        reason = deduce(
          s.artefacts.drawings.some((d) => d.status === 'rejected' && /mismatch/i.test(d.reason || ''))
            ? 'design.quote_drawing_mismatch'
            : 'design.qc_rejection',
          s.artefacts.drawings
            .filter((d) => d.status === 'rejected')
            .map((d) => d.reason)
            .join('; ')
        )
      else if (g && !g.cleared && g.blockers.some((b) => /\(customer\) not done|readiness/.test(b)))
        reason = deduce('customer.site_not_ready', g.blockers.filter((b) => /customer|readiness/.test(b)).join('; '))
      else if (
        (t.id === 'deliver_at_site' || t.id === 'procured' || t.id === 'installation') &&
        Object.values(s.vendorItems).some((v) => !v.deliveredAt && v.eta && v.eta < today)
      )
        reason = deduce('supply.vendor_late', 'vendor past its ETA')
      else if (s.changes.some((c) => c.status === 'approved' && c.affectsTask === t.id && c.daysDelta > 0))
        reason = deduce(
          'customer.change_of_mind',
          s.changes
            .filter((c) => c.status === 'approved' && c.affectsTask === t.id)
            .map((c) => c.id)
            .join(', ')
        )
      else if (
        ['installation', 'installation_quality_check', 'ready_for_handover'].includes(t.id) &&
        s.rework.some((r) => !r.doneAt && /sketchup|superimpos|panelling/i.test(r.what))
      )
        reason = deduce(
          'design.tool_mismatch',
          s.rework
            .filter((r) => /sketchup|superimpos|panelling/i.test(r.what))
            .map((r) => r.id)
            .join(', ')
        )
      else if (
        s.violations.length &&
        (t.id === 'deliver_at_site' || t.id === 'installation' || t.id === 'segregation' || t.id === 'carcass_assembly')
      )
        reason = deduce('site.sequence_broken', s.violations.map((v) => v.label).join('; '))
      else if (
        s.coordination &&
        s.coordination.gapDays > COORDINATION_TARGET_DAYS &&
        (t.id === 'deliver_at_site' || t.id === 'segregation')
      )
        reason = deduce('site.coordination_gap', `${s.coordination.gapDays} days between ceiling and delivery`)
      else if (s.shortfalls.length && ['installation', 'shutter_assembly', 'installation_quality_check'].includes(t.id))
        reason = deduce('supply.short_shipment', s.shortfalls.map((x) => x.items.join(', ')).join('; '))
      else if (t.id === 'ready_for_handover' && s.rework.some((r) => !r.doneAt))
        reason = deduce(
          s.rework.some((r) => !r.doneAt && r.cause === 'factory') ? 'factory.damage_in_production' : 'site.damage_transit_site',
          s.rework
            .filter((r) => !r.doneAt)
            .map((r) => r.id)
            .join(', ')
        )
      else if (t.id === 'ready_for_handover' && s.snags.some((x) => x.status === 'open'))
        reason = deduce('site.damage_transit_site', `${s.snags.filter((x) => x.status === 'open').length} snags open`)
    }
    if (reason) {
      const known = x.planned
      reason.withinDay = reason.at && known ? diffDays(reason.at, known) <= 1 : reason.source === 'system'
    }
    rows.push({
      taskId: t.id,
      label: t.label,
      phase: t.phase,
      days: inc,
      totalSlip: x.delayDays,
      status: x.status,
      recoverable: x.status !== 'done',
      reasons: [...new Set(reasons)],
      owner: t.owner,
      reason,
      attribution: reason ? reason.attribution : 'unexplained',
    })
  }
  rows.sort((a, b) => b.days - a.days)
  const total = rows.reduce((a, r) => a + r.days, 0)
  const net = Math.max(0, -(s.handover.daysToBreach || 0))
  const byAttribution = { customer: 0, us: 0, vendor: 0, unexplained: 0 }
  for (const r of rows) byAttribution[r.attribution] = (byAttribution[r.attribution] || 0) + r.days
  const byFamily = {}
  for (const r of rows) if (r.reason) byFamily[r.reason.family] = (byFamily[r.reason.family] || 0) + r.days
  s.delayLedger = {
    rows,
    total,
    net,
    absorbed: Math.max(0, total - net),
    recoverable: rows.filter((r) => r.recoverable).reduce((a, r) => a + r.days, 0),
    cascadeCount: cascade,
    byAttribution,
    byFamily,
    unexplained: rows.filter((r) => !r.reason),
    explainedPct: rows.length ? Math.round((rows.filter((r) => r.reason).length / rows.length) * 100) : null,
  }

  // ---- Ideal‑experience derivations [PROPOSED] ---------------------------
  // The promise as the customer heard it, against what we now expect.
  const told = s.promises.length ? s.promises[s.promises.length - 1] : null
  s.promise = {
    current: told,
    revisions: Math.max(0, s.promises.length - 1),
    drift: told && s.handover.expected ? diffDays(s.handover.expected, told.date) : null,
  }
  s.promise.stale = !h.actual && s.promise.drift != null && s.promise.drift > 0

  // The move-in date of record: the customer's own date, agreed when the home books, committed with the programme at
  // All-Set-Go. However it moves, it never sits closer to the plan's handover than Timeline's buffer; and the plan of
  // record says which move-in it was made against.
  const mi = s.dateDriver && s.dateDriver.by && s.dateDriver.kind !== 'none' ? s.dateDriver : null
  const handAt = h.actual || s.handover.expected
  s.moveIn = {
    date: mi ? mi.by : null,
    kind: mi ? mi.kind : null,
    setBy: mi ? mi.setBy : null,
    setAt: mi ? mi.at : null,
    agreed: !!s.bookedAt,
    committed: !!s.tasks.ready_to_produce.actual,
    handover: handAt || null,
    earliest: handAt ? addDays(handAt, MOVE_IN_AFTER_HANDOVER_DAYS) : null,
    plannedFor: s.planOfRecord ? s.planOfRecord.moveIn : null,
  }

  // Why the date matters, and how much room is left against it.
  if (s.dateDriver) {
    s.dateDriver.label = DATE_DRIVER_KINDS[s.dateDriver.kind] || s.dateDriver.kind
    s.dateDriver.slack = s.dateDriver.by && s.handover.expected ? diffDays(s.dateDriver.by, s.handover.expected) : null
  }

  // Touch: every contact with the customer in either direction, and the next one planned. The assistant's answers
  // are not a person's contact, so they never break a silence.
  const touches = [
    ...s.messages
      .filter((m) => m.speakerRole !== 'assistant')
      .map((m) => ({ at: m.at, kind: 'message', role: m.speakerRole, dir: m.speakerRole === 'customer' ? 'in' : 'out' })),
    ...s.contacts.map((c) => ({
      at: c.at,
      kind: c.channel,
      role: c.byRole,
      dir: c.direction === 'inbound' ? 'in' : 'out',
      purpose: c.purpose,
    })),
    ...s.meetings
      .filter((m) => m.done)
      .map((m) => ({ at: m.doneAt || m.at, kind: MEETING_LABELS[m.kind] || m.kind, role: 'meeting', dir: 'both' })),
    ...s.transcripts
      .filter((t) => t.mode !== 'in_person')
      .map((t) => ({ at: t.at, kind: MEETING_LABELS[t.kind] || t.kind, role: 'call', dir: 'both' })),
    ...s.notified.map((n) => ({ at: n.at, kind: `${n.channel} sent`, role: 'system', dir: 'out' })),
  ].sort((a, b) => a.at - b.at)
  const lastTouch = touches[touches.length - 1] || null
  const nextTouch =
    [
      ...s.touchPlans.filter((p) => p.at >= today).map((p) => ({ at: p.at, byRole: p.byRole, about: p.about, kind: 'planned' })),
      ...Object.values(
        s.meetings
          .filter((m) => m.scheduledFor)
          .reduce((m, x) => {
            m[x.kind] = x
            return m
          }, {})
      )
        .filter((m) => !m.done && m.scheduledFor >= today)
        .map((m) => ({ at: m.scheduledFor, byRole: m.with || null, about: MEETING_LABELS[m.kind] || m.kind, kind: 'meeting' })),
    ].sort((a, b) => a.at - b.at)[0] || null
  s.touch = {
    last: lastTouch,
    silenceDays: lastTouch ? diffDays(today, lastTouch.at) : null,
    next: nextTouch,
    count: touches.length,
    inbound: touches.filter((t) => t.dir === 'in').length,
  }

  // Pulse: the mood heard, from contacts, messages and touchpoint feedback.
  const scoreToMood = (n) => (n >= 5 ? 'delighted' : n === 4 ? 'engaged' : n === 3 ? 'calm' : n === 2 ? 'anxious' : 'frustrated')
  const moodPts = [
    ...s.feedback.map((f) => ({ at: f.at, mood: scoreToMood(f.score), from: `feedback at ${f.touchpoint.replace(/_/g, ' ')}`, rank: 0 })),
    ...s.messages.filter((m) => m.mood).map((m) => ({ at: m.at, mood: m.mood, from: 'message', rank: 1 })),
    ...s.transcripts
      .filter((t) => t.mood)
      .map((t) => ({ at: t.at, mood: t.mood, from: `${(MEETING_LABELS[t.kind] || t.kind).toLowerCase()} transcript`, rank: 1 })),
    ...s.contacts.filter((c) => c.mood).map((c) => ({ at: c.at, mood: c.mood, from: c.channel, rank: 2 })),
  ].sort((a, b) => a.at - b.at || a.rank - b.rank)
  const sc = (m) => (MOOD_BY_ID[m] ? MOOD_BY_ID[m].score : 3)
  const lastM = moodPts[moodPts.length - 1] || null,
    prevM = moodPts[moodPts.length - 2] || null
  s.pulse = {
    latest: lastM ? lastM.mood : null,
    latestAt: lastM ? lastM.at : null,
    score: lastM ? sc(lastM.mood) : null,
    trend:
      lastM && prevM
        ? sc(lastM.mood) > sc(prevM.mood)
          ? 'improving'
          : sc(lastM.mood) < sc(prevM.mood)
            ? 'worsening'
            : 'steady'
        : 'steady',
    history: moodPts,
  }

  // Scope items: one state per item, so "how is my kitchen" has one answer.
  const approved2d = s.artefacts.drawings.some((d) => d.set === '2d' && d.status === 'approved')
  const roomOf = (r) =>
    String(r || '')
      .toLowerCase()
      .split(' ')[0]
  s.scopeStatus = s.scope.map((it) => {
    const snags = s.snags.filter((x) => x.status === 'open' && it.room && roomOf(x.room) === roomOf(it.room))
    let state
    if (it.path === 'customer_scope') state = s.readiness.fields.customerSow === 'completed' ? 'complete' : 'customer'
    else if (h.actual) state = 'complete'
    else if (snags.length) state = 'snagged'
    else if (
      it.path === 'service' &&
      s.services.some((v) => v.label.toLowerCase().startsWith(it.label.toLowerCase().split(',')[0].split(' ')[0]))
    ) {
      const sv = s.services.find((v) => v.label.toLowerCase().startsWith(it.label.toLowerCase().split(',')[0].split(' ')[0]))
      state = sv.doneAt ? 'installed' : sv.scheduledFor ? 'ready' : 'in_production'
    } else if (it.path === 'source_direct' && s.vendorItems[it.id]) {
      const v = s.vendorItems[it.id]
      state = v.deliveredAt ? (s.tasks.installation.actual ? 'installed' : 'delivered') : v.dispatchedAt ? 'in_transit' : 'in_production'
    } else if (s.tasks.installation.actual) state = 'installed'
    else if (s.tasks.deliver_at_site.actual) state = 'delivered'
    else if (s.tasks.dispatch.actual || s.deliveryLegs.length) state = 'in_transit'
    else if (it.path === 'make' ? s.tasks.produced.actual : s.tasks.procured.actual) state = 'ready'
    else if (s.tasks.production_start.actual || (it.path !== 'make' && s.procurement.some((p) => p.label === it.label)))
      state = 'in_production'
    else if (approved2d) state = 'designed'
    else state = 'designing'
    const def = SCOPE_STATES[state]
    const label =
      state === 'snagged'
        ? `${snags.length} snag${snags.length === 1 ? '' : 's'}`
        : (it.path === 'service' && def.service) ||
          ((it.path === 'source_stocked' || (it.path === 'source_direct' && state === 'in_transit')) && def.source) ||
          def.label
    return { ...it, state, stateLabel: label, snags: snags.length }
  })
  s.rooms = [...new Set(s.scopeStatus.map((x) => x.room || 'Whole home'))].map((room) => ({
    room,
    items: s.scopeStatus.filter((x) => (x.room || 'Whole home') === room),
  }))

  // Waiting on the customer: what only they can do, and what it unlocks.
  s.customerActions = []
  const nextUnpaid = s.milestones.find((m) => !m.paid)
  if (nextUnpaid && !h.actual) {
    const trig = s.tasks[nextUnpaid.triggerTask]
    const gateEntry = Object.entries(GATES).find(([, reqs]) => reqs.some((r) => r.kind === 'milestone' && r.id === nextUnpaid.id))
    const gateTask = gateEntry ? s.tasks[gateEntry[0]] : null
    if (nextUnpaid.linkSentAt || (trig && (trig.actual || (trig.expected && diffDays(trig.expected, today) <= 7))))
      s.customerActions.push({
        kind: 'pay',
        what: `Pay ${PAY_WORDS[nextUnpaid.id] || nextUnpaid.label.replace(/,.*$/, '')}`,
        amount: nextUnpaid.amountDue,
        due: gateTask ? gateTask.expected : trig ? trig.expected : today,
        unlocks: gateTask ? gateTask.label : nextUnpaid.id === 'booking' && !s.bookedAt ? 'Booking and site measurement' : null,
        milestoneId: nextUnpaid.id,
        linkSentAt: nextUnpaid.linkSentAt,
      })
  }
  if (s.tasks.production_start.actual && !s.tasks.dispatch.actual) {
    const disp = s.tasks.dispatch
    if (s.readiness.missing.includes('customerSow') && !s.customerTasks.length)
      s.customerActions.push({
        kind: 'site',
        what: 'Finish your own site work (civil, electrical, painting)',
        due: addDays(disp.expected, -1),
        unlocks: 'Dispatch',
      })
    if (s.readiness.missing.includes('keyHandover'))
      s.customerActions.push({ kind: 'site', what: 'Hand over the keys', due: addDays(disp.expected, -1), unlocks: 'Dispatch' })
  }
  for (const x of s.customerTasks.filter((z) => !z.actual))
    s.customerActions.push({
      kind: 'site',
      what: `Finish ${x.label.toLowerCase()}`,
      due: x.expected,
      unlocks: TASK_BY_ID[x.gates] ? TASK_BY_ID[x.gates].label : x.gates,
      customerTaskId: x.id,
    })
  if (s.tasks.design_sign_off.actual && !s.tasks.works_contract_sign_off.actual)
    s.customerActions.push({
      kind: 'sign',
      what: 'Sign the works contract',
      due: s.tasks.works_contract_sign_off.expected,
      unlocks: 'Ready to Produce',
    })
  if (s.tasks.design_3d_quote_finalisation.actual && !s.tasks.ready_to_produce.actual && !s.materialDeckAcceptedAt)
    s.customerActions.push({
      kind: 'accept',
      what: 'Accept the material and process deck',
      due: s.tasks.design_sign_off.expected,
      unlocks: 'Design Sign‑off',
    })
  const forApproval = s.snags.filter((x) => x.approval === 'sent')
  if (forApproval.length)
    s.customerActions.push({
      kind: 'approve',
      what: `Approve ${forApproval.length} fixed snag${forApproval.length === 1 ? '' : 's'}`,
      due: today,
      unlocks: 'Ready for Handover',
    })
  if (s.notifications.some((n) => n.code === 'google_space_not_joined' && !n.clearedAt))
    s.customerActions.push({
      kind: 'join',
      what: 'Join the Google Space',
      due: addDays(s.bookedAt || today, 2),
      unlocks: 'All drawings and updates',
    })
  for (const c of s.changes.filter((x) => x.status === 'requested' && x.byRole !== 'customer'))
    s.customerActions.push({
      kind: 'decide',
      what: `Decide on change ${c.id}: ${c.what}`,
      due: today,
      unlocks: c.affectsTask ? TASK_BY_ID[c.affectsTask].label : null,
    })

  // What the customer would see. One plain sentence or two, the headless status.
  const plain = (blockers) =>
    [
      ...new Set(
        blockers.map((b) =>
          /\(customer\) not done/.test(b)
            ? 'your own work being finished'
            : /unpaid|Payment Milestone not done/.test(b)
              ? 'the payment due'
              : /readiness/.test(b)
                ? 'your site being ready and the keys handed over'
                : /snags/.test(b)
                  ? 'the snags being closed'
                  : /not approved|not done/.test(b)
                    ? 'our internal checks'
                    : b
        )
      ),
    ].join(' and ')
  const L = []
  switch (s.status) {
    case 'lead':
      L.push('We are preparing your first design and quote.')
      break
    case 'order_booked': {
      const m = s.tasks.site_measurement
      L.push(
        m.actual
          ? 'Your site has been measured.'
          : `Your measurement visit is ${m.expected ? `on ${fmtD(m.expected)}` : 'being scheduled'}.`
      )
      if (!s.gates.site_measurement.cleared) L.push('The payment to 10% is due before it.')
      break
    }
    case 'design_in_progress': {
      const rej = lastDrawingState(s)
      L.push(rej ? 'Your drawings are back with your designer after our quality check.' : 'Your design is being detailed and checked.')
      L.push(`Sign‑off is expected ${fmtD(s.tasks.design_sign_off.expected)}.`)
      break
    }
    case 'design_signed_off':
      L.push('Your design is signed off.')
      L.push(
        s.gates.ready_to_produce.cleared
          ? 'It is being released to the factory.'
          : `Release to the factory waits on ${plain(s.gates.ready_to_produce.blockers)}.`
      )
      break
    case 'r2p_done':
    case 'in_production': {
      const prod = s.tasks.produced,
        disp = s.tasks.dispatch
      if (prod.actual) {
        L.push('Your home is produced and packed.')
        L.push(
          s.gates.dispatch.cleared
            ? `Dispatch is on ${fmtD(disp.expected)}.`
            : `Dispatch on ${fmtD(disp.expected)} waits on ${plain(s.gates.dispatch.blockers)}.`
        )
      } else {
        L.push('Your home is in production.')
        L.push(`Dispatch is expected ${fmtD(disp.expected)}.`)
      }
      break
    }
    case 'dispatched': {
      const leg = s.deliveryLegs[s.deliveryLegs.length - 1]
      L.push(
        `Your home is on its way${leg ? `: ${(DELIVERY_LEGS[leg.leg] || leg.leg).toLowerCase()}` : ''}. Delivery is expected ${fmtD(s.tasks.deliver_at_site.expected)}.`
      )
      break
    }
    case 'delivered_at_site':
      L.push(`Installation is under way and expected to complete ${fmtD(s.tasks.installation.expected)}.`)
      break
    case 'installed': {
      const n = s.snags.filter((x) => x.status === 'open').length
      const q = s.tasks.installation_quality_check
      L.push(n ? `Installation is complete and ${n} snags are being fixed.` : 'Installation is complete.')
      L.push(
        `Quality check ${q.actual ? `done ${fmtD(q.actual)}` : `is expected ${fmtD(q.expected)}`}; handover is expected ${fmtD(h.expected)}.`
      )
      break
    }
    case 'handed_over':
      L.push(`Handed over on ${fmtD(h.actual)}.`)
      break
    case 'on_hold':
      L.push('Your order is on hold.')
      break
    case 'cancelled':
      L.push('Your order is cancelled.')
      break
    default:
      break
  }
  const inbound = Object.values(s.vendorItems).filter((v) => v.dispatchedAt && !v.deliveredAt)
  if (inbound.length)
    L.push(
      `${inbound
        .map((v) => {
          const it = s.scope.find((x) => x.id === v.itemId)
          return it ? it.label.replace(/,.*$/, '') : v.itemId
        })
        .join(
          ' and '
        )} ${inbound.length === 1 ? 'is' : 'are'} on the way from the vendor${inbound[0].eta ? `, expected ${fmtD(inbound[0].eta)}` : ''}.`
    )
  if (s.status === 'handed_over' && s.after.warranty) L.push(`Your warranty runs ${s.after.warranty.years} years from handover.`)
  if (s.customerActions.length && !['handed_over', 'cancelled'].includes(s.status))
    L.push(
      `From your side: ${s.customerActions
        .slice(0, 2)
        .map((a) => a.what.charAt(0).toLowerCase() + a.what.slice(1))
        .join('; ')}.`
    )
  s.customerLine = L.join(' ')

  // Voice: coverage of the sessions the customer was in, and what was extracted.
  const sessions = s.meetings.filter((m) => m.done).length + s.contacts.filter((c) => ['call', 'video', 'visit'].includes(c.channel)).length
  s.voice = {
    sessions,
    captured: s.transcripts.length,
    coveragePct: sessions ? Math.min(100, Math.round((s.transcripts.length / sessions) * 100)) : 0,
    preOb: s.transcripts.filter((t) => t.phase === 'pre_ob').length,
    byPhase: Object.fromEntries(PHASES.map((p) => [p.id, s.transcripts.filter((t) => t.phase === p.id).length])),
    firstAt: s.transcripts.length ? s.transcripts[0].at : null,
  }
  s.voice.unrecorded = s.contacts.filter((c) => !c.recorded).length
  // Expectation changes: open until something on the ledger reflects them.
  for (const x of s.expectations) {
    let hit = null
    if (x.impact === 'quote' || x.impact === 'scope')
      hit = s.artefacts.quotes.find((q) => q.at > x.at)
        ? { at: s.artefacts.quotes.find((q) => q.at > x.at).at, by: `quote v${s.artefacts.quotes.find((q) => q.at > x.at).version}` }
        : null
    if (!hit && (x.impact === 'scope' || x.impact === 'design')) {
      const dd = s.decisions.find((d) => d.at > x.at && d.topic.toLowerCase() === String(x.topic).toLowerCase())
      if (dd) hit = { at: dd.at, by: `decision: ${dd.chosen}` }
    }
    if (!hit && x.impact === 'design') {
      const dr = s.artefacts.drawings.find((d) => d.at > x.at)
      if (dr) hit = { at: dr.at, by: `${dr.set} v${dr.version}` }
    }
    if (!hit && x.impact === 'timeline') {
      const ev = s.events.find(
        (e) =>
          e.at > x.at &&
          (e.type === 'plan.expected_set' ||
            e.type === 'task.delayed' ||
            e.type === 'promise.revised' ||
            e.type === 'promise.made' ||
            e.type === 'order.date_driver_set')
      )
      if (ev) hit = { at: ev.at, by: ev.type }
    }
    if (hit) {
      x.reflectedAt = hit.at
      x.reflectedBy = hit.by
    }
    x.status = hit ? 'reflected' : 'open'
    x.openDays = hit ? diffDays(hit.at, x.at) : diffDays(today, x.at)
  }
  // Commitments heard: a spoken date against the plan.
  for (const c of s.commitments) {
    const t = c.taskId ? s.tasks[c.taskId] : null
    if (!c.by) c.status = 'noted'
    else if (t && t.actual) c.status = t.actual <= c.by ? 'kept' : 'missed'
    else if (t && t.expected) c.status = t.expected > c.by ? 'at_risk' : 'on_track'
    else c.status = c.by < today ? 'missed' : 'on_track'
    c.gapDays = t && c.by ? diffDays(t.actual || t.expected, c.by) : null
  }

  // The design model: what SpaceCraft holds, and the chain from it to money and materials. Each placed module is read
  // against the one catalogue (data/catalogue.js): its SKU, the finish on it, what it is made of.
  const cur = s.artefacts.designs[s.artefacts.designs.length - 1] || null
  const placed = cur ? cur.rooms.flatMap((r) => (r.modules || []).map((m) => ({ room: r.room, ...m }))) : []
  const made = placed.map((pm) => compositionOf(pm))
  // how many placed modules use each finish, board, hardware, accessory, appliance or service
  const layerCount = (layer) => {
    const m = {}
    for (const c of made) for (const label of c[layer]) m[label] = (m[label] || 0) + 1
    return m
  }
  s.design = cur
    ? {
        version: cur.version,
        catalogueVersion: cur.catalogueVersion,
        at: cur.at,
        versions: s.artefacts.designs.length,
        catalogueRelease: cur.catalogueRelease || null,
        catalogueNow: CATALOGUE_RELEASE,
        rooms: cur.rooms.map((r) => ({
          room: r.room,
          modules: (r.modules || []).map((m) => {
            const it = itemOf(m),
              fin = finishOf(m)
            return {
              ...m,
              label: m.label || (it && it.name) || m.module,
              finishLabel: fin ? fin.label : null,
              finishFrom: fin ? fin.from : null,
              catalogueState: it ? it.state : 'not in the catalogue',
            }
          }),
        })),
        modulesPlaced: placed.length,
        composition: {
          finish: layerCount('finish'),
          material: layerCount('material'),
          hardware: layerCount('hardware'),
          accessory: layerCount('accessory'),
          appliance: layerCount('appliance'),
          service: layerCount('service'),
        },
        chain: s.artefacts.designs.map((dv) => ({
          designVersion: dv.version,
          at: dv.at,
          quotes: s.artefacts.quotes.filter((q) => q.designVersion === dv.version).map((q) => q.version),
          boms: s.artefacts.boms.filter((b) => b.designVersion === dv.version).map((b) => b.version),
          drawings: s.artefacts.drawings
            .filter(
              (d) =>
                d.at >= dv.at && (!s.artefacts.designs.find((n) => n.at > dv.at) || d.at < s.artefacts.designs.find((n) => n.at > dv.at).at)
            )
            .map((d) => `${d.set} v${d.version}`),
        })),
      }
    : { version: null, versions: 0, rooms: [], modulesPlaced: 0, composition: {}, chain: [] }
  // Persona against the catalogue: does the design use what the customer said to avoid?
  s.designFit = []
  if (cur && s.persona) {
    const avoid = (s.persona.avoid || []).map((a) => a.toLowerCase())
    const avoidsGloss = avoid.some((a) => /gloss/.test(a)),
      avoidsIsland = avoid.some((a) => /island/.test(a))
    for (const pm of placed) {
      const fin = finishOf(pm),
        it = itemOf(pm)
      if (avoidsGloss && fin && fin.gloss)
        s.designFit.push({
          room: pm.room,
          module: pm.label || (it && it.name) || pm.module,
          issue: `${fin.label} on a customer who said to avoid gloss${fin.from === 'catalogue default' ? ' (the catalogue default; the design does not say)' : ''}`,
        })
      if (avoidsIsland && /island/i.test(pm.label || pm.module))
        s.designFit.push({ room: pm.room, module: pm.label || pm.module, issue: 'island placed; customer said no island' })
    }
  }

  s.today = today
  // Quality flags: first time right (no rework, no failed service, at most three snags), first time complete (one install visit, nothing short, one quality check),
  // on time when the customer added no delay. Null until the home is far enough to judge.
  {
    const installed = !!s.tasks.installation.actual,
      handed = !!s.tasks.handover.actual
    const customerSide = s.delayLedger.rows.some((r) => r.attribution === 'customer')
    // Photos on the home, from the ledger: ids and what they show. The bytes live in the device store or the object store.
    s.gallery = []
    for (const v of s.visits)
      for (const id of v.photoIds || [])
        s.gallery.push({ id, at: v.at, kind: v.purpose, label: VISIT_PURPOSES[v.purpose] || v.purpose, eid: v.eid })
    for (const ph of s.photos)
      for (const id of ph.photoIds || [])
        s.gallery.push({ id, at: ph.at, kind: ph.kind, label: PHOTO_KINDS[ph.kind] || ph.kind, eid: ph.eid })
    if (s.handoverDone)
      for (const id of s.handoverDone.photoIds || [])
        s.gallery.push({ id, at: s.handoverDone.at, kind: 'handover', label: 'Handover', eid: s.handoverDone.eid })
    s.gallery.sort((x, y) => y.at - x.at)
    s.photoCount =
      s.visits.reduce((a, v) => a + (v.photos || 0), 0) +
      s.photos.reduce((a, p) => a + (p.count || 0), 0) +
      (s.handoverDone ? s.handoverDone.photos || 0 : 0)
    s.quality = {
      customerSide,
      ftr: installed ? s.rework.length === 0 && !s.services.some((sv) => sv.failedAt) && s.snags.length <= 3 : null,
      ftc: installed ? s.rework.length === 0 && s.shortfalls.length === 0 && s.meetings.filter((m) => m.kind === 'iqc').length <= 1 : null,
      otd: handed ? s.tasks.handover.actual <= s.tasks.handover.planned : null,
      otdClean: handed && !customerSide ? s.tasks.handover.actual <= s.tasks.handover.planned : null,
    }
  }
  // Roots: the few things actually holding this home. Every shifted task resolves to one; consequences fold under it.
  const rootOf = (x) => {
    let cur = x,
      guard = 0
    while (cur && cur.shiftFrom && cur.shiftFrom.kind === 'task' && guard++ < 60) cur = s.tasks[cur.shiftFrom.id]
    return cur && cur.shiftFrom ? cur.shiftFrom : null
  }
  {
    const groups = {}
    for (const x of s.taskList) {
      if (x.actual || !x.planned || !(x.delayDays > 0)) continue
      const r = rootOf(x)
      if (!r) continue
      const key = `${r.kind}:${r.id}`
      if (!groups[key]) groups[key] = { ...r, tasks: [] }
      groups[key].tasks.push(x)
    }
    for (const x of s.taskList) {
      if (x.actual || !x.planned || x.delayDays > 0) continue
      const c = x.constraint
      if (c && !c.known && c.kind !== 'task' && diffDays(x.expected, today) <= 7) {
        const key = `${c.kind}:${c.id}`
        if (!groups[key]) groups[key] = { ...c, tasks: [], soon: true }
        groups[key].tasks.push(x)
      }
    }
    s.roots = Object.values(groups)
      .map((g) => {
        const hov = g.tasks.find((x) => x.id === 'handover')
        const first = g.tasks[0]
        const self = g.kind === 'self' ? s.tasks[g.id] : null
        return {
          ...g,
          taskIds: g.tasks.map((x) => x.id),
          firstTask: first.id,
          firstLabel: first.label,
          firstExpected: first.expected,
          movesHandover: !!hov,
          handoverDays: hov ? hov.delayDays : 0,
          handoverExpected: hov ? hov.expected : null,
          owner: g.owner || (self ? self.owner : null),
          planned: self ? self.planned : null,
          date: g.date || null,
          known: g.known !== false,
        }
      })
      .sort((a, b) => b.handoverDays - a.handoverDays)
  }
  // Waiting cost: finished material sitting at the factory. Tracked, never attributed to the factory.
  {
    const p = s.tasks.produced,
      d = s.tasks.dispatch
    s.waiting = {
      materialIdleDays: p.actual ? diffDays(d.actual || today, p.actual) : 0,
      since: p.actual || null,
      still: !!(p.actual && !d.actual),
    }
  }
  // Attention: everything open that a person should see, ranked later by the queue.
  s.attention = []
  const rootText = (r) => {
    const hold = `Holding ${r.firstLabel}${r.movesHandover ? `; handover now ${fmtD(r.handoverExpected)}, ${r.handoverDays} day${r.handoverDays === 1 ? '' : 's'} later than planned` : ''}.`
    const when = r.known && r.date ? fmtD(r.kind === 'service' ? addDays(r.date, -1) : r.date) : null
    if (r.kind === 'payment')
      return `${r.label} unpaid; ${when ? `the customer committed to pay by ${when}` : 'no date from the customer yet'}. ${hold}`
    if (r.kind === 'customer_task') return `${r.label} (customer) ${when ? `expected ${when}` : 'has no date yet'}. ${hold}`
    if (r.kind === 'readiness')
      return `${r.label.replace(/^site readiness: /, 'Site readiness missing: ')}${when ? `, expected ${when}` : ''}. ${hold}`
    if (r.kind === 'service')
      return `${r.label}${r.redo ? ' failed inspection and is being redone' : ' not done'}${when ? `, ${r.redo ? 'redo ' : ''}scheduled ${when}` : ', no date from the vendor'}. ${hold}`
    if (r.kind === 'vendor')
      return `${r.label} was due and has not arrived${when ? `; new date ${when}` : '; no new date from the vendor'}. ${hold}`
    if (r.kind === 'drawing') return `Final drawings not approved. ${hold}`
    if (r.kind === 'snags' || r.kind === 'rework')
      return `${r.label.replace(/^./, (ch) => ch.toUpperCase())}${when ? `, due ${when}` : ''}. ${hold}`
    if (r.soon)
      return `${r.label}${r.kind === 'payment' ? ' unpaid' : r.kind === 'customer_task' ? ' (customer) has no date' : ''}; ${r.firstLabel} on ${fmtD(r.firstExpected)} needs it. No date yet.`
    const rec = s.reasonsRecorded[r.id]
    return `${r.label} is late in its own right: planned ${fmtD(r.planned)}, ${rec ? `${rec.familyLabel.toLowerCase()}: ${rec.label.toLowerCase()}${rec.note ? ` (${rec.note})` : ''}` : 'not done, nothing else is holding it'}. ${hold}`
  }
  for (const r of s.roots) {
    r.reason = r.kind === 'self' ? s.reasonsRecorded[r.id] || null : null
    s.attention.push({ kind: 'root', tier: r.movesHandover ? 'P1' : 'P2', text: rootText(r), taskId: r.firstTask, root: r })
  }
  for (const v of s.violations)
    s.attention.push({
      kind: 'sequence',
      tier: 'P1',
      text: `Rule broken: ${v.label}. ${v.detail}.`,
      taskId: v.after.kind === 'task' ? v.after.id : 'installation',
    })
  if (s.coordination && s.coordination.gapDays > COORDINATION_TARGET_DAYS && !s.tasks.handover.actual)
    s.attention.push({
      kind: 'coordination',
      tier: 'P2',
      text: `Ceiling done ${fmtD(s.coordination.ceilingDone)}, modular material ${deliv.actual ? 'arrived' : 'expected'} ${fmtD(s.coordination.delivery)}: ${s.coordination.gapDays} days idle against a target of ${COORDINATION_TARGET_DAYS}`,
      taskId: 'deliver_at_site',
    })
  for (const c of s.unrevisedScope)
    s.attention.push({
      kind: 'scope_unrevised',
      tier: 'P1',
      text: `${c.label} ${c.change} on ${fmtD(c.at)} after design finalisation; no design revision since. Heights and adjoining modules may be wrong.`,
      taskId: 'design_sign_off',
    })
  for (const sf of s.shortfalls.filter((x) => !x.resolvedAt))
    s.attention.push({
      kind: 'shortfall',
      tier: 'P1',
      text: `Delivery short: ${sf.items.join(', ')}${sf.note ? ` · ${sf.note}` : ''}`,
      taskId: 'deliver_at_site',
    })
  for (const f of s.designFit)
    s.attention.push({
      kind: 'fit',
      tier: 'P2',
      text: `Design v${cur.version} ${f.room}: ${f.module}, ${f.issue}`,
      taskId: 'design_3d_quote_finalisation',
    })
  for (const x of s.expectations.filter((z) => z.status === 'open' && z.openDays >= 2))
    s.attention.push({
      kind: 'expectation',
      tier: 'P2',
      text: `Customer changed expectation on ${fmtD(x.at)} (${x.topic}: ${x.now}); no ${EXPECTATION_IMPACTS[x.impact] || 'change'} since, ${x.openDays} days`,
      taskId: null,
    })
  for (const c of s.commitments.filter((z) => z.status === 'at_risk' || z.status === 'missed'))
    s.attention.push({
      kind: 'commitment',
      tier: 'P1',
      text: `${c.byRole === 'customer' ? 'Customer' : (c.byRole || 'we').replace(/_/g, ' ')} said ${fmtD(c.by)} for ${c.taskId && TASK_BY_ID[c.taskId] ? TASK_BY_ID[c.taskId].label : c.what} on ${fmtD(c.at)}; ${c.status === 'missed' ? `done ${fmtD(s.tasks[c.taskId].actual)}` : `now expected ${fmtD(s.tasks[c.taskId].expected)}`}, ${Math.abs(c.gapDays)} days later. Customer not told.`,
      taskId: c.taskId,
    })
  if (s.promise.stale)
    s.attention.push({
      kind: 'promise',
      tier: 'P1',
      text: `Customer was told handover ${fmtD(told.date)}; now expected ${fmtD(s.handover.expected)}, ${s.promise.drift} days later, not yet told`,
      taskId: 'handover',
    })
  if (s.dateDriver && s.dateDriver.by && !h.actual && s.dateDriver.slack != null) {
    if (s.dateDriver.slack < 0)
      s.attention.push({
        kind: 'driver',
        tier: 'P1',
        text: `Expected handover ${fmtD(s.handover.expected)} misses ${s.dateDriver.label.toLowerCase()} on ${fmtD(s.dateDriver.by)} by ${-s.dateDriver.slack} days`,
        taskId: 'handover',
      })
    else if (s.dateDriver.slack <= 7)
      s.attention.push({
        kind: 'driver',
        tier: 'P2',
        text: `${s.dateDriver.label} on ${fmtD(s.dateDriver.by)} is only ${s.dateDriver.slack} days after expected handover`,
        taskId: 'handover',
      })
  }
  if (s.pulse.latest === 'frustrated')
    s.attention.push({
      kind: 'pulse',
      tier: 'P1',
      text: `Customer frustrated at last contact ${fmtD(s.pulse.latestAt)} (${lastM.from})`,
      taskId: null,
    })
  else if (s.pulse.latest === 'anxious')
    s.attention.push({
      kind: 'pulse',
      tier: 'P2',
      text: `Customer anxious at last contact ${fmtD(s.pulse.latestAt)} (${lastM.from})`,
      taskId: null,
    })
  for (const x of s.escalations.filter((z) => !z.resolvedAt))
    s.attention.push({
      kind: 'escalation',
      tier: 'P1',
      text: `Escalation ${x.id} (${x.level}) open ${diffDays(today, x.raisedAt)} day${diffDays(today, x.raisedAt) === 1 ? '' : 's'}: ${x.about}`,
      taskId: null,
    })
  for (const x of s.rework.filter((z) => !z.doneAt && z.dueBy && diffDays(z.dueBy, today) <= 3))
    s.attention.push({
      kind: 'rework',
      tier: 'P2',
      text: `Rework ${x.id} (${x.cause}) due ${fmtD(x.dueBy)}: ${x.what}`,
      taskId: 'installation_quality_check',
    })
  for (const c of s.changes.filter((z) => z.status === 'requested'))
    s.attention.push({
      kind: 'change',
      tier: 'P2',
      text: `Change ${c.id} requested ${fmtD(c.requestedAt)} awaiting decision: ${c.what}`,
      taskId: c.affectsTask,
    })
  const lastDrawing = [...s.artefacts.drawings].filter((d) => d.set === '2d').slice(-1)[0]
  if (lastDrawing && lastDrawing.status === 'rejected')
    s.attention.push({
      kind: 'qc',
      tier: 'P1',
      text: `Final 2D v${lastDrawing.version} rejected: ${lastDrawing.reason}`,
      taskId: 'final_design_qc_uploaded',
    })
  const openSnags = s.snags.filter((x) => x.status === 'open')
  if (openSnags.length)
    s.attention.push({
      kind: 'snags',
      tier: 'P2',
      text: `${openSnags.length} snags open, ${openSnags.filter((x) => x.approval === 'not_sent').length} not sent for approval`,
      taskId: 'installation_quality_check',
    })
  for (const n of s.notifications) if (!n.clearedAt) s.attention.push({ kind: 'notification', tier: 'P2', text: n.text, code: n.code })
  for (const c of s.customisations)
    if (!c.decided && diffDays(today, c.at) >= 3)
      s.attention.push({
        kind: 'customisation',
        tier: 'P2',
        text: `Customisation request open ${diffDays(today, c.at)} days: ${c.what}`,
        taskId: 'alignment',
      })

  s.handover.health = h.actual ? 'done' : healthFor(s.handover.daysToBreach, s.attention)

  // Actions from obligations.
  s.actions = []
  // Obligations begin at booking; before that there is no plan to hold anyone to.
  if (s.bookedAt)
    for (const o of OBLIGATIONS) {
      const a = o.evaluate(s, today)
      if (a) s.actions.push({ obligationId: o.id, role: o.role, tier: o.tier, orderId: s.id, ...a })
    }
  for (const a of s.actions) {
    const z = s.snoozes[a.obligationId]
    if (z && z.until >= today) a.snoozed = z
  }
  s.actions.sort((a, b) => (a.tier > b.tier ? 1 : a.tier < b.tier ? -1 : a.due - b.due))
  // The SOP trail: every ask the system raised on this home, whether it was met within its SLA, and by whom.
  for (const x of s.trail) {
    x.sla = NUDGE_SLA_HOURS[x.obligationId] || NUDGE_SLA_HOURS.default
    x.withinSla = x.closedAt ? x.hours <= x.sla : null
    x.open = !x.closedAt
  }
  {
    const closed = s.trail.filter((x) => x.closedAt)
    const hrs = closed.map((x) => x.hours).sort((a, b) => a - b)
    s.sop = {
      asks: s.trail.length,
      closed: closed.length,
      withinSla: closed.filter((x) => x.withinSla).length,
      escalated: s.trail.filter((x) => x.escalatedAt).length,
      open: s.trail.filter((x) => !x.closedAt).length,
      medianHours: hrs.length ? hrs[Math.floor(hrs.length / 2)] : null,
      compliancePct: closed.length ? Math.round((closed.filter((x) => x.withinSla).length / closed.length) * 100) : null,
    }
  }

  // Chapter for the profile: which chapter is "now".
  s.chapter =
    s.status === 'lead'
      ? 'pre_ob'
      : s.status === 'order_booked'
        ? 'design'
        : ['handed_over'].includes(s.status)
          ? 'after'
          : ['design_in_progress', 'design_signed_off'].includes(s.status)
            ? 'design'
            : 'build'
  if (s.status === 'order_booked' && !s.tasks.site_measurement.actual) s.chapter = 'design'
  s.today = today
  return s
}

// Milestones in the customer's words, for the customer line and their to‑do.
const PAY_WORDS = {
  booking: 'the booking amount',
  a1: 'the balance to 10% before measurement',
  a2: 'the balance to 20% at design finalisation',
  pre_production: 'the pre‑production payment',
  balance: 'the balance before dispatch',
}
function lastDrawingState(s) {
  const d = s.artefacts.drawings.filter((x) => x.set === '2d').slice(-1)[0]
  return d && d.status === 'rejected'
}

// Whole book: derive every order, build the summaries the lists use.
export function deriveBook(ledger, todayDate) {
  const orders = ledger.orderIds().map((id) => deriveOrder(ledger.forOrder(id), todayDate))
  const byId = Object.fromEntries(orders.map((o) => [o.id, o]))
  return { orders, byId, actions: orders.flatMap((o) => o.actions.filter((a) => !a.snoozed)) }
}
