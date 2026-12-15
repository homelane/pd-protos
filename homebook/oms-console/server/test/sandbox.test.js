// The sandbox on a throwaway store: no seed book; the website's door makes the next test ID; the clock moves
// forward only and every home is derived against it; a save point restores the store exactly.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const dir = mkdtempSync(path.join(tmpdir(), 'roster-sandbox-'))
process.env.ROSTER_MODE = 'sandbox'
process.env.ROSTER_DATA = path.join(dir, 'pg')
process.env.ROSTER_CONTEXT = path.join(dir, 'context')
process.env.ROSTER_SAVEPOINTS = path.join(dir, 'saves')
const { openDb } = await import('../src/db.js')
const { DB, loadLive } = await import('../src/book.js')
const { buildApp } = await import('../src/app.js')
const db = await openDb()
await loadLive(db)
const app = await buildApp(db)
const post = (url, payload) => app.inject({ method: 'POST', url, payload }).then((r) => ({ status: r.statusCode, ...r.json() }))
const get = (url) => app.inject({ method: 'GET', url }).then((r) => r.json())
// the sandbox day is a day in India: read an event's day there, not in UTC (it differs from midnight to 5:30 am)
const istDay = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

test('the sandbox starts with no seed book, on the model day', async () => {
  const h = await get('/api/health')
  assert.equal(h.sandbox, true)
  assert.equal(h.homes, 0)
  assert.equal(h.today, '2026-09-12')
})

test('a website lead becomes the next free test home, with its brief', async () => {
  await post('/api/savepoints', { name: 'empty' })
  const a = await post('/api/homes', {
    source: 'website',
    phone: '9820000001',
    brief: { config: '2 BHK', signals: { grade: 'premium', mustHaves: [] } },
  })
  assert.equal(a.id, 'Ben-T-3020000001')
  const b = await post('/api/homes', { source: 'website', phone: '9820000002' })
  assert.equal(b.id, 'Ben-T-3020000002')
  const ev = (await get('/api/orders/Ben-T-3020000001/events')).events
  assert.deepEqual(
    ev.map((e) => e.type),
    ['order.created', 'customer.persona_updated']
  )
  assert.equal(ev[0].app, 'website')
  assert.equal(istDay(ev[0].at), '2026-09-12', 'stamped with the sandbox day')
})

test('the clock moves forward, re-derives every home, and refuses to go back', async () => {
  const r = await post('/api/clock', { advanceDays: 3 })
  assert.equal(r.today, '2026-09-15')
  assert.equal((await get('/api/health')).today, '2026-09-15')
  const back = await post('/api/clock', { today: '2026-09-13' })
  assert.equal(back.status, 422)
  const e = await post('/api/events', {
    orderId: 'Ben-T-3020000001',
    source: 'website',
    event: { type: 'lead.estimate', actor: 'sys:website', data: { config: '2 BHK', tier: 'comfort' } },
  })
  assert.equal(istDay(e.event.at), '2026-09-15', 'new events carry the moved day')
})

test('a save point restores the store, the day and the homes exactly', async () => {
  const r = await post('/api/savepoints/empty/restore')
  assert.equal(r.ok, true)
  assert.equal(r.today, '2026-09-12')
  assert.equal(r.homes, 0)
  assert.equal((await get('/api/health')).live.n, 0)
  const again = await post('/api/homes', { source: 'website', phone: '9820000001' })
  assert.equal(again.id, 'Ben-T-3020000001', 'the ID is free again')
  assert.equal(DB.book.orders.length, 1)
})
