// Sofas from the HomeLane Store's other makers (Sleepyhead, Duroflex, Durian, HomesToLife), each design modelled the way
// HomeLane's own sofas are (PD, 9 Nov 2026: "The V1's actual design is wonderful ... We need to use whatever system we
// have used for that ... Let's build 10 more sofa modules using the same system"): the upholsterer's kit of
// generators/hlsofa (cushions that crown, bolsters, piping, buttons, legs), a design per sofa in sofadesigns/designs drawn
// to the store's photos and stated sizes and checked against them by render (designs/scripts/render.ts); its fabrics read
// off each variant's photo by Haiku (designs/scripts/sofa-fabrics.ts, sofadesigns/fabrics.ts), each with its weave.
// Sets are pieces laid out round a coffee table's space. Bought, not manufactured: no cut list.
import { measure, partExtent, type Part } from '../ir.js';
import { choice, s, type GeneratorDef } from './types.js';
import type { Look } from './hlsofa/kit.js';
import { SOFA_DESIGNS } from './sofadesigns/designs/index.js';
import { SOFA_FABRICS } from './sofadesigns/fabrics.js';
import { CONFIG_LABEL, SET_PIECES, isSet, type PieceConfig, type SofaConfig, type SofaDesign } from './sofadesigns/types.js';
import { turnParts } from './sofadesigns/turn.js';

/** between a set's pieces, and from the main piece's front to an ottoman */
const GAP = 150, OTTOMAN_GAP = 350;
const allFabrics = Object.values(SOFA_FABRICS).flat();

/** one piece at its own size (x centred, back on z 0), or null when the design is not sold as it */
function piece(d: SofaDesign, config: PieceConfig, look: Look, accent: Look): Part[] | null {
  const size = d.spec.sizes[config];
  return size ? d.build({ spec: d.spec, config, size, look, accent }) : null;
}
/** the box round a piece's parts, mm */
function extentOf(parts: Part[]) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of parts) { const e = partExtent(p); for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], e.min[i]); max[i] = Math.max(max[i], e.max[i]); } }
  return { min, max };
}

export const sofaDesign: GeneratorDef = {
  key: 'furniture.sofaDesign@1',
  label: 'Sofa, modelled to its photos',
  kinds: ['fixed'],
  description: "A sofa from the HomeLane Store's other makers, each design modelled the way HomeLane's own sofas are: its arms, back, seat and scatter cushions, tufting and piping, its legs, drawn to the store's photos and sizes; every fabric it is sold in, read off its photos, with that fabric's weave. Single pieces, sofas with a lounger, and sets laid out round a coffee table.",
  params: [
    choice('design', 'Design', SOFA_DESIGNS[0].spec.id, SOFA_DESIGNS.map((d) => [d.spec.id, `${d.spec.name} (${d.spec.maker})`])),
    choice('config', 'Configuration', '3s', Object.entries(CONFIG_LABEL) as [string, string][]),
    choice('fabric', 'Fabric', allFabrics[0]?.id ?? 'as_drawn', allFabrics.length ? allFabrics.map((f) => [f.id, f.name]) : [['as_drawn', 'As drawn']]),
  ],
  slots: [],
  mountFor: () => 'floor',
  build(ctx) {
    const d = SOFA_DESIGNS.find((x) => x.spec.id === s(ctx.params.design, '')) ?? SOFA_DESIGNS[0], spec = d.spec;
    const fabrics = SOFA_FABRICS[spec.id] ?? [];
    const fab = fabrics.find((f) => f.id === s(ctx.params.fabric, '')) ?? fabrics[0];
    const look: Look = { fabric: fab?.hex ?? spec.fallback.hex, kind: fab?.kind ?? spec.fallback.kind, leg: spec.legs.leg, legFinish: spec.legs.legFinish, legWood: spec.legs.wood };
    const accent: Look = fab?.accent ? { ...look, fabric: fab.accent.hex, kind: fab.accent.kind } : look;
    const want = s(ctx.params.config, '3s') as SofaConfig;
    const sold = (c: SofaConfig) => (isSet(c) ? SET_PIECES[c].every((p) => spec.sizes[p]) : !!spec.sizes[c]);
    const config: SofaConfig = sold(want) ? want : ((Object.keys(spec.sizes)[0] as PieceConfig) ?? '3s');
    const notes = [`${spec.name} by ${spec.maker}, ${CONFIG_LABEL[config]}, in ${fab ? fab.name : 'its photo colour'}.`, `Size: ${spec.source}.`, 'Bought, not manufactured: no cut list.'];
    if (config !== want) notes.unshift(`${spec.name} is not drawn as ${CONFIG_LABEL[want] ?? want}; drawn as ${CONFIG_LABEL[config]}.`);
    let parts: Part[] = [];
    if (!isSet(config)) parts = piece(d, config, look, accent) ?? [];
    else {
      const [first, ...rest] = SET_PIECES[config];
      const main = piece(d, first, look, accent)!, mb = extentOf(main), W1 = mb.max[0] - mb.min[0], D1 = mb.max[2];
      parts = [...main];
      let side = 0;
      for (const p of rest) {
        const own = piece(d, p, look, accent)!, b = extentOf(own), w = b.max[0] - b.min[0], dep = b.max[2];
        if (p === 'ottoman') {
          // in front of the seats, clear of the lounger
          const x = first.endsWith('_l') ? W1 / 6 : -W1 / 6;
          parts.push(...turnParts(own, 0, x, D1 + OTTOMAN_GAP));
          continue;
        }
        // side pieces face in: the first on the main piece's left, the next on its right, their backs out, a little forward
        const left = side++ % 2 === 0, dz = D1 * 0.5 + w / 2;
        parts.push(...(left ? turnParts(own, 90, -W1 / 2 - GAP - dep, dz) : turnParts(own, -90, W1 / 2 + GAP + dep, dz)));
      }
      notes.push(`A set: ${SET_PIECES[config].map((p) => CONFIG_LABEL[p]).join(', ')}, laid out round a coffee table's space.`);
    }
    return { parts, bounds: measure(parts), metrics: { units: isSet(config) ? SET_PIECES[config].length : 1 }, notes };
  },
};
