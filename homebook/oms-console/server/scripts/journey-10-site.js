// Journey 10's site work as the apps write it (PD, 16 Oct 2026: "build the project manager and vendor apps into a more
// robust flow based on the entire journey"): every partner firm's side of the job on the vendor app (HomeLane Partner)
// and the PM's on InsitePro, on the story's own dates (STORY.md items 25 to 45).
//   - the three site services HDS gave out (electrical and fixtures to Sparkline Electricals, the false ceiling to
//     Gyproc Partners): accepted, the crew named, the date confirmed, each day proven from the site, done; paid on the
//     check that passed them (the rules pay the countertop and the crew themselves, server/src/rules.js);
//   - the countertop (STORY items 35 and 37: templated Thu 24 Sep, M. Ali at the site Sat 26 Sep): ordered as a site
//     service, the vendor proposed by the rules and confirmed by HDS, then the same steps; the PM checks it after the
//     customer's visit;
//   - the installation crew (R. Gowda, lead carpenter): its work order raised when production started, eleven days at
//     the site from Fri 18 Sep, the 10 crushed panels fitted on Tue 22 Sep and the 6 handles with the rest on Tue 29 Sep
//     (STORY items 34 and 36), the two snags fixed on Sat 3 Oct; the PM signs the crew off once the snags are closed;
//   - the parts raised from site followed until fitted: being remade, on their way, at the site, fitted;
//   - the ratings the PM had not given yet (fixtures, countertop).
// Idempotent: every write has a fixed id, so running it again writes nothing new.
//   node scripts/journey-10-site.js           write it to the sandbox (ROSTER_LEDGER, default http://127.0.0.1:5280)
//   node scripts/journey-10-site.js --check   say what it would write, and write nothing
// journey-10.js runs it after loading the home.
import { createLedger } from '../../src/model/ledger.js'
import { deriveOrder } from '../../src/model/derive.js'
import { proposeInstaller, workOrdersFor } from '../../src/model/workorders.js'

const URL = process.env.ROSTER_LEDGER || 'http://127.0.0.1:5280'
const CHECK = process.argv.includes('--check')
const ID = 'Ben-T-3020000010'
const ist = (d, hhmm) => new Date(`${d}T${hhmm}:00+05:30`).toISOString()
const PM = { kind: 'person', ref: 'project_manager', name: 'D. Pillai' }
const PLANNER = { kind: 'person', ref: 'planner', name: 'A. Nikkam' }
const SITE = { lat: 0, lng: 0, ok: true, distM: 54 } // as the other site visits on this home: at the site
const firm = (name) => ({ kind: 'person', ref: 'vendor', name })

const health = await fetch(`${URL}/api/health`).then((r) => r.json()).catch(() => null)
if (!health) {
  console.log(`Homebook is not answering at ${URL}. Start the sandbox: npm run up -- sandbox`)
  process.exit(1)
}
const load = async () => (await fetch(`${URL}/api/events/live?orderId=${encodeURIComponent(ID)}`).then((r) => r.json())).events
let rows = await load()
if (!rows.length) {
  console.log(`${ID} is not on the ledger: load it first with node scripts/journey-10.js`)
  process.exit(1)
}
const stateAt = (at) => {
  const L = createLedger()
  for (const e of rows) L.append({ id: e.id, at: new Date(e.at), type: e.type, actor: e.actor, data: e.data, reason: e.reason }, e.order_id)
  return deriveOrder(at ? L.asOf(ID, new Date(at)) : L.forOrder(ID), at ? new Date(at) : new Date(`${health.today}T09:00:00`))
}
const has = (id) => rows.some((e) => e.id === id)
const post = async (writes) => {
  const fresh = writes.filter((w) => !has(w.event ? w.event.id : w.id))
  if (CHECK) return { ok: fresh.length, duplicate: writes.length - fresh.length, refused: [] }
  if (!fresh.length) return { ok: 0, duplicate: writes.length, refused: [] }
  const r = await fetch(`${URL}/api/import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes: fresh }) }).then((x) => x.json())
  rows = await load()
  return { ...r, duplicate: r.duplicate + writes.length - fresh.length }
}
let n = 0
const ev = (type, at, actor, source, data, tag) => ({ orderId: ID, source, event: { id: `${ID}-site-${tag || String(++n).padStart(3, '0')}`, type, at, actor, data } })
const total = { ok: 0, duplicate: 0, refused: [] }
const add = (r) => {
  total.ok += r.ok
  total.duplicate += r.duplicate
  total.refused.push(...(r.refused || []))
}

// ---------------------------------------------------------------- 1. the countertop, ordered and given to a vendor
add(await post([ev('service.ordered', ist('2026-08-24', '09:05'), 'sys:orderwise', 'orderwise', { id: 'SVT', kind: 'countertop', label: 'Countertop, templated and fitted', when: 'with_install' }, 'svt-ordered')]))
const ctProposal = stateAt().proposals.find((p) => p.kind === 'vendor' && p.serviceId === 'SVT')
if (ctProposal && ctProposal.status === 'pending')
  add(
    await post([
      { orderId: ID, source: 'planning', id: `${ID}-site-svt-hds`, at: ist('2026-08-25', '10:05'), actionId: 'confirm_proposal', params: { id: ctProposal.id }, actor: { persona: 'hds', role: 'hds', name: 'HDS desk' } },
    ])
  )
const sv = (id) => stateAt().services.find((x) => x.id === id) || {}
const COUNTER = sv('SVT').vendor || 'Stonecraft Tops'

// ---------------------------------------------------------------- 2. the installation crew's work order, at production start
const ins = proposeInstaller(stateAt(ist('2026-08-29', '11:00')), [])
const W = []
W.push(ev('work_order.raised', ist('2026-08-29', '11:00'), { kind: 'system', ref: 'rules' }, 'rules', { ...ins, from: '2026-09-18' }, 'rule-wo-INS'))
// the rules' own id for it, so they never raise a second one
W[W.length - 1].event.id = `${ID}-rule-wo-INS`
const CREW = ins.vendor

// ---------------------------------------------------------------- 3. each firm's steps on the vendor app
const steps = (id, who, list) => list.forEach(([type, d, t, data], i) => W.push(ev(type, ist(d, t), firm(who), 'vendor-portal', { id, ...data }, `${id.toLowerCase()}-${String(i + 1).padStart(2, '0')}`)))
// electrical rough-in: started Sun 6 Sep, inspected Tue 8 Sep (STORY item 29: one point moved for the puja light)
steps('SVE', 'Sparkline Electricals', [
  ['work_order.accepted', '2026-08-25', '15:20', {}],
  ['work_order.crew_assigned', '2026-08-27', '11:00', { lead: 'V. Rao', crew: ['V. Rao', 'K. Babu'] }],
  ['work_order.scheduled', '2026-08-27', '11:05', { from: '2026-09-06' }],
  ['work_order.day_logged', '2026-09-06', '18:00', { done: 'Conduits chased and boxes set in every room', note: 'Conduits chased and boxes set in every room', photos: 5, geo: SITE }],
  ['work_order.day_logged', '2026-09-07', '18:10', { done: 'Wired; the puja light point moved into the ceiling as the PM asked', note: 'Wired; the puja light point moved into the ceiling as the PM asked', photos: 6, geo: SITE }],
  ['work_order.completed', '2026-09-08', '08:40', { photos: 4, note: 'Every point tested; ready for the ceiling' }],
])
// false ceiling: Thu 10 Sep to Mon 14 Sep, Sunday off; inspected Tue 15 Sep
steps('SVC', 'Gyproc Partners', [
  ['work_order.accepted', '2026-08-25', '16:00', {}],
  ['work_order.crew_assigned', '2026-08-26', '08:50', { lead: 'N. Shetty', crew: ['N. Shetty', 'A. Khan', 'P. Gowda'] }],
  ['work_order.scheduled', '2026-08-26', '08:55', { from: '2026-09-10' }],
  ['work_order.day_logged', '2026-09-10', '18:00', { done: 'Grid and frames up in the living, dining and kitchen', note: 'Grid and frames up in the living, dining and kitchen', photos: 6, geo: SITE }],
  ['work_order.day_logged', '2026-09-11', '18:05', { done: 'Boards fixed; cut-outs for the light points', note: 'Boards fixed; cut-outs for the light points', photos: 5, geo: SITE }],
  ['work_order.day_logged', '2026-09-12', '17:50', { done: 'Joints taped, the cove in the living', note: 'Joints taped, the cove in the living', photos: 4, geo: SITE }],
  ['work_order.day_logged', '2026-09-14', '18:20', { done: 'Putty and the first coat; site swept for the delivery', note: 'Putty and the first coat; site swept for the delivery', photos: 6, geo: SITE }],
  ['work_order.completed', '2026-09-14', '18:40', { photos: 5, note: 'Ceiling finished; boxes can come in' }],
])
// light fixtures and fans, after the installation: Tue 6 Oct, inspected Wed 7 Oct
steps('SVF', 'Sparkline Electricals', [
  ['work_order.accepted', '2026-08-25', '15:25', {}],
  ['work_order.crew_assigned', '2026-10-03', '10:00', { lead: 'V. Rao', crew: ['V. Rao'] }],
  ['work_order.scheduled', '2026-10-03', '10:05', { from: '2026-10-06' }],
  ['work_order.day_logged', '2026-10-06', '18:00', { done: 'Lights, fans and the puja light fitted and tested', note: 'Lights, fans and the puja light fitted and tested', photos: 7, geo: SITE }],
  ['work_order.completed', '2026-10-06', '18:30', { photos: 4, note: 'All fittings working' }],
])
// the countertop: templated Thu 24 Sep on the base units, fitted Fri 25 Sep (STORY item 37: the seam by the sink)
steps('SVT', COUNTER, [
  ['work_order.accepted', '2026-08-25', '17:10', {}],
  ['work_order.crew_assigned', '2026-09-21', '12:00', { lead: 'M. Ali', crew: ['M. Ali', 'J. Das'] }],
  ['work_order.scheduled', '2026-09-21', '12:05', { from: '2026-09-24' }],
  ['work_order.day_logged', '2026-09-24', '17:30', { done: 'Templated on the installed base units', note: 'Templated on the installed base units', photos: 3, geo: SITE }],
  ['work_order.day_logged', '2026-09-25', '18:00', { done: 'Quartz fitted; one seam by the sink where the slab ends', note: 'Quartz fitted; one seam by the sink where the slab ends', photos: 6, geo: SITE }],
  ['work_order.completed', '2026-09-25', '18:20', { photos: 4, note: 'Edges polished; sink cut-out sealed' }],
])
// the installation crew: Fri 18 Sep to Tue 29 Sep, Sunday 27 off
steps('INS', CREW, [
  ['work_order.accepted', '2026-08-29', '15:00', {}],
  ['work_order.crew_assigned', '2026-09-14', '12:00', { lead: 'R. Gowda', crew: ['R. Gowda', 'K. Raju', 'S. Murthy'] }],
  ['work_order.scheduled', '2026-09-14', '12:05', { from: '2026-09-18' }],
  ...[
    ['2026-09-18', 'Unpacked and sorted by room with the PM; kitchen carcasses started', 6],
    ['2026-09-19', 'Kitchen base and wall carcasses up', 6],
    ['2026-09-20', 'Wardrobe carcasses in all three bedrooms', 5],
    ['2026-09-21', 'TV wall, crockery and puja units; shutters where panels are good', 6],
    ['2026-09-22', 'The 10 replacement panels fitted: 7 kitchen fronts, 3 master wardrobe shutters', 7],
    ['2026-09-23', 'Lofts closed to the ceiling; study table and side tables', 5],
    ['2026-09-24', 'Shoe unit and vanities; counter templated alongside', 4],
    ['2026-09-25', 'Skirting and fillers; counter fitted alongside', 4],
    ['2026-09-26', 'Shutters aligned in the kitchen; the customer and her mother-in-law visited', 5],
    ['2026-09-28', 'Puja unit jaali doors set to open wide; drawers adjusted', 4],
    ['2026-09-29', 'Every handle on, the 6 replacement handles with them; final alignment and clean', 6],
  ].map(([d, done, photos]) => ['work_order.day_logged', d, '18:15', { done, note: done, photos, geo: SITE }]),
  ['work_order.completed', '2026-09-29', '18:40', { photos: 8, note: 'All units fitted, handles on, aligned; site cleaned' }],
])
W.sort((a, b) => a.event.at.localeCompare(b.event.at))
add(await post(W))

// ---------------------------------------------------------------- 4. the parts raised from site, until fitted
add(
  await post([
    ev('items.status', ist('2026-09-17', '14:00'), PLANNER, 'orderwise', { id: 'IR-1', status: 'remaking', eta: '2026-09-22', note: 'Ten panels on the press first thing tomorrow' }, 'ir1-remaking'),
    ev('items.status', ist('2026-09-17', '14:05'), PLANNER, 'orderwise', { id: 'IR-2', status: 'dispatched', eta: '2026-09-22', note: 'Handles from stores with the panels' }, 'ir2-dispatched'),
    ev('items.status', ist('2026-09-21', '17:00'), PLANNER, 'orderwise', { id: 'IR-1', status: 'dispatched', eta: '2026-09-22' }, 'ir1-dispatched'),
    ev('items.status', ist('2026-09-22', '10:30'), PM, 'insitepro', { id: 'IR-1', status: 'at_site', note: 'Counted: 10 panels, no damage' }, 'ir1-at-site'),
    ev('items.status', ist('2026-09-22', '10:35'), PM, 'insitepro', { id: 'IR-2', status: 'at_site', note: 'Counted: 6 handles' }, 'ir2-at-site'),
    ev('items.status', ist('2026-09-22', '15:00'), firm(CREW), 'vendor-portal', { id: 'IR-1', status: 'fitted', photos: 4 }, 'ir1-fitted'),
    ev('items.status', ist('2026-09-29', '16:30'), firm(CREW), 'vendor-portal', { id: 'IR-2', status: 'fitted', photos: 2 }, 'ir2-fitted'),
  ])
)

// ---------------------------------------------------------------- 5. the checks and the payments
// a site service passed by the inspector's or the PM's check before the vendor app: paid on that check, as the rules
// pay today (server/src/rules.js), under the rules' own id
const paid = (id, at) => {
  const w = workOrdersFor(stateAt()).find((x) => x.id === id) || {}
  return {
    orderId: ID,
    source: 'orderwise',
    event: { id: `${ID}-rule-wo-${id}-paid`, type: 'work_order.paid', at, actor: { kind: 'system', ref: 'orderwise' }, data: { id, vendor: w.vendor || null, amount: w.amount == null ? null : w.amount, ref: `PAY-${w.po || id}`, on: 'the check that passed the work' } },
  }
}
add(await post([paid('SVE', ist('2026-09-08', '09:01')), paid('SVC', ist('2026-09-15', '09:01')), paid('SVF', ist('2026-10-07', '09:01'))]))
// the countertop: the PM checks it after the customer's visit; the rules pay on the pass
add(
  await post([
    ev('site.visit', ist('2026-09-26', '12:30'), PM, 'insitepro', { purpose: 'service_check', serviceId: 'SVT', passed: true, photos: 4, note: 'Level, edges polished; the seam by the sink explained to the customer', geo: SITE }, 'svt-check'),
  ])
)
// the snags the customer found at the inspection (STORY item 41), fixed by the crew on Sat 3 Oct before the PM closed them
add(
  await post([
    ev('snag.status', ist('2026-10-03', '11:30'), firm(CREW), 'vendor-portal', { snagId: 'S1', status: 'fixed', photos: 2, note: 'Handle fitted on the drawer' }, 's1-fixed'),
    ev('snag.status', ist('2026-10-03', '12:00'), firm(CREW), 'vendor-portal', { snagId: 'S2', status: 'fixed', photos: 2, note: 'Skirting cleaned and touched up' }, 's2-fixed'),
  ])
)
// the PM signs the crew off once both snags are closed; the rules pay the crew on it
add(
  await post([
    ev('work_order.checked', ist('2026-10-03', '17:00'), PM, 'insitepro', { id: 'INS', passed: true, photos: 6, note: 'Every room checked with the snags closed', geo: SITE }, 'ins-check'),
  ])
)
// the ratings the PM had not given: the fixtures and the countertop
const label = (id, fallback) => {
  const w = stateAt().services.find((x) => x.id === id)
  return w && w.vendor ? `${w.vendor} · ${w.label}` : fallback
}
add(
  await post([
    ev('vendor.rated', ist('2026-10-10', '10:30'), PM, 'insitepro', { party: 'fixtures', partyLabel: label('SVF', 'Fixtures vendor'), serviceId: 'SVF', stars: 4 }, 'rate-svf'),
    ev('vendor.rated', ist('2026-10-10', '10:40'), PM, 'insitepro', { party: 'countertop', partyLabel: label('SVT', 'Countertop vendor'), serviceId: 'SVT', stars: 4, note: 'Clean work; should have told the customer about the seam before she saw it' }, 'rate-svt'),
  ])
)

console.log(`${ID} site flow: ${total.ok} ${CHECK ? 'to write' : 'written'}, ${total.duplicate} already there, ${total.refused.length} refused · installation crew ${CREW}, countertop ${COUNTER}`)
for (const x of total.refused.slice(0, 10)) console.log(`   refused ${x.type}: ${x.reason}`)
