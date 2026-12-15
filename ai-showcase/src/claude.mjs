// Claude, the one outside service. The key is read from ANTHROPIC_API_KEY, else from ~/.protos/claude.env, a file
// outside every project folder so it can never be committed. Claude Opus 5.5, with refusals falling back server-side.
import './egress.mjs'
import Anthropic from '@anthropic-ai/sdk'
import { existsSync, readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const MODEL = process.env.SHOWCASE_MODEL || 'claude-opus-5-5'
export const KEY_FILE = path.join(os.homedir(), '.protos', 'claude.env')

function loadKey() {
  if (process.env.ANTHROPIC_API_KEY) return
  if (!existsSync(KEY_FILE)) return
  for (const line of readFileSync(KEY_FILE, 'utf8').split('\n')) {
    const m = line.match(/^\s*ANTHROPIC_API_KEY\s*=\s*(.+?)\s*$/)
    if (m) process.env.ANTHROPIC_API_KEY = m[1].replace(/^['"]|['"]$/g, '')
  }
}
loadKey()
export const hasKey = () => !!process.env.ANTHROPIC_API_KEY

export class NoKey extends Error {
  constructor() { super(`No Claude key yet: put ANTHROPIC_API_KEY=... in ${KEY_FILE} and restart.`); this.code = 'NO_KEY' }
}

let client = null
const c = () => { if (!hasKey()) throw new NoKey(); return (client ||= new Anthropic()) }

async function call({ system, messages, tools, effort = 'medium', maxTokens = 8000 }) {
  try {
    const res = await c().beta.messages.create({
      model: MODEL, max_tokens: maxTokens,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort },
      system, messages, ...(tools ? { tools } : {}),
    })
    if (res.stop_reason === 'refusal') throw new Error(`Claude declined (${(res.stop_details && res.stop_details.category) || 'no category'}).`)
    return res
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error(`The Claude key was refused: put a valid key in ${KEY_FILE} and restart.`)
    if (e instanceof Anthropic.RateLimitError) throw new Error('Claude is busy: try again in a minute.')
    throw e
  }
}

/** One answer in a fixed shape: Claude fills a strict tool (it cannot be forced, so the prompt asks and we remind once). */
export async function structured({ system, content, tool, effort = 'medium', maxTokens = 8000 }) {
  const tools = [{ ...tool, strict: true }]
  const messages = [{ role: 'user', content }]
  for (let turn = 0; turn < 3; turn++) {
    const res = await call({ system, messages, tools, effort, maxTokens })
    const use = res.content.find((b) => b.type === 'tool_use' && b.name === tool.name)
    if (use) return use.input
    messages.push({ role: 'assistant', content: res.content })
    messages.push({ role: 'user', content: `Please answer by calling ${tool.name} now.` })
  }
  throw new Error(`Claude did not answer with ${tool.name}.`)
}

/** A conversation with tools: run(name, input) answers each call; returns the reply text, the calls and the messages. */
export async function agent({ system, messages, tools, run, effort = 'medium', maxTurns = 12 }) {
  const msgs = [...messages]
  const calls = []
  let text = ''
  for (let turn = 0; turn < maxTurns; turn++) {
    const res = await call({ system, messages: msgs, tools, effort })
    msgs.push({ role: 'assistant', content: res.content })
    text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim()
    const uses = res.content.filter((b) => b.type === 'tool_use')
    if (!uses.length) break
    const results = []
    for (const u of uses) {
      let out
      try { out = await run(u.name, u.input || {}) } catch (e) { out = { error: e.message } }
      calls.push({ name: u.name, input: u.input, result: out })
      results.push({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(out), ...(out && out.error ? { is_error: true } : {}) })
    }
    msgs.push({ role: 'user', content: results })
  }
  return { text, calls, messages: msgs }
}

/** An image the browser sent as a data URL, as a Claude image block. */
export function imageBlock(dataUrl) {
  const m = String(dataUrl || '').match(/^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/)
  if (!m) throw new Error('Send images as JPEG, PNG, WebP or GIF data URLs.')
  return { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } }
}
