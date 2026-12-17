// Mojo by Sleepyhead (HomeLane Store HLS-FUR-0101-000102), modelled to the store's photos the way HomeLane's own sofas
// are (generators/hlsofa).
import type { Part } from '../../../ir.js';
import { block, piping, profiled, rounded, shade, split, type Look } from '../../hlsofa/kit.js';
import { slantLeg } from '../../hlsofa/newRange.js';
import type { DesignInput, SofaDesign } from '../types.js';

type P2 = [number, number];
type P3 = [number, number, number];

/** an open line of points (3D) with its corners rounded over `r` mm and its runs cut into steps of at most `step`
 *  mm, so a welt smoothed through them follows the corner without overshooting */
function weltPath(pts: P3[], r: number, step = 40): P3[] {
  const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = (v: P3) => Math.hypot(v[0], v[1], v[2]);
  const at = (a: P3, v: P3, t: number): P3 => [a[0] + v[0] * t, a[1] + v[1] * t, a[2] + v[2] * t];
  // each corner swapped for a quadratic curve tangent to both runs
  const curve: P3[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i - 1], q = pts[i], s = pts[i + 1], a = sub(p, q), b = sub(s, q), la = len(a), lb = len(b);
    const t = Math.min(r, la / 2, lb / 2), p0 = at(q, a, t / la), p1 = at(q, b, t / lb);
    for (let k = 0; k <= 6; k++) { const u = k / 6, m = 1 - u; curve.push([0, 1, 2].map((j) => m * m * p0[j] + 2 * m * u * q[j] + u * u * p1[j]) as P3); }
  }
  curve.push(pts[pts.length - 1]);
  const out: P3[] = [curve[0]];
  for (let i = 1; i < curve.length; i++) {
    const v = sub(curve[i], curve[i - 1]), n = Math.max(1, Math.ceil(len(v) / step));
    for (let k = 1; k <= n; k++) out.push(at(curve[i - 1], v, k / n));
  }
  return out;
}

/**
 * Mojo (Sleepyhead). The store's photos (each armchair front in Sassy Green, Crazy Brown, Cheeky Grey, Funky Blue and
 * Hazy Purple; the sets in rooms, the 2 seater and armchairs turned to show their sides, the 3 seater square on) show a
 * boxy tuxedo sofa built as a shell and a tub. The shell (the frame: the deeper tone, `accent`) is a box with flat outer
 * side panels, its top level from the back to the front at arm height and rolled down over the outside, a back wall at
 * the same height, and a base band under the seat; seen from the front it is a border about 78 mm wide round the sides
 * and bottom, its lower outer corners well rounded. Set into it, flush at the front, is the tub (the lighter tone,
 * `look`): a U of padded inner arm pads (also about 78 mm wide, their fronts, tops and inner faces swelling) on a plain
 * base band under the seat, with a fine welt where it meets the shell that runs back along the arm tops. Loose box seat
 * cushions (1 / 2 / 2) about 270 mm thick, full on top and at the front (crown 20); loose back cushions (1 / 2 / 2)
 * leaning about 7 degrees on the back wall's top edge and standing about 215 mm above the arms, their fronts swelling,
 * full across the middle and tucked in at the ends (crown 22), their tops rounded. Slim black tapered legs splayed a
 * little to the corners, set well in under the base; a centre pair under the 3 seater, as its photos show. Measured off
 * the photos, with the 2 seater's stated width as the scale: legs 115 mm, the shell's base band 70, the tub's base band
 * 68, arm top 755, the seat cushions' front edge at about the stated 500 (their middles crown to 522), the back wall
 * about 140 deep, and the depth (94 cm against the stated 89) from the side views. Crazy Brown and Cheeky Grey are read as one fabric, but their photos
 * show the shell darker too (about two thirds the cushions' tone): without an accent the shell is drawn that much darker.
 */
function build({ config, size, look, accent }: DesignInput): Part[] {
  const { w: W, d: D, h: H } = size, parts: Part[] = [], n = config === '1s' ? 1 : 2;
  const legH = 115, tubBot = 185, base = 253, armTop = 755, seatTop = 522;   // measured off the photos
  const sW = 78, aW = 78, backZ = 140, seatZ = 398;
  const frame: Look = accent.fabric !== look.fabric ? accent : { ...look, fabric: shade(look.fabric, 0.66) };
  const x1 = W / 2, xs = x1 - sW, xi = xs - aW;
  // the shell: a U seen from the front (outer side panels and the base band), the full depth, its lower outer corners
  // well rounded and its top rolling down over the outside (about 70 across, 60 down, off the blue armchair's photo);
  // and its back wall between the arms at the same height
  const roll = (sd: 1 | -1): P2[] => Array.from({ length: 7 }, (_, k) => {
    const a = ((sd > 0 ? k : 6 - k) / 6) * (Math.PI / 2);
    return [sd * (x1 - 70 + 70 * Math.cos(a)), armTop - 60 + 60 * Math.sin(a)] as P2;
  });
  const shell: P2[] = [[-x1, legH], [x1, legH], ...roll(1), [xs, armTop], [xs, tubBot], [-xs, tubBot], [-xs, armTop], ...roll(-1)];
  const sr = shell.map((_, i) => (i < 2 ? 75 : i === 9 || i === 12 ? 6 : i === 10 || i === 11 ? 44 : 0));
  parts.push(profiled(rounded(shell, sr), 'z', [0, D], frame, 20));
  parts.push(block(-xs - 2, tubBot - 10, 0, 2 * xs + 4, armTop - tubBot + 10, backZ + 12, frame, { r: 18, crown: 0 }));
  // the tub set into it, flush with the shell at the front: a plain base band under the seat across the opening, and
  // on it the padded inner arm pads, their fronts, tops and inner faces swelling
  parts.push(block(-xs - 1, tubBot, backZ, 2 * xs + 2, base - tubBot, D - 6 - backZ, look, { r: 20, crown: 4 }));
  for (const sd of [-1, 1] as const) {
    const [a, b] = [sd * xi, sd * (xs + 12)].sort((p, q) => p - q);   // its outer seam tucked into the shell
    parts.push(block(a, base - 40, backZ, b - a, armTop + 3 - (base - 40), D - backZ, look, { r: 30, crown: 10 }));
  }
  // the welt where the tub meets the shell: back along each arm top, down the front, across under the seat
  for (const sd of [-1, 1] as const) {
    const top: P3[] = [[sd * xs, armTop - 3, backZ + 30], [sd * xs, armTop - 3, D - 6]];
    const run: P3[] = sd < 0 ? [...top, [-xs, tubBot, D - 6], [0, tubBot, D - 6]] : [[0, tubBot, D - 6], [xs, tubBot, D - 6], ...top.reverse()];
    parts.push(piping(weltPath(run, 40), look, 8, look.fabric));
  }
  // loose box seat cushions between the inner arms, full on top and at the front
  for (const [a, b] of split(-xi + 3, xi - 3, n, 6)) parts.push(block(a, base, seatZ, b - a, seatTop - base, D - seatZ, look, { r: 38, crown: 20 }));
  // loose back cushions leaning back about 7 degrees on the back wall's top edge, standing above the arms: their side
  // outline about 235 thick, the front swelling, the top rounded over
  const rear = (y: number) => backZ + 2 + Math.tan((7 * Math.PI) / 180) * (armTop - y), t = 237;
  const outline = (top: number) => rounded([[rear(base + 2), base + 2], [rear(base + 2) + t - 40, base + 2], [rear(430) + t - 30, 430], [rear(560) + t + 6, 560],
    [rear(700) + t + 18, 700], [rear(840) + t + 14, 840], [rear(H - 22) + t, H - 22], [rear(H) + t * 0.5, top], [rear(H - 25), H - 25], [rear(armTop), armTop]], [20, 30, 0, 0, 0, 0, 75, 90, 60, 0]);
  const cushion = outline(2 * H - Math.max(...outline(H).map((p) => p[1])));   // its rounded top reaching the stated height
  for (const [a, b] of split(-xi + 2, xi - 2, n, 6)) parts.push(profiled(cushion, 'x', [a, b], look, 62, undefined, { crown: 22 }));
  // slim black tapered legs set in under the base, splayed a little to the corners; a centre pair under the 3 seater
  const legs: [number, number, number, number][] = [];
  for (const f of [false, true]) {
    for (const sd of [-1, 1]) legs.push([sd * (x1 - 140), f ? D - 80 : 80, sd * 16, f ? 16 : -16]);
    if (W > 1800) legs.push([0, f ? D - 80 : 80, 0, f ? 16 : -16]);
  }
  for (const [x, z, dx, dz] of legs) parts.push(slantLeg(x, z, legH, dx, dz, 44, 22, look));
  return parts;
}

export const mojo: SofaDesign = {
  spec: {
    id: 'mojo', name: 'Mojo', maker: 'Sleepyhead', families: ['HLS-FUR-0101-000102'],
    legs: { leg: '#1e1e20', legFinish: 'satin' }, seat_h: 500,
    sizes: { '1s': { w: 900, d: 940, h: 970 }, '2s': { w: 1520, d: 940, h: 970 }, '3s': { w: 2000, d: 940, h: 970 } },
    source: 'store page: 89 x 152 x 97 cm, read as the 2 seater 152 wide and 97 high, seat 50 cm; its depth measured off the side photos as about 94 cm (the 89 reads short against them), and the 1 seater (90 cm) and 3 seater (200 cm) widths off the set photos against the 2 seater; sold only in sets',
    fallback: { hex: '#604e47', kind: 'linen' },
  },
  build,
};
