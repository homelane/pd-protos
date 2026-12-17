// Copied from SKU Creator v1 (server/src/services/glb.ts at 0257a92) for V2's own SpaceCraft entries; V2 imports nothing from v1.
// Only the import paths changed: @sku/core is V2's own copy, @v2/geometry.
// GLB in and out.
//   inspectGlb:  read an uploaded model's bounds (glTF is metres by spec).
//   scaleCheck:  compare those bounds to the SKU's stated W x H x D.
//   irToGlb:     bake generated geometry into a GLB the room builder can load.

import { Document, Extension, NodeIO, getBounds, type Material, type Texture } from '@gltf-transform/core';
import { FABRIC_LOOK, fabricNormalMap, fabricToneMap, partExtent, partMesh, type FabricKind, type GeometryIR, type ModelGeometry, type Part } from '../geometry/index.ts';
import { encodePng } from './png.ts';

export interface GlbInfo { bbox_m: { x: number; y: number; z: number }; min_m: [number, number, number]; meshes: number; triangles: number }

export async function inspectGlb(buf: Buffer): Promise<GlbInfo> {
  const doc = await new NodeIO().registerExtensions([MeshQuantization]).readBinary(new Uint8Array(buf));
  const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
  if (!scene) throw new Error('GLB has no scene');
  const { min, max } = getBounds(scene);
  let triangles = 0;
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) {
    const idx = prim.getIndices();
    triangles += Math.round((idx ? idx.getCount() : prim.getAttribute('POSITION')?.getCount() ?? 0) / 3);
  }
  return {
    bbox_m: { x: max[0] - min[0], y: max[1] - min[1], z: max[2] - min[2] },
    min_m: [min[0], min[1], min[2]],
    meshes: doc.getRoot().listMeshes().length,
    triangles,
  };
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

/**
 * Uniform scale that best maps the model onto the stated size (fixes cm/inch
 * exports), and how far each axis is off after that. rot_y 90/270 swaps W and D.
 */
export function scaleCheck(
  info: Pick<GlbInfo, 'bbox_m' | 'min_m'>, dims: { w?: number | null; h?: number | null; d?: number | null }, rotY = 0,
): Omit<ModelGeometry, 'asset_id' | 'storage_key'> {
  const quarter = Math.round(((rotY % 360) + 360) % 360 / 90) % 2 === 1;
  const size = { w: (quarter ? info.bbox_m.z : info.bbox_m.x) * 1000, h: info.bbox_m.y * 1000, d: (quarter ? info.bbox_m.x : info.bbox_m.z) * 1000 };
  const axes = (['w', 'h', 'd'] as const).filter((k) => dims[k] && size[k] > 0);
  const uniform = axes.length ? median(axes.map((k) => (dims[k] as number) / size[k])) : 1;
  const mismatch = { w: null as number | null, h: null as number | null, d: null as number | null };
  for (const k of axes) mismatch[k] = Math.round((Math.abs(size[k] * uniform - (dims[k] as number)) / (dims[k] as number)) * 1000) / 10;
  const vals = axes.map((k) => mismatch[k] as number);
  return {
    bbox_m: info.bbox_m, min_m: info.min_m, rot_y_deg: rotY,
    uniform_scale: Math.round(uniform * 10000) / 10000,
    mismatch_pct: mismatch,
    max_mismatch_pct: vals.length ? Math.max(...vals) : null,
  };
}

// ---------------------------------------------------------------- export ----

/** KHR_mesh_quantization: positions stored as 16-bit and normals as 8-bit integers (about half the size), declared so
 *  any glTF loader reads them; the extension itself carries no data, so it only needs naming. */
export class MeshQuantization extends Extension {
  public readonly extensionName = 'KHR_mesh_quantization';
  public static readonly EXTENSION_NAME = 'KHR_mesh_quantization';
  public read(): this { return this; }
  public write(): this { return this; }
}

/** a GLB reader that knows the extensions the export writes */
export const glbIO = () => new NodeIO().registerExtensions([MeshQuantization]);

// every shape's mesh comes from @sku/core's partMesh, the one the 3D view draws, so SpaceCraft sees what SKU Creator shows

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return [lin(parseInt(h.slice(0, 2), 16)), lin(parseInt(h.slice(2, 4), 16)), lin(parseInt(h.slice(4, 6), 16))];
};

/**
 * Bake the SKU's own parts (context excluded) into a GLB, metres, origin at back-bottom-centre.
 * By default a wall unit keeps its preview height above the floor; `originAtBottom` puts the
 * origin at the unit's own underside, for a room builder that sets the mounting height itself.
 */
export async function irToGlb(ir: GeometryIR, colorFor: (p: Part) => string, name: string, opts: { originAtBottom?: boolean; quantize?: boolean;
  /** for the canvas's inspection (PD, 8 Nov 2026: "the canvas should be used for visual inspection"): the hidden internals
   *  too, and on each node what it is (its place in the model, its cut name and group, its slot, its size, the board a hole
   *  is drilled in), so parts can be picked, hidden, taken apart and laid out */
  inspect?: boolean } = {}): Promise<Uint8Array> {
  const doc = new Document();
  // bought pieces (no cut list: furniture, appliances, props) are stored compact; a manufactured module keeps float
  // positions, since SpaceCraft reshapes those part by part to make them to measure
  const quantize = opts.quantize ?? !ir.parts.some((p) => p.cut);
  if (quantize) doc.createExtension(MeshQuantization).setRequired(true);
  const buffer = doc.createBuffer();
  const scene = doc.createScene(name);
  const root = doc.createNode(name);
  scene.addChild(root);
  const mats = new Map<string, Material>();
  const weaves = new Map<FabricKind, Texture>();
  // upholstery carries its fabric's normal map (its weave, pile or grain), tiled at true scale by the UVs below
  const weaveFor = (kind: FabricKind) => {
    let t = weaves.get(kind);
    if (!t) {
      const look = FABRIC_LOOK[kind];
      t = doc.createTexture(`fabric-${kind}`).setMimeType('image/png').setImage(encodePng(fabricNormalMap(kind), look.px, look.px));
      weaves.set(kind, t);
    }
    return t;
  };
  // and its tone: the colour moving across the weave as real cloth's does, on the same tile
  const tones = new Map<FabricKind, Texture>();
  const toneFor = (kind: FabricKind) => {
    let t = tones.get(kind);
    if (!t) {
      t = doc.createTexture(`tone-${kind}`).setMimeType('image/png').setImage(encodePng(fabricToneMap(kind).rgba, FABRIC_LOOK[kind].px, FABRIC_LOOK[kind].px));
      tones.set(kind, t);
    }
    return t;
  };
  const fabricOf = (p: Part) => p.fabric ?? null;   // a fabric's weave, or a wood's grain on a satin part
  const matFor = (p: Part) => {
    const hex = colorFor(p), kind = fabricOf(p);
    const key = `${hex}|${p.finish ?? ''}|${p.opacity ?? 1}|${kind ?? ''}`;
    let m = mats.get(key);
    if (!m) {
      const [r, g, b] = hexToRgb(hex);
      // glass: blended see-through, so any glTF viewer shows what is behind it (no transmission extension needed)
      const alpha = p.finish === 'glass' ? Math.min(p.opacity ?? 1, 0.3) : p.opacity ?? 1;
      // under a tone map the colour is lifted by the map's mean, so the cloth still averages to its own colour
      const lift = kind ? 1 / fabricToneMap(kind).mean : 1, up = (c: number) => Math.min(1, c * lift);
      m = doc.createMaterial(key)
        .setBaseColorFactor([up(r), up(g), up(b), alpha])
        .setRoughnessFactor(kind ? FABRIC_LOOK[kind].roughness : p.finish === 'gloss' || p.finish === 'glass' ? 0.15 : p.finish === 'metal' ? 0.35 : p.finish === 'fabric' ? 0.95 : 0.7)
        .setMetallicFactor(p.finish === 'metal' ? 0.8 : 0);
      if (kind) m.setNormalTexture(weaveFor(kind)).setNormalScale(FABRIC_LOOK[kind].normalScale).setBaseColorTexture(toneFor(kind));
      if (alpha < 1) m.setAlphaMode('BLEND');
      if (p.finish === 'glass') m.setDoubleSided(true);
      if (p.finish === 'emissive') m.setEmissiveFactor([r, g, b]);
      mats.set(key, m);
    }
    return m;
  };
  const shown = (p: Part) => !p.context && (opts.inspect || !p.hidden);
  const own = ir.parts.filter((p) => !p.context && !p.hidden).map((p) => partExtent(p).min[1]);
  const index = new Map(ir.parts.map((p, k) => [p.id, k]));
  const minY = opts.originAtBottom ? Math.min(...own) : Math.min(0, ...own);
  let placed = 0;   // a part is named by its place in the model, not its id: ids come from a counter that runs on across the process, so the same model would be a different file each time
  for (const [k, p] of ir.parts.entries()) {
    if (!shown(p)) continue;
    const g = partMesh(p), kind = fabricOf(p), name = `part${placed++}`;
    // quantized: positions as 16-bit fractions of the part's half-size (one scale on its node, so normals stay true)
    let half = 1, mid: [number, number, number] = [0, 0, 0];
    if (quantize && g.pos.length) {
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < g.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], g.pos[i + k]); hi[k] = Math.max(hi[k], g.pos[i + k]); }
      mid = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2) as [number, number, number];
      half = Math.max(1e-6, ...[0, 1, 2].map((k) => (hi[k] - lo[k]) / 2));
    }
    const posArr = quantize ? Int16Array.from(g.pos, (v, i) => Math.round(((v - mid[i % 3]) / half) * 32767)) : new Float32Array(g.pos);
    const norArr = quantize ? Int8Array.from(g.nor, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 127)) : new Float32Array(g.nor);
    const prim = doc.createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(posArr).setNormalized(quantize).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(norArr).setNormalized(quantize).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(g.pos.length / 3 > 65535 ? new Uint32Array(g.idx) : new Uint16Array(g.idx)).setBuffer(buffer))
      .setMaterial(matFor(p));
    // the UVs are metres along the surface; a fabric's are scaled so its weave tiles at its true size
    if (kind) prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(g.uv.map((x) => x / FABRIC_LOOK[kind].tile_m))).setBuffer(buffer));
    const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim))
      .setTranslation([p.at[0] / 1000 + mid[0], (p.at[1] - minY) / 1000 + mid[1], p.at[2] / 1000 + mid[2]]);
    if (quantize) node.setScale([half, half, half]);
    if (opts.inspect) {
      const e = partExtent(p), d = [0, 1, 2].map((i) => Math.round(e.max[i] - e.min[i]));
      const hole = p.id.startsWith('hole-');
      node.setExtras({
        k, name: hole ? 'Hole' : p.cut?.name ?? p.id.replace(/[-_]\d+$/, '').replace(/[-_]/g, ' '), group: hole ? 'hole' : p.cut?.group ?? (p.slot ? 'fitting' : 'other'),
        slot: p.slot ?? null, hidden: !!p.hidden, size: d, thickness: Math.min(...d),
        ...(p.of != null && index.has(p.of) ? { on: index.get(p.of) } : {}),
      });
    }
    root.addChild(node);
  }
  return withSheenAndCoat(await new NodeIO().registerExtensions(quantize ? [MeshQuantization] : []).writeBinary(doc));
}

/**
 * Velvet's soft glow at grazing angles and leather's thin coat (FABRIC_LOOK's sheen and clearcoat), written into the GLB
 * as KHR_materials_sheen and KHR_materials_clearcoat so SpaceCraft's 3D (three.js loads both) lights them as the cloth
 * is: each material is named `colour|finish|opacity|fabric` above, so its fabric is read back from its name. Only named
 * in extensionsUsed: a loader that does not know them draws the material without.
 */
export function withSheenAndCoat(glb: Uint8Array): Uint8Array {
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength), jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLen))) as { materials?: { name?: string; pbrMetallicRoughness?: { baseColorFactor?: number[] }; extensions?: Record<string, unknown> }[]; extensionsUsed?: string[] };
  const used = new Set(json.extensionsUsed ?? []);
  for (const m of json.materials ?? []) {
    const kind = (m.name ?? '').split('|')[3] as FabricKind | '';
    const look = kind ? FABRIC_LOOK[kind] : null;
    if (!look) continue;
    const base = (m.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1]).slice(0, 3);
    if (look.sheen > 0) {
      // the glow is the cloth's own colour a little paler, as a velvet's pile catches the light: tied to the colour so a
      // dark velvet stays dark (a fixed pale glow washed a navy out to steel blue)
      m.extensions = { ...m.extensions, KHR_materials_sheen: { sheenColorFactor: base.map((c) => Math.min(1, (c * 1.8 + 0.015) * look.sheen)), sheenRoughnessFactor: look.sheenRoughness } };
      used.add('KHR_materials_sheen');
    }
    if (look.clearcoat > 0) {
      m.extensions = { ...m.extensions, KHR_materials_clearcoat: { clearcoatFactor: look.clearcoat, clearcoatRoughnessFactor: 0.38 } };
      used.add('KHR_materials_clearcoat');
    }
  }
  if (!used.size) return glb;
  json.extensionsUsed = [...used];
  let text = JSON.stringify(json);
  while (Buffer.byteLength(text) % 4) text += ' ';
  const head = new TextEncoder().encode(text), rest = glb.subarray(20 + jsonLen), out = new Uint8Array(20 + head.length + rest.length), o = new DataView(out.buffer);
  out.set(glb.subarray(0, 12));
  o.setUint32(8, out.length, true);
  o.setUint32(12, head.length, true);
  o.setUint32(16, 0x4e4f534a, true);
  out.set(head, 20);
  out.set(rest, 20 + head.length);
  return out;
}
