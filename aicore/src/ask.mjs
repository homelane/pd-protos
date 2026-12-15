// Ask AICore a question in plain words (npm run ask -- "…"). Claude reads the store's own map (every table, view and
// column with its comment: npm run describe), writes read-only SQL, AICore runs it in a read-only transaction, and
// Claude answers from the rows it got back, naming the queries it ran. It never writes, and never answers past the rows.
//
// The key: ANTHROPIC_API_KEY, else AICore/.env (ANTHROPIC_API_KEY=…, ignored by git). Or AICORE_CLAUDE_URL names a local
// Messages proxy that holds its own key (Homebook's Ask proxy: http://127.0.0.1:8770/v1/messages), and AICore needs
// none. AICORE_MODEL picks the model.
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { ROOT } from './db.mjs'

export const MODEL = process.env.AICORE_MODEL || 'claude-opus-5-5'
export const CLAUDE_URL = process.env.AICORE_CLAUDE_URL || 'https://api.anthropic.com/v1/messages'
const viaProxy = CLAUDE_URL !== 'https://api.anthropic.com/v1/messages'
const MAX_ROUNDS = 8, MAX_ROWS = 200, MAX_CELL = 400

export function apiKey() {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY
  const f = path.join(ROOT, '.env')
  if (existsSync(f)) { const m = readFileSync(f, 'utf8').match(/^\s*ANTHROPIC_API_KEY\s*=\s*"?([^"\s]+)"?/m); if (m) return m[1] }
  return null
}

/** The store's map for the model: every table and view, its columns with their types and comments. */
export async function schemaMap(db) {
  const t = (await db.query(`select c.relname as tbl, case c.relkind when 'v' then 'view' else 'table' end as kind, obj_description(c.oid) as about
    from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r','v') and c.relname not in ('schema_migration')
    order by c.relkind, c.relname`)).rows
  const out = []
  for (const r of t) {
    const cols = (await db.query(`select a.attname as col, format_type(a.atttypid, a.atttypmod) as type, col_description(a.attrelid, a.attnum) as about
      from pg_attribute a where a.attrelid = $1::regclass and a.attnum > 0 and not a.attisdropped order by a.attnum`, [r.tbl])).rows
    out.push(`${r.kind} ${r.tbl}${r.about ? ' -- ' + r.about : ''}\n` + cols.filter((c) => !/^(src_hash|run_id)$/.test(c.col)).map((c) => `  ${c.col} ${c.type}${c.about ? ' -- ' + c.about : ''}`).join('\n'))
  }
  return out.join('\n')
}

const SYSTEM = (map, today) => `You answer questions about HomeLane's prototype data from AICore, a Postgres store (PGlite) that consolidates the apps: Homebook (the order ledger: customers, homes, every event), SpaceCraft (designs, plans, quotes, BOMs), the catalogue (SKUs, styles), Timeline, the website and SKU Creator. Today is ${today}.

How to work:
- Use the run_sql tool to read the store. Only SELECT (or WITH … SELECT) queries; they run in a read-only transaction. Start with what the comments below say a table holds; join on the ids they name. Look before you assume: check a value's spelling with a small query when unsure.
- Answer only from the rows you got back. If the store doesn't hold it, say so plainly and say what it does hold. Never invent a number, a name or a reason.
- Money is in whole rupees: write it the Indian way (₹12,34,567, or ₹12.3L for lakhs). Sizes are in mm.
- Customers are known by their ID (Ben-T-30200000NN is the synthetic test set). There are no phone numbers or emails in the store; never ask for any.
- Keep the answer short and plain: a sentence or two, then a small table if it helps. End with a line "Queries:" listing the SQL you relied on, one per line.

The store's map (table or view, then its columns, each with what it means):
${map}`

const TOOLS = [{ name: 'run_sql', description: `Run one read-only SQL query on AICore and get the rows back (at most ${MAX_ROWS}; long values are cut).`,
  input_schema: { type: 'object', properties: { sql: { type: 'string', description: 'One SELECT or WITH query.' }, why: { type: 'string', description: 'What this query is for, in a few words.' } }, required: ['sql'] } }]

/** Runs one read-only query: refused unless it reads, run in a read-only transaction, rows capped. */
export async function readOnly(db, sql) {
  const q = String(sql || '').trim().replace(/;\s*$/, '')
  if (!/^(select|with)\b/i.test(q) || /;/.test(q)) return { error: 'Only one SELECT or WITH query, no semicolons.' }
  try {
    const r = await db.transaction(async (tx) => { await tx.exec('set transaction read only'); await tx.exec(`set local statement_timeout = '15s'`); return tx.query(q) })
    const cut = (v) => { const s = v === null || v === undefined ? v : typeof v === 'object' ? JSON.stringify(v) : v; return typeof s === 'string' && s.length > MAX_CELL ? s.slice(0, MAX_CELL) + '…' : s }
    return { rows: r.rows.slice(0, MAX_ROWS).map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, cut(v)]))), row_count: r.rows.length, truncated: r.rows.length > MAX_ROWS }
  } catch (e) { return { error: String(e.message || e).slice(0, 500) } }
}

async function claude(key, body) {
  const headers = { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', ...(key ? { 'x-api-key': key } : {}) }
  const r = await fetch(CLAUDE_URL, { method: 'POST', signal: AbortSignal.timeout(180000), headers, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`Claude ${r.status}: ${(j.error && j.error.message) || 'no answer'}`)
  return j
}

/** Asks a question. opts.log(text) is told each query as it runs. Returns { answer, queries }. */
export async function ask(db, question, { log = () => {}, key = apiKey(), model = MODEL } = {}) {
  if (!key && !viaProxy) throw new Error('No Claude key: set ANTHROPIC_API_KEY, put ANTHROPIC_API_KEY=… in AICore/.env (git ignores it), or point AICORE_CLAUDE_URL at a local proxy that holds one (Homebook\'s Ask proxy: http://127.0.0.1:8770/v1/messages).')
  if (viaProxy) key = null                                              // the proxy holds the key
  const system = [{ type: 'text', text: SYSTEM(await schemaMap(db), new Date().toISOString().slice(0, 10)), cache_control: { type: 'ephemeral' } }]
  const messages = [{ role: 'user', content: question }], queries = []
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const res = await claude(key, { model, max_tokens: 4000, system, tools: TOOLS, messages })
    messages.push({ role: 'assistant', content: res.content })
    const calls = (res.content || []).filter((c) => c.type === 'tool_use')
    if (!calls.length || res.stop_reason !== 'tool_use') return { answer: (res.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim(), queries }
    const results = []
    for (const c of calls) {
      log(`  ${c.input.why ? c.input.why + ': ' : ''}${String(c.input.sql).replace(/\s+/g, ' ').slice(0, 160)}`)
      const out = await readOnly(db, c.input.sql)
      queries.push({ sql: c.input.sql, rows: out.row_count ?? null, error: out.error || null })
      results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(out), is_error: !!out.error })
    }
    messages.push({ role: 'user', content: results })
  }
  return { answer: 'I could not finish within the queries allowed. Ask a narrower question.', queries }
}
