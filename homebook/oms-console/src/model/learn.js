import { bomFor, panelsOf, unitsOf, nest } from '../data/bom.js'
import { RATE_CARD } from '../data/rates.js'
import { TASKS, TASK_BY_ID } from './vocab.js'
import { diffDays } from '../lib/dates.js'

// The learning loop. Roster reads every home on the ledger (the test set first), works out what happened
// against what was planned, priced and proposed, and writes a context file: numbers, lessons with the
// homes that show them, and guidance the rules can read. A person adopts a version; from then on the
// rules propose with it, every new home gets the lessons that apply to it on its trail, and Intelligence
// answers with the same file in front of it. A new home makes the next version better.

export const CONTEXT_FORMAT = 'roster.context.v1'
const LN_ORDER = Object.fromEntries(TASKS.map((t, i) => [t.id, i]))
const mean = (xs) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null)
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10)
const median = (xs) => {
  if (!xs.length) return null
  const v = [...xs].sort((a, b) => a - b)
  return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2
}
const confidenceOf = (n, of) => (n >= 4 || (of && n / of >= 0.6 && n >= 3) ? 'high' : n >= 2 ? 'medium' : 'low')
const sentence = (l) => String(l).charAt(0) + String(l).slice(1).toLowerCase()
const days = (n) => `${n} ${Math.abs(n) === 1 ? 'day' : 'days'}`
const baseLabel = (l) =>
  String(l || '')
    .replace(/,\s*\d+ wide.*$/, '')
    .trim()

// One home → the facts the loop reads.
export function homeFacts(s) {
  const quotes = (s.artefacts && s.artefacts.quotes) || []
  const booked = !!s.bookedAt
  const before = booked ? quotes.filter((q) => new Date(q.at) <= new Date(s.bookedAt)) : quotes
  const used = quotes.find((q) => q.version === s.quoteUsed) || null
  const b = bomFor(s)
  // the plan against what happened: done tasks against Timeline's dates, open ones by how far they have moved
  const slips = []
  for (const t of TASKS) {
    const x = s.tasks[t.id]
    if (!x || !x.planned) continue
    if (x.actual) slips.push({ task: t.id, days: diffDays(x.actual, x.planned), done: true })
    else if (x.expected) slips.push({ task: t.id, days: diffDays(x.expected, x.planned), done: false })
  }
  const late = slips.filter((x) => x.days > 0).sort((a, c) => LN_ORDER[a.task] - LN_ORDER[c.task])
  const handover = s.tasks.handover || {}
  const handoverSlip = handover.planned ? diffDays(handover.actual || handover.expected || handover.planned, handover.planned) : null
  const decided = s.proposals.filter((p) => p.status !== 'pending')
  const serviceChecks = s.visits.filter((v) => v.purpose === 'service_check')
  const onSite = s.visits.filter((v) => v.purpose !== 'desk')
  return {
    id: s.id,
    config: (s.site && s.site.config) || null,
    city: (s.site && s.site.city) || null,
    status: s.status,
    booked,
    bookedAt: s.bookedAt || null,
    handedOver: !!(handover.actual || s.handoverDone),
    sales: {
      versions: before.length,
      firstValue: before.length ? before[0].value : null,
      bookedValue: used ? used.value : booked ? s.value : null,
      leadToBookDays:
        booked && s.tasks.lead_received && s.tasks.lead_received.actual ? diffDays(s.bookedAt, s.tasks.lead_received.actual) : null,
    },
    cut: b
      ? {
          source: b.source,
          modules: b.modules,
          panels: b.panels,
          sheets: b.sheets,
          sheetsPerModule: b.sheetsPerModule,
          yieldPct: b.yieldPct,
          projectPct: b.margin.project.pct,
          modularPct: b.margin.modular.pct,
          headroom: b.headroom.rupees,
          headroomPct: b.headroom.pctOfModules,
          discountGiven: b.headroom.discountGiven,
          thin: b.perModule
            .filter((m) => m.pct != null && m.pct < 10)
            .map((m) => ({
              label: baseLabel(m.label),
              pct: m.pct,
              cost: Math.round(m.cost / m.qty),
              revenue: Math.round(m.revenue / m.qty),
              qty: m.qty,
            })),
        }
      : null,
    plan: { slips, firstLate: late[0] || null, handoverSlip },
    proposals: decided.map((p) => ({
      kind: p.kind,
      status: p.status,
      proposed: p.label || p.value,
      final: p.finalLabel || p.final,
      reason: p.changeReason,
      hours: p.decidedAt ? Math.round((new Date(p.decidedAt) - new Date(p.at)) / 36e5) : null,
      movedDays:
        p.kind === 'slot' && p.status === 'changed' && /^\d{4}-/.test(p.final || '') && /^\d{4}-/.test(p.value || '')
          ? diffDays(new Date(p.final), new Date(p.value))
          : null,
    })),
    pending: s.proposals.filter((p) => p.status === 'pending').length,
    site: {
      shortfalls: s.shortfalls.length,
      damaged: s.shortfalls.reduce((a, x) => a + (x.damaged || 0), 0),
      missing: s.shortfalls.reduce((a, x) => a + (x.missing || 0), 0),
      items: s.itemRequests.map((x) => ({ type: x.type, part: x.part, module: x.moduleId })),
      checks: serviceChecks.length,
      checksFailed: serviceChecks.filter((v) => v.passed === false).length,
      visits: onSite.length,
      geotagged: onSite.filter((v) => v.geo).length,
      told: s.notifiedBy.length,
      otp: !!(s.handoverDone && s.handoverDone.otp),
    },
    ratings: s.ratings.map((r) => ({ party: r.partyLabel, stars: r.stars })),
    nps: s.after && s.after.nps ? s.after.nps.score : null,
  }
}

// What the cut would save if no carcass part were deeper than two strips across a sheet allow.
const TWO_STRIPS = Math.floor((1220 - 20 - 4) / 2) // 598 mm
function depthSaving(s) {
  const { source, units } = unitsOf(s)
  if (source !== 'design') return null
  const deep = units.filter((u) => u.d > TWO_STRIPS && u.d <= 650)
  if (!deep.length) return null
  const sheetsOf = (us) => {
    const ps = us.flatMap((u) => panelsOf(u)).filter((p) => p.mat !== 'glass_alu' && p.mat !== 'back_6mm')
    return [...new Set(ps.map((p) => p.mat))].reduce((a, k) => a + nest(ps.filter((p) => p.mat === k)).sheets, 0)
  }
  const now = sheetsOf(units)
  const then = sheetsOf(units.map((u) => (u.d > TWO_STRIPS && u.d <= 650 ? { ...u, d: TWO_STRIPS - 3 } : u)))
  return { modules: deep.reduce((a, u) => a + u.qty, 0), sheets: now - then, depths: [...new Set(deep.map((u) => u.d))] }
}

export function learnFrom(states, { prior = null, at = new Date(), basisLabel = 'the test set' } = {}) {
  const homes = states.filter(Boolean)
  const F = homes.map(homeFacts)
  const by = Object.fromEntries(F.map((f) => [f.id, f]))
  const lessons = []
  const guidance = {}
  const L = (id, area, finding, evidence, action, applies, extra = {}) =>
    lessons.push({
      id,
      area,
      finding,
      evidence,
      action,
      applies: applies || null,
      confidence: confidenceOf(evidence.length, extra.of),
      ...extra,
    })

  // ---- sales
  const bookedF = F.filter((f) => f.booked)
  const versions = bookedF.map((f) => f.sales.versions).filter((n) => n > 0)
  const drift = bookedF
    .filter((f) => f.sales.firstValue && f.sales.bookedValue)
    .map((f) => ((f.sales.bookedValue - f.sales.firstValue) / f.sales.firstValue) * 100)
  if (versions.length && mean(versions) >= 2.5)
    L(
      'sales.versions',
      'Sales',
      `Booked homes took ${r1(mean(versions))} quote versions on average (${Math.min(...versions)} to ${Math.max(...versions)}); the value moved ${r1(mean(drift))}% from the first quote.`,
      bookedF.filter((f) => f.sales.versions >= 3).map((f) => f.id),
      'Show two priced options at the first presentation, compared on Timeline against the move‑in date, so the customer chooses between finished quotes instead of asking for revisions.',
      null,
      { of: bookedF.length }
    )

  // ---- the cut and the margin
  const cutF = F.filter((f) => f.cut && f.cut.source === 'design')
  const T = RATE_CARD.targetMargin
  if (cutF.length) {
    const byConfig = {}
    for (const f of cutF) (byConfig[f.config || 'other'] = byConfig[f.config || 'other'] || []).push(f.cut)
    guidance.sheetsByConfig = Object.fromEntries(
      Object.entries(byConfig).map(([k, cs]) => [
        k,
        {
          sheets: Math.round(mean(cs.map((c) => c.sheets))),
          panels: Math.round(mean(cs.map((c) => c.panels))),
          modules: Math.round(mean(cs.map((c) => c.modules))),
          homes: cs.length,
        },
      ])
    )
    const savings = homes.map((s) => [s.id, depthSaving(s)]).filter(([, x]) => x && x.sheets > 0)
    if (savings.length) {
      const per = mean(savings.map(([, x]) => x.sheets))
      L(
        'design.depth',
        'Design',
        `Carcass parts deeper than ${TWO_STRIPS} mm fit one strip across a 1220 mm sheet. At ${TWO_STRIPS - 3} mm, ${savings.length} of ${cutF.length} designed homes would cut ${r1(per)} fewer sheets each, about ₹${Math.round(per * RATE_CARD.sheets.bwr_ply_18.price).toLocaleString('en-IN')}.`,
        savings.map(([id]) => id),
        `Catalogue review: hold base and wardrobe carcass depth at ${TWO_STRIPS - 3} mm where the module allows; shutters and countertop overhang keep the finished depth.`,
        null,
        { of: cutF.length, numbers: Object.fromEntries(savings.map(([id, x]) => [id, x])) }
      )
    }
    const yields = cutF.map((f) => f.cut.yieldPct)
    guidance.expectedYieldPct = Math.round(mean(yields))
    // modules that lose money at catalogue price, in more than one home
    const thin = {}
    for (const f of cutF) for (const m of f.cut.thin) (thin[m.label] = thin[m.label] || []).push({ id: f.id, ...m })
    const repeat = Object.entries(thin).filter(([, xs]) => new Set(xs.map((x) => x.id)).size >= 2)
    if (repeat.length) {
      const dGiven = median(cutF.map((f) => f.cut.discountGiven).filter((x) => x != null)) || 0
      const review = repeat.map(([label, xs]) => {
        const cost = Math.round(mean(xs.map((x) => x.cost)))
        const listAtTarget = Math.round(((cost / (1 - T.modular) / (1 - dGiven / 100)) * (1 + RATE_CARD.gstPct)) / 100) * 100
        const listNow = Math.round(((mean(xs.map((x) => x.revenue)) / (1 - dGiven / 100)) * (1 + RATE_CARD.gstPct)) / 100) * 100
        return { label, homes: [...new Set(xs.map((x) => x.id))], pct: r1(mean(xs.map((x) => x.pct))), cost, listNow, listAtTarget }
      })
      L(
        'margin.small_modules',
        'Margin',
        `${review.map((x) => `${x.label} earns ${x.pct}%`).join('; ')}. A cabinet's flat packing, fitting and consumables weigh hardest on small ones.`,
        [...new Set(review.flatMap((x) => x.homes))],
        `Price review: ${review.map((x) => `${x.label} lists at about ₹${x.listNow.toLocaleString('en-IN')} and needs about ₹${x.listAtTarget.toLocaleString('en-IN')} to earn ${Math.round(T.modular * 100)}%`).join('; ')}. Until then, designers bundle them with the unit below.`,
        { priceReview: review },
        { of: cutF.length }
      )
    }
    const pcts = cutF.map((f) => f.cut.projectPct)
    const thinHome = cutF.reduce((a, f) => (!a || f.cut.headroom < a.cut.headroom ? f : a), null)
    guidance.marginFloorPct = Math.round(T.floor * 100)
    guidance.headroomMedianPct = r1(median(cutF.map((f) => f.cut.headroomPct)))
    L(
      'margin.headroom',
      'Margin',
      `Project gross margin ran ${Math.min(...pcts)}% to ${Math.max(...pcts)}% across ${cutF.length} designed homes, at assumed rates. The thinnest, ${thinHome.id}, had ₹${thinHome.cut.headroom.toLocaleString('en-IN')} of headroom on its woodwork over the ${Math.round(T.floor * 100)}% floor after ${thinHome.cut.discountGiven}% off the modules.`,
      cutF.map((f) => f.id),
      `Show the headroom on the quote before a discount is offered. Below a median ${guidance.headroomMedianPct}% of module value, a further discount needs a second person.`,
      { marginFloorPct: guidance.marginFloorPct },
      { of: cutF.length }
    )
  }

  // ---- the plan against what happened
  const planned = F.filter((f) => f.plan.slips.length)
  const lateF = planned.filter((f) => f.plan.firstLate)
  if (lateF.length) {
    const roots = {}
    for (const f of lateF) (roots[f.plan.firstLate.task] = roots[f.plan.firstLate.task] || []).push(f)
    for (const [task, fs] of Object.entries(roots)) {
      const d = r1(mean(fs.map((f) => f.plan.firstLate.days)))
      const ho = fs.map((f) => f.plan.handoverSlip).filter((x) => x != null)
      L(
        `plan.${task}`,
        'Plan',
        `${sentence((TASK_BY_ID[task] || { label: task }).label)} ran ${days(d)} past Timeline's plan in ${fs.length} of ${planned.length} planned homes, the first step to slip; handover moved ${days(r1(mean(ho)))}.`,
        fs.map((f) => f.id),
        `Timeline keeps ${days(Math.ceil(d))} of float before ${(TASK_BY_ID[task] || { label: task }).label.toLowerCase()} on new plans until this stops happening.`,
        { timelineFloat: { [task]: Math.ceil(d) } },
        { of: planned.length }
      )
    }
  }

  // ---- what the central teams did with the rules' proposals
  const props = F.flatMap((f) => f.proposals.map((p) => ({ ...p, home: f.id })))
  for (const kind of ['factory', 'slot', 'vendor']) {
    const ps = props.filter((p) => p.kind === kind)
    if (!ps.length) continue
    const changed = ps.filter((p) => p.status === 'changed')
    const hours = ps.map((p) => p.hours).filter((h) => h != null)
    if (kind === 'slot' && changed.length) {
      const moved = changed.map((p) => p.movedDays).filter((x) => x != null && x > 0)
      const add = moved.length ? Math.ceil(mean(moved)) : 0
      const why = `Control Tower moved ${changed.length} of ${ps.length} slots, ${days(r1(mean(moved)))} later`
      L(
        'planning.slot',
        'Planning',
        `Control Tower changed ${changed.length} of ${ps.length} production slots${moved.length ? `, ${days(r1(mean(moved)))} later on average` : ''}${changed[0].reason ? `: “${changed[0].reason}”` : ''}. Decisions took ${r1(mean(hours))} hours.`,
        [...new Set(changed.map((p) => p.home))],
        add
          ? `Propose the slot ${3 + add} days after files clear, not 3, so the proposal starts where Control Tower ends up.`
          : 'Keep proposing; record the reason on every change.',
        add ? { slotLeadDays: 3 + add, slotLeadWhy: why } : null,
        { of: ps.length }
      )
    } else if (changed.length) {
      L(
        `planning.${kind}`,
        'Planning',
        `${kind === 'vendor' ? 'HDS' : 'Control Tower'} changed ${changed.length} of ${ps.length} ${kind} proposals: ${changed.map((p) => `${p.proposed} to ${p.final}${p.reason ? ` (“${p.reason}”)` : ''}`).join('; ')}.`,
        [...new Set(changed.map((p) => p.home))],
        `Read the reasons into the ${kind} rule; until then the proposal says what was changed last time.`,
        null,
        { of: ps.length }
      )
    } else
      L(
        `planning.${kind}.kept`,
        'Planning',
        `${kind === 'vendor' ? 'HDS' : 'Control Tower'} kept all ${ps.length} ${kind} proposals, deciding in ${r1(mean(hours))} hours on average.`,
        [...new Set(ps.map((p) => p.home))],
        `The ${kind} rule holds; candidates for confirming on their own once the count passes 20 with no change.`,
        null,
        { of: ps.length }
      )
  }

  // ---- site
  const reached = F.filter((f) => f.site.visits || f.site.shortfalls || f.site.items.length)
  const short = reached.filter((f) => f.site.shortfalls)
  if (short.length) {
    const items = short.flatMap((f) => f.site.items)
    const types = items.reduce((m, x) => ((m[x.type] = (m[x.type] || 0) + 1), m), {})
    L(
      'site.shortfall',
      'Site',
      `Deliveries came short in ${short.length} of ${reached.length} homes that reached site: ${short.reduce((a, f) => a + f.site.missing, 0)} missing, ${short.reduce((a, f) => a + f.site.damaged, 0)} damaged. The project manager raised ${items.length} items from site (${Object.entries(
        types
      )
        .map(([k, n]) => `${n} ${k}`)
        .join(', ')}).`,
      short.map((f) => f.id),
      'Dispatch checks every panel against the cut list, with panel ids on the packing list; the project manager receives against the same list, so a gap is raised before the crew arrives.',
      { dispatchCheck: true },
      { of: reached.length }
    )
  }
  const visits = reached.reduce((a, f) => a + f.site.visits, 0)
  const geo = reached.reduce((a, f) => a + f.site.geotagged, 0)
  if (visits) {
    const failed = reached.filter((f) => f.site.checksFailed)
    L(
      'site.onday',
      'Site',
      `${geo} of ${visits} site visits were geotagged at the home (${Math.round((geo / visits) * 100)}%); ${reached.reduce((a, f) => a + f.site.checks, 0)} on‑day checks of vendor work, ${failed.length ? `${failed.reduce((a, f) => a + f.site.checksFailed, 0)} failed` : 'none failed'}.`,
      reached.filter((f) => f.site.visits).map((f) => f.id),
      geo === visits
        ? 'Keep geotags required on every on‑site duty.'
        : 'A visit without a geotag does not close the duty; InsitePro asks again at the site.',
      null,
      { of: reached.length }
    )
  }

  // ---- vendors and crews, as the project managers rated them
  const ratings = F.flatMap((f) => f.ratings.map((r) => ({ ...r, home: f.id })))
  if (ratings.length) {
    const parties = {}
    for (const r of ratings) (parties[r.party] = parties[r.party] || []).push(r)
    const low = Object.entries(parties).filter(([, rs]) => mean(rs.map((r) => r.stars)) < 3.5)
    const avoid = low.map(([p]) => p.replace(/\s*[·(].*$/, ''))
    const avoidWhy = Object.fromEntries(
      low.map(([p, rs]) => [p.replace(/\s*[·(].*$/, ''), `rated ${r1(mean(rs.map((r) => r.stars)))} by our project managers`])
    )
    L(
      'vendors.ratings',
      'Vendors',
      `${ratings.length} ratings across ${Object.keys(parties).length} vendors and crews, ${r1(mean(ratings.map((r) => r.stars)))} on average.${low.length ? ` Under 3.5: ${low.map(([p, rs]) => `${p} ${r1(mean(rs.map((r) => r.stars)))}`).join(', ')}.` : ' None under 3.5.'}`,
      [...new Set(ratings.map((r) => r.home))],
      low.length
        ? `The vendor rule passes over ${low.map(([p]) => p).join(', ')} when another vendor in the city has room; HDS can still choose them.`
        : 'The vendor rule keeps using ratings to break ties.',
      low.length ? { avoidVendors: avoid, avoidWhy } : null,
      { of: ratings.length }
    )
  }

  // ---- the file itself
  const version = prior && prior.version ? prior.version + 1 : 1
  const was = prior && prior.body ? Object.fromEntries((prior.body.lessons || []).map((l) => [l.id, l])) : {}
  for (const l of lessons)
    l.change = !was[l.id]
      ? 'new'
      : JSON.stringify(was[l.id].applies) !== JSON.stringify(l.applies) || was[l.id].finding !== l.finding
        ? 'updated'
        : 'same'
  const dropped = Object.keys(was).filter((id) => !lessons.some((l) => l.id === id))
  const body = {
    format: CONTEXT_FORMAT,
    version,
    at: new Date(at).toISOString(),
    basis: {
      label: basisLabel,
      homes: F.map((f) => f.id),
      booked: bookedF.length,
      designed: cutF.length,
      handedOver: F.filter((f) => f.handedOver).length,
    },
    homes: F,
    lessons,
    dropped,
    guidance,
    rates: { assumed: true, sheets: RATE_CARD.sheets, targetMargin: T },
  }
  return { version, body, markdown: contextMarkdown(body) }
}

// The guidance a version gives the rules: what it measured, plus the rule changes of the lessons a person
// chose to apply. A lesson resting on one home is offered, not applied, unless someone ticks it.
export const defaultApplied = (body) => (body.lessons || []).filter((l) => l.applies && l.confidence !== 'low').map((l) => l.id)
export function guidanceFrom(body, lessonIds) {
  const pick = new Set(lessonIds || defaultApplied(body))
  const g = { ...(body.guidance || {}) }
  for (const l of body.lessons || [])
    if (l.applies && pick.has(l.id))
      for (const [k, v] of Object.entries(l.applies)) g[k] = k === 'timelineFloat' ? { ...(g[k] || {}), ...v } : v
  return g
}

// What a new home gets from the adopted file when it books: only the lessons that apply to it.
export function guidanceFor(s, ctx) {
  if (!ctx || !ctx.body) return null
  const g = { ...(ctx.body.guidance || {}), ...(ctx.guidance || {}) }
  const cfg = s.site && s.site.config
  const out = []
  if (g.sheetsByConfig && g.sheetsByConfig[cfg])
    out.push({
      lesson: 'design.sheets',
      text: `A ${cfg} in the test set cut ${g.sheetsByConfig[cfg].sheets} sheets for ${g.sheetsByConfig[cfg].modules} modules`,
    })
  const b = bomFor(s)
  if (b && b.source === 'design') {
    out.push({
      lesson: 'design.sheets',
      text: `This design cuts ${b.sheets} sheets at ${b.yieldPct}% yield; gross margin ${b.margin.project.pct}%, ₹${b.headroom.rupees.toLocaleString('en-IN')} over the ${g.marginFloorPct || 50}% floor on the woodwork`,
    })
    const flagged = (g.priceReview || []).filter((x) => b.perModule.some((m) => baseLabel(m.label) === x.label))
    if (flagged.length)
      out.push({ lesson: 'margin.small_modules', text: `Under price review in this design: ${flagged.map((x) => x.label).join(', ')}` })
  }
  if (g.slotLeadDays && g.slotLeadDays !== 3)
    out.push({ lesson: 'planning.slot', text: `Production slot proposed ${g.slotLeadDays} days after files clear` })
  if (g.dispatchCheck) out.push({ lesson: 'site.shortfall', text: 'Dispatch checks every panel against the cut list before it leaves' })
  if (g.avoidVendors && g.avoidVendors.length)
    out.push({ lesson: 'vendors.ratings', text: `Vendor rule passes over ${g.avoidVendors.join(', ')} where another has room` })
  // only the float a person applied; a lesson offered but not ticked changes nothing, so it is not claimed
  for (const [task, d] of Object.entries(g.timelineFloat || {}))
    out.push({
      lesson: `plan.${task}`,
      text: `Timeline float of ${days(d)} before ${(TASK_BY_ID[task] || { label: task }).label.toLowerCase()}`,
    })
  return { version: ctx.version, items: out }
}

export function contextMarkdown(b) {
  const lines = []
  const P = (x = '') => lines.push(x)
  P(`# Roster context, version ${b.version}`)
  P()
  P(
    `Learnt ${b.at.slice(0, 10)} from ${b.basis.homes.length} homes in ${b.basis.label}: ${b.basis.booked} booked, ${b.basis.designed} with a SpaceCraft design, ${b.basis.handedOver} handed over. Homes: ${b.basis.homes.join(', ')}.`
  )
  P()
  P(
    'Rates for sheets, hardware and labour are assumed until finance sets them. Lessons cite the homes that show them; confidence grows with the number of homes.'
  )
  P()
  P('## Lessons')
  for (const l of b.lessons) {
    P()
    P(`### ${l.area}: ${l.id}${l.change && l.change !== 'same' ? ` (${l.change})` : ''}`)
    P(`- Finding: ${l.finding}`)
    P(`- Action: ${l.action}`)
    P(`- Evidence: ${l.evidence.join(', ') || 'none'} · confidence ${l.confidence}`)
    if (l.applies)
      P(
        `- Changes: ${Object.entries(l.applies)
          .map(([k, v]) => `${k} = ${Array.isArray(v) && v[0] && v[0].label ? v.map((x) => x.label).join(', ') : JSON.stringify(v)}`)
          .join('; ')}`
      )
  }
  if (b.dropped && b.dropped.length) {
    P()
    P(`Dropped since the last version: ${b.dropped.join(', ')}.`)
  }
  P()
  P('## Guidance the rules read')
  P()
  for (const [k, v] of Object.entries(b.guidance)) P(`- ${k}: ${JSON.stringify(v)}`)
  P()
  P('## The homes')
  P()
  P('| Home | Config | Stage | Quote versions | Sheets | Yield | Margin | Headroom | First slip | Items from site | Ratings |')
  P('|---|---|---|---|---|---|---|---|---|---|---|')
  for (const f of b.homes)
    P(
      `| ${f.id} | ${f.config || ''} | ${f.handedOver ? 'handed over' : f.booked ? 'booked' : f.status} | ${f.sales.versions} | ${f.cut ? f.cut.sheets : ''} | ${f.cut ? `${f.cut.yieldPct}%` : ''} | ${f.cut ? `${f.cut.projectPct}%` : ''} | ${f.cut ? `₹${f.cut.headroom.toLocaleString('en-IN')}` : ''} | ${f.plan.firstLate ? `${f.plan.firstLate.task} +${f.plan.firstLate.days}d` : ''} | ${f.site.items.length || ''} | ${f.ratings.length ? r1(mean(f.ratings.map((r) => r.stars))) : ''} |`
    )
  return lines.join('\n')
}
