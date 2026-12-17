// Spend metering for ADLC evals whose agent calls Claude through fetch or the Anthropic SDK (which uses the global fetch),
// so the eval needs no change in the app's own code. List prices, USD per million tokens (same table as SKU Creator's
// services/ai.ts). Haiku 5.5 has no published rate in this repo: costed at Haiku 4.5's, an estimate.
const P = {
  'claude-opus-5-5': [4, 20, 5, 0.2],
  'claude-sonnet-5-5': [2, 10, 2.5, 0.2],
  'claude-haiku-5-5': [1, 5, 1.25, 0.1],
  'claude-haiku-4-5': [1, 5, 1.25, 0.1],
}
/** Dollars for one response's usage block ({input_tokens, output_tokens, cache_*}); unknown models cost as Opus. */
export function costOf(model, u = {}) {
  const k = Object.keys(P).find((m) => String(model || '').startsWith(m)) || 'claude-opus-5-5'
  const [i, o, w, r] = P[k]
  return ((u.input_tokens || 0) * i + (u.output_tokens || 0) * o + (u.cache_creation_input_tokens || 0) * w + (u.cache_read_input_tokens || 0) * r) / 1e6
}
let installed = false, current = null
/** Count every Anthropic Messages response (JSON, or SSE stream's usage) against `ctx` while `fn` runs. Call after any egress guard is installed. */
export async function metered(ctx, fn) {
  if (!installed) {
    installed = true
    const real = globalThis.fetch
    globalThis.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      const res = await real(input, init)
      if (current && /api\.anthropic\.com\/v1\/messages/.test(url)) {
        const c = current
        res.clone().text().then((t) => {
          let model = '', u = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
          try { const j = JSON.parse(t); model = j.model; Object.assign(u, j.usage || {}) } catch {
            for (const line of t.split('\n')) { if (!line.startsWith('data:')) continue; try { const j = JSON.parse(line.slice(5)); const m = j.message || {}; if (m.model) model = m.model; const us = m.usage || j.usage; if (us) for (const k of Object.keys(u)) if (us[k] != null && (k !== 'input_tokens' || j.type === 'message_start')) u[k] = Math.max(u[k], us[k]) } catch {} }
          }
          c.spend(costOf(model, u), { in: (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0), out: u.output_tokens || 0 })
        }).catch(() => {})
      }
      return res
    }
  }
  current = ctx
  try { return await fn() } finally { await new Promise((r) => setTimeout(r, 50)); current = null }
}
