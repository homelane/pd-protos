// The book in memory: customers by id, who manages whom, each customer's memory worked out once, and the one-line row
// the lists show. Nothing here knows who is asking; access.mjs decides what each person may see.
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { buildStore, STORE_FILE, DATA_DIR, summary } from './generate.mjs'
import { memoryOf, attentionOf, MOODS } from './memory.mjs'
import { PERSON } from './people.mjs'
import { STAGE_LABEL, STAGE_ORDER } from './bank.mjs'

const ms = (d) => new Date(d).getTime()

export class Book {
  constructor(store) {
    this.asOf = store.asOf
    this.generatedAt = store.generatedAt
    this.customers = store.customers
    this.byId = new Map()
    this.index = new Map() // id -> position, for fast masks
    this.byStaff = new Map() // staff id -> Set of customer ids they manage
    this.memo = new Map()
    this.rowCache = new Map()
    this.customers.forEach((c, i) => {
      this.byId.set(c.id, c)
      this.index.set(c.id, i)
      for (const sid of Object.values(c.team)) if (sid) (this.byStaff.get(sid) || this.byStaff.set(sid, new Set()).get(sid)).add(c.id)
    })
    for (const c of this.customers) this.row(c)
  }
  get(id) { return this.byId.get(id) || null }
  memory(c) {
    let m = this.memo.get(c.id)
    if (!m) { m = memoryOf(c.episodes, this.asOf); this.memo.set(c.id, m) }
    return m
  }
  /** The one-line summary the lists show. */
  row(c) {
    let r = this.rowCache.get(c.id)
    if (r) return r
    const m = this.memory(c)
    const attention = attentionOf(m, c, this.asOf)
    const teamNames = Object.fromEntries(Object.entries(c.team).map(([k, v]) => [k, v ? PERSON[v].name : null]))
    r = {
      id: c.id, city: c.city, config: c.config, stage: c.stage, stageLabel: STAGE_LABEL[c.stage], level: c.level, createdAt: c.createdAt,
      lastAt: m.last ? m.last.when : c.createdAt, mood: m.last ? m.last.mood : null, episodes: c.episodes.length, conversations: c.convos.length,
      open: m.open.length, overdue: m.overdue.length, attention, team: teamNames, anchor: !!c.anchor,
      headline: c.persona ? c.persona.headline : null,
      search: `${c.id} ${c.city} ${c.config} ${STAGE_LABEL[c.stage]} ${c.level} ${c.persona ? c.persona.headline : ''} ${Object.values(teamNames).filter(Boolean).join(' ')}`.toLowerCase(),
    }
    this.rowCache.set(c.id, r)
    return r
  }
  managedBy(staffId) { return this.byStaff.get(staffId) || new Set() }
}

export function loadBook({ file = STORE_FILE, regenerate = false } = {}) {
  if (regenerate || !existsSync(file)) {
    const store = buildStore({})
    mkdirSync(DATA_DIR, { recursive: true })
    writeFileSync(file, JSON.stringify(store))
    return new Book(store)
  }
  return new Book(JSON.parse(readFileSync(file, 'utf8')))
}
export { MOODS, STAGE_LABEL, STAGE_ORDER, summary }
