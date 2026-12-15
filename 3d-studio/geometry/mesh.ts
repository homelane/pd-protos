// Meshes for every part shape, shared by the 3D view (web) and the GLB export (server), so a shape is the same in
// SKU Creator, its card pictures and SpaceCraft. Metres, in the part's own frame (centred on its `at`), turned by its
// `rot`. UVs are in metres along the surface, so a tiling texture (a fabric's weave) keeps its true scale.
//
// Shapes: box (sharp, or soft-cornered with `radius`), cushion (soft corners, faces that swell by `crown`, button
// tufting pressed in), cylinder (tapering with `top`), sphere, extrude (a board cut to an outline, edges rounded by
// `bevel`), lathe (an outline turned round the vertical axis), tube (round a smooth centre line).
import { ShapeUtils, Vector2 } from 'three';
import { rotatePoint, type Part, type Profile, type Tufting } from './ir.js';

export interface MeshData { pos: number[]; nor: number[]; uv: number[]; idx: number[] }

type V3 = [number, number, number];
const norm = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

class Builder {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; idx: number[] = [];
  v(p: V3, n: V3, u = 0, w = 0): number { this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(u, w); return this.pos.length / 3 - 1; }
  P(i: number): V3 { return [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]]; }
  N(i: number): V3 { return [this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2]]; }
  /** a triangle wound to face the way its vertex normals point */
  tri(a: number, b: number, c: number) {
    const g = cross(sub3(this.P(b), this.P(a)), sub3(this.P(c), this.P(a)));
    const n = this.N(a).map((x, k) => x + this.N(b)[k] + this.N(c)[k]) as V3;
    if (Math.hypot(...g) < 1e-14) return;
    if (dot(g, n) >= 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }
  quad(a: number, b: number, c: number, d: number) { this.tri(a, b, c); this.tri(a, c, d); }
  done(): MeshData { return { pos: this.pos, nor: this.nor, uv: this.uv, idx: this.idx }; }
}

// ---------------------------------------------------------------- boxes and cushions

function boxMesh(sx: number, sy: number, sz: number): MeshData {
  const b = new Builder(), h: V3 = [sx / 2, sy / 2, sz / 2];
  for (const [axis, sign] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) {
    const [u, w] = [0, 1, 2].filter((i) => i !== axis), n: V3 = [0, 0, 0]; n[axis] = sign;
    const ids = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sw]) => {
      const p: V3 = [0, 0, 0]; p[axis] = sign * h[axis]; p[u] = su * h[u]; p[w] = sw * h[w];
      return b.v(p, n, p[u], p[w]);
    });
    b.quad(ids[0], ids[1], ids[2], ids[3]);
  }
  return b.done();
}

const FACE: Record<Tufting['face'], [number, 1 | -1]> = { right: [0, 1], left: [0, -1], top: [1, 1], bottom: [1, -1], front: [2, 1], back: [2, -1] };

/**
 * A box with rounded edges and corners: each face is a grid whose outer band (radius wide) is pushed onto a
 * quarter-round round the inner box. A cushion's faces are subdivided and swell `crown` in the middle (fullest at the
 * centre, flat where they meet the rounded edge), with tufting dimples pressed into a face.
 */
function softBoxMesh(size: V3, radius: number, opts: { seg?: number; crown?: number; tufts?: Tufting[] } = {}): MeshData {
  const b = new Builder(), seg = opts.seg ?? 4;
  // the swell reaches the stated size: the faces sit `crown` in, and their middles come out to it
  const crown = Math.min((opts.crown ?? 0) / 1000, ...size.map((v) => v / 4));
  const half = size.map((v) => v / 2 - crown) as V3, r = Math.min(radius, ...half.map((x) => x - 1e-4));
  const inner = half.map((x) => x - r) as V3;
  const tufts = (opts.tufts ?? []).map((t) => ({ ...t, sigma: t.radius / 2000, depth: t.depth / 1000, at: t.at.map(([p, q]) => [p / 1000, q / 1000]) }));
  const soft = crown > 0 || tufts.length > 0;
  // a swelling face needs points across it, an even number of steps so one lands in the middle; fine steps only where a
  // face is tufted. A crowned face is smooth with up to a dozen across, as many as its swell shows: a step for every
  // 90 mm of face and every 1.2 mm of crown, whichever is fewer (a box swelling 2 mm over 1.5 m needs only its middle)
  const tuftStep = tufts.length ? Math.max(0.008, Math.min(...tufts.map((t) => t.sigma)) * 1.1) : 0;
  const crownSteps = Math.max(1, Math.ceil((crown * 1000) / 1.2));
  const coords = (a: number, inn: number, fine: boolean) => {
    const pts: number[] = [];
    const n = !soft ? 1 : fine ? 2 * Math.max(2, Math.min(24, Math.ceil(inn / tuftStep))) : 2 * Math.max(1, Math.min(6, Math.ceil(inn / 0.09), crownSteps));
    for (let k = 0; k <= seg; k++) pts.push(-a + (r * k) / seg);
    for (let k = 1; k < n; k++) pts.push(-inn + (2 * inn * k) / n);
    for (let k = seg; k >= 0; k--) pts.push(a - (r * k) / seg);
    return pts.filter((v, i) => i === 0 || v > pts[i - 1] + 1e-7);
  };
  // the swell: (1 - s^2)^2 across the flat part of a face, so it meets the rounded edge flat
  const w = (s: number) => (Math.abs(s) < 1 ? (1 - s * s) ** 2 : 0), dw = (s: number) => (Math.abs(s) < 1 ? -4 * s * (1 - s * s) : 0);
  for (const [axis, sign] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const) {
    const [u, v] = [0, 1, 2].filter((i) => i !== axis);
    const mine = tufts.filter((t) => FACE[t.face][0] === axis && FACE[t.face][1] === sign);
    const cu = coords(half[u], inner[u], mine.length > 0), cv = coords(half[v], inner[v], mine.length > 0), nv = cv.length, base = b.pos.length / 3;
    const U: V3 = [0, 0, 0], Vv: V3 = [0, 0, 0], F: V3 = [0, 0, 0]; U[u] = 1; Vv[v] = 1; F[axis] = sign;
    for (const a of cu) for (const c2 of cv) {
      const p: V3 = [0, 0, 0]; p[axis] = sign * half[axis]; p[u] = a; p[v] = c2;
      const c = p.map((x, i) => Math.max(-inner[i], Math.min(inner[i], x))) as V3;
      let d = sub3(p, c); const len = Math.hypot(...d);
      d = len > 1e-9 ? [d[0] / len, d[1] / len, d[2] / len] : F;
      let s3: V3 = [c[0] + d[0] * r, c[1] + d[1] * r, c[2] + d[2] * r], n3 = d;
      if (soft && Math.abs(a) <= inner[u] + 1e-9 && Math.abs(c2) <= inner[v] + 1e-9) {
        const su = inner[u] > 0 ? a / inner[u] : 0, sv = inner[v] > 0 ? c2 / inner[v] : 0;
        let hgt = crown * w(su) * w(sv);
        let ha = inner[u] > 0 ? (crown * dw(su) * w(sv)) / inner[u] : 0, hb = inner[v] > 0 ? (crown * w(su) * dw(sv)) / inner[v] : 0;
        const fade = w(su * 0.92) ** 0.25 * w(sv * 0.92) ** 0.25;   // dimples ease out before the rounded edge
        for (const t of mine) for (const [pu, pv] of t.at) {
          const du = a - pu, dv = c2 - pv, e = Math.exp(-(du * du + dv * dv) / (2 * t.sigma * t.sigma)) * fade;
          hgt -= t.depth * e; ha += (t.depth * e * du) / (t.sigma * t.sigma); hb += (t.depth * e * dv) / (t.sigma * t.sigma);
        }
        s3 = [s3[0] + F[0] * hgt, s3[1] + F[1] * hgt, s3[2] + F[2] * hgt];
        n3 = norm([F[0] - ha * U[0] - hb * Vv[0], F[1] - ha * U[1] - hb * Vv[1], F[2] - ha * U[2] - hb * Vv[2]]);
      }
      b.v(s3, n3, a, c2);
    }
    for (let i = 0; i + 1 < cu.length; i++) for (let j = 0; j + 1 < nv; j++) {
      const a0 = base + i * nv + j, a1 = a0 + nv;
      b.quad(a0, a1, a1 + 1, a0 + 1);
    }
  }
  return b.done();
}

// ---------------------------------------------------------------- round shapes

function cylinderMesh(dia: number, len: number, axis: 'x' | 'y' | 'z', topDia = dia, seg = 32): MeshData {
  const b = new Builder(), r = dia / 2, rt = topDia / 2, h = len / 2, slope = (r - rt) / len;
  const turn = (p: V3): V3 => (axis === 'x' ? [p[1], -p[0], p[2]] : axis === 'z' ? [p[0], p[2], -p[1]] : p);
  const ring: number[][] = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 1 / Math.hypot(1, slope), n = turn([c * k, slope * k, s * k]);
    ring.push([b.v(turn([c * r, -h, s * r]), n, a * r, 0), b.v(turn([c * rt, h, s * rt]), n, a * rt, len)]);
  }
  for (let i = 0; i < seg; i++) b.quad(ring[i][0], ring[i + 1][0], ring[i + 1][1], ring[i][1]);
  for (const [cy, ny, rr] of [[h, 1, rt], [-h, -1, r]] as const) {
    if (rr <= 1e-6) continue;
    const n = turn([0, ny, 0]), centre = b.v(turn([0, cy, 0]), n, 0, 0);
    const pts = [];
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; pts.push(b.v(turn([Math.cos(a) * rr, cy, Math.sin(a) * rr]), n, Math.cos(a) * rr, Math.sin(a) * rr)); }
    for (let i = 0; i < seg; i++) b.tri(centre, pts[i], pts[i + 1]);
  }
  return b.done();
}

function sphereMesh(dia: number, seg = 28, rings = 18): MeshData {
  const b = new Builder(), r = dia / 2, grid: number[][] = [];
  for (let j = 0; j <= rings; j++) {
    const v = (j / rings) * Math.PI, y = Math.cos(v), sr = Math.sin(v), row: number[] = [];
    for (let i = 0; i <= seg; i++) { const u = (i / seg) * Math.PI * 2, x = Math.cos(u) * sr, z = Math.sin(u) * sr; row.push(b.v([x * r, y * r, z * r], [x, y, z], u * r, v * r)); }
    grid.push(row);
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) b.quad(grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]);
  return b.done();
}

/** An outline [radius, height] (metres, from the bottom up, centred on the part) turned round the vertical axis. */
function latheMesh(outline: [number, number][], seg = 28): MeshData {
  const b = new Builder(), n = outline.length, rings: number[][] = [];
  let along = 0;
  for (let i = 0; i < n; i++) {
    const [r, y] = outline[i], prev = outline[Math.max(0, i - 1)], next = outline[Math.min(n - 1, i + 1)];
    const tr = next[0] - prev[0], ty = next[1] - prev[1], L = Math.hypot(tr, ty) || 1;
    const nr = ty / L, ny = -tr / L;   // outward when the outline climbs bottom to top
    if (i) along += Math.hypot(r - outline[i - 1][0], y - outline[i - 1][1]);
    const row: number[] = [];
    for (let k = 0; k <= seg; k++) { const a = (k / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); row.push(b.v([c * r, y, s * r], norm([c * nr, ny, s * nr]), a * Math.max(r, 0.01), along)); }
    rings.push(row);
  }
  for (let i = 0; i + 1 < n; i++) for (let k = 0; k < seg; k++) b.quad(rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]);
  for (const [i, ny] of [[0, -1], [n - 1, 1]] as const) {
    const [r, y] = outline[i];
    if (r <= 1e-6) continue;
    const centre = b.v([0, y, 0], [0, ny, 0]), pts: number[] = [];
    for (let k = 0; k <= seg; k++) { const a = (k / seg) * Math.PI * 2; pts.push(b.v([Math.cos(a) * r, y, Math.sin(a) * r], [0, ny, 0], Math.cos(a) * r, Math.sin(a) * r)); }
    for (let k = 0; k < seg; k++) b.tri(centre, pts[k], pts[k + 1]);
  }
  return b.done();
}

/** A tube of this diameter round a centre line smoothed through the points (Catmull-Rom), capped at both ends. */
function tubeMesh(points: V3[], dia: number, seg = dia < 0.013 ? 8 : 12, perSpan = 8): MeshData {
  const b = new Builder(), r = dia / 2;
  if (points.length < 2) return b.done();
  const pts: V3[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)];
    // a straight run needs no samples between its ends; a bend gets them
    const along = (a: V3, c: V3, d: V3) => dot(norm(sub3(c, a)), norm(sub3(d, c)));
    const straight = (p0 === p1 || along(p0, p1, p2) > 0.9986) && (p3 === p2 || along(p1, p2, p3) > 0.9986);
    // a short span between close points (an outline already rounded) needs none either; a long bend gets up to perSpan
    const n = straight ? 1 : Math.max(1, Math.min(perSpan, Math.ceil(Math.hypot(...sub3(p2, p1)) / 0.025)));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      pts.push([0, 1, 2].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)) as V3);
    }
  }
  pts.push(points[points.length - 1]);
  const tan = pts.map((_, i) => norm(sub3(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])));
  // frames carried along the line (parallel transport), so the tube never twists
  let nrm = norm(cross(tan[0], Math.abs(tan[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  const rings: number[][] = [];
  let along = 0;
  pts.forEach((p, i) => {
    if (i) along += Math.hypot(...sub3(p, pts[i - 1]));
    // keep the last frame's normal, squared up to this tangent
    nrm = norm(sub3(nrm, tan[i].map((x) => x * dot(nrm, tan[i])) as V3));
    const bin = cross(tan[i], nrm), row: number[] = [];
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI * 2, d = norm([0, 1, 2].map((j) => Math.cos(a) * nrm[j] + Math.sin(a) * bin[j]) as V3);
      row.push(b.v([p[0] + d[0] * r, p[1] + d[1] * r, p[2] + d[2] * r], d, along, a * r));
    }
    rings.push(row);
  });
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < seg; k++) b.quad(rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]);
  for (const [i, s] of [[0, -1], [pts.length - 1, 1]] as const) {
    const n = tan[i].map((x) => x * s) as V3, centre = b.v(pts[i], n), ring = rings[i].map((id) => b.v(b.P(id), n));
    for (let k = 0; k < seg; k++) b.tri(centre, ring[k], ring[k + 1]);
  }
  return b.done();
}

// ---------------------------------------------------------------- boards cut to an outline

/** a closed ring moved `d` into the board along each corner's bisector (a miter, kept from spiking at sharp corners) */
function inset(ring: Vector2[], d: number): { pts: Vector2[]; out: Vector2[] } {
  const n = ring.length, pts: Vector2[] = [], out: Vector2[] = [];
  for (let i = 0; i < n; i++) {
    const p = ring[(i - 1 + n) % n], q = ring[i], s = ring[(i + 1) % n];
    const e1 = new Vector2(q.x - p.x, q.y - p.y).normalize(), e2 = new Vector2(s.x - q.x, s.y - q.y).normalize();
    const n1 = new Vector2(e1.y, -e1.x), n2 = new Vector2(e2.y, -e2.x), bis = n1.clone().add(n2);
    if (bis.length() < 1e-9) bis.copy(n1); bis.normalize();
    const k = Math.max(0.35, bis.dot(n1));
    pts.push(new Vector2(q.x - (bis.x * d) / k, q.y - (bis.y * d) / k)); out.push(bis);
  }
  return { pts, out };
}

type Put = (u: number, v: number, w: number, n: [number, number, number], tu: number, tv: number) => number;

/** The outline and holes of a profile, each turned the way its faces need: outline counter-clockwise, holes clockwise. */
function outlineOf(profile: Profile): { outer: Vector2[]; holes: Vector2[][] } {
  const ringOf = (r: [number, number][]) => r.map(([u, v]) => new Vector2(u / 1000, v / 1000));
  let outer = ringOf(profile.outer);
  if (ShapeUtils.isClockWise(outer)) outer = outer.reverse();
  const holes = (profile.holes ?? []).map((x) => { const r = ringOf(x); return ShapeUtils.isClockWise(r) ? r : r.reverse(); });
  return { outer, holes };
}

/** How thick an outline is across: its area over its perimeter. A shape can only puff as far as it is thick. */
function widthOf(ring: Vector2[]): number {
  let a = 0, per = 0;
  for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a += p.x * q.y - q.x * p.y; per += p.distanceTo(q); }
  return per > 0 ? Math.abs(a) / per : 0;
}

/** The outline with a point at least every 2 cm along each side. A domed face needs them to bend, and the rounding shares
 *  them, so the face and its edge meet point for point (a long straight side with no points between its corners cracked). */
function fineRim(ring: Vector2[]): Vector2[] {
  const fine: Vector2[] = [];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length], k = Math.max(1, Math.ceil(p.distanceTo(q) / 0.02));
    for (let j = 0; j < k; j++) fine.push(new Vector2(p.x + ((q.x - p.x) * j) / k, p.y + ((q.y - p.y) * j) / k));
  }
  return fine;
}

/** A point given across the board (u, v) and through it (w), placed on the part's own axes. */
function placer(b: Builder, axis: 'x' | 'y' | 'z'): Put {
  return (u, v, w, n, tu, tv) => {
    if (axis === 'z') return b.v([u, v, w], n, tu, tv);
    if (axis === 'y') return b.v([u, -w, v], [n[0], -n[2], n[1]], tu, tv);
    return b.v([-w, v, u], [-n[2], n[1], n[0]], tu, tv);
  };
}

/** The quads between two rings of the same outline. */
function band(b: Builder, A: number[], B: number[]) {
  const n = A.length;
  for (let i = 0; i < n; i++) b.quad(A[i], A[(i + 1) % n], B[(i + 1) % n], B[i]);
}

/** One rounded edge's ring at step k, on the side (+1 or -1) of the board. */
function roundingRing(put: Put, st: { f: number; pts: Vector2[]; out: Vector2[] }[], k: number, side: 1 | -1, h: number, rb: number, len: number[]): number[] {
  const f = st[k].f;
  return st[k].pts.map((q, i) => {
    const o = st[k].out[i], wv = side * (h - rb + rb * Math.sin(f));
    return put(q.x, q.y, wv, [o.x * Math.cos(f), o.y * Math.cos(f), side * Math.sin(f)], len[i], wv);
  });
}

/**
 * The swelling wall of an upholstered outline (crown, PD 9 Nov 2026): rows along the wall, each pushed out from its seam
 * toward the outline drawn by 1 - t^2 along its length, so the outline is its middle and both ends tuck in toward the
 * seams. `L` is half the wall's depth through the board.
 */
function swellingWall(b: Builder, put: Put, pts: Vector2[], outs: Vector2[], outline: Vector2[], len: number[], L: number) {
  const M = 12, rows: number[][] = [];
  for (let j = 0; j <= M; j++) {
    const t = -1 + (2 * j) / M, g = 1 - t * t, dg = -2 * t;
    rows.push(pts.map((q, i) => {
      const mv = new Vector2(outline[i].x - q.x, outline[i].y - q.y), o = outs[i], m = Math.max(0, mv.dot(o));
      return put(q.x + mv.x * g, q.y + mv.y * g, t * L, norm([o.x, o.y, -(m * dg) / L]), len[i], t * L);
    }));
  }
  for (let j = 0; j < M; j++) band(b, rows[j], rows[j + 1]);
}

/** A board cut to its outline, holes and all, through its axis. With `bevel`, both faces' edges are rounded over that
 *  radius: the outline steps in round a quarter circle onto each face, so the edge catches light like a padded arm.
 *  Upholstery (`crown`, `puff`; PD 9 Nov 2026) swells: a pillowed face domes out `puff` from its rim (the walls stop that
 *  much short, so the dome reaches the stated size), and an outline with no holes has its walls swell `crown` along their
 *  length, tucking in toward both seams. The underside of a cut to a side or front outline stays flat where it sits. */
function extrudeMesh(profile: Profile, size: V3, axis: 'x' | 'y' | 'z', bevel = 0, crown = 0, puff = 0): MeshData {
  const b = new Builder();
  const depth = (axis === 'z' ? size[2] : axis === 'y' ? size[1] : size[0]) / 1000, h0 = depth / 2;
  const { outer: outline, holes } = outlineOf(profile);
  const soft = holes.length === 0, across = widthOf(outline);
  const pf = soft ? Math.max(0, Math.min(puff / 1000, h0 * 0.45, across * 0.6)) : 0, h = h0 - pf;
  const outer = pf > 0 ? fineRim(outline) : outline;
  const put = placer(b, axis);
  const rb = Math.max(0, Math.min(bevel / 1000, h - 1e-4));
  const seg = rb > 0 ? 4 : 0;
  // the swell needs the rounding's seam to tuck into: the outline drawn is its fullest, the seams sit `crown` inside it
  const cw = soft && seg > 0 && h - rb > 1e-3 ? Math.max(0, Math.min(crown / 1000, across * 0.3)) : 0;
  const base = cw > 0 ? shrink(outer, cw, axis !== 'y') : outer;
  // rings of the outline at each step of the rounding: k = 0 the side wall, k = seg the face
  const steps = (ring: Vector2[]) => Array.from({ length: seg + 1 }, (_, k) => { const f = (k / Math.max(1, seg)) * (Math.PI / 2); return { f, ...inset(ring, rb * (1 - Math.cos(f))) }; });
  const all = [base, ...holes].map(steps);
  // the two faces, from the outline stepped fully in
  for (const [ws, nw] of [[h, 1], [-h, -1]] as const) {
    const o = all[0][seg].pts, hs = all.slice(1).map((s) => s[seg].pts);
    if (pf > 0) { domedFace(b, o, ws, nw, pf, put); continue; }
    const tris = ShapeUtils.triangulateShape(o, hs), flat = [...o, ...hs.flat()];
    const ids = flat.map((q) => put(q.x, q.y, ws, [0, 0, nw], q.x, q.y));
    for (const [a, c, d] of tris) b.tri(ids[a], ids[c], ids[d]);
  }
  for (const [si, st] of all.entries()) {
    const n = st[0].pts.length;
    // arc length along the outline, for the side's texture
    const len: number[] = [0];
    for (let i = 1; i <= n; i++) len.push(len[i - 1] + st[0].pts[i % n].distanceTo(st[0].pts[i - 1]));
    if (seg === 0) {
      // sharp board: each edge its own flat wall
      for (let i = 0; i < n; i++) {
        const p = st[0].pts[i], q = st[0].pts[(i + 1) % n], L = p.distanceTo(q) || 1;
        const nn: [number, number, number] = [(q.y - p.y) / L, -(q.x - p.x) / L, 0];
        b.quad(put(p.x, p.y, -h, nn, len[i], -h), put(q.x, q.y, -h, nn, len[i + 1], -h), put(q.x, q.y, h, nn, len[i + 1], h), put(p.x, p.y, h, nn, len[i], h));
      }
      continue;
    }
    // rounded: the straight wall between the two roundings, then each rounding onto its face
    if (si === 0 && cw > 0) swellingWall(b, put, st[0].pts, st[0].out, outer, len, h - rb);
    else band(b, roundingRing(put, st, 0, -1, h, rb, len), roundingRing(put, st, 0, 1, h, rb, len));
    for (const side of [1, -1] as const) for (let k = 0; k < seg; k++) band(b, roundingRing(put, st, k, side, h, rb, len), roundingRing(put, st, k + 1, side, h, rb, len));
  }
  return b.done();
}

/** An outline drawn in toward the middle of its box so each side of the box moves in by `d`: a scaled copy, so it never
 *  folds over itself the way stepping a tight corner in can. `onFloor` keeps its bottom where it is (the top comes down
 *  by `d`): a cushion sits flat on what is under it. */
function shrink(ring: Vector2[], d: number, onFloor = false): Vector2[] {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of ring) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  const cx = (x0 + x1) / 2, sx = x1 > x0 ? Math.max(0.05, (x1 - x0 - 2 * d) / (x1 - x0)) : 1;
  const cy = onFloor ? y0 : (y0 + y1) / 2, sy = y1 > y0 ? Math.max(0.05, (y1 - y0 - (onFloor ? 1 : 2) * d) / (y1 - y0)) : 1;
  return ring.map((q) => new Vector2(cx + (q.x - cx) * sx, cy + (q.y - cy) * sy));
}

/**
 * A face that domes out `pf` from its rim, like a pillow's: highest in the middle, falling away across both its width
 * and its height as a filled pillow does ((1 - s^2)^0.6 each way), and pinned to the rim so it meets its rounded edge.
 * Built as rings drawn in from the rim (whose points are every 2 cm or closer, so a long straight side can bend), closer together
 * by the rim where the dome turns most.
 */
function domedFace(b: Builder, o0: Vector2[], ws: number, nw: 1 | -1, pf: number, put: Put) {
  // the rim as the rounding left it: its points already every 2 cm or closer (extrudeMesh), shared with the edge
  const o = o0;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of o) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = Math.max(1e-6, (x1 - x0) / 2), hy = Math.max(1e-6, (y1 - y0) / 2);
  const D = Math.max(1e-3, 0.46 * Math.min(x1 - x0, y1 - y0)), J = 10, n = o.length;
  const fall = (t: number) => Math.max(0, 1 - Math.min(1, t * t)) ** 0.6;
  const zOf = (q: Vector2, u: number) => pf * fall((q.x - cx) / hx) * fall((q.y - cy) / hy) * Math.min(1, u / 0.12) ** 0.7;
  const rings = Array.from({ length: J + 1 }, (_, j) => { const u = (j / J) ** 1.4, pts = j ? shrink(o, D * u) : o; return { pts, z: pts.map((q) => (j ? zOf(q, u) : 0)) }; });
  // each point's normal from its neighbours along the ring and across the rings (numbers, so any outline is right)
  const at = (j: number, i: number): V3 => { const k = (i + n) % n, q = rings[j].pts[k]; return [q.x, q.y, nw * rings[j].z[k]]; };
  const ids = rings.map((r, j) => r.pts.map((q, i) => {
    // the surface's normal from its two tangents; where the rim's points line up (the dome starts from there, so its
    // tangent across is level), the tangent across is taken forward or back, and a point with neither gets the face's
    const along = sub3(at(j, i + 1), at(j, i - 1));
    const tangents = [sub3(at(Math.min(J, j + 1), i), at(Math.max(0, j - 1), i)), sub3(at(Math.min(J, j + 1), i), at(j, i)), sub3(at(j, i), at(Math.max(0, j - 1), i))];
    let nn: V3 = [0, 0, nw];
    for (const t of tangents) { const c = cross(along, t), l = Math.hypot(...c); if (l > 1e-12) { nn = norm(c); break; } }
    if (nn[2] * nw < 0) nn = [-nn[0], -nn[1], -nn[2]];
    return put(q.x, q.y, ws + nw * r.z[i], nn, q.x, q.y);
  }));
  for (let j = 0; j < J; j++) for (let i = 0; i < n; i++) b.quad(ids[j][i], ids[j][(i + 1) % n], ids[j + 1][(i + 1) % n], ids[j + 1][i]);
  // the small middle left inside the last ring
  for (const [a, c, d] of ShapeUtils.triangulateShape(rings[J].pts, [])) b.tri(ids[J][a], ids[J][c], ids[J][d]);
}

// ---------------------------------------------------------------- the part

/** The mesh for one part, in metres in its own frame (centred on `at`), turned by its `rot`. */
export function partMesh(p: Part): MeshData {
  const [sx, sy, sz] = p.size.map((v) => v / 1000) as V3;
  let m: MeshData;
  if (p.shape === 'extrude' && p.profile) m = extrudeMesh(p.profile, p.size, p.axis ?? 'z', p.bevel ?? 0, p.crown ?? 0, p.puff ?? 0);
  else if (p.shape === 'cushion') m = softBoxMesh([sx, sy, sz], (p.radius ?? Math.min(...p.size) * 0.3) / 1000, { seg: 4, crown: p.crown ?? 0, tufts: p.tufts });
  else if (p.shape === 'box' && p.radius) m = softBoxMesh([sx, sy, sz], p.radius / 1000);
  else if (p.shape === 'box') m = boxMesh(sx, sy, sz);
  else if (p.shape === 'sphere') m = sphereMesh(sx);
  else if (p.shape === 'lathe' && p.lathe?.length) m = latheMesh(p.lathe.map(([r, y]) => [r / 1000, y / 1000]));
  else if (p.shape === 'tube' && p.path?.length) m = tubeMesh(p.path.map((q) => q.map((v) => v / 1000) as V3), sx);
  else m = cylinderMesh(sx, sy, p.axis ?? 'y', (p.top ?? p.size[0]) / 1000);
  if (p.rot && (p.rot[0] || p.rot[1] || p.rot[2])) {
    for (let i = 0; i < m.pos.length; i += 3) {
      const q = rotatePoint([m.pos[i], m.pos[i + 1], m.pos[i + 2]], p.rot), n = rotatePoint([m.nor[i], m.nor[i + 1], m.nor[i + 2]], p.rot);
      m.pos[i] = q[0]; m.pos[i + 1] = q[1]; m.pos[i + 2] = q[2]; m.nor[i] = n[0]; m.nor[i + 1] = n[1]; m.nor[i + 2] = n[2];
    }
  }
  return m;
}
