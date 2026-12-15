// Coffee, side and dining tables and a study desk from the HomeLane Store drawn to their photos (PD, 25 Oct 2026:
// "bring forward 3-5 diverse ones per category ... sufficient detail that's visible"). The store import had drawn every
// table as a slab on four sticks (proxy.table@1), whatever its base: a pebble, a gold cage, twin fluted pedestals. Each
// design here is a way a table is built; built to the stated W x D x H in its own colours (hex, read off its photo).

import { boxFrom, cylinder, extrude, lathe, measure, type Part, type PartFinish } from '../../ir.js';
import { slantLeg } from '../hlsofa/newRange.js';
import { choice, fitting, s, type GeneratorDef } from '../types.js';
import { arc, colour, hex, roundRect, tone, type P2 } from './shared.js';

type Design = 'pebble_dish' | 'marble_gold_frame' | 'wood_shelf' | 'nesting_frustum' | 'slab_blocks'
  | 'c_frame' | 'round_x_frame' | 'splayed_legs' | 'glass_waterfall' | 'tripod_boards'
  | 'round_cage' | 'oval_twin_pedestal' | 'wood_end_frames' | 'marble_slant_trestle' | 'desk_pedestal';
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
];
const SIZE: Record<Design, { w: number; d: number; h: number }> = {
  pebble_dish: { w: 508, d: 457, h: 457 }, marble_gold_frame: { w: 1118, d: 584, h: 457 }, wood_shelf: { w: 1200, d: 600, h: 460 }, nesting_frustum: { w: 800, d: 800, h: 410 },
  slab_blocks: { w: 914, d: 914, h: 356 }, c_frame: { w: 257, d: 450, h: 668 }, round_x_frame: { w: 457, d: 457, h: 508 }, splayed_legs: { w: 559, d: 559, h: 406 },
  glass_waterfall: { w: 400, d: 400, h: 500 }, tripod_boards: { w: 390, d: 390, h: 460 }, round_cage: { w: 1219, d: 1219, h: 762 }, oval_twin_pedestal: { w: 1803, d: 889, h: 762 },
  wood_end_frames: { w: 1981, d: 940, h: 762 }, marble_slant_trestle: { w: 1219, d: 813, h: 762 }, desk_pedestal: { w: 1050, d: 600, h: 760 },
};
type TopKind = 'wood' | 'marble' | 'glass' | 'stone' | 'painted';
type BaseKind = 'wood' | 'metal' | 'painted';
interface Ctx { W: number; D: number; H: number; top: Partial<Part>; base: Partial<Part>; accent: Partial<Part>; topHex: string; baseHex: string }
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

const BUILD: Record<Design, (c: Ctx) => Part[]> = {
  pebble_dish: pebbleDish, marble_gold_frame: marbleGoldFrame, wood_shelf: woodShelf, nesting_frustum: nestingFrustum, slab_blocks: slabBlocks,
  c_frame: cFrame, round_x_frame: roundXFrame, splayed_legs: splayedLegs, glass_waterfall: glassWaterfall, tripod_boards: tripodBoards,
  round_cage: roundCage, oval_twin_pedestal: ovalTwinPedestal, wood_end_frames: woodEndFrames, marble_slant_trestle: marbleSlantTrestle, desk_pedestal: deskPedestal,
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
  ],
  slots: [],
  mountFor: () => 'floor',
  build(ctx) {
    const d0 = s(ctx.params.design, 'wood_shelf') as Design, d = d0 in BUILD ? d0 : 'wood_shelf', def = SIZE[d];
    const W = ctx.dims.w || def.w, D = ctx.dims.d || def.d, H = ctx.dims.h || def.h;
    const topHex = hex(ctx.params.top, '#5a3c2c'), baseHex = hex(ctx.params.base, '#3b2a20'), acc = hex(ctx.params.accent, '#b8913f');
    const tk = s(ctx.params.top_kind, 'wood') as TopKind, bk = s(ctx.params.base_kind, 'wood') as BaseKind;
    const c: Ctx = { W, D, H, top: topLook(topHex, tk), base: baseLook(baseHex, bk), accent: d === 'nesting_frustum' ? topLook(acc, tk) : { color: acc, finish: 'metal' }, topHex, baseHex };
    const kept = fitting(BUILD[d](c));
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${DESIGNS.find(([k]) => k === d)![1]}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm from its photo.`, 'Bought, not manufactured: no cut list.'] };
  },
};

