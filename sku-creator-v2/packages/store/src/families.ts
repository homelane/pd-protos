// One code per family (phase 6, "fold the duplicated modules and the -DC copies into families"). The Checker finds live
// items that build the same (the same generator, geometry, settings, finishes and hardware, and costed the same way)
// under different codes, and the DesignCafe copies of an item (-DC) whose own item is live: one family each. A person
// folds a twin, or a variant of the same Nucleus module (PD, 6 Nov 2026), into the family it joins: it is withdrawn from Latest, its code is kept as an alias of the family's (so
// a saved design that names it still finds it), and the fold can be undone like any change. Nothing is folded alone.
import { canonical, type Store, type StoredItem, type Who } from './store.ts';
import { notAgent } from './agents.ts';
import { withdrawItem } from './items.ts';
import { catalogue } from './check.ts';
import { configure } from '@v2/engine';

/** What makes two items the same family: everything but their code, name, ids and history. */
function buildOf(it: StoredItem) {
  const v = structuredClone(it.version) as unknown as Record<string, unknown> & { geometry?: { module?: Record<string, unknown> } | null; pricing?: Record<string, unknown> };
  if (v.geometry?.module) { delete v.geometry.module.code; delete v.geometry.module.name; delete v.geometry.module.id; }
  const pricing = { ...(v.pricing ?? {}) } as Record<string, unknown>;
  delete pricing.mrp;
  return canonical({ g: v.generator_key, geo: v.geometry, params: v.parameters, slots: v.slots, hw: v.hardware, w: v.width_mm, d: v.depth_mm, h: v.height_mm, pricing });
}

export interface TwinGroup { why: 'same build' | 'DesignCafe copy'; keep: string; fold: string[]; items: { sku_id: string; code: string; name: string; price: number | null }[] }

export async function findTwins(store: Store): Promise<TwinGroup[]> {
  const cat = await catalogue(store);
  const v = await store.version((await store.latestId())!);
  const priced = new Map<string, number | null>();
  for (const it of cat.live) { try { priced.set(it.sku_id, (await configure(it, {}, cat.ctx(v))).boq.price); } catch { priced.set(it.sku_id, null); } }
  const groups = new Map<string, StoredItem[]>();
  for (const it of cat.live) { const k = buildOf(it); groups.set(k, [...(groups.get(k) ?? []), it]); }
  const out: TwinGroup[] = [];
  const row = (it: StoredItem) => ({ sku_id: it.sku_id, code: it.code, name: it.name, price: priced.get(it.sku_id) ?? null });
  // the family keeps its plainest code: no width or copy suffix, then the shortest
  const plain = (a: StoredItem, b: StoredItem) => Number(/-DC$|-\d{3,4}(-|$)|-\d$/.test(a.code)) - Number(/-DC$|-\d{3,4}(-|$)|-\d$/.test(b.code)) || a.code.length - b.code.length || a.code.localeCompare(b.code);
  // a handed pair (LEFT and RIGHT, LHS and RHS) builds the same where the hand is in its code alone: not a twin
  const hand = (c: string) => c.replace(/(^|-)(LEFT|RIGHT|LHS|RHS|L|R)(?=-|$)/g, '$1H');
  for (const xs of groups.values()) {
    if (xs.length < 2) continue;
    const s = [...xs].sort(plain).filter((x, i, all) => i === 0 || !all.slice(0, i).some((y) => hand(y.code) === hand(x.code) && y.code !== x.code));
    if (s.length > 1) out.push({ why: 'same build', keep: s[0].code, fold: s.slice(1).map((x) => x.code), items: s.map(row) });
  }
  const byCode = new Map(cat.live.map((x) => [x.code, x]));
  for (const it of cat.live) {
    const base = it.code.replace(/-DC$/, '');
    if (base !== it.code && byCode.has(base) && !out.some((g) => g.fold.includes(it.code))) out.push({ why: 'DesignCafe copy', keep: base, fold: [it.code], items: [row(byCode.get(base)!), row(it)] });
  }
  return out.sort((a, b) => a.keep.localeCompare(b.keep));
}

export async function aliases(store: Store): Promise<Record<string, { into: string; at: string; by: string }>> { return (await store.get('aliases')) ?? {}; }

/** A twin folded into its family: withdrawn from Latest, its code an alias of the family's. A person's. */
export async function foldItem(store: Store, code: string, into: string, who: Who) {
  notAgent(who, 'fold an item');
  const live = await store.live();
  const a = live.find((l) => l.code === code), b = live.find((l) => l.code === into);
  if (!a || !b) throw new Error(`${!a ? code : into} is not live`);
  const items = await store.items();
  const ia = items.get(`${a.sku_id}|${a.version_id}`)!, ib = items.get(`${b.sku_id}|${b.version_id}`)!;
  // V2's variants of one Nucleus module fold into its family: the room or use it was made for becomes the product it is
  // placed as (PD, 6 Nov 2026)
  const nx = (x: StoredItem) => (x.version.generator_key === 'nucleus.module@1' ? (x.version.geometry as { module?: { id?: number } } | null)?.module?.id ?? null : null);
  const variant = nx(ia) != null && nx(ia) === nx(ib);
  if (buildOf(ia) !== buildOf(ib) && code.replace(/-DC$/, '') !== into && !variant) throw new Error(`${code} and ${into} do not build the same: only a twin, a DesignCafe copy or a variant of the same Nucleus module is folded`);
  await withdrawItem(store, a.sku_id, { by: who.by, reason: `folded into ${into}${who.reason ? `: ${who.reason}` : ''}` });
  const al = await aliases(store);
  al[code] = { into, at: store.now(), by: who.by };
  await store.put('aliases', al);
  await store.log(store.db, { who: who.by, action: 'item.fold', subject: code, after: { into }, reason: who.reason });
}

/** An alias taken back (the undo of a fold restores the item; its code is its own again). */
export async function dropAlias(store: Store, code: string) {
  const al = await aliases(store);
  if (al[code]) { delete al[code]; await store.put('aliases', al); }
}
