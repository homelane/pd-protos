// SKU Creator V3, loop K1: the rulebook for the standard kitchen base box (Atom's carcass type C1: two sides, a bottom,
// two flat top rails, a back in a groove, on legs). Every number the box is built, sized and drilled with, and its source.
// The builder (src/unit.mjs), the checks (src/checks.mjs) and the page read these; change a number here, never there.
// Started from the Base Unit Lab's rulebook (4 Dec 2026), with PD's V3 decisions (8 to 10 Dec 2026) on top.
//
// Sources:
//   pd        PD's decision (dated where it is used)
//   sold      what homes bought: R2P quotes, 12 months to 28 Nov 2026 (Atom)
//   nucleus   as Nucleus builds today's units
//   maker     the maker's own published figure (SKU Creator V2 docs/construction-research/kitchen-hardware.json)
//   standard  a published standard (EN 1116; System 32)
//   v2        SKU Creator V2's drilling rules: typical System 32 and cam-and-dowel positions, not a CID
//   assumed   a typical figure until the factory or the maker gives theirs
export const SOURCES = {
  pd: "PD's decision", sold: 'what homes bought last year (R2P quotes)', nucleus: 'as Nucleus builds today\'s units',
  maker: "the maker's own published figure", standard: 'a published standard', v2: "SKU Creator V2's drilling rules (typical, not a CID)",
  assumed: 'assumed until the factory or the maker gives theirs',
};
export const RULES_VERSION = 'K1.2026-12-14.9'; export const K2_RULES_VERSION = 'K2.2026-12-14.3'; // K1 .8 and K2 .2: carcass heights 550 to 750 in 10 mm steps, 700 standard (PD, 11 Dec 2026); K1 .7: what goes in the drawers (src/rules/drawer-fitout.mjs); K2: the box with a full top (PD, 10 Dec 2026: "Start K2", "go, keep the fitting with a longer blind panel")
// // .6: every K1 module in 1 mm widths; shelf pins one position above and below (PD, 10 Dec 2026) // .5: 0 to 3 shelves in shutter units, a centre partition by width (PD, 10 Dec 2026) // .4: undermount and telescopic drawer systems (PD, 10 Dec 2026) // .3: each panel drilled only for what is fixed to it; a fixed shelf under a drawer over open (PD, 10 Dec 2026) // .2: Tyrox added as a third maker (PD, 10 Dec 2026)

export const RULES = {
  // ---- sizes
  box: {
    // carcass heights (PD, 11 Dec 2026): 550 to 750 in 10 mm steps, 700 the standard ("along with the legs, it typically
    // becomes higher"). Nucleus's base modules are made 550 to 900; homes bought the base box at 700 (most of last year's
    // pieces), 650, 750, 600 and 550, nearly all of them inside 550 to 750. Drilling is per module, not line boring, so a height
    // needs no grid: the holes are placed on the 32 mm grid counted up from the bottom joint, the top joint at the top
    // board's centre. heights: the ones each loop builds and checks (the range's ends, the standard, an odd step);
    // every 10 mm between is made as well (heightRange, heightStep). Was 752 to 848 on the 32 mm grid (PD, 9 Dec 2026).
    heights: [550, 610, 650, 700, 750], H: 700, heightRange: [550, 750], heightStep: 1, src: 'pd', // 1 mm steps (PD, 14 Dec 2026: "all the units that we build here should have a min/max and a 1 mm step jump allowed because that is critical to making a really compatible unit"; was 10 mm, 11 Dec)
    D: 560, Dsrc: 'sold', // nearly all of the standard box's pieces
    legs: 100, legInset: 50, legRange: [100, 150], counter: 20, // what it stands on (Nucleus's legs: 100 or 150 mm, fixed), and the counter top over it
    counterBand: [850, 950], // the floor to the counter's top: EN 1116's 850, 900 and 950 (standard)
  },
  // ---- widths (PD, 9 Dec 2026: "keep most units to a standard size and only vary one or two of the units to retrofit the
  // entire kitchen ... Things like oil pullouts and all must have a standard set of widths only, and so should the tandem
  // rods that are below the hob"). Then (PD, 10 Dec 2026): "allow for a width change of 1 mm for all the modules that we
  // have created": every K1 unit, drawer units too, in 1 mm steps in its range. The standard widths stay the usual sizes;
  // oil pull-outs and the units under the hob (later loops) keep standard widths only.
  widths: {
    drawer: [450, 500, 600, 700, 800, 900], drawerSrc: 'sold', // the usual sizes: most of each drawer layout's pieces
    drawerRange: [400, 900], drawerRangeSrc: 'sold', // the narrowest a drawer unit was sold at, to the widest standard
    shutter: { S: [300, 600], '(S|S)': [600, 900] }, step: 1, shutterSrc: 'sold', // the range each was made at
  },
  board: { carcass: 16, back: 6, front: 18, src: 'pd' },
  finish: { skin: 0.3, edgeBand: 0.8, frontEdgeBand: 2, src: 'assumed' },
  back: { groove: { width: 6.5, depth: 8, fromRear: 10 }, play: 0.5, src: 'assumed' },
  rails: { depth: 100, src: 'nucleus' },
  // the inside depth: from the front edge to the back panel's face (560 - 10 - 6.5); the runner must fit in it
  insideDepth: 543.5,
  // ---- joints and the grid
  joint: { fromEnd: 37, dowelStep: 32, extraOver: 600, cam: { dia: 15, depth: 13, fromEdge: 34 }, bolt: { dia: 5, depth: 11 }, boltEdge: { dia: 8, depth: 34 }, dowelFace: { dia: 8, depth: 12 }, dowelEdge: { dia: 8, depth: 22 }, src: 'v2' },
  // System 32: 5 mm holes on a 32 mm pitch, 37 mm in from the front edge (standard). The side is line-bored up its
  // height from the bottom joint's centre (8 mm), so the joints themselves sit on the grid: one panel, the same turned
  // top to bottom. The rows across its depth are the hinge plates' (37), the maker's runner holes, and the rear row.
  // a fixed shelf under a drawer with open space below it (PD, 10 Dec 2026): when the lowest front starts this high, a
  // shelf, front edge banded and flush with the box, back short of the back panel by backGap
  shelf: { openOver: 120, backGap: 1, src: 'pd' },
  // shutter units (PD, 10 Dec 2026: "add configuration of 1, 2, and 3 shelves with the shutter-based units"): adjustable
  // shelves on 4 pins each, spread evenly in the door zone, each pin on the 32 mm grid; drilled only where a shelf is
  shelves: { max: 3, adjust: 1, pinAbove: 4, setback: 20, backGap: 2, sideGap: 1, minGap: 120, clearAbove: 10, pin: { dia: 5, depth: 12 }, src: 'assumed' },
  // a centre partition (PD, 10 Dec 2026: "based on the width available ... add a centre partition"): two-shutter units only,
  // when each bay keeps minBay inside; bottom to the top rails (or to a fixed shelf under a drawer); through pins for shelves
  partition: { board: 16, minBay: 300, setback: 2, src: 'assumed' },
  system32: { pitch: 32, firstRow: 37, rearRow: 37, dia: 5, depth: 12, clear: 4, src: 'standard' },
  hinge: { cupDia: 35, cupDepth: 13, cupFromEdge: 22.5, fromEnds: 100, minFromEnd: 50, plate: { holes: 2, spacing: 32, fromFront: 37, dia: 5, depth: 12 }, count: [[900, 2], [1600, 3], [2000, 4]], wideOver: 600, src: 'maker' },
  fronts: { reveal: 1, gap: 2, src: 'nucleus' },
  drawerBox: { above: 15, topClear: 25, src: 'assumed' },
  gprofile: { h: 36, src: 'nucleus' },
  handle: { centres: 160, fromTop: 40, fromEdge: 40, dia: 5, src: 'assumed' },

  // ---- loop K2: the same box with a full top in place of the rails (Atom: full top, back, on legs). The top joins the
  // sides at the bottom's places, so a side panel still reads the same turned top to bottom; the back runs into a groove
  // in its underside as in the bottom.
  // a bottle pull-out (PD, 10 Dec 2026: standard widths only, "Things like oil pullouts ... must have a standard set of
  // widths only"; 150, 200 and 300 carry nearly all of the pieces): one front on a rack, the rack on a pair of runners at the
  // bottom and a pair near the top, each on the side panels at the drawer runner's rows. The kitchen's maker's rack
  // (Hettich, Häfele and Tyrox each sell one); every number here assumed until their drawings come.
  pullout: { widths: [150, 200, 300], widthsSrc: 'pd', holes: [37, 293], low: 40, highBelow: 70, inset: 13, length: 500, tiers: [[0, 1], [300, 2], [520, 3]], src: 'assumed' },
  // a wicker basket in an open unit (Nucleus: OB-WB, OB-WB-1BD): a cane basket on telescopic channels, at the basket's own
  // widths only (450 and 600, every piece sold; PD's "go", 10 Dec 2026); one to three, spread up the open space
  basket: { widths: [450, 600], widthsSrc: 'sold', h: 140, above: 30, inset: 12.7, holes: [37, 293], length: 450, max: 3, gap: 40, clearTop: 10, src: 'assumed' },
  // an open unit with shelves: the same pins and spacing as a shutter unit's (the open space is its door zone)
  open: { widths: [300, 600], widthsSrc: 'sold', src: 'sold' },
  // an open space over a drawer (Nucleus: OB-WB-1BD): a fixed shelf over the drawer, so the open space has a floor and
  // the drawer box is closed in (PD's rule for an open space under a drawer, 10 Dec 2026, turned the other way up)
  shelfOver: { openOver: 120, src: 'pd' },
  // the blind corner, one shutter (Nucleus BBC1S): its door W - D - 92 wide beside a 90 mm filler and a 70 mm return, the
  // rest blind behind the next run; or (Nucleus BBC1S-*-450W-S, and every corner fitting) a door of a set width E and a
  // blind corner panel over the rest. PD, 10 Dec 2026: the corner fittings HomeLane sells, Hettich's Magic Corner and
  // CargoMan, kept on a wider unit "with a longer blind panel". The widths homes bought: 900 to 1,250 mm.
  corner: {
    widths: [900, 1250], widthsSrc: 'sold', usual: [950, 1000, 1050, 1100, 1150, 1200],
    clear: 92, clearSrc: 'nucleus', // the blind part keeps the next run's depth and 92 mm (Nucleus's W - D - 92)
    runDoorMin: 298, runDoorSrc: 'sold', // the narrowest run-shaped door sold (950 mm wide)
    doors: [450, 500], doorsSrc: 'nucleus', // Nucleus's 450W-S door; 500 the CargoMan's other size (maker)
    fittings: {
      magic: {
        name: 'Hettich Magic Corner', article: '9346281', doors: [450], minCarcass: 900, size: [608, 455, 584], load: 20,
        // the front baskets ride on the door-side panel, the rear baskets on the bottom
        side: { lines: [200, -250], holes: [37, 293] }, bottom: [[90, 120], [90, 380]], hinges: 'the fitting\'s own',
        published: ['size 608 x 455 x 584 mm', 'for 900 to 1,000 mm blind corner carcasses', 'load 20 kg', 'soft close'],
        assumed: ['the door it takes (450 mm)', 'its screw holes on the door-side panel (2 lines, 37 and 293 mm from the front)', 'its rear frame\'s holes in the bottom'],
      },
      cargoman: {
        name: 'Hettich CargoMan', article: '9218027', doors: [450, 500], minCarcass: 900, load: null,
        // a swing-out on a column: its foot in the bottom, its head in the top, on the door's side
        side: null, bottom: [[80, 200], [80, 330]], top: [[80, 200], [80, 330]], hinges: 'the door\'s own',
        published: ['sizes 450 and 500, left and right', 'for 900 to 1,000 mm blind corner carcasses', 'soft close'],
        assumed: ['the door it takes (its size)', 'its column\'s holes in the bottom and the top'],
      },
    },
    src: 'pd',
  },
};

/** how many hinges a door of this height and width takes */
export function hingesFor(h, w, R = RULES) {
  const row = R.hinge.count.find(([upTo]) => h <= upTo + 0.5);
  return (row ? row[1] : R.hinge.count.at(-1)[1] + Math.ceil((h - R.hinge.count.at(-1)[0]) / 400)) + (w > R.hinge.wideOver + 0.5 ? 1 : 0);
}

/** the counter's height over the floor for a carcass this tall, on legs this tall */
/** a carcass height the base box is made at: in its range, on its step */
export const heightAllowed = (H, R = RULES) => {
  // the base box's range and step; a unit with heights of its own (wall, tall, loft, storage, wardrobe) any height in 1 mm
  // steps from the least to the most its kind is made at (PD, 14 Dec 2026: "a min/max and a 1 mm step jump allowed"); it was
  // the 32 mm grid only. The holes are counted up from the bottom joint, so the box needs no grid (the base box's way)
  if (R.box.heights !== RULES.box.heights || !R.box.heightRange) { const L = R.box.heights || []; return L.length ? Number.isInteger(H) && H >= Math.min(...L) && H <= Math.max(...L) : false; }
  const [lo, hi] = R.box.heightRange, st = R.box.heightStep;
  return H >= lo && H <= hi && (H - lo) % st === 0;
};
export const counterAt = (H, R = RULES, legs = R.box.legs) => H + legs + R.box.counter;

/** whether a layout has a drawer (a drawer unit takes standard widths only) */
export const isDrawerLayout = (key) => /D/.test(key);

/** the widths a layout is made at: its range in 1 mm steps (a drawer unit's usual sizes in `usual`), or a set of
 *  standard widths (K2's bottle pull-out, and an open unit over a drawer with its basket) */
export function widthsFor(key, R = RULES) {
  if (key === 'P') { const l = R.pullout.widths; return { kind: 'standard', list: l, min: l[0], max: l.at(-1), step: 1, usual: l }; }
  if (key === '[O/D]') { const l = R.basket.widths; return { kind: 'standard', list: l, min: l[0], max: l.at(-1), step: 1, usual: l }; }
  if (key === 'B:S') { const r = R.corner.widths; return { kind: 'range', min: r[0], max: r[1], step: R.widths.step, usual: R.corner.usual }; }
  if (key === 'O') { const r = R.open.widths; return { kind: 'range', min: r[0], max: r[1], step: R.widths.step, usual: R.basket.widths }; }
  if (isDrawerLayout(key)) { const r = R.widths.drawerRange; return { kind: 'range', min: r[0], max: r[1], step: R.widths.step, usual: R.widths.drawer }; }
  const r = R.widths.shutter[key] ?? [300, 900];
  return { kind: 'range', min: r[0], max: r[1], step: R.widths.step, usual: [] };
}
export const widthAllowed = (key, W, R = RULES) => { const w = widthsFor(key, R); return w.kind === 'standard' ? w.list.includes(W) : W >= w.min && W <= w.max && Number.isInteger(W / w.step); };

/** whether a layout and width can take a centre partition: two shutters side by side, each bay at least minBay inside */
export function partitionAllowed(key, W, R = RULES) {
  return String(key).includes('(S|S)') && (W - 2 * R.board.carcass - R.partition.board) / 2 >= R.partition.minBay;
}
/** the least width a centre partition needs */
export const partitionMinWidth = (R = RULES) => 2 * R.partition.minBay + 2 * R.board.carcass + R.partition.board;
