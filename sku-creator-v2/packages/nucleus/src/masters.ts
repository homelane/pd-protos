// Stage N1: Nucleus's masters that HomeLane's modules use, each crosswalked to V2 (PD, 6 Nov 2026). Every finish type,
// board, hardware make and part, shade and city gets one row: the V2 master it is (known), the one it would be added as
// (new), or why not (later, left out, held, for an agent), with the rule that decided it. What is new is proposed to V2
// as one change set of masters, never written to V2 here.
//   Shades are matched by V2's own shade-card matcher (HomeLane code, maker and number, finish and name), handed in so
// this runs against a server or a store alike. Nucleus's copies of one shade (nx.shade.same) cross to one V2 shade.
import type { DatabaseSync } from 'node:sqlite';

export type XState = 'known' | 'new' | 'later' | 'left-out' | 'held' | 'agent';
export interface XRow { kind: string; nucleus: string; name: string; state: XState; v2: string | null; rule: string; detail: string }
export interface NewMaster { kind: 'material' | 'finish' | 'shade' | 'hardware'; code: string; data: Record<string, unknown>; why: string }
export interface V2Master { kind: string; code: string; state: string; data: { name: string; [k: string]: unknown } }
/** a card row as V2's matcher reads it, and what it said */
export interface ShadeRow { sheet: string; row: number; name: string; shade_no: string | null; vendor: string | null; finish: string; type?: string | null; family?: string | null; status?: string | null }
export interface ShadeMatch { row: number; state: 'new' | 'known' | 'skip'; code: string | null; why: string; data?: Record<string, unknown> }

type Row = Record<string, any>;
const norm = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const slug = (s: unknown) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** a name without the finish words V2 adds to some, as V2's matcher reads it */
const nameKey = (s: unknown) => norm(String(s ?? '').replace(/\b(lacquered glass|laminate|acrylic|membrane|prelam|veneer|glass|finish)\b/gi, ''));
const blank = (s: unknown) => !String(s ?? '').trim() || /^[-0]$/.test(String(s).trim());

/** nx.finish.map, nx.finish.new: a Nucleus finish type to the V2 finish it is, by its family and name. */
export function finishOf(name: string, types: string): { code: string; rule: string; name?: string } | null {
  const n = name.toLowerCase();
  if (/aluminium/i.test(types) || /aluminium|floor to ceiling/.test(n)) return { code: 'aluminium-profile', rule: 'nx.finish.new', name: 'Aluminium profile' };
  if (/jaali/i.test(types) || /jaali/.test(n)) return { code: 'jaali', rule: 'nx.finish.new', name: 'Jaali' };
  const tries: [RegExp, string][] = [[/acrylic/, 'acrylic'], [/membrane|teerth/, 'membrane'], [/\bpu\b|pu-|pu finish/, 'pu'], [/hgp|high gloss/, 'high-gloss'],
    [/veneer/, 'veneer'], [/mirror/, 'mirror'], [/prelam|pl mfc|\bmfc\b/, 'prelam'], [/laminate/, 'laminate']];
  for (const [re, code] of tries) if (re.test(n)) return { code, rule: 'nx.finish.map' };
  return null;
}

/** nx.material.map, nx.material.new: a Nucleus core material to the V2 board it is, and whether it comes prelaminated. */
export function materialOf(name: string): { code: string; rule: string; name?: string; prelam: boolean } | null {
  const n = name.toLowerCase(), prelam = /prelam|^pl |plpb|postlam|pl mfc/.test(n);
  const tries: [RegExp, string, string?][] = [[/\bmr ply/, 'mr-plywood', 'MR Plywood'], [/commercial ply/, 'commercial-plywood', 'Commercial Plywood'], [/comply/, 'comply', 'Comply'],
    [/rubber ?wood/, 'rubber-wood', 'Rubber wood'], [/\bwpc\b/, 'wpc', 'WPC board'], [/bwp/, 'bwp-plywood'], [/bwr/, 'bwr-plywood'], [/hdhmr/, 'hdhmr'],
    [/hgp|hdf/, 'hdf'], [/mdf/, 'mdf'], [/plpb|\bpb\b|pb-|mfc|particle/, 'particle-board']];
  for (const [re, code, nm] of tries) if (re.test(n)) return { code, rule: nm ? 'nx.material.new' : 'nx.material.map', ...(nm ? { name: nm } : {}), prelam };
  return null;
}

/** Everything HomeLane's modules (in or held) use, from a stage and its decisions. */
export function usedByHomeLane(stage: DatabaseSync, decisions: DatabaseSync, city: string) {
  const all = (db: DatabaseSync, sql: string, ...p: (string | number)[]) => db.prepare(sql).all(...p) as Row[];
  const ids = new Set(all(decisions, `select id from module where fate in ('in', 'hold')`).map((r) => Number(r.id)));
  const mods = all(stage, 'select CSubTID, CCTID, STSID from cabinetsubtypes').filter((m) => ids.has(Number(m.CSubTID)));
  const cct = new Set(mods.map((m) => Number(m.CCTID))), sts = new Set(mods.map((m) => Number(m.STSID)));
  const series = new Set(all(stage, 'select CSubTID, FTSID from cabinetfinishseriestypes').filter((r) => ids.has(Number(r.CSubTID))).map((r) => Number(r.FTSID)));
  const ftids = new Set([...all(stage, 'select CSubTID, FTID from cabinetfinishtypes').filter((r) => ids.has(Number(r.CSubTID))).map((r) => Number(r.FTID)),
    ...all(stage, 'select FTSID, FTID from finishtypeseries').filter((r) => series.has(Number(r.FTSID))).map((r) => Number(r.FTID))]);
  const cms = new Set([...all(stage, 'select CSubTID, CMID from modulecores').filter((r) => ids.has(Number(r.CSubTID))).map((r) => Number(r.CMID)),
    ...all(stage, 'select CCTID, CMID from cabinetconstructiontypeassemblies where CMID is not null').filter((r) => cct.has(Number(r.CCTID))).map((r) => Number(r.CMID))]);
  const direct = new Set([...all(stage, 'select CCTID, HID from cabinetconstructiontypehardwares'), ...all(stage, 'select CCTID, HID from cabinetconstructiontypehardwareassemblies')]
    .filter((r) => cct.has(Number(r.CCTID))).map((r) => Number(r.HID)));
  for (const r of all(stage, 'select STSID, HID from shuttersubtypehardware')) if (sts.has(Number(r.STSID))) direct.add(Number(r.HID));
  const kit = all(stage, `select ParentID, HID from subassemblies where ParentType = 'Hardware Group'`);
  const groups = new Set(kit.map((r) => Number(r.ParentID)).filter((h) => direct.has(h)));
  const parts = new Set([...direct].filter((h) => !groups.has(h)));
  for (const r of kit) if (groups.has(Number(r.ParentID))) parts.add(Number(r.HID));
  const cityId = Number(all(stage, 'select CityID from cities where CityName = ?', city)[0]?.CityID);
  const inCity = new Set(all(stage, 'select FTSSID from cityshades where CityID = ? and IsEnabled = 1', cityId).map((r) => Number(r.FTSSID)));
  return { modules: ids.size, series, ftids, cms, groups, parts, inCity, cityId };
}

/** The crosswalk: one row for each master HomeLane's modules use, and the new masters to propose. */
export async function crosswalk(stage: DatabaseSync, decisions: DatabaseSync, v2: V2Master[], match: (rows: ShadeRow[]) => Promise<ShadeMatch[]>, opts: { city?: string; source: string }) {
  const city = opts.city ?? 'Bengaluru';
  const all = (sql: string, ...p: (string | number)[]) => stage.prepare(sql).all(...p) as Row[];
  const used = usedByHomeLane(stage, decisions, city);
  const have = (kind: string) => new Map(v2.filter((m) => m.kind === kind).map((m) => [m.code, m]));
  const rows: XRow[] = [], add: NewMaster[] = [];
  const x = (r: XRow) => rows.push(r);
  const adding = new Set<string>();
  const propose = (m: NewMaster) => { const k = `${m.kind}:${m.code}`; if (!adding.has(k)) { adding.add(k); add.push(m); } };
  const src = (table: string, id: unknown) => `${opts.source}: ${table} ${id}`;

  // cities: one first (PD, 6 Nov 2026)
  for (const c of all('select CityID, CityName, IsEnabled from cities order by CityID')) {
    const here = c.CityName === city;
    x({ kind: 'city', nucleus: String(c.CityID), name: c.CityName, state: here ? 'known' : 'later', v2: here ? slug(c.CityName) : null, rule: 'nx.city', detail: here ? 'the first city' : 'after the first city holds' });
  }

  // finishes
  const finishes = have('finish'), ftOf = new Map<number, string | null>(), ftOff = new Set<number>();
  for (const f of all('select FTID, Name, Types, IsEnabled from finishtypes order by FTID')) {
    const id = Number(f.FTID);
    if (!used.ftids.has(id)) continue;
    if (Number(f.IsEnabled) !== 1) { ftOf.set(id, null); ftOff.add(id); x({ kind: 'finish', nucleus: String(id), name: f.Name, state: 'left-out', v2: null, rule: 'nx.disabled', detail: 'disabled in Nucleus' }); continue; }
    const m = finishOf(String(f.Name), String(f.Types ?? ''));
    if (!m) { ftOf.set(id, null); x({ kind: 'finish', nucleus: String(id), name: f.Name, state: 'agent', v2: null, rule: 'nx.finish.unknown', detail: 'no V2 finish by its name: for the Librarian' }); continue; }
    ftOf.set(id, m.code);
    const known = finishes.has(m.code);
    if (!known) propose({ kind: 'finish', code: m.code, data: { name: m.name ?? m.code, family: String(f.Types ?? '').toLowerCase() || null, source: 'nucleus' }, why: `${m.rule}: from Nucleus's ${f.Name}` });
    x({ kind: 'finish', nucleus: String(id), name: f.Name, state: known ? 'known' : 'new', v2: m.code, rule: m.rule, detail: known ? `V2's ${finishes.get(m.code)!.data.name}` : `a new V2 finish, ${m.name}` });
  }

  // boards
  const materials = have('material');
  for (const c of all('select CMID, CMName, IsEnabled from corematerials order by CMID')) {
    const id = Number(c.CMID);
    if (!used.cms.has(id)) continue;
    const m = blank(c.CMName) ? null : materialOf(String(c.CMName));
    if (!m) { x({ kind: 'material', nucleus: String(id), name: c.CMName, state: blank(c.CMName) ? 'left-out' : 'agent', v2: null, rule: blank(c.CMName) ? 'nx.material.none' : 'nx.material.unknown', detail: blank(c.CMName) ? 'no material named' : 'no V2 board by its name: for the Librarian' }); continue; }
    const known = materials.has(m.code);
    if (!known) propose({ kind: 'material', code: m.code, data: { name: m.name ?? m.code, family: 'board', source: 'nucleus' }, why: `${m.rule}: from Nucleus's ${c.CMName}` });
    x({ kind: 'material', nucleus: String(id), name: c.CMName, state: known ? 'known' : 'new', v2: m.code, rule: m.rule, detail: `${known ? `V2's ${materials.get(m.code)!.data.name}` : `a new V2 board, ${m.name}`}${m.prelam ? ', prelaminated' : ''}` });
  }

  // hardware: kits stay with their constructions; their parts and the loose ones are the masters, under their makes
  const hardware = have('hardware');
  const hw = new Map(all('select HID, Name, Make, MfgCode, Category, UOM, IsEnabled from hardwares').map((h) => [Number(h.HID), h]));
  for (const g of used.groups) x({ kind: 'hardware kit', nucleus: String(g), name: hw.get(g)?.Name ?? '', state: 'later', v2: null, rule: 'nx.hardware.group', detail: "a kit of parts: its construction's, at N4" });
  for (const id of [...used.parts].sort((a, b) => a - b)) {
    const h = hw.get(id);
    if (!h) { x({ kind: 'hardware', nucleus: String(id), name: '', state: 'held', v2: null, rule: 'nx.none', detail: 'a part no hardware row describes' }); continue; }
    if (/dummy/i.test(`${h.Name} ${h.Make}`)) { x({ kind: 'hardware', nucleus: String(id), name: h.Name, state: 'left-out', v2: null, rule: 'nx.hardware.dummy', detail: 'named Dummy' }); continue; }
    if (blank(h.Make)) { x({ kind: 'hardware', nucleus: String(id), name: h.Name, state: 'agent', v2: null, rule: 'nx.hardware.no-maker', detail: 'no maker: for the Librarian' }); continue; }
    const make = slug(String(h.Make).split(/\s+/)[0]);
    if (!hardware.has(make)) propose({ kind: 'hardware', code: make, data: { name: String(h.Make).trim(), family: 'make', source: 'nucleus' }, why: `nx.hardware.make: ${h.Make}, a make V2 lacks` });
    const code = `${make}-${slug(blank(h.MfgCode) ? h.Name : h.MfgCode)}`.slice(0, 80);
    const known = hardware.has(code);
    if (!known) propose({ kind: 'hardware', code, data: { name: h.Name, family: 'part', make, model: blank(h.MfgCode) ? null : String(h.MfgCode), category: h.Category ?? null, uom: h.UOM ?? null, nucleus: { hid: id } }, why: `nx.hardware.model: Nucleus hardware ${id}` });
    x({ kind: 'hardware', nucleus: String(id), name: h.Name, state: known ? 'known' : 'new', v2: code, rule: 'nx.hardware.model', detail: `${h.Make}${blank(h.MfgCode) ? ', no maker\'s code: named by its name' : ` ${h.MfgCode}`}` });
  }

  // shades: each copy matched as a card row, then each set of copies crossed to one V2 shade
  const root = new Map<number, number>();
  for (const c of decisions.prepare(`select id, detail from cases where rule = 'nx.shade.same'`).all() as Row[]) root.set(Number(c.id), Number(/same as (\d+)/.exec(c.detail)?.[1]));
  const series = new Map(all('select FTSID, FTID, Name from finishtypeseries').map((s) => [Number(s.FTSID), s]));
  const shades = all('select FTSSID, Name, FTSID, Make, MfgCode, IsEnabled from finishtypeseriesshades where IsEnabled = 1 order by FTSSID').filter((s) => used.series.has(Number(s.FTSID)));
  const ftName = new Map(all('select FTID, Name from finishtypes').map((f) => [Number(f.FTID), String(f.Name)]));
  const card: ShadeRow[] = [], meta = new Map<number, { group: number; finish: string; maker: boolean }>();
  for (const s of shades) {
    const id = Number(s.FTSSID), ft = Number(series.get(Number(s.FTSID))?.FTID), finish = ftOf.get(ft);
    if (!finish) {
      x({ kind: 'shade', nucleus: String(id), name: s.Name, state: ftOff.has(ft) ? 'left-out' : 'held', v2: null, rule: 'nx.shade.finish', detail: ftOff.has(ft) ? `its finish type (${ftName.get(ft) ?? ft}) is disabled in Nucleus` : `its finish type (${ftName.get(ft) ?? ft}) has no V2 finish yet` });
      continue;
    }
    if (!used.inCity.has(id)) { x({ kind: 'shade', nucleus: String(id), name: s.Name, state: 'later', v2: null, rule: 'nx.shade.city', detail: `not sold in ${city} in Nucleus` }); continue; }
    meta.set(id, { group: root.get(id) ?? id, finish, maker: !blank(s.Make) });
    card.push({ sheet: ftName.get(ft) ?? String(ft), row: id, name: String(s.Name).trim(), shade_no: blank(s.MfgCode) ? null : String(s.MfgCode).trim(), vendor: blank(s.Make) ? null : String(s.Make).trim(), finish });
  }
  // a finish new in this set has no V2 shades to match: its shades are new as they are
  const newFinish = new Set(add.filter((a) => a.kind === 'finish').map((a) => a.code));
  const toMatch = card.filter((r) => !newFinish.has(r.finish));
  const matched = new Map((await match(toMatch)).map((m) => [m.row, m]));
  for (const r of card.filter((c) => newFinish.has(c.finish))) {
    const code = `${r.finish}-${slug(r.vendor ?? r.sheet).split('-')[0]}-${slug(r.shade_no || r.name)}`.slice(0, 80);
    matched.set(r.row, { row: r.row, state: 'new', code, why: `new ${r.finish} shade`, data: { name: r.name, finish_code: r.finish, vendor: r.vendor, shade_no: r.shade_no, hl_code: null, family: null, surface: null, availability: null, card: `${opts.source} > ${r.sheet}, row ${r.row}` } });
  }
  // one V2 shade for each set of copies in each V2 finish: a known one if any copy is known, else the first with a maker
  const byGroup = new Map<string, ShadeRow[]>();
  for (const r of card) { const k = `${meta.get(r.row)!.group}|${r.finish}`; byGroup.set(k, [...(byGroup.get(k) ?? []), r]); }
  const shadeCodes = have('shade');
  const later: { r: ShadeRow; m: ShadeMatch }[] = [];
  /** what each code the matcher made became: the known shade or the new one its copies cross to */
  const became = new Map<string, string>();
  /** codes and names whose shade waits for the Librarian: a twin of one waits with it */
  const waiting = new Set<string>();
  for (const [, members] of byGroup) {
    const ms = members.map((r) => ({ r, m: matched.get(r.row)! }));
    const known = ms.find((x) => x.m.state === 'known');
    const fresh = ms.filter((x) => x.m.state === 'new');
    const lead = known ?? fresh.find((x) => x.r.vendor) ?? fresh[0];
    if (lead && (known || lead.r.vendor)) for (const f of fresh) if (f.m.code) became.set(f.m.code, lead.m.code!);
    for (const { r, m } of ms) {
      const copy = lead && r.row !== lead.r.row ? `, a copy of ${lead.r.row}` : '';
      if (known) { x({ kind: 'shade', nucleus: String(r.row), name: r.name, state: 'known', v2: known.m.code, rule: m.state === 'known' ? 'nx.shade.match' : 'nx.shade.same', detail: `${known.m.why}${copy}` }); continue; }
      if (!lead) { later.push({ r, m }); continue; }
      if (!lead.r.vendor) { if (m.code) waiting.add(m.code); waiting.add(`${r.finish}|${nameKey(r.name)}`); x({ kind: 'shade', nucleus: String(r.row), name: r.name, state: 'agent', v2: null, rule: 'nx.shade.no-maker', detail: `no maker on any copy: for the Librarian${copy}` }); continue; }
      propose({ kind: 'shade', code: lead.m.code!, data: { ...lead.m.data, nucleus: { ftssid: ms.map((y) => y.r.row) } }, why: `nx.shade.match: ${lead.m.why}, Nucleus shade ${lead.r.row}${ms.length > 1 ? ` (+${ms.length - 1} copies)` : ''}` });
      x({ kind: 'shade', nucleus: String(r.row), name: r.name, state: 'new', v2: lead.m.code, rule: r.row === lead.r.row ? 'nx.shade.match' : 'nx.shade.same', detail: `${lead.m.why}${copy}` });
    }
  }
  // every copy passed over by the matcher (on the card twice): its twin, known or new, stands for it
  const twin = new Map<string, string>();
  for (const a of add) if (a.kind === 'shade') twin.set(`${a.data.finish_code}|${nameKey(a.data.name)}`, a.code);
  for (const c of shadeCodes.values()) twin.set(`${c.data.finish_code}|${nameKey(c.data.name)}`, c.code);
  for (const { r, m } of later) {
    const code = (m.code ? became.get(m.code) ?? (shadeCodes.has(m.code) ? m.code : null) : null) ?? twin.get(`${r.finish}|${nameKey(r.name)}`) ?? null;
    if (!code && ((m.code && waiting.has(m.code)) || waiting.has(`${r.finish}|${nameKey(r.name)}`))) { x({ kind: 'shade', nucleus: String(r.row), name: r.name, state: 'agent', v2: null, rule: 'nx.shade.no-maker', detail: `${m.why}: its twin waits for the Librarian` }); continue; }
    x({ kind: 'shade', nucleus: String(r.row), name: r.name, state: code ? (shadeCodes.has(code) ? 'known' : 'new') : 'held', v2: code, rule: code ? 'nx.shade.same' : 'nx.none', detail: code ? `${m.why}: the same as ${code}` : m.why });
  }
  return { rows, add, used: { modules: used.modules, finishes: used.ftids.size, boards: used.cms.size, kits: used.groups.size, parts: used.parts.size, shades: shades.length } };
}
