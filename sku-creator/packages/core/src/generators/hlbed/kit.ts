// What every HomeLane bed design is built from: an upholstered or wooden base, wood boards with a grain, and the
// mattress and bedding a bed is shown dressed in (styling only: the store sells every bed without a mattress).
// Millimetres; x centred across the bed, y up from the floor, z from the wall (the back of the headboard) to the foot.
// The upholsterer's kit the sofas use (hlsofa/kit.ts: soft blocks, tufting, piping, buttons, legs) works here too.
import { boxFrom, cushion, tube, type Part } from '../../ir.js';
import { block, shade, type Look } from '../hlsofa/kit.js';
import { KING_MATTRESS, QUEEN_MATTRESS, type BedSize, type BedSpec } from './data.js';

export interface BedCtx {
  spec: BedSpec; size: BedSize;
  /** overall width, length (headboard back to foot) and height (the headboard's top), as sold */
  w: number; d: number; h: number;
  /** the upholstery (fabric colour and kind) or, on a wooden bed, the wood (kind 'wood'); legs and metal trim */
  look: Look;
  /** draw the mattress and bedding */
  dress: boolean;
}
export type BedDesignFn = (c: BedCtx) => Part[];
export const mattressOf = (size: BedSize) => (size === 'king' ? KING_MATTRESS : QUEEN_MATTRESS);

/** a board of solid wood or laminate, from its min corner, its grain along its longest face direction */
export function board(x0: number, y0: number, z0: number, w: number, h: number, d: number, color: string, o: { radius?: number } = {}): Part {
  return boxFrom(x0, y0, z0, w, h, d, { color, finish: 'satin', fabric: 'wood', ...(o.radius ? { radius: o.radius } : {}) });
}

/** an upholstered box (a bed base, a rail, a headboard slab): soft edges, flat faces unless given a crown, in the bed's fabric */
export function padded(x0: number, y0: number, z0: number, w: number, h: number, d: number, look: Look, o: { r?: number; crown?: number; color?: string; tufts?: Part['tufts'] } = {}): Part {
  return block(x0, y0, z0, w, h, d, look, { r: o.r ?? Math.min(30, Math.min(w, h, d) * 0.25), crown: o.crown ?? 0, color: o.color, tufts: o.tufts });
}

/** a dark plinth set back under a base, so the box reads as floating a little off the floor */
export function plinth(x0: number, x1: number, z0: number, z1: number, h: number, inset = 30): Part {
  return boxFrom(x0 + inset, 0, z0 + inset, x1 - x0 - 2 * inset, h, z1 - z0 - 2 * inset, { color: '#1f1c1a', finish: 'matte' });
}

const MATTRESS = '#cdc5b6', DUVET = '#a99f92', PILLOW = '#cdc4b6', THROW = '#7b6f62';
/**
 * The mattress (the store's 60 x 78 in queen or 72 x 78 in king) and simple bedding, for showing the bed as it is
 * photographed: a duvet over the lower two thirds with a turned-down edge, two pillows against the headboard and a
 * throw across the foot. Never white (PD, 15 Oct 2026). Kept inside the frame: centred across `x0..x1`, from `z0`
 * (the headboard's face) toward `z1` (the inside of the foot), on a platform at `y`.
 */
export function dressing(c: BedCtx, x0: number, x1: number, z0: number, z1: number, y: number, thick = 190): Part[] {
  if (!c.dress) return [];
  const m = mattressOf(c.size), mw = Math.min(m.w, x1 - x0 - 6), md = Math.min(m.d, z1 - z0 - 6), cx = (x0 + x1) / 2;
  const mz = z0 + 3, top = y + thick, soft = { finish: 'fabric' as const, fabric: 'linen' as const };
  const duvetZ = mz + md * 0.34, dd = md * 0.66 + 10, dw = mw + 30;
  const PL = 400, PT = 150, room = c.h - 12 - top;
  // reclined as photographed (the headboard's carving, tufting or shelves show above them), and further where the
  // headboard is low; from upright, the pillow's height being its length and thickness projected
  let lean = (62 * Math.PI) / 180;
  while (lean < (80 * Math.PI) / 180 && PL * Math.cos(lean) + PT * Math.sin(lean) > room) lean += Math.PI / 90;
  const rise = PL * Math.cos(lean) + PT * Math.sin(lean);
  return [
    cushion([mw, thick, md], [cx, y + thick / 2, mz + md / 2], { radius: 45, crown: 0, color: MATTRESS, ...soft }),
    cushion([dw, 46, dd], [cx, top + 18, duvetZ + dd / 2], { radius: 22, crown: 6, color: DUVET, ...soft }),
    // a tube's extent runs a radius past its end points, so they stop short of the duvet's edges
    tube([[cx - dw / 2 + 40, top + 30, duvetZ + 28], [cx + dw / 2 - 40, top + 30, duvetZ + 28]], 58, { color: shade(DUVET, 1.12), ...soft }),
    // pillows lean back on the headboard, reclined, and lower still where its top is near (the 810 headboard)
    ...[-1, 1].map((sd) => cushion([mw / 2 - 90, PL, PT], [cx + sd * (mw / 4), top + rise / 2 - 6, mz + (PL * Math.sin(lean) + PT * Math.cos(lean)) / 2 + 10],
      { radius: 60, crown: 22, rot: [-(lean * 180) / Math.PI, 0, 0], color: PILLOW, ...soft })),
    cushion([dw + 6, 22, 420], [cx, top + 52, mz + md - 330], { radius: 10, crown: 0, color: THROW, ...soft }),
  ];
}
