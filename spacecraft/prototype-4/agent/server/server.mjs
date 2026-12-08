// SpaceCraft v4's first standalone agent (superseded by agent mode in prototype-4/app on :5210): static web UI,
// the agent's chat endpoint (server-sent events), sessions on disk. Localhost only. Run: node server/server.mjs [port]   (default 5211)
import http from 'node:http'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { loadCatalogue } from './catalogue.mjs'
import { newDesign, planSvg, quote } from './design.mjs'
import { runTurn, MODEL } from './agent.mjs'
import { claudeKey } from './key.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const WEB = path.resolve(HERE, '../web')
const DATA = process.env.SC4_DATA || path.resolve(HERE, '../../.data/agent-sessions')
const PORT = Number(process.argv[2] || process.env.PORT || 5211)
const SAFE_ID = /^[a-z0-9]{6,32}$/
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }
mkdirSync(DATA, { recursive: true })

const file = (id) => path.join(DATA, `${id}.json`)
const sessions = new Map()
function getSession(id) {
  if (!SAFE_ID.test(id || '')) return null
  if (!sessions.has(id) && existsSync(file(id))) sessions.set(id, JSON.parse(readFileSync(file(id), 'utf8')))
  return sessions.get(id) || null
}
const save = (s) => writeFileSync(file(s.id), JSON.stringify(s))
function create() {
  const id = randomBytes(6).toString('hex')
  const s = { id, design: newDesign(id), messages: [], log: [] }
  sessions.set(id, s); save(s); return s
}
const view = (s) => ({
  id: s.id, brief: s.design.brief, styles: s.design.styles, log: s.log, quote: quote(s.design),
  rooms: s.design.rooms.map((r) => ({ name: r.name, basis: r.basis, svg: planSvg(s.design, r) })),
})

const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
async function readBody(req, limit = 30e6) {
  const chunks = []; let n = 0
  for await (const c of req) { n += c.length; if (n > limit) throw new Error('too large'); chunks.push(c) }
  return JSON.parse(Buffer.concat(chunks).toString() || '{}')
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  try {
    if (url.pathname === '/api/health') {
      const c = loadCatalogue()
      return json(res, 200, { ok: true, model: MODEL, key: !!claudeKey(), catalogue: { name: c.name, release: c.release?.id, units: c.units.length, styles: c.styles.length } })
    }
    if (url.pathname === '/api/sessions' && req.method === 'POST') return json(res, 200, view(create()))
    const m = url.pathname.match(/^\/api\/sessions\/([a-z0-9]+)(\/chat)?$/)
    if (m) {
      const s = getSession(m[1])
      if (!s) return json(res, 404, { error: 'no such session' })
      if (!m[2]) return json(res, 200, view(s))
      if (req.method !== 'POST') return json(res, 405, { error: 'POST only' })
      const { text = '', images = [] } = await readBody(req)
      if (!text.trim() && !images.length) return json(res, 400, { error: 'say or send something' })
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' })
      const send = (ev) => res.write(`data: ${JSON.stringify(ev)}\n\n`)
      const content = [
        ...images.filter((i) => /^image\/(png|jpeg|gif|webp)$/.test(i.media_type) && i.data).map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.media_type, data: i.data } })),
        { type: 'text', text: text.trim() || '(image only)' },
      ]
      s.log.push({ who: 'you', text: text.trim(), images: images.length })
      try {
        const out = await runTurn(s, content, (ev) => { if (ev.type === 'text') s.log.push({ who: 'agent', text: ev.text }); send(ev) })
        save(s); send({ type: 'done', state: view(s), stop: out.stop })
      } catch (e) {
        save(s); send({ type: 'error', message: e.code === 'no_key' ? e.message : `Claude could not answer: ${e.message}` })
      }
      return res.end()
    }
    // static
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1)
    const f = path.resolve(WEB, rel)
    if (!f.startsWith(WEB + path.sep) || !existsSync(f)) return json(res, 404, { error: 'not found' })
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' })
    res.end(readFileSync(f))
  } catch (e) {
    if (!res.headersSent) json(res, 500, { error: String(e.message || e) }); else res.end()
  }
})

server.listen(PORT, '127.0.0.1', () => console.log(`SpaceCraft v4 on http://localhost:${PORT}  (catalogue: ${loadCatalogue().units.length} live units, key: ${claudeKey() ? 'found' : 'MISSING'})`))
