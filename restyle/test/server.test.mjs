// The API end to end on a throwaway .data: rooms, a restyle job to done, the files, and what never leaves the server.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'restyle-test-'))
process.env.RESTYLE_DATA = tmp
process.env.RESTYLE_DAILY_CAP = '2'
const { ROOT } = await import('../server/paths.mjs')
fs.copyFileSync(path.join(ROOT, '.data/looks.json'), path.join(tmp, 'looks.json'))
const { build } = await import('../server/server.mjs')
const app = build()
test.after(() => { app.close(); fs.rmSync(tmp, { recursive: true, force: true }) })

const FORBIDDEN = /prompt|price|₹|"code"|sku|HLS-|HL-SOFA|HL-BED|LF-/i

test('rooms carry styles and samples, nothing internal', async () => {
  const r = await app.inject('/api/rooms')
  assert.equal(r.statusCode, 200)
  const rooms = r.json()
  assert.ok(rooms.length >= 3)
  assert.ok(rooms[0].styles[0].samples.length)
  assert.doesNotMatch(r.body, FORBIDDEN)
})

test('a restyle runs to done, and its files are served', async () => {
  const photo = (await app.inject('/api/sample/living')).rawPayload.toString('base64')
  const s = (await app.inject('/api/rooms')).json()[0]
  const r = await app.inject({ method: 'POST', url: '/api/restyle', payload: { room: s.key, style: s.styles[0].id, photo, device: 't1' } })
  assert.equal(r.statusCode, 200, r.body)
  let j
  for (let i = 0; i < 50; i++) {
    j = (await app.inject(`/api/jobs/${r.json().job}`)).json()
    if (j.status === 'done' || j.status === 'failed') break
    await new Promise((ok) => setTimeout(ok, 100))
  }
  assert.equal(j.status, 'done')
  assert.equal(j.mock, true)
  assert.ok(j.matches.length >= 1)
  assert.doesNotMatch(JSON.stringify(j), FORBIDDEN)
  const res = await app.inject(j.result)
  assert.equal(res.statusCode, 200)
  assert.equal(res.rawPayload[0], 0xff)
  assert.equal((await app.inject(j.matches[0].thumb)).statusCode, 200)
  assert.equal((await app.inject(j.style.samples[0])).statusCode, 200)
})

test('bad input, path tricks and the daily cap are refused', async () => {
  const bad = await app.inject({ method: 'POST', url: '/api/restyle', payload: { room: 'living', style: 'liv-scandi', photo: Buffer.from('hello').toString('base64') } })
  assert.equal(bad.statusCode, 400)
  const look = Buffer.from('../../prototype-3/spacecraft-claude-key.js').toString('base64url')
  assert.equal((await app.inject(`/api/files/look/${look}`)).statusCode, 404)
  assert.equal((await app.inject('/api/files/result/..%2F..%2Flooks.json')).statusCode, 404)
  const photo = (await app.inject('/api/sample/living')).rawPayload.toString('base64')
  const go = () => app.inject({ method: 'POST', url: '/api/restyle', payload: { room: 'living', style: 'liv-scandi', photo, device: 'cap' } })
  assert.equal((await go()).statusCode, 200)
  assert.equal((await go()).statusCode, 200)
  assert.equal((await go()).statusCode, 429)
})
