// Finishes offered by rule, in the store (5 Nov 2026; the rule itself is the engine's offers.ts). Rules are rows of the
// price version's 'offer' layer, keyed by rule id: they change in New, many at once when people bulk edit, and each row
// changed is a change of its own in Activity, undone as any is. What reaches consumers is each item's slots as the
// rules leave them, written into the snapshot when the version is published.
import { cleanOffer, configure, offeredSlots, reaches, type OfferLive, type OfferRule, type Offers } from '@v2/engine';
import { catalogue } from './check.ts';
import type { Store, StoredItem, Who } from './store.ts';

/** What a rule may offer now: live finishes, and live shades by their finish. */
export async function offerLive(store: Store): Promise<OfferLive> {
  const r = await store.db.query<{ kind: string; code: string; state: string; finish: string | null }>(
    `select m.kind, m.code, m.state, m.data->>'finish_code' as finish from master_current c join master_row m on m.id = c.row_id where m.kind in ('finish', 'shade')`);
  if (!r.rows.length) { const v = await store.vocab(); return { finishes: new Set(v.finishes.map((f) => f.code)), shades: new Map(v.shades.map((s) => [s.code, s.finish_code])) }; }
  return {
    finishes: new Set(r.rows.filter((x) => x.kind === 'finish' && x.state === 'live').map((x) => x.code)),
    shades: new Map(r.rows.filter((x) => x.kind === 'shade' && x.state === 'live' && x.finish).map((x) => [x.code, x.finish!])),
  };
}

/** An item with its slots as the rules leave them (itself when no rule reaches it). */
export function withOffers(it: StoredItem, offers: Offers | undefined, live: OfferLive): StoredItem {
  const o = offeredSlots(it, offers, live);
  return o.changed ? { ...it, version: { ...it.version, slots: o.slots } } : it;
}

/** The names a rule may use: every finish and shade not discontinued, every slot key a live item has. */
export async function offerKnown(store: Store) {
  const v = await store.vocab(), cat = await catalogue(store);
  const slots = new Map<string, { items: number; labels: Set<string>; substrates: Set<string> }>();
  for (const it of cat.live) for (const s of it.version.slots ?? []) {
    const x = slots.get(s.slot_key) ?? { items: 0, labels: new Set(), substrates: new Set() };
    x.items++; if (s.label) x.labels.add(s.label); if (s.substrate_code) x.substrates.add(s.substrate_code);
    slots.set(s.slot_key, x);
  }
  const cats = new Map<string, number>();
  for (const it of cat.live) { const top = it.category_code.split('.')[0]; cats.set(top, (cats.get(top) ?? 0) + 1); }
  return {
    finishes: new Set(v.finishes.map((f) => f.code)), shades: new Map(v.shades.map((s) => [s.code, s.finish_code])), slotKeys: new Set(slots.keys()),
    slots: [...slots].sort((a, b) => b[1].items - a[1].items).map(([key, x]) => ({ key, items: x.items, labels: [...x.labels].slice(0, 4), substrates: [...x.substrates] })),
    categories: [...cats].sort((a, b) => b[1] - a[1]).map(([key, items]) => ({ key, items })),
    finishList: v.finishes.map((f) => ({ code: f.code, name: f.name, shades: v.shades.filter((s) => s.finish_code === f.code).length })),
  };
}

export interface OfferChange { id: string; rule: unknown | null }
export interface OfferImpact {
  /** by rule: the items and slots it reaches, and the finishes it adds or takes away there */
  rules: Record<string, { items: number; slots: number; added: number; withheld: number; sample: string[] }>;
  /** what every item offers, against the rules before: items changed, finishes added and taken away */
  items: number; added: number; withheld: number;
  changed: { code: string; slot: string; added: string[]; withheld: string[] }[];
  /** a finish newly offered that the item can't be priced in: stops a publish */
  unpriced: { code: string; slot: string; finish: string; why: string; rule?: string; tier: 'must' | 'good' }[];
}

/** What a set of rules does over the catalogue, against another set (Latest's, or New's before a change): which items
 *  gain or lose which finishes, and whether each newly offered finish prices. */
export async function offerImpact(store: Store, after: Offers, before: Offers, o: { version?: string; price?: boolean; limit?: number } = {}): Promise<OfferImpact> {
  const cat = await catalogue(store), live = await offerLive(store);
  const v = await store.version(o.version ?? (await store.newId()) ?? (await store.latestId())!);
  const res: OfferImpact = { rules: {}, items: 0, added: 0, withheld: 0, changed: [], unpriced: [] };
  for (const id of Object.keys(after)) res.rules[id] = { items: 0, slots: 0, added: 0, withheld: 0, sample: [] };
  const firstShade = new Map<string, string>();
  for (const [s, f] of live.shades ?? []) if (!firstShade.has(f) && !/^store-/.test(s)) firstShade.set(f, s);
  for (const it of cat.live) {
    const a = offeredSlots(it, after, live), b = offeredSlots(it, before, live);
    for (const [id, r] of Object.entries(after)) {
      if (!r.on) continue;
      const hit = (it.version.slots ?? []).filter((s) => reaches(r, it, s));
      if (!hit.length) continue;
      const x = res.rules[id];
      x.items++; x.slots += hit.length;
      if (x.sample.length < 6) x.sample.push(it.code);
      for (const by of Object.values(a.by)) { x.added += by.added.filter((y) => y.rule === id).length; x.withheld += by.withheld.filter((y) => y.rule === id).length; }
    }
    let touched = false;
    for (const s of a.slots) {
      const was = new Set((b.slots.find((y) => y.slot_key === s.slot_key)?.options ?? []).map((y) => y.finish_code));
      const now = new Set(s.options.map((y) => y.finish_code));
      const added = [...now].filter((f) => !was.has(f)), withheld = [...was].filter((f) => !now.has(f));
      if (!added.length && !withheld.length) continue;
      touched = true; res.added += added.length; res.withheld += withheld.length;
      if (res.changed.length < (o.limit ?? 400)) res.changed.push({ code: it.code, slot: s.slot_key, added, withheld });
      if (o.price === false) continue;
      // each finish newly offered, priced at the item's own size in a shade of it: no price, a rate missing or a gap
      // the item does not have in its own finish is a finish it can't be sold in
      const ruleOf = (f: string) => a.by[s.slot_key]?.added.find((y) => y.finish === f)?.rule;
      const tierOf = (f: string): 'must' | 'good' => { const r = ruleOf(f); return r && after[r]?.tier === 'good' ? 'good' : 'must'; };
      const base = added.length ? await configure(it, {}, cat.ctx(v)).catch(() => null) : null;
      for (const f of added) {
        const shade = s.options.find((y) => y.finish_code === f && y.shade_code)?.shade_code ?? firstShade.get(f);
        if (!shade) { res.unpriced.push({ code: it.code, slot: s.slot_key, finish: f, why: 'no live shade of it', rule: ruleOf(f), tier: tierOf(f) }); continue; }
        try {
          const c = await configure({ ...it, version: { ...it.version, slots: a.slots } }, { picks: { [s.slot_key]: shade } }, cat.ctx(v));
          const gap = c.gaps.find((g) => !(base?.gaps ?? []).includes(g));
          if (c.boq.price == null || c.boq.missing.length || gap) res.unpriced.push({ code: it.code, slot: s.slot_key, finish: f, why: c.boq.missing.join(', ') || c.missing || gap || 'no price', rule: ruleOf(f), tier: tierOf(f) });
        } catch (e) { res.unpriced.push({ code: it.code, slot: s.slot_key, finish: f, why: (e as Error).message, rule: ruleOf(f), tier: tierOf(f) }); }
      }
    }
    if (touched) res.items++;
  }
  return res;
}

/** Rules changed in New, many at once: each added, changed or taken out (null) is a row of its own, so each is undone on
 *  its own. Nothing is written unless every rule in the set is whole. */
export async function saveOffers(store: Store, version: string, changes: OfferChange[], who: Who & { source: string }) {
  if (!changes.length) throw new Error('nothing to change');
  const known = await offerKnown(store);
  const held = (await store.version(version)).policy.offers ?? {};
  const clean = changes.map((c) => {
    const id = String(c.id ?? '').trim();
    if (!/^[a-z0-9][a-z0-9-]{0,59}$/.test(id)) throw new Error(`a rule's id is lower case letters, digits and dashes: ${id || '(none)'}`);
    return { id, rule: c.rule == null ? null : cleanOffer(c.rule, { finishes: known.finishes, shades: known.shades, slots: known.slotKeys }) };
  });
  const ids = clean.map((c) => c.id);
  if (new Set(ids).size !== ids.length) throw new Error('a rule is changed twice in one go');
  const real = clean.filter((c) => JSON.stringify(c.rule) !== JSON.stringify(held[c.id] ?? null));
  if (!real.length) throw new Error('nothing changed');
  for (const c of real) {
    if (c.rule) await store.setPolicy(version, 'offer', c.id, c.rule, who);
    else if (held[c.id]) await store.pointPolicy(version, 'offer', c.id, null, who);
  }
  return { version, changed: real.map((c) => c.id) };
}

/** Rules drafted from what items offer today, one per kind of slot: the finishes most of its items list. Drafts only, for
 *  a person to pick from; each says what it would add where an item does not list a finish yet. */
export async function suggestOffers(store: Store): Promise<{ id: string; rule: OfferRule; why: string }[]> {
  const cat = await catalogue(store), live = await offerLive(store);
  const by = new Map<string, { n: number; fin: Map<string, number>; cats: Set<string> }>();
  for (const it of cat.live) for (const s of it.version.slots ?? []) {
    const x = by.get(s.slot_key) ?? { n: 0, fin: new Map(), cats: new Set() };
    x.n++; x.cats.add(it.category_code.split('.')[0]);
    for (const f of new Set(s.options.filter((o) => !o.shade_code).map((o) => o.finish_code))) x.fin.set(f, (x.fin.get(f) ?? 0) + 1);
    by.set(s.slot_key, x);
  }
  const out: { id: string; rule: OfferRule; why: string }[] = [];
  for (const [slot, x] of [...by].sort((a, b) => b[1].n - a[1].n)) {
    if (x.n < 3) continue;
    const most = [...x.fin].filter(([f, n]) => n >= x.n * 0.6 && (!live.finishes || live.finishes.has(f))).sort((a, b) => b[1] - a[1]);
    if (!most.length) continue;
    const label = slot.replace(/_/g, ' ');
    out.push({
      id: `${slot.replace(/_/g, '-')}-standard`,
      rule: { name: `Every ${label} offers ${most.map(([f]) => f).join(', ')}`, on: true, action: 'offer', finishes: most.map(([f]) => f).sort(), where: { slots: [slot] } },
      why: `${x.n} live items have a ${label}; ${most.map(([f, n]) => `${n} list ${f}`).join(', ')}`,
    });
  }
  return out;
}
