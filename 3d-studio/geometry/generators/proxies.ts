// Fixed SKUs: proxy shapes built to the SKU's stated W x D x H. A proxy stands
// in until a real model (brand file or AI mesh) is uploaded, and gives every
// traded good a recognisable 2D symbol and 3D block from its spec sheet alone.

import { boxFrom, cylinder, extrude, measure, type Part } from '../ir.js';
import { b, choice, fitting, flag, n, num, s, type GeneratorDef, type GeneratorContext } from './types.js';

const BODY = { steel: '#c9ccd1', black: '#26272b', white: '#eeeff1', grey: '#8a8b8d' } as const;
const GLASS = '#1d2129';
const METAL = '#9ea3ab';
const DARK = '#2b2c30';      // control panels, feet, plastic bodies
const IRON = '#1a1b1e';      // cast-iron pan supports
const BURNER = '#55595f';

function dims(ctx: GeneratorContext, fallback: { w: number; d: number; h: number }) {
  return { W: ctx.dims.w || fallback.w, D: ctx.dims.d || fallback.d, H: ctx.dims.h || fallback.h };
}

type Appliance = 'oven' | 'microwave' | 'refrigerator' | 'dishwasher' | 'washing_machine' | 'hob' | 'chimney'
  | 'otg' | 'hot_plate' | 'induction' | 'sink';

const APPLIANCE_DEFAULTS: Record<Appliance, { w: number; d: number; h: number }> = {
  oven: { w: 595, d: 548, h: 595 },
  microwave: { w: 595, d: 400, h: 390 },
  refrigerator: { w: 700, d: 720, h: 1800 },
  dishwasher: { w: 598, d: 570, h: 815 },
  washing_machine: { w: 600, d: 560, h: 850 },
  hob: { w: 760, d: 510, h: 50 },
  chimney: { w: 900, d: 480, h: 750 },
  otg: { w: 520, d: 400, h: 340 },
  hot_plate: { w: 280, d: 260, h: 80 },
  induction: { w: 290, d: 360, h: 60 },
  sink: { w: 860, d: 500, h: 220 },
};

/** Where a hob's burners sit on a W x D top (x centred, z from the back) and how wide each is. */
function burnerSpots(nb: number, W: number, D: number): [number, number, number][] {
  const x0 = -W / 2;
  return nb <= 3
    ? Array.from({ length: nb }, (_, i) => [x0 + (i + 0.5) * (W / nb), D / 2, nb === 3 && i === 1 ? 230 : 180])
    : [[-W / 4, D / 4, 170], [W / 4, D / 4, 170], [-W / 4, (3 * D) / 4, 170], [W / 4, (3 * D) / 4, 170],
       ...(nb === 5 ? [[0, D / 2, 220] as [number, number, number]] : [])];
}

/** Cooking zones (induction) or plates (hot plate): side by side on a wide top, front and back on a deep one. */
function zoneSpots(nz: number, W: number, D: number): [number, number, number][] {
  const cells: [number, number][] = nz <= 1 ? [[0.5, 0.5]]
    : nz === 2 ? (W >= D ? [[0.25, 0.5], [0.75, 0.5]] : [[0.5, 0.25], [0.5, 0.75]])
    : nz === 3 ? [[0.25, 0.25], [0.25, 0.75], [0.75, 0.5]]
    : [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
  const cw = nz <= 1 ? W : nz === 2 && W < D ? W : W / 2, cd = nz <= 1 ? D : nz === 2 && W >= D ? D : D / 2;
  const dia = Math.max(60, Math.min(cw, cd) * 0.8);
  return cells.map(([u, v]) => [-W / 2 + u * W, v * D, nz === 3 && u > 0.5 ? Math.max(60, Math.min(W / 2, D) * 0.8) : dia]);
}

/** Burners with cast-iron pan supports (a cross over each), standing on a top at y = top. */
function gasBurners(parts: Part[], spots: [number, number, number][], top: number, standH: number, zOff = 0) {
  for (const [x, z, dia] of spots) {
    parts.push(cylinder(dia * 0.55, standH * 0.5, [x, top + standH * 0.25, z + zOff], { color: BURNER, finish: 'metal' }));
    parts.push(cylinder(dia * 0.3, standH * 0.15, [x, top + standH * 0.575, z + zOff], { color: IRON, finish: 'matte' }));
    parts.push(...[[dia, 8], [8, dia]].map(([w, d]) => boxFrom(x - w / 2, top + standH - 8, z + zOff - d / 2, w, 8, d, { color: IRON, finish: 'matte' })));
  }
}

/** A side-on outline (u toward the room, v up) as a board W wide, its box from (zMin, yMin) to (zMax, yMax). */
function sideBoard(pts: [number, number][], W: number, opts: Partial<Part>): Part {
  const zs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const [z0, z1, y0, y1] = [Math.min(...zs), Math.max(...zs), Math.min(...ys), Math.max(...ys)];
  const cz = (z0 + z1) / 2, cy = (y0 + y1) / 2;
  return extrude({ outer: pts.map(([z, y]) => [z - cz, y - cy] as [number, number]) }, [W, y1 - y0, z1 - z0], [0, cy, cz], { ...opts, axis: 'x' });
}

export const applianceProxy: GeneratorDef = {
  key: 'proxy.appliance@1',
  label: 'Appliance proxy',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: APPLIANCE_DEFAULTS.oven,
  description: 'A recognisable appliance block built to the stated W x D x H: oven, OTG, microwave, fridge, dishwasher, washer, hob, hot plate, induction or chimney.',
  params: [
    choice('appliance', 'Appliance', 'oven', [
      ['oven', 'Built-in oven'], ['microwave', 'Microwave'], ['otg', 'Oven toaster grill (OTG)'], ['refrigerator', 'Refrigerator'],
      ['dishwasher', 'Dishwasher'], ['washing_machine', 'Washing machine'], ['hob', 'Hob or gas cooktop'], ['hot_plate', 'Hot plate'],
      ['induction', 'Induction cooktop or hob'], ['chimney', 'Chimney'], ['sink', 'Kitchen sink'],
    ]),
    choice('colorway', 'Body colour', 'steel', [['steel', 'Stainless steel'], ['black', 'Black'], ['white', 'White'], ['grey', 'Grey (granite or quartz)']]),
    num('bowls', 'Sink bowls', 1, 1, 2, 1, 'count'),
    flag('drainboard', 'Sink drainboard', false),
    choice('fridge_layout', 'Fridge layout', 'bottom_freezer', [
      ['single_door', 'Single door'], ['top_freezer', 'Top freezer'], ['bottom_freezer', 'Bottom freezer'], ['side_by_side', 'Side by side'],
      ['four_door', 'Four door (French / quad)'],
    ]),
    num('burners', 'Burners', 3, 1, 5, 1, 'count'),
    // the stated height of a built-in hob includes the body under the worktop; a cooktop stands on the counter
    choice('hob_style', 'Hob style', 'glass_slab', [
      ['glass_slab', 'Glass slab'], ['built_in', 'Built-in hob (body under the worktop)'], ['cooktop', 'Freestanding glass cooktop'],
    ]),
    choice('fuel', 'Heats with', 'electric', [['electric', 'Electric coil plates'], ['gas', 'Gas burners']]),
    num('dials', 'Dials', 3, 2, 4, 1, 'count'),
    choice('install', 'Fitted', 'built_in', [['built_in', 'Built in (in a unit)'], ['countertop', 'On the counter']]),
    choice('chimney_style', 'Chimney style', 'straight', [
      ['straight', 'Straight / T-shape'], ['pyramid', 'Pyramid'], ['curved_glass', 'Curved glass'],
      ['island', 'Island (hangs from the ceiling)'], ['filterless', 'Filterless, angled glass front'],
    ]),
  ],
  slots: [],
  hiddenParams: (p) => [
    ...(p.appliance === 'refrigerator' ? [] : ['fridge_layout']),
    ...(p.appliance === 'hob' || p.appliance === 'induction' ? ['colorway'] : []),
    ...(p.appliance === 'hob' || p.appliance === 'hot_plate' || p.appliance === 'induction' ? [] : ['burners']),
    ...(p.appliance === 'hob' ? [] : ['hob_style']),
    ...(p.appliance === 'hot_plate' ? [] : ['fuel']),
    ...(p.appliance === 'otg' ? [] : ['dials']),
    ...(p.appliance === 'microwave' ? [] : ['install']),
    ...(p.appliance === 'chimney' ? [] : ['chimney_style']),
    ...(p.appliance === 'sink' ? [] : ['bowls', 'drainboard']),
  ],
  mountFor: (p) => (p.appliance === 'hob' || p.appliance === 'otg' || p.appliance === 'hot_plate' || p.appliance === 'induction' ? 'countertop'
    : p.appliance === 'chimney' ? (p.chimney_style === 'island' ? 'ceiling' : 'wall')
    : p.appliance === 'microwave' && p.install === 'countertop' ? 'countertop'
    : p.appliance === 'oven' || p.appliance === 'microwave' ? 'hosted' : 'floor'),
  build(ctx) {
    const a = s(ctx.params.appliance, 'oven') as Appliance;
    const { W, D, H } = dims(ctx, APPLIANCE_DEFAULTS[a] ?? APPLIANCE_DEFAULTS.oven);
    const body = BODY[s(ctx.params.colorway, 'steel') as keyof typeof BODY] ?? BODY.steel;
    const x0 = -W / 2;
    const parts: Part[] = [];
    // the stated depth includes handles: handles end at z = D, fronts sit behind them
    const HD = 28;
    const F = D - HD;
    const bar = (x: number, y: number, w: number, h: number) => parts.push(boxFrom(x, y, F, w, h, HD, { color: METAL, finish: 'metal' }));

    if (a === 'sink') {
      // a kitchen sink as it sits in the counter: its rim on top, its bowls below (their openings drawn dark on the rim),
      // a drainboard beside them when it has one (21 Oct 2026: store sinks had been plain blocks)
      const rim = Math.min(20, H * 0.15), nb = Math.max(1, Math.min(2, Math.round(n(ctx.params.bowls, 1)))), drain = b(ctx.params.drainboard, false) ? W * 0.35 : 0;
      parts.push(boxFrom(x0, H - rim, 0, W, rim, D, { color: body, finish: 'metal' }));
      const m = Math.min(40, W * 0.05, D * 0.1), bw = (W - drain - (nb + 1) * m) / nb, bd = D - 2 * m;
      for (let i = 0; i < nb; i++) {
        const bx = x0 + m + i * (bw + m);
        parts.push(boxFrom(bx, 0, m, bw, H - rim, bd, { color: body, finish: 'metal' }));
        parts.push(boxFrom(bx + 4, H - 1, m + 4, bw - 8, 1.5, bd - 8, { color: '#3a3c40', finish: 'satin' }));
        parts.push(cylinder(Math.min(50, bw * 0.15), 2, [bx + bw / 2, H + 0.5, m + bd / 2], { color: '#1d1e21', finish: 'metal' }));
      }
      if (drain) for (let k = 0; k < 6; k++) parts.push(boxFrom(-x0 - drain + m, H, m + (k + 0.5) * ((D - 2 * m) / 6) - 3, drain - 2 * m, 2, 6, { color: '#a7abb1', finish: 'metal' }));
    } else if (a === 'hob') {
      const nb = Math.max(1, Math.round(n(ctx.params.burners, 3)));
      const style = s(ctx.params.hob_style, 'glass_slab');
      if (style === 'built_in' || style === 'cooktop') {
        // a glass top with burners and cast-iron pan supports above it. Built in: the stated height runs from the
        // underside of the body (under the worktop) to the top of the pan supports. Cooktop: a body on the counter
        // with its knobs on the front.
        const glassT = 8, standH = Math.min(40, Math.max(16, H * 0.3)), K = style === 'cooktop' ? 16 : 0;
        const top = H - standH, glassY = top - glassT, TD = D - K;
        if (style === 'built_in') {
          if (glassY > 1) parts.push(boxFrom(x0 + Math.min(40, W * 0.06), 0, Math.min(40, D * 0.08), W - 2 * Math.min(40, W * 0.06), glassY, D - 2 * Math.min(40, D * 0.08), { color: '#3a3c42' }));
        } else if (glassY > 1) parts.push(boxFrom(x0, 0, 0, W, glassY, TD, { color: BODY.black, finish: 'satin' }));
        parts.push(boxFrom(x0, Math.max(0, glassY), 0, W, glassT, TD, { color: GLASS, finish: 'gloss' }));
        const spots = burnerSpots(nb, W, style === 'built_in' ? D - 60 : TD).map(([x, z, dia]) => [x, z, Math.min(dia, W / Math.min(nb, 3) - 30)] as [number, number, number]);
        gasBurners(parts, spots, top, standH);
        // knobs: on the glass in front of the burners (built in), on the body's front face (cooktop)
        for (let i = 0; i < nb; i++) {
          const x = x0 + (i + 0.5) * (W / nb);
          if (style === 'built_in') parts.push(cylinder(36, Math.min(18, standH - 2), [x, top + Math.min(18, standH - 2) / 2, D - 30], { color: METAL, finish: 'metal' }));
          else if (glassY > 30) parts.push(cylinder(Math.min(36, glassY - 8), K, [x, glassY / 2, TD + K / 2], { axis: 'z', color: METAL, finish: 'metal' }));
        }
      } else {
        parts.push(boxFrom(x0, 0, 0, W, H, D, { color: GLASS, finish: 'gloss' }));
        for (const [x, z, dia] of burnerSpots(nb, W, D)) parts.push(cylinder(Math.min(dia, W / Math.min(nb, 3) - 30), 4, [x, H + 2, z], { color: '#55595f', finish: 'metal' }));
      }
    } else if (a === 'induction') {
      // black glass on a slim body; each zone a ring printed on the glass, a touch strip along the front
      const nz = Math.max(1, Math.min(4, Math.round(n(ctx.params.burners, 2))));
      const strip = Math.min(60, D * 0.16);
      parts.push(boxFrom(x0, 0, 0, W, H - 6, D, { color: DARK, finish: 'satin' }));
      parts.push(boxFrom(x0, H - 6, 0, W, 5, D, { color: GLASS, finish: 'gloss' }));
      for (const [x, z, dia] of zoneSpots(nz, W - 20, D - strip - 10)) {
        parts.push(cylinder(dia, 0.4, [x, H - 0.8, z + 10], { color: '#8a8f98', finish: 'matte' }));
        parts.push(cylinder(dia - 12, 1, [x, H - 0.5, z + 10], { color: GLASS, finish: 'gloss' }));
      }
      parts.push(boxFrom(x0 + W * 0.15, H - 1, D - strip, W * 0.7, 1, strip * 0.6, { color: '#3c4048', finish: 'gloss' }));
    } else if (a === 'hot_plate') {
      // a freestanding plate on the counter: one or two coil plates (electric) or gas burners on a steel body
      const nb = Math.max(1, Math.min(2, Math.round(n(ctx.params.burners, 1))));
      const gas = s(ctx.params.fuel, 'electric') === 'gas';
      const K = 14, TD = D - K, standH = gas ? Math.min(45, H * 0.35) : Math.min(14, H * 0.15), bodyH = H - standH;
      parts.push(boxFrom(x0, 0, 0, W, bodyH, TD, { color: body, finish: 'metal' }));
      const spots = zoneSpots(nb, W, TD);
      if (gas) {
        parts.push(boxFrom(x0 + 10, bodyH - 1, 10, W - 20, 1, TD - 20, { color: GLASS, finish: 'gloss' }));
        gasBurners(parts, spots.map(([x, z, dia]) => [x, z, Math.min(dia, 200)]), bodyH, standH);
      } else {
        for (const [x, z, dia] of spots) {
          parts.push(cylinder(dia * 0.9, standH * 0.6, [x, bodyH + standH * 0.3, z], { color: DARK, finish: 'metal' }));
          parts.push(cylinder(dia * 0.8, standH * 0.4, [x, bodyH + standH * 0.8, z], { color: '#4a4c52', finish: 'metal' }));
        }
      }
      for (let i = 0; i < nb; i++) parts.push(cylinder(Math.min(34, bodyH * 0.5), K, [x0 + (i + 0.5) * (W / nb), bodyH / 2, TD + K / 2], { axis: 'z', color: DARK, finish: 'matte' }));
    } else if (a === 'otg') {
      // countertop oven toaster grill on feet: a glass door on the left, a panel of dials on the right
      const footH = Math.min(18, H * 0.06), bodyD = D - 20, cp = Math.min(150, W * 0.25), bh = H - footH;
      for (const fx of [x0 + 25, x0 + W - 55]) for (const fz of [25, bodyD - 55]) parts.push(boxFrom(fx, 0, fz, 30, footH, 30, { color: DARK }));
      parts.push(boxFrom(x0, footH, 0, W, bh, bodyD, { color: body, finish: 'metal' }));
      const doorW = W - cp - 16;
      parts.push(boxFrom(x0 + 8, footH + 8, bodyD, doorW, bh - 16, 12, { color: body, finish: 'metal' }));
      parts.push(boxFrom(x0 + 40, footH + 40, bodyD + 12, doorW - 64, bh - 110, 3, { color: GLASS, finish: 'glass', opacity: 0.85 }));
      parts.push(boxFrom(x0 + 40, H - 50, bodyD + 12, doorW - 64, 18, 8, { color: METAL, finish: 'metal' }));
      parts.push(boxFrom(x0 + W - cp, footH, bodyD, cp, bh, 8, { color: DARK, finish: 'satin' }));
      const nd = Math.max(2, Math.min(4, Math.round(n(ctx.params.dials, 3))));
      const dia = Math.min(46, cp * 0.45, (bh * 0.8) / nd - 10);
      for (let i = 0; i < nd; i++) parts.push(cylinder(dia, 12, [x0 + W - cp / 2, footH + bh * (0.9 - (i + 0.5) * (0.8 / nd)), bodyD + 14], { axis: 'z', color: METAL, finish: 'metal' }));
    } else if (a === 'microwave' && s(ctx.params.install, 'built_in') === 'countertop') {
      // freestanding microwave: a door with a dark window on the left, a control panel with a display and a dial
      const footH = Math.min(12, H * 0.04), bodyD = D - 15, doorW = W * 0.74, bh = H - footH;
      for (const fx of [x0 + 20, x0 + W - 50]) for (const fz of [20, bodyD - 50]) parts.push(boxFrom(fx, 0, fz, 30, footH, 30, { color: DARK }));
      parts.push(boxFrom(x0, footH, 0, W, bh, bodyD, { color: body, finish: 'metal' }));
      parts.push(boxFrom(x0 + 6, footH + 6, bodyD, doorW - 12, bh - 12, 10, { color: body, finish: 'metal' }));
      parts.push(boxFrom(x0 + 36, footH + 36, bodyD + 10, doorW - 102, bh - 72, 3, { color: GLASS, finish: 'glass', opacity: 0.9 }));
      parts.push(boxFrom(x0 + doorW - 42, footH + 40, bodyD + 10, 16, bh - 80, 5, { color: METAL, finish: 'metal' }));
      parts.push(boxFrom(x0 + doorW, footH, bodyD, W - doorW, bh, 8, { color: DARK, finish: 'satin' }));
      parts.push(boxFrom(x0 + doorW + 15, H - 70, bodyD + 8, W - doorW - 30, 30, 2, { color: '#0f1114', finish: 'gloss' }));
      parts.push(cylinder(Math.min(50, (W - doorW) * 0.5), 7, [x0 + doorW + (W - doorW) / 2, footH + bh * 0.35, bodyD + 11.5], { axis: 'z', color: METAL, finish: 'metal' }));
    } else if (a === 'chimney') {
      const style = s(ctx.params.chimney_style, 'straight');
      const metal = { color: body, finish: 'metal' as const };
      if (style === 'pyramid') {
        // a rim over the hob, a hood tapering up to the flue cover (the taper drawn in the front view)
        const rimH = Math.min(60, H * 0.1), hoodH = (H - rimH) * 0.45, topW = Math.min(300, W * 0.6), hd = Math.min(D, (D + 260) / 2);
        parts.push(boxFrom(x0, 0, 0, W, rimH, D, metal));
        parts.push(extrude({ outer: [[-W / 2, -hoodH / 2], [W / 2, -hoodH / 2], [topW / 2, hoodH / 2], [-topW / 2, hoodH / 2]] }, [W, hoodH, hd], [0, rimH + hoodH / 2, hd / 2], metal));
        parts.push(boxFrom(-140, rimH + hoodH, 0, 280, H - rimH - hoodH, Math.min(260, D), metal));
      } else if (style === 'curved_glass' && D > 300) {
        // a slim hood, a curved glass visor rising from its front edge back to the flue cover
        const baseH = Math.min(70, H * 0.12), vh = Math.min(240, (H - baseH) * 0.4), fd = 260, a2 = D - fd, t = 8;
        parts.push(boxFrom(x0, 0, 0, W, baseH, D - 2, metal));
        const arc = (ra: number, rb: number, rev: boolean) => Array.from({ length: 13 }, (_, i) => (rev ? 12 - i : i) * (Math.PI / 24))
          .map((q) => [fd + ra * Math.cos(q), baseH + rb * Math.sin(q)] as [number, number]);
        parts.push(sideBoard([...arc(a2, vh, false), ...arc(a2 - t, vh - t, true)], W - 20, { color: GLASS, finish: 'glass', opacity: 0.85 }));
        parts.push(boxFrom(-140, baseH, 0, 280, H - baseH, fd, metal));
        parts.push(boxFrom(-W * 0.2, baseH * 0.25, D - 2, W * 0.4, baseH * 0.5, 2, { color: GLASS, finish: 'gloss' }));
      } else if (style === 'island') {
        // hangs over an island hob from the ceiling: a canopy open on all four sides, the flue cover up its middle
        const canopyH = Math.min(150, H * 0.18), stepH = Math.min(40, H * 0.05), fw = Math.min(280, W * 0.5, D * 0.5);
        parts.push(boxFrom(x0, 0, 2, W, canopyH, D - 4, metal));
        parts.push(boxFrom(x0 + W * 0.1, canopyH, D * 0.1, W * 0.8, stepH, D * 0.8, metal));
        parts.push(boxFrom(-fw / 2, canopyH + stepH, D / 2 - fw / 2, fw, H - canopyH - stepH, fw, metal));
        for (const z of [0, D - 2]) parts.push(boxFrom(-W * 0.25, canopyH * 0.3, z, W * 0.5, canopyH * 0.4, 2, { color: GLASS, finish: 'gloss' }));
      } else if (style === 'filterless') {
        // a hood whose black glass front leans back toward the wall, the flue cover above it
        const hh = Math.min(H * 0.55, 500), back = D * 0.45, t = 10, fd = Math.min(260, back);
        parts.push(sideBoard([[0, 0], [D - t, 0], [back - t, hh], [0, hh]], W, metal));
        parts.push(sideBoard([[D - t, 0], [D, 0], [back, hh], [back - t, hh]], W - 20, { color: GLASS, finish: 'gloss' }));
        parts.push(boxFrom(-140, hh, 0, 280, H - hh, fd, metal));
      } else {
        const canopyH = Math.min(120, H * 0.2);
        parts.push(boxFrom(x0, 0, 0, W, canopyH, D, { color: body, finish: 'metal' }));
        parts.push(boxFrom(-140, canopyH, 0, 280, H - canopyH, 260, { color: body, finish: 'metal' }));
        parts.push(boxFrom(x0 + 40, 0, D - 60, W - 80, 20, 40, { color: GLASS, finish: 'gloss' }));
      }
    } else if (a === 'refrigerator') {
      parts.push(boxFrom(x0, 0, 0, W, H, F - 40, { color: body, finish: 'metal' }));
      const layout = s(ctx.params.fridge_layout, 'bottom_freezer');
      const g = 6;
      if (layout === 'side_by_side') {
        parts.push(boxFrom(x0, 0, F - 40, W / 2 - g / 2, H, 40, { color: body, finish: 'metal' }));
        parts.push(boxFrom(g / 2, 0, F - 40, W / 2 - g / 2, H, 40, { color: body, finish: 'metal' }));
        bar(-60, H * 0.35, 20, H * 0.4); bar(40, H * 0.35, 20, H * 0.4);
      } else if (layout === 'four_door') {
        // French / quad door: two full-width-half doors above, two lower doors (freezer / convertible) below
        const split = H * 0.38, half = W / 2 - g / 2;
        for (const x of [x0, g / 2]) {
          parts.push(boxFrom(x, split + g / 2, F - 40, half, H - split - g / 2, 40, { color: body, finish: 'metal' }));
          parts.push(boxFrom(x, 0, F - 40, half, split - g / 2, 40, { color: body, finish: 'metal' }));
        }
        bar(-60, split + 120, 20, Math.min(600, (H - split) * 0.5)); bar(40, split + 120, 20, Math.min(600, (H - split) * 0.5));
        bar(-60, split - 80 - Math.min(280, split * 0.5), 20, Math.min(280, split * 0.5)); bar(40, split - 80 - Math.min(280, split * 0.5), 20, Math.min(280, split * 0.5));
      } else if (layout === 'single_door') {
        parts.push(boxFrom(x0, 0, F - 40, W, H, 40, { color: body, finish: 'metal' }));
        bar(x0 + W - 60, H * 0.45, 20, H * 0.3);
      } else {
        const split = layout === 'top_freezer' ? H * 0.72 : H * 0.34;
        parts.push(boxFrom(x0, 0, F - 40, W, split - g / 2, 40, { color: body, finish: 'metal' }));
        parts.push(boxFrom(x0, split + g / 2, F - 40, W, H - split - g / 2, 40, { color: body, finish: 'metal' }));
        bar(x0 + W - 60, split + 60, 20, Math.min(400, (H - split) * 0.5));
        bar(x0 + W - 60, split - 60 - Math.min(300, split * 0.5), 20, Math.min(300, split * 0.5));
      }
    } else if (a === 'washing_machine') {
      const K = D - 20;   // knob stands proud of the front
      parts.push(boxFrom(x0, 0, 0, W, H, K, { color: body, finish: 'satin' }));
      parts.push(cylinder(Math.min(W, H) * 0.56, 24, [0, H * 0.45, K - 10], { axis: 'z', color: GLASS, finish: 'glass', opacity: 0.8 }));
      parts.push(cylinder(56, 20, [x0 + W - 90, H - 55, K + 10], { axis: 'z', color: METAL, finish: 'metal' }));
    } else {
      parts.push(boxFrom(x0, 0, 0, W, H, F - 20, { color: body, finish: 'metal' }));
      if (a === 'oven' || a === 'microwave') {
        const strip = Math.min(100, H * 0.18);
        parts.push(boxFrom(x0, H - strip, F - 20, W, strip, 20, { color: GLASS, finish: 'gloss' }));
        const doorH = H - strip - 20;
        parts.push(boxFrom(x0 + 10, 10, F - 20, W - 20, doorH, 20, { color: body, finish: 'metal' }));
        parts.push(boxFrom(x0 + 50, 60, F - 1, W - 100, doorH - 160, 4, { color: GLASS, finish: 'glass', opacity: 0.85 }));
        bar(x0 + 60, doorH - 50, W - 120, 22);
        for (let i = 0; i < 2; i++) parts.push(cylinder(36, 18, [x0 + 70 + i * (W - 140), H - strip / 2, F + 9], { axis: 'z', color: METAL, finish: 'metal' }));
      } else if (a === 'dishwasher') {
        parts.push(boxFrom(x0, H - 90, F - 20, W, 90, 20, { color: GLASS, finish: 'gloss' }));
        parts.push(boxFrom(x0, 0, F - 20, W, H - 95, 20, { color: body, finish: 'metal' }));
        bar(x0 + 80, H - 150, W - 160, 22);
      }
    }
    const kept = fitting(parts);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1 } };
  },
};

export const sofaProxy: GeneratorDef = {
  key: 'proxy.sofa@1',
  label: 'Sofa (template)',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 2100, d: 900, h: 820 },
  description: 'Sofa built from seats, arms and legs to the stated size. Parameters can be read from a product photo.',
  params: [
    num('seats', 'Seats', 3, 1, 4, 1, 'count'),
    choice('arm_style', 'Arms', 'track', [['track', 'Track (square)'], ['rolled', 'Rolled'], ['none', 'Armless']]),
    num('arm_width_mm', 'Arm width', 180, 80, 300, 10),
    num('seat_height_mm', 'Seat height', 430, 350, 500, 10),
    num('leg_height_mm', 'Leg height', 120, 0, 250, 10),
  ],
  slots: [
    { slot_key: 'upholstery', label: 'Upholstery' },
    { slot_key: 'legs', label: 'Legs' },
  ],
  build(ctx) {
    const { W, D, H } = dims(ctx, { w: 2100, d: 900, h: 820 });
    const p = ctx.params;
    // each setting held to what its size takes (PD, 21 Oct 2026: the store generators limit their settings): seat height
    // and legs under its height, arms leaving at least a 200 mm seat, as many seats as 200 mm each allows. One no taller
    // than its seat and a cushion (a stool, an ottoman, a pouf) has no back and no arms
    const leg = Math.min(n(p.leg_height_mm, 120), H * 0.4), seatH = Math.min(n(p.seat_height_mm, 430), H);
    const stool = H < seatH + 80;
    const arm = stool || s(p.arm_style, 'track') === 'none' ? 0 : Math.min(n(p.arm_width_mm, 180), Math.max(0, (W - 200) / 2));
    const inner = W - 2 * arm;
    const seats = Math.max(1, Math.min(Math.round(n(p.seats, 3)), Math.floor(inner / 200)));
    const x0 = -W / 2;
    const parts: Part[] = [];
    const baseH = seatH - leg - 120;
    parts.push(boxFrom(x0, leg, 0, W, Math.max(60, baseH), D, { slot: 'upholstery', finish: 'fabric' }));
    const cw = inner / seats;
    const backD = stool ? 0 : Math.min(220, D * 0.25);
    for (let i = 0; i < seats; i++) {
      parts.push(boxFrom(x0 + arm + i * cw + 4, leg + Math.max(60, baseH), backD, cw - 8, Math.min(120, Math.max(20, H - leg - Math.max(60, baseH))), D - backD - 10, { slot: 'upholstery', finish: 'fabric' }));
      if (!stool) parts.push(boxFrom(x0 + arm + i * cw + 6, seatH, 30, cw - 12, H - seatH, backD, { slot: 'upholstery', finish: 'fabric' }));
    }
    if (!stool) parts.push(boxFrom(x0, leg, 0, W, H - leg - 40, 40, { slot: 'upholstery', finish: 'fabric' }));
    if (arm > 0) {
      const armH = Math.min(H, s(p.arm_style) === 'rolled' ? seatH + 180 : seatH + 200);
      parts.push(boxFrom(x0, leg, 0, arm, armH - leg, D, { slot: 'upholstery', finish: 'fabric' }));
      parts.push(boxFrom(-x0 - arm, leg, 0, arm, armH - leg, D, { slot: 'upholstery', finish: 'fabric' }));
      if (s(p.arm_style) === 'rolled') {
        parts.push(cylinder(arm, D, [x0 + arm / 2, armH, D / 2], { axis: 'z', slot: 'upholstery', finish: 'fabric' }));
        parts.push(cylinder(arm, D, [-x0 - arm / 2, armH, D / 2], { axis: 'z', slot: 'upholstery', finish: 'fabric' }));
      }
    }
    if (leg > 0) for (const lx of [x0 + 60, -x0 - 60]) for (const lz of [60, D - 60])
      parts.push(boxFrom(lx - 20, 0, lz - 20, 40, leg, 40, { slot: 'legs' }));
    return { parts, bounds: measure(parts), metrics: { units: 1, seats } };
  },
};

export const tableProxy: GeneratorDef = {
  key: 'proxy.table@1',
  label: 'Table (template)',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 1600, d: 900, h: 750 },
  description: 'Dining, coffee or side table from a top and legs, built to the stated size.',
  params: [
    num('top_mm', 'Top thickness', 40, 12, 80, 2),
    choice('base', 'Base', 'four_legs', [['four_legs', 'Four legs'], ['pedestal', 'Pedestal'], ['trestle', 'Trestle']]),
    num('leg_inset_mm', 'Leg inset', 60, 0, 300, 10),
  ],
  slots: [
    { slot_key: 'top', label: 'Top' },
    { slot_key: 'legs', label: 'Base' },
  ],
  build(ctx) {
    const { W, D, H } = dims(ctx, { w: 1600, d: 900, h: 750 });
    // each setting held to what its size takes: a top no thicker than half its height, legs inside its top, a trestle's
    // ends far enough in to leave a rail between them
    const top = Math.min(n(ctx.params.top_mm, 40), H / 2), base = s(ctx.params.base, 'four_legs');
    const inset = Math.max(0, Math.min(n(ctx.params.leg_inset_mm, 60), (W - 100) / 2, (D - 100) / 2));
    const x0 = -W / 2;
    const parts: Part[] = [boxFrom(x0, H - top, 0, W, top, D, { slot: 'top', finish: 'satin' })];
    const LH = H - top;
    if (base === 'pedestal') {
      parts.push(cylinder(Math.min(W, D) * 0.18, LH, [0, LH / 2, D / 2], { slot: 'legs' }));
      parts.push(cylinder(Math.min(W, D) * 0.55, 30, [0, 15, D / 2], { slot: 'legs' }));
    } else if (base === 'trestle') {
      const m = Math.max(0, Math.min(inset + 150, (W - 120) / 2));
      for (const x of [x0 + m, -x0 - m - 40]) {
        parts.push(boxFrom(x, 0, D * 0.15, 40, LH, D * 0.7, { slot: 'legs' }));
      }
      parts.push(boxFrom(x0 + m, LH * 0.3, D / 2 - 20, W - 2 * m, 40, 40, { slot: 'legs' }));
    } else {
      for (const x of [x0 + inset, -x0 - inset - 50]) for (const z of [inset, D - inset - 50])
        parts.push(boxFrom(x, 0, z, 50, LH, 50, { slot: 'legs' }));
    }
    return { parts, bounds: measure(parts), metrics: { units: 1 } };
  },
};

export const boxProxy: GeneratorDef = {
  key: 'proxy.box@1',
  label: 'Simple block',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 600, d: 600, h: 600 },
  description: 'A plain block at the stated size. The fallback for anything without a closer template (lighting, décor, storage).',
  params: [num('corner_radius_mm', 'Plinth recess', 0, 0, 100, 5)],
  slots: [{ slot_key: 'body', label: 'Body' }],
  build(ctx) {
    const { W, D, H } = dims(ctx, { w: 600, d: 600, h: 600 });
    // its plinth recess inside its size: at most a third of its height and leaving 20 mm of plinth each way
    const r = Math.max(0, Math.min(n(ctx.params.corner_radius_mm, 0), H / 3, (W - 20) / 2, (D - 20) / 2));
    const parts: Part[] = [boxFrom(-W / 2, r, 0, W, H - r, D, { slot: 'body', finish: 'satin' })];
    if (r > 0) parts.push(boxFrom(-W / 2 + r, 0, r, W - 2 * r, r, D - 2 * r, { color: '#3a3c42' }));
    return { parts, bounds: measure(parts), metrics: { units: 1 } };
  },
};
