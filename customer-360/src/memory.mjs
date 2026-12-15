// What a customer's episodes add up to: what they want and fear, what lasts about the household, what each person
// promised and whether it was kept, how they felt, and a few lines for whoever talks to them next. Ported from Homebook's
// memory model (OMS Alterego `src/model/memory.js`, 16 Oct 2026), so a customer here reads the way a home does there.
export const MOODS = { delighted: { label: 'Delighted', score: 5 }, engaged: { label: 'Engaged', score: 4 }, calm: { label: 'Calm', score: 3 }, anxious: { label: 'Anxious', score: 2 }, frustrated: { label: 'Frustrated', score: 1 } }
const ms = (d) => new Date(d).getTime()
const uniq = (xs) => {
  const seen = new Set()
  return xs.filter((x) => {
    const k = String(x).toLowerCase().replace(/\W+/g, ' ').trim()
    if (!k || seen.has(k)) return false
    seen.add(k)
    return true
  })
}
export const isOverdue = (p, asOf) => p.kept == null && p.by && ms(p.by) < ms(asOf)

export function memoryOf(episodes, asOf) {
  const eps = [...episodes].sort((a, b) => ms(a.when) - ms(b.when))
  const promises = eps.flatMap((ep) => (ep.promises || []).map((p) => ({ ...p, episode: ep.title, eid: ep.eid, when: ep.when })))
  const kept = promises.filter((p) => p.kept === true)
  const broken = promises.filter((p) => p.kept === false)
  const open = promises.filter((p) => p.kept == null)
  const overdue = open.filter((p) => isOverdue(p, asOf))
  const facts = uniq(eps.flatMap((ep) => ep.facts || []))
  const wants = uniq([...eps].reverse().flatMap((ep) => ep.wants || []))
  const worries = uniq([...eps].reverse().flatMap((ep) => ep.worries || []))
  const decided = eps.flatMap((ep) => (ep.decided || []).map((d) => ({ what: d, when: ep.when, episode: ep.title })))
  const moods = eps.filter((ep) => ep.mood).map((ep) => ({ when: ep.when, mood: ep.mood, score: (MOODS[ep.mood] || {}).score || null, title: ep.title }))
  const said = eps.flatMap((ep) => (ep.aboutPeople || []).map((a) => ({ ...a, when: ep.when })))
  return { episodes: eps, promises, kept, broken, open, overdue, facts, wants, worries, decided, moods, said, last: eps[eps.length - 1] || null }
}

/** A few lines for whoever talks to the customer next: what lasts, what is still owed, how they felt last time. */
export function beforeYouTalk(m, asOf) {
  const lines = []
  for (const f of m.facts.slice(0, 5)) lines.push(f)
  for (const p of m.overdue.slice(0, 3)) lines.push(`Overdue: ${p.name} promised "${p.what}" by ${String(p.by).slice(0, 10)}.`)
  for (const p of m.open.filter((x) => !isOverdue(x, asOf)).slice(0, 2)) lines.push(`Still open: ${p.name} promised "${p.what}"${p.by ? ` by ${String(p.by).slice(0, 10)}` : ''}.`)
  for (const p of m.broken.slice(0, 2)) lines.push(`Not kept: ${p.name}, "${p.what}"${p.keptNote ? ` (${p.keptNote})` : ''}.`)
  if (m.worries.length) lines.push(`What worries them: ${m.worries.slice(0, 3).join('; ')}.`)
  if (m.last && m.last.mood) lines.push(`Last time (${m.last.title}) they were ${(MOODS[m.last.mood] || { label: m.last.mood }).label.toLowerCase()}.`)
  return lines
}

/** Why a customer needs a look today: an overdue promise, a tense last conversation, or a quiet stretch in an active stage. */
export function attentionOf(m, c, asOf) {
  const out = []
  if (m.overdue.length) out.push({ kind: 'overdue', text: `${m.overdue.length} overdue ${m.overdue.length === 1 ? 'promise' : 'promises'}: ${m.overdue[0].what}` })
  const quiet = m.last ? Math.floor((ms(asOf) - ms(m.last.when)) / 864e5) : null
  if (m.last && (m.last.mood === 'frustrated' || (m.last.mood === 'anxious' && m.overdue.length)) && quiet <= 5) out.push({ kind: 'mood', text: `Last conversation left them ${m.last.mood}` })
  const recentBroken = m.broken.filter((p) => ms(asOf) - ms(p.by) <= 7 * 864e5)
  if (recentBroken.length) out.push({ kind: 'broken', text: `${recentBroken.length} promise${recentBroken.length === 1 ? '' : 's'} not kept this week` })
  if (quiet != null && quiet >= 14 && ['visited', 'designing', 'booked', 'production'].includes(c.stage)) out.push({ kind: 'quiet', text: `Quiet for ${quiet} days` })
  return out
}
