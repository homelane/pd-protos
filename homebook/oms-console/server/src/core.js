// The OrderWise core, as Roster sees it: read endpoints shaped from the field inventory, and the
// rule that every correction is a new row. This is a stub: it projects the book into OrderWise's
// shapes and layers the rows written to `core_rows` on top. When the real endpoints arrive, the
// projection is replaced and the adapter below does not move.
//
// The adapter turns core rows into ledger events. Two modes, as agreed: push (OrderWise calls
// /core/push with each row it writes) and a slow poll that reconciles anything a push missed.
import { DB, appendRaw } from './book.js'
import { coreRows, insertCoreRow, getState, setState } from './db.js'
import { TASKS } from '../../src/model/vocab.js'

const iso = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null)
const money = (n) => (n == null ? null : Math.round(n))

// ---- projections: the shapes OrderWise shows, from the field inventory
export function coreOrderRow(s) {
  return {
    customerId: s.id,
    customerName: s.customer.name,
    orderValue: money(s.value),
    scope: s.site.config,
    bookingDate: iso(s.bookedAt),
    status: s.statusLabel,
    obShowroom: s.obShowroom,
    installationShowroom: s.installShowroom || s.obShowroom,
    brand: s.brand,
    timeline: s.timelineType === 'etc' ? 'ETC' : '55 DAYS',
  }
}
export function coreOrder(s, rows) {
  const base = {
    header: { ...coreOrderRow(s), orderTag: 'Main Order', siteAddress: s.site.address || null, city: s.site.city, spacecraft: 'PRO' },
    plan: s.taskList
      .filter((t) => t.planned || t.actual)
      .map((t) => ({
        task: t.id,
        label: t.label,
        phase: t.phase,
        planned: iso(t.planned),
        expected: iso(t.expected),
        actual: iso(t.actual),
      })),
    stakeholders: Object.values(s.stakeholders).map((x) => ({ role: x.role, name: x.name, since: iso(x.since) })),
    payments: {
      milestones: s.milestones.map((m) => ({
        id: m.id,
        label: m.label,
        pct: m.pct,
        amountDue: money(m.amountDue),
        paid: !!m.paid,
        paidAt: iso(m.paidAt),
        linkSentAt: iso(m.linkSentAt),
      })),
      collectedPct: s.money.collectedPct,
      outstanding: money(s.money.outstanding),
    },
    readiness: { complete: s.readiness.complete, fields: s.readiness.fields, missing: s.readiness.missing },
    files: (s.artefacts && s.artefacts.drawings ? s.artefacts.drawings : []).map((d) => ({
      set: d.set,
      version: d.version,
      status: d.status,
      at: iso(d.at),
    })),
    factory: s.factory ? { primary: s.factory.primary, engagement: s.factory.engagement, assignedAt: iso(s.factory.at) } : null,
    snags: s.snags.map((x) => ({ id: x.id, room: x.room, type: x.type, status: x.status, approval: x.approval })),
  }
  // corrections layered on, newest row wins; the row history is kept, as OrderWise will keep it
  const history = rows.map((r) => ({ seq: r.seq, table: r.table_name, row: r.row, writtenBy: r.written_by, writtenAt: r.written_at }))
  for (const r of rows) applyRow(base, r.table_name, r.row)
  return { ...base, history }
}
function applyRow(base, table, row) {
  if (table === 'plan') {
    const t = base.plan.find((x) => x.task === row.task)
    if (t) Object.assign(t, { planned: row.planned ?? t.planned, expected: row.expected ?? t.expected, actual: row.actual ?? t.actual })
  } else if (table === 'payments') {
    const m = base.payments.milestones.find((x) => x.id === row.milestoneId)
    if (m) {
      if (row.paidAt) {
        m.paid = true
        m.paidAt = row.paidAt
      }
      if (row.linkSentAt) m.linkSentAt = row.linkSentAt
    }
  } else if (table === 'readiness') Object.assign(base.readiness.fields, row.fields || {})
  else if (table === 'status') base.header.status = row.status
  else if (table === 'stakeholders') {
    const i = base.stakeholders.findIndex((x) => x.role === row.role)
    const v = { role: row.role, name: row.name, since: row.since || null }
    if (i >= 0) base.stakeholders[i] = v
    else base.stakeholders.push(v)
  } else if (table === 'factory')
    base.factory = { primary: row.primary, engagement: row.engagement || null, assignedAt: row.assignedAt || null }
  else if (table === 'booking')
    Object.assign(base.header, { orderValue: row.value, bookingDate: (row.at || '').slice(0, 10) || base.header.bookingDate })
}

// ---- the adapter: a core row becomes the ledger event it stands for. Idempotent on the row's seq.
const TASK_IDS = new Set(TASKS.map((t) => t.id))
export function eventsForRow(r) {
  const row = r.row
  const at = row.at || r.written_at // the row's own time when OrderWise sends one (history), else when it was written
  const actor = { kind: 'system', ref: 'orderwise', row: r.seq, by: r.written_by || null }
  const out = []
  if (r.table_name === 'plan' && TASK_IDS.has(row.task)) {
    if (row.actual)
      out.push({ type: 'task.done', at: row.at || `${row.actual}T12:00:00`, actor, data: { taskId: row.task, actual: row.actual } })
    if (row.expected && !row.actual)
      out.push({
        type: 'plan.expected_set',
        at,
        actor,
        data: { taskId: row.task, expected: row.expected, source: 'orderwise', reasonId: row.reasonId || undefined },
        reason: row.reason || null,
      })
  } else if (r.table_name === 'payments') {
    if (row.paidAt)
      out.push({
        type: 'payment.received',
        at: row.at || `${row.paidAt}T12:00:00`,
        actor,
        data: { milestoneId: row.milestoneId, amount: row.amount || null, ref: row.ref || null, method: row.method || 'gateway' },
      })
    if (row.linkSentAt)
      out.push({ type: 'payment.link_sent', at: row.at || `${row.linkSentAt}T12:00:00`, actor, data: { milestoneId: row.milestoneId } })
  } else if (r.table_name === 'readiness') out.push({ type: 'readiness.updated', at, actor, data: { fields: row.fields || {} } })
  else if (r.table_name === 'status')
    out.push({ type: 'order.status_set', at, actor, data: { status: row.status }, reason: row.reason || null })
  else if (r.table_name === 'stakeholders')
    out.push({
      type: 'stakeholder.assigned',
      at,
      actor,
      data: { group: row.group || null, role: row.role, name: row.name, replaces: row.replaces || null },
      reason: row.reason || null,
    })
  else if (r.table_name === 'factory')
    out.push({
      type: 'factory.assigned',
      at,
      actor,
      data: { primary: row.primary, shutter: row.shutter || 'same', engagement: row.engagement || null, city: row.city || null },
    })
  else if (r.table_name === 'booking') {
    out.push({ type: 'order.booked', at, actor, data: { value: row.value } })
    if (row.quoteVersion) out.push({ type: 'quote.used', at, actor, data: { version: row.quoteVersion } })
  } else if (r.table_name === 'milestones') out.push({ type: 'milestones.set', at, actor, data: { schedule: row.schedule || [] } })
  return out.map((e, i) => ({ ...e, id: `${r.order_id}-core-${r.seq}-${i}` }))
}
export async function syncRows(db, rows) {
  let applied = 0
  for (const r of rows) {
    if (!DB.book.byId[r.order_id]) continue
    for (const e of eventsForRow(r)) {
      const res = await appendRaw(db, { orderId: r.order_id, event: e, source: 'core-sync' })
      if (res.ok && !res.duplicate) applied++
    }
  }
  return applied
}
// The reconcile poll: everything since the watermark, in case a push was missed.
export async function reconcile(db) {
  const mark = await getState(db, 'core.watermark', { seq: 0 })
  const rows = await coreRows(db, null, mark.seq)
  const applied = await syncRows(db, rows)
  const last = rows.length ? rows[rows.length - 1].seq : mark.seq
  await setState(db, 'core.watermark', { seq: last, at: new Date().toISOString() })
  return { rows: rows.length, applied, watermark: last }
}
// A write to the core: a new row, then the push the real OrderWise would make.
export async function writeCoreRow(db, orderId, table, row, by) {
  if (!DB.book.byId[orderId]) return { ok: false, reason: 'no such order' }
  const { seq, writtenAt } = await insertCoreRow(db, orderId, table, row, by)
  const applied = await syncRows(db, [{ seq, order_id: orderId, table_name: table, row, written_by: by, written_at: writtenAt }])
  await setState(db, 'core.watermark', { seq, at: new Date().toISOString() })
  return { ok: true, seq, applied }
}
