// The book at scale. About 1,300 homes compiled from story shapes across a real‑looking footprint:
// five big cities with several showrooms each, a middle band, and a long tail of one‑showroom towns.
// Staff pools are sized to the book, not round. Everything is synthetic and deterministic.
import { MODEL_TODAY, TASKS } from '../model/vocab.js'
import { compileStory, ST_PLAN, ST_OFF } from './stories.js'

function bkRng(seed) {
  let a = seed >>> 0
  return () => {
    a += 0x6d2b79f5
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const R = bkRng(2026)
const pick = (arr) => arr[Math.floor(R() * arr.length)]
const between = (a, b) => a + Math.floor(R() * (b - a + 1))
const chance = (p) => R() < p
const weighted = (pairs) => {
  const tot = pairs.reduce((a, [, w]) => a + w, 0)
  let x = R() * tot
  for (const [v, w] of pairs) {
    x -= w
    if (x <= 0) return v
  }
  return pairs[pairs.length - 1][0]
}

// Footprint: share of the book and showrooms per city. [ASSUMED, anchored on the shape of HomeLane's network]
export const BK_CITIES = [
  ['Bengaluru', 21, ['Whitefield', 'Jayanagar', 'Marathahalli', 'Hebbal', 'Sarjapur', 'Yelahanka']],
  ['Hyderabad', 14, ['Gachibowli', 'Kukatpally', 'Banjara Hills', 'Kompally', 'LB Nagar']],
  ['Pune', 11, ['Baner', 'Kharadi', 'Wakad', 'Hadapsar']],
  ['Kolkata', 9, ['Salt Lake', 'Rajarhat', 'Ballygunge']],
  ['Chennai', 9, ['OMR', 'Anna Nagar', 'Velachery', 'Porur']],
  ['Mumbai', 7, ['Thane', 'Andheri', 'Navi Mumbai']],
  ['Delhi NCR', 6, ['Gurugram', 'Noida', 'Dwarka']],
  ['Ahmedabad', 3.5, ['SG Highway', 'Maninagar']],
  ['Coimbatore', 2.5, ['Avinashi Road', 'RS Puram']],
  ['Kochi', 2.5, ['Kakkanad', 'Edappally']],
  ['Lucknow', 2, ['Gomti Nagar']],
  ['Jaipur', 2, ['Vaishali Nagar']],
  ['Ranchi', 0.9, ['Lalpur']],
  ['Patna', 1, ['Rukanpura Road']],
  ['Siliguri', 0.6, ['Sevoke Road']],
  ['Salem', 0.6, ['Fairlands']],
  ['Guwahati', 0.8, ['GS Road']],
  ['Bhubaneswar', 0.9, ['Patia']],
  ['Nagpur', 1, ['Dharampeth']],
  ['Indore', 1, ['Vijay Nagar']],
  ['Visakhapatnam', 0.9, ['MVP Colony']],
  ['Mysuru', 0.7, ['Vijayanagar']],
  ['Thiruvananthapuram', 0.7, ['Kowdiar']],
  ['Madurai', 0.6, ['KK Nagar']],
  ['Tiruchirappalli', 0.5, ['Thillai Nagar']],
  ['Vijayawada', 0.6, ['Benz Circle']],
  ['Surat', 0.7, ['Vesu']],
]
const BK_FIRST = [
  'Meera',
  'Arjun',
  'Neha',
  'Rohit',
  'Ananya',
  'Karthik',
  'Priya',
  'Vikram',
  'Sneha',
  'Aditya',
  'Divya',
  'Rahul',
  'Kavya',
  'Siddharth',
  'Pooja',
  'Nikhil',
  'Shruti',
  'Varun',
  'Aishwarya',
  'Manish',
  'Ritu',
  'Sanjay',
  'Deepa',
  'Harish',
  'Lakshmi',
  'Gaurav',
  'Swati',
  'Amit',
  'Nandini',
  'Rajesh',
  'Tanvi',
  'Ishaan',
  'Farida',
  'Joseph',
  'Anjali',
  'Pranav',
  'Bhavya',
  'Kiran',
  'Mohit',
  'Sunita',
  'Debashish',
  'Arnab',
  'Sourav',
  'Rituparna',
  'Vignesh',
  'Meenakshi',
  'Suresh',
  'Radhika',
  'Imran',
  'Zoya',
  'Harpreet',
  'Gurpreet',
  'Alok',
  'Vandana',
]
const BK_LAST = [
  'Joshi',
  'Reddy',
  'Verma',
  'Anand',
  'Menon',
  'Nair',
  'Krishnan',
  'Iyer',
  'Sharma',
  'Gupta',
  'Patel',
  'Rao',
  'Kulkarni',
  'Deshpande',
  'Bose',
  'Sen',
  'Mehta',
  'Kapoor',
  'Chawla',
  'Pillai',
  'Das',
  'Mishra',
  'Agarwal',
  'Bhat',
  'Shetty',
  'Banerjee',
  'Chatterjee',
  'Ghosh',
  'Dutta',
  'Mukherjee',
  'Naidu',
  'Subramanian',
  'Venkatesh',
  'Hegde',
  'Kamath',
  'Shah',
  'Trivedi',
  'Desai',
  'Jain',
  'Malhotra',
  'Khanna',
  'Sethi',
  'Bajaj',
  'Sinha',
  'Thakur',
  'Yadav',
  'Mahapatra',
  'Sahoo',
  'Gogoi',
  'Baruah',
  'Panda',
]
const BK_PROJECTS = [
  'Prestige Lakeside Habitat',
  'Brigade Cornerstone',
  'Sobha Dream Acres',
  'Godrej Woodsman',
  'My Home Avatar',
  'Aparna Sarovar',
  'Casagrand Zenith',
  'Purva Westend',
  'Kolte Patil Life Republic',
  'Lodha Amara',
  'Runwal Greens',
  'DLF The Ultima',
  'ATS Kocoon',
  'Salarpuria Sattva',
  'Mahindra Windchimes',
  'Tata Promont',
  'Shriram Greenfield',
  'Hiranandani Estate',
  'Embassy Springs',
  'Godrej Nest',
  'Adani Shantigram',
  'Puravankara Silversands',
  'Rohan Abhilasha',
  'Merlin Elita',
  'Srijan Eternis',
  'Casagrand Royale',
  'Ramky Towers',
  'Mantri Webcity',
  'Oberoi Splendor',
  'Vatika City',
]
// staff pools, sized to the book and not round
const initial = () => String.fromCharCode(65 + Math.floor(R() * 26))
const person = (used) => {
  let n
  do {
    n = `${initial()}. ${pick(BK_LAST)}`
  } while (used.has(n))
  used.add(n)
  return n
}
const pool = (n, used) => Array.from({ length: n }, () => person(used))
const USED = new Set([
  'S. Qadri',
  'M. Venkat',
  'S. Naidu',
  'F. Ansari',
  'R. Gowda',
  'M. Khan',
  'A. Sinha',
  'P. Rane',
  'T. Basu',
  'P. Shah',
  'R. Kachhap',
  'A. Menon',
  'V. Iyer',
  'D. Kaur',
  'J. Thomas',
  'K. Menon',
  'L. Bhat',
  'H. Kolkur',
])
export const BK_STAFF = {
  pm: pool(173, USED),
  designer: pool(338, USED),
  cm: pool(71, USED),
  sales: pool(118, USED),
  planner: pool(14, USED),
  qc: pool(22, USED),
  im: pool(39, USED),
  si: pool(52, USED),
  me: pool(27, USED),
}
// city‑bound staff: each PM, designer, CM, IM and SI belongs to one city, allocated by the city's share
function allocate(list) {
  const out = {}
  let i = 0
  const tot = BK_CITIES.reduce((a, c) => a + c[1], 0)
  for (const [city, share] of BK_CITIES) {
    const n = Math.max(1, Math.round((share / tot) * list.length))
    out[city] = list.slice(i, i + n)
    i += n
    if (!out[city].length) out[city] = [list[i % list.length]]
  }
  return out
}
const BY_CITY = {
  pm: allocate(BK_STAFF.pm),
  designer: allocate(BK_STAFF.designer),
  cm: allocate(BK_STAFF.cm),
  im: allocate(BK_STAFF.im),
  si: allocate(BK_STAFF.si),
  me: allocate(BK_STAFF.me),
}

const BK_IDX = Object.fromEntries(ST_PLAN.map(([id], i) => [id, i]))
const PHASE_OF = Object.fromEntries(TASKS.map((t) => [t.id, t.phase]))
// slips: mostly ours, by design; the customer is the smaller share
const REASONS_US = [
  ['design.designer_capacity', 9],
  ['design.qc_rejection', 7],
  ['design.measurement_error', 4],
  ['design.quote_drawing_mismatch', 5],
  ['factory.slot_moved', 8],
  ['factory.material_shortfall', 7],
  ['factory.file_error', 3],
  ['site.crew_availability', 6],
  ['site.access_society', 4],
  ['site.damage_transit_site', 3],
  ['supply.vendor_late', 4],
  ['supply.short_shipment', 3],
  ['process.handoff', 2],
]
const REASONS_CUSTOMER = [
  ['customer.payment_held', 6],
  ['customer.site_not_ready', 5],
  ['customer.change_of_mind', 4],
  ['customer.unreachable', 3],
]
const PHASE_REASONS = {
  design: [
    'design.designer_capacity',
    'design.qc_rejection',
    'design.measurement_error',
    'design.quote_drawing_mismatch',
    'customer.change_of_mind',
    'customer.unreachable',
    'process.handoff',
  ],
  production: [
    'factory.slot_moved',
    'factory.material_shortfall',
    'factory.file_error',
    'supply.vendor_late',
    'customer.payment_held',
    'customer.site_not_ready',
    'process.handoff',
  ],
  installation: [
    'site.crew_availability',
    'site.access_society',
    'site.damage_transit_site',
    'supply.short_shipment',
    'customer.site_not_ready',
    'process.handoff',
  ],
}
const reasonFor = (phase) => {
  const ours = chance(0.7)
  const cands = (ours ? REASONS_US : REASONS_CUSTOMER).filter(([id]) => PHASE_REASONS[phase].includes(id))
  return cands.length ? weighted(cands) : PHASE_REASONS[phase][0]
}
const SLIP_TASKS = {
  design: ['site_measurement', 'design_3d_quote_finalisation', 'drawings_quality_check', 'design_sign_off'],
  production: ['reviewed_files', 'production_start', 'produced', 'dispatch'],
  installation: ['deliver_at_site', 'carcass_assembly', 'shutter_assembly', 'installation', 'installation_quality_check'],
}

export const BK_SKIPPED = {}
export function generateScaleBook() {
  const out = []
  const codes = new Set()
  let seq = 0
  const stagesLive = [
    ['booked_unmeasured', 8],
    ['design', 30],
    ['production', 30],
    ['installation', 24],
    ['ready', 8],
  ]
  const stagesClosed = [
    ['handed', 69],
    ['cancelled', 31],
  ]
  const total = 1287
  const live = 1004
  for (let i = 0; i < total; i++) {
    seq++
    const [city, , showrooms] = weighted(BK_CITIES.map((c) => [c, c[1]]))
    const showroom = `HomeLane ${pick(showrooms)}`
    const config = weighted([
      ['2 BHK', 3],
      ['3 BHK', 5],
      ['4 BHK', 2],
    ])
    const value =
      (config === '2 BHK' ? between(6, 9) : config === '3 BHK' ? between(8, 12) : between(11, 16)) * 100000 + between(0, 99) * 1000
    const name = `${pick(BK_FIRST)} ${pick(BK_LAST)}`
    let code
    do {
      code = `${city.slice(0, 3)}-${String.fromCharCode(65 + between(0, 25))}-${String(3011000000 + seq * 7919 + between(0, 999)).slice(-10)}`
    } while (codes.has(code))
    codes.add(code)
    const team = {
      pm: pick(BY_CITY.pm[city]),
      designer: pick(BY_CITY.designer[city]),
      cm: pick(BY_CITY.cm[city]),
      planner: pick(BK_STAFF.planner),
      qc: pick(BK_STAFF.qc),
      im: pick(BY_CITY.im[city]),
      si: pick(BY_CITY.si[city]),
    }
    const isLive = i < live
    const stage = weighted(isLive ? stagesLive : stagesClosed)
    const sessions = between(2, 4),
      versions = weighted([
        [2, 3],
        [3, 5],
        [4, 5],
        [5, 3],
        [6, 2],
        [7, 1],
        [8, 1],
      ])
    const mood = weighted([
      [['engaged', 'calm', 'calm'], 5],
      [['engaged', 'engaged', 'delighted'], 4],
      [['calm', 'calm', 'calm'], 4],
      [['delighted', 'engaged', 'calm'], 3],
      [['calm', 'calm', 'anxious'], 2],
      [['engaged', 'anxious', 'frustrated'], 1],
    ])
    const base = {
      code,
      name,
      city,
      showroom,
      project: pick(BK_PROJECTS),
      config,
      value,
      team,
      sessions,
      versions,
      tags: [pick(['first_home', 'kids', 'wfh', 'relocating', 'referral', 'channel_partner', 'repeat', 'occupied', 'elderly'])],
      mood,
      snags: 0,
    }
    if (chance(0.5))
      base.driver = [
        pick(['move_in', 'lease_end', 'griha_pravesh', 'possession', 'school', 'wedding']),
        weighted([
          [between(-2, 4), 1],
          [between(6, 40), 5],
        ]),
      ]
    // how far along, and the slips on the way
    let doneUpTo = null,
      slips = [],
      open = null,
      archetypes = [],
      cancelled = null,
      nps = null,
      cold = []
    const troubled = chance(0.35)
    const slipOn = (phase, n) => {
      const tasks = SLIP_TASKS[phase].slice()
      for (let k = 0; k < n && tasks.length; k++) {
        const t = tasks.splice(between(0, tasks.length - 1), 1)[0]
        const esc = chance(0.06)
        slips.push(
          esc ? [t, between(1, 4), reasonFor(phase), 50, 'escalate'] : [t, between(1, 4), reasonFor(phase), pick([2, 3, 4, 6, 20])]
        )
      }
    }
    if (stage === 'booked_unmeasured') {
      doneUpTo = null
    } else if (stage === 'design') {
      doneUpTo = pick([
        'site_measurement',
        'space_planning_done',
        'design_3d_quote_finalisation',
        'first_cut_qc_approval',
        'site_masking',
        'final_design_qc_uploaded',
        'drawings_quality_check',
        'design_sign_off',
      ])
      if (troubled) slipOn('design', between(1, 2))
      if (troubled && chance(0.3)) archetypes.push('measurement_error')
    } else if (stage === 'production') {
      doneUpTo = pick([
        'ready_to_produce',
        'factory_assigned',
        'reviewed_files',
        'production_start',
        'kom_task',
        'hds_phase1_start',
        'hds_phase1_end',
        'produced',
        'procured',
        'dispatch_payment_milestone',
        'dispatch',
      ])
      if (troubled) {
        slipOn('design', chance(0.5) ? 1 : 0)
        slipOn('production', between(1, 2))
      }
      if (troubled && chance(0.35)) archetypes.push(pick(['coordination_gap', 'additional_order', 'ceiling_redo', 'vendor_late']))
    } else if (stage === 'installation') {
      doneUpTo = pick([
        'deliver_at_site',
        'segregation',
        'carcass_assembly',
        'shutter_assembly',
        'hds_phase2_start',
        'hds_phase2_end',
        'installation',
      ])
      base.snags = between(0, 6)
      if (troubled) {
        slipOn('production', chance(0.5) ? 1 : 0)
        slipOn('installation', between(1, 2))
      }
      if (troubled && chance(0.4))
        archetypes.push(pick(['short_shipment', 'sequence_broken', 'sketchup_clash', 'society_hours', 'coordination_gap']))
      if (chance(0.22))
        archetypes.push(
          weighted([
            ['transit_damage', 5],
            ['drill_error', 4],
            ['measurement_remake', 2],
            ['panelling_moulding', 2],
          ])
        )
    } else if (stage === 'ready') {
      doneUpTo = pick(['installation', 'installation_quality_check', 'ready_for_handover'])
      base.snags = between(1, 8)
      if (troubled) slipOn('installation', between(1, 2))
      if (chance(0.3))
        archetypes.push(
          weighted([
            ['drill_error', 4],
            ['post_install_damage', 4],
            ['paint_inferior', 3],
            ['transit_damage', 3],
            ['measurement_remake', 2],
            ['panelling_moulding', 2],
          ])
        )
    } else if (stage === 'handed') {
      doneUpTo = 'handover'
      base.snags = between(0, 6)
      nps = weighted([
        [10, 3],
        [9, 5],
        [8, 4],
        [7, 3],
        [6, 2],
        [5, 1],
        [3, 1],
      ])
      if (troubled) {
        slipOn(pick(['design', 'production', 'installation']), between(1, 3))
      }
      if (chance(0.28))
        archetypes.push(
          weighted([
            ['drill_error', 4],
            ['post_install_damage', 4],
            ['paint_inferior', 3],
            ['transit_damage', 4],
            ['measurement_remake', 3],
            ['panelling_moulding', 2],
          ])
        )
    } else if (stage === 'cancelled') {
      doneUpTo = chance(0.55) ? null : chance(0.7) ? 'site_measurement' : 'space_planning_done'
      cancelled = {
        after: between(6, 40),
        reason: pick([
          'Customer went to a local carpenter; quote 30% lower without GST',
          'Customer postponed the interiors; possession delayed',
          'Customer chose another brand after comparing quotes',
          'Family decision; did not want to proceed beyond the booking',
        ]),
        text: pick([
          'We have decided to go with a local carpenter. Please close the order; we understand the booking amount is not refundable.',
          'Our possession is delayed by a year. We will not proceed for now.',
          'We compared two more quotes and have decided to go elsewhere. Thank you for the design.',
        ]),
      }
    }
    // order‑book cold signals on live homes under 20% paid
    if (isLive && (stage === 'booked_unmeasured' || stage === 'design') && chance(0.38)) {
      cold = [pick(['a1_unpaid', 'discount', 'competitor', 'silence'])]
      if (chance(0.4)) cold.push(pick(['a1_unpaid', 'discount', 'competitor', 'silence']))
      cold = [...new Set(cold)]
    }
    if (isLive && stage !== 'booked_unmeasured' && chance(0.03)) base.unanswered = true
    if (isLive && ['production', 'installation', 'ready'].includes(stage) && chance(0.03)) base.harsh = true
    // dates: the booking sits far enough back for everything done to have happened, and the next task to be still ahead
    const doneIdx = doneUpTo ? BK_IDX[doneUpTo] : -1
    slips = slips.filter((s) => BK_IDX[s[0]] <= doneIdx) // a slip can only sit on a task that has happened
    const cum = slips.reduce((a, s) => a + s[1], 0)
    const nextOff = ST_PLAN[doneIdx + 1] ? ST_PLAN[doneIdx + 1][1] : ST_OFF.handover + 10
    const lastOff = doneUpTo ? ST_OFF[doneUpTo] : 0
    let bookedAgo
    if (stage === 'handed') bookedAgo = lastOff + cum + between(1, 80)
    else if (stage === 'cancelled') bookedAgo = Math.max(lastOff + cum + 2, cancelled.after + between(1, 45))
    else if (troubled && chance(0.4) && doneUpTo) {
      const phase = PHASE_OF[ST_PLAN[doneIdx + 1][0]] || 'production'
      open = { days: between(2, 6), reason: reasonFor(phase), hours: pick([2, 3, 5]) }
      bookedAgo = nextOff + cum + between(1, 6)
    } else if (isLive && doneUpTo && chance(0.04) && nextOff > lastOff) {
      bookedAgo = nextOff + cum + 1
      base.todaySlip = true
    } // surfaced yesterday; the ask is live
    else bookedAgo = lastOff + cum + between(0, Math.max(0, nextOff - lastOff - 1))
    const spec = {
      ...base,
      todaySlip: base.todaySlip || undefined,
      created: -(bookedAgo + between(8, 40)),
      booked: -bookedAgo,
      doneUpTo,
      slips,
      open,
      archetypes,
      cancelled,
      nps,
      cold,
    }
    if (open && open.reason === 'customer.payment_held') open.payment = doneIdx >= BK_IDX.produced ? 'balance' : 'pre_production'
    try {
      out.push(compileStory(spec, 100 + seq))
    } catch (e) {
      const k = `${stage}: ${String(e.message)
        .replace(/^[^:]+: /, '')
        .replace(/\d{4}-\d{2}-\d{2}/g, 'DATE')
        .slice(0, 70)} @ ${String(e.stack || '').split('\n')[1] || ''}`.slice(0, 160)
      BK_SKIPPED[k] = (BK_SKIPPED[k] || 0) + 1
    }
  }
  return out
}
