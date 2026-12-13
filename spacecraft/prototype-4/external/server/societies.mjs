// The societies a visitor can pick, one file each in SpaceCraft Alterego/societies/<slug>.json: the society's facts,
// and each of its layouts (a unit type) with its facts (name, carpet area, which flats it is), the builder's sheet it was
// traced from (this Mac only), the trace (rooms and openings over that sheet, in the sheet's pixels: v5's plan lab format,
// prototype-5/web/lab.js) and the plan made from it (v5's public plan, in mm: prototype-5/server/public/plan.mjs).
//
// A layout goes public only once its plan is checked (the lab's "This plan is right"). Nothing a visitor gets carries the
// sheet, the trace's labels or the builder's own words: only the society's name and facts, each layout's name, carpet
// area and flats, and the plan's shapes.
import './catalogue-pick.mjs'   // first: V2's catalogue or V1's, before anything reads one (PD, 15 Nov 2026)
import { readFileSync, writeFileSync, existsSync, readdirSync, renameSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { cleanPlan, MM } from '../../../prototype-5/server/public/plan.mjs'
import { toPublicPlan } from '../../../prototype-5/web/tracedplan.mjs'
import { placeStairs } from './stairs.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const DIR = process.env.SC4X_SOCIETIES || path.resolve(HERE, '../../../societies')
// the builders' published sheets (plan-corpus/README.md: inside Protos only, never on a customer page)
export const CORPUS = process.env.SC4X_CORPUS || path.resolve(HERE, '../../../plan-corpus')
const SLUG = /^[a-z0-9][a-z0-9-]{0,47}$/, LAYOUT = /^[a-z0-9][a-z0-9-]{0,23}$/

const bad = (message, status = 400) => Object.assign(new Error(message), { status })
const fileOf = (slug) => { if (!SLUG.test(slug)) throw bad('No such society', 404); return path.join(DIR, `${slug}.json`) }

export function list() {
  if (!existsSync(DIR)) return []
  return readdirSync(DIR).filter((f) => /^[a-z0-9-]+\.json$/.test(f)).map((f) => JSON.parse(readFileSync(path.join(DIR, f), 'utf8'))).sort((a, b) => a.name.localeCompare(b.name))
}
export function get(slug) {
  const f = fileOf(slug)
  if (!existsSync(f)) throw bad('No such society', 404)
  return JSON.parse(readFileSync(f, 'utf8'))
}
export function save(soc) {
  mkdirSync(DIR, { recursive: true })
  const f = fileOf(soc.slug), tmp = `${f}.tmp`
  writeFileSync(tmp, JSON.stringify(soc, null, 1) + '\n'); renameSync(tmp, f)
  return soc
}
export function layoutOf(soc, id) {
  const l = LAYOUT.test(String(id)) && soc.layouts.find((x) => x.id === id)
  if (!l) throw bad('No such layout', 404)
  return l
}
export const isPublic = (l) => l.status === 'checked' && !!l.plan

// ---------------------------------------------------------------- what a visitor sees
const ordinal = (n) => (n === 0 ? 'ground' : `${n}${[, 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] || 'th'}`)
const list2 = (xs) => (xs.length < 2 ? String(xs[0]) : xs.length === 2 ? `${xs[0]} and ${xs[1]}` : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
const run = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length > 2 && s[s.length - 1] - s[0] === s.length - 1 ? `${s[0]} to ${s[s.length - 1]}` : list2(s) }
const floorsText = (fl) => list2(fl.map(([a, b]) => (a === b ? ordinal(a) : `${ordinal(a)} to ${ordinal(b)}`)))
// a society of several buildings, each numbering its own towers (Eden Park: Building 2 has Towers 1 to 10, Building 3 a
// Tower 1): a tower is kept as building x 100 + tower (206 is Building 2, Tower 6), and said that way
const towerName = (t, buildings) => (buildings ? `Building ${Math.floor(t / 100)}, Tower ${t % 100}` : `Tower ${t}`)
export function towersText(ts, buildings) {
  if (!buildings) return `Tower${ts.length > 1 ? 's' : ''} ${run(ts)}`
  const by = new Map(); for (const t of [...ts].sort((a, b) => a - b)) (by.get(Math.floor(t / 100)) || by.set(Math.floor(t / 100), []).get(Math.floor(t / 100))).push(t % 100)
  return [...by].map(([b, xs]) => `Tower${xs.length > 1 ? 's' : ''} ${run(xs)} of Building ${b}`).join(' and ')
}
/** Where a layout is, in plain words: "flats 1 and 6 in Towers 6 to 10". */
export function whereText(l, buildings = false) {
  const byTowers = new Map()
  for (const f of l.flats || []) { const k = f.towers.join(','); (byTowers.get(k) || byTowers.set(k, []).get(k)).push(f) }
  return [...byTowers.values()].map((fs) => `flat${fs.length > 1 ? 's' : ''} ${list2(fs.map((f) => f.flat))} in ${towersText(fs[0].towers, buildings)}`).join('; ')
}
const outline = (plan) => plan.rooms.map((r) => ({ type: r.type, x: r.x, y: r.y, w: r.w, d: r.d }))

/** The societies with a layout a visitor can open. */
export function publicList() {
  return list().filter((s) => s.layouts.some(isPublic)).map((s) => ({ slug: s.slug, name: s.name, township: s.township || null, builder: s.builder || null, city: s.city, locality: s.locality,
    homes: s.homes || null, bhk: s.bhk || [], layouts: s.layouts.filter(isPublic).length, kind: kindOf(s) }))
}
// villas: every public layout a home on more than one floor (no towers, no flat numbers)
const kindOf = (s) => (s.layouts.filter(isPublic).every((l) => l.floors) ? 'villas' : 'apartments')
/** One society as a visitor sees it: its facts and its public layouts, each with its rooms' shapes. */
export function publicSociety(slug) {
  const s = get(slug), layouts = s.layouts.filter(isPublic)
  if (!layouts.length) throw bad('No such society', 404)
  return { slug: s.slug, name: s.name, township: s.township || null, builder: s.builder || null, city: s.city, locality: s.locality, homes: s.homes || null, kind: kindOf(s),
    towers: s.towers || [], ...(s.buildings ? { buildings: true } : {}), floors: s.floors || null,
    layouts: layouts.map((l) => ({ id: l.id, name: l.name, type: l.type, bhk: l.bhk, carpetSqft: l.carpetSqft, where: whereText(l, !!s.buildings), rooms: outline(l.plan),
      ...(l.floors ? { levels: l.floors.map((f) => ({ level: f.level, name: f.name, rooms: outline(f.plan) })) } : {}),
      flats: (l.flats || []).map((f) => ({ towers: f.towers, flat: f.flat, floors: f.floors })) })) }
}

/** The layout a flat is, from its tower and its flat number as people say it ("1006": 10th floor, flat 6). */
export function findFlat(slug, towerIn, numberIn) {
  const s = get(slug), tower = Number(String(towerIn).replace(/\D/g, '')), raw = String(numberIn).toUpperCase().replace(/\s/g, '')
  const m = raw.match(/^(G|GF|UG)?-?(\d{1,4})$/)
  if (!tower || !m) return { found: false, why: 'Tell me the tower and the flat number, like Tower 7, flat 1006.' }
  const n = Number(m[2]), floor = m[1] ? 0 : n < 100 ? 0 : Math.floor(n / 100), flat = m[1] ? n % 100 : n < 100 ? n : n % 100
  if (s.towers?.length && !s.towers.includes(tower)) return { found: false, why: `${s.name} has ${towersText(s.towers, s.buildings)}.` }
  for (const l of s.layouts.filter(isPublic)) {
    for (const f of l.flats || []) {
      if (f.flat === flat && f.towers.includes(tower) && f.floors.some(([a, b]) => floor >= a && floor <= b)) return { found: true, layout: l.id, tower, floor, flat }
    }
  }
  return { found: false, tower, floor, flat, why: `I don't have the plan of flat ${flat} on the ${ordinal(floor)} floor of ${towerName(tower, s.buildings)} yet. Pick the layout that looks like your home.` }
}

/** A layout's plan as the engine designs it; flipped: the mirror image (the flats on the other side of a tower). A villa
 *  has its floors too, each with its plan, its names and where it sits over the ground floor (mirrored with it). */
export function planOf(slug, id, flip = false) {
  const s = get(slug), l = layoutOf(s, id)
  if (!isPublic(l)) throw bad('No such layout', 404)
  const width = (p) => Math.max(...p.rooms.map((r) => r.x + r.w))
  const floors = l.floors ? l.floors.map((f) => ({ level: f.level, name: f.name, names: f.names || null, plan: flip ? mirror(f.plan) : f.plan,
    offset: flip ? [width(l.floors[0].plan) - width(f.plan) - f.offset[0], f.offset[1]] : f.offset })) : null
  return { society: s, layout: l, plan: flip ? mirror(l.plan) : l.plan, names: l.names || null, floors }
}
/** A designed home's rooms named as the sheet names them (Bedroom 1, Toilet 2); a room used for something else says what
 *  it was ("Study (Bedroom 3)"). base: the layout's own plan; used: the plan designed, its rooms' uses changed. */
export function nameRooms(design, names, base, used) {
  if (!names) return design
  const TYPE_NAME = { bedroom: 'Bedroom', study: 'Study', dressing: 'Dressing room', puja: 'Puja room', store: 'Store' }
  // a name printed on two separate spaces (two "BALCONY"s) stays SpaceCraft's own (Balcony 1, Balcony 2)
  const spaces = new Map()
  base.rooms.forEach((r, i) => { const n = names[i]; if (n) (spaces.get(n) || spaces.set(n, new Set()).get(n)).add(r.joins == null ? `i${i}` : `j${r.joins}`) })
  for (const r of design.rooms) {
    const i = Number(r.id.slice(1)) - 1, printed = names[i]
    if (!printed || spaces.get(printed).size > 1) continue
    const was = base.rooms[i]?.type, now = used.rooms[i]?.type
    r.name = was && now && was !== now ? `${TYPE_NAME[now] || r.name} (${printed})` : printed
  }
  return design
}
export function mirror(plan) {
  const W = Math.max(...plan.rooms.map((r) => r.x + r.w))
  const rooms = plan.rooms.map((r) => ({ ...r, x: W - r.x - r.w }))
  const openings = plan.openings.map((o) => {
    const r = plan.rooms[o.room], flipSide = { L: 'R', R: 'L' }[o.side]
    if (flipSide) return { ...o, side: flipSide }
    const out = { ...o, at: Math.max(0, r.w - o.at - o.w) }
    if (o.hinge) out.hinge = o.hinge === 'start' ? 'end' : 'start'
    return out
  })
  // a washroom's WC, basin and shower area mirrored with it, on the other side wall
  const fixtures = (plan.fixtures || []).map((f) => ({ ...f, x: W - f.x - f.w, ...(f.wall ? { wall: { L: 'R', R: 'L' }[f.wall] || f.wall } : {}) }))
  return cleanPlan({ rooms, openings, ...(fixtures.length ? { fixtures } : {}) })
}

// ---------------------------------------------------------------- tracing (this Mac only)
const TYPES = new Set(['bedroom', 'living', 'livingDining', 'dining', 'kitchen', 'bathroom', 'foyer', 'utility', 'balcony', 'passage', 'dressing', 'study', 'puja', 'store'])
const KINDS = new Set(['door', 'sliding', 'opening', 'window'])
const FIXTURES = new Set(['wc', 'basin', 'shower', 'wet'])
/** A trace as saved: rebuilt from known fields, numbers only, within limits; throws a 400 (v5's cleanEdit, server.mjs). */
export function cleanTrace(p, [W, H]) {
  const n = (v, lo, hi) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw bad('a number out of range'); return Math.round(v * 10) / 10 }
  const box = (q) => { if (!Array.isArray(q) || q.length !== 4) throw bad('a room part is four numbers'); const [x0, y0, x1, y1] = q.map((v) => n(v, -W, 2 * W + 2 * H)); if (x1 <= x0 || y1 <= y0) throw bad('a room part has no size'); return [x0, y0, x1, y1] }
  if (!p || !Array.isArray(p.rooms) || p.rooms.length > 120 || !Array.isArray(p.openings) || p.openings.length > 400) throw bad('no plan')
  return {
    from: ['claude', 'hand', 'rooms', 'wall', 'line', 'blank'].includes(p.from) ? p.from : null,
    status: p.status === 'final' ? 'final' : 'draft',
    pxPerFt: p.pxPerFt == null ? null : n(p.pxPerFt, 0.5, 400),
    rooms: p.rooms.map((r) => {
      if (!r || !TYPES.has(r.type) || !Array.isArray(r.parts) || !r.parts.length || r.parts.length > 30) throw bad('a room needs a known type and its parts')
      const printed = Array.isArray(r.printed) && r.printed.length === 2 ? r.printed.map((v) => n(v, 0.5, 100)) : null
      return { type: r.type, named: r.named !== false, label: typeof r.label === 'string' ? r.label.slice(0, 60) : null, printed, group: r.group == null ? null : n(r.group, 0, 999), parts: r.parts.map(box),
        ...(Number.isInteger(r.floor) && r.floor >= 0 && r.floor < 4 ? { floor: r.floor } : {}) }   // the floor it is on, said by hand (floorsOf)
    }),
    openings: p.openings.map((o) => {
      if (!o || !KINDS.has(o.kind) || typeof o.horiz !== 'boolean') throw bad('an opening needs a kind and a direction')
      const a = n(o.a, -W, 2 * W + 2 * H), b = n(o.b, -W, 2 * W + 2 * H)
      if (b <= a) throw bad('an opening has no width')
      return { kind: o.kind, horiz: o.horiz, pos: n(o.pos, -W, 2 * W + 2 * H), a, b, main: o.main === true, hinge: o.hinge === 'b' ? 'b' : 'a', into: o.into === -1 ? -1 : 1, lintel: o.lintel === true }
    }),
    // a washroom's WC, basin and shower area as the sheet draws them (fixturesPass, server/firstcut.mjs; PD, 8 Nov 2026),
    // on the sheet's pixels: one that names no room of this trace, or has no size, is left out
    ...(Array.isArray(p.fixtures) ? { fixtures: p.fixtures.slice(0, 200).flatMap((f) => {
      if (!f || !FIXTURES.has(f.kind) || !Number.isInteger(f.room) || f.room < 0 || f.room >= p.rooms.length) return []
      let q; try { q = box(f.box) } catch { return [] }
      return [{ room: f.room, kind: f.kind, box: q, ...(['T', 'B', 'L', 'R'].includes(f.wall) ? { wall: f.wall } : {}), ...(f.kind === 'wc' && f.inset === true ? { inset: true } : {}), ...(f.unsure === true ? { unsure: true } : {}) }]
    }) } : {}),
  }
}

// ---------------------------------------------------------------- a home on more than one floor (a villa)
// A builder's villa sheet draws each floor as a panel of its own, side by side at one scale: Ground Floor, First Floor
// (and a terrace, open to the sky, which is not traced). A trace's rooms fall into those panels; each panel is a floor,
// the leftmost the ground. A room's own floor (room.floor) is taken first, if the trace gives one.
export const FLOOR_NAMES = ['Ground floor', 'First floor', 'Second floor', 'Third floor']
const MM_FT = 304.8
const boxOf = (r) => [Math.min(...r.parts.map((q) => q[0])), Math.min(...r.parts.map((q) => q[1])), Math.max(...r.parts.map((q) => q[2])), Math.max(...r.parts.map((q) => q[3]))]
/** The floors of a trace, [{ level, rooms: [i], openings: [j] }], or null for a home on one floor. */
export function floorsOf(trace) {
  const k = trace.pxPerFt || 10, R = trace.rooms
  if (!R.length) return null
  let groups
  if (R.every((r) => Number.isInteger(r.floor))) groups = [...new Set(R.map((r) => r.floor))].sort((a, b) => a - b).map((f) => R.map((r, i) => (r.floor === f ? i : -1)).filter((i) => i >= 0))
  else {
    // panels: rooms whose spans across the sheet overlap or nearly touch (a foot and a half) are one panel. A villa's
    // sheet lays its floors side by side (the leftmost the ground floor); a duplex flat's may stack them (Aston Park C1A,
    // 5 Nov 2026), the ground floor the one with the main door
    const panels = (ax) => {
      const spans = R.map((r, i) => { const b = boxOf(r); return { i, a: b[ax], b: b[ax + 2] } }).sort((x, y) => x.a - y.a)
      const gs = []; let cur = null
      for (const sp of spans) { if (cur && sp.a <= cur.b + 1.5 * k) { cur.rooms.push(sp.i); cur.b = Math.max(cur.b, sp.b) } else { cur = { rooms: [sp.i], b: sp.b }; gs.push(cur) } }
      return gs.map((g) => g.rooms)
    }
    let ax = 0; groups = panels(0)
    if (groups.filter((g) => g.length >= 3).length < 2) { ax = 1; groups = panels(1) }
    // a stray piece (a deck drawn apart) joins the panel nearest it; a home is on more than one floor only when two
    // panels are each a home's worth of rooms
    const big = groups.filter((g) => g.length >= 3)
    if (big.length < 2) return null
    for (const g of groups.filter((g) => g.length < 3)) {
      const c = (g2) => { const bs = g2.map((i) => boxOf(R[i])); return (Math.min(...bs.map((b) => b[ax])) + Math.max(...bs.map((b) => b[ax + 2]))) / 2 }
      big.sort((a, b) => Math.abs(c(a) - c(g)) - Math.abs(c(b) - c(g)))[0].push(...g)
    }
    groups = big.sort((a, b) => Math.min(...a.map((i) => boxOf(R[i])[ax])) - Math.min(...b.map((i) => boxOf(R[i])[ax])))
    if (ax === 1) {
      // stacked: the panel the main door opens into is the ground floor, the others in the order they are drawn
      const main = (trace.openings || []).find((o) => o.main), into = main ? groups.findIndex((g) => g.some((i) => R[i].parts.some((q) => (main.horiz ? main.pos >= q[1] - k && main.pos <= q[3] + k && (main.a + main.b) / 2 > q[0] && (main.a + main.b) / 2 < q[2] : main.pos >= q[0] - k && main.pos <= q[2] + k && (main.a + main.b) / 2 > q[1] && (main.a + main.b) / 2 < q[3])))) : -1
      if (into > 0) groups = [groups[into], ...groups.filter((_, j) => j !== into)]
    }
  }
  if (groups.length < 2) return null
  const floorOfRoom = new Map(); groups.forEach((g, f) => g.forEach((i) => floorOfRoom.set(i, f)))
  // an opening goes with the floor whose rooms it touches
  const near = (o, i) => R[i].parts.some((q) => { const [lo, hi, e0, e1] = o.horiz ? [q[0], q[2], q[1], q[3]] : [q[1], q[3], q[0], q[2]]; return Math.min(o.b, hi) - Math.max(o.a, lo) > 0 && (Math.abs(o.pos - e0) < k || Math.abs(o.pos - e1) < k) })
  const ops = groups.map(() => [])
  trace.openings.forEach((o, j) => { const i = R.findIndex((_, i2) => near(o, i2)); if (i >= 0) ops[floorOfRoom.get(i)].push(j) })
  return groups.map((rooms, level) => ({ level, rooms, openings: ops[level] }))
}
/** Where floor f sits over floor 0 on the sheet: the shift (sheet pixels) that lays its walls on floor 0's, found from
 *  the walls the two share (a villa's outer walls and its staircase run through every floor). */
function alignFloors(trace, f0, f) {
  const k = trace.pxPerFt || 10, edges = (fl, axis) => fl.rooms.flatMap((i) => trace.rooms[i].type === 'balcony' ? [] : trace.rooms[i].parts.flatMap((q) => axis ? [q[1], q[3]] : [q[0], q[2]]))
  const box = (fl) => { const bs = fl.rooms.filter((i) => trace.rooms[i].type !== 'balcony').map((i) => boxOf(trace.rooms[i])); return [Math.min(...bs.map((b) => b[0])), Math.min(...bs.map((b) => b[1]))] }
  const [ax, ay] = box(f0), [bx, by] = box(f)
  const best = (axis, guess) => {
    const e0 = edges(f0, axis), e1 = edges(f, axis); let top = { d: guess, n: -1 }
    for (let d = guess - 6 * k; d <= guess + 6 * k; d += k / 8) {
      const n = e1.reduce((t, x) => t + (e0.some((y) => Math.abs(x - d - y) < 0.35 * k) ? 1 : 0), 0)
      if (n > top.n || (n === top.n && Math.abs(d - guess) < Math.abs(top.d - guess))) top = { d, n }
    }
    return top.d
  }
  return [best(0, bx - ax), best(1, by - ay)]
}
/** A layout's floors, each a plan of its own: [{ level, name, plan, names, offset: [x, y] mm of its plan's corner over the
 *  ground floor's plan's corner }]; null for a home on one floor. */
function floorPlans(clean) {
  const fl = floorsOf(clean); if (!fl) return null
  const k = clean.pxPerFt, out = []
  let origin0 = null
  for (const f of fl) {
    const sub = { ...clean, rooms: f.rooms.map((i) => clean.rooms[i]), openings: f.openings.map((j) => clean.openings[j]),
      fixtures: (clean.fixtures || []).filter((x) => f.rooms.includes(x.room)).map((x) => ({ ...x, room: f.rooms.indexOf(x.room) })) }
    const made = toPublicPlan(sub); if (!made.plan.rooms.length) continue
    const plan = cleanPlan(made.plan)
    // the corner toPublicPlan measures this floor's plan from: its rooms' least x and y on the sheet
    const kept = [...new Set(made.of)].map((i) => sub.rooms[i]), origin = [Math.min(...kept.flatMap((r) => r.parts.map((q) => q[0]))), Math.min(...kept.flatMap((r) => r.parts.map((q) => q[1])))]
    const d = f.level === 0 ? [0, 0] : alignFloors(clean, fl[0], f)
    if (f.level === 0) origin0 = origin
    out.push({ level: f.level, name: FLOOR_NAMES[f.level] || `Floor ${f.level}`, plan, names: made.of.map((i) => printedName(sub.rooms[i]?.label)),
      offset: f.level === 0 ? [0, 0] : [0, 1].map((a) => Math.round(((origin[a] - d[a] - origin0[a]) / k) * MM_FT)) })
  }
  return out.length > 1 ? out : null
}

/** A trace saved on a layout: its plan made again from it (the public plan, checked as a visitor's would be). A trace
 *  marked final ("This plan is right") makes the layout public; any other save keeps it a draft. Each save keeps the
 *  one before (the last ten). */
export function setTrace(slug, id, trace, by) {
  const s = get(slug), l = layoutOf(s, id)
  if (trace === null) { l.versions = [...(l.versions || []), ...(l.trace ? [{ trace: l.trace, at: l.tracedAt, by: l.tracedBy }] : [])].slice(-10); l.trace = null; l.plan = null; l.status = 'untraced'; save(s); return l }
  const clean = cleanTrace(trace, l.sheet.size)
  if (!(clean.pxPerFt > 0)) throw bad('The trace needs a scale (pixels a foot)')
  // a trace saved without its fixtures (the lab before it drew them) keeps the ones it had, on the same rooms
  if (!Array.isArray(trace.fixtures) && l.trace && Array.isArray(l.trace.fixtures) && l.trace.rooms && l.trace.rooms.length === clean.rooms.length) clean.fixtures = l.trace.fixtures
  const made = toPublicPlan(clean)
  // a villa: each floor its own plan, the ground floor's the layout's plan (its picture, its outline)
  const floors = floorPlans(clean)
  const plan = floors ? floors[0].plan : made.plan.rooms.length ? cleanPlan(made.plan) : null
  if (l.trace) l.versions = [...(l.versions || []), { trace: l.trace, at: l.tracedAt, by: l.tracedBy }].slice(-10)
  l.trace = clean; l.tracedAt = new Date().toISOString(); l.tracedBy = by || 'hand'
  l.plan = plan; l.skipped = made.skipped.length ? made.skipped : undefined
  if (floors) l.floors = floors; else delete l.floors
  // each room by the name its sheet prints (the visitor's own brochure says Bedroom 1, Toilet 2), else none: by public room
  l.names = floors ? floors[0].names : plan ? made.of.map((i) => printedName(clean.rooms[i]?.label)) : null
  l.status = clean.status === 'final' && plan ? 'checked' : 'draft'
  if (l.status === 'checked') { l.checkedBy = by === 'claude' ? 'Claude' : 'the plan lab'; l.checkedAt = l.tracedAt } else { delete l.checkedBy; delete l.checkedAt }
  l.check = checkOf(l)
  save(s)
  return l
}

/** A layout's washroom fixtures (WC, basin, shower area: fixturesPass, server/firstcut.mjs) saved on its trace, and its
 *  plan (and a villa's floors) made again with them. Its status, checks and versions stay as they are: the rooms and
 *  doors are not changed, and a person checks the fixtures in the plan lab as the rest. */
export function setFixtures(slug, id, fixtures, by) {
  const s = get(slug), l = layoutOf(s, id)
  if (!l.trace) throw bad('Trace it first: fixtures go on a traced plan.', 409)
  const clean = cleanTrace({ ...l.trace, fixtures }, l.sheet.size)
  l.trace = { ...l.trace, fixtures: clean.fixtures || [] }
  const made = toPublicPlan(clean), floors = floorPlans(clean)
  const plan = floors ? floors[0].plan : made.plan.rooms.length ? cleanPlan(made.plan) : null
  const same = (a, b) => JSON.stringify({ rooms: a && a.rooms, openings: a && a.openings }) === JSON.stringify({ rooms: b && b.rooms, openings: b && b.openings })
  const changed = !!l.plan && !same(l.plan, plan)
  l.plan = plan
  if (floors) l.floors = floors
  l.fixturesBy = by || 'hand'; l.fixturesAt = new Date().toISOString()
  save(s)
  return { layout: l, fixtures: (l.trace.fixtures || []).length, planned: ((plan && plan.fixtures) || []).length, changed }
}

/** A builder's room label as a visitor reads it: "BEDROOM-1" is Bedroom 1, "M. BEDROOM" the main bedroom, "TOI-2" Toilet 2. */
export function printedName(label) {
  if (!label) return null
  let t = String(label).replace(/[•*]/g, '').replace(/\s+/g, ' ').trim()
  if (!/[a-z]/i.test(t) || t.length > 40) return null
  t = t.replace(/^M\.?\s*BED\s*-?\s*ROOM\b/i, 'Main bedroom').replace(/\bBED\s*-\s*ROOM\b|\bBED ROOM\b/i, 'Bedroom').replace(/\bTOI\.?\b/i, 'Toilet')
  t = t.replace(/\s*-\s*(\d+)\b/, ' $1').replace(/\b0(\d)\b/, '$1')
  t = t.toLowerCase().replace(/\s*\/\s*/g, ' / ').replace(/[.\s]+$/, '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** A layout made public, taken back to a draft or hidden, with who did it: a trace saved final in the lab is checked by
 *  the person who saved it; Claude's own review of a trace against its sheet says so, and is never anyone else's check. */
export function setStatus(slug, id, status, by) {
  const s = get(slug), l = layoutOf(s, id)
  if (!['draft', 'checked', 'hidden'].includes(status)) throw bad('status is draft, checked or hidden')
  if (status === 'checked' && !l.plan) throw bad('Trace it first: a layout goes public with a plan.', 409)
  l.status = status
  if (status === 'checked') { l.checkedBy = String(by || 'admin').slice(0, 60); l.checkedAt = new Date().toISOString() } else { delete l.checkedBy; delete l.checkedAt }
  save(s)
  return l
}

/** The checks a person reads before calling a plan right: its area against the sheet's carpet area, and its rooms. */
export function checkOf(l) {
  if (!l.plan) return null
  // every floor of a villa
  const plans = l.floors ? l.floors.map((f) => f.plan) : [l.plan]
  const sqft = (r) => (r.w * r.d) / (MM * MM)
  const inside = plans.flatMap((p) => p.rooms).filter((r) => r.type !== 'balcony').reduce((t, r) => t + sqft(r), 0)
  // a room drawn in pieces (joined) counts once
  const count = (t) => plans.reduce((n, p, f) => n + new Set(p.rooms.map((r, i) => (r.type === t ? (r.joins == null ? `i${i}` : `j${r.joins}`) : null)).filter(Boolean)).size, 0)
  const ops = plans.flatMap((p) => p.openings)
  return { roomsSqft: Math.round(inside), carpetSqft: l.carpetSqft || null, byCarpet: l.carpetSqft ? Math.round((inside / l.carpetSqft - 1) * 100) : null, floors: plans.length,
    bedrooms: count('bedroom'), bathrooms: count('bathroom'), kitchens: count('kitchen'), doors: ops.filter((o) => o.kind !== 'window').length, windows: ops.filter((o) => o.kind === 'window').length,
    noWayIn: plans.flatMap((p, f) => noWayIn(p).map((i) => `${l.floors ? `${FLOOR_NAMES[f] || `Floor ${f}`}: ` : ''}${p.rooms[i].type} ${i + 1}`)),
    // a villa: a staircase (v3's, server/stairs.mjs) between each two floors, or the floors it found no stair hall for
    noStairs: l.floors ? noStairs(l.floors) : [] }
}
function noStairs(floors) {
  let placed = []; try { placed = placeStairs(floors) } catch { placed = [] }
  return floors.slice(1).filter((f) => !placed.some((s) => s.above === f.level)).map((f) => `${FLOOR_NAMES[f.level - 1] || `Floor ${f.level - 1}`} to ${(FLOOR_NAMES[f.level] || `floor ${f.level}`).toLowerCase()}`)
}
// the rooms a visitor cannot walk to: no door, opening or open edge on the way from the main door (a door with no room
// across it), or on an upper floor from its passages (the stair hall); parts of one room are joined. A trace that missed
// a bedroom's door shuts a whole suite off in the walk through (Aspen's first floors, 2 Nov 2026)
function noWayIn(plan) {
  const R = plan.rooms, OPP = { T: 'B', B: 'T', L: 'R', R: 'L' }, H = (s) => s === 'T' || s === 'B', E = 20
  const line = (r, s) => (s === 'T' ? r.y : s === 'B' ? r.y + r.d : s === 'L' ? r.x : r.x + r.w), st = (r, s) => (H(s) ? r.x : r.y), ln = (r, s) => (H(s) ? r.w : r.d)
  const adj = R.map(() => new Set()), out = new Set(), link = (a, b) => { adj[a].add(b); adj[b].add(a) }
  R.forEach((a, i) => R.forEach((b, j) => { if (j > i && a.joins != null && a.joins === b.joins) link(i, j) }))
  for (const o of plan.openings) {
    if (o.kind === 'window') continue
    const A = R[o.room], c = st(A, o.side) + o.at + o.w / 2
    const k = R.findIndex((B, i) => i !== o.room && Math.abs(line(B, OPP[o.side]) - line(A, o.side)) < E && c > st(B, o.side) - E && c < st(B, o.side) + ln(B, o.side) + E)
    if (k >= 0) link(o.room, k); else if (o.kind === 'door' && A.type !== 'balcony') out.add(o.room)
  }
  const seeds = out.size ? [...out] : R.map((r, i) => (r.type === 'passage' || r.type === 'foyer' ? i : -1)).filter((i) => i >= 0)
  if (!seeds.length) return []
  const seen = new Set(seeds), q = [...seeds]
  while (q.length) { const i = q.shift(); for (const k of adj[i]) if (!seen.has(k)) { seen.add(k); q.push(k) } }
  return R.map((r, i) => i).filter((i) => !seen.has(i))
}

/** A layout as v5's plan lab reads a sheet (prototype-5/web/lab.js): the lab is how a person corrects a trace. */
export function labSheet(soc, l) {
  return {
    id: `${soc.slug}--${l.id}`, project: `${soc.name} · Type ${l.type} (${l.name})`, city: soc.city, bhk: `${l.bhk} BHK`, printedRooms: (l.printed || []).length, carpetSqft: l.carpetSqft || null,
    file: l.sheet.file, size: l.sheet.size, labels: l.labels || [], traces: {}, made: l.tracedAt || null,
  }
}
export function labEdit(soc, l) {
  return l.trace ? { id: `${soc.slug}--${l.id}`, project: soc.name, ...l.trace, size: l.sheet.size, saved: l.tracedAt } : null
}
export const labId = (id) => { const m = String(id).match(/^([a-z0-9-]+?)--([a-z0-9-]+)$/); return m ? { slug: m[1], layout: m[2] } : null }
/** The builder's sheet, from the plan corpus only (a crawled builder's folder, or uploads/). */
export function sheetFile(l) {
  const name = /^[a-z0-9-]{1,40}$/.test(l.sheet.corpus || 'prestige') ? (l.sheet.corpus || 'prestige') : 'prestige'
  const corpus = path.resolve(CORPUS, name), f = path.resolve(corpus, l.sheet.file)
  if (!f.startsWith(corpus + path.sep) || !existsSync(f)) throw bad('No sheet', 404)
  return f
}

// ---------------------------------------------------------------- adding societies and layouts (this Mac only)
/** An image's size in pixels from its header (JPEG or PNG), without decoding it. */
export function imageSize(buf) {
  if (buf[0] === 0x89 && buf.toString('ascii', 1, 4) === 'PNG') return [buf.readUInt32BE(16), buf.readUInt32BE(20)]
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    for (let i = 2; i < buf.length - 9;) {
      if (buf[i] !== 0xff) { i++; continue }
      const m = buf[i + 1], len = buf.readUInt16BE(i + 2)
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]
      i += 2 + len
    }
  }
  throw bad('Not a JPEG or PNG image')
}
const slugOf = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24)
// an id no other layout has: the next "-2", "-3" kept within the 24 characters (two long sheet names cut to the same 24
// used to come back the same id for ever: Pine Forest's two studio sheets, 6 Nov 2026)
const freeId = (base, taken) => { let id = base; for (let n = 2; taken(id); n++) id = `${base.slice(0, 23 - String(n).length).replace(/-+$/, '')}-${n}`; return id }
/** The projects in a crawled builder's corpus with unit plans downloaded, for "Add a society". */
export function corpusProjects(builder = 'prestige') {
  const dir = path.resolve(CORPUS, builder), plans = JSON.parse(readFileSync(path.join(dir, 'plans.json'), 'utf8')), have = new Set(list().map((x) => x.source?.project))
  const by = new Map()
  for (const r of plans) {
    if (r.kind !== 'unit' || r.duplicateOf || !r.downloaded || !r.file || !existsSync(path.join(dir, r.file))) continue
    const p = by.get(r.project) || by.set(r.project, { project: r.project, name: r.projectName, city: r.city, locality: r.locality, status: r.status, units: 0, bhk: new Set() }).get(r.project)
    p.units++; if (r.bhk) p.bhk.add(r.bhk)
  }
  return [...by.values()].map((p) => ({ ...p, bhk: [...p.bhk].sort(), added: have.has(p.project) })).sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name))
}
/** A society made from a corpus project: one layout a unit sheet, untraced; Claude's first cut fills in its facts. */
export function importProject(project, builder = 'prestige') {
  if (!/^[a-z0-9-]{1,80}$/.test(String(project))) throw bad('No such project', 404)
  const dir = path.resolve(CORPUS, builder), rows = JSON.parse(readFileSync(path.join(dir, 'plans.json'), 'utf8')).filter((r) => r.project === project)
  const units = rows.filter((r) => r.kind === 'unit' && !r.duplicateOf && r.downloaded && r.file && existsSync(path.join(dir, r.file)))
  if (!units.length) throw bad('That project has no unit plans downloaded', 404)
  const slug = slugOf(project).replace(/-+$/, '') || 'society'
  if (existsSync(fileOf(slug))) throw bad('That society is already added', 409)
  const r0 = units[0], name = String(r0.projectName).replace(/\s*@\s*.*$/, '').trim(), township = (String(r0.projectName).match(/@\s*(.+)$/) || [])[1] || null
  const ids = new Set(), layouts = units.map((r) => {
    const id = freeId(slugOf(r.typeCode || r.name) || 'layout', (x) => ids.has(x)); ids.add(id)
    return { id, type: r.typeCode || null, name: r.name || null, bhk: Number.parseFloat(r.bhk) || null, carpetSqft: null, saleSqft: r.areaSqft || null, flats: [],
      sheet: { corpus: builder, file: r.file, size: imageSize(readFileSync(path.join(dir, r.file))) }, printed: [], trace: null, plan: null, status: 'untraced' }
  })
  return save({ v: 1, slug, name, township: township ? township.replace(/\s*Sarjapur$/, '').trim() : null, builder: builder === 'prestige' ? 'Prestige Group' : builder, city: r0.city === 'Bangalore' ? 'Bengaluru' : r0.city,
    locality: r0.locality || null, homes: null, bhk: [...new Set(layouts.map((l) => l.bhk).filter(Boolean))].sort(), towers: [], floors: null,
    source: { corpus: builder, project, read: new Date().toISOString().slice(0, 10), note: "Imported from the plan corpus. The sheets are the builder's drawings: this Mac only, never shown to a visitor." }, layouts })
}
/** A society added by hand, with no layouts yet. */
export function addSociety({ name, township, city, locality, homes }) {
  const slug = slugOf(name); if (!slug) throw bad('A society needs a name')
  if (existsSync(fileOf(slug))) throw bad('That society is already added', 409)
  return save({ v: 1, slug, name: String(name).slice(0, 60), township: township ? String(township).slice(0, 60) : null, builder: null, city: String(city || 'Bengaluru').slice(0, 40),
    locality: locality ? String(locality).slice(0, 60) : null, homes: Number.isInteger(homes) ? homes : null, bhk: [], towers: [], floors: null,
    source: { corpus: 'uploads', read: new Date().toISOString().slice(0, 10), note: 'Added by hand; sheets uploaded on this Mac.' }, layouts: [] })
}
/** A layout added from an uploaded sheet (a data URL): kept in plan-corpus/uploads/images/ (not in git). */
export function addLayout(slug, { image, name, type }) {
  const s = get(slug), m = String(image || '').match(/^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/)
  if (!m) throw bad('A sheet is a JPEG or PNG image')
  const buf = Buffer.from(m[2], 'base64'), size = imageSize(buf)
  const id = freeId(slugOf(type || name) || `layout-${s.layouts.length + 1}`, (x) => s.layouts.some((l) => l.id === x))
  const file = `images/${slug}/${id}.${m[1] === 'png' ? 'png' : 'jpg'}`, abs = path.resolve(CORPUS, 'uploads', file)
  mkdirSync(path.dirname(abs), { recursive: true }); writeFileSync(abs, buf)
  s.layouts.push({ id, type: type ? String(type).slice(0, 12) : null, name: name ? String(name).slice(0, 40) : null, bhk: null, carpetSqft: null, saleSqft: null, flats: [],
    sheet: { corpus: 'uploads', file, size }, printed: [], trace: null, plan: null, status: 'untraced' })
  save(s)
  return s.layouts[s.layouts.length - 1]
}
/** Claude's first cut kept as it came, whatever is saved over it after: what a person's correction is compared with
 *  (server/compare.mjs, scripts/corrections.mjs), so the next first cut learns from it. */
export function keepFirstCut(slug, id, trace, meta = {}) {
  const s = get(slug), l = layoutOf(s, id)
  l.firstCut = { at: meta.at || new Date().toISOString(), model: meta.model || null, notes: meta.notes || null, trace: cleanTrace(trace, l.sheet.size) }
  save(s)
  return l
}
/** A layout a person has checked whose first cut is kept: Claude's cut and the person's plan, side by side. */
export function corrections() {
  return list().flatMap((s) => s.layouts.filter((l) => l.firstCut && l.trace && l.trace.status === 'final' && l.status === 'checked' && !/^claude/i.test(l.checkedBy || ''))
    .map((l) => ({ society: s, layout: l })))
}

/** What Claude read off a sheet, filled in where nobody has said otherwise; the society's towers from its flats. */
export function applyFacts(slug, id, facts, labels, notes) {
  const s = get(slug), l = layoutOf(s, id)
  for (const k of ['type', 'name', 'bhk', 'carpetSqft', 'saleSqft']) if (l[k] == null && facts?.[k] != null) l[k] = facts[k]
  if (!(l.flats || []).length && facts?.flats?.length) l.flats = facts.flats
  if (!(l.printed || []).length && labels?.length) l.printed = labels.filter((t) => t.size).map((t) => ({ name: t.text, w: `${t.size[0]} ft`, d: `${t.size[1]} ft` }))
  l.labels = labels || []; l.firstCutNotes = notes || null
  const towers = [...new Set(s.layouts.flatMap((x) => (x.flats || []).flatMap((f) => f.towers)))].sort((a, b) => a - b)
  if (!(s.towers || []).length && towers.length) s.towers = towers
  s.bhk = [...new Set(s.layouts.map((x) => x.bhk).filter(Boolean))].sort()
  save(s)
  return l
}
