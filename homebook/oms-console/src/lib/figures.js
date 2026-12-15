import { marginFor } from '../data/bill.js'
import { riskFor, cancelRisk } from '../model/predict.js'
import { RATE_CARD } from '../data/rates.js'
import { FAULT_AREAS, faultAreasFor } from '../model/vocab.js'
import { stageOf } from './stage.js'

// The figures leadership reads, computed once and the same way on every page. A view groups and
// sums these rows; it never re-derives a level, a fault or a stage on its own.
export const isLive = (st) => !!st.bookedAt && !st.tasks.handover.actual && st.status !== 'cancelled'
export const liveStates = (states, city = null) => states.filter((st) => isLive(st) && (!city || st.site.city === city))
export const oursOf = (faults) => faults.some((f) => FAULT_AREAS[f] && FAULT_AREAS[f].ours)

// One row per home: the state, its scores, its fault areas and stage. Money is optional because the bill is the slow part.
export function scoreStates(states, { money = false } = {}) {
  return states.map((st) => {
    const faults = faultAreasFor(st)
    return {
      st,
      faults,
      ours: oursOf(faults),
      stage: stageOf(st),
      r: riskFor(st, RATE_CARD),
      c: cancelRisk(st),
      m: money ? marginFor(st) : null,
    }
  })
}

// The headline figures over a set of scored live rows.
export function bookFigures(rows) {
  const ours = rows.filter((x) => x.ours)
  const cust = rows.filter((x) => x.faults.includes('customer') && !x.ours)
  const clean = rows.filter((x) => !x.faults.length)
  const late = rows.filter((x) => x.st.handover.daysToBreach < 0)
  const orderBook = rows.filter((x) => !x.st.tasks.ready_to_produce.actual)
  const cancelHigh = orderBook.filter((x) => x.c.level === 'high')
  const cancelMargin = orderBook.reduce((a, x) => a + (x.c.marginAtRisk || 0), 0)
  const riskHigh = rows.filter((x) => x.r.level === 'high')
  const riskCost = rows.reduce((a, x) => a + x.r.costAtRisk, 0)
  return { ours, cust, clean, late, orderBook, cancelHigh, cancelMargin, riskHigh, riskCost }
}

// The SOP trail over a set of states: asks, how many were answered in time, how many sit past their hours.
export function sopFigures(states, now = Date.now()) {
  const trail = states.flatMap((st) => st.trail)
  const closed = trail.filter((x) => x.closedAt)
  const open = trail.filter((x) => !x.closedAt)
  const stale = open.filter((x) => (x.raisedAt ? (now - new Date(x.raisedAt).getTime()) / 36e5 : 0) > (x.sla || 24))
  const pct = closed.length ? Math.round((closed.filter((x) => x.withinSla).length / closed.length) * 100) : null
  return { trail, closed, open, stale, escalated: trail.filter((x) => x.escalatedAt), pct }
}

// Group scored rows by a key and count what each page shows per group.
export function groupRows(rows, keyOf) {
  return Object.entries(
    rows.reduce((m, x) => {
      const k = keyOf(x) || '·'
      ;(m[k] = m[k] || []).push(x)
      return m
    }, {})
  ).map(([key, list]) => ({
    key,
    list,
    n: list.length,
    ours: list.filter((x) => x.ours).length,
    late: list.filter((x) => x.st.handover.daysToBreach < 0).length,
    cancel: list.filter((x) => !x.st.tasks.ready_to_produce.actual && x.c.level === 'high').length,
    risk: list.filter((x) => x.r.level === 'high').length,
  }))
}
