// Every SpaceCraft design version priced by the single design engine (SpaceCraft Alterego/engine) on the catalogue
// release it now runs on: the design record goes in (records.mjs), the canvas's own code prices it, quotes it and cuts
// it. Written to engine_price and engine_unit_price, beside what the app had saved; nothing the apps wrote is changed.
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { PROTOS } from '../db.mjs'
import { designRecord, briefRecord } from '../records.mjs'
import { idOf } from '../load.mjs'

export const ENGINE = process.env.AICORE_ENGINE || path.join(PROTOS, 'SpaceCraft Alterego/engine/index.mjs')
const n = (v) => (v === null || v === undefined || isNaN(Number(v)) ? null : Math.round(Number(v)))

export default {
  system: 'aicore',
  async run(L) {
    let createEngine
    try { ({ createEngine } = await import(pathToFileURL(ENGINE).href)) } catch (e) { await L.issue('error', `The design engine did not load: ${e.message}`); return 'engine not loaded' }
    const E = await createEngine(), rel = E.catalogue().release || {}, release = rel.id
    const versions = (await L.db.query(`select dv.id, dv.budget_inr, dv.payable_inr, dv.kind, d.home_id, h.customer_id from design_version dv join design d on d.id = dv.design_id
      join home h on h.id = d.home_id where dv.kind in ('working','locked') and dv.unit_count > 0 order by dv.id`)).rows
    let priced = 0
    for (const v of versions) {
      const rec = await designRecord(L.db, v.id)
      // the customer's current brief, as AICore has consolidated it (aicore.brief.v1): the canvas reads it as it reads its own
      let brief = null
      if (v.customer_id) { try { brief = await briefRecord(L.db, v.customer_id) } catch (e) { brief = null } }
      if (brief && !brief.persona_mix) brief = null                       // not design-ready: the record's own levers price it
      const opened = await E.openDesign(rec, { brief, budget: n(v.budget_inr) || (brief && brief.budget && n(brief.budget.inr)) || 0 })
      const q = E.quote(), units = E.units()
      let bom = null; try { bom = E.bom() } catch (e) { await L.issue('warn', `${v.id}: no BOM (${e.message})`, v.id) }
      const id = `engine:${v.id}:r${release}`
      const was = await L.upsert('engine_price', { id, design_version_id: v.id, release_no: release, list_inr: n(q.listCore), payable_inr: n(q.payable), modules_inr: n(q.modules),
        appliances_inr: n(q.appliances), furniture_inr: n(q.acceptedFurn), services_inr: n(q.services), design_fee_inr: n(q.designFee), discount_pct: q.disc, modular_discount_pct: q.dMod,
        margin_held: !!q.held, margin_pct: q.marginMod, budget_inr: n(q.budget), units_priced: units.length, undrawn: opened.undrawn,
        saved_payable_inr: n(v.payable_inr), delta_inr: v.payable_inr != null ? n(q.payable) - n(v.payable_inr) : null,
        bom_sheets: bom && bom.summary ? n(bom.summary.sheets) : null, bom_panels: bom && bom.panels ? bom.panels.length : null, priced_at: rel.at || null, src_ref: v.id })
      if (was !== 'unchanged') await L.replaceChildren('engine_unit_price', 'engine_price_id', id,
        units.filter((u) => u.seq != null).map((u) => ({ engine_price_id: id, seq: u.seq, module_id: u.module_id, price_inr: n(u.price), grade: u.grade || null })))
      priced++
    }
    return `${priced} design versions priced on release ${release}`
  },
}
