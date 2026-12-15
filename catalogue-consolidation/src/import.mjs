// Catalogue Consolidation: the import (PD, 27 Nov 2026: "using the front that the artefact has, we build a click-through
// system that helps us understand what we are looking to keep, what we are discontinuing, and what the logic of that is").
//
//   npm run import -- --artifact <saved artifact html> [--shades-hl <file>] [--shades-dc <file>] [--boards <file>]
//
// 1. The consolidation artifact ("Catalogue Consolidation V1.0: HomeLane and DesignCafe"): its data and its own scenario
//    engine, run here unchanged (in a sandbox with a stand-in for the browser), so every item carries exactly the action and
//    reason the page gives it under each scenario. Saved as .data/artifact.json.
// 2. Quote demand from Snowflake (scripts/demand.sql, run through the Snowflake connector, counts only): homes per shade at
//    R2P (production start) and homes in production in the last 90 days, per brand; homes per carcass board and per HomeLane
//    accessory. Saved as .data/demand.json.
// Read-only throughout; the artifact is never published or changed from here.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
export const DATA = path.join(ROOT, '.data');

/** a do-nothing stand-in for the browser, so the page's own script runs to its end */
function stub() {
  const fn = function () {};
  const p = new Proxy(fn, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === Symbol.iterator ? function* () {} : k === 'length' ? 0 : k === 'then' ? undefined : p),
    apply: () => p, construct: () => p, set: () => true, has: () => true,
  });
  return p;
}

export function runArtifact(html) {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const main = scripts.find((s) => s.includes('const RAW='));
  if (!main) throw new Error('the consolidation data (const RAW=) is not in this file');
  const ctx = { document: stub(), window: stub(), localStorage: { getItem: () => null, setItem() {} }, location: { hash: '' }, history: { replaceState() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }), requestAnimationFrame: () => 0, setTimeout: () => 0, clearTimeout() {}, getComputedStyle: () => stub(), navigator: { clipboard: stub() }, console,
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, scrollTo() {}, alert() {}, innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1,
    IntersectionObserver: stub(), ResizeObserver: stub(), MutationObserver: stub(), CSS: stub(), Event: stub(), CustomEvent: stub(), HTMLElement: stub(), Element: stub() };
  vm.createContext(ctx);
  const exportLine = '\n;globalThis.__out={RAW,D,GR,RULES,FAM,GUARD,SCN3,NAV,actOf,flagsOf,EV,BR_G};';
  try { vm.runInContext(main + exportLine, ctx, { timeout: 60000 }); }
  catch (e) { throw new Error(`the artifact's script stopped: ${e.message}`); }
  const o = ctx.__out;
  // every item with its action in each scenario and the page's own notes to validate
  const items = o.D.map((i) => {
    const act = {};
    for (const [k] of o.SCN3) { const a = o.actOf(i, k); act[k] = { H: a.H ?? null, C: a.C ?? null }; }
    let flags = []; try { flags = o.flagsOf(i) ?? []; } catch {}
    const { nH, nC, ...rest } = i;
    return { ...rest, act, flags };
  });
  const groups = Object.fromEntries(Object.entries(o.GR).map(([k, g]) => [k, { name: g.name, unit: g.unit, item: g.item, hl: g.hl, dc: g.dc, dec: g.dec, vis: g.vis }]));
  // the artifact's own front: its stylesheet and its logo plate, so this app wears the same look
  const css = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '';
  const plate = html.match(/<div class="plate">([\s\S]*?)<\/div>/)?.[1] ?? '';
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? '';
  return { front: { css, plate, title }, items, groups, rules: o.RULES, families: o.FAM, guard: o.GUARD, scenarios: o.SCN3, nav: o.NAV, modules: { mods: o.RAW.mods, modclass: o.RAW.modclass, modnotes: o.RAW.modnotes }, handleMeta: o.RAW.handleMeta };
}

/** the connector's saved output: plain JSON or JSON inside a text block; its single packed cell, with Snowflake's
 *  "undefined" (a NULL inside an array) read as null */
export function cell(file, col = 1) {
  let j = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (Array.isArray(j)) j = JSON.parse(j[0].text);
  const v = j.result_set.data[0][col];
  return typeof v === 'string' ? JSON.parse(v.replace(/\bundefined\b/g, 'null')) : v;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), arg = (k) => { const i = a.indexOf(`--${k}`); return i < 0 ? null : a[i + 1]; };
  fs.mkdirSync(DATA, { recursive: true });
  if (arg('artifact')) {
    const out = runArtifact(fs.readFileSync(arg('artifact'), 'utf8'));
    out.source = { file: path.basename(arg('artifact')), imported: new Date().toISOString() };
    fs.writeFileSync(path.join(DATA, 'artifact.json'), JSON.stringify(out));
    const n = (k, b, lab) => out.items.filter((i) => i.act[k][b]?.[0] === lab).length;
    console.log(`artifact: ${out.items.length} items; Recommended: HomeLane ${n('rec', 'H', 'Retain')} retain, ${n('rec', 'H', 'Discontinue')} discontinue, ${n('rec', 'H', 'Consolidate')} consolidate; DesignCafe ${n('rec', 'C', 'Retain')} retain, ${n('rec', 'C', 'Discontinue')} discontinue, ${n('rec', 'C', 'Consolidate')} consolidate`);
  }
  // SAP's code and description list (scripts/sap-lookup.sql), saved by the connector in one or more chunks
  if (arg('sap')) {
    const rows = [];
    for (const f of arg('sap').split(',').filter(Boolean)) rows.push(...cell(f, 2));
    const seen = new Set();
    const out = { made: new Date().toISOString(), source: 'Snowflake HDW: UTILS.INVENTORY_VIEW and UTILS.V_SAP360_INVENTORY (HomeLane SAP codes; codes, descriptions, categories and 90-day consumption only)',
      rows: rows.filter((r) => r[0] && !seen.has(r[0]) && seen.add(r[0])).map(([code, descr, cat, sub, pg, c90, loc]) => ({ code, descr, cat, sub, pg, c90: Number(c90) || 0, loc: Number(loc) || 0 })) };
    fs.writeFileSync(path.join(DATA, 'sap.json'), JSON.stringify(out));
    console.log(`sap: ${out.rows.length} codes`);
  }
  // utilisation, the agreed rule (scripts/use.sql), one saved result per brand
  if (arg('use-hl') || arg('use-dc')) {
    const f = path.join(DATA, 'use.json'), cur = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
    const out = { ...cur, rule: 'R2P quotes (PD, 28 Nov 2026): every home that reached R2P (production_start) from 29 Nov 2025 to 28 Nov 2026, counted once on its R2P quote, the latest production_start quote on or before its R2P date', from: '2025-11-29', to: '2026-11-28', half: '2026-05-28', made: new Date().toISOString() };
    for (const [b, k] of [['HL', 'use-hl'], ['DC', 'use-dc']]) {
      if (!arg(k)) continue;
      let j = JSON.parse(fs.readFileSync(arg(k), 'utf8')); if (Array.isArray(j)) j = JSON.parse(j[0].text);
      const row = j.result_set.data[0];
      const rows = JSON.parse(String(row[3]).replace(/\bundefined\b/g, 'null'));
      const byType = {};
      for (const [t, id, homes, h1, h2] of rows) { if (id == null) continue; (byType[t] ??= {})[String(id)] = { homes: Number(homes), h1: Number(h1), h2: Number(h2) }; }
      out[b] = { homes: Number(row[0]), onDf: Number(row[1]), homesH2: Number(row[2]), homesH1: Number(row[0]) - Number(row[2]), byType };
      console.log(`use ${b}: ${out[b].homes} homes on their R2P quote; ${Object.entries(byType).map(([t, m]) => `${t} ${Object.keys(m).length}`).join(', ')}`);
    }
    fs.writeFileSync(f, JSON.stringify(out));
  }
  // distinct homes per group of Nucleus IDs (a variant, a physical board), from the map npm run inputs writes:
  //   npm run import -- --groups boards=<saved result>
  if (arg('groups')) {
    const [cat, file] = arg('groups').split('=');
    const f = path.join(DATA, `use-groups-${cat}.json`), map = JSON.parse(fs.readFileSync(f, 'utf8'));
    let j = JSON.parse(fs.readFileSync(file, 'utf8')); if (Array.isArray(j)) j = JSON.parse(j[0].text);
    const rows = JSON.parse(String(j.result_set.data[0][1]).replace(/\bundefined\b/g, 'null'));
    const res = {};
    for (const [br, lvl, k, homes, h2] of rows) {
      const b = (res[br] ??= { v: {}, p: {} });
      if (lvl === 'v') b.v[map.V[k]] = { homes, h2 }; else if (lvl === 'p') b.p[map.P[k]] = { homes, h2 }; else b[lvl] = lvl === 'unmapped' ? { homes, ids: h2 } : { homes, h2 };
    }
    fs.writeFileSync(f, JSON.stringify({ ...map, res, made: new Date().toISOString() }));
    console.log(`groups ${cat}: ${Object.entries(res).map(([b, r]) => `${b} ${Object.keys(r.v).length} variants, ${Object.keys(r.p).length} boards with homes`).join('; ')}`);
  }
  // laminate and shade utilisation, the agreed rule (scripts/use-shades.sql)
  if (arg('shades-use')) {
    let j = JSON.parse(fs.readFileSync(arg('shades-use'), 'utf8')); if (Array.isArray(j)) j = JSON.parse(j[0].text);
    const rows = JSON.parse(String(j.result_set.data[0][1]).replace(/\bundefined\b/g, 'null'));
    const out = { made: new Date().toISOString(), rule: 'R2P quotes (each home that reached R2P in the 12 months, on its R2P quote); shade from the quote line (series and "name_maker code")' };
    for (const [br, lvl, k, h, hf, h2] of rows) { const b = (out[br] ??= { ss: {}, n: {}, c: {}, f: {} }); const v = { homes: h, front: hf, h2 }; if (lvl === 'all') b.all = v; else b[lvl][k] = v; }
    fs.writeFileSync(path.join(DATA, 'use-shades.json'), JSON.stringify(out));
    console.log(`shades use: ${['HL', 'DC'].map((b) => `${b} ${out[b]?.all?.homes} homes, ${Object.keys(out[b]?.ss ?? {}).length} shades in series, ${Object.keys(out[b]?.c ?? {}).length} codes`).join('; ')}`);
  }
  // acrylic, membrane, PU and floor-to-ceiling fronts (scripts/use-fronts.sql), added to .data/use-shades.json
  if (arg('fronts-use')) {
    let j = JSON.parse(fs.readFileSync(arg('fronts-use'), 'utf8')); if (Array.isArray(j)) j = JSON.parse(j[0].text);
    const rows = JSON.parse(String(j.result_set.data[0][1]).replace(/\bundefined\b/g, 'null'));
    const f = path.join(DATA, 'use-shades.json'), out = JSON.parse(fs.readFileSync(f, 'utf8'));
    for (const b of ['HL', 'DC']) Object.assign((out[b] ??= {}), { x: {}, xc: {}, xf: {} });
    for (const [br, lvl, k, h, hf, h2] of rows) if (k != null) out[br][lvl][k] = { homes: h, front: hf, h2 };
    out.fronts = 'scripts/use-fronts.sql: acrylic, membrane, PU and floor-to-ceiling fronts, by finish type, series and the code in the panel name';
    fs.writeFileSync(f, JSON.stringify(out));
    console.log(`fronts use: ${['HL', 'DC'].map((b) => `${b} ${Object.keys(out[b].x).length} shades, ${Object.entries(out[b].xf).map(([k, v]) => `${k} ${v.homes}`).slice(0, 6).join(', ')}`).join(' | ')}`);
  }
  if (arg('shades-hl') || arg('shades-dc') || arg('boards')) {
    const f = path.join(DATA, 'demand.json'), cur = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
    const out = { ...cur, from: '2025-11-29', to: '2026-11-28', inFlightFrom: '2026-08-28', rule: 'homes that reached R2P (production_start) in the 12 months', made: new Date().toISOString() };
    if (arg('shades-hl')) out.shadesHL = cell(arg('shades-hl')).map(([fin, col, h, p]) => ({ fin, col, h, p }));
    if (arg('shades-dc')) out.shadesDC = cell(arg('shades-dc')).map(([fin, col, h, p]) => ({ fin, col, h, p }));
    if (arg('boards')) {
      const rows = cell(arg('boards'));
      out.boards = rows.filter((r) => r[1] === 'carcass').map(([b, , name, colour, h]) => ({ b, name: name ?? '', colour: colour ?? '', h }));
      out.accessories = rows.filter((r) => r[1] === 'accessory').map(([b, , name, sku, h]) => ({ b, name: name ?? '', sku: sku ?? '', h }));
      out.homes = Object.fromEntries(rows.filter((r) => r[1] === 'homes').map(([b, , , , h]) => [b, h]));
    }
    fs.writeFileSync(f, JSON.stringify(out));
    console.log(`demand: HomeLane ${out.shadesHL?.length ?? 0} shade rows, DesignCafe ${out.shadesDC?.length ?? 0}, ${out.boards?.length ?? 0} board rows, ${out.accessories?.length ?? 0} accessories; homes ${JSON.stringify(out.homes ?? {})}`);
  }
}
