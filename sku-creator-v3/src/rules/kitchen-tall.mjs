// SKU Creator V3, loop K12: the rulebook for the kitchen tall unit (Atom: "Tall box: full top, back, on legs"): the base
// box's board, joints, grid, hinges and fronts' reveal, standing on the run's legs, its height the box's (as Nucleus draws
// its housings: the tall box 1,920 to 2,040 over 100 mm legs, so its top meets the wall units' line). What differs is here.
// As Nucleus builds it (Module Analytics took its construction rows apart): a pantry with one fixed shelf at the middle; an
// appliance housing with a fixed shelf under and over each appliance and no back behind it (the appliance breathes), the
// back in two pieces, one under the appliances and one over them.
import { RULES } from './kitchen-base.mjs';

export const K12_RULES_VERSION = 'K12.2026-12-14.2'; // the tall unit (PD, 10 Dec 2026: "... till all the loops are completed")

export const TALL = {
  // on the 32 mm grid: 1,936 for the 1,920 and 1,940 homes bought, 2,032 for 2,040; the mid-tall pantry (MT1S) 1,296 for 1,300
  heights: [1936, 2032], mid: [1296], hsrc: 'pd',
  reach: 1100, // a full-height door's handle: its top 1,100 mm over the floor, where a hand reaches it (assumed)
  fixedMid: { src: 'nucleus' }, // a pantry's fixed shelf at the grid line nearest the middle (Nucleus T1S: one fixed shelf)
  shelves: { max: 6 }, // adjustable shelves in a pantry, 0 to 6 as its height holds (the shutter rule's spacing)
  // the appliances' niches as the makers draw them for a 600 mm housing (typical installation drawings; assumed until a
  // model is chosen): a built-in oven 585 high at least, a built-in microwave 450; each at least 560 wide and 550 deep inside
  bays: { oven: { min: 585, want: 600 }, microwave: { min: 450, want: 470 }, width: 560, depth: 550, src: 'assumed' },
  src: 'nucleus',
};
export const TALL_RULES = { ...RULES, box: { ...RULES.box, heights: TALL.heights, H: TALL.heights[0] }, shelves: { ...RULES.shelves, max: TALL.shelves.max } };
export const K12_ASSUMED = [
  "a full-height door's handle with its top 1,100 mm over the floor",
  "the appliances' niches: an oven at least 585 high, a microwave 450, each 560 wide and 550 deep (typical makers' drawings until a model is chosen)",
];
