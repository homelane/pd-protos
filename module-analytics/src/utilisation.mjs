// Module utilisation (PD, 26 Nov 2026: "which of these modules have been used and at what levels in the last 1 year",
// from the quote data in Snowflake; then "Do you not have the data for DC or DesignCafe quotes? You should have.").
// The counts come from scripts/utilisation.sql, run through the Snowflake connector (this Mac has no warehouse login);
// `npm run utilisation -- --brand <HomeLane|DesignCafe> --usage <file> --sizes <file> --totals '<json>'` packs the
// connector's saved output into .data/utilisation.json, one brand at a time. Homes and pieces only, no prices.
//
//   HomeLane: HDW.DATAMART.SC_PRO_CATEGORY_DATA, 6 stages (design start, measurement, design finalised, production,
//   delivery, handover). DesignCafe: HDW.DATAMART.SC_PRO_CATEGORY_DATA_DC, 3 stages (order booking, design finalised,
//   production). In both, MODULE_ID is Nucleus's module id, and a home is a main order customer whose quote held the
//   module when it reached the stage, inside the window.
//   Level: the module's homes at its brand's last stage (HomeLane handover, DesignCafe production) as a share of every
//   home of that brand at that stage (High 1% or more, Medium 0.1% to 1%, Low under 0.1%); Quoted only if it never
//   reached that stage; Not quoted if no home quoted it.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const UTIL = path.resolve(import.meta.dirname, '../.data/utilisation.json');
export const STAGES = {
  HomeLane: [['design_start', 'Design start'], ['measurement_start', 'Measurement'], ['design_finalized', 'Design finalised'], ['production_start', 'Production'], ['delivery_of_material', 'Delivery'], ['handover', 'Handover']],
  DesignCafe: [['order_booking', 'Order booking'], ['design_finalised', 'Design finalised'], ['production_start', 'Production']],
};
export const SOURCE = { HomeLane: 'HDW.DATAMART.SC_PRO_CATEGORY_DATA', DesignCafe: 'HDW.DATAMART.SC_PRO_CATEGORY_DATA_DC' };
// the stages both brands record, for comparing them side by side: [label, HomeLane index, DesignCafe index]
export const COMMON = [['Quoted', 0, 0], ['Design finalised', 2, 1], ['Production', 3, 2]];
export const LEVELS = ['High', 'Medium', 'Low', 'Quoted only', 'Not quoted'];

/** the level of a module from its homes at the brand's last stage and its first, against every home at the last */
export function level(last, quoted, homesAtLast) {
  if (!quoted && !last) return 'Not quoted';
  if (!last) return 'Quoted only';
  const s = last / homesAtLast;
  return s >= 0.01 ? 'High' : s >= 0.001 ? 'Medium' : 'Low';
}

/** the connector's saved output (its plain JSON, or the JSON wrapped as a text block): its single packed cell */
function cell(file) {
  let j = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (Array.isArray(j)) j = JSON.parse(j[0].text);
  return j.result_set.data[0][1];
}

/** one brand's counts: usage rows "id,homes at each stage...,pieces first,pieces last"; sizes "id=dim=n" */
export function pack({ brand, usage, sizes, totals }) {
  const n = STAGES[brand].length, modules = {};
  for (const r of cell(usage).split(';')) {
    const [id, ...v] = r.split(',').map(Number);
    modules[id] = { homes: v.slice(0, n), pieces: [v[n], v[n + 1]], sizes: [] };
  }
  for (const r of sizes ? cell(sizes).split(';') : []) {
    const [id, dim, c] = r.split('=');
    (modules[id] ??= { homes: Array(n).fill(0), pieces: [0, 0], sizes: [] }).sizes.push([dim, Number(c)]);
  }
  const t = Object.fromEntries(totals.map((r) => [r[0], Number(r[1])]));
  return { source: SOURCE[brand], stages: STAGES[brand].map(([k, label]) => ({ key: k, label, homes: t[k] ?? 0 })), modules };
}

/**
 * Join the counts to the modules, and roll them up by structure and facade.
 * @param mods every module (snapshot); util utilisation.json; sx structures(...) over the live modules (optional)
 */
export function utilisation(mods, util, sx) {
  const B = util.brands ?? {}, by = new Map(mods.map((m) => [m.id, m]));
  const zero = (g) => ({ homes: Array(STAGES[g]?.length ?? 6).fill(0), pieces: [0, 0], sizes: [] });
  const lastHomes = (g) => B[g]?.stages.at(-1).homes ?? 0;
  // a module counts in its own brand's quotes; one also quoted by the other brand is noted
  const rows = mods.map((m) => {
    // a module sold under neither brand takes the brand whose quotes used it most
    const g = B[m.group] ? m.group : Object.keys(B).filter((k) => B[k].modules[m.id]).sort((a, b) => B[b].modules[m.id].homes[0] - B[a].modules[m.id].homes[0])[0] ?? null;
    const u = (g && B[g].modules[m.id]) || zero(g ?? m.group);
    const other = Object.keys(B).filter((k) => k !== m.group && B[m.group] && B[k].modules[m.id]?.homes[0]).map((k) => ({ brand: k, quoted: B[k].modules[m.id].homes[0] }));
    return {
      id: m.id, name: m.name, remarks: m.remarks, group: m.group, status: m.status, kind: m.kind, type: m.type,
      quotedAs: g, homes: u.homes, pieces: u.pieces, sizes: u.sizes, other,
      common: COMMON.map(([, h, d]) => (g === 'DesignCafe' ? u.homes[d] : u.homes[h]) ?? 0),
      level: g ? level(u.homes.at(-1), u.homes[0], lastHomes(g)) : 'Not quoted',
    };
  });
  // quoted in the year but not in this Nucleus dump (made after it, or not a cabinet subtype)
  const unknown = [];
  for (const [g, b] of Object.entries(B)) for (const [id, u] of Object.entries(b.modules)) if (!by.has(Number(id))) unknown.push({ id: Number(id), brand: g, homes: u.homes });
  const count = (f) => { const o = {}; for (const r of rows.filter(f)) { o[r.group] ??= Object.fromEntries(LEVELS.map((l) => [l, 0])); o[r.group][r.level]++; } return o; };
  // structures and facades: each module's homes quoted and at production, in its own brand
  const at = (id, g, i) => B[g]?.modules[id]?.homes[COMMON[i][g === 'DesignCafe' ? 2 : 1]] ?? 0;
  const roll = (ms, g) => ({ quoted: ms.reduce((s, m) => s + at(m.id, g, 0), 0), production: ms.reduce((s, m) => s + at(m.id, g, 2), 0), used: ms.filter((m) => at(m.id, g, 0) || at(m.id, g, 2)).length, n: ms.length });
  const both = (x) => { const h = roll(x.HomeLane, 'HomeLane'), d = roll(x.DesignCafe, 'DesignCafe'); return { HomeLane: h, DesignCafe: d, all: { quoted: h.quoted + d.quoted, production: h.production + d.production, used: h.used + d.used, n: h.n + d.n } }; };
  const structures = sx ? sx.structures.map((s) => ({ id: s.id, kind: s.kind, name: s.name, panels: s.panels, brand: s.brand, ...both(s) })) : [];
  const facades = sx ? sx.facades.map((f) => ({ type: f.type, role: f.role, names: f.names, brand: f.brand, w: f.w, h: f.h, ...both(f) })) : [];
  return {
    from: util.from, to: util.to, made: util.made, levels: LEVELS, common: COMMON.map(([l]) => l),
    brands: Object.fromEntries(Object.entries(B).map(([g, b]) => [g, { source: b.source, stages: b.stages, quoted: Object.keys(b.modules).length }])),
    rows, unknown, byLevel: { live: count((r) => r.status === 'live'), notLive: count((r) => r.status !== 'live') },
    structures, facades,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), arg = (k) => { const i = a.indexOf(`--${k}`); return i < 0 ? null : a[i + 1]; };
  const brand = arg('brand');
  if (!STAGES[brand] || !arg('usage') || !arg('totals')) { console.error('npm run utilisation -- --brand HomeLane|DesignCafe --usage <file> --sizes <file> --totals \'[["design_start",12038],...]\' [--from 2025-11-26 --to 2026-11-26]'); process.exit(1); }
  const cur = fs.existsSync(UTIL) ? JSON.parse(fs.readFileSync(UTIL, 'utf8')) : {};
  const out = { from: arg('from') ?? cur.from ?? '2025-11-26', to: arg('to') ?? cur.to ?? '2026-11-26', made: new Date().toISOString(), brands: { ...(cur.brands ?? {}) } };
  out.brands[brand] = pack({ brand, usage: arg('usage'), sizes: arg('sizes'), totals: JSON.parse(arg('totals')) });
  fs.writeFileSync(UTIL, JSON.stringify(out));
  const b = out.brands[brand];
  console.log(`${brand}: ${Object.keys(b.modules).length} modules quoted between ${out.from} and ${out.to}; homes by stage: ${b.stages.map((s) => `${s.label} ${s.homes}`).join(', ')}`);
}
