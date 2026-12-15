// Ease Plus by Duroflex (HomeLane Store HLS-FUR-0101-000197), modelled to the store's photos the way HomeLane's own
// sofas are (generators/hlsofa).
import type { Part } from '../../../ir.js';
import { block, profiled, rounded, split, taperedLeg } from '../../hlsofa/kit.js';
import type { DesignInput, SofaDesign } from '../types.js';

type P2 = [number, number];

/** a stitch line across a face: a chain of dimples from a to b (mm from the cushion's centre) */
function stitch(a: P2, b: P2, step = 10): P2[] {
  const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
  return Array.from({ length: n + 1 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n] as P2);
}

/**
 * Ease Plus (Duroflex). The store's photos (the 3 seater square on in Latte Beige, Cocoa Brown and Moonlight Blue; the
 * 2 seater square on in Latte Beige, Steeple Grey and Chive Green, and three-quarter in Steeple Grey; the armchair
 * three-quarter in every colour) show a compact mid-century sofa: sloping padded track arms about 150 mm wide, the full
 * depth, their top rising from about 650 mm at the front to about 720 at the back and rolling over into the front, their
 * sides domed a little (puff 12) and every edge softly rounded; one bench seat cushion between the arms (on the 2 and 3
 * seater too), full on top and at the front (crown 20), a little proud of the plain upholstered base below it; back
 * cushions (1 / 2 / 2) leaning back about 9 degrees on a frame, full at the front (crown 18), each biscuit tufted three
 * by three: stitch lines two up and two across pulled in deep and wide, deepest where they cross, so every biscuit
 * stands proud as a little pillow, the rows splitting what shows above the seat about evenly. Round tapered wooden legs, upright, under
 * the arms at the corners. Measured off the photos, with the stated heights as the scale: legs 150 mm, the base's
 * front 150 to 335, the seat cushion's front edge at about the stated 465 (its middle crowns to 484), the arm heights above,
 * the arm width (the 2 seater's and the armchair's photos read 135 to 170). The legs are a teak tone, as on the 3
 * seater's photos (the 2 seater's are drawn paler, the armchair's darker).
 */
function build({ config, size, look }: DesignInput): Part[] {
  const { w: W, d: D, h: H } = size, parts: Part[] = [], n = config === '1s' ? 1 : 2;
  const legH = 150, deck = 335, seatTop = 484, armW = 150, armF = 650, armR = 720;   // measured off the photos
  const frameT = 96, frameTop = 680, lean = 9, t = 200, seatZ = 338;
  const x1 = W / 2, xi = x1 - armW;
  // sloping track arms: the side outline rising to the back, the front top rolled over, the edges rounded
  for (const sd of [-1, 1] as const) {
    const [a, b] = [sd * x1, sd * xi].sort((p, q) => p - q);
    const side: P2[] = [[0, legH], [D, legH], [D, armF], [D * 0.55, (armF + armR) / 2 + 10], [0, armR]];
    parts.push(profiled(rounded(side, [30, 30, 130, 0, 45]), 'x', [a, b], look, 40, undefined, { puff: 12 }));
  }
  // the frame behind the back cushions, and the plain base under the seat, set a little behind the cushion's front
  parts.push(block(-xi - 6, legH, 0, 2 * xi + 12, frameTop - legH, frameT, look, { r: 22, crown: 0 }));
  parts.push(block(-xi - 6, legH, frameT - 10, 2 * xi + 12, deck + 8 - legH, D - 16 - frameT + 10, look, { r: 14, crown: 2 }));
  // one bench seat cushion between the arms
  parts.push(block(-xi + 2, deck, seatZ, 2 * xi - 4, seatTop - deck, D - 4 - seatZ, look, { r: 36, crown: 20 }));
  // back cushions leaning back on the frame's top edge, full at the front, biscuit tufted three by three: the stitch
  // lines pulled in about 26 mm and wide (a chain of dimples every 10 mm, about four overlapping at any point), so the
  // fabric between them rounds over into each crease and every biscuit stands proud as its own little pillow; pulled
  // deepest where the lines cross
  const th = (lean * Math.PI) / 180, rear = (y: number) => frameT + 2 + Math.tan(th) * (frameTop - y);
  const by = deck + 10, bz = rear(by), h = (H - by - t * Math.sin(th)) / Math.cos(th);
  const cz = bz - (h / 2) * Math.sin(th) + (t / 2) * Math.cos(th), cy = by + (h / 2) * Math.cos(th) + (t / 2) * Math.sin(th);
  // the face's own height (from its centre) of a height on it: the rows split what shows above the seat about evenly
  const onFace = (y: number) => (y - cy - (t / 2) * Math.sin(th)) / Math.cos(th), yc = seatTop - 14, yt = H - 12;
  const vC = onFace(yc), vT = h / 2, rows = [onFace(yc + 0.3 * (yt - yc)), onFace(yc + 0.62 * (yt - yc))];
  for (const [a, b] of split(-xi + 2, xi - 2, n, 4)) {
    const w = b - a, cols = [-w / 6, w / 6];
    const lines = [...cols.flatMap((u) => stitch([u, vC - 30], [u, vT])), ...rows.flatMap((v) => stitch([-w / 2, v], [w / 2, v]))];
    const cross = cols.flatMap((u) => rows.map((v) => [u, v] as P2));
    const c = block(a, cy - h / 2, cz - t / 2, w, h, t, look, {
      r: 56, crown: 18, tufts: [{ face: 'front', at: lines, depth: 6.5, radius: 34 }, { face: 'front', at: cross, depth: 10, radius: 40 }],
    });
    parts.push({ ...c, rot: [-lean, 0, 0] });
  }
  // round tapered wooden legs, upright, under the arms at the corners
  for (const sd of [-1, 1]) for (const z of [72, D - 72]) parts.push(taperedLeg(sd * (x1 - armW / 2), z, legH, 52, 36, look));
  return parts;
}

export const ease_plus: SofaDesign = {
  spec: {
    id: 'ease_plus', name: 'Ease Plus', maker: 'Duroflex', families: ['HLS-FUR-0101-000197'],
    legs: { leg: '#6e3a17', legFinish: 'satin', wood: true }, seat_h: 465,
    sizes: { '1s': { w: 813, d: 762, h: 864 }, '2s': { w: 1270, d: 813, h: 864 }, '3s': { w: 1854, d: 864, h: 889 } },
    source: 'store variants: 3 seater 1854 wide, 864 deep, 889 high (the page: 34 x 73 x 35 in), 2 seater 1270 x 813 x 864, armchair 813 x 762 x 864 (its legs in the photo stand wider than deep), each with W and D swapped on the page except the armchair; seat 46.5 cm; the arm, base and leg heights measured off the photos',
    fallback: { hex: '#a7805e', kind: 'linen' },
  },
  build,
};
