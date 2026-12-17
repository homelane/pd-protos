// The rules engine. After every append it looks at what arrived and responds the way the business
// rules say, writing back through the same doors everyone else uses:
//   design ready to produce        → propose the factory (Control Tower decides)
//   factory decided                → the core records the assignment; propose the production slot
//   slot decided                   → the core records the expected production start
//   a site service ordered         → propose the vendor (HDS decides)
//   vendor decided                 → the service is assigned to that vendor
//   production starts              → the installation work order to the city's least loaded crew firm
//   the PM's check passes          → the firm is paid what its work order says (16 Oct 2026)
// Proposals carry the rule and its reasons. The engine never decides; a person does.
import { DB, appendRaw, modelNow } from './book.js'
import { writeCoreRow } from './core.js'
import { proposeFactory, proposeSlot, proposeVendor, PROPOSAL_TEAMS, FACTORY_BY_ID, FACTORY_BY_LABEL } from '../../src/model/planning.js'
import { ROLE_BY_ID } from '../../src/model/vocab.js'
import { guidanceFor } from '../../src/model/learn.js'
import { CURRENT } from './context.js'
import { splitSchedule } from '../../src/model/rules.js'
import { isTestHome } from '../../src/data/testset.js'
import { proposeInstaller, workOrdersFor } from '../../src/model/workorders.js'

// The design team a test home gets at booking, as the test set's other homes have it: the designer who met them, and
// the community manager and design QC the test set shares.
const TEST_DESIGN_TEAM = [
  { role: 'community_manager', name: 'P. Naidu' },
  { role: 'design_qc', name: 'R. Prabhu' },
]

// A response comes after what triggered it, and never after now: imported history gets a realistic gap,
// a live fact gets its response at once, so a decision made a minute later sorts after the proposal.
const later = (at, hours) => {
  const t = new Date(at).getTime()
  return new Date(Math.max(t, Math.min(t + hours * 3600e3, modelNow().getTime()))).toISOString()
}
const day = (at) => {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export async function react(db, orderId, e) {
  const s = DB.book.byId[orderId]
  if (!s || !e) return
  const tag = orderId.slice(-4)
  const has = (id) => DB.book.byId[orderId].proposals.some((p) => p.id === id)
  const raise = (p, hours) =>
    appendRaw(db, {
      orderId,
      source: 'rules',
      event: {
        id: `${orderId}-rule-${p.id}`,
        type: 'proposal.raised',
        at: later(e.at, hours),
        actor: { kind: 'system', ref: 'rules' },
        data: { ...p, team: PROPOSAL_TEAMS[p.kind] },
      },
    })

  // a home books → the lessons of the adopted context file that apply to it, on its trail
  if (e.type === 'order.booked' && CURRENT.ctx && !DB.ledger.forOrder(orderId).some((x) => x.type === 'context.applied')) {
    const g = guidanceFor(s, CURRENT.ctx)
    if (g && g.items.length)
      await appendRaw(db, {
        orderId,
        source: 'rules',
        event: {
          id: `${orderId}-context-v${CURRENT.ctx.version}`,
          type: 'context.applied',
          at: later(e.at, 0),
          actor: { kind: 'system', ref: 'rules' },
          data: { version: CURRENT.ctx.version, items: g.items },
        },
      })
  }
  // a test home booked → its design team, so the customer sees who looks after them
  if (e.type === 'order.booked' && isTestHome(orderId)) {
    const met = s.meetings
      .map((m) => m.with)
      .filter(Boolean)
      .pop()
    const team = [...(met ? [{ role: 'designer_1', name: met }] : []), ...TEST_DESIGN_TEAM].filter((t) => !s.stakeholders[t.role])
    for (const t of team)
      await appendRaw(db, {
        orderId,
        source: 'rules',
        event: {
          id: `${orderId}-rule-team-${t.role}`,
          type: 'stakeholder.assigned',
          at: later(e.at, 0),
          actor: { kind: 'system', ref: 'rules' },
          data: { group: 'design', role: t.role, name: t.name, replaces: null },
        },
      })
  }
  // a locked quote used on a home not yet booked → its payment schedule and the booking link (PD, 12 Oct 2026)
  if (e.type === 'quote.used' && !s.bookedAt) {
    const v = e.data.version
    const q = s.artefacts.quotes.find((x) => x.version === v)
    const sys = { kind: 'system', ref: 'rules' }
    await appendRaw(db, {
      orderId,
      source: 'rules',
      event: {
        id: `${orderId}-rule-schedule-q${v}`,
        type: 'milestones.set',
        at: later(e.at, 0),
        actor: sys,
        data: { schedule: splitSchedule(q ? q.modularShare : null), quoteVersion: v },
      },
    })
    await appendRaw(db, {
      orderId,
      source: 'rules',
      event: {
        id: `${orderId}-rule-booklink-q${v}`,
        type: 'payment.link_sent',
        at: later(e.at, 0),
        actor: sys,
        data: { milestoneId: 'booking', quoteVersion: v },
      },
    })
  }
  // the booking amount paid on a home not yet booked → the order is booked at the quote in use
  if (e.type === 'payment.received' && e.data.milestoneId === 'booking' && !s.bookedAt) {
    const q = s.artefacts.quotes.find((x) => x.version === s.quoteUsed) || s.artefacts.quotes[s.artefacts.quotes.length - 1]
    if (q)
      await appendRaw(db, {
        orderId,
        source: 'rules',
        event: {
          id: `${orderId}-rule-booked`,
          type: 'order.booked',
          at: later(e.at, 0),
          actor: { kind: 'system', ref: 'rules' },
          data: { value: q.value, quoteVersion: q.version },
        },
      })
  }
  // design ready to produce → the factory
  if (e.type === 'task.done' && e.data.taskId === 'ready_to_produce' && !s.factory && !has(`PR-${tag}-F`)) {
    await raise({ id: `PR-${tag}-F`, ...proposeFactory(s, DB.book.orders) }, 1)
  }
  // a site service ordered → its vendor
  if (e.type === 'service.ordered') {
    const n = s.services.findIndex((x) => x.id === e.data.id) + 1
    const sv = s.services[n - 1]
    if (sv && !has(`PR-${tag}-V${n}`)) {
      const p = proposeVendor(s, sv, DB.book.orders)
      if (p) await raise({ id: `PR-${tag}-V${n}`, ...p }, 3)
    }
  }
  // production starts → the installation crew's work order, so the firm can plan its crew before the furniture lands
  if (e.type === 'task.done' && e.data.taskId === 'production_start' && s.bookedAt && !(s.workOrders || {}).INS) {
    const wo = proposeInstaller(s, DB.book.orders)
    await appendRaw(db, {
      orderId,
      source: 'rules',
      event: { id: `${orderId}-rule-wo-INS`, type: 'work_order.raised', at: later(e.at, 2), actor: { kind: 'system', ref: 'rules' }, data: wo },
    })
  }
  // the PM's check passed (a site service's visit or inspection, or the crew's sign-off) → the firm is paid
  const passed =
    (e.type === 'work_order.checked' && e.data.passed !== false && e.data.id) ||
    (e.type === 'site.visit' && e.data.purpose === 'service_check' && e.data.passed === true && e.data.serviceId) ||
    (e.type === 'service.done' && e.data.inspected !== false && e.data.id)
  if (passed) {
    const w = workOrdersFor(DB.book.byId[orderId]).find((x) => x.id === passed && x.stage === 'passed')
    if (w)
      await appendRaw(db, {
        orderId,
        source: 'orderwise',
        event: {
          id: `${orderId}-rule-wo-${w.id}-paid`,
          type: 'work_order.paid',
          at: later(e.at, 0),
          actor: { kind: 'system', ref: 'orderwise' },
          data: { id: w.id, vendor: w.vendor, amount: w.amount, ref: `PAY-${w.po}`, on: 'the PM’s check passed' },
        },
      })
  }
  // a decision → the assignment follows it
  if (e.type === 'proposal.confirmed' || e.type === 'proposal.changed') {
    const p = s.proposals.find((x) => x.id === e.data.id)
    if (!p) return
    const by = `${(ROLE_BY_ID[e.actor.ref] || { label: e.actor.ref }).label}${e.actor.name ? `, ${e.actor.name}` : ''}`
    const when = new Date(e.at).toISOString()
    if (p.kind === 'factory') {
      const f = FACTORY_BY_ID[p.final] || FACTORY_BY_LABEL[p.final] || FACTORY_BY_LABEL[p.finalLabel]
      if (!f) return
      await writeCoreRow(
        db,
        orderId,
        'factory',
        { primary: f.label, engagement: f.engagement, city: s.site.city, at: when },
        `assigned on ${by}'s decision`
      )
      if (!s.tasks.factory_assigned.actual)
        await writeCoreRow(db, orderId, 'plan', { task: 'factory_assigned', actual: day(when), at: when }, `assigned on ${by}'s decision`)
      const s2 = DB.book.byId[orderId]
      if (!s2.tasks.production_start.actual && !has(`PR-${tag}-S`))
        await raise({ id: `PR-${tag}-S`, ...proposeSlot(s2, DB.book.orders, new Date(e.at)) }, 2)
    }
    if (p.kind === 'slot' && !s.tasks.production_start.actual) {
      await writeCoreRow(
        db,
        orderId,
        'plan',
        {
          task: 'production_start',
          expected: String(p.final).slice(0, 10),
          reason: p.status === 'changed' ? p.changeReason : null,
          at: when,
        },
        `slot set on ${by}'s decision`
      )
    }
    if (p.kind === 'vendor' && p.serviceId) {
      await appendRaw(db, {
        orderId,
        source: 'rules',
        event: {
          id: `${orderId}-rule-${p.id}-assign`,
          type: 'service.assigned',
          at: when,
          actor: { kind: 'system', ref: 'rules' },
          data: { id: p.serviceId, vendor: p.final },
        },
      })
    }
  }
}
