// Builds the book: a month's intake of customers (about 2,400 new profiles), a handful carried over from earlier months who
// are further along, and one real-shaped customer copied once from Homebook (journey 10). Every customer gets their
// conversations and an episode for each; about 40% (those who visited a studio or had 3 conversations) also get a
// persona. Seeded, so the same command makes the same book.
//   node src/generate.mjs [--n 2400] [--carry 60] [--seed 7] [--asof 2026-11-17]
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { rng } from './rng.mjs'
import { PEOPLE, PERSON, CITIES, byCity } from './people.mjs'
import { TRAITS, TRAIT, byGroup, KINDS, ACKS, GENERIC_CUSTOMER, LANGUAGES, LOCALITIES, LEAD_SOURCES, STAGE_ORDER, STAGE_CONVOS, REVEAL_AT } from './bank.mjs'
import { memoryOf } from './memory.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
export const DATA_DIR = path.join(here, '..', '.data')
export const STORE_FILE = path.join(DATA_DIR, 'store.json')
const DAY = 864e5
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const lower1 = (s) => (s ? s[0].toLowerCase() + s.slice(1) : s)
const fill = (s, ctx) => (s == null ? s : String(s).replace(/\{(\w+)\}/g, (m, k) => (ctx[k] != null ? ctx[k] : m)))
const money = (lakh) => `₹${Number.isInteger(lakh) ? lakh : lakh.toFixed(1)}L`
const dayName = (d) => new Date(d).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' })
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10)

// a promise made in a conversation, tied to what the customer said, so the team can be held to it
const PROMISE_FOR = {
  delay_anxiety: 'Put the handover date in writing and call the same day if it moves', hidden_cost: 'Send a list of what the quote does not include',
  finish_quality: 'Show a real shutter sample at the studio', dust_mess: 'Explain how the site is protected from dust', warranty_service: 'Send the warranty terms and one service number',
  design_regret: 'Send a 3D walkthrough of the design', strict_budget: 'Share a running total with every design change', value_seeker: 'Send the offer in writing with its validity date',
  quality_first: 'List the hardware brands used', emi_planner: 'Share a payment schedule that matches the loan release', resale_minded: 'Send warranty papers that can pass to a buyer',
  consults_family: 'Offer a second visit for the family', researcher: 'Arrange a visit to a finished home', detail_checker: 'Send drawings and sizes in writing',
}
const BROKEN_NOTES = ['Sent four days late', 'Not done; the customer had to ask again', 'Done only after a second reminder', 'Missed; the date moved without a call']
const KEPT_NOTES = ['Done on time', 'Sent a day early', 'Done the same day', 'Done and confirmed on WhatsApp']
const PRAISE = ['Explained everything patiently', 'Was clear and on time', 'Answered every question without rushing', 'Called back the same day']
const COMPLAINT = ['Did not call back when promised', 'Took days to send what was promised', 'Gave a different answer from the last person', 'Kept changing the date without telling us']
const ELDERS = [{ elder: 'his mother (72)', pron: 'her' }, { elder: 'her father (76)', pron: 'his' }, { elder: 'his father (70)', pron: 'his' }, { elder: 'her mother (68)', pron: 'her' }]
const CONFIGS = [['2 BHK', 30, 1050, [8, 17]], ['3 BHK', 45, 1450, [14, 32]], ['4 BHK', 15, 2100, [28, 55]], ['Villa', 4, 3200, [45, 90]], ['1 BHK', 6, 650, [5, 10]]]
const CITY_WEIGHTS = [['Bengaluru', 40], ['Hyderabad', 18], ['Pune', 12], ['Chennai', 10], ['Mumbai', 10], ['Delhi NCR', 10]]
const NEW_STAGES = [['lead', 33], ['first_call', 27], ['visited', 16], ['designing', 13], ['booked', 11]]
const MIN_AGE = { lead: 0, first_call: 1, visited: 5, designing: 10, booked: 16, production: 40, handed_over: 90 }
const sIdx = (s) => STAGE_ORDER.indexOf(s)

function pickTraits(r) {
  const out = []
  const one = (pairs) => out.push(r.weighted(pairs.map(([id, w]) => [TRAIT[id], w])))
  one([['young_family', 28], ['joint_family', 20], ['wfh_couple', 16], ['newlyweds', 14], ['empty_nesters', 10], ['single_prof', 12]])
  const hh = out[0].id
  if (r.chance(hh === 'joint_family' ? 0.45 : 0.06)) out.push(TRAIT.elder_care)
  if (r.chance(0.18)) out.push(TRAIT.pets)
  one([['warm_earthy', 22], ['modern_minimal', 20], ['bold_colour', 12], ['classic_traditional', 14], ['soft_scandi', 12], ['luxe_contemporary', 12], ['industrial_edge', 8]])
  one([['strict_budget', 30], ['value_seeker', 26], ['quality_first', 16], ['emi_planner', 16], ['resale_minded', 12]])
  one([['decisive', 22], ['consults_family', 28], ['researcher', 22], ['delegator', 12], ['detail_checker', 16]])
  const concerns = [['delay_anxiety', 28], ['hidden_cost', 20], ['finish_quality', 20], ['dust_mess', 12], ['warranty_service', 8], ['design_regret', 12]]
  one(concerns)
  if (r.chance(0.4)) { const c2 = r.weighted(concerns.map(([id, w]) => [TRAIT[id], w])); if (!out.includes(c2)) out.push(c2) }
  for (const t of r.sample(byGroup('lifestyle'), r.chance(0.45) ? 2 : 1)) out.push(t)
  out.push(r.pick(byGroup('comms')))
  return out
}

function staffNames(c, kind, r) {
  const k = KINDS[kind]
  const who = []
  for (const role of k.by) {
    if (role === 'assistant') who.push({ role, name: 'HomeLane assistant', id: null })
    else {
      const id = role === 'sales_champ' ? c.team.sales : role === 'designer' ? c.team.designer : c.team.pm
      if (id) who.push({ role, name: PERSON[id].name, id })
    }
  }
  if (!who.length) who.push({ role: 'sales_champ', name: PERSON[c.team.sales].name, id: c.team.sales })
  return who
}
const roleWord = { sales_champ: 'sales champ', designer: 'designer', project_manager: 'project manager', assistant: 'assistant' }

function bodyLines(kind, ctx, r, c) {
  const L = []
  const us = (t) => L.push({ side: 'team', text: fill(t, ctx) })
  const cu = (t) => L.push({ side: 'customer', text: fill(t, ctx) })
  switch (kind) {
    case 'first_call': us('You mentioned a {config} in {locality}, with a budget around {budget}. Is that still right?'); cu('Yes, around {budget}, give or take.'); break
    case 'studio_visit': us('We looked at kitchen layouts and wardrobe finishes. Which of these felt closest to what you pictured?'); cu('The second kitchen, and the wardrobe with the lower drawers.'); break
    case 'design_session': us(`This is version ${ctx.v} of the design: kitchen, wardrobes and the living wall. The running total is ${ctx.price}.`); cu(r.pick(['Can we see the kitchen from the entrance too?', 'The wardrobe looks good. What about the storage over the bed?'])); break
    case 'quote_call': us(`The quote for the full scope is ${ctx.price}. It does not include electrical work or the false ceiling.`); cu(r.pick(['That is higher than I expected.', 'Okay. What exactly is in the number?', 'Fine, we were ready for around this.'])); break
    case 'booking': us('The booking amount is ten percent of the order. The next payment falls due at design sign-off.'); cu('Okay, please send the payment link.'); break
    case 'handoff_call': us('Your handover target is the date in your plan. I will confirm it once the factory slot is fixed.'); cu('Please do. That date matters to us.'); break
    case 'measurement': us('We are taking final measurements room by room. The kitchen wall is 2 mm off from the drawing, which is within tolerance.'); cu('Please update the drawing so I can check it.'); break
    case 'check_in': us(r.pick(['Production is on track. Your kitchen boards were cut this week.', 'One board lot is two days late; the delivery date holds for now.', 'The wardrobes are with the factory. Nothing needs your decision right now.'])); cu(r.pick(['Thanks for telling us.', 'Okay. Please keep us posted.'])); break
    case 'delivery_call': us('The materials are ready to ship. Which day should we deliver?'); cu('Weekday morning is best.'); break
    case 'inspection': us('We found two snags: a gap on a wardrobe edge and a loose hinge in the kitchen.'); cu('Please fix both before handover.'); break
    case 'handover': us('Here are the keys, the warranty papers and the service number.'); cu('Thank you. It looks even better than I imagined.'); break
    default: break
  }
  return L
}

/** One customer, from their traits and stage to every conversation, episode and persona. */
function makeCustomer(r, n, o) {
  const asOfMs = o.asOfMs
  const stage = o.stage
  const city = r.weighted(CITY_WEIGHTS)
  const [config, , , [lo, hi]] = r.weighted(CONFIGS.map((x) => [x, x[1]]))
  const budgetLakh = r.int(lo, hi)
  const id = `Ben-T-3031${String(n).padStart(6, '0')}`
  const age = o.carry ? r.int(o.minAge, o.minAge + 50) : Math.min(29, Math.max(MIN_AGE[stage] + r.int(0, 3), r.int(MIN_AGE[stage], 29)))
  const createdMs = asOfMs - age * DAY + r.int(4, 12) * 3600e3
  const traits = pickTraits(r)
  const hh = traits.find((t) => t.group === 'household')
  const childAge = hh.id === 'young_family' ? r.int(3, 9) : null
  const elder = ELDERS[r.int(0, ELDERS.length - 1)]
  const leaseMs = asOfMs + r.int(40, 95) * DAY
  const ctx = {
    age: childAge, aAge: childAge ? `${childAge === 8 ? 'an' : 'a'} ${childAge}-year-old` : '', elder: elder.elder, Elder: cap(elder.elder), budget: money(budgetLakh), config, city,
    locality: r.pick(LOCALITIES[city]), lease: new Date(leaseMs).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' }),
  }
  const team = { sales: r.pick(byCity('sales_champ', city)).id, designer: null, pm: null }
  if (sIdx(stage) >= sIdx('visited')) team.designer = r.pick(byCity('designer', city)).id
  if (sIdx(stage) >= sIdx('booked')) team.pm = r.pick(byCity('project_manager', city)).id
  const language = r.pick(LANGUAGES[city]), source = r.weighted(LEAD_SOURCES)
  const c = {
    id, city, config, budgetLakh, createdAt: new Date(createdMs).toISOString(), stage, team,
    contact: { phone: `+91 90000 ${String(r.int(0, 99999)).padStart(5, '0')}` },
  }
  // the conversations this stage has had, in order; a few first-call customers already have a visit chat booked
  const kinds = [...STAGE_CONVOS[stage]]
  if (stage === 'first_call' && r.chance(0.1)) kinds.push('confirm')
  if (stage === 'first_call' && !kinds.includes('confirm')) { /* two conversations: not enough for a persona yet */ }
  const nConv = kinds.length
  const span = Math.max(0.5, age - 0.3)
  const times = []
  let prev = createdMs
  for (let i = 0; i < nConv; i++) {
    const frac = nConv === 1 ? 0 : (i + r.next() * 0.55) / nConv
    let t = createdMs + frac * span * DAY
    const sameDay = i > 0 && ymd(t) === ymd(prev)
    t = ymd(t) === ymd(createdMs) && i === 0 ? createdMs : Date.parse(ymd(t) + 'T00:00:00Z') + (sameDay ? 3 : 0) * 3600e3 + r.int(4, 12) * 3600e3
    if (t <= prev) t = prev + r.int(2, 6) * 3600e3
    if (t > asOfMs - 3600e3) t = Math.min(asOfMs - 3600e3, prev + 3600e3)
    times.push(t)
    prev = t
  }
  // when each trait first shows, and how often it comes up again
  const when = traits.map((t) => {
    const choices = (REVEAL_AT[t.group] || []).map((k) => kinds.indexOf(k)).filter((i) => i >= 0)
    const first = choices.length ? choices[0] : -1
    return { t, first, repeats: new Set() }
  })
  for (const w of when) {
    if (w.first < 0) continue
    for (let i = w.first + 1; i < nConv; i++) {
      if (['enquiry', 'confirm', 'handoff_call', 'delivery_call'].includes(kinds[i])) continue
      if (r.chance(w.t.group === 'concern' ? 0.4 : w.t.group === 'money' ? 0.3 : 0.18) && w.repeats.size < 2) w.repeats.add(i)
    }
  }
  const convos = [], episodes = []
  let brokenBefore = false, v = 0
  for (let i = 0; i < nConv; i++) {
    const kind = kinds[i], K = KINDS[kind], at = new Date(times[i]).toISOString()
    const channel = r.weighted(K.channels)
    const staff = staffNames(c, kind, r)
    const lead = staff[0]
    if (kind === 'design_session') v++
    const priceLakh = budgetLakh * (0.92 + 0.02 * v + r.next() * 0.16)
    const cx = { ...ctx, sales: PERSON[c.team.sales].name, pm: c.team.pm ? PERSON[c.team.pm].name : '', designer: c.team.designer ? PERSON[c.team.designer].name : '', v, price: money(Math.round(priceLakh * 10) / 10) }
    const mentions = when.filter((w) => w.first === i || w.repeats.has(i)).slice(0, 3)
    // transcript
    const chat = ['whatsapp', 'app', 'bot'].includes(channel)
    const lines = []
    const team = (text) => lines.push({ side: lead.role === 'assistant' ? 'assistant' : 'team', who: lead.name, text: fill(text, cx) })
    const cust = (text) => lines.push({ side: 'customer', who: 'Customer', text: fill(text, cx) })
    team(r.pick(K.opener))
    if (kind === 'enquiry') { cust(`We are looking at interiors for a ${config} in ${cx.locality}, ${source === 'Referral' ? 'a friend recommended you' : 'we saw your estimate'}.`) }
    for (const x of bodyLines(kind, cx, r, c)) lines.push({ side: x.side === 'team' ? (lead.role === 'assistant' ? 'assistant' : 'team') : 'customer', who: x.side === 'team' ? lead.name : 'Customer', text: x.text })
    const acks = r.sample(ACKS, ACKS.length)
    for (const w of mentions) {
      cust(fill(r.pick(w.t.said), cx))
      if (!chat || r.chance(0.6)) team(acks.pop())
    }
    team(r.pick(K.close))
    if (!mentions.length) cust(r.pick(GENERIC_CUSTOMER))
    const minutes = chat ? null : { first_call: r.int(8, 18), studio_visit: r.int(60, 110), design_session: r.int(25, 55), quote_call: r.int(10, 22), booking: r.int(12, 25), handoff_call: r.int(6, 12), measurement: r.int(45, 90), check_in: r.int(4, 10), delivery_call: r.int(5, 9), inspection: r.int(60, 90), handover: r.int(30, 45) }[kind] || null
    // mood
    const worryNow = mentions.some((w) => w.t.group === 'concern' || w.t.id === 'strict_budget')
    let mood = r.weighted([['calm', 25], ['engaged', 42], ['delighted', 8], ['anxious', worryNow ? 18 : 9], ['frustrated', brokenBefore ? 26 : 4]])
    if (kind === 'handover') mood = r.chance(0.7) ? 'delighted' : 'engaged'
    if (kind === 'enquiry') mood = r.pick(['calm', 'engaged', 'engaged'])
    const eid = `${id}-c${String(i + 1).padStart(2, '0')}`
    const withNames = staff.map((s) => `${s.name} (${roleWord[s.role]})`)
    if (!chat && ['joint_family', 'newlyweds'].includes(hh.id) && ['studio_visit', 'design_session', 'inspection', 'handover'].includes(kind)) withNames.push('the family')
    convos.push({ eid, at, title: K.title, channel, minutes, with: withNames, mood, lines })
    // the episode: what this conversation adds to the customer's memory
    const first = mentions.filter((w) => w.first === i), again = mentions.filter((w) => w.first !== i)
    const facts = [], wants = [], worries = []
    if (kind === 'first_call') facts.push(`${config} in ${cx.locality}, ${city}; budget about ${cx.budget}`)
    for (const w of first) { if (w.t.fact) facts.push(fill(w.t.fact, cx)); wants.push(...w.t.wants.map((x) => fill(x, cx))); worries.push(...w.t.worries.map((x) => fill(x, cx))) }
    const sumBits = [`${cap(roleWord[lead.role])} ${lead.role === 'assistant' ? 'chat' : lead.name} ${chat ? 'on ' + ({ whatsapp: 'WhatsApp', app: 'the HomeLane app', bot: 'the website chat' }[channel]) : ({ call: 'by call', video: 'by video call', in_person: 'in person' }[channel])}${minutes ? `, ${minutes} min` : ''}.`]
    if (kind === 'first_call') sumBits.push(`Qualifying call: ${config} in ${cx.locality}, budget about ${cx.budget}.`)
    if (kind === 'quote_call' || kind === 'design_session') sumBits.push(`Running total ${cx.price} against a ${cx.budget} brief.`)
    for (const w of first) sumBits.push(w.t.fact ? `${fill(w.t.fact, cx)}.` : `${w.t.label}.`)
    for (const w of again) sumBits.push(`Raised again: ${lower1(fill((w.t.worries[0] || w.t.wants[0] || w.t.label), cx))}.`)
    sumBits.push(`Agreed: ${lower1(K.decided[0])}.`)
    const promises = []
    const due = (days) => ymd(times[i] + days * DAY)
    const mk = (what, by) => {
      const dueMs = Date.parse(by + 'T12:00:00Z')
      let kept = null, keptNote = null
      if (dueMs < asOfMs) { const x = r.next(); if (x < 0.85) { kept = true; keptNote = r.pick(KEPT_NOTES) } else if (x < 0.96) { kept = false; keptNote = r.pick(BROKEN_NOTES) } }
      promises.push({ what, name: lead.name, by, kept, keptNote })
      return kept === false
    }
    let broke = false
    if (kind !== 'enquiry' || r.chance(0.5)) broke = mk(r.pick(K.promise), due(r.int(1, 4))) || broke
    for (const w of first) if (PROMISE_FOR[w.t.id] && !['enquiry'].includes(kind) && r.chance(0.55)) broke = mk(PROMISE_FOR[w.t.id], due(r.int(2, 6))) || broke
    brokenBefore = brokenBefore || broke
    const aboutPeople = []
    if (lead.role !== 'assistant' && r.chance(0.12)) {
      const bad = (brokenBefore && r.chance(0.6))
      aboutPeople.push({ role: lead.role, name: lead.name, said: r.pick(bad ? COMPLAINT : PRAISE), tone: bad ? 'complaint' : 'praise' })
    }
    const epiWord = first[0] ? `: ${fill(first[0].t.epi, cx)}` : again[0] ? `: ${fill(again[0].t.epi, cx)}, again` : ''
    episodes.push({
      eid: `${id}-ep${String(i + 1).padStart(2, '0')}`, when: at, channel, title: `${K.title}${epiWord}`, with: withNames, summary: sumBits.join(' '),
      customerSaid: mentions.map((w) => lines.find((l) => l.side === 'customer' && w.t.said.some((x) => fill(x, cx) === l.text))).filter(Boolean).map((l) => l.text).slice(0, 2),
      wants, worries, facts, decided: [K.decided[0]], promises, aboutPeople, mood,
    })
  }
  // the persona: only for the customers who have shown intent, built from what was actually said
  const deep = nConv >= 3 || sIdx(stage) >= sIdx('visited')
  c.level = deep ? 'deep' : 'basic'
  if (deep) {
    const seen = when.filter((w) => w.first >= 0)
    const known = (g) => seen.filter((w) => w.t.group === g).map((w) => w.t)
    const house = known('household')[0], style = known('style')[0], mon = known('money')[0], conc = known('concern'), dec = known('decision')[0]
    const verbs = [style && fill(style.head, ctx), mon && fill(mon.head, ctx), conc[0] && fill(conc[0].head, ctx)].filter(Boolean)
    const hhPhrase = house ? cap(fill(house.head, ctx)) : 'A household in the first stage of planning'
    const joinWords = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`)
    const addons = known('addon')
    const hhFacts = [house, ...addons].filter(Boolean).map((t, i) => (i ? lower1(fill(t.fact, ctx)) : fill(t.fact, ctx)))
    const mustHave = [...new Set(seen.filter((w) => ['household', 'addon', 'lifestyle', 'style'].includes(w.t.group)).flatMap((w) => w.t.wants.map((x) => fill(x, ctx))))].slice(0, 6)
    const tips = [dec, ...conc, house, ...known('comms'), mon].filter((t) => t && t.tip).map((t) => fill(t.tip, ctx))
    const watch = [...seen.filter((w) => w.t.watch).map((w) => fill(w.t.watch, ctx))]
    const comm = known('comms')[0]
    c.persona = {
      headline: `${hhPhrase}.${verbs.length ? ` They ${joinWords(verbs)}.` : ''}`,
      household: hhFacts.join('; '), budget: mon && mon.id === 'strict_budget' ? `Firm ceiling of ${ctx.budget}, all in` : `About ${ctx.budget}`,
      style: style ? fill(style.fact, ctx) : null, mustHave, avoid: [...new Set([...(style ? style.avoid : []), ...seen.flatMap((w) => w.t.avoid || [])])].slice(0, 5),
      howToTalk: [...new Set(tips)].slice(0, 4), watchFor: [...new Set(watch)].slice(0, 3),
      reach: comm ? `${comm.channel}, ${language}` : language, updatedAt: episodes[nConv - 1].when,
      tags: seen.map((w) => ({ label: w.t.label, group: w.t.group })),
    }
  } else c.persona = null
  c.convos = convos
  c.episodes = episodes
  return c
}

/** Journey 10 from Homebook: the real shape and depth, one customer. Its team are the three who work it there. */
function anchorCustomer(seedFile) {
  const d = JSON.parse(readFileSync(seedFile, 'utf8'))
  const ROLE = { customer: 'Customer', assistant: 'HomeLane assistant', sales_champ: 'sales champ', designer_1: 'designer', project_manager: 'project manager', design_manager: 'design manager', inside_sales: 'inside sales' }
  const who = (m) => (m.speakerRole === 'customer' ? (m.speaker || 'Customer') : m.speakerRole === 'assistant' ? 'HomeLane assistant' : `${m.name ? m.name + ', ' : ''}${ROLE[m.speakerRole] || m.speakerRole}`)
  const side = (m) => (m.speakerRole === 'customer' ? 'customer' : m.speakerRole === 'assistant' ? 'assistant' : 'team')
  const CH = { whatsapp: 'whatsapp', customer_page: 'app' }
  const KIND_TITLE = { first_call: 'First call', confirm_call: 'Confirmation call', ec_visit: 'Studio visit', design_session: 'Design session', alignment: 'Design alignment', payment_call: 'Payment call', scheduling_call: 'Scheduling call', measurement: 'Site measurement', masking: 'Site masking', sign_off: 'Design sign-off', intro_call: 'Project manager introduction', check_in: 'Project check-in', delivery_date_call: 'Delivery date call', site_visit: 'Site visit', inspection_call: 'Inspection call', inspection: 'Pre-handover inspection', snag_call: 'Snag call', handover: 'Handover' }
  const convos = []
  const recorded = []
  for (const t of d.transcripts) { recorded.push(t); convos.push({ eid: t.eid, at: t.at, title: KIND_TITLE[t.kind] || t.kind, channel: t.mode, minutes: t.durationMin || null, with: (t.participants || []).map((p) => ROLE[p] || p.replace(/_/g, ' ')), mood: t.mood || null, lines: [{ side: 'customer', who: 'Customer', text: t.excerpt }] }) }
  const threads = new Map()
  for (const m of d.messages) {
    const key = `${m.at.slice(0, 10)}|${m.channel}`
    if (!threads.has(key)) threads.set(key, { eid: `${m.eid}-thread`, at: m.at, title: m.about || 'Chat', channel: CH[m.channel] || m.channel, minutes: null, with: [], mood: null, lines: [] })
    const th = threads.get(key)
    th.lines.push({ side: side(m), who: who(m), text: m.text })
    if (m.about && th.title === 'Chat') th.title = m.about
  }
  for (const th of threads.values()) { th.with = [...new Set(th.lines.filter((l) => l.side !== 'customer').map((l) => l.who))].slice(0, 3); convos.push(th) }
  for (const k of d.contacts) if (k.summary && !recorded.some((t) => Math.abs(Date.parse(t.at) - Date.parse(k.at)) < 3 * 3600e3)) convos.push({ eid: k.eid, at: k.at, title: `Call, ${(k.purpose || 'follow-up').replace(/_/g, ' ')}`, channel: 'call', minutes: null, with: [ROLE[k.byRole] || k.byRole], mood: k.mood, lines: [{ side: 'team', who: ROLE[k.byRole] || 'team', text: k.summary }] })
  convos.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  const episodes = d.episodes.map((e) => ({ eid: e.eid, when: e.when || e.at, channel: e.channel, title: e.title, with: e.with || [], summary: e.summary, customerSaid: e.customerSaid || [], wants: e.wants || [], worries: e.worries || [], facts: e.facts || [], decided: e.decided || [], promises: (e.promises || []).map((p) => ({ what: p.what, name: p.name, by: p.by, kept: p.kept == null ? null : p.kept, keptNote: p.keptNote || null })), aboutPeople: e.aboutPeople || [], mood: e.mood || null })).sort((a, b) => Date.parse(a.when) - Date.parse(b.when))
  const p = d.persona
  const persona = {
    headline: 'A working couple with a daughter (7) and his mother (72, walks with a stick). They want a warm, earthy home with one deep colour, hold a budget of about ₹15L, and must move in before the lease ends on 31 October.',
    household: p.household, budget: p.budget, style: p.style, mustHave: p.mustHave || [], avoid: [...(p.avoid || []), ...(p.disliked || [])].slice(0, 5),
    howToTalk: ['Talk about direction, not only today\'s number: budget creep from fifteen to seventeen lakh is their fear', 'Include his mother in anything she will use: her room, the route to the bathroom', 'Put dates in writing; the lease ends 31 October'],
    watchFor: ['Budget creep: every upsell reopens the conversation', 'A slipped handover date, with the lease ending 31 October', 'Everything "like a hospital": the all-white studio kitchen put them off'],
    reach: 'WhatsApp, English', updatedAt: episodes[episodes.length - 1].when,
    tags: [{ label: 'Joint family', group: 'household' }, { label: 'Firm budget', group: 'money' }, { label: 'Warm and earthy', group: 'style' }, { label: 'Worried about delays', group: 'concern' }, { label: 'Elder with limited mobility', group: 'addon' }, { label: 'Works from home', group: 'lifestyle' }],
  }
  return {
    id: 'Ben-T-3020000010', city: d.site.city, config: d.site.config, budgetLakh: 15, createdAt: new Date(d.lead.enquiryAt + 'T09:00:00Z').toISOString(), stage: 'handed_over',
    team: { sales: 'sc-01', designer: 'ds-01', pm: 'pm-01' }, contact: { phone: '+91 90000 00010' }, level: 'deep', persona, convos, episodes, anchor: 'Copied from Homebook, journey 10',
  }
}

export function buildStore({ n = 2400, carry = 60, seed = 7, asOf } = {}) {
  asOf = asOf || ymd(Date.now())
  const asOfMs = Date.parse(asOf + 'T12:00:00Z')
  const r = rng(seed)
  const customers = []
  let k = 1
  for (let i = 0; i < n; i++) customers.push(makeCustomer(r, k++, { stage: r.weighted(NEW_STAGES), asOfMs }))
  for (let i = 0; i < carry; i++) {
    const stage = r.weighted([['booked', 20], ['production', 40], ['handed_over', 40]])
    customers.push(makeCustomer(r, k++, { stage, asOfMs, carry: true, minAge: stage === 'booked' ? 35 : stage === 'production' ? 55 : 100 }))
  }
  const seedFile = path.join(here, '..', 'seed', 'homebook-j10.json')
  if (existsSync(seedFile)) customers.push(anchorCustomer(seedFile))
  // newest first inside the store; the lists sort their own way
  const store = { asOf, generatedAt: new Date().toISOString(), seed, customers }
  return store
}

export function summary(store) {
  const by = {}
  for (const c of store.customers) by[c.stage] = (by[c.stage] || 0) + 1
  const deep = store.customers.filter((c) => c.level === 'deep').length
  const convs = store.customers.reduce((a, c) => a + c.convos.length, 0)
  const eps = store.customers.reduce((a, c) => a + c.episodes.length, 0)
  return { customers: store.customers.length, deep, basic: store.customers.length - deep, conversations: convs, episodes: eps, byStage: by }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d }
  const t0 = Date.now()
  const store = buildStore({ n: Number(arg('n', 2400)), carry: Number(arg('carry', 60)), seed: Number(arg('seed', 7)), asOf: arg('asof') })
  mkdirSync(DATA_DIR, { recursive: true })
  writeFileSync(STORE_FILE, JSON.stringify(store))
  const s = summary(store)
  // a quick look at the book
  const m = memoryOf(store.customers[0].episodes, store.asOf)
  console.log(`${STORE_FILE}\n  ${s.customers} customers (${s.deep} deep, ${s.basic} basic), ${s.conversations} conversations, ${s.episodes} episodes, as of ${store.asOf}, ${Date.now() - t0} ms`)
  console.log('  by stage', JSON.stringify(s.byStage), '| first customer promises', m.promises.length)
}
