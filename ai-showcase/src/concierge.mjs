// The customer's concierge, WhatsApp-style: Claude answers from the home's own record (journey 10, synthetic) through tools,
// sees only what has happened up to "today" (a date the demo picks), reads a photo of a problem and raises the snag.
import { seed } from './paths.mjs'
import { agent, imageBlock } from './claude.mjs'
import { catalogue } from './catalogue.mjs'
import * as homebook from './homebook.mjs'

const HOME = seed('home.json')
const sessions = new Map() // id → { history, snags, visits }
const session = (id) => { if (!sessions.has(id)) sessions.set(id, { history: [], snags: [], visits: [] }); return sessions.get(id) }
const fmt = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
const addDays = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const nextWeekday = (iso) => { let d = addDays(iso, 1); while ([0].includes(new Date(`${d}T12:00:00Z`).getUTCDay())) d = addDays(d, 1); return d }

const TOOLS = [
  { name: 'order_status', description: 'Where the home is today: the last step done, the steps still to come with their dates, the promised handover and the move-in date.', input_schema: { type: 'object', properties: {} } },
  { name: 'updates', description: 'What has happened on the home so far, newest first (deliveries, payments, meetings, snags).', input_schema: { type: 'object', properties: { limit: { type: 'integer' } } } },
  { name: 'payments', description: 'Each payment milestone: amount, when the link went, whether and when it was paid.', input_schema: { type: 'object', properties: {} } },
  { name: 'design', description: 'The final design, room by room: every unit with its size. Give a room to see just that room.', input_schema: { type: 'object', properties: { room: { type: 'string' } } } },
  { name: 'team', description: 'Who is on the home and what each one handles.', input_schema: { type: 'object', properties: {} } },
  { name: 'price_addition', description: 'An indicative price for adding a catalogue unit (a shoe rack, an extra wardrobe, a study unit...): list price before discount and GST. Say it is indicative; the designer confirms.', input_schema: { type: 'object', properties: { what: { type: 'string', description: 'What they want to add, in their words.' }, width_mm: { type: 'number' } }, required: ['what'] } },
  { name: 'raise_snag', description: 'Raise a snag for something wrong in the home (from a photo or a description): the room, the unit, what is wrong. It goes on the home\u2019s record in Homebook, where the project manager sees it. Returns the snag id, who comes and by when.', input_schema: { type: 'object', properties: { room: { type: 'string' }, unit: { type: 'string' }, problem: { type: 'string' }, type: { type: 'string', enum: homebook.SNAG_TYPES }, needs_part: { type: 'boolean', description: 'True if a part must be remade or replaced.' } }, required: ['room', 'problem', 'type', 'needs_part'] } },
  { name: 'book_visit', description: 'Book a visit by the project manager or service team.', input_schema: { type: 'object', properties: { purpose: { type: 'string' } }, required: ['purpose'] } },
]

async function run(name, input, ctx) {
  const today = ctx.today
  const done = HOME.plan.steps.filter((s) => s.actual && s.actual <= today)
  if (name === 'order_status') {
    const next = HOME.plan.steps.filter((s) => !(s.actual && s.actual <= today))
    return {
      today: fmt(today), lastDone: done.length ? { step: done[done.length - 1].step, on: fmt(done[done.length - 1].actual) } : null,
      next: next.map((s) => ({ step: s.step, planned: fmt(s.planned) })),
      promisedHandover: fmt(HOME.plan.promisedHandover), moveIn: fmt(HOME.plan.moveIn),
      handedOver: done.some((s) => s.step === 'Handover'), home: HOME.home, looks: HOME.looks,
    }
  }
  if (name === 'updates') return HOME.events.filter((e) => e.date <= today).reverse().slice(0, Math.min(15, input.limit || 8)).map((e) => ({ on: fmt(e.date), what: e.text, kind: e.kind }))
  if (name === 'payments') {
    const ps = HOME.payments.map((p) => ({ milestone: p.milestone, amount: p.amount, linkSent: p.linkSent <= today ? fmt(p.linkSent) : null, paid: p.paid <= today ? `${fmt(p.paid)} (${p.method})` : null }))
    return { orderValueBeforeGst: HOME.order.valueExGst, payments: ps, paidSoFar: HOME.payments.filter((p) => p.paid <= today).reduce((a, p) => a + p.amount, 0) }
  }
  if (name === 'design') {
    const rooms = input.room ? HOME.rooms.filter((r) => r.room.toLowerCase().includes(String(input.room).toLowerCase())) : HOME.rooms
    return { version: HOME.order.version, rooms: rooms.map((r) => ({ room: r.room, units: r.units.map((u) => `${u.name} (${u.w_mm} wide)`), also: r.other })) }
  }
  if (name === 'team') return { team: HOME.team, howTo: 'The project manager runs the site and dates; the designer answers design questions; the community manager handles anything else.' }
  if (name === 'price_addition') {
    const words = String(input.what).toLowerCase().split(/\W+/).filter((w) => w.length > 2)
    const cat = catalogue()
    const scored = cat.units.map((u) => ({ u, s: words.filter((w) => `${u.name} ${u.group} ${u.room}`.toLowerCase().includes(w)).length })).filter((x) => x.s).sort((a, b) => b.s - a.s || Math.abs((a.u.w_mm || 0) - (input.width_mm || 0)) - Math.abs((b.u.w_mm || 0) - (input.width_mm || 0)))
    if (!scored.length) return { found: false, note: 'No catalogue unit matches; the designer will price a custom piece.' }
    const u = scored[0].u
    return { found: true, unit: u.name, code: u.code, w_mm: u.w_mm, listPriceInr: u.price || null, basis: 'catalogue list price before discount and GST: indicative, the designer confirms' }
  }
  if (name === 'raise_snag') {
    // on the home's record in Homebook (journey 10), with the photo they sent; kept here too if Homebook is not running
    const hb = await homebook.raiseSnag({ room: input.room, unit: input.unit, problem: input.problem, type: input.type, image: ctx.photos[0] })
    const id = hb.recorded ? hb.snagId : `S${3 + ctx.s.snags.length}`
    const visit = nextWeekday(today)
    const fixBy = input.needs_part ? addDays(today, 7) : addDays(today, 2)
    const snag = { id, room: input.room, unit: input.unit || null, problem: input.problem, raised: fmt(today), visit: `${fmt(visit)}, 10 to 12, with D. Pillai`, fixBy: fmt(fixBy), note: input.needs_part ? 'A replacement part is made and fitted within 7 days.' : 'Fixed on the visit.' }
    ctx.s.snags.push({ ...snag, homebook: hb })
    return { ...snag, onRecord: hb.recorded ? 'yes, in Homebook, where the project manager sees it' : 'kept here; Homebook is not reachable right now' }
  }
  if (name === 'book_visit') { const v = { purpose: input.purpose, on: `${fmt(nextWeekday(today))}, 10 to 12`, with: 'D. Pillai (project manager)' }; ctx.s.visits.push(v); return v }
  return { error: `no tool ${name}` }
}

const system = (today) => `You are HomeLane's assistant on WhatsApp for one family's home (${HOME.home.config}, ${HOME.home.locality}). ${HOME.household}
Today is ${fmt(today)} 2026. You know only what the tools tell you, as of today: never invent a date, a price or a fact. If something is not in the tools, say you will ask the project manager, and offer to book a visit.
Write like a warm, competent person on WhatsApp: short messages, plain words, no lists unless they help, at most one emoji. If they write in Kannada, Hindi, Tamil or another language, reply in that language.
When they send a photo of a problem, look closely: say which room and unit it is, what is wrong in plain words, and raise it with raise_snag, then tell them who comes and when.
If they ask to add something, price it with price_addition and say the price is indicative until the designer confirms.`

/** One customer message (text and photos) in; the assistant's reply out, with what it looked up. */
export async function reply({ sessionId = 'demo', today = '2026-09-18', text = '', photos = [] }) {
  const s = session(sessionId)
  const content = [...photos.slice(0, 3).map(imageBlock), { type: 'text', text: text || '(a photo)' }]
  const messages = [...s.history, { role: 'user', content }]
  const r = await agent({ system: system(today), messages, tools: TOOLS, run: (n, i) => run(n, i, { today, s, photos }), effort: 'medium', maxTurns: 6 })
  // keep the conversation short and append-only: past turns as text, photos described by the reply
  s.history.push({ role: 'user', content: text ? `${text}${photos.length ? ' [sent a photo]' : ''}` : '[sent a photo]' }, { role: 'assistant', content: r.text || '…' })
  if (s.history.length > 24) s.history.splice(0, s.history.length - 24)
  return { reply: r.text, looked: r.calls.map((c) => ({ tool: c.name, input: c.input })), snags: s.snags }
}

export const homeSummary = () => ({ id: HOME.id, note: HOME.note, home: HOME.home, household: HOME.household, team: HOME.team, firstDay: HOME.events[0].date, handover: '2026-10-10', events: HOME.events.map((e) => ({ date: e.date, kind: e.kind, text: e.text })) })
export const reset = (sessionId = 'demo') => sessions.delete(sessionId)
