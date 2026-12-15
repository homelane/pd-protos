// The numbers on the first screen, for exactly the customers a person may see.
import { STAGE_ORDER } from './bank.mjs'
import { scopeOf } from './access.mjs'

const top = (map, n = 6) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([label, customers]) => ({ label, customers }))
const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1)

export function overview(user, book) {
  const sc = scopeOf(user, book)
  const cs = sc === null ? book.customers : book.customers.filter((c) => sc.has(c.id))
  const sIdx = (s) => STAGE_ORDER.indexOf(s)
  const concerns = new Map(), likes = new Map()
  let visited = 0, deep = 0, booked = 0, overdue = 0
  const att = []
  for (const c of cs) {
    const r = book.row(c)
    overdue += r.overdue
    if (sIdx(c.stage) >= sIdx('visited')) visited++
    if (sIdx(c.stage) >= sIdx('booked')) booked++
    if (c.level === 'deep') deep++
    if (c.persona) for (const t of c.persona.tags) {
      if (t.group === 'concern') bump(concerns, t.label)
      else if (t.group === 'lifestyle' || t.group === 'style') bump(likes, t.label)
    }
    if (r.attention.length) att.push(r)
  }
  att.sort((a, b) => b.attention.length - a.attention.length || Date.parse(b.lastAt) - Date.parse(a.lastAt))
  return {
    customers: cs.length, personas: deep, overdue, needLook: att.length,
    funnel: [{ label: 'Profiles', n: cs.length }, { label: 'Visited a studio', n: visited }, { label: 'Persona built', n: deep }, { label: 'Booked', n: booked }],
    concerns: top(concerns), likes: top(likes),
    attention: att.slice(0, 8).map((r) => ({ id: r.id, city: r.city, config: r.config, stageLabel: r.stageLabel, text: r.attention[0].text })),
  }
}
