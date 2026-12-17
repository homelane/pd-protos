// HomeLane's own sofas (homelanestore.com > HomeLane Sofas), each design modelled to the store's drawings and renders
// so it looks the way it is sold: shape, cushions, arms, legs, and every fabric it comes in with that fabric's weave.
// Designs live in hlsofa/ (newRange.ts, classicRange.ts), sizes and fabrics in hlsofa/data.ts. Bought, not
// manufactured: no cut list.
import { measure } from '../ir.js';
import { choice, s, type GeneratorDef } from './types.js';
import { CONFIG_LABEL, NEW_RANGE_FABRICS, OLD_RANGE_FABRICS, SOFAS, type SofaConfig } from './hlsofa/data.js';
import { block, split, type Look } from './hlsofa/kit.js';
import { NEW_DESIGNS, type Design } from './hlsofa/newRange.js';
import { CLASSIC_DESIGNS } from './hlsofa/classicRange.js';
import { PHOTO_COLOURS } from './hlsofa/photoColours.js';

const LEGS: Record<string, Pick<Look, 'leg' | 'legFinish' | 'legWood'>> = {
  steel: { leg: '#2a2b2e', legFinish: 'metal' }, metal: { leg: '#2f3033', legFinish: 'metal' },
  wood: { leg: '#5a3a26', legFinish: 'satin', legWood: true }, pvc: { leg: '#3a2c24', legFinish: 'satin' }, abs: { leg: '#2c2622', legFinish: 'satin' },
};

/** until a design is modelled: a plain sofa at its size, so a SKU never fails to draw */
const plain: Design = ({ size, look, spec }) => {
  const { w: W, d: D, h: H } = size, y0 = 120, arm = 160, back = 180;
  return [
    block(-W / 2, y0, 0, W, H - y0, back, look), ...[-1, 1].map((sd) => block(sd > 0 ? W / 2 - arm : -W / 2, y0, back, arm, 620 - y0, D - back, look)),
    ...split(-W / 2 + arm, W / 2 - arm, W > 1500 ? 3 : 1).map(([a, b]) => block(a, y0, back, b - a, spec.seat_h - y0, D - back, look)),
  ];
};

export const hlSofa: GeneratorDef = {
  key: 'furniture.hlSofa@1',
  label: 'HomeLane sofa',
  kinds: ['fixed'],
  description: "HomeLane's own sofas, each design modelled to the store's dimension drawings and renders: its arms, back, seat and bolster cushions, piping and tufting, its legs, and every fabric it is sold in with that fabric's weave (velvet, PU, woven). Configurations as sold: 1, 2 and 3 seaters, loungers, sofas with a lounger, sectionals and an ottoman.",
  params: [
    choice('design', 'Design', 'mavaro', SOFAS.map((d) => [d.id, d.design === d.name ? d.name : `${d.name} (${d.design})`])),
    choice('config', 'Configuration', '3s', Object.entries(CONFIG_LABEL) as [string, string][]),
    choice('fabric', 'Fabric', 'napoli_persian', [...NEW_RANGE_FABRICS, ...OLD_RANGE_FABRICS].map((f) => [f.id, `${f.name} (${f.collection})`])),
  ],
  slots: [],
  mountFor: () => 'floor',
  build(ctx) {
    const spec = SOFAS.find((d) => d.id === s(ctx.params.design, 'mavaro')) ?? SOFAS[0];
    const want = s(ctx.params.config, '3s') as SofaConfig;
    const config = (spec.sizes[want] ? want : (Object.keys(spec.sizes)[0] as SofaConfig));
    const size = spec.sizes[config]!;
    const range = spec.range === 'new' ? NEW_RANGE_FABRICS : OLD_RANGE_FABRICS;
    const fab = range.find((f) => f.id === s(ctx.params.fabric, '')) ?? range.find((f) => f.sold) ?? range[0];
    // the fabric as its sofas photograph (Haiku, designs/scripts/hl-colours.ts) where three or more photos agree, else V1's swatch
    const look: Look = { fabric: PHOTO_COLOURS[fab.id]?.hex ?? fab.hex, kind: fab.kind, ...LEGS[spec.legs] };
    const design = NEW_DESIGNS[spec.id] ?? CLASSIC_DESIGNS[spec.id] ?? plain;
    const parts = design({ spec, config, size, look });
    const notes = [`${spec.name}${spec.design !== spec.name ? ` (design ${spec.design})` : ''}, ${CONFIG_LABEL[config]}, in ${fab.name} (${fab.collection}).`,
      `Size: ${spec.source}.`, 'Bought, not manufactured: no cut list.'];
    if (config !== want) notes.unshift(`${spec.name} is not sold as ${CONFIG_LABEL[want]}; drawn as ${CONFIG_LABEL[config]}.`);
    if (!NEW_DESIGNS[spec.id] && !CLASSIC_DESIGNS[spec.id]) notes.unshift(`${spec.name} is not modelled yet: a plain sofa at its size stands in.`);
    // the older range is priced by fabric grade: the SKU's composite price adds the grade's premium over Gold
    const grade = (g: string) => (fab.collection === g ? 1 : 0);
    return { parts, bounds: measure(parts), metrics: { units: 1, grade_gold: grade('Gold'), grade_diamond: grade('Diamond'), grade_ruby: grade('Ruby') }, notes };
  },
};
