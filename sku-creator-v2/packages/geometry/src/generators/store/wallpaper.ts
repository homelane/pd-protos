// A wallpaper from the HomeLane Store modelled to its product (PD, 15 Nov 2026: "Can you create 8 to 10 different types of
// ... wall cladding, and wallpaper from the Homelane store in V2? Create the 3Ds for them first so that we can serve them in
// Spacecraft"). The store holds about 8,000 wallpapers and none had a model; surface.swatch@1 drew a sketch of a few
// patterns. This draws a 1 m sample of the paper as its photo shows it: its ground colour, its pattern (damask, floral,
// botanical leaves, geometric, stripe, chevron, texture, abstract, kids, chinoiserie, brick) in one or two colours at its
// scale, a metallic print where the photo shows one. SpaceCraft lays the same settings across a wall. Its settings are read
// off its photos (or, with none, its name) by Claude. The real print is the maker's; this is its look.
// Millimetres; x centred, y up from the sample's foot, z from the wall out.

import { boxFrom, cylinder, extrude, measure, tube, type Part, type PartFinish } from '../../ir.js';
import { b, choice, fitting, n, num, s, type GeneratorDef } from '../types.js';
import { colour, hex } from './shared.js';

export const WALLPAPER_PATTERNS: [string, string][] = [
  ['damask', 'Damask: lobed medallions in a half-drop grid'],
  ['floral', 'Floral: flowers with petals and leaves, scattered in rows'],
  ['botanical', 'Botanical or tropical: large leaves at angles'],
  ['geometric', 'Geometric: a lattice of diamonds'],
  ['hexagon', 'Geometric: a honeycomb of hexagon outlines'],
  ['stripe', 'Stripes: upright bands of two widths'],
  ['chevron', 'Chevron or zigzag'],
  ['texture', 'Plain or textured: a ground with a fine texture (raffia, linen, concrete)'],
  ['abstract', 'Abstract: soft organic shapes and brush marks'],
  ['kids', 'Kids: stars, dots and small animals in bright colours'],
  ['chinoiserie', 'Chinoiserie or scenic: branches with blossoms and birds'],
  ['brick', 'Brick or stone: courses of blocks with mortar lines'],
  ['basketweave', 'Basketweave: blocks of fine lines, upright and across in turn'],
  ['dots', 'Soft dots: round spots scattered loosely, in one or two colours'],
  ['marble', 'Marble or agate: flowing bands and veins down the paper'],
  ['patchwork', 'Patchwork: square tiles, each its own small motif (quatrefoils, rings, stars)'],
];

const S = 1000, Z = 2;
/** the ground a touch darker, or lighter */
const shade = (h: string, k: number) => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * k)))).map((v) => v.toString(16).padStart(2, '0')).join('');
const tone2 = (h: string) => shade(h, 0.93), tone3 = (h: string) => shade(h, 1.05);   // the sample's size and its paper's thickness

export const wallpaperDesign: GeneratorDef = {
  key: 'wall.wallpaper@1',
  label: 'Wallpaper sample, modelled to its product',
  // a fixed item (the store sells it by the roll), so its model goes through a change set as any bought piece's does
  kinds: ['fixed'],
  description: 'A 1 m sample of a wallpaper as its photo shows it: its ground, its pattern in one or two colours at its scale, a metallic print. SpaceCraft lays the same settings across a wall.',
  params: [
    choice('pattern', 'Pattern', 'damask', WALLPAPER_PATTERNS),
    colour('ground', 'Ground colour (hex)', '#e8e1d4'),
    colour('accent', 'Pattern colour (hex)', '#b49a6a'),
    colour('accent2', 'Second pattern colour (hex; leaves, a second motif)', '#7d8a6a'),
    num('scale_mm', 'The motif\'s size (one repeat across)', 220, 30, 800, 1),
    choice('print', 'The print', 'flat', [['flat', 'Flat (matt ink)'], ['metallic', 'Metallic (gold, silver or copper ink)'], ['raised', 'Raised or embossed']]),
    { key: 'stripe_pct', label: 'Stripes: the stripe\'s share of each repeat (50: equal stripes)', type: 'number', scope: 'sku', unit: '%', min_value: 10, max_value: 90, step: 1, default_value: 40 },
    choice('grain', 'Texture: the way its grain runs', 'across', [['across', 'Across'], ['up', 'Up the paper (raffia, linen)']]),
    choice('ground_look', 'The ground', 'even', [['even', 'Even'], ['mottled', 'Mottled or distressed: patches lighter and darker, aged']]),
  ],
  slots: [],
  mountFor: () => 'wall',
  build(ctx) {
    const p = ctx.params, pat = s(p.pattern, 'damask'), g = hex(p.ground, '#e8e1d4'), a1 = hex(p.accent, '#b49a6a'), a2 = hex(p.accent2, '#7d8a6a');
    const sc = Math.min(800, Math.max(30, n(p.scale_mm, 220))), pr = s(p.print, 'flat'), fin: PartFinish = pr === 'metallic' ? 'metal' : 'matte';
    const lift = pr === 'raised' ? 2.5 : 0.8, P: Part[] = [boxFrom(-S / 2, 0, 0, S, S, Z, { color: g, finish: 'matte' })];
    const ink = (c: string) => ({ color: c, finish: fin });
    const shape = (pts: [number, number][], cx: number, cy: number, c: string, d = lift) => {
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
      if (w < 1 || h < 1) return;
      P.push(extrude({ outer: pts }, [w, h, d], [cx, cy, Z + d / 2], { ...ink(c), axis: 'z' }));
    };
    const inside = (x: number, y: number, r: number) => x - r > -S / 2 && x + r < S / 2 && y - r > 0 && y + r < S;
    const polar = (r: (t: number) => number, k = 48): [number, number][] => Array.from({ length: k }, (_, i) => { const t = (i * 2 * Math.PI) / k; return [Math.cos(t) * r(t), Math.sin(t) * r(t)]; });
    const grid = (step: number, half = true) => { const out: [number, number][] = []; let row = 0; for (let y = step / 2; y < S; y += step, row++) for (let x = -S / 2 + step / 2 + (half && row % 2 ? step / 2 : 0); x < S / 2; x += step) out.push([x, y]); return out; };
    const leaf = (L: number, W: number): [number, number][] => Array.from({ length: 24 }, (_, i) => { const t = (i / 24) * 2 * Math.PI; return [Math.sin(t) * W * Math.sin(Math.abs(t) / 2 + 0.01) * 0.5, -Math.cos(t) * L / 2]; });
    const turn = (pts: [number, number][], deg: number): [number, number][] => { const a = (deg * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a); return pts.map(([x, y]) => [x * c - y * sn, x * sn + y * c]); };
    switch (pat) {
      case 'damask':
        // a tall scalloped lozenge, an inner ring cut out of it showing the ground, a small flower at its heart; close set
        for (const [x, y] of grid(sc * 0.82)) if (inside(x, y, sc * 0.3)) {
          const lozenge = (k: number) => (t: number) => k / Math.sqrt((Math.cos(t) / 0.6) ** 2 + Math.sin(t) ** 2) * (0.9 + 0.1 * Math.cos(12 * t));
          const out = polar(lozenge(sc * 0.4), 72), inn = polar(lozenge(sc * 0.27), 72).reverse();
          const xs = out.map((q) => q[0]), ys = out.map((q) => q[1]);
          P.push(extrude({ outer: out, holes: [inn] }, [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), lift], [x, y, Z + lift / 2], { ...ink(a1), axis: 'z' }));
          shape(polar((t) => sc * 0.12 * (0.6 + 0.4 * Math.abs(Math.cos(2 * t))), 40), x, y, a1);
        }
        break;
      case 'floral':
        for (const [x, y] of grid(sc)) if (inside(x, y, sc * 0.42)) {
          // two leaves under the flower, five petals turned round its middle, its heart
          for (const deg of [115, 245]) { const off = turn([[0, sc * 0.24]], deg)[0]; shape(turn(leaf(sc * 0.26, sc * 0.12), deg), x + off[0], y + off[1], a2); }
          for (let k = 0; k < 5; k++) { const deg = k * 72, off = turn([[0, sc * 0.12]], deg)[0]; shape(turn(leaf(sc * 0.24, sc * 0.18), deg), x + off[0], y + off[1], a1); }
          P.push(cylinder(sc * 0.09, lift + 0.6, [x, y, Z + (lift + 0.6) / 2], { ...ink(a2), axis: 'z' }));
        }
        break;
      case 'botanical': {
        let i = 0;
        for (const [x, y] of grid(sc * 0.9)) { if (!inside(x, y, sc * 0.45)) continue; const deg = ((i * 67) % 140) - 70; shape(turn(leaf(sc * 0.9, sc * 0.42), deg), x, y, i++ % 3 === 2 ? a2 : a1);
          const r = (deg * Math.PI) / 180; P.push(tube([[x - Math.sin(-r) * sc * 0.4, y - Math.cos(-r) * sc * 0.4, Z + lift + 0.3], [x + Math.sin(-r) * sc * 0.4, y + Math.cos(-r) * sc * 0.4, Z + lift + 0.3]], 3, { color: g, finish: 'matte' })); }
        break;
      }
      case 'geometric':
        // a lattice of diamond outlines touching at their points, a dot at the heart of each
        for (const [x, y] of grid(sc * 0.7)) if (inside(x, y, sc * 0.36)) {
          const r = sc * 0.35, t = Math.max(3, sc * 0.04);
          const out: [number, number][] = [[0, -r], [r * 0.7, 0], [0, r], [-r * 0.7, 0]], inn: [number, number][] = [[0, -(r - t * 1.5)], [-(r - t * 1.5) * 0.7, 0], [0, r - t * 1.5], [(r - t * 1.5) * 0.7, 0]];
          P.push(extrude({ outer: out, holes: [inn] }, [r * 1.4, r * 2, lift], [x, y, Z + lift / 2], { ...ink(a1), axis: 'z' }));
          P.push(cylinder(sc * 0.06, lift, [x, y, Z + lift / 2], { ...ink(a2), axis: 'z' }));
        }
        break;
      case 'hexagon':
        for (const [x, y] of grid(sc * 0.87)) if (inside(x, y, sc * 0.5)) {
          const out = polar(() => sc * 0.46, 6), inn = polar(() => sc * 0.4, 6).reverse();
          P.push(extrude({ outer: out, holes: [inn] }, [sc * 0.92, sc * 0.8, lift], [x, y, Z + lift / 2], { ...ink(a1), axis: 'z' }));
        }
        break;
      case 'stripe': {
        const k = Math.min(90, Math.max(10, n(p.stripe_pct, 40))) / 100;
        for (let x = -S / 2; x < S / 2 - sc * k + 1; x += sc) { P.push(boxFrom(x, 0, Z, sc * k, S, lift, ink(a1))); if (k <= 0.45) P.push(boxFrom(x + sc * (k + 0.15), 0, Z, sc * 0.08, S, lift, ink(a2))); }
        break;
      }
      case 'chevron':
        for (let y = sc * 0.3; y < S - sc * 0.3; y += sc * 0.5) for (let x = -S / 2 + sc * 0.25; x < S / 2 - sc * 0.25; x += sc * 0.5) {
          const L = sc * 0.36;
          for (const sgn of [1, -1]) { const part = boxFrom(-L / 2, -sc * 0.04, 0, L, sc * 0.08, lift, ink(a1)); part.at = [x + sgn * L * 0.35, y, Z + lift / 2]; part.rot = [0, 0, sgn * 35]; P.push(part); }
        }
        break;
      case 'texture':
        for (let i = 0; i < 300; i++) { const u = ((i * 97) % 211) / 211, v = ((i * 61) % 223) / 223, len = 10 + (i % 5) * 4, upg = s(p.grain, 'across') === 'up';
          P.push(boxFrom(-S / 2 + 10 + u * (S - 40), 10 + v * (S - 40), Z, upg ? 2.5 : len, upg ? len : 2.5, 0.5, { color: i % 2 ? a1 : a2, finish: fin })); }
        break;
      case 'abstract': {
        let i = 0;
        for (const [x, y] of grid(sc * 1.1)) { if (!inside(x, y, sc * 0.45)) continue; const k = 3 + (i % 3); shape(polar((t) => sc * 0.3 * (0.75 + 0.25 * Math.sin(k * t + i))), x + ((i * 31) % 40) - 20, y, i++ % 2 ? a1 : a2); }
        break;
      }
      case 'kids': {
        let i = 0;
        for (const [x, y] of grid(sc * 0.8)) { if (!inside(x, y, sc * 0.35)) continue; const c = [a1, a2, '#f3c74f', '#7cc6e8'][i % 4];
          if (i++ % 2) shape(polar((t) => sc * 0.28 * (Math.cos(5 * t) > 0 ? 1 : 0.45), 10), x, y, c); else P.push(cylinder(sc * 0.4, lift, [x, y, Z + lift / 2], { color: c, finish: 'matte', axis: 'z' })); }
        break;
      }
      case 'chinoiserie': {
        // branches rising from the foot, blossoms along them, a bird on a few
        for (let k = 0; k < 4; k++) {
          const x0 = -S / 2 + 120 + k * 250, pts: [number, number, number][] = [];
          for (let j = 0; j <= 6; j++) pts.push([x0 + Math.sin(j * 1.3 + k) * 60, 20 + j * 150, Z + 1]);
          P.push(tube(pts, 9, { ...ink(a2) }));
          for (let j = 1; j < 6; j++) { const [bx, by] = pts[j]; for (const sgn of [-1, 1]) shape(polar((t) => sc * 0.12 * (0.7 + 0.3 * Math.cos(5 * t)), 20), bx + sgn * sc * 0.18, by + sgn * 30, a1); }
          if (k % 2 === 0) shape(polar((t) => sc * 0.16 * (1 + 0.5 * Math.cos(t)) * (Math.abs(Math.sin(t)) < 0.3 ? 1.3 : 0.7), 30), pts[4][0] + 50, pts[4][1] + 40, a1, lift + 0.4);
        }
        break;
      }
      case 'brick': {
        const bh = Math.max(40, sc * 0.33), bw = sc;
        let row = 0;
        for (let y = 0; y < S - 4; y += bh, row++) for (let x = -S / 2 - (row % 2 ? bw / 2 : 0); x < S / 2; x += bw) {
          const x0 = Math.max(-S / 2, x + 4), x1 = Math.min(S / 2, x + bw - 4);
          if (x1 - x0 > 10) P.push(boxFrom(x0, y + 4, Z, x1 - x0, Math.min(bh - 8, S - y - 6), lift + 1, { color: (row * 7 + Math.round(x)) % 3 ? a1 : a2, finish: 'matte', radius: 2 }));
        }
        break;
      }
      case 'basketweave': {
        // square blocks of fine lines, the lines upright in one and across in the next
        // blocks sized to divide the sample evenly, so they reach every edge
        const bsz = S / Math.max(2, Math.round(S / Math.max(60, sc * 0.6)));
        let i = 0;
        for (let y = 0; y + bsz <= S + 1; y += bsz) for (let x = -S / 2; x + bsz <= S / 2 + 1; x += bsz, i++) {
          const upr = (Math.round(x / bsz) + Math.round(y / bsz)) % 2 === 0, k = 7;
          for (let j = 0; j < k; j++) { const o = 6 + (j * (bsz - 12)) / (k - 1); P.push(upr ? boxFrom(x + o - 1.5, y + 6, Z, 3, bsz - 12, lift, ink(i % 3 ? a1 : a2)) : boxFrom(x + 6, y + o - 1.5, Z, bsz - 12, 3, lift, ink(i % 3 ? a1 : a2))); }
        }
        break;
      }
      case 'dots': {
        let i = 0;
        for (const [x, y] of grid(sc * 0.7)) { const jx = ((i * 37) % 23) - 11, jy = ((i * 53) % 29) - 14, d = sc * (0.25 + ((i * 13) % 7) / 28);
          if (inside(x + jx * 3, y + jy * 3, d / 2)) P.push(cylinder(d, lift, [x + jx * 3, y + jy * 3, Z + lift / 2], { color: i % 2 ? a1 : a2, finish: fin, axis: 'z' })); i++; }
        break;
      }
      case 'marble': {
        // flowing bands down the paper (thin tubes swaying side to side), a few fine veins across them
        for (let k = 0; k < 9; k++) {
          const x0 = -S / 2 + 60 + k * (S - 120) / 8, pts: [number, number, number][] = [];
          for (let j = 0; j <= 10; j++) pts.push([x0 + Math.sin(j * 0.7 + k * 1.3) * sc * 0.25, 5 + j * (S - 10) / 10, Z + 1]);
          P.push(tube(pts, k % 3 === 0 ? 14 : 6, { color: k % 2 ? a1 : a2, finish: fin }));
        }
        break;
      }
      case 'patchwork': {
        // square tiles, each with its own small motif: a quatrefoil, a ring, a star, a lozenge
        const t = S / Math.max(2, Math.round(S / Math.max(120, sc)));
        let i = 0;
        for (let y = 0; y + t <= S + 1; y += t) for (let x = -S / 2; x + t <= S / 2 + 1; x += t, i++) {
          const cx = x + t / 2, cy = y + t / 2, c = i % 2 ? a1 : a2, kind = i % 4;
          P.push(boxFrom(x + 2, y + 2, Z, t - 4, t - 4, 0.4, { color: i % 3 ? g : tone2(g), finish: 'matte' }));
          if (kind === 0) shape(polar((tt) => t * 0.3 * (0.65 + 0.35 * Math.abs(Math.cos(2 * tt)))), cx, cy, c);
          else if (kind === 1) P.push(extrude({ outer: polar(() => t * 0.32, 36), holes: [polar(() => t * 0.22, 36).reverse()] }, [t * 0.64, t * 0.64, lift], [cx, cy, Z + 0.4 + lift / 2], { ...ink(c), axis: 'z' }));
          else if (kind === 2) shape(polar((tt) => t * 0.32 * (Math.cos(4 * tt) > 0 ? 1 : 0.5), 16), cx, cy, c);
          else shape([[0, -t * 0.34], [t * 0.24, 0], [0, t * 0.34], [-t * 0.24, 0]], cx, cy, c);
        }
        break;
      }
    }
    // a mottled, distressed ground: soft patches a little lighter and darker than it
    if (s(p.ground_look, 'even') === 'mottled') for (let i = 0; i < 40; i++) {
      const u = ((i * 83) % 97) / 97, v = ((i * 47) % 89) / 89, d = 80 + (i % 5) * 40;
      P.push(cylinder(d, 0.3, [-S / 2 + d / 2 + u * (S - d), d / 2 + v * (S - d), Z + 0.15], { color: i % 2 ? tone2(g) : tone3(g), finish: 'matte', axis: 'z' }));
    }
    // a pattern drawn past the sample's edge is cut back to it (the lattice): keep only what the sample shows
    const kept = fitting(P).filter((q) => q === P[0] || (Math.abs(q.at[0]) < S / 2 + 1 && q.at[1] > -1 && q.at[1] < S + 1));
    void b;
    return { parts: kept, bounds: { w: S, h: S, d: Z + 3 }, metrics: { area_sqft: (S * S) / 92903 },
      notes: [`${WALLPAPER_PATTERNS.find(([k]) => k === pat)?.[1] ?? pat}; a 1 m sample, its motif ${Math.round(sc)} mm across${pr === 'metallic' ? ', a metallic print' : pr === 'raised' ? ', raised' : ''}. The real print is the maker\'s: this is its look.`] };
  },
};
