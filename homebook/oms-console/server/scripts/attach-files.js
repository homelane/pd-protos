// Put a test home's files on the ledger, through POST /api/files, as the app that made each one. The ledger keeps the
// bytes by their SHA-256 and writes a file.stored event, so running this twice changes nothing.
//   - the files its manifest lists (scripts/fixtures/files/<home>/manifest.json)
//   - its transcripts (scripts/fixtures/files/<home>/transcripts/<date>-<kind>.txt): the whole conversation, turn by
//     turn. Each is matched to its conversation on the ledger (the day and the kind), headed with what the ledger
//     says of it (when, where, how long, who) and timed through its length, then filed by the Recorder, or by
//     InsitePro when a project or installation manager took part.
//   node scripts/attach-files.js                 every home with a folder of files
//   node scripts/attach-files.js Ben-T-3020000002
// ROSTER_LEDGER picks the ledger (default: the sandbox, http://127.0.0.1:5280).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(here, 'fixtures', 'files')
const URL = process.env.ROSTER_LEDGER || 'http://127.0.0.1:5280'
const only = process.argv.slice(2).map((x) => x.toLowerCase())

const TITLE = {
  first_call: 'First call',
  design_session: 'Design session',
  alignment: 'Alignment session',
  measurement: 'Site measurement',
  masking: 'Masking',
  sign_off: 'Design sign-off',
  kom: 'Kick-off at site',
  check_in: 'Check-in',
  delivery_date_call: 'Delivery date call',
}
const ROLE = {
  customer: 'the customer',
  inside_sales: 'inside sales',
  designer_1: 'the designer',
  community_manager: 'the community manager',
  project_manager: 'the project manager',
  installation_manager: 'the installation manager',
}
const MODE = { call: 'phone call', in_person: 'in person', video: 'video call' }
const istDay = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const longDay = (d) =>
  new Date(d).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`

const post = (body) =>
  fetch(`${URL}/api/files`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then((x) => x.json())
    .catch((e) => ({ ok: false, reason: e.message }))

// a transcript, laid out: the ledger's header, then every turn with the time it starts, spread through the meeting
function layout(id, kind, e, text) {
  const turns = text
    .split(/\n\s*\n/)
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const words = turns.map((t) => t.split(' ').length)
  const total = words.reduce((a, b) => a + b, 0)
  const minutes = (e.data && e.data.durationMin) || Math.max(3, Math.round(total / 140))
  let at = 0
  const lines = turns.map((t, i) => {
    const line = t.startsWith('[') ? t : `[${mmss((at / total) * minutes * 60)}] ${t}`
    at += words[i]
    return line
  })
  const who = ((e.data && e.data.participants) || ['customer', e.actor && e.actor.ref])
    .filter(Boolean)
    .map((r) => ROLE[r] || r.replace(/_/g, ' '))
  const head = [
    `${TITLE[kind] || kind} · ${id}`,
    `${longDay(e.at)} · ${MODE[e.data && e.data.mode] || (e.data && e.data.channel) || 'conversation'} · ${minutes} minutes`,
    `Who: ${who.join(', ')}`,
    'The whole conversation, turn by turn. Synthetic: written for the test home; no real customer.',
  ]
  return { text: `${head.join('\n')}\n\n${lines.join('\n\n')}\n`, minutes, words: total, who: (e.data && e.data.participants) || [] }
}

// a home's folder: its manifest, its transcripts, or both (the folder is the customer ID in lower case)
const dirs = fs.existsSync(ROOT)
  ? fs
      .readdirSync(ROOT)
      .filter((d) => fs.existsSync(path.join(ROOT, d, 'manifest.json')) || fs.existsSync(path.join(ROOT, d, 'transcripts')))
  : []
const idOf = (d) => d.replace(/^ben-t-/i, 'Ben-T-')
let failed = 0
for (const d of dirs) {
  const mf = path.join(ROOT, d, 'manifest.json')
  const m = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : { orderId: idOf(d), files: [] }
  const id = m.orderId
  if (only.length && !only.includes(id.toLowerCase())) continue
  let stored = 0,
    already = 0
  const count = (r, name) => {
    if (!r.ok) {
      failed++
      console.log(`${id} · ${name}: refused (${r.reason})`)
    } else if (r.duplicate) already++
    else stored++
  }
  for (const f of m.files) {
    const data = fs.readFileSync(path.join(ROOT, d, f.file)).toString('base64')
    count(
      await post({ orderId: id, name: f.name, kind: f.kind, mime: f.mime, source: f.source, at: f.at, about: f.about, note: f.note, data }),
      f.name
    )
  }
  const tdir = path.join(ROOT, d, 'transcripts')
  if (fs.existsSync(tdir)) {
    const { events = [] } = await fetch(`${URL}/api/orders/${encodeURIComponent(id)}/events`)
      .then((r) => r.json())
      .catch(() => ({}))
    for (const file of fs
      .readdirSync(tdir)
      .filter((x) => x.endsWith('.txt'))
      .sort()) {
      const [, date, kind] = file.match(/^(\d{4}-\d{2}-\d{2})-(.+)\.txt$/) || []
      const e =
        events.find((x) => x.type === 'meeting.transcribed' && istDay(x.at) === date && x.data.kind === kind) ||
        (kind === 'delivery_date_call' &&
          events.find((x) => x.type === 'customer.notified' && istDay(x.at) === date && x.data.milestone === 'delivery_date'))
      if (!e) {
        console.log(`${id} · ${file}: no conversation on the ledger that day of that kind; not filed`)
        continue
      }
      const t = layout(id, kind, e, fs.readFileSync(path.join(tdir, file), 'utf8'))
      const site =
        t.who.some((r) => r === 'project_manager' || r === 'installation_manager') ||
        (e.actor && /project_manager|installation_manager/.test(e.actor.ref || ''))
      count(
        await post({
          orderId: id,
          name: `${TITLE[kind] || kind}, ${date} (transcript).txt`.replace(/^/, `${id} · `),
          kind: 'transcript',
          mime: 'text/plain',
          source: site ? 'insitepro' : 'recorder',
          at: new Date(new Date(e.at).getTime() + 60000).toISOString(),
          about: { type: 'meeting', eid: e.id },
          note: `${t.minutes} minutes, ${t.words.toLocaleString('en-IN')} words`,
          data: Buffer.from(t.text, 'utf8').toString('base64'),
        }),
        file
      )
    }
  }
  console.log(`${id} · files: ${stored} stored, ${already} already on the ledger`)
}
if (failed) process.exit(1)
