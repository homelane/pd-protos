// The service's routes, built on a store and a loaded book. index.js listens; tests inject.
import Fastify from 'fastify'
import cors from '@fastify/cors'
import { countEvents, liveEvents, coreRows } from './db.js'
import { DB, appendAction, appendRaw, scope, listOrders, setReactor } from './book.js'
import { coreOrderRow, coreOrder, reconcile, writeCoreRow } from './core.js'
import { react } from './rules.js'
import { ensureContextTable, loadAdopted, contextState, learn, adopt, recheckApplied } from './context.js'
import { redactState } from '../../src/model/redact.js'
import { applyScope } from '../../src/lib/api.js'
import { clockToday, SANDBOX } from '../../src/lib/api.js'
import { registerSandbox } from './sandbox.js'
import { registerFiles } from './files.js'
import { registerDiscount } from './discount.js'
import { makeFiles, makeFilesFor } from './filemaker.js'
import { APPS, APP_ORDER, appOf } from '../../src/lib/apps.js'

// One write, whoever sends it: a person's action, a system's event, or a row in the core.
async function write(db, b) {
  if (b.actionId)
    return appendAction(db, {
      orderId: b.orderId,
      actionId: b.actionId,
      params: b.params,
      actor: b.actor || { persona: 'order_desk', role: 'order_desk', name: 'api' },
      source: b.source || 'api',
      id: b.id || null,
      at: b.at || null,
    })
  if (b.event) return appendRaw(db, { orderId: b.orderId, event: b.event, source: b.source || 'app' })
  if (b.core) return writeCoreRow(db, b.orderId, b.core.table, b.core.row || {}, b.core.by || 'orderwise')
  return { ok: false, reason: 'send actionId+params (a person), event (a system) or core (an OrderWise row)' }
}

// The normalised quotes SpaceCraft has published, newest last; Timeline plans from these.
function quotesOf(orderId) {
  return DB.ledger
    .forOrder(orderId)
    .filter((e) => e.type === 'quote.version' && e.data.quote)
    .map((e) => ({
      ...e.data.quote,
      customerId: orderId,
      quoteUuid: e.data.quote.quoteUuid,
      versionLabel: e.data.quote.versionLabel || `Quote v${e.data.version}`,
      createdAt: e.at,
      roster: { version: e.data.version, designVersion: e.data.designVersion || null, eid: e.id },
    }))
}

export async function buildApp(db) {
  // after every event: the rules propose, and the files the flow calls for are made (filemaker.js)
  setReactor(async (db, orderId, e) => {
    if (e.type === 'file.stored') return // a file landing asks nothing of the rules, and makes no further files
    await react(db, orderId, e)
    await makeFiles(db, orderId, e)
  })
  await ensureContextTable(db)
  await loadAdopted(db)
  const app = Fastify({ logger: false, bodyLimit: 20 * 1024 * 1024 })
  await app.register(cors, { origin: true })
  await registerSandbox(app, db)
  registerFiles(app, db)
  registerDiscount(app) // the discount system lives in SKU Creator V2; this only asks it (src/discount.js)
  // the files a home's flow calls for and that are not on the ledger yet (homes seeded before the file maker)
  app.post('/api/files/make', async (req) => {
    const b = req.body || {}
    const ids = b.orderId ? [b.orderId] : DB.book.orders.map((o) => o.id)
    const made = {}
    for (const id of ids) if (DB.book.byId[id]) made[id] = await makeFilesFor(db, id)
    return { ok: true, made }
  })
  const sc = (req) => scope(req.query.persona || 'leadership', req.query.brand || 'homelane')

  // ---- the ledger
  app.get('/api/health', async () => ({
    ok: true,
    today: clockToday(),
    sandbox: SANDBOX,
    homes: DB.book.orders.length,
    live: await countEvents(db),
    core: await coreRows(db).then((r) => r.length),
  }))
  app.get('/api/events/live', async (req) => ({ events: await liveEvents(db, Number(req.query.since || 0), req.query.orderId || null) }))
  app.post('/api/events', async (req, reply) => {
    const r = await write(db, req.body || {})
    if (!r.ok) return reply.code(422).send(r)
    return { ok: true, seq: r.seq, event: r.event, changed: r.changed, duplicate: r.duplicate || false }
  })
  // History from an app, in time order, in one call. Same checks as one write at a time.
  app.post('/api/import', async (req) => {
    const list = (req.body && req.body.writes) || []
    const out = { ok: 0, duplicate: 0, refused: [] }
    for (const w of list) {
      const r = await write(db, w)
      if (r.ok && r.duplicate) out.duplicate++
      else if (r.ok) out.ok++
      else
        out.refused.push({
          id: w.id || (w.event && w.event.id) || null,
          type: w.actionId || (w.event && w.event.type) || (w.core && w.core.table),
          reason: r.reason,
        })
    }
    return out
  })
  app.get('/api/orders', async (req) => {
    const r = await listOrders({ ...req.query, scope: sc(req) })
    return { total: r.total, rows: r.rows }
  })
  app.get('/api/orders/:id', async (req, reply) => {
    const s = DB.book.byId[req.params.id]
    if (!s) return reply.code(404).send({ ok: false })
    const red = req.query.full === '1' ? s : redactState(s)
    return { ...red, events: undefined }
  })
  app.get('/api/orders/:id/events', async (req, reply) => {
    if (!DB.book.byId[req.params.id]) return reply.code(404).send({ ok: false })
    return { events: DB.ledger.forOrder(req.params.id).map((e) => ({ ...e, app: appOf(e) })) }
  })
  app.get('/api/scope/:persona', async (req) => {
    const s = scope(req.params.persona)
    return { persona: s.personaId, homes: applyScope(DB.summaries, s).length }
  })

  // ---- for Timeline: the homes SpaceCraft has quoted, and their quotes
  app.get('/api/quotes', async (req) => {
    const ids = req.query.customerId
      ? [req.query.customerId]
      : [...new Set((await liveEvents(db, 0)).filter((e) => e.type === 'quote.version').map((e) => e.order_id))]
    return {
      quotes: ids.flatMap((id) =>
        quotesOf(id).map((q) => ({
          customerId: id,
          quoteUuid: q.quoteUuid,
          versionLabel: q.versionLabel,
          createdAt: q.createdAt,
          finalQuoteValue: q.summary && q.summary.finalQuoteValue,
          version: q.roster.version,
        }))
      ),
    }
  })
  app.get('/api/quotes/:uuid', async (req, reply) => {
    const ids = [...new Set((await liveEvents(db, 0)).filter((e) => e.type === 'quote.version').map((e) => e.order_id))]
    for (const id of ids) {
      const q = quotesOf(id).find((x) => x.quoteUuid === req.params.uuid)
      if (q) return q
    }
    return reply.code(404).send({ ok: false })
  })

  // ---- the context file: learnt from the ledger, adopted by a person, read by the rules and Intelligence
  app.get('/api/context', async () => contextState(db))
  app.get('/api/context/:version/markdown', async (req, reply) => {
    const st = await contextState(db)
    const v = req.params.version === 'adopted' ? st.adopted : null
    const r = v || (await db.query('select markdown from context_versions where version = $1', [Number(req.params.version)])).rows[0]
    if (!r) return reply.code(404).send({ ok: false })
    reply.type('text/markdown; charset=utf-8')
    return r.markdown
  })
  app.post('/api/context/learn', async (req, reply) => {
    const r = await learn(db, { by: (req.body && req.body.by) || null })
    if (!r.ok) return reply.code(422).send(r)
    return r
  })
  app.post('/api/context/recheck', async (req) => recheckApplied(db, { by: (req.body && req.body.by) || null }))
  app.post('/api/context/adopt', async (req, reply) => {
    const b = req.body || {}
    const r = await adopt(db, { version: b.version, lessons: b.lessons || null, by: b.by || null, note: b.note || null })
    if (!r.ok) return reply.code(422).send(r)
    return r
  })

  // ---- the connected system: which apps wrote to which homes
  app.get('/api/flow', async () => {
    const live = await liveEvents(db, 0)
    const homes = [...new Set(live.map((e) => e.order_id))]
    const bySource = {}
    for (const e of live) bySource[e.source] = (bySource[e.source] || 0) + 1
    return {
      apps: APP_ORDER.map((k) => ({ id: k, ...APPS[k] })),
      bySource,
      homes: homes.map((id) => {
        const s = DB.book.byId[id]
        const evs = DB.ledger.forOrder(id)
        const counts = {}
        for (const e of evs) counts[appOf(e)] = (counts[appOf(e)] || 0) + 1
        return { id, name: s ? s.customer.name : id, status: s ? s.statusLabel : null, events: evs.length, counts }
      }),
    }
  })

  // ---- the OrderWise core (stub), and the adapter
  app.get('/core/orders', async (req) => {
    const q = (req.query.q || '').toLowerCase()
    const rows = DB.book.orders
      .filter((s) => s.bookedAt && (!q || s.id.toLowerCase().includes(q) || (s.customer.name || '').toLowerCase().includes(q)))
      .map(coreOrderRow)
    const page = Number(req.query.page || 1),
      size = 50
    return { total: rows.length, page, rows: rows.slice((page - 1) * size, page * size) }
  })
  app.get('/core/orders/:id', async (req, reply) => {
    const s = DB.book.byId[req.params.id]
    if (!s) return reply.code(404).send({ ok: false })
    return coreOrder(s, await coreRows(db, req.params.id))
  })
  app.post('/core/orders/:id/rows', async (req, reply) => {
    const b = req.body || {}
    const r = await writeCoreRow(db, req.params.id, b.table, b.row || {}, b.by || 'orderwise user')
    if (!r.ok) return reply.code(404).send(r)
    return r
  })
  app.post('/core/push', async (req, reply) => {
    const b = req.body || {}
    const r = await writeCoreRow(db, b.orderId, b.table, b.row || {}, b.by || 'orderwise')
    if (!r.ok) return reply.code(404).send(r)
    return r
  })
  app.post('/core/reconcile', async () => reconcile(db))
  return app
}
