// A first draft of every public home, made ahead (PD, 14 Nov 2026: "Why don't you have the first draft design already
// prebuilt, and why doesn't the modification happen on top of that? ... when we are first opening the 2D and the 3D, it
// doesn't take too much time to load"). Each checked layout, the right way round and flipped, designed as a visitor first
// opens it (the default answers and colour story, no room changed) and drawn in 3D by v3, kept here on this Mac, so the
// home opens at once. What a visitor changes then is designed on it: its rooms' layouts go with every change.
//
// A draft keeps the rules it was made with. Once the server runs other code (v3's canvas, the engine, the catalogue or this
// server's design code changed, and the server started again: it designs and draws with the code it started with), or the
// society's plan changed, it is out of date: a visitor still gets it at once, and it is made again in the background, the
// homes opened most first, one at a time (PD, 14 Nov 2026: "Old draft, remade quietly").
//
// Here: where they are kept and what makes one out of date. The making is the server's (server/server.mjs).
import './catalogue-pick.mjs'   // first: V2's catalogue or V1's, before anything reads one (PD, 15 Nov 2026)
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../../..')                       // SpaceCraft Alterego
export const DIR = process.env.SC4X_FIRST_CUTS || path.join(homedir(), '.protos', 'spacecraft-visitors', 'first-cuts')

// what designs and draws a home: v3's canvas and rules, the catalogue, the engine and v5's public flow it runs in, and
// this server's design code. A file's size and time, not its words, read once: as the server started
const MAKERS = [['prototype-3/js', /\.js$/], ['prototype-3/data', /^hl_catalogue\.js$/], ['engine', /\.(c|m)?js$/], ['prototype-5/server', /\.mjs$/],
  ['prototype-5/server/public', /\.mjs$/], ['prototype-4/external/server', /^(server|brief|societies|stairs|render3d|bake-page)\.(mjs|js)$/]]
let stamp = null
export function makerStamp() {
  if (stamp) return stamp
  const h = createHash('sha256')
  for (const [dir, re] of MAKERS) {
    let names = []; try { names = readdirSync(path.join(ROOT, dir)).filter((f) => re.test(f)).sort() } catch {}
    for (const f of names) { try { const s = statSync(path.join(ROOT, dir, f)); h.update(`${dir}/${f}:${s.size}:${s.mtimeMs}|`) } catch {} }
  }
  stamp = h.digest('hex').slice(0, 16)
  return stamp
}
/** What of the society's own file shapes this layout's design: its plan (and floors), the names its sheet gives. */
export const planStamp = (info) => createHash('sha256').update(JSON.stringify([info.plan, info.names, info.floors])).digest('hex').slice(0, 16)

const fileOf = (slug, id, flip) => path.join(DIR, slug, `${id}${flip ? '.flip' : ''}.json`)
/** A layout's first draft as kept, or null: { stamp, plan, made, out, scenes, r }. */
export function read(slug, id, flip) {
  try { return JSON.parse(readFileSync(fileOf(slug, id, flip), 'utf8')) } catch { return null }
}
export function write(slug, id, flip, cut) {
  const f = fileOf(slug, id, flip); mkdirSync(path.dirname(f), { recursive: true })
  const tmp = `${f}.${process.pid}.tmp`; writeFileSync(tmp, JSON.stringify(cut)); renameSync(tmp, f)
}
export const fresh = (cut, info) => !!cut && cut.stamp === makerStamp() && cut.plan === planStamp(info)
/** Every first draft kept: [{ slug, id, flip }]. */
export function all() {
  const out = []
  try { for (const slug of readdirSync(DIR)) for (const f of readdirSync(path.join(DIR, slug))) { const m = /^(.+?)(\.flip)?\.json$/.exec(f); if (m) out.push({ slug, id: m[1], flip: !!m[2] }) } } catch {}
  return out
}

// how often each home's first draft was opened: the most opened are made again first
const OPENS = path.join(DIR, 'opens.json')
let opens = null, opensDirty = false
const opensNow = () => (opens ||= (() => { try { return JSON.parse(readFileSync(OPENS, 'utf8')) } catch { return {} } })())
export const opened = (slug, id, flip) => { const k = `${slug}/${id}${flip ? '.flip' : ''}`; opensNow()[k] = (opensNow()[k] || 0) + 1; opensDirty = true }
export const opensOf = (slug, id, flip) => opensNow()[`${slug}/${id}${flip ? '.flip' : ''}`] || 0
setInterval(() => { if (!opensDirty) return; opensDirty = false; try { mkdirSync(DIR, { recursive: true }); writeFileSync(OPENS, JSON.stringify(opensNow())) } catch {} }, 30_000).unref()

/** A designed home kept for drawing it again (its scenes lost): Maps as lists. */
export const pack = (r) => ({ home: r.home || null, labels: r.labels ? [...r.labels] : null, design: r.design, tier: r.tier || null,
  floors: r.floors ? r.floors.map((f) => ({ ...f, labels: f.labels ? [...f.labels] : null })) : null })
export const unpack = (p) => ({ ...p, labels: p.labels ? new Map(p.labels) : null, floors: p.floors ? p.floors.map((f) => ({ ...f, labels: f.labels ? new Map(f.labels) : null })) : null })
export const exists = () => existsSync(DIR)
