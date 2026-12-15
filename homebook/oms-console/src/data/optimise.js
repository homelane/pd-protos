// The cut list optimised for one home, not in general. A home's panels are cut from boards of one material and one
// shade each (a sky blue shutter cannot come out of a white sheet), and a wood-grain front keeps its grain along its
// length. For each board and shade this home uses, several nesting methods are tried on every stock size that board
// comes in, the last sheet is cut from the smallest stock that holds what is left, and the cheapest plan is kept.
// Against the generic plan (every board on 8 × 4, one shelf nesting), it says how many sheets this home saves, what
// that is worth and what it does to the margin. Stock sizes and prices are assumed until procurement sets them
// (data/rates.js).
import { RATE_CARD } from './rates.js'

const OPT_KERF = 4
const OPT_TRIM = 10
const OPT_STD = [2440, 1220]
const inrPlain = (n) => '₹' + Math.round(n).toLocaleString('en-IN')
const OPT_JOINT = 20 // mm added to each length of a piece cut in two and joined
const OPT_WOOD = /\b(wood|oak|walnut|teak|wenge|umber|ash|elm|maple|pine|grain|driftwood|mahogany)\b/i

// what a unit's fronts and carcass are faced in, from what SpaceCraft says of it ("Carcass: BWR Plywood, Frosty White
// · Fronts: Sky Blue laminate")
export function shadesOf(materials) {
  const m = String(materials || '')
  const front = (m.match(/Fronts?:\s*([^·(]+?)(?:\s*\(|\s*·|$)/i) || [])[1]
  const carcass = (m.match(/Carcass:\s*[^,·]+,\s*([^·]+?)(?:\s*·|$)/i) || [])[1]
  return { front: front ? front.trim() : 'as designed', carcass: carcass ? carcass.trim() : 'as designed' }
}

// ---- MaxRects: free rectangles split around every placed piece; three ways of choosing where a piece goes
function maxrects(W, H, pieces, how) {
  const bins = []
  const open = () => {
    const b = { free: [{ x: 0, y: 0, w: W, h: H }], placed: [], used: 0 }
    bins.push(b)
    return b
  }
  const score = (f, w, h) => (how === 'area' ? f.w * f.h - w * h : how === 'bl' ? f.y * 1e5 + f.x : Math.min(f.w - w, f.h - h))
  for (const p of pieces) {
    let best = null
    const ways = p.turn
      ? [
          [p.w, p.h, false],
          [p.h, p.w, true],
        ]
      : [[p.w, p.h, false]]
    for (const b of bins)
      for (const f of b.free)
        for (const [w, h, rot] of ways)
          if (w <= f.w && h <= f.h) {
            const s = score(f, w, h)
            if (!best || s < best.s) best = { b, f, w, h, rot, s }
          }
    if (!best) {
      const b = open()
      const f = b.free[0]
      const fit = ways.find(([w, h]) => w <= f.w && h <= f.h)
      if (!fit) {
        b.placed.push({ ...p, x: 0, y: 0, pw: p.w, ph: p.h, rot: false, oversize: true })
        b.free = []
        continue
      }
      best = { b, f, w: fit[0], h: fit[1], rot: fit[2] }
    }
    const { b, w, h, rot } = best
    const r = { x: best.f.x, y: best.f.y, w, h }
    b.placed.push({ ...p, x: r.x, y: r.y, pw: w - OPT_KERF, ph: h - OPT_KERF, rot })
    b.used += (w - OPT_KERF) * (h - OPT_KERF)
    // split every free rectangle the piece overlaps, then drop the ones inside another
    const next = []
    for (const f of b.free) {
      if (r.x >= f.x + f.w || r.x + r.w <= f.x || r.y >= f.y + f.h || r.y + r.h <= f.y) {
        next.push(f)
        continue
      }
      if (r.x > f.x) next.push({ x: f.x, y: f.y, w: r.x - f.x, h: f.h })
      if (r.x + r.w < f.x + f.w) next.push({ x: r.x + r.w, y: f.y, w: f.x + f.w - r.x - r.w, h: f.h })
      if (r.y > f.y) next.push({ x: f.x, y: f.y, w: f.w, h: r.y - f.y })
      if (r.y + r.h < f.y + f.h) next.push({ x: f.x, y: r.y + r.h, w: f.w, h: f.y + f.h - r.y - r.h })
    }
    b.free = next.filter(
      (a, i) =>
        !next.some(
          (c, j) =>
            j !== i && a.x >= c.x && a.y >= c.y && a.x + a.w <= c.x + c.w && a.y + a.h <= c.y + c.h && (j < i || a.w * a.h < c.w * c.h)
        )
    )
  }
  return bins
}

// shelf packing (the generic way, but keeping grain and placing every piece), as one more candidate
function shelfPack(W, H, pieces) {
  const bins = []
  const list = [...pieces].sort((a, b) => b.h - a.h || b.w - a.w)
  for (const p of list) {
    const ways = p.turn
      ? [
          [p.w, p.h, false],
          [p.h, p.w, true],
        ]
      : [[p.w, p.h, false]]
    let best = null
    for (const b of bins)
      for (const sh of b.shelves)
        for (const [w, h, rot] of ways)
          if (h <= sh.h && sh.x + w <= W && (!best || sh.h - h < best.waste)) best = { b, sh, w, h, rot, waste: sh.h - h }
    if (!best) {
      const [w, h, rot] = ways.find(([w, h]) => w <= W && h <= H) || [p.w, p.h, false]
      let b = bins.filter((x) => x.top + h <= H).sort((x, y) => y.top - x.top)[0]
      if (!b) bins.push((b = { shelves: [], top: 0, placed: [], used: 0 }))
      const sh = { y: b.top, h, x: 0 }
      b.shelves.push(sh)
      b.top += h
      best = { b, sh, w, h, rot }
    }
    const { b, sh, w, h, rot } = best
    b.placed.push({ ...p, x: sh.x, y: sh.y, pw: w - OPT_KERF, ph: h - OPT_KERF, rot })
    b.used += (w - OPT_KERF) * (h - OPT_KERF)
    sh.x += w
  }
  return bins
}

const OPT_SORTS = {
  area: (a, b) => b.w * b.h - a.w * a.h,
  long: (a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h,
  perimeter: (a, b) => b.w + b.h - (a.w + a.h),
  short: (a, b) => Math.min(b.w, b.h) - Math.min(a.w, a.h) || b.w * b.h - a.w * a.h,
}

// one board and shade: every stock size × method × order, then the last sheet from the smallest stock that takes it
function planGroup(pieces, sizes, price) {
  const sheetPrice = ([L, W]) => Math.round((price * (L * W)) / (OPT_STD[0] * OPT_STD[1]))
  let best = null
  for (const size of sizes) {
    const [L, W] = size
    const iw = L - 2 * OPT_TRIM + OPT_KERF,
      ih = W - 2 * OPT_TRIM + OPT_KERF
    const runs = [
      ...Object.entries(OPT_SORTS).flatMap(([k, sort]) => ['short', 'area', 'bl'].map((how) => [k, sort, how])),
      ['height', OPT_SORTS.area, 'shelf'],
    ]
    for (const [k, sort, how] of runs) {
      const list = pieces.map((p) => ({ ...p, w: p.L + OPT_KERF, h: p.W + OPT_KERF })).sort(sort)
      const pack = (W2, H2, l) => (how === 'shelf' ? shelfPack(W2, H2, l) : maxrects(W2, H2, l, how))
      let bins = pack(iw, ih, list).map((b) => ({ ...b, size }))
      // the last sheet: cut what is on it from the smallest stock that holds it, if that costs less
      const lastBin = bins[bins.length - 1]
      if (bins.length && sizes.length > 1)
        for (const alt of [...sizes].sort((a, b) => a[0] * a[1] - b[0] * b[1])) {
          if (alt === size || sheetPrice(alt) >= sheetPrice(size)) continue
          const again = pack(
            alt[0] - 2 * OPT_TRIM + OPT_KERF,
            alt[1] - 2 * OPT_TRIM + OPT_KERF,
            lastBin.placed.map((p) => ({ ...p, w: p.L + OPT_KERF, h: p.W + OPT_KERF })).sort(sort)
          )
          if (again.length === 1) {
            bins = [...bins.slice(0, -1), { ...again[0], size: alt }]
            break
          }
        }
      const cost = bins.reduce((a, b) => a + sheetPrice(b.size), 0)
      const area = bins.reduce((a, b) => a + b.size[0] * b.size[1], 0)
      const used = bins.reduce((a, b) => a + b.used, 0)
      const plan = { bins, cost, sheets: bins.length, yieldPct: area ? Math.round((used / area) * 100) : 0, method: `${how}/${k}` }
      if (
        !best ||
        plan.cost < best.cost ||
        (plan.cost === best.cost && (plan.sheets < best.sheets || (plan.sheets === best.sheets && plan.yieldPct > best.yieldPct)))
      )
        best = plan
    }
  }
  return best
}

// the plain nest: one shelf nesting on the same stock, either way round, grain or not
function shelfCount(pieces, size = OPT_STD) {
  const L0 = size[0] - 2 * OPT_TRIM,
    W0 = size[1] - 2 * OPT_TRIM
  const list = [...pieces].sort((a, b) => b.W - a.W || b.L - a.L)
  const sheets = []
  for (const p of list) {
    if ((p.L > L0 || p.W > W0) && (p.W > L0 || p.L > W0)) {
      sheets.push({ shelves: [], used: W0 })
      continue
    }
    let best = null
    for (const sh of sheets)
      for (const shelf of sh.shelves)
        for (const [a, b] of [
          [p.L, p.W],
          [p.W, p.L],
        ])
          if (b <= shelf.h && shelf.x + a <= L0 && (!best || shelf.h - b < best.waste)) best = { shelf, a, waste: shelf.h - b }
    if (best) {
      best.shelf.x += best.a + OPT_KERF
      continue
    }
    const fits = sheets.filter((sh) => sh.used + p.W <= W0).sort((a, b) => b.used - a.used)[0]
    const sh = fits || (sheets.push({ shelves: [], used: 0 }), sheets[sheets.length - 1])
    const along = p.L <= L0
    sh.shelves.push({ h: along ? p.W : p.L, x: (along ? p.L : p.W) + OPT_KERF })
    sh.used += (along ? p.W : p.L) + OPT_KERF
  }
  return sheets.length
}

// units (data/bom.js unitsOf) and their panels (bom.js panelsOf, each with its unit) → the plan for this home
export function optimiseCut(units, panels, R = RATE_CARD) {
  const unit = Object.fromEntries(units.map((u) => [u.id, u]))
  const groups = {}
  for (const p of panels) {
    if (p.mat === 'glass_alu') continue
    const u = unit[p.unit] || {}
    const sh = shadesOf(u.materials)
    const shade = p.edge === 'front' ? sh.front : p.mat === 'back_6mm' ? 'plain' : sh.carcass
    const key = `${p.mat}|${shade}`
    const g = (groups[key] = groups[key] || { mat: p.mat, shade, pieces: [] })
    const grain = p.edge === 'front' && OPT_WOOD.test(shade)
    const L0 = OPT_STD[0] - 2 * OPT_TRIM,
      W0 = OPT_STD[1] - 2 * OPT_TRIM
    const parts = p.L > L0 && p.W <= W0 ? Math.ceil((p.L + OPT_JOINT) / L0) : 1 // longer than any sheet: cut in lengths, joined
    const len = parts > 1 ? Math.ceil(p.L / parts) + OPT_JOINT : p.L
    for (let i = 0; i < Math.round(p.n); i++)
      for (let j = 0; j < parts; j++)
        g.pieces.push({
          L: len,
          W: p.W,
          turn: !grain,
          grain,
          part: parts > 1 ? `${p.part} (${j + 1} of ${parts}, joined)` : p.part,
          unit: p.unit,
          room: u.room || '',
          whole: p.L,
        })
    g.whole = (g.whole || []).concat(Array.from({ length: Math.round(p.n) }, () => ({ L: p.L, W: p.W })))
  }
  const stock = R.stock || {}
  const out = Object.values(groups).map((g) => {
    const sheet = R.sheets[g.mat] || { label: g.mat, price: 0 }  // value removed for the public copy
    const sizes = (stock[g.mat] || stock.default || [OPT_STD]).map((s) => [s[0], s[1]])
    const plan = planGroup(g.pieces, sizes, sheet.price)
    const generic = shelfCount(g.whole, sizes[0])
    const genericCost = generic * Math.round((sheet.price * (sizes[0][0] * sizes[0][1])) / (OPT_STD[0] * OPT_STD[1]))
    const bySize = {}
    for (const b of plan.bins) bySize[`${b.size[0]} × ${b.size[1]}`] = (bySize[`${b.size[0]} × ${b.size[1]}`] || 0) + 1
    return {
      mat: g.mat,
      label: sheet.label,
      shade: g.shade,
      grain: g.pieces.some((p) => p.grain),
      pieces: g.pieces.length,
      generic: { sheets: generic, cost: genericCost },
      sheets: plan.sheets,
      cost: plan.cost,
      yieldPct: plan.yieldPct,
      method: plan.method,
      stock: Object.entries(bySize).map(([size, n]) => ({ size, n })),
      layouts: plan.bins.map((b) => ({
        size: b.size,
        placed: b.placed.map((p) => ({
          x: p.x + OPT_TRIM,
          y: p.y + OPT_TRIM,
          w: p.pw,
          h: p.ph,
          rot: p.rot,
          part: p.part,
          unit: p.unit,
          room: p.room,
          L: p.L,
          W: p.W,
          oversize: !!p.oversize,
        })),
      })),
    }
  })
  out.sort((a, b) => b.cost - a.cost)
  // a sheet bought for a few pieces: if the same shade is cut on another board here, say so (one board or the other
  // for those pieces is the designer's and the factory's call)
  const advice = []
  for (const g of out)
    if (g.sheets === 1 && g.yieldPct < 25) {
      const other = out.find((x) => x !== g && x.shade === g.shade && x.mat !== g.mat)
      advice.push(
        other
          ? `${g.pieces} ${g.pieces === 1 ? 'piece' : 'pieces'} in ${g.shade} on ${g.label} use ${g.yieldPct}% of a sheet: the same shade is cut on ${other.label}, so cutting them there saves the sheet (${inrPlain(g.cost)}).`
          : `${g.pieces} ${g.pieces === 1 ? 'piece' : 'pieces'} in ${g.shade} on ${g.label} use ${g.yieldPct}% of a sheet: an offcut from the factory's stock of that shade would save it (${inrPlain(g.cost)}).`
      )
    }
  const sum = (k) => out.reduce((a, g) => a + (k === 'generic' ? g.generic.cost : g[k]), 0)
  return {
    groups: out,
    sheets: out.reduce((a, g) => a + g.sheets, 0),
    genericSheets: out.reduce((a, g) => a + g.generic.sheets, 0),
    cost: sum('cost'),
    genericCost: sum('generic'),
    saved: sum('generic') - sum('cost'),
    advice,
    kerf: OPT_KERF,
    trim: OPT_TRIM,
  }
}
