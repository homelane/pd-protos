// HomeLane's new sofa range (Mavaro, Aurelia, Novara, Elara, Sereno, Valora, Siena), each drawn to the store's own
// front and side dimension drawings and checked against its renders (server/src/scripts/render-ir.ts). Proportions
// not dimensioned on a drawing (arm width, cushion thickness, leg set-in) are measured off it and marked as such.
import { boxFrom, cylinder, extrude, lathe, partExtent, tube, type Part } from '../../ir.js';
import { bladeLeg, block, bolster, piping, profiled, rounded, shade, split, type Look } from './kit.js';
import type { SofaConfig, SofaSize, SofaSpec } from './data.js';

export interface DesignInput { spec: SofaSpec; config: SofaConfig; size: SofaSize; look: Look }
export type Design = (o: DesignInput) => Part[];
const IN = 25.4;
const seats = (c: SofaConfig) => (c === '1s' ? 1 : c.startsWith('2s') ? 2 : 3);

/**
 * Mavaro (design Liam). From the store's drawing (90 x 37 x 32 in for the 3-seater, seat 18 in): a low, boxy sofa on
 * a slim base band and four angled mild-steel legs; thick square box seats (one on the 1-seater, two on the 2- and
 * 3-seater); a tight back the full width, very slightly raked; arms about 25 in high, flush with the seat front, their
 * outer face flaring out toward the top; round bolsters against the arms on the 2- and 3-seater.
 */
const mavaro: Design = ({ config, size, look, spec }) => {
  const { w: W, d: D, h: H } = size, parts: Part[] = [];
  const legH = 4.6 * IN, band = 0.8 * IN, y0 = legH + band;              // measured off the drawing
  const armW = 7.5 * IN, armTop = 25 * IN, backT = 6.5 * IN, rake = 1.3 * IN, seatTop = spec.seat_h;
  const x0 = -W / 2, x1 = W / 2;
  // the base band the body sits on
  parts.push(block(x0 + 6, legH, 0, W - 12, band, D, look, { r: 8, crown: 0 }));
  // the tight back, full width behind the arms: its side profile leans back (rear face raked), top rounded over
  parts.push(profiled(rounded([[rake, y0], [rake + backT, y0], [backT + 0.4 * IN, H], [0, H]], [0, 0, 55, 70]), 'x', [x0, x1], look, 45));
  // arms: the front-view outline, outer face flaring out toward the top, top flat and rounded at its corners; full depth
  for (const side of [-1, 1] as const) {
    const xo = side * (W / 2), xi = side * (W / 2 - armW), flare = side * 0.6 * IN, h = armTop;
    const pts: [number, number][] = [[xi, y0], [xo - flare, y0]];
    for (let k = 1; k <= 6; k++) { const t = k / 6; pts.push([xo - flare * (1 - Math.sin((t * Math.PI) / 2)), y0 + t * (h - y0) * 0.86]); }
    pts.push([xo, h], [xi, h]);
    const radii = pts.map((_, i) => (i === pts.length - 2 ? 50 : i === pts.length - 1 ? 22 : 0));
    const ring = rounded(pts, radii);
    parts.push(profiled(side > 0 ? ring : ring.reverse(), 'z', [backT * 0.6, D], look, 30));
  }
  // thick square box seats between the arms, crisp as drawn
  const n = seats(config) === 1 ? 1 : 2;
  for (const [a, b] of split(x0 + armW, x1 - armW, n, 8)) parts.push(block(a, y0, rake + backT, b - a, seatTop - y0, D - rake - backT, look, { r: 28, crown: 6 }));
  // bolsters against the arms (2- and 3-seater, as the drawing and renders show)
  if (n === 2) for (const side of [-1, 1]) parts.push(bolster(side * (W / 2 - armW - 3.4 * IN), seatTop + 3.4 * IN, rake + backT + 3.6 * IN, 14 * IN, 6.8 * IN, look));
  // four angled legs, set in from the corners
  for (const [sx, front] of [[-1, false], [1, false], [-1, true], [1, true]] as const) parts.push(bladeLeg(sx * (W / 2 - 3.2 * IN), front ? D - 3 * IN : 3 * IN, legH, sx, look, front));
  return parts;
};

// ---------------------------------------------------------------- shared by the designs below

const GOLD = { leg: '#c9a85f', legFinish: 'metal' as const };
/** a tapered leg leaning from its top (x, z) under the frame to a foot dx, dz further out: a cone turned to the slope,
 *  lifted so its box stands on the floor */
export function slantLeg(x: number, z: number, h: number, dx: number, dz: number, top: number, foot: number, look: Pick<Look, 'leg' | 'legFinish'>): Part {
  const L = Math.hypot(h, dx, dz), sa = -dz / L, ca = Math.sqrt(1 - sa * sa), sc = dx / (L * ca);
  const p = lathe([[0, 0], [foot / 2, 0], [top / 2, L], [0, L]], [0, 0, 0], { color: look.leg, finish: look.legFinish });
  const leg: Part = { ...p, at: [x + dx / 2, h / 2, z + dz / 2], rot: [(Math.asin(sa) * 180) / Math.PI, 0, (Math.asin(sc) * 180) / Math.PI] };
  const lo = partExtent(leg).min[1];
  return lo < 0 ? { ...leg, at: [leg.at[0], leg.at[1] - lo, leg.at[2]] } : leg;
}
/** a loose cushion turned to lean: lowered if its turned box would rise past `top` */
export function under(p: Part, top: number): Part {
  const hi = partExtent(p).max[1];
  return hi > top ? { ...p, at: [p.at[0], p.at[1] - (hi - top), p.at[2]] } : p;
}
/** a front-view outline (x, y from the floor, mm) cut through from z0 to z1 and leaned back `deg` about its rear-bottom
 *  edge (a shell end that leans with its back), then lowered if its turned box would pass `top` */
function leaned(outline: [number, number][], z0: number, z1: number, deg: number, look: Look, bevel: number, top: number): Part {
  const ys = outline.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), h = y1 - y0, d = z1 - z0, a = (-deg * Math.PI) / 180;
  const p = profiled(outline, 'z', [z0, z1], look, bevel);
  const cy = y0 + (h / 2) * Math.cos(a) - (d / 2) * Math.sin(a), cz = z0 + (h / 2) * Math.sin(a) + (d / 2) * Math.cos(a);
  return under({ ...p, at: [p.at[0], cy, cz], rot: [-deg, 0, 0] }, top);
}
/** an upholstered shape cut to a plan outline (x, z in mm) between two heights, its top and bottom edges rounded */
export function extrudeY(outline: [number, number][], y0: number, y1: number, look: Look, bevel: number): Part {
  const xs = outline.map((p) => p[0]), zs = outline.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  return extrude({ outer: outline.map(([x, z]) => [x - cx, z - cz] as [number, number]) }, [Math.max(...xs) - Math.min(...xs), y1 - y0, Math.max(...zs) - Math.min(...zs)], [cx, (y0 + y1) / 2, cz],
    { axis: 'y', bevel: Math.min(bevel, (y1 - y0) / 2 - 1), color: look.fabric, finish: 'fabric', fabric: look.kind });
}
/** per-corner radii for `rounded`: r at the corners of an outline that turn more than `deg`, none where it runs on
 *  (rounding a near-straight run of points only makes slivers) */
function sharp(pts: [number, number][], deg: number, r: number): number[] {
  return pts.map((q, i) => {
    const p = pts[(i - 1 + pts.length) % pts.length], n = pts[(i + 1) % pts.length];
    const a = Math.atan2(q[1] - p[1], q[0] - p[0]), b = Math.atan2(n[1] - q[1], n[0] - q[0]);
    const turn = Math.abs(((b - a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    return turn > (deg * Math.PI) / 180 ? r : 0;
  });
}
/** points along a front-view outline, each moved to depth z: a welt laid on a face */
const onFace = (pts: [number, number][], z: number): [number, number, number][] => pts.map(([x, y]) => [x, y, z]);
const inch = (pts: [number, number][]): [number, number][] => pts.map(([u, v]) => [u * IN, v * IN]);

/** channel stitching on a flat upright face, drawn as one welt that runs up and down each channel line and turns
 *  back inside the upholstery between them: face x (or z) = `face`, `inward` the sign into the body, lines spread
 *  along the other horizontal axis from a0 to a1, from height y0 to y1; `slope` leans the face (mm across per mm up) */
export function channelLines(axis: 'x' | 'z', face: number, inward: 1 | -1, a0: number, a1: number, y0: number, y1: number, n: number, look: Look, dia = 7, slope = 0): Part {
  const pts: [number, number, number][] = [], at = (y: number) => face + slope * (y - y0);
  const put = (a: number, y: number, d: number) => pts.push(axis === 'x' ? [at(y) + inward * d, y, a] : [a, y, at(y) + inward * d]);
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + 0.5) / n) * (a1 - a0), up = i % 2 === 0, [ys, ye] = up ? [y0, y1] : [y1, y0], dy = up ? 1 : -1;
    const k = dia / 2 - 1.6;
    put(a, ys - dy * 4, 22); put(a, ys - dy * 2, k + 2); put(a, ys + dy * 6, k); put(a, ye - dy * 6, k); put(a, ye + dy * 2, k + 2); put(a, ye + dy * 4, 22);
  }
  return tube(pts, dia, { color: shade(look.fabric, 0.78), finish: 'fabric', fabric: look.kind });
}

/** a flat steel corner leg: two tapered gusset plates meeting at the corner (xc, zc), each running inward (sx, sz)
 *  under the frame as a bracket and dropping to a slim foot (Sereno's and the like) */
function gussetLeg(xc: number, zc: number, sx: 1 | -1, sz: 1 | -1, h: number, reach: number, look: Look): Part[] {
  const t = 9, u = [[0, 0], [0.9, 0], [1.4, 0.45], [2.1, 0.74], [reach / IN, 0.86], [reach / IN, 1], [0, 1]] as [number, number][];
  const pts = u.map(([a, b]) => [a * IN, b * h] as [number, number]), opts = { color: look.leg, finish: look.legFinish } as const;
  const front = profiled(rounded(pts.map(([a, b]) => [xc + sx * a, b] as [number, number]), [3, 3, 30, 40, 10, 3, 3]), 'z', [Math.min(zc, zc + sz * t), Math.max(zc, zc + sz * t)], look, 2);
  const side = profiled(rounded(pts.map(([a, b]) => [zc + sz * a, b] as [number, number]), [3, 3, 30, 40, 10, 3, 3]), 'x', [Math.min(xc, xc + sx * t), Math.max(xc, xc + sx * t)], look, 2);
  return [{ ...front, ...opts, fabric: undefined }, { ...side, ...opts, fabric: undefined }];
}

/**
 * Aurelia (design Bilance). From the store's drawing (86 x 37 x 36.5 in for the 3-seater, seat 17 in): soft and plump;
 * pillow-top roll arms about 25 in high whose outer face flares out toward the top, the roll overhanging the seat; a
 * piped front panel on each arm; loose overstuffed back cushions (1 / 2 / 2) rolled over a tight back frame, each with a
 * stitched channel across it; thick loose seat cushions (1 / 2 / 2) with welts top and bottom over a piped base band;
 * gold blade legs splayed out at the corners on small brackets, and a centre support foot under the 3-seater.
 */
const aurelia: Design = ({ config, size, look }) => {
  const { w: W, d: D, h: H } = size, parts: Part[] = [], n = seats(config) === 1 ? 1 : 2;
  const legH = 5.6 * IN, seatBot = 10.1 * IN, seatTop = 17.9 * IN, armIn = 5.9 * IN, bodyTop = 21.5 * IN;   // measured off the drawing
  const rollW = 11.8 * IN, rollY = 21.6 * IN, rollH = 7.8 * IN, rollZ = 12.5 * IN, backZ = 8.3 * IN, seatZ = 15.5 * IN;
  const x0 = -W / 2, x1 = W / 2, gold = { ...look, ...GOLD }, welt = shade(look.fabric, 0.86);
  // the tight back frame the cushions roll over, its top sloping up to the rear (set in behind the cushions' ends)
  parts.push(profiled(rounded(inch([[0, legH / IN], [8.3, legH / IN], [8.3, 30.5], [3, 32.6], [0, 32.4]]), [0, 0, 40, 40, 30]), 'x', [x0 + 5 * IN, x1 - 5 * IN], look, 40));
  // the base band between the arms, piped along its top and bottom
  parts.push(block(x0 + armIn - 10, legH, backZ, W - 2 * armIn + 20, seatBot - legH, D - backZ - 0.3 * IN, look, { r: 22, crown: 4 }));
  parts.push(piping([[x0 + armIn, seatBot, D - 0.35 * IN], [x1 - armIn, seatBot, D - 0.35 * IN]], look, 9, welt));
  parts.push(piping([[x0 + armIn, legH + 0.35 * IN, D - 0.4 * IN], [x1 - armIn, legH + 0.35 * IN, D - 0.4 * IN]], look, 9, welt));
  for (const side of [-1, 1] as const) {
    const xo = side * (W / 2), sx = (u: number) => xo - side * u;            // u: mm in from the outer face
    // the arm body: outer face flaring out toward the top, full depth
    const face: [number, number][] = [[sx(armIn), legH], [sx(2.0 * IN), legH]];
    for (let k = 1; k <= 6; k++) { const t = k / 6; face.push([sx(2.0 * IN * (1 - Math.sin((t * Math.PI) / 2))), legH + t * (bodyTop - legH)]); }
    face.push([sx(armIn), bodyTop]);
    parts.push(profiled(rounded(face, face.map((_, i) => (i === 0 ? 10 : i === 1 ? 25 : i >= face.length - 2 ? 30 : 0))), 'z', [0, D], look, 22));
    // the pillow-top roll lying front to back on the arm, overhanging the seat; its back end sweeps down into the back
    const roll: [number, number][] = [[sx(0), rollY - rollH / 2 + 0.8 * IN], [sx(0), rollY + rollH / 2], [sx(rollW), rollY + rollH / 2], [sx(rollW), rollY - rollH / 2]];
    parts.push(profiled(rounded(side > 0 ? roll : roll.reverse(), side > 0 ? [30, 90, 110, 100] : [100, 110, 90, 30]), 'z', [rollZ, D], look, 50));
    const [ra, rb] = [sx(0.5 * IN), sx(rollW - 0.8 * IN)].sort((p, q) => p - q);
    parts.push(profiled(rounded(inch([[8.3, 17.9], [13.5, 17.9], [13.5, 25.9], [11, 24.6], [8.3, 21.5]]), [0, 0, 40, 60, 40]), 'x', [ra, rb], look, 50));
    // welt round the arm's front panel: up the inner edge, under the roll, down the flared outer face
    const panel: [number, number][] = [[sx(armIn - 0.45 * IN), legH + 0.3 * IN], [sx(armIn - 0.45 * IN), rollY - rollH / 2 + 0.8 * IN]];
    for (let k = 6; k >= 0; k--) { const t = k / 6; panel.push([sx(0.45 * IN + 2.0 * IN * (1 - Math.sin((t * 0.85 * Math.PI) / 2))), legH + 0.3 * IN + t * 0.85 * (bodyTop - legH)]); }
    parts.push(piping(onFace(panel, D - 4.5), look, 8, welt));
  }
  // thick loose seat cushions between the arms, welted along the top and bottom of the front
  for (const [a, b] of split(x0 + armIn, x1 - armIn, n, 8)) {
    parts.push(block(a, seatBot, seatZ, b - a, seatTop - seatBot, D - seatZ - 0.4 * IN, look, { r: 34, crown: 12 }));
    for (const y of [seatTop - 24, seatBot + 12]) parts.push(piping([[a + 30, y, D - 0.4 * IN - 22], [b - 30, y, D - 0.4 * IN - 22]], look, 9, welt));
  }
  // overstuffed back cushions: their side profile leans back over the frame top; a stitched channel across each
  const top = H / IN, cush = inch([[8.3, 17.9], [15.5, 17.9], [17.6, 22], [17.6, 27.5], [16.6, 30.2], [14.9, 33.9], [12.4, 35.9], [9.9, top],
    [7.4, top - 0.4], [4.9, 35.4], [3.4, 33.9], [3.2, 32.5], [8.3, 30.5]]);
  for (const [a, b] of split(x0 + 3.4 * IN, x1 - 3.4 * IN, n, 6)) {
    parts.push(profiled(rounded(cush, [0, 40, 60, 0, 0, 0, 0, 0, 0, 0, 0, 30, 0]), 'x', [a, b], look, 58));
    parts.push(piping([[a + (b - a) * 0.2, 27.7 * IN, 17.55 * IN], [b - (b - a) * 0.2, 27.7 * IN, 17.55 * IN]], look, 7, shade(look.fabric, 0.72)));
  }
  // gold blade legs splayed out from small brackets at the corners
  for (const side of [-1, 1] as const) for (const front of [false, true]) {
    const x = side * (W / 2 - 5 * IN), z = front ? D - 5.3 * IN : 6 * IN;
    parts.push(slantLeg(x, z, legH, side * 2.3 * IN, (front ? 1 : -1) * 2.3 * IN, 40, 17, gold));
    parts.push(boxFrom(side > 0 ? x - 3.5 * IN : x - 0.6 * IN, legH - 6, z - 0.6 * IN, 4.1 * IN, 6, 1.2 * IN, { color: GOLD.leg, finish: 'metal', radius: 2 }));
  }
  if (seats(config) === 3) parts.push(cylinder(30, legH, [0, legH / 2, D / 2], { color: '#2b2622', finish: 'satin' }));
  return parts;
};

/**
 * Novara (design Corbida). From the store's drawing (80.5 x 37 x 34 in for the 3-seater, seat 18 in): a contemporary
 * sofa on a deep upholstered plinth (about 6.5 in) the full width and depth; slim track arms about 29 in high, rounded
 * over at the top, channel-tufted up their faces; soft loose back cushions (1 / 2 / 3) standing up to 37 in against a
 * low back frame; loose seat cushions (1 / 2 / 3) about 6 in thick with a welt; lumbar cushions on the 1- and
 * 2-seater and two square scatter cushions against the arms on the 3-seater, as drawn; slim black splayed legs on
 * brackets at the corners.
 */
const novara: Design = ({ config, size, look }) => {
  const { w: W, d: D, h: H } = size, parts: Part[] = [], n = seats(config);
  const legH = 5.3 * IN, plinthTop = 11.75 * IN, armTop = 29.1 * IN, armW = 4.6 * IN, seatTop = 18.2 * IN;   // measured off the drawing
  const backZ = 5.3 * IN, cushT = 9.6 * IN, x0 = -W / 2, x1 = W / 2;
  // the plinth, full width and depth
  parts.push(block(x0, legH, 0, W, plinthTop - legH, D, look, { r: 18, crown: 3 }));
  // the low back frame between the arms
  parts.push(profiled(rounded(inch([[0.3, plinthTop / IN], [backZ / IN, plinthTop / IN], [backZ / IN, 33.1], [0.3, 33.1]]), [0, 0, 30, 45]), 'x', [x0 + armW - 10, x1 - armW + 10], look, 30));
  for (const side of [-1, 1] as const) {
    const xo = side * (W / 2), sx = (u: number) => xo - side * u;
    // slim track arm, rounded over at the top (more on the outside), full depth, channel-tufted on both faces
    const arm: [number, number][] = [[sx(armW), plinthTop], [sx(0.15 * IN), plinthTop], [sx(2), 20 * IN], [sx(2), armTop], [sx(armW), armTop]];
    parts.push(profiled(rounded(side > 0 ? arm : arm.reverse(), side > 0 ? [10, 10, 0, 85, 34] : [34, 85, 0, 10, 10]), 'z', [0, D], look, 24));
    const lines = Math.round((D - 1.2 * IN) / (2.3 * IN));
    parts.push(channelLines('x', sx(2), side > 0 ? -1 : 1, 0.8 * IN, D - 0.6 * IN, plinthTop + 0.6 * IN, armTop - 1.6 * IN, lines, look));
    parts.push(channelLines('x', sx(armW), side > 0 ? 1 : -1, backZ + cushT, D - 0.6 * IN, seatTop + 0.5 * IN, armTop - 1.2 * IN, Math.round(lines * 0.55), look));
  }
  // loose seat cushions with a welt along the top front edge
  for (const [a, b] of split(x0 + armW, x1 - armW, n, 6)) {
    parts.push(block(a, plinthTop, backZ + cushT - 0.6 * IN, b - a, seatTop - plinthTop, D - backZ - cushT + 0.4 * IN, look, { r: 30, crown: 9 }));
    parts.push(piping([[a + 28, seatTop - 21, D - 0.2 * IN - 21], [b - 28, seatTop - 21, D - 0.2 * IN - 21]], look, 8));
  }
  // soft pillow back cushions, leaning very slightly back, standing well above the arms
  for (const [a, b] of split(x0 + armW + 1.4 * IN, x1 - armW - 1.4 * IN, n, 6))
    parts.push(profiled(rounded([[backZ, seatTop - 0.4 * IN], [backZ + cushT, seatTop - 0.4 * IN], [backZ + cushT - 0.5 * IN, H], [backZ - 0.3 * IN, H]], [25, 25, 70, 60]), 'x', [a, b], look, 55));
  if (n === 3) {
    // two square scatter cushions propped against the arms, as the 3-seater drawing shows
    for (const side of [-1, 1] as const)
      parts.push(block(side * (W / 2 - armW - 8.4 * IN) - 6.8 * IN, seatTop - 0.6 * IN, backZ + cushT + 0.2 * IN, 13.6 * IN, 13.6 * IN, 4.4 * IN, look, { r: 45, crown: 22, rot: [-12, -side * 35, -side * 14] }));
  } else {
    // a long lumbar cushion in front of each back cushion, as the 1- and 2-seater drawings show
    for (const [a, b] of split(x0 + armW, x1 - armW, n, 6)) {
      const w = (b - a) * 0.8;
      parts.push(block((a + b) / 2 - w / 2, seatTop - 0.5 * IN, backZ + cushT, w, 9.4 * IN, 4.6 * IN, look, { r: 38, crown: 14, rot: [-9, 0, 0] }));
    }
  }
  // slim black blade legs on brackets, splayed out to the corners
  for (const side of [-1, 1] as const) for (const front of [false, true]) {
    const x = side * (W / 2 - 4 * IN), z = front ? D - 3.8 * IN : 3.8 * IN;
    parts.push(slantLeg(x, z, legH, side * 2.9 * IN, (front ? 1 : -1) * 3.0 * IN, 30, 12, look));
    parts.push(boxFrom(side > 0 ? x - 3 * IN : x - 1 * IN, legH - 6, z - 0.6 * IN, 4 * IN, 6, 1.2 * IN, { color: look.leg, finish: look.legFinish, radius: 2 }));
  }
  return parts;
};

/**
 * Elara (design Marco). From the store's drawings (81 x 32 x 31 in for the 3-seater, seat 18 in; 84 x 32 x 60 in for
 * the 2-seater with lounger): a mid-century shell sofa. The back is a shell leaning back under a rolled top, its face
 * channel-tufted in vertical flutes (about 4 in each), its top line flat and sweeping down at the ends, in smooth
 * wings, into the arms; flared arms
 * about 23.6 in high whose outer face leans out toward the top; one bench seat cushion over a slim base band; round
 * tapered gold legs splayed a little; two square scatter cushions (one on the 1-seater), as drawn. With a lounger, a
 * backless chaise runs forward to 60 in on that side under its own long cushion and legs; the sofa's arm on that
 * side stays at the back, rising from the chaise.
 */
const elara: Design = ({ config, size, look }) => {
  const { w: W, d: D, h: H } = size, parts: Part[] = [], gold = { ...look, ...GOLD };
  const lounger = config.includes('lounger') ? (config.endsWith('_l') ? -1 : 1) : 0, D0 = lounger ? 31 * IN : D, Lw = 30 * IN;
  const legH = 5.1 * IN, seatBot = 9.5 * IN, seatTop = 17.9 * IN, armTop = 23.6 * IN, armIn = 8.1 * IN, armZ = 10.1 * IN, seatZ = 10.6 * IN;   // measured off the drawings
  const x0 = -W / 2, x1 = W / 2;
  // the shell back: a smooth outer shell leaning back with a rolled top, channel flutes (about 3.9 in) across its
  // face, and at each end a wing that sweeps the top line down and forward into the arm
  const wing = 9 * IN, T = (u: number) => armTop + (H - armTop) * (1 - (1 - Math.min(1, u / wing)) ** 2.2);
  parts.push(profiled(rounded(inch([[4.6, legH / IN], [8.2, legH / IN], [8.2, 24], [7.4, H / IN - 0.9], [4.4, H / IN + 0.12], [1.3, H / IN - 0.9], [0, H / IN - 3]]),
    [10, 10, 30, 60, 80, 60, 30]), 'x', [x0 + wing - 2, x1 - wing + 2], look, 30));
  const flutes = Math.max(4, Math.round((W - 2 * wing) / (3.9 * IN))), fw = (W - 2 * wing) / flutes;
  for (let i = 0; i < flutes; i++) {
    const a = x0 + wing + i * fw, t = H / IN;
    parts.push(profiled(rounded(inch([[6, legH / IN], [11.6, legH / IN], [11.6, 17.5], [10.4, 22.5], [8.9, t - 2.2], [7.6, t - 1.1], [6, t - 1.6]]), [10, 10, 10, 40, 60, 40, 10]), 'x', [a + 1, a + fw - 1], look, 20));
  }
  for (const side of [-1, 1] as const) {
    const xo = side * (W / 2), sx = (u: number) => xo - side * u, out: [number, number][] = [[sx(wing + 1.5 * IN), legH], [sx(4.9 * IN), legH]];
    for (let k = 1; k <= 4; k++) { const t = k / 4; out.push([sx(4.9 * IN * (1 - t) ** 1.15), legH + t * (armTop - 0.4 * IN - legH)]); }
    for (let k = 1; k <= 8; k++) { const u = (k / 8) * wing; out.push([sx(u), T(u)]); }
    out.push([sx(wing + 1.5 * IN), H]);
    const r = out.map((_, i) => (i === 0 || i === 1 ? 10 : i === 5 ? 60 : i === out.length - 1 ? 30 : 0));
    parts.push(leaned(rounded(side > 0 ? out : out.reverse(), side > 0 ? r : r.reverse()), 5.1 * IN, 14.1 * IN, 10.9, look, 45, H));
  }
  // flared arms, the outer face leaning out toward the top, rounded over, from the shell forward to the sofa's front
  for (const side of [-1, 1] as const) {
    const xo = side * (W / 2), sx = (u: number) => xo - side * u;
    const arm: [number, number][] = [[sx(armIn), legH], [sx(4.9 * IN), legH]];
    for (let k = 1; k <= 4; k++) { const t = k / 4; arm.push([sx(4.9 * IN * (1 - t) ** 1.15), legH + t * (armTop - 1.2 * IN - legH)]); }
    arm.push([sx(0), armTop + 0.3 * IN], [sx(armIn), armTop + 0.3 * IN]);
    const r = [10, 10, 0, 0, 0, 10, 60, 30];
    parts.push(profiled(rounded(side > 0 ? arm : arm.reverse(), side > 0 ? r : r.reverse()), 'z', [armZ, D0], look, 40));
  }
  // the base band and the bench seat cushion, welted along its top front edge
  const sa = lounger < 0 ? x0 + Lw : x0 + armIn, sb = lounger > 0 ? x1 - Lw : x1 - armIn;
  parts.push(block(x0 + armIn - 10, legH, 4 * IN, W - 2 * armIn + 20, seatBot - legH, D0 - 4.4 * IN, look, { r: 18, crown: 3 }));
  parts.push(block(sa, seatBot, seatZ, sb - sa, seatTop - seatBot, D0 - seatZ - 0.5 * IN, look, { r: 40, crown: 10 }));
  parts.push(piping([[sa + 40, seatTop - 26, D0 - 0.5 * IN - 24], [sb - 40, seatTop - 26, D0 - 0.5 * IN - 24]], look, 8));
  // the chaise: its own base band and one long cushion from the shell to the front, the arm rising behind it
  if (lounger) {
    const la = lounger < 0 ? x0 : x1 - Lw;
    parts.push(block(la, legH, D0 - 4 * IN, Lw, seatBot - legH, D - D0 + 4 * IN, look, { r: 18, crown: 3 }));
    parts.push(block(la + (lounger < 0 ? 0 : 6), seatBot, seatZ, Lw - 6, seatTop - seatBot, D - seatZ, look, { r: 40, crown: 10 }));
    parts.push(piping([[la + 40, seatTop - 26, D - 24], [la + Lw - 40, seatTop - 26, D - 24]], look, 8));
  }
  // square scatter cushions leaning on the back, near the arms
  for (const side of (seats(config) === 1 ? [-1] : [-1, 1]) as (1 | -1)[])
    parts.push(under(block(side * (W / 2 - armIn - 7.4 * IN) - 6.8 * IN, seatTop - 1.2 * IN, 11.6 * IN, 13.6 * IN, 13.6 * IN, 4.2 * IN, look, { r: 48, crown: 24, rot: [-12, -side * 12, -side * 8] }), H - 2));
  // round tapered gold legs, splayed a little outward
  const legs: [number, number, number][] = [[-1, 6.5 * IN, -1], [1, 6.5 * IN, -1], [-1, D0 - 5.7 * IN, 1], [1, D0 - 5.7 * IN, 1]];
  if (lounger) { const keep = legs.filter(([sd, , f]) => !(sd === lounger && f > 0)); legs.length = 0; legs.push(...keep, [lounger, D - 5 * IN, 1], [lounger, D - 5 * IN, 2]); }
  for (const [sd, z, f] of legs) {
    const x = f === 2 ? sd * (W / 2 - Lw + 6.5 * IN) : sd * (W / 2 - 7.6 * IN), dx = f === 2 ? -sd * 1.4 * IN : sd * 1.4 * IN;
    parts.push(slantLeg(x, z, legH, dx, f > 0 ? 0.5 * IN : -0.5 * IN, 54, 22, gold));
  }
  return parts;
};

/**
 * Sereno (design Arrasso). From the store's drawings (81.5 x 36.5 x 33.5 in for the 3-seater, seat 18 in; 83 x 36.5 x
 * 60 in for the 2-seater with lounger): a tailored sofa whose slim track arms (about 5 in) scoop down from the back
 * frame's top at the rear to about 24 in at the front, a welt along their outer top edge; a tight back frame the full
 * width; loose box back cushions (one per seat) leaning on it; loose box seat cushions about 5 in thick, welted top and
 * bottom, over a plain base band; dark legs at the corners: tapered round legs on the 3-seater, flat angled gusset legs
 * on the 1-, 2-seater and the lounger set, as each drawing shows. With a lounger, a backless chaise runs forward to 60 in
 * on that side with its own cushion, the arm on that side staying at the back.
 */
const sereno: Design = ({ config, size, look }) => {
  const { w: W, d: D, h: H } = size, parts: Part[] = [];
  const lounger = config.includes('lounger') ? (config.endsWith('_l') ? -1 : 1) : 0, D0 = lounger ? 33.5 * IN : D, Lw = 32.3 * IN;
  const legH = 5.9 * IN, seatBot = 10.9 * IN, seatTop = 17.8 * IN, armW = 5.1 * IN, frameZ = 4.8 * IN, frameTop = 33.6 * IN, cz = 12.1 * IN;   // measured off the drawings
  const x0 = -W / 2, x1 = W / 2, welt = shade(look.fabric, 0.8);
  // the tight back frame across the full width
  parts.push(profiled(rounded([[0, legH], [frameZ, legH], [frameZ, frameTop], [0, frameTop]], [10, 10, 30, 30]), 'x', [x0 + armW - 10, x1 - armW + 10], look, 20));
  // scooped track arms: high at the back, sweeping down to the arm height, full depth of the sofa
  const scoop: [number, number][] = inch([[0, legH / IN], [D0 / IN, legH / IN], [D0 / IN, 24], [12.1, 24.1], [10.2, 25.3], [7.6, 27.2], [5.3, 29.5], [2.8, 32.2], [0, frameTop / IN]]);
  for (const side of [-1, 1] as const) {
    const xo = side * (W / 2), [a, b] = [xo, xo - side * armW].sort((p, q) => p - q);
    parts.push(profiled(rounded(scoop, [10, 10, 34, 50, 0, 0, 0, 30, 25]), 'x', [a, b], look, 22));
    const top = scoop.slice(2).reverse().map(([z, y]) => [xo - side * 7, y - 6, z] as [number, number, number]);
    parts.push(piping([[xo - side * 7, frameTop - 20, 6], ...top.slice(1, -1), [xo - side * 7, 24 * IN - 18, D0 - 8]], look, 8, welt));
  }
  // the base band between the arms, and the seat cushions welted top and bottom
  const seatsAt: [number, number, number][] = [];   // [x from, x to, depth to]
  const sa = lounger < 0 ? x0 + Lw : x0 + armW, sb = lounger > 0 ? x1 - Lw : x1 - armW, n = seats(config);
  for (const [a, b] of split(sa, sb, n, 6)) seatsAt.push([a, b, D0]);
  if (lounger) seatsAt.push(lounger < 0 ? [x0 + 6, x0 + Lw - 6, D] : [x1 - Lw + 6, x1 - 6, D]);
  parts.push(block(x0 + armW - 10, legH, frameZ, W - 2 * armW + 20, seatBot - legH, D0 - frameZ - 2, look, { r: 14, crown: 2 }));
  if (lounger) { const la = lounger < 0 ? x0 : x1 - Lw; parts.push(block(la, legH, D0 - 3 * IN, Lw, seatBot - legH, D - D0 + 3 * IN, look, { r: 14, crown: 2 })); }
  for (const [a, b, d] of seatsAt) {
    parts.push(block(a, seatBot, cz, b - a, seatTop - seatBot, d - cz - 0.3 * IN, look, { r: 30, crown: 10 }));
    for (const y of [seatTop - 22, seatBot + 12]) parts.push(piping([[a + 26, y, d - 0.3 * IN - 20], [b - 26, y, d - 0.3 * IN - 20]], look, 8, welt));
  }
  // loose box back cushions, one per seat, leaning back on the frame
  const backs = lounger ? [...split(sa, sb, n, 6), (lounger < 0 ? [x0 + armW + 6, sa - 6] : [sb + 6, x1 - armW - 6]) as [number, number]] : split(x0 + armW + 6, x1 - armW - 6, n, 6);
  for (const [a, b] of backs)
    parts.push(profiled(rounded(inch([[frameZ / IN, 17.6], [cz / IN, 17.6], [10.0, H / IN - 1.2], [8.6, H / IN], [3.3, H / IN], [2.9, H / IN - 1.0], [frameZ / IN, 31]]), [20, 20, 30, 40, 30, 20, 20]), 'x', [a, b], look, 40));
  // legs: tapered round dark legs on the 3-seater; flat gusset legs on the others, as drawn
  const corners: [number, number, 1 | -1, 1 | -1][] = [[x0, 0, 1, 1], [x1, 0, -1, 1], [x0, D0, 1, -1], [x1, D0, -1, -1]];
  if (lounger) {
    const la = lounger < 0 ? x0 : x1, li = lounger < 0 ? x0 + Lw : x1 - Lw;
    corners.splice(lounger < 0 ? 2 : 3, 1, [li, D0, lounger < 0 ? 1 : -1, -1]);
    corners.push([la, D, lounger < 0 ? 1 : -1, -1], [li, D, lounger < 0 ? -1 : 1, -1]);
  }
  for (const [xc, zc, sx, sz] of corners) {
    if (n === 3 && !lounger) parts.push(slantLeg(xc + sx * 2.6 * IN, zc + sz * 2.2 * IN, legH, -sx * 0.6 * IN, -sz * 0.6 * IN, 66, 24, { leg: '#24201d', legFinish: 'satin' }));
    else parts.push(...gussetLeg(xc + sx * 0.25 * IN, zc + sz * 0.25 * IN, sx, sz, legH, 5.4 * IN, look));
  }
  return parts;
};

/**
 * Valora (design Sahara). From the store's drawings (82.5 x 36.5 x 34 in for the 3-seater, seat 18.5 in): a sheesham
 * wood frame sofa. At each end a solid-wood side frame, flared out toward the top in front view, framing two upholstered
 * infill panels in side view; a wooden tray rail under the seat; four plank legs splayed outward in a V at each end; a
 * big upholstered roll arm riding on each side frame and overhanging the seat; loose seat cushions (2 / 3) over an
 * upholstered base flush at the front; loose back cushions (2 / 3) with fine vertical channel stitching.
 */
const valora: Design = ({ config, size, look }) => {
  const { w: W, d: D, h: H } = size, parts: Part[] = [], n = seats(config);
  const legH = 6.3 * IN, railTop = 9.6 * IN, baseTop = 12.6 * IN, seatTop = 19.2 * IN, frameTop = 23.9 * IN, armIn = 11 * IN;   // measured off the drawings
  const x0 = -W / 2, x1 = W / 2, wood = { color: look.leg, finish: look.legFinish } as const;
  const uo = (y: number) => 3.8 * IN * Math.max(0, (frameTop - y) / (frameTop - legH)) ** 2.2;   // the side frame's flare
  const woody = (p: Part): Part => ({ ...p, ...wood, fabric: undefined });
  // the wooden tray the seat sits in, full depth between the side frames
  parts.push(boxFrom(x0 + 3 * IN, legH, 0.4 * IN, W - 6 * IN, railTop - legH, D - 0.6 * IN, { ...wood, radius: 6 }));
  for (const side of [-1, 1] as const) {
    const xo = side * (W / 2), sx = (u: number) => xo - side * u, ys = Array.from({ length: 9 }, (_, k) => legH + (k / 8) * (frameTop - legH));
    // the solid-wood side frame, flared out toward the top
    const band: [number, number][] = [...ys.map((y) => [sx(uo(y) + 2), y] as [number, number]), ...ys.slice().reverse().map((y) => [sx(uo(y) + 1.8 * IN), y] as [number, number])];
    parts.push(woody(profiled(rounded(side > 0 ? band.reverse() : band, 6), 'z', [0, D], look, 6)));
    // its two upholstered infill panels, between the rails
    for (const [ya, yb] of [[10.3, 15.3], [16.6, 22.3]]) {
      const yy = Array.from({ length: 5 }, (_, k) => (ya + (k / 4) * (yb - ya)) * IN);
      const strip: [number, number][] = [...yy.map((y) => [sx(uo(y)), y] as [number, number]), ...yy.slice().reverse().map((y) => [sx(uo(y) + 0.6 * IN), y] as [number, number])];
      parts.push(profiled(rounded(side > 0 ? strip.reverse() : strip, 4), 'z', [1.3 * IN, D - 1.3 * IN], look, 5));
    }
    // the big roll arm riding on the frame, overhanging the seat
    const arm = inch([[3.2, railTop / IN], [1.9, 15], [1.4, 22], [1.4, 25], [2.4, 28.4], [5.6, 29.5], [10, 29.1], [13.4, 27.8], [14.3, 25.8], [13.0, 22], [armIn / IN, 19.6], [armIn / IN, railTop / IN]])
      .map(([u, y]) => [sx(u), y] as [number, number]);
    parts.push(profiled(rounded(side > 0 ? arm.reverse() : arm, [10, 0, 0, 30, 60, 80, 70, 60, 50, 40, 20, 10]), 'z', [0.3 * IN, D - 0.2 * IN], look, 45));
    // plank legs splayed out in a V, front and back
    for (const z of [2.6 * IN, D - 3.9 * IN]) {
      const leg: [number, number][] = [[sx(12.2 * IN), 0], [sx(14.3 * IN), 0], [sx(18.5 * IN), legH + 4], [sx(14.6 * IN), legH + 4]];
      parts.push(woody(profiled(rounded(side > 0 ? leg.reverse() : leg, 5), 'z', [z, z + 1.3 * IN], look, 4)));
    }
  }
  // the upholstered base flush with the seat front, the seat cushions on it, and a low back frame behind the cushions
  parts.push(block(x0 + armIn - 10, railTop, 5 * IN, W - 2 * armIn + 20, baseTop - railTop, D - 5.3 * IN, look, { r: 14, crown: 2 }));
  for (const [a, b] of split(x0 + armIn, x1 - armIn, n, 5)) parts.push(block(a, baseTop, 13.2 * IN, b - a, seatTop - baseTop, D - 13.6 * IN, look, { r: 36, crown: 10 }));
  parts.push(block(x0 + armIn, railTop, 0.5 * IN, W - 2 * armIn, 27 * IN - railTop, 4.8 * IN, look, { r: 30, crown: 4 }));
  // back cushions with fine vertical channel stitching
  for (const [a, b] of split(x0 + 12.4 * IN, x1 - 12.4 * IN, n, 0.9 * IN)) {
    parts.push(profiled(rounded(inch([[5.2, 19], [13.3, 19], [12.3, 34.0], [10.4, H / IN + 0.12], [7.8, H / IN - 0.2], [6.4, 34.2]]), [20, 30, 80, 70, 60, 40]), 'x', [a, b], look, 45));
    parts.push(channelLines('z', 13.3 * IN, -1, a + 1.2 * IN, b - 1.2 * IN, 20.6 * IN, 33.2 * IN, 8, look, 6, -1 / 15));
  }
  return parts;
};

/**
 * Siena (design Hana). From the store's drawings (78 x 35 x 33 in for the 3-seater, 56 in wide for the 2-seater, seat
 * 19 in): a sculptural curved sofa. The back and arms read as one rounded shell: its top line a wave, lower and rounded
 * at one end (about 33 in), dipping in the middle where a seam marks the two lobes meeting, and rising to 35 in at the
 * other; its ends round in front view, bellying out and tucking in toward the base. The arm ends scoop down from the back
 * to about seat height at the front, welted along the top. A single long bench cushion with rounded ends sits on a
 * welted base whose front is curved in plan, set back at the middle (as the drawings' arcing front edges show); gold
 * tapered legs splayed out, with extra centre legs on the 3-seater.
 */
const siena: Design = ({ config, size, look }) => {
  const { w: W, d: D, h: H } = size, parts: Part[] = [], three = seats(config) === 3, gold = { ...look, ...GOLD };
  const legH = 6.9 * IN, bottom = 7 * IN, baseTop = 16.1 * IN, seatTop = 19.7 * IN, backD = 9.5 * IN, armW = 7.8 * IN, sag = 3.5 * IN;   // measured off the drawings
  const x0 = -W / 2, x1 = W / 2, welt = shade(look.fabric, 0.84);
  // the shell's top line (inches across, inches up), as drawn for each size; the ends' rounded outline is the same on both
  const topLine = three
    ? [[6, 30.5], [8, 32.0], [10, 32.7], [12, 33.0], [15, 33.3], [18, 33.3], [21, 32.9], [24, 32.7], [27, 31.9], [30, 31.3], [33, 30.6], [36, 30.3], [39, 30.8], [42, 31.5], [45, 32.1], [48, 33.0], [51, 33.5], [54, 34.3], [57, 34.75], [60, 34.8], [63, 34.75], [66, 34.3], [68, 33.8], [70, 33.0], [72, 31.8], [73.6, 30.4]]
    : [[6, 30.8], [8, 31.8], [10, 32.3], [12, 32.7], [15, 32.75], [18, 32.6], [20, 32.2], [22, 31.7], [24, 31.1], [26, 30.8], [28, 31.3], [30, 32.2], [32, 32.7], [34, 33.5], [36, 34.0], [38, 34.5], [40, 34.75], [42, 34.8], [44, 34.75], [46, 34.5], [48, 34.0], [50, 33.0], [51.6, 31.8]];
  const k = H / IN / 34.8, wI = W / IN;
  const leftEnd = [[4.5, 8], [2.6, 10], [1.4, 12], [0.6, 14], [0.15, 16], [0, 18], [0, 25], [0.4, 27], [1.3, 28.6], [2.6, 29.6]];
  const rightEnd = [[2.8, 30.0], [1.4, 28.6], [0.5, 27], [0, 25], [0, 18], [0.15, 16], [0.6, 14], [1.4, 12], [2.6, 10], [4.5, 8]];
  const shell = inch([[5.5, bottom / IN], ...leftEnd, ...topLine.map(([x, y]) => [x, y * k]), ...rightEnd.map(([u, y]) => [wI - u, y]), [wI - 5.5, bottom / IN]] as [number, number][])
    .map(([x, y]) => [x0 + x, y] as [number, number]);
  // the back of the shell, cut to that outline and rounded over front and back
  parts.push(profiled(rounded(shell, sharp(shell, 30, 25)), 'z', [0, backD], look, 85));
  // the seam where the two lobes of the back meet
  const seam = three ? [[34.4, 29.9], [33.2, 26.5], [31.1, 22.2]] : [[24.6, 30.2], [24.0, 27], [23.0, 23.4]];
  parts.push(piping(seam.map(([x, y]) => [x0 + x * IN, y * IN, backD - 2] as [number, number, number]), look, 7, shade(look.fabric, 0.72)));
  // the arm ends: scooping down from the back to about seat height at the front, rounded over, welted along the top
  const scoop = inch([[6, 8.0], [11.7, 7.0], [21.3, 6.6], [29.6, 7.5], [D / IN, 10.8], [D / IN - 0.2, 15.6], [30.0, 17.6], [26, 18.6], [21.3, 20.7], [16.5, 23.5], [11.7, 26.2], [6, 28.6]]);
  for (const side of [-1, 1] as const) {
    const xo = side * (W / 2), [a, b] = [xo, xo - side * armW].sort((p, q) => p - q);
    parts.push(profiled(rounded(scoop, [40, 60, 60, 80, 60, 70, 60, 40, 40, 40, 40, 40]), 'x', [a, b], look, 66));
    parts.push(piping(scoop.slice(5).map(([z, y]) => [xo - side * 1.4 * IN, y - 0.7 * IN, z] as [number, number, number]), look, 8, welt));
  }
  // the base and the long bench cushion, their fronts curved in plan (set back at the middle)
  const plan = (x0p: number, x1p: number, front: number, r: number): [number, number][] => {
    const pts: [number, number][] = [[x0p, backD - 0.6 * IN], [x1p, backD - 0.6 * IN]];
    for (let i = 0; i <= 12; i++) { const x = x1p - (i / 12) * (x1p - x0p), t = (2 * x) / (x1p - x0p); pts.push([x, front - sag * (1 - t * t)]); }
    return rounded(pts, pts.map((_, i) => (i === 2 || i === pts.length - 1 ? r : 0)));
  };
  const front = D - 1.2 * IN, base = plan(x0 + armW * 0.8, x1 - armW * 0.8, front, 30);
  parts.push(extrudeY(base, legH - 0.2 * IN, baseTop, look, 22));
  parts.push(extrudeY(plan(x0 + armW * 0.85, x1 - armW * 0.85, front - 0.3 * IN, 140), baseTop, seatTop, look, 40));
  for (const y of [baseTop - 0.3 * IN, legH + 0.2 * IN]) {
    const line: [number, number, number][] = [];
    for (let i = 0; i <= 10; i++) { const t = -1 + (2 * i) / 10, x = t * (W / 2 - armW * 0.8 - 0.8 * IN); line.push([x, y, front - sag * (1 - (x / (W / 2 - armW * 0.8)) ** 2) - 3]); }
    parts.push(piping(line, look, 8, welt));
  }
  // gold tapered legs splayed out; centre legs on the 3-seater
  for (const side of [-1, 1] as const) {
    parts.push(slantLeg(side * (W / 2 - 5.6 * IN), 25.1 * IN, legH, side * 1.0 * IN, 2.4 * IN, 40, 18, gold));
    parts.push(slantLeg(side * (W / 2 - 9.5 * IN), 8.8 * IN, legH, side * 0.6 * IN, -1.0 * IN, 40, 18, gold));
  }
  if (three) for (const z of [8.8 * IN, 25.1 * IN - sag]) parts.push(slantLeg(0, z, legH, 0, z > D / 2 ? 0.8 * IN : -0.8 * IN, 40, 18, gold));
  return parts;
};

export const NEW_DESIGNS: Partial<Record<SofaSpec['id'], Design>> = { mavaro, aurelia, novara, elara, sereno, valora, siena };
