// Every Nucleus module built from its own construction (PD, 25 Nov 2026: "visually construct all these modules"). Nucleus
// keeps each module's carcass as panel rows (a panel's size and place as formulas in W, H, D) and its fronts as its
// shutter subtype's rows; V2 already reads and evaluates both (packages/nucleus construction.ts and families.ts), so
// this runs V2's own code on V2's staged copy, read-only, at one reference size per module, and writes
// .data/construction.json. No prices: panels, fronts, flags and sizes only. Run with V2's tsx (npm run construct).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
// SQLite loads only when the dump is read (snapshot, construct), never in the server, so the deployed build needs no dump
const DatabaseSync = function (...a) { return new (createRequire(import.meta.url)('node:sqlite').DatabaseSync)(...a); };
import { STAGE } from './snapshot.mjs';

export const V2_DIR = process.env.MA_V2 ?? path.resolve(import.meta.dirname, '../../SKU Creator V2');
export const OUT = path.resolve(import.meta.dirname, '../.data/construction.json');
const MODULES = path.resolve(import.meta.dirname, '../.data/modules.json');

/** The size a module is drawn and read at: a typical size for its kind, inside its own ranges (a listed width if it
 *  has them). */
export const TYPICAL = { Base: { W: 600, H: 720, D: 560 }, Wall: { W: 600, H: 720, D: 300 }, Tall: { W: 600, H: 2100, D: 560 }, Loft: { W: 600, H: 400, D: 560 }, Suspended: { W: 600, H: 400, D: 400 } };
const clamp = (v, [a, b]) => Math.min(Math.max(v, a), b);
export function refSize(m) {
  const t = TYPICAL[m.kind] ?? TYPICAL.Base, s = m.size;
  const near = (list, v) => list.reduce((p, q) => (Math.abs(q - v) < Math.abs(p - v) ? q : p), list[0]);
  const W = s.widths?.length ? near(s.widths, clamp(t.W, s.w)) : clamp(t.W, s.w);
  return { W, H: clamp(t.H, s.h), D: clamp(t.D, s.d) };
}

const r1 = (n) => Math.round(n * 10) / 10;
const sq = (f) => String(f ?? '').replace(/\s+/g, '');
/** A panel inside the box rather than the box itself: a shelf, a partition, a drawer box, a tray. These go with the
 *  fronts as the set a card shows, so carcasses that differ only inside are one family. */
export const inside = (p) => !!p.row?.internal || /shelf|partition|drawer|shoe rack|tray|try bottom|dummy/i.test(`${p.name} ${p.type}`);
const hash = (x) => crypto.createHash('sha1').update(JSON.stringify(x)).digest('hex').slice(0, 12);

export async function construct() {
  const imp = (p) => import(pathToFileURL(path.join(V2_DIR, p)).href);
  const { constructionRows, evaluate } = await imp('packages/nucleus/src/construction.ts');
  const { draftSpecs } = await imp('packages/nucleus/src/families.ts');
  const { evalFormula } = await imp('packages/geometry/src/formula.ts');
  const { modules } = JSON.parse(fs.readFileSync(MODULES, 'utf8'));
  const st = new DatabaseSync(path.join(STAGE, 'staging.sqlite'), { readOnly: true });
  const cct = new Map(st.prepare('select CSubTID, CCTID, CabinetOnly, ShutterOnly from cabinetsubtypes').all().map((r) => [Number(r.CSubTID), r]));
  const rows = constructionRows(st);
  const specs = draftSpecs(st, new Set(modules.map((m) => m.id)), 'preprod-2026-11-06');
  st.close();

  const out = {};
  for (const m of modules) {
    const c = cct.get(m.id), spec = specs.get(m.id), size = refSize(m);
    const vars = { W: size.W, H: size.H, D: size.D, T: 18, F: 100, S: 0 };
    const pr = rows.get(Number(c?.CCTID)) ?? [];
    const ev = evaluate(pr, size);
    // the fronts at the kind's typical size too, so two modules' fronts compare at one size (HomeLane against DesignCafe)
    const tv = { ...(TYPICAL[m.kind] ?? TYPICAL.Base), T: 18, F: 100, S: 0 };
    const stdFronts = [];
    for (const f of spec?.fronts ?? []) {
      if (/^ns$/i.test(f.type) || /no shutter/i.test(f.name)) continue;
      const v = [f.w, f.h, f.x, f.z].map((x) => (sq(x) === '' ? 0 : evalFormula(x, tv)));
      if (v.every((n) => Number.isFinite(n)) && v[0] > 0 && v[1] > 0) stdFronts.push([f.name, f.type, r1(v[0]), r1(v[1]), r1(v[2]), r1(v[3])]);
    }
    // each front's widths and heights over the module's own size range (PD, 26 Nov 2026: the facades listed with the
    // dimensions possible): its formulas evaluated at every corner of the range, the smallest and largest kept
    const frontSizes = [];
    const ends = (a, list) => (list?.length ? [Math.min(...list), Math.max(...list)] : a);
    const corners = [];
    for (const W of ends(m.size.w, m.size.widths)) for (const H of m.size.h) for (const D of m.size.d) corners.push({ W, H, D, T: 18, F: 100, S: 0 });
    for (const f of spec?.fronts ?? []) {
      if (/^ns$/i.test(f.type) || /no shutter/i.test(f.name)) continue;
      const ws = [], hs = [];
      for (const v of corners) { const w = sq(f.w) === '' ? 0 : evalFormula(f.w, v), h = sq(f.h) === '' ? 0 : evalFormula(f.h, v); if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) { ws.push(w); hs.push(h); } }
      if (ws.length) frontSizes.push([f.name, f.type, Math.round(Math.min(...ws)), Math.round(Math.max(...ws)), Math.round(Math.min(...hs)), Math.round(Math.max(...hs))]);
    }
    const fronts = [], fskip = [];
    for (const f of spec?.fronts ?? []) {
      if (/^ns$/i.test(f.type) || /no shutter/i.test(f.name)) continue;
      const v = [f.w, f.h, f.x, f.z].map((x) => (sq(x) === '' ? 0 : evalFormula(x, vars)));
      if (v.some((n) => !Number.isFinite(n)) || v[0] <= 0 || v[1] <= 0) { fskip.push(`${f.name}: ${[f.w, f.h, f.x, f.z].join(', ')}`); continue; }
      fronts.push([f.name, f.type, r1(v[0]), r1(v[1]), r1(v[2]), r1(v[3])]);
    }
    // the construction as written (formulas, not names), so two modules built the same way share a key at every size
    const carcassKey = hash(pr.filter((r) => !r.leg).map((r) => [r.type, r.thickness, sq(r.w), sq(r.h), sq(r.d), sq(r.x), sq(r.y), sq(r.z), r.glass, r.internal]).map((x) => JSON.stringify(x)).sort());
    const frontKey = hash((spec?.fronts ?? []).filter((f) => !/^ns$/i.test(f.type)).map((f) => [f.type, sq(f.w), sq(f.h), sq(f.x), sq(f.z)]).map((x) => JSON.stringify(x)).sort());
    out[m.id] = {
      size, cct: Number(c?.CCTID) || null, construction: spec?.construction ?? '', combo: spec?.front_combo ?? '', flags: spec?.flags ?? {},
      skirt: spec?.skirt_mm ?? null, cabinetOnly: Number(c?.CabinetOnly) === 1, shutterOnly: Number(c?.ShutterOnly) === 1,
      // [name, type, board, w, h, d, x, y, z]: x left to right, y from the back towards the front (negative), z up
      panels: ev.panels.map((p) => [p.name, p.type, p.thickness, r1(p.w), r1(p.h), r1(p.d), r1(p.x), r1(p.y), r1(p.z)]),
      legs: pr.filter((r) => r.leg).length,
      // [name, type, w, h, x, z] on the front face
      fronts,
      skipped: [...ev.skipped.map((s) => `${s.name}: ${s.why}`), ...fskip],
      carcassKey, frontKey, readKey: hash([carcassKey, frontKey, m.kind]),
      // the carcass at its kind's typical size, unclamped, so two carcasses can be compared at the same size (near-identical
      // carcasses merge into one family): [name, type, board, w, h, d, x, y, z, inside (1: a shelf, partition or drawer box)]
      stdFronts,
      // [name, type, width min, width max, height min, height max] over the module's size range
      frontSizes,
      std: evaluate(pr, { ...(TYPICAL[m.kind] ?? TYPICAL.Base) }).panels.map((p) => [p.name, p.type, p.thickness, r1(p.w), r1(p.h), r1(p.d), r1(p.x), r1(p.y), r1(p.z), inside(p) ? 1 : 0]),
    };
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ made: new Date().toISOString(), sizeRule: 'a typical size for its kind, inside its own ranges', modules: out }));
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t = Date.now(), out = await construct(), v = Object.values(out);
  const keys = (k) => new Set(v.map((x) => x[k])).size;
  console.log(`${v.length} modules built in ${((Date.now() - t) / 1000).toFixed(1)} s: ${v.filter((x) => x.panels.length).length} with panels, ${v.filter((x) => x.fronts.length).length} with fronts, ${v.filter((x) => x.skipped.length).length} with a part skipped`);
  console.log(`${keys('carcassKey')} distinct carcasses, ${keys('frontKey')} distinct front sets, ${keys('readKey')} distinct constructions to read`);
}
