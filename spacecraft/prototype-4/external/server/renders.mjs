// SpaceCraft v4 for visitors: photoreal views of a visitor's own rooms, paid for with credits (PD, 10 Dec 2026: "5 credits =
// 5 rooms", the application kept light and quick, "photoreal images joined into a walkable space" rather than video, as the
// iPhone room planning apps do). Two engines behind one switch, SC4X_RENDER_ENGINE:
//   blender (Engine A, the default): each room a 360 view made in Blender on this Mac (scripts/blender/render.py, kind 'pano'),
//     one for each part of a living space, joined at their doors into a walk (web/pano.js), as Homestyler's and Coohom's tours
//   ai (Engine B): a still of the room from our own 3D (Blender, from where a photographer stands), made photoreal by an image model through a
//     provider (server/providers/: 'mock' on this Mac; a vendor's model only once PD sets its key), its instructions written
//     by Claude from the room as it is (the still and its pieces), and the result looked at by Claude beside our still: a
//     picture that adds or changes furniture, finishes or windows is refused, since it must match what the quote holds
// The visitor's design as it is now (their looks and changes, not the first draft): server.mjs renderPrep designs it and has
// v3 draw it as one GLB. One render at a time on this Mac, in a queue that tells each visitor their place and how far theirs
// has got. Every visitor starts with 5 credits (SC4X_RENDER_CREDITS); one room's view takes one, whichever engine, and one
// that fails gives it back. Credits and views are kept against the visitor's sign-in (server/auth.mjs accountOf). No phone
// number is kept, so signing in again starts a new account, with 5 credits again: the real limits are PD's to decide. Views
// go under ~/.protos/spacecraft-visitors/renders (outside the repo), each served only to the account that asked for it.
// What a visitor is sent: their rooms' public ids and names, where each view looks to the next, progress and credits. Never
// a code, a price, a catalogue name or v3's own names for the rooms (npm test scans every route).
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { provider as imageProvider } from './providers/index.mjs'
import * as Look from './render-claude.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const RENDER_PY = path.resolve(HERE, '../scripts/blender/render.py')
export const GRADE_PY = path.resolve(HERE, '../scripts/blender/grade.py')
export const BLENDER = process.env.BLENDER || path.join(os.homedir(), 'Applications/Blender.app/Contents/MacOS/Blender')
const HOME = () => process.env.SC4X_HOME || path.join(os.homedir(), '.protos', 'spacecraft-visitors')
export const START_CREDITS = Number(process.env.SC4X_RENDER_CREDITS) || 5
export const engineNow = () => (process.env.SC4X_RENDER_ENGINE === 'ai' ? 'ai' : 'blender')
// Engine A as measured on this Mac on 10 Dec 2026 (scripts/pano-bench.mjs, Avalon Park D1's living room and bedroom; the
// numbers are in prototype-4/SPEC.html): Cycles at 16 samples, denoised, 45 to 51 s a room, the fastest that still looks
// photoreal (32 and 160 look the same at three and five times the time; EEVEE was slower still, with seams and a dark
// ceiling). SC4X_PANO_ENGINE (cycles | eevee), SC4X_PANO_SAMPLES and SC4X_PANO_WIDTH change it
export const PANO = () => ({ engine: process.env.SC4X_PANO_ENGINE || 'cycles', samples: Number(process.env.SC4X_PANO_SAMPLES) || 16, width: Number(process.env.SC4X_PANO_WIDTH) || 4096, quality: 85 })
// Engine B's still, the image model's input: from where a photographer stands (render.py's hero camera), in Cycles at a few
// samples, denoised (on this Mac EEVEE was four times slower than Cycles for the same picture: the bench)
const STILL = { engine: 'cycles', samples: 32, size: [1536, 1024] }
const FT = 0.3048, KEEP_DAYS = 30
const sha = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16)
const slugOf = (label) => String(label).toLowerCase().replace(/ /g, '-').replace(/[.()]/g, '')

/** Blender headless, as the Showroom calls it: render.py (or another script) with a request; every line it prints to onLine.
 *  Resolves with the log; rejects if it fails or runs past timeoutMs. */
export function runBlender(script, argv, onLine = () => {}, timeoutMs = 20 * 60_000, blender = BLENDER) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(blender)) return reject(new Error('Blender is not on this Mac'))
    const p = spawn(blender, ['-b', '--factory-startup', '-P', script, '--', ...argv], { stdio: ['ignore', 'pipe', 'pipe'] })
    let log = '', buf = ''
    const take = (d) => { const s = d.toString(); log = (log + s).slice(-200_000); buf += s; const lines = buf.split(/\r?\n|\r/); buf = lines.pop(); for (const l of lines) { try { onLine(l) } catch {} } }
    p.stdout.on('data', take); p.stderr.on('data', take)
    const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('Blender ran too long')) }, timeoutMs)
    p.on('error', (e) => { clearTimeout(timer); reject(e) })
    p.on('close', (code) => { clearTimeout(timer); code === 0 ? resolve(log) : reject(Object.assign(new Error(`Blender stopped (${code})`), { log })) })
  })
}

// ---------------------------------------------------------------- joining the views at their doors
/** Where a door or an opening of a room (the 3D's plan, feet) is, and the point just outside it. */
function doorPoints(r, o, out = 1.2) {
  const c = o.c, at = { T: [r.x + c, r.y], B: [r.x + c, r.y + r.h], L: [r.x, r.y + c], R: [r.x + r.w, r.y + c] }[o.side]
  const dir = { T: [0, -1], B: [0, 1], L: [-1, 0], R: [1, 0] }[o.side]
  return at ? { at, beyond: [at[0] + dir[0] * out, at[1] + dir[1] * out], into: [at[0] - dir[0] * 1.2, at[1] - dir[1] * 1.2] } : null
}
const inRect = (q, [x, y]) => x >= q.x - 0.05 && x <= q.x + q.w + 0.05 && y >= q.y - 0.05 && y <= q.y + q.h + 0.05
const WALKED = /^(passage|foyer|lobby|corridor|entrance|stairs?)$/   // rooms walked through on the way to the next view
/** The arrows in a view: to each room with a view of its own that a door, an opening or an open edge of this room leads to,
 *  or that a passage or foyer just beyond it does (the arrow at this room's door). geo: the home's rooms (public id, name,
 *  rects, doors); view: { room, at: [x, y] feet, eye: metres }; others: Map public room id -> view id. Each arrow is a yaw
 *  (degrees, 0 the plan's up, growing to the right, as the picture is) and a pitch, toward the doorway a little above the
 *  floor. */
export function arrowsOf(geo, view, others) {
  const mine = geo.filter((q) => q.id === view.room)
  const out = [], seen = new Set()
  const aim = ([px, py], h = 0.55) => { const dx = (px - view.at[0]) * FT, dy = -(py - view.at[1]) * FT, d = Math.hypot(dx, dy)
    return { yaw: +(Math.atan2(dx, dy) * 180 / Math.PI).toFixed(1), pitch: +Math.max(-40, Math.min(0, Math.atan2(h - view.eye, Math.max(d, 0.3)) * 180 / Math.PI)).toFixed(1), d } }
  const add = (to, pt, open = false) => { if (!to || to === view.room || seen.has(to) || !others.has(to)) return; seen.add(to)
    const g = geo.find((q) => q.id === to); out.push({ to: others.get(to), room: to, name: g ? g.name : null, ...aim(pt), ...(open ? { open: true } : {}) }) }   // (open: no door between, as the parts of one living space)
  for (const r of mine) {
    for (const o of r.ops || []) {
      if (o.type === 'window') continue
      const p = doorPoints(r, o); if (!p) continue
      const next = geo.find((q) => q !== r && q.id !== view.room && inRect(q, p.beyond)); if (!next || !next.id) continue
      if (others.has(next.id)) { add(next.id, p.at, r.space != null && next.space === r.space); continue }   // (a doorway between parts of one living space is open)
      // a passage or a foyer without a view of its own: the rooms with views off it, by this door
      if (!WALKED.test(next.type || '')) continue
      for (const q of geo.filter((x) => x.id === next.id)) for (const o2 of q.ops || []) {
        if (o2.type === 'window') continue
        const p2 = doorPoints(q, o2); const far = p2 && geo.find((z) => z.id && z.id !== next.id && z.id !== view.room && inRect(z, p2.beyond)); if (far) add(far.id, p.at)
      }
      // and the rooms whose own doors open onto it (a door on a shared wall may be drawn on one side only)
      for (const z of geo) {
        if (!z.id || z.id === next.id || z.id === view.room || !others.has(z.id)) continue
        for (const o3 of z.ops || []) { if (o3.type === 'window') continue; const p3 = doorPoints(z, o3); if (p3 && geo.some((y) => y.id === next.id && inRect(y, p3.beyond))) add(z.id, p.at) }
      }
    }
    // the parts of one living space meet at an open edge, no door: an arrow to the middle of the edge they share
    if (r.space == null) continue
    for (const q of geo.filter((x) => x.space === r.space && x.id && x.id !== view.room)) {
      const sx = Math.max(r.x, q.x), ex = Math.min(r.x + r.w, q.x + q.w), sy = Math.max(r.y, q.y), ey = Math.min(r.y + r.h, q.y + q.h)
      if (Math.abs(r.y + r.h - q.y) < 0.3 || Math.abs(q.y + q.h - r.y) < 0.3) { if (ex - sx > 2) add(q.id, [(sx + ex) / 2, Math.abs(r.y + r.h - q.y) < 0.3 ? r.y + r.h : r.y], true) }
      else if (Math.abs(r.x + r.w - q.x) < 0.3 || Math.abs(q.x + q.w - r.x) < 0.3) { if (ey - sy > 2) add(q.id, [Math.abs(r.x + r.w - q.x) < 0.3 ? r.x + r.w : r.x, (sy + ey) / 2], true) }
    }
  }
  return out
}

// ---------------------------------------------------------------- the renders
/** prepare(state, room) -> server.mjs renderPrep's { home, glb, glbMeta, pieces, parts, geo, holds }. */
export function createRenders({ prepare, root = process.env.SC4X_RENDERS || path.join(HOME(), 'renders'), blender = BLENDER, engine = engineNow, image = imageProvider, look = Look, credits = START_CREDITS, log = console } = {}) {
  fs.mkdirSync(root, { recursive: true, mode: 0o700 })
  const CREDITS = path.join(root, 'credits.json')
  const jobs = new Map(), queue = []
  let current = null, made = 0, failed = 0
  const dirOf = (j) => path.join(root, j.acct, j.id)
  const save = (j) => { fs.mkdirSync(dirOf(j), { recursive: true }); const { state: _s, ...rest } = j; fs.writeFileSync(path.join(dirOf(j), 'job.json'), JSON.stringify({ ...rest, state: j.state })) }

  // ---- credits, by account
  let book = null
  const ledger = () => { if (book) return book; try { book = JSON.parse(fs.readFileSync(CREDITS, 'utf8')) } catch { book = { v: 1, accounts: {} } } return book }
  const write = () => { const tmp = `${CREDITS}.tmp${process.pid}`; fs.writeFileSync(tmp, JSON.stringify(ledger())); fs.renameSync(tmp, CREDITS) }
  const acctOf = (a) => { const B = ledger(); return (B.accounts[a] ||= { left: credits, used: 0, since: new Date().toISOString() }) }
  const left = (a) => acctOf(a).left
  function spend(a) { const x = acctOf(a); if (x.left <= 0) return false; x.left--; x.used++; x.last = new Date().toISOString(); write(); return true }
  function refund(a) { const x = acctOf(a); x.left++; x.used = Math.max(0, x.used - 1); write() }

  // ---- what was kept: each account's views, across restarts (a render cut short by a restart gives its credit back)
  function load() {
    const cut = Date.now() - KEEP_DAYS * 86400_000
    for (const a of fs.readdirSync(root).filter((x) => /^[0-9a-f]{24}$/.test(x))) for (const id of fs.readdirSync(path.join(root, a))) {
      const f = path.join(root, a, id, 'job.json'); let j; try { j = JSON.parse(fs.readFileSync(f, 'utf8')) } catch { continue }
      if (Date.parse(j.at) < cut) { fs.rmSync(path.join(root, a, id), { recursive: true, force: true }); continue }
      if (j.status === 'queued' || j.status === 'working') { j.status = 'failed'; j.error = 'This view was cut short. Your credit is back.'; refund(a); save(j) }
      jobs.set(j.id, j)
    }
  }
  load()

  // ---- the queue: one at a time
  function place(j) { if (j.status === 'working') return 0; const i = queue.indexOf(j); return i < 0 ? null : i + 1 + (current ? 1 : 0) }
  async function pump() {
    if (current || !queue.length) return
    current = queue.shift(); const j = current
    j.status = 'working'; j.step = 'Getting your room ready'; j.progress = 0.03; j.started = new Date().toISOString(); save(j)
    try {
      const prep = await prepare(j.state, j.room)
      j.geo = prep.geo; j.parts = prep.parts.map((p) => ({ id: p.id, name: p.name })); j.name = (prep.parts.length > 1 && j.name) || (prep.parts.find((p) => p.id === j.room) || prep.parts[0] || {}).name || j.name   // (a living space keeps the card's name, its views their parts')
      j.progress = 0.12; j.step = j.engine === 'ai' ? 'Taking the picture' : 'Lighting your room'
      j.views = j.engine === 'ai' ? await stills(j, prep) : await panos(j, prep)
      if (!j.views.length) throw Object.assign(new Error('no view came out'), { visitor: 'We could not make this view. Your credit is back.' })
      j.status = 'done'; j.progress = 1; j.step = null; j.done = new Date().toISOString(); made++
    } catch (e) {
      failed++; log.warn(`[v4 external] render ${j.id}:`, String(e.message || e).slice(0, 300), e.log ? `\n${String(e.log).slice(-1500)}` : '')
      j.status = 'failed'; j.step = null; j.error = e.visitor || 'We could not make this view just now. Your credit is back.'; refund(j.acct)
    } finally { save(j); current = null; setImmediate(pump) }
  }
  const lineProgress = (j, n) => { let part = 0, within = 0
    return (l) => {
      let m
      if ((m = /^(PANO|CAMERA) /.exec(l))) { within = 0 }
      else if ((m = /^FACE (\d+) 6$/.exec(l))) within = Number(m[1]) / 6
      else if ((m = /Sample (\d+)\/(\d+)/.exec(l))) within = Number(m[1]) / Number(m[2])
      else if ((m = /^RENDERED /.exec(l))) { part++; within = 0 }
      j.progress = +(0.12 + 0.83 * Math.min(1, (part + within) / Math.max(1, n))).toFixed(3)
    } }

  // Engine A: a 360 view of each part, from eye height at a good spot (render.py stand)
  async function panos(j, prep) {
    const dir = dirOf(j), P = PANO(), req = { kind: 'pano', engine: P.engine, samples: P.samples, width: P.width, quality: P.quality, rooms: prep.parts.map((p) => p.label), pieces: prep.pieces, out: dir }
    fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'req.json'), JSON.stringify(req))
    const t = Date.now()
    await runBlender(RENDER_PY, [prep.glb, prep.glbMeta, path.join(dir, 'req.json')], lineProgress(j, prep.parts.length), 20 * 60_000, blender)
    const done = JSON.parse(fs.readFileSync(path.join(dir, 'done.json'), 'utf8'))
    j.seconds = Math.round((Date.now() - t) / 100) / 10; j.settings = { engine: P.engine, samples: P.samples, width: P.width }
    fs.rmSync(path.join(dir, 'req.json'), { force: true })   // (it names the 3D's own rooms)
    return done.images.map((x) => { const p = prep.parts.find((q) => q.label === x.label); return p ? { room: p.id, name: p.name, kind: 'pano', file: `${slugOf(p.id)}.jpg`, src: x.file, at: x.at, eye: x.eye, face: x.face } : null })
      .filter(Boolean).map((v) => { fs.renameSync(path.join(dir, v.src), path.join(dir, v.file)); const { src: _s, ...rest } = v; return rest })
  }
  // Engine B: our own still of each part, the image model's picture of it, Claude's instructions and check
  async function stills(j, prep) {
    const dir = dirOf(j), req = { kind: 'rooms', engine: STILL.engine, samples: STILL.samples, size: STILL.size, view: true, rooms: prep.parts.map((p) => p.label), pieces: prep.pieces, out: path.join(dir, 'still') }
    fs.mkdirSync(req.out, { recursive: true }); fs.writeFileSync(path.join(dir, 'req.json'), JSON.stringify(req))
    const t = Date.now()
    await runBlender(RENDER_PY, [prep.glb, prep.glbMeta, path.join(dir, 'req.json')], lineProgress(j, prep.parts.length * 2), 10 * 60_000, blender)
    fs.rmSync(path.join(dir, 'req.json'), { force: true })
    const done = JSON.parse(fs.readFileSync(path.join(req.out, 'done.json'), 'utf8')), P = image(), out = []
    j.provider = P.name; j.claude = { calls: 0, in: 0, out: 0 }
    const tally = (u) => { if (!u) return; j.claude.calls++; j.claude.in += u.input_tokens || 0; j.claude.out += u.output_tokens || 0 }
    for (const [k, p] of prep.parts.entries()) {
      const shot = done.images.find((x) => x.label === p.label); if (!shot) continue
      const still = fs.readFileSync(path.join(req.out, shot.file)), holds = prep.holds.filter((h) => h.room === p.name)
      j.step = 'Making it real'; j.progress = +(0.12 + 0.83 * ((prep.parts.length + k) / (prep.parts.length * 2))).toFixed(3); save(j)
      const brief = await look.instructions({ still, room: p, holds }); tally(brief.usage)
      let picture = null, verdict = null
      for (let attempt = 0; attempt < 2 && !picture; attempt++) {
        const made = await P.render({ still, prompt: brief.prompt + (verdict && verdict.problems.length ? `\nThe last picture was refused for: ${verdict.problems.join('; ')}. Keep the room exactly as in the input.` : ''), size: STILL.size, blender, grade: GRADE_PY })
        j.step = 'Checking it matches your design'
        verdict = await look.check({ still, image: made.image, room: p, holds, keep: brief.keep, mock: !!made.mock }); tally(verdict.usage)
        if (verdict.ok) picture = made
        else log.warn(`[v4 external] render ${j.id}: ${p.label} refused: ${verdict.problems.join('; ')}`)
      }
      if (!picture) continue
      const file = `${slugOf(p.id)}.jpg`; fs.writeFileSync(path.join(dir, file), picture.image)
      out.push({ room: p.id, name: p.name, kind: 'still', file, mock: !!picture.mock, checked: verdict.by })
    }
    j.seconds = Math.round((Date.now() - t) / 100) / 10
    if (!out.length) throw Object.assign(new Error('every picture refused'), { visitor: 'The picture did not match your design closely enough, so we did not use it. Your credit is back.' })
    return out
  }

  // ---- what a visitor sees: their credits, their renders under way, their views of this home with the arrows between them
  const homeKey = (s) => `${String(s.society || '').slice(0, 48)}/${String(s.layout || '').slice(0, 24)}${s.flip === true ? '/flip' : ''}`
  const pub = (j) => ({ id: j.id, room: j.room, name: j.name, engine: j.engine, status: j.status, step: j.step || null, progress: j.progress || 0, place: place(j), error: j.error || null })
  function state(acct, s) {
    const home = homeKey(s)
    const mine = [...jobs.values()].filter((j) => j.acct === acct).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    const here = mine.filter((j) => j.home === home)
    // the newest view of each room of this home; a view's arrows go to those of the rooms its doors lead to
    const views = new Map()
    for (const j of here.filter((x) => x.status === 'done')) for (const [k, v] of (j.views || []).entries()) if (!views.has(v.room)) views.set(v.room, { ...v, job: j, id: `${j.id}-${k}` })
    const ids = new Map([...views].map(([room, v]) => [room, v.id]))
    const geo = here.find((j) => j.geo)?.geo || []
    const list = [...views.values()].map((v) => ({ id: v.id, room: v.room, name: v.name, kind: v.kind, src: `/api/renders/${v.job.id}/${v.room}`, made: String(v.job.done || '').slice(0, 10), engine: v.job.engine,
      ...(v.kind === 'pano' ? { face: v.face, links: arrowsOf(geo, v, ids).map(({ d: _d, room: _r, ...a }) => a) } : { mock: !!v.mock }) }))
    return { credits: left(acct), start: credits, engine: engine(), jobs: here.filter((j) => j.status !== 'done').slice(0, 12).map(pub), views: list }
  }
  return {
    /** A visitor's credits, renders under way and views of the home s ({ society, layout, flip }). */
    state,
    /** A room's view asked for (one credit), or the same view found made or under way (none). { job } or { error, status }. */
    ask(acct, s, room) {
      const home = homeKey(s), design = sha([home, s.uses || {}, s.layouts || {}, s.looks || {}, s.answers || {}, room, engine()])
      const same = [...jobs.values()].find((j) => j.acct === acct && j.design === design && j.status !== 'failed')
      if (same) return { job: pub(same), again: true }
      if ([...jobs.values()].filter((j) => j.acct === acct && (j.status === 'queued' || j.status === 'working')).length >= 3) return { status: 429, error: 'Three views are on their way already. Ask for the next once one is ready.' }
      if (!spend(acct)) return { status: 402, error: `You have used your ${credits} room views. Talk to a designer to see more of your home made real.`, credits: 0 }
      const j = { id: randomBytes(8).toString('hex'), acct, home, design, room, name: s.roomName || null, engine: engine(), state: s, status: 'queued', progress: 0, at: new Date().toISOString() }
      jobs.set(j.id, j); queue.push(j); save(j); setImmediate(pump)
      return { job: pub(j) }
    },
    /** A view's picture (a job's view of one room), for the account that asked for it only: its file, or null. */
    file(acct, id, room) {
      const j = /^[0-9a-f]{16}$/.test(id) && jobs.get(id); if (!j || j.acct !== acct || j.status !== 'done') return null
      const v = (j.views || []).find((x) => x.room === room); return v ? path.join(dirOf(j), v.file) : null
    },
    credits: left,
    stats: () => ({ engine: engine(), queued: queue.length, working: current ? current.id : null, made, failed, accounts: Object.keys(ledger().accounts).length }),
    /** Every view and credit of an account taken away (the tests: what they made). */
    forget(acct) { for (const [id, j] of jobs) if (j.acct === acct) jobs.delete(id); fs.rmSync(path.join(root, acct), { recursive: true, force: true }); delete ledger().accounts[acct]; write() },
    idle: () => !current && !queue.length,
  }
}
