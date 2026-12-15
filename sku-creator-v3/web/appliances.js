// SKU Creator V3, loop A1: the appliances page. Builds each form with the same builder the loop checks (src/appliance.mjs)
// and draws its parts; the counter, the unit or the bay around it in grey, so it is seen where it goes.
import * as THREE from '/vendor/three.module.js';
import { OrbitControls } from '/vendor/OrbitControls.js';
import { RoomEnvironment } from '/vendor/RoomEnvironment.js';
import { KINDS, KITCHEN } from '/src/rules/appliances.mjs';
import { buildAppliance, checkAppliance } from '/src/appliance.mjs';

const $ = (id) => document.getElementById(id), esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cv = $('cv'), renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xf6f5f2);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 50), controls = new OrbitControls(camera, cv);
const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(2, 4, 3); scene.add(sun);
const MAT = {
  'glass-black': { color: 0x15161a, roughness: 0.08, metalness: 0.2 }, 'steel-dark': { color: 0x3a3c40, roughness: 0.5, metalness: 0.6 },
  steel: { color: 0xb9bcc0, roughness: 0.32, metalness: 0.9 }, 'steel-bowl': { color: 0xa9adb2, roughness: 0.25, metalness: 0.95, side: THREE.DoubleSide },
  'steel-ribbed': { color: 0xb0b3b7, roughness: 0.45, metalness: 0.85 }, 'steel-grey': { color: 0x8e9296, roughness: 0.35, metalness: 0.7 },
  brass: { color: 0x9a7b3c, roughness: 0.4, metalness: 0.9 }, print: { color: 0x7d8086, roughness: 0.6 }, 'white-plastic': { color: 0xe9e8e4, roughness: 0.5 },
  'glass-blue': { color: 0x6f8fa6, roughness: 0.1, transparent: true, opacity: 0.6 }, front: { color: 0x8b6a4e, roughness: 0.55 },
  context: { color: 0xd6d3cc, roughness: 0.9, transparent: true, opacity: 0.55 }, counter: { color: 0xcfc8bb, roughness: 0.4 },
};
const mats = Object.fromEntries(Object.entries(MAT).map(([k, v]) => [k, new THREE.MeshStandardMaterial(v)]));
const M = 1 / 1000;
let group = null;

function mesh(p) {
  let g; const w = p.w * M, h = Math.max(p.h, 0.5) * M, d = Math.max(p.d, 0.5) * M;
  if (p.shape === 'cylinder') g = new THREE.CylinderGeometry(w / 2, w / 2, h, 32);
  else if (p.shape === 'cylinder-z') { g = new THREE.CylinderGeometry(w / 2, w / 2, d, 40); g.rotateX(Math.PI / 2); }
  else if (p.shape === 'pyramid') { g = new THREE.CylinderGeometry(0.09, Math.SQRT1_2 * Math.max(w, d), h, 4, 1); g.rotateY(Math.PI / 4); g.scale(1, 1, d / w); }
  else if (p.shape === 'slant') { g = new THREE.BoxGeometry(w, h, 0.012); g.rotateX(-Math.atan2(d * 0.8, h)); }
  else if (p.shape === 'curve') { g = new THREE.CylinderGeometry(d, d, w, 40, 1, true, 0, Math.PI / 2); g.rotateZ(Math.PI / 2); g.scale(1, h / d, 1); }
  else g = new THREE.BoxGeometry(w, h, d, 1, 1, 1);
  const m = new THREE.Mesh(g, mats[p.mat] ?? mats.steel);
  m.position.set((p.x + p.w / 2) * M, (p.y + p.h / 2) * M, -(p.z + p.d / 2) * M);
  return m;
}
const box = (x, y, z, w, h, d, mat) => mesh({ x, y, z, w, h, d, mat });

/** the setting around it: the counter and the unit under it, the bay, the gap in the run, the wall units */
function context(a) {
  const g = new THREE.Group(), c = a.cfg, top = c.box + c.legs + KITCHEN.counter.thick;
  if (a.kind === 'hob' || a.kind === 'sink') { // datum: the counter's top
    const U = a.needs.W ?? a.W, x0 = (a.W - U) / 2, cut = a.cutout, cx = (a.W - cut.w) / 2, cz = (a.D - cut.d) / 2, CD = KITCHEN.counter.depth;
    const z0 = -(CD - a.D) / 2, L = x0 - 300, R = x0 + U + 300, T = KITCHEN.counter.thick; // the appliance centred on the counter's depth
    g.add(box(L, -T, z0, R - L, T, cz - z0, 'counter'), box(L, -T, cz + cut.d, R - L, T, z0 + CD - cz - cut.d, 'counter'), box(L, -T, cz, cx - L, T, cut.d, 'counter'), box(cx + cut.w, -T, cz, R - cx - cut.w, T, cut.d, 'counter'));
    g.add(box(x0, -top, z0 + 22, U, c.box + c.legs, 560, 'context'));
  } else if (a.place === 'housing' && !a.needs.open) {
    const bay = a.needs.bay; g.add(box((a.W - 600) / 2, -16, 22, 600, 16, 560, 'context')); g.add(box((a.W - 600) / 2, bay.h + 40, 22, 600, 16, 560, 'context'));
    [-16, 600].forEach((dx) => g.add(box((a.W - 600) / 2 + (dx < 0 ? 0 : 584), -16, 22, 16, bay.h + 72, 560, 'context')));
  } else if (a.place === 'under') {
    const under = (a.needs.lines?.[0]?.under ?? a.needs.under ?? 850);
    g.add(box(-600, under, -20, a.W + 1200, KITCHEN.counter.thick, 600, 'counter'));
    g.add(box(-600, 0, 22, 600 - 2, under, 560, 'context')); g.add(box(a.W + 2, 0, 22, 600, under, 560, 'context'));
  } else if (a.kind === 'chimney') {
    const below = a.mount.above[0] + 6; g.add(box((a.W - (c.hobW ?? 600)) / 2, -below, 0, c.hobW ?? 600, 6, 520, 'glass-black'));
    g.add(box(-700, -below - KITCHEN.counter.thick, -40, a.W + 1400, KITCHEN.counter.thick, 600, 'counter'));
  } else if (a.kind === 'purifier' || a.kind === 'otg' || (a.place === 'housing' && a.needs.open)) {
    const y0 = a.kind === 'purifier' ? -120 : 0; g.add(box(-300, y0 - KITCHEN.counter.thick, -40, a.W + 600, KITCHEN.counter.thick, 600, 'counter'));
    g.add(box(-300, y0 + KITCHEN.gap.mm, 0, a.W + 600, 600, 330, 'context'));
  }
  return g;
}

function draw() {
  const kind = $('kind').value, form = $('form').value, c = { kind, form, W: +$('W').value, D: +$('D').value, H: +$('H').value };
  const hob = $('hobW'); if (hob) c.hobW = +hob.value;
  const line = $('line'); if (line) { const [b, l] = line.value.split('/').map(Number); c.box = b; c.legs = l; }
  ['W', 'D', 'H'].forEach((k) => ($(`${k}v`).textContent = `${c[k]} mm`));
  const a = buildAppliance(c), rs = checkAppliance(a);
  if (group) scene.remove(group);
  group = new THREE.Group(); a.parts.forEach((p) => group.add(mesh(p))); group.add(context(a));
  group.position.set(-a.W / 2 * M, 0, a.D / 2 * M); scene.add(group);
  const size = Math.max(a.W, a.H, a.D) * M;
  if (!draw.framed || draw.framed !== `${kind}/${form}`) { camera.position.set(size * 1.5, size * 1.1, size * 2.1); controls.target.set(0, a.H * M * 0.4, 0); draw.framed = `${kind}/${form}`; }
  // what it needs, its checks
  const N = a.needs, rows = [['Goes', KINDS[kind].unit], ['Datum', a.datum]];
  if (a.cutout) rows.push(['Cut-out', `${a.cutout.w} x ${a.cutout.d}`]);
  if (N.W) rows.push(['Unit width', `${N.W} (at least ${N.minW}; ${N.range.join(' to ')})`]);
  if (N.drainOver) rows.push(['Drainboard over the next unit', `${N.drainOver}`]);
  if (N.bay) rows.push(['Bay', `${N.bay.w} x ${N.bay.h} x ${N.bay.d}`]);
  if (N.opening) rows.push(['Opening', `${N.opening.w} wide, ${N.opening.h} high, ${N.opening.d} deep`]);
  if (N.gap?.w) rows.push(['Gap in the run', `${N.gap.w} wide, ${N.gap.h} high`]);
  if (N.lines) rows.push(['Fits under', N.lines.map((l) => `${l.box} on ${l.legs}`).join(', ') || 'no line V3 makes']);
  if (a.mount) rows.push(['Hung', `${a.mount.above.join(' to ')} over the hob`]);
  $('needs').innerHTML = rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  $('checks').innerHTML = rs.map((r) => `<div class="rule"><span class="${r.ok ? 'ok' : r.severity === 'must' ? 'no' : 'warn'}">${r.ok ? '✓' : r.severity === 'must' ? '✗' : '!'}</span><span>${esc(r.what)} <span class="muted">(${esc(r.severity)})</span></span></div>`).join('');
  const mine = (COV ?? []).filter((x) => x.kind === kind && x.form === form);
  $('covsum').textContent = COV ? `${mine.length} products (${mine.filter((x) => x.status === 'covered').length} inside the form's sizes; the rest stand as it with a difference). Homes per product aren't known yet.` : 'loading';
  $('cov').innerHTML = mine.slice(0, 200).map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.size?.join(' x '))}</td><td class="muted">${esc(x.status === 'covered' ? '' : (x.diffs ?? []).join('; '))}</td></tr>`).join('');
}

function forms() {
  const K = KINDS[$('kind').value]; $('form').innerHTML = Object.entries(K.forms).map(([k, f]) => `<option value="${k}">${esc(f.label)}</option>`).join(''); sizes();
}
function sizes() {
  const kind = $('kind').value, f = KINDS[kind].forms[$('form').value];
  ['W', 'D', 'H'].forEach((k, i) => { const el = $(k); el.min = f.range[i][0]; el.max = f.range[i][1]; el.value = f.std[i]; });
  $('place').textContent = `${KINDS[kind].label}: ${KINDS[kind].unit}. Sizes: what the store sells today (10th to 90th percentile), the standard its middle.`;
  $('extra').innerHTML = kind === 'chimney' ? `<label for="hobW">The hob it serves</label><select id="hobW">${[600, 700, 750, 860, 900].map((w) => `<option${w === 600 ? ' selected' : ''}>${w}</option>`).join('')}</select>`
    : KINDS[kind].place === 'under' || kind === 'hob' || kind === 'sink' ? `<label for="line">The base run</label><select id="line">${KITCHEN.boxLine.boxes.flatMap((b) => KITCHEN.boxLine.legs.map((l) => `<option value="${b}/${l}"${b === 750 && l === 100 ? ' selected' : ''}>${b} box on ${l} legs (${b + l})</option>`)).join('')}</select>` : '';
  draw();
}

let COV = null;
$('kind').innerHTML = Object.entries(KINDS).map(([k, K]) => `<option value="${k}">${esc(K.label)}</option>`).join('');
$('kind').onchange = forms; $('form').onchange = sizes;
document.querySelector('.ctl').addEventListener('input', (e) => { if (e.target.id !== 'kind' && e.target.id !== 'form') draw(); });
fetch('/api/appliances/coverage').then((r) => r.json()).then((x) => { COV = x; draw(); }).catch(() => { COV = []; draw(); });
function resize() { const r = cv.parentElement.getBoundingClientRect(); renderer.setSize(r.width, r.height, false); camera.aspect = r.width / r.height; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize(); forms();
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
window.APPL = { ready: true };
