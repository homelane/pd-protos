// Customer 360: one small server. It holds the book in memory, keeps the sign-in, applies each person's scope to every
// read, and answers questions. It listens on 127.0.0.1 only.
import './egress.mjs'
import http from 'node:http'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PEOPLE, PERSON, ROLES } from './people.mjs'
import { loadBook, summary } from './store.mjs'
import { beforeYouTalk } from './memory.mjs'
import { canSee, scopeOf, capabilities, shapeProfile } from './access.mjs'
import { buildChunks, Index, ask } from './rag.mjs'
import { overview } from './overview.mjs'
import { aiStatus } from './claude.mjs'


const here = path.dirname(fileURLToPath(import.meta.url))
const WEB = path.join(here, '..', 'web')
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json' }
const CSP = "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"

export function createApp({ book, quiet = false } = {}) {
  const t0 = Date.now()
  const chunks = buildChunks(book)
  const index = new Index(chunks, book.customers.length)
  if (!quiet) console.log(`indexed ${chunks.length} records in ${Date.now() - t0} ms`)
  const sessions = new Map()

  const send = (res, code, body, headers = {}) => {
    const text = typeof body === 'string' ? body : JSON.stringify(body)
    res.writeHead(code, { 'content-type': typeof body === 'string' ? 'text/plain; charset=utf-8' : 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', ...headers })
    res.end(text)
  }
  const readBody = (req) => new Promise((resolve, reject) => {
    let n = 0, buf = ''
    req.on('data', (d) => { n += d.length; if (n > 100_000) { reject(new Error('too large')); req.destroy() } else buf += d })
    req.on('end', () => { try { resolve(buf ? JSON.parse(buf) : {}) } catch { reject(new Error('bad json')) } })
  })
  const userOf = (req) => {
    const s = sessions.get(req.headers['x-c360-token'])
    return s ? PERSON[s.userId] : null
  }

  async function api(req, res, url) {
    const p = url.pathname
    if (p === '/api/health') return send(res, 200, { ok: true, ...summary({ customers: book.customers }), asOf: book.asOf, ai: aiStatus(), records: chunks.length })
    if (p === '/api/people' && req.method === 'GET') return send(res, 200, PEOPLE.map(({ id, name, role, city, title }) => ({ id, name, role, roleLabel: ROLES[role].label, city, title, customers: ROLES[role].frontline ? book.managedBy(id).size : null })))
    if (p === '/api/session' && req.method === 'POST') {
      const b = await readBody(req)
      const u = PERSON[b.userId]
      if (!u) return send(res, 400, { error: 'Unknown person' })
      const token = randomBytes(16).toString('hex')
      sessions.set(token, { userId: u.id, at: Date.now() })
      return send(res, 200, { token, user: { id: u.id, name: u.name, role: u.role, roleLabel: ROLES[u.role].label, city: u.city, title: u.title }, caps: capabilities(u, book) })
    }
    const user = userOf(req)
    if (!user) return send(res, 401, { error: 'Sign in first' })
    if (p === '/api/me') return send(res, 200, { user: { id: user.id, name: user.name, role: user.role, roleLabel: ROLES[user.role].label, city: user.city, title: user.title }, caps: capabilities(user, book), ai: aiStatus(), asOf: book.asOf })

    if (p === '/api/customers' && req.method === 'GET') {
      const sc = scopeOf(user, book)
      const q = (url.searchParams.get('q') || '').toLowerCase().trim()
      const stage = url.searchParams.get('stage'), level = url.searchParams.get('level'), flag = url.searchParams.get('flag')
      const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0), limit = Math.min(200, Number(url.searchParams.get('limit')) || 60)
      const rows = []
      for (const c of book.customers) {
        if (sc && !sc.has(c.id)) continue
        const r = book.row(c)
        if (stage && c.stage !== stage) continue
        if (level && c.level !== level) continue
        if (flag === 'attention' && !r.attention.length) continue
        if (q && !q.split(/\s+/).every((w) => r.search.includes(w))) continue
        rows.push(r)
      }
      rows.sort((a, b) => Date.parse(b.lastAt) - Date.parse(a.lastAt))
      return send(res, 200, { total: rows.length, scope: sc === null ? book.customers.length : sc.size, rows: rows.slice(offset, offset + limit).map(({ search, ...r }) => r) })
    }
    const m = p.match(/^\/api\/customers\/([^/]+)$/)
    if (m && req.method === 'GET') {
      const id = decodeURIComponent(m[1])
      const c = book.get(id)
      // the same answer whether it does not exist or is not theirs: nothing about it leaks
      if (!c || !canSee(user, c, book)) return send(res, 403, { error: `${id} is not in your view.` })
      const out = shapeProfile(user, c, book)
      out.before = beforeYouTalk(book.memory(c), book.asOf)
      return send(res, 200, out)
    }
    if (p === '/api/overview') return send(res, 200, overview(user, book))
    if (p === '/api/ask' && req.method === 'POST') {
      const b = await readBody(req)
      const question = String(b.question || '').trim().slice(0, 600)
      if (!question) return send(res, 400, { error: 'Ask a question' })
      let onlyCid = null
      if (b.customerId) {
        const c = book.get(String(b.customerId))
        if (!c || !canSee(user, c, book)) return send(res, 403, { error: `${b.customerId} is not in your view.` })
        onlyCid = c.id
      }
      return send(res, 200, await ask({ question, user, book, index, scopeIds: scopeOf(user, book), onlyCid, history: Array.isArray(b.history) ? b.history : [] }))
    }
    return send(res, 404, { error: 'Not found' })
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1')
      if (url.pathname.startsWith('/api/')) return await api(req, res, url)
      let rel = url.pathname === '/' ? '/index.html' : url.pathname
      let file = path.normalize(path.join(WEB, rel))
      if (url.pathname === '/flow') file = path.join(here, '..', 'docs', 'FLOW.html') // the documentation page, linked from the app
      else if (!file.startsWith(WEB)) return send(res, 404, 'Not found')
      if (!existsSync(file) || !statSync(file).isFile()) return send(res, 404, 'Not found')
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store', 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' })
      createReadStream(file).pipe(res)
    } catch (e) {
      send(res, 500, { error: String(e.message || e) })
    }
  })
  return { server, index, chunks, sessions }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.C360_PORT || 5230)
  const book = loadBook({ regenerate: process.argv.includes('--regenerate') })
  const { server } = createApp({ book })
  server.listen(port, '127.0.0.1', () => {
    const s = summary({ customers: book.customers })
    const ai = aiStatus()
    console.log(`Customer 360 on http://127.0.0.1:${port}  ·  ${s.customers} customers (${s.deep} with a persona), ${s.conversations} conversations  ·  ${ai.on ? `answers by ${ai.model}` : `answers by search only (${ai.why})`}`)
  })
}
