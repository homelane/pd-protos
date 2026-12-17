// The 3D Studio's one screen: V2's live items on the left, the chosen one in 3D in the middle (each of its looks), its
// photos, checks and size on the right.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const api = async (p) => { const r = await fetch(p); const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j; };
const LOOK = { v2: 'V2', studio: 'Studio', real: 'Real' };

// ---- the stage ----
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#ddd5ca');
const pmrem = new THREE.PMREMGenerator(renderer); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.6;
// a real room's light, photographed (a sunny loft, Poly Haven, CC0), when the studio has it: soft daylight from its
// windows; the sun lamp below then only adds the shadow
new RGBELoader().load('/room.hdr', (hdr) => { hdr.mapping = THREE.EquirectangularReflectionMapping; scene.environment = pmrem.fromEquirectangular(hdr).texture; scene.environmentIntensity = 0.85; scene.environmentRotation = new THREE.Euler(0, 2.2, 0); key.intensity = 1.1; hdr.dispose(); }, undefined, () => {});
const camera = new THREE.PerspectiveCamera(35, 1, 0.02, 60);
const controls = new OrbitControls(camera, canvas); controls.enableDamping = true;
const key = new THREE.DirectionalLight('#fff1df', 1.8); key.position.set(-2.4, 3.6, 2.6); key.castShadow = true;
key.shadow.mapSize.set(4096, 4096); Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); key.shadow.radius = 6; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
scene.add(key, new THREE.HemisphereLight('#fffaf2', '#a89a8b', 0.35));
const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: '#cbbfae', roughness: 0.6 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const loader = new GLTFLoader();
let current = null;
function resize() { const r = canvas.parentElement.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(canvas.parentElement);
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
// for checking a view from the console: STUDIO.look(cameraXYZ, targetXYZ) in metres
window.STUDIO = { look: (p, t) => { camera.position.set(...p); controls.target.set(...t); controls.update(); }, scene };

async function show(url) {
  $('msg').textContent = 'Making the model…'; $('msg').hidden = false;
  try {
    const g = await loader.loadAsync(url);
    if (current) scene.remove(current);
    current = g.scene;
    current.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    const box = new THREE.Box3().setFromObject(current), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    current.position.y -= box.min.y; scene.add(current);
    const s = Math.max(size.x, size.y, size.z, 0.3);
    controls.target.set(c.x, size.y * 0.45, c.z);
    camera.position.set(c.x + s * 1.35, size.y * 0.9 + s * 0.45, c.z + s * 1.6);
    controls.update();
    $('msg').hidden = true;
  } catch (e) { $('msg').textContent = `Not made: ${e.message}`; }
}

// ---- the list ----
let rows = [], picked = null, look = null;
async function load() {
  const p = new URLSearchParams({ q: $('q').value, category: $('category').value, limit: 120 });
  try {
    const j = await api(`/api/items?${p}`);
    rows = j.rows;
    $('count').textContent = `${j.total.toLocaleString('en-IN')} bed${j.total === 1 ? '' : 's'}${j.total > rows.length ? `, the first ${rows.length} shown` : ''}`;
    $('list').innerHTML = rows.map((r, i) => `<li data-i="${i}" class="${picked && picked.sku_id === r.sku_id ? 'on' : ''}"><span class="name">${esc(r.name)}</span><span class="code">${esc(r.code)}</span><span class="chips"><span class="chip">${r.category_code === 'furniture.kids' ? 'Kids' : 'Bed'}</span></span></li>`).join('');
  } catch (e) { $('count').textContent = e.message; $('list').innerHTML = ''; }
}
$('list').addEventListener('click', (e) => { const li = e.target.closest('li'); if (li) pick(rows[Number(li.dataset.i)]); });
let t; for (const id of ['q', 'category']) $(id).addEventListener(id === 'q' ? 'input' : 'change', () => { clearTimeout(t); t = setTimeout(load, 220); });

async function pick(r, l) {
  picked = r; look = l || r.looks[0];
  document.querySelectorAll('#list li').forEach((li) => li.classList.toggle('on', rows[Number(li.dataset.i)]?.sku_id === r.sku_id));
  try { history.replaceState(null, '', `#${encodeURIComponent(r.code)}`); } catch {}
  const base = `/api/items/${encodeURIComponent(r.code)}`;
  $('side').innerHTML = `<div><h2>${esc(r.name)}</h2><div class="code">${esc(r.code)} · ${esc(r.category_code)}</div><div class="code">${esc(r.generator_key || '')}</div></div>
    <div id="rep"><p class="note">Making the ${LOOK[look]} look…</p></div>
    <div><h3>Photos in V2's catalogue</h3><div class="photos" id="photos"></div></div>
    <div><h3>Download</h3><a href="${base}/model.glb?look=${look}" download="${esc(r.code)}.glb">${esc(r.code)}, GLB</a></div>`;
  const ph = [];
  for (let n = 0; n < 4; n++) ph.push(`<img src="${base}/photo/${n}.jpg" alt="" onerror="this.remove()">`);
  $('photos').innerHTML = ph.join('');
  await show(`${base}/model.glb?look=${look}`);
  try {
    const k = await api(`${base}/report?look=${look}`);
    const b = k.bounds_mm;
    $('rep').innerHTML = `${b ? `<div class="nums"><div class="num"><b>${b.w}</b><span>width mm</span></div><div class="num"><b>${b.d}</b><span>depth mm</span></div><div class="num"><b>${b.h}</b><span>height mm</span></div></div>` : ''}
      <div class="nums" style="margin-top:6px"><div class="num"><b>${(k.bytes / 1e6).toFixed(1)}</b><span>MB</span></div><div class="num"><b>${k.triangles ? Math.round(k.triangles / 1000) + 'k' : 'n/a'}</b><span>triangles</span></div><div class="num"><b>${(k.ms / 1000).toFixed(1)}</b><span>seconds to make</span></div></div>
      ${rulesHtml(k)}`;
  } catch (e) { $('rep').innerHTML = `<p class="note">${esc(e.message)}</p>`; }
}
function rulesHtml(k) {
  const rs = k.rules || [], bad = rs.filter((x) => !x.ok);
  const musts = bad.filter((x) => x.severity === 'must').length;
  const byArea = {}; for (const x of rs) (byArea[x.area] ||= []).push(x);
  return `<h3 style="margin-top:12px">Bed rules ${esc(k.rules_version || '')}</h3>
    <p class="note">${rs.length - bad.length} of ${rs.length} pass${musts ? `; <b style="color:var(--bad)">${musts} must${musts > 1 ? 's' : ''} fail</b>` : ''}</p>
    <details ${bad.length ? 'open' : ''}><summary>Every rule</summary>${Object.entries(byArea).map(([a, xs]) => `<div class="area">${esc(a)}</div><ul class="checks">${xs.map((x) => `<li class="${x.ok ? '' : x.severity === 'must' ? 'bad' : 'warn'}" title="${esc(x.id)}">${esc(x.what)}</li>`).join('')}</ul>`).join('')}</details>
    <h3 style="margin-top:12px">Model checks</h3><ul class="checks">${k.checks.filter((c) => !c.id.startsWith('bed.')).map((c) => `<li class="${c.ok ? '' : 'bad'}">${esc(c.what)}</li>`).join('')}</ul>`;
}

// ---- header ----
(async () => {
  try { const h = await api('/api/health'); $('v2dot').classList.toggle('on', h.v2); } catch {}
  try { const r = await api('/api/rules'); $('rulesv').textContent = `Bed rules ${r.version}, ${r.rules.length} rules`; } catch {}
  try {
    const b = await api('/api/board');
    $('category').innerHTML += b.categories.map((c) => `<option value="${esc(c.category)}">${c.category === 'furniture.kids' ? 'Kids\' beds' : 'Beds'} (${c.total})</option>`).join('');
  } catch {}
  await load();
  const want = decodeURIComponent(location.hash.slice(1));
  if (want) { const j = await api(`/api/items?q=${encodeURIComponent(want)}&limit=20`).catch(() => ({ rows: [] })); const r = j.rows.find((x) => x.code === want); if (r) pick(r); }
})();
