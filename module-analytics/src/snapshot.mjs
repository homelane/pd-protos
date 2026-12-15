// Module Analytics: the snapshot (PD, 25 Nov 2026: "a separate platform where I can see the distribution and the details
// ... analytics of all the HomeLane modules and the DesignCafe modules, just the textual details, not the visual").
// Reads the Nucleus config dump as SKU Creator V2 staged it (its staging.sqlite, read-only) and the V2 ingest's decision
// for each module (decisions.sqlite), and writes one row per module to .data/modules.json. It reads only the module
// tables named below: never the dump's login tables (users, refresh_tokens, auth_login_attempts), and never a markup's
// value (which products price a module, not what they charge).
//   npm run snapshot
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
// SQLite loads only when the dump is read (snapshot, construct), never in the server, so the deployed build needs no dump
const DatabaseSync = function (...a) { return new (createRequire(import.meta.url)('node:sqlite').DatabaseSync)(...a); };

const ROOT = path.resolve(import.meta.dirname, '..');
export const STAGE = process.env.MA_STAGE ?? path.resolve(ROOT, '../SKU Creator V2/.data/nucleus/preprod-2026-11-06');
// where the built data lives: .data here, or the deployed copy's own folder (MA_DATA)
export const DATA = process.env.MA_DATA ?? path.join(ROOT, '.data');
export const OUT = path.join(DATA, 'modules.json');

/** a module's name less DesignCafe's mark, to find its HomeLane twin (V2's own rule, packages/nucleus/src/families.ts) */
export const lessDc = (s) => String(s).trim().toLowerCase().replace(/(^dc[-_ ]+|[-_ ]+dc$|[-_ ]dc[-_ ])/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** HomeLane, DesignCafe or Other, by the module's brand list */
export const groupOf = (brands) => (brands.includes('HOMELANE') ? 'HomeLane' : brands.includes('DC') ? 'DesignCafe' : 'Other');
const SUB = { HOMELANE: 'HomeLane', DC: 'DesignCafe', LUXE: 'Luxe', DEALER: 'Dealer', HLVALUE: 'HL Value', DOOWUP: 'Doowup', BRIGADE: 'Brigade', HLBRIGADE: 'HL Brigade' };

export function snapshot(stage = STAGE) {
  const db = new DatabaseSync(path.join(stage, 'staging.sqlite'), { readOnly: true });
  const all = (sql, ...p) => db.prepare(sql).all(...p);
  const manifest = JSON.parse(fs.readFileSync(path.join(stage, 'manifest.json'), 'utf8'));
  const day = String(manifest.completed ?? '').slice(0, 10);
  const byId = (rows, k) => new Map(rows.map((r) => [Number(r[k]), r]));

  const types = byId(all('select CTID, Name, IsWallMounted, IsCorner, IsTallCabinet, IsBaseCabinet, IsGola, IsSuspended, IsLoft, IsGProfile from cabinettypes'), 'CTID');
  const cst = byId(all('select CSTID, CTID, SCID from cabinetshuttertypes'), 'CSTID');
  const combos = byId(all('select SCID, Name from shuttercombinations'), 'SCID');
  const subtypes = byId(all('select STSID, Name from shuttersubtypes'), 'STSID');
  const cons = byId(all('select CCTID, TypeName, IsWardrobe, IsSliding, Sections, NumShutters, IsFiller from cabinetconstructiontypes'), 'CCTID');
  const cities = byId(all('select CityID, CityName from cities'), 'CityID');
  const products = byId(all('select PRID, Name from products'), 'PRID');
  const map = new Map(all('select CSubTID, Category, SubCategory from modulemap').map((r) => [Number(r.CSubTID), r]));

  const cityRows = new Map();
  for (const r of all('select CSubTID, CityID from citymodules where IsEnabled = 1')) { const k = Number(r.CSubTID); if (!cityRows.has(k)) cityRows.set(k, new Set()); cityRows.get(k).add(cities.get(Number(r.CityID))?.CityName ?? `city ${r.CityID}`); }
  const pricedCities = new Map(), pricedProducts = new Map();
  for (const r of all('select CSubTID, count(distinct CityID) n from variantmarkups group by CSubTID')) pricedCities.set(Number(r.CSubTID), Number(r.n));
  for (const r of all('select distinct CSubTID, PRID from variantmarkups')) { const k = Number(r.CSubTID); if (!pricedProducts.has(k)) pricedProducts.set(k, new Set()); pricedProducts.get(k).add(products.get(Number(r.PRID))?.Name ?? `product ${r.PRID}`); }
  const sizes = new Map();
  for (const r of all('select CSubTID, count(*) n, group_concat(distinct cast(Width as int)) w from cabinetsubtypesizes group by CSubTID')) sizes.set(Number(r.CSubTID), { n: Number(r.n), widths: String(r.w ?? '').split(',').filter(Boolean).map(Number).sort((a, b) => a - b) });

  let fates = new Map();
  const dec = path.join(stage, 'decisions.sqlite');
  if (fs.existsSync(dec)) { const d = new DatabaseSync(dec, { readOnly: true }); fates = new Map(d.prepare('select id, fate, rule, detail from module').all().map((r) => [Number(r.id), r])); d.close(); }

  const b = (x) => Number(x) === 1;
  const rows = all('select * from cabinetsubtypes order by CSubTID');
  const modules = rows.map((m) => {
    const id = Number(m.CSubTID), brands = String(m.Brands ?? '').split('|').map((s) => s.trim()).filter(Boolean);
    const end = String(m.EndDate ?? '').slice(0, 10), start = String(m.StartDate ?? '').slice(0, 10);
    const status = !b(m.IsEnabled) ? 'disabled' : end && end <= day ? 'ended' : 'live';
    const link = cst.get(Number(m.CSTID)), t = link ? types.get(Number(link.CTID)) : null, c = cons.get(Number(m.CCTID));
    const sz = sizes.get(id) ?? { n: 0, widths: [] };
    const features = [
      [m.AllowLights, 'Lights'], [m.HasLegs, 'Legs'], [m.IsCorner, 'Corner'], [m.AllowAccessories, 'Accessories'], [m.HasCounterTop, 'Counter top'],
      [m.IsShoji, 'Shoji'], [m.CabinetOnly, 'Cabinet only'], [m.ShutterOnly, 'Shutter only'], [m.JaaliDesign ? 1 : 0, 'Jaali'], [m.IsExposedPanel, 'Exposed panel'],
      [m.IsExposedAllSide, 'Exposed all sides'], [m.IsPartialEnable, 'Partly enabled'], [m.IsHingeHoleNotRequired, 'No hinge holes'], [m.GolaID ? 1 : 0, 'Gola'],
      [m.GProfileID ? 1 : 0, 'G-profile'], [m.DisableCYC, 'No choose-your-colour'],
    ].filter(([v]) => b(v)).map(([, n]) => n);
    const f = fates.get(id), mm = map.get(id);
    return {
      id, name: String(m.Name), remarks: String(m.Remarks ?? ''), more: String(m.AdditionalRemarks ?? ''),
      group: groupOf(brands), brands: brands.map((x) => SUB[x] ?? x), line: String(m.Brand ?? '') || '(none)',
      status, start: start || null, end: end || null, created: String(m.CreatedDate ?? '').slice(0, 10) || null, modified: String(m.ModifiedDate ?? '').slice(0, 10) || null,
      type: t ? String(t.Name) : '(none)',
      kind: t ? (b(t.IsLoft) ? 'Loft' : b(t.IsTallCabinet) ? 'Tall' : b(t.IsWallMounted) ? 'Wall' : b(t.IsSuspended) ? 'Suspended' : b(t.IsBaseCabinet) ? 'Base' : 'Other') : '(none)',
      shutters: link ? String(combos.get(Number(link.SCID))?.Name ?? '(none)') : '(none)',
      shutterSubtype: String(subtypes.get(Number(m.STSID))?.Name ?? '(none)'),
      construction: c ? { name: String(c.TypeName), wardrobe: b(c.IsWardrobe), sliding: b(c.IsSliding), sections: c.Sections == null ? null : Number(c.Sections), shutters: c.NumShutters == null ? null : Number(c.NumShutters), filler: b(c.IsFiller) } : null,
      size: {
        w: [Number(m.MinWidth), Number(m.MaxWidth)], h: [Number(m.MinHeight), Number(m.MaxHeight)], d: [Number(m.MinDepth), Number(m.MaxDepth)],
        free: { w: b(m.AllowNonStdWidth), h: b(m.AllowNonStdHeight), d: b(m.AllowNonStdDepth) },
        step: { w: Number(m.NSWidthStep), h: Number(m.NSHeightStep), d: Number(m.NSDepthStep) },
        standard: sz.n, widths: sz.widths.slice(0, 60), widthCount: sz.widths.length,
      },
      skirt: String(m.SkirtHeight ?? '') || null,
      features, uses: String(m.ApplicableFTs ?? '').split('|').map((s) => s.trim()).filter(Boolean),
      accessories: { min: Number(m.MinAccQty), max: Number(m.MaxAccQty) },
      category: mm ? String(mm.Category) : null, subcategory: mm ? String(mm.SubCategory) : null,
      cities: [...(cityRows.get(id) ?? [])].sort(), pricedCities: pricedCities.get(id) ?? 0, pricedBy: [...(pricedProducts.get(id) ?? [])].sort(),
      v2: f ? { fate: String(f.fate), rule: String(f.rule), detail: String(f.detail ?? '') } : null,
      twin: lessDc(m.Name),
    };
  });
  // twins: a DesignCafe module with a HomeLane module of its name (less the DC mark)
  const hlByName = new Map();
  for (const m of modules) if (m.group === 'HomeLane') { if (!hlByName.has(m.twin)) hlByName.set(m.twin, []); hlByName.get(m.twin).push(m.id); }
  const dcByName = new Map();
  for (const m of modules) if (m.group === 'DesignCafe') { if (!dcByName.has(m.twin)) dcByName.set(m.twin, []); dcByName.get(m.twin).push(m.id); }
  for (const m of modules) { const k = m.twin; m.twin = m.group === 'DesignCafe' ? (hlByName.get(k) ?? []) : m.group === 'HomeLane' ? (dcByName.get(k) ?? []) : []; }
  db.close();
  return { source: `Nucleus config dump (preprod), as SKU Creator V2 staged it: ${path.basename(stage)}`, dumped: day, made: new Date().toISOString(), count: modules.length, modules };
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const s = snapshot();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(s));
  const n = (g) => s.modules.filter((m) => m.group === g).length;
  console.log(`${s.count} modules (HomeLane ${n('HomeLane')}, DesignCafe ${n('DesignCafe')}, other ${n('Other')}) -> ${path.relative(process.cwd(), OUT)}`);
}
