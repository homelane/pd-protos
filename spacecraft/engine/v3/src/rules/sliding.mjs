// SKU Creator V3, loop W3: the sliding wardrobe's rulebook. The wardrobe is two or three bare wardrobe boxes (loop W2's,
// open, no fronts) side by side, bolted together, with the sliding system's tracks across them and the doors in the
// tracks' lanes; its internals are loop WI's, per box. Every number with its source: 'nucleus' (Nucleus's own front
// formulas: INSW-2DR, INSW-3DR, OLSW-2DR-LSE-DC, OLSW-3DR-DC), 'sold' (Atom's sizes), or 'assumed'.
export const W3_RULES_VERSION = 'W3.2026-12-14.2';
export const SLIDE = {
  // what homes bought (Atom): 2 doors 1,500 to 2,200 wide, 3 doors 2,250 to 3,000; 600 deep (450 to 600 sold)
  widths: { 2: [1500, 2200], 3: [2250, 3000] }, usual: { 2: [1500, 1800, 2100], 3: [2250, 2400, 3000] }, src: 'sold',
  depths: [600, 560], // 600 nearly always; 560 as the hinged box (sold 450 to 600: under 560 a hanger has no room)
  // a box at most 1,200 wide (its top and bottom from one board, a man can carry it), at least 400 (assumed)
  box: { min: 400, max: 1200, src: 'assumed' },
  // the boxes bolted side by side: 4 connector bolts through the two sides, 100 in from each edge (assumed)
  connector: { n: 4, fromEdge: 100, dia: 5, src: 'assumed' },
  // inset doors (Nucleus): inside the box's outer sides, each (inside width / doors) + 12.5 at an outer door and + 25 at a
  // middle one (so each two overlap 25), the inside height less 30 for the tracks, 7 over the bottom
  inset: { overlap: 25, trackGap: 30, bottom: 7, src: 'nucleus' },
  // overlay doors (Nucleus, DesignCafe's): in front of the boxes, (W / doors) + 25 (2 doors) or + 30 (3), the box's
  // height and 30 down over the plinth
  overlay: { more: { 2: 25, 3: 30 }, below: 30, src: 'nucleus' },
  // the track: 2 lanes, each 35 deep, its front 5 behind the box's front (inset) or 5 in front of it (overlay); screwed
  // every 300 into each box's top and bottom, 50 from a box's ends (assumed until the system's maker is chosen)
  track: { lanes: 2, lane: 35, inset: 5, every: 300, fromEnd: 50, dia: 4, depth: 12, top: 23, src: 'assumed' },
  door: { t: 18, maxW: 1200, maxH: 2400, src: 'assumed' }, // a door from one 2,440 x 1,220 board, its edges trimmed
  // what a hanger needs behind the doors' lanes (WI's 500)
  hangDepth: 500,
};
export const W3_ASSUMED = [
  'each box 400 to 1,200 wide, bolted to the next with 4 connectors',
  "the track's 2 lanes 35 deep, 5 behind the box front (inset) or in front (overlay), screwed every 300",
  'a door at most 1,200 x 2,400 (one board)',
  "overlay doors hung from a top track on the boxes' top front edge",
];

// the layouts: two or three doors, inset (HomeLane's INSW) or overlay (DesignCafe's OLSW); the fronts are Nucleus's own
// formulas on a 16 mm box, for the layout's picture (the doors themselves are worked out by src/sliding.mjs)
const IN2 = [{ name: 'Left door', kind: 'door', w: '((W-32)/2)+12.5', h: 'H-62', x: '16', z: '23' }, { name: 'Right door', kind: 'door', w: '((W-32)/2)+12.5', h: 'H-62', x: '(W/2)-12.5', z: '23' }];
const IN3 = [{ name: 'Left door', kind: 'door', w: '((W-32)/3)+12.5', h: 'H-62', x: '16', z: '23' }, { name: 'Middle door', kind: 'door', w: '((W-32)/3)+25', h: 'H-62', x: '16+((W-32)/3)-12.5', z: '23' }, { name: 'Right door', kind: 'door', w: '((W-32)/3)+12.5', h: 'H-62', x: 'W-16-((W-32)/3)-12.5', z: '23' }];
const OV2 = [{ name: 'Left door', kind: 'door', w: '(W/2)+25', h: 'H', x: '0', z: '0' }, { name: 'Right door', kind: 'door', w: '(W/2)+25', h: 'H', x: '(W/2)-25', z: '0' }];
const OV3 = [{ name: 'Left door', kind: 'door', w: '(W/3)+30', h: 'H', x: '0', z: '0' }, { name: 'Middle door', kind: 'door', w: '(W/3)+30', h: 'H', x: '(W/3)-30', z: '0' }, { name: 'Right door', kind: 'door', w: '(W/3)+30', h: 'H', x: '((W/3)*2)-30', z: '0' }];
export const SLIDE_LAYOUTS = [
  { key: '2', label: 'Two sliding doors', box: 'wardrobe', openings: { Inset: { code: 'INSW-2DR', fronts: IN2 }, Overlay: { code: 'OLSW-2DR-LSE-DC', fronts: OV2 } }, widths: { min: SLIDE.widths[2][0], max: SLIDE.widths[2][1], usual: SLIDE.usual[2] } },
  { key: '3', label: 'Three sliding doors', box: 'wardrobe', openings: { Inset: { code: 'INSW-3DR', fronts: IN3 }, Overlay: { code: 'OLSW-3DR-DC', fronts: OV3 } }, widths: { min: SLIDE.widths[3][0], max: SLIDE.widths[3][1], usual: SLIDE.usual[3] } },
];
