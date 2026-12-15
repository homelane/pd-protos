// Sofas from the HomeLane Store drawn to their photos (PD, 25 Oct 2026: "bring forward 3-5 diverse ones per category
// ... make sure that there is sufficient detail that's visible"). The store import had drawn every sofa as a few boxes
// (proxy.sofa@1); these are built the way the HomeLane sofas are (hlsofa/kit.ts): cushions that crown like filled foam,
// tufting, piping, leaning back cushions, turned, tapered or angled legs. Each design is a way a sofa is built, named
// by its build (PD, 21 Oct 2026: names by build, not product); a SKU offers its own. Built to the stated W x D x H; its
// colours are its own settings, read off its photo.

import { boxFrom, cylinder, measure, type FabricKind, type Part } from '../../ir.js';
import { block, piping, shade, split, taperedLeg, type Look } from '../hlsofa/kit.js';
import { extrudeY, slantLeg, under } from '../hlsofa/newRange.js';
import { choice, fitting, n, num, s, type GeneratorDef } from '../types.js';
import { FABRIC_KINDS, arc, band, colour, hex, mirrorX, withNormals, yawTo, type P2 } from './shared.js';

type Design = 'plush' | 'tailored' | 'modular' | 'recliner' | 'curved';
const DESIGNS: [Design, string][] = [
  ['plush', 'Plush: loose leaning back cushions, tufted box seats, pillow arms, low feet'],
  ['tailored', 'Tailored: tight split back with headrests, flared arms with a contrast band, angled metal legs'],
  ['modular', 'Modular, low: a chaise, flip-up headrests, lumbar cushions, floating arm pads, tapered wood legs'],
  ['recliner', 'Recliner: pillow-top arms, tufted back, roll headrest, footrest panel and lever'],
  ['curved', 'Curved: a back that sweeps round into a chaise, rounded ends, on a recessed plinth'],
];
const SIZE: Record<Design, { w: number; d: number; h: number }> = {
  plush: { w: 2000, d: 890, h: 860 }, tailored: { w: 1600, d: 860, h: 900 }, modular: { w: 2930, d: 1730, h: 820 },
  recliner: { w: 910, d: 910, h: 970 }, curved: { w: 2960, d: 2280, h: 790 },
};

interface Ctx { W: number; D: number; H: number; seats: number; pillows: number; look: Look; accent: Look; legs: Look }
const pillow = (cx: number, cy: number, cz: number, size: number, look: Look, lean: number, yaw = 0): Part => {
  const p = block(-size / 2, -size / 2, -size * 0.16, size, size, size * 0.32, look, { r: size * 0.14, crown: size * 0.09, rot: [-lean, yaw, 0] });
  return { ...p, at: [cx, cy, cz] };
};

/** loose back cushions leaning on a tight back, tufted box seats on a base band, round-topped pillow arms */
function plush({ W, D, H, seats, pillows, look, accent }: Ctx): Part[] {
  const P: Part[] = [], footH = 45, baseTop = Math.min(215, H * 0.25), seatTop = Math.min(450, H * 0.53), armW = Math.min(230, W * 0.12);
  const armTop = Math.min(H - 150, seatTop + 180), backT = Math.min(200, D * 0.24), x0 = -W / 2, x1 = W / 2, k = Math.max(1, seats);
  // the base band under the seats, between the arms
  P.push(block(x0 + armW - 20, footH, backT - 40, W - 2 * armW + 40, baseTop - footH, D - backT + 36, look, { r: 24, crown: 4 }));
  // the tight back the cushions lean on
  P.push(block(x0 + armW - 30, footH, 0, W - 2 * armW + 60, armTop + 60 - footH, backT, look, { r: 46, crown: 6 }));
  // pillow arms: full depth, every edge rounded over
  for (const side of [-1, 1]) P.push(block(side < 0 ? x0 : x1 - armW, footH, 0, armW, armTop - footH, D, look, { r: Math.min(100, armW * 0.46), crown: 10 }));
  // box seats, tufted across their tops
  for (const [a, b] of split(x0 + armW, x1 - armW, k, 8)) {
    const w = b - a, d = D - backT - 4, at: [number, number][] = [];
    for (const u of [-0.32, -0.11, 0.11, 0.32]) for (const v of [-0.12, 0.14]) at.push([u * w, v * d]);
    P.push(block(a, baseTop - 10, backT, w, seatTop - baseTop + 10, d, look, { r: 46, crown: 13, tufts: [{ face: 'top', at, depth: 12, radius: 22 }] }));
    // the seat's welt along its front top edge
    P.push(piping([[a + 40, seatTop - 30, D - 10], [b - 40, seatTop - 30, D - 10]], look, 8));
  }
  // loose back cushions leaning back on the tight back
  for (const [a, b] of split(x0 + armW - 10, x1 - armW + 10, k, 6)) {
    P.push(under(block(a, seatTop - 40, backT - 190, b - a, H - seatTop + 40, 240, look, { r: 80, crown: 24, rot: [-11, 0, 0] }), H));
  }
  // low dark block feet set in under the base
  for (const sx of [-1, 1]) for (const z of [70, D - 70]) P.push(boxFrom(sx * (W / 2 - 90) - 22, 0, z - 22, 44, footH, 44, { color: shade(look.leg, 1), finish: 'satin', radius: 6 }));
  for (let i = 0; i < pillows; i++) P.push(pillow(x1 - armW - 260 - i * 380, seatTop + 200, backT + 110, 440, i % 2 ? look : accent, 16));
  return P;
}

/** a tight back split into seats with headrests, a long seat stitched per seat, flared arms with a contrast band down
 *  their front, slim black legs angled out at the corners */
function tailored({ W, D, H, seats, pillows, look, accent, legs }: Ctx): Part[] {
  const P: Part[] = [], legH = Math.min(140, H * 0.16), seatBot = legH + 120, seatTop = Math.min(450, H * 0.5), armW = Math.min(175, W * 0.12);
  const armTop = Math.min(H - 180, seatTop + 190), backT = Math.min(210, D * 0.25), x0 = -W / 2, x1 = W / 2, k = Math.max(1, seats);
  // the frame band the seat sits on
  P.push(block(x0 + 18, legH, 20, W - 36, seatBot - legH, D - 34, look, { r: 18, crown: 3 }));
  // the shell of the back between the arms
  P.push(block(x0 + armW - 30, seatBot - 20, 0, W - 2 * armW + 60, H - 140 - seatBot, 130, look, { r: 40, crown: 5 }));
  // flared arms: the outer face leans out toward the top, the top rounded over; a contrast band down the front
  for (const side of [-1, 1] as const) {
    const xo = side * (W / 2), xi = side * (W / 2 - armW), flare = side * 28;
    const pts: P2[] = [[xi, legH + 20], [xo - flare, legH + 20], [xo - flare * 0.4, (legH + armTop) / 2], [xo, armTop - 30], [xo - side * 20, armTop], [xi + side * 10, armTop], [xi, armTop - 25]];
    const outline = side > 0 ? pts : pts.slice().reverse();
    P.push(profiledZ(outline, 70, D, look, 26));
    // the band: across the top of the arm's front and down its outer front edge
    const z = D + 1, t = 7, bandW = 62;
    P.push(boxFrom(Math.min(xi, xo) + 6, armTop - 92, z - t, Math.abs(xo - xi) - 8, 82, t, { color: accent.fabric, finish: 'fabric', fabric: accent.kind, radius: 3 }));
    P.push(boxFrom(side > 0 ? xo - bandW - 4 : xo + 4, legH + 60, z - t, bandW, armTop - 92 - legH - 60, t, { color: accent.fabric, finish: 'fabric', fabric: accent.kind, radius: 3 }));
  }
  // the seat: one cushion per seat, a stitch line down the middle of each
  for (const [a, b] of split(x0 + armW, x1 - armW, k, 6)) {
    P.push(block(a, seatBot, backT, b - a, seatTop - seatBot, D - backT - 8, look, { r: 34, crown: 8 }));
    P.push(piping([[(a + b) / 2, seatTop + 3, backT + 40], [(a + b) / 2, seatTop + 3, D - 40], [(a + b) / 2, seatTop - 40, D - 6]], look, 6));
  }
  // the back per seat: a lower cushion and a headrest above it, a seam between, a slot stitched into the headrest
  for (const [a, b] of split(x0 + armW - 6, x1 - armW + 6, k, 8)) {
    const mid = H - 230;
    P.push(under(block(a, seatTop - 30, 110, b - a, mid - seatTop + 40, 190, look, { r: 46, crown: 12, rot: [-9, 0, 0] }), mid + 20));
    P.push(under(block(a + 6, mid, 80, b - a - 12, H - mid, 180, look, { r: 54, crown: 12, rot: [-6, 0, 0] }), H));
    P.push(piping([[a + 60, mid + 70, 262], [b - 60, mid + 70, 262]], look, 9, shade(look.fabric, 0.62)));
  }
  // slim legs angled out at the corners
  for (const sx of [-1, 1]) for (const front of [false, true]) P.push(slantLeg(sx * (W / 2 - 120), front ? D - 120 : 110, legH, sx * 34, (front ? 1 : -1) * 30, 30, 16, legs));
  // scatter cushions against an arm: the seat's own fabric, then the contrast, a dark stripe across it
  for (let i = 0; i < pillows; i++) {
    const cx = x1 - armW - 230 - i * 150, c = i % 2 ? accent : look;
    P.push(pillow(cx, seatTop + 200 - i * 40, backT + 90 + i * 60, 400 - i * 30, c, 18));
    if (i % 2) P.push({ ...boxFrom(-14, -150, -40, 28, 300, 80, { color: '#1e1f22', finish: 'fabric', fabric: accent.kind }), at: [cx - 60, seatTop + 160, backT + 160], rot: [-18, 0, 0] });
  }
  return P;
}

/** a front-view outline (x, y) cut through from z0 to z1, its edges rounded over */
function profiledZ(outline: P2[], z0: number, z1: number, look: Look, bevel: number): Part {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  return { id: `pz-${Math.round(cx)}-${Math.round(cy)}`, shape: 'extrude', size: [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), z1 - z0],
    at: [cx, cy, (z0 + z1) / 2], profile: { outer: outline.map(([x, y]) => [x - cx, y - cy] as [number, number]) }, axis: 'z',
    bevel: Math.min(bevel, (z1 - z0) / 2 - 1), color: look.fabric, finish: 'fabric', fabric: look.kind };
}

/** a low modular sofa with a chaise on the left: button-tufted seats, back units whose headrests flip up, lumbar
 *  cushions, flat arm pads that float over the ends, tapered wood legs */
function modular({ W, D, H, seats, pillows, look, accent, legs }: Ctx): Part[] {
  const P: Part[] = [], legH = Math.min(120, H * 0.15), seatTop = Math.min(440, H * 0.55), Dm = Math.min(1020, D * 0.62, D), cw = Math.min(980, W * 0.34);
  const x0 = -W / 2, x1 = W / 2, padW = Math.min(240, W * 0.08), k = Math.max(1, seats), backT = 230;
  const btn = (w: number, d: number): [number, number][] => [[-w * 0.25, -d * 0.05], [w * 0.25, -d * 0.05], [0, d * 0.2]];
  // the chaise: deep and long, tufted
  P.push(block(x0, legH, 0, cw, seatTop - legH, D, look, { r: 46, crown: 10, tufts: [{ face: 'top', at: [[-cw * 0.22, -D * 0.1], [cw * 0.22, -D * 0.1], [0, D * 0.12], [-cw * 0.22, D * 0.3], [cw * 0.22, D * 0.3]], depth: 11, radius: 20 }] }));
  // the seats beside it
  for (const [a, b] of split(x0 + cw + 6, x1 - 30, k, 6)) P.push(block(a, legH, 0, b - a, seatTop - legH, Dm, look, { r: 44, crown: 9, tufts: [{ face: 'top', at: btn(b - a, Dm), depth: 11, radius: 20 }] }));
  // the low tight back the units stand on, behind the seats
  P.push(block(x0 + cw * 0.45, seatTop - 40, 0, W - cw * 0.45 - padW + 20, 160, 140, look, { r: 40, crown: 4 }));
  // back units: a cushion, its headrest above flipped up a little, a seam between; a lumbar cushion in front
  for (const [a, b] of split(x0 + cw * 0.45, x1 - padW, k, 10)) {
    const mid = seatTop + Math.min(220, (H - seatTop) * 0.55);
    P.push(under(block(a, seatTop - 20, 30, b - a, mid - seatTop + 30, backT, look, { r: 50, crown: 12, rot: [-7, 0, 0] }), mid + 10));
    P.push(under(block(a + 10, mid, 40, b - a - 20, H - mid, backT - 40, look, { r: 46, crown: 10, rot: [7, 0, 0] }), H));
    P.push(piping([[a + 40, mid + 8, backT + 22], [b - 40, mid + 8, backT + 22]], look, 9, shade(look.fabric, 0.7)));
    P.push(under(block(a + (b - a) * 0.12, seatTop - 10, backT + 30, (b - a) * 0.76, 190, 120, look, { r: 50, crown: 14, rot: [-14, 0, 0] }), seatTop + 200));
  }
  // flat arm pads floating over each end of the back line
  for (const [xa, z0, z1] of [[x1 - padW, 40, Dm - 50], [x0 + 10, 40, Math.min(D, Dm) - 120]] as [number, number, number][]) {
    P.push(block(xa, seatTop + 100, z0, padW, 105, z1 - z0, look, { r: 40, crown: 6 }));
    P.push(boxFrom(xa + padW / 2 - 20, seatTop - 10, z0 + 60, 40, 112, 40, { color: shade(look.fabric, 0.55), finish: 'satin' }));
  }
  // tapered wood legs under the chaise and the seats
  const legAt: [number, number][] = [[x0 + 90, 90], [x0 + 90, D - 90], [x0 + cw - 90, D - 90], [x1 - 100, 90], [x1 - 100, Dm - 90], [(x0 + cw + x1) / 2, Dm - 90]];
  for (const [x, z] of legAt) P.push(taperedLeg(x, z, legH, 48, 30, legs));
  for (let i = 0; i < pillows; i++) P.push(pillow(x1 - padW - 320 - i * 420, seatTop + 230, backT + 70, 420, i % 2 ? look : accent, 14));
  return P;
}

/** a recliner: a back shell with wings, a tufted back cushion and a roll headrest, pillow-top arms over the frame, a
 *  seat cushion over the footrest panel, the release lever and the mechanism's bar under the front */
function recliner({ W, D, H, look, legs }: Ctx): Part[] {
  const P: Part[] = [], base = 55, armW = Math.min(220, W * 0.24), seatBot = Math.min(400, H * 0.42), seatTop = seatBot + 120;
  const x0 = -W / 2, x1 = W / 2, front = D - 25, inner = W - 2 * armW;
  // the footrest panel and the frame under the seat
  P.push(block(x0 + armW - 20, base, 120, inner + 40, seatBot - base, front - 120, look, { r: 30, crown: 5 }));
  P.push(piping([[x0 + armW, seatBot - 8, front + 1], [x1 - armW, seatBot - 8, front + 1]], look, 8, shade(look.fabric, 0.7)));
  // the back shell: wings either side up past the arms, rounded over
  P.push(block(x0 + 25, base, 0, W - 50, Math.min(H - 80, 880) - base, 210, look, { r: 70, crown: 8 }));
  // arms: the frame, a pillow top lying along it, overhanging the front
  for (const side of [-1, 1]) {
    const xa = side < 0 ? x0 : x1 - armW;
    P.push(block(xa, base, 60, armW, seatTop - base, D - 60, look, { r: 46, crown: 6 }));
    P.push(block(xa - 6, seatTop - 30, 170, armW + 12, 165, D - 170 + 18, look, { r: 76, crown: 18 }));
  }
  // the seat cushion
  P.push(block(x0 + armW, seatBot, 250, inner, seatTop - seatBot + 10, front - 250, look, { r: 44, crown: 14 }));
  // the back cushion, tufted, and the roll headrest above it
  const bw = inner + 40;
  P.push(under(block(x0 + armW - 20, seatTop - 20, 160, bw, 300, 220, look, { r: 70, crown: 20, rot: [-11, 0, 0],
    tufts: [{ face: 'front', at: [[-bw * 0.18, -40], [bw * 0.18, -40], [-bw * 0.18, 60], [bw * 0.18, 60], [0, 10]], depth: 14, radius: 22 }] }), seatTop + 300));
  P.push(under(block(x0 + armW - 30, seatTop + 250, 110, bw + 20, H - seatTop - 250, 250, look, { r: 95, crown: 30, rot: [-9, 0, 0] }), H));
  // the release lever on the right arm, the mechanism's bar under the front
  P.push(boxFrom(x1 + 1, seatBot - 120, D * 0.55, 18, 70, 46, { color: '#2a2724', finish: 'satin', radius: 8 }));
  P.push(cylinder(14, inner - 40, [0, 40, front - 40], { axis: 'x', color: legs.leg, finish: 'metal' }));
  for (const sx of [-1, 1]) P.push(boxFrom(sx * (W / 2 - 80) - 20, 0, 60, 40, base, D - 120, { color: '#26272b', finish: 'satin' }));
  return P;
}

/** a curved sofa: its back sweeps from the right end round into a chaise on the left, rounded at both ends, the seat
 *  and back in modules with seams between, scatter cushions along the back, on a recessed plinth */
function curved({ W, D, H, seats, pillows, look, accent }: Ctx): Part[] {
  const P: Part[] = [], plinth = Math.min(110, H * 0.14), seatTop = Math.min(430, H * 0.55), bt = Math.min(250, D * 0.12), sd = Math.min(820, D * 0.38, W * 0.3);
  const R = Math.min(720, W * 0.25, D * 0.32), capR = (bt + sd) / 2, x0 = -W / 2;
  const zBackEnd = R + (D - R) * 0.32, seatEnd = Math.max(zBackEnd + 10, D - (sd + bt * 0.5) / 2);
  // the back's outer face: along the wall from the right end, round the corner, forward along the left side
  const straight = (a: P2, b: P2, k: number): P2[] => Array.from({ length: k }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k] as P2);
  const backPts: P2[] = [...straight([W / 2 - capR, 0], [x0 + R, 0], 10), ...arc(x0 + R, R, R, 270, 180, 12), ...straight([x0, R], [x0, zBackEnd], 4).slice(1), [x0, zBackEnd]];
  const seatPts: P2[] = [...backPts.slice(0, -1), ...straight([x0, zBackEnd], [x0, seatEnd], 4), [x0, seatEnd]];
  const back = withNormals(backPts), seat = withNormals(seatPts);
  const capped = (line: { p: P2; n: P2 }[], o0: number, o1: number): P2[] => {
    const ring = band(line, o0, o1), half = (o1 - o0) / 2, mid = (o0 + o1) / 2;
    const end = (q: { p: P2; n: P2 }, t: P2, from: number, to: number) => Array.from({ length: 9 }, (_, i) => {
      const a = ((from + ((to - from) * (i + 1)) / 10) * Math.PI) / 180;
      return [q.p[0] + q.n[0] * mid + half * (Math.cos(a) * q.n[0] + Math.sin(a) * t[0]), q.p[1] + q.n[1] * mid + half * (Math.cos(a) * q.n[1] + Math.sin(a) * t[1])] as P2;
    });
    const L = line.length, tEnd: P2 = [line[L - 1].p[0] - line[L - 2].p[0], line[L - 1].p[1] - line[L - 2].p[1]], tl = Math.hypot(...tEnd);
    const tStart: P2 = [line[0].p[0] - line[1].p[0], line[0].p[1] - line[1].p[1]], sl = Math.hypot(...tStart);
    return [...ring.slice(0, L), ...end(line[L - 1], [tEnd[0] / tl, tEnd[1] / tl], 180, 0), ...ring.slice(L), ...end(line[0], [tStart[0] / sl, tStart[1] / sl], 0, 180)];
  };
  // the recessed plinth, dark, under the seat
  P.push(extrudeY(capped(seat, bt * 0.3, bt + sd - 60), 0, plinth + 20, { ...look, fabric: shade(look.fabric, 0.42) }, 10));
  // the seat and the back, each one piece cut to the sweep, every edge rounded over
  P.push(extrudeY(capped(seat, bt * 0.45, bt + sd), plinth, seatTop, look, 55));
  P.push(extrudeY(capped(back, 0, bt), plinth, H, look, bt / 2 - 3));
  // seams between the modules, across the seat and up the back's face
  const lens = seatPts.map((p, i) => (i ? Math.hypot(p[0] - seatPts[i - 1][0], p[1] - seatPts[i - 1][1]) : 0));
  const total = lens.reduce((a, b) => a + b, 0), k = Math.max(1, seats), dark = shade(look.fabric, 0.62);
  const along = (t: number) => { let acc = 0; for (let i = 1; i < seatPts.length; i++) { if (acc + lens[i] >= t) return seat[i]; acc += lens[i]; } return seat[seat.length - 1]; };
  for (let i = 1; i < k; i++) {
    const q = along((total * i) / k), on = (o: number, y: number): [number, number, number] => [q.p[0] + q.n[0] * o, y, q.p[1] + q.n[1] * o];
    P.push(piping([on(bt + 4, H - 60), on(bt + 4, seatTop + 4), on(bt + 60, seatTop + 3), on(bt + sd - 60, seatTop + 3), on(bt + sd + 2, seatTop - 40)], look, 8, dark));
  }
  // scatter cushions along the back, alternating the contrast and the seat's own colour
  for (let i = 0; i < pillows; i++) {
    const q = along((total * (i + 0.6)) / (pillows + 0.6) * 0.82);
    P.push(under(pillow(q.p[0] + q.n[0] * (bt + 80), seatTop + 200, q.p[1] + q.n[1] * (bt + 80), 400, i % 2 ? { ...look, fabric: shade(accent.fabric, 0.9) } : accent, 14, yawTo(q.n)), H));
  }
  return P;
}

const BUILD: Record<Design, (c: Ctx) => Part[]> = { plush, tailored, modular, recliner, curved };

export const storeSofa: GeneratorDef = {
  key: 'furniture.storeSofa@1',
  label: 'Sofa, modelled to its photo',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: SIZE.plush,
  description: 'A sofa from the HomeLane Store drawn to its photo: crowned cushions, tufting and piping, leaning back cushions, its arms and legs as they are; plush, tailored, modular with a chaise, recliner or curved. Built to the stated size, in its own colours.',
  params: [
    choice('design', 'Built as', 'plush', DESIGNS),
    num('seats', 'Seats (cushions or modules)', 3, 1, 6, 1, 'count'),
    choice('chaise', 'Chaise on (modular and curved)', 'left', [['left', 'The left'], ['right', 'The right']]),
    choice('fabric_kind', 'Upholstery', 'chenille', FABRIC_KINDS),
    colour('fabric', 'Upholstery colour (hex, from its photo)', '#c9bfb1'),
    colour('accent', 'Contrast and cushions colour (hex)', '#b5643a'),
    colour('legs', 'Legs colour (hex)', '#26272b'),
    num('pillows', 'Scatter cushions', 0, 0, 6, 1, 'count'),
  ],
  slots: [],
  mountFor: () => 'floor',
  build(ctx) {
    const d = (s(ctx.params.design, 'plush') as Design) in BUILD ? (s(ctx.params.design, 'plush') as Design) : 'plush', def = SIZE[d];
    const W = ctx.dims.w || def.w, D = ctx.dims.d || def.d, H = ctx.dims.h || def.h;
    const kind = s(ctx.params.fabric_kind, 'chenille') as FabricKind;
    const legHex = hex(ctx.params.legs, '#26272b'), metal = d === 'tailored' || d === 'recliner';
    const look: Look = { fabric: hex(ctx.params.fabric, '#c9bfb1'), kind, leg: legHex, legFinish: metal ? 'metal' : 'satin' };
    const accent: Look = { ...look, fabric: hex(ctx.params.accent, '#b5643a'), kind: d === 'curved' ? 'linen' : kind };
    const legs: Look = { ...look, leg: legHex, legFinish: metal ? 'metal' : 'satin' };
    const c: Ctx = { W, D, H, seats: Math.max(1, Math.round(n(ctx.params.seats, 3))), pillows: Math.max(0, Math.round(n(ctx.params.pillows, 0))), look, accent, legs };
    let parts = BUILD[d](c);
    if ((d === 'modular' || d === 'curved') && s(ctx.params.chaise, 'left') === 'right') parts = mirrorX(parts);
    const kept = fitting(parts);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1, seats: c.seats },
      notes: [`${DESIGNS.find(([k]) => k === d)![1]}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm from its photo.`, 'Bought, not manufactured: no cut list.'] };
  },
};

