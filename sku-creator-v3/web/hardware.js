// SKU Creator V3: the hardware page. Each maker's part as meshed from its own CAD file, to turn round and check.
import * as THREE from '/vendor/three.module.js';
import { OrbitControls } from '/vendor/OrbitControls.js';
import { loadPart } from '/cadmesh.js';
export const PARTS = [
  { id: 'hettich-sensys-8645i', name: 'Hettich Sensys 8645i hinge (110°, overlay)', note: 'article 9071238' },
  { id: 'hettich-cross-plate-9075063', name: 'Hettich cross mounting plate, distance 5.0', note: 'article 9075063 (CAD 9071668)' },
  { id: 'hettich-innotech-atira-side-70-470', name: 'InnoTech Atira drawer sides, 70 mm, NL 470 (standard)', note: 'article 9194398, left and right' },
  { id: 'hettich-quadro-v6-silent', name: 'Quadro V6 Silent System runners (InnoTech Atira)', note: 'CAD 45299 (9290625, 350 mm, 16 mm sides)' },
  { id: 'hettich-avantech-you-side-101', name: 'AvanTech YOU drawer side set, 101 mm (premium)', note: 'article 9353424 (CAD 9353338), NL 400' },
  { id: 'hettich-avantech-you-side-187', name: 'AvanTech YOU drawer side set, 187 mm (premium)', note: 'article 9353442 (CAD 9353356), NL 400' },
  { id: 'hettich-actro-you-runner', name: 'Actro YOU runners, Silent System (AvanTech YOU)', note: 'article 9318192 (CAD 9257008), L 40 kg, 500 mm' },
  { id: 'hettich-handle-matrica-160', name: 'Handle Matrica, 160 mm pitch', note: 'article 9112994' },
  { id: 'hettich-duo-lift-18', name: 'Duo Lift wardrobe lift (the shape of HomeLane\'s Duo Lift 15)', note: 'article 9079882, Duo Lift 18, at 750 inside' },
];
const el = document.getElementById('view'), renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio); el.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xf4f3ef);
const camera = new THREE.PerspectiveCamera(35, 1, 1, 5000), controls = new OrbitControls(camera, renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f96, 1.6)); const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(200, 300, 250); scene.add(sun);
const grid = new THREE.GridHelper(400, 40, 0xbbbbbb, 0xdddddd); scene.add(grid);
let mesh = null;
const size = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
addEventListener('resize', size); size();
(function loop() { requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); })();
async function show(p) {
  const d = await loadPart(p.id); if (!d) return;
  if (mesh) scene.remove(mesh);
  mesh = new THREE.Mesh(d.geometry, new THREE.MeshStandardMaterial({ color: 0xc9ced4, metalness: 0.85, roughness: 0.3, side: THREE.DoubleSide }));
  scene.add(mesh);
  const bb = new THREE.Box3().setFromObject(mesh), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3()).length();
  grid.position.y = bb.min.y; controls.target.copy(c); camera.position.set(c.x + s * 1.1, c.y + s * 0.8, c.z + s * 1.3);
  document.getElementById('info').innerHTML = `<p>${p.name}, ${p.note}.<br>${d.faces} faces, ${d.indices.length / 3} triangles${d.skipped ? `, ${d.skipped} faces not meshed` : ''}.<br>${Math.round(s0(d, 0))} × ${Math.round(s0(d, 1))} × ${Math.round(s0(d, 2))} mm.<br>Source: ${d.source}, file ${d.file}.</p>`;
  document.querySelectorAll('.part').forEach((b) => b.classList.toggle('on', b.dataset.id === p.id));
}
const s0 = (d, k) => d.bbox[1][k] - d.bbox[0][k];
// parts approved in the CAD studio (data/hardware/index.json, written on approval by a person)
for (const x of await fetch('/data/hardware/index.json').then((r) => (r.ok ? r.json() : [])).catch(() => [])) if (!PARTS.some((p) => p.id === x.id)) PARTS.push({ id: x.id, name: x.name, note: `${x.note}, from the CAD studio, approved by ${x.approvedBy}` });
document.getElementById('list').innerHTML = PARTS.map((p) => `<button class="part" data-id="${p.id}">${p.name}</button>`).join('');
document.getElementById('list').addEventListener('click', (e) => { const b = e.target.closest('.part'); if (b) show(PARTS.find((p) => p.id === b.dataset.id)); });
window.HW = { show, PARTS, scene, camera, controls };
show(PARTS.find((p) => p.id === location.hash.slice(1)) ?? PARTS[0]);
