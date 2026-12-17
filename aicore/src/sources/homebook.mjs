// Homebook, our order ledger (was Roster): the sandbox on :5280 by default (HOMEBOOK_URL to point elsewhere). Read-only:
// GET /api/orders (every home), /api/orders/:id?full=1 (site and move-in), /api/orders/:id/events (every event).
// Writes customers, homes, every event (personal fields removed), the brief captures (customer.persona_updated), and
// the designs, quotes and BOMs Homebook received (design.version, quote.version, quote.used, bom.version).
// opts.only: the customer ids to read (npm run sync re-reads only the homes whose events changed). An event Homebook no
// longer has (a journey reset or a restored save point took it back) goes, with what it made: its brief capture,
// design version, quote or BOM.
import { idOf } from '../load.mjs'
import { picksOf } from './samples.mjs'

export const HOMEBOOK_URL = (process.env.HOMEBOOK_URL || process.env.ROSTER_URL || 'http://127.0.0.1:5280').replace(/\/$/, '')

async function get(p) {
  const r = await fetch(HOMEBOOK_URL + p, { signal: AbortSignal.timeout(10000) })
  if (!r.ok) throw new Error(`Homebook ${p}: ${r.status}`)
  return r.json()
}

// no personal data in AICore: phone numbers, emails and payment identifiers are dropped wherever they sit
const PERSONAL = /^(phone|mobile|email|whatsappNumber|pan|bank|upi|ifsc|account|otp|address)$/i
export function redact(v) {
  if (Array.isArray(v)) return v.map(redact)
  if (!v || typeof v !== 'object') return v
  const out = {}
  for (const [k, x] of Object.entries(v)) if (!PERSONAL.test(k)) out[k] = redact(x)
  return out
}

const list = (v) => (Array.isArray(v) ? v.filter(Boolean).map((x) => (typeof x === 'object' ? JSON.stringify(x) : String(x))) : v ? [String(v)] : [])
const isoDate = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null)
const inr = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Math.round(Number(v)))
/** "about ₹15 lakh", "₹7-8L" → the first amount in rupees */
export function lakhs(text) {
  const m = String(text || '').replace(/,/g, '').match(/(\d+(?:\.\d+)?)\s*(?:-\s*\d+(?:\.\d+)?\s*)?(lakh|lac|l\b|cr|crore)/i)
  if (!m) return null
  return Math.round(Number(m[1]) * (/^c/i.test(m[2]) ? 1e7 : 1e5))
}
// what an event made carries the event's own address as its src_ref
export const eventRef = (code, id) => `${HOMEBOOK_URL}/api/orders/${code}/events#${id}`
/** Removes the events Homebook no longer has, and what each made (children go with their parents). */
export async function dropEvents(db, refs) {
  if (!refs.length) return 0
  for (const t of ['quote', 'bom', 'design_version', 'brief_capture', 'ledger_event']) await db.query(`delete from ${t} where src_system = 'homebook' and src_ref = any($1)`, [refs])
  return refs.length
}
const unitKind = (m) => {
  const id = String(m.module || ''), g = String(m.group || '')
  if (/@/.test(id)) return 'closure'
  if (/loft/i.test(g) || /^hl_lf_/.test(id)) return 'loft'
  if (/counter|top$/i.test(id) || /^hl(Counter|VanityTop|TvTop)$/.test(id)) return 'run'
  if (/^(sink|hob|chimney)$/.test(id) || /^hla_/.test(id)) return 'appliance'
  return 'cabinet'
}

export default {
  system: 'homebook',
  async run(L, opts = {}) {
    try { await get('/api/health') } catch (e) { await L.issue('error', `Homebook is not answering at ${HOMEBOOK_URL}: ${e.message}`); return `not answering at ${HOMEBOOK_URL}` }
    // a unit is matched by its SKU code, else by SpaceCraft's module id: a loft made to measure (hl_lf_s_1s_525-d348-t2000) or a
    // closure (hl_ltf_1000@hl_lf_…) is the catalogue unit it is made from
    const skus = (await L.db.query('select id, module_id from sku')).rows, skuIds = new Set(skus.map((r) => r.id))
    const byModule = new Map(skus.filter((r) => r.module_id).map((r) => [r.module_id, r.id]))
    const viaModule = (t) => { t = String(t || ''); return byModule.get(t) || byModule.get(t.split('@')[0]) || byModule.get(t.split('@')[0].split('-')[0]) || null }
    const skuOf = (code, module) => { const id = code ? idOf('sku', code) : null; return id && skuIds.has(id) ? id : viaModule(module) || viaModule(code) }
    const all = (await get('/api/orders?status=all')).rows || [], only = opts.only ? new Set(opts.only) : null
    const rows = only ? all.filter((r) => only.has(r.id)) : all
    // Homebook's order of arrival for every event (seq), from its live feed
    const seqOf = new Map(((await get('/api/events/live?since=0')).events || []).map((e) => [e.id, Number(e.seq)]))
    let events = 0, briefs = 0, designs = 0, quotes = 0, boms = 0, dropped = 0
    // a home Homebook no longer has (a reset took back a home a journey made): its events and what they made go
    const onBook = new Set(all.map((r) => r.id))
    const gone = (await L.db.query(`select distinct customer_code from ledger_event where src_system = 'homebook'`)).rows.map((r) => r.customer_code).filter((c) => !onBook.has(c) && (!only || only.has(c)))
    for (const code of gone) {
      const refs = (await L.db.query(`select src_ref from ledger_event where src_system = 'homebook' and customer_code = $1`, [code])).rows.map((r) => r.src_ref)
      dropped += await dropEvents(L.db, refs)
      await L.issue('warn', `${code} is no longer on Homebook: its ${refs.length} events and what they made were removed`, code)
    }
    for (const row of rows) {
      const code = row.id, tenant = row.brand === 'designcafe' ? 'designcafe' : 'homelane'
      const custId = idOf('customer', code), homeId = idOf('home', code)
      let full = {}; try { full = await get(`/api/orders/${encodeURIComponent(code)}?full=1`) } catch (e) { await L.issue('warn', `No full view for ${code}: ${e.message}`, code) }
      const evs = ((await get(`/api/orders/${encodeURIComponent(code)}/events`)).events || []).slice().sort((a, b) => String(a.at).localeCompare(String(b.at)))
      const site = full.site || {}, mi = full.moveIn || {}
      await L.upsert('customer', { id: custId, tenant_id: tenant, code, kind: /^Ben-T-/i.test(code) ? 'test' : 'customer', display_name: code, city: row.city || site.city || null,
        first_seen_at: evs.length ? evs[0].at : null, src_ref: `${HOMEBOOK_URL}/api/orders/${code}`, raw: { id: code, brand: row.brand || null } })
      await L.ref('customer', custId, 'homebook', 'customer_id', code)
      const { hay, customer, ...summary } = row
      await L.upsert('home', { id: homeId, tenant_id: tenant, customer_id: custId, code, source: 'homebook', name: code, city: row.city || site.city || null,
        project: site.project || null, bhk: row.config || site.config || null, sqft: site.sqft ?? null, order_no: row.orderId || null, stage: row.stage || null, status: row.status || null,
        budget_inr: null, order_value_inr: inr(row.value), move_in: isoDate(mi.date || full.moveInDate), designer: row.designer || null, showroom: row.showroom || null,
        src_ref: `${HOMEBOOK_URL}/api/orders/${code}`, raw: redact(summary) })
      await L.ref('home', homeId, 'homebook', 'customer_id', code)
      if (row.orderId) await L.ref('home', homeId, 'homebook', 'order_no', row.orderId)

      const designOf = idOf('design', 'homebook', code)
      // events this home had that Homebook no longer has
      const now = new Set(evs.map((e) => eventRef(code, e.id)))
      const stale = (await L.db.query(`select src_ref from ledger_event where src_system = 'homebook' and customer_code = $1`, [code])).rows.map((r) => r.src_ref).filter((r) => !now.has(r))
      dropped += await dropEvents(L.db, stale)
      for (const e of evs) {
        const data = redact(e.data || {})
        await L.upsert('ledger_event', { id: e.id, seq: seqOf.get(e.id) ?? null, home_id: homeId, customer_code: code, type: e.type, domain: String(e.type).split('.')[0], at: e.at,
          received_at: null, actor: redact(e.actor || null), source: e.app || null, reason: e.reason || null, data, src_ref: `${HOMEBOOK_URL}/api/orders/${code}/events#${e.id}` }, { immutable: true })
        events++

        if (e.type === 'customer.persona_updated') {
          const d = data, id = idOf('brief', code, 'homebook', e.id)
          const by = d.from === 'website' ? 'website' : d.from === 'recorder' ? 'recorder' : d.from === 'spacecraft' ? 'designer' : 'homebook'
          const was = await L.upsert('brief_capture', { id, customer_id: custId, home_id: homeId, captured_by: by, captured_at: e.at, meeting_ref: d.meeting || null,
            budget_inr: inr(d.budgetPeak) ?? lakhs(d.budget), budget_said: typeof d.budget === 'string' ? d.budget : null, household: d.household || null,
            move_in: isoDate(d.moveIn), keys_date: isoDate(d.keys), situation: d.situation || null, grade: d.grade || null, finish: d.finish || null, counter: d.counter || null,
            style_words: list(d.style), must_haves: list(d.mustHave), avoid: list(d.avoid), wants: list(d.wants),
            liked: list(d.liked).concat(list(d.likedDesigns)), maybe: list(d.maybe), disliked: list(d.disliked),
            decor: null, decor_recommend: null, persona_mix: d.mix || null, sections: null, narrative: null, scope: d.scope || null, readiness: d.readiness || null,
            src_ref: `${HOMEBOOK_URL}/api/orders/${code}/events#${e.id}`, raw: d }, { immutable: true })
          if (was === 'inserted') await L.replaceChildren('brief_style_pick', 'capture_id', id, picksOf(d.styles).map((p) => ({ capture_id: id, ...p })))
          briefs++
        }

        if (e.type === 'design.version' && data.version != null) {
          await L.upsert('design', { id: designOf, home_id: homeId, library: 'homebook', home_key: code, option_code: null, option_name: 'Homebook design versions',
            is_active: null, plan_id: null, plan_version: null, src_ref: `${HOMEBOOK_URL}/api/orders/${code}` })
          const dv = idOf('dv', 'homebook', code, data.version), units = []
          let seq = 0
          for (const r of data.rooms || []) for (const m of r.modules || []) units.push({ id: `${dv}:u${++seq}`, design_version_id: dv, seq, uid: m.uid || null, module_id: m.module || null,
            sku_id: skuOf(m.code, m.module), code: m.code || null, unit_kind: unitKind(m), label: m.label || null, room_label: r.room || null, x_mm: null, y_mm: null, rot_deg: null,
            w_mm: inr(m.w), d_mm: inr(m.d), h_mm: inr(m.h), qty: inr(m.qty) || 1, finish_key: null, style_id: null, style_place: null, grade: null, brands: null, made: null,
            price_inr: inr(m.price), cost: m.cost || null, src_ref: `${e.id}#${r.room}.${seq}`, raw: m })
          const { rooms, ...head } = data
          const was = await L.upsert('design_version', { id: dv, design_id: designOf, kind: 'sent', version_no: inr(data.version), homebook_version: inr(data.version), saved_at: e.at,
            catalogue: data.catalogueVersion || null, release_no: Number.isInteger(data.catalogueRelease) ? data.catalogueRelease : null, grade: null, finish: null, kitchen_style: null, styles: null, budget_inr: null, payable_inr: null, list_inr: null,
            unit_count: units.reduce((a, u) => a + u.qty, 0), piece_count: null, params: null, notes: data.note ? [data.note] : null,
            src_ref: `${HOMEBOOK_URL}/api/orders/${code}/events#${e.id}`, raw: head }, { immutable: true })
          if (was === 'inserted') await L.replaceChildren('design_unit', 'design_version_id', dv, units)
          designs++
        }

        if (e.type === 'quote.version' && data.version != null) {
          const q = data.quote || {}, sm = q.summary || {}, cat = sm.categories || {}, id = idOf('quote', 'homebook', code, data.version)
          const dvId = data.designVersion != null ? idOf('dv', 'homebook', code, data.designVersion) : null
          const dvOk = dvId && (await L.db.query('select 1 from design_version where id = $1', [dvId])).rows.length
          if (dvId && !dvOk) await L.issue('warn', `Quote ${data.version} of ${code} names design version ${data.designVersion}, which Homebook does not hold`, e.id)
          const lines = []; let seq = 0
          for (const r of q.rooms || []) for (const s of r.sections || []) for (const g of s.groups || []) for (const it of g.items || []) lines.push({ id: `${id}:l${++seq}`, quote_id: id, seq,
            room: r.name || null, section: s.kind || s.name || null, grp: g.name || null, item_ref: it.id != null ? String(it.id) : null, product_code: it.productCode || null,
            sku_id: skuOf(it.productCode), name: it.name || null, qty: it.qty ?? null, unit: it.unit || null, price_inr: inr(it.price), carcass: it.carcass || null, shutter: it.shutter || null,
            dims: it.dims == null ? null : typeof it.dims === 'object' ? JSON.stringify(it.dims) : String(it.dims) })
          const { rooms, ...qHead } = q
          const was = await L.upsert('quote', { id, home_id: homeId, design_version_id: dvOk ? dvId : null, version_no: inr(data.version), quote_code: q.quoteUuid || null,
            status: data.status || null, is_used: false, list_inr: inr(sm.subTotal), discount_inr: inr(sm.discount ?? data.discount), discount_pct: null,
            payable_inr: inr(sm.payable ?? sm.finalQuoteValue), gst_inr: inr(sm.gst),
            modules_inr: inr((cat.modules || {}).payable), appliances_inr: inr((cat.appliances || {}).payable), services_inr: inr((cat.services || {}).payable),
            furniture_inr: inr((cat.furniture || {}).payable), design_fee_inr: inr((cat.designFee || {}).payable ?? sm.fee), budget_inr: null, margin_held: null,
            payments: q.payments || null, summary: sm, quoted_at: e.at, src_ref: `${HOMEBOOK_URL}/api/orders/${code}/events#${e.id}`, raw: { ...data, quote: qHead } }, { immutable: true })
          if (was === 'inserted') await L.replaceChildren('quote_line', 'quote_id', id, lines)
          quotes++
        }

        if (e.type === 'quote.used' && data.version != null) await L.db.query('update quote set is_used = true, status = $2 where id = $1', [idOf('quote', 'homebook', code, data.version), 'used'])

        if (e.type === 'bom.version' && data.version != null) {
          const id = idOf('bom', 'homebook', code, data.version)
          const dvId = data.designVersion != null ? idOf('dv', 'homebook', code, data.designVersion) : null
          const dvOk = dvId && (await L.db.query('select 1 from design_version where id = $1', [dvId])).rows.length
          const panels = (data.cutList || []).map((p, i) => ({ id: `${id}:c${i + 1}`, bom_id: id, seq: i + 1, room: p.room || null, unit: p.unit || null, code: p.code || null,
            part: p.part || null, label: p.label || null, l_mm: inr(p.L), w_mm: inr(p.W), t_mm: inr(p.T), qty: inr(p.qty) || 1, board: p.board || null, face: p.face || null,
            grain: p.grain == null ? null : String(p.grain), edges: p.edges ?? null, sheet: inr(p.sheet) }))
          const { cutList, ...head } = data
          const was = await L.upsert('bom', { id, home_id: homeId, design_version_id: dvOk ? dvId : null, version: String(data.version), design_version_no: inr(data.designVersion),
            locked_version: inr(data.lockedVersion), modules: inr(data.modules), sheets: inr(data.sheets), boards: data.boards || null, laminate: data.laminate || null,
            edge_band: data.edgeBand || null, hardware: data.hardware || null, bought_out: data.boughtOut || null, cut_plan: data.cutPlan || null, issued_at: e.at,
            src_ref: `${HOMEBOOK_URL}/api/orders/${code}/events#${e.id}`, raw: head }, { immutable: true })
          if (was === 'inserted') await L.replaceChildren('bom_panel', 'bom_id', id, panels)
          boms++
        }
      }
    }
    return `${rows.length} homes, ${events} events, ${briefs} brief captures, ${designs} design versions, ${quotes} quotes, ${boms} BOMs${dropped ? `, ${dropped} events Homebook took back removed` : ''}`
  },
}
