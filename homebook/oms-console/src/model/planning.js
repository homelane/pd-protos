import { diffDays, addDays, isoDate } from '../lib/dates.js'
import { billFor } from '../data/bill.js'
import { bomFor } from '../data/bom.js'

// Planning: the central teams' work. The system proposes, a person verifies. Control Tower owns the
// factory and the production slot; HDS owns the site‑services vendors. Every proposal is an event
// with the rule that produced it and its reasons; confirming or changing it is another event by a
// person. The same module aggregates load per factory and per vendor, so the teams see what they
// are steering. Factories, vendors and capacities are synthetic. [PROPOSED]

export const FACTORIES = [
  {
    id: 'bommasandra',
    label: 'Bommasandra Unit',
    city: 'Bengaluru',
    engagement: 'Own',
    serves: ['Bengaluru', 'Chennai', 'Coimbatore', 'Kochi', 'Salem', 'Mysuru', 'Hubli'],
    panelsPerDay: 900,
    homesPerDay: 4,
  },
  {
    id: 'chakan',
    label: 'Chakan Unit',
    city: 'Pune',
    engagement: 'Own',
    serves: ['Pune', 'Mumbai', 'Ahmedabad', 'Nagpur', 'Surat', 'Indore'],
    panelsPerDay: 800,
    homesPerDay: 4,
  },
  {
    id: 'shamshabad',
    label: 'Shamshabad Partner Unit',
    city: 'Hyderabad',
    engagement: 'Leased Line',
    serves: ['Hyderabad', 'Vijayawada', 'Visakhapatnam', 'Warangal'],
    panelsPerDay: 600,
    homesPerDay: 3,
  },
  {
    id: 'dankuni',
    label: 'Dankuni Partner Unit',
    city: 'Kolkata',
    engagement: 'Leased Line',
    serves: ['Kolkata', 'Patna', 'Ranchi', 'Siliguri', 'Guwahati', 'Bhubaneswar'],
    panelsPerDay: 500,
    homesPerDay: 2,
  },
  {
    id: 'manesar',
    label: 'Manesar Partner Unit',
    city: 'Delhi NCR',
    engagement: 'Leased Line',
    serves: ['Delhi NCR', 'Jaipur', 'Lucknow', 'Chandigarh', 'Dehradun'],
    panelsPerDay: 600,
    homesPerDay: 3,
  },
]
export const FACTORY_BY_ID = Object.fromEntries(FACTORIES.map((f) => [f.id, f]))
export const FACTORY_BY_LABEL = Object.fromEntries(FACTORIES.map((f) => [f.label, f]))
export const factoryForCity = (city) => FACTORIES.find((f) => f.serves.includes(city)) || FACTORIES[0]

export const VENDORS = [
  { id: 'nova', label: 'Nova Ceilings', kind: 'false_ceiling', jobsPerDay: 3 },
  { id: 'gyproc', label: 'Gyproc Partners', kind: 'false_ceiling', jobsPerDay: 3 },
  { id: 'ceilcraft', label: 'Ceilcraft', kind: 'false_ceiling', jobsPerDay: 2 },
  { id: 'sparkline', label: 'Sparkline Electricals', kind: 'electrical', jobsPerDay: 4 },
  { id: 'voltworks', label: 'Volt Works', kind: 'electrical', jobsPerDay: 3 },
  { id: 'colourworks', label: 'Colourworks', kind: 'painting', jobsPerDay: 3 },
  { id: 'brushroll', label: 'Brush & Roll', kind: 'painting', jobsPerDay: 3 },
  { id: 'stonecraft', label: 'Stonecraft Tops', kind: 'countertop', jobsPerDay: 2 },
  { id: 'granite', label: 'Granite Works', kind: 'countertop', jobsPerDay: 2 },
  { id: 'sparkline_fx', label: 'Sparkline Electricals', kind: 'fixtures', jobsPerDay: 4 },
  { id: 'voltworks_fx', label: 'Volt Works', kind: 'fixtures', jobsPerDay: 3 },
]
export const vendorsFor = (kind) => VENDORS.filter((v) => v.kind === kind)

// What the adopted context file tells the rules. Defaults until a person adopts a version; then the rules
// read it, and every proposal names the version that shaped it.
const GUIDANCE_DEFAULTS = { version: null, slotLeadDays: 3, slotLeadWhy: null, avoidVendors: [], avoidWhy: {}, sheetsByConfig: {} }
export const GUIDANCE = { ...GUIDANCE_DEFAULTS }
export function applyGuidance(g, version) {
  for (const k of Object.keys(GUIDANCE)) delete GUIDANCE[k]
  Object.assign(GUIDANCE, GUIDANCE_DEFAULTS, g || {}, { version: version == null ? null : version })
  return GUIDANCE
}
const ctxTag = () => (GUIDANCE.version ? ` · context v${GUIDANCE.version}` : '')
export const PROPOSAL_TEAMS = { factory: 'control_tower', slot: 'control_tower', vendor: 'hds' }
export const PROPOSAL_LABEL = { factory: 'Factory', slot: 'Production slot', vendor: 'Vendor' }
const PRODUCTION_DAYS = 6
const CARRY_DAYS = 21 // a home is in a unit's hands from R2P to dispatch, about three weeks; 170 panels is an average home
const BOARD_SQFT = 32 // one 8 × 4 board

// ---- what a home asks of a factory
export function homeCut(s) {
  // a SpaceCraft design with sizes: the real cut list, nested onto sheets
  if (s.design && s.design.rooms && s.design.rooms.some((r) => (r.modules || []).some((m) => m.w && m.h && m.d))) {
    const b = bomFor(s)
    if (b)
      return {
        panels: b.panels,
        boards: b.sheets,
        bandMetres: b.edgeBand.frontMetres + b.edgeBand.carcassMetres,
        modules: b.modules,
        source: 'cut list',
      }
  }
  const b = billFor(s)
  const c = b ? b.cut : { panels: 120, carcassSqft: 500, frontSqft: 220, bandMetres: 300 }
  return {
    panels: c.panels,
    boards: Math.ceil((c.carcassSqft + c.frontSqft) / BOARD_SQFT),
    bandMetres: Math.round(c.bandMetres),
    modules: c.modules || 0,
    source: 'estimate',
  }
}
const factoryOf = (s) => (s.factory && (FACTORY_BY_LABEL[s.factory.primary] || FACTORIES.find((f) => f.id === s.factory.primary))) || null
const prodWindow = (s) => {
  const start = s.tasks.production_start.actual || s.tasks.production_start.expected || s.tasks.production_start.planned
  const end = s.tasks.produced.actual || s.tasks.produced.expected || (start ? addDays(start, PRODUCTION_DAYS) : null)
  return start && end ? { start, end, days: Math.max(1, diffDays(end, start)) } : null
}
const inProduction = (s) => !!s.tasks.ready_to_produce.actual && !s.tasks.dispatch.actual && s.status !== 'cancelled'

// ---- the rules
export function proposeFactory(s, states) {
  const cands = FACTORIES.filter((f) => f.serves.includes(s.site.city))
  const pool = cands.length ? cands : FACTORIES
  const load = (f) => states.filter((x) => inProduction(x) && factoryOf(x) && factoryOf(x).id === f.id).length
  // how many homes a unit can carry at once: its panels a day over the weeks a home is in its hands, at an average home's panels
  const carry = (f) => Math.round((f.panelsPerDay * CARRY_DAYS) / 170)
  const scored = pool.map((f) => ({ f, n: load(f), pct: Math.round((load(f) / carry(f)) * 100) })).sort((a, b) => a.pct - b.pct)
  const best = scored[0]
  const reasons = [
    cands.length ? `Serves ${s.site.city}` : `No unit serves ${s.site.city}; least loaded unit`,
    `${best.n} homes in production, ${best.pct}% of what it can carry`,
    `${best.f.engagement === 'Own' ? 'Own unit' : 'Leased line'}${scored[1] ? `; ${scored[1].f.label} at ${scored[1].pct}%` : ''}`,
  ]
  return { kind: 'factory', value: best.f.id, label: best.f.label, reasons, rule: 'least loaded unit serving the city' }
}
export function proposeSlot(s, states, today) {
  const f = factoryOf(s) || factoryForCity(s.site.city)
  const cut = homeCut(s)
  const perDay = Math.ceil(cut.panels / PRODUCTION_DAYS)
  const lead = GUIDANCE.slotLeadDays || 3 // files received and reviewed; the context file can lengthen it
  const earliest = addDays(s.tasks.ready_to_produce.actual || today, lead)
  const start = earliest > today ? earliest : today
  const load = factoryLoad(states, f, start, 21)
  let day = start
  for (let i = 0; i < 21; i++) {
    const d = addDays(start, i)
    const used = load[isoDate(d)] || 0
    if (used + perDay <= f.panelsPerDay) {
      day = d
      break
    }
  }
  const used = load[isoDate(day)] || 0
  return {
    kind: 'slot',
    value: isoDate(day),
    label: `${isoDate(day)} at ${f.label}`,
    reasons: [
      `${cut.panels} panels, ${cut.boards} boards${cut.source === 'cut list' ? ' from the cut list' : ''}; about ${perDay} panels a day over ${PRODUCTION_DAYS} days`,
      `${f.label} has ${used} of ${f.panelsPerDay} panels booked that day`,
      diffDays(day, start) ? `First day with room; ${diffDays(day, start)} days after files clear` : 'First day after files clear',
      ...(GUIDANCE.version && lead !== 3
        ? [
            `Context v${GUIDANCE.version}: files take ${lead} days to clear, not 3${GUIDANCE.slotLeadWhy ? `; ${GUIDANCE.slotLeadWhy}` : ''}`,
          ]
        : []),
    ],
    rule: `first day with panel capacity after files clear${ctxTag()}`,
  }
}
export function proposeVendor(s, service, states) {
  const pool = vendorsFor(service.kind)
  if (!pool.length) return null
  const rating = (v) => {
    const r = states.flatMap((x) => x.ratings.filter((y) => y.partyLabel && y.partyLabel.startsWith(v.label)))
    return r.length ? r.reduce((a, y) => a + y.stars, 0) / r.length : null
  }
  const jobs = (v) =>
    states.filter(
      (x) =>
        x.status !== 'cancelled' &&
        x.site.city === s.site.city &&
        x.services.some((sv) => sv.vendor === v.label && !(sv.doneAt && sv.inspected))
    ).length
  const scored = pool
    .map((v) => ({ v, jobs: jobs(v), rating: rating(v) }))
    .map((x) => ({ ...x, avoid: (GUIDANCE.avoidVendors || []).includes(x.v.label) }))
    .map((x) => ({ ...x, score: (x.rating || 3.5) - x.jobs / (x.v.jobsPerDay * 5) - (x.avoid ? 2 : 0) }))
    .sort((a, b) => b.score - a.score)
  const best = scored[0]
  const skipped = scored.find(
    (x) =>
      x.avoid &&
      x !== best &&
      (x.rating || 3.5) - x.jobs / (x.v.jobsPerDay * 5) > (best.rating || 3.5) - best.jobs / (best.v.jobsPerDay * 5)
  )
  return {
    kind: 'vendor',
    value: best.v.label,
    label: best.v.label,
    serviceId: service.id,
    reasons: [
      `${best.jobs} open jobs in ${s.site.city}, capacity ${best.v.jobsPerDay} a day`,
      best.rating ? `Rated ${best.rating.toFixed(1)} by our project managers` : 'No rating yet',
      scored[1]
        ? `${scored[1].v.label}: ${scored[1].jobs} jobs${scored[1].rating ? `, ${scored[1].rating.toFixed(1)}` : ''}`
        : 'Only vendor for this work',
      ...(skipped
        ? [
            `Context v${GUIDANCE.version}: ${skipped.v.label} passed over${GUIDANCE.avoidWhy && GUIDANCE.avoidWhy[skipped.v.label] ? `, ${GUIDANCE.avoidWhy[skipped.v.label]}` : ''}`,
          ]
        : []),
    ],
    rule: `least loaded vendor in the city, rating breaks ties${ctxTag()}`,
  }
}

// ---- aggregates the teams steer by
export function factoryLoad(states, f, from, days) {
  const out = {}
  for (const s of states) {
    if (!inProduction(s)) continue
    const fo = factoryOf(s)
    if (!fo || fo.id !== f.id) continue
    const w = prodWindow(s)
    if (!w) continue
    const perDay = Math.ceil(homeCut(s).panels / w.days)
    for (let i = 0; i < days; i++) {
      const d = addDays(from, i)
      if (d >= w.start && d < w.end) out[isoDate(d)] = (out[isoDate(d)] || 0) + perDay
    }
  }
  return out
}
export function factoryPlan(states, today, days = 14) {
  return FACTORIES.map((f) => {
    const homes = states.filter((s) => inProduction(s) && factoryOf(s) && factoryOf(s).id === f.id)
    const stage = (s) => (s.tasks.produced.actual ? 'produced' : s.tasks.production_start.actual ? 'producing' : 'files')
    const byStage = {
      files: homes.filter((s) => stage(s) === 'files').length,
      producing: homes.filter((s) => stage(s) === 'producing').length,
      produced: homes.filter((s) => stage(s) === 'produced').length,
    }
    const cut = homes.reduce(
      (a, s) => {
        const c = homeCut(s)
        a.panels += c.panels
        a.boards += c.boards
        a.bandMetres += c.bandMetres
        return a
      },
      { panels: 0, boards: 0, bandMetres: 0 }
    )
    const load = factoryLoad(states, f, today, days)
    const day = Array.from({ length: days }, (_, i) => {
      const d = addDays(today, i)
      const k = isoDate(d)
      const on = homes.filter((s) => {
        const w = prodWindow(s)
        return w && d >= w.start && d < w.end
      })
      return {
        day: d,
        key: k,
        homes: on.length,
        panels: load[k] || 0,
        boards: Math.ceil((load[k] || 0) / 7),
        capacity: f.panelsPerDay,
        pct: Math.round(((load[k] || 0) / f.panelsPerDay) * 100),
      }
    })
    const todayRow = day[0]
    return {
      ...f,
      homes,
      n: homes.length,
      byStage,
      cut,
      day,
      today: todayRow,
      utilisation: Math.round(day.slice(0, 7).reduce((a, x) => a + x.pct, 0) / 7),
      producedWaiting: homes.filter((s) => s.tasks.produced.actual && !s.tasks.dispatch.actual).length,
    }
  })
}
export function vendorPlan(states, today, days = 14) {
  return VENDORS.map((v) => {
    const jobs = states.flatMap((s) =>
      s.status === 'cancelled' ? [] : s.services.filter((sv) => sv.vendor === v.label && sv.kind === v.kind).map((sv) => ({ s, sv }))
    )
    const due = ({ s, sv }) =>
      sv.when !== 'after_install' ||
      !!s.tasks.installation.actual ||
      (s.tasks.installation.expected && diffDays(s.tasks.installation.expected, today) <= 14)
    const open = jobs.filter((j) => !(j.sv.doneAt && j.sv.inspected) && due(j))
    const state = ({ sv }) =>
      sv.doneAt && !sv.inspected ? 'redo' : sv.doneAt ? 'done' : sv.startedAt ? 'in_progress' : sv.scheduledFor ? 'scheduled' : 'ordered'
    const by = { ordered: 0, scheduled: 0, in_progress: 0, redo: 0, done: 0 }
    for (const j of jobs) by[state(j)]++
    const ratings = states.flatMap((s) => s.ratings.filter((r) => r.partyLabel && r.partyLabel.startsWith(v.label)))
    const rating = ratings.length ? ratings.reduce((a, r) => a + r.stars, 0) / ratings.length : null
    const cities = [...new Set(open.map(({ s }) => s.site.city))]
    const day = Array.from({ length: days }, (_, i) => {
      const d = addDays(today, i)
      const on = open.filter(({ sv }) => {
        const st = sv.startedAt || sv.scheduledFor
        return st && diffDays(d, st) >= 0 && diffDays(d, st) < 3
      }).length
      return { day: d, key: isoDate(d), jobs: on, capacity: v.jobsPerDay, pct: Math.round((on / v.jobsPerDay) * 100) }
    })
    return {
      ...v,
      jobs,
      open,
      n: open.length,
      by,
      rating,
      ratings: ratings.length,
      cities,
      day,
      homes: [...new Set(open.map(({ s }) => s.id))],
    }
  })
}
// Proposals waiting on a team, across the scope.
export function pendingProposals(states, team = null) {
  return states
    .flatMap((s) => s.proposals.filter((p) => p.status === 'pending' && (!team || p.team === team)).map((p) => ({ ...p, s })))
    .sort((a, b) => a.at - b.at)
}
