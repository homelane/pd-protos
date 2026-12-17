// SKU Creator V3: a maker's DXF with ACIS solids (Hettich's "Article data 2D/3D (DWG/DXF)") to triangles, in the maker's
// own frame and mm. Each 3DSOLID is an ACIS SAT body, each character stored as 159 minus its code: decoded, its faces read
// (plane and cone surfaces; straight and elliptic edges, any other edge straight between its ends), each face's loops
// sampled and triangulated in its own surface coordinates. Used by scripts/cad-mesh.mjs and the CAD studio.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const THREE = await import(process.env.V3_THREE ? path.join(process.env.V3_THREE, 'build/three.module.js') : path.resolve(ROOT, '../SKU Creator V2/node_modules/three/build/three.module.js'));

/** the DXF's text (latin1) to { positions, indices, faces, skipped, solids, cylinders } */
export function meshAcisDxf(text) {
// ---- the SAT text inside the DXF
const L = text.split(/\r?\n/);
// a DXF may hold several solids (an AvanTech YOU side set is 7); each is its own SAT, read one after another
const starts = L.map((x, i) => (x.trim() === 'AcDbModelerGeometry' ? i : -1)).filter((i) => i >= 0);
if (!starts.length) throw new Error('no 3DSOLID in this DXF');
const pos = [], idx = [], faces = [];
let skipped = 0;
for (const at of starts) solid(at);
function solid(at) {
const sat = []; let cur = '';
for (let k = at + 1; k < L.length - 1; k += 2) {
  const code = L[k].trim(), val = L[k + 1];
  if (code === '0') break;
  if (code !== '1' && code !== '3') continue;
  const dec = [...val].map((ch) => (ch === ' ' ? ' ' : String.fromCharCode(159 - ch.charCodeAt(0)))).join('');
  if (code === '1') { sat.push(cur + dec); cur = ''; } else cur += dec;
}
const R = sat.slice(3).join('\n').split('#').map((r) => r.trim()).filter(Boolean).map((r) => r.split(/\s+/));
const ref = (t) => { if (!t?.startsWith('$')) return null; const n = Number(t.slice(1)); return n < 0 ? null : n; };
const nums = (t, s, n) => t.slice(s, s + n).map(Number);
const V = (a) => new THREE.Vector3(...a);

// ---- edges sampled as points (in the edge's own direction)
const vertexPoint = (v) => V(nums(R[ref(R[v][3])], 2, 3));
function edgePoints(e, stepDeg = 5) {
  const t = R[e], v1 = ref(t[2]), v2 = ref(t[3]), cv = ref(t[5]), sense = t[6], a = vertexPoint(v1), b = vertexPoint(v2);
  const c = cv == null ? null : R[cv];
  if (!c || c[0] !== 'ellipse-curve') return [a, b];
  const ctr = V(nums(c, 2, 3)), n = V(nums(c, 5, 3)).normalize(), maj = V(nums(c, 8, 3)), ratio = Number(c[11]);
  const r = maj.length(), u = maj.clone().normalize(), w = n.clone().cross(u).normalize(), rb = r * ratio;
  const ang = (p) => { const d = p.clone().sub(ctr); return Math.atan2(d.dot(w) / rb, d.dot(u) / r); };
  const t0 = ang(a), t1 = ang(b), TAU = Math.PI * 2;
  let d;
  if (sense === 'forward') { d = (((t1 - t0) % TAU) + TAU) % TAU; if (v1 === v2 || d < 1e-9) d = TAU; }
  else { d = -((((t0 - t1) % TAU) + TAU) % TAU); if (v1 === v2 || Math.abs(d) < 1e-9) d = -TAU; }
  const k = Math.max(2, Math.ceil(Math.abs(d) / (stepDeg * Math.PI / 180)));
  return Array.from({ length: k + 1 }, (_, i) => ctr.clone().addScaledVector(u, r * Math.cos(t0 + (d * i) / k)).addScaledVector(w, rb * Math.sin(t0 + (d * i) / k)));
}

// ---- faces: surface and loops
const first = faces.length;
for (const t of R) {
  if (t[0] !== 'face') continue;
  const s = R[ref(t[6])];
  const surf = s[0] === 'plane-surface' ? { type: 'plane', root: V(nums(s, 2, 3)), normal: V(nums(s, 5, 3)).normalize() }
    : s[0] === 'cone-surface' ? { type: 'cone', center: V(nums(s, 2, 3)), axis: V(nums(s, 5, 3)).normalize(), major: V(nums(s, 8, 3)) }
    : { type: s[0] };
  const loops = [];
  for (let lp = ref(t[3]); lp != null; lp = ref(R[lp][2])) {
    const first = ref(R[lp][3]); const pts = [];
    for (let ce = first, g = 0; ce != null && g < 1000; g++) {
      const C = R[ce]; let p = edgePoints(ref(C[5]));
      if (C[6] === 'reversed') p = p.reverse();
      pts.push(...p.slice(0, -1));
      ce = ref(C[2]); if (ce === first) break;
    }
    if (pts.length >= 2) loops.push(pts);
  }
  faces.push({ surf, loops });
}

// ---- triangulate each face in its surface's own 2D coordinates
const area = (c) => c.reduce((s, p, i) => { const q = c[(i + 1) % c.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2;
for (const f of faces.slice(first)) {
  let to2;
  if (f.surf.type === 'plane') {
    const n = f.surf.normal, u = Math.abs(n.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const a = u.clone().cross(n).normalize(), b = n.clone().cross(a).normalize();
    to2 = (p) => new THREE.Vector2(p.dot(a), p.dot(b));
  } else if (f.surf.type === 'cone') {
    const { center, axis, major } = f.surf, u = major.clone().normalize(), w = axis.clone().cross(u).normalize(), R0 = major.length();
    // unwrap the angle along each loop so a part of a cylinder lies flat; a loop round the whole axis is a band
    to2 = null;
    const flat = f.loops.map((lp) => { let prev = null, off = 0; return lp.map((p) => { const d = p.clone().sub(center); let th = Math.atan2(d.dot(w), d.dot(u)); if (prev != null) { while (th + off - prev > Math.PI) off -= Math.PI * 2; while (th + off - prev < -Math.PI) off += Math.PI * 2; } prev = th + off; return new THREE.Vector2((th + off) * R0, d.dot(axis)); }); });
    const spans = flat.map((c) => Math.abs(c[c.length - 1].x - c[0].x) / R0);
    if (f.loops.length === 2 && spans.every((s) => s > Math.PI)) { // a band between two circles: join them strip by strip
      const [A, B] = f.loops, base = pos.length / 3, n = Math.max(A.length, B.length);
      const at = (c, i) => c[Math.round((i / n) * c.length) % c.length];
      const thA = (p) => { const d = p.clone().sub(center); return Math.atan2(d.dot(w), d.dot(u)); };
      const Bs = [...B].sort((p, q) => thA(p) - thA(q)), As = [...A].sort((p, q) => thA(p) - thA(q));
      for (let i = 0; i <= n; i++) { const a = at(As, i), b = at(Bs, i); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); }
      for (let i = 0; i < n; i++) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      continue;
    }
    f.flat = flat;
  } else { skipped++; continue; }
  const c2 = f.flat ?? f.loops.map((lp) => lp.map(to2));
  // the outer loop is the largest; the rest are holes
  const order = c2.map((c, i) => [Math.abs(area(c)), i]).sort((p, q) => q[0] - p[0]).map(([, i]) => i);
  const outer = c2[order[0]], holes = order.slice(1).map((i) => c2[i]);
  let tris;
  try { tris = THREE.ShapeUtils.triangulateShape(outer, holes); } catch { skipped++; continue; }
  const pts3 = [order[0], ...order.slice(1)].flatMap((i) => f.loops[i]);
  const base = pos.length / 3;
  for (const p of pts3) pos.push(p.x, p.y, p.z);
  for (const t of tris) idx.push(base + t[0], base + t[1], base + t[2]);
}
}
const cylinders = faces.filter((f) => f.surf.type === 'cone').map((f) => ({ center: f.surf.center.toArray().map((v) => Math.round(v * 100) / 100), axis: f.surf.axis.toArray().map((v) => Math.round(v * 1000) / 1000), r: Math.round(f.surf.major.length() * 100) / 100 }));
return { positions: pos, indices: idx, faces: faces.length, skipped, solids: starts.length, cylinders };
}
