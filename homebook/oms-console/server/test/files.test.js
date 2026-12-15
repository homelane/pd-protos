// The file store on a throwaway sandbox: a file is kept by its SHA-256 under a file.stored event on the home,
// served back byte for byte with its name and type, stored once however often it is sent, and refused for a home
// that is not on the ledger.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const dir = mkdtempSync(path.join(tmpdir(), 'roster-files-'))
process.env.ROSTER_MODE = 'sandbox'
process.env.ROSTER_DATA = path.join(dir, 'pg')
process.env.ROSTER_CONTEXT = path.join(dir, 'context')
process.env.ROSTER_SAVEPOINTS = path.join(dir, 'saves')
const { openDb } = await import('../src/db.js')
const { DB, loadLive } = await import('../src/book.js')
const { buildApp } = await import('../src/app.js')
const { FILES_DIR } = await import('../src/files.js')
const db = await openDb()
await loadLive(db)
const app = await buildApp(db)
const post = (url, payload) => app.inject({ method: 'POST', url, payload }).then((r) => ({ status: r.statusCode, ...r.json() }))

const csv = 'Room,Unit,Qty\nKitchen-1,B2S-800,1\n'
const send = (orderId) =>
  post('/api/files', {
    orderId,
    name: 'Ben-T-3020000001 · Cut list · Option A.csv',
    kind: 'cut_list',
    mime: 'text/csv',
    source: 'spacecraft',
    about: { type: 'design', version: 1 },
    data: Buffer.from(csv).toString('base64'),
  })

test('a file is kept by its SHA-256, in the store beside the throwaway ledger', async () => {
  assert.equal(FILES_DIR, path.join(dir, 'files'))
  await post('/api/homes', { source: 'website', phone: '9820000001' })
  const r = await send('Ben-T-3020000001')
  assert.equal(r.status, 200)
  assert.match(r.sha256, /^[0-9a-f]{64}$/)
  assert.equal(r.bytes, Buffer.byteLength(csv))
  const s = DB.book.byId['Ben-T-3020000001']
  assert.equal(s.artefacts.files.length, 1)
  const f = s.artefacts.files[0]
  assert.equal(f.kind, 'cut_list')
  assert.equal(f.app, 'spacecraft')
  assert.deepEqual(f.about, { type: 'design', version: 1 })
})

test('it comes back byte for byte, with its type and name', async () => {
  const sha = DB.book.byId['Ben-T-3020000001'].artefacts.files[0].sha256
  const r = await app.inject({ method: 'GET', url: `/api/files/${sha}?download=1` })
  assert.equal(r.statusCode, 200)
  assert.equal(r.body, csv)
  assert.match(r.headers['content-type'], /^text\/csv/)
  assert.match(r.headers['content-disposition'], /^attachment; filename="Ben-T-3020000001 - Cut list - Option A\.csv"; filename\*=UTF-8''/)
})

test('sent again, it is stored once and listed once', async () => {
  const r = await send('Ben-T-3020000001')
  assert.equal(r.duplicate, true)
  assert.equal(DB.book.byId['Ben-T-3020000001'].artefacts.files.length, 1)
  assert.equal(readdirSync(FILES_DIR).length, 1)
})

test('a home that is not on the ledger is refused; an unknown file is not found', async () => {
  const r = await send('Ben-T-3020000009')
  assert.equal(r.status, 422)
  const g = await app.inject({ method: 'GET', url: `/api/files/${'0'.repeat(64)}` })
  assert.equal(g.statusCode, 404)
})
