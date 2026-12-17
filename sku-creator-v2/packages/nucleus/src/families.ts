// Stage N3: HomeLane's modules as V2 families, each with its one sizing, and DesignCafe's copies folded onto them (PD,
// 6 Nov 2026). Every module the rules let in (or hold) gets one row:
//   - known: V2 holds a family built from it (by Nucleus's own id). Its sizing becomes Nucleus's, as a change of its
//     own on the family's item (a V2 variant of it, B2S-OT or B1S-S-450-590, keeps the sizes it was made for);
//   - new: a family to make, with its V2 category (learnt from the families V2 holds: a Nucleus product's modules go
//     where V2 put the ones it has), its code, and its spec drafted from Nucleus's tables as V2's generator reads it.
// A DesignCafe module whose name, less its DC mark, is a HomeLane family's folds onto it as a brand layer (later).
// The drafting is checked on the families V2 holds: drafted from the dump, they should say what V2's specs say.
import type { DatabaseSync } from 'node:sqlite';
import type { DimSizing, ModuleSizing } from './sizing.ts';

type Row = Record<string, any>;
export interface Front { name: string; type: string; w: string; h: string; x: string; y: string; z: string }
export interface DraftSpec {
  source: 'nucleus'; id: number; code: string; name: string; module_class: string; construction: string; front_combo: string;
  flags: { wall: boolean; tall: boolean; base: boolean; gola: boolean; suspended: boolean; alu_frame: boolean; legs: boolean; corner: boolean; countertop: boolean; no_hinge_holes: boolean };
  skirt_mm: number | null; fronts: Front[]; exported: string;
}
export interface V2Module { sku_id: string; code: string; category: string; csubtid: number; params: Record<string, { min_value: number | null; max_value: number | null; step: number | null; default_value: number | null }>; module?: Partial<DraftSpec> }
export interface SizeEdit { sku_id: string; code: string; params: Record<string, { min_value: number; max_value: number; step: number; default_value?: number }>; words: string[] }
export interface FamilyRow { id: number; name: string; state: 'known' | 'new' | 'later' | 'held'; family: string | null; category: string | null; rule: string; detail: string }

const b = (x: unknown) => Number(x) === 1;
const KEYS = { W: 'width_mm', H: 'height_mm', D: 'depth_mm' } as const;
/** a module's name less DesignCafe's mark, to find its HomeLane twin */
export const lessDc = (s: string) => s.trim().toLowerCase().replace(/(^dc[-_ ]+|[-_ ]+dc$|[-_ ]dc[-_ ])/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** A module's spec as V2's generator reads it, drafted from Nucleus's tables (the same fields Nucleus's own module
 *  export gave the families V2 holds). */
export function draftSpecs(stage: DatabaseSync, ids: Set<number>, exported: string): Map<number, DraftSpec> {
  const all = (sql: string) => stage.prepare(sql).all() as Row[];
  const cst = new Map(all('select CSTID, CTID, SCID from cabinetshuttertypes').map((r) => [Number(r.CSTID), r]));
  const ct = new Map(all('select * from cabinettypes').map((r) => [Number(r.CTID), r]));
  const sc = new Map(all('select SCID, Name, HasAluFrame from shuttercombinations').map((r) => [Number(r.SCID), r]));
  const cct = new Map(all('select CCTID, TypeName from cabinetconstructiontypes').map((r) => [Number(r.CCTID), String(r.TypeName)]));
  const stCode = new Map(all('select STID, Code from shuttertypes').map((r) => [Number(r.STID), String(r.Code ?? '')]));
  // the front combination V2 names is the shutter subtype's ("KIT-2S"), not the combination's ("2 shutter")
  const sts = new Map(all('select STSID, Name from shuttersubtypes').map((r) => [Number(r.STSID), String(r.Name ?? '').trim()]));
  // a module whose own shutter subtype has no fronts takes them from the subtypes it lists
  const listedSts = new Map<number, number[]>();
  for (const r of all('select CSubTID, STSID from cabinetshuttersubtypes order by CSTSID')) listedSts.set(Number(r.CSubTID), [...(listedSts.get(Number(r.CSubTID)) ?? []), Number(r.STSID)]);
  const dims = new Map<number, Row[]>();
  for (const d of all('select * from shuttersubtypedims order by STSDID')) dims.set(Number(d.STSID), [...(dims.get(Number(d.STSID)) ?? []), d]);
  const out = new Map<number, DraftSpec>();
  for (const m of all('select * from cabinetsubtypes')) {
    const id = Number(m.CSubTID);
    if (!ids.has(id)) continue;
    const c = cst.get(Number(m.CSTID)), t = ct.get(Number(c?.CTID)), combo = sc.get(Number(c?.SCID));
    const s = (x: unknown) => (x === null || x === undefined ? '' : String(x).trim());
    const stsid = dims.has(Number(m.STSID)) ? Number(m.STSID) : (listedSts.get(id) ?? []).find((x) => dims.has(x)) ?? Number(m.STSID);
    out.set(id, {
      source: 'nucleus', id, code: s(m.Name), name: s(m.Remarks) || s(m.Name), module_class: s(t?.Name), construction: s(cct.get(Number(m.CCTID))), front_combo: sts.get(stsid) ?? s(combo?.Name),
      flags: { wall: b(t?.IsWallMounted), tall: b(t?.IsTallCabinet), base: b(t?.IsBaseCabinet), gola: b(t?.IsGola), suspended: b(t?.IsSuspended), alu_frame: b(combo?.HasAluFrame), legs: b(m.HasLegs), corner: b(m.IsCorner), countertop: b(m.HasCounterTop), no_hinge_holes: b(m.IsHingeHoleNotRequired) },
      skirt_mm: m.SkirtHeight === null || m.SkirtHeight === undefined || m.SkirtHeight === '' ? null : Number(m.SkirtHeight),
      // in the order Nucleus's module export gave them: by name
      fronts: (dims.get(stsid) ?? []).map((d) => ({ name: s(d.Description), type: stCode.get(Number(d.STID)) ?? '', w: s(d.Width), h: s(d.Height), x: s(d.XOffset), y: s(d.YOffset), z: s(d.ZOffset) }))
        .sort((p, q) => p.name.localeCompare(q.name, 'en', { sensitivity: 'base' })),
      exported,
    });
  }
  return out;
}

/** Where a drafted spec and V2's say different things (the drafting's check). */
export function specDiff(a: DraftSpec, v: Partial<DraftSpec>): string[] {
  const out: string[] = [];
  for (const k of ['module_class', 'construction', 'front_combo'] as const) if ((v[k] ?? '').trim() !== a[k]) out.push(`${k}: "${v[k]}" in V2, "${a[k]}" drafted`);
  for (const [k, x] of Object.entries(a.flags)) if (v.flags && !!(v.flags as Record<string, boolean>)[k] !== x) out.push(`flag ${k}`);
  // a "no shutter" row is no front (V2's older import repeated it, three to a module)
  const real = (fs: Front[]) => fs.filter((f) => f.type.toUpperCase() !== 'NS');
  const vf = real((v.fronts ?? []) as Front[]), af = real(a.fronts);
  if (vf.length !== af.length) out.push(`${vf.length} fronts in V2, ${af.length} drafted`);
  else af.forEach((f, i) => { const g = vf[i] as Front; if (g && (g.name !== f.name || g.w.replace(/\s/g, '') !== f.w.replace(/\s/g, '') || g.h.replace(/\s/g, '') !== f.h.replace(/\s/g, ''))) out.push(`front ${i + 1}: ${g.name} ${g.w} x ${g.h} in V2, ${f.name} ${f.w} x ${f.h} drafted`); });
  return out;
}

/** A dimension's sizing as one of V2's number settings: a grid exactly, one listed size as itself; several listed
 *  sizes off any one grid it cannot hold yet (null). */
export function asSetting(d: DimSizing): { min_value: number; max_value: number; step: number } | null {
  if (d.kind === 'grid') return d.extra.length ? null : { min_value: d.min, max_value: d.max, step: d.step };
  if (d.kind === 'list' && d.values.length === 1) return { min_value: d.values[0], max_value: d.values[0], step: 1 };
  return null;
}

/** The families: one row for each module the rules let in or hold, the size edits for the families V2 holds, the new
 *  families' drafted specs, and DesignCafe's twins. */
export function families(stage: DatabaseSync, decisions: DatabaseSync, v2: V2Module[], exported: string) {
  const all = (db: DatabaseSync, sql: string) => db.prepare(sql).all() as Row[];
  const mods = all(decisions, `select id, name, fate, rule, detail, sizing from module`);
  const inside = mods.filter((m) => m.fate === 'in' || m.fate === 'hold');
  const ids = new Set(inside.map((m) => Number(m.id)));
  const specs = draftSpecs(stage, ids, exported);
  const byId = new Map<number, V2Module[]>();
  for (const v of v2) byId.set(v.csubtid, [...(byId.get(v.csubtid) ?? []), v]);
  // where V2 put the modules of each Nucleus product: the category a new one of that product goes in
  const prodOf = new Map<number, number[]>();
  for (const r of all(stage, 'select PRID, CSubTID from productmodules')) prodOf.set(Number(r.CSubTID), [...(prodOf.get(Number(r.CSubTID)) ?? []), Number(r.PRID)]);
  const prodCat = new Map<number, Map<string, number>>();
  for (const v of v2) for (const p of prodOf.get(v.csubtid) ?? []) { const m = prodCat.get(p) ?? new Map(); m.set(v.category, (m.get(v.category) ?? 0) + 1); prodCat.set(p, m); }
  const pname = new Map(all(stage, 'select PRID, Name from products').map((r) => [Number(r.PRID), String(r.Name)]));
  const codes = new Map(v2.map((v) => [v.code.toLowerCase(), v.csubtid]));

  const rows: FamilyRow[] = [], edits: SizeEdit[] = [], drafts: DraftSpec[] = [], checks: { id: number; code: string; diff: string[] }[] = [];
  const held: { code: string; why: string }[] = [];
  for (const m of inside) {
    const id = Number(m.id), sizing = JSON.parse(m.sizing ?? 'null') as ModuleSizing | null, spec = specs.get(id)!;
    const known = byId.get(id);
    if (known) {
      for (const v of known) if (v.module) checks.push({ id, code: v.code, diff: specDiff(spec, v.module) });
      // the family's own item (its code is Nucleus's name) takes Nucleus's sizing; V2's variants keep theirs
      const own = known.find((v) => v.code.toLowerCase() === String(m.name).trim().toLowerCase()) ?? (known.length === 1 ? known[0] : null);
      rows.push({ id, name: m.name, state: 'known', family: own?.code ?? known[0].code, category: (own ?? known[0]).category, rule: 'nx.family.known', detail: `in V2 as ${known.map((k) => k.code).join(', ')}` });
      if (!sizing || !own) { if (!own) held.push({ code: known.map((k) => k.code).join(', '), why: "V2's variants of one Nucleus module, none of them its own: kept as they are (nx.size.v2-variant)" }); continue; }
      const params: SizeEdit['params'] = {}, words: string[] = [];
      for (const k of ['W', 'H', 'D'] as const) {
        const want = asSetting(sizing[k]), have = own.params[KEYS[k]];
        if (!want) { held.push({ code: own.code, why: `${KEYS[k].replace('_mm', '')}: Nucleus lists ${sizing[k].kind === 'list' ? (sizing[k] as { values: number[] }).values.length : 'extra'} sizes off one grid; V2's setting cannot hold a list yet (nx.size.list)` }); continue; }
        if (!have || (have.min_value === want.min_value && have.max_value === want.max_value && have.step === want.step)) continue;
        const def = have.default_value != null && have.default_value >= want.min_value && have.default_value <= want.max_value && (have.default_value - want.min_value) % want.step === 0 ? undefined : want.min_value + Math.round((Math.min(Math.max(Number(have.default_value ?? want.min_value), want.min_value), want.max_value) - want.min_value) / want.step) * want.step;
        params[KEYS[k]] = { ...want, ...(def !== undefined ? { default_value: def } : {}) };
        words.push(`${KEYS[k].replace('_mm', '')} ${have.min_value}-${have.max_value} at ${have.step} to ${want.min_value}-${want.max_value} at ${want.step}`);
      }
      if (words.length) edits.push({ sku_id: own.sku_id, code: own.code, params, words });
      continue;
    }
    // a new family: its category from where V2 put its products' modules, its code Nucleus's name unless V2 has it
    const votes = new Map<string, number>();
    for (const p of prodOf.get(id) ?? []) for (const [c, n] of prodCat.get(p) ?? []) votes.set(c, (votes.get(c) ?? 0) + n);
    const top = [...votes].sort((a, b) => b[1] - a[1]);
    const category = top[0]?.[0] ?? null;
    const taken = codes.has(String(m.name).trim().toLowerCase());
    const code = taken ? `${String(m.name).trim()}-NX${id}` : String(m.name).trim();
    if (!category) { rows.push({ id, name: m.name, state: 'held', family: code, category: null, rule: 'nx.family.category', detail: `no V2 category: none of its products (${(prodOf.get(id) ?? []).slice(0, 3).map((p) => pname.get(p)).join(', ')}) has a module in V2; for the Librarian` }); continue; }
    drafts.push({ ...spec, code });
    rows.push({ id, name: m.name, state: m.fate === 'hold' ? 'held' : 'new', family: code, category, rule: taken ? 'nx.family.code' : 'nx.family.new', detail: `${m.fate === 'hold' ? `held by ${m.rule}; ` : ''}${category}${top.length > 1 ? ` (${top[0][1]} of ${top.reduce((n, x) => n + x[1], 0)} votes)` : ''}${taken ? `; coded ${code}, since V2's ${m.name} is another module` : ''}` });
  }

  // a family no product placed goes where its room's families went, when one category holds most of them (at least
  // 75% of 20 or more); else the Librarian places it (rule nx.family.category)
  const roomOf = new Map(all(stage, 'select PRID, RID from products').map((r) => [Number(r.PRID), Number(r.RID)]));
  const roomName = new Map(all(stage, 'select RID, Name from rooms').map((r) => [Number(r.RID), String(r.Name)]));
  const roomCat = new Map<number, Map<string, number>>();
  for (const r of rows) if (r.category) for (const rid of new Set((prodOf.get(r.id) ?? []).map((p) => roomOf.get(p)!))) { const m = roomCat.get(rid) ?? new Map(); m.set(r.category, (m.get(r.category) ?? 0) + 1); roomCat.set(rid, m); }
  const byRoom = (id: number): { category: string; why: string } | null => {
    const votes = new Map<string, number>();
    for (const rid of new Set((prodOf.get(id) ?? []).map((p) => roomOf.get(p)!))) {
      const m = roomCat.get(rid);
      if (!m) continue;
      const n = [...m.values()].reduce((a, b) => a + b, 0), [cat, k] = [...m].sort((a, b) => b[1] - a[1])[0];
      if (n >= 20 && k / n >= 0.75) votes.set(cat, (votes.get(cat) ?? 0) + 1);
    }
    const best = [...votes].sort((a, b) => b[1] - a[1]);
    return best.length === 1 || (best.length > 1 && best[0][1] > best[1][1]) ? { category: best[0][0], why: `by its room (${[...new Set((prodOf.get(id) ?? []).map((p) => roomName.get(roomOf.get(p)!)))].slice(0, 2).join(', ')})` } : null;
  };
  for (const r of rows) {
    if (r.rule !== 'nx.family.category' || r.category) continue;
    const got = byRoom(r.id);
    if (!got) continue;
    const spec = specs.get(r.id)!;
    drafts.push({ ...spec, code: r.family! });
    Object.assign(r, { state: 'new', category: got.category, rule: 'nx.family.category', detail: `${got.category}, ${got.why}` });
  }

  // DesignCafe's modules: each onto its HomeLane twin by name, a brand layer later
  const hlByName = new Map(rows.filter((r) => r.family).map((r) => [lessDc(String(r.name)), r]));
  const dc: { id: number; name: string; twin: string | null; same_construction: boolean | null }[] = [];
  const cctOf = new Map(all(stage, 'select CSubTID, CCTID from cabinetsubtypes').map((r) => [Number(r.CSubTID), Number(r.CCTID)]));
  const cctName = new Map(all(stage, 'select CCTID, TypeName from cabinetconstructiontypes').map((r) => [Number(r.CCTID), String(r.TypeName).trim().toLowerCase().replace(/[-_ ]*dc$/, '')]));
  for (const m of mods.filter((x) => x.fate === 'later' && x.rule === 'nx.brand' && /^DesignCafe/.test(String(x.detail)))) {
    const twin = hlByName.get(lessDc(String(m.name)));
    dc.push({ id: Number(m.id), name: m.name, twin: twin?.family ?? null, same_construction: twin ? cctName.get(cctOf.get(Number(m.id))!) === cctName.get(cctOf.get(twin.id)!) : null });
  }
  return { rows, edits, drafts, checks, held, dc };
}
