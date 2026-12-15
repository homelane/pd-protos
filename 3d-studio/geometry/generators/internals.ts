// Wardrobe internals: hosted SKUs that size themselves to the bay they sit in.
// Every board is two-tone pre-laminate: `face_front` is the visible face,
// `face_back` the reverse. Board sizes and clearances are typical conventions,
// not taken from a CID. Each internal states the smallest bay it needs, so the
// fit check can match it against a wardrobe's bays.

import { boxFrom, cylinder, sqmmToSqft, type CutSpec, type Part } from '../ir.js';
import { b, n, num, flag, choice, type GeneratorDef, type GeneratorOutput, type SlotTemplate } from './types.js';
import { LOAD_SPEC } from '../loads.js';

const T = 18;          // pre-lam board
const DB = 16;         // a wooden drawer box's sides and back: 16 mm, on runners made for 13 to 16 mm sides (Hettich Quadro IW21, Blum MOVENTO; PD, 28 Oct 2026)
const GAP = 3;         // around internal drawer fronts
const RUNNER = 13;     // side-mount runner clearance, each side
const SETBACK = 25;    // internals stop short of the shutters (hinges, handles)
const RAIL_DROP = 60;  // rail centre below the shelf above it
const METAL = '#b9bec6';
const BAY = '#efeae3';

export const INTERNAL_SLOTS: SlotTemplate[] = [
  { slot_key: 'face_front', label: 'Pre-lam, visible face', finishes: ['prelam'], default_shade: 'prelam-frosty-white' },
  { slot_key: 'face_back', label: 'Pre-lam, reverse face', finishes: ['prelam'], default_shade: 'prelam-walnut' },
];

const bayParams = () => [
  num('bay_w_mm', 'Bay width', 873, 300, 1200, 1, 'mm', 'host'),
  num('bay_h_mm', 'Bay height', 2064, 900, 2400, 1, 'mm', 'host'),
  num('bay_d_mm', 'Bay depth', 564, 300, 650, 1, 'mm', 'host'),
];

const board = (name: string, group: CutSpec['group'], band?: CutSpec['band'], extra: Partial<Part> = {}): Partial<Part> =>
  ({ slot: 'face_front', slot2: 'face_back', finish: 'satin', ...extra, cut: { name, group, ...(band ? { band } : {}) } });

/** The bay itself, drawn faintly so the internal reads in place. */
function bayContext(W: number, H: number, D: number): Part[] {
  const o = { context: true, color: BAY };
  return [
    boxFrom(-W / 2 - T, -T, 0, T, H + 2 * T, D, o),
    boxFrom(W / 2, -T, 0, T, H + 2 * T, D, o),
    boxFrom(-W / 2, -T, 0, W, T, D, o),
    boxFrom(-W / 2, H, 0, W, T, D, o),
    boxFrom(-W / 2, 0, -8, W, H, 8, o),
  ];
}

function shelfAt(W: number, D: number, y: number, name = 'Shelf'): Part {
  return boxFrom(-W / 2 + 1, y, 0, W - 2, T, D - SETBACK, board(name, 'shelf', { x: 1 }));
}

function railAt(W: number, D: number, y: number): Part[] {
  const len = W - 4;
  // a rail longer than 800 mm takes a centre support (Hettich, for a 30 x 15 oval tube; PD, 28 Oct 2026)
  const centre = len > LOAD_SPEC.rail.support_from
    ? [boxFrom(-4, y - 20, (D - SETBACK) / 2 - 15, 8, 40, 30, { color: METAL, finish: 'metal', noPlan: true, cut: { name: 'Rail centre support', group: 'hardware' } })] : [];
  return [...centre,
    cylinder(22, len, [0, y, (D - SETBACK) / 2], { axis: 'x', color: METAL, finish: 'metal', cut: { name: 'Oval hanging rail', group: 'profile' } }),
    boxFrom(-W / 2 + 2, y - 20, (D - SETBACK) / 2 - 15, 8, 40, 30, { color: METAL, finish: 'metal', noPlan: true, cut: { name: 'Rail end support', group: 'hardware' } }),
    boxFrom(W / 2 - 10, y - 20, (D - SETBACK) / 2 - 15, 8, 40, 30, { color: METAL, finish: 'metal', noPlan: true, cut: { name: 'Rail end support', group: 'hardware' } }),
  ];
}

/** Board area (both faces count as one board) and counts, for pricing. */
function finish(parts: Part[], W: number, H: number, D: number, need: { w: number; h: number; d: number }, extra: Record<string, number>, notes: string[] = []): GeneratorOutput {
  let area = 0;
  for (const p of parts) {
    if (!p.cut || !['shelf', 'carcass', 'front', 'drawer'].includes(p.cut.group)) continue;
    const s = [...p.size].sort((a, c) => c - a);
    area += s[0] * s[1];
  }
  return {
    parts: [...bayContext(W, H, D), ...parts],
    bounds: { w: W, h: H, d: D },
    contextInElevation: true,
    metrics: { units: 1, board_sqft: Math.round(sqmmToSqft(area) * 10) / 10, shelves: 0, drawers: 0, rails: 0, ...extra },
    interfaces: [{ interface_code: 'bay.wardrobe', role: 'requires', spec: { w_mm: need.w, h_mm: Math.round(need.h), d_mm: need.d } }],
    notes: [`Needs a bay at least ${need.w} x ${Math.round(need.h)} x ${need.d} mm (W x H x D).`, ...notes],
  };
}

// ---------------------------------------------------------------------------

export const shelfBay: GeneratorDef = {
  key: 'internal.shelfBay@1',
  label: 'Wardrobe internal: shelf bay',
  kinds: ['hosted'],
  description: 'Adjustable pre-lam shelves spaced evenly up one wardrobe bay.',
  params: [...bayParams(), num('shelves', 'Shelves', 5, 2, 8, 1, 'count')],
  slots: INTERNAL_SLOTS,
  build({ params: p }) {
    const W = n(p.bay_w_mm, 873), H = n(p.bay_h_mm, 2064), D = n(p.bay_d_mm, 564);
    const count = Math.round(n(p.shelves, 5));
    const pitch = H / (count + 1);
    const parts = Array.from({ length: count }, (_, i) => shelfAt(W, D, pitch * (i + 1) - T / 2));
    return finish(parts, W, H, D, { w: 300, h: (count + 1) * 180, d: 300 }, { shelves: count }, [`Shelf pitch ${Math.round(pitch)} mm.`]);
  },
};

export const drawerBay: GeneratorDef = {
  key: 'internal.drawerBay@1',
  label: 'Wardrobe internal: drawer bay',
  kinds: ['hosted'],
  description: 'An internal drawer unit on the bay floor, fronts set back behind the shutters, with an optional shelf above.',
  params: [
    ...bayParams(),
    num('drawers', 'Drawers', 3, 2, 4, 1, 'count'),
    num('front_h_mm', 'Drawer front height', 180, 150, 250, 5),
    flag('shelf_above', 'Shelf above', true),
    num('shelf_gap_mm', 'Gap to shelf above', 350, 250, 600, 10),
  ],
  slots: INTERNAL_SLOTS,
  hiddenParams: (p) => (p.shelf_above ? [] : ['shelf_gap_mm']),
  build({ params: p }) {
    const W = n(p.bay_w_mm, 873), H = n(p.bay_h_mm, 2064), D = n(p.bay_d_mm, 564);
    const count = Math.round(n(p.drawers, 3)), fh = n(p.front_h_mm, 180);
    const UD = D - SETBACK;                          // unit depth
    const UH = count * (fh + GAP) + GAP + T;         // unit height incl. top
    const parts: Part[] = [
      boxFrom(-W / 2 + 1, 0, 0, T, UH, UD, board('Drawer unit side', 'carcass', { y: 1 })),
      boxFrom(W / 2 - 1 - T, 0, 0, T, UH, UD, board('Drawer unit side', 'carcass', { y: 1 })),
      boxFrom(-W / 2 + 1 + T, UH - T, 0, W - 2 - 2 * T, T, UD, board('Drawer unit top', 'carcass', { x: 1 })),
    ];
    const iw = W - 2 - 2 * T;                        // between unit sides
    const bw = iw - 2 * RUNNER;
    const bd = Math.max(250, Math.floor((UD - 20) / 50) * 50);
    for (let i = 0; i < count; i++) {
      const y = GAP + i * (fh + GAP);
      parts.push(boxFrom(-iw / 2 + GAP, y, UD - T, iw - 2 * GAP, fh, T, board('Internal drawer front', 'front', { x: 2, y: 2 })));
      parts.push(boxFrom(-12, y + fh - 40, UD, 24, 12, 18, { color: METAL, finish: 'metal', cut: { name: 'Drawer pull 24 mm', group: 'hardware' } }));
      const bh = Math.round(Math.max(70, fh - 50)), x0 = -bw / 2, y0 = y + 15, z0 = UD - T - bd;
      const hid = { hidden: true };
      parts.push(
        boxFrom(x0, y0, z0, DB, bh, bd, board('Drawer side', 'drawer', { z: 1 }, hid)),
        boxFrom(x0 + bw - DB, y0, z0, DB, bh, bd, board('Drawer side', 'drawer', { z: 1 }, hid)),
        boxFrom(x0 + DB, y0, z0, bw - 2 * DB, bh, DB, board('Drawer back', 'drawer', { x: 1 }, hid)),
        boxFrom(x0 + DB, y0, z0 + DB, bw - 2 * DB, 8, bd - DB, board('Drawer bottom', 'drawer', undefined, hid)),
      );
    }
    let need = UH;
    let shelves = 0;
    if (b(p.shelf_above, true)) {
      const gap = n(p.shelf_gap_mm, 350);
      parts.push(shelfAt(W, D, UH + gap));
      need = UH + gap + T + 150;
      shelves = 1;
    }
    return finish(parts, W, H, D, { w: 450, h: need, d: 450 }, { drawers: count, shelves },
      [`Drawer unit ${Math.round(UH)} mm high; fronts sit ${SETBACK} mm behind the shutters.`]);
  },
};

export const hangingBay: GeneratorDef = {
  key: 'internal.hangingBay@1',
  label: 'Wardrobe internal: hanging bay',
  kinds: ['hosted'],
  description: 'A top shelf with a hanging rail below it, and an optional lower shelf for folded clothes or shoes.',
  params: [
    ...bayParams(),
    num('top_gap_mm', 'Top shelf below bay top', 380, 250, 600, 10),
    choice('lower', 'Below the hanging', 'shelf', [['shelf', 'A shelf'], ['none', 'Open to the floor']]),
    num('lower_mm', 'Lower shelf height', 900, 400, 1200, 10),
  ],
  slots: INTERNAL_SLOTS,
  hiddenParams: (p) => (p.lower === 'shelf' ? [] : ['lower_mm']),
  build({ params: p }) {
    const W = n(p.bay_w_mm, 873), H = n(p.bay_h_mm, 2064), D = n(p.bay_d_mm, 564);
    const topY = H - n(p.top_gap_mm, 380);
    const parts: Part[] = [shelfAt(W, D, topY, 'Top shelf'), ...railAt(W, D, topY - RAIL_DROP)];
    let shelves = 1;
    const lowerY = n(p.lower_mm, 900);
    if (p.lower === 'shelf') { parts.push(shelfAt(W, D, lowerY, 'Lower shelf')); shelves = 2; }
    const hang = topY - RAIL_DROP - (p.lower === 'shelf' ? lowerY + T : 0);
    return finish(parts, W, H, D, { w: 400, h: (H - topY) + RAIL_DROP + 900 + (p.lower === 'shelf' ? 400 : 0), d: 520 }, { shelves, rails: 1 },
      [`Hanging length ${Math.round(hang)} mm below the rail.`]);
  },
};

export const longHang: GeneratorDef = {
  key: 'internal.longHang@1',
  label: 'Wardrobe internal: long hanging',
  kinds: ['hosted'],
  description: 'Full-length hanging for dresses and coats: one top shelf and a rail below it.',
  params: [...bayParams(), num('top_gap_mm', 'Top shelf below bay top', 380, 250, 600, 10)],
  slots: INTERNAL_SLOTS,
  build({ params: p }) {
    const W = n(p.bay_w_mm, 873), H = n(p.bay_h_mm, 2064), D = n(p.bay_d_mm, 564);
    const topY = H - n(p.top_gap_mm, 380);
    const parts: Part[] = [shelfAt(W, D, topY, 'Top shelf'), ...railAt(W, D, topY - RAIL_DROP)];
    return finish(parts, W, H, D, { w: 400, h: (H - topY) + RAIL_DROP + 1450, d: 520 }, { shelves: 1, rails: 1 },
      [`Hanging length ${Math.round(topY - RAIL_DROP)} mm below the rail.`]);
  },
};
