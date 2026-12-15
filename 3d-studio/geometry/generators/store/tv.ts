// A television modelled to its product (PD, 14 Nov 2026: "Make the TVs look like the real products using Claude API
// Keys"). appliance.storeHome@1 drew a TV as a slab and a bezel in three colours; this draws what tells one TV from
// another in a room: how thin its bezels are and how deep its bottom edge, the slim panel and the housing behind it (all
// of the back, or its lower part only), its stand (two blade feet near its ends, a pedestal in the middle, or none on
// the wall), the logo on its chin, and a Frame TV's picture-frame rails. Its settings are read off its photos (by Claude,
// designs/scripts/tv-3d.ts); its size is the stated W x D x H, the stand in that height or not as the listing says.
// The screen is always dark glass: SpaceCraft shows every TV off (PD, 17 Oct 2026: a Frame TV showing its art read as a
// painting, not a TV).
// The detail pass (PD, 14 Nov 2026: "go ahead with the Claude detail pass"): the panel's corners rounded, a metal rim
// round its edge, the bezel's and the stand's finish. Defaults draw a TV as it was before.
// Millimetres; x centred, y up from the floor, z from the back (the wall) toward the room.

import { boxFrom, measure, type Part, type PartFinish } from '../../ir.js';
import { b, choice, fitting, flag, n, num, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

// a TV off: dark glass, a touch lighter than a black bezel so the bezel reads round it
const SCREEN = '#171a20';
const sat = (c: string, f: PartFinish = 'satin'): Partial<Part> => ({ color: c, finish: f });
const FINISHES: [string, string][] = [['gloss', 'Gloss'], ['satin', 'Satin'], ['metal', 'Brushed metal']];
const fin = (v: unknown, d: PartFinish): PartFinish => (['gloss', 'satin', 'metal'].includes(String(v)) ? String(v) as PartFinish : d);
// what stands under the TV is named as a leg, so the size it states is checked on its body (the 3D platform)
const leg = (name: string) => ({ cut: { name: `Leg (TV ${name})`, group: 'hardware' as const } });

export const TV_STYLES: [string, string][] = [
  ['flat', 'A flat panel: thin bezels, a slightly deeper bottom edge with its logo, a housing behind'],
  ['frame', 'A Frame TV: a picture-frame rail round the screen, flat to the wall, no housing showing'],
];
export const TV_STANDS: [string, string][] = [
  ['feet', 'Two blade feet, one near each end'],
  ['pedestal', 'A pedestal in the middle: a neck on a base plate'],
  ['none', 'No stand: on the wall'],
];
export const TV_HOUSING: [string, string][] = [
  ['lower', 'A deeper housing behind its lower part, the top of the panel slim'],
  ['full', 'A housing over most of the back'],
  ['none', 'Uniformly slim: no housing'],
];

export const tvDesign: GeneratorDef = {
  key: 'appliance.tv@1',
  label: 'TV, modelled to its product',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 1230, d: 52, h: 708 },
  description: 'A television modelled to its product: its bezels and bottom edge, the slim panel and the housing behind it, its stand (feet, a pedestal, or none on the wall), its logo, or a Frame TV\'s rails. The screen is dark glass. Built to the stated size, in its own colours.',
  params: [
    choice('style', 'Style', 'flat', TV_STYLES),
    flag('stated_with_stand', 'The stated height takes in the stand', false),
    choice('stand', 'Stand', 'feet', TV_STANDS),
    num('stand_h_mm', 'Stand: height under the panel', 60, 0, 250, 1),
    num('stand_d_mm', 'Stand: depth of its feet or base', 240, 40, 450, 1),
    num('feet_inset_pct', 'Feet: from each end, % of the width', 6, 0, 45, 1, '%'),
    num('stand_w_mm', 'Stand: width of a foot or the base plate', 60, 10, 900, 1),
    colour('stand_colour', 'Stand colour (hex)', '#1c1d20'),
    num('bezel_mm', 'Bezel at the top and sides', 6, 1, 60, 1),
    num('chin_mm', 'Bezel at the bottom (the chin)', 10, 1, 80, 1),
    colour('bezel_colour', 'Bezel colour (hex)', '#111214'),
    num('panel_mm', 'Panel thickness at its slimmest', 12, 3, 60, 1),
    choice('housing', 'Housing behind', 'lower', TV_HOUSING),
    num('housing_pct', 'Housing: % of the height it covers', 60, 10, 100, 1, '%'),
    colour('back_colour', 'Back and housing colour (hex)', '#202124'),
    flag('logo', 'A logo on the chin', true),
    colour('logo_colour', 'Logo colour (hex)', '#9a9da3'),
    num('frame_mm', 'Frame TV: rail width', 35, 8, 90, 1),
    colour('frame_colour', 'Frame TV: rail colour (hex)', '#1c1c1e'),
    // the detail pass
    num('corner_mm', 'The panel\'s corners rounded, mm', 2, 0, 20, 1),
    choice('bezel_finish', 'Bezel finish', 'gloss', FINISHES),
    num('rim_mm', 'A metal rim round the panel\'s edge, mm (0 for none)', 0, 0, 8, 0.5),
    colour('rim_colour', 'Rim colour (hex)', '#6b6e74'),
    choice('stand_finish', 'Stand finish', 'metal', FINISHES),
  ],
  hiddenParams: (p) => (s(p.style, 'flat') === 'frame' ? ['bezel_mm', 'chin_mm', 'bezel_colour', 'housing', 'housing_pct', 'panel_mm', 'corner_mm', 'bezel_finish', 'rim_mm', 'rim_colour']
    : ['frame_mm', 'frame_colour']).concat(s(p.stand, 'feet') === 'none' ? ['stand_h_mm', 'stand_d_mm', 'feet_inset_pct', 'stand_w_mm', 'stand_colour', 'stand_finish'] : s(p.stand) === 'pedestal' ? ['feet_inset_pct'] : []).concat(n(p.rim_mm) ? [] : ['rim_colour']),
  slots: [],
  mountFor: (p) => (s(p.stand, 'feet') === 'none' ? 'wall' : 'countertop'),
  build(ctx) {
    const p = ctx.params, W = ctx.dims.w || 1230, D = ctx.dims.d || 52, Hs = ctx.dims.h || 708;
    const style = s(p.style, 'flat'), stand = s(p.stand, 'feet');
    const sh = stand === 'none' ? 0 : Math.max(0, n(p.stand_h_mm, 60));
    // the panel's own height: the stated height less the stand, when the listing gave it with its stand
    const H = Math.max(100, b(p.stated_with_stand) && sh ? Hs - sh : Hs), y0 = sh;
    const P: Part[] = [];
    const back = hex(p.back_colour, '#202124'), bezelC = hex(p.bezel_colour, '#111214');

    if (style === 'frame') {
      const f = Math.min(n(p.frame_mm, 35), W * 0.08), fc = hex(p.frame_colour, '#1c1c1e'), t = Math.max(6, D - 4);
      P.push(boxFrom(-W / 2 + f, y0 + f, 0, W - 2 * f, H - 2 * f, t, sat(back)));
      for (const [x, y, w, h] of [[-W / 2, y0, W, f], [-W / 2, y0 + H - f, W, f], [-W / 2, y0 + f, f, H - 2 * f], [W / 2 - f, y0 + f, f, H - 2 * f]] as [number, number, number, number][])
        P.push(boxFrom(x, y, 0, w, h, D, { ...sat(fc), radius: 2 }));
      // a fine bevel inside the rails, then the screen a little behind their face
      for (const [x, y, w, h] of [[-W / 2 + f, y0 + f, W - 2 * f, 5], [-W / 2 + f, y0 + H - f - 5, W - 2 * f, 5], [-W / 2 + f, y0 + f, 5, H - 2 * f], [W / 2 - f - 5, y0 + f, 5, H - 2 * f]] as [number, number, number, number][])
        P.push(boxFrom(x, y, D - 7, w, h, 4, sat(tone(fc, 1.2))));
      P.push(boxFrom(-W / 2 + f + 5, y0 + f + 5, D - 4, W - 2 * f - 10, H - 2 * f - 10, 1.5, sat(SCREEN, 'gloss')));
      // the logo, small on the bottom rail
      if (b(p.logo, true)) P.push(boxFrom(-Math.min(30, W * 0.025), y0 + f * 0.35, D, Math.min(60, W * 0.05), Math.max(3, f * 0.25), 0.4, sat(hex(p.logo_colour, '#9a9da3'), 'metal')));
    } else {
      const pm = Math.min(Math.max(3, n(p.panel_mm, 12)), D), bz = Math.min(n(p.bezel_mm, 6), W * 0.1), chin = Math.min(n(p.chin_mm, 10), H * 0.15);
      const housing = s(p.housing, 'lower'), hp = Math.min(100, Math.max(10, n(p.housing_pct, 60))) / 100;
      // the slim panel at the front, its bezel the colour of the frame round the screen
      const cr = Math.min(n(p.corner_mm, 2), 20), rim = Math.min(n(p.rim_mm, 0), 8);
      P.push(boxFrom(-W / 2, y0, D - pm, W, H, pm - 1.5, { ...sat(back), radius: cr }));
      P.push(boxFrom(-W / 2 + rim, y0 + rim, D - 1.5, W - 2 * rim, H - 2 * rim, 1, { ...sat(bezelC, fin(p.bezel_finish, 'gloss')), radius: Math.max(0, cr - rim) }));
      // a metal rim round the edge: a band the panel's depth, proud of the bezel by a hair
      if (rim > 0) {
        const rc = sat(hex(p.rim_colour, '#6b6e74'), 'metal');
        for (const [x, y, w, h] of [[-W / 2, y0, W, rim], [-W / 2, y0 + H - rim, W, rim], [-W / 2, y0 + rim, rim, H - 2 * rim], [W / 2 - rim, y0 + rim, rim, H - 2 * rim]] as [number, number, number, number][])
          P.push(boxFrom(x, y, D - pm, w, h, pm, rc));
      }
      P.push(boxFrom(-W / 2 + bz, y0 + chin, D - 0.6, W - 2 * bz, H - chin - bz, 0.6, sat(SCREEN, 'gloss')));
      if (b(p.logo, true) && chin >= 5) P.push(boxFrom(-Math.min(60, W * 0.04), y0 + chin * 0.3, D - 0.4, Math.min(120, W * 0.08), Math.max(2, chin * 0.35), 0.4, sat(hex(p.logo_colour, '#9a9da3'), 'metal')));
      // the housing behind: the lower part, or most of the back, inset from the edges
      if (housing !== 'none' && D - pm > 2) {
        const hh = housing === 'full' ? H * 0.86 : H * hp, hw = housing === 'full' ? W * 0.9 : W * 0.78;
        const hy = housing === 'full' ? y0 + (H - hh) / 2 : y0 + H * 0.06;
        P.push(boxFrom(-hw / 2, hy, 0, hw, hh, D - pm + 0.5, { ...sat(tone(back, 1.08)), radius: 12 }));
      }
    }

    // the stand, centred under the panel's depth
    if (stand !== 'none' && sh > 0) {
      const sd = Math.max(40, n(p.stand_d_mm, 240)), sw = Math.max(10, n(p.stand_w_mm, 60)), sc = hex(p.stand_colour, '#1c1d20'), zc = D / 2, sf = fin(p.stand_finish, 'metal');
      if (stand === 'pedestal') {
        const plate = Math.min(sw, W * 0.6), neck = Math.min(Math.max(40, plate * 0.18), 120);
        P.push(boxFrom(-plate / 2, 0, zc - sd / 2, plate, Math.min(14, sh * 0.3), sd, { ...sat(sc, sf), radius: 6, ...leg('pedestal base') }));
        P.push(boxFrom(-neck / 2, 0, Math.max(0, zc - 18), neck, sh + Math.min(120, H * 0.15), 24, { ...sat(sc, sf), radius: 4, ...leg('pedestal neck') }));
      } else {
        const inset = (Math.min(45, Math.max(0, n(p.feet_inset_pct, 6))) / 100) * W, fw = Math.min(sw, W * 0.2);
        for (const sx of [-1, 1]) {
          const x = sx * (W / 2 - inset - fw / 2);
          // a blade rising into the panel's foot, on a slim splayed base that runs front to back
          P.push(boxFrom(x - fw / 2, 0, zc - sd / 2, fw, Math.min(10, sh * 0.25), sd, { ...sat(sc, sf), radius: 3, ...leg('foot') }));
          P.push(boxFrom(x - Math.min(8, fw / 4), 0, zc - 6, Math.min(16, fw / 2), sh + Math.min(40, H * 0.05), 12, { ...sat(sc, sf), ...leg('foot blade') }));
        }
      }
    }
    const kept = fitting(P);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${style === 'frame' ? 'A Frame TV' : 'A flat panel TV'}, ${stand === 'none' ? 'on the wall' : `on ${stand === 'feet' ? 'two feet' : 'a pedestal'} ${Math.round(sh)} mm high`}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(Hs)} mm${b(p.stated_with_stand) && sh ? ' (stand included)' : ''}.`] };
  },
};
