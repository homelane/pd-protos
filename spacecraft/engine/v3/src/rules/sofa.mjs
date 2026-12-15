// SKU Creator V3, loop L1: the sofa's rulebook (PD, 12 Dec 2026: "pick up any of the sofas in the HomeLane store and run
// multiple passes at it to make it as photoreal as possible, including the fabric detailing. Pick a three-seater sofa first
// ... that particular sofa gets built as a variable unit that we can place in any system as a three-seater sofa"; then the
// same day: "the biggest difference in our sofa is the puffiness and the realism in it ... a very similar puffiness in the
// system ... a similar treatment to three further sofas, especially one [single seater] ... some decent coverage of
// materials").
//
// One builder (src/sofa.mjs) makes every sofa from the kinds below: an arm, a back, a seat, legs, a cover, an accent, the
// throws. Each kind was read off one HomeLane Store sofa (its photos and dimension sheet, kept in V3's .data/sofa/photos),
// and a model is one store sofa as sold: its kinds and its size. Any kind goes with any other, at any size the rules allow.
// The sofas read:
//   capria   Durian Capria Brown Fabric 3 Seater (FUR-0101-000357-000): tweed, block arms, loose backs, steel V legs
//   martha   Durian Martha Beige Premium Leatherette 3 Seater (FUR-0101-000368-002): leatherette, rolled arms with wood
//            inlays, stitched pillow backs, walnut legs
//   verdant  Verdant Sofa, Velvet Berry Wine, Single Seater (FUR-0101-000118-033): velvet, flared piped arms, one tufted
//            back, splayed oak legs
//   cassidy  Durian Cassidy Green Leather (FUR-0101-000375-000): nubuck, overstuffed pillow-top arms, tufted puffy backs
// Every number with its source:
//   store   the sofa's own dimension sheet (Capria, Martha, Cassidy) or the store's listing
//   photo   measured off the store's photos at the sheet's scale
//   sold    the HomeLane Store's sofas with a size read (SKU Creator V2's staged pages): their spread, by seats
//   assumed Claude's, from the photos or common upholstery practice, until a maker's drawing says otherwise
// Plain data, no imports: the page runs it as it is (served at /src/rules/sofa.mjs).

export const L1_RULES_VERSION = 'L1.2026-12-13.1';

// What L1 builds (PD, 13 Dec 2026, after the Cassidy's arms came out wrong by numbers and by a cloth simulation: "We will
// not build any more sofas right now using the sofa builder. We will eventually come to building some of the homelane
// sofas in this structure, but not some of the ones which are draped, quilted, or slouchy"):
//   paused  no new sofa is started for now: the sofa maker refuses a new job until PD lifts it (the four built stay)
//   builds  the standard sofas of HomeLane's catalogue, whose look is their shape: boxy, tailored, rolled or flared arms,
//           cushions that hold their form; each built as its own sofa from the kinds, never a copy of one sold elsewhere
//   out     a sofa whose look comes from draped, quilted or slouchy upholstery (a cover that hangs, folds or slumps): kinds
//           of boxes made soft can't make it (the Cassidy's arms, two tries by numbers and two by Blender's cloth, 13 Dec
//           2026). It needs the maker's 3D model or a scan; until then it shows its store photos, no 3D. The maker's
//           proposal says when a sofa is out, and the job stops there
export const SCOPE = {
  paused: { since: '2026-12-13', by: 'PD', text: 'No new sofas are built for now (PD, 13 Dec 2026)' },
  builds: ['boxy', 'tailored', 'rolled', 'flared'],
  out: ['draped', 'quilted', 'slouchy'],
  outText: 'Draped, quilted or slouchy upholstery is out of what L1 builds: it needs the maker\'s 3D model or a scan, and shows its store photos until then',
  src: 'PD',
};

export const SOFA = {
  // overall sizes by seats, from the store's sofas (recliners and loungers left out), 10th to 90th percentile and the
  // ends: 1 seat 813 to 1,067 wide (660 to 1,170), 2 seats 1,219 to 1,810 (to 2,000), 3 seats 1,676 to 2,240 (to 2,500);
  // depth 813 to 1,020 on most; height 787 to 970 on most. The ranges are the spread, the standard each seat count's model
  size: {
    1: { W: { min: 700, max: 1250, std: 1067 }, D: { min: 760, max: 1050, std: 813 }, H: { min: 740, max: 1020, std: 900 }, model: 'verdant' },
    2: { W: { min: 1200, max: 2100, std: 2070 }, D: { min: 800, max: 1100, std: 1010 }, H: { min: 740, max: 1020, std: 1000 }, model: 'cassidy' },
    3: { W: { min: 1700, max: 2600, std: 2440 }, D: { min: 850, max: 1100, std: 1060 }, H: { min: 760, max: 1020, std: 890 }, model: 'capria' },
    step: 10, src: 'sold',
  },
  seatH: { min: 400, max: 500, std: 480, src: 'store', rangeSrc: 'assumed' },
  // the seat between the arms a person: the Capria gives 627 (1,880 of three), the Martha 487 (1,460, its sheet), the
  // narrowest three-seater the store sells; under 480 is a squeeze for an adult (assumed from that)
  seatPerPerson: { min: 480, src: 'sold' },
  // the usable seat depth, cushion front to back cushion: the Capria 560, the Martha 520, the Cassidy 510 (their sheets);
  // 500 to 620 sits well (assumed)
  seatDepth: { min: 500, max: 620, src: 'store', rangeSrc: 'assumed' },
  // a seat cushion wider than 1,050 sags and creases (assumed)
  cushionMax: 1050,

  // PUFFINESS. Every soft part's shape is a rounded box swollen into a pillow: its faces crown (mm at the middle), the crown
  // either a dome (plateau m 2) or a full, flat-topped swell falling off at the seam (m 3 to 4, the overstuffed look), its
  // edges rounded (radius), its cover loose by `wrinkle` mm, gathering in creases at the corners (`creases`, mm deep) and
  // pulled in at tufts and stitched channels. Each kind below carries its own, read off its sofa's photos (photo): how a
  // part swells under its cover is the realism PD asked for (12 Dec 2026)

  arm: {
    // the Capria's: a tailored block, 280 wide (2,440 less its 1,880 seat), squarish edges (photos 1, 5). Its top 765: measured on
    // store photo 1 at the seat's own scale (1,880 between the arms is 630 px), it rises 286 above the seat's front edge, which
    // stands at the sheet's 480 (12 Dec 2026, PD: the seat height against the arms; was ~720 read by eye)
    block: { label: 'Block arm (the Capria)', w: 280, h: 765, radius: 34, crown: 3, src: 'store', hSrc: 'photo' },
    // the Martha's: 165 wide (1,790 less its 1,460 seat), 615 high (its sheet), its top rolled over outward and the arm
    // leaning out ~35 at the top (photos 1, 6, 7), a walnut inlay down its front
    roll: { label: 'Rolled arm (the Martha)', w: 165, h: 615, radius: 76, crown: 10, flare: 50, plateau: { m: 3, q: 1.2 }, wrinkle: 1.2, src: 'store', shapeSrc: 'photo' },
    // the Verdant's: a track arm piped round its front, flaring from ~170 at the seat to ~210 at the top (photo 2)
    // measured on photo 1 (straight on, 13 Dec 2026): ~190 wide at the seat (the seat between them 690), its outer side upright and
    // only its inside face leaning out, ~30 by the top, which rolls into it (was 150 wide, leaning out 40 as a whole, radius 30)
    flare: { label: 'Flared track arm (the Verdant)', w: 190, h: 690, radius: 58, crown: 6, flare: 30, flareInner: true, welt: true, src: 'photo' },
    // the Cassidy's: 355 wide over its roll (2,070 less its 1,360 seat), a low upholstered side set in under an overstuffed roll that
    // overhangs out and forward and hangs down the arm's front and outside like a folded quilt (photos 1, 3, 5)
    pillow: { label: 'Pillow-top arm (the Cassidy)', w: 355, h: 660, radius: 60, crown: 8, top: { thick: 230, over: 110, fore: 85, radius: 112, crown: { x: 30, y: 40, z: 22 }, plateau: { m: 2, q: 1.2 }, wrinkle: 14, wrinkleScale: 45, creases: 11, drape: 250, dw: 85, front: 0, tilt: 8 }, src: 'store', shapeSrc: 'photo' },
    // (13 Dec 2026, against photo 1: the roll tipped 8 degrees outward, its fold in front taken off (was 80, a lump hanging over
    // the metal panel) and the roll brought 85 forward over the front instead, its nubuck folding tight, ~45 apart and 14 deep, as
    // photos 3, 5 and 6 show)
    slim: { label: 'Slim track arm', w: 160, h: 660, radius: 30, crown: 3, src: 'assumed' },
  },

  seat: {
    // the Capria's: boxed cushions ~230 thick on an 82 fabric band, plain sewn (photos 1, 2)
    boxed: { label: 'Boxed cushions on a band (the Capria)', thick: 230, band: 82, radius: 38, crown: { x: 6, y: 24, z: 12 }, plateau: { m: 2.6, q: 1.4 }, wrinkle: 1.8, creases: 2.5, src: 'photo' },
    // the Martha's: plump leatherette cushions ~230 on a 165 band, its legs ~85 (measured on store photo 1 at the sheet's scale,
    // 1,790 across the arms' fronts is 783 px: the seat's seam 252 off the floor, the base's bottom 85; 13 Dec 2026, was 235 on 130)
    plush: { label: 'Plump cushions on a deep band (the Martha)', thick: 230, band: 165, radius: 36, crown: { x: 6, y: 17, z: 13 }, plateau: { m: 3, q: 1.2 }, wrinkle: 2.2, creases: 4, src: 'photo' },
    // the Verdant's: one tailored cushion ~200, piped top and bottom, on a 120 band (photos 1, 2)
    // filled to a crown with folds in from its corners, its front swelling over the band (photos 1, 2; 13 Dec 2026, was a crisp box)
    tailored: { label: 'Piped cushion on a band (the Verdant)', thick: 210, band: 130, radius: 36, crown: { x: 8, y: 30, z: 20 }, plateau: { m: 2.2, q: 1.4 }, wrinkle: 2.6, creases: 4.5, welt: true, src: 'photo' },
    // the Cassidy's: overstuffed cushions ~180 over a tall upholstered box (220) seamed down its front, the seat a module
    // each (photos 1, 2, 3)
    overstuffed: { label: 'Overstuffed cushions on a box (the Cassidy)', thick: 180, band: 220, radius: 70, crown: { x: 14, y: 30, z: 26 }, plateau: { m: 3.4, q: 1 }, wrinkle: 4, creases: 7, boxSeams: true, modules: true, src: 'photo' },
  },

  back: {
    // the Capria's: a low frame (64% of the height) behind loose cushions leaning 12 degrees, a leatherette strap over each
    // (photos 1, 3, 5); the back takes 480 of the depth
    loose: { label: 'Loose cushions on a frame (the Capria)', depth: 480, frame: 0.46, frameTop: 0.64, lean: 12, radius: 84, crown: { x: 12, y: 22, z: 44 }, plateau: { m: 2.6, q: 1.3 }, wrinkle: 3, creases: 4, overArm: 0, strap: { w: 45, fromInner: 0.22, drop: 150 }, src: 'photo' },
    // the Martha's: pillow backs the seat's count, 480 tall (its sheet), over the arms (1,660 wide on a 1,460 seat), two
    // stitched channels down each (photos 1, 4, 6)
    pillow: { label: 'Stitched pillow backs (the Martha)', depth: 370, lean: 13, cushionD: 210, radius: 58, crown: { x: 16, y: 26, z: 48 }, plateau: { m: 3, q: 1.1 }, wrinkle: 2.4, creases: 5, overArm: 100, channels: { at: [-0.34, 0.34], depth: 4.5, width: 5 }, src: 'store', shapeSrc: 'photo' },
    // the Verdant's: one tight back a little wider than the seat, its face swelling and piped round, one button high in the
    // middle (photo 2)
    // its sides behind the arms' rolled tops, its face crowned and its corners round (photos 1, 2: 80 over the arms' insides, ~69% of the chair's width straight on; 13 Dec 2026, was 60)
    tight: { label: 'Tight tufted back (the Verdant)', depth: 290, lean: 9, cushionD: 180, radius: 70, crown: { x: 12, y: 20, z: 52 }, plateau: { m: 2.4, q: 1.2 }, wrinkle: 2.6, creases: 4, overArm: 80, welt: true, tufts: [{ u: 0, v: 0.32, depth: 16, r: 22, rays: 4, len: 70 }], src: 'photo' },
    // the Cassidy's: puffy cushions the seat's count, 1,500 across (its sheet), a star tuft in each, a
    // headrest roll folded over its top (photos 1, 3, 4)
    // (13 Dec 2026, against photo 1: one fat cushion a seat up to the top, its headrest only a soft fold across its upper part, as the
    // store shows it upright (photo 4 has it folded forward); the separate roll on top read as a bolster. Its nubuck folds tight)
    overstuffed: { label: 'Overstuffed tufted backs (the Cassidy)', depth: 500, lean: 14, cushionD: 280, radius: 120, crown: { x: 26, y: 40, z: 86 }, plateau: { m: 3, q: 1 }, wrinkle: 6, wrinkleScale: 55, creases: 9, overArm: 70, tufts: [{ u: 0, v: 0.05, depth: 26, r: 30, rays: 5, len: 150 }],
      fold: { v: 0.52, depth: 12 }, src: 'store', shapeSrc: 'photo' },
  },

  legs: {
    // the Capria's flat-bar triangles (store photo 1, zoomed): outer bar upright, inner bar from ~150 in meeting it at the floor
    'v-metal': { label: 'Flat steel V leg (the Capria)', bar: [24, 8], inset: 70, span: 150, fromFront: 70, fromBack: 90, src: 'photo' },
    // the Martha's: straight tapered walnut (photos 1, 5)
    'tapered-wood': { label: 'Tapered wood leg (the Martha)', top: 52, foot: 38, inset: 15, fromFront: 25, src: 'photo' },   // under the arm's inlay (photo 5)
    // the Verdant's: tapered oak splayed out and forward ~14 degrees (photos 1, 2)
    'splayed-wood': { label: 'Splayed wood leg (the Verdant)', top: 44, foot: 26, splay: 14, inset: 60, fromFront: 55, src: 'photo' },
    // the Cassidy's: dark block feet set well in under each seat module (photos 1, 2)
    'block-feet': { label: 'Block feet (the Cassidy)', w: 60, d: 150, inset: 150, fromFront: 120, src: 'photo' },
  },

  // the throw cushions a model comes with
  throws: {
    capria: [
      { kind: 'square', size: 450, at: -0.2, fabric: 'self', piping: 'accent' },
      { kind: 'square', size: 450, at: 0.2, fabric: 'self', piping: 'accent' },
      { kind: 'square', size: 420, at: -0.4, fabric: 'check', tilt: 8 },
      { kind: 'square', size: 420, at: 0.4, fabric: 'check', tilt: -8 },
      { kind: 'lumbar', size: [450, 260], at: 0, fabric: 'self', band: 'accent' },
    ],
    // the Verdant's room photos' two velvet squares, side by side (photos 1, 8); its studio photo has none, so it is sold
    // without (none)
    verdant: [
      { kind: 'square', size: 400, at: -0.22, fabric: 'self', tilt: 6 },
      { kind: 'square', size: 400, at: 0.22, fabric: 'self', tilt: -6 },
    ],
    none: [],
    src: 'photo', sizeSrc: 'assumed',
  },
};

// the covers: kind decides the material. The sold shades are calibrated against the store's photos (scripts/sofa.mjs
// colour: the cover's median colour, photo against render, within a few percent on the front views) (a weave, velvet's pile, leatherette's grain, nubuck's nap). The Capria's weave is
// made from its swatch photo on the page (photo 7; drawn when the photo isn't there); the scans are 3D Studio's (Poly Haven,
// CC0; 3D Studio Alterego/assets, read only). Each shade a colour, matched to the sofa's own photos where it is the sold one.
// No white and no black by default (PD's looks rules)
export const FABRICS = {
  'espresso-weave': { label: 'Textured espresso weave (the Capria)', kind: 'weave', scan: 'rough_linen', mm: 271, src: 'store',
    // its swatch photo as the cloth: the tile's size and how strongly its flecks show, set so a render's seat matches store photo 2's
    // (fine contrast of the seat's top, luminance less its 3 px blur: the store 3.8%, ours 1.6 to 1.9% at contrast 1 and 100 mm).
    // 12 Dec 2026 (PD: the fabric colour next): sand and the contrast set against store photos 1 and 2 by the threads' colours
    // (the darkest, middle and lightest fifth of a seat's pixels): at 1.5 our flecks spread wider than the store's (luminance
    // spread 24.5 against 18.3 close up, 13.7 against 9.7 from the front) and the light threads read cream, not rose; at 1.05 and
    // this sand: 19.1 and 11.3, each fifth's colour within 4 levels of the store's
    swatch: { mm: 150, contrast: 1.05, src: 'photo' }, shades: { sand: '#dcc3b7', mocha: '#a5836f', stone: '#b3aca3' } },
  // the Verdant's velvets as its colour card names them (store photo 3), read off the card
  velvet: { label: 'Velvet (the Verdant)', kind: 'velvet', scan: 'velour_velvet', mm: 284, src: 'store', shades: { 'berry-wine': '#a27c7e', 'emerald-green': '#1f4a44', 'camel-beige': '#c4ab8e', grey: '#8a8986', blue: '#283467', mocha: '#6b4b3c' }, shadesSrc: 'photo' },
  // the Martha's beige matched on store photo 1: the seat's front 213, 182, 158 there (13 Dec 2026, was #ebd0bb by eye)
  leatherette: { label: 'Premium leatherette (the Martha)', kind: 'leather', mm: 30, src: 'store', shades: { beige: '#e0bfa6', tan: '#a8774f', grey: '#8e8a86' } },
  // the Cassidy's green matched on store photo 1 (13 Dec 2026, was #6a6d64): ours read ~12% bright and a little yellow on the seats' front
  nubuck: { label: 'Nubuck leather (the Cassidy)', kind: 'nubuck', mm: 30, src: 'store', shades: { green: '#5f605a', taupe: '#8b7d6e', slate: '#5d646b' } },
  linen: { label: 'Linen', kind: 'scan', scan: 'rough_linen', mm: 271, shades: { oat: '#cbbda5', sage: '#9aa58f', clay: '#b07f66' } },
  boucle: { label: 'Bouclé', kind: 'scan', scan: 'curly_teddy_natural', mm: 336, shades: { cream: '#e2d8c8', taupe: '#a8998a' } },
};
// what trims the sofa beside its cover
export const ACCENTS = {
  // the Capria's: a padded panel on each arm's outer face, from the back most of the way forward, below the arm's top to just
  // under the band (photos 4, 5, 8), a strap over each back cushion (photos 1, 3, 5), the maker's tab on the band (photos 1, 2)
  'leatherette-brown': { label: 'Leatherette panels and straps (the Capria)', kind: 'leather', colour: '#4c3127', src: 'store',
    panel: { fromBack: 0.74, backInset: 70, topDrop: 120, below: 35, t: 22, radius: 45 }, badge: { w: 34, h: 52, at: 0.72 }, sizeSrc: 'photo' },
  // laid on the arm's front and curved with it, 55 wide at its foot and 95 at its top, 35 then 22 in from the arm's outer side,
  // 40 under the roll (store photo 2, the arm 165 across its front)
  'wood-inlay': { label: 'Walnut arm inlays (the Martha)', kind: 'wood', colour: '#6a4027', inlay: { wBot: 55, wTop: 95, outBot: 35, outTop: 22, thick: 12, topDrop: 40 }, src: 'photo' },
  // the Cassidy's: a dark steel strip down each arm's front at its outer corner, under the roll, a light lattice set in its
  // upper part (photos 3, 5)
  'metal-band': { label: 'Steel arm frames (the Cassidy)', kind: 'metal', colour: '#b5b2aa', frame: '#3c3e3f', frameW: 40, w: 26, h: 260, src: 'photo', sizeSrc: 'photo' },
  piping: { label: 'Self piping (the Verdant)', kind: 'self', src: 'photo' },
  none: { label: 'None' },
};
// the legs' finish. The Capria's are black steel and the Cassidy's dark feet as the store sells them (photos), a choice
// flagged against PD's no-black rule; the others as their sofas show
export const LEG_FINISHES = {
  'black-steel': { colour: '#1c1b1a', metal: true, src: 'store' }, 'bronze-steel': { colour: '#5a4632', metal: true },
  walnut: { colour: '#5b3720', wood: true, src: 'photo' }, oak: { colour: '#d2a46c', wood: true, src: 'photo' }, teak: { colour: '#8a5a32', wood: true },
  'dark-feet': { colour: '#252423', src: 'photo' },
};

// the store's sofas as sold: a model is every choice, its size and its seats
export const MODELS = {
  capria: { code: 'HLS-FUR-0101-000357-000', name: 'Durian Capria Brown Fabric 3 Seater', seats: 3, cushions: 2, W: 2440, D: 1060, H: 890, seatH: 480, look: 'boxy',
    arm: 'block', seat: 'boxed', back: 'loose', legs: 'v-metal', legFinish: 'black-steel', fabric: 'espresso-weave', shade: 'sand', accent: 'leatherette-brown', throws: 'capria' },
  martha: { code: 'HLS-FUR-0101-000368-002', name: 'Durian Martha Beige Premium Leatherette 3 Seater', seats: 3, cushions: 3, W: 1790, D: 890, H: 940, seatH: 480, look: 'rolled',
    arm: 'roll', seat: 'plush', back: 'pillow', legs: 'tapered-wood', legFinish: 'walnut', fabric: 'leatherette', shade: 'beige', accent: 'wood-inlay', throws: 'none' },
  // the store lists 1,067 x 813 x 711; its photos read near as tall as wide. Measured on photo 1 (straight on) at its sold width,
  // 1,067 across the arms' tops is 716 px: the seat's front edge 484 off the floor, the arms ~670, the legs 142, the band 131, all
  // ~9% over what it was built at (950, seat 450); so 1,020 high (the top of a single seater's range) and its seat at 480 (13 Dec 2026)
  verdant: { code: 'HLS-FUR-0101-000118-033', name: 'Verdant Velvet Berry Wine Single Seater', seats: 1, cushions: 1, W: 1067, D: 813, H: 1020, seatH: 480, look: 'flared',
    arm: 'flare', seat: 'tailored', back: 'tight', legs: 'splayed-wood', legFinish: 'oak', fabric: 'velvet', shade: 'berry-wine', accent: 'piping', throws: 'none' },
  // the store lists it as a three-seater; its sheet's 1,360 seat holds two at 680 (three would be 453) and its photos show
  // two seats, so it is built as two (store, photo)
  // look: what its upholstery is (SCOPE). The Cassidy's quilted arms are out of what L1 builds (13 Dec 2026): it stays as built,
  // the arms not like the store's, until its maker's model or a scan; the two-seater's standard size stays read off it
  cassidy: { code: 'HLS-FUR-0101-000375-000', name: 'Durian Cassidy Green Leather Sofa', seats: 2, cushions: 2, W: 2070, D: 1010, H: 1000, seatH: 470, look: 'quilted', out: true,
    arm: 'pillow', seat: 'overstuffed', back: 'overstuffed', legs: 'block-feet', legFinish: 'dark-feet', fabric: 'nubuck', shade: 'green', accent: 'metal-band', throws: 'none' },
};
export const CAPRIA = MODELS.capria;
// the keys a configuration has (the model's, which every model fills)
export const CONFIG_KEYS = ['model', 'seats', 'cushions', 'W', 'D', 'H', 'seatH', 'arm', 'seat', 'back', 'legs', 'legFinish', 'fabric', 'shade', 'accent', 'throws'];

// the rules every sofa is checked against: must (the sofa can't be made or sat on otherwise) or good (said, not refused)
export const RULES = [
  { id: 'L1.size', must: true, text: 'Width, depth and height inside the range sofas of its seats are sold at', src: 'sold' },
  { id: 'L1.seat.person', must: true, text: `At least ${SOFA.seatPerPerson.min} mm of seat a person between the arms`, src: 'sold' },
  { id: 'L1.seat.height', must: true, text: `Seat height ${SOFA.seatH.min} to ${SOFA.seatH.max} mm`, src: 'assumed' },
  { id: 'L1.seat.depth', must: true, text: `Usable seat depth ${SOFA.seatDepth.min} to ${SOFA.seatDepth.max} mm`, src: 'assumed' },
  { id: 'L1.cushions', must: true, text: `No seat cushion wider than ${SOFA.cushionMax} mm`, src: 'assumed' },
  { id: 'L1.back.above', must: true, text: 'The back stands at least 300 mm above the seat', src: 'assumed' },
  { id: 'L1.throws.below.back', must: false, text: 'The throw cushions, leaning, stay within 40 mm of the back\'s top', src: 'assumed' },
  { id: 'L1.arm.below.back', must: false, text: 'The arms sit below the back', src: 'assumed' },
  { id: 'L1.legs.clear', must: false, text: 'The base stands clear of the floor by at least 60 mm (a robot cleaner and a mop pass under)', src: 'assumed' },
  { id: 'L1.parts.fit', must: true, text: 'Every part sits inside the overall size', src: 'assumed' },
];
