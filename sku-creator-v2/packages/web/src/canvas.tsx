// The canvas (PD, 8 Nov 2026: "not just 3D and plan, elevation - along with seeing the panels with drill patterns - also
// help see in the canvas not just the put together module but also the separated one. The canvas should be used for
// visual inspection as well"). One model of the unit, as the server builds it for inspection (every part named, the
// internals behind the fronts too, each hole tied to its board), seen in 3D or square on (plan, front, side), assembled,
// taken apart or laid out flat panel by panel, with its holes or without; a part picked says what it is and, for a role
// that sees factory files, shows its drill sheet. `api` lets a page take pictures of it (the Checker's review reads them).
// 9 Nov 2026 (PD: "If I pull the pieces apart and lay them side by side, I should also be able to see them in the mesh
// format along with the dimensions of those pieces ... if I double-click on it, I should be able to see the overarching
// large image of each panel ... The canvas and the dimensions should not be disconnected"): laid out, each piece is
// dimensioned (its length and width drawn along its edges, its thickness by its name); Mesh shows the boards as
// outlines; a double-click opens a part's large view (its drill sheet, or the panel drawn to its sizes) and steps
// through them; a page picks or opens a part by its number, and hears every part the model has.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';

export type View = '3d' | 'plan' | 'front' | 'side';
export type Mode = 'assembled' | 'apart' | 'flat';
export interface Sheet { k: number; ref: string; group?: string; svg?: string | null; holes?: number; length?: number; width?: number; thickness?: number; face_a?: string; face_b?: string; by?: Record<string, number> }
export interface Shot { view: View; mode: Mode; holes?: boolean }
/** a part of the model, as a page lists it: its number, name, kind, its three sizes (longest first) and whether it sits inside */
export interface Part { k: number; name: string; group: string; length: number; width: number; thickness: number; hidden: boolean }
export interface CanvasApi {
  snap: (shots: Shot[], w?: number, h?: number) => Promise<(Shot & { png: string })[]>;
  /** pick a part by its number (none: put it down) */
  pick?: (k: number | null) => void;
  /** open a part's large view */
  open?: (k: number) => void;
}

const VIEWS: [View, string][] = [['3d', '3D'], ['plan', 'Plan'], ['front', 'Front'], ['side', 'Side']];
const MODES: [Mode, string][] = [['assembled', 'Assembled'], ['apart', 'Taken apart'], ['flat', 'Laid out']];
export const GROUP: Record<string, string> = {
  carcass: 'Carcass', shelf: 'Shelves', back: 'Back', front: 'Fronts', drawer: 'Drawers', plinth: 'Plinth', worktop: 'Worktop',
  profile: 'Profiles', glass: 'Glass', hardware: 'Hardware', fitting: 'Fittings', other: 'Other', hole: 'Holes',
};
export const ORDER = ['carcass', 'shelf', 'back', 'front', 'drawer', 'plinth', 'worktop', 'profile', 'glass', 'hardware', 'fitting', 'other'];
const rank = (g: string) => { const i = ORDER.indexOf(g); return i < 0 ? 99 : i; };
// taken apart: each part moves out from the middle, the fronts and drawers forward, the back backward
const BIAS: Record<string, [number, number, number]> = { front: [0, 0, 0.7], drawer: [0, 0, 0.4], back: [0, 0, -0.4], plinth: [0, -0.3, 0], worktop: [0, 0.3, 0] };
// a part that is not a board: no dimensions drawn on it laid out, no large view of its own
const NOT_BOARD = new Set(['hole', 'other', 'hardware', 'fitting']);

interface Pose { p: THREE.Vector3; q: THREE.Quaternion }
interface Rec {
  obj: THREE.Object3D; k: number; name: string; group: string; hidden: boolean; size: number[]; thickness: number; child: boolean;
  base: Pose; flat: Pose; label: CSS2DObject | null; dims: THREE.Group | null;
}
interface Three {
  renderer: THREE.WebGLRenderer; labels: CSS2DRenderer; scene: THREE.Scene;
  persp: THREE.PerspectiveCamera; ortho: THREE.OrthographicCamera; orbit: OrbitControls; pan: OrbitControls;
  model: THREE.Object3D | null; dims: THREE.Group; recs: Rec[]; centre: THREE.Vector3; r: number; w: number; h: number;
  tween: { from: Pose[]; to: Pose[]; t0: number } | null; picked: THREE.Mesh | null; was: THREE.Material | THREE.Material[] | null;
}
// every board outlined, so a see-through one (with its holes) still reads, laid out or square on
const EDGE = new THREE.LineBasicMaterial({ color: 0x4a4f5c, transparent: true, opacity: 0.55 });
const DIM = new THREE.LineBasicMaterial({ color: 0x284180 });
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const mm = (n: number) => `${Math.round(n)}`;
/** a part's sizes, longest first, and its thickness: what is cut */
export const sizesOf = (size: number[], thickness: number) => {
  const s = [...size].sort((a, b) => b - a);
  return { length: Math.round(s[0] ?? 0), width: Math.round(s[1] ?? 0), thickness: Math.round(thickness || s[2] || 0) };
};

/** where every top-level part goes in a mode */
function posesFor(t: Three, mode: Mode, amount: number): Pose[] {
  return t.recs.map((r) => {
    if (r.child) return r.base;
    if (mode === 'flat') return r.flat;
    if (mode === 'assembled') return r.base;
    const b = BIAS[r.group] ?? [0, 0, 0];
    const p = r.base.p.clone().add(r.base.p.clone().sub(t.centre).multiplyScalar(amount * 1.1)).add(new THREE.Vector3(...b).multiplyScalar(amount * t.r));
    return { p, q: r.base.q };
  });
}

/** a dimension line from a to b, with ticks at its ends and its length in mm at its middle */
function dimLine(a: THREE.Vector3, b: THREE.Vector3, tick: THREE.Vector3, text: string): THREE.Group {
  const g = new THREE.Group();
  const pts = [a, b, a.clone().sub(tick), a.clone().add(tick), b.clone().sub(tick), b.clone().add(tick)];
  g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), DIM));
  const div = document.createElement('div');
  div.className = 'canvas-dim'; div.textContent = text;
  const label = new CSS2DObject(div); label.position.copy(a.clone().add(b).multiplyScalar(0.5));
  g.add(label);
  return g;
}

/** each part lying flat on its broad face, in rows by group, as a cut list would lay them out; each board dimensioned
 *  along its front and right edges */
function layOut(t: Three) {
  const { recs, centre, r } = t;
  const top = recs.filter((x) => !x.child);
  const gap = Math.max(0.07, r * 0.09);
  const items = top.map((x) => {
    const s = x.size.map((v) => v / 1000), th = s.indexOf(Math.min(...s));
    const q = new THREE.Quaternion();
    if (th === 0) q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);
    else if (th === 2) q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    let [w, h, d] = th === 0 ? [s[1], s[0], s[2]] : th === 2 ? [s[0], s[2], s[1]] : [s[0], s[1], s[2]];
    if (d > w) { q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)); [w, d] = [d, w]; }
    return { x, q, w, h, d };
  }).sort((a, b) => ORDER.indexOf(a.x.group) - ORDER.indexOf(b.x.group) || b.w * b.d - a.w * a.d);
  const area = items.reduce((n, i) => n + (i.w + gap) * (i.d + gap), 0);
  const limit = Math.max(r * 2.4, Math.sqrt(area) * 1.5);
  let x = 0, z = 0, row = 0, group = '';
  const slots = items.map((i) => {
    if (x > 0 && (x + i.w > limit || (i.x.group !== group && x > limit * 0.5))) { x = 0; z += row + gap; row = 0; }
    group = i.x.group;
    const at = new THREE.Vector3(x + i.w / 2, i.h / 2, z + i.d / 2);
    x += i.w + gap; row = Math.max(row, i.d);
    return { i, at };
  });
  const width = Math.max(...slots.map((s) => s.at.x + s.i.w / 2)), depth = z + row;
  t.scene.remove(t.dims);
  t.dims = new THREE.Group();
  t.scene.add(t.dims);
  for (const { i, at } of slots) {
    const c = at.clone().add(new THREE.Vector3(centre.x - width / 2, 0, centre.z - depth / 2));
    // the part's box centre lands on its place: its own origin may sit off that centre
    const off = (i.x.obj.userData._boxCentre as THREE.Vector3).clone().applyQuaternion(i.q);
    i.x.flat = { p: c.clone().sub(off), q: i.q };
    i.x.dims = null;
    if (NOT_BOARD.has(i.x.group)) continue;
    // its length along its front edge, its width along its right edge, on its top face
    const y = c.y + i.h / 2 + 0.001, o = gap * 0.32, tk = gap * 0.12;
    const x0 = c.x - i.w / 2, x1 = c.x + i.w / 2, z0 = c.z - i.d / 2, z1 = c.z + i.d / 2;
    const g = new THREE.Group();
    g.add(dimLine(new THREE.Vector3(x0, y, z1 + o), new THREE.Vector3(x1, y, z1 + o), new THREE.Vector3(0, 0, tk), mm(i.w * 1000)));
    g.add(dimLine(new THREE.Vector3(x1 + o, y, z0), new THREE.Vector3(x1 + o, y, z1), new THREE.Vector3(tk, 0, 0), mm(i.d * 1000)));
    g.visible = false;
    t.dims.add(g);
    i.x.dims = g;
  }
}

/** a panel drawn to its sizes, for a part with no drill sheet: its outline, its length and width dimensioned */
function panelSvg(length: number, width: number, thickness: number, name: string) {
  const L = Math.max(length, 1), W = Math.max(width, 1), m = Math.max(L, W) * 0.16, fs = Math.max(L, W) / 22;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${L + m * 2} ${W + m * 2}" role="img" aria-label="${name}">
<rect x="${m}" y="${m * 0.7}" width="${L}" height="${W}" fill="#f4efe6" stroke="#4a4f5c" stroke-width="${fs / 6}"/>
<g stroke="#284180" stroke-width="${fs / 8}" fill="none"><path d="M${m} ${m * 0.7 + W + m * 0.45}H${m + L}M${m} ${m * 0.7 + W + m * 0.3}v${m * 0.3}M${m + L} ${m * 0.7 + W + m * 0.3}v${m * 0.3}"/>
<path d="M${m + L + m * 0.45} ${m * 0.7}V${m * 0.7 + W}M${m + L + m * 0.3} ${m * 0.7}h${m * 0.3}M${m + L + m * 0.3} ${m * 0.7 + W}h${m * 0.3}"/></g>
<g fill="#284180" font-family="system-ui,sans-serif" font-size="${fs}" font-weight="600"><text x="${m + L / 2}" y="${m * 0.7 + W + m * 0.45 + fs * 1.2}" text-anchor="middle">${mm(length)}</text>
<text x="${m + L + m * 0.45 + fs * 0.4}" y="${m * 0.7 + W / 2}" dominant-baseline="middle">${mm(width)}</text></g>
<text x="${m + L / 2}" y="${m * 0.7 + W / 2}" text-anchor="middle" dominant-baseline="middle" font-family="system-ui,sans-serif" font-size="${fs * 0.9}" fill="#646363">${name.replace(/[<&>]/g, '')}, ${mm(thickness)} mm</text></svg>`;
}

const PURPOSE: Record<string, string> = { cam: 'cams', dowel: 'dowels', hinge: 'hinge cups', 'hinge-plate': 'hinge plates', shelf: 'shelf pins', runner: 'runners', handle: 'handles', confirmat: 'screws', minifix: 'cams' };

/** One part, large: its drill sheet or the panel drawn to its sizes, what it is, and the next and the last */
function PartView({ rec, sheet, list, onGo, onClose, extra }: { rec: Rec; sheet: Sheet | null; list: Rec[]; onGo: (k: number) => void; onClose: () => void; extra?: (p: Part) => ReactNode }) {
  const i = list.findIndex((x) => x.k === rec.k), s = sizesOf(rec.size, rec.thickness);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && i < list.length - 1) onGo(list[i + 1].k);
      if (e.key === 'ArrowLeft' && i > 0) onGo(list[i - 1].k);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [i, list, onGo, onClose]);
  const part: Part = { k: rec.k, name: rec.name, group: rec.group, ...s, hidden: rec.hidden };
  return (
    <div className="part-big-back" onClick={onClose} data-testid="part-big">
      <div className="part-big" onClick={(e) => e.stopPropagation()}>
        <div className="part-big-head">
          <button className="ghost sm" disabled={i <= 0} onClick={() => onGo(list[i - 1].k)} aria-label="The last part">‹</button>
          <div><b>{rec.name}</b> <span className="muted">{GROUP[rec.group] ?? rec.group}{sheet && sheet.ref.toLowerCase() !== rec.name.toLowerCase() ? `, ${sheet.ref}` : ''}</span><div className="small muted">{i + 1} of {list.length} parts; arrows step through them</div></div>
          <button className="ghost sm" disabled={i >= list.length - 1} onClick={() => onGo(list[i + 1].k)} aria-label="The next part">›</button>
          <span className="grow" />
          <button className="ghost sm" onClick={onClose}>Close</button>
        </div>
        <div className="part-big-body">
          <div className="part-big-drawing drawing" dangerouslySetInnerHTML={{ __html: sheet?.svg ?? panelSvg(s.length, s.width, s.thickness, rec.name) }} />
          <dl className="part-big-facts">
            <dt>Length</dt><dd>{mm(sheet?.length ?? s.length)} mm</dd>
            <dt>Width</dt><dd>{mm(sheet?.width ?? s.width)} mm</dd>
            <dt>Thickness</dt><dd>{mm(sheet?.thickness ?? s.thickness)} mm</dd>
            <dt>Where</dt><dd>{rec.hidden ? 'inside, behind its fronts' : 'seen'}</dd>
            {sheet && <><dt>Holes</dt><dd>{sheet.holes ?? 0}{sheet.by && Object.keys(sheet.by).length ? `: ${Object.entries(sheet.by).map(([k, n]) => `${n} ${PURPOSE[k] ?? k}`).join(', ')}` : ''}</dd></>}
            {sheet?.face_a && <><dt>Face A</dt><dd>{sheet.face_a}</dd></>}
            {sheet?.face_b && <><dt>Face B</dt><dd>{sheet.face_b}</dd></>}
            {!sheet && <><dt>Drill sheet</dt><dd className="muted">none here: {NOT_BOARD.has(rec.group) ? 'not a board' : 'your role sees no factory files, or it is not drilled'}</dd></>}
            {extra?.(part)}
          </dl>
        </div>
      </div>
    </div>
  );
}

export function Canvas({ src, height = 420, sheets, api, holes: startHoles = false, onPick, onParts, extra }: {
  src: string; height?: number; sheets?: Sheet[] | null; api?: { current: CanvasApi | null }; holes?: boolean; onPick?: (k: number | null) => void;
  /** every part of the model, once it is drawn */
  onParts?: (parts: Part[]) => void;
  /** more about a part in its large view (a page's own facts) */
  extra?: (p: Part) => ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const t3 = useRef<Three | null>(null);
  const [view, setView] = useState<View>('3d');
  const [mode, setMode] = useState<Mode>('assembled');
  const [amount, setAmount] = useState(0.5);
  const [holes, setHoles] = useState(startHoles);
  const [sizes, setSizes] = useState(true);
  const [mesh, setMesh] = useState(false);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [groups, setGroups] = useState<[string, number][]>([]);
  const [picked, setPicked] = useState<Rec | null>(null);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [big, setBig] = useState<Rec | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const state = useRef({ view, mode, amount, off, sizes });
  state.current = { view, mode, amount, off, sizes };
  const sheetsRef = useRef(sheets);
  sheetsRef.current = sheets;
  const url = `${src}${src.includes('?') ? '&' : '?'}holes=${holes ? 1 : 0}`;

  // the camera for a view, framing what is shown
  const frame = (t: Three, v: View, keep = false) => {
    // framed where the parts are going, not where a move has them now
    const now = t.tween ? t.recs.map((r) => ({ p: r.obj.position.clone(), q: r.obj.quaternion.clone() })) : null;
    if (t.tween) place(t, t.tween.to);
    const box = new THREE.Box3();
    for (const r of t.recs) if (!r.child && r.obj.visible) box.expandByObject(r.obj);
    if (now) place(t, now);
    if (box.isEmpty()) return;
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), R = Math.max(s.x, s.y, s.z), aspect = t.w / t.h;
    if (v === '3d') {
      if (!keep) {
        const flat = state.current.mode === 'flat';
        t.persp.position.copy(c).add(flat ? new THREE.Vector3(0, R * 1.1, R * 0.75) : new THREE.Vector3(R * 0.9, R * 0.5, R * 1.6));
        t.orbit.target.copy(c);
      }
      t.persp.aspect = aspect; t.persp.updateProjectionMatrix(); t.orbit.update();
      return;
    }
    const [across, up] = v === 'plan' ? [s.x, s.z] : v === 'front' ? [s.x, s.y] : [s.z, s.y];
    const half = Math.max(across / 2 / aspect, up / 2) * 1.12;
    Object.assign(t.ortho, { left: -half * aspect, right: half * aspect, top: half, bottom: -half, zoom: 1 });
    const d = R * 4;
    if (v === 'plan') t.ortho.up.set(0, 0, -1); else t.ortho.up.set(0, 1, 0);
    t.ortho.position.copy(c).add(v === 'plan' ? new THREE.Vector3(0, d, 0) : v === 'front' ? new THREE.Vector3(0, 0, d) : new THREE.Vector3(d, 0, 0));
    t.ortho.near = 0.001; t.ortho.far = d * 3;
    t.ortho.lookAt(c); t.pan.target.copy(c);
    t.ortho.updateProjectionMatrix(); t.pan.update();
  };
  const place = (t: Three, poses: Pose[]) => t.recs.forEach((r, i) => { r.obj.position.copy(poses[i].p); r.obj.quaternion.copy(poses[i].q); });
  // names and sizes: laid out, every board's name with its thickness and its length and width drawn on it; taken apart,
  // its name; never while the parts move
  const marks = (t: Three) => {
    const { mode: m, sizes: on, off: hide } = state.current, still = !t.tween;
    for (const r of t.recs) {
      const shown = !hide.has(r.group);
      if (r.label) r.label.visible = on && still && shown && (m === 'flat' || m === 'apart');
      if (r.label) (r.label.element as HTMLDivElement).textContent = m === 'flat' ? `${r.name} · ${sizesOf(r.size, r.thickness).thickness} mm` : r.name;
      if (r.dims) r.dims.visible = on && still && shown && m === 'flat';
    }
  };
  // Mesh: the boards as outlines, faintly filled, so every edge and hole reads
  const meshed = (t: Three, on: boolean) => {
    EDGE.opacity = on ? 0.95 : 0.55; EDGE.color.set(on ? 0x1f2430 : 0x4a4f5c);
    t.model?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || o.userData?.group === 'hole') return;
      for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) {
        mat.userData._was ??= { opacity: mat.opacity, transparent: mat.transparent, depthWrite: mat.depthWrite };
        const was = mat.userData._was as { opacity: number; transparent: boolean; depthWrite: boolean };
        Object.assign(mat, on ? { opacity: 0.1, transparent: true, depthWrite: false } : was);
        mat.needsUpdate = true;
      }
    });
  };

  // the scene, once
  useEffect(() => {
    const el = host.current!;
    const w = el.clientWidth || 600, h = height;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(w, h);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const labels = new CSS2DRenderer();
    labels.setSize(w, h);
    labels.domElement.className = 'canvas-labels';
    el.appendChild(labels.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d4cc, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 3, 4); scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.8); fill.position.set(-3, 1.5, 2); scene.add(fill);
    const persp = new THREE.PerspectiveCamera(35, w / h, 0.01, 80);
    const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.001, 100);
    const orbit = new OrbitControls(persp, renderer.domElement); orbit.enableDamping = true;
    const pan = new OrbitControls(ortho, renderer.domElement); pan.enableRotate = false; pan.screenSpacePanning = true; pan.enabled = false;
    const dims = new THREE.Group(); scene.add(dims);
    const t: Three = { renderer, labels, scene, persp, ortho, orbit, pan, model: null, dims, recs: [], centre: new THREE.Vector3(), r: 1, w, h, tween: null, picked: null, was: null };
    t3.current = t;
    let raf = 0, live = true;
    const loop = (now: number) => {
      if (!live) return;
      if (t.tween) {
        const k = Math.min(1, (now - t.tween.t0) / 450), e = ease(k);
        t.recs.forEach((r, i) => { r.obj.position.lerpVectors(t.tween!.from[i].p, t.tween!.to[i].p, e); r.obj.quaternion.slerpQuaternions(t.tween!.from[i].q, t.tween!.to[i].q, e); });
        if (k >= 1) { t.tween = null; marks(t); }
      }
      const cam = state.current.view === '3d' ? persp : ortho;
      (state.current.view === '3d' ? orbit : pan).update();
      renderer.render(scene, cam);
      labels.render(scene, cam);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    // keep to the box it sits in
    const ro = new ResizeObserver(() => {
      const nw = el.clientWidth || w;
      if (Math.abs(nw - t.w) < 2) return;
      t.w = nw; renderer.setSize(nw, t.h); labels.setSize(nw, t.h); frame(t, state.current.view, true);
    });
    ro.observe(el);
    // a part under the pointer
    const ray = new THREE.Raycaster(), at = new THREE.Vector2();
    const hitAt = (e: MouseEvent): THREE.Mesh | null => {
      if (!t.model) return null;
      const b = renderer.domElement.getBoundingClientRect();
      at.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
      ray.setFromCamera(at, state.current.view === '3d' ? persp : ortho);
      const shown = (o: THREE.Object3D): boolean => { for (let x: THREE.Object3D | null = o; x; x = x.parent) if (!x.visible) return false; return true; };
      const hit = ray.intersectObject(t.model, true).find((h) => shown(h.object) && (h.object as THREE.Mesh).isMesh);
      return hit ? (hit.object as THREE.Mesh) : null;
    };
    // picked by a click (not a drag); opened large by a double-click
    let down: [number, number] | null = null;
    const onDown = (e: PointerEvent) => { down = [e.clientX, e.clientY]; };
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4 || !t.model) return;
      pick(t, hitAt(e));
    };
    const onDbl = (e: MouseEvent) => {
      const m = hitAt(e);
      const rec = m ? recOf(t, m) : null;
      if (rec) { const top = rec.child ? t.recs.find((r) => r.obj === rec.obj.parent) ?? rec : rec; setBig(top); }
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('dblclick', onDbl);
    return () => {
      live = false; cancelAnimationFrame(raf); ro.disconnect(); orbit.dispose(); pan.dispose(); renderer.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown); renderer.domElement.removeEventListener('pointerup', onUp); renderer.domElement.removeEventListener('dblclick', onDbl);
      el.removeChild(renderer.domElement); el.removeChild(labels.domElement); t3.current = null;
    };
  }, [height]); // eslint-disable-line react-hooks/exhaustive-deps

  const recOf = (t: Three, mesh: THREE.Mesh) => t.recs.find((r) => r.obj === mesh || r.obj === mesh.parent) ?? null;
  const meshOf = (r: Rec): THREE.Mesh | null => {
    if ((r.obj as THREE.Mesh).isMesh) return r.obj as THREE.Mesh;
    let m: THREE.Mesh | null = null;
    r.obj.traverse((o) => { if (!m && (o as THREE.Mesh).isMesh) m = o as THREE.Mesh; });
    return m;
  };
  const pick = (t: Three, mesh: THREE.Mesh | null) => {
    if (t.picked && t.was) t.picked.material = t.was;
    t.picked = null; t.was = null;
    const rec = mesh ? recOf(t, mesh) : null;
    if (mesh && rec) {
      t.picked = mesh; t.was = mesh.material;
      const m = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material).clone() as THREE.MeshStandardMaterial;
      m.emissive = new THREE.Color(0x284180); m.emissiveIntensity = 0.55; m.opacity = Math.max(m.opacity, 0.85);
      mesh.material = m;
    }
    setPicked(rec);
    setSheet(rec ? sheetsRef.current?.find((s) => s.k === rec.k) ?? null : null);
    onPick?.(rec ? rec.k : null);
  };

  // the model, whenever the setting or the holes change; the camera stays where it was
  useEffect(() => {
    const t = t3.current;
    if (!t) return;
    let live = true;
    setLoading(true); setErr(null);
    new GLTFLoader().load(url, (g) => {
      if (!live) return;
      const first = !t.model;
      if (t.model) t.scene.remove(t.model);
      t.picked = null; t.was = null; setPicked(null); setSheet(null);
      const root = g.scene;
      root.updateMatrixWorld(true);
      // each part, and the board a hole or a front's handle belongs to
      const nodes: THREE.Object3D[] = [];
      root.traverse((o) => { if (o.userData && typeof o.userData.k === 'number') nodes.push(o); });
      const byK = new Map(nodes.map((o) => [o.userData.k as number, o]));
      for (const o of nodes) {
        const on = o.userData.on as number | undefined;
        const board = on != null ? byK.get(on) : undefined;
        if (board && board !== o) board.attach(o);
      }
      t.scene.add(root);
      root.updateMatrixWorld(true);
      const all = new THREE.Box3().setFromObject(root);
      t.centre = all.getCenter(new THREE.Vector3());
      const sz = all.getSize(new THREE.Vector3());
      t.r = Math.max(sz.x, sz.y, sz.z) || 1;
      t.recs = nodes.map((o) => {
        const box = new THREE.Box3().setFromObject(o);
        const s = box.getSize(new THREE.Vector3());
        o.userData._boxCentre = box.getCenter(new THREE.Vector3()).sub(o.getWorldPosition(new THREE.Vector3()));
        const u = o.userData as { k: number; name: string; group: string; hidden?: boolean; size?: number[]; thickness?: number };
        const child = !!o.parent && typeof o.parent.userData?.k === 'number';
        let label: CSS2DObject | null = null;
        const m = o as THREE.Mesh;
        if (m.isMesh && u.group !== 'hole') o.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 25), EDGE));
        if (!child && !NOT_BOARD.has(u.group)) {
          const div = document.createElement('div');
          div.className = 'canvas-label'; div.textContent = u.name;
          label = new CSS2DObject(div); label.position.copy(o.userData._boxCentre); label.visible = false;
          o.add(label);
        }
        return { obj: o, k: u.k, name: u.name, group: u.group, hidden: !!u.hidden, size: u.size ?? [s.x * 1000, s.y * 1000, s.z * 1000], thickness: u.thickness ?? 0, child,
          base: { p: o.position.clone(), q: o.quaternion.clone() }, flat: { p: o.position.clone(), q: o.quaternion.clone() }, label, dims: null };
      });
      layOut(t);
      t.model = root;
      const count = new Map<string, number>();
      for (const r of t.recs) count.set(r.group, (count.get(r.group) ?? 0) + 1);
      setGroups([...count].sort((a, b) => rank(a[0]) - rank(b[0])));
      onParts?.(t.recs.filter((r) => !r.child).map((r) => ({ k: r.k, name: r.name, group: r.group, ...sizesOf(r.size, r.thickness), hidden: r.hidden })));
      applyShown(t, state.current.off);
      place(t, posesFor(t, state.current.mode, state.current.amount));
      meshed(t, meshRef.current);
      marks(t);
      if (first) frame(t, state.current.view);
      setBig((b) => (b ? t.recs.find((r) => r.k === b.k && !r.child) ?? null : null));
      setLoading(false);
    }, undefined, () => { if (live) { setErr('No model for this setting.'); setLoading(false); } });
    return () => { live = false; };
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyShown = (t: Three, hide: Set<string>) => { for (const r of t.recs) r.obj.visible = !hide.has(r.group); marks(t); };
  const meshRef = useRef(mesh);
  meshRef.current = mesh;

  // assembled, taken apart or laid out: the parts move there
  useEffect(() => {
    const t = t3.current;
    if (!t || !t.recs.length) return;
    t.tween = { from: t.recs.map((r) => ({ p: r.obj.position.clone(), q: r.obj.quaternion.clone() })), to: posesFor(t, mode, amount), t0: performance.now() };
    marks(t);
  }, [mode, amount]); // eslint-disable-line react-hooks/exhaustive-deps
  // laid out, seen square on from above so every piece and its sizes read flat; back to 3D on leaving it, if it was 3D
  const was3d = useRef(false);
  useEffect(() => {
    if (mode === 'flat' && view === '3d') { was3d.current = true; setView('plan'); return; }
    if (mode !== 'flat' && was3d.current) { was3d.current = false; if (view === 'plan') { setView('3d'); return; } }
    const t = t3.current; if (t) frame(t, state.current.view);
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = t3.current;
    if (!t) return;
    t.orbit.enabled = view === '3d'; t.pan.enabled = view !== '3d';
    frame(t, view);
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = t3.current; if (t) applyShown(t, off); }, [off]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = t3.current; if (t) marks(t); }, [sizes]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = t3.current; if (t) meshed(t, mesh); }, [mesh]); // eslint-disable-line react-hooks/exhaustive-deps
  // a sheet that arrives after the part was picked
  useEffect(() => { if (picked) setSheet(sheets?.find((s) => s.k === picked.k) ?? null); }, [sheets]); // eslint-disable-line react-hooks/exhaustive-deps

  // pictures of it, for a review: each shot set at once, drawn, and the canvas put back as it was; and a part picked
  // or opened by its number, from a page's list of them
  if (api) api.current = {
    snap: async (shots, w = 960, h = 720) => {
      const t = t3.current;
      if (!t) return [];
      const keep = { w: t.w, h: t.h, poses: t.recs.map((r) => ({ p: r.obj.position.clone(), q: r.obj.quaternion.clone() })), view: state.current.view };
      t.tween = null;
      t.renderer.setSize(w, h, false); t.w = w; t.h = h;
      for (const r of t.recs) { if (r.label) r.label.visible = false; if (r.dims) r.dims.visible = false; r.obj.visible = true; }
      if (meshRef.current) meshed(t, false);
      const out: (Shot & { png: string })[] = [];
      for (const s of shots) {
        place(t, posesFor(t, s.mode, 0.5));
        for (const r of t.recs) if (r.group === 'hole') r.obj.visible = !!s.holes;
        state.current = { ...state.current, view: s.view, mode: s.mode };
        frame(t, s.view);
        t.renderer.render(t.scene, s.view === '3d' ? t.persp : t.ortho);
        out.push({ ...s, png: t.renderer.domElement.toDataURL('image/png') });
      }
      t.w = keep.w; t.h = keep.h; t.renderer.setSize(keep.w, keep.h);
      place(t, keep.poses);
      if (meshRef.current) meshed(t, true);
      state.current = { ...state.current, view: keep.view, mode, amount };
      applyShown(t, state.current.off);
      frame(t, keep.view);
      return out;
    },
    pick: (k) => {
      const t = t3.current;
      if (!t) return;
      const r = k == null ? null : t.recs.find((x) => x.k === k) ?? null;
      pick(t, r ? meshOf(r) : null);
    },
    open: (k) => {
      const t = t3.current;
      const r = t?.recs.find((x) => x.k === k && !x.child);
      if (t && r) { pick(t, meshOf(r)); setBig(r); }
    },
  };

  const flip = (g: string) => setOff((s) => { const n = new Set(s); if (n.has(g)) n.delete(g); else n.add(g); return n; });
  const p = picked;
  // the parts the large view steps through: the boards, in the order a cut list has them
  const boards = (t3.current?.recs ?? []).filter((r) => !r.child && !NOT_BOARD.has(r.group)).sort((a, b) => rank(a.group) - rank(b.group) || a.k - b.k);
  const go = (k: number) => { const t = t3.current, r = t?.recs.find((x) => x.k === k); if (t && r) { pick(t, meshOf(r)); setBig(r); } };
  return (
    <div className="canvas" data-testid="canvas">
      <div className="canvas-bar">
        <div className="seg">{VIEWS.map(([v, l]) => <button key={v} className={`tab ${view === v ? 'on' : ''}`} onClick={() => setView(v)} data-view={v}>{l}</button>)}</div>
        <div className="seg">{MODES.map(([m, l]) => <button key={m} className={`tab ${mode === m ? 'on' : ''}`} onClick={() => setMode(m)} data-mode={m}>{l}</button>)}</div>
        {mode === 'apart' && <input type="range" min={0.1} max={1.2} step={0.05} value={amount} onChange={(e) => setAmount(Number(e.target.value))} aria-label="How far apart" className="canvas-amount" />}
        <div className="seg">
          <button className={`tab ${sizes ? 'on' : ''}`} onClick={() => setSizes((x) => !x)} data-testid="canvas-sizes" title="Laid out: every board's length and width drawn on it, its thickness by its name. Taken apart: its name">Sizes</button>
          <button className={`tab ${mesh ? 'on' : ''}`} onClick={() => setMesh((x) => !x)} data-testid="canvas-mesh" title="The boards as outlines, so every edge and hole reads">Mesh</button>
          <button className={`tab ${holes ? 'on' : ''}`} onClick={() => setHoles((x) => !x)} data-testid="canvas-holes" title="Every drilled hole in its board, the boards see-through">Holes</button>
        </div>
        <button className="ghost sm" onClick={() => { const t = t3.current; if (t) frame(t, view); }}>Fit</button>
        {loading && <span className="small muted">drawing</span>}
      </div>
      <div className="canvas-stage" ref={host} style={{ height }}>
        {err && <div className="muted viewer-msg">{err}</div>}
        {p && (
          <div className="canvas-info" data-testid="canvas-picked">
            <b>{p.name}</b> <span className="muted">{GROUP[p.group] ?? p.group}</span>
            <div className="small">{(() => { const s = sizesOf(p.size, p.thickness); return `${s.length} x ${s.width} x ${s.thickness} mm`; })()}{p.hidden ? '; inside, behind its fronts' : ''}</div>
            <div className="row gap">
              {!NOT_BOARD.has(p.group) && <button className="ghost sm" onClick={() => setBig(p.child ? t3.current?.recs.find((r) => r.obj === p.obj.parent) ?? p : p)} data-testid="canvas-open">Large view</button>}
              {sheet && <button className="ghost sm" onClick={() => setSheet({ ...sheet })} data-testid="canvas-sheet-open">{sheet.ref}: {sheet.holes ?? 0} holes</button>}
            </div>
          </div>
        )}
      </div>
      <div className="canvas-groups">
        {groups.map(([g, n]) => <button key={g} className={`chip-toggle ${off.has(g) ? 'off' : ''}`} onClick={() => flip(g)} data-group={g} title={off.has(g) ? 'Show' : 'Hide'}>{GROUP[g] ?? g} <small>{n}</small></button>)}
        <span className="small muted">Click a part to pick it, double-click for its large view; drag to turn, scroll to zoom.</span>
      </div>
      {sheet?.svg && !big && <div className="canvas-sheet" data-testid="canvas-sheet"><div className="row gap"><b>{sheet.ref}</b><span className="small muted">{sheet.length} x {sheet.width} x {sheet.thickness} mm, {sheet.holes} holes</span><span className="grow" /><button className="ghost sm" onClick={() => setBig(p)}>Large view</button><button className="ghost sm" onClick={() => setSheet(null)}>Close</button></div><div className="drawing" dangerouslySetInnerHTML={{ __html: sheet.svg }} /></div>}
      {big && <PartView rec={big} sheet={sheets?.find((s) => s.k === big.k) ?? null} list={boards.length ? boards : [big]} onGo={go} onClose={() => setBig(null)} extra={extra} />}
    </div>
  );
}
