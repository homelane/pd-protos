// The sandbox's baseline: journeys 2 to 4 written where their story stands on the sandbox's first day, with their files,
// context v1 learnt from them and adopted, and the whole store saved as the save point "baseline".
// Journey 1 is not written: it starts live on the website.
//   npm run sandbox            (in another terminal: the sandbox ledger on :5280)
//   npm run sandbox:baseline   on an empty sandbox; --reset first restores the save point "empty"
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const URL = process.env.ROSTER_SANDBOX_LEDGER || 'http://127.0.0.1:5280'
const RESET = process.argv.includes('--reset')
const get = (p) => fetch(`${URL}${p}`).then((r) => r.json())
const post = (p, b) =>
  fetch(`${URL}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) }).then((r) =>
    r.json()
  )

const h = await get('/api/health').catch(() => null)
if (!h) {
  console.log(`The sandbox ledger is not running at ${URL}. Start it: npm run sandbox`)
  process.exit(1)
}
if (!h.sandbox) {
  console.log(`${URL} is not in sandbox mode. Start it with: npm run sandbox`)
  process.exit(1)
}
const saves = (await get('/api/savepoints')).savepoints.map((s) => s.name)
if (h.live.n > 0) {
  if (!RESET || !saves.includes('empty')) {
    console.log(`The sandbox already holds ${h.live.n} events. Run with --reset to start again from the save point "empty".`)
    process.exit(1)
  }
  const r = await post('/api/savepoints/empty/restore')
  console.log(`restored "empty" · today ${r.today}`)
} else if (!saves.includes('empty')) {
  await post('/api/savepoints', { name: 'empty' })
  console.log('saved "empty"')
}

const run = spawnSync(process.execPath, [path.join(here, 'showcase.js'), '--no-lead'], {
  encoding: 'utf8',
  env: { ...process.env, ROSTER_LEDGER: URL },
})
process.stdout.write(run.stdout)
if (run.status) {
  process.stdout.write(run.stderr)
  process.exit(run.status)
}
// the files the apps made for the journeys (scripts/fixtures/files): recordings, presentations, quotes, cut lists
const files = spawnSync(process.execPath, [path.join(here, 'attach-files.js')], {
  encoding: 'utf8',
  env: { ...process.env, ROSTER_LEDGER: URL },
})
process.stdout.write(files.stdout)
if (files.status) {
  process.stdout.write(files.stderr)
  process.exit(files.status)
}
const l = await post('/api/context/learn', { by: 'Sandbox baseline' })
const a = await post('/api/context/adopt', {
  version: l.version,
  by: 'Leadership (sandbox baseline)',
  note: 'first context from the seeded journeys',
})
console.log(`context v${a.version} adopted · rule changes: ${(a.applied || []).join(', ') || 'none'}`)
const s = await post('/api/savepoints', { name: 'baseline' })
console.log(`saved "baseline" · ${s.events} events · today ${s.today}`)
console.log(`open the launcher: ${URL}/`)
