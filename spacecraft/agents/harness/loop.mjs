// The agent loop every SpaceCraft agent runs on (PD, 12 Dec 2026: "structures and systems that allow us to build that
// harness, using which we can build this agent and other agents in the system").
//
// An agent is a definition, not a program:
//   { name, title, model, effort, runCap ($), maxTurns, system (its standing instructions),
//     tools: [{ name, description, input_schema, run(input, ctx) }],   what it may do, all read-only on the design
//     brief(ctx) -> text }                                              what the harness found before Claude is called
// The loop: the brief goes in; each turn Claude answers or calls tools; each call is checked against its schema before it
// runs; a picture comes back as an image the agent sees (and is kept as evidence); the caps are checked before every call;
// every turn is written to the run's transcript. It stops when the agent is done, a cap or the turn limit is reached, or
// Claude declines.
import Anthropic from '@anthropic-ai/sdk'
import { appendFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { claude, costOf, mayCall, record } from './claude.mjs'
import { runDir, saveRun } from './store.mjs'

/** A tool's input against its JSON schema (the shapes the agents use: object, string, number, integer, boolean, array, enum). */
export function validate(schema, v, at = 'input') {
  if (!schema) return null
  const t = schema.type
  if (schema.enum && !schema.enum.includes(v)) return `${at} must be one of ${schema.enum.join(', ')}`
  if (t === 'object') {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return `${at} must be an object`
    for (const k of schema.required || []) if (v[k] === undefined || v[k] === null) return `${at}.${k} is required`
    for (const [k, s] of Object.entries(schema.properties || {})) if (v[k] !== undefined && v[k] !== null) { const e = validate(s, v[k], `${at}.${k}`); if (e) return e }
    return null
  }
  if (t === 'array') { if (!Array.isArray(v)) return `${at} must be an array`; for (let i = 0; i < v.length; i++) { const e = validate(schema.items, v[i], `${at}[${i}]`); if (e) return e } return null }
  if (t === 'string') return typeof v === 'string' ? null : `${at} must be a string`
  if (t === 'number') return typeof v === 'number' && isFinite(v) ? null : `${at} must be a number`
  if (t === 'integer') return Number.isInteger(v) ? null : `${at} must be a whole number`
  if (t === 'boolean') return typeof v === 'boolean' ? null : `${at} must be true or false`
  return null
}

const apiTool = (t) => ({ name: t.name, description: t.description, input_schema: t.input_schema })
// a tool's result as tool_result content: text, and a picture as an image block (base64 PNG or JPEG)
function asContent(r) {
  if (r == null) return [{ type: 'text', text: 'done' }]
  if (typeof r === 'string') return [{ type: 'text', text: r }]
  const out = []
  for (const im of [].concat(r.images || (r.image ? [r.image] : []))) out.push({ type: 'image', source: { type: 'base64', media_type: im.mime || 'image/png', data: im.data } })
  out.push({ type: 'text', text: r.text != null ? String(r.text) : JSON.stringify(r.json ?? r) })
  return out
}
// the transcript keeps a picture as its file name, never its bytes
const forLog = (content) => (Array.isArray(content) ? content.map((b) => {
  if (b.type === 'image') return { type: 'image', file: b._file || '(picture)' }
  if (b.type === 'tool_result') return { ...b, content: forLog(b.content) }
  if (b.type === 'thinking') return { type: 'thinking', text: b.thinking || '' }
  return b
}) : content)

/**
 * Runs an agent. ctx: { run, emit(event) , ... the agent's world }. Returns { ended, why }.
 * Events: { kind: 'turn'|'note'|'tool'|'result'|'end', ... } for the page's live log.
 */
export async function runAgent(def, ctx) {
  const { run } = ctx, emit = ctx.emit || (() => {})
  const T = path.join(runDir(run.id), 'transcript.jsonl'), log = (o) => appendFileSync(T, JSON.stringify({ at: new Date().toISOString(), ...o }) + '\n')
  writeFileSync(T, '')
  const byName = new Map(def.tools.map((t) => [t.name, t]))
  const brief = await def.brief(ctx)
  const messages = [{ role: 'user', content: brief }]
  log({ role: 'user', content: brief })
  const note = (text, extra = {}) => { run.log.push({ at: new Date().toISOString(), text, ...extra }); saveRun(run); emit({ kind: 'note', text, ...extra }) }
  let ended = null, why = ''
  for (let turn = 1; turn <= def.maxTurns && !ended; turn++) {
    const gate = mayCall({ run: run.id, runCap: def.runCap })
    if (!gate.ok) { ended = 'stopped'; why = gate.why; break }
    let msg
    try {
      msg = await claude().beta.messages.create({
        model: def.model, max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01', 'thinking-display-updates-2026-08-18'],
        fallbacks: 'default',
        thinking: { type: 'adaptive', display: 'updates' }, output_config: { effort: def.effort || 'high' },
        cache_control: { type: 'ephemeral' },
        system: [{ type: 'text', text: def.system }],
        tools: def.tools.map(apiTool), messages,
      })
    } catch (e) {
      ended = 'failed'
      why = e instanceof Anthropic.RateLimitError ? 'Claude is rate-limited: try again in a minute'
        : e instanceof Anthropic.AuthenticationError ? 'The Claude key was refused'
        : e instanceof Anthropic.APIError ? `Claude's API answered ${e.status}: ${String(e.message).slice(0, 200)}`
        : `Could not reach Claude: ${String(e.message || e).slice(0, 200)}`
      break
    }
    const usd = costOf(def.model, msg.usage)
    record({ at: new Date().toISOString(), agent: def.name, run: run.id, model: msg.model || def.model, usage: msg.usage, usd })
    run.turns = turn; run.usd = +(run.usd + usd).toFixed(4); saveRun(run)
    log({ role: 'assistant', stop: msg.stop_reason, usage: msg.usage, content: forLog(msg.content) })
    emit({ kind: 'turn', turn, usd: run.usd })
    for (const b of msg.content) {
      if (b.type === 'text' && b.text.trim()) note(b.text.trim())
      else if (b.type === 'thinking' && (b.thinking || '').trim()) note(b.thinking.trim(), { thinking: true })
    }
    if (msg.stop_reason === 'refusal') { ended = 'declined'; why = (msg.stop_details && msg.stop_details.explanation) || 'Claude declined to continue'; break }
    const uses = msg.content.filter((b) => b.type === 'tool_use')
    if (!uses.length) { ended = 'done'; break }
    if (msg.stop_reason === 'max_tokens') { ended = 'failed'; why = 'An answer ran past its length limit'; break }
    messages.push({ role: 'assistant', content: msg.content })
    const results = []
    for (const u of uses) {
      const t = byName.get(u.name)
      const bad = !t ? `No tool called ${u.name}` : validate(t.input_schema, u.input)
      if (bad) { results.push({ type: 'tool_result', tool_use_id: u.id, is_error: true, content: [{ type: 'text', text: bad }] }); emit({ kind: 'tool', name: u.name, error: bad }); continue }
      emit({ kind: 'tool', name: u.name, input: u.input })
      try {
        const r = await t.run(u.input, ctx)
        const content = asContent(r)
        const files = [].concat(r && (r.images || (r.image ? [r.image] : [])) || []).map((im) => im.file).filter(Boolean)
        content.filter((b) => b.type === 'image').forEach((b, i) => { Object.defineProperty(b, '_file', { value: files[i], enumerable: false }) })
        results.push({ type: 'tool_result', tool_use_id: u.id, content })
        if (files.length) emit({ kind: 'shot', files, caption: r.caption || '' })
      } catch (e) {
        results.push({ type: 'tool_result', tool_use_id: u.id, is_error: true, content: [{ type: 'text', text: `The tool failed: ${String(e.message || e).slice(0, 400)}` }] })
        emit({ kind: 'tool', name: u.name, error: String(e.message || e).slice(0, 200) })
      }
    }
    const left = def.maxTurns - turn
    if (left <= 3) results.push({ type: 'text', text: left > 0 ? `${left} turn${left === 1 ? '' : 's'} left: record what you have found and finish.` : 'This is your last turn: record what you have found now.' })
    messages.push({ role: 'user', content: results })
    log({ role: 'user', content: forLog(results) })
  }
  if (!ended) { ended = 'stopped'; why = `The turn limit (${def.maxTurns}) was reached` }
  emit({ kind: 'end', ended, why })
  return { ended, why }
}
