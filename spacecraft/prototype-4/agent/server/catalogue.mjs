// The HomeLane catalogue, read straight from prototype-3's generated file so v4 and v3 can never disagree.
// The file is JS (window.HL_CATALOGUE = {...}) with base64 models; we keep only what an agent needs.
import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const CATALOGUE_FILE = process.env.SC4_CATALOGUE || path.resolve(HERE, '../../app/data/hl_catalogue.js')

let cache = null // { mtime, cat }

const slimUnit = (i) => ({
  code: i.code, name: i.name, room: i.room, group: i.group, role: i.role,
  w_mm: i.w_mm, d_mm: i.d_mm, h_mm: i.h_mm, mount_mm: i.mount_mm || 0,
  price: i.price, est_mrp: i.est_mrp,
  w_range: i.sizes?.w ? [i.sizes.w.min, i.sizes.w.max] : [i.w_mm, i.w_mm],
  w_cost: i.sizes?.at || [], // [[width_mm, est cost]] — price scales by cost(w) / est_mrp
  finish_cost: i.finishes?.cost || null, // est cost per finish at the built size
  base_finish: i.finishes?.base || null,
  materials: i.materials || '',
  unpriced: !!i.unpriced,
})

export function loadCatalogue() {
  const mtime = statSync(CATALOGUE_FILE).mtimeMs
  if (cache && cache.mtime === mtime) return cache.cat
  const sandbox = { window: {} }
  vm.runInNewContext(readFileSync(CATALOGUE_FILE, 'utf8'), sandbox, { timeout: 20000 })
  const raw = sandbox.window.HL_CATALOGUE
  if (!raw?.items) throw new Error(`No HL_CATALOGUE in ${CATALOGUE_FILE}`)
  const retired = new Set((raw.retired || []).map((r) => r.code || r))
  const units = raw.items.filter((i) => !retired.has(i.code)).map(slimUnit)
  const styles = (list, kind) => (list || []).map((s) => ({
    id: s.id, kind, name: s.name, description: s.description, moods: s.moods || [],
    base: s.base?.hex || null, shutter: s.shutter?.hex || s.shutter?.name || null,
  }))
  const cat = {
    name: raw.name, release: raw.release, generated: raw.generated,
    policy: raw.pricing_policy, units,
    // a unit by its code, or a code it had (19 Oct 2026: a family coded without its width, B2S-800 now B2S, the old code kept
    // as an alias)
    byCode: new Map([...raw.items.filter((i) => !retired.has(i.code)).flatMap((i, k) => (i.aliases || []).map((a) => [a, units[k]])), ...units.map((u) => [u.code, u])]),
    styles: [...styles(raw.kitchen_styles, 'kitchen'), ...styles(raw.wardrobe_styles, 'wardrobe'), ...styles(raw.tv_styles, 'tv')],
    furniture: (raw.furniture || []).map((f) => ({ code: f.code, name: f.name, category: f.category, price: f.price, live: f.live !== false })),
    appliances: (raw.appliances || []).map((a) => ({ code: a.code, name: a.name, role: a.role, price: a.price, live: a.live !== false })),
  }
  cache = { mtime, cat }
  return cat
}

/** Controlled vocabulary the agent resolves the customer's words against. */
export function vocabulary(cat = loadCatalogue()) {
  const set = (f) => [...new Set(cat.units.map(f).filter(Boolean))].sort()
  return { rooms: set((u) => u.room), groups: set((u) => u.group), finishes: [...new Set(cat.units.flatMap((u) => Object.keys(u.finish_cost || {})))].sort() }
}

/** Search live units. Words must all appear in code/name/role/group; filters are exact. */
export function searchUnits(cat, { q, room, group, role, max_price, max_width_mm, limit = 15 } = {}) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean)
  const hit = cat.units.filter((u) => {
    if (room && u.room.toLowerCase() !== room.toLowerCase()) return false
    if (group && u.group?.toLowerCase() !== group.toLowerCase()) return false
    if (role && u.role !== role) return false
    if (max_price && u.price > max_price) return false
    if (max_width_mm && u.w_range[0] > max_width_mm) return false
    const hay = `${u.code} ${u.name} ${u.role} ${u.group}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  })
  return { total: hit.length, units: hit.slice(0, limit) }
}

/** List price of a unit at a width and finish, scaled from the catalogue's own cost tables. */
export function unitPrice(u, w_mm = u.w_mm, finish = null) {
  let ratio = 1
  if (u.w_cost.length && u.est_mrp) {
    const pts = u.w_cost
    const exact = pts.find(([w]) => w === w_mm)
    let cost = exact?.[1]
    if (cost == null) {
      const lo = [...pts].reverse().find(([w]) => w < w_mm), hi = pts.find(([w]) => w > w_mm)
      if (lo && hi) cost = lo[1] + ((hi[1] - lo[1]) * (w_mm - lo[0])) / (hi[0] - lo[0])
      else cost = (lo || hi)[1]
    }
    ratio *= cost / u.est_mrp
  }
  if (finish && u.finish_cost?.[finish] && u.base_finish && u.finish_cost[u.base_finish]) ratio *= u.finish_cost[finish] / u.finish_cost[u.base_finish]
  return Math.round((u.price * ratio) / 10) * 10
}
