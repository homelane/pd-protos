// SKU Creator V3, loops W2 and W3: the wardrobe's rulebook (Atom: "Wardrobes box: full top, back"). The base box's rules
// (src/rules/kitchen-base.mjs) hold everything not said here; every number with its source.
import { RULES } from './kitchen-base.mjs';

export const W2_RULES_VERSION = 'W2.2026-12-14.2'; // the hinged wardrobe (PD, 10 Dec 2026: "... till all the loops are completed")
// the carcass's heights on the 32 mm grid (H - 16 a multiple of 32) over Nucleus's 1,800 to 2,250 overall, on its 100 mm
// plinth: 1,712 (1,812 overall, six feet), 2,000 (2,100, seven feet: what nearly every home bought) and 2,128 (2,228)
const grid = []; for (let h = 1712; h <= 2150; h += 32) grid.push(h);
export const WARD = {
  heights: grid, usual: [1712, 2000, 2128], src: 'nucleus',
  // Nucleus's F: a 100 mm base under every wardrobe; V3's a plinth board between the sides, flush with the carcass front
  // (assumed), screwed up into the bottom at the ends and the middle
  plinth: { h: 100, setback: 0, screwIn: 50, dia: 4, src: 'nucleus' },
  depths: { standard: [560], shallow: [200, 300] }, depthSrc: 'sold', // Nucleus's 560; the side shutter's 150 to 300
  shelves: { max: 6 },
};
export const WARD_RULES = { ...RULES, box: { ...RULES.box, heights: WARD.heights, H: 2000, D: 560, legs: 0 }, shelves: { ...RULES.shelves, max: WARD.shelves.max } };
export const W2_ASSUMED = [
  'the plinth board flush with the carcass front, screwed up into the bottom at its ends and middle',
];
