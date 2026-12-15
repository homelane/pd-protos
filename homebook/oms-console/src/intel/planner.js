// The planner, on the registry. Deterministic. A question becomes: which homes
// (resolved in the app, ids only to the model), which query, which filters.
// Every answer is the same query a screen would run, over redacted state in
// the asker's scope, with the events it cites.
import { FOLLOW_UPS } from './queries.js'
import { METRICS } from '../model/metrics.js'
import { redactState } from '../model/redact.js'
import { visibility } from '../model/permissions.js'
import { HOME_QUERIES, BOOK_QUERIES, runHome, runBook, filtersFromWords } from './queries.js'

const STOP = new Set(
  'the a an of on in at to for about with and or is are was were be been what which who how why when where did does do has have had my our this that these those tell me show list please customer customers home homes order orders say said says heard hear told mention mentioned regarding re their they them us we'.split(
    ' '
  )
)
const words = (q) =>
  q
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
const has = (q, re) => re.test(q.toLowerCase())

export function resolveOrders(q, summaries) {
  const ql = q.toLowerCase()
  const hits = []
  const exact = summaries.filter((r) => ql.includes(r.id.toLowerCase()) || ql.includes(String(r.orderId)))
  if (exact.length) return exact.map((r) => r.id)
  for (const r of summaries) {
    const first = (r.customer || '').toLowerCase().split(/\s+/)[0]
    if (
      ql.includes(r.id.toLowerCase()) ||
      ql.includes(String(r.orderId)) ||
      (first && first.length > 2 && new RegExp(`\\b${first}\\b`).test(ql)) ||
      ql.includes((r.customer || '').toLowerCase())
    )
      hits.push(r.id)
  }
  if (!hits.length)
    for (const r of summaries)
      if (
        new RegExp(`\\b${(r.city || '').toLowerCase()}\\b`).test(ql) &&
        has(q, /\b(is|why|what|how|status|where)\b/) &&
        !has(q, /which|how many|all|list|homes/)
      )
        hits.push(r.id)
  let ids = [...new Set(hits)]
  if (ids.length > 1) {
    const full = ids.filter((id) => {
      const r = summaries.find((x) => x.id === id)
      return r && ql.includes((r.customer || '').toLowerCase())
    })
    if (full.length) ids = full
  }
  if (ids.length > 1) {
    const inCity = ids.filter((id) => {
      const r = summaries.find((x) => x.id === id)
      return r && r.city && new RegExp(`\\b${r.city.toLowerCase()}\\b`).test(ql)
    })
    if (inCity.length) ids = inCity
  }
  return ids
}

export function homeViewFor(q) {
  if (has(q, /why|behind|late|delay|slip|blocked|stuck|not (yet )?(dispatched|released|started|done)|holding/)) return 'why'
  if (
    has(
      q,
      /said|say|heard|transcript|conversation|call|talk|mention|want|prefer|expect|about the|about their|kitchen|wardrobe|living|bedroom|study|finish|laminate|gloss|budget/
    )
  )
    return 'heard'
  if (has(q, /promise|told|commit|handover date|date (they|we)/)) return 'promise'
  if (has(q, /waiting|pending|owe|needs to|has to|from (the )?customer|their side/)) return 'waiting'
  if (has(q, /paid|payment|collect|outstanding|balance|money|tranche|due/)) return 'money'
  if (has(q, /snag|rework/)) return 'snags'
  if (has(q, /who|team|pm\b|project manager|designer|planner/)) return 'who'
  if (has(q, /next|touch|contact|hear from|meeting|notif/)) return 'touch'
  if (has(q, /room|module|design|catalogue|scope|installed|delivered|produced|chimney|vendor/)) return 'rooms'
  if (has(q, /ask|obligation|to do|todo|open item/)) return 'asks'
  if (has(q, /recent|changed|happened|lately|update/)) return 'recent'
  return 'standing'
}
export function bookViewFor(q, filters) {
  if (has(q, /what (does|is) .*(mean|definition)|define |definition of/)) return 'define'
  if (has(q, /how many|count|number of/)) return 'count'
  if (has(q, /version|voice|iteration|alignment/)) return 'versions'
  if (has(q, /disappoint|this week|upset|surpris/)) return 'disappoint'
  if (
    has(q, /waiting on money|(gates?|thresholds?) (waiting|blocked|held) on (money|payment)|unpaid (gate|threshold)|money (gate|threshold)/)
  )
    return 'money_gates'
  if (has(q, /who caused|who paid|by party|vendor debit|debited/)) return 'losses_party'
  if (has(q, /first time right|first time complete|on time|ftr|ftc|otd/)) return 'quality'
  if (has(q, /fault area|costs us most|cost us most|where does the money/)) return 'fault_cost'
  if (has(q, /likely to lose|likely to cancel|order book/)) return 'cancel_forecast'
  if (has(q, /lost to cancell|cancelled|cancellations/)) return 'cancelled'
  if (has(q, /delivery risk|risk highest|risk by city/)) return 'risk_city'
  if (has(q, /sop|compliance|in time|answered|escalated to the installation/)) return 'sop'
  if (has(q, /by pm|by project manager|who has|load|busiest|most (asks|work)/)) return 'by_pm'
  if (has(q, /recent|what changed|happened|lately|overnight/)) return 'recent'
  if (has(q, /on time|against what|kept/)) return 'on_time'
  if (has(q, /cause|why do|why are .*slip|reason|rca|attribut|root/)) return 'causes'
  if (filters.includes('not_told') && filters.length === 1) return 'not_told'
  if (filters.includes('waiting_on_customer') && filters.length === 1) return 'waiting_on_customers'
  if (has(q, /what do i do|my (work|asks|day)|today/)) return 'my_asks'
  return 'list'
}

// Turn a query result into typed blocks the Ask surface renders.
function blocksFrom(r, opts = {}) {
  const b = []
  if (r.text) b.push({ kind: 'verdict', text: r.text })
  if (r.persona)
    b.push({
      kind: 'kv',
      title: 'Persona',
      rows: [
        ['Budget', r.persona.budget],
        ['Style', r.persona.style],
        ['Must have', (r.persona.mustHave || []).join(', ')],
        ['Avoid', (r.persona.avoid || []).join(', ')],
      ].filter((x) => x[1]),
    })
  if (r.kv && r.kv.length) b.push({ kind: 'kv', title: r.kvTitle || null, rows: r.kv })
  if (r.table && r.table.rows.length) b.push({ kind: 'table', cols: r.table.cols, rows: r.table.rows })
  if (r.quotes && r.quotes.length)
    b.push({
      kind: 'quotes',
      items: opts.canConvo
        ? r.quotes
        : r.quotes.map((x) => ({ ...x, text: `[${x.label}; excerpt hidden for ${opts.persona.replace('_', ' ')}]` })),
    })
  if (r.list && r.list.length) b.push({ kind: 'list', items: r.list })
  if (r.fit && r.fit.length)
    b.push({ kind: 'note', text: `Design against what was heard: ${r.fit.map((f) => `${f.room}, ${f.module}: ${f.issue}`).join('; ')}.` })
  if (r.note) b.push({ kind: 'note', text: r.note })
  b.push({ kind: 'definition', label: r.label, text: r.definition })
  return b
}

// ctx: { persona, role, scope, summaries (scoped), states (scoped, full), today }
export function answer(q, ctx) {
  const orderIds = resolveOrders(q, ctx.summaries)
  const P = ctx.persona,
    canConvo = visibility(P, 'conversations') !== 'H'
  const kw = words(q).filter((w) => !STOP.has(w) && w.length > 2)
  const blocks = [],
    cites = new Set(),
    links = []
  const link = (id) => `#/orders/${encodeURIComponent(id)}`
  let shape
  if (orderIds.length > 1 && !has(q, /\b(all|each|every|both|compare|which of)\b/)) {
    shape = 'home:ambiguous'
    blocks.push({ kind: 'note', text: `${orderIds.length} homes match that name in your scope. Which one?` })
    blocks.push({
      kind: 'list',
      items: orderIds.map((id) => {
        const r = ctx.summaries.find((x) => x.id === id) || {}
        const fn = (r.customer || '').split(/\s+/)[0]
        return {
          href: `#/ask?q=${encodeURIComponent(fn ? q.replace(new RegExp(`\\b${fn}(?:'s)?\\b`, 'i'), id) : `${id} ${q}`)}`,
          text: `${r.customer} · ${r.city} · ${r.config} · ${r.statusLabel} · ${id}`,
        }
      }),
    })
    return {
      q,
      shape,
      orderIds,
      blocks,
      cites: [],
      links: [],
      seen: { orders: orderIds, events: 0, redacted: true },
      suggestions: suggestionsFor(P, orderIds, ctx),
    }
  }
  if (orderIds.length) {
    shape = `home:${homeViewFor(q)}`
    for (const id of orderIds) {
      const st = ctx.states.find((o) => o.id === id)
      if (!st) continue
      const red = redactState(st)
      red.customer = { name: (ctx.summaries.find((x) => x.id === id) || {}).customer }
      red.site = { ...red.site, city: st.site.city }
      // the app puts the display name back after the model has run; the query itself saw only the reference
      const r = runHome(homeViewFor(q), red, ctx, { kw })
      if (!r) continue
      blocksFrom(r, { canConvo, persona: P }).forEach((x) => blocks.push(x))
      ;(r.cites || []).forEach((c) => cites.add(c))
      links.push({ label: `Open ${red.customer.name}`, href: link(id) })
      const v = homeViewFor(q)
      if (v === 'promise' && st.promise.stale) links.push({ label: 'Record the revised promise', href: `${link(id)}?edit=revise_promise` })
      if (v === 'why') links.push({ label: 'Record a delay reason', href: `${link(id)}?edit=record_delay` })
      if (v === 'touch' && !st.touch.next) links.push({ label: 'Plan the next touch', href: `${link(id)}?edit=plan_touch` })
      if (v === 'heard') links.push({ label: 'Record a decision', href: `${link(id)}?edit=record_decision` })
      if (v === 'waiting') links.push({ label: 'Record a customer contact', href: `${link(id)}?edit=record_contact` })
    }
  } else {
    const named = (q.replace(/^\s*[A-Z][a-z]+/, '').match(/\b[A-Z][a-z]{2,}\b/g) || []).filter(
      (w) =>
        !/^(Which|What|Why|How|Who|Where|When|Show|List|Is|Are|Do|Does|Homes?|Customers?|The|Pune|Patna|Hyderabad|Bengaluru|Chennai|Oct|Sep|Nov|Dec|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|P1|P2|R2P|QC|PM|SMS)$/.test(
          w
        )
    )
    if (named.length && !named.some((w) => ctx.summaries.some((r) => (r.customer || '').toLowerCase().includes(w.toLowerCase()))))
      blocks.push({
        kind: 'note',
        text: `No home called ${named.join(' or ')} is in your scope. You see ${ctx.summaries.length} home${ctx.summaries.length === 1 ? '' : 's'}; the answer below is for those.`,
      })
    const filters = filtersFromWords(q)
    const view = bookViewFor(q, filters)
    shape = `book:${view}${filters.length ? '[' + filters.join(',') + ']' : ''}`
    if (view === 'define') {
      const hits = Object.entries(METRICS).filter(([k, m]) => kw.some((w) => m.label.toLowerCase().includes(w) || k.includes(w)))
      if (!hits.length)
        blocks.push({
          kind: 'note',
          text: `No metric matches. Defined terms: ${Object.values(METRICS)
            .map((m) => m.label)
            .join(', ')}.`,
        })
      for (const [, m] of hits.slice(0, 4))
        blocks.push({ kind: 'metric', label: m.label, unit: m.unit, definition: m.definition, value: null })
    } else {
      const states = ctx.states.map((st) => {
        const red = redactState(st)
        const sum = ctx.summaries.find((x) => x.id === st.id) || {}
        red.customer = { name: sum.customer }
        red.site = { ...red.site, city: st.site.city }
        if (sum.pm && red.stakeholders && red.stakeholders.project_manager)
          red.stakeholders.project_manager = { ...red.stakeholders.project_manager, name: sum.pm }
        return red
      })
      const city =
        [...new Set(ctx.summaries.map((x) => x.city))].find((c) => c && new RegExp(`\\b${c.toLowerCase()}\\b`).test(q.toLowerCase())) ||
        null
      const r = runBook(view, states, ctx, { filters, city })
      if (r) {
        blocksFrom(r, { canConvo, persona: P }).forEach((x) => blocks.push(x))
        ;(r.cites || []).forEach((c) => cites.add(c))
      }
      if (r && r.list)
        r.list.slice(0, 5).forEach((it) => {
          if (it.action) links.push({ label: `${it.action.title}`, href: `${link(it.home)}` })
        })
    }
  }
  const view = shape.startsWith('book:') ? shape.slice(5).replace(/\[.*$/, '') : null
  return {
    q,
    shape,
    orderIds,
    blocks,
    cites: [...cites],
    links,
    seen: { orders: orderIds, events: cites.size, redacted: true },
    suggestions: (view && FOLLOW_UPS[view] ? FOLLOW_UPS[view] : [])
      .concat(suggestionsFor(P, orderIds, ctx))
      .filter((x, i, a) => a.indexOf(x) === i),
  }
}

// The shortest name that points at one home in this scope: first name, then first name and city, then the full name, then the id.
export function uniqueName(r, summaries) {
  if (!r) return 'Meera'
  const first = (r.customer || '').split(/\s+/)[0]
  const sameFirst = summaries.filter((x) => (x.customer || '').split(/\s+/)[0] === first)
  if (sameFirst.length <= 1) return first
  if (sameFirst.filter((x) => x.city === r.city).length === 1) return `${first} in ${r.city}`
  const sameFull = summaries.filter((x) => x.customer === r.customer)
  if (sameFull.length === 1) return r.customer
  if (sameFull.filter((x) => x.city === r.city).length === 1) return `${r.customer} in ${r.city}`
  return r.id
}
export function suggestionsFor(persona, orderIds, ctx) {
  const first = uniqueName(ctx.summaries[0], ctx.summaries)
  const base = {
    leadership: [
      'Who caused our losses, and who paid',
      'On time, first time right, first time complete',
      'Which fault area costs us most',
      'How many homes are we likely to lose on the order book',
      'What did we lose to cancellations',
      'Where is delivery risk highest by city',
      'SOP compliance by role',
      'Which customers have not been told',
    ],
    city_head: [
      'Who will be disappointed this week',
      'Which homes have no next touch planned',
      'How many homes are late in production',
      'Load by project manager',
      'Which customers have not been told',
      'Where is delivery risk highest by city',
    ],
    order_desk: [
      'Which thresholds are waiting on money',
      'What is waiting on customers',
      `What is outstanding on ${first}`,
      'What changed overnight',
      'Which customers have not been told',
    ],
    designer: [
      `What did ${first} say about the kitchen`,
      `Why is ${first} behind`,
      `What was ${first} told`,
      'Which expectation changes are unreflected',
      'Which of my homes are late',
      'Which homes have no next touch planned',
      'What is waiting on customers',
      'What do I do today',
    ],
    community_manager: [
      `What was ${first} told`,
      'Which homes have no next touch planned',
      `What is waiting on ${first}`,
      'Which customers have not been told',
      'What do I do today',
    ],
    planner: [
      'Which thresholds are not met',
      `How is ${first}'s kitchen`,
      'What does material available mean',
      'How many homes are in production',
      'What changed overnight',
      'Why do homes slip',
      `Why is ${first} behind`,
    ],
    project_manager: [`Why is ${first} late`, `What is waiting on ${first}`, `What did ${first} say about the snags`, 'What do I do today'],
    install_qc: [
      `Snags on ${first}`,
      `How is ${first}'s kitchen`,
      'Which homes have open snags',
      'Which homes have open rework',
      'What do I do today',
      'Which homes are installing',
      `Why is ${first} behind`,
      'What changed overnight',
    ],
    installation_manager: [
      'Which homes broke a site rule',
      'Where did material wait after the ceiling',
      'Which homes have a short delivery',
      'Which homes have open rework',
    ],
    site_inspector: ['Which homes broke a site rule', 'Which homes have open rework', `Snags on ${first}`],
  }
  return base[persona] || base.leadership
}
// Does this question come back with something to read? Used to prune the presets: a filter that matches no home in
// scope is not offered. Aggregate questions always answer, so only the filter-shaped ones are dry‑run.
export function yields(q, ctx) {
  try {
    if (resolveOrders(q, ctx.summaries).length) return true
    const filters = filtersFromWords(q)
    const view = bookViewFor(q, filters)
    if (!['list', 'count', 'disappoint', 'money_gates', 'not_told', 'waiting_on_customers', 'my_asks'].includes(view)) return true
    const r = answer(q, ctx)
    const table = r.blocks.find((b) => b.kind === 'table'),
      list = r.blocks.find((b) => b.kind === 'list'),
      verdict = r.blocks.find((b) => b.kind === 'verdict')
    if (table) return table.rows.length > 0
    if (list) return list.items.length > 0
    return !!(verdict && !/^(0 |No |Nothing|Every customer)/.test(verdict.text))
  } catch (e) {
    return false
  }
}
export function presetsFor(persona, ctx, max = 8) {
  return suggestionsFor(persona, [], ctx)
    .filter((q) => yields(q, ctx))
    .slice(0, max)
}
