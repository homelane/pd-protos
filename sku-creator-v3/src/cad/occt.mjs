// SKU Creator V3: STEP, IGES and BREP (what most makers other than Hettich publish: Häfele, Blum, Ebco) to triangles, with
// OpenCascade's own tessellation (occt-import-js, OpenCascade compiled to WebAssembly, MIT; installed in V3 on 11 Dec 2026
// for the CAD studio). Every solid in the file comes back, in the maker's frame and units (mm unless the file says).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let occt = null;
const load = async () => (occt ??= await require('occt-import-js')());

/** a file's bytes and its kind ('step' | 'iges' | 'brep') to { positions, indices, solids, names } */
export async function meshOcct(buf, kind) {
  const o = await load();
  const params = { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.0005, angularDeflection: 0.25 };
  const read = kind === 'iges' ? o.ReadIgesFile : kind === 'brep' ? o.ReadBrepFile : o.ReadStepFile;
  const r = read(new Uint8Array(buf), params);
  if (!r?.success) throw new Error(`OpenCascade could not read this ${kind.toUpperCase()} file`);
  const positions = [], indices = [], names = [];
  for (const m of r.meshes) {
    const base = positions.length / 3;
    positions.push(...m.attributes.position.array);
    for (const i of m.index.array) indices.push(base + i);
    names.push(m.name ?? '');
  }
  return { positions, indices, solids: r.meshes.length, names, faces: r.meshes.reduce((s, m) => s + (m.brep_faces?.length ?? 0), 0), skipped: 0, cylinders: [] };
}
