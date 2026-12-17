// Journey 02's conversation in the customer app, before booking: the customer, the HomeLane assistant, inside sales
// and the designer in one thread, from the website estimate to today's whole-home design and the move-in date.
// Every message is pinned to the home's own record (the lead, the first call, the studio visit, each quote), the
// quotes and dates in the text come from the record and from Timeline's planner, and the move-in the customer sets is
// never earlier than the planner allows. Needs SpaceCraft's latest Option A and Option B sent to Homebook first.
// Synthetic and nameless, like the rest of the test set. Ids are fixed: running it again adds nothing.
//   node scripts/chat-02.js           write to the sandbox (ROSTER_SANDBOX_LEDGER, default http://127.0.0.1:5280)
//   node scripts/chat-02.js --dry     print the thread with its dates, write nothing
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createLedger } from '../../src/model/ledger.js'
import { deriveOrder } from '../../src/model/derive.js'
import { outlookFor } from '../../src/model/outlook.js'

const URL = process.env.ROSTER_SANDBOX_LEDGER || 'http://127.0.0.1:5280'
const DRY = process.argv.includes('--dry')
const ID = 'Ben-T-3020000002'
const get = (p) => fetch(`${URL}${p}`).then((r) => r.json())

const s = await get(`/api/orders/${ID}?full=1`)
const events = (await get('/api/events/live?since=0')).events.filter((e) => e.order_id === ID)
const health = await get('/api/health')

// ---- Timeline's planner, as the customer app runs it
const TL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'Timeline Alterego', 'server')
const planner = {
  ...(await import(path.join(TL, 'src', 'schedule', 'plan.js'))),
  ...(await import(path.join(TL, 'src', 'roster', 'map.js'))),
  ...(await import(path.join(TL, 'src', 'roster', 'context.js'))),
  rulebook: JSON.parse(readFileSync(path.join(TL, 'data', 'rulebook.json'), 'utf8')),
  assumptions: JSON.parse(readFileSync(path.join(TL, 'data', 'assumptions.default.json'), 'utf8')),
}
const outlook = (extra = []) => {
  const L = createLedger()
  for (const x of events) L.append({ ...x }, ID)
  for (const x of extra) L.append({ ...x }, ID)
  return outlookFor(deriveOrder(L.forOrder(ID), new Date(`${health.today}T12:00:00`)), planner)
}

// ---- the record's days, in India time
const day = (x) => new Date(x).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const plus = (d, n) => {
  const x = new Date(`${d}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}
const say = (d) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '').replace('Sept', 'Sep')
const lakh = (n) => `₹${(n / 100000).toFixed(1)} lakh`
const nth = (type, n = 1) => {
  const e = events.filter((x) => x.type === type)[n - 1]
  if (!e) throw new Error(`${ID}: no ${type} #${n}`)
  return e
}
const anchor = (a) => {
  const [kind, ref, n] = a.split(':')
  if (kind === 'today') return health.today
  if (kind === 'event') return day(nth(ref, Number(n || 1)).at)
  if (kind === 'visit') return day(s.meetings.find((m) => m.kind === 'ec_visit').scheduledFor)
  throw new Error(`unknown anchor ${a}`)
}

// ---- the designs: the quotes and presentations SpaceCraft sent, by option
// what each quote comes to all in, with GST, as the Design tab shows it
const allIn = (e) => (e.data.quote && e.data.quote.summary && (e.data.quote.summary.payable || e.data.quote.summary.finalQuoteValue)) || e.data.value
const quotes = events.filter((e) => e.type === 'quote.version').map((e) => ({ version: e.data.version, value: allIn(e) }))
const fileOf = (kind, version) => {
  const f = events.filter((e) => e.type === 'file.stored' && e.data.kind === kind && e.data.about && e.data.about.version === version).pop()
  return f && f.data
}
const optionOf = (version) => {
  const f = fileOf('presentation', version) || fileOf('quote', version) || fileOf('drawing', version)
  const m = f && String(f.name).match(/Option ([A-Z])/)
  return m ? m[1] : null
}
const latest = (opt) => quotes.filter((q) => optionOf(q.version) === opt).sort((a, b) => b.version - a.version)[0]
const A = latest('A')
const B = latest('B')
if (!A || !B || B.version < 3)
  throw new Error(`${ID}: send the latest Option B (and Option A) from SpaceCraft first (Homebook has ${quotes.map((q) => `v${q.version}`).join(', ')})`)
const card = (kind, version, view) => {
  const f = view
    ? events.filter((e) => e.type === 'file.stored' && e.data.kind === kind && e.data.about && e.data.about.version === version && e.data.about.view === view).pop()?.data
    : fileOf(kind, version)
  if (!f) throw new Error(`${ID}: no ${kind} for v${version}`)
  return { kind: 'file', sha256: f.sha256, name: String(f.name).replace(/^Ben-[A-Z]-\d+\s*·\s*/, '').replace(/\.\w+$/, ''), mime: f.mime, fileKind: kind }
}

// ---- the move-in: the customer can't have it before Diwali; they set a date a little after the earliest the plan allows
const before = outlook()
const earliest = day(before.earliestMoveIn)
const today = health.today
// the move-in the customer set after the second design (6 Oct): the whole home takes longer, so today they move it to a
// Sunday a week after the earliest the plan now allows. If their date still holds, it stays.
const own = s.dateDriver && s.dateDriver.by && s.dateDriver.kind !== 'none' ? day(s.dateDriver.by) : null
const tooSoon = !own || own < earliest
let moveIn = tooSoon ? plus(earliest, 7) : own
while (tooSoon && new Date(`${moveIn}T12:00:00Z`).getUTCDay() !== 0) moveIn = plus(moveIn, 1)
const driver = !tooSoon
  ? null
  : {
      id: `${ID}-chat-movein`,
      type: 'order.date_driver_set',
      at: new Date(`${today}T18:52:00+05:30`).toISOString(),
      actor: { kind: 'customer', ref: 'customer' },
      data: { kind: 'move_in', by: moveIn, note: 'After Diwali, with the family settled' },
    }
const after = outlook(driver ? [driver] : [])
let nextSat = plus(today, 1)
while (new Date(`${nextSat}T12:00:00Z`).getUTCDay() !== 6) nextSat = plus(nextSat, 1)
const est = s.lead && s.lead.estimate && s.lead.estimate.range
const FILL = {
  estimate: est ? `₹${(est[0] / 100000).toFixed(1)} to ${(est[1] / 100000).toFixed(1)} lakh` : 'within your range',
  visit: `${say(anchor('visit'))} at 11:00`,
  v1: lakh(quotes.find((q) => q.version === 1).value),
  v2: lakh(quotes.find((q) => q.version === 2).value),
  A: lakh(A.value),
  B: lakh(B.value),
  handoverEst: say(day(before.handover.estimate)),
  earliest: say(earliest),
  moveIn: say(moveIn),
  bookBy: after.bookBy ? say(day(after.bookBy)) : null,
  oldMoveIn: own ? say(own) : 'your date',
  nextSat: say(nextSat),
}
const fill = (t) =>
  t.replace(/\{(\w+)\}/g, (_, k) => {
    if (FILL[k] == null) throw new Error(`no value for {${k}}`)
    return FILL[k]
  })

// ---- who speaks
const TEAM = { inside_sales: 'P. Nair', designer_1: 'V. Sen' }
const ROLE = { sales: 'inside_sales', designer: 'designer_1' }

// ---- the conversation: [anchor, days after it, time, who, text, extra]
const CHAT = [
  // The website, the first call, the studio visit
  ['event:order.created', 0, '21:10', 'you', 'Hi! We just got an estimate on your website for our 3 BHK. Can someone walk us through it?'],
  ['event:order.created', 0, '21:10', 'bot', 'Hello! Your estimate is {estimate} for a 3 BHK at our comfort grade. P. Nair from our team will call you tomorrow to understand your home.', { intent: 'hello' }],
  ['event:lead.contacted', 0, '18:40', 'sales', 'Lovely speaking with you both. Your studio visit is on {visit} at HomeLane Whitefield, with V. Sen, your designer. Bring your floor plan and any pictures you love.'],
  ['visit', -1, '20:15', 'you', 'See you tomorrow. Is it okay if we bring our little one?'],
  ['visit', -1, '20:15', 'bot', 'Of course, children are always welcome. Your visit is tomorrow at 11:00 with V. Sen.', { intent: 'step' }],
  ['event:meeting.done:1', 0, '19:30', 'designer', 'Thank you for today. What I heard: warm and layered like a boutique hotel, warm wood and soft light, a bold black and lime kitchen, never white, rounded edges for your little one, and every room finished. The first draft of the woodwork comes tomorrow.'],
  // The first two designs
  ['event:quote.version:1', 0, '18:00', 'designer', 'Option A is in your Design tab: the calm Meadow Green and Blonde Wood kitchen, drafted first so you can compare it with the black and lime, floor-to-ceiling wardrobes, and a Blonde Wood TV wall. It comes to {v1}.', { cards: [card('presentation', 1)] }],
  ['event:quote.version:1', 0, '21:30', 'you', 'We love the layout. Could the TV wall feel richer, like the dark wood one you showed us? And the master bedroom feels plain.'],
  ['event:quote.version:1', 1, '10:15', 'designer', 'Yes to both. I will bring the darker wood TV wall and a warmer master bedroom to our meeting.'],
  ['event:quote.version:2', 0, '19:00', 'designer', 'Option B is in your Design tab: the darker wood TV wall with fluted panels, and a warmer master bedroom. It comes to {v2}.', { cards: [card('presentation', 2)] }],
  ['event:quote.version:2', 0, '21:00', 'you', 'These are lovely, but as we said at the studio, we want the whole home done properly, once: panelling, curtains, lighting, all of it, with the black and lime kitchen. ₹32 lakh all in.'],
  ['event:quote.version:2', 0, '21:00', 'bot', 'That one is for your designer. I have passed it to V. Sen, who will reply here.', { intent: 'change', handoff: 'designer_1' }],
  ['event:quote.version:2', 0, '21:20', 'you', 'We would love to be in by {oldMoveIn}, after the New Year. I have set it in the app.'],
  ['event:quote.version:2', 0, '21:26', 'bot', 'Done: your move-in is {oldMoveIn}. Every step is planned back from it, and I will tell you if a change to the design moves it.', { intent: 'movein' }],
  ['event:quote.version:2', 1, '10:30', 'designer', 'Love that. Give me a little time to finish every room, and I will come back to you with the whole home.'],
  ['event:customer.touch_planned', 0, '18:00', 'designer', 'Nearly there: every room is finished, curtains in your colours included. I will share it tomorrow.'],
  // Today: the whole home
  ['today', 0, '17:45', 'designer', 'Your whole home is in the Design tab, room by room in 3D. Option B, the whole home finished: the bold Jet Black and Envy Lime kitchen, a beaded TV wall with a warm cove glow framed in fluted walnut, a storage partition between the foyer and the living, panelling behind your bed, wallpaper in the bedrooms, false ceilings with soft light, and curtains in your colours. It comes to {B} all in, inside your ₹32 lakh. Option A stays simpler at {A}.', { cards: [card('render', B.version, 'hero'), { kind: 'go', to: 'design', label: 'See every room' }] }],
  ['today', 0, '18:10', 'you', 'It is beautiful. But where is the island?'],
  ['today', 0, '18:35', 'designer', 'I tried it. Your kitchen is too small for an island with a way round it, so I wrapped the kitchen in a G instead: 7.5 metres of counter, the sink under the window, and room for the big black side-by-side fridge.'],
  ['today', 0, '18:50', 'you', 'Makes sense. If we book this week, can we move in before Diwali?'],
  ['today', 0, '18:50', 'bot', 'I am sorry, not before Diwali. And with the whole home finished there is more work: if you book now, the earliest we could hand it over is {handoverEst}, and the earliest move-in is {earliest}, so {oldMoveIn} is now too soon. Would you like to move your date?', { intent: 'movein' }],
  ['today', 0, '18:51', 'you', 'Yes, let us make it {moveIn}. I have changed it in the app.'],
  // (the customer's move-in date is recorded at 18:52)
  ['today', 0, '18:53', 'bot', 'Done: your move-in is {moveIn}. Every step is planned back from it, and to keep it, book by {bookBy}.', { intent: 'movein', cards: [{ kind: 'movein' }] }],
  ['today', 0, '19:10', 'you', 'One more thing: can Option B come down a little?'],
  ['today', 0, '19:10', 'bot', 'That one is for your designer. I have passed it to V. Sen, who will reply here.', { intent: 'change', handoff: 'designer_1' }],
  ['today', 0, '20:00', 'designer', 'I cannot take the price of the furniture itself down, but I can show you where simpler insides in the wardrobes save money without changing how your home feels. Shall we go through it at the studio on {nextSat}, and finalise it there?'],
  ['today', 0, '20:05', 'you', 'Yes, that works.'],
  ['today', 0, '20:06', 'designer', 'Done: {nextSat} at 11:00, at HomeLane Whitefield. See you both, and the little one.'],
]

const out = []
// the designer who ran the studio visit, on the team from the appointment
const booked = nth('appointment.booked')
out.push({
  id: `${ID}-chat-designer`,
  type: 'stakeholder.assigned',
  at: new Date(new Date(booked.at).getTime() + 60000).toISOString(),
  actor: { kind: 'system', ref: 'salesforce' },
  data: { name: TEAM.designer_1, role: 'designer_1', group: 'design', replaces: null },
  source: 'salesforce',
})
let lastYou = null
CHAT.forEach(([a, n, hhmm, who, text, extra = {}], i) => {
  const date = plus(anchor(a), n)
  const at = new Date(`${date}T${hhmm}:00+05:30`).toISOString()
  const id = `${ID}-chat-${String(i + 1).padStart(3, '0')}`
  const role = who === 'you' ? 'customer' : who === 'bot' ? 'assistant' : ROLE[who]
  const data = { speakerRole: role, text: fill(text), channel: 'customer_page' }
  if (extra.cards) data.cards = extra.cards
  if (who === 'bot') {
    data.intent = extra.intent || null
    data.replyTo = lastYou
    if (extra.handoff) data.handoff = { role: extra.handoff, name: TEAM[extra.handoff], with: null }
  }
  const actor = who === 'you' ? { kind: 'customer', ref: 'customer' } : who === 'bot' ? { kind: 'system', ref: 'assistant' } : { kind: 'person', ref: role, name: TEAM[role] }
  if (who === 'you') lastYou = id
  out.push({ id, at, type: 'message', actor, data, source: who === 'you' || who === 'bot' ? 'customer-page' : 'roster' })
})
if (driver) out.push({ ...driver, source: 'customer-page' })
out.push({
  id: `${ID}-chat-studio`,
  type: 'meeting.scheduled',
  at: new Date(`${today}T20:06:30+05:30`).toISOString(),
  actor: { kind: 'person', ref: 'designer_1', name: TEAM.designer_1 },
  data: { kind: 'design_session', at: `${nextSat}T11:00:00`, with: TEAM.designer_1 },
  source: 'roster',
})
out.sort((a, b) => new Date(a.at) - new Date(b.at))

if (DRY) {
  console.log(`designs: Option A v${A.version} ${FILL.A}, Option B v${B.version} ${FILL.B}; handover if booked now ${FILL.handoverEst}, earliest move-in ${FILL.earliest}; move-in set ${FILL.moveIn}, book by ${FILL.bookBy}`)
  for (const m of out) {
    const when = `${day(m.at)} ${new Date(m.at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })}`
    if (m.type !== 'message') console.log(when, `[${m.type}]`, JSON.stringify(m.data))
    else console.log(when, (m.data.speakerRole === 'customer' ? 'you' : m.actor.name || 'Assistant').padEnd(10), m.data.text, m.data.cards ? JSON.stringify(m.data.cards.map((c) => c.kind + (c.name ? `:${c.name}` : ''))) : '', m.data.handoff ? `→ ${m.data.handoff.name}` : '')
  }
  process.exit(0)
}
let added = 0
for (const { source, ...event } of out) {
  const r = await fetch(`${URL}/api/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: ID, event, source }),
  }).then((x) => x.json())
  if (!r.ok) throw new Error(`${event.id}: ${r.reason}`)
  if (!r.duplicate) added++
}
console.log(`${ID}: ${added} events added, ${out.length - added} already there`)
