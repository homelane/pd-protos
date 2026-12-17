// The files the flow makes: on a throwaway sandbox, a home gets two designs and chooses the first. The receipt
// follows the payment; the BOM, the cut list and the packing list follow the chosen design, not the latest one;
// making the files again adds nothing.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const dir = mkdtempSync(path.join(tmpdir(), 'roster-filemaker-'))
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
const ev = (orderId, source, type, at, data) => post('/api/events', { orderId, source, event: { type, at, data } })
const files = (id) => DB.book.byId[id].artefacts.files
const text = async (f) => (await app.inject({ method: 'GET', url: `/api/files/${f.sha256}` })).body

const kitchen = {
  room: 'Kitchen',
  modules: [{ code: 'B2S-800', label: 'Base Cabinet 2 Shutter, 800 wide', w: 800, h: 820, d: 603, qty: 2 }],
}
const bedroom = {
  room: 'Bedroom',
  modules: [{ code: 'HW-2S-1000', label: 'Hinged Wardrobe With 2 Shutter, 1000 wide', w: 1000, h: 2250, d: 603, qty: 1 }],
}

test('a payment brings its receipt', async () => {
  const id = (await post('/api/homes', { source: 'website', phone: '9820000001' })).id
  await ev(id, 'spacecraft', 'design.version', '2026-09-01T10:00:00Z', { version: 1, rooms: [kitchen] })
  await ev(id, 'spacecraft', 'quote.version', '2026-09-01T11:00:00Z', { version: 1, designVersion: 1, value: 100000 })
  await ev(id, 'spacecraft', 'design.version', '2026-09-02T10:00:00Z', { version: 2, rooms: [kitchen, bedroom] })
  await ev(id, 'spacecraft', 'quote.version', '2026-09-02T11:00:00Z', { version: 2, designVersion: 2, value: 180000 })
  await ev(id, 'salesforce', 'order.booked', '2026-09-03T10:00:00Z', { value: 100000 })
  await ev(id, 'salesforce', 'quote.used', '2026-09-03T10:00:00Z', { version: 1 })
  await ev(id, 'orderwise', 'milestones.set', '2026-09-03T10:00:00Z', {
    schedule: [{ id: 'booking', label: 'Booking 5%', pct: 5, tranchePct: 5 }],
  })
  await ev(id, 'orderwise', 'payment.received', '2026-09-03T12:00:00Z', { milestoneId: 'booking', amount: 5000, method: 'UPI' })
  const r = files(id).find((f) => f.kind === 'receipt')
  assert.ok(r, 'a receipt')
  assert.equal(r.made, 'roster')
  assert.match(await text(r), /Booking 5%/)
})

test('the BOM, the cut list and the packing list follow the chosen design, not the latest', async () => {
  const id = 'Ben-T-3020000001'
  await ev(id, 'spacecraft', 'bom.version', '2026-09-10T10:00:00Z', { version: '1.0', source: 'spacecraft' })
  await ev(id, 'orderwise', 'task.done', '2026-09-12T10:00:00Z', { taskId: 'dispatch' })
  const bom = files(id).find((f) => f.kind === 'bom')
  const cut = files(id).find((f) => f.kind === 'cut_list')
  const pack = files(id).find((f) => f.kind === 'packing_list')
  assert.ok(bom && cut && pack)
  assert.match(bom.name, /design v1/)
  const b = await text(bom)
  assert.match(b, /B2S-800/)
  assert.doesNotMatch(b, /HW-2S-1000/)
  const p = await text(pack)
  assert.equal(p.trim().split('\n').length, 3, 'a header and one box per piece: the kitchen unit twice')
})

test('making the files again adds nothing', async () => {
  const id = 'Ben-T-3020000001'
  const n = files(id).length
  const r = await post('/api/files/make', { orderId: id })
  assert.equal(r.made[id], 0)
  assert.equal(files(id).length, n)
})
