// A trace against another of the same sheet (Claude's first cut against the plan a person corrected), room by room and
// door by door, in feet: what the person changed, so the next first cut learns from it (scripts/corrections.mjs writes
// them to the plan corpus; scripts/trace-score.mjs measures a new first cut against them).
import { roomIoU } from '../../../prototype-5/web/tracedplan.mjs'
import { printedName } from './societies.mjs'

const name = (r) => r.label || r.type
const bbox = (r) => [Math.min(...r.parts.map((q) => q[0])), Math.min(...r.parts.map((q) => q[1])), Math.max(...r.parts.map((q) => q[2])), Math.max(...r.parts.map((q) => q[3]))]

/** from: the first trace; to: the corrected one (both in the lab's format, on the same sheet). */
export function compareTraces(from, to) {
  const k = to.pxPerFt || from.pxPerFt, ft = (px) => Math.round((px / k) * 10) / 10
  const area = (r) => r.parts.reduce((t, q) => t + (q[2] - q[0]) * (q[3] - q[1]), 0) / (k * k)
  // rooms: the best overlaps first
  const pairs = []
  from.rooms.forEach((a, i) => to.rooms.forEach((b, j) => { const v = roomIoU(a, b); if (v > 0.2) pairs.push([v, i, j]) }))
  pairs.sort((a, b) => b[0] - a[0])
  const mi = new Map(), pj = new Map()
  for (const [, i, j] of pairs) if (!mi.has(i) && !pj.has(j)) { mi.set(i, j); pj.set(j, i) }
  const rooms = []
  for (const [i, j] of mi) {
    const a = from.rooms[i], b = to.rooms[j], A = bbox(a), B = bbox(b), changes = []
    if (a.type !== b.type) changes.push({ what: 'type', from: a.type, to: b.type })
    if ((printedName(a.label) || '') !== (printedName(b.label) || '')) changes.push({ what: 'name', from: a.label, to: b.label })   // as a visitor reads it: BEDROOM - 3 is BEDROOM-3
    if ((a.group ?? null) !== (b.group ?? null)) changes.push({ what: 'open space', from: a.group ?? null, to: b.group ?? null })
    if (a.parts.length !== b.parts.length) changes.push({ what: 'parts', from: a.parts.length, to: b.parts.length })
    // a wall half a foot or more from where it was: less is within what a person snapping in the lab leaves as it is
    const walls = ['left', 'top', 'right', 'bottom'].map((e, n) => ({ wall: e, ft: ft(B[n] - A[n]) })).filter((w) => Math.abs(w.ft) >= 0.5)
    if (walls.length) changes.push({ what: 'walls', moved: walls })
    if (changes.length) rooms.push({ room: name(b), overlap: Math.round(roomIoU(a, b) * 100) / 100, changes })
  }
  const roomsRemoved = from.rooms.filter((_, i) => !mi.has(i)).map((r) => ({ room: name(r), type: r.type, sqft: Math.round(area(r)) }))
  const roomsAdded = to.rooms.filter((_, j) => !pj.has(j)).map((r) => ({ room: name(r), type: r.type, sqft: Math.round(area(r)) }))
  // an opening by the rooms either side of it
  const sides = (t, o) => t.rooms.filter((r) => r.parts.some((q) => { const [lo, hi, e0, e1] = o.horiz ? [q[0], q[2], q[1], q[3]] : [q[1], q[3], q[0], q[2]], tol = 0.6 * k
    return Math.min(o.b, hi) - Math.max(o.a, lo) > 0.3 * (o.b - o.a) && (Math.abs(o.pos - e0) < tol || Math.abs(o.pos - e1) < tol) })).map(name)
  const where = (t, o) => { const r = [...new Set(sides(t, o))]; return r.length > 1 ? `between ${r.join(' and ')}` : r.length ? `${r[0]}'s outer wall` : 'no room wall' }
  // openings: on the same line of wall, nearest first
  const cand = [], om = new Map(), op = new Map()
  from.openings.forEach((a, i) => to.openings.forEach((b, j) => {
    if (a.horiz !== b.horiz || Math.abs(a.pos - b.pos) > 1.5 * k || Math.min(a.b, b.b) - Math.max(a.a, b.a) <= -0.5 * k) return
    cand.push([Math.abs(a.pos - b.pos) + Math.abs((a.a + a.b) / 2 - (b.a + b.b) / 2) + (a.kind === b.kind ? 0 : 2 * k), i, j])
  }))
  cand.sort((x, y) => x[0] - y[0])
  for (const [, i, j] of cand) if (!om.has(i) && !op.has(j)) { om.set(i, j); op.set(j, i) }
  const openings = []
  for (const [i, j] of om) {
    const a = from.openings[i], b = to.openings[j], changes = []
    if (a.kind !== b.kind) changes.push({ what: 'kind', from: a.kind, to: b.kind })
    const dw = ft((b.b - b.a) - (a.b - a.a)), dc = ft((b.a + b.b) / 2 - (a.a + a.b) / 2), dp = ft(b.pos - a.pos)
    if (Math.abs(dw) >= 0.3) changes.push({ what: 'width', from: ft(a.b - a.a), to: ft(b.b - b.a) })
    if (Math.abs(dc) >= 0.5) changes.push({ what: 'along the wall', ft: dc })
    if (Math.abs(dp) >= 0.3) changes.push({ what: 'to another wall line', ft: dp })
    if (a.kind === 'door' && b.kind === 'door' && a.hinge !== b.hinge) changes.push({ what: 'hinge', from: a.hinge, to: b.hinge })
    if (a.kind === 'door' && b.kind === 'door' && a.into !== b.into) changes.push({ what: 'swing', from: a.into, to: b.into })
    if (a.main !== b.main) changes.push({ what: 'main door', from: a.main, to: b.main })
    if (changes.length) openings.push({ kind: b.kind, where: where(to, b), changes })
  }
  const describe = (t) => (o) => ({ kind: o.kind, main: o.main || undefined, where: where(t, o), ft: ft(o.b - o.a) })
  const openingsRemoved = from.openings.filter((_, i) => !om.has(i)).map(describe(from))
  const openingsAdded = to.openings.filter((_, j) => !op.has(j)).map(describe(to))
  const doors = from.openings.filter((o) => o.kind === 'door').length
  return {
    rooms: { first: from.rooms.length, corrected: to.rooms.length, unchanged: from.rooms.length - rooms.length - roomsRemoved.length, changed: rooms, removed: roomsRemoved, added: roomsAdded },
    openings: { first: from.openings.length, corrected: to.openings.length, unchanged: from.openings.length - openings.length - openingsRemoved.length, changed: openings, removed: openingsRemoved, added: openingsAdded },
    scale: { first: from.pxPerFt, corrected: to.pxPerFt },
    // the counts a score is made of
    counts: {
      roomsChanged: rooms.length + roomsRemoved.length + roomsAdded.length,
      hinges: openings.filter((o) => o.changes.some((c) => c.what === 'hinge')).length,
      doorsMoved: openings.filter((o) => o.changes.some((c) => c.what === 'along the wall' || c.what === 'to another wall line')).length,
      kinds: openings.filter((o) => o.changes.some((c) => c.what === 'kind')).length,
      openingsRemoved: openingsRemoved.length, openingsAdded: openingsAdded.length,
      openingsChanged: openings.length + openingsRemoved.length + openingsAdded.length, doors,
    },
  }
}
