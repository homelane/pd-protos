// SKU Creator V3, loop K6: the rulebook for the kitchen base L corner unit (Nucleus BLC2S: Base Cabinet L Corner, 2
// shutters; Atom's look L:S1). Its own file, so K1's and K2's rules and versions stay as they went live. The board, the
// joints, the grid, the hinges, the fronts' reveal and the G-profile are the base box's own (src/rules/kitchen-base.mjs).
//
// What it is: one carcass in the corner of two walls, two arms of the same width W meeting at the back, each 560 deep, so
// its footprint is an L; two end panels, an L-shaped bottom and top, two backs; a folding door of two leaves on the inside
// corner (the leaf on the first arm hung on its end panel, the second leaf hung on the first and folding onto it), bare
// with an L-shaped adjustable shelf, or with Hettich's Cargo three-quarter carousel on a pole (PD, 10 Dec 2026, one of the
// three corner fittings HomeLane sells: "These are the ones we sell"; "It doesn't have all the styles that I gave you").
//
// Coordinates, mm: x from the left wall to the right (0 to W), y up (0 to H), z from the back wall forward (0 to W). The
// walls meet at x = 0, z = 0; the first arm runs along the back wall (x 0 to W, z 0 to D), the second along the left wall
// (x 0 to D, z 0 to W); the open corner is x and z beyond D.
export const K6_RULES_VERSION = 'K6.2026-12-14.3'; // the L corner, bare or with the carousel (PD, 10 Dec 2026)

export const LRULES = {
  // the widths homes bought (Atom, BLC2S family, 12 months to 28 Nov 2026): 900 and 950 carry most of the pieces; 800 to
  // 1,200 in 1 mm steps (DesignCafe sold to 1,200); 750 and 650 (a few pieces) move into the range
  widths: [800, 1200], usual: [900, 950], step: 1, widthsSrc: 'sold',
  D: 560, Dsrc: 'sold', // each arm the base box's depth
  // the folding door: the first leaf over the first arm's open face, hung on its end panel; the second leaf over the second
  // arm's, hung on the first by two fold hinges and folding flat onto its face; each leaf a full-overlay door 2 mm short of
  // the panel's outer edge and 2 mm clear of the other leaf at the fold (assumed until Nucleus's BLC2S formulas are read)
  door: { edge: 2, foldGap: 2, minLeaf: 200, fold: { hinges: 'the fold hinges (2 or 3, as the door is tall)', cupFromFold: 22.5 }, src: 'assumed' },
  // an L-shaped adjustable shelf (Atom's L:S1: one shelf), on 4 pins in the end panels and 2 in each back's batten (pins in
  // the end panels only in V3: 2 each), set back from the fronts
  shelves: { max: 3, usual: 1, setback: 20, src: 'sold' }, // 0 to 3 by K1's shutter-unit rule (PD, 10 Dec 2026); homes bought 1
  // Hettich's Cargo three-quarter carousel (article 9219462, the one HomeLane sells): 2 shelves, for a 900 x 900 L corner,
  // 20 kg a shelf, each shelf turning on its own with no centre pole (its seller's page). Hettich publishes its
  // three-quarter carousels for 800 x 800 and 900 x 900 corner base units at 700 mm across (Arena Style, 9079941); 9219462's
  // own sizes are not published where we could read them, so its 700 mm is assumed from that one. With no pole, each tray
  // turns on its own bearing: the lower one screwed to the bottom, the upper one to a fixed L-shaped shelf at the middle
  // grid line (assumed), both bearings on one vertical, a tray's radius and its clearance off each back; the cut-out quarter
  // faces the door when shut, so both leaves close past it; each tray turns on its own once the door is open.
  carousel: {
    name: 'Hettich Cargo three-quarter carousel', article: '9219462', dia: 700, clear: 15, trays: 2, minCarcass: 800,
    bearing: 20, rim: 62, foot: [[0, 0], [40, 0], [0, 40], [-40, 0]],
    published: ["Hettich's three-quarter carousels: for 800 x 800 and 900 x 900 corner base units, 700 mm across (Arena Style, 9079941)", "9219462: 2 shelves, 900 x 900 carcass, 20 kg a shelf, each shelf turning on its own, no centre pole (its seller's page)"],
    assumed: ["9219462's tray size (700 mm across, as Hettich's Arena Style)", "each tray's bearing (20 mm high, 4 screws) and its place (a tray radius and 15 mm off each back)", 'the upper tray on a fixed L-shaped shelf at the middle grid line, joined to the end panels like the base box\'s fixed shelf'],
    src: 'maker',
  },
};

/** an L-corner's arm widths: any width in its range, 1 mm steps */
export const lWidths = () => ({ kind: 'range', min: LRULES.widths[0], max: LRULES.widths[1], step: LRULES.step, usual: LRULES.usual });
