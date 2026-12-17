// Create by asking Claude (PD, 7 Nov 2026, docs/app-structure.md): a new module made from Nucleus's dump only. Claude
// proposes; this decides what it may make, in code, so nothing invented gets through: a new module is a Nucleus
// construction (its rows and its construction's kit, from a live module) with a live module's fronts (its front
// combination, its fronts' kit and its drawer systems), where both are the same kind of unit; its sizes inside both
// modules' ranges from the dump; its default shades and handle among what it offers. Priced as Nucleus prices the
// module whose construction it is, under its markups. A module that differs from a live one only in its sizes or its
// defaults is that module at a setting: already live, and the Configurator shows it. Every value carries its source;
// the draft waits for the Checker, then the core design team's check-in, then an approver.
import { canonical, draftItem, type Draft, type DraftEvidence, type DraftResult, type Store, type StoredItem, type Who } from '@v2/store';
import { getGenerator, type ModuleSpec, type Parameter, type VersionFull } from '@v2/geometry';

export interface CreateSpec {
  /** the live Nucleus module whose construction (its rows and its construction's kit) the new one is built on */
  from_sku: string;
  /** the live Nucleus module whose fronts it takes: its front combination, its fronts' kit and its drawer systems */
  fronts_from: string;
  code: string; name: string;
  /** a size's range and default, inside both modules' ranges: { width_mm: { min, max, step, default } } */
  sizes?: Record<string, { min?: number; max?: number; step?: number; default?: number }>;
  /** a slot's default shade, among those the slot offers: { shutter: 'cfs-...' } */
  shades?: Record<string, string>;
  /** its default handle, one of its handle setting's options */
  handle?: string;
  /** what was asked, in the person's words, and what the new module is */
  reason: string;
}

/** The same kind of unit: a construction takes another's fronts only where both stand, hang and turn a corner alike. */
const KIND = ['base', 'wall', 'tall', 'gola', 'corner'] as const;
type Mod = ModuleSpec;
const modOf = (it: StoredItem) => (it.version.geometry as { module?: Mod } | null)?.module ?? null;

async function liveModule(store: Store, sku: string, what: string): Promise<{ it: StoredItem; mod: Mod }> {
  const pub = (await store.db.query<{ version_id: string }>(`select version_id from publication where sku_id = $1`, [sku])).rows[0];
  const it = pub ? (await store.items()).get(`${sku}|${pub.version_id}`) : undefined;
  if (!it) throw new Error(`${what}: ${sku} is not a live item`);
  const mod = modOf(it);
  if (it.version.generator_key !== 'nucleus.module@1' || !mod) throw new Error(`${what}: ${it.code} is not a Nucleus module`);
  if (!mod.panels?.length) throw new Error(`${what}: ${it.code} has no Nucleus construction rows`);
  const closed = (it.version as VersionFull).closed;
  if (closed) throw new Error(`${what}: ${it.code} is closed to new designs (${closed.why})`);
  return { it, mod };
}

const paramsOf = (v: VersionFull): Parameter[] => (v.parameters.length ? v.parameters : getGenerator(v.generator_key ?? '')?.params ?? []);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
const onStep = (x: number, from: number, step: number) => { const k = (x - from) / step; return Math.abs(k - Math.round(k)) < 1e-6; };

/** Whether a module can be made as the form says, writing nothing (PD, 8 Nov 2026: one way to create a module, by
 *  form or by asking Claude: the form's Check and Claude's check_form both run this): every rule createDraft holds, and
 *  where each value comes from. */
export async function checkCreate(store: Store, s: CreateSpec): Promise<{ evidence: DraftEvidence[]; built_like: string; fronts_from: string; category: string }> {
  return createDraft(store, s, { by: 'check' }, { dry: true }) as never;
}

/** The draft as Nucleus's dump allows it, with its evidence; refused, saying why, where it would invent. */
export async function createDraft(store: Store, s: CreateSpec, who: Who & { run?: number }, o: { dry?: boolean } = {}): Promise<DraftResult & { evidence: DraftEvidence[] }> {
  const a = await liveModule(store, s.from_sku, 'its construction');
  if (!s.fronts_from) throw new Error(`a new module takes another live module's fronts onto ${a.it.code}'s construction; ${a.it.code} at another size or with other defaults is ${a.it.code} at a setting, already live: configure it`);
  if (s.fronts_from === s.from_sku) throw new Error(`its fronts are ${a.it.code}'s own: that is ${a.it.code}, already live: configure it`);
  const b = await liveModule(store, s.fronts_from, 'its fronts');
  const differ = KIND.filter((k) => !!a.mod.flags?.[k] !== !!b.mod.flags?.[k]);
  if (differ.length) throw new Error(`${b.it.code}'s fronts don't go on ${a.it.code}: one is ${differ.map((k) => `${a.mod.flags?.[k] ? '' : 'not '}${k}`).join(', ')}, the other not`);
  // the same construction with the same fronts is live already
  const rows = canonical(a.mod.panels), fronts = canonical(b.mod.fronts);
  const items = await store.items();
  for (const l of await store.live()) {
    const m = modOf(items.get(`${l.sku_id}|${l.version_id}`)!);
    if (m?.panels && canonical(m.panels) === rows && canonical(m.fronts) === fronts) throw new Error(`${l.code} is already ${a.it.code}'s construction with ${b.it.code}'s fronts: configure it`);
  }

  const src = (it: StoredItem) => (it.version.evidence ?? []).find((e) => /^Nucleus /.test(e.reference_id ?? ''))?.reference_id ?? "Nucleus's dump";
  const ev: DraftEvidence[] = [
    { field: 'module.panels', value: a.it.code, source: src(a.it), locator: `module ${a.mod.id} (${a.it.code}): its construction rows and its construction's kit`, quote: `${a.mod.construction}, ${a.mod.panels!.length} rows` },
    { field: 'module.fronts', value: b.it.code, source: src(b.it), locator: `module ${b.mod.id} (${b.it.code}): its fronts, front combination, fronts' kit and drawer systems`, quote: `${b.mod.front_combo}: ${b.mod.fronts.map((f) => f.name).join(', ')}` },
    { field: 'pricing', value: a.mod.id, source: src(a.it), locator: `priced as Nucleus prices module ${a.mod.id} (${a.it.code}), under its products and markups` },
  ];

  // sizes: inside both modules' ranges, on the construction's own steps
  const pa = paramsOf(a.it.version as VersionFull), pb = paramsOf(b.it.version as VersionFull);
  const params: Draft['params'] = {};
  for (const [key, z] of Object.entries(s.sizes ?? {})) {
    const p = pa.find((x) => x.key === key && x.type === 'number'), q = pb.find((x) => x.key === key && x.type === 'number');
    if (!p) throw new Error(`${a.it.code} has no size ${key}: its sizes are ${pa.filter((x) => x.type === 'number').map((x) => x.key).join(', ')}`);
    const lo = Math.max(p.min_value ?? -Infinity, q?.min_value ?? -Infinity), hi = Math.min(p.max_value ?? Infinity, q?.max_value ?? Infinity);
    const step = z.step ?? p.step ?? null, min = z.min ?? Math.max(p.min_value ?? lo, lo), max = z.max ?? Math.min(p.max_value ?? hi, hi);
    const range = `${a.it.code}${q ? ` and ${b.it.code}` : ''} are made from ${lo} to ${hi} ${p.unit ?? 'mm'}`;
    if (min < lo - 1e-6 || max > hi + 1e-6) throw new Error(`${p.label} ${min} to ${max}: outside what the dump makes (${range})`);
    if (min > max) throw new Error(`${p.label}: its least is more than its most`);
    if (step != null && p.step && p.step > 0 && !onStep(step, 0, p.step)) throw new Error(`${p.label}: a step of ${step} is not on ${a.it.code}'s ${p.step} ${p.unit ?? 'mm'} steps`);
    const def = z.default ?? Math.min(Math.max(Number(p.default_value), min), max);
    if (def < min - 1e-6 || def > max + 1e-6) throw new Error(`${p.label}: its default ${def} is outside ${min} to ${max}`);
    if (step && !near(def, min) && !near(def, max) && !onStep(def, min, step)) throw new Error(`${p.label}: its default ${def} is not on its ${step} steps from ${min}`);
    params[key] = { min_value: min, max_value: max, step, default_value: def };
    ev.push({ field: `param.${key}`, value: { min, max, step, default: def }, source: src(a.it), locator: `inside what the dump makes: ${range}` });
  }

  // defaults: a shade the slot offers, live; a handle its setting has
  const vocab = await store.vocab();
  const shade = new Map(vocab.shades.map((x) => [x.code, x as typeof x & { closed?: boolean }]));
  const slots: Draft['slots'] = {};
  for (const [key, code] of Object.entries(s.shades ?? {})) {
    const sl = a.it.version.slots.find((x) => x.slot_key === key);
    if (!sl) throw new Error(`${a.it.code} has no slot ${key}`);
    const m = shade.get(code);
    if (!m) throw new Error(`no live shade ${code}`);
    if (m.closed) throw new Error(`${m.name} is closed to new designs`);
    if (!sl.options.some((o) => o.finish_code === m.finish_code)) throw new Error(`${sl.label} doesn't offer ${m.finish_code}: it offers ${[...new Set(sl.options.map((o) => o.finish_code))].join(', ')}`);
    slots[key] = { default_shade_code: code };
    ev.push({ field: `slots.${key}.default_shade_code`, value: code, source: "V2's shades (Nucleus's own and the HomeLane Store's)", locator: `${m.name}, a ${m.finish_code} ${sl.label.toLowerCase()} offers` });
  }
  if (s.handle != null) {
    const h = pa.find((x) => x.key === 'handle');
    if (!h?.options?.some((o) => o.value === s.handle)) throw new Error(`no handle ${s.handle}: ${(h?.options ?? []).map((o) => o.value).join(', ')}`);
    params.handle = { default_value: s.handle };
    ev.push({ field: 'param.handle', value: s.handle, source: src(a.it), locator: `${a.it.code}'s handle setting` });
  }

  const kit = [...(a.mod.kit ?? []).filter((k) => k.from !== 'fronts'), ...(b.mod.kit ?? []).filter((k) => k.from === 'fronts')];
  const draft: Draft = {
    from_sku: a.it.sku_id, code: s.code, name: s.name, category_code: a.it.category_code,
    module: { name: s.name, front_combo: b.mod.front_combo, fronts: structuredClone(b.mod.fronts), kit, drawers: [...(b.mod.drawers ?? [])] },
    params, slots, evidence: ev,
    reason: s.reason,
  };
  if (o.dry) return { evidence: ev, built_like: a.it.code, fronts_from: b.it.code, category: a.it.category_code } as never;
  const made = await draftItem(store, draft, who);
  return { ...made, evidence: ev };
}
