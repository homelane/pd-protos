// Nucleus Pricing: what both brands' snapshots share, so HomeLane's dump and DesignCafe's export come out in one shape.
//   The names behind Nucleus's ids, from the config dump as SKU Creator V2 staged it (read-only; never a login or
//   credential table). Both brands' ids are in that one config: DesignCafe's modules, products and inputs are rows of
//   the same tables as HomeLane's.
//   Input prices: each kind of input, each item's name and group.
//   Markups (multipliers on cost): summarised by version and, in the current version, by each key, with placeholder
//   markups (below 1x or above 10x) counted apart and never averaged in.
import { createRequire } from 'node:module';

/** a row of a name map, through f, or null when the config has no such id */
export const nm = (m, id, f) => { const r = m?.get(String(id)); return r ? f(r) : null; };

const r4 = (n) => (n == null ? null : Math.round(n * 10000) / 10000);
/** a set of markups as its count, median, 10th and 90th percentile, lowest and highest (sorted once) */
export function stat(a) {
  if (!a.length) return { n: 0, median: null, p10: null, p90: null, min: null, max: null };
  const s = Float64Array.from(a).sort(), at = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))], m = s.length >> 1;
  return { n: s.length, median: r4(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2), p10: r4(at(0.1)), p90: r4(at(0.9)), min: r4(s[0]), max: r4(s[s.length - 1]) };
}

/** the names behind the ids, from the staged config (read-only) */
export function names(stage) {
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  const d = new DatabaseSync(stage, { readOnly: true });
  const all = (sql) => d.prepare(sql).all();
  const map = (rows, k) => new Map(rows.map((r) => [String(r[k]), r]));
  const n = {
    city: map(all('select CityID, CityName from cities'), 'CityID'),
    room: map(all('select RID, Name from rooms'), 'RID'),
    product: map(all('select PRID, RID, Name from products'), 'PRID'),
    module: map(all('select CSubTID, Name from cabinetsubtypes'), 'CSubTID'),
    core: map(all('select CMID, CMName, Make from corematerials'), 'CMID'),
    coreRate: map(all('select CMRID, CMID, Color, Thickness, FinishType, Brands, IsEnabled from corematerialrates'), 'CMRID'),
    finishType: map(all('select FTID, Name, DisplayName from finishtypes'), 'FTID'),
    series: map(all('select FTSID, Name, FTID, Thickness, Unit from finishtypeseries'), 'FTSID'),
    shade: map(all('select FTSSID, Name, Make from finishtypeseriesshades'), 'FTSSID'),
    edge: map(all('select EBID, EBName, Colour, Thickness, Width, Make from edgebandings'), 'EBID'),
    glass: map(all('select GId, Name, Type, Thickness, Make from glasses'), 'GId'),
    handle: map(all('select HandleID, Name, Make from handles'), 'HandleID'),
    hardware: map(all('select HID, Name, UOM, Make, Category from hardwares'), 'HID'),
    leg: map(all('select LegID, Name, Height from legs'), 'LegID'),
    design: map(all('select DID, Name from designs'), 'DID'),
    subdesign: map(all('select SDID, DID, Name from subdesigns'), 'SDID'),
  };
  d.close();
  return n;
}

/** the eight kinds of input, each with its HomeLane dump table and columns, and how its items are named from the config */
export function inputKinds(N) {
  return [
    { key: 'boards', label: 'Boards (core materials)', table: 'corematerialprices', id: 1, price: 3, extra: { processing: 8 },
      name: (id) => nm(N.coreRate, id, (r) => `${nm(N.core, r.CMID, (c) => c.CMName) ?? `material ${r.CMID}`}${r.Thickness ? `, ${r.Thickness} mm` : ''}${r.Color ? `, ${r.Color}` : ''}`),
      group: (id) => nm(N.coreRate, id, (r) => [r.FinishType, nm(N.core, r.CMID, (c) => c.Make)].filter(Boolean).join(' · ')) },
    { key: 'finishes', label: 'Finishes (shutter finish series)', table: 'variantprices', id: 1, sub: 2, price: 4,
      name: (id, sub) => `${nm(N.series, id, (r) => r.Name) ?? `series ${id}`}${sub && sub !== '0' ? `, ${nm(N.shade, sub, (r) => r.Name) ?? `shade ${sub}`}` : ''}`,
      known: (id, sub) => N.series.has(String(id)) && (!sub || String(sub) === '0' || N.shade.has(String(sub))),
      group: (id) => nm(N.series, id, (r) => [nm(N.finishType, r.FTID, (f) => f.DisplayName || f.Name), r.Thickness ? `${r.Thickness} mm` : '', r.Unit ? `per ${r.Unit}` : ''].filter(Boolean).join(' · ')) },
    { key: 'hardware', label: 'Hardware', table: 'hardwareprices', id: 1, price: 3, extra: { customer: 4 },
      name: (id) => nm(N.hardware, id, (r) => r.Name), group: (id) => nm(N.hardware, id, (r) => [r.Category, r.Make, r.UOM ? `per ${r.UOM}` : ''].filter(Boolean).join(' · ')) },
    { key: 'handles', label: 'Handles', table: 'handleprices', id: 1, price: 3, name: (id) => nm(N.handle, id, (r) => r.Name), group: (id) => nm(N.handle, id, (r) => r.Make) },
    { key: 'glass', label: 'Glass', table: 'glassprices', id: 1, price: 3, name: (id) => nm(N.glass, id, (r) => r.Name), group: (id) => nm(N.glass, id, (r) => [r.Type, r.Thickness ? `${r.Thickness} mm` : '', r.Make].filter(Boolean).join(' · ')) },
    { key: 'edgeband', label: 'Edge band', table: 'edgebandprices', id: 1, price: 3, name: (id) => nm(N.edge, id, (r) => r.EBName), group: (id) => nm(N.edge, id, (r) => [r.Thickness ? `${r.Thickness} mm` : '', r.Width ? `${r.Width} wide` : '', r.Make].filter(Boolean).join(' · ')) },
    { key: 'legs', label: 'Legs', table: 'legprices', id: 1, price: 3, name: (id) => nm(N.leg, id, (r) => r.Name), group: (id) => nm(N.leg, id, (r) => (r.Height ? `${r.Height} mm` : '')) },
    { key: 'subdesigns', label: 'Sub-designs', table: 'subdesignprices', id: 1, price: 3, name: (id) => nm(N.subdesign, id, (r) => r.Name), group: (id) => nm(N.subdesign, id, (r) => nm(N.design, r.DID, (d) => d.Name)) },
  ];
}

/** each markup key's name; key 0 of a finish, design or board is "Any" (the markup holds whatever it is). Where the config
 * lacks an id, the name the source itself gives (fallback[dim]) stands in. */
export function markupLabels(N, fallback = {}) {
  const any = (f) => (k) => (String(k) === '0' ? 'Any' : f(k));
  const fb = (d, k) => fallback[d]?.get(String(k)) ?? null;
  return {
    city: (k) => nm(N.city, k, (x) => x.CityName) ?? fb('city', k) ?? `city ${k}`,
    product: (k) => nm(N.product, k, (x) => `${x.Name}${nm(N.room, x.RID, (r) => ` (${r.Name})`) ?? ''}`) ?? fb('product', k) ?? `product ${k}`,
    module: (k) => nm(N.module, k, (x) => x.Name) ?? fb('module', k) ?? `module ${k}`,
    finish: any((k) => nm(N.series, k, (x) => `${x.Name}${nm(N.finishType, x.FTID, (f) => ` (${f.DisplayName || f.Name})`) ?? ''}`) ?? fb('finish', k) ?? `series ${k}`),
    design: any((k) => nm(N.design, k, (x) => x.Name) ?? fb('design', k) ?? `design ${k}`),
    core: any((k) => nm(N.core, k, (x) => x.CMName) ?? fb('core', k) ?? `material ${k}`),
    line: (k) => k.replace('|', ', '),
    lifestyle: (k) => k,
  };
}

/** markups summarised. source yields [version index, row]; dims names each key's column (or columns) in the row, and
 * dims.markup the markup's. Gives every version's figures (all markups, and the real ones with the placeholders counted
 * apart) and, in version L, each key's. */
export async function summarise(source, dims, V, L) {
  const byV = Array.from({ length: V }, () => []), by = Object.fromEntries(Object.keys(dims).map((d) => [d, new Map()]));
  let n = 0;
  for await (const [v, r] of source) {
    const m = Number(r[dims.markup]); n++;
    byV[v].push(m);
    if (v !== L) continue;
    for (const [d, col] of Object.entries(dims)) {
      if (d === 'markup') continue;
      const key = Array.isArray(col) ? col.map((c) => r[c]).join('|') : String(r[col]);
      let a = by[d].get(key); if (!a) by[d].set(key, (a = [])); a.push(m);
    }
  }
  delete by.markup;
  // the trend leaves out placeholder markups (below 1x or above 10x, such as 999) and counts them apart
  const real = (a) => a.filter((m) => m >= 1 && m <= 10);
  const out = { rows: n, byVersion: byV.map(stat), trend: byV.map((a) => ({ ...stat(real(a)), placeholders: a.length - real(a).length })), latest: {} };
  // by each key: the real markups' figures, the placeholders counted apart, and the raw median, lowest and highest
  for (const [d, m] of Object.entries(by)) out.latest[d] = [...m].map(([k, a]) => { const all = stat(a), r = real(a); return { key: k, ...stat(r), placeholders: a.length - r.length, raw: { n: all.n, median: all.median, min: all.min, max: all.max } }; });
  return out;
}

/** label each key of each summary with its name */
export function nameKeys(summaries, label) {
  for (const m of summaries) for (const [d, list] of Object.entries(m.latest)) for (const x of list) x.name = label[d](x.key);
}
