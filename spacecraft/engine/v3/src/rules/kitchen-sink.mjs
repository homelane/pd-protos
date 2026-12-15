// SKU Creator V3, loop K4: the rulebook for the kitchen base box with upright top rails (Atom: "upright top rails, no back,
// on legs" and "upright top rails, back, on legs"): the sink unit and the hob unit. Its own file, so K1's to K3's rules and
// versions stay as they went live; the board, the joints, the grid, the hinges, the drawer systems, the fronts' reveal, the
// G-profile and the Gola channel are the base box's own (src/rules/kitchen-base.mjs, src/rules/kitchen-gola.mjs).
//
// What it is: the base box with its two top rails stood on edge (Nucleus: "Top Vertical Ripper Front" and "Rear", 100 mm
// tall), so the counter top is held stiff where a sink bowl or a hob is cut through it, and the space under the counter
// is clear between them.
//   sink unit  no back (the pipes come through), so a third upright rail at the rear on the bottom keeps the box square
//              (Nucleus: "Bottom Vertical Ripper Rear"); shutters only, no shelves (Nucleus's sink units have none:
//              the bowl and its pipes take the space); one shutter, two shutters, or a blind corner
//   hob unit   a back, its front rail 50 mm (Nucleus), and drawers that pass under it: the top drawer box stays under it
//
// Sources: nucleus (Nucleus's construction rows, as Module Analytics took them apart: the rails' 100 mm, the bottom rear
// rail, no back, the widths homes were sold); assumed (named below).
export const K4_RULES_VERSION = 'K4.2026-12-14.2'; // the sink and hob box (PD, 10 Dec 2026: "Start the next loop")

export const UPRIGHT = {
  rail: { h: 100, src: 'nucleus' }, // each upright rail's height (a 16 mm board on edge)
  bottomRail: { h: 100, src: 'nucleus' }, // the sink unit's rear rail on the bottom, in place of the back
  hobFront: { h: 50, src: 'nucleus' }, // the hob unit's front rail (Handle or Gola), so the top drawer passes under it
  joint: { edge: 8, src: 'assumed' }, // a rail's joint stays this far inside its ends (the bolt and its dowel, 32 mm apart: a 50 mm rail just takes both)
  src: 'nucleus',
};

export const SINK = {
  widths: { S: [500, 600], '(S|S)': [600, 1200], 'B:S': [1050, 1200] }, // Nucleus's, 1 mm steps (PD's width rule)
  usual: { S: [600], '(S|S)': [800, 900, 1000], 'B:S': [1050, 1200] },
  shelves: 0, // the bowl and its pipes take the space (Nucleus's sink units have none)
  bowl: { depth: 450, below: 250, src: 'assumed' }, // a top-mount bowl front to back, and how far it hangs under the counter
  src: 'nucleus',
};

export const HOB = {
  clear: 3, // the top drawer box stays this far under the front rail
  src: 'nucleus',
};

export const K4_ASSUMED = [
  "the upright rails' joint: a cam and bolt on a grid line inside the rail, its dowel 32 mm above it",
  'a sink bowl 450 mm front to back, hanging 250 mm under the counter (the sink itself is chosen with the counter top)',
];
