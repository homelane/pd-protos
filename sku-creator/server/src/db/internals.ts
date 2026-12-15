// The standard wardrobe internals: two-tone pre-lam (Frosty White visible face,
// Walnut reverse), one per internal generator. Rates are illustrative samples.

import type { HardwareLine, Pricing } from '@sku/core';

export interface InternalSpec {
  code: string;
  name: string;
  generator_key: string;
  params: Record<string, number | string | boolean>;
  pricing: Pricing;
  hardware: HardwareLine[];
}

const PINS: HardwareLine = { hardware_code: 'ebco', component: 'Shelf support pin', qty_rule: '4 per shelf' };
const board = { label: 'Pre-lam board', metric: 'board_sqft', rate: 0 }; // values removed for the public copy

export const STANDARD_INTERNALS: InternalSpec[] = [
  {
    code: 'INT-WRD-SHF', name: 'Wardrobe internal: shelf bay, 5 shelves', generator_key: 'internal.shelfBay@1',
    params: { shelves: 5 }, pricing: { terms: [board] }, hardware: [PINS],
  },
  {
    code: 'INT-WRD-DRW', name: 'Wardrobe internal: 3-drawer bay with shelf', generator_key: 'internal.drawerBay@1',
    params: { drawers: 3, shelf_above: true },
    pricing: { terms: [board, { label: 'Drawer with runners', metric: 'drawers', rate: 0 }] },
    hardware: [{ hardware_code: 'hettich', component: 'Drawer runner', qty_rule: '1 pair per drawer' }, PINS],
  },
  {
    code: 'INT-WRD-HNG', name: 'Wardrobe internal: hanging bay with lower shelf', generator_key: 'internal.hangingBay@1',
    params: { lower: 'shelf' },
    pricing: { terms: [board, { label: 'Hanging rail', metric: 'rails', rate: 0 }] }, hardware: [PINS],
  },
  {
    code: 'INT-WRD-LNG', name: 'Wardrobe internal: long hanging', generator_key: 'internal.longHang@1',
    params: {}, pricing: { terms: [board, { label: 'Hanging rail', metric: 'rails', rate: 0 }] }, hardware: [PINS],
  },
];

export const INTERNALS_CATEGORY = 'bedroom-wardrobe.wardrobe-internals';
