// An item's model in 3D, as the server builds it from the item's own geometry, with a shade on its fronts. The look
// (colour, roughness, metalness, texture) goes on the parts drawn in the shade's colour, so it can be tried before it is
// saved; the model is loaded once and only the look is applied again.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

export interface Look { hex?: string | null; roughness?: number | null; metalness?: number | null; texture?: string | null; surface?: string | null }

/** How glossy a surface the sheet names reads, when the look sets no roughness of its own. */
export function roughnessOf(l: Look): number {
  if (l.roughness != null) return l.roughness;
  const s = (l.surface ?? '').toLowerCase();
  if (/mirror/.test(s)) return 0.05;
  if (/ultra gloss|high gloss|hi gloss|gloss|glass|acrylux/.test(s)) return 0.15;
  if (/metallic|brushed/.test(s)) return 0.35;
  if (/suede|matt|matte|linen|texture|anti-finger|soft touch|feature/.test(s)) return 0.8;
  return 0.6;
}
const near = (a: THREE.Color, b: THREE.Color) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b) < 0.02;
/** A board's model has no texture coordinates: each face takes the texture laid flat on it, about one swatch every
 *  60 cm, so a wood or a marble reads at its own scale. */
function boxUv(geo: THREE.BufferGeometry, perMetre = 1 / 0.6) {
  if (geo.getAttribute('uv')) return;
  if (!geo.getAttribute('normal')) geo.computeVertexNormals();
  const p = geo.getAttribute('position'), n = geo.getAttribute('normal'), uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const [u, v] = ax >= ay && ax >= az ? [p.getZ(i), p.getY(i)] : ay >= az ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)];
    uv[2 * i] = u * perMetre; uv[2 * i + 1] = v * perMetre;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** `match`: the colour the model's fronts were drawn in; `look`: what to show on them. */
export function Viewer({ src, match, look, height = 320 }: { src: string; match?: string | null; look?: Look | null; height?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const fronts = useRef<{ mesh: THREE.Mesh; base: THREE.MeshStandardMaterial }[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [ready, setReady] = useState(0);
  useEffect(() => {
    const el = host.current!;
    const w = el.clientWidth || 480;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.setSize(w, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d4cc, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 3, 4); scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.8); fill.position.set(-3, 1.5, 2); scene.add(fill);
    const camera = new THREE.PerspectiveCamera(35, w / height, 0.01, 50);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    let frame = 0, live = true;
    const loop = () => { if (!live) return; controls.update(); renderer.render(scene, camera); frame = requestAnimationFrame(loop); };
    setErr(null);
    new GLTFLoader().load(src, (g) => {
      if (!live) return;
      const root = g.scene;
      const want = match ? new THREE.Color(match) : null;
      fronts.current = [];
      root.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
        if (want && m && 'color' in m && near(m.color, want)) fronts.current.push({ mesh: o as THREE.Mesh, base: m });
      });
      scene.add(root);
      const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const r = Math.max(size.x, size.y, size.z);
      camera.position.set(mid.x + r * 0.9, mid.y + r * 0.45, mid.z + r * 1.6);
      controls.target.copy(mid);
      loop();
      setReady((n) => n + 1);
    }, undefined, () => setErr('No model for this item.'));
    return () => { live = false; cancelAnimationFrame(frame); controls.dispose(); renderer.dispose(); el.removeChild(renderer.domElement); };
  }, [src, match, height]);
  // the look, applied again whenever it changes
  useEffect(() => {
    if (!look) return;
    const tex = look.texture ? new THREE.TextureLoader().load(`/media/${look.texture}`) : null;
    if (tex) { tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; }
    for (const f of fronts.current) {
      const n = f.base.clone();
      n.roughness = roughnessOf(look);
      n.metalness = look.metalness ?? (/metallic|brushed|mirror/i.test(look.surface ?? '') ? 0.6 : 0);
      if (tex) { boxUv(f.mesh.geometry); n.map = tex; n.color.set(0xffffff); } else if (look.hex) n.color.set(look.hex);
      f.mesh.material = n;
    }
  }, [ready, look?.hex, look?.roughness, look?.metalness, look?.texture, look?.surface]);
  return <div className="viewer" ref={host} style={{ height }} data-testid="viewer">{err && <div className="muted viewer-msg">{err}</div>}</div>;
}
