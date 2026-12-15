// npm start: the AI showcase on http://127.0.0.1:5250, this machine only. Every page and answer carries a browser lock
// (Content-Security-Policy) so the page can load and call nothing but this server; the server itself can reach nothing but
// Claude's API (src/egress.mjs).
import { PAGE_HEADERS } from './egress.mjs'
import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { ROOT } from './paths.mjs'
import { hasKey, MODEL, KEY_FILE } from './claude.mjs'
import * as catalogue from './catalogue.mjs'
import * as concierge from './concierge.mjs'
import * as copilot from './copilot.mjs'
import * as photos from './photos.mjs'
import * as society from './society.mjs'
import * as homebook from './homebook.mjs'

const PORT = Number(process.env.SHOWCASE_PORT || 5250)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' }

/** SpaceCraft's catalogue and design engine run in this process: nothing to start. */
function spacecraft() { try { return { up: true, release: catalogue.catalogue().release } } catch (e) { return { up: false, why: e.message } } }

const send = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...PAGE_HEADERS }); res.end(JSON.stringify(body)) }
const body = (req) => new Promise((ok, fail) => {
  let size = 0, chunks = []
  req.on('data', (c) => { size += c.length; if (size > 25e6) { fail(new Error('Too large: send fewer or smaller pictures.')); req.destroy() } else chunks.push(c) })
  req.on('end', () => { try { ok(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}) } catch { ok({}) } })
})

const POST = {
  '/api/concierge/reply': (b) => concierge.reply(b),
  '/api/concierge/reset': (b) => (concierge.reset(b.sessionId), { ok: true }),
  '/api/copilot/update': (b) => copilot.update(b.lines || []),
  '/api/copilot/wrap': (b) => copilot.wrap(b.lines || []),
  '/api/copilot/design': (b) => copilot.design(b.for_spacecraft),
  '/api/photos/check': (b) => photos.check(b),
  '/api/photos/send': (b) => homebook.siteReport(b),
  '/api/society/pitch': (b) => society.pitch(b.typeId),
}
const GET = {
  '/api/health': () => ({ ok: true, ai: hasKey(), model: MODEL, keyFile: KEY_FILE }),
  '/api/links': async () => ({ homebook: await homebook.status(), spacecraft: spacecraft() }),
  '/api/looks': () => catalogue.looks(),
  '/api/concierge/home': () => concierge.homeSummary(),
  '/api/copilot/lines': () => copilot.visitLines(),
  '/api/photos/rooms': () => photos.rooms(),
  '/api/society': () => society.society(),
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://127.0.0.1:${PORT}`)
  const p = u.pathname
  try {
    if (req.method === 'POST' && POST[p]) return send(res, 200, await POST[p](await body(req)))
    if (req.method === 'GET' && GET[p]) return send(res, 200, await GET[p]())
    if (p.startsWith('/api/')) return send(res, 404, { error: 'no such route' })
    const rel = p === '/' ? 'index.html' : path.normalize(decodeURIComponent(p)).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '')
    const file = path.join(ROOT, 'public', rel.endsWith('/') ? `${rel}index.html` : rel)
    if (!file.startsWith(path.join(ROOT, 'public')) || !existsSync(file)) { res.writeHead(404, PAGE_HEADERS); return res.end('Not found') }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store', ...PAGE_HEADERS })
    res.end(readFileSync(file))
  } catch (e) {
    if (res.headersSent) return res.end()
    send(res, e.code === 'NO_KEY' ? 400 : e.status || 500, { error: e.message, code: e.code || null })
  }
}).listen(PORT, '127.0.0.1', () => console.log(`AI showcase on http://127.0.0.1:${PORT}  (Claude: ${hasKey() ? `${MODEL}, key loaded` : `no key yet: put ANTHROPIC_API_KEY=... in ${KEY_FILE}`})`))
