// Accessories (PD, 8 Nov 2026: "I can't see how we can see accessories, add them or remove them in bulk directly, by
// brand or using the ChatBot"). An item's accessories are of three kinds, each known by a key:
//   part:<code>          a part in a library module's Nucleus kit (a connector, a hinge plate, a basket's frame), by its
//                        hardware master's code (<make>-<maker's code>), or part:hid-<n> for a Nucleus part with no master
//   drawer:<id>          a drawer system the module offers, by Nucleus's accessory id; the price takes one by rule
//   fitting:<component>|<make>|<part no>   a line of the item's hardware (its hinge, its runner), which sets the make
//                        its hinges and drawer systems are priced by
// Here: every accessory across the live items (how many items have it, its make, whether the version can price it, and
// the ones no item has yet), the items with one, and an edit that removes, adds or replaces one on many items at once,
// made as a bulk change set and so checked item by item, no worse, and approved as any other change.
import type { NucleusPricing } from '@v2/engine';
import type { HardwareLine, VersionFull } from '@v2/geometry';
import { masters, type Master } from './masters.ts';
import type { Store, StoredItem } from './store.ts';

export type AccessoryKind = 'part' | 'drawer' | 'fitting';
export interface Accessory {
  key: string; kind: AccessoryKind; name: string; make: string | null; category: string | null;
  /** live items that have it (a part, a fitting) or offer it (a drawer system) */
  items: number;
  /** the categories those items are in, most first */
  in: { category: string; items: number }[];
  /** the version in force can price it: a part with a rate, a drawer system in Nucleus's layer, a hinge Nucleus names */
  priced: boolean;
}
/** what an accessories edit becomes once its keys are read: the part, drawer system or hardware line each one is */
export type Resolved =
  | { kind: 'part'; key: string; name: string; part: number; code: string | null }
  | { kind: 'drawer'; key: string; name: string; id: number }
  | { kind: 'fitting'; key: string; name: string; line: HardwareLine };
export interface AccessoriesEdit { remove?: string[]; add?: { key: string; qty?: number }[]; replace?: { from: string; to: string }[] }
export interface ResolvedEdit { remove: Resolved[]; add: { to: Resolved; qty: number }[]; replace: { from: Resolved; to: Resolved }[] }

type Kit = { part: number; code: string | null; name: string; qty: number; from?: string; formula?: string | null };
type Mod = { kit?: Kit[]; drawers?: number[]; internals?: { section: string; kit?: Kit[] }[] };
const modOf = (v: VersionFull) => (v.generator_key === 'nucleus.module@1' ? ((v.geometry as { module?: Mod } | null)?.module ?? null) : null);
export const partKey = (k: { part: number; code: string | null }) => `part:${k.code ?? `hid-${k.part}`}`;
export const fittingKey = (h: HardwareLine) => `fitting:${h.component}|${h.hardware_code}|${h.part_no ?? ''}`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** An item's accessories, each with its key: its kit's parts (its internals' too), the drawer systems it offers, its
 *  hardware lines. */
export function accessoriesOf(it: StoredItem): { key: string; kind: AccessoryKind; name: string; make: string | null; qty: number }[] {
  const v = it.version as VersionFull, m = modOf(v), out = new Map<string, { key: string; kind: AccessoryKind; name: string; make: string | null; qty: number }>();
  const add = (key: string, kind: AccessoryKind, name: string, make: string | null, qty: number) => { const x = out.get(key); if (x) x.qty += qty; else out.set(key, { key, kind, name, make, qty }); };
  for (const k of [...(m?.kit ?? []), ...(m?.internals ?? []).flatMap((i) => i.kit ?? [])]) add(partKey(k), 'part', k.name, k.code ? k.code.split('-')[0] : null, Number(k.qty) || 0);
  for (const d of m?.drawers ?? []) add(`drawer:${d}`, 'drawer', `Drawer system ${d}`, null, 1);
  for (const h of v.hardware ?? []) add(fittingKey(h), 'fitting', `${cap(h.component)}, ${h.hardware_code}${h.model ? ` ${h.model}` : ''}${h.part_no ? ` ${h.part_no}` : ''}`, h.hardware_code, 1);
  return [...out.values()];
}

async function context(store: Store) {
  const latest = await store.latestId();
  const v = latest ? await store.version(latest) : null;
  const nx = (v?.policy.nucleus ?? null) as NucleusPricing | null;
  const rates = new Set((v?.rates ?? []).map((r) => r.key));
  const hw = await masters(store, 'hardware');
  const byCode = new Map(hw.map((m) => [m.code, m]));
  const hidOf = (m: Master) => (m.data as { nucleus?: { hid?: number } }).nucleus?.hid;
  const byHid = new Map(hw.filter((m) => hidOf(m) != null).map((m) => [Number(hidOf(m)), m]));
  return { nx, rates, hw, byCode, byHid };
}
type Ctx = Awaited<ReturnType<typeof context>>;
/** a make as one word, whoever wrote it (Nucleus's drawer systems say Hettich, its parts hettich) */
const mk = (x: string | null | undefined) => (x ? x.trim().toLowerCase() : null);
const makeOf = (m: Master | undefined, code: string | null) => mk((m?.data as { make?: string } | undefined)?.make ?? (code ? code.split('-')[0] : null));
const pricedPart = (c: Ctx, part: number) => { const k = c.nx?.parts?.[String(part)]; return !!k && c.rates.has(k); };

/** Every accessory across the live items, and the parts and drawer systems no item has yet (to add), with their makes. */
export async function accessoryList(store: Store): Promise<{ rows: Accessory[]; makes: { make: string; accessories: number }[] }> {
  const c = await context(store);
  const { live } = await store.liveItems();
  const rows = new Map<string, Accessory & { _cats: Map<string, number>; _part?: number }>();
  for (const it of live) {
    if (/^HLS-/.test(it.code)) continue;
    const v = it.version as VersionFull, m = modOf(v);
    const seen = new Set<string>();
    const touch = (key: string, base: () => Omit<Accessory, 'items' | 'in'> & { _part?: number }) => {
      if (seen.has(key)) return;
      seen.add(key);
      let r = rows.get(key);
      if (!r) { r = { ...base(), items: 0, in: [], _cats: new Map() }; rows.set(key, r); }
      r.items++;
      r._cats.set(it.category_code, (r._cats.get(it.category_code) ?? 0) + 1);
    };
    for (const k of [...(m?.kit ?? []), ...(m?.internals ?? []).flatMap((i) => i.kit ?? [])]) {
      const mm = k.code ? c.byCode.get(k.code) : c.byHid.get(Number(k.part));
      touch(partKey(k), () => ({ key: partKey(k), kind: 'part', name: mm?.data.name ?? k.name, make: makeOf(mm, k.code), category: (mm?.data as { category?: string } | undefined)?.category ?? null, priced: pricedPart(c, k.part), _part: k.part }));
    }
    for (const d of m?.drawers ?? []) {
      const a = c.nx?.accessories?.[String(d)];
      touch(`drawer:${d}`, () => ({ key: `drawer:${d}`, kind: 'drawer', name: a?.name ?? `Drawer system ${d}`, make: mk(a?.make), category: 'drawer system', priced: !!a }));
    }
    for (const h of v.hardware ?? []) {
      touch(fittingKey(h), () => ({ key: fittingKey(h), kind: 'fitting', name: `${cap(h.component)}, ${h.hardware_code}${h.model ? ` ${h.model}` : ''}${h.part_no ? ` ${h.part_no}` : ''}`, make: mk(h.hardware_code), category: h.component,
        priced: /hinge/i.test(h.component) ? !!(h.part_no && c.nx?.models?.[`${h.hardware_code}|${h.part_no}`]) : true }));
    }
  }
  // what no item has yet, so it can be added: live hardware parts, and the drawer systems Nucleus's layer prices
  for (const m of c.hw) {
    const d = m.data as { family?: string; make?: string; category?: string; nucleus?: { hid?: number } };
    if (m.state !== 'live' || d.family !== 'part' || rows.has(`part:${m.code}`)) continue;
    const hid = d.nucleus?.hid;
    rows.set(`part:${m.code}`, { key: `part:${m.code}`, kind: 'part', name: m.data.name, make: mk(d.make ?? m.code.split('-')[0]), category: d.category ?? null, priced: hid != null && pricedPart(c, hid), items: 0, in: [], _cats: new Map(), _part: hid });
  }
  for (const [id, a] of Object.entries(c.nx?.accessories ?? {})) if (!rows.has(`drawer:${id}`)) rows.set(`drawer:${id}`, { key: `drawer:${id}`, kind: 'drawer', name: a.name, make: mk(a.make), category: 'drawer system', priced: true, items: 0, in: [], _cats: new Map() });
  const out = [...rows.values()].map(({ _cats, _part: _p, ...r }) => ({ ...r, in: [..._cats].sort((a, b) => b[1] - a[1]).map(([category, items]) => ({ category, items })) }))
    .sort((a, b) => b.items - a.items || a.name.localeCompare(b.name));
  const makes = new Map<string, number>();
  for (const r of out) if (r.make) makes.set(r.make, (makes.get(r.make) ?? 0) + 1);
  return { rows: out, makes: [...makes].sort((a, b) => b[1] - a[1]).map(([make, accessories]) => ({ make, accessories })) };
}

/** The live items that have an accessory (or offer a drawer system), with how many of it. */
export async function itemsWith(store: Store, key: string): Promise<{ sku_id: string; code: string; name: string; category: string; qty: number }[]> {
  const { live } = await store.liveItems();
  const out: { sku_id: string; code: string; name: string; category: string; qty: number }[] = [];
  for (const it of live) {
    if (/^HLS-/.test(it.code)) continue;
    const a = accessoriesOf(it).find((x) => x.key === key);
    if (a) out.push({ sku_id: it.sku_id, code: it.code, name: it.name, category: it.category_code, qty: a.qty });
  }
  return out;
}

/** An accessory's key read: the part, drawer system or hardware line it is; an unknown one is an error. */
export async function resolveKey(store: Store, key: string, c?: Ctx, o: { /** it goes on an item (added, or a replacement): a part needs its Nucleus part */ on?: boolean } = {}): Promise<Resolved> {
  c ??= await context(store);
  const [kind, rest] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  if (kind === 'part') {
    const hid = /^hid-(\d+)$/.exec(rest);
    if (hid) return { kind: 'part', key, name: `Nucleus part ${hid[1]}`, part: Number(hid[1]), code: null };
    const m = c.byCode.get(rest);
    const n = (m?.data as { nucleus?: { hid?: number } } | undefined)?.nucleus?.hid;
    // one taken off is known by its key alone; one put on needs its master and the Nucleus part that prices it
    if (!o.on) return { kind: 'part', key, name: m?.data.name ?? rest, part: n != null ? Number(n) : NaN, code: rest };
    if (!m || n == null) throw new Error(`no hardware part ${rest}${m ? ': it has no Nucleus part to price it by' : ''}`);
    if (m.state !== 'live') throw new Error(`hardware part ${rest} is ${m.state}`);
    return { kind: 'part', key, name: m.data.name, part: Number(n), code: m.code };
  }
  if (kind === 'drawer') {
    const id = Number(rest), a = c.nx?.accessories?.[rest];
    if (!Number.isInteger(id)) throw new Error(`a drawer system is Nucleus's accessory id, not ${rest}`);
    return { kind: 'drawer', key, name: a?.name ?? `Drawer system ${id}`, id };
  }
  if (kind === 'fitting') {
    const [component, make, part_no] = rest.split('|');
    if (!component || !make) throw new Error(`a fitting is component|make|part no, not ${rest}`);
    if (o.on && !c.byCode.has(make) && !c.hw.some((m) => (m.data as { make?: string }).make === make)) throw new Error(`no hardware make ${make}`);
    const fit = c.hw.find((m) => (m.data as { make?: string }).make === make && part_no && m.code.endsWith(`-${part_no.toLowerCase()}`));
    return { kind: 'fitting', key, name: `${cap(component)}, ${make}${part_no ? ` ${part_no}` : ''}`, line: { component, hardware_code: make, part_no: part_no || null, model: (fit?.data as { model?: string } | undefined)?.model ?? null } };
  }
  throw new Error(`an accessory is part:, drawer: or fitting:, not ${key}`);
}

/** An accessories edit's keys read once, for every item it goes on: a replacement of the same kind as what it replaces. */
export async function resolveEdit(store: Store, e: AccessoriesEdit): Promise<ResolvedEdit> {
  const c = await context(store);
  const r = (k: string, on = false) => resolveKey(store, k, c, { on });
  const out: ResolvedEdit = { remove: [], add: [], replace: [] };
  for (const k of e.remove ?? []) out.remove.push(await r(k));
  for (const a of e.add ?? []) { const to = await r(a.key, true); if (to.kind === 'fitting' && !to.line.part_no) throw new Error('a fitting added needs its part number'); out.add.push({ to, qty: a.qty != null ? Number(a.qty) : 1 }); }
  for (const x of e.replace ?? []) {
    const from = await r(x.from), to = await r(x.to, true);
    if (from.kind !== to.kind) throw new Error(`${from.name} is replaced by another ${from.kind}, not a ${to.kind}`);
    if (from.key === to.key) throw new Error(`${from.name} is replaced by another one`);
    out.replace.push({ from, to });
  }
  if (!out.remove.length && !out.add.length && !out.replace.length) throw new Error('say which accessory to remove, add or replace');
  return out;
}

/** The edit on one version: what it doesn't have is passed over (lenient, over many items) or an error. */
export function applyAccessories(v: VersionFull, e: ResolvedEdit, code: string, o: { lenient?: boolean } = {}) {
  const m = modOf(v);
  const needsModule = [...e.remove, ...e.add.map((x) => x.to), ...e.replace.map((x) => x.from)].some((x) => x.kind !== 'fitting');
  if (needsModule && !m && !o.lenient) throw new Error(`${code} is not a library module: it has no kit or drawer systems`);
  const kits = m ? [m.kit, ...(m.internals ?? []).map((i) => i.kit)].filter((k): k is Kit[] => Array.isArray(k)) : [];
  const same = (r: Resolved) => (k: Kit) => r.kind === 'part' && partKey(k) === r.key;
  for (const r of e.remove) {
    if (r.kind === 'part') for (const kit of kits) for (let i = kit.length - 1; i >= 0; i--) if (same(r)(kit[i])) kit.splice(i, 1);
    if (r.kind === 'drawer' && m?.drawers) m.drawers = m.drawers.filter((d) => d !== r.id);
    if (r.kind === 'fitting') v.hardware = (v.hardware ?? []).filter((h) => fittingKey(h) !== r.key);
  }
  for (const { from, to } of e.replace) {
    if (from.kind === 'part' && to.kind === 'part') for (const kit of kits) for (const k of kit) if (same(from)(k)) Object.assign(k, { part: to.part, code: to.code, name: to.name });
    if (from.kind === 'drawer' && to.kind === 'drawer' && m?.drawers?.includes(from.id)) m.drawers = [...new Set(m.drawers.map((d) => (d === from.id ? to.id : d)))];
    if (from.kind === 'fitting' && to.kind === 'fitting') v.hardware = (v.hardware ?? []).map((h) => (fittingKey(h) === from.key ? { ...h, ...to.line, qty_rule: h.qty_rule ?? null } : h));
  }
  for (const { to, qty } of e.add) {
    if (to.kind === 'part' && m) {
      const kit = (m.kit ??= []), had = kit.find(same(to));
      if (had) had.qty = qty; else kit.push({ part: to.part, code: to.code, name: to.name, qty, from: 'construction' });
    }
    if (to.kind === 'drawer' && m && !(m.drawers ?? []).includes(to.id)) m.drawers = [...(m.drawers ?? []), to.id];
    if (to.kind === 'fitting' && !(v.hardware ?? []).some((h) => fittingKey(h) === to.key)) v.hardware = [...(v.hardware ?? []), to.line];
  }
}

/** An accessories edit in a few words, for a change set's title. */
export function accessoryWords(e: ResolvedEdit): string[] {
  return [
    ...e.remove.map((r) => `remove ${r.name}`),
    ...e.replace.map((x) => `${x.from.name} replaced by ${x.to.name}`),
    ...e.add.map((x) => `add ${x.to.name}${x.to.kind === 'part' ? ` x ${x.qty}` : ''}`),
  ];
}
