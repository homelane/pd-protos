// One model's sofa in every fabric, in 3D (PD, 9 Nov 2026: "Let me also see Haiku's work ... in the different fabric
// colours and options"): each fabric's model loaded in turn and drawn by one renderer from the same three-quarter view, as
// a picture, so twenty fabrics need one 3D view, not twenty.
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface Shot { key: string; src: string; label: string; sub?: string }

export default function Thumbs3D({ shots, size = 260 }: { shots: Shot[]; size?: number }) {
  const [pics, setPics] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    setPics({});
    const w = size * 2, h = Math.round(size * 1.5);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setSize(w, h, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd9d4cc, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(2, 3, 4); scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.8); fill.position.set(-3, 1.5, 2); scene.add(fill);
    const cam = new THREE.PerspectiveCamera(30, w / h, 0.01, 80);
    const loader = new GLTFLoader();
    (async () => {
      for (const s of shots) {
        if (!live) break;
        try {
          const g = await loader.loadAsync(s.src);
          if (!live) break;
          scene.add(g.scene);
          const box = new THREE.Box3().setFromObject(g.scene), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()), R = Math.max(sz.x, sz.y, sz.z);
          cam.position.copy(c).add(new THREE.Vector3(R * 0.75, R * 0.45, R * 1.35));
          cam.lookAt(c);
          renderer.render(scene, cam);
          const url = renderer.domElement.toDataURL('image/png');
          scene.remove(g.scene);
          setPics((p) => ({ ...p, [s.key]: url }));
        } catch { setPics((p) => ({ ...p, [s.key]: '' })); }
      }
    })();
    return () => { live = false; renderer.dispose(); };
  }, [shots.map((s) => s.src).join('|'), size]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="thumbs3d" data-testid="thumbs3d">
      {shots.map((s) => (
        <figure key={s.key} className="thumb3d">
          {pics[s.key] ? <img src={pics[s.key]} alt={s.label} /> : <div className="thumb3d-wait">{s.key in pics ? 'No model' : 'Drawing'}</div>}
          <figcaption><b>{s.label}</b>{s.sub && <small>{s.sub}</small>}</figcaption>
        </figure>
      ))}
    </div>
  );
}
