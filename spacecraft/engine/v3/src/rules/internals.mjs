// SKU Creator V3, loop WI: a wardrobe's internals, as their own layer (PD, 11 Dec 2026: "when we do wardrobes, I want to do
// internal separately through a new logic, not how it's done already"). The wardrobe box (loop W2) is built bare; internals
// are laid into each bay of it by these rules, and each piece is drilled only where it lands, after it is placed.
//
// Since 11 Dec 2026 (PD: "we should be able to give a purpose or the kind of wardrobe it is, and the internals get crafted
// or identified based on what the usage is ... The version should be able to create itself automatically from it") a bay is
// not one of a few fixed plans but composed from a grammar: a top half, a bottom half and the split between them. A
// purpose is a brief (what the wardrobe must hold and how much) that the composer (src/internals.mjs) turns into a bay spec
// per bay, picking the split and the divider by the box's size and saying why when it falls back.
//
// Every number with its source: 'maker' (a maker's published figure, with where), 'pd', or 'assumed' (said on every check).
export const WI_RULES_VERSION = 'WI.2026-12-11.4';
export const INT = {
  board: 16, // the carcass board (PD's 16 mm box)
  // a bay: the space between two uprights (the box's sides, or a divider), from the bay floor to under the top
  bay: { minInside: 250, divideFrom: 800, minSplit: 300, src: 'assumed' }, // a bay at least 250 inside; a divider only in a box at least 800 wide, each bay then at least 300
  // the top shelf over a hanging rail: bags and linen over it, about 350 high (300 to 450)
  top: { want: 350, min: 300, max: 450, src: 'assumed' },
  // a hanging rail: 50 under the fixed shelf over it, brackets 2 screws 32 apart at the middle of the depth; a shirt hangs
  // 900 under the rail, a long coat or dress 1,400, a child's clothes 600; a hanger needs 500 inside; the rail at most
  // 1,850 over the floor (a child's at most 1,200)
  rail: { below: 50, bracket: { spacing: 32, dia: 4, depth: 12 }, drop: { short: 900, long: 1400, child: 600 }, minInside: 500, reach: 1850, childReach: 1200, tube: 15, src: 'assumed' },
  // adjustable shelves on 4 pins, set back from the front, at least 250 between (folded clothes)
  shelf: { setback: 20, minGap: 250, pinAbove: 4, pin: { dia: 5, depth: 12 }, max: 6, src: 'assumed' },
  // a fixed shelf between zones: cam and dowel joints as the box's; on a grid line well clear of a hinge (56 from its centre)
  fixed: { hingeClear: 56, src: 'pd' },
  // a door's hinge plate on the side: its body about 50 tall, standing 13 off the side's face; a shelf clears its body
  plate: { h: 50, stand: 13, src: 'assumed' },
  // internal drawers behind a door: fronts 180 high on a 192 pitch (6 x 32), set back 30 behind the box front so the
  // door and its hinges clear them, their runners on 18 mm packers screwed to the side so the box clears the hinge plates;
  // a deep drawer (bedding, quilts) 276 high on a 288 pitch (9 x 32), at most 2
  drawer: { front: 180, pitch: 192, setback: 30, packer: 18, packerScrews: 3, runnerUp: 9, max: 3, deep: { front: 276, pitch: 288, max: 2 }, src: 'assumed' },
  divider: { setback: 20, src: 'assumed' },
  // half hanging and half shelves, side by side: a short upright between the fixed shelves over and under, the hanging
  // column at least 450 (a hanger's width), the shelf column at least 300; the shelf column takes 40% of the bay
  column: { hangMin: 450, shelfMin: 300, shelfShare: 0.4, src: 'assumed' },
};

// ---------------------------------------------------------------------------------------------------------------------
// The fittings: each a piece of its own with its maker's published numbers where there are any. The research session's
// wardrobe-fittings.json was not there on 11 Dec 2026; these come from SKU Creator V2's
// docs/construction-research/wardrobe-hardware.json (compiled 8 Dec 2026 from the makers' pages), read-only.
const SRC_HAFELE_LIFT = 'Häfele Dresscode wardrobe lift, files.hafele.co.uk/CatalogFiles/www/20D2-25.pdf and 20D2-66.pdf (V2 wardrobe-hardware.json)';
const SRC_RESEARCH = 'V2 docs/construction-research/wardrobe-fittings.json (11 Dec 2026)';
const SRC_HETTICH_FFA22 = 'Hettich FFA 2022 India catalogue, catalog.hettich.com/General/FFA_2022_HIN (printed pp.200-204), via ' + SRC_RESEARCH;
const SRC_OZONE_SAFE = 'Ozone digital safes, ozone.in/category/digital-safes (Castle-30 cross-checked), via ' + SRC_RESEARCH;
const SRC_HETTICH_CARGO = 'Hettich Cargo wardrobe accessories (India), hettich.com/en-in/cargo-wire-products/cargo-wardrobe-accessories, and shop.hettich.com/p/9279066 (V2 wardrobe-hardware.json)';
const SRC_DUO_SHEET = "Hettich Duo Lift 18 installation sheet (MTA 50262), drawn values read from its image, via " + SRC_RESEARCH;
const SRC_DUO_CAD = 'Hettich Duo Lift 18, article 9079882, 3D CAD (DXF) from shop.hettich.com, meshed to data/hardware/hettich-duo-lift-18.json';
// The pull-down wardrobe lifts (pantographs): a rail on two arms, a housing or bracket on each upright, pulled down to reach.
// Two makers, the customer's choice (PD, 11 Dec 2026: "go with Hettich Duo Lift 15 ... should also get the Häfele one, so
// customers can choose"). Each bay's spec names its lift; Hettich's is the default.
export const LIFTS = {
  hettich: {
    key: 'hettich', name: 'Hettich Duo Lift 15', short: 'Hettich Duo Lift', maker: 'Hettich', article: '0042507', cad: 'hettich-duo-lift-18',
    bands: [[750, 1150]], load: '15 kg', sold: 'HomeLane fitted it in homes last year',
    fixing: 'a housing on each side on the 32 mm system, its holes on the front row (37 from the front edge); it may sit where the hinges are',
    src: { bands: SRC_HETTICH_FFA22, load: SRC_HETTICH_FFA22, fixing: SRC_DUO_SHEET, housing: SRC_DUO_SHEET, shape: SRC_DUO_CAD },
    // the housing: 40 off the side (published), 180 along it and 290 tall (drawn, and so in the CAD); Duo Lift 15 has no
    // CAD of its own, its shape and band are Duo Lift 18's
    row: 'front', holes: 2, pin: { dia: 5, depth: 12 }, housing: { proj: 40, d: 180, h: 290 },
    // drawn: at least 530 from the top panel to the side fixing; the CAD: the raised rail's centre 480 over the housing's top;
    // drawn: the arm swings the rail 760 down
    fixBelowTop: 530, railOverHousing: 480, travel: 760, railBelow: 50, drop: 900,
    // assumed: the housing's 2 holes 32 apart, the upper 40 under its top; its front edge 20 back from the box front
    holeUnderTop: 40, frontBack: 20,
    assumed: ["the housing's 2 holes 32 apart, the upper 40 under its top", "the housing's front edge 20 back from the box front", "pulled down 760 (the arm's swing, read from Hettich's sheet)"],
  },
  hafele: {
    key: 'hafele', name: 'Häfele Dresscode lift', short: 'Häfele lift', maker: 'Häfele',
    bands: [[440, 610], [600, 1000], [770, 1200]], load: '10 kg or more', fixing: 'plugs into 5 mm holes in the rear row of the 32 mm series',
    src: { bands: SRC_HAFELE_LIFT, load: SRC_HAFELE_LIFT, fixing: SRC_HAFELE_LIFT },
    // assumed until Häfele's drawing is read: the rail 80 under the shelf over it, pulled down 600, 900 hanging under it,
    // each arm's bracket on 2 holes 32 apart in the rear row (a 5 mm hole, 12 deep), the arm 60 deep and 40 thick
    row: 'rear', railBelow: 80, travel: 600, drop: 900, holes: 2, pin: { dia: 5, depth: 12 }, arm: { d: 60, w: 40, h: 280 },
    assumed: ['the rail 80 under the shelf over it', 'pulled down 600', "each arm's bracket on 2 holes 32 apart in the rear row", 'no CAD yet: its arms drawn as blocks'],
  },
};
export const liftOf = (k) => LIFTS[k] ?? LIFTS.hettich;
export const FIT = {
  // the default lift (Hettich's Duo Lift 15); each bay's spec names its lift (LIFTS below), the customer's choice
  get lift() { return LIFTS.hettich; },
  // a telescopic trouser holder, side mounted: Hettich 9279066, everything published but the screws' places
  trouser: {
    name: 'Telescopic trouser holder (Hettich 9279066)', maker: 'Hettich', article: '9279066',
    minInsideW: 362, minInsideD: 510, w: 338, h: 44, d: 458, load: 10, mount: 'the cabinet side, left or right',
    src: { minInsideW: SRC_HETTICH_CARGO, minInsideD: SRC_HETTICH_CARGO, size: SRC_HETTICH_CARGO, load: SRC_HETTICH_CARGO, mount: SRC_HETTICH_CARGO },
    // assumed: trousers hang 600 under it; 3 screws (4 mm, 12 deep) at 37, 229 and 421 from its front, on a grid line
    drop: 600, screws: [37, 229, 421], screw: { dia: 4, depth: 12 },
    assumed: ['trousers hang 600 under the holder', 'its 3 screws 37, 229 and 421 from its front'],
    // the between-sides Cargo trays for a 600 or 900 carcass, published, kept for PD's pick
    alt: { cargo: { '9221098': { size: [536, 500, 120], carcassW: 600 }, '9236898': { size: [836, 500, 120], carcassW: 900 } }, minCarcassD: 515, runner: 'KA telescopic NL 500', src: SRC_HETTICH_FFA22 },
  },
  // a tie and belt pull-out beside it: Hettich Cargo (India), its size published
  tie: {
    name: 'Tie and belt pull-out (Hettich Cargo)', maker: 'Hettich',
    article: '9221099', w: 125, d: 500, h: 100, minCarcassD: 515, mount: 'the carcass side, left or right', runner: 'KA telescopic NL 500',
    src: { size: SRC_HETTICH_CARGO, article: SRC_HETTICH_FFA22, minCarcassD: SRC_HETTICH_FFA22, mount: SRC_HETTICH_FFA22 },
    // assumed: on the other upright from the trouser holder, 3 screws at 37, 229 and 421 from its front, at least 20 between it and
    // the trouser holder; ties hang 450 under it
    screws: [37, 229, 421], screw: { dia: 4, depth: 12 }, gap: 20, drop: 450,
    assumed: ['on the upright opposite the trouser holder, its 3 screws 37, 229 and 421 from its front', 'at least 20 clear of the trouser holder', 'ties hang 450 under it'],
  },
  // a safe: any standard size will do (PD, 11 Dec 2026); Ozone's 20 L digital safe, its size published. No maker publishes
  // the fixing, so the bolts are assumed
  safe: {
    name: 'Safe, 20 L digital (Ozone)', maker: 'Ozone',
    w: 350, h: 250, d: 320, kg: 11, src: { size: SRC_OZONE_SAFE, kg: SRC_OZONE_SAFE },
    bolts: 4, bolt: { dia: 8, depth: 16, in: 40 }, clear: 30, side: 10,
    assumed: ['bolted down through a fixed panel (never an adjustable shelf) with 4 bolts 40 in from its corners', '30 over it and 10 each side'],
  },
  // a lockable drawer: the top internal drawer of a stack with a cam lock in its front; all assumed
  lock: {
    name: 'Cam lock in the drawer front', dia: 19, fromTop: 20, src: 'assumed',
    assumed: ["a 19 mm cam lock 20 under the drawer front's top edge, at its middle"],
  },
};

// ---------------------------------------------------------------------------------------------------------------------
// The grammar. A bay spec: { top, drop, drawers, lock, under, split }.
//   top     the top half: 'shelves' (shelves to the top), 'hang' (a top shelf over hanging), 'hang-shelves' (a top shelf
//           over half hanging and half shelves side by side), 'lift' (a pull-down lift right under the box's top)
//   drop    the top half's hanging: 'short' (a shirt's 900) or 'long' (a coat's or a sari's 1,400)
//   drawers 0 to 3 internal drawers at the top of the bottom half (PD: "drawers first, one, two or three drawers")
//   lock    the top of those drawers locks
//   under   under the drawers (PD: "underneath that, shelves, or pullouts or larger drawers"): 'shelves', 'deep' (2 deep
//           drawers), 'pullouts' (the trouser holder and the tie and belt pull-out), 'safe', 'hang' (a second rail, a
//           shirt's drop), 'child' (a child's low rail), or 'none' (nothing: the drawers on the bay floor, or the hanging
//           to the floor: PD's "completely hanging")
//   split   where the halves meet (PD: "half and half, bottom half, top half"): 'half', 'top' (the top half heavier) or
//           'bottom' (the bottom half heavier); the composer moves it, and says so, when a half needs more
export const TOPS = { shelves: 'Shelves', hang: 'Full hanging', 'hang-shelves': 'Half hanging, half shelves', lift: 'Pull-down lift' };
export const LIFT_MAKERS = { hettich: 'Hettich Duo Lift 15', hafele: 'Häfele' };
export const DROPS = { short: 'Shirts (900)', long: 'Long (1,400)' };
export const UNDERS = { shelves: 'Shelves', deep: 'Deep drawers', pullouts: 'Trouser and tie pull-outs', safe: 'Safe', hang: 'A second rail', child: "A child's rail", none: 'Nothing' };
export const SPLITS = { half: 'Half and half', top: 'Top heavier', bottom: 'Bottom heavier' };
// the top half's share of the bay for each split: the three kinds are PD's, the shares assumed
export const SPLIT_SHARE = { half: 0.5, top: 0.62, bottom: 0.4, src: 'assumed' };
export const SPEC0 = { top: 'shelves', drop: 'short', drawers: 0, lock: false, under: 'shelves', split: 'half', lift: 'hettich' };

/** the named bay specs (what were the fixed plans until 11 Dec 2026; W3's page and the module coverage still name them) */
export const PLANS = {
  shelves: { label: 'Shelves', spec: { top: 'shelves', under: 'shelves' } },
  hang: { label: 'Hanging, shelves under', spec: { top: 'hang', drop: 'short', under: 'shelves' } },
  long: { label: 'Long hanging', spec: { top: 'hang', drop: 'long', under: 'none' } },
  drawers: { label: 'Shelves over 2 drawers', spec: { top: 'shelves', drawers: 2, under: 'none' } },
  'hang-drawers': { label: 'Hanging over 2 drawers', spec: { top: 'hang', drop: 'short', drawers: 2, under: 'none' } },
};
/** a bay spec, whole: a PLANS key or a partial spec */
export const specOf = (p) => ({ ...SPEC0, ...(typeof p === 'string' ? PLANS[p]?.spec ?? { bad: p } : p) });
export const specKey = (s) => { s = specOf(s); return `${s.top}${s.top === 'hang' || s.top === 'hang-shelves' ? `:${s.drop}` : s.top === 'lift' ? `:${s.lift}` : ''}/${s.drawers}${s.lock ? 'L' : ''}/${s.under}/${s.split}`; };
export const specWords = (s) => {
  s = specOf(s);
  const top = s.top === 'shelves' ? 'shelves' : s.top === 'lift' ? `a pull-down lift (${liftOf(s.lift).short})` : `${TOPS[s.top].toLowerCase()} (${s.drop === 'long' ? 'long' : 'shirts'})`;
  const bot = [s.drawers ? `${s.drawers} drawer${s.drawers > 1 ? 's' : ''}${s.lock ? ', the top one locked' : ''}` : '', s.under !== 'none' && !(s.top === 'shelves' && s.under === 'shelves' && !s.drawers) ? UNDERS[s.under].toLowerCase() : ''].filter(Boolean).join(' over ');
  return bot ? `${top} over ${bot}` : top;
};

/** a bay spec as two stacks of zones, top down: the top half's and the bottom half's (empty when there is none) */
export function zonesOf(s) {
  s = specOf(s);
  const top = s.top === 'shelves' ? [{ kind: 'shelves' }] : s.top === 'hang' ? [{ kind: 'top' }, { kind: 'hang', drop: s.drop }] : s.top === 'hang-shelves' ? [{ kind: 'top' }, { kind: 'hang-shelves', drop: s.drop }] : s.top === 'lift' ? [{ kind: 'lift', maker: s.lift }] : [];
  const bottom = [];
  if (s.drawers > 0) bottom.push({ kind: 'drawers', n: s.drawers, lock: !!s.lock });
  if (s.under === 'shelves') bottom.push({ kind: 'shelves' });
  else if (s.under === 'deep') bottom.push({ kind: 'drawers', n: INT.drawer.deep.max, deep: true });
  else if (s.under === 'pullouts') bottom.push({ kind: 'pullouts' });
  else if (s.under === 'safe') bottom.push({ kind: 'safe' });
  else if (s.under === 'hang') bottom.push({ kind: 'hang', drop: 'short', low: true });
  else if (s.under === 'child') bottom.push({ kind: 'hang', drop: 'child', low: true });
  // shelves over shelves is one shelf zone
  if (s.top === 'shelves' && bottom.length === 1 && bottom[0].kind === 'shelves') return { top, bottom: [] };
  return { top, bottom };
}
/** a zone's least height, and the height it would like */
export function zoneLeast(z) {
  if (z.kind === 'top') return INT.top.min;
  if (z.kind === 'hang' || z.kind === 'hang-shelves') return INT.rail.below + INT.rail.drop[z.drop] + 10;
  if (z.kind === 'lift') { const L = liftOf(z.maker); return L.railBelow + L.drop + 10; }
  if (z.kind === 'drawers') return z.n * (z.deep ? INT.drawer.deep.pitch : INT.drawer.pitch) + 20;
  if (z.kind === 'pullouts') return 10 + FIT.trouser.h + FIT.trouser.drop + 10;
  if (z.kind === 'safe') return FIT.safe.h + FIT.safe.clear;
  return INT.shelf.minGap; // shelves
}
export const zoneWant = (z) => (z.kind === 'top' ? INT.top.want : z.kind === 'drawers' ? zoneLeast(z) + 10 : z.kind === 'shelves' ? 300 : zoneLeast(z));
/** a stack's least height: its zones' least heights and a fixed shelf and a grid step's play between each two */
export const stackLeast = (zs, t = INT.board) => (zs.length ? zs.reduce((a, z) => a + zoneLeast(z), 0) + (zs.length - 1) * (t + 32) : 0);
/** the least bay height a spec needs (a bay shorter refuses it) */
export function specMin(s, t = INT.board) { const { top, bottom } = zonesOf(s); return stackLeast(top, t) + stackLeast(bottom, t) + (bottom.length ? t + 32 : 0); }
export const planMin = (key, t = INT.board) => specMin(key, t);

// ---------------------------------------------------------------------------------------------------------------------
// The purposes: what a wardrobe must hold, and how much. Each `holds` line: what, how many, what for, and whether it is a
// must (a box that can't hold it refuses the purpose) or a want (dropped, and said, when the box can't). The order is the
// priority. The composer (src/internals.mjs, compose) turns a brief into a bay spec per bay; the briefs are assumed, for
// PD's call.
//   hang     a rail (drop short or long; half: true asks for half hanging and half shelves; low: true hangs it under the
//            drawers; drop 'child' is a child's low rail)
//   lift     a pull-down lift up top
//   drawers  n internal drawers (each: true, n in every bay; lock: true locks the top one)
//   deep     deep drawers for bedding
//   trouser  the trouser holder;  tie  the tie and belt pull-out;  safe  a safe
//   folded   shelves for folded clothes, at least n (high: true wants them over a child's reach)
export const PURPOSES = {
  everyday: { label: 'Everyday', for: 'one person: shirts hanging, folded clothes, a couple of drawers', holds: [
    { what: 'hang', drop: 'short', for: 'shirts and trousers', must: true }, { what: 'drawers', n: 2, for: 'innerwear and socks' }, { what: 'folded', n: 2, for: 'folded clothes' }] },
  'his-hers': { label: 'His and hers', for: 'two people, a bay each where the box takes a divider', bays: 2, holds: [
    { what: 'hang', drop: 'short', for: 'his shirts', must: true }, { what: 'hang', drop: 'long', for: 'her dresses and saris' },
    { what: 'drawers', n: 2, each: true, for: "each one's innerwear" }, { what: 'folded', n: 2, for: 'folded clothes' }] },
  child: { label: "A child's", for: "a child: a rail the child can reach, drawers, the parents' shelves up high", holds: [
    { what: 'hang', drop: 'child', for: "the child's clothes, within reach", must: true }, { what: 'drawers', n: 3, for: 'clothes and toys' },
    { what: 'folded', n: 2, high: true, for: 'out-of-season clothes, out of reach' }] },
  linen: { label: 'Linen and bedding', for: 'sheets, towels and quilts: no hanging', holds: [
    { what: 'folded', n: 3, for: 'sheets and towels', must: true }, { what: 'deep', for: 'quilts and blankets', must: true }] },
  accessories: { label: 'Accessories', for: 'trousers, ties and belts, watches and jewellery beside some hanging', holds: [
    { what: 'trouser', for: 'trousers', must: true }, { what: 'tie', for: 'ties and belts' }, { what: 'drawers', n: 3, for: 'watches and jewellery' },
    { what: 'hang', drop: 'short', half: true, for: 'shirts' }] },
  locker: { label: 'Locker and safe', for: 'valuables and papers locked away, with everyday hanging', holds: [
    { what: 'safe', for: 'valuables', must: true }, { what: 'drawers', n: 1, lock: true, for: 'papers', must: true }, { what: 'hang', drop: 'short', for: 'shirts' }] },
  'long-hang': { label: 'Long hanging', for: 'coats, dresses and saris at full length', holds: [
    { what: 'hang', drop: 'long', for: 'coats, dresses and saris', must: true }] },
  // the stacks: mostly shelves and a rail, no drawers or fittings, the least to make (PD, 11 Dec 2026: "some where it's
  // mostly like stack ... more cost-effective"). value marks them on the page.
  stack: { label: 'Stacked shelves', value: true, for: 'folded clothes stacked shelf over shelf: shelves only, the least to make', holds: [
    { what: 'folded', n: 4, for: 'folded clothes', must: true }] },
  'stack-hang': { label: 'Stack, with shirts', value: true, for: 'mostly shelves, with a shirt rail beside them: no drawers or fittings', holds: [
    { what: 'hang', drop: 'short', half: true, for: 'shirts', must: true }, { what: 'folded', n: 3, for: 'folded clothes', must: true }] },
  'stack-long': { label: 'Stack, with saris', value: true, for: 'mostly shelves, with a long rail for saris and dresses: no drawers or fittings', holds: [
    { what: 'hang', drop: 'long', half: true, for: 'saris and dresses', must: true }, { what: 'folded', n: 3, for: 'folded clothes', must: false }] }, // folded a want (PD, 11 Dec 2026): long hanging takes most of the height
  'double-hang': { label: 'Most hanging (lift)', for: 'as much hanging as the box holds: a lift up high, a rail within reach under it', holds: [
    { what: 'lift', for: 'out-of-season clothes, pulled down', must: true }, { what: 'hang', drop: 'short', low: true, for: 'shirts within reach', must: true }] },
};

export const WI_ASSUMED = [
  'the top shelf about 350 under the top (300 to 450)',
  "the rail 50 under its shelf, its brackets 2 screws 32 apart; a shirt's 900, a coat's 1,400 and a child's 600 drop; a hanger's 500 inside; the rail at most 1,850 over the floor (a child's 1,200)",
  'shelves at least 250 apart, set back 20',
  "a hinge plate's body 50 tall and 13 off the side",
  'internal drawers 180 high on a 192 pitch (deep ones 276 on 288), set back 30, on 18 mm packers',
  'a bay at least 250 inside; a divider from 800 wide, each bay then at least 300 inside',
  'half hanging and half shelves: the hanging column at least 450, the shelf column at least 300 (40% of the bay)',
  "the split's shares (half 50%, top heavier 62%, bottom heavier 40% of the bay to the top half)",
  "the purposes' briefs (what each must hold and how much)",
];
/** every assumed number of the fittings a set of internals uses, said on its checks */
export const fitAssumed = (kinds) => kinds.flatMap((k) => { const F = k.startsWith('lift:') ? liftOf(k.slice(5)) : FIT[k]; return (F?.assumed ?? []).map((a) => `${F.name}: ${a}`); });
