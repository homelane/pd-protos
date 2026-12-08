// What is trending in the home's city, as a factor in its first design (PD, 21 Nov 2026: "build a logic in the backend
// that takes the city of the apartment complex and applies the first design based on what's trending in the city ...
// That also becomes a factor which is used"). The trends are HomeLane's own closing quotes, by market, room and
// first-quote band (data/city-trends.json, from scripts/city-trends.sql): which shutter colours customers choose now (the
// last three months, against the three before) and which finish family (pre-lam, laminate, acrylic...) at each budget.
//
// Size still sets a home's tier and its themes (server/themes.mjs); the city weighs which of them it gets, and lays its
// trending shades in the home's own look:
//   - the theme: of its size's themes, each weighed by how near its kitchen and wardrobe shades are to what the city's
//     customers choose, picked by the home itself (so a society's homes still differ)
//   - the kitchen's base and tall units: one of the city's trending kitchen colours, in the finish family its customers
//     take at that budget where the library has it, weighted by share and rising (a colour climbing fast weighs more)
//   - each bedroom's wardrobe: the city's trending bedroom colours in turn, never the kitchen's, then the theme's own
// Never a white (PD's rule, no white in any first design), never glass, mirror or metal as a shutter. A market with fewer
// than minRooms rooms, or a city outside the markets, takes the national trend. The wall units, lofts, counter, TV wall,
// paint and pieces stay the theme's. A visitor's own picks always win (server/server.mjs v3Looks, pickedLooks).
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { libraryShades, shade, tierOf, themeById, bedroomWardrobes } from './themes.mjs'

const FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/city-trends.json')
let T = null
const trends = () => (T ||= JSON.parse(readFileSync(FILE, 'utf8')))
const NATIONAL = 'All markets'
const ROOMS = { kitchen: 'Kitchen', bedroom: 'Bedroom', living: 'Living' }
// a trend's finish family as the library names it (glass, mirror and metal fronts are never a trending shutter here)
const LIB_FAMILY = { Prelam: ['prelam'], Laminate: ['laminate'], Acrylic: ['acrylic', 'high-gloss'], PU: ['pu'], Membrane: ['membrane'], Veneer: ['veneer'] }
const SHUTTER = /^(prelam|laminate|acrylic|high-gloss|pu|membrane|veneer)$/

/** The market a city's homes are counted in ('Bengaluru', 'Mumbai MMR'...), or null for one outside them. */
export function marketOf(city) {
  const m = trends().cityToMarket, c = String(city || '').trim()
  return m[c] || Object.entries(m).find(([k]) => k.toLowerCase() === c.toLowerCase())?.[1] || null
}
/** A home's first-quote band, as the trends count it: by a stated budget, else by its size's tier. */
export function bandOf(info, budget) {
  const b = +budget || 0
  if (b > 0 && b < 1e8) return b < 800000 ? '0-8 L' : b < 1600000 ? '8-16 L' : '16 L+'
  const t = tierOf(info); return !t ? '8-16 L' : t.tier === 'functional' ? '0-8 L' : t.tier === 'classy' ? '16 L+' : '8-16 L'
}
const hexRgb = (hex) => { const n = parseInt(String(hex || '').slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255] }
/** Too pale for a first design: a white or near white (PD's rule), or, in a kitchen, lighter than the themes' medium
 *  tones (room: 'kitchen' or 'bedroom'). */
export function isWhite(hex, room = 'kitchen') {
  const [r, g, b] = hexRgb(hex).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn
  const sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0
  // (or any pale shade: the themes are all medium tones, PD 14 Nov 2026, and a pale cream over a theme's light wall units
  // read as a white kitchen, Irish Cream #d0cac1 on Eaton Park A2a, 21 Nov 2026; v4's tests hold wardrobes under it too)
  // A wardrobe may be a light warm shade (PD, 21 Nov 2026: "let Peanut into wardrobes": the sand pre-lam #d6c79e, lum 0.78,
  // two in five Bengaluru bedrooms), still never a white, an off-white or a pale grey; a kitchen keeps to medium tones
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  if (room === 'bedroom') return lum >= 0.8 || (lum > 0.7 && sat < 0.12)
  return lum >= 0.75 || (lum > 0.7 && sat < 0.12)
}
const dist = (a, b) => { const x = hexRgb(a), y = hexRgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }
// a trend's colour as a library shade: its own name (exactly, else as a whole word), in the families the city takes at
// that budget, most taken first; any shutter finish of that name after them
function shadeOf(name, families) {
  const esc = String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), exact = new RegExp(`^${esc}$`, 'i'), word = new RegExp(`\\b${esc}\\b`, 'i')
  const all = libraryShades().filter((f) => f && f.hex && !f.closed && SHUTTER.test(f.finish || '') && shade(f.code))
  const named = all.filter((f) => exact.test(String(f.name || '').trim())); const list = named.length ? named : all.filter((f) => word.test(f.name || ''))
  if (!list.length) return null
  // (sold in every city before one being run down, then the family the city takes)
  const rank = (f) => { const i = families.findIndex((fam) => (LIB_FAMILY[fam] || []).includes(f.finish)); return (f.availability === 'ending' ? 100 : 0) + (i < 0 ? 99 : i) }
  return list.slice().sort((a, b) => rank(a) - rank(b) || String(a.code).localeCompare(b.code))[0]
}

/** A room's trend in a market at a band: { market, basis ('city' | 'national'), families (most taken first),
 *  shades: [{ code, name, finish, hex, recent, before, weight }] } with whites and colours the library lacks left out. */
export function roomTrend(market, room, band) {
  const D = trends(), R = ROOMS[room] || room, mine = market && D.markets[market] && D.markets[market][R]
  const city = mine && mine.rooms >= (D.minRooms || 30), e = city ? mine : D.markets[NATIONAL][R]
  if (!e) return null
  const fam = (e.families && (e.families[band] || Object.values(e.families)[0])) || {}
  const families = Object.entries(fam).sort((a, b) => b[1] - a[1]).map(([k]) => k)
  const shades = []
  for (const [name, recent, before] of e.colours || []) {
    // (a shade with no colour in the library yet can't be drawn: left out until SKU Creator's library has it)
    const f = !/white/i.test(name) && shadeOf(name, families); if (!f || isWhite(f.hex, room) || shades.some((s) => s.code === f.code)) continue
    // share now, raised by its climb (up to double) or lowered by its fall (to half)
    const climb = Math.max(0.5, Math.min(2, 1 + (recent - before) / Math.max(before, 2)))
    shades.push({ code: f.code, name, finish: f.finish, hex: f.hex, recent, before, weight: Math.round(recent * climb * 100) / 100 })
  }
  return { market: city ? market : NATIONAL, basis: city ? 'city' : 'national', band, families, shades }
}

const hash = (key) => parseInt(createHash('sha256').update(String(key)).digest('hex').slice(0, 8), 16) / 0xffffffff
const keyOf = (info) => `${(info && info.society && (info.society.slug || info.society.name)) || ''}/${(info && info.layout && (info.layout.id || info.layout.name)) || ''}`
// one of a list by weight, the same for the same key
function weighted(list, w, key) {
  const tot = list.reduce((t, x) => t + Math.max(0, w(x)), 0); if (!list.length || tot <= 0) return list[0] || null
  let at = hash(key) * tot
  for (const x of list) { at -= Math.max(0, w(x)); if (at <= 0) return x }
  return list[list.length - 1]
}

/** The city's trend for a home (Soc.planOf's info): { city, market, band, kitchen, bedroom } (each a roomTrend), or null
 *  with no city. budget: the visitor's stated budget, if any. */
export function cityTrend(info, budget) {
  const city = info && info.society && info.society.city; if (!city) return null
  const market = marketOf(city), band = bandOf(info, budget)
  return { city, market: market || NATIONAL, band, kitchen: roomTrend(market, 'kitchen', band), bedroom: roomTrend(market, 'bedroom', band) }
}

/** The theme a home gets: one of its size's, each weighed by how near its kitchen base and first wardrobes are to the
 *  city's trending shades (the nearest twice as likely as one 60 colour steps further), picked by the home. Falls back to
 *  the size's own pick (server/themes.mjs homeTheme) with no city. */
export function trendTheme(info, budget) {
  const tr = cityTrend(info, budget), tier = tierOf(info); if (!tr || !tier) return null
  // (with no trending shade the library can draw, the size's own pick stands: the homes keep the themes they had)
  if (!((tr.kitchen && tr.kitchen.shades.length) || (tr.bedroom && tr.bedroom.shades.length))) return null
  const list = tier.themes.map(themeById).filter(Boolean); if (!list.length) return null
  const near = (code, shades) => { const s = shade(code); if (!s || !shades.length) return 120; return Math.min(...shades.slice(0, 4).map((x) => dist(s.hex, x.hex))) }
  const score = (t) => { const k = near(t.cabinets.base, tr.kitchen ? tr.kitchen.shades : []), w = bedroomWardrobes(t).slice(0, 2).map((x) => near(x.shutter, tr.bedroom ? tr.bedroom.shades : []))
    const d = (k + (w.length ? w.reduce((a, b) => a + b, 0) / w.length : 120)) / 2; return Math.pow(2, -d / 60) }
  return weighted(list, score, `theme:${keyOf(info)}`)
}

/** The home's own look by its city: { market, basis, band, kitchen: code | null, wardrobes: [codes], why } for the theme
 *  given: the city's kitchen shade and its bedrooms' shades in turn (the theme's own wardrobes fill past them).
 *  bedrooms: at most how many of the city's. */
export function trendLook(info, theme, bedrooms = 6, budget) {
  const tr = cityTrend(info, budget); if (!tr || !theme) return null
  // a kitchen's base never close to its uppers' colour (PD, 22 Nov 2026: "I don't know why this is not any colour combination"):
  // a trending base at least 0.2 apart in lightness from the theme's wall units, or the theme's own
  const L = (hex) => { const [r, g, b] = hexRgb(hex).map((v) => v / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  const up = theme.cabinets && shade(theme.cabinets.wall)
  const ks = (tr.kitchen ? tr.kitchen.shades : []).filter((x) => !up || !x.hex || Math.abs(L(x.hex) - L(up.hex)) >= 0.2), bs = tr.bedroom ? tr.bedroom.shades : []
  // the theme's own shade stays a choice, weighted by the rooms no drawable trending shade covers (a colour the library
  // can't draw yet counts there), so a trend shows about as often as the city's customers choose it, and the homes differ
  const THEME = { code: null, name: 'the theme\'s own' }, rest = (list) => Math.max(1, 100 - list.reduce((t, x) => t + x.recent, 0))
  const w = (x, list) => Math.sqrt(x.code ? x.weight : rest(list))   // (by the square root: the most chosen leads, the homes still differ)
  const k = weighted([...ks, THEME], (x) => w(x, ks), `kitchen:${keyOf(info)}`), kitchen = k && k.code ? k : null
  // each bedroom in turn: one of the city's colours not used yet (never the kitchen's), or the theme's own (null)
  const pool = bs.filter((x) => !kitchen || (x.code !== kitchen.code && x.name !== kitchen.name)), all = pool.slice(), order = []
  for (let i = 0; i < bedrooms; i++) { const x = weighted([...pool, THEME], (y) => w(y, all), `bed${i}:${keyOf(info)}`); order.push(x && x.code ? x : null); if (x && x.code) pool.splice(pool.indexOf(x), 1) }
  // (the theme's own wardrobes follow these, as server/server.mjs lays them)
  const wardrobes = order.map((x) => (x ? x.code : null))   // null: the theme's next wardrobe there
  const named = (x) => (x ? `${x.name} (${x.recent}% of rooms now, ${x.before}% before)` : 'the theme\'s own')
  const why = `${tr.city} (${tr.kitchen ? tr.kitchen.basis : 'national'} trend, ${tr.band}): kitchen ${named(kitchen)}; bedrooms ${order.map(named).join(', ')}`
  return { city: tr.city, market: tr.market, basis: tr.kitchen ? tr.kitchen.basis : 'national', band: tr.band, kitchen: kitchen ? kitchen.code : null, wardrobes, why }
}
