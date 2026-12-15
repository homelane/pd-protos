// A bed dressed to look real (PD, 16 Nov 2026: "I need the bed to look very real, so have sufficient puff. It needs to
// have a comforter as a cover on top of it, and the texture and the material need to look as real as possible"; made a
// studio function 18 Nov 2026 so any bed can be dressed, not only the first three). The frame is the item's own geometry
// (its design type at its settings, its bedding off), every part rebuilt at high detail: cushions rounded and puffed,
// tufted pads domed, posts and buttons turned. On the bed's own mattress platform: a mattress in a fitted sheet, a
// quilted comforter draped over it with folds to its hem and turned down at the head, sleeping pillows with pinched
// corners, cushions, a knitted throw. Materials: velvet with its sheen, cotton and linen weaves, the comforter's
// quilting, a chunky knit; textures generated seamless at 1024 px. Nothing here is a Claude call.
import { buildGeometry, type Part } from '../../geometry/index.ts';
import { cylinder, drape, merge, pad, pillow, place, roundedBox, tube, type Mesh } from './mesh.ts';
import { knit, quilt, starPrint, velvet, weave, type MapSet, type Tex } from './tex.ts';
import { writeGlb, type Mat } from './glb.ts';
import { bakeAo } from './ao.ts';
import { fabric, hasScans, quilted, type Fabric } from '../fabrics.ts';
import { BED, BED_RULES_VERSION, checkBed, type BedFacts, type Level, type RuleResult } from './rules.ts';

export type Palette = { sheet: string; comforter: string; comforterBack: string; pillow: string; cushions: [string, string]; throw: string | null; kids?: boolean };
const TEX = new Map<number, Record<'velvet' | 'cotton' | 'linen' | 'quilt' | 'knit', MapSet>>();
const textures = (px = 1024) => { const n = Math.min(1024, px); if (!TEX.has(n)) TEX.set(n, { velvet: velvet(n), cotton: weave(n, 140, false), linen: weave(n, 90, true), quilt: quilt(n), knit: knit(n) }); return TEX.get(n)!; };
export const tone = (hex: string, k: number) => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
const sig = (p: Part) => `${p.shape}|${p.size.map((v) => Math.round(v)).join(',')}|${p.at.map((v) => Math.round(v)).join(',')}`;

/** Bedding that goes with a frame's colour, when none is chosen: warm neutrals, the cushions and throw a step deeper. */
export function paletteFor(frame: string, kids = false): Palette {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(frame.slice(i, i + 2), 16)), light = (r + g + b) / 3 > 150;
  if (kids) return { sheet: '#dde7ef', comforter: '#ffffff', comforterBack: '#e9eef2', pillow: '#f0e3b8', cushions: ['#2f4a7a', '#e2b24a'], throw: '#e0ad48', kids: true };
  return light
    ? { sheet: '#ebe4d9', comforter: '#e2cdbd', comforterBack: '#ede1d4', pillow: '#eee6db', cushions: ['#c99f97', '#a7b39a'], throw: '#aab49d' }
    : { sheet: '#e3dacb', comforter: '#cdbca2', comforterBack: '#e0d4c1', pillow: '#e8dfd0', cushions: ['#8e4a2b', '#b1822f'], throw: '#94512f' };
}

/** The frame's main upholstery colour (the most used fabric colour of its parts), for a palette that goes with it. */
export function frameColour(version: Record<string, unknown>): string {
  const ir = buildGeometry(version as never, { dressing: false } as never), n = new Map<string, number>();
  for (const p of ir?.parts ?? []) if (!p.hidden && p.color && p.finish === 'fabric') n.set(String(p.color), (n.get(String(p.color)) ?? 0) + p.size[0] * p.size[1]);
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '#8a7a68';
}
/** a bed by its design type */
export const isBed = (generator: string | null | undefined) => /^furniture\.(hlBed|bedRecipe)@/.test(generator ?? '');

export interface Dressed { glb: Uint8Array; facts: BedFacts; rules: RuleResult[] }
/** The bed as a GLB, dressed by the rulebook (rules.ts): its version as V2 holds it, its code and name; with what it
 *  made (facts) and every rule checked against it. */
export function dressBed(version: Record<string, unknown>, code: string, name: string, palette: Palette, log: (s: string) => void = () => {}, level: Level = 'full'): Dressed {
  // at the level's detail, then lower until it is within the level's budget
  const lv = BED.levels[level];
  let d: Dressed | null = null;
  for (const detail of BED.detail) {
    d = dressAt(version, code, name, palette, log, detail, level);
    if (d.facts.triangles <= lv.maxTriangles && d.facts.bytes <= lv.maxMb * 1e6) return d;
    log(`  over the budget at detail ${detail}: ${Math.round(d.facts.triangles / 1000)}k triangles, ${(d.facts.bytes / 1e6).toFixed(1)} MB; drawn again`);
  }
  return d!;
}

function dressAt(version: Record<string, unknown>, code: string, name: string, palette: Palette, log: (s: string) => void, frameDetail: number, level: Level): Dressed {
  const lv = BED.levels[level], px = lv.texPx, detail = frameDetail * lv.frame, bd = lv.bedding;
  const T = textures(px);
  // scanned fabrics when they are on this Mac (npm run real:fetch), else the generated ones; each with the size its
  // texture repeats at, in mm, for the parts' UVs
  const scans = hasScans();
  const fab = (id: string): Fabric | null => (scans ? fabric(id, px) : null);
  type Look = { mat: (n: string, c: string) => Mat; tile: number; scan: string | null; scanMm: number | null };
  const used = new Map<Mat, { scan: string | null; tileMm: number; scanMm: number | null }>();
  const look = (id: string, gen: { set: { albedo: Tex; normal: Tex }; ns: number; tile: number }, o: { rough?: number; ns?: number; sheen?: (c: string) => { color: string; rough: number } }): Look => {
    const f = fab(id);
    const reg = (m: Mat, tile: number) => { used.set(m, { scan: f ? id : null, tileMm: tile, scanMm: f ? f.mm : null }); return m; };
    return f
      ? { tile: f.mm, scan: id, scanMm: f.mm, mat: (n, c) => reg({ name: n, color: c, rough: o.rough ?? 1, albedo: f.albedo, normal: f.normal, normalScale: o.ns ?? 1, orm: f.orm, aoStrength: 0.9, sheen: o.sheen?.(c) }, f.mm) }
      : { tile: gen.tile, scan: null, scanMm: null, mat: (n, c) => reg({ name: n, color: c, rough: 0.8, albedo: gen.set.albedo, normal: gen.set.normal, normalScale: gen.ns, sheen: o.sheen?.(c) }, gen.tile) };
  };
  const VELVET = look('velour_velvet', { set: T.velvet, ns: 0.28, tile: 160 }, { rough: 0.95, ns: 0.9, sheen: (c) => ({ color: tone(c, 2.1), rough: 0.36 }) });
  const SATEEN = look('stretch_poplin', { set: T.cotton, ns: 0.5, tile: 140 }, { rough: 0.9, ns: 0.8, sheen: (c) => ({ color: tone(c, 1.12), rough: 0.55 }) });
  const TEDDY = look('curly_teddy_natural', { set: T.velvet, ns: 0.4, tile: 160 }, { rough: 1, ns: 1.1, sheen: (c) => ({ color: tone(c, 1.2), rough: 0.7 }) });
  // a chunky knit throw: its loops are bigger than any scan's, so it keeps the generated knit (its loops in relief)
  const KNIT: Look = { tile: 260, scan: null, scanMm: null, mat: (n, c) => ({ name: n, color: c, rough: 0.95, albedo: T.knit.albedo, normal: T.knit.normal, normalScale: 1.1, sheen: { color: tone(c, 1.25), rough: 0.7 } }) };
  const velvetMat = VELVET.mat;
  const ir = buildGeometry(version as never), bare = buildGeometry(version as never, { dressing: false } as never)!;
  if (!ir || !bare) throw new Error(`${code}: its design type drew nothing`);
  const bareSig = new Set(bare.parts.map(sig)), dressing = ir.parts.filter((p) => !bareSig.has(sig(p)));
  const M = dressing.find((p) => p.shape === 'cushion' && Math.round(p.size[1]) === 190);
  if (!M) throw new Error(`${code}: no mattress in its dressing`);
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
    const tileF = p.finish === 'fabric' ? VELVET.tile : 200; let m: Mesh | null = null;
    if (p.shape === 'cushion') m = roundedBox(p.size as never, Math.max(4, p.radius ?? 12), { puff: (p.crown ?? 0) + Math.min(10, Math.min(...p.size) * 0.06), tile: tileF, step: 22 / detail });
    else if (p.shape === 'box') m = roundedBox(p.size as never, Math.min(3, Math.min(...p.size) / 3), { tile: tileF, step: 60 / detail });
    else if (p.shape === 'extrude' && p.profile) { const d = p.size[2]; m = pad(p.profile.outer as never, d, { round: p.finish === 'fabric' ? Math.min(d * 0.55, 30) : Math.min(3, d / 3), puff: p.finish === 'fabric' ? Math.min(28, d * 0.45) : 0, tile: tileF, detail }); }
    else if (p.shape === 'cylinder') { m = cylinder(p.size[0], p.axis === 'z' ? p.size[2] > p.size[1] ? p.size[2] : p.size[1] : p.size[1], Math.max(16, Math.round(48 * detail))); if (p.axis === 'z') m = place(m, [0, 0, 0], [90, 0, 0]); else if (p.axis === 'x') m = place(m, [0, 0, 0], [0, 0, 90]); }
    else if (p.shape === 'tube' && p.path) { m = tube(p.path as never, p.size[0]); }
    if (!m) continue;
    m = place(m, p.at as never, (p.rot ?? [0, 0, 0]) as never);
    parts.push({ name: `Frame ${p.cut?.name ?? p.id}`, mesh: m, mat: matFor(p) });
  }
  // ---- the bedding on its platform ----
  const P = palette, [mw, , md] = M.size, [mx, my, mz] = M.at, top = my + 95 + 6, mz0 = mz - md / 2, mz1 = mz + md / 2;
  const sheet: Mat = SATEEN.mat('Fitted sheet, cotton sateen', P.sheet);
  parts.push({ name: 'Mattress in its fitted sheet', mesh: place(roundedBox([mw, BED.mattress.thickMm, md], BED.mattress.cornerMm, { puff: 6, topPuff: 12, tile: SATEEN.tile, step: 20 / bd, wrinkle: 2.5, seed: 4 }), [mx, my + 6, mz]), mat: sheet });
  // the comforter is bigger than the mattress: each side's edge just outside whatever of the frame stands beneath it
  // (the bed box, corner posts), so it falls clear of them, its full drop (to about a hand above the floor at most)
  let ox0 = mx - mw / 2 - 10, ox1 = mx + mw / 2 + 10, oz1 = mz1 + 10;
  const below: Part[] = [];
  for (const p of bare.parts) {
    const [sx, sy, sz] = p.size, [ax, ay, az] = p.at;
    if (az + sz / 2 < mz0 + 250 || ay - sy / 2 > top) continue;                     // the headboard's end; anything above the mattress
    ox0 = Math.min(ox0, ax - sx / 2 - BED.comforter.clearMm); ox1 = Math.max(ox1, ax + sx / 2 + BED.comforter.clearMm); oz1 = Math.max(oz1, az + sz / 2 + BED.comforter.clearMm);
    below.push(p);
  }
  // (a made bed's fall: past the mattress and over the top of the bed box, its upholstery showing below)
  const double = !P.kids && mw >= BED.doubleFromMm, floorY = Math.min(...bare.parts.filter((p) => !p.hidden).map((p) => p.at[1] - p.size[1] / 2));
  const drop = Math.min(double ? BED.comforter.dropMm.double : BED.comforter.dropMm.single, top - floorY - BED.comforter.hemAboveFloorMm);
  log(`  mattress ${Math.round(mw)} x ${Math.round(md)}, top ${Math.round(top)}; comforter ${Math.round(ox1 - ox0)} x ${Math.round(oz1 - (mz0 + md * 0.3))}, drop ${drop}`);
  const zs = mz0 + md * BED.comforter.turnDownAt;
  // the comforter: its quilting's stitch lines and the cover's weave in one normal map (fabrics.ts quilted), the quilt
  // cells (geometry) puffed between them
  const quiltMm = P.kids ? BED.comforter.quiltMm.kids : BED.comforter.quiltMm.adult;
  const Q = scans ? quilted('terlenka', quiltMm, px) : null;
  const comforterMat: Mat = Q
    ? { name: P.kids ? 'Comforter, star print cotton, quilted' : 'Comforter, cotton, quilted', color: P.kids ? '#ffffff' : P.comforter, rough: 1, albedo: P.kids ? starPrint(Math.min(1024, px), [142, 182, 220], [238, 186, 72]) : Q.albedo, normal: Q.normal, normalScale: 1, orm: Q.orm, aoStrength: 0.9, sheen: { color: P.kids ? '#e8eef4' : tone(P.comforter, 1.12), rough: 0.55 } }
    : P.kids
    ? { name: 'Comforter, star print cotton, quilted', color: '#ffffff', rough: 0.88, albedo: starPrint(Math.min(1024, px), [142, 182, 220], [238, 186, 72]), normal: T.quilt.normal, normalScale: 0.9, sheen: { color: '#e8eef4', rough: 0.55 } }
    : { name: 'Comforter, cotton, quilted', color: P.comforter, rough: 0.9, albedo: T.quilt.albedo, normal: T.quilt.normal, normalScale: 0.9, sheen: { color: tone(P.comforter, 1.12), rough: 0.55 } };
  const quiltTile = Q ? Q.mm : 520;
  parts.push({ name: 'Comforter', mat: comforterMat, mesh: drape({ x0: ox0, x1: ox1, z0: zs, z1: oz1, y: top, rc: 60, drop, sides: { left: true, right: true, foot: true }, thick: BED.comforter.loftMm, quiltMm, quiltPuff: 12, tile: quiltTile, folds: 24, seed: 7, step: 14 / bd }) });
  // turned down at the head: the roll and the reverse lying back toward the foot
  const back: Mat = SATEEN.mat('Comforter reverse, cotton', P.comforterBack);
  parts.push({ name: 'Comforter turned down', mat: back, mesh: merge(
    place(roundedBox([mw - 10, 26, 300], 12, { puff: 7, tile: SATEEN.tile, step: 14 / bd, wrinkle: 3, seed: 2 }), [mx, top + 52 + 14, zs + 150]),
    // the fold itself: a soft bolster across the bed, its rounded ends within the comforter's width
    place(roundedBox([mw - 10, 64, 70], 31, { puff: 3, tile: SATEEN.tile, step: 12 / bd, wrinkle: 2, seed: 5 }), [mx, top + 36, zs + 4])) });
  // pillows where the bed design leans them, and cushions in front of them
  const pillowMat: Mat = SATEEN.mat('Pillowcases, cotton sateen', P.pillow);
  const pills = !double || P.kids ? [{ ...pillowsIR[0], size: [Math.min(BED.pillow.kidsMaxWidthMm, mw - 160), 400, 150], at: [mx, pillowsIR[0].at[1], pillowsIR[0].at[2]] }] : pillowsIR;
  // propped as the design poses them, held within the rulebook's lean
  const leanOf = (q: { rot?: number[] }) => Math.max(BED.pillow.leanRange[0], Math.min(BED.pillow.leanRange[1], Math.abs((q.rot ?? [-66])[0])));
  pills.forEach((q, i) => parts.push({ name: `Pillow ${i + 1}`, mat: pillowMat, mesh: place(pillow(q.size[0], q.size[1], q.size[2] + BED.pillow.fillMm, { seed: 3 + i, tile: SATEEN.tile, creases: 1, res: Math.pow(bd, 0.75) }), [q.at[0], q.at[1] + 8, q.at[2] + 6] as never, [-leanOf(q), (q.rot ?? [0, 0, 0])[1] ?? 0, (q.rot ?? [0, 0, 0])[2] ?? 0] as never) }));
  const lean = -leanOf(pillowsIR[0]), cz = pillowsIR[0].at[2] + 170;
  const [c1, c2, c3] = BED.cushion.double;
  const cush = !double || P.kids ? [{ x: mx + mw * 0.12, w: BED.cushion.single[0], c: P.cushions[0] }] : [{ x: mx - mw * 0.2, w: c1, c: P.cushions[0] }, { x: mx + mw * 0.2, w: c2, c: P.cushions[1] }, { x: mx, w: c3, c: P.cushions[0] }];
  cush.forEach((c, i) => parts.push({ name: `Cushion ${i + 1}`, mat: i === 2 ? TEDDY.mat(`Cushion teddy fleece ${c.c}`, c.c) : velvetMat(`Cushion velvet ${c.c}`, c.c), mesh: place(pillow(c.w, c.w, BED.cushion.thickMm, { seed: 11 + i, pinch: 3.2, tile: i === 2 ? TEDDY.tile : VELVET.tile, dent: 0.05, creases: 0.7, res: Math.pow(bd, 0.75) }), [c.x, top + 70 + c.w * 0.42, cz + i * 60 + (i === 2 ? 90 : 0)], [lean + 10, i === 2 ? 0 : (i ? -6 : 6), i === 2 ? 0 : (i ? -3 : 3)]) }));
  // the throw across the foot, over the comforter
  const zt0 = mz1 - (double && !P.kids ? BED.throw.fromFootMm.double : BED.throw.fromFootMm.single);
  if (P.throw) {
    const zt = mz1 - (double && !P.kids ? BED.throw.fromFootMm.double : BED.throw.fromFootMm.single);
    parts.push({ name: 'Throw, knit', mat: KNIT.mat('Knit throw', P.throw),
      mesh: drape({ x0: ox0 - 30, x1: ox1 + 30, z0: zt, z1: zt + (double && !P.kids ? BED.throw.depthMm.double : BED.throw.depthMm.single), y: top + 78, rc: 50, drop: Math.min(drop + 40, 260), sides: { left: true, right: true, foot: false }, thick: 20, tile: KNIT.tile, folds: 18, seed: 13, step: 12 / bd }) });
  }
  // the room's soft light, baked: creases, gaps and the turn-down's shadow
  bakeAo(parts.map((p) => p.mesh), { cell: BED.shading.cellMm / Math.min(1, Math.max(0.5, bd)), reach: BED.shading.reachMm, strength: BED.shading.strength });
  const glb = writeGlb(name, parts, { sku: code, name, made: new Date().toISOString().slice(0, 10), frame: `its design type ${version.generator_key} at the SKU's settings (SKU Creator V2's item, the 3D Studio's geometry)`, bedding: 'styling: mattress, comforter, pillows, cushions and throw are not sold with the bed', rules: BED_RULES_VERSION, level });
  // what was made, measured, for the rulebook
  const clear = below.length ? Math.min(...below.map((p) => Math.min(p.at[0] - p.size[0] / 2 - ox0, ox1 - (p.at[0] + p.size[0] / 2), oz1 - (p.at[2] + p.size[2] / 2)))) : BED.comforter.clearMm;
  const fabricOf = (m: Mat) => used.get(m)?.scan ?? 'generated';
  const facts: BedFacts = {
    rules: BED_RULES_VERSION, level, code, double, kids: !!P.kids, floorY,
    // (detail below 1 when the full one was over the budget)
    frame: { fromV2: true, restyled: false, upholstery: [...mats.values()].filter((m) => used.has(m)).map(fabricOf), platformW: M.size[0], platformD: M.size[2] },
    mattress: { w: mw, d: md, thick: BED.mattress.thickMm, fabric: fabricOf(sheet), colour: P.sheet },
    comforter: { clearOfFrame: clear, drop, hemAboveFloor: top - drop - floorY, turnDownAt: (zs - mz0) / md, quiltMm, colour: P.kids ? '#ffffff' : P.comforter, printed: !!P.kids, fabric: Q ? 'terlenka' : 'generated' },
    pillows: pills.map((q) => ({ w: q.size[0], h: q.size[1], t: q.size[2] + BED.pillow.fillMm, lean: leanOf(q), pipingOnSeam: true, creases: true, hollow: true, fabric: fabricOf(pillowMat), colour: P.pillow })),
    cushions: cush.map((c, i) => ({ w: c.w, fabric: i === 2 ? (TEDDY.scan ?? 'generated') : (VELVET.scan ?? 'generated'), colour: c.c })),
    throw: P.throw ? { fromFoot: mz1 - zt0, depth: double && !P.kids ? BED.throw.depthMm.double : BED.throw.depthMm.single, overComforter: true, fabric: 'chunky knit (generated)' } : null,
    fabrics: parts.map((p) => ({ part: p.name, scan: used.get(p.mat)?.scan ?? (p.mat === comforterMat && Q ? 'terlenka' : null), tileMm: used.get(p.mat)?.tileMm ?? (p.mat === comforterMat ? quiltTile : 0), scanMm: used.get(p.mat)?.scanMm ?? null, sheen: !!p.mat.sheen || (p.name.startsWith('Frame') && !/fabric/i.test(p.mat.name) && !/Upholstery/.test(p.mat.name)) })),
    shading: { baked: true, smoothed: true },
    triangles: parts.reduce((a, p) => a + p.mesh.idx.length / 3, 0), bytes: glb.length, styling: true,
  };
  return { glb, facts, rules: checkBed(facts, frameColour(version)) };
}
