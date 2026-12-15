// SKU Creator V3, loop W4: the storage unit's rulebook (Atom: "Storage box: flat top rails, back" and "Storage box: full top,
// back", the base storage units of the living room, foyer and bedroom: TV units, chests of drawers, sideboards, Nucleus's
// "Other Base Modules"). W2's box (the sides to the floor, a plinth board under the bottom, a back in grooves) with K1's two
// flat top rails, or K2's full top for the open units. The base box's rules (src/rules/kitchen-base.mjs) hold everything not
// said here; every number with its source (SOURCES there).
import { RULES } from './kitchen-base.mjs';
import { WARD } from './wardrobe.mjs';
import { LOFT } from './loft.mjs';

export const W4_RULES_VERSION = 'W4.2026-12-14.2'; // the storage unit (PD's brief: "W4 is the storage unit ... flat top rails or full top, with a back")
// the carcass on the 32 mm grid (H - 16 a multiple of 32), over Nucleus's 300 to 1,200 overall less its 100 mm base: 208 to
// 1,104 (308 to 1,204 overall). Homes bought 500 overall most, then 900, 300 and 700:
// 400 is 500 exactly; 208 is 308 (Nucleus's 300); 592 is 692 (700); 784 is 884 and 816 is 916 (900 to 920)
const grid = []; for (let h = 208; h <= 1104; h += 32) grid.push(h);
export const STORE = {
  heights: grid, usual: [208, 400, 592, 784, 816], src: 'sold',
  // Nucleus builds every one of these on a 100 mm base (its F; Atom's back panel H - 100 - 2 x 18 + 10 on every module
  // read): the sides to the floor, the bottom 100 up. V3 gives it W2's plinth: a board between the sides at the front,
  // screwed up into the bottom (W2's rule, its setback and screws assumed there)
  plinth: { ...WARD.plinth, src: 'nucleus' },
  // the depths homes bought these at (Atom: 430 most, then 560, 380 and 330), each layout at those
  // that carry a tenth of its pieces (data/storage-layouts.json)
  depths: [330, 380, 430, 560], depthSrc: 'sold',
  // the inside depth a runner has: from the front edge to the back's face (the base box's groove, 10 + 6.5 from the rear)
  inside: (D) => D - RULES.back.groove.fromRear - RULES.back.groove.width,
  // shutter units and open units: 0 to 3 adjustable shelves on K1's rule (PD, 10 Dec 2026, for the shutter units), the
  // internals fixed and adjustable shelves only (PD's brief for W4); no partition (Nucleus's storage units have none)
  shelves: { max: 3, src: 'pd' },
  // push to open (Nucleus's "PO" storage units): W1's latch on the bottom behind each door's free edge (assumed there); a
  // push-to-open drawer opens on its runner's own push-to-open version, on the same holes (assumed until the maker's drawing)
  push: { ...LOFT.push, drawer: 'the runner\'s push-to-open version, on the same holes', src: 'assumed' },
};
/** the base box's rules at a storage unit's depth: its inside depth sets the runner (makers.mjs: the longest that fits) */
export const storeRules = (D = 430) => ({ ...RULES, box: { ...RULES.box, heights: STORE.heights, H: 400, D, legs: 0 }, insideDepth: STORE.inside(D), shelves: { ...RULES.shelves, max: STORE.shelves.max } });
export const W4_ASSUMED = [
  "W2's plinth board: flush with the carcass front, screwed up into the bottom at its ends and middle",
  "push to open: W1's latch on the bottom behind each door's free edge (Hettich Push to open, 2 screws 16 apart, 30 in), its hinges without a spring; a push-to-open drawer on its runner's push-to-open version, on the same holes",
  "an aluminium-frame glass shutter hung on the maker's hinge for aluminium frames, its plate on the same grid lines (as K7 and K12)",
  "Tyrox's runner (500 mm, 503 inside, assumed in makers.mjs): with it, Tyrox's drawers and the wooden-box systems (Actro 5D, Tyrox telescopic) fit only the 560 deep storage units",
];
