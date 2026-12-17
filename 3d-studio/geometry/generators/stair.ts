// A staircase, as a prop for the design canvas (PD, 2 Nov 2026: "add a staircase as a prop so that we can do two-level
// floor plans seamlessly, along with cutouts on the above floor"). Architecture, not stock: no cut list, no price. It
// is laid out from the floor-to-floor height (risers no higher than the code allows, as many as that takes, a landing
// when one flight would have too many), and it says what the floor above needs cut out of it: the slab is kept only
// where there is headroom over the steps, and the edges of the opening take a guard rail, except where you step off.
//
// Shapes (PD's choice): straight, L with a quarter landing, U (dog-leg) with a half landing. Local frame as every
// model: x centred, z from the back (0, against the wall) to the front, y up from the floor. You stand in front of it
// and climb to your right (turn 'right') or left; the first flight runs along the wall.

import { boxFrom, measure, type Part } from '../ir.js';
import { choice, n, num, s, type GeneratorDef } from './types.js';

export const STAIR_KEY = 'stair.prop@1';
export type StairShape = 'straight' | 'L' | 'U';

/**
 * The numbers a home staircase is laid out by. Residential stairs in India per NBC 2016 Part 4 as secondary sources
 * give them (studiomatrx.org staircase guide; infralens.in rules of thumb), none read from the code text itself, so
 * each is assumed until checked against it; where they differ the stricter is taken.
 */
export const STAIR_SPEC = {
  /** a riser no higher than this (NBC 2016 Part 4, residential, per both sources) */
  riserMaxMm: 190,
  /** a tread (going) no shallower than this */
  treadMinMm: 250,
  /** clear width in a home of its own (900 mm; 1200 for G+3 and taller, not a home's own stair) */
  widthMinMm: 900,
  /** clear headroom over the nosings: 2100 (studiomatrx) or 2200 (infralens); the stricter */
  headroomMm: 2200,
  /** risers in one flight before a landing: 12 (studiomatrx only; unconfirmed) */
  risersPerFlightMax: 12,
  /** the floor above's slab, assumed */
  slabMm: 150,
  /** guard rail round the opening, and the handrail over the nosings */
  guardMm: 1000, handrailMm: 900,
  /** the gap between a dog-leg's two flights */
  wellMm: 100,
} as const;

export interface StairRect { x0: number; z0: number; x1: number; z1: number }
export interface StairStep extends StairRect { y: number; landing?: boolean; /** the way a tread is climbed: along x or z */ dir?: 'x' | 'z' }
export interface StairEdge { a: [number, number]; b: [number, number]; kind: 'wall' | 'open' | 'arrive' }
export interface StairPlan {
  shape: StairShape; turn: 'left' | 'right';
  floor_mm: number; width_mm: number; tread_mm: number;
  risers: number; riser_mm: number; flights: number[];
  /** its footprint, mm: x across the wall, z out from it */
  w_mm: number; d_mm: number;
  /** every tread and landing, its top at y; x centred, z from the back */
  steps: StairStep[];
  /** what the floor above has cut out of it (the slab kept only where there is headroom over the steps) */
  cutout: StairRect[];
  /** the cutout's edges: against the wall, open (a guard rail on the floor above), or where you step off */
  edges: StairEdge[];
  /** its balustrade: a glass panel standing on each open side of a step, from the step's top up the handrail height,
   *  along x0,z0 to x1,z1 (a tread's sides along the way it is climbed, never across a riser; a landing's where nothing is
   *  beside it; never the wall at the back) */
  rails: StairRail[];
  /** what doesn't hold, in words (a riser too high for the floor given, a tread too shallow ...) */
  problems: string[];
}
export interface StairRail { x0: number; z0: number; x1: number; z1: number; y: number }

/** The staircase laid out for a floor-to-floor height. */
export function stairPlan(o: { shape: StairShape; floor_mm: number; width_mm?: number; tread_mm?: number; turn?: 'left' | 'right' }): StairPlan {
  const S = STAIR_SPEC, H = o.floor_mm, W = o.width_mm ?? S.widthMinMm, T = o.tread_mm ?? S.treadMinMm, turn = o.turn ?? 'right';
  const n = Math.max(2, Math.ceil(H / S.riserMaxMm - 1e-9)), r = H / n;
  // one flight when it fits the most a flight takes; else two, the first the longer (the landing halfway)
  const one = o.shape === 'straight' && n <= S.risersPerFlightMax;
  const a = one ? n : Math.ceil(n / 2), b = n - a;
  const steps: StairStep[] = [];
  let X = 0, Z = 0, arrive: [[number, number], [number, number]];
  const tread = (x0: number, z0: number, x1: number, z1: number, i: number, dir: 'x' | 'z' = 'x') => steps.push({ x0, z0, x1, z1, y: i * r, dir });
  // the first flight along the wall, treads 1..a-1, its top tread at (a-1)r
  for (let i = 1; i < a; i++) tread((i - 1) * T, 0, i * T, W, i);
  const L0 = (a - 1) * T;
  if (one) { X = L0; Z = W; arrive = [[X, 0], [X, W]]; }
  else if (o.shape === 'straight') {
    steps.push({ x0: L0, z0: 0, x1: L0 + W, z1: W, y: a * r, landing: true });
    for (let j = 1; j < b; j++) tread(L0 + W + (j - 1) * T, 0, L0 + W + j * T, W, a + j);
    X = L0 + W + (b - 1) * T; Z = W; arrive = [[X, 0], [X, W]];
  } else if (o.shape === 'L') {
    // a quarter landing at the end of the wall, the second flight coming out from the wall
    steps.push({ x0: L0, z0: 0, x1: L0 + W, z1: W, y: a * r, landing: true });
    for (let j = 1; j < b; j++) tread(L0, W + (j - 1) * T, L0 + W, W + j * T, a + j, 'z');
    X = L0 + W; Z = W + (b - 1) * T; arrive = [[L0, Z], [X, Z]];
  } else {
    // U: a half landing across both flights, the second coming back beside the first, a well between them
    const G = S.wellMm, z2 = W + G;
    Z = 2 * W + G;
    steps.push({ x0: L0, z0: 0, x1: L0 + W, z1: Z, y: a * r, landing: true });
    for (let j = 1; j < b; j++) tread(L0 - j * T, z2, L0 - (j - 1) * T, Z, a + j);
    X = L0 + W;
    const xa = L0 - (b - 1) * T;
    arrive = [[xa, z2], [xa, Z]];
  }
  // the floor above keeps its slab only where you have headroom over the steps under it: over the first treads
  const keepTop = H - S.slabMm - S.headroomMm, k = Math.max(0, Math.floor(keepTop / r + 1e-9)), keepX = Math.min(k, a - 1) * T;
  const cutout: StairRect[] = [{ x0: keepX, z0: 0, x1: o.shape === 'straight' ? X : X, z1: W }];
  if (o.shape === 'L') cutout.push({ x0: L0, z0: W, x1: X, z1: Z });
  if (o.shape === 'U') cutout.push({ x0: Math.min(arrive[0][0], keepX), z0: W, x1: X, z1: Z });

  // mirrored for a stair that climbs to the left, then centred on x
  const mx = (x: number) => (turn === 'left' ? X - x : x) - X / 2;
  const rect = <R extends StairRect>(q: R): R => ({ ...q, x0: Math.min(mx(q.x0), mx(q.x1)), x1: Math.max(mx(q.x0), mx(q.x1)) });
  const arriveM: [[number, number], [number, number]] = [[mx(arrive[0][0]), arrive[0][1]], [mx(arrive[1][0]), arrive[1][1]]];
  const cut = cutout.map(rect);
  const problems: string[] = [];
  if (W < S.widthMinMm) problems.push(`${W} mm wide is under the ${S.widthMinMm} mm a home's stair takes.`);
  if (T < S.treadMinMm) problems.push(`A ${T} mm tread is under the ${S.treadMinMm} mm a step takes.`);
  if (one && n > S.risersPerFlightMax) problems.push(`${n} risers in one flight is over the ${S.risersPerFlightMax} a flight takes.`);
  if (!one && Math.max(a, b) > S.risersPerFlightMax) problems.push(`Its flights of ${a} and ${b} risers are over the ${S.risersPerFlightMax} a flight takes: this floor height wants a stair with more landings.`);
  const stepsM = steps.map(rect);
  return {
    shape: o.shape, turn, floor_mm: H, width_mm: W, tread_mm: T, risers: n, riser_mm: Math.round(r * 10) / 10, flights: one ? [n] : [a, b],
    w_mm: Math.round(X), d_mm: Math.round(Z), steps: stepsM, cutout: cut, edges: edgesOf(cut, arriveM), rails: railsOf(stepsM), problems,
  };
}

/** The balustrade on a stair's open sides, in 50 mm samples of each side: where nothing is beside it. */
function railsOf(steps: StairStep[]): StairRail[] {
  const covered = (x: number, z: number) => steps.some((t) => x > t.x0 && x < t.x1 && z > t.z0 && z < t.z1);
  const out: StairRail[] = [];
  const side = (st: StairStep, x0: number, z0: number, x1: number, z1: number, ox: number, oz: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0), k = Math.max(1, Math.round(len / 50));
    let run: [number, number] | null = null;
    const flush = () => { if (run) out.push({ x0: x0 + (x1 - x0) * run[0], z0: z0 + (z1 - z0) * run[0], x1: x0 + (x1 - x0) * run[1], z1: z0 + (z1 - z0) * run[1], y: st.y }); run = null; };
    for (let i = 0; i < k; i++) {
      const t0 = i / k, t1 = (i + 1) / k, tm = (t0 + t1) / 2;
      if (covered(x0 + (x1 - x0) * tm + ox, z0 + (z1 - z0) * tm + oz)) { flush(); continue; }
      if (run) run[1] = t1; else run = [t0, t1];
    }
    flush();
  };
  for (const st of steps) {
    const along = (a: 'x' | 'z') => st.landing || st.dir === a;
    if (along('x')) { if (st.z0 > 1) side(st, st.x0, st.z0, st.x1, st.z0, 0, -30); side(st, st.x0, st.z1, st.x1, st.z1, 0, 30); }
    if (along('z')) { side(st, st.x0, st.z0, st.x0, st.z1, -30, 0); side(st, st.x1, st.z0, st.x1, st.z1, 30, 0); }
  }
  return out;
}

/** The outline of the cutout (rectangles that touch), each edge told: against the wall at the back, where you step
 *  off, or open (a guard rail on the floor above). */
function edgesOf(rects: StairRect[], arrive: [[number, number], [number, number]]): StairEdge[] {
  // split at where you step off too, so an open stretch beside it (a dog-leg's well) is told apart
  const xs = [...new Set([...rects.flatMap((q) => [q.x0, q.x1]), arrive[0][0], arrive[1][0]])].sort((p, q) => p - q), zs = [...new Set([...rects.flatMap((q) => [q.z0, q.z1]), arrive[0][1], arrive[1][1]])].sort((p, q) => p - q);
  const inside = (x: number, z: number) => rects.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1);
  const segs: StairEdge[] = [];
  const onArrive = (a: [number, number], b: [number, number]) => {
    const [[p, q], [u, v]] = arrive, cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2;
    return Math.abs((u - p) * (cz - q) - (v - q) * (cx - p)) < 1 && cx >= Math.min(p, u) - 1 && cx <= Math.max(p, u) + 1 && cz >= Math.min(q, v) - 1 && cz <= Math.max(q, v) + 1;
  };
  const push = (a: [number, number], b: [number, number]) => segs.push({ a, b, kind: Math.abs(a[1]) < 1 && Math.abs(b[1]) < 1 ? 'wall' : onArrive(a, b) ? 'arrive' : 'open' });
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
    if (!inside(cx, cz)) continue;
    if (!inside(xs[i] - 1, cz)) push([xs[i], zs[j]], [xs[i], zs[j + 1]]);
    if (!inside(xs[i + 1] + 1, cz)) push([xs[i + 1], zs[j]], [xs[i + 1], zs[j + 1]]);
    if (!inside(cx, zs[j] - 1)) push([xs[i], zs[j]], [xs[i + 1], zs[j]]);
    if (!inside(cx, zs[j + 1] + 1)) push([xs[i], zs[j + 1]], [xs[i + 1], zs[j + 1]]);
  }
  // collinear pieces of one kind joined
  const out: StairEdge[] = [];
  for (const e of segs) {
    const m = out.find((o) => o.kind === e.kind && ((o.a[0] === o.b[0] && e.a[0] === e.b[0] && o.a[0] === e.a[0]) || (o.a[1] === o.b[1] && e.a[1] === e.b[1] && o.a[1] === e.a[1]))
      && (eq(o.b, e.a) || eq(o.a, e.b)));
    if (!m) { out.push({ ...e }); continue; }
    if (eq(m.b, e.a)) m.b = e.b; else m.a = e.a;
  }
  return out;
}
const eq = (p: [number, number], q: [number, number]) => Math.abs(p[0] - q[0]) < 0.5 && Math.abs(p[1] - q[1]) < 0.5;

/** The plan at every floor-to-floor height a home's stair is made for, for the canvas to fit its floors. */
export const STAIR_FLOORS_MM = Array.from({ length: 19 }, (_, i) => 2700 + i * 50);
export function stairVariants(o: { shape: StairShape; width_mm?: number; tread_mm?: number; turn?: 'left' | 'right' }): StairPlan[] {
  return STAIR_FLOORS_MM.map((floor_mm) => stairPlan({ ...o, floor_mm }));
}

const STONE = '#b9a58c', NOSE = '#a28d72', GLASS = '#bcd4d8', STEEL = '#c9ccd1';

export const stairProp: GeneratorDef = {
  key: STAIR_KEY,
  label: 'Staircase (prop)',
  kinds: ['fixed'],
  description: 'A staircase for a home on two floors: straight, L with a quarter landing or U (dog-leg) with a half landing, laid out from the floor-to-floor height (risers to 190 mm, treads from 250 mm, a landing past 12 risers). It says what the floor above has cut out over it. Architecture shown on the design canvas, not quoted or manufactured.',
  params: [
    choice('shape', 'Shape', 'U', [['straight', 'Straight'], ['L', 'L, quarter landing'], ['U', 'U (dog-leg), half landing']]),
    num('floor_mm', 'Floor to floor', 3000, 2700, 3600, 50),
    num('width_mm', 'Width', 900, 900, 1200, 50),
    num('tread_mm', 'Tread', 250, 250, 300, 10),
    choice('turn', 'Climbs to the', 'right', [['right', 'Right'], ['left', 'Left']]),
  ],
  slots: [],
  mountFor: () => 'floor',
  build(ctx) {
    const plan = stairPlan({ shape: s(ctx.params.shape, 'U') as StairShape, floor_mm: n(ctx.params.floor_mm, 3000), width_mm: n(ctx.params.width_mm, 900), tread_mm: n(ctx.params.tread_mm, 250), turn: s(ctx.params.turn, 'right') as 'left' | 'right' });
    const parts: Part[] = [];
    // solid steps (a masonry stair finished in stone), each with a darker nosing
    for (const st of plan.steps) {
      parts.push(boxFrom(st.x0, 0, st.z0, st.x1 - st.x0, st.y, st.z1 - st.z0, { color: STONE, finish: 'satin' }));
      if (!st.landing) parts.push(boxFrom(st.x0, st.y - 20, st.z1 - 20, st.x1 - st.x0, 20, 20, { color: NOSE, finish: 'satin' }));
    }
    // the glass balustrade on its open sides, a steel rail on top at the handrail height
    for (const q of plan.rails) {
      const alongX = Math.abs(q.z1 - q.z0) < 1, l = alongX ? q.x1 - q.x0 : q.z1 - q.z0, x = Math.min(q.x0, q.x1), z = Math.min(q.z0, q.z1);
      parts.push(boxFrom(alongX ? x : x - 6, q.y, alongX ? z - 6 : z, alongX ? Math.abs(l) : 12, STAIR_SPEC.handrailMm, alongX ? 12 : Math.abs(l), { color: GLASS, finish: 'glass', opacity: 0.35 }));
      parts.push(boxFrom(alongX ? x : x - 20, q.y + STAIR_SPEC.handrailMm, alongX ? z - 20 : z, alongX ? Math.abs(l) : 40, 40, alongX ? 40 : Math.abs(l), { color: STEEL, finish: 'metal' }));
    }
    return {
      parts, bounds: measure(parts),
      metrics: { units: 1, risers: plan.risers, riser_mm: plan.riser_mm, tread_mm: plan.tread_mm, flights: plan.flights.length, cutout_sqft: Math.round(plan.cutout.reduce((acc, q) => acc + (q.x1 - q.x0) * (q.z1 - q.z0), 0) / 92903) },
      notes: [
        `${plan.shape === 'U' ? 'U (dog-leg)' : plan.shape === 'L' ? 'L' : 'Straight'} staircase for ${plan.floor_mm} mm floor to floor: ${plan.risers} risers of ${plan.riser_mm} mm in ${plan.flights.join(' + ')}, ${plan.tread_mm} mm treads, ${plan.w_mm} x ${plan.d_mm} mm on plan.`,
        `The floor above has ${plan.cutout.length > 1 ? `${plan.cutout.length} parts` : 'one part'} cut out over it, ${plan.edges.filter((e) => e.kind === 'open').length} open edges taking a ${STAIR_SPEC.guardMm} mm guard rail.`,
        ...plan.problems,
        'A staircase prop: shown on the design canvas, not quoted or manufactured. Its numbers are NBC 2016 Part 4 as secondary sources give them, assumed until checked.',
      ],
    };
  },
};
