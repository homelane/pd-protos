// Every society a visitor can look for: the directory (data/directory.json, made by scripts/directory.mjs from the plan
// corpus) with the open ones (checked layouts in societies/) marked and first. A society not open yet still has its
// page: what we know of it, a home like theirs to open now (an open society's layout with as many bedrooms), and a way
// to ask for it, counted on this Mac (~/.protos/spacecraft-visitors/asks.json) so the most asked for are drawn first.
// No contact details are asked for or kept.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as Soc from './societies.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const FILE = process.env.SC4X_DIRECTORY || path.resolve(HERE, '../data/directory.json')
const ASKS = process.env.SC4X_ASKS || path.join(homedir(), '.protos', 'spacecraft-visitors', 'asks.json')
// the builder's photograph of each society (scripts/photos.mjs, npm run photos): kept on this Mac, not in git
const PHOTOS = process.env.SC4X_PHOTOS || path.resolve(HERE, '../data/photos')

let cache = null
function rows() {
  const m = existsSync(FILE) ? statSync(FILE).mtimeMs : 0
  if (cache && cache.m === m) return cache.list
  const list = m ? JSON.parse(readFileSync(FILE, 'utf8')).societies : []
  cache = { m, list }
  return list
}
/** The file of a society's photo, or null: a name the server makes, never a path from the request. */
export function photoFile(slug) {
  if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(String(slug))) return null
  const f = path.join(PHOTOS, `${slug}.jpg`)
  return existsSync(f) ? f : null
}
const near = (a, b) => a.toLowerCase().replace(/^prestige\s+/, '').replace(/[^a-z0-9]/g, '') === b.toLowerCase().replace(/^prestige\s+/, '').replace(/[^a-z0-9]/g, '')

/** Every society, open first: { slug, name, township, builder, city, locality, area, zone, kind, forms, bhk, homes, acres,
 *  possession, status, open, layouts, photo }. picture(slug) says whether an open one has its 3D picture drawn; photo,
 *  whether it has the builder's photograph. */
export function list(picture = () => false) {
  const open = Soc.publicList()
  const out = []
  for (const s of open) {
    const d = rows().find((r) => r.slug === s.slug || near(r.name, s.name)) || {}
    out.push({ ...d, slug: s.slug, name: s.name, township: s.township || d.township || null, builder: d.builder || null, city: s.city || d.city, locality: s.locality || d.locality,
      area: d.area || s.locality, zone: d.zone || null, kind: s.kind || d.kind, bhk: s.bhk, homes: s.homes || d.homes || null, open: true, layouts: s.layouts, picture: picture(s.slug), photo: !!photoFile(s.slug), plans: undefined })
  }
  const opened = out.length   // a directory row the open ones already stand for (by slug, or the same name in the same city and kind)
  for (const r of rows()) if (!out.slice(0, opened).some((o) => o.slug === r.slug || (near(o.name, r.name) && o.city === r.city))) out.push({ ...r, open: false, layouts: 0, photo: !!photoFile(r.slug), plans: undefined })
  return out
}
/** One society not open yet, as its page shows it; null when there is no such society. */
export function closedSociety(slug) {
  const r = rows().find((x) => x.slug === slug)
  if (!r || Soc.publicList().some((s) => s.slug === slug || near(s.name, r.name))) return null
  return { ...r, plans: undefined, open: false, towers: [], layouts: [], asks: asksOf(slug), photo: !!photoFile(slug) }
}

/** A home like theirs, to open now: an open layout with as many bedrooms (else the nearest), villas for a villa. */
export function similar(bhk, kind) {
  const all = Soc.publicList().flatMap((s) => Soc.publicSociety(s.slug).layouts.map((l) => ({ s, l })))
  if (!all.length) return null
  const score = ({ s, l }) => Math.abs(l.bhk - bhk) * 10 + ((s.kind === 'villas') !== (kind === 'villas') ? 15 : 0)
  const best = all.sort((a, b) => score(a) - score(b) || a.l.carpetSqft - b.l.carpetSqft)[0]
  return { society: best.s.slug, name: best.s.name, layout: best.l.id, layoutName: best.l.name, bhk: best.l.bhk, carpetSqft: best.l.carpetSqft, kind: best.s.kind }
}

// ---------------------------------------------------------------- asks: how many visitors want a society opened
function readAsks() { try { return JSON.parse(readFileSync(ASKS, 'utf8')) } catch { return {} } }
export const asksOf = (slug) => readAsks()[slug]?.count || 0
export function ask(slug) {
  if (!rows().some((r) => r.slug === slug)) throw Object.assign(new Error('No such society.'), { status: 404 })
  const all = readAsks(), was = all[slug] || { count: 0 }
  all[slug] = { count: was.count + 1, last: new Date().toISOString().slice(0, 10) }
  mkdirSync(path.dirname(ASKS), { recursive: true, mode: 0o700 })
  writeFileSync(ASKS, JSON.stringify(all, null, 1))
  return all[slug].count
}
/** For /admin: the societies asked for, most first, with what the corpus has to trace them from. */
export const asked = () => Object.entries(readAsks()).map(([slug, a]) => { const r = rows().find((x) => x.slug === slug) || {}; return { slug, name: r.name || slug, city: r.city || null, count: a.count, last: a.last, plans: r.plans || 0 } }).sort((a, b) => b.count - a.count)
