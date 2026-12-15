// Customer 360's tests. The ones that matter most are about who can see what: a frontline person must never get a customer
// that is not theirs, by profile, by list or by asking; a central function never gets raw conversations or contact details.
// Runs on a small seeded book, with Claude off (no spend, no network).
process.env.C360_AI = 'off'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const { buildStore } = await import('../src/generate.mjs')
const { Book } = await import('../src/store.mjs')
const { createApp } = await import('../src/server.mjs')
const { PEOPLE, PERSON } = await import('../src/people.mjs')
const { STAGE_ORDER } = await import('../src/bank.mjs')

const store = buildStore({ n: 700, carry: 24, seed: 3, asOf: '2026-11-17' })
const book = new Book(store)
const { server, chunks } = createApp({ book, quiet: true })
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}`
test.after(() => server.close())

const login = async (id) => (await (await fetch(`${base}/api/session`, { method: 'POST', body: JSON.stringify({ userId: id }) })).json()).token
const call = async (p, t, body) => {
  const r = await fetch(base + p, { method: body ? 'POST' : 'GET', headers: { 'x-c360-token': t }, body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, json: await r.json() }
}
const sc = PEOPLE.find((p) => p.role === 'sales_champ' && book.managedBy(p.id).size > 20)
const ds = PEOPLE.find((p) => p.role === 'designer' && book.managedBy(p.id).size > 10 && p.city !== sc.city)
const pm = PEOPLE.find((p) => p.role === 'project_manager' && book.managedBy(p.id).size > 2)
const stranger = (user) => book.customers.find((c) => !Object.values(c.team).includes(user.id))

test('the book: a persona only where intent was shown', () => {
  const deep = store.customers.filter((c) => c.level === 'deep')
  assert.ok(deep.length > 200 && deep.length < store.customers.length * 0.6, `deep ${deep.length} of ${store.customers.length}`)
  for (const c of store.customers) {
    const rule = c.convos.length >= 3 || STAGE_ORDER.indexOf(c.stage) >= STAGE_ORDER.indexOf('visited')
    assert.equal(c.level === 'deep', rule, `${c.id} level ${c.level} but rule says ${rule}`)
    assert.equal(!!c.persona, c.level === 'deep')
    assert.ok(c.episodes.length >= 1, 'every customer has episodic memory')
    if (c.persona) assert.ok(c.persona.tags.length && c.persona.headline && Array.isArray(c.persona.howToTalk))
  }
})
test('the book: a customer record holds only what the screens and rules use', () => {
  const allowed = new Set(['id', 'city', 'config', 'budgetLakh', 'createdAt', 'stage', 'team', 'contact', 'level', 'persona', 'convos', 'episodes', 'anchor'])
  for (const c of store.customers) for (const k of Object.keys(c)) assert.ok(allowed.has(k), `${c.id} has an extra field: ${k}`)
  const persona = new Set(['headline', 'household', 'budget', 'style', 'mustHave', 'avoid', 'howToTalk', 'watchFor', 'reach', 'updatedAt', 'tags'])
  for (const c of store.customers) if (c.persona) for (const k of Object.keys(c.persona)) assert.ok(persona.has(k), `${c.id} persona has an extra field: ${k}`)
})
test('the book: the Homebook customer is there with its real depth', () => {
  const a = store.customers.find((c) => c.anchor)
  assert.equal(a.id, 'Ben-T-3020000010')
  assert.equal(a.episodes.length, 46)
  assert.ok(a.convos.length > 40)
  assert.ok(!JSON.stringify(a).includes('[person]'))
})
test('nothing in the records carries a phone number or email', () => {
  for (const c of chunks) assert.ok(!/\+91|@example\.invalid|\b\d{10}\b/.test(c.text.replace(/Ben-T-\d{10}/g, '')), `${c.cid} ${c.kind} carries contact data`)
})

test('frontline: a list holds exactly the customers they manage', async () => {
  for (const u of [sc, ds, pm]) {
    const t = await login(u.id)
    const { json } = await call('/api/customers?limit=200', t)
    assert.equal(json.total, book.managedBy(u.id).size, `${u.name}`)
    for (const r of json.rows) assert.ok(book.managedBy(u.id).has(r.id), `${u.name} was shown ${r.id}`)
  }
})
test('frontline: someone else\'s customer is refused, identically whether it exists or not', async () => {
  const t = await login(sc.id)
  const other = stranger(sc)
  const a = await call(`/api/customers/${other.id}`, t)
  const b = await call('/api/customers/Ben-T-9999999999', t)
  assert.equal(a.status, 403); assert.equal(b.status, 403)
  assert.deepEqual(Object.keys(a.json), Object.keys(b.json))
})
test('frontline: their own customer opens, with contact and the conversations', async () => {
  const t = await login(sc.id)
  const mine = [...book.managedBy(sc.id)].map((id) => book.get(id)).find((c) => c.level === 'deep')
  const { status, json } = await call(`/api/customers/${mine.id}`, t)
  assert.equal(status, 200)
  assert.ok(json.phone)
  assert.ok(json.conversations.every((v) => v.lines))
  assert.ok(json.persona.headline && json.persona.howToTalk.length)
})
test('a call with no sign-in is refused', async () => {
  assert.equal((await call('/api/customers', 'nope')).status, 401)
  assert.equal((await call('/api/customers/Ben-T-3020000010', undefined)).status, 401)
})

test('central function: sees everyone as insight, never raw conversations or contact', async () => {
  const t = await login('ld-01')
  const list = await call('/api/customers?limit=5', t)
  assert.equal(list.json.total, book.customers.length)
  const c = book.customers.find((x) => x.level === 'deep' && x.convos.length > 3)
  const { status, json } = await call(`/api/customers/${c.id}`, t)
  assert.equal(status, 200)
  assert.equal(json.phone, null)
  assert.ok(json.conversations.length && json.conversations.every((v) => v.lines === null))
  assert.ok(json.persona.headline && json.episodes.length, 'the persona and the episodes are theirs')
  assert.ok(!JSON.stringify(json).includes(c.contact.phone))
})
test('admin: everything, for any customer', async () => {
  const t = await login('ad-01')
  const c = book.customers.find((x) => x.level === 'deep')
  const { json } = await call(`/api/customers/${c.id}`, t)
  assert.ok(json.phone); assert.ok(json.conversations[0].lines)
  assert.equal((await call('/api/customers?limit=1', t)).json.total, book.customers.length)
})
test('the audit log and the access map are gone', async () => {
  const t = await login('ad-01')
  assert.equal((await call('/api/audit', t)).status, 404)
  assert.equal((await call('/api/access', t)).status, 404)
})

test('ask: a frontline question only ever cites their own customers', async () => {
  const t = await login(sc.id)
  const mine = book.managedBy(sc.id)
  for (const q of ['Which customers worry about handover dates?', 'who has a dog and wants scratch-resistant finishes', 'What do customers in Pune worry about most?', 'which customers are frustrated', 'how many families with young children', 'who prefers WhatsApp']) {
    const { json } = await call('/api/ask', t, { question: q })
    for (const c of json.sources) assert.ok(mine.has(c.cid), `"${q}" cited ${c.cid}, not theirs`)
  }
})
test('ask: a question naming someone else\'s customer is refused, with no citations and no content', async () => {
  const t = await login(ds.id)
  const other = stranger(ds)
  const { json } = await call('/api/ask', t, { question: `What does ${other.id} worry about, and what is their budget?` })
  assert.equal(json.mode, 'refused')
  assert.equal(json.sources.length, 0)
  assert.ok(!json.answer.includes(`₹${other.budgetLakh}L`))
  assert.equal((await call('/api/ask', t, { question: 'hello', customerId: other.id })).status, 403)
})
test('ask: a question about one customer searches only that customer', async () => {
  const t = await login(sc.id)
  const mine = [...book.managedBy(sc.id)].map((id) => book.get(id)).find((c) => c.level === 'deep')
  const { json } = await call('/api/ask', t, { question: 'What should I know before my next call?', customerId: mine.id })
  assert.ok(json.sources.length >= 3)
  assert.ok(json.sources.every((c) => c.cid === mine.id))
})
test('ask: a central function never retrieves raw conversations', async () => {
  const t = await login('ld-01')
  for (const q of ['what did the customer say about the dog', 'Which customers worry about hidden costs?', 'I cannot afford more than my budget']) {
    const { json } = await call('/api/ask', t, { question: q })
    assert.ok(json.sources.length)
    assert.ok(json.sources.every((c) => c.kind !== 'conversation'), `"${q}" cited a raw conversation`)
  }
})
test('ask: counts come from the whole scope, not the few sources shown', async () => {
  const t = await login('ad-01')
  const { json } = await call('/api/ask', t, { question: 'What do customers worry about most?' })
  const m = json.answer.match(/Across (\d+) built personas.*?\((\d+), (\d+)%\)/)
  assert.ok(m, json.answer)
  assert.ok(Number(m[1]) > 100 && Number(m[2]) > json.sources.length)
})
test('ask: a city in the question narrows the search', async () => {
  const t = await login('ad-01')
  const { json } = await call('/api/ask', t, { question: 'What do customers in Pune worry about most?' })
  assert.ok(json.sources.length)
  for (const c of json.sources) assert.equal(c.city, 'Pune')
})
test('ask: nothing found says so, and an unknown customer is not invented', async () => {
  const t = await login('ad-01')
  const { json } = await call('/api/ask', t, { question: 'zzzxqv plumbus' })
  assert.equal(json.sources.length, 0)
  assert.ok(/nothing|found/i.test(json.answer))
})
test('the page loads nothing from outside except HomeLane\'s typeface, Lato', () => {
  const dir = path.join(here, '..', 'web')
  for (const f of readdirSync(dir)) {
    const text = readFileSync(path.join(dir, f), 'utf8')
    const urls = [...text.matchAll(/https?:\/\/[^\s"')]+/g)].map((m) => m[0]).filter((u) => !u.startsWith('http://www.w3.org') && !/^https:\/\/fonts\.(googleapis|gstatic)\.com/.test(u))
    assert.deepEqual(urls, [], `${f} reaches ${urls}`)
  }
})
test('design: HomeLane palette only, Lato only, light mode only, no dashes', () => {
  const css = readFileSync(path.join(here, '..', 'web', 'app.css'), 'utf8')
  const allowed = new Set(['E71C24', 'C4171E', '284180', '1F3466', '3777B6', '8CC0E5', 'F18E48', 'FFC766', '646363', '000000', 'FFFFFF', 'FAF9F5', 'EAF4FB', 'E5E5E5', 'CFCFCF', 'BDBDBD'])
  const hexes = [...css.matchAll(/#([0-9a-fA-F]{6})\b/g)].map((m) => m[1].toUpperCase())
  for (const x of hexes) assert.ok(allowed.has(x) || x === '646363', `#${x} is not in HomeLane's palette`)
  assert.ok(/'Lato'/.test(css) && !/serif|Inter|Helvetica Neue/.test(css.replace(/Arial, Helvetica, sans-serif/g, '')))
  assert.ok(!/prefers-color-scheme: dark/.test(css))
  for (const f of readdirSync(path.join(here, '..', 'web'))) assert.ok(!/[—–]/.test(readFileSync(path.join(here, '..', 'web', f), 'utf8')), `${f} has an em or en dash`)
})
test('the server blocks any outbound request except Claude\'s API', async () => {
  await import('../src/egress.mjs')
  await assert.rejects(() => fetch('https://example.com/'), /Blocked outbound request/)
})
test('the server answers on localhost and sets a content security policy', async () => {
  const r = await fetch(`${base}/`)
  assert.equal(r.status, 200)
  assert.match(r.headers.get('content-security-policy') || '', /default-src 'self'/)
  assert.ok(PERSON['ad-01'])
})
