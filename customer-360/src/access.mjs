// Who may see what. Two rules, in one place, so the screens, the lists and Ask all agree:
//
//   1. Which customers.  A sales champ, designer or project manager sees the customers assigned to them. A central
//      function (leader) and the admin see everyone.
//   2. How much.  Frontline and admin see everything about a customer. A central function sees insight only: the persona
//      and the episodes, not the raw conversations and not the contact details.
//
// The server applies both before anything is read or searched. A screen never hides what the server did not already hold back.
import { ROLES, PERSON } from './people.mjs'

export const levelOf = (user) => ROLES[user.role].level // 'working' | 'insight' | 'full'
export const isFrontline = (user) => ROLES[user.role].frontline

/** The ids a person may see, or null for everyone. */
export function scopeOf(user, book) {
  return isFrontline(user) ? book.managedBy(user.id) : null
}
export function canSee(user, c, book) {
  const sc = scopeOf(user, book)
  return !!c && (sc === null || sc.has(c.id))
}
export const seesRaw = (user) => levelOf(user) !== 'insight' // conversations and contact details

/** What Ask may retrieve: a central function gets the memory, not the raw conversations. */
export const chunkKindsFor = (user) => (seesRaw(user) ? ['profile', 'persona', 'episode', 'conversation'] : ['profile', 'persona', 'episode'])

export function capabilities(user, book) {
  const sc = scopeOf(user, book)
  return { allCustomers: sc === null, scope: sc === null ? book.customers.length : sc.size, seeRaw: seesRaw(user) }
}

const nameOf = (id) => (id ? PERSON[id].name : null)

/** One customer, cut to what this person may see. */
export function shapeProfile(user, c, book) {
  const m = book.memory(c)
  const row = book.row(c)
  const raw = seesRaw(user)
  return {
    id: c.id, city: c.city, config: c.config, budgetLakh: c.budgetLakh, stage: c.stage, stageLabel: row.stageLabel, level: c.level, anchor: c.anchor || null,
    team: { sales: nameOf(c.team.sales), designer: nameOf(c.team.designer), pm: nameOf(c.team.pm) },
    phone: raw ? c.contact.phone : null,
    persona: c.persona,
    pending: c.persona ? null : { conversations: c.convos.length, needed: 3, visited: c.stage !== 'lead' && c.stage !== 'first_call' },
    attention: row.attention,
    before: null, // filled by the server, which knows today's date
    promises: { kept: m.kept.length, total: m.promises.length, overdue: m.overdue.length, open: m.open.length },
    moods: m.moods.map((x) => ({ when: x.when, mood: x.mood })),
    episodes: m.episodes,
    conversations: c.convos.map((v) => ({ eid: v.eid, at: v.at, title: v.title, channel: v.channel, minutes: v.minutes, with: v.with, mood: v.mood, lines: raw ? v.lines : null })),
  }
}
