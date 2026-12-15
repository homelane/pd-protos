import { CATALOGUE_POLICY } from './hl-catalogue.js'

// the woodwork's band and margin from the one price version every app quotes by (SKU Creator's price policy, sent in
// Homebook's catalogue; PD, 21 Oct 2026); the numbers after ?? stand in only for a catalogue without it
const WOOD = (CATALOGUE_POLICY && CATALOGUE_POLICY.classes && CATALOGUE_POLICY.classes.modular) || CATALOGUE_POLICY || {}
// the design fee, the same way:
// its pct of the order's value with GST, never past its cap; a catalogue without it: the same numbers
const FEE = (CATALOGUE_POLICY && CATALOGUE_POLICY.design_fee && CATALOGUE_POLICY.design_fee.on === 'order') ? CATALOGUE_POLICY.design_fee
  : { on: 'order', pct: 0, cap: 0 }   // value removed for the public copy
/** The design fee on a bill's pre-discount value ex GST, ex GST (a bill adds GST after the fee): taken on the value with GST. */
export function designFeeExGst(listExGst, gstPct = 0.18) {
  const order = listExGst * (1 + gstPct), rate = FEE.large_from != null && order >= FEE.large_from ? FEE.large_pct : FEE.pct
  return Math.round(Math.min(FEE.cap, order * rate) / (1 + gstPct))
}

// value removed for the public copy: every cost, rate, markup, margin and discount in RATE_CARD is 0 here.
// The rate card. Input costs and list rates the cost layer prices from. Every number here is
// [ASSUMED] until finance ratifies it against SAP; the shape is what matters: the same rate card
// prices the planned cost, the customer's list price, and the cost of every unplanned event.
export const RATE_CARD = {
  version: '2026.09-assumed',
  // materials, per square foot of panel, cut and edged
  board: { mdf_prelam_mr: 0, mdf_prelam_clear: 0, bwr_ply_prelam: 0, bwp_ply: 0, back_panel_6mm: 0 },
  finish: { laminate_matt: 0, laminate_grain: 0, acrylic: 0, glass_fluted: 0, aluminium_profile_lipping: 0, membrane: 0 },
  edgeBandPerMetre: 0,
  // sheet prices for the cut list, 8 × 4 ft (2440 × 1220 mm) [ASSUMED]
  sheets: {
    bwr_ply_18: { label: 'BWR plywood, pre‑laminated, 18 mm', price: 0 },
    mdf_prelam_mr_18: { label: 'MDF pre‑laminated MR, 18 mm', price: 0 },
    mdf_prelam_clear_18: { label: 'MDF pre‑laminated clear, 18 mm', price: 0 },
    hdhmr_18: { label: 'HDHMR, 18 mm (shutters)', price: 0 },
    back_6mm: { label: 'HDHMR back panel, 6 mm', price: 0 },
    hdhmr_8: { label: 'HDHMR, 8 mm (backs, drawer bottoms)', price: 0 },
    pb_prelam_18: { label: 'Pre‑laminated particle board, 18 mm', price: 0 },
    laminate_1mm: { label: 'Decorative laminate, 1 mm', price: 0 },
    laminate_balancing: { label: 'Balancing laminate, 0.8 mm', price: 0 },
  },
  edgeBand: { front_2mm: 0, carcass_08mm: 0 },
  consumablesPerModule: 0,
  // hardware as SpaceCraft states it on each module, priced per piece [ASSUMED]
  stated: {
    hinge: 0,
    channel: 0,
    handle_bar: 0,
    handle_small: 0,
    lift_up: 0,
    pullout: 0,
    gola_top_per_m: 0,
    gola_mid_per_m: 0,
    minifix: 0,
    minifixPerModule: 0,
    dowel: 0,
    shelf_pin: 0,
    leg: 0,
    glass_per_sqft: 0,
    alu_profile_per_m: 0,
  },
  designHours: 24,
  // what a sale costs us, read back from its selling price, where the quote is all we have [ASSUMED]
  costFromPrice: { services: 0, appliances: 0, furniture: 0 },
  // the margin we hold (policy values removed for the public copy). floor and ceiling bound a
  // unit's and the woodwork's margin; target is where it should sit. SKU Creator's market rate card holds the same
  // policy (packages/core/src/rates/market-2026-10.ts) and every catalogue price is checked against it there.
  targetMargin: { project: WOOD.margin?.target ?? 0, modular: WOOD.margin?.target ?? 0, floor: WOOD.margin?.floor ?? 0, target: WOOD.margin?.target ?? 0, ceiling: WOOD.margin?.ceiling ?? 0 },
  // the modular discount SpaceCraft gives, solved to the customer's budget (engine/quote.js, from SKU Creator's price
  // policy); since 13 Oct 2026 never past the discount that holds the floor on the woodwork
  discountBand: { min: WOOD.discount?.min ?? 0, max: WOOD.discount?.max ?? 0 },
  // hardware, per piece
  hardware: {
    hinge_soft_close: 0,
    channel_set: 0,
    slimbox_drawer: 0,
    handle_economy: 0,
    handle_premium: 0,
    shelf_pin_set: 0,
    wardrobe_rod: 0,
    lift_up: 0,
    basket_pullout: 0,
  },
  // factory labour and packing, per module
  labourPerMinute: 0,
  packingPerModule: 0,
  // a piece (a filler, a side, top or base panel, a counter top) is cut, packed and fitted with its run: a few
  // minutes in the factory, about 15 minutes of a two-person crew on site [ASSUMED; SKU Creator's card uses these]
  pieceMinutes: 10,
  piece: { packing: 0, install: 0, consumables: 0 },
  // logistics: per cubic metre per leg; installation per module; a return visit for a crew or QC
  logisticsPerM3PerLeg: 0,
  installPerModule: 0,
  crewDay: 0,
  qcDay: 0,
  designerHour: 0,
  // storage while finished material waits, per cubic metre per day
  storagePerM3PerDay: 0,
  // the money side of time: what a day late costs us (the delivery guarantee exposure), and the capital
  // tied up in finished material and unpaid balance, per lakh per day at 12% a year
  delayCostPerDay: 0,
  capitalPerLakhPerDay: Math.round((100000 * 0.12) / 365),
  // what each kind of loss costs, gross; the debit says who bears it [ASSUMED]
  loss: {
    remakeModules: 0,
    reship: 0,
    revisitCrew: 0,
    panellingMoulding: 0,
    transitPanel: 0,
    missingItem: 0,
    drillPanel: 0,
    postInstallRepanel: 0,
    paintRedo: 0,
    vendorResidual: 0,
  },
  // when a fact on the ledger implies a cost and no cost event was recorded: remake share of a module, a reorder, a redo
  remakeShareOfModule: 0,
  reorderFlat: 0,
  smallLegFlat: 0,
  serviceRedoCrewLoss: 0,
  // services, our cost
  services: {
    countertop_material_sqft: 0,
    countertop_install_sqft: 0,
    wallpaper_sqft: 0,
    cladding_sqft: 0,
    painting_sqft: 0,
    ceiling_sqft: 0,
    plumbing_flat: 0,
    cleaning_flat: 0,
    electrical_point: 0,
  },
  // list price policy: our cost times a multiplier, then the category discount the quote shows
  listMultiplier: {
    modular: 0,
    accessories: 0,
    countertop_material: 0,
    countertop_services: 0,
    plumbing: 0,
    cleaning: 0,
    wallpaper: 0,
    cladding: 0,
    painting: 0,
    ceiling: 0,
    lighting: 0,
  },
  discount: {
    modular: 0,
    accessories: 0,
    countertop_material: 0,
    countertop_services: 0,
    plumbing: 0,
    cleaning: 0,
    wallpaper: 0,
    cladding: 0,
    painting: 0,
    ceiling: 0,
    lighting: 0,
  },
  // the design fee: designFeeExGst above, SKU Creator's price policy 
  designFee: FEE,
  gstPct: 0.18,
  // the sheets every board is cut from: 8 × 6 ft only, end to end (PD, 12 Oct 2026); a sheet's price scales by area
  // from the 8 × 4 prices above. SpaceCraft plans the cut at the source (js/cutopt.js); data/optimise.js is Roster's
  // own nest for a version that came without SpaceCraft's plan.
  stock: { default: [[2440, 1220]] },   // 8 x 4 ft, the standard panel (PD, 19 Oct 2026; was 8 x 6)
}
// Module archetypes: factory minutes, hardware and volume by module type. [ASSUMED]
export const MODULE_TYPES = {
  kitchen_base: { label: 'Kitchen base unit', minutes: 95, hinges: 2, channels: 0, drawers: 0, handles: 1, shelves: 1, lift: 0 },
  kitchen_drawer: { label: 'Kitchen drawer unit', minutes: 120, hinges: 0, channels: 0, drawers: 3, handles: 3, shelves: 0, lift: 0 },
  kitchen_wall: { label: 'Kitchen wall unit', minutes: 70, hinges: 2, channels: 0, drawers: 0, handles: 1, shelves: 1, lift: 0 },
  kitchen_wall_lift: {
    label: 'Kitchen wall unit, lift‑up',
    minutes: 80,
    hinges: 0,
    channels: 0,
    drawers: 0,
    handles: 1,
    shelves: 1,
    lift: 1,
  },
  kitchen_tall: {
    label: 'Kitchen tall unit',
    minutes: 160,
    hinges: 4,
    channels: 0,
    drawers: 0,
    handles: 2,
    shelves: 3,
    lift: 0,
    pullout: 1,
  },
  sink_base: { label: 'Sink base unit', minutes: 90, hinges: 2, channels: 0, drawers: 0, handles: 1, shelves: 0, lift: 0 },
  wardrobe_hinged: { label: 'Wardrobe, hinged', minutes: 240, hinges: 6, channels: 0, drawers: 2, handles: 4, shelves: 3, lift: 0, rod: 1 },
  wardrobe_sliding: {
    label: 'Wardrobe, sliding',
    minutes: 260,
    hinges: 0,
    channels: 0,
    drawers: 2,
    handles: 0,
    shelves: 3,
    lift: 0,
    rod: 1,
  },
  loft: { label: 'Loft', minutes: 90, hinges: 4, channels: 0, drawers: 0, handles: 2, shelves: 0, lift: 0 },
  crockery: { label: 'Crockery unit', minutes: 180, hinges: 4, channels: 0, drawers: 2, handles: 4, shelves: 2, lift: 0 },
  pooja: { label: 'Pooja unit', minutes: 120, hinges: 2, channels: 0, drawers: 1, handles: 2, shelves: 1, lift: 0 },
  study: { label: 'Study table and shelf', minutes: 150, hinges: 2, channels: 0, drawers: 2, handles: 2, shelves: 3, lift: 0 },
  tv_unit: { label: 'TV unit, floor', minutes: 140, hinges: 2, channels: 0, drawers: 2, handles: 2, shelves: 1, lift: 0 },
  wall_panel: { label: 'Wall panel', minutes: 60, hinges: 0, channels: 0, drawers: 0, handles: 0, shelves: 0, lift: 0 },
  utility_base: { label: 'Utility base unit', minutes: 80, hinges: 2, channels: 0, drawers: 0, handles: 1, shelves: 1, lift: 0 },
}
