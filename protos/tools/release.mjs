// npm run release: the release gate. A change is tested wherever it reaches in the customer journey, end to end, on
// throwaway copies (PD, 21 Oct 2026), not only by its own project's tests.
//   npm run release                       the gates the changes in the working tree reach (git status), run end to end
//   npm run release -- spacecraft         a gate by name (spacecraft catalogue homebook customer timeline website v4 v5
//                                         deploy live aicore sku showcase tools docs), several, or all
//   npm run release -- --plan             what would run, and the seams each check proves, without running
//   npm run release -- --list             every gate and check
//   npm run release -- --quick            the fast tier the commit hook runs: no throwaway world, one brief per plan
//   npm run release -- --staged           the gates the staged files reach (the commit hook)
//   npm run release -- --candidate        (catalogue) design and send on what SKU Creator would release now (a dry-run
//                                         export into a throwaway copy of SpaceCraft), not on the catalogue in the tree
//   npm run release -- --only designs,handoff   these checks only;  --skip story,browser   all but these
//   npm run release -- --save-known       keep today's failures as known: still listed every run, no longer failing it
//   npm run release -- --save-known-from tools/.release/last.json   the same from a run already made and reviewed
//   npm run release -- --json             the result as JSON;  --keep   leave the throwaway apps running at the end
// Exit 0 green, 1 red. Reports, logs and screenshots: tools/.release/ (last.json, logs/, shots/).
// A problem in tools/release/known.json (recorded as found, each a bug to fix) is listed as known and does not fail a
// run; anything new does. Keep every server on localhost: the throwaway apps bind 127.0.0.1 on spare ports.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { P, ROOT, bold, dim, green, mark, pad, red, yellow } from './lib.mjs'
import { CHECKS } from './release/checks.mjs'
import { GATES, ORDER, QUICK, checksFor, kindOf } from './release/gates.mjs'
import { makeWorld } from './release/world.mjs'

const argv = process.argv.slice(2)
const flag = (f) => argv.includes(f)
const opt = (f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null }
const JSON_OUT = flag('--json'), QUICK_TIER = flag('--quick'), KEEP = flag('--keep')
const OUT = P('tools/.release'), KNOWN_FILE = P('tools/release/known.json')
const say = (...a) => { if (!JSON_OUT) console.log(...a) }
const secs = (ms) => `${(ms / 1000).toFixed(ms < 10000 ? 1 : 0)}s`

// ---- which files changed, and so which gates
function changedFiles(staged) {
  try {
    if (staged) return execFileSync('git', ['diff', '--cached', '--name-only', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean)
    // -z: "XY path", and a rename or copy is followed by its old path, which has no status in front
    const parts = execFileSync('git', ['status', '--porcelain=v1', '-z', '--untracked-files=all'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64e6 }).split('\0').filter(Boolean)
    const out = []
    for (let i = 0; i < parts.length; i++) { out.push(parts[i].slice(3)); if (/^[RC]/.test(parts[i])) out.push(parts[++i]) }
    return out.filter((f) => f && !/^tools\/\.(release|logs|journeys|design-sync)\//.test(f))
  } catch { return [] }
}
const named = argv.filter((a) => !a.startsWith('--') && !['--only', '--skip', '--save-known-from'].includes(argv[argv.indexOf(a) - 1]))
let kinds, files = []
if (named.includes('all')) kinds = Object.keys(GATES)
else if (named.length) {
  const bad = named.filter((n) => !GATES[n])
  if (bad.length) { console.error(`No gate ${bad.join(', ')}. Gates: ${Object.keys(GATES).join(' ')}`); process.exit(2) }
  kinds = named
} else {
  files = changedFiles(flag('--staged'))
  kinds = [...new Set(files.map(kindOf))]
  if (!kinds.length) kinds = ['docs']
}

if (flag('--list')) {
  console.log(bold('Gates') + dim('  (npm run release -- <gate>)'))
  for (const [k, g] of Object.entries(GATES)) console.log(`  ${bold(pad(k, 11))} ${g.what}\n  ${pad('', 11)} ${dim('reaches: ' + g.reaches)}\n  ${pad('', 11)} ${dim('checks: ' + g.checks.join(', '))}`)
  console.log(bold('\nChecks') + dim(`  (quick tier: ${QUICK.join(', ')})`))
  for (const c of ORDER) console.log(`  ${bold(pad(c, 14))} ${CHECKS[c].name}\n  ${pad('', 14)} ${dim(CHECKS[c].seam)}`)
  process.exit(0)
}

let list = checksFor(kinds, { quick: QUICK_TIER })
const only = opt('--only'), skip = opt('--skip')
if (only) list = ORDER.filter((c) => only.split(',').includes(c))
if (skip) list = list.filter((c) => !skip.split(',').includes(c))
const candidate = flag('--candidate') && (kinds.includes('catalogue') || (only || '').includes('candidate'))
if (candidate && !list.includes('candidate')) list = ['candidate', ...list]
// the pages are built fresh before a throwaway sandbox serves them to the browser
if (list.includes('browser') && !list.includes('pages')) list = ORDER.filter((c) => c === 'pages' || list.includes(c))

const head = `Protos release gate · ${kinds.join(' + ')}${files.length ? ` (${files.length} changed file${files.length > 1 ? 's' : ''})` : ''}${QUICK_TIER ? ' · quick tier' : ''}${candidate ? ' · candidate catalogue' : ''} · ${list.length} check${list.length === 1 ? "" : "s"}`
if (flag('--plan')) {
  console.log(bold(head))
  for (const k of kinds) console.log(`  ${bold(k)}: ${GATES[k].what}\n    ${dim('reaches: ' + GATES[k].reaches)}`)
  for (const c of list) console.log(`  ${dim('·')} ${pad(c, 14)} ${CHECKS[c].name}\n    ${pad('', 14)} ${dim(CHECKS[c].seam)}`)
  process.exit(0)
}

// ---- known problems: recorded as found, each a bug to fix; listed every run, not failing it
const known = existsSync(KNOWN_FILE) ? JSON.parse(readFileSync(KNOWN_FILE, 'utf8')) : { problems: {} }
/** The known list from a run: what it no longer saw dropped (gone), its failures added. */
function saveKnown(report, gone) {
  const problems = Object.fromEntries(Object.entries(known.problems).filter(([k]) => !gone.includes(k)))
  const items = report.results.flatMap((r) => r.items)
  for (const x of items.filter((y) => y.level === 'fail' || y.level === 'known')) problems[x.key] = problems[x.key] || { text: x.text, since: report.at.slice(0, 10) }
  writeFileSync(KNOWN_FILE, `${JSON.stringify({ note: 'Problems the release gate found and listed, recorded as found: each is a bug to fix, not an acceptance. A run lists them as known and fails only on new ones. npm run release -- --save-known rewrites this from a run (it drops what is fixed); --save-known-from <report> does it from a run already reviewed.', saved_at: report.at, problems }, null, 1)}\n`)
  say(dim(`  known.json: ${Object.keys(problems).length} problem(s) recorded, ${items.filter((y) => y.level === 'fail').length} added, ${gone.length} dropped`))
}
// --save-known-from <report>: record from a run already made and reviewed (tools/.release/last.json, or one in runs/),
// without running it again. What it dropped is what a full run of those checks no longer saw
if (opt('--save-known-from')) {
  const report = JSON.parse(readFileSync(path.resolve(opt('--save-known-from')), 'utf8'))
  const items = report.results.flatMap((r) => r.items), ran = new Set(report.results.filter((r) => !r.skipped).map((r) => r.key))
  const gone = report.quick ? [] : Object.keys(known.problems).filter((k) => ran.has(k.split('|')[0]) && !items.some((x) => x.key === k))
  say(bold(`Known list from the run of ${report.at} (${report.gates.join(' + ')}, ${report.results.length} checks${report.quick ? ', quick tier' : ''})`))
  saveKnown(report, gone)
  process.exit(0)
}

// ---- run
mkdirSync(path.join(OUT, 'logs'), { recursive: true })
const tmp = mkdtempSync(path.join(tmpdir(), 'protos-gate-'))
const ctx = { tmp, quick: QUICK_TIER, scripts: null, homebookCatalogue: null, pagesDir: null, world: null, logs: {} }
let world = null
// one state of SpaceCraft for the whole run: other sessions edit prototype-3 all day, and a design check that ran while a
// file was half saved once tested a tree that never existed. Every engine, worker, send and browser here uses this copy
// (its scripts and data; the 3D models, pictures and test plans are linked, as only a catalogue release changes them)
const READS_SC = ['engine', 'designs', 'reference', 'ahead', 'coverage', 'handoff', 'design-sync', 'aicore-ingest', 'browser']
if (!candidate && !list.includes('live') && list.some((c) => READS_SC.includes(c))) {
  const snap = path.join(tmp, 'prototype-3'), p3 = P('SpaceCraft Alterego/prototype-3'), linked = ['data/models', 'data/thumbs', 'data/finishes', 'test-plans']
  execFileSync('rsync', ['-aL', ...linked.flatMap((d) => ['--exclude', d]), '--exclude', 'docs', `${p3}/`, `${snap}/`])
  for (const d of linked) if (existsSync(path.join(p3, d))) symlinkSync(path.join(p3, d), path.join(snap, d))
  ctx.scripts = ctx.snapshot = snap
}
const results = []
const t0 = Date.now()
let ending = false
async function finish(code) {
  if (world && !KEEP) await world.stop()
  if (!KEEP) rmSync(tmp, { recursive: true, force: true })
  process.exit(code)
}
process.on('SIGINT', async () => { if (ending) return; ending = true; say(dim('\nStopping the throwaway apps…')); await finish(130) })

say(bold(head))
if (ctx.snapshot) say(dim(`  SpaceCraft as it stood at ${new Date().toLocaleTimeString('en-IN', { hour12: false })}, copied for this run`))
// one check: run, log, sort its problems into new, known and warnings, print its line
async function runCheck(key, { progress }) {
  const c = CHECKS[key]
  // a check that needs what an earlier check made (the candidate copy) stops when that failed
  const needs = key !== 'candidate' && candidate && results.find((r) => r.key === 'candidate' && !r.ok)
  if (needs) { results.push({ key, name: c.name, seam: c.seam, ok: false, skipped: true, detail: 'not run: the candidate catalogue was not made', items: [], ms: 0 }); say(`  ${mark.skip} ${dim(pad(c.name, 70))} not run (no candidate catalogue)`); return }
  if (c.world && !world) world = ctx.world = await makeWorld({ pagesDir: ctx.pagesDir, log: (m) => say(dim(`      ${m}`)) })
  if (progress) process.stdout.write(`  ${dim('…')} ${c.name}`)
  const s = Date.now(), lines = []
  const cx = Object.assign(Object.create(ctx), { log: (out) => lines.push(String(out)) })
  let r
  try { r = await c.run(cx) } catch (e) { r = { ok: false, detail: String(e.message || e).split('\n')[0], tail: String(e.stack || e).split('\n').slice(0, 8).join('\n'), items: [] } }
  // what a check makes for the ones after it (the candidate copy, the pages, the build, what was handed off)
  for (const k of ['scripts', 'homebookCatalogue', 'pagesDir', 'deployDist', 'handedOff']) if (Object.prototype.hasOwnProperty.call(cx, k)) ctx[k] = cx[k]
  writeFileSync(path.join(OUT, 'logs', `${key}.log`), lines.join('\n'))
  // each problem: new (fails the run), known (listed), or a warning
  const items = (r.items || []).map((x) => ({ ...x, level: x.level === 'fail' && known.problems[x.key] ? 'known' : x.level }))
  const fresh = items.filter((x) => x.level === 'fail')
  const ok = r.ok && !fresh.length
  results.push({ key, name: c.name, seam: c.seam, ok, detail: r.detail, tail: r.tail || '', items, ms: Date.now() - s })
  if (progress) process.stdout.write('\r\x1b[2K')
  const kn = items.filter((x) => x.level === 'known').length, wn = items.filter((x) => x.level === 'warn').length
  say(`  ${ok ? mark.pass : mark.fail} ${pad(c.name, 70)} ${dim(pad(secs(Date.now() - s), 6))} ${r.detail || ''}${fresh.length ? red(` · ${fresh.length} new problem${fresh.length > 1 ? 's' : ''}`) : ''}${kn ? yellow(` · ${kn} known`) : ''}${wn ? dim(` · ${wn} warning${wn > 1 ? 's' : ''}`) : ''}`)
  for (const x of fresh.slice(0, 25)) say(`      ${red('✗')} ${x.text}`)
  if (fresh.length > 25) say(`      ${red('✗')} … ${fresh.length - 25} more (tools/.release/last.json)`)
  if (!ok && r.tail) say(dim(r.tail.split('\n').map((l) => '      ' + l).join('\n')))
}
// what makes the copy to test runs first; then two lanes side by side: the heavy checks that need nothing from the
// throwaway apps (engine tests, reference designs, the deployed build), and everything else in order
const SETUP = ['doctor', 'candidate', 'live', 'pages'], LANE = ['engine', 'reference', 'ahead', 'deploy-build', 'browser-deploy']   // the deployed build's browser run after its build
const tty = !JSON_OUT && process.stdout.isTTY
for (const key of list.filter((k) => SETUP.includes(k))) await runCheck(key, { progress: tty })
const side = list.filter((k) => LANE.includes(k)), main = list.filter((k) => !SETUP.includes(k) && !LANE.includes(k))
const lane = async (keys, progress) => { for (const key of keys) await runCheck(key, { progress }) }
await Promise.all([lane(main, tty && !side.length), lane(side, tty && !main.length)])

// ---- report
const failed = results.filter((r) => !r.ok)
const allItems = results.flatMap((r) => r.items.map((x) => ({ ...x, check: r.key })))
const knownNow = allItems.filter((x) => x.level === 'known'), warns = allItems.filter((x) => x.level === 'warn')
// known problems no longer seen, in the checks that ran fully
const ran = new Set(results.filter((r) => !r.skipped).map((r) => r.key))
const gone = QUICK_TIER || only || skip ? [] : Object.keys(known.problems).filter((k) => ran.has(k.split('|')[0]) && !allItems.some((x) => x.key === k))
if (knownNow.length) {
  say(`\n  ${yellow('Known, still to fix')} ${dim(`(${knownNow.length}; tools/release/known.json)`)}`)
  const byRule = {}
  // grouped by rule (a design's), or by step (the hand-off's, the browser's)
  const label = (x) => { const k = x.key.split('|'); return `${x.check}: ${x.check === 'designs' ? k[2] : k[1] === 'design' ? `design ${k[2]}` : k[1]}` }
  for (const x of knownNow) (byRule[label(x)] = byRule[label(x)] || []).push(x)
  for (const [k, xs] of Object.entries(byRule)) say(`    ${yellow('·')} ${pad(k, 44)} ${xs.length > 1 ? `${xs.length}×, e.g. ` : ''}${dim(xs[0].text.slice(0, 150))}`)
}
if (warns.length) {
  const byRule = {}
  for (const x of warns) { const k = `${x.check}: ${(x.text.match(/: ([a-z][a-z:.-]*): /) || [])[1] || x.key.split('|')[1]}`; (byRule[k] = byRule[k] || []).push(x) }
  say(`\n  ${dim('Warnings')}`)
  for (const [k, xs] of Object.entries(byRule)) say(`    ${dim('·')} ${pad(k, 44)} ${dim(`${xs.length}×, e.g. ${xs[0].text.slice(0, 140)}`)}`)
}
if (gone.length) say(`\n  ${green(`${gone.length} known problem(s) no longer seen`)} ${dim('(fixed: npm run release -- --save-known drops them)')}`)
say(`\n  ${bold('This change reaches:')} ${kinds.map((k) => GATES[k].reaches).join('; ')}`)
const verdict = failed.length ? red(`RED: ${failed.length} of ${results.length} checks failed (${failed.map((f) => f.key).join(', ')})`) : green(`GREEN: ${results.length} check${results.length === 1 ? '' : 's'} passed`)
say(`  ${bold(verdict)} ${dim(`· ${secs(Date.now() - t0)} · tools/.release/last.json`)}`)

const report = { at: new Date().toISOString(), gates: kinds, files, quick: QUICK_TIER, candidate, ok: !failed.length, secs: Math.round((Date.now() - t0) / 1000), results, gone }
writeFileSync(path.join(OUT, 'last.json'), JSON.stringify(report, null, 1))
mkdirSync(path.join(OUT, 'runs'), { recursive: true })
writeFileSync(path.join(OUT, 'runs', `${report.at.replace(/[:.]/g, '-')}-${kinds.join('+')}.json`), JSON.stringify(report))
if (JSON_OUT) console.log(JSON.stringify(report))

if (flag('--save-known')) saveKnown(report, gone)
if (KEEP && world) {
  say(`\n  The throwaway apps are still running: ${[world.sandbox && `sandbox ${world.sandbox}/`, world.timeline && `Timeline ${world.timeline}`, world.spacecraft && `SpaceCraft ${world.spacecraft}/editor.html`].filter(Boolean).join(' · ')}`)
  say(dim('  Ctrl-C stops them and removes their data.'))
  await new Promise(() => {})
}
await finish(failed.length ? 1 : 0)
