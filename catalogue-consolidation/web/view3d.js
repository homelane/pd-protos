// Project Atom: a module in 3D (PD, 28 Nov 2026: "2D and 3D visuals on the canvas of the modules"). The parts V2's
// generator built for Module Analytics (each panel, front, drawer and leg where it sits), as a three.js scene: it turns
// slowly; drag to turn it, wheel to zoom. three.js is served from V2's own packages on this Mac (nothing from the internet).
import * as THREE from '/vendor/three.module.js';

const COLOURS = { carcass: 0xc9a77c, back: 0xb9b2a6, shelf: 0xa9c28f, front: 0xe3c25a, drawer: 0xd9b48a, hardware: 0x50545a, worktop: 0x8e9aa6, plinth: 0x6f6a63, glass: 0x9fd3e6, profile: 0x7a5a3a };

function mount(el, data, opts = {}) {
  const w = el.clientWidth || 320, h = opts.height ?? 260;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setSize(w, h);
  el.innerHTML = ''; el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(800, 2000, 1500); scene.add(sun);
  const ps = data.parts ?? [];
  if (!ps.length) { el.innerHTML = '<p class="sub">No 3D parts for this module.</p>'; return () => {}; }
  const lo = [0, 1, 2].map((i) => Math.min(...ps.map((p) => p.at[i] - p.size[i] / 2)));
  const hi = [0, 1, 2].map((i) => Math.max(...ps.map((p) => p.at[i] + p.size[i] / 2)));
  const mid = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 300);
  const group = new THREE.Group(); scene.add(group);
  for (const p of ps) {
    const g = p.shape === 'cylinder' ? new THREE.CylinderGeometry(p.size[0] / 2, p.size[0] / 2, p.size[1], 20)
      : p.shape === 'sphere' ? new THREE.SphereGeometry(p.size[0] / 2, 16, 12)
      : new THREE.BoxGeometry(...p.size);
    const grp = p.cut?.group ?? (p.slot === 'shutter' ? 'front' : 'carcass');
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: COLOURS[grp] ?? 0xcccccc, roughness: 0.75, transparent: grp === 'glass', opacity: grp === 'glass' ? 0.45 : 1 }));
    m.position.set(p.at[0] - mid.x, p.at[1] - mid.y, p.at[2] - mid.z);
    if (p.shape === 'cylinder' && p.axis === 'x') m.rotation.z = Math.PI / 2;
    if (p.shape === 'cylinder' && p.axis === 'z') m.rotation.x = Math.PI / 2;
    if (p.rot) m.rotation.set(...p.rot.map((d) => (d * Math.PI) / 180), 'XYZ');
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0x3a3a3a, transparent: true, opacity: 0.35 })));
    group.add(m);
  }
  const camera = new THREE.PerspectiveCamera(35, w / h, 10, span * 20);
  let theta = -0.6, phi = 0.35, dist = span * 2.4, spin = true, drag = null, raf = 0;
  const place = () => { camera.position.set(dist * Math.sin(theta) * Math.cos(phi), dist * Math.sin(phi), dist * Math.cos(theta) * Math.cos(phi)); camera.lookAt(0, 0, 0); };
  const c = renderer.domElement;
  c.style.cursor = 'grab'; c.title = 'Drag to turn, wheel to zoom';
  c.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; spin = false; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing'; });
  c.addEventListener('pointermove', (e) => { if (!drag) return; theta -= (e.clientX - drag[0]) * 0.01; phi = Math.max(-1.2, Math.min(1.2, phi + (e.clientY - drag[1]) * 0.01)); drag = [e.clientX, e.clientY]; });
  c.addEventListener('pointerup', () => { drag = null; c.style.cursor = 'grab'; });
  c.addEventListener('wheel', (e) => { e.preventDefault(); dist = Math.max(span * 0.8, Math.min(span * 6, dist * (e.deltaY > 0 ? 1.1 : 0.9))); }, { passive: false });
  const tick = () => { if (!el.isConnected) { dispose(); return; } if (spin) theta += 0.004; place(); renderer.render(scene, camera); raf = requestAnimationFrame(tick); };
  function dispose() { cancelAnimationFrame(raf); renderer.dispose(); scene.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); }); }
  tick();
  return dispose;
}

const cache = new Map();
/** draw module `id` in 3D into element `el` */
async function show(el, id, opts) {
  el.innerHTML = '<p class="sub">Loading 3D…</p>';
  if (!cache.has(id)) { const r = await fetch(`/api/parts/${id}`); cache.set(id, r.ok ? await r.json() : { parts: [] }); }
  return mount(el, cache.get(id), opts);
}
window.Module3D = { show };
