// A villa's staircase as SpaceCraft v3 has it (PD, 2 Nov 2026: "add a staircase as a prop so that we can do two-level
// floor plans seamlessly, along with cutouts on the above floor"): SKU Creator's stair prop (straight, L or U), laid out
// at v3's floor-to-floor height, standing in the floor's stair hall, the floor above cut out over it (prototype-3
// js/floors.js, docs/23_floors_and_stairs.md). The sheet draws the stair hall on both floors; this finds where in it the
// staircase stands: its back (the first flight) against a wall, clear of every door and opening and the floor in front
// of them, its foot reached from the floor, the opening it makes upstairs inside the stair hall above and stepped off
// into it. The engine then designs the floor round it, and v3 draws it: its steps, its glass, the slab cut and the rail.
//
// placeStairs(floors) -> one staircase for each floor that has one above it (or none, when no stair hall takes one):
//   { level, above, rel, id, shape, turn, rot, cx, cy (mm, on that floor's plan), w, d, steps, line, cut, open, hall: [room, room above] }
//   rel: the floor above's plan on this floor's (mm to add).
//   steps: the treads and landings, line: the walking line up, on the floor's plan; cut and open: the opening and its
//   open edges (a rail), on the plan of the floor above. All mm.
import './catalogue-pick.mjs'   // first: V2's catalogue or V1's, before anything reads one (PD, 15 Nov 2026)
import { loadCatalogue } from '../../../prototype-5/server/catalogue.mjs'

export const FLOOR_MM = (9 + 0.5) * 304.8     // v3's floor to floor: its 9 ft wall and the 0.5 ft slab (js/floors.js)
const CLEAR = 600                              // the floor kept clear each side of a door or an opening (a kitchen door off a
                                               // stair hall keeps 2 ft in front of it: Aspen B1)
const STEP = 900                               // free floor at the foot of the stair, and where you step off at the top
const SHAPES = { U: 2, L: 1, straight: 0 }     // a dog-leg first: it takes the least of a stair hall
const HALL = new Set(['passage', 'foyer', 'living', 'livingDining', 'dining'])

const rectOf = (r) => ({ x: r.x, y: r.y, w: r.w, h: r.d })
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
const meets = (a, b, e = 1) => a.x < b.x + b.w - e && b.x < a.x + a.w - e && a.y < b.y + b.h - e && b.y < a.y + a.h - e
const grow = (r, g) => ({ x: r.x - g, y: r.y - g, w: r.w + 2 * g, h: r.h + 2 * g })
const shift = (r, d) => ({ ...r, x: r.x + d[0], y: r.y + d[1] })
// what is left of a after h is taken out of it (js/floors.js cutSlabs's minus)
function minus(a, h) {
  if (!meets(a, h, 0)) return [a]
  const out = [], y0 = Math.max(a.y, h.y), y1 = Math.min(a.y + a.h, h.y + h.h)
  if (h.y > a.y) out.push({ x: a.x, y: a.y, w: a.w, h: h.y - a.y })
  if (h.y + h.h < a.y + a.h) out.push({ x: a.x, y: h.y + h.h, w: a.w, h: a.y + a.h - h.y - h.h })
  if (h.x > a.x) out.push({ x: a.x, y: y0, w: h.x - a.x, h: y1 - y0 })
  if (h.x + h.w < a.x + a.w) out.push({ x: h.x + h.w, y: y0, w: a.x + a.w - h.x - h.w, h: y1 - y0 })
  return out
}
// a rectangle wholly on the floor of these (nothing of it left over but slivers under 30 mm)
const within = (q, list) => list.reduce((left, u) => left.flatMap((p) => minus(p, u)), [q]).every((p) => p.w < 30 || p.h < 30)

// a room's doors and openings, and its windows, where they are on the plan: the wall, its span, which way is in
const sides = (r) => ({ T: [r.x, r.y, 1], B: [r.x, r.y + r.d, 1], L: [r.x, r.y, 0], R: [r.x + r.w, r.y, 0] })
function openingsOf(plan) {
  return plan.openings.map((o) => {
    const r = plan.rooms[o.room]; if (!r) return null
    const [x, y, horiz] = sides(r)[o.side], a = (horiz ? x : y) + o.at
    const line = horiz ? { x: a, y, w: o.w, h: 0 } : { x, y: a, w: 0, h: o.w }
    return { kind: o.kind, room: o.room, horiz, line, clear: horiz ? { x: a, y: y - CLEAR, w: o.w, h: 2 * CLEAR } : { x: x - CLEAR, y: a, w: 2 * CLEAR, h: o.w } }
  }).filter(Boolean)
}

/** The stair's layout at v3's floor height, for each shape the catalogue has: { id, shape, v } */
export function stairKinds(cat = loadCatalogue()) {
  return (cat.stairs || []).map((s) => ({ id: s.id, shape: s.shape, v: s.variants.reduce((a, b) => (Math.abs(b.floor_mm - FLOOR_MM) < Math.abs(a.floor_mm - FLOOR_MM) ? b : a)) }))
    .filter((k) => k.v && Array.isArray(k.v.steps)).sort((a, b) => (SHAPES[b.shape] ?? -1) - (SHAPES[a.shape] ?? -1))
}

// the stair's own frame (x across its wall, centred; z out from the wall) on the plan, as js/floors.js puts a placed
// staircase on the canvas: climbing left is the layout mirrored, then turned about its middle (clockwise, y down)
function frame(v, turn, rot, cx, cy) {
  const t = (rot * Math.PI) / 180, c = Math.round(Math.cos(t)), s = Math.round(Math.sin(t))
  const pt = (x, z) => { const u = turn === 'left' ? -x : x, w = z - v.d_mm / 2; return [cx + u * c - w * s, cy + u * s + w * c] }
  const rect = (q) => { const [a, b] = [pt(q.x0, q.z0), pt(q.x1, q.z1)]; return { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1]) } }
  return { pt, rect }
}
// the floor you step onto, beyond an edge of the stair, STEP deep: away from `inside` (a point the edge looks away from)
function beyond(a, b, inside) {
  const horiz = Math.abs(a[1] - b[1]) < 1, lo = Math.min(horiz ? a[0] : a[1], horiz ? b[0] : b[1]), len = Math.abs(horiz ? b[0] - a[0] : b[1] - a[1])
  const at = horiz ? a[1] : a[0], out = (horiz ? inside[1] : inside[0]) < at ? 1 : -1
  return horiz ? { x: lo, y: out > 0 ? at : at - STEP, w: len, h: STEP } : { x: out > 0 ? at : at - STEP, y: lo, w: STEP, h: len }
}

/** Where a staircase stands between two floors: the best place in the stair hall below for the hall above, or null. */
function placeBetween(lower, upper, kinds, rel) {
  const Rl = lower.plan.rooms, Ru = upper.plan.rooms.map((r) => shift(rectOf(r), rel)), ru = upper.plan.rooms
  const named = (f, i) => /stair/i.test((f.names || [])[i] || '')
  const hallish = (f, rooms, i) => HALL.has(rooms[i].type) || named(f, i)
  const open = (rooms, i, rects) => rooms[i].joins == null ? [rects[i]] : rooms.map((r, k) => (r.joins === rooms[i].joins ? grow(rects[k], 150) : null)).filter(Boolean)
  const lowRects = Rl.map(rectOf), opsL = openingsOf(lower.plan), opsU = openingsOf(upper.plan).map((o) => ({ ...o, line: shift(o.line, rel), clear: shift(o.clear, rel) }))
  // the stair halls: a room below with a room above lying over it, passages first, then the most of one over the other
  const pairs = []
  Rl.forEach((r, i) => { if (!hallish(lower, Rl, i)) return
    ru.forEach((q, k) => { if (!hallish(upper, ru, k)) return
      const share = overlap(lowRects[i], Ru[k]) / Math.min(r.w * r.d, q.w * q.d)
      if (share > 0.45) pairs.push({ i, k, share, both: (r.type === 'passage' || named(lower, i)) + (q.type === 'passage' || named(upper, k)) }) }) })
  pairs.sort((a, b) => b.both - a.both || b.share - a.share)
  for (const { i, k } of pairs) {
    const B = lowRects[i], floorB = open(Rl, i, lowRects), floorA = open(ru, k, Ru), hallA = Ru[k]
    let best = null
    for (const kind of kinds) for (const turn of ['right', 'left']) for (const rot of [0, 90, 180, 270]) {
      const v = kind.v, W = rot % 180 ? v.d_mm : v.w_mm, D = rot % 180 ? v.w_mm : v.d_mm
      if (W > B.w + 1 || D > B.h + 1) continue
      // its back against the wall it is turned to, slid along that wall
      const along = rot % 180 ? [B.y, B.y + B.h - D] : [B.x, B.x + B.w - W], n = Math.max(1, Math.ceil((along[1] - along[0]) / 50))
      for (let s = 0; s <= n; s++) {
        const a = along[0] + ((along[1] - along[0]) * s) / n
        const x = rot === 90 ? B.x + B.w - W : rot === 270 ? B.x : a, y = rot === 0 ? B.y : rot === 180 ? B.y + B.h - D : a
        const foot = { x, y, w: W, h: D }, cx = x + W / 2, cy = y + D / 2, F = frame(v, turn, rot, cx, cy)
        // clear of every door and opening below, and of the floor in front of them
        if (opsL.some((o) => o.kind !== 'window' && meets(foot, o.clear))) continue
        // its foot reached from the floor: in front of the first tread (the first flight climbs along x), on the floor of
        // the hall and the space it opens to
        const t0 = v.steps[0], first = F.rect(t0), up = F.pt(t0.x1 + (t0.x1 - t0.x0), (t0.z0 + t0.z1) / 2)
        const lead = beyond(F.pt(t0.x0, t0.z0), F.pt(t0.x0, t0.z1), up)
        if (meets(lead, foot, 2) || !within(lead, floorB)) continue
        // the opening above: inside the stair hall up there (and the space it opens to), clear of its doors; stepped off
        // onto its floor
        const cut = v.cutout.map(F.rect)
        if (!cut.every((q) => within(q, floorA))) continue
        if (opsU.some((o) => o.kind !== 'window' && cut.some((q) => meets(q, o.clear)))) continue
        const arrive = v.edges.filter((e) => e.kind === 'arrive').map((e) => beyond(F.pt(...e.a), F.pt(...e.b), [cx, cy]))
        if (!arrive.length || arrive.some((q) => !within(q, floorA) || cut.some((c) => meets(q, c, 2)))) continue
        // the better: more of it against walls, its back on a wall with no window, the opening in the stair hall alone;
        // between two as good, its back to the top or bottom wall the same way in a flat and its mirror (a flipped plan
        // gets the stair mirrored)
        const flush = [x - B.x, B.x + B.w - x - W, y - B.y, B.y + B.h - y - D].filter((g) => g < 5).length
        const windows = opsL.filter((o) => o.kind === 'window' && meets(grow(foot, 5), { ...o.line, w: o.line.w || 1, h: o.line.h || 1 }, 0)).length
        const score = flush * 2 - windows * 3 + (cut.every((q) => within(q, [hallA])) ? 3 : 0) + (SHAPES[kind.shape] || 0) * 1.5 + (rot === 0 ? 0.02 : rot === 180 ? 0.01 : 0)
          - Math.abs(first.x + first.w / 2 - (B.x + B.w / 2)) / 1e6
        if (!best || score > best.score) best = { score, kind, turn, rot, cx, cy, F, cut }
      }
    }
    if (best) {
      const { kind: { id, shape, v }, turn, rot, cx, cy, F } = best, back = [-rel[0], -rel[1]]
      const steps = v.steps.map((q) => ({ ...F.rect(q), ...(q.landing ? { landing: true } : {}) }))
      const line = v.steps.map((q) => F.pt((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2))
      return { level: lower.level, above: upper.level, rel, id, shape, turn, rot, cx: Math.round(cx), cy: Math.round(cy), w: v.w_mm, d: v.d_mm, steps, line,
        cut: best.cut.map((q) => shift(q, back)), open: v.edges.filter((e) => e.kind === 'open').map((e) => [...F.pt(...e.a), ...F.pt(...e.b)].map((n, j) => n + back[j % 2])), hall: [i, k] }
    }
  }
  return null
}

/** One staircase for each floor with a floor above it: where it stands, its steps, the opening above. floors: Soc.planOf's
 *  ({ level, plan, names, offset }). A pair of floors no stair hall takes one between is left out. */
export function placeStairs(floors, kinds = stairKinds()) {
  if (!floors || floors.length < 2 || !kinds.length) return []
  const by = [...floors].sort((a, b) => a.level - b.level), out = []
  for (let j = 1; j < by.length; j++) {
    const lower = by[j - 1], upper = by[j], rel = [upper.offset[0] - lower.offset[0], upper.offset[1] - lower.offset[1]]   // the floor above's plan on the floor below's
    const s = placeBetween(lower, upper, kinds, rel)
    if (s) out.push(s)
  }
  return out
}
