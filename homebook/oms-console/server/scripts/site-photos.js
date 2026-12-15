// Work-in-progress photos on a test home, filed as the app that takes them would file them: the project manager's
// site visit from InsitePro, a vendor's finished job from the vendor app. Until those apps upload a home's own
// photos, these are real photos from HomeLane homes (fixtures/site-photos: re-encoded without metadata, no people,
// names or addresses), each filed beside the visit or job it belongs to, at its time, with the room and a caption.
// The customer app shows them on the journey under the step they belong to. Running it twice changes nothing: the
// ledger keeps the bytes by their SHA-256 and each file by its id.
//   node scripts/site-photos.js                   every home the manifest names
//   node scripts/site-photos.js Ben-T-3020000004
// ROSTER_LEDGER picks the ledger (default: the sandbox, http://127.0.0.1:5280). Take a journey save point first
// (npm run journey -- save <name> in Protos); a reset of the home takes them back.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(here, 'fixtures', 'site-photos')
const URL = process.env.ROSTER_LEDGER || 'http://127.0.0.1:5280'
const only = process.argv.slice(2).map((x) => x.toLowerCase())
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'))
const get = (p) => fetch(`${URL}${p}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${p}: ${r.status}`))))
const post = (body) =>
  fetch(`${URL}/api/files`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then((x) => x.json())
    .catch((e) => ({ ok: false, reason: e.message }))
const slug = (s) =>
  String(s)
    .toLowerCase()
    .replace(/\.[a-z]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

for (const [id, sets] of Object.entries(manifest.homes)) {
  if (only.length && !only.includes(id.toLowerCase())) continue
  let events
  try {
    events = (await get(`/api/orders/${encodeURIComponent(id)}/events`)).events
  } catch (e) {
    console.log(`${id}: not on the ledger at ${URL} (${e.message})`)
    continue
  }
  // the vendor on a site-service job, for the photos it files
  const vendors = Object.fromEntries(events.filter((e) => e.type === 'service.assigned').map((e) => [e.data.id, e.data.vendor]))
  let filed = 0,
    already = 0
  for (const set of sets) {
    const on = events.filter(
      (e) => e.type === set.on.type && (!set.on.purpose || e.data.purpose === set.on.purpose) && (!set.on.id || e.data.id === set.on.id)
    )
    const target = on[on.length - 1]
    if (!target) {
      console.log(`${id}: no ${set.on.type} ${set.on.purpose || set.on.id || ''} to file "${set.album}" beside; skipped`)
      continue
    }
    const by = set.by.vendorFor ? { vendor: vendors[set.by.vendorFor] || 'the vendor' } : set.by
    const n = set.photos.length
    for (const [i, p] of set.photos.entries()) {
      const file = path.join(ROOT, p.file)
      if (!fs.existsSync(file)) {
        console.log(`${id}: ${p.file} is not here (git keeps only the manifest); skipped`)
        continue
      }
      const r = await post({
        id: `${id}-photo-${slug(set.album)}-${slug(p.file)}`,
        orderId: id,
        name: `${id} · ${set.album} photo ${i + 1} of ${n}.jpg`,
        kind: 'photo',
        mime: 'image/jpeg',
        data: fs.readFileSync(file).toString('base64'),
        source: set.app,
        at: new Date(new Date(target.at).getTime() + (i + 1) * 60000).toISOString(),
        about: { type: 'event', eid: target.id, eventType: target.type, room: p.room, caption: p.caption, by },
        note: 'Sample: a real HomeLane site photo, until the app uploads this home’s own',
      })
      if (!r.ok) console.log(`${id}: ${p.file} refused: ${r.reason}`)
      else if (r.duplicate) already++
      else filed++
    }
  }
  console.log(`${id}: ${filed} photos filed${already ? `, ${already} already there` : ''}`)
}
