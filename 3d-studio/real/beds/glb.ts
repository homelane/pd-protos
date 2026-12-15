// A GLB writer for the realistic beds: metres, y up, each mesh its own named node, PBR materials with base colour and
// normal textures, velvet and cotton sheen (KHR_materials_sheen). Positions arrive in mm and are recentred (x and z on
// the bed's middle, y from the floor).
import type { Mesh } from './mesh.ts';
import type { Tex } from './tex.ts';
/** a texture, PNG or (scanned fabrics) JPEG */
type AnyTex = Tex & { mime?: 'image/png' | 'image/jpeg' };

export interface Mat {
  name: string; color: string; rough: number; metal?: number; albedo?: AnyTex; normal?: AnyTex; normalScale?: number;
  /** occlusion (red) and roughness (green) in one texture: roughness then multiplies `rough` */
  orm?: AnyTex; aoStrength?: number;
  sheen?: { color: string; rough: number };
}
const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex: string) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));

export function writeGlb(name: string, parts: { name: string; mesh: Mesh; mat: Mat }[], extras: Record<string, unknown>): Uint8Array {
  // the bed's middle across and along, its foot on the floor
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity;
  for (const p of parts) for (let i = 0; i < p.mesh.pos.length; i += 3) { x0 = Math.min(x0, p.mesh.pos[i]); x1 = Math.max(x1, p.mesh.pos[i]); y0 = Math.min(y0, p.mesh.pos[i + 1]); z0 = Math.min(z0, p.mesh.pos[i + 2]); z1 = Math.max(z1, p.mesh.pos[i + 2]); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const chunks: Uint8Array[] = []; let off = 0;
  const bufferViews: Record<string, unknown>[] = [], accessors: Record<string, unknown>[] = [];
  const addView = (data: Uint8Array, target?: number) => { const pad = (4 - (off % 4)) % 4; if (pad) { chunks.push(new Uint8Array(pad)); off += pad; } bufferViews.push({ buffer: 0, byteOffset: off, byteLength: data.length, ...(target ? { target } : {}) }); chunks.push(data); off += data.length; return bufferViews.length - 1; };
  const images: Record<string, unknown>[] = [], textures: Record<string, unknown>[] = [], texIndex = new Map<AnyTex, number>();
  const tex = (t: AnyTex) => { if (texIndex.has(t)) return texIndex.get(t)!; images.push({ bufferView: addView(t.png), mimeType: t.mime ?? 'image/png' }); textures.push({ sampler: 0, source: images.length - 1 }); texIndex.set(t, textures.length - 1); return textures.length - 1; };
  const materials: Record<string, unknown>[] = [], matIndex = new Map<Mat, number>();
  const mat = (m: Mat) => {
    if (matIndex.has(m)) return matIndex.get(m)!;
    const pbr: Record<string, unknown> = { baseColorFactor: [...rgb(m.color), 1], metallicFactor: m.metal ?? 0, roughnessFactor: m.rough };
    if (m.albedo) pbr.baseColorTexture = { index: tex(m.albedo) };
    if (m.orm) pbr.metallicRoughnessTexture = { index: tex(m.orm) };
    const out: Record<string, unknown> = { name: m.name, pbrMetallicRoughness: pbr };
    if (m.orm) out.occlusionTexture = { index: tex(m.orm), strength: m.aoStrength ?? 1 };
    if (m.normal) out.normalTexture = { index: tex(m.normal), scale: m.normalScale ?? 1 };
    if (m.sheen) out.extensions = { KHR_materials_sheen: { sheenColorFactor: rgb(m.sheen.color), sheenRoughnessFactor: m.sheen.rough } };
    materials.push(out); matIndex.set(m, materials.length - 1); return materials.length - 1;
  };
  const meshes: Record<string, unknown>[] = [], nodes: Record<string, unknown>[] = [];
  for (const p of parts) {
    const n = p.mesh.pos.length / 3; if (!n || !p.mesh.idx.length) continue;
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2);
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < n; k++) {
      const v = [(p.mesh.pos[k * 3] - cx) / 1000, (p.mesh.pos[k * 3 + 1] - y0) / 1000, (p.mesh.pos[k * 3 + 2] - cz) / 1000];
      for (let a = 0; a < 3; a++) { P[k * 3 + a] = v[a]; mn[a] = Math.min(mn[a], v[a]); mx[a] = Math.max(mx[a], v[a]); }
      const l = Math.hypot(p.mesh.nrm[k * 3], p.mesh.nrm[k * 3 + 1], p.mesh.nrm[k * 3 + 2]) || 1;
      N[k * 3] = p.mesh.nrm[k * 3] / l; N[k * 3 + 1] = p.mesh.nrm[k * 3 + 1] / l; N[k * 3 + 2] = p.mesh.nrm[k * 3 + 2] / l;
      U[k * 2] = p.mesh.uv[k * 2]; U[k * 2 + 1] = p.mesh.uv[k * 2 + 1];
    }
    // baked shading (ao.ts): glTF multiplies the base colour by COLOR_0
    const col = (p.mesh as Mesh & { col?: number[] }).col;
    const C = col && col.length === n ? new Uint8Array(n * 4) : null;
    if (C) for (let k = 0; k < n; k++) { const v = Math.round(Math.max(0, Math.min(1, col![k])) * 255); C[k * 4] = v; C[k * 4 + 1] = v; C[k * 4 + 2] = v; C[k * 4 + 3] = 255; }
    // 2-byte indices where the part has fewer than 65,536 points (halves the index data of most parts)
    const I = n < 65536 ? new Uint16Array(p.mesh.idx) : new Uint32Array(p.mesh.idx);
    const acc = (view: number, count: number, type: string, ct: number, extra = {}) => { accessors.push({ bufferView: view, componentType: ct, count, type, ...extra }); return accessors.length - 1; };
    const aP = acc(addView(new Uint8Array(P.buffer), 34962), n, 'VEC3', 5126, { min: mn, max: mx });
    const aN = acc(addView(new Uint8Array(N.buffer), 34962), n, 'VEC3', 5126);
    const aU = acc(addView(new Uint8Array(U.buffer), 34962), n, 'VEC2', 5126);
    const aI = acc(addView(new Uint8Array(I.buffer, 0, I.byteLength), 34963), I.length, 'SCALAR', I instanceof Uint16Array ? 5123 : 5125);
    const attributes: Record<string, number> = { POSITION: aP, NORMAL: aN, TEXCOORD_0: aU };
    if (C) attributes.COLOR_0 = acc(addView(C, 34962), n, 'VEC4', 5121, { normalized: true });
    meshes.push({ name: p.name, primitives: [{ attributes, indices: aI, material: mat(p.mat) }] });
    nodes.push({ name: p.name, mesh: meshes.length - 1 });
  }
  const root = nodes.length; nodes.push({ name, children: nodes.map((_, i) => i), extras });
  const json = {
    asset: { version: '2.0', generator: 'SKU Creator V2: designs/beds-real (HomeLane bed, its frame from V2\'s geometry, dressed)' },
    extensionsUsed: ['KHR_materials_sheen'], scene: 0, scenes: [{ name, nodes: [root] }], nodes, meshes, materials, textures, images,
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }], accessors, bufferViews, buffers: [{ byteLength: off }],
  };
  const bin = new Uint8Array(off); let o = 0; for (const c of chunks) { bin.set(c, o); o += c.length; }
  let js = Buffer.from(JSON.stringify(json)); const jpad = (4 - (js.length % 4)) % 4; js = Buffer.concat([js, Buffer.alloc(jpad, 0x20)]);
  const bpad = (4 - (bin.length % 4)) % 4, binP = Buffer.concat([Buffer.from(bin), Buffer.alloc(bpad)]);
  const total = 12 + 8 + js.length + 8 + binP.length, out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546c67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(total, 8);
  out.writeUInt32LE(js.length, 12); out.writeUInt32LE(0x4e4f534a, 16); js.copy(out, 20);
  out.writeUInt32LE(binP.length, 20 + js.length); out.writeUInt32LE(0x004e4942, 24 + js.length); binP.copy(out, 28 + js.length);
  return out;
}
