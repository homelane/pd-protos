// Create by asking Claude (PD, 7 Nov 2026, docs/app-structure.md): a person says what they need ("a 2-drawer base unit
// 800 wide with pot-and-pan drawers") and Claude answers from what V2 holds of Nucleus's dump. First, whether a live
// module already makes it at a setting: then the answer is that module, set, and nothing is made. Only where none does,
// a new module from the dump: a live module's construction with another live module's fronts, inside both modules'
// sizes. The server decides what may be made (packages/server/src/create.ts), so a part, a size or a price Claude might
// invent is refused, not drafted. A draft waits for the Checker, the core design team's check-in and an approver.
import type Anthropic from '@anthropic-ai/sdk';
import type { AgentRun, Store } from '@v2/store';
import type { ModelPort } from './claude.ts';
import { runAgent, type AgentDef, type Api, type Tool } from './runtime.ts';

type Row = { sku_id: string; code: string; name: string; category: string; kind: string | null; price: number | null; closed?: { why: string } | null };
const words = (q: string) => q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
const setting = { type: 'object', description: 'sizes and choices by key: { width_mm: 800, handle: "bar" }' };
const picks = { type: 'object', description: 'a slot\'s shade by code: { shutter: "cfs-..." }' };

type Conf = {
  item: { code: string; name: string; closed: { why: string } | null };
  blocked: string[]; nucleus_why: string | null; module: { id: number; class: string | null; fronts: number; panels: number } | null;
  options: {
    sizes: { key: string; min: number | null; max: number | null; step: number | null; default: unknown; value: number }[];
    choices: { key: string; value: string; options: { value: string; why: string | null }[] }[];
    slots: { key: string; label: string; own: string | null; finishes: { code: string; name: string; priced: number | null; shades: { code: string; name: string; why: string | null }[] }[] }[];
    products: { id: number; name: string; own: boolean }[];
    drawers: { id: number; name: string; make: string | null; fits: string[]; why: string | null }[];
    drawer_fronts: { name: string; h: number }[];
  };
  price: { price: number | null; missing: string[]; nucleus?: { drawers?: { front: string; name: string }[] } } | null;
};
const confQuery = (i: Record<string, unknown>) => ({
  ...(i.setting ? { params: JSON.stringify(i.setting) } : {}), ...(i.picks ? { picks: JSON.stringify(i.picks) } : {}),
  ...(i.drawer != null ? { drawer: String(i.drawer) } : {}), ...(i.product != null ? { product: String(i.product) } : {}),
});

/** The Create form's fields, as the person fills them on the Create screen (PD, 8 Nov 2026: "the same flow"). */
const formSchema = {
  type: 'object',
  properties: {
    from_sku: { type: 'string', description: 'built like: the live module whose construction (carcass rows and kit) it takes' },
    fronts_from: { type: 'string', description: 'fronts from: the live module of the same kind whose fronts it takes' },
    code: { type: 'string', description: "capitals, digits and dashes in the catalogue's style, no width in it" }, name: { type: 'string' },
    sizes: { type: 'object', description: 'key (width_mm, height_mm, depth_mm) -> { min, max, step, default }, inside both modules\' ranges' },
    shades: { type: 'object', description: 'slot -> default shade code, one its slot offers' }, handle: { type: 'string' },
    reason: { type: 'string', description: "why it is needed: the person's ask, in their words" },
  },
  required: ['from_sku', 'fronts_from', 'code', 'name', 'reason'],
} as const;

export function createTools(): Tool[] {
  return [
    {
      name: 'find_modules', description: "Live Nucleus modules by words in their code, name or category (\"drawer base\", \"wall glass\", \"tall pantry\"): each one's sku_id, code, name, category and price at its own setting. Closed ones are left out.",
      input_schema: { type: 'object', properties: { query: { type: 'string' }, category: { type: 'string', description: 'a category prefix: kitchen, bedroom-wardrobe...' }, limit: { type: 'number' } } },
      async run(i, { api }) {
        const { rows } = await api.get('/api/items') as { rows: Row[] };
        const ws = words(String(i.query ?? ''));
        const hits = rows.filter((r) => r.kind === 'nucleus.module@1' && !r.closed && (!i.category || r.category.startsWith(String(i.category))))
          .map((r) => ({ r, n: ws.filter((w) => `${r.code} ${r.name} ${r.category}`.toLowerCase().includes(w)).length }))
          .filter((x) => !ws.length || x.n > 0).sort((a, b) => b.n - a.n).slice(0, Math.min(40, Number(i.limit ?? 20)));
        return { found: hits.length, modules: hits.map(({ r }) => ({ sku_id: r.sku_id, code: r.code, name: r.name, category: r.category, price: r.price })) };
      },
    },
    {
      name: 'get_module', description: "One live module as the dump makes it: its construction, its fronts (name and Nucleus type: PS plain shutter, DF drawer facia, INF-G glass infill...), the kind of unit it is (base, wall, tall, gola, corner), each size's range and step, its handle options, the finishes each slot offers and can be priced in, the products it can be placed as, and the drawer systems it offers with the fronts each fits.",
      input_schema: { type: 'object', properties: { sku_id: { type: 'string' } }, required: ['sku_id'] },
      async run(i, { api }) {
        const sku = encodeURIComponent(String(i.sku_id));
        const [c, d] = await Promise.all([api.get(`/api/items/${sku}/configure`) as Promise<Conf>, api.get(`/api/items/${sku}`) as Promise<{ item: { module?: { construction: string; front_combo: string; flags: Record<string, boolean>; fronts: { name: string; type: string }[] } } }>]);
        const m = d.item.module;
        const o = c.options;
        return {
          code: c.item.code, name: c.item.name, closed: c.item.closed?.why ?? null, nucleus_module: c.module?.id ?? null,
          construction: m?.construction, front_combo: m?.front_combo, fronts: m?.fronts.map((f) => `${f.name} (${f.type})`),
          kind: m ? Object.entries(m.flags).filter(([k, v]) => v && ['base', 'wall', 'tall', 'gola', 'corner'].includes(k)).map(([k]) => k) : [],
          sizes: o.sizes.map((s) => ({ key: s.key, min: s.min, max: s.max, step: s.step, default: s.default })),
          choices: o.choices.map((x) => ({ key: x.key, default: x.value, options: x.options.map((y) => y.why ? `${y.value} (not priced: ${y.why})` : y.value) })),
          slots: o.slots.map((s) => ({ key: s.key, label: s.label, default_shade: s.own, finishes: s.finishes.map((f) => `${f.code}: ${f.priced ?? 0} of ${f.shades.length} shades priced`) })),
          products: o.products.map((p) => `${p.id} ${p.name}${p.own ? ' (its own)' : ''}`),
          drawer_systems: o.drawers.map((x) => ({ id: x.id, name: x.name, make: x.make, ...(x.why ? { why_not: x.why } : { behind: x.fits }) })),
          price: c.price?.price ?? null, why_no_price: c.nucleus_why,
        };
      },
    },
    {
      name: 'find_shades', description: "A slot's shades by words (\"walnut\", \"grey suede\"), with whether Nucleus can price each on this module: for a default shade the person names.",
      input_schema: { type: 'object', properties: { sku_id: { type: 'string' }, slot: { type: 'string' }, query: { type: 'string' } }, required: ['sku_id', 'slot', 'query'] },
      async run(i, { api }) {
        const c = await api.get(`/api/items/${encodeURIComponent(String(i.sku_id))}/configure`) as Conf;
        const sl = c.options.slots.find((s) => s.key === i.slot);
        if (!sl) return `no slot ${String(i.slot)}: ${c.options.slots.map((s) => s.key).join(', ')}`;
        const ws = words(String(i.query));
        const hits = sl.finishes.flatMap((f) => f.shades.map((s) => ({ ...s, finish: f.code }))).filter((s) => ws.every((w) => `${s.code} ${s.name} ${s.finish}`.toLowerCase().includes(w)));
        return { found: hits.length, shades: hits.slice(0, 30).map((s) => ({ code: s.code, name: s.name, finish: s.finish, priced: !s.why, ...(s.why ? { why_not: s.why } : {}) })) };
      },
    },
    {
      name: 'try_setting', description: 'A live module at a setting, as the Configurator prices it: whether it is made at that setting (and why not), its price, and the drawer system behind each drawer front. Use it to see whether a live module already makes what is asked.',
      input_schema: { type: 'object', properties: { sku_id: { type: 'string' }, setting, picks, drawer: { type: 'number', description: "a drawer system's id from get_module" }, product: { type: 'number' } }, required: ['sku_id'] },
      async run(i, { api }) {
        const c = await api.get(`/api/items/${encodeURIComponent(String(i.sku_id))}/configure`, confQuery(i)) as Conf;
        return {
          code: c.item.code, made_at_this_setting: !c.blocked.length && c.price?.price != null, blocked: c.blocked, why_no_price: c.nucleus_why ?? (c.price?.price == null ? c.price?.missing.slice(0, 3) : null),
          price: c.price?.price ?? null, drawer_fronts: c.options.drawer_fronts.map((f) => `${f.name} ${f.h} mm`),
          drawer_systems_behind: c.price?.nucleus?.drawers?.map((d) => `${d.front}: ${d.name}`) ?? [],
          drawer_systems_that_fit: c.options.drawers.filter((x) => !x.why).map((x) => `${x.id} ${x.name} (${x.make ?? 'make not stated'})`),
        };
      },
    },
    {
      name: 'show_live', description: 'Ends the turn: a live module already makes what is asked, at this setting. The person gets it as a card that opens the Configurator and the Drawings at that setting. Nothing is made.',
      input_schema: { type: 'object', properties: { sku_id: { type: 'string' }, setting, picks, drawer: { type: 'number' }, product: { type: 'number' }, summary: { type: 'string', description: 'what it is and how it answers the ask, in plain words' } }, required: ['sku_id', 'summary'] },
      async run(i, { api, finish }) {
        const c = await api.get(`/api/items/${encodeURIComponent(String(i.sku_id))}/configure`, confQuery(i)) as Conf;
        if (c.blocked.length || c.price?.price == null) throw new Error(`${c.item.code} is not made at that setting: ${[...c.blocked, ...(c.price?.missing ?? [])].slice(0, 3).join('; ') || c.nucleus_why}`);
        finish({ summary: String(i.summary), card: { kind: 'live', sku_id: i.sku_id, code: c.item.code, name: c.item.name, setting: i.setting ?? {}, picks: i.picks ?? {}, drawer: i.drawer ?? null, product: i.product ?? null, price: c.price.price } });
        return 'shown: the person sees it as a card';
      },
    },
    {
      name: 'check_form', description: "The Create form's own Check, as a person presses it: whether the module can be made from the dump as filled in (both modules live and the same kind of unit, not already live, sizes inside both ranges and on the steps, the shade one its slot offers, the handle one it has). Writes nothing. On ok, where each value comes from; else the rule that stops it.",
      input_schema: { type: 'object', properties: { form: formSchema }, required: ['form'] },
      async run(i, { api, by }) { return api.post('/api/create/check', { spec: i.form }, by); },
    },
    {
      name: 'describe_model', description: "What the engine builds for a live module at a setting: its overall size, each front's size and place, its parts by kind.",
      input_schema: { type: 'object', properties: { sku_id: { type: 'string' }, setting }, required: ['sku_id'] },
      async run(i, { api }) { return api.get(`/api/items/${encodeURIComponent(String(i.sku_id))}/model.json`, { ...(i.setting ? { params: JSON.stringify(i.setting) } : {}) }); },
    },
    {
      name: 'fill_form', description: "Ends the turn by filling the Create form for the person, only when no live module makes what is asked: the same fields a person fills (built like, fronts from, code, name, sizes, shade, handle, why), each with why you chose it from V2's stored data. The form is checked first exactly as its Check button does; if the check stops it, you are told why: fix it and call again. The person reviews the form and drafts it themselves.",
      input_schema: {
        type: 'object',
        properties: {
          form: formSchema,
          why: { type: 'object', description: "field -> one sentence: why this value, from which stored module or range (from_sku, fronts_from, code, name, sizes, shades, handle)" },
          summary: { type: 'string', description: 'for the person: what the new module is, what came from which module, and that the form is filled for them to review and draft' },
        },
        required: ['form', 'why', 'summary'],
      },
      async run(i, { api, by, finish }) {
        const c = await api.post('/api/create/check', { spec: i.form }, by) as { ok: boolean; error?: string; evidence?: unknown[] };
        if (!c.ok) throw new Error(`the form's check stops it: ${c.error}`);
        finish({ summary: String(i.summary), form: i.form as Record<string, unknown>, why: i.why as Record<string, string>, evidence: c.evidence ?? [] });
        return 'filled: the person reviews the form and drafts it';
      },
    },
    {
      name: 'answer', description: 'Ends the turn with an answer and nothing made: a question answered, one asked back when the ask is unclear, or why the dump can\'t make what is asked.',
      input_schema: { type: 'object', properties: { reply: { type: 'string' } }, required: ['reply'] },
      async run(i, { finish }) { finish({ summary: String(i.reply) }); return 'answered'; },
    },
  ];
}

export const CREATE: Omit<AgentDef, 'tools'> = {
  name: 'create', model: 'claude-opus-5-5', effort: 'high', maxTurns: 16,
  system: `You help a person create a new module for HomeLane's catalogue in SKU Creator V2. There is one way to create a module: the Create form (built like a live module, fronts from another of the same kind, code, name, sizes, a shade, a handle, why). A person fills it themselves or asks you; you fill the same form, check it with the same Check, and the person reviews it and drafts it. You never draft. Everything you use is V2's stored data from Nucleus's dump (HomeLane's own module platform): live modules, each a construction (its panel rows and kit), fronts (shutters, drawer facias, flaps, glass infills, each with its Nucleus type), sizes with a range and a step, the finishes and shades it can be priced in, and its drawer systems. Prices are Nucleus's, worked out by the engine: never by you.

How you work:
- Read the ask for what it is: the kind of unit (base, wall, tall, loft, wardrobe), its fronts (how many shutters, drawers, glass), its size, its finish, its drawers.
- First, find whether a live module already makes it: find_modules, get_module, then try_setting at the asked size and picks. If one does, end with show_live: nothing new is made for what a live module makes at a setting (a size, a shade, a handle or a drawer system is a setting).
- Only when none does: choose the live module whose construction fits (its kind of unit, carcass and size range) and the live module whose fronts fit, the same kind of unit; set the sizes inside both ranges; name it plainly ("2 Drawer Base Unit with Glass Shutter") with a code in the catalogue's style. check_form it; if the check stops it, read why and fix it. Then fill_form, with why you chose each value from the stored modules.
- If the dump can't make it (no construction or fronts like it, a size outside every range), end with answer and say what is nearest, with its size range.
- Never invent a part, a size, a shade or a price; use only the codes and ids the tools give.
- End every turn with show_live, fill_form or answer. Never two.
- Speak to the person as "you", never by their name. Plain words, short. Sizes in mm, prices in rupees as the tools give them. No dashes as punctuation.`,
};

/** One turn of the conversation: what was said before, then what the person says now. */
export async function createTurn(store: Store, o: { message: string; history?: { who: 'person' | 'claude'; text: string }[]; by: string; model: ModelPort; api: Api; started?: (run: number) => void }): Promise<AgentRun> {
  const before = (o.history ?? []).slice(-12).map((h) => `${h.who === 'person' ? o.by : 'You'}: ${h.text}`).join('\n');
  const content: Anthropic.Beta.BetaContentBlockParam[] = [{ type: 'text', text: `${before ? `Earlier in this conversation:\n${before}\n\n` : ''}${o.by} says: ${o.message}` }];
  return runAgent(store, { ...CREATE, tools: createTools() }, { model: o.model, api: o.api, trigger: `${o.by}: ${o.message}`, input: { ask: o.message, history: (o.history ?? []).length }, content, started: o.started });
}
