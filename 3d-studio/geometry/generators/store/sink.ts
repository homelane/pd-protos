// A kitchen sink modelled to its product (PD, 15 Nov 2026: "continue the same loop for 4 to 5 more categories", wave B
// of docs/3d-next-passes.md). The stand-ins drew a sink as a box; this draws what tells one from another: its bowls (one,
// two, or one and a half; square or round-cornered), a drainboard to one side with its ribs, the finish (brushed or
// satin steel, or quartz in its colour), the rim, the waste in each bowl, a tap hole, a lid. Its settings are read off
// its photos by Claude; its size is the stated W x D x H, H the bowl's depth with the rim.
// Millimetres; x centred, y up from the bowl's bottom, z from the back (the wall) toward the person at the sink.

import { boxFrom, cylinder, extrude, measure, type Part, type PartFinish } from '../../ir.js';
import { b, choice, fitting, flag, n, num, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

const sat = (c: string, f: PartFinish = 'satin'): Partial<Part> => ({ color: c, finish: f });

export const sinkDesign: GeneratorDef = {
  key: 'appliance.sink@1',
  label: 'Kitchen sink, modelled to its product',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 838, d: 508, h: 229 },
  description: 'A kitchen sink modelled to its product: its bowls (one, two, or one and a half), a drainboard, the finish (steel or quartz), the rim, the waste, a tap hole, a lid. Built to the stated size, in its own colours.',
  params: [
    choice('bowls', 'Bowls', 'one', [['one', 'One bowl'], ['two', 'Two equal bowls'], ['one_half', 'A bowl and a half (a small bowl beside a big one)']]),
    choice('big_at', 'A bowl and a half: the big bowl\'s side', 'left', [['left', 'Left'], ['right', 'Right']]),
    choice('drainboard', 'Drainboard', 'none', [['none', 'None'], ['right', 'At the right'], ['left', 'At the left']]),
    num('drainboard_pct', 'Drainboard: % of the width', 40, 20, 55, 1, '%'),
    choice('material', 'Material', 'steel', [['steel', 'Stainless steel'], ['quartz', 'Quartz or granite composite']]),
    colour('colour', 'Colour (hex; brushed steel is a light grey, quartz its own colour)', '#b4b9bf'),
    choice('finish', 'Finish', 'brushed', [['brushed', 'Brushed or satin'], ['matte', 'Matte (quartz)'], ['gloss', 'Polished or glossy']]),
    num('rim_mm', 'The rim round the bowls: width', 30, 8, 80, 1),
    num('corner_mm', 'The bowls\' inside corners rounded, mm', 20, 2, 120, 1),
    num('rim_corner_mm', 'The rim\'s outside corners rounded, mm', 10, 0, 120, 1),
    flag('basket', 'A colander basket sitting in a bowl', false),
    flag('tap_hole', 'A tap hole in the rim', true),
    choice('tap_hole_at', 'Tap hole: where', 'back_centre', [['back_centre', 'At the back, centre of the bowls'], ['back_corner', 'At the back corner over the drainboard']]),
    flag('lid', 'A lid or chopping board over a bowl', false),
    colour('waste_colour', 'The waste in each bowl (hex)', '#c4c8cd'),
  ],
  hiddenParams: (p) => [
    ...(s(p.drainboard, 'none') === 'none' ? ['drainboard_pct', ...(s(p.tap_hole_at) === 'back_corner' ? [] : [])] : []),
    ...(b(p.tap_hole, true) ? [] : ['tap_hole_at']), ...(s(p.bowls, 'one') === 'one_half' ? [] : ['big_at']),
  ],
  slots: [],
  mountFor: () => 'countertop',
  build(ctx) {
    const p = ctx.params, W = ctx.dims.w || 838, D = ctx.dims.d || 508, H = ctx.dims.h || 229, P: Part[] = [];
    const quartz = s(p.material, 'steel') === 'quartz', c = hex(p.colour, quartz ? '#5d6064' : '#b4b9bf');
    const fs = s(p.finish, quartz ? 'matte' : 'brushed'), f: PartFinish = quartz ? (fs === 'gloss' ? 'gloss' : 'matte') : fs === 'gloss' ? 'gloss' : 'metal';
    const rim = Math.min(n(p.rim_mm, 30), Math.min(W, D) * 0.15), rt = quartz ? 30 : 12, cr = n(p.corner_mm, 20);
    const dbSide = s(p.drainboard, 'none'), dbw = dbSide === 'none' ? 0 : W * Math.min(55, Math.max(20, n(p.drainboard_pct, 40))) / 100;
    // the bowls' span: what the drainboard leaves
    const bx0 = dbSide === 'left' ? -W / 2 + dbw : -W / 2 + rim, bx1 = dbSide === 'right' ? W / 2 - dbw : W / 2 - rim;
    const span = bx1 - bx0 - (dbSide === 'none' ? 0 : rim), kind = s(p.bowls, 'one');
    const widths = kind === 'two' ? [span / 2 - rim / 2, span / 2 - rim / 2] : kind === 'one_half' ? [span * 0.62 - rim / 2, span * 0.38 - rim / 2] : [span];
    if (kind === 'one_half' && s(p.big_at, 'left') === 'right') widths.reverse();
    const small = kind === 'one_half' ? (s(p.big_at, 'left') === 'right' ? 0 : 1) : -1;
    const startX = dbSide === 'left' ? bx0 + rim : bx0;
    const bz0 = rim, bd = D - 2 * rim, bowlH = H - rt, yTop = H;
    // the rim: one slab, its outside corners rounded, the bowls' openings cut out of it (their corners rounded too)
    const xs: number[] = []; let x = startX;
    for (const w of widths) { xs.push(x); x += w + rim; }
    const last = xs[xs.length - 1] + widths[widths.length - 1];
    const rr = (x0: number, z0: number, w: number, d: number, r: number): [number, number][] => {
      r = Math.max(0, Math.min(r, w / 2 - 0.5, d / 2 - 0.5));
      if (r < 1) return [[x0, z0], [x0 + w, z0], [x0 + w, z0 + d], [x0, z0 + d]];
      const pts: [number, number][] = [], arc = (cx: number, cz: number, a0: number) => { for (let k = 0; k <= 6; k++) { const a = a0 + (k * Math.PI) / 12; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
      arc(x0 + w - r, z0 + r, -Math.PI / 2); arc(x0 + w - r, z0 + d - r, 0); arc(x0 + r, z0 + d - r, Math.PI / 2); arc(x0 + r, z0 + r, Math.PI);
      return pts;
    };
    const rel = (pts: [number, number][]) => pts.map(([px, pz]) => [px, pz - D / 2] as [number, number]);
    P.push(extrude({ outer: rel(rr(-W / 2, 0, W, D, n(p.rim_corner_mm, 10))), holes: xs.map((bx, i) => rel(rr(bx, bz0, widths[i], bd, Math.min(cr, 40))).reverse()) },
      [W, rt, D], [0, yTop - rt / 2, D / 2], { ...sat(c, f), axis: 'y', ...{ cut: { name: 'Rim', group: 'hardware' as const } } }));
    // the bowls: walls and a floor, the waste
    xs.forEach((bx, i) => {
      const w = widths[i], h = bowlH * (i === small ? 0.8 : 1), t = quartz ? 12 : 1.5, y0 = yTop - rt - h;
      const inner = tone(c, quartz ? 0.85 : 0.8);
      P.push(boxFrom(bx, y0, bz0, w, t, bd, { ...sat(tone(c, 0.7), f), radius: Math.min(cr, w / 3, bd / 3) }));
      for (const [xx, zz, ww, dd] of [[bx, bz0, w, t], [bx, bz0 + bd - t, w, t], [bx, bz0, t, bd], [bx + w - t, bz0, t, bd]] as const) P.push(boxFrom(xx, y0, zz, ww, h, dd, sat(inner, f)));
      const wc = hex(p.waste_colour, '#c4c8cd');
      P.push(cylinder(Math.min(110, w * 0.3), 2, [bx + w / 2, y0 + t + 1, bz0 + bd * 0.62], sat(wc, 'metal')));
      P.push(cylinder(Math.min(60, w * 0.16), 2.4, [bx + w / 2, y0 + t + 1.5, bz0 + bd * 0.62], sat(tone(wc, 0.35), 'matte')));
    });
    // a colander basket in the big (first) bowl: a perforated steel tray with dark corner clips
    if (b(p.basket)) {
      const bi = small === 0 ? 1 : 0, bx = xs[bi], w = widths[bi], bw = Math.min(w * 0.7, 380), bdd = Math.min(bd * 0.6, 300), by = yTop - rt - Math.min(bowlH * 0.45, 100);
      const bxl = bx + (w - bw) / 2, bzl = bz0 + (bd - bdd) / 2;
      P.push(boxFrom(bxl, by, bzl, bw, 3, bdd, { ...sat('#c9cdd2', 'metal'), radius: 8 }));
      for (const [xx, zz, ww, dd] of [[bxl, bzl, bw, 2], [bxl, bzl + bdd - 2, bw, 2], [bxl, bzl, 2, bdd], [bxl + bw - 2, bzl, 2, bdd]] as const) P.push(boxFrom(xx, by, zz, ww, 60, dd, sat('#c9cdd2', 'metal')));
      for (let gx = 1; gx < 8; gx++) for (let gz = 1; gz < 5; gz++) P.push(cylinder(6, 0.6, [bxl + (bw * gx) / 8, by + 3.2, bzl + (bdd * gz) / 5], sat('#55595f', 'matte')));
      for (const [xx, zz] of [[bxl, bzl], [bxl + bw - 14, bzl], [bxl, bzl + bdd - 14], [bxl + bw - 14, bzl + bdd - 14]]) P.push(boxFrom(xx, by + 56, zz, 14, 8, 14, sat('#1d1e20', 'matte')));
    }
    // the drainboard: the rim's slab over it, ribs pressed in, sloping toward the bowl
    if (dbw > 0) {
      const dx0 = dbSide === 'right' ? W / 2 - dbw : -W / 2, ribs = Math.max(4, Math.round(dbw / 45));
      for (let k = 1; k <= ribs; k++) {
        const rx = dx0 + rim * 0.6 + ((dbw - rim * 1.2) * k) / (ribs + 1);
        P.push(boxFrom(rx - 5, yTop - 1.5, bz0 + bd * 0.12, 10, 2, bd * 0.76, { ...sat(tone(c, 0.82), f), radius: 4 }));
      }
    }
    if (b(p.tap_hole, true)) {
      const corner = s(p.tap_hole_at, 'back_centre') === 'back_corner' && dbw > 0;
      const tx = corner ? (dbSide === 'right' ? W / 2 - rim - 30 : -W / 2 + rim + 30) : (startX + last) / 2;
      P.push(cylinder(35, 1, [tx, yTop + 0.3, Math.max(18, bz0 / 2)], sat('#1d1e20', 'matte')));
    }
    if (b(p.lid)) { const bx = xs[xs.length - 1], w = widths[widths.length - 1]; P.push(boxFrom(bx - 4, yTop, bz0 - 4, w + 8, 4, bd + 8, { ...sat(tone(c, 1.05), f), radius: 8 })); }
    const kept = fitting(P);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${kind === 'two' ? 'Two bowls' : kind === 'one_half' ? 'A bowl and a half' : 'One bowl'}${dbw ? `, a drainboard at the ${dbSide}` : ''}, ${quartz ? 'quartz' : 'steel'}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm, its height the bowl\'s depth with the rim.`] };
  },
};
