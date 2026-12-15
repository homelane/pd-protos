// Lights from the HomeLane Store drawn to their photos (PD, 25 Oct 2026: "bring forward 3-5 diverse ones per category
// ... sufficient detail that's visible"): a slim recessed panel and a surface drum for the ceiling, two decorative
// wall lights, a folding spot on a magnetic track. The store import had drawn them as a plain puck or block
// (proxy.lamp@1), standing on the floor; these go out as fixtures, hung where they are fixed. Built to the stated
// W x D x H in their own colours (hex, read off the photo).
// Millimetres; x centred; a ceiling light's y from its top (at the ceiling) down to 0, a wall light's z from the wall.

import { boxFrom, cylinder, lathe, measure, sphere, tube, type Part } from '../../ir.js';
import { choice, fitting, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

type Design = 'panel_round' | 'surface_round' | 'wall_two_tulip' | 'wall_globe_rod' | 'track_laser';
const DESIGNS: [Design, string][] = [
  ['panel_round', 'Recessed slim panel, round: its trim ring and glowing diffuser, the spring clips above'],
  ['surface_round', 'Surface ceiling light, round: a metal drum, a domed glowing diffuser'],
  ['wall_two_tulip', 'Wall light, two heads: a round brass plate, curved arms, tulip glass shades lit inside'],
  ['wall_globe_rod', 'Wall light, one head: a long backplate rod, an arm out, a glass globe lit inside'],
  ['track_laser', 'Magnetic track spot, folding: a dark body on its track, six lenses in a row, tilted down'],
];
const SIZE: Record<Design, { w: number; d: number; h: number }> = {
  panel_round: { w: 110, d: 110, h: 10 }, surface_round: { w: 145, d: 145, h: 38 }, wall_two_tulip: { w: 300, d: 180, h: 235 },
  wall_globe_rod: { w: 152, d: 220, h: 320 }, track_laser: { w: 116, d: 22, h: 100 },
};
interface Ctx { W: number; D: number; H: number; body: string; glow: string; accent: string }
const lit = (c: string): Partial<Part> => ({ color: c, finish: 'emissive' });

function panelRound({ W, D, H, body, glow }: Ctx): Part[] {
  const P: Part[] = [], r = Math.min(W, D) / 2, cz = D / 2;
  // the trim ring flush with the ceiling, the diffuser inside it, the driver body and spring clips above, in the void
  P.push(cylinder(2 * r, 3, [0, 1.5, cz], { color: body, finish: 'satin' }));
  P.push(cylinder(2 * r - 14, 1, [0, 0.4, cz], lit(glow)));
  P.push(cylinder(2 * r - 20, H - 3, [0, 3 + (H - 3) / 2, cz], { color: tone(body, 0.92), finish: 'satin' }));
  for (const sx of [-1, 1]) P.push(boxFrom(sx * (r - 14) - 6, H - 2, cz - 6, 12, 2, 12, { color: '#202022', finish: 'metal' }));
  return P;
}

function surfaceRound({ W, D, H, body, glow }: Ctx): Part[] {
  const P: Part[] = [], r = Math.min(W, D) / 2, cz = D / 2;
  // the drum: a brushed metal band, a slim plate at the ceiling, the domed diffuser below
  P.push(cylinder(2 * r - 6, 4, [0, H - 2, cz], { color: tone(body, 0.9), finish: 'metal' }));
  P.push(cylinder(2 * r, H * 0.62, [0, H * 0.38 + (H * 0.62 - 4) / 2, cz], { color: body, finish: 'metal' }));
  P.push(lathe([[r - 3, H * 0.4], [r - 4, H * 0.2], [r * 0.7, H * 0.04], [0, 0], [0, H * 0.4]], [0, 0, cz], lit(glow)));
  return P;
}

/** a tulip shade opening upward round a lit bulb, its cup and holder at (x, y, z) (its foot) */
function tulip(P: Part[], x: number, y: number, z: number, h: number, glow: string, brass: string) {
  P.push(cylinder(26, 18, [x, y + 9, z], { color: brass, finish: 'metal' }));
  P.push(lathe([[h * 0.12, 0], [h * 0.22, h * 0.15], [h * 0.3, h * 0.55], [h * 0.42, h * 0.9], [h * 0.45, h], [h * 0.41, h], [h * 0.37, h * 0.88], [h * 0.26, h * 0.5], [h * 0.1, h * 0.12]], [x, y + 16, z], { color: '#f6f1e6', finish: 'satin' }));
  P.push(sphere(h * 0.3, [x, y + 16 + h * 0.45, z], lit(glow)));
}

function wallTwoTulip({ W, D, H, glow, accent }: Ctx): Part[] {
  const P: Part[] = [], cy = H * 0.42, sh = Math.min(H * 0.55, 130), arm = W / 2 - sh * 0.45;
  // the round brass plate on the wall, its boss
  P.push(cylinder(Math.min(110, H * 0.45), 14, [0, cy, 7], { axis: 'z', color: accent, finish: 'metal' }));
  P.push(cylinder(34, 40, [0, cy, 30], { axis: 'z', color: accent, finish: 'metal' }));
  // two arms curving out and up from the boss to the shades' cups
  for (const sx of [-1, 1]) {
    P.push(tube([[0, cy, 48], [sx * arm * 0.4, cy - 30, D * 0.55], [sx * arm * 0.85, cy - 10, D * 0.6], [sx * arm, cy + 30, D * 0.58]], 12, { color: accent, finish: 'metal' }));
    tulip(P, sx * arm, cy + 30, D * 0.58, sh, glow, accent);
  }
  return P;
}

function wallGlobeRod({ W, D, H, body, glow, accent }: Ctx): Part[] {
  const P: Part[] = [], g = Math.min(W, H * 0.48, D * 0.7);
  // the long backplate, dark with brass ends; an arm out from it to the globe's collar; the lit glass globe
  P.push(boxFrom(-W * 0.12 - 12, 0, 0, 24, H, 18, { color: body, finish: 'satin', radius: 6 }));
  for (const y of [0, H - 14]) P.push(cylinder(26, 14, [-W * 0.12, y + 7, 9], { color: accent, finish: 'metal' }));
  P.push(tube([[-W * 0.12, H * 0.42, 18], [-W * 0.12, H * 0.42, D - g - 10], [W * 0.05, H * 0.42 + 10, D - g * 0.6]], 12, { color: accent, finish: 'metal' }));
  P.push(cylinder(36, 26, [W * 0.05, H * 0.42 + 20, D - g * 0.55], { color: accent, finish: 'metal' }));
  P.push(sphere(g, [W * 0.05, H * 0.42 + 30 + g / 2, D - g * 0.55], { color: '#fbf6ec', finish: 'glass', opacity: 0.92 }));
  P.push(sphere(g * 0.55, [W * 0.05, H * 0.42 + 30 + g / 2, D - g * 0.55], lit(glow)));
  return P;
}

function trackLaser({ W, D, H, body, glow }: Ctx): Part[] {
  const P: Part[] = [], track = 20, drv = 22, dz = Math.max(D, 22);
  // its stretch of the magnetic track at the ceiling, the driver hanging from it
  P.push(boxFrom(-W / 2, H - track, 0, W, track, dz, { color: tone(body, 1.15), finish: 'satin' }));
  P.push(boxFrom(-W / 2 + 4, H - track - drv, 1, W - 8, drv, dz - 2, { color: body, finish: 'satin' }));
  // the lens bar, folded down on its hinge toward the room: six lit lenses in a row along it, in their cells
  const bar = Math.max(20, H - track - drv - 20), tilt = -32, a = (tilt * Math.PI) / 180, hy = H - track - drv, hz = dz;
  const local: Part[] = [boxFrom(-W / 2, -bar, -dz, W, bar, dz, { color: body, finish: 'satin', radius: 2 })];
  for (let i = 0; i < 6; i++) {
    const x = -W / 2 + 8 + ((W - 16) * (i + 0.5)) / 6;
    local.push(cylinder(Math.min(14, (W - 16) / 6 - 2), 2, [x, -bar - 0.5, -dz / 2], { color: '#2a2b2e', finish: 'gloss' }));
    local.push(cylinder(Math.min(8, (W - 16) / 10), 1, [x, -bar - 1.6, -dz / 2], lit(glow)));
  }
  // turned about the hinge at the driver's front-bottom edge
  for (const p of local) {
    const y = p.at[1], z = p.at[2];
    P.push({ ...p, at: [p.at[0], hy + y * Math.cos(a) - z * Math.sin(a), hz + y * Math.sin(a) + z * Math.cos(a)], rot: [tilt, 0, 0] });
  }
  return P;
}

const BUILD: Record<Design, (c: Ctx) => Part[]> = { panel_round: panelRound, surface_round: surfaceRound, wall_two_tulip: wallTwoTulip, wall_globe_rod: wallGlobeRod, track_laser: trackLaser };

export const storeLight: GeneratorDef = {
  key: 'light.store@1',
  label: 'Light, modelled to its photo',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: SIZE.panel_round,
  description: 'A light from the HomeLane Store drawn to its photo: a recessed or surface ceiling light, a decorative wall light with its plate, arms and glass, or a track spot; lit where it glows. Built to the stated size, in its own colours.',
  params: [
    choice('design', 'Built as', 'panel_round', DESIGNS),
    colour('body', 'Body colour (hex, from its photo)', '#f2f2f0'),
    colour('glow', 'Light colour (hex)', '#fff3d6'),
    colour('accent', 'Brass or metal colour (hex)', '#b8913f'),
  ],
  slots: [],
  mountFor: (p) => (/^wall/.test(String(p.design)) ? 'wall' : 'ceiling'),
  build(ctx) {
    const d0 = s(ctx.params.design, 'panel_round') as Design, d = d0 in BUILD ? d0 : 'panel_round', def = SIZE[d];
    const W = ctx.dims.w || def.w, D = ctx.dims.d || def.d, H = ctx.dims.h || def.h;
    const c: Ctx = { W, D, H, body: hex(ctx.params.body, '#f2f2f0'), glow: hex(ctx.params.glow, '#fff3d6'), accent: hex(ctx.params.accent, '#b8913f') };
    const kept = fitting(BUILD[d](c));
    return { parts: kept, bounds: measure(kept), metrics: { units: 1, lights: 1 },
      notes: [`${DESIGNS.find(([k]) => k === d)![1]}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm from its photo.`] };
  },
};
