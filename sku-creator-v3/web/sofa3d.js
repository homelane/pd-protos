// SKU Creator V3, loop L1 in 3D: the sofa's parts (src/sofa.mjs) as soft upholstery, for the page, the review passes and the
// GLB SpaceCraft places. Everything here is drawing; the sizes and parts are the builder's.
//   softbox / cushion  a rounded box, its faces crowned, its seams on the rounded edge with a welt cord along them
//   pillow             two sheets pinched together at a piped edge, the corners drawn in, soft folds by the corners
//   panel              the leatherette panel, a padded rounded plate
//   leg-v / taper / block
// The fabric: a sheen material (MeshPhysicalMaterial's sheen, how cloth catches light at a grazing angle) over the scanned
// weave's normal map (3D Studio's Poly Haven scans, CC0) at its real size; the Capria's espresso weave drawn as a melange of
// light and dark flecks like its swatch. Shading in the creases baked into the vertices (glTF's COLOR_0), so it shows in any
// viewer: each vertex looks out along its normal through the other parts' shapes (their distance fields) and the floor.
// Units: millimetres inside; the group is scaled to metres. Three's X along the width from the centre, Y up, +Z the front.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => t * t * (3 - 2 * t);

/* ---------------- a little value noise, the same every time ---------------- */
function hash3(x, y, z) { let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = smooth(x - xi), yf = smooth(y - yi), zf = smooth(z - zi);
  const l = (a, b, t) => a + (b - a) * t, h = hash3;
  return l(l(l(h(xi, yi, zi), h(xi + 1, yi, zi), xf), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), xf), yf),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), xf), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), xf), yf), zf) * 2 - 1;
}
const fbm = (x, y, z) => noise3(x, y, z) * 0.6 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.28 + noise3(x * 4.3, y * 4.3, z * 4.3) * 0.12;

/* ---------------- smooth normals across a mesh's own seams (vertices at the same place share one normal) ---------------- */
function weldNormals(g) {
  g.computeVertexNormals();
  const P = g.attributes.position.array, N = g.attributes.normal.array, at = new Map(), key = (i) => `${Math.round(P[i] * 20)},${Math.round(P[i + 1] * 20)},${Math.round(P[i + 2] * 20)}`;
  for (let i = 0; i < P.length; i += 3) { const k = key(i); let s = at.get(k); if (!s) at.set(k, s = [0, 0, 0]); s[0] += N[i]; s[1] += N[i + 1]; s[2] += N[i + 2]; }
  for (let i = 0; i < P.length; i += 3) { const s = at.get(key(i)), l = Math.hypot(s[0], s[1], s[2]) || 1; N[i] = s[0] / l; N[i + 1] = s[1] / l; N[i + 2] = s[2] / l; }
  g.attributes.normal.needsUpdate = true;
}

/* ---------------- a soft box: rounded, crowned, a touch of give in the cloth ---------------- */
// w, h, d in mm, centred. The shape of a soft part (the rulebook's puffiness, src/rules/sofa.mjs):
//   radius    the edges' rounding
//   crown     {x,y,z}: how far each face swells at its middle
//   plateau   {m,q}: the swell's profile, (1 - u^m)^q across the face: m 2 a dome, m 3 to 4 full and flat-topped, falling
//             off at the seam as an overstuffed cushion does
//   wrinkle   mm of soft unevenness over the whole cover (wrinkleScale: the folds' spacing, mm)
//   creases   mm deep: the folds a filled cover gathers in from each corner of a face
//   face      [{face, axis, at, depth, width}]: stitched channels or a fold pressed into a face along u or v; [{face, tuft}]: a
//             tuft (a dimple with creases radiating from it)
//   flare     {dx, out, y0, y1}: the part leans out by dx at y1 (sofa mm), nothing at y0; yc is the part's centre height
// softShape gives the shape as a function of a point on the plain box's surface, so a strap, a welt or a button can follow it.
const FACES = { front: [2, 1], back: [2, -1], top: [1, 1], bottom: [1, -1], left: [0, -1], right: [0, 1] };
const faceUV = (a) => (a === 2 ? [0, 1] : a === 1 ? [0, 2] : [2, 1]);   // a face's own (u, v) axes
function softShape(w, h, d, o = {}) {
  const r = Math.min(o.radius ?? 30, w / 2 - 1, h / 2 - 1, d / 2 - 1);
  const half = [w / 2, h / 2, d / 2], cr = typeof o.crown === 'number' ? { x: o.crown * 0.35, y: o.crown, z: o.crown * 0.55 } : { x: 0, y: 0, z: 0, ...(o.crown ?? {}) };
  const C = [cr.x, cr.y, cr.z], seed = o.seed ?? 0, wr = o.wrinkle ?? 0, cre = o.creases ?? 0;
  const pm = o.plateau?.m ?? 2, pq = o.plateau?.q ?? 2;
  const prof = (t, hh) => { const u = clamp(Math.abs(t) / hh, 0, 1); return (1 - u ** pm) ** pq; };
  const details = (o.face ?? []).map((f) => ({ ...f, ax: FACES[f.face][0], sg: FACES[f.face][1] }));
  const R = rng(seed * 7 + 3), jit = Array.from({ length: 16 }, () => R() - 0.5);
  // how far in a face is pressed at (U, V) mm from its middle: its details, and its corners' creases
  const press = (a, sg, U, V, hu, hv) => {
    let e = 0;
    for (const f of details) {
      if (f.ax !== a || f.sg !== sg) continue;
      if (f.tuft) {
        const t = f.tuft, cu = t.u * hu, cv = t.v * hv, du = U - cu, dv = V - cv, dd = Math.hypot(du, dv);
        e += t.depth * Math.exp(-((dd / t.r) ** 2));
        for (let k = 0; k < (t.rays ?? 0); k++) {   // the cover pulled into the tuft: creases running out from it
          const ang = Math.PI / 2 + k * 2 * Math.PI / t.rays + jit[k] * 0.5, ux = Math.cos(ang), uy = Math.sin(ang), along = du * ux + dv * uy, perp = Math.abs(-du * uy + dv * ux);
          if (along > 0) e += t.depth * 0.32 * Math.exp(-((perp / (4 + along * 0.05)) ** 2)) * Math.exp(-along / t.len) * smooth(Math.min(1, along / t.r));
        }
      } else {
        const along = f.axis === 'u' ? U : V, hA = f.axis === 'u' ? hu : hv, across = f.axis === 'u' ? V / hv : U / hu;
        for (const at of f.at) e += f.depth * Math.exp(-(((along - at * hA) / f.width) ** 2)) * (1 - Math.abs(across) ** 8);
      }
    }
    if (cre) for (let k = 0; k < 4; k++) {   // two folds in from each corner, a little off the diagonal
      const su = k & 1 ? 1 : -1, sv = k & 2 ? 1 : -1, cu = su * hu, cv = sv * hv;
      for (let j = 0; j < 2; j++) {
        const ang = Math.atan2(-sv * hv, -su * hu) + (j ? 0.32 : -0.28) + jit[4 + k * 2 + j] * 0.3, ux = Math.cos(ang), uy = Math.sin(ang);
        const du = U - cu, dv = V - cv, along = du * ux + dv * uy, perp = Math.abs(-du * uy + dv * ux), len = 0.28 * Math.min(hu, hv) + 30;
        if (along > 0) e += cre * (0.6 + 0.4 * jit[12 + k] * 2) * Math.exp(-((perp / (3 + along * 0.06)) ** 2)) * Math.exp(-along / len) * smooth(Math.min(1, along / 25));
      }
    }
    return e;
  };
  const at = (q, fn) => {
    const inner = q.map((v, k) => clamp(v, -(half[k] - r), half[k] - r)), n = q.map((v, k) => v - inner[k]), L = Math.hypot(...n);
    const p = L > 1e-6 ? inner.map((v, k) => v + n[k] / L * r) : q.slice();
    const dir = L > 1e-6 ? n.map((v) => v / L) : fn;
    const base = p.slice();
    for (let a = 0; a < 3; a++) {
      const wgt = clamp((Math.abs(base[a]) - (half[a] - r)) / r, 0, 1);
      if (!wgt) continue;
      const b = (a + 1) % 3, c = (a + 2) % 3;
      if (C[a]) p[a] += Math.sign(base[a]) * C[a] * prof(base[b], half[b]) * prof(base[c], half[c]) * wgt;
      if (cre || details.length) { const [ia, ib] = faceUV(a), sg = Math.sign(base[a]) || 1; p[a] -= sg * press(a, sg, base[ia], base[ib], half[ia], half[ib]) * wgt ** 2; }
    }
    // wrinkleScale: the folds' spacing in mm (140 a loose cover's swell; the Cassidy's nubuck folds tight, ~50, photos 3, 6), the
    // broad swell kept under the fine folds
    if (wr) { const ws = o.wrinkleScale ?? 140, f = (sc) => fbm((p[0] + seed) / sc, (p[1] + seed * 0.7) / sc, (p[2] - seed) / sc);
      const e = (ws < 140 ? f(ws) + 0.5 * f(140) : f(140)) * wr; for (let k = 0; k < 3; k++) p[k] += dir[k] * e; }
    if (o.flare) { const F = o.flare, t = clamp((p[1] + (o.yc ?? 0) - F.y0) / (F.y1 - F.y0), 0, 1), k = F.inner ? clamp((1 - F.out * p[0] / half[0]) / 2, 0, 1) : 1; p[0] += F.out * F.dx * t ** 1.6 * k; }
    return { p, dir };
  };
  return { r, at, half };
}
function softBox(THREE, w, h, d, o = {}) {
  const seg = (n) => clamp(Math.round(n / (o.res ?? 14)), 6, 110), S = softShape(w, h, d, o);
  const g = new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d)), P = g.attributes.position, uv = g.attributes.uv, nrm = g.attributes.normal;
  for (let i = 0; i < P.count; i++) {
    const q = [P.getX(i), P.getY(i), P.getZ(i)], fn = [nrm.getX(i), nrm.getY(i), nrm.getZ(i)], fa = fn.findIndex((v) => Math.abs(v) > 0.5);
    // the box face's own coordinates, in mm, for the cloth's texture (its seam falls on the rounded edge, as a sewn one does)
    const [ua, va] = fa === 0 ? [2, 1] : fa === 1 ? [0, 2] : [0, 1];
    uv.setXY(i, q[ua] / 1000, q[va] / 1000);
    const { p } = S.at(q, fn);
    P.setXYZ(i, p[0], p[1], p[2]);
  }
  weldNormals(g);
  g.userData.S = S;
  return g;
}
// a strap over a soft box's top: down the front face, over the top, down the back, lifted off the cloth by its thickness
function strapGeo(THREE, w, h, d, o, st) {
  const S = softShape(w, h, d, o), pos = [], uvs = [], idx = [], lift = 2.2, across = 5;
  const path = [];
  for (let y = h / 2 - st.drop; y < h / 2; y += 4) path.push([[0, y, d / 2], [0, 0, 1]]);
  for (let z = d / 2; z > -d / 2; z -= 4) path.push([[0, h / 2, z], [0, 1, 0]]);
  for (let y = h / 2; y >= h / 2 - st.drop * 0.6; y -= 4) path.push([[0, y, -d / 2], [0, 0, -1]]);
  let run = 0, prev = null;
  for (const [q0, fn] of path) {
    for (let j = 0; j <= across; j++) {
      const q = [st.x - st.w / 2 + st.w * j / across, q0[1], q0[2]], { p, dir } = S.at(q, fn);
      pos.push(p[0] + dir[0] * lift, p[1] + dir[1] * lift, p[2] + dir[2] * lift);
      if (j === 0) { if (prev) run += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]); prev = p; }
      uvs.push(q[0] / 1000, run / 1000);
    }
  }
  for (let i = 0; i < path.length - 1; i++) for (let j = 0; j < across; j++) { const a = i * (across + 1) + j, b = a + 1, c = a + across + 1, e = c + 1; idx.push(a, b, c, b, e, c); }   // facing out
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// the Martha's walnut inlay (photo 2: "Curved Solid Wood Inlays"): a slab on the arm's front, narrow at its foot and wider at
// its top, its edges bowing out as it rises, its thickness rounding off at the edges so it sits into the leatherette
function inlayGeo(THREE, A, p) {
  const I = p.inlay, { S, w, yc } = A, ax = (A.f.matrix.elements[12]), out = I.out;
  const yb = p.box[1] - yc, yt = p.box[4] - yc, nu = 10, nv = 48, pos = [], uvs = [], idx = [];
  for (let j = 0; j <= nv; j++) {
    const t = j / nv, e = Math.sin(Math.PI / 2 * t) ** 0.8, y = yb + (yt - yb) * t;
    const o0 = I.outBot + (I.outTop - I.outBot) * e, wd = I.wBot + (I.wTop - I.wBot) * e;
    for (let i = 0; i <= nu; i++) {
      const u = i / nu, x = out * (w / 2 - (o0 + wd * u));
      const { p: q, dir } = S.at([x, y, A.d / 2], [0, 0, 1]);
      const th = 0.6 + I.thick * (1 - Math.abs(2 * u - 1) ** 5) ** 0.35 * (1 - Math.abs(2 * t - 1) ** 14) ** 0.35;
      pos.push(q[0] + dir[0] * th, q[1] + dir[1] * th, q[2] + dir[2] * th); uvs.push(wd * u / 1000, (y - yb) / 1000);
    }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, e = c + 1;
    if (out < 0) idx.push(a, b, c, b, e, c); else idx.push(a, c, b, b, c, e);   // facing out of the arm's front
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
  g.computeVertexNormals(); void ax;
  return g;
}

/* ---------------- a welt cord along a rounded box's edge loop (the seam round a face) ---------------- */
function weltLoop(THREE, w, d, r, y, cord) {
  // a rounded rectangle w x d (corner radius r) at height y, in the box's own frame (x across, z deep)
  const pts = [], hw = w / 2 - r, hd = d / 2 - r, k = 10;
  const corner = (cx, cz, a0) => { for (let i = 0; i <= k; i++) { const a = a0 + (i / k) * Math.PI / 2; pts.push(new THREE.Vector3(cx + Math.cos(a) * r, y, cz + Math.sin(a) * r)); } };
  corner(hw, hd, 0); corner(-hw, hd, Math.PI / 2); corner(-hw, -hd, Math.PI); corner(hw, -hd, Math.PI * 1.5);
  const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.1);
  return new THREE.TubeGeometry(curve, Math.round((w + d) / 6), cord, 8, true);
}

/* ---------------- a throw cushion: two sheets pinched at a piped edge ---------------- */
function pillowSurface(w, h, t, seed) {
  const pinch = 0.09, e = (u) => Math.pow(Math.max(0, 1 - u * u), 0.5);
  return (u, v, side) => {
    const x = u * w / 2 * (1 - pinch * v * v), y = v * h / 2 * (1 - pinch * u * u);
    let z = side * t / 2 * e(u) * e(v);
    // soft folds running in from the corners, as a filled cover gathers there
    const cw = clamp((Math.abs(u) + Math.abs(v) - 1.1) / 0.9, 0, 1), ang = Math.atan2(v, u);
    z += side * cw * 4.5 * Math.sin(ang * 9 + seed) * (0.6 + 0.4 * Math.sin(u * 7 + v * 5 + seed));
    z += side * fbm(u * 2 + seed, v * 2, side) * 3;
    return [x, y, z];
  };
}
function pillowGeo(THREE, F, u0 = -1, u1 = 1, off = 0, N = 44) {
  const pos = [], uvs = [], idx = [], nu = Math.max(4, Math.round(N * (u1 - u0) / 2));
  for (const side of [1, -1]) {
    const base = pos.length / 3;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= nu; i++) {
      const u = u0 + (u1 - u0) * i / nu, v = -1 + 2 * j / N, p = F(u, v, side);
      if (off) { // the band sits on the cover: lifted along the surface's normal
        const a = F(u + 0.01, v, side), b = F(u, v + 0.01, side), ax = [a[0] - p[0], a[1] - p[1], a[2] - p[2]], bx = [b[0] - p[0], b[1] - p[1], b[2] - p[2]];
        const n = [ax[1] * bx[2] - ax[2] * bx[1], ax[2] * bx[0] - ax[0] * bx[2], ax[0] * bx[1] - ax[1] * bx[0]], l = Math.hypot(...n) || 1;
        for (let k = 0; k < 3; k++) p[k] += n[k] / l * off * side;
      }
      pos.push(...p); uvs.push(p[0] / 1000, p[1] / 1000);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (side > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
  weldNormals(g);
  return g;
}
function pillowPiping(THREE, F, cord) {
  const pts = [], k = 40;
  for (let i = 0; i < k; i++) pts.push(F(-1 + 2 * i / k, -1, 1));
  for (let i = 0; i < k; i++) pts.push(F(1, -1 + 2 * i / k, 1));
  for (let i = 0; i < k; i++) pts.push(F(1 - 2 * i / k, 1, 1));
  for (let i = 0; i < k; i++) pts.push(F(-1, 1 - 2 * i / k, 1));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], 0)), true, 'catmullrom', 0.2), 200, cord, 8, true);
}

/* ---------------- the leatherette panel: a padded plate, big top corners and near-square bottom ones (store photo 4) ---------------- */
function panelGeo(THREE, a, b, t, rTop, rBot = 10) {
  const s = new THREE.Shape(), x0 = -a / 2, y0 = -b / 2, x1 = a / 2, y1 = b / 2;
  s.moveTo(x0 + rBot, y0); s.lineTo(x1 - rBot, y0); s.quadraticCurveTo(x1, y0, x1, y0 + rBot); s.lineTo(x1, y1 - rTop); s.quadraticCurveTo(x1, y1, x1 - rTop, y1);
  s.lineTo(x0 + rTop, y1); s.quadraticCurveTo(x0, y1, x0, y1 - rTop); s.lineTo(x0, y0 + rBot); s.quadraticCurveTo(x0, y0, x0 + rBot, y0);
  const bev = Math.min(9, t / 2.5), core = Math.max(1, t - 2 * bev);
  const g = new THREE.ExtrudeGeometry(s, { depth: core, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: 6, curveSegments: 16, steps: 1 });
  g.translate(0, 0, -core / 2);
  // padded: the outer face swells a few mm in the middle, as a foam-backed panel does
  const P = g.attributes.position, uv = g.attributes.uv, prof = (v, hh) => { const u = clamp(Math.abs(v) / hh, 0, 1); return (1 - u * u) ** 2; };
  for (let i = 0; i < P.count; i++) { const z = P.getZ(i); if (z > core / 2 - 0.01) P.setZ(i, z + 7 * prof(P.getX(i), a / 2) * prof(P.getY(i), b / 2)); uv.setXY(i, P.getX(i) / 1000, P.getY(i) / 1000); }
  g.computeVertexNormals();
  return g;
}

/* ---------------- textures: the cloth, the check, the leatherette's grain ---------------- */
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
function canvasTex(THREE, size, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, k) => Math.round(v + (b[k] - v) * t));
// the espresso weave: a melange of cream, the shade and brown flecks, each a few threads (2 to 4 mm) long, running with the
// warp (the Capria's swatch, store photo 7). Drawn tileable over 100 mm at ~10 px a mm, with its relief (the normal map)
// worked out from the same pattern: the light yarns stand proud, the gaps between them sink.
export function weave(THREE, shade, mm = 100, size = 1024) {
  const S = hex(shade), light = mix(S, [252, 244, 234], 0.58), dark = mix(S, [96, 60, 44], 0.55), rust = mix(S, [150, 80, 55], 0.4), R = rng(11);
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), n = size, px = n / mm;
  g.fillStyle = `rgb(${mix(S, [120, 90, 72], 0.12)})`; g.fillRect(0, 0, n, n);
  // the flecks are laid on a jittered grid, so their density is even everywhere: a random scatter clumps, and at a distance
  // (the texture's smaller mip levels) the clumps read as blotches
  const put = (col, a, count, wmm, lmm) => {
    const k = Math.ceil(Math.sqrt(count)), cell = n / k;
    for (let i = 0; i < k * k; i++) {
      const x = (i % k + R()) * cell, y = (Math.floor(i / k) + R()) * cell, w = px * wmm * (0.6 + R() * 0.8), h = px * lmm * (0.6 + R() * 0.9);
      g.fillStyle = `rgba(${col},${a * (0.7 + R() * 0.3)})`;
      for (const dx of [0, -n, n]) for (const dy of [0, -n, n]) { g.beginPath(); g.ellipse(x + dx, y + dy, w / 2, h / 2, (R() - 0.5) * 0.5, 0, Math.PI * 2); g.fill(); }
    }
  };
  // slubs first (a few mm, what reads from a metre away), then the finer threads over them
  put(dark.join(','), 0.85, 900, 2.0, 4.2); put(light.join(','), 0.95, 1000, 2.1, 4.4); put(S.join(','), 0.8, 700, 1.8, 3.6);
  put(rust.join(','), 0.55, 350, 1.2, 2.6); put(light.join(','), 0.75, 1800, 0.9, 1.8); put(dark.join(','), 0.65, 1500, 0.8, 1.6);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  // the relief: the pattern's brightness, softened a little, as height; its slope as the normal
  const d = g.getImageData(0, 0, n, n).data, h = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) h[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;
  const b = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (let k = -1; k <= 1; k++) s += h[y * n + (x + k + n) % n] + h[((y + k + n) % n) * n + x]; b[y * n + x] = s / 6; }
  const nc = document.createElement('canvas'); nc.width = nc.height = n; const ng = nc.getContext('2d'), img = ng.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = b[y * n + (x + 1) % n] - b[y * n + (x - 1 + n) % n], dy = b[((y + 1) % n) * n + x] - b[((y - 1 + n) % n) * n + x], k = 5;
    let nx = -dx * k, ny = dy * k, nz = 1; const l = Math.hypot(nx, ny, nz); const o = (y * n + x) * 4;
    img.data[o] = (nx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[o + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  ng.putImageData(img, 0, 0);
  const normal = new THREE.CanvasTexture(nc); normal.wrapS = normal.wrapT = THREE.RepeatWrapping; normal.anisotropy = 8;
  return { map, normal };
}
// the Capria's own cloth, from the store's swatch photo (photo 7: the cloth on its left half, the leatherette on its right).
// A square of the cloth is evened out for the photo's light (divided by a heavy blur of itself), made seamless (blended with
// itself shifted half a tile, the blend weighted to the tile's edges), tinted to the shade, and its relief worked out from
// its own fine detail. The tile is taken as 100 mm of cloth (assumed: the swatch has no scale; its flecks then come out
// 1 to 3 mm, as a tweed's are). Also the leatherette's colour as photographed, from the swatch's right half.
export function swatchWeave(THREE, img, shade, { mm = 100, n = 1024, contrast = 1 } = {}) {
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  // the cloth's own columns: the photo has a white margin left of it and the leatherette right of it. A column is cloth when
  // its middle third averages between the two (neither near white nor dark brown); the square is taken inside those columns
  const pr = document.createElement('canvas'); pr.width = W; pr.height = 1; const pg = pr.getContext('2d', { willReadFrequently: true });
  pg.drawImage(img, 0, Math.round(H / 3), W, Math.round(H / 3), 0, 0, W, 1);
  const row = pg.getImageData(0, 0, W, 1).data, isCloth = (x) => { const v = (row[x * 4] + row[x * 4 + 1] + row[x * 4 + 2]) / 3; return v > 110 && v < 225; };
  let x0 = 0; while (x0 < W && !isCloth(x0)) x0++; let x1 = x0; while (x1 < W && isCloth(x1)) x1++;
  const inset = Math.round((x1 - x0) * 0.04), side = Math.min(x1 - x0 - 2 * inset, Math.round(H * 0.9));
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, x0 + inset, Math.round((H - side) / 2), side, side, 0, 0, n, n);
  // the blur that evens the light is taken over the square mirrored all round, so its edges have neighbours (a blur of the
  // square alone darkens toward its edges, and dividing by it then lights the tile's seams)
  const big = document.createElement('canvas'); big.width = big.height = 3 * n; const bgg = big.getContext('2d');
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {   // each neighbour cell the square flipped toward it
    bgg.save(); bgg.translate((i + 1) * n + (i ? n : 0), (j + 1) * n + (j ? n : 0)); bgg.scale(i ? -1 : 1, j ? -1 : 1); bgg.drawImage(c, 0, 0); bgg.restore();
  }
  const bl = document.createElement('canvas'); bl.width = bl.height = n; const bg = bl.getContext('2d', { willReadFrequently: true }); bg.filter = 'blur(48px)'; bg.drawImage(big, -n, -n);
  const a = g.getImageData(0, 0, n, n).data, b = bg.getImageData(0, 0, n, n).data, even = new Float32Array(n * n * 3), mean = [0, 0, 0];
  for (let i = 0; i < n * n; i++) for (let k = 0; k < 3; k++) { const v = a[i * 4 + k] / Math.max(1, b[i * 4 + k]); even[i * 3 + k] = v; mean[k] += a[i * 4 + k] / (n * n); }
  const S = hex(shade), tint = S;   // the tile's mean is the shade (calibrated against the sofa's own photos); the swatch keeps only its pattern
  const out = g.createImageData(n, n), h = n / 2, lum = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const w = clamp(Math.min(x, n - 1 - x, y, n - 1 - y) / (n * 0.22), 0, 1), wt = smooth(w), i = y * n + x, j = ((y + h) % n) * n + (x + h) % n, o = i * 4;
    for (let k = 0; k < 3; k++) out.data[o + k] = clamp((1 + (even[i * 3 + k] * wt + even[j * 3 + k] * (1 - wt) - 1) * contrast) * tint[k], 0, 255);
    out.data[o + 3] = 255; lum[i] = (out.data[o] * 0.3 + out.data[o + 1] * 0.59 + out.data[o + 2] * 0.11) / 255;
  }
  g.putImageData(out, 0, 0);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8;
  const nc = document.createElement('canvas'); nc.width = nc.height = n; const ng = nc.getContext('2d'), img2 = ng.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const L = (xx, yy) => lum[((yy + n) % n) * n + (xx + n) % n];
    const dx = (L(x + 1, y - 1) + 2 * L(x + 1, y) + L(x + 1, y + 1)) - (L(x - 1, y - 1) + 2 * L(x - 1, y) + L(x - 1, y + 1));
    const dy = (L(x - 1, y + 1) + 2 * L(x, y + 1) + L(x + 1, y + 1)) - (L(x - 1, y - 1) + 2 * L(x, y - 1) + L(x + 1, y - 1)), k = 1.6;
    let nx = -dx * k, ny = dy * k, nz = 1; const l = Math.hypot(nx, ny, nz), o = (y * n + x) * 4;
    img2.data[o] = (nx / l * 0.5 + 0.5) * 255; img2.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; img2.data[o + 2] = (nz / l * 0.5 + 0.5) * 255; img2.data[o + 3] = 255;
  }
  ng.putImageData(img2, 0, 0);
  const normal = new THREE.CanvasTexture(nc); normal.wrapS = normal.wrapT = THREE.RepeatWrapping; normal.anisotropy = 8;
  // the leatherette as photographed: the median of the swatch's right half
  const lc = document.createElement('canvas'); lc.width = lc.height = 64; const lg = lc.getContext('2d', { willReadFrequently: true });
  lg.drawImage(img, Math.round(W * 0.6), Math.round(H * 0.2), Math.round(W * 0.35), Math.round(H * 0.6), 0, 0, 64, 64);
  const ld = lg.getImageData(0, 0, 64, 64).data, med = [0, 1, 2].map((k) => { const v = []; for (let i = 0; i < 64 * 64; i++) v.push(ld[i * 4 + k]); v.sort((p, q) => p - q); return v[v.length >> 1]; });
  return { map, normal, leather: '#' + med.map((v) => v.toString(16).padStart(2, '0')).join(''), mm };
}
// a soft woven check for the arm-side throws (store photos 1 and 2): cream ground, fine darker and lighter lines
export function checkTex(THREE, shade, mm = 120, size = 1024) {
  const S = hex(shade), ground = mix(S, [236, 226, 214], 0.55), line = mix(S, [104, 80, 66], 0.35), lite = mix(S, [255, 255, 255], 0.75), R = rng(5);
  const t = canvasTex(THREE, size, (g, n) => {
    g.fillStyle = `rgb(${ground})`; g.fillRect(0, 0, n, n);
    const px = n / mm, step = 12 * px;
    for (let k = 0; k < n; k += step) for (const [col, off, wd, a] of [[line, 0, 1.6, 0.75], [line, 3.2, 0.8, 0.5], [lite, 6, 1.6, 0.7]]) {
      g.fillStyle = `rgba(${col},${a})`; g.fillRect(k + off * px, 0, wd * px, n); g.fillRect(0, k + off * px, n, wd * px);
    }
    for (let i = 0; i < mm * mm * 0.6; i++) { g.fillStyle = `rgba(${R() < 0.5 ? line : lite},${0.15 + R() * 0.2})`; g.fillRect(R() * n, R() * n, px * 0.6, px * (1 + R())); }
  });
  t.userData = { mm };
  return t;
}
// the leatherette's grain, as a normal map: a fine pebble of low cells
export function grainNormal(THREE, size = 512) {
  return canvasTex(THREE, size, (g, n) => {
    const h = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * 40, v = y / n * 40; h[y * n + x] = Math.abs(noise3(u, v, 0.5)) * 0.7 + noise3(u * 3, v * 3, 2) * 0.3; }
    const img = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = h[y * n + (x + 1) % n] - h[y * n + (x - 1 + n) % n], dy = h[((y + 1) % n) * n + x] - h[((y - 1 + n) % n) * n + x], s = 2.2;
      let nx = -dx * s, ny = -dy * s, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const o = (y * n + x) * 4; img.data[o] = (nx * 0.5 + 0.5) * 255; img.data[o + 1] = (ny * 0.5 + 0.5) * 255; img.data[o + 2] = (nz * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, false);
}

// wood: long grain streaks along the texture's v (a leg's length, an inlay's height), a few darker lines and pores
export function woodTex(THREE, shade, mm = 300, size = 512) {
  const S = hex(shade), R = rng(17), dk = mix(S, [40, 24, 14], 0.35), lt = mix(S, [255, 236, 210], 0.18);
  const t = canvasTex(THREE, size, (g, n) => {
    g.fillStyle = `rgb(${S})`; g.fillRect(0, 0, n, n);
    for (let i = 0; i < 260; i++) { const x = R() * n, wd = 0.5 + R() * 3; g.fillStyle = `rgba(${R() < 0.6 ? dk : lt},${0.08 + R() * 0.22})`; g.fillRect(x, 0, wd, n); }
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${dk},${0.15 + R() * 0.2})`; g.fillRect(R() * n, R() * n, 0.8, 2 + R() * 6); }
  });
  t.userData = { mm };
  return t;
}
// a fine noise for nubuck's nap and velvet's pile without a scan
function napNormal(THREE, size = 512, k = 90, s0 = 1.2) {
  return canvasTex(THREE, size, (g, n) => {
    const h = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = noise3(x / n * k, y / n * k, 1.3) * 0.6 + noise3(x / n * k * 2.3, y / n * k * 2.3, 4.1) * 0.4;
    const img = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = h[y * n + (x + 1) % n] - h[y * n + (x - 1 + n) % n], dy = h[((y + 1) % n) * n + x] - h[((y - 1 + n) % n) * n + x];
      let nx = -dx * s0, ny = -dy * s0, nz = 1; const l = Math.hypot(nx, ny, nz), o = (y * n + x) * 4;
      img.data[o] = (nx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[o + 2] = (nz / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, false);
}

/** the materials for one sofa. scan(name) loads a scanned fabric's maps ({normal, orm}) or null */
export async function makeLooks(THREE, s, { scan, swatch } = {}) {
  const f = s.looks.fabric, maps = scan && f.scan ? await scan(f.scan).catch(() => null) : null;
  const rep = (t, mm) => { if (!t) return t; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1000 / mm, 1000 / mm); return t; };
  const tint = (c, k) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), k);
  let fabric;
  if (f.kind === 'leather') {   // leatherette: a fine pebble grain, a soft satin sheen off a light coat
    fabric = new THREE.MeshPhysicalMaterial({ name: `cover ${f.id} ${f.shade}`, color: f.colour, roughness: 0.5, normalMap: rep(grainNormal(THREE), f.mm), normalScale: new THREE.Vector2(0.3, 0.3),
      clearcoat: 0.22, clearcoatRoughness: 0.45, specularIntensity: 0.6, vertexColors: true });   // satin, as the store's photos show it
  } else if (f.kind === 'nubuck') {   // nubuck: a sanded nap, matte, lighter where it turns away (its sheen)
    fabric = new THREE.MeshPhysicalMaterial({ name: `cover ${f.id} ${f.shade}`, color: f.colour, roughness: 0.86, normalMap: rep(napNormal(THREE, 512, 70, 0.8), 40), normalScale: new THREE.Vector2(0.25, 0.25),
      sheen: 0.75, sheenRoughness: 0.5, sheenColor: tint(f.colour, 0.3), specularIntensity: 0.3, vertexColors: true });
  } else if (f.kind === 'velvet') {   // velvet: the pile dark face-on and bright at the turn (a strong, tight sheen)
    fabric = new THREE.MeshPhysicalMaterial({ name: `cover ${f.id} ${f.shade}`, color: f.colour, roughness: 0.82, normalMap: maps?.normal ? rep(maps.normal, f.mm) : rep(napNormal(THREE, 512, 120, 0.6), 30), normalScale: new THREE.Vector2(0.35, 0.35),
      sheen: 1, sheenRoughness: 0.32, sheenColor: tint(f.colour, 0.45), specularIntensity: 0.08, vertexColors: true });
  } else {
    // the Capria's cloth from its swatch photo when the page has it, else the drawn melange; a scan for the others
    const own = f.id === 'espresso-weave', sw = own && swatch ? swatchWeave(THREE, swatch.img, f.colour, { mm: f.swatch?.mm, contrast: f.swatch?.contrast }) : null, wv = own ? sw ?? weave(THREE, f.colour) : null;
    const albedo = own ? rep(wv.map, sw?.mm ?? 100) : maps?.albedo ? rep(maps.albedo, f.mm) : null;
    fabric = new THREE.MeshPhysicalMaterial({
      name: `cover ${f.id} ${f.shade}`, color: own ? 0xffffff : f.colour, map: albedo ?? null,
      normalMap: own ? rep(wv.normal, sw?.mm ?? 100) : maps?.normal ? rep(maps.normal, f.mm) : null, normalScale: new THREE.Vector2(own ? 1.1 : 0.9, own ? 1.1 : 0.9),
      roughness: 0.97, specularIntensity: 0.15, sheen: 0.3, sheenRoughness: 0.85, sheenColor: tint(f.colour, 0.2), vertexColors: true,
    });
    if (maps?.orm) { fabric.aoMap = rep(maps.orm, f.mm); fabric.aoMapIntensity = 0.4; }
    fabric.userData.leather = sw?.leather;
  }
  const check = new THREE.MeshPhysicalMaterial({ name: 'fabric check', map: rep(checkTex(THREE, f.colour), 120), normalMap: fabric.normalMap, normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.9, sheen: 0.8, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xf4ece2), vertexColors: true });
  const A = s.looks.accent ?? {};
  let accent;
  if (A.kind === 'wood') accent = new THREE.MeshPhysicalMaterial({ name: 'wood inlay', color: 0xffffff, map: rep(woodTex(THREE, A.colour), 300), roughness: 0.5, clearcoat: 0.45, clearcoatRoughness: 0.35, vertexColors: true });
  else if (A.kind === 'metal') accent = new THREE.MeshPhysicalMaterial({ name: 'steel lattice', color: A.colour, metalness: 0.9, roughness: 0.38 });
  else if (A.kind === 'self' || !A.kind) accent = fabric;
  else {
    const ac0 = fabric.userData.leather && A.id === 'leatherette-brown' ? fabric.userData.leather : A.colour ?? '#4c3127', ac = '#' + new THREE.Color(ac0).multiplyScalar(1.3).getHexString();
    accent = new THREE.MeshPhysicalMaterial({ name: 'leatherette', color: ac, roughness: 0.45, normalMap: rep(grainNormal(THREE), 40), normalScale: new THREE.Vector2(0.35, 0.35),
      clearcoat: 0.05, clearcoatRoughness: 0.7, sheen: 0.2, sheenRoughness: 0.4, sheenColor: tint(ac, 0.3), vertexColors: true });
  }
  const L = s.looks.legs, leg = L.wood
    ? new THREE.MeshPhysicalMaterial({ name: 'legs', color: 0xffffff, map: rep(woodTex(THREE, L.colour), 200), roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4, vertexColors: true })
    : new THREE.MeshPhysicalMaterial({ name: 'legs', color: L.colour, roughness: L.metal ? 0.42 : 0.6, metalness: L.metal ? 0.35 : 0, clearcoat: L.metal ? 0.3 : 0.1, vertexColors: true });
  const metal = A.frame ? new THREE.MeshPhysicalMaterial({ name: 'steel frame', color: A.frame, metalness: 0.9, roughness: 0.36, vertexColors: true })
    : new THREE.MeshPhysicalMaterial({ name: 'badge metal', color: '#c9c4bb', metalness: 1, roughness: 0.32, vertexColors: true });
  return { fabric, check, accent, leg, metal };
}

/* ---------------- the distance fields the baked shading looks through ---------------- */
function sdRoundBox(p, b, r) {
  const q = [Math.abs(p[0]) - b[0] + r, Math.abs(p[1]) - b[1] + r, Math.abs(p[2]) - b[2] + r];
  return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(q[0], q[1], q[2]), 0) - r;
}

/** the sofa as a three.js group in metres, its origin at the floor under its centre, the front facing +Z */
export function sofaGroup(THREE, s, M, { ao = true } = {}) {
  const root = new THREE.Group(), g = new THREE.Group(); root.add(g); root.name = s.name;
  g.scale.setScalar(0.001);
  const X = (x) => x - s.W / 2, Z = (z) => s.D / 2 - z, fields = [], meshes = [];
  const matOf = (k) => ({ fabric: M.fabric, check: M.check, accent: M.accent, metal: M.metal, leg: M.leg })[k] ?? M.fabric;
  const add = (geo, mat, part, place) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; m.name = part.id; m.userData.field = mat === M.leg || mat === M.metal ? -1 : fields.length; place(m); g.add(m); meshes.push(m); return m; };
  // a part's frame: centred on its box, leaned about its bottom-back edge and tilted about its depth
  const frame = (p) => {
    const [x0, y0, z0, x1, y1, z1] = p.box, o = new THREE.Object3D();
    // leaned about its bottom back edge (a throw against the back) or its bottom front edge (a back cushion, its foot on the seat)
    const front = p.lean?.about === 'bottom-front';
    if (p.lean) { o.position.set(X((x0 + x1) / 2), y0, Z(front ? z0 : z1)); o.rotation.x = -p.lean.deg * Math.PI / 180; o.rotation.z = (p.tilt ?? 0) * Math.PI / 180; }
    else o.position.set(X((x0 + x1) / 2), (y0 + y1) / 2, Z((z0 + z1) / 2));
    o.updateMatrix();
    const inner = new THREE.Vector3(0, p.lean ? (y1 - y0) / 2 : 0, p.lean ? (front ? -1 : 1) * (z1 - z0) / 2 : 0); // the box's centre in the frame
    return { matrix: o.matrix.clone(), inner, size: [x1 - x0, y1 - y0, z1 - z0] };
  };
  const placeIn = (f) => (m) => { m.matrixAutoUpdate = false; m.matrix.copy(f.matrix).multiply(new THREE.Matrix4().makeTranslation(f.inner.x, f.inner.y, f.inner.z)); };
  const field = (f, half, r) => { const inv = f.matrix.clone().multiply(new THREE.Matrix4().makeTranslation(f.inner.x, f.inner.y, f.inner.z)).invert(); fields.push({ inv, half, r }); };
  // a welt follows its part's lean out (flare), as the cord sewn into the seam does
  const shear = (geo, sh, yc, hw = 1e9) => { if (!sh?.flare) return geo; const P = geo.attributes.position, F = sh.flare; for (let i = 0; i < P.count; i++) { const t = clamp((P.getY(i) + yc - F.y0) / (F.y1 - F.y0), 0, 1), k = F.inner ? clamp((1 - F.out * P.getX(i) / hw) / 2, 0, 1) : 1; P.setX(i, P.getX(i) + F.out * F.dx * t ** 1.6 * k); } geo.computeVertexNormals(); return geo; };
  let seed = 1;
  const drawn = {};   // each soft part's shape as drawn, so what is laid on it (the Martha's inlays) follows its surface
  for (const p of s.parts) {
    const f = frame(p), [w, h, d] = f.size, mat = matOf(p.mat);
    if (p.kind === 'softbox' || p.kind === 'cushion') {
      const yc = p.lean ? 0 : (p.box[1] + p.box[4]) / 2, sh = p.shape ?? { radius: 30 };
      const so = { ...sh, yc, seed: seed++ * 37, res: p.mat === 'accent' || p.mat === 'metal' ? 8 : 14 };
      const geo = softBox(THREE, w, h, d, so);
      add(geo, mat, p, placeIn(f));
      if (p.strap) { const sg = strapGeo(THREE, w, h, d, so, p.strap); add(sg, M.accent, { id: `${p.id}-strap` }, placeIn(f)); }
      if (p.button) {   // the button in a tuft: a small cloth-covered dome sitting in its dimple
        const { p: bp, dir } = geo.userData.S.at([p.button.u * w / 2, p.button.v * h / 2, d / 2], [0, 0, 1]);
        add(new THREE.SphereGeometry(11, 20, 12).scale(1, 1, 0.45), M.fabric, { id: `${p.id}-button` }, (m) => { placeIn(f)(m); m.matrix.multiply(new THREE.Matrix4().makeTranslation(bp[0] + dir[0] * 2, bp[1] + dir[1] * 2, bp[2] + dir[2] * 2)); });
      }
      // the welt cords (piping): round a boxed cushion's top and bottom panels, a back's face, an arm's front
      const r = Math.min(sh.radius ?? 30, w / 2 - 1, h / 2 - 1, d / 2 - 1), cord = 3.4, k = r * (1 - Math.SQRT1_2);
      for (const sd of p.welt ? p.seams ?? [] : []) {
        let tube;
        if (sd === 'top' || sd === 'bottom') { tube = weltLoop(THREE, w - 2 * k, d - 2 * k, Math.max(4, r - k), 0, cord); tube.translate(0, (sd === 'top' ? 1 : -1) * (h / 2 - k), 0); }
        else if (sd === 'front' || sd === 'back') { tube = weltLoop(THREE, w - 2 * k, h - 2 * k, Math.max(4, r - k), 0, cord); tube.rotateX(Math.PI / 2); tube.translate(0, 0, (sd === 'front' ? 1 : -1) * (d / 2 - k + (sd === 'front' ? (sh.crown?.z ?? 0) * 0.15 : 0))); }
        if (tube) add(shear(tube, sh, yc, w / 2), mat, { id: `${p.id}-welt-${sd}` }, placeIn(f));
      }
      field(f, [w / 2, h / 2, d / 2], sh.radius ?? 30);   // after its welts, so they share the part's own field
      drawn[p.id] = { S: geo.userData.S, f, w, h, d, yc, field: fields.length - 1 };
    } else if (p.kind === 'inlay') {   // a curved wood inlay laid on its arm's front, following the arm's surface
      const A = drawn[p.on]; if (!A) continue;
      add(inlayGeo(THREE, A, p), M.accent, p, placeIn(A.f)).userData.field = A.field;
    } else if (p.kind === 'pillow') {
      const t = d, F = pillowSurface(w, h, t, seed++ * 1.7), m = p.mat === 'check' ? M.check : M.fabric;
      // the pillow stands in its box: its face toward +Z (the room), so its sheets are along Z
      add(pillowGeo(THREE, F), m, p, placeIn(f));
      add(pillowPiping(THREE, F, p.piping === 'accent' ? 8 : 2.8), p.piping === 'accent' ? M.accent : m, { id: `${p.id}-piping` }, placeIn(f));
      if (p.band === 'accent') add(pillowGeo(THREE, F, 0.12, 0.34, 1.6, 44), M.accent, { id: `${p.id}-band` }, placeIn(f));
      field(f, [w / 2 * 0.92, h / 2 * 0.92, t / 2 * 0.7], t / 2 * 0.7);
    } else if (p.kind === 'panel') {
      const geo = panelGeo(THREE, d, h, w, p.radius, 10); geo.rotateY((p.side === 'L' ? -1 : 1) * Math.PI / 2);   // its padded face outward
      add(geo, M.accent, p, placeIn(f));
      field(f, [w / 2, h / 2, d / 2], Math.min(p.radius, w / 2));
    } else if (p.kind === 'badge') {   // the maker's tab: a small leatherette tag with a metal plate
      add(panelGeo(THREE, w, h, d, 6, 6), M.accent, p, placeIn(f));
      add(new THREE.BoxGeometry(w * 0.6, h * 0.22, 2), M.metal, { id: 'badge-plate' }, (m) => { m.position.set(X((p.box[0] + p.box[3]) / 2), (p.box[1] + p.box[4]) / 2, Z(p.box[2]) + 1); });
    } else if (p.kind === 'leg-v') {   // the outer bar upright, the inner bar down to meet it at the floor; a plate under the base
      const [x0, , z0, x1, y1, z1] = p.box, [bw, bt] = p.bar, zc = Z((z0 + z1) / 2), xo = X(p.out < 0 ? x0 : x1), xi = X(p.out < 0 ? x1 : x0);
      const bar = (a, b) => { const len = a.distanceTo(b), dir = b.clone().sub(a).normalize(); return add(new THREE.BoxGeometry(bw, bt, len + bw * 0.4, 1, 1, 1), M.leg, p, (mm) => {
        mm.position.copy(a).add(b).multiplyScalar(0.5); mm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir); }); };   // its 24 mm face to the front, 8 mm deep
      const foot = new THREE.Vector3(xo - p.out * bw / 2, 4, zc);
      bar(new THREE.Vector3(xo - p.out * bw / 2, y1 - 3, zc), foot); bar(new THREE.Vector3(xi + p.out * bw / 2, y1 - 3, zc), foot);
      add(new THREE.BoxGeometry(Math.abs(xi - xo), 4, 40), M.leg, { id: `${p.id}-plate` }, (m) => m.position.set((xo + xi) / 2, y1 - 2, zc));
    } else if (p.kind === 'leg-taper' || p.kind === 'leg-splay') {   // a turned leg, upright or splayed out from its top
      const [x0, y0, z0, x1, y1, z1] = p.box, top = new THREE.Vector3(X((x0 + x1) / 2), y1, Z((z0 + z1) / 2)), len = y1 - y0;
      const foot = top.clone().add(new THREE.Vector3(0, -len, 0));
      if (p.splay) { const t = Math.tan(p.splay.deg * Math.PI / 180) * len; foot.x += p.splay.sx * t * 0.75; foot.z -= p.splay.sz * t * 0.75; }
      const dir = top.clone().sub(foot), L2 = dir.length();
      add(new THREE.CylinderGeometry((x1 - x0) / 2, p.foot / 2, L2, 28, 4), M.leg, p, (m) => { m.position.copy(top).add(foot).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()); });
    } else if (p.kind === 'lattice') {   // a metal plate pierced in a diamond lattice (the Cassidy's arm panels): a frame and its bars
      const fr = new THREE.Group(), t = 5, n = Math.max(3, Math.round(h / (w * 0.9)));
      const bar = (bw, bh, x, y, rot = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, t), M.accent); m.position.set(x, y, 0); m.rotation.z = rot; m.castShadow = true; fr.add(m); };
      bar(w, 3, 0, h / 2 - 1.5); bar(w, 3, 0, -h / 2 + 1.5); bar(3, h, -w / 2 + 1.5, 0); bar(3, h, w / 2 - 1.5, 0);
      const cell = h / n, diag = Math.hypot(w, cell), ang = Math.atan2(cell, w);
      for (let k = 0; k < n; k++) { const y = -h / 2 + cell * (k + 0.5); bar(diag, 2.2, 0, y, ang); bar(diag, 2.2, 0, y, -ang); }
      const back = new THREE.Mesh(new THREE.BoxGeometry(w - 4, h - 4, 1), new THREE.MeshStandardMaterial({ color: 0x2b2c2a, roughness: 0.8 })); back.position.z = -t / 2; fr.add(back);
      fr.position.set(X((p.box[0] + p.box[3]) / 2), (p.box[1] + p.box[4]) / 2, Z(p.box[2]) - t / 2 + 2); g.add(fr);
    } else if (p.kind === 'leg-block') {
      add(softBox(THREE, w, h, d, { radius: 6, res: 10 }), M.leg, p, placeIn(f));
    }
  }
  if (ao) bakeShade(THREE, g, meshes, fields);
  return root;
}

/* ---------------- baked shading: each vertex looks out along its normal through the parts and the floor ---------------- */
function bakeShade(THREE, g, meshes, fields) {
  g.updateMatrixWorld(true);
  const toG = new THREE.Matrix4().copy(g.matrixWorld).invert(), v = new THREE.Vector3(), n = new THREE.Vector3(), q = new THREE.Vector3(), nm = new THREE.Matrix3();
  let self = -1;
  const sdf = (x, y, z) => {
    let d = y; // the floor
    for (let i = 0; i < fields.length; i++) {
      if (i === self) continue;   // a part doesn't shade itself through its own (approximate) shape
      const f = fields[i];
      q.set(x, y, z).applyMatrix4(f.inv);
      const s = sdRoundBox([q.x, q.y, q.z], f.half, Math.min(f.r, ...f.half));
      if (s < d) d = s;
    }
    return d;
  };
  const steps = [10, 22, 40, 70, 110];
  for (const m of meshes) {
    const geo = m.geometry, P = geo.attributes.position, N = geo.attributes.normal, col = new Float32Array(P.count * 3);
    self = m.userData.field;
    m.updateMatrixWorld(true);   // never updateMatrix(): the parts' matrices are set by hand (matrixAutoUpdate off)
    const mw = new THREE.Matrix4().multiplyMatrices(toG, m.matrixWorld); nm.getNormalMatrix(mw);
    for (let i = 0; i < P.count; i++) {
      v.set(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(mw); n.set(N.getX(i), N.getY(i), N.getZ(i)).applyMatrix3(nm).normalize();
      let occ = 0, wsum = 0;
      for (let k = 0; k < steps.length; k++) {
        const dd = steps[k], s = sdf(v.x + n.x * dd, v.y + n.y * dd, v.z + n.z * dd), wgt = 1 / (k + 1);
        occ += clamp((dd - s) / dd, 0, 1) * wgt; wsum += wgt;
      }
      const a = clamp(1 - 0.8 * occ / wsum, 0.4, 1);
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = a;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  }
}
