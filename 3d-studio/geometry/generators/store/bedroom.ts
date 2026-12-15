// Mattresses, headboards, dressing tables, chests, sideboards, consoles, free-standing wardrobes, shoe racks and
// bookshelves from the HomeLane Store drawn to their photos (PD, 9 Nov 2026: "we also need to look at the fixed-parameter
// items, like chimneys, ovens, beds, sofas ... We need to get to a place where we have the 3D available for all the
// non-parametric items"). The store import had drawn these as plain blocks, or not at all. Built to the stated W x D x H
// in their own colours (hex, read off the photo). Millimetres; x centred, y up from the floor, z from the back (the
// wall) toward the room.

import { boxFrom, cushion, cylinder, lathe, measure, type Part, type PartFinish } from '../../ir.js';
import { choice, fitting, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

type Design = 'mattress_plain' | 'mattress_pillow_top' | 'headboard_channel' | 'headboard_tufted' | 'dressing_table_mirror' | 'chest_of_drawers'
  | 'sideboard' | 'console_slim' | 'wardrobe_free_standing' | 'shoe_rack' | 'bookshelf';
const DESIGNS: [Design, string][] = [
  ['mattress_plain', 'Mattress: its quilted top, the tape round both edges, air vents and a label on the side'],
  ['mattress_pillow_top', 'Mattress, pillow top: the soft top layer over its gusset band, the quilting, the tape, the vents'],
  ['headboard_channel', 'Headboard, vertical channels: upholstered channels on a backing board, standing on its legs'],
  ['headboard_tufted', 'Headboard, buttoned: a tufted upholstered panel in its frame, standing on its legs'],
  ['dressing_table_mirror', 'Dressing table with mirror: the top over a drawer bank and a drawer, its legs, the mirror in its frame'],
  ['chest_of_drawers', 'Chest of drawers: drawers one over another with their bar handles, the top, the plinth'],
  ['sideboard', 'Sideboard: two doors and a bank of drawers under the top, their handles, on legs'],
  ['console_slim', 'Console table, slim: a top on four slim legs, a drawer under it, a shelf low down'],
  ['wardrobe_free_standing', 'Wardrobe, free standing: two or three doors by its width with long handles, the cornice, the plinth'],
  ['shoe_rack', 'Shoe rack: tip-out flaps one over another, each with its grip, the top, its legs'],
  ['bookshelf', 'Bookshelf: open shelves between the sides, the back, books on the shelves'],
];
const SIZE: Record<Design, { w: number; d: number; h: number }> = {
  mattress_plain: { w: 1520, d: 1980, h: 200 }, mattress_pillow_top: { w: 1830, d: 1980, h: 250 },
  headboard_channel: { w: 1650, d: 110, h: 1200 }, headboard_tufted: { w: 1650, d: 110, h: 1250 },
  dressing_table_mirror: { w: 900, d: 420, h: 1600 }, chest_of_drawers: { w: 800, d: 450, h: 1000 }, sideboard: { w: 1500, d: 450, h: 800 },
  console_slim: { w: 1100, d: 350, h: 780 }, wardrobe_free_standing: { w: 1200, d: 580, h: 2000 }, shoe_rack: { w: 800, d: 350, h: 900 },
  bookshelf: { w: 800, d: 300, h: 1800 },
};
interface Ctx { W: number; D: number; H: number; body: string; second: string; accent: string }
const sat = (c: string, f: PartFinish = 'satin'): Partial<Part> => ({ color: c, finish: f });
const wood = (c: string): Partial<Part> => ({ color: c, finish: 'satin', fabric: 'wood' });
const cloth = (c: string): Partial<Part> => ({ color: c, finish: 'fabric', fabric: 'linen' });
const metal = (c: string): Partial<Part> => ({ color: c, finish: 'metal' });

/** a bar handle across a front at z, centred on (x, y) */
function bar(P: Part[], x: number, y: number, z: number, len: number, c: string, proud = 24) {
  P.push(cylinder(12, len, [x, y, z + proud - 6], { axis: 'x', ...metal(c) }));
  for (const sx of [-1, 1]) P.push(boxFrom(x + sx * (len / 2 - 10) - 5, y - 5, z, 10, 10, proud - 8, metal(c)));
}
/** a round knob on a front at z */
const knob = (P: Part[], x: number, y: number, z: number, c: string, proud = 22) => P.push(cylinder(proud + 6, proud, [x, y, z + proud / 2], { axis: 'z', ...metal(c) }));
/** tapered legs at a body's corners, from the floor up to h */
function legs(P: Part[], W: number, D: number, h: number, c: string, inset = 40) {
  for (const sx of [-1, 1]) for (const z of [inset, D - inset]) P.push(lathe([[16, 0], [22, h * 0.85], [22, h]], [sx * (W / 2 - inset), 0, z], wood(c)));
}
/** a stack of drawer fronts between two heights, each with its handle */
function drawers(P: Part[], x0: number, x1: number, y0: number, y1: number, z: number, n: number, face: Partial<Part>, handle: string, knobs = false) {
  const g = 4, h = (y1 - y0 - g * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    const y = y0 + i * (h + g);
    P.push(boxFrom(x0, y, z, x1 - x0, h, 18, face));
    if (knobs) knob(P, (x0 + x1) / 2, y + h * 0.55, z + 18, handle);
    else bar(P, (x0 + x1) / 2, y + h * 0.6, z + 18, Math.min(260, (x1 - x0) * 0.4), handle);
  }
}
/** a mattress's tape round an edge at height y */
function tape(P: Part[], W: number, D: number, y: number, c: string) {
  P.push(boxFrom(-W / 2, y - 6, D - 8, W, 12, 8, sat(c)), boxFrom(-W / 2, y - 6, 0, W, 12, 8, sat(c)));
  P.push(boxFrom(-W / 2, y - 6, 0, 8, 12, D, sat(c)), boxFrom(W / 2 - 8, y - 6, 0, 8, 12, D, sat(c)));
}
/** quilting on a top face W x D (z from the back): its stitch points in an even grid, set in from the edges */
function quilt(P: Part[], W: number, D: number, y: number, c: string, inset = 60) {
  const w = W - 2 * inset, d = D - 2 * inset, nx = Math.max(3, Math.round(w / 260)), nz = Math.max(4, Math.round(d / 260));
  for (let i = 1; i < nx; i++) for (let k = 1; k < nz; k++) P.push(cylinder(16, 4, [-w / 2 + (w * i) / nx, y, inset + (d * k) / nz], sat(c)));
}

function mattress({ W, D, H, body, second, accent }: Ctx, pillow: boolean): Part[] {
  const P: Part[] = [], base = pillow ? H * 0.7 : H, band = pillow ? 24 : 0;
  // the body; on a pillow top, the gusset band and the soft layer over it, set in a little
  P.push(cushion([W, base, D], [0, base / 2, D / 2], { ...cloth(body), radius: 40, crown: 6 }));
  tape(P, W, D, 8, second); tape(P, W, D, base - 8, second);
  if (pillow) {
    P.push(boxFrom(-W / 2 + 20, base, 20, W - 40, band, D - 40, cloth(tone(second, 0.9))));
    P.push(cushion([W - 30, H - base - band, D - 30], [0, base + band + (H - base - band) / 2, D / 2], { ...cloth(tone(body, 1.08)), radius: 50, crown: 10 }));
    tape(P, W - 30, D - 30, H - 6, second);
  }
  quilt(P, W, D, H - 1, tone(body, 0.85));
  // air vents along each side, a label on the foot
  for (const sx of [-1, 1]) for (const z of [D * 0.3, D * 0.7]) P.push(cylinder(26, 4, [sx * (W / 2), base * 0.5, z], { axis: 'x', ...metal('#c9ccd1') }));
  P.push(boxFrom(-W * 0.08, base * 0.3, D, W * 0.16, base * 0.35, 2, sat(accent)));
  return P;
}

/** a headboard's legs and backing: the posts at its ends to the floor, the board behind its upholstery */
function headboardFrame(P: Part[], W: number, D: number, H: number, y0: number, legC: string, back: string) {
  for (const sx of [-1, 1]) P.push(boxFrom(sx * (W / 2 - 25) - 25, 0, 0, 50, y0 + 60, D * 0.5, wood(legC)));
  P.push(boxFrom(-W / 2, y0, 0, W, H - y0, D * 0.35, wood(back)));
}

function headboardChannel({ W, D, H, body, second, accent }: Ctx): Part[] {
  const P: Part[] = [], y0 = Math.min(H * 0.38, 420);
  headboardFrame(P, W, D, H, y0, accent, second);
  // the channels, side by side across, each its own soft column
  const n = Math.max(4, Math.round(W / 150)), cw = W / n;
  for (let i = 0; i < n; i++) P.push(cushion([cw - 4, H - y0 - 10, D * 0.65], [-W / 2 + cw * (i + 0.5), y0 + (H - y0 - 10) / 2 + 5, D * 0.35 + D * 0.325], { ...cloth(body), radius: Math.min(30, cw * 0.25), crown: 5 }));
  return P;
}

function headboardTufted({ W, D, H, body, second, accent }: Ctx): Part[] {
  const P: Part[] = [], y0 = Math.min(H * 0.38, 420), ph = H - y0 - 40, pw = W - 80;
  headboardFrame(P, W, D, H, y0, accent, second);
  P.push(boxFrom(-W / 2, y0, D * 0.35, 40, H - y0, D * 0.55, wood(second)), boxFrom(W / 2 - 40, y0, D * 0.35, 40, H - y0, D * 0.55, wood(second)));
  P.push(boxFrom(-W / 2, H - 40, D * 0.35, W, 40, D * 0.55, wood(second)));
  // the buttoned panel: buttons in a diamond grid pressed into its front
  const at: [number, number][] = [], cols = Math.max(4, Math.round(pw / 180)), rows = Math.max(3, Math.round(ph / 180));
  for (let r = 0; r < rows; r++) for (let c = 0; c <= cols; c++) {
    const x = -pw / 2 + (pw * (c + (r % 2 ? 0.5 : 0))) / cols, y = -ph / 2 + (ph * (r + 0.5)) / rows;
    if (x > -pw / 2 + 20 && x < pw / 2 - 20) at.push([x, y]);
  }
  P.push(cushion([pw, ph, D * 0.65], [0, y0 + ph / 2, D * 0.35 + D * 0.325], { ...cloth(body), radius: 24, crown: 8, tufts: [{ face: 'front', at, depth: 14, radius: 22 }] }));
  // the buttons in their dimples, so they show in the drawings as well
  for (const [x, y] of at) P.push(cylinder(18, 6, [x, y0 + ph / 2 + y, D - 10], { axis: 'z', ...sat(tone(body, 0.7)) }));
  return P;
}

function dressingTable({ W, D, H, body, second, accent }: Ctx): Part[] {
  const P: Part[] = [], top = Math.min(760, H * 0.5), proud = 22, Dd = D - proud;
  // the top, the drawer bank at the right and a drawer under the top at the left, legs under the left
  P.push(boxFrom(-W / 2, top - 25, 0, W, 25, Dd, wood(second)));
  const bank = W * 0.4;
  P.push(boxFrom(W / 2 - bank, 0, 0, bank, top - 25, Dd - 18, wood(body)));
  drawers(P, W / 2 - bank + 4, W / 2 - 4, 60, top - 30, Dd - 18, 3, wood(tone(body, 1.05)), accent, true);
  P.push(boxFrom(-W / 2, top - 140, 0, W - bank, 115, Dd - 18, wood(body)));
  drawers(P, -W / 2 + 4, W / 2 - bank - 4, top - 136, top - 30, Dd - 18, 1, wood(tone(body, 1.05)), accent, true);
  for (const z of [30, Dd - 30]) P.push(boxFrom(-W / 2 + 10, 0, z - 20, 40, top - 140, 40, wood(body)));
  // the mirror standing on the back of the top, in its frame
  const mw = Math.min(W * 0.62, 700), my0 = top + 20;
  P.push(boxFrom(-mw / 2, my0, 0, mw, H - my0, 30, wood(accent)));
  P.push(boxFrom(-mw / 2 + 30, my0 + 30, 28, mw - 60, H - my0 - 60, 4, { color: '#d9e3e8', finish: 'glass', opacity: 0.95 }));
  P.push(boxFrom(-mw / 2 - 10, top, 0, mw + 20, 20, 60, wood(accent)));
  return P;
}

function chest({ W, D, H, body, second, accent }: Ctx): Part[] {
  const P: Part[] = [], plinth = 90, proud = 24, Dd = D - proud, n = Math.max(3, Math.round((H - plinth - 30) / 210));
  P.push(boxFrom(-W / 2 + 30, 0, 30, W - 60, plinth, Dd - 50, wood(tone(body, 0.8))));
  P.push(boxFrom(-W / 2 + 6, plinth, 0, W - 12, H - plinth - 25, Dd - 18, wood(body)));
  P.push(boxFrom(-W / 2, H - 25, 0, W, 25, Dd, wood(second)));
  drawers(P, -W / 2 + 10, W / 2 - 10, plinth + 6, H - 30, Dd - 18, n, wood(tone(body, 1.06)), accent);
  return P;
}

function sideboard({ W, D, H, body, second, accent }: Ctx): Part[] {
  const P: Part[] = [], legH = Math.min(160, H * 0.2), proud = 24, Dd = D - proud;
  legs(P, W, Dd - 20, legH + 5, accent);
  P.push(boxFrom(-W / 2 + 6, legH, 0, W - 12, H - legH - 25, Dd - 18, wood(body)));
  P.push(boxFrom(-W / 2, H - 25, 0, W, 25, Dd, wood(second)));
  // two doors at the left with their bars upright, a bank of drawers at the right
  const split = W / 2 - Math.max(360, W * 0.3), y0 = legH + 6, y1 = H - 30;
  const dw = (split - (-W / 2 + 10) - 4) / 2;
  for (let i = 0; i < 2; i++) {
    const x0 = -W / 2 + 10 + i * (dw + 4);
    P.push(boxFrom(x0, y0, Dd - 18, dw, y1 - y0, 18, wood(tone(body, 1.06))));
    const hx = i ? x0 + 30 : x0 + dw - 30;
    P.push(cylinder(12, (y1 - y0) * 0.3, [hx, (y0 + y1) / 2, Dd + proud - 6], metal(accent)));
    for (const y of [(y0 + y1) / 2 - (y1 - y0) * 0.13, (y0 + y1) / 2 + (y1 - y0) * 0.13]) P.push(boxFrom(hx - 5, y - 5, Dd, 10, 10, proud - 8, metal(accent)));
  }
  drawers(P, split + 4, W / 2 - 10, y0, y1, Dd - 18, 3, wood(tone(body, 1.06)), accent);
  return P;
}

function consoleSlim({ W, D, H, body, second, accent }: Ctx): Part[] {
  const P: Part[] = [], leg = 30;
  // the top, four slim square legs, a drawer under the top (its knob inside the depth), a shelf low down between the legs
  P.push(boxFrom(-W / 2, H - 30, 0, W, 30, D, wood(body)));
  for (const sx of [-1, 1]) for (const z of [leg, D - leg]) P.push(boxFrom(sx * (W / 2 - 40) - leg / 2, 0, z - leg / 2, leg, H - 30, leg, metal(accent)));
  P.push(boxFrom(-W / 2 + 25, H - 150, 20, W - 50, 120, D - 50, wood(tone(body, 0.92))));
  P.push(boxFrom(-W * 0.22, H - 140, D - 48, W * 0.44, 100, 18, wood(tone(body, 1.06))));
  knob(P, 0, H - 90, D - 30, accent, 16);
  P.push(boxFrom(-W / 2 + 25, H * 0.2, leg, W - 50, 22, D - 2 * leg, wood(second)));
  return P;
}

function wardrobe({ W, D, H, body, second, accent }: Ctx): Part[] {
  const P: Part[] = [], plinth = 80, proud = 26, Dd = D - proud, n = W >= 1300 ? 3 : 2, cornice = 40;
  P.push(boxFrom(-W / 2 + 20, 0, 20, W - 40, plinth, Dd - 40, wood(tone(body, 0.8))));
  P.push(boxFrom(-W / 2 + 4, plinth, 0, W - 8, H - plinth - cornice, Dd - 18, wood(body)));
  P.push(boxFrom(-W / 2, H - cornice, 0, W, cornice, Dd, wood(second)));
  // the doors, each its long handle at its meeting edge; the middle door of three a mirror
  const g = 4, dw = (W - 8 - g * (n - 1)) / n, y0 = plinth + 4, y1 = H - cornice - 4;
  for (let i = 0; i < n; i++) {
    const x0 = -W / 2 + 4 + i * (dw + g);
    P.push(boxFrom(x0, y0, Dd - 18, dw, y1 - y0, 18, wood(tone(body, 1.05))));
    if (n === 3 && i === 1) P.push(boxFrom(x0 + 40, y0 + 120, Dd, dw - 80, (y1 - y0) - 240, 3, { color: '#d9e3e8', finish: 'glass', opacity: 0.95 }));
    const hx = n === 2 ? (i === 0 ? x0 + dw - 40 : x0 + 40) : i === 0 ? x0 + dw - 40 : x0 + 40;
    P.push(cylinder(14, Math.min(600, (y1 - y0) * 0.35), [hx, (y0 + y1) / 2, Dd + proud - 7], metal(accent)));
    for (const sy of [-1, 1]) P.push(boxFrom(hx - 5, (y0 + y1) / 2 + sy * Math.min(270, (y1 - y0) * 0.16) - 5, Dd, 10, 10, proud - 8, metal(accent)));
  }
  return P;
}

function shoeRack({ W, D, H, body, second, accent }: Ctx): Part[] {
  const P: Part[] = [], legH = 100, Dd = D - 6, n = Math.max(2, Math.round((H - legH) / 300));
  for (const sx of [-1, 1]) for (const z of [40, Dd - 40]) P.push(cylinder(30, legH, [sx * (W / 2 - 50), legH / 2, z], metal(accent)));
  P.push(boxFrom(-W / 2 + 4, legH, 0, W - 8, H - legH - 25, Dd - 18, wood(body)));
  P.push(boxFrom(-W / 2, H - 25, 0, W, 25, Dd, wood(second)));
  // the tip-out flaps, each tipped a little at its top, a grip slot across it
  const g = 4, fh = (H - legH - 30 - g * (n - 1)) / n;
  for (let i = 0; i < n; i++) {
    const y = legH + 2 + i * (fh + g);
    P.push({ ...boxFrom(-W / 2 + 8, y, Dd - 18, W - 16, fh, 18, wood(tone(body, 1.06))), rot: [-2, 0, 0] });
    P.push(boxFrom(-W * 0.2, y + fh - 50, Dd, W * 0.4, 18, 6, metal(accent)));
  }
  return P;
}

function bookshelf({ W, D, H, body, second, accent }: Ctx): Part[] {
  const P: Part[] = [], t = 18, plinth = 70, n = Math.max(3, Math.round((H - plinth) / 360));
  for (const sx of [-1, 1]) P.push(boxFrom(sx * (W / 2 - t / 2) - t / 2, 0, 0, t, H, D, wood(body)));
  P.push(boxFrom(-W / 2 + t, H - t, 0, W - 2 * t, t, D, wood(body)), boxFrom(-W / 2 + t, 0, 30, W - 2 * t, plinth, D - 40, wood(tone(body, 0.85))));
  P.push(boxFrom(-W / 2 + t, plinth, 0, W - 2 * t, H - plinth - t, 6, wood(second)));
  // the shelves, and books on them in a row of their own heights and colours, some leaning
  const gap = (H - plinth - t) / n, cols = [accent, second, tone(accent, 0.7), tone(second, 0.75), '#e8e2d4', tone(body, 0.6)];
  for (let i = 0; i <= n - 1; i++) {
    const y = plinth + i * gap;
    if (i > 0) P.push(boxFrom(-W / 2 + t, y - t / 2, 6, W - 2 * t, t, D - 6, wood(body)));
    let x = -W / 2 + t + 20, k = i * 3;
    const lim = W / 2 - t - (i % 2 ? W * 0.35 : 60);
    while (x < lim - 40) {
      const bw = 24 + ((k * 7) % 4) * 6, bh = Math.min(gap - 40, gap * (0.62 + ((k * 5) % 5) * 0.06)), bd = Math.min(D - 40, 160 + ((k * 3) % 3) * 30);
      P.push(boxFrom(x, y + t / 2, D - 20 - bd, bw, bh, bd, sat(cols[k % cols.length], 'matte')));
      x += bw + 2; k++;
    }
  }
  return P;
}

const BUILD: Record<Design, (c: Ctx) => Part[]> = {
  mattress_plain: (c) => mattress(c, false), mattress_pillow_top: (c) => mattress(c, true),
  headboard_channel: headboardChannel, headboard_tufted: headboardTufted, dressing_table_mirror: dressingTable, chest_of_drawers: chest,
  sideboard, console_slim: consoleSlim, wardrobe_free_standing: wardrobe, shoe_rack: shoeRack, bookshelf,
};

export const storeBedroom: GeneratorDef = {
  key: 'furniture.storeBedroom@1',
  label: 'Bedroom, storage or occasional furniture, modelled to its photo',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: SIZE.chest_of_drawers,
  description: "A mattress, headboard, dressing table, chest of drawers, sideboard, console, free-standing wardrobe, shoe rack or bookshelf from the HomeLane Store drawn to its photo: a mattress's quilting, tape and vents; a headboard's channels or buttons on its legs; drawers, doors and flaps with their handles; a mirror in its frame; books on the shelves. Built to the stated size, in its own colours.",
  params: [
    choice('design', 'Built as', 'chest_of_drawers', DESIGNS),
    colour('body', 'Body or fabric colour (hex, from its photo)', '#8a6a4f'),
    colour('second', 'Top, frame or second colour (hex)', '#5b4636'),
    colour('accent', 'Handles, legs or trim (hex)', '#b8913f'),
  ],
  slots: [],
  mountFor: (p) => (/^headboard/.test(String(p.design)) ? 'wall' : 'floor'),
  build(ctx) {
    const d0 = s(ctx.params.design, 'chest_of_drawers') as Design, d = d0 in BUILD ? d0 : 'chest_of_drawers', def = SIZE[d];
    const W = ctx.dims.w || def.w, D = ctx.dims.d || def.d, H = ctx.dims.h || def.h;
    const c: Ctx = { W, D, H, body: hex(ctx.params.body, '#8a6a4f'), second: hex(ctx.params.second, '#5b4636'), accent: hex(ctx.params.accent, '#b8913f') };
    const kept = fitting(BUILD[d](c));
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${DESIGNS.find(([k]) => k === d)![1]}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm from its photo.`] };
  },
};
