// Run: node --test test/        (no key, no network: the model is a script)
import test from 'node:test'
import assert from 'node:assert/strict'
import { loadCatalogue, searchUnits, unitPrice } from '../server/catalogue.mjs'
import { newDesign, upsertRoom, placeRun, quote, planSvg, checkRoom } from '../server/design.mjs'
import { runTurn } from '../server/agent.mjs'

const cat = loadCatalogue()
const kitchen = () => { const d = newDesign('t'); upsertRoom(d, { name: 'Kitchen', w_mm: 3000, d_mm: 2400, basis: 'stated', openings: [{ wall: 'S', type: 'door', from_mm: 200, w_mm: 900 }] }); return d }
const base = () => searchUnits(cat, { room: 'Kitchen', group: 'Base', max_width_mm: 800 }).units[0]

test('catalogue is v3\'s, live units only', () => {
  assert.ok(cat.units.length > 100)
  assert.ok(cat.styles.length > 0)
  assert.ok(cat.units.every((u) => u.price > 0 || u.unpriced))
})

test('price scales with width and stays at list price for the built size', () => {
  const u = cat.byCode.get('B2S-800')
  assert.equal(unitPrice(u), u.price)
  assert.ok(unitPrice(u, 900) > unitPrice(u, 800) && unitPrice(u, 700) < unitPrice(u, 800))
})

test('places a run, rejects overflow, collisions and doors, all-or-nothing', () => {
  const d = kitchen(), u = base()
  assert.equal(placeRun(d, cat, { room: 'Kitchen', wall: 'N', units: [{ code: u.code }, { code: u.code }] }).ok, true)
  const n = d.placements.length
  const over = placeRun(d, cat, { room: 'Kitchen', wall: 'N', start_mm: 2500, units: [{ code: u.code }] })
  assert.equal(over.ok, false); assert.match(over.errors[0], /does not fit/)
  const door = placeRun(d, cat, { room: 'Kitchen', wall: 'S', start_mm: 300, units: [{ code: u.code }] })
  assert.equal(door.ok, false); assert.match(door.errors.join(), /blocks the door/)
  const hit = placeRun(d, cat, { room: 'Kitchen', wall: 'W', start_mm: 800, units: [{ code: u.code }, { code: u.code }] }) // W runs south→north: this ends at the north corner the N run holds
  assert.equal(hit.ok, false); assert.match(hit.errors.join(), /collides/)
  assert.equal(d.placements.length, n, 'a rejected run places nothing')
})

test('wall units may sit above base units', () => {
  const d = kitchen(), b = base(), w = searchUnits(cat, { room: 'Kitchen', group: 'Wall', max_width_mm: 800 }).units[0]
  assert.ok(w, 'catalogue has a wall unit')
  assert.equal(placeRun(d, cat, { room: 'Kitchen', wall: 'N', units: [{ code: b.code }] }).ok, true)
  assert.equal(placeRun(d, cat, { room: 'Kitchen', wall: 'N', units: [{ code: w.code }] }).ok, true)
})

test('unknown code and unstated measurements are reported, not invented', () => {
  const d = kitchen()
  assert.match(placeRun(d, cat, { room: 'Kitchen', wall: 'N', units: [{ code: 'NOPE-1' }] }).errors[0], /unknown unit code/)
  upsertRoom(d, { name: 'Bedroom', w_mm: 3200, d_mm: 3500, basis: 'read-from-plan' })
  assert.match(quote(d).caveats[0], /Bedroom \(read-from-plan\)/)
  assert.match(planSvg(d, d.rooms[0]), /<svg/)
})

test('agent loop runs tools from a scripted model and returns the reply', async () => {
  const session = { design: newDesign('a'), messages: [] }, u = base(), events = []
  const script = [
    { content: [{ type: 'tool_use', id: 't1', name: 'set_room', input: { name: 'Kitchen', w_mm: 3000, d_mm: 2400, basis: 'stated' } }, { type: 'tool_use', id: 't2', name: 'place_units', input: { room: 'Kitchen', wall: 'N', units: [{ code: u.code }] } }], stop_reason: 'tool_use' },
    { content: [{ type: 'text', text: 'Done.' }], stop_reason: 'end_turn' },
  ]
  const out = await runTurn(session, [{ type: 'text', text: 'my kitchen is 3 by 2.4 m' }], (e) => events.push(e), async () => script.shift())
  assert.equal(out.text, 'Done.')
  assert.equal(session.design.placements.length, 1)
  assert.ok(events.some((e) => e.type === 'design'))
  assert.equal(session.messages.at(-2).content.length, 2, 'both tool results go back together')
})
