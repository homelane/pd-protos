// Coffee, side and dining tables and a study desk from the HomeLane Store drawn to their photos (PD, 25 Oct 2026:
// "bring forward 3-5 diverse ones per category ... sufficient detail that's visible"). The store import had drawn every
// table as a slab on four sticks (proxy.table@1), whatever its base: a pebble, a gold cage, twin fluted pedestals. Each
// design here is a way a table is built; built to the stated W x D x H in its own colours (hex, read off its photo).

import { boxFrom, cylinder, extrude, lathe, measure, tube, type Part, type PartFinish } from '../../ir.js';
import { slantLeg } from '../hlsofa/newRange.js';
import { choice, fitting, s, type GeneratorDef } from '../types.js';
import { arc, colour, hex, roundRect, tone, type P2 } from './shared.js';

type Design = 'pebble_dish' | 'marble_gold_frame' | 'wood_shelf' | 'nesting_frustum' | 'slab_blocks'
  | 'c_frame' | 'round_x_frame' | 'splayed_legs' | 'glass_waterfall' | 'tripod_boards'
  | 'round_cage' | 'oval_twin_pedestal' | 'wood_end_frames' | 'marble_slant_trestle' | 'desk_pedestal'
  | 'four_legs' | 'pedestal' | 'box_drawers' | 'x_panels';
const DESIGNS: [Design, string][] = [
  ['pebble_dish', 'A dish top balanced on a sculpted pebble'],
  ['marble_gold_frame', 'Stone top in a metal frame, hourglass legs at each end, a frame along the floor'],
  ['wood_shelf', 'Wood top on square legs with an apron and a shelf under'],
  ['nesting_frustum', 'Two nesting tables, square stone tops on flared metal bases'],
  ['slab_blocks', 'A thick stone slab on four wood blocks'],
  ['c_frame', 'C-table: a tray top, a braced side frame, a magazine tray at the floor, slides under a bed or sofa'],
  ['round_x_frame', 'Round top in a metal rim on crossed metal legs and a floor frame'],
  ['splayed_legs', 'Soft-cornered stone top on four tapered splayed legs with metal tips'],
  ['glass_waterfall', 'Bent glass: a top and side in one, a lower shelf, wood legs'],
  ['tripod_boards', 'Round wood top on three bowed board legs'],
  ['round_cage', 'Round stone top on a cage of metal rods, a star foot'],
  ['oval_twin_pedestal', 'Oval stone top on twin fluted wood pedestals'],
  ['wood_end_frames', 'Solid wood top on metal end frames joined at the floor'],
  ['marble_slant_trestle', 'Stone top on slanted metal trestle legs joined at the floor'],
  ['desk_pedestal', 'Study desk: a top on a drawer pedestal and a side panel, a modesty panel at the back'],
  ['four_legs', 'A top (its shape set by top_shape) on four legs (straight, tapered or turned: leg_style) with an apron under it'],
  ['pedestal', 'A top (round, oval or square) on one central column with a round foot (or a cross foot: leg_style cross)'],
  ['box_drawers', 'A low box under the top with drawers in its front (or none: an open box or a lift-up top), on a recessed plinth or short legs'],
  ['x_panels', 'Two panels crossing in an X under the top (one in the second colour), on a plinth'],
];
const SIZE: Record<Design, { w: number; d: number; h: number }> = {
  pebble_dish: { w: 508, d: 457, h: 457 }, marble_gold_frame: { w: 1118, d: 584, h: 457 }, wood_shelf: { w: 1200, d: 600, h: 460 }, nesting_frustum: { w: 800, d: 800, h: 410 },
  slab_blocks: { w: 914, d: 914, h: 356 }, c_frame: { w: 257, d: 450, h: 668 }, round_x_frame: { w: 457, d: 457, h: 508 }, splayed_legs: { w: 559, d: 559, h: 406 },
  glass_waterfall: { w: 400, d: 400, h: 500 }, tripod_boards: { w: 390, d: 390, h: 460 }, round_cage: { w: 1219, d: 1219, h: 762 }, oval_twin_pedestal: { w: 1803, d: 889, h: 762 },
  wood_end_frames: { w: 1981, d: 940, h: 762 }, marble_slant_trestle: { w: 1219, d: 813, h: 762 }, desk_pedestal: { w: 1050, d: 600, h: 760 },
  four_legs: { w: 1500, d: 900, h: 760 }, pedestal: { w: 1100, d: 1100, h: 760 }, box_drawers: { w: 1100, d: 600, h: 420 }, x_panels: { w: 2100, d: 1100, h: 760 },
};
type TopKind = 'wood' | 'marble' | 'glass' | 'stone' | 'painted';
type BaseKind = 'wood' | 'metal' | 'painted';
interface Ctx { W: number; D: number; H: number; top: Partial<Part>; base: Partial<Part>; accent: Partial<Part>; topHex: string; baseHex: string; shape?: string; legs?: string; thick?: number;
  legMm?: number; inset?: number; legCount?: number; grooves?: string; drawers?: number; columns?: number }
const topLook = (c: string, k: TopKind): Partial<Part> => (k === 'wood' ? { color: c, finish: 'satin', fabric: 'wood' } : k === 'glass' ? { color: c, finish: 'glass', opacity: 0.35 }
  : k === 'painted' ? { color: c, finish: 'satin' } : { color: c, finish: 'gloss' });
const baseLook = (c: string, k: BaseKind): Partial<Part> => (k === 'wood' ? { color: c, finish: 'satin', fabric: 'wood' } : k === 'metal' ? { color: c, finish: 'metal' } : { color: c, finish: 'satin' });

/** a slab cut to a plan outline (x, z) between two heights, its edges rounded over `bevel` */
function slab(outline: P2[], y0: number, y1: number, o: Partial<Part>, bevel = 0): Part {
  const xs = outline.map((p) => p[0]), zs = outline.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  return extrude({ outer: outline.map(([x, z]) => [x - cx, z - cz] as [number, number]) }, [Math.max(...xs) - Math.min(...xs), y1 - y0, Math.max(...zs) - Math.min(...zs)], [cx, (y0 + y1) / 2, cz],
    { ...o, axis: 'y', ...(bevel > 0 ? { bevel: Math.min(bevel, (y1 - y0) / 2 - 0.5) } : {}) });
}
const at = (pts: P2[], dx: number, dz: number): P2[] => pts.map(([x, z]) => [x + dx, z + dz]);
/** a bar between two points, square in section (a metal flat or a timber), turned to run along them */
function bar(a: [number, number, number], b: [number, number, number], w: number, o: Partial<Part>): Part {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
  // the bar's length runs along its y; turned about z then y to lie along a -> b
  const yaw = (Math.atan2(d[0], d[2]) * 180) / Math.PI, pitch = (Math.acos(Math.max(-1, Math.min(1, d[1] / (L || 1)))) * 180) / Math.PI;
  return { ...boxFrom(-w / 2, -L / 2, -w / 2, w, L, w, { ...o, radius: Math.min(3, w / 4) }), at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot: [pitch, yaw, 0] };
}

function pebbleDish({ W, D, H, top, base }: Ctx): Part[] {
  const P: Part[] = [], r = W / 2, cz = D / 2, dish = 44;
  // the dish: a broad round top, thick at its middle, thinning to its rim, its underside turned in
  P.push(lathe([[0, 0], [r * 0.3, 3], [r * 0.82, 24], [r, 38], [r * 0.99, dish], [0, dish]], [0, H - dish, cz], { ...top }));
  // the pebble: an upright stone, broad at its foot and leaning to one side, flat where the dish sits on it, every edge
  // rounded deep
  const ph = H - dish + 2, pw = W * 0.6, pd = Math.min(D * 0.58, 270);
  const shape: [number, number][] = [[-0.16, 0], [0.06, -0.01], [0.24, 0.04], [0.33, 0.16], [0.35, 0.36], [0.3, 0.58], [0.2, 0.8], [0.1, 0.96], [-0.02, 1], [-0.12, 0.95],
    [-0.2, 0.78], [-0.27, 0.55], [-0.31, 0.32], [-0.3, 0.12]];
  P.push(extrude({ outer: shape.map(([u, v]) => [u * pw * 1.4, (v - 0.5) * ph] as [number, number]) }, [pw, ph, pd], [0, ph / 2, cz], { ...base, axis: 'z', bevel: Math.min(70, pd / 2 - 3) }));
  return P;
}

function marbleGoldFrame({ W, D, H, top, base }: Ctx): Part[] {
  const P: Part[] = [], t = 22, b = 16, x0 = -W / 2, x1 = W / 2, y = H - t;
  P.push(boxFrom(x0, y, 0, W, t, D, { ...top, radius: 3 }));
  // the frame under the top, and the same along the floor
  for (const yy of [y - b, 0]) {
    for (const z of [8, D - 8 - b]) P.push(boxFrom(x0 + 8, yy, z, W - 16, b, b, base));
    for (const x of [x0 + 8, x1 - 8 - b]) P.push(boxFrom(x, yy, 8, b, b, D - 16, base));
  }
  // hourglass legs at each end: from the top corners in to the waist and back out to the floor frame
  for (const sx of [-1, 1]) for (const z of [8 + b / 2, D - 8 - b / 2]) {
    const xo = sx * (W / 2 - 8 - b / 2), xi = sx * (W / 2 - 150);
    P.push(bar([xo, y - b, z], [xi, H * 0.45, z], b, base), bar([xi, H * 0.45, z], [xo, b, z], b, base));
  }
  return P;
}

function woodShelf({ W, D, H, top, base }: Ctx): Part[] {
  const P: Part[] = [], t = 32, leg = 50, x0 = -W / 2, inset = 40;
  P.push(boxFrom(x0, H - t, 0, W, t, D, { ...top, radius: 4 }));
  // apron under the top, legs at its corners, a shelf on rails low down
  P.push(boxFrom(x0 + inset, H - t - 70, inset, W - 2 * inset, 70, D - 2 * inset, { ...base }));
  for (const x of [x0 + inset, -x0 - inset - leg]) for (const z of [inset, D - inset - leg]) P.push(boxFrom(x, 0, z, leg, H - t, leg, { ...base, radius: 3 }));
  P.push(boxFrom(x0 + inset + leg, 110, inset + 10, W - 2 * (inset + leg), 20, D - 2 * inset - 20, { ...top }));
  for (const z of [inset + 5, D - inset - 45]) P.push(boxFrom(x0 + inset + leg, 85, z, W - 2 * (inset + leg), 40, 40, { ...base }));
  return P;
}

function nestingFrustum({ W, D, H, top, base, accent }: Ctx): Part[] {
  const P: Part[] = [];
  const table = (cx: number, cz: number, s0: number, h: number, look: Partial<Part>) => {
    P.push(slab(at(roundRect(s0, s0, 8), cx, cz), h - 24, h, look, 4));
    // the flared base: four sheet faces, narrow under the top and leaning out to the floor, a shadow gap under the top
    const b0 = s0 * 0.42, b1 = s0 * 0.62, hb = h - 34, lean = (Math.atan2((b1 - b0) / 2, hb) * 180) / Math.PI, rr = (b0 + b1) / 4;
    const face: [number, number][] = [[-b1 / 2, -hb / 2], [b1 / 2, -hb / 2], [b0 / 2, hb / 2], [-b0 / 2, hb / 2]];
    for (let k = 0; k < 4; k++) {
      const yaw = k * 90, a = (yaw * Math.PI) / 180;
      P.push({ ...extrude({ outer: face }, [b1, hb, 8], [0, 0, 0], { ...base, axis: 'z' }), at: [cx + Math.sin(a) * rr, hb / 2, cz + Math.cos(a) * rr], rot: [-lean, yaw, 0] });
    }
    P.push(boxFrom(cx - b0 / 2, hb, cz - b0 / 2, b0, 10, b0, { color: '#2a2a2a', finish: 'satin' }));
  };
  const big = Math.min(W, D) * 0.7, small = Math.min(W, D) * 0.5;
  table(-W / 2 + big / 2, big / 2, big, H - 40, top);
  table(W / 2 - small / 2, D - small / 2, small, H, accent);
  return P;
}

function slabBlocks({ W, D, H, top, base }: Ctx): Part[] {
  const P: Part[] = [], t = Math.min(70, H * 0.2), b = Math.min(150, W * 0.17);
  P.push(slab(at(roundRect(W, D, 18), 0, D / 2), H - t, H, top, 10));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.push(slab(at(roundRect(b, b * 1.25, 30), sx * (W / 2 - b * 0.85), D / 2 + sz * (D / 2 - b * 0.95)), 0, H - t, base, 8));
  return P;
}

function cFrame({ W, D, H, top, base }: Ctx): Part[] {
  const P: Part[] = [], t = 22, post = 34, x1 = W / 2;
  // the tray top with its lip, reaching over the bed
  P.push(boxFrom(-W / 2, H - t, 0, W, t, D, { ...top, radius: 3 }));
  for (const z of [0, D - 14]) P.push(boxFrom(-W / 2, H, z, W, 14, 14, { ...top }));
  // the side frame on one side: front and back posts, braced in a V, standing on the base runners
  for (const z of [0, D - post]) P.push(boxFrom(x1 - post, 0, z, post, H - t, post, { ...base }));
  P.push(bar([x1 - post / 2, H - t - 20, post], [x1 - post / 2, H * 0.45, D / 2], 28, base), bar([x1 - post / 2, H * 0.45, D / 2], [x1 - post / 2, H - t - 20, D - post], 28, base));
  P.push(bar([x1 - post / 2, H * 0.42, post], [x1 - post / 2, 70, D / 2], 28, base), bar([x1 - post / 2, 70, D / 2], [x1 - post / 2, H * 0.42, D - post], 28, base));
  // the magazine tray at the floor, slats and a lip round it
  P.push(boxFrom(-W / 2, 0, 0, W, 22, D, { ...base }));
  for (const z of [0, D - 16]) P.push(boxFrom(-W / 2, 22, z, W - post, 60, 16, { ...base }));
  P.push(boxFrom(-W / 2, 22, 16, 16, 60, D - 32, { ...base }));
  return P;
}

function roundXFrame({ W, D, H, top, base }: Ctx): Part[] {
  const P: Part[] = [], r = Math.min(W, D) / 2, cz = D / 2, b = 14;
  P.push(cylinder(2 * r - 16, 16, [0, H - 8, cz], { ...top }));
  P.push(cylinder(2 * r, 26, [0, H - 21, cz], { ...base }));
  P.push(cylinder(2 * r - 24, 27, [0, H - 21, cz], { color: '#141414', finish: 'satin' }));
  // the floor frame, square inside the top's round
  const f = r * 0.78;
  for (const z of [cz - f, cz + f - b]) P.push(boxFrom(-f, 0, z, 2 * f, b, b, base));
  for (const x of [-f, f - b]) P.push(boxFrom(x, 0, cz - f, b, b, 2 * f, base));
  // crossed legs: each from the rim on one side down to the floor frame's far corner
  for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, -1, -1], [-1, 1, 1, 1], [1, 1, -1, 1]] as [number, number, number, number][])
    P.push(bar([ax * r * 0.68, H - 34, cz + az * r * 0.68], [bx * (f - b / 2), b, cz + bz * (f - b / 2)], b + 4, base));
  return P;
}

function splayedLegs({ W, D, H, top, base, accent }: Ctx): Part[] {
  const P: Part[] = [], t = 22, cz = D / 2;
  // a soft square top: its sides bowed a little, its corners round
  const out: P2[] = [];
  for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a), e = 2.6;
    out.push([(W / 2) * Math.sign(c) * Math.abs(c) ** (2 / e), cz + (D / 2) * Math.sign(sn) * Math.abs(sn) ** (2 / e)]); }
  P.push(slab(out, H - t, H, top, 6));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    P.push(slantLeg(sx * W * 0.26, cz + sz * D * 0.26, H - t, sx * W * 0.13, sz * D * 0.13, 36, 22, { leg: String(base.color), legFinish: (base.finish ?? 'satin') as PartFinish }));
    P.push(cylinder(24, 60, [sx * (W * 0.26 + W * 0.13 * 0.93), 30, cz + sz * (D * 0.26 + D * 0.13 * 0.93)], { ...accent }));
  }
  return P;
}

function glassWaterfall({ W, D, H, top, base }: Ctx): Part[] {
  const P: Part[] = [], t = 10, R = 40, x1 = W / 2, shelfY = H * 0.28;
  // the top and the right side in one bent sheet: a side outline with a rounded corner, cut through the depth
  const bend: [number, number][] = [[-W / 2, H], ...arc(x1 - R, H - R, R, 90, 0, 6).map(([x, y]) => [x, y] as [number, number]), [x1, 0], [x1 - t, 0], ...arc(x1 - R, H - R, R - t, 0, 90, 6).map(([x, y]) => [x, y] as [number, number]), [-W / 2, H - t]];
  const xs = bend.map((p) => p[0]), ys = bend.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  P.push(extrude({ outer: bend.map(([x, y]) => [x - cx, y - cy] as [number, number]) }, [W, H, D], [cx, cy, D / 2], { ...top, axis: 'z' }));
  // the lower shelf, its own bent edge rising at the left, on two wood legs
  P.push(boxFrom(-W / 2, shelfY, 0, W - t, t, D, { ...top }));
  P.push(boxFrom(-W / 2, shelfY, 0, t, 70, D, { ...top }));
  for (const z of [D * 0.25, D * 0.75]) P.push(lathe([[0, 0], [10, 0], [16, shelfY * 0.7], [18, shelfY], [0, shelfY]], [-W / 2 + 60, 0, z], { ...base }));
  return P;
}

function tripodBoards({ W, D, H, top, base }: Ctx): Part[] {
  const P: Part[] = [], r = Math.min(W, D) / 2, cz = D / 2, t = 28;
  P.push(lathe([[0, 0], [r - 12, 0], [r, 8], [r, t - 6], [r - 8, t], [0, t]], [0, H - t, cz], { ...top }));
  // three bowed board legs meeting under the top, each turned a third of the way round
  for (let k = 0; k < 3; k++) {
    const out: [number, number][] = [[-20, H - t], [55, H - t], [r * 0.45, H * 0.62], [r * 0.82, H * 0.22], [r * 0.95, 0], [r * 0.72, 0], [r * 0.6, H * 0.24], [r * 0.25, H * 0.62], [-20, H * 0.82]];
    const xs = out.map((p) => p[0]), ys = out.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const leg = extrude({ outer: out.map(([x, y]) => [x - cx, y - cy] as [number, number]) }, [Math.max(...xs) - Math.min(...xs), H - t, 32], [0, cy, 0], { ...base, axis: 'z', bevel: 6 });
    const a = (k * 120 + 90) * (Math.PI / 180);
    P.push({ ...leg, at: [Math.cos(a) * cx, cy, cz - Math.sin(a) * cx], rot: [0, k * 120 + 90, 0] });
  }
  return P;
}

function roundCage({ W, D, H, top, base }: Ctx): Part[] {
  const P: Part[] = [], r = Math.min(W, D) / 2, cz = D / 2, t = 22, rc = r * 0.34;
  P.push(cylinder(2 * r, t, [0, H - t / 2, cz], { ...top }));
  P.push(cylinder(2 * rc + 40, 16, [0, H - t - 8, cz], { ...base }));
  // the cage: rods round a circle from under the top to the star foot
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; P.push(boxFrom(Math.cos(a) * rc - 9, 26, cz + Math.sin(a) * rc - 9, 18, H - t - 40, 18, { ...base })); }
  P.push(cylinder(2 * rc + 30, 14, [0, 33, cz], { ...base }));
  for (let k = 0; k < 4; k++) { const a = (k * 90 + 45) * (Math.PI / 180); P.push(bar([0, 13, cz], [Math.cos(a) * r * 0.62, 13, cz + Math.sin(a) * r * 0.62], 26, base)); }
  return P;
}

function ovalTwinPedestal({ W, D, H, top, base }: Ctx): Part[] {
  const P: Part[] = [], t = 24, cz = D / 2;
  P.push(slab(at(roundRect(W, D, D / 2), 0, cz), H - t, H, top, 6));
  // twin pedestals: half-round columns, flat faces to each other, fluted round their curve
  const R = Math.min(D * 0.28, 230);
  for (const sx of [-1, 1]) {
    const cx = sx * W * 0.24, half: P2[] = [...arc(0, 0, R, sx > 0 ? -90 : 90, sx > 0 ? 90 : 270, 16)];
    P.push(slab(at(half, cx, cz), 0, H - t, base, 4));
    for (let i = 1; i < 16; i++) {
      const a = ((sx > 0 ? -90 : 90) + (180 * i) / 16) * (Math.PI / 180);
      P.push(cylinder(16, H - t - 10, [cx + Math.cos(a) * (R - 2), (H - t) / 2, cz + Math.sin(a) * (R - 2)], { color: tone(String(base.color), 0.82), finish: base.finish, ...(base.fabric ? { fabric: base.fabric } : {}) }));
    }
  }
  return P;
}

function woodEndFrames({ W, D, H, top, base }: Ctx): Part[] {
  const P: Part[] = [], t = 45, b = 34, inset = 120;
  // a solid top, its long edges left with a little wave
  const out: P2[] = [];
  for (let i = 0; i <= 20; i++) out.push([-W / 2 + (W * i) / 20, 6 * Math.sin(i * 1.3)]);
  for (let i = 20; i >= 0; i--) out.push([-W / 2 + (W * i) / 20, D - 6 * Math.sin(i * 1.7 + 1)]);
  P.push(slab(out, H - t, H, top, 4));
  // end frames: two legs and a top rail and a foot rail each, joined by long rails at the floor
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - inset);
    for (const z of [60, D - 60 - b]) P.push(boxFrom(x - b / 2, 0, z, b, H - t, b, base));
    for (const y of [H - t - b, 0]) P.push(boxFrom(x - b / 2, y, 60, b, b, D - 120, base));
  }
  for (const z of [D / 2 - b - 60, D / 2 + 60]) P.push(boxFrom(-W / 2 + inset, 0, z, W - 2 * inset, b, b, base));
  return P;
}

function marbleSlantTrestle({ W, D, H, top, base }: Ctx): Part[] {
  const P: Part[] = [], t = 22, b = 26, inset = 70;
  P.push(boxFrom(-W / 2, H - t, 0, W, t, D, { ...top, radius: 3 }));
  for (const z of [inset, D - inset - b]) P.push(boxFrom(-W / 2 + inset, H - t - b, z, W - 2 * inset, b, b, base));
  // slanted legs from the top's corners in toward the middle, a foot rail along each side at the floor
  for (const sx of [-1, 1]) for (const z of [inset + b / 2, D - inset - b / 2]) P.push(bar([sx * (W / 2 - inset), H - t - b, z], [sx * (W / 2 - inset - 190), b / 2, z], b, base));
  for (const z of [inset, D - inset - b]) P.push(boxFrom(-W / 2 + inset + 190, 0, z, W - 2 * (inset + 190), b, b, base));
  for (const sx of [-1, 1]) P.push(boxFrom(sx * (W / 2 - inset - 190) - b / 2, 0, inset, b, b, D - 2 * inset, base));
  return P;
}

function deskPedestal({ W, D, H, top, accent }: Ctx): Part[] {
  const P: Part[] = [], t = 25, side = 18, pw = Math.min(400, W * 0.38), x0 = -W / 2, x1 = W / 2;
  P.push(boxFrom(x0, H - t, 0, W, t, D, { ...top, radius: 2 }));
  // the pedestal on the left: its carcass, three drawers with pulls, standing on a plinth
  P.push(boxFrom(x0, 40, 20, pw, H - t - 40, D - 40, { ...top }));
  P.push(boxFrom(x0 + 10, 0, 40, pw - 20, 40, D - 60, { color: tone(String(top.color), 0.6), finish: 'satin' }));
  const dh = (H - t - 60) / 3;
  for (let i = 0; i < 3; i++) {
    P.push(boxFrom(x0 + 6, 48 + i * dh, D - 20, pw - 12, dh - 6, 18, { ...top }));
    P.push(boxFrom(x0 + pw / 2 - 60, 48 + i * dh + dh - 40, D - 2, 120, 10, 14, { ...accent }));
  }
  // the side panel on the right, the modesty panel at the back, a shelf under the top between them
  P.push(boxFrom(x1 - side, 0, 20, side, H - t, D - 40, { ...top }));
  P.push(boxFrom(x0 + pw, H * 0.3, 30, W - pw - side, H * 0.7 - t, side, { ...top }));
  P.push(boxFrom(x0 + pw, H - t - 140, 40, W - pw - side, side, D - 80, { ...top }));
  P.push(boxFrom(x0 + pw + 20, H - t - 125, D - 42, W - pw - side - 40, 100, 4, { color: tone(String(top.color), 0.45), finish: 'satin' }));
  return P;
}


/** the top's plan outline (x, z from its centre) by its shape: a rectangle, a rounded rectangle, a circle, an oval, a pebble
 *  (a soft rounded triangle) or a kidney (a bean) */
function topOutline(W: number, D: number, shape: string): P2[] {
  const k = 64, ring = (r: (a: number) => [number, number]) => {
    // the outline, stretched to fill the stated width and depth
    const pts = Array.from({ length: k }, (_, i) => r((i * 2 * Math.PI) / k)), xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, sx = W / (Math.max(...xs) - Math.min(...xs)), sz = D / (Math.max(...zs) - Math.min(...zs));
    return pts.map(([x, z]) => [(x - cx) * sx, (z - cz) * sz] as P2);
  };
  if (shape === 'round' || shape === 'oval') return ring((a) => [(W / 2) * Math.cos(a), (D / 2) * Math.sin(a)]);
  if (shape === 'pebble') return ring((a) => { const r = 1 + 0.12 * Math.cos(3 * a + 0.4) + 0.05 * Math.cos(2 * a); return [(W / 2) * Math.cos(a) * r / 1.13, (D / 2) * Math.sin(a) * r / 1.13]; });
  if (shape === 'kidney') return ring((a) => { const dent = Math.max(0, Math.sin(a)) ** 3 * 0.38; return [(W / 2) * Math.cos(a), (D / 2) * Math.sin(a) * (1 - dent * (Math.abs(Math.cos(a)) < 0.5 ? 1.4 : 0.6))]; });
  return roundRect(W, D, shape === 'rounded' ? Math.min(W, D) * 0.12 : 6);
}
/** the top: a slab cut to its outline, with grooves across it where the photo shows separate blocks (a cross or a grid) */
function topSlab(P: Part[], c: Ctx): void {
  const { W, D, H, top, shape = 'rect', thick = 30, grooves = 'none' } = c;
  P.push(slab(at(topOutline(W, D, shape), 0, D / 2), H - thick, H, top, 4));
  if (grooves === 'none') return;
  const dark = { color: tone(String(top.color ?? '#555555'), 0.4), finish: 'matte' as const }, n = grooves === 'grid' ? 3 : 2;
  for (let i = 1; i < n; i++) {
    P.push(boxFrom(-W / 2 + 4, H - 0.6, (D * i) / n - 3, W - 8, 1.2, 6, dark));
    P.push(boxFrom(-W / 2 + (W * i) / n - 3, H - 0.6, 4, 6, 1.2, D - 8, dark));
  }
}
/** where the legs stand: four at the corners, or three (two at the back corners, one at the front middle) */
function legSpots(W: number, D: number, c: Ctx, lw: number): [number, number][] {
  const round = ['round', 'oval', 'pebble', 'kidney'].includes(c.shape ?? 'rect');
  const ix = c.inset != null && c.inset >= 0 ? c.inset : round ? W * 0.2 : Math.min(70, W * 0.08), iz = c.inset != null && c.inset >= 0 ? c.inset : round ? D * 0.2 : Math.min(70, D * 0.1);
  const x = W / 2 - ix - lw / 2, z0 = iz + lw / 2, z1 = D - iz - lw / 2;
  return (c.legCount ?? 4) === 3 ? [[-x, z0], [x, z0], [0, z1]] : [[-x, z0], [x, z0], [-x, z1], [x, z1]];
}
function fourLegs(c: Ctx): Part[] {
  const { W, D, H, base, legs = 'straight', thick = 30 } = c, P: Part[] = [], t = thick, round = ['round', 'oval', 'pebble', 'kidney'].includes(c.shape ?? 'rect');
  topSlab(P, c);
  // the legs: set in from the top's edge (further in on a round top), straight, tapered, turned, splayed, drums, boards or cabriole
  const lw = c.legMm && c.legMm > 0 ? c.legMm : Math.max(40, Math.min(70, W * 0.045)), lh = H - t, spots = legSpots(W, D, c, lw);
  const apron = round || legs === 'drum' || legs === 'board' || c.legCount === 3 ? 0 : Math.min(90, H * 0.12);
  for (const [x, z] of spots) {
    if (legs === 'tapered') P.push(lathe([[lw * 0.32, 0], [lw * 0.55, lh * 0.98], [0, lh]], [x, 0, z], { ...base }));
    else if (legs === 'turned') P.push(lathe([[lw * 0.3, 0], [lw * 0.38, lh * 0.08], [lw * 0.28, lh * 0.2], [lw * 0.5, lh * 0.45], [lw * 0.32, lh * 0.7], [lw * 0.5, lh * 0.8], [lw * 0.5, lh], [0, lh]], [x, 0, z], { ...base }));
    else if (legs === 'splayed') P.push(bar([x + Math.sign(x || 1) * lw, 0, z + Math.sign(z - D / 2) * lw], [x, lh, z], lw * 0.8, base));
    else if (legs === 'drum') P.push(cylinder(Math.max(lw, Math.min(W, D) * 0.28), lh, [x * 0.8, lh / 2, D / 2 + (z - D / 2) * 0.8], { ...base }));
    else if (legs === 'board') P.push(boxFrom(x - lw * 0.25, 0, Math.min(z, D / 2) - D * 0.2, lw * 0.5, lh, D * 0.4, { ...base, radius: Math.min(40, lw * 0.25) }));
    else if (legs === 'cabriole') {
      const sx = Math.sign(x || 1), sz = Math.sign(z - D / 2 || 1);
      P.push(tube([[x, lh, z], [x - sx * lw * 0.4, lh * 0.7, z - sz * lw * 0.4], [x + sx * lw * 0.25, lh * 0.25, z + sz * lw * 0.25], [x + sx * lw * 0.45, 8, z + sz * lw * 0.45]], lw * 0.7, { ...base }));
      P.push(cylinder(lw * 0.9, 12, [x + sx * lw * 0.45, 6, z + sz * lw * 0.45], { ...base }));
    } else P.push(boxFrom(x - lw / 2, 0, z - lw / 2, lw, lh, lw, { ...base, radius: 3 }));
  }
  if (apron) {
    const xs = spots.map((q) => q[0]), zs = spots.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    for (const z of [z0, z1]) P.push(boxFrom(x0 + lw / 2, H - t - apron, z - 10, x1 - x0 - lw, apron, 20, base));
    for (const x of [x0, x1]) P.push(boxFrom(x - 10, H - t - apron, z0 + lw / 2, 20, apron, z1 - z0 - lw, base));
  } else if (legs !== 'drum' && legs !== 'board') P.push(boxFrom(-W * 0.3, H - t - 40, D / 2 - 15, W * 0.6, 40, 30, base), boxFrom(-15, H - t - 40, D * 0.2, 30, 40, D * 0.6, base));
  return P;
}
function pedestalBase(c: Ctx): Part[] {
  const { W, D, H, base, legs = 'round', thick = 30 } = c, P: Part[] = [], t = thick, cz = D / 2, m = Math.min(W, D);
  topSlab(P, { ...c, shape: c.shape ?? 'round' });
  // a flared column (twin columns under a long top, or one wide one), and its foot: a round disc or a cross of four arms
  const twin = c.columns === 2 || (c.columns !== 1 && W > D * 1.4);
  const cols = twin ? [-W * 0.25, W * 0.25] : [0], wide = !twin && W > D * 1.4 ? W / D : 1;
  for (const x of cols) {
    if (wide > 1) P.push(slab(at(topOutline(m * 0.16 * Math.min(3, wide * 1.4), m * 0.16, 'oval'), x, cz), 20, H - t, base));
    else P.push(lathe([[m * 0.11, 0], [m * 0.07, (H - t) * 0.25], [m * 0.06, (H - t) * 0.8], [m * 0.1, H - t], [0, H - t]], [x, 0, cz], { ...base }));
    if (legs === 'cross') for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + Math.PI / 4, r = m * 0.34; P.push(bar([x, 30, cz], [x + Math.cos(a) * r * wide, 8, cz + Math.sin(a) * r], 40, base)); }
    else if (wide > 1) P.push(slab(at(topOutline(m * 0.5 * Math.min(3, wide * 1.4), m * 0.5, 'oval'), x, cz), 0, 22, base));
    else P.push(cylinder(m * 0.5, 22, [x, 11, cz], { ...base }));
  }
  return P;
}
function boxDrawers(c: Ctx): Part[] {
  const { W, D, H, top, base, accent, legs = 'plinth', thick = 30 } = c, P: Part[] = [], t = thick, foot = legs === 'legs' ? 90 : 40, inset = legs === 'legs' ? 20 : 30;
  P.push(boxFrom(-W / 2, H - t, 0, W, t, D, { ...top, radius: 4 }));
  // the box: its sides in the base colour, its drawers in its front (a pull on each; none for an open box or a lift-up top),
  // a recess or short legs under it
  P.push(boxFrom(-W / 2 + 10, foot, 10, W - 20, H - t - foot, D - 20, { ...base }));
  const n = c.drawers ?? (W > 900 ? 2 : 1), dh = (H - t - foot) * 0.55;
  if (n > 0) {
    const dw = (W - 20) / n;
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + 10 + i * dw;
      P.push(boxFrom(x + 4, H - t - dh - 6, D - 12, dw - 8, dh, 4, { ...top, radius: 2 }));
      P.push(boxFrom(x + dw / 2 - 40, H - t - 6 - dh / 2 - 6, D - 8, 80, 12, 10, { ...accent, radius: 3 }));
    }
    P.push(boxFrom(-W / 2 + 24, foot + 20, D - 14, W - 48, H - t - foot - dh - 40, 4, { color: tone(String(base.color ?? '#555555'), 0.55), finish: 'matte' }));
  } else P.push(boxFrom(-W / 2 + 4, H - t - 2, 4, W - 8, 2, D - 8, { color: tone(String(top.color ?? '#555555'), 0.5), finish: 'matte' }));   // the lid's seam under the top
  if (legs === 'legs') for (const sx of [-1, 1]) for (const z of [inset, D - inset - 40]) P.push(boxFrom(sx * (W / 2 - inset - 20) - 20, 0, z, 40, foot, 40, { ...base, radius: 3 }));
  else P.push(boxFrom(-W / 2 + inset, 0, inset, W - 2 * inset, foot, D - 2 * inset, { color: tone(String(base.color ?? '#555555'), 0.6), finish: 'matte' }));
  return P;
}
function xPanels(c: Ctx): Part[] {
  const { W, D, H, base, accent, thick = 30 } = c, P: Part[] = [], t = thick, ph = 60, pt = 30;
  topSlab(P, c);
  // two panels crossing in an X under the top, one in the base, one in the second colour, on a plinth slab
  P.push(slab(at(roundRect(W * 0.62, D * 0.5, 8), 0, D / 2), 0, ph, base));
  const len = Math.hypot(W * 0.55, D * 0.6), ang = (Math.atan2(D * 0.6, W * 0.55) * 180) / Math.PI;
  for (const [sgn, look] of [[1, base], [-1, accent]] as const) {
    const panel = boxFrom(-len / 2, ph, -pt / 2, len, H - t - ph, pt, { ...look });
    panel.at = [0, ph + (H - t - ph) / 2, D / 2]; panel.rot = [0, sgn * ang, 0]; P.push(panel);
  }
  return P;
}
const BUILD: Record<Design, (c: Ctx) => Part[]> = {
  pebble_dish: pebbleDish, marble_gold_frame: marbleGoldFrame, wood_shelf: woodShelf, nesting_frustum: nestingFrustum, slab_blocks: slabBlocks,
  c_frame: cFrame, round_x_frame: roundXFrame, splayed_legs: splayedLegs, glass_waterfall: glassWaterfall, tripod_boards: tripodBoards,
  round_cage: roundCage, oval_twin_pedestal: ovalTwinPedestal, wood_end_frames: woodEndFrames, marble_slant_trestle: marbleSlantTrestle, desk_pedestal: deskPedestal,
  four_legs: fourLegs, pedestal: pedestalBase, box_drawers: boxDrawers, x_panels: xPanels,
};

export const storeTable: GeneratorDef = {
  key: 'furniture.storeTable@1',
  label: 'Table, modelled to its photo',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: SIZE.wood_shelf,
  description: 'A coffee, side or dining table or a study desk from the HomeLane Store drawn to its photo: its top in wood, stone or glass, and its base as it is built (a pebble, a gold frame, a cage of rods, twin pedestals, crossed or splayed legs). Built to the stated size, in its own colours.',
  params: [
    choice('design', 'Built as', 'wood_shelf', DESIGNS),
    choice('top_kind', 'Top', 'wood', [['wood', 'Wood or veneer'], ['marble', 'Marble'], ['stone', 'Stone or ceramic, matt'], ['glass', 'Glass'], ['painted', 'Painted or laminate']]),
    colour('top', 'Top colour (hex, from its photo)', '#5a3c2c'),
    choice('base_kind', 'Base', 'wood', [['wood', 'Wood'], ['metal', 'Metal'], ['painted', 'Painted']]),
    colour('base', 'Base colour (hex)', '#3b2a20'),
    colour('accent', 'Second colour (a second top, tips, pulls) (hex)', '#b8913f'),
    choice('top_shape', 'Four legs, pedestal: the top\'s shape', 'rect', [['rect', 'Rectangle'], ['rounded', 'Rectangle, its corners rounded'], ['round', 'Round'], ['oval', 'Oval'], ['pebble', 'Pebble: a soft rounded triangle'], ['kidney', 'Kidney or bean']]),
    choice('leg_style', 'Four legs: the legs; pedestal: its foot; box: under it', 'straight', [['straight', 'Straight, square'], ['tapered', 'Tapered, round'], ['turned', 'Turned'], ['splayed', 'Splayed'], ['drum', 'Short round drums'], ['board', 'Wide flat boards'], ['cabriole', 'Cabriole (curved)'], ['round', 'Pedestal: a round foot'], ['cross', 'Pedestal: a cross foot'], ['plinth', 'Box: a recessed plinth'], ['legs', 'Box: short legs']]),
    { key: 'leg_mm', label: 'Four legs: each leg\'s thickness (0: its own)', type: 'number', scope: 'sku', unit: 'mm', min_value: 0, max_value: 400, step: 1, default_value: 0 },
    { key: 'overhang_mm', label: 'Four legs: the legs set in from the top\'s edge (-1: its own)', type: 'number', scope: 'sku', unit: 'mm', min_value: -1, max_value: 400, step: 1, default_value: -1 },
    choice('legs', 'Four legs: how many', '4', [['4', 'Four'], ['3', 'Three (two at the back, one at the front)']]),
    choice('top_grooves', 'Grooves across the top (separate blocks)', 'none', [['none', 'None'], ['cross', 'A cross: four blocks'], ['grid', 'A grid: nine blocks']]),
    { key: 'drawers', label: 'Box: drawers in its front (0: an open box or a lift-up top)', type: 'number', scope: 'sku', unit: '', min_value: 0, max_value: 4, step: 1, default_value: 2 },
    choice('columns', 'Pedestal: columns', 'auto', [['auto', 'By its shape'], ['1', 'One (wide under a long top)'], ['2', 'Two']]),
    { key: 'top_mm', label: 'Four legs, pedestal, box: the top\'s thickness', type: 'number', scope: 'sku', unit: 'mm', min_value: 12, max_value: 80, step: 1, default_value: 30 },
  ],
  slots: [],
  mountFor: () => 'floor',
  build(ctx) {
    const d0 = s(ctx.params.design, 'wood_shelf') as Design, d = d0 in BUILD ? d0 : 'wood_shelf', def = SIZE[d];
    const W = ctx.dims.w || def.w, D = ctx.dims.d || def.d, H = ctx.dims.h || def.h;
    const topHex = hex(ctx.params.top, '#5a3c2c'), baseHex = hex(ctx.params.base, '#3b2a20'), acc = hex(ctx.params.accent, '#b8913f');
    const tk = s(ctx.params.top_kind, 'wood') as TopKind, bk = s(ctx.params.base_kind, 'wood') as BaseKind;
    const c: Ctx = { W, D, H, top: topLook(topHex, tk), base: baseLook(baseHex, bk), accent: d === 'nesting_frustum' ? topLook(acc, tk) : { color: acc, finish: 'metal' }, topHex, baseHex,
      shape: s(ctx.params.top_shape, 'rect'), legs: s(ctx.params.leg_style, d === 'pedestal' ? 'round' : d === 'box_drawers' ? 'plinth' : 'straight'), thick: Number(ctx.params.top_mm ?? 30) || 30,
      legMm: Number(ctx.params.leg_mm ?? 0) || 0, inset: Number(ctx.params.overhang_mm ?? -1), legCount: s(ctx.params.legs, '4') === '3' ? 3 : 4, grooves: s(ctx.params.top_grooves, 'none'),
      drawers: ctx.params.drawers == null ? undefined : Number(ctx.params.drawers), columns: s(ctx.params.columns, 'auto') === '1' ? 1 : s(ctx.params.columns, 'auto') === '2' ? 2 : 0 };
    const kept = fitting(BUILD[d](c));
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${DESIGNS.find(([k]) => k === d)![1]}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm from its photo.`, 'Bought, not manufactured: no cut list.'] };
  },
};

