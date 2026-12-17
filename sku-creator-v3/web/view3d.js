// SKU Creator V3: copied from the Base Unit Lab (web/view3d.js, 10 Dec 2026). V3 keeps its own copy; since loop K2 it also
// draws a full top (its groove underneath), fillers, a blind corner panel and its return, a bottle pull-out's rack, wicker
// baskets and the corner fittings (Hettich's Magic Corner and CargoMan, drawn as their trays: not the makers' models);
// since loop K6 the L corner, its folding door and Hettich's three-quarter carousel. The fittings move as Hettich's own
// videos show them (10 Dec 2026), drawn from those, not from the makers' drawings.
// Base Unit Lab: the unit in 3D, high definition. Every board is drawn as it is made: a decor skin on each face of its
// core (so a cut edge shows the core between two thin lines), the side panels' groove for the back and any notches cut
// out of them, the 6 mm back sitting in that groove, every hole where it is drilled, and the fittings on their holes.
// A section cuts the box at any height and fills the cut (each board's inside drawn flat), so 16 mm and 6 mm read at a
// glance. Built from src/unit.mjs's model; nothing here decides a number.
import * as THREE from '/vendor/three.module.js';
import { OrbitControls } from '/vendor/OrbitControls.js';

import { HOLE_COLOURS } from '/sheets.js';
import { loadPart, splitGeometry } from '/cadmesh.js';
// Hettich's own CAD (docs/hardware.md): the Sensys 8645i hinge and its cross mounting plate, meshed by scripts/cad-mesh.mjs.
// The hinge's frame: the cup's centre on the door's back face, Y into the cabinet (cup at Y < 0), X towards the door's
// middle, Z up. The plate's: X off the side panel's face, Y along the depth with its screws at 0, Z up. Split for the
// door's swing: the cup, flange and boss (Y < 4) turn with the door; the arm stays on the plate.
const SENSYS = await loadPart('hettich-sensys-8645i').catch(() => null), PLATE = await loadPart('hettich-cross-plate-9075063').catch(() => null);
const SENSYS_SPLIT = SENSYS ? splitGeometry(SENSYS.geometry, (c) => c[1] < 4) : null;
// the drawer sides from Hettich's CAD (docs/hardware.md): each file a left and right pair, split by side. InnoTech Atira's
// 70 mm side (NL 470) at its own height, its length fitted to the runner; AvanTech YOU's 101 and 187 mm sides (NL 400), the
// nearer one fitted to the drawer's height and length. Without the files the drawn sides stand in.
const CAD_SIDES = {};
for (const [k, id] of [['innotech', 'hettich-innotech-atira-side-70-470'], ['avantech101', 'hettich-avantech-you-side-101'], ['avantech187', 'hettich-avantech-you-side-187']]) {
  const part = await loadPart(id).catch(() => null);
  if (part) { const [r, l] = splitGeometry(part.geometry, (c) => c[0] > 0); for (const g of [l, r]) g.computeBoundingBox(); CAD_SIDES[k] = { L: r, R: l }; } // turned to face the front, the maker's x > 0 half is the left
}
// Hettich's Duo Lift from its CAD (Duo Lift 18, the shape HomeLane's Duo Lift 15 shares): drawn at 750 inside, so stretched
// to the bay (the right housing and the rail's right end move over, the pull rod to the middle). The maker's frame: x across
// the bay from the left housing's outer face, y front to back from the housing's front edge (-17), z up (the housing's top 273).
const LIFT_CAD = await loadPart('hettich-duo-lift-18').catch(() => null);
function liftCad(parent, { x0, w, top, front }, color) {
  const P = LIFT_CAD.geometry.getAttribute('position').array, a = new Float32Array(P.length), k = w - 750;
  for (let i = 0; i < P.length; i += 3) { const x = P[i]; a[i] = x0 + x + (x > 450 ? k : x > 300 ? k / 2 : 0); a[i + 1] = top + (P[i + 2] - 273); a[i + 2] = front - (P[i + 1] + 17); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); g.setIndex(LIFT_CAD.geometry.getIndex()); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide })); parent.add(m); return m;
}
/** a maker's part fitted into a box: turned half round the vertical (its y runs front to back), then scaled to fill it */
function fitCad(parent, geo, [x0, y0, z0, x1, y1, z1], color, metal) {
  const b = geo.boundingBox, sx = (x1 - x0) / (b.max.x - b.min.x || 1), sy = (y1 - y0) / (b.max.z - b.min.z || 1), sz = (z1 - z0) / (b.max.y - b.min.y || 1);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, metalness: metal, roughness: 0.4, side: THREE.DoubleSide }));
  m.matrixAutoUpdate = false;
  // world x = x0 + (max.x - X) sx, world y = y0 + (Z - min.z) sy, world z = z1 - (Y - min.y) sz
  m.matrix.set(-sx, 0, 0, x0 + b.max.x * sx, 0, 0, sy, y0 - b.min.z * sy, 0, -sz, 0, z1 + b.min.y * sz, 0, 0, 0, 1);
  parent.add(m); return m;
}
const C = { wicker: 0xb98d4f, wickerDark: 0x8a6634, grey: 0x55595f, chrome: 0xc9ced4, white: 0xf2f0ec, lam: 0xe9e4db, core: 0xc4a477, band: 0xd6cfc2, backLam: 0xf3f0ea, backCore: 0xb9a17e, front: 0x6b4a33, frontBand: 0x5e412d, frontBack: 0xe9e4db, alu: 0xcfd3d8, aluDark: 0x60656c, steel: 0x9ba1a9, metalSide: 0xb7bdc5, wood: 0xdcc6a2, leg: 0x34363a, hole: 0x1c1c1c };

export function createView(host, labelsEl) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, logarithmicDepthBuffer: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.localClippingEnabled = true;
  host.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 30000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.12;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc8bc, 2.1));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(1500, 2600, 2200); scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, 0.7); fill.position.set(-1800, 900, -600); scene.add(fill);
  const mat = {}, M = (name, make) => (mat[name] ??= make());
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0, ...o });
  // the default front on every unit: glossy brown laminate (PD, 11 Dec 2026), a clear coat over the colour
  const glossy = (color) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 });
  const cap = (color) => M(`cap${color}`, () => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  const section = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  let root = null, model = null, opts = {}, groups = {}, labels = [], movers = [], placed = null;

  const resize = () => { const r = host.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(host); resize();

  // ---------- builders
  const dispose = (o) => o.traverse((x) => { x.geometry?.dispose(); });
  /** a solid box between two corners, in one material; in a section, a flat face over its cut in its own colour (so the
   *  cut reads like a drawing: each skin, each core, each groove) */
  function box(g, x0, y0, z0, x1, y1, z1, color, o = {}) {
    if (x1 - x0 <= 0.01 || y1 - y0 <= 0.01 || z1 - z0 <= 0.01) return null;
    const geo = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    const m = new THREE.Mesh(geo, o.material ?? M(`s${color}${o.metal ?? ''}`, () => std(color, o.metal ? { metalness: o.metal, roughness: 0.35 } : {})));
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    g.add(m);
    const cut = opts.cut ?? 0;
    if (opts.view === 'section' && y0 < cut && y1 > cut) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), cap(o.capColor ?? color));
      c.rotation.x = -Math.PI / 2; c.position.set((x0 + x1) / 2, cut - 0.01, (z0 + z1) / 2); g.add(c);
    }
    if (o.tag) m.userData.tag = o.tag;
    return m;
  }
  function lines(g, segs, color = 0x5e574c, opacity = 0.55) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(segs.flat(), 3));
    g.add(new THREE.LineSegments(geo, M(`l${color}${opacity}`, () => new THREE.LineBasicMaterial({ color, transparent: true, opacity }))));
  }
  /** a rectangle's outline in 3D: four corners */
  const rect = (a, b, c, d) => [[...a, ...b], [...b, ...c], [...c, ...d], [...d, ...a]];
  /** loop WF: a front in its front type, from z0 out to z0 + t. A board in its face and band (a membrane wrapped, its routed
   *  line; a mirror on its board), or an aluminium frame round its glass, seen through in its tint, frost or flutes; then
   *  its pull, where it takes one */
  function finishFront(g, f, x0, y0, z0, x1, y1, t) {
    const F = f.finish, L = F.look ?? {};
    if (F.kind === 'frame') {
      const a = F.frame?.face ?? 45, al = { metal: 0.35, noCap: true }, fc = L.frame ?? C.alu; // silver: at 0.85 with nothing to reflect it reads near black (PD, 11 Dec 2026: no black unless picked)
      box(g, x0, y0, z0, x0 + a, y1, z0 + t, fc, al); box(g, x1 - a, y0, z0, x1, y1, z0 + t, fc, al);
      box(g, x0 + a, y0, z0, x1 - a, y0 + a, z0 + t, fc, al); box(g, x0 + a, y1 - a, z0, x1 - a, y1, z0 + t, fc, al);
      const G = F.glass, gl = G.look, zc = z0 + t / 2;
      box(g, x0 + a, y0 + a, zc - G.mm / 2, x1 - a, y1 - a, zc + G.mm / 2, 0, { material: M(`glass:${G.id}`, () => std(gl.color, { transparent: true, opacity: gl.opacity, roughness: gl.rough, metalness: 0.1, depthWrite: false })), noCap: true });
      if (gl.fluted) { const segs = []; for (let x = x0 + a + 12; x < x1 - a; x += 12) segs.push([x, y0 + a, zc + G.mm / 2 + 0.3, x, y1 - a, zc + G.mm / 2 + 0.3]); lines(g, segs, 0x8ea2a5, 0.55); }
    } else {
      const face = M(`face:${F.id}`, () => std(L.face, { roughness: Math.max(0.05, 0.75 - 0.7 * (L.gloss ?? 0)) }));
      const band = M(`band:${F.id}`, () => std(f.edge?.band ? L.band : L.face, { roughness: 0.5 })), back = M('fk', () => std(C.frontBack));
      if (L.mirror) {
        // the board, banded, faced in prelam; the 4 mm mirror stuck on it, 5 in from each edge
        const lam = M('face:prelam-under', () => std(0xece7de, { roughness: 0.7 }));
        box(g, x0, y0, z0, x1, y1, z0 + t - 4, 0, { material: [band, band, band, band, lam, back], capColor: C.frontBand });
        box(g, x0 + 5, y0 + 5, z0 + t - 4, x1 - 5, y1 - 5, z0 + t, 0, { material: M('mirror', () => std(0xcfd8db, { roughness: 0.12, metalness: 0.3 })) /* no room to reflect here: a pale silver, not black */, noCap: true });
      } else box(g, x0, y0, z0, x1, y1, z0 + t, 0, { material: [band, band, band, band, face, back], capColor: L.band ?? C.frontBand });
      if (L.routed && x1 - x0 > 160 && y1 - y0 > 160) lines(g, rect([x0 + 60, y0 + 60, z0 + t + 0.3], [x1 - 60, y0 + 60, z0 + t + 0.3], [x1 - 60, y1 - 60, z0 + t + 0.3], [x0 + 60, y1 - 60, z0 + t + 0.3]), 0x8a7f6c, 0.7);
    }
    const p = f.pull; if (p) {
      const al = { metal: 0.85, noCap: true };
      if (p.vertical) { const left = Math.abs(p.x - x0) < 1; box(g, left ? x0 : x1 - 16, y0, z0 + t - 1, left ? x0 + 16 : x1, y1, z0 + t + 4, C.aluDark, al); }
      else box(g, x0, y1 - 16, z0 + t - 1, x1, y1, z0 + t + 4, C.aluDark, al);
    }
  }

  /** a side panel: skins and core, the groove in its inner face, a notch wherever a Gola channel passes, the front edge banded */
  function sidePanel(g, m, s) {
    const { t, H, D } = m, sd = m.side[s], sk = opts.skin, band = opts.band, gd = sd.groove.depth, sf = m.sideFrom ?? 0; // loop K5: a side run on to the floor starts below 0
    const X = (u) => (s === 'L' ? u : m.W - u); // u: mm from the panel's outer face
    const gz0 = D - sd.groove.u1, gz1 = D - sd.groove.u0;
    const cuts = [sf, H, ...sd.notches.flatMap((n) => [n.v0, n.v1])].filter((v) => v >= sf && v <= H).sort((a, b) => a - b);
    const layers = [[0, sk, C.lam, false], [sk, t - gd, C.core, false], [t - gd, t - sk, C.core, true], [t - sk, t, C.lam, true]];
    for (let i = 0; i + 1 < cuts.length; i++) {
      const y0 = cuts[i], y1 = cuts[i + 1]; if (y1 - y0 < 0.01) continue;
      const notch = sd.notches.find((n) => y0 >= n.v0 - 0.01 && y1 <= n.v1 + 0.01);
      const zEnd = notch ? D - notch.depth : D - band;
      for (const [a, b, col, grooved] of layers) {
        const [xa, xb] = [X(a), X(b)].sort((p, q) => p - q);
        for (const [za, zb] of grooved ? [[0, gz0], [gz1, zEnd]] : [[0, zEnd]]) box(g, xa, y0, za, xb, y1, zb, col);
      }
      if (!notch) { const [xa, xb] = [X(0), X(t)].sort((p, q) => p - q); box(g, xa, y0, D - band, xb, y1, D, C.band); }
    }
    // its outline: front edge stepped at the notches, both faces, the groove's mouth at the top and bottom edges
    const prof = [[0, sf]];
    prof.push([D, sf]);
    for (const n of [...sd.notches].sort((a, b) => a.v0 - b.v0)) { prof.push([D, n.v0], [D - n.depth, n.v0], [D - n.depth, n.v1], [D, n.v1]); }
    prof.push([D, H], [0, H]);
    const segs = [];
    for (const u of [0, t]) for (let i = 0; i < prof.length; i++) { const p = prof[i], q = prof[(i + 1) % prof.length]; segs.push([X(u), p[1], p[0], X(u), q[1], q[0]]); }
    for (const p of prof) segs.push([X(0), p[1], p[0], X(t), p[1], p[0]]);
    for (const y of [sf, H]) if (gd) segs.push(...rect([X(t - gd), y, gz0], [X(t), y, gz0], [X(t), y, gz1], [X(t - gd), y, gz1]));
    lines(g, segs);
  }
  /** a horizontal board (bottom, rails, shelf): skins top and bottom, an optional groove in its top face, its front edge banded */
  function flatPanel(g, p, o = {}) {
    const [x0, y0, z0, x1, y1, z1] = p.box, sk = opts.skin, band = o.band ? opts.band : 0, t = y1 - y0;
    const gd = p.groove?.depth ?? 0, gz0 = p.groove?.z0, gz1 = p.groove?.z1;
    const layers = p.groove?.under
      ? [[0, sk, C.lam, true], [sk, gd, C.core, true], [gd, t - sk, C.core, false], [t - sk, t, C.lam, false]]
      : [[0, sk, C.lam, false], [sk, gd ? t - gd : t - sk, C.core, false], ...(gd ? [[t - gd, t - sk, C.core, true]] : []), [t - sk, t, C.lam, !!gd]];
    for (const [a, b, col, grooved] of layers) for (const [za, zb] of grooved ? [[z0, gz0], [gz1, z1 - band]] : [[z0, z1 - band]]) box(g, x0, y0 + a, za, x1, y0 + b, zb, col);
    if (band) box(g, x0, y0, z1 - band, x1, y1, z1, C.band);
    lines(g, [...rect([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]), ...rect([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]), [x0, y0, z0, x0, y1, z0], [x1, y0, z0, x1, y1, z0], [x0, y0, z1, x0, y1, z1], [x1, y0, z1, x1, y1, z1]]);
  }
  /** a vertical board standing front to back (a centre partition): skins on both faces, its front edge banded */
  function vertPanel(g, p) {
    const [x0, y0, z0, x1, y1, z1] = p.box, sk = opts.skin, band = opts.band;
    box(g, x0, y0, z0, x0 + sk, y1, z1 - band, C.lam); box(g, x0 + sk, y0, z0, x1 - sk, y1, z1 - band, C.core); box(g, x1 - sk, y0, z0, x1, y1, z1 - band, C.lam);
    box(g, x0, y0, z1 - band, x1, y1, z1, C.band);
    lines(g, [...rect([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]), ...rect([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]), ...rect([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0])]);
  }
  /** a board on edge running side to side (an upright rail): skins on its front and back faces, its top edge banded */
  function uprightPanel(g, p) {
    const [x0, y0, z0, x1, y1, z1] = p.box, sk = opts.skin;
    box(g, x0, y0, z0, x1, y1, z0 + sk, C.lam); box(g, x0, y0, z0 + sk, x1, y1, z1 - sk, C.core); box(g, x0, y0, z1 - sk, x1, y1, z1, C.lam);
    lines(g, [...rect([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]), ...rect([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]), [x0, y1, z0, x0, y1, z1], [x1, y1, z0, x1, y1, z1], [x0, y0, z0, x0, y0, z1], [x1, y0, z0, x1, y0, z1]]);
  }
  function backPanel(g, p) {
    const [x0, y0, z0, x1, y1, z1] = p.box, sk = Math.min(opts.skin, (z1 - z0) / 4);
    box(g, x0, y0, z0, x1, y1, z0 + sk, C.backLam); box(g, x0, y0, z0 + sk, x1, y1, z1 - sk, C.backCore); box(g, x0, y0, z1 - sk, x1, y1, z1, C.backLam);
    lines(g, [...rect([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]), ...rect([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0])]);
  }
  /** a hole: a dark disc on the face it is drilled in, ringed in its purpose's colour */
  const Z = new THREE.Vector3(0, 0, 1);
  function hole(g, at, n, dia, purpose) {
    const r = dia / 2, nn = new THREE.Vector3(...n).normalize();
    const d = new THREE.Mesh(M(`c${r}`, () => new THREE.CircleGeometry(r, 28)), M('hole', () => new THREE.MeshBasicMaterial({ color: C.hole, side: THREE.DoubleSide })));
    d.position.set(...at).addScaledVector(nn, 0.08); d.quaternion.setFromUnitVectors(Z, nn); g.add(d);
    if (opts.purpose) { const ring = new THREE.Mesh(M(`r${r}`, () => new THREE.RingGeometry(r, r + Math.max(0.8, r * 0.18), 28)), M(`h${purpose}`, () => new THREE.MeshBasicMaterial({ color: HOLE_COLOURS[purpose] ?? '#c00', side: THREE.DoubleSide }))); ring.position.copy(d.position).addScaledVector(nn, 0.02); ring.quaternion.copy(d.quaternion); g.add(ring); }
  }
  function cyl(g, a, b, r, color, metal = 0.5) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), len = va.distanceTo(vb);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 24), M(`m${color}${metal}`, () => std(color, { metalness: metal, roughness: 0.35 })));
    m.position.copy(va).add(vb).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize()); g.add(m); return m;
  }
  /** a flat link whose ends are set each frame (its width upright): returns set(a, b) */
  function bar(g, w, th, color) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(th, w, 1), M(`m${color}0.85`, () => std(color, { metalness: 0.85, roughness: 0.3 }))); g.add(m);
    const va = new THREE.Vector3(), vb = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), mx = new THREE.Matrix4();
    return (a, b) => { va.set(...a); vb.set(...b); m.position.copy(va).add(vb).multiplyScalar(0.5); m.scale.z = Math.max(0.01, va.distanceTo(vb)) + 4; m.quaternion.setFromRotationMatrix(mx.lookAt(vb, va, up)); };
  }
  // ---------- shaped trays (the fittings): a plan outline as [x, z] points, laid flat and given a height
  /** a rounded rectangle's outline */
  const roundRect = (x0, z0, x1, z1, r) => { const out = [], q = 6; for (const [cx, cz, a0] of [[x1 - r, z0 + r, -90], [x1 - r, z1 - r, 0], [x0 + r, z1 - r, 90], [x0 + r, z0 + r, 180]]) for (let i = 0; i <= q; i++) { const a = ((a0 + (90 * i) / q) * Math.PI) / 180; out.push([cx + r * Math.cos(a), cz + r * Math.sin(a)]); } return out; };
  /** an S-shaped (kidney) shelf, centred on its waist: L long, wd wide, its waist k of its width; rounded ends */
  const kidney = (L, wd, k) => { const n = 40, out = [], half = (u) => (wd / 2) * (1 - (1 - k) * Math.exp(-((u / (0.2 * L)) ** 2))), r = wd / 2, a = L / 2 - r;
    for (let i = 0; i <= n; i++) { const u = -a + (2 * a * i) / n; out.push([u, -half(u)]); }
    for (let i = 1; i < 12; i++) { const t = -Math.PI / 2 + (Math.PI * i) / 12; out.push([a + r * Math.cos(t) * 1, r * Math.sin(t) * (half(a) / r)]); }
    for (let i = n; i >= 0; i--) { const u = -a + (2 * a * i) / n; out.push([u, half(u) * (u > 0 ? 1 : 1)]); }
    for (let i = 1; i < 12; i++) { const t = Math.PI / 2 + (Math.PI * i) / 12; out.push([-a + r * Math.cos(t), r * Math.sin(t) * (half(-a) / r)]); }
    return out; };
  /** a three-quarter round tray: centred on its bearing, the quarter between +x and +z cut out */
  const threeQuarter = (R, inset = 0) => { const out = [[inset ? -inset : 0, inset ? -inset : 0]], r = R - inset, d = inset ? Math.asin(Math.min(0.99, inset / r)) : 0; for (let i = 0; i <= 54; i++) { const a = Math.PI / 2 + d + ((1.5 * Math.PI - 2 * d) * i) / 54; out.push([r * Math.cos(a), r * Math.sin(a)]); } return out; };
  /** an outline (with an optional hole) laid flat at height y, h thick */
  function slab(g, pts, hole, y, h, color, metal = 0) {
    const sh = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
    if (hole) sh.holes.push(new THREE.Path(hole.map(([x, z]) => new THREE.Vector2(x, -z))));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 4 }), M(`x${color}${metal}`, () => std(color, { metalness: metal, roughness: metal ? 0.3 : 0.6, side: THREE.DoubleSide })));
    m.rotation.x = -Math.PI / 2; m.position.y = y; g.add(m); return m;
  }
  /** a tray: its floor and a rim round it, from a rounded rectangle [x0, z0, x1, z1, r] */
  function tray(g, [x0, z0, x1, z1, r], y, rim, color, metal = 0) {
    slab(g, roundRect(x0, z0, x1, z1, r), null, y, 8, color, metal);
    slab(g, roundRect(x0, z0, x1, z1, r), roundRect(x0 + 5, z0 + 5, x1 - 5, z1 - 5, r - 5), y + 8, rim, color, metal);
  }
  const label = (g, pos, text, big = false) => { const a = new THREE.Object3D(); a.position.set(...pos); g.add(a); labels.push({ a, text, big }); };

  // ---------- the scene for a model
  // one unit, or (the canvas) many side by side: each in its own group at its place, its parts keyed by its index
  function build() {
    if (root) { scene.remove(root); dispose(root); }
    root = new THREE.Group(); scene.add(root); groups = {}; labels = []; movers = [];
    const list = placed ?? [{ m: model, x: 0, y: 0, z: 0 }];
    list.forEach((u, i) => { const sub = new THREE.Group(); sub.position.set(u.x, u.y, u.z); root.add(sub); (u.m.kind === 'L' ? buildL : buildUnit)(u, sub, i, !!placed); });
    applyState();
  }
  // ---------- loop K6: the L corner. Its end panels and backs as boards, the bottom, top and shelves as L-shaped boards;
  // the folding door: leaf B folds flat onto leaf A, then the pair swings open on A's hinges (Hettich's video of its
  // three-quarter carousel); then the carousel's trays turn, each on its own bearing (no centre pole), one after the other
  function buildL(u, sub, idx, many) {
    const m = u.m, { W, H, t, tb, tf } = m, D = m.depth, sk = opts.skin, band = opts.band;
    const G = (id) => (groups[`${idx}:${id}`] ??= (() => { const g = new THREE.Group(); sub.add(g); return g; })());
    for (const p of m.parts) {
      const g = G(p.id);
      if (p.role === 'L') {
        slab(g, p.poly, null, p.y0, sk, C.lam); slab(g, p.poly, null, p.y0 + sk, p.y1 - p.y0 - 2 * sk, C.core); slab(g, p.poly, null, p.y1 - sk, sk, C.lam);
        // its front edges banded: along the back arm's front and the side arm's
        const [, , [, zA], [xC]] = p.poly, xA = p.poly[1][0], zB = p.poly[4][1];
        box(g, xC, p.y0, zA - band, xA, p.y1, zA, C.band); box(g, xC - band, p.y0, zA, xC, p.y1, zB, C.band);
        lines(g, p.poly.flatMap((a, i) => { const b = p.poly[(i + 1) % p.poly.length]; return [[a[0], p.y1, a[1], b[0], p.y1, b[1]], [a[0], p.y0, a[1], b[0], p.y0, b[1]]]; }));
      } else if (p.role === 'end') {
        const [x0, y0, z0, x1, y1, z1] = p.box, alongZ = x1 - x0 < z1 - z0;
        if (alongZ) { box(g, x0, y0, z0, x0 + sk, y1, z1 - band, C.lam); box(g, x0 + sk, y0, z0, x1 - sk, y1, z1 - band, C.core); box(g, x1 - sk, y0, z0, x1, y1, z1 - band, C.lam); box(g, x0, y0, z1 - band, x1, y1, z1, C.band); }
        else { box(g, x0, y0, z0, x1 - band, y1, z0 + sk, C.lam); box(g, x0, y0, z0 + sk, x1 - band, y1, z1 - sk, C.core); box(g, x0, y0, z1 - sk, x1 - band, y1, z1, C.lam); box(g, x1 - band, y0, z0, x1, y1, z1, C.band); }
        lines(g, [...rect([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]), ...rect([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1])]);
      } else { const [x0, y0, z0, x1, y1, z1] = p.box; box(g, x0, y0, z0, x1, y1, z1, C.backLam); lines(g, rect([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1])); }
    }
    for (const l of m.legs) { cyl(G('bottom'), [l.x, -l.h, l.z], [l.x, -l.h + 20, l.z], 22, C.leg, 0.1); cyl(G('bottom'), [l.x, -l.h + 20, l.z], [l.x, 0, l.z], 14, C.leg, 0.1); }
    // the door: leaf A on its hinges at the back arm's end panel; leaf B on A's fold hinges
    const [A, B] = m.fronts, gA = G('f1'), pivA = new THREE.Group(), innA = new THREE.Group(); gA.add(pivA); pivA.add(innA);
    pivA.position.set(W, 0, D); innA.position.set(-W, 0, -D);
    // loop FX: a two-door L (an aluminium glass corner) hangs leaf B on end panel B, at its outer edge; a fold on leaf A
    const split = m.doorsKind === 'split', pivB = new THREE.Group(), innB = new THREE.Group(); (split ? G('f2') : innA).add(pivB); pivB.add(innB);
    const fx = D + tf, fz = split ? W : D + tf; pivB.position.set(fx, 0, fz); innB.position.set(-fx, 0, -fz);
    const fm = (n) => [0, 1, 2, 3, 4, 5].map((i) => (i === n ? M('ff', () => glossy(C.front)) : i === n + 1 ? M('fk', () => std(C.frontBack)) : M('fb', () => std(C.frontBand, { roughness: 0.35 }))));
    if (A.finish) {
      // a front type (loop FX): leaf A as it is; leaf B drawn the same way in a group turned a quarter, its face out
      finishFront(innA, A, A.x0, A.y0, D, A.x0 + A.w, A.y0 + A.h, A.t ?? tf);
      const q = new THREE.Group(); q.rotation.y = Math.PI / 2; innB.add(q);
      finishFront(q, B, -(B.z0 + B.w), B.y0, D, -B.z0, B.y0 + B.h, B.t ?? tf);
    } else {
    box(innA, A.x0, A.y0, D, A.x0 + A.w, A.y0 + A.h, D + tf, 0, { material: fm(4), capColor: C.frontBand });
    box(innB, D, B.y0, B.z0, D + tf, B.y0 + B.h, B.z0 + B.w, 0, { material: [M('ff', () => glossy(C.front)), M('fk', () => std(C.frontBack)), ...[0, 1, 2, 3].map(() => M('fb', () => std(C.frontBand, { roughness: 0.35 })))], capColor: C.frontBand });
    }
    lines(innA, rect([A.x0, A.y0, D + tf], [A.x0 + A.w, A.y0, D + tf], [A.x0 + A.w, A.y0 + A.h, D + tf], [A.x0, A.y0 + A.h, D + tf]), 0x3c4650, 0.6);
    lines(innB, rect([D + tf, B.y0, B.z0], [D + tf, B.y0, B.z0 + B.w], [D + tf, B.y0 + B.h, B.z0 + B.w], [D + tf, B.y0 + B.h, B.z0]), 0x3c4650, 0.6);
    for (const gp of m.gprofiles) {
      if (gp.front === 'f1') box(innA, A.x0, gp.y0, D, A.x0 + A.w, gp.y1, D + tf + 2, C.alu, { metal: 0.8, noCap: true });
      else box(innB, D, gp.y0, B.z0, D + tf + 2, gp.y1, B.z0 + B.w, C.alu, { metal: 0.8, noCap: true });
    }
    if (opts.hardware) {
      if (B.handle) { const h = B.handle, x = D + tf; cyl(innB, [x, h.y0, h.z], [x + 26, h.y0, h.z], 4.5, C.steel, 0.8); cyl(innB, [x, h.y1, h.z], [x + 26, h.y1, h.z], 4.5, C.steel, 0.8); cyl(innB, [x + 26, h.y0 - 20, h.z], [x + 26, h.y1 + 20, h.z], 6, C.steel, 0.8); }
      for (const v of A.hinges) {
        const cx = W - 2 - 22.5; cyl(innA, [cx, v, D + 0.1], [cx, v, D - 2.5], 17.5, C.steel, 0.7);
        box(innA, cx - 4, v - 8, D - 46, W - t, v + 8, D - 3, C.steel, { metal: 0.7, noCap: true }); box(G('sideA'), W - t - 9, v - 26, D - 46, W - t, v + 26, D - 28, C.steel, { metal: 0.7, noCap: true });
        if (split) { const cz = W - 2 - 22.5; box(innB, D - 46, v - 8, cz - 4, D - 3, v + 8, W - t, C.steel, { metal: 0.7, noCap: true }); box(G('sideB'), D - 46, v - 26, W - t - 9, D - 28, v + 26, W - t, C.steel, { metal: 0.7, noCap: true }); } // leaf B's own hinge on end panel B
        else { box(innB, D - 12, v - 10, B.z0 + 4, D, v + 10, B.z0 + 40, C.steel, { metal: 0.7, noCap: true }); box(innA, D + tf + 4, v - 10, D - 12, D + tf + 40, v + 10, D, C.steel, { metal: 0.7, noCap: true }); }
      }
    }
    // a fold: leaf B folds onto A, then both swing on A's hinges; two doors: B (closed second) opens first, then A
    if (split) movers.push({ fn: (op) => { pivB.rotation.y = (-95 * Math.PI / 180) * ease(phase(op, 0, 0.3)); pivA.rotation.y = (95 * Math.PI / 180) * ease(phase(op, 0.22, 0.52)); } });
    else movers.push({ fn: (op) => { pivB.rotation.y = (Math.PI / 2) * ease(phase(op, 0, 0.22)); pivA.rotation.y = (95 * Math.PI / 180) * ease(phase(op, 0.16, 0.45)); } });
    // holes, where they are drilled (a leaf's go with it)
    if (opts.holes) for (const h of m.holes) hole(h.part === 'f1' ? innA : h.part === 'f2' ? innB : G(h.part), h.at, h.n, h.dia, h.purpose);
    // the carousel: two three-quarter trays, each on its own bearing (the lower on the bottom, the upper on its fixed
    // shelf), turning once the door is open
    if (m.carousel && opts.hardware) {
      const c = m.carousel, r = c.dia / 2, g = G('carousel');
      c.bases.forEach((b) => cyl(g, [c.cx, b, c.cz], [c.cx, b + c.bearing, c.cz], 45, C.grey, 0.4));
      const outer = threeQuarter(r), innerP = threeQuarter(r, 8);
      c.trays.forEach((y, i) => {
        const pv = new THREE.Group(); pv.position.set(c.cx, 0, c.cz); g.add(pv);
        slab(pv, outer, null, y, 8, C.white, 0);
        for (const yy of [y + 30, y + 62]) slab(pv, outer, innerP, yy, 5, C.chrome, 0.85);
        for (const [x, z] of outer.filter((_, k) => k % 6 === 0)) cyl(pv, [x, y + 8, z], [x, y + 67, z], 3, C.chrome, 0.85);
        cyl(pv, [0, y + 8, 0], [0, y + 14, 0], 60, C.chrome, 0.85);
        const [p0, p1, turn] = i === 0 ? [0.45, 0.78, -Math.PI] : [0.62, 0.97, Math.PI];
        movers.push({ fn: (op) => { pv.rotation.y = turn * ease(phase(op, p0, p1)); } });
        if (i === 1) label(pv, [-r * 0.5, y + 100, -r * 0.5], 'Cargo ¾ carousel');
      });
    }
    if (many) { label(sub, [W / 2, -150, W], u.title ?? ''); return; }
    label(G('sideA'), [W - t / 2, H, D * 0.6], `${t} mm end panel`, true);
    if (m.top === 'full') label(G('top'), [D * 0.5, H, D * 0.5], 'L-shaped top', true);
    label(sub, [W / 2, -128, 0], `W ${W}`); label(sub, [-34, -128, W / 2], `W ${W}`); label(sub, [W + 30, H / 2, D], `H ${H}`); label(sub, [W + 30, -10, D / 2], `D ${D}`);
  }
  function buildUnit(u, sub, idx, many) {
    const m = u.m, { W, H, D, t, tf } = m, G = (id) => (groups[`${idx}:${id}`] ??= (() => { const g = new THREE.Group(); sub.add(g); return g; })());
    for (const p of m.parts) {
      if (p.cad?.id === 'hettich-duo-lift-18' && LIFT_CAD) { liftCad(G(p.id), p.cad, C.grey); continue; } // loop WI: the maker's lift, whole
      if (p.cadPart === 'hettich-duo-lift-18' && LIFT_CAD) continue; // drawn in the maker's mesh above
      if (p.role === 'side') sidePanel(G(p.id), m, p.hand);
      else if (p.role === 'back') backPanel(G(p.id), p);
      else if (p.role === 'partition') vertPanel(G(p.id), p);
      else if (p.role === 'track') box(G(p.id), ...p.box, C.alu, { metal: 0.8, noCap: true }); // a sliding wardrobe's track (W3)
      else if (p.role === 'kit') box(G(p.id), ...p.box, C[p.tone] ?? C.steel, { metal: 0.6, noCap: true }); // an internals fitting (loop WI): the lift's arms, the pull-outs, a safe
      else if (p.role === 'fitting') { const [x0, y0, z0, x1, y1, z1] = p.box, yc = (y0 + y1) / 2, zc = (z0 + z1) / 2; cyl(G(p.id), [x0, yc, zc], [x1, yc, zc], 9, C.chrome, 0.7); for (const x of [x0 + 2, x1 - 2]) box(G(p.id), x - 2, yc - 20, zc - 16, x + 2, yc + 12, zc + 16, C.steel, { metal: 0.7, noCap: true }); } // a wardrobe's hanging rail and its brackets (W2)
      else if (p.upright) uprightPanel(G(p.id), p);
      else flatPanel(G(p.id), p, { band: ['bottom', 'railF', 'shelf', 'top', 'shelfOver'].includes(p.id) || p.role === 'adjustable shelf' });
    }
    // a wall unit's hangers: a steel bracket in each top rear corner (loop K7)
    for (const h of m.hangers ?? []) { const x0 = h.side === 'L' ? t : W - t - 30; box(G(h.side === 'L' ? 'sideL' : 'sideR'), x0, h.v - 30, 0, x0 + 30, h.v + 22, 60, C.steel, { metal: 0.7, noCap: true }); }
    // legs under the bottom
    for (const l of m.legs) { cyl(G('bottom'), [l.x, -l.h, l.z], [l.x, -l.h + 20, l.z], 22, C.leg, 0.1); cyl(G('bottom'), [l.x, -l.h + 20, l.z], [l.x, 0, l.z], 14, C.leg, 0.1); }
    // each front's group: a pivot (a door turns on it, a drawer slides with it) holding the front's parts at their places
    const inner = {};
    for (const f of m.fronts) {
      const g = G(f.id), pivot = new THREE.Group(), inn = new THREE.Group(); g.add(pivot); pivot.add(inn); inner[f.id] = inn;
      if (f.kind === 'slide') { movers.push({ fn: (op) => { pivot.position.x = f.travel * ease(op); } }); continue; } // a sliding door runs along its lane (W3)
      if (!['door', 'drawer', 'pullout'].includes(f.kind)) continue;
      if (f.kind === 'door') { const hx = f.hinge === 'L' ? f.x0 : f.x0 + f.w; pivot.position.set(hx, 0, D); inn.position.set(-hx, 0, -D); movers.push({ g: pivot, kind: 'door', dir: f.hinge === 'L' ? -1 : 1, corner: !!m.corner?.fitting }); }
      else movers.push({ g: pivot, kind: 'drawer', z0: 0 });
    }
    // holes in the side panels' inner faces, and in the other parts
    if (opts.holes) {
      for (const s of ['L', 'R']) for (const h of m.side[s].holes) hole(G(s === 'L' ? 'sideL' : 'sideR'), [s === 'L' ? t : W - t, h.v, D - h.u], [s === 'L' ? 1 : -1, 0, 0], h.dia, h.purpose);
      for (const h of m.holes) {
        hole(inner[h.part] ?? G(h.part), h.at, h.n, h.dia, h.purpose);
        // a through hole shows on the far face too
        if (h.through) hole(inner[h.part] ?? G(h.part), [h.at[0] - h.n[0] * h.depth, h.at[1] - h.n[1] * h.depth, h.at[2] - h.n[2] * h.depth], h.n.map((x) => -x), h.dia, h.purpose);
      }
    }
    // Gola channels: aluminium, across the box at the top and in each wide gap
    for (const c of m.channels) {
      const g = G('channels'), x0 = m.side.L.notches.length ? 0 : t, x1 = m.side.L.notches.length ? W : W - t;
      box(g, x0, c.y0, D - c.depth, x1, c.y1, D, C.alu, { metal: 0.8, noCap: true });
      box(g, x0 + 0.5, c.y0 + (c.kind === 'C' ? 4 : 6), D - c.depth + 6, x1 - 0.5, c.y1 - 3, D + 0.3, C.aluDark, { metal: 0.6, noCap: true });
    }
    // fronts: each in its own group (a door turns on its hinge side, a drawer slides out with its box)
    const drawerSys = m.runner;
    for (const f of m.fronts) {
      const pivot = inner[f.id] ?? G(f.id);
      const fx0 = f.x0, fx1 = f.x0 + f.w, fy0 = f.y0, fy1 = f.y0 + f.h;
      // a return filler stands square to the face at the edge of the opening, out to meet the next run's fronts
      if (f.kind === 'return') { box(pivot, fx0 - tf, fy0, D + tf, fx0, fy1, D + tf + f.w, 0, { material: M('fk', () => std(C.frontBack)), capColor: C.frontBand }); lines(pivot, rect([fx0 - tf, fy0, D + tf + f.w], [fx0, fy0, D + tf + f.w], [fx0, fy1, D + tf + f.w], [fx0 - tf, fy1, D + tf + f.w]), 0x3c4650, 0.6); continue; }
      const fm = [M('fb', () => std(C.frontBand, { roughness: 0.35 })), M('fb', () => std(C.frontBand, { roughness: 0.35 })), M('fb', () => std(C.frontBand, { roughness: 0.35 })), M('fb', () => std(C.frontBand, { roughness: 0.35 })), M('ff', () => glossy(C.front)), M('fk', () => std(C.frontBack))];
      // a sliding door (W3): in its lane, its back face at z0, a recessed aluminium pull along its leading edge
      if (f.kind === 'slide' && f.finish) { finishFront(pivot, f, fx0, fy0, f.z0, fx1, fy1, f.t); continue; } // a sliding door in its front type (WF)
      if (f.kind === 'slide') { box(pivot, fx0, fy0, f.z0, fx1, fy1, f.z0 + tf, 0, { material: fm, capColor: C.frontBand }); lines(pivot, rect([fx0, fy0, f.z0 + tf], [fx1, fy0, f.z0 + tf], [fx1, fy1, f.z0 + tf], [fx0, fy1, f.z0 + tf]), 0x3c4650, 0.6); const ex = f.travel < 0 ? fx0 : fx1 - 12; box(pivot, ex, fy0, f.z0 + tf, ex + 12, fy1, f.z0 + tf + 2, C.alu, { metal: 0.8, noCap: true }); continue; }
      if (f.finish) finishFront(pivot, f, fx0, fy0, D, fx1, fy1, f.t); // the front in its front type (WF)
      else if (f.glass) {
        // glass in an aluminium frame (loop K7): four 45 mm profiles round a 5 mm pane
        const a = 45, al = { metal: 0.8, noCap: true };
        box(pivot, fx0, fy0, D, fx0 + a, fy1, D + tf, C.alu, al); box(pivot, fx1 - a, fy0, D, fx1, fy1, D + tf, C.alu, al);
        box(pivot, fx0 + a, fy0, D, fx1 - a, fy0 + a, D + tf, C.alu, al); box(pivot, fx0 + a, fy1 - a, D, fx1 - a, fy1, D + tf, C.alu, al);
        box(pivot, fx0 + a, fy0 + a, D + 6, fx1 - a, fy1 - a, D + 11, 0, { material: M('glass', () => std(0xbcd6dc, { transparent: true, opacity: 0.32, roughness: 0.05 })), noCap: true });
      } else box(pivot, fx0, fy0, D, fx1, fy1, D + tf, 0, { material: fm, capColor: C.frontBand });
      lines(pivot, rect([fx0, fy0, D + tf], [fx1, fy0, D + tf], [fx1, fy1, D + tf], [fx0, fy1, D + tf]), 0x3c4650, 0.6);
      const gp = m.gprofiles.find((x) => x.front === f.id);
      if (gp && gp.y1 > gp.y0 + 1) { box(pivot, gp.x0, gp.y0, D, gp.x0 + gp.w, gp.y1, D + tf + 2, C.alu, { metal: 0.8, noCap: true }); box(pivot, gp.x0 + 0.5, gp.y0 + 5, D - 0.2, gp.x0 + gp.w - 0.5, gp.y1 - 6, D + tf - 7, C.aluDark, { metal: 0.6, noCap: true }); }
      if (opts.hardware && f.handle) {
        const zf = D + (f.t ?? tf);
        if (f.handle.x0 != null) { cyl(pivot, [f.handle.x0, f.handle.y, zf], [f.handle.x0, f.handle.y, zf + 26], 4.5, C.steel, 0.8); cyl(pivot, [f.handle.x1, f.handle.y, zf], [f.handle.x1, f.handle.y, zf + 26], 4.5, C.steel, 0.8); cyl(pivot, [f.handle.x0 - 20, f.handle.y, zf + 26], [f.handle.x1 + 20, f.handle.y, zf + 26], 6, C.steel, 0.8); }
        else { cyl(pivot, [f.handle.x, f.handle.y0, zf], [f.handle.x, f.handle.y0, zf + 26], 4.5, C.steel, 0.8); cyl(pivot, [f.handle.x, f.handle.y1, zf], [f.handle.x, f.handle.y1, zf + 26], 4.5, C.steel, 0.8); cyl(pivot, [f.handle.x, f.handle.y0 - 20, zf + 26], [f.handle.x, f.handle.y1 + 20, zf + 26], 6, C.steel, 0.8); }
      }
      if (f.kind === 'door') {
        if (opts.hardware) for (const v of f.hinges) {
          // the hinge: Hettich's own CAD of the Sensys 8645i (cup 35 mm across, 12.8 deep) and its cross mounting plate (37 mm
          // hole line, screws 32 apart, distance 5.0), placed as fitted: the plate's screws on the hole line 37 mm from the
          // side's front edge, the cup in the door. The cup, flange and boss turn with the door; the arm stays clipped on the
          // plate; two links (drawn, not the maker's) join them as the door opens. Falls back to the drawn hinge without the CAD.
          const dir = f.hinge === 'L' ? 1 : -1, cx = f.hinge === 'L' ? fx0 + 22.5 : fx1 - 22.5, px = f.hinge === 'L' ? t : W - t, side = G(f.hinge === 'L' ? 'sideL' : 'sideR');
          const X = (o) => px + dir * o;
          if (f.hingeType === 'alu') { box(pivot, cx - 9, v - 22, D - 4, cx + 9, v + 22, D + 0.1, C.steel, { metal: 0.7, noCap: true }); continue; } // in the frame's profile, no cup (WF)
          if (SENSYS_SPLIT) {
            const nickel = M('mnickel', () => std(C.chrome, { metalness: 0.88, roughness: 0.28, side: THREE.DoubleSide }));
            // maker's frame to the box's: x = origin + dir * X, y = v + Z, z = D - Y (dir -1 mirrors it for a right hinge)
            const place = (geo, ox) => { const m = new THREE.Mesh(geo, nickel); m.matrixAutoUpdate = false; m.matrix.makeBasis(new THREE.Vector3(dir, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)).setPosition(ox, v, D); return m; };
            pivot.add(place(SENSYS_SPLIT[0], cx));        // cup, flange, boss: with the door
            side.add(place(SENSYS_SPLIT[1], X(5)));        // the arm, on the plate (the plate lifts it 5 mm off the side)
            if (PLATE) { const pm = new THREE.Mesh(PLATE.geometry, nickel); pm.matrixAutoUpdate = false; pm.matrix.makeBasis(new THREE.Vector3(dir, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)).setPosition(px, v, D - 37); side.add(pm); }
          } else {
            cyl(pivot, [cx, v, D + 0.1], [cx, v, D - 1.2], 17.5, C.chrome, 0.85);
            { const [a, b] = [Math.min(X(0), X(8)), Math.max(X(0), X(8))]; box(side, a, v - 9, D - 52, b, v + 9, D - 22, C.steel, { metal: 0.75, noCap: true }); }
          }
          // the two links, arm to boss, set each frame from where the door has turned to; inside the maker's parts when shut
          const hx = f.hinge === 'L' ? f.x0 : f.x0 + f.w, gF = G(f.id);
          const Aa = [[X(5 + 4), v + 3, D - 13], [X(5 + 12), v - 3, D - 11]], Bb = [[cx + dir * 4, v + 3, D - 3], [cx + dir * 12, v - 3, D - 3]];
          const bars = [bar(gF, 6, 2.4, C.chrome), bar(gF, 6, 2.4, 0xb8bec5)];
          movers.push({ fn: () => {
            const r = (pivot.parent?.rotation ?? pivot.rotation).y, c = Math.cos(r), sn = Math.sin(r); // the door's own pivot holds the turn
            const turn = (p) => { const dx = p[0] - hx, dz = p[2] - D; return [hx + dx * c + dz * sn, p[1], D - dx * sn + dz * c]; };
            bars[0](Aa[0], turn(Bb[0])); bars[1](Aa[1], turn(Bb[1]));
          } });
        }
      } else if (f.kind === 'drawer' && f.fitout?.kind === 'basket' && f.fitout.fit) {
        // a stainless steel basket on its own channels in the drawer box's place, behind the same front
        const b = f.fitout, bx = new THREE.Group(); bx.userData.tag = 'drawerbox'; pivot.add(bx); fitoutDraw(bx, b);
        if (opts.hardware) for (const s of ['L', 'R']) { const x = s === 'L' ? t : W - t, dir = s === 'L' ? 1 : -1; box(G(s === 'L' ? 'sideL' : 'sideR'), Math.min(x, x + dir * 12.7), b.channel - 22, b.z0, Math.max(x, x + dir * 12.7), b.channel + 22, b.z1, C.steel, { metal: 0.7, noCap: true }); }
      } else if (f.kind === 'drawer') {
        // the drawer box, by its system, and the runner's cabinet member left on each side panel. A metal-side system is
        // drawn as its maker's own (src/makers.mjs `look`, from the maker's videos and catalogue; docs/hardware.md):
        // InnoTech, a double-walled silver side with a rounded top; AvanTech YOU, a slim flat anthracite side. Its runner is
        // concealed under the side: the cabinet member stays on the side panel, the middle member travels half as far as
        // the drawer, and a Silent System damper at the back takes the last 40 mm of a close.
        const b = f.box ?? { y0: f.y0 + 15, h: 86 }, z1 = D - 4, z0 = z1 - 500, sys = m.runner, DL = opts.drawer?.() ?? {}, look = sys === 'doublewall' ? DL.look : null;
        const inset = sys === 'doublewall' ? 13 : sys === 'telescopic' ? 12.7 : 4, sideT = look?.sideT ?? (sys === 'doublewall' ? 13 : 16), col = look?.color ?? (sys === 'doublewall' ? C.metalSide : C.wood), met = sys === 'doublewall' ? look?.metal ?? 0.5 : 0;
        const bx = new THREE.Group(); bx.userData.tag = 'drawerbox'; pivot.add(bx);
        for (const sd of ['L', 'R']) {
          const xa = sd === 'L' ? t + inset : W - t - inset - sideT, xb = xa + sideT;
          const cad = look?.top === 'round' ? CAD_SIDES.innotech : look?.top === 'flat' ? (b.h < 144 ? CAD_SIDES.avantech101 : CAD_SIDES.avantech187) ?? CAD_SIDES.avantech101 ?? CAD_SIDES.avantech187 : null;
          if (cad) { // the maker's own side, from its CAD; InnoTech's at its 70 mm, a gallery rail above it on a taller drawer
            const g = cad[sd], hh = look.top === 'round' ? Math.min(b.h, g.boundingBox.max.z - g.boundingBox.min.z) : b.h;
            fitCad(bx, g, [xa - 2, b.y0, z0, xb + 2, b.y0 + hh, z1], col, met);
            if (look.top === 'round' && b.h > hh + 20) { const yr = b.y0 + b.h - 8; cyl(bx, [(xa + xb) / 2, yr, z0 + 10], [(xa + xb) / 2, yr, z1 - 10], 5.5, C.chrome, 0.8); box(bx, (xa + xb) / 2 - 1.5, b.y0 + hh - 4, z1 - 10, (xa + xb) / 2 + 1.5, yr, z1 - 4, C.chrome, { metal: 0.8, noCap: true }); }
          } else if (look?.top === 'round') { // InnoTech: two walls joined by a rounded top
            box(bx, xa, b.y0, z0, xb, b.y0 + b.h - sideT / 2, z1, col, { metal: met });
            cyl(bx, [(xa + xb) / 2, b.y0 + b.h - sideT / 2, z0], [(xa + xb) / 2, b.y0 + b.h - sideT / 2, z1], sideT / 2, col, met);
            box(bx, xa - 0.3, b.y0 + 6, z1 - 1, xb + 0.3, b.y0 + b.h - sideT, z1 + 0.2, 0x8f949a, { metal: 0.6, noCap: true }); // its front cap
          } else if (look?.top === 'flat') { // AvanTech YOU: one slim flat wall, a fine chamfer along its top
            box(bx, xa, b.y0, z0, xb, b.y0 + b.h - 1.5, z1, col, { metal: met });
            box(bx, xa + 1.5, b.y0 + b.h - 1.5, z0, xb - 1.5, b.y0 + b.h, z1, col, { metal: met });
          } else box(bx, xa, b.y0, z0, xb, b.y0 + b.h, z1, col, { metal: met });
          if (look && b.h >= look.railFrom) { // a tall drawer above its side's own height: round gallery rails (both makers)
            const yr = b.y0 + b.h; cyl(bx, [(xa + xb) / 2, yr - 30, z0 + 10], [(xa + xb) / 2, yr - 30, z1 - 10], 5.5, C.chrome, 0.8);
          }
        }
        const by = sys === 'undermount' ? 12 : 0;
        box(bx, t + inset + sideT, b.y0 + by, z0 + 2, W - t - inset - sideT, b.y0 + by + 16, z1 - 2, C.wood);
        box(bx, t + inset + sideT, b.y0 + by + 16, z0, W - t - inset - sideT, b.y0 + b.h - 8, z0 + 16, look?.color ?? col, { metal: met });
        if (f.fitout?.fit) fitoutDraw(bx, f.fitout);
        if (opts.hardware) for (const s of ['L', 'R']) {
          const x = s === 'L' ? t : W - t, dir = s === 'L' ? 1 : -1, mh = opts.member(sys), yc = f.row, sg = G(s === 'L' ? 'sideL' : 'sideR');
          if (!look) { box(sg, Math.min(x, x + dir * 12), yc - mh / 2, D - 4 - 500, Math.max(x, x + dir * 12), yc + mh / 2, D - 4, C.steel, { metal: 0.7, noCap: true }); continue; }
          // the concealed runner: cabinet member (screwed to the side), middle member (half the travel), drawer member
          // (on the drawer, under its side), and the damper at the back of the cabinet member
          const X = (a, b2) => [Math.min(x + dir * a, x + dir * b2), Math.max(x + dir * a, x + dir * b2)];
          { const [a, c] = X(0, 3); box(sg, a, Math.min(yc - mh / 2, b.y0 - 14), z0, c, yc + mh / 2, z1, C.steel, { metal: 0.7, noCap: true }); } // its flange on the side, holes in it
          { const [a, c] = X(3, 13); box(sg, a, b.y0 - 14, z0, c, b.y0 - 4, z1 - 6, C.steel, { metal: 0.7, noCap: true }); }
          const mid = new THREE.Group(); sg.add(mid); { const [a, c] = X(5, 12); box(mid, a, b.y0 - 12, z0 + 8, c, b.y0 - 6, z1 - 14, 0xaeb4bb, { metal: 0.75, noCap: true }); }
          { const [a, c] = X(inset, inset + sideT); box(bx, a, b.y0 - 4, z0 + 4, c, b.y0, z1 - 2, C.steel, { metal: 0.7, noCap: true }); }
          const [da, dc] = X(5, 12), dmp = box(sg, da, b.y0 - 22, z0 + 6, dc, b.y0 - 15, z0 + 46, 0x2b2d30, { metal: 0.3, noCap: true });
          movers.push({ fn: () => { const z = pivot.position.z; mid.position.z = z / 2; } });
        }
      }
    }
    // a bottle pull-out's rack: front and back frames, wire tiers, slides out with its front; its runners stay on the sides
    for (const f of m.fronts.filter((x) => x.kind === 'pullout' && x.rack)) {
      const r = f.rack, g = new THREE.Group(); g.userData.tag = 'drawerbox'; inner[f.id].add(g);
      for (const z of [r.z0, r.z1 - 6]) { box(g, r.x0, r.y0, z, r.x0 + 6, r.y1, z + 6, C.chrome, { metal: 0.8, noCap: true }); box(g, r.x1 - 6, r.y0, z, r.x1, r.y1, z + 6, C.chrome, { metal: 0.8, noCap: true }); }
      const span = (r.y1 - r.y0 - 40) / r.tiers;
      for (let k = 0; k < r.tiers; k++) { const y = r.y0 + 10 + k * span; box(g, r.x0, y, r.z0, r.x1, y + 4, r.z1, C.chrome, { metal: 0.8, noCap: true }); for (const yy of [y + 60, y + 120]) { box(g, r.x0, yy, r.z0, r.x0 + 4, yy + 4, r.z1, C.chrome, { metal: 0.8, noCap: true }); box(g, r.x1 - 4, yy, r.z0, r.x1, yy + 4, r.z1, C.chrome, { metal: 0.8, noCap: true }); } }
      if (opts.hardware) for (const y of r.runs) for (const s of ['L', 'R']) { const x = s === 'L' ? t : W - t, dir = s === 'L' ? 1 : -1; box(G(s === 'L' ? 'sideL' : 'sideR'), Math.min(x, x + dir * 12), y - 17, r.z0, Math.max(x, x + dir * 12), y + 17, r.z1, C.steel, { metal: 0.7, noCap: true }); }
    }
    // wicker baskets: each on its channels, sliding out when the fronts open
    for (const b of (m.baskets ?? []).filter((x) => x.fit)) {
      const pv = new THREE.Group(); G(`basket${b.k}`).add(pv); movers.push({ g: pv, kind: 'drawer', z0: 0 });
      const g = new THREE.Group(); g.userData.tag = 'drawerbox'; pv.add(g);
      box(g, b.x0, b.y0, b.z0, b.x1, b.y0 + 8, b.z1, C.wickerDark);
      for (const [a0, a1, c0, c1] of [[b.x0, b.x0 + 8, b.z0, b.z1], [b.x1 - 8, b.x1, b.z0, b.z1], [b.x0, b.x1, b.z0, b.z0 + 8], [b.x0, b.x1, b.z1 - 8, b.z1]]) box(g, a0, b.y0, c0, a1, b.y0 + b.h, c1, C.wicker);
      lines(g, [0.33, 0.66].flatMap((q) => { const y = b.y0 + q * b.h; return rect([b.x0, y, b.z1 + 0.2], [b.x1, y, b.z1 + 0.2], [b.x1, y, b.z1 + 0.2], [b.x0, y, b.z1 + 0.2]); }), 0x6e5128, 0.7);
      if (opts.hardware) for (const s of ['L', 'R']) { const x = s === 'L' ? t : W - t, dir = s === 'L' ? 1 : -1; box(G(s === 'L' ? 'sideL' : 'sideR'), Math.min(x, x + dir * 12.7), b.g - 22, b.z0, Math.max(x, x + dir * 12.7), b.g + 22, b.z1, C.steel, { metal: 0.7, noCap: true }); }
    }
    // a corner fitting, drawn and moved as Hettich's own videos show them (10 Dec 2026): the door swings first; then the
    // Magic Corner's front pair of trays runs straight out on its runner and turns a little away from the blind part, and
    // its rear pair comes across out of the blind part and forward into the opening; CargoMan's S-shaped trays each come
    // out on their own, bottom first, the narrow middle passing round the blind panel's edge as the tray turns out
    if (m.corner?.fitting && opts.hardware) {
      const c = m.corner, g = G('cornerFitting'), door = m.doors[0], away = c.side === 'R' ? 1 : -1;
      // the opening between the blind panel's edge and the hinge-side panel; its blind-side edge
      const ox0 = c.side === 'R' ? door.x0 : t, ox1 = c.side === 'R' ? W - t : door.x0 + door.w, ow = ox1 - ox0, edge = c.side === 'R' ? door.x0 : door.x0 + door.w;
      const ys = [t + 70, t + (H - 2 * t) * 0.5];
      if (c.fitting === 'magic') {
        const fw = ow - 50, fd = 300, fx0 = ox0 + 25, rw = ow - 70, rd = 380;
        const bx0 = c.side === 'R' ? t + 20 : W - t - 20 - rw;
        const front = new THREE.Group(), rear = new THREE.Group(), turn = new THREE.Group(); g.add(turn, rear); turn.add(front);
        // the front frame turns on its hinge-side back corner once it is out
        const px = c.side === 'R' ? fx0 + fw : fx0, pz = D - 40 - fd; turn.position.set(px, 0, pz); front.position.set(-px, 0, -pz);
        for (const y of ys) tray(front, [fx0, D - 40 - fd, fx0 + fw, D - 40, 28], y, 55, C.grey, 0.25);
        for (const y of ys) tray(rear, [bx0, 40, bx0 + rw, 40 + rd, 40], y, 55, C.grey, 0.25);
        // the front frame: two posts at its hinge side and a grab bar along its front
        const hx = c.side === 'R' ? fx0 + fw - 8 : fx0 + 8, top = ys[1] + 120;
        for (const z of [D - 40 - fd + 10, D - 50]) cyl(front, [hx, ys[0], z], [hx, top, z], 9, C.grey, 0.4);
        cyl(front, [hx, top, D - 40 - fd + 10], [hx, top, D - 50], 9, C.grey, 0.4);
        cyl(front, [fx0 + 20, top - 40, D - 30], [fx0 + fw - 20, top - 40, D - 30], 8, C.grey, 0.4);
        for (const z of [70, 30 + rd]) cyl(rear, [c.side === 'R' ? bx0 + 10 : bx0 + rw - 10, ys[0], z], [c.side === 'R' ? bx0 + 10 : bx0 + rw - 10, ys[1] + 70, z], 8, C.grey, 0.4);
        // the runner on the hinge-side panel stays
        const sx = c.side === 'R' ? W - t : t; box(G(c.side === 'R' ? 'sideR' : 'sideL'), Math.min(sx, sx - away * 14), ys[0] - 20, D - 40 - fd, Math.max(sx, sx - away * 14), ys[0] + 20, D - 4, C.steel, { metal: 0.7, noCap: true });
        const out = fd + 70, rx = (fx0 + fw / 2) - (bx0 + rw / 2), rz = (D - 25) - (40 + rd);
        movers.push({ fn: (op) => {
          const a = ease(phase(op, 0.28, 0.55)), b = ease(phase(op, 0.5, 0.64)), cx_ = ease(phase(op, 0.62, 0.82)), dz = ease(phase(op, 0.8, 1));
          turn.position.set(px, 0, pz + out * a); turn.rotation.y = away * b * (12 * Math.PI / 180);
          rear.position.set(rx * cx_, 0, rz * dz);
        } });
        label(front, [fx0 + fw / 2, top + 30, D - 150], 'Magic Corner, front trays');
        label(rear, [bx0 + rw / 2, ys[1] + 110, 200], 'rear trays');
      } else {
        // CargoMan: two S-shaped shelves, a chrome rail round each; each one's waist rides round the blind panel's edge
        const Lk = Math.min(760, W - 2 * t - 40), wd = 380;
        const shape = kidney(Lk, wd, 0.62), inner = kidney(Lk - 14, wd - 14, 0.62);
        const x0 = ox1 - away * (15 + Lk / 2), z0 = D - 45 - wd / 2;
        const keys = [[x0, z0, 0], [edge + away * 40, D - 170, -away * 0.35], [edge + away * 175, D + 95, -away * 0.75]];
        const pose = (s) => { const k = s < 0.5 ? 0 : 1, u = ease(s < 0.5 ? s / 0.5 : (s - 0.5) / 0.5), A = keys[k], B = keys[k + 1]; return [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u]; };
        ys.forEach((y, i) => {
          const pv = new THREE.Group(); g.add(pv);
          const loc = new THREE.Group(); loc.scale.x = away; pv.add(loc);
          slab(loc, shape, null, y, 8, C.white, 0);
          for (const yy of [y + 35, y + 70]) slab(loc, shape, inner, yy, 5, C.chrome, 0.85);
          for (const [u, v] of shape.filter((_, k) => k % 6 === 0)) cyl(loc, [u, y + 8, v], [u, y + 75, v], 3, C.chrome, 0.85);
          const [p0, p1] = i === 0 ? [0.3, 0.68] : [0.55, 0.95];
          movers.push({ fn: (op) => { const [x, z, r] = pose(phase(op, p0, p1)); pv.position.set(x, 0, z); pv.rotation.y = r; } });
          if (i === 1) label(loc, [0, y + 110, 0], 'CargoMan');
        });
      }
    }
    if (many) { label(sub, [W / 2, -150, D], u.title ?? ''); return; }
    // labels: the board thicknesses first
    label(G('sideL'), [t / 2, H, D * 0.62], `${t} mm side`, true);
    const bk = m.parts.find((p) => p.id === 'back');
    if (bk) label(G('back'), [W * 0.5, H * 0.72, bk.box[5]], `${m.tb} mm back`, true);
    else if (m.parts.find((p) => p.id === 'railB')) label(G('railB'), [W * 0.5, t + 60, 16], 'no back: a rear rail on the bottom', true);
    if (m.top === 'upright') label(G('railF'), [W * 0.3, H, m.parts.find((p) => p.id === 'railF').box[5]], `upright rail, ${m.railH} mm`, true);
    if (m.top === 'full') label(G('top'), [W * 0.35, H, D * 0.5], 'full top', true);
    const bp = m.fronts.find((f) => f.kind === 'panel'); if (bp) label(G(bp.id), [bp.x0 + bp.w / 2, H * 0.55, D + tf], 'blind corner panel', true);
    label(sub, [W / 2, -128, D], `W ${W}`); label(sub, [-34, H / 2, D], `H ${H}`); label(sub, [-34, -10, D / 2], `D ${D}`);
    if (opts.view === 'section' && !m.side.L.groove.none) label(G('sideL'), [t - 4, opts.cut + 2, D - m.side.L.groove.u1 - 22], `groove ${m.side.L.groove.u1 - m.side.L.groove.u0} × ${m.side.L.groove.depth}, ${D - m.side.L.groove.u1} mm from the back`);
    for (const c of m.channels) label(G('channels'), [W - 40, (c.y0 + c.y1) / 2, D + 4], c.kind === 'L' ? 'Gola L channel' : 'Gola C channel');
  }

  // ---------- what goes in a drawer, drawn in its group (it slides with the drawer): a cutlery tray with its dividers,
  // a steel plate, thali or saucer inlet, or a stainless steel wire basket
  function fitoutDraw(g, f) {
    const { x0, x1, y0, z0, z1, h } = f, wire = (a, b) => cyl(g, a, b, 2.2, C.chrome, 0.9);
    if (f.key === 'cutlery') {
      box(g, x0, y0, z0, x1, y0 + 4, z1, C.white);
      for (const [a0, a1, c0, c1] of [[x0, x0 + 3, z0, z1], [x1 - 3, x1, z0, z1], [x0, x1, z0, z0 + 3], [x0, x1, z1 - 3, z1]]) box(g, a0, y0, c0, a1, y0 + h, c1, C.white);
      const zk = z0 + f.knife; box(g, x0, y0, zk, x1, y0 + h - 8, zk + 2.5, C.white);
      for (const x of f.dividers) box(g, x - 1.2, y0, zk, x + 1.2, y0 + h - 8, z1, C.white);
      return;
    }
    if (f.kind === 'basket') {
      for (const y of [y0 + 4, y0 + h]) { wire([x0, y, z0], [x1, y, z0]); wire([x0, y, z1], [x1, y, z1]); wire([x0, y, z0], [x0, y, z1]); wire([x1, y, z0], [x1, y, z1]); }
      for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) wire([x, y0 + 4, z], [x, y0 + h, z]);
      for (let x = x0 + 25; x < x1 - 5; x += 25) wire([x, y0 + 4, z0], [x, y0 + 4, z1]);
      for (let z = z0 + 60; z < z1 - 5; z += 60) { wire([x0, y0 + h * 0.5, z], [x0, y0 + h, z]); wire([x1, y0 + h * 0.5, z], [x1, y0 + h, z]); }
      for (let x = x0 + 50; x < x1 - 5; x += 50) { wire([x, y0 + 4, z1], [x, y0 + h, z1]); wire([x, y0 + 4, z0], [x, y0 + h, z0]); }
      inner(g, f, wire);
      return;
    }
    // an inlet in the box: its wire frame, then what it holds
    for (const y of [y0 + 2]) { wire([x0, y, z0], [x1, y, z0]); wire([x0, y, z1], [x1, y, z1]); wire([x0, y, z0], [x0, y, z1]); wire([x1, y, z0], [x1, y, z1]); }
    inner(g, f, wire);
  }
  // what a piece holds, as wire: upright pegs in rows for plates and thalis, rings for cups and saucers
  function inner(g, f, wire) {
    const { x0, x1, y0, z0, z1, h } = f, kind = f.key.replace('basket:', '');
    if (kind === 'plate' || kind === 'thali') {
      const zr = kind === 'plate' ? [z1 - 60, z1 - 170] : [z0 + 60, z1 - 60], step = kind === 'plate' ? 26 : 32;
      for (const z of zr) for (let x = x0 + 15; x < x1 - 10; x += step) wire([x, y0 + 4, z], [x, y0 + h * (kind === 'plate' ? 1 : 0.8), z]);
      if (kind === 'thali') for (let x = x0 + 15; x < x1 - 10; x += step) wire([x, y0 + h * 0.8, z0 + 60], [x, y0 + h * 0.8, z1 - 60]);
    } else if (kind === 'cupsaucer') {
      for (let x = x0 + 50; x < x1 - 30; x += 90) for (let z = z0 + 50; z < z1 - 30; z += 90) cyl(g, [x, y0 + 6, z], [x, y0 + 12, z], 34, C.chrome, 0.9);
    }
  }
  // ---------- motion helpers: a part of the open amount (a to b) as 0 to 1, eased in and out
  const phase = (op, a, b) => Math.min(1, Math.max(0, (op - a) / (b - a)));
  const ease = (x) => x * x * (3 - 2 * x);
  // a drawer's travel: with a soft-close system (opts.drawer().softClose) the last 40 mm of a close are the damper's,
  // taken slowly into the closed position; without one, eased both ways
  const travel = (op, full) => {
    if (!opts.drawer?.()?.softClose) return ease(op) * full;
    const k = 0.2, last = 40; return op < k ? last * (op / k) ** 2 : last + (full - last) * (1 - (1 - (op - k) / (1 - k)) ** 2);
  };
  // ---------- exploded, opened, hidden parts, section
  function applyState() {
    if (!root) return;
    const e = (opts.explode ?? 0) * 170, m = model;
    const off = { sideL: [-e, 0, 0], sideR: [e, 0, 0], back: [0, 0, -e * 1.2], bottom: [0, -e * 0.7, 0], railF: [0, e * 0.6, e * 0.25], railR: [0, e * 0.6, -e * 0.25], top: [0, e * 0.7, 0], shelf: [0, e * 0.2, 0], shelfOver: [0, e * 0.3, 0], channels: [0, 0, e * 1.1] };
    for (const [key, g] of Object.entries(groups)) { const id = key.split(':')[1]; const o = off[id] ?? (/^f\d+$/.test(id) ? [0, 0, e * 1.6] : [0, 0, 0]); g.position.set(...o); }
    const op = opts.open ?? 0;
    // the motion in order: a door swings first, a drawer, pull-out or basket slides all the way, and a corner fitting
    // follows once its door is open (each mover's fn takes the open amount, 0 shut to 1 fully out)
    for (const mv of movers) {
      if (mv.fn) mv.fn(op);
      else if (mv.kind === 'door') mv.g.rotation.y = mv.dir * ease(phase(op, 0, mv.corner ? 0.4 : 1)) * ((mv.corner ? 110 : 100) * Math.PI / 180);
      else mv.g.position.z = travel(op, 0.78 * 500);
    }
    // the inside view takes the right side and the fronts away, so the left side's inner face shows
    // the section shows the box's boards only
    for (const [key, g] of Object.entries(groups)) { const id = key.split(':')[1]; g.visible = id === 'sideR' ? opts.view !== 'left' : /^f\d+$/.test(id) ? opts.fronts && opts.view !== 'left' && opts.view !== 'section' : true; }
    root.traverse((o) => { if (o.userData.tag === 'drawerbox') o.visible = opts.boxes !== false; });
    section.constant = opts.cut ?? m.H / 2;
    renderer.clippingPlanes = opts.view === 'section' ? [section] : [];
  }

  // ---------- cameras
  function view(name) {
    const m = model; if (!m) return;
    if (placed) {
      // the canvas: frame the whole layout
      const bb = new THREE.Box3().setFromObject(root), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
      const dist = Math.max(sz.x / camera.aspect, sz.y) / (2 * Math.tan((camera.fov * Math.PI) / 360)) * 1.28;
      camera.near = 5; controls.minDistance = 50;
      if (name === 'top') camera.position.set(c.x, c.y + dist, c.z + 1);
      else if (name === 'front') camera.position.set(c.x, c.y, c.z + dist);
      else camera.position.set(c.x + dist * 0.14, c.y + dist * 0.16, c.z + dist * 0.98);
      controls.target.copy(c); camera.updateProjectionMatrix(); controls.update(); return;
    }
    const S = Math.max(m.W, m.H, m.D), c = new THREE.Vector3(m.W / 2, m.H / 2 - 40, m.D / 2);
    camera.near = 2; controls.minDistance = 10;
    if (name === 'front') { camera.position.set(m.W / 2, m.H / 2, m.D + 2.6 * S); controls.target.copy(c); }
    else if (name === 'left') { camera.position.set(m.W + 2.5 * S, m.H * 0.62, m.D * 0.5 + 0.45 * S); controls.target.set(0, m.H / 2, m.D / 2); }
    else if (name === 'top') { camera.position.set(m.W / 2, m.H + 2.6 * S, m.D / 2 + 1); controls.target.copy(c); }
    else if (name === 'section') { camera.near = 0.5; const cut = opts.cut ?? m.H / 2; camera.position.set(m.t + 22, cut + 120, 16 + 50); controls.target.set(m.t + 10, cut, 16); controls.minDistance = 5; }
    else if (name === 'notch') { const n = m.side.L.notches[0]; const y = n ? (n.v0 + n.v1) / 2 : m.H - 20; camera.position.set(-160, y + 120, m.D + 220); controls.target.set(m.t, y, m.D - 20); }
    else { camera.position.set(m.W / 2 + 1.15 * S, m.H * 1.3, m.D + 1.65 * S); controls.target.copy(c); }
    camera.updateProjectionMatrix(); controls.update();
  }

  // ---------- labels follow their parts
  const v = new THREE.Vector3();
  function placeLabels() {
    const r = renderer.domElement.getBoundingClientRect();
    labelsEl.innerHTML = '';
    if (!opts.dims && opts.view !== 'section') return;
    for (const L of labels) {
      if (!L.a.parent?.visible) continue;
      if (!opts.dims && !L.big) continue;
      // the board callouts read from the ¾ view, the inside view and the section; in a close-up they float
      if (L.big && !['corner', 'left', 'section'].includes(opts.view)) continue;
      L.a.getWorldPosition(v); v.project(camera);
      if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
      if (opts.view === 'section' && L.a.position.y > (opts.cut ?? model.H / 2) + 40 && L.big) continue;
      const d = document.createElement('div'); d.className = `lab${L.big ? ' big' : ''}`; d.textContent = L.text;
      d.style.left = `${((v.x + 1) / 2) * r.width}px`; d.style.top = `${((1 - v.y) / 2) * r.height}px`; labelsEl.appendChild(d);
    }
  }
  let frame = 0;
  (function loop() { requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); if (++frame % 2 === 0) placeLabels(); })();

  return {
    /** the canvas: many units, each { m, x, y, z, title } */
    updateMany(list, o, { camera: cam = 'corner' } = {}) { placed = list; model = list[0].m; opts = o; build(); if (cam) view(cam); },
    setState(o) { opts = { ...opts, ...o }; applyState(); },
    update(m, o, { rebuild = true, camera: cam = null } = {}) { const first = !model || placed; placed = null; model = m; opts = o; if (rebuild) build(); else applyState(); if (first || cam) view(cam ?? o.view ?? 'corner'); },
    view: (name) => { opts.view = name; applyState(); view(name); },
    /** point the camera at a spot from another (unit mm, for a close look at a fitting) */
    look(target, from) { controls.target.set(...target); camera.position.set(...from); camera.updateProjectionMatrix(); controls.update(); },
    /** a still of what is on the canvas, at w x h, as a JPEG data URL (the export's photos) */
    snap(w, h) {
      const size = renderer.getSize(new THREE.Vector2()), aspect = camera.aspect;
      renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
      renderer.setClearColor(0xf3f1ec, 1); renderer.render(scene, camera);
      const url = renderer.domElement.toDataURL('image/jpeg', 0.9);
      renderer.setClearColor(0x000000, 0);
      renderer.setSize(size.x, size.y, false); camera.aspect = aspect; camera.updateProjectionMatrix();
      return url;
    },
  };
}
