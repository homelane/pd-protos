// SKU Creator V3, loop L2: the queen bed and the glass dining sets drawn from their rulebook (src/rules/pieces.mjs).
// Built in mm, front +z (the side you face), back -z, on the floor (y = 0), centred on x and z; scaled to metres at the end,
// as SpaceCraft takes a model (the sofas' convention, scripts/spacecraft-sofas.mjs).
import { BED, DINING, COLOURS, bedSize } from '/src/rules/pieces.mjs';

// a box with rounded edges, w x h x d, centred
function rbox(THREE, w, h, d, r) {
  const b = Math.max(0.5, Math.min(r, w / 2 - 1, h / 2 - 1, d / 2 - 1)), iw = w - 2 * b, ih = h - 2 * b, c = Math.min(b, iw / 2 - 0.1, ih / 2 - 0.1);
  const s = new THREE.Shape(), x = -iw / 2, y = -ih / 2;
  s.moveTo(x + c, y); s.lineTo(x + iw - c, y); s.quadraticCurveTo(x + iw, y, x + iw, y + c); s.lineTo(x + iw, y + ih - c);
  s.quadraticCurveTo(x + iw, y + ih, x + iw - c, y + ih); s.lineTo(x + c, y + ih); s.quadraticCurveTo(x, y + ih, x, y + ih - c);
  s.lineTo(x, y + c); s.quadraticCurveTo(x, y, x + c, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.5, d - 2 * b), bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 4, curveSegments: 6 });
  g.translate(0, 0, -(d - 2 * b) / 2); g.computeVertexNormals(); return g;
}
function mats(THREE) {
  const m = {};
  for (const [k, c] of Object.entries(COLOURS)) {
    m[k] = c.opacity != null
      ? new THREE.MeshStandardMaterial({ name: k, color: c.hex, roughness: c.rough, metalness: 0, transparent: true, opacity: c.opacity, depthWrite: false })
      : new THREE.MeshStandardMaterial({ name: k, color: c.hex, roughness: c.rough, metalness: 0 });
  }
  return m;
}
const put = (THREE, parent, geo, mat, x, y, z, rx = 0, ry = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };

/* ---------------- the queen bed ---------------- */
export function bed(THREE) {
  const g = new THREE.Group(), M = mats(THREE), C = BED.colours, S = bedSize(), W = S.W, D = S.D;
  const m = BED.mattress, t = BED.head.t, L = D - t, z0 = -D / 2, zc = z0 + t + L / 2;   // the frame's length and centre
  const ph = BED.plinth.h, bh = BED.base.h, top = ph + bh;
  // the headboard: a backing panel and its upholstered channels
  put(THREE, g, rbox(THREE, W, BED.head.h, 50, 12), M[C.head], 0, BED.head.h / 2, z0 + 25);
  const n = BED.head.channels, cw = (W - 24) / n, ch = BED.head.h - top + 40;
  for (let i = 0; i < n; i++) put(THREE, g, rbox(THREE, cw - 6, ch - 30, t - 44, 26), M[C.head], -W / 2 + 12 + cw * (i + 0.5), top - 40 + ch / 2, z0 + 50 + (t - 50) / 2);
  // the plinth, recessed, and the upholstered frame on it
  put(THREE, g, new THREE.BoxGeometry(W - 2 * BED.plinth.inset, ph, L - 2 * BED.plinth.inset), M[C.plinth], 0, ph / 2, zc);
  put(THREE, g, rbox(THREE, W, bh, L, 22), M[C.frame], 0, ph + bh / 2, zc);
  // the mattress, made up: a duvet folded back at the top, two pillows, two cushions, a throw at the foot
  const mz = zc + (L - m.l) / 2 - BED.rail.foot / 2 + 10, my = top + m.h / 2;
  put(THREE, g, rbox(THREE, m.w, m.h, m.l, 40), M[C.mattress], 0, my, mz);
  const dl = m.l * 0.74, dz = mz + m.l / 2 - dl / 2 + 20, dt = top + m.h + 20;
  put(THREE, g, rbox(THREE, m.w + 70, 50, dl + 30, 22), M[C.duvet], 0, dt, dz);                         // the duvet over the top
  for (const sx of [-1, 1]) put(THREE, g, rbox(THREE, 34, m.h + 40, dl, 14), M[C.duvet], sx * (m.w / 2 + 22), top + m.h / 2 + 10, dz);   // falling at the sides
  put(THREE, g, rbox(THREE, m.w + 70, m.h + 40, 34, 14), M[C.duvet], 0, top + m.h / 2 + 10, dz + dl / 2 + 2);   // and at the foot
  put(THREE, g, rbox(THREE, m.w + 74, 70, 240, 30), M[C.duvet], 0, dt + 22, dz - dl / 2 + 120);         // its fold
  const pz = mz - m.l / 2 + 230;
  // two pillows leaning on the headboard, two cushions in front of them: flat and soft, not rolls
  for (const sx of [-1, 1]) put(THREE, g, rbox(THREE, 680, 440, 110, 48), M[C.pillows], sx * 365, top + m.h + 200, z0 + t + 120, -0.32);
  for (const sx of [-1, 1]) put(THREE, g, rbox(THREE, 430, 400, 100, 44), M[C.cushions], sx * 245, top + m.h + 180, z0 + t + 250, -0.26);
  const tz = dz + dl / 2 - 330;
  put(THREE, g, rbox(THREE, m.w + 110, 22, 440, 10), M[C.throw], 0, dt + 36, tz);
  for (const sx of [-1, 1]) put(THREE, g, rbox(THREE, 18, 300, 440, 8), M[C.throw], sx * (m.w / 2 + 50), dt - 110, tz);
  g.scale.setScalar(0.001); g.name = BED.code; return g;
}

/* ---------------- the glass dining sets ---------------- */
function chair(THREE, M) {
  const c = DINING.chair, C = DINING.colours, g = new THREE.Group(), leg = 30, lh = c.seatH - 70;
  put(THREE, g, rbox(THREE, c.w, 70, c.d - 60, 22), M[C.seat], 0, c.seatH - 35, 20);                     // the seat
  put(THREE, g, rbox(THREE, c.w - 20, c.h - c.seatH - 30, 60, 24), M[C.seat], 0, c.seatH + (c.h - c.seatH) / 2 + 10, -c.d / 2 + 45, -0.12);   // the back
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const o = put(THREE, g, new THREE.BoxGeometry(leg, lh, leg), M[C.chairLegs], sx * (c.w / 2 - 40), lh / 2, sz * (c.d / 2 - 60) + 10);
    o.rotation.z = -sx * 0.05; o.rotation.x = sz * 0.05;
  }
  return g;
}
export function dining(THREE, role) {
  const s = DINING.sizes[role], d = DINING, M = mats(THREE), C = d.colours, g = new THREE.Group(), c = d.chair;
  const W = s.W, D = s.D, H = d.tableH, gt = d.glassT, a = d.apron, lt = d.legs.t, under = H - gt;
  put(THREE, g, new THREE.BoxGeometry(W, gt, D), M[C.top], 0, H - gt / 2, 0);                             // the glass
  for (const sz of [-1, 1]) put(THREE, g, new THREE.BoxGeometry(W - 2 * d.legs.inset + lt, a.h, a.t), M[C.base], 0, under - a.h / 2, sz * (D / 2 - 160));   // two rails under it
  for (const sx of [-1, 1]) {                                                                              // two oak trestles
    const x = sx * (W / 2 - d.legs.inset), depth = D - 200;
    put(THREE, g, new THREE.BoxGeometry(lt, 40, depth), M[C.base], x, under - 20, 0);
    put(THREE, g, new THREE.BoxGeometry(lt, 40, depth), M[C.base], x, 20, 0);
    for (const sz of [-1, 1]) put(THREE, g, new THREE.BoxGeometry(lt, under - 80, lt), M[C.base], x, under / 2, sz * (depth / 2 - lt / 2));
  }
  for (const side of [-1, 1]) for (let i = 0; i < s.perSide; i++) {                                     // the chairs, a row each long side
    const ch = chair(THREE, M); ch.position.set(-W / 2 + W / s.perSide * (i + 0.5), 0, side * (D / 2 + c.d / 2 - c.under)); ch.rotation.y = side > 0 ? Math.PI : 0; g.add(ch);
  }
  g.scale.setScalar(0.001); g.name = `${d.key}-${role}`; return g;
}
