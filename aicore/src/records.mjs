// The records every app (and later the single design engine) exchanges, built from AICore's tables:
//   briefRecord(db, customer code)       → aicore.brief.v1   (contracts/brief.v1.schema.json)
//   designRecord(db, design_version id)  → aicore.design.v1  (contracts/design.v1.schema.json)
const one = async (db, sql, args) => (await db.query(sql, args)).rows[0] || null
const all = async (db, sql, args) => (await db.query(sql, args)).rows
const day = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : v || null)
const ts = (v) => (v instanceof Date ? v.toISOString() : v || null)
const n = (v) => (v === null || v === undefined ? null : Number(v))
const mmv = (v) => (v === null || v === undefined ? null : Number(v))

export async function briefRecord(db, code) {
  const c = await one(db, `select * from customer where lower(code) = lower($1) or id = $1`, [code])
  if (!c) throw new Error(`No customer ${code}`)
  const b = await one(db, `select * from brief where customer_id = $1`, [c.id])
  if (!b) throw new Error(`${c.code} has no brief yet`)
  const caps = await all(db, `select id, captured_by, captured_at, meeting_ref, src_system from brief_capture where customer_id = $1 order by captured_at nulls first, id`, [c.id])
  return {
    schema: 'aicore.brief.v1', id: b.id, customer: { code: c.code, kind: c.kind }, home_id: b.home_id,
    budget: { inr: n(b.budget_inr), said: b.budget_said }, household: b.household, dates: { move_in: day(b.move_in), keys: day(b.keys_date) }, situation: b.situation,
    look: { words: b.style_words || [], styles: b.styles, finish: b.finish, counter: b.counter, liked: b.liked || [], disliked: b.disliked || [], avoid: b.avoid || [] },
    needs: { must_haves: b.must_haves || [], wants: b.wants || [] }, grade: b.grade, decor: b.decor, persona_mix: b.persona_mix, sections: b.sections, scope: b.scope,
    provenance: b.provenance, captures: caps.map((x) => ({ id: x.id, by: x.captured_by, at: ts(x.captured_at), meeting: x.meeting_ref, system: x.src_system })), updated_at: ts(b.updated_at),
  }
}

export async function designRecord(db, dvId) {
  const v = await one(db, `select dv.*, d.home_id, d.option_code, d.option_name, d.plan_id, d.plan_version, d.library from design_version dv join design d on d.id = dv.design_id where dv.id = $1`, [dvId])
  if (!v) throw new Error(`No design version ${dvId}`)
  const h = await one(db, `select h.*, c.code as customer_code from home h left join customer c on c.id = h.customer_id where h.id = $1`, [v.home_id])
  const brief = h && h.customer_id ? await one(db, `select id from brief where customer_id = $1`, [h.customer_id]) : null
  const pv = v.plan_id ? await one(db, `select id, version from plan_version where plan_id = $1 and version = $2`, [v.plan_id, v.plan_version]) : null
  const planRooms = pv ? (await all(db, `select label, rtype, x_mm, y_mm, w_mm, h_mm from plan_room where plan_version_id = $1 order by idx`, [pv.id])).map((r) => ({ ...r, x_mm: mmv(r.x_mm), y_mm: mmv(r.y_mm), w_mm: mmv(r.w_mm), h_mm: mmv(r.h_mm) })) : []
  const units = await all(db, `select u.*, s.code as sku_code, sh.name as shade, sh.hex, sh.surface, coalesce(sh.is_white, false) or u.finish_key in ('white','acrylic') as is_white
    from design_unit u left join sku s on s.id = u.sku_id left join style_shade sh on sh.style_id = u.style_id and sh.place = u.style_place where u.design_version_id = $1 order by u.seq`, [dvId])
  const pieces = await all(db, `select p.*, s.code as sku_code from design_piece p left join sku s on s.id = p.sku_id where p.design_version_id = $1 order by p.seq`, [dvId])
  const decor = await all(db, `select * from design_room where design_version_id = $1 order by idx nulls last, room_label`, [dvId])
  const quote = await one(db, `select id from quote where design_version_id = $1 order by quoted_at desc nulls last limit 1`, [dvId])
  const labels = [...new Set([...decor.map((r) => r.room_label), ...units.map((u) => u.room_label || '(no room)'), ...pieces.map((p) => p.room_label || '(no room)')])]
  const rooms = labels.map((label) => {
    const d = decor.find((r) => r.room_label === label) || {}
    return { label, rtype: d.rtype || (planRooms.find((r) => r.label === label) || {}).rtype || null, services: d.services || null, accent: d.accent || null, hl_paint: d.hl_paint || null, glass_panel: d.glass_panel || null, ceiling_sku: d.ceiling_sku || null,
      units: units.filter((u) => (u.room_label || '(no room)') === label).map((u) => ({ seq: u.seq, uid: u.uid || null, kind: u.unit_kind, sku_code: u.sku_code || null, module_id: u.module_id, label: u.label,
        x_mm: mmv(u.x_mm), y_mm: mmv(u.y_mm), rot_deg: n(u.rot_deg), w_mm: mmv(u.w_mm), d_mm: mmv(u.d_mm), h_mm: mmv(u.h_mm), qty: u.qty, grade: u.grade,
        finish: { key: u.finish_key, style_id: u.style_id, place: u.style_place, shade: u.shade || null, hex: u.hex || null, surface: u.surface || null, is_white: !!u.is_white },
        made_to_measure: u.made || null, mount_mm: u.mount_mm != null ? mmv(u.mount_mm) : null, internals: u.internals || null, price_inr: n(u.price_inr) })),
      pieces: pieces.filter((p) => (p.room_label || '(no room)') === label).map((p) => ({ seq: p.seq, item_id: p.item_id, sku_code: p.sku_code || null, accepted: p.accepted, is_prop: !!p.is_prop,
        x_mm: mmv(p.x_mm), y_mm: mmv(p.y_mm), rot_deg: n(p.rot_deg) })) }
  })
  return {
    schema: 'aicore.design.v1', id: v.id,
    home: { id: v.home_id, code: h ? h.code : null, customer_code: h ? h.customer_code : null, city: h ? h.city : null, bhk: h ? h.bhk : null },
    option: { code: v.option_code, name: v.option_name }, version: { kind: v.kind, no: v.version_no, homebook_version: v.homebook_version, saved_at: ts(v.saved_at) },
    catalogue: v.catalogue, release_no: v.release_no ?? null, brief_id: brief ? brief.id : null,
    // the design's own rooms (its plan as saved with it, each with its decor), else the library plan version's
    plan: { id: v.plan_id || null, version: pv ? pv.version : null, rooms: decor.some((r) => r.w_mm != null)
      ? decor.map((r) => ({ idx: r.idx, rid: r.rid || null, label: r.room_label, rtype: r.rtype, role: r.role || null, group: r.grp || null, x_mm: mmv(r.x_mm), y_mm: mmv(r.y_mm), w_mm: mmv(r.w_mm), h_mm: mmv(r.h_mm), services: r.services || null, accent: r.accent || null, hl_paint: r.hl_paint || null, glass_panel: r.glass_panel || null, ceiling_sku: r.ceiling_sku || null }))
      : planRooms, openings: v.plan_openings || [] },
    levers: { grade: v.grade, finish: v.finish, kitchen_style: v.kitchen_style, styles: v.styles, budget_inr: n(v.budget_inr),
      budget_strictness: v.params && v.params.budgetStrictness != null ? Number(v.params.budgetStrictness) : null,   // how hard the budget was held when it was designed (the discounts follow it)
      brief_styles: v.params && v.params.briefStyles != null ? v.params.briefStyles : null },   // the brief's styles the design was styled to: the canvas restyles it only when the brief has changed since
    rooms, totals: { list_inr: n(v.list_inr), payable_inr: n(v.payable_inr), units: units.reduce((a, u) => a + (u.qty || 1), 0), pieces: pieces.filter((p) => p.accepted && !p.is_prop).length },
    quote_id: quote ? quote.id : null, source: { system: v.src_system, ref: v.src_ref },
    held: v.params && v.params.held ? v.params.held : null,   // the quotation lock holding this working design ({ version, at, budget }), else null
  }
}
