// SpaceCraft's sample customers and their briefs: prototype-3/data/personas.js (CUSTOMERS), and data/roster_ids.js for
// the Homebook test home each one stands for (mehta → Ben-T-3020000002). A sample that stands for a test home is that
// customer; the others are sample customers by their sample id (HL-5233). Leads with no brief yet get a customer only.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { PROTOS } from '../db.mjs'
import { idOf } from '../load.mjs'

const P3 = path.join(PROTOS, 'SpaceCraft Alterego/prototype-3')
export const PERSONAS_FILE = process.env.AICORE_PERSONAS || path.join(P3, 'data/personas.js')
const ROSTER_IDS_FILE = path.join(P3, 'data/roster_ids.js')

export function readSamples() {
  const ctx = { window: {} }; vm.createContext(ctx)
  for (const f of [ROSTER_IDS_FILE, PERSONAS_FILE]) vm.runInContext(readFileSync(f, 'utf8'), ctx, { filename: f })
  const w = ctx.window
  return { customers: w.CUSTOMERS || {}, order: w.CUSTOMER_ORDER || Object.keys(w.CUSTOMERS || {}), rosterIds: w.ROSTER_IDS || {}, rosterHomes: w.ROSTER_HOMES || {}, rosterPlans: w.ROSTER_PLANS || {} }
}

/** The AICore customer a sample key stands for: a Homebook test id if it has one, else its sample id. */
export function sampleCustomer(key, c, rosterIds) {
  const rid = rosterIds[key]
  return rid ? { code: rid, kind: 'test' } : { code: c.id || key, kind: 'sample' }
}

const list = (v) => (Array.isArray(v) ? v.filter(Boolean).map(String) : v ? [String(v)] : [])

/** style picks from a brief's styles {kitchen: id, wardrobe: id | {'*'|room: id}, tv: …} */
export function picksOf(styles, verdict = 'picked') {
  const out = []
  for (const place of ['kitchen', 'wardrobe', 'tv']) {
    const v = styles && styles[place]; if (!v) continue
    const m = typeof v === 'string' ? { '*': v } : v
    for (const [room, id] of Object.entries(m)) if (id) out.push({ place, room_label: room || '*', style_id: String(id), verdict })
  }
  return out
}

export default {
  system: 'spacecraft-sample',
  async run(L) {
    const S = readSamples(), ref = path.relative(PROTOS, PERSONAS_FILE)
    let customers = 0, briefs = 0
    for (const key of S.order) {
      const c = S.customers[key]; if (!c) continue
      const who = sampleCustomer(key, c, S.rosterIds), custId = idOf('customer', who.code)
      // a test home's customer is nameless in AICore (its code); a sample keeps its demo name
      const existing = (await L.db.query('select src_system from customer where id = $1', [custId])).rows[0]
      if (!existing || existing.src_system === 'spacecraft-sample') {
        await L.upsert('customer', { id: custId, tenant_id: 'homelane', code: who.code, kind: who.kind, display_name: who.kind === 'test' ? who.code : c.name || who.code,
          city: (c.salesforce || {}).city || null, first_seen_at: null, src_ref: `${ref}#${key}`, raw: { key, id: c.id, stage: c.stage || null, rosterId: S.rosterIds[key] || null } })
      }
      await L.ref('customer', custId, 'spacecraft-sample', 'customer_key', key)
      if (c.id) await L.ref('customer', custId, 'spacecraft-sample', 'sample_id', c.id)
      customers++
      const s = c.signals; if (!s) continue                                  // a lead before its store visit: no brief yet
      const sc = c.salesCall || {}, id = idOf('brief', who.code, 'sample', key)
      const { transcript, isa, ...rest } = c                                 // the demo conversations stay in SpaceCraft
      const was = await L.upsert('brief_capture', {
        id, customer_id: custId, home_id: null, captured_by: 'sample', captured_at: null, meeting_ref: null,
        budget_inr: s.budgetPeak ?? null, budget_said: sc.budget || null, household: sc.occupants || null, move_in: null, keys_date: null, situation: null,
        grade: s.grade || null, finish: s.finish || null, counter: s.counter || null,
        style_words: list(s.stylePrefs), must_haves: list(s.mustHaves), avoid: list(s.avoid), wants: list(s.wants),
        liked: [], maybe: [], disliked: [], decor: s.decor || null, decor_recommend: s.decorRecommend || null, persona_mix: c.persona || null,
        sections: c.brief || null, narrative: (c.purpose || c.narrate) ? { purpose: c.purpose || null, narrate: c.narrate || null } : null,
        scope: null, readiness: null, src_ref: `${ref}#${key}`, raw: rest })
      if (was !== 'unchanged') await L.replaceChildren('brief_style_pick', 'capture_id', id, picksOf(s.styles).map((p) => ({ capture_id: id, ...p })))
      briefs++
    }
    return `${customers} customers, ${briefs} briefs`
  },
}
