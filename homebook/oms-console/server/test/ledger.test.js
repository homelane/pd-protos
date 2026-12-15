// The ledger service, end to end on a throwaway store: the core stub keeps corrections as rows,
// every row lands in the ledger as an event, people write through the edit layer, systems write
// vocabulary events, refusals hold, and a restart replays the store to the same state.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const dir = mkdtempSync(path.join(tmpdir(), 'roster-ledger-'))
process.env.ROSTER_DATA = dir
process.env.ROSTER_FILES = path.join(path.dirname(dir), `${path.basename(dir)}-files`)
const { openDb } = await import('../src/db.js')
const { loadLive, DB } = await import('../src/book.js')
const { buildApp } = await import('../src/app.js')
const ID = 'Hyd-Z-3012964121'
let db = await openDb()
await loadLive(db)
let app = await buildApp(db)
const post = (url, payload) => app.inject({ method: 'POST', url, payload })
const get = (url) => app.inject({ method: 'GET', url }).then((r) => r.json())
const home = () => get(`/api/orders/${ID}?full=1`)
const dispatch = (s) => s.taskList.find((t) => t.id === 'dispatch')

test('the core keeps every correction as a new row', async () => {
  for (const [d, why] of [
    ['2026-09-19', 'Edge band shade short at the factory'],
    ['2026-09-21', 'Truck slot moved'],
  ]) {
    const r = await post(`/core/orders/${ID}/rows`, { table: 'plan', row: { task: 'dispatch', expected: d, reason: why }, by: 'planner' })
    assert.equal(r.json().ok, true)
  }
  const core = await get(`/core/orders/${ID}`)
  assert.equal(core.history.length, 2)
  assert.equal(core.plan.find((t) => t.task === 'dispatch').expected, '2026-09-21')
})

test('each row lands in the ledger and the home re-derives', async () => {
  const live = (await get(`/api/events/live?orderId=${ID}`)).events
  assert.deepEqual(
    live.map((e) => e.data.expected),
    ['2026-09-19', '2026-09-21']
  )
  const s = await home()
  assert.equal(dispatch(s).expected.slice(0, 10), '2026-09-21')
  assert.equal(s.delayLedger.rows.find((r) => r.taskId === 'dispatch').reason.label, 'Warehouse leg')
})

test('a person writes through the edit layer; the wrong role is refused', async () => {
  const ok = await post('/api/events', {
    orderId: ID,
    actionId: 'log_visit',
    params: { purpose: 'service_check', serviceId: 'SVC', passed: 'yes', photos: 2, photoIds: ['p1', 'p2'], geo: { ok: true, distM: 40 } },
    actor: { persona: 'project_manager', role: 'project_manager', name: 'X. Joshi' },
    source: 'insitepro',
  })
  assert.equal(ok.json().ok, true)
  const no = await post('/api/events', {
    orderId: ID,
    actionId: 'log_visit',
    params: { purpose: 'masking', photos: 1 },
    actor: { persona: 'leadership', role: 'leadership', name: 'L' },
  })
  assert.equal(no.statusCode, 422)
})

test('a system writes vocabulary events only', async () => {
  const ok = await post('/api/events', {
    orderId: ID,
    source: 'spacecraft',
    event: { type: 'quote.version', data: { version: 7, designVersion: 7, value: 1145000 } },
  })
  assert.equal(ok.json().ok, true)
  const at = new Date(ok.json().event.at)
  assert.equal(`${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`, '2026-09-12')
  const no = await post('/api/events', { orderId: ID, event: { type: 'made.up' } })
  assert.equal(no.statusCode, 422)
})

test('a push from the core clears what it should', async () => {
  const before = (await home()).roots.map((r) => r.kind)
  assert.ok(before.includes('payment'))
  await post('/core/push', {
    orderId: ID,
    table: 'payments',
    row: { milestoneId: 'balance', paidAt: '2026-09-12', amount: 377918 },
    by: 'gateway',
  })
  const after = (await home()).roots.map((r) => r.kind)
  assert.ok(!after.includes('payment'))
})

test('a restart replays the store to the same state', async () => {
  const before = await home()
  const live = (await get('/api/events/live')).events
  const stored = live.length
  const files = live.filter((e) => e.type === 'file.stored').length
  await app.close()
  await db.close()
  DB.ready = false
  const api = await import('../../src/lib/api.js')
  api.initDb()
  db = await openDb()
  const r = await loadLive(db)
  app = await buildApp(db)
  assert.equal(r.replayed, stored)
  assert.equal(stored - files, 5) // two dates, a visit, a quote version, a payment
  assert.ok(files >= 2, "and the files the flow made: the receipt and the visit's photos")
  const after = await home()
  assert.equal(dispatch(after).expected, dispatch(before).expected)
  assert.equal(after.handover.expected, before.handover.expected)
  assert.equal(after.visits.filter((v) => v.photoIds.length).length, 1)
  await app.close()
  await db.close()
  rmSync(dir, { recursive: true, force: true })
})
