// SKU Creator V3, loop W1: the loft's rulebook (Atom: "Lofts box: full top, no back"). The loft box over a wardrobe, or hung
// over the kitchen's wall row; every number with its source. The base box's rules (src/rules/kitchen-base.mjs) hold
// everything not said here.
import { RULES } from './kitchen-base.mjs';

export const W1_RULES_VERSION = 'W1.2026-12-14.2'; // the loft (PD, 10 Dec 2026: "... till all the loops are completed")
// heights on the 32 mm grid over Nucleus's 400 to 1,300 (the base box's grid rule: H - 16 a multiple of 32)
const grid = []; for (let h = 400; h <= 1300; h += 32) grid.push(h);
export const LOFT = {
  heights: grid, usual: [400, 592, 720, 912], src: 'nucleus',
  // depths: over a wardrobe its depth (560), over the kitchen's wall row the wall box's (330), and Nucleus's loft box's
  // own 430 (most loft boxes homes bought); a frame loft's 100 is its frame, not its box
  depths: { wardrobe: [560, 430], wall: [330, 430] }, depthSrc: 'sold',
  // a frame loft (Nucleus LF&S) leaves 100 mm at the top for a filler scribed to the ceiling, its "100 to 300" models up to
  // 300; V3 makes it an option of the loft box: none, or 100 to 300, the shutters that much shorter
  topFiller: { none: 0, min: 100, max: 300, nucleus: 100, src: 'nucleus' },
  // on a wardrobe it sits on the wardrobe's top and is screwed down to it through its bottom, 4 screws 50 in from each side
  // and 100 from the front and back (assumed until a site fixing sheet); over the kitchen it hangs on the wall box's hangers
  seat: { fromSide: 50, fromEdge: 100, dia: 4, src: 'assumed' },
  // push to open: a latch on the bottom behind each door's free edge (a top filler may stop the door short of the top) (Hettich Push to open, screwed on: 2 screws
  // 16 apart, 30 in from the door's edge; assumed until the maker's drilling); its hinges without a spring
  push: { fromEdge: 30, screws: 16, dia: 3, depth: 10, src: 'assumed' },
  shelves: { max: 1 },
};
export const LOFT_RULES = {
  ...RULES,
  box: { ...RULES.box, heights: LOFT.heights, H: 720, D: 560, legs: 0 },
  widths: { ...RULES.widths, shutter: { ...RULES.widths.shutter, S: [300, 600], '(S|S)': [600, 1200], A: [300, 600], '(A|A)': [600, 1000] } },
};
export const W1_ASSUMED = [
  'a loft on a wardrobe screwed down through its bottom, 4 screws 50 in from each side and 100 from the front and back',
  "a push latch on the bottom behind each door's free edge, 2 screws 16 apart, 30 in (Hettich Push to open until the maker's drilling)",
  'over a wardrobe its depth (560), over the kitchen the wall box\'s (330)',
];
