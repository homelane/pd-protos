// Bring a new home into the test set and watch the context file at work.
//   1. If no context is adopted yet, Roster learns one from the homes on the ledger and a person adopts it
//      (here, whoever runs the script, named with --by; the rule changes offered by default, or --all).
//   2. A new home comes in under the next Ben-T id: website estimate, Salesforce, the Recorder, two SpaceCraft
//      designs and quotes, booked yesterday, Timeline's plan.
//   3. On booking, the rules write the lessons that apply to it on its trail (context.applied).
//   4. Roster learns again with the new home in; the new version waits for a person to adopt it.
//   node scripts/new-home.js [--by "Your name"] [--all]
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const URL = process.env.ROSTER_LEDGER || 'http://127.0.0.1:5180'
const arg = (k) => {
  const i = process.argv.indexOf(k)
  return i > 0 ? process.argv[i + 1] : null
}
const BY = arg('--by') || 'Test run (leadership)'
const ALL = process.argv.includes('--all')
const get = (p) => fetch(`${URL}${p}`).then((r) => r.json())
const post = (p, b) =>
  fetch(`${URL}${p}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) }).then((r) =>
    r.json()
  )

const health = await get('/api/health').catch(() => null)
if (!health) {
  console.log(`Roster is not running at ${URL}. Start it: npm start (in oms-console/server).`)
  process.exit(1)
}
let ctx = await get('/api/context')
if (!ctx.adopted) {
  const l = await post('/api/context/learn', { by: BY })
  if (!l.ok) {
    console.log(l.reason)
    process.exit(1)
  }
  const full = await get('/api/context')
  const lessons = ALL ? full.latest.body.lessons.filter((x) => x.applies).map((x) => x.id) : l.offered
  const a = await post('/api/context/adopt', { version: l.version, lessons, by: BY, note: 'adopted to bring in a new home' })
  if (!a.ok) {
    console.log(a.reason)
    process.exit(1)
  }
  console.log(
    `context v${a.version} learnt from ${full.latest.basis.homes.length} homes and adopted by ${BY}; rule changes applied: ${a.applied.join(', ') || 'none'}`
  )
  ctx = await get('/api/context')
} else
  console.log(
    `context v${ctx.adopted.version} already adopted (by ${ctx.adopted.decidedBy}); applied: ${(ctx.adopted.applied || []).join(', ') || 'none'}`
  )

const before = new Set((await get('/api/events/live?since=0')).events.map((e) => e.order_id))
const r = spawnSync(process.execPath, [path.join(here, 'showcase.js'), '--new'], { encoding: 'utf8', env: process.env })
process.stdout.write(r.stdout)
if (r.status) {
  process.stdout.write(r.stderr)
  process.exit(r.status)
}
const after = [...new Set((await get('/api/events/live?since=0')).events.map((e) => e.order_id))]
const id = after.find((x) => !before.has(x))
if (!id) {
  console.log('No new home was written.')
  process.exit(1)
}
const ev = (await get(`/api/orders/${id}/events`)).events
const applied = ev.find((e) => e.type === 'context.applied')
console.log(
  applied
    ? `\n${id} booked; context v${applied.data.version} applied on its trail:`
    : `\n${id} booked; no context applied (nothing in the adopted file applies to it).`
)
if (applied) for (const x of applied.data.items) console.log(`   · ${x.text}`)

const l2 = await post('/api/context/learn', { by: BY })
const st = await get('/api/context')
const v = st.latest
const changes = v.body.lessons.filter((x) => x.change !== 'same')
console.log(`\ncontext v${v.version} learnt from ${v.basis.homes.length} homes, waiting for a person to adopt it (Roster → Learning):`)
for (const x of changes) console.log(`   ${x.change.padEnd(7)} ${x.id}: ${x.finding}`)
if (v.body.dropped.length) console.log(`   dropped ${v.body.dropped.join(', ')}`)
if (!changes.length && !v.body.dropped.length) console.log('   no lesson changed')
