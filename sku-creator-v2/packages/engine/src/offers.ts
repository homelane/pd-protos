// Finishes offered by rule (PD, 5 Nov 2026: "finishes offered by rule ... each one configurable ... configuration
// that's kept ... bulk edit as and when required ... applies universally"). A rule says which finishes the slots of
// which items offer, or withhold, and reaches every item it matches, including items published after it. Rules are rows
// in the price version (layer 'offer'): changed in New, checked over the whole catalogue, published like a cost. An
// item's own list stays its base: a rule adds to it or takes from it, and never makes a new item version.
import type { MaterialSlot, SlotOption } from '@v2/geometry';

export interface OfferRule {
  name: string;
  on: boolean;
  /** offer: the finishes join every slot the rule reaches; withhold: they leave it (an item's own and other rules') */
  action: 'offer' | 'withhold';
  /** must (the default): a finish it adds that can't be priced stops the publish; good: the same is only a warning */
  tier?: 'must' | 'good';
  finishes: string[];
  /** only these shades of those finishes; none: every shade of each finish */
  shades?: string[];
  where: {
    /** category prefixes (kitchen, furniture.beds); none: every category */
    categories?: string[];
    /** slot keys (shutter, carcass, body...); none: every slot */
    slots?: string[];
    /** the board under the slot (hdhmr, bwr-plywood); none: any */
    substrates?: string[];
    /** these items only, by code; none: every item the rest reaches */
    items?: string[];
    /** never these items, by code */
    except?: string[];
  };
  note?: string;
}
export type Offers = Record<string, OfferRule>;

/** What is live to offer: finishes, and each live shade's finish. A closed or discontinued one is never offered by a rule. */
export interface OfferLive { finishes?: Set<string>; shades?: Map<string, string> }

const inCats = (cats: string[] | undefined, c: string) => !cats?.length || cats.some((x) => c === x || c.startsWith(`${x}.`));

/** Whether a rule reaches an item's slot. */
export function reaches(r: OfferRule, item: { code: string; category_code: string }, slot: Pick<MaterialSlot, 'slot_key' | 'substrate_code'>): boolean {
  const w = r.where ?? {};
  if (w.except?.includes(item.code)) return false;
  if (w.items?.length && !w.items.includes(item.code)) return false;
  if (!inCats(w.categories, item.category_code)) return false;
  if (w.slots?.length && !w.slots.includes(slot.slot_key)) return false;
  if (w.substrates?.length && !w.substrates.includes(slot.substrate_code ?? '')) return false;
  return true;
}

export interface Offered {
  slots: MaterialSlot[];
  /** whether any rule changed what the item offers */
  changed: boolean;
  /** by slot: each finish a rule added or took away, and which rule */
  by: Record<string, { added: { finish: string; shade: string | null; rule: string }[]; withheld: { finish: string; rule: string }[] }>;
}

const same = (a: SlotOption, f: string, s: string | null) => a.finish_code === f && (a.shade_code ?? null) === s;

/** An item's slots as the rules leave them: its own options, plus every finish an offer rule reaching it adds, less
 *  every finish a withhold rule reaching it takes away. Offers first, then withholds, each in its key's order. With no
 *  rule reaching it, the item's own slots, unchanged. */
export function offeredSlots(item: { code: string; category_code: string; version: { slots?: MaterialSlot[] | null } }, offers: Offers | undefined, live: OfferLive = {}): Offered {
  const own = item.version.slots ?? [];
  const out: Offered = { slots: own, changed: false, by: {} };
  const rules = Object.entries(offers ?? {}).filter(([, r]) => r?.on).sort(([a], [b]) => a.localeCompare(b));
  if (!rules.length || !own.length) return out;
  const offerable = (f: string) => !live.finishes || live.finishes.has(f);
  const slots = own.map((slot) => {
    const reached = rules.filter(([, r]) => reaches(r, item, slot));
    if (!reached.length) return slot;
    const opts: SlotOption[] = slot.options.map((o) => ({ ...o }));
    const by = { added: [] as Offered['by'][string]['added'], withheld: [] as Offered['by'][string]['withheld'] };
    for (const [id, r] of reached.filter(([, x]) => x.action === 'offer')) {
      for (const f of r.finishes) {
        if (!offerable(f)) continue;
        const shades = r.shades?.length ? r.shades.filter((s) => !live.shades || live.shades.get(s) === f) : [null];
        for (const s of shades) {
          // a finish offered whole is already there if the slot offers it whole
          if (opts.some((o) => same(o, f, s))) continue;
          opts.push({ finish_code: f, shade_code: s });
          by.added.push({ finish: f, shade: s, rule: id });
        }
      }
    }
    for (const [id, r] of reached.filter(([, x]) => x.action === 'withhold')) {
      for (const f of r.finishes) {
        const gone = opts.filter((o) => o.finish_code === f && (!r.shades?.length || (o.shade_code != null && r.shades.includes(o.shade_code))));
        if (!gone.length) continue;
        for (const g of gone) opts.splice(opts.indexOf(g), 1);
        by.withheld.push({ finish: f, rule: id });
        // what this rule took away, an earlier offer had added: it no longer counts as added
        by.added = by.added.filter((x) => !(x.finish === f && gone.some((g) => same(g, f, x.shade))));
      }
    }
    if (!by.added.length && !by.withheld.length) return slot;
    out.by[slot.slot_key] = by;
    out.changed = true;
    return { ...slot, options: opts };
  });
  out.slots = out.changed ? slots : own;
  return out;
}

/** A rule as people write it, made whole and checked: the names it uses must be known. */
export function cleanOffer(x: unknown, known: { finishes: Set<string>; shades?: Map<string, string>; slots?: Set<string> }): OfferRule {
  const r = (x ?? {}) as Partial<OfferRule> & { where?: Partial<OfferRule['where']> };
  const list = (v: unknown) => [...new Set((Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).map((s) => String(s).trim()).filter(Boolean))].sort();
  const name = String(r.name ?? '').trim();
  if (!name) throw new Error('a rule needs a name');
  const action = r.action === 'withhold' ? 'withhold' : r.action == null || r.action === 'offer' ? 'offer' : (() => { throw new Error('a rule offers or withholds'); })();
  if (r.tier != null && r.tier !== 'must' && r.tier !== 'good') throw new Error(`${name}: a rule is a must-have or a good-to-have`);
  const finishes = list(r.finishes);
  if (!finishes.length) throw new Error(`${name}: say which finishes`);
  const unknown = finishes.filter((f) => !known.finishes.has(f));
  if (unknown.length) throw new Error(`${name}: no finish ${unknown.join(', ')}`);
  const shades = list(r.shades);
  if (shades.length && known.shades) {
    const bad = shades.filter((s) => !known.shades!.has(s) || !finishes.includes(known.shades!.get(s)!));
    if (bad.length) throw new Error(`${name}: ${bad.join(', ')} ${bad.length === 1 ? 'is not a shade' : 'are not shades'} of ${finishes.join(' or ')}`);
  }
  const w = r.where ?? {};
  const slots = list(w.slots);
  if (known.slots) { const bad = slots.filter((s) => !known.slots!.has(s)); if (bad.length) throw new Error(`${name}: no item has a slot ${bad.join(', ')}`); }
  const where: OfferRule['where'] = {};
  for (const [k, v] of [['categories', list(w.categories)], ['slots', slots], ['substrates', list(w.substrates)], ['items', list(w.items)], ['except', list(w.except)]] as const) if (v.length) where[k] = v;
  return { name, on: r.on !== false, action, ...(r.tier === 'good' ? { tier: 'good' as const } : {}), finishes, ...(shades.length ? { shades } : {}), where, ...(r.note?.trim() ? { note: r.note.trim() } : {}) };
}
