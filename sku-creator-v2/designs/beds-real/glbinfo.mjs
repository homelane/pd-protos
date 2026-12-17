import { NodeIO } from '@gltf-transform/core';
const io = new NodeIO();
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f), root = doc.getRoot();
  console.log('==', f.split('/').pop(), 'meshes', root.listMeshes().length, 'materials', root.listMaterials().length, 'textures', root.listTextures().length);
  const names = {};
  for (const n of root.listNodes()) { const m = n.getMesh(); if (!m) continue; let tri = 0; for (const p of m.listPrimitives()) { const i = p.getIndices(); tri += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; }
    const k = (n.getName() || m.getName() || '?').replace(/\d+$/, ''); names[k] = names[k] || { n: 0, tri: 0, mat: new Set() }; names[k].n++; names[k].tri += tri; for (const p of m.listPrimitives()) names[k].mat.add((p.getMaterial()?.getName() || '') + ' ' + JSON.stringify(p.getMaterial()?.getBaseColorFactor().map((v) => +v.toFixed(2)))); }
  for (const [k, v] of Object.entries(names).slice(0, 30)) console.log('  ', k.padEnd(28), v.n, 'tri', v.tri, [...v.mat].slice(0, 2).join(' | '), root.listMeshes()[0].listPrimitives()[0].getAttribute('TEXCOORD_0') ? 'uv' : '');
}
