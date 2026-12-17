// Parametric modular units: carcass + fronts + hardware, generated from parameters.
// Board sizes and clearances are typical workshop conventions, not taken from a
// CID. Every board, profile and handle carries a `cut` spec so the same geometry
// yields the cut list; internal parts (drawer boxes, shelves) are `hidden`.

import { boxFrom, cylinder, measure, mmToFt, splitLongPanels, sqmmToSqft, type CutSpec, type Part } from '../ir.js';
import { b, choice, flag, n, num, s, type GeneratorDef } from './types.js';

export const BOARD = { carcass: 18, back: 8, front: 18, drawer: 12, drawerBottom: 8, kick: 16 } as const;
const T = BOARD.carcass;
const BACK = BOARD.back;
const FT = BOARD.front;
const GAP = 3;       // gap between fronts
const GOLA_H = 35;   // handleless channel height
const RUNNER = 13;   // side clearance for a side-mount drawer runner, each side
const METAL = '#b9bec6';
const DARK = '#2b2d33';

type Handle = 'bar' | 'knob' | 'gola' | 'none';

interface FrontRect { x0: number; y0: number; w: number; h: number; kind: 'drawer' | 'shutter-l' | 'shutter-r' | 'flap'; name?: string }

const cut = (name: string, group: CutSpec['group'], band?: CutSpec['band'], grain?: CutSpec['grain'], more: Partial<CutSpec> = {}): { cut: CutSpec } =>
  ({ cut: { name, group, ...(band ? { band } : {}), ...(grain ? { grain } : {}), ...more } });

/** Fronts plus their handles, on the plane z = zFront. */
function fronts(rects: FrontRect[], zFront: number, handle: Handle, names: Partial<Record<FrontRect['kind'], string>> = {}): Part[] {
  const out: Part[] = [];
  for (const r of rects) {
    const name = r.name ?? names[r.kind] ?? (r.kind === 'drawer' ? 'Drawer front' : r.kind === 'flap' ? 'Flap' : 'Shutter');
    // shutter-l opens from its right edge, so its hinges are on the left
    const hinge = r.kind === 'shutter-l' ? 'left' : r.kind === 'shutter-r' ? 'right' : undefined;
    out.push(boxFrom(r.x0, r.y0, zFront, r.w, r.h, FT, { slot: 'shutter', finish: 'satin', ...cut(name, 'front', { x: 2, y: 2 }, 'y', hinge ? { hinge } : {}) }));
    if (handle === 'bar') {
      if (r.kind === 'drawer' || r.kind === 'flap') {
        const len = r.w > 500 ? 320 : 160;
        out.push(boxFrom(r.x0 + (r.w - len) / 2, r.y0 + r.h - 60, zFront + FT, len, 12, 25, { color: METAL, finish: 'metal', ...cut(`Bar handle ${len} mm`, 'hardware') }));
      } else {
        const len = Math.min(r.h - 80, 160);
        const x = r.kind === 'shutter-l' ? r.x0 + r.w - 45 : r.x0 + 33;
        out.push(boxFrom(x, r.y0 + r.h - 60 - len, zFront + FT, 12, len, 25, { color: METAL, finish: 'metal', ...cut(`Bar handle ${Math.round(len)} mm`, 'hardware') }));
      }
    } else if (handle === 'knob') {
      const x = r.kind === 'shutter-l' ? r.x0 + r.w - 50 : r.kind === 'shutter-r' ? r.x0 + 50 : r.x0 + r.w / 2;
      out.push(cylinder(30, 25, [x, r.y0 + r.h - 60, zFront + FT + 12.5], { axis: 'z', color: METAL, finish: 'metal', ...cut('Knob 30 mm', 'hardware') }));
    }
  }
  return out;
}

/** Split a width into n shutters with gaps; left half hinges left, right half hinges right. */
function shutterRow(x0: number, y0: number, w: number, h: number, count: number): FrontRect[] {
  const sw = (w - GAP * (count + 1)) / count;
  return Array.from({ length: count }, (_, i) => ({
    x0: x0 + GAP + i * (sw + GAP), y0, w: sw, h,
    kind: (count === 1 ? 'shutter-r' : i < count / 2 ? 'shutter-l' : 'shutter-r') as FrontRect['kind'],
  }));
}

function drawerStack(x0: number, y0: number, w: number, h: number, count: number): FrontRect[] {
  const dh = (h - GAP * (count + 1)) / count;
  return Array.from({ length: count }, (_, i) => ({ x0: x0 + GAP, y0: y0 + GAP + i * (dh + GAP), w: w - 2 * GAP, h: dh, kind: 'drawer' as const }));
}

/** Open carcass box (sides, bottom, top, back) from floor level y0. */
function carcass(W: number, H: number, CD: number, y0: number, withTop = true, prefix = '', sideBore?: CutSpec['lineBore']): Part[] {
  const m: Partial<CutSpec> = prefix ? { module: prefix.trim().toLowerCase() } : {};
  const sides: Partial<CutSpec> = { ...m, ...(sideBore ? { lineBore: sideBore } : {}) };
  const parts: Part[] = [
    boxFrom(-W / 2, y0, 0, T, H, CD, { slot: 'carcass', ...cut(`${prefix}Side panel`, 'carcass', { y: 1 }, undefined, sides) }),
    boxFrom(W / 2 - T, y0, 0, T, H, CD, { slot: 'carcass', ...cut(`${prefix}Side panel`, 'carcass', { y: 1 }, undefined, sides) }),
    boxFrom(-W / 2 + T, y0, 0, W - 2 * T, T, CD, { slot: 'carcass', ...cut(`${prefix}Bottom`, 'carcass', { x: 1 }, undefined, m) }),
  ];
  // a back too big for one board is made in the fewest equal pieces that fit,
  // side by side, joined behind a partition or batten
  const bw = W - 2 * T, bh = H - 2 * T;
  const fits = (a: number, c: number) => Math.min(a, c) <= 1200 && Math.max(a, c) <= 2420;
  let pieces = 1;
  while (!fits(bw / pieces, bh) && pieces < 8) pieces++;
  for (let i = 0; i < pieces; i++) {
    parts.push(boxFrom(-W / 2 + T + i * (bw / pieces), y0 + T, 0, bw / pieces, bh, BACK,
      { slot: 'carcass', ...cut(`${prefix}Back panel${pieces > 1 ? ' (split)' : ''}`, 'back', undefined, undefined, m) }));
  }
  if (withTop) parts.push(boxFrom(-W / 2 + T, y0 + H - T, 0, W - 2 * T, T, CD, { slot: 'carcass', ...cut(`${prefix}Top`, 'carcass', { x: 1 }, undefined, m) }));
  return parts;
}

/** One adjustable shelf, set back from the fronts. Internal, so not drawn. */
function shelf(W: number, y: number, CD: number, name = 'Shelf'): Part {
  return boxFrom(-W / 2 + T, y, BACK, W - 2 * T, T, CD - BACK - 20, { slot: 'carcass', hidden: true, ...cut(name, 'shelf', { x: 1 }) });
}

/**
 * Drawer boxes behind drawer fronts, sized for side-mount runners: box width
 * leaves RUNNER mm each side, depth is the runner length (50 mm steps).
 */
function drawerBoxes(rects: FrontRect[], W: number, CD: number): Part[] {
  const out: Part[] = [];
  const bw = W - 2 * T - 2 * RUNNER;
  const bd = Math.max(250, Math.floor((CD - BACK - 20) / 50) * 50);
  const DB = BOARD.drawer;
  for (const r of rects.filter((x) => x.kind === 'drawer')) {
    const bh = Math.round(Math.max(70, Math.min(r.h - 50, 250)));
    const x0 = -bw / 2, y0 = r.y0 + 20, z0 = CD - bd;
    const o = { slot: 'carcass', hidden: true } as const;
    out.push(
      boxFrom(x0, y0, z0, DB, bh, bd, { ...o, ...cut('Drawer side', 'drawer', { z: 1 }) }),
      boxFrom(x0 + bw - DB, y0, z0, DB, bh, bd, { ...o, ...cut('Drawer side', 'drawer', { z: 1 }) }),
      boxFrom(x0 + DB, y0, z0, bw - 2 * DB, bh, DB, { ...o, ...cut('Drawer back', 'drawer', { x: 1 }) }),
      boxFrom(x0 + DB, y0, z0 + bd - DB, bw - 2 * DB, bh, DB, { ...o, ...cut('Drawer inner front', 'drawer', { x: 1 }) }),
      boxFrom(x0 + DB, y0, z0 + DB, bw - 2 * DB, BOARD.drawerBottom, bd - 2 * DB, { ...o, ...cut('Drawer bottom', 'drawer') }),
    );
  }
  return out;
}

function kick(W: number, plinth: number, CD: number): Part[] {
  return plinth > 0 ? [boxFrom(-W / 2, 0, CD - 50 - BOARD.kick, W, plinth, BOARD.kick, { slot: 'carcass', ...cut('Plinth / kick board', 'plinth', { x: 1 }) })] : [];
}

function gola(W: number, y: number, CD: number): Part {
  return boxFrom(-W / 2, y, CD - 22, W, GOLA_H, 22 + FT - 4, { color: DARK, finish: 'metal', ...cut('Handleless channel (G / Gola)', 'profile') });
}

const counts = (rects: FrontRect[]) => ({
  shutters: rects.filter((r) => r.kind === 'shutter-l' || r.kind === 'shutter-r').length,
  drawers: rects.filter((r) => r.kind === 'drawer').length,
  flaps: rects.filter((r) => r.kind === 'flap').length,
});
const area = (rects: FrontRect[]) => sqmmToSqft(rects.reduce((a, r) => a + r.w * r.h, 0));

const HANDLES: [string, string][] = [['bar', 'Bar handle'], ['knob', 'Knob'], ['gola', 'Handleless (G-profile / Gola)'], ['none', 'Push to open']];

// ---------------------------------------------------------------------------

export const baseUnit: GeneratorDef = {
  key: 'modular.baseUnit@1',
  label: 'Kitchen base unit',
  kinds: ['parametric'],
  description: 'Floor-standing carcass on a plinth with shutters, drawers or both, and an optional worktop.',
  params: [
    num('width_mm', 'Width', 600, 300, 1200, 50),
    num('depth_mm', 'Depth (incl. front)', 578, 500, 650, 10),
    num('carcass_height_mm', 'Carcass height', 720, 500, 850, 10),
    num('plinth_mm', 'Plinth', 100, 0, 150, 10),
    choice('front', 'Front', 'drawers', [['shutters', 'Shutters'], ['drawers', 'Drawers'], ['drawer_shutter', 'Drawer over shutters']]),
    num('shutter_count', 'Shutters', 2, 1, 2, 1, 'count'),
    num('drawer_count', 'Drawers', 3, 2, 4, 1, 'count'),
    choice('handle', 'Handle', 'gola', HANDLES),
    flag('worktop', 'Worktop', true),
  ],
  slots: [
    { slot_key: 'shutter', label: 'Shutters & drawer fronts' },
    { slot_key: 'carcass', label: 'Carcass', substrate_code: 'bwr-plywood' },
    { slot_key: 'worktop', label: 'Worktop' },
  ],
  hiddenParams: (p) => [...(p.front === 'shutters' ? ['drawer_count'] : []), ...(p.front === 'drawers' ? ['shutter_count'] : []), ...(p.front === 'drawer_shutter' ? ['shutter_count', 'drawer_count'] : [])],
  build({ params: p }) {
    const W = n(p.width_mm, 600), D = n(p.depth_mm, 578), H = n(p.carcass_height_mm, 720), P = n(p.plinth_mm, 100);
    const handle = s(p.handle, 'gola') as Handle, front = s(p.front, 'drawers');
    const CD = D - FT;
    const parts: Part[] = [...kick(W, P, CD), ...carcass(W, H, CD, P)];
    const top = handle === 'gola' ? P + H - GOLA_H : P + H;
    if (handle === 'gola') parts.push(gola(W, top, CD));
    const fh = top - P;
    let rects: FrontRect[];
    if (front === 'drawers') rects = drawerStack(-W / 2, P, W, fh, Math.round(n(p.drawer_count, 3)));
    else if (front === 'drawer_shutter') {
      const dh = Math.round(fh * 0.24);
      rects = [...shutterRow(-W / 2, P + GAP, W, fh - dh - 2 * GAP, W > 600 ? 2 : 1), ...drawerStack(-W / 2, P + fh - dh - GAP, W, dh + GAP, 1)];
    } else rects = shutterRow(-W / 2, P + GAP, W, fh - 2 * GAP, Math.round(n(p.shutter_count, 2)));
    parts.push(...fronts(rects, CD, handle));
    parts.push(...drawerBoxes(rects, W, CD));
    if (front !== 'drawers') parts.push(shelf(W, P + T + (fh - T) * 0.42, CD));
    if (b(p.worktop, true)) parts.push(boxFrom(-W / 2, P + H, 0, W, 40, D + 20, { slot: 'worktop', finish: 'gloss', ...cut('Worktop', 'worktop', { x: 1 }) }));
    return {
      parts, bounds: measure(parts),
      metrics: { length_rft: mmToFt(W), front_sqft: area(rects), units: 1, ...counts(rects) },
    };
  },
};

export const wallUnit: GeneratorDef = {
  key: 'modular.wallUnit@1',
  label: 'Kitchen wall unit',
  kinds: ['parametric'],
  description: 'Wall-hung carcass with shutters, a lift-up flap or aluminium-framed glass.',
  params: [
    num('width_mm', 'Width', 800, 300, 1200, 50),
    num('depth_mm', 'Depth (incl. front)', 350, 300, 400, 10),
    num('height_mm', 'Height', 720, 360, 900, 10),
    num('mount_height_mm', 'Bottom above floor', 1450, 1300, 1700, 10, 'mm', 'host'),
    choice('front', 'Front', 'shutters', [['shutters', 'Shutters'], ['lift_up', 'Lift-up flap'], ['glass', 'Glass shutters']]),
    num('shutter_count', 'Shutters', 2, 1, 2, 1, 'count'),
    choice('handle', 'Handle', 'bar', HANDLES),
  ],
  slots: [
    { slot_key: 'shutter', label: 'Shutters' },
    { slot_key: 'carcass', label: 'Carcass', substrate_code: 'bwr-plywood' },
  ],
  hiddenParams: (p) => (p.front === 'lift_up' ? ['shutter_count'] : []),
  build({ params: p }) {
    const W = n(p.width_mm, 800), D = n(p.depth_mm, 350), H = n(p.height_mm, 720), Y = n(p.mount_height_mm, 1450);
    const handle = s(p.handle, 'bar') as Handle, front = s(p.front, 'shutters');
    const CD = D - FT;
    const parts: Part[] = carcass(W, H, CD, Y);
    parts.push(shelf(W, Y + H / 2 - T / 2, CD));
    let rects: FrontRect[];
    if (front === 'lift_up') rects = [{ x0: -W / 2 + GAP, y0: Y + GAP, w: W - 2 * GAP, h: H - 2 * GAP, kind: 'flap' }];
    else rects = shutterRow(-W / 2, Y + GAP, W, H - 2 * GAP, Math.round(n(p.shutter_count, 2)));
    if (front === 'glass') {
      for (const r of rects) {
        const f = 22; // aluminium frame width
        const prof = { color: DARK, finish: 'metal' as const, ...cut('Aluminium frame profile', 'profile') };
        parts.push(
          boxFrom(r.x0, r.y0, CD, r.w, f, FT, prof),
          boxFrom(r.x0, r.y0 + r.h - f, CD, r.w, f, FT, prof),
          boxFrom(r.x0, r.y0 + f, CD, f, r.h - 2 * f, FT, prof),
          boxFrom(r.x0 + r.w - f, r.y0 + f, CD, f, r.h - 2 * f, FT, prof),
          boxFrom(r.x0 + f, r.y0 + f, CD + 6, r.w - 2 * f, r.h - 2 * f, 5, { color: '#d4e8e2', finish: 'glass', ...cut('Glass panel 5 mm', 'glass') }),
        );
      }
      parts.push(...fronts(rects, CD, handle).filter((x) => x.finish === 'metal'));
    } else parts.push(...fronts(rects, CD, handle));
    return {
      parts, bounds: { ...measure(parts), h: H },
      metrics: { length_rft: mmToFt(W), front_sqft: area(rects), units: 1, ...counts(rects) },
      notes: [`Previewed hung ${Y} mm above the floor; the room builder sets the real height.`],
    };
  },
};

export const tallUnit: GeneratorDef = {
  key: 'modular.tallUnit@1',
  label: 'Tall unit with appliance niche',
  kinds: ['parametric'],
  description: 'Full-height unit with an open niche for a built-in oven or microwave, drawers below and a shutter above.',
  params: [
    num('width_mm', 'Width', 600, 450, 900, 50),
    num('depth_mm', 'Depth (incl. front)', 578, 540, 650, 10),
    num('height_mm', 'Height (incl. plinth)', 2100, 1800, 2400, 10),
    num('plinth_mm', 'Plinth', 100, 0, 150, 10),
    num('niche_bottom_mm', 'Niche bottom above floor', 850, 450, 1200, 10),
    num('niche_height_mm', 'Niche height', 590, 380, 1000, 5),
    num('drawer_count', 'Drawers below niche', 2, 0, 3, 1, 'count'),
    choice('handle', 'Handle', 'bar', HANDLES),
  ],
  slots: [
    { slot_key: 'shutter', label: 'Shutters & drawer fronts' },
    { slot_key: 'carcass', label: 'Carcass', substrate_code: 'bwr-plywood' },
  ],
  build({ params: p }) {
    const W = n(p.width_mm, 600), D = n(p.depth_mm, 578), H = n(p.height_mm, 2100), P = n(p.plinth_mm, 100);
    const nb = n(p.niche_bottom_mm, 850), nh = n(p.niche_height_mm, 590);
    const handle = s(p.handle, 'bar') as Handle;
    const CD = D - FT;
    const CH = H - P;
    const parts: Part[] = [...kick(W, P, CD), ...carcass(W, CH, CD, P)];
    // niche shelves and a dark back so the opening reads
    parts.push(boxFrom(-W / 2 + T, nb - T, 0, W - 2 * T, T, CD, { slot: 'carcass', ...cut('Niche bottom', 'carcass', { x: 1 }) }));
    parts.push(boxFrom(-W / 2 + T, nb + nh, 0, W - 2 * T, T, CD, { slot: 'carcass', ...cut('Niche top', 'carcass', { x: 1 }) }));
    parts.push(boxFrom(-W / 2 + T, nb, BACK, W - 2 * T, nh, 2, { color: '#3a3c42', noPlan: true }));
    const rects: FrontRect[] = [];
    const lowerH = nb - T - P;
    const dc = Math.round(n(p.drawer_count, 2));
    if (lowerH > 60) rects.push(...(dc > 0 ? drawerStack(-W / 2, P, W, lowerH, dc) : shutterRow(-W / 2, P + GAP, W, lowerH - 2 * GAP, 1)));
    const upperY = nb + nh + T;
    const upperH = H - upperY;
    if (upperH > 60) rects.push(...shutterRow(-W / 2, upperY + GAP, W, upperH - 2 * GAP, W > 600 ? 2 : 1));
    if (upperH > 450) parts.push(shelf(W, upperY + (upperH - T) / 2, CD));
    if (dc === 0 && lowerH > 450) parts.push(shelf(W, P + T + (lowerH - T) / 2, CD));
    parts.push(...fronts(rects, CD, handle === 'gola' ? 'none' : handle));
    parts.push(...drawerBoxes(rects, W, CD));
    const niche = { w_mm: W - 2 * T, h_mm: nh, d_mm: CD - BACK };
    return {
      parts, bounds: measure(parts),
      metrics: { length_rft: mmToFt(W), front_sqft: area(rects), units: 1, ...counts(rects) },
      interfaces: [{ interface_code: 'cutout.built-in-oven', role: 'provides', spec: niche }],
      notes: [`Niche opening ${niche.w_mm} x ${niche.h_mm} x ${niche.d_mm} mm (W x H x D).`],
    };
  },
};

export const wardrobe: GeneratorDef = {
  key: 'modular.wardrobe@1',
  label: 'Hinged wardrobe',
  kinds: ['parametric'],
  description: 'Hinged wardrobe run with partitions every two shutters and an optional loft. Internals are separate SKUs.',
  params: [
    num('width_mm', 'Width', 1800, 900, 3000, 50),
    num('depth_mm', 'Depth (incl. front)', 600, 450, 650, 10),
    num('height_mm', 'Height (excl. loft)', 2100, 1800, 2400, 10),
    num('shutter_target_mm', 'Target shutter width', 450, 350, 600, 25),
    choice('handle', 'Handle', 'bar', HANDLES),
    flag('loft', 'Loft above', true),
    num('loft_height_mm', 'Loft height', 600, 300, 900, 10),
    // an inset skirting under it (PD, 6 Nov 2026: skirting under every floor unit; Skirting Update CID: inset, 0, 100 or
    // 120 mm): its kick board between the sides, the carcass raised on it inside its height. 0 keeps a version without it
    num('plinth_mm', 'Skirting', 0, 0, 120, 10),
  ],
  slots: [
    { slot_key: 'shutter', label: 'Shutters' },
    { slot_key: 'carcass', label: 'Carcass', substrate_code: 'bwr-plywood' },
  ],
  hiddenParams: (p) => (p.loft ? [] : ['loft_height_mm']),
  build({ params: p }) {
    const W = n(p.width_mm, 1800), D = n(p.depth_mm, 600), H = n(p.height_mm, 2100), P = n(p.plinth_mm, 0);
    const handle = s(p.handle, 'bar') as Handle;
    const CD = D - FT;
    const count = Math.max(1, Math.round(W / n(p.shutter_target_mm, 450)));
    const parts: Part[] = [...kick(W, P, CD), ...carcass(W, H - P, CD, P, true, '', 'inner')];
    // a partition after every pair of shutters
    const sw = W / count;
    for (let i = 2; i < count; i += 2) parts.push(boxFrom(-W / 2 + i * sw - T / 2, P + T, BACK, T, H - P - 2 * T, CD - BACK, { slot: 'carcass', ...cut('Partition', 'carcass', { y: 1 }, undefined, { lineBore: 'both' }) }));
    // each bay's pair hinges on its outer panels (side or partition) and meets in the middle
    const rects = shutterRow(-W / 2, P + GAP, W, H - P - 2 * GAP, count).map((r, i) => ({ ...r, kind: (i % 2 === 0 ? 'shutter-l' : 'shutter-r') as FrontRect['kind'] }));
    parts.push(...fronts(rects, CD, handle));
    let frontArea = area(rects);
    let loftShutters = 0;
    if (b(p.loft, true)) {
      const LH = n(p.loft_height_mm, 600);
      parts.push(...carcass(W, LH, CD, H, true, 'Loft '));
      const loftRects = shutterRow(-W / 2, H + GAP, W, LH - 2 * GAP, Math.max(1, Math.ceil(count / 2))).map((r) => ({ ...r, name: 'Loft shutter' }));
      parts.push(...fronts(loftRects, CD, handle === 'bar' ? 'knob' : handle));
      frontArea += area(loftRects);
      loftShutters = loftRects.length;
    }
    // bays sit between the sides and partitions; internals fit the widest one
    const edges = [-W / 2 + T];
    for (let i = 2; i < count; i += 2) edges.push(-W / 2 + i * sw - T / 2, -W / 2 + i * sw + T / 2);
    edges.push(W / 2 - T);
    const bays: number[] = [];
    for (let i = 0; i < edges.length; i += 2) bays.push(Math.round(edges[i + 1] - edges[i]));
    const bay = { w_mm: Math.max(...bays), h_mm: H - P - 2 * T, d_mm: CD - BACK };
    const split = splitLongPanels(parts, /^(loft )?(top|bottom)$|^plinth/i);
    return {
      parts, bounds: measure(parts),
      metrics: { length_rft: mmToFt(W), front_sqft: frontArea, shutters: count + loftShutters, drawers: 0, flaps: 0, units: 1, bays: bays.length },
      interfaces: [{ interface_code: 'bay.wardrobe', role: 'provides', spec: bay }],
      notes: [
        `Bays ${bays.join(', ')} mm wide, ${bay.h_mm} mm high, ${bay.d_mm} mm deep.`,
        // (PD, 21 Oct 2026: internals are part of the wardrobe, a swap on its bays: wardrobeBays.ts)
        'Its bays take their fittings (hanging, shelves, drawers) as its Bay settings: a version with them has them in its cut list and price.',
        ...(split ? [split] : []),
      ],
    };
  },
};
