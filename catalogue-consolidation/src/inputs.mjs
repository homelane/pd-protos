// Catalogue Consolidation: the input SKUs, step 1 of the catalogue baseline (PD, 28 Nov 2026: "List out all the input
// materials that are available in the system ... tagging it to which brand sells it ... whatever data we have, we just
// plug that as the input"). One category at a time, each built, checked by code and reviewed on the page (Loops) before
// the next. Loop 1.1 is boards.
//   npm run inputs        writes .data/inputs.json (the server reads it)
// Reads, all read-only: the Nucleus config dump as SKU Creator V2 staged it (never its login tables), Nucleus Pricing's
// .data/pricing.json, .data/sap.json (npm run import -- --sap) and .data/workbooks/*.json (npm run workbooks).
// The unit price chosen for cost lives in .data/settings.json, set on the page, and is applied there, not here.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { gradeOf, bandOf, oursForBoard, BOARD_GRADES, BOARD_RULES, BOARD_RULES_VERSION } from './recommend.mjs';
import { buildShades } from './shades.mjs';
import { buildEdgebands, buildHandles } from './edgehandles.mjs';
import { buildHardwareAcc } from './hardware.mjs';
import { buildGlassLegs } from './glasslegs.mjs';
import { describeBoard, describeVariant } from './describe.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, '.data');
const PROTOS = path.resolve(ROOT, '..');
const PRICING = process.env.CC_PRICING ?? path.join(PROTOS, 'Nucleus Pricing Alterego/.data/pricing.json');
const STAGE = process.env.CC_STAGE ?? path.join(PROTOS, 'SKU Creator V2/.data/nucleus/preprod-2026-11-06/staging.sqlite');
export const OUT = path.join(DATA, 'inputs.json');
const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const readIf = (f, d) => (fs.existsSync(f) ? read(f) : d);

// ---------- brands: every tag the dump uses, kept as it is; each tag also belongs to a family for filtering
export const BRAND = { HOMELANE: 'HomeLane', LUXE: 'Luxe', HLVALUE: 'HL Value', BRIGADE: 'Brigade', HLBRIGADE: 'HL Brigade', DOOWUP: 'Doowup', DEALER: 'Dealer', DC: 'DesignCafe', QP: 'QP' };
export const FAMILY = { HOMELANE: 'HomeLane', LUXE: 'HomeLane', HLVALUE: 'HomeLane', BRIGADE: 'HomeLane', HLBRIGADE: 'HomeLane', DOOWUP: 'Doowup', DEALER: 'Dealer', DC: 'DesignCafe', QP: 'DesignCafe' };
export const tagsOf = (s) => [...new Set(String(s ?? '').split(/[|,]/).map((x) => x.trim().toUpperCase()).filter(Boolean))];
export const familiesOf = (tags) => [...new Set(tags.map((t) => FAMILY[t] ?? t))];

/** an SAP description in a form two spellings of it share (case, spaces and punctuation dropped; decimal points kept) */
export const normDesc = (s) => String(s ?? '').toUpperCase().replace(/(\d)\.0+(?!\d)/g, '$1').replace(/[^A-Z0-9.]/g, '');
/** square feet in a board, from its size ("8x4", "8X6"); a board with no size is taken as 8x4 (the standard) */
export const sqftOf = (size) => { const m = String(size ?? '').match(/(\d+(?:\.\d+)?)\s*[xX*]\s*(\d+(?:\.\d+)?)/); return m ? Number(m[1]) * Number(m[2]) : 32; };
/** the board family a name or a workbook variant points to */
export const boardKind = (s) => { const u = String(s ?? '').toUpperCase(); return /HDHMR|HDF|HGP|HMR/.test(u) ? 'HDHMR' : /MDF/.test(u) ? 'MDF' : /BWP|SUPER ?PLY|SUPERMAXX/.test(u) ? 'BWP' : /BWR/.test(u) ? 'BWR' : /COMM|MR PLY/.test(u) ? 'Commercial' : /\bPB\b|PARTICLE/.test(u) ? 'Particle board' : /WPC/.test(u) ? 'WPC' : /ACRYLIC/.test(u) ? 'Acrylic' : /RUBBER/.test(u) ? 'Rubber wood' : null; };

/** a table inside a workbook sheet: the first row the test picks is the header; rows follow until a blank one */
export function table(rows, isHeader) {
  const i = rows.findIndex((r) => Array.isArray(r) && isHeader(r.map((x) => String(x ?? '').trim())));
  if (i < 0) return [];
  const head = rows[i].map((x) => String(x ?? '').trim());
  const out = [];
  for (let k = i + 1; k < rows.length; k++) {
    const r = rows[k];
    if (!r || !r.length || r.every((v) => v == null || v === '')) break;
    out.push(Object.fromEntries(head.map((h, j) => [h, r[j] ?? null])));
  }
  return out;
}
const col = (row, re) => { const k = Object.keys(row).find((x) => re.test(x)); return k ? row[k] : null; };

/** the same 10 rows for a given build day, so a reviewer and a re-check see the same sample */
export function sample(list, n, seed) {
  let s = [...String(seed)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) || 1;
  const rnd = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
const yes = (v) => v === 1 || v === '1' || v === true || v === 1.0;
const day10 = (s) => String(s ?? '').slice(0, 10);
const num = (v) => (v == null || v === '' || isNaN(Number(v)) ? null : Number(v));

// ---------- loop 1.1: boards
export function buildBoards({ all, prices, sap, wb, seed, team, use, groups }) {
  const SRC = {
    sku: 'Nucleus dump: corematerialrates (one row a board: type, colour, thickness, finish, size), corematerials (its type)',
    brand: 'Nucleus dump: corematerialrates.Brands, every tag kept',
    cities: 'Nucleus dump: citycores (cities the board is switched on in)',
    modules: 'Nucleus dump: modulecores and cabinetsubtypes (live modules that can use the board type, by brand)',
    nucleus: 'Nucleus Pricing (the pricing dump, read 27 Nov 2026): corematerialprices, base price and processing price, rupees a sq ft',
    sap: "Nucleus dump: sapskumappings (SAP's description, purchasing group, MRP type, material group, HSN); the SAP code by that description, from Snowflake's inventory views and the finishes workbook",
    purchase: "Finishes workbook (Core Materials sheet): the variant's main-board price, rupees a board, HomeLane and DesignCafe",
    consumption: 'Snowflake inventory views: SAP consumption in the last 90 days, all locations (HomeLane codes only); the finishes workbook: 6 months, May to Oct 2026',
  };
  const types = new Map(all('select CMID, CMName, CMDisplayName, IsCabinet, IsShutter, IsPostLam, Make, MfgCode, IsEnabled, ModifiedDate from corematerials').map((r) => [Number(r.CMID), r]));
  const ftName = new Map(all('select FTID, Name, DisplayName from finishtypes').map((r) => [Number(r.FTID), r.DisplayName || r.Name]));
  const prodName = new Map(all('select PRID, Name from products').map((r) => [Number(r.PRID), r.Name]));
  const groupBy = (rows, k, f) => { const m = new Map(); for (const r of rows) { const id = Number(r[k]); if (!m.has(id)) m.set(id, new Set()); const v = f(r); if (v) m.get(id).add(v); } return m; };
  const typeFinishes = groupBy(all('select CMID, FTID from corematerialfinishes'), 'CMID', (r) => ftName.get(Number(r.FTID)));
  const typeProducts = groupBy(all('select CMID, PRID, IsCabinet, IsShutter from productcores'), 'CMID', (r) => prodName.get(Number(r.PRID)));
  const mods = new Map(all('select CSubTID, Brands, IsEnabled, EndDate from cabinetsubtypes').map((r) => [Number(r.CSubTID), r]));
  const today = new Date().toISOString().slice(0, 10);
  const typeModules = new Map(), typeModuleIds = new Map();
  for (const r of all('select CMID, CSubTID from modulecores')) {
    const m = mods.get(Number(r.CSubTID)); if (!m || !yes(m.IsEnabled) || (day10(m.EndDate) && day10(m.EndDate) <= today)) continue;
    const ids = typeModuleIds.get(Number(r.CMID)) ?? { HomeLane: new Set(), DesignCafe: new Set() };
    for (const f of familiesOf(tagsOf(m.Brands))) ids[f]?.add(Number(r.CSubTID));
    typeModuleIds.set(Number(r.CMID), ids);
    const c = typeModules.get(Number(r.CMID)) ?? { HomeLane: 0, DesignCafe: 0, other: 0 };
    const fams = familiesOf(tagsOf(m.Brands));
    if (fams.includes('HomeLane')) c.HomeLane++; if (fams.includes('DesignCafe')) c.DesignCafe++; if (!fams.includes('HomeLane') && !fams.includes('DesignCafe')) c.other++;
    typeModules.set(Number(r.CMID), c);
  }
  const cityN = new Map(all("select CMRID, count(*) n from citycores where IsEnabled in (1, '1') group by CMRID").map((r) => [Number(r.CMRID), Number(r.n)]));
  const sapMap = new Map(all("select NucleusID, ParamName, PurchasingGroup, MrpType, MaterialType, MaterialGroupName, HSNCode from sapskumappings where substr(NucleusIdWithPrefix, 1, 2) = '45'").map((r) => [Number(r.NucleusID), r]));
  const dumpPrice = new Map(all('select CMRID, BasePrice, ProcessingPrice, PVID from corematerialprices').map((r) => [Number(r.CMRID), r]));

  // Nucleus Pricing: every price version's base price for each board (id = CMRID)
  const pg = prices.inputs.find((g) => g.key === 'boards');
  const L = prices.latest, vname = prices.versions[L].name, vid = prices.versions[L].id;
  const npById = new Map(pg.items.map((i) => [Number(i.id), i]));

  // SAP's codes, by their description (HomeLane), and the finishes workbook's board tables
  const sapByDesc = new Map(), sapByCode = new Map();
  for (const r of sap.rows) { sapByCode.set(r.code, r); const k = normDesc(r.descr); if (k) (sapByDesc.get(k) ?? sapByDesc.set(k, []).get(k)).push(r); }
  const sheet = wb.finishes?.sheets?.['Core Materials'] ?? [];
  const raw = table(sheet, (r) => r.includes('Brand') && r.includes('Stock code'));
  const variants = table(sheet, (r) => r[0] === 'Sub-category' && r.includes('Variant') && r.includes('Status'));
  for (const r of raw) { const k = normDesc(r.Description); if (k && String(r.Brand).startsWith('Home') && !sapByDesc.has(k)) sapByDesc.set(k, [{ code: String(r['Stock code']), descr: r.Description, fromWorkbook: true }]); }
  const rawByCode = new Map(raw.map((r) => [String(r['Stock code']), r]));
  const variantOf = (rw) => variants.find((v) => v['Sub-category'] === rw['Sub-category'] && String(v.Variant ?? '').startsWith(String(rw.Variant ?? '').split(' (')[0]));

  const rates = all('select * from corematerialrates order by CMRID');
  const items = rates.map((r) => {
    const id = Number(r.CMRID), t = types.get(Number(r.CMID));
    const tags = tagsOf(r.Brands), families = familiesOf(tags);
    const thk = num(r.Thickness), colour = String(r.Color ?? '').trim();
    const tname = t ? String(t.CMDisplayName || t.CMName).trim() : `board type ${r.CMID}`;
    const name = [tname, colour, thk != null ? `${thk} mm` : '', String(r.FinishType ?? '').trim(), String(r.BoardSize ?? '').trim()].filter(Boolean).join(', ');
    const live = yes(r.IsEnabled) && !!t && yes(t.IsEnabled);
    const why = live ? '' : !t ? 'its board type is not in the dump' : !yes(r.IsEnabled) ? 'switched off in Nucleus' : 'its board type is switched off in Nucleus';

    // SAP: the dump's description, then the code(s) that carry it
    const sm = sapMap.get(id);
    // SAP keeps a description to 40 characters; the dump keeps the full one, so the first 40 are what SAP shows
    const codes = sm ? (sapByDesc.get(normDesc(sm.ParamName)) ?? sapByDesc.get(normDesc(String(sm.ParamName).slice(0, 40))) ?? []) : [];
    const sapRows = codes.map((c) => sapByCode.get(c.code) ?? c);
    let sapHow = !sm ? 'no SAP mapping in the dump' : codes.length ? (codes.some((c) => c.fromWorkbook) ? 'by SAP description, in the finishes workbook' : 'by SAP description, in the inventory views') : 'SAP description not found among codes with stock';
    // DesignCafe boards: the workbook lists DC stock codes by variant and thickness; a candidate, never a certain match
    let candidates = [];
    if (!codes.length && families.includes('DesignCafe')) {
      const kind = boardKind(`${t?.CMName ?? ''} ${colour}`);
      candidates = raw.filter((w) => String(w.Brand).startsWith('Design') && boardKind(w.Variant) === kind && num(w['Thickness (mm)']) === thk).map((w) => ({ code: String(w['Stock code']), descr: w.Description, c6m: num(w['6m cons']) }));
      if (candidates.length) sapHow = 'DesignCafe: candidate codes by board kind and thickness (finishes workbook), to confirm';
    }

    // the finishes workbook's row for the code, and its variant's main-board price
    // DesignCafe boards with candidate codes take the candidate's variant (an approximation, said so on the price)
    const wSap = sapRows.map((c) => rawByCode.get(c.code)).find(Boolean) ?? null;
    const w = wSap ?? (candidates.length ? rawByCode.get(candidates[0].code) ?? null : null);
    const v = w ? variantOf(w) : null;
    const brandSide = families.includes('HomeLane') ? 'HL' : families.includes('DesignCafe') ? 'DC' : 'HL';
    const perBoard = v ? num(col(v, new RegExp(`^${brandSide} price`))) : null;
    const mainDesc = v ? col(v, new RegExp(`^${brandSide} main`)) : null;
    const sq = sqftOf(r.BoardSize || sm?.ParamName);
    const purchase = perBoard ? { perBoard, perSqft: Math.round((perBoard / sq) * 100) / 100, sqft: sq, variant: v.Variant, how: !wSap ? "the candidate code's variant, main board: an approximation, to confirm" : mainDesc && normDesc(mainDesc) === normDesc(w.Description) ? "this board is its variant's main board" : "its variant's main board (another thickness or make): an approximation" } : null;

    // Nucleus base price, now and when first priced
    const np = npById.get(id);
    const pv = np?.prices ?? [], first = pv.findIndex((x) => x != null);
    const nucleus = np && pv[L] != null ? { v: pv[L], proc: np.processing?.[L] ?? null, version: vname, first: first >= 0 ? pv[first] : null, firstVersion: first >= 0 ? prices.versions[first].name : null } : null;
    const dp = dumpPrice.get(id);

    return {
      id, key: `boards:${id}`, name, type: { id: Number(r.CMID), name: tname }, colour, thickness: thk, finish: String(r.FinishType ?? '').trim(), size: String(r.BoardSize ?? '').trim(),
      mfg: String(r.MfgCode ?? '').trim(), group: String(r.FinishGroup ?? '').trim(), grain: yes(r.HasGrain), backPanel: yes(r.BackPanel),
      live, why, changed: day10(r.ModifiedDate), created: day10(r.CreatedDate), tags, families, cities: cityN.get(id) ?? 0,
      cabinet: t ? yes(t.IsCabinet) : null, shutter: t ? yes(t.IsShutter) : null, postLam: t ? yes(t.IsPostLam) : null,
      sap: { desc: sm?.ParamName ?? null, pg: sm?.PurchasingGroup ?? null, mrp: sm?.MrpType ?? null, mtype: sm?.MaterialType ?? null, mgroup: sm?.MaterialGroupName ?? null, hsn: sm?.HSNCode ?? null,
        codes: sapRows.map((c) => ({ code: c.code, descr: c.descr, cat: c.cat ?? null, sub: c.sub ?? null, c90: c.c90 ?? null })), candidates, how: sapHow },
      nucleus, dumpPrice: dp ? { v: num(dp.BasePrice), proc: num(dp.ProcessingPrice), pvid: num(dp.PVID) } : null,
      purchase, wb: w ? { variant: w.Variant, sub: w['Sub-category'], c6m: num(w['6m cons']), grouped: w['How grouped'] } : null,
      c90: sapRows.length ? sapRows.reduce((s, c) => s + (c.c90 ?? 0), 0) : null,
    };
  });

  // ---------- the three states: current (above), the category team's recommended path (V1.1) and ours (src/recommend.mjs)
  const stemOf = (n) => String(n ?? '').replace(/\s*\((Regular|6 mm)\)\s*$/, '').replace(/\s*\(DC:[^)]*\)/, '').trim();
  const teamVariants = new Map();
  for (const t of (team?.items ?? []).filter((x) => x.g === 'core')) {
    const name = t.hn || t.dn, band = t.sub === '6 mm' ? '6 mm' : 'Regular';
    const side = (b, n, q, a, j) => (t.act?.rec?.[b] ? { action: t.act.rec[b][0], why: t.act.rec[b][1] ?? '', q: q ?? null, abc: a || null, jit: j || null, mod: t.act?.mod?.[b]?.[0] ?? null } : null);
    teamVariants.set(`${stemOf(name)}|${band}`, { name: name.replace(/\s*\((Regular|6 mm)\)\s*$/, ''), band, st: t.st, H: side('H', t.hn, t.hq, t.ha, t.hj), C: side('C', t.dn, t.dq, t.da), note: t.note ?? '' });
  }
  const UNCOLOURED = /^(RAW|BSF|-|NATURAL WOOD|CLEAR|BIRCH|)$/i;
  for (const i of items) {
    const g = gradeOf(i.type.id, i.type.name);
    i.grade = g.grade; i.gradeSure = g.sure; i.gradeWhy = g.why ?? null; i.band = bandOf(i.thickness);
    i.variant = `${i.grade}|${i.band}`;
    const stem = BOARD_GRADES[i.grade]?.stem;
    const tv = stem ? teamVariants.get(`${stem}|${i.band}`) : null;
    i.team = tv ? { name: `${tv.name} (${tv.band})`, H: tv.H?.action ?? null, C: tv.C?.action ?? null } : null;
    i.physical = [i.grade, i.thickness, UNCOLOURED.test(i.colour.trim()) ? 'uncoloured' : i.colour.toUpperCase().trim(), i.finish].join('|');
  }
  // utilisation, the agreed rule: homes per Nucleus ID (45 + the board's ID on quote lines), per brand
  const useOf = (b, id) => { const u = use?.[b]?.byType?.['Core Material']?.[`45${id}`]; const H = use?.[b]; return u && H ? { homes: u.homes, share: u.homes / H.homes, h1: u.h1, h2: u.h2, trend: H.homesH1 && H.homesH2 ? (u.h2 / H.homesH2) / Math.max(u.h1 / H.homesH1, 1e-9) : null } : null; };
  for (const i of items) i.use = { HL: useOf('HL', i.id), DC: useOf('DC', i.id) };
  const groupUse = (lvl, key) => Object.fromEntries(['HL', 'DC'].map((b) => { const g = groups?.res?.[b]?.[lvl]?.[key], H = use?.[b]; return [b, g && H ? { homes: g.homes, share: g.homes / H.homes, h2: g.h2, trend: H.homesH2 && H.homesH1 && g.homes - g.h2 > 0 ? (g.h2 / H.homesH2) / ((g.homes - g.h2) / H.homesH1) : null } : null]; }));
  // the same physical board listed more than once: the first HomeLane row (else the lowest ID) stands for it
  const byPhysical = new Map();
  for (const i of items.filter((x) => x.live)) byPhysical.set(i.physical, [...(byPhysical.get(i.physical) ?? []), i]);
  for (const rows of byPhysical.values()) {
    const keep = [...rows].sort((a, b) => Number(b.families.includes('HomeLane')) - Number(a.families.includes('HomeLane')) || b.families.length - a.families.length || a.id - b.id)[0];
    for (const r of rows) { r.same = rows.filter((x) => x !== r).map((x) => x.key); r.dupOf = r === keep ? null : keep.key; }
  }
  for (const i of items) i.ours = i.live ? oursForBoard({ grade: i.grade, band: i.band, families: i.families, dupOf: i.dupOf ? items.find((x) => x.key === i.dupOf)?.name : null }) : null;

  // board types, with what hangs off each
  const typeList = [...types.values()].map((t) => {
    const id = Number(t.CMID), mine = items.filter((i) => i.type.id === id);
    return { id, name: String(t.CMName).trim(), display: String(t.CMDisplayName ?? '').trim(), live: yes(t.IsEnabled), changed: day10(t.ModifiedDate), cabinet: yes(t.IsCabinet), shutter: yes(t.IsShutter), postLam: yes(t.IsPostLam),
      skus: { live: mine.filter((i) => i.live).length, off: mine.filter((i) => !i.live).length }, finishes: [...(typeFinishes.get(id) ?? [])].sort(), products: [...(typeProducts.get(id) ?? [])].sort(), modules: typeModules.get(id) ?? { HomeLane: 0, DesignCafe: 0, other: 0 } };
  });

  // ---------- by variant (the category team's way of counting): current, their path and ours, side by side
  const liveItems = items.filter((i) => i.live);
  const variantMap = new Map();
  for (const i of liveItems) { const v = variantMap.get(i.variant) ?? { key: i.variant, grade: i.grade, band: i.band, rows: [] }; v.rows.push(i); variantMap.set(i.variant, v); }
  const byVariant = [...variantMap.values()].map((v) => {
    const fam = [...new Set(v.rows.flatMap((i) => i.families))];
    const stem = BOARD_GRADES[v.grade]?.stem, tv = stem ? teamVariants.get(`${stem}|${v.band}`) : null;
    const prices = v.rows.map((i) => i.nucleus?.v).filter((x) => x != null);
    return { key: v.key, grade: v.grade, band: v.band, use: BOARD_GRADES[v.grade]?.use ?? '', sure: v.rows.every((i) => i.gradeSure), confirm: [...new Set(v.rows.filter((i) => !i.gradeSure).map((i) => i.gradeWhy))],
      rows: v.rows.length, physical: new Set(v.rows.map((i) => i.physical)).size, dups: v.rows.filter((i) => i.dupOf).length,
      thicknesses: [...new Set(v.rows.map((i) => i.thickness))].sort((a, b) => a - b), colours: new Set(v.rows.map((i) => i.physical.split('|')[2])).size, families: fam,
      price: prices.length ? { min: Math.min(...prices), max: Math.max(...prices) } : null,
      team: tv, ours: oursForBoard({ grade: v.grade, band: v.band, families: fam, dupOf: null }), keys: v.rows.map((i) => i.key) };
  }).sort((a, b) => (a.team ? 0 : 1) - (b.team ? 0 : 1) || a.band.localeCompare(b.band) * -1 || b.rows - a.rows);
  const teamKept = [...teamVariants.values()].filter((t) => ['Retain', 'Consolidate', 'New'].includes(t.H?.action) || ['Retain', 'Consolidate', 'New'].includes(t.C?.action));
  const oursKeep = liveItems.filter((i) => i.ours?.action === 'Keep');
  const TARGETS = ['HDF / HDHMR', 'BWR ply', 'BWP RT', 'MDF (front core)', 'Thin MDF', 'Thin BWP RT'];
  const frame = {
    current: { rows: liveItems.length, physical: byPhysical.size, variants: byVariant.length, teamVariants: teamVariants.size, outside: byVariant.filter((v) => !v.team).length },
    team: { variants: teamKept.length, of: teamVariants.size, source: 'Catalogue Consolidation V1.1 (the category team), Recommended scenario', names: teamKept.map((t) => `${t.name} (${t.band})`) },
    ours: { variants: new Set(oursKeep.map((i) => i.ours.target)).size, targets: [...new Set(oursKeep.map((i) => i.ours.target))].sort((a, b) => TARGETS.indexOf(a) - TARGETS.indexOf(b)), rows: oursKeep.length, physical: new Set(oursKeep.map((i) => i.physical)).size, version: BOARD_RULES_VERSION, rules: BOARD_RULES },
  };

  // ---------- the category team's 13, as the top level; under each, the physical boards merged into it, then the rows
  const wbVariant = (name, band) => variants.find((v) => v['Sub-category'] === band && stemOf(v.Variant) === stemOf(name));
  const core = team?.groups?.core ?? {};
  const physOf = (rows) => { const m = new Map(); for (const i of rows) m.set(i.physical, [...(m.get(i.physical) ?? []), i]); return [...m.entries()].map(([k, rs]) => ({ key: k, name: `${rs[0].grade}, ${rs[0].thickness} mm, ${k.split('|')[2] === 'uncoloured' ? 'raw or plain' : k.split('|')[2].toLowerCase()}${rs[0].finish ? `, ${rs[0].finish}` : ''}`, keys: rs.map((i) => i.key), families: [...new Set(rs.flatMap((i) => i.families))], use: groupUse('p', k), ours: rs.find((i) => !i.dupOf)?.ours ?? rs[0].ours })).sort((a, b) => (b.use.HL?.homes ?? 0) + (b.use.DC?.homes ?? 0) - (a.use.HL?.homes ?? 0) - (a.use.DC?.homes ?? 0)); };
  const modulesOf = (rows) => { const ids = { HomeLane: new Set(), DesignCafe: new Set() }; for (const t of new Set(rows.map((i) => i.type.id))) for (const f of ['HomeLane', 'DesignCafe']) for (const x of typeModuleIds.get(t)?.[f] ?? []) ids[f].add(x); return { HomeLane: ids.HomeLane.size, DesignCafe: ids.DesignCafe.size }; };
  const lenses = (rows, tv, wv, grade) => ({
    use: { HL: null, DC: null },
    design: { use: BOARD_GRADES[grade]?.use ?? '', team: [core.hl, core.dc, core.dec].filter(Boolean), brands: [...new Set(rows.flatMap((i) => i.families))] },
    procure: { sapCodes: new Set(rows.flatMap((i) => i.sap.codes.map((c) => c.code))).size, groups: [...new Set(rows.map((i) => i.sap.pg).filter(Boolean))], stock: wv ? { HL: num(col(wv, /^HL stock items/)), DC: num(col(wv, /^DC stock items/)) } : null,
      price: wv ? { HL: num(col(wv, /^HL price/)), DC: num(col(wv, /^DC price/)) } : null, nucleus: (() => { const p = rows.map((i) => i.nucleus?.v).filter((x) => x != null && x >= 1); return p.length ? { min: Math.min(...p), max: Math.max(...p), placeholders: rows.filter((i) => i.nucleus && i.nucleus.v < 1).length } : null; })(),
      jit: tv?.H?.jit ?? null, makes: [...new Set(rows.map((i) => i.mfg).filter((x) => x && x !== '-'))].slice(0, 8) },
    waits: { modules: modulesOf(rows), pricing: 'module cost and price (step 2)', margins: 'margins by module (step 2)' },
  });
  const teamOrder = (team?.items ?? []).filter((x) => x.g === 'core').map((t) => `${stemOf(t.hn || t.dn)}|${t.sub === '6 mm' ? '6 mm' : 'Regular'}`);
  const tree = teamOrder.map((tk) => {
    const tv = teamVariants.get(tk), [stem, band] = tk.split('|');
    const grade = Object.entries(BOARD_GRADES).find(([, g]) => g.stem === stem)?.[0];
    const rows = liveItems.filter((i) => i.grade === grade && i.band === band);
    const ourKey = `${grade}|${band}`;
    const L = lenses(rows, tv, wbVariant(tv.name, band), grade); L.use = groupUse('v', ourKey);
    return { key: `team:${tk}`, name: `${tv.name} (${band === '6 mm' ? 'thin, 6 mm' : 'regular'})`, team: tv, grade, band, rows: rows.length, physical: physOf(rows), sure: rows.every((i) => i.gradeSure),
      ours: oursForBoard({ grade, band, families: L.design.brands.length ? L.design.brands : ['HomeLane', 'DesignCafe'], dupOf: null }), lenses: L };
  });
  const outside = byVariant.filter((v) => !v.team).map((v) => {
    const rows = v.keys.map((k) => items.find((i) => i.key === k)); const L = lenses(rows, null, null, v.grade); L.use = groupUse('v', v.key);
    return { key: `ours:${v.key}`, name: `${v.grade} (${v.band === '6 mm' ? 'thin' : 'regular'})`, team: null, grade: v.grade, band: v.band, rows: rows.length, physical: physOf(rows), sure: v.sure, ours: v.ours, lenses: L };
  });
  const homesTotal = { HL: use?.HL?.homes ?? null, DC: use?.DC?.homes ?? null };
  for (const i of items) i.text = describeBoard(i);
  for (const n of [...tree, ...outside]) n.text = describeVariant(n);

  // ---------- the checks the loop runs by code, before a person reviews
  const live = items.filter((i) => i.live);
  const nRates = all('select count(*) n from corematerialrates')[0].n, nTypes = all('select count(*) n from corematerials')[0].n;
  const orphans = items.filter((i) => !types.has(i.type.id));
  const noBrand = live.filter((i) => !i.tags.length), noPrice = live.filter((i) => !i.nucleus);
  const mismatch = items.filter((i) => i.nucleus && i.dumpPrice && i.dumpPrice.pvid === vid && Math.abs(i.dumpPrice.v - i.nucleus.v) > 0.005);
  const hlLive = live.filter((i) => i.families.includes('HomeLane')), dcLive = live.filter((i) => i.families.includes('DesignCafe'));
  const hlCode = hlLive.filter((i) => i.sap.codes.length), dcCand = dcLive.filter((i) => i.sap.candidates.length);
  const linked = new Set(items.flatMap((i) => i.sap.codes.map((c) => c.code)));
  const wbHL = raw.filter((w) => String(w.Brand).startsWith('Home')), wbHLlinked = wbHL.filter((w) => linked.has(String(w['Stock code'])));
  const fmt = (n) => Number(n).toLocaleString('en-IN');
  const checks = [
    { id: 'count', t: 'Every board SKU in the dump is listed', ok: items.length === nRates, say: `${fmt(live.length)} live boards on the page; the other ${fmt(items.length - live.length)} of the dump's ${fmt(nRates)} are switched off and sit on the Disabled tab only` },
    { id: 'types', t: 'Every board type is listed', ok: typeList.length === nTypes, say: `${fmt(typeList.length)} board types, ${fmt(nTypes)} in the dump` },
    { id: 'orphans', t: 'No board without its type', ok: orphans.length === 0, say: orphans.length ? `${fmt(orphans.length)} boards point to a type the dump does not have` : 'every board has its type', keys: orphans.map((i) => i.key) },
    { id: 'brand', t: 'Every live board has a brand tag', ok: noBrand.length === 0, say: noBrand.length ? `${fmt(noBrand.length)} live boards carry no brand in Nucleus` : 'every live board carries at least one brand', keys: noBrand.map((i) => i.key) },
    { id: 'price', t: 'Every live board has a Nucleus base price, or is marked', ok: true, say: `${fmt(live.length - noPrice.length)} of ${fmt(live.length)} live boards have a base price in ${vname}; ${fmt(noPrice.length)} have none in the pricing dump and are marked "not in source"`, keys: noPrice.map((i) => i.key) },
    { id: 'recheck', t: 'Prices agree with the config dump', ok: mismatch.length === 0, say: mismatch.length ? `${fmt(mismatch.length)} boards' ${vname} price differs between the pricing dump and the config dump` : `every board priced in both agrees to the paisa (${vname}, price version ${vid})`, keys: mismatch.map((i) => i.key) },
    { id: 'sap-hl', t: 'HomeLane boards: SAP code found', ok: null, say: `${fmt(hlCode.length)} of ${fmt(hlLive.length)} live HomeLane-family boards have their SAP code, matched by SAP's own description; the rest have no code with stock, or no SAP mapping in the dump`, keys: hlLive.filter((i) => !i.sap.codes.length).map((i) => i.key) },
    { id: 'sap-dc', t: 'DesignCafe boards: candidate SAP codes', ok: null, say: `${fmt(dcCand.length)} of ${fmt(dcLive.length)} live DesignCafe boards have candidate codes from the finishes workbook (by kind and thickness); DesignCafe's SAP codes are not in Snowflake, so these are to confirm`, keys: dcLive.filter((i) => !i.sap.candidates.length).map((i) => i.key) },
    { id: 'workbook', t: "The finishes workbook's HomeLane boards are linked", ok: null, say: `${fmt(wbHLlinked.length)} of ${fmt(wbHL.length)} HomeLane raw and prelam board codes in the workbook link to a Nucleus board; the rest are stock codes no Nucleus board points to`, list: wbHL.filter((w) => !linked.has(String(w['Stock code']))).map((w) => `${w['Stock code']} ${w.Description}`) },
    { id: 'purchase', t: 'Purchase price where the workbook has one', ok: null, say: `${fmt(live.filter((i) => i.purchase).length)} live boards have a purchase price from the workbook's variant table` },
    { id: 'same', t: 'The same board listed more than once', ok: null, say: `${fmt(live.length)} live rows are ${fmt(byPhysical.size)} physical boards (grade, thickness, colour, finish): ${fmt(live.filter((i) => i.dupOf).length)} rows copy another, under another brand's or product line's name`, keys: live.filter((i) => i.dupOf).map((i) => i.key) },
    { id: 'grade', t: 'Every live board has a grade', ok: live.every((i) => i.grade !== 'Not read yet'), say: `${fmt(live.filter((i) => i.gradeSure).length)} read with certainty; ${fmt(live.filter((i) => !i.gradeSure).length)} to confirm (DesignCafe's HYDMR and Hydron+, QP's Waterproof + and Q Standard)`, keys: live.filter((i) => !i.gradeSure).map((i) => i.key) },
  ];
  return { label: 'Boards', unit: 'rupees a sq ft', loop: '1.1', items, types: typeList, variants: byVariant, tree, outside, homesTotal, useRule: use?.rule ?? null, frame, checks, sample: sample(live, 10, seed).map((i) => i.key), sources: SRC, version: vname };
}

export function buildInputs() {
  const DatabaseSync = createRequire(import.meta.url)('node:sqlite').DatabaseSync;
  const db = new DatabaseSync(STAGE, { readOnly: true });
  const all = (sql, ...p) => db.prepare(sql).all(...p);
  const prices = read(PRICING);
  const sap = readIf(path.join(DATA, 'sap.json'), { rows: [] });
  const wbDir = path.join(DATA, 'workbooks');
  const wb = fs.existsSync(wbDir) ? Object.fromEntries(fs.readdirSync(wbDir).filter((f) => f.endsWith('.json')).map((f) => [f.replace('.json', ''), read(path.join(wbDir, f))])) : {};
  const seed = new Date().toISOString().slice(0, 10);
  const out = {
    made: new Date().toISOString(),
    sources: { dump: 'Nucleus config dump, preprod, 6 Nov 2026, as SKU Creator V2 staged it (read-only)', pricing: `Nucleus Pricing, from the pricing dump (${prices.versions[prices.latest].name} the latest version)`, sap: sap.source ?? 'not imported', team: 'The category team\'s Catalogue Consolidation V1.1 (its own engine, run unchanged): their 13 core variants and the Recommended scenario', workbooks: Object.values(wb).map((w) => `${w.file} (read ${w.read})`).join('; ') || 'not read' },
    categories: {
      boards: buildBoards({ all, prices, sap, wb, seed, team: readIf(path.join(DATA, 'artifact.json'), null), use: readIf(path.join(DATA, 'use.json'), null), groups: readIf(path.join(DATA, 'use-groups-boards.json'), null) }),
      shades: buildShades({ all, prices, sap, decisions: readIf(path.join(DATA, 'decisions.json'), null), use: readIf(path.join(DATA, 'use-shades.json'), null), seed, pictures: readIf(path.join(DATA, 'pictures.json'), null) }),
    },
  };
  const use = readIf(path.join(DATA, 'use.json'), null);
  out.categories.edgebands = buildEdgebands({ all, prices, use, shades: out.categories.shades, seed });
  out.categories.handles = buildHandles({ all, prices, use, artifact: readIf(path.join(DATA, 'artifact.json'), null), seed, pictures: readIf(path.join(DATA, 'pictures.json'), null) });
  Object.assign(out.categories, buildHardwareAcc({ all, prices, use, artifact: readIf(path.join(DATA, 'artifact.json'), null), seed, pictures: readIf(path.join(DATA, 'pictures.json'), null) }));
  out.categories.glass = buildGlassLegs({ all, prices, use, seed, pictures: readIf(path.join(DATA, 'pictures.json'), null) });
  db.close();
  // a prelam board's colour picture: the prelam or laminate shade of the same name that has one
  const nn = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const byName = new Map(); for (const p of Object.values(out.categories.shades.phys)) if (p.picture && ['Prelam', 'Laminate'].includes(p.family)) for (const n of p.name.split(' / ')) if (!byName.has(nn(n))) byName.set(nn(n), p);
  // a raw board's picture: SKU Creator's drawn sample of its core (scripts/own-pictures.mjs), said to be a drawing
  const pics = readIf(path.join(DATA, 'pictures.json'), null), drawn = (k) => { const b = pics?.byBoard?.[k], f = b && pics.pictures[b.picture]; return f ? { file: f.file, hex: b.hex ?? f.hex, source: b.source, closeness: b.closeness, from: f.from } : null; };
  for (const i of out.categories.boards.items) { const p = !/^(raw|bsf|-|)$/i.test(i.colour) ? byName.get(nn(i.colour)) : null; i.picture = p ? { ...p.picture, closeness: `its colour, ${p.name} (${p.code}), matched by name` } : drawn(i.key); }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const out = buildInputs();
  fs.writeFileSync(OUT, JSON.stringify(out));
  for (const [k, c] of Object.entries(out.categories)) {
    console.log(k !== 'boards' ? `${k}: ${c.rows.length} rows (${c.rows.filter((r) => r.live).length} live), ${c.items.length} ${c.nouns?.items ?? 'décors and laminates'} in ${c.groups.length} groups` : `${k}: ${c.items.length} SKUs (${c.items.filter((i) => i.live).length} live), ${c.types.length} types`);
    for (const x of c.checks) console.log(`  ${x.ok === true ? 'ok ' : x.ok === false ? 'NO ' : ' · '} ${x.t}: ${x.say}`);
  }
}
