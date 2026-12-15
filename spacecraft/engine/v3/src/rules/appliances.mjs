// SKU Creator V3, loop A1: the kitchen's appliances, built from rules (PD, 12 Dec 2026: "let's start using V3 models only
// because I want a lot of control for us to build and manage"; appliances first, built from rules like the modular units,
// a gap shown where V3 has nothing). An appliance here is a form (a 4-burner gas hob, a 90 cm curved chimney, a single bowl
// sink with a drainboard), made at the sizes the rules allow, with where it goes, what houses it and the clearances it
// keeps. It is not a maker's model: the brand and model a customer buys are picked later against the form (the store's
// products are mapped to the forms in the loop's coverage).
//
// Every number has its source:
//   'sold'    the range HomeLane sells today: SKU Creator V2's appliances as SpaceCraft's V2 export carries them (848
//             products, read only), its 10th to 90th percentile, the standard size its middle
//   'v3'      V3's own rulebook (the base box, the tall unit's bays, the wall unit, the run's counter)
//   'dqc'     HomeLane's DQC sheet as SKU Creator's rules carry it (the wall units 660 mm over the counter)
//   'assumed' a typical maker's installation figure, until a model's own drawing is read; never shown as fact
export const A1_RULES_VERSION = 'A1.2026-12-12.1';

// where each kind sits, and what holds it
export const PLACES = {
  counter: 'cut into the counter, over a base unit',
  wall: 'on the wall, over the counter',
  housing: 'in a tall unit\'s bay',
  under: 'under the counter, in a gap in the base run',
  floor: 'on the floor, in the tall bank or at a run\'s end',
  top: 'standing on the counter',
};

// the kitchen around the appliances, from V3's rulebook (read by the checks; changed there, not here)
export const KITCHEN = {
  counter: { depth: 600, thick: 20, frontIn: 50, backIn: 50, src: 'v3' }, // K13: 600 deep; a cut-out 50 mm in from the front and the back (assumed in K13)
  board: 16, // the carcass board (K1)
  gap: { mm: 660, src: 'dqc' }, // counter to the wall units' bottom: a 600 mm wall unit from 1,510, 660 over an 850 counter
  boxLine: { boxes: [700, 750], legs: [100, 150], src: 'v3' }, // the base box heights a run is made at and its legs (PD, 11 Dec 2026)
  tallBays: { oven: { h: 585, w: 560, d: 550 }, microwave: { h: 450, w: 560, d: 550 }, src: 'v3' }, // K12's bays (typical makers' niches)
  wallOpen: { w: 600, h: 464, d: 330, src: 'v3' }, // K7's open microwave unit, outside
  src: 'v3',
};

/**
 * The forms, kind by kind. sizes: [W, D, H] in mm, W across, D front to back, H up. std: the standard size. range: what
 * the rules allow (each axis [min, max]); widths: the widths a form is made at (W steps).
 */
export const KINDS = {
  hob: {
    label: 'Hob', place: 'counter', unit: 'K4 hob unit (or a K1 drawer unit)',
    // the glass top over the counter, the burner box under it through the cut-out
    // the cut-out W - 40 by D - 40 (a 600 by 530 hob's 560 by 490, as K13 has it); one maker's published cut-outs agree
    // (Belling: 560, 660 and 860 for its 60, 70 and 90 cm hobs), still assumed until a model's own drawing is read
    cutout: { less: 40, src: 'assumed' },
    below: { h: 60, src: 'assumed' }, // the burner box under the counter
    unitClear: { side: 0, src: 'assumed' }, // the burner box, 5 mm inside the cut-out, passes between the unit's sides: the cut-out may run to their inner faces
    forms: {
      'gas-2': { label: '2 burner gas', burners: 2, std: [630, 380, 120], range: [[600, 700], [360, 520], [80, 140]], widths: [600, 630, 700], src: 'sold' },
      'gas-3': { label: '3 burner gas', burners: 3, std: [750, 460, 120], range: [[600, 780], [400, 545], [100, 140]], widths: [600, 750, 780], src: 'sold' },
      'gas-4': { label: '4 burner gas', burners: 4, std: [700, 520, 120], range: [[585, 860], [480, 565], [100, 145]], widths: [600, 700, 750, 860], src: 'sold' },
      'gas-5': { label: '5 burner gas', burners: 5, std: [860, 510, 130], range: [[852, 900], [490, 520], [45, 150]], widths: [860, 900], src: 'sold' },
      'induction-4': { label: 'Induction, 4 zones', burners: 4, induction: true, std: [590, 520, 55], range: [[288, 600], [350, 520], [50, 60]], widths: [590, 600], src: 'sold' },
    },
  },
  chimney: {
    label: 'Chimney', place: 'wall', unit: 'over the hob: in the gap in the wall row, or a K9 unit open underneath',
    above: { min: 650, max: 750, src: 'assumed' }, // its bottom over the hob's top (a typical maker's figure for gas)
    wider: { src: 'assumed' }, // at least as wide as the hob it serves (good practice, not a must)
    duct: { w: 260, d: 260, src: 'assumed' }, // the telescopic cover to the ceiling
    forms: {
      straight: { label: 'Straight (box)', std: [600, 480, 700], range: [[390, 900], [370, 520], [450, 1000]], widths: [600, 750, 900], src: 'sold' },
      pyramid: { label: 'Pyramid', std: [600, 500, 685], range: [[600, 900], [450, 520], [600, 900]], widths: [600, 900], src: 'sold' },
      inclined: { label: 'Inclined (slanted glass)', std: [600, 400, 800], range: [[600, 900], [330, 450], [700, 900]], widths: [600, 900], src: 'sold' },
      curved: { label: 'Curved glass', std: [900, 500, 600], range: [[600, 900], [390, 620], [435, 1000]], widths: [600, 900], src: 'sold' },
      island: { label: 'Island (from the ceiling)', island: true, std: [900, 600, 1100], range: [[895, 900], [600, 600], [658, 1100]], widths: [900], src: 'sold' },
      filterless: { label: 'Filterless (auto-clean)', std: [900, 415, 830], range: [[600, 900], [390, 450], [470, 900]], widths: [600, 900], src: 'sold' },
    },
  },
  sink: {
    label: 'Sink', place: 'counter', unit: 'K4 sink unit',
    // top-mount: the rim on the counter, the bowl through the cut-out
    rim: { w: 20, h: 3, src: 'assumed' }, // the rim past the cut-out on each side
    inSide: { mm: 50, src: 'v3' }, // the cut-out 50 mm in from its unit's sides (K13)
    hang: { max: 250, src: 'v3' }, // a bowl hangs at most 250 under the counter (K4's sink unit leaves it that room)
    drainOver: { src: 'assumed' }, // a drainboard may run on over the next base unit: only the bowls need the sink unit
    forms: {
      single: { label: 'Single bowl', bowls: 1, drain: false, std: [610, 457, 229], range: [[450, 760], [406, 508], [200, 254]], widths: [460, 530, 610, 690, 760], src: 'sold' },
      'single-drain': { label: 'Single bowl with drainboard', bowls: 1, drain: true, std: [990, 508, 229], range: [[840, 1143], [457, 508], [200, 254]], widths: [840, 990, 1143], src: 'sold' },
      double: { label: 'Double bowl', bowls: 2, drain: false, std: [915, 508, 229], range: [[760, 1016], [457, 508], [200, 254]], widths: [760, 840, 915, 1016], src: 'sold' },
      'double-drain': { label: 'Double bowl with drainboard', bowls: 2, drain: true, std: [1143, 508, 229], range: [[1016, 1220], [457, 508], [200, 254]], widths: [1143, 1220], src: 'sold' },
    },
  },
  oven: {
    label: 'Built-in oven', place: 'housing', unit: 'K12 oven housing',
    // the fascia in front of the unit's face, the body in the bay behind it
    body: { w: 560, h: 575, d: 550, src: 'assumed' }, // what goes into the niche (a 60 cm oven's typical body)
    forms: {
      'oven-60': { label: '60 cm built-in oven', std: [595, 565, 595], range: [[585, 600], [540, 600], [585, 600]], widths: [595], src: 'sold' },
    },
  },
  microwave: {
    label: 'Microwave', place: 'housing', unit: 'K12 microwave housing, or K7\'s open microwave unit',
    body: { w: 560, h: 380, d: 400, src: 'assumed' }, // a built-in microwave's body behind its 595 fascia
    forms: {
      'built-in': { label: 'Built-in microwave', std: [595, 400, 390], range: [[564, 600], [385, 580], [380, 470]], widths: [595], src: 'sold' },
      countertop: { label: 'Convection, on the counter or in an open unit', top: true, std: [523, 449, 300], range: [[440, 600], [358, 500], [258, 400]], widths: [440, 523, 595], src: 'sold' },
    },
  },
  purifier: {
    label: 'Water purifier', place: 'wall', unit: 'on the wall over the counter, beside the sink (or a K9 unit open underneath)',
    clearTop: { mm: 50, src: 'assumed' }, // under the wall units, for its lid and filters
    forms: {
      'wall-ro': { label: 'Wall-mounted RO', std: [310, 360, 480], range: [[200, 380], [190, 400], [410, 540]], widths: [230, 310, 380], src: 'sold' },
    },
  },
  fridge: {
    label: 'Refrigerator', place: 'floor', unit: 'in the tall bank, or at a run\'s end',
    clear: { side: 25, top: 50, back: 50, src: 'assumed' }, // the air a fridge needs round it (makers ask 25 to 50)
    forms: {
      single: { label: 'Single door', std: [565, 710, 1220], range: [[500, 620], [600, 720], [1100, 1400]], widths: [565], src: 'sold' },
      double: { label: 'Double door', std: [700, 730, 1725], range: [[598, 800], [650, 760], [1700, 1800]], widths: [598, 700, 796], src: 'sold' },
      'side-by-side': { label: 'Side by side', std: [912, 716, 1780], range: [[896, 920], [700, 740], [1725, 1800]], widths: [912], src: 'sold' },
      'four-door': { label: 'Four door', std: [896, 730, 1725], range: [[896, 920], [720, 740], [1725, 1850]], widths: [896, 912], src: 'sold' },
    },
  },
  dishwasher: {
    label: 'Dishwasher', place: 'under', unit: 'a 600 gap in the base run (450 for a slim one)',
    clear: { top: 5, side: 2, src: 'assumed' }, // under the counter and between the units beside it
    fronts: { mm: 578, src: 'v3' }, // the base run's fronts: the 560 box and its 18 mm front
    forms: {
      'built-in-60': { label: 'Built-in, 60 cm', panel: true, std: [598, 570, 815], range: [[596, 600], [550, 600], [815, 875]], widths: [598], src: 'sold' },
      'built-in-45': { label: 'Built-in slim, 45 cm', panel: true, std: [448, 550, 815], range: [[446, 450], [550, 600], [815, 875]], widths: [448], src: 'assumed' },
      free: { label: 'Free-standing, 60 cm', std: [598, 600, 845], range: [[596, 600], [580, 605], [840, 850]], widths: [598], src: 'sold' },
    },
  },
  washer: {
    label: 'Washing machine', place: 'under', unit: 'a 600 gap in a utility\'s base run, or on the floor',
    clear: { top: 5, side: 2, src: 'assumed' },
    forms: {
      'front-load': { label: 'Front load', std: [600, 600, 850], range: [[595, 600], [550, 640], [845, 850]], widths: [600], src: 'sold' },
      'top-load': { label: 'Top load (not under a counter)', floorOnly: true, std: [540, 568, 988], range: [[540, 600], [550, 620], [950, 1000]], widths: [540, 600], src: 'sold' },
    },
  },
  otg: {
    label: 'Oven toaster griller', place: 'top', unit: 'on the counter, under the wall units',
    clearTop: { mm: 50, src: 'assumed' },
    forms: {
      'otg-35': { label: 'OTG 35 L', std: [525, 380, 335], range: [[500, 560], [360, 400], [320, 350]], widths: [525], src: 'sold' },
      'otg-45': { label: 'OTG 45 L', std: [553, 410, 365], range: [[540, 570], [400, 420], [350, 380]], widths: [553], src: 'sold' },
      'otg-60': { label: 'OTG 60 L', std: [645, 397, 372], range: [[630, 660], [390, 410], [360, 385]], widths: [645], src: 'sold' },
    },
  },
};

// what V3 leaves to a later loop, said on the page and in the loop's record
export const NOT_YET = [
  'geysers (the bathroom) and televisions (the living room): their own loops',
  'small appliances on the counter (mixers, kettles): suggestions only, never in a run',
  'taps: with the sink, a later pass',
];

export const A1_ASSUMED = [
  "a hob's cut-out W - 40 by D - 40, its burner box 60 under the counter, 10 mm off the unit's sides",
  "a chimney's bottom 650 to 750 over the hob, at least as wide as the hob (good practice)",
  'a fridge keeps 25 mm each side, 50 above and 50 behind',
  "a dishwasher or washer needs 5 mm under the counter and 2 each side",
  "a sink's drainboard may run on over the next base unit; only its bowls need the sink unit",
  "the bodies of a built-in oven (560 by 575 by 550) and microwave (560 by 380 by 400) behind their fascias",
];

/** the kinds and forms as one list, for the page and the configurations */
export const FORMS = Object.entries(KINDS).flatMap(([kind, K]) => Object.entries(K.forms).map(([form, f]) => ({ kind, form, ...f })));
export const formOf = (kind, form) => KINDS[kind]?.forms?.[form] ?? null;
