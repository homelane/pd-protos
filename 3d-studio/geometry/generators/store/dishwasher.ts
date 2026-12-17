// A dishwasher modelled to its product (PD, 15 Nov 2026: "Build the dishwasher design type next", wave B of
// docs/3d-next-passes.md). appliance.storeLarge@1 drew a dishwasher as a plain box; this draws what tells one from
// another: free standing (a worktop over the body, the door with its control strip across the top), semi-integrated
// (the control strip showing over a kitchen panel that takes the cabinets' finish) or fully integrated (the panel alone,
// its controls hidden on the door's top edge); the door's finish and rounded edges, the handle (a bar on stand-offs, a
// pocket, a recess under the strip, or none), the display with its lit digits, buttons and a dial, the kick plate, a logo.
// Its settings are read off its photos by Claude (the 3D screen's Draw to photos with Claude); its size is the stated
// W x D x H.
// Millimetres; x centred, y up from the floor, z from the back (the wall) toward the room.

import { boxFrom, cylinder, measure, type Part, type PartFinish } from '../../ir.js';
import { b, choice, fitting, flag, n, num, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';
import { readout } from './washer.js';

const sat = (c: string, f: PartFinish = 'satin'): Partial<Part> => ({ color: c, finish: f });
const named = (name: string) => ({ cut: { name, group: 'hardware' as const } });

export const DISHWASHER_KINDS: [string, string][] = [
  ['free', 'Free standing: a worktop over the body, the door with its control strip'],
  ['semi', 'Semi-integrated: the control strip showing over a kitchen panel in the cabinets\' finish'],
  ['full', 'Fully integrated: a kitchen panel alone, the controls hidden on the door\'s top edge'],
];
const FINISHES: [string, string][] = [['metal', 'Brushed steel or a metal look'], ['gloss', 'Gloss (glass or a glossy paint)'], ['satin', 'Satin']];
const fin = (v: unknown, d: PartFinish = 'metal'): PartFinish => (['gloss', 'satin', 'metal'].includes(String(v)) ? String(v) as PartFinish : d);

export const dishwasherDesign: GeneratorDef = {
  key: 'appliance.dishwasher@1',
  label: 'Dishwasher, modelled to its product',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 600, d: 600, h: 850 },
  description: 'A dishwasher modelled to its product: free standing (a worktop, the door with its control strip), semi-integrated (the strip over a kitchen panel) or fully integrated (the panel alone); the door\'s finish and edges, the handle, the display, buttons and dial, the kick plate and logo. Built to the stated size, in its own colours.',
  params: [
    choice('kind', 'Kind', 'free', DISHWASHER_KINDS),
    colour('body_colour', 'Body sides colour (hex)', '#b9bdc3'),
    colour('door_colour', 'Door colour (hex; for an integrated one, the kitchen panel\'s)', '#a7acb3'),
    choice('door_finish', 'Door finish', 'metal', FINISHES),
    num('corner_mm', 'The door\'s edges rounded, mm', 4, 0, 30, 1),
    flag('worktop', 'Free standing: a worktop over the body', true),
    colour('worktop_colour', 'Worktop colour (hex)', '#c9cdd2'),
    num('strip_mm', 'Control strip: height (free standing and semi-integrated)', 90, 40, 180, 1),
    colour('strip_colour', 'Control strip colour (hex; blank for the door\'s)', ''),
    choice('strip_finish', 'Control strip finish', 'metal', FINISHES),
    choice('display', 'Display', 'digits', [['digits', 'Lit digits on dark glass'], ['panel', 'A lit panel'], ['none', 'None']]),
    colour('display_colour', 'Display colour when lit (hex)', '#ffffff'),
    choice('display_at', 'Display: where on the strip', 'centre', [['left', 'Left'], ['centre', 'Centre'], ['right', 'Right']]),
    num('buttons', 'Buttons on the strip', 6, 0, 12, 1),
    colour('button_colour', 'Button colour (hex)', '#3a3e44'),
    flag('dial', 'A programme dial on the strip', false),
    colour('dial_colour', 'Dial colour (hex)', '#c9ccd1'),
    choice('handle', 'Handle', 'bar', [['bar', 'A bar across the door on two stand-offs'], ['pocket', 'A pocket: a groove set into the door at the top'], ['recess', 'A recess under the control strip'], ['panel', 'A dark glass panel set into the strip holding the display and keys, a pull tray under it'], ['none', 'None showing (push to open)']]),
    colour('panel_colour', 'Glass panel colour (hex), for a panel handle', '#121417'),
    num('handle_pct', 'Handle (or glass panel) length: % of the width', 70, 20, 95, 1, '%'),
    colour('handle_colour', 'Handle colour (hex)', '#c9cdd2'),
    num('kick_mm', 'Kick plate: height', 90, 0, 180, 1),
    colour('kick_colour', 'Kick plate colour (hex)', '#2a2d31'),
    flag('logo', 'A logo', true),
    colour('logo_colour', 'Logo colour (hex)', '#2f3338'),
    choice('logo_at', 'Logo: where', 'strip', [['strip', 'On the control strip, left'], ['door', 'On the door under the strip']]),
  ],
  hiddenParams: (p) => {
    const k = s(p.kind, 'free');
    return [
      ...(k === 'free' ? [] : ['worktop', 'worktop_colour']), ...(k !== 'free' || b(p.worktop, true) ? [] : ['worktop_colour']),
      ...(k === 'full' ? ['strip_mm', 'strip_colour', 'strip_finish', 'display_at', 'dial', 'dial_colour', 'logo', 'logo_colour', 'logo_at'] : []),
      ...(s(p.display, 'digits') === 'none' ? ['display_colour', 'display_at'] : []), ...(n(p.buttons, 6) ? [] : ['button_colour']),
      ...(b(p.dial) ? [] : ['dial_colour']), ...(s(p.handle, 'bar') === 'none' ? ['handle_pct', 'handle_colour'] : []), ...(s(p.handle, 'bar') === 'panel' ? [] : ['panel_colour']),
      ...(n(p.kick_mm, 90) ? [] : ['kick_colour']), ...(b(p.logo, true) ? [] : ['logo_colour', 'logo_at']),
    ];
  },
  slots: [],
  mountFor: () => 'floor',
  build(ctx) {
    const p = ctx.params, W = ctx.dims.w || 600, D = ctx.dims.d || 600, H = ctx.dims.h || 850, P: Part[] = [];
    const kind = s(p.kind, 'free'), handle = s(p.handle, 'bar');
    const body = hex(p.body_colour, '#b9bdc3'), doorC = hex(p.door_colour, '#a7acb3'), df = fin(p.door_finish), cr = n(p.corner_mm, 4);
    const proud = Math.max(handle === 'bar' ? 34 : handle === 'panel' ? 8 : 0, b(p.dial) && kind !== 'full' ? 17 : 0), dt = 22, zf = D - proud - 1, z0 = zf - dt;
    const kick = Math.min(n(p.kick_mm, 90), H * 0.2), top = kind === 'free' && b(p.worktop, true) ? 20 : 0;
    // the body (an integrated one is housed in the cabinets, so its sides show only as a dark frame) and the worktop
    P.push(boxFrom(-W / 2, kick, 0, W, H - kick - top, z0, { ...sat(kind === 'free' ? body : '#3a3d42', 'satin'), radius: Math.min(cr, 6) }));
    if (top) P.push(boxFrom(-W / 2, H - top, 0, W, top, zf, { ...sat(hex(p.worktop_colour, '#c9cdd2'), 'satin'), radius: 4 }));
    if (kick > 0) P.push(boxFrom(-W / 2 + 6, 0, 30, W - 12, kick, z0 - 30 + (kind === 'free' ? 0 : dt * 0.5), sat(hex(p.kick_colour, '#2a2d31'), 'matte')));
    // the door: a strip over a panel (free standing and semi-integrated), or the panel alone (fully integrated)
    const dy0 = kick + 3, dy1 = H - top - (kind === 'full' ? 0 : 2), stripH = kind === 'full' ? 0 : Math.min(n(p.strip_mm, 90), (dy1 - dy0) * 0.25);
    const stripC = hex(p.strip_colour, doorC), sf = fin(p.strip_finish, df);
    const panelTop = dy1 - stripH - (stripH ? 3 : 0);
    P.push(boxFrom(-W / 2 + 2, dy0, z0, W - 4, panelTop - dy0, dt, { ...sat(doorC, kind === 'free' ? df : fin(p.door_finish, 'satin')), radius: Math.min(cr, 20), ...named('Door') }));
    const zs = z0 + dt;
    if (stripH) {
      P.push(boxFrom(-W / 2 + 2, panelTop + 3, z0, W - 4, stripH, dt, { ...sat(stripC, sf), radius: Math.min(cr, 8), ...named('Control strip') }));
      P.push(boxFrom(-W / 2 + 4, panelTop, z0 + 2, W - 8, 3, dt - 4, sat(tone(stripC, 0.35), 'matte')));            // the gap under the strip
      // the strip's controls: display, buttons, dial, logo
      // a panel handle: dark glass set into the strip's middle holding the display and keys, a pull tray under it
      const pan = handle === 'panel', pw = W * Math.min(95, Math.max(20, n(p.handle_pct, 70))) / 100;
      const gy0 = panelTop + 3 + stripH * 0.4, gh = stripH * 0.5;
      if (pan) {
        P.push(boxFrom(-pw / 2, gy0, zs - 0.4, pw, gh, 1.4, { ...sat(hex(p.panel_colour, '#121417'), 'gloss'), radius: 3, ...named('Control panel') }));
        const ty = panelTop + 3 + stripH * 0.06, th = stripH * 0.28, hcol = hex(p.handle_colour, '#c9cdd2');
        P.push(boxFrom(-pw / 2, ty, zs - 0.5, pw, th, 1, sat(tone(stripC, 0.3), 'matte')));                                // the tray's shadow
        P.push(boxFrom(-pw / 2 + 4, ty, zs, pw - 8, 8, 7, { ...sat(hcol, 'metal'), radius: 2, ...named('Pull') }));          // its lip
      }
      const cy = pan ? gy0 + gh / 2 : panelTop + 3 + stripH / 2, lit = hex(p.display_colour, '#ffffff'), disp = s(p.display, 'digits'), at = pan ? 'centre' : s(p.display_at, 'centre');
      const dw = Math.min(120, W * 0.2, pan ? pw * 0.3 : Infinity), dh = Math.min(pan ? gh * 0.7 : stripH * 0.5, dw * 0.4);
      const logoOn = b(p.logo, true) && s(p.logo_at, 'strip') === 'strip', lw = Math.min(80, W * 0.14);
      const dx = at === 'left' ? -W / 2 + 40 + (logoOn ? lw + 24 : 0) : at === 'right' ? W / 2 - 40 - dw : -dw / 2;
      if (disp !== 'none') readout(P, dx, cy - dh / 2, zs, dw, dh, lit, disp === 'digits');
      const nb = Math.round(n(p.buttons, 6)), bc = hex(p.button_colour, '#3a3e44');
      if (nb > 0) {
        // the buttons beside the display: to its right (a display at the left or centre, half on each side in the centre), or to its left
        const size = Math.min(14, pan ? gh * 0.4 : stripH * 0.22), step = pan ? Math.min(34, (pw / 2 - dw / 2 - 30) / Math.ceil(nb / 2)) : 34, xs: number[] = [];
        if (at === 'centre') { const r = Math.ceil(nb / 2); for (let i = 0; i < nb; i++) xs.push(i < r ? dw / 2 + 24 + step * (i + 0.5) : -(dw / 2 + 24 + step * (i - r + 0.5))); }
        else if (at === 'left') for (let i = 0; i < nb; i++) xs.push(dx + dw + 24 + step * (i + 0.5));
        else for (let i = 0; i < nb; i++) xs.push(dx - 24 - step * (i + 0.5));
        for (const xx of xs.filter((x) => Math.abs(x) < (pan ? pw / 2 - 8 : W / 2 - 20))) {
          P.push(pan ? cylinder(size * 0.7, 0.4, [xx, cy, zs + 1.2], { axis: 'z', color: lit, finish: 'emissive' }) : cylinder(size, 1.2, [xx, cy, zs + 0.6], { axis: 'z', ...sat(bc, 'satin') }));
          if (!pan) P.push(cylinder(4, 0.4, [xx, cy + size, zs + 0.7], { axis: 'z', color: lit, finish: 'emissive' }));
        }
      }
      if (b(p.dial)) {
        const dd = Math.min(stripH * 0.75, 60), dxx = at === 'right' ? -W / 2 + 60 : W / 2 - 60;
        P.push(cylinder(dd + 8, 2, [dxx, cy, zs + 1], { axis: 'z', ...sat('#d4d7db', 'metal') }));
        P.push(cylinder(dd, 16, [dxx, cy, zs + 8], { axis: 'z', ...sat(hex(p.dial_colour, '#c9ccd1'), 'metal'), ...named('Programme dial') }));
      }
      if (logoOn) P.push(boxFrom(-W / 2 + 36, cy - 4.5, zs + 0.2, lw, 9, 0.8, sat(hex(p.logo_colour, '#2f3338'), 'metal')));
    } else {
      // fully integrated: the controls on the door's top edge, a thin dark line seen from the front
      P.push(boxFrom(-W / 2 + 8, dy1 - 4, z0 + 4, W - 16, 4, dt - 8, sat('#1c1e21', 'gloss')));
    }
    // a fully integrated door is the kitchen's own panel: no logo on it
    if (b(p.logo, true) && kind !== 'full' && s(p.logo_at, 'strip') === 'door') P.push(boxFrom(-35, panelTop - 70, zs + 0.2, 70, 9, 0.8, sat(hex(p.logo_colour, '#2f3338'), 'metal')));
    // the handle
    const hc = hex(p.handle_colour, '#c9cdd2'), len = W * Math.min(95, Math.max(20, n(p.handle_pct, 70))) / 100, hy = panelTop - Math.min(60, (panelTop - dy0) * 0.1);
    if (handle === 'bar') {
      P.push(cylinder(18, len, [0, hy, D - 10], { axis: 'x', ...sat(hc, 'metal'), ...named('Handle bar') }));
      for (const sx of [-0.42, 0.42]) P.push(boxFrom(sx * len - 6, hy - 6, zs, 12, 12, proud - 10, { ...sat(hc, 'metal'), ...named('Handle stand-off') }));
    } else if (handle === 'pocket') {
      P.push(boxFrom(-len / 2, hy - 9, zs - 0.5, len, 18, 1, sat(tone(doorC, 0.4), 'matte')));
      P.push(boxFrom(-len / 2 + 4, hy - 3, zs - 0.2, len - 8, 6, 0.8, sat(hc, 'metal')));
    } else if (handle === 'recess') {
      P.push(boxFrom(-len / 2, panelTop - 16, zs - 0.5, len, 14, 1, sat(tone(doorC, 0.35), 'matte')));
    }
    const kept = fitting(P);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${DISHWASHER_KINDS.find(([k2]) => k2 === kind)?.[1] ?? kind}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm${proud ? ', its handle standing proud' : ''}.`] };
  },
};
