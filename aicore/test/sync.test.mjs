// npm run sync against a stand-in Homebook (a local server on a free port, never the shared sandbox): new events are
// read for their home only, an event a reset takes back goes with what it made, and a home Homebook no longer has goes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'

const book = { orders: [], events: [] }
let seq = 0
const ev = (orderId, type, data, id) => ({ id: id || `${orderId}-e${++seq}`, seq, orderId, at: new Date(Date.UTC(2026, 8, 1) + seq * 3600e3).toISOString(), actor: { app: 'test' }, type, data, app: 'test' })
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), send = (o) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)) }
  if (u.pathname === '/api/health') return send({ ok: true })
  if (u.pathname === '/api/orders') return send({ rows: book.orders })
  if (u.pathname === '/api/events/live') return send({ events: book.events.filter((e) => e.seq > Number(u.searchParams.get('since') || 0)).map((e) => ({ ...e, order_id: e.orderId })) })
  const m = u.pathname.match(/^\/api\/orders\/([^/]+)(\/events)?$/)
  if (m && m[2]) return send({ events: book.events.filter((e) => e.orderId === decodeURIComponent(m[1])) })
  if (m) return send({ site: {}, moveIn: {} })
  res.statusCode = 404; res.end('{}')
})

test('sync reads only what changed, and takes back what a reset took back', async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  process.env.HOMEBOOK_URL = `http://127.0.0.1:${server.address().port}`
  const { open } = await import('../src/db.mjs'), { ingest } = await import('../src/pipeline.mjs'), { syncOnce } = await import('../src/sync.mjs')
  const db = await open('memory://')
  const design = (o, v) => ev(o, 'design.version', { version: v, catalogueVersion: 'release 25', rooms: [{ room: 'Kitchen', modules: [{ module: 'hl_b2s_800', code: 'B2S-800', w: 800, qty: 1, price: 10000 }] }] })
  book.orders = [{ id: 'Ben-T-3029999901', city: 'Bengaluru' }, { id: 'Ben-T-3029999902', city: 'Bengaluru' }]
  book.events = [ev('Ben-T-3029999901', 'order.created', {}), ev('Ben-T-3029999902', 'order.created', {})]
  await ingest(db, ['catalogue', 'homebook'])
  const n = async (q, p = []) => (await db.query(q, p)).rows[0].n
  assert.equal(await n(`select count(*)::int as n from ledger_event`), 2)

  let r = await syncOnce(db)
  assert.deepEqual(r.homes, [], 'nothing new: nothing re-read')

  book.events.push(design('Ben-T-3029999901', 1))
  r = await syncOnce(db)
  assert.deepEqual(r.homes, ['Ben-T-3029999901'], 'only the home with a new event is re-read'); assert.equal(r.added, 1)
  assert.equal(await n(`select count(*)::int as n from design_version where src_system = 'homebook'`), 1, 'its design version arrived')
  assert.ok((await n(`select count(*)::int as n from ledger_event where seq is not null`)) === 3, 'events carry Homebook\'s order of arrival')

  // a save point from another day of the story: the same event id, other content (here the design's price)
  const dv = book.events.find((e) => e.type === 'design.version'); dv.data = { ...dv.data, rooms: [{ room: 'Kitchen', modules: [{ module: 'hl_b2s_800', code: 'B2S-800', w: 800, qty: 1, price: 12000 }] }] }
  r = await syncOnce(db)
  assert.equal(r.changed, 1, 'the changed event is noticed'); assert.deepEqual(r.homes, ['Ben-T-3029999901'])
  assert.equal((await db.query(`select price_inr::int as p from design_unit`)).rows[0].p, 12000, 'and AICore holds it as Homebook has it now')
  assert.equal((await syncOnce(db)).homes.length, 0, 'then it is up to date')

  book.events = book.events.filter((e) => e.type !== 'design.version')    // a reset takes the design back
  r = await syncOnce(db)
  assert.equal(r.removed, 1)
  assert.equal(await n(`select count(*)::int as n from design_version where src_system = 'homebook'`), 0, 'the design it made went with it')
  assert.equal(await n(`select count(*)::int as n from design_unit`), 0, 'and its units')

  book.orders = book.orders.slice(0, 1); book.events = book.events.filter((e) => e.orderId !== 'Ben-T-3029999902')   // a home a journey made, gone
  r = await syncOnce(db)
  assert.deepEqual(r.homes, ['Ben-T-3029999902'])
  assert.equal(await n(`select count(*)::int as n from ledger_event where customer_code = 'Ben-T-3029999902'`), 0, 'its events went')
  assert.equal((await db.query(`select last_seq::int as s from sync_state where source = 'homebook'`)).rows[0].s, Math.max(...book.events.map((e) => e.seq)))
  await db.close(); server.close()
})
