// A close-up of a unit's hardware in 3D: the hinges a door swings on, a drawer running out on its runners, the
// handles and knobs, the handleless channels in section, a glass front. The unit is built from its own geometry, as
// the preview and SpaceCraft build it; the hinges go where its drilling puts them (two to five a door, 100 mm from
// the ends, the cup 22.5 mm in from the hinge edge, the plate on the side or partition behind); the plain boxes the
// geometry draws for handles and profiles are swapped for the hardware (three/hardware.ts).

import { buildGeometry, drilling, toDraft, type GeometryIR, type Part } from '@sku/core';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { api, type Bundle } from '../lib/api';
import { makeColorFor, useMeta } from '../lib/meta';
import { barHandle, concealedHinge, golaProfile, knob, telescopicRunner } from './hardware';
import { partObject } from './Viewer3D';

export type Focus = 'hinge' | 'handle' | 'knob' | 'runner' | 'gola' | 'glass' | 'whole';
export const FOCUS_LABEL: Record<Focus, string> = {
  hinge: 'Hinge', handle: 'Handle', knob: 'Knob', runner: 'Drawer runner', gola: 'Handleless channel', glass: 'Glass front', whole: 'Whole unit',
};
/** the close-up an input is seen in */
export const FOCUS_OF_REF: Record<string, Focus> = {
  'hardware:hinge': 'hinge', 'hardware:drawer-runner': 'runner', 'hardware:handle': 'handle', 'hardware:handle-long': 'handle',
  'hardware:knob': 'knob', 'profile:gola-m': 'gola', 'profile:gola-c-m': 'gola', 'profile:alu-frame': 'glass', 'glass:glass': 'glass',
};

const M = 1 / 1000;
const v3 = (a: [number, number, number]) => new THREE.Vector3(a[0] * M, a[1] * M, a[2] * M);
const lo = (p: Part, i: number) => p.at[i] - p.size[i] / 2;
const hi = (p: Part, i: number) => p.at[i] + p.size[i] / 2;
const isHandle = (p: Part) => p.cut?.group === 'hardware' && /^bar handle/i.test(p.cut.name);
const isKnob = (p: Part) => p.cut?.group === 'hardware' && /knob/i.test(p.cut.name);
const isGola = (p: Part) => p.cut?.group === 'profile' && /handleless/i.test(p.cut.name);
const isDrawerFront = (p: Part) => p.cut?.group === 'front' && !p.cut.hinge && /drawer|facia/i.test(p.cut.name);

const bundles = new Map<string, Promise<Bundle>>();
const loadBundle = (skuId: string, versionId?: string) => {
  const k = `${skuId}@${versionId ?? ''}`;
  if (!bundles.has(k)) bundles.set(k, api.bundle(skuId, versionId).catch((e) => { bundles.delete(k); throw e; }));
  return bundles.get(k)!;
};

/** which close-ups a unit has */
export function focusesOf(ir: GeometryIR): Focus[] {
  const out: Focus[] = [];
  let hinged = false;
  try { hinged = drilling(ir).hinge_marks.length > 0; } catch { /* no boards to drill */ }
  if (hinged) out.push('hinge');
  if (ir.parts.some(isDrawerFront) && ir.parts.some((p) => p.cut?.group === 'drawer')) out.push('runner');
  if (ir.parts.some(isHandle)) out.push('handle');
  if (ir.parts.some(isKnob)) out.push('knob');
  if (ir.parts.some(isGola)) out.push('gola');
  if (ir.parts.some((p) => p.finish === 'glass' && !p.context)) out.push('glass');
  return [...out, 'whole'];
}

interface Shot { target: THREE.Vector3; from: THREE.Vector3 }
interface Built { root: THREE.Group; setOpen: (t: number) => void; shot: (f: Focus) => Shot | null; focuses: Focus[]; notes: Partial<Record<Focus, string>> }

/** The unit with its doors on their hinges and drawers on their runners. */
function assemble(ir: GeometryIR, colorFor: (p: Part) => string): Built {
  const root = new THREE.Group();
  const edge = new THREE.LineBasicMaterial({ color: 0x1f2a44, transparent: true, opacity: 0.18 });
  const parts = ir.parts.filter((p) => !p.context && (!p.hidden || p.cut?.group === 'drawer'));
  let dr: ReturnType<typeof drilling> | null = null;
  try { dr = drilling(ir); } catch { dr = null; }
  const owner = new Map<Part, THREE.Group>();
  const notes: Built['notes'] = {};

  // ---- doors: each leaf a group turning about its hinge edge, at the back of the door
  const doors: { g: THREE.Group; sign: number; hinges: ReturnType<typeof concealedHinge>[]; cups: THREE.Group[] }[] = [];
  for (const d of dr?.doors ?? []) {
    const left = d.edge === 'left';
    const hp = parts.find((p) => p.cut?.hinge === d.edge && hi(p, 0) > d.x0 && lo(p, 0) < d.x1 && hi(p, 1) > d.y0 && lo(p, 1) < d.y1);
    if (!hp) continue;
    const key = hp.of ?? hp.cut!.name;
    const members = parts.filter((p) => (p.of === key || p === hp) && p.at[0] >= d.x0 - 5 && p.at[0] <= d.x1 + 5 && p.at[1] >= d.y0 - 5 && p.at[1] <= d.y1 + 5);
    const zBack = lo(hp, 2);
    const pivot = v3([left ? d.x0 : d.x1, (d.y0 + d.y1) / 2, zBack]);
    const g = new THREE.Group(); g.position.copy(pivot); root.add(g);
    for (const p of members) owner.set(p, g);
    const hinges: ReturnType<typeof concealedHinge>[] = [], cups: THREE.Group[] = [];
    for (const mk of (dr?.hinge_marks ?? []).filter((h) => h.door === d.ref)) {
      const side = left ? 1 : -1;
      const h = concealedHinge(side as 1 | -1);
      h.cup.position.copy(v3(mk.at).sub(pivot)); g.add(h.cup);
      // the plate: on the face of the side or partition behind the hinge edge
      const panel = parts.find((p) => p.cut?.group === 'carcass' && p.size[0] <= 25 && p.size[1] > 200 && lo(p, 1) <= mk.at[1] && hi(p, 1) >= mk.at[1]
        && Math.abs(p.at[0] - mk.at[0]) < 45 && hi(p, 2) > zBack - 60);
      const faceX = panel ? (panel.at[0] < mk.at[0] ? hi(panel, 0) : lo(panel, 0)) : (left ? d.x0 - 1 + 18 : d.x1 + 1 - 18);
      h.plate.position.copy(v3([faceX, mk.at[1], zBack - 46])); root.add(h.plate);
      root.add(h.arm);
      hinges.push(h); cups.push(h.cup);
    }
    doors.push({ g, sign: left ? -1 : 1, hinges, cups });
  }
  if (dr?.notes.some((n) => /aluminium-frame/.test(n))) notes.hinge = 'Aluminium-frame doors: the hinge cups come machined in the profile.';

  // ---- drawers: the front, its handles and its box slide out on two runners
  const drawers: { g: THREE.Group; travel: number; front: number; top: number; runners: { r: ReturnType<typeof telescopicRunner>; left: boolean }[] }[] = [];
  for (const f of parts.filter(isDrawerFront)) {
    const box = parts.filter((p) => p.cut?.group === 'drawer' && p.at[1] >= lo(f, 1) - 80 && p.at[1] <= hi(f, 1) && p.at[0] >= lo(f, 0) && p.at[0] <= hi(f, 0));
    const handles = parts.filter((p) => p.of && p.of === f.of && p !== f);
    const g = new THREE.Group(); root.add(g);
    for (const p of [f, ...box, ...handles]) owner.set(p, g);
    const sides = box.filter((p) => /side/i.test(p.cut!.name));
    const depth = sides.length ? sides[0].size[2] : 450;
    const runners: { r: ReturnType<typeof telescopicRunner>; left: boolean }[] = [];
    for (const sd of sides) {
      const isLeft = sd.at[0] < 0;
      const carcass = parts.find((p) => p.cut?.group === 'carcass' && p.size[0] <= 25 && p.size[1] > 200 && lo(p, 1) <= sd.at[1] && hi(p, 1) >= sd.at[1]
        && (isLeft ? p.at[0] < sd.at[0] : p.at[0] > sd.at[0]) && Math.abs(p.at[0] - sd.at[0]) < 60);
      const faceX = carcass ? (isLeft ? hi(carcass, 0) : lo(carcass, 0)) : sd.at[0] + (isLeft ? -19 : 19);
      const len = depth >= 500 ? 500 : depth >= 450 ? 450 : 400;
      const r = telescopicRunner(len, isLeft ? 1 : -1);
      r.group.position.copy(v3([faceX, lo(sd, 1) + 12, lo(sd, 2) + 2]));
      root.add(r.group); runners.push({ r, left: isLeft });
    }
    if (box.length) drawers.push({ g, travel: depth * 0.8 * M, front: hi(f, 2) * M, top: hi(f, 1) * M, runners });
  }

  // ---- every part, in the group of what it moves with, the hardware drawn as hardware
  for (const p of parts) {
    const parent = owner.get(p) ?? root;
    const local = (w: THREE.Vector3) => (parent === root ? w : w.sub(parent.position));
    let obj: THREE.Object3D;
    if (isHandle(p)) {
      const vertical = p.size[1] > p.size[0], len = Math.max(p.size[0], p.size[1]);
      obj = barHandle(len, Math.round(p.size[2]));
      if (!vertical) obj.rotation.z = Math.PI / 2;
      obj.position.copy(local(v3([p.at[0], p.at[1], lo(p, 2)])));
    } else if (isKnob(p)) {
      obj = knob(); obj.position.copy(local(v3([p.at[0], p.at[1], lo(p, 2)])));
    } else if (isGola(p)) {
      obj = golaProfile(/mid|\(C\)/i.test(p.cut!.name) ? 'C' : 'L', p.size[0], p.size[1], p.size[2], colorFor(p));
      obj.position.copy(local(v3([lo(p, 0), lo(p, 1), lo(p, 2)])));
    } else {
      obj = partObject(p, colorFor, edge);
      obj.position.copy(local(v3(p.at)));
    }
    parent.add(obj);
  }

  const setOpen = (t: number) => {
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    for (const d of doors) d.g.rotation.y = d.sign * ease * THREE.MathUtils.degToRad(100);
    for (const d of drawers) { d.g.position.z = ease * d.travel; for (const x of d.runners) x.r.open(ease * d.travel); }
    root.updateMatrixWorld(true);
    for (const d of doors) for (const h of d.hinges) h.setArm();
  };
  setOpen(0);

  const world = (o: THREE.Object3D) => { root.updateMatrixWorld(true); return new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()); };
  const unitBox = new THREE.Box3().setFromObject(root);
  const shot = (f: Focus): Shot | null => {
    if (f === 'hinge' && doors.some((d) => d.cups.length)) {
      const d = doors.find((x) => x.cups.length)!, cup = d.cups.reduce((a, b) => (a.position.y <= b.position.y ? a : b));
      const t = world(cup), side = d.sign < 0 ? 1 : -1;
      return { target: t, from: t.clone().add(new THREE.Vector3(side * 0.2, 0.1, 0.27)) };
    }
    if (f === 'runner' && drawers.some((d) => d.runners.length)) {
      // the top drawer pulled out, seen from outside the cabinet's side: its runner reaching out of the carcass
      const d = drawers.filter((x) => x.runners.length).reduce((a, b) => (a.top >= b.top ? a : b));
      const x = d.runners.find((r) => r.left) ?? d.runners[0], out = x.left ? -1 : 1, p = x.r.group.position;
      const t = new THREE.Vector3(p.x, p.y + 0.024, d.front + d.travel * 0.45);
      return { target: t, from: t.clone().add(new THREE.Vector3(out * 0.47, 0.09, 0.5)) };
    }
    if (f === 'handle' || f === 'knob') {
      const p = parts.filter(f === 'handle' ? isHandle : isKnob).sort((a, b) => Math.abs(a.at[1] - 1100) - Math.abs(b.at[1] - 1100))[0];
      if (!p) return null;
      const t = v3([p.at[0], p.at[1], hi(p, 2)]);   // seen with its door shut
      return { target: t, from: t.clone().add(new THREE.Vector3(0.12, 0.06, 0.32)) };
    }
    if (f === 'gola') {
      const p = parts.find(isGola); if (!p) return null;
      // the finger pull over the doors, from the front and a little below, near one end
      const t = v3([hi(p, 0) - 140, p.at[1] - 8, hi(p, 2)]);
      return { target: t, from: t.clone().add(new THREE.Vector3(0.14, -0.05, 0.36)) };
    }
    if (f === 'glass') {
      const p = parts.find((x) => x.finish === 'glass' && !x.context); if (!p) return null;
      const t = v3(p.at);
      return { target: t, from: t.clone().add(new THREE.Vector3(0.35, 0.12, 1.15)) };
    }
    if (f === 'whole') {
      const c = unitBox.getCenter(new THREE.Vector3()), s = unitBox.getSize(new THREE.Vector3()), r = Math.max(s.x, s.y, s.z) * 2.6;
      return { target: c, from: new THREE.Vector3(c.x + r * 0.45, c.y + r * 0.3, unitBox.max.z + r * 0.8) };
    }
    return null;
  };
  return { root, setOpen, shot, focuses: focusesOf(ir), notes };
}

interface Props {
  skuId: string; versionId?: string;
  focus: Focus;
  /** height in px */
  height?: number;
  /** a line under the part's name: its rate, how many on this unit */
  caption?: string;
  /** offer the unit's other close-ups as chips */
  onFocus?: (f: Focus) => void;
}

export function CloseUp({ skuId, versionId, focus, height = 340, caption, onFocus }: Props) {
  const meta = useMeta();
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<string | null>('Loading the unit');
  const [focuses, setFocuses] = useState<Focus[]>([]);
  const [open, setOpenState] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const api3 = useRef<{ animate: (to: boolean) => void; frame: (f: Focus) => void } | null>(null);

  useEffect(() => {
    const el = host.current!;
    let disposed = false, raf = 0;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.6;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d2c8, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(1.5, 3, 2.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0003;
    const fill = new THREE.PointLight(0xfff4e6, 0.6, 3); // a lamp near the part, so the inside of a cabinet isn't black
    scene.add(key, key.target, fill);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.14 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const camera = new THREE.PerspectiveCamera(32, 1, 0.005, 60);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    const render = () => renderer.render(scene, camera);
    controls.addEventListener('change', render);
    const resize = () => { const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); render(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    let built: Built | null = null, t = 0;
    const frame = (f: Focus) => {
      if (!built) return;
      const s = built.shot(f) ?? built.shot('whole')!;
      // move the camera there over a moment
      const fromP = camera.position.clone(), fromT = controls.target.clone(), t0 = performance.now(), first = fromP.lengthSq() === 0;
      fill.position.copy(s.from.clone().lerp(s.target, 0.4)).add(new THREE.Vector3(0, 0.15, 0));
      key.target.position.copy(s.target);
      const step = () => {
        const k = first ? 1 : Math.min(1, (performance.now() - t0) / 700), e = 1 - Math.pow(1 - k, 3);
        camera.position.lerpVectors(fromP, s.from, e); controls.target.lerpVectors(fromT, s.target, e); controls.update(); render();
        if (k < 1 && !disposed) requestAnimationFrame(step);
      };
      step();
    };
    const animate = (to: boolean) => {
      cancelAnimationFrame(raf);
      const start = t, t0 = performance.now(), dur = 1300 * Math.abs((to ? 1 : 0) - start);
      const step = () => {
        const k = dur ? Math.min(1, (performance.now() - t0) / dur) : 1;
        t = start + ((to ? 1 : 0) - start) * k;
        built?.setOpen(t); render();
        if (k < 1 && !disposed) raf = requestAnimationFrame(step);
      };
      step(); setOpenState(to);
    };
    api3.current = { animate, frame };
    (window as unknown as { __closeup?: unknown }).__closeup = { scene, camera, controls, get built() { return built; } };   // for looking into it from the console

    (async () => {
      try {
        const b = await loadBundle(skuId, versionId);
        if (disposed) return;
        const d = toDraft(b.sku, b.version);
        const ir = buildGeometry(d.body, {});
        if (!ir) { setStatus('No model to look at'); return; }
        const defaults = Object.fromEntries(d.body.slots.map((s) => [s.slot_key, s.default_shade_code]));
        built = assemble(ir, makeColorFor(meta, defaults));
        scene.add(built.root);
        const box = new THREE.Box3().setFromObject(built.root), c = box.getCenter(new THREE.Vector3());
        const sc = key.shadow.camera as THREE.OrthographicCamera, span = Math.max(box.getSize(new THREE.Vector3()).length(), 1.5);
        sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 0.1; sc.far = 20; sc.updateProjectionMatrix();
        key.position.set(c.x + 1.6, box.max.y + 2.4, c.z + 2.6);
        setFocuses(built.focuses);
        setStatus(null);
        camera.position.set(0, 0, 0);
        frame(focus);
        setNote(built.notes[focus] ?? null);
        if (focus === 'hinge' || focus === 'runner') setTimeout(() => { if (!disposed) animate(true); }, 450);
      } catch (e) { if (!disposed) setStatus((e as Error).message); }
    })();

    return () => {
      disposed = true; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose?.(); });
      pmrem.dispose(); renderer.dispose(); el.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skuId, versionId]);

  // a new focus on the same unit: move the camera, open what it needs
  useEffect(() => {
    if (!api3.current || status) return;
    api3.current.frame(focus);
    const moving = focus === 'hinge' || focus === 'runner';
    if (moving !== open) api3.current.animate(moving);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);

  const movable = focuses.includes('hinge') || focuses.includes('runner');
  return (
    <div className="cu" style={{ height }}>
      <div ref={host} className="cu-stage" />
      <div className="cu-top">
        <b>{FOCUS_LABEL[focus]}</b>{caption && <span>{caption}</span>}{note && <span>{note}</span>}
      </div>
      {status && <div className="cu-status">{status}</div>}
      <div className="cu-bar">
        {onFocus && focuses.length > 1 && focuses.map((f) => <button key={f} className={`cu-chip ${f === focus ? 'on' : ''}`} onClick={() => onFocus(f)}>{FOCUS_LABEL[f]}</button>)}
        <span className="cu-spacer" />
        {movable && <button className="cu-chip" onClick={() => api3.current?.animate(!open)}>{open ? 'Close it' : 'Open it'}</button>}
        <button className="cu-chip" onClick={() => api3.current?.frame(focus)}>Back to the {FOCUS_LABEL[focus].toLowerCase()}</button>
      </div>
    </div>
  );
}
