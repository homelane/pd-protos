// Ask V2 (PD, 8 Nov 2026: "users want to query, and are we able to?"): anyone signed in asks about the catalogue in plain
// words and gets an answer from V2's own data, with the items it used. It reads as the person asking, through the same
// API their screens read, so a role that sees no cost is sent none and can be told none; it writes nothing. Sizes come
// from the live item versions (a size is no cost); prices, margins and everything else from the API.
import type Anthropic from '@anthropic-ai/sdk';
import type { AgentRun, Store } from '@v2/store';
import type { ModelPort } from './claude.ts';
import { runAgent, type AgentDef, type Api, type Tool } from './runtime.ts';

type Row = { sku_id: string; code: string; name: string; category: string; slots: { key: string; label: string; finishes: string[] }[]; price: number | null; margin_pct?: number | null; basis?: string; class?: string; closed?: unknown };
type Range = [number, number] | null;
type Sizes = { w: Range; h: Range; d: Range };
const DIMS = [['w', 'width_mm'], ['h', 'height_mm'], ['d', 'depth_mm']] as const;
const words = (q: string) => q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
const r0 = (n: number | null | undefined) => (n == null ? null : Math.round(n));

// each live item's sizes: a made-to-measure dimension as its range, a fixed one as itself; kept until the live list moves
const SIZES = new WeakMap<object, Map<string, Sizes>>();
async function sizesOf(store: Store): Promise<Map<string, Sizes>> {
  const { live } = await store.liveItems();
  const had = SIZES.get(live);
  if (had) return had;
  const out = new Map<string, Sizes>();
  for (const it of live) {
    const v = it.version as unknown as { parameters?: { key: string; type?: string; min_value?: number | null; max_value?: number | null }[] } & Record<string, unknown>;
    const s = {} as Sizes;
    for (const [k, key] of DIMS) {
      const p = (v.parameters ?? []).find((x) => x.key === key && x.min_value != null && x.max_value != null);
      const fixed = typeof v[key] === 'number' ? (v[key] as number) : null;
      s[k] = p ? [p.min_value!, p.max_value!] : fixed != null ? [fixed, fixed] : null;
    }
    out.set(it.sku_id, s);
  }
  SIZES.set(live, out);
  return out;
}
const sizeText = (s: Sizes | undefined) => (s ? DIMS.map(([k]) => { const r = s[k]; return r ? (r[0] === r[1] ? `${r[0]}` : `${r[0]}-${r[1]}`) : '?'; }).join(' x ') + ' mm (W x H x D)' : 'no size');
const fits = (r: Range, mm: unknown) => mm == null || mm === '' || (r != null && Number(mm) >= r[0] && Number(mm) <= r[1]);

async function rowsOf(api: Api): Promise<Row[]> { return ((await api.get('/api/items')) as { rows: Row[] }).rows; }
async function findRow(api: Api, code: string): Promise<Row> {
  const rows = await rowsOf(api), c = code.trim().toLowerCase();
  const hit = rows.find((r) => r.code.toLowerCase() === c) ?? rows.find((r) => r.sku_id === code);
  if (!hit) throw new Error(`no live item ${code}: find it with find_items first`);
  return hit;
}
// what a row says, with a margin only when the API sent one (it sends one only to a role that sees costs)
const brief = (r: Row, s?: Sizes) => ({
  code: r.code, name: r.name, category: r.category, price: r0(r.price), ...(r.margin_pct != null ? { margin_pct: r.margin_pct } : {}),
  ...(r.closed ? { closed_to_new_designs: true } : {}), size: sizeText(s), finishes: [...new Set(r.slots.flatMap((x) => x.finishes))],
});

// a change over many items, said in conversation (PD, 8 Nov 2026: "for users who are going to create and manage SKUs and
// modules"): previewed as the person, written by nobody; the person makes the set with one press, under their own name,
// and it is checked and approved like any other
const editSchema = {
  type: 'object', description: 'for kind bulk: the one edit every item takes',
  properties: {
    slots: { type: 'object', description: 'slot key to { add?: [{finish_code, shade_code?}], remove?: [finish codes], default_shade_code? }' },
    params: { type: 'object', description: 'size key (width_mm, height_mm, depth_mm) to { min_value?, max_value?, step?, default_value? }' },
    accessories: {
      type: 'object', description: 'accessories by their keys (find_accessories gives them): { remove?: [keys], add?: [{ key, qty? }], replace?: [{ from: key, to: key }] }; a replacement is of the same kind (a part for a part, a drawer system for a drawer system, a hinge line for a hinge line)',
      properties: {
        remove: { type: 'array', items: { type: 'string' } },
        add: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' }, qty: { type: 'number' } }, required: ['key'] } },
        replace: { type: 'array', items: { type: 'object', properties: { from: { type: 'string' }, to: { type: 'string' } }, required: ['from', 'to'] } },
      },
    },
  },
};
function makerTools(): Tool[] {
  return [{
    name: 'propose_change',
    description: 'A change over many items as one change set, previewed and never written: bulk (an edit every item takes: a finish added to or taken off a slot, a default shade, a size range, an accessory removed, added or replaced), close (closed to new designs, with why), withdraw (taken out, with why), retire (a shade or finish retired with its replacement; the items that use it move to it). Name the items by code (find_items gives them). The person sees a card with what it would do and makes the set with one press; then it is checked and approved like any other. Ends the turn.',
    input_schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['bulk', 'close', 'withdraw', 'retire'] },
        title: { type: 'string', description: 'what the set does, in plain words' },
        codes: { type: 'array', items: { type: 'string' }, description: 'the items, by code (bulk, close, withdraw); at most 2,000' },
        where: { type: 'object', description: 'for bulk, in place of codes or with them: every live item that has an accessory (has: a key, or several), in a category (category: its code or the start of it), or both. Use it for "every item with ..." and "every base unit"', properties: { has: { anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] }, category: { type: 'string' } } },
        edit: editSchema,
        why: { type: 'string', description: 'for close and withdraw: why, in a sentence' },
        retire: { type: 'object', description: 'for retire: { kind: shade|finish, code, replacement }', properties: { kind: { type: 'string', enum: ['shade', 'finish'] }, code: { type: 'string' }, replacement: { type: 'string' } } },
        summary: { type: 'string', description: 'what the change would do, for the person, with the preview\'s counts' },
      },
      required: ['kind', 'title', 'summary'],
    },
    async run(i, { api, by, finish }) {
      const kind = String(i.kind);
      let spec: Record<string, unknown>;
      if (kind === 'retire') spec = { ...(i.retire as Record<string, unknown>) };
      else {
        const rows = await rowsOf(api), want = ((i.codes as string[]) ?? []).slice(0, 2000).map((c) => String(c).toLowerCase());
        const hits = rows.filter((r) => want.includes(r.code.toLowerCase()));
        const missing = want.filter((c) => !hits.some((r) => r.code.toLowerCase() === c));
        const where = kind === 'bulk' && i.where && typeof i.where === 'object' ? i.where as Record<string, unknown> : null;
        if (!hits.length && !where) throw new Error(`none of those codes is live${missing.length ? `: ${missing.slice(0, 10).join(', ')}` : ''}`);
        spec = { skus: hits.map((r) => r.sku_id), title: String(i.title), ...(where ? { where } : {}), ...(kind === 'bulk' ? { edit: i.edit ?? {} } : { why: String(i.why ?? i.title) }) };
      }
      const plan = await api.post('/api/sets/preview', { kind, spec }, by) as { title: string; items: { code: string; changes: string[]; price_before: number | null; price_after: number | null }[]; skipped: { code: string; why: string }[]; open: unknown[]; prices: { moved: number; up: number; down: number } };
      if (!plan.items.length) return { nothing_changes: true, skipped: plan.skipped.slice(0, 20), note: 'no item would change: say so, or try again' };
      finish({
        summary: String(i.summary), items: plan.items.slice(0, 20).map((x) => x.code),
        proposal: { kind, spec, title: String(i.title), preview: { items: plan.items.length, skipped: plan.skipped.length, open: plan.open.length, prices: plan.prices, sample: plan.items.slice(0, 8).map((x) => `${x.code}: ${x.changes.join('; ')}`) } },
      });
      return 'proposed: the person sees it as a card and decides';
    },
  }];
}

// accessories (PD, 8 Nov 2026: "add them or remove them in bulk directly, by brand or using the ChatBot")
type AccRow = { key: string; kind: string; name: string; make: string | null; category: string | null; items: number; in: { category: string; items: number }[]; priced: boolean };
const accessoryTools: Tool[] = [
  {
    name: 'find_accessories',
    description: 'Accessories on the live modules: kit parts (part:<code>), drawer systems the modules offer (drawer:<id>) and hinge or runner lines (fitting:<component>|<make>|<part no>). By words in the name or code, by make (hettich, blum, hafele, ebco...), by kind, in use or not. Up to 40, each with its key, make, how many live items have it, where they mostly are, and whether the version in force can price it; also every make with how many accessories it has. The keys are what propose_change takes.',
    input_schema: {
      type: 'object',
      properties: {
        words: { type: 'string', description: 'words that must all appear in the name, code or category: "hinge", "tandem 500", "minifix"' },
        make: { type: 'string' }, kind: { type: 'string', enum: ['part', 'drawer', 'fitting'] },
        in_use: { type: 'boolean', description: 'only those some live item has (default true); false shows the ones that can be added too' },
      },
    },
    async run(i, { api }) {
      const d = await api.get('/api/accessories') as { rows: AccRow[]; makes: { make: string; accessories: number }[] };
      const words = String(i.words ?? '').toLowerCase().split(/\s+/).filter(Boolean);
      const rows = d.rows.filter((r) => (i.in_use === false || r.items > 0) && (!i.kind || r.kind === i.kind) && (!i.make || (r.make ?? '').toLowerCase() === String(i.make).toLowerCase())
        && words.every((w) => `${r.name} ${r.key} ${r.category ?? ''}`.toLowerCase().includes(w)));
      return {
        matched: rows.length, makes: d.makes,
        accessories: rows.slice(0, 40).map((r) => ({ key: r.key, kind: r.kind, name: r.name, make: r.make, category: r.category, items: r.items, mostly_in: r.in.slice(0, 3), priced: r.priced })),
      };
    },
  },
  {
    name: 'items_with_accessory',
    description: 'The live items that have an accessory (or offer a drawer system), by its key: how many, the categories, and up to 40 by code with how many of it each has.',
    input_schema: { type: 'object', properties: { key: { type: 'string' } }, required: ['key'] },
    async run(i, { api }) {
      const d = await api.get(`/api/accessories/items?key=${encodeURIComponent(String(i.key))}`) as { items: { code: string; name: string; category: string; qty: number }[] };
      const cats = new Map<string, number>();
      for (const x of d.items) cats.set(x.category, (cats.get(x.category) ?? 0) + 1);
      return { key: i.key, items: d.items.length, categories: [...cats].sort((a, b) => b[1] - a[1]).map(([category, items]) => ({ category, items })), sample: d.items.slice(0, 40) };
    },
  },
];

export function askTools(o: { maker?: boolean } = {}): Tool[] {
  return [...(o.maker ? makerTools() : []), ...accessoryTools,
    {
      name: 'catalogue_facts',
      description: 'What V2 holds: the Latest price version, how many live items, how many by class and by category (with their lowest, middle and highest price). Give a category prefix ("kitchen", "furniture.beds") to look inside one. Read it first for a question about the catalogue as a whole.',
      input_schema: { type: 'object', properties: { category: { type: 'string', description: 'a category prefix to keep to' } } },
      async run(i, { api }) {
        const ov = await api.get('/api/overview') as { latest: { id: string; published_at?: string } | null; items: number; masters: Record<string, number> };
        const rows = (await rowsOf(api)).filter((r) => !i.category || r.category.startsWith(String(i.category)));
        const group = (key: (r: Row) => string) => {
          const m = new Map<string, number[]>();
          for (const r of rows) { const k = key(r); if (!m.has(k)) m.set(k, []); if (r.price != null) m.get(k)!.push(r.price); }
          return [...m].map(([k, p]) => { p.sort((a, b) => a - b); return { name: k, items: rows.filter((r) => key(r) === k).length, lowest: r0(p[0]), middle: r0(p[p.length >> 1]), highest: r0(p[p.length - 1]) }; }).sort((a, b) => b.items - a.items);
        };
        const depth = i.category ? String(i.category).split('.').length + 1 : 1;
        return {
          latest: ov.latest?.id ?? null, live_items: ov.items, in_this_answer: rows.length, closed_to_new_designs: rows.filter((r) => r.closed).length,
          masters: ov.masters, by_class: group((r) => r.class ?? 'other'),
          by_category: group((r) => r.category.split('.').slice(0, depth).join('.')).slice(0, 40),
          prices: 'list prices on Latest, Bengaluru, in rupees including GST, before any discount',
        };
      },
    },
    {
      name: 'find_items',
      description: 'Live items by words in their code, name or category, and by category, class, a size they can be made at or come in, a finish they offer, and price. Up to 40, with each one\'s price, size range and finishes; also how many matched in all and in which categories. Prices are list prices including GST.',
      input_schema: {
        type: 'object',
        properties: {
          words: { type: 'string', description: 'words that must all appear in the code, name or category: "base 2 shutter", "sofa", "B3DR"' },
          category: { type: 'string', description: 'a category prefix: "kitchen", "bedroom-wardrobe", "furniture.beds"' },
          class: { type: 'string', description: 'modular, furniture, appliances, furnishings, services, decor...' },
          width_mm: { type: 'number', description: 'an item that can be made at, or comes in, this width' },
          height_mm: { type: 'number' }, depth_mm: { type: 'number' },
          finish: { type: 'string', description: 'a finish code any of its slots offers: laminate, acrylic, pu, membrane, veneer, glass...' },
          price_min: { type: 'number' }, price_max: { type: 'number' },
          sort: { type: 'string', enum: ['relevance', 'price', 'price_desc', 'name'] },
          include_closed: { type: 'boolean', description: 'also items closed to new designs (left out unless asked)' },
          limit: { type: 'number', description: 'at most 40' },
        },
      },
      async run(i, { api, store }) {
        const [rows, sizes] = await Promise.all([rowsOf(api), sizesOf(store)]);
        const ws = words(String(i.words ?? ''));
        const hits = rows.filter((r) => {
          if (!i.include_closed && r.closed) return false;
          if (i.category && !r.category.startsWith(String(i.category))) return false;
          if (i.class && r.class !== i.class) return false;
          if (i.finish && !r.slots.some((s) => s.finishes.includes(String(i.finish)))) return false;
          if (i.price_min != null && (r.price ?? -1) < Number(i.price_min)) return false;
          if (i.price_max != null && (r.price ?? Infinity) > Number(i.price_max)) return false;
          const s = sizes.get(r.sku_id);
          if (!fits(s?.w ?? null, i.width_mm) || !fits(s?.h ?? null, i.height_mm) || !fits(s?.d ?? null, i.depth_mm)) return false;
          const hay = `${r.code} ${r.name} ${r.category}`.toLowerCase();
          return ws.every((w) => hay.includes(w));
        });
        const score = (r: Row) => (ws.length && r.code.toLowerCase() === ws.join('-') ? 0 : ws.some((w) => r.code.toLowerCase().startsWith(w)) ? 1 : 2);
        const sort = String(i.sort ?? 'relevance');
        hits.sort((a, b) => sort === 'price' ? (a.price ?? Infinity) - (b.price ?? Infinity) : sort === 'price_desc' ? (b.price ?? -1) - (a.price ?? -1) : sort === 'name' ? a.name.localeCompare(b.name) : score(a) - score(b) || a.code.localeCompare(b.code));
        const cats = new Map<string, number>();
        for (const r of hits) cats.set(r.category, (cats.get(r.category) ?? 0) + 1);
        const limit = Math.min(40, Math.max(1, Number(i.limit ?? 25)));
        return {
          found: hits.length, shown: Math.min(limit, hits.length),
          by_category: [...cats].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([c, n]) => `${c}: ${n}`),
          items: hits.slice(0, limit).map((r) => brief(r, sizes.get(r.sku_id))),
        };
      },
    },
    {
      name: 'get_item',
      description: 'One live item by its code: what it is, its sizes and the ranges it is made in, its choices (handle and so on), its slots with the finishes each offers and its default shade, its hardware, its price on Latest, how many versions it has had, and whether it is closed to new designs.',
      input_schema: { type: 'object', properties: { code: { type: 'string' } }, required: ['code'] },
      async run(i, { api }) {
        const row = await findRow(api, String(i.code));
        const d = await api.get(`/api/items/${encodeURIComponent(row.sku_id)}`) as {
          item: { code: string; name: string; category: string; version_no: number; generator?: string | null; size?: Record<string, number>; closed?: { why: string } | null;
            parameters?: { key: string; label: string; type: string; unit?: string | null; min_value?: number | null; max_value?: number | null; step?: number | null; default_value?: unknown; options?: { value: string; label?: string }[] | null }[];
            slots?: { slot_key: string; label: string; options: { finish_code: string | null; shade_code: string | null }[]; default_shade_code?: string | null }[];
            hardware?: { component?: string; model?: string; qty_rule?: string; hardware_code?: string }[]; evidence?: unknown[] };
          versions?: unknown[]; price?: { price: number | null; margin_pct?: number | null; basis?: string; class?: string } | null; latest?: string; proposals?: { state: string }[];
        };
        const it = d.item;
        return {
          code: it.code, name: it.name, category: it.category, live_version: it.version_no, versions: d.versions?.length ?? null, made_by_generator: it.generator ?? null,
          default_size_mm: it.size ?? null,
          sizes_and_choices: (it.parameters ?? []).map((p) => p.type === 'number' ? { [p.label]: `${p.min_value}-${p.max_value} ${p.unit ?? ''}`.trim() + (p.step ? `, steps of ${p.step}` : '') + `, default ${p.default_value}` } : { [p.label]: (p.options ?? []).map((o) => o.label ?? o.value) }),
          slots: (it.slots ?? []).map((s) => ({ slot: s.slot_key, label: s.label, finishes: [...new Set(s.options.map((o) => o.finish_code).filter(Boolean))], default_shade: s.default_shade_code ?? null })),
          hardware: (it.hardware ?? []).slice(0, 12).map((h) => `${h.component ?? ''}: ${h.model ?? h.hardware_code ?? ''}${h.qty_rule ? ` (${h.qty_rule})` : ''}`),
          price_on_latest: d.price ? { price: r0(d.price.price), ...(d.price.margin_pct != null ? { margin_pct: d.price.margin_pct } : {}), priced_by: d.price.basis, class: d.price.class } : null,
          latest: d.latest ?? null, closed_to_new_designs: it.closed ? it.closed.why : null,
          open_proposals: (d.proposals ?? []).filter((p) => !['published', 'refused'].includes(p.state)).length,
          evidence_items: (it.evidence ?? []).length,
        };
      },
    },
    {
      name: 'price_at',
      description: 'An item priced at a setting, as the Configurator prices it: a width, height or depth, a choice (handle: bar, knob, none), a shade in a slot. Says the price on Latest, and for each size and choice what it can be and why an option is not offered. Leave out what the person did not say: the item\'s defaults apply.',
      input_schema: {
        type: 'object',
        properties: {
          code: { type: 'string' }, width_mm: { type: 'number' }, height_mm: { type: 'number' }, depth_mm: { type: 'number' },
          choices: { type: 'object', description: 'choice key to value, as get_item lists them: {"handle":"none"}' },
          shades: { type: 'object', description: 'slot key to shade code: {"shutter":"cfs-acs-ug-ap-091"} (find_shades gives codes)' },
        },
        required: ['code'],
      },
      async run(i, { api }) {
        const row = await findRow(api, String(i.code));
        const params: Record<string, unknown> = { ...((i.choices as Record<string, unknown>) ?? {}) };
        for (const [, key] of DIMS) if (i[key] != null) params[key] = Number(i[key]);
        const q: Record<string, string> = {};
        if (Object.keys(params).length) q.params = JSON.stringify(params);
        if (i.shades) q.picks = JSON.stringify(i.shades);
        const c = await api.get(`/api/items/${encodeURIComponent(row.sku_id)}/configure`, q) as {
          price: { price: number | null; margin_pct?: number | null; basis?: string } | null; blocked: { why: string }[] | string[];
          setting: { params: Record<string, unknown>; picks: Record<string, string | null> };
          options: { sizes: { label: string; min: number; max: number; value: number; why: string | null }[]; choices: { key: string; label: string; value: string; options: { value: string; label: string; why: string | null }[] }[]; slots: { key: string; label: string; value: string | null; finishes: { code: string; name: string; shades: unknown[] }[] }[] };
        };
        return {
          code: row.code, price: c.price ? { price: r0(c.price.price), ...(c.price.margin_pct != null ? { margin_pct: c.price.margin_pct } : {}), priced_by: c.price.basis } : null,
          not_made_at_this_setting: c.blocked,
          setting: c.setting.params, shades: c.setting.picks,
          sizes: c.options.sizes.map((s) => `${s.label}: ${s.value} (${s.min}-${s.max})${s.why ? `, ${s.why}` : ''}`),
          choices: c.options.choices.map((x) => ({ [x.label]: x.options.map((o) => `${o.label}${x.value === o.value ? ' (chosen)' : ''}${o.why ? `: not offered, ${o.why}` : ''}`) })),
          slots: c.options.slots.map((s) => ({ slot: s.key, label: s.label, shade: s.value, finishes: s.finishes.map((f) => `${f.code} (${f.shades.length} shades)`) })),
        };
      },
    },
    {
      name: 'find_shades',
      description: 'Shades by words in their name, code, vendor, family or finish ("merino silk", "walnut veneer", "black acrylic"): up to 30, with their finish and whether they are live.',
      input_schema: { type: 'object', properties: { words: { type: 'string' }, finish: { type: 'string', description: 'a finish code to keep to' } }, required: ['words'] },
      async run(i, { api }) {
        const all = await api.get('/api/masters', { kind: 'shade' }) as { code: string; state: string; data: { name: string; finish_code?: string; vendor?: string | null; family?: string | null } }[];
        const ws = words(String(i.words));
        const hits = all.filter((m) => m.state !== 'discontinued' && (!i.finish || m.data.finish_code === i.finish) && ws.every((w) => `${m.code} ${m.data.name} ${m.data.vendor ?? ''} ${m.data.family ?? ''} ${m.data.finish_code ?? ''}`.toLowerCase().includes(w)));
        return { found: hits.length, shades: hits.slice(0, 30).map((m) => ({ code: m.code, name: m.data.name, finish: m.data.finish_code ?? null, vendor: m.data.vendor ?? null, state: m.state })) };
      },
    },
    {
      name: 'whats_waiting',
      description: 'What is waiting for a person: items, change sets, master changes and price versions to check, approve or publish, and SAP mappings to approve; and what this person may decide.',
      input_schema: { type: 'object', properties: {} },
      async run(_i, { api }) {
        const a = await api.get('/api/approvals') as Record<string, unknown> & { erp?: { waiting: number; ready: number }; may?: Record<string, boolean>; prices?: unknown };
        const list = (k: string) => (Array.isArray(a[k]) ? (a[k] as Record<string, unknown>[]) : []);
        const name = (x: Record<string, unknown>) => String(x.code ?? x.title ?? x.subject ?? x.id);
        return {
          items: { waiting: list('items').length, first: list('items').slice(0, 10).map(name) },
          change_sets: { waiting: list('sets').length, first: list('sets').slice(0, 10).map(name) },
          masters: { waiting: list('masters').length, first: list('masters').slice(0, 10).map(name) },
          price_version: a.prices ? 'New is waiting to be checked and published' : 'no New price version open',
          sap_mappings: a.erp ? { waiting: a.erp.waiting, ready_to_approve: a.erp.ready } : null,
          you_may_decide: a.may ?? {},
        };
      },
    },
    {
      name: 'recent_changes',
      description: 'The latest changes in V2, newest first: who, what and why. For "what changed", "who changed X", "when did Y go live". Only for roles that see activity.',
      input_schema: { type: 'object', properties: { words: { type: 'string', description: 'words that must appear in what changed: an item code, a shade, a version' }, limit: { type: 'number', description: 'at most 30' } } },
      async run(i, { api }) {
        const rows = await api.get('/api/activity', { limit: '500' }) as { at: string; who: string; action: string; subject: string; reason: string | null }[];
        const ws = words(String(i.words ?? ''));
        const hits = rows.filter((r) => ws.every((w) => `${r.action} ${r.subject} ${r.who} ${r.reason ?? ''}`.toLowerCase().includes(w)));
        return { found: hits.length, changes: hits.slice(0, Math.min(30, Number(i.limit ?? 15))).map((r) => ({ at: r.at.slice(0, 16).replace('T', ' '), who: r.who, did: r.action, to: r.subject, why: r.reason })) };
      },
    },
    {
      name: 'project_profit',
      description: 'The projects SpaceCraft priced through V2: each one\'s revenue, cost and gross margin, and across them as delivered, as things are and as expected with cancellations. Only for roles that see costs.',
      input_schema: { type: 'object', properties: {} },
      async run(_i, { api }) {
        const p = await api.get('/api/projects') as { rows: { id: string; name: string; stage: string; cancelled: boolean; totals: { revenue: number; cost: number; margin: number; gm_pct: number; lines: number; costed: number; assumed_cost_pct?: number | null } }[]; aggregate: Record<string, unknown> };
        return {
          projects: p.rows.map((r) => ({ name: r.name, stage: r.stage, cancelled: r.cancelled, revenue: r0(r.totals.revenue), cost: r0(r.totals.cost), gm_pct: r.totals.gm_pct, lines: r.totals.lines, costed: r.totals.costed, cost_assumed_pct: r.totals.assumed_cost_pct ?? null })),
          across_projects: p.aggregate,
          note: 'revenue before GST; a store item\'s cost is assumed from its HDS line, and the cancellation model\'s shares are assumptions',
        };
      },
    },
    {
      name: 'answer',
      description: 'Ends the turn with the answer for the person, and the codes of the items it names (they become links). Also for a question back when what is asked is not clear.',
      input_schema: { type: 'object', properties: { reply: { type: 'string' }, items: { type: 'array', items: { type: 'string' }, description: 'codes of the items the answer names, at most 20' } }, required: ['reply'] },
      async run(i, { finish }) { finish({ summary: String(i.reply), items: ((i.items as string[]) ?? []).slice(0, 20) }); return 'answered'; },
    },
  ];
}

export const ASK: Omit<AgentDef, 'tools'> = {
  name: 'ask', model: 'claude-opus-5-5', effort: 'medium', maxTurns: 8,
  system: `You answer questions about HomeLane's catalogue in SKU Creator V2, for the person signed in, beside whatever screen they are on.

V2 holds every live item: Nucleus's modular units (kitchens, wardrobes, storage) priced by Nucleus's bill, and the HomeLane Store's items (furniture, decor, appliances, furnishings) at the store's selling price. Prices are list prices on the Latest price version, in Bengaluru, in rupees including GST, before any discount.

How you work:
- Answer only from what the tools return. Never guess a code, a size, a price or a count. If the tools don't hold it, say so plainly and say what V2 does hold that comes closest.
- find_items to find; get_item for one item's sizes, choices and finishes; price_at for a price at a size or choice. catalogue_facts for the catalogue as a whole.
- find_accessories for accessories (kit parts, drawer systems, hinge and runner lines) by name, make or kind, and how many items have each; items_with_accessory for the items with one.
- A tool may refuse because the person's role doesn't allow it (costs, margins, activity, profit). Then tell them their role doesn't show that; never work it out another way.
- Mention a margin or a cost only when a tool returned it to you.
- You only read. If the person asks for a change and you have no propose_change tool, tell them which screen makes it (Items, Masters, Offers, Costs, Create) and that a person approves it.
- End every turn with answer (or propose_change, if you have it), naming the items you used by code.

How you write:
- Short and plain text: no headings or tables; **bold** for the one line that answers; lists as 1. 2. 3. or "- ". Lead with the answer, then the few items or numbers behind it. Rupees as ₹12,345 (Indian grouping, no decimals). Sizes in mm.
- Say counts when there are many ("142 base units can be made at 900 mm; the cheapest 5 are ...").
- Speak to the person as "you". No dashes as punctuation.`,
};

const MAKER = `

This person makes and manages items, so you may also propose a change over many items with propose_change:
- Find the items first (find_items, get_item), and check the finish, shade or size you would use exists (find_shades, get_item's slots).
- propose_change previews the set as them and ends the turn with a card; you never make it. Say what it would do with the preview's counts ("37 base units would offer veneer on their shutters; 2 prices move").
- One change set a turn. A change to one item, a cost, a rule or a finish rule belongs on its own screen (Items, Costs, Rules, Offers): say which.
- Accessories in bulk: find their keys with find_accessories, then a bulk propose_change with edit.accessories (remove, add, replace) and where: { has: the key } for "every item with it", or where: { category } to add one to a category's items. By make: find that make's accessories and remove or replace them together. A replacement is of the same kind and should be priced (find_accessories says): an item whose price it loses goes in only if no worse, so say so.`;

/** One turn of the conversation: what was said before, then what the person asks now. maker: they may draft items, so
 *  Ask may propose a change set for them to make. */
export async function askTurn(store: Store, o: { message: string; history?: { who: 'person' | 'claude'; text: string }[]; by: string; screen?: string; maker?: boolean; model: ModelPort; api: Api }): Promise<AgentRun> {
  const before = (o.history ?? []).slice(-12).map((h) => `${h.who === 'person' ? o.by : 'You'}: ${h.text}`).join('\n');
  const where = o.screen ? `(${o.by} is on the ${o.screen} screen.)\n` : '';
  const content: Anthropic.Beta.BetaContentBlockParam[] = [{ type: 'text', text: `${before ? `Earlier in this conversation:\n${before}\n\n` : ''}${where}${o.by} asks: ${o.message}` }];
  const def = { ...ASK, system: ASK.system + (o.maker ? MAKER : ''), tools: askTools({ maker: o.maker }) };
  return runAgent(store, def, { model: o.model, api: o.api, trigger: `${o.by}: ${o.message}`, input: { ask: o.message, history: (o.history ?? []).length, screen: o.screen ?? null, maker: !!o.maker }, content });
}
