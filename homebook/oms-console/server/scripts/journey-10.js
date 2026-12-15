// Journey 10: Ben-T-3020000010, one home's every conversation, lead to handover (PD, 16 Oct 2026). The story is
// scripts/fixtures/files/ben-t-3020000010/STORY.md: a finished home on real dates (lead Wed 24 Jun, handover Sat 10 Oct).
//   - the backbone (tasks, the team, factory, services, site visits, delivery, BOM, handover) is the story compiler's
//     (src/data/stories.js), moved onto the real calendar as the rest of the sandbox was on 16 Oct 2026 (+34 days);
//   - SpaceCraft's four design versions and quotes are its design engine's (designs.json), Timeline plans it from the
//     booked quote, and payments are the story's (10% booking, to 20% at masking, to 60% at R2P, balance before dispatch);
//   - every conversation comes from the fixture: recorded calls and visits with their whole transcripts
//     (conversations/*.json, transcripts/*.txt), app and WhatsApp chats with the HomeLane assistant and the team
//     (log/*.json), and one remembered episode per conversation (episodes/*.json, as memory.episode) for the customer's
//     episodic memory and the team's performance cards.
//   node scripts/journey-10.js           write it to the sandbox (ROSTER_LEDGER, default http://127.0.0.1:5280)
//   node scripts/journey-10.js --check   say what it would write, and write nothing
// After loading, it runs journey-10-site.js: the partner firms' side of the site work and the PM's checks (16 Oct 2026).
// A home already on the ledger is left alone: take it back with npm run journey -- reset 10 --to <save point>.
import { createRequire } from 'node:module'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { compileStory } from '../../src/data/stories.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const PROTOS = path.join(here, '..', '..', '..', '..')
const SC = path.join(PROTOS, 'SpaceCraft Alterego', 'prototype-3')
const TL = path.join(PROTOS, 'Timeline Alterego', 'server')
const FIX = path.join(here, 'fixtures', 'files', 'ben-t-3020000010')
const URL = process.env.ROSTER_LEDGER || 'http://127.0.0.1:5280'
const CHECK = process.argv.includes('--check')

const ID = 'Ben-T-3020000010'
const K = 47 // the story compiler's seed for this home
const SHIFT = 34 // days: the compiler's model day (12 Sep) to the real day (16 Oct), as the sandbox moved
const require = createRequire(import.meta.url)
const RosterLink = require(path.join(SC, 'js', 'roster_link.js'))
const { makePlan } = await import(path.join(TL, 'src', 'schedule', 'plan.js'))
const { planToRoster } = await import(path.join(TL, 'src', 'roster', 'map.js'))
const rulebook = JSON.parse(readFileSync(path.join(TL, 'data', 'rulebook.json'), 'utf8'))
const assumptions = JSON.parse(readFileSync(path.join(TL, 'data', 'assumptions.default.json'), 'utf8'))

const TEAM = {
  inside_sales: 'T. Iyer',
  sales_champ: 'R. Bhat',
  designer_1: 'A. Fernandes',
  design_manager: 'S. Ghosh',
  community_manager: 'P. Naidu',
  measurement_executive: 'S. Hegde',
  project_manager: 'D. Pillai',
  installation_manager: 'D. Patel',
  design_qc: 'R. Prabhu',
  planner: 'A. Nikkam',
  site_inspector: 'B. Shah',
}
const FAMILY = { customer: null, customer_husband: "Customer's husband", customer_mother_in_law: "Customer's mother-in-law", customer_daughter: "Customer's daughter" }
const FIELD = new Set(['project_manager', 'installation_manager', 'measurement_executive', 'site_inspector', 'installer', 'vendor'])
const SALES = new Set(['iron_man', 'sales_champ', 'inside_sales', 'pre_sales', 'captain', 'sales_manager'])
const ORDERWISE = new Set(['designer_1', 'designer_2', 'design_qc', 'planner', 'factory_reviewer', 'order_desk', 'community_manager', 'install_qc', 'delivery_manager', 'central_design', 'mmt', 'csr'])

// Homebook's five moods (src/model/vocab.js MOODS); the writers' words map onto them
const MOOD = (m) => ({ upset: 'frustrated', worried: 'anxious', happy: 'delighted', relieved: 'calm', excited: 'delighted' }[m] || m || 'engaged')
const readJson = (f) => JSON.parse(readFileSync(path.join(FIX, f), 'utf8'))
const readAll = (dir) => (existsSync(path.join(FIX, dir)) ? readdirSync(path.join(FIX, dir)).filter((f) => f.endsWith('.json')).sort().flatMap((f) => readJson(path.join(dir, f))) : [])
const iso = (s) => new Date(s).toISOString()
const day = (s) => new Date(new Date(s).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10) // the IST day
const ist = (d, hhmm) => iso(`${d}T${hhmm}:00+05:30`)

// ---------------------------------------------------------------- the backbone, moved onto the real calendar
const P = (pm, designer, cm, planner = 'A. Nikkam', qc = 'R. Prabhu', im = 'D. Patel', si = 'B. Shah') => ({ pm, designer, cm, planner, qc, im, si })
const sp = {
  code: ID,
  name: ID,
  city: 'Bengaluru',
  showroom: 'HomeLane HSR Layout',
  project: 'Test site',
  config: '3 BHK',
  sqft: 1498,
  homeType: 'Apartment',
  tier: 'comfort',
  value: 1153064,
  created: -114,
  booked: -82,
  team: P(TEAM.project_manager, TEAM.designer_1, TEAM.community_manager),
  sessions: 3,
  versions: 4,
  tags: ['kids', 'elder', 'wfh'],
  doneUpTo: 'handover',
  slips: [],
  snags: 2,
  nps: 9,
  archetypes: ['transit_damage'],
  mood: ['engaged', 'calm', 'anxious', 'delighted'],
}
const DAY = /^\d{4}-\d{2}-\d{2}$/,
  STAMP = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?)(Z|[+-]\d{2}:\d{2})?$/
const shiftDay = (s) => new Date(Date.parse(s + 'T00:00:00Z') + SHIFT * 864e5).toISOString().slice(0, 10)
const shiftValue = (v) => {
  if (typeof v !== 'string') return v
  if (DAY.test(v)) return shiftDay(v)
  const m = v.match(STAMP)
  return m ? shiftDay(m[1]) + 'T' + m[2] + (m[3] || '') : v
}
const walk = (v) => (Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : shiftValue(v))
// the compiler's times are the model's local day; on the real calendar they are IST
const atOf = (e) => {
  const s = shiftValue(e.at.length === 10 ? `${e.at}T09:00:00` : e.at)
  return /Z|[+-]\d{2}:\d{2}$/.test(s) ? iso(s) : iso(s + '+05:30')
}
// what this journey writes itself, from the fixture: the compiler's generic conversations, payments, snags and notes go
const OWN = new Set([
  'meeting.transcribed', 'meeting.done', 'meeting.scheduled', 'appointment.booked', 'message', 'customer.contacted', 'notification.sent',
  'commitment.heard', 'expectation.changed', 'customer.persona_updated', 'lead.contacted', 'payment.received', 'payment.link_sent',
  'milestones.set', 'snag.raised', 'snag.status', 'customer.notified', 'nps.received', 'design.version', 'quote.version', 'quote.used',
  'order.value_set', 'touch.planned', 'customer.touch_planned',
])
const story = compileStory(sp, K).events.map((e, i) => ({ ...e, _i: i, at: atOf(e), data: walk(e.data) })).sort((a, b) => a.at.localeCompare(b.at) || a._i - b._i)

// ---------------------------------------------------------------- the fixture
const designs = readJson('designs.json').versions
const conversations = readAll('conversations')
const log = readAll('log').sort((a, b) => iso(a.at).localeCompare(iso(b.at)))
const episodes = readAll('episodes')

// ---------------------------------------------------------------- the writes
const W = []
let n = 0
const eid = (tag = 'j') => `${ID}-${tag}-${String(++n).padStart(3, '0')}`
const ev = (type, at, actor, source, data, extra = {}) => {
  const e = { id: extra.id || eid(), type, at: iso(at), actor, data }
  if (extra.reason) e.reason = extra.reason
  W.push({ orderId: ID, source, event: e })
  return e
}
const core = (table, row, by, at) => W.push({ orderId: ID, core: { table, row: { ...row, at: iso(at) }, by }, _at: iso(at) })
const person = (role) => ({ kind: 'person', ref: role, name: TEAM[role] || null })
const actorRef = (a) => (typeof a === 'string' ? a.replace(/^(role|sys):/, '') : a && a.ref)
const property = { name: sp.project, config: sp.config, city: sp.city }

// SpaceCraft: the four versions, as SpaceCraft sends them
const quotes = {}
for (const d of designs) {
  const at = d.at
  ev('design.version', at, 'sys:spacecraft', 'spacecraft', RosterLink.designEvent({ version: d.version, rooms: d.rooms, note: `Design v${d.version}` }).data)
  const q = RosterLink.quoteEvent({ customerId: ID, customerName: ID, property, designer: TEAM.designer_1, version: d.version, rooms: d.rooms, budget: 1600000, totals: d.totals, createdAt: iso(at) })
  quotes[d.version] = q.data.quote
  ev('quote.version', new Date(new Date(at).getTime() + 60000), 'sys:spacecraft', 'spacecraft', q.data)
}
const value = (v) => Math.round(designs.find((d) => d.version === v).payable / 1.18)

// the backbone, routed to the apps that own each fact
const booked = story.find((e) => e.type === 'order.booked')
const BOOKED_AT = ist('2026-07-26', '10:18')
let planTasks = null
for (const e of story) {
  const t = e.type, ref = actorRef(e.actor)
  if (OWN.has(t)) continue
  if (t === 'proposal.raised' || t === 'factory.assigned') continue
  if (t === 'task.done' && e.data.taskId === 'factory_assigned') continue
  if (t === 'order.created') {
    const at = ist('2026-06-24', '20:05')
    ev(t, at, 'sys:salesforce', 'salesforce', { ...e.data, site: { ...e.data.site, sqft: sp.sqft, propertyType: 'Apartment' }, lead: { ...e.data.lead, source: 'Website', enquiryAt: '2026-06-24' } })
    ev('lead.estimate', ist('2026-06-24', '20:06'), 'sys:website', 'website', { config: '3 BHK', tier: 'comfort', sqft: 1498, rooms: ['kitchen', 'wardrobes', 'living'], wardrobes: 3, vanities: 3, range: [1300000, 1800000], budgetBand: '₹13–18L' })
    ev('appointment.booked', ist('2026-06-24', '20:08'), 'sys:website', 'website', { at: ist('2026-06-27', '11:30'), with: TEAM.sales_champ, where: sp.showroom })
    continue
  }
  if (t === 'order.booked') {
    ev(t, BOOKED_AT, e.actor || 'sys:salesforce', 'salesforce', { ...e.data, value: value(3) })
    // the tranches as this home pays them (STORY.md): 10% booking, to 20% at masking, to 60% at R2P, the balance before dispatch
    core('milestones', { schedule: [
      { id: 'booking', label: 'Booking 10%', pct: 10, tranchePct: 10, triggerTask: 'order_booked', gatesTask: null },
      { id: 'a2', label: 'At masking, to 20%', pct: 20, tranchePct: 10, triggerTask: 'site_masking', gatesTask: 'final_design_qc_uploaded' },
      { id: 'pre_production', label: 'At R2P, to 60%', pct: 60, tranchePct: 40, triggerTask: 'ready_to_produce', gatesTask: 'production_start' },
      { id: 'balance', label: 'Balance before dispatch, to 100%', pct: 100, tranchePct: 40, triggerTask: 'produced', gatesTask: 'dispatch' },
    ] }, 'orderwise', BOOKED_AT)
    // Timeline: the plan of record at booking, from the booked quote (v3)
    const plan = makePlan({ quote: quotes[3], rulebook, assumptions, moveIn: null, today: '2026-07-26', actuals: { booking: '2026-07-26' } })   // no move-in date agreed at booking: "by mid-October"
    const r = planToRoster(plan)
    planTasks = r
    ev('plan.set', new Date(new Date(BOOKED_AT).getTime() + 5 * 60000), 'sys:timeline', 'timeline', { tasks: r.tasks, by: 'timeline', quoteUuid: quotes[3].quoteUuid, tier: r.tier, window: r.window, earliestMoveIn: r.earliestMoveIn })
    continue
  }
  if (t === 'promise.made') { ev(t, e.at, e.actor, 'orderwise', { ...e.data, handover: planTasks ? planTasks.handover : e.data.handover }); continue }
  if (t === 'bom.version') { ev(t, e.at, 'sys:spacecraft', 'spacecraft', RosterLink.bomEvent({ version: e.data.version, designVersion: 4, rooms: designs[3].rooms }).data); continue }
  if (t === 'task.done' && !FIELD.has(ref)) { core('plan', { task: e.data.taskId, actual: day(e.at) }, ref || 'orderwise', e.at); continue }
  if (t === 'stakeholder.assigned') {
    const name = TEAM[e.data.role] || e.data.name
    if (e.data.group === 'sales') ev(t, e.at, 'sys:salesforce', 'salesforce', { ...e.data, name })
    else core('stakeholders', { group: e.data.group, role: e.data.role, name, replaces: e.data.replaces }, 'salesforce', e.at)
    continue
  }
  if (t === 'proposal.confirmed' || t === 'proposal.changed') {
    const persona = ref === 'hds' ? 'hds' : 'control_tower'
    W.push({ orderId: ID, source: 'planning', id: eid(), at: e.at, actionId: t === 'proposal.confirmed' ? 'confirm_proposal' : 'change_proposal', params: t === 'proposal.confirmed' ? { id: e.data.id } : { id: e.data.id, value: e.data.value, reason: e.data.reason }, actor: { persona, role: persona, name: persona === 'hds' ? 'HDS desk' : 'Control Tower' } })
    continue
  }
  if (t === 'service.ordered') { const { vendor, ...d } = e.data; ev(t, e.at, e.actor, 'orderwise', d); continue }
  if (t === 'service.scheduled' || t === 'service.started') { ev(t, e.at, 'sys:vendor', 'vendor', e.data); continue }
  if (['handover.signed', 'warranty.issued', 'handover.completed'].includes(t) || (t === 'task.done' && e.data.taskId === 'handover')) {
    const at = ist('2026-10-10', t === 'handover.completed' ? '11:55' : '11:50')
    if (t === 'task.done') core('plan', { task: 'handover', actual: '2026-10-10' }, 'project_manager', at)
    else ev(t, at, person('project_manager'), 'insitepro', e.data)
    continue
  }
  if (FIELD.has(ref)) {
    ev(t, e.at, e.actor, 'insitepro', e.data)
    // the damaged panels and missing handles, raised from site at panel level (STORY item 34)
    if (t === 'delivery.shortfall') {
      const kit = designs[3].rooms.find((r) => r.room === 'Kitchen').items.filter((i) => i.kind === 'module')
      const mbr = designs[3].rooms.find((r) => r.room === 'M. Bedroom').items.filter((i) => i.kind === 'module')
      ev('items.requested', e.at, e.actor, 'insitepro', { id: 'IR-1', type: 'defective', moduleId: kit[1].code, part: 'Shutter', qty: 10, note: 'Corners crushed in transit: 7 kitchen fronts, 3 master wardrobe shutters' })
      ev('items.requested', e.at, e.actor, 'insitepro', { id: 'IR-2', type: 'missing', moduleId: mbr[0].code, part: 'Handle', qty: 6, note: 'One packet of wardrobe handles not in the boxes' })
      if (planTasks) ev('plan.set', new Date(new Date(e.at).getTime() + 30 * 60000), 'sys:timeline', 'timeline', { tasks: planTasks.tasks, by: 'timeline', quoteUuid: quotes[3].quoteUuid, tier: planTasks.tier, window: planTasks.window, earliestMoveIn: planTasks.earliestMoveIn, replacement: { found: '2026-09-17', due: '2026-09-22', fitted: '2026-09-22' } })
    }
    continue
  }
  if (ref === 'customer' || (e.actor && e.actor.kind === 'customer')) { ev(t, e.at, e.actor, 'customer', e.data); continue }
  if (SALES.has(ref) || ref === 'salesforce') { ev(t, e.at, e.actor, 'salesforce', e.data); continue }
  if (ref === 'spacecraft') { ev(t, e.at, e.actor, 'spacecraft', e.data); continue }
  if (ref === 'sap') { ev(t, e.at, e.actor, 'sap', e.data); continue }
  if (ref === 'oms' || ref === 'rules') { ev(t, e.at, e.actor, 'roster', e.data); continue }
  if (ORDERWISE.has(ref)) { ev(t, e.at, e.actor, 'orderwise', e.data); continue }
  ev(t, e.at, e.actor, 'roster', e.data)
}
if (!booked) throw new Error('the story compiler did not book the home')

// the team the story compiler doesn't name
ev('stakeholder.assigned', ist('2026-06-25', '10:50'), 'sys:salesforce', 'salesforce', { group: 'sales', role: 'inside_sales', name: TEAM.inside_sales })
ev('stakeholder.assigned', ist('2026-06-25', '15:00'), 'sys:salesforce', 'salesforce', { group: 'sales', role: 'sales_champ', name: TEAM.sales_champ })
core('stakeholders', { group: 'design', role: 'design_manager', name: TEAM.design_manager }, 'salesforce', ist('2026-07-26', '10:30'))
core('stakeholders', { group: 'design', role: 'measurement_executive', name: TEAM.measurement_executive }, 'salesforce', ist('2026-07-27', '12:30'))

// quotes used, the final value
ev('quote.used', ist('2026-07-22', '19:40'), person('sales_champ'), 'salesforce', { version: 3, note: 'The design agreed on Sat 18 Jul; booked on this quote' })
ev('quote.used', ist('2026-08-15', '17:00'), person('designer_1'), 'spacecraft', { version: 4, note: 'Final after measurement' })
ev('order.value_set', ist('2026-08-15', '17:05'), 'sys:spacecraft', 'spacecraft', { value: value(4), was: value(3), reason: 'Final design after measurement (v4)' })

// payments (STORY.md), as OrderWise core rows
for (const [m, link, paid, amount, method] of [
  ['booking', ist('2026-07-22', '19:42'), ist('2026-07-26', '10:18'), 116370, 'UPI'],
  ['a2', ist('2026-08-19', '11:20'), ist('2026-08-19', '11:38'), 114243, 'IMPS'],
  ['pre_production', ist('2026-08-24', '12:10'), ist('2026-08-25', '09:05'), 461225, 'IMPS'],
  ['balance', ist('2026-09-14', '10:00'), ist('2026-09-15', '07:46'), 461226, 'IMPS'],
]) {
  core('payments', { milestoneId: m, linkSentAt: day(link) }, 'order desk', link)
  core('payments', { milestoneId: m, paidAt: day(paid), amount, method }, 'payment gateway', paid)
}

// the brief the Recorder took from the first design meeting, and what the alignment added
const DS1 = conversations.find((c) => c.n === 7)
ev('customer.persona_updated', new Date(new Date(DS1 ? DS1.at : ist('2026-07-04', '11:00')).getTime() + 80 * 60000), 'sys:asr', 'recorder', {
  from: 'recorder',
  household: 'a couple, their daughter (7) and his mother (72, walks with a stick)',
  budget: 'about ₹15 lakh, ₹16 at the most',
  moveIn: 'by mid-October, before the festival season (lease ends 31 Oct)',
  style: 'warm, earthy, one deep colour; matte where hands reach; nothing all white',
  styles: { kitchen: 'ks_classic_blue', wardrobe: { '*': 'ws_w_floral_escape', 'Bedroom 2': 'ws_w_mallow_mauve', 'Bedroom 3': 'ws_w_tinge_of_earth' }, tv: 'ts_tv_rhea' },
  liked: ['Steel Blue (kitchen)', 'Honey Oak frame with Greige shutters (master wardrobes)', 'Mallow Mauve with a mirror band (their daughter’s room)', 'Natural Oak with a mirror (his mother’s room)', 'Smoked Walnut and Tangerine (TV wall)'],
  disliked: ['the all-white kitchen at the studio: "like a hospital"'],
  avoid: ['all white', 'high gloss where hands reach'],
  mustHave: ['an elder-friendly kitchen: soft-close, rounded edges, pull-outs at waist height', 'a puja unit with a jaali', 'a crockery unit'],
  meeting: DS1 ? `${ID}-m-007` : null,
})
const AL = conversations.find((c) => c.n === 11)
ev('customer.persona_updated', new Date(new Date(AL ? AL.at : ist('2026-07-18', '11:00')).getTime() + 70 * 60000), 'sys:asr', 'recorder', {
  from: 'recorder',
  mustHave: ['a study corner for her work-from-home days (a study table by the master bedroom window)'],
  meeting: AL ? `${ID}-m-011` : null,
})

// ---------------------------------------------------------------- every recorded conversation, and its transcript
const CALL_PURPOSE = { first_call: 'schedule', confirm_call: 'schedule', payment_call: 'payment', scheduling_call: 'schedule', sign_off: 'approval', intro_call: 'update', check_in: 'check_in', delivery_date_call: 'update', inspection_call: 'schedule', snag_call: 'update' }
const PRE_OB = new Set([6, 7, 11]) // the studio walkthrough, the first design meeting, the alignment: Homebook's three pre-OB sessions
const leadRole = (c) => ['inside_sales', 'sales_champ', 'design_manager', 'designer_1', 'project_manager', 'measurement_executive'].find((r) => c.participants.includes(r)) || 'designer_1'
const meetings = {}
const files = []
// a meeting is as long as its whole transcript (PD, 12 Oct 2026: about 125 words a minute in person, 140 on a call)
const wordsOf = (file) => readFileSync(path.join(FIX, 'transcripts', file), 'utf8').split(/\s+/).filter(Boolean).length
for (const c of conversations.sort((a, b) => iso(a.at).localeCompare(iso(b.at)))) {
  if (!existsSync(path.join(FIX, 'transcripts', c.file))) throw new Error(`no transcript ${c.file} for item ${c.n}`)
  c.durationMin = Math.max(3, Math.round(wordsOf(c.file) / (c.mode === 'call' ? 140 : 125)))
  const at = iso(c.at)
  const site = c.participants.some((r) => FIELD.has(r))
  const m = ev('meeting.transcribed', at, { kind: 'system', ref: 'asr', app: site ? 'insitepro' : 'recorder' }, site ? 'insitepro' : 'recorder', {
    kind: c.kind, mode: c.mode, participants: c.participants, durationMin: c.durationMin, excerpt: c.excerpt, themes: c.themes || [], mood: MOOD(c.mood),
  }, { id: `${ID}-m-${String(c.n).padStart(3, '0')}` })
  meetings[c.n] = m.id
  if (PRE_OB.has(c.n)) ev('meeting.done', new Date(new Date(at).getTime() + c.durationMin * 60000), person(leadRole(c)), 'salesforce', { kind: 'pre_ob', durationMin: c.durationMin, stage: 'Pre Ob', session: c.kind })
  if (c.mode !== 'in_person' && CALL_PURPOSE[c.kind]) {
    const ep = episodes.find((x) => x.n === c.n)
    ev('customer.contacted', new Date(new Date(at).getTime() + c.durationMin * 60000), person(leadRole(c)), c.participants.includes('project_manager') ? 'insitepro' : 'salesforce', {
      channel: c.mode === 'video' ? 'video' : 'call', direction: 'outbound', purpose: CALL_PURPOSE[c.kind], summary: ep ? ep.summary : c.excerpt, mood: MOOD(c.mood), recorded: true, meeting: m.id,
    })
  }
  files.push({ c, meeting: m })
}

// ---------------------------------------------------------------- the PM's notes to the customer, snags, the score
const notified = [['delivery_date', ist('2026-09-12', '11:25'), 'call', 'Furniture ready Monday, dispatch Tuesday, D. Pillai at site Thu 17 Sep from 9 to receive it'],
  ['install_start', ist('2026-09-16', '17:05'), 'message', 'Installation starts Fri 18 Sep; delivery tomorrow 9 to 12'],
  ['handover_date', ist('2026-10-02', '18:40'), 'call', 'Snags done by Mon 5 Oct; handover Sat 10 Oct at 11:00; the family moves on Tue 13 Oct']]
for (const [milestone, at, channel, note] of notified) ev('customer.notified', at, person('project_manager'), 'insitepro', { milestone, channel, note })
const mbrUnits = designs[3].rooms.find((r) => r.room === 'M. Bedroom').items.filter((i) => i.kind === 'module')
ev('snag.raised', ist('2026-10-01', '11:40'), person('project_manager'), 'insitepro', { snagId: 'S1', module: mbrUnits[0] ? mbrUnits[0].code : 'M02', product: 'Handle', type: 'Not installed', room: 'M. Bedroom', note: 'One wardrobe drawer has no handle (found at the customer’s inspection)' })
ev('snag.raised', ist('2026-10-01', '11:45'), person('project_manager'), 'insitepro', { snagId: 'S2', module: 'M03', product: 'Skirting', type: 'Marks', room: 'M. Bedroom', note: 'Marks on the skirting under the wardrobe' })
ev('snag.status', ist('2026-10-01', '12:00'), person('project_manager'), 'insitepro', { snagIds: ['S1', 'S2'], status: 'open', approval: 'sent' })
ev('snag.status', ist('2026-10-03', '16:10'), person('project_manager'), 'insitepro', { snagId: 'S1', status: 'closed', approval: 'approved' })
ev('snag.status', ist('2026-10-03', '16:20'), person('project_manager'), 'insitepro', { snagId: 'S2', status: 'closed', approval: 'approved' })
const npsMsg = [...log].reverse().find((m) => m.from === 'customer' && /\b9\b/.test(m.text || ''))
ev('nps.received', ist('2026-10-13', '19:30'), 'customer', 'customer', { score: 9, comment: npsMsg ? npsMsg.text : 'The blue kitchen is exactly what we saw that first Saturday; the team called before we had to.' })

// ---------------------------------------------------------------- every chat message: the app, WhatsApp, the assistant
let lastCustomer = null
const msgIds = []
for (const m of log) {
  const role = m.from === 'assistant' ? 'assistant' : FAMILY[m.from] !== undefined ? 'customer' : m.from
  const actor = m.from === 'assistant' ? { kind: 'system', ref: 'assistant' } : FAMILY[m.from] !== undefined ? { kind: 'customer', ref: 'customer', ...(FAMILY[m.from] ? { name: FAMILY[m.from] } : {}) } : person(m.from)
  const data = { speakerRole: role, text: m.text, channel: m.channel === 'whatsapp' ? 'whatsapp' : 'customer_page' }
  if (FAMILY[m.from]) data.speaker = FAMILY[m.from]
  if (m.cards && m.cards.length) data.cards = m.cards
  if (m.attachments && m.attachments.length) data.attachments = m.attachments
  if (m.about) data.about = m.about
  if (m.from === 'assistant') { data.replyTo = lastCustomer; if (m.handoff) data.handoff = { role: m.handoff.role, name: m.handoff.name || TEAM[m.handoff.role] || null, with: null } }
  else if (m.handoff) data.handoff = { role: m.handoff.role, name: m.handoff.name || TEAM[m.handoff.role] || null, with: null }
  const e = ev('message', m.at, actor, actor.kind === 'person' ? 'roster' : actor.kind === 'customer' ? 'customer' : 'roster', data, { id: `${ID}-chat-${String(msgIds.length + 1).padStart(3, '0')}` })
  if (role === 'customer') lastCustomer = e.id
  msgIds.push({ id: e.id, at: e.at })
}

// ---------------------------------------------------------------- the customer's episodic memory
for (const ep of episodes.sort((a, b) => iso(a.at).localeCompare(iso(b.at)))) {
  const near = msgIds.find((x) => x.at >= iso(ep.at)) || null
  const source = meetings[ep.n] ? { type: 'meeting', eid: meetings[ep.n] } : near ? { type: 'message', eid: near.id } : null
  const { n: story, ...rest } = ep
  rest.mood = MOOD(rest.mood)
  ev('memory.episode', new Date(new Date(ep.at).getTime() + 2 * 3600e3), { kind: 'system', ref: 'memory' }, 'roster', { ...rest, story, source }, { id: `${ID}-ep-${String(ep.n).padStart(3, '0')}` })
}

// ---------------------------------------------------------------- write
// nothing before the lead: what the compiler dates on the lead's morning lands just after the website lead
const CREATED = (W.find((w) => w.event && w.event.type === 'order.created') || {}).event.at
for (const w of W) {
  if (w.event && w.event.type !== 'order.created' && w.event.at < CREATED) w.event.at = new Date(new Date(CREATED).getTime() + 60000).toISOString()
  if (w.core && w._at < CREATED) { w._at = new Date(new Date(CREATED).getTime() + 60000).toISOString(); w.core.row.at = w._at }
  if (w.actionId && w.at < CREATED) w.at = new Date(new Date(CREATED).getTime() + 60000).toISOString()
}
W.sort((a, b) => String(a.event ? a.event.at : a.core ? a._at : a.at).localeCompare(String(b.event ? b.event.at : b.core ? b._at : b.at)))
const today = new Date().toISOString().slice(0, 10)
const future = W.filter((w) => (w.event ? w.event.at : w.core ? w._at : w.at) > `${today}T23:59:59`)
const counts = {}
for (const w of W) { const k = w.event ? w.event.type : w.core ? `core:${w.core.table}` : `action:${w.actionId}`; counts[k] = (counts[k] || 0) + 1 }
console.log(`${ID}: ${W.length} writes, ${files.length} transcripts, ${log.length} chat messages, ${episodes.length} episodes${future.length ? `, ${future.length} dated after today` : ''}`)
if (CHECK) {
  console.log(Object.entries(counts).sort().map(([k, v]) => `  ${k} ${v}`).join('\n'))
  if (planTasks) console.log(`  Timeline: tier ${planTasks.tier}, handover ${planTasks.handover}`)
  process.exit(0)
}
const health = await fetch(`${URL}/api/health`).then((r) => r.json()).catch(() => null)
if (!health) { console.log(`Homebook is not answering at ${URL}. Start the sandbox: npm run up -- sandbox`); process.exit(1) }
const existing = await fetch(`${URL}/api/events/live?orderId=${encodeURIComponent(ID)}`).then((r) => r.json())
if (existing.events.length) { console.log(`${ID} is already on the ledger (${existing.events.length} events): left alone. Take it back with npm run journey -- reset 10 --to <save point>.`); process.exit(0) }
const r = await fetch(`${URL}/api/import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: W.map(({ _at, ...w }) => w) }) }).then((x) => x.json())
console.log(`${ID}: ${r.ok} written, ${r.duplicate} duplicate, ${r.refused.length} refused`)
for (const x of r.refused.slice(0, 10)) console.log(`   refused ${x.type}: ${x.reason}`)

// the transcripts, filed against their meetings as the Recorder and InsitePro file them (scripts/attach-files.js)
const TITLE = { first_call: 'First call', confirm_call: 'Visit confirmation call', ec_visit: 'Studio walkthrough', design_session: 'Design session', alignment: 'Alignment session', payment_call: 'Payment call', scheduling_call: 'Scheduling call', measurement: 'Site measurement', masking: 'Masking', sign_off: 'Design sign-off call', intro_call: 'Introduction call', check_in: 'Check-in', delivery_date_call: 'Delivery date call', site_visit: 'Customer at site', inspection_call: 'Inspection call', inspection: 'Customer inspection', snag_call: 'Snag call', handover: 'Handover' }
const ROLE = { customer: 'the customer', customer_husband: 'her husband', customer_mother_in_law: 'his mother', customer_daughter: 'their daughter', inside_sales: 'inside sales', sales_champ: 'the sales champ', designer_1: 'the designer', design_manager: 'the design manager', project_manager: 'the project manager', installation_manager: 'the installation manager', measurement_executive: 'the measurement executive', installer: 'the carpenter', vendor: 'the countertop vendor' }
const MODE = { call: 'phone call', in_person: 'in person', video: 'video call' }
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const longDay = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' })
let filed = 0
for (const { c, meeting } of files) {
  const text = readFileSync(path.join(FIX, 'transcripts', c.file), 'utf8')
  const turns = text.split(/\n\s*\n/).map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const words = turns.map((t) => t.split(' ').length), total = words.reduce((a, b) => a + b, 0)
  let pos = 0
  const lines = turns.map((t, i) => { const line = `[${mmss((pos / total) * c.durationMin * 60)}] ${t}`; pos += words[i]; return line })
  const head = [`${TITLE[c.kind] || c.kind} · ${ID}`, `${longDay(meeting.at)} · ${MODE[c.mode] || c.mode} · ${c.durationMin} minutes`, `Who: ${c.participants.map((p) => ROLE[p] || p.replace(/_/g, ' ')).join(', ')}`,
    'The whole conversation, turn by turn. Synthetic: written for the test home; no real customer.']
  const site = c.participants.some((p) => FIELD.has(p))
  const f = await fetch(`${URL}/api/files`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
    orderId: ID, name: `${ID} · ${TITLE[c.kind] || c.kind}, ${day(meeting.at)} (transcript).txt`, kind: 'transcript', mime: 'text/plain', source: site ? 'insitepro' : 'recorder',
    at: new Date(new Date(meeting.at).getTime() + 60000).toISOString(), about: { type: 'meeting', eid: meeting.id }, note: `${c.durationMin} minutes, ${total.toLocaleString('en-IN')} words`,
    data: Buffer.from(`${head.join('\n')}\n\n${lines.join('\n\n')}\n`, 'utf8').toString('base64'),
  }) }).then((x) => x.json())
  if (!f.ok) console.log(`   transcript ${c.file} refused: ${f.reason}`)
  else filed++
}
console.log(`${ID}: ${filed} of ${files.length} transcripts filed`)

// the site work as the vendor app and InsitePro write it: work orders, crews, days at the site, checks, payments
await import('./journey-10-site.js')
