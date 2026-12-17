// Surface SKUs are materials, not objects. The preview is a sample panel; the
// room builder applies the finish to a wall, floor or ceiling and prices by area.

import { boxFrom, cylinder, fitToSheet, measure, sphere, type Part } from '../ir.js';
import { b, choice, flag, n, num, s, type GeneratorDef, type GeneratorOutput } from './types.js';

export const surfaceSwatch: GeneratorDef = {
  key: 'surface.swatch@1',
  label: 'Surface sample',
  kinds: ['surface'],
  description: 'A 1.2 m sample panel of the finish on a wall, floor or ceiling. Priced by the area it covers.',
  params: [
    choice('application', 'Applied to', 'wall', [['wall', 'Wall'], ['floor', 'Floor'], ['ceiling', 'Ceiling']]),
    num('area_sqft', 'Area covered', 100, 1, 5000, 1, 'sqft', 'host'),
    choice('pattern', 'Pattern', 'plain', [['plain', 'Plain'], ['texture', 'Texture'], ['stripe', 'Stripe'], ['chevron', 'Chevron'], ['motif', 'Indian motif'],
      ['floral', 'Floral'], ['tropical', 'Tropical leaves'], ['kids', 'Kids'], ['abstract', 'Abstract']]),
    { key: 'accent', label: 'Pattern colour', type: 'text', scope: 'sku', default_value: '#8a7a66' },
    // a design whose own shade is not in the finish list yet shows its ground colour from here (#rrggbb); empty: the shade's
    { key: 'ground', label: 'Ground colour (until the design has its own shade)', type: 'text', scope: 'sku', default_value: '' },
  ],
  slots: [{ slot_key: 'surface', label: 'Finish' }],
  build({ params: p }) {
    const app = s(p.application, 'wall');
    const S = 1200;
    const ground = s(p.ground).match(/^#[0-9a-f]{6}$/i) ? { color: s(p.ground).toLowerCase() } : { slot: 'surface' };
    const parts: Part[] = app === 'wall'
      ? [boxFrom(-S / 2, 0, 0, S, S, 12, { ...ground, finish: 'satin' })]
      : app === 'ceiling'
        ? [boxFrom(-S / 2, S, 0, S, 12, S, { ...ground, finish: 'satin' })]
        : [boxFrom(-S / 2, 0, 0, S, 12, S, { ...ground, finish: 'satin' })];
    if (app === 'wall') parts.push(...pattern(s(p.pattern, 'plain'), s(p.accent, '#8a7a66'), S));
    return {
      parts,
      bounds: app === 'wall' ? { w: S, h: S, d: 12 } : { w: S, h: 12, d: S },
      metrics: { area_sqft: n(p.area_sqft, 100) },
      notes: ['Sample panel only. The room builder applies this finish to real surfaces.'],
    };
  },
};

/**
 * The design on a wallpaper sample, drawn on the panel's face in the pattern colour: enough to tell a
 * stripe from a chevron or an Indian motif at a glance. The real print is the vendor's; this is a sketch.
 */
function pattern(kind: string, accent: string, S: number): Part[] {
  const P: Part[] = [], z = 12, col = accent.match(/^#[0-9a-f]{6}$/i) ? accent : '#8a7a66';
  const dot = (x: number, y: number, d: number, c = col) => P.push(cylinder(d, 1.5, [x, y, z + 0.75], { color: c, axis: 'z' }));
  const bar = (x: number, y: number, w: number, h: number, c = col) => P.push(boxFrom(x, y, z, w, h, 1.5, { color: c }));
  const half = S / 2;
  switch (kind) {
    case 'texture':
      for (let i = 0; i < 140; i++) { const a = (i * 97) % 113 / 113, b = (i * 61) % 127 / 127; bar(-half + 20 + a * (S - 60), 20 + b * (S - 60), 26, 6); }
      break;
    case 'stripe':
      for (let x = 60; x < S; x += 150) { bar(-half + x, 0, 46, S); bar(-half + x + 62, 0, 8, S); }
      break;
    case 'chevron':
      for (let row = 60; row < S; row += 160) for (let k = 0; k < 20; k++) {
        const x = -half + k * 60, up = k % 2 === 0;
        for (let st = 0; st < 3; st++) bar(x + st * 20, row + (up ? st : 2 - st) * 18, 22, 14);
      }
      break;
    case 'motif': case 'floral':
      for (let x = 100; x < S; x += 200) for (let y = 100; y < S; y += 200) {
        const cx = -half + x + ((y / 200) % 2 ? 100 : 0) - 50, cy = y;
        if (cx < -half + 30 || cx > half - 30) continue;
        dot(cx, cy, kind === 'floral' ? 34 : 26);
        [[0, 1], [1, 0], [0, -1], [-1, 0]].forEach(([dx, dy]) => P.push(sphere(kind === 'floral' ? 40 : 28, [cx + dx * 32, cy + dy * 32, z + 4], { color: col })));
      }
      break;
    case 'tropical':
      for (let i = 0; i < 16; i++) {
        const x = -half + 90 + (i % 4) * 300 + ((i >> 2) % 2) * 120, y = 120 + (i >> 2) * 290;
        for (let l = 0; l < 4; l++) P.push(boxFrom(x + l * 34 - 50, y + Math.abs(l - 1.5) * 26, z, 26, 200 - Math.abs(l - 1.5) * 40, 2, { color: col, radius: 12 }));
      }
      break;
    case 'kids':
      for (let x = 90; x < S; x += 170) for (let y = 90; y < S; y += 170) dot(-half + x + ((y / 170) % 2 ? 60 : 0), y, 46, ((x + y) / 170) % 2 ? col : '#f3d36b');
      break;
    case 'abstract':
      for (let i = 0; i < 28; i++) { const a = (i * 37) % 41 / 41, b = (i * 53) % 59 / 59; P.push(boxFrom(-half + 40 + a * (S - 220), 40 + b * (S - 220), z, 90 + (i % 3) * 40, 60 + (i % 4) * 30, 2, { color: col, radius: 30 })); }
      break;
  }
  return P;
}

/**
 * E3 fluted wall panelling: 125 mm wide charcoal-composite strips, 2440 mm tall and 11 mm thick, glued
 * edge to edge (E3 Wall Panelling PID). Width runs in whole strips; height is cut on site.
 */
export const fluted: GeneratorDef = {
  key: 'wall.fluted@1',
  label: 'Fluted wall panelling (E3)',
  kinds: ['parametric'],
  description: 'E3 fluted panelling: 125 mm strips, 2440 mm tall, 11 mm thick, glued to a prepared wall. Width in whole strips; height cut on site.',
  params: [
    num('width_mm', 'Width', 1250, 250, 6000, 125),
    num('height_mm', 'Height', 2440, 600, 2440, 10),
  ],
  slots: [{ slot_key: 'panel', label: 'E3 design', finishes: ['e3-fluted'], default_shade: 'e3-fluted-g1-4501' }],
  mountFor: () => 'wall',
  build({ params: p }) {
    const strips = Math.max(2, Math.round(n(p.width_mm, 1250) / 125)), W = strips * 125, H = Math.min(2440, n(p.height_mm, 2440));
    const parts: Part[] = [];
    for (let i = 0; i < strips; i++) {
      const x = -W / 2 + i * 125;
      parts.push(boxFrom(x, 0, 0, 125, H, 6, { slot: 'panel', cut: { name: 'E3 fluted strip 125 x 2440 x 11', group: 'hardware' } }));
      // three flutes per strip
      for (let f = 0; f < 3; f++) parts.push(boxFrom(x + 8 + f * 38, 0, 5, 33, H, 6, { slot: 'panel', finish: 'satin', radius: 3 }));
    }
    return {
      parts, bounds: { w: W, h: H, d: 11 },
      metrics: { units: strips, area_sqft: (W * H) / 92903, boxes: Math.ceil(strips / 16) },
      notes: [`${strips} strips (${Math.ceil(strips / 16)} box${strips > 16 ? 'es' : ''} of 16 = 52.8 sq ft each). Not for damp walls, kitchens, balconies or wet areas; no woodwork fixed on top (E3 PID).`],
    };
  },
};

/**
 * Profiled wall panelling: MDF boards with a moulded face, fixed to a prepared wall and painted or laminated in the
 * room's colour. Beaded (bead and butt, beadboard): a half-round bead beside a groove at every joint; ribbed: square
 * ribs standing proud; fluted: rounded flutes. Full height, or as a dado from the floor with a cap rail on top.
 * Trims: no boards, but moulding strips fixed to the painted wall as frames (picture-frame panelling), a short frame
 * under the dado line and a tall one over it, painted with the wall.
 * Board thickness, bead and trim sizes are typical for the trade (drawn 12 mm board, 10 mm bead, 25 x 15 mm trim);
 * the supplier's profile sets them.
 */
export const profiled: GeneratorDef = {
  key: 'wall.profiled@1',
  label: 'Profiled wall panelling (beaded, ribbed, fluted)',
  kinds: ['parametric'],
  description: 'MDF wall panelling with a beaded, ribbed or fluted face, or moulding trims framed on the wall, painted or laminated; full height or a dado with a cap rail. Priced by the wall it covers.',
  params: [
    choice('profile', 'Profile', 'beaded', [['beaded', 'Beaded (bead and butt)'], ['ribbed', 'Ribbed'], ['fluted', 'Fluted'], ['trims', 'Moulding trims (frames)']]),
    num('width_mm', 'Width', 1200, 300, 6000, 10),
    num('height_mm', 'Height', 1050, 300, 3000, 10),
    num('pitch_mm', 'Bead or rib spacing', 100, 40, 300, 5),
    flag('cap', 'Cap rail on top (dado)', true),
  ],
  slots: [{ slot_key: 'panel', label: 'Panel finish', finishes: ['paint', 'laminate', 'pu', 'veneer', 'membrane'], default_shade: 'paint-sage-green' }],
  mountFor: () => 'wall',
  build({ params: p }) {
    const prof = s(p.profile, 'beaded'), W = n(p.width_mm, 1200), H = n(p.height_mm, 1050), pitch = n(p.pitch_mm, 100), cap = b(p.cap, true);
    const T = 12, capH = cap ? 45 : 0, Hb = H - capH;
    const parts: Part[] = [];
    if (prof === 'trims') return trims(W, H, cap);
    // boards no wider than a 1220 mm sheet, joined on a bead
    const boards = Math.max(1, Math.ceil(W / 1220)), bw = W / boards;
    for (let i = 0; i < boards; i++)
      parts.push(boxFrom(-W / 2 + i * bw, 0, 0, bw, Hb, T, { slot: 'panel', finish: 'satin', cut: { name: `${prof === 'beaded' ? 'Beadboard' : prof === 'ribbed' ? 'Ribbed panel' : 'Fluted panel'}, MDF ${T} mm`, group: 'front', grain: 'y' } }));
    const count = Math.max(1, Math.floor(W / pitch));
    const start = -W / 2 + (W - (count - 1) * pitch) / 2;
    for (let k = 0; k < count; k++) {
      const x = start + k * pitch;
      if (prof === 'beaded') {
        parts.push(boxFrom(x - 1.5, 0, T - 0.5, 3, Hb, 1.5, { color: '#3a3430', finish: 'matte' }));
        parts.push(cylinder(10, Hb, [x + 7, Hb / 2, T], { slot: 'panel', finish: 'satin' }));
      } else if (prof === 'ribbed') {
        const rw = Math.max(12, Math.min(30, pitch * 0.3));
        parts.push(boxFrom(x - rw / 2, 0, T, rw, Hb, 10, { slot: 'panel', finish: 'satin' }));
      } else {
        const fw = Math.max(12, pitch * 0.8);
        parts.push(boxFrom(x - fw / 2, 0, T - 4, fw, Hb, 6, { slot: 'panel', finish: 'satin', radius: 3 }));
      }
    }
    if (cap) parts.push(boxFrom(-W / 2, Hb, 0, W, capH, T + 22, { slot: 'panel', finish: 'satin', radius: 4, cut: { name: 'Cap rail, MDF 45 x 34', group: 'front', grain: 'x' } }));
    // a board taller than a sheet, or a cap rail longer, in pieces joined on a bead (PD, 19 and 21 Oct 2026)
    const fit = fitToSheet(parts, /^(beadboard|ribbed panel|fluted panel|cap rail)/i);
    return {
      parts, bounds: measure(parts),
      metrics: { units: 1, area_sqft: (W * H) / 92903, length_rft: W / 304.8, boards },
      notes: [`${prof[0].toUpperCase()}${prof.slice(1)} panelling, ${Math.round(W)} x ${Math.round(H)} mm, ${count} ${prof === 'ribbed' ? 'ribs' : prof === 'beaded' ? 'beads' : 'flutes'} ${pitch} mm apart${cap ? ', with a cap rail' : ''}. Previewed from the floor up.`,
        `Board ${T} mm and bead size are typical of the trade, not a supplier's drawing. For dry, plastered walls only.`, ...(fit ? [fit] : [])],
    };
  },
};

/** Moulding trims framed on a painted wall: columns about 700 mm wide, a short frame under the dado line (900 mm) and
 *  a tall frame over it, with a dado rail between when asked for. */
function trims(W: number, H: number, rail: boolean): GeneratorOutput {
  const parts: Part[] = [boxFrom(-W / 2, 0, 0, W, H, 4, { slot: 'panel', finish: 'matte' })];
  const t = 25, proud = 15, m = 75, gap = 90, dado = Math.min(900, H * 0.4);
  const cols = Math.max(1, Math.round(W / 700)), cw = (W - 2 * m - (cols - 1) * gap) / cols;
  const frame = (x: number, y: number, w: number, h: number) => {
    if (w < 3 * t || h < 3 * t) return;
    const o = { slot: 'panel', finish: 'satin' as const, cut: { name: `Moulding trim ${t} x ${proud}`, group: 'profile' as const } };
    parts.push(boxFrom(x, y, 4, w, t, proud, o), boxFrom(x, y + h - t, 4, w, t, proud, o), boxFrom(x, y + t, 4, t, h - 2 * t, proud, o), boxFrom(x + w - t, y + t, 4, t, h - 2 * t, proud, o));
  };
  for (let i = 0; i < cols; i++) {
    const x = -W / 2 + m + i * (cw + gap);
    if (H > 1500) { frame(x, 150, cw, dado - 150 - gap / 2); frame(x, dado + gap / 2 + (rail ? 45 : 0), cw, H - dado - gap / 2 - (rail ? 45 : 0) - 150); }
    else frame(x, m, cw, H - 2 * m);
  }
  if (rail && H > 1500) parts.push(boxFrom(-W / 2, dado - 10, 4, W, 45, 22, { slot: 'panel', finish: 'satin', radius: 4, cut: { name: 'Dado rail 45 x 22', group: 'profile' } }));
  const lengthMm = parts.filter((p) => p.cut).reduce((a, p) => a + Math.max(p.size[0], p.size[1]), 0);
  return {
    parts, bounds: measure(parts),
    metrics: { units: 1, area_sqft: (W * H) / 92903, length_rft: W / 304.8, trim_rft: lengthMm / 304.8 },
    notes: [`Moulding trims on a ${Math.round(W)} x ${Math.round(H)} mm wall: ${cols} column${cols > 1 ? 's' : ''} of frames${rail && H > 1500 ? ' with a dado rail' : ''}, painted with the wall. Trim size is typical, not a supplier's drawing.`],
  };
}
