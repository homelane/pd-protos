// A refrigerator modelled to its product (PD, 14 Nov 2026: "go ahead with the Claude detail pass", the models "sharpened
// further with more accentuation"). appliance.storeLarge@1 drew a refrigerator as one of three fixed layouts in three
// colours; this draws what tells one from another: its doors (one, the freezer over or under the fridge, French doors over
// a freezer drawer, or side by side) with the dark gap between them, their finish and rounded edges, the handles (bars on
// stand-offs, a pocket, a lip down the edge, a recess, or none), a dispenser's dark well, a display with its lit digits,
// the base grille, hinge caps and a logo. Its settings are read off its photos by Claude (designs/scripts/photo-3d.ts);
// its size is the stated W x D x H, its handles standing proud.
// Millimetres; x centred, y up from the floor, z from the back (the wall) toward the room.

import { boxFrom, cylinder, measure, type Part, type PartFinish } from '../../ir.js';
import { b, choice, fitting, flag, n, num, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

const sat = (c: string, f: PartFinish = 'satin'): Partial<Part> => ({ color: c, finish: f });
const named = (name: string) => ({ cut: { name, group: 'hardware' as const } });

export const FRIDGE_STYLES: [string, string][] = [
  ['single', 'Single door: one door over the cabinet'],
  ['top_freezer', 'Double door, the freezer door over the fridge door'],
  ['bottom_freezer', 'Double door, the fridge door over the freezer door or drawer'],
  ['french', 'French doors: two doors side by side over a freezer drawer'],
  ['side_by_side', 'Side by side: two tall doors, the freezer on the left'],
];
export const FRIDGE_HANDLES: [string, string][] = [
  ['bar', 'Bars on two stand-offs by each door\'s opening edge'],
  ['pocket', 'A pocket: a groove set into the door by its opening edge'],
  ['edge', 'A lip down the door\'s opening edge'],
  ['recess', 'A recess along the door\'s edge where the doors meet'],
  ['none', 'None showing'],
];
const FINISHES: [string, string][] = [['metal', 'Brushed steel or a metal look'], ['gloss', 'Gloss (glass or a glossy paint)'], ['satin', 'Satin']];
const fin = (v: unknown): PartFinish => (['gloss', 'satin', 'metal'].includes(String(v)) ? String(v) as PartFinish : 'metal');

export const fridgeDesign: GeneratorDef = {
  key: 'appliance.fridge@1',
  label: 'Refrigerator, modelled to its product',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 700, d: 700, h: 1750 },
  description: 'A refrigerator modelled to its product: its doors (one, the freezer over or under, French doors over a drawer, or side by side) and the gap between them, their finish and rounded edges, the handles, a dispenser, a display with its digits, the base grille, hinges and logo. Built to the stated size, in its own colours.',
  params: [
    choice('style', 'Doors', 'top_freezer', FRIDGE_STYLES),
    num('split_pct', 'The freezer\'s share: % of the height (over, under, a drawer) or of the width (side by side)', 28, 10, 60, 1, '%'),
    colour('body_colour', 'Cabinet sides colour (hex)', '#b9bdc3'),
    colour('door_colour', 'Door colour (hex)', '#9aa0a8'),
    choice('door_finish', 'Door finish', 'metal', FINISHES),
    num('door_mm', 'Door thickness', 55, 30, 90, 1),
    num('corner_mm', 'The doors\' edges rounded, mm', 8, 0, 30, 1),
    num('gap_mm', 'The gap between doors, mm', 5, 2, 14, 1),
    colour('gap_colour', 'Gap and gasket colour (hex)', '#1a1b1e'),
    choice('handle', 'Handles', 'bar', FRIDGE_HANDLES),
    choice('handle_side', 'Single, over or under: the side the doors open on', 'right', [['right', 'Right'], ['left', 'Left']]),
    num('handle_pct', 'Handle length: % of its door\'s height', 55, 15, 95, 1, '%'),
    colour('handle_colour', 'Handle colour (hex)', '#c9cdd2'),
    flag('dispenser', 'A water or ice dispenser in the door', false),
    num('dispenser_w_mm', 'Dispenser: width', 200, 80, 340, 1),
    num('dispenser_h_mm', 'Dispenser: height', 300, 120, 520, 1),
    colour('dispenser_colour', 'Dispenser colour (hex)', '#16171a'),
    choice('display', 'Display', 'none', [['none', 'None on the outside'], ['door', 'A panel on the door'], ['dispenser', 'Over the dispenser']]),
    flag('digits', 'The display shows lit digits, dark round them', true),
    colour('display_colour', 'Display colour when lit (hex)', '#4fc3f7'),
    num('base_mm', 'The base grille under the doors: height (0 for none)', 70, 0, 200, 1),
    colour('base_colour', 'Base grille colour (hex)', '#1d1e21'),
    flag('hinges', 'Hinge caps showing on top', true),
    colour('hinge_colour', 'Hinge cap colour (hex)', '#c9cdd2'),
    flag('logo', 'A logo on the door', true),
    colour('logo_colour', 'Logo colour (hex)', '#e3e5e8'),
    choice('logo_at', 'Logo: where', 'centre', [['centre', 'Top centre (by the door gap, side by side)'], ['corner', 'Top right corner']]),
  ],
  hiddenParams: (p) => [...(s(p.style, 'top_freezer') === 'single' ? ['split_pct'] : []), ...(['french', 'side_by_side'].includes(s(p.style, 'top_freezer')) ? ['handle_side'] : []),
    ...(s(p.handle, 'bar') === 'none' ? ['handle_pct', 'handle_colour'] : []), ...(b(p.dispenser) ? [] : ['dispenser_w_mm', 'dispenser_h_mm', 'dispenser_colour']),
    ...(s(p.display, 'none') === 'none' ? ['digits', 'display_colour'] : []), ...(n(p.base_mm, 70) ? [] : ['base_colour']), ...(b(p.hinges, true) ? [] : ['hinge_colour']), ...(b(p.logo, true) ? [] : ['logo_colour', 'logo_at'])],
  slots: [],
  mountFor: () => 'floor',
  build(ctx) {
    const p = ctx.params, W = ctx.dims.w || 700, D = ctx.dims.d || 700, H = ctx.dims.h || 1750, P: Part[] = [];
    const style = s(p.style, 'top_freezer'), handle = s(p.handle, 'bar');
    const proud = handle === 'bar' ? Math.min(45, D * 0.07) : handle === 'edge' ? 10 : 0, zf = D - proud;
    const dt = Math.min(n(p.door_mm, 55), D * 0.2), z0 = zf - dt, gap = Math.min(n(p.gap_mm, 5), 14);
    const base = Math.min(n(p.base_mm, 70), H * 0.15), cr = n(p.corner_mm, 8);
    const body = hex(p.body_colour, '#b9bdc3'), doorC = hex(p.door_colour, '#9aa0a8'), df = fin(p.door_finish), gapC = hex(p.gap_colour, '#1a1b1e');
    // the cabinet, and the dark face behind the doors that shows as the gaps between them
    P.push(boxFrom(-W / 2, 0, 0, W, H, z0, { ...sat(body, df === 'gloss' ? 'gloss' : 'satin'), radius: Math.min(10, cr) }));
    P.push(boxFrom(-W / 2 + 3, base, z0 - 1, W - 6, H - base - 3, 2, sat(gapC, 'matte')));
    // the base grille under the doors
    if (base > 0) {
      const bc = hex(p.base_colour, '#1d1e21');
      P.push(boxFrom(-W / 2 + 4, 0, z0 - 1, W - 8, base, dt * 0.55, sat(bc, 'matte')));
      const slats = Math.max(2, Math.round(base / 18));
      for (let i = 0; i < slats; i++) P.push(boxFrom(-W * 0.4, base * 0.2 + (i * base * 0.6) / slats, z0 + dt * 0.55 - 1, W * 0.8, (base * 0.3) / slats, 1.5, sat(tone(bc, 0.5), 'matte')));
    }
    // the doors: [x, y, w, h, which way it opens (+1 right, -1 left, 0 a drawer)]
    const y0 = base, Hd = H - base, k = Math.min(60, Math.max(10, n(p.split_pct, 28))) / 100, side = s(p.handle_side, 'right') === 'left' ? -1 : 1;
    const doors: { x: number; y: number; w: number; h: number; open: number; freezer?: boolean }[] =
      style === 'single' ? [{ x: -W / 2, y: y0, w: W, h: Hd, open: side }]
      : style === 'top_freezer' ? [{ x: -W / 2, y: y0, w: W, h: Hd * (1 - k), open: side }, { x: -W / 2, y: y0 + Hd * (1 - k), w: W, h: Hd * k, open: side, freezer: true }]
      : style === 'bottom_freezer' ? [{ x: -W / 2, y: y0 + Hd * k, w: W, h: Hd * (1 - k), open: side }, { x: -W / 2, y: y0, w: W, h: Hd * k, open: side, freezer: true }]
      : style === 'french' ? [{ x: -W / 2, y: y0 + Hd * k, w: W / 2, h: Hd * (1 - k), open: 1 }, { x: 0, y: y0 + Hd * k, w: W / 2, h: Hd * (1 - k), open: -1 }, { x: -W / 2, y: y0, w: W, h: Hd * k, open: 0, freezer: true }]
      : [{ x: -W / 2, y: y0, w: W * k, h: Hd, open: 1, freezer: true }, { x: -W / 2 + W * k, y: y0, w: W * (1 - k), h: Hd, open: -1 }];
    const hc = hex(p.handle_colour, '#c9cdd2'), hp = Math.min(95, Math.max(15, n(p.handle_pct, 55))) / 100;
    for (const d of doors) {
      const x = d.x + gap / 2, y = d.y + gap / 2, w = d.w - gap, h = d.h - gap;
      P.push(boxFrom(x, y, z0, w, h, dt, { ...sat(doorC, df), radius: Math.min(cr, w / 4, h / 4) }));
      // the handle, by the opening edge (a drawer's across its top)
      if (handle === 'none') continue;
      if (d.open === 0) {
        const len = w * Math.min(0.85, hp + 0.2), hy = y + h - Math.max(30, h * 0.12);
        if (handle === 'bar') { P.push(cylinder(20, len, [x + w / 2, hy, D - 10], { axis: 'x', ...sat(hc, 'metal'), ...named('Handle bar') })); for (const sx of [-0.42, 0.42]) P.push(boxFrom(x + w / 2 + sx * len - 6, hy - 6, z0 + dt, 12, 12, proud - 10, { ...sat(hc, 'metal'), ...named('Handle stand-off') })); }
        else P.push(boxFrom(x + (w - len) / 2, y + h - 22, z0 + dt - 0.5, len, 12, 1, sat(handle === 'edge' ? hc : tone(doorC, 0.45), handle === 'edge' ? 'metal' : 'matte')));
        continue;
      }
      const ex = d.open > 0 ? x + w : x, inward = -d.open, len = Math.min(h * hp, h - 60);
      // over or under a freezer: the handle sits toward where the doors meet
      const hy = d.freezer && style === 'top_freezer' ? y + 40 : !d.freezer && style === 'bottom_freezer' ? y + 40 : !d.freezer && style === 'top_freezer' ? y + h - 40 - len : y + (h - len) / 2;
      if (handle === 'bar') {
        const hx = ex + inward * 40;
        P.push(cylinder(20, len, [hx, hy + len / 2, D - 10], { ...sat(hc, 'metal'), ...named('Handle bar') }));
        for (const yy of [hy + 16, hy + len - 16]) P.push(boxFrom(hx - 6, yy - 6, z0 + dt, 12, 12, proud - 10, { ...sat(hc, 'metal'), ...named('Handle stand-off') }));
      } else if (handle === 'pocket') {
        P.push(boxFrom(ex + inward * 34 - 9, hy, z0 + dt - 0.5, 18, len, 1, sat(tone(doorC, 0.4), 'matte')));
        P.push(boxFrom(ex + inward * 34 - 3, hy + 4, z0 + dt - 0.2, 6, len - 8, 0.8, sat(hc, 'metal')));
      } else if (handle === 'edge') {
        P.push(boxFrom(d.open > 0 ? ex - 14 : ex, hy, z0 + dt, 14, len, proud, { ...sat(hc, 'metal'), radius: 3, ...named('Handle lip') }));
      } else {
        const ry = d.freezer && style === 'top_freezer' ? y + 6 : y + h - 18;
        P.push(boxFrom(x + w * 0.1, ry, z0 + dt - 0.5, w * 0.8, 12, 1, sat(tone(doorC, 0.45), 'matte')));
      }
    }
    // the dispenser: a dark well in the left door (the freezer side by side), the paddle in it
    const host = style === 'side_by_side' || style === 'french' ? doors[0] : doors.find((d) => !d.freezer)!;
    const hx = host.x + host.w / 2 + (style === 'single' || style.endsWith('freezer') ? -host.w * 0.18 * side : 0);
    let dTop = host.y + host.h * 0.72;
    if (b(p.dispenser)) {
      const dw = Math.min(n(p.dispenser_w_mm, 200), host.w * 0.7), dh = Math.min(n(p.dispenser_h_mm, 300), host.h * 0.4), dc = hex(p.dispenser_colour, '#16171a');
      const dy = host.y + host.h * 0.55 - dh / 2;
      P.push(boxFrom(hx - dw / 2, dy, z0 + dt - 0.6, dw, dh, 1.2, { ...sat(dc, 'gloss'), radius: 6 }));
      P.push(boxFrom(hx - dw * 0.28, dy + dh * 0.22, z0 + dt - 0.2, dw * 0.56, dh * 0.42, 6, sat(tone(dc, 1.12), 'satin')));
      P.push(boxFrom(hx - dw * 0.4, dy + 8, z0 + dt + 0.4, dw * 0.8, 10, 0.6, sat(tone(dc, 1.35), 'metal')));   // the drip tray's grille
      dTop = dy + dh;
    }
    const disp = s(p.display, 'none');
    if (disp !== 'none') {
      const dw = Math.min(120, host.w * 0.32), dh = 46, dx = disp === 'dispenser' ? hx : host.x + host.w / 2, dy = disp === 'dispenser' ? dTop + 14 : host.y + host.h * 0.78;
      readout(P, dx - dw / 2, dy, z0 + dt, dw, dh, hex(p.display_colour, '#4fc3f7'), b(p.digits, true));
    }
    // hinge caps on top of the doors at their hinge side, and a logo on the upper door
    if (b(p.hinges, true)) for (const d of doors) if (d.open !== 0 && d.y + d.h >= H - 1) P.push(boxFrom((d.open > 0 ? d.x + 6 : d.x + d.w - 40), H - 8, z0 + dt - 34, 34, 8, 34, sat(hex(p.hinge_colour, '#c9cdd2'), 'metal')));
    if (b(p.logo, true)) {
      const up = doors.reduce((a, d) => (d.y > a.y ? d : a), doors[0]), lw = Math.min(90, up.w * 0.22);
      const corner = s(p.logo_at, 'centre') === 'corner', right = doors.filter((d) => d.y + d.h >= H - 1).reduce((a, d) => (d.x > a.x ? d : a), up);
      const lx = corner ? right.x + right.w - lw - 40 : style === 'side_by_side' || style === 'french' ? -lw / 2 : up.x + up.w / 2 - lw / 2;
      P.push(boxFrom(lx, up.y + up.h - Math.min(70, up.h * 0.15), z0 + dt - 0.2, lw, 9, 0.8, sat(hex(p.logo_colour, '#e3e5e8'), 'metal')));
    }
    const kept = fitting(P);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${FRIDGE_STYLES.find(([k2]) => k2 === style)?.[1] ?? style}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm, its handles standing proud.`] };
  },
};

// the segments of 1, 2, 3, 4, 5 on a seven-segment display: a, b, c, d, e, f, g
const SEG: Record<string, string> = { '-': 'g', '3': 'abgcd', '4': 'fgbc', '1': 'bc', '8': 'abcdefg' };
/** a display on the face at z: dark glass with a temperature's digits lit (-3 and 4), or lit all over */
function readout(P: Part[], x: number, y: number, z: number, w: number, h: number, lit: string, digits: boolean) {
  if (!digits) { P.push(boxFrom(x, y, z - 0.3, w, h, 1, { color: lit, finish: 'emissive' })); return; }
  P.push(boxFrom(x, y, z - 0.3, w, h, 1, { ...sat('#0a0b0d', 'gloss'), radius: 3 }));
  const dh = h * 0.5, dw = Math.min(dh * 0.55, w * 0.12), t = Math.max(1.2, dh * 0.12), o = { color: lit, finish: 'emissive' as const };
  [...'-3 4'].forEach((ch, i) => {
    if (ch === ' ') return;
    const dx = x + w * 0.12 + i * (dw * 1.6), yb = y + (h - dh) / 2;
    const seg: Record<string, [number, number, number, number]> = {
      a: [dx, yb + dh - t, dw, t], g: [dx, yb + dh / 2 - t / 2, dw, t], d: [dx, yb, dw, t],
      f: [dx, yb + dh / 2, t, dh / 2], b: [dx + dw - t, yb + dh / 2, t, dh / 2], e: [dx, yb, t, dh / 2], c: [dx + dw - t, yb, t, dh / 2],
    };
    for (const k of SEG[ch]) { const [sx, sy, sw, sh] = seg[k]; P.push(boxFrom(sx, sy, z + 0.75, sw, sh, 0.3, o)); }
  });
  // a row of touch keys under the digits
  for (let i = 0; i < 3; i++) P.push(cylinder(6, 0.4, [x + w * (0.25 + i * 0.25), y + h * 0.16, z + 0.8], { axis: 'z', color: lit, finish: 'emissive' }));
}
