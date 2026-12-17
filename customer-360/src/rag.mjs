// Ask: retrieval over what a person is allowed to see, then an answer that names its sources.
//   1. Scope first. The asker's customers and record kinds are fixed before anything is searched, so a question can never
//      retrieve a record its asker could not open.
//   2. Plan. Customer ids, a city, a stage, a mood or a time window in the question narrow the search (structured), the
//      rest of the words are matched against the records (BM25 here; embeddings in a live platform).
//   3. Retrieve the best records, a few per customer so one customer does not crowd the rest, and count how many customers
//      the question touches, because a handful of passages cannot say "how many".
//   4. Answer. Claude writes from the retrieved records only, with a [n] after each claim; with no key, the same records
//      come back as a plain list. Either way every claim links to its record.
import { STAGE_LABEL } from './bank.mjs'
import { MOODS } from './memory.mjs'
import { CITIES } from './people.mjs'
import { chunkKindsFor } from './access.mjs'
import { askClaude, aiStatus } from './claude.mjs'

// ---- text to terms
const STOP = new Set(('a an and are as at be but by for from has have how i if in into is it its me my of on or our so than that the their them then there these they this to us was we were what when where which who whom why will with you your about tell show list give find any all some most many much more also can could do does did should would customer customers ben want wants need needs like likes').split(' '))
export function stem(w) {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y'
  if (w.length > 5 && w.endsWith('sses')) return w.slice(0, -2)
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3)
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2)
  if (w.length > 5 && /(ches|shes|xes)$/.test(w)) return w.slice(0, -2)
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1)
  return w
}
export function tokens(text) {
  return String(text || '').toLowerCase().replace(/[’']s\b/g, '').split(/[^a-z0-9₹]+/).filter((w) => w && !STOP.has(w) && w.length > 1).map(stem)
}
const SYN = [
  ['delay', 'late', 'slip', 'deadline', 'behind', 'lease', 'handover'], ['child', 'kid', 'daughter', 'son', 'toddler', 'baby'], ['elder', 'parent', 'mother', 'father', 'grandparent', 'senior', 'stick', 'mobility'],
  ['budget', 'cost', 'price', 'expensive', 'afford', 'ceiling', 'lakh'], ['discount', 'offer', 'negotiate', 'cheaper', 'match'], ['quality', 'finish', 'defect', 'snag', 'peel'],
  ['worry', 'concern', 'afraid', 'fear', 'anxious', 'nervous'], ['dust', 'mess', 'noise', 'dirt'], ['family', 'joint', 'generation', 'parent'], ['whatsapp', 'message', 'chat', 'text'],
  ['call', 'phone', 'ring'], ['cook', 'kitchen', 'chimney', 'tadka'], ['pooja', 'puja', 'mandir', 'temple', 'vastu'], ['desk', 'study', 'work', 'wfh'], ['emi', 'loan', 'payment', 'instalment', 'schedule'],
  ['colour', 'color', 'shade', 'paint'], ['promise', 'commit', 'pledge'], ['unhappy', 'upset', 'frustrate', 'angry', 'complaint'], ['warranty', 'service', 'after-sales', 'support'],
].map((g) => g.map((w) => stem(w)))
const SYN_OF = new Map()
for (const g of SYN) for (const w of g) (SYN_OF.get(w) || SYN_OF.set(w, new Set()).get(w)).add(g)
export function expand(terms) {
  const w = new Map()
  for (const t of terms) w.set(t, 1)
  for (const t of terms) for (const g of SYN_OF.get(t) || []) for (const s of g) if (!w.has(s)) w.set(s, 0.35)
  return w
}

// ---- the records: what a question can retrieve
const dateLabel = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
const trim = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s)

export function buildChunks(book) {
  const chunks = []
  const add = (c, kind, title, text, date, ref) => chunks.push({ id: chunks.length, ci: book.index.get(c.id), cid: c.id, kind, title, text, date, ref })
  for (const c of book.customers) {
    add(c, 'profile', 'Profile', `${c.config} in ${c.city}. ${STAGE_LABEL[c.stage]}. Budget about ₹${c.budgetLakh}L.`, c.createdAt, null)
    const p = c.persona
    if (p) add(c, 'persona', 'Persona', `${p.headline} Household: ${p.household}. Budget: ${p.budget}. Style: ${p.style || 'not yet known'}. Must have: ${p.mustHave.join('; ')}. Avoid: ${p.avoid.join('; ')}. How to talk to them: ${p.howToTalk.join('; ')}. Watch for: ${p.watchFor.join('; ')}. Reach them: ${p.reach}. Tags: ${p.tags.map((t) => t.label).join('; ')}.`, p.updatedAt, null)
    for (const e of c.episodes) {
      const pr = (e.promises || []).map((x) => `${x.name} promised "${x.what}" (${x.kept === true ? 'kept' : x.kept === false ? 'not kept' : 'open'})`).join('; ')
      add(c, 'episode', e.title, `${e.title}. ${e.summary} ${e.wants && e.wants.length ? `Wants: ${e.wants.join('; ')}. ` : ''}${e.worries && e.worries.length ? `Worries: ${e.worries.join('; ')}. ` : ''}${e.decided && e.decided.length ? `Decided: ${e.decided.join('; ')}. ` : ''}${pr ? `${pr}. ` : ''}${e.customerSaid && e.customerSaid.length ? `The customer said: ${e.customerSaid.map((q) => `"${q}"`).join(' ')}` : ''}${e.mood ? ` Mood: ${e.mood}.` : ''}`, e.when, e.eid)
    }
    for (const v of c.convos) {
      for (let i = 0; i < v.lines.length; i += 6) {
        const part = v.lines.slice(i, i + 6)
        add(c, 'conversation', `${v.title}, ${dateLabel(v.at)}`, part.map((l) => `${l.who}: ${l.text}`).join(' '), v.at, v.eid)
      }
    }
  }
  return chunks
}

export class Index {
  constructor(chunks, nCustomers) {
    this.chunks = chunks
    this.nCustomers = nCustomers
    this.post = new Map()
    this.len = new Uint16Array(chunks.length)
    let total = 0
    chunks.forEach((c, i) => {
      const ts = tokens(c.text)
      this.len[i] = Math.min(65535, ts.length)
      total += ts.length
      const tf = new Map()
      for (const t of ts) tf.set(t, (tf.get(t) || 0) + 1)
      for (const [t, n] of tf) { let a = this.post.get(t); if (!a) this.post.set(t, (a = [])); a.push(i, n) }
    })
    this.avg = total / Math.max(1, chunks.length)
    this.scores = new Float32Array(chunks.length)
    this.byCid = new Map()
    chunks.forEach((c, i) => (this.byCid.get(c.cid) || this.byCid.set(c.cid, []).get(c.cid)).push(i))
  }
  /** Best chunks for the weighted terms among the allowed customers and kinds. */
  search(weighted, { mask, kinds, onlyCid = null, limit = 600 }) {
    const N = this.chunks.length, k1 = 1.4, b = 0.75
    const touched = []
    for (const [t, wt] of weighted) {
      const p = this.post.get(t)
      if (!p) continue
      const df = p.length / 2
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5))
      for (let j = 0; j < p.length; j += 2) {
        const i = p[j], c = this.chunks[i]
        if (!mask[c.ci] || !kinds.has(c.kind)) continue
        if (onlyCid && c.cid !== onlyCid) continue
        const tf = p[j + 1]
        const s = idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * this.len[i]) / this.avg))) * wt
        if (this.scores[i] === 0) touched.push(i)
        this.scores[i] += s
      }
    }
    const hits = touched.map((i) => ({ i, s: this.scores[i] }))
    for (const h of hits) this.scores[h.i] = 0
    hits.sort((a, b) => b.s - a.s)
    return hits.slice(0, limit).map((h) => ({ chunk: this.chunks[h.i], score: h.s }))
  }
}

// ---- reading the question
const CITY_ALIASES = { bangalore: 'Bengaluru', bengaluru: 'Bengaluru', hyderabad: 'Hyderabad', pune: 'Pune', chennai: 'Chennai', mumbai: 'Mumbai', delhi: 'Delhi NCR', ncr: 'Delhi NCR', noida: 'Delhi NCR', gurugram: 'Delhi NCR' }
const STAGE_WORDS = [[/\b(handed over|handover done|completed homes?)\b/, 'handed_over'], [/\bin production\b/, 'production'], [/\b(just )?booked\b/, 'booked'], [/\b(in design|designing|design stage)\b/, 'designing'], [/\bvisited( the)? studio\b/, 'visited'], [/\bnew leads?\b/, 'lead']]
const NOT_ABOUT = '(?!\\s+(about|over|with|that|by|regarding|of))'
const MOOD_WORDS = [[new RegExp(`\\b(frustrated|angry|upset|unhappy)\\b${NOT_ABOUT}`), ['frustrated']], [new RegExp(`\\b(anxious|nervous|tense)\\b${NOT_ABOUT}`), ['anxious', 'frustrated']], [new RegExp(`\\b(delighted|happy|thrilled)\\b${NOT_ABOUT}`), ['delighted']]]
const ID_RE = /Ben-T-\d{10}/gi
const AGG_RE = /\b(how many|number of|count|most|top|biggest|common|commonly|typically|usually|generally|which customers|list|who are|percentage|share of|trend|what do (customers|people|they))\b/i
const BRIEF_RE = /\b(what should i know|brief me|catch me up|summar|overview|tell me about|who is|what are they like|before (i|my|the) (call|visit|meeting|next))\b/i
const GROUPS = [[/\b(worr|concern|afraid|fear|anxi|nervous|risk)/, ['concern']], [/\b(budget|money|price|cost|negotiat|discount|emi|loan)/, ['money']], [/\b(style|look|colour|color|finish|design|aesthetic)/, ['style']], [/\b(decid|decision|convince)/, ['decision']], [/\b(family|household|kids?|child|elder|parent|pets?)/, ['household', 'addon']], [/\b(want|need|like|lifestyle|must have|cook|pooja|gaming|hosts?)/, ['lifestyle', 'style']], [/\b(reach|contact|channel|whatsapp|call|email|language)/, ['comms']]]

export function plan(question, { scopeIds, book }) {
  let q = String(question || '')
  const ids = [...new Set((q.match(ID_RE) || []).map((x) => x.replace(/^ben-t-/i, 'Ben-T-')))]
  q = q.replace(ID_RE, ' ')
  const low = q.toLowerCase()
  const filters = {}
  for (const [w, city] of Object.entries(CITY_ALIASES)) if (new RegExp(`\\b${w}\\b`).test(low)) filters.city = city
  for (const [re, st] of STAGE_WORDS) if (re.test(low)) { filters.stage = st; break }
  for (const [re, ms] of MOOD_WORDS) if (re.test(low)) { filters.moods = ms; break }
  if (/\b(this week|last week|past week|last 7 days|last seven days)\b/.test(low)) filters.sinceDays = 7
  else if (/\b(today|yesterday|last 2 days)\b/.test(low)) filters.sinceDays = 2
  else if (/\b(this month|last month|last 30 days|past month)\b/.test(low)) filters.sinceDays = 30
  const strip = low.replace(new RegExp(`\\b(${[...Object.keys(CITY_ALIASES), 'this week', 'last week', 'this month', 'last month', 'today', 'yesterday', 'booked', 'in production', 'in design'].join('|')})\\b`, 'g'), ' ')
  const terms = tokens(strip)
  const groups = GROUPS.filter(([re]) => re.test(low)).flatMap(([, g]) => g)
  return { ids, filters, terms, intent: AGG_RE.test(low) ? 'aggregate' : 'lookup', brief: BRIEF_RE.test(low), groups, question: String(question || '').trim() }
}

/** Which customers pass the plan's structured filters, within the asker's scope: a mask by customer position. */
function customerMask(book, scopeIds, p, onlyCid) {
  const mask = new Uint8Array(book.customers.length)
  let n = 0
  const sinceMs = p.filters.sinceDays ? Date.parse(book.asOf + 'T23:59:59Z') - p.filters.sinceDays * 864e5 : null
  for (const c of book.customers) {
    if (scopeIds && !scopeIds.has(c.id)) continue
    if (onlyCid && c.id !== onlyCid) continue
    const r = book.row(c)
    if (p.filters.city && c.city !== p.filters.city) continue
    if (p.filters.stage && c.stage !== p.filters.stage) continue
    if (p.filters.moods && !p.filters.moods.includes(r.mood)) continue
    if (sinceMs && Date.parse(r.lastAt) < sinceMs) continue
    mask[book.index.get(c.id)] = 1
    n++
  }
  return { mask, count: n }
}

/** For "most common", "how many": count customers by trait among the personas in view. A few passages cannot count. */
function themeCounts(book, mask, groups) {
  const counts = new Map()
  let personas = 0
  for (const c of book.customers) {
    if (!mask[book.index.get(c.id)] || !c.persona) continue
    personas++
    for (const t of c.persona.tags) if (!groups.length || groups.includes(t.group)) counts.set(t.label, (counts.get(t.label) || 0) + 1)
  }
  return { personas, themes: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, n]) => ({ label, customers: n, pct: personas ? Math.round((n / personas) * 100) : 0 })) }
}

const clip = (s, n = 650) => trim(s, n)

export async function ask({ question, user, book, index, scopeIds, onlyCid = null, history = [] }) {
  const p = plan(question, { scopeIds, book })
  // customer ids named in the question: the ones the asker may see narrow the search; the rest are refused, not described
  const denied = scopeIds ? p.ids.filter((id) => !scopeIds.has(id)) : p.ids.filter((id) => !book.get(id))
  const allowedIds = p.ids.filter((id) => !denied.includes(id))
  const only = onlyCid || (allowedIds.length === 1 ? allowedIds[0] : null)
  const kinds = new Set(chunkKindsFor(user))
  const { mask, count: filteredTo } = customerMask(book, scopeIds, p, only)
  const inScope = scopeIds ? scopeIds.size : book.customers.length
  const scope = { inScope, filteredTo }
  if (denied.length && !allowedIds.length && !onlyCid)
    return { answer: `${denied.join(', ')} ${denied.length === 1 ? 'is' : 'are'} not in your view, so I cannot answer about ${denied.length === 1 ? 'that customer' : 'them'}. Ask your manager or an admin if you should have access.`, sources: [], mode: 'refused' }
  if (!filteredTo) return { answer: 'No customers in your view match those filters, so there is nothing to search.', sources: [], mode: 'search' }
  const weighted = expand(p.terms)
  let hits = weighted.size ? index.search(weighted, { mask, kinds, onlyCid: only }) : []
  if (only && (p.brief || !hits.length)) hits = briefHits(index, book, only, kinds)
  // how many customers the question touches: hits within half the best score
  const best = hits.length ? hits[0].score : 0
  const touched = new Map()
  for (const h of hits) if (h.score >= best * 0.45) touched.set(h.chunk.cid, (touched.get(h.chunk.cid) || 0) + 1)
  const perCustomer = only ? 14 : 2
  const pick = []
  const per = new Map()
  for (const h of hits) {
    const n = per.get(h.chunk.cid) || 0
    if (n >= perCustomer) continue
    per.set(h.chunk.cid, n + 1)
    pick.push(h)
    if (pick.length >= (only ? 14 : 12)) break
  }
  const themes = p.intent === 'aggregate' && !only ? themeCounts(book, mask, p.groups) : null
  const matched = { customers: touched.size, ofFiltered: filteredTo, byCity: tally(touched.keys(), (id) => book.get(id).city) }
  const cites = pick.map((h, i) => {
    const c = book.get(h.chunk.cid), r = book.row(c)
    return { n: i + 1, cid: c.id, city: c.city, config: c.config, stage: r.stageLabel, kind: h.chunk.kind, title: h.chunk.title, date: h.chunk.date, ref: h.chunk.ref, snippet: clip(h.chunk.text, 360), text: h.chunk.text }
  })
  const sources = cites.map(({ text, ...c }) => c)
  const tail = denied.length ? `\n(Not included: ${denied.join(', ')}, not in your view.)` : ''
  if (!cites.length && !(themes && themes.themes.length)) return { answer: only ? `There is nothing in ${only}'s records about that.` : 'I found nothing in the records you can see about that.', sources: [], mode: 'search' }
  if (aiStatus().on) {
    try {
      const out = await askClaude({ question: p.question, history, citations: cites, themes, matched, scope, bookAsOf: book.asOf, customerOnly: only })
      return { answer: out.text + tail, sources, mode: 'claude' }
    } catch (e) {
      return { answer: plainAnswer(p, cites, themes, matched, only) + tail, sources, mode: 'search', note: 'Claude did not answer, so these are the matching records.' }
    }
  }
  return { answer: plainAnswer(p, cites, themes, matched, only) + tail, sources, mode: 'search' }
}

/** A customer briefing: their persona, the latest episodes and what is still owed, not a keyword match. */
function briefHits(index, book, cid, kinds) {
  const all = index.byCid.get(cid) || []
  const of = (k) => all.filter((i) => index.chunks[i].kind === k && kinds.has(k)).map((i) => index.chunks[i])
  const eps = of('episode').sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 5)
  const m = book.memory(book.get(cid))
  const owed = [...m.overdue, ...m.open.filter((x) => !m.overdue.includes(x)), ...m.broken].slice(0, 6)
  const out = [...of('persona'), ...of('profile'), ...eps].map((c, i) => ({ chunk: c, score: 100 - i }))
  if (owed.length) out.push({ chunk: { id: -1, ci: book.index.get(cid), cid, kind: 'episode', title: 'Promises still owed or not kept', date: book.asOf, ref: null, text: `Promises: ${owed.map((x) => `${x.name} promised "${x.what}" by ${String(x.by).slice(0, 10)} (${x.kept === false ? 'not kept' : x.kept == null && x.by && Date.parse(x.by) < Date.parse(book.asOf) ? 'overdue' : 'open'})`).join('; ')}.` }, score: 50 })
  return out
}

function tally(ids, f) {
  const m = new Map()
  for (const id of ids) { const k = f(id); m.set(k, (m.get(k) || 0) + 1) }
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([label, n]) => ({ label, n }))
}

/** With no Claude: the matching records, in a few plain lines, each with its source number. */
export function plainAnswer(p, citations, themes, matched, only) {
  const lines = []
  if (themes && themes.themes.length) lines.push(`Across ${themes.personas} built personas in this view, the most common themes are: ${themes.themes.slice(0, 5).map((t) => `${t.label} (${t.customers}, ${t.pct}%)`).join('; ')}.`)
  if (!only && matched.customers > 1) lines.push(`${matched.customers} of ${matched.ofFiltered} customers in view have records that match.`)
  const w = expand(p.terms)
  for (const c of citations.slice(0, only ? 6 : 5)) {
    // the sentences of the record that carry the question's words, best first, kept in their order
    const ss = c.text.split(/(?<=[a-z0-9)"”'][.!?])\s+/)
    const score = (x) => tokens(x).reduce((a, t) => a + (w.get(t) || 0), 0)
    const best = ss.map((x, i) => ({ x, i, s: score(x) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, 2).sort((a, b) => a.i - b.i).map((o) => o.x).join(' ')
    lines.push(`${only ? '' : `${c.cid} (${c.city}, ${c.config}): `}${trim(best, 240)} [${c.n}]`)
  }
  return lines.join('\n')
}

export { CITIES }
