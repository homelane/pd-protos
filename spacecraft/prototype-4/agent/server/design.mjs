// The design state and the rules that keep it honest: geometry, fit, size range, price, a top-down plan.
// Plan coordinates are millimetres, origin at the room's top-left (north-west) corner, x east, y south.
// Walls run clockwise: N west→east, E north→south, S east→west, W south→north. A unit's `start_mm` is the
// distance along its wall from that wall's starting corner.
import { unitPrice } from './catalogue.mjs'

export const WALLS = ['N', 'E', 'S', 'W']
const BASIS = ['stated', 'read-from-plan', 'assumed'] // where a measurement came from; shown on the quote

export const newDesign = (id) => ({ id, created: new Date().toISOString(), brief: {}, rooms: [], placements: [], styles: {}, seq: 0 })

const wallLen = (room, wall) => (wall === 'N' || wall === 'S' ? room.w_mm : room.d_mm)

export function footprint(room, p) {
  const { wall, start_mm: s, w_mm: w, d_mm: d } = p
  if (wall === 'N') return { x0: s, x1: s + w, y0: 0, y1: d }
  if (wall === 'S') return { x0: room.w_mm - s - w, x1: room.w_mm - s, y0: room.d_mm - d, y1: room.d_mm }
  if (wall === 'E') return { x0: room.w_mm - d, x1: room.w_mm, y0: s, y1: s + w }
  return { x0: 0, x1: d, y0: room.d_mm - s - w, y1: room.d_mm - s }
}

const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0) > 1 // >1 mm: touching is fine

export function upsertRoom(design, { name, w_mm, d_mm, h_mm = 2700, openings = [], basis = 'stated', note }) {
  const errs = []
  if (!name) errs.push('name is required')
  if (!(w_mm >= 1500 && w_mm <= 15000)) errs.push('w_mm must be 1500–15000')
  if (!(d_mm >= 1500 && d_mm <= 15000)) errs.push('d_mm must be 1500–15000')
  if (!BASIS.includes(basis)) errs.push(`basis must be one of ${BASIS.join(', ')}`)
  const ops = []
  for (const o of openings) {
    if (!WALLS.includes(o.wall) || !['door', 'window'].includes(o.type) || !(o.from_mm >= 0) || !(o.w_mm > 0)) { errs.push(`bad opening ${JSON.stringify(o)} (needs wall N/E/S/W, type door|window, from_mm, w_mm)`); continue }
    if (o.from_mm + o.w_mm > (o.wall === 'N' || o.wall === 'S' ? w_mm : d_mm)) errs.push(`${o.type} on ${o.wall} runs past the wall`)
    ops.push({ wall: o.wall, type: o.type, from_mm: o.from_mm, w_mm: o.w_mm })
  }
  if (errs.length) return { ok: false, errors: errs }
  const existing = design.rooms.find((r) => r.name.toLowerCase() === name.toLowerCase())
  const room = { name, w_mm, d_mm, h_mm, openings: ops, basis, note: note || '' }
  if (existing) {
    Object.assign(existing, room)
    // a resized room may no longer hold what was placed in it: say so rather than silently keep a bad layout
    return { ok: true, room: existing, issues: checkRoom(design, existing).issues }
  }
  design.rooms.push(room)
  return { ok: true, room }
}

/** Validate one placement against the room and what is already placed. Returns { errors, warnings }. */
function validate(design, room, p, others) {
  const errors = [], warnings = []
  const len = wallLen(room, p.wall)
  if (p.start_mm < 0 || p.start_mm + p.w_mm > len) errors.push(`${p.code} (${p.w_mm}) does not fit on wall ${p.wall}: it spans ${p.start_mm}–${p.start_mm + p.w_mm} of ${len} mm`)
  if (p.mount_mm + p.h_mm > room.h_mm) errors.push(`${p.code} reaches ${p.mount_mm + p.h_mm} mm, above the ${room.h_mm} mm ceiling`)
  const f = footprint(room, p)
  for (const q of others) {
    const g = footprint(room, q)
    if (overlap(f.x0, f.x1, g.x0, g.x1) && overlap(f.y0, f.y1, g.y0, g.y1) && overlap(p.mount_mm, p.mount_mm + p.h_mm, q.mount_mm, q.mount_mm + q.h_mm)) errors.push(`${p.code} collides with ${q.code} (${q.id}) on wall ${q.wall}`)
  }
  for (const o of room.openings) {
    if (o.wall !== p.wall || !overlap(p.start_mm, p.start_mm + p.w_mm, o.from_mm, o.from_mm + o.w_mm)) continue
    if (o.type === 'door') errors.push(`${p.code} blocks the door on wall ${p.wall} (${o.from_mm}–${o.from_mm + o.w_mm})`)
    else if (p.mount_mm < 2100 && p.mount_mm + p.h_mm > 900) warnings.push(`${p.code} sits across the window on wall ${p.wall}; only low units (under ~850 mm) belong there`)
  }
  return { errors, warnings }
}

export function checkRoom(design, room) {
  const issues = [], placed = []
  for (const p of design.placements.filter((x) => x.room === room.name)) {
    const v = validate(design, room, p, placed)
    issues.push(...v.errors, ...v.warnings)
    placed.push(p)
  }
  return { issues }
}

/** Place units one after another along a wall. All or nothing. */
export function placeRun(design, cat, { room: roomName, wall, start_mm = 0, units }) {
  const room = design.rooms.find((r) => r.name.toLowerCase() === String(roomName).toLowerCase())
  if (!room) return { ok: false, errors: [`no room called "${roomName}"; define it with set_room first`] }
  if (!WALLS.includes(wall)) return { ok: false, errors: ['wall must be N, E, S or W'] }
  const errors = [], warnings = [], added = []
  let cursor = start_mm
  const scratch = design.placements.filter((p) => p.room === room.name)
  for (const req of units || []) {
    const u = cat.byCode.get(req.code)
    if (!u) { errors.push(`unknown unit code ${req.code}; use search_catalogue`); continue }
    const w = req.w_mm ?? u.w_mm
    if (w < u.w_range[0] || w > u.w_range[1]) { errors.push(`${u.code} comes in ${u.w_range[0]}–${u.w_range[1]} mm wide, not ${w}`); continue }
    if (req.finish && !u.finish_cost?.[req.finish]) { errors.push(`${u.code} is not offered in "${req.finish}" (offered: ${Object.keys(u.finish_cost || {}).join(', ') || 'one finish'})`); continue }
    const p = {
      id: `p${++design.seq}`, room: room.name, code: u.code, name: u.name, wall, start_mm: cursor, w_mm: w,
      d_mm: u.d_mm, h_mm: u.h_mm, mount_mm: u.mount_mm, finish: req.finish || u.base_finish,
      price: unitPrice(u, w, req.finish || u.base_finish),
    }
    const v = validate(design, room, p, scratch)
    errors.push(...v.errors); warnings.push(...v.warnings)
    added.push(p); scratch.push(p); cursor += w
  }
  if (errors.length) { design.seq -= added.length; return { ok: false, errors } } // nothing placed
  design.placements.push(...added)
  const len = wallLen(room, wall)
  return { ok: true, placed: added.map(({ id, code, w_mm, start_mm: s, price }) => ({ id, code, w_mm, start_mm: s, price })), wall_remaining_mm: len - cursor, warnings }
}

export function removeUnits(design, { ids, room, all }) {
  const before = design.placements.length
  design.placements = design.placements.filter((p) => !(ids?.includes(p.id) || (all && room && p.room.toLowerCase() === room.toLowerCase())))
  return { ok: true, removed: before - design.placements.length }
}

export function quote(design) {
  const rooms = design.rooms.map((r) => {
    const items = design.placements.filter((p) => p.room === r.name)
    return {
      room: r.name, dims_basis: r.basis, units: items.length,
      lines: items.map((p) => ({ id: p.id, code: p.code, name: p.name, w_mm: p.w_mm, finish: p.finish, price: p.price })),
      list_total: items.reduce((s, p) => s + p.price, 0),
    }
  })
  const assumed = design.rooms.filter((r) => r.basis !== 'stated').map((r) => `${r.name} (${r.basis})`)
  return {
    currency: 'INR', basis: 'catalogue list price per unit at its width and finish; no discount, countertop, appliances or installation lines yet',
    rooms, list_total: rooms.reduce((s, r) => s + r.list_total, 0),
    caveats: assumed.length ? [`measurements not stated by the customer: ${assumed.join(', ')}; confirm before relying on the total`] : [],
  }
}

// ---- top-down plan as SVG (what the customer sees; the agent never has to draw)
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

export function planSvg(design, room, width = 640) {
  const k = width / room.w_mm, pad = 28, W = width + pad * 2, H = room.d_mm * k + pad * 2
  const X = (v) => (pad + v * k).toFixed(1), Y = (v) => (pad + v * k).toFixed(1)
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" role="img" aria-label="Plan of ${esc(room.name)}">`,
    `<rect x="${pad}" y="${pad}" width="${(room.w_mm * k).toFixed(1)}" height="${(room.d_mm * k).toFixed(1)}" fill="#faf7f2" stroke="#2b2b2b" stroke-width="3"/>`]
  for (const o of room.openings) {
    const [x0, y0, x1, y1] = o.wall === 'N' ? [o.from_mm, 0, o.from_mm + o.w_mm, 0] : o.wall === 'S' ? [room.w_mm - o.from_mm - o.w_mm, room.d_mm, room.w_mm - o.from_mm, room.d_mm]
      : o.wall === 'E' ? [room.w_mm, o.from_mm, room.w_mm, o.from_mm + o.w_mm] : [0, room.d_mm - o.from_mm - o.w_mm, 0, room.d_mm - o.from_mm]
    out.push(`<line x1="${X(x0)}" y1="${Y(y0)}" x2="${X(x1)}" y2="${Y(y1)}" stroke="${o.type === 'door' ? '#c8553d' : '#4a90c2'}" stroke-width="7"/>`)
  }
  const order = [...design.placements.filter((p) => p.room === room.name)].sort((a, b) => a.mount_mm - b.mount_mm) // floor units under wall units
  for (const p of order) {
    const f = footprint(room, p), wall = p.mount_mm > 0 && p.mount_mm < 1800, tall = !wall && p.h_mm > 1500
    const fill = wall ? 'none' : tall ? '#8a7560' : '#d9c3a5'
    out.push(`<rect x="${X(f.x0)}" y="${Y(f.y0)}" width="${((f.x1 - f.x0) * k).toFixed(1)}" height="${((f.y1 - f.y0) * k).toFixed(1)}" fill="${fill}" stroke="#5a4632" stroke-width="1.2"${wall ? ' stroke-dasharray="5 3"' : ''}><title>${esc(p.code)} · ${p.w_mm} mm · ₹${p.price.toLocaleString('en-IN')}</title></rect>`)
  }
  out.push(`<text x="${pad}" y="${pad - 9}" font-family="system-ui" font-size="13" fill="#555">${esc(room.name)} · ${room.w_mm} × ${room.d_mm} mm</text></svg>`)
  return out.join('')
}
