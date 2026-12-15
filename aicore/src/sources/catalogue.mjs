// The catalogue SpaceCraft runs on: SKU Creator's release export, SpaceCraft Alterego/prototype-3/data/hl_catalogue.js.
// Each release is kept: catalogue_release, sku (by code), sku_release (the SKU in that release), style, style_shade.
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { PROTOS } from '../db.mjs'
import { idOf, hash } from '../load.mjs'

export const CATALOGUE_FILE = process.env.AICORE_CATALOGUE || path.join(PROTOS, 'SpaceCraft Alterego/prototype-3/data/hl_catalogue.js')

export function readCatalogue(file = CATALOGUE_FILE) {
  const ctx = { window: {} }; vm.createContext(ctx)
  vm.runInContext(readFileSync(file, 'utf8'), ctx, { filename: file })
  return ctx.window.HL_CATALOGUE
}

// the no-white rule SpaceCraft follows (prototype-3/js/kitchen_styles.js isWhite), so AICore can answer it too
const WHITE_NAME = /\bwhite(wash)?\b(?!-veined)/i
const nearWhite = (hex) => { const n = parseInt(String(hex || '').slice(1), 16); return !isNaN(n) && (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 2.55 >= 93 }
const PLACES = { kitchen: ['base', 'wall', 'loft', 'tall', 'accent', 'counter'], wardrobe: ['shutter', 'second', 'insert', 'loft', 'accent', 'profile'], tv: ['base', 'wall', 'tall', 'accent', 'insert', 'profile'] }
const roomOf = (s) => s.room || (/^ws_/.test(s.id) ? 'wardrobe' : /^ts_/.test(s.id) ? 'tv' : 'kitchen')
export const shadesOf = (s) => (PLACES[roomOf(s)] || []).filter((p) => s[p] && s[p].hex).map((p) => [p, s[p]])
export const isWhiteStyle = (s) => WHITE_NAME.test(s.name || '') || shadesOf(s).some(([p, c]) => p !== 'profile' && (WHITE_NAME.test(c.name || '') || nearWhite(c.hex)))
export const isMatteStyle = (s) => shadesOf(s).every(([p, c]) => p === 'counter' || p === 'profile' || (!c.gloss && !/high-gloss|acrylic/i.test(c.finish || '')))

const strip = (o) => { if (!o || typeof o !== 'object') return o; const { icon, glb, model, ...rest } = o; return rest }   // pictures and 3D models stay in SKU Creator

export default {
  system: 'sku-creator',
  async run(L) {
    if (!existsSync(CATALOGUE_FILE)) { await L.issue('error', `No catalogue export at ${CATALOGUE_FILE}`); return 'no export found' }
    const C = readCatalogue()
    const tenant = 'homelane', no = C.release && C.release.id
    if (!no) { await L.issue('error', 'The export has no release number'); return 'no release' }
    const rel = idOf('release', no), ref = path.relative(PROTOS, CATALOGUE_FILE)
    const { items, retired, props, furniture, surfaces, appliances, kitchen_styles, wardrobe_styles, tv_styles, ...head } = C
    await L.upsert('catalogue_release', { id: rel, tenant_id: tenant, no, released_at: C.release.at || null, item_count: C.release.count || null,
      pricing_policy: C.pricing_policy || null, src_ref: `${ref}#release`, raw: head })

    const groups = [['unit', items], ['unit', retired], ['furniture', furniture], ['prop', props], ['surface', surfaces], ['appliance', appliances]]
    let n = 0
    for (const [kind, list] of groups) for (const it of list || []) {
      if (!it.code) { await L.issue('warn', `A ${kind} with no code (${it.id || it.name}) was skipped`, ref); continue }
      const skuId = idOf('sku', it.code), retiredNow = !!(it.discontinued || it.retired_reason || list === retired || it.live === false)
      const prev = (await L.db.query('select first_release from sku where id = $1', [skuId])).rows[0]
      await L.upsert('sku', { id: skuId, tenant_id: tenant, code: it.code, kind, name: it.name || it.code, room: it.room || it.zone || null,
        grp: it.group || it.category || null, role: it.role || it.prop || null, module_id: it.id || null, sku_creator_id: it.sku_id || null,
        status: retiredNow ? 'retired' : 'live', first_release: Math.min(prev && prev.first_release || no, no), last_release: no,
        src_ref: `${ref}#${it.id || it.code}`, raw: { code: it.code, kind, id: it.id, sku_id: it.sku_id } })
      await L.upsert('sku_release', { id: idOf('skurel', no, it.code), release_id: rel, sku_id: skuId, version_id: it.version_id || null, name: it.name || null,
        w_mm: it.w_mm ?? null, d_mm: it.d_mm ?? null, h_mm: it.h_mm ?? null, mount_mm: it.mount_mm ?? null,
        price_inr: it.price ?? it.rate_per_sqft ?? null, price_basis: it.price_basis || (it.rate_per_sqft ? 'per sq ft' : null),
        sizes: it.sizes || null, finishes: it.finishes || null, cost: it.cost || null, price_check: it.price_check || null, materials: it.materials || null,
        retired: retiredNow, src_ref: `${ref}#${it.id || it.code}`, raw: strip(it) }, { immutable: true })
      n++
    }

    let s = 0
    for (const st of [...(kitchen_styles || []), ...(wardrobe_styles || []), ...(tv_styles || [])]) {
      const room = roomOf(st)
      const was = await L.upsert('style', { id: st.id, tenant_id: tenant, code: st.code || st.id, room, name: st.name, description: st.description || null,
        moods: st.moods || [], is_white: isWhiteStyle(st), is_matte: isMatteStyle(st), source: st.source || null, last_release: no,
        src_ref: `${ref}#${st.id}`, raw: st })
      s++
      if (was === 'unchanged') { L.stat('style_shade', 'unchanged', shadesOf(st).length); continue }
      const shades = shadesOf(st).map(([place, c]) => ({ id: idOf('shade', st.id, place), style_id: st.id, place, shade_code: c.code || null, name: c.name || null,
        hex: c.hex || null, surface: c.finish || (c.stone ? 'stone' : null), gloss: c.gloss ?? null, code_pending: c.code_pending ?? null,
        is_white: place !== 'profile' && (WHITE_NAME.test(c.name || '') || nearWhite(c.hex)),
        src_ref: `${ref}#${st.id}.${place}`, src_hash: hash(c) }))
      await L.replaceChildren('style_shade', 'style_id', st.id, shades)
    }
    return `release ${no}: ${n} SKUs, ${s} styles`
  },
}
