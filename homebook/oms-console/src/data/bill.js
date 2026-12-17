// The bill of a home: what was designed, what it cost us, what the customer paid. The order value on
// the ledger is the bill ex GST (price after discount plus the management fee); the customer pays it plus GST. One home carries
// it fully (Bengaluru, Rohit Anand); the structure is what the catalogue layer will produce for all.
// Line items follow the 2D drawing set: room, module code, type, W×H×D in mm, carcass, finish, hardware.
// Nothing here is a real SKU, ref code, name or figure; the shape mirrors a real quote and drawing set.
import { RATE_CARD, MODULE_TYPES, designFeeExGst } from './rates.js'
import { REASONS, LOSS_KINDS } from '../model/vocab.js'

const SQFT = (mm2) => mm2 / 92903 // mm² to square feet
const M = (id, room, type, w, h, d, carcass, finish, opts = {}) => ({
  id,
  room,
  kind: 'module',
  type,
  w,
  h,
  d,
  carcass,
  finish,
  qty: opts.qty || 1,
  note: opts.note || null,
  handles: opts.handles || 'premium',
  accessories: opts.accessories || [],
})
const S = (id, room, category, label, qty, unit, opts = {}) => ({
  id,
  room,
  kind: 'service',
  category,
  label,
  qty,
  unit,
  vendor: opts.vendor || null,
  note: opts.note || null,
})

// Bengaluru, 4 BHK, final design v10. The false ceiling was descoped on 20 Jul and is not on the bill.
export const BILL_C4 = {
  orderId: 'Ben-T-3031000004',
  designVersion: 10,
  quoteVersion: 10,
  rooms: ['Kitchen', 'MBR', 'KBR', 'BR3', 'Dining', 'Living', 'Utility'],
  lines: [
    // Kitchen: L‑shaped, walls CU and CX, base 560 deep, wall 330 deep
    M('K-M01', 'Kitchen', 'sink_base', 900, 720, 560, 'bwp_ply', 'laminate_grain', { note: 'under the window, sink cut‑out' }),
    M('K-M02', 'Kitchen', 'kitchen_drawer', 600, 720, 560, 'mdf_prelam_mr', 'laminate_grain'),
    M('K-M03', 'Kitchen', 'kitchen_base', 450, 720, 560, 'mdf_prelam_mr', 'laminate_grain', { accessories: ['basket_pullout'] }),
    M('K-M04', 'Kitchen', 'kitchen_base', 600, 720, 560, 'mdf_prelam_mr', 'laminate_grain'),
    M('K-M05', 'Kitchen', 'kitchen_base', 900, 720, 560, 'mdf_prelam_mr', 'laminate_grain', { note: 'corner, wall CX' }),
    M('K-M06', 'Kitchen', 'kitchen_tall', 600, 2100, 560, 'mdf_prelam_mr', 'laminate_matt', { note: 'pantry pull‑out' }),
    M('K-M07', 'Kitchen', 'kitchen_wall', 550, 720, 330, 'mdf_prelam_mr', 'laminate_matt'),
    M('K-M08', 'Kitchen', 'kitchen_wall', 600, 720, 330, 'mdf_prelam_mr', 'glass_fluted', {
      note: 'bronze tinted fluted glass in aluminium profile',
    }),
    M('K-M09', 'Kitchen', 'kitchen_wall_lift', 600, 360, 330, 'mdf_prelam_mr', 'laminate_matt'),
    M('K-M10', 'Kitchen', 'kitchen_wall', 600, 720, 330, 'mdf_prelam_mr', 'laminate_matt'),
    M('K-M11', 'Kitchen', 'kitchen_wall', 900, 720, 330, 'mdf_prelam_mr', 'laminate_matt', { note: 'wall CX, over the counter return' }),
    S('K-S01', 'Kitchen', 'countertop_material', 'Granite countertop, 18 mm, material only', 42, 'sqft', {
      vendor: 'Stoneworks Bengaluru',
    }),
    S('K-S02', 'Kitchen', 'countertop_services', 'Countertop cutting, polishing and fitting', 42, 'sqft', {
      vendor: 'Stoneworks Bengaluru',
    }),
    S('K-S03', 'Kitchen', 'plumbing', 'Sink and tap connection', 1, 'flat'),
    S('K-S04', 'Kitchen', 'cleaning', 'Post‑installation deep clean', 1, 'flat'),
    S('K-A01', 'Kitchen', 'accessories', 'Cutlery tray, plate rack, bottle pull‑out', 3, 'nos'),
    // Master bedroom: sliding wardrobe with loft
    M('MB-M01', 'MBR', 'wardrobe_sliding', 2400, 2100, 600, 'mdf_prelam_mr', 'laminate_grain', {
      note: 'two sliding shutters, mirror on one',
    }),
    M('MB-M02', 'MBR', 'loft', 2400, 600, 600, 'mdf_prelam_mr', 'laminate_matt', {
      note: 'height fixed to the slab after the ceiling was descoped',
    }),
    M('MB-M03', 'MBR', 'tv_unit', 1500, 450, 400, 'mdf_prelam_mr', 'laminate_matt'),
    // Kids bedroom: hinged wardrobe with loft, study
    M('KB-M01', 'KBR', 'wardrobe_hinged', 1800, 2100, 600, 'mdf_prelam_mr', 'laminate_matt', { handles: 'economy' }),
    M('KB-M02', 'KBR', 'loft', 1800, 600, 600, 'mdf_prelam_mr', 'laminate_matt', { handles: 'economy' }),
    M('KB-M03', 'KBR', 'study', 1200, 750, 600, 'mdf_prelam_mr', 'laminate_matt', { handles: 'economy' }),
    S('KB-D01', 'KBR', 'wallpaper', 'Feature wall, wallpaper', 96, 'sqft', { vendor: 'Wallcraft' }),
    // Bedroom 3: hinged wardrobe
    M('B3-M01', 'BR3', 'wardrobe_hinged', 2100, 2100, 600, 'mdf_prelam_mr', 'laminate_matt', { handles: 'economy' }),
    M('B3-M02', 'BR3', 'loft', 2100, 600, 600, 'mdf_prelam_mr', 'laminate_matt', { handles: 'economy' }),
    // Dining: crockery unit
    M('D-M01', 'Dining', 'crockery', 1500, 2100, 450, 'mdf_prelam_mr', 'laminate_grain', { note: 'glass shutters on the top half' }),
    // Living: entertainment unit, pooja, wall panelling and wallpaper
    M('L-M01', 'Living', 'tv_unit', 2400, 450, 400, 'mdf_prelam_mr', 'laminate_grain'),
    M('L-M02', 'Living', 'wall_panel', 2400, 1200, 40, 'mdf_prelam_clear', 'laminate_grain', {
      note: 'fluted panelling behind the unit; drawn in SketchUp, fitted after the unit',
    }),
    M('L-M03', 'Living', 'pooja', 900, 1800, 450, 'mdf_prelam_mr', 'laminate_grain'),
    S('L-D01', 'Living', 'wallpaper', 'Living wall, wallpaper', 140, 'sqft', { vendor: 'Wallcraft' }),
    S('L-D02', 'Living', 'cladding', 'Stone‑look wall cladding, TV wall', 60, 'sqft', { vendor: 'Wallcraft' }),
    S('L-A01', 'Living', 'lighting', 'Profile lights and spot lights, supply and fitting', 14, 'nos', { vendor: 'Sparkline Electricals' }),
    // Utility: base units, painting for the home
    M('U-M01', 'Utility', 'utility_base', 900, 720, 450, 'bwp_ply', 'laminate_matt', { handles: 'economy' }),
    M('U-M02', 'Utility', 'utility_base', 600, 720, 450, 'bwp_ply', 'laminate_matt', { handles: 'economy' }),
    S('U-S01', 'Utility', 'plumbing', 'Utility tap and drain', 1, 'flat'),
    S('H-S01', 'Living', 'painting', 'Painting, final coat around the fitted units', 1800, 'sqft', { vendor: 'Colourworks' }),
  ],
}

// Price and cost one line from the rate card.
export function costLine(line, R = RATE_CARD) {
  if (line.kind === 'module') {
    const T = MODULE_TYPES[line.type]
    const w = line.w / 1000,
      h = line.h / 1000,
      d = line.d / 1000
    const carcassSqft = SQFT(2 * line.h * line.d + 2 * line.w * line.d + (T.shelves || 0) * line.w * line.d)
    const backSqft = SQFT(line.w * line.h)
    const frontSqft = SQFT(line.w * line.h)
    const bandMetres =
      (2 * (line.h + line.d) * 2 + 2 * (line.w + line.d) * 2 + (T.shelves || 0) * 2 * (line.w + line.d) + 2 * (line.w + line.h)) / 1000
    const panels = 4 + (T.shelves || 0) + 1 + (line.type.startsWith('wardrobe') ? 4 : line.type === 'wall_panel' ? 2 : 2)
    const boardRate = R.board[line.carcass] || R.board.mdf_prelam_mr,
      finishRate = R.finish[line.finish] || R.finish.laminate_matt
    const material =
      carcassSqft * boardRate + backSqft * R.board.back_panel_6mm + frontSqft * (boardRate + finishRate) + bandMetres * R.edgeBandPerMetre
    const H = R.hardware
    const handleRate = line.handles === 'economy' ? H.handle_economy : H.handle_premium
    const hardwareItems = {
      hinges: T.hinges || 0,
      drawers: T.drawers || 0,
      channels: T.channels || 0,
      handles: T.handles || 0,
      shelfPins: T.shelves || 0,
      rod: T.rod || 0,
      lift: T.lift || 0,
      pullout: T.pullout || 0,
    }
    const hardware =
      hardwareItems.hinges * H.hinge_soft_close +
      hardwareItems.drawers * H.slimbox_drawer +
      hardwareItems.channels * H.channel_set +
      hardwareItems.handles * handleRate +
      hardwareItems.shelfPins * H.shelf_pin_set +
      hardwareItems.rod * H.wardrobe_rod +
      hardwareItems.lift * H.lift_up +
      hardwareItems.pullout * H.basket_pullout +
      (line.accessories || []).reduce((a, k) => a + (H[k] || 0), 0)
    const labour = T.minutes * R.labourPerMinute + R.packingPerModule
    const volumeM3 = w * h * d
    const logistics = volumeM3 * R.logisticsPerM3PerLeg * 2 // factory to warehouse, warehouse to site
    const install = R.installPerModule
    const cost = Math.round((material + hardware + labour + logistics + install) * line.qty)
    const list = Math.round((cost * R.listMultiplier.modular) / 10) * 10
    const disc = R.discount.modular
    return {
      ...line,
      category: 'modular',
      label: `${T.label}, ${line.w} × ${line.h} × ${line.d}`,
      cut: {
        panels,
        carcassSqft: +carcassSqft.toFixed(1),
        frontSqft: +frontSqft.toFixed(1),
        bandMetres: +bandMetres.toFixed(1),
        hardware: hardwareItems,
      },
      volumeM3: +volumeM3.toFixed(3),
      cost: {
        material: Math.round(material),
        hardware: Math.round(hardware),
        labour: Math.round(labour),
        logistics: Math.round(logistics),
        install: Math.round(install),
        total: cost,
      },
      list,
      discountPct: disc,
      price: Math.round(list * (1 - disc)),
    }
  }
  const sv = R.services
  const unitCost =
    line.category === 'countertop_material'
      ? sv.countertop_material_sqft
      : line.category === 'countertop_services'
        ? sv.countertop_install_sqft
        : line.category === 'wallpaper'
          ? sv.wallpaper_sqft
          : line.category === 'cladding'
            ? sv.cladding_sqft
            : line.category === 'painting'
              ? sv.painting_sqft
              : line.category === 'ceiling'
                ? sv.ceiling_sqft
                : line.category === 'plumbing'
                  ? sv.plumbing_flat
                  : line.category === 'cleaning'
                    ? sv.cleaning_flat
                    : line.category === 'lighting'
                      ? sv.electrical_point
                      : line.category === 'accessories'
                        ? 0   // value removed for the public copy
                        : 0   // value removed for the public copy
  const cost = Math.round(unitCost * line.qty)
  const list = Math.round((cost * (R.listMultiplier[line.category] || 0)) / 10) * 10
  const disc = R.discount[line.category] || 0
  return {
    ...line,
    cost: { material: 0, hardware: 0, labour: 0, logistics: 0, install: 0, vendor: cost, total: cost },
    list,
    discountPct: disc,
    price: Math.round(list * (1 - disc)),
  }
}

// The whole bill: lines priced, rooms summed, the customer's totals the way the quote shows them.
export function costBill(bill, R = RATE_CARD) {
  let lines = bill.lines.map((l) => costLine(l, R))
  if (bill.calibrateTo) {
    // the scale at which the price and the design fee come to the order value: the fee steps (10% to 8%) and stops at its
    // cap, so the scale is found by repeating, keeping the nearest (PD, 21 Oct 2026: the fee on the whole order)
    const pre = lines.reduce((a, l) => a + l.price, 0), pl = lines.reduce((a, l) => a + l.list, 0)
    const at = (x) => pre * x + designFeeExGst(pl * x, R.gstPct)
    let k = pre ? bill.calibrateTo / (pre + designFeeExGst(pl, R.gstPct)) : 1, best = k
    for (let i = 0; i < 30 && pre; i++) {
      k *= bill.calibrateTo / at(k)
      if (Math.abs(at(k) - bill.calibrateTo) < Math.abs(at(best) - bill.calibrateTo)) best = k
    }
    k = best
    const sc = (v) => Math.round(v * k)
    lines = lines.map((l) => ({
      ...l,
      list: sc(l.list),
      price: sc(l.price),
      cost: Object.fromEntries(Object.entries(l.cost).map(([a, v]) => [a, sc(v)])),
      calibrated: +k.toFixed(2),
    }))
  }
  const rooms = bill.rooms.map((room) => {
    const ls = lines.filter((l) => l.room === room)
    const byCat = {}
    for (const l of ls) {
      byCat[l.category] = byCat[l.category] || { category: l.category, list: 0, price: 0, cost: 0, n: 0 }
      byCat[l.category].list += l.list
      byCat[l.category].price += l.price
      byCat[l.category].cost += l.cost.total
      byCat[l.category].n++
    }
    return {
      room,
      lines: ls,
      list: ls.reduce((a, l) => a + l.list, 0),
      price: ls.reduce((a, l) => a + l.price, 0),
      cost: ls.reduce((a, l) => a + l.cost.total, 0),
      byCategory: Object.values(byCat),
    }
  })
  const list = lines.reduce((a, l) => a + l.list, 0),
    price = lines.reduce((a, l) => a + l.price, 0),
    cost = lines.reduce((a, l) => a + l.cost.total, 0)
  const pdmf = designFeeExGst(list, R.gstPct)   // the design fee, SKU Creator's price policy (PD, 21 Oct 2026)
  const subtotal = price + pdmf,
    gst = Math.round(subtotal * R.gstPct),
    payable = subtotal + gst
  const woodwork = lines.filter((l) => l.category === 'modular' || l.category === 'accessories').reduce((a, l) => a + l.price, 0),
    decor = price - woodwork
  const cut = lines
    .filter((l) => l.kind === 'module')
    .reduce(
      (a, l) => ({
        modules: a.modules + l.qty,
        panels: a.panels + l.cut.panels,
        carcassSqft: a.carcassSqft + l.cut.carcassSqft,
        frontSqft: a.frontSqft + l.cut.frontSqft,
        bandMetres: a.bandMetres + l.cut.bandMetres,
        hinges: a.hinges + l.cut.hardware.hinges,
        drawers: a.drawers + l.cut.hardware.drawers,
        handles: a.handles + l.cut.hardware.handles,
        volumeM3: a.volumeM3 + l.volumeM3,
      }),
      { modules: 0, panels: 0, carcassSqft: 0, frontSqft: 0, bandMetres: 0, hinges: 0, drawers: 0, handles: 0, volumeM3: 0 }
    )
  return {
    ...bill,
    lines,
    rooms,
    totals: {
      list,
      discount: list - price,
      price,
      pdmf,
      subtotal,
      gst,
      payable,
      woodwork,
      decor,
      cost,
      plannedMargin: subtotal - cost,
      plannedMarginPct: subtotal ? Math.round(((subtotal - cost) / subtotal) * 100) : null,
    },
    cut: {
      ...cut,
      carcassSqft: Math.round(cut.carcassSqft),
      frontSqft: Math.round(cut.frontSqft),
      bandMetres: Math.round(cut.bandMetres),
      volumeM3: +cut.volumeM3.toFixed(2),
    },
  }
}

export const BILLS = { [BILL_C4.orderId]: BILL_C4 }

// A bill for any home, from its scope and configuration. The catalogue layer will do this from the
// design; until then the scope items become modules of typical sizes so every home carries money.
const BS_KITCHEN = {
  '2 BHK': [
    ['sink_base', 900],
    ['kitchen_drawer', 600],
    ['kitchen_base', 600],
    ['kitchen_base', 900],
    ['kitchen_wall', 600],
    ['kitchen_wall', 900],
    ['kitchen_wall_lift', 600],
  ],
  '3 BHK': [
    ['sink_base', 900],
    ['kitchen_drawer', 600],
    ['kitchen_base', 450],
    ['kitchen_base', 600],
    ['kitchen_base', 900],
    ['kitchen_tall', 600],
    ['kitchen_wall', 600],
    ['kitchen_wall', 600],
    ['kitchen_wall', 900],
    ['kitchen_wall_lift', 600],
  ],
  '4 BHK': [
    ['sink_base', 900],
    ['kitchen_drawer', 600],
    ['kitchen_base', 450],
    ['kitchen_base', 600],
    ['kitchen_base', 900],
    ['kitchen_tall', 600],
    ['kitchen_wall', 550],
    ['kitchen_wall', 600],
    ['kitchen_wall_lift', 600],
    ['kitchen_wall', 600],
    ['kitchen_wall', 900],
  ],
}
const BS_ROOM = {
  wardrobe_mbr: 'MBR',
  wardrobe_kbr: 'KBR',
  wardrobe_br2: 'BR2',
  wardrobe_br3: 'BR3',
  crockery: 'Dining',
  pooja: 'Living',
  study: 'BR3',
  entertainment: 'Living',
  tv_unit: 'Living',
  utility: 'Utility',
  kitchen: 'Kitchen',
  lights: 'Living',
  painting: 'Living',
  false_ceiling: 'Living',
  wallpaper: 'Living',
  chimney_hob: 'Kitchen',
}
// When SpaceCraft has sent a design with sized modules, the module lines come from it: the same modules
// at the sizes the designer placed, so the cut list, the panels and the boards are the design's.
const TYPE_OF_DESIGN = [
  [/sink/i, 'sink_base'],
  [/study/i, 'study'],
  [/drawer/i, 'kitchen_drawer'],
  [/lift/i, 'kitchen_wall_lift'],
  [/loft/i, 'loft'],
  [/wall cabinet|aqua|microwave|wall open/i, 'kitchen_wall'],
  [/tall/i, 'kitchen_tall'],
  [/sliding/i, 'wardrobe_sliding'],
  [/wardrobe|dresser/i, 'wardrobe_hinged'],
  [/study/i, 'study'],
  [/vanity/i, 'utility_base'],
  [/crockery/i, 'crockery'],
  [/pooja/i, 'pooja'],
  [/panel/i, 'wall_panel'],
  [/tv|push open|suspended|open wall|living/i, 'tv_unit'],
  [/base|corner|hob/i, 'kitchen_base'],
]
export const designTypeOf = (m) =>
  (TYPE_OF_DESIGN.find(([re]) => re.test(`${m.label || ''} ${m.group || ''}`)) || [null, 'kitchen_base'])[1]
const sizedDesign = (s) => s.design && s.design.rooms && s.design.rooms.some((r) => (r.modules || []).some((m) => m.w && m.h && m.d))
export function billFromScope(s) {
  const cfg = (s.site && s.site.config) || '3 BHK'
  const lines = []
  let n = 0
  const M2 = (room, type, w, h, d, carcass, finish, opts) =>
    lines.push(M(`${room.slice(0, 2).toUpperCase()}-M${String(++n).padStart(2, '0')}`, room, type, w, h, d, carcass, finish, opts))
  const S2 = (room, category, label, qty, unit, opts) =>
    lines.push(S(`${room.slice(0, 2).toUpperCase()}-S${String(++n).padStart(2, '0')}`, room, category, label, qty, unit, opts))
  const grain = s.persona && /wood|walnut|veneer/i.test(s.persona.style || '') ? 'laminate_grain' : 'laminate_matt'
  for (const it of s.scope) {
    if (it.customerScope || it.path === 'customer_scope') continue
    const room = it.room || BS_ROOM[it.id] || 'Living'
    if (it.id === 'kitchen') {
      for (const [type, w] of BS_KITCHEN[cfg] || BS_KITCHEN['3 BHK'])
        M2(
          'Kitchen',
          type,
          w,
          type.startsWith('kitchen_wall') ? (type === 'kitchen_wall_lift' ? 360 : 720) : type === 'kitchen_tall' ? 2100 : 720,
          type.startsWith('kitchen_wall') ? 330 : 560,
          type === 'sink_base' ? 'bwp_ply' : 'mdf_prelam_mr',
          grain
        )
      S2('Kitchen', 'countertop_material', 'Granite countertop, material only', cfg === '2 BHK' ? 30 : 42, 'sqft', { vendor: 'Stoneworks' })
      S2('Kitchen', 'countertop_services', 'Countertop cutting and fitting', cfg === '2 BHK' ? 30 : 42, 'sqft', { vendor: 'Stoneworks' })
      S2('Kitchen', 'plumbing', 'Sink and tap connection', 1, 'flat')
      S2('Kitchen', 'cleaning', 'Post‑installation deep clean', 1, 'flat')
      S2('Kitchen', 'accessories', 'Cutlery tray, plate rack, bottle pull‑out', 3, 'nos')
    } else if (it.id.startsWith('wardrobe')) {
      const w = it.id === 'wardrobe_mbr' ? 2400 : it.id === 'wardrobe_kbr' ? 1800 : 2100
      M2(room, it.id === 'wardrobe_mbr' ? 'wardrobe_sliding' : 'wardrobe_hinged', w, 2100, 600, 'mdf_prelam_mr', grain, {
        handles: it.id === 'wardrobe_mbr' ? 'premium' : 'economy',
      })
      M2(room, 'loft', w, 600, 600, 'mdf_prelam_mr', 'laminate_matt', { handles: 'economy' })
    } else if (it.id === 'tv_unit' || it.id === 'entertainment') {
      M2(room, 'tv_unit', cfg === '2 BHK' ? 1800 : 2400, 450, 400, 'mdf_prelam_mr', grain)
      if (/panel/i.test(it.label)) M2(room, 'wall_panel', 2400, 1200, 40, 'mdf_prelam_clear', grain, { note: 'panelling behind the unit' })
    } else if (it.id === 'crockery') M2(room, 'crockery', 1500, 2100, 450, 'mdf_prelam_mr', grain)
    else if (it.id === 'pooja') M2(room, 'pooja', 900, 1800, 450, 'mdf_prelam_mr', grain)
    else if (it.id === 'study') M2(room, 'study', 1200, 750, 600, 'mdf_prelam_mr', 'laminate_matt', { handles: 'economy' })
    else if (it.id === 'utility') {
      M2('Utility', 'utility_base', 900, 720, 450, 'bwp_ply', 'laminate_matt', { handles: 'economy' })
      M2('Utility', 'utility_base', 600, 720, 450, 'bwp_ply', 'laminate_matt', { handles: 'economy' })
    } else if (it.id === 'lights')
      S2(room, 'lighting', 'Profile and spot lights, supply and fitting', cfg === '2 BHK' ? 10 : 14, 'nos', {
        vendor: 'Sparkline Electricals',
      })
    else if (it.id === 'painting')
      S2(room, 'painting', 'Painting, final coat around the fitted units', cfg === '2 BHK' ? 1200 : cfg === '3 BHK' ? 1500 : 1800, 'sqft', {
        vendor: 'Colourworks',
      })
    else if (it.id === 'false_ceiling')
      S2(room, 'ceiling', 'False ceiling, living', cfg === '2 BHK' ? 140 : 180, 'sqft', { vendor: 'Nova Ceilings' })
    else if (it.id === 'wallpaper') S2(room, 'wallpaper', 'Feature wall, wallpaper', 120, 'sqft', { vendor: 'Wallcraft' })
    else if (it.id === 'chimney_hob')
      S2('Kitchen', 'accessories', 'Chimney and hob, direct from the vendor', 1, 'set', { vendor: 'Kitchenware Depot' })
  }
  const fromDesign = sizedDesign(s)
  if (fromDesign) {
    for (let i = lines.length - 1; i >= 0; i--) if (lines[i].kind === 'module') lines.splice(i, 1)
    for (const r of s.design.rooms)
      for (const m of r.modules || [])
        if (m.w && m.h && m.d)
          M2(r.room, designTypeOf(m), m.w, m.h, m.d, /sink|vanity/i.test(m.label || '') ? 'bwp_ply' : 'mdf_prelam_mr', grain, {
            qty: m.qty || 1,
            note: m.code || null,
          })
  }
  const rooms = [...new Set(lines.map((l) => l.room))]
  return {
    orderId: s.id,
    designVersion: s.design && s.design.version,
    quoteVersion: s.quoteUsed,
    generated: fromDesign ? 'design' : true,
    calibrateTo: s.value || null,
    rooms,
    lines,
  }
}
export function billFor(s) {
  if (!s || !s.bookedAt) return null
  const authored = BILLS[s.id]
  // an authored bill comes to its order value too, whatever the design fee (it is priced by SKU Creator's policy)
  const b = authored ? costBill({ ...authored, calibrateTo: authored.calibrateTo ?? s.value ?? null }) : s.scope && s.scope.length ? costBill(billFromScope(s)) : null
  return b
}

// Costs the ledger implies when nobody recorded a cost event: a rework is a remake, a short delivery is a
// reorder and a leg, a failed inspection costs our crew's lost half day, a rescheduled check costs a QC day.
// A recorded cost's reason names the loss kind; transit damage recorded on site is the logistics vendor's.
const LOSS_OF_REASON = Object.fromEntries(
  Object.entries(LOSS_KINDS)
    .filter(([, v]) => v.reason)
    .map(([k, v]) => [v.reason, k])
    .concat([['site.damage_transit_site', 'transit_damage']])
)
export function lossKindOf(c) {
  return LOSS_KINDS[c.kind]
    ? c.kind
    : LOSS_OF_REASON[c.reasonId] ||
        (c.kind === 'reorder'
          ? 'short_shipment'
          : c.kind === 'visit'
            ? 'iqc_revisit'
            : c.kind === 'remake' || c.kind === 'rework'
              ? 'measurement_remake'
              : c.kind)
}
export function impliedCosts(s, bill, R = RATE_CARD) {
  const out = []
  const avgModule =
    bill && bill.cut.modules
      ? Math.round(bill.lines.filter((l) => l.kind === 'module').reduce((a, l) => a + l.cost.total, 0) / bill.cut.modules)
      : 9000
  const L = R.loss
  const item = (kind, what, gross, at, over = {}) => {
    const K = LOSS_KINDS[kind] || {}
    const debit = over.debit || K.debit || 'us'
    const recovered = debit === 'vendor' ? Math.max(0, gross - L.vendorResidual) : 0
    out.push({
      kind,
      what,
      gross,
      recovered,
      amount: gross - recovered,
      party: over.party || K.party || 'coordination',
      debit,
      reasonId: over.reasonId || K.reason || null,
      at,
      implied: true,
    })
  }
  for (const r of s.rework) {
    const kind =
      r.kind ||
      (r.cause === 'design'
        ? /superimpos|sketchup|panelling|moulding/i.test(r.what)
          ? 'panelling_moulding'
          : /ceiling|height|loft/i.test(r.what)
            ? 'scope_unrevised'
            : 'measurement_remake'
        : r.cause === 'factory'
          ? 'transit_damage'
          : /drill/i.test(r.what)
            ? 'drill_error'
            : /paint/i.test(r.what)
              ? 'paint_inferior'
              : 'post_install_damage')
    const gross =
      kind === 'measurement_remake'
        ? avgModule * L.remakeModules + L.reship + L.revisitCrew
        : kind === 'panelling_moulding'
          ? L.panellingMoulding + L.revisitCrew
          : kind === 'scope_unrevised'
            ? Math.round(avgModule * 0.6) + L.revisitCrew
            : kind === 'transit_damage'
              ? (r.panels || 9) * L.transitPanel + L.reship
              : kind === 'drill_error'
                ? L.drillPanel + L.revisitCrew / 2
                : kind === 'paint_inferior'
                  ? L.paintRedo
                  : L.postInstallRepanel + L.revisitCrew / 2
    item(kind, `${r.id}: ${r.what.replace(/;.*$/, '')}`, gross, r.raisedAt, { party: r.party, debit: r.debit })
  }
  for (const x of s.shortfalls) {
    if (x.kind === 'transit_damage' || x.damaged)
      item(
        'transit_damage',
        `Delivery short: ${x.damaged || 0} panels damaged, ${x.missing || 0} items missing`,
        (x.damaged || 0) * L.transitPanel + (x.missing || 0) * L.missingItem + L.reship,
        x.at
      )
    else item('short_shipment', `Short delivery made good: ${x.items.join(', ')}`, R.reorderFlat + R.smallLegFlat, x.at)
  }
  for (const sv of s.services)
    if (sv.failedAt)
      item(
        sv.kind === 'painting' ? 'paint_inferior' : 'service_redo',
        `${sv.label} failed inspection${sv.failReason ? `: ${sv.failReason}` : ''}`,
        sv.kind === 'painting' ? L.paintRedo : R.crewDay,
        sv.failedAt
      )
  const iqc = s.meetings.filter((m) => m.kind === 'iqc').length
  if (iqc > 1)
    item(
      'iqc_revisit',
      `Quality check rescheduled ${iqc - 1} time${iqc > 2 ? 's' : ''}`,
      R.qcDay * (iqc - 1),
      s.meetings.filter((m) => m.kind === 'iqc').slice(-1)[0].at
    )
  return out
}

// Losses across a set of homes, by who caused them and who paid, and by kind. One function for Analysis and Intelligence.
export function lossesByParty(states, R = RATE_CARD) {
  const P = {}
  const cell = (k) => (P[k] = P[k] || { homes: new Set(), gross: 0, recovered: 0, net: 0, kinds: {} })
  for (const s of states) {
    const m = marginFor(s, R)
    for (const c of m.events) {
      const p = cell(c.party || 'coordination')
      p.homes.add(s.id)
      p.gross += c.gross || c.amount
      p.recovered += c.recovered || 0
      p.net += c.amount
      p.kinds[c.kind] = (p.kinds[c.kind] || 0) + 1
    }
    if (m.waitingCost) {
      const p = cell('coordination')
      p.homes.add(s.id)
      p.gross += m.waitingCost
      p.net += m.waitingCost
      p.kinds.waiting = (p.kinds.waiting || 0) + 1
    }
  }
  return P
}
export function lossesByKind(states, R = RATE_CARD) {
  const K = {}
  const cell = (k) => (K[k] = K[k] || { homes: new Set(), gross: 0, recovered: 0, net: 0, n: 0 })
  for (const s of states) {
    const m = marginFor(s, R)
    for (const c of m.events) {
      const k = cell(c.kind)
      k.homes.add(s.id)
      k.gross += c.gross || c.amount
      k.recovered += c.recovered || 0
      k.net += c.amount
      k.n++
    }
    if (m.waitingCost) {
      const k = cell('waiting')
      k.homes.add(s.id)
      k.gross += m.waitingCost
      k.net += m.waitingCost
      k.n++
    }
  }
  return K
}
// Delivery quality across a set of homes: on time when the customer added no delay; first time right; first time complete.
export function qualityMetrics(states) {
  const pct = (list, f) => {
    const j = list.filter((s) => f(s) !== null)
    return { n: j.length, pct: j.length ? Math.round((j.filter((s) => f(s) === true).length / j.length) * 100) : null }
  }
  return {
    otdClean: pct(states, (s) => s.quality.otdClean),
    otd: pct(states, (s) => s.quality.otd),
    ftr: pct(states, (s) => s.quality.ftr),
    ftc: pct(states, (s) => s.quality.ftc),
  }
}

// The finance of time on a home: the delivery‑guarantee exposure for days late, and capital tied up while material waits.
export function timeCost(s, bill, R = RATE_CARD) {
  const lateAll = Math.max(0, -(s.handover.daysToBreach || 0))
  const oursShare = s.delayLedger.total
    ? s.delayLedger.rows.filter((r) => r.attribution !== 'customer').reduce((a, r) => a + r.days, 0) / s.delayLedger.total
    : 1
  const lateDays = Math.round(lateAll * oursShare) // the 45‑day guarantee does not pay for the customer's own delays
  const idle = s.waiting ? s.waiting.materialIdleDays : 0
  const value = s.value || (bill ? bill.totals.subtotal : 0)
  const delayExposure = lateDays * R.delayCostPerDay
  const capital = Math.round((value / 100000) * R.capitalPerLakhPerDay * idle)
  return { lateDays, lateAll, delayExposure, idleDays: idle, capital, total: delayExposure + capital }
}

// Rupees by fault area across a set of homes: direct unplanned cost by cause, plus guarantee exposure for
// days that are ours or a vendor's (the guarantee does not pay for the customer's own delays). One function,
// so the Overview, Analysis and Intelligence never disagree.
const FAULT_OF_CAUSE = {
  design: 'design',
  factory: 'factory',
  site: 'installation',
  supply: 'supply',
  customer: 'customer',
  process: 'coordination',
  waiting: 'coordination',
  delay: 'coordination',
}
export function costByArea(states, R = RATE_CARD) {
  const A = {}
  const cell = (k) => (A[k] = A[k] || { homes: new Set(), direct: 0, time: 0, days: 0, total: 0 })
  for (const s of states) {
    const m = marginFor(s, R)
    for (const [k, v] of Object.entries(m.byCause)) {
      if (!v) continue
      const a = FAULT_OF_CAUSE[k] || 'coordination'
      const c = cell(a)
      c.direct += v
      c.homes.add(s.id)
    }
    for (const r of s.delayLedger.rows) {
      const a = r.reason ? FAULT_OF_CAUSE[r.reason.family] || 'coordination' : 'coordination'
      const c = cell(a)
      c.days += r.days
      if (a !== 'customer') c.time += r.days * R.delayCostPerDay
      c.homes.add(s.id)
    }
  }
  for (const c of Object.values(A)) c.total = c.direct + c.time
  return A
}

// The money side of a derived home: planned margin, the cost of what went wrong, and what is left.
export function marginFor(s, R = RATE_CARD) {
  const bill = billFor(s)
  const waitingCost = Math.round((bill ? bill.cut.volumeM3 : 6) * R.storagePerM3PerDay * (s.waiting ? s.waiting.materialIdleDays : 0))
  const recorded = (s.costs || []).map((c) => ({ ...c }))
  const events = (
    recorded.length
      ? recorded.map((c) => {
          const kind = lossKindOf(c)
          const K = LOSS_KINDS[kind] || {}
          const debit = c.debit || K.debit || 'us'
          const gross = c.gross || c.amount
          const recovered = c.recovered != null ? c.recovered : debit === 'vendor' ? Math.max(0, gross - R.loss.vendorResidual) : 0
          return { ...c, kind, gross, recovered, amount: gross - recovered, party: c.party || K.party || 'coordination', debit }
        })
      : impliedCosts(s, bill, R)
  ).map((c) => {
    const RR = REASONS[c.reasonId]
    return {
      ...c,
      family: RR ? RR.family : c.family || null,
      familyLabel: RR ? RR.familyLabel : c.familyLabel || null,
      attribution: RR ? RR.attribution : c.attribution || 'unexplained',
    }
  })
  const time = timeCost(s, bill, R)
  const byCause = {}
  for (const c of events) {
    const k = c.family || 'unexplained'
    byCause[k] = (byCause[k] || 0) + c.amount
  }
  if (waitingCost) byCause.waiting = (byCause.waiting || 0) + waitingCost
  const unplanned = events.reduce((a, c) => a + c.amount, 0) + waitingCost
  const gross = events.reduce((a, c) => a + (c.gross || c.amount), 0) + waitingCost,
    recovered = events.reduce((a, c) => a + (c.recovered || 0), 0)
  if (!bill) return { bill: null, unplanned, gross, recovered, waitingCost, events, byCause, time }
  return {
    bill,
    unplanned,
    gross,
    recovered,
    waitingCost,
    events,
    byCause,
    time,
    realisedMargin: bill.totals.plannedMargin - unplanned,
    realisedMarginPct: Math.round(((bill.totals.plannedMargin - unplanned) / bill.totals.subtotal) * 100),
    erosionPct: Math.round((unplanned / bill.totals.plannedMargin) * 100),
  }
}
