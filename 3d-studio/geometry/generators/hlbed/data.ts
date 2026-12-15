// HomeLane's own beds (homelanestore.com > HomeLane Beds, read 16 Oct 2026): every design, the sizes and headboard
// heights it is sold in (mm), and the fabrics or finishes it comes in, with the store's swatch colours.
// Each store page states one size only; its vendor code says which (QSB queen, KSB king; the Savannah range by its
// dimensions: 1560 wide is the queen, 1865 the king, as the vertical channel page names its 1560 bed the queen).
// The other size is derived and says so: the same frame round the other mattress, 305 mm (12 in) wider or narrower,
// as the queen mattress is 60 x 78 in and the king 72 x 78 in. Lengths and heights do not change with the size.
// Heights: the store's headboard height is the bed's overall height from the floor (the channel bed: 1560 x 2065 x 810).
// The Savannah range's W x L is its base, not the whole bed: Bruno's page gives the same 1865 x 2065 as the storage box,
// and Halo's and Yang's storage inside (2070 x 1590) would not fit a 2100 bed that took in its headboard. So those beds
// are their base as stated plus the headboard behind it (and wings beside it), as drawn (`head`). Apex's headboard
// stands inside its rails, so its page size is the whole bed.
import type { FabricKind } from '../../ir.js';
import { NEW_RANGE_FABRICS } from '../hlsofa/data.js';

export type BedSize = 'queen' | 'king';
export type BedDesign = 'channel' | 'bruno' | 'gemma' | 'stella' | 'halo' | 'maximus' | 'yang' | 'apex'
  | 'alora' | 'aurora' | 'liora' | 'ardenwood' | 'oaklyn' | 'lynora' | 'engwood_1' | 'engwood_2' | 'engwood_3';
export type BedRange = 'savannah' | 'jb' | 'sheesham' | 'engwood';
export interface BedFootprint { w: number; d: number }
export interface BedSpec {
  id: BedDesign; name: string; store_name: string; range: BedRange; storage: 'hydraulic' | 'box' | 'none';
  /** overall heights the headboard is sold in, floor to top, the first is the default */
  heights: number[];
  /** top of the frame the mattress sits on, where the page states it */
  bed_h: number | null;
  sizes: Partial<Record<BedSize, BedFootprint>>;
  /** where the page's size is the base alone (the Savannah range: its storage box), what the headboard adds behind it and
   *  its wings beside it, as modelled from the store's photos (an estimate); the bed's overall size is the two together */
  head?: { back: number; sides?: number };
  /** where each size comes from */
  source: Partial<Record<BedSize, string>>;
  /** fabrics or finishes on sale for this design, the first is the default: as photographed, never one that reads white
   *  in the 3D view (Savannah 901, the wingbacks' studio colour, does, so they start in their lifestyle photos' tone) */
  finishes: string[];
  /** a sheesham bed's wood, as photographed (the store offers no other) */
  wood?: string;
  /** what the store's photos show that the page doesn't state */
  look: string;
}
export interface BedFinish { id: string; name: string; collection: string; hex: string; kind: FabricKind }

export const SIZE_LABEL: Record<BedSize, string> = { queen: 'Queen', king: 'King' };
export const QUEEN_MATTRESS = { w: 1524, d: 1981 }, KING_MATTRESS = { w: 1829, d: 1981 };
const mm = (inch: number) => Math.round(inch * 25.4);
const WIDER = 305;

/** Sarom Savannah 380 GSM, finish American Velvet, 18 colours: hex = mean of the store's swatch image (centre 60%) */
export const SAVANNAH_FABRICS: BedFinish[] = ([
  [901, '#b7aa97'], [902, '#a0947a'], [903, '#847159'], [904, '#443723'], [905, '#a68274'], [906, '#906b37'],
  [907, '#586767'], [908, '#202c2c'], [909, '#244247'], [910, '#7e858b'], [911, '#1b2531'], [912, '#433b36'],
  [913, '#75716e'], [914, '#928e84'], [915, '#87847b'], [916, '#72736e'], [917, '#4e4e4e'], [918, '#313131'],
] as [number, string][]).map(([n, hex]) => ({ id: `savannah_${n}`, name: `Sarom Savannah ${n}`, collection: 'Savannah', hex, kind: 'velvet' as const }));
/** the JB, Magic and Napoli fabrics the newer sofas use (hlsofa/data.ts), on the Alora, Aurora and Liora beds */
export const JB_FABRICS: BedFinish[] = NEW_RANGE_FABRICS.map(({ id, name, collection, hex, kind }) => ({ id, name, collection, hex, kind }));
/** solid sheesham as photographed; mean of the footboard in the store's front photo (shaded, so a little dark) */
export const SHEESHAM: BedFinish[] = [{ id: 'sheesham', name: 'Sheesham, natural', collection: 'Solid wood', hex: '#5e3a2e', kind: 'wood' }];
/** the Engwood beds' three laminates: mean of the footboard in each colour's front photo */
export const ENGWOOD_LAMINATES: BedFinish[] = [
  { id: 'classic_planked_walnut', name: 'Classic Planked Walnut', collection: 'Laminate', hex: '#563020', kind: 'wood' },
  { id: 'exotic_teak', name: 'Exotic Teak', collection: 'Laminate', hex: '#64301a', kind: 'wood' },
  { id: 'thansau_maple', name: 'Thansau Maple', collection: 'Laminate', hex: '#c9a77d', kind: 'wood' },
];
export const BED_FINISHES: BedFinish[] = [...SAVANNAH_FABRICS, ...JB_FABRICS, ...SHEESHAM, ...ENGWOOD_LAMINATES];

const savannah = (first: number) => [first, ...SAVANNAH_FABRICS.map((f) => Number(f.id.slice(9))).filter((n) => n !== first)].map((n) => `savannah_${n}`);
const jb = (names: string[]) => names.map((n) => JB_FABRICS.find((f) => f.name.toLowerCase() === n.toLowerCase())!.id);
const JB_COMMON = ['JB purple', 'JB Blue', 'JB Maroon', 'JB Oak', 'JB Rust'];
const STORE = 'store page';

// the Savannah range's two box sizes: 1560 x 2065 (the channel bed's page, which names it the queen) and 1865 x 2065 (Bruno, Gemma, Stella)
const BOX_Q = { w: 1560, d: 2065 }, BOX_K = { w: 1865, d: 2065 };
/** the wingbacks' headboard: a padded panel 80 deep behind the box, slim wings 60 wide either side of it (from the photos) */
const WINGS = { back: 80, sides: 60 };
/** Engwood frames (no size stated beyond the mattress): estimates, see BEDS */
export const ENGWOOD_FRAME: Record<1 | 2 | 3, { w: number; d: number; h: number; bed_h: number }> = {
  // width: the box face is 1.065 to 1.085 times the mattress's visible width in three front photos, so about 1950 for the
  // 1830 mattress; heights as fractions of that width (E1 headboard 0.534, box 0.185; E2 0.497, 0.183; E3 0.563, 0.21)
  1: { w: 1950, d: 2070, h: 1040, bed_h: 360 }, 2: { w: 1950, d: 2070, h: 970, bed_h: 355 }, 3: { w: 1950, d: 2250, h: 1100, bed_h: 410 },
};
const SAV_Q =`${STORE} of the vertical channel bed: 1560 x 2065, named the queen`, SAV_K = `${STORE}: 1865 (W) x 2065 (L) x 350 (H), the king (1865 = the 1560 queen + 305)`;
const derived = (from: BedSize, w: number) => `derived: the ${from === 'queen' ? 'queen' : 'king'} frame ${from === 'queen' ? '+' : '-'} ${WIDER} mm for the ${from === 'queen' ? 'king' : 'queen'} mattress (assumed, the page states the ${from} only), ${w} wide`;

export const BEDS: BedSpec[] = [
  { id: 'channel', name: 'Vertical Channel', store_name: 'Fully Upholstered bed with Hydraulic Storage (vertical channels)', range: 'savannah', storage: 'hydraulic',
    heights: [810, 1010, 1210], bed_h: 350, sizes: { queen: BOX_Q, king: BOX_K }, head: { back: 90 },
    source: { queen: `${STORE}: 1560 x 2065 x 810, queen, headboard 810 / 1010 / 1210`, king: `Bruno, Gemma and Stella pages (same range and box): 1865 x 2065` },
    finishes: savannah(903), look: 'upright headboard in tall vertical channels, full width; plain upholstered storage box' },
  { id: 'bruno', name: 'Bruno', store_name: 'Bruno Bed - Fully Upholstered with Hydraulic Storage', range: 'savannah', storage: 'hydraulic',
    heights: [1010, 1200], bed_h: 350, sizes: { queen: BOX_Q, king: BOX_K }, head: WINGS, source: { queen: SAV_Q, king: SAV_K },
    finishes: savannah(910), look: 'wingback headboard in a grid of square stitched panels ("Square Design"); plain upholstered storage box' },
  { id: 'gemma', name: 'Gemma', store_name: 'Gemma Bed - Fully Upholstered with Hydraulic Storage', range: 'savannah', storage: 'hydraulic',
    heights: [1010, 1200], bed_h: 350, sizes: { queen: BOX_Q, king: BOX_K }, head: WINGS, source: { queen: SAV_Q, king: SAV_K },
    finishes: savannah(902), look: 'wingback headboard, square button tufted; plain upholstered storage box' },
  { id: 'stella', name: 'Stella', store_name: 'Stella Bed - Fully Upholstered with Hydraulic Storage', range: 'savannah', storage: 'hydraulic',
    heights: [1010, 1200], bed_h: 350, sizes: { queen: BOX_Q, king: BOX_K }, head: WINGS, source: { queen: SAV_Q, king: SAV_K },
    finishes: savannah(914), look: 'wingback headboard, diamond button tufted; plain upholstered storage box' },
  { id: 'halo', name: 'Halo', store_name: 'Halo Bed - Fully Upholstered with Hydraulic Storage', range: 'savannah', storage: 'hydraulic',
    heights: [900], bed_h: 350, sizes: { queen: { w: 1600, d: 2100 }, king: { w: 1600 + WIDER, d: 2100 } }, head: { back: 110 },
    source: { queen: `${STORE}: 2100 (L) x 1600 (W) x 350 (H), headboard 900 (H); storage 2070 x 1590 x 225`, king: derived('queen', 1600 + WIDER) },
    finishes: savannah(911), look: 'arched headboard, round top, softly tufted; a soft, rounded storage box' },
  { id: 'maximus', name: 'Maximus', store_name: 'Maximus Bed - Fully Upholstered with Hydraulic Storage', range: 'savannah', storage: 'hydraulic',
    heights: [1110], bed_h: 350, sizes: { queen: { w: 1700, d: 2100 }, king: { w: 1700 + WIDER, d: 2100 } }, head: { back: 180 },
    source: { queen: `${STORE}: 2100 (L) x 1600 (W) x 350 (H); inner headboard 1600 x 1010, outer headboard 1700 x 1110`, king: derived('queen', 1700 + WIDER) },
    finishes: savannah(903), look: 'two-part headboard: a padded panel of two cushions with straps over the top, inside a larger frame in a darker tone; storage box' },
  { id: 'yang', name: 'Yang', store_name: 'Yang Bed - Fully Upholstered with Hydraulic Storage', range: 'savannah', storage: 'hydraulic',
    heights: [1010], bed_h: 350, sizes: { queen: { w: 1600, d: 2100 }, king: { w: 1600 + WIDER, d: 2100 } }, head: { back: 100 },
    source: { queen: `${STORE}: 2100 (L) x 1600 (W) x 350 (H), headboard 1010 (H); storage 2070 x 1590 x 225`, king: derived('queen', 1600 + WIDER) },
    finishes: savannah(902), look: 'sunburst headboard: pleats fanning up from the bottom centre; the same fan of pleats on the foot of the box' },
  { id: 'apex', name: 'Apex', store_name: 'Apex Bed - Fully Upholstered without Storage', range: 'savannah', storage: 'none',
    heights: [1010], bed_h: 350, sizes: { queen: { w: 1600, d: 2100 }, king: { w: 1600 + WIDER, d: 2100 } },
    source: { queen: `${STORE}: 2100 (L) x 1600 (W) x 350 (H), headboard 1010 (H), bottom panel 150 (H)`, king: derived('queen', 1600 + WIDER) },
    finishes: savannah(911), look: 'low winged headboard that wraps round the pillows; slim upholstered side rails on black metal legs, no storage' },
  { id: 'alora', name: 'Alora', store_name: 'Alora Bed (Fully Upholstered)', range: 'jb', storage: 'hydraulic',
    heights: [mm(45)], bed_h: mm(15), sizes: { queen: { w: mm(62.5), d: mm(83) }, king: { w: mm(62.5) + WIDER, d: mm(83) } },
    source: { queen: `${STORE} (QSB035-DORA, queen): 83 (L) x 62.5 (B) x 45 (H) in, headboard 45 x 62.5, footboard 15 in`, king: derived('queen', mm(62.5) + WIDER) },
    finishes: jb([...JB_COMMON, 'JB Bone', 'Magic Mesa Biege', 'Magic Healing Aloe', 'Napoli Dovetail', 'Napoli Daffodil', 'Napoli wine', 'Napoli cedar', 'Napoli persian', 'Napoli flamingo', 'Napoli pine', 'Napoli Trout']),
    look: 'headboard of vertical channels, each with a round top, the tops in a gentle arch; upholstered storage box, footboard 15 in' },
  { id: 'aurora', name: 'Aurora', store_name: 'Aurora Bed (Fully Upholstered)', range: 'jb', storage: 'hydraulic',
    heights: [mm(45)], bed_h: mm(15), sizes: { queen: { w: mm(62.5), d: mm(83) }, king: { w: mm(62.5) + WIDER, d: mm(83) } },
    source: { queen: `${STORE}: 83 (L) x 62.5 (B) x 45 (H) in, the queen (the page's vendor code is the king's, its dimensions the queen's)`, king: derived('queen', mm(62.5) + WIDER) },
    finishes: jb([...JB_COMMON, 'JB Ash', 'JB Tabasco', 'JB Bone', 'Magic Mesa Biege', 'Magic Healing Aloe', 'Napoli Dovetail', 'Napoli wine', 'Napoli cedar', 'Napoli persian', 'Napoli flamingo', 'Napoli pine', 'Napoli Trout']),
    look: 'shell headboard: a half round of scalloped channels fanning from the centre; upholstered storage box' },
  { id: 'liora', name: 'Liora', store_name: 'Liora Bed (Fully Upholstered)', range: 'jb', storage: 'hydraulic',
    heights: [mm(45)], bed_h: mm(15), sizes: { queen: { w: mm(62.5), d: mm(83) }, king: { w: mm(62.5) + WIDER, d: mm(83) } },
    source: { queen: `${STORE}: 83 (L) x 62.5 (B) x 45 (H) in, the queen (the page's vendor code is the king's, its dimensions the queen's)`, king: derived('queen', mm(62.5) + WIDER) },
    finishes: jb([...JB_COMMON, 'JB Ash', 'JB Tabasco', 'JB Bone', 'Magic Mesa Biege', 'Magic Healing Aloe', 'Napoli Dovetail', 'Napoli Daffodil', 'Napoli cedar', 'Napoli persian', 'Napoli flamingo', 'Napoli pine', 'Napoli Trout']),
    look: 'rectangular headboard in three deep horizontal channels; upholstered storage box' },
  { id: 'ardenwood', name: 'Ardenwood', store_name: 'Ardenwood Sheesham Bed - Hydraulic Storage', range: 'sheesham', storage: 'hydraulic',
    heights: [mm(41)], bed_h: null, sizes: { king: { w: mm(73.5), d: mm(84) }, queen: { w: mm(73.5) - WIDER, d: mm(84) } },
    source: { king: `${STORE} (KSB010XL, king): 84 (L) x 73.5 (B) x 41 (H) in`, queen: derived('king', mm(73.5) - WIDER) },
    finishes: ['sheesham'], wood: '#4e2f27', look: 'solid sheesham; headboard and storage box faced in carved pyramid (faceted diamond) blocks inside a plain frame' },
  { id: 'oaklyn', name: 'Oaklyn', store_name: 'Oaklyn Sheesham Wood Bed Hydraulic Storage', range: 'sheesham', storage: 'hydraulic',
    heights: [mm(41)], bed_h: null, sizes: { queen: { w: mm(67), d: mm(84) }, king: { w: mm(67) + WIDER, d: mm(84) } },
    source: { queen: `${STORE} (QSB048-TUSKR, queen): 84 (L) x 67 (B) x 41 (H) in`, king: derived('queen', mm(67) + WIDER) },
    finishes: ['sheesham'], wood: '#633e35', look: 'solid sheesham; four carved elephant panels on the headboard and four on the footboard, a moulded cornice on each' },
  { id: 'lynora', name: 'Lynora', store_name: 'Lynora Non Storage Bed in Sheesham', range: 'sheesham', storage: 'none',
    heights: [mm(40)], bed_h: null, sizes: { king: { w: mm(76), d: mm(82) }, queen: { w: mm(76) - WIDER, d: mm(82) } },
    source: { king: `${STORE} (KSB046-MYRA, king): 82 (L) x 76 (B) x 40 (H) in`, queen: derived('king', mm(76) - WIDER) },
    finishes: ['sheesham'], wood: '#6e443a', look: 'solid sheesham; herringbone parquet panels framed on the headboard and footboard, no storage' },
  // ENGWOOD_FRAME: estimated from the store's photos against the stated 1830 x 1980 mattress (PD, 12 Oct 2026: a size
  // read off a photo is recorded as an estimate, and the Category checker confirms it)
  ...([1, 2, 3] as const).map((n): BedSpec => ({
    id: `engwood_${n}` as BedDesign, name: `Engwood ${n}`, store_name: `Engwood bed ${n} by Homelane Owned`, range: 'engwood', storage: 'box',
    heights: [ENGWOOD_FRAME[n].h], bed_h: ENGWOOD_FRAME[n].bed_h, sizes: { king: { w: ENGWOOD_FRAME[n].w, d: ENGWOOD_FRAME[n].d } },
    source: { king: `${STORE}: king only, 1980 x 1830 mm (the mattress); the frame estimated from the store's photos against that mattress` },
    finishes: ENGWOOD_LAMINATES.map((f) => f.id),
    look: ['', 'plain panel headboard, box storage base', 'headboard with rounded top corners, box storage base', 'bookcase headboard with open shelves, box storage base'][n],
  })),
];

export const bedFinish = (id: string) => BED_FINISHES.find((f) => f.id === id);
/** the bed's overall width and length: the page's size, plus what the headboard adds where the page gives the base alone */
export function overallOf(spec: BedSpec, size: BedSize): BedFootprint | null {
  const f = spec.sizes[size];
  return f ? { w: f.w + 2 * (spec.head?.sides ?? 0), d: f.d + (spec.head?.back ?? 0) } : null;
}
