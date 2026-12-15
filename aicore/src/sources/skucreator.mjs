// SKU Creator, over its API while it runs (SKU_CREATOR_URL, default http://127.0.0.1:4100); its PGlite store is open in
// its own server, so it is never opened here. Reads each SKU's versions and where they stand in approval, the evidence
// for the values of its latest version, its approval trail, the catalogue releases, and the rate card with the pricing
// policy. The SKUs themselves, as SpaceCraft sells them, come from the catalogue export (the catalogue source).
import { idOf } from '../load.mjs'

export const SKU_CREATOR_URL = (process.env.SKU_CREATOR_URL || 'http://127.0.0.1:4100').replace(/\/$/, '')
async function get(p) {
  const r = await fetch(SKU_CREATOR_URL + p, { signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error(`SKU Creator ${p}: ${r.status}`)
  return r.json()
}
// a few at a time, in order
async function each(list, n, fn) { const out = new Array(list.length); let i = 0
  await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k]) } })); return out }

export default {
  system: 'sku-creator-api',
  async run(L) {
    let rates
    try { rates = await get('/api/rates') } catch (e) { await L.issue('warn', `SKU Creator is not answering at ${SKU_CREATOR_URL}: ${e.message}`); return `not answering at ${SKU_CREATOR_URL}` }
    const known = new Set((await L.db.query('select id from sku')).rows.map((r) => r.id)), skuOf = (code) => { const id = idOf('sku', code); return known.has(id) ? id : null }

    // the rate card and the pricing policy every quote keeps to
    const { id: cardId, title, compiled, gst_pct, pricing, ...body } = rates
    await L.upsert('rate_card', { id: idOf('ratecard', cardId), title: title || null, compiled: compiled || null, gst_pct: gst_pct ?? null, policy: (pricing && pricing.policy) || null,
      body: { ...body, pricing }, src_ref: `${SKU_CREATOR_URL}/api/rates` })

    // the releases SKU Creator made
    const releases = await get('/api/catalogue/releases').catch(() => [])
    for (const r of Array.isArray(releases) ? releases : []) {
      await L.upsert('catalogue_release_log', { id: idOf('release', r.no), no: r.no, released_at: r.created_at || null, released_by: r.created_by || null, trigger_kind: r.trigger || null,
        item_count: r.count ?? null, retired_count: r.retired_count ?? null, changes: r.changes || null, src_ref: `${SKU_CREATOR_URL}/api/catalogue/releases#${r.no}` })
    }

    // each SKU: its versions, the evidence for its latest, its approval trail
    const list = await get('/api/skus'), skus = Array.isArray(list) ? list : []
    let evidence = 0, events = 0, versions = 0, failed = 0
    const bundles = await each(skus, 8, async (s) => { try { return await get(`/api/skus/${encodeURIComponent(s.id)}`) } catch (e) { failed++; return null } })
    for (const b of bundles) {
      if (!b || !b.sku || !b.sku.code) continue
      const code = b.sku.code, skuId = skuOf(code), v = b.version || {}, refs = new Map((b.references || []).map((r) => [r.id, r.title || r.url || null]))
      for (const x of b.versions || []) {
        const full = x.id === v.id
        await L.upsert('sku_version_state', { id: idOf('skuv', code, 'v' + x.version_no), code, sku_id: skuId, version_no: x.version_no, state: x.state || null, is_current: x.id === b.sku.current_version_id,
          pricing_model: full ? v.pricing_model || null : null, pricing: full ? v.pricing || null : null,
          size_mm: full ? { w: v.width_mm ?? null, d: v.depth_mm ?? null, h: v.height_mm ?? null } : null, submitted_at: (full ? v.submitted_at : x.submitted_at) || null,
          published_at: x.published_at || null, src_ref: `${SKU_CREATOR_URL}/api/skus/${b.sku.id}#v${x.version_no}` })
        versions++
      }
      const seen = {}
      const evRows = (v.evidence || []).map((e) => { const k = e.field_path || '?', n = (seen[k] = (seen[k] || 0) + 1)
        return { id: idOf('skuev', code, 'v' + v.version_no, k, n > 1 ? n : null), code, sku_id: skuId, version_no: v.version_no ?? null, field_path: k, value: e.value === undefined ? null : e.value,
          method: e.method || null, confidence: e.confidence || null, reference: e.reference_id ? refs.get(e.reference_id) || null : null, locator: e.locator || null, quote: e.quote || null,
          confirmed_by: e.confirmed_by || null, confirmed_at: e.confirmed_at || null, src_ref: `${SKU_CREATOR_URL}/api/skus/${b.sku.id}#evidence` } })
      // the evidence of the latest version only: a citation the SKU no longer has goes
      const keep = new Set(evRows.map((r) => r.id)), gone = (await L.db.query('select id from sku_evidence where code = $1', [code])).rows.map((r) => r.id).filter((id) => !keep.has(id))
      if (gone.length) await L.db.query('delete from sku_evidence where id = any($1)', [gone])
      for (const r of evRows) await L.upsert('sku_evidence', r)
      evidence += evRows.length
      for (const e of b.events || []) {
        await L.upsert('sku_review_event', { id: idOf('skurev', e.id), code, sku_id: skuId, version_no: e.version_no ?? null, action: e.action, actor: e.actor || null, comment: e.comment || null,
          at: e.created_at, src_ref: `${SKU_CREATOR_URL}/api/skus/${b.sku.id}#events` })
        events++
      }
    }
    if (failed) await L.issue('warn', `${failed} SKU bundle(s) did not read from SKU Creator`)
    return `${skus.length} SKUs, ${versions} versions, ${evidence} evidence rows, ${events} approval events, ${(releases || []).length} releases, rate card ${cardId}`
  },
}
