// A washing machine or dryer modelled to its product (PD, 15 Nov 2026: "Build the washing machine design type next",
// wave B of docs/3d-next-passes.md). appliance.storeLarge@1 drew a washer as a white box with a round door; this draws
// what tells one from another: front load (a washer, a washer dryer or a dryer: the round door with its ring and dark
// glass, the drum seen through it, the console strip across the top with the detergent drawer, the programme dial, a
// display with its lit digits and touch buttons, a door handle, a service hatch) or top load (the lid with or without
// a glass window, the raised console at the back). Its settings are read off its photos by Claude (the 3D screen's
// Draw to photos with Claude); its size is the stated W x D x H, on its feet.
// Millimetres; x centred, y up from the floor, z from the back (the wall) toward the room.

import { boxFrom, cylinder, measure, type Part, type PartFinish } from '../../ir.js';
import { b, choice, fitting, flag, n, num, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

const sat = (c: string, f: PartFinish = 'satin'): Partial<Part> => ({ color: c, finish: f });
const named = (name: string) => ({ cut: { name, group: 'hardware' as const } });

export const WASHER_KINDS: [string, string][] = [
  ['front', 'Front load: a round door in the front (a washer, a washer dryer, or a dryer with a glass door)'],
  ['top', 'Top load: a lid on top, the console raised at the back'],
];
const FINISHES: [string, string][] = [['satin', 'Satin (painted)'], ['gloss', 'Gloss'], ['metal', 'Brushed steel or a metal look']];
const fin = (v: unknown, d: PartFinish = 'satin'): PartFinish => (['gloss', 'satin', 'metal'].includes(String(v)) ? String(v) as PartFinish : d);

export const washerDesign: GeneratorDef = {
  key: 'appliance.washer@1',
  label: 'Washing machine or dryer, modelled to its product',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 600, d: 560, h: 850 },
  description: 'A washing machine, washer dryer or dryer modelled to its product: front load (the round door, its ring and dark glass, the drum behind, the console with the detergent drawer, dial, display and buttons, the handle and service hatch) or top load (the lid, a glass window, the console at the back). Built to the stated size, in its own colours.',
  params: [
    choice('kind', 'Loads', 'front', WASHER_KINDS),
    colour('body_colour', 'Body colour (hex)', '#eef0f2'),
    choice('body_finish', 'Body finish', 'satin', FINISHES),
    num('corner_mm', 'The body\'s edges rounded, mm', 10, 0, 40, 1),
    colour('front_colour', 'Front panel colour, if it differs from the body (hex; blank for the body\'s)', ''),
    colour('top_colour', 'Top colour (hex)', '#e4e6e9'),
    // the console
    num('console_mm', 'Console: height (front load, the strip across the top; top load, the raised panel at the back)', 120, 40, 260, 1),
    colour('console_colour', 'Console colour (hex; blank for the body\'s)', ''),
    choice('console_finish', 'Console finish', 'gloss', FINISHES),
    flag('drawer', 'Front load: the detergent drawer at the console\'s left', true),
    num('drawer_pct', 'Detergent drawer: % of the width', 32, 15, 45, 1, '%'),
    choice('dial_at', 'Programme dial: where', 'left', [['left', 'Left of the display'], ['centre', 'Centre'], ['right', 'Right'], ['none', 'No dial (touch only)']]),
    num('dial_mm', 'Programme dial: diameter', 70, 30, 110, 1),
    colour('dial_colour', 'Dial colour (hex)', '#c9ccd1'),
    flag('dial_ring', 'A lit or chrome ring round the dial', true),
    colour('ring_colour', 'Dial ring colour (hex)', '#d4d7db'),
    choice('display', 'Display', 'digits', [['digits', 'Lit digits on dark glass'], ['panel', 'A lit panel'], ['none', 'None']]),
    colour('display_colour', 'Display colour when lit (hex)', '#ff9a3c'),
    num('buttons', 'Touch buttons on the console', 6, 0, 12, 1),
    colour('button_colour', 'Button colour (hex)', '#9ea3aa'),
    // the front-load door
    num('door_pct', 'Front load: the door\'s diameter as % of the width', 78, 50, 92, 1, '%'),
    num('door_y_pct', 'Front load: the door\'s centre as % of the height below the console', 55, 35, 70, 1, '%'),
    colour('door_ring_colour', 'Door ring colour (hex)', '#c8ccd2'),
    choice('door_ring_finish', 'Door ring finish', 'metal', FINISHES),
    num('door_ring_mm', 'Door ring: width', 40, 10, 90, 1),
    colour('glass_colour', 'Door glass colour (hex; tinted glass is a dark grey or blue)', '#2a3138'),
    flag('drum', 'The steel drum seen through the glass', true),
    choice('handle', 'Door handle', 'recess', [['recess', 'A recess in the ring at its right'], ['bar', 'A bar on the ring at its right'], ['none', 'None showing']]),
    flag('hatch', 'Front load: the service hatch at the bottom left', true),
    // the top-load lid
    flag('lid_glass', 'Top load: a glass window in the lid', true),
    colour('lid_colour', 'Top load: lid colour (hex)', '#3a3f46'),
    // base and logo
    num('kick_mm', 'The kick plate or feet under the front: height', 25, 0, 120, 1),
    colour('kick_colour', 'Kick plate colour (hex)', '#2b2e33'),
    flag('logo', 'A logo', true),
    colour('logo_colour', 'Logo colour (hex)', '#8a9099'),
    choice('logo_at', 'Logo: where', 'console', [['console', 'On the console'], ['front', 'On the front above the door'], ['door', 'On the door ring at the top']]),
  ],
  hiddenParams: (p) => {
    const top = s(p.kind, 'front') === 'top';
    return [
      ...(top ? ['drawer', 'drawer_pct', 'door_pct', 'door_y_pct', 'door_ring_colour', 'door_ring_finish', 'door_ring_mm', 'glass_colour', 'drum', 'handle', 'hatch'] : ['lid_glass', 'lid_colour']),
      ...(b(p.drawer, true) && !top ? [] : ['drawer_pct']),
      ...(s(p.dial_at, 'left') === 'none' ? ['dial_mm', 'dial_colour', 'dial_ring', 'ring_colour'] : b(p.dial_ring, true) ? [] : ['ring_colour']),
      ...(s(p.display, 'digits') === 'none' ? ['display_colour'] : []), ...(n(p.buttons, 6) ? [] : ['button_colour']),
      ...(n(p.kick_mm, 25) ? [] : ['kick_colour']), ...(b(p.logo, true) ? [] : ['logo_colour', 'logo_at']),
    ];
  },
  slots: [],
  mountFor: () => 'floor',
  build(ctx) {
    const p = ctx.params, W = ctx.dims.w || 600, D = ctx.dims.d || 560, H = ctx.dims.h || 850, P: Part[] = [];
    const top = s(p.kind, 'front') === 'top', cr = n(p.corner_mm, 10);
    const body = hex(p.body_colour, '#eef0f2'), bf = fin(p.body_finish), front = hex(p.front_colour, body), topC = hex(p.top_colour, tone(body, 0.96));
    const kick = Math.min(n(p.kick_mm, 25), H * 0.14), con = Math.min(n(p.console_mm, 120), H * 0.3);
    const conC = hex(p.console_colour, body), cf = fin(p.console_finish, 'gloss');
    const zf = top ? D - 6 : D - 20, Ht = top ? H - con : H;          // a top load's console stands over its top, within the stated height                                  // the front face (a front load's door ring stands proud to D)
    // the body on its kick plate or feet, the top over it, the front panel
    if (kick > 0) {
      const kc = hex(p.kick_colour, '#2b2e33');
      P.push(boxFrom(-W / 2 + 10, 0, 20, W - 20, kick, zf - 30, sat(kc, 'matte')));
      for (const sx of [-1, 1]) P.push(cylinder(40, kick, [sx * (W / 2 - 50), kick / 2, zf - 40], sat(kc, 'matte')));
    }
    P.push(boxFrom(-W / 2, kick, 0, W, Ht - kick - 14, zf - 2, { ...sat(body, bf), radius: Math.min(cr, 20) }));
    P.push(boxFrom(-W / 2, Ht - 14, 0, W, 14, zf, { ...sat(topC, bf === 'metal' ? 'metal' : 'satin'), radius: Math.min(cr, 7) }));
    if (front !== body) P.push(boxFrom(-W / 2 + 2, kick, zf - 2, W - 4, Ht - kick - 14 - (top ? 0 : con), 2, { ...sat(front, bf), radius: Math.min(cr, 12) }));
    const lit = hex(p.display_colour, '#ff9a3c'), btn = hex(p.button_colour, '#9ea3aa'), dialAt = s(p.dial_at, 'left');
    const dialD = Math.min(n(p.dial_mm, 70), con * 0.85), ringOn = b(p.dial_ring, true), ringC = hex(p.ring_colour, '#d4d7db'), dialC = hex(p.dial_colour, '#c9ccd1');

    /** the console's controls along a strip from x0 to x1 at centre height cy, its face at z (facing +z), or tilted up for a top load */
    const controls = (x0: number, x1: number, cy: number, z: number, h: number) => {
      const span = x1 - x0, dx = dialAt === 'left' ? x0 + dialD * 0.75 : dialAt === 'right' ? x1 - dialD * 0.75 : (x0 + x1) / 2;
      if (dialAt !== 'none') {
        if (ringOn) P.push(cylinder(dialD + 10, 2, [dx, cy, z + 1], { axis: 'z', ...sat(ringC, 'metal') }));
        P.push(cylinder(dialD, 18, [dx, cy, z + 9], { axis: 'z', ...sat(dialC, 'metal'), ...named('Programme dial') }));
        P.push(boxFrom(dx - 2, cy + dialD * 0.18, z + 18, 4, dialD * 0.26, 0.6, sat(tone(dialC, 0.45), 'matte')));     // its pointer
      }
      // the display and the buttons share what is left of the strip
      const free0 = dialAt === 'left' ? dx + dialD * 0.9 : x0 + 10, free1 = dialAt === 'right' ? dx - dialD * 0.9 : x1 - 10;
      const parts = dialAt === 'centre' ? [[x0 + 10, dx - dialD * 0.8], [dx + dialD * 0.8, x1 - 10]] : [[free0, free1]];
      const disp = s(p.display, 'digits');
      const [dx0, dx1] = parts[parts.length === 2 ? 0 : 0];
      const dw = Math.min(110, (dx1 - dx0) * (parts.length === 2 ? 0.9 : 0.42)), dh = Math.min(h * 0.55, dw * 0.42);
      const dispX = parts.length === 2 ? dx0 + (dx1 - dx0 - dw) / 2 : dx0 + 6;
      if (disp !== 'none') readout(P, dispX, cy - dh / 2, z, dw, dh, lit, disp === 'digits');
      const nb = Math.round(n(p.buttons, 6));
      if (nb > 0) {
        const [bx0, bx1] = parts.length === 2 ? parts[1] : [dispX + (disp !== 'none' ? dw + 14 : 0), dx1];
        const step = Math.min(34, (bx1 - bx0) / nb), size = Math.min(14, step * 0.6, h * 0.22);
        for (let i = 0; i < nb; i++) {
          P.push(cylinder(size, 1.2, [bx0 + step * (i + 0.5), cy, z + 0.6], { axis: 'z', ...sat(btn, 'satin') }));
          P.push(cylinder(size * 0.35, 0.4, [bx0 + step * (i + 0.5), cy + size * 0.95, z + 0.7], { axis: 'z', color: lit, finish: 'emissive' }));
        }
      }
      void span;
    };

    const logo = (x: number, y: number, z: number, w: number) => P.push(boxFrom(x - w / 2, y, z, w, 9, 0.8, sat(hex(p.logo_colour, '#8a9099'), 'metal')));
    if (!top) {
      // the console strip across the top of the front: the drawer at its left, then the controls
      const cy0 = H - 14 - con;
      P.push(boxFrom(-W / 2 + 2, cy0, zf - 2, W - 4, con - 2, 4, { ...sat(conC, cf), radius: 3 }));
      let x0 = -W / 2 + 14;
      if (b(p.drawer, true)) {
        const dw = W * Math.min(45, Math.max(15, n(p.drawer_pct, 32))) / 100, dh = con * 0.7, dy = cy0 + (con - dh) / 2;
        P.push(boxFrom(x0, dy, zf + 2, dw, dh, 3, { ...sat(tone(conC, 0.97), cf), radius: 3, ...named('Detergent drawer') }));
        P.push(boxFrom(x0 + dw - 46, dy + 6, zf + 4.6, 34, dh - 12, 0.8, sat(tone(conC, 0.6), 'matte')));          // its finger pull
        x0 += dw + 16;
      }
      controls(x0, W / 2 - 14, cy0 + con / 2, zf + 2, con);
      // the door: ring, dark glass, the drum behind it, the handle
      const avail = cy0 - kick, Dd = Math.min(W * Math.min(92, Math.max(50, n(p.door_pct, 78))) / 100, avail * 0.95);
      const cy = kick + avail * (1 - Math.min(70, Math.max(35, n(p.door_y_pct, 55))) / 100);
      const cyc = Math.max(kick + Dd / 2 + 4, Math.min(cy, cy0 - Dd / 2 - 4)), rw = Math.min(n(p.door_ring_mm, 40), Dd * 0.2);
      const rc = hex(p.door_ring_colour, '#c8ccd2'), gl = hex(p.glass_colour, '#2a3138');
      P.push(cylinder(Dd + 8, 4, [0, cyc, zf + 2], { axis: 'z', ...sat(tone(front, 0.75), 'matte') }));               // the gasket's shadow
      P.push(cylinder(Dd, 14, [0, cyc, zf + 9], { axis: 'z', ...sat(rc, fin(p.door_ring_finish, 'metal')), ...named('Door ring') }));
      const gd = Dd - 2 * rw;
      P.push(cylinder(gd, 2, [0, cyc, zf + 17], { axis: 'z', ...sat(gl, 'glass') }));
      if (b(p.drum, true)) {
        // the steel drum seen through the tinted glass: its rim lighter, its back darker, three paddles
        P.push(cylinder(gd * 0.84, 0.4, [0, cyc, zf + 18.2], { axis: 'z', ...sat(tone(gl, 1.35), 'metal') }));
        P.push(cylinder(gd * 0.7, 0.4, [0, cyc, zf + 18.5], { axis: 'z', ...sat(tone(gl, 1.12), 'metal') }));
        P.push(cylinder(gd * 0.42, 0.4, [0, cyc, zf + 18.8], { axis: 'z', ...sat(tone(gl, 0.8), 'gloss') }));
        for (let i = 0; i < 3; i++) { const a = (i * 2 * Math.PI) / 3 + Math.PI / 2, r = gd * 0.28;
          P.push(boxFrom(Math.cos(a) * r - gd * 0.035, cyc + Math.sin(a) * r - gd * 0.035, zf + 18.7, gd * 0.07, gd * 0.07, 0.4, sat(tone(gl, 1.6), 'metal'))); }
      }
      const hd = s(p.handle, 'recess'), hxr = Dd / 2 - rw / 2;
      if (hd === 'recess') P.push(boxFrom(hxr - 8, cyc - Dd * 0.12, zf + 16.4, 16, Dd * 0.24, 0.8, sat(tone(rc, 0.45), 'matte')));
      else if (hd === 'bar') P.push(boxFrom(hxr - 4, cyc - Dd * 0.14, zf + 12, 18, Dd * 0.28, 8, { ...sat(tone(rc, 0.9), 'metal'), radius: 4, ...named('Door handle') }));
      if (b(p.hatch, true)) { const hs = Math.min(110, kick + (cyc - Dd / 2) - kick); if (hs > 40) P.push(boxFrom(-W / 2 + 24, kick + 10, zf + 0.6, Math.min(140, W * 0.22), Math.min(70, hs - 20), 0.8, { ...sat(tone(front, 0.92), bf), radius: 4 })); }
      if (b(p.logo, true)) {
        const at = s(p.logo_at, 'console');
        if (at === 'console') logo(-W / 2 + 14 + (b(p.drawer, true) ? W * 0.16 : 50), cy0 + con * 0.12, zf + 6, 60);
        else if (at === 'door') logo(0, cyc + Dd / 2 - rw * 0.7, zf + 16.4, 60);
        else logo(0, Math.min(cyc + Dd / 2 + 14, cy0 - 18), zf + 0.6, 70);
      }
    } else {
      // top load: the lid over the tub, the console raised at the back, its controls facing the person
      const cd = Math.min(140, D * 0.24), lc = hex(p.lid_colour, '#3a3f46');
      P.push(boxFrom(-W / 2, Ht, 0, W, con, cd, { ...sat(conC, cf), radius: Math.min(cr, 10) }));
      controls(-W / 2 + 20, W / 2 - 20, Ht + con / 2, cd, con);
      const lw = W - 60, ld = zf - cd - 50;
      P.push(boxFrom(-lw / 2, Ht - 1, cd + 20, lw, 6, ld, { ...sat(lc, b(p.lid_glass, true) ? 'glass' : 'gloss'), radius: 14, ...named('Lid') }));
      if (b(p.lid_glass, true)) P.push(boxFrom(-lw * 0.36, Ht + 5, cd + 20 + ld * 0.12, lw * 0.72, 1, ld * 0.72, { ...sat(tone(lc, 0.55), 'glass'), radius: 30 }));
      P.push(boxFrom(-60, Ht + 3, zf - 30, 120, 6, 18, sat(tone(lc, 0.7), 'matte')));                                  // the lid's pull
      if (b(p.logo, true)) logo(0, Ht - 14 - 80, zf + 0.6, 80);
    }
    const kept = fitting(P);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${top ? 'Top load' : 'Front load'}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm on its feet${top ? ', the console over the top' : ''}.`] };
  },
};

// the segments of a seven-segment display: a top, b top right, c bottom right, d bottom, e bottom left, f top left, g middle
const SEG: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '8': 'abcdefg', ':': '' };
/** a display on the face at z: dark glass with a cycle's time lit (1:25), or lit all over */
export function readout(P: Part[], x: number, y: number, z: number, w: number, h: number, lit: string, digits: boolean) {
  if (!digits) { P.push(boxFrom(x, y, z - 0.3, w, h, 1, { color: lit, finish: 'emissive' })); return; }
  P.push(boxFrom(x, y, z - 0.3, w, h, 1, { ...sat('#0a0b0d', 'gloss'), radius: 3 }));
  const dh = h * 0.56, dw = Math.min(dh * 0.55, w * 0.16), t = Math.max(1.2, dh * 0.12), o = { color: lit, finish: 'emissive' as const };
  let dx = x + (w - (dw * 3 + dw * 1.2)) / 2;
  const yb = y + (h - dh) / 2;
  for (const ch of '1:25') {
    if (ch === ':') { for (const yy of [yb + dh * 0.28, yb + dh * 0.66]) P.push(boxFrom(dx + dw * 0.1, yy, z + 0.75, t, t, 0.3, o)); dx += dw * 0.6; continue; }
    const seg: Record<string, [number, number, number, number]> = {
      a: [dx, yb + dh - t, dw, t], g: [dx, yb + dh / 2 - t / 2, dw, t], d: [dx, yb, dw, t],
      f: [dx, yb + dh / 2, t, dh / 2], b: [dx + dw - t, yb + dh / 2, t, dh / 2], e: [dx, yb, t, dh / 2], c: [dx + dw - t, yb, t, dh / 2],
    };
    for (const k of SEG[ch]) { const [sx, sy, sw, sh] = seg[k]; P.push(boxFrom(sx, sy, z + 0.75, sw, sh, 0.3, o)); }
    dx += dw * 1.4;
  }
}
