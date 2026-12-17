// The real beds into SKU Creator V2 (PD, 23 Nov 2026: "let V2 keep uploaded GLBs and swap in real beds"): each of V2's
// live beds made real at the level SpaceCraft draws (light: it opens in a browser, a home holds several), checked by
// the bed rulebook, and uploaded to V2 as "3D Studio", where it is shown in place of V2's own model. A bed that fails a
// must, or whose footprint strays from V2's own model of it (the frame is V2's design, so it should not), is not sent.
// V2 keeps each upload as a change in its Activity: undone there, the bed shows V2's own model again.
//   npm run real:push                  every live bed not yet showing this revision's real model
//   npm run real:push -- <code> ...    those beds only
//   npm run real:push -- --dry         made and checked, nothing sent
//   npm run real:push -- --room <code> at the room level (a carved frame over the light level's budget)
import fs from 'node:fs';
import path from 'node:path';
import * as v2 from '../../src/v2.ts';
import { beds, model } from '../../src/server.ts';
import { BED_RULES_VERSION, type Level } from './rules.ts';

const args = process.argv.slice(2), dry = args.includes('--dry'), codes = args.filter((a) => !a.startsWith('--'));
// the light level by default; --room for a bed whose detail (a carved sheesham frame) is over the light level's budget
const LEVEL: Level = args.includes('--room') ? 'room' : 'light';
const DATA = path.resolve(import.meta.dirname, '../../.data'), SENT = path.join(DATA, 'pushed.json');
const sent = fs.existsSync(SENT) ? JSON.parse(fs.readFileSync(SENT, 'utf8')) as Record<string, string> : {};
// the real bed's size, from its own file (the studio's writer: metres, no node transforms, each POSITION with its min and max)
const box = (glb: Buffer) => {
  const j = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12))) as { accessors: { min?: number[]; max?: number[] }[]; meshes: { primitives: { attributes: { POSITION: number } }[] }[] };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const m of j.meshes) for (const p of m.primitives) { const a = j.accessors[p.attributes.POSITION]; for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], a.min![i]); hi[i] = Math.max(hi[i], a.max![i]); } }
  return { w: (hi[0] - lo[0]) * 1000, h: (hi[1] - lo[1]) * 1000, d: (hi[2] - lo[2]) * 1000 };
};
// V2's own model of the bed, as its 3D platform measured it
const ownSize = async (sku: string) => (await v2.modelItem(sku)).kept.find((k) => !k.generator_key.startsWith('upload:') && k.report?.bounds_mm?.w)?.report.bounds_mm ?? null;

const all = await beds();
const want = codes.length ? all.filter((r) => codes.includes(r.code)) : all;
if (codes.length && want.length < codes.length) console.log('not live beds in V2:', codes.filter((c) => !all.some((r) => r.code === c)).join(', '));
let up = 0, same = 0, failed = 0, strayed = 0;
const t0 = Date.now();
for (const [i, r] of want.entries()) {
  const k = await model(r, 'real', LEVEL);
  const dir = path.dirname(path.join(DATA, 'models', r.sku_id.replace(/[^\w-]/g, '_'), 'x'));
  const file = fs.readdirSync(dir).map((d) => path.join(dir, d)).filter((d) => d.includes(`real-${LEVEL}-`) && fs.existsSync(path.join(d, 'report.json')))
    .map((d) => ({ d, k: JSON.parse(fs.readFileSync(path.join(d, 'report.json'), 'utf8')) })).find((x) => x.k.version_id === r.version_id && x.k.rev === k.rev)?.d;
  const glb = fs.readFileSync(path.join(file!, 'model.glb'));
  const tag = `${r.version_id}|${k.rev}|${LEVEL}`;
  if (!k.ok) { failed++; console.log(`  ${r.code}: fails ${(k.rules ?? []).filter((x) => !x.ok && x.severity === 'must').map((x) => x.id).join(', ')}; not sent`); continue; }
  // the footprint against V2's own model of the bed: the same frame, so the same place on the floor (bedding may hang a little over)
  const real = box(glb), o = await ownSize(r.sku_id);
  if (o) {
    const grow = [real.w - o.w, real.d - o.d];
    if (grow.some((x) => x < -40 || x > 220)) { strayed++; console.log(`  ${r.code}: strays from V2's model (${Math.round(real.w)} x ${Math.round(real.d)} mm against ${Math.round(o.w)} x ${Math.round(o.d)}); not sent`); continue; }
  }
  if (sent[r.sku_id] === tag) { same++; continue; }
  if (dry) { console.log(`  ${r.code}: ready, ${(glb.length / 1e6).toFixed(1)} MB, ${Math.round(real.w)} x ${Math.round(real.d)} x ${Math.round(real.h)} mm`); continue; }
  const res = await v2.upload({ sku: r.sku_id, version_id: r.version_id, glb: glb.toString('base64'), source: '3D Studio', ok: k.ok,
    reason: `real bed, bed rulebook ${BED_RULES_VERSION}, ${LEVEL} level`,
    report: { checks: [...k.checks, ...(k.rules ?? []).map((x) => ({ id: x.id, ok: x.ok || x.severity !== 'must', what: x.what }))], bounds_mm: { w: Math.round(real.w), d: Math.round(real.d), h: Math.round(real.h) }, triangles: k.triangles } });
  sent[r.sku_id] = tag; up++;
  fs.writeFileSync(SENT, JSON.stringify(sent, null, 1));
  if ((i + 1) % 20 === 0 || i === want.length - 1) console.log(`${i + 1}/${want.length}  ${up} sent, ${same} already, ${failed} failing, ${strayed} strayed  (${Math.round((Date.now() - t0) / 1000)} s; last ${r.code} ${res.hash.slice(0, 8)})`);
}
console.log(JSON.stringify({ beds: want.length, sent: up, already: same, failing: failed, strayed, dry, level: LEVEL, s: Math.round((Date.now() - t0) / 1000) }));
