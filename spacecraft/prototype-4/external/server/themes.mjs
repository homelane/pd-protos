// The whole-home themes a visitor's home is laid in (PD, 14 Nov 2026, on a visitor's Avalon Park home: "the colours are
// still the same ... the laminate colour is the same in the kitchen and the bedrooms. All of this is looking not good right
// now ... we need to enhance the baseline version significantly"). They are v3's living and dining themes
// (prototype-3/js/living_themes.js, PD 9 to 12 Nov 2026: eight themes from Indian sources, each colour a shade of the
// finish library), read from that file, never copied: the kitchen's base, wall, tall units and lofts, each bedroom's
// wardrobe (the biggest first, never the kitchen's colour), the TV wall, the paint and feature walls, the rugs and
// curtains, the sofa, centre table, easy chair and dining set, and the beds' lines.
//
// A home's own theme (the look picked for it) is by its size, as PD asked on 14 Nov 2026 ("based on the larger homes: we
// can keep it looking more classy. For smaller homes, you keep it looking more functional"), one of its size's themes
// picked by the home itself, so the homes of a society differ. Here: the themes, their colours as a page shows them, and
// the theme a home gets. The looks a page sees are server/server.mjs's; the brief's story, server/brief.mjs's.
import './catalogue-pick.mjs'   // first: V2's catalogue or V1's, before anything reads one (PD, 15 Nov 2026)
import { readFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const V3 = path.resolve(HERE, '../../../prototype-3')
const THEMES_FILE = path.join(V3, 'js/living_themes.js'), CATALOGUE_FILE = process.env.SC5_CATALOGUE || path.join(V3, 'data/hl_catalogue.js')   // (V2's where v4 is on it: catalogue-pick.mjs)

let THEMES = null
/** Every theme, as v3's file has it: { id, name, words, cabinets, walls, rug, curtain, sofa, coffee, chair, dining, beds,
 *  tvLook, counter, bedrooms, bedAccents, ... }. */
export function themes() {
  if (THEMES) return THEMES
  const win = {}
  vm.runInNewContext(readFileSync(THEMES_FILE, 'utf8'), { window: win }, { timeout: 5000 })
  const T = win.SCLivingThemes
  // (as plain data of this realm: the file runs in its own)
  THEMES = T ? JSON.parse(JSON.stringify(T.list().map(({ id }) => T.theme(id)))).filter((t) => t && t.cabinets && Array.isArray(t.bedrooms) && t.bedrooms.length) : []
  return THEMES
}
export const themeById = (id) => themes().find((t) => t.id === id) || null
// the room styles (prototype-3/js/room_styles.js, PD 23 Nov 2026: fifteen curated styles a room type, a room laid in one),
// read from v3's file as the themes are, never copied
let ROOM_STYLES = null
export function roomStyles() {
  if (ROOM_STYLES) return ROOM_STYLES
  const win = {}
  try { vm.runInNewContext(readFileSync(path.join(V3, 'js/room_styles.js'), 'utf8'), { window: win, console }, { timeout: 5000 }) } catch { return (ROOM_STYLES = []) }
  const S = win.SCRoomStyles
  ROOM_STYLES = S ? JSON.parse(JSON.stringify(S.list().map(({ id }) => S.style(id)))) : []
  return ROOM_STYLES
}
export const roomStyleById = (id) => roomStyles().find((s) => s.id === id) || null

// the catalogue's furniture as its file has it, closed pieces and every field included (v5's loadCatalogue keeps only the
// open pieces' public fields): a theme's sofa line in its fabric is read from it (server/brief.mjs sofaOf)
let RAW = null
export function rawFurniture() {
  const at = statSync(CATALOGUE_FILE).mtimeMs
  if (!RAW || RAW.at !== at) { const win = {}; vm.runInNewContext(readFileSync(CATALOGUE_FILE, 'utf8'), { window: win }, { timeout: 20000 }); RAW = { at, list: (win.HL_CATALOGUE || {}).furniture || [] } }
  return RAW.list
}
export const themeByName = (name) => themes().find((t) => t.name === name) || null

// the finish library's shades (SKU Creator's, in v3's catalogue: its colour, gloss, wood), only the slice the themes use;
// the catalogue file is read once, its finish_library array alone parsed
let LIB = null
function library() {
  if (LIB) return LIB
  LIB = new Map()
  try {
    const s = readFileSync(CATALOGUE_FILE, 'utf8'), at = s.indexOf('"finish_library":[')
    if (at >= 0) {
      let i = s.indexOf('[', at), depth = 0, str = false
      const from = i
      for (; i < s.length; i++) {
        const c = s[i]
        if (str) { if (c === '\\') i++; else if (c === '"') str = false; continue }
        if (c === '"') str = true; else if (c === '[' || c === '{') depth++; else if ((c === ']' || c === '}') && --depth === 0) break
      }
      for (const f of JSON.parse(s.slice(from, i + 1))) LIB.set(f.code, f)
    }
  } catch {}
  return LIB
}
/** Every shade of the finish library (SKU Creator's: code, name, finish, hex, family...), for the city trends (server/trends.mjs). */
export const libraryShades = () => [...library().values()]
/** A shade as a page paints it ({ hex, gloss, wood }, as v5's looks do), or null. */
export function shade(code) {
  const f = library().get(code); if (!f || !f.hex) return null
  return { hex: f.hex, gloss: ['high-gloss', 'acrylic', 'glass', 'mirror'].includes(f.finish) || /gloss|ultra|lustre/i.test(f.surface || ''), wood: /wood/i.test(f.family || '') || /oak|teak|walnut|pine|wood|grain/i.test(f.name || '') }
}
/** A shade in plain colour words, as a visitor reads it ("Mid wood", "Stone grey", "Dusty blue"): never the finish's name
 *  (a customer never picks a finish by name, PD's rule). */
export function plainName(code) {
  const s = shade(code); if (!s) return null
  const n = parseInt(s.hex.slice(1), 16), [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map((v) => v / 255)
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, sat = d ? d / (1 - Math.abs(2 * l - 1)) : 0
  const hue = !d ? 0 : mx === r ? (60 * ((g - b) / d) + 360) % 360 : mx === g ? 60 * ((b - r) / d) + 120 : 60 * ((r - g) / d) + 240
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  if (s.wood) return lum > 0.58 ? 'Light wood' : lum > 0.38 ? 'Mid wood' : 'Dark wood'
  if (sat < 0.16) return lum > 0.58 ? 'Soft grey' : lum > 0.36 ? 'Stone grey' : 'Charcoal'
  const tone = (light, mid, dark) => (lum > 0.6 ? light : lum > 0.36 ? mid : dark)
  if (hue >= 290 && hue < 345) return tone('Lilac', 'Mauve', 'Plum')
  if (hue < 18 || hue >= 345) return tone('Dusty rose', 'Coral', 'Deep red')
  if (hue < 42) return sat < 0.25 ? tone('Warm grey', 'Taupe', 'Dark taupe') : tone('Peach', 'Terracotta', 'Rust')
  if (hue < 70) return tone('Sand', 'Mustard', 'Olive')
  if (hue < 165) return tone('Mint', 'Sage', 'Forest green')
  if (hue < 200) return tone('Aqua', 'Teal', 'Deep teal')
  if (hue < 255) return tone('Powder blue', 'Dusty blue', 'Navy')
  return tone('Lilac', 'Mauve', 'Plum')
}

/** Each bedroom's wardrobe in a theme, the biggest first: [{ shutter, loft }] (finish codes), cycled past its list. */
export const bedroomWardrobes = (t) => t.bedrooms.map(([shutter, loft]) => ({ shutter, loft: loft || shutter }))

// the themes for each size of home: small homes light and practical, family homes warm, large homes and villas richer
// (all medium tones, every room painted; PD 14 Nov 2026). The first of a size's is the one its look is shown by
// (v3's own list, SCLivingThemes.tiers, read from its file as the themes are, since 16 Nov 2026: v3's first designs take a
// theme by size too, and the two keep one list; this copy stands in only for an older file)
const tiersOfV3 = () => { try { const win = {}; vm.runInNewContext(readFileSync(THEMES_FILE, 'utf8'), { window: win }, { timeout: 5000 })
  const t = win.SCLivingThemes && win.SCLivingThemes.tiers; return Array.isArray(t) && t.length ? JSON.parse(JSON.stringify(t, (k, v) => (v === Infinity ? 'Infinity' : v)), (k, v) => (v === 'Infinity' ? Infinity : v)) : null } catch { return null } }
export const TIERS = tiersOfV3() || [
  { tier: 'functional', below: 1000, themes: ['japandi', 'coastal', 'sage-cane'] },
  { tier: 'balanced', below: 1500, themes: ['sage-cane', 'terracotta', 'coastal', 'retro', 'japandi'] },
  { tier: 'classy', below: Infinity, themes: ['luxe', 'industrial', 'terracotta'] },
]
/** A home's size: its tier ({ tier, below, themes }). info: Soc.planOf's (a villa is classy whatever its carpet). */
export const tierOf = (info) => (info && info.floors ? TIERS[TIERS.length - 1] : TIERS.find((t) => ((info && info.layout && info.layout.carpetSqft) || 0) < t.below))
/** The home's own theme: one of its size's, picked by the home (its society and layout, both ways round alike), so the
 *  homes of a society are not all one look. */
export function homeTheme(info) {
  const t = tierOf(info), list = t.themes.map(themeById).filter(Boolean)
  if (!list.length) return null
  const key = `${(info && info.society && (info.society.slug || info.society.name)) || ''}/${(info && info.layout && (info.layout.id || info.layout.name)) || ''}`
  const n = parseInt(createHash('sha256').update(key).digest('hex').slice(0, 8), 16)
  return list[n % list.length]
}
