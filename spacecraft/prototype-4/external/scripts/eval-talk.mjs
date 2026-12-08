// The chat's test set, run (npm run eval:talk): each message in test/talk-cases.mjs through step 1 of the chat
// (server/talk.mjs proposeOnly: what Claude proposes, nothing checked or made) on three real homes the design engine
// lays out, scored against what SpaceCraft should make of it, and what Claude says checked too (no material, brand or
// price, no change said to be made before its card). Real Claude: it costs money, so a person runs it, not the tests.
//   node scripts/eval-talk.mjs [--only id,id] [--repeat 2]   prints each case and a summary; the run's detail is kept in
//   the system's temp folder (its path printed), on this Mac only
process.env.SC4X_3D = '0'
import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import Anthropic from '@anthropic-ai/sdk'
import { claudeKey } from '../../../prototype-5/server/key.mjs'
import { publicLooks } from '../../../prototype-5/server/public/looks.mjs'
import { loadCatalogue } from '../../../prototype-5/server/catalogue.mjs'
import * as Soc from '../server/societies.mjs'
import { designLayout } from '../server/server.mjs'
import { proposeOnly, MODEL } from '../server/talk.mjs'
import { makeScore } from './talk-score.mjs'
import { CASES } from '../test/talk-cases.mjs'

const keep = setInterval(() => {}, 1000)   // the design engine's worker lets the process go between jobs
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null }
const only = arg('--only') ? new Set(arg('--only').split(',')) : null, repeat = Number(arg('--repeat') || 1)
const key = claudeKey(); if (!key) { console.error('No Claude key on this Mac.'); process.exit(1) }

// the homes, designed once as a visitor first sees them
const HOMES = { d2: ['meridian-park', 'd2'], e8: ['meridian-park', 'e8'], a1: ['aspen-greens', 'a1'] }
const looks = publicLooks(loadCatalogue()).view, now = { combo: looks.default, family: {}, room: {} }
const homes = {}
for (const [k, [slug, id]] of Object.entries(HOMES)) {
  const info = Soc.planOf(slug, id, false)
  const r = await designLayout(info, { name: `${info.society.name}, ${info.layout.name}`, society: info.society.name, layout: info.layout.name }, {}, {}, { level: 'complete' })
  homes[k] = { info, r }
  console.log(`home ${k}: ${info.society.name} ${info.layout.name}, ${r.design.rooms.length} rooms`)
}
const base = { uses: {}, flip: false, layouts: {}, looks: now, answers: { level: 'complete' } }

// what Claude is billed: input, cached input read and written, output
const used = { in: 0, out: 0, read: 0, write: 0, calls: 0 }
const real = new Anthropic({ apiKey: key })
const client = { beta: { messages: { create: async (req) => { const res = await real.beta.messages.create(req); const u = res.usage || {}; used.calls++
  used.in += u.input_tokens || 0; used.out += u.output_tokens || 0; used.read += u.cache_read_input_tokens || 0; used.write += u.cache_creation_input_tokens || 0; return res } } } }
// Claude Opus 5.5, per million tokens: $4 in, $20 out, $0.20 a cached read, $5 a 5-minute cache write
const dollars = () => (used.in * 4 + used.out * 20 + used.read * 0.2 + used.write * 5) / 1e6

const score = makeScore({ homes, looks })

const runs = []
const todo = CASES.filter((c) => !only || only.has(c.id)).flatMap((c) => Array.from({ length: repeat }, (_, k) => ({ c, k })))
const t0 = Date.now()
for (let i = 0; i < todo.length; i += 4) {
  await Promise.all(todo.slice(i, i + 4).map(async ({ c, k }) => {
    const H = homes[c.home], st = { ...base, uses: c.uses || {} }, s = Date.now()
    let u, err = null
    try {
      u = await proposeOnly({ message: c.say, history: c.history || [], society: H.info.society, layout: H.info.layout, looks, now: st.looks, uses: st.uses, flip: st.flip, layouts: st.layouts, answers: st.answers, current: H.r,
        back: c.back ? base : null, pending: c.pending ? { label: c.pending, room: null, state: base } : null, client })
    } catch (e) { err = String(e.message || e).slice(0, 200) }
    const fails = err ? [`error: ${err}`] : score(u, c)
    runs.push({ id: c.id, k, home: c.home, say: c.say, ok: !fails.length, fails, ms: Date.now() - s, text: u?.text || '', plan: (u?.plan || []).map((a) => ({ name: a.name, input: a.input, label: a.label })), choices: u?.choices || null, offer: u?.offer?.kind || null, show: u?.show || null, pending: u?.pending || null })
  }))
  process.stdout.write(`\r${Math.min(i + 4, todo.length)} of ${todo.length}`)
}
console.log('\n')
const order = new Map(CASES.map((c, i) => [c.id, i]))
runs.sort((a, b) => order.get(a.id) - order.get(b.id) || a.k - b.k)
for (const r of runs) console.log(`${r.ok ? 'pass' : 'FAIL'}  ${r.id.padEnd(24)} ${r.ok ? '' : r.fails.join('; ')}${r.ok ? '' : `\n      "${r.say}" -> ${r.plan.map((a) => a.label).join('; ') || (r.choices ? `asked: ${r.choices.question} [${r.choices.options.join(' / ')}]` : r.offer ? `photos: ${r.offer}` : r.pending ? `waiting change: ${r.pending}` : 'no change')} | "${r.text.slice(0, 140)}"`}`)
const pass = runs.filter((r) => r.ok).length, ms = runs.map((r) => r.ms).sort((a, b) => a - b)
console.log(`\n${pass} of ${runs.length} as SpaceCraft should (${Math.round((pass / runs.length) * 100)}%) · ${MODEL} · ${used.calls} calls · median ${(ms[ms.length >> 1] / 1000).toFixed(1)} s, slowest ${(ms[ms.length - 1] / 1000).toFixed(1)} s · ${Math.round((Date.now() - t0) / 1000)} s in all`)
console.log(`tokens: ${used.in} in, ${used.read} read from cache, ${used.write} written to it, ${used.out} out · about $${dollars().toFixed(2)}`)
const file = path.join(tmpdir(), `sc4x-eval-talk-${new Date().toISOString().replace(/[:.]/g, '-')}.json`)
writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), model: MODEL, pass, of: runs.length, used, dollars: dollars(), runs }, null, 1))
console.log(`detail: ${file}`)
clearInterval(keep); process.exit(0)
