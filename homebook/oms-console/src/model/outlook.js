// What lies ahead for a home whose plan of record is not published yet, and what the customer's move-in date asks
// of every step. Timeline owns planning, so this runs Timeline's own planner (bundled into the customer app at
// build time: scripts/timeline-planner.mjs) the way Timeline plans a Roster home: on the booked quote (else the
// newest; before any quote, a typical home of the website estimate's size), as of Roster's day, with the dates
// already done. Forward, it gives the earliest each step can happen; back from the move-in date, the latest each
// step can happen and the move-in still hold. Every date here is an estimate until Timeline publishes the plan
// (plan.set); the customer app says so. Without the planner (Roster's own pages, the bundle check) it returns null.
import { isoDate, diffDays } from '../lib/dates.js'

const OL_CACHE = new Map()
// a day as the ledger keeps one: 9 in the morning, local
const olDay = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T09:00:00`) : null)
const olPlus = (iso, n) => {
  const d = olDay(iso)
  d.setDate(d.getDate() + n)
  return isoDate(d)
}
// Roster tasks that run beside the main line rather than on it (as Timeline's map has them)
const OL_PARALLEL = new Set(['kom_task', 't2_updated_date', 'hds_phase1_start', 'hds_phase1_end', 'procured'])

// The date the customer is working to: the one Roster holds and why (set by the team, or by the customer in the
// app), else a move-in date they gave us in a conversation. Null when they have not given one.
export function moveInOf(s) {
  if (s.dateDriver && s.dateDriver.by && s.dateDriver.kind !== 'none')
    return { date: isoDate(s.dateDriver.by), kind: s.dateDriver.kind, label: s.dateDriver.label || 'Move in', source: 'driver' }
  const m = s.persona && s.persona.moveIn
  if (m && /^\d{4}-\d{2}-\d{2}/.test(String(m))) return { date: String(m).slice(0, 10), kind: 'move_in', label: 'Move in', source: 'brief' }
  return null
}

// A typical home of the estimate's size, for a plan before the first quote: one factory-made unit for each room the
// customer asked about, at the middle of their estimate. Ordinary factory work, which Timeline reads as Type A
// unless the woodwork passes its threshold.
const OL_ROOMS = {
  kitchen: ['Kitchen', 'Kitchen units'],
  wardrobes: ['Bedroom', 'Wardrobes'],
  living: ['Living', 'TV unit'],
  study: ['Study', 'Study unit'],
  vanities: ['Bathroom', 'Vanity'],
  pooja: ['Pooja', 'Pooja unit'],
  crockery: ['Dining', 'Crockery unit'],
}
function olTypicalQuote(s) {
  const e = s.lead && s.lead.estimate
  if (!e || !e.range) return null
  const value = Math.round((e.range[0] + e.range[1]) / 2)
  const kinds = (e.rooms && e.rooms.length ? e.rooms : ['kitchen', 'wardrobes']).filter((k) => OL_ROOMS[k])
  const each = Math.round(value / Math.max(1, kinds.length))
  const rooms = kinds.map((k, i) => ({
    name: OL_ROOMS[k][0],
    type: k,
    total: each,
    sections: [{ kind: 'fitted', groups: [{ name: OL_ROOMS[k][1], total: each, items: [{ id: `typical-${i}`, name: OL_ROOMS[k][1], price: each, qty: 1, unit: 'set', tags: [] }] }] }],
  }))
  return {
    schema: 'quote.v1',
    source: 'typical',
    customerId: s.id,
    quoteUuid: `typical-${s.id}`,
    property: { config: e.config || s.site.config, city: s.site.city },
    summary: { rooms: rooms.map((r) => r.name), payable: value, finalQuoteValue: value },
    woodwork: { gross: value, payable: value },
    payments: [],
    rooms,
    checks: { rooms: [], allRoomsReconcile: true, warnings: [] },
  }
}
// the quote to plan on: the booked one, else the newest SpaceCraft sent
function olQuoteOf(s) {
  const qs = (s.events || []).filter((e) => e.type === 'quote.version' && e.data && e.data.quote)
  if (!qs.length) return null
  const e = (s.quoteUsed && qs.filter((x) => x.data.version === s.quoteUsed).pop()) || qs[qs.length - 1]
  return { quote: e.data.quote, version: e.data.version }
}

export function outlookFor(s, planner, { context = null } = {}) {
  if (!planner || !s || !s.tasks || s.tasks.handover.planned || s.tasks.handover.actual) return null
  if (['cancelled', 'on_hold'].includes(s.status)) return null
  const target = moveInOf(s)
  const today = isoDate(s.today)
  const visit = s.meetings.find((m) => m.kind === 'ec_visit' && !m.done && m.scheduledFor && m.scheduledFor > s.today)
  // before booking, the earliest a home can book is at the visit, when one is coming
  const asOf = !s.bookedAt && visit ? isoDate(visit.scheduledFor) : today
  const key = `${s.id}|${(s.events || []).length}|${today}|${asOf}|${target ? target.date : ''}|${context ? context.version : ''}`
  if (OL_CACHE.has(key)) return OL_CACHE.get(key)
  const real = olQuoteOf(s)
  const quote = real ? real.quote : olTypicalQuote(s)
  if (!quote) return null
  const { makePlan, TL_TO_ROSTER, withContext, rulebook, assumptions } = planner
  // what Roster has seen done, in Timeline's tasks
  const actuals = {}
  for (const [tl, list] of Object.entries(TL_TO_ROSTER)) {
    const main = list.find(([, off]) => off === 0) || list[list.length - 1]
    const t = s.tasks[main[0]]
    if (t && t.actual) actuals[tl] = isoDate(t.actual)
  }
  let out = null
  try {
    const A = context && withContext ? withContext(assumptions, context).assumptions : assumptions
    const plan = makePlan({ quote, rulebook, assumptions: A, moveIn: target ? target.date : null, today: asOf, actuals, stage: s.status })
    const byTl = Object.fromEntries(plan.tasks.map((t) => [t.id, t]))
    const rows = []
    for (const [tl, list] of Object.entries(TL_TO_ROSTER)) {
      const t = byTl[tl]
      if (!t || !t.earliest) continue
      for (const [id, off] of list)
        rows.push({ id, estimate: olPlus(t.earliest, off), needBy: target && t.latest ? olPlus(t.latest, off) : null })
    }
    // the main line never runs backwards
    let last = null
    for (const r of rows) {
      if (OL_PARALLEL.has(r.id)) continue
      if (last && r.estimate < last) r.estimate = last
      last = r.estimate
    }
    const tasks = Object.fromEntries(rows.map((r) => [r.id, { estimate: olDay(r.estimate), needBy: olDay(r.needBy) }]))
    const ho = tasks.handover || { estimate: null, needBy: null }
    out = {
      basis: real ? 'quote' : 'typical',
      quoteVersion: real ? real.version : null,
      config: quote.property && quote.property.config,
      asOf: olDay(asOf),
      atVisit: asOf !== today,
      target: target ? { ...target, at: olDay(target.date) } : null,
      tier: plan.tier,
      windowDays: plan.window ? plan.window.days : null,
      tasks,
      handover: ho,
      earliestMoveIn: olDay(plan.earliestMoveIn),
      // days the estimate runs past what the move-in needs (0 when it holds), and the room left when it does
      late: target && ho.estimate && ho.needBy ? Math.max(0, diffDays(ho.estimate, ho.needBy)) : 0,
      spare: target && ho.estimate && ho.needBy ? Math.max(0, diffDays(ho.needBy, ho.estimate)) : null,
      bookBy: target && tasks.order_booked ? tasks.order_booked.needBy : null,
    }
  } catch (e) {
    out = null
  }
  OL_CACHE.set(key, out)
  if (OL_CACHE.size > 200) OL_CACHE.delete(OL_CACHE.keys().next().value)
  return out
}
