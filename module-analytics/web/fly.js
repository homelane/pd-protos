// A module in 3D, taken apart (PD, 25 Nov 2026: "open every module as a fly-by from the side and show its details"):
// the parts V2's generator built (npm run deconstruct), each where V2 put it, with every drilled hole on its panel. Fly by
// sweeps the camera from the front round to the side while the module comes apart, then puts it back. Drag to turn,
// wheel to zoom, click a part for its size, edging and holes. three.js is served from V2's own packages on this Mac.
import * as THREE from '/vendor/three.module.js';

const COLOURS = { carcass: 0xc9a77c, back: 0xb9b2a6, shelf: 0xa9c28f, front: 0xe3c25a, drawer: 0xd9b48a, hardware: 0x50545a, worktop: 0x8e9aa6, plinth: 0x6f6a63, glass: 0x9fd3e6, profile: 0x7a5a3a };
const HOLE = { 'joint cam': 0xd2452f, 'joint bolt': 0xd2452f, dowel: 0x2f6fd2, 'hinge cup': 0x8a2fd2, 'hinge plate': 0x8a2fd2, 'shelf pin': 0x2f9a4a, runner: 0xd28a2f, handle: 0x222222 };

// the module's parts and holes as a three.js scene, shared by the fly-by and the cards' pictures
function buildScene(data) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(800, 2000, 1500); scene.add(sun);

  // the unit's centre, so it comes apart from the middle
  const b = data.bounds ?? { w: 600, h: 720, d: 560 };
  const ps = data.parts;
  const lo = [0, 1, 2].map((i) => Math.min(...ps.map((p) => p.at[i] - p.size[i] / 2)));
  const hi = [0, 1, 2].map((i) => Math.max(...ps.map((p) => p.at[i] + p.size[i] / 2)));
  const mid = new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 300);

  const group = new THREE.Group(); scene.add(group);
  const meshes = [];
  for (const p of ps) {
    const g = p.shape === 'cylinder' ? new THREE.CylinderGeometry(p.size[0] / 2, p.size[0] / 2, p.size[1], 20)
      : p.shape === 'sphere' ? new THREE.SphereGeometry(p.size[0] / 2, 16, 12)
      : new THREE.BoxGeometry(...p.size);
    const grp = p.cut?.group ?? (p.slot === 'shutter' ? 'front' : 'carcass');
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: COLOURS[grp] ?? 0xcccccc, roughness: 0.75, transparent: grp === 'glass', opacity: grp === 'glass' ? 0.45 : 1 }));
    m.position.set(...p.at);
    if (p.shape === 'cylinder' && p.axis === 'x') m.rotation.z = Math.PI / 2;
    if (p.shape === 'cylinder' && p.axis === 'z') m.rotation.x = Math.PI / 2;
    if (p.rot) m.rotation.set(...p.rot.map((d) => (d * Math.PI) / 180), 'XYZ');
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0x3a3a3a, transparent: true, opacity: 0.35 }));
    m.add(edges);
    m.userData = { part: p, home: m.position.clone(), group: grp };
    group.add(m); meshes.push(m);
  }
  // every hole, a small disc where V2's drilling put it (in the assembled unit), carried with its panel when it moves
  const holes = new THREE.Group(); group.add(holes);
  const byPartId = new Map(meshes.map((m) => [m.userData.part.id, m]));
  for (const dp of data.drilling?.panels ?? []) {
    const owner = byPartId.get(dp.part);
    for (const o of dp.ops) {
      const [purpose, , , , dia, , at] = o;
      const s = new THREE.Mesh(new THREE.SphereGeometry(Math.max(dia / 2, 4) + span / 250, 10, 8), new THREE.MeshBasicMaterial({ color: HOLE[purpose] ?? 0xff0000 }));
      s.position.set(...at);
      s.userData = { owner, home: s.position.clone(), op: o, panel: dp };
      holes.add(s);
    }
  }
  return { scene, meshes, holes, mid, span };
}

const placeCamera = (camera, mid, az, el, dist) => {
  camera.position.set(mid.x + dist * Math.sin(az) * Math.cos(el), mid.y + dist * Math.sin(el), mid.z + dist * Math.cos(az) * Math.cos(el));
  camera.lookAt(mid);
};

// a still picture of a module from the corner, for a card: one renderer for every card (a page can hold only a few
// live 3D views at once)
let snapper = null;
window.snapModule = (data, w = 320, h = 240) => {
  if (!data?.parts?.length) return null;
  if (!snapper) { snapper = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); snapper.setPixelRatio(Math.min(window.devicePixelRatio, 2)); }
  snapper.setSize(w, h, false);
  const { scene, holes, mid, span, meshes } = buildScene(data);
  holes.visible = false;
  const camera = new THREE.PerspectiveCamera(35, w / h, 10, 50000);
  placeCamera(camera, mid, -0.6, 0.3, span * 2.3);
  snapper.render(scene, camera);
  const url = snapper.domElement.toDataURL('image/png');
  for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); }
  return url;
};

window.flyModule = (host, data, onPick) => {
  host.innerHTML = '';
  const W = host.clientWidth || 600, H = W < 500 ? 340 : 440;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(W, H);
  host.appendChild(renderer.domElement);
  const { scene, meshes, holes, mid, span } = buildScene(data);

  const camera = new THREE.PerspectiveCamera(35, W / H, 10, 50000);
  // a narrow view stands further back, so the whole unit fits across it
  let az = -0.5, el = 0.35, dist = span * 2.6 * Math.max(1, 1.25 / (W / H)), explode = 0;
  const place = () => placeCamera(camera, mid, az, el, dist);
  const apart = (k) => {
    explode = k;
    for (const m of meshes) {
      const d = m.userData.home.clone().sub(mid);
      m.position.copy(m.userData.home).add(d.multiplyScalar(k * 0.9));
    }
    for (const h of holes.children) {
      const o = h.userData.owner;
      h.position.copy(h.userData.home).add(o ? o.position.clone().sub(o.userData.home) : new THREE.Vector3());
    }
  };
  const draw = () => renderer.render(scene, camera);
  place(); draw();

  // drag to turn, wheel to zoom, click to pick
  let drag = null, moved = false;
  renderer.domElement.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; moved = false; stop(); });
  window.addEventListener('pointerup', () => { drag = null; });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
    az -= dx * 0.008; el = Math.max(-0.2, Math.min(1.4, el + dy * 0.006)); drag = [e.clientX, e.clientY]; place(); draw();
  });
  renderer.domElement.addEventListener('wheel', (e) => { e.preventDefault(); dist = Math.max(span * 0.6, Math.min(span * 12, dist * (1 + e.deltaY * 0.001))); place(); draw(); }, { passive: false });
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let picked = null;
  renderer.domElement.addEventListener('click', (e) => {
    if (moved) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(meshes.filter((m) => m.visible), false)[0];
    if (picked) picked.material.emissive?.setHex(0x000000);
    picked = hit?.object ?? null;
    if (picked) picked.material.emissive.setHex(0x553300);
    draw();
    const p = picked?.userData.part;
    onPick?.(p ? { part: p, drilled: (data.drilling?.panels ?? []).find((d) => d.part === p.id) ?? null } : null);
  });

  // fly by: from the front round to the side, coming apart on the way and back together at the end (about 9 s)
  let raf = 0;
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  const fly = () => {
    stop();
    const t0 = performance.now(), az0 = -0.15, az1 = Math.PI / 2 + 0.35, dur = 9000;
    const ease = (x) => 0.5 - Math.cos(Math.PI * x) / 2;
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      az = az0 + (az1 - az0) * ease(Math.min(1, t / 0.6));
      el = 0.15 + 0.3 * Math.sin(Math.PI * t);
      apart(t < 0.25 ? 0 : t < 0.55 ? ease((t - 0.25) / 0.3) : t < 0.8 ? 1 : 1 - ease((t - 0.8) / 0.2));
      place(); draw();
      if (t < 1) raf = requestAnimationFrame(step); else raf = 0;
    };
    raf = requestAnimationFrame(step);
  };
  return {
    fly,
    apart: (k) => { stop(); apart(k); draw(); },
    show: (what, on) => {
      if (what === 'holes') holes.visible = on;
      else for (const m of meshes) if ((what === 'fronts' && (m.userData.group === 'front' || m.userData.group === 'glass')) || (what === 'hardware' && m.userData.group === 'hardware')) m.visible = on;
      // a hole goes with its panel: a hidden door takes its hinge cups with it
      for (const h of holes.children) h.visible = h.userData.owner ? h.userData.owner.visible : true;
      draw();
    },
    view: (name) => { stop(); ({ front: () => { az = 0; el = 0.05; }, side: () => { az = Math.PI / 2; el = 0.05; }, top: () => { az = 0; el = 1.4; }, corner: () => { az = -0.6; el = 0.35; } })[name](); place(); draw(); },
    dispose: () => { stop(); renderer.dispose(); },
  };
};
window.dispatchEvent(new Event('fly-ready'));
