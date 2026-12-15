// The model in front of the registry. Claude, through the local proxy, sees
// three things: the question, the registry as tools, and a redacted index of
// the homes in scope (ids and cities, never names). It chooses queries; the
// page runs them here over redacted state and returns the results; the model
// writes the answer from those results and nothing else. Names go back in by
// id on the way to the screen. Every claim can still be traced to event ids.
import { FILTERS, HOME_QUERIES, BOOK_QUERIES, runHome, runBook } from './queries.js'
import { METRICS } from '../model/metrics.js'
import { LEDGER } from '../lib/api.js'
import { redactState } from '../model/redact.js'
import { PAYMENT_VIEW, visibility } from '../model/permissions.js'

export const PROXY = 'http://127.0.0.1:8770'
export async function proxyHealth() {
  try {
    const r = await fetch(`${PROXY}/health`, { cache: 'no-store' })
    if (!r.ok) return { ok: false }
    return await r.json()
  } catch (e) {
    return { ok: false, unreachable: true }
  }
}

// Redacted copies for the model. The customer field becomes the reference.
function redactedStates(ctx) {
  return ctx.states.map((st) => {
    const red = redactState(st)
    red.customer = { name: st.id, ref: st.id }
    red.site = { ...red.site, city: st.site.city }
    return red
  })
}
function indexFor(ctx, states) {
  return states.map((s) => ({
    id: s.id,
    city: s.site.city,
    brand: s.brand,
    status: s.statusLabel,
    health: s.handover.health,
    handoverExpected: s.handover.expected,
    told: s.promise.current ? s.promise.current.date : null,
    daysToBreach: s.handover.daysToBreach,
    pulse: s.pulse.latest,
    openAsks: s.actions.length,
    waitingOnCustomer: s.customerActions.length,
  }))
}

export function toolsFor(ctx) {
  return [
    {
      name: 'run_book_query',
      description:
        "Answer a question about several homes in the asker's scope. Pick the query shape, then narrow with filters and an optional city. Returns a text summary, rows and the event ids it cites.",
      input_schema: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            enum: Object.keys(BOOK_QUERIES),
            description: Object.entries(BOOK_QUERIES)
              .map(([k, q]) => `${k}: ${q.definition}`)
              .join(' | '),
          },
          filters: {
            type: 'array',
            items: { type: 'string', enum: Object.keys(FILTERS).filter((k) => k !== 'active') },
            description:
              'Filters ANDed together. ' +
              Object.entries(FILTERS)
                .filter(([k]) => k !== 'active')
                .map(([k, f]) => `${k} (${f.words[0]})`)
                .join(', '),
          },
          city: { type: 'string', description: 'Optional city name to narrow to' },
        },
        required: ['name'],
      },
    },
    {
      name: 'run_home_query',
      description:
        'Answer one question about one home. Use the home id from the index. Returns text, key values, tables, quotes with event ids.',
      input_schema: {
        type: 'object',
        properties: {
          home_id: { type: 'string' },
          name: {
            type: 'string',
            enum: Object.keys(HOME_QUERIES),
            description: Object.entries(HOME_QUERIES)
              .map(([k, q]) => `${k}: ${q.definition}`)
              .join(' | '),
          },
          keywords: {
            type: 'array',
            items: { type: 'string' },
            description: 'For heard and rooms: words to match, for example ["kitchen"]',
          },
        },
        required: ['home_id', 'name'],
      },
    },
    {
      name: 'define_metric',
      description: 'Return the ratified definition of a metric so you can quote it exactly.',
      input_schema: { type: 'object', properties: { name: { type: 'string', enum: Object.keys(METRICS) } }, required: ['name'] },
    },
  ]
}

function trim(obj, max = 6000) {
  const s = JSON.stringify(obj, (k, v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v))
  return s.length > max ? s.slice(0, max) + '…(truncated)' : s
}

export function runTool(name, input, ctx, states) {
  if (name === 'define_metric') {
    const m = METRICS[input.name]
    return m ? { label: m.label, unit: m.unit, definition: m.definition } : { error: 'no such metric' }
  }
  if (name === 'run_book_query') {
    const r = runBook(input.name, states, ctx, { filters: (input.filters || []).filter((f) => FILTERS[f]), city: input.city || null })
    return r
      ? {
          ...r,
          table: r.table ? { ...r.table, rows: r.table.rows.slice(0, 12) } : undefined,
          list: r.list ? r.list.slice(0, 12).map((x) => ({ text: x.text, home: x.home })) : undefined,
          cites: (r.cites || []).slice(0, 30),
        }
      : { error: 'unknown query' }
  }
  if (name === 'run_home_query') {
    const s = states.find((x) => x.id === input.home_id)
    if (!s) return { error: `home ${input.home_id} is not in the asker's scope` }
    const r = runHome(input.name, s, ctx, { kw: (input.keywords || []).map((w) => String(w).toLowerCase()) })
    if (!r) return { error: 'unknown query' }
    const canConvo = visibility(ctx.persona, 'conversations') !== 'H'
    return {
      ...r,
      quotes: r.quotes
        ? canConvo
          ? r.quotes.slice(0, 8)
          : r.quotes.slice(0, 8).map((q) => ({ ...q, text: '[excerpt hidden for this role]' }))
        : undefined,
      table: r.table ? { ...r.table, rows: r.table.rows.slice(0, 12) } : undefined,
      cites: (r.cites || []).slice(0, 30),
    }
  }
  return { error: 'unknown tool' }
}

export function systemPrompt(ctx, index) {
  const money = PAYMENT_VIEW[ctx.persona] || 'gates'
  return `You are the Ask surface of Homevista's order management system for HomeLane and DesignCafe homes. Today is ${ctx.today.toISOString().slice(0, 10)}.
The asker is ${ctx.persona.replace(/_/g, ' ')}${ctx.role ? ` (role ${ctx.role})` : ''} and can see ${index.length} home(s). Payments visibility for this asker: ${money}. Conversations visibility: ${visibility(ctx.persona, 'conversations')}.

Rules, in priority order:
1. Answer only from tool results. Never state a date, amount, count or reason that a tool did not return. If no query answers the question, say so in one sentence and suggest the closest question you can answer.
2. Refer to homes only by their id (for example Ben-T-3031000003). The app replaces ids with names on screen. You never see names, phones or addresses; do not guess them.
3. Every factual sentence must rest on a tool result. Finish with a line "Cited: " followed by the event ids you relied on, comma separated, taken from the tool results' cites. If none, write "Cited: none".
4. Write for a busy person: two to six short sentences, plain words, no headings, no bullet lists unless listing homes, no markdown emphasis. Use the exact metric definitions when asked what something means.
5. Resolve which home the asker means from the index below. If the question carries "[one of ... ; ask which]", several homes share that name: list them by id with their city and status and ask which one, do not pick. If a name or city matches nothing in the index, say the home is not in the asker's scope.
6. For follow-up questions, use the conversation so far; you may call tools again.
7. Do not compute money yourself; report what the tool returned. If payments are hidden or gate-only for this asker, say so rather than guessing amounts.
${
  LEDGER.context
    ? `8. The adopted Roster context file (version ${LEDGER.context.version}) is below: lessons learnt from the homes on the ledger, with the homes that show them. Use it to explain patterns and to recommend, naming it as "context v${LEDGER.context.version}". Facts about one home still come from tools.

${LEDGER.context.markdown.split('## The homes')[0].slice(0, 9000)}
`
    : ''
}
Index of homes in scope (redacted): ${JSON.stringify(index)}

Filters available for book queries: ${Object.entries(FILTERS)
    .filter(([k]) => k !== 'active')
    .map(([k, f]) => `${k}=${f.words.join('/')}`)
    .join('; ')}.`
}

// Names never leave the browser. Before the question goes to the model, every
// customer name or first name in scope becomes the home's reference; the
// answer comes back with references and the screen restores the names.
export function deidentify(question, summaries) {
  let q = question
  const byFirst = summaries.reduce((m, r) => {
    const f = (r.customer || '').split(/\s+/)[0].toLowerCase()
    if (f) (m[f] = m[f] || []).push(r.id)
    return m
  }, {})
  for (const r of summaries.slice().sort((a, b) => (b.customer || '').length - (a.customer || '').length)) {
    const full = (r.customer || '').trim()
    if (!full) continue
    if (new RegExp(`\\b${full.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(q)) {
      q = q.replace(new RegExp(full.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), r.id)
      continue
    }
    const f = full.split(/\s+/)[0]
    const ids = byFirst[f.toLowerCase()] || [r.id]
    if (ids.length > 1) {
      q = q.replace(new RegExp(`\\b${f}(?:'s)?\\b`, 'gi'), `[one of ${ids.join(' or ')}; ask which]`)
      continue
    }
    q = q.replace(new RegExp(full.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), r.id)
    for (const part of full.split(/\s+and\s+|\s+/).filter((w) => w.length > 2 && !/^(and|the)$/i.test(w)))
      q = q.replace(new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:'s)?\\b`, 'gi'), r.id)
  }
  return q
}

// One question, possibly continuing a thread. onTrace(step) is called as tools run.
export async function askModel(question, ctx, thread, onTrace) {
  question = deidentify(question, ctx.summaries)
  const states = redactedStates(ctx)
  const index = indexFor(ctx, states)
  const tools = toolsFor(ctx)
  const messages = [...(thread || []), { role: 'user', content: question }]
  const trace = [],
    cites = new Set(),
    evidence = []
  let text = '',
    iterations = 0,
    usage = { input: 0, output: 0 }
  while (iterations++ < 6) {
    const res = await fetch(`${PROXY}/v1/messages`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ system: systemPrompt(ctx, index), messages, tools, max_tokens: 1200 }),
    })
    const data = await res.json()
    if (!res.ok || data.error) throw new Error((data.error && (data.error.message || data.error)) || `proxy ${res.status}`)
    if (data.usage) {
      usage.input += data.usage.input_tokens || 0
      usage.output += data.usage.output_tokens || 0
    }
    messages.push({ role: 'assistant', content: data.content })
    const uses = (data.content || []).filter((c) => c.type === 'tool_use')
    const texts = (data.content || [])
      .filter((c) => c.type === 'text')
      .map((c) => c.text)
      .join('\n')
    if (data.stop_reason !== 'tool_use' || !uses.length) {
      text = texts
      break
    }
    const results = []
    for (const u of uses) {
      const out = runTool(u.name, u.input || {}, ctx, states)
      const step = { tool: u.name, input: u.input, summary: out.text || out.definition || out.error || 'ok' }
      trace.push(step)
      onTrace && onTrace([...trace])
      ;(out.cites || []).forEach((c) => cites.add(c))
      evidence.push({ tool: u.name, input: u.input, result: out })
      results.push({ type: 'tool_result', tool_use_id: u.id, content: trim(out) })
    }
    messages.push({ role: 'user', content: results })
  }
  // Cites the model named, restricted to what tools actually returned.
  const m = text.match(/Cited:\s*(.*)$/im)
  const named = m ? m[1].split(/[\s,]+/).filter((x) => /-\d{4}$/.test(x)) : []
  const body = text.replace(/\n?Cited:.*$/im, '').trim()
  return {
    text: body,
    cites: named.length ? named.filter((c) => cites.has(c)) : [...cites].slice(0, 12),
    allCites: [...cites],
    trace,
    evidence,
    thread: messages,
    usage,
    model: 'claude',
  }
}

// Put names back by id for the screen. The model never had them.
export function rehydrate(text, summaries) {
  let out = text
  for (const r of summaries) out = out.split(r.id).join(r.customer)
  return out
}
