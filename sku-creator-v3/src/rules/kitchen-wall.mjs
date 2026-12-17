// SKU Creator V3, loops K7 to K11: the rulebook for the kitchen wall box (Atom: "Wall box: full top, back"): two sides,
// a full top and a full bottom, a back in a groove, hung on the wall. The board, the joints, the grid, the hinges and the
// fronts' reveal are the base box's (src/rules/kitchen-base.mjs); what differs is here, with its source.
// As Nucleus builds it (Module Analytics took its construction rows apart): sides the full height, the top and bottom
// between them, a back; the G-profile under the shutter (the shutter starts 36 mm up); an open unit with an 18 mm back on
// two 100 mm upright rails at the rear; a Gola wall unit's bottom 23 mm short of the front, for the fingers.
import { RULES } from './kitchen-base.mjs';

export const K7_RULES_VERSION = 'K7.2026-12-14.2'; // the wall box (PD, 10 Dec 2026: "Start the next loop ... till all the loops are completed")

// heights on the 32 mm grid, the height less one board a whole number of 32 mm steps (PD's grid, as the base box): 592 for
// the 600 most homes bought, 720 for 700, 912 for 900; the microwave's open unit 464 for its 450
export const WALL = {
  heights: [592, 720, 912], H: 592, hsrc: 'pd',
  microwave: { heights: [464], W: 600, src: 'sold' },
  D: 330, Dsrc: 'sold', // most wall pieces at 330
  openBack: { board: 16, rail: 100, src: 'nucleus' }, // an open unit's back: a carcass board in front of two upright rails
  gprofileUnder: true, // the G-profile runs under a wall shutter (Nucleus: the shutter from 36 mm up)
  handleFromBottom: 40, // a wall shutter's handle near its bottom edge (base units: near the top)
  // hung on two concealed cabinet hangers, one in each top rear corner, on a steel rail screwed to the wall
  hanger: { fromTop: 40, screws: [20, 52], dia: 4, depth: 12, load: 65, src: 'assumed' },
  aqua: { rear: 200, src: 'nucleus' }, // the chimney or purifier unit: a 200 mm flat rail at the rear for a bottom, a rear rail on it and one under the top, no back
  gola: { bottomBack: 23, src: 'nucleus' }, // a Gola wall unit's bottom 23 mm short of the front (Nucleus: 277 of 300), no channel, no handle
  src: 'nucleus',
};
export const WALL_RULES = {
  ...RULES,
  box: { ...RULES.box, heights: WALL.heights, H: WALL.H, D: WALL.D, legs: 0 },
  widths: { ...RULES.widths, shutter: { ...RULES.widths.shutter, S: [300, 600], '(S|S)': [600, 900], A: [300, 600], '(A|A)': [600, 900], OM: [600, 600] } },
  open: { ...RULES.open, widths: [200, 900] },
  insideDepth: WALL.D - RULES.back.groove.fromRear - RULES.back.groove.width,
};
export const K8_RULES_VERSION = 'K8.2026-12-14.2'; // the Gola wall unit
export const K9_RULES_VERSION = 'K9.2026-12-14.2'; // the wall unit open underneath (Nucleus's aqua unit)
export const K10_RULES_VERSION = 'K10.2026-12-14.2'; // the wall corner units
// the wall L corner (Nucleus WLC2S): K6's L at the wall's depth, two arms 650 to 750 (as sold), the folding door as K6's;
// the wall blind corner (Nucleus WBC): Nucleus's 70 mm return and 50 mm filler, its door the rest (W - D - 72), 700 to 800
export const WALL_L = { widths: [650, 750], usual: [650, 700, 750], D: WALL.D, src: 'sold' };
export const WALL_BLIND = { widths: [700, 800], usual: [700, 750, 800], doorMin: 298, src: 'nucleus' };
export const K11_RULES_VERSION = 'K11.2026-12-14.2'; // the lift-ups
// the lift-up (Nucleus W1TL, W1TLAG, WDLAG): a stay lift for one front, a bi-fold lift for two fronts folding in the middle.
// The maker's fitting is picked by its power factor, the cabinet's height (mm) times the front's weight (kg), as the makers
// size them (Blum's Aventos and Hettich's Lift Advanced both publish ranges this way); the ranges, the weights a square metre
// and the hole places are typical figures until the maker's drawings come (assumed).
export const LIFT = {
  heights: { stay: [304, 336, 368, 400], bifold: [592, 720] }, // on the 32 mm grid: Nucleus's 300 to 400 lift and 600 to 700 bi-fold
  kgm2: { board: 12.5, glass: 16 }, // an 18 mm front; glass in an aluminium frame (assumed)
  stay: [{ name: 'stay lift, light', pf: [0, 1600] }, { name: 'stay lift, medium', pf: [1500, 3600] }, { name: 'stay lift, strong', pf: [3400, 6500] }],
  bifold: [{ name: 'bi-fold lift, light', pf: [0, 6000] }, { name: 'bi-fold lift, medium', pf: [5500, 12500] }, { name: 'bi-fold lift, strong', pf: [12000, 20000] }],
  side: { rows: [37, 69], fromTop: 60 }, // the mechanism's screws on each side, from the front edge, on two grid lines near the top
  arm: { fromEdge: 50, fromTop: 30 }, // the arm's fixing on the (upper) front, each side
  fold: { fromEdge: 80 }, // a bi-fold's middle hinges, in from each edge (a third in the middle over 800 mm)
  src: 'assumed',
};
export const K7_ASSUMED = [
  'the hangers: two concealed cabinet hangers on a wall rail, 65 kg the pair (a typical figure until the maker is chosen)',
  "the aluminium-frame glass shutter hung on the maker's hinge for aluminium frames (its cup and plate as the wooden door's)",
];
