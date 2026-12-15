// Borrows Homebook's journey 10 once, as a read-only copy, so one customer here has the real shape and depth: 46 episodes,
// 24 recorded conversations, 179 chat messages and a persona. After this the app never talks to Homebook again.
//   node scripts/snapshot-homebook.mjs [http://127.0.0.1:5280]
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
const base = process.argv[2] || 'http://127.0.0.1:5280'
const id = 'Ben-T-3020000010'
const r = await fetch(`${base}/api/orders/${id}`)
if (!r.ok) throw new Error(`Homebook said ${r.status}: is the sandbox up on ${base}?`)
const d = await r.json()
const keep = {
  source: { from: 'Homebook sandbox ledger', id, copiedAt: new Date().toISOString() },
  site: d.site, lead: { source: d.lead.source, enquiryAt: d.lead.enquiryAt, signUpSource: d.lead.signUpSource },
  bookedAt: d.bookedAt, value: d.value, handoverAt: d.tasks && d.tasks.handover && d.tasks.handover.actual,
  persona: d.persona, episodes: d.episodes, transcripts: d.transcripts, messages: d.messages,
  contacts: (d.contacts || []).map((c) => ({ eid: c.eid, at: c.at, channel: c.channel, direction: c.direction, purpose: c.purpose, byRole: c.byRole, summary: c.summary, mood: c.mood || null })),
}
writeFileSync(path.join(here, '..', 'seed', 'homebook-j10.json'), JSON.stringify(keep))
console.log(`seed/homebook-j10.json: ${keep.episodes.length} episodes, ${keep.transcripts.length} recorded conversations, ${keep.messages.length} messages`)
