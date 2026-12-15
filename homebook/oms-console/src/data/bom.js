import { RATE_CARD, MODULE_TYPES } from './rates.js'
import { optimiseCut } from './optimise.js'
import { billFor, costLine, designTypeOf } from './bill.js'
import { SKU_COSTS } from './catalogue.js'
import { CATALOGUE_POLICY } from './hl-catalogue.js'

// The cut list and the margin, for one home. Every module is broken into the panels the factory cuts
// (sides, top, bottom, shelves, partitions, back, shutters, drawer fronts), the panels are nested onto
// 8 × 4 sheets material by material, and the sheets are counted: that is what the factory needs.
// What each unit costs us is its own (PD, 13 Oct 2026: a unit-level number for every unit), ex GST, made,
// delivered and fitted: what SpaceCraft sent with it; else its SKU's cost in the one catalogue (catalogue.js, from SKU Creator:
// its cut list at market rates, delivery and fitting at this rate card's assumed rates, as a cabinet or as
// a piece), at its size; else a counter top by its area; else Roster's own estimate from its panels, its
// stated hardware and its archetype. The home's cost is the sum of its units' (plus services, appliances
// and design). It is set against what the home sells for (the booked SpaceCraft quote, category by
// category, ex GST) for the gross margin, unit by unit and for the home, and against the band we hold
// (the margin policy, not in this public copy) for how much more discount the woodwork can take.

export const SHEET = { L: 2440, W: 1220 }
const KERF = 4,
  TRIM = 10,
  T18 = 18
const BOM_SQFT = (mm2) => mm2 / 92903
const ex = (n) => Math.round((n || 0) / (1 + RATE_CARD.gstPct))
const carcassKey = (u) =>
  /bwr|bwp|ply/i.test(`${u.carcass || ''} ${(u.materials || '').split(' · ')[0]}`)
    ? 'bwr_ply_18'
    : /clear/i.test(u.carcass || '')
      ? 'mdf_prelam_clear_18'
      : 'mdf_prelam_mr_18'
const frontKey = (u) => (/glass/i.test(u.label || '') ? 'glass_alu' : carcassKey(u) === 'bwr_ply_18' ? 'bwr_ply_18' : 'hdhmr_18')

// The modules of a home: SpaceCraft's design when one with sizes has arrived, else the bill's.
export function unitsOf(s) {
  const d = s.design
  if (d && d.rooms && d.rooms.some((r) => (r.modules || []).some((m) => m.w && m.h && m.d))) {
    let n = 0
    return {
      source: 'design',
      version: d.version,
      units: d.rooms.flatMap((r) =>
        (r.modules || [])
          .filter((m) => m.w && m.h && m.d)
          .map((m) => ({
            id: `${r.room.slice(0, 2).toUpperCase()}-${String(++n).padStart(2, '0')}`,
            room: r.room,
            type: designTypeOf(m),
            label: m.label,
            code: m.code || null,
            w: m.w,
            h: m.h,
            d: m.d,
            qty: m.qty || 1,
            materials: m.materials || '',
            carcass: /sink|vanity/i.test(m.label || '') ? 'bwp_ply' : 'mdf_prelam_mr',
            listPrice: m.price || null,
            // what SpaceCraft says it costs us (sends from 13 Oct 2026), and SpaceCraft's own id for a unit made to measure
            sent: m.cost && m.cost.full > 0 ? m.cost : null,
            module: m.module || null,
            // its own discount in SpaceCraft's quote (sends from 19 Oct 2026: the margin floor is held unit by unit)
            disc: typeof m.disc === 'number' ? m.disc : null,
          }))
      ),
    }
  }
  const bill = billFor(s)
  if (!bill) return { source: null, units: [] }
  return {
    source: 'bill',
    version: bill.designVersion,
    units: bill.lines
      .filter((l) => l.kind === 'module')
      .map((l) => ({
        id: l.id,
        room: l.room,
        type: l.type,
        label: l.label || (MODULE_TYPES[l.type] || {}).label,
        code: null,
        w: l.w,
        h: l.h,
        d: l.d,
        qty: l.qty || 1,
        carcass: l.carcass,
        finish: l.finish,
        handles: l.handles,
        accessories: l.accessories,
        listPrice: null,
      })),
  }
}

// What SpaceCraft states on a module: "Soft-close concealed hinge with plate x4, Bar handle 320 mm x3, …"
export function statedHardware(u) {
  const parts = (u.materials || '').split(' · ')
  if (parts.length < 3) return null
  const items = {}
  const add = (k, n) => (items[k] = (items[k] || 0) + n)
  for (const raw of parts.slice(2).join(', ').split(/,\s*/)) {
    const x = raw.trim()
    const q = +((x.match(/x(\d+)\s*$/) || [])[1] || 0)
    if (/hinge/i.test(x)) add('hinge', q || 2)
    else if (/telescopic|runner/i.test(x)) add('channel', q || 1)
    else if (/handleless channel, mid/i.test(x)) add('gola_mid_m', u.w / 1000)
    else if (/handleless/i.test(x)) add('gola_top_m', u.w / 1000)
    else if (/handle/i.test(x)) add(/320|bar handle 3/i.test(x) ? 'handle_bar' : 'handle_small', q || 1)
    else if (/gas strut|lift/i.test(x)) add('lift_up', q || 1)
    else if (/minifix/i.test(x)) add('minifix', q || RATE_CARD.stated.minifixPerModule)
    else if (/dowel/i.test(x)) add('dowel', q || 8)
    else if (/shelf support/i.test(x)) add('shelf_pin', q || 4)
    else if (/leg/i.test(x)) add('leg', q || 4)
    else if (/glass/i.test(x)) add('glass_sqft', BOM_SQFT(u.w * u.h))
  }
  if (/pull ?out/i.test(u.label || '')) add('pullout', 1)
  return items
}
const statedCost = (items, R = RATE_CARD) => {
  const P = R.stated
  const price = {
    hinge: P.hinge,
    channel: P.channel,
    handle_bar: P.handle_bar,
    handle_small: P.handle_small,
    lift_up: P.lift_up,
    pullout: P.pullout,
    gola_top_m: P.gola_top_per_m,
    gola_mid_m: P.gola_mid_per_m,
    minifix: P.minifix,
    dowel: P.dowel,
    shelf_pin: P.shelf_pin,
    leg: P.leg,
    glass_sqft: P.glass_per_sqft,
  }
  return Object.entries(items).reduce((a, [k, n]) => a + (price[k] || 0) * n, 0)
}

// How many shutters and drawer fronts: the label first ("2 Shutter", "3 Drawer", "-2S", "2 Door"), then the
// stated hinges and channels, then the archetype.
function frontsOf(u, hw) {
  const T = MODULE_TYPES[u.type] || MODULE_TYPES.kitchen_base
  const L = u.label || ''
  const num = (re) => {
    const m = L.match(re)
    return m ? +m[1] : null
  }
  let drawers =
    num(/(\d+)\s*drawer/i) ??
    (hw ? (hw.channel ? (/pencil|pencile/i.test(L) ? 1 : hw.channel) : 0) : u.type === 'kitchen_drawer' ? T.drawers || 3 : T.drawers || 0)
  let leaves = num(/(\d+)\s*(?:shutter|door)/i) ?? num(/-(\d)S\b/)
  if (leaves == null)
    leaves = hw
      ? hw.hinge
        ? Math.max(1, Math.round(hw.hinge / (u.h > 1800 ? 4 : u.h > 1000 ? 3 : 2)))
        : hw.lift_up
          ? 1
          : 0
      : T.hinges || T.lift
        ? u.w <= 600
          ? 1
          : u.w <= 1200
            ? 2
            : Math.ceil(u.w / 600)
        : 0
  if (/drawer/i.test(L) && !/shutter|door/i.test(L) && !(hw && hw.hinge)) leaves = 0
  return { leaves, drawers, sliding: u.type === 'wardrobe_sliding' || /sliding/i.test(L) }
}

// One module → its panels (mm). L is the long side.
export function panelsOf(u) {
  const T = MODULE_TYPES[u.type] || MODULE_TYPES.kitchen_base
  const C = carcassKey(u),
    F = frontKey(u)
  const hw = statedHardware(u)
  const out = []
  const add = (part, a, b, mat, edge, n = 1) => {
    if (n > 0 && a > 0 && b > 0) out.push({ part, L: Math.round(Math.max(a, b)), W: Math.round(Math.min(a, b)), mat, edge, n: n * u.qty })
  }
  if (u.type === 'wall_panel') {
    add('Panel', u.w, u.h, F === 'glass_alu' ? 'hdhmr_18' : F, 'front', 1)
    return out
  }
  const bays = u.w > 1200 ? Math.ceil(u.w / 900) : 1
  const bayW = (u.w - 2 * T18 - (bays - 1) * T18) / bays
  add('Side', u.h, u.d, C, 'carcass', 2)
  add('Top', u.w - 2 * T18, u.d, C, 'carcass', 1)
  add('Bottom', u.w - 2 * T18, u.d, C, 'carcass', 1)
  const shelves = hw
    ? Math.max(hw.shelf_pin ? Math.round(hw.shelf_pin / 4) : 0, /open/i.test(u.label || '') ? 1 : 0) || (T.shelves ? 1 : 0)
    : T.shelves || 0
  if (shelves) add('Shelf', bayW - 2, u.d - 20, C, 'carcass', shelves * bays)
  if (bays > 1) add('Partition', u.h - 2 * T18, u.d - 20, C, 'carcass', bays - 1)
  // the back goes in one piece per bay, and in two lengths when the unit is taller than a sheet
  const backRuns = u.h - 4 > SHEET.L - 2 * TRIM ? 2 : 1
  add('Back', u.w / bays - 4, (u.h - 4) / backRuns, 'back_6mm', null, bays * backRuns)
  const f = frontsOf(u, hw)
  if (f.sliding) {
    const doors = f.leaves || (u.w > 1800 ? 3 : 2)
    add('Sliding door', u.w / doors + 25, u.h - 20, F === 'glass_alu' ? 'hdhmr_18' : F, 'front', doors)
    return out
  }
  const drawerH = f.drawers ? (f.leaves ? 180 : u.h / f.drawers - 3) : 0
  if (f.drawers)
    add(
      'Drawer front',
      Math.min(u.w, 900) / (f.leaves || u.w <= 900 ? 1 : Math.ceil(u.w / 900)) - 3,
      drawerH,
      F === 'glass_alu' ? 'hdhmr_18' : F,
      'front',
      f.drawers
    )
  const leafH = f.leaves && f.drawers ? u.h - f.drawers * 183 : u.h
  if (f.leaves) add(hw && hw.lift_up && !hw.hinge ? 'Lift‑up shutter' : 'Shutter', u.w / f.leaves - 3, leafH - 3, F, 'front', f.leaves)
  return out
}

// Shelf nesting on 8 × 4 sheets with a kerf and a trim, best fit, either way round: a real count of
// sheets, close to what a panel saw's optimiser gets on simple cabinet parts.
export function nest(pieces) {
  const L0 = SHEET.L - 2 * TRIM,
    W0 = SHEET.W - 2 * TRIM
  const list = pieces
    .flatMap((p) => Array.from({ length: Math.round(p.n) }, () => ({ L: p.L, W: p.W })))
    .sort((a, b) => b.W - a.W || b.L - a.L)
  const sheets = []
  let oversize = 0
  for (const p of list) {
    if ((p.L > L0 || p.W > W0) && (p.W > L0 || p.L > W0)) {
      oversize++
      sheets.push({ shelves: [], used: W0, area: L0 * W0 })
      continue
    }
    // the shelf that wastes least height, taking the piece lengthwise or across
    let best = null
    for (const sh of sheets)
      for (const shelf of sh.shelves)
        for (const [a, b] of [
          [p.L, p.W],
          [p.W, p.L],
        ])
          if (b <= shelf.h && shelf.x + a <= L0) {
            const waste = shelf.h - b
            if (!best || waste < best.waste) best = { sh, shelf, a, b, waste }
          }
    if (best) {
      best.shelf.x += best.a + KERF
      best.sh.area += p.L * p.W
      continue
    }
    // else a new shelf, on the sheet with the least room left that still takes it
    const fits = sheets.filter((sh) => sh.used + p.W <= W0).sort((a, b) => b.used - a.used)[0]
    const sh = fits || (sheets.push({ shelves: [], used: 0, area: 0 }), sheets[sheets.length - 1])
    const lengthwise = p.L <= L0
    sh.shelves.push({ h: lengthwise ? p.W : p.L, x: (lengthwise ? p.L : p.W) + KERF })
    sh.used += (lengthwise ? p.W : p.L) + KERF
    sh.area += p.L * p.W
  }
  const area = sheets.reduce((a, s) => a + s.area, 0)
  return {
    sheets: sheets.length,
    pieces: list.length,
    areaSqft: +BOM_SQFT(area).toFixed(1),
    yieldPct: sheets.length ? Math.round((area / (sheets.length * SHEET.L * SHEET.W)) * 100) : 0,
    oversize,
  }
}

const HW_LABEL = {
  hinge: 'Hinges',
  channel: 'Drawer channels',
  handle_bar: 'Bar handles',
  handle_small: 'Small handles',
  lift_up: 'Lift‑up struts',
  pullout: 'Pull‑out baskets',
  gola_top_m: 'Gola profile, metres',
  gola_mid_m: 'Gola mid profile, metres',
  minifix: 'Minifix',
  dowel: 'Dowels',
  shelf_pin: 'Shelf pins',
  leg: 'Legs',
  glass_sqft: 'Glass, sq ft',
}
export const hardwareLabel = (k) => HW_LABEL[k] || k

// Memoised per home state: planning sizes every home in production by it.
const BOM_MEMO = new WeakMap()
// the cut list optimised for this home (data/optimise.js), and what it does to the cost and the margin: the boards
// cost what the optimised plan costs instead of the generic count
const OPT_MEMO = new WeakMap()
export function optimisedFor(s, R = RATE_CARD) {
  const b = bomFor(s, R)
  if (!b) return null
  const hit = R === RATE_CARD && OPT_MEMO.get(s)
  if (hit && hit.b === b) return hit.o
  const { units } = unitsOf(s)
  const o = optimiseCut(units, b.cutList, R)
  // against the generic plan cut by shade (shades cannot share a sheet); Roster's own count above lets them share. The
  // home's margin before is its own (unit by unit); after, with what the cut for this home saves against a plain nest
  const rev = b.revenue.total
  const pct = (cost) => (rev ? Math.round(((rev - cost) / rev) * 1000) / 10 : null)
  o.marginPctBefore = pct(b.cost.total)
  o.marginPct = pct(b.cost.total - Math.max(0, (o.genericCost || 0) - (o.cost || 0)))
  o.marginGainRupees = o.genericCost - o.cost
  o.rosterCount = { sheets: b.sheets, cost: b.cost.boards }
  if (R === RATE_CARD) OPT_MEMO.set(s, { b, o })
  return o
}

export function bomFor(s, R = RATE_CARD) {
  if (!s) return null
  const key = `${s.design ? s.design.version : ''}|${s.quoteUsed}|${s.artefacts && s.artefacts.quotes ? s.artefacts.quotes.length : 0}|${s.value}`
  const hit = R === RATE_CARD && BOM_MEMO.get(s)
  if (hit && hit.key === key) return hit.b
  const b = computeBom(s, R)
  if (R === RATE_CARD) BOM_MEMO.set(s, { key, b })
  return b
}
// ---- one unit's cost, ex GST (see the header): { make, deliver, full, kind, from, by }. by: the full cost line by line,
//      in the groups the home's breakdown shows
const BOM_LINES = ['board', 'finish', 'edge', 'hardware', 'profile', 'glass', 'fabrication', 'packing', 'transport', 'install', 'consumables']
const BOM_DELIVER = ['packing', 'transport', 'install', 'consumables']
// a design's code to its SKU's: a loft made to width or a closure made to its loft goes as SpaceCraft's id
// (hl_lf_s_1s_525-d348-t2000, hl_ltf_1000@hl_lf_…), which names its SKU (LF-S-1S-525, LTF-1000)
export function skuCodeOf(code) {
  if (!code) return null
  if (SKU_COSTS[code]) return code
  const m = /^hl_([a-z0-9_]+?)(?:-d\d+-t\d+)?(?:@.*)?$/.exec(code)
  const k = m && m[1].toUpperCase().replace(/_/g, '-')
  return k && SKU_COSTS[k] ? k : null
}
const bomCurveAt = (at, mm) => {
  if (mm <= at[0][0]) return at[0][1]
  for (let i = 1; i < at.length; i++) if (mm <= at[i][0]) return at[i - 1][1] + ((at[i][1] - at[i - 1][1]) * (mm - at[i - 1][0])) / (at[i][0] - at[i - 1][0])
  return at[at.length - 1][1]
}
// a unit made to another size than its SKU's: its make cost along the SKU's cost curve inside its range, pro rata by
// width outside it (a loft made to the wardrobe's width, as SpaceCraft prices it); its transport by its packed volume
function skuCostAt(sc, u) {
  const ax = (at, size, built, proRata) => {
    if (!size || !built || Math.abs(size - built) <= 1) return 1
    if (at && at.length > 1 && size >= at[0][0] - 1 && size <= at[at.length - 1][0] + 1) return bomCurveAt(at, size) / bomCurveAt(at, built)
    return proRata ? size / built : 1
  }
  const k = ax(sc.at, u.w, sc.w, true) * ax(sc.at_h, u.h, sc.h, false) * ax(sc.at_d, u.d, sc.d, false)
  const dm3 = (sc.per_m3 || 0) * ((u.w * u.h * u.d) / 1e9 - (sc.m3 || 0))
  const by = {}
  for (const [g, n] of Object.entries(sc.by || {})) by[g] = BOM_DELIVER.includes(g) ? n : n * k
  by.transport = (by.transport || 0) + dm3
  return { make: sc.make * k, deliver: sc.deliver + dm3, kind: sc.kind, by }
}
// the policy's delivery and fitting for a cabinet or a piece, at its packed volume
function deliverFor(kind, u) {
  const d = (CATALOGUE_POLICY && CATALOGUE_POLICY.delivery) || {}
  const by = {
    packing: d[`packing_${kind}`] || 0,
    transport: (d.transport_m3 || 0) * ((u.w * u.h * u.d) / 1e9),
    install: d[`install_${kind}`] || 0,
    consumables: d[`consumables_${kind}`] || 0,
  }
  return { by, total: by.packing + by.transport + by.install + by.consumables }
}
const BOM_TOPS = { hlCounter: 'stone_sqft', hlVanityTop: 'stone_sqft', hlTvTop: 'board_sqft' }
// what one unit costs us, from the best source it has; null when only Roster's own estimate will do
function unitCostOf(u) {
  const code = skuCodeOf(u.code) || skuCodeOf(u.module)
  const sc = code ? SKU_COSTS[code] : null
  const q = u.qty || 1
  const times = (by) => Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v * q]))
  if (u.sent) {
    // SpaceCraft's own figure, at its size and in its finish; split into lines as its SKU's are
    const by = {}
    const ref = sc && sc.by
    const mk = ref ? BOM_LINES.filter((g) => !BOM_DELIVER.includes(g)).reduce((a, g) => a + (ref[g] || 0), 0) : 0
    const dl = ref ? BOM_DELIVER.reduce((a, g) => a + (ref[g] || 0), 0) : 0
    for (const g of BOM_LINES) {
      const share = ref ? (BOM_DELIVER.includes(g) ? (dl ? (ref[g] || 0) / dl : 0) : mk ? (ref[g] || 0) / mk : 0) : 0
      by[g] = share * (BOM_DELIVER.includes(g) ? u.sent.deliver : u.sent.make)
    }
    if (!ref) {
      by.fabrication = u.sent.make
      Object.assign(by, deliverFor(u.sent.kind || 'unit', u).by)
    }
    return { make: u.sent.make * q, deliver: u.sent.deliver * q, kind: u.sent.kind || (sc && sc.kind) || 'unit', from: u.sent.est ? 'its price' : 'SpaceCraft', code, by: times(by) }
  }
  if (sc) {
    const c = skuCostAt(sc, u)
    return { make: c.make * q, deliver: c.deliver * q, kind: c.kind, from: 'SKU Creator', code, by: times(c.by) }
  }
  const top = BOM_TOPS[u.code] || BOM_TOPS[u.module]
  if (top && CATALOGUE_POLICY && CATALOGUE_POLICY.tops) {
    const make = ((u.w * u.d) / 92903) * CATALOGUE_POLICY.tops[top]
    const dl = deliverFor('piece', u)
    return { make: make * q, deliver: dl.total * q, kind: 'piece', from: 'a top by its area', code: null, by: times({ [top === 'board_sqft' ? 'board' : 'finish']: make, ...dl.by }) }
  }
  return null
}

function computeBom(s, R) {
  const { source, version, units } = unitsOf(s)
  if (!units.length) return null
  const panels = units.flatMap((u) => panelsOf(u).map((p) => ({ ...p, unit: u.id })))
  const boardPanels = panels.filter((p) => p.mat !== 'glass_alu')
  // boards, material by material: what the factory cuts
  const mats = [...new Set(boardPanels.map((p) => p.mat))]
  const boards = mats
    .map((k) => {
      const n = nest(boardPanels.filter((p) => p.mat === k))
      const sheet = R.sheets[k] || { label: k, price: 2500 }
      return { key: k, label: sheet.label, ...n, sheetPrice: sheet.price, cost: n.sheets * sheet.price }
    })
    .sort((a, b) => b.cost - a.cost)
  // laminate on the board fronts: decorative outside, balancing inside, nested the same way
  const fronts = boardPanels.filter((p) => p.edge === 'front')
  const lam = nest(fronts)
  const laminate = ['laminate_1mm', 'laminate_balancing'].map((k) => ({
    key: k,
    label: R.sheets[k].label,
    sheets: lam.sheets,
    sheetPrice: R.sheets[k].price,
    cost: lam.sheets * R.sheets[k].price,
    yieldPct: lam.yieldPct,
  }))
  const boardCost = boards.reduce((a, b) => a + b.cost, 0),
    lamCost = laminate.reduce((a, b) => a + b.cost, 0)
  // edge band: every edge of a front, the one visible edge of a carcass panel
  const frontM = fronts.reduce((a, p) => a + (2 * (p.L + p.W) * p.n) / 1000, 0)
  const carcM = panels.filter((p) => p.edge === 'carcass').reduce((a, p) => a + (p.L * p.n) / 1000, 0)
  const edgeBand = {
    frontMetres: Math.round(frontM),
    carcassMetres: Math.round(carcM),
    cost: Math.round(frontM * R.edgeBand.front_2mm + carcM * R.edgeBand.carcass_08mm),
  }
  // hardware as SpaceCraft states it, counted for the factory
  const hwItems = {}
  let statedModules = 0
  // what the home sells for: the booked quote, category by category, ex GST
  const quotes = (s.artefacts && s.artefacts.quotes) || []
  const q = quotes.find((x) => x.version === s.quoteUsed) || quotes.slice(-1)[0] || null
  const cats = q && q.summary && q.summary.categories
  const dMod = cats && cats.modules.list ? 1 - cats.modules.payable / cats.modules.list : null
  const matArea = Object.fromEntries(mats.map((k) => [k, boardPanels.filter((p) => p.mat === k).reduce((a, p) => a + p.L * p.W * p.n, 0)]))
  // each unit: its own cost where it has one, else Roster's estimate (its share of the sheets and laminate, its edge
  // band and glass, its stated hardware or its archetype's, factory minutes, packing, transport, fitting, consumables)
  const perModule = units.map((u) => {
    const T = MODULE_TYPES[u.type] || MODULE_TYPES.kitchen_base
    const st = statedHardware(u)
    if (st) {
      statedModules++
      for (const [k, n] of Object.entries(st)) hwItems[k] = (hwItems[k] || 0) + n * u.qty
    }
    const mine = panels.filter((p) => p.unit === u.id)
    let c = unitCostOf(u)
    if (!c) {
      // a filler, a side, top or base panel, a skirting or a counter top: a piece, fitted with its run
      const piece = /filler|side panel|top filler|base panel|skirting|end panel|counter ?top/i.test(u.label || '')
      const sheet = mats.reduce((a, k) => {
        const area = mine.filter((p) => p.mat === k).reduce((x, p) => x + p.L * p.W * p.n, 0)
        return a + (matArea[k] ? (area / matArea[k]) * (boards.find((b) => b.key === k) || { cost: 0 }).cost : 0)
      }, 0)
      const frontArea = mine.filter((p) => p.edge === 'front' && p.mat !== 'glass_alu').reduce((x, p) => x + p.L * p.W * p.n, 0)
      const lamShare = lam.areaSqft ? (BOM_SQFT(frontArea) / lam.areaSqft) * lamCost : 0
      const edge =
        mine.filter((p) => p.edge === 'front').reduce((a, p) => a + (2 * (p.L + p.W) * p.n) / 1000, 0) * R.edgeBand.front_2mm +
        mine.filter((p) => p.edge === 'carcass').reduce((a, p) => a + (p.L * p.n) / 1000, 0) * R.edgeBand.carcass_08mm
      const glass = mine
        .filter((p) => p.mat === 'glass_alu')
        .reduce((a, p) => a + p.n * (BOM_SQFT(p.L * p.W) * R.stated.glass_per_sqft + ((2 * (p.L + p.W)) / 1000) * R.stated.alu_profile_per_m), 0)
      let hardware = 0
      if (st) hardware = statedCost(st, R) * u.qty
      else if (!piece) {
        const cl = costLine(
          {
            kind: 'module',
            type: u.type,
            w: u.w,
            h: u.h,
            d: u.d,
            carcass: u.carcass || 'mdf_prelam_mr',
            finish: u.finish || 'laminate_matt',
            qty: u.qty,
            handles: u.handles || 'premium',
            accessories: u.accessories || [],
          },
          R
        )
        for (const [k, n] of Object.entries(cl.cut.hardware)) if (n) hwItems[k] = (hwItems[k] || 0) + n * u.qty
        hardware = cl.cost.hardware
      }
      const by = {
        board: sheet,
        finish: lamShare,
        edge,
        glass,
        hardware,
        fabrication: (piece ? R.pieceMinutes : T.minutes) * R.labourPerMinute * u.qty,
        packing: (piece ? R.piece.packing : R.packingPerModule) * u.qty,
        transport: ((u.w * u.h * u.d) / 1e9) * R.logisticsPerM3PerLeg * 2 * u.qty,
        install: (piece ? R.piece.install : R.installPerModule) * u.qty,
        consumables: (piece ? R.piece.consumables : R.consumablesPerModule) * u.qty,
      }
      const deliver = BOM_DELIVER.reduce((a, g) => a + (by[g] || 0), 0)
      const make = Object.values(by).reduce((a, n) => a + n, 0) - deliver
      c = { make, deliver, kind: piece ? 'piece' : 'unit', from: "Roster's estimate", code: null, by }
    }
    const cost = Math.round(c.make + c.deliver)
    const list = u.listPrice ? u.listPrice * u.qty : null
    // at its own discount where SpaceCraft sent one (each unit held at the margin floor), else the home's modular discount
    const disc = u.disc != null ? u.disc : dMod
    const rev = list && disc != null ? ex(list * (1 - disc)) : null
    const pct = rev ? Math.round(((rev - cost) / rev) * 1000) / 10 : null
    return {
      id: u.id,
      room: u.room,
      label: u.label,
      code: u.code,
      sku: c.code,
      qty: u.qty,
      w: u.w,
      h: u.h,
      d: u.d,
      panels: mine.reduce((a, p) => a + p.n, 0),
      kind: c.kind,
      from: c.from,
      make: Math.round(c.make),
      deliver: Math.round(c.deliver),
      cost,
      by: c.by,
      list,
      discount: disc,
      revenue: rev,
      pct,
      // the list price (incl GST, for its quantity) that holds the band across the discounts given
      holdPrice: Math.round((cost * (1 + R.gstPct)) / ((1 - R.discountBand.max) * (1 - R.targetMargin.floor)) / 10) * 10,
      band: pct == null ? null : pct < R.targetMargin.floor * 100 ? 'under' : pct > R.targetMargin.ceiling * 100 ? 'over' : 'in',
    }
  })
  const line = (g) => Math.round(perModule.reduce((a, m) => a + (m.by[g] || 0), 0))
  const modules = units.reduce((a, u) => a + u.qty, 0)
  // the woodwork's cost is the sum of its lines, so the breakdown adds up to the rupee
  const revenue = cats
    ? {
        modules: ex(cats.modules.payable),
        services: ex(cats.services.payable),
        appliances: ex(cats.appliances.payable),
        furniture: ex(cats.furniture.payable),
        designFee: ex(cats.designFee.payable),
      }
    : { modules: ex(s.value), services: 0, appliances: 0, furniture: 0, designFee: 0 }
  revenue.total = revenue.modules + revenue.services + revenue.appliances + revenue.furniture + revenue.designFee
  const cost = {
    // the woodwork, line by line: the sum of its units' (made, then delivered and fitted)
    board: line('board'),
    finish: line('finish'),
    edge: line('edge'),
    hardware: line('hardware'),
    profile: line('profile'),
    glass: line('glass'),
    fabrication: line('fabrication'),
    packing: line('packing'),
    transport: line('transport'),
    install: line('install'),
    consumables: line('consumables'),
    make: 0,
    deliver: 0,
    modular: 0,
    services: Math.round(revenue.services * R.costFromPrice.services),
    appliances: Math.round(revenue.appliances * R.costFromPrice.appliances),
    furniture: Math.round(revenue.furniture * R.costFromPrice.furniture),
    design: R.designHours * R.designerHour,
  }
  cost.make = BOM_LINES.filter((g) => !BOM_DELIVER.includes(g)).reduce((a, g) => a + cost[g], 0)
  cost.deliver = BOM_DELIVER.reduce((a, g) => a + cost[g], 0)
  cost.modular = cost.make + cost.deliver
  cost.total = cost.modular + cost.services + cost.appliances + cost.furniture + cost.design
  const gm = (rev, c) => ({ revenue: rev, cost: c, margin: rev - c, pct: rev ? Math.round(((rev - c) / rev) * 1000) / 10 : null })
  const margin = {
    modular: gm(revenue.modules, cost.modular),
    services: gm(revenue.services, cost.services),
    appliances: gm(revenue.appliances, cost.appliances),
    project: gm(revenue.total, cost.total),
  }
  // how much more the woodwork can take off and still earn the floor; where the target would sit; the deepest modular
  // discount off its list that holds the floor
  const T = R.targetMargin
  const floor = Math.round(cost.modular / (1 - T.floor))
  const atTarget = Math.round(cost.modular / (1 - T.target))
  const listEx = cats && cats.modules.list ? cats.modules.list / (1 + R.gstPct) : null
  const headroom = {
    target: T.floor,
    floorPrice: floor,
    rupees: revenue.modules - floor,
    pctOfModules: revenue.modules ? Math.round(((revenue.modules - floor) / revenue.modules) * 1000) / 10 : null,
    targetPrice: atTarget,
    toTarget: revenue.modules - atTarget,
    discountGiven: dMod != null ? Math.round(dMod * 1000) / 10 : null,
    deepestDiscount: listEx ? Math.round((1 - floor / listEx) * 1000) / 10 : null,
    targetDiscount: listEx ? Math.round((1 - atTarget / listEx) * 1000) / 10 : null,
  }
  const from = {}
  for (const m of perModule) from[m.from] = (from[m.from] || 0) + m.qty
  const sheets = boards.reduce((a, b) => a + b.sheets, 0)
  return {
    source,
    designVersion: version,
    quoteVersion: q ? q.version : null,
    priced: !!cats,
    hardwareStated: statedModules,
    modules,
    panels: panels.reduce((a, p) => a + p.n, 0),
    sheets,
    carcassSheets: boards.filter((b) => b.key !== 'back_6mm').reduce((a, b) => a + b.sheets, 0),
    sheetsPerModule: +(sheets / modules).toFixed(2),
    yieldPct: Math.round(boards.reduce((a, b) => a + b.yieldPct * b.sheets, 0) / Math.max(1, sheets)),
    boards,
    laminate,
    // what the sheets and laminate the nest calls for would cost, beside what the units carry for board and finish
    nestCost: boardCost + lamCost,
    edgeBand,
    hardwareItems: Object.fromEntries(Object.entries(hwItems).map(([k, n]) => [k, Math.round(n * 10) / 10])),
    cost,
    costFrom: from,
    revenue,
    margin,
    headroom,
    band: { floor: T.floor, target: T.target, ceiling: T.ceiling },
    perModule,
    cutList: panels,
  }
}
