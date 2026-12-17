// SpaceCraft v4 for visitors. No key, no network: the societies are a copy in a temporary folder, Claude is a scripted
// stand-in, and the server runs on a free port. The design engine runs for real (a few seconds a home).
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync, cpSync, rmSync, readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DATA = mkdtempSync(path.join(tmpdir(), 'sc4x-'))
cpSync(path.resolve(HERE, '../../../societies/meridian-park.json'), path.join(DATA, 'meridian-park.json'))
cpSync(path.resolve(HERE, '../../../societies/aspen-greens.json'), path.join(DATA, 'aspen-greens.json'))
process.env.SC4X_SOCIETIES = DATA
process.env.SC4X_DESIGN_LIMIT = '50'
process.env.SC4X_3D = '0'          // no Chrome here: test/scene.test.mjs draws a home in v3's 3D
process.env.SC4X_ASKS = path.join(DATA, 'visitors', 'asks.json')   // asking for a society counts here, not on this Mac's own list
// the builders' photographs (data/photos/, not in git): one stand-in here, for Meridian Park only
process.env.SC4X_PHOTOS = path.join(DATA, 'photos')
// each home's first draft is kept here, not on this Mac's own list; none made in the background
process.env.SC4X_FIRST_CUTS = path.join(DATA, 'first-cuts')
process.env.SC4X_AHEAD = '0'
process.env.SC4X_FIRST_CUTS_MAKE = '0'
mkdirSync(process.env.SC4X_PHOTOS); writeFileSync(path.join(process.env.SC4X_PHOTOS, 'meridian-park.jpg'), Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex'))
const Soc = await import('../server/societies.mjs')
const { handler, designLayout, visitorAnswers, useRenders } = await import('../server/server.mjs')
const { createRenders, arrowsOf } = await import('../server/renders.mjs')
const { talk, safeReply, homeText } = await import('../server/talk.mjs')
const { scaleOf, lineUp, measure } = await import('../server/firstcut.mjs')
const { compareTraces } = await import('../server/compare.mjs')
const { publicMeta, sceneKey } = await import('../server/render3d.mjs')
const Brief = await import('../server/brief.mjs')
const { placeStairs } = await import('../server/stairs.mjs')
after(() => rmSync(DATA, { recursive: true, force: true }))
// Meridian Park's layouts a visitor can open now: the society file is live, and a layout may be back in the plan lab
const PUBLIC_MERIDIAN = JSON.parse(readFileSync(path.join(DATA, 'meridian-park.json'), 'utf8')).layouts.filter((l) => l.status === 'checked').map((l) => l.id)

// a server on a free port, and a visitor signed in to it (a mobile number and the prototype's code, 1234); { signedIn:
// false } leaves them signed out
async function serve(env = {}, { signedIn = true } = {}) {
  const old = { ...process.env }; Object.assign(process.env, env)
  // PUBLIC is read when the module loads: a fresh copy of it for the public server
  const mod = env.SC4X_PUBLIC ? await import(`../server/server.mjs?public=${Date.now()}`) : { handler }
  Object.assign(process.env, old)
  const server = http.createServer(mod.handler()).listen(0, '127.0.0.1')
  await new Promise((r) => server.once('listening', r))
  const base = `http://127.0.0.1:${server.address().port}`
  let cookie = ''
  const raw = (p, init = {}) => fetch(base + p, { ...init, headers: { ...(init.headers || {}), ...(cookie ? { cookie } : {}) } })
  const get = async (p) => { const r = await raw(p); return { status: r.status, body: await r.json().catch(() => null), text: '' } }
  const post = async (p, b) => { const r = await raw(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, body: await r.json().catch(() => null), headers: r.headers } }
  if (signedIn) { const r = await post('/api/auth/verify', { phone: '9876500001', otp: '1234' }); cookie = String(r.headers.get('set-cookie') || '').split(';')[0] }
  return { server, get, post, raw, base }
}

// what a visitor's responses may never hold (prototype-5/test/public.test.mjs, and the builder's sheets and traces)
const BANNED_KEYS = new Set(['price', 'mrp', 'cost', 'grade', 'code', 'sku', 'skuId', 'sheet', 'trace', 'labels', 'printed', 'file', 'source', 'firstCutNotes', 'versions', 'tracedBy', 'checkedBy', 'names'])
function scan(value, where = '$') {
  const found = []
  const walk = (v, at) => {
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${at}[${i}]`))
    if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) { if (BANNED_KEYS.has(k)) found.push(`${at}.${k}`); walk(x, `${at}.${k}`) }
      return
    }
    if (typeof v === 'string') {
      if (/\bimages\/|plan-corpus|\.jpe?g\b|\.png\b|cloudfront/i.test(v)) found.push(`${at}: a sheet path "${v.slice(0, 60)}"`)
      if (/\b[A-Z0-9]{2,}(?:-[A-Z0-9]+)+\b/.test(v) && !/^[ry][0-9a-f]+$/.test(v) && !/^[clmp][A-Za-z0-9_-]{12}$/.test(v) && !/^\d{4}-\d{2}-\d{2}$/.test(v)) found.push(`${at}: a code "${v.slice(0, 60)}"`)
      if (/₹|\brs\.?\s*\d/i.test(v)) found.push(`${at}: money "${v.slice(0, 60)}"`)
    }
  }
  walk(value, where)
  return found
}

test('a visitor sees the society, its layouts and their shapes, and nothing of the sheets', async () => {
  const { server, get } = await serve()
  try {
    const list = await get('/api/societies')
    assert.equal(list.status, 200)
    assert.deepEqual(list.body.societies.map((s) => s.slug), ['aspen-greens', 'meridian-park'])
    assert.deepEqual(list.body.societies.map((s) => s.kind), ['villas', 'apartments'])
    assert.ok(list.body.looks.combos.length > 0)
    const one = await get('/api/societies/meridian-park')
    assert.equal(one.status, 200, JSON.stringify(one.body))
    assert.deepEqual(one.body.society.layouts.map((l) => l.id), PUBLIC_MERIDIAN)   // the layouts checked now (one may be back in the lab)
    for (const l of one.body.society.layouts) assert.ok(l.rooms.length > 5 && l.carpetSqft > 900 && l.where)
    assert.deepEqual(scan(list.body.societies), [])
    assert.deepEqual(scan(one.body), [])
    assert.equal((await get('/api/societies/nowhere')).status, 404)
  } finally { server.close() }
})

test('a flat finds its layout; a flat the sheets leave out says so', () => {
  assert.deepEqual(Soc.findFlat('meridian-park', 'T7', '1006'), { found: true, layout: 'd2', tower: 7, floor: 10, flat: 6 })
  assert.equal(Soc.findFlat('meridian-park', '8', 'G02').layout, 'e8')        // ground floor, flat 2 in Tower 8
  // a layout back in the lab for a person's corrections is not public, and neither are its flats
  for (const [tower, layout] of [['10', 'f1'], ['9', 'f2']]) {
    const r = Soc.findFlat('meridian-park', tower, '2203')
    if (PUBLIC_MERIDIAN.includes(layout)) assert.equal(r.layout, layout); else assert.equal(r.found, false, `${layout} is in the lab, so its flats don't open`)
  }
  assert.equal(Soc.findFlat('meridian-park', '10', '1903').found, false)       // the 19th floor is left out of flat 3
  assert.equal(Soc.findFlat('meridian-park', '11', '101').found, false)        // no Tower 11
  assert.equal(Soc.findFlat('meridian-park', '', 'abc').found, false)
})

test('a township of several buildings: a tower said as its building\'s, and a flat found by building and tower', () => {
  // Eden Park: Building 2 numbers Towers 1 to 10, Building 3 has its own Tower 1; kept as building x 100 + tower
  assert.equal(Soc.towersText([201, 202, 203, 205, 301], true), 'Towers 1, 2, 3 and 5 of Building 2 and Tower 1 of Building 3')
  assert.equal(Soc.towersText([7], false), 'Tower 7')
  assert.equal(Soc.whereText({ flats: [{ towers: [206], flat: 1, floors: [[3, 28]] }, { towers: [301], flat: 4, floors: [[1, 28]] }] }, true), 'flat 1 in Tower 6 of Building 2; flat 4 in Tower 1 of Building 3')
  const s = Soc.get('meridian-park'), keep = { towers: s.towers, buildings: s.buildings, flats: s.layouts.map((l) => l.flats) }
  s.buildings = true; s.towers = [206, 301]; s.layouts.find((l) => l.id === 'd2').flats = [{ towers: [206], flat: 1, floors: [[3, 28]] }]
  Soc.save(s)
  if (PUBLIC_MERIDIAN.includes('d2')) assert.deepEqual(Soc.findFlat('meridian-park', 206, '1201'), { found: true, layout: 'd2', tower: 206, floor: 12, flat: 1 })
  assert.match(Soc.findFlat('meridian-park', 207, '1201').why, /Tower 6 of Building 2 and Tower 1 of Building 3/)
  assert.match(Soc.findFlat('meridian-park', 301, '1203').why, /Building 3, Tower 1/)
  assert.equal(Soc.publicSociety('meridian-park').buildings, true)
  s.towers = keep.towers; if (keep.buildings) s.buildings = keep.buildings; else delete s.buildings
  s.layouts.forEach((l, i) => { l.flats = keep.flats[i] }); Soc.save(s)
})

test('a home with two kitchens: the one traced first is the canvas\'s "Kitchen", the one v3 designs', async () => {
  // Pine Forest's Tower 2: each 3-bed comes with a studio and its pantry, traced after the flat (6 Nov 2026); the first
  // kitchen is the smaller here, as a studio's pantry may take in its dining
  const { toCanvas, cleanPlan } = await import('../../../prototype-5/server/public/plan.mjs')
  const room = (type, x, w) => ({ type, x, y: 0, w, d: 3000 })
  const plan = cleanPlan({ rooms: [room('kitchen', 0, 2400), room('bedroom', 2400, 3600), room('kitchen', 6000, 4000)], openings: [] })
  const { record, names } = toCanvas(plan, 'two-kitchens')
  assert.deepEqual(record.plan.rooms.map((r) => r.label), ['Kitchen', 'M. Bedroom', 'Kitchen 2'])
  assert.equal(names.get('Kitchen 2').name, 'Kitchen 2')
  // one kitchen keeps its plain name
  assert.deepEqual(toCanvas(cleanPlan({ rooms: [room('kitchen', 0, 2400)], openings: [] }), 'one').record.plan.rooms.map((r) => r.label), ['Kitchen'])
})

test('a society imported from the plan corpus: each sheet its own id, long names that cut to the same id included', { skip: !existsSync(path.join(Soc.CORPUS, 'prestige/plans.json')) && 'no plan corpus here' }, () => {
  // Pine Forest's two studio sheets both cut to "3bed-maid-studio-unit-to" (the import ran for ever on them, 6 Nov 2026);
  // into the test's copy of the societies only, nothing traced
  if (Soc.list().some((x) => x.slug === 'prestige-pine-forest')) return
  const ids = Soc.importProject('prestige-pine-forest').layouts.map((l) => l.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(ids.every((id) => /^[a-z0-9-]{1,24}$/.test(id) && !/--/.test(id)), ids.join(' '))
  assert.ok(ids.includes('3bed-maid-studio-unit-to') && ids.includes('3bed-maid-studio-unit-2'), ids.join(' '))
  rmSync(path.join(DATA, 'prestige-pine-forest.json'))
})

test('a plan flipped twice is the plan; a sheet\'s labels read as a visitor would', () => {
  const { plan } = Soc.planOf('meridian-park', 'e8')
  assert.deepEqual(Soc.mirror(Soc.mirror(plan)), plan)
  assert.notDeepEqual(Soc.mirror(plan), plan)
  assert.equal(Soc.printedName('BEDROOM-1'), 'Bedroom 1')
  assert.equal(Soc.printedName('M. BEDROOM'), 'Main bedroom')
  assert.equal(Soc.printedName('TOI-2'), 'Toilet 2')
  assert.equal(Soc.printedName(null), null)
})

test('a home\'s first draft: made on its first open and kept, then sent at once; a change is designed on it; one out of date still sent', async () => {
  const { server, post, get } = await serve()
  const Cuts = await import('../server/firstcuts.mjs')
  try {
    const open = { society: 'meridian-park', layout: 'e8', answers: { level: 'complete' } }
    const t0 = Date.now(), a = await post('/api/home/design', open), live = Date.now() - t0
    assert.equal(a.status, 200, JSON.stringify(a.body))
    const cut = Cuts.read('meridian-park', 'e8', false)
    assert.ok(cut && cut.out && cut.stamp === Cuts.makerStamp(), 'the first open is kept as the home\'s first draft')
    const t1 = Date.now(), b = await post('/api/home/design', open), kept = Date.now() - t1
    assert.deepEqual(b.body.design, a.body.design); assert.deepEqual(b.body.layouts, a.body.layouts)
    assert.ok(kept < Math.max(250, live / 5), `sent from its draft in ${kept} ms (designed in ${live} ms)`)
    // the page's own first open, its whole-home look named: the same draft
    assert.deepEqual((await post('/api/home/design', { ...open, looks: { combo: (await get('/api/societies')).body.looks.default, family: {}, room: {} } })).body.design, a.body.design)
    // only what the draft holds goes to the page: v3's record and the canvas's names stay here
    for (const k of ['home', 'labels', 'r', 'stamp', 'plan']) assert.equal(b.body[k], undefined, k)
    // a change is designed on it: its rooms' layouts go with the change, and a changed home is not a first open
    const kitchen = a.body.design.rooms.find((x) => x.type === 'kitchen')
    const c = await post('/api/home/design', { ...open, layouts: a.body.layouts, answers: { level: 'complete', who: ['kids'] } })
    assert.equal(c.status, 200); assert.equal(c.body.layouts[kitchen.id], a.body.layouts[kitchen.id], 'the kitchen as laid in the draft')
    assert.equal(Cuts.read('meridian-park', 'e8', false).made, cut.made, 'the draft is not overwritten by a change')
    // out of date (the rules changed since): still sent at once, and queued to be made again
    Cuts.write('meridian-park', 'e8', false, { ...cut, stamp: 'older' })
    const d = await post('/api/home/design', open)
    assert.deepEqual(d.body.design, a.body.design)
    const st = (await get('/api/admin/first-cuts')).body
    assert.ok(st.stale >= 1 || st.queued >= 1 || st.making, JSON.stringify(st))
  } finally { server.close() }
})

// PD, 22 Nov 2026, on Eaton Park B3: "I don't know why this is not any colour combination ... we should take the colour of the
// base cabinet and not the wall units": every theme's kitchen in two colours, base and uppers apart, the tall units with the base
test("every theme's kitchen is a colour combination: base and uppers apart, the tall units in the base's colour", async () => {
  const { themes, shade } = await import('../server/themes.mjs')
  const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  for (const t of themes()) { const b = shade(t.cabinets.base), w = shade(t.cabinets.wall); assert.ok(b && w, `${t.id}: its shades are in the library`)
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), d = Math.hypot(...rgb(b.hex).map((v, i) => v - rgb(w.hex)[i]))
    assert.ok(Math.abs(lum(b.hex) - lum(w.hex)) >= 0.2 || d >= 90, `${t.id}: base ${b.hex} and uppers ${w.hex} read as one colour`)   // apart in lightness, or in colour
    assert.equal(t.cabinets.tall || t.cabinets.base, t.cabinets.base, `${t.id}: its tall units in the base's colour`) }
})

// PD, 21 Nov 2026, on Aston Park E7: "make the wall units a contrasting colour, not wall beige": every theme's kitchen uppers
// (wall units and lofts) a wood or a deep tone that stands out from the painted wall, never a light beige or greige
test("every theme's kitchen wall units stand out from the wall: a wood or a deep tone, never the walls' beige", async () => {
  const { themes, shade } = await import('../server/themes.mjs')
  const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  // a strong colour stands out too (Chrome Yellow uppers on a grey kitchen, from homelane.com's Bumble Bee: PD, 22 Nov 2026)
  const sat = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(...v); return mx ? (mx - Math.min(...v)) / mx : 0 }
  for (const t of themes()) { const s = shade(t.cabinets.wall); assert.ok(s, `${t.id}: its wall units' shade is in the library`)
    assert.ok(lum(s.hex) < 0.5 || sat(s.hex) >= 0.6, `${t.id}: its wall units ${t.cabinets.wall} (${s.hex}) are too light to stand out from the wall`) }
})

test('a home opens in its own theme by its size: each bedroom its own wardrobe, never the kitchen\'s; every room painted; any theme a whole-home look', async () => {
  const { server, post, get } = await serve()
  const { homeTier, briefOf, storySwatch } = await import('../server/brief.mjs')
  const { themes, TIERS, homeTheme } = await import('../server/themes.mjs')
  try {
    const { looks } = (await get('/api/societies')).body, own = looks.combos[0]
    assert.equal(own.name, 'Picked for your home'); assert.equal(looks.default, own.id); assert.ok(own.picked)
    // the whole-home looks are v3's themes (prototype-3/js/living_themes.js), then a white one only for a visitor who asks
    assert.ok(themes().length >= 8)
    assert.deepEqual(looks.combos.slice(1, 1 + themes().length).map((c) => c.name), themes().map((t) => t.name))
    assert.ok(looks.combos.slice(1).every((c) => c.theme || c.white) && !looks.combos[0].white && !looks.combos[1].white)
    // by carpet area: a small home functional, a family home balanced, a large one or a villa classy; the home's theme one
    // of its size's, picked by the home, so a society's homes differ
    assert.deepEqual([600, 1200, 1800].map((sq) => homeTier({ layout: { carpetSqft: sq } }).tier), ['functional', 'balanced', 'classy'])
    assert.equal(homeTier({ floors: [{}], layout: { carpetSqft: 900 } }).tier, 'classy')
    const picks = new Set(['a1', 'b2', 'c3', 'd4', 'e5', 'f6', 'g7'].map((id) => homeTheme({ society: { slug: 's' }, layout: { id, carpetSqft: 1200 } }).id))
    assert.ok(picks.size >= 2 && [...picks].every((id) => TIERS[1].themes.includes(id)), [...picks].join())
    for (const t of themes()) { const b = briefOf({ level: 'complete', story: t.name }).signals
      assert.deepEqual(['living', 'dining', 'bed', 'kitchen', 'study', 'dress'].filter((x) => !b.decor.painting.includes(x)), [], `${t.name} paints every room`)
      assert.ok(b.decor.accentPaint.living && b.decor.accentPaint.bedrooms.length >= 3, `${t.name}: a feature wall in the living and each bedroom`)
      // (its sofa as the catalogue holds it: on SKU Creator V2 its line in the theme's fabric, server/brief.mjs sofaOf)
      assert.ok(b.liked.includes(Brief.sofaOf(t)) && b.bedLines && b.bedLines.length, `${t.name}: its own sofa and beds`)
      assert.ok(storySwatch(t.name).length >= 5)
      // no bedroom's wardrobe the kitchen's colour
      assert.ok(t.bedrooms.every(([w]) => w !== t.cabinets.base && w !== t.cabinets.wall), `${t.name}: a wardrobe in the kitchen's shade`) }
    // a first open: the home's theme, each bedroom its own wardrobe look, none the kitchen's colour; medium tones, never white
    const r = await post('/api/home/design', { society: 'meridian-park', layout: 'd2' })
    assert.equal(r.status, 200)
    const beds = r.body.design.rooms.filter((x) => x.type === 'bedroom'), p = r.body.picked
    assert.ok(p && p.kitchen && p.tv && p.name && p.story && beds.every((b) => p.room[b.id] && p.room[b.id].wardrobe), JSON.stringify(p))
    assert.equal(new Set(beds.map((b) => p.room[b.id].wardrobe)).size, Math.min(beds.length, 4), 'each bedroom its own')
    // (the home's own looks by its city's trend come with it: server/trends.mjs)
    const ex = p.extra || {}, K = [...looks.kitchen, ...(ex.kitchen || [])], W = [...looks.wardrobe, ...(ex.wardrobe || [])]
    const all = [...K, ...W, ...looks.tv], kitchen = K.find((x) => x.id === p.kitchen)
    for (const id of [p.kitchen, p.tv, ...beds.map((b) => p.room[b.id].wardrobe)]) { const l = all.find((x) => x.id === id); assert.ok(l && !l.white, id) }
    const lum = (h) => { const n = parseInt(h.slice(1), 16); return 0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) }
    for (const b of beds) { const l = W.find((x) => x.id === p.room[b.id].wardrobe)
      assert.ok(l.paint.shutter && lum(l.paint.shutter.hex) < 200, `${l.name}: its doors ${l.paint.shutter.hex}`)
      assert.notEqual(l.paint.shutter.hex, kitchen.paint.base.hex, `${l.name}: the kitchen's colour`) }
    assert.deepEqual(scan(p), [])
    // any theme the visitor picks is the whole home's, each bedroom its own wardrobe too; a white look has no picks
    const coastal = looks.combos.find((c) => c.name === 'Coastal Goan')
    const w = await post('/api/home/design', { society: 'meridian-park', layout: 'd2', looks: { combo: coastal.id, family: {}, room: {} } })
    assert.equal(w.status, 200); assert.equal(w.body.picked.name, 'Coastal Goan'); assert.equal(w.body.picked.kitchen, coastal.kitchen)
    const white = looks.combos.find((c) => c.white)
    if (white) { const x = await post('/api/home/design', { society: 'meridian-park', layout: 'd2', looks: { combo: white.id, family: {}, room: {} } }); assert.equal(x.body.picked, null) }
  } finally { server.close() }
})

test('a home is designed with the sheet\'s room names, one ballpark and no catalogue detail', async () => {
  const { server, post } = await serve()
  try {
    const r = await post('/api/home/design', { society: 'meridian-park', layout: 'd2' })
    assert.equal(r.status, 200, JSON.stringify(r.body))
    const d = r.body.design
    assert.ok(d.items.length > 30)
    assert.ok(d.rooms.some((x) => x.name === 'Bedroom 1') && d.rooms.some((x) => x.name === 'Toilet 2'))
    assert.ok(d.ballpark && d.ballpark.from > 0 && d.ballpark.to > d.ballpark.from && d.ballpark.from % 50_000 === 0)
    assert.deepEqual(scan({ ...d, ballpark: null }), [])
    for (const t of Object.values(r.body.layouts)) assert.match(t, /^y[0-9a-f]+$/)
    // each room's layouts, by plain names, the one laid first; no 3D without Chrome
    const kitchen = d.rooms.find((x) => x.type === 'kitchen'), ko = r.body.options[kitchen.id]
    assert.ok(ko && ko.kind === 'kitchen' && ko.list.length > 1 && ko.list.every((n) => /kitchen/.test(n)), JSON.stringify(r.body.options))
    assert.equal(new Set(ko.list).size, ko.list.length)
    assert.deepEqual(scan(r.body.options), [])
    assert.equal(r.body.scene, null)
    // a room's other layout previewed (tap a room, 7 Nov 2026): that room's plan only, its pieces by kind, place and size
    const p = await post('/api/home/design', { society: 'meridian-park', layout: 'd2', preview: true, ask: { room: kitchen.id, index: 1 } })
    assert.equal(p.status, 200, JSON.stringify(p.body))
    assert.ok(p.body.rooms.some((x) => x.id === kitchen.id) && p.body.items.length > 3 && !p.body.design && !p.body.scenes)
    assert.ok(p.body.items.every((i) => Object.keys(i).every((k) => ['room', 'kind', 'x', 'y', 'w', 'd', 'rot'].includes(k))))
    assert.deepEqual(scan(p.body), [])
    assert.equal((await post('/api/home/design', { society: 'meridian-park', layout: 'd2', preview: true })).status, 400)
    // a bedroom used as a study, named for what it was
    const bed3 = d.rooms.find((x) => x.name === 'Bedroom 3')
    const s = await post('/api/home/design', { society: 'meridian-park', layout: 'd2', uses: { [bed3.id]: 'study' } })
    assert.equal(s.body.design.rooms.find((x) => x.id === bed3.id).name, 'Study (Bedroom 3)')
    // what a visitor sends is checked
    assert.equal((await post('/api/home/design', { society: 'meridian-park', layout: '../x' })).status, 404)
    assert.equal((await post('/api/home/design', { society: 'meridian-park', layout: 'd2', uses: { r1: 'garage' }, layouts: { r1: 'B2S-800' } })).status, 200)
  } finally { server.close() }
})

test('public: only the visitor routes; the admin, the lab and the builder\'s sheets are gone', async () => {
  const { server, get, post } = await serve({ SC4X_PUBLIC: '1' })
  try {
    assert.equal((await get('/api/societies')).status, 200)
    assert.deepEqual((await get('/api/health')).body, { ok: true })
    for (const p of ['/api/admin/societies', '/api/admin/corpus', '/api/admin/societies/meridian-park/layouts/d2/sheet', '/api/lab/sheets', '/api/lab/sheet/meridian-park--d2', '/api/lab/image/meridian-park--d2'])
      assert.equal((await get(p)).status, 404, p)
    assert.equal((await post('/api/admin/societies/meridian-park/layouts/d2/firstcut', {})).status, 404)
    assert.equal((await post('/api/lab/plan', { id: 'meridian-park--d2', plan: null })).status, 404)
    for (const p of ['/admin', '/lab', '/lab.js', '/admin.js']) { const r = await fetch(new URL(p, `http://127.0.0.1:${server.address().port}`)); assert.equal(r.status, 404, p) }
  } finally { server.close() }
})

test('another site cannot call the API', async () => {
  const { server, base } = await serve()
  try {
    const r = await fetch(`${base}/api/home/design`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: '{}' })
    assert.equal(r.status, 403)
    const page = await fetch(`${base}/`)
    assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/)
  } finally { server.close() }
})

test('a reply keeps the ballpark and loses any other money, any code and its markdown', () => {
  const bp = { from: 1_150_000, to: 1_800_000 }
  assert.equal(safeReply('**Bedroom 1** is 11 by 13. The woodwork comes to ₹11.5 lakh to ₹18 lakh.', [bp]), 'Bedroom 1 is 11 by 13. The woodwork comes to ₹11.5 lakh to ₹18 lakh.')
  assert.equal(safeReply('Your kitchen. It is ₹45,000 alone. Lovely light.', [bp]), 'Your kitchen. Lovely light.')
  assert.equal(safeReply('Use B2S-800 there. An L-shaped kitchen.', [bp]), 'An L-shaped kitchen.')
  assert.match(safeReply('₹2 crore!', [bp]), /₹11.5 lakh to ₹18 lakh/)
})

test('talking: Claude proposes, SpaceCraft checks, and a change to the whole home waits on its card for a yes; nothing of the catalogue in what Claude sees', async () => {
  const designs = []
  const fakeDesign = (uses, flip) => ({ design: { rooms: [{ id: 'r1', name: 'Bedroom 1', type: 'bedroom', w: 3500, d: 4000 }, { id: 'r2', name: 'Bedroom 3', type: uses.r2 || 'bedroom', w: 3100, d: 3300 }],
    items: [{ room: 'r1', name: 'Queen bed', kind: 'bed' }, uses.r2 === 'study' ? { room: 'r2', name: 'Study table', kind: 'study' } : { room: 'r2', name: 'Queen bed', kind: 'bed' }], highlights: [],
    ballpark: flip ? { from: 1_100_000, to: 1_650_000 } : { from: 1_150_000, to: 1_800_000 } }, layouts: { r1: 'yab' }, said: null,
    options: { r1: { kind: 'bed', list: ['Bed under the window, wardrobe facing the bed', 'Bed on the long wall, wardrobe beside the bed'] } }, home: { secret: 'v3 record' }, labels: new Map([['r1', 'Bedroom 1']]) })
  const design = async (uses, flip, ask) => { designs.push({ uses, flip, ask }); return fakeDesign(uses, flip) }
  const seen = []
  const turns = [{ stop_reason: 'tool_use', content: [{ type: 'text', text: 'A study in Bedroom 3, and the mirror flat. It comes to ₹11 lakh to ₹16.5 lakh. The study desk is ₹20,000.' },
    { type: 'tool_use', id: 't1', name: 'use_room_as', input: { room: 'r2', as: 'study', sure: true } }, { type: 'tool_use', id: 't2', name: 'flip_plan', input: { sure: true } }] }]
  const client = { beta: { messages: { create: async (req) => { seen.push(structuredClone(req)); return turns.shift() } } } }
  const looks = { combos: [{ id: 'c1', name: 'Warm wood', moods: ['warm'] }], kitchen: [], wardrobe: [], tv: [] }
  const out = await talk({ message: 'Make bedroom 3 a study and flip it', history: [{ role: 'assistant', text: 'Hello' }, { role: 'user', text: 'Hi' }, { role: 'assistant', text: 'Welcome' }],
    society: { name: 'Meridian Park', locality: 'Sarjapur Road', city: 'Bengaluru' }, layout: { name: '3 Bed Classic', type: 'D2', bhk: 3, carpetSqft: 943 },
    looks, now: {}, uses: {}, flip: false, layouts: {}, design, client })
  assert.equal(seen.length, 1, 'a proposal the home takes needs no second call')
  // checked on a copy, not made: the home is as it was, the card says what changes and waits for their yes
  assert.deepEqual(out.uses, {}); assert.equal(out.flip, false); assert.equal(out.design, undefined); assert.deepEqual(out.changes, [])
  assert.equal(out.card.mode, 'ask'); assert.equal(out.card.why, 'whole')
  assert.equal(out.card.title, 'Bedroom 3 used as a study; Flipped, as the mirror flats')
  assert.ok(out.card.lines.includes('Bedroom 3: now a study')); assert.ok(out.card.lines.includes('Bedroom 3: adds a study table; takes out a queen bed'))
  assert.deepEqual(out.card.range, { before: [1_150_000, 1_800_000], after: [1_100_000, 1_650_000] })
  assert.deepEqual(out.proposal.state.uses, { r2: 'study' }); assert.equal(out.proposal.state.flip, true); assert.equal(out.proposal.room, 'r2')
  assert.deepEqual(designs.at(-1), { uses: { r2: 'study' }, flip: true, ask: null })
  assert.equal(out._home, undefined)                      // nothing for the 3D until it is made
  assert.equal(out.reply, 'A study in Bedroom 3, and the mirror flat.')   // money other than the range on screen goes: the card has the new range
  // what Claude reads: the home's rooms, their layouts numbered, the visitor's first in a strict alternation
  const first = seen[0]
  assert.match(first.messages[first.messages.length - 1].content[0].text, /Its layouts: 0 Bed under the window, wardrobe facing the bed \(as laid now\); 1 Bed on the long wall/)
  assert.equal(first.messages[0].role, 'user')
  assert.match(first.messages[first.messages.length - 1].content[0].text, /Bedroom 1 \(bedroom\)/)
  assert.ok(first.tools.every((t) => t.strict === true))
  assert.deepEqual(scan(JSON.parse(JSON.stringify(first.messages)).map((m) => (typeof m.content === 'string' ? m.content : m.content.map((c) => c.text).join(''))).join(' ').replace(/₹1[0-9.]+ lakh/g, '')), [])
  void homeText
})

test('Claude\'s first cut, measured: the scale from the printed sizes, walls lined up, a draft', () => {
  const rooms = [
    { type: 'bedroom', printed: [11, 13], parts: [[100, 100, 100 + 11.375 * 20, 100 + 13.375 * 20]] },
    { type: 'bedroom', printed: [10, 11], parts: [[100 + 11.375 * 20 + 3, 100, 100 + 11.375 * 20 + 3 + 10.375 * 20, 100 + 11.375 * 20]] },
    { type: 'kitchen', printed: [8, 10], parts: [[100, 100 + 13.375 * 20 + 2, 100 + 8.375 * 20, 100 + 13.375 * 20 + 2 + 10.375 * 20]] },
  ]
  assert.ok(Math.abs(scaleOf(rooms) - 20) < 0.5)
  const lined = lineUp(rooms, [{ horiz: false, pos: 329, a: 120, b: 160 }], 12)
  assert.equal(lined.rooms[0].parts[0][2], lined.rooms[1].parts[0][0])   // the shared wall is one line
  const m = measure({ rooms: [...rooms.map((r) => ({ ...r, label: 'X', group: null })), { type: 'shaft', label: null, group: null, printed: null, parts: [[0, 0, 10, 10]] }], openings: [], labels: [], pxPerFt: 19, facts: { flats: [] } }, { sheet: { size: [1500, 1071] } })
  assert.equal(m.trace.status, 'draft')
  assert.equal(m.trace.rooms.length, 3)                                  // the shaft is not a room
  assert.ok(Math.abs(m.trace.pxPerFt - 20) < 0.5)
  assert.throws(() => Soc.cleanTrace({ rooms: [{ type: 'garage', parts: [[0, 0, 1, 1]] }], openings: [] }, [1500, 1071]), /known type/)
})

test('a person\'s corrections, compared with Claude\'s first cut: rooms, hinges, doors moved, taken out, added', () => {
  const room = (label, type, q) => ({ type, named: true, label, printed: null, group: null, parts: [q] })
  const first = { status: 'draft', pxPerFt: 20,
    rooms: [room('BEDROOM-1', 'bedroom', [0, 0, 200, 200]), room('LIVING', 'living', [200, 0, 400, 200])],
    openings: [{ kind: 'door', horiz: false, pos: 200, a: 50, b: 110, hinge: 'a', into: 1, main: false }, { kind: 'window', horiz: true, pos: 0, a: 50, b: 110, main: false }] }
  const fixed = { ...first, status: 'final',
    rooms: [first.rooms[0], room('LIVING', 'living', [200, 0, 420, 200])],
    openings: [{ ...first.openings[0], a: 70, b: 130, hinge: 'b' }, { kind: 'opening', horiz: true, pos: 200, a: 250, b: 350, main: false }] }
  const c = compareTraces(first, fixed)
  assert.deepEqual(c.counts, { roomsChanged: 1, hinges: 1, doorsMoved: 1, kinds: 0, openingsRemoved: 1, openingsAdded: 1, openingsChanged: 3, doors: 1 })
  assert.deepEqual(c.rooms.changed[0].changes, [{ what: 'walls', moved: [{ wall: 'right', ft: 1 }] }])
  assert.equal(c.openings.changed[0].where, 'between BEDROOM-1 and LIVING')
  assert.deepEqual(c.openings.changed[0].changes.map((x) => x.what), ['along the wall', 'hinge'])
  assert.deepEqual(c.openings.removed, [{ kind: 'window', main: undefined, where: "BEDROOM-1's outer wall", ft: 3 }])
  assert.equal(c.openings.added[0].kind, 'opening')
  assert.equal(compareTraces(first, first).counts.openingsChanged, 0)
})

test('Claude\'s first cut is kept beside the trace; only a person\'s check makes it a correction', () => {
  const s = Soc.get('meridian-park'), l = s.layouts[0]
  const kept = Soc.keepFirstCut(s.slug, l.id, l.trace, { model: 'claude-opus-5-5', at: '2026-11-01T00:00:00.000Z' })
  assert.deepEqual(kept.firstCut.trace, Soc.cleanTrace(l.trace, l.sheet.size))
  assert.equal(Soc.get('meridian-park').layouts[0].firstCut.model, 'claude-opus-5-5')
  for (const { layout: x } of Soc.corrections()) {
    assert.ok(x.firstCut && x.trace.status === 'final' && x.status === 'checked')
    assert.ok(!/^claude/i.test(x.checkedBy || ''), `${x.id} checked by ${x.checkedBy}`)
  }
  Soc.setStatus(s.slug, l.id, 'checked', 'Claude, against the builder\'s sheet')
  assert.ok(!Soc.corrections().some(({ layout: x }) => x.id === l.id))     // Claude checking its own cut teaches nothing
})

test('talking: a small change is made at once with an Undo on its card; a proposal the home cannot take goes back to Claude; undo; a look', async () => {
  const asks = []
  const fake = { design: { rooms: [{ id: 'r1', name: 'Kitchen', type: 'kitchen', w: 2600, d: 3100 }], items: [{ room: 'r1', name: 'Base unit', kind: 'cabinet' }], highlights: [], ballpark: { from: 1_150_000, to: 1_800_000 } }, layouts: {}, said: 'done',
    options: { r1: { kind: 'kitchen', list: ['G-shaped kitchen', 'U-shaped kitchen'] } }, home: {}, labels: new Map() }
  const laid = { ...fake, design: { ...fake.design, items: [{ room: 'r1', name: 'Base unit', kind: 'cabinet' }, { room: 'r1', name: 'Base unit', kind: 'cabinet' }] }, options: { r1: { kind: 'kitchen', list: ['U-shaped kitchen', 'G-shaped kitchen'] } }, layouts: { r1: 'ynew' } }
  const design = async (uses, flip, ask, layouts) => { asks.push({ uses, flip, ask, layouts }); return ask ? laid : fake }
  const run = async (turns, extra = {}) => { const results = []
    const client = { beta: { messages: { create: async (req) => { const last = req.messages[req.messages.length - 1]; if (Array.isArray(last.content) && last.content[0].type === 'tool_result') results.push(...last.content.map((c) => c.content)); return turns.shift() } } } }
    const out = await talk({ message: 'm', history: [], society: { name: 'X', locality: 'Y', city: 'Z' }, layout: { name: 'L', type: 'T', bhk: 3, carpetSqft: 900 },
      looks: { combos: [{ id: 'c1', name: 'Warm wood', moods: [] }], kitchen: [{ id: 'k1', name: 'Fresh greens', moods: [] }], wardrobe: [], tv: [] }, now: { combo: 'c1', family: {}, room: {} }, uses: {}, flip: false, layouts: {}, design, client, ...extra })
    return { out, results } }
  // a layout that isn't in the list goes back to Claude, with the room shown; the corrected one is checked and made
  const a = await run([
    { stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'a', name: 'lay_out_room', input: { room: 'r1', layout: 7, sure: true } }, { type: 'tool_use', id: 'b', name: 'show_room', input: { room: 'r1', how: 'walk' } }] },
    { stop_reason: 'tool_use', content: [{ type: 'text', text: 'A U-shaped kitchen, then.' }, { type: 'tool_use', id: 'c', name: 'lay_out_room', input: { room: 'r1', layout: 1, sure: true } }] }])
  assert.match(a.results[0], /No layout 7 there: its layouts are numbered 0 to 1/)
  assert.deepEqual(asks.at(-1).ask, { room: 'r1', index: 1 })                              // by its name in the list as it is now
  assert.equal(a.out.card.mode, 'did'); assert.ok(a.out.card.lines.includes('Kitchen: U-shaped kitchen')); assert.ok(a.out.card.lines.includes('Kitchen: adds a base unit'))
  assert.ok(a.out.design); assert.deepEqual(a.out.layouts, { r1: 'ynew' }); assert.deepEqual(a.out.changes, ['Kitchen: U-shaped kitchen'])
  assert.deepEqual(a.out.show, { room: 'r1', how: 'walk' }); assert.equal(a.out.reply, 'A U-shaped kitchen, then.')
  // not sure which way they meant: it waits for their yes
  const b = await run([{ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'a', name: 'lay_out_room', input: { room: 'r1', layout: 1, sure: false } }] }])
  assert.equal(b.out.card.mode, 'ask'); assert.equal(b.out.card.why, 'unsure'); assert.equal(b.out.design, undefined)
  // undo: made at once, the home before the last change
  const back = { uses: { r9: 'study' }, flip: false, layouts: { r1: 'yold' }, looks: { combo: 'c1', family: {}, room: {} } }
  const c = await run([{ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'a', name: 'undo_change', input: {} }] }], { back })
  assert.equal(c.out.undone, true); assert.deepEqual(c.out.uses, { r9: 'study' }); assert.equal(c.out.card.mode, 'did')
  const none = await run([{ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'a', name: 'undo_change', input: {} }] }, { stop_reason: 'end_turn', content: [{ type: 'text', text: 'There is nothing to undo yet.' }] }])
  assert.equal(none.results[0], 'There is nothing to go back to.'); assert.equal(none.out.card, undefined)
  // a look: made at once
  const d = await run([{ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'a', name: 'try_look', input: { scope: 'kitchen', look: 'k1', room: null, sure: true } }] }])
  assert.equal(d.out.card.mode, 'did'); assert.deepEqual(d.out.looks, { combo: 'c1', family: { kitchen: 'k1' }, room: {} }); assert.deepEqual(d.out.changes, ['Kitchens in Fresh greens'])
  // an ambiguous ask: one question with choices, nothing changed
  const e = await run([{ stop_reason: 'tool_use', content: [{ type: 'text', text: 'Which would you like?' }, { type: 'tool_use', id: 'a', name: 'ask_choice', input: { question: 'A new kitchen look, or a new layout?', options: ['A new look', 'A new layout'] } }] }])
  assert.deepEqual(e.out.choices, { question: 'A new kitchen look, or a new layout?', options: ['A new look', 'A new layout'] }); assert.equal(e.out.card, undefined)
})

test('the 3D: a scene kept by what it is made of; a browser gets public room names only', () => {
  const home = { plan: { rooms: [1] }, design: { modules: [2] } }
  assert.equal(sceneKey(home, { kitchen: 'a' }, 's1'), sceneKey(home, { kitchen: 'a' }, 's1'))
  assert.notEqual(sceneKey(home, { kitchen: 'a' }, 's1'), sceneKey(home, { kitchen: 'b' }, 's1'))
  assert.notEqual(sceneKey(home, { kitchen: 'a' }, 's1'), sceneKey(home, { kitchen: 'a' }, 's2'))   // v3's 3D code changed: drawn again
  const meta = { centre: { ctrX: 1, ctrZ: 2, span: 30 }, wallH: 9, wallT: 0.42, rooms: [
    { label: 'Master Bed', rtype: 'bed', x: 0, y: 0, w: 12, h: 11, ops: [{ side: 'T', c: 3, w: 3, type: 'door', slide: false, open: false, passage: false, hinge: 'end', dh: 7 }] },
    { label: 'Leftover 2', rtype: 'passage', x: 12, y: 0, w: 3, h: 11, ops: [] }] }
  const pub = publicMeta(meta, { 'Master Bed': { id: 'r4', name: 'Bedroom 1', type: 'bedroom' } }, 1234)
  assert.deepEqual(pub.rooms.map((r) => [r.id, r.name]), [['r4', 'Bedroom 1'], [null, null]])
  assert.ok(!JSON.stringify(pub).includes('Master Bed') && !JSON.stringify(pub).includes('Leftover'))
  assert.deepEqual(Object.keys(pub.rooms[0].ops[0]).sort(), ['c', 'open', 'passage', 'side', 'slide', 'type', 'w'])
  // a villa floor: the opening over the stairs below, and the walking line up a staircase, as numbers only
  const villa = publicMeta({ ...meta, cuts: [{ x: 1.23456, y: 2, w: 3, h: 4, why: 'x' }], stairs: [{ path: [[1, 2, 0], [1.5, 2, 0.6], [2, 2.5, 9.5, 'x']], code: 'PROP-STAIR-U' }] }, {}, 1)
  assert.deepEqual(villa.cuts, [{ x: 1.235, y: 2, w: 3, h: 4 }])
  assert.deepEqual(villa.stairs, [{ path: [[1, 2, 0], [1.5, 2, 0.6], [2, 2.5, 9.5]] }])
  assert.ok(!JSON.stringify(villa).includes('PROP-STAIR'))
})

test('a villa: its sheet\'s panels are its floors, laid over each other, each a plan; the check counts every floor', () => {
  const room = (type, x0, y0, x1, y1, label = null, group = null) => ({ type, named: true, label, printed: null, group, parts: [[x0, y0, x1, y1]] })
  // two panels 40 px apart at 10 px a foot: the ground floor (four rooms), the first floor (four rooms) 500 px to the right
  const ground = [room('living', 0, 0, 140, 160, 'LIVING', 1), room('dining', 0, 160, 140, 280, 'DINING', 1), room('bedroom', 140, 0, 280, 140, 'BED ROOM-1'), room('kitchen', 140, 140, 280, 280, 'KITCHEN')]
  const first = ground.map((r, i) => ({ ...r, label: ['FAMILY', 'PASSAGE', 'BEDROOM-2', 'BEDROOM-3'][i], type: ['living', 'passage', 'bedroom', 'bedroom'][i], parts: r.parts.map((q) => [q[0] + 500, q[1] + 20, q[2] + 500, q[3] + 20]) }))
  const trace = { pxPerFt: 10, rooms: [...ground, ...first], openings: [{ kind: 'door', horiz: false, pos: 0, a: 170, b: 200, main: true, hinge: 'a', into: 1 }, { kind: 'door', horiz: true, pos: 160, a: 640, b: 670, main: false, hinge: 'a', into: 1 }] }
  const fl = Soc.floorsOf(trace)
  assert.deepEqual(fl.map((f) => f.rooms), [[0, 1, 2, 3], [4, 5, 6, 7]])
  assert.deepEqual(fl.map((f) => f.openings), [[0], [1]])
  assert.equal(Soc.floorsOf({ ...trace, rooms: ground, openings: [] }), null)      // one floor: a flat
  // a duplex flat's sheet may stack its floors (Aston Park C1A): the panel the main door opens into is the ground floor,
  // drawn above or below the other
  const up = (r, dy) => ({ ...r, parts: r.parts.map((q) => [q[0], q[1] + dy, q[2], q[3] + dy]) })
  const stacked = { pxPerFt: 10, rooms: [...first.map((r) => up({ ...r, parts: r.parts.map((q) => [q[0] - 500, q[1] - 20, q[2] - 500, q[3] - 20]) }, 0)), ...ground.map((r) => up(r, 340))],
    openings: [{ kind: 'door', horiz: false, pos: 0, a: 510, b: 540, main: true, hinge: 'a', into: 1 }] }
  assert.deepEqual(Soc.floorsOf(stacked).map((f) => [...f.rooms].sort()), [[4, 5, 6, 7], [0, 1, 2, 3]])
  // or a person says which floor each room is on
  const told = { ...trace, rooms: trace.rooms.map((r, i) => ({ ...r, floor: i < 4 ? 1 : 0 })) }
  assert.deepEqual(Soc.floorsOf(told).map((f) => f.rooms), [[4, 5, 6, 7], [0, 1, 2, 3]])
  // saved on a layout: a plan a floor, the first floor laid exactly over the ground floor (its walls on the ground's)
  const s = Soc.get('aspen-greens'), l = s.layouts[0], keepTrace = l.trace
  const saved = Soc.setTrace('aspen-greens', l.id, { ...trace, status: 'draft' }, 'claude')
  assert.equal(saved.floors.length, 2)
  assert.deepEqual(saved.floors.map((f) => f.name), ['Ground floor', 'First floor'])
  assert.deepEqual(saved.floors[1].offset, [0, 0])
  assert.deepEqual(saved.floors[1].names, ['Family', 'Passage', 'Bedroom 2', 'Bedroom 3'])
  assert.equal(saved.check.floors, 2); assert.equal(saved.check.bedrooms, 3)
  assert.deepEqual(Soc.setTrace('aspen-greens', l.id, { ...told, status: 'draft' }, 'claude').trace.rooms.map((r) => r.floor), [1, 1, 1, 1, 0, 0, 0, 0])
  Soc.setTrace('aspen-greens', l.id, keepTrace, 'claude'); Soc.setStatus('aspen-greens', l.id, 'checked', 'test')
})

test('a villa designed floor by floor: one home, rooms numbered on up the floors, a scene a floor', async () => {
  const info = Soc.planOf('aspen-greens', 'a1', false)
  assert.equal(info.floors.length, 2)
  const r = await designLayout(info, { name: 'test' }, {}, {}, visitorAnswers({ level: 'complete' }, {}, info))   // as its first draft: the home's own look
  const d = r.design, n0 = info.floors[0].plan.rooms.length
  assert.deepEqual(d.floors.map((f) => f.name), ['Ground floor', 'First floor'])
  assert.equal(new Set(d.rooms.map((x) => x.id)).size, d.rooms.length)                       // every room its own id
  assert.ok(d.rooms.filter((x) => x.floor === 1).every((x) => Number(x.id.slice(1)) > n0))
  assert.ok(d.items.every((it) => d.rooms.find((x) => x.id === it.room)?.floor === it.floor))
  assert.equal(d.rooms.filter((x) => x.type === 'bedroom').length, 4)
  assert.equal(r.floors.length, 2); assert.ok(r.floors.every((f) => f.home && f.labels))
  // one home on two floors: no two bedrooms share a bed line or a wallpaper (PD, 14 and 15 Nov 2026; each floor is told
  // what the floors below it have)
  // a bed: V1's (hlf_bed_..., its size last) or SKU Creator V2's HomeLane bed (..._hls_fur_0102_<design>_<fabric>), its
  // line the design, whatever its fabric
  const bedLine = (id) => (/_hls_fur_0102_(\d+)_\d+$/.exec(id) || [])[1] ? `hl-bed-${/_hls_fur_0102_(\d+)_\d+$/.exec(id)[1]}` : /_bed_/.test(id) ? id.replace(/_(k|q|s)$/, '') : null
  const beds = r.floors.flatMap((f) => f.home.design.skus.filter((x) => !x.prop && bedLine(x.id)).map((x) => bedLine(x.id)))
  assert.ok(beds.length >= 3); assert.equal(new Set(beds).size, beds.length, `bed lines: ${beds.join(', ')}`)
  const papers = r.floors.flatMap((f) => f.home.plan.rooms.map((x) => x.accent && (x.accent.hl || (x.accent.offer || {}).hl)).filter(Boolean))
  assert.ok(papers.length >= 3); assert.equal(new Set(papers).size, papers.length, `papers: ${papers.join(', ')}`)
  assert.ok(d.ballpark.from > 0 && d.ballpark.from % 50_000 === 0)
  assert.deepEqual(scan({ ...d, ballpark: null }), [])
  // v3's staircase on the ground floor's design (as v3 saves one: which way it climbs), drawn on the plan; the floor above
  // drawn over it, its opening on the plan with a rail on the open edges; nothing of the catalogue's stair in the design
  const st = r.floors[0].home.design.skus.filter((x) => /stair/.test(x.id))
  assert.equal(st.length, 1); assert.ok(['left', 'right'].includes(st[0].turn)); assert.equal(st[0].prop, true)
  assert.equal(r.floors[0].below, null); assert.equal(r.floors[1].below.id, st[0].id)
  assert.equal(d.stairs.length, 1); assert.equal(d.stairs[0].floor, 0); assert.ok(d.stairs[0].steps.length >= 10 && d.stairs[0].steps.some((q) => q.landing))
  assert.equal(d.voids.length, 1); assert.equal(d.voids[0].floor, 1); assert.ok(d.voids[0].rects.length && d.voids[0].open.length)
  assert.ok(!/PROP-STAIR|prop_stair/i.test(JSON.stringify(d)) && !d.items.some((it) => /stair/i.test(it.name)))
  // through the page's route: no 3D here (SC4X_3D=0), the floors in the design
  const { server, post } = await serve()
  try {
    const res = await post('/api/home/design', { society: 'aspen-greens', layout: 'a1' })
    assert.equal(res.status, 200); assert.equal(res.body.design.floors.length, 2); assert.equal(res.body.scenes, null)
  } finally { server.close() }
})

test('HomeLane\'s foyer unit said yes to: fitted to the foyer\'s wall in place of its shoe rack, or the rack kept where it does not fit', { skip: !PUBLIC_MERIDIAN.includes('e8') && 'Meridian E8 is back in the plan lab' }, async () => {
  const info = Soc.planOf('meridian-park', 'e8', false), foyer = `r${info.plan.rooms.findIndex((r) => r.type === 'foyer') + 1}`
  const photo = (tag) => Brief.piecesOf('foyer').find((p) => p.tag === tag).id
  const inFoyer = (d) => d.items.filter((it) => it.room === foyer && it.z < 1500).map((it) => it.name)
  const plain = await designLayout(info, { name: 'test' }, {}, {}, { level: 'complete' })
  assert.deepEqual(inFoyer(plain.design), ['Shoe rack'])
  const walnut = await designLayout(info, { name: 'test' }, {}, {}, { level: 'complete', liked: { foyer: photo('Shoe cabinet, Warm brown') } })
  assert.ok(!walnut.design.missed.includes('foyer')); assert.ok(inFoyer(walnut.design).filter((n) => n === 'Shoe cabinet').length >= 2, inFoyer(walnut.design).join(', '))
  assert.ok(!inFoyer(walnut.design).includes('Shoe rack'))
  const teak = await designLayout(info, { name: 'test' }, {}, {}, { level: 'complete', liked: { foyer: photo('Full height, Honey brown') } })   // made for walls of 2.7 m and more
  assert.ok(teak.design.missed.includes('foyer')); assert.deepEqual(inFoyer(teak.design), ['Shoe rack'])
  assert.deepEqual(scan({ ...walnut.design, ballpark: null }), [])
})

test('a villa\'s staircase: v3\'s, in the stair hall, clear of the doors, its opening inside the hall above; mirrored on a flipped plan', () => {
  const meets = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1
  // the villas a visitor can open now: the society file is live, and a villa may be back in the plan lab
  const villas = JSON.parse(readFileSync(path.join(DATA, 'aspen-greens.json'), 'utf8')).layouts.filter((l) => l.status === 'checked').map((l) => l.id)
  assert.ok(villas.length)
  for (const id of villas) {
    const [plain, flipped] = [false, true].map((f) => { const info = Soc.planOf('aspen-greens', id, f); return { info, st: placeStairs(info.floors) } })
    for (const { info, st } of [plain, flipped]) {
      assert.equal(st.length, info.floors.length - 1, `${id}: a staircase between each two floors`)
      const s = st[0], lower = info.floors[0].plan, upper = info.floors[1].plan, hall = lower.rooms[s.hall[0]]
      assert.ok(['passage', 'foyer'].includes(hall.type) || /stair/i.test(info.floors[0].names[s.hall[0]] || ''), `${id}: in the stair hall`)
      const foot = s.steps.reduce((a, q) => ({ x: Math.min(a.x, q.x), y: Math.min(a.y, q.y), x1: Math.max(a.x1, q.x + q.w), y1: Math.max(a.y1, q.y + q.h) }), { x: 1e9, y: 1e9, x1: -1e9, y1: -1e9 })
      assert.ok(foot.x >= hall.x - 1 && foot.y >= hall.y - 1 && foot.x1 <= hall.x + hall.w + 1 && foot.y1 <= hall.y + hall.d + 1, `${id}: inside its hall`)
      // no door or opening of the floor opens onto it
      for (const o of lower.openings.filter((o) => o.kind !== 'window')) {
        const r = lower.rooms[o.room], h = o.side === 'T' || o.side === 'B', at = (h ? r.x : r.y) + o.at, wall = { T: r.y, B: r.y + r.d, L: r.x, R: r.x + r.w }[o.side]
        const clear = h ? { x: at, y: wall - 600, w: o.w, h: 1200 } : { x: wall - 600, y: at, w: 1200, h: o.w }
        assert.ok(!meets({ x: foot.x, y: foot.y, w: foot.x1 - foot.x, h: foot.y1 - foot.y }, clear), `${id}: clear of ${o.kind} on room ${o.room + 1}`)
      }
      // the opening above lies on the floor of the hall up there (and the space it opens to), not in a room beside it
      const up = upper.rooms[s.hall[1]]
      for (const q of s.cut) for (const [k, r] of upper.rooms.entries()) if (r.joins == null || r.joins !== up.joins) assert.ok(k === s.hall[1] || !meets(q, { x: r.x, y: r.y, w: r.w, h: r.d }), `${id}: the opening cuts room ${k + 1} above`)
    }
    assert.equal(flipped.st[0].rot, plain.st[0].rot); assert.notEqual(flipped.st[0].turn, plain.st[0].turn)
  }
})

test('a society and a home have their own address, with their own title and picture when shared', async () => {
  const { server, base } = await serve()
  try {
    const html = async (p) => { const r = await fetch(base + p); return { status: r.status, text: await r.text(), csp: r.headers.get('content-security-policy') } }
    const soc = await html('/meridian-park')
    assert.equal(soc.status, 200); assert.match(soc.text, /<title>Meridian Park: your home, designed \| HomeLane<\/title>/); assert.match(soc.text, /og:image" content="http:\/\/127\.0\.0\.1:\d+\/api\/societies\/meridian-park\/picture"/)
    assert.match(soc.text, /name="robots" content="noindex"/); assert.match(soc.csp, /frame-ancestors 'none'/)
    const home = await html('/aspen-greens/b1')
    assert.match(home.text, /<title>Villa B1 at Aspen Greens, designed/)
    assert.match((await html('/meridian-park/d2/flip')).text, /3 Bed Classic at Meridian Park/)
    for (const p of ['/nowhere', '/meridian-park/zz9', '/api', '/vendor', '/eaton-park/x1']) assert.equal((await html(p)).status, 404, p)
    // a society not open yet has its own page too, without a picture
    const closed = await html('/eaton-park')
    assert.equal(closed.status, 200); assert.match(closed.text, /<title>Eaton Park: your home, designed/); assert.doesNotMatch(closed.text, /og:image/)
  } finally { server.close() }
})

test('the directory: every society a visitor can look for, the open ones first and marked, only facts a resident knows', async () => {
  const { server, get, post } = await serve()
  try {
    const list = (await get('/api/directory')).body.societies
    assert.ok(list.length > 100, `${list.length} societies`)
    assert.deepEqual(list.filter((s) => s.open).map((s) => s.slug).sort(), ['aspen-greens', 'meridian-park'])
    assert.ok(list[0].open && list[1].open, 'open ones first')
    assert.equal(list.find((s) => s.slug === 'aspen-greens').kind, 'villas')          // what is drawn, not what the builder's site says
    assert.equal(new Set(list.map((s) => s.slug)).size, list.length)
    assert.ok(list.filter((s) => s.name === 'Prestige Hillside Gateway').length === 2, 'apartments and villas of one name are both there')
    for (const s of list) { assert.ok(s.name && s.city && Array.isArray(s.bhk)); assert.equal(s.plans, undefined, 'how many of the builder\'s sheets we hold stays here') }
    assert.deepEqual(scan(list.map(({ possession, status, ...x }) => x)), [])
    assert.ok(list.filter((s) => s.city === 'Bengaluru').every((s) => !s.zone || ['north', 'east', 'south-east', 'south', 'west', 'central'].includes(s.zone)))
    // a society not open yet: what we know, a home like it to open now, asking for it (counted, nothing about who asked)
    const c = (await get('/api/societies/eaton-park')).body.society
    assert.equal(c.open, false); assert.deepEqual(c.layouts, []); assert.equal(c.asks, 0)
    assert.equal((await get('/api/societies/eaton-park/similar?bhk=4')).body.like.society, 'meridian-park')   // an apartment like it before a villa with as many bedrooms
    assert.equal((await get('/api/societies/prestige-golfshire/similar?bhk=4')).body.like.society, 'aspen-greens')
    assert.equal((await post('/api/societies/eaton-park/ask', {})).body.count, 1)
    assert.equal((await post('/api/societies/eaton-park/ask', {})).body.count, 2)
    assert.equal((await get('/api/societies/eaton-park')).body.society.asks, 2)
    assert.equal((await post('/api/societies/meridian-park/ask', {})).status, 404)                // open already
    assert.deepEqual(Object.keys(JSON.parse(readFileSync(process.env.SC4X_ASKS, 'utf8'))['eaton-park']).sort(), ['count', 'last'])
    assert.equal((await get('/api/admin/asks')).body.asks[0].slug, 'eaton-park')
  } finally { server.close() }
})

test('a society\'s building: the builder\'s photograph where we hold one, served by its name only, without a sign-in', async () => {
  const { server, get, raw } = await serve({}, { signedIn: false })
  try {
    const list = (await get('/api/directory')).body.societies
    assert.equal(list.find((s) => s.slug === 'meridian-park').photo, true)
    assert.equal(list.find((s) => s.slug === 'aspen-greens').photo, false)   // none held: its card keeps the drawn picture
    const r = await raw('/api/societies/meridian-park/photo')
    assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.equal(r.headers.get('x-content-type-options'), 'nosniff')
    assert.deepEqual([...new Uint8Array(await r.arrayBuffer())].slice(0, 2), [0xff, 0xd8])
    for (const p of ['/api/societies/aspen-greens/photo', '/api/societies/nowhere/photo', '/api/societies/..%2fphotos%2fmeridian-park/photo', '/api/societies/meridian-park.jpg/photo']) assert.equal((await raw(p)).status, 404, p)
  } finally { server.close() }
})

test('the catalogue\'s pieces: photos to say yes to, never a name, code or price; one liked goes in the home where it fits', async () => {
  const { server, get, post, raw } = await serve()
  try {
    const pick = {}
    for (const kind of ['sofa', 'dining', 'coffee', 'chair', 'bed']) {
      const r = await get(`/api/pieces/${kind}`)
      assert.ok(r.body.pieces.length >= 4, `${kind}: ${r.body.pieces.length}`)
      for (const p of r.body.pieces) { assert.deepEqual(Object.keys(p).sort(), ['d', 'id', 'tag', 'w']); assert.match(p.id, /^p[A-Za-z0-9_-]{12}$/); assert.doesNotMatch(p.tag, /[A-Z]{2,}-|₹|\d{4,}/) }
      pick[kind] = r.body.pieces
    }
    assert.equal((await get('/api/pieces/rug')).status, 404)
    const photo = await raw(`/api/photo/${pick.sofa[0].id}`)
    assert.equal(photo.status, 200); assert.equal(photo.headers.get('content-type'), 'image/png'); assert.ok((await photo.arrayBuffer()).byteLength > 2000)
    assert.equal((await raw('/api/photo/pAAAAAAAAAAAA')).status, 404)
    // the home dressed as asked: the sofa they liked, curtains, a false ceiling, lights; what they sent, checked
    const sofa = pick.sofa.find((p) => p.w < 2300)
    const r = await post('/api/home/design', { society: 'meridian-park', layout: 'd2', answers: { level: 'complete', cook: 'bake', who: ['wfh', 'nobody'], liked: { sofa: sofa.id, bed: 'pAAAAAAAAAAAA', dining: sofa.id } } })
    assert.equal(r.status, 200, JSON.stringify(r.body))
    assert.deepEqual(r.body.answers, { level: 'complete', who: ['wfh'], cook: 'bake', liked: { sofa: sofa.id } })
    const d = r.body.design
    assert.ok(d.items.some((i) => i.kind === 'sofa' && i.photo === sofa.id), 'the liked sofa is in the living room')
    assert.ok(d.catalogue.curtains > 0 && d.catalogue.ceilings > 0 && d.catalogue.fixtures > 0 && d.catalogue.furniture > 3 && d.catalogue.units > 30, JSON.stringify(d.catalogue))
    assert.match(d.catalogue.release, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(d.rooms.some((x) => x.ceiling) && d.highlights.some((h) => /false ceiling/.test(h.text)) && d.highlights.some((h) => /Curtains/.test(h.text)))
    assert.ok(!d.missed.includes('sofa'))
    assert.deepEqual(scan({ ...d, ballpark: null }), [])
    // the essentials: no curtains, no false ceiling
    const e = (await post('/api/home/design', { society: 'meridian-park', layout: 'd2', answers: { level: 'essential' } })).body.design
    assert.equal(e.catalogue.curtains, 0); assert.equal(e.catalogue.ceilings, 0)
  } finally { server.close() }
})

test('how a visitor lives, as SpaceCraft\'s brief: no budget fitted unless they give one, no white, the photos first', () => {
  const sofa = Brief.piecesOf('sofa')[2]
  const b = Brief.briefOf({ level: 'complete', who: ['wfh', 'parents'], cook: 'light', sleep: 'soft', liked: { sofa: sofa.id } })
  assert.equal(b.signals.budgetPeak, 100_000_000)
  assert.deepEqual(b.signals.appliances, ['induction', 'chimney'])
  assert.ok(b.signals.wants.includes('w_desk') && b.signals.mustHaves.includes('pooja') && b.signals.internals.includes('longHang'))
  assert.equal(b.signals.decor.curtainLook.master.look, 'eyelet')
  assert.ok(b.signals.liked.length >= 3 && b.liked.sofa !== undefined && b.signals.liked[0] === b.liked.sofa, 'the sofa they picked, not the level\'s own')
  assert.equal(Brief.briefOf({ budget: 'u15' }).signals.budgetPeak, 1_500_000)
  assert.equal(Brief.briefOf({ level: 'essential' }).signals.decor, undefined)
  assert.equal(Brief.briefOf({ level: 'luxe' }).signals.grade, 'luxe')
  // every colour a brief names for curtains is a colour, never white or near it (PD, 15 Oct 2026)
  const light = (h) => { const n = parseInt(h.slice(1), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 2.55 }
  for (const level of ['complete', 'luxe']) for (const sleep of ['dark', 'soft']) for (const c of Object.values(Brief.briefOf({ level, sleep }).signals.decor.curtainLook)) assert.ok(light(c.colour) < 80, c.colour)
  assert.deepEqual(Brief.cleanAnswers({ level: 'palace', cook: 7, liked: { sofa: 'nope' }, who: 'kids' }), { level: 'complete' })
})

test('talking: photos of a kind offered (HomeLane\'s foyer units too); the home dressed again waits for a yes, and a yes said in words makes it', async () => {
  const asked = []
  const fake = (answers) => ({ design: { rooms: [{ id: 'r1', name: 'Living', type: 'living', w: 4000, d: 5000 }], items: answers.level === 'essential' ? [] : [{ room: 'r1', name: 'Curtains', kind: 'curtain' }], highlights: [], ballpark: { from: 1_150_000, to: 1_800_000 }, catalogue: { units: 40 }, missed: [] }, layouts: {}, options: {}, home: { a: 1 }, labels: new Map() })
  const design = async (uses, flip, ask, layouts, answers) => { asked.push(answers); return fake(answers) }
  const run = async (turns, extra = {}) => { const seen = []
    const client = { beta: { messages: { create: async (req) => { seen.push(structuredClone(req)); return turns.shift() } } } }
    const out = await talk({ message: 'Just the basics please, we have kids. And other shoe racks?', history: [], society: { name: 'X', locality: 'Y', city: 'Z' }, layout: { name: 'L', type: 'T', bhk: 3, carpetSqft: 900 },
      looks: { combos: [], kitchen: [], wardrobe: [], tv: [] }, now: {}, uses: {}, flip: false, layouts: {}, answers: { level: 'complete', cook: 'daily' }, design, client, ...extra })
    return { out, seen } }
  const a = await run([{ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'a', name: 'show_pieces', input: { kind: 'foyer', size: null } }, { type: 'tool_use', id: 'b', name: 'change_brief', input: { level: 'essential', cook: null, sleep: null, who: ['kids'], sure: true } }] }])
  assert.equal(a.out.offer.kind, 'foyer'); assert.ok(a.out.offer.pieces.length >= 4); assert.ok(a.out.offer.pieces.every((p) => p.tag && !p.code))
  assert.deepEqual(scan(a.out.offer), [])
  assert.equal(a.out.card.mode, 'ask'); assert.ok(a.out.card.lines.includes('Living: takes out curtains'))
  assert.deepEqual(a.out.proposal.state.answers, { level: 'essential', who: ['kids'], cook: 'daily' }); assert.deepEqual(a.out.answers, { level: 'complete', cook: 'daily' })
  assert.match(a.seen[0].messages[0].content[0].text, /What they told us: how finished: Ready to live in; cooking: Every day, Indian cooking/)
  assert.ok(a.seen[0].tools.some((t) => t.name === 'show_pieces' && t.input_schema.properties.kind.enum.includes('tvwall')))
  // the next turn: they say yes in words, and the change waiting on its card is made
  const b = await run([{ stop_reason: 'tool_use', content: [{ type: 'text', text: 'Done as you said.' }, { type: 'tool_use', id: 'a', name: 'confirm_change', input: {} }] }], { pending: a.out.proposal })
  assert.match(b.seen[0].messages[0].content[0].text, /Waiting for their yes on the card: The essentials/)
  assert.equal(b.out.confirmed, true); assert.equal(b.out.card.mode, 'did'); assert.deepEqual(b.out.answers, { level: 'essential', who: ['kids'], cook: 'daily' }); assert.ok(b.out.design); assert.deepEqual(b.out.changes, ['The essentials'])
  assert.deepEqual(asked.at(-1), b.out.answers)
})

test('talking: a budget for the whole home, kept within its top and, well under its bottom, more of the home finished', async () => {
  const cost = { essential: 1_200_000, complete: 1_600_000, luxe: 2_000_000 }
  const design = async (uses, flip, ask, layouts, answers) => { const b = answers.budgetRange, natural = cost[answers.level || 'complete']
    return { design: { rooms: [{ id: 'r1', name: 'Living', type: 'living', w: 4000, d: 5000 }], items: [], highlights: [], ballpark: { from: 1_000_000, to: 1_500_000 } }, layouts: {}, options: {}, home: {}, labels: new Map(),
      payable: b ? Math.min(natural, Math.max(b.hi, 1_100_000)) : natural } }
  const run = async (input) => {
    const client = { beta: { messages: { create: async () => ({ stop_reason: 'tool_use', content: [{ type: 'text', text: 'Between ₹18L and ₹22L, then.' }, { type: 'tool_use', id: 'a', name: 'set_budget', input: { ...input, sure: true } }] }) } } }
    return talk({ message: 'our budget is 18 to 22 lakh', history: [], society: { name: 'X', locality: 'Y', city: 'Z' }, layout: { name: 'L', type: 'T', bhk: 3, carpetSqft: 900 },
      looks: { combos: [], kitchen: [], wardrobe: [], tv: [] }, now: {}, uses: {}, flip: false, layouts: {}, answers: { level: 'complete' }, design, client }) }
  const a = await run({ lo: 1_800_000, hi: 2_200_000 })
  assert.equal(a.card.mode, 'ask'); assert.equal(a.card.why, 'whole'); assert.equal(a.card.title, 'Budget ₹18L to ₹22L')
  assert.deepEqual(a.proposal.state.answers, { level: 'luxe', budgetRange: { lo: 1_800_000, hi: 2_200_000 } })   // under ₹18L as it was: every room finished, within ₹22L
  assert.ok(a.card.lines.includes('To make good use of your budget: every room finished')); assert.ok(a.card.lines.includes('Fits within ₹22L, for everything in your home'))
  assert.equal(a.reply, 'Between ₹18L and ₹22L, then.')                                     // their own budget may be said back
  const b = await run({ lo: null, hi: 500_000 })
  assert.deepEqual(b.proposal.state.answers, { level: 'complete', budgetRange: { lo: null, hi: 500_000 } })
  assert.ok(b.card.lines.some((l) => /^Even at its leanest it comes to more than ₹5L/.test(l)))
})

test('signing in: a society, a home and the catalogue open only for a visitor signed in with their number and the code', async () => {
  const { server, get, post, raw } = await serve({}, { signedIn: false })
  try {
    // looking for a society needs no sign-in; opening one, designing, talking and the pieces do
    assert.equal((await get('/api/directory')).status, 200)
    assert.equal((await get('/api/societies')).status, 200)
    assert.equal((await get('/api/auth/me')).body.signedIn, false)
    for (const p of ['/api/societies/meridian-park', '/api/societies/eaton-park', '/api/societies/meridian-park/flat?tower=7&number=1006', '/api/societies/eaton-park/similar', '/api/pieces/sofa', '/api/photo/pAAAAAAAAAAAA', '/api/home/model/mAAAAAAAAAAAA']) {
      const r = await get(p); assert.equal(r.status, 401, p); assert.equal(r.body.login, true)
    }
    for (const p of ['/api/home/design', '/api/home/talk', '/api/societies/eaton-park/ask']) assert.equal((await post(p, { society: 'meridian-park', layout: 'd2', message: 'hi' })).status, 401, p)
    // the number: an Indian mobile, typed any usual way
    assert.equal((await post('/api/auth/otp', { phone: '12345' })).status, 400)
    assert.equal((await post('/api/auth/otp', { phone: '5876543210' })).status, 400)
    const sent = await post('/api/auth/otp', { phone: '+91 98765 43210' })
    assert.equal(sent.status, 200); assert.equal(sent.body.to, '+91 •••••• 3210'); assert.equal(sent.body.length, 4)
    assert.equal(JSON.stringify(sent.body).includes('1234'), false, 'the code is never in what the page gets')
    // a wrong code, then the right one: a cookie for this browser session, holding no number
    const wrong = await post('/api/auth/verify', { phone: '9876543210', otp: '4321' })
    assert.equal(wrong.status, 401); assert.equal(wrong.headers.get('set-cookie'), null)
    const ok = await post('/api/auth/verify', { phone: '09876543210', otp: '1234' })
    assert.equal(ok.status, 200); assert.equal(ok.body.phone, '+91 •••••• 3210')
    const set = ok.headers.get('set-cookie')
    assert.match(set, /^sc4x_session=[\w-]+\.[\w-]+; Path=\/; HttpOnly; SameSite=Lax$/)
    assert.doesNotMatch(Buffer.from(set.split('=')[1].split('.')[0], 'base64url').toString(), /98765/)
    const cookie = set.split(';')[0], as = (p, init = {}) => raw(p, { ...init, headers: { ...(init.headers || {}), cookie } })
    assert.equal((await (await as('/api/auth/me')).json()).phone, '+91 •••••• 3210')
    assert.equal((await as('/api/societies/meridian-park')).status, 200)
    // a cookie altered by hand is no session
    const forged = cookie.replace(/\.[\w-]+$/, '.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')
    assert.equal((await raw('/api/societies/meridian-park', { headers: { cookie: forged } })).status, 401)
    // signing out ends it
    const out = await as('/api/auth/logout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
    assert.match(out.headers.get('set-cookie'), /Max-Age=0/)
  } finally { server.close() }
})

test('the plan as v3 makes one: a door on a shared wall on both rooms, one leaf, and no wall where parts of one room meet', async () => {
  const { toCanvas } = await import('../../../prototype-5/server/public/plan.mjs')
  const { plan } = Soc.planOf('meridian-park', 'd2', false)
  const before = toCanvas(plan, 'x').record.plan, { rooms, openings } = toCanvas(plan, 'x', { v3: true }).record.plan
  const OPP = { T: 'B', B: 'T', L: 'R', R: 'L' }, H = (s) => s === 'T' || s === 'B'
  const line = (r, s) => (s === 'T' ? r.y : s === 'B' ? r.y + r.h : s === 'L' ? r.x : r.x + r.w), at = (o) => (H(o.side) ? rooms[o.room].x : rooms[o.room].y) + o.off
  const twinOf = (o) => openings.find((q) => q !== o && q.room !== o.room && q.side === OPP[o.side] && q.type === o.type && !!q.open === !!o.open && Math.abs(line(rooms[q.room], q.side) - line(rooms[o.room], o.side)) < 0.06 && Math.abs(at(q) - at(o)) < 0.3)
  const across = (o) => rooms.some((r, k) => k !== o.room && Math.abs(line(r, OPP[o.side]) - line(rooms[o.room], o.side)) < 0.06 && at(o) > (H(o.side) ? r.x : r.y) + 0.1 && at(o) < (H(o.side) ? r.x + r.w : r.y + r.h) - 0.1)
  // every door, sliding door, window and opening with a room across its wall has its twin there; a door's leaf on one half
  for (const o of openings) if (across(o)) {
    const t = twinOf(o); assert.ok(t, `${rooms[o.room].label} ${o.side} ${o.type}${o.open ? ' open' : ''} has no twin`)
    if (o.type === 'door' && !o.open) assert.equal(!!o.leaf + !!t.leaf, 1, `${rooms[o.room].label}'s door: one leaf`)
  }
  assert.ok(openings.length > before.openings.length)
  // a bedroom's or a bathroom's door swings into it (v3's pickLeaf): the leaf is on the private room's half
  for (const o of openings.filter((x) => x.type === 'door' && !x.open && !x.slide && x.leaf && twinOf(x))) assert.ok(['bed', 'toilet', 'utility', 'kitchen'].includes(rooms[o.room].rtype) || !['bed', 'toilet'].includes(rooms[twinOf(o).room].rtype), rooms[o.room].label)
  // the dining, the living and the passage are one space: open edges between them, on both sides
  const edge = (a, b) => openings.some((o) => o.open && !o.passage && rooms[o.room].label === a && twinOf(o) && rooms[twinOf(o).room].label === b)
  assert.ok(edge('Dining', 'Living') && edge('Living', 'Dining') && edge('Dining', 'Passage'))
  // and the visitor's design says so: open edges, and the one half of each door that draws its leaf
  const { server, post } = await serve()
  try {
    const d = (await post('/api/home/design', { society: 'meridian-park', layout: 'd2' })).body.design
    const ops = d.rooms.flatMap((r) => r.openings.map((o) => ({ ...o, room: r.name })))
    assert.ok(ops.some((o) => o.kind === 'edge' && o.room === 'Living') && ops.some((o) => o.kind === 'edge' && o.room === 'Dining'))
    assert.equal(ops.filter((o) => o.kind === 'door' && o.room === 'Passage').every((o) => o.leaf === false), true, 'the passage draws no leaf: each door swings into its room')
    assert.ok(ops.filter((o) => o.kind === 'door' && /Bedroom|Toilet/.test(o.room)).every((o) => o.leaf === true))
    assert.ok(d.items.some((i) => i.kind === 'tv-unit') && d.items.some((i) => i.kind === 'dining'), 'the open living space takes its TV unit and its dining set')
  } finally { server.close() }
})

test('a villa with a budget: each floor designed to its share of it, the home within the budget', async () => {
  const { budgetShares, overBy } = await import('../server/server.mjs')
  const info = Soc.planOf('aspen-greens', 'a1', false)
  const shares = budgetShares(info.floors, 2_500_000)
  assert.equal(shares.length, 2); assert.ok(Math.abs(shares[0] + shares[1] - 2_500_000) <= 1); assert.ok(shares.every((x) => x > 800_000 && x < 1_700_000), JSON.stringify(shares))
  const r = await designLayout(info, { name: 't' }, {}, {}, { level: 'complete', budget: 'u15' })
  assert.ok(r.budgets && r.budgets.reduce((a, b) => a + b, 0) <= 1_500_001, 'the floors share the budget, not each the whole of it')
  assert.ok(r.payable <= 1_500_000 + overBy(1_500_000), `the villa comes to ${r.payable}`)
  assert.equal(r.design.payable, undefined, 'what it comes to stays on the server')
  const open = await designLayout(info, { name: 't' }, {}, {}, { level: 'complete' })
  assert.equal(open.budgets, null); assert.ok(open.payable > r.payable)
})

test('the check finds a room no one can walk to: a bedroom whose door the trace missed', () => {
  const l = JSON.parse(readFileSync(path.join(DATA, 'meridian-park.json'), 'utf8')).layouts.find((x) => x.id === 'd2')
  assert.deepEqual(Soc.checkOf(l).noWayIn, [])
  // Bedroom 3's door taken out of the plan: the walk can't reach it
  const plan = JSON.parse(JSON.stringify(l.plan)), bed = plan.rooms.findIndex((r, i) => r.type === 'bedroom' && r.joins == null && plan.openings.some((o) => o.room === i && o.kind === 'door'))
  plan.openings = plan.openings.filter((o) => !(o.room === bed && o.kind === 'door'))
  const cut = Soc.checkOf({ ...l, plan }).noWayIn   // the bedroom, and its balcony or bathroom if they are only through it
  assert.ok(cut.includes(`bedroom ${bed + 1}`) && cut.every((x) => /^(bedroom|balcony|bathroom) /.test(x)), JSON.stringify(cut))
})

test('the society file is only rewritten through the store: the copy here, never the real one', () => {
  const real = JSON.parse(readFileSync(path.resolve(HERE, '../../../societies/meridian-park.json'), 'utf8'))
  assert.equal(real.slug, 'meridian-park')
  assert.equal(Soc.DIR, DATA)
})

// the city's trend as a factor in a first design (PD, 21 Nov 2026: "takes the city of the apartment complex and applies
// the first design based on what's trending in the city"): server/trends.mjs on data/city-trends.json
test('a home takes its city\'s trend: the market by city, the national trend outside them, drawable shades only, never white, wardrobes never the kitchen\'s', async () => {
  const T = await import('../server/trends.mjs'), { tierOf, themeById, shade } = await import('../server/themes.mjs')
  assert.equal(T.marketOf('Bangalore'), 'Bengaluru'); assert.equal(T.marketOf('gurugram'), 'Delhi NCR'); assert.equal(T.marketOf('Thane'), 'Mumbai MMR'); assert.equal(T.marketOf('Kochi'), null)
  assert.equal(T.bandOf({ layout: { carpetSqft: 900 } }), '0-8 L'); assert.equal(T.bandOf({ layout: { carpetSqft: 1800 } }), '16 L+'); assert.equal(T.bandOf({ layout: { carpetSqft: 900 } }, 2000000), '16 L+')
  assert.equal(T.roomTrend('Kochi', 'kitchen', '8-16 L').basis, 'national')
  // Peanut's sand (#d6c79e) in a wardrobe, never a kitchen; a white or pale grey in neither (PD, 21 Nov 2026)
  assert.ok(!T.isWhite('#d6c79e', 'bedroom') && T.isWhite('#d6c79e', 'kitchen')); for (const h of ['#fefdf9', '#fdebbd', '#e5e7e4', '#dad8cc', '#d3d3d3']) assert.ok(T.isWhite(h, 'bedroom') && T.isWhite(h, 'kitchen'), h)
  for (const m of ['Bengaluru', 'Hyderabad', 'Chennai', 'Mumbai MMR', 'Delhi NCR', 'Pune', 'Kolkata']) for (const room of ['kitchen', 'bedroom']) {
    const r = T.roomTrend(m, room, '8-16 L'); assert.equal(r.basis, 'city', `${m} ${room}`)
    for (const x of r.shades) { assert.ok(shade(x.code), `${x.code} drawable`); assert.ok(!T.isWhite(x.hex, room), `${x.name} ${x.hex} white`); assert.ok(x.weight > 0) } }
  for (const city of ['Bengaluru', 'Hyderabad', 'Chennai', 'Mumbai', 'Kochi']) for (const sq of [900, 1200, 1800]) for (const id of ['a1', 'b2', 'c3']) {
    const info = { society: { slug: `s-${city}`, city }, layout: { id, carpetSqft: sq } }, t = T.trendTheme(info) || themeById(tierOf(info).themes[0])
    assert.ok(t && tierOf(info).themes.includes(t.id), `${city} ${sq}: a theme of its size`)
    const L = T.trendLook(info, t, 4); assert.ok(L && L.why.includes(city))
    if (L.kitchen) assert.ok(!L.wardrobes.includes(L.kitchen), 'a wardrobe in the kitchen\'s shade')
    const mine = L.wardrobes.filter(Boolean); assert.equal(new Set(mine).size, mine.length, 'each bedroom its own') }
  assert.equal(T.trendLook({ society: { slug: 'x' }, layout: { id: 'a', carpetSqft: 1000 } }, themeById('japandi')), null, 'no city, no trend')
})

// ---------------------------------------------------------------- a room made real (server/renders.mjs, web/pano.js)
// Blender is a stand-in here (it writes a tiny picture per room and says so as render.py does), and so is the design step
// (renderPrep needs Chrome's 3D): the credits, the queue, the routes, the doors' arrows and what a visitor is sent are real
const JPG = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex')
function fakeBlender() {
  const f = path.join(DATA, 'fake-blender')
  writeFileSync(f, `#!/usr/bin/env node
const fs = require('fs'), path = require('path'), a = process.argv.slice(process.argv.indexOf('--') + 1)
if (a.length === 2) { fs.copyFileSync(a[0], a[1]); process.exit(0) }   // (grade.py: the mock image model)
const req = JSON.parse(fs.readFileSync(a[2], 'utf8')); fs.mkdirSync(req.out, { recursive: true })
const images = req.rooms.map((label, i) => { const name = (req.kind === 'pano' ? '360-' : '') + label.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  console.log((req.kind === 'pano' ? 'PANO ' : 'CAMERA ') + label); fs.writeFileSync(path.join(req.out, name + '.jpg'), Buffer.from('${JPG.toString('hex')}', 'hex')); console.log('RENDERED ' + name + ' 0.1')
  return { name, file: name + '.jpg', label, at: [10 + i * 2, 10], eye: 1.5, face: 90, s: 0.1 } })
fs.writeFileSync(path.join(req.out, 'done.json'), JSON.stringify({ kind: req.kind, images }))
`, { mode: 0o755 })
  return f
}
// a living room (r4) and a bedroom (r8) with a door between them, and a bedroom (r10) off a passage (r5) the living room opens on
const GEO = [
  { id: 'r4', name: 'Living', type: 'livingDining', space: 0, x: 0, y: 0, w: 20, h: 15, ops: [{ side: 'R', c: 5, w: 3, type: 'door' }, { side: 'B', c: 10, w: 3, type: 'door' }, { side: 'T', c: 8, w: 5, type: 'window' }] },
  { id: 'r8', name: 'Bedroom 2', type: 'bedroom', space: null, x: 20, y: 0, w: 12, h: 12, ops: [{ side: 'L', c: 5, w: 3, type: 'door' }] },
  { id: 'r5', name: 'Passage', type: 'passage', space: null, x: 6, y: 15, w: 8, h: 4, ops: [{ side: 'B', c: 4, w: 3, type: 'door' }] },
  { id: 'r10', name: 'Bedroom 3', type: 'bedroom', space: null, x: 4, y: 19, w: 12, h: 12, ops: [{ side: 'T', c: 6, w: 3, type: 'door' }] },
]
const standInPrep = (calls = []) => async (s, room) => {
  calls.push(room); const g = GEO.find((x) => x.id === room) || { id: room, name: 'Study', type: 'study' }
  return { home: `${s.society}/${s.layout}`, glb: '/nowhere.glb', glbMeta: '/nowhere.glb.json', pieces: [], parts: [{ label: g.name, id: g.id, name: g.name, type: g.type }], geo: GEO,
    holds: [{ kind: g.type === 'bedroom' ? 'bed' : 'sofa', room: g.name, w: 2000, d: 900, h: 800, z: 0 }] }
}
const settle = async (R) => { for (let i = 0; i < 400 && !R.idle(); i++) await new Promise((r) => setTimeout(r, 25)) }

test('a room made real: 5 views a visitor, one a room; the queue; each view only to whoever asked; arrows at the doors; the 6th refused kindly', async () => {
  const blender = fakeBlender(), root = path.join(DATA, 'renders'), prep = []
  const R = createRenders({ prepare: standInPrep(prep), root, blender, engine: () => 'blender', log: { warn() {} } }); useRenders(R)
  const { server, get, post, raw } = await serve()
  const other = await serve({}, { signedIn: false }); const ok = await other.post('/api/auth/verify', { phone: '9876500002', otp: '1234' }); const cookie2 = String(ok.headers.get('set-cookie')).split(';')[0]
  const as2 = (p) => other.raw(p, { headers: { cookie: cookie2 } })
  try {
    const home = { society: 'meridian-park', layout: PUBLIC_MERIDIAN[0] }, q = `society=${home.society}&layout=${home.layout}`
    // signed out: nothing
    const out = await serve({}, { signedIn: false }); try { assert.equal((await out.get(`/api/renders?${q}`)).status, 401); assert.equal((await out.post('/api/renders', { ...home, room: 'r4' })).status, 401) } finally { out.server.close() }
    let st = (await get(`/api/renders?${q}`)).body
    assert.equal(st.credits, 5); assert.equal(st.start, 5); assert.deepEqual(st.views, [])
    assert.equal((await post('/api/renders', { ...home, room: 'kitchen' })).status, 400)
    assert.equal((await post('/api/renders', { society: 'no-such-place', layout: 'x', room: 'r4' })).status, 404)
    const loo = await post('/api/renders', { ...home, room: 'r7' }); assert.equal(loo.status, 400, 'a bathroom has nothing designed to show')
    assert.equal((await get(`/api/renders?${q}`)).body.credits, 5, 'and no credit taken')
    const a1 = await post('/api/renders', { ...home, room: 'r4', roomName: 'Living and dining' })
    assert.equal(a1.status, 200); assert.equal(a1.body.credits, 4); assert.ok(['queued', 'working'].includes(a1.body.job.status))
    await settle(R)
    const again = await post('/api/renders', { ...home, room: 'r4', roomName: 'Living and dining' })   // the same design: no credit
    assert.equal(again.body.again, true); assert.equal(again.body.credits, 4)
    await post('/api/renders', { ...home, room: 'r8' }); await settle(R)
    await post('/api/renders', { ...home, room: 'r10' }); await settle(R)
    st = (await get(`/api/renders?${q}`)).body
    assert.equal(st.credits, 2); assert.equal(st.views.length, 3); assert.deepEqual(st.jobs, [])
    const v = Object.fromEntries(st.views.map((x) => [x.room, x]))
    assert.equal(v.r4.kind, 'pano'); assert.equal(v.r4.name, 'Living'); assert.equal(v.r4.face, 90)
    // the living room's arrows: to the bedroom through its own door, and to the bedroom off the passage at the passage door
    const to5 = v.r4.links.find((l) => l.to === v.r8.id), to7 = v.r4.links.find((l) => l.to === v.r10.id)
    assert.ok(to5 && to7, JSON.stringify(v.r4.links))
    assert.ok(Math.abs(to5.yaw - 63.4) < 0.2, `door to its right and up the plan: ${to5.yaw}`); assert.ok(to5.pitch < 0 && to5.pitch >= -40)
    assert.ok(Math.abs(to7.yaw - 180) < 0.2, `the passage door straight down the plan: ${to7.yaw}`)
    assert.ok(!to5.open && !to7.open, 'through a door: the next view opens facing its own room')
    assert.deepEqual(v.r8.links.map((l) => l.to), [v.r4.id]); assert.deepEqual(v.r10.links.map((l) => l.to), [v.r4.id], 'through the passage, by the living room\'s own door onto it')
    // what a visitor is sent: no code, price, catalogue name, file or 3D label
    assert.deepEqual(scan(st), []); assert.deepEqual(scan(a1.body), []); assert.deepEqual(scan(again.body), [])
    assert.ok(!JSON.stringify(st).match(/nowhere|glb|label|acct|state|design|\.jpg/), JSON.stringify(st).slice(0, 300))
    // the picture: for this visitor only
    const pic = await raw(v.r4.src)
    assert.equal(pic.status, 200); assert.equal(pic.headers.get('content-type'), 'image/jpeg'); assert.match(pic.headers.get('cache-control'), /^private/)
    assert.deepEqual(Buffer.from(await pic.arrayBuffer()), JPG)
    assert.equal((await as2(v.r4.src)).status, 404)
    assert.equal((await raw(v.r4.src.replace(/r4$/, 'r12'))).status, 404); assert.equal((await raw('/api/renders/../../credits.json')).status, 404)
    const st2 = await (await as2(`/api/renders?${q}`)).json()
    assert.equal(st2.credits, 5); assert.deepEqual(st2.views, [])
    // two left, then none: the 6th room is refused kindly, and the credits say 0
    await post('/api/renders', { ...home, room: 'r11' }); await settle(R); await post('/api/renders', { ...home, room: 'r12' }); await settle(R)
    const sixth = await post('/api/renders', { ...home, room: 'r3' })
    assert.equal(sixth.status, 402); assert.equal(sixth.body.credits, 0); assert.match(sixth.body.error, /^You have used your 5 room views\. Talk to a designer/)
    assert.equal((await get(`/api/renders?${q}`)).body.credits, 0)
    assert.equal(prep.length, 5, 'six asks, five made: the same design once, the 6th refused')
  } finally { server.close(); other.server.close(); useRenders(null) }
})

test('a room made real: a render that fails or is cut short gives its credit back; Engine B on the mock image model, and a picture Claude refuses is not used', async () => {
  const blender = fakeBlender(), root = path.join(DATA, 'renders-b'), acct = 'a'.repeat(24), s = { society: 'meridian-park', layout: 'd2' }
  // a failure: the credit back, and the visitor told plainly
  let R = createRenders({ prepare: async () => { throw new Error('no 3D') }, root, blender, log: { warn() {} } })
  R.ask(acct, s, 'r4'); await settle(R)
  let st = R.state(acct, s); assert.equal(st.credits, 5); assert.equal(st.jobs[0].status, 'failed'); assert.match(st.jobs[0].error, /credit is back/)
  // Engine B: our still, the mock image model (a grade on this Mac), checked; the view a still, said to be a preview
  const seen = []
  const look = { instructions: async ({ room, holds }) => ({ prompt: `a photo of the ${room.name}`, keep: holds.map((h) => h.kind), by: 'test' }),
    check: async ({ mock, keep }) => { seen.push({ mock, keep }); return { ok: true, problems: [], by: 'test' } } }
  R = createRenders({ prepare: standInPrep(), root, blender, engine: () => 'ai', look, log: { warn() {} } })
  const a = R.ask(acct, { ...s, roomName: 'Living' }, 'r4'); assert.equal(a.job.engine, 'ai'); await settle(R)
  st = R.state(acct, s)
  assert.equal(st.engine, 'ai'); assert.equal(st.credits, 4); assert.equal(st.views.length, 1)
  assert.equal(st.views[0].kind, 'still'); assert.equal(st.views[0].mock, true); assert.equal(st.views[0].links, undefined)
  assert.deepEqual(seen, [{ mock: true, keep: ['sofa'] }])
  assert.ok(existsSync(R.file(acct, st.views[0].src.split('/')[3], 'r4')))
  // a picture Claude refuses each time: tried twice, not used, the credit back
  const strict = { ...look, check: async () => ({ ok: false, problems: ['a plant was added'], by: 'test' }) }
  R = createRenders({ prepare: standInPrep(), root, blender, engine: () => 'ai', look: strict, log: { warn() {} } })
  R.ask(acct, s, 'r8'); await settle(R)
  st = R.state(acct, s); assert.equal(st.credits, 4); assert.match(st.jobs.find((j) => j.room === 'r8').error, /did not match your design/)
  // cut short by a restart: on the next start it is marked failed and its credit given back
  const id = 'f'.repeat(16); mkdirSync(path.join(root, acct, id), { recursive: true })
  writeFileSync(path.join(root, acct, id, 'job.json'), JSON.stringify({ id, acct, home: 'meridian-park/d2', design: 'x', room: 'r10', engine: 'blender', status: 'working', progress: 0.4, at: new Date().toISOString() }))
  const before = JSON.parse(readFileSync(path.join(root, 'credits.json'), 'utf8')).accounts[acct].left
  R = createRenders({ prepare: standInPrep(), root, blender, log: { warn() {} } })
  assert.equal(R.credits(acct), before + 1); assert.match(R.state(acct, s).jobs.find((j) => j.id === id).error, /cut short/)
  R.forget(acct); assert.ok(!existsSync(path.join(root, acct)))
})

test('the doors\' arrows: an opening between the parts of one living space; never through a window', () => {
  const geo = [
    { id: 'r1', name: 'Living', type: 'living', space: 3, x: 0, y: 0, w: 14, h: 12, ops: [{ side: 'L', c: 6, w: 4, type: 'window' }] },
    { id: 'r3', name: 'Dining', type: 'dining', space: 3, x: 14, y: 0, w: 10, h: 12, ops: [] },
    { id: 'r4', name: 'Balcony', type: 'balcony', space: null, x: -6, y: 0, w: 6, h: 12, ops: [] },
  ]
  const others = new Map([['r1', 'v1'], ['r3', 'v3'], ['r4', 'v4']])
  const a = arrowsOf(geo, { room: 'r1', at: [7, 6], eye: 1.5 }, others)
  assert.deepEqual(a.map((x) => x.to), ['v3'])
  assert.ok(Math.abs(a[0].yaw - 90) < 0.1, `the open edge straight to the right: ${a[0].yaw}`)
  assert.equal(a[0].open, true, 'an open edge, so the walk keeps its heading')
})
