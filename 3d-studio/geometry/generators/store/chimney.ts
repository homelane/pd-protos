// A kitchen chimney (cooker hood) modelled to its product (PD, 15 Nov 2026: "continue the same loop for 4 to 5 more
// categories", wave B of docs/3d-next-passes.md). appliance.storeLarge@1 and the stand-ins drew a hood as a box; this
// draws what tells one from another: a pyramid (a canopy tapering up to the stack), a T or box hood (a flat canopy under
// a straight stack), or an angled hood (a slanted glass or steel face, filterless); the stack's width, the canopy's
// edge, the controls (touch keys, push buttons or a slider, on the canopy's front or the glass), the lights and the
// baffle filters seen from below, a logo. Its settings are read off its photos by Claude; its size is the stated
// W x D x H, the stack within it.
// Millimetres; x centred, y up from the hood's bottom edge, z from the wall toward the room.

import { boxFrom, cylinder, extrude, measure, type Part, type PartFinish } from '../../ir.js';
import { b, choice, fitting, flag, n, num, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

const sat = (c: string, f: PartFinish = 'satin'): Partial<Part> => ({ color: c, finish: f });
const named = (name: string) => ({ cut: { name, group: 'hardware' as const } });
const FINISHES: [string, string][] = [['metal', 'Brushed steel or a metal look'], ['gloss', 'Gloss (glass or a glossy paint)'], ['satin', 'Satin or matte paint']];
const fin = (v: unknown, d: PartFinish = 'metal'): PartFinish => (['gloss', 'satin', 'metal'].includes(String(v)) ? String(v) as PartFinish : d);

export const CHIMNEY_STYLES: [string, string][] = [
  ['pyramid', 'Pyramid: a canopy tapering up to the stack'],
  ['box', 'T or box: a flat canopy under a straight stack'],
  ['angled', 'Angled (filterless): a slanted face, glass or steel, leaning back to the wall'],
];

export const chimneyDesign: GeneratorDef = {
  key: 'appliance.chimney@1',
  label: 'Kitchen chimney, modelled to its product',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 600, d: 480, h: 650 },
  description: 'A kitchen chimney modelled to its product: a pyramid, a T or box hood, or an angled filterless hood; its stack, the canopy\'s edge, the controls, lights and baffle filters, a logo. Built to the stated size, the stack within it, in its own colours.',
  params: [
    choice('style', 'Kind', 'pyramid', CHIMNEY_STYLES),
    colour('body_colour', 'Body colour (hex)', '#b9bdc3'),
    choice('body_finish', 'Body finish', 'metal', FINISHES),
    num('canopy_mm', 'Pyramid or box: the canopy\'s height (the flat part at the bottom)', 70, 30, 200, 1),
    num('taper_pct', 'Pyramid: the taper\'s height as % of what is above the canopy', 45, 10, 80, 1, '%'),
    num('stack_pct', 'The stack\'s width as % of the hood\'s width', 45, 20, 80, 1, '%'),
    num('stack_d_pct', 'The stack\'s depth as % of the hood\'s depth', 55, 25, 90, 1, '%'),
    choice('stack', 'The stack', 'box', [['box', 'A box (the duct cover)'], ['panel', 'A tall flat panel standing upright, the duct hidden behind it']]),
    num('panel_mm', 'Panel stack: its thickness', 30, 10, 80, 1),
    num('vents', 'Vent grilles on the stack', 0, 0, 6, 1),
    choice('vents_at', 'Vent grilles: where', 'front', [['front', 'On the stack\'s front'], ['sides', 'On the stack\'s sides']]),
    colour('glass_colour', 'Angled: the slanted face\'s colour (hex; black glass is near black)', '#15171a'),
    choice('glass_finish', 'Angled: the face\'s finish', 'gloss', FINISHES),
    num('slant_pct', 'Angled: how far the face leans back (its top\'s depth as % of the bottom\'s)', 30, 5, 70, 1, '%'),
    choice('controls', 'Controls', 'touch', [['touch', 'Touch keys, lit'], ['buttons', 'Push buttons'], ['slider', 'A slider'], ['gesture', 'Touch keys with a display'], ['none', 'None showing']]),
    choice('controls_at', 'Controls: where', 'front', [['front', 'On the canopy\'s front edge'], ['face', 'On the angled face, low'], ['face_top', 'On the angled face, along its top'], ['side', 'On the canopy\'s side']]),
    choice('controls_x', 'Controls: left, centre or right', 'right', [['left', 'Left'], ['centre', 'Centre'], ['right', 'Right']]),
    flag('band', 'A glass band across the canopy\'s front (the keys on it)', false),
    colour('band_colour', 'Glass band colour (hex)', '#121417'),
    flag('glass_top', 'A glass panel over the canopy, standing out past its front', false),
    colour('glass_top_colour', 'Glass panel colour (hex; tinted bronze is a warm brown)', '#3b2f26'),
    num('glass_top_mm', 'Glass panel: how far it stands out past the canopy', 30, 0, 80, 1),
    colour('controls_colour', 'Controls colour when lit (hex)', '#ffffff'),
    num('keys', 'How many keys or buttons', 4, 1, 8, 1),
    flag('lights', 'Lights under the canopy', true),
    flag('baffles', 'Baffle filters under the canopy', true),
    colour('baffle_colour', 'Baffle filter colour (hex)', '#9ea3a9'),
    flag('logo', 'A logo', true),
    colour('logo_colour', 'Logo colour (hex)', '#3a3e44'),
    choice('logo_at', 'Logo: where', 'left', [['left', 'Left of the front'], ['centre', 'Centre of the front'], ['right', 'Right of the front'], ['stack', 'On the stack']]),
  ],
  hiddenParams: (p) => {
    const st = s(p.style, 'pyramid');
    return [
      ...(st === 'angled' ? ['canopy_mm', 'taper_pct', 'baffles', 'baffle_colour'] : ['glass_colour', 'glass_finish', 'slant_pct']),
      ...(st === 'pyramid' ? [] : ['taper_pct']), ...(st === 'box' ? [] : ['stack', 'panel_mm']), ...(s(p.stack, 'box') === 'panel' ? [] : ['panel_mm']),
      ...(s(p.controls, 'touch') === 'none' ? ['controls_at', 'controls_colour', 'keys', 'controls_x'] : []),
      ...(st === 'angled' ? ['band', 'band_colour', 'glass_top', 'glass_top_colour', 'glass_top_mm'] : [...(b(p.band) ? [] : ['band_colour']), ...(b(p.glass_top) ? [] : ['glass_top_colour', 'glass_top_mm'])]),
      ...(n(p.vents, 0) ? [] : ['vents_at']),
      ...(b(p.baffles, true) ? [] : ['baffle_colour']), ...(b(p.logo, true) ? [] : ['logo_colour']),
    ];
  },
  slots: [],
  mountFor: () => 'wall',
  build(ctx) {
    const p = ctx.params, W = ctx.dims.w || 600, D = ctx.dims.d || 480, H = ctx.dims.h || 650, P: Part[] = [];
    const st = s(p.style, 'pyramid'), body = hex(p.body_colour, '#b9bdc3'), bf = fin(p.body_finish);
    const sw = W * Math.min(80, Math.max(20, n(p.stack_pct, 45))) / 100, sd = D * Math.min(90, Math.max(25, n(p.stack_d_pct, 55))) / 100;
    const lit = hex(p.controls_colour, '#ffffff'), ctl = s(p.controls, 'touch'), nk = Math.round(n(p.keys, 4));
    const keys = (x0: number, y: number, z: number, span: number, axis: 'z' | 'x' = 'z') => {
      if (ctl === 'none') return;
      const step = span / nk;
      if (ctl === 'slider') { P.push(boxFrom(x0, y - 3, z, span, 6, 0.6, { color: lit, finish: 'emissive' })); return; }
      for (let i = 0; i < nk; i++) {
        const x = x0 + step * (i + 0.5);
        if (ctl === 'buttons') P.push(boxFrom(x - 9, y - 6, z, 18, 12, 4, { ...sat(tone(body, 0.75), 'satin'), radius: 2, ...named('Button') }));
        else P.push(cylinder(9, 0.6, axis === 'z' ? [x, y, z + 0.3] : [x, y, z], { axis, color: lit, finish: 'emissive' }));
      }
      if (ctl === 'gesture') P.push(boxFrom(x0 - 46, y - 8, z, 36, 16, 0.6, { color: lit, finish: 'emissive' }));
    };
    // where along the front the keys go, and the logo
    const cx = s(p.controls_x, 'right'), keyX = (span: number) => (cx === 'left' ? -W / 2 + 40 : cx === 'centre' ? -span / 2 : W / 2 - 40 - span);
    const la = s(p.logo_at, 'left'), logoX = la === 'centre' ? 0 : la === 'right' ? W / 2 - 70 : -W / 2 + 70;
    const logo = (x: number, y: number, z: number) => { if (b(p.logo, true)) P.push(boxFrom(x - 30, y, z, 60, 8, 0.8, sat(hex(p.logo_colour, '#3a3e44'), 'metal'))); };

    if (st === 'angled') {
      // the face lies 7 mm proud of the body's front edge, and the keys on it: the body is drawn that much shallower
      const Da = D - 7;
      // the body against the wall, the slanted face from the front bottom edge back to the top, the stack over it
      const bodyH = Math.min(H * 0.6, 520), top = Da * Math.min(70, Math.max(5, n(p.slant_pct, 30))) / 100;
      const side: [number, number][] = [[0, 0], [Da, 0], [Da, 40], [top, bodyH], [0, bodyH]];
      P.push(extrude({ outer: side.map(([z, y]) => [z - Da / 2, y - bodyH / 2] as [number, number]) }, [W, bodyH, Da], [0, bodyH / 2, Da / 2], { ...sat(body, bf), axis: 'x' }));
      // the face: a slab laid along the slant, a little proud of the body
      const fz0 = Da, fy0 = 40, fz1 = top, fy1 = bodyH, len = Math.hypot(fz0 - fz1, fy1 - fy0), ang = Math.atan2(fz0 - fz1, fy1 - fy0) * 180 / Math.PI;
      const gc = hex(p.glass_colour, '#15171a'), gf = fin(p.glass_finish, 'gloss');
      P.push(boxFrom(-W / 2 + 4, -len / 2, -4, W - 8, len, 6, { ...sat(gc, gf), radius: 4, ...named('Front face') }));
      const face = P[P.length - 1];
      face.at = [0, (fy0 + fy1) / 2, (fz0 + fz1) / 2 + 3]; face.rot = [-ang, 0, 0];
      // keys on the face's lower right, along its slope: placed a little in front of it
      const ca = s(p.controls_at, 'face');
      if (ctl !== 'none' && ca !== 'front' && ca !== 'side') {
        const t = ca === 'face_top' ? 0.86 : 0.18, y = fy0 + (fy1 - fy0) * t, z = fz0 - (fz0 - fz1) * t + 7;
        keys(keyX(nk * 26), y, z, nk * 26);
      } else keys(keyX(nk * 26), 20, Da + 1, nk * 26);
      const lt = ca === 'face_top' ? 0.12 : 0.8;
      if (la !== 'stack') logo(logoX, fy0 + (fy1 - fy0) * lt, fz0 - (fz0 - fz1) * lt + 7);
      if (b(p.lights, true)) for (const sx of [-0.3, 0.3]) P.push(cylinder(40, 1, [sx * W, -0.6, Da * 0.55], { axis: 'y', color: '#fff6dd', finish: 'emissive' }));
      if (H - bodyH > 20) P.push(boxFrom(-sw / 2, bodyH, 0, sw, H - bodyH, Math.min(sd, top + 60), sat(body, bf)));
    } else {
      // the canopy at the bottom, then (pyramid) the taper, then the stack to the top
      const can = Math.min(n(p.canopy_mm, 70), H * 0.35), rest = H - can, tap = st === 'pyramid' ? rest * Math.min(80, Math.max(10, n(p.taper_pct, 45))) / 100 : 0;
      // the canopy's front stands 5 mm short of the stated depth, so push buttons on it stay within it
      // (a glass panel over it stands out past its front, so the canopy is that much shallower)
      const out = b(p.glass_top) ? Math.min(n(p.glass_top_mm, 30), D * 0.2) : 0, Dc = D - 5 - out;
      P.push(boxFrom(-W / 2, 0, 0, W, can, Dc, { ...sat(body, bf), radius: 3, ...named('Canopy') }));
      if (tap > 0) {
        // the taper: its three sloping faces (the front leaning back from the canopy's depth to the stack's, each side
        // leaning in from the hood's width to the stack's), over a core that fills between them
        const t = 4, Lf = Math.hypot(tap, D - sd), th = Math.atan2(D - sd, tap) * 180 / Math.PI;
        const front = extrude({ outer: [[-W / 2, -Lf / 2], [W / 2, -Lf / 2], [sw / 2, Lf / 2], [-sw / 2, Lf / 2]] }, [W, Lf, t], [0, can + tap / 2, (D + sd) / 2 - t / 2], { ...sat(body, bf), axis: 'z' });
        front.rot = [-th, 0, 0]; P.push(front);
        const Ls = Math.hypot(tap, (W - sw) / 2), ph = Math.atan2((W - sw) / 2, tap) * 180 / Math.PI;
        for (const sx of [-1, 1]) {
          const side = extrude({ outer: [[-D / 2, -Ls / 2], [D / 2, -Ls / 2], [sd - D / 2, Ls / 2], [-D / 2, Ls / 2]] }, [t, Ls, D], [sx * ((W + sw) / 4 - t / 2), can + tap / 2, D / 2], { ...sat(tone(body, 0.96), bf), axis: 'x' });
          side.rot = [0, 0, sx * ph]; P.push(side);
        }
        P.push(boxFrom(-sw / 2, can, 0, sw, tap, sd, sat(body, bf)));
      }
      const sh = H - can - tap;
      if (s(p.stack, 'box') === 'panel' && tap === 0) {
        // a tall flat panel standing on the canopy, the duct behind it narrower, set back
        const pt = Math.min(n(p.panel_mm, 30), sd), pz = Math.max(pt, sd * 0.9);
        P.push(boxFrom(-sw * 0.3, can, 0, sw * 0.6, sh, Math.max(10, pz - pt), sat(tone(body, 0.8), 'matte')));
        P.push(boxFrom(-sw / 2, can, pz - pt, sw, sh, pt, { ...sat(body, bf), radius: 3, ...named('Stack panel') }));
      } else {
        P.push(boxFrom(-sw / 2, can + tap, 0, sw, sh, sd, sat(body, bf)));
        P.push(boxFrom(-sw / 2 - 1, can + tap + sh * 0.55, 0, sw + 2, 2, sd + 1, sat(tone(body, 0.7), 'matte')));     // the telescopic flue's joint
      }
      // vent grilles on the stack's front: a round frame with slats, in a row
      const nv = Math.round(n(p.vents, 0)), zfr = s(p.stack, 'box') === 'panel' && tap === 0 ? Math.max(Math.min(n(p.panel_mm, 30), sd), sd * 0.9) : sd;
      for (let i = 0; i < nv; i++) {
        const vd = Math.min(70, (sw * 0.8) / nv), vx = -sw * 0.4 + (sw * 0.8 * (i + 0.5)) / nv, vy = can + tap + sh * 0.35;
        if (s(p.vents_at, 'front') === 'sides') {
          // half the grilles on each side of the stack, along its depth
          const side = i % 2 ? 1 : -1, j = Math.floor(i / 2), per = Math.ceil(nv / 2), vds = Math.min(60, (zfr * 0.8) / per), vz = zfr * 0.1 + (zfr * 0.8 * (j + 0.5)) / per;
          P.push(cylinder(vds, 0.6, [side * (sw / 2 + 0.3), vy, vz], { axis: 'x', ...sat(tone(body, 0.45), 'matte') }));
          for (let k = -2; k <= 2; k++) P.push(boxFrom(side * (sw / 2 + 0.6) - 0.2, vy + k * vds * 0.16 - 1.5, vz - vds * 0.38, 0.4, 3, vds * 0.76, sat(tone(body, 1.3), 'metal')));
          continue;
        }
        P.push(cylinder(vd, 0.6, [vx, vy, zfr + 0.3], { axis: 'z', ...sat(tone(body, 0.45), 'matte') }));
        for (let k = -2; k <= 2; k++) P.push(boxFrom(vx - vd * 0.38, vy + k * vd * 0.16 - 1.5, zfr + 0.6, vd * 0.76, 3, 0.4, sat(tone(body, 1.3), 'metal')));
      }
      // underneath: the baffle filters and the lights
      if (b(p.baffles, true)) {
        const bc = hex(p.baffle_colour, '#9ea3a9'), nb = W > 750 ? 3 : 2, bw = (W - 60) / nb;
        for (let i = 0; i < nb; i++) {
          const x = -W / 2 + 30 + i * bw;
          P.push(boxFrom(x + 4, -0.8, 30, bw - 8, 1, D - 80, sat(bc, 'metal')));
          for (let k = 1; k < 8; k++) P.push(boxFrom(x + 4 + (k * (bw - 8)) / 8 - 1.5, -1.4, 34, 3, 0.6, D - 88, sat(tone(bc, 0.6), 'metal')));
        }
      }
      if (b(p.lights, true)) for (const sx of [-0.38, 0.38]) P.push(cylinder(36, 1, [sx * W, -1.2, D - 30], { axis: 'y', color: '#fff6dd', finish: 'emissive' }));
      // a glass band across the canopy's front, or a glass panel over the canopy standing out past it
      let zc = Dc;
      if (b(p.band)) { P.push(boxFrom(-W / 2 + 2, can * 0.15, Dc, W - 4, can * 0.7, 1.5, { ...sat(hex(p.band_colour, '#121417'), 'gloss'), ...named('Glass band') })); zc = Dc + 1.5; }
      if (b(p.glass_top)) {
        P.push(boxFrom(-W / 2, can - 1, 0, W, 8, Dc + out, { ...sat(hex(p.glass_top_colour, '#3b2f26'), 'glass'), radius: 3, ...named('Glass panel') }));
      }
      const at = s(p.controls_at, 'front');
      if (at === 'side') keys(-nk * 13, can / 2, zc + 0.4, nk * 26);
      else keys(keyX(nk * 28), can / 2, zc, nk * 28);
      if (la !== 'stack') logo(logoX, can / 2 - 4, zc);
    }
    if (la === 'stack' && b(p.logo, true)) { const ly = H * 0.62; logo(0, ly, st === 'angled' ? Math.min(sd, D * 0.3) + 60 : (s(p.stack, 'box') === 'panel' ? Math.max(Math.min(n(p.panel_mm, 30), sd), sd * 0.9) : sd)); }
    const kept = fitting(P);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${CHIMNEY_STYLES.find(([k]) => k === st)?.[1] ?? st}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm, the stack within its height.`] };
  },
};
