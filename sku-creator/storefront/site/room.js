// The photo room: one unit's own model (the GLB SpaceCraft draws) stood, hung or fitted where it goes in a room, with
// a floor, walls and daylight. ?code=B2S takes its photo (window.__shot gives the picture as a JPEG); ?code=B2S&i=1 turns
// in 3D. A wall finish paints the wall; a ceiling is seen from below; a curtain hangs at a window.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const q = new URLSearchParams(location.search), code = q.get('code'), live = q.get('i') === '1';
const W = Number(q.get('w')) || innerWidth, H = Number(q.get('h')) || innerHeight;
const note = (t) => { document.getElementById('note').textContent = t; };

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(live ? Math.min(devicePixelRatio, 2) : 1);
renderer.setSize(W, H);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#e9e2d8');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
scene.add(new THREE.HemisphereLight('#fff6ea', '#9c8b78', 0.9));
const sun = new THREE.DirectionalLight('#fff1dc', 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight('#e4ecff', 0.5);
scene.add(fill);

// ---- the room's own surfaces
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, ...o });
function planks() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024;
  const g = c.getContext('2d');
  const tones = ['#b99670', '#b38f69', '#bf9d77', '#ad8963', '#b69371'];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) {
    g.fillStyle = tones[(i * 3 + j * 2) % tones.length];
    const off = (i % 2) * 170;
    g.fillRect(j * 341 + off - 341, i * 128, 341, 128); g.fillRect(j * 341 + off, i * 128, 341, 128);
    g.fillStyle = 'rgba(70,45,25,0.18)'; g.fillRect(0, i * 128, 1024, 2); g.fillRect(j * 341 + off, i * 128, 2, 128);
  }
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(90,60,35,${Math.random() * 0.05})`; g.fillRect(Math.random() * 1024, Math.random() * 1024, Math.random() * 120, 1); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
/** A wall finish's look: plain, stripes, or a printed pattern in its own colours. */
function wallTexture(hex, pattern) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const g = c.getContext('2d'), base = new THREE.Color(hex), dark = base.clone().multiplyScalar(0.82), light = base.clone().lerp(new THREE.Color('#fffaf2'), 0.35);
  g.fillStyle = `#${base.getHexString()}`; g.fillRect(0, 0, 512, 512);
  if (pattern === 'stripe' || pattern === 'chevron') {
    g.fillStyle = `#${dark.getHexString()}`;
    for (let x = 0; x < 512; x += 64) g.fillRect(x, 0, 22, 512);
  } else if (pattern && pattern !== 'plain' && pattern !== 'texture') {
    g.strokeStyle = `#${dark.getHexString()}`; g.fillStyle = `#${light.getHexString()}`; g.lineWidth = 3;
    for (let y = 32; y < 512; y += 96) for (let x = (y / 96) % 2 ? 80 : 32; x < 512; x += 96) {
      g.beginPath(); for (let a = 0; a < 6; a++) { const r = a % 2 ? 12 : 26, t = (a / 6) * Math.PI * 2; g.lineTo(x + r * Math.cos(t), y + r * Math.sin(t)); } g.closePath(); g.fill(); g.stroke();
    }
  } else if (pattern === 'texture') {
    for (let k = 0; k < 4000; k++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.04})`; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function room({ w = 5, d = 5, h = 2.9, left = -2.5, wall = null, ceilingLid = false, sides = false }) {
  const g = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), mat('#ffffff', { map: planks(), roughness: 0.72 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 3); floor.receiveShadow = true; g.add(floor);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wall ?? mat('#e4ddd2'));
  back.position.set(left + w / 2, h / 2, 0); back.receiveShadow = true; g.add(back);
  const side = new THREE.Mesh(new THREE.PlaneGeometry(d, h), mat('#ddd5c9'));
  side.rotation.y = Math.PI / 2; side.position.set(left, h / 2, d / 2); side.receiveShadow = true; g.add(side);
  if (sides) { const r = side.clone(); r.rotation.y = -Math.PI / 2; r.position.x = left + w; g.add(r); }
  const skirt = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.012), mat('#d6cdbf'));
  skirt.position.set(left + w / 2, 0.04, 0.006); g.add(skirt);
  if (ceilingLid) { const lid = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat('#f1ece4')); lid.rotation.x = Math.PI / 2; lid.position.set(left + w / 2, h, d / 2); g.add(lid); }
  scene.add(g);
  return g;
}
function counter(width, depth = 0.6, top = 0.87) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, top - 0.02, depth), mat('#5f6b62', { roughness: 0.6 }));
  body.position.set(0, (top - 0.02) / 2, depth / 2); body.castShadow = body.receiveShadow = true;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.02, depth + 0.02), mat('#d9d3c7', { roughness: 0.35 }));
  slab.position.set(0, top - 0.01, depth / 2 + 0.01); slab.castShadow = slab.receiveShadow = true;
  g.add(body, slab); scene.add(g);
  return top;
}

// ---- the camera: the unit from the front, a little to the left and above, as a person standing in the room sees it
const camera = new THREE.PerspectiveCamera(36, W / H, 0.05, 60);
function frame(box, { from = new THREE.Vector3(-0.55, 0.24, 1), pad = 1.6, up = false } = {}) {
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const r = Math.max(s.x * 0.5 * (H / W) * 1.05, s.y * 0.5, s.z * 0.35, 0.18);
  const dist = (r * pad) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const dir = from.clone().normalize();
  camera.position.copy(c).addScaledVector(dir, Math.max(dist, up ? 1.2 : 0.8));
  if (!up) camera.position.y = Math.max(camera.position.y, 0.5);
  camera.lookAt(c);
  sun.position.copy(c).add(new THREE.Vector3(-2.6, 4.2, 3.4)); sun.target.position.copy(c);
  const e = Math.max(s.x, s.y, s.z) * 1.6 + 1;
  Object.assign(sun.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 0.1, far: 20 }); sun.shadow.camera.updateProjectionMatrix();
  fill.position.copy(c).add(new THREE.Vector3(3, 2, 2));
  return c;
}

async function main() {
  const r = await fetch(`data/cards/${encodeURIComponent(code)}.json`);
  if (!r.ok) throw new Error(`no unit ${code}`);
  const card = await r.json();
  const st = card.stage ?? { mount: 'floor' };
  note(live ? `${card.name} · drag to turn, scroll to zoom` : '');

  // a wall finish: the wall is the unit
  if (st.mount === 'surface') {
    const t = wallTexture(st.hex ?? '#cfc6b8', st.pattern); t.repeat.set(4.2, 2.9);
    const wm = mat('#ffffff', { map: t, roughness: st.gloss ? 0.12 : 0.9, metalness: st.gloss ? 0.1 : 0 });
    room({ w: 4.2, d: 4, h: 2.9, left: -2.1, wall: wm });
    return frame(new THREE.Box3(new THREE.Vector3(-1.9, 0, 0), new THREE.Vector3(1.9, 2.8, 0.05)), { from: new THREE.Vector3(-0.35, 0.08, 1), pad: 1.15 });
  }

  const gltf = await new GLTFLoader().loadAsync(card.model);
  const obj = gltf.scene;
  obj.rotation.y = THREE.MathUtils.degToRad(st.rot_y || 0);
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  obj.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(obj);
  const s = box.getSize(new THREE.Vector3()), c0 = box.getCenter(new THREE.Vector3());
  obj.position.x -= c0.x;
  obj.position.z -= box.min.z - 0.004;               // its back against the wall, its front to the room (+Z, as SpaceCraft draws it)
  const half = s.x / 2, left = -Math.max(half + 0.9, 1.7), wide = Math.max(s.x + 2.6, 4.2);

  if (st.mount === 'ceiling') {
    // a false ceiling, the size of its room, seen from a corner below
    const rw = Math.max(s.x, 2), rd = Math.max(s.z, 2), hgt = 3.0;
    obj.position.y += hgt - box.max.y;
    obj.position.z -= 0.0;
    room({ w: rw, d: rd, h: hgt, left: -rw / 2, ceilingLid: true, sides: true });
    scene.add(obj);
    const lights = new THREE.PointLight('#ffd9a0', 4, 6, 1.6); lights.position.set(0, hgt - 0.35, rd / 2); scene.add(lights);
    camera.fov = 62; camera.updateProjectionMatrix();
    camera.position.set(rw * 0.32, 1.25, rd * 0.98); camera.lookAt(-rw * 0.12, hgt - 0.2, rd * 0.3);
    sun.position.set(0, 2, rd * 2); sun.target.position.set(0, hgt, rd / 2); sun.intensity = 0.8;
    return;
  }
  if (st.mount === 'window') {
    // a window on the wall behind, the curtain or blind hung in front of it
    const ww = (st.w ?? 1500) / 1000, sill = st.kind === 'blind' ? 0.9 : 0.75, wh = st.kind === 'blind' ? Math.min(s.y, 1.5) : 1.65;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshBasicMaterial({ color: '#dceefa' }));
    glass.position.set(0, sill + wh / 2, 0.003);
    const frameM = mat('#cfc7ba');
    const fr = [[ww + 0.1, 0.05, 0, sill + wh + 0.025], [ww + 0.1, 0.05, 0, sill - 0.025], [0.05, wh, -ww / 2 - 0.025, sill + wh / 2], [0.05, wh, ww / 2 + 0.025, sill + wh / 2]];
    for (const [bw, bh, x, y] of fr) { const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 0.04), frameM); b.position.set(x, y, 0.02); scene.add(b); }
    scene.add(glass);
    room({ w: wide, d: 4.5, h: 2.9, left: -wide / 2 + 0.2 - (wide / 2 - 1.2) * 0.3 });
    const top = st.kind === 'blind' ? sill + wh + 0.08 : 2.7;
    obj.position.y += top - box.max.y;
    obj.position.z += 0.05;
    scene.add(obj);
    box = new THREE.Box3().setFromObject(obj);
    return frame(box.union(new THREE.Box3(new THREE.Vector3(-ww / 2, sill, 0), new THREE.Vector3(ww / 2, sill + wh, 0))), { pad: 1.3 });
  }
  let y0 = 0;
  if (st.mount === 'wall') y0 = (st.y ?? 1400) / 1000;
  if (st.mount === 'counter') { y0 = counter(Math.max(s.x + 0.6, 1.2), Math.max(s.z + 0.05, 0.6)); }
  if (st.mount === 'ceiling-hung') y0 = 2.9 - s.y;
  obj.position.y += y0 - box.min.y;
  room({ w: wide, d: 5, h: Math.max(2.9, y0 + s.y + 0.15), left });
  scene.add(obj);
  box = new THREE.Box3().setFromObject(obj);
  // a wall unit is seen with a little of the floor under it; a counter piece with its counter
  if (st.mount === 'counter') box.union(new THREE.Box3(new THREE.Vector3(-s.x / 2 - 0.1, 0.55, 0), new THREE.Vector3(s.x / 2 + 0.1, y0, 0.6)));
  if (st.mount === 'ceiling-hung') return frame(box, { from: new THREE.Vector3(-0.35, -0.35, 1), pad: 1.4, up: true });
  return frame(box, { pad: s.y > 1.8 ? 1.32 : s.x > 2 ? 1.3 : 1.6 });
}

let controls = null;
const t0 = performance.now();
main().then((target) => {
  if (live) {
    controls = new OrbitControls(camera, renderer.domElement);
    if (target) controls.target.copy(target); else controls.target.set(0, 2.4, 1.2);
    controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.62; controls.minDistance = 0.4; controls.maxDistance = 12;
    controls.update();
  }
  const loop = () => { if (controls) controls.update(); renderer.render(scene, camera); if (live) requestAnimationFrame(loop); };
  loop();
  window.__ready = Math.round(performance.now() - t0);
}).catch((e) => { window.__error = String(e && e.message || e); note(`Could not show it: ${window.__error}`); });

window.__shot = (quality = 0.86) => { renderer.render(scene, camera); return renderer.domElement.toDataURL('image/jpeg', quality); };
addEventListener('resize', () => { if (!live) return; renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
