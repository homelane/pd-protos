// A new item drafted from its nearest live family (docs/v2-architecture.md, "5 minutes to live", step 1): the Engineer
// from a drawing, the Librarian from a product sheet, or a person. The draft takes the family's version and changes what
// the source says: its code, name and category, a module's fronts and sizes, a piece's size and settings, its finishes,
// and for a bought piece what it costs. Every value carries its evidence; a value the source does not give is the
// family's, said so. A cost the source does not give is assumed from its MRP at its class's floor (PD, 21 Oct 2026),
// worked out here, never by an agent. Then the Checker grades it.
import crypto from 'node:crypto';
import { configure } from '@v2/engine';
import { getGenerator, type CostInput, type Evidence, type ModuleFront, type ModuleSpec, type ParamValue, type PriceClass, type VersionFull } from '@v2/geometry';
import { catalogue } from './check.ts';
import { checkItem, type ItemCheckResult } from './itemCheck.ts';
import { proposal, proposeItem } from './items.ts';
import { canonical, type Store, type Who } from './store.ts';

export interface DraftEvidence { field: string; value?: unknown; source: string; locator?: string; quote?: string; assumed?: boolean }
export interface Draft {
  /** the live item it is made from (its nearest family) */
  from_sku: string;
  code: string; name: string; category_code?: string;
  /** a made-to-measure module: its Nucleus spec's own fields (fronts as formulas in W, H, D) */
  module?: Partial<Pick<ModuleSpec, 'name' | 'module_class' | 'construction' | 'front_combo' | 'skirt_mm' | 'flags' | 'kit' | 'drawers'>> & { fronts?: ModuleFront[] };
  /** each setting's range and default (sizes in mm), and a set setting's value (a sofa's design and configuration) */
  params?: Record<string, { min_value?: number | null; max_value?: number | null; step?: number | null; default_value?: ParamValue }>;
  /** a fixed item's size, mm */
  size?: { width_mm?: number; depth_mm?: number; height_mm?: number };
  slots?: Record<string, { default_shade_code?: string | null; add?: { finish_code: string; shade_code?: string | null }[]; remove?: string[] }>;
  /** a bought piece: its buying price ex GST if the source gives one, else its MRP (with GST) to assume one from */
  cost?: { buy?: number; mrp?: number; source: string };
  evidence: DraftEvidence[];
  reason: string;
}
export interface DraftResult { proposal: number; sku_id: string; version_id: string; check: Pick<ItemCheckResult, 'ok' | 'stops' | 'settings' | 'finishes' | 'priced' | 'ms'> & { warnings: string[] }; price: number | null; risk: Risk }

/** A bought piece's assumed cost, delivered and fitted: what its MRP leaves at its class's deepest discount, GST out, at
 *  the class's floor margin: the most it could cost and still hold the floor (PD, 21 Oct 2026; v1's assumedBuying). */
export async function assumedCost(store: Store, cls: PriceClass, mrp: number): Promise<CostInput> {
  const v = await store.version((await store.latestId())!);
  const p = v.policy.classes[cls];
  if (!p || !('discount' in p)) throw new Error(`no margin policy for the ${cls} class`);
  const landed = (mrp * (1 - p.discount.max)) / (1 + v.policy.gst_pct / 100) * (1 - p.margin.floor);
  return {
    label: `Assumed buying price, delivered and fitted: what its MRP of ₹${mrp} leaves at ${Math.round(p.discount.max * 100)}% off, GST out, at the ${cls} floor of ${Math.round(p.margin.floor * 100)}% (until procurement gives one)`,
    metric: 'units', rate: Math.floor(landed * 100) / 100, source: 'assumed from its MRP and its class margin (PD, 21 Oct 2026)',
  } as CostInput;
}

export type Risk = 'low' | 'medium' | 'high';
/** The Checker (code, no model): the item check, then a grade a person reads first. High: the check stops it. Medium: it
 *  warns, a value is assumed, or its price is more than 30% from the family it was made from. Low: none of these. */
export async function grade(store: Store, id: number): Promise<{ risk: Risk; findings: string[]; check: ItemCheckResult; price: number | null }> {
  const p = await proposal(store, id);
  const items = await store.items();
  const it = items.get(`${p.sku_id}|${p.version_id}`)!;
  const check = await checkItem(store, it);
  const findings: string[] = [...check.stops];
  const warnings = check.rules.filter((r) => r.level === 'warning').map((r) => `${r.code}: ${r.message}`);
  findings.push(...warnings);
  const evidence = (p as unknown as { evidence: DraftEvidence[] | null }).evidence ?? [];
  const assumed = evidence.filter((e) => e.assumed);
  if (assumed.length) findings.push(`${assumed.length} value${assumed.length > 1 ? 's' : ''} assumed, not from the source: ${assumed.map((e) => e.field).join(', ')}`);
  const price = check.prices[0]?.price ?? null;
  let moved: number | null = null;
  if (p.from_code) {
    const fam = (await store.live()).find((l) => l.code === p.from_code);
    const famItem = fam && items.get(`${fam.sku_id}|${fam.version_id}`);
    if (famItem && price) {
      const cat = await catalogue(store);
      const was = (await configure(famItem, {}, cat.ctx(await store.version((await store.latestId())!)))).boq.price;
      if (was) { moved = (price - was) / was; if (Math.abs(moved) > 0.3) findings.push(`priced ${Math.round(moved * 100)}% from ${p.from_code}, the family it was made from (₹${was} to ₹${price})`); }
    }
  }
  const risk: Risk = !check.ok ? 'high' : warnings.length || assumed.length || (moved != null && Math.abs(moved) > 0.3) ? 'medium' : 'low';
  await store.db.transaction(async (tx) => {
    await tx.query(`update proposal set state = 'checked', check_result = $2::jsonb, checked_at = $3, risk = $4, findings = $5::jsonb where id = $1 and state in ('draft', 'checked')`,
      [id, JSON.stringify(check), store.now(), risk, JSON.stringify(findings)]);
    await store.log(tx, { who: 'agent:checker', action: 'item.check', version: check.against, subject: p.code, after: { proposal: id, ok: check.ok, risk, settings: check.settings, stops: check.stops.length, ms: check.ms } });
  });
  return { risk, findings, check, price };
}

/** The draft: a new SKU and its first version, proposed with its evidence, then checked and graded. */
export async function draftItem(store: Store, d: Draft, who: Who & { run?: number }): Promise<DraftResult> {
  if (!/^[A-Z0-9][A-Z0-9-]{1,39}$/.test(d.code)) throw new Error(`a code is capitals, digits and dashes (2 to 40): ${d.code}`);
  if (!d.name?.trim()) throw new Error('say its name');
  if (!d.evidence?.length) throw new Error('every draft carries its evidence: which source gave which value');
  const pub = (await store.db.query<{ version_id: string }>(`select version_id from publication where sku_id = $1`, [d.from_sku])).rows[0];
  if (!pub) throw new Error(`${d.from_sku} is not live: draft from a live family`);
  const items = await store.items();
  const fam = items.get(`${d.from_sku}|${pub.version_id}`)!;
  const twin = (await store.live()).find((l) => l.code === d.code);
  if (twin) throw new Error(`${d.code} is already live (${twin.sku_id}): a new item needs a new code, or change that one`);
  const v = structuredClone(fam.version) as VersionFull;
  v.sku_id = `sku-${crypto.randomUUID()}`; v.id = `ver-${crypto.randomUUID()}`; v.version_no = 1; v.state = 'draft' as VersionFull['state'];
  v.created_at = v.updated_at = store.now(); v.created_by = who.by; v.edited_by = []; v.published_at = null; v.submitted_at = null;
  v.label = d.name;
  // a piece made from one of the HomeLane Store's is not on the store: its listing (page, photos, store SKU) stays with it
  if ((v.geometry as { store?: unknown } | null)?.store && !/^HLS-/.test(d.code)) delete (v.geometry as { store?: unknown }).store;
  // a module: its family is its own code (one code per family), and the source's fronts, construction and flags
  const geo = v.geometry as { module?: ModuleSpec } | null;
  if (geo?.module) {
    geo.module = { ...geo.module, code: d.code, name: d.module?.name ?? d.name, ...(d.module ?? {}) } as ModuleSpec;
    if (d.module?.flags) geo.module.flags = { ...((fam.version.geometry as { module: ModuleSpec }).module.flags), ...d.module.flags };
  } else if (d.module) throw new Error(`${fam.code} is not a module: it has no fronts to set`);
  if (d.params && Object.keys(d.params).length && !v.parameters.length) v.parameters = structuredClone(getGenerator(v.generator_key ?? '')?.params ?? []);
  for (const [key, ch] of Object.entries(d.params ?? {})) {
    const p = v.parameters.find((x) => x.key === key);
    if (!p) throw new Error(`${fam.code} has no setting ${key}: its settings are ${v.parameters.map((x) => x.key).join(', ')}`);
    for (const f of ['min_value', 'max_value', 'step'] as const) if (ch[f] !== undefined) p[f] = ch[f] == null ? null : Number(ch[f]);
    if (ch.default_value !== undefined) {
      if (p.type === 'enum' && !(p.options ?? []).some((o) => o.value === ch.default_value)) throw new Error(`${p.label} has no option ${String(ch.default_value)}: ${(p.options ?? []).map((o) => o.value).join(', ')}`);
      p.default_value = (p.type === 'number' ? Number(ch.default_value) : ch.default_value) as never;
    }
    if (p.min_value != null && p.max_value != null && p.min_value > p.max_value) throw new Error(`${p.label}: the least is more than the most`);
  }
  if (d.size) for (const k of ['width_mm', 'depth_mm', 'height_mm'] as const) if (d.size[k] != null) v[k] = Number(d.size[k]);
  const vocab = await store.vocab();
  const shades = new Map(vocab.shades.map((x) => [x.code, x])), finishes = new Set(vocab.finishes.map((x) => x.code));
  for (const [key, ch] of Object.entries(d.slots ?? {})) {
    const sl = v.slots.find((x) => x.slot_key === key);
    if (!sl) throw new Error(`${fam.code} has no slot ${key}`);
    for (const f of ch.remove ?? []) sl.options = sl.options.filter((o) => o.finish_code !== f);
    for (const o of ch.add ?? []) {
      if (!finishes.has(o.finish_code)) throw new Error(`no finish ${o.finish_code}`);
      if (!sl.options.some((x) => x.finish_code === o.finish_code)) sl.options.push({ finish_code: o.finish_code, shade_code: o.shade_code ?? null });
    }
    if (ch.default_shade_code !== undefined) { if (ch.default_shade_code && !shades.has(ch.default_shade_code)) throw new Error(`no shade ${ch.default_shade_code}`); sl.default_shade_code = ch.default_shade_code; }
  }
  // a bought piece's cost: the source's buying price, or one assumed from its MRP; never a price an agent works out
  const evidence = [...d.evidence];
  // a choice V2 can't price on Latest is not offered (7 Nov 2026: a family made from a Nucleus module took its knob
  // handle, which Nucleus has no price for, and no draft from it could pass its check); one that prices stays, and what
  // is taken out is said
  {
    const latest = await store.latestId(), lv = latest ? await store.version(latest) : null;
    if (lv) {
      const cat = await catalogue(store), ref = { code: d.code, name: d.name, category_code: d.category_code ?? fam.category_code, version: v };
      for (const p of v.parameters.filter((x) => x.type === 'enum' && (x.options ?? []).length > 1)) {
        const priced = new Set<unknown>();
        for (const o of p.options!) { const c = await configure(ref, { params: { [p.key]: o.value } }, cat.ctx(lv)).catch(() => null); if (c?.boq.price != null && !c.boq.missing.length) priced.add(o.value); }
        const out = p.options!.filter((o) => !priced.has(o.value));
        if (!out.length || !priced.size) continue;
        p.options = p.options!.filter((o) => priced.has(o.value));
        if (!priced.has(p.default_value)) p.default_value = p.options[0].value as never;
        evidence.push({ field: `params.${p.key}`, value: out.map((o) => o.value), source: `V2: no price for ${out.map((o) => o.label).join(', ')} on ${latest}, so not offered` });
      }
      // a finish a slot offers, as the item check tries it (its own shade, else the finish's first)
      const firstShade = new Map<string, string>();
      for (const sh of vocab.shades) if (!firstShade.has(sh.finish_code)) firstShade.set(sh.finish_code, sh.code);
      for (const sl of v.slots ?? []) {
        const fins = [...new Set(sl.options.map((o) => o.finish_code))];
        if (fins.length < 2) continue;
        const no = new Set<string>();
        for (const f of fins) {
          const shade = sl.options.find((o) => o.finish_code === f)?.shade_code ?? firstShade.get(f);
          if (!shade) continue;
          const c = await configure(ref, { picks: { [sl.slot_key]: shade } }, cat.ctx(lv)).catch(() => null);
          if (c?.boq.price == null || c.boq.missing.length) no.add(f);
        }
        if (!no.size || no.size === fins.length) continue;
        sl.options = sl.options.filter((o) => !no.has(o.finish_code));
        const dflt = vocab.shades.find((x) => x.code === sl.default_shade_code);
        if (dflt && no.has(dflt.finish_code)) sl.default_shade_code = sl.options[0].shade_code ?? firstShade.get(sl.options[0].finish_code) ?? null;
        evidence.push({ field: `slots.${sl.slot_key}`, value: [...no], source: `V2: no price for ${[...no].join(', ')} on ${latest}, so not offered` });
      }
    }
  }
  if (d.cost) {
    const cat = await catalogue(store);
    const cls = (await configure(fam, {}, cat.ctx())).class;
    const pricing = { ...(v.pricing as Record<string, unknown>) } as { inputs?: CostInput[]; buy?: number; mrp?: number };
    delete pricing.buy; delete pricing.inputs;
    if (d.cost.buy != null) { pricing.buy = Number(d.cost.buy); (pricing as { bought?: boolean }).bought = true; }
    else if (d.cost.mrp != null) {
      pricing.inputs = [await assumedCost(store, cls, Number(d.cost.mrp))];
      pricing.mrp = Number(d.cost.mrp);
      evidence.push({ field: 'pricing.inputs', value: pricing.inputs[0].rate, source: pricing.inputs[0].source ?? '', assumed: true });
    } else throw new Error('a cost needs a buying price or an MRP');
    v.pricing = pricing as VersionFull['pricing'];
  }
  // each value's evidence on the version too, as v1 keeps it, marked an agent's extraction or a person's entry
  v.evidence = evidence.map((e): Evidence => ({
    field_path: e.field, value: e.value, locator: e.locator ?? null, quote: e.quote ?? null, reference_id: e.source,
    method: e.assumed ? 'estimated' : who.by.startsWith('agent:') ? 'ai_extracted' : 'manual', confidence: e.assumed ? 'low' : null, agent_run_id: who.run ?? null,
  }));
  // a twin: the same build as its family under another code (a module's code and name are its own, so not compared)
  const build = (g: unknown) => { const x = structuredClone(g) as { module?: { code?: string; name?: string } } | null; if (x?.module) { delete x.module.code; delete x.module.name; } return canonical(x); };
  if (build(v.geometry) === build(fam.version.geometry) && canonical(v.parameters) === canonical(fam.version.parameters) && canonical(v.slots) === canonical(fam.version.slots) && !d.size && !d.cost)
    throw new Error(`nothing differs from ${fam.code} but its code and name: a twin is not a new item`);
  const id = await proposeItem(store, { sku_id: v.sku_id, version_id: v.id, code: d.code, name: d.name, category_code: d.category_code ?? fam.category_code, version: v }, { ...who, reason: d.reason, from: fam.code });
  await store.db.query(`update proposal set run_id = $2, evidence = $3::jsonb where id = $1`, [id, who.run ?? null, JSON.stringify(evidence)]);
  const g = await grade(store, id);
  return {
    proposal: id, sku_id: v.sku_id, version_id: v.id, price: g.price, risk: g.risk,
    check: { ok: g.check.ok, stops: g.check.stops, settings: g.check.settings, finishes: g.check.finishes, priced: g.check.priced, ms: g.check.ms, warnings: g.check.rules.filter((r) => r.level === 'warning').map((r) => `${r.code}: ${r.message}`) },
  };
}
