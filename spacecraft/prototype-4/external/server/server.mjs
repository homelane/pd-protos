// SpaceCraft v4 for visitors: a visitor names their society and their flat, the home opens designed, and they change
// it by talking. Built on v5's public home flow (prototype-5/server/public: the plan check, the design engine in a worker,
// the view a browser may see, one ballpark, sealed room layouts), with real societies' layouts (SpaceCraft Alterego/
// societies) and a conversation with Claude that can only act through the same few changes the page offers.
//
// Two halves. For visitors (/, /api/societies, /api/home/*): nothing here carries a code, a price but the one ballpark,
// a builder's drawing or SpaceCraft's own names. For this Mac only (/admin, /lab, /api/admin/*, /api/lab/*): the
// societies' layouts, their builder sheets, Claude's first cut and v5's plan lab to correct it. SC4X_PUBLIC=1 turns the
// second half off. Localhost only. Run: node server/server.mjs [port]   (default 5212)
import './egress.mjs'   // first of all: the one door out (this Mac, Claude's API, the image model's vendor only while it is on)
import './catalogue-pick.mjs'   // first: V2's catalogue or V1's, before anything reads one (PD, 15 Nov 2026)
import './secret.mjs'   // first: the tokens' secret, kept across restarts, before looks.mjs reads it
import http from 'node:http'
import { createReadStream, readFileSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash, createHmac } from 'node:crypto'
import os from 'node:os'
import { loadCatalogue } from '../../../prototype-5/server/catalogue.mjs'
import { themes, themeById, shade, plainName, bedroomWardrobes, TIERS, roomStyleById } from './themes.mjs'
import { planKey, toCanvas, canvasFt, MM } from '../../../prototype-5/server/public/plan.mjs'
import { createDesigner } from '../../../prototype-5/server/public/designer.mjs'
import { publicLooks, token } from '../../../prototype-5/server/public/looks.mjs'
import { viewOf, MODELS } from '../../../prototype-5/server/public/view.mjs'
import { seal, unseal, WANTS } from '../../../prototype-5/server/public/layouts.mjs'
import * as Soc from './societies.mjs'
import { firstCut, openingsPass } from './firstcut.mjs'
import { talk, MODEL as TALK_MODEL } from './talk.mjs'
import { createRenderer, sceneKey } from './render3d.mjs'
import { claudeKey } from '../../../prototype-5/server/key.mjs'
import { briefOf, cleanAnswers, piecesOf, photoOf, photoFile, warmPhotos, notPlaced, setPresetPicture, KINDS, QUESTIONS, NO_BUDGET, STORIES, storySwatch, homeTier, PAINT_HEX } from './brief.mjs'
import * as Dir from './directory.mjs'
import * as Cuts from './firstcuts.mjs'
import * as Auth from './auth.mjs'
import { placeStairs } from './stairs.mjs'
import { createRenders } from './renders.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const WEB = path.resolve(HERE, '../web')
const V5WEB = path.resolve(HERE, '../../../prototype-5/web')
// the 3D engine v3 ships (three.js and its helpers), and v5's whole-home 3D view: served read-only, so all draw alike
const VENDOR = path.resolve(HERE, '../../../prototype-3/js/lib')
const VENDOR_FILES = new Set(['three.min.js', 'GLTFLoader.js', 'OrbitControls.js', 'RoomEnvironment.js'])
const LOGO = path.resolve(HERE, '../../../prototype-5/web/assets/HomeLane_Gem_FullColor.svg')
const PORT = Number(process.argv[2] || process.env.PORT || 5212)
const PUBLIC = process.env.SC4X_PUBLIC === '1'
const DESIGN_LIMIT = Number(process.env.SC4X_DESIGN_LIMIT) || 12, TALK_LIMIT = Number(process.env.SC4X_TALK_LIMIT) || 20, PREVIEW_LIMIT = Number(process.env.SC4X_PREVIEW_LIMIT) || 40
const RENDER_LIMIT = Number(process.env.SC4X_RENDER_LIMIT) || 10   // (asks for a room's view a minute, by address; credits are the real limit)
let RENDERS = null
// the rooms a view is made of (a toilet, a balcony or a utility has nothing designed in it to show; web/app.js offers it the same)
export const REAL_ROOMS = ['living', 'dining', 'livingDining', 'bedroom', 'kitchen', 'study', 'dressing', 'puja', 'foyer']
export const renders = () => (RENDERS ||= createRenders({ prepare: renderPrep }))
export const useRenders = (r) => { RENDERS = r }   // (the tests: a queue on stand-ins)
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' }
const IMG = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }
// the pages and files each half serves: a name, never a path from the request
const PAGES = { '/': [WEB, 'index.html'], '/app.js': [WEB, 'app.js'], '/style.css': [WEB, 'style.css'], '/house3d.js': [WEB, 'house3d.js'], '/pano.js': [WEB, 'pano.js'], '/logo.svg': [null, LOGO],
  '/assets/HomeLane_Gem_FullColor.svg': [WEB, 'assets/HomeLane_Gem_FullColor.svg'], '/assets/HomeLane_Logo_Primary_FullColor.svg': [WEB, 'assets/HomeLane_Logo_Primary_FullColor.svg'] }
const ADMIN_PAGES = { '/admin': [WEB, 'admin.html'], '/admin.js': [WEB, 'admin.js'], '/lab': [V5WEB, 'lab.html'], '/lab.js': [V5WEB, 'lab.js'], '/tracedplan.mjs': [V5WEB, 'tracedplan.mjs'] }
// a page loaded from this server, or none (a direct call): no other site may call the API
const originOk = (o) => !o || /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(o)

// per address, per minute: designs take seconds and the conversation reaches a paid model
const hits = new Map()
function limited(ip, what, max) {
  const key = `${what}:${ip}`, now = Date.now(), list = (hits.get(key) || []).filter((t) => now - t < 60_000)
  list.push(now); hits.set(key, list)
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || now - v[v.length - 1] > 60_000) hits.delete(k)
  return list.length > max
}

// ---------------------------------------------------------------- designing a home (as v5's public flow does)
let designer = null
/** A society layout designed: { design, layouts, said, options, home, labels }. lay: the page's sealed room layouts, and
 *  a room's layout asked for now ({ room, want } or { room, index } from its options). options: each room's layouts by
 *  public room id, named as a customer reads them, the one laid first. home and labels stay on this server: v3's record
 *  of the home (for its 3D, server/render3d.mjs) and each public room id's name on the canvas. */
export async function designHome(plan, home, lay = {}, named = null, brief = null, place = null) {
  // a big home takes the engine longer than v5's 25 s: Pine Forest's 4-bed C2 (28 rooms, three walk-ins) 27 s alone and
  // 36 s through the server, Raintree Park's Aurum Suites (a 4-bed home and its studio, 30 rooms) up to 54 s, with the
  // other apps busy on this Mac (6 Nov 2026); a visitor sees "Designing your home"
  designer ||= createDesigner({ cacheSize: 60, timeoutMs: Number(process.env.SC4X_DESIGN_MS) || 150_000 })   // (150 s since 22 Nov 2026: a home with a second, wet kitchen designs two kitchens)
  // the plan as v3 makes one: doors on both rooms, open edges; rooms the sheet names apart are rooms apart
  const key = planKey(named ? { plan, labels: named.names } : plan), { record, names } = toCanvas(plan, `pub-${key.slice(0, 16)}`, { v3: true, labels: named ? named.names : null })
  const byId = new Map([...names].map(([canvas, v]) => [`r${v.i + 1}`, canvas]))
  const choices = {}
  for (const [id, tok] of Object.entries(lay.layouts || {}).slice(0, 30)) { const c = unseal(tok), canvas = byId.get(id); if (c && canvas) choices[canvas] = c }
  const ask = !lay.ask || !byId.has(String(lay.ask.room)) ? null
    : Number.isInteger(lay.ask.index) && lay.ask.index >= 0 && lay.ask.index < 8 ? { label: byId.get(String(lay.ask.room)), index: lay.ask.index }
    : WANTS.includes(lay.ask.want) ? { label: byId.get(String(lay.ask.room)), want: lay.ask.want } : null
  const sorted = Object.fromEntries(Object.keys(choices).sort().map((k) => [k, choices[k]]))
  // the visitor's brief names the design too: the same plan, laid and dressed as they said
  const b = brief ? { persona: brief.persona, signals: brief.signals } : null
  // a villa's floor: its staircase, and the opening over the one below (server/stairs.mjs), in canvas feet
  const st = place && (place.stairs.length || place.voids.length) ? place : null
  const ckey = Object.keys(sorted).length || ask || b || st ? `${key}:${createHash('sha256').update(JSON.stringify([sorted, ask, b, st])).digest('hex').slice(0, 16)}` : key
  const raw = await designer.design(ckey, record, { choices: sorted, ask, snapshot: true, options: true, brief: b, stairs: st && st.stairs, voids: st && st.voids })
  const layouts = {}, options = {}
  for (const [canvas, c] of Object.entries(raw.layouts || {})) { const v = names.get(canvas); if (v) layouts[`r${v.i + 1}`] = seal(c) }
  // each room's layouts by name; a name twice (two L-shaped kitchens on different walls) told apart
  for (const [canvas, o] of Object.entries(raw.options || {})) { const v = names.get(canvas); if (!v || !o || !Array.isArray(o.list)) continue
    const seen = {}; options[`r${v.i + 1}`] = { kind: o.kind, list: o.list.slice(0, 8).map(String).map((n) => ((seen[n] = (seen[n] || 0) + 1) > 1 ? `${n}, another way` : n)) } }
  const design = viewOf(raw, names, plan, loadCatalogue(), home, { more: true, photo: photoOf })
  if (named) Soc.nameRooms(design, named.names, named.base, plan)
  return { design, layouts, said: ask ? raw.said || 'none' : null, options, home: raw.home || null, labels: byId, payable: raw.payable ?? null, laid: raw.laid || [] }
}
// ---------------------------------------------------------------- looks: what the page shows, and what v3 paints
let LOOKS = null
// The whole-home looks are v3's themes (server/themes.mjs, PD 14 Nov 2026: "we need to enhance the baseline version
// significantly"): each its kitchen (its fronts in the theme's shades, on its counter style's worktop and splash), its TV
// wall (its style in the theme's shades) and a wardrobe for each bedroom, never the kitchen's colour; each a colour story
// too (server/brief.mjs: its pieces, paint, feature walls, curtains and rugs). The look a home opens in is its own theme,
// by its size, picked by the home (Picked for your home, first and the default); a visitor may pick any other after. Of
// v5's colour stories, only a white one stays, for a visitor who asks for white (never the default or offered first)
const PICKED = 'Picked for your home'
const looksNow = () => { if (LOOKS) return LOOKS; const L = publicLooks(loadCatalogue())
  const pub = new Map([...L.src].map(([id, src]) => [src, id])), byId = (fam, id) => L.view[fam].find((l) => l.id === id)
  const src = new Map(L.src), add = { kitchen: [], wardrobe: [], tv: [] }, theme = new Map()
  const wardrobeLook = (w) => { const id = token('look', `fl:${w.shutter}:${w.loft}`)
    if (!src.has(id)) { const p = shade(w.shutter), q = shade(w.loft) || p; if (!p) return null
      add.wardrobe.push({ id, name: plainName(w.shutter) || 'Wardrobe', moods: [], paint: { shutter: p, second: p, insert: p, loft: q, accent: p } }); src.set(id, { finish: w.shutter, loft: w.loft }) }
    return id }
  for (const t of themes()) {
    const C = t.cabinets, kc = byId('kitchen', pub.get(t.counter)), tc = byId('tv', pub.get(t.tvLook))
    if (!kc || !tc || !shade(C.base) || !shade(C.wall)) continue   // (a release without its counter or TV style: the theme waits)
    const kid = token('look', `theme:${t.id}:kitchen`), tid = token('look', `theme:${t.id}:tv`)
    add.kitchen.push({ id: kid, name: t.name, moods: t.words, paint: { ...kc.paint, base: shade(C.base), wall: shade(C.wall), loft: shade(C.wall), tall: shade(C.tall || C.base) } })   // tall units in the base units' colour (PD, 22 Nov 2026, later)
    add.tv.push({ id: tid, name: t.name, moods: t.words, paint: { ...tc.paint, ...(shade(C.tv) ? { base: shade(C.tv), tall: shade(C.tv) } : {}), ...(shade(C.tvPanel) ? { wall: shade(C.tvPanel) } : {}) } })
    src.set(kid, { theme: t.id, part: 'kitchen' }); src.set(tid, { theme: t.id, part: 'tv' })
    const wardrobes = bedroomWardrobes(t).map(wardrobeLook).filter(Boolean)
    if (wardrobes.length) theme.set(t.id, { kitchen: kid, tv: tid, wardrobes })
  }
  const combos = themes().filter((t) => theme.has(t.id)).map((t) => { const x = theme.get(t.id)
    return { id: token('combo', t.name), name: t.name, moods: t.words, kitchen: x.kitchen, wardrobe: x.wardrobes[0], tv: x.tv, theme: t.id, story: storySwatch(t.name) } })
  const white = L.view.combos.filter((c) => c.white).map((c) => (storySwatch(c.name) ? { ...c, story: storySwatch(c.name) } : c))
  if (combos.length) {
    const first = combos.find((c) => c.theme === TIERS[1].themes[0]) || combos[0]
    const own = { ...first, id: token('combo', PICKED), name: PICKED, moods: ['medium', 'warm'], theme: null, picked: true }
    L.view = { ...L.view, kitchen: [...add.kitchen, ...L.view.kitchen], wardrobe: [...add.wardrobe, ...L.view.wardrobe], tv: [...add.tv, ...L.view.tv], combos: [own, ...combos, ...white], default: own.id }
  } else L.view = { ...L.view, combos: L.view.combos.map((c) => (storySwatch(c.name) ? { ...c, story: storySwatch(c.name) } : c)) }   // (no theme to lay: v5's stories, as before)
  L.src = src; L.theme = theme
  return (LOOKS = L) }
/** A home's own look by its city (server/trends.mjs, PD 21 Nov 2026): the theme's looks with the city's trending kitchen
 *  base and bedroom wardrobes in them, those made as looks of their own when first needed and kept with the others, marked
 *  own (the page never offers them in a menu). { kitchen, tv, wardrobes, extra: { kitchen: [look], wardrobe: [looks] } },
 *  or null with no trend. Only the look picked for the home takes it: a visitor's own picks always win. */
function trendLooksOf(t, trend) {
  const L = looksNow(), x = t && L.theme.get(t.id); if (!x || !trend) return null
  const extra = { kitchen: [], wardrobe: [] }, find = (fam, id) => L.view[fam].find((l) => l.id === id)
  let kitchen = x.kitchen
  if (trend.kitchen && shade(trend.kitchen)) {
    const id = token('look', `theme:${t.id}:kitchen:${trend.kitchen}`), base = find('kitchen', x.kitchen)
    if (!L.src.has(id) && base) { L.view.kitchen.push({ ...base, id, own: true, paint: { ...base.paint, base: shade(trend.kitchen) } }); L.src.set(id, { theme: t.id, part: 'kitchen', base: trend.kitchen }) }
    if (L.src.has(id)) { kitchen = id; extra.kitchen.push(find('kitchen', id)) }
  }
  const mine = (trend.wardrobes || []).map((code) => { if (!code || !shade(code)) return null
    const id = token('look', `fl:${code}:${code}`)
    if (!L.src.has(id)) { const p = shade(code); L.view.wardrobe.push({ id, name: plainName(code) || 'Wardrobe', moods: [], own: true, paint: { shutter: p, second: p, insert: p, loft: p, accent: p } }); L.src.set(id, { finish: code, loft: code }) }
    extra.wardrobe.push(find('wardrobe', id)); return id })
  // each bedroom: the city's colour, else the theme's next wardrobe (none used twice), the theme's after them
  const theirs = x.wardrobes.filter((w) => !mine.includes(w)), wardrobes = mine.map((id) => id || theirs.shift()).filter(Boolean)
  return { kitchen, tv: x.tv, wardrobes: [...wardrobes, ...theirs], extra }
}
/** The theme's looks for a home: its city's in the look picked for it, else the theme's own. */
const homeLooksOf = (c, t, tier) => { const x = t && looksNow().theme.get(t.id); return (c && c.picked && tier && tier.trend && trendLooksOf(t, tier.trend)) || x || null }
/** The whole-home look a page's looks name, else the default one. */
const comboOf = (looks) => { const { view } = looksNow(), id = cleanLooks(looks).combo; return view.combos.find((x) => x.id === id) || view.combos.find((x) => x.id === view.default) || null }
/** The theme a whole-home look lays on a home: the home's own for the look picked for it (tier: the home's homeTier). */
const themeOfCombo = (c, tier) => (c && c.picked ? (tier && tier.theme ? themeById(tier.theme) : null) : c && c.theme ? themeById(c.theme) : null)
/** The colour story a page's looks name: its whole-home look's, the home's own theme for the look picked for it. */
const storyOf = (looks, info) => { const c = comboOf(looks); if (c && c.picked) return info ? homeTier(info).story : null; return c && STORIES[c.name] ? c.name : null }
const withStory = (answers, looks, info) => { const a = { ...answers }, st = storyOf(looks, info); if (st) a.story = st; else delete a.story; return a }
/** A visitor's answers as the page sends them with its looks: the colour story of its whole-home look (the home's own when
 *  none is picked), as the design route designs them (scripts/rooms.mjs designs every public home so). info: the layout. */
export const visitorAnswers = (answers = {}, looks = {}, info = null) => withStory(cleanAnswers(answers), looks, info)
// the bedrooms of a designed home (or floor), the biggest first: each takes the theme's wardrobes in turn
const bedroomsOf = (design) => design.rooms.filter((x) => x.type === 'bedroom').sort((a, b) => b.w * b.d - a.w * a.d)
/** A theme's look as the page shows it (its 2D plan and its look panel): the kitchen's, the TV wall's and each bedroom's
 *  wardrobe look, by public ids, with the theme's name and swatch; null in a look that is not a theme. r: a designed home
 *  with its tier. */
function pickedLooks(r, looks) {
  const c = comboOf(looks), t = r && themeOfCombo(c, r.tier), x = homeLooksOf(c, t, r && r.tier); if (!x) return null
  const room = {}
  for (const f of r.floors || [{ base: 0, design: r.design }]) bedroomsOf(f.design).forEach((y, i) => { room[`r${Number(y.id.slice(1)) + (f.base || 0)}`] = { wardrobe: x.wardrobes[i % x.wardrobes.length] } })
  return { kitchen: x.kitchen, tv: x.tv, wardrobe: x.wardrobes[0], room, name: t.name, story: storySwatch(t.name), ...(x.extra ? { extra: x.extra } : {}) }
}
const lookId = (x) => (typeof x === 'string' && /^[a-z][A-Za-z0-9_-]{8,20}$/.test(x) ? x : null)
/** The looks on the page: a whole-home look, a family's look for every room, a room's own. Ids only, checked. */
function cleanLooks(v) {
  const o = v && typeof v === 'object' ? v : {}, family = {}, room = {}
  for (const f of ['kitchen', 'wardrobe', 'tv']) if (lookId(o.family?.[f])) family[f] = o.family[f]
  for (const [rid, m] of Object.entries(o.room && typeof o.room === 'object' ? o.room : {}).slice(0, 40)) {
    if (!/^r\d{1,3}$/.test(rid) || !m || typeof m !== 'object') continue
    const x = {}; for (const f of ['kitchen', 'wardrobe', 'tv']) if (lookId(m[f])) x[f] = m[f]
    if (Object.keys(x).length) room[rid] = x
  }
  return { combo: lookId(o.combo), family, room }
}
/** The same looks as v3 paints them, by the canvas's room names (server/bake-page.js): a style's id, or a theme's part (its
 *  kitchen or TV wall: the theme's shades over its counter or TV style) or a wardrobe's shades. own: the home's own
 *  ({ tier, design, labels }, the floor's own room ids), for the theme's wardrobe in each bedroom. */
function v3Looks(st, labels, own = null) {
  const { view, src } = looksNow(), combo = view.combos.find((c) => c.id === st.combo) || view.combos.find((c) => c.id === view.default) || view.combos[0]
  const t = themeOfCombo(combo, own && own.tier), x = homeLooksOf(combo, t, own && own.tier)
  const paint = (v) => { if (!v || typeof v === 'string') return v || null
    if (v.finish) return { finish: v.finish, loft: v.loft }
    const T = themeById(v.theme); if (!T) return null; const C = T.cabinets
    return v.part === 'kitchen' ? { theme: T.id, counter: T.counter, base: v.base || C.base, wall: C.wall, tall: v.base || C.tall || C.base, loft: C.wall }
      : { theme: T.id, style: T.tvLook, units: C.tv || null, panels: C.tvPanel || null } }
  const pick = (f) => paint(src.get(st.family?.[f]) || (x ? src.get(f === 'wardrobe' ? x.wardrobes[0] : x[f]) : null) || (combo && src.get(combo[f])) || null)
  const out = { kitchen: pick('kitchen'), wardrobe: { '*': pick('wardrobe') }, tv: { '*': pick('tv') } }
  // each bedroom its own wardrobe, the biggest first (a look the visitor picked for wardrobes, or for a room, wins)
  if (x && !st.family?.wardrobe && own && own.design && own.labels) bedroomsOf(own.design).forEach((y, i) => { const label = own.labels.get(y.id); if (label) out.wardrobe[label] = paint(src.get(x.wardrobes[i % x.wardrobes.length])) })
  // a room laid in a room style (js/room_styles.js) shows its style's shades: a bedroom's wardrobe, the living space's TV wall
  for (const [label, sid] of Object.entries((own && own.styles) || {})) { const S = roomStyleById(sid); if (!S) continue
    if (S.kind === 'bed' && Array.isArray(S.wardrobe)) out.wardrobe[label] = { finish: S.wardrobe[0], loft: S.wardrobe[1] || S.wardrobe[0] }
    if (S.kind === 'living' && S.theme) out.tv['*'] = { theme: (out.tv['*'] && out.tv['*'].theme) || null, style: S.theme.tvLook || null, units: S.theme.tv || null, panels: S.theme.tvPanel || null }
    // and the kitchen its HomeLane kitchen style (worktop, splash and fronts), then any front the style changes (the
    // visitor's home look painted it over before: Avalon D1's greige kitchen came out mint)
    if (S.kind === 'kitchen' && S.ks) out.kitchen = { style: S.ks, base: S.fronts?.base || null, wall: S.fronts?.wall || null, tall: S.fronts?.tall || null, loft: S.fronts?.wall || null } }
  for (const [rid, m] of Object.entries(st.room || {})) {
    const label = labels && labels.get(rid); if (!label) continue
    for (const f of ['wardrobe', 'tv']) if (src.get(m[f])) out[f][label] = paint(src.get(m[f]))
    if (src.get(m.kitchen)) out.kitchen = paint(src.get(m.kitchen))
  }
  return out
}

// ---------------------------------------------------------------- the home in 3D, drawn by v3 itself (server/render3d.mjs)
let R3 = null
const r3 = () => (process.env.SC4X_3D === '0' ? null : (R3 ||= createRenderer()))
// a preset's photo (a TV wall, a foyer unit), drawn from its own model by v3's page; none without the 3D
setPresetPicture((code) => { const R = r3(), glb = loadCatalogue().glb.get(code); return R && glb ? R.modelPicture(code, glb) : Promise.resolve(null) })
// the finishes' tokens are signed, so a token never names the catalogue's finish (server/bake-page.js tokOf)
const FIN_SALT = createHmac('sha256', process.env.SC5_TOKEN_SECRET || 'sc4x-dev').update('finish').digest('hex')
/** A theme's walls on a home, by the canvas's room names: { body, accent } colours, as v3's story paints them (js/rules_complete.js
 *  story; server/brief.mjs themeStory): the body on the living space, kitchen, study and dressing rooms and the bedrooms, the
 *  accent on the TV wall and, a bedroom at a time, the biggest first, the theme's bedroom colours behind the bed. */
function wallsOf(t, own) {
  const W = t.walls, hex = (c) => PAINT_HEX[c] || null, out = {}, beds = bedroomsOf(own.design), acc = t.bedAccents && t.bedAccents.length ? t.bedAccents : [W.bedAccent]
  for (const room of own.design.rooms) {
    const label = own.labels.get(room.id); if (!label) continue
    if (room.type === 'bedroom') { const i = beds.indexOf(room); out[label] = { body: hex(W.bed), accent: hex(acc[(i < 0 ? 0 : i) % acc.length]) } }
    else if (/^(living|dining|livingDining)$/.test(room.type)) out[label] = { body: hex(W.body), accent: hex(W.accent) }
    else if (/^(kitchen|study|dressing)$/.test(room.type)) out[label] = { body: hex(room.type === 'dressing' ? W.bed : W.body), accent: null }
  }
  return out
}
/** Every look the page offers, as v3 paints it, by its public id: each whole-home look (all three families), and each
 *  kitchen, wardrobe and TV look on its own family. The bake paints each in turn and keeps what finish each unit takes. */
function stylesOf(labels, own) {
  const { view } = looksNow(), out = {}
  for (const c of view.combos) { const t = themeOfCombo(c, own && own.tier); out[c.id] = { looks: v3Looks({ combo: c.id, family: {}, room: {} }, labels, own), ...(t && own ? { walls: wallsOf(t, own) } : {}) } }
  for (const fam of ['kitchen', 'wardrobe', 'tv']) for (const l of view[fam] || []) if (!out[l.id]) out[l.id] = { fam, looks: v3Looks({ combo: view.default, family: { [fam]: l.id }, room: {} }, labels, null) }
  return out
}
/** Starts drawing a designed home in 3D in the looks given, or finds it drawn: the scene's key, for the page to fetch. */
function sceneFor(r, looks, base = 0, level = 0, low = false) {
  const R = r3(); if (!R || !r || !r.home || !r.labels) return null
  // a floor of a villa: its rooms by the home's ids (numbered on from the floors below)
  const id = (x) => `r${Number(x.slice(1)) + base}`, labels = base ? new Map([...r.labels].map(([k, v]) => [id(k), v])) : r.labels
  // drawn once, in the home's own look; every other look the page offers goes with it as finishes the browser swaps in
  // (PD, 22 Nov 2026: a look "should just change the colour of things ... the kitchen visual should change in 5 seconds")
  const own = r.tier ? { tier: r.tier, design: r.design, labels: r.labels } : null
  const v3 = v3Looks(firstLooks(), labels, own), styles = stylesOf(labels, own), key = sceneKey(r.home, { v3, styles })
  if (!R.has(key) && !R.waiting(key)) {
    if (!low && R.stats().visitors >= 16) return null   // too many homes waiting to be drawn: this one shows its plan
    const names = {}
    for (const [lid, label] of r.labels) { const room = r.design.rooms.find((x) => x.id === lid); names[label] = { id: id(lid), name: room ? room.name : null, type: room ? room.type : null, level, space: room && Number.isInteger(room.joins) ? room.joins + 100 * level : null } }
    R.bake(key, { home: r.home, looks: v3, styles, salt: FIN_SALT, names }, { low }).catch((e) => console.warn('[v4 external] 3D:', e.message))
  }
  return key
}
/** A home's 3D as one GLB for a render (server/renders.mjs): its first draft (or a design given), in the looks the page
 *  shows. { glb: file, meta, key }, or null with no 3D here. */
export async function homeGlb(slug, id, flip = false, looks = null, r0 = null) {
  const R = r3(); if (!R) return null
  let r = r0; if (!r) { const cut = Cuts.read(slug, id, flip); if (!cut || !cut.r) return null; r = Cuts.unpack(cut.r) }
  if (!r.home || !r.labels) return null
  const own = r.tier ? { tier: r.tier, design: r.design, labels: r.labels, styles: r.roomStyles || null } : null, L = looks ? cleanLooks(looks) : firstLooks()
  // the walls in the whole-home look shown (its theme's body and feature colours), as the viewer paints them (stylesOf)
  const t = own && themeOfCombo(comboOf(L), own.tier), walls = t ? wallsOf(t, own) : null
  const v3 = v3Looks(L, r.labels, own), key = `render-${sceneKey(r.home, walls ? { v3, walls } : { v3 })}`
  return { ...(await R.glb(key, { home: r.home, looks: v3, walls })), key }
}
/** What a photoreal view of a visitor's room needs (server/renders.mjs): their design as it is now (its looks and changes,
 *  not the first draft), its 3D as one GLB, the design's pieces where the 3D has them, and the room's parts (a living space's
 *  living and dining parts each), by the 3D's own names (they stay on this Mac) and the public room ids. b: the page's home,
 *  as /api/home/design takes it. */
export async function renderPrep(b, roomId) {
  const slug = String(b.society || ''), lid = String(b.layout || ''), flip = b.flip === true, info = Soc.planOf(slug, lid, flip)
  if (!/^r\d{1,3}$/.test(String(roomId))) throw Object.assign(new Error('No such room.'), { status: 400 })
  let r = null
  if (firstOpen(b)) { const cut = Cuts.read(slug, lid, flip); if (cut && cut.r) r = Cuts.unpack(cut.r) }   // nothing changed: the draft they see
  if (!r) r = await designLayout(info, homeOf(info.society, info.layout, flip), { layouts: sealedLayouts(b.layouts) }, cleanUses(b.uses), designAnswers(b.answers, info))
  // a villa's floor (each is drawn on its own): the one the room is on
  const n = Number(String(roomId).slice(1)), f = r.floors ? r.floors.find((x) => n > x.base && n <= x.base + x.design.rooms.length) : null
  if (r.floors && !f) throw Object.assign(new Error('No such room.'), { status: 404 })
  const part = f ? { home: f.home, labels: f.labels, design: f.design, tier: r.tier, roomStyles: r.roomStyles, base: f.base, level: f.level } : { home: r.home, labels: r.labels, design: r.design, tier: r.tier, roomStyles: r.roomStyles, base: 0, level: 0 }
  const local = `r${n - part.base}`, pub = (id) => `r${Number(id.slice(1)) + part.base}`
  if (!part.design.rooms.some((x) => x.id === local)) throw Object.assign(new Error('No such room.'), { status: 404 })
  const g = await homeGlb(slug, lid, flip, b.looks, part)
  if (!g || !g.glb) throw Object.assign(new Error('The 3D could not be drawn just now.'), { status: 503 })
  // the design (mm from the plan's corner) on the 3D's plan (feet on the canvas): the offset from a room both have
  const meta = g.meta, dr = part.design.rooms, labelOf = part.labels
  let off = null
  for (const a of dr) { const b3 = meta.rooms.find((q) => q.label === labelOf.get(a.id)); if (b3) { off = [b3.x - a.x / MM, b3.y - a.y / MM]; break } }
  if (!off) throw Object.assign(new Error('The 3D does not match the design.'), { status: 500 })
  const pieces = part.design.items.filter((i) => labelOf.get(i.room)).map((i) => ({ kind: i.kind, room: labelOf.get(i.room), x: i.x / MM + off[0], y: i.y / MM + off[1], z: (i.z || 0) / 1000, w: i.w / 1000, d: i.d / 1000, h: i.h / 1000, rot: i.rot || 0 }))
  const parts = roomSlice(part.design, local).rooms.map((x) => ({ label: labelOf.get(x.id), id: pub(x.id), name: x.name, type: x.type })).filter((x) => x.label)
  // each room of the 3D by its public id and name, for joining the views at their doors (a strip of a room, "Bedroom 1 (2)",
  // is its room's)
  const byLabel = new Map(dr.map((x) => [labelOf.get(x.id), x])), main = (l) => String(l).replace(/ \(\d+\)$/, '')
  const geo = meta.rooms.map((q) => { const x = byLabel.get(q.label) || byLabel.get(main(q.label))
    return { id: x ? pub(x.id) : null, name: x ? x.name : null, type: x ? x.type : null, space: x && Number.isInteger(x.joins) ? x.joins : null, x: q.x, y: q.y, w: q.w, h: q.h,
      ops: (q.ops || []).map((o) => ({ side: o.side, c: o.c, w: o.w, type: o.type === 'window' ? 'window' : 'door' })) } })
  // what the room holds, for the image model's instructions and Claude's check (Engine B): its pieces by kind and size only
  const holds = part.design.items.filter((i) => parts.some((p) => labelOf.get(i.room) === p.label) && !/^(light|fan|ac)$/.test(i.kind))
    .map((i) => ({ kind: i.kind, room: part.design.rooms.find((x) => x.id === i.room)?.name || null, w: i.w, d: i.d, h: i.h, z: i.z || 0 }))
  return { home: `${slug}/${lid}${flip ? '/flip' : ''}`, level: part.level, glb: g.glb, glbMeta: `${g.glb}.json`, pieces, parts, geo, holds }
}
async function sendScene(req, res, key, part) {
  const R = r3(); if (!R) return sendJson(req, res, 404, { error: 'No 3D here.' })
  if (!R.has(key)) {
    const w = R.waiting(key); if (!w) return sendJson(req, res, 404, { error: 'Not drawn.' })
    try { await w } catch { return sendJson(req, res, 503, { error: 'The 3D view could not be drawn just now.' }) }
  }
  const keep = { 'cache-control': 'public, max-age=31536000, immutable' }
  if (part === 'meta') return sendJson(req, res, 200, R.pub(key), keep)
  if (part === 'picture') { const f = R.picture(key); if (!f) return sendJson(req, res, 404, { error: 'No picture.' }); res.writeHead(200, { 'content-type': 'image/webp', 'x-content-type-options': 'nosniff', ...keep }); return res.end(readFileSync(f)) }
  const ae = req.headers['accept-encoding'] || '', enc = /\bbr\b/.test(ae) && R.file(key, 'br') ? 'br' : /\bgzip\b/.test(ae) && R.file(key, 'gz') ? 'gz' : 'bin', f = R.file(key, enc)
  res.writeHead(200, { 'content-type': 'application/octet-stream', 'x-content-type-options': 'nosniff', 'content-length': statSync(f).size, ...keep,
    ...(enc === 'bin' ? {} : { 'content-encoding': enc === 'br' ? 'br' : 'gzip', vary: 'accept-encoding' }) })
  createReadStream(f).pipe(res)
}
// ---------------------------------------------------------------- each home's first draft, made ahead (server/firstcuts.mjs)
// Every public layout, the right way round and flipped, designed as a visitor first opens it and drawn in 3D, kept on
// this Mac: a first open is that draft at once, not a minute or two of designing and drawing. A draft out of date (the
// rules, the canvas, the catalogue or the plan changed since) still opens at once and is made again in the background,
// one at a time, after any visitor's home and the homes opened most first (PD, 14 Nov 2026). AHEAD: each layout's own
// draft's scenes, for its picture on the society page and the landing page's home
const AHEAD = new Map()            // 'slug/layout' -> its draft's scenes
const firstLooks = () => cleanLooks({ combo: looksNow().view.default })
const firstAnswers = (info) => visitorAnswers({ level: 'complete' }, { combo: looksNow().view.default }, info)
/** A design asked for as a first open: nothing changed (no room's use or layout, no room asked about, the first look), the
 *  default answers. */
// (a look is not a change to the design since 22 Nov 2026, PD: "for the different styles ... it should not ideally change the
// fundamental units placed in the room. It should just change the colour of things": every look of a home is its first draft,
// painted in that look)
function firstOpen(b) {
  if (b.preview === true || b.ask || Object.keys(cleanUses(b.uses)).length || Object.keys(sealedLayouts(b.layouts)).length) return false
  return JSON.stringify(cleanAnswers(b.answers)) === JSON.stringify(cleanAnswers({ level: 'complete' }))
}
/** A design's own answers: the visitor's, with the home's own colour story (its picked look's theme), whatever look the page
 *  shows; the look the page shows paints it (sceneFor, v3Looks) and never designs it again. */
const designAnswers = (answers, info) => withStory(cleanAnswers(answers), firstLooks(), info)
/** The page's looks are the home's own (none named counts as its own). */
const ownLooks = (looks) => { const L = cleanLooks(looks); return (!L.combo || L.combo === firstLooks().combo) && !Object.keys(L.family).length && !Object.keys(L.room).length }
const cutKey = (slug, id, flip) => `${slug}/${id}${flip ? '.flip' : ''}`
/** A first draft kept once its scenes are drawn: what a first open is sent, and the design to draw it again from. */
function keepCut(slug, id, flip, info, r, scenes, stamp) {
  const R = r3(), drawn = !R ? Promise.resolve() : scenes ? Promise.all(scenes.map((x) => R.waiting(x.key) || (R.has(x.key) ? null : Promise.reject(new Error('not drawn'))))) : Promise.reject(new Error('not drawn'))
  return drawn.then(() => {
    const { story: _story, ...told } = firstAnswers(info)
    Cuts.write(slug, id, flip, { v: 1, stamp, plan: Cuts.planStamp(info), made: new Date().toISOString(), out: { design: r.design, layouts: r.layouts, said: r.said ?? null, options: r.options, answers: told, picked: pickedLooks(r, firstLooks()) }, scenes, r: Cuts.pack(r) })
    if (scenes) { R && R.pin(scenes.map((x) => x.key)); if (!flip) AHEAD.set(`${slug}/${id}`, scenes) }
    return true
  })
}
/** Each room's other layouts on a first draft, designed ahead and kept with it (PD, 22 Nov 2026: "we will have the other
 *  options also pre-drawn. Keep all the options pre-done since you know the flow plan. Why is the system still drawing
 *  it?"): { [room id]: { [index]: the room's plan as a preview sends it } }, each designed as the page asks for it (the
 *  draft's own layouts, that room's layout asked for, the first answers), after any visitor's home. */
async function previewsOf(info, home, r) {
  const out = {}
  for (const [room, o] of Object.entries(r.options || {})) {
    if (!o || !Array.isArray(o.list) || o.list.length < 2) continue
    for (let i = 1; i < o.list.length; i++) {
      while (cutLive > 0 || (r3() && r3().stats().visitors > 0)) await sleep(3000)
      try { const p = await designLayout(info, home, { layouts: r.layouts, ask: { room, want: '', index: i } }, {}, firstAnswers(info)); (out[room] ||= {})[i] = { said: p.said, ...roomSlice(p.design, room) } } catch {}
    }
  }
  return out
}
/** A kept draft's previews made and written into it (none made while its draft is out of date). */
async function makePreviews(slug, id, flip) {
  const info = Soc.planOf(slug, id, flip), cut = Cuts.read(slug, id, flip); if (!cut || !cut.out || !cut.r || !Cuts.fresh(cut, info)) return false
  const previews = await previewsOf(info, homeOf(info.society, info.layout, flip), { layouts: cut.out.layouts, options: cut.out.options })
  const now = Cuts.read(slug, id, flip); if (!now || now.stamp !== cut.stamp || now.made !== cut.made) return false   // made again meanwhile
  Cuts.write(slug, id, flip, { ...now, out: { ...now.out, previews } }); return true
}
/** The preview kept with a first draft for this ask, when the page's home is that draft as it is (its layouts, no room's
 *  use changed, the first answers), else null. */
function keptPreview(info, b, ask) {
  if (Object.keys(cleanUses(b.uses)).length || JSON.stringify(cleanAnswers(b.answers)) !== JSON.stringify(cleanAnswers({ level: 'complete' }))) return null
  const cut = Cuts.read(info.society.slug, info.layout.id, b.flip === true); if (!cut || !cut.out || !cut.out.previews || !Cuts.fresh(cut, info)) return null
  if (JSON.stringify(sealedLayouts(b.layouts)) !== JSON.stringify(sealedLayouts(cut.out.layouts))) return null
  return (cut.out.previews[ask.room] || {})[ask.index] || null
}
/** Makes a layout's first draft: designed, drawn (after every visitor's home) and kept. */
async function makeCut(slug, id, flip) {
  const stamp = Cuts.makerStamp(), info = Soc.planOf(slug, id, flip)   // the code it is made with, as it starts
  const r = await designLayout(info, homeOf(info.society, info.layout, flip), {}, {}, firstAnswers(info))
  return keepCut(slug, id, flip, info, r, scenesFor(r, firstLooks(), true), stamp)
}
// the drafts to make, one at a time: a home opened (its draft out of date, or none) first, then the rest
const CUTQ = [], cutQueued = new Set()
let cutBusy = false, cutLive = 0, cutMade = 0, cutFailed = 0, cutPreviewed = 0, cutNow = null, cutWaiting = false
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// a Mac busy with something else (a release gate designs every home five at a time; another app): the drafts wait, so they
// never slow it (14 Nov 2026: with the drafts made beside it, the gate's biggest homes timed out)
// (0.9 of the cores since 22 Nov 2026: the containers' VM on this Mac keeps about three busy all day, and at 0.6 no draft was
// ever made; SC4X_BUSY_LOAD sets another share)
const macBusy = () => os.loadavg()[0] > os.cpus().length * (Number(process.env.SC4X_BUSY_LOAD) || 0.9)
function queueCut(slug, id, flip, soon = false) {
  const k = cutKey(slug, id, flip)
  if (cutQueued.has(k)) { if (soon) { const i = CUTQ.findIndex((j) => cutKey(j.slug, j.id, j.flip) === k); if (i > 0) CUTQ.unshift(...CUTQ.splice(i, 1)) } }
  else { cutQueued.add(k); (soon ? CUTQ.unshift : CUTQ.push).call(CUTQ, { slug, id, flip }) }
  runCuts()
}
async function runCuts() {
  if (cutBusy || process.env.SC4X_FIRST_CUTS_MAKE === '0') return   // (the tests: kept and sent, never made in the background)
  cutBusy = true
  try {
    while (CUTQ.length) {
      while (cutLive > 0 || (r3() && r3().stats().visitors > 0)) await sleep(3000)   // a visitor's home first
      while (macBusy() && process.env.SC4X_FIRST_CUTS_BUSY !== 'ignore') { cutWaiting = true; await sleep(30_000) }   // then the Mac's other work
      cutWaiting = false
      const j = CUTQ.shift(); cutQueued.delete(cutKey(j.slug, j.id, j.flip))
      try {
        const info = Soc.planOf(j.slug, j.id, j.flip), cut = Cuts.read(j.slug, j.id, j.flip), R = r3()
        if (Cuts.fresh(cut, info) && (!R || (cut.scenes && cut.scenes.every((x) => R.has(x.key))))) {
          if (!cut.out.previews) { cutNow = `${cutKey(j.slug, j.id, j.flip)} (its rooms' other layouts)`; if (await makePreviews(j.slug, j.id, j.flip)) cutPreviewed++ }
          continue }
        cutNow = cutKey(j.slug, j.id, j.flip); await makeCut(j.slug, j.id, j.flip); cutMade++
        queueCut(j.slug, j.id, j.flip, !j.flip && Cuts.opensOf(j.slug, j.id, j.flip) > 0)   // its rooms' other layouts: next for a home visitors open, else after every other draft
      } catch (e) { cutFailed++; console.warn(`[v4 external] first draft of ${cutKey(j.slug, j.id, j.flip)}:`, e.message) } finally { cutNow = null }
    }
  } finally { cutBusy = false }
}
/** Every public home's first draft that is missing or out of date, queued: the layouts the right way round first, the
 *  homes opened most first. */
function sweepCuts() {
  const jobs = []
  for (const s of Soc.publicList()) for (const l of Soc.publicSociety(s.slug).layouts) for (const flip of [false, true]) {
    try { const c = Cuts.read(s.slug, l.id, flip), ok = Cuts.fresh(c, Soc.planOf(s.slug, l.id, flip)); if (!ok || !c.out.previews) jobs.push({ slug: s.slug, id: l.id, flip, n: Cuts.opensOf(s.slug, l.id, flip), pre: ok }) } catch {}
  }
  jobs.sort((a, b) => a.pre - b.pre || a.flip - b.flip || b.n - a.n).forEach((j) => queueCut(j.slug, j.id, j.flip))   // (the drafts first, then their rooms' other layouts)
  return jobs.length
}
/** A first open's draft, as the page is sent it, or null (none kept yet: it is designed now and kept). One out of date is
 *  sent all the same and made again in the background. */
function serveCut(slug, id, flip, looks = null) {
  let info; try { info = Soc.planOf(slug, id, flip) } catch { return null }
  const cut = Cuts.read(slug, id, flip); if (!cut || !cut.out) return null
  const R = r3(), mine = ownLooks(looks), L = mine ? firstLooks() : cleanLooks(looks)
  let scenes = mine ? cut.scenes || null : null, picked = cut.out.picked
  // another look: the same draft painted in it (its 3D drawn in that look, or found drawn)
  if (!mine && cut.r) { const r = Cuts.unpack(cut.r); scenes = scenesFor(r, L); picked = pickedLooks(r, L) }
  if (R && (!scenes || !scenes.every((x) => R.has(x.key) || R.waiting(x.key)))) scenes = cut.r ? scenesFor(Cuts.unpack(cut.r), L) : null   // its drawing lost: drawn again from it
  if (!Cuts.fresh(cut, info)) queueCut(slug, id, flip, true)
  Cuts.opened(slug, id, flip)
  return { ...cut.out, picked, scene: scenes ? scenes[0].key : null, scenes }
}
/** The drafts kept on starting: their scenes kept whatever their age, each layout's own for its picture. */
function loadCuts() {
  const R = r3()
  for (const { slug, id, flip } of Cuts.all()) { const c = Cuts.read(slug, id, flip); if (!c || !c.scenes) continue; R && R.pin(c.scenes.map((x) => x.key)); if (!flip) AHEAD.set(`${slug}/${id}`, c.scenes) }
}
/** For /admin: how many drafts are made, current and out of date, and what is being made. */
function cutsStatus() {
  let fresh = 0, stale = 0, missing = 0, previewed = 0
  for (const s of Soc.publicList()) for (const l of Soc.publicSociety(s.slug).layouts) for (const flip of [false, true]) {
    try { const c = Cuts.read(s.slug, l.id, flip); if (!c) missing++; else if (Cuts.fresh(c, Soc.planOf(s.slug, l.id, flip))) { fresh++; if (c.out.previews) previewed++ } else stale++ } catch {}
  }
  return { fresh, stale, missing, previewed, previewsMade: cutPreviewed, queued: CUTQ.length, making: cutNow, waiting: cutWaiting ? `the Mac is busy (load ${os.loadavg()[0].toFixed(1)} on ${os.cpus().length} cores)` : null, made: cutMade, failed: cutFailed, stamp: Cuts.makerStamp(), kept: Cuts.DIR }
}
const cleanBack = (v) => (v && typeof v === 'object' ? { uses: cleanUses(v.uses), flip: v.flip === true, layouts: sealedLayouts(v.layouts), looks: cleanLooks(v.looks), answers: cleanAnswers(v.answers) } : null)
// a change waiting on its card for the visitor's yes (server/talk.mjs): what it is called, its room, the home it makes
const cleanPending = (v) => (v && typeof v === 'object' && v.state && typeof v.label === 'string' ? { label: v.label.slice(0, 160), room: /^r\d{1,3}$/.test(v.room) ? v.room : null, state: cleanBack(v.state) } : null)
// ---------------------------------------------------------------- a home on more than one floor (a villa)
/** A layout designed: a flat as one plan, a villa floor by floor (each floor designed by the engine on its own; v3 lays
 *  one floor), then one home: its rooms numbered on from floor to floor (the ground floor's first), each room and piece
 *  saying its floor, the ballparks added. info: Soc.planOf's. uses, layouts and ask are by the home's room ids. */
/** One room of a design as its plan draws it: the room, or every part of the open space it is in, and the pieces standing
 *  on their floors (kind, place and size only). */
export function roomSlice(d, id) {
  const r = d.rooms.find((x) => x.id === id); if (!r) return { rooms: [], items: [] }
  // a living room's plan: its living and dining parts, not the kitchen or passage open to them
  const lv = (t) => /^(living|livingDining|dining)$/.test(t)
  const rooms = d.rooms.filter((x) => (x.floor || 0) === (r.floor || 0) && (x.id === r.id || x.name === r.name || (r.joins != null && x.joins === r.joins && (!lv(r.type) || lv(x.type)))))
  const ids = new Set(rooms.map((x) => x.id))
  return { rooms: rooms.map(({ id, name, type, x, y, w, d: depth, openings }) => ({ id, name, type, x, y, w, d: depth, openings })),
    items: d.items.filter((i) => ids.has(i.room) && (!(i.z > 300) || i.kind === 'tv-unit') && !/^(curtain|light|fan|ac|panel)$/.test(i.kind)).map(({ room, kind, x, y, w, d: depth, rot }) => ({ room, kind, x, y, w, d: depth, rot })) }   // the TV unit wherever it hangs
}
export async function designLayout(info, home, lay = {}, uses = {}, answers = {}) {
  // the whole home's size and whether it is a villa go with the brief: v3 designs a villa floor by floor, and a larger home
  // has the wallpaper behind each bed in its quote (v3's js/rules_complete.js story; docs/25_baseline_rules.md)
  const brief = briefOf(answers)
  brief.signals.homeSqft = (info.layout && info.layout.carpetSqft) || undefined; if (info.floors) brief.signals.villa = true
  // the rooms laid in a room style, by label (js/room_styles.js; PD, 23 Nov 2026): only the styles there are
  const styles = answers && answers.roomStyles && typeof answers.roomStyles === 'object' ? Object.fromEntries(Object.entries(answers.roomStyles).filter(([l, id]) => typeof l === 'string' && l.length < 60 && roomStyleById(id))) : null
  if (styles && Object.keys(styles).length) brief.signals.roomStyles = styles
  const r = await designFloors(info, home, lay, uses, brief)
  r.design.catalogue = whatIsIn(r.design)
  r.tier = homeTier(info)   // the home's own look, by its size: its 3D's wardrobes, kitchen and TV wall (v3Looks)
  if (brief.signals.roomStyles) r.roomStyles = brief.signals.roomStyles
  return r
}
// what the home holds from the catalogue, counted as a visitor reads it, and the pieces they liked that did not fit
function whatIsIn(d) {
  const n = (kinds) => d.items.filter((i) => kinds.includes(i.kind)).length
  // the units a visitor would count: cabinets, wardrobes, lofts, TV units, vanities and feature walls (not the fillers and loft sides that finish them)
  const feature = d.items.filter((i) => i.kind === 'panel' && /wall|mirror|moulding|dado|partition/i.test(i.name) && !/loft|filler/i.test(i.name)).length
  return { units: n(['cabinet', 'wardrobe', 'loft', 'tv-unit', 'vanity']) + feature, furniture: n(['sofa', 'bed', 'dining', 'coffee-table', 'side-table', 'chair']) + d.items.filter((i) => i.kind === 'furniture' && i.z < 900).length,
    curtains: n(['curtain']), fixtures: n(['fan', 'light', 'ac']), appliances: n(['appliance']), ceilings: new Set(d.rooms.filter((r) => r.ceiling).map((r) => `${r.floor || 0}.${r.joins ?? r.id}`)).size,
    release: loadCatalogue().releaseAt ? loadCatalogue().releaseAt.slice(0, 10) : null }
}
// a stated budget on a villa: each floor is designed (and fitted, js/budget_fit.js) to its share, by the floor area it
// has, not to the whole budget; if the floors come to more than the budget allows (PD's rule: at most min(₹50,000, 5%)
// over), each floor's share is cut by the excess and the floors designed again, once
export const budgetShares = (floors, budget) => {
  const area = floors.map((f) => f.plan.rooms.filter((r) => r.type !== 'balcony').reduce((t, r) => t + r.w * r.d, 0)), all = area.reduce((a, b) => a + b, 0) || 1
  return area.map((a) => Math.round((budget * a) / all))
}
export const overBy = (budget) => Math.min(50_000, budget * 0.05)
async function designFloors(info, home, lay, uses, brief) {
  const floors = info.floors || [{ level: 0, name: null, plan: info.plan, names: info.names, offset: [0, 0] }]
  const budget = brief.signals.budgetPeak < NO_BUDGET ? brief.signals.budgetPeak : 0
  // a villa's staircases (v3's, server/stairs.mjs): each stands on its floor's design, the opening over it kept clear on
  // the floor above, in canvas feet
  const stairs = info.floors ? placeStairs(info.floors) : [], ft = (mm) => +(mm / MM).toFixed(3)
  const placeOn = (f) => ({ stairs: stairs.filter((s) => s.level === f.level).map((s) => ({ id: s.id, x: canvasFt(s.cx), y: canvasFt(s.cy), rot: s.rot, turn: s.turn })),
    voids: stairs.filter((s) => s.above === f.level).flatMap((s) => s.cut).map((q) => ({ x: canvasFt(q.x), y: canvasFt(q.y), w: ft(q.w), h: ft(q.h) })) })
  // the staircase under a floor, on that floor's canvas, with the stair hall it stands in: v3 cuts the floor's slab by it
  const belowOf = (f) => { const s = stairs.find((x) => x.above === f.level); if (!s) return null
    const lower = info.floors.find((x) => x.level === s.level), h = lower.plan.rooms[s.hall[0]], [dx, dy] = s.rel
    return { id: s.id, x: canvasFt(s.cx - dx), y: canvasFt(s.cy - dy), rot: s.rot, turn: s.turn, hall: { x: canvasFt(h.x - dx), y: canvasFt(h.y - dy), w: ft(h.w), h: ft(h.d) } } }
  const run = async (targets) => {
    const parts = [], used = { beds: new Set(), papers: new Set(), bedrooms: 0 }
    let base = 0
    for (const [k, f] of floors.entries()) {
      const n = f.plan.rooms.length, b = base
      const local = (id) => { const m = /^r(\d+)$/.exec(String(id || '')); const k = m ? Number(m[1]) : 0; return k > b && k <= b + n ? `r${k - b}` : null }
      const fu = {}, fl = {}
      for (const [id, u] of Object.entries(uses || {})) if (local(id)) fu[local(id)] = u
      for (const [id, t] of Object.entries(lay.layouts || {})) if (local(id)) fl[local(id)] = t
      const ask = lay.ask && local(lay.ask.room) ? { ...lay.ask, room: local(lay.ask.room) } : null
      // a villa's floors are one home: each floor after the first knows the bed lines, wallpapers and bedrooms of the floors
      // below it, so no two bedrooms share a bed or a paper and the bedroom colours go on round the theme (PD, 14 and 15 Nov
      // 2026: colours may repeat past four bedrooms, papers never; v3's js/hl_reveal.js bedIdFor, js/rules_complete.js story)
      const fb = { ...brief, signals: { ...brief.signals, ...(targets ? { budgetPeak: targets[k] } : {}), ...(info.floors && k ? { usedBeds: [...used.beds], usedPapers: [...used.papers], bedroomsBefore: used.bedrooms } : {}) } }
      const r = await designHome(withUses(f.plan, fu), home, { layouts: fl, ask }, f.names ? { names: f.names, base: f.plan } : null, fb, placeOn(f))
      // (a bed: V1's, hlf_..._bed_..., or SKU Creator V2's HomeLane bed, the store's bed category 0102: v2p_hls_fur_0102_...; 16 Nov 2026)
      if (r.home) { const beds = ((r.home.design || {}).skus || []).filter((x) => !x.prop && /_bed_|^v2p_hls_fur_0102_/i.test(x.id || '')); beds.forEach((x) => used.beds.add(x.id)); used.bedrooms += beds.length
        for (const rm of (r.home.plan || {}).rooms || []) { const a = rm.accent || {}; if (a.hl) used.papers.add(a.hl); if (a.offer && a.offer.hl) used.papers.add(a.offer.hl) } }
      parts.push({ f, base: b, r, asked: !!ask }); base += n
    }
    return parts
  }
  let targets = budget && floors.length > 1 ? budgetShares(floors, budget) : null
  let parts = await run(targets)
  if (targets) {
    const total = parts.reduce((t, p) => t + (p.r.payable || 0), 0)
    if (total > budget + overBy(budget)) { targets = targets.map((t) => Math.round((t * budget) / total)); parts = await run(targets) }
  }
  if (!info.floors) { const r = parts[0].r; r.design.missed = notPlaced(brief, r.design, r.laid); return r }
  const shift = (b) => (x) => (typeof x === 'string' && /^r\d+$/.test(x) ? `r${Number(x.slice(1)) + b}` : x)
  const rooms = [], items = [], highlights = [], layouts = {}, options = {}
  let from = 0, to = 0, priced = true
  for (const { f, base: b, r } of parts) {
    const m = shift(b)
    rooms.push(...r.design.rooms.map((x) => ({ ...x, id: m(x.id), floor: f.level })))
    items.push(...r.design.items.map((x) => ({ ...x, id: `${x.id}f${f.level}`, room: m(x.room), floor: f.level })))
    highlights.push(...r.design.highlights.map((h) => ({ ...h, room: m(h.room) })))
    for (const [k, v] of Object.entries(r.layouts || {})) layouts[m(k)] = v
    for (const [k, v] of Object.entries(r.options || {})) options[m(k)] = v
    if (r.design.ballpark) { from += r.design.ballpark.from; to += r.design.ballpark.to } else priced = false
  }
  const d0 = parts[0].r.design
  // a villa's liked pieces go on whichever floor has their room: one missed only if no floor has it
  const design = { ...d0, rooms, items, highlights, ballpark: priced ? { from, to } : null, missed: notPlaced(brief, { items }, parts.flatMap((p) => p.r.laid || [])),
    home: { ...d0.home, bedrooms: rooms.filter((x) => x.type === 'bedroom').length, rooms: rooms.length, sqft: parts.reduce((t, p) => t + (p.r.design.home.sqft || 0), 0) },
    floors: parts.map(({ f, base: b, r }) => ({ level: f.level, name: f.name, rooms: r.design.rooms.map((x) => shift(b)(x.id)) })),
    // the staircases as a plan draws them: its treads and landing and the line up it on its floor, the opening over it on
    // the floor above with a rail on its open edges (mm, on each floor's own plan)
    stairs: stairs.map((s) => ({ floor: s.level, steps: s.steps.map((q) => ({ x: Math.round(q.x), y: Math.round(q.y), w: Math.round(q.w), d: Math.round(q.h), ...(q.landing ? { landing: true } : {}) })),
      line: s.line.map((p) => p.map(Math.round)) })),
    voids: stairs.map((s) => ({ floor: s.above, rects: s.cut.map((q) => ({ x: Math.round(q.x), y: Math.round(q.y), w: Math.round(q.w), d: Math.round(q.h) })), open: s.open.map((e) => e.map(Math.round)) })) }
  return { design, layouts, options, said: parts.find((p) => p.asked)?.r.said ?? null, payable: parts.reduce((t, p) => t + (p.r.payable || 0), 0), budgets: targets,
    floors: parts.map(({ f, base: b, r }) => ({ level: f.level, name: f.name, offset: f.offset, base: b, home: r.home, labels: r.labels, design: r.design, below: belowOf(f) })) }
}
/** A floor of a villa as v3 opens it to draw it: over the staircase it is reached by (js/floors.js cuts its slab and
 *  rails the opening), as a home of two floors whose ground floor is that stair in its stair hall and nothing else, the
 *  floor itself above it and on the canvas. server/bake-page.js takes the floor below out of the scene again. */
function overStairs(f) {
  if (!f.home || !f.below) return f.home
  const b = f.below
  return { ...f.home, plan: { status: 'final', source: 'stairs', missed: [], rooms: [{ label: 'Stair hall', rtype: 'passage', role: null, group: null, ...b.hall }], openings: [] },
    design: { modules: [], skus: [{ id: b.id, x: b.x, y: b.y, rot: b.rot, mount: 0, prop: true, accepted: false, turn: b.turn }], rugs: [] },
    floors: [{ level: 1, name: f.name, plan: f.home.plan, design: f.home.design, notes: f.home.notes || [] }], floorActive: 1 }   // the floor just above it, whichever it is
}
/** The scenes of a designed home in the looks given: one, or one a floor, each with where it sits over the ground floor
 *  (feet, on its plan). Each is drawn now or found drawn. */
function scenesFor(r, looks, low = false) {
  const floors = r.floors || [{ level: 0, name: null, offset: [0, 0], base: 0, home: r.home, labels: r.labels, design: r.design }]
  const out = floors.map((f) => ({ key: sceneFor({ home: overStairs(f), labels: f.labels, design: f.design, tier: r.tier }, looks, f.base, f.level, low), level: f.level, name: f.name, offset: [f.offset[0] / MM, f.offset[1] / MM] }))
  return out.every((x) => x.key) ? out : null
}
const sealedLayouts = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([k, t]) => /^r\d{1,3}$/.test(k) && typeof t === 'string').slice(0, 40)) : {})
const homeOf = (s, l, flip) => ({ name: `${s.name}, ${l.name}`, society: s.name, layout: l.name, carpetSqft: l.carpetSqft, flipped: !!flip })
// a room changed to another use (a bedroom as a study): the plan with that room's type changed
const USES = ['bedroom', 'study', 'dressing', 'puja', 'store']
function withUses(plan, uses) {
  if (!uses || typeof uses !== 'object') return plan
  const rooms = plan.rooms.map((r, i) => { const u = uses[`r${i + 1}`]; return u && USES.includes(u) && USES.includes(r.type) ? { ...r, type: u } : r })
  return { ...plan, rooms }
}
const cleanUses = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).filter(([k, u]) => /^r\d{1,3}$/.test(k) && USES.includes(u)).slice(0, 40)) : {})

// ---------------------------------------------------------------- serving
const gz = (req) => /\bgzip\b/.test(req.headers['accept-encoding'] || '')
function sendBody(req, res, code, type, body, headers = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body)
  const zip = gz(req) && buf.length > 1024 && !/gltf|octet|image\//.test(type)
  res.writeHead(code, { 'content-type': type, 'x-content-type-options': 'nosniff', ...(zip ? { 'content-encoding': 'gzip', vary: 'accept-encoding' } : {}), ...headers })
  res.end(zip ? gzipSync(buf, { level: 6 }) : buf)
}
const sendJson = (req, res, code, body, headers) => sendBody(req, res, code, 'application/json', JSON.stringify(body), { 'cache-control': 'no-store', ...headers })
async function readBody(req, limit = 64_000) {
  const chunks = []; let n = 0
  for await (const c of req) { n += c.length; if (n > limit) throw Object.assign(new Error('too large'), { status: 413 }); chunks.push(c) }
  try { return JSON.parse(Buffer.concat(chunks).toString() || '{}') } catch { throw Object.assign(new Error('bad JSON'), { status: 400 }) }
}
// a page with a lock on what it may load (its own scripts, styles and models; no other site)
const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; connect-src 'self' blob: data:; script-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
const zipped = new Map()
function sendFile(req, res, file) {
  const st = statSync(file), key = `${file}:${st.mtimeMs}`, type = MIME[path.extname(file)] || IMG[path.extname(file)] || 'application/octet-stream'
  const headers = { 'content-type': type, 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache', ...(type.startsWith('text/html') ? { 'content-security-policy': CSP } : {}) }
  if (gz(req) && !IMG[path.extname(file)]) {
    if (!zipped.has(key)) zipped.set(key, gzipSync(readFileSync(file), { level: 9 }))
    res.writeHead(200, { ...headers, 'content-encoding': 'gzip', vary: 'accept-encoding' }); return res.end(zipped.get(key))
  }
  res.writeHead(200, headers); res.end(readFileSync(file))
}
const fileOfPage = ([dir, name]) => (dir ? path.join(dir, name) : name)
// the page, at a society's or a home's own address (/meridian-park, /meridian-park/d2): its title, description and the
// picture a link shows when shared (a chat app's preview) are that society's or home's. Search engines are asked to
// leave it out: it is for residents a link is sent to
const escAttr = (v) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
function pageMeta(slug, layoutId) {
  if (!slug) return { title: 'Your home, designed | HomeLane', description: 'Tell us your society and your flat. Your home opens designed, room by room, in 3D. Walk through it and change it just by asking.', picture: null }
  let soc; try { soc = Soc.publicSociety(slug) } catch {
    const c = Dir.closedSociety(slug); if (!c || layoutId) return null
    const where = [c.township, c.locality, c.city].filter(Boolean).join(', ')
    return { title: `${c.name}: your home, designed | HomeLane`, description: `${c.name}${where ? `, ${where}` : ''}. See a home like yours designed room by room in 3D, and ask us to open yours.`, picture: null }
  }
  const where = [soc.township, soc.locality].filter(Boolean).join(', '), kind = soc.kind === 'villas' ? 'villa' : 'home'
  if (!layoutId) return { title: `${soc.name}: your ${kind}, designed | HomeLane`, description: `${soc.name}${where ? `, ${where}` : ''}. Open your ${kind} designed room by room in 3D, walk through it and change it by asking.`, picture: `/api/societies/${soc.slug}/picture` }
  const l = soc.layouts.find((x) => x.id === layoutId); if (!l) return null
  return { title: `${l.name} at ${soc.name}, designed | HomeLane`, description: `${l.name}, ${l.carpetSqft.toLocaleString('en-IN')} sq ft, ${l.bhk} BHK at ${soc.name}: designed room by room in 3D. Walk through it and change it by asking.`, picture: `/api/societies/${soc.slug}/layouts/${l.id}/picture` }
}
function sendPage(req, res, meta) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').replace(/[^a-z0-9.:\-[\]]/gi, ''), proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'
  const tags = [`<meta name="description" content="${escAttr(meta.description)}">`, '<meta name="robots" content="noindex">', `<meta property="og:title" content="${escAttr(meta.title)}">`,
    `<meta property="og:description" content="${escAttr(meta.description)}">`, '<meta property="og:type" content="website">', '<meta property="og:site_name" content="HomeLane">',
    ...(meta.picture ? [`<meta property="og:image" content="${proto}://${host}${meta.picture}">`, '<meta name="twitter:card" content="summary_large_image">'] : [])].join('\n')
  const html = readFileSync(path.join(WEB, 'index.html'), 'utf8').replace(/<title>[^<]*<\/title>/, `<title>${escAttr(meta.title)}</title>`).replace(/<meta name="description"[^>]*>/, tags)
  sendBody(req, res, 200, 'text/html; charset=utf-8', html, { 'content-security-policy': CSP, 'cache-control': 'no-cache' })
}

export function handler() {
  return async (req, res) => {
    const url = new URL(req.url, 'http://localhost'), origin = req.headers.origin, ip = req.socket.remoteAddress || '-'
    const send = (code, body, headers) => sendJson(req, res, code, body, headers)
    try {
      if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }   // same origin only: no cross-site calls are invited
      if (url.pathname.startsWith('/api/') && !originOk(origin)) return send(403, { error: 'origin not allowed' })
      if (req.method === 'POST' && !/^application\/json\b/.test(req.headers['content-type'] || '')) return send(415, { error: 'JSON only' })

      // ---------------------------------------------------------------- for visitors
      if (req.method === 'GET' && url.pathname === '/') return sendPage(req, res, pageMeta(null))
      if (PAGES[url.pathname]) return sendFile(req, res, fileOfPage(PAGES[url.pathname]))
      // a society's or a home's own address: the page, with its title and picture
      const pg = req.method === 'GET' && !ADMIN_PAGES[url.pathname] && url.pathname.match(/^\/([a-z0-9][a-z0-9-]{0,47})(?:\/([a-z0-9][a-z0-9-]{0,23})(?:\/flip)?)?\/?$/)
      if (pg && !['api', 'vendor', 'assets'].includes(pg[1])) { const m = pageMeta(pg[1], pg[2]); if (m) return sendPage(req, res, m) }
      const vend = url.pathname.match(/^\/vendor\/([A-Za-z0-9.]+\.js)$/)
      if (vend && VENDOR_FILES.has(vend[1])) return sendFile(req, res, path.join(VENDOR, vend[1]))
      if (url.pathname === '/api/health') return send(200, PUBLIC ? { ok: true } : { ok: true, societies: Soc.list().length, talk: TALK_MODEL, key: !!claudeKey() })
      // signing in: a mobile number, then the one-time code (always 1234 here: a prototype, no SMS goes out)
      const me = Auth.sessionOf(req)
      if (url.pathname === '/api/auth/me') return send(200, me ? { signedIn: true, phone: Auth.masked(me.last4) } : { signedIn: false })
      if (req.method === 'POST' && url.pathname === '/api/auth/otp') {
        if (limited(ip, 'otp', 10)) return send(429, { error: 'Too many codes asked for. Give it a minute.' })
        const phone = Auth.phoneOf((await readBody(req, 2_000)).phone)
        if (!phone) return send(400, { error: 'Enter your 10-digit mobile number.' })
        return send(200, { sent: true, to: Auth.masked(phone.slice(-4)), length: Auth.OTP.length, resendIn: 30 })
      }
      if (req.method === 'POST' && url.pathname === '/api/auth/verify') {
        if (limited(ip, 'verify', 20)) return send(429, { error: 'Too many tries. Give it a minute.' })
        const b = await readBody(req, 2_000), phone = Auth.phoneOf(b.phone)
        if (!phone) return send(400, { error: 'Enter your 10-digit mobile number.' })
        if (String(b.otp || '').trim() !== Auth.OTP) return send(401, { error: 'That code doesn\'t match. Check it and try again.' })
        return send(200, { signedIn: true, phone: Auth.masked(phone.slice(-4)) }, { 'set-cookie': Auth.cookie(Auth.issue(phone), req) })
      }
      if (req.method === 'POST' && url.pathname === '/api/auth/logout') return send(200, { signedIn: false }, { 'set-cookie': Auth.cookie(null, req) })
      if (Auth.gated(url.pathname) && !me) return send(401, { error: 'Sign in with your mobile number to continue.', login: true })
      const drawn = (slug) => { try { return Soc.publicSociety(slug).layouts.some((l) => AHEAD.has(`${slug}/${l.id}`)) } catch { return false } }
      if (url.pathname === '/api/societies') return send(200, { societies: Soc.publicList().map((s) => ({ ...s, picture: drawn(s.slug) })), looks: looksNow().view, questions: QUESTIONS })
      // every society a visitor can look for, open or not yet: the landing page's search, map and list
      if (url.pathname === '/api/directory') return send(200, { societies: Dir.list(drawn) }, { 'cache-control': 'public, max-age=300' })
      // the pieces of one kind a visitor can say yes to, as photos
      const pk = url.pathname.match(/^\/api\/pieces\/([a-z]{3,8})$/)
      if (pk) return KINDS[pk[1]] ? send(200, { kind: pk[1], name: KINDS[pk[1]].name, pieces: piecesOf(pk[1]) }) : send(404, { error: 'No such kind.' })
      const ph = url.pathname.match(/^\/api\/photo\/(p[A-Za-z0-9_-]{12})$/)
      if (ph) { const f = await photoFile(ph[1]); if (!f) return send(404, { error: 'No photo.' }); res.writeHead(200, { 'content-type': f.endsWith('.webp') ? 'image/webp' : 'image/png', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=604800' }); return res.end(readFileSync(f)) }
      const sim = url.pathname.match(/^\/api\/societies\/([a-z0-9-]{1,48})\/similar$/)
      if (sim) { const c = Dir.closedSociety(sim[1]); if (!c) return send(404, { error: 'No such society.' }); const bhk = Number(url.searchParams.get('bhk')) || c.bhk[0] || 3; return send(200, { like: Dir.similar(bhk, c.kind) }) }
      const ak = url.pathname.match(/^\/api\/societies\/([a-z0-9-]{1,48})\/ask$/)
      if (ak && req.method === 'POST') { if (limited(ip, 'ask', 6)) return send(429, { error: 'Thank you, we have it.' }); if (!Dir.closedSociety(ak[1])) return send(404, { error: 'No such society.' }); return send(200, { count: Dir.ask(ak[1]) }) }
      // the landing page's home: a layout drawn ahead
      if (url.pathname === '/api/showcase') {
        const R = r3(), hit = R && [...AHEAD].find(([, x]) => x.every((f) => R.has(f.key))); if (!hit) return send(200, { scene: null })
        const [slug, id] = hit[0].split('/'), s = Soc.publicSociety(slug), l = s.layouts.find((x) => x.id === id)   // its names for the caption: the society's page needs a sign-in
        return send(200, { at: hit[0], scene: hit[1][0].key, scenes: hit[1], society: s.name, layout: l ? l.name : null })
      }
      // a society's building, the builder's own photograph: the cards, the search, its page (no sign-in, like its picture)
      const pp = url.pathname.match(/^\/api\/societies\/([a-z0-9-]{1,48})\/photo$/)
      if (pp) { const f = Dir.photoFile(pp[1]); if (!f) return send(404, { error: 'No photo.' }); res.writeHead(200, { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=86400' }); return res.end(readFileSync(f)) }
      const lp = url.pathname.match(/^\/api\/societies\/([a-z0-9-]{1,48})\/(?:layouts\/([a-z0-9-]{1,24})\/)?picture$/)
      if (lp) { const R = r3(), x = lp[2] ? AHEAD.get(`${lp[1]}/${lp[2]}`) : [...AHEAD].find(([k]) => k.startsWith(`${lp[1]}/`))?.[1], key = x && x[0].key; if (!R || !key || !R.has(key)) return send(404, { error: 'No picture yet.' }); return sendScene(req, res, key, 'picture') }
      const fn = url.pathname.match(/^\/api\/finish\/([0-9a-f]{16})$/)
      if (fn) { const R = r3(), f = R && R.finish(fn[1]); if (!f) return send(404, { error: 'No such finish.' }); res.writeHead(200, { 'content-type': 'image/webp', 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=31536000, immutable' }); return res.end(readFileSync(f)) }
      const sc = url.pathname.match(/^\/api\/home\/scene\/([0-9a-f]{32})(?:\/(meta|picture))?$/)
      if (sc) return sendScene(req, res, sc[1], sc[2])
      const sm = url.pathname.match(/^\/api\/societies\/([a-z0-9-]{1,48})$/)
      if (sm) { try { return send(200, { society: { ...Soc.publicSociety(sm[1]), open: true } }) } catch (e) { const c = Dir.closedSociety(sm[1]); if (c) return send(200, { society: c }); throw e } }
      const fm = url.pathname.match(/^\/api\/societies\/([a-z0-9-]{1,48})\/flat$/)
      if (fm) return send(200, Soc.findFlat(fm[1], String(url.searchParams.get('tower') || '').slice(0, 8), String(url.searchParams.get('number') || '').slice(0, 8)))
      if (req.method === 'POST' && url.pathname === '/api/home/design') {
        const b = await readBody(req, 64_000), preview = b.preview === true
        // a first open: the home's first draft, made ahead, at once
        const first = !preview && firstOpen(b), cut = first && serveCut(String(b.society || ''), String(b.layout || ''), b.flip === true, b.looks)
        if (cut) return send(200, cut)
        // a room's other layout, previewed (PD, 7 Nov 2026: tap a room, see the layouts it takes): designed as asked but not
        // drawn in 3D, and only that room's floor plan back; the design stays cached, so choosing it after is quick
        if (preview ? limited(ip, 'preview', PREVIEW_LIMIT) : limited(ip, 'design', DESIGN_LIMIT)) return send(429, { error: 'Too many homes at once. Give it a minute.' })
        const info = Soc.planOf(String(b.society || ''), String(b.layout || ''), b.flip === true), { society, layout } = info
        const ask = b.ask && typeof b.ask === 'object' ? { room: String(b.ask.room || '').slice(0, 5), want: String(b.ask.want || '').slice(0, 10), ...(Number.isInteger(b.ask.index) ? { index: b.ask.index } : {}) } : null
        const answers = designAnswers(b.answers, info)
        if (preview && !ask) return send(400, { error: 'A preview is of one room\'s layout.' })
        // a room's other layout on the first draft as it is: the one designed ahead with the draft, at once; the same
        // layout designed again behind it and its 3D drawn ahead, so choosing it is as quick as before
        const kept = preview && ask && Number.isInteger(ask.index) && keptPreview(info, b, ask)
        if (kept) { cutLive++; designLayout(info, homeOf(society, layout, b.flip === true), { layouts: sealedLayouts(b.layouts), ask }, {}, designAnswers(b.answers, info)).then((r) => scenesFor(r, cleanLooks(b.looks), 'pre')).catch(() => {}).finally(() => { cutLive-- }); return send(200, kept) }
        const stamp = Cuts.makerStamp()
        cutLive++
        let r; try { r = await designLayout(info, homeOf(society, layout, b.flip === true), { layouts: sealedLayouts(b.layouts), ask }, cleanUses(b.uses), answers) } finally { cutLive-- }
        // its 3D drawn ahead too (PD, 21 Nov 2026: "pre-bake the previewed layouts"), after the visitors' own homes and before
        // the drafts drawn ahead, so choosing it brings its exact 3D at once (the design is the designer's, cached)
        if (preview) { try { scenesFor(r, cleanLooks(b.looks), 'pre') } catch {} return send(200, { said: r.said, ...roomSlice(r.design, ask.room) }) }
        const scenes = scenesFor(r, cleanLooks(b.looks))
        if (first && ownLooks(b.looks)) keepCut(society.slug, layout.id, b.flip === true, info, r, scenes, stamp).catch(() => queueCut(society.slug, layout.id, b.flip === true, true))   // the first open was its draft
        const { story: _story, ...told } = answers   // the story is the page's look, not an answer
        return send(200, { design: r.design, layouts: r.layouts, said: r.said, options: r.options, answers: told, picked: pickedLooks(r, b.looks), scene: scenes ? scenes[0].key : null, scenes })
      }
      if (req.method === 'POST' && url.pathname === '/api/home/talk') {
        if (limited(ip, 'talk', TALK_LIMIT)) return send(429, { error: 'Lots of messages at once. Give it a minute.' })
        const b = await readBody(req, 48_000)
        const slug = String(b.society || ''), lid = String(b.layout || ''), here = Soc.planOf(slug, lid, b.flip === true), { society, layout } = here
        const looks = looksNow().view
        // the home designed again on the server: with rooms used otherwise, flipped or not, a room's layout asked for
        const design = (uses, flip, ask, layouts, answers) => designLayout(Soc.planOf(slug, lid, flip), homeOf(society, layout, flip), { layouts, ask }, uses, designAnswers(answers, here))
        let out
        cutLive++
        try {
          out = await talk({ message: String(b.message || '').slice(0, 1200), history: Array.isArray(b.history) ? b.history.slice(-12) : [], society, layout,
            looks, now: cleanLooks(b.looks), uses: cleanUses(b.uses), flip: b.flip === true, layouts: sealedLayouts(b.layouts), answers: cleanAnswers(b.answers), back: cleanBack(b.back), pending: cleanPending(b.pending), design })
        } catch (e) {   // Claude's own errors stay on this Mac: a visitor is told plainly
          const slow = /timeout|timed out/i.test(`${e?.name || ''} ${e?.message || ''}`)   // the 45 s cut-off (server/talk.mjs)
          if (!slow && (e?.status === 503 || !e?.status || !e?.error)) throw e
          console.warn('[v4 external] talk:', String(e.message).slice(0, 300)); return send(503, { error: 'I couldn\'t answer just now. Try again in a moment, or change your home from the panel below.' })
        } finally { cutLive-- }
        const { _home, _labels, _design, _floors, ...said } = out
        const made = _home || _floors ? { home: _home, labels: _labels, design: _design, floors: _floors, tier: homeTier(here) } : null
        const scenes = made ? scenesFor(made, out.looks) : null   // a villa's homes are its floors'
        return send(200, { ...said, ...(made ? { picked: pickedLooks(made, out.looks) } : {}), scene: scenes ? scenes[0].key : null, scenes })
      }
      // a room made real (PD, 10 Dec 2026): 5 credits a visitor, one a room; the queue; each view only to the account that asked
      if (url.pathname === '/api/renders' || url.pathname.startsWith('/api/renders/')) {
        const acct = Auth.accountOf(req), R = renders()   // (signed in: /api/renders is gated)
        const home = (q) => ({ society: String(q.society || '').slice(0, 48), layout: String(q.layout || '').slice(0, 24), flip: q.flip === true || q.flip === '1' || q.flip === 'true' })
        if (req.method === 'GET' && url.pathname === '/api/renders') return send(200, R.state(acct, home(Object.fromEntries(url.searchParams))))
        if (req.method === 'POST' && url.pathname === '/api/renders') {
          if (limited(ip, 'render', RENDER_LIMIT)) return send(429, { error: 'Lots of asks at once. Give it a minute.' })
          const b = await readBody(req, 64_000), h = home(b), room = String(b.room || '')
          if (!/^r\d{1,3}$/.test(room)) return send(400, { error: 'Pick a room first.' })
          const plan = Soc.planOf(h.society, h.layout, h.flip), pr = ((plan.plan || {}).rooms || [])[Number(room.slice(1)) - 1]   // (a public home, or a 404; its rooms are r1, r2 … in the plan's order)
          if (pr && !REAL_ROOMS.includes(pr.type)) return send(400, { error: 'Room views are for the rooms we design: the living, the kitchen, the bedrooms and the like.' })
          const s = { ...h, uses: b.uses && typeof b.uses === 'object' ? b.uses : {}, layouts: b.layouts && typeof b.layouts === 'object' ? b.layouts : {}, looks: b.looks && typeof b.looks === 'object' ? b.looks : {},
            answers: b.answers && typeof b.answers === 'object' ? b.answers : {}, roomName: String(b.roomName || '').replace(/[^\p{L}\p{N} '&-]/gu, '').slice(0, 40) || null }
          const out = R.ask(acct, s, room)
          return out.error ? send(out.status || 400, { error: out.error, credits: R.credits(acct) }) : send(200, { ...out, credits: R.credits(acct) })
        }
        const rf = url.pathname.match(/^\/api\/renders\/([0-9a-f]{16})\/(r\d{1,3})$/), f = rf && R.file(acct, rf[1], rf[2])
        if (!f) return send(404, { error: 'No such view.' })
        res.writeHead(200, { 'content-type': 'image/jpeg', 'x-content-type-options': 'nosniff', 'cache-control': 'private, max-age=86400', 'content-length': statSync(f).size })
        return createReadStream(f).pipe(res)
      }
      const hm = url.pathname.match(/^\/api\/home\/model\/(m[A-Za-z0-9_-]{12})$/)
      if (hm) {
        const code = MODELS.get(hm[1]), b64 = code && loadCatalogue().glb.get(code)
        if (!b64) return send(404, { error: 'no model' })
        res.writeHead(200, { 'content-type': 'model/gltf-binary', 'cache-control': 'public, max-age=86400' }); return res.end(Buffer.from(b64, 'base64'))
      }
      if (PUBLIC) return send(404, { error: 'not found' })

      // ---------------------------------------------------------------- this Mac only: societies, their sheets, tracing
      if (ADMIN_PAGES[url.pathname]) return sendFile(req, res, fileOfPage(ADMIN_PAGES[url.pathname]))
      if (url.pathname === '/api/admin/first-cuts' && req.method === 'GET') return send(200, cutsStatus())
      if (url.pathname === '/api/admin/first-cuts' && req.method === 'POST') {
        const b = await readBody(req, 2_000), only = String(b.only || ''), [os, oid] = only.split('/')
        let n = 0
        if (!only) n = sweepCuts()
        else for (const s of Soc.publicList()) { if (s.slug !== os) continue; for (const l of Soc.publicSociety(s.slug).layouts) { if (oid && l.id !== oid) continue
          for (const flip of [false, true]) { if (b.force === true || !Cuts.fresh(Cuts.read(s.slug, l.id, flip), Soc.planOf(s.slug, l.id, flip))) { queueCut(s.slug, l.id, flip, true); n++ } } } }
        return send(200, { ...cutsStatus(), asked: n })
      }
      if (url.pathname === '/api/admin/societies' && req.method === 'GET') return send(200, { societies: Soc.list().map(adminSociety) })
      if (url.pathname === '/api/admin/societies' && req.method === 'POST') { const b = await readBody(req, 4_000); return send(200, { society: adminSociety(Soc.addSociety(b)) }) }
      if (url.pathname === '/api/admin/corpus') return send(200, { projects: Soc.corpusProjects() })
      if (url.pathname === '/api/admin/asks') return send(200, { asks: Dir.asked() })
      if (req.method === 'POST' && url.pathname === '/api/admin/import') { const b = await readBody(req, 4_000); return send(200, { society: adminSociety(Soc.importProject(String(b.project || ''))) }) }
      const al = url.pathname.match(/^\/api\/admin\/societies\/([a-z0-9-]{1,48})\/layouts$/)
      if (al && req.method === 'POST') { const b = await readBody(req, 12_000_000); const l = Soc.addLayout(al[1], b); return send(200, { layout: adminLayout(Soc.get(al[1]), l) }) }
      const am = url.pathname.match(/^\/api\/admin\/societies\/([a-z0-9-]{1,48})\/layouts\/([a-z0-9-]{1,24})\/(firstcut|status|sheet)$/)
      if (am) {
        const s = Soc.get(am[1]), l = Soc.layoutOf(s, am[2])
        if (am[3] === 'sheet') return sendSheet(res, l)
        if (req.method !== 'POST') return send(405, { error: 'POST' })
        if (am[3] === 'firstcut') {
          if (l.status === 'checked') return send(409, { error: 'This layout is public: take it back to a draft before Claude traces it again.' })
          const r = await firstCut(l)
          // a villa's floors are small on its sheet: their doors and windows read again, floor by floor, enlarged
          if (Soc.floorsOf(r.trace)) { const o = await openingsPass(l, r.trace); r.trace = o.trace; r.usage = { input_tokens: r.usage.input_tokens + o.usage.input_tokens, output_tokens: r.usage.output_tokens + o.usage.output_tokens } }
          Soc.applyFacts(am[1], am[2], r.facts, r.labels, r.notes)
          Soc.keepFirstCut(am[1], am[2], r.trace, { model: r.model, notes: r.notes })
          const saved = Soc.setTrace(am[1], am[2], r.trace, 'claude')
          return send(200, { layout: adminLayout(Soc.get(am[1]), saved), scale: r.scale, notes: r.notes, oneUnit: r.oneUnit, tokens: { in: r.usage.input_tokens, out: r.usage.output_tokens } })
        }
        const { status } = await readBody(req, 4_000)
        const saved = Soc.setStatus(am[1], am[2], status, 'the admin page')
        return send(200, { layout: adminLayout(Soc.get(am[1]), saved) })
      }
      // v5's plan lab, on the societies' layouts (prototype-5/web/lab.js reads and writes these)
      if (url.pathname === '/api/lab/sheets') {
        const sheets = Soc.list().flatMap((s) => s.layouts.filter((l) => l.status !== 'hidden').map((l) => ({ ...Soc.labSheet(s, l), traces: {}, feedback: null, edit: Soc.labEdit(s, l) })))
        return send(200, { sheets })
      }
      const lm = url.pathname.match(/^\/api\/lab\/(sheet|image)\/([a-z0-9-]{1,80})$/)
      if (lm) {
        const id = Soc.labId(lm[2]); if (!id) return send(404, { error: 'no such sheet' })
        const s = Soc.get(id.slug), l = Soc.layoutOf(s, id.layout)
        if (lm[1] === 'image') return sendSheet(res, l)
        return send(200, { sheet: Soc.labSheet(s, l), feedback: null, edit: Soc.labEdit(s, l) })
      }
      if (req.method === 'POST' && url.pathname === '/api/lab/plan') {
        const { id, plan } = await readBody(req, 400_000)
        const at = Soc.labId(id); if (!at) return send(404, { error: 'no such sheet' })
        const l = Soc.setTrace(at.slug, at.layout, plan === null ? null : { ...plan, from: plan.from === 'claude' ? 'claude' : 'hand' }, 'hand')
        return send(200, { ok: true, edit: l.trace ? { id, ...l.trace, size: l.sheet.size, saved: l.tracedAt } : null })
      }
      if (req.method === 'POST' && url.pathname === '/api/lab/feedback') return send(200, { ok: true, feedback: null })
      return send(404, { error: 'not found' })
    } catch (e) {
      const status = e.status || 500
      if (status >= 500) console.error('[v4 external]', e)
      return send(status, { error: status >= 500 ? 'Something went wrong. Please try again.' : e.message })
    }
  }
}
function sendSheet(res, l) {
  const f = Soc.sheetFile(l)
  res.writeHead(200, { 'content-type': IMG[path.extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': 'private, max-age=3600' })
  res.end(readFileSync(f))
}
function adminLayout(s, l) {
  return { id: l.id, type: l.type, name: l.name, bhk: l.bhk, carpetSqft: l.carpetSqft, where: Soc.whereText(l, !!s.buildings), status: l.status, tracedBy: l.tracedBy || null, tracedAt: l.tracedAt || null, checkedBy: l.checkedBy || null, checkedAt: l.checkedAt || null,
    rooms: l.trace ? l.trace.rooms.length : 0, openings: l.trace ? l.trace.openings.length : 0, check: l.check || null, notes: l.firstCutNotes || null, skipped: l.skipped || null,
    plan: l.plan ? l.plan.rooms.map((r) => ({ type: r.type, x: r.x, y: r.y, w: r.w, d: r.d })) : null, sheet: (() => { try { return !!Soc.sheetFile(l) } catch { return false } })(), lab: `${s.slug}--${l.id}` }
}
const adminSociety = (s) => ({ slug: s.slug, name: s.name, township: s.township, city: s.city, locality: s.locality, homes: s.homes, source: s.source, layouts: s.layouts.map((l) => adminLayout(s, l)) })

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  http.createServer(handler()).listen(PORT, '127.0.0.1', () => {
    console.log(`SpaceCraft v4 for visitors on http://localhost:${PORT}${PUBLIC ? ' (public: visitor routes only)' : '  ·  admin: /admin'}`)
    warmPhotos().then((n) => console.log(`photos: ${n} catalogue pictures ready`), (e) => console.warn('[v4 external] photos:', e.message))
    // both 3D lanes opened now, so a visitor's first change is drawn without waiting for Chrome to start (render3d.mjs lanes)
    r3()?.warm().then(() => console.log('3D: both lanes ready'), (e) => console.warn('[v4 external] 3D warm:', e.message))
    // each home's first draft (server/firstcuts.mjs): those kept, then the missing and out of date (made by other code than
    // this server started with) made in the background. SC4X_AHEAD=0 makes only the homes opened
    loadCuts()
    const st = cutsStatus(); console.log(`first drafts: ${st.fresh} current, ${st.stale} out of date, ${st.missing} to make (${Cuts.DIR})`)
    if (process.env.SC4X_AHEAD !== '0') sweepCuts()
  })
}
