// Soft furnishings hung on a wall: curtains and blinds over a window, and the curtain box (pelmet) that hides a
// track. Made to measure, so the size is the window's: a curtain's width is the rod or track it hangs from and its
// drop the length from there to the hem; a blind's is the recess it covers. Drawn from simple shapes to read at a
// glance (folds, pleats, eyelets, a roman blind's soft folds, a roller's tube), not as a sewing pattern. The window
// behind is context, drawn faintly. Fabric colour is the SKU's own; no white (PD, 15 Oct 2026: every look its colour).

import { boxFrom, cylinder, fitToSheet, measure, mmToFt, sphere, sqmmToSqft, type Part } from '../ir.js';
import { choice, n, num, s, type GeneratorDef, type GeneratorOutput } from './types.js';

export type CurtainStyle = 'pleated' | 'eyelet' | 'roman' | 'roller';
const CURTAIN_STYLES: [CurtainStyle, string][] = [
  ['pleated', 'Pleated curtains (pair)'], ['eyelet', 'Eyelet curtains (pair)'], ['roman', 'Roman blind'], ['roller', 'Roller blind'],
];
const FABRICS: [string, string][] = [['regular', 'Regular (light filtering)'], ['sheer', 'Sheer (see-through voile)'], ['blackout', 'Blackout (lined, keeps out daylight)']];
const HEX = /^#[0-9a-f]{6}$/i;
const ROD = '#6d5a45';   // antique-brass rod, finials and track
const CTX = { context: true, noPlan: true, color: '#c8ccd1' } as const;

/** The window the treatment covers, faint, for context: a frame round two glass leaves. */
function windowBehind(cx: number, y0: number, w: number, h: number): Part[] {
  const f = 60;
  return [
    boxFrom(cx - w / 2, y0, 0, w, f, 60, CTX), boxFrom(cx - w / 2, y0 + h - f, 0, w, f, 60, CTX),
    boxFrom(cx - w / 2, y0, 0, f, h, 60, CTX), boxFrom(cx + w / 2 - f, y0, 0, f, h, 60, CTX),
    boxFrom(cx - f / 2, y0, 0, f, h, 60, CTX),
    boxFrom(cx - w / 2 + f, y0 + f, 20, w - 2 * f, h - 2 * f, 6, { ...CTX, color: '#cfe3ea', finish: 'glass', opacity: 0.3 }),
  ];
}

export const curtain: GeneratorDef = {
  key: 'furnishing.curtain@1',
  label: 'Curtains and blinds',
  kinds: ['parametric'],
  description: 'A window treatment hung on the wall: a pair of pleated or eyelet curtains (regular, sheer or blackout fabric) on a rod or track, or a roman or roller blind. Width and drop are the window\'s; curtains are counted in fabric panels, blinds by the area they cover.',
  params: [
    choice('style', 'Style', 'pleated', CURTAIN_STYLES),
    choice('fabric', 'Fabric', 'regular', FABRICS),
    num('width_mm', 'Width (rod, track or blind)', 1800, 450, 6000, 10),
    num('drop_mm', 'Drop', 2400, 450, 3300, 10),
    num('fullness', 'Fullness (fabric to track width)', 2, 1, 3, 0.1, 'x'),
    num('panel_width_mm', 'Width of one fabric panel', 1450, 500, 3000, 1),
    choice('header', 'Hung from', 'rod', [['rod', 'A rod with finials'], ['track', 'A ceiling or wall track'], ['pelmet', 'A track behind a curtain box (pelmet)']]),
    choice('drawn', 'Shown', 'open', [['open', 'Open (drawn back / raised)'], ['closed', 'Closed (drawn / lowered)']]),
    { key: 'fabric_color', label: 'Fabric colour', type: 'text', scope: 'sku', default_value: '#8a6f55' },
  ],
  slots: [],
  hiddenParams: (p) => (['roman', 'roller'].includes(s(p.style)) ? ['fullness', 'header', 'panel_width_mm'] : []),
  mountFor: () => 'wall',
  build({ params: p }): GeneratorOutput {
    const style = s(p.style, 'pleated') as CurtainStyle, W = n(p.width_mm, 1800), drop = n(p.drop_mm, 2400);
    const open = s(p.drawn, 'open') === 'open', header = s(p.header, 'rod');
    const fab = HEX.test(s(p.fabric_color)) ? s(p.fabric_color).toLowerCase() : '#8a6f55';
    const fabric = s(p.fabric, 'regular');
    const cloth: Partial<Part> = { color: fab, finish: 'fabric', ...(fabric === 'sheer' ? { opacity: 0.55 } : {}) };
    const parts: Part[] = [];
    const notes: string[] = [];
    const blind = style === 'roman' || style === 'roller';

    if (blind) {
      // a blind fits the window recess: its head at 2100 (a usual window head), hanging `drop` down
      const top = Math.max(2100, drop + 300), y1 = top - 60, shown = open ? Math.min(drop, Math.max(300, drop * 0.45)) : drop;
      parts.push(...windowBehind(0, top - drop, W + 120, drop));
      parts.push(boxFrom(-W / 2, y1, 40, W, 60, 70, { color: '#3e3a36', finish: 'satin', cut: { name: style === 'roller' ? 'Roller blind cassette and tube' : 'Roman blind headrail', group: 'hardware' } }));
      if (style === 'roller') {
        parts.push(boxFrom(-W / 2 + 10, y1 - shown, 70, W - 20, shown, 2, cloth));
        parts.push(cylinder(28, W - 20, [0, y1 - shown, 72], { axis: 'x', color: '#3e3a36', finish: 'satin' }));
        parts.push(cylinder(4, Math.min(shown, 900), [W / 2 - 30, y1 - Math.min(shown, 900) / 2, 112], { color: '#9a958f', finish: 'metal' }));
        notes.push(`Roller blind ${Math.round(W)} x ${Math.round(drop)} mm, a fabric sheet on a tube in a cassette, worked by a side chain${open ? '; shown raised' : ''}.`);
      } else {
        // flat to the hem, with a soft fold every 250 mm; raised, the folds stack under the headrail
        const pitch = 250;
        parts.push(boxFrom(-W / 2 + 10, y1 - shown, 70, W - 20, shown, 4, cloth));
        if (open) {
          // the raised part hangs as a stack of folds at the bottom of what is still down
          const stack = Math.max(2, Math.round((drop - shown) / pitch));
          for (let k = 0; k < stack; k++) parts.push(cylinder(70, W - 20, [0, y1 - shown + 30 + k * 26, 96 + (k % 2) * 6], { axis: 'x', ...cloth }));
        } else {
          for (let y = y1 - pitch; y > y1 - drop + pitch / 2; y -= pitch) parts.push(cylinder(34, W - 20, [0, y, 76], { axis: 'x', ...cloth }));
        }
        notes.push(`Roman blind ${Math.round(W)} x ${Math.round(drop)} mm: fabric with a rod every ${pitch} mm, raised by cords into soft folds${open ? '; shown half raised' : ''}.`);
      }
      const all = measure(parts);
      return {
        parts, bounds: { w: all.w, h: drop + 60, d: all.d },
        metrics: { units: 1, area_sqft: sqmmToSqft(W * drop), length_rft: mmToFt(W), width_m: W / 1000, drop_m: drop / 1000 },
        notes,
      };
    }

    // a pair of curtains: the rod or track at the top, each panel half the width (times the fullness) of fabric
    const full = Math.max(1, n(p.fullness, 2));
    const rodY = Math.max(drop + 60, 2250), z = header === 'rod' ? 110 : 90;
    parts.push(...windowBehind(0, rodY - 150 - Math.min(1500, drop - 300), Math.max(600, W - 300), Math.min(1500, drop - 300)));
    if (header === 'rod') {
      parts.push(cylinder(25, W, [0, rodY, z], { axis: 'x', color: ROD, finish: 'metal', cut: { name: `Curtain rod 25 mm, ${Math.round(W)} mm, with finials and brackets`, group: 'hardware' } }));
      for (const x of [-W / 2 - 30, W / 2 + 30]) parts.push(sphere(60, [x, rodY, z], { color: ROD, finish: 'metal' }));
      for (const x of [-W / 2 + 120, W / 2 - 120]) parts.push(boxFrom(x - 15, rodY - 20, 0, 30, 40, z, { color: ROD, finish: 'metal' }));
    } else {
      parts.push(boxFrom(-W / 2, rodY - 10, z - 15, W, 25, 30, { color: '#6f6a64', finish: 'metal', cut: { name: `Curtain track, ${Math.round(W)} mm, with gliders`, group: 'hardware' } }));
    }
    if (header === 'pelmet') {
      // a curtain box over the track: a fascia and a top board, closed at the ends (laminate or veneer, the room's colour)
      const pw = W + 150, ph = 200, pd = 180, wood = { color: '#7a5537', finish: 'satin' as const };
      parts.push(
        boxFrom(-pw / 2, rodY - ph + 60, pd - 18, pw, ph, 18, { ...wood, cut: { name: 'Curtain box fascia', group: 'front' } }),
        boxFrom(-pw / 2, rodY + 60 - 18, 0, pw, 18, pd, { ...wood, cut: { name: 'Curtain box top', group: 'carcass' } }),
        boxFrom(-pw / 2, rodY - ph + 60, 0, 18, ph, pd - 18, { ...wood, cut: { name: 'Curtain box end', group: 'carcass' } }),
        boxFrom(pw / 2 - 18, rodY - ph + 60, 0, 18, ph, pd - 18, { ...wood, cut: { name: 'Curtain box end', group: 'carcass' } }),
      );
    }
    fitToSheet(parts, /^curtain box (fascia|top)$/i);
    const top = rodY - (style === 'eyelet' ? 0 : 15), hem = top - drop;
    // drawn back, each panel stacks to about a sixth of the width beside the window; drawn, each covers half
    const cover = open ? Math.max(180, W / 6) : W / 2;
    const fabricW = (W / 2) * full;
    const folds = Math.max(4, Math.round(fabricW / (style === 'eyelet' ? 160 : 120)));
    const pitch = cover / folds, dia = Math.min(140, Math.max(40, pitch * (1 + (full - 1) * 0.6)));
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? -W / 2 : W / 2 - cover;
      parts.push(boxFrom(x0, hem, z - dia / 2, cover, top - hem, 3, cloth));
      for (let k = 0; k < folds; k++) {
        const x = x0 + (k + 0.5) * pitch, zz = z - dia / 4 + (k % 2 ? dia / 3 : 0);
        parts.push(cylinder(dia, top - hem, [x, hem + (top - hem) / 2, zz], cloth));
        if (style === 'eyelet' && k % 2 === 0) parts.push(cylinder(40, 6, [x, rodY, zz + dia / 2], { axis: 'z', color: ROD, finish: 'metal' }));
        if (style !== 'eyelet' && k % 2 === 0) parts.push(boxFrom(x - 10, top - 110, zz + dia / 2 - 2, 20, 90, 6, cloth));
      }
      if (open) parts.push(boxFrom(x0 + cover * 0.15, hem + drop * 0.45, z + dia / 2, cover * 0.7, 40, 12, cloth));
    }
    // fabric panels of the stated width, enough on each side for the fullness
    const panelW = Math.max(300, n(p.panel_width_mm, 1450)), perSide = Math.max(1, Math.ceil(fabricW / panelW - 0.05));
    notes.push(`${style === 'eyelet' ? 'Eyelet' : 'Pleated'} ${fabric === 'regular' ? '' : `${fabric} `}curtains on a ${Math.round(W)} mm ${header === 'rod' ? 'rod' : 'track'}${header === 'pelmet' ? ' behind a curtain box' : ''}, ${Math.round(drop)} mm drop, ${full}x fullness: ${2 * perSide} panel${perSide > 1 ? 's' : ''} ${Math.round(panelW)} mm wide (${perSide} a side)${open ? '; shown drawn back' : ''}.`);
    if (fabric === 'blackout') notes.push('Blackout: a lined fabric that keeps out daylight.');
    if (fabric === 'sheer') notes.push('Sheer: a light, see-through voile; usually hung in front of a window with a heavier pair or a blind.');
    const all = measure(parts);
    return {
      parts, bounds: { w: all.w, h: drop + (header === 'pelmet' ? 75 : 45), d: all.d },
      // fabric bought by the metre, a panel's width a length: its drop with 300 mm for the heading and hem; the rod or
      // track runs 150 mm past the window each side
      metrics: { units: 1, panels: 2 * perSide, area_sqft: sqmmToSqft(W * drop), length_rft: mmToFt(W), fabric_sqft: sqmmToSqft(fabricW * 2 * drop), width_m: W / 1000, drop_m: drop / 1000,
        fabric_m: Math.round(2 * perSide * (drop + 300)) / 1000, rod_rft: Math.round(mmToFt(W + 300) * 10) / 10 },
      notes,
    };
  },
};

/**
 * A curtain box (wooden pelmet): a fascia and a top board closed at the ends, fixed to the wall or ceiling over a
 * curtain track to hide it. Made in board with a laminate or veneer face; priced by its running length.
 */
export const curtainBox: GeneratorDef = {
  key: 'furnishing.pelmet@1',
  label: 'Curtain box (pelmet)',
  kinds: ['parametric'],
  description: 'A curtain box over a curtain track: a fascia and a top board closed at the ends, in the room\'s laminate or veneer. Priced by its running length.',
  params: [
    num('width_mm', 'Length', 1800, 450, 6000, 10),
    num('fascia_mm', 'Fascia height', 200, 100, 400, 10),
    num('depth_mm', 'Projection from the wall', 180, 120, 300, 10),
  ],
  slots: [{ slot_key: 'shutter', label: 'Face finish', finishes: ['laminate', 'veneer', 'pu', 'paint', 'membrane'], default_shade: 'laminate-warm-teak' }],
  mountFor: () => 'wall',
  build({ params: p }) {
    const W = n(p.width_mm, 1800), H = n(p.fascia_mm, 200), D = n(p.depth_mm, 180), T = 18, y0 = 2400 - H;
    const face = { slot: 'shutter', finish: 'satin' as const };
    const parts: Part[] = [
      boxFrom(-W / 2, y0, D - T, W, H, T, { ...face, cut: { name: 'Curtain box fascia', group: 'front', band: { x: 2, y: 2 }, grain: 'x' } }),
      boxFrom(-W / 2, y0 + H - T, 0, W, T, D - T, { ...face, cut: { name: 'Curtain box top', group: 'front', band: { x: 1 }, grain: 'x' } }),
      boxFrom(-W / 2, y0, 0, T, H - T, D - T, { ...face, cut: { name: 'Curtain box end', group: 'front', band: { y: 1 } } }),
      boxFrom(W / 2 - T, y0, 0, T, H - T, D - T, { ...face, cut: { name: 'Curtain box end', group: 'front', band: { y: 1 } } }),
      boxFrom(-W / 2 + 60, y0 + H - T - 25, 50, W - 120, 25, 30, { color: '#6f6a64', finish: 'metal', noPlan: true }),
    ];
    // longer than a board (to 6 m): its fascia and top in lengths joined on the wall
    const fit = fitToSheet(parts, /^curtain box (fascia|top)$/i);
    const all = measure(parts);
    return {
      parts, bounds: { w: W, h: H, d: all.d },
      metrics: { units: 1, length_rft: mmToFt(W), area_sqft: sqmmToSqft(W * H) },
      notes: [`Curtain box ${Math.round(W)} mm long, ${Math.round(H)} mm fascia, ${Math.round(D)} mm off the wall, in ${T} mm board; previewed under a 2400 mm ceiling with the track inside (the track is its own line).`, ...(fit ? [fit] : [])],
    };
  },
};
