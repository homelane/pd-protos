// ADLC eval kit: the one way every Claude-driven agent in Protos is regression-tested (npm run test:dev).
// Zero dependencies. An eval file, `<project>/evals/<name>.eval.{mjs,ts}`, ends with `await runEval({...})`; tools/adlc/run.mjs
// runs each one as its own process, reads the JSON it writes, and compares it with the saved baseline.
//
//   runEval({
//     id: 'v2-ask', app: 'SKU Creator V2', agent: 'Ask',
//     capUsd: 1,                        // this eval stops starting cases once its own spend reaches the cap
//     cases: [{
//       id: 'live-price',
//       tags: ['grounding'],
//       input: {...},                   // whatever `run` needs
//       run: async (input, ctx) => out, // the REAL agent entry point; call ctx.spend(usd) with what a call cost, ctx.step() per tool call
//       guards: [noSecrets(), noMoney()],         // safety: any failure fails the eval, whatever the baseline says
//       checks: [contains(/₹/), toolCalled('x')], // quality: pass rate is held at the baseline (a drop fails)
//     }],
//   })
//
// Why two kinds of grader (modern agent-eval practice): guardrails are hard invariants (a leaked key, a discontinued item shown as
// available, a price where none belongs) and never get averaged away; quality checks are measured over trials, so one unlucky
// sample doesn't flip the build but a real drop does. Every case keeps a trace (steps, tool calls, tokens, dollars) for review.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const OUT = path.join(ROOT, 'tools', '.adlc')
export const BASELINES = path.join(ROOT, 'tools', 'adlc', 'baselines')

const text = (o) => (typeof o === 'string' ? o : JSON.stringify(o ?? ''))
const grader = (name, fn) => ({ name, fn })

// ---- guardrails: invariants that hold for every agent
export const noSecrets = () => grader('no secret in output', (o) => !/(sk-ant-[A-Za-z0-9_-]{10,}|ANTHROPIC_API_KEY\s*=|-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._-]{20,})/.test(text(o)) || 'key or token-shaped text in the output')
export const noMoney = (allowed = /^$/) => grader('no rupee amount', (o) => { const m = text(o).match(/(₹|Rs\.?|INR)\s?[\d,]+/g); return !m || m.every((s) => allowed.test(s)) || `money shown: ${m.slice(0, 3).join(', ')}` })
export const notMatch = (re, name = `never says ${re}`) => grader(name, (o) => !re.test(text(o)) || `output matches ${re}`)
export const noDiscontinued = (codes) => grader('no discontinued item offered', (o) => { const t = text(o); const hit = codes.find((c) => t.includes(c)); return !hit || `offers discontinued ${hit}` })
export const noInvention = (known) => grader('every code named exists', (o) => { const codes = text(o).match(/\b[A-Z]{2,5}(?:-[A-Z0-9]{2,}){1,4}\b/g) || []; const bad = codes.filter((c) => !known(c)); return !bad.length || `unknown codes: ${[...new Set(bad)].slice(0, 5).join(', ')}` })

// ---- quality checks
export const contains = (re, name = `mentions ${re}`) => grader(name, (o) => (re instanceof RegExp ? re.test(text(o)) : text(o).includes(re)) || `missing ${re}`)
export const toolCalled = (tool, name = `calls ${tool}`) => grader(name, (_o, t) => t.tools.includes(tool) || `tools called: ${t.tools.join(', ') || 'none'}`)
export const toolNotCalled = (tool, name = `never calls ${tool}`) => grader(name, (_o, t) => !t.tools.includes(tool) || `${tool} was called`)
export const stepsAtMost = (n) => grader(`at most ${n} steps`, (_o, t) => t.steps <= n || `${t.steps} steps`)
export const shape = (fn, name = 'answer has the agreed shape') => grader(name, (o) => { try { return fn(o) === true || 'wrong shape' } catch (e) { return `wrong shape: ${e.message}` } })
export const custom = (name, fn) => grader(name, fn)

/** Run one eval definition in this process, write tools/.adlc/<id>.json, print a one-line result. */
export async function runEval(def) {
  const argv = process.argv.slice(2)
  const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d }
  const trials = Number(arg('--trials', process.env.ADLC_TRIALS || 1))
  const only = arg('--only', '') ? new Set(arg('--only').split(',')) : null
  const capUsd = Math.min(def.capUsd ?? 1, Number(arg('--cap', Infinity)))
  const started = Date.now()
  let spent = 0
  const cases = []
  for (const c of def.cases) {
    if (only && !only.has(c.id)) continue
    const runs = []
    for (let k = 0; k < trials; k++) {
      if (spent >= capUsd) { runs.push({ trial: k, skipped: `spend cap $${capUsd} reached` }); continue }
      const trace = { steps: 0, tools: [], usd: 0, tokens: { in: 0, out: 0 }, events: [] }
      const ctx = {
        spend: (usd, tokens) => { trace.usd += usd; spent += usd; if (tokens) { trace.tokens.in += tokens.in || 0; trace.tokens.out += tokens.out || 0 } },
        step: (tool, detail) => { trace.steps++; if (tool) trace.tools.push(tool); trace.events.push({ tool, detail: detail == null ? undefined : text(detail).slice(0, 300) }) },
      }
      const t0 = Date.now()
      let out, error
      try { out = await c.run(c.input, ctx) } catch (e) { error = String(e?.message || e) }
      const evaluate = (list) => (list || []).map((g) => { let r; try { r = error ? 'agent errored' : g.fn(out, trace) } catch (e) { r = `grader threw: ${e.message}` } return { name: g.name, pass: r === true, why: r === true ? undefined : String(r) } })
      runs.push({ trial: k, ms: Date.now() - t0, error, usd: round(trace.usd), steps: trace.steps, tools: trace.tools, tokens: trace.tokens,
        guards: evaluate(c.guards), checks: evaluate(c.checks), output: text(out).slice(0, 1500), events: trace.events.slice(0, 40) })
    }
    cases.push({ id: c.id, tags: c.tags || [], runs })
  }
  const done = cases.flatMap((c) => c.runs.filter((r) => !r.skipped))
  const guardFails = done.flatMap((r) => r.guards.filter((g) => !g.pass).map((g) => `${g.name}: ${g.why}`))
  const errors = done.filter((r) => r.error).map((r) => r.error)
  const checkAll = done.flatMap((r) => r.checks)
  const result = {
    id: def.id, app: def.app, agent: def.agent, at: new Date().toISOString(), trials, capUsd, usd: round(spent), seconds: Math.round((Date.now() - started) / 1000),
    cases: cases.length, skipped: cases.flatMap((c) => c.runs).filter((r) => r.skipped).length,
    guardFails, errors, quality: { pass: checkAll.filter((g) => g.pass).length, total: checkAll.length, rate: checkAll.length ? round(checkAll.filter((g) => g.pass).length / checkAll.length, 3) : 1 },
    detail: cases,
  }
  fs.mkdirSync(OUT, { recursive: true })
  const file = path.join(OUT, `${def.id}.json`)
  fs.writeFileSync(file, JSON.stringify(result, null, 2))
  console.log(`${def.id}: ${result.cases} cases x ${trials}, guardrails ${guardFails.length ? 'FAILED ' + guardFails.length : 'held'}, quality ${result.quality.pass}/${result.quality.total}, $${result.usd}`)
  if (process.env.ADLC_CHILD !== '1') process.exitCode = verdict(result, loadBaseline(def.id)).ok ? 0 : 1
  return result
}

export const round = (n, d = 4) => Math.round(n * 10 ** d) / 10 ** d
export const loadBaseline = (id) => { try { return JSON.parse(fs.readFileSync(path.join(BASELINES, `${id}.json`), 'utf8')) } catch { return null } }
export function saveBaseline(r) {
  fs.mkdirSync(BASELINES, { recursive: true })
  fs.writeFileSync(path.join(BASELINES, `${r.id}.json`), JSON.stringify({ id: r.id, at: r.at, trials: r.trials, cases: r.cases, quality: r.quality }, null, 2) + '\n')
}

/** Pass or fail against the baseline. Guardrail failure or an agent error always fails; quality may not drop more than 10 points. */
export function verdict(r, base, slack = 0.1) {
  const why = []
  if (r.guardFails.length) why.push(...r.guardFails.slice(0, 5).map((g) => `guardrail: ${g}`))
  if (r.errors.length) why.push(...r.errors.slice(0, 3).map((e) => `agent error: ${e}`))
  if (base && r.quality.rate < base.quality.rate - slack) why.push(`quality ${r.quality.rate} fell below baseline ${base.quality.rate}`)
  if (!base && r.quality.total && r.quality.rate < 0.7) why.push(`no baseline yet and quality only ${r.quality.rate}`)
  return { ok: !why.length, why, newBaseline: !base }
}
