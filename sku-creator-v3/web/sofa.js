// SKU Creator V3, loop L1 on the page: the sofa built from its rulebook (src/sofa.mjs), drawn as upholstery (web/sofa3d.js),
// under a soft studio light on white like the store's photos, with the store photo taken from the same side beside it.
// window.SOFA is what the review passes and the GLB export drive headless (scripts/sofa.mjs).
import * as THREE from '/vendor/three.module.js';
import { OrbitControls } from '/vendor/OrbitControls.js';
import { RoomEnvironment } from '/vendor/RoomEnvironment.js';
import { buildSofa, checkSofa, minW, normalise, modelConfig } from '/src/sofa.mjs';
import { SOFA, FABRICS, ACCENTS, LEG_FINISHES, MODELS, CONFIG_KEYS } from '/src/rules/sofa.mjs';
import { sofaGroup, makeLooks } from '/sofa3d.js';

const $ = (s) => document.querySelector(s), ESC = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const q = new URLSearchParams(location.search);
if (q.has('bare')) document.body.classList.add('bare');
// a whole configuration (with its tuning) as ?cfg=<base64url JSON>, as the sofa maker links it; else one key a parameter
const cfg0 = (() => { try { return q.has('cfg') ? JSON.parse(atob(q.get('cfg').replace(/-/g, '+').replace(/_/g, '/'))) : null; } catch { return null; } })();
const S = normalise(cfg0 ?? Object.fromEntries([...q].filter(([k]) => CONFIG_KEYS.includes(k))));

// the store photos each view is matched to, per model (V3's .data/sofa/photos); cameras in metres for the model's own size,
// moved out with the sofa's width when it is changed
const CAMS = {
  capria: { front: ['Front', 1, [0, 1.02, 6.4], [0, 0.44, 0], 24], quarter: ['Three quarter', 8, [-3.7, 1.75, 4.6], [0.05, 0.42, 0], 25], arm: ['Arm and panel', 5, [-2.15, 0.95, 1.75], [-0.75, 0.45, 0.05], 34],
    cushions: ['Cushions', 2, [-0.25, 0.92, 2.05], [-0.35, 0.55, 0], 34], side: ['Side', 4, [-3.4, 0.75, -0.6], [-1.1, 0.42, -0.1], 30] },
  martha: { front: ['Front', 1, [0, 1.0, 5.2], [0, 0.45, 0], 24], cushions: ['Back cushion', 4, [0.35, 0.95, 1.55], [0.55, 0.62, 0], 34], arm: ['Arm and inlay', 2, [1.45, 0.8, 1.55], [0.75, 0.48, 0.1], 34],
    leg: ['Arm front and leg', 5, [1.3, 0.55, 1.35], [0.82, 0.32, 0.2], 34] },
  verdant: { front: ['Front', 2, [0.95, 1.25, 2.7], [0, 0.45, 0], 31], arm: ['Arm', 6, [1.05, 0.95, 1.9], [0.25, 0.45, 0], 30], room: ['Straight on', 1, [0, 0.8, 2.4], [0, 0.45, 0], 36] },
  cassidy: { front: ['Front', 1, [0, 1.05, 5.4], [0, 0.48, 0], 24], cushions: ['Arm and back', 3, [-1.05, 0.95, 1.55], [-0.6, 0.55, 0.05], 36], arm: ['Arm front, metal panel', 5, [-1.35, 0.75, 1.25], [-0.95, 0.42, 0.25], 34],
    side: ['Side', 4, [-3.3, 0.85, -0.15], [0, 0.55, -0.05], 26] },
};
const viewsOf = (model) => Object.fromEntries(Object.entries(CAMS[model]).map(([k, [label, n, pos, at, fov]]) => [k, { label, photo: `${model}_${String(n).padStart(2, '0')}.jpg`, pos, at, fov }]));
export let VIEWS = viewsOf(S.model);
// the cameras any sofa has, worked out from its size: the sofa maker matches each of a sofa's photos to one of these
export const GENERIC = ['front', 'quarter-left', 'quarter-right', 'side-left', 'side-right', 'arm-left', 'top'];
function genericCam(tag) {
  const W = S.W / 1000, D = S.D / 1000, H = S.H / 1000, far = Math.max(W, 1.1) * 2.55;
  const c = { front: [[0, H * 1.12, far], [0, H * 0.46, 0], 24], 'quarter-left': [[-far * 0.62, H * 1.9, far * 0.78], [0, H * 0.44, 0], 25], 'quarter-right': [[far * 0.62, H * 1.9, far * 0.78], [0, H * 0.44, 0], 25],
    'side-left': [[-far * 0.95, H * 0.95, D * 0.15], [0, H * 0.45, 0], 26], 'side-right': [[far * 0.95, H * 0.95, D * 0.15], [0, H * 0.45, 0], 26],
    'arm-left': [[-W * 0.85, H * 1.05, D * 1.7], [-W * 0.36, H * 0.5, D * 0.1], 34], top: [[0, H * 3.2, far * 0.7], [0, H * 0.35, 0], 26] }[tag];
  if (!c) return false;
  camera.position.set(...c[0]); camera.fov = c[2]; camera.updateProjectionMatrix(); controls.target.set(...c[1]); controls.update(); return true;
}
let view = q.get('view') && VIEWS[q.get('view')] ? q.get('view') : 'front';

/* ---------------- the scene: white like the store's photos, a room's soft light, one key light for the floor's shadow ---------------- */
const host = $('#cv');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;   // PCF takes a blur radius (PCFSoft doesn't)
host.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xffffff);
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.47;
const key = new THREE.DirectionalLight(0xfff6ec, 0.95); key.position.set(-1.4, 4.6, 2.6); key.castShadow = true;
key.shadow.mapSize.set(4096, 4096); Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 0.5, far: 12 }); key.shadow.radius = 10; key.shadow.blurSamples = 16; key.shadow.bias = -0.0003; key.shadow.normalBias = 0.012;
scene.add(key);
const fill = new THREE.DirectionalLight(0xf2f4ff, 0.34); fill.position.set(3, 2, 4); scene.add(fill);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.2 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
ground.visible = false;   // the key light's floor shadow read as a hard grey band (review passes 2 to 6): the contact shadow alone
// a soft shadow where the sofa meets the floor, as a studio's big soft light leaves one (drawn here, not in the GLB: the room
// it stands in makes its own)
const contact = (() => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.filter = 'blur(22px)'; g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.roundRect(60, 50, 392, 156, 30); g.fill();
  const t = new THREE.CanvasTexture(c), m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.7 }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.001; m.renderOrder = -1; scene.add(m); return m;
})();
const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 60);
const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true;
function size() { const r = host.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / Math.max(1, r.height); camera.updateProjectionMatrix(); }
new ResizeObserver(size).observe(host); size();
function setView(k) {
  if (!VIEWS[k]) k = 'front';
  view = k; const v = VIEWS[k], m = MODELS[S.model], kx = S.W / m.W, kz = S.D / m.D, ky = S.H / m.H;   // the camera moves out with the size
  camera.position.set(v.pos[0] * kx, v.pos[1] * ky, v.pos[2] * Math.max(kx, kz)); camera.fov = v.fov; camera.updateProjectionMatrix(); controls.target.set(v.at[0] * kx, v.at[1] * ky, v.at[2] * kz); controls.update(); views(); info(); }
(function loop() { requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); })();

/* ---------------- the fabrics' scans (3D Studio's, served at /fabric/<scan>/) ---------------- */
const loader = new THREE.TextureLoader(), scans = {};
const scan = (name) => (scans[name] ??= Promise.all(['normal', 'orm'].map((m) => loader.loadAsync(`/fabric/${name}/${m}.jpg`).catch(() => null))).then(([normal, orm]) => {
  if (orm) orm.colorSpace = THREE.NoColorSpace; if (normal) normal.colorSpace = THREE.NoColorSpace; return { normal, orm };
}));

/* ---------------- build and draw ---------------- */
// the Capria's swatch photo (store photo 7), for its own cloth's pattern
const swatch = new Promise((ok) => { const im = new Image(); im.onload = () => ok({ img: im }); im.onerror = () => ok(null); im.src = '/sofa/photos/capria_07.jpg'; });
let current = null, sofa = null, building = null;
// ?glb=<file>: a model as made (data/sofa/models, e.g. cloth/capria.glb, the Blender cloth pass) in place of the build, to compare
const GLB = new URLSearchParams(location.search).get('glb');
async function loadGlb(file) {
  const { GLTFLoader } = await import('/vendor/GLTFLoader.js');
  const g = (await new GLTFLoader().loadAsync(`/sofa/models/${file}`)).scene;
  g.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  return g;
}
async function build() {
  $('#busy').textContent = 'Building…';
  const s = buildSofa(S);
  const g = GLB ? await loadGlb(GLB) : sofaGroup(THREE, s, await makeLooks(THREE, s, { scan, swatch: await swatch }));
  if (current) { scene.remove(current); current.traverse((o) => o.geometry?.dispose()); }
  scene.add(g); current = g; sofa = s;
  contact.scale.set(s.W / 1000 * 1.3, s.D / 1000 * 1.6, 1);   // the blurred rectangle's footprint fills about 77% x 61% of its plane
  $('#busy').textContent = '';
  info();
  return s;
}
const rebuild = () => (building = build());

/* ---------------- the controls ---------------- */
const opt = (o, v) => Object.entries(o).filter(([k, x]) => x && typeof x === 'object' && !Array.isArray(x)).map(([k, x]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${ESC(x.label ?? k)}</option>`).join('');
function ctl() {
  const sel = (k, opts) => `<select data-k="${k}">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(S[k]) ? 'selected' : ''}>${ESC(l)}</option>`).join('')}</select>`;
  $('#ctl').innerHTML = `<h3>Sofa</h3>
    <label>As the store sells it</label>${sel('model', Object.entries(MODELS).map(([k, m]) => [k, m.name.replace(/^Durian /, '')]))}
    <label>Seat cushions</label>${sel('cushions', Array.from({ length: S.seats }, (_, i) => [i + 1, String(i + 1)]))}
    <h3>Size</h3>
    <p><b>${S.W.toLocaleString('en-IN')} x ${S.D.toLocaleString('en-IN')} x ${S.H.toLocaleString('en-IN')} mm</b>, seat ${S.seatH} mm high, ${S.seats} seat${S.seats > 1 ? 's' : ''}</p>
    <p class="small muted">A sofa is made at its one standard size, as the store sells it (PD, 12 Dec 2026); a different size is a different sofa.</p>
    <h3>Build</h3>
    <label>Arms</label><select data-k="arm">${opt(SOFA.arm, S.arm)}</select>
    <label>Back</label><select data-k="back">${opt(SOFA.back, S.back)}</select>
    <label>Seat</label><select data-k="seat">${opt(SOFA.seat, S.seat)}</select>
    <label>Legs</label><select data-k="legs">${opt(SOFA.legs, S.legs)}</select>
    <label>Legs' finish</label><select data-k="legFinish">${Object.keys(LEG_FINISHES).map((k) => `<option ${k === S.legFinish ? 'selected' : ''}>${k}</option>`).join('')}</select>
    <h3>Cover</h3>
    <label>Fabric</label><select data-k="fabric">${opt(FABRICS, S.fabric)}</select>
    <label>Shade</label><select data-k="shade">${[...Object.keys(FABRICS[S.fabric].shades), ...(FABRICS[S.fabric].shades[S.shade] ? [] : [S.shade])].map((k) => `<option ${k === S.shade ? 'selected' : ''}>${k}</option>`).join('')}</select>
    <label>Trim</label><select data-k="accent">${opt(ACCENTS, S.accent)}</select>
    <label>Throw cushions</label>${sel('throws', Object.keys(SOFA.throws).filter((k) => k !== 'src').map((k) => [k, k === 'none' ? 'None' : `The ${k[0].toUpperCase() + k.slice(1)}'s`]))}
    <p><button id="reset">Back to the ${ESC(MODELS[S.model].name.replace(/^Durian /, '').split(' ')[0])} as sold</button></p>`;
  $('#ctl').querySelectorAll('select').forEach((el) => {
    el.onchange = () => {
      const k = el.dataset.k;
      if (k === 'model') { setModel(el.value); return; }
      S[k] = el.value;
      Object.assign(S, normalise(S)); ctl(); rebuild();
    };
  });
  $('#reset').onclick = () => setModel(S.model);
}
function setModel(id) { for (const k of Object.keys(S)) delete S[k]; Object.assign(S, modelConfig(id)); VIEWS = viewsOf(id); window.SOFA.VIEWS = VIEWS; ctl(); setView(view); return rebuild(); }
function views() { $('#views').innerHTML = Object.entries(VIEWS).map(([k, v]) => `<button data-v="${k}" aria-pressed="${k === view}">${v.label}</button>`).join('') + `<span class="small muted" style="margin-left:auto;align-self:center">Drag to turn, scroll to come closer</span>`; $('#views').querySelectorAll('button').forEach((b) => (b.onclick = () => setView(b.dataset.v))); }
function info() {
  if (!sofa) return;
  const d = sofa.derived, rs = checkSofa(sofa), bad = rs.filter((r) => !r.ok && r.must);
  $('#info').innerHTML = `<h3>${ESC(sofa.name)}</h3>
    <p class="small muted">Store photo from about the same side, for comparison (HomeLane Store, ${ESC(MODELS[S.model].name)}${sofa.asSold ? '' : ', the model this one starts from'}):</p>
    <img src="/sofa/photos/${VIEWS[view].photo}" alt="The ${ESC(MODELS[S.model].name)} in the store's photo, ${ESC(VIEWS[view].label.toLowerCase())} view">
    <dl class="num"><dt>Overall</dt><dd>${sofa.W} × ${sofa.D} × ${sofa.H}</dd><dt>Seat between the arms</dt><dd>${d.seatW} (${d.seatPerPerson} a person)</dd>
      <dt>Seat height, depth</dt><dd>${sofa.seatH}, ${d.seatDepth}</dd><dt>Seat cushions</dt><dd>${d.cushions} of ${d.cushionW}</dd><dt>Arms</dt><dd>${d.armW} wide, ${d.armTop} high</dd><dt>Under the base</dt><dd>${d.legH}</dd></dl>
    <h3>Checks <span class="small ${bad.length ? 'no' : 'muted'}">${bad.length ? `${bad.length} must not met` : 'every must met'}</span></h3>
    ${rs.map((r) => `<div class="rule"><span class="${r.ok ? 'ok' : 'no'}">${r.ok ? '✓' : r.must ? '✗' : '!'}</span><span>${ESC(r.text)} <span class="muted">(${ESC(r.got)})</span></span></div>`).join('')}
    ${S.tune ? `<p class="small muted">Tuned from the rulebook's kinds: ${ESC(JSON.stringify(S.tune))}</p>` : ''}
    <p class="small muted">Rules ${ESC(sofa.rulesVersion)}. Every number's source is in src/rules/sofa.mjs: the store's sheet, its photos, the store's sofas, or assumed.</p>`;
}

/* ---------------- what the scripts drive ---------------- */
async function glb() {
  const { GLTFExporter } = await import('/vendor/GLTFExporter.js');
  const buf = await new GLTFExporter().parseAsync(current, { binary: true, onlyVisible: true, maxTextureSize: 1024 });
  let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s);
}
window.SOFA = {
  VIEWS, get sofa() { return sofa; },
  async set(c) {
    const id = MODELS[c.model] ? c.model : S.model;
    if (id !== S.model || c.model) { VIEWS = viewsOf(id); this.VIEWS = VIEWS; }
    const next = normalise({ ...modelConfig(id), ...c, model: id }); for (const k of Object.keys(S)) delete S[k]; Object.assign(S, next);
    ctl(); setView(view); await rebuild(); return sofa;
  },
  view(k) { setView(k); controls.update(); renderer.render(scene, camera); return k; },
  GENERIC, camera(tag) { const ok = genericCam(tag); renderer.render(scene, camera); return ok; },
  frame() { controls.update(); renderer.render(scene, camera); return true; },
  glb,
};
ctl(); views(); setView(view);
window.SOFA.ready = rebuild().then(() => true);
