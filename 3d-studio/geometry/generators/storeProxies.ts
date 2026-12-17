// Ready-made pieces from the HomeLane Store drawn as what they are, at the size the store states (PD, 21 Oct 2026: "I
// found some issues with the sofas and chairs ... I saw them as black modules"): chairs, storage and lamps had been plain
// blocks. Each is a proxy like the sofa and table ones (proxies.ts): a recognisable shape from boxes and cylinders, built
// to the stated W x D x H, its colour from its slots (the store's colour, services/storeMap.ts), every setting held to
// what its size takes and a detail that does not fit left out (fitting), so the build check passes at every setting.

import { boxFrom, cylinder, type Part } from '../ir.js';
import { b, choice, fitting, flag, n, num, s, type GeneratorContext, type GeneratorDef } from './types.js';

const METAL = '#9ea3ab', GLOW = '#fff1cf';
const dims = (ctx: GeneratorContext, d: { w: number; d: number; h: number }) => ({ W: ctx.dims.w || d.w, D: ctx.dims.d || d.d, H: ctx.dims.h || d.h });
const up = { slot: 'upholstery', finish: 'fabric' as const };
const frame = { slot: 'legs', finish: 'satin' as const };

/** four legs at the corners of a footprint, inset, each `h` high from y0 */
function legs(parts: Part[], x0: number, x1: number, z0: number, z1: number, h: number, dia: number, opts: Partial<Part>, y0 = 0) {
  const i = Math.min(40, (x1 - x0) / 4, (z1 - z0) / 4);
  for (const x of [x0 + i, x1 - i]) for (const z of [z0 + i, z1 - i]) parts.push(cylinder(dia, h, [x, y0 + h / 2, z], { ...opts, top: dia * 1.1 }));
}

export const CHAIR_STYLES: [string, string][] = [
  ['accent', 'Accent chair or armchair'], ['dining', 'Dining chair'], ['lounge', 'Lounge chair'], ['office', 'Office chair'],
  ['stool', 'Stool or pouf'], ['bar_stool', 'Bar stool'], ['recliner', 'Recliner'],
];
const SEAT: Record<string, number> = { accent: 420, dining: 460, lounge: 380, office: 470, recliner: 450 };

export const chairProxy: GeneratorDef = {
  key: 'proxy.chair@1',
  label: 'Chair (template)',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 700, d: 750, h: 850 },
  description: 'A chair built to the stated size: an accent chair or armchair, a dining, lounge or office chair, a stool, a bar stool or a recliner; its seat, back, arms and legs or base.',
  params: [
    choice('style', 'Chair', 'accent', CHAIR_STYLES),
    num('seat_height_mm', 'Seat height (0: as its kind sits)', 0, 0, 900, 10),
  ],
  slots: [{ slot_key: 'upholstery', label: 'Upholstery' }, { slot_key: 'legs', label: 'Frame and legs' }],
  mountFor: () => 'floor',
  build(ctx) {
    const { W, D, H } = dims(ctx, { w: 700, d: 750, h: 850 });
    const st = s(ctx.params.style, 'accent'), x0 = -W / 2, P: Part[] = [];
    const backless = st === 'stool' || st === 'bar_stool';
    // the seat under the top of the back (100 mm at least), its own height unless asked
    const seatY = Math.max(30, Math.min(n(ctx.params.seat_height_mm, 0) || (backless ? H : SEAT[st] ?? 430), backless ? H : H - 100));
    const cushion = Math.min(110, Math.max(30, seatY * 0.25));
    const arm = st === 'accent' || st === 'lounge' || st === 'recliner' ? Math.min(st === 'recliner' ? 160 : 90, W * 0.18) : 0;
    const backD = backless ? 0 : Math.min(st === 'recliner' ? 220 : 120, D * 0.25);
    const base = st === 'recliner' ? seatY - cushion : 0;                 // a recliner sits on its own upholstered base
    // the seat first: the part a chair is
    P.push(boxFrom(x0 + arm, seatY - cushion, backD * 0.6, W - 2 * arm, cushion, D - backD * 0.6, { ...up, radius: Math.min(30, cushion / 3) }));
    if (base > 0) P.push(boxFrom(x0, 0, 0, W, base, D, { ...up, radius: 20 }));
    if (!backless) P.push(boxFrom(x0 + arm, seatY - cushion, 0, W - 2 * arm, H - (seatY - cushion), backD, { ...up, radius: Math.min(40, backD / 3) }));
    // arms from the seat up on a chair that stands on legs; a recliner's to the floor
    const armY = st === 'recliner' ? base : Math.max(0, seatY - cushion - 60);
    if (arm > 0) for (const ax of [x0, -x0 - arm]) P.push(boxFrom(ax, armY, backD * 0.3, arm, Math.min(H, seatY + (st === 'recliner' ? 220 : 180)) - armY, D - backD * 0.3, { ...up, radius: Math.min(30, arm / 3) }));
    if (st === 'office') {
      // a gas lift on a five-star base on castors
      const lift = seatY - cushion - 60;
      P.push(cylinder(50, Math.max(1, lift), [0, 60 + lift / 2, D / 2], { color: '#2b2c30', finish: 'metal' }));
      for (let i = 0; i < 5; i++) { const a = (i * 72 * Math.PI) / 180, r = Math.min(W, D) * 0.4 - 25;
        P.push({ ...boxFrom(-r / 2, 40, -20, r, 30, 40, { color: '#2b2c30', finish: 'satin' }), at: [Math.cos(a) * r / 2, 55, D / 2 + Math.sin(a) * r / 2], rot: [0, -i * 72, 0] });
        P.push(cylinder(45, 40, [Math.cos(a) * r, 20, D / 2 + Math.sin(a) * r], { color: '#1d1e21', finish: 'satin' })); }
    } else if (base === 0) {
      const lh = seatY - cushion;
      legs(P, x0 + arm * 0.5, -x0 - arm * 0.5, 0, D, lh, Math.max(20, Math.min(40, W / 15)), frame);
      // a bar stool's footrest
      if (st === 'bar_stool' && lh > 400) P.push(boxFrom(x0 + 30, lh * 0.35, D / 2 - 10, W - 60, 20, 20, frame));
    }
    const kept = fitting(P);
    return { parts: kept, bounds: { w: W, h: H, d: D }, metrics: { units: 1 } };
  },
};

export const STORAGE_STYLES: [string, string][] = [
  ['cabinet', 'Cabinet with doors'], ['drawers', 'Chest of drawers'], ['sideboard', 'Sideboard: drawers over doors'], ['bookshelf', 'Bookshelf, open shelves'],
  ['shoe_rack', 'Shoe rack, tilt-out flaps'], ['console', 'Console table, a shelf under'], ['tv_unit', 'TV unit, low, drawers and open'],
];

export const storageProxy: GeneratorDef = {
  key: 'proxy.storage@1',
  label: 'Storage piece (template)',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 1200, d: 400, h: 800 },
  description: 'A ready-made storage piece built to the stated size: a cabinet, chest of drawers, sideboard, bookshelf, shoe rack, console or TV unit, its doors, drawers and shelves on legs or a plinth.',
  params: [
    choice('style', 'Piece', 'cabinet', STORAGE_STYLES),
    num('doors', 'Doors (0: as its width takes)', 0, 0, 6, 1, 'count'),
    num('drawers', 'Drawers (0: as its kind takes)', 0, 0, 8, 1, 'count'),
    num('shelves', 'Shelves (0: as its height takes)', 0, 0, 8, 1, 'count'),
    flag('legs', 'On legs', true),
  ],
  slots: [{ slot_key: 'body', label: 'Body' }, { slot_key: 'legs', label: 'Legs and handles' }],
  mountFor: () => 'floor',
  build(ctx) {
    const { W, D, H } = dims(ctx, { w: 1200, d: 400, h: 800 });
    const st = s(ctx.params.style, 'cabinet'), x0 = -W / 2, P: Part[] = [];
    const body = { slot: 'body', finish: 'satin' as const }, T = Math.min(18, W / 10, H / 10), G = 3;
    const legH = b(ctx.params.legs, true) ? Math.min(st === 'console' ? H - 2 * T : 120, H * (st === 'console' ? 0.9 : 0.25)) : 0;
    if (st === 'console') {
      // a top on four legs, a shelf under it
      P.push(boxFrom(x0, H - T, 0, W, T, D, body));
      legs(P, x0, -x0, 0, D, H - T, Math.max(20, Math.min(40, D / 8)), { slot: 'legs', finish: 'satin' });
      P.push(boxFrom(x0 + 30, Math.min(150, H * 0.2), 30, W - 60, T, D - 60, body));
      return { parts: fitting(P), bounds: { w: W, h: H, d: D }, metrics: { units: 1 } };
    }
    const y0 = legH, CH = H - legH;
    if (st === 'bookshelf') {
      // its sides, top, bottom and back, open shelves between
      P.push(boxFrom(x0, y0, 0, T, CH, D, body), boxFrom(-x0 - T, y0, 0, T, CH, D, body), boxFrom(x0 + T, y0, 0, W - 2 * T, T, D, body), boxFrom(x0 + T, H - T, 0, W - 2 * T, T, D, body), boxFrom(x0 + T, y0 + T, 0, W - 2 * T, CH - 2 * T, 6, body));
      const k = Math.max(1, Math.min(8, Math.round(n(ctx.params.shelves, 0)) || Math.floor(CH / 320)));
      for (let i = 1; i <= k; i++) P.push(boxFrom(x0 + T, y0 + (i * CH) / (k + 1) - T / 2, 6, W - 2 * T, T, D - 6, body));
    } else {
      // the carcass, its fronts across its face, its handles inside its stated depth
      const HD = Math.min(14, D * 0.05);
      P.push(boxFrom(x0, y0, 0, W, CH, D - T - HD, body));
      const fz = D - T - HD, handle = (x: number, y: number, w: number) => P.push(boxFrom(x - w / 2, y - 6, D - HD, w, 12, HD, { slot: 'legs', finish: 'metal' }));
      const across = (n0: number, yA: number, h: number, isDrawer: boolean) => {
        const fw = W / n0;
        for (let i = 0; i < n0; i++) {
          P.push(boxFrom(x0 + i * fw + G / 2, yA + G / 2, fz, fw - G, h - G, T, body));
          handle(isDrawer ? x0 + (i + 0.5) * fw : x0 + (i + (i % 2 ? 0.15 : 0.85)) * fw, yA + (isDrawer ? h / 2 : h * 0.6), Math.min(120, fw * 0.4));
        }
      };
      const doors = Math.max(0, Math.min(6, Math.round(n(ctx.params.doors, 0)))) || Math.max(1, Math.round(W / 450));
      const drawers = Math.max(0, Math.min(8, Math.round(n(ctx.params.drawers, 0)))) || (st === 'drawers' ? Math.max(2, Math.min(6, Math.round(CH / 180))) : st === 'sideboard' || st === 'tv_unit' ? 1 : 0);
      if (st === 'drawers') { const dh = CH / drawers; for (let j = 0; j < drawers; j++) across(W > 900 ? 2 : 1, y0 + j * dh, dh, true); }
      else if (st === 'shoe_rack') { const rows = Math.max(1, Math.min(4, Math.round(CH / 250))), rh = CH / rows; for (let j = 0; j < rows; j++) across(Math.max(1, Math.round(W / 600)), y0 + j * rh, rh, true); }
      else if (st === 'tv_unit') { const dh = Math.min(CH * 0.5, 180); across(Math.max(1, Math.round(W / 600)), y0, dh, true); P.push(boxFrom(x0 + T, y0 + dh + G, fz - 4, W - 2 * T, CH - dh - T - G, 4, { color: '#1d1e21' })); }
      else {
        const dh = st === 'sideboard' && drawers ? Math.min(180, CH * 0.3) : 0;
        if (dh) across(Math.max(1, Math.min(drawers, 4)), H - dh, dh, true);
        across(doors, y0, CH - dh, false);
      }
    }
    if (legH > 0) legs(P, x0, -x0, 0, D - T - Math.min(14, D * 0.05), legH, Math.max(20, Math.min(40, D / 10)), { slot: 'legs', finish: 'satin' });
    return { parts: fitting(P), bounds: { w: W, h: H, d: D }, metrics: { units: 1 } };
  },
};

export const LAMP_STYLES: [string, string][] = [
  ['table', 'Table lamp'], ['floor', 'Floor lamp'], ['pendant', 'Pendant'], ['wall', 'Wall light'], ['chandelier', 'Chandelier'],
  ['strip', 'Strip or profile light'], ['spot', 'Spot or downlight'],
];

export const lampProxy: GeneratorDef = {
  key: 'proxy.lamp@1',
  label: 'Light (template)',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 400, d: 400, h: 600 },
  description: 'A light built to the stated size: a table or floor lamp, a pendant or chandelier hung from the ceiling, a wall light, a strip or profile light, or a spot.',
  params: [choice('style', 'Light', 'table', LAMP_STYLES)],
  slots: [{ slot_key: 'shade', label: 'Shade or body' }, { slot_key: 'legs', label: 'Base, stem and fittings' }],
  mountFor: (p) => (p.style === 'pendant' || p.style === 'chandelier' || p.style === 'spot' ? 'ceiling' : p.style === 'wall' ? 'wall' : p.style === 'strip' ? 'hosted' : p.style === 'floor' ? 'floor' : 'countertop'),
  build(ctx) {
    const { W, D, H } = dims(ctx, { w: 400, d: 400, h: 600 });
    const st = s(ctx.params.style, 'table'), P: Part[] = [], dia = Math.min(W, D);
    const shade = { slot: 'shade', finish: 'satin' as const }, metal = { slot: 'legs', finish: 'metal' as const }, glow = { color: GLOW, finish: 'emissive' as const };
    if (st === 'strip') {
      P.push(boxFrom(-W / 2, 0, 0, W, H, D, { slot: 'legs', finish: 'metal' }));
      P.push(boxFrom(-W / 2 + 2, -1, 2, W - 4, 1, D - 4, glow));
    } else if (st === 'spot') {
      P.push(cylinder(dia, H, [0, H / 2, D / 2], metal));
      P.push(cylinder(dia * 0.7, 1, [0, -0.5, D / 2], glow));
    } else if (st === 'pendant' || st === 'chandelier') {
      // a shade hung on its cord from a ceiling rose
      const sh = Math.min(H * 0.45, Math.max(60, dia * 0.8)), rose = Math.min(20, H * 0.05);
      P.push(cylinder(dia * (st === 'chandelier' ? 0.9 : 1), sh, [0, sh / 2, D / 2], { ...shade, top: dia * (st === 'chandelier' ? 0.6 : 0.4) }));
      P.push(cylinder(Math.min(120, dia * 0.4), rose, [0, H - rose / 2, D / 2], metal));
      P.push(cylinder(6, Math.max(1, H - sh - rose), [0, sh + (H - sh - rose) / 2, D / 2], metal));
      P.push(cylinder(dia * 0.5, 2, [0, 1, D / 2], glow));
    } else if (st === 'wall') {
      // a back plate on the wall, an arm, a shade
      const sh = Math.min(H * 0.6, dia);
      P.push(cylinder(Math.min(dia, H) * 0.6, H - sh, [0, (H - sh) / 2, D * 0.5], { ...shade, top: Math.min(dia, H) * 0.4 }));
      P.push(boxFrom(-Math.min(60, W / 3), H * 0.2, 0, Math.min(120, W * 0.66), H * 0.6, Math.min(20, D * 0.2), metal));
      P.push(boxFrom(-10, H * 0.45, 0, 20, 20, D * 0.5, metal));
    } else {
      // a table or floor lamp: a base, a stem, a shade at the top
      const sh = Math.min(H * (st === 'floor' ? 0.25 : 0.45), Math.max(80, dia * 0.9)), baseH = Math.min(30, H * 0.05);
      P.push(cylinder(dia, sh, [0, H - sh / 2, D / 2], { ...shade, top: dia * 0.7 }));
      P.push(cylinder(dia * 0.5, baseH, [0, baseH / 2, D / 2], metal));
      P.push(cylinder(Math.max(8, dia * 0.06), Math.max(1, H - sh - baseH), [0, baseH + (H - sh - baseH) / 2, D / 2], metal));
      P.push(cylinder(dia * 0.4, 2, [0, H - sh + 1, D / 2], glow));
    }
    return { parts: fitting(P), bounds: { w: W, h: H, d: D }, metrics: { units: 1 } };
  },
};

