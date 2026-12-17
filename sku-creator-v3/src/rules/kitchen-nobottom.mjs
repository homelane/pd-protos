// SKU Creator V3, loop K5: the rulebook for the kitchen base box with no bottom panel (Atom: "..., no bottom"). Its own
// file, so K1's to K4's rules and versions stay as they went live; the board, the joints, the grid, the hinges, the drawer
// systems, the fronts' reveal, the G-profile, the Gola channel and the upright rails are the base box's own.
//
// What it is, as Nucleus builds it (Module Analytics took its construction rows apart), in four families:
//   no bottom, no back   (semi-modular, "NBB") the sides run to the floor under a civil platform; flat top rails, and two
//                        100 mm upright rails at the back, one under the top and one at the floor; fronts to 10 mm off it
//   cylinder unit        (G1S, G2S, the blind corner BBCG1S) the gas cylinder stands on the floor: no bottom, a back with
//                        the same two rear rails in front of it, on a 100 mm skirting; flat or upright top rails
//   sink, no bottom      (S1S, S2S) K4's sink unit with two flat rails in place of the bottom; or, semi-modular, its sides
//                        to the floor with the two rear rails
//   frame and shutter    (semi-modular, BF&S, BF&2S) a frame 300 mm deep: two side frames and a top, fixed to the civil
//                        platform; no back, no bottom
// The counter (PD's grid, one run): a box with no bottom is the base box above the plinth, its sides carried on to the
// floor in place of the legs, so its counter lands with the run's. Nucleus's own H for these is the height from the floor;
// its fronts are read at H + the plinth and set down by it, so a skirting unit's fronts are a legged unit's.
export const K5_RULES_VERSION = 'K5.2026-12-14.2'; // the no-bottom box (PD, 10 Dec 2026: "Start the next loop")

export const K5 = {
  floorGap: 10, // a side frame, a back and the fronts stop this far off the floor (Nucleus: z = 10)
  backRail: { h: 100, src: 'nucleus' }, // the rear upright rails ("Back Vertical Ripper Top", "Bottom")
  frame: { D: 300, src: 'nucleus' }, // the semi-modular frame's depth
  shelves: 0, // none in any of them in Nucleus (the cylinder, the sink, the civil platform's own shelf)
  src: 'nucleus',
};

export const K5_ASSUMED = [
  "the sides carried to the floor so the counter lands with the run's (Nucleus draws these from the floor at their own H)",
  "a 150 mm skirting unit built for the run's 100 mm plinth",
];
