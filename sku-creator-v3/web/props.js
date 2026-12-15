// The props page: each model (scripts/props.mjs) in 3D and the real units tagged to it
import * as THREE from '/vendor/three.module.js';
import { OrbitControls } from '/vendor/OrbitControls.js';
import { GLTFLoader } from '/vendor/GLTFLoader.js';
import { RoomEnvironment } from '/vendor/RoomEnvironment.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const KIND = { chimney: 'Chimneys', oven: 'Built-in ovens', microwave: 'Microwaves', otg: 'Oven toaster grills', fridge: 'Refrigerators', tambour: 'Tambour units' };
const size = (s) => ['w', 'h', 'd'].filter((k) => s[k]).map((k) => `${k.toUpperCase()} ${s[k]}`).join(' · ');
const T = await (await fetch('/data/props/tags.json')).json();

$('counts').innerHTML = [[T.counts?.models ?? 0, 'models'], [T.counts?.units_tagged ?? 0, 'units tagged'], [T.counts?.untagged ?? 0, 'units with no model yet'],
  ...Object.keys(KIND).map((k) => [T.models.filter((m) => m.kind === k).reduce((s, m) => s + m.units.length, 0), `${KIND[k].toLowerCase()} tagged`])]
  .map(([n, t]) => `<div><b>${n}</b><span>${esc(t)}</span></div>`).join('');
$('rule').innerHTML = `<b>How a unit is tagged.</b> ${Object.entries(T.rule ?? {}).map(([k, v]) => `${esc(KIND[k] ?? k)}: ${esc(v)}.`).join(' ')} Made ${esc(T.made)}.`;

$('list').innerHTML = Object.keys(KIND).map((k) => { const ms = T.models.filter((m) => m.kind === k); if (!ms.length) return '';
  return `<h3>${KIND[k]}</h3>` + ms.map((m) => `<button data-id="${esc(m.id)}"><span>${esc(m.shape)}, ${esc(m.variant.replace(/^(pyramid|straight|inclined|curved|counter|two-door|four-door)-/, '').replace(/-/g, ' '))}</span><small>${esc(size(m.size_mm))} mm</small><b>${m.units.length}</b></button>`).join(''); }).join('');

const un = T.untagged ?? [];
const reasons = [...new Set(un.map((u) => u.why))];
$('untagged').innerHTML = `<table><thead><tr><th>Units with no model yet</th><th>Why</th><th>Units</th></tr></thead><tbody>${reasons.map((r) => { const us = un.filter((u) => u.why === r);
  return `<tr><td>${esc(us[0]?.shape ?? '')}</td><td>${esc(r)}</td><td>${us.length}: ${us.slice(0, 6).map((u) => esc(u.name)).join('; ')}${us.length > 6 ? ' ...' : ''}</td></tr>`; }).join('')}</tbody></table>`;

/* the 3D view: the model on a wall, lit by a room */
let R, scene, cam, ctl, held, host;
const ro = new ResizeObserver(() => fit());
function fit() { if (!host) return; const w = host.clientWidth, h = host.clientHeight; R.setSize(w, h, false); R.domElement.style.width = '100%'; R.domElement.style.height = '100%'; cam.aspect = w / h; cam.updateProjectionMatrix(); }
function viewer(el) {
  if (host) ro.unobserve(host); host = el;
  if (R) { el.appendChild(R.domElement); ro.observe(el); fit(); if (held) scene.remove(held); return; }
  R = new THREE.WebGLRenderer({ antialias: true }); R.setPixelRatio(Math.min(2, devicePixelRatio)); R.toneMapping = THREE.ACESFilmicToneMapping;
  el.appendChild(R.domElement); scene = new THREE.Scene(); scene.background = new THREE.Color(0xebe7e0);
  scene.environment = new THREE.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture;
  const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(1.5, 3, 2.5); scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x9a9080, 0.6));
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), new THREE.MeshStandardMaterial({ color: 0xe8e3da, roughness: 0.9 })); wall.position.set(0, 1.5, 0); scene.add(wall);
  cam = new THREE.PerspectiveCamera(35, 1, 0.01, 50); ctl = new OrbitControls(cam, R.domElement); ctl.enableDamping = true;
  ro.observe(el); fit();
  (function loop() { requestAnimationFrame(loop); ctl.update(); R.render(scene, cam); })();
}
async function show(m) {
  document.querySelectorAll('#list button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.id === m.id)));
  $('view').innerHTML = `<h2>${esc(KIND[m.kind]?.replace(/s$/, ''))}: ${esc(m.shape)}, ${esc(m.variant)}</h2>
    <div class="sub">${esc(size(m.size_mm))} mm · model <code>${esc(m.glb)}</code> · tagged to ${m.units.length} unit${m.units.length === 1 ? '' : 's'}${m.note ? ` · ${esc(m.note)}` : ''}</div>
    <div id="three"></div><div class="units">${m.units.map((u) => `<div class="unit">${/^HLS-/.test(u.code) ? `<img loading="lazy" src="/props/photo/${esc(u.code)}.jpg" alt="">` : '<div class="noimg"></div>'}
      <div><div>${esc(u.name)}</div><div class="m"><code>${esc(u.code)}</code> · ${u.size_mm.filter(Boolean).join(' x ')} mm</div>
      <div class="${u.sure ? 'm' : 'unsure'}">shape: ${esc(u.shape_by ?? '')}${u.sure ? '' : ' (not sure)'}</div></div></div>`).join('')}</div>`;
  document.querySelectorAll('.unit img').forEach((im) => im.addEventListener('error', () => { const d = document.createElement('div'); d.className = 'noimg'; im.replaceWith(d); }));
  viewer($('three'));
  const g = await new GLTFLoader().loadAsync(`/data/props/${m.glb}`);
  held = g.scene; const box = new THREE.Box3().setFromObject(held), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
  held.position.sub(new THREE.Vector3(c.x, box.min.y, box.min.z)); held.position.z += 0.001; scene.add(held);
  const hang = m.kind === 'chimney' ? 1.4 : m.kind === 'tambour' || m.kind === 'otg' || /^counter/.test(m.variant) ? 0.85 : 0; held.position.y += hang;
  ctl.target.set(0, hang + s.y / 2, s.z / 2); const r = Math.max(s.x, s.y) * 1.6 + 0.4; cam.position.set(r * 0.45, hang + s.y * 0.6, r); ctl.update();
}
$('list').addEventListener('click', (e) => { const b = e.target.closest('button[data-id]'); if (b) show(T.models.find((m) => m.id === b.dataset.id)); });
const first = T.models.find((m) => new URLSearchParams(location.search).get('model') === m.id) ?? T.models[0];
if (first) show(first);
