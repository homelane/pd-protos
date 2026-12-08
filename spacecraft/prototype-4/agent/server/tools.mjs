// The agent's hands. Every tool works on the session's design and the live catalogue; every result is
// plain JSON the model reads back. Errors are returned, never thrown, so the agent can correct itself.
import { searchUnits, vocabulary, unitPrice } from './catalogue.mjs'
import { upsertRoom, placeRun, removeUnits, quote, checkRoom } from './design.mjs'

const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false })
const num = { type: 'number' }, str = { type: 'string' }

export const TOOLS = [
  { name: 'search_catalogue', description: 'Search live HomeLane units. Filter by room (Kitchen, Bedroom, Living, Bathroom), group, role, max price, free-text words. Returns codes, sizes (mm), width range and list price. Only live units are ever returned.',
    input_schema: obj({ q: str, room: str, group: str, role: str, max_price: num, max_width_mm: num, limit: num }) },
  { name: 'get_unit', description: 'Full detail of one unit by code: size, width range, finishes offered, list price at a width and finish.',
    input_schema: obj({ code: str, w_mm: num, finish: str }, ['code']) },
  { name: 'list_styles', description: 'HomeLane designed styles (kitchen, wardrobe, tv) with mood words and colours. Offer 2–3 to the customer as pictures to say yes or no to; never ask them to choose materials.',
    input_schema: obj({ kind: { type: 'string', enum: ['kitchen', 'wardrobe', 'tv'] }, mood: str }) },
  { name: 'set_room', description: 'Create or update a room as a rectangle (mm). basis says where the numbers came from: "stated" (customer said them), "read-from-plan" (you read an uploaded plan or photo), or "assumed". Walls are N, E, S, W clockwise from the top of the plan; openings are measured along their wall from its start corner.',
    input_schema: obj({ name: str, w_mm: num, d_mm: num, h_mm: num, basis: { type: 'string', enum: ['stated', 'read-from-plan', 'assumed'] }, note: str,
      openings: { type: 'array', items: obj({ wall: { type: 'string', enum: ['N', 'E', 'S', 'W'] }, type: { type: 'string', enum: ['door', 'window'] }, from_mm: num, w_mm: num }, ['wall', 'type', 'from_mm', 'w_mm']) } }, ['name', 'w_mm', 'd_mm', 'basis']) },
  { name: 'place_units', description: 'Place units in order along one wall, starting start_mm from the wall\'s first corner. All-or-nothing: if any unit does not fit, collides, blocks a door or is out of its size range, nothing is placed and the reasons come back. Wall units and lofts may sit above base units.',
    input_schema: obj({ room: str, wall: { type: 'string', enum: ['N', 'E', 'S', 'W'] }, start_mm: num, units: { type: 'array', items: obj({ code: str, w_mm: num, finish: str }, ['code']) } }, ['room', 'wall', 'units']) },
  { name: 'remove_units', description: 'Remove placed units by id, or every unit in a room.',
    input_schema: obj({ ids: { type: 'array', items: str }, room: str, all: { type: 'boolean' } }) },
  { name: 'note_brief', description: 'Record what the customer has told you about how they live (household, cooking habits, budget, move-in date, must-haves, dislikes). Only what they said or clearly showed; keep their words.',
    input_schema: obj({ facts: { type: 'object', additionalProperties: str } }, ['facts']) },
  { name: 'set_style', description: 'Record the style the customer said yes to for a room. Call this only after they have seen it and agreed.',
    input_schema: obj({ room: str, style_id: str }, ['room', 'style_id']) },
  { name: 'get_design', description: 'The current design: rooms, placed units and any layout problems.', input_schema: obj({}) },
  { name: 'get_quote', description: 'Price the current design at catalogue list price, per room, with caveats about unconfirmed measurements.', input_schema: obj({}) },
]

export function runTool(name, input, { design, cat }) {
  const i = input || {}
  switch (name) {
    case 'search_catalogue': {
      const r = searchUnits(cat, i)
      return { total: r.total, vocabulary: r.total ? undefined : vocabulary(cat), units: r.units.map((u) => ({ code: u.code, name: u.name, room: u.room, group: u.group, w_mm: u.w_mm, d_mm: u.d_mm, h_mm: u.h_mm, mount_mm: u.mount_mm, w_range: u.w_range, price: u.price })),
        note: r.total === 0 ? 'No live unit matches. Say so; offer the nearest relaxation. Do not invent a unit.' : undefined }
    }
    case 'get_unit': {
      const u = cat.byCode.get(i.code)
      if (!u) return { error: `unknown code ${i.code}` }
      const finishes = Object.keys(u.finish_cost || {})
      return { ...u, w_cost: undefined, finish_cost: undefined, finishes, price_at: unitPrice(u, i.w_mm ?? u.w_mm, i.finish ?? u.base_finish), at_w_mm: i.w_mm ?? u.w_mm, at_finish: i.finish ?? u.base_finish }
    }
    case 'list_styles': {
      const m = String(i.mood || '').toLowerCase()
      const s = cat.styles.filter((x) => (!i.kind || x.kind === i.kind) && (!m || x.moods.some((y) => y.includes(m)) || x.description.toLowerCase().includes(m)))
      return { total: s.length, styles: s.slice(0, 8) }
    }
    case 'set_room': return upsertRoom(design, i)
    case 'place_units': return placeRun(design, cat, i)
    case 'remove_units': return removeUnits(design, i)
    case 'note_brief': Object.assign(design.brief, i.facts || {}); return { ok: true, brief: design.brief }
    case 'set_style': {
      const s = cat.styles.find((x) => x.id === i.style_id)
      if (!s) return { error: `unknown style ${i.style_id}; use list_styles` }
      design.styles[i.room] = { id: s.id, name: s.name }
      return { ok: true, room: i.room, style: s.name }
    }
    case 'get_design': return {
      brief: design.brief, styles: design.styles,
      rooms: design.rooms.map((r) => ({ ...r, units: design.placements.filter((p) => p.room === r.name).map(({ id, code, wall, start_mm, w_mm, finish }) => ({ id, code, wall, start_mm, w_mm, finish })), issues: checkRoom(design, r).issues })),
    }
    case 'get_quote': return quote(design)
    default: return { error: `unknown tool ${name}` }
  }
}
