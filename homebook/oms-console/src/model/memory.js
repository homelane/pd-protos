// The customer's episodic memory (PD, 16 Oct 2026): every conversation remembered as an episode (memory.episode: when,
// with whom, what they said, wanted and feared, what was decided, what each person promised and whether it was kept,
// their mood, and what lasts), and what anyone should know before the next conversation, worked out from the episodes.
import { MOOD_BY_ID } from './vocab.js'

const memMs = (d) => (d instanceof Date ? d.getTime() : new Date(d).getTime())
const memUniq = (xs) => {
  const seen = new Set()
  return xs.filter((x) => {
    const k = String(x).toLowerCase().replace(/\W+/g, ' ').trim()
    if (!k || seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** Episodes oldest first, the promises across them, the lasting facts and the mood line. */
export function memoryOf(s) {
  const episodes = [...(s.episodes || [])].sort((a, b) => memMs(a.when || a.at) - memMs(b.when || b.at))
  const promises = episodes.flatMap((ep) => (ep.promises || []).map((p) => ({ ...p, episode: ep.title, when: ep.when || ep.at })))
  const kept = promises.filter((p) => p.kept === true).length
  const broken = promises.filter((p) => p.kept === false)
  const open = promises.filter((p) => p.kept == null)
  // what lasts about the household comes before what happened on a day (a fact that names a date is an event)
  const dated = (f) => /\b20\d\d\b|\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\w* \d{1,2}\b|\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/.test(String(f))
  const allFacts = memUniq(episodes.flatMap((ep) => ep.facts || []))
  const facts = [...allFacts.filter((f) => !dated(f)), ...allFacts.filter(dated)]
  // what they want and fear: the latest say wins, so the most recent come first
  const wants = memUniq([...episodes].reverse().flatMap((ep) => ep.wants || []))
  const worries = memUniq([...episodes].reverse().flatMap((ep) => ep.worries || []))
  const decided = episodes.flatMap((ep) => (ep.decided || []).map((d) => ({ what: d, when: ep.when || ep.at, episode: ep.title })))
  const people = {}
  for (const ep of episodes)
    for (const a of ep.aboutPeople || []) {
      const k = a.name || a.role
      ;(people[k] = people[k] || { name: a.name || null, role: a.role, said: [] }).said.push({ said: a.said, tone: a.tone || 'neutral', when: ep.when || ep.at, episode: ep.title })
    }
  const moods = episodes.filter((ep) => ep.mood).map((ep) => ({ when: ep.when || ep.at, mood: ep.mood, score: (MOOD_BY_ID[ep.mood] || {}).score || null, title: ep.title }))
  const last = episodes[episodes.length - 1] || null
  return { episodes, promises, kept, broken, open, facts, wants, worries, decided, people: Object.values(people), moods, last }
}

/** A few lines for whoever talks to the customer next: lasting facts, what is still owed, how they feel now. */
export function beforeYouTalk(m) {
  const lines = []
  if (m.facts.length) lines.push(...m.facts.slice(0, 6))
  for (const p of m.open.slice(0, 3)) lines.push(`Still open: ${p.name || p.byRole} promised "${p.what}"${p.by ? ` by ${p.by}` : ''}.`)
  for (const p of m.broken.slice(0, 2)) lines.push(`Not kept: ${p.name || p.byRole}, "${p.what}"${p.keptNote ? ` (${p.keptNote})` : ''}.`)
  if (m.worries.length) lines.push(`What worries them: ${m.worries.slice(0, 3).join('; ')}.`)
  if (m.last && m.last.mood) lines.push(`Last time (${m.last.title}) they were ${m.last.mood}.`)
  return lines
}
