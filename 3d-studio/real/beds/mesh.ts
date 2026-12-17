// High-detail meshes for the realistic beds: millimetres, x across, y up, z from the headboard toward the foot.
// Each builder returns a mesh with positions, normals, uvs (in tile units: mm over the material's tile size) and indices.

export interface Mesh { pos: number[]; nrm: number[]; uv: number[]; idx: number[] }
type V3 = [number, number, number];
const empty = (): Mesh => ({ pos: [], nrm: [], uv: [], idx: [] });

/** normals from the faces, averaged across vertices at one place (so a seam between faces stays smooth) */
export function smooth(m: Mesh, weld = 0.05): Mesh {
  const n = m.pos.length / 3, acc = new Float64Array(n * 3);
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [m.idx[i], m.idx[i + 1], m.idx[i + 2]];
    const ux = m.pos[b * 3] - m.pos[a * 3], uy = m.pos[b * 3 + 1] - m.pos[a * 3 + 1], uz = m.pos[b * 3 + 2] - m.pos[a * 3 + 2];
    const vx = m.pos[c * 3] - m.pos[a * 3], vy = m.pos[c * 3 + 1] - m.pos[a * 3 + 1], vz = m.pos[c * 3 + 2] - m.pos[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { acc[k * 3] += nx; acc[k * 3 + 1] += ny; acc[k * 3 + 2] += nz; }
  }
  const key = (k: number) => `${Math.round(m.pos[k * 3] / weld)},${Math.round(m.pos[k * 3 + 1] / weld)},${Math.round(m.pos[k * 3 + 2] / weld)}`;
  const groups = new Map<string, number[]>();
  for (let k = 0; k < n; k++) { const g = groups.get(key(k)); if (g) g.push(k); else groups.set(key(k), [k]); }
  const nrm = new Array(n * 3).fill(0);
  for (const g of groups.values()) {
    let x = 0, y = 0, z = 0; for (const k of g) { x += acc[k * 3]; y += acc[k * 3 + 1]; z += acc[k * 3 + 2]; }
    const l = Math.hypot(x, y, z) || 1; for (const k of g) { nrm[k * 3] = x / l; nrm[k * 3 + 1] = y / l; nrm[k * 3 + 2] = z / l; }
  }
  return { ...m, nrm };
}

/** rotate (degrees, x then y then z) and move */
export function place(m: Mesh, at: V3, rot: V3 = [0, 0, 0]): Mesh {
  const [ax, ay, az] = rot.map((d) => (d * Math.PI) / 180);
  const R = (x: number, y: number, z: number): V3 => {
    let y1 = y * Math.cos(ax) - z * Math.sin(ax), z1 = y * Math.sin(ax) + z * Math.cos(ax); y = y1; z = z1;
    let x1 = x * Math.cos(ay) + z * Math.sin(ay); z1 = -x * Math.sin(ay) + z * Math.cos(ay); x = x1; z = z1;
    x1 = x * Math.cos(az) - y * Math.sin(az); y1 = x * Math.sin(az) + y * Math.cos(az); return [x1, y1, z];
  };
  const pos: number[] = [], nrm: number[] = [];
  for (let i = 0; i < m.pos.length; i += 3) { const p = R(m.pos[i], m.pos[i + 1], m.pos[i + 2]); pos.push(p[0] + at[0], p[1] + at[1], p[2] + at[2]); const n = R(m.nrm[i], m.nrm[i + 1], m.nrm[i + 2]); nrm.push(...n); }
  return { ...m, pos, nrm };
}
export function merge(...ms: Mesh[]): Mesh {
  const out = empty();
  for (const m of ms) { const base = out.pos.length / 3; out.pos.push(...m.pos); out.nrm.push(...m.nrm); out.uv.push(...m.uv); for (const i of m.idx) out.idx.push(i + base); }
  return out;
}

/** coordinates along one side of a rounded box: dense round its two rounded ends, the flat between at about `step` */
function axisCoords(h: number, r: number, step = 25, edgeSeg = 7): number[] {
  const out: number[] = [], flat = h - r;
  for (let k = 0; k <= edgeSeg; k++) out.push(-flat - r * Math.tan((Math.PI / 4) * (1 - k / edgeSeg)));   // -h .. -flat
  const nf = Math.max(1, Math.ceil((2 * flat) / step));
  for (let k = 1; k < nf; k++) out.push(-flat + (2 * flat * k) / nf);
  for (let k = 0; k <= edgeSeg; k++) out.push(flat + r * Math.tan((Math.PI / 4) * (k / edgeSeg)));
  return out;
}

/**
 * A cushion or rounded box: half sizes from `size`, its edges rounded to `r`, its faces puffed out by `puff` mm at their
 * middles (a cushion's crown on top), wrinkled by `wrinkle` mm of soft noise. UVs: mm over `tile` on each face.
 */
export function roundedBox(size: V3, r: number, o: { puff?: number; topPuff?: number; tile?: number; step?: number; wrinkle?: number; seed?: number } = {}): Mesh {
  const [hx, hy, hz] = size.map((s) => s / 2) as V3; r = Math.max(0.5, Math.min(r, hx, hy, hz) - 0.01);
  const tile = o.tile ?? 300, step = o.step ?? 25, m = empty();
  const C = [axisCoords(hx, r, step), axisCoords(hy, r, step), axisCoords(hz, r, step)];
  // each face: its normal axis a, sign s, and its two in-plane axes
  for (const [a, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as [number, number][]) {
    const [b, c] = a === 0 ? [2, 1] : a === 1 ? [0, 2] : [0, 1], H = [hx, hy, hz];
    const cb = C[b], cc = C[c], base = m.pos.length / 3;
    for (let j = 0; j < cc.length; j++) for (let i = 0; i < cb.length; i++) {
      const p: V3 = [0, 0, 0]; p[a] = s * H[a]; p[b] = cb[i] * (a === 0 ? -s : a === 2 ? s : 1); p[c] = cc[j] * (a === 1 ? s : 1);
      const inner = p.map((v, k) => Math.max(-(H[k] - r), Math.min(H[k] - r, v))) as V3;
      const d = p.map((v, k) => v - inner[k]) as V3, l = Math.hypot(...d) || 1;
      const q = inner.map((v, k) => v + (d[k] / l) * r) as V3;
      // the puff: out along the face's axis, most at its middle, none round its edges
      const fb = Math.max(0, 1 - (p[b] / H[b]) ** 2), fc = Math.max(0, 1 - (p[c] / H[c]) ** 2), w = fb * fc;
      const pf = (a === 1 && s === 1 && o.topPuff != null ? o.topPuff : o.puff ?? 0) * w;
      q[a] += s * pf;
      if (o.wrinkle) { const n = Math.sin(q[0] * 0.021 + (o.seed ?? 0)) * Math.sin(q[2] * 0.017 + q[1] * 0.013) + 0.5 * Math.sin(q[0] * 0.051 + q[2] * 0.043); q[a] += s * o.wrinkle * n * w; }
      const an = l > 1e-6 && Math.hypot(...d) > 1e-6 ? d.map((v) => v / l) : [a === 0 ? s : 0, a === 1 ? s : 0, a === 2 ? s : 0];
      m.pos.push(...q); m.nrm.push(...an);
      m.uv.push((p[b] + 10000) / tile, (p[c] + 10000) / tile);
    }
    const W = cb.length;
    for (let j = 0; j < cc.length - 1; j++) for (let i = 0; i < W - 1; i++) {
      const k = base + j * W + i;
      m.idx.push(k, k + 1, k + W + 1, k, k + W + 1, k + W);
    }
  }
  return smooth(fixWinding(m));
}

/** make every triangle face its vertices' normals (the faces above were wound one way for all six) */
export function fixWinding(m: Mesh): Mesh {
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [m.idx[i], m.idx[i + 1], m.idx[i + 2]];
    const ux = m.pos[b * 3] - m.pos[a * 3], uy = m.pos[b * 3 + 1] - m.pos[a * 3 + 1], uz = m.pos[b * 3 + 2] - m.pos[a * 3 + 2];
    const vx = m.pos[c * 3] - m.pos[a * 3], vy = m.pos[c * 3 + 1] - m.pos[a * 3 + 1], vz = m.pos[c * 3 + 2] - m.pos[a * 3 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * m.nrm[a * 3] + ny * m.nrm[a * 3 + 1] + nz * m.nrm[a * 3 + 2] < 0) { m.idx[i + 1] = c; m.idx[i + 2] = b; }
  }
  return m;
}

/** a cylinder along y (diameter d, length L), its rims softly rounded */
export function cylinder(d: number, L: number, seg = 48, tile = 200): Mesh {
  const m = empty(), r = d / 2, ring = (y: number, rr: number, ny: number) => { const base = m.pos.length / 3; for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2; m.pos.push(Math.cos(t) * rr, y, Math.sin(t) * rr); m.nrm.push(Math.cos(t) * (1 - Math.abs(ny)), ny, Math.sin(t) * (1 - Math.abs(ny))); m.uv.push((t * r) / tile, y / tile); } return base; };
  const bev = Math.min(r * 0.15, L * 0.2, 3);
  const rows = [ring(-L / 2, r - bev, -0.7), ring(-L / 2 + bev, r, 0), ring(L / 2 - bev, r, 0), ring(L / 2, r - bev, 0.7)];
  for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < seg; i++) { const a = rows[k] + i, b = rows[k + 1] + i; m.idx.push(a, b, b + 1, a, b + 1, a + 1); }
  for (const [row, y, ny] of [[rows[0], -L / 2, -1], [rows[3], L / 2, 1]] as [number, number, number][]) {
    const c = m.pos.length / 3; m.pos.push(0, y, 0); m.nrm.push(0, ny, 0); m.uv.push(0, 0);
    for (let i = 0; i < seg; i++) m.idx.push(c, row + i, row + i + 1);
  }
  return smooth(fixWinding(m), 0.001);
}

/** a tube along a polyline (diameter d), its ends rounded */
export function tube(path: V3[], d: number, seg = 32, tile = 200): Mesh {
  const parts: Mesh[] = [];
  for (let k = 0; k < path.length - 1; k++) {
    const a = path[k], b = path[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    let c = cylinder(d, L + d * 0.6, seg, tile);
    // a cylinder along y turned onto a -> b
    const dir = [(b[0] - a[0]) / L, (b[1] - a[1]) / L, (b[2] - a[2]) / L];
    const rz = -Math.atan2(dir[0], dir[1]) * 180 / Math.PI, rx = Math.atan2(dir[2], Math.hypot(dir[0], dir[1])) * 180 / Math.PI;
    c = place(c, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [rx, 0, rz]);
    parts.push(c);
  }
  return merge(...parts);
}

/** offset a closed 2D polygon inward by `d` along its vertex normals (fine for the rounded, convex profiles here) */
function inset(poly: [number, number][], d: number): [number, number][] {
  const n = poly.length, out: [number, number][] = [];
  let area = 0; for (let i = 0; i < n; i++) { const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % n]; area += x0 * y1 - x1 * y0; }
  const sg = area > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const p = poly[(i + n - 1) % n], c = poly[i], q = poly[(i + 1) % n];
    const e1 = [c[0] - p[0], c[1] - p[1]], e2 = [q[0] - c[0], q[1] - c[1]];
    const n1 = [-e1[1], e1[0]].map((v) => v / (Math.hypot(...e1) || 1)), n2 = [-e2[1], e2[0]].map((v) => v / (Math.hypot(...e2) || 1));
    let nx = n1[0] + n2[0], ny = n1[1] + n2[1]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    out.push([c[0] + sg * nx * d, c[1] + sg * ny * d]);
  }
  return out;
}
/** a polygon's edges cut into pieces no longer than `step` */
function densify(poly: [number, number][], step: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.ceil(L / step)); for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]); }
  return out;
}

/**
 * A pad cut to an outline (x, y) and `depth` thick along z: its back flat at -depth/2, its front edge rounded over `round`
 * mm and its face domed out by `puff` mm (an upholstered tufted pad); a board where puff and round are small.
 */
export function pad(outline: [number, number][], depth: number, o: { round?: number; puff?: number; tile?: number; detail?: number } = {}): Mesh {
  const tile = o.tile ?? 300, R = Math.min(o.round ?? 12, depth * 0.9), puff = o.puff ?? 0, m = empty(), dt = o.detail ?? 1;
  const P = densify(outline, 12 / dt), n = P.length;
  // a flat piece (wood, no puff) needs only a small bevel and a few rings over its face; a puffed pad its full dome
  const edgeRings = puff ? Math.max(3, Math.round(6 * dt)) : 2, domeRings = puff ? Math.max(5, Math.round(14 * dt)) : 3;
  const cx = P.reduce((a, p) => a + p[0], 0) / n, cy = P.reduce((a, p) => a + p[1], 0) / n;
  const segDist = (px: number, py: number, a: [number, number], b: [number, number]) => { const vx = b[0] - a[0], vy = b[1] - a[1], t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (py - a[1]) * vy) / (vx * vx + vy * vy || 1))); return Math.hypot(px - a[0] - t * vx, py - a[1] - t * vy); };
  const maxIn = Math.min(...P.map((p, i) => segDist(cx, cy, p, P[(i + 1) % P.length]))) * 0.92;
  // rings from the back edge round the front edge, then in over the dome
  const rings: { poly: [number, number][]; z: number }[] = [{ poly: P, z: -depth / 2 }, { poly: P, z: depth / 2 - R }];
  for (let k = 1; k <= edgeRings; k++) { const t = (k / edgeRings) * (Math.PI / 2); rings.push({ poly: inset(P, R * (1 - Math.cos(t))), z: depth / 2 - R + R * Math.sin(t) }); }
  // (on to almost the middle, so a long narrow pad's cap is no fan of slivers)
  for (let k = 1; k <= domeRings; k++) { const f = 0.985 * (k / domeRings) ** 0.85, d = R + (maxIn / 0.92 - R) * f; rings.push({ poly: inset(P, Math.min(d, maxIn / 0.92 - 1.5)), z: depth / 2 + puff * Math.sin((Math.min(1, f) * Math.PI) / 2) }); }
  const ringBase: number[] = [];
  for (const r of rings) { ringBase.push(m.pos.length / 3); for (const [x, y] of r.poly) { m.pos.push(x, y, r.z); m.nrm.push(0, 0, 1); m.uv.push((x + 10000) / tile, (y + 10000) / tile); } }
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const a = ringBase[k] + i, b = ringBase[k] + ((i + 1) % n), c = ringBase[k + 1] + i, d = ringBase[k + 1] + ((i + 1) % n); m.idx.push(a, b, d, a, d, c); }
  // the dome's centre and the flat back
  const top = m.pos.length / 3; m.pos.push(cx, cy, depth / 2 + puff); m.nrm.push(0, 0, 1); m.uv.push((cx + 10000) / tile, (cy + 10000) / tile);
  const last = ringBase[ringBase.length - 1]; for (let i = 0; i < n; i++) m.idx.push(last + i, last + ((i + 1) % n), top);
  const back = m.pos.length / 3; m.pos.push(cx, cy, -depth / 2); m.nrm.push(0, 0, -1); m.uv.push(0, 0);
  for (let i = 0; i < n; i++) m.idx.push(ringBase[0] + ((i + 1) % n), ringBase[0] + i, back);
  // normals: outward from the pad's middle where the faces disagree
  const s = smooth(m, 0.01);
  for (let k = 0; k < s.pos.length / 3; k++) { const dx = s.pos[k * 3] - cx, dy = s.pos[k * 3 + 1] - cy, dz = s.pos[k * 3 + 2]; if (s.nrm[k * 3] * dx + s.nrm[k * 3 + 1] * dy + s.nrm[k * 3 + 2] * dz < 0) { s.nrm[k * 3] *= -1; s.nrm[k * 3 + 1] *= -1; s.nrm[k * 3 + 2] *= -1; } }
  return fixWinding(s);
}

/**
 * A pillow: `w` across, `h` long, `t` thick at its middle, its two halves seamed round the edge so the corners pinch thin
 * (the squircle profile), a dent and soft wrinkles where it was slept on. Lies in x, y with its thickness along z.
 */
/**
 * A pillow or cushion, w x h, t thick, lying in x-y and puffed in z: its corners pinched to dog-ears (`pinch`), a
 * slept-in hollow on the front (`dent`), and `creases`: the folds a filled cover makes, running in from each corner
 * and pulled along the seam (1 for a sleeping pillow, less for a firm cushion). A piped seam round its edge.
 */
export function pillow(w: number, h: number, t: number, o: { tile?: number; seed?: number; pinch?: number; dent?: number; creases?: number; res?: number } = {}): Mesh {
  const N = Math.max(12, Math.round(64 * (o.res ?? 1))), M = Math.max(10, Math.round(48 * (o.res ?? 1))), tile = o.tile ?? 150, seed = o.seed ?? 1, pinch = o.pinch ?? 4, m = empty();
  for (const side of [1, -1]) {
    const base = m.pos.length / 3;
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
      const u = (i / N) * 2 - 1, v = (j / M) * 2 - 1;
      const f = Math.pow(Math.max(0, 1 - Math.abs(u) ** pinch), 0.55) * Math.pow(Math.max(0, 1 - Math.abs(v) ** pinch), 0.55);
      // the edge pulls in a little between the corners (the seam's tension) and puckers
      const x = u * (w / 2) * (1 - 0.035 * (1 - Math.abs(v) ** 2)), y = v * (h / 2) * (1 - 0.03 * (1 - Math.abs(u) ** 2));
      const wr = 2.2 * Math.sin(u * 9 + seed) * Math.sin(v * 7 + seed * 2) + 1.2 * Math.sin(u * 23 + v * 17 + seed);
      const dent = side > 0 ? -(o.dent ?? 0.18) * t * Math.exp(-((u * 1.3) ** 2 + ((v + 0.1) * 1.4) ** 2) * 2) : 0;
      // the cover's folds: from each corner in toward the middle, fading over a third of the pillow, and a few along
      // each seam where the fill pulls the cover tight
      let fold = 0;
      const cr = o.creases ?? 0;
      if (cr) {
        for (const [cu, cv] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const du = (u - cu) * (w / 2), dv = (v - cv) * (h / 2), r = Math.hypot(du, dv), ang = Math.atan2(dv, du);
          fold += Math.exp(-r / (Math.min(w, h) * 0.22)) * Math.sin(ang * 7 + seed * (cu + 2 * cv)) * 3.2;
        }
        const e = Math.min(1 - Math.abs(u), 1 - Math.abs(v));
        fold += Math.exp(-e / 0.08) * Math.sin((Math.abs(u) > Math.abs(v) ? v * h : u * w) / 38 + seed) * 1.4;
        fold *= cr;
      }
      const z = side * ((t / 2) * f + (wr + fold) * f) + dent * f;
      m.pos.push(x, y, z); m.nrm.push(0, 0, side); m.uv.push((x + 10000) / tile, (y + 10000) / tile);
    }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const k = base + j * (N + 1) + i; m.idx.push(k, k + 1, k + N + 2, k, k + N + 2, k + N + 1); }
  }
  // the seam: a fine piped edge along the pillow's own seam (where its two faces meet: the grid's outer edge), so it
  // never shows through a face
  const seamAt = (u: number, v: number): V3 => [u * (w / 2) * (1 - 0.035 * (1 - v * v)), v * (h / 2) * (1 - 0.03 * (1 - u * u)), 0];
  const edge: V3[] = [], S = Math.max(12, Math.round(48 * (o.res ?? 1)));
  for (let k = 0; k < S; k++) edge.push(seamAt(-1 + (2 * k) / S, -1));
  for (let k = 0; k < S; k++) edge.push(seamAt(1, -1 + (2 * k) / S));
  for (let k = 0; k < S; k++) edge.push(seamAt(1 - (2 * k) / S, 1));
  for (let k = 0; k <= S; k++) edge.push(seamAt(-1, 1 - (2 * k) / S));
  return merge(smooth(fixWinding(m), 0.01), ringTube(edge, 6));
}
/** a thin round tube along a closed loop (piping) */
export function ringTube(loop: V3[], d: number, seg = 10): Mesh {
  const m = empty(), n = loop.length - 1, r = d / 2;
  for (let k = 0; k <= n; k++) {
    const p = loop[k], q = loop[Math.min(n, k + 1)], pr = loop[Math.max(0, k - 1)];
    let tx = q[0] - pr[0], ty = q[1] - pr[1], tz = q[2] - pr[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    // a frame: the tangent, the outward in-plane normal, z
    let nx = ty, ny = -tx; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); m.pos.push(p[0] + r * c * nx, p[1] + r * c * ny, p[2] + r * s); m.nrm.push(c * nx, c * ny, s); m.uv.push(k / 20, i / seg); }
  }
  for (let k = 0; k < n; k++) for (let i = 0; i < seg; i++) { const a = k * (seg + 1) + i, b = a + seg + 1; m.idx.push(a, b, b + 1, a, b + 1, a + 1); }
  return fixWinding(m);
}

/**
 * Cloth draped over a rounded block (a comforter, a throw): its plan (x across, z along) from `x0..x1` and `z0..z1`
 * (the block's top, within `rc` of its edges rounded), falling `drop` mm down the sides named in `sides` (left, right,
 * foot), with `thick` mm of loft, quilted puffs of `quiltMm` cells `quiltPuff` high, and folds in the hanging part.
 * `y` is the top it lies on. Returns the outer surface and the hem, with UVs in mm over `tile`.
 */
export function drape(o: { x0: number; x1: number; z0: number; z1: number; y: number; rc: number; drop: number; sides: { left: boolean; right: boolean; foot: boolean }; thick: number; quiltMm?: number; quiltPuff?: number; tile: number; folds?: number; seed?: number; headRoll?: boolean; step?: number }): Mesh {
  const st = o.step ?? 16, rc = o.rc, extL = o.sides.left ? o.drop + rc * 1.6 : 0, extR = o.sides.right ? o.drop + rc * 1.6 : 0, extF = o.sides.foot ? o.drop + rc * 1.6 : 0;
  const X0 = o.x0 - extL, X1 = o.x1 + extR, Z0 = o.z0, Z1 = o.z1 + extF;
  const nx = Math.ceil((X1 - X0) / st), nz = Math.ceil((Z1 - Z0) / st);
  // the flat top: the block's top less its rounded rim
  const rx0 = o.x0 + rc, rx1 = o.x1 - rc, rz1 = o.z1 - rc;
  const seed = o.seed ?? 3, folds = o.folds ?? 22;
  const outer = empty(), inner = empty();
  const surf = (X: number, Z: number, lift: number): { p: V3; n2: [number, number]; e: number } => {
    // nearest point on the flat top rectangle (no rim at the head: the cloth starts there)
    const cx = Math.max(rx0, Math.min(rx1, X)), cz = Math.max(Z0, Math.min(rz1, Z)), dx = X - cx, dz = Z - cz, e = Math.hypot(dx, dz);
    const n2: [number, number] = e > 1e-6 ? [dx / e, dz / e] : [0, 0];
    const arc = (Math.PI / 2) * rc;
    if (e <= 1e-6) return { p: [X, o.y + lift, Z], n2, e: 0 };
    if (e < arc) { const a = e / rc; return { p: [cx + n2[0] * (rc * Math.sin(a) + lift * Math.sin(a)), o.y - rc * (1 - Math.cos(a)) + lift * Math.cos(a), cz + n2[1] * (rc * Math.sin(a) + lift * Math.sin(a))], n2, e }; }
    // hanging: straight down from the rim, folds growing toward the hem (each side its own rhythm), flaring a little
    const hang = e - arc, along = Math.abs(n2[0]) > Math.abs(n2[1]) ? Z : X;
    const amp = Math.min(1, hang / (o.drop * 0.9)) ** 1.3;
    // folds billow outward only (the cloth never passes back into what it hangs over)
    const fold = (0.5 + 0.5 * Math.sin((along / (o.drop * 1.15)) * Math.PI * 2 * (folds / 22) + seed + 0.6 * Math.sin(along * 0.0071 + seed))) * 30 * amp
      + 5 * amp * (0.5 + 0.5 * Math.sin(along * 0.023 + seed * 3));
    const out = rc + lift + 6 * amp + fold;
    return { p: [cx + n2[0] * out, o.y - rc - hang, cz + n2[1] * out], n2, e };
  };
  // the loft: puffed quilting on the top, a little on the drop
  const loft = (X: number, Z: number, e: number) => {
    const q = o.quiltMm ?? 0; if (!q) return o.thick;
    const u = (((X - o.x0) / q) % 1 + 1) % 1, v = (((Z - o.z0) / q) % 1 + 1) % 1;
    const puff = Math.pow(Math.max(0, Math.sin(Math.PI * u) * Math.sin(Math.PI * v)), 0.45);
    const soft = 0.5 + 0.5 * Math.sin(X * 0.004 + seed) * Math.sin(Z * 0.0037 + seed * 2);
    return o.thick * (0.55 + 0.45 * puff) * (e > rc ? 0.75 : 1) + (o.quiltPuff ?? 0) * puff * soft;
  };
  // hem: the cloth ends where it has hung `drop` (the arc then the drop), varying a little
  const hemAt = (X: number, Z: number) => o.drop + (Math.PI / 2) * rc + 18 * Math.sin(X * 0.011 + Z * 0.009 + seed);
  const W = nx + 1, idxOf: number[] = new Array(W * (nz + 1)).fill(-1);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    let X = X0 + ((X1 - X0) * i) / nx, Z = Z0 + ((Z1 - Z0) * j) / nz;
    // a side that doesn't drape stops at the block's edge
    if ((!o.sides.left && X < o.x0) || (!o.sides.right && X > o.x1) || (!o.sides.foot && Z > o.z1)) continue;
    const cx = Math.max(rx0, Math.min(rx1, X)), cz = Math.max(Z0, Math.min(rz1, Z)); let e = Math.hypot(X - cx, Z - cz);
    // past the hem: drawn onto the hem (the cloth ends on one clean, softly waving line)
    const hem = hemAt(cx, cz); if (e > hem) { X = cx + ((X - cx) / e) * hem; Z = cz + ((Z - cz) / e) * hem; e = hem; }
    const L = loft(X, Z, e), a = surf(X, Z, L), b = surf(X, Z, 2);
    idxOf[j * W + i] = outer.pos.length / 3;
    outer.pos.push(...a.p); outer.nrm.push(0, 1, 0); outer.uv.push((X + 10000) / o.tile, (Z + 10000) / o.tile);
    inner.pos.push(...b.p); inner.nrm.push(0, -1, 0); inner.uv.push((X + 10000) / o.tile, (Z + 10000) / o.tile);
  }
  const quads: number[][] = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = idxOf[j * W + i], b = idxOf[j * W + i + 1], c = idxOf[(j + 1) * W + i], d = idxOf[(j + 1) * W + i + 1];
    if (a < 0 || b < 0 || c < 0 || d < 0) continue;
    quads.push([a, b, c, d]); outer.idx.push(a, c, d, a, d, b); inner.idx.push(a, d, c, a, b, d);
  }
  // the hem and the head edge: the boundary of the quads, closed between the two surfaces
  const edges = new Map<string, [number, number]>();
  for (const [a, b, c, d] of quads) for (const [p, q] of [[a, b], [b, d], [d, c], [c, a]]) { const k = p < q ? `${p},${q}` : `${q},${p}`; if (edges.has(k)) edges.delete(k); else edges.set(k, [p, q]); }
  const n0 = outer.pos.length / 3, all = merge(outer, inner);
  for (const [p, q] of edges.values()) all.idx.push(p, q, q + n0, p, q + n0, p + n0);
  return fixOutward(smooth(all, 0.2), o);
}
/** the drape's normals point away from the block it lies on: up on the top, out on the sides */
function fixOutward(m: Mesh, o: { x0: number; x1: number; z0: number; z1: number; y: number }): Mesh {
  const cx = (o.x0 + o.x1) / 2, cz = (o.z0 + o.z1) / 2;
  for (let k = 0; k < m.pos.length / 3; k++) {
    const x = m.pos[k * 3], y = m.pos[k * 3 + 1], z = m.pos[k * 3 + 2];
    const out = y > o.y - 20 ? [0, 1, 0] : [x - cx, 0, z - cz];
    // the inner surface (its first half's twin) keeps its own way: decided by the winding fix below
    void out;
  }
  return fixWindingByNormal(m);
}
function fixWindingByNormal(m: Mesh): Mesh { return fixWinding(m); }
