// Every conversation of one home, in the order it happened (PD, 16 Oct 2026): recorded calls and sessions with their
// whole transcripts, the app and WhatsApp threads (the customer, the HomeLane assistant and the team), what the team
// told the customer at a milestone, and the moments the record holds around them (payments, damaged or missing items,
// snags, the handover). Each item says whether the customer's memory holds an episode of it.
import { MEETING_LABELS, SESSION_MODES, ROLE_BY_ID, CONTACT_CHANNELS } from './vocab.js'

const CV_FAMILY = { customer: 'Customer' }
export const convWho = (role, name, speaker) =>
  speaker || (role === 'customer' ? CV_FAMILY.customer : role === 'assistant' ? 'HomeLane assistant' : `${name ? name + ', ' : ''}${((ROLE_BY_ID[role] || {}).label || role || '').toLowerCase()}`)
const CV_PARTY = {
  customer: 'the customer',
  customer_husband: 'her husband',
  customer_mother_in_law: 'his mother',
  customer_daughter: 'their daughter',
  installer: 'the carpenter',
  vendor: 'a vendor',
}
export const convParty = (p) => CV_PARTY[p] || ((ROLE_BY_ID[p] || {}).label || p.replace(/_/g, ' ')).toLowerCase()
const CV_CHANNEL = { whatsapp: 'WhatsApp', customer_page: 'HomeLane app', google_space: 'Google Space' }
const CV_MILESTONE = { delivery_date: 'Delivery date', install_start: 'Installation start', handover_date: 'Handover date' }
const cvMs = (d) => (d instanceof Date ? d.getTime() : new Date(d).getTime())
const convDayKey = (d) => new Date(cvMs(d) + 5.5 * 3600e3).toISOString().slice(0, 10)

/** The conversation log of a home, oldest first. Chat messages are grouped into threads: one per channel per day. */
export function conversationLog(s) {
  const files = (s.artefacts && s.artefacts.files) || []
  const remembered = new Map()
  for (const ep of s.episodes || []) if (ep.source && ep.source.eid) remembered.set(ep.source.eid, ep)
  const items = []
  // recorded conversations, with their transcript
  for (const t of s.transcripts || []) {
    const file = files.find((f) => f.kind === 'transcript' && f.about && f.about.eid === t.eid) || null
    items.push({
      kind: 'recorded',
      at: t.at,
      eid: t.eid,
      title: MEETING_LABELS[t.kind] || t.kind,
      channel: SESSION_MODES[t.mode] || t.mode,
      minutes: t.durationMin || null,
      with: (t.participants || []).map(convParty),
      text: t.excerpt,
      mood: t.mood || null,
      themes: t.themes || [],
      file,
      episode: remembered.get(t.eid) || null,
    })
  }
  // calls the record holds without a transcript of their own (a recorded call is its transcript above)
  for (const c of s.contacts || []) {
    const t = (s.transcripts || []).find((x) => Math.abs(cvMs(x.at) - cvMs(c.at)) < 3 * 3600e3)
    if (c.recorded && t) continue
    items.push({ kind: 'call', at: c.at, eid: c.eid, title: `${CONTACT_CHANNELS[c.channel] || c.channel}${c.purpose ? `, ${c.purpose.replace(/_/g, ' ')}` : ''}`, channel: c.direction === 'inbound' ? 'they called' : 'we called', text: c.summary, mood: c.mood || null })
  }
  // chat: one thread per channel per day
  const threads = new Map()
  for (const m of s.messages || []) {
    const key = `${convDayKey(m.at)}|${m.channel || 'google_space'}`
    if (!threads.has(key)) threads.set(key, { kind: 'thread', at: m.at, channel: CV_CHANNEL[m.channel] || m.channel, messages: [], episode: null })
    const th = threads.get(key)
    th.messages.push({
      at: m.at,
      eid: m.eid,
      from: m.speakerRole === 'customer' ? 'customer' : m.speakerRole === 'assistant' ? 'assistant' : 'team',
      who: convWho(m.speakerRole, m.name, m.speaker),
      text: m.text,
      attachments: m.attachments || null,
      cards: m.cards || null,
      handoff: m.handoff || null,
      about: m.about || null,
    })
    if (!th.episode && remembered.has(m.eid)) th.episode = remembered.get(m.eid)
  }
  for (const th of threads.values()) {
    const abouts = [...new Set(th.messages.map((m) => m.about).filter(Boolean))]
    th.title = abouts.length ? abouts.slice(0, 2).join('; ') : `${th.messages.length} message${th.messages.length === 1 ? '' : 's'}`
    items.push(th)
  }
  // what the team told the customer at a milestone
  for (const n of s.notifiedBy || [])
    items.push({ kind: 'told', at: n.at, eid: n.eid, title: CV_MILESTONE[n.milestone] || n.milestone, channel: n.channel === 'call' ? 'a call' : 'a message', text: n.note || null, by: (s.stakeholders[n.by] || {}).name || n.by })
  // the moments around them
  const MS_LABEL = Object.fromEntries((s.milestoneSchedule || []).map((m) => [m.id, m.label]))
  for (const p of s.payments || []) items.push({ kind: 'moment', at: p.at, eid: p.eid, title: `Payment received: ${MS_LABEL[p.milestoneId] || p.milestoneId}`, amount: p.amount, text: p.method ? `By ${p.method}` : null })
  for (const x of s.shortfalls || [])
    items.push({ kind: 'moment', at: x.at, eid: x.eid, title: x.kind === 'transit_damage' ? 'Damaged or missing items at delivery' : 'Short delivery', text: [x.items.join('; '), x.resolvedAt ? `Resolved ${convDayKey(x.resolvedAt)}${x.resolution ? `: ${x.resolution}` : ''}` : 'Open'].filter(Boolean).join('. ') })
  for (const sn of s.snags || []) items.push({ kind: 'moment', at: sn.raisedAt, eid: sn.eid, title: `Snag ${sn.id}: ${sn.product}, ${sn.room}`, text: [sn.note, sn.status === 'closed' && sn.updatedAt ? `Closed ${convDayKey(sn.updatedAt)}` : null].filter(Boolean).join('. ') })
  if (s.tasks && s.tasks.handover && s.tasks.handover.actual) items.push({ kind: 'moment', at: s.tasks.handover.actual, eid: null, title: 'Handed over', text: s.after && s.after.nps ? `NPS ${s.after.nps.score}${s.after.nps.comment ? `: "${s.after.nps.comment}"` : ''}` : null })
  return items.sort((a, b) => cvMs(a.at) - cvMs(b.at))
}

/** How much was said, by kind: for the tab's header. */
export function conversationCounts(items) {
  const rec = items.filter((i) => i.kind === 'recorded')
  return {
    recorded: rec.length,
    minutes: rec.reduce((a, i) => a + (i.minutes || 0), 0),
    threads: items.filter((i) => i.kind === 'thread').length,
    messages: items.filter((i) => i.kind === 'thread').reduce((a, i) => a + i.messages.length, 0),
    told: items.filter((i) => i.kind === 'told').length,
  }
}
