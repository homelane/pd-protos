// npm run test:dev: the developer test run, in tiers (ADLC: cheap and deterministic first, agents live after).
//   npm run test:dev                       tier 1 (fast, no Claude) then tier 2 (agent evals, live Claude, capped)
//   npm run test:dev -- --fast             tier 1 only: the deterministic suites, free, seconds to a few minutes
//   npm run test:dev -- --agentic          tier 2 only
//   npm run test:dev -- --agentic v2-ask   only those evals (ids from --list)
//   npm run test:dev -- --list             every suite and eval
//   --cap <usd>   total spend ceiling for tier 2 (default 5); each eval also has its own cap
//   --trials <n>  samples per case (default 1; use 3 before a release to see flakiness)
//   --save-baseline  after a reviewed run, keep its pass rates as the bar future runs must meet
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { ROOT, OUT, loadBaseline, saveBaseline, verdict } from './lib.mjs'
import { SUITES, EVALS } from './registry.mjs'

const argv = process.argv.slice(2)
const flag = (k) => argv.includes(k)
const val = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d }
const named = argv.filter((a, i) => !a.startsWith('--') && !['--cap', '--trials'].includes(argv[i - 1]))
const C = (n) => (s) => (process.stdout.isTTY ? `\x1b[${n}m${s}\x1b[0m` : s)
const dim = C(2), bold = C(1), green = C(32), red = C(31), yellow = C(33)

if (flag('--list')) {
  console.log(bold('Tier 1 suites (fast, no Claude)')); SUITES.forEach((s) => console.log(`  ${s.key.padEnd(22)} ${s.name}`))
  console.log(bold('\nTier 2 evals (live Claude)')); EVALS.forEach((e) => console.log(`  ${e.id.padEnd(22)} ${e.app}: ${e.agent}  (cap $${e.capUsd ?? 1})`))
  process.exit(0)
}

const exec = (cmd, cwd, env = {}) => new Promise((resolve) => {
  const p = spawn('/bin/sh', ['-c', cmd], { cwd, env: { ...process.env, ...env } })
  let out = ''
  p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (out += d))
  p.on('close', (code) => resolve({ code, out }))
})

const wantFast = flag('--fast') || !flag('--agentic'), wantAgentic = flag('--agentic') || !flag('--fast')
let failed = 0
fs.mkdirSync(path.join(ROOT, 'tools/.logs'), { recursive: true })

if (wantFast) {
  const list = named.length ? SUITES.filter((s) => named.includes(s.key)) : SUITES
  console.log(bold(`\nTier 1 · deterministic suites (${list.length})`))
  for (const s of list) {
    const t0 = Date.now()
    const r = await exec(s.cmd, path.join(ROOT, s.dir), s.env)
    fs.writeFileSync(path.join(ROOT, 'tools/.logs', `dev-${s.key}.log`), r.out)
    const secs = ((Date.now() - t0) / 1000).toFixed(1)
    const t = r.out.match(/ℹ tests (\d+)[\s\S]*?ℹ pass (\d+)[\s\S]*?ℹ fail (\d+)/)
    console.log(`  ${r.code === 0 ? green('✓') : red('✗')} ${s.name.padEnd(46)} ${dim(secs + 's')} ${t ? `${t[2]} of ${t[1]} tests` : ''}`)
    if (r.code !== 0) { failed++; console.log(dim(r.out.trim().split('\n').slice(-12).map((l) => '      ' + l).join('\n'))) }
  }
}

if (wantAgentic) {
  const list = named.length && !wantFast ? EVALS.filter((e) => named.includes(e.id)) : EVALS
  const cap = Number(val('--cap', 5)), trials = val('--trials', '1')
  console.log(bold(`\nTier 2 · agent evals, live Claude (${list.length}; total cap $${cap}, ${trials} trial${trials === '1' ? '' : 's'} a case)`))
  let total = 0
  for (const e of list) {
    if (total >= cap) { console.log(`  ${yellow('–')} ${e.id.padEnd(22)} skipped: total cap reached`); continue }
    const r = await exec(`${e.cmd} --trials ${trials} --cap ${Math.min(e.capUsd ?? 1, cap - total)}`, path.join(ROOT, e.dir), { ADLC_CHILD: '1', ...(e.env || {}) })
    const file = path.join(OUT, `${e.id}.json`)
    if (!fs.existsSync(file) || r.code !== 0 && !/cases x/.test(r.out)) { failed++; console.log(`  ${red('✗')} ${e.id.padEnd(22)} did not run`); console.log(dim(r.out.trim().split('\n').slice(-8).map((l) => '      ' + l).join('\n'))); continue }
    const res = JSON.parse(fs.readFileSync(file, 'utf8')); total += res.usd
    const v = verdict(res, loadBaseline(e.id))
    if (flag('--save-baseline') && v.ok) saveBaseline(res)
    if (!v.ok) failed++
    console.log(`  ${v.ok ? green('✓') : red('✗')} ${e.id.padEnd(22)} guardrails ${res.guardFails.length ? red('failed') : 'held'} · quality ${res.quality.pass}/${res.quality.total}${v.newBaseline ? dim(' (no baseline yet)') : ''} · $${res.usd.toFixed(2)} ${dim(res.seconds + 's')}`)
    v.why.forEach((w) => console.log(`      ${red('·')} ${w}`))
  }
  console.log(dim(`  spent $${total.toFixed(2)} of $${cap}; traces in tools/.adlc/`))
}
console.log(failed ? red(`\n${failed} failed`) : green('\nAll green'))
process.exit(failed ? 1 : 0)
