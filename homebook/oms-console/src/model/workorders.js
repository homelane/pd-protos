// Vendor work orders (PD, 16 Oct 2026): every job a partner firm does on a home, from HomeLane's purchase order to the
// firm's payment, in one shape the vendor app, InsitePro and Homebook all read.
//   - a site service HDS gave a vendor (false ceiling, electrical, countertop, fixtures…) is a work order under the
//     service's id: the service holds its window, start, done and inspection; the firm's side (accepted, crew, days
//     logged, paid) sits beside it;
//   - the modular installation is a work order the rules raise when production starts (work_order.raised, id INS);
//   - a direct-ship item (a chimney and hob from a supplier) is a supply order from its purchase order.
// Who moves each step: the firm accepts, names the crew, confirms the date, checks in at the site and logs each day,
// and says the work is done; the PM checks it on site; the payment follows the check. Amounts are the rate card's
// assumed rates until finance sets them. [PROPOSED]
import { WORK_ORDER_STAGES, SERVICE_KINDS, ITEM_STATUSES, ITEM_REQUEST_TYPES } from './vocab.js'
import { RATE_CARD } from '../data/rates.js'
import { bomFor, unitsOf } from '../data/bom.js'
import { addDays, diffDays } from '../lib/dates.js'
import { fmtD } from './rules.js'

// the firms that fit the modular work on site, by city [synthetic]
export const INSTALLERS = [
  { id: 'testworks', label: 'Test Works', cities: ['Bengaluru'], crews: 4 },
  { id: 'trueline', label: 'Trueline Fitters', cities: ['Bengaluru', 'Chennai'], crews: 3 },
  { id: 'squareset', label: 'Squareset Installations', cities: ['Hyderabad', 'Pune', 'Mumbai'], crews: 3 },
  { id: 'northfit', label: 'Northfit Crews', cities: ['Delhi NCR', 'Jaipur', 'Kolkata'], crews: 3 },
]
// how many site days a job takes, and what it pays [ASSUMED: the rate card's service rates, quantities from the home's
// size; Timeline's week of installation is 6 site days]
export const WO_DAYS = { installation: 6, false_ceiling: 4, electrical: 3, painting: 4, fixtures: 1, countertop: 2, civil: 3, supply: 1 }
const woRound = (n) => Math.round(n / 100) * 100
// the last site day of a job that starts on a day and takes n site days, Sundays off
export function woLastDay(from, n) {
  let d = addDays(from, 0),
    left = Math.max(1, n || 1)
  for (;;) {
    if (d.getDay() !== 0) left--
    if (!left) return d
    d = addDays(d, 1)
  }
}
const WO_WHEN = { before_install: 'Before the furniture arrives', with_install: 'On the fitted base units, during the installation', after_install: 'After the furniture is fitted' }
function woPrice(s, kind) {
  const sq = (s.site && s.site.sqft) || 1000
  const R = RATE_CARD.services
  switch (kind) {
    case 'installation': {
      let n = 0,
        units = 0
      try {
        const b = bomFor(s)
        n = b && b.cost ? (b.cost.install || 0) + (b.cost.consumables || 0) : 0
        units = (unitsOf(s).units || []).reduce((a, u) => a + (u.qty || 1), 0)
      } catch (e) {
        n = 0
      }
      if (!n) n = 40 * RATE_CARD.installPerModule
      return { amount: woRound(n), basis: `fitting and consumables for ${units ? `${units} units` : 'the modular units'}, at the rate card's assumed rates` }
    }
    case 'false_ceiling': {
      const a = Math.round(sq * 0.3)
      return { amount: woRound(a * R.ceiling_sqft), basis: `about ${a} sq ft of ceiling at ₹${R.ceiling_sqft} a sq ft` }
    }
    case 'electrical': {
      const n = Math.round(sq / 40)
      return { amount: woRound(n * R.electrical_point), basis: `about ${n} points at ₹${R.electrical_point} a point` }
    }
    case 'fixtures': {
      const n = Math.round(sq / 100)
      return { amount: woRound(n * R.electrical_point), basis: `about ${n} lights and fans at ₹${R.electrical_point} each` }
    }
    case 'painting': {
      const a = Math.round(sq * 2.5)
      return { amount: woRound(a * R.painting_sqft), basis: `about ${a} sq ft of wall at ₹${R.painting_sqft} a sq ft` }
    }
    case 'countertop': {
      const a = 32
      return {
        amount: woRound(a * (R.countertop_material_sqft + R.countertop_install_sqft)),
        basis: `about ${a} sq ft of stone, templated, supplied and fitted at ₹${R.countertop_material_sqft + R.countertop_install_sqft} a sq ft`,
      }
    }
    case 'civil':
      return { amount: woRound(3 * RATE_CARD.crewDay), basis: `3 crew days at ₹${RATE_CARD.crewDay}` }
    default:
      return { amount: null, basis: null }
  }
}
export const woPoNumber = (s, id) => `PO-${String(s.id).replace(/\D/g, '').slice(-10)}-${id}`

// the installation work order the rules raise when production starts: the city's least loaded crew firm
export function proposeInstaller(s, states) {
  const pool = INSTALLERS.filter((v) => v.cities.includes(s.site.city))
  const list = pool.length ? pool : INSTALLERS
  const load = (v) =>
    states.filter((x) => x.id !== s.id && x.workOrders && Object.values(x.workOrders).some((w) => w.vendor === v.label && !w.paidAt)).length
  const v = list.slice().sort((a, b) => load(a) / a.crews - load(b) / b.crews || a.label.localeCompare(b.label))[0]
  const p = woPrice(s, 'installation')
  const start = s.tasks.carcass_assembly && (s.tasks.carcass_assembly.expected || s.tasks.carcass_assembly.planned)
  const units = (() => {
    try {
      return unitsOf(s).units || []
    } catch (e) {
      return []
    }
  })()
  const rooms = [...new Set(units.map((u) => u.room).filter(Boolean))]
  return {
    id: 'INS',
    vendor: v.label,
    party: 'installer',
    kind: 'installation',
    title: 'Modular installation',
    scope: [
      rooms.length ? `Fit every modular unit: ${rooms.join(', ')}` : 'Fit every modular unit',
      'Shutters, handles and the final alignment',
      'Fit replacement parts as they arrive; fix the snags the PM raises',
      'Leave the site clean every day',
    ],
    amount: p.amount,
    basis: p.basis,
    po: woPoNumber(s, 'INS'),
    from: start ? new Date(start).toISOString().slice(0, 10) : null,
    days: WO_DAYS.installation,
    rule: `least loaded crew firm in ${s.site.city}: ${list.map((x) => `${x.label} ${load(x)} open`).join(', ')}`,
  }
}

// One home's work orders, every firm's, with the stage each is at and whose step is next.
export function workOrdersFor(s) {
  if (!s || !s.bookedAt) return []
  const W = s.workOrders || {}
  const out = []
  const services = s.services || []
  for (const sv of services) {
    if (!sv.vendor) continue
    const w = W[sv.id] || { id: sv.id, log: [], checks: [], crew: [] }
    const price = w.amount != null ? { amount: w.amount, basis: w.basis } : woPrice(s, sv.kind)
    out.push(
      woView(s, {
        ...w,
        id: sv.id,
        serviceId: sv.id,
        service: sv,
        kind: sv.kind,
        party: 'site_vendor',
        title: sv.label,
        vendor: sv.vendor,
        scope: w.scope && w.scope.length ? w.scope : [sv.label, WO_WHEN[sv.when] || WO_WHEN.after_install],
        amount: price.amount,
        basis: price.basis,
        po: w.po || woPoNumber(s, sv.id),
        raisedAt: sv.assignedAt || sv.orderedAt,
        from: w.from || sv.scheduledFor || null,
        days: w.days || WO_DAYS[sv.kind] || 2,
        startedAt: sv.startedAt || w.startedAt || null,
        completedAt: w.completedAt || (sv.doneAt && !sv.failedAt ? sv.doneAt : null),
        checkedAt: sv.inspectedAt || sv.failedAt || w.checkedAt || null,
        // a failed check stands until the vendor is back at the site for the redo
        passed: sv.inspected && sv.doneAt ? true : sv.failedAt && !sv.redo ? false : w.passed == null ? null : w.passed,
        checkNote: sv.failReason || w.checkNote || null,
        redo: !!sv.redo,
      })
    )
  }
  for (const w of Object.values(W)) {
    if (services.some((sv) => sv.id === w.id) || !w.raisedAt) continue
    out.push(woView(s, { ...w, serviceId: null, service: null }))
  }
  for (const x of Object.values(s.vendorItems || {})) {
    out.push(
      woView(s, {
        id: `SUP-${x.itemId}`,
        itemId: x.itemId,
        kind: 'supply',
        party: 'supplier',
        title: `Supply to site: ${String(x.itemId).replace(/_/g, ' and ')}`,
        vendor: x.vendor,
        scope: ['Deliver to the site on the day', 'Hand over to the PM with the delivery note'],
        amount: null,
        basis: null,
        po: x.ref || woPoNumber(s, x.itemId),
        raisedAt: x.raisedAt,
        from: x.eta,
        days: 1,
        log: [],
        checks: [],
        crew: [],
        acceptedAt: x.raisedAt,
        startedAt: x.dispatchedAt,
        completedAt: x.deliveredAt,
        checkedAt: x.deliveredAt,
        passed: x.deliveredAt ? true : null,
        paidAt: null,
        supply: x,
      })
    )
  }
  const order = { installation: 1, supply: 2 }
  return out.sort((a, b) => (order[a.kind] || 0) - (order[b.kind] || 0) || (a.raisedAt || 0) - (b.raisedAt || 0))
}

// the stage a work order is at, the step that comes next and whose it is, and when it is due
function woView(s, w) {
  const today = s.today
  const isIns = w.kind === 'installation'
  const isSup = w.kind === 'supply'
  const lastDay = w.from ? woLastDay(w.from, w.days || 1) : null
  // the PM signs the crew off once the customer has checked the work with them
  const iqc = s.tasks && s.tasks.installation_quality_check
  // (the crew's work: the day of that check once it is done, else three days for it; a site service: the next day)
  const iqcDay = iqc ? iqc.actual : null
  const checkDue = w.completedAt
    ? isIns
      ? iqcDay && iqcDay > w.completedAt
        ? addDays(iqcDay, 0)
        : addDays(w.completedAt, 3)
      : addDays(w.completedAt, 1)
    : null
  // the installation's own loose ends: the snags and the parts raised from site that the crew still has to fit
  const snags = isIns ? (s.snags || []).filter((x) => x.status !== 'closed') : []
  const items = isIns ? (s.itemRequests || []).filter((x) => x.status !== 'fitted') : []
  const stage = w.paidAt
    ? 'paid'
    : w.passed === true
      ? 'passed'
      : w.passed === false && !w.completedAt
        ? 'redo'
        : w.completedAt
          ? 'completed'
          : w.startedAt
            ? 'on_site'
            : w.scheduledAt || (w.service && w.service.scheduledFor && w.acceptedAt)
              ? 'scheduled'
              : w.crewAt
                ? 'crew'
                : w.acceptedAt
                  ? 'accepted'
                  : 'raised'
  let next = null
  const todayLogged = (w.log || []).some((x) => diffDays(x.at, today) === 0)
  if (isSup) {
    next =
      stage === 'raised' || stage === 'accepted'
        ? { who: 'vendor', what: 'Dispatch to the site', action: 'wo_dispatch', due: w.from ? addDays(w.from, -1) : null }
        : stage === 'on_site'
          ? { who: 'pm', what: 'Receive it at the site', action: null, due: w.from }
          : null
  } else if (stage === 'raised') next = { who: 'vendor', what: 'Accept the work order', action: 'wo_accept', due: w.raisedAt ? addDays(w.raisedAt, 1) : null }
  else if (stage === 'accepted') next = { who: 'vendor', what: 'Name the crew', action: 'wo_crew', due: w.from ? addDays(w.from, -2) : null }
  else if (stage === 'crew') next = { who: 'vendor', what: 'Confirm the start date', action: 'wo_schedule', due: w.from ? addDays(w.from, -2) : null }
  else if (stage === 'scheduled') next = { who: 'vendor', what: 'Check in at the site and log day 1', action: 'wo_day', due: w.from }
  else if (stage === 'on_site')
    next =
      lastDay && diffDays(today, lastDay) >= 0 && todayLogged
        ? { who: 'vendor', what: 'Say the work is done', action: 'wo_done', due: lastDay }
        : !todayLogged
          ? { who: 'vendor', what: `Log day ${(w.log || []).length + 1}`, action: 'wo_day', due: today, alt: { what: 'Say the work is done', action: 'wo_done' } }
          : { who: 'vendor', what: 'Say the work is done', action: 'wo_done', due: lastDay }
  else if (stage === 'completed')
    next = isIns
      ? { who: 'pm', what: 'Sign off the crew’s work', action: 'wo_check', due: checkDue }
      : { who: 'pm', what: 'Check the work on site', action: 'log_visit', prefill: { purpose: 'service_check', serviceId: w.id }, due: checkDue }
  else if (stage === 'redo') next = { who: 'vendor', what: `Redo: ${w.checkNote || 'what the PM sent back'}`, action: 'wo_day', due: addDays(w.checkedAt, 2) }
  else if (stage === 'passed') next = { who: 'finance', what: 'Payment on its way', action: null, due: addDays(w.checkedAt, 2) }
  // the crew's loose ends come before the sign-off
  const tasks = []
  for (const x of items)
    tasks.push({
      kind: 'item',
      id: x.id,
      what: `${ITEM_REQUEST_TYPES[x.type] || x.type}: ${x.qty} × ${String(x.part || '').toLowerCase()}${x.moduleId ? ` (${x.moduleId})` : ''}`,
      status: x.status,
      statusLabel: ITEM_STATUSES[x.status] || x.status,
      who: x.status === 'at_site' ? 'vendor' : 'factory',
      action: x.status === 'at_site' ? 'wo_item_fitted' : null,
      due: x.eta || null,
      note: x.note || null,
    })
  for (const x of snags)
    tasks.push({
      kind: 'snag',
      id: x.id,
      what: `Snag ${x.id}: ${x.product} · ${String(x.type).toLowerCase()}${x.room ? ` · ${x.room}` : ''}`,
      status: x.status,
      statusLabel: x.status === 'fixed' ? 'Fixed, waiting for the PM' : 'To fix',
      who: x.status === 'open' ? 'vendor' : 'pm',
      action: x.status === 'open' ? 'wo_snag_fixed' : null,
      due: x.raisedAt ? addDays(x.raisedAt, 2) : null,
      note: x.note || null,
    })
  const firstDay = (w.log || [])[0]
  const late = next && next.due && diffDays(next.due, today) < 0
  return {
    ...w,
    stage,
    stageLabel: isSup
      ? { raised: 'Ordered', accepted: 'Ordered', on_site: 'On its way', completed: 'Delivered', passed: 'Delivered', paid: 'Paid' }[stage] || stage
      : WORK_ORDER_STAGES[stage],
    lastDay,
    checkDue,
    next,
    late: !!late,
    tasks,
    days: w.days || 1,
    dayCount: (w.log || []).length,
    photos: (w.log || []).reduce((a, x) => a + (x.photos || 0), 0) + (w.completedPhotos || 0),
    onSiteSince: firstDay ? firstDay.at : w.startedAt || null,
    label: w.title || SERVICE_KINDS[w.kind] || w.kind,
    assumed: w.amount != null,
  }
}

// The firms with work on a home, cheaply (no prices): a vendor's scope reads this for every home.
export function woVendorsOf(s) {
  if (!s || !s.bookedAt) return []
  const v = new Set()
  for (const sv of s.services || []) if (sv.vendor) v.add(sv.vendor)
  for (const w of Object.values(s.workOrders || {})) if (w.vendor && w.raisedAt) v.add(w.vendor)
  for (const x of Object.values(s.vendorItems || {})) if (x.vendor) v.add(x.vendor)
  return [...v]
}
// Every work order across homes for one firm, with its home; the firm's app reads this.
export function jobsForVendor(states, vendor) {
  return states.flatMap((s) => workOrdersFor(s).filter((w) => w.vendor === vendor).map((w) => ({ ...w, home: s })))
}
// The firms with work orders across homes, busiest first.
export function vendorsWithJobs(states) {
  const c = {}
  for (const s of states)
    for (const w of workOrdersFor(s)) {
      const k = w.vendor
      if (!k) continue
      c[k] = c[k] || { vendor: k, open: 0, all: 0, kinds: new Set() }
      c[k].all++
      c[k].kinds.add(w.kind)
      if (w.stage !== 'paid' && !(w.kind === 'supply' && w.completedAt)) c[k].open++
    }
  return Object.values(c)
    .map((x) => ({ ...x, kinds: [...x.kinds] }))
    .sort((a, b) => b.open - a.open || b.all - a.all || a.vendor.localeCompare(b.vendor))
}
// the steps of a work order in order, done and to come, for both apps' job pages
export function woSteps(w) {
  const done = (at) => (at ? { at, done: true } : { at: null, done: false })
  if (w.kind === 'supply')
    return [
      { id: 'po', label: 'Purchase order raised', ...done(w.raisedAt) },
      { id: 'dispatch', label: 'Dispatched to the site', ...done(w.startedAt) },
      { id: 'delivered', label: 'Received at the site', ...done(w.completedAt) },
    ]
  const S = [
    { id: 'po', label: 'Purchase order raised by HomeLane', ...done(w.raisedAt), who: 'homelane' },
    { id: 'accept', label: 'Accepted', ...done(w.acceptedAt), who: 'vendor' },
    { id: 'crew', label: w.crew && w.crew.length ? `Crew: ${w.crew.join(', ')}` : 'Crew named', ...done(w.crewAt), who: 'vendor' },
    { id: 'date', label: w.from ? `Start ${fmtD(w.from)}, ${w.days} day${w.days === 1 ? '' : 's'} on site` : 'Start date confirmed', ...done(w.scheduledAt || (w.from && w.startedAt)), who: 'vendor' },
  ]
  const log = w.log || []
  log.forEach((x, i) =>
    S.push({ id: `day${i + 1}`, label: `Day ${i + 1}: ${x.photos} photo${x.photos === 1 ? '' : 's'} at the site${x.note ? ` · ${x.note}` : ''}`, at: x.at, done: true, who: 'vendor', photos: x.photos })
  )
  if (!log.length) S.push({ id: 'day1', label: 'Day 1 at the site: check in, photos', ...done(w.startedAt), who: 'vendor' })
  for (const t of w.tasks || []) S.push({ id: `${t.kind}-${t.id}`, label: `${t.what} · ${t.statusLabel}`, at: null, done: t.status === 'fitted' || t.status === 'closed', who: t.who, task: t })
  S.push({ id: 'done', label: 'Work done, with photos', ...done(w.completedAt || (w.passed ? w.checkedAt : null)), who: 'vendor' })
  for (const c of (w.checks || []).filter((c) => c.passed === false)) S.push({ id: `redo-${c.eid}`, label: `Sent back: ${c.note || 'redo'}`, at: c.at, done: true, who: 'pm', bad: true })
  if (w.passed === false && w.service) S.push({ id: 'redo', label: `Sent back: ${w.checkNote || 'redo'}`, at: w.checkedAt, done: true, who: 'pm', bad: true })
  S.push({ id: 'check', label: w.kind === 'installation' ? 'PM signs off the crew’s work' : 'PM checks the work on site', ...done(w.passed ? w.checkedAt : null), who: 'pm' })
  S.push({ id: 'paid', label: w.amount != null ? `Paid ₹${Number(w.paidAmount || w.amount).toLocaleString('en-IN')}` : 'Paid', ...done(w.paidAt), who: 'finance' })
  return S
}
export const woDue = (w) => (w.next ? w.next.due : null)
export const woWhose = (w) => (w.next ? w.next.who : null)
