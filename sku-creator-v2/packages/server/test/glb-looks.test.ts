// What makes a fabric read real in SpaceCraft's 3D (PD, 9 Nov 2026: "figure out how to keep the view as close to photoreal
// as possible when it is put in the 3D canvas of spacecraft"), carried in the GLB itself: every cloth and wood part its
// weave (a normal map) and its tone (the colour moving across the weave, still averaging to its own colour), velvet its
// sheen, leather its coat; a part with neither keeps a plain material. The file still reads back as a GLB.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fabricToneMap, getGenerator, PHOTO_COLOURS, type GeometryIR } from '@v2/geometry';
import { glbIO, irToGlb } from '../src/glb.ts';

const sofa = (design: string, fabric: string) => getGenerator('furniture.hlSofa@1')!.build({ params: { design, config: '3s', fabric }, dims: { w: 0, d: 0, h: 0 } } as never) as GeometryIR;
const jsonOf = (glb: Uint8Array) => JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + new DataView(glb.buffer, glb.byteOffset).getUint32(12, true))));
const lin = (c: number) => { const s = c / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };

test('velvet glows, leather is coated, cloth and wood carry their weave and tone, the rest is plain', async () => {
  const velvet = jsonOf(await irToGlb(sofa('elara', 'napoli_persian'), (p) => p.color ?? '#999', 'v', { originAtBottom: true }));
  assert.ok(velvet.extensionsUsed.includes('KHR_materials_sheen'));
  // Napoli persian in the colour its sofas photograph (hl-colours.ts), else V1's swatch
  const persian = PHOTO_COLOURS.napoli_persian?.hex ?? '#354a65';
  const cloth = velvet.materials.find((m: { name: string }) => m.name.startsWith(`${persian}|fabric|1|velvet`));
  assert.ok(cloth?.extensions?.KHR_materials_sheen, 'Napoli persian has its sheen');
  assert.ok(cloth.pbrMetallicRoughness.baseColorTexture, 'and its tone');
  assert.ok(cloth.normalTexture, 'and its weave');
  // the colour is lifted by the tone's mean, so the cloth averages to its own colour
  const want = lin(parseInt(persian.slice(1, 3), 16)), mean = fabricToneMap('velvet').mean;
  assert.ok(Math.abs(cloth.pbrMetallicRoughness.baseColorFactor[0] * mean - want) < 1e-4, 'the cloth averages to its colour');
  const steel = velvet.materials.find((m: { name: string }) => m.name.includes('|metal|'));
  assert.ok(steel && !steel.extensions && !steel.pbrMetallicRoughness.baseColorTexture, 'the steel legs stay plain metal');

  const leather = await irToGlb(sofa('royal_chester', 'tan_brown_pu'), (p) => p.color ?? '#999', 'l', { originAtBottom: true });
  const lj = jsonOf(leather);
  assert.ok(lj.materials.some((m: { name: string; extensions?: Record<string, unknown> }) => m.name.endsWith('|leather') && m.extensions?.KHR_materials_clearcoat), 'PU leather has its coat');
  assert.ok(lj.materials.some((m: { name: string; extensions?: Record<string, unknown> }) => m.name.endsWith('|wood') && m.extensions?.KHR_materials_clearcoat), 'the wooden legs, their grain and polish');
  // still a GLB a loader reads, with every mesh
  const doc = await glbIO().readBinary(leather);
  assert.equal(doc.getRoot().listMeshes().length, lj.meshes.length);
});
