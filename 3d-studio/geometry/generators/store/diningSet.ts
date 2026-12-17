// A dining set modelled to its product (PD, 15 Nov 2026: "Can you create 8 to 10 different types of ... beds, dining tables,
// sofa, centre tables ... Create the 3Ds for them first so that we can serve them in Spacecraft"). The store sells most
// dining tables as a set, its table and its chairs (or a bench) together, and states the table's size; the stand-ins drew
// a set as one box. This draws the table as furniture.storeTable@1 builds it (any of its ways, its top's shape and its
// colours) and the chairs round it: the store's cut-out dining chair (furniture.storeChair@1), an upholstered Parsons
// chair, a metal-frame chair with a padded seat and back, or a bench along one side. Its settings are read off its
// photos by Claude (the 3D screen's Draw to photos with Claude).
// Millimetres; x centred, y up from the floor, z from the back toward the room. The chairs stand round the table, so the
// set is wider and deeper than the table's stated size: the size check measures the table (its chairs, by name, aside).

import { boxFrom, cylinder, measure, rotatePoint, type FabricKind, type Part } from '../../ir.js';
import { b, choice, fitting, n, num, s, type GeneratorDef } from '../types.js';
import { storeChair } from './chairs.js';
import { FABRIC_KINDS, colour, hex, tone } from './shared.js';
import { storeTable } from './tables.js';

const TABLE_DESIGNS: [string, string][] = [
  ['four_legs', 'A top on four legs (straight, tapered, turned or splayed) with an apron'],
  ['pedestal', 'A top on one central column (twin under a long top) with a round or cross foot'],
  ['marble_slant_trestle', 'A stone top on slanted metal trestle legs joined at the floor'],
  ['wood_end_frames', 'A solid wood top on metal end frames joined at the floor'],
  ['oval_twin_pedestal', 'An oval stone top on twin fluted pedestals'],
  ['round_cage', 'A round stone top on a cage of metal rods, a star foot'],
  ['marble_gold_frame', 'A stone top in a metal frame, hourglass legs at each end, a frame along the floor'],
];
const CHAIRS: [string, string][] = [
  ['cutout', 'Wooden dining chair: tapered legs and posts, a cut-out back panel, a padded seat'],
  ['parsons', 'Upholstered (Parsons) chair: seat and a tall back covered in fabric or leatherette, short legs showing'],
  ['metal', 'Metal-frame chair: a slim metal frame, a padded seat and a padded back'],
  ['ladder', 'Wooden chair with a slatted back: posts and two or three cross rails, a wooden or padded seat'],
  ['wingback', 'Upholstered wingback chair: a curved back with wings at its top, channel stitching down it'],
  ['tufted', 'Upholstered chair, its back button tufted'],
  ['arched', 'A tall narrow back with a round top and a round keyhole cut in it, a padded seat, slim legs'],
];

const named = (name: string) => ({ cut: { name, group: 'hardware' as const } });

/** one chair's parts, built facing +z with its back at z = 0, its seat's centre at x = 0 */
function chairParts(kind: string, W: number, D: number, H: number, fab: { color: string; kind: FabricKind }, frame: string, wood: boolean, shell = ''): Part[] {
  const fr = { color: frame, finish: wood ? 'satin' as const : 'metal' as const, ...(wood ? { fabric: 'wood' as FabricKind } : {}) };
  const up = { color: fab.color, finish: 'fabric' as const, fabric: fab.kind };
  if (kind === 'cutout') {
    return storeChair.build({ dims: { w: W, d: D, h: H }, params: { design: 'dining_cutout', fabric: fab.color, fabric_kind: fab.kind, frame, frame_finish: wood ? 'wood' : 'metal' } }).parts;
  }
  const P: Part[] = [], seatY = 470, leg = kind === 'metal' ? 22 : 40;
  if (kind === 'parsons' || kind === 'wingback' || kind === 'tufted') {
    // the seat and back as one upholstered body, the back rising behind it, short legs under; its outer shell in a second
    // colour where the photos show one
    P.push(boxFrom(-W / 2, seatY - 90, 20, W, 90, D - 20, { ...up, radius: 16 }));
    P.push(boxFrom(-W / 2, seatY - 90, 0, W, H - seatY + 90, 70, { ...up, radius: 20 }));
    if (shell) P.push(boxFrom(-W / 2 - 3, seatY - 90, -3, W + 6, H - seatY + 93, 14, { color: shell, finish: 'fabric', fabric: fab.kind, radius: 10 }));
    if (kind === 'wingback') {
      for (const sx of [-1, 1]) { const wing = boxFrom(-30, -110, -40, 60, 220, 80, { ...up, radius: 24 }); wing.at = [sx * (W / 2 - 10), H - 140, 60]; wing.rot = [0, sx * 25, 0]; P.push(wing); }
      for (let k = 1; k < 5; k++) P.push(boxFrom(-W / 2 + (W * k) / 5 - 2, seatY + 20, 69, 4, H - seatY - 60, 2, { color: tone(fab.color, 0.7), finish: 'matte' }));
    }
    if (kind === 'tufted') for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) P.push(cylinder(12, 4, [-W * 0.25 + c * W * 0.25 + (r % 2 ? W * 0.125 : 0), seatY + 80 + r * ((H - seatY - 140) / 2.4), 70], { color: fab.color, finish: 'gloss', axis: 'z' }));
    for (const sx of [-1, 1]) for (const z of [26, D - 46]) P.push(boxFrom(sx * (W / 2 - 30) - 20, 0, z, 40, seatY - 90, 40, { ...fr, radius: 4 }));
    return P;
  }
  if (kind === 'arched') {
    // slim legs, a padded seat, a tall narrow back with a round top and a keyhole through it
    for (const sx of [-1, 1]) for (const z of [24, D - 44]) P.push(cylinder(26, seatY - 30, [sx * (W / 2 - 40), (seatY - 30) / 2, z + 10], fr));
    P.push(boxFrom(-W / 2 + 10, seatY - 50, 14, W - 20, 50, D - 28, { ...up, radius: 18 }));
    const bw = W * 0.72, bh = H - seatY - bw / 2 + 20;
    P.push(boxFrom(-bw / 2, seatY - 20, 6, bw, bh, 40, { ...(shell ? { color: shell, finish: 'satin' as const } : up), radius: 10 }));
    P.push(cylinder(bw, 40, [0, seatY - 20 + bh, 26], { ...(shell ? { color: shell, finish: 'satin' as const } : up), axis: 'z' }));
    P.push(cylinder(bw * 0.3, 2, [0, seatY - 20 + bh * 0.9, 47], { color: '#1d1d1f', finish: 'matte', axis: 'z' }));
    return P;
  }
  // legs (metal: rods), a seat frame and pad, posts carrying the back
  for (const sx of [-1, 1]) for (const z of [20, D - 20 - leg]) P.push(kind === 'metal' ? cylinder(leg, seatY - 40, [sx * (W / 2 - 24), (seatY - 40) / 2, z + leg / 2], fr) : boxFrom(sx * (W / 2 - 24) - leg / 2, 0, z, leg, seatY - 40, leg, { ...fr, radius: 3 }));
  P.push(boxFrom(-W / 2 + 6, seatY - 50, 14, W - 12, 30, D - 28, kind === 'metal' ? fr : { ...fr, radius: 3 }));
  P.push(boxFrom(-W / 2 + 12, seatY - 20, 18, W - 24, 40, D - 36, { ...up, radius: 14 }));
  for (const sx of [-1, 1]) P.push(kind === 'metal' ? cylinder(leg, H - seatY + 40, [sx * (W / 2 - 24), seatY - 40 + (H - seatY + 40) / 2, 20 + leg / 2], fr) : boxFrom(sx * (W / 2 - 24) - leg / 2, seatY - 40, 20, leg, H - seatY + 40, leg, { ...fr, radius: 3 }));
  if (kind === 'metal') P.push(boxFrom(-W / 2 + 20, H - 220, 10, W - 40, 190, 50, { ...up, radius: 18 }));
  else for (const y of [H - 70, H - 190, H - 310]) P.push(boxFrom(-W / 2 + 24, y, 22, W - 48, 50, 26, { ...fr, radius: 3 }));
  return P;
}

/** a chair's parts placed: turned by `deg` about its own centre (+z facing the room at 0) and moved to (x, z) */
function placed(parts: Part[], D: number, deg: number, x: number, z: number, label: string): Part[] {
  return parts.map((p) => {
    const [px, py, pz] = rotatePoint([p.at[0], p.at[1], p.at[2] - D / 2], [0, deg, 0]);
    const rot: [number, number, number] = [p.rot?.[0] ?? 0, (p.rot?.[1] ?? 0) + deg, p.rot?.[2] ?? 0];
    return { ...p, at: [px + x, py, pz + z] as [number, number, number], rot, ...named(label) };
  });
}

export const diningSet: GeneratorDef = {
  key: 'furniture.diningSet@1',
  label: 'Dining set, modelled to its product',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 1500, d: 900, h: 760 },
  description: 'A dining set modelled to its product: the table (as the store table type builds it, in its shape and colours) and its chairs or a bench round it. The table is built to the stated size, the chairs round it.',
  params: [
    choice('table', 'The table, built as', 'four_legs', TABLE_DESIGNS),
    choice('top_shape', 'The top\'s shape', 'rect', [['rect', 'Rectangle'], ['rounded', 'Rectangle, its corners rounded'], ['round', 'Round'], ['oval', 'Oval']]),
    choice('top_kind', 'Top', 'wood', [['wood', 'Wood or veneer'], ['marble', 'Marble'], ['stone', 'Stone or ceramic, matt'], ['glass', 'Glass'], ['painted', 'Painted or laminate']]),
    colour('top', 'Top colour (hex)', '#5a3c2c'),
    choice('base_kind', 'Table base', 'wood', [['wood', 'Wood'], ['metal', 'Metal'], ['painted', 'Painted']]),
    colour('base', 'Table base colour (hex)', '#3b2a20'),
    choice('leg_style', 'Four legs: the legs; pedestal: its foot', 'straight', [['straight', 'Straight, square'], ['tapered', 'Tapered, round'], ['turned', 'Turned'], ['splayed', 'Splayed'], ['round', 'Pedestal: a round foot'], ['cross', 'Pedestal: a cross foot']]),
    num('top_mm', 'The top\'s thickness', 30, 12, 80, 1),
    num('seats', 'Seats (chairs and bench places)', 6, 2, 10, 1),
    choice('chair', 'Chairs', 'parsons', CHAIRS),
    choice('fabric_kind', 'Chair upholstery', 'linen', FABRIC_KINDS),
    colour('fabric', 'Chair upholstery colour (hex)', '#c9b9a0'),
    colour('chair_frame', 'Chair frame or legs colour (hex)', '#3b2a20'),
    colour('chair_shell', 'The chair back\'s outer shell colour, where it differs (hex; blank for none)', ''),
    choice('chair_frame_kind', 'Chair frame', 'wood', [['wood', 'Wood'], ['metal', 'Metal']]),
    choice('bench', 'A bench', 'none', [['none', 'No bench'], ['near', 'A bench along the near long side'], ['far', 'A bench along the far long side']]),
    colour('accent', 'Second colour (hex)', '#b8913f'),
  ],
  hiddenParams: (p) => [...(s(p.table, 'four_legs') === 'four_legs' || s(p.table, 'four_legs') === 'pedestal' ? [] : ['top_shape', 'leg_style', 'top_mm'])],
  slots: [],
  mountFor: () => 'floor',
  build(ctx) {
    const p = ctx.params, W = ctx.dims.w || 1500, D = ctx.dims.d || 900, H = ctx.dims.h || 760;
    const table = storeTable.build({ dims: { w: W, d: D, h: H }, params: { design: s(p.table, 'four_legs'), top_kind: s(p.top_kind, 'wood'), top: hex(p.top, '#5a3c2c'),
      base_kind: s(p.base_kind, 'wood'), base: hex(p.base, '#3b2a20'), accent: hex(p.accent, '#b8913f'), top_shape: s(p.top_shape, 'rect'), leg_style: s(p.leg_style, 'straight'), top_mm: n(p.top_mm, 30) } }).parts;
    const P: Part[] = [...table];
    const round = ['round', 'oval'].includes(s(p.top_shape, 'rect')) && ['four_legs', 'pedestal'].includes(s(p.table, 'four_legs')) || s(p.table) === 'round_cage';
    const seats = Math.round(Math.min(10, Math.max(2, n(p.seats, 6)))), kind = s(p.chair, 'parsons');
    const cw = 470, cd = 540, ch = kind === 'parsons' ? 950 : 900, into = 140;     // a chair's width, depth, height; how far it is tucked under
    const fab = { color: hex(p.fabric, '#c9b9a0'), kind: s(p.fabric_kind, 'linen') as FabricKind }, frame = hex(p.chair_frame, '#3b2a20'), wood = s(p.chair_frame_kind, 'wood') !== 'metal';
    const shellC = /^#[0-9a-f]{6}$/i.test(s(p.chair_shell)) ? s(p.chair_shell).toLowerCase() : '';
    const one = chairParts(kind, cw, cd, ch, fab, frame, wood, shellC), bench = s(p.bench, 'none');
    const put = (deg: number, x: number, z: number) => P.push(...placed(one, cd, deg, x, z, 'Chair'));
    if (round) {
      // evenly round the table, facing its middle
      const rx = W / 2 + cd / 2 - into, rz = D / 2 + cd / 2 - into;
      for (let i = 0; i < seats; i++) { const a = (i * 2 * Math.PI) / seats + Math.PI / 2; put((Math.atan2(-Math.cos(a), -Math.sin(a)) * 180) / Math.PI, Math.cos(a) * rx, D / 2 + Math.sin(a) * rz); }
    } else {
      // along the long sides (the longer of the table's width and depth), then one at each end, then more on the sides; a
      // bench along one long side takes as many places as a side of chairs would
      const long = W >= D, Lw = long ? W : D, Ld = long ? D : W;
      const map = (u: number, v: number, deg: number): [number, number, number] => (long ? [u, v, deg] : [v - Ld / 2, u + Lw / 2, 90 - deg]);
      const perSide = Math.max(1, Math.floor((Lw - 100) / 600)), benchAt = bench === 'none' ? null : bench === 'near' ? 'near' : 'far';
      let left = seats - (benchAt ? Math.max(2, perSide) : 0);
      const sides: Record<'far' | 'near', number> = { far: 0, near: 0 }, open = (['far', 'near'] as const).filter((k) => k !== benchAt);
      for (let round = 0; left > 0 && round < perSide; round++) for (const k of open) if (left > 0) { sides[k]++; left--; }
      const ends = Math.min(2, Math.max(0, left)); left -= ends;
      for (let k = 0; left > 0; k++, left--) sides[open[k % open.length]]++;
      const us = (k: number) => Array.from({ length: k }, (_, i) => -Lw / 2 + (Lw * (i + 0.5)) / k);
      const place = (u: number, v: number, deg: number) => { const [x, z, d] = map(u, v, deg); put(d, x, z); };
      for (const u of us(sides.far)) place(u, -cd / 2 + into, 0);
      for (const u of us(sides.near)) place(u, Ld + cd / 2 - into, 180);
      if (ends > 0) place(-Lw / 2 - cd / 2 + into, Ld / 2, 90);
      if (ends > 1) place(Lw / 2 + cd / 2 - into, Ld / 2, -90);
      if (benchAt) {
        // the bench: a padded top on legs, most of the table's long side, tucked under it
        const bw = Lw * 0.82, bd = 360, bh = 460, bv = benchAt === 'near' ? Ld + bd / 2 - into : -bd / 2 + into;
        const legLook = wood ? { color: frame, finish: 'satin' as const, fabric: 'wood' as FabricKind } : { color: frame, finish: 'metal' as const };
        const [cx, cz] = map(0, bv, 0), [sx0, sz0] = long ? [bw, bd] : [bd, bw];
        P.push({ ...boxFrom(cx - sx0 / 2, bh - 50, cz - sz0 / 2, sx0, 50, sz0, { color: fab.color, finish: 'fabric', fabric: fab.kind, radius: 14 }), ...named('Bench seat') });
        for (const a of [-1, 1]) for (const b2 of [-1, 1]) {
          const [lx, lz] = map(a * (bw / 2 - 50), bv + b2 * (bd / 2 - 50), 0);
          P.push({ ...boxFrom(lx - 20, 0, lz - 20, 40, bh - 50, 40, { ...legLook, radius: 3 }), ...named('Bench leg') });
        }
      }
    }
    const kept = fitting(P);
    void b; void cylinder; void tone;
    return { parts: kept, bounds: measure(kept), metrics: { units: 1, seats },
      notes: [`A ${seats} seater set: the table built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm, its chairs${bench !== 'none' ? ' and bench' : ''} round it.`, 'Bought, not manufactured: no cut list.'] };
  },
};
