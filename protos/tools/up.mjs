// npm run up: start the apps in one terminal, with each app's log lines labelled.
//   npm run up                  the sandbox, website, SpaceCraft, Timeline and SKU Creator
//   npm run up -- timeline      only the apps named (keys: sandbox website spacecraft timeline sku roster-dev, or all)
// An app that is already running is left alone. Ctrl-C stops only what this command started.
import { existsSync } from 'node:fs'
import { APPS, P, blue, bold, cyan, dim, green, hasModules, magenta, mark, portBusy, probe, red, run, start, stop, waitFor, yellow } from './lib.mjs'
import { status } from './status.mjs'

const names = process.argv.slice(2)
const unknown = names.filter((n) => n !== 'all' && !APPS.some((a) => a.key === n))
if (unknown.length) {
  console.log(`${red('Unknown app')}: ${unknown.join(', ')}. Use: ${APPS.map((a) => a.key).join(' ')} or all`)
  process.exit(1)
}
const picked = names.includes('all') ? APPS : names.length ? APPS.filter((a) => names.includes(a.key)) : APPS.filter((a) => a.core)
const colours = [cyan, magenta, blue, green, yellow, cyan, magenta]

console.log(bold(`Protos up: ${picked.map((a) => a.key).join(', ')}`))
const started = []
for (const [i, a] of picked.entries()) {
  if ((await probe(a.health, 1500))?.ok) { console.log(`  ${mark.pass} ${a.name} is already running ${dim('(left alone)')}`); continue }
  const held = []
  for (const p of a.ports) if (await portBusy(p)) held.push(p)
  if (held.length) { console.log(`  ${mark.fail} ${a.name}: something else holds port ${held.join(', ')} ${dim('(npm run status shows what)')}`); continue }
  const missing = a.needs.filter((d) => !hasModules(d))
  if (missing.length) { console.log(`  ${mark.fail} ${a.name}: run npm install in ${missing.join(' and ')} first`); continue }
  if (a.key === 'sandbox' && !existsSync(P('OMS Alterego/oms-console/preview/sandbox-roster.html'))) {
    console.log(`  ${dim('…')} building the sandbox's Roster, InsitePro and customer pages (npm run bundles)`)
    const b = await run('npm run bundles', { cwd: P('OMS Alterego/oms-console') })
    if (b.code) { console.log(`  ${mark.fail} npm run bundles failed:\n${b.out.split('\n').slice(-15).join('\n')}`); continue }
  }
  console.log(`  ${dim('…')} starting ${a.name}: ${dim(`${a.cmd} in ${a.dir}`)}`)
  const child = start(a.key, a.cmd, { cwd: P(a.dir), colour: colours[i % colours.length] })
  child.app = a
  started.push(child)
}

const ready = await Promise.all(started.map(async (child) => {
  const a = child.app
  const exited = new Promise((res) => child.once('exit', () => res('exited')))
  const r = await Promise.race([waitFor(a.health, { ms: 120000 }), exited])
  if (r && r !== 'exited') return { a, ok: true }
  return { a, ok: false, why: r === 'exited' ? `stopped on its own:\n${child.tail()}` : 'did not answer within 2 minutes' }
}))
for (const r of ready.filter((x) => !x.ok)) console.log(`\n${mark.fail} ${bold(r.a.name)} ${r.why}`)

// a fresh sandbox store: seed journeys 2–4, adopt context v1, save "baseline"
if (ready.some((r) => r.ok && r.a.key === 'sandbox')) {
  const h = await probe('http://127.0.0.1:5280/api/health')
  if (h && h.json && h.json.live.n === 0) {
    console.log(`  ${dim('…')} the sandbox is empty: seeding the baseline (npm run sandbox:baseline)`)
    const b = await run('npm run sandbox:baseline', { cwd: P('OMS Alterego/oms-console/server') })
    console.log(b.code ? `  ${mark.fail} baseline failed:\n${b.out.split('\n').slice(-15).join('\n')}` : `  ${mark.pass} baseline seeded and saved`)
  }
}

console.log('')
await status()
const live = started.filter((c) => c.exitCode === null && c.signalCode === null)
if (!live.length) {
  console.log(dim('\nNothing left running from this command. Open the launcher at http://127.0.0.1:5280/'))
  process.exit(ready.every((r) => r.ok) ? 0 : 1)
}
console.log(dim(`\nLauncher: http://127.0.0.1:5280/ · Ctrl-C stops ${live.map((c) => c.app.key).join(', ')} (anything that was already running stays up)`))
let stopping = false
for (const c of live) c.once('exit', (code) => { if (!stopping) console.log(`${mark.warn} ${c.app.name} stopped (exit ${code})`) })

const shutdown = async () => {
  if (stopping) return
  stopping = true
  console.log(dim('\nStopping what this command started…'))
  await Promise.all(live.map((c) => stop(c)))
  console.log(dim('Stopped.'))
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
