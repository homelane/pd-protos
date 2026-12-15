// SpaceCraft's agents, their page: 127.0.0.1:5294 (this Mac only). Pick a saved home, ask for a review, watch the agent
// look, then accept or dismiss each finding and acknowledge or put down each rule, by name.
//
//   GET  /api/status              the key (present or not, never its value), the spend and caps, what is running
//   GET  /api/homes               SpaceCraft's saved homes (from its own server, :5199)
//   POST /api/reviews {home, trigger, by}  starts a review (one at a time); trigger 'auto' is v3 asking by itself (below)
//   GET  /api/home?id=<home>      what v3's review panel shows: the running review, the last run, the findings
//
// SpaceCraft v3 calls this from its own page (js/review_agent.js, PD 12 Dec 2026: "build the review agent into v3"), so
// a page on this Mac (127.0.0.1 or localhost, any port) may call it; nothing else can reach 127.0.0.1. An automatic review
// is held to: one per home every AUTO_GAP_MIN minutes, and AUTO_DAY_CAP_USD a day over every automatic review (Claude's
// picks on 12 Dec 2026, PD's to change); a review a person asks for is held only to the run and total caps.
//   GET  /api/events?run=<id>     the running review's live log (server-sent events)
//   GET  /api/runs[?home=]        the runs, newest first; /api/runs/<id> one run; /api/runs/<id>/shots/<file> a picture
//   GET  /api/findings[?home=]    the findings; POST /api/findings/<id> {status, by, why}
//   GET  /api/rules               the register; POST /api/rules/<id> {status, by, why}
//   POST /api/compose {home, by, space}  the space composer: Claude composes a room v3 measured (composer/agent.mjs);
//                                 v3 lays what comes back. GET /api/compose[?home=] what was composed
import http from 'node:http'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { listHomes } from './harness/canvas.mjs'
import { getRun, listFindings, listRules, listRuns, newRun, runDir, seedRules, setFinding, setRule } from './harness/store.mjs'
import { hasKey, spent, spentSince, TOTAL_CAP } from './harness/claude.mjs'
import { review, NAME, DEF } from './design-review/agent.mjs'
import { SEEDS } from './design-review/rules.mjs'
import { compose, listCompositions, RUN_CAP as COMPOSE_CAP } from './composer/agent.mjs'

const PORT = Number(process.env.SC_AGENTS_PORT || 5294), HOST = '127.0.0.1'
const HERE = path.dirname(fileURLToPath(import.meta.url))
seedRules(NAME, SEEDS)
const AUTO_GAP_MIN = Number(process.env.SC_AUTO_GAP_MIN || 15), AUTO_DAY_CAP = Number(process.env.SC_AUTO_DAY_CAP_USD || 10)
const today = () => new Date(new Date().setHours(0, 0, 0, 0)).toISOString()
const autoSpentToday = () => spentSince(today(), new Set(listRuns().filter((r) => r.trigger === 'auto').map((r) => r.id)))
const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/

let running = null // { run, events: [], clients: Set }
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', ...(res.cors || {}) }); res.end(type === 'application/json' ? JSON.stringify(body) : body) }
const body = (req) => new Promise((res, rej) => { let s = ''; req.on('data', (c) => { s += c; if (s.length > 1e6) req.destroy() }); req.on('end', () => { try { res(s ? JSON.parse(s) : {}) } catch (e) { rej(e) } }) })

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://${HOST}`), p = u.pathname
  const origin = req.headers.origin
  if (origin && LOCAL.test(origin)) res.cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' }
  if (req.method === 'OPTIONS') { res.writeHead(res.cors ? 204 : 403, res.cors || {}); return res.end() }
  try {
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) return send(res, 200, readFileSync(path.join(HERE, 'web', 'index.html')), 'text/html; charset=utf-8')
    if (p === '/api/health') return send(res, 200, { ok: true, app: 'spacecraft-agents' })
    if (p === '/api/status') return send(res, 200, { key: hasKey(), spent: +spent().toFixed(2), cap: TOTAL_CAP, runCap: DEF.runCap, model: DEF.model, running: running ? { id: running.run.id, home: running.run.subject } : null })
    if (p === '/api/homes') return send(res, 200, { homes: await listHomes() })
    if (p === '/api/home') {
      const id = u.searchParams.get('id'), runs = listRuns().filter((r) => r.subject === id).map(({ log, ...r }) => r)
      return send(res, 200, { key: hasKey(), running: running && running.run.subject === id ? { id: running.run.id, started: running.run.started, trigger: running.run.trigger } : null, busy: !!running && running.run.subject !== id,
        last: runs.find((r) => r.status !== 'running' && r.status !== 'unchanged') || null, checked: (runs.find((r) => r.status === 'unchanged') || {}).started || null, findings: listFindings().filter((f) => f.subject === id && f.status !== 'gone'),
        auto: { gapMin: AUTO_GAP_MIN, dayCap: AUTO_DAY_CAP, spentToday: +autoSpentToday().toFixed(2) }, spent: +spent().toFixed(2), cap: TOTAL_CAP })
    }
    if (p === '/api/reviews' && req.method === 'POST') {
      const { home, trigger = 'asked', by = null } = await body(req)
      if (!home) return send(res, 400, { error: 'Which home?' })
      if (running) return send(res, 409, { error: `A review is running (${running.run.subject}); one at a time`, running: running.run.subject })
      if (!hasKey()) return send(res, 400, { error: 'No Claude key on this Mac (~/.protos/claude.env)' })
      if (trigger === 'auto') {
        const last = listRuns().find((r) => r.subject === home && r.status !== 'unchanged')
        if (last && Date.now() - Date.parse(last.started) < AUTO_GAP_MIN * 60000) return send(res, 429, { error: `Reviewed ${Math.round((Date.now() - Date.parse(last.started)) / 60000)} min ago; the next automatic review after ${AUTO_GAP_MIN} min`, wait: true })
        const day = autoSpentToday(); if (day >= AUTO_DAY_CAP) return send(res, 429, { error: `Automatic reviews have spent $${day.toFixed(2)} of today's $${AUTO_DAY_CAP}; press Review to ask for one`, wait: true })
      }
      const run = newRun(NAME, home), cur = { run, events: [], clients: new Set() }
      running = cur
      const emit = (e) => { const ev = { at: Date.now(), ...e }; cur.events.push(ev); for (const c of cur.clients) c.write(`data: ${JSON.stringify(ev)}\n\n`) }
      review(run, home, emit, { trigger: trigger === 'auto' ? 'auto' : 'asked', by }).catch((e) => emit({ kind: 'done', status: 'failed', why: String(e.message || e) })).finally(() => { for (const c of cur.clients) c.end(); if (running === cur) running = null })
      return send(res, 200, { id: run.id })
    }
    if (p === '/api/events') {
      const id = u.searchParams.get('run')
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', ...(res.cors || {}) })
      if (!running || running.run.id !== id) { res.write(`data: ${JSON.stringify({ kind: 'done', status: (getRun(id) || {}).status || 'unknown' })}\n\n`); return res.end() }
      for (const e of running.events) res.write(`data: ${JSON.stringify(e)}\n\n`)
      running.clients.add(res); req.on('close', () => running && running.clients.delete(res)); return
    }
    const shot = p.match(/^\/api\/runs\/([\w-]+)\/shots\/([\w.-]+)$/)
    if (shot) { const f = path.join(runDir(shot[1]), 'shots', shot[2]); if (!existsSync(f)) return send(res, 404, { error: 'No such picture' }); return send(res, 200, readFileSync(f), shot[2].endsWith('.png') ? 'image/png' : 'image/jpeg') }
    const one = p.match(/^\/api\/runs\/([\w-]+)$/)
    if (one) { const r = getRun(one[1]); return r ? send(res, 200, r) : send(res, 404, { error: 'No such run' }) }
    if (p === '/api/runs') { const h = u.searchParams.get('home'); return send(res, 200, { runs: listRuns().filter((r) => !h || r.subject === h).map(({ log, ...r }) => r) }) }
    if (p === '/api/findings' && req.method === 'GET') { const h = u.searchParams.get('home'); return send(res, 200, { findings: listFindings().filter((f) => !h || f.subject === h) }) }
    const fnd = p.match(/^\/api\/findings\/([\w-]+)$/)
    if (fnd && req.method === 'POST') { const b = await body(req); return send(res, 200, setFinding(fnd[1], b)) }
    if (p === '/api/compose' && req.method === 'POST') {
      const { home = null, by = null, space } = await body(req)
      if (!space || !space.wall) return send(res, 400, { error: 'No room measured' })
      if (!hasKey()) return send(res, 400, { error: 'No Claude key on this Mac (~/.protos/claude.env)' })
      return send(res, 200, await compose(space, { home, by }))
    }
    if (p === '/api/compose' && req.method === 'GET') return send(res, 200, { cap: COMPOSE_CAP, compositions: listCompositions(u.searchParams.get('home')) })
    if (p === '/api/rules' && req.method === 'GET') return send(res, 200, { rules: listRules(NAME) })
    const rl = p.match(/^\/api\/rules\/([\w-]+)$/)
    if (rl && req.method === 'POST') { const b = await body(req); return send(res, 200, setRule(NAME, rl[1], b)) }
    send(res, 404, { error: 'Not found' })
  } catch (e) { send(res, 400, { error: String(e.message || e) }) }
})
server.listen(PORT, HOST, () => console.log(`SpaceCraft agents on http://${HOST}:${PORT}`))
