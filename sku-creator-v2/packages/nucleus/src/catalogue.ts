// Stage N10: one catalogue for modular (PD, 6 Nov 2026: "bring the data from the configurator dump and the pricing dump,
// because there's no point in having non-homogeneity in V2"; the dump matches production). Every HomeLane module the
// rules let in becomes a V2 family built from the dump, and V2's own library items are rebuilt from it:
//   - rebased: a V2 library item's module is the dump's (its definition, construction rows, kit, drawer systems and
//     product), built as Nucleus builds it (decision 11: no build_rows false); V2's own additions to it (own_top) kept;
//   - folded: V2's variants of one Nucleus module fold into the family that carries its code (decision 10);
//   - gone: items on modules Nucleus ended or disabled, closed to new designs (decisions 12 and 18);
//   - new: each new family a new item, cloned from the V2 library item it most resembles in its category for what
//     Nucleus doesn't name (its default finishes and hardware, decision 13), with Nucleus's definition, rows, kit,
//     drawer systems, product, the finishes Nucleus offers it and its sizes (nx.family.* rules below).
import { buildGeometry, familyCode, type Evidence, type ModuleInternals, type ModuleKitPart, type ModulePanel, type VersionFull } from '@v2/geometry';
import type { DatabaseSync } from 'node:sqlite';
import type { DraftSpec } from './families.ts';
import type { ModuleSizing } from './sizing.ts';

export const CATALOGUE_RULES = [
  { code: 'nx.family.rebase', title: "A V2 library item's module", decides: "the dump's: its definition, rows, kit, drawer systems and product, built as Nucleus builds it; V2's own additions (a top of its own) kept" },
  { code: 'nx.family.variant', title: 'V2 items on one Nucleus module', decides: "fold into the one whose code is the module's (else the plainest code); the room or use becomes the product it is placed as (decision 10)" },
  { code: 'nx.family.gone', title: 'A V2 item on a module Nucleus ended or disabled', decides: "closed to new designs, with the items New can't price, in one change set an approver publishes (decisions 12 and 18)" },
  { code: 'nx.family.template', title: "What Nucleus doesn't name for a new family", decides: "its hardware and its slots are those of the V2 library item in its category with the same placement (base, wall, tall, corner, Gola) and module class, else its category's nearest, else its top category's (decision 13); its default shades then as nx.family.default-shade (decision 20)" },
  { code: 'nx.family.finishes', title: "A module's front finishes", decides: "the finishes Nucleus offers the module (its finish types as V2's finishes) that Nucleus's rules can price; one they can't (aluminium profile, glass, prelam fronts so far) is not offered (PD, 6 Nov 2026: only the dump prices modular)" },
  { code: 'nx.family.default-size', title: "A new family's own setting", decides: "each dimension at the value Nucleus's listed sizes hold most (the least on a tie); with none listed, the middle of its range at its step" },
  { code: 'nx.family.size-setting', title: "A new family's sizes", decides: "its range at its step, ending at its last whole step (a listed size past it said so); listed sizes alone as their least to most at the largest step that reaches every one (their gaps' common divisor), said so (V2's setting cannot hold a list yet, nx.size.list)" },
  { code: 'nx.family.v2-code', title: "A new family's code as V2 codes it", decides: "the module's code as V2 codes a family (one code per family): upper case with hyphens, a size in it taken out (TOL1FS2RS-UPTO-600MM-S is TOL1FS2RS-S), and a code under three characters ending -UNIT (OB is OB-UNIT)" },
  { code: 'nx.family.drawn', title: 'A module with no panels', decides: "held: Nucleus gives it no panel rows (a bought-in piece, a basket) or its rows draw none at its own size, and V2 draws and checks a unit by its panels" },
  { code: 'nx.family.sized', title: "Nucleus modules that differ only by a size in their code (SHOJI-JAALI-ABSTRACT-1200X1800, -1200X2100)", decides: "one family, coded without the size (one code per family): the first's definition, every size each lists" },
];

type Row = Record<string, any>;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
export interface V2Item { sku_id: string; version_id: string; code: string; name: string; category_code: string; version: VersionFull }
export interface Pricing {
  kits: Map<number, ModuleKitPart[]>; drawers: Map<number, number[]>; product: (module: number, category: string) => { product: number | null; detail: string };
  /** a wardrobe's internals at a size (N11), or null when it is offered none */
  internals?: (module: number, rows: ModulePanel[], size: { W: number; H: number; D: number; F?: number; S?: number }) => { internals: ModuleInternals[]; options: { set: number; name: string; section: string }[]; unfit: string[] } | null;
}
export interface CatalogueCase { rule: string; code: string; detail: string }

const flagKey = (f: Partial<DraftSpec['flags']> | undefined) => ['base', 'wall', 'tall', 'corner', 'gola'].map((k) => (f?.[k as keyof DraftSpec['flags']] ? 1 : 0)).join('');
const modOf = (v: VersionFull) => (v.geometry as { module?: Record<string, any> } | null)?.module;
const ev = (field: string, value: unknown, locator: string, source: string): Evidence => ({ field_path: field, value, locator, quote: null, reference_id: source, method: 'derived', confidence: 'high', agent_run_id: null });

/** One catalogue from the dump: the rebase edits, the folds, the items to close and the new items. */
export function oneCatalogue(stage: DatabaseSync, o: {
  source: string; exported: string; v2: V2Item[]; specs: Map<number, DraftSpec>; sizing: Map<number, ModuleSizing>;
  fates: Map<number, { fate: string; rule: string; detail: string }>; families: { id: number; state: string; family: string | null; category: string | null }[];
  rows: (id: number) => Record<string, unknown>[]; pricing: Pricing; finishOf: Map<number, string>; shadeFinish: Map<string, string>;
  /** the V2 finishes Nucleus's rules can price a front in */
  priceable: Set<string>;
  /** a slot's default shade as Nucleus offers the module (decision 20, nx.family.default-shade) */
  defaults?: (module: number, slot: VersionFull['slots'][number]) => { code: string | null; detail: string };
}) {
  const all = (sql: string) => stage.prepare(sql).all() as Row[];
  const cases: CatalogueCase[] = [];
  const lib = o.v2.filter((x) => x.version.generator_key === 'nucleus.module@1' && modOf(x.version));
  const moduleOf = (x: V2Item) => Number(modOf(x.version)!.id);

  // a wardrobe's internals at its own size (N11): each section's set and the ones it is offered
  const insOf = (id: number, params: VersionFull['parameters']) => {
    if (!o.pricing.internals) return {};
    const dv = (k: string, f: number) => { const x = Number(params.find((p) => p.key === k)?.default_value); return Number.isFinite(x) ? x : f; };
    const r = o.pricing.internals(id, o.rows(id) as unknown as ModulePanel[], { W: dv('width_mm', 600), H: dv('height_mm', 720), D: dv('depth_mm', 560), F: dv('base_mm', 100), S: dv('base_gap_mm', 0) });
    if (!r) return {};
    if (r.unfit.length) cases.push({ rule: 'nx.internals.default', code: String(id), detail: `no set fits its ${r.unfit.join(', ')} section at its own size: none there` });
    return { internals: r.internals, internal_options: r.options };
  };
  // the finishes Nucleus offers each module, as V2's (nx.family.finishes)
  const offered = new Map<number, Set<string>>();
  for (const r of all('select CSubTID, FTID from cabinetfinishtypes')) { const f = o.finishOf.get(Number(r.FTID)); if (f) { const st = offered.get(Number(r.CSubTID)) ?? new Set(); st.add(f); offered.set(Number(r.CSubTID), st); } }
  const priceableOf = (id: number) => [...(offered.get(id) ?? [])].filter((f) => o.priceable.has(f)).sort();
  // rebased: each library item's module from the dump (nx.family.rebase)
  const rebase = new Map<string, Record<string, unknown>>();
  for (const x of lib) {
    const id = moduleOf(x), draft = o.specs.get(id);
    if (!draft) { cases.push({ rule: 'nx.family.rebase', code: x.code, detail: `Nucleus ${id} is not in the dump's families (${o.fates.get(id)?.rule ?? 'not in the dump'}): left as it is` }); continue; }
    const { exported: _e, ...spec } = draft;
    const p = o.pricing.product(id, x.category_code);
    // its fronts in the finishes Nucleus offers it and can price, no other
    const sh = x.version.slots.find((sl) => sl.slot_key === 'shutter'), can = priceableOf(id);
    const slots = sh && can.length ? { shutter: { remove: [...new Set(sh.options.map((op) => op.finish_code))].filter((f) => !can.includes(f)), add: can.filter((f) => !sh.options.some((op) => op.finish_code === f)).map((f) => ({ finish_code: f, shade_code: null })) } } : undefined;
    rebase.set(x.sku_id, { ...(slots && (slots.shutter.remove.length || slots.shutter.add.length) ? { slots } : {}), module: { spec: { ...spec, code: modOf(x.version)!.code, exported: o.exported }, panels: o.rows(id).length ? o.rows(id) : null, kit: o.pricing.kits.get(id) ?? null, drawers: o.pricing.drawers.get(id) ?? null, product: p.product, build_rows: null, ...insOf(id, x.version.parameters) } });
  }

  // folded: V2's variants of one Nucleus module, into the one carrying its code (nx.family.variant)
  const byModule = new Map<number, V2Item[]>();
  for (const x of lib) byModule.set(moduleOf(x), [...(byModule.get(moduleOf(x)) ?? []), x]);
  const nname = new Map(all('select CSubTID, Name from cabinetsubtypes').map((r) => [Number(r.CSubTID), String(r.Name).trim()]));
  const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '');
  const folds: { code: string; into: string; module: number }[] = [];
  for (const [id, xs] of byModule) {
    if (xs.length < 2) continue;
    const keep = [...xs].sort((a, b) => Number(norm(b.code) === norm(nname.get(id) ?? '')) - Number(norm(a.code) === norm(nname.get(id) ?? '')) || a.code.length - b.code.length || a.code.localeCompare(b.code))[0];
    for (const x of xs) if (x !== keep) { folds.push({ code: x.code, into: keep.code, module: id }); cases.push({ rule: 'nx.family.variant', code: x.code, detail: `folds into ${keep.code} (Nucleus ${nname.get(id)})` }); }
  }

  // gone: items on modules Nucleus ended or disabled (nx.family.gone)
  const gone = lib.filter((x) => ['nx.ended', 'nx.disabled'].includes(o.fates.get(moduleOf(x))?.rule ?? '')).map((x) => ({ code: x.code, why: o.fates.get(moduleOf(x))!.detail }));
  for (const g of gone) cases.push({ rule: 'nx.family.gone', code: g.code, detail: `proposed for closing to new designs: ${g.why}` });

  // new families
  const listed = new Map<number, { W: number[]; H: number[]; D: number[] }>();
  for (const r of all('select CSubTID, Width, Height, Depth from cabinetsubtypesizes')) { const l = listed.get(Number(r.CSubTID)) ?? { W: [], H: [], D: [] }; l.W.push(Number(r.Width)); l.H.push(Number(r.Height)); l.D.push(Number(r.Depth)); listed.set(Number(r.CSubTID), l); }
  const mode = (xs: number[]) => { const n = new Map<number, number>(); for (const x of xs.filter((v) => v > 0)) n.set(x, (n.get(x) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0]; };
  const template = (cat: string, spec: DraftSpec): V2Item | null => {
    const score = (x: V2Item) => { const m = modOf(x.version)!; return (flagKey(m.flags) === flagKey(spec.flags) ? 2 : 0) + (m.module_class === spec.module_class ? 1 : 0); };
    for (const pool of [lib.filter((x) => x.category_code === cat), lib.filter((x) => x.category_code.split('.')[0] === cat.split('.')[0]), lib]) {
      if (!pool.length) continue;
      const best = [...pool].sort((a, b) => score(b) - score(a) || a.code.length - b.code.length || a.code.localeCompare(b.code))[0];
      if (pool !== lib || score(best) >= 2) return best;
    }
    return null;
  };
  const known = new Set(lib.map((x) => x.code)), names = new Map<string, number>();
  let fresh = o.families.filter((f) => f.state === 'new' && f.family && f.category);
  // modules that differ only by a size in their code are one family, coded without it (nx.family.sized)
  const SIZE = /-\d{3,4}X\d{3,4}$/;
  const sizedGroups = new Map<string, typeof fresh>();
  for (const f of fresh) if (SIZE.test(norm(f.family!))) { const k = `${f.category}|${norm(f.family!).replace(SIZE, '')}`; sizedGroups.set(k, [...(sizedGroups.get(k) ?? []), f]); }
  const sizedInto = new Map<number, { base: string; members: number[] }>();
  for (const [k, fs] of sizedGroups) {
    const base = k.split('|')[1], firstId = Math.min(...fs.map((f) => f.id));
    if (known.has(base) || fresh.some((f) => norm(f.family!) === base)) continue;
    sizedInto.set(firstId, { base, members: fs.map((f) => f.id) });
    for (const f of fs) if (f.id !== firstId) cases.push({ rule: 'nx.family.sized', code: norm(f.family!), detail: `one family with ${base}: its size is one of that family's` });
  }
  const folded = new Set([...sizedInto.values()].flatMap((g) => g.members));
  fresh = fresh.filter((f) => !folded.has(f.id) || sizedInto.has(f.id));
  for (const f of fresh) { const n = o.specs.get(f.id)?.name ?? ''; names.set(`${f.category}|${n}`, (names.get(`${f.category}|${n}`) ?? 0) + 1); }
  const items: { code: string; name: string; category_code: string; version: VersionFull; why: string; module: number }[] = [];
  for (const f of fresh) {
    const group = sizedInto.get(f.id);
    const spec = o.specs.get(f.id), code = familyCode({ code: group ? group.base : norm(f.family!) });
    // a sized family's sizes: every size each of its modules lists
    let sz = o.sizing.get(f.id);
    if (group && sz) {
      const ls = group.members.flatMap((m) => { const l = listed.get(m); return l ? l.W.map((w, i) => [w, l.H[i], l.D[i]]) : []; });
      const vals = (i: number) => [...new Set(ls.map((x) => x[i]).filter((v) => v > 0))].sort((a, b) => a - b);
      sz = { ...sz, W: { kind: 'list', values: vals(0), rules: ['nx.family.sized'] }, H: { kind: 'list', values: vals(1), rules: ['nx.family.sized'] }, D: { kind: 'list', values: vals(2), rules: ['nx.family.sized'] } } as ModuleSizing;
    }
    if (!spec || !sz) { cases.push({ rule: 'nx.family.template', code, detail: 'no drafted spec or sizing: held' }); continue; }
    if (known.has(code)) { cases.push({ rule: 'nx.family.template', code, detail: 'a V2 item already carries its code: held' }); continue; }
    const t = template(f.category!, spec);
    if (!t) { cases.push({ rule: 'nx.family.template', code, detail: `no V2 library item to take its finishes and hardware from in ${f.category}: held` }); continue; }
    const v = structuredClone(t.version) as VersionFull;
    const { exported: _e, ...ds } = spec;
    const p = o.pricing.product(f.id, f.category!);
    (v.geometry as { module: unknown }).module = { ...ds, code, exported: o.exported, ...(o.rows(f.id).length ? { panels: o.rows(f.id) } : {}),
      ...(o.pricing.kits.get(f.id)?.length ? { kit: o.pricing.kits.get(f.id) } : {}), ...(o.pricing.drawers.get(f.id)?.length ? { drawers: o.pricing.drawers.get(f.id) } : {}), ...(p.product != null ? { product: p.product } : {}) };
    // sizes: its range at its step, its default the size Nucleus lists most (nx.family.size-setting, default-size)
    const notes: string[] = [];
    const lst = listed.get(f.id);
    for (const [dim, key] of [['W', 'width_mm'], ['H', 'height_mm'], ['D', 'depth_mm']] as const) {
      const d = sz[dim], prm = v.parameters.find((x) => x.key === key);
      if (!prm || !d || d.kind === 'none') continue;
      let min: number, max: number, step: number;
      if (d.kind === 'grid') {
        // the range ends at its last whole step; a listed size past it is said so (nx.family.size-setting)
        min = d.min; step = d.step; max = d.min + Math.floor((d.max - d.min) / d.step + 1e-9) * d.step;
        const past = [...(d.extra ?? []), ...(max < d.max ? [d.max] : [])].filter((x) => x > max || x < min);
        if (past.length) notes.push(`${key}: ${min} to ${max} at ${step}; Nucleus also lists ${[...new Set(past)].join(', ')} (nx.size.list)`);
      }
      else { const vs = [...new Set(d.values)].sort((a, b) => a - b); min = vs[0]; max = vs.at(-1)!; step = vs.slice(1).map((x) => Math.round(x - min)).reduce((a, b) => gcd(a, b), 0) || 1; if (vs.length > 1) notes.push(`${key}: Nucleus lists ${vs.length} sizes, held as ${min} to ${max} at ${step} (nx.size.list)`); }
      const def = mode(lst?.[dim] ?? []);
      const mid = min + Math.round((max - min) / step / 2) * step;
      Object.assign(prm, { min_value: min, max_value: max, step, default_value: def != null && def >= min && def <= max ? def : mid });
    }
    // finishes: what Nucleus offers it, with its default's finish (nx.family.finishes)
    const sh = v.slots.find((sl) => sl.slot_key === 'shutter'), can = priceableOf(f.id);
    if (sh && can.length) sh.options = can.map((fc) => sh.options.find((x) => x.finish_code === fc && x.shade_code) ?? { finish_code: fc, shade_code: null });
    else if (sh && offered.get(f.id)?.size) { cases.push({ rule: 'nx.family.finishes', code, detail: `Nucleus offers it only in ${[...offered.get(f.id)!].join(', ')}, which its rules can't price yet: held` }); continue; }
    // its default shades: Nucleus's own, as it offers the module (decision 20)
    const shadeNotes: string[] = [];
    for (const sl of o.defaults ? v.slots : []) {
      const d = o.defaults!(f.id, sl);
      if (d.code) sl.default_shade_code = d.code;
      shadeNotes.push(`${sl.slot_key}: ${d.detail}`);
    }
    Object.assign((v.geometry as unknown as { module: Record<string, unknown> }).module, insOf(f.id, v.parameters));
    const ir = (() => { try { return buildGeometry(v); } catch { return null; } })();
    if (!ir) { cases.push({ rule: 'nx.family.template', code, detail: "V2's generator cannot build it: held" }); continue; }
    // with no rows of its own, V2 would draw it from its construction type, and Nucleus's bill could not price it
    if (!o.rows(f.id).length || !ir.parts.length) { cases.push({ rule: 'nx.family.drawn', code, detail: o.rows(f.id).length ? 'its rows draw no panel at its own size: held' : 'no panel rows in Nucleus: held' }); continue; }
    v.width_mm = Math.round(ir.bounds.w); v.depth_mm = Math.round(ir.bounds.d); v.height_mm = Math.round(ir.bounds.h);
    const loc = `cabinetsubtypes ${f.id}`;
    v.evidence = [
      ev('module', code, loc, o.source), ev('module.panels', o.rows(f.id).length, `cabinetconstructiontypeassemblies of ${loc}`, o.source),
      ev('module.kit', o.pricing.kits.get(f.id)?.length ?? 0, `cabinetconstructiontypehardwares of ${loc}`, o.source), ev('module.product', p.product, `nx.price.product: ${p.detail}`, o.source),
      ...['width_mm', 'height_mm', 'depth_mm'].map((k) => ev(`param.${k}`, v.parameters.find((x) => x.key === k)?.default_value ?? null, `cabinetsubtypes and cabinetsubtypesizes of ${f.id} (nx.family.size-setting)`, o.source)),
      ev('slots', t.code, `nx.family.template: finishes and hardware as ${t.code} in ${t.category_code}`, 'PD, 6 Nov 2026 (decision 13)'),
      ...(shadeNotes.length ? [ev('slots.default_shade_code', shadeNotes.join('; '), 'nx.family.default-shade', 'PD, 7 Nov 2026 (decision 20)')] : []),
    ];
    const name = (names.get(`${f.category}|${spec.name}`) ?? 0) > 1 ? `${spec.name} (${code})` : spec.name;
    const gname = group ? `${spec.name.replace(/\s*[-(]?\s*\d{3,4}\s*[xX]\s*\d{3,4}\)?\s*$/, '')}` : name;
    items.push({ code, name: gname || name, category_code: f.category!, version: v, module: f.id, why: `Nucleus ${group ? `${group.members.length} modules sized in their codes (${nname.get(f.id)} and the rest)` : nname.get(f.id) ?? f.id}; finishes and hardware as ${t.code}${notes.length ? `; ${notes.join('; ')}` : ''}` });
  }
  return { rebase, folds, gone, items, cases };
}
