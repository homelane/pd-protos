// Is a unit closed? Wardrobes, lofts, TV units and cabinets are drawn and sold closed: a side panel each end, a top,
// and doors or drawer fronts over the opening (PD, 18 Oct 2026: a TV wall and a wardrobe loft looked open from the
// side). A Frame and Shutter loft is a frame with shutters (no sides, no top); an open base has no fronts; a Fusion
// open suspended cabinet leaves half its face open. Create checks each unit it picks against this, so it can choose a
// closed one, or say that it did not.
//
// As cabinets are built the world over (PD, 19 Oct 2026: "whatever is the globally followed framework"):
// - an L corner is two arms on one carcass: a back on each wall, an end side at the end of each arm, and no side at the
//   inner corner, where the arms meet (KCMA A161.1 2.1: fully enclosed; the corner is the join). Its opening is each
//   arm's front, less the other arm's depth;
// - a frame-and-shutter loft is a frame and shutters only: it is closed in place, by the walls it stands between, the
//   ceiling over it and the unit under it (AWS 10: ends that butt walls are concealed). Where an end is open, SpaceCraft
//   closes it with a loft side panel, the top with a top filler to the ceiling and the bottom with a loft base where
//   nothing is under it (Frame and Shutter Loft CID V3). Away from walls, or under a ceiling it cannot meet, a Loft Box
//   (its own sides and top) is the unit to use.
import type { GeometryIR, Part } from './ir.js';

export interface Closure {
  /** false for a flat panel, a filler or a profile, which has no inside to be open */
  applies: boolean;
  closed: boolean;
  /** what is open, in words: "no side panels", "no top", "open front" */
  open: string[];
  /** the share of the opening that has a door, drawer front or glass over it, 0 to 1 */
  front: number;
  /** a unit closed where it is fitted rather than by its own boards (a frame loft): what closes it there */
  inPlace?: string[];
}

const lo = (p: Part, i: number) => p.at[i] - p.size[i] / 2;
const hi = (p: Part, i: number) => p.at[i] + p.size[i] / 2;
const FACE = new Set(['front', 'glass']);
const BOARD = new Set(['carcass', 'worktop', 'back', 'shelf', 'plinth']);

/** A fronts share below this leaves too much of the opening open to call the unit closed (a base unit's plinth takes about a fifth). */
export const CLOSED_FRONT = 0.7;

export function closureOf(ir: GeometryIR): Closure {
  const parts = ir.parts.filter((p) => !p.context && !(p.hidden && p.cut?.group !== 'drawer'));
  const boards = parts.filter((p) => BOARD.has(p.cut?.group ?? ''));
  const faces = parts.filter((p) => FACE.has(p.cut?.group ?? ''));
  const body = [...boards, ...faces];
  if (!boards.length || !body.length) return { applies: false, closed: true, open: [], front: 1 };
  const min = [0, 1, 2].map((i) => Math.min(...body.map((p) => lo(p, i)))), max = [0, 1, 2].map((i) => Math.max(...body.map((p) => hi(p, i))));
  // the unit's own envelope can be bigger than its boards: a frame loft is 100 mm of frame at the front of a bay as deep as the unit below
  const W = Math.max(max[0] - min[0], ir.bounds.w), H = Math.max(max[1] - min[1], ir.bounds.h), D = Math.max(max[2] - min[2], ir.bounds.d);
  // a flat panel, a filler, a profile or a rail: nothing inside to be open
  if (D <= 60 || W <= 60 || H <= 60) return { applies: false, closed: true, open: [], front: 1 };

  const carcass = boards.filter((p) => p.cut?.group === 'carcass' || p.cut?.group === 'worktop');
  // a frame-and-shutter loft: a frame with shutters, closed in place (see the header)
  if (carcass.some((p) => /^Frame stile/.test(p.cut?.name ?? '')) && !carcass.some((p) => /^Side panel/.test(p.cut?.name ?? ''))) {
    const area = faces.reduce((a, p) => a + p.size[0] * p.size[1], 0), front = Math.min(1, area / (W * H));
    return { applies: true, closed: false, open: ['no side panels', 'no top'], front,
      inPlace: ['the walls or units at its ends, else a loft side panel', 'the ceiling, with a loft top filler up to it', 'the unit under it, else a loft base'] };
  }
  // an L corner: two arms, an end side at each arm's end, none at the inner corner (see the header)
  if (carcass.some((p) => /\(return/i.test(p.cut?.name ?? ''))) return lCorner(carcass, faces, min, max);
  const side = (edge: 'left' | 'right') => carcass.some((p) => p.size[0] <= 45 && p.size[1] >= H * 0.75 && p.size[2] >= D * 0.6
    && (edge === 'left' ? lo(p, 0) <= min[0] + 30 : hi(p, 0) >= max[0] - 30));
  const left = side('left'), right = side('right');
  // a base unit waits for the counter (its rippers carry it); anything else needs its own top
  const top = carcass.some((p) => p.size[1] <= 45 && p.size[0] >= W * 0.7 && p.size[2] >= D * 0.6 && hi(p, 1) >= max[1] - 80)
    || carcass.some((p) => /ripper/i.test(p.cut?.name ?? ''));
  const area = faces.reduce((a, p) => a + p.size[0] * p.size[1], 0);
  const front = Math.min(1, area / (W * H));

  const open: string[] = [];
  if (!left && !right) open.push('no side panels');
  else if (!left) open.push('no left side panel');
  else if (!right) open.push('no right side panel');
  if (!top) open.push('no top');
  if (front < CLOSED_FRONT) open.push(front < 0.05 ? 'open front, no doors or drawers' : `open front, ${Math.round((1 - front) * 100)}% of the opening has no door or drawer`);
  return { applies: true, closed: open.length === 0, open, front };
}

/** An L corner's closure, arm by arm: the main arm runs along x to its end side at +x, the return arm along z to its end
 *  side at +z; each arm's opening is its length less the other arm's depth. */
function lCorner(carcass: Part[], faces: Part[], min: number[], max: number[]): Closure {
  const H = max[1] - min[1];
  const endX = carcass.find((p) => p.size[0] <= 45 && p.size[1] >= H * 0.75 && hi(p, 0) >= max[0] - 30 && lo(p, 2) <= min[2] + 30);
  const endZ = carcass.find((p) => p.size[2] <= 45 && p.size[1] >= H * 0.75 && hi(p, 2) >= max[2] - 30);
  const D = endX ? endX.size[2] : 0, Dr = endZ ? endZ.size[0] + (lo(endZ, 0) - min[0]) : 0;
  const top = carcass.some((p) => /top|ripper/i.test(p.cut?.name ?? '') && hi(p, 1) >= max[1] - 80);
  // a front facing z (main arm) is wide in x, one facing x (return arm) wide in z
  const area = faces.reduce((a, p) => a + Math.max(p.size[0], p.size[2]) * p.size[1], 0);
  const opening = Math.max(1, ((max[0] - min[0]) - Dr) + ((max[2] - min[2]) - D)) * H;
  const front = Math.min(1, area / opening);
  const open: string[] = [];
  if (!endX && !endZ) open.push('no end side on either arm');
  else if (!endX) open.push('no end side on the main arm');
  else if (!endZ) open.push('no end side on the return arm');
  if (!top) open.push('no top');
  if (front < CLOSED_FRONT) open.push(front < 0.05 ? 'open front, no doors or drawers' : `open front, ${Math.round((1 - front) * 100)}% of the opening has no door or drawer`);
  return { applies: true, closed: open.length === 0, open, front };
}
