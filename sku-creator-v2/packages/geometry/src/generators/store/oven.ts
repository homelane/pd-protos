// Ovens, microwaves and OTGs modelled to their product (PD, 14 Nov 2026: "Do ovens, microwaves and OTG", after the TVs:
// detail enough to look like the real product). The store import drew them as a box or one generic appliance shape;
// this draws what tells one from another: a built-in's black-glass fascia over the body that goes into the cabinet, or a
// counter-top body on its feet; the door, its window into the cavity (or a mirror door), bands of steel across it; the
// controls, a strip along the top or a column at the side, with its display, knobs and touch buttons; the handle (a bar
// across the top of the door, a bar down its side, a recess, or none); vents and a logo. Its settings are read off its
// photos by Claude (designs/scripts/photo-3d.ts); its size is the stated W x D x H, its handle and knobs standing proud.
// The detail pass (PD, 14 Nov 2026: "go ahead with the Claude detail pass", the models "sharpened further with more
// accentuation"): the body's corners rounded, the window's printed border and ribbed glass, the racks seen through it,
// the display's lit digits, rings round the knobs, a printed label on the door. Each is off by default, so a model set
// before it is drawn as it was.
// Millimetres; x centred, y up from the floor, z from the back (the wall) toward the room.

import { boxFrom, cylinder, measure, type Part, type PartFinish } from '../../ir.js';
import { b, choice, fitting, flag, n, num, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

const sat = (c: string, f: PartFinish = 'satin'): Partial<Part> => ({ color: c, finish: f });
const named = (name: string) => ({ cut: { name, group: 'hardware' as const } });

export const OVEN_KINDS: [string, string][] = [
  ['builtin', 'Built in: a fascia at the front, the body behind it goes into the cabinet'],
  ['countertop', 'Counter top: a body on its own feet, its door on the front'],
];
export const PANEL_AT: [string, string][] = [['top', 'A control strip along the top'], ['side', 'A control column at the right'], ['none', 'No control panel showing']];
export const HANDLES: [string, string][] = [
  ['bar', 'A bar across the top of the door, on two stand-offs'],
  ['side', 'A bar down the door\'s edge by the controls'],
  ['recess', 'A recess or lip along the door\'s top edge'],
  ['none', 'None: a push button or touch to open'],
];
export const DISPLAYS: [string, string][] = [['none', 'None'], ['small', 'A small digit display'], ['wide', 'A wide screen (a touch display)']];

export const ovenDesign: GeneratorDef = {
  key: 'appliance.oven@1',
  label: 'Oven, microwave or OTG, modelled to its product',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 595, d: 560, h: 595 },
  description: 'A built-in oven, a microwave or an oven toaster grill modelled to its product: a built-in\'s fascia or a counter-top body on feet; the door with its window or mirror, bands across it; the control strip or column with display, knobs and touch buttons; the handle; vents and logo. Built to the stated size, in its own colours.',
  params: [
    choice('kind', 'Built in or on the counter', 'builtin', OVEN_KINDS),
    colour('body_colour', 'Body colour (hex)', '#1b1c1f'),
    colour('front_colour', 'Fascia or door colour (hex)', '#111214'),
    flag('mirror_door', 'A mirror door (a microwave\'s silvered door, no window seen)', false),
    num('window_pct', 'Window into the cavity: % of the door', 62, 0, 95, 1, '%'),
    colour('window_colour', 'Window colour (hex): the dark cavity seen through it', '#2b2d31'),
    num('band_mm', 'Bands of steel across the door, top and bottom (0 for none)', 0, 0, 80, 1),
    colour('band_colour', 'Band colour (hex)', '#b8bcc2'),
    choice('panel', 'Controls', 'top', PANEL_AT),
    num('panel_mm', 'Controls: height of the strip, or width of the column', 90, 20, 220, 1),
    colour('panel_colour', 'Controls colour (hex)', '#0e0f11'),
    choice('display', 'Display', 'small', DISPLAYS),
    colour('display_colour', 'Display colour when lit (hex)', '#3b6fd8'),
    num('knobs', 'Knobs', 2, 0, 4, 1, ''),
    colour('knob_colour', 'Knob colour (hex)', '#9ea3ab'),
    num('buttons', 'Touch buttons', 0, 0, 12, 1, ''),
    choice('handle', 'Handle', 'bar', HANDLES),
    colour('handle_colour', 'Handle colour (hex)', '#c5c9ce'),
    flag('vents', 'Vents on its side', false),
    num('feet_mm', 'Feet: height (counter top)', 18, 0, 60, 1),
    flag('logo', 'A logo on the door', true),
    colour('logo_colour', 'Logo colour (hex)', '#c9ccd1'),
    // the detail pass
    num('corner_mm', 'Counter top: the body\'s corners rounded, mm', 8, 0, 40, 1),
    num('window_border_mm', 'Window: a printed border round it on the door glass, mm (0 for none)', 0, 0, 60, 1),
    colour('window_border_colour', 'Window border colour (hex)', '#0b0c0e'),
    num('window_ribs', 'Window: ribs in the glass, upright (0 for clear glass)', 0, 0, 16, 1, ''),
    num('racks', 'Racks seen through the window', 0, 0, 3, 1, ''),
    flag('digits', 'Lit digits on the display (a clock), the display dark round them', false),
    flag('knob_rings', 'A ring round each knob', false),
    colour('knob_ring_colour', 'Knob ring colour (hex)', '#c9ccd1'),
    flag('door_label', 'A printed label on the door (its capacity or features)', false),
    colour('label_colour', 'Label colour (hex)', '#c9ccd1'),
    choice('logo_at', 'Logo: where on the door\'s bottom edge', 'centre', [['centre', 'Centre'], ['left', 'Left'], ['right', 'Right']]),
    num('door_frame_mm', 'A frame round the door\'s edge, mm (a mirror door\'s rim; 0 for none)', 0, 0, 30, 1),
    colour('door_frame_colour', 'Door frame colour (hex)', '#0b0c0e'),
  ],
  hiddenParams: (p) => [...(s(p.kind, 'builtin') === 'builtin' ? ['feet_mm'] : []), ...(b(p.mirror_door) ? ['window_pct', 'window_colour'] : []), ...(n(p.band_mm) ? [] : ['band_colour']),
    ...(s(p.panel, 'top') === 'none' ? ['panel_mm', 'panel_colour', 'display', 'display_colour', 'knobs', 'knob_colour', 'buttons', 'digits', 'knob_rings', 'knob_ring_colour'] : []),
    ...(s(p.kind, 'builtin') === 'builtin' ? ['corner_mm'] : []), ...(b(p.mirror_door) ? ['window_border_mm', 'window_border_colour', 'window_ribs', 'racks'] : []),
    ...(n(p.window_border_mm) ? [] : ['window_border_colour']), ...(b(p.knob_rings) ? [] : ['knob_ring_colour']), ...(b(p.door_label) ? [] : ['label_colour']),
    ...(b(p.logo, true) ? [] : ['logo_at']), ...(n(p.door_frame_mm) ? [] : ['door_frame_colour'])],
  slots: [],
  mountFor: (p) => (s(p.kind, 'builtin') === 'builtin' ? 'hosted' : 'countertop'),
  build(ctx) {
    const p = ctx.params, W = ctx.dims.w || 595, D = ctx.dims.d || 560, H = ctx.dims.h || 595;
    const builtin = s(p.kind, 'builtin') === 'builtin', P: Part[] = [];
    const body = hex(p.body_colour, '#1b1c1f'), front = hex(p.front_colour, '#111214');
    const feet = builtin ? 0 : Math.min(n(p.feet_mm, 18), H * 0.15), y0 = feet, Hb = H - feet;
    // the handle and knobs stand proud of the front: the body and door keep to the stated depth less them
    const handle = s(p.handle, 'bar'), proud = handle === 'bar' || handle === 'side' ? Math.min(45, D * 0.1) : 0;
    const zf = D - proud, ft = builtin ? 22 : 18;   // the front's face, and its thickness
    // the body: a built-in's goes into the cabinet behind a fascia a little larger than it; a counter-top's is the box
    if (builtin) P.push(boxFrom(-W / 2 + 18, y0 + 10, 0, W - 36, Hb - 20, zf - ft, sat(tone(body, 1.15))));
    else P.push(boxFrom(-W / 2, y0, 0, W, Hb, zf - ft, { ...sat(body), radius: Math.min(n(p.corner_mm, 8), Hb * 0.2, W * 0.2) }));
    // the front: controls and door
    const panel = s(p.panel, 'top'), pm = panel === 'none' ? 0 : Math.min(n(p.panel_mm, 90), panel === 'top' ? Hb * 0.35 : W * 0.4);
    const door = panel === 'side' ? { x: -W / 2, y: y0, w: W - pm, h: Hb } : { x: -W / 2, y: y0, w: W, h: Hb - pm };
    const pnl = panel === 'side' ? { x: W / 2 - pm, y: y0, w: pm, h: Hb } : { x: -W / 2, y: y0 + Hb - pm, w: W, h: pm };
    const z0 = zf - ft;
    P.push(boxFrom(door.x, door.y, z0, door.w, door.h, ft, { ...sat(front, b(p.mirror_door) ? 'metal' : 'gloss'), radius: builtin ? 1 : 4 }));
    // the window into the cavity, centred on the door
    if (!b(p.mirror_door) && n(p.window_pct, 62) > 0) {
      const k = Math.sqrt(Math.min(95, n(p.window_pct, 62)) / 100), ww = door.w * Math.min(0.92, k * 1.05), wh = door.h * Math.min(0.88, k * 0.95);
      const wx = door.x + (door.w - ww) / 2, wy = door.y + (door.h - wh) / 2, wc = hex(p.window_colour, '#2b2d31');
      P.push(boxFrom(wx, wy, zf - 0.5, ww, wh, 1, sat(wc, 'glass')));
      // the racks seen through it: light lines across the cavity, behind the glass
      const racks = Math.round(Math.min(3, Math.max(0, n(p.racks, 0))));
      for (let i = 1; i <= racks; i++) P.push(boxFrom(wx + ww * 0.06, wy + (wh * i) / (racks + 1) - 2, zf + 0.5, ww * 0.88, 4, 0.15, sat(tone(wc, 1.45), 'metal')));
      // ribs in the glass, upright
      const ribs = Math.round(Math.min(16, Math.max(0, n(p.window_ribs, 0))));
      for (let i = 1; i <= ribs; i++) P.push(boxFrom(wx + (ww * i) / (ribs + 1) - 1.5, wy + 6, zf + 0.5, 3, wh - 12, 0.15, sat(tone(wc, 1.25), 'gloss')));
      // a printed border round it on the door glass
      const bm = Math.min(n(p.window_border_mm, 0), (door.w - ww) / 2 - 2, (door.h - wh) / 2 - 2);
      if (bm > 0) {
        const bc = sat(hex(p.window_border_colour, '#0b0c0e'), 'gloss');
        for (const [x, y, w, h] of [[wx - bm, wy - bm, ww + 2 * bm, bm], [wx - bm, wy + wh, ww + 2 * bm, bm], [wx - bm, wy, bm, wh], [wx + ww, wy, bm, wh]] as [number, number, number, number][])
          P.push(boxFrom(x, y, zf - 0.45, w, h, 0.9, bc));
      }
    }
    // a printed label on the door, low on the side away from the handle
    if (b(p.door_label)) {
      const lc = sat(hex(p.label_colour, '#c9ccd1'), 'matte'), lx = door.x + door.w * 0.08, ly = door.y + Math.max(18, door.h * 0.07);
      for (const [dy, f] of [[12, 0.16], [0, 0.11]] as [number, number][]) P.push(boxFrom(lx, ly + dy, zf - 0.15, door.w * f, 5, 0.6, lc));
    }
    // bands of steel across the door
    const band = Math.min(n(p.band_mm, 0), door.h * 0.2);
    if (band > 0) for (const y of [door.y + 4, door.y + door.h - band - 4]) P.push(boxFrom(door.x + 4, y, zf - 0.3, door.w - 8, band, 1, sat(hex(p.band_colour, '#b8bcc2'), 'metal')));
    if (b(p.logo, true)) {
      const lw = Math.min(70, door.w * 0.14), at = s(p.logo_at, 'centre'), lx = at === 'left' ? door.x + door.w * 0.07 : at === 'right' ? door.x + door.w * 0.93 - lw : door.x + door.w / 2 - lw / 2;
      P.push(boxFrom(lx, door.y + Math.max(8, band + 10), zf + 0.6, lw, 7, 0.4, sat(hex(p.logo_colour, '#c9ccd1'), 'metal')));
    }
    // a frame round the door's edge (a mirror door's black rim)
    const fm = Math.min(n(p.door_frame_mm, 0), door.w * 0.12, door.h * 0.12);
    if (fm > 0) {
      const fc = sat(hex(p.door_frame_colour, '#0b0c0e'), 'gloss');
      for (const [x, y, w, h] of [[door.x, door.y, door.w, fm], [door.x, door.y + door.h - fm, door.w, fm], [door.x, door.y + fm, fm, door.h - 2 * fm], [door.x + door.w - fm, door.y + fm, fm, door.h - 2 * fm]] as [number, number, number, number][])
        P.push(boxFrom(x, y, zf - 0.1, w, h, 0.5, fc));
    }
    // the controls: the strip or column, its display, knobs and buttons
    if (panel !== 'none') {
      P.push(boxFrom(pnl.x, pnl.y, z0, pnl.w, pnl.h, ft, { ...sat(hex(p.panel_colour, '#0e0f11'), 'gloss'), radius: builtin ? 1 : 4 }));
      const disp = s(p.display, 'small'), dc = hex(p.display_colour, '#3b6fd8'), kn = Math.round(Math.min(4, Math.max(0, n(p.knobs, 2)))), bt = Math.round(Math.min(12, Math.max(0, n(p.buttons, 0))));
      const kd = Math.min(46, (panel === 'top' ? pnl.h : pnl.w) * 0.55), kc = hex(p.knob_colour, '#9ea3ab');
      if (panel === 'top') {
        const cy = pnl.y + pnl.h / 2;
        if (disp !== 'none') { const dw = disp === 'wide' ? W * 0.3 : W * 0.14, dh = disp === 'wide' ? pnl.h * 0.65 : pnl.h * 0.32; display(P, -dw / 2, cy - dh / 2, zf, dw, dh, dc, b(p.digits)); }
        // knobs at either end of the strip, buttons in a row beside the display
        for (let i = 0; i < kn; i++) { const side = i % 2 ? 1 : -1, step = Math.floor(i / 2); knob(P, side * (W / 2 - 50 - step * (kd + 20)), cy, zf, kd, kc, b(p.knob_rings) ? hex(p.knob_ring_colour, '#c9ccd1') : null); }
        for (let i = 0; i < bt; i++) { const x = (disp === 'wide' ? W * 0.17 : W * 0.09) + 14 + (i % 6) * 22; P.push(cylinder(12, 1.5, [(i < 6 ? 1 : -1) * x, cy, zf], { axis: 'z', ...sat(tone(kc, 1.2), 'gloss') })); }
      } else {
        const cx = pnl.x + pnl.w / 2;
        let y = pnl.y + pnl.h - 30;
        if (disp !== 'none') { const dw = pnl.w * 0.7, dh = disp === 'wide' ? pnl.h * 0.25 : pnl.h * 0.1; y -= dh; display(P, cx - dw / 2, y, zf, dw, dh, dc, b(p.digits)); y -= 20; }
        for (let i = 0; i < bt; i++) { const col = i % 2, row = Math.floor(i / 2); P.push(cylinder(13, 1.5, [cx + (col ? 1 : -1) * pnl.w * 0.2, y - 10 - row * 26, zf], { axis: 'z', ...sat(tone(kc, 1.2), 'gloss') })); }
        if (bt) y -= 10 + Math.ceil(bt / 2) * 26;
        const room = y - pnl.y - 20;
        for (let i = 0; i < kn; i++) knob(P, cx, y - (room / kn) * (i + 0.5), zf, Math.min(kd, room / Math.max(1, kn) * 0.75), kc, b(p.knob_rings) ? hex(p.knob_ring_colour, '#c9ccd1') : null);
      }
    }
    // the handle
    const hc = hex(p.handle_colour, '#c5c9ce');
    if (handle === 'bar') {
      const len = door.w * 0.82, hy = door.y + door.h - Math.max(30, door.h * 0.08);
      P.push(cylinder(18, len, [door.x + door.w / 2, hy, zf + proud - 10], { axis: 'x', ...sat(hc, 'metal'), ...named('Handle bar') }));
      for (const sx of [-1, 1]) P.push(boxFrom(door.x + door.w / 2 + sx * len * 0.42 - 6, hy - 6, zf, 12, 12, proud - 10, { ...sat(hc, 'metal'), ...named('Handle stand-off') }));
    } else if (handle === 'side') {
      const len = door.h * 0.7, hx = door.x + door.w - 30;
      P.push(boxFrom(hx - 7, door.y + (door.h - len) / 2, zf, 14, len, proud, { ...sat(hc, 'metal'), radius: 4, ...named('Handle bar') }));
    } else if (handle === 'recess') {
      P.push(boxFrom(door.x + door.w * 0.1, door.y + door.h - 14, zf - 1, door.w * 0.8, 10, 1, sat(tone(front, 0.6))));
    }
    // vents on the right side, near the top; feet under a counter-top body
    if (b(p.vents)) for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) P.push(boxFrom(sx > 0 ? W / 2 : -W / 2 - 1, y0 + Hb * 0.55 + i * 12, D * 0.25, 1, 5, D * 0.45, sat(tone(body, 0.55))));
    if (feet > 0) for (const sx of [-1, 1]) for (const z of [40, zf - ft - 40]) P.push(cylinder(28, feet, [sx * (W / 2 - 40), feet / 2, z], { ...sat('#141414'), ...named('Leg (foot)') }));
    const kept = fitting(P);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${builtin ? 'Built in' : 'On the counter'}, controls ${panel === 'side' ? 'at the side' : panel === 'top' ? 'along the top' : 'hidden'}, ${b(p.mirror_door) ? 'a mirror door' : 'a window in its door'}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm.`] };
  },
};

/** a knob proud of the face at z, with a ring round it on the panel if it has one */
function knob(P: Part[], x: number, y: number, z: number, d: number, c: string, ring: string | null) {
  if (ring) P.push(cylinder(d * 1.32, 1.2, [x, y, z + 0.1], { axis: 'z', ...sat(ring, 'metal') }));
  P.push(cylinder(d, 22, [x, y, z + 11], { axis: 'z', ...sat(c, 'metal'), ...named('Knob') }));
  P.push(boxFrom(x - 2, y + d * 0.12, z + 22, 4, d * 0.3, 0.6, sat(tone(c, 0.45), 'matte')));   // its pointer
}

// the segments of 1, 2, 3, 0 on a seven-segment display: a, b, c, d, e, f, g
const SEG: Record<string, string> = { '1': 'bc', '2': 'abged', '3': 'abgcd', '0': 'abcdef' };
/** a display on the face at z: lit all over, or dark glass with a clock's digits lit (12:30) */
function display(P: Part[], x: number, y: number, z: number, w: number, h: number, lit: string, digits: boolean) {
  if (!digits) { P.push(boxFrom(x, y, z - 0.3, w, h, 1, { color: lit, finish: 'emissive' })); return; }
  P.push(boxFrom(x, y, z - 0.3, w, h, 1, sat('#08090b', 'gloss')));
  // digits in proportion: as wide as the display allows, never taller than 1.8 times their width
  const dw0 = w * 0.17, dh = Math.min(h * 0.62, dw0 * 1.8), dw = Math.min(dh * 0.55, dw0), t = Math.max(1.2, dh * 0.1), gapX = dw * 0.45;
  const total = dw * 4 + gapX * 4, x0 = x + (w - total) / 2, yb = y + (h - dh) / 2, o = { color: lit, finish: 'emissive' as const };
  [...'1230'].forEach((ch, i) => {
    const dx = x0 + i * (dw + gapX) + (i >= 2 ? gapX : 0), on = SEG[ch];
    const seg: Record<string, [number, number, number, number]> = {
      a: [dx, yb + dh - t, dw, t], g: [dx, yb + dh / 2 - t / 2, dw, t], d: [dx, yb, dw, t],
      f: [dx, yb + dh / 2, t, dh / 2], b: [dx + dw - t, yb + dh / 2, t, dh / 2], e: [dx, yb, t, dh / 2], c: [dx + dw - t, yb, t, dh / 2],
    };
    for (const k of on) { const [sx, sy, sw, sh] = seg[k]; P.push(boxFrom(sx, sy, z + 0.75, sw, sh, 0.3, o)); }
  });
  for (const dy of [0.3, 0.65]) P.push(boxFrom(x0 + 2 * (dw + gapX) + gapX * 0.2, yb + dh * dy, z + 0.75, t, t, 0.3, o));   // the colon
}
