// Groups: within a category, the SKUs that can stand in for one another. A kitchen unit swaps only for one of the same
// width, the same place in the run (base, wall, tall, corner) and the same handle line, so the run and the counter
// stay as drawn; a wardrobe for one of the same type and width; a bed for one of the same mattress size; a sofa for one
// with the same seats; an appliance for one of the same kind. A group with one SKU has no swap.
// Coverage: the units a home needs, room by room, and how many live SKUs give each.

import type { Parts, SkuInfo } from './parts.js';

export interface Group { key: string; category_code: string; category_name: string; label: string; rule: string; codes: string[] }

const has = (s: SkuInfo, f: string) => !!s.flags[f];
const isFiller = (s: SkuInfo) => /filler/i.test(s.name);
const line = (s: SkuInfo) => (has(s, 'gola') || /^GOLA-|^GBF/.test(s.code) ? 'handleless (Gola) line' : 'handle line');
const place = (s: SkuInfo) => (has(s, 'tall') ? 'tall' : has(s, 'corner') || /blind corner/i.test(s.name) ? (has(s, 'wall') ? 'wall corner' : 'base corner')
  : has(s, 'wall') ? 'wall' : has(s, 'suspended') ? 'wall-hung' : has(s, 'base') ? 'base' : 'unit');
const seats = (s: SkuInfo) => { const m = s.code.match(/-(\d)S(?:-|$)/); const l = /LOUNGER|SECTIONAL|L-SHAPE/i.test(s.code + s.name);
  return m ? `${m[1]}-seater${l ? ' with lounger' : ''}` : /OTTOMAN|OTT-/i.test(s.code) ? 'ottoman' : /chair/i.test(s.name) ? 'single chair' : 'sofa'; };
const bedSize = (s: SkuInfo) => (/-K$|king/i.test(s.code + ' ' + s.name) ? 'king' : /-Q$|queen/i.test(s.code + ' ' + s.name) ? 'queen' : 'bed');
const W = (s: SkuInfo) => (s.width_mm ? `${s.width_mm} wide` : 'any width');

function groupOf(s: SkuInfo): { key: string; label: string; rule: string } {
  const c = s.category_code;
  if (isFiller(s)) return { key: `${c}|filler`, label: 'Fillers', rule: 'Cut to the gap on site: any filler of the same line.' };
  if (c.startsWith('kitchen')) {
    const p = place(s), l = line(s);
    return { key: `${c}|${p}|${l}|${s.width_mm}`, label: `Kitchen ${p} unit, ${l}, ${W(s)}`,
      rule: 'Swaps only for a unit of the same width, the same place in the run and the same handle line, so the run and the counter stay as drawn.' };
  }
  if (c === 'loft') return { key: `${c}|${/-T$/.test(s.code) ? 'tall' : /kitchen/i.test(s.name) ? 'kitchen' : 'wardrobe'}|${s.width_mm}`,
    label: `Loft${/-T$/.test(s.code) ? ' on tall units' : /kitchen/i.test(s.name) ? ' (kitchen)' : ''}, ${W(s)}`, rule: 'Swaps for a loft of the same width over the same unit.' };
  if (c.startsWith('bedroom-wardrobe')) {
    const kind = /sliding/i.test(c) ? 'sliding' : /internal/i.test(c) ? 'internal' : 'hinged';
    return { key: `${c}|${kind}|${s.width_mm}`, label: `${kind[0].toUpperCase()}${kind.slice(1)} wardrobe${kind === 'internal' ? ' fitting' : ''}, ${W(s)}`,
      rule: 'Swaps for the same type of wardrobe at the same width, so the wall it fills stays filled.' };
  }
  if (c.startsWith('furniture.beds')) return { key: `${c}|${bedSize(s)}`, label: `Bed, ${bedSize(s)}`, rule: 'Swaps for a bed of the same mattress size.' };
  if (c.startsWith('furniture.sofas')) return { key: `${c}|${seats(s)}`, label: `Sofa, ${seats(s)}`, rule: 'Swaps for one with the same seats; check the room still fits it.' };
  if (c.startsWith('appliances.')) return { key: c, label: s.category_name, rule: 'Swaps for an appliance of the same kind that fits the same cut-out.' };
  if (c.startsWith('vanity') || c.startsWith('storage-other') || c.startsWith('ceiling.wall-panelling'))
    return { key: `${c}|${place(s)}|${s.width_mm}`, label: `${s.category_name}, ${place(s)}, ${W(s)}`, rule: 'Swaps for a unit of the same width and the same place on the wall.' };
  return { key: c, label: s.category_name, rule: 'Swaps for anything in the same category.' };
}

export function groups(p: Parts): Group[] {
  const by = new Map<string, Group>();
  for (const s of p.skus) {
    const g = groupOf(s);
    const x = by.get(g.key) ?? { key: g.key, category_code: s.category_code, category_name: s.category_name, label: g.label, rule: g.rule, codes: [] };
    x.codes.push(s.code);
    by.set(g.key, x);
  }
  return [...by.values()].sort((a, b) => a.category_code.localeCompare(b.category_code) || a.label.localeCompare(b.label, 'en', { numeric: true }));
}
export const groupKeyOf = (s: SkuInfo) => groupOf(s).key;

// ---------------------------------------------------------------------------------------------- coverage --
export interface Need { id: string; room: string; label: string; match: (s: SkuInfo) => boolean; why?: string }
const cat = (prefix: string) => (s: SkuInfo) => s.category_code === prefix || s.category_code.startsWith(`${prefix}.`);
const nm = (re: RegExp) => (s: SkuInfo) => re.test(s.name);
const kit = (f: (s: SkuInfo) => boolean) => (s: SkuInfo) => cat('kitchen')(s) && !isFiller(s) && f(s);
const handleLine = (s: SkuInfo) => line(s) === 'handle line';
const golaLine = (s: SkuInfo) => !handleLine(s);
const wide = (lo: number, hi: number) => (s: SkuInfo) => (s.width_mm ?? 0) >= lo && (s.width_mm ?? 0) <= hi;

/** What a home's interiors need, room by room: the team's list to grow (an assumption, not a HomeLane standard). */
export const NEEDS: Need[] = [
  { id: 'k-base-600', room: 'Kitchen', label: 'Base unit 600, handle line', match: kit((s) => place(s) === 'base' && handleLine(s) && s.width_mm === 600) },
  { id: 'k-base-450', room: 'Kitchen', label: 'Base unit 450, handle line', match: kit((s) => place(s) === 'base' && handleLine(s) && s.width_mm === 450) },
  { id: 'k-base-900', room: 'Kitchen', label: 'Base unit 800 to 900, handle line', match: kit((s) => place(s) === 'base' && handleLine(s) && wide(800, 900)(s)) },
  { id: 'k-base-300', room: 'Kitchen', label: 'Base unit 300, handle line', match: kit((s) => place(s) === 'base' && handleLine(s) && s.width_mm === 300) },
  { id: 'k-drawers', room: 'Kitchen', label: 'Drawer base unit', match: kit((s) => place(s) === 'base' && /drawer/i.test(s.name)) },
  { id: 'k-sink', room: 'Kitchen', label: 'Sink unit', match: kit(nm(/sink/i)) },
  { id: 'k-hob', room: 'Kitchen', label: 'Hob unit', match: kit(nm(/hob/i)) },
  { id: 'k-corner-base', room: 'Kitchen', label: 'Base corner (blind or L)', match: kit((s) => place(s) === 'base corner') },
  { id: 'k-wall-600', room: 'Kitchen', label: 'Wall unit 600', match: kit((s) => place(s) === 'wall' && s.width_mm === 600) },
  { id: 'k-wall-900', room: 'Kitchen', label: 'Wall unit 800 to 900', match: kit((s) => place(s) === 'wall' && wide(800, 900)(s)) },
  { id: 'k-wall-glass', room: 'Kitchen', label: 'Glass wall unit', match: kit((s) => place(s) === 'wall' && /glass/i.test(s.name)) },
  { id: 'k-wall-corner', room: 'Kitchen', label: 'Wall corner', match: kit((s) => place(s) === 'wall corner') },
  { id: 'k-liftup', room: 'Kitchen', label: 'Lift-up wall unit', match: kit(nm(/lift/i)) },
  { id: 'k-tall-oven', room: 'Kitchen', label: 'Tall oven unit', match: kit((s) => place(s) === 'tall' && /oven/i.test(s.name)) },
  { id: 'k-tall-pantry', room: 'Kitchen', label: 'Tall pantry or larder', match: kit((s) => place(s) === 'tall' && !/oven|janitor/i.test(s.name)) },
  { id: 'k-pullout', room: 'Kitchen', label: 'Pull-out (bottle, janitor)', match: kit(nm(/pull ?out/i)) },
  { id: 'k-loft', room: 'Kitchen', label: 'Kitchen loft', match: (s) => cat('loft')(s) && (/kitchen/i.test(s.name) || /-T$/.test(s.code)) },
  { id: 'k-gola-base', room: 'Kitchen', label: 'Handleless base unit', match: kit((s) => place(s) === 'base' && golaLine(s)) },
  { id: 'k-gola-wall', room: 'Kitchen', label: 'Handleless wall unit', match: kit((s) => place(s) === 'wall' && golaLine(s)) },
  { id: 'k-gola-tall', room: 'Kitchen', label: 'Handleless tall unit', match: kit((s) => place(s) === 'tall' && golaLine(s)) },
  { id: 'k-dishwasher', room: 'Kitchen', label: 'Dishwasher housing or dishwasher', match: (s) => /dish ?washer/i.test(s.name), why: 'Common in urban kitchens; asked for in briefs' },
  { id: 'a-hob', room: 'Kitchen', label: 'Hob (appliance)', match: cat('appliances.hobs') },
  { id: 'a-chimney', room: 'Kitchen', label: 'Chimney', match: cat('appliances.chimneys') },
  { id: 'a-oven', room: 'Kitchen', label: 'Built-in oven', match: cat('appliances.built-in-ovens') },
  { id: 'a-micro', room: 'Kitchen', label: 'Microwave', match: cat('appliances.microwaves') },
  { id: 'a-fridge', room: 'Kitchen', label: 'Refrigerator', match: cat('appliances.refrigerators') },
  { id: 'b-hinged-2', room: 'Bedroom', label: 'Hinged wardrobe, 2 doors', match: (s) => cat('bedroom-wardrobe.hinged-wardrobes')(s) && /2 shutter|2S/i.test(s.name + s.code) },
  { id: 'b-hinged-3', room: 'Bedroom', label: 'Hinged wardrobe, 3 or more doors', match: (s) => cat('bedroom-wardrobe.hinged-wardrobes')(s) && /[34] (shutter|wooden)|[34]S|[34]WS/i.test(s.name + ' ' + s.code) },
  { id: 'b-hinged-1', room: 'Bedroom', label: 'Hinged wardrobe, 1 door', match: (s) => cat('bedroom-wardrobe.hinged-wardrobes')(s) && /1 shutter|1S/i.test(s.name + s.code) && !/dresser/i.test(s.name) },
  { id: 'b-sliding-2', room: 'Bedroom', label: 'Sliding wardrobe, 2 doors', match: (s) => cat('bedroom-wardrobe.sliding-wardrobes')(s) && /2 door/i.test(s.name) },
  { id: 'b-sliding-3', room: 'Bedroom', label: 'Sliding wardrobe, 3 or more doors', match: (s) => cat('bedroom-wardrobe.sliding-wardrobes')(s) && /[34] door/i.test(s.name) },
  { id: 'b-loft', room: 'Bedroom', label: 'Loft over a wardrobe', match: (s) => cat('loft')(s) && /^Loft Frame/i.test(s.name) && !/-T$/.test(s.code) },
  { id: 'b-internals', room: 'Bedroom', label: 'Wardrobe internals', match: cat('bedroom-wardrobe.wardrobe-internals') },
  { id: 'b-dresser', room: 'Bedroom', label: 'Dresser', match: nm(/dresser/i) },
  { id: 'b-bed-q', room: 'Bedroom', label: 'Bed, queen', match: (s) => cat('furniture.beds')(s) && bedSize(s) === 'queen' },
  { id: 'b-bed-k', room: 'Bedroom', label: 'Bed, king', match: (s) => cat('furniture.beds')(s) && bedSize(s) === 'king' },
  { id: 'b-bedside', room: 'Bedroom', label: 'Bedside table', match: (s) => /side table|bedside/i.test(s.name) && !cat('furniture.coffee-tables')(s) },
  { id: 'b-study', room: 'Bedroom', label: 'Study or work-from-home unit', match: (s) => cat('storage-other-modules.study-and-wfh-modules')(s) || /study|desk/i.test(s.name) },
  { id: 'b-kids', room: 'Bedroom', label: 'Kids\' bed or bunk', match: nm(/bunk|kids|junior/i), why: 'HomeLane sells kids\' rooms (HL Junior)' },
  { id: 'l-tv-floor', room: 'Living', label: 'TV unit, on the floor', match: (s) => /entertainment base/i.test(s.name) },
  { id: 'l-tv-wall', room: 'Living', label: 'TV unit, wall-hung', match: (s) => /entertainment (open )?suspended/i.test(s.name) },
  { id: 'l-tv-panel', room: 'Living', label: 'TV back panel', match: (s) => cat('ceiling.wall-panelling')(s) && /salvis|tv/i.test(s.name) },
  { id: 'l-crockery', room: 'Living', label: 'Crockery unit', match: nm(/crockery/i) },
  { id: 'l-shoe', room: 'Living', label: 'Shoe rack', match: nm(/shoe/i) },
  { id: 'l-pooja', room: 'Living', label: 'Pooja unit', match: (s) => cat('storage-other-modules.pooja-units')(s) || cat('furniture.mandirs')(s) },
  { id: 'l-partition', room: 'Living', label: 'Partition', match: (s) => cat('storage-other-modules.storage-partition-units')(s) || cat('site-work.partitions')(s) },
  { id: 'l-sofa-3', room: 'Living', label: 'Sofa, 3 seats', match: (s) => cat('furniture.sofas')(s) && /3-seater/.test(seats(s)) },
  { id: 'l-sofa-l', room: 'Living', label: 'Sofa with a lounger', match: (s) => cat('furniture.sofas')(s) && /lounger/.test(seats(s)) },
  { id: 'l-coffee', room: 'Living', label: 'Coffee table', match: cat('furniture.coffee-tables') },
  { id: 'l-dining-4', room: 'Dining', label: 'Dining set, 4 seats', match: (s) => cat('furniture.dining-tables')(s) && /4/.test(s.code) },
  { id: 'l-dining-6', room: 'Dining', label: 'Dining set, 6 seats', match: (s) => cat('furniture.dining-tables')(s) && /6/.test(s.code) },
  { id: 't-vanity', room: 'Bathroom', label: 'Vanity with sink', match: (s) => cat('vanity')(s) && /sink/i.test(s.name) },
  { id: 't-vanity-wall', room: 'Bathroom', label: 'Vanity wall cabinet or mirror', match: (s) => cat('vanity')(s) && place(s) === 'wall' },
  { id: 'u-utility', room: 'Utility', label: 'Utility unit (washing machine, tall)', match: nm(/utility|washing machine/i), why: 'Every 2 and 3 bedroom flat has a utility' },
  { id: 'w-ceiling', room: 'Walls and ceiling', label: 'False ceiling', match: cat('ceiling.false-ceiling') },
  { id: 'w-panel', room: 'Walls and ceiling', label: 'Wall panelling', match: (s) => /wall panel/i.test(s.name) || cat('site-work.wall-panelling')(s) },
  { id: 'w-paper', room: 'Walls and ceiling', label: 'Wallpaper', match: cat('surfaces.wallpaper') },
  { id: 'w-paint', room: 'Walls and ceiling', label: 'Paint', match: cat('surfaces.paint') },
  { id: 'w-curtain', room: 'Walls and ceiling', label: 'Curtains', match: nm(/curtain/i) },
];
