// Homebook's discount client (step 5): it asks SKU Creator V2 under V2's token and shows the answer; the token never leaves,
// no cost reaches a page, and with no token or no V2 it says it is off. V2 is a stub here.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import Fastify from 'fastify'

const dir = mkdtempSync(path.join(tmpdir(), 'homebook-discount-'))
const tokenFile = path.join(dir, 'token')
process.env.V2_TOKEN_FILE = tokenFile
const { registerDiscount } = await import('../src/discount.js')

const SECRET = 'sekret-token-123'
const seen = []
const fetchFn = async (url, init) => {
  seen.push({ url, auth: init.headers.authorization, body: init.body && JSON.parse(init.body) })
  if (url.endsWith('/entitlement')) return new Response(JSON.stringify({ value: 100000, standard: { pct: 0.05, rs: 5000 }, may_give_alone: { rs: 3000, binding: 'quota' }, quota_left: 3000, headroom: 0.2, lines: [{ code: 'B2S', cost: 900 }] }), { status: 200 })
  if (url.endsWith('/apply')) return new Response(JSON.stringify({ applied: true, grant: { id: 7, state: 'applied' } }), { status: 200 })
  return new Response(JSON.stringify({ error: 'no such thing' }), { status: 400 })
}
const app = Fastify()
registerDiscount(app, { fetchFn })
const post = (url, payload) => app.inject({ method: 'POST', url, payload }).then((r) => ({ status: r.statusCode, text: r.body, body: r.json() }))

test('off, and says so, with no token file', async () => {
  assert.equal((await app.inject({ url: '/api/discount/status' })).json().configured, false)
  const r = await post('/api/discount/entitlement', { member: 'kit', lines: [{ code: 'B2S' }] })
  assert.equal(r.status, 503); assert.match(r.body.error, /off here/)
  assert.equal(seen.length, 0)
})

test('with the token: asks V2, drops anything that looks like a cost, never returns the token', async () => {
  writeFileSync(tokenFile, SECRET + '\n')
  assert.equal((await app.inject({ url: '/api/discount/status' })).json().configured, true)
  const r = await post('/api/discount/entitlement', { member: 'kit', quote: 'Q1', lines: [{ code: 'B2S' }] })
  assert.equal(r.status, 200)
  assert.equal(r.body.standard.pct, 0.05); assert.equal(r.body.quota_left, 3000)
  assert.ok(!/headroom|"cost"/.test(r.text), 'no cost or headroom on the page')
  assert.ok(!r.text.includes(SECRET))
  assert.equal(seen.at(-1).auth, `Bearer ${SECRET}`)
  assert.equal(seen.at(-1).body.member, 'kit')
})

test('apply goes to V2 with the quote, value and ref; missing fields are refused here', async () => {
  const r = await post('/api/discount/grants/7/apply', { quote: 'Q1', value: 100000, ref: 'hb-v2' })
  assert.equal(r.body.applied, true)
  assert.match(seen.at(-1).url, /\/api\/discount\/grants\/7\/apply$/)
  assert.deepEqual([seen.at(-1).body.quote, seen.at(-1).body.value, seen.at(-1).body.ref], ['Q1', 100000, 'hb-v2'])
  assert.equal((await post('/api/discount/grants/7/apply', { quote: 'Q1' })).status, 400)
  assert.equal((await post('/api/discount/ask', { quote: 'Q1' })).status, 400)
})

test('V2 not answering is a plain off, not a crash', async () => {
  const down = Fastify()
  registerDiscount(down, { fetchFn: async () => { throw new Error('ECONNREFUSED') } })
  const r = await down.inject({ method: 'POST', url: '/api/discount/entitlement', payload: { member: 'k', lines: [{}] } })
  assert.equal(r.statusCode, 503); assert.match(r.json().error, /not answering/)
})
