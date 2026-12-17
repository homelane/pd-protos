// Data access for the console, on the platform layer. Same server semantics
// as before: the UI asks, the layer answers, scope is applied here.
import { FAULT_AREAS, FAULT_OF_KIND, FAULT_OF_FAMILY, faultOfRoot, faultAreasFor } from '../model/vocab.js'
import { clearPhotos } from './photos.js'
import { riskFor, cancelRisk, unansweredHours } from '../model/predict.js'
import { marginFor } from '../data/bill.js'
import { RATE_CARD } from '../data/rates.js'
import { createLedger } from '../model/ledger.js'
import { applyGuidance } from '../model/planning.js'
import { TESTSET_SNAPSHOT } from '../data/testset-snapshot.js'
import { isTestHome } from '../data/testset.js'
import { deriveBook, deriveOrder } from '../model/derive.js'
import { checkEdit, EDIT_BY_ID } from '../model/edits.js'
import { MODEL_TODAY, PERSONAS, PHASES, ORDER_TAGS } from '../model/vocab.js'
import { CUSTOMERS } from '../data/customers/index.js'
import { diffDays, monthKey } from './dates.js'
import { stageOf } from './stage.js'
import { woVendorsOf } from '../model/workorders.js'
import { customerEventsOf } from '../model/customer.js'

const DB = { ready: false, ledger: null, book: null, summaries: [], todayDate: null }
const LATENCY = 70
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// The sandbox: the same apps on the test journeys alone, on their own ledger, with a clock that moves.
// No seed book, no browser-kept events: the sandbox ledger is the only record.
export const SANDBOX =
  (typeof window !== 'undefined' && !!window.ROSTER_SANDBOX) ||
  (typeof process !== 'undefined' && !!process.env && process.env.ROSTER_MODE === 'sandbox')
// The model's day. Fixed on 12 Sep 2026 outside the sandbox; the sandbox's clock moves it.
let CLOCK = MODEL_TODAY
export const clockToday = () => CLOCK
// Looking back (16 Oct 2026): the book as it stood at a moment before today, read only. Every home is derived from its
// events up to that moment, against that day, so a finished journey can be walked step by step in the apps. Nothing
// can be recorded while looking back; the ledger stays as it is.
let REPLAY = null
const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
// the moment asked for counts once it is on or before the ledger's day (a page asks before the sandbox's day arrives)
const RP = () => (REPLAY && localDay(REPLAY) <= CLOCK ? REPLAY : null)
export const replayAt = () => RP()
export function modelToday() {
  return new Date((RP() ? localDay(RP()) : CLOCK) + 'T09:00:00')
}
function bookNow() {
  const at = RP()
  if (!at) return deriveBook(DB.ledger, DB.todayDate)
  const orders = DB.ledger
    .orderIds()
    .map((id) => DB.ledger.asOf(id, at))
    .filter((list) => list.some((e) => e.type === 'order.created'))
    .map((list) => deriveOrder(list, DB.todayDate))
  const byId = Object.fromEntries(orders.map((o) => [o.id, o]))
  return { orders, byId, actions: orders.flatMap((o) => o.actions.filter((a) => !a.snoozed)) }
}
function rebuildBook() {
  DB.todayDate = modelToday()
  DB.book = bookNow()
  DB.summaries = DB.book.orders.map(summaryOf)
}
// Look back to a moment (a Date or an ISO stamp) before today, or come back to today with null. True when it changed.
export function setReplay(at) {
  const t = at ? new Date(at) : null
  const next = t && !Number.isNaN(t.getTime()) ? t : null
  if ((next && REPLAY && next.getTime() === REPLAY.getTime()) || (!next && !REPLAY)) return false
  REPLAY = next
  if (DB.ready) rebuildBook()
  return true
}
// Move the day: every home is derived again against it. Returns true when it changed.
export function setClock(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || '')) || iso === CLOCK) return false
  CLOCK = iso
  if (DB.ready) rebuildBook()
  return true
}
// Start again from nothing; the caller then replays its events. Used when a sandbox save point is restored.
export function resetDb() {
  DB.ready = false
  return initDb()
}

export function initDb() {
  if (DB.ready) return DB
  DB.todayDate = modelToday()
  DB.ledger = createLedger()
  DB.seen = new Set()
  if (!SANDBOX) for (const c of CUSTOMERS) DB.ledger.appendAll(c.events, c.id)
  // Events recorded in the app in earlier sessions on this browser. Prototype persistence only.
  for (const x of SANDBOX ? [] : loadExtra()) {
    try {
      if (x.raw.id && DB.seen.has(x.raw.id)) continue
      const ev = DB.ledger.append(x.raw, x.orderId)
      DB.seen.add(ev.id)
    } catch (e) {
      /* skip a bad row */
    }
  }
  DB.book = bookNow()
  DB.summaries = DB.book.orders.map(summaryOf)
  DB.ready = true
  return DB
}

// ---- The edit layer's one door. Every change is an event, checked against the
// rule, appended, then the order is re‑derived. Nothing writes state directly.
const EXTRA_KEY = 'oms.extraEvents.v1',
  QUERY_KEY = 'oms.queries.v1'
function loadExtra() {
  try {
    return JSON.parse(localStorage.getItem(EXTRA_KEY) || '[]')
  } catch (e) {
    return []
  }
}
function saveExtra(list) {
  try {
    localStorage.setItem(EXTRA_KEY, JSON.stringify(list))
  } catch (e) {
    /* storage unavailable */
  }
}
export function extraCount() {
  return loadExtra().length
}
export function resetDemo() {
  clearPhotos().catch(() => null)
  try {
    localStorage.removeItem(EXTRA_KEY)
    localStorage.removeItem(QUERY_KEY)
  } catch (e) {}
  window.location.reload()
}
// The model day with the wall clock's time. For a home, never earlier than its last event that day: the sandbox
// keeps one fixed day across sessions, so a morning's event would otherwise sort before last night's.
function nowOnModelDay(orderId) {
  const p2 = (x) => String(x).padStart(2, '0')
  const stamp = (n) => `${CLOCK}T${p2(n.getHours())}:${p2(n.getMinutes())}:${p2(n.getSeconds())}`
  const n = new Date()
  const list = orderId && DB.ledger ? DB.ledger.forOrder(orderId) : []
  const last = list.length ? list[list.length - 1].at : null
  const lastDay = last && `${last.getFullYear()}-${p2(last.getMonth() + 1)}-${p2(last.getDate())}`
  if (lastDay === CLOCK && stamp(last) >= stamp(n)) {
    const next = new Date(last.getTime() + 1000)
    return stamp(next.getDate() === last.getDate() ? next : last)
  }
  return stamp(n)
}
function snapshot(s) {
  return {
    unexplained: s.delayLedger.byAttribution.unexplained,
    explained: s.delayLedger.rows.filter((r) => r.reason).length,
    health: s.handover.health,
    status: s.statusLabel,
    actions: s.actions.filter((a) => !a.snoozed).length,
    attention: s.attention.length,
    gates: Object.values(s.gates).filter((g) => g.cleared).length,
    line: s.customerLine,
    expected: s.handover.expected && s.handover.expected.getTime(),
    promiseStale: s.promise.stale,
    theirs: s.customerActions.length,
    next: !!s.touch.next,
    pulse: s.pulse.latest,
  }
}
function describeDiff(a, b, s) {
  const out = []
  if (a.status !== b.status) out.push(`Status ${a.status} → ${b.status}`)
  if (a.health !== b.health) out.push(`Health ${a.health} → ${b.health}`)
  if (a.gates !== b.gates)
    out.push(
      `${b.gates - a.gates > 0 ? `${b.gates - a.gates} gate${b.gates - a.gates === 1 ? '' : 's'} cleared` : `${a.gates - b.gates} gate${a.gates - b.gates === 1 ? '' : 's'} now blocked`}`
    )
  if (a.actions !== b.actions)
    out.push(
      `${a.actions - b.actions > 0 ? `${a.actions - b.actions} ask${a.actions - b.actions === 1 ? '' : 's'} cleared` : `${b.actions - a.actions} new ask${b.actions - a.actions === 1 ? '' : 's'}`}`
    )
  if (a.attention !== b.attention) out.push(`Attention ${a.attention} → ${b.attention}`)
  if (a.expected !== b.expected) out.push(`Expected handover now ${fmtShort(s.handover.expected)}`)
  if (a.promiseStale !== b.promiseStale) out.push(b.promiseStale ? 'Customer now needs telling' : 'Customer told; promise holds')
  if (a.theirs !== b.theirs) out.push(`Waiting on the customer ${a.theirs} → ${b.theirs}`)
  if (a.next !== b.next) out.push(b.next ? 'Next touch planned' : 'No next touch planned')
  if (a.pulse !== b.pulse) out.push(`Pulse ${a.pulse || '·'} → ${b.pulse}`)
  if (a.unexplained !== b.unexplained) out.push(`Unexplained days ${a.unexplained} → ${b.unexplained}`)
  if (a.explained !== b.explained && a.unexplained === b.unexplained) out.push('Reason changed')
  if (a.line !== b.line) out.push('The customer’s line changed')
  return out
}
const fmtShort = (d) =>
  d
    ? `${String(d.getDate()).padStart(2, '0')} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()]}`
    : '·'
export function rederive(orderId) {
  const list = RP() ? DB.ledger.asOf(orderId, RP()) : DB.ledger.forOrder(orderId)
  if (RP() && !list.some((e) => e.type === 'order.created')) return null
  const st = deriveOrder(list, DB.todayDate)
  const i = DB.book.orders.findIndex((o) => o.id === orderId)
  if (i >= 0) DB.book.orders[i] = st
  else DB.book.orders.push(st)
  DB.book.byId[orderId] = st
  DB.book.actions = DB.book.orders.flatMap((o) => o.actions.filter((a) => !a.snoozed))
  const sum = summaryOf(st)
  const j = DB.summaries.findIndex((r) => r.id === orderId)
  if (j >= 0) DB.summaries[j] = sum
  else DB.summaries.push(sum)
  return st
}
// actor: { persona, role, name }. Returns { ok, event, state, changed[] } or { ok: false, reason }.
export function appendEvent(orderId, actionId, params, actor, opts = {}) {
  initDb()
  if (RP() && !opts.fromService) return { ok: false, reason: 'Looking back: nothing can be recorded on a past day. Come back to today to act.' }
  const before = DB.book.byId[orderId]
  if (!before) return { ok: false, reason: 'no such home' }
  const chk = checkEdit(actor.persona, actionId, before, params)
  if (!chk.ok) return { ok: false, reason: chk.reason }
  const a = EDIT_BY_ID[actionId]
  if (a.validate) {
    const v = a.validate(params, before)
    if (v) return { ok: false, reason: v }
  }
  const raw = a.build(params, before, { role: actor.role, name: actor.name })
  raw.at = opts.at || nowOnModelDay(orderId)
  raw.id = opts.id || `${orderId}-c-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  raw.actor =
    actor.persona === 'customer'
      ? { kind: 'customer', ref: 'customer' }
      : { kind: 'person', ref: actor.role, name: actor.name || null, persona: actor.persona }
  // a decision on a proposal is Planning's, whichever screen it was made on
  const PLANNING_ACTIONS = ['confirm_proposal', 'change_proposal']
  raw.actor.app =
    opts.app ||
    (PLANNING_ACTIONS.includes(actionId) ? 'planning' : null) ||
    (typeof window !== 'undefined' && window.ROSTER_SOURCE) ||
    'roster'
  const event = DB.ledger.append(raw, orderId)
  DB.seen.add(event.id)
  const snapA = snapshot(before)
  const state = rederive(orderId)
  if (!opts.fromService) {
    if (LEDGER.online) pushToLedger({ orderId, actionId, params, actor, id: event.id, source: raw.actor.app })
    else saveExtra([...loadExtra(), { orderId, raw }])
  }
  return { ok: true, event, state, changed: describeDiff(snapA, snapshot(state), state) }
}
// A system's fact written from a page: the customer's assistant answering in the thread. Applied here at once and
// sent to the ledger as a raw event, the way SpaceCraft sends its versions; the service checks the type is in the
// vocabulary. No edit check: no person is acting.
export function appendSystemEvent(orderId, raw, source = 'customer-page') {
  initDb()
  if (RP()) return { ok: false, reason: 'Looking back: nothing can be recorded on a past day.' }
  if (!DB.book.byId[orderId]) return { ok: false, reason: 'no such home' }
  const ev = {
    ...raw,
    at: raw.at || nowOnModelDay(orderId),
    id: raw.id || `${orderId}-s-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
  }
  const event = DB.ledger.append(ev, orderId)
  DB.seen.add(event.id)
  const state = rederive(orderId)
  if (LEDGER.online)
    fetch(`${LEDGER.url}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId, event: { ...ev, at: event.at.toISOString() }, source }),
    })
      .then((r) => r.json())
      .then((r) => {
        if (r.seq) LEDGER.seq = Math.max(LEDGER.seq, r.seq)
      })
      .catch((e) => {
        LEDGER.error = e.message
      })
  else saveExtra([...loadExtra(), { orderId, raw: { ...ev, at: event.at.toISOString() } }])
  return { ok: true, event, state }
}
// A masked field revealed in the app: recorded on the ledger, never through the edit registry.
export function recordReveal(orderId, field, actor) {
  initDb()
  if (!DB.book.byId[orderId]) return null
  const raw = {
    at: nowOnModelDay(),
    actor: { kind: 'person', ref: actor.role, name: actor.name || null, persona: actor.persona },
    type: 'reveal.audited',
    data: { field, orderId },
  }
  const e = DB.ledger.append(raw, orderId)
  saveExtra([...loadExtra(), { orderId, raw }])
  rederive(orderId)
  return e
}
// Salesforce creates the customer; the app receives it. Simulated here: the same event Salesforce would send.
export function simulateSalesforce(form) {
  initDb()
  const city = form.city || 'Chennai',
    n = DB.book.orders.length + 1
  const id = `${city.slice(0, 3)}-${String.fromCharCode(64 + n)}-${String(3009700000 + n).slice(-10)}`
  const orderId = String(86279416000 + n)
  const created = {
    at: nowOnModelDay(),
    actor: 'sys:salesforce',
    type: 'order.created',
    data: {
      customerId: id,
      orderId,
      brand: form.brand || 'homelane',
      customer: { name: form.name || 'New customer', phone: form.phone || '', email: form.email || '' },
      site: {
        project: form.project || '',
        address: form.address || '',
        city,
        pincode: form.pincode || '',
        propertyType: 'Apartment',
        config: form.config || '3 BHK',
      },
      obShowroom: form.showroom || `${form.brand === 'designcafe' ? 'DesignCafe' : 'HomeLane'} ${city}`,
      installShowroom: form.showroom || `${form.brand === 'designcafe' ? 'DesignCafe' : 'HomeLane'} ${city}`,
      lead: { source: form.source || 'Website', signUpSource: 'Estimate Flow', appointmentType: 'Showroom Visit', enquiryAt: CLOCK },
      spacecraft: { option: true, type: 'Pro' },
      customerType: `${form.brand === 'designcafe' ? 'DesignCafe' : 'Homelane'} Customer`,
      orderType: 'Normal Order',
    },
  }
  const roles = [
    {
      at: nowOnModelDay(),
      actor: 'sys:salesforce',
      type: 'stakeholder.assigned',
      data: { group: 'sales', role: 'iron_man', name: form.ironMan || 'A. Rao' },
    },
    {
      at: nowOnModelDay(),
      actor: 'sys:salesforce',
      type: 'stakeholder.assigned',
      data: { group: 'sales', role: 'pre_sales', name: 'Homelane API' },
    },
  ]
  const extra = loadExtra()
  for (const raw of [created, ...roles]) {
    DB.ledger.append(raw, id)
    extra.push({ orderId: id, raw })
  }
  saveExtra(extra)
  const state = rederive(id)
  return { ok: true, id, state }
}
// The query log: every question asked on the Intelligence surface, per person. An OMS entity, not on any order's ledger.
export function logQuery(entry) {
  try {
    const l = JSON.parse(localStorage.getItem(QUERY_KEY) || '[]')
    if (l[0] && l[0].q === entry.q && l[0].persona === entry.persona) l.shift()
    l.unshift({ ...entry, at: new Date().toISOString() })
    localStorage.setItem(QUERY_KEY, JSON.stringify(l.slice(0, 200)))
  } catch (e) {}
}
export function queryHistory(persona) {
  try {
    return JSON.parse(localStorage.getItem(QUERY_KEY) || '[]').filter((q) => q.persona === persona)
  } catch (e) {
    return []
  }
}
export function scopedStates(scope) {
  initDb()
  const ids = new Set(applyScope(DB.summaries, scope).map((r) => r.id))
  return DB.book.orders.filter((o) => ids.has(o.id))
}

// Where the issue sits: the six fault areas, ours first. Roots map by what holds the home; other open items by kind.
export const ISSUE_BUCKETS = Object.fromEntries(
  Object.values(FAULT_AREAS).map((f) => [
    f.id,
    {
      ...f,
      kinds: Object.entries(FAULT_OF_KIND)
        .filter(([, v]) => v === f.id)
        .map(([k]) => k),
    },
  ])
)
export const BUCKET_OF_KIND = FAULT_OF_KIND
export function faultOfItem(a, s) {
  return a.kind === 'root' ? faultOfRoot(a.root, s) : FAULT_OF_KIND[a.kind] || null
}
export const bucketsFor = faultAreasFor

export function summaryOf(s) {
  const phase =
    Object.values(s.phases).find((p) => p.plan !== false && !p.complete && p.total && p.id !== 'pre_ob') || s.phases.installation
  const who = (role) => (s.stakeholders[role] ? s.stakeholders[role].name : null)
  return {
    id: s.id,
    orderId: s.orderId,
    brand: s.brand,
    // the partner firms with work orders on the home: a vendor's scope
    vendors: woVendorsOf(s),
    customer: s.customer.name,
    city: s.site.city,
    config: s.site.config,
    showroom: s.obShowroom,
    factory: s.factory ? s.factory.primary : null,
    issues: bucketsFor(s),
    hasIssue: s.handover.health !== 'ok',
    unansweredH: unansweredHours(s),
    quality: s.quality,
    bookedMonth: monthKey(s.bookedAt),
    losses: (() => {
      const m = marginFor(s)
      return {
        parties: [...new Set(m.events.map((c) => c.party))],
        kinds: [...new Set(m.events.map((c) => c.kind))],
        net: m.unplanned,
        gross: m.gross || m.unplanned,
      }
    })(),
    ourIssue: bucketsFor(s).some((b) => FAULT_AREAS[b] && FAULT_AREAS[b].ours),
    customerIssue: bucketsFor(s).includes('customer'),
    paidBand:
      (s.money.collectedPct || 0) >= 100
        ? 'paid'
        : (s.money.collectedPct || 0) >= 60
          ? '60+'
          : (s.money.collectedPct || 0) >= 20
            ? '20+'
            : (s.money.collectedPct || 0) >= 10
              ? '10'
              : '5',
    stage: stageOf(s),
    risk: (() => {
      const r = riskFor(s, RATE_CARD)
      return { level: r.level, score: r.score, cost: r.costAtRisk, slip: r.predictedSlipDays }
    })(),
    cancel: (() => {
      const c = cancelRisk(s)
      return { level: c.level, p: c.p, margin: c.marginAtRisk || 0, stage: c.stage }
    })(),
    status: s.status,
    statusLabel: s.statusLabel,
    chapter: s.chapter,
    daysToBreach: s.handover.daysToBreach,
    health: s.handover.health,
    collectedPct: s.money.collectedPct,
    outstanding: s.money.outstanding,
    value: s.value,
    bookedAt: s.bookedAt,
    openSnags: s.snags.filter((x) => x.status === 'open').length,
    qcRejections: s.artefacts.drawings.filter((d) => d.set === '2d' && d.status === 'rejected').length,
    attentionCount: s.attention.length,
    p1Count: s.attention.filter((a) => a.tier === 'P1').length,
    actionsCount: s.actions.length,
    pm: who('project_manager'),
    designer: who('designer_1'),
    planner: who('planner'),
    installQc: who('install_qc'),
    communityManager: who('community_manager'),
    installationManager: who('installation_manager'),
    siteInspector: who('site_inspector'),
    measurementExecutive: who('measurement_executive'),
    handoverPlanned: s.handover.planned,
    handoverExpected: s.handover.expected,
    phase: phase ? { id: phase.id, label: phase.label, done: phase.done, total: phase.total } : null,
    timelineType: s.timeline.type,
    versionsToBook: s.iterations.versionsToBook,
    versionsToR2P: s.iterations.versionsToR2P,
    versionsTotal: s.iterations.versionsTotal,
    voiceCaptured: s.iterations.voiceCaptured,
    gatesBlocked: Object.values(s.gates)
      .filter((g) => !g.cleared && s.tasks[g.taskId].status !== 'done')
      .map((g) => g.taskId),
    // ideal‑experience fields [PROPOSED]
    pulse: s.pulse.latest,
    pulseTrend: s.pulse.trend,
    promiseStale: s.promise.stale,
    promiseDrift: s.promise.drift,
    toldHandover: s.promise.current ? s.promise.current.date : null,
    silenceDays: s.touch.silenceDays,
    nextTouch: s.touch.next ? s.touch.next.at : null,
    tags: s.tags,
    driver: s.dateDriver ? { kind: s.dateDriver.kind, label: s.dateDriver.label, by: s.dateDriver.by, slack: s.dateDriver.slack } : null,
    waitingOnCustomer: s.customerActions.length,
    openEscalations: s.escalations.filter((x) => !x.resolvedAt).length,
    handoffs: s.handoffs.length,
    voiceCoverage: s.voice.coveragePct,
    voiceSessions: s.voice.captured,
    openExpectations: s.expectations.filter((x) => x.status === 'open').length,
    commitmentsAtRisk: s.commitments.filter((c) => c.status === 'at_risk' || c.status === 'missed').length,
    hay: `${s.id} ${s.orderId} ${s.customer.name} ${s.site.city} ${s.site.project} ${s.statusLabel} ${who('project_manager') || ''} ${who('designer_1') || ''} ${s.tags.map((t) => ORDER_TAGS[t] || t).join(' ')} ${s.dateDriver ? s.dateDriver.label : ''} ${s.pulse.latest || ''}`.toLowerCase(),
  }
}

// Scope: { cities: null | [city], person: null | { role, name } }
export function applyScope(rows, scope) {
  let r = rows
  if (!scope) return r
  if (scope.brand) r = r.filter((x) => x.brand === scope.brand)
  if (scope.cities) r = r.filter((x) => scope.cities.includes(x.city))
  if (scope.vendor) r = r.filter((x) => (x.vendors || []).includes(scope.vendor))
  if (scope.person) {
    const key = {
      project_manager: 'pm',
      designer_1: 'designer',
      planner: 'planner',
      install_qc: 'installQc',
      community_manager: 'communityManager',
      installation_manager: 'installationManager',
      site_inspector: 'siteInspector',
      measurement_executive: 'measurementExecutive',
    }[scope.person.role]
    if (key) r = r.filter((x) => x[key] === scope.person.name)
  }
  return r
}

export async function listOrders(params = {}) {
  initDb()
  await sleep(LATENCY)
  const {
    q = '',
    health = 'all',
    status = 'active',
    sort = 'daysToBreach',
    dir = 'asc',
    scope = null,
    city = null,
    brand = null,
    phase = null,
    issue = null,
    pm = null,
    designer = null,
    showroom = null,
    stage = null,
    risk = null,
    cancel = null,
    paid = null,
    side = null,
    party = null,
    loss = null,
    ftr = null,
    otd = null,
    month = null,
    unanswered = null,
    factory = null,
  } = params
  let rows = applyScope(DB.summaries, scope)
  if (status === 'active') rows = rows.filter((r) => r.status !== 'handed_over' && r.status !== 'cancelled')
  else if (status === 'closed') rows = rows.filter((r) => r.status === 'handed_over')
  else if (status === 'cancelled') rows = rows.filter((r) => r.status === 'cancelled')
  if (factory) rows = rows.filter((r) => r.factory === factory)
  if (party) rows = rows.filter((r) => r.losses.parties.includes(party))
  if (loss) rows = rows.filter((r) => r.losses.kinds.includes(loss))
  if (ftr) rows = rows.filter((r) => r.quality.ftr === (ftr === 'yes'))
  if (otd) rows = rows.filter((r) => r.quality.otdClean === (otd === 'yes'))
  if (month) rows = rows.filter((r) => r.bookedMonth === month)
  if (unanswered) rows = rows.filter((r) => r.unansweredH >= 24)
  if (health !== 'all') rows = rows.filter((r) => r.health === health)
  if (city) rows = rows.filter((r) => r.city === city)
  if (brand) rows = rows.filter((r) => r.brand === brand)
  if (showroom) rows = rows.filter((r) => r.showroom === showroom)
  if (phase) rows = rows.filter((r) => r.phase && r.phase.id === phase)
  if (stage) rows = rows.filter((r) => r.stage === stage)
  if (risk) rows = rows.filter((r) => r.risk.level === risk)
  if (cancel) rows = rows.filter((r) => r.cancel.level === cancel)
  if (paid) rows = rows.filter((r) => r.paidBand === paid)
  if (side === 'ours') rows = rows.filter((r) => r.ourIssue)
  else if (side === 'customer') rows = rows.filter((r) => r.customerIssue && !r.ourIssue)
  else if (side === 'clean') rows = rows.filter((r) => !r.ourIssue && !r.customerIssue)
  if (issue) rows = rows.filter((r) => r.issues.includes(issue))
  if (pm) rows = rows.filter((r) => (r.pm || 'unassigned') === pm)
  if (designer) rows = rows.filter((r) => (r.designer || 'unassigned') === designer)
  const needle = q.trim().toLowerCase()
  if (needle) rows = rows.filter((r) => r.hay.includes(needle))
  const cmp =
    {
      atStake: (a, b) => b.risk.cost + b.cancel.margin - (a.risk.cost + a.cancel.margin),
      daysToBreach: (a, b) => (a.daysToBreach ?? 999) - (b.daysToBreach ?? 999),
      customer: (a, b) => a.customer.localeCompare(b.customer),
      handover: (a, b) => a.handoverPlanned - b.handoverPlanned,
      attention: (a, b) => b.p1Count - a.p1Count || b.attentionCount - a.attentionCount,
    }[sort] || ((a, b) => 0)
  rows = rows.slice().sort(dir === 'desc' ? (a, b) => cmp(b, a) : cmp)
  return { rows, total: rows.length }
}

export async function getOrder(id) {
  initDb()
  await sleep(LATENCY)
  return DB.book.byId[id] || null
}
export function getOrderSync(id) {
  initDb()
  return DB.book.byId[id] || null
}
// the home as its customer is shown it: the same record, less any option a demo keeps from them (customer.js
// customerEventsOf), derived again only when the home has a new event
const CUSTOMER_COPY = new Map()
export function customerOrderOf(st) {
  if (!st) return st
  const ev = customerEventsOf(st.id, st.events)
  if (ev === st.events || (ev.length === st.events.length && ev.every((e, i) => e === st.events[i]))) return st
  const key = `${st.events.length}|${(st.events[st.events.length - 1] || {}).id}|${st.today}`
  const hit = CUSTOMER_COPY.get(st.id)
  if (hit && hit.key === key) return hit.st
  const copy = deriveOrder(ev, DB.todayDate)
  CUSTOMER_COPY.set(st.id, { key, st: copy })
  return copy
}

export async function actionsFor(scope, role) {
  initDb()
  await sleep(LATENCY)
  const ids = new Set(applyScope(DB.summaries, scope).map((r) => r.id))
  let acts = DB.book.actions.filter((a) => ids.has(a.orderId))
  if (role) acts = acts.filter((a) => a.role === role)
  return acts
    .map((a) => ({ ...a, summary: DB.summaries.find((r) => r.id === a.orderId) }))
    .sort((a, b) => (a.tier > b.tier ? 1 : a.tier < b.tier ? -1 : a.due - b.due))
}

export async function attentionFor(scope) {
  initDb()
  await sleep(LATENCY)
  const rows = applyScope(DB.summaries, scope)
  return rows
    .flatMap((r) => DB.book.byId[r.id].attention.map((a) => ({ ...a, orderId: r.id, summary: r })))
    .sort((a, b) => (a.tier > b.tier ? 1 : a.tier < b.tier ? -1 : (a.summary.daysToBreach ?? 999) - (b.summary.daysToBreach ?? 999)))
}

export async function overview(scope) {
  initDb()
  await sleep(LATENCY)
  const rows = applyScope(DB.summaries, scope).filter((r) => r.status !== 'handed_over' && r.status !== 'cancelled')
  const count = (f) => rows.filter(f).length
  const T = DB.todayDate
  const kpis = {
    active: rows.length,
    ok: count((r) => r.health === 'ok'),
    risk: count((r) => r.health === 'risk'),
    breach: count((r) => r.health === 'breach'),
    actions: rows.reduce((a, r) => a + r.actionsCount, 0),
    p1: rows.reduce((a, r) => a + r.p1Count, 0),
    openSnags: rows.reduce((a, r) => a + r.openSnags, 0),
    gatesBlocked: rows.reduce((a, r) => a + r.gatesBlocked.length, 0),
    handoverMonth: count((r) => r.handoverPlanned && diffDays(r.handoverPlanned, T) >= 0 && diffDays(r.handoverPlanned, T) <= 30),
    avgVersionsToBook: (() => {
      const l = rows.filter((r) => r.versionsToBook)
      return l.length ? (l.reduce((a, r) => a + r.versionsToBook, 0) / l.length).toFixed(1) : null
    })(),
    avgVersionsVoice: (() => {
      const l = rows.filter((r) => r.versionsToBook && r.voiceCaptured)
      return l.length ? (l.reduce((a, r) => a + r.versionsToBook, 0) / l.length).toFixed(1) : null
    })(),
    avgVersionsNoVoice: (() => {
      const l = rows.filter((r) => r.versionsToBook && !r.voiceCaptured)
      return l.length ? (l.reduce((a, r) => a + r.versionsToBook, 0) / l.length).toFixed(1) : null
    })(),
    avgVersionsToR2P: (() => {
      const l = rows.filter((r) => r.versionsToR2P)
      return l.length ? (l.reduce((a, r) => a + r.versionsToR2P, 0) / l.length).toFixed(1) : null
    })(),
    avgLate: (() => {
      const l = rows.filter((r) => r.daysToBreach < 0)
      return l.length ? Math.round(l.reduce((a, r) => a - r.daysToBreach, 0) / l.length) : 0
    })(),
    notTold: count((r) => r.promiseStale),
    unhappy: count((r) => r.pulse === 'frustrated' || r.pulse === 'anxious'),
    frustrated: count((r) => r.pulse === 'frustrated'),
    noNextTouch: count((r) => !r.nextTouch),
    voiceCoverage: rows.length ? Math.round(rows.reduce((a, r) => a + r.voiceCoverage, 0) / rows.length) : 0,
    voiceSessions: rows.reduce((a, r) => a + r.voiceSessions, 0),
    openExpectations: rows.reduce((a, r) => a + r.openExpectations, 0),
    commitmentsAtRisk: rows.reduce((a, r) => a + r.commitmentsAtRisk, 0),
    waitingOnCustomer: rows.reduce((a, r) => a + r.waitingOnCustomer, 0),
    escalations: rows.reduce((a, r) => a + r.openEscalations, 0),
    driverAtRisk: count((r) => r.driver && r.driver.slack != null && r.driver.slack <= 7),
  }
  const group = (key) =>
    Object.entries(
      rows.reduce((m, r) => {
        const k = r[key] || 'unassigned'
        ;(m[k] = m[k] || []).push(r)
        return m
      }, {})
    ).map(([k, l]) => ({
      key: k,
      rows: l,
      active: l.length,
      breach: l.filter((x) => x.health === 'breach').length,
      risk: l.filter((x) => x.health === 'risk').length,
      actions: l.reduce((a, x) => a + x.actionsCount, 0),
    }))
  const byPhase = PHASES.filter((p) => p.plan)
    .map((p) => ({ phase: p.label, rows: rows.filter((r) => r.phase && r.phase.id === p.id) }))
    .map((x) => ({ ...x, count: x.rows.length, breach: x.rows.filter((r) => r.health === 'breach').length }))
  const attention = rows.flatMap((r) => DB.book.byId[r.id].attention.map((a) => ({ ...a, orderId: r.id })))
  const byKind = Object.entries(
    attention.reduce((m, a) => {
      m[a.kind] = (m[a.kind] || 0) + 1
      return m
    }, {})
  )
    .map(([kind, n]) => ({ kind, n }))
    .sort((a, b) => b.n - a.n)
  const roleQueue = Object.entries(
    DB.book.actions
      .filter((a) => rows.some((r) => r.id === a.orderId))
      .reduce((m, a) => {
        m[a.role] = (m[a.role] || 0) + 1
        return m
      }, {})
  )
    .map(([role, n]) => ({ role, n }))
    .sort((a, b) => b.n - a.n)
  return {
    kpis,
    byCity: group('city'),
    byPm: group('pm'),
    byDesigner: group('designer'),
    byPhase,
    byKind,
    roleQueue,
    handovers: rows.slice().sort((a, b) => a.handoverPlanned - b.handoverPlanned),
  }
}

export async function quickSearch(q, scope, limit = 8) {
  initDb()
  const n = q.trim().toLowerCase()
  if (!n) return []
  await sleep(30)
  return applyScope(DB.summaries, scope)
    .filter((r) => r.hay.includes(n))
    .slice(0, limit)
}

// Persona options for the demo strip, built from the four customers.
export function personaOptions(brand) {
  initDb()
  const S = DB.book.orders.filter(
    (s) => (!brand || s.brand === brand) && s.bookedAt && !s.tasks.handover.actual && s.status !== 'cancelled'
  )
  // the person of each role carrying the most live homes stands in for the role; once the test set has
  // arrived (from the ledger or the bundled snapshot), whoever carries test homes does
  const T = S.filter((s) => isTestHome(s.id))
  const example = (role) => {
    const c = {}
    for (const s of T.some((x) => x.stakeholders[role] && x.stakeholders[role].name) ? T : S) {
      const p = s.stakeholders[role]
      if (p && p.name) c[p.name] = (c[p.name] || 0) + 1
    }
    const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]
    return top ? top[0] : null
  }
  const cities = Object.entries(S.reduce((m, s) => ((m[s.site.city] = (m[s.site.city] || 0) + 1), m), {}))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([c]) => c)
  const opt = (role, label) => {
    const n = example(role)
    return n ? [{ value: `${role}:${n}`, label: `${label} · example: ${n}` }] : []
  }
  return [
    { value: 'leadership', label: `Leadership · ${brand === 'designcafe' ? 'DesignCafe' : 'HomeLane'}` },
    ...cities.map((c) => ({ value: `city_head:${c}`, label: `City head · ${c}` })),
    { value: 'order_desk', label: 'Central ops · order desk' },
    { value: 'control_tower', label: 'Central ops · Control Tower' },
    { value: 'hds', label: 'Central ops · HDS, site services' },
    ...opt('designer_1', 'Designer'),
    ...opt('community_manager', 'Community manager'),
    ...opt('planner', 'Planner'),
    ...opt('project_manager', 'Project manager'),
    ...opt('installation_manager', 'Installation manager'),
    ...opt('site_inspector', 'Site inspector'),
    ...opt('measurement_executive', 'Measurement executive'),
    ...opt('install_qc', 'Install QC'),
  ]
}
// Persona ids in options use the role id; scopeFor maps 'designer_1' to the designer persona.
export function cityOf(personName, role, brand) {
  initDb()
  const s = DB.book.orders.find((o) => (!brand || o.brand === brand) && o.stakeholders[role] && o.stakeholders[role].name === personName)
  return s ? s.site.city : null
}

// ---- the ledger service. When it runs (npm run ledger), Roster and InsitePro read its live events
// and write every action through it, so every surface and mini-app sees one book. When it does not,
// they run on the local seed and this browser's own events, as before. Same ids both ways, so an
// event is never applied twice.
export const LEDGER = {
  homes: new Set(),
  url: (typeof window !== 'undefined' && window.ROSTER_LEDGER) || 'http://127.0.0.1:5180',
  online: false,
  seq: 0,
  applied: 0,
  error: null,
  // 'live' with the service, 'snapshot' when it is not running and the bundled test set stands in
  mode: 'local',
  snapshotAt: null,
  // the adopted context file: lessons the rules and Intelligence read
  context: null,
  // the sandbox: its day, and the last things that happened anywhere, newest first
  sandbox: SANDBOX,
  today: null,
  recent: [],
}
function applyLive(rows, pushed = false) {
  const touched = new Set()
  for (const r of rows) {
    LEDGER.seq = Math.max(LEDGER.seq, r.seq || 0)
    LEDGER.homes.add(r.order_id)
    if (DB.seen.has(r.id)) continue
    try {
      const ev = DB.ledger.append(
        { id: r.id, at: new Date(r.at), type: r.type, actor: { ...r.actor, app: r.actor.app || r.source }, data: r.data, reason: r.reason },
        r.order_id
      )
      DB.seen.add(ev.id)
      touched.add(r.order_id)
      LEDGER.applied++
      LEDGER.recent.unshift({ ...r, app: ev.actor.app, seenAt: pushed ? Date.now() : null })
    } catch (e) {
      /* skip a row the model cannot read */
    }
  }
  LEDGER.recent = LEDGER.recent.sort((a, b) => (b.seq || 0) - (a.seq || 0)).slice(0, 12)
  for (const id of touched) rederive(id)
  return touched.size
}
// The test set ships inside the bundle, so Roster shows it whether or not the service runs, a published
// link included. Same event ids as the ledger, so going live later applies nothing twice.
function applySnapshot() {
  const snap = TESTSET_SNAPSHOT
  if (!snap || !snap.events || !snap.events.length) return 0
  const seq = LEDGER.seq
  const n = applyLive(snap.events)
  LEDGER.seq = seq
  LEDGER.mode = 'snapshot'
  LEDGER.snapshotAt = snap.at
  if (snap.context) setContext(snap.context)
  return n
}
function setContext(c) {
  LEDGER.context = c
    ? {
        version: c.version,
        markdown: c.markdown,
        guidance: c.guidance,
        applied: c.applied,
        decidedAt: c.decidedAt,
        decidedBy: c.decidedBy,
        body: c.body,
      }
    : null
  applyGuidance(c ? c.guidance : null, c ? c.version : null)
}
export async function refreshContext() {
  if (!LEDGER.online) return LEDGER.context
  try {
    const c = await fetch(`${LEDGER.url}/api/context`).then((r) => r.json())
    setContext(c.adopted)
    return c
  } catch (e) {
    LEDGER.error = e.message
    return null
  }
}
export async function contextCall(path, body) {
  const r = await fetch(`${LEDGER.url}/api/context${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  })
  const j = await r.json()
  if (!r.ok) throw new Error(j.reason || `ledger ${r.status}`)
  await refreshContext()
  return j
}
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))])
export async function connectLedger(onChange) {
  initDb()
  try {
    const h = await withTimeout(
      fetch(`${LEDGER.url}/api/health`).then((r) => r.json()),
      1500
    )
    if (!h.ok) throw new Error('unhealthy')
    // the sandbox's day is the ledger's
    if (SANDBOX && h.today) setClock(h.today)
    LEDGER.today = clockToday()
    const r = await fetch(`${LEDGER.url}/api/events/live?since=0`).then((x) => x.json())
    LEDGER.online = true
    LEDGER.mode = SANDBOX ? 'sandbox' : 'live'
    LEDGER.error = null
    const n = applyLive(r.events || [])
    await refreshContext()
    if (n && onChange) onChange()
    // every event pushed as it lands, so one screen's action shows on the others at once; the poll stays as a net
    if (typeof EventSource !== 'undefined') {
      const es = new EventSource(`${LEDGER.url}/api/stream`)
      es.onmessage = (m) => {
        let x
        try {
          x = JSON.parse(m.data)
        } catch (e) {
          return
        }
        if (x.kind === 'event' && x.row) {
          if (applyLive([x.row], true) && onChange) onChange(x.row)
        } else if (x.kind === 'clock') {
          if (setClock(x.today)) {
            LEDGER.today = x.today
            if (onChange) onChange()
          }
        } else if (x.kind === 'reset' && typeof window !== 'undefined') window.location.reload()
      }
      es.onerror = () => {
        LEDGER.error = 'live push interrupted; polling'
      }
    }
    setInterval(async () => {
      try {
        const x = await fetch(`${LEDGER.url}/api/events/live?since=${LEDGER.seq}`).then((y) => y.json())
        const m = applyLive(x.events || [], true)
        if (m && onChange) onChange()
      } catch (e) {
        LEDGER.error = e.message
      }
    }, 30000)
  } catch (e) {
    LEDGER.online = false
    LEDGER.error = e.message
    // the sandbox has one record, its ledger; elsewhere the bundled test set stands in
    if (!SANDBOX && applySnapshot() && onChange) onChange()
  }
  return LEDGER
}
function pushToLedger(body) {
  fetch(`${LEDGER.url}/api/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, source: body.source || (typeof window !== 'undefined' && window.ROSTER_SOURCE) || 'roster' }),
  })
    .then((r) => r.json())
    .then((r) => {
      if (r.seq) LEDGER.seq = Math.max(LEDGER.seq, r.seq)
    })
    .catch((e) => {
      LEDGER.error = e.message
    })
}
