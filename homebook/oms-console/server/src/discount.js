// Homebook's side of the discount system (discount system step 5, 10 Nov 2026, SKU Creator V2 docs/discount-system.md).
// Homebook holds no discount rule: it asks SKU Creator V2 what a sales champ may give on a quote, asks for more, shows the
// answer, and uses a grant on the quote. V2 is the master. The calls go to V2 on this Mac under V2's write token, read from
// V2's own .data/token at each call (PD, 10 Nov 2026: V2's token file, never copied, never logged, never sent to a page).
// Off, with a plain message, when V2 isn't running or the token isn't there. Nothing here is a cost: V2 sends none, and a
// key that looks like one is dropped before anything reaches a page.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const V2_BASE = process.env.V2_URL || 'http://127.0.0.1:4192'
export const V2_TOKEN_FILE = process.env.V2_TOKEN_FILE || path.resolve(HERE, '../../../../SKU Creator V2/.data/token')

const COSTLY = /^(cost|costs|headroom|margin|floor_rs|quote_snap|lines_cost)/i
// V2 sends no cost; this is the belt over the braces
export const clean = (x) =>
  Array.isArray(x) ? x.map(clean) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([k]) => !COSTLY.test(k)).map(([k, v]) => [k, clean(v)])) : x

function tokenOf() {
  try {
    const t = readFileSync(V2_TOKEN_FILE, 'utf8').trim()
    return t || null
  } catch {
    return null
  }
}

/** One call to V2. Returns {status, body}; never throws for a refusal, and never carries the token out. */
export async function v2(method, url, body, { fetchFn = fetch, by = 'homebook', reason = 'from Homebook' } = {}) {
  const token = tokenOf()
  if (!token) return { status: 503, body: { error: 'the discount system is off here: SKU Creator V2 has no token file to read (start V2 with npm start in SKU Creator V2)' } }
  try {
    const r = await fetchFn(V2_BASE + url, {
      method,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify({ by, reason, ...body }),
      signal: AbortSignal.timeout(15000),
    })
    const j = await r.json().catch(() => ({}))
    return { status: r.status, body: clean(j) }
  } catch {
    return { status: 503, body: { error: 'the discount system is off here: SKU Creator V2 is not answering on this Mac' } }
  }
}

export function registerDiscount(app, opts = {}) {
  const call = (m, u, b) => v2(m, u, b, opts)
  const send = (reply, r) => reply.code(r.status).send(r.body)
  const need = (b, ...keys) => keys.filter((k) => b[k] == null || b[k] === '')

  app.get('/api/discount/status', async () => ({ configured: !!tokenOf(), v2: V2_BASE }))
  // what a champ may give on a quote: standard discount, the most alone, quota left, grants held
  app.post('/api/discount/entitlement', async (req, reply) => {
    const b = req.body || {}
    const miss = need(b, 'member', 'lines')
    if (miss.length) return reply.code(400).send({ error: `send ${miss.join(', ')}` })
    return send(reply, await call('POST', '/api/discount/entitlement', { member: b.member, quote: b.quote, lines: b.lines }))
  })
  // ask for more than the champ may give alone: the champ is named, V2 routes it to the manager who can sign in
  app.post('/api/discount/ask', async (req, reply) => {
    const b = req.body || {}
    const miss = need(b, 'quote', 'requester', 'lines', 'reason_code')
    if (miss.length) return reply.code(400).send({ error: `send ${miss.join(', ')}` })
    return send(reply, await call('POST', '/api/discount/requests', { quote: b.quote, requester: b.requester, lines: b.lines, rs: b.rs, pct: b.pct, reason_code: b.reason_code, reason_text: b.reason_text }, ))
  })
  // the status of a request, and the grants a quote carries
  app.get('/api/discount/requests/:id', async (req, reply) => send(reply, await call('GET', `/api/discount/requests/${encodeURIComponent(req.params.id)}`)))
  app.get('/api/discount/grants', async (req, reply) => send(reply, await call('GET', `/api/discount/grants?quote=${encodeURIComponent(req.query.quote || '')}`)))
  // use a grant on the quote it was made for, once
  app.post('/api/discount/grants/:id/apply', async (req, reply) => {
    const b = req.body || {}
    const miss = need(b, 'quote', 'value', 'ref')
    if (miss.length) return reply.code(400).send({ error: `send ${miss.join(', ')}` })
    return send(reply, await call('POST', `/api/discount/grants/${encodeURIComponent(req.params.id)}/apply`, { quote: b.quote, value: Number(b.value), ref: b.ref }))
  })
}
