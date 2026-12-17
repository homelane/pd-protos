// SpaceCraft's saved homes: v3 (SpaceCraft Alterego/spacecraft-homes) and v4 (prototype-4/.data/library/spacecraft-homes).
// For each home: which AICore home and customer it is, each design option with its working version and every locked
// quotation version, their units (feet → mm, the room each stands in, the SKU it is, its style), loose pieces, each
// room's decor, the quote, and the brief the home carries when its customer is not a sample.
import path from 'node:path'
import { PROTOS } from '../db.mjs'
import { idOf, hash } from '../load.mjs'
import { LIBRARIES, readJsonDir, mm, planId } from './plans.mjs'
import { readSamples, sampleCustomer, picksOf } from './samples.mjs'
import { createRequire } from 'node:module'
// the shared brief format (aicore.brief.v1): SpaceCraft saves each home's brief in it since 16 Oct 2026
const SCBrief = createRequire(import.meta.url)(path.join(PROTOS, 'SpaceCraft Alterego/engine/brief.js'))

const ROT = (r) => (r === null || r === undefined ? null : Math.round((((Number(r) % 360) + 360) % 360) * 10) / 10 % 360)
const inr = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Math.round(Number(v)))
const list = (v) => (Array.isArray(v) ? v.filter(Boolean).map(String) : v ? [String(v)] : [])

/** The room a point (feet, plan coordinates) stands in: the smallest room rectangle that holds it. */
export function roomAt(rooms, x, y) {
  let best = null
  for (const r of rooms || []) {
    if (x >= r.x - 0.05 && x <= r.x + r.w + 0.05 && y >= r.y - 0.05 && y <= r.y + r.h + 0.05) { const a = r.w * r.h; if (!best || a < best.a) best = { r, a } }
  }
  return best ? best.r.label || null : null
}

/** 'ks:<style>:<place>' → [style, place] */
export const styleOfFinish = (f) => { const m = /^ks:([^:]+):([^:]+)$/.exec(String(f || '')); return m ? [m[1], m[2]] : [null, null] }

export default {
  system: 'spacecraft-v3',
  async run(L) {
    const S = readSamples()
    const pinned = Object.fromEntries(Object.entries(S.rosterHomes).map(([rid, file]) => [file, rid]))   // tmp-open-kitchen → Ben-T-3020000002
    const skus = (await L.db.query('select id, code, kind, name, module_id from sku')).rows
    const byModule = new Map(skus.filter((s) => s.module_id).map((s) => [s.module_id, s]))
    const skuFor = (t) => byModule.get(t) || byModule.get(String(t).split('@')[0]) || byModule.get(String(t).split('-')[0]) || null
    const unitKind = (t, s) => (/@/.test(t) ? 'closure' : /^hl_lf_/.test(t) ? 'loft' : /^hl(Counter|VanityTop|TvTop)$/.test(t) ? 'run' : /^(sink|hob|chimney)$/.test(t) ? 'appliance' : s && s.kind === 'unit' ? 'cabinet' : 'other')
    const plansKnown = new Set((await L.db.query('select id from floor_plan')).rows.map((r) => r.id))
    let homes = 0, versions = 0, units = 0

    for (const lib of LIBRARIES) {
      for (const { file, rec, error } of readJsonDir(path.join(lib.root, 'spacecraft-homes'))) {
        const ref = path.relative(PROTOS, file)
        if (error || !rec || !rec.id) { await L.issue('warn', `Home file not read: ${error || 'no id'}`, ref); continue }
        const P = rec.project || {}, sys = lib.system

        // ---- who and where ----
        const rid = P.rosterId || pinned[rec.id] || (/^roster-(ben-[a-z]-\d{10})$/i.exec(rec.id) || [])[1]?.replace(/^ben-(.)-/i, (m, c) => `Ben-${c.toUpperCase()}-`) || null
        let custCode = null, custKind = null
        if (rid) { custCode = rid; custKind = /^Ben-T-/i.test(rid) ? 'test' : 'customer' }
        else if (rec.customerKey && S.customers[rec.customerKey]) { const w = sampleCustomer(rec.customerKey, S.customers[rec.customerKey], S.rosterIds); custCode = w.code; custKind = w.kind }
        else { custCode = P.tempId || (rec.customer && rec.customer.id) || `SC-${rec.id}`; custKind = 'temp' }
        const custId = idOf('customer', custCode)
        if (!(await L.db.query('select 1 from customer where id = $1', [custId])).rows.length)
          await L.upsert('customer', { src_system: sys, id: custId, tenant_id: 'homelane', code: custCode, kind: custKind, display_name: custKind === 'test' ? custCode : custCode,
            city: P.city || null, first_seen_at: null, src_ref: ref, raw: { from: 'spacecraft home', home: rec.id } })
        if (rec.customerKey) await L.ref('customer', custId, sys, 'customer_key', rec.customerKey)
        const homeId = rid ? idOf('home', rid) : idOf('home', 'sc', rec.id)
        const hb = (await L.db.query('select src_system from home where id = $1', [homeId])).rows[0]
        if (!hb || hb.src_system === sys) {                                  // Homebook's homes are its own; the first library to write a home keeps it
          await L.upsert('home', { src_system: sys, id: homeId, tenant_id: 'homelane', customer_id: custId, code: rid || `sc-${rec.id}`, source: rid ? 'homebook' : 'spacecraft',
            name: (rec.home || {}).name || (rec.summary || {}).homeName || rec.id, city: P.city || null, project: P.society || null, bhk: P.bhk || null, sqft: (rec.plan || {}).sqft ?? null,
            order_no: null, stage: null, status: null, budget_inr: inr(P.budget), order_value_inr: null, move_in: typeof P.moveIn === 'string' && /^\d{4}-\d{2}-\d{2}/.test(P.moveIn) ? P.moveIn.slice(0, 10) : null,
            designer: P.designer || null, showroom: null, src_ref: ref, raw: { project: { source: P.source, rosterId: P.rosterId, tempId: P.tempId, bhk: P.bhk }, home: rec.home ? { id: rec.home.id, name: rec.home.name } : null } })
        }
        await L.ref('home', homeId, sys, 'home_file', rec.id)
        if (P.tempId) await L.ref('home', homeId, sys, 'temp_id', P.tempId)
        homes++

        // ---- the brief the home carries (a customer that is not a sample) ----
        // the home's brief in the shared format, when it was saved with one, over the customer as SpaceCraft holds it
        const std = rec.brief && rec.brief.schema === SCBrief.SCHEMA ? SCBrief.fromRecord(rec.brief) : null
        const c = rec.customer && std ? { ...rec.customer, ...std, signals: { ...(rec.customer.signals || {}), ...std.signals }, salesCall: { ...(rec.customer.salesCall || {}), ...(std.salesCall || {}) } } : rec.customer
        if (c && c.signals) {
          const s = c.signals, sc = c.salesCall || {}, content = { s, persona: c.persona, brief: c.brief, sc }
          const bid = idOf('brief', custCode, lib.tag, rec.id, hash(content).slice(0, 10))
          const was = await L.upsert('brief_capture', { src_system: sys, id: bid, customer_id: custId, home_id: homeId, captured_by: lib.tag === 'v4' ? 'agent' : 'designer',
            captured_at: rec.savedAt || null, meeting_ref: null, budget_inr: inr(s.budgetPeak), budget_said: sc.budget || null, household: sc.occupants || null, move_in: null, keys_date: null,
            situation: null, grade: s.grade || null, finish: s.finish || null, counter: s.counter || null, style_words: list(s.stylePrefs), must_haves: list(s.mustHaves), avoid: list(s.avoid),
            wants: list(s.wants), liked: [], maybe: [], disliked: [], decor: s.decor || null, decor_recommend: s.decorRecommend || null, persona_mix: c.persona || null,
            sections: c.brief || null, narrative: c.purpose ? { purpose: c.purpose } : null, scope: null, readiness: null, src_ref: `${ref}#customer`, raw: { derived: s.derived || null, briefFrom: c.briefFrom || null } }, { immutable: true })
          if (was === 'inserted') await L.replaceChildren('brief_style_pick', 'capture_id', bid, picksOf(s.styles).map((p) => ({ src_system: sys, capture_id: bid, ...p })))
        }

        // ---- designs: each option; the active one's working state is the home's own design ----
        const pid = rec.planId ? planId(lib.tag, rec.planId) : null, planOk = pid && plansKnown.has(pid)
        if (rec.planId && !planOk) await L.issue('warn', `${rec.id}: plan ${rec.planId} is not in the ${lib.tag} plan library`, ref)
        const options = (rec.options && rec.options.length ? rec.options : [{ id: 'A', name: 'Option A' }])
        const active = rec.activeOption || options[0].id
        const writeVersion = async (designId, kind, versionNo, content, at) => {
          const { design = {}, params = {}, quote = {}, plan = {}, notes = null, decor = null, homebookVersion = null, catalogue = null } = content
          const body = { design, params, quote, decor, plan: { rooms: plan.rooms, openings: plan.openings } }
          const dv = kind === 'locked' ? idOf('dv', lib.tag, rec.id, designId.split(':').pop(), 'locked', versionNo) : idOf('dv', lib.tag, rec.id, designId.split(':').pop(), 'working', hash(body).slice(0, 12))
          const rooms = plan.rooms || []
          const mods = design.modules || [], pieces = (design.skus || []).filter((p) => p && p.id)
          const was = await L.upsert('design_version', { src_system: sys, id: dv, design_id: designId, kind, version_no: versionNo, homebook_version: homebookVersion, saved_at: at || null,
            catalogue: catalogue && catalogue.release != null ? `release ${catalogue.release}` : null, release_no: catalogue && Number.isInteger(catalogue.release) ? catalogue.release : null, grade: params.startGrade || null, finish: params.finish || null, kitchen_style: params.kitchenStyle || null, styles: params.styles || null,
            styles: params.styles || null,   // the wardrobe and TV styles room by room the design was made with (a room the designer restyled), 18 Oct 2026
            budget_inr: inr(params.budgetPeak ?? quote.budget), payable_inr: inr(quote.payable), list_inr: inr(quote.listCore ?? quote.list), unit_count: mods.length,
            piece_count: pieces.filter((p) => p.accepted && !p.prop).length, params: Object.keys(params).length ? params : null, notes,
            plan_openings: (plan.openings || []).map((o) => ({ room_idx: o.room, side: o.side || null, offset_mm: mm(o.off), width_mm: mm(o.w), type: o.type || null, sill_mm: mm(o.sill), head_mm: mm(o.head), dh_mm: mm(o.dh),
              flags: { slide: o.slide || undefined, open: o.open || undefined, passage: o.passage || undefined, hinge: o.hinge || undefined, swing: o.swing || undefined, leaf: o.leaf || undefined } })),
            src_ref: `${ref}#${kind}${versionNo ? '-' + versionNo : ''}`,
            raw: { option: designId.split(':').pop(), kind, at: at || null } }, { immutable: kind === 'locked' })
          versions++
          if (was !== 'inserted') return dv
          const uRows = mods.map((m, i) => { const s = skuFor(m.t), [st, place] = styleOfFinish(m.finish)
            return { src_system: sys, id: `${dv}:u${i + 1}`, design_version_id: dv, seq: i + 1, uid: m.uid || null, module_id: m.t || null, sku_id: s ? s.id : null, code: s ? s.code : null,
              unit_kind: unitKind(String(m.t || ''), s), label: s ? s.name : m.t || null, room_label: roomAt(rooms, m.x, m.y), x_mm: mm(m.x), y_mm: mm(m.y), rot_deg: ROT(m.rot),
              w_mm: mm(m.wft), d_mm: mm(m.dft), h_mm: mm(m.hft), qty: 1, finish_key: m.finish || null, style_id: st, style_place: place, grade: m.grade || null,
              brands: m.brands && Object.keys(m.brands).length ? m.brands : null, made: m.made || null, mount_mm: m.mount != null ? mm(m.mount) : null, internals: m.internals || null, price_inr: null, cost: null, src_ref: `${ref}#${kind}.u${i + 1}`, raw: m } })
          units += uRows.length
          await L.replaceChildren('design_unit', 'design_version_id', dv, uRows)
          await L.replaceChildren('design_piece', 'design_version_id', dv, pieces.map((p, i) => { const s = byModule.get(p.id)
            return { src_system: sys, id: `${dv}:p${i + 1}`, design_version_id: dv, seq: i + 1, item_id: p.id, sku_id: s ? s.id : null, room_label: roomAt(rooms, p.x, p.y),
              x_mm: mm(p.x), y_mm: mm(p.y), rot_deg: ROT(p.rot), accepted: p.accepted ?? null, is_prop: !!p.prop, src_ref: `${ref}#${kind}.p${i + 1}`, raw: p } }))
          const perRoom = {}; uRows.forEach((u) => { if (u.room_label) perRoom[u.room_label] = (perRoom[u.room_label] || 0) + 1 })
          const decorBy = Object.fromEntries((decor || rooms).map((d) => [d.label, d]))
          await L.replaceChildren('design_room', 'design_version_id', dv, rooms.map((r, idx) => { const d = (decor ? decorBy[r.label] : null) || r
            return { src_system: sys, design_version_id: dv, idx, rid: r.rid || null, room_label: r.label || '?', rtype: r.rtype || null, role: r.role || null, grp: r.group || null, x_mm: mm(r.x), y_mm: mm(r.y), w_mm: mm(r.w), h_mm: mm(r.h),
              services: d.services || null, paint: d.paint || null, hl_paint: d.hlPaint || null, accent: d.accent || null, glass_panel: d.glassPanel || null, ceiling_sku: d.ceilingSku || null, unit_count: perRoom[r.label] || 0 } }))
          // the quote this version carries
          if (quote && (quote.payable != null || quote.list != null || quote.listCore != null)) {
            const qid = idOf('quote', dv)
            await L.upsert('quote', { src_system: sys, id: qid, home_id: homeId, design_version_id: dv, version_no: versionNo, quote_code: null, status: kind, is_used: false,
              list_inr: inr(quote.listCore ?? quote.list), discount_inr: inr(quote.discount), discount_pct: quote.discountPct ?? null, payable_inr: inr(quote.payable), gst_inr: inr(quote.gst),
              modules_inr: inr(quote.modules), appliances_inr: inr(quote.appliances), services_inr: inr(quote.services), furniture_inr: inr(quote.furniture ?? quote.furn),
              design_fee_inr: inr(quote.designFee), budget_inr: inr(quote.budget), margin_held: null, payments: null, summary: quote, quoted_at: at || null,
              src_ref: `${ref}#${kind}.quote`, raw: quote }, { immutable: kind === 'locked' })
          }
          return dv
        }

        for (const opt of options) {
          const designId = idOf('design', lib.tag, rec.id, opt.id)
          await L.upsert('design', { src_system: sys, id: designId, home_id: homeId, library: sys, home_key: rec.id, option_code: opt.id, option_name: opt.name || `Option ${opt.id}`,
            is_active: opt.id === active, plan_id: planOk ? pid : null, plan_version: rec.planVersion ?? null, src_ref: `${ref}#option-${opt.id}` })
          const isActive = opt.id === active
          // a quotation locked and not unlocked holds the working design as it is: kept with it, so the engine opens the
          // record as the canvas opens the home (nothing re-laid on a locked design: js/homes.js)
          const lk = (rec.locks || []).slice(-1)[0], held = isActive && lk && !lk.unlockedAt && ((lk.option && lk.option.id) || active) === opt.id
            ? { version: lk.version ?? null, at: lk.at || null, budget: (lk.quote && lk.quote.budget) || null } : null
          await writeVersion(designId, 'working', null, isActive
            ? { design: rec.design, params: held ? { ...(rec.params || {}), held } : (rec.params || {}), quote: rec.quote || {}, plan: rec.plan || {}, notes: rec.notes || null, decor: null, catalogue: rec.catalogue || null }
            : { design: opt.design, params: opt.params || {}, quote: opt.quote || {}, plan: rec.plan || {}, notes: opt.notes || null, decor: opt.decor || null, catalogue: rec.catalogue || null }, isActive ? rec.savedAt : opt.at || rec.savedAt)
        }
        for (const lock of rec.locks || []) {
          const o = (lock.option && lock.option.id) || active, designId = idOf('design', lib.tag, rec.id, o)
          if (!options.some((x) => x.id === o)) await L.upsert('design', { src_system: sys, id: designId, home_id: homeId, library: sys, home_key: rec.id, option_code: o,
            option_name: (lock.option && lock.option.name) || `Option ${o}`, is_active: false, plan_id: planOk ? pid : null, plan_version: rec.planVersion ?? null, src_ref: `${ref}#option-${o}` })
          await writeVersion(designId, 'locked', lock.version, { design: lock.design, params: lock.params || {}, quote: lock.quote || {}, plan: lock.plan || rec.plan || {}, notes: null,
            decor: null, catalogue: lock.catalogue || null, homebookVersion: lock.roster && lock.roster.version != null ? Number(lock.roster.version) : null }, lock.at)
        }
      }
    }
    return `${homes} homes, ${versions} design versions, ${units} units`
  },
}
