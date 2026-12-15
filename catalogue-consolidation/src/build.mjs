// Catalogue Consolidation: the join and the decisions (npm run build). Reads, all read-only:
//   .data/artifact.json, .data/demand.json        (npm run import)
//   the Nucleus config dump as SKU Creator V2 staged it   (the catalogue: shades, hardware, handles, boards)
//   Nucleus Pricing's .data/pricing.json           (input costs in every price version)
//   Module Analytics' .data and code               (modules, structures, quote use, construction principles)
// and writes .data/decisions.json, all the server reads. Every decision keeps its logic: the artifact's own action and
// reason under each scenario, then the evidence tests that confirm or change it, each in plain words.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
const PROTOS = path.resolve(ROOT, '..');
const MA = process.env.CC_MODULES ?? path.join(PROTOS, 'Module Analytics Alterego');
const PRICING = process.env.CC_PRICING ?? path.join(PROTOS, 'Nucleus Pricing Alterego/.data/pricing.json');
const STAGE = process.env.CC_STAGE ?? path.join(PROTOS, 'SKU Creator V2/.data/nucleus/preprod-2026-11-06/staging.sqlite');
const norm = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const words = (s) => new Set(String(s ?? '').toUpperCase().split(/[^A-Z0-9]+/).filter((w) => w.length > 2));
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));

// a share of homes as a level, as on Module Analytics' Utilisation tab
export const levelOf = (homes, total) => (!homes ? 'None' : homes / total >= 0.01 ? 'High' : homes / total >= 0.001 ? 'Medium' : 'Low');

/** the decision for one brand's side of an item: the scenario's action, then the evidence tests in order */
export function decide(base, ev) {
  const map = { Retain: 'Keep', Consolidate: 'Merge', New: 'Cross-list', Review: 'Review', Discontinue: 'Discontinue' };
  const tests = [];
  let verdict = base ? map[base[0]] ?? base[0] : null;
  if (!verdict) return null;
  tests.push({ t: 'Artifact rule', ok: true, say: `${base[0]}: ${base[1] || 'kept under the scenario rules'}` });
  const d = ev.demand;
  if (d) tests.push({ t: 'Homes chose it', ok: d.homes > 0, say: d.homes ? `${d.homes.toLocaleString('en-IN')} homes in the last year (${d.level}, ${(100 * d.share).toFixed(2)}% of the brand's homes)${d.how ? `, matched ${d.how}` : ''}` : `no home in the last year${d.how ? ` (matched ${d.how})` : ''}` });
  else tests.push({ t: 'Homes chose it', ok: null, say: 'not measured: no quote record links to this item' });
  if (verdict === 'Discontinue') {
    if (d && (d.level === 'High' || d.level === 'Medium')) { verdict = 'Review'; tests.push({ t: 'Demand overrides', ok: false, say: `the artifact would discontinue it on consumption, but ${d.homes.toLocaleString('en-IN')} homes chose it: review before cutting` }); }
    else if (d && d.inFlight > 0) { verdict = 'Close to new designs'; tests.push({ t: 'In flight', ok: false, say: `${d.inFlight} homes in production in the last 90 days use it: close it to new designs now, discontinue once they are installed` }); }
  }
  if (ev.cat === null) tests.push({ t: 'In Nucleus', ok: false, say: 'not found in the Nucleus catalogue (by code or name): it may already be out of the design tool' });
  else if (ev.cat) tests.push({ t: 'In Nucleus', ok: true, say: `${ev.cat.name}${ev.cat.make ? ` (${ev.cat.make})` : ''}${ev.cat.series ? `, ${ev.cat.series}` : ''}` });
  if (verdict === 'Keep' && ev.q === 0 && d && !d.homes) tests.push({ t: 'Unused but kept', ok: false, say: 'no consumption in 90 days and no home in a year: kept only by the selection floor or a guardrail' });
  return { verdict, tests };
}

export function build() {
  const A = read(path.join(DATA, 'artifact.json')), Dm = read(path.join(DATA, 'demand.json'));
  const homesTotal = Dm.homes ?? { HL: 1, DC: 1 };

  // ---- the Nucleus catalogue (staged config), read-only, never a credential table
  const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite');
  const db = new DatabaseSync(STAGE, { readOnly: true });
  const all = (q) => db.prepare(q).all();
  const series = new Map(all('select FTSID, Name, FTID from finishtypeseries').map((r) => [r.FTSID, r]));
  const ftype = new Map(all('select FTID, Name, DisplayName from finishtypes').map((r) => [r.FTID, r]));
  const shades = all('select FTSSID, Name, Make, MfgCode, FTSID, IsEnabled from finishtypeseriesshades').map((r) => ({ ...r, series: series.get(r.FTSID)?.Name ?? '', ftype: ftype.get(series.get(r.FTSID)?.FTID)?.Name ?? '' }));
  const hardware = all('select HID, Name, Make, MfgCode, Category, UOM from hardwares');
  const handles = all('select HandleID, Name, Make, MfgCode from handles');
  const cores = all('select CMID, CMName, Make, MfgCode, IsEnabled from corematerials');
  db.close();
  const index = (rows, keys) => { const m = new Map(); for (const r of rows) for (const k of keys(r)) if (k) (m.get(k) ?? m.set(k, []).get(k)).push(r); return m; };
  const shadeByCode = index(shades, (r) => [norm(r.MfgCode)]), shadeByName = index(shades, (r) => [norm(r.Name)]);
  const hwByCode = index(hardware, (r) => [norm(r.MfgCode)]), hwByName = index(hardware, (r) => [norm(r.Name)]);
  const hanByCode = index(handles, (r) => [norm(r.MfgCode)]), hanByName = index(handles, (r) => [norm(r.Name)]);
  const coreByName = index(cores, (r) => [norm(r.CMName)]);
  const DCSERIES = /(^|\W)(DC|QP|NOVA|SIGNATURE|ABETTI|SPITZE|QARPENTRI)(\W|$)/i;
  /** the best catalogue row for one brand's side: code first, then name; weighed by make, sub-category and brand */
  function pick(cands, b, make, sub) {
    if (!cands?.length) return null;
    const sw = words(sub), mk = norm(make);
    const score = (r) => (mk && norm(r.Make).includes(mk.slice(0, 5)) ? 3 : 0) + [...words(r.series ?? r.Category ?? '')].filter((w) => sw.has(w)).length + ((b === 'C') === DCSERIES.test(r.series ?? '') ? 2 : 0) + (r.IsEnabled === 1 ? 1 : 0);
    return [...cands].sort((x, y) => score(y) - score(x))[0];
  }
  const TABLE = { dec: 'shade', car: 'shade', acr: 'shade', mem: 'shade', pu: 'shade', ftc: 'shade', core: 'core', han: 'handle', hw: 'hardware', acc: 'hardware', alu: 'hardware' };
  function catalogue(g, b, i) {
    const name = b === 'H' ? i.hn : i.dn, code = b === 'H' ? i.hc : i.dc, make = b === 'H' ? i.hm : i.dm, sub = b === 'H' ? i.subH : i.subD;
    const t = TABLE[g];
    if (t === 'shade') { const r = pick(shadeByCode.get(norm(code)), b, make, sub) ?? pick(shadeByName.get(norm(name)), b, make, sub); return r && { table: 'shade', id: r.FTSSID, series_id: r.FTSID, name: r.Name, make: r.Make, code: r.MfgCode, series: r.series, enabled: r.IsEnabled === 1 }; }
    if (t === 'hardware') { const r = pick(hwByCode.get(norm(code)), b, make, sub) ?? pick(hwByName.get(norm(name)), b, make, sub); return r && { table: 'hardware', id: r.HID, name: r.Name, make: r.Make, code: r.MfgCode, series: r.Category }; }
    if (t === 'handle') { const r = pick(hanByCode.get(norm(code)), b, make, sub) ?? pick(hanByName.get(norm(name)), b, make, sub); return r && { table: 'handle', id: r.HandleID, name: r.Name, make: r.Make, code: r.MfgCode }; }
    if (t === 'core') { const r = pick(coreByName.get(norm(name)), b, make, sub); return r && { table: 'core', id: r.CMID, name: r.CMName, make: r.Make }; }
    return undefined; // not a catalogue group
  }

  // ---- input costs (Nucleus Pricing), read-only
  const P = fs.existsSync(PRICING) ? read(PRICING) : null;
  const priceIdx = {};
  if (P) for (const inp of P.inputs) priceIdx[inp.key] = new Map(inp.items.map((x) => [String(x.id), x]));
  // DesignCafe's own Nucleus prices (PD, 1 Dec 2026: "we are going to add that data as well, like we added for HomeLane"):
  // Nucleus Pricing keeps them under designcafe, one price version so far; a DesignCafe item is priced from them only
  const PDC = P?.designcafe ?? null, priceIdxDC = {};
  if (PDC) for (const inp of PDC.inputs) priceIdxDC[inp.key] = new Map(inp.items.map((x) => [String(x.id), x]));
  const Lp = P?.latest;
  function cost(cat, b = 'H') {
    const SRC = b === 'C' ? PDC : P, IX = b === 'C' ? priceIdxDC : priceIdx;
    if (!SRC || !cat || !IX.finishes) return null;
    const L = SRC.latest;
    const it = cat.table === 'shade' ? IX.finishes.get(`${cat.series_id}:${cat.id}`) ?? IX.finishes.get(`${cat.series_id}:0`)
      : cat.table === 'hardware' ? IX.hardware?.get(String(cat.id)) : cat.table === 'handle' ? IX.handles?.get(String(cat.id)) : null;
    if (!it || it.prices[L] == null) return null;
    const f = it.prices.findIndex((p) => p != null && p > 0);
    return { now: it.prices[L], first: f >= 0 ? it.prices[f] : null, firstVersion: f >= 0 ? SRC.versions[f].name : null, version: SRC.versions[L].name, unit: it.group?.match(/per [^·]+/)?.[0]?.trim() ?? '', series: (it.prices.filter((p) => p != null)).length, brand: b === 'C' ? 'DesignCafe' : 'HomeLane' };
  }

  // ---- quote demand, per brand
  const shadeDemand = { H: new Map(), C: new Map() }, colourOnly = { H: new Map(), C: new Map() };
  for (const [b, rows] of [['H', Dm.shadesHL ?? []], ['C', Dm.shadesDC ?? []]]) for (const r of rows) {
    shadeDemand[b].set(`${norm(r.fin)}|${norm(r.col)}`, r);
    const c = colourOnly[b].get(norm(r.col)) ?? { h: 0, p: 0, fins: 0 }; c.h += r.h; c.p += r.p; c.fins++; colourOnly[b].set(norm(r.col), c);
  }
  const boardDemand = { H: Dm.boards?.filter((x) => x.b === 'HL') ?? [], C: Dm.boards?.filter((x) => x.b === 'DC') ?? [] };
  const accDemand = new Map((Dm.accessories ?? []).map((x) => [norm(x.name), x]));
  const total = (b) => (b === 'H' ? homesTotal.HL : homesTotal.DC);
  const CORE_KEYS = [[/MDF/i, /MDF/i], [/HDF|HDHMR/i, /HDF|HDHMR|HYDRO|HYDMR/i], [/BWR/i, /BWR/i], [/BWP/i, /BWP/i], [/COMMERCIAL|MR PLY/i, /COMMERCIAL/i], [/PARTICLE|PB/i, /\bPB\b|PLPB|PARTICLE/i]];
  function demand(g, b, i, cat) {
    const name = b === 'H' ? i.hn : i.dn, T = total(b);
    const out = (h, p, how) => ({ homes: h, inFlight: p, share: h / T, level: levelOf(h, T), how });
    if (cat?.table === 'shade') {
      // one physical laminate sits in Nucleus under several finish types (Laminate, Laminate D, Laminate 08, Laminate
      // FTC) and process suffixes (-RT, -Thermo): every quote line with the same shade in the same series counts
      const sr = norm(cat.series), cols = new Set([norm(cat.name), norm(name)]);
      const rows = (b === 'H' ? Dm.shadesHL : Dm.shadesDC ?? []).filter((r) => cols.has(norm(r.col)) && (!sr || norm(r.fin).includes(sr)));
      return out(rows.reduce((s, r) => s + r.h, 0), rows.reduce((s, r) => s + r.p, 0), rows.length > 1 ? `by shade and series, over ${rows.length} finish types` : 'by shade and series');
    }
    if (g === 'car') { const rows = boardDemand[b].filter((x) => norm(x.colour) === norm(cat?.name ?? name)); return out(rows.reduce((s, x) => s + x.h, 0), 0, 'by carcass colour'); }
    if (g === 'core') { const k = CORE_KEYS.find(([re]) => re.test(name)); if (!k) return null; const rows = boardDemand[b].filter((x) => k[1].test(x.name)); return out(rows.reduce((s, x) => s + x.h, 0), 0, 'by board type'); }
    if (g === 'acc' && b === 'H') { const x = accDemand.get(norm(name)) ?? (cat && accDemand.get(norm(cat.name))); return x ? out(x.h, 0, 'by accessory name') : out(0, 0, 'by accessory name'); }
    return null;
  }

  // ---- materials: every item, each brand's side
  const SCN = A.scenarios.map(([k]) => k);
  const items = A.items.map((i) => {
    const sides = {};
    for (const b of ['H', 'C']) {
      if (!(b === 'H' ? i.H : i.C)) continue;
      const cat = catalogue(i.g, b, i), dmd = demand(i.g, b, i, cat), q = b === 'H' ? i.hq : i.dq;
      const ev = { cat, demand: dmd, q };
      const dec = Object.fromEntries(SCN.map((k) => [k, decide(i.act[k][b], ev)]));
      sides[b] = { name: b === 'H' ? i.hn : i.dn, code: b === 'H' ? i.hc : i.dc, make: b === 'H' ? i.hm : i.dm, sub: (b === 'H' ? i.subH : i.subD) || i.sub, q, abc: b === 'H' ? i.ha : i.da, jit: b === 'H' ? i.hj : null, cat, demand: dmd, cost: cost(cat, b), dec };
    }
    return { id: i.id, g: i.g, sub: i.sub, st: i.st, eb: i.eb, note: i.note, val: !!i.val, flags: i.flags, sides };
  });

  // ---- modules (Module Analytics), each live module with its evidence and decision
  const modules = buildModules();

  const out = {
    made: new Date().toISOString(),
    sources: {
      artifact: `${A.source?.file ?? 'consolidation artifact'} (imported ${A.source?.imported?.slice(0, 10) ?? ''}): consumption is the last 90 days, all locations, ABC per brand`,
      demand: `Snowflake HDW: SC_PRO_CATEGORY_DATA (HomeLane) and SC_PRO_CATEGORY_DATA_DC (DesignCafe), ${Dm.from} to ${Dm.to}, homes that reached R2P; in flight = homes in production since ${Dm.inFlightFrom}`,
      catalogue: 'Nucleus config dump of 6 Nov 2026 (finishtypeseriesshades, hardwares, handles, corematerials), as SKU Creator V2 staged it',
      cost: P ? `HomeLane: Nucleus pricing dump of 6 Nov 2026, ${P.versions[Lp].name} price version; DesignCafe: ${P.designcafe ? `its Nucleus price export, ${P.designcafe.versions[P.designcafe.latest].name}` : 'not available'} (Nucleus Pricing)` : 'not available',
      modules: 'Module Analytics: the Nucleus config dump, structures, quote use (Snowflake) and the construction principles',
    },
    front: { plate: A.front?.plate ?? '', title: A.front?.title ?? '' },
    homes: homesTotal, scenarios: A.scenarios, rules: A.rules, groups: A.groups, families: A.families, artifactModules: A.modules,
    items, modules,
  };
  fs.writeFileSync(path.join(DATA, 'decisions.json'), JSON.stringify(out));
  if (A.front?.css) fs.writeFileSync(path.join(DATA, 'front.css'), A.front.css);
  return out;
}

/** modules: Module Analytics' data and code, read-only */
function buildModules() {
  const imp = (f) => import(pathToFileURL(path.join(MA, 'src', f)).href);
  return Promise.all([imp('structures.mjs'), imp('principles.mjs'), imp('principles-page.mjs'), imp('utilisation.mjs'), imp('sameness.mjs')]).then(([{ structures }, { measure }, { conform, classOf }, { utilisation }, { opening }]) => {
    const d = (f) => read(path.join(MA, '.data', f));
    const mods = d('modules.json').modules, built = d('construction.json').modules, util = d('utilisation.json');
    const sx = structures(mods, built), U = utilisation(mods, util, sx);
    const row = new Map(U.rows.map((r) => [r.id, r]));
    // Category A: the fewest structures that carry 80% of each brand's quoted lines
    const catA = new Set();
    for (const g of ['HomeLane', 'DesignCafe']) {
      const v = sx.structures.map((s) => ({ id: s.id, q: s[g].reduce((a, m) => a + (util.brands[g]?.modules?.[m.id]?.homes?.[0] ?? 0), 0) })).sort((a, b) => b.q - a.q);
      const tot = v.reduce((a, x) => a + x.q, 0); let acc = 0;
      for (const x of v) { if (acc >= 0.8 * tot) break; acc += x.q; catA.add(x.id); }
    }
    const structOf = new Map(); for (const s of sx.structures) for (const g of ['HomeLane', 'DesignCafe']) for (const m of s[g]) structOf.set(m.id, s);
    const SIX_MONTHS = '2026-05-27';
    return mods.filter((m) => ['HomeLane', 'DesignCafe'].includes(m.group)).map((m) => {
      const r = row.get(m.id), b = built[m.id], s = structOf.get(m.id), meas = measure(m, b), breaks = meas ? conform(m, meas) : null, open = opening(b);
      const homes = r?.homes ?? [], quoted = homes[0] ?? 0, last = homes.at(-1) ?? 0, later = homes.slice(1).some((h) => h > 0);
      const tests = [];
      tests.push({ t: 'Live in Nucleus', ok: m.status === 'live', say: m.status === 'live' ? 'live' : `${m.status}: already closed in Nucleus` });
      tests.push({ t: 'Homes chose it', ok: quoted > 0, say: quoted ? `${quoted.toLocaleString('en-IN')} homes quoted it in the last year; ${last.toLocaleString('en-IN')} reached ${m.group === 'HomeLane' ? 'handover' : 'production'} (level ${r.level})` : later ? 'not quoted in the year, but homes booked earlier reached later stages with it' : 'no home at any stage in the last year' });
      if (s) tests.push({ t: 'Structure', ok: catA.has(s.id) || s.brand === 'both', say: `structure ${s.id} (${s.kind}: ${s.panels})${catA.has(s.id) ? ', Category A: among the structures carrying 80% of quoted lines' : s.brand === 'both' ? ', shared by both brands' : `, ${s.brand} only`}` });
      if (breaks) tests.push({ t: 'Construction principles', ok: !breaks.length, say: breaks.length ? `breaks: ${breaks.join('; ')}` : 'follows every core principle' });
      if (open && open !== 'no fronts') tests.push({ t: 'Opening', ok: open === 'handles', say: open === 'handles' ? 'handles, what most homes choose' : `${open}: a handle variant that could be a facade setting` });
      let verdict, why;
      if (m.status !== 'live') { verdict = later || quoted ? 'Close to new designs' : 'Discontinued'; why = later || quoted ? 'not live in Nucleus, but homes still in the year used it: closed to new designs until installed' : 'already closed in Nucleus, no home used it in the year'; }
      else if (r && (r.level === 'High' || r.level === 'Medium')) { verdict = 'Keep'; why = `${r.level} use: ${quoted.toLocaleString('en-IN')} homes quoted it`; }
      else if (!quoted && later) { verdict = 'Close to new designs'; why = 'no new quotes in the year, but homes booked earlier are still going through production'; }
      else if (!quoted && !later) {
        if (m.created && m.created >= SIX_MONTHS) { verdict = 'Keep'; why = `created ${m.created}: too new to judge`; }
        else { verdict = 'Discontinue'; why = 'no home at any stage in the last 12 months (through the impact check; the Category team makes the switch)'; }
      } else if (open && /Gola|G-profile|push/.test(open)) { verdict = 'Merge'; why = `low use, and a ${open} copy of a handle module: fold the opening into a facade setting on structure ${s?.id ?? ''}`; }
      else if (breaks?.length) { verdict = 'Review'; why = `low use and breaks the construction principles (${breaks[0]})`; }
      else { verdict = 'Review'; why = `low use (${r?.level ?? 'Low'})`; }
      tests.push({ t: 'Decision', ok: null, say: why });
      return { id: m.id, name: m.name, remarks: m.remarks, group: m.group, status: m.status, kind: m.kind, type: m.type, created: m.created, homes, level: r?.level ?? 'Not quoted', structure: s?.id ?? null, catA: !!(s && catA.has(s.id)), shared: s?.brand === 'both', open, breaks, verdict, why, tests };
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = build();
  out.modules = await out.modules;
  fs.writeFileSync(path.join(DATA, 'decisions.json'), JSON.stringify(out));
  // how well everything joined
  const sides = out.items.flatMap((i) => Object.entries(i.sides).map(([b, s]) => ({ g: i.g, b, s })));
  const by = {};
  for (const { g, b, s } of sides) { const k = `${g}:${b}`; const o = (by[k] ??= { n: 0, cat: 0, cost: 0, dem: 0, homes: 0 }); o.n++; if (s.cat) o.cat++; if (s.cost) o.cost++; if (s.demand) o.dem++; if (s.demand?.homes) o.homes++; }
  for (const [k, o] of Object.entries(by)) console.log(`${k.padEnd(7)} ${String(o.n).padStart(4)} sides | in Nucleus ${o.cat} | cost ${o.cost} | demand measured ${o.dem}, with homes ${o.homes}`);
  const v = {}; for (const { b, s } of sides) { const k = `${b}:${s.dec.rec?.verdict}`; v[k] = (v[k] ?? 0) + 1; }
  console.log('materials (Recommended):', JSON.stringify(v));
  const mv = {}; for (const m of out.modules) { const k = `${m.group}:${m.verdict}`; mv[k] = (mv[k] ?? 0) + 1; }
  console.log('modules:', JSON.stringify(mv));
  console.log(`${path.join(DATA, 'decisions.json')}: ${(fs.statSync(path.join(DATA, 'decisions.json')).size / 1048576).toFixed(1)} MB`);
}
