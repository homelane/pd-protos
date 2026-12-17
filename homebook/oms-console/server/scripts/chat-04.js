// Journey 04's conversation in the customer app: the customer, the HomeLane assistant and the team (designer,
// community manager, project manager, installation manager) in one thread, from the first design session to today.
// Every message is pinned to the home's own record (a meeting, a task done, a payment, a site visit), so the dates
// follow the story wherever the sandbox's day is, and dates in the text come from the plan. Synthetic and nameless,
// like the rest of the test set. Message ids are fixed: running it again adds nothing.
//   node scripts/chat-04.js           write to the sandbox (ROSTER_SANDBOX_LEDGER, default http://127.0.0.1:5280)
//   node scripts/chat-04.js --dry     print the thread with its dates, write nothing
const URL = process.env.ROSTER_SANDBOX_LEDGER || 'http://127.0.0.1:5280'
const DRY = process.argv.includes('--dry')
const ID = 'Ben-T-3020000004'
const get = (p) => fetch(`${URL}${p}`).then((r) => r.json())

const s = await get(`/api/orders/${ID}?full=1`)
const events = (await get('/api/events/live?since=0')).events.filter((e) => e.order_id === ID)
const health = await get('/api/health')

// ---- the record's days, in India time
const day = (x) => new Date(x).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const plus = (d, n) => {
  const x = new Date(`${d}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}
const say = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '')
const task = (id) => {
  const t = s.tasks[id]
  const at = t && (t.actual || t.planned)
  if (!at) throw new Error(`${ID}: no date for ${id}`)
  return day(at)
}
const nth = (type, n = 1, where = () => true) => {
  const e = events.filter((x) => x.type === type && where(x.data || {}))[n - 1]
  if (!e) throw new Error(`${ID}: no ${type} #${n}`)
  return day(e.at)
}
const anchor = (a) => {
  const [kind, ref, n] = a.split(':')
  if (kind === 'today') return health.today
  if (kind === 'task') return task(ref)
  if (kind === 'event') return nth(ref, Number(n || 1))
  if (kind === 'paid') return nth('payment.received', 1, (d) => d.milestoneId === ref)
  if (kind === 'meeting') return day(s.meetings.find((m) => m.kind === ref).scheduledFor)
  throw new Error(`unknown anchor ${a}`)
}
const replacementDue = s.planOfRecord && s.planOfRecord.replacementDue
const told = s.promise && s.promise.current ? s.promise.current.date : null
const fill = (text) =>
  text
    .replace(/\{d:(\w+)\}/g, (_, id) => say(task(id)))
    .replace(/\{replacement\}/g, () => {
      if (!replacementDue) throw new Error('the plan of record has no replacement date (restart the sandbox on the current model)')
      return say(day(replacementDue))
    })
    .replace(/\{handover\}/g, () => say(day(told)))
    .replace(/\{movein\}/g, () => say(day(s.dateDriver.by)))

// ---- who speaks
const TEAM = Object.fromEntries(['designer_1', 'community_manager', 'project_manager', 'installation_manager'].map((r) => [r, (s.stakeholders[r] || {}).name || null]))
const ROLE = { designer: 'designer_1', cm: 'community_manager', pm: 'project_manager', im: 'installation_manager' }

// ---- the conversation: [anchor, days after it, time, who, text, extra]
// who: you, bot, designer, cm, pm, im. extra: cards, intent, handoff (a role the assistant passes it to).
const photos = (album) => ({ kind: 'photos', album })
const file = (kind) => {
  const f = events.filter((e) => e.type === 'file.stored' && e.data.kind === kind).pop()
  if (!f) throw new Error(`${ID}: no ${kind} file`)
  return { kind: 'file', sha256: f.data.sha256, name: String(f.data.name).replace(/^Ben-[A-Z]-\d+\s*·\s*/, '').replace(/\.\w+$/, ''), mime: f.data.mime, fileKind: kind }
}
const CHAT = [
  // Design, before booking
  ['meeting:ec_visit', 0, '19:10', 'you', 'Thanks for today. Loved how much storage you found in such a small flat. When can we see a quote?'],
  ['meeting:ec_visit', 0, '19:10', 'bot', 'L. Kulkarni said you would have your first quote by tomorrow evening. It will be in your Design tab, and I will tell you here when it is.', { intent: 'quote' }],
  ['event:quote.version:1', 0, '18:30', 'designer', 'Your first quote is in the Design tab: the sky blue kitchen you liked, a floor-to-ceiling wardrobe, and a study corner by the window for your work-from-home days. Tell me what feels right and what does not.'],
  ['event:quote.version:1', 1, '09:15', 'you', 'We love the kitchen. The wardrobe feels a bit plain to us though. And could the study have a shelf above it?'],
  ['event:quote.version:1', 1, '11:40', 'designer', 'Noted, both. I will bring a warmer wardrobe look and the shelf to our call.'],
  ['event:design.version:2', 0, '20:05', 'designer', 'Your updated design and quote are in the Design tab: the greige wardrobe with darker drawers you picked, and the shelf over the study. It comes to ₹2.45 lakh, inside the budget you gave me.'],
  ['event:design.version:2', 2, '10:20', 'you', 'Can we hold the booking till mid-August? We are waiting on a bonus.'],
  ['event:design.version:2', 2, '10:20', 'bot', 'That one is for your designer. I have passed it to L. Kulkarni, who will reply here.', { intent: 'change', handoff: 'designer_1' }],
  ['event:design.version:2', 2, '13:05', 'designer', 'Of course. Your design and quote hold till then. Book whenever you are ready.'],
  // Booking
  ['event:order.booked', 0, '10:15', 'bot', 'Your home is booked. Welcome to HomeLane! Your booking payment is received, and this is your team from here.', { intent: 'book', cards: [{ kind: 'pay', milestoneId: 'booking' }, { kind: 'team' }] }],
  // Measurement and layout
  ['task:site_measurement', 0, '12:30', 'designer', 'Measurements done, thank you for walking us round. I have noted the column in the kitchen; your layout comes to you this week.'],
  ['paid:a1', 0, '09:05', 'bot', 'Your measurement payment is received. Thank you.', { intent: 'payment', cards: [{ kind: 'pay', milestoneId: 'a1' }] }],
  ['task:space_planning_done', 0, '17:00', 'designer', 'Your layout is ready in the Design tab. The study sits by the window, and the wardrobe now runs wall to wall.'],
  ['task:space_planning_done', 0, '21:20', 'you', 'Perfect. Will a big fridge still fit next to the column?'],
  ['task:space_planning_done', 1, '10:05', 'designer', 'Yes: there is room for a fridge up to 700 mm wide, with a socket beside it.'],
  // Final design and sign-off
  ['task:design_3d_quote_finalisation', 0, '18:00', 'designer', 'Your final design is ready. The 3D views and the quote are in your Design tab; the sky blue looks lovely in your light.'],
  ['paid:a2', 0, '09:30', 'you', 'Paid the design sign-off amount.'],
  ['paid:a2', 0, '09:30', 'bot', 'Received, thank you. That is 20% of your home paid.', { intent: 'payment', cards: [{ kind: 'pay', milestoneId: 'a2' }] }],
  ['task:site_masking', 0, '13:00', 'pm', 'Hello, I am E. Mehta, your project manager from here to handover. We marked your layout on the walls and floor today. Please keep the marks until installation.'],
  ['task:site_masking', 0, '19:45', 'you', 'Thank you! Will you be at the site often?'],
  ['task:site_masking', 0, '20:10', 'pm', 'Every week, and I will share photos here each time.'],
  ['task:design_sign_off', 0, '12:15', 'bot', 'You signed off your design and the works contract today. Your signed contract is in Files.', { intent: 'docs', cards: [file('contract')] }],
  // All-Set-Go and site readiness
  ['task:ready_to_produce', 0, '11:00', 'pm', 'Your design is now with the factory. One thing from your side: the civil and plaster work by your contractor, by 27 Sep, so nothing holds the delivery.'],
  ['task:ready_to_produce', 0, '20:30', 'you', 'Our contractor starts next week. We will be done in time.'],
  ['paid:pre_production', 0, '10:00', 'bot', 'Your production payment is received. Your furniture goes into production next.', { intent: 'payment', cards: [{ kind: 'pay', milestoneId: 'pre_production' }] }],
  // Production
  ['task:production_start', 0, '11:30', 'cm', 'Good news: your furniture went into production today.', { cards: [{ kind: 'step', id: 'production_start' }] }],
  ['task:kom_task', 0, '17:00', 'pm', 'As we agreed at the kick-off, I will call you every Friday until handover with an update.'],
  ['task:production_start', 5, '18:00', 'pm', 'Weekly update: production is on track, and dispatch is planned for {d:dispatch}.'],
  ['event:customer_task.done', 0, '17:40', 'you', 'Plastering is done!'],
  ['event:customer_task.done', 0, '18:05', 'pm', 'Thank you. I will check it on my next visit, with the electrician.'],
  // Services
  ['event:service.done', 0, '18:30', 'pm', 'The electrician finished the points for the kitchen and your study today. I checked every one.', { cards: [photos('Electrical work')] }],
  ['event:readiness.updated', 0, '12:30', 'pm', 'Your home is ready for delivery: lift, power and water all confirmed.'],
  ['event:customer.notified:1', 0, '17:15', 'cm', 'As we discussed on the call: your furniture arrives on {d:deliver_at_site}, and installation starts the day after.'],
  ['event:customer.notified:1', 0, '17:30', 'you', 'Perfect, one of us will be home.'],
  // Dispatch
  ['task:dispatch', 0, '10:00', 'bot', 'Your final payment is received, and your furniture left the factory this morning.', { intent: 'step', cards: [{ kind: 'pay', milestoneId: 'balance' }, { kind: 'step', id: 'dispatch' }] }],
  ['event:customer.notified:2', 0, '18:00', 'im', 'Hello, I am D. Patel, your installation manager. Our crew comes the morning after delivery and works 9 to 6.'],
  // Delivery: parts came damaged or short
  ['task:deliver_at_site', 0, '12:15', 'pm', 'Your furniture has arrived. While unpacking we found 8 panels crushed at the corners in transit, and some handles and drawer channels missing. New ones are already ordered and are fitted within a week.'],
  ['task:deliver_at_site', 0, '12:40', 'you', 'Oh no. Will this delay our handover?'],
  ['task:deliver_at_site', 0, '12:40', 'bot', 'The new parts are fitted before the quality check, and E. Mehta is tracking them. If your handover date moves, your team tells you first.', { intent: 'handover', cards: [{ kind: 'step', id: 'replacement' }] }],
  ['task:deliver_at_site', 0, '13:05', 'pm', 'I have photographed every damaged box for the transport claim. None of this is at your cost.'],
  // Installation
  ['task:segregation', 0, '18:20', 'im', 'Day one done: everything unpacked and sorted room by room.'],
  ['task:carcass_assembly', 0, '18:40', 'pm', 'The carcasses are up in the kitchen and bedroom. Some pictures from today.', { cards: [photos('Installation visit')] }],
  ['task:carcass_assembly', 0, '19:10', 'you', 'This looks amazing. The blue is exactly what we hoped for.'],
  // Today
  ['today', 0, '09:40', 'you', 'Will the shutters go on today?'],
  ['today', 0, '09:40', 'bot', 'Yes, installation is on today. The new panels arrive on {replacement}, and the quality check is on {d:installation_quality_check}.', { intent: 'step', cards: [{ kind: 'step', id: 'installation' }, { kind: 'step', id: 'replacement' }] }],
  ['today', 0, '09:42', 'you', 'And are we still on track for our move-in?'],
  ['today', 0, '09:42', 'bot', 'Yes. Your handover is on {handover}, well before your move-in on {movein}.', { intent: 'movein', cards: [{ kind: 'movein' }] }],
  ['today', 0, '12:10', 'cm', 'As we discussed on the call this morning: the new panels reach you on {replacement}, so the quality check is on {d:installation_quality_check} and your handover on {handover}, a day later than we said. Everything else holds.', { cards: [{ kind: 'step', id: 'handover' }] }],
  ['today', 0, '12:25', 'you', 'Thanks for telling us straight away. Could the crew also put up a curtain rod in the bedroom while they are here?'],
  ['today', 0, '12:25', 'bot', 'That is one for your project manager. I have passed it to E. Mehta, who will reply here.', { intent: 'change', handoff: 'project_manager' }],
  ['today', 0, '13:40', 'pm', 'Happy to. The crew will put it up on the day of the quality check, at no charge.'],
]

const msgs = []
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
  msgs.push({ id, at, type: 'message', actor, data })
})

if (DRY) {
  for (const m of msgs) console.log(day(m.at), new Date(m.at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }), (m.data.speakerRole === 'customer' ? 'you' : m.actor.name || 'Assistant').padEnd(13), m.data.text, m.data.cards ? JSON.stringify(m.data.cards.map((c) => c.kind + (c.id || c.milestoneId || c.album || ''))) : '', m.data.handoff ? `→ ${m.data.handoff.name}` : '')
  process.exit(0)
}
let added = 0
for (const m of msgs) {
  const r = await fetch(`${URL}/api/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: ID, event: m, source: m.actor.kind === 'person' ? 'roster' : 'customer-page' }),
  }).then((x) => x.json())
  if (!r.ok) throw new Error(`${m.id}: ${r.reason}`)
  if (!r.duplicate) added++
}
console.log(`${ID}: ${added} messages added, ${msgs.length - added} already there`)
