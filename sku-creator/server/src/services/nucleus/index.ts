// The module library: search Nucleus modules, read one with its fronts and
// what fits it, and build a SKU from it. A SKU copies the module's definition
// into its version, so it builds the same however the library changes.

import { CUT_TO_SITE, KITCHEN_TALL_MM, onSteps, plinthFor, familyCode, rangeText, rippersUnder, ownTopOf, chooseAlternatives, classifyFront, formulaNames, getGenerator, toDraft, upsertEv, type ModuleFront, type ModuleSpec, type Parameter } from '@sku/core';
import { config } from '../../config.js';
import { one, rows } from '../../db.js';
import { applyCosting } from '../costing.js';
import { familyHolder } from '../families.js';
import { createSku, getBundle, HttpError, saveDraft } from '../repo.js';

export interface ModuleRow {
  id: number; code: string; name: string; module_class: string; shutter_class: string | null; front_combo: string; construction: string;
  flags: ModuleSpec['flags']; min_w: number | null; max_w: number | null; min_h: number | null; max_h: number | null; min_d: number | null; max_d: number | null;
  steps: { w: number | null; h: number | null; d: number | null }; allow_accessories: boolean; skirt_mm: number | null;
  brands: string[]; enabled: boolean; modified_at: string | null; category_code: string;
  /** every front layout the library lists the module with, its first the default (migration 050) */
  front_combos: string[];
}

const COLS = `id, code, name, module_class, shutter_class, front_combo, construction, flags, min_w, max_w, min_h, max_h, min_d, max_d, steps,
  allow_accessories, skirt_mm, brands, enabled, modified_at, category_code, front_combos`;

/** "2 drawers, 1 shutter" from a front layout. */
/** "1 drawer, 2 shutters": the fronts the generator draws (one of each set of alternatives, no placeholders). */
export function frontSummary(fronts: ModuleFront[], m?: { name: string; code: string }): string {
  const c: Record<string, number> = {};
  for (const f of m ? chooseAlternatives({ ...m, fronts }).fronts : fronts) {
    const k = classifyFront(f).kind;
    if (k === 'infill' || /no shutter/i.test(f.name) || f.type.toUpperCase() === 'NS') continue;
    c[k] = (c[k] ?? 0) + 1;
  }
  const word: Record<string, [string, string]> = { shutter: ['shutter', 'shutters'], drawer: ['drawer', 'drawers'], flap: ['lift-up', 'lift-ups'], pullout: ['pull-out', 'pull-outs'], filler: ['filler', 'fillers'], panel: ['panel', 'panels'], top: ['counter top', 'counter tops'] };
  const out = Object.entries(c).map(([k, v]) => `${v} ${word[k][v === 1 ? 0 : 1]}`);
  return out.join(', ') || 'open, no fronts';
}

async function frontsFor(combos: string[]): Promise<Map<string, ModuleFront[]>> {
  if (!combos.length) return new Map();
  const list = await rows<ModuleFront & { combo: string }>(`select combo, name, type, w, h, x, y, z from nucleus_front where combo = any($1::text[]) order by combo, seq`, [combos]);
  const m = new Map<string, ModuleFront[]>();
  for (const f of list) m.set(f.combo, [...(m.get(f.combo) ?? []), { name: f.name, type: f.type, w: f.w, h: f.h, x: f.x, y: f.y, z: f.z }]);
  return m;
}

export async function moduleClasses(brand?: string) {
  return rows<{ module_class: string; count: number }>(
    `select module_class, count(*)::int as count from nucleus_module where enabled ${brand ? 'and $1 = any(brands)' : ''} group by module_class order by module_class`, brand ? [brand] : []);
}

export async function searchModules(f: { q?: string; brand?: string; module_class?: string; category?: string; limit?: number; offset?: number; all?: boolean }) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (!f.all) where.push('enabled');
  if (f.brand) { params.push(f.brand); where.push(`$${params.length} = any(brands)`); }
  if (f.module_class) { params.push(f.module_class); where.push(`module_class = $${params.length}`); }
  if (f.category) { params.push(f.category); where.push(`category_code = $${params.length}`); }
  let rank = 'code';
  let tsq: string | null = null;
  if (f.q?.trim()) {
    // every word must match a code, name, class, construction or layout word (prefix match)
    const words = f.q.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(Boolean).slice(0, 8);
    tsq = words.map((w) => `${w}:*`).join(' & ');
    params.push(tsq);
    where.push(`search @@ to_tsquery('simple', $${params.length})`);
  }
  const w = where.length ? `where ${where.join(' and ')}` : '';
  const total = (await one<{ n: number }>(`select count(*)::int as n from nucleus_module ${w}`, params))?.n ?? 0;
  const p2 = [...params];
  if (tsq) {
    p2.push(f.q!.trim().toUpperCase());
    rank = `(upper(code) = $${p2.length}) desc, length(code), ts_rank(search, to_tsquery('simple', $${params.length})) desc, length(name), code`;
  }
  p2.push(Math.min(f.limit ?? 50, 200), f.offset ?? 0);
  const list = await rows<ModuleRow>(`select ${COLS} from nucleus_module ${w} order by ${rank} limit $${p2.length - 1} offset $${p2.length}`, p2);
  const fronts = await frontsFor([...new Set(list.flatMap((m) => combosOf(m)))]);
  return { total, rows: list.map((m) => ({ ...m, fronts: fronts.get(m.front_combo) ?? [], layout: frontSummary(fronts.get(m.front_combo) ?? [], m),
    layouts: combosOf(m).map((c) => ({ combo: c, layout: frontSummary(fronts.get(c) ?? [], m), fronts: frontNames(fronts.get(c) ?? []) })) })) };
}

/** "Aluminium Profile Shutter, Infill Glass": what a layout is made of, to tell layouts with the same count apart */
const frontNames = (fronts: ModuleFront[]) => [...new Set(fronts.map((f) => f.name))].join(', ');
const combosOf = (m: ModuleRow) => (m.front_combos?.length ? m.front_combos : [m.front_combo]);
/** The part of a layout's name that sets it apart from the module's first: KIT-1S-ALU against KIT-1S is ALU. */
export function layoutSuffix(first: string, combo: string): string {
  if (combo === first) return '';
  const base = new Set(first.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean));
  const own = combo.toUpperCase().split(/[^A-Z0-9]+/).filter((t) => t && !base.has(t));
  return (own.length ? own : [combo.toUpperCase().replace(/[^A-Z0-9]+/g, '-')]).join('-').slice(0, 20);
}

/** One module, in one of its front layouts (its first unless one is asked for). */
export async function getModule(id: number, combo?: string | null) {
  const row = await one<ModuleRow>(`select ${COLS} from nucleus_module where id = $1`, [id]);
  if (!row) throw new HttpError(404, 'Module not found in the library');
  const all = combosOf(row);
  if (combo && !all.includes(combo)) throw new HttpError(404, `${row.code} is not listed with the front layout ${combo} (${all.join(', ')}).`);
  const m: ModuleRow = { ...row, front_combo: combo || all[0] };
  const byCombo = await frontsFor(all);
  const fronts = byCombo.get(m.front_combo) ?? [];
  const layouts = all.map((c) => ({ combo: c, layout: frontSummary(byCombo.get(c) ?? [], m), fronts: frontNames(byCombo.get(c) ?? []) }));
  // the module in this layout: W1S, or W1S-ALU
  const layoutTag = layoutSuffix(all[0], m.front_combo), layout_code = layoutTag ? `${m.code}-${layoutTag}` : m.code;
  const fits = await rows<{ id: number; name: string; make: string | null; data: Record<string, string> }>(
    `select a.id, a.name, a.make, f.data from nucleus_accessory_fit f join nucleus_accessory a on a.id = f.accessory_id where f.module_id = $1 order by a.name`, [id]);
  const hardware = await rows<{ hardware: string; make: string | null; qty: number | null; formula: string | null }>(
    `select hardware, make, qty::float as qty, formula from nucleus_shutter_hardware where enabled and (subtype = $1 or subtype like $1 || ' %') order by hardware`, [m.front_combo]);
  const imp = await one<{ exported_on: string | null }>(`select exported_on::text as exported_on from nucleus_import order by id desc limit 1`);
  return { ...m, fronts, layout: frontSummary(fronts, m), layouts, layout_code, accessories: fits, hardware, exported: imp?.exported_on ?? null };
}

export function specOf(m: ModuleRow, fronts: ModuleFront[], exported: string | null): ModuleSpec {
  return {
    source: 'nucleus', id: m.id, code: m.code, name: m.name, module_class: m.module_class, construction: m.construction,
    // a kitchen floor unit stands on the plinth that puts its counter at 850 mm (core sizes.ts; PD, 28 Oct 2026)
    front_combo: m.front_combo, flags: m.flags, skirt_mm: plinthFor(m) ?? m.skirt_mm, fronts, ...(exported ? { exported } : {}),
  };
}

const clamp = (v: number, lo: number | null, hi: number | null) => Math.min(hi ?? v, Math.max(lo ?? v, v));
/** A typical size inside the module's range: 600 wide, 720 high (2100 tall), full depth. */
export function defaultSize(m: ModuleRow) {
  const tall = m.flags.tall || /tall/i.test(m.module_class);
  return {
    // corner modules are bought at full size; others start at a common 600
    width_mm: m.flags.corner ? m.max_w ?? 950 : clamp(600, m.min_w, m.max_w),
    // a kitchen tall unit's standard carcass is 2000 mm (D21, PD 28 Oct 2026); a wardrobe's 2100
    height_mm: clamp(tall ? (/kitchen/i.test(m.module_class) ? KITCHEN_TALL_MM : 2100) : 720, m.min_h, m.max_h),
    depth_mm: m.max_d ?? m.min_d ?? 560,
  };
}

/** The parameter list a SKU of this module starts with: its own ranges and steps, and only what applies. */
export function moduleParams(m: ModuleRow, fronts: ModuleFront[], size: { width_mm: number; height_mm: number; depth_mm: number }): Parameter[] {
  const g = getGenerator('nucleus.module@1')!;
  const base = new Map(g.params.map((p) => [p.key, p]));
  // made in the standard steps (core sizes.ts: widths, heights and depths in 5 mm, PD 7 Nov 2026), a filler or panel cut to
  // the site keeping the library's own (PD, 28 Oct 2026: "not 1 mm")
  const site = CUT_TO_SITE.test(`${m.name} ${m.module_class} ${m.construction}`);
  const dim = (key: 'width_mm' | 'height_mm' | 'depth_mm', lo: number | null, hi: number | null, step: number | null): Parameter => {
    const std = !site && lo != null && hi != null ? onSteps(key, lo, hi, size[key]) : null;
    if (std) return { ...base.get(key)!, default_value: std.default, min_value: std.min, max_value: std.max, step: std.step };
    return { ...base.get(key)!, default_value: size[key], min_value: lo ?? size[key], max_value: hi ?? size[key], step: step ?? (Math.max(1, (hi ?? 0) - (lo ?? 0)) || 1) };
  };
  const out: Parameter[] = [
    dim('width_mm', m.min_w, m.max_w, m.steps.w), dim('height_mm', m.min_h, m.max_h, m.steps.h), dim('depth_mm', m.min_d, m.max_d, m.steps.d),
  ];
  const kinds = fronts.map(classifyFront);
  const gola = m.flags.gola || /gola|g ?profile|gprofile/i.test(`${m.module_class} ${m.construction}`);
  if (!gola && kinds.some((k) => ['shutter', 'drawer', 'flap', 'pullout'].includes(k.kind) && !k.push)) out.push({ ...base.get('handle')! });
  if (kinds.some((k) => k.hinge === 'auto')) out.push({ ...base.get('hinge_side')! });
  const names = new Set(fronts.flatMap((f) => [f.w, f.h, f.x, f.z].flatMap(formulaNames)));
  if (names.has('T')) out.push({ key: 'board_mm', label: 'Board thickness (T)', type: 'number', scope: 'sku', unit: 'mm', min_value: 12, max_value: 25, step: 1, default_value: 18 });
  if (names.has('F')) out.push({ key: 'base_mm', label: 'Base / plinth (F)', type: 'number', scope: 'sku', unit: 'mm', min_value: 0, max_value: 300, step: 5, default_value: plinthFor(m) ?? m.skirt_mm ?? 100 });
  // a frame-and-shutter loft lines up with the unit it sits on: wardrobe by default (560), wall units are shallower
  if (/frame and shutter|frame & shutter/i.test(m.construction) && /loft/i.test(`${m.module_class} ${m.construction}`)) out.push({ key: 'bay_mm', label: 'Depth of the unit below', type: 'number', scope: 'sku', unit: 'mm', min_value: 100, max_value: 650, step: 1, default_value: 560 });
  if (names.has('S')) out.push({ key: 'base_gap_mm', label: 'Base gap (S)', type: 'number', scope: 'sku', unit: 'mm', min_value: 0, max_value: 100, step: 1, default_value: 0 });
  return out.map((p, i) => ({ ...p, sort_order: i }));
}

async function uniqueCode(wanted: string): Promise<string> {
  const base = wanted.toUpperCase().replace(/[^A-Z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 36) || 'MOD';
  let code = base, n = 2;
  while (await one(`select 1 where sku_by_code($1) is not null`, [code])) code = `${base}-${n++}`;
  return code;
}

export interface ModuleSkuInput {
  width_mm?: number; height_mm?: number; depth_mm?: number;
  name?: string; code?: string;
  /** who stated the sizes: the person (chat or form) or nobody (library defaults) */
  sized_by?: 'user' | null;
  comment?: string;
  /** a kitchen base unit made for another room: it closes with its own counter top (ModuleSpec.own_top) */
  own_top?: boolean;
  /** file it in this category instead of the module's (e.g. a living-room category) */
  category_code?: string;
  /** make a second SKU in a family that has one (one code covers a family, PD 19 Oct 2026): only when asked for */
  allow_duplicate?: boolean;
  /** one of the module's front layouts (its first if none): another layout is a family of its own, its code the module's
   *  with what sets the layout apart (W1S-ALU) */
  front_combo?: string;
}

/** Build a SKU from a library module. Returns the new SKU's id and code. */
export async function createSkuFromModule(moduleId: number, input: ModuleSkuInput, actor: string, runId: number | null = null) {
  const m = await getModule(moduleId, input.front_combo);
  if (!m.enabled) throw new HttpError(422, `${m.code} is disabled in the module library.`);
  // the module in this layout, W1S-ALU, is named by its fronts (aluminium profile shutter and infill glass)
  const ownCode = m.layout_code;
  const layoutWords = ownCode !== m.code ? [...new Set(m.fronts.map((f) => f.name))].filter((n) => !/no shutter/i.test(n)).join(' and ').toLowerCase() : '';
  const size = { ...defaultSize(m) };
  const bad: string[] = [];
  for (const [k, lo, hi, label] of [['width_mm', m.min_w, m.max_w, 'Width'], ['height_mm', m.min_h, m.max_h, 'Height'], ['depth_mm', m.min_d, m.max_d, 'Depth']] as const) {
    const v = input[k];
    if (v == null) continue;
    if ((lo != null && v < lo) || (hi != null && v > hi)) bad.push(`${label} ${v} is outside ${lo} to ${hi} mm`);
    else size[k] = v;
  }
  if (bad.length) throw new HttpError(422, `${m.code}: ${bad.join('; ')}.`);
  const sizeLabel = `${size.width_mm} x ${size.depth_mm} x ${size.height_mm}`;
  // only a unit built to stand under the kitchen counter can take its own top instead
  const ownTop = !!input.own_top && !!rippersUnder(specOf(m, m.fronts, m.exported)) && !ownTopOf(specOf(m, m.fronts, m.exported));
  if (input.own_top && !ownTop) throw new HttpError(422, `${m.code} already closes its own top (only a kitchen base unit, built for the kitchen counter, takes one for another room).`);
  // one code per family, no width in it (PD, 19 Oct 2026): its size parameters' ranges and steps are the family. A
  // family that has a SKU already gets no second one unless asked for: that SKU is made at the size wanted
  const famCode = familyCode({ code: ownCode, own_top: ownTop }, { frameLoft: /frame and shutter|frame & shutter/i.test(m.construction) && /loft/i.test(`${m.module_class} ${m.construction}`), bay_mm: 560 });
  const holder = await familyHolder(famCode);
  if (holder && !input.allow_duplicate) {
    throw new HttpError(409, `${ownCode} already has its SKU, ${holder.code}${holder.status === 'current' ? ' (live)' : ''}: one code covers the family at ${[rangeText({ min_value: m.min_w, max_value: m.max_w, step: m.steps.w }, 'wide'), rangeText({ min_value: m.min_h, max_value: m.max_h, step: m.steps.h }, 'high'), rangeText({ min_value: m.min_d, max_value: m.max_d, step: m.steps.d }, 'deep')].filter(Boolean).join(', ')}. Make ${holder.code} at the size wanted rather than a new SKU.`);
  }
  const name = input.name?.trim() || `${m.name}${layoutWords ? `, ${layoutWords}` : ''}${ownTop ? ', with its own top' : ''} (${ownCode})`;
  // the family's code; another only for a second SKU asked for (it then takes the code given, else the family's with a number)
  const code = await uniqueCode((input.allow_duplicate && input.code?.trim()) || famCode);
  const skuId = await createSku({
    code, name, kind: 'parametric', category_code: input.category_code || m.category_code, generator_key: 'nucleus.module@1', brand: null,
  }, actor, input.comment ?? `Built from library module ${m.code} (Nucleus ${m.id})${ownTop ? ', with its own top for use outside the kitchen' : ''}`);

  const b = await getBundle(skuId);
  const d = toDraft(b.sku, b.version);
  d.body.parameters = moduleParams(m, m.fronts, size);
  d.body.geometry = { ...d.body.geometry, module: { ...specOf(m, m.fronts, m.exported), ...(ownTop ? { own_top: true } : {}) } };
  const wall = m.flags.wall || /wall|loft/i.test(m.module_class);
  d.body.mount = wall ? 'wall' : 'floor';
  // the library is the source for the module itself; the person for any size they asked for
  const ref = await one<{ id: string }>(
    `insert into reference_doc (sku_id, ref_type, title, source_path, notes, added_by) values ($1, 'other', $2, $3, $4, $5) returning id`,
    [skuId, `Module library: ${m.code} (Nucleus ${m.id})`, `${config.nucleusDir}/All_Cabinets.csv#CSubTID=${m.id}`,
     `${m.name}. ${m.construction}. Fronts: ${m.layout}. Sizes W ${m.min_w}-${m.max_w}, H ${m.min_h}-${m.max_h}, D ${m.min_d}-${m.max_d}. Export ${m.exported ?? 'date unknown'}.`, actor]);
  const now = new Date().toISOString();
  if (input.sized_by === 'user') {
    for (const k of ['width_mm', 'height_mm', 'depth_mm'] as const) {
      if (input[k] == null) continue;
      upsertEv(d.body, { field_path: `param.${k}`, value: size[k], reference_id: null, locator: 'chat', quote: `${sizeLabel} mm`, method: 'manual', confidence: 'high', agent_run_id: runId, confirmed_by: actor, confirmed_at: now });
    }
  }
  upsertEv(d.body, { field_path: 'spec.module', value: `${m.code} · ${m.layout}`, reference_id: ref!.id, locator: `All_Cabinets.csv, CSubTID ${m.id}`, quote: m.name, method: 'manual', confidence: 'high', agent_run_id: runId, confirmed_by: 'module library', confirmed_at: now });
  await saveDraft(b.version.id, d.sku, d.body, actor);
  // an indicative price from what it uses, at market rates, flagged for confirmation
  let price: { rate_per_rft?: number; mrp?: number } | null = null;
  try { price = (await applyCosting(b.version.id, 'typical', actor)).pricing; }
  catch (err) { if (!(err instanceof HttpError && err.status === 404)) throw err; /* no cut list: the price is left to the person */ }
  return { sku_id: skuId, code, module: { id: m.id, code: m.code, name: m.name, layout: m.layout }, price };
}
