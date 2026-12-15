// The 3D dollhouse viewer inside the assistant. three.js loads only here, when a 3D card
// is shown, and renders only when the view moves (no animation loop, so no battery drain).
import { useEffect, useRef, useState } from 'react';
import type { PlanGeometry } from '../../lib/dollhouse';

type Api = { reset: () => void; top: () => void };

// Only the newest 3D view stays live: browsers allow a handful of 3D canvases per page.
let pauseActive: (() => void) | null = null;

export default function Dollhouse({ planId }: { planId: string }) {
  const box = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'paused'>('loading');
  const [full, setFull] = useState(false);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (state === 'paused') return;
    let stop = () => {};
    let dead = false;
    const pause = () => { setFull(false); setState('paused'); };
    pauseActive?.();
    pauseActive = pause;
    (async () => {
      try {
        const [THREE, { OrbitControls }, { buildDollhouse }, plan] = await Promise.all([
          import('three'),
          import('three/examples/jsm/controls/OrbitControls.js'),
          import('../../lib/dollhouse'),
          fetch(`/plans/${planId}.json`).then((r) => r.json() as Promise<PlanGeometry>),
        ]);
        const el = box.current;
        if (dead || !el) return;
        const renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        el.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        scene.background = new THREE.Color(0xfaf9f5);
        const house = buildDollhouse(THREE, plan);
        scene.add(house.root);
        scene.add(new THREE.HemisphereLight(0xffffff, 0xd8cfc2, 1.6));
        const sun = new THREE.DirectionalLight(0xffffff, 1.6);
        sun.position.set(-house.size * 0.6, house.size * 1.1, house.size * 0.8);
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        const s = house.size * 0.75;
        Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: house.size * 4 });
        sun.shadow.bias = -0.0005;
        scene.add(sun);

        const cam = new THREE.PerspectiveCamera(38, 1, 0.5, house.size * 10);
        const controls = new OrbitControls(cam, renderer.domElement);
        controls.target.set(0, 0, 0);
        controls.maxPolarAngle = Math.PI * 0.46; // never below the floor
        controls.minDistance = house.size * 0.35;
        controls.maxDistance = house.size * 2.6;
        controls.screenSpacePanning = false;

        const render = () => { house.cull(cam.position); renderer.render(scene, cam); };
        // Far enough back that the whole plan fits this view, whatever its shape.
        const fitDist = (k = 1) => {
          const v = (cam.fov * Math.PI) / 180, h = 2 * Math.atan(Math.tan(v / 2) * cam.aspect), half = (house.size / 2) * 1.08;
          return Math.max(half / Math.tan(h / 2), half / Math.tan(v / 2)) * k;
        };
        let moved = false;
        controls.addEventListener('start', () => { moved = true; });
        const view = (polar: number, azimuth: number, dist = fitDist(0.92)) => {
          cam.position.set(dist * Math.sin(polar) * Math.sin(azimuth), dist * Math.cos(polar), dist * Math.sin(polar) * Math.cos(azimuth));
          controls.target.set(0, 0, 0);
          controls.update();
          render();
        };
        api.current = { reset: () => { moved = false; view(0.95, Math.PI * 0.15); }, top: () => view(0.001, 0, fitDist(1.02)) };
        controls.addEventListener('change', render);

        const fit = () => {
          const w = el.clientWidth, h = el.clientHeight;
          if (!w || !h) return;
          renderer.setSize(w, h);
          cam.aspect = w / h;
          cam.updateProjectionMatrix();
          if (!moved && api.current) api.current.reset(); else render();
        };
        const ro = new ResizeObserver(fit);
        ro.observe(el);
        fit();
        api.current.reset();
        setState('ready');
        stop = () => {
          ro.disconnect();
          controls.dispose();
          renderer.dispose();
          scene.traverse((o: any) => { o.geometry?.dispose?.(); if (o.material?.map) o.material.map.dispose(); });
          renderer.domElement.remove();
        };
      } catch {
        if (!dead) setState('error');
      }
    })();
    return () => { dead = true; stop(); if (pauseActive === pause) pauseActive = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planId, run, state === 'paused']);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setFull(false); } };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, [full]);

  return (
    <div className={`a-3d${full ? ' a-3d-full' : ''}`}>
      <div className="a-3d-canvas" ref={box} role="img" aria-label="Your home in 3D. Drag to turn it, scroll or pinch to zoom." />
      {state === 'loading' && <p className="a-3d-msg">Building your home in 3D…</p>}
      {state === 'paused' && <button type="button" className="a-3d-msg a-3d-resume" onClick={() => { setState('loading'); setRun(run + 1); }}>Show in 3D again</button>}
      {state === 'error' && <p className="a-3d-msg">The 3D view could not load on this device. Your designer can show it at the studio.</p>}
      {state === 'ready' && (
        <div className="a-3d-tools">
          <button type="button" onClick={() => api.current?.reset()}>Turn back</button>
          <button type="button" onClick={() => api.current?.top()}>From above</button>
          <button type="button" onClick={() => setFull(!full)}>{full ? 'Close full screen' : 'Full screen'}</button>
        </div>
      )}
    </div>
  );
}
