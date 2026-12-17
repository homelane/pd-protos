// Atom Simple: every module in 3D, split two ways (PD, 2 Dec 2026: "the internals become a separate section of their own,
// and the structure sits with the facade only, separately"), and taken apart as PD asked of Atom's fly-by on 3 Dec 2026
// ("if it's a drawer or a pullout, the flyby actually needs to be the mechanics of a pullout ... If it's a drawer, it needs
// to be the full unit, and the structure needs to be separated out"). The canvas is Project Atom's own (its web/canvas3d.js,
// served from its folder as it is): the parts V2's generator built for each module (Module Analytics' npm run deconstruct),
// each where V2 put it, with its drilling. Here a module is shown four ways:
//   all    the whole module, as Atom shows it
//   sf     the structure and facade: the box with its fronts and handles, and every drawer and pull-out whole (its box too),
//          nothing that sits inside
//   in     the internals: shelves, partitions, vertical panels and any inner drawer (one with no front on the facade) in
//          Atom's inner-set green, in the box drawn faint, without its fronts
//   st     the structure alone: the box, with neither its fronts, its drawers nor what sits inside
// Fly by and Take apart (Atom's canvas) slide each drawer and pull-out out whole, swing each shutter open on its hinges and
// fold each flap, and leave fillers and blind panels on the box; the line under the canvas says how this module comes apart. Which part is where is the one rule in src/split.mjs,
// served as /split.mjs, the same rule the numbers use. A view can be tinted (opts.tint, by kind of part: { front, glass }) to
// show a finish or a glass on the fronts.
import * as THREE from '/vendor/three.module.js';
import { panel } from '/canvas3d.js';
import { comesApart, apartText, inView } from '/split.mjs';

// Atom's colours for each kind of part (web/canvas3d.js)
const COLOURS = { carcass: 0xc9a77c, back: 0xb9b2a6, shelf: 0xa9c28f, front: 0xe3c25a, drawer: 0xd9b48a, hardware: 0x50545a, worktop: 0x8e9aa6, plinth: 0x6f6a63, glass: 0x9fd3e6, profile: 0x7a5a3a };
const groupOf = (p) => p.cut?.group ?? (p.slot === 'shutter' ? 'front' : 'carcass');
// each module's parts are taken apart once (the rule matches drawer boxes to their fronts by place)
const APART = new WeakMap();
export const apartOf = (d) => { if (!APART.has(d)) APART.set(d, comesApart(d.parts ?? [], d.drilling)); return APART.get(d); };
const drillingOf = (d, parts) => { const ids = new Set(parts.map((p) => p.id)); return { panels: (d.drilling?.panels ?? []).filter((x) => ids.has(x.part)) }; };
/** one of the views of a module's parts: the internals drawn as Atom's inner set, so its canvas can put them in focus and
 *  draw the box faint */
export function viewOf(d, mode) {
  if (mode === 'all') return d;
  const A = apartOf(d), r = (p) => A.role.get(p.id);
  let parts = (d.parts ?? []).filter((p) => inView(r(p), mode));
  if (mode === 'in') parts = parts.map((p) => (r(p) === 'inner' ? { ...p, cut: { ...(p.cut ?? {}), group: 'shelf' } } : p));
  return { ...d, parts, drilling: drillingOf(d, parts), internals: parts.filter((p) => r(p) === 'inner').length };
}
const isInner = (d, p) => apartOf(d).role.get(p.id) === 'inner';

const DATA = new Map();
function partsOf(id) {
  if (!DATA.has(id)) DATA.set(id, fetch(`/api/parts/${id}`).then((r) => (r.ok ? r.json() : { parts: [] })).catch(() => ({ parts: [] })));
  return DATA.get(id);
}

// one renderer for every still picture (a page can hold only a few live canvases at once)
let R = null;
/** a still picture of module `id` in one of the views, from the corner; null when there is nothing to draw */
export async function snap(id, mode = 'all', w = 240, h = 180) {
  const d = await partsOf(id); if (!d.parts?.length) return null;
  const data = viewOf(d, mode), focus = (p) => mode !== 'in' || isInner(d, p);
  if (mode === 'in' && !data.internals) return null;
  if (!R) { R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); }
  R.setSize(w, h, false);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(800, 2000, 1500); scene.add(sun);
  const box = new THREE.Box3(), made = [];
  for (const p of data.parts) {
    const g = p.shape === 'cylinder' ? new THREE.CylinderGeometry(p.size[0] / 2, p.size[0] / 2, p.size[1], 16) : p.shape === 'sphere' ? new THREE.SphereGeometry(p.size[0] / 2, 12, 10) : new THREE.BoxGeometry(...p.size);
    const grp = groupOf(p), on = focus(p);
    const mat = new THREE.MeshStandardMaterial({ color: COLOURS[grp] ?? 0xcccccc, roughness: 0.75, transparent: true, opacity: on ? (grp === 'glass' ? 0.45 : 1) : 0.12, depthWrite: on });
    const m = new THREE.Mesh(g, mat); m.position.set(...p.at);
    if (p.shape === 'cylinder' && p.axis === 'x') m.rotation.z = Math.PI / 2;
    if (p.shape === 'cylinder' && p.axis === 'z') m.rotation.x = Math.PI / 2;
    if (p.rot) m.rotation.set(...p.rot.map((x) => (x * Math.PI) / 180), 'XYZ');
    if (on) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0x3a3a3a, transparent: true, opacity: 0.35 })); m.add(e); made.push(e); }
    scene.add(m); made.push(m); m.updateMatrixWorld(true);
    box.expandByObject(m);
  }
  const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()), span = Math.max(sz.x, sz.y, sz.z, 200);
  const cam = new THREE.PerspectiveCamera(35, w / h, 10, 50000), az = -0.6, el = 0.3, dist = span * 2.3;
  cam.position.set(c.x + dist * Math.sin(az) * Math.cos(el), c.y + dist * Math.sin(el), c.z + dist * Math.cos(az) * Math.cos(el)); cam.lookAt(c);
  R.render(scene, cam);
  const url = R.domElement.toDataURL('image/png');
  for (const o of made) { o.geometry?.dispose(); o.material?.dispose(); }
  return url;
}

/** a live canvas of module `id` in `host`, with Atom's controls trimmed to the view */
export async function show(host, id, mode = 'all', opts = {}) {
  host.innerHTML = '<p class="small muted">Loading 3D…</p>';
  const d = await partsOf(id);
  if (!d.parts?.length) { host.innerHTML = '<div class="nopic">No 3D for this module yet: Module Analytics has not drawn its parts.</div>'; return null; }
  const data = { ...viewOf(d, mode), ...(opts.tint ? { tint: opts.tint } : {}) };
  if (mode === 'in' && !data.internals) { host.innerHTML = '<div class="nopic">V2\'s generator draws no separate inside parts for this module: its internals are on the quote only.</div>'; return null; }
  const t = await panel(host, data, { height: opts.height ?? 360, ...(mode === 'in' ? { layer: 'inner', ghost: true } : { layer: 'all' }) });
  const bar = host.querySelector('.c3bar'), btn = (l) => bar?.querySelector(`[data-l="${l}"]`), rename = (l, text) => { const b = btn(l); if (b) b.textContent = text; };
  if (mode === 'sf') { btn('inner')?.remove(); rename('all', 'Structure and facade'); }
  if (mode === 'st') { for (const l of ['inner', 'facade', 'structure']) btn(l)?.remove(); rename('all', 'The structure'); bar?.querySelector('[data-t="fronts"]')?.closest('label')?.remove(); }
  if (mode === 'in') { btn('facade')?.remove(); bar?.querySelector('[data-t="fronts"]')?.closest('label')?.remove(); rename('all', 'With the box'); rename('structure', 'The box'); rename('inner', 'Internals'); }
  // how it comes apart, in the rule's words, where it has fronts to move
  const how = mode === 'all' || mode === 'sf' ? apartText(apartOf(d), { inside: mode === 'all' }) : '';
  if (t && how) host.insertAdjacentHTML('beforeend', `<p class="small c3how"><b>Fly by or Take apart.</b> ${how.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</p>`);
  return t;
}

// still pictures for cards: <img data-snap="<id>" data-mode="all|sf|in">, drawn a few at a time as they scroll into view
const QUEUE = []; let busy = false;
async function drain() {
  if (busy) return; busy = true;
  try {
    while (QUEUE.length) {
      const el = QUEUE.shift(); if (!el.isConnected || el.dataset.done) continue; el.dataset.done = '1';
      const url = await snap(Number(el.dataset.snap), el.dataset.mode ?? 'all').catch(() => null);
      if (url) el.src = url; else el.replaceWith(Object.assign(document.createElement('div'), { className: 'nopic', textContent: el.dataset.mode === 'in' ? 'no inside parts drawn' : 'no 3D yet' }));
    }
  } finally { busy = false; }
}
const IO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { IO.unobserve(e.target); QUEUE.push(e.target); } drain(); }, { rootMargin: '300px' }) : null;
export function thumbs(root) { for (const el of root.querySelectorAll('img[data-snap]')) { if (IO) IO.observe(el); else QUEUE.push(el); } if (!IO) drain(); }

window.Split3D = { show, snap, thumbs, viewOf, apartOf };
window.dispatchEvent(new Event('split3d-ready'));
