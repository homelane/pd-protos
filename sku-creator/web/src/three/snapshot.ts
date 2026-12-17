// One offscreen renderer that draws a model to a picture, front-on and a little from the side, so a
// handle, a missing top or a front out of place shows. The Model check draws every live SKU with it.

import type { GeometryIR, Part } from '@sku/core';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildParts } from './Viewer3D';

let stage: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; content: THREE.Group; sun: THREE.DirectionalLight } | null = null;

function setup() {
  if (stage) return stage;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d2c8, 0.5));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.14 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const content = new THREE.Group();
  scene.add(content);
  return (stage = { renderer, scene, camera: new THREE.PerspectiveCamera(30, 1, 0.01, 200), content, sun });
}

export function snapshot(ir: GeometryIR, colorFor: (p: Part) => string, w = 360, h = 300): string {
  const s = setup();
  s.renderer.setSize(w, h, false);
  s.camera.aspect = w / h;
  const { own, context } = buildParts(ir, colorFor);
  s.content.add(own, context);
  const box = new THREE.Box3().setFromObject(own);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const r = Math.max(size.x, size.y, size.z * 0.6, 0.2), d = r * 2.6;
  s.camera.position.set(c.x + d * 0.32, c.y + d * 0.2, box.max.z + d * 0.92);
  s.camera.near = r / 100; s.camera.far = r * 40 + 10;
  s.camera.lookAt(c);
  s.camera.updateProjectionMatrix();
  const span = Math.max(r * 1.5, 1.5), sc = s.sun.shadow.camera;
  sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 0.1; sc.far = 30; sc.updateProjectionMatrix();
  s.sun.position.set(c.x + 2.5, Math.max(4, box.max.y + 3), c.z + 3.5);
  s.sun.target.position.copy(c);
  s.renderer.render(s.scene, s.camera);
  const url = s.renderer.domElement.toDataURL('image/png');
  for (const g of [own, context]) {
    s.content.remove(g);
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mat = (m as { material?: THREE.Material | THREE.Material[] }).material;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
    });
  }
  return url;
}

// Pictures drawn one at a time, in the order asked for, and kept: a page of cards asks for many at once
const done = new Map<string, string>();
const queue: { key: string; draw: () => string | null; set: (url: string) => void }[] = [];
let busy = false;
export function snapshotLater(key: string, draw: () => string | null, set: (url: string) => void) {
  const hit = done.get(key);
  if (hit) { set(hit); return () => undefined; }
  const job = { key, draw, set };
  queue.push(job);
  if (!busy) pump();
  return () => { const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1); };
}
function pump() {
  const job = queue.shift();
  if (!job) { busy = false; return; }
  busy = true;
  try { const url = done.get(job.key) ?? job.draw(); if (url) { done.set(job.key, url); job.set(url); } } catch { /* no picture */ }
  setTimeout(pump, 0);
}
