// Base Unit Lab: the unit in 3D, high definition. Every board is drawn as it is made: a decor skin on each face of its
// core (so a cut edge shows the core between two thin lines), the side panels' groove for the back and any notches cut
// out of them, the 6 mm back sitting in that groove, every hole where it is drilled, and the fittings on their holes.
// A section cuts the box at any height and fills the cut (each board's inside drawn flat), so 16 mm and 6 mm read at a
// glance. Built from src/unit.mjs's model; nothing here decides a number.
import * as THREE from '/vendor/three.module.js';
import { OrbitControls } from '/vendor/OrbitControls.js';

import { HOLE_COLOURS } from '/sheets.js';
const C = { lam: 0xe9e4db, core: 0xc4a477, band: 0xd6cfc2, backLam: 0xf3f0ea, backCore: 0xb9a17e, front: 0x7d8f9e, frontBand: 0x6e808f, frontBack: 0xe9e4db, alu: 0xcfd3d8, aluDark: 0x60656c, steel: 0x9ba1a9, metalSide: 0xb7bdc5, wood: 0xdcc6a2, leg: 0x34363a, hole: 0x1c1c1c };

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
  const cap = (color) => M(`cap${color}`, () => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  const section = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  let root = null, model = null, opts = {}, groups = {}, labels = [], movers = [];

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

  /** a side panel: skins and core, the groove in its inner face, a notch wherever a Gola channel passes, the front edge banded */
  function sidePanel(g, m, s) {
    const { t, H, D } = m, sd = m.side[s], sk = opts.skin, band = opts.band, gd = sd.groove.depth;
    const X = (u) => (s === 'L' ? u : m.W - u); // u: mm from the panel's outer face
    const gz0 = D - sd.groove.u1, gz1 = D - sd.groove.u0;
    const cuts = [0, H, ...sd.notches.flatMap((n) => [n.v0, n.v1])].filter((v) => v >= 0 && v <= H).sort((a, b) => a - b);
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
    const prof = [[0, 0]];
    prof.push([D, 0]);
    for (const n of [...sd.notches].sort((a, b) => a.v0 - b.v0)) { prof.push([D, n.v0], [D - n.depth, n.v0], [D - n.depth, n.v1], [D, n.v1]); }
    prof.push([D, H], [0, H]);
    const segs = [];
    for (const u of [0, t]) for (let i = 0; i < prof.length; i++) { const p = prof[i], q = prof[(i + 1) % prof.length]; segs.push([X(u), p[1], p[0], X(u), q[1], q[0]]); }
    for (const p of prof) segs.push([X(0), p[1], p[0], X(t), p[1], p[0]]);
    for (const y of [0, H]) segs.push(...rect([X(t - gd), y, gz0], [X(t), y, gz0], [X(t), y, gz1], [X(t - gd), y, gz1]));
    lines(g, segs);
  }
  /** a horizontal board (bottom, rails, shelf): skins top and bottom, an optional groove in its top face, its front edge banded */
  function flatPanel(g, p, o = {}) {
    const [x0, y0, z0, x1, y1, z1] = p.box, sk = opts.skin, band = o.band ? opts.band : 0, t = y1 - y0;
    const gd = p.groove?.depth ?? 0, gz0 = p.groove?.z0, gz1 = p.groove?.z1;
    const layers = [[0, sk, C.lam, false], [sk, gd ? t - gd : t - sk, C.core, false], ...(gd ? [[t - gd, t - sk, C.core, true]] : []), [t - sk, t, C.lam, !!gd]];
    for (const [a, b, col, grooved] of layers) for (const [za, zb] of grooved ? [[z0, gz0], [gz1, z1 - band]] : [[z0, z1 - band]]) box(g, x0, y0 + a, za, x1, y0 + b, zb, col);
    if (band) box(g, x0, y0, z1 - band, x1, y1, z1, C.band);
    lines(g, [...rect([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]), ...rect([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]), [x0, y0, z0, x0, y1, z0], [x1, y0, z0, x1, y1, z0], [x0, y0, z1, x0, y1, z1], [x1, y0, z1, x1, y1, z1]]);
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
  const label = (g, pos, text, big = false) => { const a = new THREE.Object3D(); a.position.set(...pos); g.add(a); labels.push({ a, text, big }); };

  // ---------- the scene for a model
  function build() {
    if (root) { scene.remove(root); dispose(root); }
    root = new THREE.Group(); scene.add(root); groups = {}; labels = []; movers = [];
    const m = model, { W, H, D, t, tf } = m, G = (id) => (groups[id] ??= (() => { const g = new THREE.Group(); root.add(g); return g; })());
    for (const p of m.parts) {
      if (p.role === 'side') sidePanel(G(p.id), m, p.hand);
      else if (p.role === 'back') backPanel(G(p.id), p);
      else flatPanel(G(p.id), p, { band: p.id === 'bottom' || p.id === 'railF' || p.id === 'shelf' });
    }
    // legs under the bottom
    for (const l of m.legs) { cyl(G('bottom'), [l.x, -l.h, l.z], [l.x, -l.h + 20, l.z], 22, C.leg, 0.1); cyl(G('bottom'), [l.x, -l.h + 20, l.z], [l.x, 0, l.z], 14, C.leg, 0.1); }
    // each front's group: a pivot (a door turns on it, a drawer slides with it) holding the front's parts at their places
    const inner = {};
    for (const f of m.fronts) {
      const g = G(f.id), pivot = new THREE.Group(), inn = new THREE.Group(); g.add(pivot); pivot.add(inn); inner[f.id] = inn;
      if (f.kind === 'door') { const hx = f.hinge === 'L' ? f.x0 : f.x0 + f.w; pivot.position.set(hx, 0, D); inn.position.set(-hx, 0, -D); movers.push({ g: pivot, kind: 'door', dir: f.hinge === 'L' ? -1 : 1 }); }
      else movers.push({ g: pivot, kind: 'drawer', z0: 0 });
    }
    // holes in the side panels' inner faces, and in the other parts
    if (opts.holes) {
      for (const s of ['L', 'R']) for (const h of m.side[s].holes) hole(G(s === 'L' ? 'sideL' : 'sideR'), [s === 'L' ? t : W - t, h.v, D - h.u], [s === 'L' ? 1 : -1, 0, 0], h.dia, h.purpose);
      for (const h of m.holes) hole(inner[h.part] ?? G(h.part), h.at, h.n, h.dia, h.purpose);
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
      const pivot = inner[f.id];
      const fx0 = f.x0, fx1 = f.x0 + f.w, fy0 = f.y0, fy1 = f.y0 + f.h;
      const fm = [M('fb', () => std(C.frontBand)), M('fb', () => std(C.frontBand)), M('fb', () => std(C.frontBand)), M('fb', () => std(C.frontBand)), M('ff', () => std(C.front, { roughness: 0.45 })), M('fk', () => std(C.frontBack))];
      box(pivot, fx0, fy0, D, fx1, fy1, D + tf, 0, { material: fm, capColor: C.frontBand });
      lines(pivot, rect([fx0, fy0, D + tf], [fx1, fy0, D + tf], [fx1, fy1, D + tf], [fx0, fy1, D + tf]), 0x3c4650, 0.6);
      const gp = m.gprofiles.find((x) => x.front === f.id);
      if (gp && gp.y1 > gp.y0 + 1) { box(pivot, gp.x0, gp.y0, D, gp.x0 + gp.w, gp.y1, D + tf + 2, C.alu, { metal: 0.8, noCap: true }); box(pivot, gp.x0 + 0.5, gp.y0 + 5, D - 0.2, gp.x0 + gp.w - 0.5, gp.y1 - 6, D + tf - 7, C.aluDark, { metal: 0.6, noCap: true }); }
      if (opts.hardware && f.handle) {
        const zf = D + tf;
        if (f.handle.x0 != null) { cyl(pivot, [f.handle.x0, f.handle.y, zf], [f.handle.x0, f.handle.y, zf + 26], 4.5, C.steel, 0.8); cyl(pivot, [f.handle.x1, f.handle.y, zf], [f.handle.x1, f.handle.y, zf + 26], 4.5, C.steel, 0.8); cyl(pivot, [f.handle.x0 - 20, f.handle.y, zf + 26], [f.handle.x1 + 20, f.handle.y, zf + 26], 6, C.steel, 0.8); }
        else { cyl(pivot, [f.handle.x, f.handle.y0, zf], [f.handle.x, f.handle.y0, zf + 26], 4.5, C.steel, 0.8); cyl(pivot, [f.handle.x, f.handle.y1, zf], [f.handle.x, f.handle.y1, zf + 26], 4.5, C.steel, 0.8); cyl(pivot, [f.handle.x, f.handle.y0 - 20, zf + 26], [f.handle.x, f.handle.y1 + 20, zf + 26], 6, C.steel, 0.8); }
      }
      if (f.kind === 'door') {
        if (opts.hardware) for (const v of f.hinges) {
          // the hinge: its cup in the door and its arm (they turn with the door), its mounting plate on the side panel (it stays)
          const dir = f.hinge === 'L' ? 1 : -1, cx = f.hinge === 'L' ? fx0 + 22.5 : fx1 - 22.5, px = f.hinge === 'L' ? t : W - t;
          cyl(pivot, [cx, v, D + 0.1], [cx, v, D - 2.5], 17.5, C.steel, 0.7);
          box(pivot, Math.min(cx, px + dir * 9), v - 8, D - 46, Math.max(cx, px + dir * 9), v + 8, D - 3, C.steel, { metal: 0.7, noCap: true });
          box(G(f.hinge === 'L' ? 'sideL' : 'sideR'), Math.min(px, px + dir * 9), v - 26, D - 46, Math.max(px, px + dir * 9), v + 26, D - 28, C.steel, { metal: 0.7, noCap: true });
        }
      } else {
        // the drawer box, by its system, and the runner's cabinet member left on each side panel
        const b = f.box ?? { y0: f.y0 + 15, h: 86 }, z1 = D - 4, z0 = z1 - 500, sys = m.runner;
        const inset = sys === 'doublewall' ? 13 : sys === 'telescopic' ? 12.7 : 4, sideT = sys === 'doublewall' ? 13 : 16, col = sys === 'doublewall' ? C.metalSide : C.wood, met = sys === 'doublewall' ? 0.5 : 0;
        const bx = new THREE.Group(); bx.userData.tag = 'drawerbox'; pivot.add(bx);
        box(bx, t + inset, b.y0, z0, t + inset + sideT, b.y0 + b.h, z1, col, { metal: met });
        box(bx, W - t - inset - sideT, b.y0, z0, W - t - inset, b.y0 + b.h, z1, col, { metal: met });
        const by = sys === 'undermount' ? 12 : 0;
        box(bx, t + inset + sideT, b.y0 + by, z0 + 2, W - t - inset - sideT, b.y0 + by + 16, z1 - 2, C.wood);
        box(bx, t + inset + sideT, b.y0 + by + 16, z0, W - t - inset - sideT, b.y0 + b.h - 8, z0 + 16, col, { metal: met });
        if (opts.hardware) for (const s of ['L', 'R']) {
          const x = s === 'L' ? t : W - t, dir = s === 'L' ? 1 : -1, mh = opts.member(sys), yc = f.row;
          box(G(s === 'L' ? 'sideL' : 'sideR'), Math.min(x, x + dir * 12), yc - mh / 2, D - 4 - 500, Math.max(x, x + dir * 12), yc + mh / 2, D - 4, C.steel, { metal: 0.7, noCap: true });
        }
      }
    }
    // labels: the board thicknesses first
    label(G('sideL'), [t / 2, H, D * 0.62], `${t} mm side`, true);
    label(G('back'), [W * 0.5, H * 0.72, m.parts.find((p) => p.id === 'back').box[5]], `${m.tb} mm back`, true);
    label(root, [W / 2, -128, D], `W ${W}`); label(root, [-34, H / 2, D], `H ${H}`); label(root, [-34, -10, D / 2], `D ${D}`);
    if (opts.view === 'section') label(G('sideL'), [t - 4, opts.cut + 2, D - m.side.L.groove.u1 - 22], `groove ${m.side.L.groove.u1 - m.side.L.groove.u0} × ${m.side.L.groove.depth}, ${D - m.side.L.groove.u1} mm from the back`);
    for (const c of m.channels) label(G('channels'), [W - 40, (c.y0 + c.y1) / 2, D + 4], c.kind === 'L' ? 'Gola L channel' : 'Gola C channel');
    applyState();
  }

  // ---------- exploded, opened, hidden parts, section
  function applyState() {
    if (!root) return;
    const e = (opts.explode ?? 0) * 170, m = model;
    const off = { sideL: [-e, 0, 0], sideR: [e, 0, 0], back: [0, 0, -e * 1.2], bottom: [0, -e * 0.7, 0], railF: [0, e * 0.6, e * 0.25], railR: [0, e * 0.6, -e * 0.25], shelf: [0, e * 0.2, 0], channels: [0, 0, e * 1.1] };
    for (const [id, g] of Object.entries(groups)) { const o = off[id] ?? (id.startsWith('f') ? [0, 0, e * 1.6] : [0, 0, 0]); g.position.set(...o); }
    const op = opts.open ?? 0;
    for (const mv of movers) {
      if (mv.kind === 'door') mv.g.rotation.y = mv.dir * op * (100 * Math.PI / 180);
      else mv.g.position.z = op * 0.78 * 500;
    }
    // the inside view takes the right side and the fronts away, so the left side's inner face shows
    // the section shows the box's boards only
    for (const [id, g] of Object.entries(groups)) g.visible = id === 'sideR' ? opts.view !== 'left' : id.startsWith('f') ? opts.fronts && opts.view !== 'left' && opts.view !== 'section' : true;
    root.traverse((o) => { if (o.userData.tag === 'drawerbox') o.visible = opts.boxes !== false; });
    section.constant = opts.cut ?? m.H / 2;
    renderer.clippingPlanes = opts.view === 'section' ? [section] : [];
  }

  // ---------- cameras
  function view(name) {
    const m = model; if (!m) return;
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
    update(m, o, { rebuild = true, camera: cam = null } = {}) { const first = !model; model = m; opts = o; if (rebuild) build(); else applyState(); if (first || cam) view(cam ?? o.view ?? 'corner'); },
    view: (name) => { opts.view = name; applyState(); view(name); },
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
