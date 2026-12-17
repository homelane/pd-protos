// The Configurator (PD, 7 Nov 2026: "configures a module based on what's allowed and what's available"): one live item
// at a setting, with every option V2 holds for it (the Nucleus dump's modules, the HomeLane Store's items) and, for an
// option the dump doesn't allow or can't price, the rule that says why. The whys come from the same rules the price
// does (nucleusChoice, nucleusBill through configure), never a second copy of them, and nothing is offered that V2
// doesn't hold. Costs and markups in it are taken out for a role that doesn't see them, as on every read.
import { configure, nucleusChoice, nucleusSetting, offeredSlots, type Configured, type Context, type OfferLive, type Offers, type PriceVersion, type Settings } from '@v2/engine';
import { evalFormula, getGenerator, onSteps, RULE_PARAMS, stepLock, type Parameter, type ParamValue, type SizeKey, type VersionFull } from '@v2/geometry';
import type { Master, StoredItem } from '@v2/store';

export interface ConfigureIn {
  item: StoredItem;
  /** the price version it is priced on, and the catalogue's context for it */
  version: PriceVersion; ctx: Context;
  shades: Master[]; finishes: Master[];
  offers: Offers | undefined; live: OfferLive;
  setting: Settings;
}
type Why = string | null;
const CLOSED = "closed to new designs: in neither Nucleus's dump nor the HomeLane Store (decision 19)";
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** Why a size is not one it is made at: its range and its steps from the least (its most and its own size always are). */
function sizeWhy(p: Parameter, x: number): Why {
  if (!Number.isFinite(x)) return 'not a number';
  if (p.min_value != null && x < p.min_value - 1e-6) return `under its least, ${p.min_value} ${p.unit ?? ''}`.trim();
  if (p.max_value != null && x > p.max_value + 1e-6) return `over its most, ${p.max_value} ${p.unit ?? ''}`.trim();
  const st = p.step && p.step > 0 ? p.step : null;
  if (st && p.min_value != null && !near(x, p.max_value ?? NaN) && !near(x, Number(p.default_value))) {
    const k = (x - p.min_value) / st;
    if (Math.abs(k - Math.round(k)) > 1e-6) return `not on its ${st} ${p.unit ?? ''} steps from ${p.min_value}`.replace(/\s+/g, ' ');
  }
  return null;
}

/** What a unit's steps are read from: its name, its class, its construction and its category. */
export function saidOf(item: StoredItem): string {
  const v = item.version as VersionFull;
  const spec = (v.geometry as { module?: { name?: string; module_class?: string; construction?: string } } | undefined)?.module;
  return `${spec?.name ?? item.name} ${spec?.module_class ?? ''} ${spec?.construction ?? ''} ${item.category_code}`;
}
export interface StepsPlan { edits: Record<string, { params: Record<string, { min_value: number; max_value: number; step: number; default_value: number }> }>; moved: { sku_id: string; code: string; from: string; to: string }[]; stays: Record<string, number> }
/** A step kept for an axis (PD, 8 Nov 2026: "a field to change the step jump"), over one item or many: each one's range
 *  put on it as the Configurator showed it, or why it stays as it is (one size, cut to the site, sized by its part, on
 *  those steps already, no step fits). Made as one change set, checked item by item and approved as any other. */
export function stepsPlan(items: StoredItem[], axis: SizeKey, step: number, o: { finerStays?: boolean } = {}): StepsPlan {
  const plan: StepsPlan = { edits: {}, moved: [], stays: {} };
  const stay = (w: string) => { plan.stays[w] = (plan.stays[w] ?? 0) + 1; };
  for (const it of items) {
    const v = it.version as VersionFull;
    const p = (v.parameters.length ? v.parameters : getGenerator(v.generator_key ?? '')?.params ?? []).find((x) => x.key === axis);
    if (!p || p.min_value == null || p.max_value == null) { stay('no such size'); continue; }
    if (!(p.max_value > p.min_value)) { stay('one size'); continue; }
    const lock = stepLock(saidOf(it), axis);
    if (lock) { stay(lock.replace(/^its sizes follow /, 'sized by ')); continue; }
    if (p.step === step) { stay(`on ${step} mm steps already`); continue; }
    // over many items, a step only ever gets finer: one on steps that hold every size of these (5 mm under 50) stays
    if (o.finerStays && p.step && p.step < step && step % p.step === 0) { stay(`on finer steps already (${p.step} mm)`); continue; }
    const to = onSteps(axis, p.min_value, p.max_value, Math.min(p.max_value, Math.max(p.min_value, Number(p.default_value))), step);
    if (!to || to.min === to.max) { stay(`no ${step} mm step fits inside its range`); continue; }
    plan.edits[it.sku_id] = { params: { [axis]: { min_value: to.min, max_value: to.max, step: to.step, default_value: to.default } } };
    plan.moved.push({ sku_id: it.sku_id, code: it.code, from: `${p.min_value} to ${p.max_value} at ${p.step ?? 1}`, to: `${to.min} to ${to.max} at ${to.step}` });
  }
  return plan;
}

/** An item with a size's steps tried (PD, 8 Nov 2026: "a field to change the step jump"): its range put on the step as
 *  keeping it would, so the sizes are checked against it; or why not (cut to the site, sized by its part, one size, no
 *  step fits). Geometry lands an item's size on its parameter's steps, except a Nucleus module's, made at the size asked
 *  (asAsked): for one, the steps tried decide only what the Configurator refuses. */
export function withSteps(item: StoredItem, steps?: Record<string, number>): { item: StoredItem; tried: Record<string, { own: Parameter; to: Parameter | null; why: string | null }> } {
  const tried: Record<string, { own: Parameter; to: Parameter | null; why: string | null }> = {};
  if (!steps || !Object.keys(steps).length || /^HLS-/.test(item.code)) return { item, tried };
  const v = item.version as VersionFull, said = saidOf(item);
  const defs: Parameter[] = v.parameters.length ? v.parameters : getGenerator(v.generator_key ?? '')?.params ?? [];
  const next = defs.map((p) => {
    const want = steps[p.key];
    if (want == null || want === p.step) return p;
    const axis = /^(width|height|depth)_mm$/.test(p.key) ? p.key as SizeKey : null;
    const ranged = p.min_value != null && p.max_value != null && p.max_value > p.min_value;
    const lock = !axis ? 'not a width, height or depth' : !ranged ? 'one size' : stepLock(said, axis);
    let to: Parameter | null = null, why: string | null = null;
    if (lock) why = `its steps stay its own: ${lock}`;
    else {
      const x = Number.isFinite(want) && want > 0 ? onSteps(axis!, p.min_value!, p.max_value!, Math.min(p.max_value!, Math.max(p.min_value!, Number(p.default_value))), want) : null;
      if (!x || x.min === x.max) why = `no ${want} ${p.unit ?? 'mm'} step fits inside ${p.min_value} to ${p.max_value}`;
      else to = { ...p, min_value: x.min, max_value: x.max, step: x.step, default_value: x.default };
    }
    tried[p.key] = { own: p, to, why };
    return to ?? p;
  });
  if (!Object.values(tried).some((t) => t.to)) return { item, tried };
  return { item: { ...item, version: { ...v, parameters: next } as typeof item.version }, tried };
}

export async function configureView(i0: ConfigureIn) {
  const { item: stepped, tried } = withSteps(i0.item, i0.setting.steps);
  const i = { ...i0, item: stepped };
  const v = i.item.version as VersionFull;
  // a HomeLane Store item is sold as it is, at the store's price: its model's settings only draw it (decision 14)
  const sold = /^HLS-/.test(i.item.code);
  const defs: Parameter[] = sold ? [] : v.parameters.length ? v.parameters : getGenerator(v.generator_key ?? '')?.params ?? [];
  const params: Record<string, ParamValue> = Object.fromEntries(defs.map((p) => [p.key, i.setting.params?.[p.key] ?? p.default_value]));
  const nx = i.version.policy.nucleus;
  const ns = nucleusSetting(v, { ...i.setting, params });
  const mod = ns?.module ?? null;
  const vocab = i.ctx.vocab;
  const blocked: string[] = [];

  // sizes: the range at its step (Nucleus's listed sizes are on it, nx.family.size-setting); the evidence says where from.
  // A step tried here (PD, 8 Nov 2026: "a field to change the step jump") puts the range on it, as keeping it would, and
  // the sizes are checked against that; a unit cut to the site, or sized by its doors or fitting, keeps its own (lib.steps)
  const said = saidOf(i0.item);
  const ruleSteps = (key: string) => {
    const k = `size.step_${key.replace('_mm', '')}_mm`;
    return RULE_PARAMS[k] ? Number(i.version.policy.rule_params?.[k] ?? RULE_PARAMS[k].value) : null;
  };
  const sizes = defs.filter((p) => p.type === 'number').map((q) => {
    const x = Number(params[q.key]);
    const t = tried[q.key], p = t?.own ?? q;
    const axis = /^(width|height|depth)_mm$/.test(p.key) ? p.key as SizeKey : null;
    const lock = axis && p.min_value != null && p.max_value != null && p.max_value > p.min_value ? stepLock(said, axis) : axis ? 'one size' : 'not a width, height or depth';
    const step_why: Why = t?.why ?? null;
    if (step_why) blocked.push(`${p.label}: ${step_why}`);
    const why = sizeWhy(q, x);
    if (why) blocked.push(`${p.label}: ${x} is ${why}`);
    const ev = (v.evidence ?? []).find((e) => e.field_path === `param.${p.key}`);
    const rule = axis ? ruleSteps(axis) : null;
    return { key: p.key, label: p.label, unit: p.unit ?? null, min: q.min_value ?? null, max: q.max_value ?? null, step: q.step ?? null, default: q.default_value, value: x, why,
      source: ev ? [ev.locator, ev.reference_id].filter(Boolean).join(', ') : null,
      /** its own range and step, when another step is tried */
      own: t?.to ? { min: p.min_value ?? null, max: p.max_value ?? null, step: p.step ?? null, default: p.default_value } : null,
      /** why its steps are not a person's to change, or why the step tried can't be */
      lock, step_why,
      /** the steps the rule lib.steps holds this axis to: the step or a multiple of it */
      rule_step: rule, off_rule: !lock && rule && q.step && q.step % rule !== 0 ? `the rule lib.steps wants steps of ${rule} mm or a multiple; ${q.step} mm would fail its check` : null };
  });

  // a choice by name (the handle): each option, and why Nucleus's rules can't price it
  const choices = defs.filter((p) => p.type !== 'number' && (p.options?.length || p.type === 'boolean')).map((p) => {
    const options = (p.options ?? (p.type === 'boolean' ? [{ value: 'true', label: 'yes' }, { value: 'false', label: 'no' }] : [])).map((o) => {
      let why: Why = null, note: Why = null;
      if (ns && nx && p.key === 'handle') {
        if (mod?.flags?.gola) note = 'a Gola unit: its profile is the pull, so no handle is priced';
        // the handle on its own: a front's or the module's own why is said with the front, or once
        else { const r = nucleusChoice({ ...ns.it, shutter: null, handle: String(o.value) }, i.setting.product, nx, vocab); if (!r.choice && /handle/.test(r.why ?? '')) why = r.why; }
      }
      return { value: String(o.value), label: o.label, why, note };
    });
    const value = String(params[p.key]);
    const o = options.find((x) => x.value === value);
    if (o?.why) blocked.push(`${p.label}: ${o.label} ${o.why}`);
    return { key: p.key, label: p.label, value, default: String(p.default_value), options };
  });

  // finishes and shades, slot by slot, as Latest's finish rules leave them; a front's shade and the carcass's checked by
  // Nucleus's rules (a front it can't price has no price: decision 14), any other slot is not in Nucleus's bill
  const off = offeredSlots(i.item, i.offers, i.live);
  // why the module has no Nucleus price whatever its front (ended, no markup under the product, no carcass): said once,
  // not on every shade
  const moduleWhy = !ns || !nx ? null : !mod?.panels?.length ? 'it has no Nucleus construction rows yet' : nucleusChoice({ ...ns.it, shutter: null }, i.setting.product, nx, vocab).why;
  const byFinish = new Map<string, Master[]>();
  for (const m of i.shades) if (m.data.finish_code) byFinish.set(m.data.finish_code, [...(byFinish.get(m.data.finish_code) ?? []), m]);
  const shadeOf = new Map(i.shades.map((m) => [m.code, m]));
  const finishName = new Map(i.finishes.map((m) => [m.code, m.data.name]));
  const picks: Record<string, string | null> = {};
  const slots = (sold ? [] : off.slots).map((s) => {
    const own = s.default_shade_code ?? null, pick = i.setting.picks?.[s.slot_key] ?? own;
    picks[s.slot_key] = pick;
    const inBill = !!ns && !!nx && (s.slot_key === 'shutter' || s.slot_key === 'carcass'), priceable = inBill && !moduleWhy;
    const finishes = [...new Set(s.options.map((o) => o.finish_code))].map((f) => {
      const named = s.options.filter((o) => o.finish_code === f && o.shade_code).map((o) => o.shade_code!);
      const all = named.length ? named.map((c) => shadeOf.get(c)).filter((m): m is Master => !!m) : byFinish.get(f) ?? [];
      // a new design picks live shades only; one closed to new designs stays listed only where it is the item's own
      // (until its retire set publishes: PD's decision 19)
      const ms = all.filter((m) => m.state === 'live' || m.code === own);
      const shades = ms.map((m) => {
        let why: Why = m.state === 'live' ? null : m.state === 'closed' ? CLOSED : 'discontinued', note: Why = null;
        if (priceable && !why) {
          const at = { shade: m.code, board: s.substrate_code ?? null };
          const r = nucleusChoice(s.slot_key === 'shutter' ? { ...ns!.it, shutter: at } : { ...ns!.it, carcass: at }, i.setting.product, nx!, vocab);
          if (!r.choice) why = r.why; else note = r.assumed.find((a) => a.startsWith(s.slot_key === 'shutter' ? 'front' : 'carcass')) ?? null;
        }
        return { code: m.code, name: m.data.name, hex: m.data.hex ?? null, state: m.state, why, note };
      }).sort((a, b) => Number(!!a.why) - Number(!!b.why) || a.name.localeCompare(b.name));
      return { code: f, name: finishName.get(f) ?? f, shades, priced: priceable ? shades.filter((x) => !x.why).length : null, closed: all.filter((m) => m.state === 'closed' && m.code !== own).length };
    });
    const chosen = finishes.flatMap((f) => f.shades).find((x) => x.code === pick);
    const label = s.label || s.slot_key;
    if (pick && !chosen) blocked.push(`${label}: ${shadeOf.get(pick)?.data.name ?? pick} ${shadeOf.get(pick)?.state === 'closed' ? `is ${CLOSED}` : shadeOf.get(pick)?.state === 'discontinued' ? 'is discontinued' : 'is not offered on it'}`);
    else if (chosen?.why && pick !== own) blocked.push(`${label}: ${chosen.name} ${chosen.why === CLOSED ? `is ${CLOSED}` : chosen.why}`);
    return {
      key: s.slot_key, label, board: s.substrate_code ?? null, own, value: pick, in_bill: inBill, finishes,
      withheld: (off.by[s.slot_key]?.withheld ?? []).map((w) => ({ finish: w.finish, name: finishName.get(w.finish) ?? w.finish, rule: i.offers?.[w.rule]?.name ?? w.rule })),
      added: (off.by[s.slot_key]?.added ?? []).map((w) => ({ finish: w.finish, rule: i.offers?.[w.rule]?.name ?? w.rule })),
    };
  });

  // the product it is placed as: every one Nucleus gives the module a markup under in its city (nx.price.product)
  const mid = mod && nx ? nx.aliases?.[mod.id] ?? mod.id : null;
  const products = mid == null ? [] : Object.entries(nx!.markups).filter(([k]) => k.startsWith(`${mid}|`)).map(([k, markup]) => {
    const id = Number(k.split('|')[1]);
    return { id, name: nx!.products[id]?.name ?? `product ${id}`, markup, own: id === mod!.product };
  }).sort((a, b) => Number(b.own) - Number(a.own) || a.name.localeCompare(b.name));
  const product = i.setting.product ?? mod?.product ?? null;
  if (mid != null && i.setting.product != null && !products.some((x) => x.id === i.setting.product)) blocked.push(`Placed as: Nucleus gives it no markup under ${nx!.products[i.setting.product]?.name ?? `product ${i.setting.product}`} in ${nx!.city}`);

  // the price, at the setting (none for a setting it isn't made at)
  const setting: Settings = { ...i.setting, params };
  const c: Configured = await configure(i.item, setting, i.ctx);

  // the hinge: the item's own, at Nucleus's price for the same part, else the reference hinge (nx.price.hinge)
  const h = v.hardware.find((x) => x.component === 'hinge');
  const hinge = h ? {
    make: h.hardware_code, model: h.model ?? null, part_no: h.part_no ?? null,
    priced: !nx || !ns ? null : h.part_no && nx.models[`${h.hardware_code.toLowerCase()}|${h.part_no.toLowerCase()}`] ? "at Nucleus's price for the same part" : "Nucleus has no price for it: priced as the reference hinge (nx.price.hinge)",
  } : null;

  // drawer systems: each one the module offers, the drawer fronts it fits at this size, and why not where it fits none
  const vars = ns ? { ...ns.size } : null;
  const dfs = mod && vars ? (mod.fronts ?? []).filter((f) => /DF$/i.test(f.type)).map((f) => ({ name: f.name, type: f.type, h: evalFormula(f.h, vars) })) : [];
  const took = new Map((c.nucleus?.drawers ?? []).map((d) => [d.front, d]));
  const drawers = !mod || !nx || !(mod.drawers ?? []).length ? [] : (mod.drawers ?? []).map((id) => {
    const a = nx.accessories?.[id];
    if (!a) return { id, name: `drawer system ${id}`, make: null, fits: [] as string[], h: null, d: null, why: "no price rows for it in this version's Nucleus layer", chosen: false, ruled: false };
    const fits = dfs.filter((f) => a.types.includes(f.type) && f.h >= a.h[0] && f.h <= a.h[1] && vars!.D >= a.d[0] && vars!.D <= a.d[1]).map((f) => f.name);
    // what keeps it out: the front types it goes behind, the front heights it takes, the unit depths it takes
    const mine = dfs.filter((f) => a.types.includes(f.type)), hs = [...new Set(mine.map((f) => Math.round(f.h)))];
    const why = fits.length ? null : !mine.length ? `goes behind ${a.types.join(', ')} fronts only`
      : [mine.some((f) => f.h >= a.h[0] && f.h <= a.h[1]) ? null : `takes fronts ${a.h[0]} to ${a.h[1]} mm high, and these are ${hs.join(', ')} mm`,
        vars!.D >= a.d[0] && vars!.D <= a.d[1] ? null : `takes units ${a.d[0]} to ${a.d[1]} mm deep, and this one is ${vars!.D} mm`].filter(Boolean).join('; ') || 'fits no drawer front at this size';
    const behind = [...took.values()].filter((d) => d.id === id);
    return { id, name: a.name, make: a.make, fits, h: a.h, d: a.d, why, chosen: behind.some((d) => d.chosen), ruled: behind.some((d) => !d.chosen) };
  }).sort((a, b) => Number(!!a.why) - Number(!!b.why) || Number(b.ruled || b.chosen) - Number(a.ruled || a.chosen) || a.name.localeCompare(b.name));
  if (i.setting.drawer != null && mod && !drawers.some((d) => d.id === i.setting.drawer)) blocked.push(`Drawer system: the module offers no drawer system ${i.setting.drawer}`);

  // a wardrobe's internal set, section by section: the one it holds the rows of, and every other Nucleus offers it
  const ins = (mod as { internals?: { section: string; set: number; name: string }[] } | null)?.internals ?? [];
  const insOpts = (mod as { internal_options?: { set: number; name: string; section: string }[] } | null)?.internal_options ?? [];
  const internals = [...new Set([...ins.map((x) => x.section), ...insOpts.map((x) => x.section)])].map((section) => {
    const own = ins.find((x) => x.section === section) ?? null;
    return {
      section, own: own ? { set: own.set, name: own.name } : null,
      options: insOpts.filter((x) => x.section === section && x.set !== own?.set).map((x) => ({ set: x.set, name: x.name, why: "Nucleus offers it; V2 holds only the default set's rows so far (nx.internals.default)" })),
    };
  });

  // a store item: the store's own selling price, and where it was read
  const storeRow = c.store ? i.version.rates.find((r) => r.key === `store.${c.store!.code}`) : undefined;

  return {
    configured: c, blocked,
    setting: { params, picks, product, city: i.setting.city ?? null, drawer: i.setting.drawer ?? null },
    module: mod && { id: mod.id, code: (mod as { code?: string }).code ?? null, name: (mod as { name?: string }).name ?? null, class: (mod as { module_class?: string }).module_class ?? null, gola: !!mod.flags?.gola, product: mod.product ?? null,
      fronts: (mod.fronts ?? []).length, panels: (mod.panels ?? []).length, kit: (mod.kit ?? []).length },
    nucleus_city: nx?.city ?? null,
    /** why the module has no Nucleus price whatever is picked */
    nucleus_why: moduleWhy,
    options: { sizes, choices, slots, products, cities: i.version.cities ?? ['*'], hinge, drawers, drawer_fronts: dfs.map((f) => ({ name: f.name, h: Math.round(f.h) })), internals },
    store: sold ? { code: i.item.code, why: c.store?.why ?? (c.store ? null : `${i.version.id} holds no HomeLane Store prices yet`), source: storeRow?.source ?? null } : null,
  };
}
