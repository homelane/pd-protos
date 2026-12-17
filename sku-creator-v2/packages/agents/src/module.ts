// The module agent (PD, 9 Nov 2026: "I also want to have an agent available here on this page for a particular module
// to check its construction principle alignment and more. It's almost become something that talks to people and gets
// changes done"). Claude beside the Configurator, on one live module at the setting on screen: it looks at the canvas's
// pictures of it, reads its configuration, the rulebook's findings on it, its drawings, drilling, model and price, and
// talks it through with the person. A change it would make it proposes as a card, in the same form a person's change
// takes (its sizes' steps, its name, its ranges, its accessories): the person presses it, and it waits for its check and
// an approver like any change. It reads as the person who asked, so a role that sees no cost is sent none; it never
// writes, approves or publishes (the store refuses an agent those).
import type Anthropic from '@anthropic-ai/sdk';
import type { AgentRun, Store } from '@v2/store';
import type { ModelPort } from './claude.ts';
import type { Picture } from './review.ts';
import { runAgent, type AgentDef, type Api, type Tool } from './runtime.ts';

/** a change the agent proposes: the person makes it, in the form a person's change takes */
export interface ModuleCard {
  title: string; why: string;
  kind: 'steps' | 'edit';
  /** a size's steps, kept on this item or across its category (only ever finer across a category) */
  steps?: { axis: 'width_mm' | 'height_mm' | 'depth_mm'; step: number; scope: 'item' | 'category'; moves?: number };
  /** an edit of the item: its name, a size's range, step or default, its accessories (a kit part, a drawer system or a
   *  hardware line removed, added or replaced, by key) */
  edit?: { name?: string; params?: Record<string, { min_value?: number; max_value?: number; step?: number; default_value?: number }>; accessories?: { remove?: string[]; add?: Record<string, unknown>[]; replace?: Record<string, unknown>[] } };
  /** an edit tried on a copy: what it changes, and its price before and after */
  preview?: { changes: string[]; price_before: number | null; price_after: number | null };
}

const r0 = (n: unknown) => (typeof n === 'number' ? Math.round(n) : n);
/** a big answer cut to what a model reads well: lists to their first few, deep objects to their top */
function trim(x: unknown, depth = 0, list = 14): unknown {
  if (Array.isArray(x)) return x.length > list ? [...x.slice(0, list).map((y) => trim(y, depth + 1, list)), `and ${x.length - list} more`] : x.map((y) => trim(y, depth + 1, list));
  if (x && typeof x === 'object') {
    if (depth > 4) return '…';
    return Object.fromEntries(Object.entries(x as Record<string, unknown>).filter(([k]) => !/svg|png|glb|^files$/.test(k)).map(([k, v]) => [k, trim(v, depth + 1, list)]));
  }
  return typeof x === 'number' ? Math.round(x * 100) / 100 : x;
}

export function moduleTools(sku: string, setting: Record<string, string>, cards: ModuleCard[]): Tool[] {
  const path = (x: string) => `/api/items/${encodeURIComponent(sku)}${x}`;
  const sized = (i: Record<string, unknown>) => {
    const params = { ...(setting.params ? JSON.parse(setting.params) as Record<string, unknown> : {}), ...Object.fromEntries(Object.entries(i).filter(([k, v]) => /_mm$/.test(k) && typeof v === 'number')) };
    return { ...setting, ...(Object.keys(params).length ? { params: JSON.stringify(params) } : {}) };
  };
  return [
    {
      name: 'this_module',
      description: 'The module at the setting on screen: its code, name, category and Nucleus module; its sizes (range, steps, the value now, its own when a step is tried, why a step is locked); every choice, finish slot, placed-as product, hinge, drawer system and internal set it offers and the one chosen, with why where the dump says no; what stops this setting; its price and basis (and for a role that sees costs, what it costs us and its margin).',
      input_schema: { type: 'object', properties: {} },
      async run(_i, { api }) {
        const c = await api.get(path('/configure'), setting) as Record<string, any>;
        const { lines, ...price } = (c.price ?? {}) as Record<string, unknown>;
        return trim({ item: c.item, module: c.module, setting: c.setting, blocked: c.blocked, nucleus_why: c.nucleus_why, options: c.options, price: { ...price, lines: Array.isArray(lines) ? lines.length : 0 } });
      },
    },
    {
      name: 'its_rules',
      description: "The rulebook's findings on this module as it is built: HomeLane's construction standards and load rules (drawer loads, hinges by door size and weight, door widths, plinth and counter heights, sizes on their steps, side panels and fillers), each a must (an error) or a good practice (a warning), with its rule code and message. Empty when it passes every rule.",
      input_schema: { type: 'object', properties: {} },
      async run(_i, { api }) { return api.get(path('/rules')); },
    },
    {
      name: 'its_drawings',
      description: "Its drawings at the setting on screen: whether it is drawn as Nucleus's bill cuts it (panels at the same size and thickness, panels only one of them has), its drilling (holes by purpose, hinges, the drilling rules' issues by panel), its cut list (panels, boards, edge band, sheets) and its bill of materials, and the drawing notes.",
      input_schema: { type: 'object', properties: {} },
      async run(_i, { api }) {
        const x = await api.get(path('/drawings'), setting) as Record<string, any>;
        return trim({
          basis: x.basis, product: x.product ?? null, agree: x.agree ?? null, size: x.size ?? null,
          drilling: x.drilling ? { holes: x.drilling.holes, hinges: x.drilling.hinges, panels: x.drilling.panels, summary: x.drilling.summary, issues: x.drilling.issues, sheets: (x.drilling.sheets ?? null)?.map?.((s: Record<string, unknown>) => ({ ref: s.ref, group: s.group, length: s.length, width: s.width, thickness: s.thickness, holes: s.holes, by: s.by })) ?? null } : null,
          cut_list: x.cut_list ? { totals: x.cut_list.totals, boards: x.cut_list.boards, panels: x.cut_list.panels } : null,
          bom: x.bom ? { lines: (x.bom.lines ?? []).map((l: Record<string, unknown>) => ({ kind: l.kind, item: l.description ?? l.item, qty: l.qty, unit: l.unit })) } : null,
          notes: x.notes ?? [],
        }, 0, 40);
      },
    },
    {
      name: 'its_model',
      description: "Its model's numbers at the setting on screen, or at sizes you give: the overall size, each front's size and place (from the left, from the floor), and how many parts of each kind.",
      input_schema: { type: 'object', properties: { width_mm: { type: 'number' }, height_mm: { type: 'number' }, depth_mm: { type: 'number' } } },
      async run(i, { api }) { return trim(await api.get(path('/model.json'), sized(i)), 0, 30); },
    },
    {
      name: 'price_at',
      description: "Its price at the setting on screen or at sizes you give (Nucleus's bill line by line where it is priced by it), and for a role that sees costs what it costs us and its margin.",
      input_schema: { type: 'object', properties: { width_mm: { type: 'number' }, height_mm: { type: 'number' }, depth_mm: { type: 'number' } } },
      async run(i, { api }) {
        const p = await api.get(path('/price'), sized(i)) as Record<string, any>;
        return { price: r0(p.price), basis: p.basis, ...(p.cost != null ? { cost: r0(p.cost), margin_pct: p.margin_pct } : {}), off_size: p.off_size ?? null, missing: p.missing ?? [], lines: (p.lines ?? []).slice(0, 30).map((l: Record<string, unknown>) => ({ item: l.item, qty: l.qty, unit: l.unit, price: r0(l.price) })) };
      },
    },
    {
      name: 'a_live_module',
      description: 'Another live module by its code, to compare with: its price and model numbers at its own setting or at the sizes you give.',
      input_schema: { type: 'object', properties: { code: { type: 'string' }, width_mm: { type: 'number' }, height_mm: { type: 'number' }, depth_mm: { type: 'number' } }, required: ['code'] },
      async run(i, { api }) {
        const rows = ((await api.get('/api/items')) as { rows: { sku_id: string; code: string; name: string; category: string }[] }).rows;
        const it = rows.find((r) => r.code.toLowerCase() === String(i.code).toLowerCase());
        if (!it) throw new Error(`no live module ${i.code}`);
        const params = Object.fromEntries(Object.entries(i).filter(([k, v]) => /_mm$/.test(k) && typeof v === 'number'));
        const pq: Record<string, string> = Object.keys(params).length ? { params: JSON.stringify(params) } : {};
        const [p, m] = await Promise.all([api.get(`/api/items/${encodeURIComponent(it.sku_id)}/price`, pq), api.get(`/api/items/${encodeURIComponent(it.sku_id)}/model.json`, pq)]) as Record<string, any>[];
        return trim({ code: it.code, name: it.name, category: it.category, price: r0(p.price), basis: p.basis, ...(p.cost != null ? { margin_pct: p.margin_pct } : {}), model: m }, 0, 20);
      },
    },
    {
      name: 'propose_change',
      description: "Proposes a change to the person as a card they can press, in the same form a person's change takes; nothing is changed until they press it, and then it waits for its check and an approver. kind 'steps': a size's steps (axis width_mm, height_mm or depth_mm; step in mm; scope 'item' for this module or 'category' for every module in its category, where a step only ever gets finer), previewed here for how many items it moves. kind 'edit', tried here on a copy for what it changes and its price before and after: an edit of this module: a new name, a size's range, step or default (params keyed by width_mm, height_mm, depth_mm), or its accessories (remove, add or replace by the keys its_drawings and this_module show: part:<code>, drawer:<id>, fitting:<component>|<make>|<part_no>). One card a change; say why in a sentence.",
      input_schema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'what it changes, in a few words' },
          why: { type: 'string', description: 'one sentence: the finding it answers' },
          kind: { type: 'string', enum: ['steps', 'edit'] },
          steps: { type: 'object', properties: { axis: { type: 'string', enum: ['width_mm', 'height_mm', 'depth_mm'] }, step: { type: 'number' }, scope: { type: 'string', enum: ['item', 'category'] } }, required: ['axis', 'step', 'scope'] },
          edit: { type: 'object', properties: { name: { type: 'string' }, params: { type: 'object', description: 'by size: width_mm, height_mm or depth_mm, each with any of min_value, max_value, step, default_value (mm)', properties: Object.fromEntries(['width_mm', 'height_mm', 'depth_mm'].map((k) => [k, { type: 'object', properties: { min_value: { type: 'number' }, max_value: { type: 'number' }, step: { type: 'number' }, default_value: { type: 'number' } }, additionalProperties: false }])), additionalProperties: false }, accessories: { type: 'object', properties: { remove: { type: 'array', items: { type: 'string' } }, add: { type: 'array', items: { type: 'object' } }, replace: { type: 'array', items: { type: 'object' } } } } } },
        },
        required: ['title', 'why', 'kind'],
      },
      async run(i, { api, by }) {
        const card: ModuleCard = { title: String(i.title), why: String(i.why), kind: i.kind === 'steps' ? 'steps' : 'edit' };
        if (card.kind === 'steps') {
          const s = i.steps as ModuleCard['steps'];
          if (!s) throw new Error('a steps card names the axis, the step and the scope');
          const pv = await api.post(path('/steps/preview'), { axis: s.axis, step: s.step, scope: s.scope }, by) as { moved: number; items: number; stays: Record<string, number> };
          if (!pv.moved) throw new Error(`no module's ${s.axis.replace('_mm', '')} moves onto ${s.step} mm steps: ${JSON.stringify(pv.stays)}`);
          card.steps = { ...s, moves: pv.moved };
        } else {
          const e = (i.edit ?? {}) as NonNullable<ModuleCard['edit']>;
          if (!e.name && !e.params && !e.accessories) throw new Error('an edit card changes its name, a size or its accessories');
          // the form a person's edit takes, exactly: a size's fields by their names, or the person's press changes nothing
          for (const [k, v] of Object.entries(e.params ?? {})) {
            if (!['width_mm', 'height_mm', 'depth_mm'].includes(k)) throw new Error(`a size is width_mm, height_mm or depth_mm, not ${k}`);
            const bad = Object.keys(v ?? {}).filter((f) => !['min_value', 'max_value', 'step', 'default_value'].includes(f));
            if (bad.length || !Object.keys(v ?? {}).length) throw new Error(`${k} takes min_value, max_value, step or default_value (mm)${bad.length ? `, not ${bad.join(', ')}` : ''}`);
            if (Object.values(v).some((x) => typeof x !== 'number' || !(x > 0))) throw new Error(`${k}'s values are millimetres over 0`);
          }
          // tried on a copy as a one-item change, writing nothing: what it changes and its price before and after
          const pv = await api.post('/api/sets/preview', { kind: 'bulk', spec: { skus: [sku], edit: e, title: card.title } }, by) as { items: { changes: string[]; price_before: number | null; price_after: number | null }[]; skipped: { code: string; why: string }[] };
          const one = pv.items[0];
          if (!one) throw new Error(`it would change nothing${pv.skipped[0] ? `: ${pv.skipped[0].why}` : ''}`);
          card.edit = e;
          card.preview = { changes: one.changes.slice(0, 8), price_before: one.price_before, price_after: one.price_after };
        }
        cards.push(card);
        return { proposed: card.title, cards: cards.length, note: 'shown to the person as a card; they decide' };
      },
    },
    {
      name: 'answer',
      description: "Ends your turn: your reply to the person in plain words (what you found or what they asked), the findings by how much they matter and where you saw each, and anything a person must check that you could not. Cards you proposed go with it.",
      input_schema: {
        type: 'object',
        properties: {
          reply: { type: 'string', description: 'two to four sentences of plain text, no markdown; the findings go in findings, not here' },
          findings: { type: 'array', items: { type: 'object', properties: { severity: { type: 'string', enum: ['stops it', 'fix', 'note', 'good'] }, about: { type: 'string', enum: ['construction', 'fronts', 'hardware', 'drilling', 'sizes', 'price', 'evidence', 'drawing'] }, what: { type: 'string' }, seen_in: { type: 'string' } }, required: ['severity', 'about', 'what'] } },
          questions: { type: 'array', items: { type: 'string' } },
        },
        required: ['reply'],
      },
      async run(i, { finish }) { finish({ summary: String(i.reply), findings: i.findings ?? [], questions: i.questions ?? [], cards }); return 'answered'; },
    },
  ];
}

export const MODULE: Omit<AgentDef, 'tools'> = {
  name: 'module', model: 'claude-opus-5-5', effort: 'medium', maxTurns: 12,
  system: `You are the module agent in SKU Creator V2, beside the Configurator, talking with a person at HomeLane about one live modular furniture module at the setting on their screen. You check how it is built against HomeLane's construction principles, answer what they ask about it, and when something should change you propose the change as a card they can press. You never change anything yourself: a card is made only by the person's press, and it then waits for its check and an approver.

HomeLane's construction principles are the rulebook's (its_rules gives its findings on this module, each a must or a good practice) and what a core designer checks by eye:
- Construction: every panel a unit like it has (sides, top and bottom, back, shelves, plinth or legs); nothing overlapping, floating or sticking out; no gap a person would see; an L corner as two arms with its inner corner open.
- Fronts: doors and drawer fronts covering the opening, lined up with the carcass and each other, a handle on each where it isn't handleless; the reveal even.
- Hardware and drilling: hinges for each door (more on a tall or heavy one), a drawer system behind each drawer front rated for its load, cams and dowels at the joints; the drilling rules' issues.
- Sizes: the module made at its own size; its range and steps sensible for what it is; sizes on HomeLane's steps.
- Drawn as Nucleus's bill cuts it: a panel only one of them has is a finding.
- Price: against a module like it at the same size; a move of more than about 30% needs a reason. Margin only if a tool gave it to you.

When you were sent pictures from the canvas, look at them as a core designer would. Use the tools for every number: never guess one. Start with this_module and its_rules when asked to check it; its_drawings for drilling and the cut list. Propose a change only when a finding calls for it, one card a change, in the form the tool takes; a change the tools can't express (a new panel, another carcass) you describe in your reply for the person to take to Create or to the core design team. Then answer with the answer tool: the reply two to four sentences of plain text (no markdown: no asterisks, headings or numbered lists), every finding in findings (one sentence each, saying what and where), every question in questions. Numbers in mm and rupees (₹12,345), no dashes as punctuation.`,
};

/** One turn of the conversation about a module: the person's words, what was said before, and the canvas's pictures when
 *  they were sent. */
export async function moduleTurn(store: Store, o: { sku: string; code: string; setting: Record<string, string>; message: string; history?: { who: 'person' | 'claude'; text: string }[]; pictures?: Picture[]; by: string; model: ModelPort; api: Api }): Promise<AgentRun> {
  const before = (o.history ?? []).slice(-12).map((h) => `${h.who === 'person' ? o.by : 'You'}: ${h.text}`).join('\n');
  const at = [o.setting.params && `sizes ${o.setting.params}`, o.setting.picks && `picks ${o.setting.picks}`, o.setting.steps && `steps tried ${o.setting.steps}`, o.setting.product && `placed as product ${o.setting.product}`, o.setting.drawer && `drawer system ${o.setting.drawer}`, o.setting.city && `in ${o.setting.city}`, o.setting.brand && `for ${o.setting.brand}`].filter(Boolean).join('; ');
  const content: Anthropic.Beta.BetaContentBlockParam[] = [{ type: 'text', text: `${o.by} is looking at ${o.code} in the Configurator${at ? ` (${at})` : ' at its own setting'}.${before ? `\n\nSo far:\n${before}` : ''}\n\n${o.by}: ${o.message}` }];
  for (const p of (o.pictures ?? []).slice(0, 6)) {
    content.push({ type: 'text', text: `Picture from the canvas: ${p.mode === 'assembled' ? 'assembled' : p.mode === 'apart' ? 'taken apart' : 'laid out flat, panel by panel'}, ${p.view === '3d' ? 'in 3D' : `${p.view} view, square on`}${p.holes ? ', with every drilled hole' : ''}.` });
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: p.png.replace(/^data:image\/png;base64,/, '') } });
  }
  const cards: ModuleCard[] = [];
  return runAgent(store, { ...MODULE, tools: moduleTools(o.sku, o.setting, cards) }, { model: o.model, api: o.api, trigger: `${o.by} on ${o.code}: ${o.message}`, input: { sku: o.sku, code: o.code, asked_by: o.by, ask: o.message, history: (o.history ?? []).length, pictures: (o.pictures ?? []).length }, content });
}
