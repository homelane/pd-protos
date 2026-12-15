// SKU Creator V3, loop W5: the TV unit's rulebook. PD, 13 Dec 2026: "It should not feel like one cohesive unit, but like a set
// of boxes put together"; "a simple drawer box or an open box ... put them together without making it feel like it's clunky
// or heavy, or there's a repetition of wood"; "One shell with dividers, 200 upwards, go ahead".
// One shell (two end sides, one bottom, one full top, one back) with a single divider between bays, never two sides back to
// back; each bay open, drawers or a shutter, its contents built by V3's own base box builder (src/unit.mjs) on W4's layouts
// (src/rules/storage.mjs), on W2's plinth or hung. Every number here says where it comes from; the rest is W4's and the base
// box's (src/rules/kitchen-base.mjs SOURCES).
import { RULES } from './kitchen-base.mjs';
import { STORE } from './storage.mjs';
import { WALL } from './kitchen-wall.mjs';
import { MAKERS } from '../makers.mjs';

export const W5_RULES_VERSION = 'W5.2026-12-15.4'; // .2: flap-down and lift-up bays, drawers preferred

export const TVU = {
  // a bay: 200 mm and up in 50 mm steps (PD, 13 Dec 2026: "200 and upwards"; the 50 mm step assumed with it), a drawer bay or
  // a shutter bay at most 600 wide (PD: "600 is quite large"); an open bay any width the shell takes, a should over 900 (W4's
  // widest open unit sold) for its shelves' span
  bay: { min: 200, step: 1, maxFront: 600, openShelfSpan: 900, src: 'pd', stepSrc: 'pd', // 1 mm (PD, 14 Dec 2026: a min/max and a 1 mm step for every unit; the 50 was assumed)
    openSrc: 'sold (W4)' },
  // the narrowest drawer: the drawer box at least 150 mm (V3's K1 must), so the bay's inside at least 150 plus the maker's
  // allowance (MAKERS[m].bottomFromInside, the maker's): worked out per maker, never one number (PD asked what it is: it is
  // the maker's runner and box, not a size we pick)
  drawerBox: { least: 150, src: 'V3 K1' },
  // PD, 13 Dec 2026: "250 is okay for the drawers": a drawer bay at least 250 mm, between dividers or at an end. At an end
  // the end side is a whole board, so a 250 bay's drawer box comes 0.5 mm under V3's 150 (149.5 on InnoTech): taken as
  // the maker's box for that inside, within 1 mm of the least (PD's 250 over the 50 mm step's 300)
  drawerBay: { min: 250, within: 1, src: 'pd' },
  // the shell: at most one 8 x 4 sheet's length less its trims for the top, the bottom and the back in one piece (sheets
  // are 2440 x 1220, PD 19 Oct 2026; 40 mm for trimming assumed)
  shell: { maxW: 2400, src: 'sheet 2440 (PD), 40 trim assumed' },
  // bays per shell: 2 to 6 (one bay is W4's storage unit; six at 200 is the 1,200 floor of the usual TV units, assumed)
  bays: { min: 2, max: 12, src: 'pd' }, // as many as the sheet takes at the narrowest bay (2400 / 200): PD, 15 Dec 2026, "all the presets we created now, we should just put them in V3 by default. There are no rules that block them" (was 6, assumed)
  // heights and depths: W4's (homes bought them), the TV unit's usual ones offered first
  heights: STORE.heights, usualHeights: [208, 400, 432], depths: STORE.depths, usualDepths: [380, 430],
  // the divider: one carcass board, the base box's, from the bottom to the top, in front of the back, flush at the front
  // (its edge carries two fronts at half overlay), joined top and bottom with the base box's joints (jointPlaces)
  divider: { board: RULES.board.carcass, setback: 0, src: 'pd (single divider); flush front assumed' },
  // fronts: full overlay on an end side; on a divider each front covers half the divider less half the gap, so every gap
  // between two fronts, side by side or stacked, is the base box's one gap (Nucleus's 2 mm): one even shadow line
  fronts: { gap: RULES.fronts.gap, reveal: RULES.fronts.reveal, src: 'nucleus' },
  // a door hinged on a divider: the maker's half-overlay hinge (Hettich Sensys, the half-overlay crank), its plate on the
  // divider where a full-overlay door's plate would be; the crank's number is not in V3's maker data yet
  halfHinge: { name: 'half-overlay hinge (the crank for a front on half a 16 mm divider)', src: 'assumed' },
  // a divider drilled on both faces: two holes facing each other meet when their depths add to more than the board less a
  // 2 mm web; shelf pins at one place share one hole through the divider
  web: { least: 2, src: 'assumed' },
  // where the later bay's runner or shelf pin holes on a divider meet the other face's, they move to the next system hole
  // along the depth (32 mm on), assumed until the maker's drawing shows a second screw position
  runnerOffset: { step: RULES.system32.pitch, src: 'assumed' },
  // on the floor: W2's plinth (the end sides to the floor, a plinth board at the front screwed up into the bottom); a shell
  // over 1,200 wide has a second plinth board at the rear (assumed: the bottom's span on a front board only)
  plinth: { ...STORE.plinth, rearOver: 1200, screwEvery: 600, rearSrc: 'assumed' },
  // hung: the wall unit's hangers (K7's, each 65 kg, assumed there) on the end sides, and on a divider wherever the span
  // between two hangers would pass 900 mm (assumed)
  hang: { ...WALL.hanger, span: 900, spanSrc: 'assumed' },
};

/** the narrowest bay a maker's drawer fits: its inside (bay less its boards) at least the box's least plus the maker's allowance */
export function drawerBayMin(maker, ends = 0) {
  const t = RULES.board.carcass, allow = MAKERS[maker]?.bottomFromInside ?? 76.5, inside = TVU.drawerBox.least + allow;
  // a bay's boards: a whole end side for each end it has, half a divider on each other side
  const boards = ends * t + (2 - ends) * t / 2, need = inside + boards;
  if (need <= TVU.drawerBay.min + TVU.drawerBay.within) return Math.max(TVU.bay.min, TVU.drawerBay.min);   // PD's 250
  return Math.max(TVU.bay.min, Math.ceil(need / TVU.bay.step) * TVU.bay.step);
}

// the bay kinds, in PD's order of preference (13 Dec 2026: "typically, our preference will be drawers. I think that's the most
// versatile one. Else ... horizontal doors with the hinges at the bottom or at the top, not the side ... or they're open"):
// drawers first, then a flap-down (hinged at the bottom), a lift-up (hinged at the top), open; a side-hinged shutter last.
// Each is built on a W4 layout (W4's fronts from Nucleus, data/storage-layouts.json); a flap-down and a lift-up take W4's
// one-shutter front (S) turned to open down or up.
export const KINDS = {
  drawers: { label: 'Drawers', layout: (n) => (n === 1 ? 'D' : n === 2 ? '[D/D]e' : '[D/D/D]e'), most: 3 },
  flapdown: { label: 'Flap-down', layout: 'Fd', from: 'S', front: 'flap' },
  liftup: { label: 'Lift-up', layout: 'Lu', from: 'S', front: 'lift' },
  open: { label: 'Open', layout: 'O' },
  shutter: { label: 'Shutter', layout: 'S' },
};
export const PREFERRED = Object.keys(KINDS); // drawers, flapdown, liftup, open, shutter (PD, 13 Dec 2026)
export const bayLayout = (b) => (b.kind === 'drawers' ? KINDS.drawers.layout(b.n ?? 1) : KINDS[b.kind].layout);
export const bayWord = (b) => (b.kind === 'open' ? `O${b.shelves ? b.shelves : ''}` : b.kind === 'shutter' ? 'S' : b.kind === 'flapdown' ? 'F' : b.kind === 'liftup' ? 'U' : `D${b.n ?? 1}`);

// a flap-down bay: one front hinged at its bottom edge on two flap hinges (cup in the front, plate on the bottom), held open
// level by a flap stay on the bay's side (one stay, two over 450 mm wide or over the stay's weight); handle or push latch at
// its top edge, a G-profile above it. A lift-up bay: K11's stay lift (picked by power factor), its handle or push latch at
// the bottom edge, a G-profile under it. Both at least W4's narrowest shutter. The numbers are typical figures until the
// makers' drawings come (assumed), as K11's are.
export const FLAP = {
  min: 300, minSrc: 'sold (W4 shutter)',
  hinge: { n: 2, fromEnds: 100, cupFromEdge: 22.5, cupDia: 35, cupDepth: 13, plate: { fromFront: 37, spacing: 32, dia: 5, depth: 12 } },
  stay: { u: [37, 69], fromTop: 60, dia: 5, depth: 12, arm: { fromEdge: 50, fromTop: 40, dia: 5, depth: 10 }, kg: 4, oneUpTo: 450 },
  kgm2: 12.5, // an 18 mm board front, as K11's
  src: 'assumed',
};
export const LIFTUP = { min: 300, minSrc: 'sold (W4 shutter)', clear: 'nothing on the unit over a lift-up bay: its front swings up over the top' };

// later passes, said and not built
export const LATER = [
  'a glass and aluminium shutter bay is the front type layer (FX) over a shutter bay, as on W4: not a bay kind of its own',
  'a Gola or G-profile channel across the shell (the shell takes Handle and push to open; G-profile where every front bay has it)',
];

export const W5_ASSUMED = [
  `the 50 mm step of a bay's width (PD gave 200 and up)`,
  `${TVU.shell.maxW} mm the widest shell (one sheet less 40 mm trim)`,
  'the divider flush with the front edge',
  `a door on a divider on the maker's half-overlay hinge, its crank not in V3's maker data yet`,
  `a runner or shelf pins whose holes meet the other face's moved to the next system hole ${TVU.runnerOffset.step} mm along the depth`,
  `a ${TVU.web.least} mm web left between two holes facing each other through a divider`,
  `a second plinth board at the rear of a shell over ${TVU.plinth.rearOver} mm; plinth screws every ${TVU.plinth.screwEvery} mm`,
  `a hanger on a divider wherever two hangers would be over ${TVU.hang.span} mm apart`,
  '2 to 6 bays a shell',
  `a flap-down's two flap hinges ${FLAP.hinge.fromEnds} mm in from its ends, its stay ${FLAP.stay.fromTop} mm under the top, one stay up to ${FLAP.stay.oneUpTo} mm wide and ${FLAP.stay.kg} kg, two over`,
  "a lift-up's stay lift by K11's power factor ranges, assumed there",
];
