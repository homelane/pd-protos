// The wooden beds: Ardenwood, Oaklyn and Lynora in solid sheesham, and the three Engwood beds in laminate, each drawn
// to the store's photos (its carving or parquet, the frame round it, the base and its storage). The overall sizes
// come from hlbed/data.ts; what the store does not state (the box and platform heights, board sizes, the carving's
// layout) is read off the photos against those sizes. The wood or laminate colour is c.look.fabric; board() and
// cut() give it a grain, and solid wood varies a little plank to plank (tone()).
import { extrude, rotatePoint, tube, type Part } from '../../ir.js';
import { rounded, shade, split } from '../hlsofa/kit.js';
import { board, dressing, type BedCtx, type BedDesignFn } from './kit.js';

type P2 = [number, number];

/** the plywood of a hydraulic lid or a platform, as photographed (a light birch) */
const PLY = '#c9a878';

/** a fixed fraction in 0..1 for each integer (a hash), so a bed always draws the same */
const rnd = (i: number) => { let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
/** solid wood varies plank to plank: the wood a little darker or lighter, picked by `i` */
const TONES = [0.76, 0.87, 0.97, 1.07, 1.17];
const tone = (wood: string, i: number) => shade(wood, TONES[Math.floor(rnd(i) * TONES.length)]);

const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** wood cut to a front outline (x, y in mm), from z0 back to z1 toward the room, with any holes, its edges rounded over */
export function cut(outline: P2[], z0: number, z1: number, color: string, o: { holes?: P2[][]; bevel?: number } = {}): Part {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const rel = (r: P2[]) => r.map(([x, y]) => [x - cx, y - cy] as P2);
  return extrude({ outer: rel(outline), ...(o.holes ? { holes: o.holes.map(rel) } : {}) }, [x1 - x0, y1 - y0, z1 - z0], [cx, cy, (z0 + z1) / 2],
    { color, finish: 'satin', fabric: 'wood', ...(o.bevel ? { bevel: Math.min(o.bevel, (z1 - z0) / 2 - 0.5) } : {}) });
}

/** a moulding run across the bed: its side profile (z, y in mm) pushed along x from x0 to x1, its ends cut square */
function moulding(profile: P2[], x0: number, x1: number, color: string): Part {
  const zs = profile.map((p) => p[0]), ys = profile.map((p) => p[1]);
  const z0 = Math.min(...zs), z1 = Math.max(...zs), y0 = Math.min(...ys), y1 = Math.max(...ys), cz = (z0 + z1) / 2, cy = (y0 + y1) / 2;
  return extrude({ outer: profile.map(([z, y]) => [z - cz, y - cy] as P2) }, [x1 - x0, y1 - y0, z1 - z0], [(x0 + x1) / 2, cy, cz],
    { axis: 'x', color, finish: 'satin', fabric: 'wood' });
}

/** a cornice's side profile: a fillet on the face at zf, a cove out to a flat lip at zo on top, from y0 up to y1; its
 *  back at zb, stepped out behind the board (to zb2) when the cornice overhangs both ways */
function cornice(zb: number, zf: number, zo: number, y0: number, y1: number, zb2 = zb): P2[] {
  const r = zo - zf - 3, lip = 12;
  const cove = [0, 30, 60, 90].map((a) => { const t = (a * Math.PI) / 180; return [zo - r * Math.cos(t), y0 + 8 + (y1 - lip - y0 - 8) * Math.sin(t)] as P2; });
  const back: P2[] = zb2 < zb ? [[zb2, y1], [zb2, y0 + 36], [zb, y0 + 30]] : [[zb, y1]];
  return [[zb, y0], [zf + 3, y0], ...cove, [zo, y1], ...back];
}

/** a polygon cut to a rectangle (Sutherland-Hodgman), repeated points dropped */
function clip(poly: P2[], x0: number, y0: number, x1: number, y1: number): P2[] {
  let out = poly;
  for (const f of [(p: P2) => p[0] - x0, (p: P2) => x1 - p[0], (p: P2) => p[1] - y0, (p: P2) => y1 - p[1]]) {
    const inp = out; out = [];
    for (let i = 0; i < inp.length; i++) {
      const a = inp[i], b = inp[(i + 1) % inp.length], fa = f(a), fb = f(b);
      if (fa >= 0) out.push(a);
      if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    if (!out.length) return out;
  }
  return out.filter((p, i) => Math.hypot(p[0] - out[(i + 1) % out.length][0], p[1] - out[(i + 1) % out.length][1]) > 0.5);
}
const area = (p: P2[]) => Math.abs(p.reduce((a, q, i) => a + q[0] * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * q[1], 0)) / 2;

/**
 * A grid of carved pyramid blocks over a panel (x0..x1, y0..y1), cols x rows, their bases on the plane z0 and their
 * apexes r in front of it, a 4 mm groove of the ground between blocks. Each block is a piece of wood in its own tone,
 * and each facet a thin plate whose front face is the facet, so the light picks out the four sides (top lit, bottom
 * in shadow) as in the photos. Facets in one plane and one tone (the tops of a row, the left sides of a column) are
 * one plate, their bases joined by a strip that dips just behind the ground, to keep the part count down.
 */
export function pyramids(x0: number, y0: number, x1: number, y1: number, cols: number, rows: number, z0: number, r: number, wood: string, seed: number): Part[] {
  const cw = (x1 - x0) / cols, rh = (y1 - y0) / rows, a = cw / 2 - 2, b = rh / 2 - 2, t = 3, g = 1.5, deg = 180 / Math.PI;
  const sv = Math.hypot(b, r), su = Math.hypot(a, r), tv = Math.atan2(r, b) * deg, tu = Math.atan2(r, a) * deg;
  const cx = (k: number) => x0 + (k + 0.5) * cw, cy = (j: number) => y0 + (j + 0.5) * rh, pick = (j: number, k: number) => Math.floor(rnd(seed + j * 41 + k) * TONES.length);
  // teeth (the facets) hanging off a base line at q = 0 toward -q, `half` wide at the base and `len` long, joined by a
  // strip on the far side of the line
  const comb = (cs: number[], half: number, len: number): P2[] =>
    [[cs[0] - half, g], [cs[cs.length - 1] + half, g], ...[...cs].reverse().flatMap((c) => [[c + half, 0], [c, -len], [c - half, 0]] as P2[])];
  // a plate in the plane through E turned by rot, its face on the plane, from local outline points
  const plate = (pts: P2[], E: [number, number, number], rot: [number, number, number], color: string): Part => {
    const us = pts.map((p) => p[0]), vs = pts.map((p) => p[1]), u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs);
    const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2, d = rotatePoint([uc, vc, -t / 2], rot);
    return extrude({ outer: pts.map(([u, v]) => [u - uc, v - vc] as P2) }, [u1 - u0, v1 - v0, t], [E[0] + d[0], E[1] + d[1], E[2] + d[2]],
      { color, finish: 'satin', fabric: 'wood', rot });
  };
  const out: Part[] = [];
  TONES.forEach((k, ti) => {
    const color = shade(wood, k);
    // the tops and bottoms of each row's blocks in this tone: turned about x, local u is x
    for (let j = 0; j < rows; j++) {
      const cs = Array.from({ length: cols }, (_, i) => i).filter((i) => pick(j, i) === ti).map(cx);
      if (!cs.length) continue;
      out.push(plate(comb(cs, a, sv), [0, cy(j) + b, z0], [-tv, 0, 0], color));
      out.push(plate(comb(cs, a, sv).map(([u, v]) => [u, -v] as P2), [0, cy(j) - b, z0], [tv, 0, 0], color));
    }
    // the left and right sides of each column's blocks in this tone: turned about y, local v is y
    for (let i = 0; i < cols; i++) {
      const cs = Array.from({ length: rows }, (_, j) => j).filter((j) => pick(j, i) === ti).map(cy);
      if (!cs.length) continue;
      out.push(plate(comb(cs, b, su).map(([p, q]) => [-q, p] as P2), [cx(i) - a, 0, z0], [0, -tu, 0], color));
      out.push(plate(comb(cs, b, su).map(([p, q]) => [q, p] as P2), [cx(i) + a, 0, z0], [0, tu, 0], color));
    }
  });
  return out;
}

/**
 * Herringbone parquet over a panel (x0..x1, y0..y1), facing +z between z0 and z1: strips l long and s wide at 45
 * degrees, the runs of the zigzag laid alternately up-right and up-left with their ends interlocking, a spine on the
 * centre line. Each strip is cut to the panel, set a groove apart and in its own tone, as the photos show.
 */
export function herringbone(x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, l: number, s: number, wood: string, groove = 4): Part[] {
  const L = l / s, e = groove / 2 / s, R2 = Math.SQRT2, cx = (x0 + x1) / 2, out: Part[] = [];
  // (p, q): the parquet's own grid, turned 45 degrees, in strip widths. Strips along p (up-right) sit at
  // [k + mL, k + (m+1)L] x [k - mL, k - mL + 1], strips along q (up-left) at [k - 1 + mL, k + mL] x [k - mL, k - mL + L]
  const at = (p: number, q: number): P2 => [cx + (s * (p - q)) / R2, y0 + (s * (p + q)) / R2];
  const u0 = (x0 - cx) / s, u1 = (x1 - cx) / s, v1 = (y1 - y0) / s;
  for (let m = Math.floor((R2 * u0 - L) / (2 * L)) - 1; m <= Math.ceil((R2 * u1 + 1) / (2 * L)) + 1; m++)
    for (let k = Math.floor(-(L + 1) / 2) - 1; k <= Math.ceil((R2 * v1 + 1) / 2) + 1; k++)
      for (const fam of [0, 1]) {
        const [p0, p1, q0, q1] = fam === 0 ? [k + m * L, k + (m + 1) * L, k - m * L, k - m * L + 1] : [k - 1 + m * L, k + m * L, k - m * L, k - m * L + L];
        const poly = clip([at(p0 + e, q0 + e), at(p1 - e, q0 + e), at(p1 - e, q1 - e), at(p0 + e, q1 - e)], x0 + groove / 2, y0 + groove / 2, x1 - groove / 2, y1 - groove / 2);
        if (poly.length >= 3 && area(poly) > 150) out.push(cut(poly, z0, z1, tone(wood, (k * 31 + m) * 2 + fam)));
      }
  return out;
}

// ---------------------------------------------------------------- Ardenwood

/**
 * Ardenwood (store photos, king 1867 x 2134 x 1041): the headboard a mitred frame (sides 82, top 72, chamfered round
 * the inside) standing on the floor, round 4 rows of carved pyramid blocks about 122 x 130 over a plain rail at the box
 * top; the storage box 412 high on four low corner feet, its foot end faced in 3 rows of pyramid blocks about
 * 131 x 118 inside a thin border, each side a frame round two sunk panels. The plywood lid sits 12 mm into the rim,
 * closed, with its pull at the foot. Each block is its own piece of wood, so the tones vary block to block.
 */
const ardenwood: BedDesignFn = (c) => {
  const { w: W, d: D, h: H } = c, wood = c.look.fabric, dark = shade(wood, 0.45);
  const HB = 60, FS = 82, FT = 72, TOP = 412, LID = 400, FEET = 20, RIM = 22, FOOT = 44, z1 = D - FOOT, py = TOP + 34;
  const out: Part[] = [
    // headboard frame, mitred at the top corners
    cut([[-W / 2, 0], [-W / 2 + FS, 0], [-W / 2 + FS, H - FT], [-W / 2, H]], 0, HB, wood, { bevel: 5 }),
    cut([[W / 2, 0], [W / 2, H], [W / 2 - FS, H - FT], [W / 2 - FS, 0]], 0, HB, wood, { bevel: 5 }),
    cut([[-W / 2, H], [-W / 2 + FS, H - FT], [W / 2 - FS, H - FT], [W / 2, H]], 0, HB, shade(wood, 1.06), { bevel: 5 }),
    // the dark ground the blocks are set in, and the plain rail under them (the box hides most of it)
    board(-W / 2 + FS, 0, 0, W - 2 * FS, H - FT, 36, dark),
    board(-W / 2 + FS, 0, 0, W - 2 * FS, py, HB - 4, shade(wood, 0.95)),
    ...pyramids(-W / 2 + FS, py, W / 2 - FS, H - FT, Math.max(6, Math.round((W - 2 * FS) / 122)), 4, 36, 24, wood, 0),
  ];
  // the box: four corner feet, each side a frame (rails, end and middle stiles) 8 mm proud of its two panels
  for (const sx of [-1, 1]) for (const fz of [HB + 4, D - 79]) out.push(board(sx < 0 ? -W / 2 + 4 : W / 2 - 224, 0, fz, 220, FEET, 75, shade(wood, 0.8)));
  const len = z1 - HB, sh = TOP - 88 - FEET - 80;
  for (const sx of [-1, 1]) {
    const x = sx < 0 ? -W / 2 : W / 2 - RIM;
    out.push(
      board(sx < 0 ? -W / 2 + 8 : W / 2 - RIM, FEET, HB, RIM - 8, TOP - FEET, len, shade(wood, 0.86)),
      board(x, TOP - 88, HB, RIM, 88, len, shade(wood, 1.04)),
      board(x, FEET, HB, RIM, 80, len, shade(wood, 0.96)),
      board(x, FEET + 80, HB, RIM, sh, 73, tone(wood, 3 + sx)),
      board(x, FEET + 80, HB + len / 2 - 37, RIM, sh, 75, tone(wood, 5 + sx)),
      board(x, FEET + 80, z1 - 78, RIM, sh, 78, tone(wood, 7 + sx)),
    );
  }
  // the foot end: 3 rows of pyramid blocks on a dark ground inside a thin border, the apexes at the foot
  out.push(
    board(-W / 2, FEET, z1, W, TOP - FEET, 20, dark),
    board(-W / 2, FEET, z1, 19, TOP - FEET, FOOT - 4, wood), board(W / 2 - 19, FEET, z1, 19, TOP - FEET, FOOT - 4, wood),
    board(-W / 2 + 19, TOP - 25, z1, W - 38, 25, FOOT - 4, shade(wood, 1.05)), board(-W / 2 + 19, FEET, z1, W - 38, 12, FOOT - 4, shade(wood, 0.95)),
    ...pyramids(-W / 2 + 19, FEET + 12, W / 2 - 19, TOP - 25, Math.max(6, Math.round((W - 38) / 131)), 3, D - 24, 24, wood, 500),
    // the lid, closed, and its pull (a black loop at the foot edge)
    board(-W / 2 + RIM, LID - 18, HB, W - 2 * RIM, 18, len, PLY),
    tube([[-55, LID, z1 - 14], [-55, LID + 22, z1 - 14], [55, LID + 22, z1 - 14], [55, LID, z1 - 14]], 8, { color: c.look.leg, finish: c.look.legFinish }),
    ...dressing(c, -W / 2 + RIM, W / 2 - RIM, HB, z1, LID),
  );
  return out;
};

// ---------------------------------------------------------------- Oaklyn

/** the carved elephant, facing +x in a unit box (feet at v 0): body, four legs, the trunk curling back at its tip, a tail */
const ELEPHANT: P2[] = [
  // the arched back, the domed head, the trunk down to a curl (traced off the footboard's left panel)
  [0.05, 0.74], [0.12, 0.86], [0.22, 0.93], [0.36, 0.97], [0.5, 0.98], [0.62, 0.95], [0.7, 0.9], [0.77, 0.96], [0.86, 0.99],
  [0.94, 0.94], [0.99, 0.83], [1, 0.68], [0.99, 0.53], [0.98, 0.4], [0.97, 0.3], [0.96, 0.24], [0.94, 0.21], [0.9, 0.21],
  [0.88, 0.25], [0.9, 0.28], [0.91, 0.33], [0.9, 0.44], [0.87, 0.5], [0.84, 0.52],
  // tapering legs with wedges of the ground between them, the belly arched over the middle
  [0.82, 0.48], [0.83, 0.02], [0.73, 0.02], [0.7, 0.28], [0.67, 0.02], [0.58, 0.02], [0.56, 0.34], [0.48, 0.38], [0.4, 0.35],
  [0.38, 0.02], [0.29, 0.02], [0.26, 0.28], [0.23, 0.02], [0.13, 0.02], [0.11, 0.3], [0.08, 0.42],
  // the tail hanging off the rump
  [0.06, 0.47], [0.045, 0.28], [0.03, 0.24], [0.01, 0.29], [0.025, 0.5], [0.03, 0.62],
];
/** its ear, a flap behind the head */
const EAR: P2[] = [[0.76, 0.9], [0.86, 0.92], [0.92, 0.8], [0.9, 0.63], [0.84, 0.57], [0.78, 0.64], [0.75, 0.78]];

/**
 * One of Oaklyn's carved panels, set into a face at z (facing +z, the board's back at zb): a moulded border in two steps
 * (26 then 19 wide) down to a sunk dark field, and the elephant standing 10 mm out of it with its ear and saddle cloth
 * (a border round a darker, cross-hatched middle), facing the bed's centre (`facing`).
 */
function elephantPanel(x0: number, y0: number, x1: number, y1: number, z: number, zb: number, facing: 1 | -1, wood: string, i: number): Part[] {
  const B1 = 26, B2 = 19, fx0 = x0 + B1 + B2, fx1 = x1 - B1 - B2, fy0 = y0 + B1 + B2, fy1 = y1 - B1 - B2;
  // the figure fills the field as photographed (95% of its width, 88% of its height), kept from going squat on the king
  const ey = (fy1 - fy0) * 0.88, ex = Math.min((fx1 - fx0) * 0.95, ey * 1.15), mx = (fx0 + fx1) / 2, ey0 = fy0 + (fy1 - fy0 - ey) * 0.4;
  const map = (pts: P2[]) => pts.map(([u, v]) => [mx + facing * (u - 0.5) * ex, ey0 + v * ey] as P2);
  const body = shade(tone(wood, 60 + i), 1.06);
  return [
    board(x0, y0, zb, x1 - x0, y1 - y0, z - 18 - zb, shade(wood, 0.55)),
    cut(rect(x0, y0, x1, y1), z - 30, z - 4, shade(wood, 0.94), { holes: [rect(x0 + B1, y0 + B1, x1 - B1, y1 - B1)], bevel: 4 }),
    cut(rect(x0 + B1, y0 + B1, x1 - B1, y1 - B1), z - 30, z - 10, shade(wood, 0.78), { holes: [rect(fx0, fy0, fx1, fy1)], bevel: 3 }),
    cut(map(ELEPHANT), z - 26, z - 8, body, { bevel: 3 }),
    cut(map(EAR), z - 14, z - 6, shade(body, 0.84), { bevel: 2 }),
    cut(map(rect(0.3, 0.55, 0.62, 0.9)), z - 14, z - 6, shade(body, 0.82), { bevel: 2 }),
    cut(map(rect(0.34, 0.6, 0.58, 0.85)), z - 14, z - 5, shade(body, 0.66), { bevel: 1.5 }),
  ];
}

/** four carved panels side by side between a and b, stiles s wide between them, set into the face at z */
function elephantRow(a: number, b: number, y0: number, y1: number, s: number, z: number, zb: number, wood: string, seed: number): Part[] {
  const pw = (b - a - 3 * s) / 4, out: Part[] = [];
  for (let i = 0; i < 4; i++) {
    const px = a + i * (pw + s);
    out.push(...elephantPanel(px, y0, px + pw, y1, z, zb, i < 2 ? 1 : -1, wood, seed + i));
    if (i < 3) out.push(board(px + pw, y0, zb, s, y1 - y0, z - zb, wood));
  }
  return out;
}

/**
 * Oaklyn (store photos, queen 1702 x 2134 x 1041): the headboard's posts stand on the floor, four carved elephant
 * panels (about 323 x 350) under a moulded cornice that overhangs 40 a side and 35 forward, a plain board below them
 * down to the box; the footboard (469 high) the same, its four panels over a 64 mm bottom rail. Plain side rails
 * run between them, flush with the posts, 410 high, the plywood lid closed inside. The elephants face the centre.
 */
const oaklyn: BedDesignFn = (c) => {
  const { w: W, d: D, h: H } = c, wood = c.look.fabric;
  const OV = 40, HB = 55, HC = 35, FB = 50, FC = 35, FH = 469, RAIL = 25, TOP = 410, LID = 400;
  const x0 = -W / 2 + OV, x1 = W / 2 - OV, zf0 = D - FC - FB, zf1 = D - FC, hc = H - 52, pt = hc - 4, pb = pt - 350, fc = FH - 56;
  return [
    // headboard: posts, the plain board, a narrow top rail, the panels and stiles, the cornice
    board(x0, 0, 0, 87, hc, HB, wood), board(x1 - 87, 0, 0, 87, hc, HB, wood),
    board(x0 + 87, TOP - 60, 0, x1 - x0 - 174, pb - TOP + 60, HB, shade(wood, 0.96)),
    board(x0 + 87, pt, 0, x1 - x0 - 174, hc - pt, HB, wood),
    ...elephantRow(x0 + 87, x1 - 87, pb, pt, 59, HB, 0, wood, 0),
    moulding(cornice(0, HB, HB + HC, hc, H), -W / 2, W / 2, shade(wood, 1.04)),
    // footboard on the floor: posts, bottom rail, panels, its cornice overhanging the foot and a little inside
    board(x0, 0, zf0, 83, fc, FB, wood), board(x1 - 83, 0, zf0, 83, fc, FB, wood),
    board(x0 + 83, 0, zf0, x1 - x0 - 166, 64, FB, shade(wood, 0.96)),
    ...elephantRow(x0 + 83, x1 - 83, 64, fc, 54, zf1, zf0, wood, 20),
    moulding(cornice(zf0, zf1, D, fc, FH, zf0 - 10), -W / 2, W / 2, shade(wood, 1.04)),
    // side rails, nearly to the floor, and the closed lid
    board(x0, 18, HB, RAIL, TOP - 18, zf0 - HB, tone(wood, 1)), board(x1 - RAIL, 18, HB, RAIL, TOP - 18, zf0 - HB, tone(wood, 2)),
    board(x0 + RAIL, LID - 18, HB, x1 - x0 - 2 * RAIL, 18, zf0 - HB, PLY),
    ...dressing(c, x0 + RAIL, x1 - RAIL, HB, zf0, LID),
  ];
};

// ---------------------------------------------------------------- Lynora

/**
 * Lynora (store photos, king 1930 x 2083 x 1016, no storage): headboard and footboard are slabs standing on the floor,
 * which is all it stands on; each frames a panel of herringbone parquet (strips about 310 x 68, a groove apart). The
 * headboard's posts are 97 wide with a 22 mm top rail and a plain rail down to the platform; the footboard (470 high)
 * has posts of two strips (55 and 38) and a 26 mm top rail. Side rails 130 high run between them, their top a lip
 * 20 above the plywood platform at 365; the bed is open beneath.
 */
const lynora: BedDesignFn = (c) => {
  const { w: W, d: D, h: H } = c, wood = c.look.fabric, dark = shade(wood, 0.4);
  const T = 50, FH = 470, PLAT = 365, RB = 255, RT = 385, RAIL = 30, IN = 15, LS = 310, SW = 68, hp = 97, hb = PLAT + 110, fz = D - T;
  return [
    // headboard
    board(-W / 2, 0, 0, hp, H, T, wood), board(W / 2 - hp, 0, 0, hp, H, T, wood),
    board(-W / 2 + hp, H - 22, 0, W - 2 * hp, 22, T, shade(wood, 1.05)),
    board(-W / 2 + hp, 0, 0, W - 2 * hp, hb, T, shade(wood, 0.95)),
    board(-W / 2 + hp, hb, 0, W - 2 * hp, H - 22 - hb, T - 14, dark),
    ...herringbone(-W / 2 + hp, hb, W / 2 - hp, H - 22, T - 14, T - 3, LS, SW, wood),
    // footboard
    board(-W / 2, 0, fz, 55, FH, T, wood), board(W / 2 - 55, 0, fz, 55, FH, T, wood),
    board(-W / 2 + 55, 0, fz, 38, FH, T - 2, shade(wood, 0.9)), board(W / 2 - 93, 0, fz, 38, FH, T - 2, shade(wood, 0.9)),
    board(-W / 2 + 93, FH - 26, fz, W - 186, 26, T, shade(wood, 1.05)), board(-W / 2 + 93, 0, fz, W - 186, 10, T, wood),
    board(-W / 2 + 93, 10, fz, W - 186, FH - 36, T - 14, dark),
    ...herringbone(-W / 2 + 93, 10, W / 2 - 93, FH - 26, D - 14, D - 3, LS, SW, wood),
    // side rails and the platform
    board(-W / 2 + IN, RB, T, RAIL, RT - RB, D - 2 * T, tone(wood, 1)), board(W / 2 - IN - RAIL, RB, T, RAIL, RT - RB, D - 2 * T, tone(wood, 2)),
    board(-W / 2 + IN + RAIL, PLAT - 18, T, W - 2 * (IN + RAIL), 18, D - 2 * T, PLY),
    ...dressing(c, -W / 2 + IN + RAIL, W / 2 - IN - RAIL, T, fz, PLAT),
  ];
};

// ---------------------------------------------------------------- Engwood

/**
 * The Engwood box base the three share: 18 mm laminate boards, the foot panel across the sides' ends, a platform 20
 * under the rim, from z0 (the headboard's face) to the foot, bed_h high. The sides as photographed: Engwood 1's are
 * three drawer fronts under a 50 mm top rail and a finger groove, Engwood 2's a plain board under a seamed top rail,
 * Engwood 3's plain.
 */
function engwoodBase(c: BedCtx, z0: number, side: 'drawers' | 'rail' | 'plain'): Part[] {
  const { w: W, d: D } = c, wood = c.look.fabric, top = c.spec.bed_h ?? 350, T = 18, len = D - T - z0;
  const out: Part[] = [board(-W / 2, 0, D - T, W, top, T, wood)];
  for (const sx of [-1, 1]) {
    const x = sx < 0 ? -W / 2 : W / 2 - T, rail = side === 'drawers' ? 50 : 40;
    if (side === 'plain') { out.push(board(x, 0, z0, T, top, len, shade(wood, 0.97))); continue; }
    // the top rail, and the carcass behind (dark where it shows in the groove and between the fronts)
    out.push(board(x, top - rail, z0, T, rail, len, wood), board(sx < 0 ? x + 8 : x, 0, z0, T - 8, top - rail, len, shade(wood, 0.35)));
    if (side === 'rail') out.push(board(x, 0, z0, T, top - rail - 4, len, shade(wood, 0.97)));
    else for (const [a, b] of split(z0, D - T, 3, 4)) out.push(board(x, 10, a, T, top - rail - 32, b - a, wood));
  }
  return [...out, board(-W / 2 + T, top - 38, z0, W - 2 * T, 18, len, shade(wood, 0.8)), ...dressing(c, -W / 2 + T, W / 2 - T, z0, D - T, top - 20)];
}

/** Engwood 1: a plain laminate panel headboard, 40 thick, the full width, on the floor */
const engwood_1: BedDesignFn = (c) => [board(-c.w / 2, 0, 0, c.w, c.h, 40, c.look.fabric), ...engwoodBase(c, 40, 'drawers')];

/** Engwood 2: the panel headboard with its top corners rounded (radius about 4.6% of its width in the front photos,
 *  about 90), edges eased */
const engwood_2: BedDesignFn = (c) => [
  cut(rounded(rect(-c.w / 2, 0, c.w / 2, c.h), [0, 0, 90, 90]), 0, 40, c.look.fabric, { bevel: 3 }),
  ...engwoodBase(c, 40, 'rail'),
];

/**
 * Engwood 3: a bookcase headboard 220 deep (its depth is why the bed is longer), in 24 mm boards: end panels to the
 * floor, a back that rises 68 above the top shelf (26 lower over the left and middle, stepping up in a curve about 300
 * from the right-hand end), a row of three cubbies 124 high and a row 161 high under it, divided as photographed
 * (about a quarter and two fifths in from the left), and a plain front below them down to the floor, the box against it.
 * Heights from the front photos, scaled to the stated 1050.
 */
function bookcase(c: BedCtx, bk: number): Part[] {
  const { w: W, h: H } = c, wood = c.look.fabric, T = 24, BT = 12, xi0 = -W / 2 + T, xi1 = W / 2 - T, iw = xi1 - xi0;
  const s1 = H - 68, s2 = s1 - T - 124, s3 = s2 - T - 161, st = W / 2 - 352;
  const back: P2[] = [[xi0, 0], [xi1, 0], [xi1, H], [st + 57, H], [st + 30, H - 5], [st + 12, H - 14], [st, H - 26], [xi0, H - 26]];
  return [
    board(-W / 2, 0, 0, T, H, bk, wood), board(W / 2 - T, 0, 0, T, H, bk, wood),
    cut(back, 0, BT, shade(wood, 0.86)),
    ...[s1, s2, s3].map((y) => board(xi0, y - T, BT, iw, T, bk - BT, wood)),
    ...[0.238, 0.638].map((f) => board(xi0 + f * iw - T / 2, s3, BT, T, s1 - T - s3, bk - BT, shade(wood, 0.96))),
    board(xi0, 0, bk - T, iw, s3 - T, T, wood),
  ];
}
const engwood_3: BedDesignFn = (c) => [...bookcase(c, 220), ...engwoodBase(c, 220, 'plain')];

export const WOOD_BEDS: Record<string, BedDesignFn> = { ardenwood, oaklyn, lynora, engwood_1, engwood_2, engwood_3 };
