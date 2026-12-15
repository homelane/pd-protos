// SKU Creator V3: the CAD studio's page (src/studio.mjs on the server). Upload, see the mesh in its maker's axes, ask
// Claude to read it, see it fitted in V3's axes and moving by its spec, the checks, Claude's review, a person's approval.
import * as THREE from '/vendor/three.module.js';
import { OrbitControls } from '/vendor/OrbitControls.js';

const $ = (id) => document.getElementById(id);
const ESC = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const post = (u, b) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error ?? r.statusText); return j; });

// ---------- the viewer
const el = $('view'), renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(devicePixelRatio); el.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xf4f3ef);
const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 8000), controls = new OrbitControls(camera, renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8f96, 1.6)); const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(200, 300, 250); scene.add(sun);
const grid = new THREE.GridHelper(600, 60, 0xbbbbbb, 0xdddddd); scene.add(grid);
const axes = new THREE.AxesHelper(60); scene.add(axes);
const holder = new THREE.Group(); scene.add(holder);
const size = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
addEventListener('resize', size); size();
(function loop() { requestAnimationFrame(loop); controls.update(); renderer.render(scene, camera); })();

const J = { id: null, job: null, mesh: null, fitted: false, t: 0, busy: '' };
const mat = (c) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.8, roughness: 0.32, side: THREE.DoubleSide });

function geom(pos, idx) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
function split(m, mv) { // the moving part: triangles whose centre is on one side of a plane (the spec's motion.moving)
  const k = { x: 0, y: 1, z: 2 }[mv.axis], a = [], b = [];
  for (let i = 0; i < m.indices.length; i += 3) { const v = [0, 1, 2].map((t) => m.indices[i + t]); const c = v.reduce((s, x) => s + m.positions[x * 3 + k], 0) / 3; ((mv.side === '<' ? c < mv.value : c > mv.value) ? a : b).push(...v.flatMap((x) => [m.positions[x * 3], m.positions[x * 3 + 1], m.positions[x * 3 + 2]])); }
  const g = (p) => { const x = new THREE.BufferGeometry(); x.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); x.computeVertexNormals(); return x; };
  return [g(a), g(b)];
}
// the maker's axes to V3's: world = R (p - origin), R's rows the spec's right, up and front
function fitMatrix(spec) {
  const F = spec.frame, o = spec.origin ?? [0, 0, 0], R = new THREE.Matrix4().set(...F.right, 0, ...F.up, 0, ...F.front, 0, 0, 0, 0, 1);
  return R.multiply(new THREE.Matrix4().makeTranslation(-o[0], -o[1], -o[2]));
}
function motionMatrix(mo, t) { // in the maker's axes
  const ax = new THREE.Vector3(...mo.axis).normalize(), p = new THREE.Vector3(...(mo.point ?? [0, 0, 0])), v = mo.range[0] + (mo.range[1] - mo.range[0]) * t;
  if (mo.type === 'slide') return new THREE.Matrix4().makeTranslation(ax.x * v, ax.y * v, ax.z * v);
  return new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationAxis(ax, (v * Math.PI) / 180)).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
}
function draw(frame = false) {
  holder.clear(); const m = J.mesh, spec = J.job?.spec; if (!m) return;
  const fit = J.fitted && spec?.frame && !m.v3frame ? fitMatrix(spec) : new THREE.Matrix4();
  const parts = spec?.motion?.moving && J.fitted ? split(m, spec.motion.moving) : [geom(m.positions, m.indices), null];
  const still = new THREE.Mesh(parts[1] ?? parts[0], mat(0xc9ced4)); still.matrixAutoUpdate = false; still.matrix.copy(fit); holder.add(still);
  if (parts[1]) { const mv = new THREE.Mesh(parts[0], mat(0x8fb1d6)); mv.matrixAutoUpdate = false; mv.matrix.copy(fit).multiply(motionMatrix(spec.motion, J.t)); holder.add(mv); }
  // a handle or knob is checked on its front: an 18 mm board whose face is V3's z = 0, the face it screws to
  if (J.fitted && ['handle', 'knob'].includes(spec?.kind)) { holder.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(still, true), w = bb.max.x - bb.min.x + 120, h = bb.max.y - bb.min.y + 120; const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 18), new THREE.MeshStandardMaterial({ color: 0xd9cbb4, roughness: 0.8 })); board.position.set((bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, -9); holder.add(board); }
  $('axes').innerHTML = J.fitted ? "V3's axes: <b style=color:#e33>x right</b>, <b style=color:#3a3>y up</b>, <b style=color:#33e>z to the front</b>" : "The maker's own axes: <b style=color:#e33>x</b>, <b style=color:#3a3>y</b>, <b style=color:#33e>z</b>";
  if (frame) { holder.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(holder, true), c = bb.getCenter(new THREE.Vector3()), s = Math.max(40, bb.getSize(new THREE.Vector3()).length()); grid.position.y = bb.min.y; controls.target.copy(c); camera.position.set(c.x + s * 0.9, c.y + s * 0.7, c.z + s * 1.2); }
}
async function shots(views) { // pictures for Claude: each view, a 900 x 700 still
  holder.updateMatrixWorld(true); const out = [], bb = new THREE.Box3().setFromObject(holder, true), c = bb.getCenter(new THREE.Vector3()), s = Math.max(40, bb.getSize(new THREE.Vector3()).length());
  const keep = camera.position.clone(), kt = controls.target.clone();
  for (const v of views) {
    if (v.t != null) { J.t = v.t; draw(); holder.updateMatrixWorld(true); }
    camera.position.set(c.x + v.d[0] * s * 1.3, c.y + v.d[1] * s * 1.3, c.z + v.d[2] * s * 1.3); controls.target.copy(c); controls.update();
    renderer.setSize(900, 700, false); camera.aspect = 900 / 700; camera.updateProjectionMatrix(); renderer.render(scene, camera);
    out.push(renderer.domElement.toDataURL('image/jpeg', 0.85));
  }
  camera.position.copy(keep); controls.target.copy(kt); size();
  return out;
}

// ---------- the panels
async function jobs() {
  const { jobs } = await fetch('/api/studio', { cache: 'no-store' }).then((r) => r.json());
  $('jobs').innerHTML = jobs.map((j) => `<button class="job ${j.id === J.id ? 'on' : ''}" data-id="${j.id}">${ESC(j.spec?.name ?? j.files?.[0])} <span class="state">${ESC(j.state)}</span><br><span class="small">${ESC(j.id.slice(0, 8))}${j.spec?.kind ? ` · ${ESC(j.spec.kind)}` : ''}</span></button>`).join('') || '<p class="small">None yet.</p>';
}
async function open(id, frame = true) {
  J.id = id; J.job = await fetch(`/api/studio/${id}`, { cache: 'no-store' }).then((r) => r.json());
  J.mesh = J.job.hasMesh ? await fetch(`/api/studio/${id}/mesh.json`, { cache: 'no-store' }).then((r) => r.json()) : null;
  if (J.job.spec?.frame || J.mesh?.v3frame) J.fitted = true; else J.fitted = false;
  draw(frame); panel(); jobs();
  if (J.job.state === 'reading') setTimeout(() => J.id === id && open(id, false), 5000);
}
function panel() {
  const j = J.job, s = j.spec, f = j.facts;
  const nums = s ? Object.entries(s.numbers ?? {}).map(([k, n]) => `<tr><td>${ESC(k)}</td><td>${ESC(n.value)} ${ESC(n.unit ?? '')}</td><td class="small">${ESC(n.source)}${n.quote ? `: "${ESC(String(n.quote).slice(0, 120))}"` : ''}</td></tr>`).join('') : '';
  $('right').innerHTML = `
    <h2>${ESC(s?.name ?? j.files?.join(', '))}</h2>
    <p><span class="state">${ESC(j.state)}</span> ${j.cost ? `<span class="small">Claude so far $${j.cost.toFixed(2)}</span>` : ''}</p>
    ${j.error ? `<p class="bad">${ESC(j.error)}</p>` : ''}
    <p class="small">From ${ESC(j.source?.kind === 'drawing' ? 'a drawing or photo (no CAD)' : `${j.source?.kind?.toUpperCase()} ${j.source?.rel ?? ''}`)}${j.url ? `, <a href="${ESC(j.url)}" target="_blank" rel="noopener">the maker's page</a>` : ''}${j.by ? `, uploaded by ${ESC(j.by)}` : ''}.</p>
    ${f ? `<h3>The mesh</h3><p class="small">${f.size.join(' × ')} mm in its own axes, ${f.solids} solid${f.solids === 1 ? '' : 's'}, ${f.triangles} triangles${f.round?.length ? `; round faces: ${f.round.slice(0, 4).map((g) => `r ${g.r} × ${g.centres.length}${g.spans.length ? ` (apart ${g.spans.slice(0, 3).join(', ')})` : ''}`).join('; ')}` : ''}.</p>` : ''}
    <div><button data-x="read" ${J.busy || j.state === 'reading' ? 'disabled' : ''}>${j.state === 'reading' ? 'Claude is reading it…' : s ? 'Read it again with Claude' : 'Read it with Claude'}</button></div>
    ${s ? `
      <h3>What it is</h3><p>${ESC(s.kind)} · ${ESC(s.maker)} · article ${ESC(s.article)}${s.pitch ? ` · pitch ${s.pitch} mm` : ''}</p><p class="small">${ESC(s.use ?? '')}</p>
      <h3>Its numbers</h3><table>${nums}</table>
      ${s.notPublished?.length ? `<p class="small">Not published: ${ESC(s.notPublished.join('; '))}</p>` : ''}
      <h3>How it sits and moves</h3>
      <div><button data-x="fit">${J.fitted ? "Show the maker's axes" : "Show it fitted (V3's axes)"}</button></div>
      ${s.motion ? `<p class="small">${ESC(s.motion.type)} ${ESC(s.motion.range?.join(' to '))} ${s.motion.type === 'rotate' ? 'deg' : 'mm'}</p><input type="range" id="t" min="0" max="1" step="0.01" value="${J.t}">` : '<p class="small">It does not move.</p>'}
      <h3>The checks</h3><table>${(j.checks ?? []).map((c) => `<tr><td class="${c.ok ? 'ok' : 'bad'}">${c.ok ? '✓' : c.severity === 'must' ? '✗' : '!'}</td><td>${ESC(c.says)}</td></tr>`).join('')}</table>
      <div><button data-x="review" ${J.busy ? 'disabled' : ''}>${J.busy === 'review' ? 'Claude is looking…' : 'Review the pictures with Claude'}</button></div>
      ${j.review ? `<p>${ESC(j.review.summary)}</p><ul>${(j.review.findings ?? []).map((x) => `<li class="${x.severity === 'must' ? 'bad' : ''}"><b>${ESC(x.severity)}</b> ${ESC(x.what)} <span class="small">(${ESC(x.where)})</span></li>`).join('')}</ul>` : ''}
      <h3>Approve into the parts library</h3>
      ${j.approved ? `<p class="ok">Approved by ${ESC(j.approved.by)} on ${ESC(j.approved.at.slice(0, 10))}: <a href="/hardware.html#${ESC(j.approved.part)}">${ESC(j.approved.part)}</a></p>` : `<input id="appby" placeholder="Your name (a person approves)"><button data-x="approve">Approve</button> <span id="appmsg" class="small"></span>`}
      <p class="small">Read by Claude${s.read?.cost ? ` for $${s.read.cost.toFixed(2)}` : ''}: ${ESC(s.read?.summary ?? '').slice(0, 600)}</p>` : ''}`;
}
$('right').addEventListener('input', (e) => { if (e.target.id === 't') { J.t = Number(e.target.value); draw(); } });
$('right').addEventListener('click', async (e) => {
  const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
  if (x === 'fit') { J.fitted = !J.fitted; draw(true); panel(); }
  if (x === 'read') {
    J.fitted = false; draw(true);
    const images = J.mesh ? await shots([{ d: [1, 0.25, 0.15] }, { d: [0.15, 1, 0.2] }, { d: [0.2, 0.25, 1] }]) : [];
    await post(`/api/studio/${J.id}/read`, { images }); setTimeout(() => open(J.id, false), 1500);
  }
  if (x === 'review') {
    J.busy = 'review'; panel(); J.fitted = true;
    const images = await shots(J.job.spec?.motion ? [{ d: [0.8, 0.5, 1], t: 0 }, { d: [0.8, 0.5, 1], t: 0.5 }, { d: [0.8, 0.5, 1], t: 1 }, { d: [0, 1, 0.05], t: 1 }] : [{ d: [0.8, 0.5, 1] }, { d: [1, 0.1, 0] }, { d: [0, 1, 0.05] }]);
    try { await post(`/api/studio/${J.id}/review`, { images }); } catch (err) { alert(err.message); }
    J.busy = ''; open(J.id, false);
  }
  if (x === 'approve') { try { await post(`/api/studio/${J.id}/approve`, { by: $('appby').value }); open(J.id, false); } catch (err) { $('appmsg').textContent = err.message; } }
});
$('jobs').addEventListener('click', (e) => { const b = e.target.closest('.job'); if (b) open(b.dataset.id); });
$('upload').addEventListener('click', async () => {
  const fl = [...$('files').files]; if (!fl.length) { $('upmsg').textContent = 'Pick a file first.'; return; }
  $('upmsg').textContent = 'Uploading and meshing…';
  const files = await Promise.all(fl.map((f) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok({ name: f.name, data: String(r.result).split(',')[1] }); r.readAsDataURL(f); })));
  try { const j = await post('/api/studio', { files, url: $('url').value, note: $('note').value, by: $('by').value }); $('upmsg').textContent = ''; open(j.id); } catch (err) { $('upmsg').textContent = err.message; }
});
window.STUDIO = { J, open, draw, shots, scene, camera, controls };
jobs().then(() => { const id = location.hash.slice(1); if (id) open(id); });
