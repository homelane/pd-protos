// SKU Creator V3: the hardware makers, as profiles. One maker across a kitchen (PD, 8 Dec 2026), so a kitchen's order
// names its maker and every drawer and hinge in it is worked out from that maker's numbers: the runner's screw holes on
// the side panel, the runner length for the box's depth, the drawer box's size. A module never stores holes.
// Numbers are the makers' own published figures, from SKU Creator V2's docs/construction-research/kitchen-hardware.json
// (each with its URL there); what a maker does not publish is marked assumed and named in `unknown`.
export const MAKERS = {
  hettich: {
    name: 'Hettich InnoTech', system: 'InnoTech / InnoTech Atira on Quadro V6, Silent System (metal-side drawer)', kind: 'doublewall',
    // Hettich's standard drawer platform. HomeLane sells InnoTech in silver (Nucleus, live for HomeLane: normal and pot and pan
    // drawer sets, 350 and 470 mm, 30 kg); DesignCafe also InnoTech Atira. InnoTech and Atira share the Quadro runner and
    // its holes. docs/hardware.md has the sources and what is drawn by eye.
    tier: 'standard', softClose: 'Silent System, in the Quadro runner (maker)',
    look: { top: 'round', sideT: 13, color: 0xb9bdc2, metal: 0.55, railFrom: 999, src: "Hettich's InnoTech Atira technical briefing (video) and catalogue" },
    sells: { homelane: ['InnoTech silver, normal and pot and pan sets, 350 and 470 mm, 30 kg'], designcafe: ['InnoTech silver 70 and 144, 350 to 620 mm', 'InnoTech Atira silver 70 and 144, 470 mm'] },
    lengths: [260, 300, 350, 420, 470, 520],
    // the runner's cabinet member: screw holes from the side panel's front edge, by nominal length (maker)
    holes: { 260: [37, 197], 300: [37, 197], 350: [37, 197], 420: [37, 261], 470: [37, 293], 520: [37, 293] },
    // the inside depth each length needs (maker: Quadro V6 table, the larger of its two columns)
    minDepth: { 260: 288, 300: 324, 350: 374, 420: 444, 470: 494, 520: 544 },
    // drawer bottom width from the inside width, 16 mm sides (maker: LB - 2 x 12.5 - 51.5)
    bottomFromInside: 76.5,
    sides: [70, 144, 176], // drawer side heights (maker)
    loads: [30, 50],
    // the runner's height above its drawer front's bottom edge: drawn by Hettich, not published as a figure (assumed, as V2)
    runnerAbove: 50, member: 35,
    unknown: ["the runner's height on the side panel (drawn, not published as a figure)"],
  },
  // Hettich AvanTech YOU on Actro YOU / Quadro YOU runners: Hettich's premium drawer platform (Hettich India calls it its
  // "premium linear drawer system"). Published (AvanTech YOU catalogue 2020, SKU Creator V2 docs/construction-research):
  // lengths, holes 37 mm then b1 160, 224 or 256 (all on the 32 mm grid), inside depth NL + 3, bottom width LB - 24,
  // side heights 77, 101, 139, 187, 251, loads 10 to 70 kg. HomeLane sells it in anthracite, H101 and H187, 350 and 500 mm.
  'hettich-avantech': {
    name: 'Hettich AvanTech YOU', system: 'AvanTech YOU on Actro YOU / Quadro YOU, Silent System (slim metal-side drawer)', kind: 'doublewall',
    tier: 'premium', softClose: 'Silent System, in the Actro YOU / Quadro YOU runner (maker)',
    look: { top: 'flat', sideT: 13, color: 0x3d4045, metal: 0.45, railFrom: 999, src: "Hettich's AvanTech YOU assembly animation (video) and catalogue 2020" },
    sells: { homelane: ['AvanTech YOU anthracite H101 and H187, 350 and 500 mm, 30 kg', 'AvanTech YOU narrow pull-out H101 + H187, 500 mm'], designcafe: ['AvanTech YOU anthracite H101, H187, H251, 500 mm, 40 kg'] },
    lengths: [270, 300, 350, 400, 450, 500, 550, 600],
    holes: { 270: [37, 197], 300: [37, 197], 350: [37, 261], 400: [37, 261], 450: [37, 293], 500: [37, 293], 550: [37, 293], 600: [37, 293] },
    minDepth: { 270: 273, 300: 303, 350: 353, 400: 403, 450: 453, 500: 503, 550: 553, 600: 603 }, // NL + 3 (maker)
    bottomFromInside: 24, // LB - 24 (maker)
    sides: [77, 101, 139, 187, 251], // (maker)
    loads: [10, 30, 40, 70], // Quadro YOU 10 and 30, Actro YOU 10, 40 and 70 (maker)
    // the runner's height: drawn by Hettich (19 and 9 without labels), not published as a figure; Atira's numbers kept
    runnerAbove: 50, member: 35,
    unknown: ["the runner's height on the side panel (drawn, not published as a figure)"],
  },
  hafele: {
    name: 'Häfele', system: 'Matrix Box P (metal-side drawer)', kind: 'doublewall',
    lengths: [270, 300, 350, 400, 450, 500, 550],
    // first hole 37 mm; the second hole's spacing for 450 to 550 is printed as 256 or 288 (not legible which): 37 + 256
    // taken, both on the 32 mm grid (maker, partly)
    holes: { 270: [37, 197], 300: [37, 261], 350: [37, 261], 400: [37, 261], 450: [37, 293], 500: [37, 293], 550: [37, 293] },
    minDepth: { 270: 273, 300: 303, 350: 353, 400: 403, 450: 453, 500: 503, 550: 553 }, // NL + 3 (maker)
    bottomFromInside: 62, // ICW - 62 (maker)
    sides: [60, 92],
    loads: [35, 50],
    runnerAbove: 50, member: 31,
    unknown: ["the runner's height on the side panel", 'whether the 450 to 550 runners\' rear hole is 256 or 288 behind the first'],
  },
};

// Tyrox (PD, 10 Dec 2026: "Add Tyrox as a third maker alongside Häfele"). Tyrox publishes only its drawer's 500 mm length
// and 35 kg load (tyrox.in, SKU Creator V2 docs/construction-research/kitchen-hardware.json); every other number here is
// ASSUMED from the 32 mm system convention Hettich and Häfele both follow, until Tyrox's own drawings come (the trademark
// is Homevista's, so they can be asked for inside the group). `assumed` names each; the check K1.maker.data reports them.
MAKERS.tyrox = {
  name: 'Tyrox', system: 'Tyrox metal-side drawer (numbers assumed but its length and load)', kind: 'doublewall',
  lengths: [500],
  holes: { 500: [37, 293] },
  minDepth: { 500: 503 },
  bottomFromInside: 62,
  sides: [86, 118],
  loads: [35],
  runnerAbove: 50, member: 31,
  published: ['length 500 mm', 'load 35 kg'],
  assumed: ['runner screw holes (37 and 293 mm from the front)', 'inside depth needed (503 mm)', 'drawer box width (inside width less 62 mm)', 'drawer side heights (86, 118 mm)', "the runner's height on the side panel"],
  unknown: ['every drawing: Tyrox publishes no installation numbers'],
};

// Runners for wooden drawer boxes (PD, 10 Dec 2026: "What happens if there are channels, both telescopic or undermount?").
// The same kitchen rule holds: one maker and one drawer system across a kitchen, so each is a profile of its own.
//
// Hettich Actro 5D, an undermount runner under a wooden box. Published: lengths 250 to 750, loads 10/40/70 kg, and the
// same cabinet holes as Actro YOU (37 mm from the front, then b1 = 256 for 450 to 650: 37 and 293), all on the 32 mm grid
// (Hettich AvanTech YOU catalogue 2020, Actro 5D folder 2023). Its wooden box deduction and inside depth are not read.
MAKERS['hettich-actro'] = {
  name: 'Hettich Actro 5D', system: 'Actro 5D undermount runner, wooden drawer box', kind: 'undermount',
  lengths: [450, 500, 550],
  holes: { 450: [37, 293], 500: [37, 293], 550: [37, 293] },
  minDepth: { 450: 463, 500: 513, 550: 563 },
  bottomFromInside: 10, // the wooden box's outside width: inside width less 10 (assumed: 5 mm a side for the runner's play)
  sides: [86, 118, 150], // wooden box side heights, made to suit (assumed standard set)
  loads: [10, 40, 70],
  runnerAbove: 10, member: 28, // the runner sits under the box: its holes 5 mm below the box's bottom (assumed)
  published: ['lengths 250 to 750', 'loads 10, 40, 70 kg', 'cabinet holes 37 and 293 mm from the front (as Actro YOU)'],
  assumed: ['inside depth needed (length + 13 mm)', 'wooden box width (inside width less 10 mm)', 'box side heights (86, 118, 150 mm)', "the runner's height under the box"],
};
// Tyrox telescopic channel, ball-bearing, fixed to the box's side. Tyrox publishes soft close, 3 ball-bearing strips and
// 50k cycles only; every number here is ASSUMED from the common 45 mm channel (12.7 mm thick a side) on the 32 mm grid.
MAKERS['tyrox-tele'] = {
  name: 'Tyrox telescopic', system: 'Tyrox ball-bearing telescopic channel, wooden drawer box (numbers assumed)', kind: 'telescopic', softClose: 'soft close (maker)',
  lengths: [450, 500],
  holes: { 450: [37, 293], 500: [37, 293] },
  minDepth: { 450: 453, 500: 503 },
  bottomFromInside: 25.4, // 12.7 mm channel each side (assumed: the common 45 mm channel)
  sides: [86, 118, 150],
  loads: [35],
  runnerAbove: 45, member: 45, // the channel's centre 30 mm above the box's bottom (assumed)
  published: ['soft close', '3 ball-bearing strips', '50k cycles'],
  assumed: ['lengths (450, 500 mm)', 'channel screw holes (37 and 293 mm from the front)', 'inside depth needed (length + 3 mm)', 'drawer box width (inside width less 25.4 mm: 12.7 mm channel a side)', 'box side heights (86, 118, 150 mm)', "the channel's height on the box side"],
  unknown: ['every drawing: Tyrox publishes no installation numbers'],
};

/** the longest runner a maker makes that fits the box's inside depth */
export function runnerFor(maker, insideDepth) {
  const M = MAKERS[maker];
  const fit = M.lengths.filter((L) => (M.minDepth[L] ?? Infinity) <= insideDepth + 0.01);
  if (!fit.length) return null;
  const L = Math.max(...fit);
  return { length: L, holes: M.holes[L], minDepth: M.minDepth[L] };
}
