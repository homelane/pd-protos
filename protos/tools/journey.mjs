// npm run journey: save the customer journeys as they stand, and put one journey (or all) back on demand.
//   npm run journey                                        the save points, and where each journey stands now
//   npm run journey -- save <name>                         save every journey now: Roster and the apps' files
//   npm run journey -- reset <01|Ben-T-…|all> [--to <name>] put it back (default: --to baseline); several journeys allowed
//   npm run journey -- undo                                put back what the last reset changed
// Add --yes to skip the question.
//
// A journey is one test home (Ben-T-30200000NN) across the apps: its events in Roster's sandbox, the homes SpaceCraft
// saved for it, what SpaceCraft's plans learned from those homes, and Timeline's saved plans for it. With "all", also
// the sandbox's clock and the website's test leads.
// What is being fixed is never reset: code, rules, docs, SKU Creator's catalogue, SpaceCraft's confirmed plans (their
// rooms and versions), Timeline's assumptions, Roster's adopted context (one journey) and every home that is not a
// test journey (sample, library and TMP homes). A home pinned to a journey in SpaceCraft's roster_ids.js (ROSTER_HOMES)
// belongs to that journey but is never removed, and what it taught plans is never forgotten; a save point that holds
// it still puts it back as saved.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import readline from 'node:readline/promises'
import vm from 'node:vm'
import { P, SHARED_LEDGER, bold, dim, green, mark, red, yellow } from './lib.mjs'

const LEDGER = process.env.JOURNEY_LEDGER || SHARED_LEDGER
const FILES = process.env.JOURNEY_FILES_ROOT || P() // where the apps' files live (the story test points it elsewhere)
const SNAPS = process.env.JOURNEY_SNAP_DIR || P('tools/.journeys')
const SAVEPOINTS = process.env.JOURNEY_SAVEPOINTS || P('OMS Alterego/oms-console/server/data/sandbox/savepoints')
const STORE = {
  homes: 'SpaceCraft Alterego/spacecraft-homes',
  plans: 'SpaceCraft Alterego/spacecraft-plans',
  drawings: 'SpaceCraft Alterego/spacecraft-drawings', // a home's 2D drawing set and what the PM measured, by home id
  site: 'AEO Web Alterego/web/.data',
  timeline: 'Timeline Alterego/server/data/plans.json',
}
const SITE_FILES = ['leads.json', 'events.jsonl']
const SERIES = /^Ben-T-30200000\d\d$/
const KEPT = "Kept as they are: code, rules, docs, SKU Creator's catalogue, SpaceCraft's confirmed plans (rooms and versions), Timeline's assumptions, homes that are not test journeys"

// ---- small helpers
const args = process.argv.slice(2)
const flag = (f) => args.includes(f)
const opt = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : null }
const words = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--to')
const cleanName = (s) => String(s || '').trim().replace(/[^\w\- ]+/g, '').slice(0, 60)
const idOf = (s) => (/^\d{1,2}$/.test(s) ? `Ben-T-30200000${String(s).padStart(2, '0')}` : SERIES.test(s) ? s : null)
const short = (id) => id.slice(-2)
const fail = (msg) => { console.log(`${mark.fail} ${msg}`); process.exit(1) }

async function api(method, p, body) {
  let r
  try {
    r = await fetch(`${LEDGER}${p}`, body === undefined ? { method } : { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  } catch {
    fail(`Roster's sandbox is not answering at ${LEDGER}. Start it: npm run up -- sandbox`)
  }
  const json = await r.json().catch(() => ({}))
  return { status: r.status, ok: r.ok, json }
}
const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return fallback } }
function writeJson(file, obj) {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(`${file}.tmp`, JSON.stringify(obj, null, 2) + '\n')
  renameSync(`${file}.tmp`, file)
}
/** id → record, for a folder of one-JSON-per-record (SpaceCraft's homes and plans). */
function records(dir) {
  if (!existsSync(dir)) return {}
  return Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), readJson(path.join(dir, f), null)]).filter(([, v]) => v))
}
/** Homes SpaceCraft pins to a journey (window.ROSTER_HOMES in data/roster_ids.js). A pin is PD's real design for that
    journey, and decides even when the record has lost its link, so a reset never removes a pinned home. */
function loadPins() {
  try {
    const w = {}
    vm.runInNewContext(readFileSync(P('SpaceCraft Alterego/prototype-3/data/roster_ids.js'), 'utf8'), { window: w })
    return w.ROSTER_HOMES || {}
  } catch {
    return {}
  }
}
const PINS = loadPins()
const PINNED = new Set(Object.values(PINS))
/** The SpaceCraft homes that belong to a journey: pinned to it, opened from its Roster ID, or saved under it. */
const homesOf = (homes, id) => Object.keys(homes).filter((k) => PINS[id] === k || k === `roster-${id.toLowerCase()}` || (homes[k].project && homes[k].project.rosterId === id))

// ---- what each save point holds
const snapDir = (name) => path.join(SNAPS, name)
const snapFiles = (name) => path.join(SNAPS, name, 'files')
const snapMeta = (name) => readJson(path.join(snapDir(name), 'meta.json'), null)
const savepointData = (name) => readJson(path.join(SAVEPOINTS, `${name}.json`), null)
async function savepointNames() {
  const r = await api('GET', '/api/savepoints')
  return (r.json.savepoints || []).map((s) => s.name)
}
async function sandboxHomes() {
  const r = await api('GET', '/api/orders?persona=order_desk&brand=homelane&status=all&sort=customer')
  return (r.json.rows || []).map((o) => ({ id: o.id, status: o.statusLabel || o.stage || o.status }))
}

async function save(name, extra = {}) {
  const h = (await api('GET', '/api/health')).json
  if (!h.sandbox) fail(`${LEDGER} is not Roster's sandbox; save points are a sandbox feature`)
  const r = await api('POST', '/api/savepoints', { name })
  if (!r.ok) fail(`Roster refused the save point: ${r.json.reason || r.status}`)
  const dir = snapDir(name)
  rmSync(dir, { recursive: true, force: true })
  for (const rel of Object.values(STORE)) {
    const from = path.join(FILES, rel)
    if (existsSync(from)) cpSync(from, path.join(snapFiles(name), rel), { recursive: true, filter: (f) => !f.endsWith('.tmp') })
  }
  const homes = await sandboxHomes()
  writeJson(path.join(dir, 'meta.json'), { name, savedAt: new Date().toISOString(), today: h.today, events: h.live.n, journeys: homes.map((x) => x.id), ...extra })
  return { today: h.today, events: h.live.n, journeys: homes.length }
}

// ---- the plan for a reset: what changes in each store, worked out before anything is touched
function planReset(targets, to, allMode) {
  const sp = savepointData(to)
  const meta = snapMeta(to)
  const hasFiles = Boolean(meta)
  const nowHomes = records(path.join(FILES, STORE.homes))
  const thenHomes = hasFiles ? records(path.join(snapFiles(to), STORE.homes)) : {}
  const nowPlans = records(path.join(FILES, STORE.plans))
  const thenPlans = hasFiles ? records(path.join(snapFiles(to), STORE.plans)) : {}
  const nowTl = readJson(path.join(FILES, STORE.timeline), [])
  const thenTl = hasFiles ? readJson(path.join(snapFiles(to), STORE.timeline), []) : []
  const ops = { homes: { remove: [], restore: [] }, plans: [], timeline: null, site: null, notes: [] }
  const touched = new Set()
  const fileTargets = []

  for (const id of targets) {
    const existedThen = sp ? sp.tables.events.some((e) => e.order_id === id) : true
    // a Roster-only save point: if the home came later, nothing of it existed then; otherwise its files are left alone
    const filesKnown = hasFiles || !existedThen
    if (!filesKnown) { ops.notes.push(`${id}: "${to}" holds Roster only, so its SpaceCraft and Timeline files stay as they are`); continue }
    fileTargets.push(id)
    const cur = homesOf(nowHomes, id)
    const then = hasFiles ? homesOf(thenHomes, id) : []
    for (const k of cur) {
      if (then.includes(k)) continue
      if (PINNED.has(k)) ops.notes.push(`${k} is pinned to ${id} in roster_ids.js (PD's design), so it stays; "${to}" does not hold it`)
      else ops.homes.remove.push(k)
    }
    for (const k of then) ops.homes.restore.push(k)
    // what a pinned home taught the plans is PD's own design signal: it is never forgotten
    for (const k of [...cur, ...then]) if (!PINNED.has(k)) touched.add(k)
  }

  // plans: forget what the journeys' homes taught since; put back what they had taught at the save point
  for (const [pid, p] of Object.entries(nowPlans)) {
    const before = thenPlans[pid] || { learned: {}, homes: [] }
    const learned = { ...(p.learned || {}) }
    const forgot = [], relearnt = []
    for (const [label, L] of Object.entries(learned)) if (L && touched.has(L.home)) { delete learned[label]; forgot.push(label) }
    for (const [label, L] of Object.entries(before.learned || {})) if (L && touched.has(L.home) && !learned[label]) { learned[label] = L; relearnt.push(label) }
    const homes = [...(p.homes || []).filter((h) => !touched.has(h)), ...(before.homes || []).filter((h) => touched.has(h))]
    const homesKey = (x) => JSON.stringify([...new Set(x)].sort())
    const lessons = (x) => JSON.stringify(Object.keys(x || {}).sort().map((k) => [k, x[k] && x[k].home, x[k] && x[k].at]))
    if (lessons(learned) !== lessons(p.learned) || homesKey(homes) !== homesKey(p.homes || [])) {
      const net = forgot.filter((l) => !relearnt.includes(l))
      ops.plans.push({ id: pid, learned, homes: [...new Set(homes)], forgot: net, relearnt })
    }
  }

  // Timeline's saved plans for these customers
  const ids = new Set(fileTargets)
  const keep = (Array.isArray(nowTl) ? nowTl : []).filter((x) => !ids.has(x.customerId))
  const back = (Array.isArray(thenTl) ? thenTl : []).filter((x) => ids.has(x.customerId))
  const tlNow = (Array.isArray(nowTl) ? nowTl : []).filter((x) => ids.has(x.customerId)).length
  if (tlNow || back.length) ops.timeline = { list: [...keep, ...back], removed: tlNow, restored: back.length }

  // the website's test leads are not kept per home: only "all" puts them back
  if (allMode && hasFiles) ops.site = true
  else if (allMode) ops.notes.push(`"${to}" holds Roster only, so the website's test leads stay as they are`)
  ops.homes.remove = [...new Set(ops.homes.remove)]
  ops.homes.restore = [...new Set(ops.homes.restore)]
  return { sp, hasFiles, ops }
}

async function describe(targets, to, allMode, sp) {
  const lines = []
  if (allMode) {
    const h = (await api('GET', '/api/health')).json
    lines.push(`Roster: the whole sandbox back to "${to}": day ${h.today} → ${sp ? sp.today : '?'}, ${h.live.n} events → ${sp ? sp.tables.events.length : '?'}`)
  } else {
    for (const id of targets) {
      const now = (await api('GET', `/api/orders/${id}/events`)).json.events || []
      const then = sp ? sp.tables.events.filter((e) => e.order_id === id).length : '?'
      lines.push(`Roster ${id}: ${now.length} events now → ${then}${then === 0 ? ' (the home did not exist then, so it goes)' : ''}; the clock and the other homes stay`)
    }
  }
  return lines
}

async function reset(targetsIn, to, { yes = false, backup = '_before-reset', label } = {}) {
  const names = await savepointNames()
  if (!names.includes(to)) fail(`No save point "${to}". Save points: ${names.join(', ') || 'none'}`)
  const allMode = targetsIn === 'all'
  // an older sandbox ignores { orderId } and would put every home back: refuse rather than guess
  if (!allMode && !(await api('GET', '/api/savepoints')).json.perHome)
    fail("This sandbox was started before one-journey resets existed, and would put every home back. Restart it (stop it, then npm run up -- sandbox), or reset all.")
  const sp = savepointData(to)
  let targets = allMode ? [...new Set([...(await sandboxHomes()).map((x) => x.id), ...(sp ? sp.tables.events.map((e) => e.order_id) : [])])].filter((x) => SERIES.test(x)) : targetsIn
  const { hasFiles, ops } = planReset(targets, to, allMode)

  console.log(bold(`Reset ${allMode ? 'every journey' : targets.join(', ')} to "${to}"`) + dim(hasFiles ? '  (Roster and the apps\' files)' : '  (a Roster-only save point)'))
  for (const l of await describe(targets, to, allMode, sp)) console.log(`  · ${l}`)
  if (ops.homes.remove.length) console.log(`  · SpaceCraft homes removed, with their 2D drawings: ${ops.homes.remove.join(', ')}`)
  if (ops.homes.restore.length) console.log(`  · SpaceCraft homes put back as saved, with their 2D drawings: ${ops.homes.restore.join(', ')}`)
  for (const p of ops.plans) console.log(`  · Plan ${p.id}: ${[p.forgot.length && `forgets ${p.forgot.join(', ')}`, p.relearnt.length && `relearns ${p.relearnt.join(', ')}`].filter(Boolean).join('; ') || 'homes list put back'}`)
  if (ops.timeline) console.log(`  · Timeline saved plans: ${ops.timeline.removed} removed, ${ops.timeline.restored} put back`)
  if (ops.site) console.log("  · Website test leads and events put back as saved")
  for (const n of ops.notes) console.log(`  ${dim('·')} ${dim(n)}`)
  console.log(`  ${dim(KEPT + '.')}`)
  if (ops.homes.remove.length || ops.homes.restore.length) console.log(`  ${yellow('!')} Close any SpaceCraft tab showing ${[...ops.homes.remove, ...ops.homes.restore].join(', ')} first: its autosave would write it back.`)

  if (!yes) {
    if (!process.stdin.isTTY) fail('Add --yes to go ahead (nothing was changed).')
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
    const a = (await rl.question('Go ahead? [y/N] ')).trim().toLowerCase()
    rl.close()
    if (a !== 'y' && a !== 'yes') { console.log(dim('Nothing changed.')); process.exit(0) }
  }

  // a save point of the moment before, so the reset itself can be undone
  await save(backup, { lastReset: { targets: allMode ? 'all' : targets, to, at: new Date().toISOString() } })

  // Roster
  if (allMode) {
    const r = await api('POST', `/api/savepoints/${encodeURIComponent(to)}/restore`, {})
    if (!r.ok) fail(`Roster: ${r.json.reason || r.status}`)
  } else {
    for (const id of targets) {
      const r = await api('POST', `/api/savepoints/${encodeURIComponent(to)}/restore`, { orderId: id })
      if (!r.ok) fail(`Roster ${id}: ${r.json.reason || r.status} (the save point "${backup}" holds the moment before)`)
    }
  }
  // the apps' files
  const homesDir = path.join(FILES, STORE.homes)
  for (const k of ops.homes.remove) rmSync(path.join(homesDir, `${k}.json`), { force: true })
  for (const k of ops.homes.restore) { mkdirSync(homesDir, { recursive: true }); cpSync(path.join(snapFiles(to), STORE.homes, `${k}.json`), path.join(homesDir, `${k}.json`)) }
  // a home's 2D drawings (same id) go and come back with it: as saved, or gone if it had none then
  const drawDir = path.join(FILES, STORE.drawings)
  for (const k of [...ops.homes.remove, ...ops.homes.restore]) {
    const from = path.join(snapFiles(to), STORE.drawings, `${k}.json`), into = path.join(drawDir, `${k}.json`)
    if (ops.homes.restore.includes(k) && existsSync(from)) { mkdirSync(drawDir, { recursive: true }); cpSync(from, into) } else rmSync(into, { force: true })
  }
  for (const p of ops.plans) {
    const file = path.join(FILES, STORE.plans, `${p.id}.json`)
    const rec = readJson(file, null)
    if (rec) writeJson(file, { ...rec, learned: p.learned, homes: p.homes })
  }
  if (ops.timeline) writeJson(path.join(FILES, STORE.timeline), ops.timeline.list)
  if (ops.site) {
    for (const f of SITE_FILES) {
      const from = path.join(snapFiles(to), STORE.site, f)
      const into = path.join(FILES, STORE.site, f)
      if (existsSync(from)) { mkdirSync(path.dirname(into), { recursive: true }); cpSync(from, into) } else rmSync(into, { force: true })
    }
  }
  const h = (await api('GET', '/api/health')).json
  console.log(`${mark.pass} ${label || 'Done'}: sandbox on ${h.today}, ${h.homes} homes, ${h.live.n} events.${backup === '_before-reset' ? ` Undo with: npm run journey -- undo` : ''}`)
}

async function list() {
  const names = await savepointNames()
  const h = (await api('GET', '/api/health')).json
  console.log(bold('Journey save points') + dim(`  (Roster sandbox ${LEDGER}, day ${h.today})`))
  for (const n of names) {
    const meta = snapMeta(n)
    const sp = savepointData(n)
    const when = meta ? meta.savedAt : sp ? sp.savedAt : ''
    const homes = sp ? [...new Set(sp.tables.events.map((e) => e.order_id))].map(short).join(' ') : ''
    console.log(`  ${n.startsWith('_') ? dim(n.padEnd(24)) : n.padEnd(24)} ${dim(when ? new Date(when).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '').padEnd(28)} day ${sp ? sp.today : '?'} · homes ${homes || 'none'} · ${meta ? green('Roster + app files') : yellow('Roster only')}`)
  }
  const homes = records(path.join(FILES, STORE.homes))
  const tl = readJson(path.join(FILES, STORE.timeline), [])
  console.log(bold('\nJourneys now'))
  const live = await sandboxHomes()
  for (const j of live) {
    const sc = homesOf(homes, j.id)
    const plans = (Array.isArray(tl) ? tl : []).filter((x) => x.customerId === j.id).length
    console.log(`  ${j.id}  ${String(j.status).padEnd(22)} SpaceCraft homes: ${sc.length ? sc.join(', ') : 'none'} · Timeline saved plans: ${plans}`)
  }
  // files left behind by a journey Roster no longer has: the next website lead takes that ID and would inherit them
  const ids = new Set(live.map((j) => j.id))
  const stray = [...new Set(Object.entries(homes).map(([k, v]) => (v.project && v.project.rosterId) || (k.match(/^roster-(ben-t-30200000\d\d)$/) || [])[1]).filter(Boolean).map((x) => x.replace(/^ben-t-/i, 'Ben-T-')))].filter((id) => SERIES.test(id) && !ids.has(id))
  for (const id of stray) console.log(`  ${yellow('!')} ${id} is not in Roster now, but SpaceCraft still holds ${homesOf(homes, id).join(', ')}. The next website lead would take that ID and open it. Clear it: npm run journey -- reset ${short(id)}`)
  console.log(dim(`\n  save:  npm run journey -- save <name>\n  reset: npm run journey -- reset 01 --to <name>   (or several IDs, or all; default --to baseline)\n  undo:  npm run journey -- undo`))
}

// ---- commands
const [cmd, ...rest] = words
if (!cmd || cmd === 'list') await list()
else if (cmd === 'save') {
  const name = cleanName(rest[0])
  if (!name || name.startsWith('_')) fail('Name the save point, e.g. npm run journey -- save before-demo')
  const r = await save(name)
  console.log(`${mark.pass} Saved "${name}": day ${r.today}, ${r.journeys} journeys, ${r.events} events, plus SpaceCraft's homes and plans, Timeline's saved plans and the website's test leads.`)
} else if (cmd === 'reset') {
  const to = cleanName(opt('--to') || 'baseline')
  const targets = rest.includes('all') ? 'all' : rest.map(idOf)
  if (targets !== 'all' && (!targets.length || targets.some((t) => !t))) fail('Say which journey: 01…99, a full Ben-T-30200000NN ID, or all')
  await reset(targets, to, { yes: flag('--yes') })
} else if (cmd === 'undo') {
  const meta = snapMeta('_before-reset')
  if (!meta || !meta.lastReset) fail('Nothing to undo: no reset has been made with this command.')
  await reset(meta.lastReset.targets, '_before-reset', { yes: flag('--yes'), backup: '_before-undo', label: `Undone (the reset of ${meta.lastReset.targets === 'all' ? 'every journey' : meta.lastReset.targets.join(', ')} to "${meta.lastReset.to}")` })
} else fail(`Unknown command "${cmd}". Use: list, save <name>, reset <journey|all> [--to <name>], undo`)
