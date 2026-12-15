// HomeLane's older sofa range (Regal, Zenith, Verdant, Royal Chester, Oasis): velvet and PU in Gold, Diamond and Ruby
// grades, each modelled to the store's studio photos at the sizes its page states (this range has no drawings).
// Proportions the page does not state (arm width, cushion thickness, leg height) are read off the photos as fractions
// of the stated size, so every configuration is exactly its stated W x H x D.
import { lathe, partExtent, rotatePoint, type Part, type Tufting } from '../../ir.js';
import { block, diamond, piping, profiled, rounded, shade, split, turnedFoot, type Look } from './kit.js';
import type { SofaSpec } from './data.js';
import type { Design } from './newRange.js';

type P2 = [number, number];
type P3 = [number, number, number];
const BLACK = '#1d1b1a';

// ---------------------------------------------------------------- local helpers

/** a welt's centre line with each long run broken into steps that grow threefold from both ends: the tube is smoothed
 *  through its points, and a tight corner next to a long straight would otherwise overshoot past the corner in a spike */
function graded(pts: P3[]): P3[] {
  const L = (a: P3, b: P3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), out: P3[] = [pts[0]];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], len = L(a, b);
    const la = i > 0 ? L(pts[i - 1], a) : len, lb = i + 2 < pts.length ? L(b, pts[i + 2]) : len, ts: number[] = [];
    for (let d = Math.max(4, la) * 3; d < len * 0.4; d *= 3) ts.push(d / len);
    for (let d = Math.max(4, lb) * 3; d < len * 0.4; d *= 3) ts.push(1 - d / len);
    for (const t of ts.sort((x, y) => x - y)) out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    out.push(b);
  }
  return out;
}
const welt = (pts: P3[], look: Look, dia = 9, color?: string) => piping(graded(pts), look, dia, color);

/** where a block's rounded edge seam sits: block() keeps its edges `crown` inside the size and rounds them over `r` */
function seamBox(x0: number, y0: number, z0: number, w: number, h: number, d: number, r: number, crown: number) {
  const c = Math.min(crown, w / 4, h / 4, d / 4), half: P3 = [w / 2 - c, h / 2 - c, d / 2 - c];
  const rr = Math.min(r, ...half.map((v) => v - 0.1)), k = 0.293 * rr;
  return { cx: x0 + w / 2, cy: y0 + h / 2, cz: z0 + d / 2, ex: half[0] - k, ey: half[1] - k, ez: half[2] - k, rc: 0.707 * rr };
}

/** a rounded rectangle (corner radius rc) of half-extents (a, b) round (0, 0): closed, starting mid-way along the -b
 *  side, or `open` there (a U round the other three sides, for a welt whose -b run is hidden) */
function loop2(a: number, b: number, rc: number, open = false, n = 2): P2[] {
  const out: P2[] = open ? [[a, -b + rc * 0.4]] : [[0, -b]];
  const corner = (cx: number, cy: number, a0: number) => { for (let k = 0; k <= n; k++) { const t = a0 + (k / n) * (Math.PI / 2); out.push([cx + rc * Math.cos(t), cy + rc * Math.sin(t)]); } };
  if (!open) corner(a - rc, -b + rc, -Math.PI / 2);
  corner(a - rc, b - rc, 0); corner(-a + rc, b - rc, Math.PI / 2);
  if (!open) corner(-a + rc, -b + rc, Math.PI);
  out.push(open ? [-a, -b + rc * 0.4] : [0, -b]);
  return out;
}

/** welt piping round one face of a block, along its edge seam: closed, starting where the tube's ends hide, or open
 *  along the edge nobody sees (a seat cushion's back, a back cushion's bottom) */
type Seam = 'top' | 'bottom' | 'front' | 'back';
function weltRing(x0: number, y0: number, z0: number, w: number, h: number, d: number, look: Look, o: { r: number; crown: number; at: Seam; open?: boolean; dia?: number; color?: string }): Part {
  const s = seamBox(x0, y0, z0, w, h, d, o.r, o.crown);
  const pts: P3[] = o.at === 'front' || o.at === 'back'
    ? loop2(s.ex, s.ey, s.rc, o.open).map(([u, v]) => [s.cx + u, s.cy + v, s.cz + (o.at === 'front' ? s.ez : -s.ez)])
    : loop2(s.ex, s.ez, s.rc, o.open).map(([u, v]) => [s.cx + u, s.cy + (o.at === 'top' ? s.ey : -s.ey), s.cz + v]);
  return welt(pts, look, o.dia ?? 9, o.color);
}

/** a block with welt piping round its top and bottom edges (a box cushion), or round the faces given; `open` leaves
 *  out each welt's hidden run (a seat cushion's back, a back cushion's bottom): the default for a box cushion */
function weltedBlock(x0: number, y0: number, z0: number, w: number, h: number, d: number, look: Look,
  o: { r: number; crown: number; tufts?: Tufting[]; welts?: Seam[]; open?: boolean; dia?: number }): Part[] {
  const welts = o.welts ?? ['top', 'bottom'], open = o.open ?? !o.welts;
  return [block(x0, y0, z0, w, h, d, look, { r: o.r, crown: o.crown, tufts: o.tufts }),
    ...welts.map((at) => weltRing(x0, y0, z0, w, h, d, look, { r: o.r, crown: o.crown, at, open, dia: o.dia }))];
}

/** an outline moved `d` inward (positive) along each corner's bisector: where a welt runs on a profiled part's face */
function insetRing(ring: P2[], d: number): P2[] {
  const n = ring.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const p = ring[i], q = ring[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
  const sgn = area > 0 ? 1 : -1;
  return ring.map((q, i) => {
    const p = ring[(i - 1 + n) % n], s = ring[(i + 1) % n];
    const e1 = norm2([q[0] - p[0], q[1] - p[1]]), e2 = norm2([s[0] - q[0], s[1] - q[1]]);
    const n1: P2 = [-e1[1] * sgn, e1[0] * sgn], n2: P2 = [-e2[1] * sgn, e2[0] * sgn];
    let b = norm2([n1[0] + n2[0], n1[1] + n2[1]]);
    if (!isFinite(b[0])) b = n1;
    const k = Math.max(0.35, b[0] * n1[0] + b[1] * n1[1]);
    return [q[0] + (b[0] * d) / k, q[1] + (b[1] * d) / k] as P2;
  });
}
function norm2(v: P2): P2 { const l = Math.hypot(v[0], v[1]); return l > 1e-9 ? [v[0] / l, v[1] / l] : [NaN, NaN]; }

/** points along an arc round (cx, cy), angles in degrees */
function arc(cx: number, cy: number, r: number, a0: number, a1: number, n = 8): P2[] {
  return Array.from({ length: n + 1 }, (_, k) => { const t = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)] as P2; });
}

/** a turned (lathe) leg from a top point inside the frame to a foot on the floor, splayed along the line between them;
 *  `cap` paints the last part of it (a ferrule or a lighter tip). Lifted so its box never dips below the floor. */
function splayLeg(top: P3, foot: [number, number], dTop: number, dFoot: number, color: string, finish: Part['finish'], cap?: { len: number; color: string }): Part[] {
  const v: P3 = [top[0] - foot[0], top[1], top[2] - foot[1]], L = Math.hypot(...v), u: P3 = [v[0] / L, v[1] / L, v[2] / L];
  const a = Math.asin(u[2]), c = Math.asin(Math.max(-1, Math.min(1, -u[0] / Math.cos(a))));
  const rot: P3 = [(a * 180) / Math.PI, 0, (c * 180) / Math.PI];
  const piece = (t0: number, t1: number, col: string): Part => {
    // the leg from t0 to t1 of its length (0 = foot), its radius tapering from foot to top
    const rAt = (t: number) => (dFoot + (dTop - dFoot) * t) / 2, len = (t1 - t0) * L;
    const p = lathe([[0, 0], [rAt(t0), 0], [rAt(t1), len], [0, len]], [0, 0, 0], { color: col, finish });
    const m = (t0 + t1) / 2;
    return { ...p, at: [foot[0] + v[0] * m, v[1] * m, foot[1] + v[2] * m], rot };
  };
  const parts = cap ? [piece(0, cap.len / L, cap.color), piece(cap.len / L, 1, color)] : [piece(0, 1, color)];
  const lo = Math.min(...parts.map((p) => partExtent(p).min[1]));
  return lo < 0 ? parts.map((p) => ({ ...p, at: [p.at[0], p.at[1] - lo, p.at[2]] as P3 })) : parts;
}

/** parts (and the welts drawn for them) leaned back about x round a pivot: `deg` negative tips the top toward the wall */
function leanBack(parts: Part[], pivot: P3, deg: number): Part[] {
  const rot: P3 = [deg, 0, 0];
  return parts.map((p) => {
    const q = rotatePoint([p.at[0] - pivot[0], p.at[1] - pivot[1], p.at[2] - pivot[2]], rot);
    if (p.shape === 'tube' && p.path) return { ...p, path: p.path.map((v) => rotatePoint(v, rot)), at: [pivot[0] + q[0], pivot[1] + q[1], pivot[2] + q[2]] as P3 };
    return { ...p, at: [pivot[0] + q[0], pivot[1] + q[1], pivot[2] + q[2]] as P3, rot };
  });
}

/** leaned back by `deg` round their own middle, then set down so the lean stays inside the stated height and the wall */
function fitLean(parts: Part[], deg: number, H: number): Part[] {
  const lo = parts.map((p) => partExtent(p)), c: P3 = [0, (Math.min(...lo.map((e) => e.min[1])) + Math.max(...lo.map((e) => e.max[1]))) / 2, (Math.min(...lo.map((e) => e.min[2])) + Math.max(...lo.map((e) => e.max[2]))) / 2];
  const leaned = leanBack(parts, c, deg), ex = leaned.map((p) => partExtent(p));
  const dy = H - Math.max(...ex.map((e) => e.max[1])), dz = -Math.min(...ex.map((e) => e.min[2]));
  return leaned.map((p) => ({ ...p, at: [p.at[0], p.at[1] + Math.min(0, dy), p.at[2] + dz] as P3 }));
}

/** a tapered square leg seen from the front (an extruded trapezoid), its foot `out` mm further out than its top */
function squareLeg(x: number, z: number, h: number, top: number, foot: number, color: string, out = 0): Part {
  const fx = x + out, d = (top + foot) / 2;
  return { ...profiled([[fx - foot / 2, 0], [fx + foot / 2, 0], [x + top / 2, h], [x - top / 2, h]], 'z', [z - d / 2, z + d / 2], { fabric: color, kind: 'linen', leg: color, legFinish: 'satin' }, 4, color), finish: 'satin', fabric: undefined };
}

/** welt piping along an open line of points on a face, drawn as given (x, y) at depth z */
function weltLine(pts: P2[], z: number, look: Look, dia = 9): Part { return welt(pts.map(([x, y]) => [x, y, z] as P3), look, dia); }

/** covered buttons as low domes sunk into their tufts, facing out of a face (+z front, or +x / -x sides) */
function studs(points: P3[], look: Look, dia: number, facing: 'z' | '+x' | '-x' = 'z'): Part[] {
  const r = dia / 2, h = r * 0.9, rot: P3 = facing === 'z' ? [90, 0, 0] : facing === '+x' ? [0, 0, -90] : [0, 0, 90];
  const n: P3 = facing === 'z' ? [0, 0, 1] : facing === '+x' ? [1, 0, 0] : [-1, 0, 0], k = h / 2 - 3;
  return points.map((q) => ({ ...lathe([[0, 0], [r, 0], [r * 0.9, h * 0.45], [r * 0.6, h * 0.85], [0, h]], [0, 0, 0], { color: shade(look.fabric, 0.72), finish: 'fabric', fabric: look.kind }), at: [q[0] + n[0] * k, q[1] + n[1] * k, q[2] + n[2] * k] as P3, rot }));
}

/** tuft points as a Tufting on one face of a block whose centre is (cx, cy, cz): `pts` are world points on that face */
function tuftsOn(face: Tufting['face'], centre: P3, pts: P2[], depth: number, radius: number): Tufting {
  return { face, at: pts.map(([p, q]) => [p - (face === 'top' || face === 'bottom' || face === 'front' || face === 'back' ? centre[0] : centre[1]), q - (face === 'front' || face === 'back' ? centre[1] : centre[2])] as P2), depth, radius };
}

/** deep diamond (Chesterfield) tufting over a face region (u across, v up): the buttons, and the folds between them as
 *  chains of fine shallow tufts (pleats from button to button, and from the outer rows straight to the edges) */
function chesterTufts(u0: number, u1: number, v0: number, v1: number, rows: number, cols: number, edge: { top?: number; bottom?: number } = {}) {
  const btn = diamond((u0 + u1) / 2, (v0 + v1) / 2, u1 - u0, v1 - v0, rows, cols);
  const P = (u1 - u0) / cols, V = (v1 - v0) / rows, folds: P2[] = [];
  const chain = (a: P2, b: P2, gap = 16, step = 8) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round((L - 2 * gap) / step));
    for (let k = 0; k <= n; k++) { const t = (gap + (k * (L - 2 * gap)) / n) / L; folds.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  };
  for (const a of btn) for (const b of btn) if (Math.abs(b[1] - a[1] - V) < 1 && Math.abs(Math.abs(b[0] - a[0]) - P / 2) < 1) chain(a, b);
  const top = Math.max(...btn.map((p) => p[1])), bot = Math.min(...btn.map((p) => p[1]));
  if (edge.top !== undefined) for (const a of btn) if (Math.abs(a[1] - top) < 1) chain(a, [a[0], edge.top], 16, 8);
  if (edge.bottom !== undefined) for (const a of btn) if (Math.abs(a[1] - bot) < 1) chain(a, [a[0], edge.bottom], 16, 8);
  return { btn, folds };
}

const seats = (c: string) => (c === '1s' ? 1 : c.startsWith('2s') ? 2 : 3);

// ---------------------------------------------------------------- Royal Chester

/**
 * Royal Chester (a Chesterfield). The photos (3-seater front in Velvet Blue, 1-seater front and three-quarter in Blue
 * and charcoal Grey, 3-seater in Sunset Purple) show: arms and back the same height, the arms big pleated rolls that
 * scroll outward over a plain outer panel, with flat round scroll fronts; deep diamond button tufting over the inside
 * back (three rows of buttons, scalloping its top) and the inside arms; loose box seat cushions (1 / 2 / 3) sitting
 * low in the frame, over a deck lip and a plain front rail; small black turned bun feet at the corners.
 */
const royalChester: Design = ({ config, size, look, spec }) => {
  const { w: W, d: D, h: H } = size, parts: Part[] = [];
  const feet = 62, y0 = feet, deck = 0.33 * H, seatTop = Math.min(spec.seat_h, 0.6 * H);   // read off the 3-seater photo
  const R = 102, armTop = H - 10, cy = armTop - R;                       // the roll: about 8 in round
  const backT = 235, plateT = 55, lip = deck - 34;
  for (const sd of [-1, 1] as const) {
    const cx = sd * (W / 2 - R), xo = sd * (W / 2 - 30), xi = cx - sd * R;   // roll centre, outer panel, inner face
    // the scroll front: the roll's round face over the arm's front panel (a keyhole), thin and rounded over
    const ring: P2[] = [[xo, y0], [xi, y0], [xi, cy], ...arc(cx, cy, R, sd > 0 ? 180 : 0, sd > 0 ? -45 : 225, 14).slice(1), [xo, cy - R * 0.707]];
    parts.push(profiled(sd > 0 ? ring.reverse() : ring, 'z', [D - plateT, D], look, 22));
    // the scroll's curl, a welt on its face
    parts.push(piping(arc(cx, cy, R * 0.62, sd > 0 ? 250 : -70, sd > 0 ? -70 : 250, 18).map(([x, y]) => [x, y, D - 7] as P3), look, 10, shade(look.fabric, 0.75)));
    // the arm's outer panel and body; its inside face tufted where it shows above the seat
    const ax0 = Math.min(xo, xi), aw = Math.abs(xi - xo), ah = cy + 30 - y0, ad = D - plateT + 10;
    const aC: P3 = [ax0 + aw / 2, y0 + ah / 2, ad / 2];
    const inside = chesterTufts(backT + 10, D - plateT - 25, seatTop + 12, cy + 5, 2, 3, { bottom: seatTop - 30 });
    const swap = (q: P2[]) => q.map(([zz, yy]) => [yy, zz] as P2), face = sd < 0 ? 'right' : 'left';
    parts.push(block(ax0, y0, 0, aw, ah, ad, look, { r: 26, crown: 6, tufts: [tuftsOn(face, aC, swap(inside.btn), 22, 56)] }));
    parts.push(...studs(inside.btn.map(([zz, yy]) => [xi + sd * 19, yy, zz] as P3), look, 15, sd < 0 ? '+x' : '-x'));
    // the roll: pleated barrels end to end from the back to the scroll front
    const nb = 6, len = (D - plateT + 6) / nb;
    for (let k = 0; k < nb; k++) {
      const r1 = R - 1, r0 = R * 0.8, out: P2[] = [[0, 0], [r0, 0], [r1 * 0.97, len * 0.22], [r1, len * 0.5], [r1 * 0.97, len * 0.78], [r0, len], [0, len]];
      const p = lathe(out, [0, 0, 0], { color: look.fabric, finish: 'fabric', fabric: look.kind });
      parts.push({ ...p, at: [cx, cy, k * len + len / 2], rot: [90, 0, 0] });
    }
  }
  // the inside back: deep diamond tufting, three rows of buttons with pleats up over its top. A cushion face is only so
  // fine, so a 2- or 3-seater's back is two panels meeting at the middle on a pleat line (through a button column, its
  // button left out), the left panel lapped 2 mm over the right so the join reads as one more fold
  const bx = W / 2 - R, span = W - 4 * R, n = seats(config), halves = n > 1 ? 2 : 1;
  const cols = halves * Math.max(1, Math.round(span / halves / 150));
  const tuft = chesterTufts(-span / 2, span / 2, seatTop + 10, H - 40, 3, cols, { top: H + 10, bottom: seatTop - 40 });
  const away = (q: P2[], g: number) => (halves > 1 ? q.filter(([x]) => Math.abs(x) > g) : q);
  const btn = away(tuft.btn, 30), folds = away(tuft.folds, 26), lap = 48;
  const panels: [number, number, number][] = halves > 1 ? [[-bx, lap / 2, 2], [-lap / 2, bx, 0]] : [[-bx, bx, 0]];
  for (const [xa, xb, fwd] of panels) {
    const c: P3 = [(xa + xb) / 2, (y0 + H) / 2, (backT + fwd) / 2];
    parts.push(block(xa, y0, 0, xb - xa, H - y0, backT + fwd, look, { r: 22, crown: 5, tufts: [tuftsOn('front', c, btn, 30, 52), tuftsOn('front', c, folds, 2.2, 16)] }));
  }
  parts.push(...studs(btn.map(([x, y]) => [x, y, backT - 27] as P3), look, 17));
  // the front rail and the deck lip under the seat cushions, between the arms
  const ix = W / 2 - 2 * R;
  parts.push(block(-ix, y0, backT - 20, 2 * ix, lip - y0, D - backT + 20 - 10, look, { r: 18, crown: 0 }));
  parts.push(block(-ix, lip - 4, backT - 20, 2 * ix, deck - lip + 4, D - backT + 20 - 4, look, { r: 16, crown: 0 }));
  // loose box seat cushions
  for (const [a, b] of split(-ix + 4, ix - 4, seats(config), 5)) parts.push(block(a, deck, backT - 5, b - a, seatTop - deck, D - 22 - backT + 5, look, { r: 30, crown: 7 }));
  // black turned bun feet under the arms
  const foot = { ...look, leg: BLACK, legFinish: 'satin' as const };
  for (const sx of [-1, 1]) for (const z of [95, D - 105]) parts.push(turnedFoot(sx * (W / 2 - 105), z, feet, 82, foot, 'bun'));
  return parts;
};

// ---------------------------------------------------------------- Regal

/**
 * Regal (a Lawson-style box sofa). The photos (1- and 2-seater studio three-quarters and a 3-seater front in a camel
 * velvet, the lounger in a beige weave) show: square track arms flush with the seat front, flat-topped, welted round
 * the front panel and along both top edges, a magazine pocket let into the outer face; loose box back cushions, one
 * per seat, welted round the front and leaning back against a lower frame; loose box seat cushions welted top and
 * bottom over a plain front rail; short black tapered square legs. The lounger is a chaise: one back cushion, an arm
 * down one side, a short and a long seat cushion; sectionals are the sofa with that chaise at one end. No photo of the
 * ottoman or the sectionals: the ottoman is drawn as a welted seat cushion on the sofa's base and legs, at its seat line.
 */
const regal: Design = ({ config, size, look, spec }) => {
  const { w: W, d: D, h: H } = size, parts: Part[] = [];
  const legH = 72, y0 = legH, deck = 0.33 * H, seatTop = spec.seat_h, armW = 135, armTop = Math.min(H - 170, 640);
  const legC = BLACK, frameT = 120, cushT = 165, r = 30, crown = 8;
  const leg = (x: number, z: number) => parts.push(squareLeg(x, z, legH + 6, 46, 32, legC));
  if (config === 'ottoman') {
    const od = 0.33 * (spec.sizes['3s']?.h ?? 813);
    parts.push(block(-W / 2, y0, 0, W, od - y0 + 6, D, look, { r: 10, crown: 0 }));
    parts.push(...weltedBlock(-W / 2 + 2, od, 2, W - 4, H - od, D - 4, look, { r, crown, open: false }));
    for (const sx of [-1, 1]) for (const z of [45, D - 45]) leg(sx * (W / 2 - 45), z);
    return parts;
  }
  // the bays across: arms, seats and the chaise, each with its depth (a sectional's sofa part is the sofa's depth)
  const sofaD = spec.sizes['3s']?.d ?? D, chaise = config.includes('lounger') ? (config.endsWith('_l') ? -1 : 1) : 0;
  const alone = config === 'lounger_l' || config === 'lounger_r', n = alone ? 0 : seats(config);
  const seatW = alone ? 0 : ((spec.sizes[n === 2 ? '2s' : n === 1 ? '1s' : '3s']?.w ?? W) - 2 * armW) / n;
  type Bay = { x0: number; x1: number; d: number; kind: 'arm' | 'seat' | 'chaise' };
  const bays: Bay[] = [];
  if (!chaise) {
    bays.push({ x0: -W / 2, x1: -W / 2 + armW, d: D, kind: 'arm' });
    for (const [a, b] of split(-W / 2 + armW, W / 2 - armW, n, 0)) bays.push({ x0: a, x1: b, d: D, kind: 'seat' });
    bays.push({ x0: W / 2 - armW, x1: W / 2, d: D, kind: 'arm' });
  } else {
    // laid out from the chaise end (left for _l), then mirrored for _r
    const l: Bay[] = [{ x0: 0, x1: armW, d: D, kind: 'arm' }];
    const chW = alone ? W - armW : W - 2 * armW - n * seatW;
    l.push({ x0: armW, x1: armW + chW, d: D, kind: 'chaise' });
    for (let k = 0; k < n; k++) l.push({ x0: armW + chW + k * seatW, x1: armW + chW + (k + 1) * seatW, d: sofaD, kind: 'seat' });
    if (!alone) l.push({ x0: W - armW, x1: W, d: sofaD, kind: 'arm' });
    for (const b of l) bays.push(chaise < 0 ? { ...b, x0: b.x0 - W / 2, x1: b.x1 - W / 2 } : { ...b, x0: W / 2 - b.x1, x1: W / 2 - b.x0 });
  }
  const sitting = bays.filter((b) => b.kind !== 'arm'), xs0 = Math.min(...sitting.map((b) => b.x0)), xs1 = Math.max(...sitting.map((b) => b.x1));
  // the back frame, a little above the arms, behind the back cushions
  parts.push(block(xs0, y0, 0, xs1 - xs0, armTop + 10 - y0, frameT, look, { r: 22, crown: 0 }));
  // the front rail: one flat panel under the seats of each depth, set a little behind the cushions' welted fronts
  for (const dd of [...new Set(sitting.map((b) => b.d))]) {
    const run = sitting.filter((b) => b.d === dd), a = Math.min(...run.map((b) => b.x0)), z = Math.max(...run.map((b) => b.x1));
    parts.push(block(a, y0, frameT - 10, z - a, deck - y0, dd - frameT + 10 - 16, look, { r: 10, crown: 0 }));
  }
  for (const b of bays) {
    const w = b.x1 - b.x0;
    if (b.kind === 'arm') {
      // a square track arm: welts round its front panel and along both top edges; a pocket on the outer face
      const ar = 22, ac = 0, h = armTop - y0;
      parts.push(...weltedBlock(b.x0, y0, 0, w, h, b.d, look, { r: ar, crown: ac, welts: ['front'] }));
      const sb = seamBox(b.x0, y0, 0, w, h, b.d, ar, ac);
      for (const sx of [-1, 1]) parts.push(welt([[sb.cx + sx * sb.ex, sb.cy + sb.ey, 30], [sb.cx + sx * sb.ex, sb.cy + sb.ey, sb.cz + sb.ez - sb.rc * 0.4]], look, 9));
      const outer = b.x0 + w / 2 < 0 ? b.x0 + 3.4 : b.x1 - 3.4, hy = (t: number) => y0 + t * h;
      parts.push(welt([[outer, hy(0.8), 60], [outer, hy(0.62), b.d * 0.3], [outer, hy(0.44), b.d * 0.62], [outer, hy(0.42), b.d - 40]], look, 7, shade(look.fabric, 0.72)));
      leg(b.x0 + w / 2, 45); leg(b.x0 + w / 2, b.d - 45);
      continue;
    }
    // the seat cushions (the chaise: a short one at the back and a long one in front)
    const zb = frameT + cushT * 0.75, len = b.d - 8 - zb;
    const cuts = b.kind === 'chaise' ? [zb, zb + Math.min(w, len * 0.45), b.d - 8] : [zb, b.d - 8];
    for (let k = 0; k + 1 < cuts.length; k++) parts.push(...weltedBlock(b.x0 + 3, deck, cuts[k] + (k ? 3 : 0), w - 6, seatTop - deck, cuts[k + 1] - cuts[k] - (k ? 3 : 0), look, { r, crown }));
    // a loose back cushion leaning back against the frame
    const bh = H - deck - 35, lean = -9, c: P3 = [b.x0 + w / 2, 0, 0];
    const yh = (bh / 2) * Math.cos((lean * Math.PI) / 180) + (cushT / 2) * Math.sin((-lean * Math.PI) / 180);
    const zh = (cushT / 2) * Math.cos((lean * Math.PI) / 180) + (bh / 2) * Math.sin((-lean * Math.PI) / 180);
    c[1] = H - yh; c[2] = frameT - 18 + zh;
    const raw = weltedBlock(c[0] - w / 2 + 4, c[1] - bh / 2, c[2] - cushT / 2, w - 8, bh, cushT, look, { r, crown, welts: ['front'], open: true });
    parts.push(...leanBack(raw, c, lean));
    if (b.kind === 'chaise') { const xo = chaise < 0 ? b.x1 - 40 : b.x0 + 40; leg(xo, b.d - 45); if (alone) leg(xo, 45); }
  }
  return parts;
};

// ---------------------------------------------------------------- Zenith

/** stitched seams as chains of fine shallow tufts (a groove), from a to b in a face's (u, v) */
function seam(a: P2, b: P2, step = 8): P2[] {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step));
  return Array.from({ length: n + 1 }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n] as P2);
}

/**
 * Zenith (an English roll-arm sofa). The photos (3-, 2- and 1-seater fronts, mostly in a pink weave read as Pale Pink,
 * and the 3-seater in Velvet Grey) show: low arms that roll outward over a slightly flared outer face, a welt round
 * the whole arm front; a tight back in welted sections (one on the 1-seater, two on the 2- and 3-seater), each biscuit
 * tufted: stitched seams, one across a little above the middle and two or three up and down, tufted where they cross;
 * loose welted seat cushions (1 / 2 / 2) over a plain front rail; short black tapered block legs splayed outward.
 */
const zenith: Design = ({ config, size, look, spec }) => {
  const { w: W, d: D, h: H } = size, parts: Part[] = [];
  const legH = 88, y0 = legH, deck = 0.29 * H, seatTop = spec.seat_h, armTop = 0.75 * H, armW = 140, backT = 190;
  const n = seats(config) === 1 ? 1 : 2, ix = W / 2 - armW + 18;
  // the arms: a front outline (u in from the outer edge) extruded the full depth, its front edge rounded over and welted
  for (const sd of [-1, 1] as const) {
    const X = (u: number) => sd * (W / 2 - u), aw = armW, Rr = 56, rc = armTop - Rr;
    // up the inner edge, over a gently rising top into the roll, round it and tucked under, down the outer face
    const pts: P2[] = [[52, y0], [aw, y0], [aw, armTop - 62], ...arc(aw - 34, armTop - 62, 34, 0, 80, 5).slice(1),
      ...arc(Rr, rc, Rr, 80, 255, 12), [42, rc - Rr - 6]];
    const ring = pts.map(([u, y]) => [X(u), y] as P2), bev = 24;
    parts.push(profiled(ring, 'z', [0, D], look, bev));
    // the welt round the front: up the inner edge, over the roll and down the outer face
    const wi = insetRing(ring, 0.3 * bev), wl: P2[] = [[wi[1][0], y0 + 14], ...wi.slice(2), [wi[0][0], y0 + 14]];
    parts.push(weltLine(wl, D - 0.3 * bev, look, 9));
  }
  // the front rail, plain, a touch behind the seat cushions
  parts.push(block(-ix, y0, backT - 20, 2 * ix, deck - y0, D - backT + 20 - 14, look, { r: 12, crown: 0 }));
  // tight back sections, welted round their fronts, biscuit tufted
  const secs = split(-ix, ix, n, 4), bh = H - y0 - 30;
  for (const [a, b] of secs) {
    const w = b - a, c: P3 = [(a + b) / 2, y0 + 30 + bh / 2, backT / 2];
    const cols = Math.max(3, Math.round(w / 185)), hy = seatTop + 0.52 * (H - seatTop), top = H - 30, lo = seatTop - 30;
    const xsCols = Array.from({ length: cols - 1 }, (_, k) => a + (w * (k + 1)) / cols), cross: P2[] = xsCols.map((x) => [x, hy]);
    const grooves: P2[] = [...xsCols.flatMap((x) => [...seam([x, lo], [x, hy - 14]), ...seam([x, hy + 14], [x, top])]), ...seam([a + 30, hy], [b - 30, hy]).filter(([x]) => xsCols.every((q) => Math.abs(x - q) > 12))];
    parts.push(block(a, y0 + 30, 0, w, bh, backT, look, { r: 34, crown: 9, tufts: [tuftsOn('front', c, cross, 14, 30), tuftsOn('front', c, grooves, 1.6, 14)] }));
    parts.push(weltRing(a, y0 + 30, 0, w, bh, backT, look, { r: 34, crown: 9, at: 'front', open: true }));
    parts.push(...studs(cross.map(([x, y]) => [x, y, backT - 12] as P3), look, 11));
  }
  // loose welted seat cushions
  for (const [a, b] of split(-ix + 2, ix - 2, n, 6)) parts.push(...weltedBlock(a, deck, backT - 8, b - a, seatTop - deck, D - 6 - backT + 8, look, { r: 30, crown: 8 }));
  // black tapered block legs under the arms, splayed outward
  for (const sx of [-1, 1]) for (const z of [62, D - 62]) parts.push(squareLeg(sx * (W / 2 - 72), z, legH + 6, 52, 30, BLACK, sx * 20));
  return parts;
};

// ---------------------------------------------------------------- Verdant

/**
 * Verdant (mid-century modern). The photos (1-seater three-quarters in Velvet Blue and Velvet Grey, the 2- and
 * 3-seater set in Camel PU) show: slim track arms, square-fronted, their inside flaring out in a big curve to a
 * narrow flat top, welted up the inside front edge, over the top and back along the outer top edge; a tight back the
 * full width behind the arms, its shoulders standing clear above them, welted round its front, with one button on
 * the 1-seater and two per cushion on the 2- and 3-seater (two cushions on both); thick welted box seat cushions
 * (1 / 2 / 2) over a slim plain rail; natural wood round tapered legs, strongly splayed, with pale tips.
 */
const verdant: Design = ({ config, size, look, spec }) => {
  const { w: W, d: D, h: H } = size, parts: Part[] = [];
  // at the stated 28 in the photos' proportions need a seat a little under the stated 18 in (the photos look taller)
  const legH = 0.19 * H, y0 = legH, deck = 0.34 * H, seatTop = Math.min(spec.seat_h, 0.55 * H), armTop = 0.75 * H, armW = 132, backT = 185;
  const n = seats(config) === 1 ? 1 : 2, ix = W / 2 - armW + 10;
  // the back: one or two welted cushions across the full width, behind the arms, buttoned
  const bx = W / 2 - 22, by = y0 + 20;
  for (const [a, b] of split(-bx, bx, n, 4)) {
    const w = b - a, h = H - by, c: P3 = [(a + b) / 2, by + h / 2, backT / 2], yb = seatTop + 0.6 * (H - seatTop);
    const pts: P2[] = n === 1 && seats(config) === 1 ? [[c[0], yb]] : [[a + w * 0.36, yb], [a + w * 0.64, yb]];
    parts.push(block(a, by, 0, w, h, backT, look, { r: 38, crown: 10, tufts: [tuftsOn('front', c, pts, 12, 34)] }));
    parts.push(weltRing(a, by, 0, w, h, backT, look, { r: 38, crown: 10, at: 'front', open: true }));
    parts.push(...studs(pts.map(([x, y]) => [x, y, backT - 10] as P3), look, 15));
  }
  // the arms: square outer face, the inside flaring out in a big curve to a narrow top; welted on the front
  for (const sd of [-1, 1] as const) {
    const X = (u: number) => sd * (W / 2 - u), bev = 22;
    const pts: P2[] = [[0, y0], [armW, y0], [armW, armTop - 150], ...arc(armW - 92, armTop - 150, 92, 0, 62, 8).slice(1), [26, armTop], ...arc(26, armTop - 26, 26, 90, 180, 5).slice(1)];
    const ring = pts.map(([u, y]) => [X(u), y] as P2);
    parts.push(profiled(ring, 'z', [0, D], look, bev));
    const wi = insetRing(ring, 0.3 * bev), k = wi.length;
    // up the inside edge and over the top to the outer corner, then back along the outer top edge
    parts.push(weltLine([[wi[1][0], y0 + 14], ...wi.slice(2, k - 2)], D - 0.3 * bev, look, 8));
    const top = wi[k - 4];
    parts.push(welt([[top[0], top[1], D - 20], [top[0], top[1], backT - 10]], look, 8));
  }
  // a slim rail, then thick welted seat cushions
  parts.push(block(-ix, y0, backT - 20, 2 * ix, deck - y0, D - backT + 20 - 12, look, { r: 12, crown: 0 }));
  for (const [a, b] of split(-ix + 2, ix - 2, n, 6)) parts.push(...weltedBlock(a, deck, backT - 6, b - a, seatTop - deck, D - 4 - backT + 6, look, { r: 32, crown: 9 }));
  // round tapered wooden legs, splayed out and forward / back, tipped pale
  for (const sx of [-1, 1]) for (const [z, dz] of [[95, -1], [D - 95, 1]] as const)
    parts.push(...splayLeg([sx * (W / 2 - 96), y0 + 12, z], [sx * (W / 2 - 50), z + dz * 36], 44, 26, '#c79c6c', 'satin', { len: 24, color: '#e6d3b3' }));
  return parts;
};

// ---------------------------------------------------------------- Oasis

/**
 * Oasis (a low modern sectional). The photos (the 4-seat sectional with its chaise on the right in Velvet Blue and
 * Camel Beige, on the left in Berry Wine and Emerald Green, studio three-quarters and room fronts) show: a sofa part
 * with one thick track arm, its top rounded over, and a chaise whose short arm runs only as deep as the sofa; a tight
 * back in two thick cushions (sofa and chaise) meeting in a notch, each flaring out at its outer top corner above the
 * arm; a long crisp bench seat cushion on the sofa and one long cushion the full width of the chaise, no piping, on a
 * plinth band; thin black tapered metal legs, splayed. The lounger is that chaise on its own (no photo).
 */
const oasis: Design = ({ config, size, look, spec }) => {
  const { w: W, d: D, h: H } = size, parts: Part[] = [];
  const legH = 0.155 * H, y0 = legH, deck = 0.305 * H, seatTop = spec.seat_h, armTop = 0.73 * H, armW = 178, backT = 225;
  const side = config.endsWith('_l') ? -1 : 1, alone = config.startsWith('lounger');
  const chW = spec.sizes.lounger_l?.w ?? 813, sofaD = Math.round(0.58 * D);
  // the modules along x: the chaise at its end (arm outside), the sofa part (arm at the other end)
  type Mod = { x0: number; x1: number; d: number; out: 1 | -1; chaise: boolean };
  const mods: Mod[] = [side > 0 ? { x0: W / 2 - chW, x1: W / 2, d: D, out: 1, chaise: true } : { x0: -W / 2, x1: -W / 2 + chW, d: D, out: -1, chaise: true }];
  if (!alone) mods.push(side > 0 ? { x0: -W / 2, x1: W / 2 - chW, d: sofaD, out: -1, chaise: false } : { x0: -W / 2 + chW, x1: W / 2, d: sofaD, out: 1, chaise: false });
  const metal = (top: P3, foot: [number, number]) => parts.push(...splayLeg(top, foot, 26, 13, '#202123', 'metal'));
  for (const m of mods) {
    const o = m.out, xOut = o > 0 ? m.x1 : m.x0, xIn = o > 0 ? m.x0 : m.x1, X = (u: number) => xOut - o * u;   // u in from the outer end
    // the plinth band, then the arm: the sofa's down to the plinth, the chaise's a short one sitting on its cushion
    parts.push(block(m.x0, y0, 0, m.x1 - m.x0, deck - y0, m.d, look, { r: 14, crown: 0 }));
    const ay = m.chaise ? seatTop - 30 : y0;
    parts.push(block(Math.min(X(0), X(armW)), ay, 0, armW, armTop - ay, sofaD, look, { r: m.chaise ? 46 : 50, crown: 5 }));
    // the tight back, from the inner end to over the arm, its outer top corner flaring out
    const ring: P2[] = [[xIn, y0], [X(armW / 2), y0], [X(armW / 2), armTop + 25], [X(armW / 2 - 34), H - 50], [X(armW / 2 - 30), H], [xIn, H]].map(([x, y]) => [x, y] as P2);
    parts.push(...fitLean([profiled(rounded(ring, [0, 0, 60, 34, 44, 46], 6), 'z', [0, backT], look, 48)], -5, H));
    // the seat: a long crisp cushion, on the chaise the full width (it runs in under the short arm)
    const c0 = m.chaise ? m.x0 : Math.min(X(armW), xIn), c1 = m.chaise ? m.x1 : Math.max(X(armW), xIn);
    parts.push(block(c0 + (xIn === c0 ? 3 : 0), deck, backT - 12, c1 - c0 - 3, seatTop - deck, m.d - 5 - backT + 12, look, { r: 24, crown: 6 }));
    // legs: front and back at the outer end, front at the inner end (and at the back too on the lounger)
    const fo = X(60), fi = xIn + o * 60, sp = 30;
    metal([fo, y0 + 10, m.d - 70], [X(32), m.d - 70 + sp]);
    metal([fo, y0 + 10, 70], [X(32), 70 - sp]);
    metal([fi, y0 + 10, m.d - 70], [fi, m.d - 70 + sp]);
    if (alone) metal([fi, y0 + 10, 70], [fi, 70 - sp]);
  }
  return parts;
};

export const CLASSIC_DESIGNS: Partial<Record<SofaSpec['id'], Design>> = { regal, zenith, verdant, royal_chester: royalChester, oasis };
