// A small countertop appliance modelled to its product (PD, 16 Nov 2026: "Fix the pending items": the HomeLane Store's
// small appliances the appliance pass could not draw, with no design type for them). One type for the shapes they come
// in, each with what tells one from another: a box (an air fryer and its drawer, an electric tandoor, a dough kneader, a
// waste recycler), a motor base with a jar on it (a mixer grinder, a juicer and its hopper), a kettle (its body, spout,
// handle and the base it sits on), a stick (a hand blender on its stand). Its settings are read off its photos by
// Claude; its size is the stated W x D x H.
// Millimetres; x centred, y up from the counter, z from the back toward the front.

import { boxFrom, cylinder, measure, type Part, type PartFinish } from '../../ir.js';
import { b, choice, fitting, flag, n, num, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';
import { readout } from './washer.js';

const fin = (v: unknown, d: PartFinish): PartFinish => (['gloss', 'satin', 'metal'].includes(String(v)) ? String(v) as PartFinish : d);
const named = (name: string) => ({ cut: { name, group: 'hardware' as const } });

export const countertopDesign: GeneratorDef = {
  key: 'appliance.countertop@1',
  label: 'Countertop appliance, modelled to its product',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 300, d: 300, h: 350 },
  description: 'A small appliance on the counter modelled to its product: a box (an air fryer and its drawer, a tandoor, a kneader), a motor base with its jar (a mixer grinder, a juicer), a kettle on its base, or a hand blender on its stand; its controls, window, handle and lid.',
  params: [
    choice('shape', 'Shape', 'box', [['box', 'A box (an air fryer, tandoor, kneader, recycler)'], ['jar', 'A motor base with a jar on it (a mixer grinder, juicer)'], ['kettle', 'A kettle on its base'], ['stick', 'A hand blender on its stand']]),
    colour('body_colour', 'Body colour (hex)', '#2b2d30'),
    choice('body_finish', 'Body finish', 'satin', [['gloss', 'Gloss'], ['satin', 'Satin or matte'], ['metal', 'A metal look']]),
    num('corner_mm', 'The body\'s edges rounded, mm', 30, 0, 150, 1),
    colour('accent_colour', 'Accent colour: a band, the drawer\'s handle, the lid (hex)', '#9a9da2'),
    choice('controls', 'Controls', 'display', [['display', 'A display with lit digits'], ['dial', 'A dial'], ['buttons', 'A row of buttons'], ['none', 'None seen']]),
    choice('controls_at', 'Where the controls are', 'top', [['top', 'On top, at the front'], ['front', 'On the front']]),
    colour('controls_colour', 'Display or buttons colour (hex)', '#ff8a3c'),
    flag('drawer', 'Box: a pull-out drawer in the front, with its handle (an air fryer)', false),
    flag('window', 'Box: a glass window in the front', false),
    num('jar_pct', 'Jar or hopper: its height as % of the whole', 55, 20, 75, 1, '%'),
    colour('jar_colour', 'Jar colour (hex; a clear jar\'s tint)', '#cfd6dc'),
    choice('jar_finish', 'Jar finish', 'glass', [['glass', 'Clear (glass or plastic)'], ['metal', 'Steel'], ['satin', 'Coloured plastic']]),
    num('jars', 'Mixer: jars standing beside it (0 to 3)', 0, 0, 3, 1),
    flag('spout', 'Kettle: a spout', true),
    flag('logo', 'A logo', true),
    colour('logo_colour', 'Logo colour (hex)', '#c9ccd1'),
  ],
  hiddenParams: (p) => {
    const sh = s(p.shape, 'box');
    return [
      ...(sh === 'box' ? [] : ['drawer', 'window']), ...(sh === 'jar' ? [] : ['jars']), ...(sh === 'kettle' ? [] : ['spout']),
      ...(sh === 'jar' || sh === 'stick' ? [] : ['jar_pct', 'jar_colour', 'jar_finish']),
      ...(s(p.controls, 'display') === 'none' ? ['controls_at', 'controls_colour'] : []), ...(b(p.logo, true) ? [] : ['logo_colour']),
    ];
  },
  slots: [],
  build(ctx) {
    const p = ctx.params, W = ctx.dims.w || 300, D = ctx.dims.d || 300, H = ctx.dims.h || 350, P: Part[] = [];
    const sh = s(p.shape, 'box'), body = hex(p.body_colour, '#2b2d30'), bf = fin(p.body_finish, 'satin'), acc = hex(p.accent_colour, '#9a9da2');
    const cr = Math.min(n(p.corner_mm, 30), W / 2.2, D / 2.2), cc = hex(p.controls_colour, '#ff8a3c'), ctl = s(p.controls, 'display');
    const jarH = H * Math.min(75, Math.max(20, n(p.jar_pct, 55))) / 100, jc = hex(p.jar_colour, '#cfd6dc'), jf = (s(p.jar_finish, 'glass') as PartFinish);
    // the controls: on top at the front edge, or on the front, of a body w x h whose front face is at z
    const controls = (x: number, y: number, z: number, w: number, top: boolean) => {
      if (ctl === 'none') return;
      if (ctl === 'display') { if (top) P.push(boxFrom(x - w * 0.3, y, z - 60, w * 0.6, 2, 46, { color: cc, finish: 'emissive' })); else readout(P, x - w * 0.25, y, z, w * 0.5, 26, cc, true); }
      else if (ctl === 'dial') P.push(top ? cylinder(Math.min(48, w * 0.3), 14, [x, y + 7, z - 40], { color: acc, finish: 'metal', ...named('Dial') }) : cylinder(Math.min(48, w * 0.3), 14, [x, y + 13, z + 7], { axis: 'z', color: acc, finish: 'metal', ...named('Dial') }));
      else for (let i = 0; i < 4; i++) { const bx = x - w * 0.27 + (w * 0.54 / 3) * i; P.push(top ? cylinder(14, 4, [bx, y + 2, z - 36], { color: cc, finish: 'satin' }) : cylinder(14, 4, [bx, y + 7, z + 2], { axis: 'z', color: cc, finish: 'satin' })); }
    };
    if (sh === 'box') {
      // the body; an air fryer's drawer and its handle in the lower front; a window; the controls
      // (a drawer's handle stands out in front: the body that much shallower, so the whole is the stated depth)
      const Db = b(p.drawer) ? D - 48 : D;
      P.push(boxFrom(-W / 2, 6, 0, W, H - 6, Db, { color: body, finish: bf, radius: cr }));
      for (const x of [-W / 2 + 30, W / 2 - 30]) for (const z of [30, Db - 30]) P.push(cylinder(18, 6, [x, 3, z], { color: '#1e1f21', finish: 'satin' }));
      if (b(p.drawer)) {
        const dh = H * 0.42;
        P.push(boxFrom(-W / 2 + 10, 14, Db - 2, W - 20, dh, 4, { color: tone(body, 0.9), finish: bf, radius: Math.min(cr, 24), ...named('Drawer') }));
        P.push(boxFrom(-W * 0.12, 14 + dh * 0.35, Db + 2, W * 0.24, 28, D - Db - 2, { color: acc, finish: 'satin', radius: 8, ...named('Drawer handle') }));
      }
      if (b(p.window)) P.push(boxFrom(-W * 0.3, b(p.drawer) ? H * 0.52 : H * 0.28, Db - 0.6, W * 0.6, H * 0.3, 1.2, { color: '#1b1c1e', finish: 'glass', radius: 10, ...named('Window') }));
      if (s(p.controls_at, 'top') === 'top') controls(0, H, Db, W, true); else controls(0, H * 0.78, Db, W, false);
    } else if (sh === 'jar') {
      // the motor base and its controls, the jar (or a juicer's hopper) on it and its lid; jars beside it
      const bh = H - jarH, jw = Math.min(W, D) * 0.62, jarAt = -W * (n(p.jars, 0) ? 0.18 : 0);
      P.push(boxFrom(-W / 2, 0, 0, n(p.jars, 0) ? W * 0.64 : W, bh, D, { color: body, finish: bf, radius: cr }));
      controls(-W * (n(p.jars, 0) ? 0.18 : 0), bh * 0.45, D, W * 0.5, false);
      P.push(cylinder(jw * 0.9, 18, [jarAt, bh + 9, D / 2], { color: tone(body, 0.85), finish: 'satin' }));
      P.push(cylinder(jw, jarH - 40, [jarAt, bh + 18 + (jarH - 40) / 2, D / 2], { color: jc, finish: jf, opacity: jf === 'glass' ? 0.45 : undefined, ...named('Jar') }));
      P.push(cylinder(jw * 1.02, 22, [jarAt, H - 11, D / 2], { color: acc, finish: 'satin', ...named('Lid') }));
      P.push(boxFrom(jarAt + jw / 2 - 4, bh + 40, D / 2 - 12, 34, jarH - 90, 24, { color: tone(body, 0.9), finish: 'satin', radius: 8, ...named('Jar handle') }));
      for (let i = 0; i < Math.round(n(p.jars, 0)); i++) {
        const sw = jw * (0.75 - i * 0.12), sx = W * 0.2 + i * sw * 0.9, sh2 = jarH * (0.8 - i * 0.15);
        P.push(cylinder(sw, sh2, [sx, sh2 / 2, D * 0.4], { color: jc, finish: jf, opacity: jf === 'glass' ? 0.45 : undefined, ...named('Jar') }));
        P.push(cylinder(sw * 1.02, 16, [sx, sh2 + 8, D * 0.4], { color: acc, finish: 'satin' }));
      }
    } else if (sh === 'kettle') {
      // its base, the body on it, the lid, the handle at the back, the spout at the front
      // (its handle at the left and spout at the right, across its stated width, the body round between them)
      const kw = Math.min(D * 0.95, W * 0.66), bw = Math.min(D, kw * 1.15), hx = -kw / 2 - Math.min(48, (W - kw) / 2);
      P.push(cylinder(bw, 24, [0, 12, D / 2], { color: tone(body, 0.75), finish: 'satin', ...named('Base') }));
      P.push(cylinder(kw, H * 0.72, [0, 24 + H * 0.36, D / 2], { color: body, finish: bf, ...named('Body') }));
      P.push(cylinder(kw * 0.86, 20, [0, 24 + H * 0.72 + 10, D / 2], { color: acc, finish: 'satin', ...named('Lid') }));
      P.push(boxFrom(hx, 24 + H * 0.15, D / 2 - 14, -kw / 2 - hx + 6, H * 0.62, 28, { color: tone(body, 0.8), finish: 'satin', radius: 12, ...named('Handle') }));
      if (b(p.spout, true)) P.push(boxFrom(kw / 2 - 8, 24 + H * 0.52, D / 2 - 12, Math.max(10, Math.min(60, W / 2 - kw / 2 + 8)), 30, 24, { color: body, finish: bf, radius: 10, ...named('Spout') }));
      if (ctl !== 'none') P.push(cylinder(16, 4, [0, 30, D / 2 + bw / 2 - 2], { axis: 'z', color: cc, finish: 'emissive' }));
    } else {
      // a hand blender standing on its stand: the stand, the shaft, the motor body with its buttons
      const sw = Math.min(W, D) * 0.9, mw = Math.min(W, D) * 0.5;
      P.push(cylinder(sw, 16, [0, 8, D / 2], { color: tone(body, 0.8), finish: 'satin', ...named('Stand') }));
      P.push(cylinder(mw * 0.55, H * 0.42, [0, 16 + H * 0.21, D / 2], { color: '#c9ccd1', finish: 'metal', ...named('Shaft') }));
      P.push(cylinder(mw, H * 0.54, [0, 16 + H * 0.42 + H * 0.27 - 16, D / 2], { color: body, finish: bf, ...named('Motor body') }));
      if (ctl !== 'none') P.push(boxFrom(-mw * 0.18, H * 0.72, D / 2 + mw / 2 - 1, mw * 0.36, H * 0.12, 4, { color: cc, finish: 'satin', radius: 6 }));
    }
    if (b(p.logo, true)) P.push(boxFrom(-28, sh === 'box' ? H * 0.88 : H * 0.1 + 6, sh === 'box' ? D + 0.2 : D - 1, 56, 8, 1, { color: hex(p.logo_colour, '#c9ccd1'), finish: 'metal' }));
    const kept = fitting(P);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 }, notes: [`Built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm on the counter.`] };
  },
};
