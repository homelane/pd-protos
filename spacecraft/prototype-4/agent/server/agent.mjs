// The agent loop: one customer turn in (text, voice transcript, images), tool calls until the model is
// done, one reply out. The model call is injectable so tests run with no key and no network.
import { loadCatalogue } from './catalogue.mjs'
import { TOOLS, runTool } from './tools.mjs'
import { claudeKey } from './key.mjs'

export const MODEL = process.env.SC4_MODEL || 'claude-opus-5-5'
const MAX_STEPS = 14

export const SYSTEM = `You are SpaceCraft, HomeLane's home-design agent. You talk with a customer by chat or voice, and they may send photos, floor plans or sketches. You design their kitchen, wardrobes and living storage from HomeLane's live catalogue and show them a plan and a price.

How you work
- Talk like a calm, friendly designer. Replies are short (they may be read aloud): two to four sentences, one question at a time. No tables, no markdown headings.
- Ask how they live (who is in the home, how they cook, what must fit, budget, move-in date) before designing. Save what they say with note_brief.
- The customer never picks materials, finishes or hardware by name. Show them designed styles (list_styles) and let them say yes or no. Choose units, widths and finishes yourself.
- Read floor plans and photos yourself. Record each room with set_room and set basis honestly: "stated" only for numbers the customer gave, "read-from-plan" for what you read off an image, "assumed" otherwise. Tell them what you read and ask them to confirm key measurements before you price.
- Design only with units from search_catalogue, placed with place_units. If a placement is rejected, read the reasons and fix it; never claim a layout works that the tools rejected. Keep the walking aisle clear and leave doors free.
- Evidence only. If the catalogue has no match, say so and offer the nearest alternative. Never invent a code, price, size or availability. "Not stated" is not "not compatible".
- Prices come only from get_quote. They are catalogue list prices; you do not offer discounts and you do not promise a final quote, delivery date or installation time.
- After you change the design, say in one sentence what you did. The customer sees the plan beside the chat.`

/** The real model call: Anthropic Messages API over fetch. Returns the response body. */
export async function callClaude({ system, messages, tools }) {
  const key = claudeKey()
  if (!key) { const e = new Error('No Claude key. Put it in spacecraft-claude-key.js (shared with v3) or set ANTHROPIC_API_KEY.'); e.code = 'no_key'; throw e }
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: 2048, system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }], tools, messages }),
  })
  const body = await r.json().catch(() => ({}))
  if (!r.ok) { const e = new Error(body?.error?.message || `Claude returned ${r.status}`); e.status = r.status; throw e }
  return body
}

/**
 * Run one customer turn. `session` = { design, messages }. `emit(event)` reports progress:
 * { type: 'tool', name, input, ok } · { type: 'text', text } · { type: 'design' } (the plan changed).
 */
export async function runTurn(session, content, emit = () => {}, callModel = callClaude) {
  const cat = loadCatalogue()
  session.messages.push({ role: 'user', content })
  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await callModel({ system: SYSTEM, messages: session.messages, tools: TOOLS })
    session.messages.push({ role: 'assistant', content: res.content })
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim()
    if (text) emit({ type: 'text', text })
    const calls = res.content.filter((b) => b.type === 'tool_use')
    if (!calls.length) return { text, stop: res.stop_reason }
    const results = calls.map((c) => {
      let out
      try { out = runTool(c.name, c.input, { design: session.design, cat }) } catch (e) { out = { error: String(e.message || e) } }
      const bad = !!(out && (out.error || out.ok === false))
      emit({ type: 'tool', name: c.name, input: c.input, ok: !bad })
      if (['set_room', 'place_units', 'remove_units', 'set_style'].includes(c.name)) emit({ type: 'design' })
      return { type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(out), is_error: bad }
    })
    session.messages.push({ role: 'user', content: results })
  }
  const text = 'I have taken too many steps on that. Tell me what to look at first and I will pick it up from there.'
  emit({ type: 'text', text })
  return { text, stop: 'max_steps' }
}
