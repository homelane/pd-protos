// The first price version, from a v1 rate card: its rates as cost rows, its pricing as policy rows, each live item's own
// costs (its buying price, its cost inputs) as cost rows too, and the items published from it.
import { configure, skeletonCard, versionFromCard, type Vocab } from '@v2/engine';
import type { RateCard, VersionFull } from '@v2/geometry';
import { checkVersion, ownOf } from './check.ts';
import { publishVersion } from './publish.ts';
import type { Layer, Store, Who } from './store.ts';

export interface SeedItem { sku_id: string; version_id: string; code: string; name: string; category_code: string; version: VersionFull; live: boolean }

/** A card's pricing as policy rows, with the layers v1 has no place for: one customer channel and every brand at 1. */
export function policyFromCard(card: RateCard): { layer: Layer; key: string; value: unknown; source: string }[] {
  const v = versionFromCard(card);
  const src = `${card.id}: pricing`;
  return [
    { layer: 'general', key: 'gst_pct', value: card.gst_pct, source: `${card.id}: gst_pct` },
    { layer: 'general', key: 'round_to', value: 10, source: "v1's price rule: list prices to the nearest ₹10" },
    ...Object.entries(v.policy.classes).map(([k, p]) => ({ layer: 'class' as Layer, key: k, value: p, source: `${src}.classes.${k} (${p.decided ?? 'undated'})` })),
    { layer: 'channel', key: 'customer', value: 1, source: 'the customer channel only, until PD decides the others (dealer, B2B)' },
    { layer: 'brand', key: 'homelane', value: 1, source: 'one canvas for every brand, only the logo changes (PD, 26 Oct 2026)' },
    { layer: 'brand', key: 'designcafe', value: 1, source: 'one canvas for every brand, only the logo changes (PD, 26 Oct 2026)' },
    ...(card.pricing.offer ? [{ layer: 'order' as Layer, key: 'offer', value: card.pricing.offer, source: `${src}.offer (${card.pricing.offer.decided})` }] : []),
    ...(card.pricing.design_fee ? [{ layer: 'order' as Layer, key: 'design_fee', value: card.pricing.design_fee, source: `${src}.design_fee (${card.pricing.design_fee.decided})` }] : []),
  ];
}

/** Seed an empty store: card shape, vocabulary, items, the first version (made, checked and published) and the items
 *  published from it. Returns the check and what could not be kept as one row per key. */
export async function seedFromCard(store: Store, o: { card: RateCard; vocab: Vocab; items: SeedItem[]; id: string; reason: string; source: string }, who: Who) {
  if (await store.latestId()) throw new Error('the store already has a Latest: seed only an empty store');
  await store.put('card_shape', skeletonCard(o.card));
  await store.put('vocab', o.vocab);
  await store.put('card_source', { id: o.card.id, title: o.card.title, seeded: store.now() });
  for (const it of o.items) await store.putItem(it, o.source);
  const v = versionFromCard(o.card, { id: o.id });
  await store.createVersion({ id: o.id, reason: o.reason, rates: v.rates, policy: policyFromCard(o.card) }, who);

  // each live item's own cost rows, once per key: a live item's own beat a preset part's older version
  const byId = new Map(o.items.map((x) => [`${x.sku_id}|${x.version_id}`, x]));
  const ctx = { version: v, card: o.card, vocab: o.vocab, resolve: async (s: string, vid: string) => byId.get(`${s}|${vid}`) ?? null };
  const live = o.items.filter((x) => x.live).sort((a, b) => Number(a.version.generator_key === 'preset') - Number(b.version.generator_key === 'preset'));
  const own = new Map<string, (typeof v.rates)[number]>();
  const conflicts: { key: string; kept: number; other: number }[] = [];
  for (const it of live) {
    const c = await configure(it, {}, ctx);
    for (const r of ownOf(c)) {
      const had = own.get(r.key);
      if (!had) own.set(r.key, { ...r, source: `${r.source} (${it.code}, v1 version ${it.version.version_no ?? '?'})` });
      else if (had.value !== r.value || had.unit !== r.unit) conflicts.push({ key: r.key, kept: had.value, other: r.value });
    }
  }
  await store.addItemCosts(o.id, [...own.values()], { ...who, reason: 'each live item\'s own costs, as rows of the version' });
  await store.publishItems(live.map((x) => ({ sku_id: x.sku_id, version_id: x.version_id, code: x.code })), o.id, { ...who, reason: 'imported live' });
  const check = await checkVersion(store, o.id);
  if (!check.ok) return { check, conflicts, published: false };
  await publishVersion(store, o.id, { ...who, reason: o.reason });
  return { check, conflicts, published: true, own_rows: own.size };
}
