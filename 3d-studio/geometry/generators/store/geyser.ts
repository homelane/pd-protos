// A water heater (geyser) modelled to its product (PD, 15 Nov 2026: "continue the same loop for 4 to 5 more
// categories", wave B of docs/3d-next-passes.md). The stand-ins drew one as a box; this draws what tells one from
// another: its body (square with rounded edges, a round drum facing out, or a tall vertical one), the front's second
// colour (a band, a panel or a disc), the knob, the lights or a display, the pipes under it, a logo. Its settings are
// read off its photos by Claude; its size is the stated W x D x H, the pipes within it.
// Millimetres; x centred, y up from the bottom of its pipes, z from the wall toward the room.

import { boxFrom, cylinder, measure, type Part, type PartFinish } from '../../ir.js';
import { b, choice, fitting, flag, n, num, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';
import { readout } from './washer.js';

const sat = (c: string, f: PartFinish = 'satin'): Partial<Part> => ({ color: c, finish: f });
const named = (name: string) => ({ cut: { name, group: 'hardware' as const } });

export const geyserDesign: GeneratorDef = {
  key: 'appliance.geyser@1',
  label: 'Water heater (geyser), modelled to its product',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 330, d: 310, h: 330 },
  description: 'A water heater modelled to its product: a square, round or vertical body, the front\'s second colour (a band, panel or disc), the knob, lights or display, the pipes under it and a logo. Built to the stated size, in its own colours.',
  params: [
    choice('shape', 'Body', 'square', [['square', 'Square, its edges rounded'], ['round', 'Round: a drum facing out'], ['vertical', 'Vertical: taller than wide, rounded'], ['cylinder', 'An upright cylinder, capped top and bottom']]),
    colour('cap_colour', 'Cylinder: the caps\' colour (hex; blank for the body\'s)', ''),
    num('cap_mm', 'Cylinder: the caps\' height', 30, 0, 80, 1),
    colour('body_colour', 'Body colour (hex)', '#f1f2f3'),
    choice('body_finish', 'Body finish', 'gloss', [['gloss', 'Gloss'], ['satin', 'Satin or matte'], ['metal', 'A metal look']]),
    num('corner_mm', 'Square or vertical: the edges rounded, mm', 40, 0, 150, 1),
    choice('accent', 'The front\'s second colour', 'band', [['band', 'A band across the front'], ['panel', 'A panel over the front, its full height'], ['inset', 'A panel set in from the edges, its top rounded (the body showing round it)'], ['disc', 'A disc or ring on the front'], ['none', 'None']]),
    colour('accent_colour', 'Second colour (hex)', '#2b2e33'),
    choice('accent_finish', 'Second colour finish', 'gloss', [['gloss', 'Gloss or glass'], ['satin', 'Satin'], ['metal', 'A metal look']]),
    num('accent_pct', 'Band or panel: % of the front (band: its height; panel: its width)', 30, 10, 100, 1, '%'),
    choice('control', 'Controls', 'knob', [['knob', 'A temperature knob'], ['display', 'A display with lit digits'], ['lights', 'Lights only'], ['none', 'None showing']]),
    colour('knob_colour', 'Knob colour (hex)', '#c9cdd2'),
    num('lights', 'Status lights (heating, power)', 2, 0, 4, 1),
    colour('light_colour', 'Lit colour (hex)', '#ff6a3c'),
    flag('pipes', 'Inlet and outlet pipes under it', true),
    num('pipe_mm', 'How far the pipes reach below the body', 50, 10, 120, 1),
    flag('logo', 'A logo', true),
    colour('logo_colour', 'Logo colour (hex)', '#c9cdd2'),
  ],
  hiddenParams: (p) => [
    ...(['round', 'cylinder'].includes(s(p.shape, 'square')) ? ['corner_mm'] : []), ...(s(p.shape, 'square') === 'cylinder' ? [] : ['cap_colour', 'cap_mm']),
    ...(s(p.accent, 'band') === 'none' ? ['accent_colour', 'accent_finish', 'accent_pct'] : s(p.accent, 'band') === 'disc' ? ['accent_pct'] : []),
    ...(s(p.control, 'knob') === 'knob' ? [] : ['knob_colour']), ...(b(p.pipes, true) ? [] : ['pipe_mm']), ...(b(p.logo, true) ? [] : ['logo_colour']),
  ],
  slots: [],
  mountFor: () => 'wall',
  build(ctx) {
    const p = ctx.params, W = ctx.dims.w || 330, D = ctx.dims.d || 310, H = ctx.dims.h || 330, P: Part[] = [];
    const shape = s(p.shape, 'square'), body = hex(p.body_colour, '#f1f2f3'), bf = (['gloss', 'satin', 'metal'].includes(s(p.body_finish)) ? s(p.body_finish) : 'gloss') as PartFinish;
    const pipe = b(p.pipes, true) ? Math.min(n(p.pipe_mm, 50), H * 0.25) : 0, y0 = pipe, bh = H - pipe;
    // the knob stands out from the front: the body is drawn that much shallower, so the whole sits in the stated depth
    const Dk = D - (s(p.control, 'knob') === 'knob' ? 16 : 2);
    const ac = hex(p.accent_colour, '#2b2e33'), af = (['gloss', 'satin', 'metal'].includes(s(p.accent_finish)) ? s(p.accent_finish) : 'gloss') as PartFinish, acc = s(p.accent, 'band');
    let cx = 0, pl = pipe, cy = y0 + bh / 2, zf = D, fw = W, fh = bh;
    if (shape === 'cylinder') {
      // an upright cylinder against the wall, its caps top and bottom; a flat front strip, band or disc on its face
      const dia = Math.min(W, Dk), cap = Math.min(n(p.cap_mm, 30), bh * 0.2), capC = hex(p.cap_colour, tone(body, 0.85));
      P.push(cylinder(dia, bh - 2 * cap, [0, y0 + bh / 2, dia / 2], sat(body, bf)));
      for (const yy of [y0 + cap / 2, y0 + bh - cap / 2]) P.push(cylinder(dia, cap, [0, yy, dia / 2], { ...sat(capC, 'satin'), ...named('Cap') }));
      zf = dia + 1.5; fw = dia * 0.5;
      if (acc === 'disc') P.push(cylinder(dia * 0.45, 1.5, [0, cy, dia + 0.2], { axis: 'z', ...sat(ac, af), ...named('Front disc') }));
      else if (acc !== 'none') { const w = dia * 0.34, h = acc === 'band' ? bh * Math.min(100, Math.max(10, n(p.accent_pct, 30))) / 100 : (bh - 2 * cap) * 0.8; P.push(boxFrom(-w / 2, cy - h / 2, dia - 1.5, w, h, 1.7, { ...sat(ac, af), radius: Math.min(20, w / 3), ...named('Front panel') })); }
    } else if (shape === 'round') {
      // a drum facing out: its round face the smaller of the width and the body's height
      const dia = Math.min(W, bh);
      // the drum hangs at the top; its pipes reach down to the stated height's bottom
      cy = H - dia / 2; pl = Math.max(pipe, H - dia);
      P.push(cylinder(dia, Dk - 6, [0, cy, (Dk - 6) / 2], { axis: 'z', ...sat(body, bf) }));
      P.push(cylinder(dia - 10, 6, [0, cy, Dk - 3], { axis: 'z', ...sat(tone(body, 0.97), bf) }));
      fw = fh = dia - 10;
      if (acc !== 'none') P.push(cylinder(acc === 'disc' ? dia * 0.5 : dia * 0.72, 1.5, [0, cy, Dk + 0.2], { axis: 'z', ...sat(ac, af), ...named('Front disc') }));
      zf = Dk + 1.8;
    } else {
      const cr = Math.min(n(p.corner_mm, 40), W / 2.2, Dk / 2.2);
      P.push(boxFrom(-W / 2, y0, 0, W, bh, Dk, { ...sat(body, bf), radius: cr }));
      const zt = Dk + 0.2;
      if (acc === 'band') { const h = bh * Math.min(100, Math.max(10, n(p.accent_pct, 30))) / 100; P.push(boxFrom(-W / 2 + cr * 0.3, cy - h / 2, zt - 1.5, W - cr * 0.6, h, 1.5, { ...sat(ac, af), ...named('Front band') })); }
      else if (acc === 'panel') { const w = W * Math.min(100, Math.max(10, n(p.accent_pct, 30))) / 100; P.push(boxFrom(-w / 2, y0 + cr * 0.3, zt - 1.5, w, bh - cr * 0.6, 1.5, { ...sat(ac, af), radius: Math.min(cr, w / 3), ...named('Front panel') })); }
      else if (acc === 'inset') { const w = W * Math.min(95, Math.max(10, n(p.accent_pct, 30))) / 100, h = bh * 0.76; P.push(boxFrom(-w / 2, y0 + bh * 0.1, zt - 1.5, w, h, 1.5, { ...sat(ac, af), radius: Math.min(w / 2.2, 60), ...named('Front panel') })); }
      else if (acc === 'disc') P.push(cylinder(Math.min(W, bh) * 0.5, 1.5, [0, cy, zt], { axis: 'z', ...sat(ac, af), ...named('Front disc') }));
      zf = Dk + 1.5;
    }
    void cx; void fw;
    // the controls in the middle of the front, the lights over them
    const ctl = s(p.control, 'knob'), lit = hex(p.light_colour, '#ff6a3c'), size = Math.min(fh, W) * 0.22;
    if (ctl === 'knob') {
      P.push(cylinder(size + 8, 1.5, [0, cy, zf + 0.6], { axis: 'z', ...sat(tone(hex(p.knob_colour, '#c9cdd2'), 0.8), 'metal') }));
      P.push(cylinder(size, 14, [0, cy, zf + 7], { axis: 'z', ...sat(hex(p.knob_colour, '#c9cdd2'), 'metal'), ...named('Knob') }));
      P.push(boxFrom(-2, cy + size * 0.15, zf + 14, 4, size * 0.3, 0.6, sat('#3a3e44', 'matte')));
    } else if (ctl === 'display') readout(P, -size, cy - size * 0.35, zf, size * 2, size * 0.7, lit, true);
    const nl = Math.round(n(p.lights, 2));
    for (let i = 0; i < nl; i++) P.push(cylinder(8, 0.6, [-(nl - 1) * 11 + i * 22, cy + size * 0.9 + 10, zf + 0.4], { axis: 'z', color: i === 0 ? lit : '#7ee081', finish: 'emissive' }));
    if (b(p.logo, true)) P.push(boxFrom(-30, cy - size * 0.9 - 22, zf + 0.2, 60, 9, 0.8, sat(hex(p.logo_colour, '#c9cdd2'), 'metal')));
    // the pipes: inlet and outlet under the body, their nuts
    if (pipe > 0) for (const sx of [-1, 1]) {
      P.push(cylinder(20, pl, [sx * Math.min(60, W * 0.2), pl / 2, D * 0.4], sat('#c3c7cc', 'metal')));
      P.push(cylinder(30, 12, [sx * Math.min(60, W * 0.2), pl * 0.3, D * 0.4], sat(sx < 0 ? '#3f6fd8' : '#d84a3f', 'satin')));
    }
    const kept = fitting(P);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${shape === 'round' ? 'Round' : shape === 'vertical' ? 'Vertical' : 'Square'}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm, the pipes within its height.`] };
  },
};
