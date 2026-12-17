// The upholsterer's kit every HomeLane sofa design is built from: soft blocks that crown like filled foam, bolsters,
// piping, buttons, and the legs each range stands on. Millimetres; x centred, y up from the floor, z from the back
// (the wall) toward the room. Each helper returns parts; a design lays them out to its drawing.
import { cushion, extrude, lathe, sphere, tube, type FabricKind, type Part, type PartFinish } from '../../ir.js';

export interface Look {
  fabric: string; kind: FabricKind;
  /** legs and any exposed frame */
  leg: string; legFinish: PartFinish;
  /** solid wood legs: drawn with the wood's grain */
  legWood?: boolean;
}
/** a leg's surface: its colour and finish, and the grain when it is solid wood */
export const legSurface = (look: Pick<Look, 'leg' | 'legFinish' | 'legWood'>) => ({ color: look.leg, finish: look.legFinish, ...(look.legWood ? { fabric: 'wood' as const } : {}) });

/** a darker or lighter version of a colour, for seams, piping shadow and the underside */
export function shade(hex: string, k: number): string {
  const h = hex.replace('#', ''), c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k >= 1 ? v + (255 - v) * (k - 1) : v * k)));
  return '#' + c.map((v) => f(v).toString(16).padStart(2, '0')).join('');
}

/** an upholstered block from its min corner: soft edges (`r`), a middle that swells (`crown`), optionally turned */
export function block(x0: number, y0: number, z0: number, w: number, h: number, d: number, look: Look,
  o: { r?: number; crown?: number; rot?: [number, number, number]; tufts?: Part['tufts']; color?: string } = {}): Part {
  const r = o.r ?? Math.min(w, h, d) * 0.28;
  return cushion([w, h, d], [x0 + w / 2, y0 + h / 2, z0 + d / 2], {
    radius: r, crown: o.crown ?? Math.min(w, h, d) * 0.06, rot: o.rot, tufts: o.tufts,
    color: o.color ?? look.fabric, finish: 'fabric', fabric: look.kind,
  });
}

/** a round bolster lying along x, its ends domed */
export function bolster(cx: number, cy: number, cz: number, length: number, dia: number, look: Look, color?: string): Part {
  const r = dia / 2, n = 8, out: [number, number][] = [];
  // the outline turned round the bolster's axis: a dome, the barrel, a dome
  for (let i = 0; i <= n; i++) { const a = (i / n) * (Math.PI / 2); out.push([r * Math.sin(a), r * (1 - Math.cos(a)) * 0.55]); }
  for (let i = n; i >= 0; i--) { const a = (i / n) * (Math.PI / 2); out.push([r * Math.sin(a), length - r * (1 - Math.cos(a)) * 0.55]); }
  const p = lathe(out, [0, 0, 0], { color: color ?? look.fabric, finish: 'fabric', fabric: look.kind });
  // stood on its end, then laid along x
  return { ...p, at: [cx, cy, cz], rot: [0, 0, 90] };
}

/** a welt of piping along an edge (a line of points), in the fabric or a darker tone of it */
export function piping(points: [number, number, number][], look: Look, dia = 9, color?: string): Part {
  return tube(points, dia, { color: color ?? shade(look.fabric, 0.82), finish: 'fabric', fabric: look.kind });
}

/** covered buttons, sitting in tufts */
export function buttons(points: [number, number, number][], look: Look, dia = 18): Part[] {
  return points.map((q) => sphere(dia, q, { color: shade(look.fabric, 0.7), finish: 'fabric', fabric: look.kind }));
}

/** a slim tapered leg, splayed outward (degrees off vertical toward x and z) */
export function taperedLeg(x: number, z: number, h: number, top: number, foot: number, look: Look, splay: [number, number] = [0, 0]): Part {
  const out: [number, number][] = [[0, 0], [foot / 2, 0], [top / 2, h], [0, h]];
  const p = lathe(out, [0, 0, 0], legSurface(look));
  // tilt about the leg's middle, then set it so its top meets the frame at (x, h, z)
  const ax = (splay[1] * Math.PI) / 180, az = (splay[0] * Math.PI) / 180;
  return { ...p, at: [x + Math.sin(az) * (h / 2), h / 2, z + Math.sin(ax) * (h / 2)], rot: [-splay[1], 0, splay[0]] };
}

/** a short turned wooden foot (bun or tapered cone) */
export function turnedFoot(x: number, z: number, h: number, dia: number, look: Look, style: 'bun' | 'cone' = 'cone'): Part {
  const r = dia / 2;
  const out: [number, number][] = style === 'bun'
    ? [[0, 0], [r * 0.7, 0], [r, h * 0.35], [r * 0.95, h * 0.7], [r * 0.6, h * 0.9], [r * 0.65, h], [0, h]]
    : [[0, 0], [r * 0.55, 0], [r * 0.62, h * 0.12], [r, h * 0.92], [r * 1.05, h], [0, h]];
  return lathe(out, [x, 0, z], legSurface(look));
}

/** a slim angled metal leg: a flat bar from the frame down and out to a small foot (the new range's mild steel legs) */
export function bladeLeg(x: number, z: number, h: number, side: 1 | -1, look: Look, front: boolean): Part {
  const out = side * h * 0.22, back = front ? h * 0.08 : -h * 0.08;
  return tube([[x, h, z], [x + out * 0.35, h * 0.55, z + back * 0.4], [x + out, 12, z + back]], 24, { color: look.leg, finish: look.legFinish });
}

/** n equal widths across a span, with a seam gap between them */
export function split(x0: number, x1: number, n: number, gap = 6): [number, number][] {
  const w = (x1 - x0 - gap * (n - 1)) / n;
  return Array.from({ length: n }, (_, i) => [x0 + i * (w + gap), x0 + i * (w + gap) + w] as [number, number]);
}

/** diamond tufting points across a face: rows x cols, every other row offset half a step */
export function diamond(cx: number, cy: number, w: number, h: number, rows: number, cols: number): [number, number][] {
  const out: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? 0.5 : 0, n = r % 2 ? cols - 1 : cols;
    for (let c = 0; c < n; c++) out.push([cx - w / 2 + ((c + 0.5 + off) / cols) * w, cy - h / 2 + ((r + 0.5) / rows) * h]);
  }
  return out;
}

/** a polygon with its corners rounded over arcs (per-corner radius, mm), as a closed outline */
export function rounded(points: [number, number][], radius: number | number[], seg = 6): [number, number][] {
  const n = points.length, out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p = points[(i - 1 + n) % n], q = points[i], s2 = points[(i + 1) % n], r = Array.isArray(radius) ? radius[i] ?? 0 : radius;
    if (!r) { out.push(q); continue; }
    const a = [p[0] - q[0], p[1] - q[1]], b = [s2[0] - q[0], s2[1] - q[1]], la = Math.hypot(a[0], a[1]), lb = Math.hypot(b[0], b[1]);
    const ua = [a[0] / la, a[1] / la], ub = [b[0] / lb, b[1] / lb], ang = Math.acos(Math.max(-1, Math.min(1, ua[0] * ub[0] + ua[1] * ub[1])));
    const t = Math.min(r / Math.tan(ang / 2), la / 2, lb / 2), p0 = [q[0] + ua[0] * t, q[1] + ua[1] * t], p1 = [q[0] + ub[0] * t, q[1] + ub[1] * t];
    // a quadratic curve through the corner stands in for the arc (tangent at both ends)
    for (let k = 0; k <= seg; k++) { const u = k / seg, m = 1 - u; out.push([m * m * p0[0] + 2 * m * u * q[0] + u * u * p1[0], m * m * p0[1] + 2 * m * u * q[1] + u * u * p1[1]]); }
  }
  return out;
}

/** an upholstered shape cut to an outline and rounded over: `axis` x for a side profile (u = toward the room, v = up),
 *  z for a front profile (u = x, v = up). Points are absolute (z or x, y) in mm; the part is boxed exactly round them.
 *  `soft` puffs it as filled upholstery does: `crown` swells its long faces in the middle of their run (the outline is
 *  their fullest, pinched toward both seams), `puff` domes its two cut faces out from their rim (a pillow's front). */
export function profiled(outline: [number, number][], axis: 'x' | 'z', across: [number, number], look: Look, bevel = 35, color?: string,
  soft: { crown?: number; puff?: number } = {}): Part {
  const us = outline.map((p) => p[0]), vs = outline.map((p) => p[1]);
  const u0 = Math.min(...us), u1 = Math.max(...us), v0 = Math.min(...vs), v1 = Math.max(...vs), cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
  const ring = outline.map(([u, v]) => [u - cu, v - cv] as [number, number]), t = across[1] - across[0], ca = (across[0] + across[1]) / 2;
  const opts = { axis, bevel: Math.min(bevel, t / 2 - 1), color: color ?? look.fabric, finish: 'fabric' as const, fabric: look.kind, ...(soft.crown ? { crown: soft.crown } : {}), ...(soft.puff ? { puff: soft.puff } : {}) };
  return axis === 'x'
    ? extrude({ outer: ring }, [t, v1 - v0, u1 - u0], [ca, cv, cu], opts)
    : extrude({ outer: ring }, [u1 - u0, v1 - v0, t], [cu, cv, ca], opts);
}
