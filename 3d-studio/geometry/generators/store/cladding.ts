// Wall cladding from the HomeLane Store modelled to its product (PD, 15 Nov 2026: "Can you create 8 to 10 different types
// of ... wall cladding, and wallpaper from the Homelane store in V2? Create the 3Ds for them first so that we can serve
// them in Spacecraft"). The store sells cladding by its piece, a strip, a panel or a tile (E3's fluted strips 120 x 2440, the
// F-series relief panels 600 x 2400, a jali sheet 1200 x 2400, a mosaic tile 300 x 300), and the stand-ins drew each as a
// plain box. This draws the piece as it is sold, its face as it looks: flutes, ribs, planks, a mirror's bevelled squares,
// a jali's cut lattice, mosaic cubes, metal inlay lines, and the F-series reliefs (arches, box grooves, a floral, a slant,
// a grid, a weave), in its own colours; SpaceCraft repeats the piece across a wall. Its settings are read off its photos
// (or, with none, its name) by Claude.
// Millimetres; x centred, y up from the piece's foot, z from the wall out.

import { boxFrom, cylinder, extrude, measure, type Part, type PartFinish } from '../../ir.js';
import { choice, fitting, n, num, s, type GeneratorDef } from '../types.js';
import { colour, hex, tone } from './shared.js';

export const CLADDING_PATTERNS: [string, string][] = [
  ['flutes', 'Flutes: rounded grooves running up the piece (fluted panelling, charcoal strips)'],
  ['ribs', 'Ribs: square ribs standing proud, running up (linear rib MDF, WPC louvers)'],
  ['planks', 'Planks: boards side by side with a V groove between, their grain along them (decorative planks)'],
  ['mirror', 'Mirror: glass squares or strips with bevelled edges'],
  ['jali', 'Jali: a sheet cut through in a lattice of shapes, the wall showing through'],
  ['mosaic', 'Mosaic: small blocks or cubes of different depths on a tile'],
  ['inlay', 'Inlay: a smooth panel with thin metal lines set into it (lines or a grid)'],
  ['arches', 'Arches: a relief of tall round-topped arches side by side'],
  ['box_groove', 'Box groove: a grid of recessed squares'],
  ['floral', 'Floral: a relief of round flowers in rows'],
  ['slant', 'Slant: diagonal ribs across the piece'],
  ['grid', 'Grid: raised squares in a grid with grooves between'],
  ['weave', 'Weave: strips woven over and under'],
  ['plain', 'Plain: a smooth panel (a stone, marble or wood look)'],
];
const FIN: [string, string][] = [['satin', 'Satin or painted'], ['matte', 'Matte'], ['gloss', 'Gloss or lacquered'], ['wood', 'Wood grain'], ['metal', 'Metal'], ['stone', 'Stone or marble']];
const look = (c: string, f: string): Partial<Part> => (f === 'wood' ? { color: c, finish: 'satin', fabric: 'wood' } : f === 'stone' ? { color: c, finish: 'gloss' } : f === 'mirror' ? { color: c, finish: 'metal' } : { color: c, finish: (['satin', 'matte', 'gloss', 'metal'].includes(f) ? f : 'satin') as PartFinish });

export const claddingDesign: GeneratorDef = {
  key: 'wall.cladding@1',
  label: 'Wall cladding piece, modelled to its product',
  kinds: ['fixed'],
  usesStatedDims: true,
  defaultDims: { w: 600, d: 12, h: 2400 },
  description: 'A wall cladding piece as it is sold (a strip, a panel or a tile), its face as it looks: flutes, ribs, planks, mirror, jali, mosaic, metal inlay, or a relief (arches, box grooves, floral, slant, grid, weave), in its own colours. SpaceCraft repeats it across a wall.',
  params: [
    choice('pattern', 'Its face', 'flutes', CLADDING_PATTERNS),
    colour('colour', 'Main colour (hex)', '#3b3a38'),
    choice('finish', 'Finish', 'satin', FIN),
    colour('accent', 'Second colour: grooves, inlay lines, a jali\'s backing, mosaic\'s darker blocks (hex)', '#1f1e1d'),
    num('pitch_mm', 'Spacing of its flutes, ribs, planks, lines or motifs', 40, 10, 600, 1),
    num('relief_mm', 'How far its relief stands out', 5, 1, 40, 1),
  ],
  slots: [],
  mountFor: () => 'wall',
  build(ctx) {
    const p = ctx.params, W = ctx.dims.w || 600, H = ctx.dims.h || 2400, T = Math.max(3, Math.min(ctx.dims.d || 12, 60));
    const pat = s(p.pattern, 'flutes'), c = hex(p.colour, '#3b3a38'), f = s(p.finish, 'satin'), acc = hex(p.accent, '#1f1e1d');
    // a grid pattern keeps to about 140 cells a piece (50 for the floral's flowers), so the model stays light enough for
    // SpaceCraft's canvas: a finer one is drawn at that size
    const grid = !['flutes', 'ribs', 'planks', 'inlay', 'plain'].includes(s(p.pattern, 'flutes'));
    const pitch = Math.max(10, n(p.pitch_mm, 40), grid ? Math.sqrt(((ctx.dims.w || 600) * (ctx.dims.h || 2400)) / (s(p.pattern) === 'floral' ? 50 : 140)) : 0), rel = Math.min(n(p.relief_mm, 5), T * 0.7), main = look(c, f), dark = look(acc, f === 'wood' ? 'satin' : f);
    const P: Part[] = [], base = T - rel;
    const back = (o: Partial<Part> = main) => P.push(boxFrom(-W / 2, 0, 0, W, H, base, { ...o, radius: 1 }));
    const spread = (len: number, step: number): number[] => { const k = Math.max(1, Math.floor(len / step)); return Array.from({ length: k }, (_, i) => (len - (k - 1) * step) / 2 + i * step); };
    const along = (_k = 0): number[] => spread(W, pitch).map((x) => x - W / 2);
    const rows = (sz: number): number[] => spread(H, sz);
    switch (pat) {
      case 'flutes': back(dark); for (const x of along(0)) P.push(boxFrom(x - pitch * 0.42, 0, base - 1, pitch * 0.84, H, rel + 1, { ...main, radius: Math.min(pitch * 0.4, rel) })); break;
      case 'ribs': back(dark); for (const x of along(0)) P.push(boxFrom(x - pitch * 0.25, 0, base - 1, pitch * 0.5, H, rel + 1, { ...main, radius: 1 })); break;
      case 'planks': back(dark); for (const x of along(0)) P.push(boxFrom(x - pitch / 2 + 1.5, 0, base - 1, pitch - 3, H, rel + 1, { ...main, radius: 2 })); break;
      case 'mirror': {
        back({ color: '#2b2d30', finish: 'matte' });
        const sq = Math.min(pitch, W);
        for (const y of rows(sq)) for (const x of along(0)) P.push(boxFrom(x - sq / 2 + 2, y - sq / 2 + 2, base - 1, sq - 4, sq - 4, rel + 1, { color: c, finish: 'metal', radius: Math.min(6, rel) }));
        break;
      }
      case 'jali': {
        // the sheet with its lattice cut through: a backing in the second colour shows through each opening
        P.push(boxFrom(-W / 2, 0, 0, W, H, 1, { ...dark }));
        const cell = Math.min(pitch, W / 2, H / 2), holes: [number, number][][] = [];
        for (const y of rows(cell)) for (const x of along(0)) {
          const r = cell * 0.36, k = 8;
          holes.push(Array.from({ length: k }, (_, i) => { const a = (i * 2 * Math.PI) / k + Math.PI / 8; const rr = i % 2 ? r * 0.62 : r; return [x + Math.cos(a) * rr, y - H / 2 + Math.sin(a) * rr] as [number, number]; }).reverse());
        }
        P.push(extrude({ outer: [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]], holes }, [W, H, T - 1], [0, H / 2, 1 + (T - 1) / 2], { ...main, axis: 'z' }));
        break;
      }
      case 'mosaic': {
        back(dark);
        const b = Math.min(pitch, W, H);
        let i = 0;
        for (const y of rows(b)) for (const x of along(0)) { const d = rel * (0.35 + ((i * 7) % 5) / 6); P.push(boxFrom(x - b / 2 + 1, y - b / 2 + 1, base - 1, b - 2, b - 2, d + 1, { ...(i++ % 3 === 1 ? dark : main), radius: 1 })); }
        break;
      }
      case 'inlay': {
        P.push(boxFrom(-W / 2, 0, 0, W, H, T - 0.6, { ...main, radius: 1 }));
        for (const x of along(0)) P.push(boxFrom(x - 1.5, 0, T - 1.2, 3, H, 1.2, { color: acc, finish: 'metal' }));
        break;
      }
      case 'arches': {
        back(dark);
        const aw = Math.min(pitch, W), ah = Math.min(H * 0.9, aw * 4);
        for (const x of along(0)) for (const y0 of rows(ah + aw * 0.4).map((y) => y - ah / 2)) {
          P.push(boxFrom(x - aw * 0.4, y0, base - 1, aw * 0.8, ah - aw * 0.4, rel + 1, { ...main }));
          P.push(cylinder(aw * 0.8, rel + 1, [x, y0 + ah - aw * 0.4, base + rel / 2 - 0.5], { ...main, axis: 'z' }));
        }
        break;
      }
      case 'box_groove': {
        // raised squares, their corners softly rounded, a small round dot where the grooves cross
        back(dark); const b = Math.min(pitch, W);
        for (const y of rows(b)) for (const x of along(0)) P.push(boxFrom(x - b / 2 + 4, y - b / 2 + 4, base - 1, b - 8, b - 8, rel + 1, { ...main, radius: Math.min(b * 0.12, rel + 1) }));
        for (const y of rows(b)) for (const x of along(0)) if (x + b / 2 < W / 2 - 2 && y + b / 2 < H - 2) P.push(cylinder(7, rel + 1.4, [x + b / 2, y + b / 2, base + rel / 2], { ...main, axis: 'z' }));
        break;
      }
      case 'grid': { back(dark); const b = Math.min(pitch, W); for (const y of rows(b)) for (const x of along(0)) P.push(boxFrom(x - b / 2 + 2, y - b / 2 + 2, base - 1, b - 4, b - 4, rel + 1, { ...main, radius: 3 })); break; }
      case 'floral': {
        back();
        const b = Math.min(pitch, W);
        for (const y of rows(b)) for (const x of along(0)) {
          for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; P.push(cylinder(b * 0.28, rel, [x + Math.cos(a) * b * 0.2, y + Math.sin(a) * b * 0.2, base + rel / 2], { ...main, axis: 'z' })); }
          P.push(cylinder(b * 0.2, rel + 0.6, [x, y, base + rel / 2 + 0.3], { ...dark, axis: 'z' }));
        }
        break;
      }
      case 'slant': {
        // a diagonal rib in each cell of a grid, every cell's the same way: the ribs line up into slanting lines
        back(dark);
        const b = Math.min(pitch, W), l = b * 1.25;
        for (const y of rows(b)) for (const x of along(0)) {
          const part = boxFrom(-b * 0.12, -l / 2, -(rel + 1) / 2, b * 0.24, l, rel + 1, { ...main, radius: 1 });
          part.at = [x, y, base + rel / 2 - 0.5]; part.rot = [0, 0, -45]; P.push(part);
        }
        break;
      }
      case 'weave': {
        back(dark);
        const b = Math.min(pitch, W);
        let i = 0;
        for (const y of rows(b)) { for (const x of along(0)) { const up = (i++ % 2) === 0; P.push(up ? boxFrom(x - b / 2 + 2, y - b * 0.2, base - 1, b - 4, b * 0.4, rel + 1, { ...main, radius: 3 }) : boxFrom(x - b * 0.2, y - b / 2 + 2, base - 1, b * 0.4, b - 4, rel * 0.6 + 1, { ...main, radius: 3 })); } i++; }
        break;
      }
      default: P.push(boxFrom(-W / 2, 0, 0, W, H, T, { ...main, radius: 2 }));
    }
    // a narrow piece (a strip) is shown laid as on a wall: copies beside it to about 600 mm, named so the size check measures
    // the one piece as sold
    if (W < 500) {
      const k = Math.ceil(600 / W), one = [...P], shift = ((k - 1) * W) / 2;
      P.length = 0;
      for (let i = 0; i < k; i++) for (const q of one) P.push({ ...q, at: [q.at[0] + i * W - shift, q.at[1], q.at[2]] as [number, number, number], ...(i ? { cut: { name: 'Laid beside', group: 'hardware' as const } } : {}) });
    }
    const kept = fitting(P);
    return { parts: kept, bounds: measure(kept), metrics: { units: 1, area_sqft: (W * H) / 92903 },
      notes: [`${CLADDING_PATTERNS.find(([k]) => k === pat)?.[1] ?? pat}; one piece as sold, ${Math.round(W)} x ${Math.round(H)} mm, ${Math.round(T)} mm thick. SpaceCraft repeats it across a wall.`] };
  },
};
