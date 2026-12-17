// SKU Creator V3, loop K3: the rulebook for the Gola channel on the kitchen base box (K1's box and K2's box with the
// channel; Atom: "..., Gola channel"). Its own file, so K1's and K2's rules and versions stay as they went live; the rest
// (boards, joints, grid, hinges, drawer systems, fronts' reveal) is the base box's own (src/rules/kitchen-base.mjs).
//
// What it is: a handleless front. An aluminium L profile runs along the top of the box and a C profile in each gap between
// fronts stacked one over another; the hand goes into the channel and pulls the front by its top edge. Both profiles run
// the box's full width across the sides' front edges, so each side is notched where a profile passes, and the front top
// rail (or a full top) sits back behind the L profile.
//
// Sources:
//   nucleus  the channel's size (35 mm high at the top, 36 mm deep) as Nucleus builds today's Gola units (the Base Unit
//            Lab's reading), and every front's formula (data/k3-layouts.json)
//   sold     the profiles HomeLane buys, in Nucleus's hardware list: all Hettich, in any kitchen (no other maker's Gola
//            profile for base units is enabled), each in 6 finishes
//   PD       the 3-drawer stack's C channel under the top drawer (10 Dec 2026)
export const K3_RULES_VERSION = 'K3.2026-12-14.2'; // the Gola channel on K1's and K2's boxes (PD, 10 Dec 2026)

export const GOLA = {
  top: { h: 35, depth: 36 }, // the L profile's channel at the top of the box
  mid: { minGap: 20, depth: 36 }, // a C profile in each gap of 20 mm or more between stacked fronts
  grip: { min: 20 }, // every front needs a channel at least this tall above it to be gripped
  notch: true, src: 'nucleus',
  profiles: {
    maker: 'hettich', makerName: 'Hettich',
    L: { name: 'Gola profile, L type (top)', article: '9283516', length: 3000 },
    C: { name: 'Gola profile, C type (between fronts)', article: '921279700', length: 3000 },
    coverL: ['921256500', '921256600'], coverC: ['921256300', '921256400'], connector: '9333566',
    finishes: { silver: ['9283516', '921279700'], black: ['9299225', '9299226'], gold: ['934562900', '934562100'], 'rose gold': ['934562800', '934562000'], 'stainless steel': ['9299222', '9299221'], 'dark champagne': ['9310427', '9310426'] },
    src: 'sold',
  },
  assumed: ["the profiles' section (Hettich does not publish it where we could read it): the channel at Nucleus's 35 x 36 mm", 'each profile held by its end covers and the connector set, no screws into the sides beyond them'],
};
