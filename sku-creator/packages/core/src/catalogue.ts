// One catalogue, Nucleus (PD, 20 Oct 2026: "You don't need to maintain nucleus and valence as separate tags. Just unify
// the entire catalogue as one and just call it nucleus"). Everything HomeLane sells is in it: made to measure (generated
// from parameters and sized to the space: modules, wardrobes, internals, ceilings, surfaces), ready-made (fixed-size
// items bought as they are: furniture, TVs, appliances, décor) and site work our partners build on site. How an item
// gets its size is its kind (SKU_KINDS), not a second catalogue; Valence, the old name of the ready-made line, is gone.

import type { SkuKind } from './types.js';

export type CatalogueLine = 'nucleus';
export const CATALOGUE_LINES: CatalogueLine[] = ['nucleus'];

export const CATALOGUE_INFO: Record<CatalogueLine, { label: string; tagline: string; desc: string; kinds: SkuKind[] }> = {
  nucleus: { label: 'Nucleus', tagline: "HomeLane's catalogue", desc: 'Everything HomeLane sells, in one catalogue: made to measure (modules, wardrobes, internals, ceilings, surfaces), ready-made (furniture, TVs, appliances, lights, décor) and site work (false ceilings, panelling, mandirs, partitions).',
    kinds: ['parametric', 'hosted', 'surface', 'fixed', 'site'] },
};

export const catalogueOf = (_kind: SkuKind): CatalogueLine => 'nucleus';
/** ready-made or site work: bought as it is or built on site, with no cut list of ours */
export const readyMade = (kind: SkuKind) => kind === 'fixed' || kind === 'site';
