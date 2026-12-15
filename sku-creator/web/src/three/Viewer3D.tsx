// Live 3D preview of a SKU. Builds meshes from the same Geometry IR the 2D
// drawings use, or shows the uploaded GLB normalised to the SKU's origin
// (centred on x, floor at y=0, back face at z=0). Renders on demand.

import { FABRIC_LOOK, fabricNormalMap, partMesh, type FabricKind, type GeometryIR, type Part } from '@sku/core';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface ViewerHandle { capture(): string | null; fit(): void }

/** every captured thumbnail's size in CSS pixels (the cards' 6:5 shape, as the live cards draw library modules) */
const THUMB = { w: 480, h: 400 };

export interface ModelRef { url: string; uniform_scale: number; rot_y_deg: number }

interface Props {
  ir: GeometryIR | null;
  colorFor: (p: Part) => string;
  model?: ModelRef | null;
  /** refit the camera whenever this changes */
  fitKey: string;
  onStatus?: (s: string | null) => void;
}

const ROUGH: Record<string, number> = { gloss: 0.18, glass: 0.05, metal: 0.32, fabric: 0.95, satin: 0.5, matte: 0.8, emissive: 0.6 };
const gltfCache = new Map<string, Promise<THREE.Group>>();

function loadGltf(url: string): Promise<THREE.Group> {
  if (!gltfCache.has(url)) gltfCache.set(url, new GLTFLoader().loadAsync(url).then((g) => g.scene));
  return gltfCache.get(url)!;
}

function disposeTree(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
    const mat = (m as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
  });
}

/**
 * Float glass: lets through what is behind it (shelves inside the cabinet), reflects
 * the room, and picks up the faint green of its iron content at the edges.
 * A part's opacity below 1 reads as tinted or smoked glass.
 */
function glassMaterial(p: Part, tint: THREE.Color): THREE.MeshPhysicalMaterial {
  const thick = Math.min(...p.size) / 1000;
  const smoked = (p.opacity ?? 1) < 1;
  return new THREE.MeshPhysicalMaterial({
    color: tint.clone().lerp(new THREE.Color('#ffffff'), smoked ? 0.1 : 0.55),
    metalness: 0, roughness: 0.03, transmission: smoked ? 0.75 : 1, thickness: Math.max(thick, 0.004), ior: 1.52,
    attenuationColor: new THREE.Color('#7fbfa8'), attenuationDistance: 0.05,
    specularIntensity: 1, envMapIntensity: 2.2, side: THREE.DoubleSide,
  });
}

/** Upholstery and wood: the shade's colour with the fabric's weave, pile or grain, or the wood's grain, at true scale (UVs are in metres). */
const fabricMaps = new Map<FabricKind, THREE.DataTexture>();
/**
 * Wood laminates as they look: a front in a wood shade that has HomeLane's own finish image (the Core Finish Sheet's)
 * shows that image, at about the size of a sample, the grain running up the door. Set from the shade board when the
 * app loads (by the shade's colour, which is what a part's colour comes from); one in a wood shade without an image
 * keeps its flat colour. A viewer redraws when an image arrives (it renders on demand).
 */
const WOOD_IMAGES = new Map<string, string>(), woodTex = new Map<string, THREE.Texture>(), redraws = new Set<() => void>();
const SAMPLE_M: [number, number] = [0.5, 0.72];
export function setWoodImages(list: { hex: string | null | undefined; url: string | null | undefined }[]) {
  WOOD_IMAGES.clear();
  for (const x of list) if (x.hex && x.url) WOOD_IMAGES.set(x.hex.toLowerCase(), x.url);
}
function woodImage(hex: string): THREE.Texture | null {
  const url = WOOD_IMAGES.get(hex.toLowerCase());
  if (!url) return null;
  let t = woodTex.get(url);
  if (!t) {
    t = new THREE.TextureLoader().load(url, () => redraws.forEach((f) => f()));
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / SAMPLE_M[0], 1 / SAMPLE_M[1]);
    t.anisotropy = 4;
    woodTex.set(url, t);
  }
  return t;
}
function fabricMaterial(kind: FabricKind, color: THREE.Color): THREE.MeshPhysicalMaterial {
  const look = FABRIC_LOOK[kind];
  let map = fabricMaps.get(kind);
  if (!map) {
    map = new THREE.DataTexture(fabricNormalMap(kind), look.px, look.px, THREE.RGBAFormat);
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1 / look.tile_m, 1 / look.tile_m);
    map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.needsUpdate = true;
    fabricMaps.set(kind, map);
  }
  return new THREE.MeshPhysicalMaterial({
    color, roughness: look.roughness, metalness: 0, normalMap: map, normalScale: new THREE.Vector2(look.normalScale, look.normalScale),
    sheen: look.sheen, sheenRoughness: look.sheenRoughness, sheenColor: color.clone().lerp(new THREE.Color('#ffffff'), 0.35),
    clearcoat: look.clearcoat, clearcoatRoughness: 0.4,
  });
}

export function buildParts(ir: GeometryIR, colorFor: (p: Part) => string): { own: THREE.Group; context: THREE.Group } {
  const own = new THREE.Group();
  const context = new THREE.Group();
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x1f2a44, transparent: true, opacity: 0.45 });
  for (const p of ir.parts) {
    if (p.hidden) continue;
    (p.context ? context : own).add(partObject(p, colorFor, edgeMat));
  }
  return { own, context };
}

/** One part as a mesh at its place: the shape, the finish (glass, fabric, gloss, metal) and its edges. `edgeMat` null: no edge lines. */
export function partObject(p: Part, colorFor: (p: Part) => string, edgeMat: THREE.LineBasicMaterial | null): THREE.Mesh {
  {
    // every shape comes from the one mesh builder the GLB export uses, so the view and SpaceCraft agree
    const m = partMesh(p);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(m.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(m.uv, 2));
    geo.setIndex(m.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(m.idx, 1) : new THREE.Uint16BufferAttribute(m.idx, 1));
    const color = new THREE.Color(colorFor(p));
    const opacity = p.context ? 0.16 : p.opacity ?? 1;
    const glass = p.finish === 'glass' && !p.context;
    const wood = !p.fabric && p.slot && !p.context && !glass && p.finish !== 'metal' ? woodImage(colorFor(p)) : null;
    const mat = glass ? glassMaterial(p, color) : wood ? new THREE.MeshStandardMaterial({ map: wood, roughness: 0.55, metalness: 0 })
      : p.fabric && !p.context ? fabricMaterial(p.fabric, color)
      : p.finish === 'gloss' && !p.context
      // lacquered glass and high-gloss faces: a clear coat that reflects the room
      ? new THREE.MeshPhysicalMaterial({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.4 })
      : new THREE.MeshStandardMaterial({
        color, roughness: ROUGH[p.finish ?? 'satin'] ?? 0.6, metalness: p.finish === 'metal' ? 0.75 : 0,
        transparent: opacity < 1, opacity, side: p.context ? THREE.DoubleSide : THREE.FrontSide, depthWrite: !p.context,
      });
    if (p.finish === 'emissive' && mat instanceof THREE.MeshStandardMaterial) { mat.emissive = color; mat.emissiveIntensity = 1.4; }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(p.at[0] / 1000, p.at[1] / 1000, p.at[2] / 1000);
    mesh.castShadow = !p.context && !glass && p.finish !== 'emissive' && opacity > 0.6;
    mesh.receiveShadow = true;
    const hard = p.shape === 'box' || p.shape === 'cylinder' || p.shape === 'sphere' || (p.shape === 'extrude' && !p.bevel);
    if (edgeMat && hard && !p.context && p.finish !== 'emissive' && p.finish !== 'glass' && !p.radius && p.finish !== 'fabric' && !p.fabric) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat);
      mesh.add(edges);
    }
    return mesh;
  }
}

export const Viewer3D = forwardRef<ViewerHandle, Props>(function Viewer3D({ ir, colorFor, model, fitKey, onStatus }, ref) {
  const host = useRef<HTMLDivElement>(null);
  const three = useRef<{
    renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls;
    content: THREE.Group; sun: THREE.DirectionalLight; ground: THREE.Mesh; render: () => void; rcp: boolean; fitted: string;
  } | null>(null);

  // one-time setup
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.55;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d2c8, 0.5));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(2.5, 4, 3.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    scene.add(sun, sun.target);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.16 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const content = new THREE.Group();
    scene.add(content);

    const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 200);
    camera.position.set(2, 1.6, 3);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    const render = () => renderer.render(scene, camera);
    controls.addEventListener('change', render);

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    three.current = { renderer, scene, camera, controls, content, sun, ground, render, rcp: false, fitted: '' };
    redraws.add(render);
    resize();
    return () => {
      redraws.delete(render);
      ro.disconnect();
      controls.dispose();
      disposeTree(scene);
      pmrem.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      three.current = null;
    };
  }, []);

  const fit = () => {
    const t = three.current;
    if (!t) return;
    const box = new THREE.Box3().setFromObject(t.content.getObjectByName('own') ?? t.content);
    if (box.isEmpty()) return;
    const size = box.getSize(new THREE.Vector3());
    const c = box.getCenter(new THREE.Vector3());
    const r = Math.max(size.x, size.y, size.z, 0.2);
    if (t.rcp) {
      // stand in the room and look up at the ceiling
      t.camera.position.set(c.x + size.x * 0.12, 1.3, box.max.z + Math.max(1.6, size.z * 0.35));
      t.controls.target.set(c.x, box.min.y, c.z);
    } else {
      const d = r * 2.1;
      t.camera.position.set(c.x + d * 0.55, c.y + d * 0.42, box.max.z + d * 0.85);
      t.controls.target.copy(c);
    }
    t.camera.near = Math.max(0.005, r / 200);
    t.camera.far = r * 60 + 20;
    t.camera.updateProjectionMatrix();
    const s = t.sun.shadow.camera;
    const span = Math.max(r * 1.5, 1.5);
    s.left = -span; s.right = span; s.top = span; s.bottom = -span; s.near = 0.1; s.far = 30;
    s.updateProjectionMatrix();
    t.sun.position.set(c.x + 2.5, Math.max(4, box.max.y + 3), c.z + 3.5);
    t.sun.target.position.copy(c);
    t.controls.update();
    t.render();
  };

  useImperativeHandle(ref, () => ({
    // a thumbnail is always rendered at one size and shape, with the camera matched to it, so it never comes out
    // squashed when the panel is hidden or not laid out yet (the canvas then sits at its 300 x 150 default)
    capture: () => {
      const t = three.current; if (!t) return null;
      const { renderer, camera } = t, was = renderer.getSize(new THREE.Vector2()), aspect = camera.aspect;
      renderer.setSize(THUMB.w, THUMB.h, false);
      camera.aspect = THUMB.w / THUMB.h; camera.updateProjectionMatrix();
      t.render();
      const url = renderer.domElement.toDataURL('image/png');
      renderer.setSize(was.x, was.y, false);
      camera.aspect = aspect; camera.updateProjectionMatrix();
      t.render();
      return url;
    },
    fit,
  }));

  // rebuild content when geometry, colours or model change
  useEffect(() => {
    const t = three.current;
    if (!t) return;
    let cancelled = false;
    const swap = (own: THREE.Object3D, context?: THREE.Object3D) => {
      for (const c of [...t.content.children]) { t.content.remove(c); disposeTree(c); }
      own.name = 'own';
      t.content.add(own);
      if (context) t.content.add(context);
      t.rcp = ir?.planStyle === 'rcp' && !model;
      t.ground.visible = !t.rcp;
      if (t.fitted !== fitKey) { t.fitted = fitKey; fit(); } else t.render();
    };
    if (model) {
      onStatus?.('Loading model');
      loadGltf(model.url).then((scene) => {
        if (cancelled) return;
        const obj = scene.clone(true);
        obj.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
        const wrap = new THREE.Group();
        obj.rotation.y = THREE.MathUtils.degToRad(model.rot_y_deg || 0);
        obj.scale.setScalar(model.uniform_scale || 1);
        wrap.add(obj);
        const box = new THREE.Box3().setFromObject(wrap);
        const c = box.getCenter(new THREE.Vector3());
        obj.position.set(-c.x, -box.min.y, -box.min.z);
        swap(wrap);
        onStatus?.(null);
      }).catch(() => { if (!cancelled) onStatus?.('Could not load the model'); });
    } else if (ir) {
      const { own, context } = buildParts(ir, colorFor);
      swap(own, context);
      onStatus?.(null);
    } else {
      swap(new THREE.Group());
      onStatus?.('Pick a generator or upload a model to see it here');
    }
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ir, colorFor, model?.url, model?.uniform_scale, model?.rot_y_deg, fitKey]);

  return <div ref={host} style={{ width: '100%', height: '100%' }} />;
});
