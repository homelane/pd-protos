// SpaceCraft's rules, on the one register (PD's list, 20 Oct 2026: SpaceCraft's space and material rules come from
// SKU Creator, as the boards do). These are the numbers SpaceCraft plans with: how a living room is laid out by its size
// and walking space (prototype-3/js/space_rules.js), how a kitchen run is laid (js/hl_reveal.js) and the least grade a
// unit may be made at (js/hl_grades.js). The export sends them in the catalogue (HL_CATALOGUE.rules.space, .kitchen,
// .material); SpaceCraft plans with what it is sent, its own copy standing in only for a catalogue from before release 48.
// They are part of the rule set's fingerprint (ruleset.ts): a change here is a rule change, checked against SpaceCraft's
// reference designs (npm run check:rules -- --designs) before a release. docs/07_space_rules.md explains each rule.
// Plain data only (JSON): no limit is null, a pattern is its source text.

export const SPACE_RULES = {
  compactHomeSqft: 750,
  standardMinSideFt: 14,
  clear: { walkway: 3.0, minWalkway: 2.5, tight: 2.0, sofaToTable: 1.5, aroundDining: 2.0, inFrontOfStorage: 3.0, inFrontOfTv: 2.5 },
  // the sitting zone by its floor area: the first row it is under (null: no limit)
  sitting: [
    { size: 'XS', underSqft: 80, sofa: ['hlf_sofa_2s'], table: 'side', tv: false, chair: false, rug: false, plant: false },
    { size: 'S', underSqft: 140, sofa: ['w_sofa3', 'hlf_sofa_2s'], table: 'small', tv: true, chair: false, rug: true, plant: true },
    { size: 'M', underSqft: 230, sofa: ['w_sofa3', 'hlf_sofa_2s'], table: 'coffee', tv: true, chair: true, rug: true, plant: true },
    { size: 'L', underSqft: null, sofa: ['w_sofa3'], table: 'coffee', tv: true, chair: true, rug: true, plant: true },
  ],
  sofaMinWallFt: { w_sofa3: 8, hlf_sofa_2s: 5.5 },
  tv: { unitMinFt: 6, minFt: 5, maxFt: 11, bigFromFt: 7.5 },
  dining: { compactMaxSeats: 4, sets: [['w_dining', 6], ['hlf_dining_4', 4], ['hlf_dining_2', 2]] },
  storage: { pujaFromDiningFt: 3, crockeryFromDiningFt: [2.5, 8], displayFromDiningFt: 3 },
  optionalOrder: ['plantTall', 'accentChair', 'hlf_side_table', 'hlf_coffee_small', 'coffeeRound', 'hlf_coffee_round', 'w_island'],
  small: {
    kitchenSqft: 70, kitchenSideFt: 8, bedroomSqft: 120, bedroomSideFt: 10.5, kitchenToOpenEdge: true, bedsides: 1,
    hingedFrontFt: 2.5, slidingFrontFt: 2.0, fitTolFt: 0.125, bedShiftFt: 3.0,
    // a bed keeps this much floor along both long sides and at its foot, and a clear way to it from the bedroom door
    // (PD, 22 Oct 2026: "Beds need walking space all around, and nothing can block the way there"; 2 ft: "2 ft is fine")
    bedAroundFt: 2.0,
  },
  // the main door and the way in (PD, 22 Oct 2026; sent since 28 Oct, PD: "go ahead with the list A items"): the floor
  // in front of the main door kept clear, its width plus mainLandingSideFt each side and mainLandingDeepFt in; a step of
  // wayInStepFt past each opening from the foyer; and the foyer's openings foyerReachMm either side and foyerDepthMm in
  doors: { mainLandingDeepFt: 4, mainLandingSideFt: 0.5, wayInStepFt: 2.5, foyerReachMm: 1000, foyerDepthMm: 1200 },
  // a king bed only in a bedroom at least this wide on its shorter side and this big in all (assumed, PD to confirm)
  beds: { kingRoomSideFt: 12, kingRoomSqft: 180 },
  // a wardrobe run that meets a wall keeps a filler there (CID V4 p24: at least 50 mm), and a run's leftover under this
  // is filled rather than left as an open strip
  wardrobe: { wallFillerMm: 50, openLeastMm: 600 },
};

/** The fillers, from the construction documents and the module library: one set of numbers for SKU Creator's preset
 *  rules (ps.gaps, ps.tall-filler, kb.filler-50) and SpaceCraft's kitchen and wardrobe runs. */
export const FILLER_RULES = {
  /** a gap under this is fitting tolerance */
  toleranceMm: 25,
  /** CID V4 p24: "Filler dimension is minimum 50mm in width" */
  leastMm: 50,
  /** CID V4 p25 to p26: 100 mm beside a tall or medium tall unit with SS baskets or tandem drawers */
  leastTallMm: 100,
  /** the widest filler the library makes: KBF, KWF and KTF reach 200 mm; the wardrobe fillers (HWF and the rest) 300 */
  maxMm: 200,
  maxWardrobeMm: 300,
  /** the widest gap SpaceCraft closes with a filler when it lays a kitchen run or a wardrobe wall; a wider one it fills
   *  with a unit, or leaves and notes. Its designs are laid at 150 (at 200 the reference designs change: rahul's kitchen
   *  packs differently and the budget fit then cuts two wardrobe lofts) */
  runMaxMm: 150,
};

export const KITCHEN_RULES = {
  aisleFt: 3, entryFt: 3, entrySideFt: 0, endGapFt: 3, runMinMm: 1200, hobFromEndMm: 450, hobFromWallMm: 150, fridgeMm: 750,
  // the fridge in the bay: the first that suits the project price and the kitchen floor (brief: a pattern on the brief)
  fridges: [
    { role: 'fridge4DPremium', minBudget: 2500000, minSqft: 120 },
    { role: 'fridge4D', minBudget: 1500000, minSqft: 100 },
    { role: 'fridgeSxS', brief: 'big family|large family|joint family|almirah|side.?by.?side' },
    { role: 'fridge2DLarge', minBudget: 1000000, minSqft: 80 },
    { role: 'fridge2D' },
    { role: 'fridge1D' },
  ],
  fridgeSmallSqft: 60, fridgeBayExtraMm: 50,
  // the handleless (Gola) kit: from this budget, or when the brief asks for it (a pattern on the brief); else the handle kit
  gola: { fromBudget: 1500000, brief: 'no sharp corners|handleless|gloss' },
  fillerMinMm: FILLER_RULES.toleranceMm, fillerMaxMm: FILLER_RULES.runMaxMm,
  fillerLeastMm: FILLER_RULES.leastMm, fillerLeastTallMm: FILLER_RULES.leastTallMm,
  // PD, 6 Dec 2026, the kitchen rules for SpaceCraft v3 (prototype-3/docs/26_kitchen_rules.md). Numbers here, the planner
  // and the kitchen checks read them; none is applied by the canvas yet unless the doc says so.
  // Sizes: every unit at a standard size (the size it is built at), except a shutter unit, which takes any width in its own
  // range in 10 mm steps; no unit outside its own minimum and maximum; a filler at most 50 mm (kitchenFillerMaxMm).
  sizes: { standard: true, varies: ['shutter'], stepMm: 10, withinRange: true },
  kitchenFillerMaxMm: 50,
  // PD, 6 and 7 Dec 2026: a kitchen loft is the wall unit's box under it (same width and doors), from the wall row's top to
  // the ceiling, closed by its own side (no frame loft, no 118 mm side panel, no top filler); gripped from below: a handle at
  // the door's bottom in a handle kitchen, the bottom groove or a push latch in a Gola one. SpaceCraft lays it so
  // (js/kitchen_kit.js boxLofts) and checks it (js/rules.js kitchen.loft-box)
  lofts: { box: 'wallUnit', toCeiling: true, sidePanel: false, topFiller: false, grip: { handle: 'bottom', gola: ['groove', 'push'] } },
  // the work triangle, sink to hob to fridge, centre to centre (the usual industry numbers): each side 1.2 to 2.7 m, the
  // three no more than 7.9 m, no tall unit or doorway across it
  triangle: { legMinMm: 1200, legMaxMm: 2700, sumMaxMm: 7900 },
  // what stands where: under the hob a 3-drawer unit (tandem) or a built-in oven; an oil and masala pull-out on one side
  // of the hob; a gas cylinder unit (no back, removable skirting) beside the hob or in the corner; the sink unit on
  // shutters with no bottom or back, open for the bin and RO; each corner one corner unit (standard, L or long, as made);
  // the rest drawer and base units
  zones: {
    underHob: ['drawers3', 'oven'], besideHob: { kind: 'oilPullout', widthsMm: [150, 200] },
    cylinder: { near: 'hob', orCorner: true, back: false, skirting: 'removable' },
    sink: { fronts: 'shutters', bottom: false, back: false, open: ['bin', 'ro'] },
    corner: ['standard', 'L', 'long'],
  },
  // the fronts a base unit's box takes (PD: the box one module, the front a changeable module on it; the drilling and
  // parts worked out at the BOM from what was chosen)
  fronts: ['drawer1', 'drawers2', 'drawers3', 'drawer1Shutter1', 'shutter1', 'shutters2'],
  // by budget (the Gola kit's ₹15L is the premium line, PD's; the ₹10L lean line is assumed, PD to confirm): lean on shutters, mid
  // mixed, premium mostly drawers on soft-close channels, a glass pair in aluminium wall units, tall units in a large kitchen
  tiers: [
    { tier: 'lean', belowBudget: 1000000, base: 'shutters', channel: 'telescopic' },
    { tier: 'mid', belowBudget: 1500000, base: 'mixed', channel: 'telescopic-soft-close' },
    { tier: 'premium', belowBudget: null, base: 'drawers', channel: 'soft-close', wallGlass: ['plain', 'tinted', 'fluted'], tall: ['appliance', 'storage'] },
  ],
  // one choice for the whole kitchen: changing one on a unit asks to change it on every unit
  wholeKitchen: ['handle', 'channel', 'hinge'],
};

/** the SpaceCraft roles of a kitchen's base run: the wet zone of the kitchen (sink, hob, counter) */
export const KITCHEN_BASE_ROLES = '^(kBase|kBaseDrawer|kSink|kHob|kCorner|golaDrawer|golaPullout|golaCorner|golaSink|golaBase|golaHob)';

/** The least a unit may be made of, by where it stands. A lower grade asked for is held at the rule's grade. The sink and
 *  vanity carcass (BWP) and the front boards are std.wet-zone and std.board-choice, sent as the board rule. */
export const MATERIAL_RULES = [
  { id: 'kitchen-base', what: 'Kitchen base units (base, drawer, corner, sink and hob units, pull-outs)', room: 'Kitchen', roles: KITCHEN_BASE_ROLES,
    minGrade: 'standard', least: 'BWR plywood', never: 'pre-laminated board or MR ply',
    why: 'water at the sink and spills on the counter: pre-laminated particle board and MR ply swell' },
  { id: 'bathroom', what: 'Bathroom vanities', room: 'Bathroom', roles: null,
    minGrade: 'standard', least: 'BWR plywood', never: 'pre-laminated board or MR ply', why: 'a wet room' },
];

/** How a first design is fitted to its budget (PD, 15 and 24 Oct 2026): at most min(overMaxInr, overMaxPct of it) over
 *  the budget; a whole home's kitchen brought to about kitchenTarget of it, never over kitchenMax (js/budget_fit.js). */
export const BUDGET_RULES = { overMaxInr: 50000, overMaxPct: 0.05, kitchenTarget: 0.40, kitchenMax: 0.45 };

/** All of SpaceCraft's rules as the catalogue sends them. */
export const SPACECRAFT_RULES = { space: SPACE_RULES, kitchen: KITCHEN_RULES, material: MATERIAL_RULES, budget: BUDGET_RULES };

/** SpaceCraft's rules in the register: what each sets and the values it plans with. */
export interface SpaceCraftRule { id: string; title: string; why: string; domain: string; source: string; values: unknown }
const DOC = 'SpaceCraft docs/07_space_rules.md';
export const SPACECRAFT_REGISTER: SpaceCraftRule[] = [
  { id: 'sc.space.compact', domain: 'Space planning', title: 'Compact homes', source: `${DOC}, section 1`,
    why: 'A home under this carpet area is compact: no crockery or display unit, dining up to 4 seats, the small-kitchen rules. It still has a TV unit in its living room (PD, 21 Oct 2026).',
    values: { compactHomeSqft: SPACE_RULES.compactHomeSqft, diningSeats: SPACE_RULES.dining.compactMaxSeats } },
  { id: 'sc.space.living', domain: 'Space planning', title: 'Living room layout', source: `${DOC}, sections 2 to 4`,
    why: 'The standard living layout only in a living room this deep both ways; any other is planned by zones, the sofa, table and TV sized to the sitting zone.',
    values: { standardMinSideFt: SPACE_RULES.standardMinSideFt, sitting: SPACE_RULES.sitting, sofaMinWallFt: SPACE_RULES.sofaMinWallFt } },
  { id: 'sc.space.walkways', domain: 'Space planning', title: 'Walking space', source: `${DOC}, section 8`,
    why: 'A clear path from the main door to every room door, the balcony and the hob; optional pieces that block it come out, in this order.',
    values: { clearFt: SPACE_RULES.clear, optionalOrder: SPACE_RULES.optionalOrder } },
  { id: 'sc.space.tv', domain: 'Space planning', title: 'TV distance', source: `${DOC}, section 5`,
    why: 'A TV unit only when the sofa is far enough from its front, else a wall-mounted TV; the 43-inch when the sofa is closer.',
    values: SPACE_RULES.tv },
  { id: 'sc.space.dining', domain: 'Space planning', title: 'Dining and storage', source: `${DOC}, section 7`,
    why: 'The largest dining set that fits with room to pull the chairs out; crockery near the dining, the puja unit away from it.',
    values: { sets: SPACE_RULES.dining.sets, storageFt: SPACE_RULES.storage } },
  { id: 'sc.space.small-rooms', domain: 'Space planning', title: 'Small kitchens and bedrooms', source: `${DOC}, section 1a`,
    why: 'A small kitchen runs up to a side open to the living; a small bedroom keeps its door swings and the wardrobe front clear and takes one bedside.',
    values: SPACE_RULES.small },
  { id: 'sc.space.doors', domain: 'Space planning', title: 'The main door and the way in', source: `${DOC}, section 8`,
    why: 'The floor in front of the main door stays clear, its width and half a foot each side, 4 ft in; a step past each opening from the foyer; the foyer\'s openings 1 m either side and 1.2 m in.',
    values: SPACE_RULES.doors },
  { id: 'sc.space.beds', domain: 'Space planning', title: 'A king bed\'s room', source: `${DOC}, section 6`,
    why: 'A king bed only in a bedroom this wide on its shorter side and this big in all; else a queen (assumed, to confirm).',
    values: SPACE_RULES.beds },
  { id: 'sc.wardrobe.run', domain: 'Wardrobe planning', title: 'Wardrobe runs', source: 'Floor Standing Handle & Gola Kitchen CID V4 p24; SpaceCraft js/hl_reveal.js',
    why: 'A wardrobe run that meets a wall keeps a 50 mm filler there; a leftover under 600 mm is filled rather than left open.',
    values: SPACE_RULES.wardrobe },
  { id: 'sc.kitchen.kit', domain: 'Kitchen planning', title: 'Handle or handleless kitchen', source: `${DOC}, section 9`,
    why: 'The handleless (Gola) kit from this budget, or when the brief asks for no sharp corners, handleless or gloss; else the handle kit.',
    values: KITCHEN_RULES.gola },
  { id: 'sc.budget.fit', domain: 'Budget', title: 'A first design on its budget', source: 'SpaceCraft js/budget_fit.js (PD, 15 and 24 Oct 2026)',
    why: 'A first design lands at most min(₹50,000, 5%) over the budget, never by discounting under the margin floor; a whole home\'s kitchen is brought to a fixed fallback share of it, never over its cap.',
    values: BUDGET_RULES },
  { id: 'sc.kitchen.run', domain: 'Kitchen planning', title: 'Kitchen runs', source: `${DOC}, section 9`,
    why: 'Aisles, landings at doors, run lengths and where the hob may stand in a run.',
    values: { aisleFt: KITCHEN_RULES.aisleFt, entryFt: KITCHEN_RULES.entryFt, endGapFt: KITCHEN_RULES.endGapFt, runMinMm: KITCHEN_RULES.runMinMm, hobFromEndMm: KITCHEN_RULES.hobFromEndMm, hobFromWallMm: KITCHEN_RULES.hobFromWallMm } },
  { id: 'sc.kitchen.fridge', domain: 'Kitchen planning', title: 'Fridge bay', source: `${DOC}, section 9`,
    why: 'A bay at the end of a run for the fridge that suits the budget and the kitchen floor, its width plus a margin.',
    values: { fridgeMm: KITCHEN_RULES.fridgeMm, fridges: KITCHEN_RULES.fridges, fridgeSmallSqft: KITCHEN_RULES.fridgeSmallSqft, fridgeBayExtraMm: KITCHEN_RULES.fridgeBayExtraMm } },
  { id: 'sc.kitchen.fillers', domain: 'Kitchen planning', title: 'Fillers', source: 'Floor Standing Handle & Gola Kitchen CID V4 p24 to p26; the module library\'s filler ranges',
    why: 'Fillers are at least 50 mm, 100 mm beside a tall unit with baskets or drawers, and the library makes them up to 200 mm (300 for a wardrobe): the numbers ps.gaps and ps.tall-filler check. When SpaceCraft lays a run, a gap under 25 mm is tolerance and it closes one with a filler up to 150 mm; a wider one takes a unit.',
    values: FILLER_RULES },
  { id: 'sc.kitchen.lofts', domain: 'Kitchen planning', title: 'Kitchen lofts: the wall unit\'s box, gripped from below', source: 'PD, 6 and 7 Dec 2026; SpaceCraft js/rules.js kitchen.loft-box',
    why: 'Each kitchen loft is the same box as the wall unit under it, to the ceiling, with its own sides: no frame loft, no 118 mm side panel, no top filler. A loft is opened from below: its handle at the bottom of the door, or the bottom groove or a push latch in a Gola kitchen; never a handle in the middle or at the top.',
    values: KITCHEN_RULES.lofts },
  { id: 'sc.kitchen.v3', domain: 'Kitchen planning', title: 'Kitchen units, zones and fronts', source: 'PD, 6 Dec 2026; SpaceCraft prototype-3/docs/26_kitchen_rules.md',
    why: 'Standard sizes except shutter units, which vary in 10 mm steps within their range; a filler at most 50 mm; the sink, hob and fridge in a work triangle; a 3-drawer unit or an oven under the hob, an oil pull-out beside it, a gas cylinder unit, a sink unit open for the bin and RO, one corner unit per corner; a base box takes any of six fronts; shutters to drawers and glass by budget; one handle, channel and hinge type across the kitchen.',
    values: { sizes: KITCHEN_RULES.sizes, kitchenFillerMaxMm: KITCHEN_RULES.kitchenFillerMaxMm, triangle: KITCHEN_RULES.triangle, zones: KITCHEN_RULES.zones, fronts: KITCHEN_RULES.fronts, tiers: KITCHEN_RULES.tiers, wholeKitchen: KITCHEN_RULES.wholeKitchen } },
  // run items (PD, 12 Nov 2026): bought by the run for the home and cut on site, checked on every project (rules/runs.ts)
  { id: 'run.skirting', domain: 'Run items', title: 'Skirting by the run', source: 'PD, 12 Nov 2026; PVC skirting sold in 3 m lengths (the market card); Nucleus prices legs, not skirting',
    why: 'Every floor-standing unit stands on skirting: its metres are added up room by room and bought in whole lengths, cut to size on site. A project whose skirting is in no unit\'s price and on no line is flagged with the lengths to buy; switched to a run item, it leaves every module\'s cost and is its own line.',
    values: { length_mm: 3000, apart: 0, params: ['run.skirting_length_mm', 'run.skirting_apart'] } },
  { id: 'run.countertop', domain: 'Run items', title: 'Counter top over the base run', source: "PD, 12 Nov 2026; the kitchen base units that wait for a counter (Floor Standing Kitchen CID V4: top rippers)",
    why: 'The kitchen base units built with rippers wait for a counter laid over the run, in wood or stone as the customer chooses: their metres and area at the overhang are worked out, and a project with no counter top line is flagged.',
    values: { overhang_mm: 20, params: ['run.counter_overhang_mm'] } },
  { id: 'run.fillers', domain: 'Run items', title: 'Fillers close each run', source: 'PD, 12 Nov 2026; Floor Standing Handle & Gola Kitchen CID V4 p24',
    why: 'Fillers are items of their own beside the units: a run of base, wall or tall units, or a wardrobe, with no filler is flagged, since one closes it where it meets a wall unless the plan shows it standing free.',
    values: { least_mm: FILLER_RULES.leastMm } },
  ...MATERIAL_RULES.map((r) => ({ id: `sc.material.${r.id}`, domain: 'Materials', title: `${r.what}: ${r.least} at the least`, source: `${DOC}, section 9a, with the board rule (std.wet-zone, std.board-choice)`,
    why: `Never ${r.never}, so never below the ${r.minGrade} grade: ${r.why}.`, values: { room: r.room, roles: r.roles, minGrade: r.minGrade } })),
];
