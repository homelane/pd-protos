/* The release gate's design check: what a first design must be, read off SpaceCraft's canvas as it stands. Plain browser
   JavaScript with no imports, so the same code runs headless in the design engine (tools/release/designs.mjs evaluates it
   in the canvas's own context) and in a real browser tab (tools/release/browser.mjs injects it). Read-only: it moves
   nothing, saves nothing.

   Each rule stands for a bug that passed every app's own tests and was found by clicking through a home (PD, 21 Oct 2026):
     priced          every unit has a price
     in-a-room       every unit and piece stands in a room
     living-sofa     a living room is furnished with a sofa (one was deleted by the way-in rule in a premium layout)
     living-tv       ... and a TV, on a unit or on the wall
     tv-faces-sofa   the TV is in front of the sofa, and faces it
     tv-panel-wall   a TV back panel is on the TV's wall, behind it (one stood on another wall)
     way-in, door-swing, walkway   nothing SpaceCraft itself says it left in the way for the designer to move by hand
     sc:<rule>       SpaceCraft's own design check (SCCheck, the rule register): its must-haves fail, its good-to-haves warn
     loft-edge, loft-gap, loft-joint, loft-line, counter-gap   fillers and runs end to end (PD's photos, 21 Oct 2026): lofts over
                     the units under them, their joints on the units' joints and shutter lines, one top and bottom line, no
                     stray side panel, the counter on units end to end (details at the section below)
     bedroom-bed     every bedroom has its bed, once
     wardrobe-loft   every wardrobe has its loft
     no-white        no unit in a white style (no white in briefs, PD 15 Oct 2026)
     overlap         no two floor units stand in each other
     piece-model     every piece placed has a 3D model to draw (a sofa and coffee table were missing in 3D)
   Returns { facts, problems: [{ rule, room, what, level }] }: level 'warn' is reported and does not fail. */
(function (root) {
  function releaseCheck(opts) {
    opts = opts || {};
    const W = root, FTpx = typeof FT !== 'undefined' ? FT : 26;
    const problems = [], facts = { rooms: {}, units: 0, pieces: 0 };
    const add = (rule, room, what) => problems.push({ rule, room: room || null, what });
    const label = (r) => (r && r.getAttr('roomLabel')) || 'a room';
    const rtype = (r) => (r && r.getAttr('rtype')) || '';
    const defOf = (g) => (typeof MODULES !== 'undefined' ? MODULES : {})[g.getAttr('modType')] || {};
    const role = (g) => ((defOf(g).hl || {}).role) || '';
    const meta = (n) => (typeof SKU_META !== 'undefined' ? SKU_META : {})[n.getAttr('skuId')] || {};
    const pname = (n) => ((typeof SKUS !== 'undefined' && SKUS[n.getAttr('skuId')]) || {}).name || meta(n).n || n.getAttr('skuId');
    const rooms = layer.find('.room');
    const notes = ((W.SpaceRules && SpaceRules.notes && SpaceRules.notes()) || []).map(String);
    const mods = layer.find('.modular'), skus = layer.find('.sku');
    facts.units = mods.length; facts.pieces = skus.length;
    const inRoom = (r, list) => list.filter((n) => roomOf(n) === r);
    const centre = (n) => { const b = boxOf(n); return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
    // which way a piece or unit faces, from its rotation: its back is on this side (view3d.js BACK), it faces away from it
    const FACE = { 0: [0, 1], 180: [0, -1], 270: [1, 0], 90: [-1, 0] };
    const facing = (n) => FACE[((Math.round(n.rotation() / 90) * 90) % 360 + 360) % 360] || [0, 1];
    const isSofa = (n) => { const m = meta(n), h = m.hl || {}, id = n.getAttr('skuId') || '';
      if (/pouf|ottoman|stool|bench/i.test(m.n || pname(n))) return false;
      return /sofa/i.test(h.role || '') || /furniture\.sofa/i.test(h.category || '') || /^(w_sofa|hlf_sofa)/.test(id) || (m.c === 'Seating' && /\bsofa|sectional|couch\b/i.test(m.n || pname(n))); };
    const isTvPiece = (n) => { const id = n.getAttr('skuId') || '', m = meta(n); return m.c === 'TV' || /(^|-)TV(-|$)/.test((m.hl || {}).code || '') || /^tv$|_tv_|^hlf_tv/.test(id); };
    const TV_UNIT = /^tv|livingBase|livingTop|tvBase|tvConsole|tvHanging|tvFloat|tvComposite/;
    const isTvUnit = (g) => TV_UNIT.test(role(g)) && !/Panel$/.test(role(g));
    const isTvPanel = (g) => (W.HL_IS_TV_PANEL ? HL_IS_TV_PANEL(defOf(g)) : /^tv(Back|Wall)?Panel$/.test(role(g)));
    const isBed = (n) => (W.isBedSku ? isBedSku(n.getAttr('skuId')) : /bed/i.test(n.getAttr('skuId') || ''));
    const isWardrobe = (g) => (W.HL_IS_WARDROBE ? HL_IS_WARDROBE(defOf(g)) : false);
    const isLoft = (g) => /Loft$|^wardrobeLoft$/.test(role(g)) || /loft/i.test(defOf(g).n || '');
    // a wardrobe that takes a loft over it: not a dresser, a loft box, or one made with its loft (MOD-WRD-HL18, 2700 mm)
    const takesLoft = (g) => isWardrobe(g) && /^wardrobe/.test(role(g)) && !/Lofted$/.test(role(g)) && (defOf(g).heightFt || 0) * 304.8 <= 2300
    const sqft = (r) => (r.width() * r.height()) / (FTpx * FTpx);

    // ---- priced, in a room
    mods.forEach((g) => { const p = Number(g.getAttr('price')); if (!(p > 0)) add('priced', label(roomOf(g)), `${(defOf(g).hl || {}).code || g.getAttr('modType')} has no price (${g.getAttr('price')})`); });
    mods.forEach((g) => { if (!roomOf(g)) add('in-a-room', null, `unit ${(defOf(g).hl || {}).code || g.getAttr('modType')} stands outside every room`); });
    // a piece hung on a wall (a wall light) stands in the wall's thickness: it is in a room when it touches one
    const touches = (n) => { const b = boxOf(n), e = FTpx * 0.6; return rooms.some((r) => b.x < r.x() + r.width() + e && b.x + b.w > r.x() - e && b.y < r.y() + r.height() + e && b.y + b.h > r.y() - e) }
    skus.forEach((n) => { if (!n.getAttr('prop') && !roomOf(n) && !touches(n)) add('in-a-room', null, `${pname(n)} stands outside every room`); });

    // ---- living areas: a sofa, a TV, facing each other; a TV panel behind the TV. A living area is the living rooms that
    //      touch (a plan draws an open living and dining as two or three rooms: the sofa in one, the TV across in another)
    const living = rooms.filter((r) => rtype(r) === 'living' && sqft(r) >= 20)
    const near = (a, b) => { const e = FTpx * 1.2; return a.x() < b.x() + b.width() + e && b.x() < a.x() + a.width() + e && a.y() < b.y() + b.height() + e && b.y() < a.y() + a.height() + e }
    const areas = []
    living.forEach((r) => { const hit = areas.filter((A) => A.some((x) => near(x, r))); const merged = [r].concat(...hit); hit.forEach((A) => areas.splice(areas.indexOf(A), 1)); areas.push(merged) })
    areas.forEach((A) => {
      const L = A.map(label).filter((x, i, a) => a.indexOf(x) === i).join(' + '), inA = (n) => A.includes(roomOf(n))
      const sofas = skus.filter((n) => inA(n) && isSofa(n)), tvs = skus.filter((n) => inA(n) && !n.getAttr('prop') && isTvPiece(n)), tvUnits = mods.filter((g) => inA(g) && isTvUnit(g))
      facts.rooms[L] = Object.assign(facts.rooms[L] || {}, { type: 'living', sofas: sofas.length, tvs: tvs.length, tvUnits: tvUnits.length })
      // a living area the design furnished for sitting (a TV, a lounge chair, a coffee table) must have its sofa;
      // a dining set alone is a dining room
      const sitting = skus.some((n) => inA(n) && (isTvPiece(n) || (meta(n).c === 'Seating' && !/dining/i.test(pname(n))) || /coffee/i.test(n.getAttr('skuId') + ' ' + pname(n)))) || tvUnits.length
      if (sitting && !sofas.length) add('living-sofa', L, 'furnished for sitting with no sofa')
      // no TV where SpaceCraft says it had no free place for one (a compact home's sitting area) is a warning; with no word why, a failure
      // and a sitting zone the rules size for no TV (SPACE_RULES.sitting: an XS zone takes none) needs none
      const why = notes.find((t) => /\bTV\b[^:]*: no free place for it/.test(t))
      const zone = (notes.map((t) => t.match(/^Sitting area [\d.]+ sq ft \((\w+)\)/)).find(Boolean) || [])[1]
      const row = zone && ((W.SPACE_RULES || {}).sitting || []).find((x) => x.size === zone)
      if (sofas.length && !tvs.length && !tvUnits.length && !(row && row.tv === false)) why ? problems.push({ rule: 'living-tv', level: 'warn', room: L, what: `a sofa with no TV: ${why}` }) : add('living-tv', L, 'a sofa with no TV, on a unit or on the wall')
      if (!sofas.length || !(tvs.length || tvUnits.length)) return
      // the main sofa (the biggest) and the TV nearest in front of it
      const s = sofas.reduce((a, b) => (boxOf(b).w * boxOf(b).h > boxOf(a).w * boxOf(a).h ? b : a)), cs = centre(s), f = facing(s)
      const look = (tv) => { const ct = centre(tv), v = [ct.x - cs.x, ct.y - cs.y], len = Math.hypot(v[0], v[1]) || 1, ft = tv.getAttr('modType') ? ({ T: [0, 1], B: [0, -1], L: [1, 0], R: [-1, 0] })[modSide(tv)] : facing(tv)
        return { tv, ahead: (f[0] * v[0] + f[1] * v[1]) / len, back: -(ft[0] * v[0] + ft[1] * v[1]) / len, len } }
      const seen = (tvs.length ? tvs : tvUnits).map(look).sort((a, b) => b.ahead - a.ahead || a.len - b.len)[0]
      facts.rooms[L].tvAhead = Math.round(seen.ahead * 100) / 100; facts.rooms[L].tvFacing = Math.round(seen.back * 100) / 100
      if (seen.ahead < 0.5) add('tv-faces-sofa', L, `the TV is not in front of the ${pname(s)} (it is ${seen.ahead < 0 ? 'behind' : 'beside'} it)`)
      else if (seen.back < 0.5) add('tv-faces-sofa', L, `the TV faces away from the ${pname(s)}`)
      const host = seen.tv, side = host.getAttr('modType') ? modSide(host) : ({ 0: 'T', 180: 'B', 270: 'L', 90: 'R' })[((Math.round(host.rotation() / 90) * 90) % 360 + 360) % 360], hb = boxOf(host)
      mods.filter((g) => roomOf(g) === roomOf(host) && isTvPanel(g)).forEach((p) => { const pb = boxOf(p), H = side === 'T' || side === 'B'
        const overlap = H ? Math.min(pb.x + pb.w, hb.x + hb.w) - Math.max(pb.x, hb.x) : Math.min(pb.y + pb.h, hb.y + hb.h) - Math.max(pb.y, hb.y)
        if (modSide(p) !== side) add('tv-panel-wall', L, `the TV panel ${(defOf(p).hl || {}).code || ''} is on wall ${modSide(p)}, the TV on wall ${side}`)
        else if (overlap <= 0) add('tv-panel-wall', L, `the TV panel ${(defOf(p).hl || {}).code || ''} is on the TV's wall but not behind it`) })
    })

    // ---- bedrooms: one bed each (a room too small for any bed is the plan's to fix: SpaceCraft says so; a warning)
    rooms.filter((r) => rtype(r) === 'bed').forEach((r) => {
      const L = label(r), beds = inRoom(r, skus).filter(isBed), wr = inRoom(r, mods).filter(isWardrobe), small = Math.min(r.width(), r.height()) / FTpx < 7
      facts.rooms[L] = Object.assign(facts.rooms[L] || {}, { type: 'bed', beds: beds.length, wardrobes: wr.length, sqft: Math.round(sqft(r)) })
      if (!beds.length) small ? problems.push({ rule: 'bedroom-bed', level: 'warn', room: L, what: `a bedroom of ${(r.width() / FTpx).toFixed(1)} x ${(r.height() / FTpx).toFixed(1)} ft, too small for a bed: check the room's type on the plan` }) : add('bedroom-bed', L, 'no bed')
      if (beds.length > 1) add('bedroom-bed', L, `${beds.length} beds: ${beds.map(pname).join(', ')}`)
    })
    rooms.filter((r) => rtype(r) === 'bed' || rtype(r) === 'dress').forEach((r) => {
      const L = label(r), all = inRoom(r, mods), lofts = all.filter(isLoft)
      all.filter(takesLoft).forEach((g) => { const b = boxOf(g), s = modSide(g), H = s === 'T' || s === 'B'
        // the lofts over it together (a wide wardrobe takes its loft in pieces on its door lines: a 2367 mm slider three of 783)
        const covered = lofts.filter((l) => modSide(l) === s).reduce((t, l) => { const lb = boxOf(l); return t + Math.max(0, H ? Math.min(lb.x + lb.w, b.x + b.w) - Math.max(lb.x, b.x) : Math.min(lb.y + lb.h, b.y + b.h) - Math.max(lb.y, b.y)) }, 0) > (H ? b.w : b.h) * 0.5
        if (!covered) add('wardrobe-loft', L, `wardrobe ${(defOf(g).hl || {}).code || ''} has no loft over it`) })
    })

    // ---- fillers and runs, end to end (PD, 21 Oct 2026: a wardrobe's loft and filler not matching its shutters; a kitchen's
    //      base with a gap in the corner and at one end; lofts and wall units out of line around the chimney "because of the
    //      need to plug in certain fillers. If fillers are being plugged in, it must be end-to-end"). Wall by wall, in mm:
    //        loft-edge    the lofts start and end where the units under them do (a wardrobe, the wall units, a tall unit)
    //        loft-gap     no hole in the row of lofts over those units
    //        loft-joint   a loft's joints (its side panels included) stand over a joint or a shutter line of the unit
    //                     under it, and every joint between the units under it has a loft joint over it
    //        loft-line    the lofts on a wall share one top and one bottom line; so do the wall units and the wardrobes
    //        counter-gap  the counter has base units (or a filler, or the corner unit of the next wall) under it end to end
    //      A piece of the next wall that reaches into a wall's strip (its corner unit, its corner loft) counts for that wall
    {
      const MM = 304.8 / FTpx, tol = 25
      // its doors, as SpaceCraft counts them (hl_catalogue.js doorsOf: N from NDR, a leading ND or "N Door" in its name),
      // else its shutters (NS in its code: HW-2S, LF-SPO-2S; B1SPO is one)
      const shutters = (code, name) => { const c = String(code || ''), m = c.match(/(\d)DR\b/) || c.match(/^(\d)D/) || String(name || '').match(/(\d)\s*Door/i) || c.match(/(\d)S(?![A-Za-z])/); return m ? Math.max(1, Number(m[1])) : 1 }
      const info = (g) => { const d = defOf(g), h = d.hl || {}, r = roomOf(g); if (!r) return null
        const s = modSide(g), b = boxOf(g), Hz = s === 'T' || s === 'B', mount = Number(g.getAttr('mount')) > 0 ? Number(g.getAttr('mount')) : (d.mountFt || 0), hft = Number(g.getAttr('hft')) || d.heightFt || 0
        return { g, r, s, Hz, b, code: h.code || g.getAttr('modType'), role: h.role || d.d2 || '', d2: d.d2, a: ((Hz ? b.x - r.x() : b.y - r.y()) * MM), e: ((Hz ? b.x + b.w - r.x() : b.y + b.h - r.y()) * MM), z0: mount * 304.8, z1: (mount + hft) * 304.8, dep: (Hz ? b.h : b.w) * MM } }
      const all = mods.map(info).filter(Boolean)
      // (loft1, loft2: a handle kitchen's lofts)
      const isLoftRow = (x) => /^loft(Push|Tall|Side|\d)|Loft$|^wardrobeLoft$/.test(x.role) && !/TopFiller|^loftBase/.test(x.role) && x.z0 >= 1700
      const isSidePanel = (x) => /^loftSide/.test(x.role)
      const isWardRow = (x) => (W.HL_IS_WARDROBE && HL_IS_WARDROBE(defOf(x.g)) && !/loftBox/.test(x.role)) || /^(wardrobeFiller|slidingFiller)$/.test(x.role)
      const isTall = (x) => x.z0 < 100 && x.z1 >= 1800 && x.d2 === 'hl' && !/Panel|panel|Fill/.test(x.role)
      const isWallRow = (x) => (x.z0 >= 1000 && x.z0 < 1950 && x.z1 > x.z0 && !isLoftRow(x) && !/curtain|Panel$|panel/i.test(x.role) && x.d2 !== 'hlcurtain') || /^loftBase/.test(x.role) || isTall(x)
      // a base unit, or a filler in the base row, on its plinth (it stands for its width under the counter: 7 Nov 2026, a
      // 32 mm Gola filler at 130 mm, laid between a corner unit and a sink made to 580 on 5 mm steps, read as a 16 mm hole)
      const isBaseRow = (x) => (x.z0 < 60 || (x.d2 === 'hlfill' && x.z0 <= 160)) && x.z1 >= 600 && x.z1 <= 1000 && (x.d2 === 'hl' || x.d2 === 'hlfill') && !/hlslab|counter/i.test(x.role)
      const isCounter = (x) => /hlslab/.test(x.role) || /^hlCounter/.test(x.code)
      // the pieces of a wall, and the pieces of the room's other walls that reach into its strip (depth d), along it
      const onWall = (r, s, pick, d) => { const R = { x: r.x(), y: r.y(), w: r.width(), h: r.height() }, D = d / MM, Hz = s === 'T' || s === 'B'
        const strip = s === 'T' ? { x: R.x, y: R.y, w: R.w, h: D } : s === 'B' ? { x: R.x, y: R.y + R.h - D, w: R.w, h: D } : s === 'L' ? { x: R.x, y: R.y, w: D, h: R.h } : { x: R.x + R.w - D, y: R.y, w: D, h: R.h }
        const meets = (b) => Math.min(b.x + b.w, strip.x + strip.w) - Math.max(b.x, strip.x) > 1 && Math.min(b.y + b.h, strip.y + strip.h) - Math.max(b.y, strip.y) > 1
        return all.filter((x) => x.r === r && pick(x) && (x.s === s || meets(x.b))).map((x) => x.s === s ? Object.assign({ own: true }, x) : Object.assign({}, x, { own: false, a: (Hz ? x.b.x - R.x : x.b.y - R.y) * MM, e: (Hz ? x.b.x + x.b.w - R.x : x.b.y + x.b.h - R.y) * MM })).sort((p, q) => p.a - q.a) }
      // joints and gaps along a row: pieces on the same stretch (a chimney under its box) are one; neighbours that touch or
      // overlap by a board's thickness meet at a joint; more than 15 mm apart is a gap
      const onWallPieces = (r, s, pieces, d) => { const R = { x: r.x(), y: r.y(), w: r.width(), h: r.height() }, D = d / MM, Hz = s === 'T' || s === 'B'
        const strip = s === 'T' ? { x: R.x, y: R.y, w: R.w, h: D } : s === 'B' ? { x: R.x, y: R.y + R.h - D, w: R.w, h: D } : s === 'L' ? { x: R.x, y: R.y, w: D, h: R.h } : { x: R.x + R.w - D, y: R.y, w: D, h: R.h }
        return pieces.filter((x) => Math.min(x.b.x + x.b.w, strip.x + strip.w) - Math.max(x.b.x, strip.x) > 1 && Math.min(x.b.y + x.b.h, strip.y + strip.h) - Math.max(x.b.y, strip.y) > 1)
          .map((x) => Object.assign({}, x, { a: (Hz ? x.b.x - R.x : x.b.y - R.y) * MM, e: (Hz ? x.b.x + x.b.w - R.x : x.b.y + x.b.h - R.y) * MM })) }
      const warnOf = (rule, room, what) => problems.push({ rule, level: 'warn', room, what })
      const joints = (row) => { const out = [], gaps = []; let cur = null
        for (const q of row) {
          if (!cur) { cur = { a: q.a, e: q.e, own: q.own, last: q }; continue }
          if (q.a < cur.e - tol) { cur.e = Math.max(cur.e, q.e); cur.own = cur.own && q.own; cur.last = q.e >= cur.last.e ? q : cur.last; continue }
          if (q.a - cur.e > 15) gaps.push([cur.e, q.a]); else if (cur.own && q.own && !/Corner/.test(cur.last.role + q.role)) out.push((cur.e + q.a) / 2)
          cur = { a: q.a, e: q.e, own: q.own, last: q } }
        return { joints: out, gaps } }
      // a fridge stands for a unit under the lofts (a loft over the fridge is right)
      const fridges = (r) => skus.filter((n) => roomOf(n) === r && /fridge|refrigerator/i.test(pname(n) + ' ' + (((meta(n).hl || {}).role) || ''))).map((n) => { const b = boxOf(n); return { b, r, role: 'fridge', code: pname(n), d2: 'fridge', z0: 0, z1: 1800, own: false } })
      const span = (row) => [Math.min(...row.map((x) => x.a)), Math.max(...row.map((x) => x.e))]
      const mm = (v) => Math.round(v)
      const pair = (r, s, lowPick, kind) => {
        const own = all.filter((x) => x.r === r && x.s === s), lowOwn = own.filter(lowPick), upOwn = own.filter(isLoftRow)
        if (!lowOwn.length || !upOwn.length) return
        const dep = Math.max(...lowOwn.map((x) => x.dep))
        const low = onWall(r, s, lowPick, dep).concat(kind === 'wall units' ? onWallPieces(r, s, fridges(r), dep) : []).sort((p, q) => p.a - q.a)
        const up = onWall(r, s, isLoftRow, Math.max(...upOwn.map((x) => x.dep)))
        const L = `${label(r)}, wall ${s}`, [la, le] = span(low), [ua, ue] = span(up)
        // a loft short of the units by a filler's width or so is a fault; by more, a loft left out (the budget takes lofts
        // out): a warning for PD. Lofts past the units are a fault
        const short = Math.max(ua - la, le - ue), over = Math.max(la - ua, ue - le)
        if (over > tol) add('loft-edge', L, `the lofts run ${mm(ua)}..${mm(ue)} mm, past the ${kind} under them (${mm(la)}..${mm(le)} mm)`)
        else if (short > tol) (short <= 300 ? add : warnOf)('loft-edge', L, `the lofts run ${mm(ua)}..${mm(ue)} mm, short of the ${kind} under them (${mm(la)}..${mm(le)} mm)`)
        const J = joints(up), lowJ = joints(low)
        // a hole in the lofts counts where units stand under it (over a window there are none): a filler-sized one is a
        // fault, a wider one a loft left out
        const under = (p, q) => low.reduce((n, x) => n + Math.max(0, Math.min(q, x.e) - Math.max(p, x.a)), 0)
        for (const [p, q] of J.gaps) if (p > la + tol && q < le - tol && under(p, q) > (q - p) / 2) (q - p <= 300 ? add : warnOf)('loft-gap', L, `a ${mm(q - p)} mm gap in the lofts at ${mm(p)}..${mm(q)} mm, over the ${kind}`)
        // a loft side panel stands at the end of a loft: one with no loft beside it is left over
        upOwn.filter(isSidePanel).forEach((x) => { if (!upOwn.some((y) => !isSidePanel(y) && Math.min(y.e, x.e + 30) - Math.max(y.a, x.a - 30) > 0)) add('loft-edge', L, `the loft side panel ${x.code} at ${mm(x.a)}..${mm(x.e)} mm stands with no loft beside it`) })
        // where a loft may break: a joint or a shutter line of the unit under it. Judged over this wall's own units only
        const inside = (xs, j) => xs.find((x) => !/Corner/.test(x.role) && j > x.a + tol && j < x.e - tol)
        const lines = (x) => { const n = /Corner/.test(x.role) ? 1 : shutters(x.code, defOf(x.g).n); return Array.from({ length: n - 1 }, (_, k) => x.a + (x.e - x.a) * (k + 1) / n) }
        // at an open end the side panel stands inside the loft over the end unit, the loft's shutters stopping short of it
        // (Loft CID): the joint at its inner face is the panel's own. A filler laid under it there instead had no side, and
        // the loft stood out past the wardrobe (PD, 4 Nov 2026). At a wall the panel stands over the filler, and is judged
        const panelEnds = upOwn.filter(isSidePanel).filter((x) => Math.abs(x.a - la) <= tol || Math.abs(x.e - le) <= tol)
          .filter((x) => lowOwn.some((u) => !/Fill/.test(u.role) && u.a <= x.a + tol && u.e >= x.e - tol)).map((x) => Math.abs(x.a - la) <= tol ? x.e : x.a)
        const off = J.joints.filter((j) => !panelEnds.some((p) => Math.abs(p - j) <= tol)).map((j) => [j, inside(lowOwn, j)]).filter(([j, x]) => x && !lines(x).some((l) => Math.abs(l - j) <= tol))
        if (off.length) add('loft-joint', L, `${off.map(([j, x]) => `a loft joint at ${mm(j)} mm stands over the middle of ${x.code} (${mm(x.a)}..${mm(x.e)})`).join('; ')}`)
        // a tall unit's loft runs on over the narrow tall pull-out beside it (PD, 22 Nov 2026, Meridian Park F2: the 150 mm
        // pull-out beside the oven tower stood open to the ceiling; js/rules_complete.js kitchenLofts): that joint is right
        const narrowTall = (j) => { const l = low.find((x) => Math.abs(x.e - j) <= tol), r = low.find((x) => Math.abs(x.a - j) <= tol)
          return !!(l && r && isTall(l) && isTall(r) && Math.min(l.e - l.a, r.e - r.a) <= 300) }
        // the loft over the chimney runs on over the wall fillers beside it, so the loft row has no hole over them (PD, 22 Nov
        // 2026; js/rules_complete.js chimneyLofts): a joint between the chimney and a filler, or two fillers, under it is right
        const hoodOrFill = (x) => !!x && (x.d2 === 'chimney' || /Fill/.test(x.role))
        const chimFill = (j) => { const l = low.filter((x) => Math.abs(x.e - j) <= tol), r = low.filter((x) => Math.abs(x.a - j) <= tol)
          return l.length > 0 && r.length > 0 && l.every(hoodOrFill) && r.every(hoodOrFill) && l.concat(r).some((x) => /Fill/.test(x.role)) }
        const bare = lowJ.joints.filter((j) => !narrowTall(j) && !chimFill(j)).map((j) => [j, inside(upOwn, j)]).filter(([, x]) => x)
        if (bare.length) add('loft-joint', L, `${bare.map(([j, x]) => `the ${kind} meet at ${mm(j)} mm under the middle of ${x.code} (${mm(x.a)}..${mm(x.e)})`).join('; ')}`)
        const line = (xs, what) => { if (xs.length < 2) return; const t = xs.map((x) => mm(x.z1)), b = xs.map((x) => mm(x.z0)), dt = Math.max(...t) - Math.min(...t), db = Math.max(...b) - Math.min(...b)
          if (dt > 5 || db > 5) add('loft-line', L, `the ${what} on this wall are not in one line: ${dt > 5 ? `tops at ${[...new Set(t)].join(', ')} mm` : ''}${dt > 5 && db > 5 ? ', ' : ''}${db > 5 ? `bottoms at ${[...new Set(b)].join(', ')} mm` : ''}`) }
        // (a loft over the chimney comes down to its hood, its top on the line: PD, 22 Nov 2026, as engine/dqc.js holds it)
        const overHood = (x) => own.some((c) => c.d2 === 'chimney' && Math.abs(c.z1 - x.z0) <= 10 && c.a < x.e - tol && c.e > x.a + tol)
        line(upOwn.filter((x) => !isSidePanel(x) && !overHood(x)), 'lofts')
        line(lowOwn.filter((x) => !isTall(x) && !/^loftBase|chimney|Fill/i.test(x.role + ' ' + x.d2) && x.d2 === 'hl'), kind)
      }
      rooms.forEach((r) => { const t = rtype(r); ['T', 'B', 'L', 'R'].forEach((s) => {
        if (t === 'kitchen') {
          pair(r, s, isWallRow, 'wall units')
          // the counter over base units end to end (a filler stands for its width; the next wall's corner unit counts)
          const own = all.filter((x) => x.r === r && x.s === s), counter = own.filter(isCounter), base = own.filter(isBaseRow)
          if (!counter.length) return
          const row = onWall(r, s, isBaseRow, Math.max(...counter.map((x) => x.dep), 500))
          // each counter on its own (a wall may carry two, with the fridge or a door between them: 13 Dec 2026, Type B3)
          for (const ct of counter) { const ca = ct.a, ce = ct.e, cover = []
          row.forEach((x) => { const last = cover[cover.length - 1]; if (last && x.a <= last[1] + 15) last[1] = Math.max(last[1], x.e); else cover.push([x.a, x.e]) })
          // at a wall, a gap of more than 15 mm under the counter wants a filler (SpaceCraft's own rule: 25 mm or more takes
          // one); at a free end the counter overhangs, up to 50 mm; inside the run, more than 15 mm is a hole
          const Lw = ((s === 'T' || s === 'B') ? r.width() : r.height()) * MM, atWall = (v) => v < 60 || v > Lw - 60
          const fMin = ((W.KITCHEN_RULES || {}).fillerMinMm || 25) - 1   // narrower than the smallest filler: scribed, not filled
          const holes = []; let at = ca
          for (const [p, q] of cover) { if (q < ca || p > ce) continue; if (p - at > (at === ca ? (atWall(ca) ? fMin : 50) : 15)) holes.push([at, Math.min(p, ce), at === ca]); at = Math.max(at, q) }
          if (ce - at > (atWall(ce) ? fMin : 50)) holes.push([at, ce, true])
          for (const [p, q, end] of holes) add('counter-gap', `${label(r)}, wall ${s}`, `the counter runs ${mm(ca)}..${mm(ce)} mm with no unit under it at ${mm(p)}..${mm(q)} mm (${mm(q - p)} mm${end ? (atWall(end === true && p === ca ? ca : ce) ? ', at the wall: a filler wanted' : ', past the last unit') : ''})${base.length ? '' : '; no base units on this wall'}`) }
        } else if (t === 'bed' || t === 'dress') pair(r, s, isWardRow, 'wardrobes')
      }) })
    }

    // ---- SpaceCraft's own design check (js/design_check.js SCCheck over the rule register js/rules.js, 21 Oct 2026): its
    //      must-haves fail, its good-to-haves are warnings. The piece ids it names (f104, m43) are left out of the words
    if (W.SCCheck && typeof SCCheck.run === 'function') {
      try {
        const r = SCCheck.run() || {}
        facts.scCheck = { must: r.must || 0, good: r.good || 0 }
        ;(r.issues || []).forEach((i) => { const what = `${i.title}: ${String(i.what || '').replace(/\s*\([fmr]\d+\)/g, '').replace(/\(([fmr]\d+), /g, '(')}`
          if (i.kind === 'must-have') add(`sc:${i.rule}`, i.where, what); else problems.push({ rule: `sc:${i.rule}`, level: 'warn', room: i.where || null, what }) })
      } catch (e) { add('sc-check', null, `SpaceCraft's design check stopped: ${e && e.message}`) }
    }

    // ---- what SpaceCraft itself says it left for the designer to move by hand: a first design must not need it
    notes.forEach((t) => {
      if (/stands in the way in from the foyer: move it by hand/.test(t)) add('way-in', t.split(':')[0], t)
      // (a door's swing and the walkways are the rule register's own, below SCCheck, when SpaceCraft has it)
      else if (/is in a door's swing or a wardrobe's front: move it by hand/.test(t)) { if (!W.SCCheck) add('door-swing', t.split(':')[0], t) }
      else if (/^No clear walkway to /.test(t)) { if (!W.SCCheck) add('walkway', null, t) }
      else if (/no free place for it in the room, left as a choice to add by hand/.test(t) && !/\bTV\b/.test(t)) problems.push({ rule: 'not-placed', level: 'warn', room: null, what: t })
    })

    // ---- no white
    if (W.SCStyles) mods.forEach((g) => { const f = String(g.getAttr('finish') || ''); if (!/^ks:/.test(f)) return; const st = SCStyles.get(f.split(':')[1]); if (st && SCStyles.isWhite(st)) add('no-white', label(roomOf(g)), `${(defOf(g).hl || {}).code || ''} in a white style (${st.name || f})`) })

    // ---- floor units standing in each other (base and tall units, wardrobes; not what hangs, sits on a counter or above)
    const floorUnit = (g) => { const d = defOf(g); return d.d2 === 'hl' && !(d.mountFt > 0.2) && !isLoft(g) && !/sink|hob|chimney|counter/i.test(d.d2 + ' ' + role(g)) && !/Panel$|panel|Fill(er)?$|Skirting|Trim/i.test(role(g)) && !(Number(g.getAttr('mount')) > 0) }
    const fl = mods.filter(floorUnit), seen = new Set()
    for (let i = 0; i < fl.length; i++) for (let j = i + 1; j < fl.length; j++) {
      const a = boxOf(fl[i]), b = boxOf(fl[j]), ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
      const area = ox > 0 && oy > 0 ? (ox * oy) / (FTpx * FTpx) : 0
      if (area > (opts.overlapSqft || 0.75)) { const k = [fl[i], fl[j]].map((g) => (defOf(g).hl || {}).code || g.getAttr('modType')).sort().join(' / ')
        if (!seen.has(k)) { seen.add(k); add('overlap', label(roomOf(fl[i])), `${k} stand in each other (${area.toFixed(1)} sq ft)`) } }
    }

    // ---- a model to draw in 3D for every piece placed (the browser checks the drawn scene itself)
    skus.forEach((n) => { const id = n.getAttr('skuId'), S = (typeof SKUS !== 'undefined' ? SKUS : {})[id]
      if (!S) add('piece-model', label(roomOf(n)), `${id} is placed but not in the catalogue`)
      else if (!S.proto && !S.lazy) add('piece-model', label(roomOf(n)), `${pname(n)} (${id}) has no 3D model`) })

    facts.models = [...new Set(skus.map((n) => ((typeof SKUS !== 'undefined' ? SKUS : {})[n.getAttr('skuId')] || {}).lazy).filter(Boolean))]
    return { facts, problems }
  }
  root.SC_RELEASE_CHECK = releaseCheck
})(typeof window !== 'undefined' ? window : globalThis)
