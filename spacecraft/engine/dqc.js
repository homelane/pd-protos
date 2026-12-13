// HomeLane's design quality checks (the DQC sheet, "DQC Rule - Priority & Message", 2023) that SpaceCraft holds, each as
// it applies to SpaceCraft's canvas, run in the canvas's own context on the design laid: (rule) => { ok, found }. The
// factory's papers are read from the BOM and cut list SpaceCraft makes of it (js/cutlist.js), the 3D's rules from the 3D's
// own functions. engine/cases.mjs runs them on the design cases (prototype-3/docs/22_design_cases.md, case 10). Read-only.
(rule => {
  const SIDE = { 0: 'T', 180: 'B', 270: 'L', 90: 'R' }, sideOf = n => SIDE[((Math.round(n.rotation()) % 360) + 360) % 360]
  const all = layer.find('.modular'), D = n => MODULES[n.getAttr('modType')] || {}, H = n => D(n).hl || {}
  const role = n => H(n).role || '', code = n => H(n).code || n.getAttr('modType')
  const rl = n => roomOf(n) ? roomOf(n).getAttr('roomLabel') : '?', at = n => code(n) + ' in ' + rl(n), mm = v => Math.round(v * 304.8)
  const W = n => n.getAttr('wft') || D(n).wFt || 0, along = n => ((sideOf(n) === 'T' || sideOf(n) === 'B') ? n.x() : n.y()) / FT
  const perp = n => ((sideOf(n) === 'T' || sideOf(n) === 'B') ? n.y() : n.x()) / FT, span = n => [along(n) - W(n) / 2, along(n) + W(n) / 2]
  const bot = n => D(n).mountFt || 0, band = n => [bot(n), bot(n) + (n.getAttr('hft') || D(n).heightFt || 0)], dep = n => n.getAttr('dft') || D(n).depthFt || 0
  const ov = (a, b) => Math.min(a[1], b[1]) - Math.max(a[0], b[0])
  const run = (a, b) => a !== b && roomOf(a) && roomOf(a) === roomOf(b) && sideOf(a) === sideOf(b) && Math.abs(perp(a) - perp(b)) < 1.6
  const isPanel = n => /Panel$|^wallPanel|^tvPanel|^tvWallPanel|^flutedPanel|^wallTrim|^dado/.test(role(n)) || H(n).group === 'Wall panelling'
  // (a kitchen loft is the wall unit's box at loft height since 7 Dec 2026: js/kitchen_kit.js HL_KITCHEN_LOFT_BOX)
  const isLoft = n => (/^loft|Loft$/.test(role(n)) && !D(n).closureOf) || !!(window.HL_KITCHEN_LOFT_BOX && HL_KITCHEN_LOFT_BOX(n))
  const solid = n => (D(n).d2 === 'hl' || D(n).d2 === 'hlfill') && !D(n).closureOf && !isPanel(n)
  const done = (bad, n, say) => ({ ok: !bad.length && n > 0, found: bad.length ? `${bad.length} of ${n}: ${[...new Set(bad)].slice(0, 5).join('; ')}` : n ? say : 'nothing to check here' })
  let bom = null; const B = () => bom || (bom = SCBom.compute(SCHomes.snapshot()))
  const nodeOf = u => u.uid ? all.find(g => g.getAttr('uid') === u.uid) : null
  const parts = (u, part) => B().panels.filter(p => p.unit === u.id && p.part === part)
  const R = {
    // 1 exposed panel: every side the 3D shows (an open end: js/hl_catalogue.js openEnds) is a visible side panel in the
    // cut list, in the fronts' shade, and no other
    1: () => { const bad = []; let n = 0, ends = 0
      B().units.filter(u => parts(u, 'Side').length || parts(u, 'Pelmet front').length).forEach(u => { const g = nodeOf(u); if (!g) return; n++
        const e = HL_OPEN_ENDS(g), want = (e.lo ? 1 : 0) + (e.hi ? 1 : 0), got = parts(u, 'Visible side panel').concat(parts(u, 'Pelmet end')).reduce((t, p) => t + p.qty, 0); ends += want
        if (want !== got) bad.push(`${u.code} in ${u.room}: ${want} open end${want === 1 ? '' : 's'} in 3D, ${got} visible side panel${got === 1 ? '' : 's'} in the cut list`) })
      return done(bad, n, `${n} units, ${ends} open ends, each a visible side panel in the cut list`) },
    // 24 skirting: a standing wardrobe has its skirting board in the cut list, its whole width; a room with units on legs
    // has its PVC skirting in the BOM
    24: () => { const bad = []; let n = 0
      B().units.filter(u => u.group === 'Wardrobe' && u.mount < 50 && parts(u, 'Side').length).forEach(u => { n++
        const L = parts(u, 'Skirting').reduce((t, p) => t + p.L * p.qty, 0); if (L < u.w - 2) bad.push(`${u.code} in ${u.room}: ${u.w} mm wide, ${L} mm of skirting`) })
      const rooms = [...new Set(B().units.filter(u => /^(Base|Tall)$/.test(u.group)).map(u => u.room))]
      rooms.forEach(r => { n++; if (!B().bought.some(b => b.code === 'hardware.skirting_m' && b.room === r)) bad.push(`${r}: units on legs, no PVC skirting`) })
      return done(bad, n, `${n} wardrobes and kitchens, each with its skirting`) },
    // 22 skirting against the zone: a room's PVC skirting runs the whole width of the units on legs and the floor fillers
    // between them, and back to the wall round a kitchen unit's open end (14 Nov 2026)
    22: () => { const bad = [], rooms = new Map()
      const ret = g => D(g).d2 === 'hl' && /^(Base|Tall)$/.test(H(g).group) && /^(k|gola)/.test(role(g)) && window.HL_OPEN_ENDS ? (e => (e.lo ? 1 : 0) + (e.hi ? 1 : 0))(HL_OPEN_ENDS(g)) * mm(g.getAttr('dft') || D(g).depthFt) : 0
      all.filter(g => roomOf(g) && bot(g) < 0.5 && ((D(g).d2 === 'hl' && (/^(Base|Tall)$/.test(H(g).group) || (H(g).bom || []).some(l => l[4] === 'hardware.skirting_m')))
        || (D(g).d2 === 'hlfill' && /^(k|gola)\w*Filler$/.test(role(g)) && !/Wall/.test(role(g)))))
        .forEach(g => rooms.set(rl(g), (rooms.get(rl(g)) || 0) + mm(W(g)) + ret(g)))
      rooms.forEach((w, r) => { const s = B().bought.filter(b => b.code === 'hardware.skirting_m' && b.room === r).reduce((t, b) => t + b.qty * 1000, 0)
        if (Math.abs(s - w) > 60) bad.push(`${r}: ${w} mm of units on legs and fillers, ${Math.round(s)} mm of skirting`) })
      return done(bad, rooms.size, `${rooms.size} rooms, the skirting their units' and fillers' whole width`) },
    // 5 filler height: a kitchen's base filler stands on the plinth of the units beside it, its top not over theirs
    5: () => { const bad = []; let n = 0
      all.filter(f => /^(kFiller|golaFiller)$/.test(role(f))).forEach(f => {
        const u = all.filter(g => D(g).d2 === 'hl' && H(g).plinth_mm && run(f, g) && Math.abs(-ov(span(f), span(g))) < 0.1 && ov(band(f), band(g)) > 0.2)[0]; if (!u) return; n++
        const b = mm(bot(f)), t = mm(band(f)[1]), p = H(u).plinth_mm, top = mm(band(u)[1])
        if (Math.abs(b - p) > 3 || t > top + 3) bad.push(`${at(f)} ${b}..${t} mm beside ${code(u)} on ${p} mm, its top at ${top}`) })
      return done(bad, n, `${n} kitchen fillers, each on the plinth beside it`) },
    // 17 and 23 skirting heights: a room's units on legs set at one plinth, its skirting at that height (the factory's papers)
    17: () => { const bad = [], rooms = new Map()
      B().units.filter(u => /^(Base|Tall)$/.test(u.group) && (u.legs || u.plinth)).forEach(u => { const s = rooms.get(u.room) || new Set(); s.add(u.legs || u.plinth); rooms.set(u.room, s) })
      rooms.forEach((s, r) => { const sk = B().bought.find(b => b.code === 'hardware.skirting_m' && b.room === r), h = sk ? +((sk.item.match(/(\d+) mm/) || [])[1]) : null
        if (s.size > 1) bad.push(`${r}: legs set at ${[...s].join(' and ')} mm`); else if (sk && h !== [...s][0]) bad.push(`${r}: legs at ${[...s][0]} mm under a ${h} mm skirting`) })
      return done(bad, rooms.size, `${rooms.size} rooms, their units on one plinth and the skirting at it`) },
    // 12 internals: a wardrobe's internals as the quote prices them (none for one whose module holds its own), and the
    // cut list orders those and no others
    12: () => { const bad = [], rooms = new Map()
      all.filter(g => window.HL_IS_WARDROBE && HL_IS_WARDROBE(D(g))).forEach(g => rooms.set(rl(g), (rooms.get(rl(g)) || 0) + HL_INTERNAL_LINES(g).length))
      rooms.forEach((want, r) => { const got = B().order.filter(o => o.section === 'Wardrobe internals' && o.room === r).length
        if (want !== got) bad.push(`${r}: ${want} internals in the quote, ${got} in the order`) })
      return done(bad, rooms.size, `${rooms.size} rooms with wardrobes, the order's internals the quote's`) },
    // 32 wall panels: none over a window or door, or over another panel
    32: () => { const bad = [], ps = all.filter(isPanel)
      ps.forEach(p => { const s = sideOf(p), r = roomOf(p); if (!r) return
        ;(r.openings || []).forEach(o => { if (o.getAttr('side') !== s) return
          const c = o.getAttr('off') / FT, w = (o.getAttr('wpx') || 0) / FT / 2, door = o.getAttr('openType') !== 'window', st = ((s === 'T' || s === 'B') ? r.x() : r.y()) / FT
          const sill = door ? 0 : (o.getAttr('sill') != null ? o.getAttr('sill') : 3), top = door ? (o.getAttr('dh') || 7) : (o.getAttr('head') || 7)
          if (ov(span(p), [st + c - w, st + c + w]) > 0.05 && ov(band(p), [sill, top]) > 0.05) bad.push(`${at(p)} over a ${door ? 'door' : 'window'} by ${mm(ov(span(p), [st + c - w, st + c + w]))} mm`) })
        ps.forEach(q => { if (q === p || !run(p, q) || all.indexOf(q) < all.indexOf(p)) return
          if (ov(span(p), span(q)) > 0.05 && ov(band(p), band(q)) > 0.05) bad.push(`${at(p)} over ${code(q)} by ${mm(ov(span(p), span(q)))} mm`) }) })
      return done(bad, ps.length, `${ps.length} wall panels, none over another or an opening`) },
    // 3 overlapping modules: no two units (fillers apart, the sheet's warning) in one another's space
    3: () => { const bad = [], us = all.filter(g => solid(g) && D(g).d2 === 'hl')
      const box = n => { const t = sideOf(n) === 'L' || sideOf(n) === 'R', w = t ? dep(n) : W(n), h = t ? W(n) : dep(n); return { x: n.x() / FT - w / 2, y: n.y() / FT - h / 2, w, h } }
      us.forEach((a, i) => us.slice(i + 1).forEach(b => { if (roomOf(a) !== roomOf(b)) return; const p = box(a), q = box(b)
        const ox = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x), oy = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y)
        if (ox > 0.01 && oy > 0.01 && ov(band(a), band(b)) > 0.03) bad.push(`${at(a)} with ${code(b)}, ${mm(ox)} x ${mm(oy)} mm`) }))
      return done(bad, us.length, `${us.length} units, none in another's space`) },
    // 16 loft top filler: on the frame top of the lofts under it, its ends on their joints or side panels
    16: () => { const bad = [], ltf = all.filter(g => role(g) === 'loftTopFiller')
      ltf.forEach(t => { const lofts = all.filter(g => isLoft(g) && run(t, g) && ov(span(t), span(g)) > 0.05)
        if (!lofts.length) return bad.push(`${at(t)} over no loft`)
        const off = lofts.filter(g => Math.abs(mm(bot(t)) - (mm(band(g)[1]) - 100)) > 3)
        if (off.length) bad.push(`${at(t)} from ${mm(bot(t))} mm over a loft whose frame tops at ${mm(band(off[0])[1]) - 100}`)
        const edges = all.filter(g => run(t, g) && (isLoft(g) || /^loftSide/.test(role(g)))).flatMap(span)
        span(t).forEach(e => { if (!edges.some(x => Math.abs(mm(x - e)) <= 3)) bad.push(`${at(t)} ends ${mm(e - span(lofts[0])[0])} mm into a loft, off its joints`) }) })
      return done(bad, ltf.length, `${ltf.length} loft top fillers, each on its lofts' frame top and joints`) },
    // 38 loft line: a kitchen's tall units and wall units top out on one line, and every loft over them sits on it
    // (SKU Creator's rule sc.kitchen.top-line, release 59: 2110 mm handle, 2130 Gola)
    38: () => { const bad = []; let n = 0
      layer.find('.room').filter(r => r.getAttr('rtype') === 'kitchen').forEach(r => {
        const own = all.filter(g => roomOf(g) === r && D(g).d2 === 'hl' && !D(g).closureOf), gola = own.some(g => /^gola/.test(role(g)))
        const TL = window.HL_TOP_LINE || null, line = TL ? (gola ? TL.gola : TL.handle) : null
        const tops = own.filter(g => H(g).group === 'Tall' || (H(g).group === 'Wall' && role(g) !== 'kMicro' && !isLoft(g))), lofts = own.filter(isLoft)
        if (!tops.length) return; n++
        const want = line || Math.max(...tops.map(g => mm(band(g)[1])))
        tops.filter(g => Math.abs(mm(band(g)[1]) - want) > 3).forEach(g => bad.push(`${at(g)} tops at ${mm(band(g)[1])} mm, the line ${want}`))
        // (a loft over the chimney comes down to its hood, its top on the line: PD, 22 Nov 2026, one front at the loft's depth over the duct)
        const hood = g => { const b = g.getClientRect({ relativeTo: layer }); return all.some(c => roomOf(c) === r && D(c).d2 === 'chimney' && Math.abs(mm(band(c)[1]) - mm(bot(g))) <= 10 && (q => q.x < b.x + b.width - 1 && q.x + q.width > b.x + 1 && q.y < b.y + b.height - 1 && q.y + q.height > b.y + 1)(c.getClientRect({ relativeTo: layer }))) }
        lofts.filter(g => Math.abs(mm(bot(g)) - want) > 3 && !hood(g)).forEach(g => bad.push(`${at(g)} sits at ${mm(bot(g))} mm, the line ${want}`)) })
      return done(bad, n, `${n} kitchen${n === 1 ? '' : 's'}: tall units, wall units and lofts on one line`) },
    // a Gola kitchen's slim tall pull-out is the Gola one (GOLA-T1SPOJC, release 59), never the handle line's beside it
    'gola-slim': () => { const bad = []; let n = 0
      layer.find('.room').filter(r => r.getAttr('rtype') === 'kitchen').forEach(r => {
        const own = all.filter(g => roomOf(g) === r && D(g).d2 === 'hl'); if (!own.some(g => /^gola/.test(role(g)))) return; n++
        own.filter(g => role(g) === 'kTallPullout').forEach(g => bad.push(`${at(g)}: the handle line's pull-out in a Gola kitchen`)) })
      return done(bad, n, `${n} Gola kitchen${n === 1 ? '' : 's'}, no handle-line pull-out`) },
    // a wardrobe whose style sets a priced glass or mirror insert in it carries it in its price, and the order cuts each pane
    // (PD, 6 Nov 2026: "mirrors and glass should be priced absolutely")
    inserts: () => { const bad = []; let n = 0
      // the doors that take one, as the 3D picks them (js/kitchen_styles.js); a canvas without it: every wardrobe in such a style
      const of = window.SC_INSERTS_OF || (g => { const f = FINISHES[g.getAttr('finish')], s = f && f.style && (HL_CATALOGUE.wardrobe_styles || []).find(x => x.id === f.style)
        return f && f.role === 'shutter' && D(g).d2 === 'hl' && s && s.insert && s.insert.rate ? { name: s.insert.name, n: 1 } : null })
      all.filter(g => of(g)).forEach(g => { n++; const x = g.getAttr('inserts'), want = of(g)
        if (!x || !(x.price > 0)) return bad.push(`${at(g)}: its ${want.name} insert is not priced`)
        const u = B().units.find(v => v.uid && v.uid === g.getAttr('uid')), panes = u ? B().panels.filter(p => p.unit === u.id && /^Insert, /.test(p.part)).reduce((t, p) => t + p.qty, 0) : 0
        if (panes !== want.n) bad.push(`${at(g)}: ${want.n} insert pane${want.n === 1 ? '' : 's'}, ${panes} in the order`) })
      return done(bad, n, `${n} wardrobes with priced inserts, each pane in the order`) },
  }
  return R[rule] ? R[rule]() : { ok: false, found: 'no check for DQC rule ' + rule }
})
