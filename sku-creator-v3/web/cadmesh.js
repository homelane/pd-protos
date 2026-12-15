// SKU Creator V3: a maker's part as meshed from its CAD file (data/hardware/<id>.json, made by scripts/cad-mesh.mjs),
// loaded once and kept, as a three.js BufferGeometry in mm in the maker's own frame.
import * as THREE from '/vendor/three.module.js';
const cache = {};
export function loadPart(id) {
  return (cache[id] ??= fetch(`/data/hardware/${id}.json`).then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(d.positions, 3)); g.setIndex(d.indices); g.computeVertexNormals();
    return { ...d, geometry: g };
  }));
}
/** a part's triangles split in two by a test on each triangle's centre (e.g. the cup that turns with the door, and the rest) */
export function splitGeometry(geo, test) {
  const P = geo.getAttribute('position'), I = geo.getIndex(), a = [], b = [];
  for (let k = 0; k < I.count; k += 3) {
    const v = [0, 1, 2].map((j) => I.getX(k + j)), c = [0, 1, 2].map((ax) => v.reduce((s, i) => s + P.array[i * 3 + ax], 0) / 3);
    (test(c) ? a : b).push(...v.flatMap((i) => [P.array[i * 3], P.array[i * 3 + 1], P.array[i * 3 + 2]]));
  }
  const mk = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); return g; };
  return [mk(a), mk(b)];
}
