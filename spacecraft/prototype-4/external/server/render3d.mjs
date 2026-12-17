// SpaceCraft v4 for visitors: each home in 3D as SpaceCraft v3 draws it. v3's 3D view (its models, units, floors,
// doors, windows, curtains, ceilings, finishes and light) needs v3's whole catalogue, which never goes to a visitor. So
// v3 draws it here: its own canvas page (prototype-3/editor.html) in a headless Chrome on this machine, served to that
// Chrome only from a private loopback server, opens the visitor's home, paints their looks, builds its 3D and packs the
// scene (server/bake-page.js). A visitor's browser gets that packed scene and nothing else of v3: no catalogue, no code,
// no price. Its viewer (web/house3d.js) lights it and walks it as v3 does.
//
// One Chrome, one page, one home at a time; each scene kept on disk by what it is made of (the home, its looks, v3's
// 3D code), so the same home is drawn once. createRenderer() -> { bake(key, job), file(key), picture(key), stats, close }
import { CATALOGUE } from './catalogue-pick.mjs'   // first: V2's catalogue or V1's (PD, 15 Nov 2026)
import http from 'node:http'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliCompressSync, gzipSync, constants as Z } from 'node:zlib'
import { launch, hasChrome } from '../../../../tools/release/chrome.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const V3 = path.resolve(HERE, '../../../prototype-3')
const BAKE = path.join(HERE, 'bake-page.js')
const STATIC = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif', '.woff2': 'font/woff2', '.ttf': 'font/ttf' }
// what decides how a scene looks besides the home: v3's 3D code and the catalogue it draws from. A change to any of them
// draws every home again
const DRAWS = ['js/view3d.js', 'js/real3d.js', 'js/look3d.js', 'js/light3d.js', 'js/fronts3d.js', 'js/walk3d.js', 'js/modular.js', 'js/hl_catalogue.js', 'js/hl_complete.js',
  'js/kitchen_styles.js', 'js/room_finish.js', 'js/editor.js', 'js/homes.js', 'js/floors.js', 'data/hl_catalogue.js', ...(CATALOGUE === 'v2' ? ['data/v2/hl_catalogue.js'] : [])]   // (V2's whole catalogue where v4 is on it: server/catalogue-pick.mjs)
export const drawsStamp = () => createHash('sha256').update(DRAWS.map((f) => { try { return `${f}:${statSync(path.join(V3, f)).mtimeMs}` } catch { return f } }).join('|') + readFileSync(BAKE, 'utf8')).digest('hex').slice(0, 12)

/** The scene's rooms for a browser: names: canvas name -> { id, name, type } (public). A room the visitor's plan does
 *  not name (a leftover strip) keeps its place, unnamed: the walk needs its floor. cuts: a villa floor's opening over the
 *  stairs below (feet, on the canvas), where its slab is cut and nobody walks; stairs: the walking line up a staircase
 *  on this floor ([x, y, height], feet), which the walk climbs. */
export function publicMeta(meta, names, bytes) {
  const n = (v) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : 0)
  const L = meta.looks, looks = L && Array.isArray(L.mods) ? { toks: L.toks, finishes: L.finishes, styles: L.styles, walls: L.walls || {},
    mods: L.mods.map((m) => (m ? { fam: m.fam, part: /^[a-z]{0,12}$/i.test(m.part) ? m.part : '', room: (names[m.room] || {}).id || null } : null)) } : null
  return { v: 1, bytes, looks, centre: meta.centre, wallH: meta.wallH, wallT: meta.wallT, cuts: (meta.cuts || []).slice(0, 8).map((q) => ({ x: n(q.x), y: n(q.y), w: n(q.w), h: n(q.h) })),
    stairs: (meta.stairs || []).slice(0, 4).map((s) => ({ path: (s.path || []).slice(0, 48).map((p) => [n(p[0]), n(p[1]), n(p[2])]) })),
    rooms: meta.rooms.map((r) => { const n = names[r.label] || {}
      return { id: n.id || null, name: n.name || null, type: n.type || null, level: Number.isInteger(n.level) ? n.level : 0, space: Number.isInteger(n.space) ? n.space : null, rtype: /^[a-z]{2,20}$/i.test(r.rtype) ? r.rtype : '', x: r.x, y: r.y, w: r.w, h: r.h,
        ops: r.ops.map((o) => ({ side: o.side, c: o.c, w: o.w, type: o.type === 'window' ? 'window' : 'door', slide: !!o.slide, open: !!o.open, passage: !!o.passage })) } }) }
}

/** The key a scene is kept by: the home as designed (its plan and design, and a villa floor's stair below it), the looks
 *  painted on it, v3's 3D code. */
// a room's and a unit's ids (rid, uid) are new each time SpaceCraft designs: left out, the same home has the same key
// after a restart, and its drawing on disk is found
const STEADY = (k, v) => (k === 'rid' || k === 'uid' ? undefined : v)
export function sceneKey(home, looks, stamp = drawsStamp()) {
  return createHash('sha256').update(JSON.stringify([home && home.plan, home && home.design, (home && home.floors) || null, looks || null, stamp], STEADY)).digest('hex').slice(0, 32)
}

// kept on this Mac outside the repo, across restarts (a temporary folder was emptied by the system now and then, and the
// first drafts made ahead are drawn there: server/firstcuts.mjs)
export function createRenderer({ dir = process.env.SC4X_SCENES || path.join(homedir(), '.protos', 'spacecraft-visitors', 'scenes'), picture = [1280, 800], timeoutMs = 150_000, keep = 400 } = {}) {
  mkdirSync(dir, { recursive: true })
  const homes = new Map()                        // home id -> its record, for v3's page to open (GET /api/homes/<id>)
  const queue = [], waiting = new Map()          // key -> promise of a bake under way
  const pinned = new Set()                       // scenes kept whatever their age: the first drafts' (server/firstcuts.mjs)
  let server = null, base = null, made = 0, failed = 0, lastError = null
  // two Chromes (PD, 21 Nov 2026: the changes "happen very rapidly"): the first draws whatever is waiting, a visitor's home
  // first; the second only a visitor's, so a visitor never waits behind a draft drawn ahead that is under way
  const lanes = [{ n: 0, page: null, booting: null, busy: false, visitors: false }, { n: 1, page: null, booting: null, busy: false, visitors: true }]
  const fileOf = (key, ext) => path.join(dir, `${key}.${ext}`)

  // ---- the loopback server v3's page is opened from: its own files, the homes being drawn, nothing written
  function serve() {
    server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x'), p = decodeURIComponent(u.pathname)
      const json = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
      if (p.startsWith('/api/')) {
        const hm = p.match(/^\/api\/homes\/([a-z0-9-]{1,80})$/)
        if (req.method === 'GET' && hm) return homes.has(hm[1]) ? json(200, homes.get(hm[1])) : json(404, {})
        if (req.method === 'GET' && (p === '/api/homes' || p === '/api/plans')) return json(200, [])
        return req.method === 'GET' ? json(404, {}) : json(200, { ok: true })   // a save, a log: taken and dropped
      }
      const f = path.join(V3, p), ext = path.extname(f)
      if (req.method !== 'GET' || !f.startsWith(V3 + path.sep) || !STATIC[ext] || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end() }
      res.writeHead(200, { 'content-type': STATIC[ext], 'cache-control': 'max-age=600' }); res.end(readFileSync(f))
    }).listen(0, '127.0.0.1')
    server.unref()
    return new Promise((r) => server.once('listening', () => { base = `http://127.0.0.1:${server.address().port}`; r() }))
  }
  async function boot(L) {
    if (L.page) return
    if (!hasChrome()) throw new Error('3D needs Google Chrome on this machine')
    if (!server) await serve()
    const profile = path.join(tmpdir(), `sc4x-render-chrome-${process.pid}-${L.n}`)
    L.page = await launch({ profile, width: picture[0], height: picture[1] })
    // a ledger nobody answers: v3 never reaches Homebook from here
    await L.page.go(`${base}/editor.html?ledger=${encodeURIComponent('http://127.0.0.1:9')}&catalogue=${CATALOGUE}`, { timeoutMs: 90_000 })   // v3's page on the catalogue v4 designs on
    const ok = await L.page.until('window.HL_READY && window.SKUS_READY ? true : false', { timeoutMs: 90_000 })
    if (!ok) throw new Error(`v3 did not open: ${L.page.errors.slice(0, 2).join(' | ')}`)
    await L.page.eval('Promise.all([window.HL_READY, window.SKUS_READY]).then(() => true)')
    await L.page.eval(readFileSync(BAKE, 'utf8') + '; true')
  }
  async function restart(L) { try { await L.page?.close() } catch {} L.page = null; L.booting = null }
  const ready = (L) => (L.booting ||= boot(L).catch((e) => { L.booting = null; throw e }))

  async function run(item, L) {
    const { key, job } = item, page = () => L.page
    await ready(L)
    if (item.model) {   // a catalogue model's picture (a preset's photo): no home to open
      const b64 = await page().eval(`SC4X_MODEL_PICTURE(${JSON.stringify({ glb: job.glb, size: job.size || [640, 480] })})`, { timeoutMs })
      if (!b64) throw new Error('the picture came back empty')
      const f = fileOf(key, 'webp'), tmp = fileOf(key, `tmp${process.pid}`); writeFileSync(tmp, Buffer.from(b64, 'base64')); renameSync(tmp, f)
      return f
    }
    const id = `sc4x-${key.replace(/^glb:/, "g").slice(0, 16)}`
    homes.set(id, { ...job.home, id })
    if (item.glb) {   // a home for a render: its 3D as one GLB (server/renders.mjs takes it to Blender)
      const key = item.key.slice(4)
      try {
        const skus = [...new Set((((job.home || {}).design || {}).skus || []).map((x) => x && (x.id || x.skuId || x.sku)).filter(Boolean))]
        const out = await page().eval(`SC4X_GLB(${JSON.stringify({ id, looks: job.looks || null, walls: job.walls || null, skus })})`, { timeoutMs })   // (walls: the whole-home look's, server.mjs homeGlb)
        const bin = Buffer.from(out.glb, 'base64'); if (bin.length < 20 || bin.toString('latin1', 0, 4) !== 'glTF') throw new Error('the GLB came back empty')
        const tmp = fileOf(key, `tmp${process.pid}`); writeFileSync(tmp, bin); renameSync(tmp, fileOf(key, 'glb'))
        writeFileSync(fileOf(key, 'glb.json'), JSON.stringify({ ...out.meta, bytes: bin.length, at: new Date().toISOString() }))
        return { glb: fileOf(key, 'glb'), meta: out.meta }
      } catch (e) { await restart(L); throw e } finally { homes.delete(id) }
    }
    try {
      const out = await page().eval(`SC4X_BAKE(${JSON.stringify({ id, looks: job.looks || null, styles: job.styles || null, salt: job.salt || '', picture })})`, { timeoutMs })
      const bin = Buffer.from(out.pack, 'base64')
      if (bin.length < 16 || bin.toString('latin1', 0, 4) !== 'SC4X') throw new Error('the scene came back empty')
      const tmp = fileOf(key, `tmp${process.pid}`)
      writeFileSync(tmp, bin); renameSync(tmp, fileOf(key, 'bin'))
      writeFileSync(fileOf(key, 'br'), brotliCompressSync(bin, { params: { [Z.BROTLI_PARAM_QUALITY]: 6, [Z.BROTLI_PARAM_SIZE_HINT]: bin.length } }))
      writeFileSync(fileOf(key, 'gz'), gzipSync(bin, { level: 6 }))
      if (out.picture) writeFileSync(fileOf(key, 'webp'), Buffer.from(out.picture, 'base64'))
      // each finish's picture once, by its token, shared by every home (the browser keeps it): server.mjs serves /api/finish
      const L = out.meta.looks; if (L && L.finishes) { mkdirSync(path.join(dir, 'fin'), { recursive: true })
        for (const [t, f] of Object.entries(L.finishes)) { if (f.img && /^[0-9a-f]{16}$/.test(t)) { const ff = path.join(dir, 'fin', `${t}.webp`); if (!existsSync(ff)) writeFileSync(ff, Buffer.from(f.img, 'base64')) } f.img = !!f.img } }
      writeFileSync(fileOf(key, 'json'), JSON.stringify({ ...out.meta, bytes: bin.length, at: new Date().toISOString() }))
      writeFileSync(fileOf(key, 'pub.json'), JSON.stringify(publicMeta(out.meta, job.names || {}, bin.length)))
      made++
      tidy()
      return meta(key)
    } catch (e) {
      // where it stood, if the page still answers; then a fresh Chrome, and the home once more
      const step = await page()?.eval('window.SC4X_STEP || null', { timeoutMs: 3000 }).catch(() => null)
      failed++; lastError = `${String(e.message || e).slice(0, 160)}${step ? ` (at ${step})` : ''}`
      await restart(L)
      if (!item.again) { item.again = true; homes.delete(id); return run(item, L) }
      throw Object.assign(new Error(lastError), { cause: e })
    } finally { homes.delete(id) }
  }
  // a visitor's home first; one drawn ahead (low) only when no visitor's is waiting
  function next() {
    for (const L of lanes) {
      if (L.busy || !queue.length) continue
      // a visitor's home first; then a layout a visitor has looked at, drawn ahead ('pre'); the first lane then the drafts
      let i = queue.findIndex((q) => !q.low)
      if (i < 0) i = queue.findIndex((q) => q.low === 'pre')
      if (i < 0) { if (L.visitors) continue; i = 0 }
      const item = queue.splice(i, 1)[0]; L.busy = true
      ;(async () => { try { item.resolve(await run(item, L)) } catch (e) { item.reject(e) } finally { L.busy = false; waiting.delete(item.key); setImmediate(next) } })()
    }
  }
  // the oldest scenes go once there are more than `keep`
  function tidy() {
    try {
      const keys = readdirSync(dir).filter((f) => f.endsWith('.json') && !f.endsWith('.pub.json')).map((f) => ({ k: f.slice(0, -5), t: statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => b.t - a.t)
      for (const { k } of keys.filter((x) => !pinned.has(x.k)).slice(keep)) for (const ext of ['bin', 'br', 'gz', 'webp', 'json', 'pub.json']) rmSync(fileOf(k, ext), { force: true })
    } catch {}
  }
  const has = (key) => existsSync(fileOf(key, 'pub.json')) && existsSync(fileOf(key, 'bin'))
  function meta(key) { try { return JSON.parse(readFileSync(fileOf(key, 'json'), 'utf8')) } catch { return null } }

  return {
    /** The scene for a home (job: { home: v3's home record, looks }), drawn now or found: its meta. low: drawn ahead, after
        every visitor's (a visitor asking for it then lifts it). */
    bake(key, job, { low = false } = {}) {
      if (has(key)) return Promise.resolve(meta(key))
      if (waiting.has(key)) { if (!low) { const q = queue.find((x) => x.key === key); if (q) q.low = false } return waiting.get(key) }
      const p = new Promise((resolve, reject) => { queue.push({ key, job, low, resolve, reject }); next() })
      waiting.set(key, p); p.catch(() => {})
      return p
    },
    has,
    meta,
    /** A home's 3D as one GLB for a render (job: { home, looks }), made now or found: { glb: its file, meta }. Behind every
        visitor's scene, as a draft is. */
    glb(key, job) {
      if (existsSync(fileOf(key, 'glb')) && existsSync(fileOf(key, 'glb.json'))) return Promise.resolve({ glb: fileOf(key, 'glb'), meta: JSON.parse(readFileSync(fileOf(key, 'glb.json'), 'utf8')) })
      const k = `glb:${key}`; if (waiting.has(k)) return waiting.get(k)
      const p = new Promise((resolve, reject) => { queue.push({ key: k, job, glb: true, low: 'pre', resolve, reject }); next() })
      waiting.set(k, p); p.catch(() => {})
      return p
    },
    /** A finish's picture, by its token: the file, or null. */
    finish(tok) { const f = /^[0-9a-f]{16}$/.test(tok) ? path.join(dir, 'fin', `${tok}.webp`) : null; return f && existsSync(f) ? f : null },
    /** A catalogue model's picture (a preset's photo for a visitor), drawn once and kept: the file. */
    modelPicture(code, glb) {
      const key = `model-${createHash('sha256').update(`${code}:${glb.length}:${glb.slice(0, 256)}:${glb.slice(-256)}:${drawsStamp()}`).digest('hex').slice(0, 24)}`
      if (existsSync(fileOf(key, 'webp'))) return Promise.resolve(fileOf(key, 'webp'))
      if (waiting.has(key)) return waiting.get(key)
      const p = new Promise((resolve, reject) => { queue.push({ key, job: { glb }, model: true, resolve, reject }); next() })
      waiting.set(key, p); p.catch(() => {})
      return p
    },
    /** What a browser may know of the scene: each room by its public id and name (the canvas's own names never), where
        it is and its doors and windows, the home's middle and its size. */
    pub: (key) => { try { return JSON.parse(readFileSync(fileOf(key, 'pub.json'), 'utf8')) } catch { return null } },
    waiting: (key) => waiting.get(key) || null,
    /** The packed scene's file, compressed as the browser takes it ('br', 'gz' or 'bin'). */
    file: (key, enc = 'bin') => (has(key) && existsSync(fileOf(key, enc)) ? fileOf(key, enc) : null),
    picture: (key) => (existsSync(fileOf(key, 'webp')) ? fileOf(key, 'webp') : null),
    warm: () => ready(lanes[0]).then(() => ready(lanes[1])).then(() => true),
    stats: () => ({ queued: queue.length, visitors: queue.filter((q) => !q.low).length, busy: lanes.filter((L) => L.busy).length, made, failed, lastError, up: lanes.some((L) => !!L.page) }),
    /** Scenes kept however many newer ones there are (a first draft's), or let go again. */
    pin: (keys) => { for (const k of keys) if (k) pinned.add(k) },
    unpin: (keys) => { for (const k of keys) pinned.delete(k) },
    async close() { queue.splice(0).forEach((q) => q.reject(new Error('closed'))); await Promise.all(lanes.map(restart)); server?.close() },
  }
}
