// SpaceCraft's rules, on the one register (PD's list, 20 Oct 2026: SpaceCraft's space and material rules come from
// SKU Creator, as the boards do). These are the numbers SpaceCraft plans with: how a living room is laid out by its size
// and walking space (prototype-3/js/space_rules.js), how a kitchen run is laid (js/hl_reveal.js) and the least grade a
// unit may be made at (js/hl_grades.js). The export sends them in the catalogue (HL_CATALOGUE.rules.space, .kitchen,
// .material); SpaceCraft plans with what it is sent, its own copy standing in only for a catalogue from before release 48.
// They are part of the rule set's fingerprint (ruleset.ts): a change here is a rule change, checked against SpaceCraft's
// reference designs (npm run check:rules -- --designs) before a release. docs/07_space_rules.md explains each rule.
// Plain data only (JSON): no limit is null, a pattern is its source text.

import { KITCHEN_TALL_MM, PLINTH_MM } from '../sizes.js';

export const SPACE_RULES = {
  compactHomeSqft: 750,
  standardMinSideFt: 14,
  clear: { walkway: 3.0, minWalkway: 1.5, tight: 2.0, sofaToTable: 1.5, aroundDining: 2.0, inFrontOfStorage: 3.0, inFrontOfTv: 2.5 },
  // the sitting zone by its floor area: the first row it is under (null: no limit)
  sitting: [
    { size: 'XS', underSqft: 80, sofa: ['hlf_sofa_2s'], table: 'side', tv: false, chair: false, rug: false, plant: false },
    { size: 'S', underSqft: 140, sofa: ['w_sofa3', 'hlf_sofa_2s'], table: 'small', tv: true, chair: false, rug: true, plant: true },
    { size: 'M', underSqft: 230, sofa: ['w_sofa3', 'hlf_sofa_2s'], table: 'coffee', tv: true, chair: true, rug: true, plant: true },
    { size: 'L', underSqft: null, sofa: ['w_sofa3'], table: 'coffee', tv: true, chair: true, rug: true, plant: true },
  ],
  sofaMinWallFt: { w_sofa3: 8, hlf_sofa_2s: 5.5 },
  // nearFt: a sofa with the dining set behind it comes this near the TV's face, sofa front to screen, as far as unitMinFt and
  // the clearances allow (PD, 11 Dec 2026: "Move the sofa further closer to the TV ... It can even be like 7 ft"; Sony's 4K
  // guide puts a 43-inch TV's everyday distance at 6.1 ft from the eyes, which sit about 1.5 ft behind the sofa's front)
  // unitMinSmallFt: in a small living space (the whole space under 300 sq ft) the sofa's front comes to this from the TV
  // unit's front (PD, 13 Dec 2026, on the compact 2 BHK: the sofa "can be in front", the dining set behind it)
  tv: { unitMinFt: 6, unitMinSmallFt: 5, minFt: 5, maxFt: 11, bigFromFt: 7.5, nearFt: 7 },
  // the dining set is a 6-seater in every home, compact ones too, never a 4- or 2-seater (PD, 13 Dec 2026: "4 should not
  // even be an option. Should always be 6"); where no 6-seater stands with its 2 ft round it, the space gets none
  dining: { compactMaxSeats: 6, sets: [['w_dining', 6]] },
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
  // a compact kitchen (PD, 12 Dec 2026, on his 9 x 9 ft kitchen: "This is a small kitchen and doesn't need a tall unit ...
  // Small homes don't have so much space to leave"): under this floor area the fridge alone nearest the door,
  // and tighter landings at doors and openings and gaps between run ends. 100 sq ft, 2.5 ft and 2.25 ft are Claude's first picks: tune
  // ... and a free wall takes a single unit (runMinMm) where a bigger kitchen wants two; run ends with a door or passage in
  // the corner between them keep no gap of their own (the doorway's landing keeps the way)
  // the hob keeps hobFromEndMm from a door's end of its run (NKBA: 9 in on one side of a cooktop, 15 in on the other; 450
  // elsewhere is stricter)
  compact: { underSqft: 100, entryFt: 2.5, endGapFt: 2.25, runMinMm: 450, hobFromEndMm: 300 },
  // tall units only in a kitchen whose own budget is over kitchenRs and whose walls come to perimeterFt (PD, 12 Dec 2026:
  // "have tall units in kitchens which are individually over [a budget] in budget, but also sizing the kitchen is
  // more than perimeter"); 40 ft (a 10 x 10 kitchen) is Claude's first pick
  tallFrom: { kitchenRs: 0 /* value removed for the public copy */, perimeterFt: 40 },
  // the fridge in the bay: the first that suits the project price and the kitchen floor (brief: a pattern on the brief)
  fridges: [
    { role: 'fridge4DPremium', minBudget: 0 /* value removed for the public copy */, minSqft: 120 },
    { role: 'fridge4D', minBudget: 0 /* value removed for the public copy */, minSqft: 100 },
    { role: 'fridgeSxS', brief: 'big family|large family|joint family|almirah|side.?by.?side' },
    { role: 'fridge2DLarge', minBudget: 0 /* value removed for the public copy */, minSqft: 80 },
    { role: 'fridge2D' },
    { role: 'fridge1D' },
  ],
  fridgeSmallSqft: 60, fridgeBayExtraMm: 50,
  // the handleless (Gola) kit: from this budget, or when the brief asks for it (a pattern on the brief); else the handle kit
  gola: { fromBudget: 0 /* value removed for the public copy */, brief: 'no sharp corners|handleless|gloss' },
  fillerMinMm: FILLER_RULES.toleranceMm, fillerMaxMm: FILLER_RULES.runMaxMm,
  fillerLeastMm: FILLER_RULES.leastMm, fillerLeastTallMm: FILLER_RULES.leastTallMm,
  // one top line (PD, 6 Nov 2026, from HomeLane's DQC sheet): the tall units' tops, the plinth and the 2000 mm tall
  // carcass; the wall units hang with their tops on it (a 600 mm one from 1510 handle, 1530 Gola: 660 to 680 mm over the
  // 850 mm counter, a chimney's clearance) and every loft, over a tall unit or a wall unit, sits on it
  topLineMm: { handle: PLINTH_MM.handle + KITCHEN_TALL_MM, gola: PLINTH_MM.gola + KITCHEN_TALL_MM },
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
    why: 'A home under this carpet area is compact: no crockery or display unit, the small-kitchen rules; its dining set a 6-seater as in every home (PD, 13 Dec 2026). It still has a TV unit in its living room (PD, 21 Oct 2026).',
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
    why: 'A first design lands at most min(₹50,000, 5%) over the budget, never by discounting under the margin floor; a whole home\'s kitchen is brought to about 40% of it, never over 45%.',
    values: BUDGET_RULES },
  { id: 'sc.kitchen.run', domain: 'Kitchen planning', title: 'Kitchen runs', source: `${DOC}, section 9`,
    why: 'Aisles, landings at doors, run lengths and where the hob may stand in a run.',
    values: { aisleFt: KITCHEN_RULES.aisleFt, entryFt: KITCHEN_RULES.entryFt, endGapFt: KITCHEN_RULES.endGapFt, runMinMm: KITCHEN_RULES.runMinMm, hobFromEndMm: KITCHEN_RULES.hobFromEndMm, hobFromWallMm: KITCHEN_RULES.hobFromWallMm, compact: KITCHEN_RULES.compact, tallFrom: KITCHEN_RULES.tallFrom } },
  { id: 'sc.kitchen.fridge', domain: 'Kitchen planning', title: 'Fridge bay', source: `${DOC}, section 9`,
    why: 'A bay at the end of a run for the fridge that suits the budget and the kitchen floor, its width plus a margin.',
    values: { fridgeMm: KITCHEN_RULES.fridgeMm, fridges: KITCHEN_RULES.fridges, fridgeSmallSqft: KITCHEN_RULES.fridgeSmallSqft, fridgeBayExtraMm: KITCHEN_RULES.fridgeBayExtraMm } },
  { id: 'sc.kitchen.top-line', domain: 'Kitchen planning', title: 'One top line', source: 'HomeLane DQC sheet (lofts in one line); Floor Standing Handle & Gola Kitchen CID V4 (loft shutters in line with the units below); core sizes.ts (PD, 28 Oct 2026: tall units 2000 mm, the plinth for an 850 mm counter)',
    why: 'A kitchen\'s tall units and wall units share one top line, the tall units\' tops: the plinth and the 2000 mm tall carcass, 2110 mm in a handle kitchen and 2130 mm in a Gola one. The wall units hang with their tops on it (a 600 mm wall unit from 1510 or 1530 mm, 660 to 680 mm over the counter, room for a chimney), and every loft sits on it, so a tall unit\'s loft and the wall units\' lofts run in one line.',
    values: KITCHEN_RULES.topLineMm },
  { id: 'sc.kitchen.fillers', domain: 'Kitchen planning', title: 'Fillers', source: 'Floor Standing Handle & Gola Kitchen CID V4 p24 to p26; the module library\'s filler ranges',
    why: 'Fillers are at least 50 mm, 100 mm beside a tall unit with baskets or drawers, and the library makes them up to 200 mm (300 for a wardrobe): the numbers ps.gaps and ps.tall-filler check. When SpaceCraft lays a run, a gap under 25 mm is tolerance and it closes one with a filler up to 150 mm; a wider one takes a unit.',
    values: FILLER_RULES },
  ...MATERIAL_RULES.map((r) => ({ id: `sc.material.${r.id}`, domain: 'Materials', title: `${r.what}: ${r.least} at the least`, source: `${DOC}, section 9a, with the board rule (std.wet-zone, std.board-choice)`,
    why: `Never ${r.never}, so never below the ${r.minGrade} grade: ${r.why}.`, values: { room: r.room, roles: r.roles, minGrade: r.minGrade } })),
];
