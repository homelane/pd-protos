// npm run fixloop: the fix loop (PD, 6 Dec 2026: "list down all the issues and run loops to fix those. Once one issue is
// fixed, we also need to make sure that the regression testing happens so that it doesn't break anything else ... write
// the loop code and then a list of items, and go after them one after the other").
//
// One backlog, tools/release/backlog.json: every problem the release gate finds (known or new), grouped into issues by
// check and rule (all loft-joint problems in first designs are one issue), plus items added by hand (the kitchen kit).
// One issue at a time:
//   npm run fixloop                      the backlog: open issues, biggest first, and the one being fixed
//   npm run fixloop -- sync [run.json]   read a gate run (default tools/.release/last.json) into the backlog
//   npm run fixloop -- next              the next open issue: its problems and how to see them
//   npm run fixloop -- start <id>        work on it: the run it starts from is its regression baseline
//   npm run fixloop -- show <id>         an issue's problems as of the last run (--room Kitchen: in that room only)
//   npm run fixloop -- verify [id]       run the gate checks the issue lives in, then the whole release gate; the issue is
//                                        fixed when its problems are gone (or fewer, said), and it passes only when no
//                                        problem appears that its baseline did not have (a regression, listed)
//   npm run fixloop -- add "<title>"     an item by hand (a product change the gate does not find); --id <id>
//   npm run fixloop -- done <id> ["note"]   close a hand item (a gate issue closes itself on verify)
//   npm run fixloop -- park <id> "why"   set aside (a PD call, blocked); reopen with start
// It never edits known.json: --save-known stays a person's step after review (CLAUDE.md, the release gate).
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { P, bold, dim, green, red, yellow } from './lib.mjs'

const FILE = P('tools/release/backlog.json'), LAST = P('tools/.release/last.json'), RUNS = P('tools/.release/runs')
const argv0 = process.argv.slice(2), ri = argv0.indexOf('--room'), ROOM = ri >= 0 ? argv0.splice(ri, 2)[1] : null   // --room Kitchen: an issue's problems in that room only
const [cmd = 'list', ...rest] = argv0
const load = () => existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { note: 'The fix loop backlog (tools/fixloop.mjs). Gate issues come from release runs; hand items are added with add.', items: {} }
const save = (b) => { b.saved_at = new Date().toISOString(); writeFileSync(FILE, JSON.stringify(b, null, 1) + '\n') }
const today = () => new Date().toISOString().slice(0, 10)

// a problem's issue (a design case by its number): its check and rule ("designs|deepa on x|loft-joint|Kitchen, wall L|#1" is designs:loft-joint)
const issueOf = (key) => { const p = key.split('|'), cs = /^cases\|case (\d+) ([\w-]+)/.exec(key); if (cs) return `cases:${cs[1]}-${cs[2]}`; return p.length >= 3 && p[2] && !p[2].startsWith('#') ? `${p[0]}:${p[2]}` : `${p[0]}:${(p[3] || p[2] || 'other').replace(/^#\s*/, '').slice(0, 40)}` }
// a problem without its running number, so a renumbering is not a new problem
const bare = (key) => key.replace(/\|#\d+$/, '')
const problemsOf = (run) => (run.results || []).flatMap((r) => (r.items || []).filter((i) => i.level === 'known' || i.level === 'fail').map((i) => ({ check: r.key, key: i.key, text: i.text, level: i.level })))
const readRun = (f) => JSON.parse(readFileSync(f, 'utf8'))
const latestRunFile = () => { const fs = readdirSync(RUNS).filter((f) => f.endsWith('.json')).sort(); return fs.length ? `${RUNS}/${fs[fs.length - 1]}` : null }
// the runs that read every design (a check that did not run says nothing about its issues)
const checksIn = (run) => new Set((run.results || []).map((r) => r.key))

function sync(file = LAST, quiet = false) {
  const b = load(), run = readRun(file), probs = problemsOf(run), ran = checksIn(run), by = {}
  probs.forEach((p) => { (by[issueOf(p.key)] ||= []).push(p) })
  for (const [id, ps] of Object.entries(by)) {
    const it = (b.items[id] ||= { id, kind: 'gate', check: id.split(':')[0], rule: id.split(':').slice(1).join(':'), status: 'open', first_seen: run.at, history: [] })
    it.count = ps.length; it.new = ps.filter((p) => p.level === 'fail').length; it.seen = run.at; it.sample = ps.slice(0, 3).map((p) => p.text)
    if (it.status === 'fixed') { it.status = 'open'; it.history.push({ at: run.at, what: `back: ${ps.length} problems` }) }
  }
  // an issue whose check ran and found none of it is gone
  Object.values(b.items).filter((it) => it.kind === 'gate' && !by[it.id] && ran.has(it.check) && it.status !== 'fixed' && it.status !== 'parked').forEach((it) => {
    it.history.push({ at: run.at, what: `gone (was ${it.count})` }); it.count = 0; it.new = 0; it.status = it.status === 'doing' ? 'doing' : 'fixed' })
  b.last_run = { file, at: run.at, ok: run.ok, problems: probs.length }
  save(b); if (!quiet) list(b); return { b, run, probs }
}

const order = (b) => Object.values(b.items).filter((i) => i.status !== 'fixed').sort((x, y) => (y.status === 'doing') - (x.status === 'doing') || (x.status === 'parked') - (y.status === 'parked') || (x.priority ?? 50) - (y.priority ?? 50) || (y.count || 0) - (x.count || 0))
function list(b = load()) {
  const all = Object.values(b.items), open = order(b), fixed = all.filter((i) => i.status === 'fixed')
  console.log(bold(`Fix loop: ${open.filter((i) => i.status !== 'parked').length} open, ${open.filter((i) => i.status === 'parked').length} parked, ${fixed.length} fixed`) + dim(b.last_run ? `  (last run ${b.last_run.at}, ${b.last_run.problems} problems)` : '  (no run read yet: npm run fixloop -- sync)'))
  open.forEach((i) => console.log(`  ${i.status === 'doing' ? yellow('▶ doing ') : i.status === 'parked' ? dim('‖ parked') : '  open  '} ${i.id.padEnd(34)} ${i.kind === 'gate' ? String(i.count).padStart(4) + ' problems' + (i.new ? red(` (${i.new} new)`) : '') : dim('hand item')}  ${dim(i.title || '')}${i.parked ? dim('  ' + i.parked) : ''}`))
  if (fixed.length) console.log(dim(`  fixed: ${fixed.map((i) => i.id).join(', ')}`))
}
function show(id, b = load()) {
  const it = b.items[id]; if (!it) { console.error(`no issue ${id}`); process.exit(1) }
  console.log(bold(`${it.id}`) + `  ${it.status}` + (it.title ? `  ${it.title}` : '') + (it.count != null ? `  ${it.count} problems` : ''))
  if (it.kind === 'gate' && b.last_run) problemsOf(readRun(b.last_run.file)).filter((p) => issueOf(p.key) === id && (!ROOM || p.text.includes(ROOM))).forEach((p) => console.log(`  ${p.level === 'fail' ? red('new  ') : dim('known')} ${p.text}`))
  if (it.notes) console.log(dim(`  notes: ${it.notes}`))
  if (it.kind === 'gate') console.log(dim(`  see them: npm run release -- --only ${it.check}`))
  it.history.slice(-6).forEach((h) => console.log(dim(`  ${h.at.slice(0, 16)}  ${h.what}`)))
}

const release = (args) => { const r = spawnSync('node', [P('tools/release.mjs'), ...args], { stdio: 'inherit' }); return r.status === 0 }
function verify(id) {
  let b = load(); id ||= Object.values(b.items).find((i) => i.status === 'doing')?.id
  const it = b.items[id]; if (!it) { console.error('no issue being fixed: npm run fixloop -- start <id>'); process.exit(1) }
  const base = it.baseline && existsSync(it.baseline) ? readRun(it.baseline) : null
  // 1. the check it lives in, quick to see it gone; 2. the whole gate, for what else it reached
  if (it.kind === 'gate') { console.log(bold(`\n1. ${it.check}, where ${id} lives`)); release(['--only', it.check]) }
  console.log(bold('\n2. the whole release gate, for regressions')); release([])
  const runFile = latestRunFile(), run = readRun(runFile); ({ b } = sync(runFile, true))
  const now = problemsOf(run), mine = now.filter((p) => issueOf(p.key) === id)
  // a regression: a problem now, in a check both runs ran, that the baseline did not have (outside this issue)
  const ranBoth = base ? [...checksIn(run)].filter((c) => checksIn(base).has(c)) : []
  const had = new Set(base ? problemsOf(base).map((p) => bare(p.key)) : [])
  const regress = base ? now.filter((p) => ranBoth.includes(p.check) && !had.has(bare(p.key)) && issueOf(p.key) !== id) : now.filter((p) => p.level === 'fail' && issueOf(p.key) !== id)
  const before = it.start_count ?? it.count, after = mine.length, red_ = run.results.filter((r) => !r.ok && !(r.items || []).some((i) => i.level === 'fail' || i.level === 'known')).map((r) => r.key)
  it.history.push({ at: run.at, what: `verify: ${before} → ${after}, ${regress.length} regressions${red_.length ? `, red without a problem: ${red_.join(', ')}` : ''}` })
  console.log(bold(`\n${id}: ${before} → ${after} problems`))
  if (regress.length) { console.log(red(`${regress.length} regressions (not in the baseline ${it.baseline ? it.baseline.split('/').pop() : ''}):`)); regress.slice(0, 40).forEach((p) => console.log(`  ${p.text}`)) }
  if (red_.length) console.log(red(`checks red with no listed problem: ${red_.join(', ')} (see tools/.release/logs)`))
  if (!regress.length && !red_.length && it.kind === 'gate' && after === 0) { it.status = 'fixed'; it.fixed_at = run.at; console.log(green(`fixed, no regressions.`)) }
  else if (!regress.length && !red_.length && after < before) console.log(yellow(`better, not gone: ${after} left. Keep going, or park what is left with a reason.`))
  else if (!regress.length && !red_.length && it.kind !== 'gate') console.log(green('no regressions: close it with done when its own check says so.'))
  else console.log(red('not done: fix the regressions first (or show PD why they are right).'))
  save(b); process.exit(regress.length || red_.length ? 1 : 0)
}

const b0 = load(), arg = (f) => { const i = rest.indexOf(f); return i >= 0 ? rest.splice(i, 2)[1] : null }
switch (cmd) {
  case 'list': list(b0); break
  case 'sync': sync(rest[0] || LAST); break
  case 'show': show(rest[0]); break
  case 'next': { const n = order(b0).find((i) => i.status !== 'parked'); if (!n) { console.log(green('nothing open')); break } show(n.id); console.log(dim(`\nstart it: npm run fixloop -- start ${n.id}`)); break }
  case 'start': { const it = b0.items[rest[0]]; if (!it) { console.error(`no issue ${rest[0]}`); process.exit(1) }
    Object.values(b0.items).filter((i) => i.status === 'doing' && i !== it).forEach((i) => { i.status = 'open' })
    it.status = 'doing'; it.parked = null; it.baseline = latestRunFile(); it.start_count = it.count ?? null; it.history.push({ at: new Date().toISOString(), what: `started from ${it.baseline ? it.baseline.split('/').pop() : 'no run'}` }); save(b0); show(it.id, b0); break }
  case 'verify': verify(rest[0]); break
  case 'add': { const id = arg('--id') || rest[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40), pr = arg('--priority')
    b0.items[id] = Object.assign(b0.items[id] || { history: [] }, { id, kind: 'hand', title: rest[0], status: b0.items[id]?.status || 'open', priority: pr != null ? +pr : 50, added: today() }); save(b0); list(b0); break }
  case 'done': { const it = b0.items[rest[0]]; if (!it) process.exit(1); it.status = 'fixed'; it.fixed_at = new Date().toISOString(); it.history.push({ at: it.fixed_at, what: `done${rest[1] ? ': ' + rest[1] : ''}` }); save(b0); list(b0); break }
  case 'park': { const it = b0.items[rest[0]]; if (!it) process.exit(1); it.status = 'parked'; it.parked = rest[1] || ''; it.history.push({ at: new Date().toISOString(), what: `parked: ${it.parked}` }); save(b0); list(b0); break }
  case 'note': { const it = b0.items[rest[0]]; if (!it) process.exit(1); it.notes = rest.slice(1).join(' '); save(b0); break }
  default: console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).join('\n'))
}
