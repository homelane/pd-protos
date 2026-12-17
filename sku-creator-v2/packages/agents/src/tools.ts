// The catalogue tools the Engineer and the Librarian share. Each goes through the screens' API under the agent's name,
// so an agent sees and does only what a person on the screens can (and less: the store refuses it approval, publish and
// undo). Answers are trimmed to what a draft needs, to keep each turn small.
import type { Tool } from './runtime.ts';
import { loadSource, type Source } from './sources.ts';

type Row = { sku_id: string; code: string; name: string; category: string; kind: string | null; basis: string | null; class: string | null; price: number | null; version_no: number };
const words = (q: string) => q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);

const draftSchema = {
  type: 'object' as const,
  properties: {
    from_sku: { type: 'string', description: 'sku_id of the live item it is made from: its nearest family' },
    code: { type: 'string', description: "the new item's code: capitals, digits, dashes, in the catalogue's style; a module's code carries no width (one code per family)" },
    name: { type: 'string' },
    category_code: { type: 'string', description: "a category code already in the catalogue (find_items shows them); the family's when left out" },
    module: {
      type: 'object', description: "a made-to-measure module's Nucleus spec fields to change: name, module_class, construction, front_combo, skirt_mm, flags, fronts (each { name, type, w, h, x, y, z } as formulas in W, H, D, T, F, S; type a Nucleus front type: PS plain shutter, DF drawer facia, FL filler, INF-G glass infill...)",
      properties: { name: { type: 'string' }, module_class: { type: 'string' }, construction: { type: 'string' }, front_combo: { type: 'string' }, skirt_mm: { type: ['number', 'null'] }, flags: { type: 'object' }, fronts: { type: 'array', items: { type: 'object' } } },
    },
    params: { type: 'object', description: 'setting key -> { min_value, max_value, step, default_value }: sizes in mm; an enum setting (a design, a configuration) by its default_value' },
    size: { type: 'object', description: "a fixed item's size in mm", properties: { width_mm: { type: 'number' }, depth_mm: { type: 'number' }, height_mm: { type: 'number' } } },
    slots: { type: 'object', description: 'slot key -> { default_shade_code, add: [{ finish_code }], remove: [finish_code] }; only what the source says' },
    cost: { type: 'object', description: "a bought piece's cost: buy (its buying price ex GST) if the source gives one, else mrp (its MRP with GST, which the engine assumes a cost from); and the source", properties: { buy: { type: 'number' }, mrp: { type: 'number' }, source: { type: 'string' } }, required: ['source'] },
    evidence: {
      type: 'array', description: 'one entry for every value changed from the family: the field, its value, which source and page, and the words or dimension read; assumed: true for a value the source does not give',
      items: { type: 'object', properties: { field: { type: 'string' }, value: {}, source: { type: 'string' }, locator: { type: 'string' }, quote: { type: 'string' }, assumed: { type: 'boolean' } }, required: ['field', 'source'] },
    },
    reason: { type: 'string', description: 'one line: what this item is and where it comes from' },
  },
  required: ['from_sku', 'code', 'name', 'evidence', 'reason'],
};

export function catalogueTools(source: Source): Tool[] {
  return [
    {
      name: 'find_items', description: "Find live items by words in their code, name or category (and by generator, e.g. nucleus.module@1 for made-to-measure modules). Returns each one's sku_id, code, name, category, generator, how it is costed and its price.",
      input_schema: { type: 'object', properties: { query: { type: 'string' }, category: { type: 'string' }, generator: { type: 'string' }, limit: { type: 'number' } } },
      async run(i, { api }) {
        const { rows } = await api.get('/api/items') as { rows: Row[] };
        const ws = words(String(i.query ?? ''));
        const hits = rows.filter((r) => (!i.category || r.category.startsWith(String(i.category))) && (!i.generator || r.kind === i.generator))
          .map((r) => ({ r, n: ws.filter((w) => `${r.code} ${r.name} ${r.category}`.toLowerCase().includes(w)).length }))
          .filter((x) => !ws.length || x.n > 0).sort((a, b) => b.n - a.n).slice(0, Math.min(40, Number(i.limit ?? 15)));
        return { found: hits.length, items: hits.map(({ r }) => ({ sku_id: r.sku_id, code: r.code, name: r.name, category: r.category, generator: r.kind, basis: r.basis, class: r.class, price: r.price })) };
      },
    },
    {
      name: 'get_item', description: "One live item as a draft starts from it: its settings (ranges, defaults, options), finish slots, a module's Nucleus spec (fronts as formulas), a fixed item's size, how it is costed, its price.",
      input_schema: { type: 'object', properties: { sku_id: { type: 'string' } }, required: ['sku_id'] },
      async run(i, { api }) {
        const d = await api.get(`/api/items/${encodeURIComponent(String(i.sku_id))}`) as { item: Record<string, unknown> & { parameters: { key: string; label: string; type: string; unit?: string; min_value?: number; max_value?: number; step?: number; default_value: unknown; options?: { value: string }[] }[]; slots: { slot_key: string; label: string; substrate_code?: string; default_shade_code?: string; options: { finish_code: string }[] }[] }; price: { price: number | null; basis: string; class: string } };
        const it = d.item;
        return {
          sku_id: it.sku_id, code: it.code, name: it.name, category: it.category, generator: it.generator, price: d.price.price, basis: d.price.basis, class: d.price.class,
          settings: it.parameters.map((p) => ({ key: p.key, label: p.label, type: p.type, unit: p.unit, min: p.min_value, max: p.max_value, step: p.step, default: p.default_value, ...(p.options ? { options: p.options.map((o) => o.value) } : {}) })),
          slots: it.slots.map((s) => ({ key: s.slot_key, label: s.label, board: s.substrate_code, default_shade: s.default_shade_code, finishes: [...new Set(s.options.map((o) => o.finish_code))] })),
          ...(it.module ? { module: it.module } : {}), ...(it.size ? { size: it.size } : {}), ...(it.pricing ? { costed_by: it.pricing } : {}),
        };
      },
    },
    {
      name: 'find_shades', description: 'Live shades by finish and words in their name (for a default shade the source names).',
      input_schema: { type: 'object', properties: { finish: { type: 'string' }, query: { type: 'string' }, limit: { type: 'number' } } },
      async run(i, { api }) {
        const ms = await api.get('/api/masters', { kind: 'shade' }) as { code: string; state: string; data: { name: string; finish_code?: string; surface?: string } }[];
        const ws = words(String(i.query ?? ''));
        return ms.filter((m) => m.state === 'live' && (!i.finish || m.data.finish_code === i.finish) && (!ws.length || ws.every((w) => m.data.name.toLowerCase().includes(w))))
          .slice(0, Math.min(40, Number(i.limit ?? 20))).map((m) => ({ code: m.code, name: m.data.name, finish: m.data.finish_code, surface: m.data.surface }));
      },
    },
    {
      name: 'read_pages', description: 'More pages of the same source (like 9-11), when the pages given do not show everything the draft needs.',
      input_schema: { type: 'object', properties: { pages: { type: 'string' } }, required: ['pages'] },
      async run(i) {
        if (!source.path) throw new Error('this source is not a file');
        const { blocks } = await loadSource({ ...source, pages: String(i.pages) });
        return { blocks };
      },
    },
    {
      name: 'draft_item', description: 'Draft the new item from its nearest live family, with evidence for every value changed. It is proposed for a person, then the Checker runs the item check (every setting, finish, city) at once: the answer has its proposal number, whether the check passes and why not, its risk grade and its price from the engine.',
      input_schema: draftSchema,
      async run(i, { api, by, run }) { return api.post('/api/items/draft', { draft: i, run }, by); },
    },
    {
      name: 'revise_draft', description: 'Replace a draft of yours that the check stopped (or that you got wrong): the old proposal is withdrawn and the new draft checked. Give the whole draft again.',
      input_schema: { type: 'object', properties: { proposal: { type: 'number' }, why: { type: 'string' }, draft: draftSchema }, required: ['proposal', 'why', 'draft'] },
      async run(i, { api, by, run }) {
        await api.post(`/api/proposals/${Number(i.proposal)}/refuse`, { why: `superseded: ${String(i.why)}` }, by);
        return api.post('/api/items/draft', { draft: i.draft, run }, by);
      },
    },
    {
      name: 'describe_model', description: "What the engine builds for an item (a draft's sku_id and version_id from its draft answer): its overall size, each front with its size and position, and the parts by kind, to compare with the drawing.",
      input_schema: { type: 'object', properties: { sku_id: { type: 'string' }, version_id: { type: 'string' }, params: { type: 'object', description: 'a setting to build it at, e.g. { width_mm: 900 }' } }, required: ['sku_id'] },
      async run(i, { api }) { return api.get(`/api/items/${encodeURIComponent(String(i.sku_id))}/model.json`, { ...(i.version_id ? { version: String(i.version_id) } : {}), ...(i.params ? { params: JSON.stringify(i.params) } : {}) }); },
    },
    {
      name: 'finish', description: 'End the run: the proposal you drafted (none if you did not draft one, and why), what came from the source, what you kept from the family, and what a person should look at before approving.',
      input_schema: { type: 'object', properties: { proposal: { type: ['number', 'null'] }, summary: { type: 'string' }, look_at: { type: 'array', items: { type: 'string' } } }, required: ['summary'] },
      async run(i, { finish }) { finish({ proposal: i.proposal ?? null, summary: i.summary, look_at: i.look_at ?? [] }); return 'finished'; },
    },
  ];
}

/** The Buyer's tools: the costs New (or Latest) holds, and a cost put into New with its source. */
export function buyerTools(source: Source): Tool[] {
  const shared = catalogueTools(source).filter((t) => ['read_pages', 'finish'].includes(t.name));
  return [
    {
      name: 'list_costs', description: "The cost rows the price version holds (New when one is open, else Latest): each key, unit, city, value ex GST, label and source. Filter by section (boards, finishes, edge_band, hardware, labour, delivery, site, soft, bought, liner, stone) and by words.",
      input_schema: { type: 'object', properties: { section: { type: 'string' }, query: { type: 'string' } } },
      async run(i, { api }) {
        const o = await api.get('/api/overview') as { new: { id: string } | null; latest: { id: string } };
        const { rows } = await api.get('/api/costs', { version: o.new?.id ?? o.latest.id }) as { rows: { key: string; unit: string; city: string; value: number; label?: string; source: string }[] };
        const ws = words(String(i.query ?? ''));
        return { version: o.new?.id ?? o.latest.id, rows: rows.filter((r) => !r.key.startsWith('item.') && (!i.section || r.key.startsWith(`${String(i.section)}.`) || r.key === i.section) && (!ws.length || ws.some((w) => `${r.key} ${r.label ?? ''}`.toLowerCase().includes(w))))
          .slice(0, 120).map((r) => ({ key: r.key, unit: r.unit, city: r.city, value: r.value, label: r.label, source: r.source })) };
      },
    },
    {
      name: 'set_cost', description: "Put a cost into New (opened from Latest if none is): an existing key's new value, or a new city's row. Only for a line of the card that is the same thing, by the same unit, as the key: never a near match. The source says which card, which line, and its words.",
      input_schema: { type: 'object', properties: { key: { type: 'string' }, value: { type: 'number', description: 'ex GST, per the key\'s unit' }, city: { type: 'string', description: "* for all India (the default)" }, source: { type: 'string' }, line: { type: 'string', description: "the card's line, as it reads" }, reason: { type: 'string' } }, required: ['key', 'value', 'source', 'line'] },
      async run(i, { api, by }) {
        return api.post('/api/costs', { key: i.key, value: Number(i.value), city: i.city ?? '*', source: `${String(i.source)}: "${String(i.line)}"`, reason: i.reason ?? 'the Buyer, from a rate card' }, by);
      },
    },
    ...shared,
  ];
}

/** The ERP mapper's tools: an item and the SAP fields code gives it, HomeLane's own ERP hardware list, and a mapping
 *  proposed over code's fields. */
export function erpTools(): Tool[] {
  const get = catalogueTools({}).find((t) => t.name === 'get_item')!;
  const fin = catalogueTools({}).find((t) => t.name === 'finish')!;
  return [
    get,
    {
      name: 'get_erp', description: 'The SAP fields code gives an item (from whether it is made or bought, its unit, GST, the HSN table people keep): each with its basis; an empty one says why.',
      input_schema: { type: 'object', properties: { sku_id: { type: 'string' }, version_id: { type: 'string' } }, required: ['sku_id'] },
      async run(i, { api }) { return api.get('/api/erp/from-item', { sku: String(i.sku_id), ...(i.version_id ? { version: String(i.version_id) } : {}) }); },
    },
    {
      name: 'find_nucleus_erp', description: "HomeLane's own ERP list of hardware in Nucleus (ERP_SKU_Hardware): each part's Nucleus id, name, unit and conversion, found by words.",
      input_schema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
      async run(i, { api }) { return api.get('/api/erp/nucleus', { q: String(i.query) }); },
    },
    {
      name: 'propose_erp', description: "Propose the item's SAP mapping: code's fields, with the ones you fill (an empty one, or one you correct). Each: { value, basis, source, assumed }. A code from general knowledge (an HSN heading) is marked assumed, for a person to confirm.",
      input_schema: { type: 'object', properties: { sku_id: { type: 'string' }, version_id: { type: 'string' }, fields: { type: 'object' } }, required: ['sku_id', 'version_id', 'fields'] },
      async run(i, { api, by, run }) { return api.post('/api/erp/propose', { sku_id: i.sku_id, version_id: i.version_id, fields: i.fields, run }, by); },
    },
    fin,
  ];
}
