// The current brief for each customer, from all their captures (brief_capture), oldest first so later ones win:
// a sample has no time and is the oldest; a meeting, the website, a designer's or the agent's edit come after it.
//   single values (budget, household, move-in, grade, finish, counter…): the latest capture that says it
//   lists (style words, must-haves, avoid, wants, liked, disliked): every capture's, in order, without repeats
//   styles (kitchen, wardrobe and TV, per room): the latest pick that is not a white style (PD, 15 Oct 2026)
//   finish: never white or ivory
// provenance names the capture behind every field (a list: every capture that added to it).
import { hash } from './load.mjs'

const SCALARS = ['budget_inr', 'budget_said', 'household', 'move_in', 'keys_date', 'situation', 'grade', 'finish', 'counter', 'decor', 'persona_mix', 'sections', 'narrative', 'scope']
const LISTS = ['style_words', 'must_haves', 'avoid', 'wants', 'liked', 'disliked']
const empty = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length)
const iso = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v)

export async function consolidateBriefs(L) {
  const whites = new Set((await L.db.query('select id from style where is_white')).rows.map((r) => r.id))
  const known = new Set((await L.db.query('select id from style')).rows.map((r) => r.id))
  const caps = (await L.db.query(`select * from brief_capture order by customer_id, captured_at asc nulls first, id`)).rows
  const picks = (await L.db.query(`select * from brief_style_pick where verdict = 'picked'`)).rows
  const picksBy = new Map(); for (const p of picks) { const a = picksBy.get(p.capture_id) || []; a.push(p); picksBy.set(p.capture_id, a) }
  const byCustomer = new Map(); for (const c of caps) { const a = byCustomer.get(c.customer_id) || []; a.push(c); byCustomer.set(c.customer_id, a) }
  let n = 0, skippedWhite = 0
  for (const [customerId, list] of byCustomer) {
    const out = {}, prov = {}, styles = {}
    let homeId = null, updated = null
    for (const c of list) {
      homeId = c.home_id || homeId; updated = c.captured_at || updated
      for (const f of SCALARS) {
        let v = c[f]; if (f === 'finish' && ['white', 'acrylic'].includes(v)) v = null
        if (!empty(v)) { out[f] = iso(v); prov[f] = c.id }
      }
      for (const f of LISTS) {
        const v = c[f] || []; if (!v.length) continue
        out[f] = [...new Set([...(out[f] || []), ...v])]; prov[f] = [...new Set([...(prov[f] || []), c.id])]
      }
      for (const p of picksBy.get(c.id) || []) {
        if (whites.has(p.style_id)) { skippedWhite++; continue }
        if (!known.has(p.style_id)) await L.issue('warn', `${c.id} picks ${p.style_id}, which is not in the catalogue`, c.id)
        const room = styles[p.place] = styles[p.place] || {}
        room[p.room_label] = p.style_id; prov[`styles.${p.place}.${p.room_label}`] = c.id
      }
    }
    const row = { id: `brief:${customerId.replace(/^customer:/, '')}`, customer_id: customerId, home_id: homeId,
      budget_inr: null, budget_said: null, household: null, move_in: null, keys_date: null, situation: null, grade: null, finish: null, counter: null,
      style_words: null, must_haves: null, avoid: null, wants: null, liked: null, disliked: null, decor: null, persona_mix: null, sections: null, narrative: null, scope: null,
      ...out, styles: Object.keys(styles).length ? styles : null, provenance: prov, captures: list.length, updated_at: updated instanceof Date ? updated.toISOString() : updated, src_system: 'aicore', src_ref: null }
    row.src_hash = hash(row)
    await L.upsert('brief', row)
    n++
  }
  if (skippedWhite) L.stat('brief', 'skipped', 0).notes.add(`${skippedWhite} white style picks not taken`)
  return `${n} current briefs${skippedWhite ? `, ${skippedWhite} white style picks not taken` : ''}`
}
