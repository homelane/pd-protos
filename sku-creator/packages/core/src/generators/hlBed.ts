// HomeLane's own beds (homelanestore.com > HomeLane Beds), each design modelled to the store's photos so it looks the
// way it is sold: its headboard, base and storage, its legs, and every fabric or finish it comes in, with that
// fabric's weave or the wood's grain. Sizes and fabrics live in hlbed/data.ts, designs in hlbed/*Beds.ts. Bought,
// not manufactured: no cut list. Shown dressed (mattress and bedding), which the store sells separately.
import { measure } from '../ir.js';
import { b, choice, flag, s, type GeneratorDef } from './types.js';
import { BED_FINISHES, BEDS, SIZE_LABEL, bedFinish, overallOf, type BedSize } from './hlbed/data.js';
import { dressing, padded, plinth, type BedDesignFn } from './hlbed/kit.js';
import { PANEL_BEDS } from './hlbed/panelBeds.js';
import { SHAPED_BEDS } from './hlbed/shapedBeds.js';
import { JB_BEDS } from './hlbed/jbBeds.js';
import { WOOD_BEDS } from './hlbed/woodBeds.js';

const DESIGNS: Record<string, BedDesignFn> = { ...PANEL_BEDS, ...SHAPED_BEDS, ...JB_BEDS, ...WOOD_BEDS };
const HEIGHTS = [...new Set(BEDS.flatMap((d) => d.heights))].sort((a, b2) => a - b2);

/** until a design is modelled: a plain bed at its size, so a SKU never fails to draw */
const plain: BedDesignFn = (c) => {
  const { w: W, d: D, h: H, look } = c, base = c.spec.bed_h ?? 350, t = 80;
  return [padded(-W / 2, 0, 0, W, H, t, look), plinth(-W / 2, W / 2, t, D, 14), padded(-W / 2, 14, t, W, base - 14, D - t, look),
    ...dressing(c, -W / 2 + 18, W / 2 - 18, t, D - 18, base - 20)];
};

export const hlBed: GeneratorDef = {
  key: 'furniture.hlBed@1',
  label: 'HomeLane bed',
  kinds: ['fixed'],
  description: "HomeLane's own beds, each design modelled to the store's photos: its headboard (channels, tufting, wings, arches, carving), its base and storage, its legs, and every fabric or finish it is sold in with that fabric's weave or the wood's grain. Queen and king, and each headboard height the store sells. Shown with a mattress and bedding, sold separately.",
  params: [
    choice('design', 'Design', 'channel', BEDS.map((d) => [d.id, d.name])),
    choice('size', 'Size', 'queen', Object.entries(SIZE_LABEL) as [string, string][]),
    choice('headboard', 'Headboard height', 'std', [['std', 'As sold'], ...HEIGHTS.map((h) => [String(h), `${h} mm`] as [string, string])]),
    choice('finish', 'Fabric or finish', 'savannah_903', BED_FINISHES.map((f) => [f.id, `${f.name} (${f.collection})`])),
    flag('dressing', 'Mattress and bedding (styling, not sold with the bed)', true),
  ],
  slots: [],
  mountFor: () => 'floor',
  build(ctx) {
    const spec = BEDS.find((d) => d.id === s(ctx.params.design, 'channel')) ?? BEDS[0];
    const want = s(ctx.params.size, 'queen') as BedSize;
    const size = (spec.sizes[want] ? want : (Object.keys(spec.sizes)[0] as BedSize));
    const foot = overallOf(spec, size)!;
    const asked = Number(s(ctx.params.headboard, 'std'));
    const h = Number.isFinite(asked) && asked > 0 ? spec.heights.reduce((a, x) => (Math.abs(x - asked) < Math.abs(a - asked) ? x : a), spec.heights[0]) : spec.heights[0];
    const fin = bedFinish(s(ctx.params.finish, '')), finish = fin && spec.finishes.includes(fin.id) ? fin : bedFinish(spec.finishes[0])!;
    const hex = finish.id === 'sheesham' ? spec.wood ?? finish.hex : finish.hex;
    const design = DESIGNS[spec.id] ?? plain;
    const parts = design({ spec, size, w: foot.w, d: foot.d, h, look: { fabric: hex, kind: finish.kind, leg: '#1e1e20', legFinish: 'metal' }, dress: b(ctx.params.dressing, true) });
    const notes = [`${spec.name} (${spec.store_name}), ${SIZE_LABEL[size]}, headboard ${h} mm, in ${finish.name}.`,
      `Size: ${spec.source[size]}.`,
      ...(spec.head ? [`The page's size is the base; the headboard adds ${spec.head.back} mm behind it${spec.head.sides ? ` and its wings ${spec.head.sides} mm either side` : ''}, as drawn from the photos.`] : []), spec.storage === 'none' ? 'No storage.' : `${spec.storage === 'hydraulic' ? 'Hydraulic' : 'Box'} storage.`,
      'Mattress and bedding are drawn for styling; the bed is sold without them.', 'Bought, not manufactured: no cut list.'];
    if (size !== want) notes.unshift(`${spec.name} is not sold as a ${SIZE_LABEL[want]}; drawn as the ${SIZE_LABEL[size]}.`);
    if (Number.isFinite(asked) && asked > 0 && asked !== h) notes.unshift(`${spec.name} is not sold with a ${asked} mm headboard; drawn at ${h} mm.`);
    if (!DESIGNS[spec.id]) notes.unshift(`${spec.name} is not modelled yet: a plain bed at its size stands in.`);
    return { parts, bounds: measure(parts), metrics: { units: 1 }, notes };
  },
};
