// Home temples (mandirs) from the HomeLane Store drawn to their photos (PD, 25 Oct 2026: "bring forward 3-5 diverse
// ones per category ... sufficient detail that's visible"): a base cabinet on legs or a plinth, its drawers and doors;
// the open niche above with backlit gold jaali screens behind and beside it, the glowing Om at its back, LED strips
// along its edges, little pillars at its front, an arch or a canopy over it, glass shelves in the tall one. Built to
// the stated W x D x H in its own colours (hex, read off the photo).

import { boxFrom, cylinder, extrude, lathe, measure, tube, type Part } from '../../ir.js';
import { boardProfile, type BoardCut } from '../../profiles.js';
import { choice, fitting, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

type Design = 'temple_drawer' | 'temple_cabinet' | 'temple_tall_shelves';
const DESIGNS: [Design, string][] = [
  ['temple_drawer', 'Mandir on legs: a drawer under the niche, gold jaali back and sides lit from behind, an arch with its jaali crown'],
  ['temple_cabinet', 'Mandir with a cabinet: a drawer and two doors under the niche, gold jaali lit from behind, an arch over it'],
  ['temple_tall_shelves', 'Tall mandir: drawers and doors below, a mirrored niche with glass shelves, jaali sides, a lit canopy'],
];
const SIZE: Record<Design, { w: number; d: number; h: number }> = {
  temple_drawer: { w: 610, d: 406, h: 1118 }, temple_cabinet: { w: 610, d: 457, h: 1397 }, temple_tall_shelves: { w: 762, d: 457, h: 1905 },
};
interface Ctx { W: number; D: number; H: number; body: string; gold: string; glow: string }
const T = 18;

/** a board cut to an outline (a jaali, an arch opening) facing the front (axis z) or the side (axis x) */
function board(w: number, h: number, t: number, cut: BoardCut, at: [number, number, number], o: Partial<Part>, facing: 'front' | 'side' = 'front'): Part {
  return extrude(boardProfile(w, h, cut), facing === 'front' ? [w, h, t] : [t, h, w], at, { ...o, axis: facing === 'front' ? 'z' : 'x' });
}
const handle = (P: Part[], x: number, y: number, z: number, w = 90) => {
  P.push(cylinder(10, w, [x, y, z + 18], { axis: 'x', color: '#d6d9dd', finish: 'metal' }));
  for (const sx of [-1, 1]) P.push(cylinder(8, 18, [x + sx * (w / 2 - 6), y, z + 9], { axis: 'z', color: '#d6d9dd', finish: 'metal' }));
};

/** the niche: lit jaali back and sides, the Om glowing at the back, LED strips, the step the idols stand on, pillars */
function niche(P: Part[], W: number, D: number, y0: number, y1: number, c: Ctx, mirror = false) {
  const wood = { color: c.body, finish: 'satin' as const }, gold = { color: c.gold, finish: 'metal' as const }, glow = { color: c.glow, finish: 'emissive' as const };
  const h = y1 - y0, inner = W - 2 * T;
  // the sides, each a board with a gold jaali lit from behind on its inner face
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - T / 2);
    P.push(boxFrom(x - T / 2, y0, 0, T, h, D, wood));
    P.push(boxFrom(x - sx * (T / 2 + 3) - 1.5, y0 + 30, 40, 3, h - 60, D - 110, glow));
    P.push(board(D - 120, h - 80, 6, { pattern: { motif: 'quatrefoil', cell: 46, border: 18 } }, [x - sx * (T / 2 + 8), y0 + h / 2, 40 + (D - 120) / 2], gold, 'side'));
  }
  // the back: a lit panel (a mirror in the tall one), the gold jaali over it, the Om in its ring at the centre
  P.push(boxFrom(-W / 2, y0, 0, W, h, T, wood));
  P.push(boxFrom(-inner / 2, y0 + 10, T, inner, h - 20, 3, mirror ? { color: '#dfe6ea', finish: 'gloss' } : glow));
  if (!mirror) P.push(board(inner - 30, h - 60, 6, { pattern: { motif: 'sun', cell: 64, border: 20 } }, [0, y0 + h / 2, T + 8], gold));
  const oy = y0 + h * 0.62, r = Math.min(inner * 0.2, h * 0.14);
  P.push(cylinder(2 * r, 6, [0, oy, T + 16], { axis: 'z', ...glow }));
  P.push(tube(Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * Math.PI * 2; return [Math.cos(a) * r * 1.12, oy + Math.sin(a) * r * 1.12, T + 20] as [number, number, number]; }), 10, gold));
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; P.push(cylinder(r * 0.55, 4, [Math.cos(a) * r * 1.42, oy + Math.sin(a) * r * 1.42, T + 18], { axis: 'z', ...gold, top: r * 0.2 })); }
  // LED strips down the front edges and under the top
  for (const sx of [-1, 1]) P.push(boxFrom(sx * (inner / 2 - 8) - 4, y0 + 20, D - 30, 8, h - 40, 6, glow));
  P.push(boxFrom(-inner / 2 + 10, y1 - 14, D - 60, inner - 20, 6, 40, glow));
  // the step at the back for the idols, two little pillars at the front corners, gold capped
  P.push(boxFrom(-inner * 0.36, y0, T + 10, inner * 0.72, Math.min(90, h * 0.08), D * 0.38, { ...wood, radius: 4 }));
  const ph = Math.min(220, h * 0.25);
  for (const sx of [-1, 1]) {
    const x = sx * (inner / 2 - 40);
    P.push(lathe([[0, 0], [22, 0], [22, 14], [15, 22], [13, ph - 26], [20, ph - 16], [20, ph], [0, ph]], [x, y0, D - 50], wood));
    P.push(lathe([[0, 0], [18, 0], [10, 26], [0, 34]], [x, y0 + ph, D - 50], gold));
  }
}

/** an arch over the niche: a board with its scalloped opening, a gold jaali crown behind it, a top */
function arch(P: Part[], W: number, D: number, y0: number, y1: number, c: Ctx) {
  const h = y1 - y0, wood = { color: c.body, finish: 'satin' as const };
  P.push(board(W, h, T, { opening: { style: 'scalloped', border: 60, bottom: 0, lobes: 5, rise: Math.min(h * 0.55, 90) } }, [0, y0 + h / 2, D - T / 2], wood));
  P.push(board(W - 2 * T, h - 10, 6, { pattern: { motif: 'circles', cell: 36, border: 12 } }, [0, y0 + h / 2, D - T - 30], { color: c.gold, finish: 'metal' }));
  P.push(boxFrom(-W / 2, y0, 0, W, h, T, wood));
  P.push(boxFrom(-W / 2 - 8, y1 - 20, -4, W + 16, 20, D + 12, { ...wood, radius: 4 }));
  P.push(boxFrom(-W / 2 + 10, y1 - 34, D + 2, W - 20, 10, 6, { color: c.gold, finish: 'metal' }));
}

function templeDrawer(c: Ctx): Part[] {
  const { W, D, H, body } = c, P: Part[] = [], legH = Math.min(110, H * 0.1), base = Math.min(230, H * 0.2), archH = Math.min(170, H * 0.15);
  for (const sx of [-1, 1]) for (const z of [50, D - 50]) P.push(cylinder(42, legH, [sx * (W / 2 - 50), legH / 2, z], { color: '#c9ccd1', finish: 'metal' }));
  P.push(boxFrom(-W / 2, legH, 0, W, base, D, { color: body, finish: 'satin' }));
  P.push(boxFrom(-W / 2 + 14, legH + 18, D, W - 28, base - 36, 6, { color: tone(body, 0.97), finish: 'satin', radius: 3 }));
  handle(P, 0, legH + base / 2, D + 4);
  P.push(boxFrom(-W / 2 - 6, legH + base, -2, W + 12, 22, D + 10, { color: body, finish: 'satin', radius: 4 }));
  niche(P, W, D, legH + base + 22, H - archH, c);
  arch(P, W, D, H - archH, H, c);
  return P;
}

function templeCabinet(c: Ctx): Part[] {
  const { W, D, H, body } = c, P: Part[] = [], legH = Math.min(110, H * 0.08), base = Math.min(460, H * 0.32), archH = Math.min(180, H * 0.13);
  for (const sx of [-1, 1]) for (const z of [50, D - 50]) P.push(cylinder(42, legH, [sx * (W / 2 - 50), legH / 2, z], { color: '#c9ccd1', finish: 'metal' }));
  P.push(boxFrom(-W / 2, legH, 0, W, base, D, { color: body, finish: 'satin' }));
  const dh = base * 0.26, face = { color: tone(body, 0.97), finish: 'satin' as const, radius: 3 };
  P.push(boxFrom(-W / 2 + 12, legH + base - dh, D, W - 24, dh - 10, 6, face));
  handle(P, 0, legH + base - dh / 2, D + 4);
  for (const sx of [-1, 1]) {
    P.push(boxFrom(sx > 0 ? 2 : -W / 2 + 12, legH + 12, D, W / 2 - 14, base - dh - 20, 6, face));
    P.push(cylinder(10, 110, [sx * 34, legH + (base - dh) / 2, D + 16], { color: '#d6d9dd', finish: 'metal' }));
  }
  P.push(boxFrom(-W / 2 - 6, legH + base, -2, W + 12, 22, D + 10, { color: body, finish: 'satin', radius: 4 }));
  niche(P, W, D, legH + base + 22, H - archH, c);
  arch(P, W, D, H - archH, H, c);
  return P;
}

function templeTall(c: Ctx): Part[] {
  const { W, D, H, body, gold, glow } = c, P: Part[] = [], plinth = 60, base = Math.min(900, H * 0.47), canopy = Math.min(130, H * 0.07);
  const face = { color: tone(body, 1.04), finish: 'satin' as const, radius: 3 };
  P.push(boxFrom(-W / 2 + 20, 0, 20, W - 40, plinth, D - 40, { color: tone(body, 0.6), finish: 'satin' }));
  P.push(boxFrom(-W / 2, plinth, 0, W, base - plinth, D, { color: body, finish: 'satin' }));
  // two drawers over two doors, each with its pull
  const dh = (base - plinth) * 0.18;
  for (let i = 0; i < 2; i++) { const y = base - (i + 1) * dh; P.push(boxFrom(-W / 2 + 12, y + 4, D, W - 24, dh - 8, 6, face)); handle(P, 0, y + dh / 2, D + 4, 110); }
  for (const sx of [-1, 1]) {
    P.push(boxFrom(sx > 0 ? 3 : -W / 2 + 12, plinth + 10, D, W / 2 - 15, base - plinth - 2 * dh - 20, 6, face));
    P.push(cylinder(10, 130, [sx * 40, plinth + (base - plinth - 2 * dh) / 2, D + 16], { color: '#d6d9dd', finish: 'metal' }));
  }
  P.push(boxFrom(-W / 2 - 6, base, -2, W + 12, 24, D + 10, { color: body, finish: 'satin', radius: 4 }));
  // the niche: mirrored back, jaali sides lit, two glass shelves
  niche(P, W, D, base + 24, H - canopy, c, true);
  for (const k of [0.36, 0.64]) P.push(boxFrom(-W / 2 + T, base + 24 + (H - canopy - base - 24) * k, 30, W - 2 * T, 8, D - 60, { color: '#d9ece8', finish: 'glass', opacity: 0.35 }));
  // the canopy: a lit band of downlights under a cornice
  P.push(boxFrom(-W / 2 - 10, H - canopy, -4, W + 20, canopy, D + 14, { color: body, finish: 'satin', radius: 6 }));
  P.push(boxFrom(-W / 2 + 6, H - canopy - 8, D + 8, W - 12, 12, 6, { color: gold, finish: 'metal' }));
  for (let i = 0; i < 3; i++) P.push(cylinder(40, 3, [-W * 0.3 + i * W * 0.3, H - canopy - 1, D / 2], { color: glow, finish: 'emissive' }));
  return P;
}

const BUILD: Record<Design, (c: Ctx) => Part[]> = { temple_drawer: templeDrawer, temple_cabinet: templeCabinet, temple_tall_shelves: templeTall };

export const storeMandir: GeneratorDef = {
  key: 'furniture.storeMandir@1',
  label: 'Mandir, modelled to its photo',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: SIZE.temple_drawer,
  description: 'A home temple from the HomeLane Store drawn to its photo: its base with drawers or doors, the open niche with backlit gold jaali, the Om glowing at its back, LED strips, pillars, and an arch or a lit canopy over it. Built to the stated size, in its own colours.',
  params: [
    choice('design', 'Built as', 'temple_drawer', DESIGNS),
    colour('body', 'Body colour (hex, from its photo)', '#f4f2ee'),
    colour('gold', 'Jaali and trim colour (hex)', '#c9a24c'),
    colour('glow', 'LED glow colour (hex)', '#ffd892'),
  ],
  slots: [],
  mountFor: () => 'floor',
  build(ctx) {
    const d0 = s(ctx.params.design, 'temple_drawer') as Design, d = d0 in BUILD ? d0 : 'temple_drawer', def = SIZE[d];
    const W = ctx.dims.w || def.w, D = ctx.dims.d || def.d, H = ctx.dims.h || def.h;
    const kept = fitting(BUILD[d]({ W, D, H, body: hex(ctx.params.body, '#f4f2ee'), gold: hex(ctx.params.gold, '#c9a24c'), glow: hex(ctx.params.glow, '#ffd892') }));
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 },
      notes: [`${DESIGNS.find(([k]) => k === d)![1]}; built to ${Math.round(W)} x ${Math.round(D)} x ${Math.round(H)} mm from its photo.`, 'Bought, not manufactured: no cut list.'] };
  },
};
