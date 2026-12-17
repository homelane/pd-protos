// A water purifier modelled to its product (PD, 15 Nov 2026: "continue the same loop for 4 to 5 more categories", wave
// B of docs/3d-next-passes.md). The stand-ins drew one as a box; this draws what tells one from another: the body on the
// wall (squared or rounded, its front panel in a second colour), the tank window with the water seen in it, the status
// lights or a display, the dispensing tap (a lever, a push button or a spout) over its drip tray, a top cover, a logo.
// Its settings are read off its photos by Claude; its size is the stated W x D x H.
// Millimetres; x centred, y up from the bottom, z from the wall toward the room.

import { boxFrom, cylinder, measure, type Part, type PartFinish } from '../../ir.js';
import { b, choice, fitting, flag, n, num, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';
import { readout } from './washer.js';

const sat = (c: string, f: PartFinish = 'satin'): Partial<Part> => ({ color: c, finish: f });
const named = (name: string) => ({ cut: { name, group: 'hardware' as const } });

export const purifierDesign: GeneratorDef = {
  key: 'appliance.purifier@1',
  label: 'Water purifier, modelled to its product',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 300, d: 250, h: 480 },
  description: 'A water purifier modelled to its product: the body on the wall and its front panel, the tank window with the water in it, the status lights or display, the tap over its drip tray, the top cover and logo. Built to the stated size, in its own colours.',
  params: [
    colour('body_colour', 'Body colour (hex)', '#eceef0'),
    choice('body_finish', 'Body finish', 'gloss', [['gloss', 'Gloss'], ['satin', 'Satin or matte'], ['metal', 'A metal look']]),
    num('corner_mm', 'The body\'s edges rounded, mm', 30, 0, 120, 1),
    colour('panel_colour', 'Front panel colour (hex; blank for the body\'s)', ''),
    choice('panel_finish', 'Front panel finish', 'gloss', [['gloss', 'Gloss or glass'], ['satin', 'Satin'], ['metal', 'A metal look']]),
    num('panel_pct', 'Front panel: % of the front\'s height (from the top)', 70, 20, 100, 1, '%'),
    choice('window', 'Tank window', 'front', [['front', 'In the front'], ['side', 'In the left side'], ['none', 'None']]),
    num('window_w_pct', 'Tank window: % of the width', 40, 10, 90, 1, '%'),
    num('window_h_pct', 'Tank window: % of the height', 30, 10, 70, 1, '%'),
    colour('water_colour', 'The water seen in the tank (hex)', '#7fb7e0'),
    choice('status', 'Status', 'lights', [['lights', 'A row of small lights'], ['display', 'A display with lit digits'], ['none', 'None']]),
    colour('status_colour', 'Status lights colour (hex)', '#3fa9f5'),
    num('lights', 'How many status lights', 4, 1, 8, 1),
    choice('tap', 'Tap', 'lever', [['lever', 'A lever on a spout'], ['button', 'A push button over a spout'], ['paddle', 'A paddle under the spout, pushed with a glass'], ['spout', 'A spout alone']]),
    num('taps', 'How many dispensing heads (two: normal and hot, side by side)', 1, 1, 2, 1),
    colour('tap2_colour', 'The second head\'s paddle or button colour (hex; hot water is often red)', '#d23c3c'),
    colour('tap1_mark', 'The first head\'s paddle or button colour (hex; blank for the tap\'s)', ''),
    flag('light_bar', 'A lit bar along the lower front, running into the tap', false),
    colour('tap_colour', 'Tap colour (hex)', '#d7dadf'),
    num('tap_y_pct', 'Tap: its height as % of the body\'s, from the bottom', 22, 5, 60, 1, '%'),
    flag('tray', 'A drip tray under the tap', true),
    colour('top_colour', 'Top cover colour (hex; blank for the body\'s)', ''),
    flag('logo', 'A logo', true),
    colour('logo_colour', 'Logo colour (hex)', '#3a3e44'),
  ],
  hiddenParams: (p) => [
    ...(s(p.window, 'front') === 'none' ? ['window_w_pct', 'window_h_pct', 'water_colour'] : []),
    ...(s(p.status, 'lights') === 'none' ? ['status_colour', 'lights'] : s(p.status, 'lights') === 'display' ? ['lights'] : []),
    ...(b(p.logo, true) ? [] : ['logo_colour']), ...(n(p.taps, 1) > 1 ? [] : ['tap2_colour']),
  ],
  slots: [],
  mountFor: () => 'wall',
  build(ctx) {
    const p = ctx.params, W = ctx.dims.w || 300, D = ctx.dims.d || 250, H = ctx.dims.h || 480, P: Part[] = [];
    const body = hex(p.body_colour, '#eceef0'), bf = (['gloss', 'satin', 'metal'].includes(s(p.body_finish)) ? s(p.body_finish) : 'gloss') as PartFinish;
    const cr = Math.min(n(p.corner_mm, 30), W / 2.5, D / 2.5), tapOut = 34, Db = D - tapOut, zf = Db;
    const tap = s(p.tap, 'lever'), tc = hex(p.tap_colour, '#d7dadf'), ty = H * Math.min(60, Math.max(5, n(p.tap_y_pct, 22))) / 100;
    // the body, its top cover, its front panel
    P.push(boxFrom(-W / 2, 0, 0, W, H - 14, Db, { ...sat(body, bf), radius: cr }));
    P.push(boxFrom(-W / 2 + 4, H - 16, 4, W - 8, 16, Db - 8, { ...sat(hex(p.top_colour, tone(body, 0.94)), bf), radius: Math.min(cr, 30) }));
    const pc = hex(p.panel_colour, body), ph = (H - 16) * Math.min(100, Math.max(20, n(p.panel_pct, 70))) / 100;
    if (pc !== body) P.push(boxFrom(-W / 2 + Math.min(cr, 20) * 0.4, H - 16 - ph, zf - 1, W - Math.min(cr, 20) * 0.8, ph, 3, { ...sat(pc, (s(p.panel_finish, 'gloss') as PartFinish)), radius: Math.min(cr * 0.6, 30), ...named('Front panel') }));
    const zp = zf + (pc !== body ? 2.2 : 0.2);
    // the tank window: the water in its lower part
    const win = s(p.window, 'front');
    if (win !== 'none') {
      const ww = (win === 'side' ? Db : W) * Math.min(90, Math.max(10, n(p.window_w_pct, 40))) / 100, wh = H * Math.min(70, Math.max(10, n(p.window_h_pct, 30))) / 100;
      const wy = H * 0.52 - wh / 2, wc = hex(p.water_colour, '#7fb7e0');
      if (win === 'front') {
        P.push(boxFrom(-ww / 2, wy, zp, ww, wh, 1, { ...sat(tone(wc, 1.5), 'glass'), radius: 8 }));
        P.push(boxFrom(-ww / 2 + 3, wy + 3, zp + 0.6, ww - 6, wh * 0.6, 0.6, { ...sat(wc, 'glass'), radius: 6 }));
      } else {
        P.push(boxFrom(-W / 2 - 0.8, wy, Db / 2 - ww / 2, 1, wh, ww, { ...sat(tone(wc, 1.5), 'glass'), radius: 8 }));
        P.push(boxFrom(-W / 2 - 1.4, wy + 3, Db / 2 - ww / 2 + 3, 0.6, wh * 0.6, ww - 6, { ...sat(wc, 'glass'), radius: 6 }));
      }
    }
    // the status lights or display, high on the front
    const st = s(p.status, 'lights'), sc = hex(p.status_colour, '#3fa9f5'), sy = H * 0.83;
    if (st === 'display') readout(P, -W * 0.18, sy - 14, zp, W * 0.36, 28, sc, true);
    else if (st === 'lights') {
      const nl = Math.round(n(p.lights, 4)), step = Math.min(30, (W * 0.7) / nl);
      for (let i = 0; i < nl; i++) P.push(cylinder(9, 0.6, [-(step * nl) / 2 + step * (i + 0.5), sy, zp + 0.3], { axis: 'z', color: sc, finish: 'emissive' }));
    }
    // the tap (or two side by side): a spout from the front, a lever, button or paddle with it, the drip tray under them
    const nt = Math.round(Math.min(2, Math.max(1, n(p.taps, 1)))), mark1 = hex(p.tap1_mark, tone(tc, 0.85)), mark2 = hex(p.tap2_colour, '#d23c3c');
    for (let i = 0; i < nt; i++) {
      const x = nt === 2 ? (i ? 1 : -1) * Math.min(W * 0.2, 60) : 0, mk = i ? mark2 : mark1;
      P.push(boxFrom(x - 18, ty, zf - 4, 36, 22, tapOut, { ...sat(tc, 'metal'), radius: 8, ...named('Spout') }));
      P.push(cylinder(10, 14, [x, ty - 7, zf + tapOut - 14], sat(tc, 'metal')));
      if (tap === 'lever') P.push(boxFrom(x - 8, ty + 22, zf + tapOut - 30, 16, 26, 28, { ...sat(mk, 'metal'), radius: 5, ...named('Lever') }));
      else if (tap === 'button') P.push(cylinder(26, 10, [x, ty + 27, zf + tapOut - 16], { ...sat(mk, 'satin'), ...named('Push button') }));
      else if (tap === 'paddle') P.push(boxFrom(x - 14, ty - 60, zf + 2, 28, 46, 6, { ...sat(mk, 'gloss'), radius: 6, ...named('Paddle') }));
    }
    if (b(p.light_bar)) P.push(boxFrom(-W * 0.38, ty + 8, zp + 0.4, W * 0.76 - 0, 6, 0.6, { color: hex(p.status_colour, '#3fa9f5'), finish: 'emissive' }));
    if (b(p.tray, true)) P.push(boxFrom(-W * 0.3, 2, zf - 10, W * 0.6, 14, tapOut + 10, { ...sat(tone(body, 0.8), 'satin'), radius: 6, ...named('Drip tray') }));
    if (b(p.logo, true)) P.push(boxFrom(-35, H * 0.72, zp + 0.2, 70, 10, 0.8, sat(hex(p.logo_colour, '#3a3e44'), 'metal')));
    const kept = fitting(P);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`Built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm on the wall, its tap standing out to the stated depth.`] };
  },
};
