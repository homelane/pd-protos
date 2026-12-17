// Project Atom: the module canvas (PD, 28 Nov 2026: "they all had that 3GS canvas. I could open any module and see, take
// it apart, and see its mesh, drill holes, and more. I need that canvas available to see every module in the module kit
// ... open two or more modules or structures side by side"). Built from Module Analytics' fly-by (web/fly.js there): the
// parts V2's generator built for each module (npm run deconstruct in Module Analytics), each where V2 put it, with every
// drilled hole on its panel. Added here: the mesh, one part of the kit at a time (the structure, the inner set or the
// facade, the rest faint or hidden), still pictures for the tables, and two or three canvases side by side driven by one
// set of controls. Drag to turn, wheel to zoom, click a part for its size and holes. three.js is V2's own copy on this Mac.
import * as THREE from '/vendor/three.module.js';

const COLOURS = { carcass: 0xc9a77c, back: 0xb9b2a6, shelf: 0xa9c28f, front: 0xe3c25a, drawer: 0xd9b48a, hardware: 0x50545a, worktop: 0x8e9aa6, plinth: 0x6f6a63, glass: 0x9fd3e6, profile: 0x7a5a3a };
const HOLE = { 'joint cam': 0xd2452f, 'joint bolt': 0xd2452f, dowel: 0x2f6fd2, 'hinge cup': 0x8a2fd2, 'hinge plate': 0x8a2fd2, 'shelf pin': 0x2f9a4a, runner: 0xd28a2f, handle: 0x222222 };
export const LAYERS = [['all', 'Whole module'], ['structure', 'Structure'], ['inner', 'Inner set'], ['facade', 'Facade']];
// the way out of the face a hole is drilled on (V2's drilling names its faces); a hole bores the other way
const FACE = { 'right face': [1, 0, 0], 'left face': [-1, 0, 0], 'top face': [0, 1, 0], underside: [0, -1, 0], 'bottom face': [0, -1, 0], 'front face': [0, 0, 1], 'back face': [0, 0, -1], 'left end': [-1, 0, 0], 'right end': [1, 0, 0], 'top end': [0, 1, 0], 'bottom end': [0, -1, 0], 'front end': [0, 0, 1], 'back end': [0, 0, -1], 'rear end': [0, 0, -1] };

/** which part of the kit a generated part belongs to: the box, what sits inside it, or the front (drawers with it) */
export function layerOf(p) {
  const g = p.cut?.group ?? (p.slot === 'shutter' ? 'front' : 'carcass'), n = String(p.cut?.name ?? p.name ?? '').toLowerCase();
  if (['front', 'glass', 'profile', 'drawer'].includes(g)) return 'facade';
  if (g === 'hardware') return /leg|clamp|bracket|skirting|mounting plate|hinge arm|cabinet member/.test(n) ? 'structure' : /handle|drawer|hinge|runner|channel|lift|gas|knob|profile|stay/.test(n) ? 'facade' : 'inner';
  if (g === 'shelf') return 'inner';
  if (/shel|vertical panel|horizontal panel|blind corner|partition|divider|tray|basket/.test(n) && !/drawer/.test(n)) return 'inner';
  return 'structure';
}

const DATA = new Map();
/** a module's generated parts and holes, fetched once */
async function partsOf(id) {
  if (!DATA.has(id)) DATA.set(id, fetch(`/api/parts/${id}`).then((r) => (r.ok ? r.json() : { parts: [] })).catch(() => ({ parts: [] })));
  return DATA.get(id);
}

function buildScene(data) {
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8070, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(800, 2000, 1500); scene.add(sun);
  const ps = data.parts ?? [];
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
    // a marked cabinet (the room check: a long-tail item, or A's stand-in for one) is drawn whole in its mark, but its hardware
    const marked = p.mark != null && grp !== 'hardware' && grp !== 'glass';
    const mat = new THREE.MeshStandardMaterial({ color: marked ? p.mark : data.tint?.[grp] ?? COLOURS[grp] ?? 0xcccccc, roughness: 0.75, transparent: true, opacity: grp === 'glass' ? 0.45 : 1 });
    // a front drawn where a box panel also is (a blind corner's panel) shows as the front, without flicker
    if (grp === 'front') { mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -2; }
    const m = new THREE.Mesh(g, mat);
    m.position.set(...p.at);
    if (p.shape === 'cylinder' && p.axis === 'x') m.rotation.z = Math.PI / 2;
    if (p.shape === 'cylinder' && p.axis === 'z') m.rotation.x = Math.PI / 2;
    if (p.rot) m.rotation.set(...p.rot.map((d) => (d * Math.PI) / 180), 'XYZ');
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0x3a3a3a, transparent: true, opacity: 0.35 }));
    m.add(edges);
    m.userData = { part: p, home: m.position.clone(), group: grp, layer: layerOf(p), edges, glass: grp === 'glass' };
    group.add(m); meshes.push(m);
  }
  const holes = new THREE.Group(); group.add(holes);
  const byPartId = new Map(meshes.map((m) => [m.userData.part.id, m]));
  // each drilled hole as a hole (PD, 3 Dec 2026: "I want to also see the pattern of the drill"): its diameter and depth,
  // bored into its panel from the face it is drilled on, its rim just proud of the face so the pattern reads
  for (const dp of data.drilling?.panels ?? []) {
    const owner = byPartId.get(dp.part), turn = ((owner?.userData.part.turn ?? 0) * Math.PI) / 180;
    for (const o of dp.ops) {
      const [purpose, face, , , dia, depth, at] = o, mat = new THREE.MeshBasicMaterial({ color: HOLE[purpose] ?? 0xff0000 });
      const f = FACE[face];
      let s;
      if (f) {
        const n = new THREE.Vector3(...f).applyAxisAngle(Y_AXIS, turn), r = Math.max(dia / 2, 2.5), h = Math.max(depth, 4);
        s = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 18), mat);
        s.quaternion.setFromUnitVectors(Y_AXIS, n);
        s.position.set(...at).add(n.clone().multiplyScalar(0.8 - h / 2));
      } else { s = new THREE.Mesh(new THREE.SphereGeometry(Math.max(dia / 2, 4) + span / 250, 10, 8), mat); s.position.set(...at); }
      s.userData = { owner, home: s.position.clone(), op: o, panel: dp };
      holes.add(s);
    }
  }
  const dims = data.dims ? dimLines(data.dims, lo, hi, span) : data.runs ? runLines(data.runs, span) : null; if (dims) scene.add(dims);
  // each labelled cabinet's number above it
  const tags = new Map(); for (const p of ps) if (p.label != null) { const t = tags.get(p.cab) ?? tags.set(p.cab, { label: p.label, mark: p.mark, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }).get(p.cab); for (let i = 0; i < 3; i++) { t.lo[i] = Math.min(t.lo[i], p.at[i] - p.size[i] / 2); t.hi[i] = Math.max(t.hi[i], p.at[i] + p.size[i] / 2); } }
  for (const t of tags.values()) { const sp = tagSprite(t.label, span / 22, t.mark); sp.position.set((t.lo[0] + t.hi[0]) / 2, t.hi[1] + span / 40, (t.lo[2] + t.hi[2]) / 2); scene.add(sp); }
  return { scene, group, meshes, holes, mid, span, dims };
}

// ---------- dimensions (PD, 29 Nov 2026: "see complete systems in the three.js canvas, including mesh internals and
// dimensions"): the run's width, height and depth, and each cabinet's width under it, as lines with their sizes in mm
function textSprite(text, h) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 72; const g = c.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.92)'; g.fillRect(0, 10, 320, 52); g.fillStyle = '#1d2a44'; g.font = 'bold 34px Lato, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 160, 37);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  sp.scale.set(h * 4.4, h, 1); sp.renderOrder = 20; return sp;
}
/** a cabinet's number in a round tag, in its mark's colour */
function tagSprite(text, h, mark) {
  const c = document.createElement('canvas'); c.width = 96; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = mark != null ? `#${mark.toString(16).padStart(6, '0')}` : '#ffffff'; g.beginPath(); g.arc(48, 48, 42, 0, Math.PI * 2); g.fill();
  g.lineWidth = 5; g.strokeStyle = '#1d2a44'; g.stroke(); g.fillStyle = '#1d2a44'; g.font = 'bold 44px Lato, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(text), 48, 50);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, transparent: true }));
  sp.scale.set(h, h, 1); sp.renderOrder = 21; return sp;
}
function dimLines(cells, lo, hi, span) {
  const g = new THREE.Group(), mat = new THREE.LineBasicMaterial({ color: 0x1d2a44, depthTest: false, transparent: true, opacity: 0.85 }), off = span * 0.07, th = span / 16;
  const line = (a, b) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]), mat); l.renderOrder = 19; g.add(l); };
  const tick = (p, axis) => { const d = off * 0.35, a = [...p], b = [...p]; a[axis] -= d; b[axis] += d; line(a, b); };
  const mm = (v) => `${Math.round(v).toLocaleString('en-IN')} mm`;
  const yb = lo[1] - off * (cells.length > 1 ? 2.2 : 1), zf = hi[2] + off;
  // the run's width along the front, below it, and each cabinet's width when there are several
  line([lo[0], yb, zf], [hi[0], yb, zf]); tick([lo[0], yb, zf], 1); tick([hi[0], yb, zf], 1);
  const tw = textSprite(mm(hi[0] - lo[0]), th); tw.position.set((lo[0] + hi[0]) / 2, yb - th * 0.9, zf); g.add(tw);
  if (cells.length > 1) for (const c of cells) { const y2 = c.y0 - off * 0.35; line([c.x0, y2, zf], [c.x0 + c.w, y2, zf]); tick([c.x0, y2, zf], 1); tick([c.x0 + c.w, y2, zf], 1); const t = textSprite(mm(c.w), th * 0.8); t.position.set(c.x0 + c.w / 2, y2 - th * 0.6, zf); g.add(t); }
  // the height on the left, the depth on the right
  const xl = lo[0] - off; line([xl, lo[1], zf], [xl, hi[1], zf]); tick([xl, lo[1], zf], 0); tick([xl, hi[1], zf], 0);
  const thh = textSprite(mm(hi[1] - lo[1]), th); thh.position.set(xl - th * 2.4, (lo[1] + hi[1]) / 2, zf); g.add(thh);
  const xr = hi[0] + off; line([xr, lo[1], lo[2]], [xr, lo[1], hi[2]]); tick([xr, lo[1], lo[2]], 1); tick([xr, lo[1], hi[2]], 1);
  const td = textSprite(mm(hi[2] - lo[2]), th); td.position.set(xr + th * 2.4, lo[1], (lo[2] + hi[2]) / 2); g.add(td);
  return g;
}

// ---------- the configurator's systems: a structure from one module, an inner set and a facade from others, fitted to it
const bboxOf = (ps) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const p of ps) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.at[i] - p.size[i] / 2); hi[i] = Math.max(hi[i], p.at[i] + p.size[i] / 2); } return { lo, hi }; };
const boxOf = (D) => { const st = D.parts.filter((p) => layerOf(p) === 'structure'); return bboxOf(st.length ? st : D.parts); };
const scaleOf = (S, T) => [0, 1, 2].map((i) => (T.hi[i] - T.lo[i]) / Math.max(1, S.hi[i] - S.lo[i]));
const fitPoint = (v, S, T, f) => v.map((x, i) => T.lo[i] + (x - S.lo[i]) * f[i]);
/** a part moved from box S into box T: its place scaled, its long sides stretched, its thickness kept (a 18 mm panel
 * stays 18 mm); round parts and turned parts keep their size */
function fitPart(p, S, T) {
  const f = scaleOf(S, T), round = p.shape === 'cylinder' || p.shape === 'sphere';
  return { ...p, at: fitPoint(p.at, S, T, f), size: round || p.rot ? p.size : p.size.map((v, i) => (v > 40 ? v * f[i] : v)) };
}
/** one scene of cabinets side by side: [{ structure, inner, facade (module ids, inner and facade may be null), width }] */
export async function compose(cabs) {
  // three rows, as a kitchen elevation: what stands on the floor (base and tall units) left to right, what hangs (wall
  // units, drawn by V2 at their height on the wall) left to right above it, and the lofts above those; each keeps its own
  // back at the wall
  const parts = [], panels = [], cells = [], x = { floor: 0, wall: 0, loft: 0 };
  for (const [ci, c] of cabs.entries()) {
    const S = await partsOf(c.structure); if (!S.parts?.length) { cells.push({ ci, missing: ['structure'] }); continue; }
    const box = boxOf(S), drawnW = box.hi[0] - box.lo[0], W = c.width || drawnW, row = box.lo[1] >= 2000 ? 'loft' : box.lo[1] > 300 ? 'wall' : 'floor', x0 = x[row];
    const T = { lo: [x0, box.lo[1], 0], hi: [x0 + W, box.hi[1], box.hi[2] - box.lo[2]] }, cell = { ci, row, x0, y0: box.lo[1], w: W, h: box.hi[1] - box.lo[1], d: box.hi[2] - box.lo[2], drawnW, missing: [] };
    for (const [layer, id] of [['structure', c.structure], ['inner', c.inner], ['facade', c.facade]]) {
      if (id == null) continue;
      const D = id === c.structure ? S : await partsOf(id); if (!D.parts?.length) { cell.missing.push(layer); continue; }
      const SB = id === c.structure ? box : boxOf(D), f = scaleOf(SB, T), mine = D.parts.filter((p) => layerOf(p) === layer), ids = new Set(mine.map((p) => p.id));
      for (const p of mine) parts.push({ ...fitPart(p, SB, T), id: `${ci}:${layer}:${p.id}`, row, cab: ci, ...(c.mark != null ? { mark: c.mark } : {}), ...(c.label != null ? { label: c.label } : {}) });
      for (const dp of D.drilling?.panels ?? []) if (ids.has(dp.part)) panels.push({ ...dp, part: `${ci}:${layer}:${dp.part}`, row, ops: dp.ops.map((o) => { const q = [...o]; q[6] = fitPoint(o[6], SB, T, f); return q; }) });
    }
    cells.push(cell); x[row] += W;
  }
  const run = { parts, drilling: { panels }, dims: cells.filter((c) => c.w) };
  liftLofts(run, wallTop(run));
  return run;
}
// V2 draws wall units up to 2,170 mm and lofts from 2,100 mm: the lofts sit on top of the wall units instead
const wallTop = (run) => Math.max(0, ...run.dims.filter((c) => c.row === 'wall').map((c) => c.y0 + c.h));
function liftLofts(run, top) {
  const lofts = run.dims.filter((c) => c.row === 'loft'), lift = lofts.length ? Math.max(0, top - Math.min(...lofts.map((c) => c.y0))) : 0;
  if (!lift) return;
  for (const p of run.parts) if (p.row === 'loft') p.at = [p.at[0], p.at[1] + lift, p.at[2]];
  for (const dp of run.drilling.panels) if (dp.row === 'loft') dp.ops = dp.ops.map((o) => { const q = [...o]; q[6] = [o[6][0], o[6][1] + lift, o[6][2]]; return q; });
  for (const c of lofts) c.y0 += lift;
}

// ---------- a kitchen on two or three walls (PD, 1 Dec 2026: "Draw the kitchens as L and U shapes in 3D"): each wall's
// cabinets composed as a straight run, as above, then turned onto its wall. An L stands on the back wall and one side wall
// (its longer run on the back), a U on the left, back and right walls, walked in that order. Where two walls meet, the wall
// whose corner cabinet sits in the corner runs into it, and the other wall's cabinets start at its front
const Y_AXIS = new THREE.Vector3(0, 1, 0);
/** a part turned `deg` about the upright (0, 90 or -90) and moved by (tx, tz): its place turned, its long sides swapped */
function turnPart(p, deg, tx, tz) {
  const [x, y, z] = p.at, a = (deg * Math.PI) / 180, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
  // `turn`: which way its front now faces, for how it comes apart (rig)
  const at = [x * c + z * s + tx, y, -x * s + z * c + tz], turn = deg ?? 0;
  if (!deg || p.shape === 'sphere') return { ...p, at, turn };
  if (p.rot) { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...p.rot.map((d) => (d * Math.PI) / 180), 'XYZ')).premultiply(new THREE.Quaternion().setFromAxisAngle(Y_AXIS, a)), e = new THREE.Euler().setFromQuaternion(q, 'XYZ'); return { ...p, at, turn, rot: [e.x, e.y, e.z].map((r) => (r * 180) / Math.PI) }; }
  if (p.shape === 'cylinder') return { ...p, at, turn, axis: p.axis === 'x' ? 'z' : p.axis === 'z' ? 'x' : p.axis };
  return { ...p, at, turn, size: [p.size[2], p.size[1], p.size[0]] };
}
/** walls: [{ cabs, startsCorner, endsCorner }] in walking order (left, back, right); startsCorner: its first floor cabinet is
 *  a corner cabinet sitting in the corner before it; endsCorner: its last sits in the corner after it */
export async function composeRoom(walls) {
  const runs = [];
  for (const w of walls) runs.push(await compose(w.cabs));
  const roomTop = Math.max(...runs.map(wallTop)); for (const run of runs) liftLofts(run, roomTop);
  const n = runs.length, rowLen = (R, row) => Math.max(0, ...R.dims.filter((c) => c.row === row).map((c) => c.x0 + c.w));
  const len = runs.map((R) => rowLen(R, 'floor')), dep = runs.map((R) => Math.max(0, ...R.dims.filter((c) => c.row !== 'loft').map((c) => c.d)));
  const sides = n >= 3 ? ['left', 'back', 'right'] : len[0] >= len[1] ? ['back', 'right'] : ['left', 'back'];
  // which wall runs into the corner between wall k and wall k + 1
  const into = (k) => (walls[k + 1]?.startsCorner ? k + 1 : walls[k]?.endsCorner ? k : k + 1);
  const L = sides.indexOf('left'), B = sides.indexOf('back'), R = sides.indexOf('right');
  const sB = L >= 0 && into(L) !== B ? dep[L] : 0, eB = sB + len[B];
  const zEnd = L >= 0 && into(L) === B ? dep[B] : 0;
  const xR = R >= 0 ? (into(B) === B ? eB : eB + dep[R]) : 0, zS = R >= 0 && into(B) === B ? dep[B] : 0;
  const place = (k, row) => (k === B ? [0, sB, 0] : k === L ? [90, 0, zEnd + rowLen(runs[k], row)] : [-90, xR, zS]);
  const parts = [], panels = [], cells = [];
  runs.forEach((run, k) => {
    for (const p of run.parts) { const [deg, tx, tz] = place(k, p.row); parts.push({ ...turnPart(p, deg, tx, tz), id: `w${k}:${p.id}`, cab: `w${k}:${p.cab}` }); }
    for (const dp of run.drilling.panels) { const [deg, tx, tz] = place(k, dp.row); panels.push({ ...dp, part: `w${k}:${dp.part}`, ops: dp.ops.map((o) => { const q = [...o]; q[6] = turnPart({ at: o[6], size: [0, 0, 0] }, deg, tx, tz).at; return q; }) }); }
    cells.push(...run.dims.map((c) => ({ ...c, wall: sides[k] })));
  });
  // each wall's floor run measured on the floor in front of it, and the height in the room's back left corner
  const top = Math.max(0, ...cells.map((c) => c.y0 + c.h)), span = Math.max(eB, xR, zEnd + (L >= 0 ? len[L] : 0), zS + (R >= 0 ? len[R] : 0), top, 1000), off = span * 0.05, y = 2;
  const segs = [];
  const run = (a, b, out, l) => { if (l > 0) segs.push({ a, b, tick: [0, off * 0.35, 0], text: mm(l), at: [(a[0] + b[0]) / 2 + out[0] * off, y, (a[2] + b[2]) / 2 + out[1] * off] }); };
  if (L >= 0) run([dep[L] + off, y, zEnd + len[L]], [dep[L] + off, y, zEnd], [1, 0], len[L]);
  run([sB, y, dep[B] + off], [eB, y, dep[B] + off], [0, 1], len[B]);
  if (R >= 0) run([xR - dep[R] - off, y, zS], [xR - dep[R] - off, y, zS + len[R]], [-1, 0], len[R]);
  segs.push({ a: [-off * 0.5, 0, 0], b: [-off * 0.5, top, 0], tick: [off * 0.35, 0, 0], text: mm(top), at: [-off * 2.2, top / 2, 0] });
  return { parts, drilling: { panels }, dims: null, runs: segs, cells, walls: n, sides };
}
const mm = (v) => `${Math.round(v).toLocaleString('en-IN')} mm`;
/** a room's measures: lines with end ticks and their sizes */
function runLines(segs, span) {
  const g = new THREE.Group(), mat = new THREE.LineBasicMaterial({ color: 0x1d2a44, depthTest: false, transparent: true, opacity: 0.85 }), th = span / 18;
  const line = (a, b) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]), mat); l.renderOrder = 19; g.add(l); };
  for (const s of segs) {
    line(s.a, s.b);
    for (const p of [s.a, s.b]) line(p.map((v, i) => v - s.tick[i]), p.map((v, i) => v + s.tick[i]));
    const t = textSprite(s.text, th); t.position.set(...s.at); g.add(t);
  }
  return g;
}

// ---------- how a unit comes apart (PD, 3 Dec 2026: "if it's a drawer or a pullout, the flyby actually needs to be the
// mechanics of a pullout. In the flyby, I want to see the frontage of the facade separated. If it's a drawer, it needs to
// be the full unit, and the structure needs to be separated out ... You can't just have the panel flyby"). The structure
// and its inner set stay where they are. Each drawer slides out whole, its front, handle and box together, as far as its
// runners take it; each pull-out slides out whole the same way. Then (PD, 3 Dec 2026: "The doors with shutters: why are
// they moving out and not moving along the hinge? Should it not open along the hinge, ideally?") each hinged shutter, with
// its handle, glass and hinge cups, swings open about its hinge side, the side its hinge cups are drilled on (else the side
// its name says, else the left); a flap folds down about its bottom edge, a lift-up ("Lift Up", "Dual Liftup": each panel
// about its own top edge) up about its top; a bifold (PD, 3 Dec 2026: "The dual units are bifolds": "Dual Liftup ... Top"
// and "... Bottom") folds up, its top panel lifting about the cabinet's top edge and its bottom panel, hinged to the top
// panel's lower edge, folding up under it, its lower edge running up the cabinet's face; fillers and blind
// panels are fixed to the box and stay. A front is known by the name the parts carry (`of`); a drawer's box goes with the
// drawer front it sits behind. A pull-out whose basket is not among its parts gets one drawn as a plain frame, so the
// movement reads; it is marked as drawn here, not part of the module's bill.
const FRONT_KIND = (name) => { const n = String(name ?? '').toLowerCase(); return /dual ?lift ?-?up|bi-?fold/.test(n) ? 'bifold' : /pull ?-?out|pullou/.test(n) ? 'pullout' : /drawer|facia|fascia|facai|^dfb$/.test(n) ? 'drawer' : /flap|lift ?-?up|liftup/.test(n) ? 'flap' : /filler|blind/.test(n) ? 'fixed' : 'shutter'; };
const SLIDES = new Set(['drawer', 'pullout']), SWINGS = new Set(['shutter', 'flap']), SWING_DEG = 100, BIFOLD_DEG = 80;
const ramp = (k, s, e) => { const x = Math.max(0, Math.min(1, (k - s) / Math.max(1e-6, e - s))); return 0.5 - Math.cos(Math.PI * x) / 2; };
/** the moving assemblies of a built scene, and apply(k): 0 closed, 1 every drawer and pull-out out, every door open */
function rig(built) {
  const { meshes, holes } = built;
  for (const m of meshes) m.userData.homeQ = m.quaternion.clone();
  for (const h of holes.children) h.userData.homeQ = h.quaternion.clone();
  // a part's own frame: its front faces `n` (turned with the wall it stands on), `lat` runs along its width
  const frame = (p) => { const a = ((p.turn ?? 0) * Math.PI) / 180, s = Math.round(Math.sin(a)), c = Math.round(Math.cos(a)); return { n: new THREE.Vector3(s, 0, c), lat: new THREE.Vector3(c, 0, -s) }; };
  const along = (m, v) => m.userData.home.dot(v);
  const half = (m, v) => { const sz = m.userData.part.size ?? [0, 0, 0]; return Math.abs(v.x) * sz[0] / 2 + Math.abs(v.z) * sz[2] / 2; };
  // the cabinets' depth, from their structure
  const depth = new Map();
  for (const m of meshes) {
    const p = m.userData.part; if (m.userData.layer !== 'structure' || m.userData.group === 'hardware') continue;
    const { n } = frame(p), d = depth.get(p.cab ?? '') ?? [Infinity, -Infinity], c = along(m, n), h = half(m, n);
    depth.set(p.cab ?? '', [Math.min(d[0], c - h), Math.max(d[1], c + h)]);
  }
  const deep = (cab) => { const d = depth.get(cab ?? ''); return d && Number.isFinite(d[0]) ? d[1] - d[0] : 560; };
  // fronts, and what rides on them (handles, glass, profiles), by the front they belong to
  const asm = new Map();
  for (const m of meshes) {
    const p = m.userData.part; if (!p.of) continue;
    const key = `${p.cab ?? ''}|${p.of}`, f = frame(p);
    if (!asm.has(key)) asm.set(key, { key, cab: p.cab ?? '', kind: FRONT_KIND(p.of), n: f.n, lat: f.lat, members: [], fronts: [], box: [] });
    const a = asm.get(key); a.members.push(m); if (m.userData.group !== 'hardware') a.fronts.push(m);
  }
  for (const a of asm.values()) {
    const fs = a.fronts.length ? a.fronts : a.members;
    a.lat0 = Math.min(...fs.map((m) => along(m, a.lat) - half(m, a.lat))); a.lat1 = Math.max(...fs.map((m) => along(m, a.lat) + half(m, a.lat)));
    a.y0 = Math.min(...fs.map((m) => m.userData.home.y - (m.userData.part.size?.[1] ?? 0) / 2)); a.y1 = Math.max(...fs.map((m) => m.userData.home.y + (m.userData.part.size?.[1] ?? 0) / 2));
  }
  // a drawer's box (its sides on their runners, back and bottom; a bottle pull-out's frame) goes with the front it sits behind
  const slides = [...asm.values()].filter((a) => SLIDES.has(a.kind));
  for (const m of meshes) {
    const p = m.userData.part, nm = String(p.cut?.name ?? p.name ?? '').toLowerCase();
    // a handleless channel (G, Gola, C) is fixed to the box: it stays with the structure
    // a runner's cabinet member and a hinge's mounting plate are fixed to the box: they stay with the structure
    if (p.of || /handleless|cabinet member|mounting plate/.test(nm) || !(m.userData.group === 'drawer' || /drawer side|runner|channel|tyrox/.test(nm))) continue;
    const y = m.userData.home.y, mine = slides.filter((a) => a.cab === (p.cab ?? '') && (!/tyrox/.test(nm) || a.kind === 'pullout'));
    let best = null, gap = Infinity;
    for (const a of mine) {
      const l = along(m, a.lat); if (l < a.lat0 - 30 || l > a.lat1 + 30) continue;
      const g = y < a.y0 ? a.y0 - y : y > a.y1 ? y - a.y1 : 0; if (g < gap) { gap = g; best = a; }
    }
    if (best && gap < 200) best.box.push(m);
  }
  // a pull-out with no basket among its parts: a plain frame drawn where its basket runs, so the movement reads
  const standIns = [];
  for (const a of slides) {
    if (a.kind !== 'pullout' || a.box.length) continue;
    const D = deep(a.cab), w = Math.max(60, a.lat1 - a.lat0 - 70), h = Math.max(80, (a.y1 - a.y0) * 0.82), d = D * 0.82;
    const front = Math.min(...a.fronts.map((m) => along(m, a.n) - half(m, a.n))), c = (a.lat0 + a.lat1) / 2;
    for (const [hh, yy] of [[h, (a.y0 + a.y1) / 2], [12, (a.y0 + a.y1) / 2]]) {
      const size = Math.abs(a.n.x) ? [d, hh, w] : [w, hh, d];
      const at = a.lat.clone().multiplyScalar(c).add(a.n.clone().multiplyScalar(front - 10 - d / 2)); at.y = yy;
      const g = new THREE.BoxGeometry(...size), mat = new THREE.MeshStandardMaterial({ color: COLOURS.hardware, roughness: 0.6, transparent: true, opacity: 0.12, depthWrite: false });
      const mesh = new THREE.Mesh(g, mat); mesh.position.copy(at);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0x50545a, transparent: true, opacity: 0.9 })); mesh.add(edges);
      mesh.userData = { part: { id: `${a.key}:basket`, cab: a.cab, size, at: at.toArray(), cut: { name: 'Pull-out basket, drawn here to show how it moves (not among the module\'s parts)', group: 'hardware' } }, home: mesh.position.clone(), homeQ: mesh.quaternion.clone(), group: 'hardware', layer: 'facade', edges, glass: true, standIn: true };
      built.group.add(mesh); meshes.push(mesh); standIns.push(mesh); a.box.push(mesh);
    }
  }
  // how far each slides: a drawer as far as its box is deep, a pull-out most of the cabinet's depth
  const order = slides.sort((a, b) => b.y1 - a.y1 || a.lat0 - b.lat0), n = order.length;
  order.forEach((a, i) => {
    const bd = a.box.length ? Math.max(...a.box.map((m) => half(m, a.n) * 2)) : 0;
    a.ext = a.kind === 'drawer' ? (bd ? bd * 0.9 : deep(a.cab) * 0.6) : deep(a.cab) * 0.8;
    a.s = 0.3 + (n > 1 ? (0.35 * i) / (n - 1) : 0); a.e = Math.min(1, a.s + 0.35);
  });
  // how each door opens: about its hinge side (its hinge cups' side, else the side its name says, else the left), a flap
  // about its bottom edge, a lift-up about its top, its free edge coming out towards the room
  const cupsOf = new Map();
  for (const h of holes.children) { const o = h.userData.owner; if (o && h.userData.op?.[0] === 'hinge cup') cupsOf.set(o, [...(cupsOf.get(o) ?? []), h.userData.home]); }
  const swings = [...asm.values()].filter((a) => SWINGS.has(a.kind));
  for (const a of swings) {
    const back = Math.min(...a.fronts.map((m) => along(m, a.n) - half(m, a.n))), name = String(a.key.split('|').slice(1).join('|')).toLowerCase();
    let axis, pivot, free;
    if (a.kind === 'flap') {
      const up = /lift|flap ?up|\bup\b/.test(name);
      axis = a.lat.clone(); pivot = a.n.clone().multiplyScalar(back); pivot.y = up ? a.y1 : a.y0; free = new THREE.Vector3(0, up ? -1 : 1, 0);
    } else {
      const cups = [...a.fronts.flatMap((m) => cupsOf.get(m) ?? []), ...a.members.filter((m) => /hinge cup/i.test(m.userData.part.cut?.name ?? '')).map((m) => m.userData.home)];
      const mid = (a.lat0 + a.lat1) / 2, side = cups.length ? (cups.reduce((t, v) => t + v.dot(a.lat), 0) / cups.length < mid ? 0 : 1) : /right/.test(name) ? 1 : 0;
      axis = Y_AXIS.clone(); pivot = a.lat.clone().multiplyScalar(side ? a.lat1 : a.lat0).add(a.n.clone().multiplyScalar(back)); free = a.lat.clone().multiplyScalar(side ? -1 : 1);
      a.hinge = side ? 'right' : 'left';
    }
    // the way round that brings the free edge out towards the room
    const q = new THREE.Quaternion().setFromAxisAngle(axis, (SWING_DEG * Math.PI) / 180);
    a.sign = free.clone().applyQuaternion(q).dot(a.n) >= 0 ? 1 : -1; a.axis = axis; a.pivot = pivot; a.s = 0; a.e = 0.5;
  }
  // a bifold: its panels by cabinet, top to bottom, in pairs; the top lifts about the cabinet's top edge, the bottom folds
  const folds = [], bif = [...asm.values()].filter((a) => a.kind === 'bifold'), DOWN = new THREE.Vector3(0, -1, 0);
  for (const cab of new Set(bif.map((a) => a.cab))) {
    const bs = bif.filter((a) => a.cab === cab).sort((a, b) => b.y1 - a.y1);
    for (let i = 0; i < bs.length; i += 2) {
      const top = bs[i], bot = bs[i + 1] ?? null, back = Math.min(...[...top.fronts, ...(bot?.fronts ?? [])].map((m) => along(m, top.n) - half(m, top.n)));
      const A = top.n.clone().multiplyScalar(back); A.y = top.y1;
      const sign = DOWN.clone().applyQuaternion(new THREE.Quaternion().setFromAxisAngle(top.lat, (BIFOLD_DEG * Math.PI) / 180)).dot(top.n) >= 0 ? 1 : -1;
      folds.push({ top, bot, A, sign, J0: bot ? top.n.clone().multiplyScalar(back).setY(bot.y1) : null, h1: top.y1 - (bot ? bot.y1 : top.y0), h2: bot ? bot.y1 - bot.y0 : 1 });
    }
  }
  const slideOut = order, swingOpen = swings, q = new THREE.Quaternion(), v = new THREE.Vector3();
  const apply = (k) => {
    for (const m of meshes) { m.position.copy(m.userData.home); m.quaternion.copy(m.userData.homeQ); }
    for (const a of slideOut) { const off = a.n.clone().multiplyScalar(a.ext * ramp(k, a.s, a.e)); for (const m of [...a.members, ...a.box]) m.position.copy(m.userData.home).add(off); }
    for (const a of swingOpen) {
      q.setFromAxisAngle(a.axis, a.sign * ((SWING_DEG * Math.PI) / 180) * ramp(k, a.s, a.e));
      for (const m of a.members) { v.copy(m.userData.home).sub(a.pivot).applyQuaternion(q); m.position.copy(a.pivot).add(v); m.quaternion.copy(q).multiply(m.userData.homeQ); }
    }
    for (const f of folds) {
      const th = ((BIFOLD_DEG * Math.PI) / 180) * ramp(k, 0, 0.5), qT = new THREE.Quaternion().setFromAxisAngle(f.top.lat, f.sign * th);
      for (const m of f.top.members) { v.copy(m.userData.home).sub(f.A).applyQuaternion(qT); m.position.copy(f.A).add(v); m.quaternion.copy(qT).multiply(m.userData.homeQ); }
      if (!f.bot) continue;
      // the joint rides on the top panel; the bottom panel's lower edge stays on the cabinet's face
      const J = f.J0.clone().sub(f.A).applyQuaternion(qT).add(f.A), dn = Math.max(-1, Math.min(1, -(f.h1 / f.h2) * Math.sin(th)));
      const dir = f.top.n.clone().multiplyScalar(dn).add(new THREE.Vector3(0, -Math.sqrt(1 - dn * dn), 0)), qB = new THREE.Quaternion().setFromUnitVectors(DOWN, dir.normalize());
      for (const m of f.bot.members) { v.copy(m.userData.home).sub(f.J0).applyQuaternion(qB); m.position.copy(J).add(v); m.quaternion.copy(qB).multiply(m.userData.homeQ); }
    }
    // each hole goes as the panel it is drilled in goes
    for (const h of holes.children) {
      const o = h.userData.owner; if (!o) { h.position.copy(h.userData.home); continue; }
      const dq = o.quaternion.clone().multiply(o.userData.homeQ.clone().invert());
      h.position.copy(h.userData.home).sub(o.userData.home).applyQuaternion(dq).add(o.position); h.quaternion.copy(dq).multiply(h.userData.homeQ);
    }
  };
  return { apply, standIns, slides: slideOut.length, swings: swingOpen.length, bifolds: folds.length };
}

const placeCamera = (camera, mid, az, el, dist) => { camera.position.set(mid.x + dist * Math.sin(az) * Math.cos(el), mid.y + dist * Math.sin(el), mid.z + dist * Math.cos(az) * Math.cos(el)); camera.lookAt(mid); };

// which parts show, and how: one part of the kit in full, the rest faint or hidden
function applyLook(st) {
  for (const m of st.meshes) {
    const u = m.userData, inFocus = st.layer === 'all' || u.layer === st.layer;
    const hiddenBy = (st.hide.fronts && u.layer === 'facade' && st.layer !== 'facade') || (st.hide.hardware && u.group === 'hardware');
    m.visible = !hiddenBy && (inFocus || st.ghost);
    m.material.wireframe = st.wire;
    m.material.opacity = inFocus ? (u.standIn ? 0.12 : u.glass ? 0.45 : 1) : 0.1;
    m.material.depthWrite = inFocus && !u.standIn;
    u.edges.visible = !st.wire && inFocus;
  }
  for (const h of st.holes.children) { const o = h.userData.owner; h.visible = st.showHoles && (!o || (o.visible && (st.layer === 'all' || o.userData.layer === st.layer))); }
}

/** a live canvas for module `id` in `host`; returns its controls */
export async function open(host, id, opts = {}) {
  host.innerHTML = '<p class="sub">Loading 3D…</p>';
  const data = id && typeof id === 'object' ? id : await partsOf(id);
  if (!data.parts?.length) { host.innerHTML = '<p class="sub">No 3D for this module yet (Module Analytics has not taken it apart).</p>'; return null; }
  host.innerHTML = '';
  const W = host.clientWidth || 520, H = opts.height ?? Math.round(Math.min(480, Math.max(300, W * 0.7)));
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); renderer.setSize(W, H);
  host.appendChild(renderer.domElement);
  const built = buildScene(data), { scene, meshes, holes, mid, span } = built;
  const camera = new THREE.PerspectiveCamera(35, W / H, 10, 50000);
  const st = { meshes, holes, layer: opts.layer ?? 'all', ghost: opts.ghost ?? false, wire: false, showHoles: false, hide: { fronts: false, hardware: false } };
  let az = opts.az ?? -0.5, el = opts.el ?? 0.35, dist = span * (opts.distance ?? 2.6) * Math.max(1, 1.25 / (W / H)), raf = 0;
  const place = () => placeCamera(camera, mid, az, el, dist);
  const draw = () => renderer.render(scene, camera);
  const R = rig(built), apart = (k) => R.apply(k);
  applyLook(st); place(); draw();
  const c = renderer.domElement; c.style.cursor = 'grab'; c.title = 'Drag to turn, wheel to zoom, click a part';
  let drag = null, moved = false, picked = null;
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  c.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; moved = false; stop(); c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointerup', () => { drag = null; });
  c.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag[0], dy = e.clientY - drag[1];
    if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
    az -= dx * 0.008; el = Math.max(-0.2, Math.min(1.4, el + dy * 0.006)); drag = [e.clientX, e.clientY]; place(); draw(); opts.onTurn?.(az, el, dist);
  });
  c.addEventListener('wheel', (e) => { e.preventDefault(); dist = Math.max(span * 0.6, Math.min(span * 12, dist * (1 + e.deltaY * 0.001))); place(); draw(); opts.onTurn?.(az, el, dist / span); }, { passive: false });
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  c.addEventListener('click', (e) => {
    if (moved) return;
    const r = c.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(meshes.filter((m) => m.visible && m.material.opacity > 0.2), false)[0];
    if (picked) picked.material.emissive?.setHex(0x000000);
    picked = hit?.object ?? null; if (picked) picked.material.emissive.setHex(0x553300);
    draw();
    const p = picked?.userData.part;
    opts.onPick?.(p ? { part: p, layer: picked.userData.layer, drilled: (data.drilling?.panels ?? []).find((d) => d.part === p.id) ?? null } : null);
  });
  const fly = () => {
    stop();
    const t0 = performance.now(), az0 = -0.15, az1 = Math.PI / 2 + 0.35, dur = 11000, ease = (x) => 0.5 - Math.cos(Math.PI * x) / 2;
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      az = az0 + (az1 - az0) * ease(Math.min(1, t / 0.6)); el = 0.15 + 0.3 * Math.sin(Math.PI * t);
      apart(t < 0.25 ? 0 : t < 0.55 ? ease((t - 0.25) / 0.3) : t < 0.8 ? 1 : 1 - ease((t - 0.8) / 0.2));
      place(); draw(); if (t < 1 && c.isConnected) raf = requestAnimationFrame(step); else raf = 0;
    };
    raf = requestAnimationFrame(step);
  };
  // a count of what the module is made of, by part of the kit
  const counts = Object.fromEntries(['structure', 'inner', 'facade'].map((l) => [l, meshes.filter((m) => m.userData.layer === l && !m.userData.standIn).length]));
  return {
    data, counts, fly, drawnHere: R.standIns.length,
    apart: (k) => { stop(); apart(k); draw(); },
    view: (name) => { stop(); ({ front: () => { az = 0; el = 0.05; }, side: () => { az = Math.PI / 2; el = 0.05; }, top: () => { az = 0; el = 1.4; }, corner: () => { az = -0.6; el = 0.35; } })[name](); place(); draw(); },
    set: (k, v) => { if (k === 'dims') { if (built.dims) built.dims.visible = v; draw(); return; } if (k === 'layer') st.layer = v; else if (k === 'ghost') st.ghost = v; else if (k === 'wire') st.wire = v; else if (k === 'holes') st.showHoles = v; else if (k === 'fronts') st.hide.fronts = !v; else if (k === 'hardware') st.hide.hardware = !v; applyLook(st); draw(); },
    dispose: () => { stop(); renderer.dispose(); for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); } },
  };
}

// one renderer for every still picture (a page can hold only a few live canvases at once)
let snapper = null;
/** a still picture of module `id`, or just one part of the kit on it, from the corner; opts.open (0 to 1) takes it apart as
 *  the fly-by does (its drawers and pull-outs out, its doors open on their hinges), from opts.az and opts.el; opts.holes shows its
 *  drilled holes */
export async function snap(id, layer = 'all', w = 200, h = 150, opts = {}) {
  const data = await partsOf(id); if (!data.parts?.length) return null;
  if (!snapper) { snapper = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); snapper.setPixelRatio(Math.min(window.devicePixelRatio, 2)); }
  snapper.setSize(w, h, false);
  const b = buildScene(data), st = { meshes: b.meshes, holes: b.holes, layer, ghost: layer !== 'all', wire: false, showHoles: !!opts.holes, hide: { fronts: false, hardware: false } };
  if (opts.open) rig(b).apply(opts.open);
  applyLook(st);
  // frame what is in focus
  const focus = b.meshes.filter((m) => layer === 'all' || m.userData.layer === layer), box = new THREE.Box3(); for (const m of (focus.length ? focus : b.meshes)) box.expandByObject(m);
  const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()), span = Math.max(sz.x, sz.y, sz.z, 200);
  const camera = new THREE.PerspectiveCamera(35, w / h, 10, 50000); placeCamera(camera, c, opts.az ?? -0.6, opts.el ?? 0.3, span * (opts.open ? 2.1 : 2.3));
  snapper.render(b.scene, camera);
  const url = snapper.domElement.toDataURL('image/png');
  for (const m of b.meshes) { m.geometry.dispose(); m.material.dispose(); }
  return url;
}

const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
/** what a picked part is: its size, its part of the kit, and its holes */
function pickInfo(x) {
  if (!x) return '<span class="muted">Click a part for its size and holes.</span>';
  const p = x.part, s = p.size ?? [], d = x.drilled;
  const holes = d ? Object.entries(d.ops.reduce((a, o) => ({ ...a, [o[0]]: (a[o[0]] ?? 0) + 1 }), {})).map(([k, v]) => `${v} ${ESC(k)}`).join(', ') : '';
  return `<b>${ESC(p.cut?.name ?? p.name ?? p.id)}</b> <span class="muted">(${ESC({ structure: 'structure', inner: 'inner set', facade: 'facade' }[x.layer])})</span> · ${s.map((v) => Math.round(v)).join(' x ')} mm${d ? ` · ${d.thickness ?? ''}${d.thickness ? ' mm board · ' : ''}${holes || 'no holes'}` : ''}`;
}

/** the controls every canvas shares; `targets` are the canvases they drive (one, or two or three side by side) */
function toolbar(bar, targets, start = {}) {
  const layer = start.layer ?? 'all';
  bar.innerHTML = `<div class="c3row">
      <div class="seg c3layer">${LAYERS.map(([k, l]) => `<button type="button" data-l="${k}" aria-pressed="${k === layer}">${l}</button>`).join('')}</div>
      <button type="button" class="btn ghost" data-a="fly">Fly by</button>
      <label class="small c3apart">Take apart <input type="range" min="0" max="100" value="0" data-a="apart"></label>
    </div>
    <div class="c3row">
      <div class="seg">${['front', 'side', 'top', 'corner'].map((v) => `<button type="button" data-v="${v}">${v[0].toUpperCase()}${v.slice(1)}</button>`).join('')}</div>
      <label class="small"><input type="checkbox" data-t="wire"> Mesh</label>
      <label class="small"><input type="checkbox" data-t="holes"> Drilled holes</label>
      <label class="small"><input type="checkbox" data-t="fronts" checked> Fronts</label>
      <label class="small"><input type="checkbox" data-t="hardware" checked> Hardware</label>
      <label class="small"><input type="checkbox" data-t="ghost" ${start.ghost ? 'checked' : ''}> The rest, faint</label>
      ${start.dims ? '<label class="small"><input type="checkbox" data-t="dims" checked> Dimensions</label>' : ''}
    </div>`;
  const all = (f) => targets.filter(Boolean).forEach(f);
  bar.onclick = (e) => {
    const l = e.target.closest('[data-l]'); if (l) { bar.querySelectorAll('[data-l]').forEach((b) => b.setAttribute('aria-pressed', b === l)); all((t) => t.set('layer', l.dataset.l)); return; }
    const v = e.target.closest('[data-v]'); if (v) { all((t) => t.view(v.dataset.v)); return; }
    if (e.target.closest('[data-a="fly"]')) all((t) => t.fly());
  };
  bar.oninput = (e) => { if (e.target.dataset.a === 'apart') all((t) => t.apart(Number(e.target.value) / 100)); };
  bar.onchange = (e) => { const k = e.target.dataset.t; if (k) all((t) => t.set(k, e.target.checked)); };
}

/** one module's canvas with its controls and what was picked, in `host` */
export async function panel(host, id, opts = {}) {
  host.innerHTML = `<div class="c3bar"></div><div class="c3view"></div><div class="c3pick small"></div>`;
  const pick = host.querySelector('.c3pick'); pick.innerHTML = pickInfo(null);
  const t = await open(host.querySelector('.c3view'), id, { ...opts, onPick: (x) => { pick.innerHTML = pickInfo(x); } });
  if (t) toolbar(host.querySelector('.c3bar'), [t], opts); else host.querySelector('.c3bar').innerHTML = '';
  if (t?.drawnHere) pick.insertAdjacentHTML('beforeend', ' <span class="muted">The pull-out basket, drawn as a frame, is drawn here to show how it moves: it is not among the module\'s parts.</span>');
  return t;
}

/** two or three modules side by side, one set of controls for all: [{ id, title, sub, layer }] */
export async function compare(host, items, opts = {}) {
  host.innerHTML = `<div class="c3bar"></div><div class="c3grid c3n${items.length}">${items.map((x, i) => `<figure class="c3cell"><figcaption><b>${ESC(x.title)}</b>${x.sub ? ` <span class="muted small">${ESC(x.sub)}</span>` : ''}</figcaption><div class="c3view" data-i="${i}"></div><div class="c3pick small" data-p="${i}"></div></figure>`).join('')}</div>`;
  const ts = await Promise.all(items.map((x, i) => open(host.querySelector(`.c3view[data-i="${i}"]`), x.id, { layer: x.layer ?? opts.layer ?? 'all', ghost: opts.ghost, height: opts.height ?? 360, onPick: (p) => { host.querySelector(`[data-p="${i}"]`).innerHTML = pickInfo(p); } })));
  items.forEach((x, i) => { const el = host.querySelector(`[data-p="${i}"]`); if (el && ts[i]) el.innerHTML = `${pickInfo(null)} <span class="muted">${ts[i].counts.structure} structure, ${ts[i].counts.inner} inner and ${ts[i].counts.facade} facade parts.</span>`; });
  toolbar(host.querySelector('.c3bar'), ts, { layer: opts.layer ?? 'all', ghost: opts.ghost });
  return ts;
}

/** the configurator's canvas: cabinets side by side in one scene, with the shared controls and the dimensions; with
 *  opts.walls, a kitchen on two or three walls (composeRoom) */
export async function system(host, cabs, opts = {}) {
  host.innerHTML = '<p class="sub">Loading 3D…</p>';
  const data = opts.walls ? await composeRoom(opts.walls) : await compose(cabs);
  // a room kit draws its fronts in its main finish (PD, 1 Dec 2026: a visual 3D of what the catalogue offers)
  if (opts.tint) data.tint = opts.tint;
  host.innerHTML = `<div class="c3bar"></div><div class="c3view"></div><div class="c3pick small"></div>`;
  const pick = host.querySelector('.c3pick'); pick.innerHTML = pickInfo(null);
  const t = await open(host.querySelector('.c3view'), data, { distance: 1.9, ...opts, height: opts.height ?? 480, onPick: (x) => { pick.innerHTML = pickInfo(x); } });
  if (t) toolbar(host.querySelector('.c3bar'), [t], { ...opts, dims: true }); else host.querySelector('.c3bar').innerHTML = '';
  return { t, cells: data.cells ?? data.dims, parts: data.parts.length, walls: data.walls ?? 1, sides: data.sides ?? null };
}

window.Canvas3D = { open, panel, compare, snap, system, compose, composeRoom, layerOf, LAYERS };
window.dispatchEvent(new Event('canvas3d-ready'));
