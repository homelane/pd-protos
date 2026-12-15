// The showcase: six homes at six points in their life, written to Roster's ledger by the apps that own
// each fact, in time order, through the service's API. Nothing here writes state; every line is an
// event an app would send, through the same doors a live app uses:
//   Website        the estimate the customer filled in            lead.estimate
//   Salesforce     the customer, the lead, the booking            order.created, order.booked, quote.used
//   Recorder       every session and call, what was heard          meeting.transcribed, persona, expectations
//   SpaceCraft     designs, quotes and the BOM (its own mapping)   design.version, quote.version, bom.version
//   Timeline       the plan of record at booking (its scheduler)   plan.set
//   OrderWise      task dates, payments, the team (as core rows)   → task.done, payment.received, …
//   Rules          factory, slot, vendor proposals (the engine)    raised by the service as facts arrive
//   Planning       Control Tower and HDS decisions (edit layer)    proposal.confirmed / .changed
//   Vendor portal  vendor dates and start of work                  service.scheduled, service.started
//   InsitePro      site visits, photos, items, handover            site.visit, photos.uploaded, …
//   Customer       messages, feedback, sign‑off
// The texture of each home (sessions, slips, moods, snags) comes from the OMS story compiler; the
// facts the connected apps own are replaced by what those apps produce.
//
//   node scripts/showcase.js            (the service must be running: npm start)
//   node scripts/showcase.js --check    print what would be sent, send nothing
//   node scripts/showcase.js --new      add one new home to the test set, booked yesterday, under the next Ben-T id
//   node scripts/showcase.js --no-lead  leave journey 1 out (the sandbox: it starts live on the website)
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import vm from 'node:vm'
import { compileStory } from '../../src/data/stories.js'
import { MODEL_TODAY } from '../../src/model/vocab.js'
import { TESTSET, nextTestId } from '../../src/data/testset.js'
// the test set carries no names and no projects: the customer ID is how a test home is known
const TEST_NAME = null
const TEST_SITE = 'Test site'

const here = path.dirname(fileURLToPath(import.meta.url))
const PROTOS = path.join(here, '..', '..', '..', '..')
const SC = path.join(PROTOS, 'SpaceCraft Alterego', 'prototype-3')
const TL = path.join(PROTOS, 'Timeline Alterego', 'server')
const URL = process.env.ROSTER_LEDGER || 'http://127.0.0.1:5180'
const CHECK = process.argv.includes('--check')
const NEW = process.argv.includes('--new')
// the sandbox's baseline leaves journey 1 out: it starts live on the website
const NO_LEAD = process.argv.includes('--no-lead')

// ---- SpaceCraft: its catalogue and its own mapping code
const win = {}
vm.runInNewContext(readFileSync(path.join(SC, 'data', 'hl_catalogue.js'), 'utf8'), { window: win })
const require = createRequire(import.meta.url)
const RosterLink = require(path.join(SC, 'js', 'roster_link.js'))
RosterLink.usePolicy(win.HL_CATALOGUE.pricing_policy)   // the one price version (SKU Creator's price policy, PD 21 Oct 2026)
const ITEMS = win.HL_CATALOGUE.items
const sku = (id, qty = 1) => {
  const x = ITEMS.find((i) => i.id === id)
  if (!x) throw new Error(`no SKU ${id}`)
  return { kind: 'module', code: x.code, sku: x.sku_id, name: x.name, group: x.group, w: x.w_mm, d: x.d_mm, h: x.h_mm, qty, price: x.price, materials: x.materials }
}
const svc = (service, name, price) => ({ kind: 'service', service, code: service, name, price, qty: 1, unit: 'flat' })
const appl = (name, price) => ({ kind: 'appliance', code: name.toLowerCase().replace(/\W+/g, '_'), name, price, qty: 1 })

// ---- Timeline: its scheduler, rulebook, assumptions and its own Roster mapping
const { makePlan } = await import(path.join(TL, 'src', 'schedule', 'plan.js'))
const { planToRoster } = await import(path.join(TL, 'src', 'roster', 'map.js'))
const { withContext } = await import(path.join(TL, 'src', 'roster', 'context.js'))
const rulebook = JSON.parse(readFileSync(path.join(TL, 'data', 'rulebook.json'), 'utf8'))
const assumptions = JSON.parse(readFileSync(path.join(TL, 'data', 'assumptions.default.json'), 'utf8'))

// ---- the journeys' designs: SpaceCraft SKUs room by room; a later version changes what the customer asked for.
// the team are Bengaluru people of the seed book, so each role's own view (InsitePro, My work) shows the test homes
const P = (pm, designer, cm, planner = 'A. Nikkam', qc = 'R. Prabhu', im = 'D. Patel', si = 'B. Shah') => ({ pm, designer, cm, planner, qc, im, si })
const KITCHEN_L = [sku('hl_b2s_800'), sku('hl_b3dr_600'), sku('hl_sb2s_v1_1000'), sku('hl_h3dr_900'), sku('hl_blc2s_950'), sku('hl_w2s_900', 2), sku('hl_w1tl_600'), sku('hl_wlc2s_650'), sku('hl_lf_s_2s_750', 3)]
const KITCHEN_GOLA = [sku('hl_gola_b2dr_600'), sku('hl_gola_b3dr_750', 2), sku('hl_gola_b1spo_200'), sku('hl_gola_blc2s_950'), sku('hl_gola_sb1s_v1_600'), sku('hl_w2ags_900'), sku('hl_w1tl_600', 2), sku('hl_gola_t1bs1tso_600'), sku('hl_lf_s_2s_750_t', 2)]
const KITCHEN_2BHK = [sku('hl_b2s_800'), sku('hl_sb2s_v1_1000'), sku('hl_h3dr_900'), sku('hl_w2s_900'), sku('hl_w1s_600'), sku('hl_lf_s_2s_750', 2)]
const room = (name, ...items) => ({ room: name, items })
const DESIGNS = {
  kapoor: [
    [room('Kitchen', ...KITCHEN_GOLA, appl('Hob, chimney and built-in oven', 145000)), room('M. Bedroom', sku('hl_insw_2dr_1800'), sku('hl_insw_2dr_1500'), sku('hl_hwd2ed_1s_600'), sku('hl_hlj_st1dr_500', 2)), room('Guest Bedroom', sku('hl_insw_2dr_1500')), room('Living', sku('hl_t2ags_s_900'), sku('hl_s1drpo_430d_600', 2), sku('hl_swptv46_50_59_1800'), svc('falseCeiling', 'False Ceiling', 120000), svc('electrical', 'Electrical', 48000))],
    [room('Kitchen', ...KITCHEN_GOLA, appl('Hob, chimney and built-in oven', 145000)), room('M. Bedroom', sku('hl_insw_2dr_1800'), sku('hl_insw_2dr_1500'), sku('hl_hwd2ed_1s_600'), sku('hl_hlj_st1dr_500', 2)), room('Guest Bedroom', sku('hl_insw_2dr_1500')), room('Living', sku('hl_t2ags_s_900', 2), sku('hl_s1drpo_430d_600', 2), sku('hl_swptv46_50_59_1800'), sku('hl_ovalis_h_1800'), svc('falseCeiling', 'False Ceiling', 120000), svc('electrical', 'Electrical', 48000), svc('painting', 'Painting', 110000)), room('Dining', sku('hl_c_t2gs2s_s_900'))],
    [room('Kitchen', ...KITCHEN_GOLA, appl('Hob, chimney and built-in oven', 145000)), room('M. Bedroom', sku('hl_insw_2dr_1800'), sku('hl_insw_2dr_1500'), sku('hl_hwd2ed_1s_600'), sku('hl_hlj_st1dr_500', 2)), room('Guest Bedroom', sku('hl_insw_2dr_1500'), sku('hl_stpdr_1200')), room('Living', sku('hl_t2ags_s_900', 2), sku('hl_s1drpo_430d_600', 2), sku('hl_swptv46_50_59_1800'), sku('hl_ovalis_h_1800'), svc('falseCeiling', 'False Ceiling', 120000), svc('electrical', 'Electrical', 48000), svc('painting', 'Painting', 110000)), room('Dining', sku('hl_c_t2gs2s_s_900')), room('Foyer', sku('hl_sr2fd1td_900')), room('Pooja', sku('hl_pspt2s_sj_900')), room('Bathroom', sku('hl_vssb2s_v1_800'), sku('hl_vw2s_864'))],
  ],
  rahul: [
    [room('Kitchen', sku('hl_b2s_800'), sku('hl_sb2s_v1_1000'), sku('hl_w2s_900'), sku('hl_w1s_600'), sku('hl_lf_s_2s_750', 2), appl('Hob and chimney', 26000)), room('Bedroom', sku('hl_hw_2s_1000')), room('Study', sku('hl_stpdr_1200'))],
    [room('Kitchen', sku('hl_b2s_800'), sku('hl_sb2s_v1_1000'), sku('hl_w2s_900'), sku('hl_w1s_600'), sku('hl_lf_s_2s_750', 2), appl('Hob and chimney', 26000)), room('Bedroom', sku('hl_hw_2s_1000'), sku('hl_lf_s_2s_750')), room('Study', sku('hl_stpdr_1200')), room('Living', svc('painting', 'Painting', 28000))],
  ],
}
// Ben-T-3020000002 is SpaceCraft's open-kitchen 3 BHK: its two design options, read from SpaceCraft as its Send
// to Roster button reads them, with SpaceCraft's own quote totals (scripts/fixtures). Option A is v1, Option B v2.
const OPEN_KITCHEN = JSON.parse(readFileSync(path.join(here, 'fixtures', 'ben-t-3020000002.spacecraft.json'), 'utf8'))
DESIGNS.mehta = OPEN_KITCHEN.options.map((o) => o.rooms)
const TOTALS = { mehta: OPEN_KITCHEN.options.map((o) => o.totals) }
const totalsFor = (key, v) => (TOTALS[key] || [])[v - 1]
// a new home, for growing the test set: a 3 BHK booked yesterday on its second design
DESIGNS.fresh = [
  [room('Kitchen', ...KITCHEN_L, appl('Hob and chimney', 46000)), room('M. Bedroom', sku('hl_fhw_3s_left_1800')), room('Bedroom 2', sku('hl_hw_2s_1000')), room('Living', sku('hl_b2spo_s_900'), svc('falseCeiling', 'False Ceiling', 78000))],
  [room('Kitchen', ...KITCHEN_L, appl('Hob and chimney', 46000)), room('M. Bedroom', sku('hl_fhw_3s_left_1800')), room('Bedroom 2', sku('hl_hw_2s_1000'), sku('hl_stpdr_1200')), room('Living', sku('hl_b2spo_s_900'), svc('falseCeiling', 'False Ceiling', 78000), svc('electrical', 'Electrical', 34000))],
]
// The journeys (src/data/testset.js). Ben-T-3020000001 starts on the website: live in the sandbox, seeded as a
// website lead in the development ledger. These three are seeded where their story stands today.
const HOMES_RAW = [
  { key: 'mehta', k: 41, lead: 'Website', sp: { code: 'Ben-T-3020000002', name: TEST_NAME, city: 'Bengaluru', showroom: 'HomeLane Whitefield', project: TEST_SITE, config: '3 BHK', sqft: OPEN_KITCHEN.plan.sqft, homeType: 'Apartment', tier: 'comfort', value: 1200000, created: -21, booked: null, team: P('K. Bose', 'V. Sen', 'P. Naidu'), sessions: 3, versions: 2, tags: ['kids', 'first_home'], mood: ['engaged', 'calm', 'engaged'] } },
  { key: 'kapoor', k: 43, lead: 'Referral', sp: { code: 'Ben-T-3020000003', name: TEST_NAME, city: 'Bengaluru', showroom: 'HomeLane Jayanagar', project: TEST_SITE, config: '3 BHK', sqft: 2037, homeType: 'Apartment', tier: 'luxury', value: 2300000, created: -66, booked: -40, team: P('E. Mehta', 'X. Desai', 'P. Naidu'), sessions: 3, versions: 3, tags: ['referral'], driver: ['festival', 9], doneUpTo: 'hds_phase1_start', slips: [['production_start', 1, 'factory.slot_moved', 4]], mood: ['engaged', 'delighted', 'anxious'] } },
  { key: 'rahul', k: 45, lead: 'Website', sp: { code: 'Ben-T-3020000004', name: TEST_NAME, city: 'Bengaluru', showroom: 'HomeLane HSR Layout', project: TEST_SITE, config: '1 BHK', sqft: 640, homeType: 'Apartment', tier: 'essential', value: 350000, created: -70, booked: -50, team: P('E. Mehta', 'L. Kulkarni', 'P. Naidu'), sessions: 2, versions: 2, tags: ['wfh'], doneUpTo: 'carcass_assembly', slips: [], archetypes: ['transit_damage'], mood: ['engaged', 'calm'] } },
]

const HOMES = HOMES_RAW.map((h) => ({ ...h, sp: { ...h.sp, name: h.sp.code } }))
// the order value is what the booked SpaceCraft quote comes to, ex GST, so the profile, the payments and the margin agree
const quoteValue = (h) => {
  const ds = DESIGNS[h.key]
  const v = Math.min(h.sp.versions, ds.length)
  return RosterLink.quoteEvent({ customerId: h.sp.code, customerName: h.sp.name, property: { name: h.sp.project, config: h.sp.config, city: h.sp.city }, designer: h.sp.team.designer, version: v, rooms: ds[v - 1], budget: Math.round(h.sp.value * 1.18), totals: totalsFor(h.key, v) }).data.value
}
// The styles each journey's brief chose from the customer's yes and no to photos (the transcripts in
// scripts/fixtures/files): SKU Creator's kitchen, wardrobe and TV unit styles, as SpaceCraft has them. A style is
// colour only; it paints each unit's fronts by where the unit sits, as SpaceCraft's js/kitchen_styles.js does, so the
// BOM, the cut list (a sheet per shade) and the contract carry the home's colours. Journey 2's designs are SpaceCraft's
// own (the fixture), left as SpaceCraft priced them.
const STYLES = {
  // never a white look (PD, 15 Oct 2026); the same looks as SpaceCraft's sample briefs for these customers (data/personas.js)
  // 02's as its design stands (PD, 18 Oct 2026: the brief follows the plan): the Jet Black and Envy Lime kitchen, as locked
  mehta: { kitchen: 'ks_dark_envy', wardrobe: { '*': 'ws_w_grand_millennial_ash', 'Bedroom-3': 'ws_w_grand_millennial_kids' }, tv: 'ts_tv_attis' },
  kapoor: { kitchen: 'ks_dark_phoenix', wardrobe: { '*': 'ws_w_luminous_loft', 'Guest Bedroom': 'ws_w_grand_millennial_sliding' }, tv: 'ts_tv_calypso' },
  rahul: { kitchen: 'ks_sky_blue', wardrobe: { '*': 'ws_w_stately_greige' } },
}
const CAT = win.HL_CATALOGUE
const styleOf = (id) => [...(CAT.kitchen_styles || []), ...(CAT.wardrobe_styles || []), ...(CAT.tv_styles || [])].find((x) => x.id === id) || null
function placeOf(room, group) {
  if (/kitchen/i.test(room)) return ['kitchen', group === 'Wall' ? 'wall' : group === 'Loft' ? 'loft' : group === 'Tall' ? 'tall' : 'base']
  if (/bed|dress/i.test(room) && /Wardrobe|Loft|Bedside/.test(group || '')) return ['wardrobe', group === 'Loft' ? 'loft' : group === 'Bedside' ? 'accent' : 'shutter']
  if (/living|dining|tv/i.test(room) && /TV unit|Display|Wall panelling|Tall/.test(group || '')) return ['tv', group === 'Wall panelling' ? 'wall' : group === 'TV unit' ? 'base' : 'tall']
  return null
}
function paint(rooms, styles) {
  return rooms.map((r) => ({
    ...r,
    items: r.items.map((i) => {
      const p = i.kind === 'module' && placeOf(r.room, i.group)
      if (!p) return i
      const id = p[0] === 'wardrobe' ? styles.wardrobe && (styles.wardrobe[r.room] || styles.wardrobe['*']) : styles[p[0]]
      const st = styleOf(id)
      const shade = st && (st[p[1]] || (p[1] === 'loft' && (st.wall || st.shutter)) || st.base || st.shutter)
      if (!shade || !shade.name) return i
      return { ...i, materials: String(i.materials || '').replace(/Fronts:\s*[^·]+/, `Fronts: ${shade.name} (${shade.finish || 'laminate'}) `), style: st.id }
    }),
  }))
}
for (const k of ['kapoor', 'rahul']) DESIGNS[k] = DESIGNS[k].map((rooms) => paint(rooms, STYLES[k]))
const styleName = (id) => (styleOf(id) || { name: id }).name
// the brief the Recorder takes from a conversation's transcript: what the customer said yes and no to, and the styles
const pick = (k) => {
  const { optionB, ...st } = STYLES[k]
  return st
}
const BRIEFS = {
  mehta: {
    // PD, 17 Oct 2026: the 02 showcase home made really rich, every room finished, curtain colours included. The brief
    // carries what SpaceCraft designs it from (js/homes.js foldPersona): the budget, grade, finish, how they decide, the
    // product photos they said yes to (catalogue codes), appliances, wardrobe internals and the room finishing. The same
    // brief is SpaceCraft's sample customer (data/personas.js mehta) and the play script's (tools/journeys/02.mjs).
    // PD, 18 Oct 2026: the brief follows the design as it stands (Option B, the whole home at ₹32L), and so do the
    // transcripts (fixtures/files/ben-t-3020000002/transcripts): the black and lime kitchen, no island, the beaded TV wall
    design_session: {
      styles: pick('mehta'),
      style: 'warm and layered, like a boutique hotel: warm wood, soft light, brass; a bold, handle-free kitchen in black and lime; never white, nothing like a showroom',
      liked: [`${styleName('ks_dark_envy')} (kitchen)`, `${styleName('ws_w_grand_millennial_ash')} (the parents' wardrobe)`, `${styleName('ws_w_grand_millennial_kids')} (Bedroom 3, the toddler's room)`, 'Ocean blue and aqua lacquered glass (the dressing room)', 'the beaded TV wall with a cove glow'],
      maybe: [`${styleName('ks_green_meadow')} (kitchen): calm, drafted first to compare`],
      disliked: ['All White, floor to ceiling: too plain', 'Warm Teak and Matte Black: too brown and quiet for the kitchen'],
      avoid: ['white anywhere', 'anything that looks like a showroom', 'sharp corners'],
      mustHave: ['storage everywhere they reach', 'every room finished', 'a pooja with its own light', 'rounded edges for the toddler', 'long hanging for the sarees', 'a desk in the master bedroom'],
      household: 'two adults and a toddler; grandparents who stay often; family over every month',
      budget: '₹32 lakh all in, done properly once',
      budgetInr: 3200000, grade: 'luxe', finish: 'walnut', counter: 'granite',
      mix: { visionary: 0.5, analyst: 0.3, sprinter: 0.1, saver: 0.1 },
      products: ['HL-SOFA-REGAL-3S-LOUNGER-L', 'LF-OTT-BENCH', 'LF-CT-NEST-ROUND-ONYX', 'LF-CON-SIDEBOARD', 'LF-DIN-6-WOOD', 'LF-TV-65-FRAME', 'HL-BED-OAKLYN-K', 'LF-BED-WALL-QUEEN', 'HL-BED-ARDENWOOD-Q', 'PRE-TVWALL-BEADED-2600'],
      appliances: ['hob5', 'chimneyCurved90', 'otg60', 'fridgeSxS'],
      internals: ['longHang', 'drawers', 'hanging', 'shelves'],
      decor: {
        wallpaper: ['Bedroom-2', 'Bedroom-3'], falseCeiling: ['living', 'bed', 'kitchen', 'vestibule'], lighting: ['living', 'bed', 'dress'],
        curtains: ['living', 'bed', 'kitchen'], pelmet: ['living', 'master'],
        curtainLook: { living: { look: 'sheer', colour: '#acbdb5' }, master: { look: 'blackout', colour: '#27324a' }, 'Bedroom-2': { look: 'pleat', colour: '#5f6b4e' }, 'Bedroom-3': { look: 'roman', colour: '#a07a52' }, kitchen: { look: 'roller', colour: '#7a6a55' } },
        panelling: [{ room: 'living', wall: 'tv', look: 'fluted' }, { room: 'master', wall: 'bed', look: 'mouldings' }, { room: 'living', wall: 'dining', look: 'glass' }, { room: 'vestibule', wall: 'entry', look: 'dado' }],
        partition: [{ between: 'foyer-living', look: 'storage' }],
      },
      moveIn: 'before the festival season',
    },
    // the alignment: the first two drafts were the woodwork; they want the whole home finished, so Option B becomes it
    alignment: { leaning: 'Option B', optionB: pick('mehta'), scope: { customer: [] }, liked: ['the whole home finished, with the black and lime kitchen, at ₹32 lakh all in'] },
  },
  kapoor: {
    design_session: {
      styles: pick('kapoor'),
      style: 'warm and boldly rich: a dark handleless kitchen with wine-red wall units, smoked glass in the bedrooms, a bold guest room',
      liked: [`${styleName('ks_dark_phoenix')} (kitchen)`, `${styleName('ws_w_luminous_loft')} (master wardrobes)`, `${styleName('ws_w_grand_millennial_sliding')} (guest bedroom)`, `${styleName('ts_tv_calypso')} (TV wall)`],
      mustHave: ['handleless kitchen', 'sliding wardrobes', 'puja unit', 'crockery unit'],
      moveIn: 'before Diwali',
    },
  },
  rahul: {
    design_session: {
      styles: pick('rahul'),
      style: 'minimal, matte, low-maintenance, one cheerful colour in a small kitchen',
      liked: [`${styleName('ks_sky_blue')} (kitchen)`, `${styleName('ws_w_stately_greige')} (wardrobe)`],
      disliked: [`${styleName('ks_coastal_breeze')}: too plain, and it will show stains`],
      avoid: ['gloss'],
      mustHave: ['a study for working from home', 'storage everywhere', 'floor-to-ceiling wardrobe'],
      budget: 'about ₹3 lakh at most',
    },
  },
}

for (const h of HOMES) h.sp.value = quoteValue(h)

// ---- Timeline first: each booked home follows the plan Timeline makes from its booked quote. The booking date
// is set so the home stands where it should today; its story is then compiled on Timeline's offsets.
const STAGE_TODAY = { kapoor: ['hds_phase1_start', 2], rahul: ['carcass_assembly', 1] }
const plus = (iso, n) => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 86400000)
function timelineFor(home, bookingIso) {
  const rooms = DESIGNS[home.key][Math.min(home.sp.versions, DESIGNS[home.key].length) - 1]
  const quote = RosterLink.quoteEvent({ customerId: home.sp.code, customerName: home.sp.name, property: { name: home.sp.project, config: home.sp.config, city: home.sp.city }, designer: home.sp.team.designer, version: home.sp.versions, rooms, budget: Math.round(home.sp.value * 1.18) }).data.quote
  const r = planToRoster(makePlan({ quote, rulebook, assumptions: home.assumptions || assumptions, moveIn: null, today: bookingIso, actuals: { booking: bookingIso } }))
  return { r, offsets: Object.fromEntries(r.tasks.map((t) => [t.id, daysBetween(bookingIso, t.planned)])) }
}
for (const h of HOMES) {
  const st = STAGE_TODAY[h.key]
  if (!st) continue
  const slips = (h.sp.slips || []).reduce((a, x) => a + x[1], 0)
  let booked = -60
  for (let pass = 0; pass < 3; pass++) {
    const { offsets } = timelineFor(h, plus(MODEL_TODAY, booked))
    booked = -(offsets[st[0]] + slips + st[1])
  }
  // Sundays can swing that estimate a day either way: settle on a booking that puts the stage's task exactly where the
  // story stands, or failing that the nearest one where it is done by today and no later step is already past
  // (Timeline's one-week installation leaves no day to spare).
  const TRY = [0, -1, 1, -2, 2, -3, 3]
  const fits = (d, exact) => {
    const o = timelineFor(h, plus(MODEL_TODAY, booked + d)).offsets
    const at = (id) => booked + d + o[id] + slips
    if (exact) return at(st[0]) + st[1] === 0
    return at(st[0]) <= 0 && Object.keys(o).every((id) => o[id] <= o[st[0]] || at(id) >= 0)
  }
  const d = TRY.find((x) => fits(x, true)) ?? TRY.find((x) => fits(x, false))
  if (d !== undefined) booked += d
  const { offsets } = timelineFor(h, plus(MODEL_TODAY, booked))
  Object.assign(h.sp, { booked, created: booked - 27, offsets })
}

// ---- routing: which app writes each event, and how
const ORDERWISE_ROLES = new Set(['designer_1', 'designer_2', 'design_qc', 'planner', 'factory_reviewer', 'order_desk', 'community_manager', 'install_qc', 'delivery_manager', 'central_design', 'mmt', 'csr'])
const FIELD_ROLES = new Set(['project_manager', 'site_inspector', 'installation_manager', 'measurement_executive'])
const SALES_ROLES = new Set(['iron_man', 'sales_champ', 'inside_sales', 'pre_sales', 'captain', 'sales_manager'])
const actorRef = (a) => (typeof a === 'string' ? a.replace(/^(role|sys):/, '') : a && a.ref)
const at = (e) => (e.at.length === 10 ? `${e.at}T09:00:00` : e.at)
const day = (s) => s.slice(0, 10)

function writesFor(home) {
  const { sp, k, key } = home
  const id = sp.code
  const E = compileStory(sp, k).events.map((e, i) => ({ ...e, _i: i })).sort((a, b) => new Date(at(a)) - new Date(at(b)) || a._i - b._i)
  const designs = DESIGNS[key]
  const W = []
  let n = 0
  const eid = () => `${id}-sc-${String(++n).padStart(3, '0')}`
  const raw = (e, source, extra = {}) => W.push({ orderId: id, source, event: { id: eid(), type: e.type, at: extra.at || at(e), actor: e.actor || extra.actor || `sys:${source}`, data: e.data, reason: e.reason || undefined } })
  const core = (table, row, by, e) => W.push({ orderId: id, core: { table, row: { ...row, at: at(e) }, by }, _at: at(e) })
  const booked = E.find((e) => e.type === 'order.booked')
  const usedV = (E.find((e) => e.type === 'quote.used') || { data: {} }).data.version || designs.length
  let lastDesignV = null
  const driver = E.find((e) => e.type === 'order.date_driver_set')
  const quotes = {}
  const END = `${MODEL_TODAY}T23:59:59`
  for (const e of E) {
    if (at(e) > END) continue // the story plans ahead; only what has happened by today is written
    const ref = actorRef(e.actor)
    const t = e.type
    // dropped: what the rules engine and the decisions now produce live
    if (t === 'proposal.raised' || t === 'factory.assigned') continue
    if (t === 'task.done' && e.data.taskId === 'factory_assigned') continue
    if (t === 'order.created') {
      raw({ ...e, data: { ...e.data, site: { ...e.data.site, sqft: sp.sqft, propertyType: sp.homeType || 'Apartment' }, lead: { ...e.data.lead, source: home.lead } } }, 'salesforce')
      if (home.lead === 'Website') raw({ type: 'lead.estimate', at: at(e), actor: 'sys:website', data: { config: sp.config, tier: sp.tier || null, sqft: sp.sqft || null, rooms: sp.config === '2 BHK' ? ['kitchen', 'wardrobes', 'living'] : ['kitchen', 'wardrobes', 'living', 'study'], budgetBand: sp.value > 1200000 ? '₹12L+' : sp.value > 900000 ? '₹9-12L' : '₹6-9L', timeline: 'within 3 months', range: [Math.round(sp.value * 0.85 / 10000) * 10000, Math.round(sp.value * 1.2 / 10000) * 10000] } }, 'website')
      continue
    }
    // SpaceCraft: its own mapping, from its own catalogue
    if (t === 'design.version' || t === 'quote.version') {
      const v = Math.min(e.data.version, designs.length)
      const rooms = designs[v - 1]
      if (t === 'design.version') { lastDesignV = e.data.version; raw({ ...RosterLink.designEvent({ version: e.data.version, rooms, note: e.data.note || null }), at: at(e), actor: 'sys:spacecraft' }, 'spacecraft'); continue }
      const q = RosterLink.quoteEvent({ customerId: id, customerName: sp.name, property: { name: sp.project, config: sp.config, city: sp.city }, designer: sp.team.designer, version: e.data.version, rooms, budget: Math.round((e.data.value || sp.value) * 1.18), totals: totalsFor(key, v), createdAt: at(e) })
      quotes[e.data.version] = q.data.quote
      raw({ ...q, at: at(e), actor: 'sys:spacecraft' }, 'spacecraft')
      continue
    }
    if (t === 'bom.version') { const fv = lastDesignV || usedV; raw({ ...RosterLink.bomEvent({ version: e.data.version, designVersion: fv, rooms: designs[Math.min(fv, designs.length) - 1] }), at: at(e), actor: 'sys:spacecraft' }, 'spacecraft'); continue }
    // Timeline: the plan of record at booking, from the booked quote
    if (t === 'plan.set') {
      const quote = quotes[usedV] || quotes[Object.keys(quotes).pop()]
      const plan = makePlan({ quote, rulebook, assumptions: home.assumptions || assumptions, moveIn: driver ? day(driver.data.by) : null, today: day(at(booked)), actuals: { booking: day(at(booked)) } })
      const r = planToRoster(plan)
      home.timeline = r
      raw({ type: 'plan.set', at: at(e), actor: 'sys:timeline', data: { tasks: r.tasks, by: 'timeline', quoteUuid: quote.quoteUuid, tier: r.tier, window: r.window, earliestMoveIn: r.earliestMoveIn } }, 'timeline')
      continue
    }
    if (t === 'promise.made' && home.timeline) { raw({ ...e, data: { ...e.data, handover: home.timeline.handover } }, 'orderwise'); continue }
    // OrderWise core: task dates, payments, the team, the tranche schedule (as rows; the adapter makes the events)
    if (t === 'task.done' && !FIELD_ROLES.has(ref)) { core('plan', { task: e.data.taskId, actual: day(at(e)) }, ref || 'orderwise', e); continue }
    if (t === 'payment.received') { core('payments', { milestoneId: e.data.milestoneId, paidAt: day(at(e)), amount: e.data.amount, method: e.data.method }, 'payment gateway', e); continue }
    if (t === 'payment.link_sent') { core('payments', { milestoneId: e.data.milestoneId, linkSentAt: day(at(e)) }, ref || 'order desk', e); continue }
    if (t === 'stakeholder.assigned' && e.data.group === 'sales') { raw(e, 'salesforce'); continue }
    if (t === 'stakeholder.assigned') { core('stakeholders', { group: e.data.group, role: e.data.role, name: e.data.name, replaces: e.data.replaces }, 'salesforce', e); continue }
    if (t === 'milestones.set') { core('milestones', { schedule: e.data.schedule }, 'orderwise', e); continue }
    // Planning: Control Tower and HDS decide through the edit layer
    if (t === 'proposal.confirmed' || t === 'proposal.changed') {
      const persona = ref === 'hds' ? 'hds' : 'control_tower'
      W.push({ orderId: id, source: 'planning', id: eid(), at: at(e), actionId: t === 'proposal.confirmed' ? 'confirm_proposal' : 'change_proposal', params: t === 'proposal.confirmed' ? { id: e.data.id } : { id: e.data.id, value: e.data.value, reason: e.data.reason }, actor: { persona, role: persona, name: persona === 'hds' ? 'HDS desk' : 'Control Tower' } })
      continue
    }
    // the planner orders the service; the vendor is proposed by the rules and decided by HDS
    if (t === 'service.ordered') { const { vendor, ...d } = e.data; raw({ ...e, data: d }, 'orderwise'); continue }
    // Vendor portal: the vendor books the date and starts the work
    if (t === 'service.scheduled' || t === 'service.started') { raw({ ...e, actor: 'sys:vendor' }, 'vendor'); continue }
    // InsitePro: the field roles' facts
    if (FIELD_ROLES.has(ref)) {
      raw(e, 'insitepro')
      // a short delivery is raised from site at panel level, against the design's modules
      if (t === 'delivery.shortfall' && designs) {
        const k2 = designs[designs.length - 1].find((r) => r.room === 'Kitchen').items.filter((i) => i.kind === 'module')
        raw({ type: 'items.requested', at: at(e), actor: e.actor, data: { id: 'IR-1', type: 'defective', moduleId: k2[1].code, part: 'Shutter', qty: 2, note: 'Corners crushed in transit' } }, 'insitepro')
        raw({ type: 'items.requested', at: at(e), actor: e.actor, data: { id: 'IR-2', type: 'missing', moduleId: k2[0].code, part: 'Handle', qty: 4, note: 'Not in the boxes' } }, 'insitepro')
      }
      continue
    }
    if (ref === 'customer' || (e.actor && e.actor.kind === 'customer')) { raw(e, 'customer'); continue }
    if (SALES_ROLES.has(ref) || ref === 'salesforce') { raw(e, 'salesforce'); continue }
    if (ref === 'asr') {
      raw(e, 'recorder')
      const brief = e.type === 'meeting.transcribed' && BRIEFS[key] && BRIEFS[key][e.data.kind]
      if (brief && !W.some((w) => w.event && w.event.id === `${id}-brief-${e.data.kind}`))
        W.push({ orderId: id, source: 'recorder', event: { id: `${id}-brief-${e.data.kind}`, type: 'customer.persona_updated', at: new Date(new Date(at(e)).getTime() + 60000).toISOString(), actor: 'sys:asr', data: { from: 'recorder', meeting: W[W.length - 1].event.id, ...brief } } })
      continue
    }
    if (ref === 'spacecraft') { raw(e, 'spacecraft'); continue }
    if (ref === 'sap') { raw(e, 'sap'); continue }
    if (ref === 'gateway') { core('payments', { milestoneId: e.data.milestoneId, paidAt: day(at(e)), amount: e.data.amount }, 'payment gateway', e); continue }
    if (ref === 'oms' || ref === 'rules') { raw(e, 'roster'); continue }
    if (ORDERWISE_ROLES.has(ref)) { raw(e, 'orderwise'); continue }
    raw(e, 'roster')
  }
  return W
}

// Test home 1: a lead from the website this week. No design yet; the ISA call is on the Recorder.
function menonWrites() {
  const id = 'Ben-T-3020000001', created = plus(MODEL_TODAY, -4)
  let n = 0
  const w = (type, atIso, actor, source, data, reason) => ({ orderId: id, source, event: { id: `${id}-sc-${String(++n).padStart(3, '0')}`, type, at: atIso, actor, data, reason } })
  return [
    w('order.created', `${created}T19:20:00`, 'sys:salesforce', 'salesforce', { customerId: id, orderId: '86290006012', brand: 'homelane', customer: { name: id, phone: '9820000001', email: 'ben-t-3020000001@example.com' }, site: { project: TEST_SITE, address: `1204, ${TEST_SITE}, Bengaluru`, city: 'Bengaluru', pincode: '560087', propertyType: 'Apartment', config: '2 BHK', sqft: 1180 }, obShowroom: 'HomeLane Whitefield', installShowroom: 'HomeLane Whitefield', lead: { source: 'Website', signUpSource: 'Estimate Flow', appointmentType: 'Showroom Visit', enquiryAt: created }, spacecraft: { option: true, type: 'Pro' }, customerType: 'Homelane Customer', orderType: 'New' }),
    w('lead.estimate', `${created}T19:20:00`, 'sys:website', 'website', { config: '2 BHK', tier: 'comfort', sqft: 1180, rooms: ['kitchen', 'wardrobes', 'living'], budgetBand: '₹7-9L', timeline: 'just possessed, within 2 months', range: [720000, 940000] }),
    w('stakeholder.assigned', `${created}T19:21:00`, 'sys:salesforce', 'salesforce', { group: 'sales', role: 'inside_sales', name: 'P. Nair' }),
    w('lead.contacted', `${plus(created, 1)}T11:05:00`, 'role:inside_sales', 'salesforce', { outcome: 'agreed to visit' }),
    w('meeting.transcribed', `${plus(created, 1)}T11:05:00`, 'sys:asr', 'recorder', { kind: 'first_call', mode: 'call', participants: ['customer', 'inside_sales'], durationMin: 11, excerpt: 'Customer: we just got possession of a 2 BHK, we want the kitchen and wardrobes first. Us: the estimate says ₹6.4 to 8.8 lakh; come to Whitefield on Sunday and a designer will walk you through finishes.', themes: ['kitchen', 'wardrobes', 'budget', 'visit'], mood: 'engaged' }),
    w('customer.persona_updated', `${plus(created, 1)}T11:20:00`, 'sys:asr', 'recorder', { budget: '₹7-8L, kitchen first', style: 'warm, low maintenance', mustHave: ['kitchen storage', 'wardrobe in both bedrooms'], avoid: ['high gloss'] }),
    w('stakeholder.assigned', `${plus(created, 1)}T11:30:00`, 'sys:salesforce', 'salesforce', { group: 'sales', role: 'sales_champ', name: 'V. Rao' }),
    w('appointment.booked', `${plus(created, 1)}T11:32:00`, 'role:sales_champ', 'salesforce', { at: `${plus(MODEL_TODAY, 2)}T11:00:00`, with: 'V. Sen' }),
  ]
}

async function send(writes) {
  const r = await fetch(`${URL}/api/import`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ writes }) }).then((x) => x.json())
  return r
}

const health = await fetch(`${URL}/api/health`).then((r) => r.json()).catch(() => null)
if (!health && !CHECK) { console.log(`Roster is not running at ${URL}. Start it: npm start (in oms-console/server).`); process.exit(1) }
let newHome = null
if (NEW) {
  const live = await fetch(`${URL}/api/events/live?since=0`).then((r) => r.json()).catch(() => ({ events: [] }))
  const id = nextTestId([...new Set(live.events.map((e) => e.order_id))])
  if (!id) { console.log('The Ben-T series is full.'); process.exit(1) }
  const h = { key: 'fresh', k: 47, lead: 'Website', sp: { code: id, name: id, city: 'Bengaluru', showroom: 'HomeLane HSR Layout', project: TEST_SITE, config: '3 BHK', value: 1120000, created: -26, booked: -1, team: P('K. Bose', 'L. Kulkarni', 'P. Naidu'), sessions: 2, versions: 2, tags: ['first_home'], doneUpTo: 'order_booked', slips: [], mood: ['engaged', 'engaged'] } }
  h.sp.value = quoteValue(h)
  // Timeline plans a new Roster home with the float the adopted context asks for, as it would live
  const ctx = await fetch(`${URL}/api/context`).then((r) => r.json()).catch(() => ({}))
  const tl = withContext(assumptions, ctx.adopted ? { version: ctx.adopted.version, guidance: ctx.adopted.guidance } : null)
  h.assumptions = tl.assumptions
  if (tl.applied.length) console.log(`Timeline plans with context v${tl.version}: ${tl.applied.map((x) => `+${x.days} d before ${x.task.replace(/_/g, ' ')}`).join('; ')}`)
  Object.assign(h.sp, { offsets: timelineFor(h, plus(MODEL_TODAY, -1)).offsets })
  newHome = { ...h, writes: writesFor(h) }
}
const plan = NEW ? [newHome] : [...(NO_LEAD ? [] : [{ key: 'menon', sp: { code: 'Ben-T-3020000001', name: 'Ben-T-3020000001' }, writes: menonWrites() }]), ...HOMES.map((h) => { const writes = writesFor(h); return { ...h, writes } })]
for (const h of plan) {
  const bySource = {}
  for (const w of h.writes) { const s = w.core ? 'orderwise (core rows)' : w.source; bySource[s] = (bySource[s] || 0) + 1 }
  const line = Object.entries(bySource).map(([s, c]) => `${s} ${c}`).join(' · ')
  if (CHECK) { console.log(`${h.sp.name} (${h.sp.code}): ${h.writes.length} writes · ${line}${h.timeline ? ` · Timeline handover ${h.timeline.handover}, tier ${h.timeline.tier}` : ''}`); continue }
  const existing = await fetch(`${URL}/api/events/live?orderId=${encodeURIComponent(h.sp.code)}`).then((r) => r.json())
  if (existing.events.length) { console.log(`${h.sp.name}: already on the ledger (${existing.events.length} live events), skipped`); continue }
  const t0 = Date.now()
  const r = await send(h.writes)
  console.log(`${h.sp.code} · ${(TESTSET.find((t) => t.id === h.sp.code) || {}).stage || 'New home, booked yesterday'}: ${r.ok} written, ${r.duplicate} duplicate, ${r.refused.length} refused · ${((Date.now() - t0) / 1000).toFixed(1)}s · ${line}${h.timeline ? ` · Timeline handover ${h.timeline.handover}` : ''}`)
  for (const x of r.refused.slice(0, 6)) console.log(`   refused ${x.type}: ${x.reason}`)
}
