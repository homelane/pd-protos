// Realistic bed models (PD, 16 Nov 2026: "Take 3 of the beds from our system - two Queen, 1 Kids bed. One Queen in a brown
// earthy tone, one pastel (light brown) colour bed and a single bed for kids. I need the bed to look very real, so have
// sufficient puff. It needs to have a comforter as a cover on top of it, and the texture and the material need to look
// as real as possible ... give me the 3D model file that's rich and functional").
// Each bed's frame is V2's own geometry for the SKU (its design type at the SKU's settings, its bedding off), every part
// rebuilt at high detail: cushions rounded and puffed, tufted pads domed, posts and buttons turned. On the bed's own
// mattress platform: a mattress in a fitted sheet, a quilted comforter draped over it with folds to its hem and turned
// down at the head, sleeping pillows with pinched corners, cushions, a knitted throw. Materials: velvet with its sheen,
// cotton and linen weaves, the comforter's quilting, a chunky knit; textures generated seamless at 1024 px.
//   npx tsx designs/beds-real/build.ts            all three, into exports/beds-real-2026-11-16/
import fs from 'node:fs';
import path from 'node:path';
import { buildGeometry, type Part } from '@v2/geometry';
import { irOf } from './ir.ts';
import { cylinder, drape, merge, pad, pillow, place, roundedBox, tube, type Mesh } from './mesh.ts';
import { knit, quilt, starPrint, velvet, weave } from './tex.ts';
import { writeGlb, type Mat } from './glb.ts';

const OUT = path.resolve(import.meta.dirname, '../../exports/beds-real-2026-11-16');
fs.mkdirSync(OUT, { recursive: true });
console.log('textures...');
const T = { velvet: velvet(1024), cotton: weave(1024, 140, false), linen: weave(1024, 90, true), quilt: quilt(1024), knit: knit(1024) };
const tone = (hex: string, k: number) => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');

type Palette = { sheet: string; comforter: string; comforterBack: string; pillow: string; cushions: [string, string]; throw: string | null; kids?: boolean };
const BEDS: { code: string; file: string; title: string; palette: Palette }[] = [
  { code: 'HLS-FUR-0102-000156-039', file: 'bruno-queen-savannah-904-earthy-brown', title: 'Bruno Queen bed, Sarom Savannah 904 (earthy brown velvet)',
    palette: { sheet: '#e3dacb', comforter: '#cdbca2', comforterBack: '#e0d4c1', pillow: '#e8dfd0', cushions: ['#8e4a2b', '#b1822f'], throw: '#94512f' } },
  { code: 'HLS-FUR-0102-000151-000', file: 'halo-queen-savannah-901-pastel-light-brown', title: 'Halo Queen bed, Sarom Savannah 901 (pastel light brown velvet)',
    palette: { sheet: '#ebe4d9', comforter: '#e2cdbd', comforterBack: '#ede1d4', pillow: '#eee6db', cushions: ['#c99f97', '#a7b39a'], throw: '#aab49d' } },
  { code: 'HLS-FUR-0096-000035-000', file: 'boston-twin-kids-single-blue', title: 'Boston Twin kids\' single bed by Alex Daisy (blue)',
    palette: { sheet: '#dde7ef', comforter: '#ffffff', comforterBack: '#e9eef2', pillow: '#f0e3b8', cushions: ['#2f4a7a', '#e2b24a'], throw: '#e0ad48', kids: true } },
];

const sig = (p: Part) => `${p.shape}|${p.size.map((v) => Math.round(v)).join(',')}|${p.at.map((v) => Math.round(v)).join(',')}`;
const velvetMat = (name: string, c: string): Mat => ({ name, color: c, rough: 0.72, albedo: T.velvet.albedo, normal: T.velvet.normal, normalScale: 0.28, sheen: { color: tone(c, 2.1), rough: 0.36 } });

for (const bed of BEDS) {
  console.log(`== ${bed.title}`);
  const { name, version, ir } = await irOf(bed.code);
  const bare = buildGeometry(version, { dressing: false } as never)!;
  const bareSig = new Set(bare.parts.map(sig)), dressing = ir!.parts.filter((p) => !bareSig.has(sig(p)));
  const M = dressing.find((p) => p.shape === 'cushion' && Math.round(p.size[1]) === 190);
  if (!M) throw new Error(`${bed.code}: no mattress in its dressing`);
  const pillowsIR = dressing.filter((p) => p.shape === 'cushion' && Math.round(p.size[1]) === 400);
  const parts: { name: string; mesh: Mesh; mat: Mat }[] = [], mats = new Map<string, Mat>();
  const matFor = (p: Part) => {
    const c = String(p.color ?? '#888888'), k = `${p.finish}|${c}`;
    if (!mats.has(k)) mats.set(k, p.finish === 'fabric' ? velvetMat(`Upholstery ${c}`, c) : p.finish === 'metal' ? { name: `Metal ${c}`, color: c, rough: 0.35, metal: 0.8 } : { name: `Satin ${c}`, color: c, rough: 0.5, metal: 0.1 });
    return mats.get(k)!;
  };
  // ---- the frame, V2's parts at high detail ----
  for (const p of bare.parts) {
    if (p.hidden) continue;
    const tileF = p.finish === 'fabric' ? 160 : 200; let m: Mesh | null = null;
    if (p.shape === 'cushion') m = roundedBox(p.size as never, Math.max(4, p.radius ?? 12), { puff: (p.crown ?? 0) + Math.min(10, Math.min(...p.size) * 0.06), tile: tileF, step: 22 });
    else if (p.shape === 'box') m = roundedBox(p.size as never, Math.min(3, Math.min(...p.size) / 3), { tile: tileF, step: 60 });
    else if (p.shape === 'extrude' && p.profile) { const d = p.size[2]; m = pad(p.profile.outer as never, d, { round: p.finish === 'fabric' ? Math.min(d * 0.55, 30) : Math.min(3, d / 3), puff: p.finish === 'fabric' ? Math.min(28, d * 0.45) : 0, tile: tileF }); }
    else if (p.shape === 'cylinder') { m = cylinder(p.size[0], p.axis === 'z' ? p.size[2] > p.size[1] ? p.size[2] : p.size[1] : p.size[1]); if (p.axis === 'z') m = place(m, [0, 0, 0], [90, 0, 0]); else if (p.axis === 'x') m = place(m, [0, 0, 0], [0, 0, 90]); }
    else if (p.shape === 'tube' && p.path) { m = tube(p.path as never, p.size[0]); }
    if (!m) { console.log('  skipped', p.shape, p.id); continue; }
    m = place(m, p.at as never, (p.rot ?? [0, 0, 0]) as never);
    parts.push({ name: `Frame ${p.cut?.name ?? p.id}`, mesh: m, mat: matFor(p) });
  }
  // ---- the bedding on its platform ----
  const P = bed.palette, [mw, , md] = M.size, [mx, my, mz] = M.at, top = my + 95 + 6, mz0 = mz - md / 2, mz1 = mz + md / 2;
  const sheet: Mat = { name: 'Fitted sheet, cotton sateen', color: P.sheet, rough: 0.8, albedo: T.cotton.albedo, normal: T.cotton.normal, normalScale: 0.5, sheen: { color: tone(P.sheet, 1.1), rough: 0.6 } };
  parts.push({ name: 'Mattress in its fitted sheet', mesh: place(roundedBox([mw, 202, md], 48, { puff: 6, topPuff: 12, tile: 140, step: 20, wrinkle: 2.5, seed: 4 }), [mx, my + 6, mz]), mat: sheet });
  // the comforter is bigger than the mattress: each side's edge just outside whatever of the frame stands beneath it
  // (the bed box, corner posts), so it falls clear of them, its full drop (to about a hand above the floor at most)
  let ox0 = mx - mw / 2 - 10, ox1 = mx + mw / 2 + 10, oz1 = mz1 + 10;
  for (const p of bare.parts) {
    const [sx, sy, sz] = p.size, [ax, ay, az] = p.at;
    if (az + sz / 2 < mz0 + 250 || ay - sy / 2 > top) continue;                     // the headboard's end; anything above the mattress
    ox0 = Math.min(ox0, ax - sx / 2 - 8); ox1 = Math.max(ox1, ax + sx / 2 + 8); oz1 = Math.max(oz1, az + sz / 2 + 8);
  }
  // (a made bed's fall: past the mattress and over the top of the bed box, its upholstery showing below)
  const drop = Math.min(mw > 1200 ? 240 : 200, top - 60 - 120);
  console.log(`  mattress ${Math.round(mw)} x ${Math.round(md)}, top ${Math.round(top)}; comforter ${Math.round(ox1 - ox0)} x ${Math.round(oz1 - (mz0 + md * 0.3))}, drop ${drop}`);
  const zs = mz0 + md * 0.3;
  const comforterMat: Mat = P.kids
    ? { name: 'Comforter, star print cotton, quilted', color: '#ffffff', rough: 0.88, albedo: starPrint(1024, [142, 182, 220], [238, 186, 72]), normal: T.quilt.normal, normalScale: 0.9, sheen: { color: '#e8eef4', rough: 0.55 } }
    : { name: 'Comforter, cotton, quilted', color: P.comforter, rough: 0.9, albedo: T.quilt.albedo, normal: T.quilt.normal, normalScale: 0.9, sheen: { color: tone(P.comforter, 1.12), rough: 0.55 } };
  parts.push({ name: 'Comforter', mat: comforterMat, mesh: drape({ x0: ox0, x1: ox1, z0: zs, z1: oz1, y: top, rc: 60, drop, sides: { left: true, right: true, foot: true }, thick: 52, quiltMm: P.kids ? 230 : 260, quiltPuff: 12, tile: P.kids ? 520 : 520, folds: 24, seed: 7, step: 14 }) });
  // turned down at the head: the roll and the reverse lying back toward the foot
  const back: Mat = { name: 'Comforter reverse, cotton', color: P.comforterBack, rough: 0.9, albedo: T.cotton.albedo, normal: T.cotton.normal, normalScale: 0.5, sheen: { color: tone(P.comforterBack, 1.08), rough: 0.6 } };
  parts.push({ name: 'Comforter turned down', mat: back, mesh: merge(
    place(roundedBox([mw - 10, 26, 300], 12, { puff: 7, tile: 140, step: 14, wrinkle: 3, seed: 2 }), [mx, top + 52 + 14, zs + 150]),
    // the fold itself: a soft bolster across the bed, its rounded ends within the comforter's width
    place(roundedBox([mw - 10, 64, 70], 31, { puff: 3, tile: 140, step: 12, wrinkle: 2, seed: 5 }), [mx, top + 36, zs + 4])) });
  // pillows where the bed design leans them, and cushions in front of them
  const pillowMat: Mat = { name: 'Pillowcases, cotton sateen', color: P.pillow, rough: 0.78, albedo: T.cotton.albedo, normal: T.cotton.normal, normalScale: 0.5, sheen: { color: tone(P.pillow, 1.1), rough: 0.5 } };
  const pills = P.kids ? [{ ...pillowsIR[0], size: [Math.min(700, mw - 160), 400, 150], at: [mx, pillowsIR[0].at[1], pillowsIR[0].at[2]] }] : pillowsIR;
  pills.forEach((q, i) => parts.push({ name: `Pillow ${i + 1}`, mat: pillowMat, mesh: place(pillow(q.size[0], q.size[1], q.size[2] + 30, { seed: 3 + i, tile: 140 }), [q.at[0], q.at[1] + 8, q.at[2] + 6] as never, (q.rot ?? [-66, 0, 0]) as never) }));
  const lean = pillowsIR[0].rot ? pillowsIR[0].rot[0] : -66, cz = pillowsIR[0].at[2] + 170;
  const cush = P.kids ? [{ x: mx + mw * 0.12, w: 380, c: P.cushions[0] }] : [{ x: mx - mw * 0.2, w: 460, c: P.cushions[0] }, { x: mx + mw * 0.2, w: 460, c: P.cushions[1] }, { x: mx, w: 380, c: P.cushions[0] }];
  cush.forEach((c, i) => parts.push({ name: `Cushion ${i + 1}`, mat: velvetMat(`Cushion velvet ${c.c}`, c.c), mesh: place(pillow(c.w, c.w, 150, { seed: 11 + i, pinch: 3.2, tile: 120, dent: 0.05 }), [c.x, top + 70 + c.w * 0.42, cz + i * 60 + (i === 2 ? 90 : 0)], [lean + 10, i === 2 ? 0 : (i ? -6 : 6), i === 2 ? 0 : (i ? -3 : 3)]) }));
  // the throw across the foot, over the comforter
  if (P.throw) {
    const zt = mz1 - (P.kids ? 520 : 620);
    parts.push({ name: 'Throw, chunky knit', mat: { name: 'Knit throw', color: P.throw, rough: 0.95, albedo: T.knit.albedo, normal: T.knit.normal, normalScale: 1.1, sheen: { color: tone(P.throw, 1.25), rough: 0.7 } },
      mesh: drape({ x0: ox0 - 30, x1: ox1 + 30, z0: zt, z1: zt + (P.kids ? 360 : 440), y: top + 78, rc: 50, drop: Math.min(drop + 40, 260), sides: { left: true, right: true, foot: false }, thick: 20, tile: 260, folds: 18, seed: 13, step: 12 }) });
  }
  const glb = writeGlb(name, parts, { sku: bed.code, name, made: '16 Nov 2026', frame: `SKU Creator V2 ${version.generator_key} at the SKU's settings`, bedding: 'styling: mattress, comforter, pillows, cushions and throw are not sold with the bed' });
  const f = path.join(OUT, `${bed.file}.glb`); fs.writeFileSync(f, glb);
  const tri = parts.reduce((a, p) => a + p.mesh.idx.length / 3, 0);
  console.log(`  ${parts.length} meshes, ${Math.round(tri / 1000)}k triangles, ${(glb.length / 1e6).toFixed(1)} MB -> ${path.relative(process.cwd(), f)}`);
}
