// Renders a generator's model to a PNG from a product photo's angles, with no browser: for checking a model against
// its reference photos (a sofa against the store's photos). A small software rasteriser over the same meshes the 3D
// view and the GLB use (partMesh), smooth-shaded under a key light, a fill and a soft floor shadow. Copied from SKU
// Creator v1 (server/src/scripts/render-ir.ts), the tool its HomeLane sofas were checked with; V2 imports nothing from v1.
// The renderer itself is packages/server/src/render.ts since 14 Nov 2026 (the 3D platform's thumbnails); this is its command line.
//
// Usage: npx tsx designs/scripts/render.ts <generator_key> '<params json>' <out.png> [views] [width]
//   views: comma list of 3q (front three-quarter, from the left), 3qr (from the right), front, side, top; default 3q,front,side
//   e.g.  npx tsx designs/scripts/render.ts furniture.sofaDesign@1 '{"design":"yolo","config":"3s"}' /tmp/yolo.png
import fs from 'node:fs';
import { getGenerator, type GeometryIR } from '@v2/geometry';
import { renderStrip } from '../../packages/server/src/render.ts';
export { renderIr, renderStrip, VIEWS } from '../../packages/server/src/render.ts';

if (process.argv[1]?.endsWith('render.ts')) {
  const [key, paramsJson, outPath, viewList, width] = process.argv.slice(2);
  if (!key || !outPath) { console.error("Usage: npx tsx designs/scripts/render.ts <generator_key> '<params json>' <out.png> [views] [width]"); process.exit(1); }
  const gen = getGenerator(key);
  if (!gen) { console.error(`No generator ${key}`); process.exit(1); }
  const params = { ...Object.fromEntries(gen.params.map((p) => [p.key, p.default_value])), ...JSON.parse(paramsJson || '{}') };
  const ir = gen.build({ params, dims: { w: 0, d: 0, h: 0 }, spec: undefined } as never) as GeometryIR;
  const W = Number(width) || 560;
  fs.writeFileSync(outPath, renderStrip(ir, (p) => p.color ?? '#9a9087', (viewList || '3q,front,side').split(','), W, Math.round(W * 0.75)));
  console.log(`${outPath}: ${ir.parts.length} parts, ${Math.round(ir.bounds.w)} x ${Math.round(ir.bounds.h)} x ${Math.round(ir.bounds.d)} mm`);
}
