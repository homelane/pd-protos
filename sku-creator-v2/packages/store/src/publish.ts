// Publishing a price version (docs/v2-architecture.md, "Price version publish"): only New, only with a passing check
// of its rows as they are now. Latest becomes Old, New becomes Latest, and one snapshot is written for consumers:
// selling rates for every city, channel and brand, the order's terms and each class's discount band, the card's shape
// and every live item without its costs. No cost and no margin is in it. It is content-addressed and kept.
import crypto from 'node:crypto';
import { configure, diffSnapshots, sellingRates, withoutCosts, type ItemRef, type RateRow, type Snapshot, type SnapshotDiff, type SellingRates, type Vocab } from '@v2/engine';
import type { VersionFull } from '@v2/geometry';
import { catalogue, lastCheck, ownOf, usesOf } from './check.ts';
import { offerLive, withOffers } from './offers.ts';
import { notAgent } from './agents.ts';
import { canonical, sha256, type Store, type StoredItem, type Who } from './store.ts';
import type { Tx } from './db.ts';

const KEEP = ['id', 'sku_id', 'version_no', 'generator_key', 'mount', 'geometry', 'parameters', 'slots', 'hardware', 'pricing_model', 'pricing'] as const;
// an item closed to new designs says so, and why (a consumer offers it to no new design)
const slim = (v: VersionFull) => ({ ...Object.fromEntries(KEEP.map((k) => [k, (withoutCosts(v) as unknown as Record<string, unknown>)[k]])), ...(v.closed ? { closed: v.closed } : {}) }) as unknown as VersionFull;
export const sellKey = (city = '*', channel = 'customer', brand = 'homelane') => `${city}|${channel}|${brand}`;

/** What each item puts into a snapshot (its entry, the entry's hash, the rates it uses and its own rows), kept for the
 *  next snapshot while the card's shape, the vocabulary and the finish rules are the same: an item's version never
 *  changes, so a publish works out only what it moves (7 Nov 2026: every live item configured again for each item
 *  published, 32,600 of them). */
interface Held { from: StoredItem; entry?: ItemRef; hash?: string; uses?: { key: string; class: string }[]; own?: RateRow[] }
const HELD = new WeakMap<Store, { ctx: string; by: Map<string, Held> }>();
// every card rate in every class, by the version's rows (read once per version)
const CARD_USES = new WeakMap<RateRow[], Map<string, { key: string; class: string }[]>>();
const cardUses = (rates: RateRow[], classes: string[]) => {
  let by = CARD_USES.get(rates);
  if (!by) CARD_USES.set(rates, (by = new Map()));
  const k = classes.join('|');
  let out = by.get(k);
  if (!out) { out = []; for (const r of rates) if (!r.key.startsWith('item.')) for (const c of classes) out.push({ key: r.key, class: c }); by.set(k, out); }
  return out;
};

/** The snapshot of a version: what every consumer prices from. */
export async function makeSnapshot(store: Store, id: string, overlay: { live?: StoredItem[]; drop?: string[]; vocab?: Vocab } = {}): Promise<Snapshot> {
  const v = await store.version(id);
  const cat = await catalogue(store, overlay);
  const card = await store.cardShape(), vocab = overlay.vocab ?? await store.vocab();
  // each item as the version's finish rules leave it: what consumers offer is what the rules say (none: its own list)
  const live = v.policy.offers ? await offerLive(store) : null;
  const ctx = sha256({ card, vocab, offers: v.policy.offers ?? null, live: live && { finishes: [...(live.finishes ?? [])].sort(), shades: [...(live.shades ?? [])].sort((a, b) => (a[0] < b[0] ? -1 : 1)) } });
  let held = HELD.get(store);
  if (!held || held.ctx !== ctx) HELD.set(store, (held = { ctx, by: new Map() }));
  const used = new Map<string, Held>();
  const heldOf = (key: string, x: StoredItem) => { let h = held!.by.get(key); if (!h || h.from !== x) h = { from: x }; used.set(key, h); return h; };
  // selling rates must cover every setting, not only the defaults: every card rate in every class, and each item's own
  // rows in the classes it uses them in
  const classes = Object.keys(v.policy.classes);
  const uses = new Map<string, { key: string; class: string }>();
  for (const u of cardUses(v.rates, classes)) uses.set(`${u.key}|${u.class}`, u);
  const own: RateRow[] = [];
  for (const it of cat.live) {
    const h = heldOf(`${it.sku_id}|${it.version_id}`, it);
    if (!h.uses) {
      const c = await configure(it, {}, cat.ctx());
      h.uses = [...usesOf(c).values()].filter((u) => u.key.startsWith('item.'));
      h.own = ownOf(c);
    }
    for (const u of h.uses) uses.set(`${u.key}|${u.class}`, u);
    for (const r of h.own!) own.push(r);
  }
  const selling: Record<string, SellingRates> = {};
  for (const city of v.cities ?? ['*']) for (const channel of Object.keys(v.policy.channels)) for (const brand of Object.keys(v.policy.brands ?? { homelane: 1 })) {
    selling[sellKey(city, channel, brand)] = sellingRates(v, [...uses.values()], { city, channel, ...(v.policy.brands ? { brand } : {}), extra: own });
  }
  // every item version a live item reaches (a preset's parts too), without its costs
  const items: Snapshot['items'] = {};
  const add = (key: string) => {
    if (items[key]) return;
    const x0 = cat.items.get(key);
    if (!x0) return;
    const h = heldOf(key, x0);
    if (!h.entry) { const x = live ? withOffers(x0, v.policy.offers, live) : x0; h.entry = { code: x.code, name: x.name, category_code: x.category_code, version: slim(x.version) }; }
    items[key] = h.entry;
    for (const c of ((h.entry.version.geometry as { preset?: { components?: { sku_id: string; version_id: string }[] } } | null)?.preset?.components ?? [])) add(`${c.sku_id}|${c.version_id}`);
  };
  for (const it of cat.live) add(`${it.sku_id}|${it.version_id}`);
  // what this snapshot holds is what the next one starts from
  held.by = used;
  const body = {
    version: v.id, engine: v.engine, card, vocab,
    gst_pct: v.policy.gst_pct,
    discounts: Object.fromEntries(Object.entries(v.policy.classes).map(([c, p]) => [c, 'discount' in p ? p.discount : null])),
    order: v.policy.order ?? {},
    ...(v.policy.lists ? { lists: v.policy.lists } : {}),
    items, selling,
  };
  return { id: snapshotId(body, (k, e) => { const h = used.get(k); return h?.entry === e ? (h.hash ??= sha256(e)) : sha256(e); }), ...body };
}

/** A snapshot's content address: one hash over its parts, each item by its entry's hash and each selling rate in key
 *  order, so the same content always has the same id and a publish hashes again only what it moved (7 Nov 2026: the
 *  whole snapshot made canonical and hashed for each publish was 1.4 s at 32,600 items). */
export function snapshotId(body: Omit<Snapshot, 'id'>, entryHash: (key: string, entry: ItemRef) => string = (_k, e) => sha256(e)): string {
  const { items, selling, ...head } = body;
  const h = crypto.createHash('sha256');
  let buf = `v2 snapshot 2\n${canonical(head)}\n`;
  const put = (x: string) => { buf += x; if (buf.length > 1 << 20) { h.update(buf); buf = ''; } };
  for (const k of Object.keys(items).sort()) put(`${k}\t${entryHash(k, items[k])}\n`);
  for (const sk of Object.keys(selling).sort()) {
    const { rates, ...meta } = selling[sk];
    put(`selling ${sk}\t${canonical(meta)}\n`);
    for (const k of Object.keys(rates).sort()) {
      const r = rates[k] as Record<string, unknown>, keys = Object.keys(r);
      put(`${k}\t${keys.length === 2 && 'sell' in r && 'unit' in r && typeof r.sell === 'number' && typeof r.unit === 'string' ? `${r.unit}\t${r.sell}` : canonical(r)}\n`);
    }
  }
  h.update(buf);
  return `sha256:${h.digest('hex')}`;
}

// a snapshot kept as its difference from the one before it, at most this many steps from a whole one
const CHAIN = 40;
/** A snapshot written into the store (unless it is there): whole, or as its difference from the snapshot it was made
 *  from when that is near a whole one and the difference is small (7 Nov 2026: 174 whole snapshots were 2.2 GB). Every
 *  snapshot stays readable whole (snapshotOf), so a saved line priced again on its own comes to what it saved. */
export async function putSnapshot(store: Store, tx: Tx, snap: Snapshot, version: string, from?: { id: string; diff: SnapshotDiff }) {
  if ((await tx.query(`select 1 from snapshot where id = $1`, [snap.id])).rows.length) return;
  let base: string | null = null, depth = 0;
  if (from && from.diff.to === snap.id && Object.keys(from.diff.items.add).length + from.diff.items.remove.length < Object.keys(snap.items).length / 2) {
    const b = (await tx.query<{ depth: number }>(`select depth from snapshot where id = $1`, [from.id])).rows[0];
    if (b && b.depth + 1 < CHAIN) { base = from.id; depth = b.depth + 1; }
  }
  const text = base ? JSON.stringify(from!.diff) : JSON.stringify(snap);
  await tx.query(`insert into snapshot (id, version_id, data, bytes, at, base, depth) values ($1,$2,$3::jsonb,$4,$5,$6,$7) on conflict (id) do nothing`,
    [snap.id, version, text, Buffer.byteLength(text), store.now(), base, depth]);
}

/** Nothing differs: no item, no selling rate and no vocabulary. */
export const noDiff = (d: SnapshotDiff) => !Object.keys(d.items.add).length && !d.items.remove.length && !d.vocab && Object.values(d.selling).every((x) => !Object.keys(x.set).length && !x.remove.length);

export async function publishVersion(store: Store, id: string, who: Who & { reason: string; note?: string }) {
  notAgent(who, 'publish a price version');
  const rec = await store.record(id);
  if (rec.state !== 'new') throw new Error(`${id} is ${rec.state}: only New is published (there is no overwriting Latest)`);
  const check = await lastCheck(store, id);
  if (!check) throw new Error(`${id} has not been checked`);
  if (check.content !== (await store.content(id))) throw new Error(`${id} changed after its check: check it again`);
  if (!check.ok) throw new Error(`${id} fails its check: ${check.lost_price.length} items lose their price, ${check.selling_differs.length} selling prices differ${check.rules_newly_broken?.length ? `, ${check.rules_newly_broken.length} items break a must-have rule` : ''}`);
  const snap = await makeSnapshot(store, id);
  const latest = await store.latestId();
  const rows = rec.parent ? await rowsDiff(store, rec.parent, id) : null;
  await store.db.transaction(async (tx) => {
    await putSnapshot(store, tx, snap, id);
    if (latest) await tx.query(`update price_version set state = 'old' where id = $1`, [latest]);
    await tx.query(`update price_version set state = 'latest', published_by = $2, published_at = $3, publish_note = $4, snapshot = $5 where id = $1`, [id, who.by, store.now(), who.note ?? who.reason, snap.id]);
    await store.log(tx, { who: who.by, action: 'version.publish', version: id, subject: id, before: { latest }, after: { snapshot: snap.id, changed: check.summary.changed, median_pct: check.summary.median_pct, rows }, reason: who.reason, evidence: who.evidence, undoes: who.undoes });
    // consumers fetch a new version's snapshot whole; what a saved line was priced on stays readable
    await tx.query(`insert into outbox (at, kind, payload) values ($1, 'version.published', $2::jsonb)`, [store.now(), JSON.stringify({ version: id, previous: latest, snapshot: snap.id, changed: check.summary.changed })]);
  });
  rememberSnapshot(store, snap);
  return { snapshot: snap, check };
}

/** Latest's snapshot made again as the store now stands (after an import of masters, say), written when it differs,
 *  with the difference on the feed. Nothing in Latest's rows changes. */
export async function refreshLatest(store: Store, who: Who & { reason: string }) {
  const latest = await store.latestId();
  if (!latest) return null;
  const rec = await store.record(latest);
  const before = await snapshotOf(store, rec.snapshot!);
  const after = await makeSnapshot(store, latest);
  if (after.id === before.id) return { snapshot: after.id, changed: false };
  const diff = diffSnapshots(before, after);
  // the same content under an id made the way before 7 Nov 2026
  if (noDiff(diff)) return { snapshot: before.id, changed: false };
  await store.db.transaction(async (tx) => {
    await putSnapshot(store, tx, after, latest, { id: before.id, diff });
    await tx.query(`update price_version set snapshot = $2 where id = $1`, [latest, after.id]);
    await tx.query(`insert into outbox (at, kind, payload) values ($1, 'snapshot.refreshed', $2::jsonb)`, [store.now(), JSON.stringify({ price_version: latest, snapshot: after.id, diff, why: who.reason })]);
    await store.log(tx, { who: who.by, action: 'snapshot.refresh', version: latest, subject: latest, before: { snapshot: before.id }, after: { snapshot: after.id, vocab: !!diff.vocab, items: Object.keys(diff.items.add).length + diff.items.remove.length }, reason: who.reason });
  });
  rememberSnapshot(store, after);
  return { snapshot: after.id, changed: true, diff: { vocab: !!diff.vocab, items: Object.keys(diff.items.add).length, removed: diff.items.remove.length, selling: Object.values(diff.selling).reduce((n, x) => n + Object.keys(x.set).length + x.remove.length, 0) } };
}

/** Which rows one version holds that another does not, by key: what a publish changed, so it can be undone. */
export async function rowsDiff(store: Store, from: string, to: string) {
  const [a, b, pa, pb] = await Promise.all([store.costRows(from), store.costRows(to), store.policyRows(from), store.policyRows(to)]);
  const idx = <T extends { id: number }>(xs: T[], k: (x: T) => string) => new Map(xs.map((x) => [k(x), x.id]));
  const ca = idx(a, (r) => `${r.key}|${r.city}`), cb = idx(b, (r) => `${r.key}|${r.city}`);
  const qa = idx(pa, (r) => `${r.layer}|${r.key}`), qb = idx(pb, (r) => `${r.layer}|${r.key}`);
  const rates = [...new Set([...ca.keys(), ...cb.keys()])].filter((k) => ca.get(k) !== cb.get(k))
    .map((k) => { const [key, city] = k.split('|'); return { key, city, before: ca.get(k) ?? null, after: cb.get(k) ?? null }; });
  const policy = [...new Set([...qa.keys(), ...qb.keys()])].filter((k) => qa.get(k) !== qb.get(k))
    .map((k) => { const [layer, ...rest] = k.split('|'); return { layer, key: rest.join('|'), before: qa.get(k) ?? null, after: qb.get(k) ?? null }; });
  return { rates, policy };
}

// the snapshots read or made last, whole: Latest's is read for every item published
const SEEN = new WeakMap<Store, Map<string, Snapshot>>();
/** The snapshots kept in memory let go of: what is read next comes from the store (a test, a tool). */
export const forgetSnapshots = (store: Store) => { SEEN.delete(store); };
export function rememberSnapshot(store: Store, snap: Snapshot) {
  let m = SEEN.get(store);
  if (!m) SEEN.set(store, (m = new Map()));
  m.delete(snap.id); m.set(snap.id, snap);
  while (m.size > 2) m.delete(m.keys().next().value!);
}

/** A snapshot whole, as consumers are sent it: read whole, or made again from the nearest whole one before it and the
 *  differences since. Treat it as read only: it is kept for the next read. */
export async function snapshotOf(store: Store, snapId: string): Promise<Snapshot> {
  const kept = SEEN.get(store);
  const chain: SnapshotDiff[] = [];
  let at = snapId, base: Snapshot;
  for (;;) {
    const k = kept?.get(at);
    if (k) { base = k; break; }
    const r = (await store.db.query<{ base: string | null; data: Snapshot | SnapshotDiff }>(`select base, data from snapshot where id = $1`, [at])).rows[0];
    if (!r) throw new Error(`no snapshot ${at}`);
    if (!r.base) { base = r.data as Snapshot; break; }
    chain.push(r.data as SnapshotDiff); at = r.base;
  }
  const snap = chain.length ? replay(base, chain.reverse()) : base;
  rememberSnapshot(store, snap);
  return snap;
}

/** A whole snapshot with differences applied in turn, on a copy. */
function replay(base: Snapshot, diffs: SnapshotDiff[]): Snapshot {
  const items = { ...base.items };
  const selling: Snapshot['selling'] = Object.fromEntries(Object.entries(base.selling).map(([k, s]) => [k, { ...s, rates: { ...s.rates } }]));
  let id = base.id, vocab = base.vocab;
  for (const d of diffs) {
    if (d.from !== id) throw new Error(`snapshot ${d.to} is kept as a difference from ${d.from}, not from ${id}`);
    Object.assign(items, d.items.add);
    for (const k of d.items.remove) delete items[k];
    for (const [sk, x] of Object.entries(d.selling)) {
      const s = selling[sk];
      if (!s) throw new Error(`snapshot ${d.to} prices ${sk}, which ${id} does not`);
      Object.assign(s.rates, x.set);
      for (const k of x.remove) delete s.rates[k];
    }
    if (d.vocab) vocab = d.vocab;
    id = d.to;
  }
  return { ...base, id, items, selling, vocab };
}
