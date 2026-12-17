// Lights from the HomeLane Store drawn to their photos (PD, 25 Oct 2026: "bring forward 3-5 diverse ones per category
// ... sufficient detail that's visible"): a slim recessed panel and a surface drum for the ceiling, two decorative
// wall lights, a folding spot on a magnetic track. The store import had drawn them as a plain puck or block
// (proxy.lamp@1), standing on the floor; these go out as fixtures, hung where they are fixed. Built to the stated
// W x D x H in their own colours (hex, read off the photo).
// Millimetres; x centred; a ceiling light's y from its top (at the ceiling) down to 0, a wall light's z from the wall.

import { boxFrom, cylinder, extrude, lathe, measure, sphere, tube, type Part } from '../../ir.js';
import { choice, fitting, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

type Design = 'panel_round' | 'surface_round' | 'wall_two_tulip' | 'wall_globe_rod' | 'track_laser'
  | 'cob_downlight' | 'panel_square' | 'surface_square' | 'wall_box_updown' | 'track_spot' | 'table_lamp' | 'desk_lamp';
const DESIGNS: [Design, string][] = [
  ['panel_round', 'Recessed slim panel, round: its trim ring and glowing diffuser, the spring clips above'],
  ['surface_round', 'Surface ceiling light, round: a metal drum, a domed glowing diffuser'],
  ['wall_two_tulip', 'Wall light, two heads: a round brass plate, curved arms, tulip glass shades lit inside'],
  ['wall_globe_rod', 'Wall light, one head: a long backplate rod, an arm out, a glass globe lit inside'],
  ['track_laser', 'Magnetic track spot, folding: a dark body on its track, six lenses in a row, tilted down'],
  ['cob_downlight', 'Recessed COB downlight: a trim ring flush with the ceiling, a deep reflector cone (black, chrome, rose gold), the lens deep inside, a finned heat sink and spring clips above'],
  ['panel_square', 'Recessed slim panel, square: its trim frame and glowing diffuser, the driver box above'],
  ['surface_square', 'Surface ceiling light, square: a slim box on the ceiling, its face glowing to the edge or inside a frame'],
  ['wall_box_updown', 'Wall light, a box: a block on the wall, cut to throw light up and down (its lit slots top and bottom)'],
  ['track_spot', 'Track spot: a cylinder head on a short arm from an adapter in its track, tilted down, its lens lit'],
  ['table_lamp', 'Table lamp: a round or square foot, a stem, a shade lit inside'],
  ['desk_lamp', 'Desk or study lamp: a flat foot, a bendable gooseneck arm rising and curving forward, a long flat LED head facing down'],
];
const SIZE: Record<Design, { w: number; d: number; h: number }> = {
  panel_round: { w: 110, d: 110, h: 10 }, surface_round: { w: 145, d: 145, h: 38 }, wall_two_tulip: { w: 300, d: 180, h: 235 },
  wall_globe_rod: { w: 152, d: 220, h: 320 }, track_laser: { w: 116, d: 22, h: 100 },
  cob_downlight: { w: 100, d: 100, h: 80 }, panel_square: { w: 150, d: 150, h: 15 }, surface_square: { w: 300, d: 300, h: 35 },
  wall_box_updown: { w: 70, d: 90, h: 140 }, track_spot: { w: 60, d: 120, h: 160 }, table_lamp: { w: 260, d: 260, h: 420 }, desk_lamp: { w: 160, d: 300, h: 420 },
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
    // the shades' outer edge reaches the stated depth
    const sz = Math.max(60, D - sh * 0.45);
    P.push(tube([[0, cy, 48], [sx * arm * 0.4, cy - 30, sz * 0.95], [sx * arm * 0.85, cy - 10, sz], [sx * arm, cy + 30, sz]], 12, { color: accent, finish: 'metal' }));
    tulip(P, sx * arm, cy + 30, sz, sh, glow, accent);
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


function cobDownlight({ W, D, H, body, glow, accent }: Ctx): Part[] {
  const P: Part[] = [], r = Math.min(W, D) / 2, cz = D / 2, cup = Math.min(H * 0.5, r * 1.1);
  // the trim ring at the ceiling (y = 0 its face), the reflector cone rising from it to the lens, inside the ceiling
  const ring = (ro: number, ri: number, y: number, h: number, o: Partial<Part>) => {
    const c = (rr: number, rev = false) => { const pts = Array.from({ length: 40 }, (_, i) => { const t = (i * Math.PI) / 20; return [rr * Math.cos(t), rr * Math.sin(t)] as [number, number]; }); return rev ? pts.reverse() : pts; };
    P.push(extrude({ outer: c(ro), holes: [c(ri, true)] }, [2 * ro, h, 2 * ro], [0, y + h / 2, cz], { ...o, axis: 'y' }));
  };
  // the trim: a flat ring; the reflector rising from it to the lens in steps, each a ring a little smaller and higher
  ring(r, r * 0.78, 0, 4, { color: body, finish: 'satin' });
  const refl = { color: accent, finish: (accent < '#555555' ? 'gloss' : 'metal') as Part['finish'] };
  for (let k = 0; k < 4; k++) ring(r * (0.8 - k * 0.1), r * (0.7 - k * 0.1), 1 + (k * (cup - 2)) / 4, (cup - 2) / 4 + 0.5, refl);
  // the lens at the top of the reflector, lit, a honeycomb of rings over it
  P.push(cylinder(r * 0.42, 0.6, [0, cup, cz], lit(glow)));
  for (const k of [0.34, 0.24, 0.14]) ring(r * k, r * k - 1.5, cup - 0.6, 0.5, { color: tone(glow, 0.7), finish: 'satin' });
  // the heat sink above: a core with fins round it, two spring clips
  const hy = cup + 2, hh = Math.max(10, H - hy);
  P.push(cylinder(r * 1.1, hh, [0, hy + hh / 2, cz], { color: '#1d1e20', finish: 'matte' }));
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; const f = boxFrom(-1.5, -hh / 2, -r * 0.2, 3, hh, r * 0.4, { color: '#26272a', finish: 'matte' }); f.at = [Math.cos(a) * r * 0.62, hy + hh / 2, cz + Math.sin(a) * r * 0.62]; f.rot = [0, -a * 180 / Math.PI, 0]; P.push(f); }
  for (const sx of [-1, 1]) P.push(boxFrom(sx * r * 0.9 - 4, 6, cz - 6, 8, Math.min(30, H * 0.3), 12, { color: '#2a2b2e', finish: 'metal' }));
  return P;
}

function panelSquare({ W, D, H, body, glow }: Ctx): Part[] {
  const P: Part[] = [];
  P.push(boxFrom(-W / 2, 0, 0, W, 3, D, { color: body, finish: 'satin', radius: 2 }));
  P.push(boxFrom(-W / 2 + 8, -0.4, 8, W - 16, 1, D - 16, lit(glow)));
  P.push(boxFrom(-W / 2 + 14, 3, 14, W - 28, Math.max(4, H - 3), D - 28, { color: tone(body, 0.9), finish: 'satin' }));
  return P;
}

function surfaceSquare({ W, D, H, body, glow }: Ctx): Part[] {
  const P: Part[] = [];
  P.push(boxFrom(-W / 2, 2, 0, W, H - 2, D, { color: body, finish: 'satin', radius: 4 }));
  P.push(boxFrom(-W / 2 + 6, 0.6, 6, W - 12, 2, D - 12, { ...lit(glow), radius: 3 }));
  return P;
}

function wallBoxUpdown({ W, D, H, body, glow }: Ctx): Part[] {
  const P: Part[] = [];
  // the block on the wall, a V cut across its front at the middle, its light slots at top and bottom
  P.push(boxFrom(-W / 2, 0, 0, W, H, D * 0.6, { color: body, finish: 'satin', radius: 2 }));
  for (const [y0, sgn] of [[H / 2, 1], [0, -1]] as const) {
    const part = boxFrom(-W / 2, 0, 0, W, H / 2, D * 0.4, { color: tone(body, 1.08), finish: 'satin' });
    part.at = [0, y0 + H / 4, D * 0.6 + D * 0.2 - 2]; part.rot = [sgn * 9, 0, 0]; P.push(part);
  }
  for (const y of [0.4, H - 1.4]) P.push(boxFrom(-W / 2 + 8, y, 6, W - 16, 1, D * 0.6 - 12, lit(glow)));
  return P;
}

function trackSpot({ W, D, H, body, glow }: Ctx): Part[] {
  // the head as wide as the piece allows, tilted toward the room only as far as its stated depth lets it (upright in a slim
  // one), long enough to reach the stated height below the track
  const P: Part[] = [], dia = Math.max(20, Math.min(W, D - 4, 80)), zc = Math.min(20, D / 2);
  let tilt = 30, len = 20;
  for (; tilt >= 0; tilt -= 2) {
    const a = (tilt * Math.PI) / 180; len = Math.max(20, (H - 68 - (dia / 2) * Math.sin(a)) / Math.cos(a));
    if (zc + len * Math.sin(a) + (dia / 2) * Math.cos(a) <= D + 1) break;
  }
  tilt = Math.max(0, tilt);
  const a = (tilt * Math.PI) / 180;
  // the track at the ceiling, the adapter in it, a short stem
  P.push(boxFrom(-W / 2, H - 22, 0, W, 22, Math.min(D, 40), { color: tone(body, 1.1), finish: 'satin' }));
  P.push(boxFrom(-Math.min(14, W / 2), H - 38, Math.max(0, zc - 14), Math.min(28, W), 16, Math.min(28, D), { color: body, finish: 'satin' }));
  P.push(cylinder(Math.min(10, D / 2), 30, [0, H - 53, zc], { color: body, finish: 'satin' }));
  const cy = H - 68 - (len / 2) * Math.cos(a), cz = zc + (len / 2) * Math.sin(a);
  // (turned about x: its foot, and the lens on it, toward the room)
  const head = cylinder(dia, len, [0, cy, cz], { color: body, finish: 'satin' }); head.rot = [-tilt, 0, 0]; P.push(head);
  const lens = cylinder(dia * 0.7, 1, [0, cy - (len / 2 + 0.6) * Math.cos(a), cz + (len / 2 + 0.6) * Math.sin(a)], lit(glow)); lens.rot = [-tilt, 0, 0]; P.push(lens);
  return P;
}

function tableLamp({ W, D, H, body, glow, accent }: Ctx): Part[] {
  const P: Part[] = [], sw = Math.min(W, D), sh = H * 0.38;
  // the foot, the stem, the shade (a drum, lit inside), the bulb
  P.push(cylinder(sw * 0.55, 18, [0, 9, D / 2], { color: accent, finish: 'metal' }));
  P.push(cylinder(16, H - sh - 18, [0, 18 + (H - sh - 18) / 2, D / 2], { color: accent, finish: 'metal' }));
  P.push(lathe([[sw * 0.5, 0], [sw * 0.4, sh], [sw * 0.38, sh], [sw * 0.48, 0]], [0, H - sh, D / 2], { color: body, finish: 'fabric', fabric: 'linen' }));
  P.push(sphere(sw * 0.3, [0, H - sh * 0.55, D / 2], lit(glow)));
  return P;
}

function deskLamp({ W, D, H, body, glow }: Ctx): Part[] {
  const P: Part[] = [], fw = W, fd = Math.min(D * 0.45, 180), hw = Math.min(W * 0.8, 90), hl = Math.min(D * 0.5, 200);
  // the foot at the back, a gooseneck rising from it and curving forward over the desk, the flat head at its end facing down
  P.push(boxFrom(-fw / 2, 0, 0, fw, 22, fd, { color: body, finish: 'satin', radius: 10 }));
  P.push(tube([[0, 22, fd / 2], [0, H * 0.55, fd / 2], [0, H * 0.92, fd / 2 + D * 0.12], [0, H - 18, D - hl - 10]], 12, { color: body, finish: 'satin' }));
  P.push(boxFrom(-hw / 2, H - 22, D - hl, hw, 22, hl, { color: body, finish: 'satin', radius: 8 }));
  P.push(boxFrom(-hw / 2 + 6, H - 22.6, D - hl + 6, hw - 12, 1, hl - 12, lit(glow)));
  return P;
}

const BUILD: Record<Design, (c: Ctx) => Part[]> = { panel_round: panelRound, surface_round: surfaceRound, wall_two_tulip: wallTwoTulip, wall_globe_rod: wallGlobeRod, track_laser: trackLaser,
  cob_downlight: cobDownlight, panel_square: panelSquare, surface_square: surfaceSquare, wall_box_updown: wallBoxUpdown, track_spot: trackSpot, table_lamp: tableLamp, desk_lamp: deskLamp };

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
    colour('accent', 'Brass or metal colour (hex; a downlight\'s reflector colour)', '#b8913f'),
  ],
  slots: [],
  mountFor: (p) => (/^wall/.test(String(p.design)) ? 'wall' : ['table_lamp', 'desk_lamp'].includes(String(p.design)) ? 'countertop' : 'ceiling'),
  build(ctx) {
    const d0 = s(ctx.params.design, 'panel_round') as Design, d = d0 in BUILD ? d0 : 'panel_round', def = SIZE[d];
    const W = ctx.dims.w || def.w, D = ctx.dims.d || def.d, H = ctx.dims.h || def.h;
    const c: Ctx = { W, D, H, body: hex(ctx.params.body, '#f2f2f0'), glow: hex(ctx.params.glow, '#fff3d6'), accent: hex(ctx.params.accent, '#b8913f') };
    const kept = fitting(BUILD[d](c));
    const ceiling = !/^wall/.test(d) && d !== 'table_lamp' && d !== 'desk_lamp';
    return { parts: kept, bounds: measure(kept), metrics: { units: 1, lights: 1 }, ...(ceiling ? { viewFrom: 'below' as const } : {}),
      notes: [`${DESIGNS.find(([k]) => k === d)![1]}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm from its photo.`] };
  },
};
