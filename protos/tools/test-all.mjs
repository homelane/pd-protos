// npm run test:all: the doctor, then every project's own tests, one after another, with one summary.
//   npm run test:all -- timeline sku      only those suites (keys below)
// Each suite's full output goes to tools/.logs/<key>.log; a failing suite prints its last lines.
import { mkdirSync, writeFileSync } from 'node:fs'
import { LOCAL, P, bold, dim, mark, pad, run } from './lib.mjs'

const SUITES = [
  { key: 'doctor', name: 'Doctor (cross-folder checks)', dir: '.', cmd: 'node tools/doctor.mjs' },
  { key: 'roster-model', name: 'Homebook model assertions', dir: 'OMS Alterego/oms-console', cmd: 'npm test', count: /(\d+) of (\d+)|(\d+)\/(\d+)/ },
  { key: 'roster-ledger', name: 'Homebook ledger service', dir: 'OMS Alterego/oms-console/server', cmd: 'npm test' },
  // Timeline's tests run on its own data, whatever ledger is up
  { key: 'timeline', name: 'Timeline', dir: 'Timeline Alterego', cmd: 'npm test', env: { ROSTER_LEDGER: 'off' } },
  { key: 'sku', name: 'SKU Creator', dir: 'SKU Creator Alterego', cmd: 'npm test' },
  { key: 'aicore', name: 'AICore (schema, pipeline, briefs)', dir: 'AICore', cmd: 'npm test' },
  { key: 'engine', name: 'SpaceCraft design engine (headless, the canvas\'s own code)', dir: 'SpaceCraft Alterego/engine', cmd: 'node --test test/engine.test.mjs' },
  { key: 'spacecraft5', name: 'SpaceCraft v5 plan lab', dir: 'SpaceCraft Alterego/prototype-5', cmd: 'node --test test/lab.test.mjs' },
  { key: 'spacecraft4ext', name: 'SpaceCraft v4 for visitors (societies, talk)', dir: 'SpaceCraft Alterego/prototype-4/external', cmd: 'node --test test/external.test.mjs' },
  { key: 'website', name: 'AEO website (build, checks, journeys)', dir: 'AEO Web Alterego/web', cmd: 'npm run verify' },
  { key: 'c360', name: 'Customer 360 (scope, refusals, persona rule, no outside calls)', dir: 'Customer 360 Alterego', cmd: 'npm test' },
  { key: 'showcase', name: 'AI showcase (no outside calls, copilot designs on SpaceCraft)', dir: 'AI Showcase Alterego', cmd: 'npm test' },
  { key: 'recorder', name: 'Conversation Recorder (flow, OTP, mock Salesforce, recording)', dir: 'Conversation Recorder', cmd: 'npm test' },
  { key: 'cro', name: 'CRO Experiments (estimator maths, reordering, no network)', dir: 'CRO Experiments', cmd: 'npm test' },
  { key: 'website-unit', name: 'AEO website unit tests (engine, estimate, gate, brands, Vercel build)', dir: 'AEO Web Alterego/web', cmd: 'npm test' },
  { key: 'spacecraft-rules', name: 'SpaceCraft v3 rules (budget fit, kept prices, themes, no white)', dir: 'SpaceCraft Alterego/engine', cmd: 'node --test test/rules.test.mjs' },
  { key: 'nucleus-config-dump', name: 'Nucleus config dump integrity', dir: 'Nucleus Config Database Dump', cmd: 'node --test test/dump.test.mjs' },
  { key: 'nucleus-pricing-dump', name: 'Nucleus pricing dump integrity', dir: 'Nucleus Pricing Database Dump', cmd: 'node --test test/dump.test.mjs' },
  ...(LOCAL.tests || []),
]

const want = process.argv.slice(2)
const suites = want.length ? SUITES.filter((s) => want.includes(s.key)) : SUITES
if (!suites.length) { console.log(`Suites: ${SUITES.map((s) => s.key).join(' ')}`); process.exit(1) }

// the line worth showing from a passing run
function summary(out) {
  const t = out.match(/ℹ tests (\d+)[\s\S]*?ℹ pass (\d+)[\s\S]*?ℹ fail (\d+)/)
  if (t) return `${t[2]} of ${t[1]} tests`
  const errs = out.match(/\*\*(\d+) errors?, (\d+) warnings?\.\*\*/)
  const flow = /All five journeys flow/.test(out)
  if (errs) return `${errs[1]} errors, ${errs[2]} warnings${flow ? '; journeys flow' : ''}`
  const ofn = out.match(/(\d+) of (\d+)\b[^\n]*(?:pass|assert)/i) || out.match(/(\d+)\/(\d+) (?:pass|assert)/i)
  if (ofn) return `${ofn[1]} of ${ofn[2]}`
  const doc = out.match(/(\d+) passed, (\d+) to look at, (\d+) failed/)
  if (doc) return `${doc[1]} passed, ${doc[2]} to look at`
  const last = out.trim().split('\n').filter((l) => l.trim()).pop() || ''
  return last.replace(/\x1b\[[0-9;]*m/g, '').slice(0, 70)
}

mkdirSync(P('tools/.logs'), { recursive: true })
console.log(bold(`Protos test:all · ${suites.length} suites`))
const results = []
for (const s of suites) {
  if (process.stdout.isTTY) process.stdout.write(`  ${dim('…')} ${s.name}`)
  const t0 = Date.now()
  const r = await run(s.cmd, { cwd: P(s.dir), env: s.env || {} })
  const secs = ((Date.now() - t0) / 1000).toFixed(1)
  writeFileSync(P('tools/.logs', `${s.key}.log`), r.out)
  const ok = r.code === 0
  results.push({ ...s, ok, secs, out: r.out })
  process.stdout.write(`${process.stdout.isTTY ? '\r\x1b[2K' : ''}  ${ok ? mark.pass : mark.fail} ${pad(s.name, 40)} ${dim(pad(secs + 's', 7))} ${ok ? summary(r.out) : 'failed'}\n`)
  if (!ok) console.log(dim(r.out.trim().split('\n').slice(-20).map((l) => '      ' + l).join('\n')))
}
const failed = results.filter((r) => !r.ok)
console.log(`\n  ${results.length - failed.length} of ${results.length} suites passed${failed.length ? ` · failed: ${failed.map((f) => f.key).join(', ')} (logs in tools/.logs/)` : ''}`)
process.exit(failed.length ? 1 : 0)
