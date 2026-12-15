// Loose furniture for staging a home on the design canvas, in a current Indian-apartment
// idiom: low, soft-edged upholstery on slim legs, channel-tufted and slatted headboards,
// marble and walnut tables, dining sets with their chairs. Built to real sizes from boxes
// with rounded edges, tapered cylinders and spheres, so every piece is generated, sized and
// recoloured here rather than downloaded. Furniture is bought, not manufactured: no cut list.

import { boxFrom, cylinder, extrude, measure, sphere, type Part } from '../ir.js';
import { choice, s, type GeneratorDef } from './types.js';

type Piece =
  | 'bed_queen' | 'bed_king' | 'tv_55' | 'tv_65' | 'sofa_3s' | 'sofa_l' | 'lounge_chair'
  | 'coffee_round' | 'coffee_rect' | 'dining_4' | 'dining_6' | 'floor_plant' | 'island'
  | 'sofa_2s' | 'coffee_small' | 'side_table' | 'dining_2' | 'tv_43'
  // added 15 Oct 2026, each drawn at the size its source product states (catalogues/store-prices-2026-10-15*.json)
  | 'pouf_round' | 'pouf_pebble' | 'ottoman_cube' | 'ottoman_bench' | 'footstool_round'
  | 'dining_4_round_wood' | 'dining_4_round_marble' | 'dining_4_marble_bench' | 'dining_6_wood' | 'table_round_pedestal' | 'table_round_cafe'
  | 'coffee_trestle_glass' | 'coffee_nesting_oval' | 'console_tiered' | 'sideboard_drawers' | 'coffee_square_low' | 'coffee_nesting_round'
  | 'sofa_bed_foam' | 'sofa_bed_flip' | 'futon' | 'wall_bed' | 'daybed'
  | 'accent_barrel' | 'accent_swivel' | 'office_mesh' | 'office_high' | 'office_green' | 'desk_standing_150' | 'desk_standing_110'
  | 'tv_43_neoqled' | 'tv_50_neoqled' | 'tv_55_neoqled' | 'tv_65_frame' | 'tv_75_crystal';

export const FURNITURE: [Piece, string][] = [
  ['bed_queen', 'Queen bed, channel-tufted upholstered headboard'], ['bed_king', 'King platform bed, slatted walnut headboard'],
  ['tv_55', '55-inch TV with soundbar'], ['tv_65', '65-inch TV with soundbar'],
  ['sofa_3s', '3-seater sofa, track arms'], ['sofa_l', 'L-shaped sectional with chaise'], ['lounge_chair', 'Lounge chair, walnut frame'],
  ['coffee_round', 'Round coffee table, marble top, fluted base'], ['coffee_rect', 'Walnut coffee table with shelf'],
  ['dining_4', '4-seater dining set'], ['dining_6', '6-seater dining set'], ['floor_plant', 'Floor plant in a planter'],
  ['island', 'Kitchen island with breakfast counter and 2 stools'],
  // compact homes: smaller living and dining rooms
  ['sofa_2s', '2-seater sofa, track arms'], ['coffee_small', 'Small round coffee table, walnut top'], ['side_table', 'Side table, marble top'],
  ['dining_2', '2-seater dining set'], ['tv_43', '43-inch TV'],
  // ottomans and poufs
  ['pouf_round', 'Round pouf, fluted, on a gold plinth'], ['pouf_pebble', 'Pebble pouf with storage, stacked soft layers'],
  ['ottoman_cube', 'Storage cube ottoman, hinged lid'], ['ottoman_bench', 'Ottoman bench, channel-tufted velvet on metal legs'],
  ['footstool_round', 'Round storage footstool on metal legs'],
  // dining and round tables
  ['dining_4_round_wood', 'Round 4-seater dining set, pedestal table'], ['dining_4_round_marble', 'Round marble dining table, 4-seater, gold legs'],
  ['dining_4_marble_bench', 'Marble dining set, 2 velvet chairs and a bench'], ['dining_6_wood', '6-seater wood dining set, cross-back chairs'],
  ['table_round_pedestal', 'Round dining table, marble top, black pedestal'], ['table_round_cafe', 'Round cafe table, 70 cm'],
  // centre and console tables
  ['coffee_trestle_glass', 'Centre table, solid-wood trestle, glass top'], ['coffee_nesting_oval', 'Nesting centre tables, organic marble tops'],
  ['console_tiered', 'Console table, tiered top, open shelf'], ['sideboard_drawers', 'Sideboard console, 2 drawers and an open shelf'],
  ['coffee_square_low', 'Low square centre table with a round side table'], ['coffee_nesting_round', 'Round nesting centre tables, onyx tops, gold drums'],
  // beds that fold
  ['sofa_bed_foam', '3-seater sofa cum bed, fold-out foam'], ['sofa_bed_flip', '2-seater sofa cum bed with storage'],
  ['futon', 'Futon sofa bed, steel frame'], ['wall_bed', 'Queen wall bed (Murphy), let down'], ['daybed', 'Daybed (divan) with back and arms'],
  // chairs and desks
  ['accent_barrel', 'Accent chair, barrel back on legs'], ['accent_swivel', 'Swivel barrel lounge chair'],
  ['office_mesh', 'Office chair, mesh mid back'], ['office_high', 'Office chair, high back with headrest'], ['office_green', 'Office chair, ergonomic mid back'],
  ['desk_standing_150', 'Standing desk, electric, 150 cm'], ['desk_standing_110', 'Standing desk, electric, 110 cm'],
  // TVs (wall-mounted, sizes without the stand)
  ['tv_43_neoqled', '43-inch Neo QLED TV'], ['tv_50_neoqled', '50-inch Neo QLED TV'], ['tv_55_neoqled', '55-inch Neo QLED TV'],
  ['tv_65_frame', '65-inch The Frame TV, art mode'], ['tv_75_crystal', '75-inch Crystal 4K TV'],
];

export const FABRICS = { oatmeal: '#d6ccbd', sage: '#8c9a85', charcoal: '#55565b', terracotta: '#b8694a', ivory: '#ece6da', ink: '#3b4a5e',
  mocha: '#6e5040', camel: '#b0875f', slate: '#6b7178' } as const;
export const WOODS = { walnut: '#6f4a31', oak: '#c39a69', ash: '#d9c4a3', black: '#25262a' } as const;
const WHITE = '#f4f2ed', BLACK = '#1d1e21', BRASS = '#b08d57', MARBLE = '#ebe9e4', TRAVERTINE = '#d6c7ad', LEAF = '#4b7f3a', LEAF2 = '#5f9447';
// no white looks (PD, 15 Oct 2026): white marble and glass tops are drawn warm beige and tinted
const MARBLE_WARM = '#d6c9b1', IRON = '#5d6065', GLASS = '#a9b9b1', ANTHRACITE = '#3a3c40', ONYX = '#c9c7a2';

export function buildFurniture(piece: Piece, fabric: string, wood: string): Part[] {
  const P: Part[] = [];
  // a soft-edged block from its min corner (x centred by callers), radius in mm
  const rb = (x0: number, y0: number, z0: number, w: number, h: number, d: number, color: string, finish: Part['finish'] = 'satin', radius = 0) =>
    P.push(boxFrom(x0, y0, z0, w, h, d, { color, finish, ...(radius ? { radius } : {}) }));
  const leg = (x: number, z: number, h: number, dia: number, color: string, finish: Part['finish'] = 'satin', y0 = 0) =>
    P.push(cylinder(dia, h, [x, y0 + h / 2, z], { color, finish, top: dia * 1.15 }));
  const up = fabric, timber = wood;

  // one dining chair; `face` is the way the sitter looks (+1: toward +z, -1: toward -z)
  const chair = (cx: number, cz: number, face: 1 | -1) => {
    const W = 470, D = 520, seatY = 460;
    const zf = cz + (face * D) / 2, zb = cz - (face * D) / 2;            // front and back edges
    [[-1, zf - face * 40], [1, zf - face * 40], [-1, zb + face * 40], [1, zb + face * 40]].forEach(([sx, z]) =>
      P.push(cylinder(32, seatY - 40, [cx + sx * (W / 2 - 40), (seatY - 40) / 2, z], { color: timber, finish: 'satin', top: 38 })));
    rb(cx - W / 2, seatY - 60, cz - D / 2, W, 70, D, up, 'fabric', 30);
    const bz = face > 0 ? zb : zb - 50;
    rb(cx - W / 2 + 15, seatY + 40, bz, W - 30, 360, 50, up, 'fabric', 22);
    rb(cx - W / 2 + 30, seatY - 10, face > 0 ? zb + 10 : zb - 40, W - 60, 60, 30, timber);   // back rail
  };
  // a dining table and its chairs, chairs along both long sides
  const dining = (L: number, Dt: number, seats: number) => {
    const H = 750, zt = 430, per = seats / 2;
    rb(-L / 2, H - 36, zt, L, 36, Dt, timber, 'satin', 10);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => rb(sx * (L / 2 - 90) - 25, 0, zt + Dt / 2 + sz * (Dt / 2 - 90) - 25, 50, H - 36, 50, BLACK, 'metal', 4));
    rb(-L / 2 + 90, H - 120, zt + 70, L - 180, 30, Dt - 140, BLACK, 'metal');                  // apron frame
    for (let i = 0; i < per; i++) {
      const x = -L / 2 + (L / per) * (i + 0.5);
      chair(x, zt - 120, 1); chair(x, zt + Dt + 120, -1);
    }
  };

  // ---- helpers for the pieces added on 15 Oct 2026 ----
  // A piece drawn in its own frame, u across it and v toward the way it faces, turned to face +z, -z, +x or -x
  type Face = '+z' | '-z' | '+x' | '-x';
  const facing = (cx: number, cz: number, f: Face) => {
    const at = (u: number, v: number): [number, number] =>
      f === '+z' ? [cx + u, cz + v] : f === '-z' ? [cx - u, cz - v] : f === '+x' ? [cx + v, cz - u] : [cx - v, cz + u];
    return {
      box: (u0: number, y0: number, v0: number, w: number, h: number, d: number, color: string, finish: Part['finish'] = 'satin', radius = 0) => {
        const [x1, z1] = at(u0, v0), [x2, z2] = at(u0 + w, v0 + d);
        rb(Math.min(x1, x2), y0, Math.min(z1, z2), Math.abs(x2 - x1), h, Math.abs(z2 - z1), color, finish, radius);
      },
      // two crossed bars in the u-y plane (a cross-back), t thick from v0
      cross: (u0: number, y0: number, v0: number, w: number, h: number, t: number, bar: number, color: string, finish: Part['finish'] = 'satin') => {
        const [x, z] = at(u0 + w / 2, v0 + t / 2), side = f === '+x' || f === '-x';
        for (const m of [1, -1]) {
          const outer: [number, number][] = [[-m * w / 2, -h / 2], [-m * (w / 2 - bar), -h / 2], [m * w / 2, h / 2], [m * (w / 2 - bar), h / 2]];
          P.push(extrude({ outer }, side ? [t, h, w] : [w, h, t], [x, y0 + h / 2, z], { color, finish, axis: side ? 'x' : 'z' }));
        }
      },
    };
  };
  // a dining chair: W x D x H, seat at Y, legs in the frame colour; backs upholstered, slatted or cross-back
  type ChairLook = { W: number; D: number; H: number; Y: number; seat: string; frame: string; finish?: Part['finish']; back: 'upholstered' | 'slats' | 'cross' };
  const sideChair = (cx: number, cz: number, f: Face, k: ChairLook) => {
    const c = facing(cx, cz, f), { W, D, H, Y } = k, fin = k.finish ?? 'satin', lg = 34;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([su, sv]) => c.box(su * (W / 2 - 30) - lg / 2, 0, sv * (D / 2 - 30) - lg / 2, lg, Y - 50, lg, k.frame, fin, 4));
    c.box(-W / 2, Y - 60, -D / 2 + 12, W, 60, D - 12, k.seat, 'fabric', 24);                              // seat
    if (k.back === 'upholstered') { c.box(-W / 2 + 8, Y - 20, -D / 2, W - 16, H - Y + 20, 70, k.seat, 'fabric', 30); return; }
    [-1, 1].forEach((su) => c.box(su * (W / 2 - 30) - lg / 2, Y - 50, -D / 2, lg, H - Y + 50, lg, k.frame, fin, 4));   // back posts
    c.box(-W / 2 + 30, H - 90, -D / 2 + 4, W - 60, 90, 26, k.frame, fin, 8);                               // top rail
    const iw = W - 60 - lg, ih = H - 90 - Y - 30;
    if (k.back === 'cross') c.cross(-iw / 2, Y + 30, -D / 2 + 8, iw, ih, 20, 46, k.frame, fin);
    else for (let i = -1; i <= 1; i++) c.box(i * (iw / 3) - 18, Y + 30, -D / 2 + 8, 36, ih, 20, k.frame, fin, 3);
  };
  const TUCK = 130;                                                                                       // seat front under the table top
  // a round top lying flat at (cx, cz), or an oval one; extruded so it is a true ellipse
  const ovalSlab = (cx: number, cz: number, w: number, d: number, y0: number, h: number, color: string, finish: Part['finish'], hole = 0) => {
    const ring = (k: number) => Array.from({ length: 56 }, (_, i) => { const a = (i / 56) * Math.PI * 2; return [(k * w / 2) * Math.cos(a), (k * d / 2) * Math.sin(a)] as [number, number]; });
    P.push(extrude({ outer: ring(1), ...(hole ? { holes: [ring(hole).reverse()] } : {}) }, [w, h, d], [cx, y0 + h / 2, cz], { color, finish, axis: 'y' }));
  };
  // a curved wall seen in plan (a barrel back): the ring between r - t and r around (cx, cz), from angle a0 to a1
  // (degrees; 270 points to the back, z 0), from y0 up h
  const arcWall = (cx: number, cz: number, r: number, t: number, a0: number, a1: number, y0: number, h: number, color: string, finish: Part['finish'] = 'fabric') => {
    // every 6 degrees or so, and through each quarter point so the widest reach is exact
    const n = Math.max(6, Math.round(Math.abs(a1 - a0) / 6)), lo = Math.min(a0, a1), hi = Math.max(a0, a1);
    const angles = [...Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n), ...[0, 90, 180, 270, 360, 450].filter((q) => q > lo && q < hi)].sort((a, b) => a - b);
    const pt = (rr: number, deg: number): [number, number] => [cx + rr * Math.cos((deg * Math.PI) / 180), cz + rr * Math.sin((deg * Math.PI) / 180)];
    const pts: [number, number][] = [...angles.map((a) => pt(r, a)), ...angles.slice().reverse().map((a) => pt(r - t, a))];
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    P.push(extrude({ outer: pts.map(([x, z]) => [x - mx, z - mz] as [number, number]) }, [x1 - x0, h, z1 - z0], [mx, y0 + h / 2, mz], { color, finish, axis: 'y' }));
  };
  // a round table at (0, cz): a top on a pedestal, four legs under an apron, or a four-star foot
  const roundTable = (dia: number, H: number, cz: number, top: string, topFinish: Part['finish'], base: 'pedestal' | 'legs' | 'star', bc: string, bf: Part['finish'] = 'satin', t = 30) => {
    P.push(cylinder(dia, t, [0, H - t / 2, cz], { color: top, finish: topFinish }));
    const under = H - t;
    if (base === 'legs') {
      P.push(cylinder(dia * 0.74, 60, [0, under - 30, cz], { color: bc, finish: bf }));                                  // apron ring
      P.push(cylinder(dia * 0.62, 16, [0, 8, cz], { color: bc, finish: bf }));                                            // floor ring
      [45, 135, 225, 315].forEach((deg) => { const a = (deg * Math.PI) / 180, r = dia * 0.29; P.push(cylinder(36, under - 60, [Math.cos(a) * r, (under - 60) / 2, cz + Math.sin(a) * r], { color: bc, finish: bf })); });
      return;
    }
    if (base === 'star') {
      const L = dia * 0.8;
      rb(-L / 2, 0, cz - 25, L, 30, 50, bc, bf, 10); rb(-25, 0, cz - L / 2, 50, 30, L, bc, bf, 10);                      // four-star foot
      P.push(cylinder(64, under - 30, [0, 30 + (under - 30) / 2, cz], { color: bc, finish: bf }));
      P.push(cylinder(dia * 0.32, 16, [0, under - 8, cz], { color: bc, finish: bf }));
      return;
    }
    P.push(cylinder(dia * 0.48, 34, [0, 17, cz], { color: bc, finish: bf, top: dia * 0.4 }));                            // foot
    P.push(cylinder(dia * 0.13, under - 34, [0, 34 + (under - 34) / 2, cz], { color: bc, finish: bf, top: dia * 0.16 })); // column
    P.push(cylinder(dia * 0.36, 18, [0, under - 9, cz], { color: bc, finish: bf }));                                      // spider under the top
  };
  // a revolving office chair facing +z: a five-star base on castors as wide as the smaller of W and D, armrests out to W,
  // the back reclined to the rear (z 0); drawn at its lowest height
  const officeChair = (W: number, D: number, H: number, k: { seat: string; back: string; base: string; head?: boolean; lumbar?: boolean }) => {
    const b = Math.min(W, D), cz = D - b / 2, R = b / 2 - 28, Y = 470;
    for (let i = 0; i < 5; i++) {
      const a = Math.PI / 2 + (i * 2 * Math.PI) / 5, ca = Math.cos(a), sa = Math.sin(a);
      for (let t = 0.12; t < 1; t += 0.11) P.push(cylinder(44 - 14 * t, 30, [ca * R * t, 92 - 14 * t, cz + sa * R * t], { color: k.base, finish: 'satin' }));   // spoke
      P.push(cylinder(26, 30, [ca * R, 63, cz + sa * R], { color: k.base, finish: 'satin' }));                         // castor stem
      P.push(sphere(56, [ca * R, 28, cz + sa * R], { color: '#2b2c30', finish: 'satin' }));                             // castor
    }
    P.push(cylinder(84, 50, [0, 100, cz], { color: k.base, finish: 'satin' }));                                         // hub
    P.push(cylinder(60, 170, [0, 210, cz], { color: BLACK, finish: 'satin' }));                                         // gas-lift cover
    P.push(cylinder(30, Y - 130 - 295, [0, 295 + (Y - 425) / 2, cz], { color: '#9a9ca1', finish: 'metal' }));          // column
    const sw = Math.min(500, W - 120), sd = Math.min(480, D - 130), sz0 = D - sd - 20;
    rb(-110, Y - 130, cz - 130, 220, 50, 260, BLACK, 'satin', 6);                                                      // tilt mechanism
    rb(-sw / 2, Y - 80, sz0, sw, 80, sd, k.seat, 'fabric', 34);                                                        // seat
    const bw = Math.min(sw - 20, 470), bt = H - (k.head ? 170 : 0), by = Y + 60;
    rb(-35, Y - 140, 20, 70, 300, 34, BLACK, 'satin', 8);                                                              // spine
    rb(-bw / 2, by, 0, bw, bt - by, 56, BLACK, 'satin', 40);                                                           // back frame
    rb(-bw / 2 + 22, by + 22, 30, bw - 44, bt - by - 44, 30, k.back, 'fabric', 30);                                    // mesh or fabric
    if (k.lumbar) rb(-bw / 2 + 50, by + 50, 52, bw - 100, 120, 24, k.seat, 'fabric', 20);                             // lumbar pad
    if (k.head) {
      rb(-25, bt - 20, 10, 50, 70, 24, BLACK, 'satin', 6);
      rb(-150, H - 140, 0, 300, 140, 60, k.back, 'fabric', 40);                                                        // headrest
    }
    [-1, 1].forEach((sx) => {
      const x = sx * (W / 2 - 35);
      rb(x - 15, Y - 120, sz0 + 140, 30, 330, 40, BLACK, 'satin', 6);                                                  // arm post
      rb(x - 35, Y + 200, sz0 + 70, 70, 30, 250, '#2b2c30', 'satin', 12);                                              // arm pad
    });
  };
  // a height-adjustable desk: two lifting columns on T-feet, a crossbar and a keypad, drawn at its lowest height
  const standingDesk = (W: number, D: number, H: number, top: string, frame: string) => {
    rb(-W / 2, H - 25, 0, W, 25, D, top, 'satin', 6);
    const zc = D * 0.45, lift = (H - 85) / 2;
    [-1, 1].forEach((sx) => {
      const x = sx * (W / 2 - 140);
      rb(x - 35, 0, 30, 70, 40, D - 60, frame, 'metal', 8);                                                            // foot
      rb(x - 40, 40, zc - 30, 80, lift, 60, frame, 'metal', 4);                                                        // outer column
      rb(x - 33, 40 + lift, zc - 24, 66, lift, 48, frame, 'metal', 4);                                                 // inner column
      rb(x - 30, H - 55, 60, 60, 30, D - 120, frame, 'metal', 4);                                                      // top bracket
    });
    rb(-W / 2 + 180, H - 105, zc - 25, W - 360, 50, 50, frame, 'metal', 4);                                            // crossbar
    rb(W / 2 - 300, H - 50, D - 45, 130, 25, 45, '#25262a', 'satin', 6);                                              // keypad
  };
  // a flat TV on the wall at the maker's size without its stand: back on the wall (z 0), screen face at z = D
  const flatTv = (W: number, H: number, D: number, look: 'neo' | 'frame' | 'crystal') => {
    const face = look === 'crystal' ? 30 : D, bez = look === 'frame' ? 24 : look === 'neo' ? 5 : 9;
    if (D > face) rb(-W * 0.36, H * 0.14, 0, W * 0.72, H * 0.6, D - face, '#1c1d21', 'satin', 10);                    // deeper back housing
    rb(-W / 2, 0, D - face, W, H, face - 2, look === 'frame' ? '#2a2a2c' : '#141518', look === 'frame' ? 'matte' : 'satin', 3);
    if (look !== 'frame') { rb(-W / 2 + bez, bez, D - 2, W - 2 * bez, H - 2 * bez, 2, '#08090b', 'gloss'); return; }
    // The Frame in art mode: a matte picture behind a passe-partout
    const iw = W - 2 * bez, ih = H - 2 * bez, aw = iw * 0.64, ah = ih * 0.64, ax = -aw / 2, ay = bez + (ih - ah) / 2;
    rb(-iw / 2, bez, D - 2, iw, ih, 0.6, '#b7a283', 'matte');                                                            // mat, warm sand
    rb(ax, ay + ah * 0.42, D - 1.4, aw, ah * 0.58, 0.7, '#c99a66', 'matte');                                             // sky, ochre
    rb(ax, ay, D - 1.4, aw, ah * 0.42, 0.7, '#6f7f63', 'matte');                                                         // hills, sage
    P.push(cylinder(ah * 0.28, 0.7, [ax + aw * 0.7, ay + ah * 0.68, D - 0.35], { color: '#ad5638', finish: 'matte', axis: 'z' }));   // sun
  };

  switch (piece) {
    case 'bed_queen': case 'bed_king': {
      const king = piece === 'bed_king', MW = king ? 1830 : 1525, ML = 1905, W = MW + 80, hbD = king ? 50 : 100;
      // floating base: a dark recessed plinth under a soft-edged frame
      rb(-W / 2 + 90, 0, hbD + 90, W - 180, 150, ML - 120, BLACK);
      rb(-W / 2, 150, hbD, W, 210, ML + 40, king ? timber : up, king ? 'satin' : 'fabric', 30);
      rb(-MW / 2, 360, hbD + 20, MW, 210, ML, WHITE, 'fabric', 60);                             // mattress
      rb(-MW / 2 - 12, 540, hbD + 20 + ML * 0.36, MW + 24, 70, ML * 0.64 + 10, king ? '#cfccc6' : FABRICS.ivory, 'fabric', 35);   // duvet
      P.push(cylinder(95, MW + 24, [0, 585, hbD + 20 + ML * 0.36], { color: WHITE, finish: 'fabric', axis: 'x' }));                // folded top
      rb(-MW / 2 - 14, 600, hbD + ML - 420, MW + 28, 30, 380, king ? '#c9952c' : FABRICS.terracotta, 'fabric', 14);                // throw
      const back = hbD + (king ? 75 : 10);                                                                                          // in front of the headboard
      [-1, 1].forEach((sx) => rb(sx * (MW / 4) - 270, 570, back, 540, 430, 150, king ? FABRICS.charcoal : FABRICS.sage, 'fabric', 60));     // euro cushions
      [-1, 1].forEach((sx) => rb(sx * (MW / 4) - 300, 570, back + 160, 600, 140, 400, WHITE, 'fabric', 55));                              // pillows
      rb(-230, 650, back + 570, 460, 240, 130, king ? '#c9952c' : FABRICS.terracotta, 'fabric', 50);                                      // lumbar
      if (king) {
        // slatted walnut headboard with a padded band
        const slat = 60, gap = 22, n = Math.floor((W + gap) / (slat + gap)), span = n * (slat + gap) - gap;
        for (let i = 0; i < n; i++) rb(-span / 2 + i * (slat + gap), 150, 0, slat, 1000, hbD, timber, 'satin', 6);
        rb(-MW / 2, 560, hbD, MW, 300, 70, up, 'fabric', 30);
      } else {
        // channel-tufted upholstered headboard
        const n = 9, cw = W / n;
        for (let i = 0; i < n; i++) rb(-W / 2 + i * cw + 3, 360, 0, cw - 6, 820, hbD, up, 'fabric', 40);
        rb(-W / 2, 150, 0, W, 210, hbD, up, 'fabric', 20);
      }
      break;
    }
    case 'tv_55': case 'tv_65': case 'tv_43': {
      const big = piece === 'tv_65', small = piece === 'tv_43', W = big ? 1450 : small ? 968 : 1232, H = big ? 836 : small ? 562 : 712;
      if (!small) rb(-450, 0, 30, 900, 62, 85, '#2a2b2f', 'fabric', 18);                       // soundbar (not on the 43-inch)
      rb(-W / 2, 120, 0, W, H, 28, '#151619', 'gloss', 6);                                   // panel
      rb(-W / 2 + 8, 128, 28, W - 16, H - 16, 2, '#0a0b0d', 'gloss');                        // screen
      rb(-60, 112, 2, 120, 10, 22, '#2b2c30', 'metal');                                      // logo strip
      break;
    }
    case 'sofa_3s': case 'sofa_l': case 'sofa_2s': {
      const L = piece === 'sofa_l', two = piece === 'sofa_2s', W = L ? 2750 : two ? 1500 : 2200, D = two ? 880 : 940, arm = two ? 150 : 170, seatY = 420, backD = 210;
      const chaiseW = 920, chaiseD = 1650;
      const legs: [number, number][] = [[-W / 2 + 60, 70], [W / 2 - 60, 70], [-W / 2 + 60, D - 70], [W / 2 - 60, D - 70], [0, 70], [0, D - 70]];
      if (L) legs.push([W / 2 - 60, chaiseD - 70], [W / 2 - chaiseW + 60, chaiseD - 70]);
      legs.forEach(([x, z]) => leg(x, z, 110, 34, BLACK, 'metal'));
      rb(-W / 2, 110, 0, W, seatY - 140 - 110 + 140, D, up, 'fabric', 40);                    // seat deck
      if (L) rb(W / 2 - chaiseW, 110, 0, chaiseW, 280, chaiseD, up, 'fabric', 40);
      rb(-W / 2, 110, 0, arm, 520, D, up, 'fabric', 70);                                     // left arm
      if (!L) rb(W / 2 - arm, 110, 0, arm, 520, D, up, 'fabric', 70);
      rb(-W / 2 + (L ? arm : arm), 300, 0, W - arm * (L ? 1 : 2), 480, backD, up, 'fabric', 60);   // back
      const seatsW = W - arm * (L ? 1 : 2) - (L ? chaiseW : 0), n = L || two ? 2 : 3, cw = seatsW / n, x0 = -W / 2 + arm;
      for (let i = 0; i < n; i++) {
        rb(x0 + i * cw + 4, seatY - 30, backD - 10, cw - 8, 170, D - backD - 10, up, 'fabric', 55);   // seat cushion
        rb(x0 + i * cw + 6, seatY + 40, backD - 120, cw - 12, 400, 190, up, 'fabric', 70);           // back cushion
      }
      if (L) {
        rb(W / 2 - chaiseW + 4, seatY - 30, backD - 10, chaiseW - 8, 170, chaiseD - backD - 10, up, 'fabric', 55);
        rb(W / 2 - chaiseW + 6, seatY + 40, backD - 120, chaiseW - 12, 400, 190, up, 'fabric', 70);
      }
      rb(-W / 2 + arm + 30, seatY + 140, backD + 40, 400, 400, 140, FABRICS.terracotta, 'fabric', 70);   // cushions
      if (!two) rb(-W / 2 + arm + 400, seatY + 140, backD + 30, 380, 380, 140, piece === 'sofa_l' ? '#c9952c' : FABRICS.sage, 'fabric', 70);
      else rb(W / 2 - arm - 430, seatY + 140, backD + 30, 380, 380, 140, FABRICS.sage, 'fabric', 70);
      break;
    }
    case 'lounge_chair': {
      const W = 760, D = 820;
      [-1, 1].forEach((sx) => {
        rb(sx * (W / 2 - 25) - 25, 0, 40, 50, 560, D - 80, timber, 'satin', 18);             // side frames
        rb(sx * (W / 2 - 25) - 25, 0, 40, 50, 60, D - 80, timber, 'satin', 10);
      });
      rb(-W / 2 + 50, 280, 60, W - 100, 60, D - 120, timber, 'satin', 10);                   // seat frame
      rb(-W / 2 + 55, 330, 120, W - 110, 150, D - 160, up, 'fabric', 55);                   // seat cushion
      rb(-W / 2 + 60, 400, 50, W - 120, 420, 170, up, 'fabric', 60);                        // back cushion
      break;
    }
    case 'coffee_round': {
      P.push(cylinder(900, 32, [0, 400 - 16, 450], { color: MARBLE, finish: 'gloss' }));
      P.push(cylinder(420, 28, [0, 14, 450], { color: TRAVERTINE }));
      const n = 18, R = 165;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; P.push(cylinder(62, 340, [Math.cos(a) * R, 28 + 170, 450 + Math.sin(a) * R], { color: TRAVERTINE })); }
      P.push(cylinder(300, 340, [0, 28 + 170, 450], { color: TRAVERTINE }));
      break;
    }
    case 'coffee_rect': {
      rb(-600, 345, 0, 1200, 35, 620, timber, 'satin', 14);
      rb(-540, 110, 50, 1080, 22, 520, timber, 'satin', 6);
      [-1, 1].forEach((sx) => {
        const x = sx * 560 - 11;
        rb(x, 0, 20, 22, 345, 22, BLACK, 'metal'); rb(x, 0, 578, 22, 345, 22, BLACK, 'metal'); rb(x, 0, 20, 22, 22, 580, BLACK, 'metal');
      });
      break;
    }
    case 'dining_2': dining(750, 700, 2); break;
    case 'dining_4': dining(1200, 800, 4); break;
    case 'dining_6': dining(1800, 900, 6); break;
    case 'coffee_small': {
      P.push(cylinder(600, 30, [0, 400 - 15, 300], { color: timber, finish: 'satin' }));
      P.push(cylinder(80, 340, [0, 30 + 170, 300], { color: BLACK, finish: 'metal' }));
      P.push(cylinder(340, 30, [0, 15, 300], { color: BLACK, finish: 'metal' }));
      break;
    }
    case 'side_table': {
      P.push(cylinder(450, 24, [0, 520 - 12, 225], { color: MARBLE, finish: 'gloss' }));
      P.push(cylinder(60, 470, [0, 26 + 235, 225], { color: BLACK, finish: 'metal' }));
      P.push(cylinder(300, 26, [0, 13, 225], { color: BLACK, finish: 'metal' }));
      break;
    }
    case 'floor_plant': {
      P.push(cylinder(330, 420, [0, 210, 220], { color: '#e8e2d6', top: 400 }));
      P.push(cylinder(36, 700, [0, 420 + 350, 220], { color: '#6b4f36' }));
      [[0, 1250, 220, 380], [-150, 1120, 170, 300], [150, 1150, 280, 320], [-80, 1420, 260, 300], [110, 1400, 160, 280], [0, 1580, 220, 240], [-170, 1320, 300, 240], [170, 1300, 150, 230]]
        .forEach(([x, y, z, d], i) => P.push(sphere(d, [x, y, z], { color: i % 2 ? LEAF2 : LEAF, finish: 'satin' })));
      break;
    }
    case 'island': {
      const W = 1500, D = 760, H = 880;
      rb(-W / 2, 0, 0, W, 90, D - 60, BLACK);                                                // plinth
      rb(-W / 2, 90, 0, W, H - 90, D - 60, timber, 'satin', 6);                              // cabinet body / fronts
      for (let i = 1; i < 3; i++) rb(-W / 2 + (W / 3) * i - 2, 120, -4, 4, H - 150, 4, '#3a2a1d');   // shutter joints on the work side
      rb(-W / 2 - 40, H, -30, W + 80, 40, D + 290, '#f1efea', 'gloss', 8);                  // quartz top, overhang on the seating side
      [-1, 1].forEach((sx) => {
        const x = sx * 360, z = D + 170;
        P.push(cylinder(380, 50, [x, 690, z], { color: up, finish: 'fabric' }));
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => P.push(cylinder(22, 665, [x + a * 120, 332, z + b * 120], { color: BLACK, finish: 'metal' })));
        P.push(cylinder(300, 14, [x, 260, z], { color: BLACK, finish: 'metal' }));         // footrest ring
      });
      break;
    }

    // ---- added 15 Oct 2026: sizes are the source product's (W x D x H, mm), see catalogues/store-prices-2026-10-15*.json ----
    case 'pouf_round': {                                    // 410 x 410 x 455: fluted drum on a round gold plinth
      const W = 410, H = 455, R = W / 2, fd = 72, rf = R - fd / 2;
      P.push(cylinder(W * 0.74, 60, [0, 30, R], { color: BRASS, finish: 'metal', top: W * 0.7 }));
      for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; P.push(cylinder(fd, H - 115, [Math.cos(a) * rf, 60 + (H - 115) / 2, R + Math.sin(a) * rf], { color: up, finish: 'fabric' })); }
      P.push(cylinder(W - 40, H - 115, [0, 60 + (H - 115) / 2, R], { color: up, finish: 'fabric' }));
      P.push(cylinder(W, 55, [0, H - 27.5, R], { color: up, finish: 'fabric', top: W - 34 }));                          // domed seat
      break;
    }
    case 'pouf_pebble': {                                   // 410 x 460 x 420: three soft stacked layers, the top one lifts off
      const W = 410, D = 460;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => P.push(cylinder(36, 10, [sx * (W / 2 - 80), 5, D / 2 + sz * (D / 2 - 80)], { color: BLACK })));
      ([[10, 150, 0], [154, 140, 18], [288, 132, 34]] as const).forEach(([y, h, inset], i) =>
        rb(-(W - inset) / 2, y, inset / 2, W - inset, h, D - inset, up, 'fabric', i === 2 ? 66 : 62));
      break;
    }
    case 'ottoman_cube': {                                  // 550 x 550 x 480: upholstered box, hinged lid, short dark feet
      const W = 550;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => rb(sx * (W / 2 - 50) - 20, 0, W / 2 + sz * (W / 2 - 50) - 20, 40, 40, 40, '#3b2b20', 'satin', 6));
      rb(-W / 2, 40, 0, W, 356, W, up, 'fabric', 24);
      rb(-W / 2 + 10, 396, 10, W - 20, 6, W - 20, '#2a2b2f', 'fabric');                                                  // lid line
      rb(-W / 2, 402, 0, W, 78, W, up, 'fabric', 36);                                                                      // padded lid
      break;
    }
    case 'ottoman_bench': {                                 // 48 x 22 x 17 in: channel-tufted velvet top on straight metal legs
      const W = 1219.2, D = 558.8, H = 431.8;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => rb(sx * (W / 2 - 60) - 15, 0, D / 2 + sz * (D / 2 - 60) - 15, 30, 262, 30, BRASS, 'metal', 3));
      rb(-W / 2 + 45, 232, 45, W - 90, 30, D - 90, BRASS, 'metal', 3);                                                     // frame
      rb(-W / 2, 262, 0, W, 110, D, up, 'fabric', 40);
      const cw = (W - 3 * 8) / 4;
      for (let i = 0; i < 4; i++) rb(-W / 2 + i * (cw + 8), 352, 0, cw, H - 352, D, up, 'fabric', 40);                   // channels
      break;
    }
    case 'footstool_round': {                               // 400 x 400 x 450: round storage drum on four black metal legs
      const W = 400, R = W / 2;
      [45, 135, 225, 315].forEach((deg) => { const a = (deg * Math.PI) / 180; P.push(cylinder(22, 140, [Math.cos(a) * 125, 70, R + Math.sin(a) * 125], { color: BLACK, finish: 'metal', top: 26 })); });
      P.push(cylinder(300, 14, [0, 133, R], { color: BLACK, finish: 'metal' }));
      P.push(cylinder(W, 245, [0, 140 + 122.5, R], { color: up, finish: 'fabric' }));
      P.push(cylinder(W - 20, 6, [0, 388, R], { color: '#2a2b2f', finish: 'fabric' }));                                    // lid line
      P.push(cylinder(W, 59, [0, 391 + 29.5, R], { color: up, finish: 'fabric', top: W - 16 }));                          // lid
      break;
    }
    case 'dining_4_round_wood': {                           // table 1060 dia x 750 on a turned pedestal, 4 chairs 450 x 500 x 895
      const dia = 1060, H = 750, k: ChairLook = { W: 450, D: 500, H: 895, Y: 450, seat: up, frame: timber, back: 'slats' };
      const off = dia / 2 - TUCK + k.D / 2, c = off + k.D / 2;
      P.push(cylinder(dia, 32, [0, H - 16, c], { color: timber, finish: 'satin' }));
      P.push(cylinder(520, 50, [0, H - 32 - 25, c], { color: timber, finish: 'satin' }));                                  // apron
      P.push(cylinder(130, H - 32 - 50 - 70, [0, 70 + (H - 152) / 2, c], { color: timber, finish: 'satin', top: 110 }));   // turned column
      P.push(sphere(190, [0, 300, c], { color: timber, finish: 'satin' }));                                               // turned bulb
      rb(-330, 0, c - 35, 660, 70, 70, timber, 'satin', 14); rb(-35, 0, c - 330, 70, 70, 660, timber, 'satin', 14);       // four splayed feet
      sideChair(0, c - off, '+z', k); sideChair(0, c + off, '-z', k); sideChair(-off, c, '+x', k); sideChair(off, c, '-x', k);
      break;
    }
    case 'dining_4_round_marble': {                         // table only: 121.92 cm marble round on gold legs, 76.2 high
      const dia = 1219.2;
      roundTable(dia, 762, dia / 2, MARBLE_WARM, 'gloss', 'legs', BRASS, 'metal', 20);
      break;
    }
    case 'dining_4_marble_bench': {                         // table 48 x 32 x 30 in, 2 velvet chairs 24 x 18.5 x 36 in, bench 36 x 17 x 19 in
      const L = 1219.2, Dt = 812.8, H = 762, k: ChairLook = { W: 609.6, D: 469.9, H: 914.4, Y: 470, seat: up, frame: BRASS, finish: 'metal', back: 'upholstered' };
      const zt = k.D - TUCK;
      rb(-L / 2, H - 20, zt, L, 20, Dt, MARBLE_WARM, 'gloss', 4);                                                          // marble top
      rb(-L / 2 + 40, H - 80, zt + 40, L - 80, 60, Dt - 80, BRASS, 'metal', 3);                                             // frame with panel lines
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => rb(sx * (L / 2 - 70) - 20, 0, zt + Dt / 2 + sz * (Dt / 2 - 70) - 20, 40, H - 20, 40, BRASS, 'metal', 4));
      [-1, 1].forEach((sx) => sideChair(sx * (k.W / 2 + 4), k.D / 2, '+z', k));                                 // side by side, a touch wider than the table
      const bL = 914.4, bD = 431.8, bH = 482.6, bz = zt + Dt - 150;                                                       // bench tucked 150 under
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => rb(sx * (bL / 2 - 50) - 15, 0, bz + bD / 2 + sz * (bD / 2 - 50) - 15, 30, bH - 110, 30, BRASS, 'metal', 3));
      rb(-bL / 2, bH - 120, bz, bL, 120, bD, up, 'fabric', 36);
      break;
    }
    case 'dining_6_wood': {                                 // table 1500 x 900 x 750, 6 cross-back chairs 500 x 550 x 970 (2 a side, 1 at each end)
      const L = 1500, Dt = 900, H = 750, k: ChairLook = { W: 500, D: 550, H: 970, Y: 470, seat: up, frame: timber, back: 'cross' };
      const zt = k.D - TUCK, ex = L / 2 - TUCK + k.D / 2;
      rb(-L / 2, H - 36, zt, L, 36, Dt, timber, 'satin', 6);
      rb(-L / 2 + 70, H - 36 - 80, zt + 70, L - 140, 80, Dt - 140, timber, 'satin', 4);                                    // apron
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => rb(sx * (L / 2 - 80) - 35, 0, zt + Dt / 2 + sz * (Dt / 2 - 80) - 35, 70, H - 36, 70, timber, 'satin', 6));
      [-1, 1].forEach((sx) => { sideChair(sx * L / 4, k.D / 2, '+z', k); sideChair(sx * L / 4, zt + Dt - TUCK + k.D / 2, '-z', k); });
      sideChair(-ex, zt + Dt / 2, '+x', k); sideChair(ex, zt + Dt / 2, '-x', k);
      break;
    }
    case 'table_round_pedestal': {                          // 47 in round marble top, 30 in high, black metal base (pedestal: form assumed)
      const dia = 1193.8;
      roundTable(dia, 762, dia / 2, MARBLE_WARM, 'gloss', 'pedestal', BLACK, 'metal', 22);
      break;
    }
    case 'table_round_cafe': {                              // 70 cm round, 75 high: laminate top, steel column, four-star foot
      roundTable(700, 750, 350, ANTHRACITE, 'satin', 'star', ANTHRACITE, 'metal', 22);
      break;
    }
    case 'coffee_trestle_glass': {                          // 1175 x 570 x 460: solid-wood trestle frame, soft-edged glass top
      const W = 1175, D = 570, H = 460;
      rb(-W / 2, H - 10, 0, W, 10, D, GLASS, 'glass', 4);
      [-1, 1].forEach((sx) => {
        const x = sx * (W / 2 - 80);
        rb(x - 22, 0, 40, 44, H - 10, 44, timber, 'satin', 6); rb(x - 22, 0, D - 84, 44, H - 10, 44, timber, 'satin', 6);   // legs
        rb(x - 22, H - 60, 40, 44, 50, D - 80, timber, 'satin', 4);                                                          // top rail
        rb(x - 22, 110, 40, 44, 44, D - 80, timber, 'satin', 4);                                                             // trestle foot rail
      });
      rb(-W / 2 + 80, 112, D / 2 - 20, W - 160, 40, 40, timber, 'satin', 4);                                                 // stretcher
      rb(-W / 2 + 80, H - 60, 40, W - 160, 50, 30, timber, 'satin', 4); rb(-W / 2 + 80, H - 60, D - 70, W - 160, 50, 30, timber, 'satin', 4);
      break;
    }
    case 'coffee_nesting_oval': {                           // a nesting pair: 1080 x 650 x 380 and 680 x 420 x 450, organic marble tops, grey iron bases
      const big = { w: 1080, d: 650, h: 380, x: -240 }, small = { w: 680, d: 420, h: 450, x: 440 };
      ovalSlab(big.x, big.d / 2, big.w, big.d, big.h - 11, 11, MARBLE_WARM, 'gloss');
      ovalSlab(big.x, big.d / 2, big.w * 0.72, big.d * 0.72, 10, 14, IRON, 'metal', 0.9);
      [45, 135, 225, 315].forEach((deg) => { const a = (deg * Math.PI) / 180; P.push(cylinder(18, big.h - 11 - 24, [big.x + Math.cos(a) * big.w * 0.34, 24 + (big.h - 35) / 2, big.d / 2 + Math.sin(a) * big.d * 0.34], { color: IRON, finish: 'metal' })); });
      const sz = big.d - small.d / 2, bx = small.x + 120;                                                                    // the small one stands to the right, its top over the big one's end
      ovalSlab(small.x, sz, small.w, small.d, small.h - 11, 11, MARBLE_WARM, 'gloss');
      ovalSlab(bx, sz, small.w * 0.42, small.d * 0.6, 10, 14, IRON, 'metal', 0.85);
      [45, 135, 225, 315].forEach((deg) => { const a = (deg * Math.PI) / 180; P.push(cylinder(18, small.h - 35, [bx + Math.cos(a) * small.w * 0.2, 24 + (small.h - 35) / 2, sz + Math.sin(a) * small.d * 0.29], { color: IRON, finish: 'metal' })); });
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, s2]) => P.push(cylinder(20, 10, [big.x + sx * big.w * 0.25, 5, big.d / 2 + s2 * big.d * 0.25], { color: BLACK })));   // buffers
      break;
    }
    case 'coffee_square_low': {                             // 900 x 900 x 375 square table on grey metal legs, its 500 x 480 round side table perched over a corner
      const S = 900, H = 375, r = 250, h2 = 480, off = S / 2 + 160, x0 = -(S + 160 + r) / 2;   // whole set centred: 1310 x 900 x 480
      rb(x0, H - 30, 0, S, 30, S, timber, 'satin', 6);                                                                     // veneer top
      rb(x0 + 50, H - 70, 50, S - 100, 40, S - 100, IRON, 'metal', 3);                                                      // frame
      [[60, 60], [S - 60, 60], [60, S - 60], [S - 60, S - 60]].forEach(([x, z]) => rb(x0 + x - 15, 0, z - 15, 30, H - 30, 30, IRON, 'metal', 3));
      const cx = x0 + S / 2 + off, cz = S - r, hex = Array.from({ length: 6 }, (_, i) => [130 * Math.cos((i * Math.PI) / 3), 130 * Math.sin((i * Math.PI) / 3)] as [number, number]);
      P.push(extrude({ outer: hex }, [260, h2 - 25, 260 * Math.sin(Math.PI / 3)], [cx, (h2 - 25) / 2, cz], { color: timber, finish: 'satin', axis: 'y' }));   // hexagonal wood base
      P.push(cylinder(2 * r, 25, [cx, h2 - 12.5, cz], { color: timber, finish: 'satin' }));
      break;
    }
    case 'coffee_nesting_round': {                          // 30 x 30 x 18 in and 24 x 24 x 15.5 in round onyx tops on gold drums, the small one tucked under
      const R1 = 381, H1 = 457.2, R2 = 304.8, H2 = 393.7, off = 470, bx = -(R1 + off + R2) / 2 + R1;
      P.push(cylinder(2 * R1, 20, [bx, H1 - 10, R1], { color: ONYX, finish: 'gloss' }));
      P.push(cylinder(320, H1 - 20, [bx, (H1 - 20) / 2, R1], { color: BRASS, finish: 'metal' }));
      P.push(cylinder(2 * R2, 20, [bx + off, H2 - 10, R1], { color: ONYX, finish: 'gloss' }));
      P.push(cylinder(240, H2 - 20, [bx + off, (H2 - 20) / 2, R1], { color: BRASS, finish: 'metal' }));
      break;
    }
    case 'console_tiered': {                                // 1150 x 390 x 805: staggered veneer top, open shelf, tapered legs
      const W = 1150, D = 390, H = 805;
      [[-1, 60], [1, 60], [-1, D - 60], [1, D - 60]].forEach(([sx, z]) => P.push(cylinder(34, H - 60, [sx * (W / 2 - 70), (H - 60) / 2, z], { color: timber, finish: 'satin', top: 46 })));
      rb(-W / 2, H - 60, 0, W, 30, D, timber, 'satin', 4);                                                                 // lower tier
      rb(-W / 2, H - 30, 0, W * 0.62, 30, D, timber, 'satin', 4);                                                          // upper tier, stepped
      rb(-W / 2 + 70, 170, 40, W - 140, 22, D - 80, timber, 'satin', 4);                                                   // open shelf
      break;
    }
    case 'sideboard_drawers': {                             // 1200 x 400 x 780: two deep drawers over an open shelf, saber legs
      const W = 1200, D = 400, H = 780, y0 = 180;
      [[-1, 40], [1, 40], [-1, D - 80], [1, D - 80]].forEach(([sx, z]) => rb(sx * (W / 2 - 50) - 20, 0, z, 40, y0, 40, timber, 'satin', 6));
      rb(-W / 2, y0, 0, 20, H - y0, D, timber); rb(W / 2 - 20, y0, 0, 20, H - y0, D, timber);                              // sides
      rb(-W / 2, H - 20, 0, W, 20, D, timber); rb(-W / 2 + 20, y0, 0, W - 40, 20, D - 3, timber);                          // top, bottom
      rb(-W / 2 + 20, y0 + 20, 0, W - 40, H - y0 - 40, 12, '#3a2a1d');                                                       // back
      rb(-W / 2 + 20, 480, 0, W - 40, 20, D - 3, timber);                                                                   // over the open shelf
      [-1, 1].forEach((sx) => {
        rb(sx > 0 ? 4 : -W / 2 + 22, 503, 12, W / 2 - 26, 254, D - 15, timber, 'satin', 3);                                 // drawer fronts
        rb(sx * W / 4 - 70, 715, D - 3, 140, 14, 3, BRASS, 'metal', 2);                                                    // pulls
      });
      break;
    }
    case 'sofa_bed_foam': {                                 // 1524 x 749 x 711, seat at 381: fold-out foam, armless, opens to a 72 x 60 in bed
      const W = 1524, D = 749.3, H = 711;
      rb(-W / 2, 0, 0, W, 230, D, up, 'fabric', 30);                                                                        // base fold
      rb(-W / 2 + 8, 230, 200, W - 16, 151, 272, up, 'fabric', 40); rb(-W / 2 + 8, 230, 478, W - 16, 151, D - 478, up, 'fabric', 40);   // seat folds
      rb(-W / 2, 230, 0, W, H - 230, 200, up, 'fabric', 60);                                                                // back fold
      rb(-W / 2 + 40, 381, 190, 330, 300, 120, FABRICS.terracotta, 'fabric', 60); rb(W / 2 - 370, 381, 190, 330, 300, 120, FABRICS.camel, 'fabric', 60);
      break;
    }
    case 'sofa_bed_flip': {                                 // 1580 x 770 x 850, seat at 440: track arms, storage under the seat, pulls out to a single bed
      const W = 1580, D = 770, H = 850, arm = 150;
      [[-1, 60], [1, 60], [-1, D - 60], [1, D - 60]].forEach(([sx, z]) => rb(sx * (W / 2 - 60) - 25, 0, z - 25, 50, 60, 50, BLACK, 'satin', 6));
      rb(-W / 2 + arm, 60, 0, W - 2 * arm, 260, D, up, 'fabric', 20);                                                      // storage base
      [-1, 1].forEach((sx) => rb(sx > 0 ? W / 2 - arm : -W / 2, 60, 0, arm, 560, D, up, 'fabric', 50));                  // arms
      rb(-W / 2 + arm, 320, 0, W - 2 * arm, H - 320, 190, up, 'fabric', 50);                                               // back
      const cw = (W - 2 * arm) / 2;
      for (let i = 0; i < 2; i++) {
        rb(-W / 2 + arm + i * cw + 4, 320, 180, cw - 8, 120, D - 180, up, 'fabric', 45);                                   // seat cushions
        rb(-W / 2 + arm + i * cw + 6, 430, 140, cw - 12, 380, 170, up, 'fabric', 60);                                      // back cushions
      }
      break;
    }
    case 'futon': {                                         // 1280 x 850 x 780, seat at 380: black steel frame, 3-fold foam mattress (opens to 200 x 128)
      const W = 1280, D = 850, H = 780, tx = W / 2 - 15;
      [-1, 1].forEach((sx) => {
        const x = sx * tx;
        P.push(cylinder(30, 560, [x, 280, 760], { color: BLACK, finish: 'metal' }));                                         // front leg
        P.push(cylinder(30, H - 15, [x, (H - 15) / 2, 15], { color: BLACK, finish: 'metal' }));                               // back leg
        P.push(cylinder(30, 760, [x, 545, 395], { color: BLACK, finish: 'metal', axis: 'z' }));                               // arm
        P.push(cylinder(30, 760, [x, 100, 395], { color: BLACK, finish: 'metal', axis: 'z' }));                               // floor rail
      });
      P.push(cylinder(30, W - 30, [0, H - 15, 15], { color: BLACK, finish: 'metal', axis: 'x' }));                             // top rail
      rb(-W / 2 + 40, 120, 160, W - 80, 110, D - 160, FABRICS.charcoal, 'fabric', 30);                                      // folded third under the seat
      rb(-W / 2 + 40, 230, 160, W - 80, 150, D - 160, up, 'fabric', 40);                                                    // seat
      rb(-W / 2 + 40, 300, 30, W - 80, 470, 150, up, 'fabric', 40);                                                         // back
      break;
    }
    case 'wall_bed': {                                      // closed 1665 x 360 x 2250; let down it reaches 2121 from the wall
      const W = 1665, L = 2121, H = 2250, cd = 360, side = 25, bw = W - 2 * side - 16, z0 = 30;
      rb(-W / 2, 0, 0, side, H, cd, timber, 'satin', 4); rb(W / 2 - side, 0, 0, side, H, cd, timber, 'satin', 4);          // cabinet sides
      rb(-W / 2, H - side, 0, W, side, cd, timber, 'satin', 4);                                                            // top
      rb(-W / 2 + side, 0, 0, W - 2 * side, H - side, 12, '#4a3b2e');                                                      // back
      rb(-bw / 2, 560, 14, bw, 520, 50, up, 'fabric', 30);                                                                  // headboard
      rb(-bw / 2, 180, z0, bw, 160, L - z0, timber, 'satin', 6);                                                           // bed frame (the closed front, now underneath)
      rb(-bw / 2 + 40, 0, L - 60, bw - 80, 180, 40, timber, 'satin', 4);                                                   // fold-down leg
      rb(-bw / 2 + 15, 340, z0 + 15, bw - 30, 200, L - z0 - 45, FABRICS.oatmeal, 'fabric', 50);                             // mattress
      rb(-bw / 2 + 8, 520, z0 + (L - z0) * 0.42, bw - 16, 50, (L - z0) * 0.56, FABRICS.terracotta, 'fabric', 25);         // duvet
      [-1, 1].forEach((sx) => rb(sx * (bw / 4) - (bw / 2 - 90) / 2, 540, z0 + 70, bw / 2 - 90, 130, 380, FABRICS.camel, 'fabric', 50));   // pillows
      break;
    }
    case 'daybed': {                                        // 72 x 35 x 30 in: wooden divan with back and arms, 69.5 x 33 x 4 in mattress
      const W = 1828.8, D = 889, H = 762, arm = 31.9, back = 50, top = 350;
      [[-1, 60], [1, 60], [-1, D - 60], [1, D - 60]].forEach(([sx, z]) => P.push(cylinder(60, 150, [sx * (W / 2 - 60), 75, z], { color: timber, finish: 'satin', top: 70 })));
      rb(-W / 2, 150, 0, W, top - 150, D, timber, 'satin', 6);                                                             // base
      rb(-W / 2, top, 0, W, 50, back, timber, 'satin', 4); rb(-W / 2, H - 50, 0, W, 50, back, timber, 'satin', 6);       // back rails
      for (let i = 1; i < 12; i++) rb(-W / 2 + (W / 12) * i - 18, top + 50, 8, 36, H - top - 100, 34, timber, 'satin', 4);   // back spindles
      [-1, 1].forEach((sx) => {
        const x = sx > 0 ? W / 2 - arm : -W / 2;
        rb(x, top, 0, arm, 300, D, timber, 'satin', 6);                                                                    // arms
        P.push(cylinder(200, 640, [sx * (W / 2 - arm - 110), top + 102 + 100, back + 360], { color: FABRICS.terracotta, finish: 'fabric', axis: 'z' }));   // bolsters
      });
      rb(-W / 2 + arm, top, back, W - 2 * arm, 102, D - back, up, 'fabric', 30);                                          // mattress
      [-1, 0, 1].forEach((i) => rb(i * 440 - 200, top + 102, back + 10, 400, 300, 130, i === 0 ? FABRICS.camel : FABRICS.sage, 'fabric', 60));   // cushions
      break;
    }
    case 'accent_barrel': {                                 // 670 x 680 x 800: barrel back on four wood-finish metal legs
      const W = 670, D = 680, H = 800, r = W / 2;
      [[-1, 90], [1, 90], [-1, D - 70], [1, D - 70]].forEach(([sx, z]) => P.push(cylinder(28, 220, [sx * (r - 70), 110, z], { color: timber, finish: 'satin', top: 34 })));
      rb(-r + 40, 220, 60, W - 80, 120, D - 60, up, 'fabric', 40);                                                         // seat base
      rb(-r + 70, 340, 120, W - 140, 100, D - 120, up, 'fabric', 45);                                                      // seat cushion
      arcWall(0, r, r, 90, 205, 335, 220, H - 220, up);                                                                     // barrel back
      arcWall(0, r, r, 90, 160, 205, 220, 420, up); arcWall(0, r, r, 90, 335, 380, 220, 420, up);                           // arms
      break;
    }
    case 'accent_swivel': {                                 // 700 x 730 x 645, seat at 365: barrel back on an upholstered swivel base
      const W = 700, D = 730, H = 645, r = W / 2;
      P.push(cylinder(560, 120, [0, 60, r + 15], { color: up, finish: 'fabric' }));                                         // swivel plinth
      rb(-r + 60, 120, 150, W - 120, 245, D - 150, up, 'fabric', 80);                                                       // seat
      arcWall(0, r, r, 110, 180, 360, 120, H - 120, up);                                                                    // barrel back and arms
      break;
    }
    case 'office_mesh': officeChair(710, 710, 1060, { seat: up, back: '#2b2c30', base: BLACK }); break;                  // 710 x 710 x 1060
    case 'office_high': officeChair(695, 665, 1020, { seat: up, back: '#2b2c30', base: BLACK, head: true }); break;      // 695 x 665 x 1020 (lowest)
    case 'office_green': officeChair(630, 710, 1050, { seat: up, back: up, base: up, lumbar: true }); break;             // 630 x 710 x 1050
    case 'desk_standing_150': standingDesk(1500, 600, 740, timber, BLACK); break;                                          // 150 x 60 cm, 74 to 119 cm
    case 'desk_standing_110': standingDesk(1100, 600, 720, timber, BLACK); break;                                          // 110 x 60 cm, 72 to 117 cm
    case 'tv_43_neoqled': flatTv(965.5, 559.4, 25.7, 'neo'); break;
    case 'tv_50_neoqled': flatTv(1118.3, 644.1, 25.7, 'neo'); break;
    case 'tv_55_neoqled': flatTv(1232.1, 708.8, 25.7, 'neo'); break;
    case 'tv_65_frame': flatTv(1456.8, 831.9, 27.5, 'frame'); break;
    case 'tv_75_crystal': flatTv(1668.1, 957.8, 77, 'crystal'); break;
  }
  return P;
}

export const modernFurniture: GeneratorDef = {
  key: 'furniture.modern@1',
  label: 'Modern loose furniture',
  kinds: ['fixed'],
  description: 'Beds (incl. sofa cum beds, a futon, a wall bed and a daybed), TVs, sofas, ottomans and poufs, lounge, accent and office chairs, standing desks, coffee, nesting, side and console tables, a sideboard, round and rectangular dining sets and tables, a floor plant and a kitchen island, generated to real sizes in a current idiom: soft-edged upholstery on slim legs, channel-tufted or slatted headboards, marble and walnut tops. Fabric and wood are configurable.',
  params: [
    choice('piece', 'Piece', 'sofa_3s', FURNITURE.map(([k, l]) => [k, l])),
    choice('fabric', 'Upholstery', 'oatmeal', [['oatmeal', 'Oatmeal bouclé'], ['sage', 'Sage'], ['charcoal', 'Charcoal'], ['terracotta', 'Terracotta'], ['ivory', 'Ivory'], ['ink', 'Ink blue'],
      ['mocha', 'Mocha'], ['camel', 'Camel'], ['slate', 'Slate grey']]),
    choice('wood', 'Wood', 'walnut', [['walnut', 'Walnut'], ['oak', 'Oak'], ['ash', 'Ash'], ['black', 'Black stain']]),
  ],
  slots: [],
  mountFor: (p) => (String(p.piece).startsWith('tv_') ? 'wall' : 'floor'),
  build(ctx) {
    const piece = s(ctx.params.piece, 'sofa_3s') as Piece;
    const fabric = FABRICS[s(ctx.params.fabric, 'oatmeal') as keyof typeof FABRICS] ?? FABRICS.oatmeal;
    const wood = WOODS[s(ctx.params.wood, 'walnut') as keyof typeof WOODS] ?? WOODS.walnut;
    const parts = buildFurniture(piece, fabric, wood);
    return { parts, bounds: measure(parts), metrics: { units: 1 }, notes: ['Loose furniture for staging and quoting on the design canvas; bought, not manufactured, so no cut list.'] };
  },
};
