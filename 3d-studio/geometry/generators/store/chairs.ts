// Chairs from the HomeLane Store drawn to their photos (PD, 25 Oct 2026: "bring forward 3-5 diverse ones per category
// ... sufficient detail that's visible"): accent and lounge chairs, a rocker, a dining chair, and office chairs on their
// five-star bases. The store import had drawn them as a seat, a back and four sticks (proxy.chair@1). Built to the
// stated W x D x H in their own colours (hex settings read off the photo).

import { boxFrom, cylinder, extrude, measure, tube, type FabricKind, type Part, type PartFinish } from '../../ir.js';
import { block, piping, shade, type Look } from '../hlsofa/kit.js';
import { slantLeg, under } from '../hlsofa/newRange.js';
import { choice, fitting, s, type GeneratorDef } from '../types.js';
import { FABRIC_KINDS, arc, colour, hex, roundRect, type P2 } from './shared.js';

type Design = 'barrel_shell' | 'lounge_frame' | 'rocker' | 'dining_cutout' | 'pod' | 'office_mesh' | 'gaming' | 'executive';
const DESIGNS: [Design, string][] = [
  ['barrel_shell', 'Barrel chair: an upholstered barrel inside a wooden shell, arched at its feet'],
  ['lounge_frame', 'Lounge chair: upholstered body and reclined back cushion in a wooden frame with plank arms'],
  ['rocker', 'Rocking chair: solid wood side frames on curved runners, padded seat'],
  ['dining_cutout', 'Dining chair: tapered wood legs and back posts, a cut-out back panel, padded seat'],
  ['pod', 'Pod chair: a tall rounded back and low arms in one shell, round seat, lumbar cushion, slim splayed legs'],
  ['office_mesh', 'Office chair, mesh back: ribbed mesh in a frame, loop arms, gas lift, five-star base on castors'],
  ['gaming', 'Gaming chair: racing back with bolsters and wings, headrest and lumbar cushions, padded arms, five-star base'],
  ['executive', 'Executive office chair: a high tapering back in one smooth shell, floating arm pads, five-star base'],
];
const SIZE: Record<Design, { w: number; d: number; h: number }> = {
  barrel_shell: { w: 813, d: 762, h: 711 }, lounge_frame: { w: 700, d: 850, h: 900 }, rocker: { w: 545, d: 775, h: 785 }, dining_cutout: { w: 450, d: 480, h: 915 },
  pod: { w: 686, d: 711, h: 914 }, office_mesh: { w: 660, d: 660, h: 1040 }, gaming: { w: 730, d: 730, h: 1320 }, executive: { w: 670, d: 650, h: 1240 },
};

interface Ctx { W: number; D: number; H: number; look: Look; frame: { color: string; finish: PartFinish; wood: boolean }; accent: string }
const mat = (f: Ctx['frame']): Partial<Part> => ({ color: f.color, finish: f.finish, ...(f.wood ? { fabric: 'wood' as FabricKind } : {}) });

/** a slab cut to a plan outline (x, z) between two heights, its edges rounded over `bevel` */
function slab(outline: P2[], y0: number, y1: number, o: Partial<Part>, bevel = 0): Part {
  const xs = outline.map((p) => p[0]), zs = outline.map((p) => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  return extrude({ outer: outline.map(([x, z]) => [x - cx, z - cz] as [number, number]) }, [Math.max(...xs) - Math.min(...xs), y1 - y0, Math.max(...zs) - Math.min(...zs)], [cx, (y0 + y1) / 2, cz],
    { ...o, axis: 'y', ...(bevel > 0 ? { bevel: Math.min(bevel, (y1 - y0) / 2 - 1) } : {}) });
}
/** a side-on beam (seen from the side) from (y0, z0) to (y1, z1), w across x at x, t thick */
function beamYZ(x: number, y0: number, z0: number, y1: number, z1: number, w: number, t: number, o: Partial<Part>): Part {
  const L = Math.hypot(y1 - y0, z1 - z0), a = (Math.atan2(z1 - z0, y1 - y0) * 180) / Math.PI;
  return { ...boxFrom(-w / 2, -L / 2, -t / 2, w, L, t, { ...o, radius: Math.min(4, w / 4, t / 4) }), at: [x, (y0 + y1) / 2, (z0 + z1) / 2], rot: [a, 0, 0] };
}
/** a band in plan between two radii round (cx, cz), from angle a0 to a1 (degrees: 0 along +x, 90 toward the room) */
function ringBand(cx: number, cz: number, r0: number, r1: number, a0: number, a1: number, n = 18): P2[] {
  return [...arc(cx, cz, r1, a0, a1, n), ...arc(cx, cz, r0, a1, a0, n)];
}
/** a five-star office base: hub, gas lift up to `liftTop`, spokes and castors */
function starBase(P: Part[], cz: number, r: number, liftTop: number, base: string, chrome: boolean) {
  const fin: PartFinish = chrome ? 'metal' : 'satin';
  P.push(cylinder(58, 60, [0, 105, cz], { color: base, finish: fin }));
  P.push(cylinder(46, Math.max(10, liftTop - 135), [0, 135 + Math.max(10, liftTop - 135) / 2, cz], { color: '#2a2b2e', finish: 'metal' }));
  P.push(cylinder(30, 60, [0, liftTop - 10, cz], { color: '#b9bcc0', finish: 'metal' }));
  for (let i = 0; i < 5; i++) {
    const a = ((90 + i * 72) * Math.PI) / 180, ex = Math.cos(a) * r, ez = cz + Math.sin(a) * r;
    P.push(tube([[0, 110, cz], [Math.cos(a) * r * 0.55, 100, cz + Math.sin(a) * r * 0.55], [ex, 82, ez]], 30, { color: base, finish: fin }));
    P.push(boxFrom(ex - 14, 52, ez - 14, 28, 30, 28, { color: '#1c1d20', finish: 'satin', radius: 6 }));
    P.push(cylinder(52, 24, [ex, 26, ez + 8], { axis: 'x', color: '#111214', finish: 'satin' }));
  }
}

function barrelShell({ W, D, H, look, frame }: Ctx): Part[] {
  const P: Part[] = [], R = Math.min(W / 2, D * 0.62), cz = R, seatTop = Math.min(440, H * 0.62), t = 22, wood = mat(frame), up = { color: look.fabric, finish: 'fabric' as PartFinish, fabric: look.kind };
  // the wooden shell round the back and sides, open at the front; it stands on feet at the back and at each front end,
  // arched open between them
  const outer = (a0: number, a1: number) => ringBand(0, cz, R - t, R, a0, a1, 24);
  P.push(slab(outer(160, 380), 150, H, wood, 3));
  for (const [a0, a1] of [[160, 188], [352, 380], [252, 288]]) P.push(slab(outer(a0, a1), 0, 152, wood, 3));
  // the upholstered barrel inside it, its top rolled over
  P.push(slab(ringBand(0, cz, R - t - 125, R - t - 2, 162, 378, 24), seatTop - 80, H - 8, up, 46));
  // the seat: round at the back, straight across the front, crowned; the dark platform under it
  const rs = R - t - 60, seatOut: P2[] = [...arc(0, cz, rs, 180, 360, 18), [rs, D - 20], [-rs, D - 20]];
  P.push(slab(seatOut, 250, seatTop, up, 40));
  P.push(slab([...arc(0, cz, rs - 20, 180, 360, 18), [rs - 20, D - 60], [-(rs - 20), D - 60]], 150, 252, { color: shade(look.fabric, 0.55), finish: 'satin' }));
  return P;
}

function loungeFrame({ W, D, H, look, frame }: Ctx): Part[] {
  const P: Part[] = [], wood = mat(frame), side = 55, armY = Math.min(620, H * 0.68), seatBot = 230, seatTop = Math.min(470, H * 0.52);
  const x0 = -W / 2, inner = W - 2 * side - 30;
  // side frames: a plank arm over a front and a back leg, both raked
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - side / 2);
    P.push(beamYZ(x, 0, D - 120, armY, D - 60, side * 0.8, 42, wood));
    P.push(beamYZ(x, 0, 40, armY, 110, side * 0.8, 42, wood));
    P.push(boxFrom(x - side / 2, armY, 30, side, 30, D - 20, { ...wood, radius: 6 }));
    P.push(beamYZ(x, seatBot - 40, 70, seatBot - 40, D - 110, side * 0.7, 36, wood));
  }
  // the upholstered body between the frames, the seat cushion on it, the reclined back cushion and a lumbar cushion
  P.push(block(x0 + side + 15, seatBot - 40, 90, inner, seatTop - seatBot - 40 + 40, D - 150, look, { r: 26, crown: 4 }));
  P.push(block(x0 + side + 15, seatTop - 70, 210, inner, 100, D - 250, look, { r: 36, crown: 12 }));
  P.push(under(block(x0 + side + 15, seatTop - 60, 60, inner, H - seatTop + 60, 170, look, { r: 46, crown: 14, rot: [-14, 0, 0] }), H));
  P.push(under(block(x0 + side + 60, seatTop + 20, 200, inner - 90, 200, 110, look, { r: 46, crown: 16, rot: [-16, 0, 0] }), seatTop + 240));
  return P;
}

function rocker({ W, D, H, look, frame }: Ctx): Part[] {
  const P: Part[] = [], wood = mat(frame), side = 42, seatY = Math.min(440, H * 0.56), rockR = D * 1.25;
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - side / 2);
    // the runner: an arc of solid wood under the frame, its ends lifting
    const outer = Array.from({ length: 17 }, (_, i) => { const z = (D * i) / 16, dz = z - D * 0.48; return [z, rockR - Math.sqrt(rockR * rockR - dz * dz)] as P2; });
    const ring: P2[] = [...outer, ...outer.slice().reverse().map(([z, y]) => [z, y + 40] as P2)];
    const zs = ring.map((p) => p[0]), ys = ring.map((p) => p[1]), cz = (Math.min(...zs) + Math.max(...zs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    P.push(extrude({ outer: ring.map(([z, y]) => [z - cz, y - cy] as [number, number]) }, [side, Math.max(...ys) - Math.min(...ys), D], [x, cy, cz], { ...wood, axis: 'x', bevel: 6 }));
    // front post, back post raked back, the top rail forward from it, and the diagonal from the rail to the seat front
    P.push(beamYZ(x, 30, D * 0.78, seatY, D * 0.74, side, 46, wood));
    P.push(beamYZ(x, 30, D * 0.22, H - 20, 30, side, 46, wood));
    P.push(beamYZ(x, H - 40, 20, H - 20, D * 0.92, side, 44, wood));
    P.push(beamYZ(x, H - 40, D * 0.9, seatY + 10, D * 0.72, side, 44, wood));
    P.push(beamYZ(x, seatY - 30, D * 0.2, seatY - 30, D * 0.8, side, 50, wood));
  }
  // rails across, the seat board and its pad, a back board between the back posts
  for (const [y, z] of [[seatY - 30, D * 0.22], [seatY - 30, D * 0.78], [120, D * 0.5]] as [number, number][]) P.push(cylinder(36, W - 2 * side, [0, y, z], { axis: 'x', ...wood }));
  P.push(boxFrom(-W / 2 + side, seatY - 18, D * 0.2, W - 2 * side, 18, D * 0.6, { ...wood }));
  P.push(block(-W / 2 + side + 6, seatY, D * 0.22, W - 2 * side - 12, 55, D * 0.56, look, { r: 22, crown: 8 }));
  P.push(beamYZ(0, seatY + 120, D * 0.17, H - 70, 60, W - 2 * side, 22, wood));
  return P;
}

function diningCutout({ W, D, H, look, frame }: Ctx): Part[] {
  const P: Part[] = [], wood = mat(frame), seatY = Math.min(470, H * 0.5), leg = 40, rake = 30;
  const x0 = -W / 2;
  // front legs, tapered square; back legs running up into the back posts, raked
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - leg / 2 - 10);
    P.push(beamYZ(x, 0, D - 40, seatY - 20, D - 34, leg, leg, wood));
    P.push(beamYZ(x, 0, 50, seatY, 36, leg, leg, wood));
    P.push(beamYZ(x, seatY, 36, H, 36 - rake, leg, leg * 0.9, wood));
  }
  // the seat's apron and the padded seat dropped into it
  P.push(boxFrom(x0 + 14, seatY - 85, 30, W - 28, 70, D - 50, { ...wood }));
  P.push(block(x0 + 18, seatY - 20, 34, W - 36, 64, D - 44, look, { r: 18, crown: 8 }));
  // the back panel between the posts: a square window cut out of its upper left, a slot beside it
  const bw = W - 2 * (leg + 10), bh = H - seatY - 150, bx = -bw / 2, by = -bh / 2;
  const win: [number, number][] = [[bx + bw * 0.12, by + bh * 0.42], [bx + bw * 0.12, by + bh * 0.88], [bx + bw * 0.55, by + bh * 0.88], [bx + bw * 0.55, by + bh * 0.42]];
  const slot: [number, number][] = [[bx + bw * 0.66, by + bh * 0.14], [bx + bw * 0.66, by + bh * 0.62], [bx + bw * 0.74, by + bh * 0.62], [bx + bw * 0.74, by + bh * 0.14]];
  const panel = extrude({ outer: [[bx, by], [bx + bw, by], [bx + bw, by + bh], [bx, by + bh]], holes: [win, slot] }, [bw, bh, 22], [0, seatY + 110 + bh / 2, 36 - rake * 0.6], { ...wood, axis: 'z' });
  P.push({ ...panel, rot: [-(Math.atan2(rake, H - seatY) * 180) / Math.PI, 0, 0] });
  P.push(boxFrom(x0 + leg + 10, H - 70, 36 - rake - 12, W - 2 * (leg + 10), 60, 26, { ...wood }));
  return P;
}

function pod({ W, D, H, look, frame }: Ctx): Part[] {
  const P: Part[] = [], legH = Math.min(260, H * 0.29), R = W / 2, cz = R + 10, seatTop = Math.min(460, H * 0.5), up = { color: look.fabric, finish: 'fabric' as PartFinish, fabric: look.kind };
  // the shell: a tall rounded back and low arms running forward round the seat, every edge rolled
  P.push(slab(ringBand(0, cz, R - 150, R, 205, 335, 18), legH, H, up, 70));
  P.push(slab(ringBand(0, cz, R - 135, R, 128, 212, 12), legH, H * 0.64, up, 60));
  P.push(slab(ringBand(0, cz, R - 135, R, 328, 412, 12), legH, H * 0.74, up, 60));
  // the round seat, thick and crowned, and its lumbar cushion
  const seatO: P2[] = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return [Math.cos(a) * (R - 110), cz + 40 + Math.sin(a) * (D - cz - 40)] as P2; });
  P.push(slab(seatO, legH - 10, seatTop, up, 60));
  P.push(under(block(-W * 0.27, seatTop + 30, cz - R + 150, W * 0.54, 190, 120, look, { r: 50, crown: 14, rot: [-14, 0, 0] }), seatTop + 260));
  // slim legs splayed out under it
  for (const [x, z, dx, dz] of [[-R * 0.55, cz - R * 0.45, -40, -40], [R * 0.55, cz - R * 0.45, 40, -40], [-R * 0.5, cz + R * 0.55, -40, 40], [R * 0.5, cz + R * 0.55, 40, 40]] as [number, number, number, number][])
    P.push(slantLeg(x, z, legH, dx, dz, 22, 14, { leg: frame.color, legFinish: 'metal' }));
  return P;
}

function officeMesh({ W, D, H, look, frame }: Ctx): Part[] {
  const P: Part[] = [], seatTop = Math.min(500, H * 0.47), dark = frame.color, cz = D / 2, x0 = -W / 2;
  starBase(P, cz, W / 2 - 30, seatTop - 90, dark, false);
  // the seat: a padded pan on its mechanism
  P.push(boxFrom(-110, seatTop - 115, cz - 120, 220, 40, 240, { color: '#202124', finish: 'satin', radius: 8 }));
  P.push(block(x0 + 90, seatTop - 80, 90, W - 180, 85, D - 150, look, { r: 36, crown: 12 }));
  // the back: a frame round ribbed mesh, held on a spine from under the seat
  const bw = W - 200, by0 = seatTop + 70, by1 = H - 10, bz = 70;
  P.push(beamYZ(0, seatTop - 70, cz - 60, by0 + 60, bz + 20, 60, 22, { color: dark, finish: 'satin' }));
  const loop: [number, number, number][] = [[-bw / 2 + 30, by0, bz + 6], [-bw / 2, (by0 + by1) / 2, bz - 6], [-bw / 2 + 25, by1, bz - 20], [bw / 2 - 25, by1, bz - 20], [bw / 2, (by0 + by1) / 2, bz - 6], [bw / 2 - 30, by0, bz + 6], [-bw / 2 + 30, by0, bz + 6]];
  P.push(tube(loop, 26, { color: dark, finish: 'satin' }));
  P.push({ ...boxFrom(-bw / 2 + 14, -(by1 - by0) / 2 + 12, -3, bw - 28, by1 - by0 - 24, 6, { color: shade(look.fabric, 1), finish: 'fabric', fabric: 'linen', opacity: 0.9 }), at: [0, (by0 + by1) / 2, bz - 6], rot: [-6, 0, 0] });
  for (let i = 1; i < 12; i++) { const y = by0 + ((by1 - by0) * i) / 12, w = bw - 40 - Math.abs(i - 6) * 6; P.push(tube([[-w / 2, y, bz - 4 - i * 2.2], [0, y, bz + 6 - i * 2.2], [w / 2, y, bz - 4 - i * 2.2]], 6, { color: '#3a3b3f', finish: 'satin' })); }
  // loop arms from under the seat up and forward
  for (const sx of [-1, 1]) P.push(tube([[sx * (W / 2 - 110), seatTop - 60, 150], [sx * (W / 2 - 40), seatTop + 60, 160], [sx * (W / 2 - 30), seatTop + 190, 260], [sx * (W / 2 - 30), seatTop + 210, D - 170], [sx * (W / 2 - 60), seatTop + 120, D - 110], [sx * (W / 2 - 110), seatTop - 60, D - 160]], 30, { color: dark, finish: 'satin' }));
  return P;
}

function gaming({ W, D, H, look, frame, accent }: Ctx): Part[] {
  const P: Part[] = [], seatTop = Math.min(520, H * 0.39), cz = D / 2, blk = { ...look, fabric: frame.color }, blue = { ...look, fabric: accent };
  starBase(P, cz, W / 2 - 20, seatTop - 110, '#1d1e21', false);
  P.push(boxFrom(-120, seatTop - 135, cz - 130, 240, 45, 260, { color: '#1a1b1e', finish: 'satin', radius: 8 }));
  // the seat: a blue centre between raised black bolsters
  const sw = W - 160;
  P.push(block(-sw / 2 + 70, seatTop - 90, 110, sw - 140, 90, D - 170, blue, { r: 26, crown: 10 }));
  for (const sx of [-1, 1]) P.push(block(sx > 0 ? sw / 2 - 80 : -sw / 2, seatTop - 100, 100, 80, 130, D - 150, blk, { r: 34, crown: 6 }));
  // the racing back, reclined a little: a blue centre panel, black bolsters, wings at the shoulders, the headrest
  const bh = H - seatTop - 20, back: Part[] = [];
  back.push(block(-sw / 2 + 80, 0, 0, sw - 160, bh - 70, 90, blue, { r: 30, crown: 10 }));
  for (const sx of [-1, 1]) {
    back.push(block(sx > 0 ? sw / 2 - 100 : -sw / 2, 0, -10, 100, bh * 0.62, 130, blk, { r: 40, crown: 8 }));
    back.push(block(sx > 0 ? sw / 2 - 120 : -sw / 2 + 20, bh * 0.66, -10, 100, bh * 0.34, 115, blk, { r: 40, crown: 8 }));
  }
  back.push(block(-sw / 2 + 60, bh * 0.6, -20, sw - 120, bh * 0.08, 110, blk, { r: 20, crown: 4 }));
  back.push(block(-130, bh - 230, 90, 260, 150, 90, blk, { r: 50, crown: 16 }));
  back.push(block(-150, 70, 90, 300, 180, 90, blk, { r: 50, crown: 16 }));
  const lean = 8 * (Math.PI / 180), bz = 100;
  for (const p of back) P.push({ ...p, at: [p.at[0], seatTop - 20 + p.at[1] * Math.cos(lean), bz + p.at[2] - p.at[1] * Math.sin(lean)], rot: [-8, 0, 0] });
  // padded arms on posts
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - 55);
    P.push(boxFrom(x - 18, seatTop - 90, cz - 10, 36, 300, 40, { color: '#1d1e21', finish: 'satin', radius: 6 }));
    P.push(block(x - 45, seatTop + 205, cz - 160, 90, 40, 300, blk, { r: 16, crown: 4 }));
  }
  return P;
}

function executive({ W, D, H, look, frame, accent }: Ctx): Part[] {
  const P: Part[] = [], seatTop = Math.min(490, H * 0.4), cz = D / 2, x0 = -W / 2;
  starBase(P, cz, W / 2 - 25, seatTop - 90, frame.color, false);
  P.push(boxFrom(-110, seatTop - 115, cz - 120, 220, 40, 240, { color: '#202124', finish: 'satin', radius: 8 }));
  P.push(block(x0 + 80, seatTop - 85, 100, W - 160, 90, D - 140, look, { r: 40, crown: 12 }));
  // the high back: one smooth shell tapering toward its top, curved, reclined a little
  const bw = W - 150, top = bw * 0.62, bh = H - seatTop + 40;
  const outline: [number, number][] = [[-bw / 2 + 30, -bh / 2], [bw / 2 - 30, -bh / 2], [bw / 2, -bh / 2 + 140], [bw / 2 - 10, 0], [top / 2, bh / 2 - 80], [top / 2 - 40, bh / 2], [-top / 2 + 40, bh / 2], [-top / 2, bh / 2 - 80], [-bw / 2 + 10, 0], [-bw / 2, -bh / 2 + 140]];
  P.push({ ...extrude({ outer: outline }, [bw, bh, 90], [0, seatTop - 40 + bh / 2, 90], { color: look.fabric, finish: 'fabric', fabric: look.kind, axis: 'z', bevel: 38 }), rot: [-9, 0, 0] });
  P.push(piping([[-top / 2 + 30, H - 160, 132], [top / 2 - 30, H - 160, 132]], look, 7, shade(look.fabric, 0.7)));
  // arm pads floating on slim brackets: a dark stem, a wood-faced pad
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - 40);
    P.push(tube([[sx * (W / 2 - 120), seatTop - 70, cz - 40], [x, seatTop - 40, cz - 20], [x, seatTop + 170, cz]], 22, { color: '#232427', finish: 'metal' }));
    P.push(boxFrom(x - 32, seatTop + 170, cz - 150, 64, 26, 270, { color: accent, finish: 'satin', fabric: 'wood', radius: 10 }));
  }
  return P;
}

const BUILD: Record<Design, (c: Ctx) => Part[]> = { barrel_shell: barrelShell, lounge_frame: loungeFrame, rocker, dining_cutout: diningCutout, pod, office_mesh: officeMesh, gaming, executive };

export const storeChair: GeneratorDef = {
  key: 'furniture.storeChair@1',
  label: 'Chair, modelled to its photo',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: SIZE.barrel_shell,
  description: 'A chair from the HomeLane Store drawn to its photo: a barrel or pod chair, a lounge chair in its wooden frame, a rocker, a dining chair, or an office chair on its five-star base. Built to the stated size, in its own colours.',
  params: [
    choice('design', 'Built as', 'barrel_shell', DESIGNS),
    choice('fabric_kind', 'Upholstery', 'linen', FABRIC_KINDS),
    colour('fabric', 'Upholstery colour (hex, from its photo)', '#40536e'),
    colour('frame', 'Frame, legs or base colour (hex)', '#c9ad86'),
    colour('accent', 'Accent colour (hex)', '#2f5fb8'),
    choice('frame_finish', 'Frame finish', 'wood', [['wood', 'Wood'], ['metal', 'Metal'], ['plastic', 'Plastic or painted']]),
  ],
  slots: [],
  mountFor: () => 'floor',
  build(ctx) {
    const d0 = s(ctx.params.design, 'barrel_shell') as Design, d = d0 in BUILD ? d0 : 'barrel_shell', def = SIZE[d];
    const W = ctx.dims.w || def.w, D = ctx.dims.d || def.d, H = ctx.dims.h || def.h, ff = s(ctx.params.frame_finish, 'wood');
    const look: Look = { fabric: hex(ctx.params.fabric, '#40536e'), kind: s(ctx.params.fabric_kind, 'linen') as FabricKind, leg: hex(ctx.params.frame, '#c9ad86'), legFinish: ff === 'metal' ? 'metal' : 'satin' };
    const c: Ctx = { W, D, H, look, frame: { color: hex(ctx.params.frame, '#c9ad86'), finish: ff === 'metal' ? 'metal' : 'satin', wood: ff === 'wood' }, accent: hex(ctx.params.accent, '#2f5fb8') };
    const kept = fitting(BUILD[d](c));
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${DESIGNS.find(([k]) => k === d)![1]}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm from its photo.`, 'Bought, not manufactured: no cut list.'] };
  },
};

