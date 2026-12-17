// A TV wall in the look PD sent (17 Oct 2026: "can you add beaded wall paneling in the catalog and actually add this
// in the 02 client home"), in two parts:
// - A beaded wall panel: a raised panel with rounded corners, a dark bead (its frame) round its edge standing proud of
//   the face, and a cove light glowing along the inside of the bead. Made as the HomeLane Store's "Laminate Panelling on
//   MDF; with Frame (upto 75mm thk. incl. Frame/Cove)" makes it: an 18 mm face on battens, the frame round it, a flexible
//   LED profile inside the frame. W x H is the panel's; it hangs on the wall from its underside.
// - A floating TV console with rounded ends: a drawer carcass between two ends whose outer front corner is a quarter
//   round (bent ply skinned in a wood membrane), drawer fronts tapered at their outer edges over a wood fascia, with a
//   gold trim along each slanted edge. Hung on concealed brackets; W x H x D is the console's.
// Millimetres; x centred, y up from the underside, z from the wall.

import { boxFrom, extrude, fitToSheet, measure, mmToFt, sqmmToSqft, type Part } from '../ir.js';
import { choice, flag, n, num, s, type GeneratorDef } from './types.js';

type Pt = [number, number];
const GLOW = '#ffe2b0', WASH = '#ffa94a', GOLD = '#b8913f';   // the LED strip, its warm light on the face, the trim

/** A rectangle w x h centred on 0, its top corners rounded rt and its bottom ones rb, anticlockwise from the bottom
 *  right. seg points per corner, so two outlines of the same seg match point for point. */
function roundRect(w: number, h: number, rt: number, rb: number, seg = 10): Pt[] {
  const c = w / 2, t = h / 2, R = Math.min(c, t);
  rt = Math.max(0, Math.min(rt, R)); rb = Math.max(0, Math.min(rb, R));
  const corner = (cx: number, cy: number, r: number, a0: number): Pt[] =>
    Array.from({ length: seg + 1 }, (_, i) => { const a = ((a0 + (i * 90) / seg) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as Pt; });
  return [...corner(c - rb, -t + rb, rb, -90), ...corner(c - rt, t - rt, rt, 0), ...corner(-c + rt, t - rt, rt, 90), ...corner(-c + rb, -t + rb, rb, 180)];
}
/** the top and both sides of a roundRect (no bottom edge): its right side's foot round to its left side's foot */
const topAndSides = (w: number, h: number, rt: number, rb: number, seg = 10): Pt[] => {
  const p = roundRect(w, h, rt, rb, seg);
  return p.slice(seg, 3 * seg + 4);   // the bottom-right corner's last point to the bottom-left corner's first
};
const pathLength = (p: Pt[], closed: boolean) => p.reduce((a, q, i) => (i === 0 && !closed ? a : a + Math.hypot(q[0] - p[(i - 1 + p.length) % p.length][0], q[1] - p[(i - 1 + p.length) % p.length][1])), 0);

export const beadedPanel: GeneratorDef = {
  key: 'wall.beadedPanel@1',
  label: 'Beaded wall panel with cove light',
  kinds: ['parametric'],
  description: 'A raised wall panel (a TV backdrop) with rounded corners, a dark bead (its frame) round its edge standing proud of the face, and a cove light along the inside of the bead: laminate panelling on MDF with its frame, up to 75 mm thick. W x H is the panel\'s.',
  params: [
    num('width_mm', 'Width', 2600, 900, 3600, 10),
    num('height_mm', 'Height', 2300, 900, 3000, 10),
    num('radius_mm', 'Top corner radius', 320, 0, 800, 10),
    num('bottom_radius_mm', 'Bottom corner radius', 0, 0, 800, 10),
    num('bead_mm', 'Bead (frame) width', 45, 20, 100, 1),
    num('depth_mm', 'Thickness, frame included', 70, 40, 75, 1),
    choice('cove', 'Cove light', 'top_sides', [['top_sides', 'Along the top and sides'], ['all_round', 'All round'], ['none', 'None']]),
  ],
  slots: [
    { slot_key: 'panel', label: 'Panel face', finishes: ['laminate', 'pu', 'membrane', 'paint', 'veneer'], default_shade: 'cfs-ls-su-s-1159sd' },
    { slot_key: 'bead', label: 'Bead (frame)', finishes: ['laminate', 'pu', 'paint', 'membrane'], default_shade: 'laminate-matte-black' },
  ],
  mountFor: () => 'wall',
  build({ params: p }) {
    const W = n(p.width_mm, 2600), H = n(p.height_mm, 2300), rt = n(p.radius_mm, 320), rb = n(p.bottom_radius_mm, 0);
    // its thickness held to what it is made of: the 18 mm face 27 mm behind the bead's front, on 18 mm battens, so 63 mm
    // at least (a 40 mm setting left the battens below nothing: the build check, 21 Oct 2026)
    const FACE = 18, BATTEN = 18;
    const B = Math.min(n(p.bead_mm, 45), Math.min(W, H) / 6), D = Math.max(n(p.depth_mm, 70), 27 + FACE + BATTEN), cove = s(p.cove, 'top_sides');
    const faceZ = D - 27 - FACE;   // the face 27 mm behind the bead's front, on battens
    const outer = roundRect(W, H, rt, rb), inner = roundRect(W - 2 * B, H - 2 * B, rt - B, rb - B);
    const parts: Part[] = [
      // the face inside the bead, and the bead itself: a ring standing proud of it
      extrude({ outer: inner }, [W - 2 * B, H - 2 * B, FACE], [0, H / 2, faceZ + FACE / 2], { slot: 'panel', finish: 'matte', cut: { name: 'Panel face, 18 mm MDF', group: 'front', band: { x: 2, y: 2 }, material: 'MDF', pieces: facePieces(W - 2 * B, H - 2 * B) } }),
      // (cut as strips that fit a board, PD 21 Oct 2026, not one 8 x 4-busting panel its outline: a front strip the bead's
      // width and an outer return its depth, along each side, its corners cut from their ends)
      extrude({ outer, holes: [inner] }, [W, H, D], [0, H / 2, D / 2], { slot: 'bead', finish: 'satin', cut: { name: 'Frame (bead), 18 mm MDF, in strips', group: 'carcass', material: 'MDF', pieces: beadStrips(W, H, B, D) } }),
      // the battens behind the face, out of sight
      ...[0.18, 0.5, 0.82].map((f) => boxFrom(-W / 2 + B, H * f - 25, 0, W - 2 * B, 50, faceZ, { color: '#8a7a66', noPlan: true, cut: { name: 'Batten, 18 mm MDF', group: 'carcass', material: 'MDF' } })),
    ];
    // battens longer than a board in lengths
    fitToSheet(parts, /^batten/i);
    // the cove: an LED strip in a flexible profile along the inside of the bead, its light washing the face
    let coveLen = 0;
    if (cove !== 'none') {
      const g = 20, a = cove === 'all_round', w1 = W - 2 * B, h1 = H - 2 * B;
      const path = a ? roundRect(w1, h1, rt - B, rb - B) : topAndSides(w1, h1, rt - B, rb - B);
      const inset = a ? roundRect(w1 - 2 * g, h1 - 2 * g, rt - B - g, rb - B - g) : topAndSides(w1 - 2 * g, h1 - 2 * g, rt - B - g, rb - B - g);
      coveLen = pathLength(path, a);
      const strip = a ? { outer: path, holes: [inset] } : { outer: [...path, ...[...inset].reverse()] };
      parts.push(extrude(strip, [w1, h1, 4], [0, H / 2, faceZ + FACE + 2], { color: GLOW, finish: 'emissive', noPlan: true,
        cut: { name: 'LED strip in a 15 x 10 mm surface flexible profile', group: 'profile', cutLength: coveLen } }));
      // its light on the face, fading away from the strip in six bands
      let w2 = w1 - 2 * g, h2 = h1 - 2 * g, r2t = rt - B - g, r2b = rb - B - g;
      for (const [wash, op] of [[35, 0.34], [35, 0.25], [35, 0.17], [35, 0.11], [35, 0.06], [35, 0.03]] as const) {
        const wPath = a ? roundRect(w2, h2, r2t, r2b) : topAndSides(w2, h2, r2t, r2b);
        const wIn = a ? roundRect(w2 - 2 * wash, h2 - 2 * wash, r2t - wash, r2b - wash) : topAndSides(w2 - 2 * wash, h2 - 2 * wash, r2t - wash, r2b - wash);
        parts.push(extrude(a ? { outer: wPath, holes: [wIn] } : { outer: [...wPath, ...[...wIn].reverse()] }, [w2, h2, 2], [0, H / 2, faceZ + FACE + 1],
          { color: WASH, finish: 'emissive', opacity: op, noPlan: true }));
        w2 -= 2 * wash; h2 -= 2 * wash; r2t -= wash; r2b -= wash;
      }
    }
    const area = sqmmToSqft(W * H), cove_m = Math.round(coveLen / 100) / 10;
    return {
      parts, bounds: measure(parts),
      metrics: { units: 1, area_sqft: Math.round(area * 10) / 10, length_rft: mmToFt(W), cove_m, led_rolls: cove_m > 0 ? Math.ceil(cove_m / 5) : 0 },
      notes: [
        `${Math.round(W)} x ${Math.round(H)} mm, ${Math.round(area)} sq ft; a ${Math.round(B)} mm bead ${Math.round(D)} mm off the wall.`,
        cove === 'none' ? 'No cove light.' : `Cove light ${cove_m} m (${cove === 'all_round' ? 'all round' : 'along the top and sides'}): ${Math.ceil(cove_m / 5)} roll${Math.ceil(cove_m / 5) > 1 ? 's' : ''} of 5 m LED strip with driver.`,
      ],
    };
  },
};

/** A bead frame's 18 mm MDF strips: a front strip as wide as the bead and an outer return as deep as it stands, along
 *  each side; a side longer than a board (2420 mm usable) in equal lengths. */
/** A face bigger than a board in boards that fit one (each up to 2420 x 1200 usable), joined behind the bead line. */
function facePieces(w: number, h: number) {
  const [l, s] = w >= h ? [w, h] : [h, w], cl = Math.ceil(l / 2420), cs = Math.ceil(s / 1200);
  return [{ length: l / cl, width: s / cs, qty: cl * cs, thickness: 18 }];
}

function beadStrips(W: number, H: number, B: number, D: number) {
  const along = (len: number) => { const k = Math.ceil(len / 2420); return { length: len / k, k }; };
  const out: { length: number; width: number; qty: number; thickness: number }[] = [];
  for (const len of [W, H]) {
    const a = along(len);
    out.push({ length: a.length, width: B, qty: 2 * a.k, thickness: 18 }, { length: a.length, width: Math.max(18, D - 18), qty: 2 * a.k, thickness: 18 });
  }
  return out;
}

export const roundedConsole: GeneratorDef = {
  key: 'living.roundedConsole@1',
  label: 'Floating TV console with rounded ends',
  kinds: ['parametric'],
  description: 'A floating TV console: a drawer carcass between two rounded wood ends (each outer front corner a quarter round), drawer fronts tapered at their outer edges over a wood fascia with a gold trim along each slant, push to open, on concealed wall brackets.',
  params: [
    num('width_mm', 'Width', 2700, 1500, 3600, 10),
    num('height_mm', 'Height', 420, 300, 600, 10),
    num('depth_mm', 'Depth', 430, 350, 500, 10),
    num('end_mm', 'Each rounded end', 420, 250, 700, 10),
    num('drawers', 'Drawers', 2, 1, 4, 1, 'count'),
    choice('fronts', 'Drawer fronts', 'tapered', [['tapered', 'Tapered at the outer edges'], ['flat', 'Straight']]),
    flag('trim', 'Gold trim along the fronts', true),
  ],
  slots: [
    { slot_key: 'shutter', label: 'Drawer fronts', finishes: ['laminate', 'pu', 'membrane', 'acrylic'], default_shade: 'cfs-ls-su-s-1712sd' },
    { slot_key: 'accent', label: 'Rounded ends and fascia', finishes: ['membrane', 'veneer', 'laminate'], default_shade: 'cfs-mpq-mt-i-lfg' },
    { slot_key: 'carcass', label: 'Carcass', substrate_code: 'bwr-plywood', default_shade: 'prelam-frosty-white' },
  ],
  mountFor: () => 'wall',
  build({ params: p }) {
    const W = n(p.width_mm, 2700), H = n(p.height_mm, 420), D = n(p.depth_mm, 430);
    const E = Math.min(n(p.end_mm, 420), W / 3), N = Math.max(1, Math.round(n(p.drawers, 2))), T = 18;
    const tapered = s(p.fronts, 'tapered') === 'tapered', trim = p.trim !== false;
    const x0 = -W / 2 + E, x1 = W / 2 - E, Wm = x1 - x0, front = D - T;   // the fronts' back face
    const parts: Part[] = [];
    const carcass = (name: string, group: 'carcass' | 'back' | 'drawer' = 'carcass') => ({ slot: 'carcass', cut: { name, group, band: { x: 1 } } });
    // the carcass between the ends: top, bottom, back and a divider between drawers
    parts.push(
      // the top shows, so it takes the fronts' finish
      boxFrom(x0, H - T, 0, Wm, T, front + T, { slot: 'shutter', cut: { name: 'Top', group: 'carcass', band: { x: 1 } } }),
      boxFrom(x0, 0, 0, Wm, T, front, carcass('Bottom')),
      boxFrom(x0, T, 0, Wm, H - 2 * T, 9, carcass('Back, 9 mm', 'back')),
    );
    for (let i = 1; i < N; i++) parts.push(boxFrom(x0 + (Wm * i) / N - T / 2, T, 9, T, H - 2 * T, front - 9, carcass('Divider')));
    // each rounded end: top and bottom cut to the quarter round, an inner side, and a bent-ply skin round the curve
    const R = Math.min(E, D) * 0.96;
    for (const side of [-1, 1]) {
      const inX = side < 0 ? x0 : x1, outX = side < 0 ? -W / 2 : W / 2, cx = (inX + outX) / 2;
      // plan outline (u = x across the end, v = toward the room): the outer front corner a quarter round
      const u0 = -E / 2, u1 = E / 2, v0 = -D / 2, v1 = D / 2, plan: Pt[] = [];
      const ou = side < 0 ? u0 : u1, iu = side < 0 ? u1 : u0, sgn = side < 0 ? -1 : 1;
      plan.push([iu, v0], [ou, v0]);
      for (let k = 0; k <= 10; k++) { const a = (k / 10) * (Math.PI / 2); plan.push([ou - sgn * R + sgn * R * Math.cos(a), v1 - R + R * Math.sin(a)]); }
      plan.push([iu, v1]);
      for (const y of [0, H - T]) parts.push(extrude({ outer: plan }, [E, T, D], [cx, y + T / 2, D / 2], { axis: 'y', slot: 'accent', cut: { name: `Rounded end ${y ? 'top' : 'bottom'}, cut to the curve`, group: 'front', grain: 'x' } }));
      parts.push(boxFrom(inX - (side < 0 ? 0 : T), T, 0, T, H - 2 * T, D, { slot: 'accent', cut: { name: 'Rounded end, inner side', group: 'carcass', band: { y: 1 } } }));
      // the skin: the curve as coopered strips of bent ply, and the straight run of side behind it
      const segs = 8, skin = 9;
      for (let k = 0; k < segs; k++) {
        const a = ((k + 0.5) / segs) * (Math.PI / 2), arc = (R * Math.PI) / 2 / segs;
        const rr = R - skin / 2, ccx = outX - sgn * R + sgn * rr * Math.cos(a), ccz = D - R + rr * Math.sin(a);
        parts.push({ ...boxFrom(-arc / 2 - 1, T, -skin / 2, arc + 2, H - 2 * T, skin, { slot: 'accent', cut: { name: 'Rounded end skin, bent ply, wood membrane', group: 'front', grain: 'y' } }),
          at: [ccx, H / 2, ccz], rot: [0, sgn * (90 - (a * 180) / Math.PI), 0] });
      }
      if (D - R > 20) parts.push(boxFrom(outX - (side < 0 ? 0 : skin), T, 0, skin, H - 2 * T, D - R, { slot: 'accent', cut: { name: 'Rounded end skin, straight', group: 'front', grain: 'y' } }));
    }
    // a wood fascia across the front behind the drawer fronts (it shows beside a tapered front)
    if (tapered) parts.push(boxFrom(x0, T, front - 6, Wm, H - 2 * T, 6, { slot: 'accent', cut: { name: 'Front fascia, 6 mm, wood membrane', group: 'front', grain: 'x' } }));
    // the drawers: their fronts, tapered at the outer edges; their boxes behind
    const gap = 3, slant = tapered ? Math.min(H * 0.28, Wm / N / 4) : 0, fh = H - 2 * gap;
    for (let i = 0; i < N; i++) {
      const a = x0 + (Wm * i) / N + gap, b = x0 + (Wm * (i + 1)) / N - gap, fw = b - a, cxF = (a + b) / 2;
      const left = i === 0 && tapered, right = i === N - 1 && tapered;
      // outline centred: the top full width, the bottom pulled in at an outer edge
      const out: Pt[] = [[-fw / 2 + (left ? slant : 0), -fh / 2], [fw / 2 - (right ? slant : 0), -fh / 2], [fw / 2, fh / 2], [-fw / 2, fh / 2]];
      parts.push(extrude({ outer: out }, [fw, fh, T], [cxF, H / 2, front + T / 2], { slot: 'shutter', finish: 'gloss', cut: { name: 'Drawer front', group: 'front', band: { x: 2, y: 2 } } }));
      if (trim) for (const edge of [left ? -1 : 0, right ? 1 : 0].filter(Boolean)) {
        const len = Math.hypot(slant, fh), ang = (Math.atan2(slant, fh) * 180) / Math.PI;
        const ex = edge < 0 ? a + slant / 2 - 3 : b - slant / 2 + 3;
        parts.push({ ...boxFrom(-4, -len / 2, -2, 8, len, 6, { color: GOLD, finish: 'metal', cut: { name: 'Gold aluminium trim', group: 'profile', cutLength: len } }),
          at: [ex, H / 2, front + T + 1], rot: [0, 0, edge < 0 ? ang : -ang] });
      }
      const bw = fw - 30, bd = front - 40, bh = H - 2 * T - 60;
      parts.push(
        boxFrom(cxF - bw / 2, T + 20, 20, 12, bh, bd, carcass('Drawer side', 'drawer')),
        boxFrom(cxF + bw / 2 - 12, T + 20, 20, 12, bh, bd, carcass('Drawer side', 'drawer')),
        boxFrom(cxF - bw / 2 + 12, T + 20, 20, bw - 24, bh, 12, carcass('Drawer back', 'drawer')),
        boxFrom(cxF - bw / 2 + 12, T + 20, 32, bw - 24, 9, bd - 12, carcass('Drawer bottom, 9 mm', 'drawer')),
      );
    }
    if (trim) parts.push(boxFrom(x0, H - 6, front + T - 2, Wm, 6, 4, { color: GOLD, finish: 'metal', cut: { name: 'Gold aluminium trim', group: 'profile', cutLength: Wm } }));
    // concealed brackets on the wall, under the carcass (each about 600 mm apart)
    const brackets = Math.max(2, Math.ceil(W / 600));
    for (let i = 0; i < brackets; i++) parts.push(boxFrom(-W / 2 + E / 2 + ((W - E) * i) / (brackets - 1) - 20, T + 40, 0, 40, 80, 20, { color: '#6f6a64', finish: 'metal', noPlan: true, cut: { name: 'Concealed wall bracket (floating unit)', group: 'hardware' } }));
    // a top, bottom, back or fascia longer than a board in pieces (the 3.6 m console)
    const fit = fitToSheet(parts, /^(top|bottom|back, 9 mm|front fascia)/i);
    return {
      // its size is the one stated (the coopered skin's strips stand a hair past the curve)
      parts, bounds: { ...measure(parts), w: W, d: D, h: H },
      metrics: { units: 1, drawers: N, length_rft: mmToFt(W) },
      notes: [`${Math.round(W)} x ${Math.round(H)} x ${Math.round(D)} mm, ${N} drawer${N > 1 ? 's' : ''}, push to open, between two ${Math.round(E)} mm rounded ends; hung on ${brackets} concealed brackets, its underside usually 300 to 400 mm off the floor.`, ...(fit ? [fit] : [])],
    };
  },
};
