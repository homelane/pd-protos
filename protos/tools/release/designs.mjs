// The release gate's design check: every sample brief (prototype-3/data/personas.js) designed by SpaceCraft's one design
// engine on every template plan, and each test journey's brief on its own plan (data/roster_ids.js), in several processes
// side by side (tools/release/design-worker.mjs). Each first design is read for what the journey depends on: the canvas
// rules PD's click-throughs found broken (tools/release/design-check.js), the quote, what Send gives Homebook, and the 3D.
//   node tools/release/designs.mjs            the whole matrix (about 1.5 minutes)
//   node tools/release/designs.mjs --quick    one brief per plan
//   --json                                    the result as JSON on stdout
//   SC_ENGINE_SCRIPTS=<a prototype-3 copy>    design on another copy (a candidate catalogue, the deployed build)
// Read-only. Exits 1 when a design breaks a rule; warnings alone exit 0.
import { fork } from 'node:child_process'
import { readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..')

/** The jobs: [{ brief, plan }]; plan null is the brief's own test plan. */
export function matrix({ quick = false, scripts } = {}) {
  const P3 = scripts || process.env.SC_ENGINE_SCRIPTS || path.join(ROOT, 'SpaceCraft Alterego/prototype-3')
  // the three data files as the page loads them (templates.js declares HOME_TEMPLATES with const: read it in the same script)
  const w = {}
  w.window = w
  const src = ['data/roster_ids.js', 'data/personas.js', 'data/templates.js'].map((f) => readFileSync(path.join(P3, f), 'utf8')).join('\n;\n')
  vm.runInNewContext(`${src}\n;window.HOME_TEMPLATES = typeof HOME_TEMPLATES !== 'undefined' ? HOME_TEMPLATES : window.HOME_TEMPLATES;`, w, { filename: 'data' })
  const briefs = Object.keys(w.CUSTOMERS || {}), plans = (w.HOME_TEMPLATES || []).map((t) => t.id)
  const own = Object.keys(w.ROSTER_IDS || {}).filter((k) => briefs.includes(k)).map((k) => ({ brief: k, plan: null, journey: w.ROSTER_IDS[k] }))
  if (quick) return [...plans.map((p, i) => ({ brief: briefs[i % briefs.length], plan: p })), ...own.slice(0, 2)]
  return [...plans.flatMap((p) => briefs.map((b) => ({ brief: b, plan: p }))), ...own]
}

/** Runs the jobs in `workers` processes; resolves the results, one per job. onResult(r) as each lands. */
export function runDesigns(jobs, { workers = Math.max(2, Math.min(6, os.cpus().length - 3)), env = {}, onResult } = {}) {
  // a worker loads the whole canvas once (about 6 s), then designs its share; deal the jobs round the workers
  const shares = Array.from({ length: Math.min(workers, jobs.length) }, () => [])
  jobs.forEach((j, i) => shares[i % shares.length].push(j))
  return Promise.all(shares.map((share) => new Promise((res) => {
    const got = []
    const child = fork(path.join(HERE, 'design-worker.mjs'), [JSON.stringify(share)], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] })
    let buf = '', err = ''
    child.stdout.on('data', (d) => {
      buf += d
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1)
        if (!line.startsWith('{')) continue
        const r = JSON.parse(line); got.push(r); if (onResult) onResult(r)
      }
    })
    child.stderr.on('data', (d) => { err += d })
    child.on('exit', (code) => {
      // a worker that died part way: its remaining jobs fail with its last words
      for (const j of share.slice(got.length)) { const r = { ...j, ok: false, secs: 0, error: `the design engine stopped (exit ${code}): ${err.trim().split('\n').slice(-3).join(' | ')}` }; got.push(r); if (onResult) onResult(r) }
      res(got)
    })
  }))).then((all) => all.flat())
}

/** Folds the results into { fails, warns, lines } for a report. */
export function summarise(results) {
  const fails = [], warns = []
  for (const r of results) {
    const where = `${r.brief} on ${r.plan ? r.plan.replace(/^template-/, '') : 'its own plan'}${r.journey ? ` (${r.journey})` : ''}`
    if (!r.ok) { fails.push({ where, rule: 'designs', what: r.error }); continue }
    for (const p of r.problems) (p.level === 'warn' ? warns : fails).push({ where, rule: p.rule, room: p.room, what: p.what })
  }
  return { fails, warns }
}

// ---- run on its own
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const quick = process.argv.includes('--quick'), json = process.argv.includes('--json')
  const jobs = matrix({ quick })
  const t0 = Date.now()
  if (!json) console.log(`Designing ${jobs.length} first designs...`)
  const results = await runDesigns(jobs, { onResult: (r) => { if (!json) process.stdout.write(`  ${r.ok && !r.problems.some((p) => p.level !== 'warn') ? '✓' : '✗'} ${r.brief} on ${r.plan || 'its own plan'} ${r.ok ? `₹${(r.payable / 1e5).toFixed(1)}L, ${r.units} units` : r.error} (${r.secs.toFixed(1)} s)\n`) } })
  const { fails, warns } = summarise(results)
  // exit once stdout has drained (piped, an exit straight after the write cut it off at 64 KB)
  if (json) { process.stdout.write(`${JSON.stringify({ results, fails, warns })}\n`, () => process.exit(fails.length ? 1 : 0)); await new Promise(() => {}) }
  const byRule = (xs) => Object.entries(xs.reduce((a, x) => ((a[x.rule] = a[x.rule] || []).push(x), a), {}))
  for (const [rule, xs] of byRule(fails)) { console.log(`\n✗ ${rule} (${xs.length})`); for (const x of xs.slice(0, 12)) console.log(`   ${x.where}${x.room ? `, ${x.room}` : ''}: ${x.what}`); if (xs.length > 12) console.log(`   ... ${xs.length - 12} more`) }
  for (const [rule, xs] of byRule(warns)) { console.log(`\n! ${rule} (${xs.length})`); for (const x of xs.slice(0, 4)) console.log(`   ${x.where}: ${x.what}`); if (xs.length > 4) console.log(`   ... ${xs.length - 4} more`) }
  console.log(`\n${results.length} designs, ${fails.length} failures, ${warns.length} warnings · ${((Date.now() - t0) / 1000).toFixed(0)} s`)
  process.exit(fails.length ? 1 : 0)
}
