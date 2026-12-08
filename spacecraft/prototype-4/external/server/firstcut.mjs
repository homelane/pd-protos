// Claude's first cut of a layout: the builder's sheet read by Claude into rooms, doors and windows over the sheet, in its
// pixels, the way v5's plan lab holds a plan (prototype-5/web/lab.js), so a person opens it there and corrects it. Claude
// reads; this file then measures: the scale from the sizes printed in the rooms, and the walls lined up, so rooms that
// share a wall meet on one line. A first cut is always a draft: only a person makes a plan public.
//
// The sheet is the builder's (plan-corpus/README.md): it goes to Claude's API and nowhere else, and never to a visitor.
import Anthropic from '@anthropic-ai/sdk'
import { readFileSync, existsSync, rmSync, mkdtempSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { claudeKey } from '../../../prototype-5/server/key.mjs'
import { CORPUS, floorsOf } from './societies.mjs'

export const MODEL = process.env.SC4X_TRACE_MODEL || 'claude-opus-5-5'
const TYPES = ['bedroom', 'living', 'livingDining', 'dining', 'kitchen', 'bathroom', 'foyer', 'utility', 'balcony', 'passage', 'dressing', 'study', 'puja', 'store']
const MEDIA = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }
const WALL = 0.375   // ft: half of a 4.5 in wall on each side, between a room's printed (inside) size and its wall centre lines

const num = { type: 'number' }
const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['oneUnit', 'facts', 'pxPerFt', 'rooms', 'openings', 'labels', 'notes'],
  properties: {
    oneUnit: { type: 'boolean', description: 'true when the sheet shows one unit on one floor' },
    facts: { type: 'object', additionalProperties: false, required: ['type', 'name', 'bhk', 'carpetSqft', 'saleSqft', 'flats'], description: 'what the sheet prints about this unit type',
      properties: {
        type: { type: ['string', 'null'], description: 'the unit type code, like D2' }, name: { type: ['string', 'null'], description: 'its name, like 3 Bed Classic' },
        bhk: { type: ['number', 'null'] }, carpetSqft: { type: ['number', 'null'], description: 'the carpet area in sq ft, never the sale area' }, saleSqft: { type: ['number', 'null'] },
        flats: { type: 'array', description: 'which flats are this type, as printed', items: { type: 'object', additionalProperties: false, required: ['towers', 'flat', 'floors'], properties: {
          towers: { type: 'array', items: { type: 'integer' } }, flat: { type: 'integer', description: 'the flat number on a floor, like 2 for unit 02' },
          floors: { type: 'array', items: { type: 'array', items: { type: 'integer' } }, description: 'floor ranges [from, to], the ground floor is 0' } } } },
      } },
    pxPerFt: { ...num, description: 'pixels a foot, from the printed room sizes' },
    rooms: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['label', 'type', 'group', 'printed', 'parts'], properties: {
      label: { type: ['string', 'null'], description: 'the name printed in the room, as printed' },
      type: { type: 'string', enum: [...TYPES, 'shaft'] },
      group: { type: ['integer', 'null'], description: 'rooms that are one open space with no wall between them (living, dining, foyer, passage) share a number; else null' },
      printed: { type: ['array', 'null'], items: num, description: '[across, down] in decimal feet as printed in the room, or null' },
      parts: { type: 'array', items: { type: 'array', items: num }, description: 'rectangles [x0, y0, x1, y1] in pixels, on wall centre lines' },
    } } },
    openings: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['kind', 'horiz', 'pos', 'a', 'b', 'main', 'hinge', 'into'], properties: {
      kind: { type: 'string', enum: ['door', 'sliding', 'opening', 'window'] },
      horiz: { type: 'boolean', description: 'true on a wall that runs across the sheet' },
      pos: { ...num, description: 'the wall line: its y for a wall across, its x for a wall down' },
      a: num, b: { ...num, description: 'where the opening starts and ends along the wall, a < b' },
      main: { type: 'boolean', description: 'the main door of the home' },
      hinge: { type: 'string', enum: ['a', 'b'], description: "a door's hinge at end a or end b" },
      into: { type: 'integer', enum: [-1, 1], description: 'a door swings towards higher y (wall across) or higher x (wall down): 1; else -1' },
    } } },
    labels: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['text', 'type', 'x', 'y', 'size'], properties: {
      text: { type: 'string' }, type: { type: ['string', 'null'] }, x: num, y: num, size: { type: ['array', 'null'], items: num },
    } } },
    notes: { type: 'string', description: 'anything unsure, in a sentence or two' },
  },
}

// what people's corrections taught about doors (plan-corpus/prestige/READING-GUIDE.md, Doors; corrections/). Off: written
// in, they made the first cut worse (npm run trace:score, 1 Nov 2026: 22, 29 and 24 changes left with them, 18 and 19
// without). SC4X_TRACE_LESSONS=1 puts them in, to measure them again as corrections come in.
export const LESSONS_ON = process.env.SC4X_TRACE_LESSONS === '1'
const LESSONS = LESSONS_ON ? `- Doors, read exactly (from a person's corrections of earlier traces): find each door by its swing arc first, then the rooms either side; a bedroom's door may face the dining or living area rather than the foyer. The door sits exactly on the gap in the wall: a and b are the gap's two ends, so its width is the arc's radius. An unbroken wall (behind a wardrobe, a counter) has no door. The hinge is the corner the arc is drawn around, the end of the gap where the door's straight leaf starts; the arc's far end touches the wall at the other end of the gap. A gap with no arc and no leaf is an "opening" (a kitchen open to a passage usually is). A bedroom reached through a short lobby past its wardrobe or toilet: its door is where the lobby meets the passage, and the lobby is open to the bedroom (an "opening" the lobby's full width).
` : ''
const WINDOW_LESSON = LESSONS_ON ? ', but only where the wall shows those lines; a solid outer wall has no window.' : '.'
const SYSTEM = `You trace builders' floor plans for SpaceCraft, HomeLane's home design tool. You read one brochure sheet and return the home as rectangles over the sheet, in the sheet's own pixels, so a person can check your trace on top of the drawing and correct it.

How to read it:
${JSON.parse(readFileSync(path.join(CORPUS, 'prestige', 'reading-rules.json'), 'utf8')).prompt}

How to trace it:
- Coordinates are pixels of the image as given (x to the right, y down, from its top-left corner).
- Trace the unit drawing only. Leave out the key plan, the cluster plan, the title and area boxes and the furniture.
- Each room is one or more axis-aligned rectangles whose edges run along the middle of the walls around it. Two rooms that share a wall use the same coordinate for it, so the rooms meet with no gap and no overlap. A room shaped like an L or a T is two or three rectangles in one room.
- Every floor space inside the home's outer walls is in a room: the foyer, passages and the space between rooms too. A shaft or duct (a box with an X) is type "shaft".
- Room types: bedroom, living, dining, kitchen, bathroom (every toilet, the maid's toilet too), utility, balcony, foyer, passage, study (a workspace or a study), store (a home office or staff room, a store), dressing, puja.
- Spaces open to each other with no wall between them (a living and dining area, the foyer, a passage running off them) are separate rooms with the same group number: that is how a person walks from the main door to every room. Rooms behind a door or a wall have their own group (null).
- printed is the room's size as printed under its name in decimal feet, [across the sheet, down the sheet]: 11'6" is 11.5. A balcony printed "5'0\\" WIDE" is [null] unless both sides are printed: give null then.
- Windows: thin parallel lines (two or three) across an outer wall, often with a light frame or ledge drawn outside it (a bay or a projecting window frame). Every bedroom, the living room and the kitchen almost always has one, a toilet often a small one: find each window on the sheet and list it${WINDOW_LESSON} A balcony's glass door is sliding, not a window.
${LESSONS}- Doors and windows sit on a wall line. horiz true: the wall runs across the sheet, pos is its y, a and b the x where the opening starts and ends. horiz false: pos is the wall's x, a and b its y. A hinged door has its hinge at end a (the smaller coordinate) or b, and swings towards the side into: 1 is towards a higher y or x. A balcony's glass door is "sliding". A gap in a wall with no door is "opening". The main door is the one the entry arrow points at: main true.
- A villa (a home on more than one floor) is drawn as panels side by side, one a floor (Ground Floor, First Floor, a Terrace). Trace the ground and upper floors, each room where its own panel draws it; not the terrace (open to the sky), not a "living room below" (a double-height void), not the car parking (outside the home). The staircase is a passage labelled STAIRCASE on every floor it is on.
- labels: every room name printed on the sheet, with its centre in pixels and its printed size [across, down] in decimal feet, or null.
- pxPerFt: work it out from the printed sizes of rooms you are sure of.`

// ---------------------------------------------------------------- the doors and windows, floor by floor
// A villa's sheet draws two or three floors side by side, so each is small: a first cut finds the rooms but few of the
// doors (Aspen Greens, 2 Nov 2026: two to six a floor). So each floor's panel is cropped from the sheet and enlarged
// (macOS's sips), and Claude reads only its doors, windows and openings, given the rooms already traced on it.
const OPENINGS_SCHEMA = { type: 'object', additionalProperties: false, required: ['openings', 'notes'], properties: {
  openings: SCHEMA.properties.openings, notes: { type: 'string', description: 'anything unsure, in a sentence' } } }
const OPENINGS_SYSTEM = `You read the doors, windows and openings on one floor of an Indian builder's floor plan: a panel cut from the builder's sheet and enlarged. The rooms on it are already traced; you are given their rectangles (on wall centre lines) in this image's pixels. Report every opening in the same pixels.
- A door: find it by its swing arc, then the gap in the wall it closes. It sits on the wall line between the rooms either side (or on the outer wall for the main door). a and b are the gap's two ends; the hinge is the end the arc is drawn around; into is the side it swings towards (1: towards a higher y on a wall across the sheet, a higher x on a wall down it). The main door is the one from outside into the home (an entry, a foyer, a porch).
- A sliding door: glass panels in a track, to a deck, a sit-out, a balcony or a garden. An opening: a gap in a wall with no door and no arc (a kitchen open to a dining, a lobby open to a room). A window: two or three thin parallel lines across an outer wall; never on a solid wall.
- Every room needs a way in: a toilet's door, a bedroom's, the kitchen's, the utility's, a maid's room's. A staircase is open to the space it rises from.
- horiz true: the wall runs across the image, pos is its y, a and b the x where the opening starts and ends; horiz false: pos is the wall's x, a and b its y. Put pos on the room rectangle's edge that is that wall.`
/** Each floor's doors, windows and openings read again from its panel, enlarged: the trace with them in place of the
 *  first cut's. One Claude call a floor, at once. */
export async function openingsPass(layout, trace, { client } = {}) {
  const key = claudeKey()
  if (!client && !key) throw Object.assign(new Error('No Claude key on this Mac.'), { status: 503 })
  client ||= new Anthropic({ apiKey: key })
  const file = path.resolve(CORPUS, layout.sheet.corpus || 'prestige', layout.sheet.file), [W, H] = layout.sheet.size, k = trace.pxPerFt
  const floors = floorsOf(trace) || [{ level: 0, rooms: trace.rooms.map((_, i) => i), openings: trace.openings.map((_, j) => j) }]
  const dir = mkdtempSync(path.join(tmpdir(), 'sc4x-panel-')), usage = { input_tokens: 0, output_tokens: 0 }, notes = []
  const drop = new Set(), add = []
  try {
    await Promise.all(floors.map(async (f) => {
      const bs = f.rooms.map((i) => trace.rooms[i].parts).flat()
      const x0 = Math.max(0, Math.floor(Math.min(...bs.map((q) => q[0])) - 3 * k)), y0 = Math.max(0, Math.floor(Math.min(...bs.map((q) => q[1])) - 3 * k))
      const x1 = Math.min(W, Math.ceil(Math.max(...bs.map((q) => q[2])) + 3 * k)), y1 = Math.min(H, Math.ceil(Math.max(...bs.map((q) => q[3])) + 3 * k))
      const z = Math.min(3, 1500 / Math.max(x1 - x0, y1 - y0)), out = path.join(dir, `floor${f.level}.jpg`)
      // the panel, enlarged: sips crops (height width, from y x) and resamples
      execFileSync('sips', ['-c', String(y1 - y0), String(x1 - x0), '--cropOffset', String(y0), String(x0), file, '--out', path.join(dir, `c${f.level}.jpg`)], { stdio: 'ignore' })
      execFileSync('sips', ['--resampleWidth', String(Math.round((x1 - x0) * z)), path.join(dir, `c${f.level}.jpg`), '--out', out], { stdio: 'ignore' })
      const px = (v, o) => Math.round((v - o) * z)
      const rooms = f.rooms.map((i) => { const r = trace.rooms[i]; return `R${i} ${r.type}${r.label ? ` "${r.label}"` : ''}: ${r.parts.map((q) => `[${px(q[0], x0)}, ${px(q[1], y0)}, ${px(q[2], x0)}, ${px(q[3], y0)}]`).join(' ')}` }).join('\n')
      const res = await client.beta.messages.create({
        model: MODEL, max_tokens: 8000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
        output_config: { effort: 'high', format: { type: 'json_schema', schema: OPENINGS_SCHEMA } }, system: OPENINGS_SYSTEM,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: readFileSync(out).toString('base64') } },
          { type: 'text', text: `This panel is ${Math.round((x1 - x0) * z)} x ${Math.round((y1 - y0) * z)} pixels, ${Math.round(k * z * 10) / 10} pixels a foot. The rooms traced on it:\n${rooms}\nList every door, sliding door, opening and window on this floor.` },
        ] }],
      })
      usage.input_tokens += res.usage.input_tokens; usage.output_tokens += res.usage.output_tokens
      if (res.stop_reason !== 'end_turn') return
      const read = JSON.parse(res.content.filter((b) => b.type === 'text').map((b) => b.text).join(''))
      notes.push(`${f.level}: ${String(read.notes || '').slice(0, 200)}`)
      // back to the sheet's pixels
      const back = (v, o) => Math.round((v / z + o) * 10) / 10
      const found = (read.openings || []).filter((o) => [o.pos, o.a, o.b].every(Number.isFinite) && o.b > o.a)
        .map((o) => ({ kind: o.kind, horiz: !!o.horiz, pos: back(o.pos, o.horiz ? y0 : x0), a: back(o.a, o.horiz ? x0 : y0), b: back(o.b, o.horiz ? x0 : y0), main: !!o.main, hinge: o.hinge === 'b' ? 'b' : 'a', into: o.into === -1 ? -1 : 1, lintel: false }))
      if (!found.length) return
      f.openings.forEach((j) => drop.add(j)); add.push(...found)
    }))
  } finally { rmSync(dir, { recursive: true, force: true }) }
  const lined = lineUp(trace.rooms, [...trace.openings.filter((_, j) => !drop.has(j)), ...add], 0.6 * k)
  return { trace: { ...trace, openings: lined.openings }, usage, notes: notes.join(' '), floors: floors.length, openings: lined.openings.length }
}

// A washroom's fixtures (PD, 8 Nov 2026: "look at the original plans that we are tracing from and just place the
// markers for the shower area and the WC. For the WC, we should also see if it's an inset one or if it's a standalone
// one"): each washroom cut from the sheet with a margin round it and enlarged, and Claude reads its WC, its basin and
// counter, and its shower area, as the sheet draws them, so the design lays the vanity where the builder planned it.
// One Claude call a washroom. Boxes on the panel's pixels; null where the sheet draws none.
const BOX = { type: 'array', items: { type: 'number' }, description: '[x0, y0, x1, y1] on the panel\'s pixels' }
const BACKS = { type: 'string', enum: ['T', 'B', 'L', 'R'], description: 'the wall it backs onto, as the panel is drawn: T top, B bottom, L left, R right' }
const FIXTURES_SCHEMA = { type: 'object', additionalProperties: false, required: ['wc', 'basin', 'shower', 'wet', 'notes'], properties: {
  wet: { type: 'string', enum: ['T', 'B', 'L', 'R', 'unsure'], description: 'the wall the tap lines run on: where the WC\'s cistern, the basin\'s tap and the shower\'s mixer are, usually one wall' },
  wc: { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false, required: ['box', 'wall', 'mount'], properties: { box: BOX, wall: BACKS,
    mount: { type: 'string', enum: ['inset', 'standalone', 'unsure'], description: 'inset: its cistern in the wall (wall-hung or concealed, the seat alone against the wall or a ledge or duct box behind it); standalone: a floor WC with its cistern tank drawn behind the seat' } } }] },
  basin: { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false, required: ['box', 'wall'], properties: { box: { ...BOX, description: 'the basin with its counter or slab where one is drawn, [x0, y0, x1, y1] on the panel\'s pixels' }, wall: BACKS } }] },
  shower: { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false, required: ['box', 'drawn'], properties: { box: BOX,
    drawn: { type: 'string', enum: ['tray', 'screen', 'label', 'wet-area'], description: 'how the sheet shows it: a tray or drain, a glass screen, the word SHOWER, or a tiled wet corner set apart' } } }] },
  notes: { type: 'string', description: 'anything unsure, in a sentence' } } }
const FIXTURES_SYSTEM = `You read one washroom on an Indian builder's floor plan: a panel cut from the builder's sheet round that room and enlarged. Its rectangle (on the wall centre lines) is given; read only what is drawn inside it.
- The WC (water closet): an oval or rounded seat. A standalone WC has its cistern drawn as a rectangle at the wall end of the seat. An inset WC has no tank drawn behind the seat, or a ledge, duct or boxed-in wall behind it (a concealed cistern or a wall-hung WC). Say unsure when you can't tell. Its box is the seat and cistern together; its wall is the wall the cistern end touches.
- The basin (wash basin): a small rectangle or oval with a circle or bowl in it, on a counter or slab along a wall. Its box takes in the counter or slab where one is drawn.
- The shower area: a square or rectangle with a cross or a drain, a glass screen line closing a corner, a shower head, the word SHOWER, or a wet corner tiled apart. Many sheets draw no shower: then null.
- The tap lines: a washroom's water lines usually run on one wall, so its WC's cistern, its basin's tap and its shower's mixer are on or by the same wall. Say which wall that is (wet); it also tells you which wall the WC backs onto when its drawing leaves it unclear. Say unsure when the fixtures are on different walls.
- Coordinates are pixels of the panel as given (x to the right, y down, from its top-left corner). Leave out anything outside the washroom's rectangle, and anything you would be guessing at: a null is better than a made-up box.`
/** Each washroom's WC, basin and shower area read off its sheet: [{ room, kind, box, wall?, inset?, unsure? }] on the
 *  sheet's pixels, for the trace's fixtures (societies.mjs setFixtures). rooms: the trace's room indices to read (default
 *  every washroom). */
export async function fixturesPass(layout, trace, { client, rooms } = {}) {
  const key = claudeKey()
  if (!client && !key) throw Object.assign(new Error('No Claude key on this Mac.'), { status: 503 })
  client ||= new Anthropic({ apiKey: key })
  const file = path.resolve(CORPUS, layout.sheet.corpus || 'prestige', layout.sheet.file), [W, H] = layout.sheet.size, k = trace.pxPerFt
  if (!existsSync(file)) throw Object.assign(new Error('The sheet is not on this Mac (plan-corpus images are not in git: node plan-corpus/crawl-prestige.mjs)'), { status: 404 })
  const which = rooms || trace.rooms.map((r, i) => (r.type === 'bathroom' ? i : -1)).filter((i) => i >= 0)
  const dir = mkdtempSync(path.join(tmpdir(), 'sc4x-wash-')), usage = { input_tokens: 0, output_tokens: 0 }, notes = [], out = []
  try {
    await Promise.all(which.map(async (i) => {
      const r = trace.rooms[i], bs = r.parts
      const rx0 = Math.min(...bs.map((q) => q[0])), ry0 = Math.min(...bs.map((q) => q[1])), rx1 = Math.max(...bs.map((q) => q[2])), ry1 = Math.max(...bs.map((q) => q[3]))
      // the room and 1.5 ft round it (its door and walls), enlarged to about 900 pixels its longer way (at most 6 times)
      const x0 = Math.max(0, Math.floor(rx0 - 1.5 * k)), y0 = Math.max(0, Math.floor(ry0 - 1.5 * k)), x1 = Math.min(W, Math.ceil(rx1 + 1.5 * k)), y1 = Math.min(H, Math.ceil(ry1 + 1.5 * k))
      const z = Math.min(6, 900 / Math.max(x1 - x0, y1 - y0)), crop = path.join(dir, `c${i}.jpg`), big = path.join(dir, `w${i}.jpg`)
      execFileSync('sips', ['-c', String(y1 - y0), String(x1 - x0), '--cropOffset', String(y0), String(x0), file, '--out', crop], { stdio: 'ignore' })
      execFileSync('sips', ['--resampleWidth', String(Math.round((x1 - x0) * z)), crop, '--out', big], { stdio: 'ignore' })
      const px = (v, o) => Math.round((v - o) * z), back = (v, o) => Math.round((v / z + o) * 10) / 10
      const rect = r.parts.map((q) => `[${px(q[0], x0)}, ${px(q[1], y0)}, ${px(q[2], x0)}, ${px(q[3], y0)}]`).join(' ')
      const res = await client.beta.messages.create({
        model: MODEL, max_tokens: 6000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: FIXTURES_SCHEMA } }, system: FIXTURES_SYSTEM,
        messages: [{ role: 'user', content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: readFileSync(big).toString('base64') } },
          { type: 'text', text: `This panel is ${Math.round((x1 - x0) * z)} x ${Math.round((y1 - y0) * z)} pixels, ${Math.round(k * z * 10) / 10} pixels a foot. The washroom${r.label ? ` "${r.label}"` : ''} is ${rect}. Read its WC, basin and shower area.` },
        ] }],
      })
      usage.input_tokens += res.usage.input_tokens; usage.output_tokens += res.usage.output_tokens
      if (res.stop_reason !== 'end_turn') { notes.push(`R${i}: ${res.stop_reason}`); return }
      const read = JSON.parse(res.content.filter((b) => b.type === 'text').map((b) => b.text).join(''))
      if (read.notes) notes.push(`R${i}: ${String(read.notes).slice(0, 200)}`)
      const sheetBox = (b) => (Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) && b[2] > b[0] && b[3] > b[1] ? [back(b[0], x0), back(b[1], y0), back(b[2], x0), back(b[3], y0)] : null)
      // kept inside the room, give or take a wall's half
      const inRoom = (b) => b && b[0] >= rx0 - k && b[1] >= ry0 - k && b[2] <= rx1 + k && b[3] <= ry1 + k
      const wc = read.wc && sheetBox(read.wc.box), basin = read.basin && sheetBox(read.basin.box), shower = read.shower && sheetBox(read.shower.box)
      if (inRoom(wc)) out.push({ room: i, kind: 'wc', box: wc, wall: read.wc.wall, ...(read.wc.mount === 'inset' ? { inset: true } : {}), ...(read.wc.mount === 'unsure' ? { unsure: true } : {}) })
      if (inRoom(basin)) out.push({ room: i, kind: 'basin', box: basin, wall: read.basin.wall })
      if (inRoom(shower)) out.push({ room: i, kind: 'shower', box: shower })
      // the tap-line wall, as a strip a foot deep along it inside the room
      if (['T', 'B', 'L', 'R'].includes(read.wet)) { const t = k, w = read.wet
        out.push({ room: i, kind: 'wet', wall: w, box: w === 'T' ? [rx0, ry0, rx1, ry0 + t] : w === 'B' ? [rx0, ry1 - t, rx1, ry1] : w === 'L' ? [rx0, ry0, rx0 + t, ry1] : [rx1 - t, ry0, rx1, ry1] }) }
    }))
  } finally { rmSync(dir, { recursive: true, force: true }) }
  return { fixtures: out.sort((a, b) => a.room - b.room), usage, notes: notes.join(' '), washrooms: which.length }
}

/** Claude's first cut of one layout: the trace (lab format) and the sheet's printed labels, with what was measured. */
export async function firstCut(layout, { client } = {}) {
  const key = claudeKey()
  if (!client && !key) throw Object.assign(new Error('No Claude key on this Mac (SpaceCraft Alterego/spacecraft-claude-key.js or ANTHROPIC_API_KEY).'), { status: 503 })
  client ||= new Anthropic({ apiKey: key })
  const file = path.resolve(CORPUS, layout.sheet.corpus || 'prestige', layout.sheet.file)
  if (!existsSync(file)) throw Object.assign(new Error('The sheet is not on this Mac (plan-corpus images are not in git: node plan-corpus/crawl-prestige.mjs)'), { status: 404 })
  const [W, H] = layout.sheet.size
  const printed = (layout.printed || []).map((p) => `${p.name} ${p.w}${p.d ? ` x ${p.d}` : ''}`).join('; ')
  const known = [layout.type && `Type ${layout.type}`, layout.name, layout.bhk && `${layout.bhk} BHK`, layout.carpetSqft && `carpet area ${layout.carpetSqft} sq ft`].filter(Boolean).join(', ')
  const task = `This sheet is ${W} x ${H} pixels${known ? `: ${known}` : ''}.${printed ? ` The rooms printed on it: ${printed}.` : ''} Read its facts and trace it.`
  const res = await client.beta.messages.create({
    model: MODEL, max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
    output_config: { effort: 'high', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'base64', media_type: MEDIA[path.extname(file).toLowerCase()] || 'image/jpeg', data: readFileSync(file).toString('base64') } },
      { type: 'text', text: task },
    ] }],
  })
  if (res.stop_reason === 'refusal') throw Object.assign(new Error('Claude declined to read this sheet.'), { status: 502 })
  if (res.stop_reason === 'max_tokens') throw Object.assign(new Error('Claude ran out of room reading this sheet. Try again.'), { status: 502 })
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
  let read
  try { read = JSON.parse(text) } catch { throw Object.assign(new Error('Claude did not return a trace.'), { status: 502 }) }
  return { ...measure(read, layout), usage: res.usage, model: res.model }
}

// ---------------------------------------------------------------- measuring what Claude read
const median = (xs) => { const s = xs.filter((v) => Number.isFinite(v)).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null }
/** The scale from the rooms with a printed size and one rectangle: across with across, down with down. */
export function scaleOf(rooms) {
  const k = []
  for (const r of rooms) {
    if (!Array.isArray(r.printed) || r.printed.length !== 2 || r.parts.length !== 1) continue
    const [x0, y0, x1, y1] = r.parts[0], [pw, pd] = r.printed
    if (pw > 2) k.push((x1 - x0) / (pw + WALL)); if (pd > 2) k.push((y1 - y0) / (pd + WALL))
  }
  return k.length >= 3 ? median(k) : null
}
/** Walls lined up: edges within tol of each other become one line, at their mean, so neighbours meet. */
export function lineUp(rooms, openings, tol) {
  const snapAxis = (vals) => {
    const s = [...new Set(vals)].sort((a, b) => a - b), map = new Map()
    let group = []
    const flush = () => { if (!group.length) return; const m = Math.round((group.reduce((t, v) => t + v, 0) / group.length) * 10) / 10; group.forEach((v) => map.set(v, m)); group = [] }
    for (const v of s) { if (group.length && v - group[group.length - 1] > tol) flush(); group.push(v) }
    flush()
    return (v) => (map.has(v) ? map.get(v) : v)
  }
  const sx = snapAxis(rooms.flatMap((r) => r.parts.flatMap((q) => [q[0], q[2]]))), sy = snapAxis(rooms.flatMap((r) => r.parts.flatMap((q) => [q[1], q[3]])))
  const out = rooms.map((r) => ({ ...r, parts: r.parts.map((q) => [sx(q[0]), sy(q[1]), sx(q[2]), sy(q[3])]).filter((q) => q[2] - q[0] > 1 && q[3] - q[1] > 1) })).filter((r) => r.parts.length)
  // an opening onto the wall line nearest it
  const linesY = [...new Set(out.flatMap((r) => r.parts.flatMap((q) => [q[1], q[3]])))], linesX = [...new Set(out.flatMap((r) => r.parts.flatMap((q) => [q[0], q[2]])))]
  const nearest = (v, lines) => lines.reduce((best, l) => (Math.abs(l - v) < Math.abs(best - v) ? l : best), lines[0] ?? v)
  const ops = openings.map((o) => ({ ...o, pos: nearest(o.pos, o.horiz ? linesY : linesX) }))
  return { rooms: out, openings: ops }
}
/** What Claude read, as a plan lab trace (a draft) with the sheet's labels. */
export function measure(read, layout) {
  const [W, H] = layout.sheet.size, inSheet = (q) => q.length === 4 && q.every(Number.isFinite) && q[2] > q[0] && q[3] > q[1] && q[0] > -W && q[2] < 2 * W && q[1] > -H && q[3] < 2 * H
  const rooms = (read.rooms || []).filter((r) => r.type !== 'shaft' && TYPES.includes(r.type)).map((r) => ({
    type: r.type, named: true, label: r.label ? String(r.label).slice(0, 60) : null, group: Number.isInteger(r.group) ? r.group : null,
    printed: Array.isArray(r.printed) && r.printed.length === 2 && r.printed.every((v) => Number.isFinite(v) && v > 0.5 && v < 100) ? r.printed : null,
    parts: (r.parts || []).map((q) => q.map((v) => Math.round(v * 10) / 10)).filter(inSheet),
  })).filter((r) => r.parts.length)
  const measured = scaleOf(rooms), said = Number.isFinite(read.pxPerFt) && read.pxPerFt > 2 ? read.pxPerFt : null
  const pxPerFt = Math.round((measured || said || 0) * 100) / 100
  if (!pxPerFt) throw Object.assign(new Error('No scale: the trace has no printed room sizes to measure by.'), { status: 422 })
  const openings = (read.openings || []).filter((o) => Number.isFinite(o.pos) && Number.isFinite(o.a) && Number.isFinite(o.b) && o.b > o.a)
    .map((o) => ({ kind: o.kind, horiz: !!o.horiz, pos: o.pos, a: o.a, b: o.b, main: !!o.main, hinge: o.hinge === 'b' ? 'b' : 'a', into: o.into === -1 ? -1 : 1, lintel: false }))
  const lined = lineUp(rooms, openings, 0.6 * pxPerFt)
  const labels = (read.labels || []).filter((t) => Number.isFinite(t.x) && Number.isFinite(t.y)).map((t) => ({
    text: String(t.text).slice(0, 40), kind: t.type || null, type: TYPES.includes(t.type) ? t.type : null, x: Math.round(t.x), y: Math.round(t.y),
    size: Array.isArray(t.size) && t.size.length === 2 && t.size.every((v) => Number.isFinite(v) && v > 0) ? t.size : null,
  }))
  const f = read.facts || {}, int = (v) => (Number.isFinite(v) && v > 0 ? Math.round(v) : null)
  const facts = { type: f.type ? String(f.type).slice(0, 12) : null, name: f.name ? String(f.name).slice(0, 40) : null, bhk: Number.isFinite(f.bhk) && f.bhk > 0 && f.bhk < 10 ? f.bhk : null,
    carpetSqft: int(f.carpetSqft), saleSqft: int(f.saleSqft),
    flats: (f.flats || []).filter((x) => Array.isArray(x.towers) && x.towers.length && Number.isInteger(x.flat) && Array.isArray(x.floors))
      .map((x) => ({ towers: x.towers.filter(Number.isInteger).slice(0, 40), flat: x.flat, floors: x.floors.filter((r) => Array.isArray(r) && r.length === 2 && r.every(Number.isInteger) && r[0] <= r[1]).slice(0, 10) }))
      .filter((x) => x.towers.length && x.floors.length) }
  return {
    trace: { from: 'claude', status: 'draft', pxPerFt, rooms: lined.rooms, openings: lined.openings },
    labels, facts, oneUnit: read.oneUnit !== false, notes: String(read.notes || '').slice(0, 600),
    scale: { measured: measured ? Math.round(measured * 100) / 100 : null, said, used: pxPerFt },
  }
}
