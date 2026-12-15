// The market rate card's shape. Every rate, the pricing policy and the source list are removed for the public copy
// (value removed for the public copy); the keys stay so the code that reads a card runs.

import type { Rate, RateCard } from '../costing.js';

const S: Record<string, string> = {}; // sources removed for the public copy

// a market rate from a range where no source gives a single figure: the range's middle, said so
const R = (label: string, unit: Rate['unit'], low: number, typical: number, high: number, sources: string[], note: string, gst_included?: boolean): Rate =>
  ({ label, unit, low, typical, high, sources, note, ...(gst_included ? { gst_included } : {}) });

// a rate no public quote was found for: assumed (PD, 17 Oct 2026: "wherever we need additional data ... build it"), the
// same at every tier, until the Category team sets it
const ASSUMED = 'Assumed for the catalogue (17 Oct 2026): no Indian quote found; the Category team to set it';
const AS = (label: string, unit: Rate['unit'], n: number, note: string): Rate => ({ label, unit, low: n, typical: n, high: n, sources: [ASSUMED], note, assumed: true });

const ROSTER = 'OMS Alterego/oms-console/src/data/rates.js (Roster rate card, assumed until finance sets it)';
/** an assumed rate: the same at every tier, from Roster's rate card until finance sets it */
const A = (label: string, unit: Rate['unit'], n: number, note: string): Rate => ({ label, unit, low: n, typical: n, high: n, sources: [ROSTER], note, assumed: true });

const sheet = (low: number, typical: number, high: number) => ({ low: low / 32, typical: typical / 32, high: high / 32 });

const board = (label: string, low: number, typical: number, high: number, sources: string[], note?: string): Rate =>
  ({ label, unit: 'sqft', low, typical, high, sources, ...(note ? { note } : {}) });

export const MARKET_RATES: RateCard = {
  id: 'market-2026-10',
  title: 'Indian market rates (values removed for the public copy)',
  compiled: '2026-10-01',
  gst_pct: 0,
  boards: {
    'bwr-plywood': {
      6: board('BWR/BWP plywood 6 mm', 0, 0, 0, [S.delhiSainik, S.priyadarshini, S.delhiClubPrime], ''),
      8: board('BWR/BWP plywood 8 mm', 0, 0, 0, [S.priyadarshini, S.delhiClubPrime], ''),
      9: board('BWR/BWP plywood 9 mm', 0, 0, 0, [S.delhiSainik, S.delhiClubPrime, S.delhiGreenClub, S.sainikGuide]),
      12: board('BWR/BWP plywood 12 mm', 0, 0, 0, [S.delhiSainik, S.delhiClubPrime, S.delhiGreenClub]),
      18: board('BWR/BWP plywood 18 mm', 0, 0, 0, [S.imBwp, S.imSainik710, S.bsSainik710, S.sainikGuide]),
    },
    'bwp-plywood': {
      6: board('BWP plywood 6 mm', 0, 0, 0, [S.delhiClubPrime, S.imBwp], ''),
      8: board('BWP plywood 8 mm', 0, 0, 0, [S.delhiClubPrime, S.imBwp], ''),
      9: board('BWP plywood 9 mm', 0, 0, 0, [S.delhiClubPrime, S.imBwp]),
      12: board('BWP plywood 12 mm', 0, 0, 0, [S.delhiClubPrime, S.imBwp]),
      18: board('BWP plywood 18 mm', 0, 0, 0, [S.imBwp, S.imSainik710, S.bsSainik710, S.sainikGuide], ''),
    },
    'particle-board': { 18: board('Pre-laminated particle board 18 mm', 0, 0, 0, [S.imPrelamPb, S.imTesaPb, S.furniwoods, S.hdhmrGuide]) },
    mdf: { 18: board('Plain MDF 18 mm', 0, 0, 0, [S.unibuild, S.hdhmrGuide], 'Retail prices include GST; shown net') },
    hdhmr: { 18: board('Plain HDHMR 18 mm', 0, 0, 0, [S.prelamTrading, S.imTesaHdhmr, S.imTesaPb]) },
  },
  finishes: {
    laminate: { label: 'Decorative laminate 1 mm (suede / matt)', unit: 'sqft', ...sheet(0, 0, 0), sources: [S.jainbr, S.merinoSuede, S.advancelam], note: '' },
    'high-gloss': { label: 'High-gloss laminate 1 mm', unit: 'sqft', ...sheet(0, 0, 0), sources: [S.merinoGloss, S.advancelam], note: '' },
    acrylic: { label: 'Acrylic laminate 1.5 mm', unit: 'sqft', ...sheet(0, 0, 0), sources: [S.imAcrylic, S.mcubes], note: '' },
    pu: { label: 'PU paint, applied (per face)', unit: 'sqft', low: 0, typical: 0, high: 0, sources: [S.delhiPainting, S.imPu], note: 'Material and labour' },
    membrane: { label: 'Membrane shutter, finished', unit: 'sqft', low: 0, typical: 0, high: 0, sources: [S.imMembrane, S.asianPaints], note: 'Board and PVC film together' },
    metallic: { label: 'Metallic laminate 1 mm (brushed stainless and the like)', unit: 'sqft', ...sheet(0, 0, 0), sources: [S.imMetalLam], note: '' },
    veneer: { label: 'Natural wood veneer, laid', unit: 'sqft', low: 0, typical: 0, high: 0, sources: [S.imVeneer, S.gpVeneer], note: '' },
    glass: { label: 'Toughened clear glass 5 mm', unit: 'sqft', low: 0, typical: 0, high: 0, sources: [S.infralensGlass, S.imClearGlass],
      note: '' },
    'glass-frosted': { label: 'Frosted glass 4-5 mm', unit: 'sqft', low: 0, typical: 0, high: 0, sources: [S.imFrosted] },
    'glass-lacquered': { label: 'Lacquered glass 4 mm (Saint-Gobain)', unit: 'sqft', low: 0, typical: 0, high: 0, sources: [S.imLacquered] },
    mirror: { label: 'Mirror 4-5 mm', unit: 'sqft', low: 0, typical: 0, high: 0, sources: [S.imMirror] },
  },
  liner: { label: 'Liner / balancing laminate 0.8 mm', unit: 'sqft', ...sheet(0, 0, 0), sources: [S.imLiner, S.jainbr], note: '' },
  stone: {
    'granite-black': { label: 'Black granite slab 18-20 mm', unit: 'sqft', low: 0, typical: 0, high: 0, sources: [S.imMarbleTop, S.houzzCounters],
      note: '' },
    'marble-white': { label: 'White marble slab, Indian (Makrana, Banswara, Udaipur)', unit: 'sqft', low: 0, typical: 0, high: 0,
      sources: [S.designCafeMarble, S.studioMatrxMarble, S.imMarbleTop],
      note: '' },
    'marble-black': { label: 'Black marble slab (Nero Marquina type)', unit: 'sqft', low: 0, typical: 0, high: 0,
      sources: [S.interiorCoMarble, S.imMarbleTop],
      note: '' },
  },
  edge_band: {
    thin: { label: 'PVC edge band 0.8 x 22 mm', unit: 'm', low: 0, typical: 0, high: 0, sources: [S.rehauEdge, S.khidkiEdge], note: '' },
    thick: { label: 'PVC edge band 2 x 22 mm', unit: 'm', low: 0, typical: 0, high: 0, sources: [S.edge2mm, S.khidkiEdge], note: '' },
  },
  hardware: {
    hinge: { label: 'Soft-close concealed hinge with plate', unit: 'piece', low: 0, typical: 0, high: 0, gst_included: true,
      sources: [S.ebcoSc, S.onsys, S.onsysKyzo, S.sensys, S.sensysHd], note: 'Ebco / Hettich Onsys (what Nucleus lists) / Hettich Sensys' },
    drawer_runner: { label: 'Soft-close telescopic channel 450-500 mm', unit: 'pair', low: 0, typical: 0, high: 0, gst_included: true,
      sources: [S.kyzenChannel, S.ebcoChannel, S.hettichKa4732, S.hafeleChannel], note: '' },
    lift_up: { label: 'Gas strut lift-up', unit: 'pair', low: 0, typical: 0, high: 0, gst_included: true,
      sources: [S.ebcoGas, S.hafeleGas], note: '' },
    minifix: { label: 'Minifix cam + bolt 15 mm', unit: 'set', low: 0, typical: 0, high: 0, gst_included: true, sources: [S.kyzenMinifix, S.ebcoMinifix, S.hettichMinifix] },
    dowel: { label: 'Wooden dowel 8 x 30 mm', unit: 'piece', low: 0, typical: 0, high: 0, gst_included: true, sources: [S.dowelKyzo, S.dowelHettich] },
    shelf_support: { label: 'Shelf support pin 5 mm', unit: 'piece', low: 0, typical: 0, high: 0, gst_included: true, sources: [S.shelfPins, S.ebcoPins] },
    leg: { label: 'Adjustable leg, 100 mm (-10 to +20 mm), 125 kg a leg at the least', unit: 'piece', low: 0, typical: 0, high: 0, gst_included: true, sources: [S.rehauLeg, S.zincLeg] },
    skirting_m: { label: 'PVC skirting 100 mm', unit: 'm', low: 0, typical: 0, high: 0, gst_included: true, sources: [S.peglarSkirting, S.kyzoSkirting, S.rehauSkirting], note: '' },
    handle: { label: 'Bar handle up to 160 mm', unit: 'piece', low: 0, typical: 0, high: 0, sources: [S.imZincHandle, S.ebcoHandle, S.kromeHandle, S.hv806], note: 'Economy zinc / Ebco aluminium / branded designer; GST not stated' },
    handle_long: { label: 'Bar handle 320 mm', unit: 'piece', low: 0, typical: 0, high: 0, sources: [S.ebcoHandle, S.hv806], note: '' },
    knob: { label: 'Cabinet knob', unit: 'piece', low: 0, typical: 0, high: 0, sources: [S.imKnobs, S.hdKnob] },
    gola_m: { label: 'Gola L-profile (top channel)', unit: 'm', low: 0, typical: 0, high: 0, gst_included: true, sources: [S.ebcoGolaL, S.hettichGolaL], note: '' },
    alu_profile_m: { label: 'Aluminium shutter / glass profile', unit: 'm', low: 0, typical: 0, high: 0, sources: [S.imCabinetProfiles, S.imKitchenProfile],
      note: '' },
    hanging_rail_m: AS('Oval wardrobe hanging rail, aluminium', 'm', 0, ''),
    wood_frame_m: AS('Solid wood frame section (rubber wood)', 'm', 0, 'For the Shoji jaali screens\' frames; no quote found'),
    gola_c_m: { label: 'Gola C-profile (mid channel)', unit: 'm', low: 0, typical: 0, high: 0, gst_included: true, sources: [S.ebcoGolaC, S.hettichGolaC], note: '' },
    wall_hanger: { label: 'Cabinet hanging brackets, a pair', unit: 'pair', low: 0, typical: 0, high: 0, sources: [S.imCabinetHooks, S.hettichSuspension],
      note: '' },
    slide_set: { label: 'Sliding wardrobe fitting set (tracks, rollers, soft close)', unit: 'set', low: 0, typical: 0, high: 0, gst_included: true,
      sources: [S.matrxSliding, S.hettichSliding, S.decomartSliding], note: '' },
    slide_set_light: AS('Sliding cabinet door fitting set (light)', 'set', 0, 'For a low cabinet with sliding shutters; no Indian quote found, set well under a wardrobe set'),
    anti_tip: AS('Wall fixing against tipping (bracket, screws, plugs)', 'set', 0, '' + S.sosAntiTip),
  },
  labour: {
    fabrication_sqft: { label: 'Factory fabrication: cutting, edge banding, boring', unit: 'sqft', low: 0, typical: 0, high: 0, sources: [S.jobBlr, S.jobChennai],
      note: '' },
  },
  site: {
    ceiling_gypsum_sqft: R('Gypsum false ceiling on a GI frame, fixed (board, frame, labour)', 'sqft', 0, 0, 0, [S.dcCeilingBlr, S.dcCeiling, S.ilGypsum, S.ucCeiling],
      ''),
    ceiling_cove_rft: R('Cove band in a false ceiling, extra over flat', 'rft', 0, 0, 0, [S.matrxCeiling], ''),
    paint_sqft: R('Interior emulsion, premium, putty, primer and two coats', 'sqft', 0, 0, 0, [S.ilPaint, S.apPaint, S.nbPaintBlr],
      ''),
    downlight: AS('LED downlight, supplied and fixed', 'piece', 0, '' + S.ucElectric + ')'),
    led_strip_roll: R('Cove LED strip with its driver, a 5 m roll, fixed', 'roll', 0, 0, 0, [S.matrxCeiling], ''),
    wallpaper_sqft: R('Wallpaper, mid range, by the sq ft of wall (a 57 sq ft roll)', 'sqft', 0, 0, 0, [S.apReplay, S.apWallpaper, S.icWallpaper],
      '', true),
    wallpaper_fix_sqft: R('Wallpaper fixing, labour', 'sqft', 0, 0, 0, [S.ucWallpaper, S.icWallpaper, S.apReplay], ''),
    panel_fix_sqft: R('Fixing factory-made wall panels on site (carpenter, adhesive, screws)', 'sqft', 0, 0, 0, [S.hyPanelling, S.dcPanelling], ''),
    trim_panelling_sqft: R('Moulding or beaded MDF panelling, painted, installed', 'sqft', 0, 0, 0, [S.jkMoulding], ''),
    fluted_panel_sqft: R('Fluted wall panels (WPC or MDF), installed', 'sqft', 0, 0, 0, [S.matrxFluted, S.dcPanelling], ''),
    lacquered_glass_sqft: R('Lacquered glass, 6 mm', 'sqft', 0, 0, 0, [S.imLacquered2], ''),
    glass_partition_sqft: R('Toughened glass partition, 10-12 mm on an aluminium profile, installed', 'sqft', 0, 0, 0, [S.imPartitionBlr, S.ilGlassBlr], ''),
    glass_partition_fluted_sqft: AS('Fluted glass partition on a profile, installed', 'sqft', 0, '' + S.imFlutedGlass + ''),
    elec_point: R('Electrical point, light or fan (6 A), wired from the board', 'point', 0, 0, 0, [S.ceiPoints, S.ilPoints], '', true),
    elec_point_heavy: R('Heavy electrical point (16 A, AC or geyser)', 'point', 0, 0, 0, [S.ceiPoints, S.ilPoints], '', true),
  },
  soft: {
    fabric_regular_m: R('Curtain fabric, regular (polyester or cotton blend), a metre', 'm', 0, 0, 0, [S.matrxCurtains], ''),
    fabric_sheer_m: R('Curtain fabric, sheer, a metre', 'm', 0, 0, 0, [S.matrxCurtains], ''),
    fabric_blackout_m: R('Curtain fabric, blackout, a metre', 'm', 0, 0, 0, [S.imBlackoutFabric, S.matrxCurtains], ''),
    stitch_eyelet_panel: R('Stitching a curtain panel, eyelet heading', 'piece', 0, 0, 0, [S.matrxCurtains, S.imStitching], ''),
    stitch_pleat_panel: R('Stitching a curtain panel, pleated heading', 'piece', 0, 0, 0, [S.matrxCurtains, S.imStitching], ''),
    rod_rft: R('Curtain rod with brackets and finials', 'rft', 0, 0, 0, [S.imRods, S.matrxCurtains], ''),
    track_rft: R('Curtain track, manual, aluminium, single', 'rft', 0, 0, 0, [S.imTracks], ''),
    fit_window: R('Fitting curtains or a blind at a window', 'window', 0, 0, 0, [S.matrxCurtains, S.ucCarpenter], ''),
    blind_roller_sqft: R('Roller blind, supplied', 'sqft', 0, 0, 0, [S.imRoller], ''),
    blind_roller_blackout_sqft: R('Roller blind, blackout, supplied', 'sqft', 0, 0, 0, [S.imRoller], ''),
    blind_roman_sqft: R('Roman blind, supplied', 'sqft', 0, 0, 0, [S.imRoman], ''),
  },
  bought: {
    deliver_large: R('Delivering and assembling a large piece (sofa, bed, wardrobe, dining set)', 'piece', 0, 0, 0, [S.ucAssembly, S.ikeaDelivery, S.ikeaAssembly],
      ''),
    deliver_small: R('Delivering a small piece (chair, table, lamp, decor)', 'piece', 0, 0, 0, [S.ikeaDelivery], ''),
    install_builtin: R('Installing a built-in appliance (chimney, hob, oven, dishwasher)', 'piece', 0, 0, 0, [S.ucChimney], ''),
    deliver_appliance: AS('Delivering a free-standing appliance', 'piece', 0, 'No quote found; brands usually deliver free, so a handling allowance'),
  },
  delivery: {
    packing_unit: A('Packing, a cabinet', 'piece', 0, 'Roster: packing per module'),
    packing_piece: A('Packing, a piece', 'piece', 0, 'A filler or panel goes in with its run'),
    transport_m3: A('Transport, factory to warehouse to site', 'm3', 0, ''),
    install_unit: A('Installation, a cabinet', 'piece', 0, 'Roster: install per module'),
    install_piece: A('Installation, a piece', 'piece', 0, ''),
    consumables_unit: A('Site consumables, a cabinet', 'piece', 0, 'Roster: consumables per module (screws, silicone, packing tape)'),
    consumables_piece: A('Site consumables, a piece', 'piece', 0, 'A few screws and silicone'),
  },
  pricing: {
    // value removed for the public copy: the policy, classes, offer, design fee, wastage, multipliers and benchmarks
    policy: { discount: { min: 0, max: 0 }, margin: { floor: 0, target: 0, ceiling: 0 } },
    classes: {
      modular: { discount: { min: 0, max: 0 }, margin: { floor: 0, target: 0, ceiling: 0 }, decided: 'removed' },
      services: { discount: { min: 0, max: 0 }, margin: { floor: 0, target: 0, ceiling: 0 }, decided: 'removed' },
      furnishings: { discount: { min: 0, max: 0 }, margin: { floor: 0, target: 0, ceiling: 0 }, decided: 'removed' },
      furniture: { discount: { min: 0, max: 0 }, margin: { floor: 0, target: 0, ceiling: 0 }, decided: 'removed' },
      appliances: { discount: { min: 0, max: 0 }, margin: { floor: 0, target: 0, ceiling: 0 }, decided: 'removed' },
    },
    offer: { min_order: 0, below: 0, decided: 'removed' },
    design_fee: { on: 'order', pct: 0, cap: 0, discount: 0, decided: 'removed' },
    wastage: 0,
    multiplier: { '*': { low: 0, typical: 0, high: 0 } },
    multiplier_sources: [],
    benchmarks: [],
  },
};
