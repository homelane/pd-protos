// SpaceCraft's confirmed floor plans: v3's library (SpaceCraft Alterego/spacecraft-plans) and v4's
// (prototype-4/.data/library/spacecraft-plans). Each plan, every version it kept, its rooms and openings (feet → mm),
// and what it learned per room. The traced drawing's image stays in SpaceCraft.
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { PROTOS } from '../db.mjs'
import { idOf, hash } from '../load.mjs'

const SC = path.join(PROTOS, 'SpaceCraft Alterego')
export const LIBRARIES = [
  { system: 'spacecraft-v3', tag: 'v3', root: process.env.AICORE_SC3_LIBRARY || SC },
  { system: 'spacecraft-v4', tag: 'v4', root: process.env.AICORE_SC4_LIBRARY || path.join(SC, 'prototype-4/.data/library') },
]
export const mm = (ft) => (ft === null || ft === undefined || ft === '' || isNaN(Number(ft)) ? null : Math.round(Number(ft) * 30480) / 100)   // to a hundredth of a mm
export const planId = (tag, key) => idOf('plan', tag, key)

export function readJsonDir(dir) {
  if (!existsSync(dir)) return []
  return readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => {
    try { return { file: path.join(dir, f), rec: JSON.parse(readFileSync(path.join(dir, f), 'utf8')) } } catch (e) { return { file: path.join(dir, f), error: e.message } }
  })
}

export function roomRows(versionId, tag, key, version, plan) {
  return (plan.rooms || []).map((r, idx) => ({ id: idOf('room', tag, key, version, idx), plan_version_id: versionId, idx, rid: r.rid || null, label: r.label || `Room ${idx + 1}`, rtype: r.rtype || null,
    role: r.role || null, grp: r.group || null, x_mm: mm(r.x), y_mm: mm(r.y), w_mm: mm(r.w), h_mm: mm(r.h),
    area_sqft: r.w && r.h ? Math.round(r.w * r.h * 10) / 10 : null, services: r.services || null, src_hash: null,
    raw: { ...r, services: undefined } }))
}
export function openingRows(versionId, tag, key, version, plan) {
  return (plan.openings || []).map((o, idx) => ({ id: idOf('opening', tag, key, version, idx), plan_version_id: versionId, idx, room_idx: Number.isInteger(o.room) ? o.room : null,
    type: o.type || null, side: o.side || null, offset_mm: mm(o.off), width_mm: mm(o.w), sill_mm: mm(o.sill), head_mm: mm(o.head),
    flags: { slide: o.slide || undefined, open: o.open || undefined, passage: o.passage || undefined, hinge: o.hinge || undefined, swing: o.swing || undefined, leaf: o.leaf || undefined, dh: o.dh || undefined } }))
}

export default {
  system: 'spacecraft-v3',
  async run(L) {
    let plans = 0, versions = 0, lessons = 0
    for (const lib of LIBRARIES) {
      const dir = path.join(lib.root, 'spacecraft-plans')
      for (const { file, rec, error } of readJsonDir(dir)) {
        const ref = path.relative(PROTOS, file)
        if (error || !rec || !rec.id) { await L.issue('warn', `Plan file not read: ${error || 'no id'}`, ref); continue }
        const key = rec.id, pid = planId(lib.tag, key)
        const { trace, plan, versions: older, learned, summary, history, ...head } = rec
        const traceMeta = trace ? { fileName: trace.fileName || null, pxPerFt: trace.pxPerFt || null, walls: (trace.walls || []).length } : null
        await L.upsert('floor_plan', { src_system: lib.system, id: pid, tenant_id: 'homelane', library: lib.system, plan_key: key, name: rec.name || null, bhk: rec.bhk || null,
          society: rec.society || null, city: rec.city || null, sqft: rec.sqft ?? null, source: rec.source || null, template_id: rec.templateId || null,
          fingerprint: (rec.fp || trace && trace.fp || {}).sha || null, current_version: rec.version ?? null, src_ref: ref, raw: { ...head, trace: traceMeta, homes: rec.homes || [] } })
        await L.ref('plan', pid, lib.system, 'plan_id', key)
        plans++
        const all = [...(older || []).map((v) => ({ version: v.version, at: v.at, sig: v.sig, plan: { rooms: v.rooms, openings: v.openings } }))]
        if (rec.version != null && !all.some((v) => v.version === rec.version)) all.push({ version: rec.version, at: rec.at, sig: rec.sig, plan: plan || {} })
        for (const v of all) {
          const vid = idOf('planv', lib.tag, key, v.version)
          const was = await L.upsert('plan_version', { src_system: lib.system, id: vid, plan_id: pid, version: v.version, at: v.at || null, sig: v.sig || null,
            room_count: (v.plan.rooms || []).length, src_ref: `${ref}#v${v.version}`, src_hash: null }, { immutable: true })
          if (was === 'inserted') {
            await L.replaceChildren('plan_room', 'plan_version_id', vid, roomRows(vid, lib.tag, key, v.version, v.plan).map((r) => ({ ...r, src_system: lib.system, src_ref: `${ref}#v${v.version}.room${r.idx}` })))
            await L.replaceChildren('plan_opening', 'plan_version_id', vid, openingRows(vid, lib.tag, key, v.version, v.plan).map((o) => ({ ...o, src_system: lib.system, src_ref: `${ref}#v${v.version}.opening${o.idx}`, src_hash: null })))
          }
          versions++
        }
        const labels = Object.keys(learned || {})
        for (const label of labels) {
          const l = learned[label] || {}
          await L.upsert('plan_lesson', { src_system: lib.system, id: `${idOf('lesson', lib.tag, key, label)}:${hash(label).slice(0, 6)}`, plan_id: pid,   // labels can differ only in punctuation (Bedroom 2, Bedroom-2)
            room_label: label, learned_at: l.at || null,
            from_home: l.home || null, flags: l.flags || null, unit_count: (l.units || []).length, units: l.units || [], skus: l.skus || [], src_ref: `${ref}#learned.${label}` })
          lessons++
        }
        // a lesson the plan no longer holds (reset after a test, or cleared) goes from AICore too
        const gone = await L.db.query(`delete from plan_lesson where plan_id = $1 and not (room_label = any($2::text[])) returning id`, [pid, labels])
        if (gone.rows.length) L.stat('plan_lesson', 'updated', gone.rows.length).notes.add('lessons the plan no longer holds removed')
      }
    }
    return `${plans} plans, ${versions} versions, ${lessons} lessons`
  },
}
