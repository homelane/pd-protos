// The Checker's review (PD, 8 Nov 2026: "there should be an agent (which one of the existing if any) that can help do
// the evaluation of created modules"). The Checker is the agent that grades every draft (code: the rule check, the risk,
// its findings); the Engineer and Create make modules, and a maker never checks its own work. Its review is Claude
// looking at a new module as the core design team does: the canvas's pictures of it (assembled, square on, taken apart,
// laid out with its holes), its drawings against Nucleus's bill, its drilling, its price against the module it was made
// from, and the source of every value. It recommends; it never checks in, sends back or approves (the store refuses an
// agent those), and it reads as the person who asked, so a role that sees no cost is sent none.
import type Anthropic from '@anthropic-ai/sdk';
import type { AgentRun, Store } from '@v2/store';
import type { ModelPort } from './claude.ts';
import { runAgent, type AgentDef, type Api, type Tool } from './runtime.ts';

export interface Picture { view: string; mode: string; holes?: boolean; png: string }
type Draft = { id: number; code: string; name: string; category: string; sku_id: string; version_id: string; from_code: string | null; reason: string | null; risk: string | null; findings: string[];
  evidence: { field: string; value?: unknown; source: string; assumed?: boolean }[]; check: { ok: boolean; stops: string[]; price: number | null; settings: number; finishes: number; priced: number } | null };
const r0 = (n: unknown) => (typeof n === 'number' ? Math.round(n) : n);

export function reviewTools(proposal: number): Tool[] {
  let draft: Draft | null = null;
  const theDraft = async (api: Api) => {
    if (draft) return draft;
    const d = (await api.get('/api/checkin')) as { items: Draft[] };
    draft = d.items.find((x) => x.id === proposal) ?? null;
    if (!draft) throw new Error(`proposal ${proposal} is not in the check-in queue`);
    return draft;
  };
  const q = (o: Record<string, string | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null)) as Record<string, string>;
  return [
    {
      name: 'the_draft',
      description: 'The new module: its code, name, category, the module it was made from, why it was asked for, the rule check (does it pass, what stops it, its price at its own setting, how many settings and finishes priced), the Checker\'s risk grade and findings, and where every value comes from (assumed ones marked).',
      input_schema: { type: 'object', properties: {} },
      async run(_i, { api }) {
        const d = await theDraft(api);
        return { ...d, evidence: d.evidence.slice(0, 50), assumed: d.evidence.filter((e) => e.assumed).map((e) => e.field) };
      },
    },
    {
      name: 'its_drawings',
      description: 'Its drawings at its own setting: whether it is drawn as Nucleus\'s bill cuts it (panels at the same size and thickness, panels the bill has and the drawing doesn\'t, and the other way round), its drilling (holes by purpose, hinges, issues the drilling rules found), its cut list (panels, board area, sheets, by board) and its bill of materials, and the drawing notes.',
      input_schema: { type: 'object', properties: {} },
      async run(_i, { api }) {
        const d = await theDraft(api);
        const x = await api.get(`/api/items/${encodeURIComponent(d.sku_id)}/drawings`, q({ version: d.version_id })) as Record<string, any>;
        return {
          basis: x.basis, product: x.product ?? null, agree: x.agree ?? null,
          drilling: x.drilling ? { holes: x.drilling.holes, hinges: x.drilling.hinges, panels: x.drilling.panels, summary: x.drilling.summary, issues: x.drilling.issues } : null,
          cut_list: x.cut_list ? { totals: x.cut_list.totals, boards: x.cut_list.boards ?? null, panels: (x.cut_list.rows ?? x.cut_list.panels ?? []).slice?.(0, 40) ?? null } : null,
          bom: x.bom ? { coded: x.bom.coded, of: x.bom.of, lines: (x.bom.lines ?? []).slice(0, 40).map((l: Record<string, unknown>) => ({ kind: l.kind, item: l.item ?? l.name, qty: l.qty, unit: l.unit })) } : null,
          notes: x.notes ?? [],
        };
      },
    },
    {
      name: 'its_model',
      description: 'Its model\'s numbers at its own setting or at sizes you give: the overall size, each front\'s size and place (from the left, from the floor), and how many parts of each kind.',
      input_schema: { type: 'object', properties: { width_mm: { type: 'number' }, height_mm: { type: 'number' }, depth_mm: { type: 'number' } } },
      async run(i, { api }) {
        const d = await theDraft(api);
        const params = Object.fromEntries(Object.entries(i).filter(([k, v]) => /_mm$/.test(k) && typeof v === 'number'));
        return api.get(`/api/items/${encodeURIComponent(d.sku_id)}/model.json`, q({ version: d.version_id, params: Object.keys(params).length ? JSON.stringify(params) : undefined }));
      },
    },
    {
      name: 'price_at',
      description: 'Its price at a size (Nucleus\'s bill at that size, line by line), and for a role that sees costs what it costs us and its margin. Leave the sizes out for its own setting.',
      input_schema: { type: 'object', properties: { width_mm: { type: 'number' }, height_mm: { type: 'number' }, depth_mm: { type: 'number' } } },
      async run(i, { api }) {
        const d = await theDraft(api);
        const params = Object.fromEntries(Object.entries(i).filter(([k, v]) => /_mm$/.test(k) && typeof v === 'number'));
        const p = await api.get(`/api/items/${encodeURIComponent(d.sku_id)}/price`, q({ version: d.version_id, params: Object.keys(params).length ? JSON.stringify(params) : undefined })) as Record<string, any>;
        return { price: r0(p.price), basis: p.basis, ...(p.cost != null ? { cost: r0(p.cost), margin_pct: p.margin_pct } : {}), missing: p.missing ?? [], lines: (p.lines ?? []).slice(0, 40).map((l: Record<string, unknown>) => ({ item: l.item, qty: l.qty, unit: l.unit, price: r0(l.price) })) };
      },
    },
    {
      name: 'a_live_module',
      description: 'A live module by its code (the one it was made from, or another to compare with): its price and model numbers at its own setting or at the sizes you give.',
      input_schema: { type: 'object', properties: { code: { type: 'string' }, width_mm: { type: 'number' }, height_mm: { type: 'number' }, depth_mm: { type: 'number' } }, required: ['code'] },
      async run(i, { api }) {
        const rows = ((await api.get('/api/items')) as { rows: { sku_id: string; code: string; name: string; category: string }[] }).rows;
        const it = rows.find((r) => r.code.toLowerCase() === String(i.code).toLowerCase());
        if (!it) throw new Error(`no live module ${i.code}`);
        const params = Object.fromEntries(Object.entries(i).filter(([k, v]) => /_mm$/.test(k) && typeof v === 'number'));
        const pq = q({ params: Object.keys(params).length ? JSON.stringify(params) : undefined });
        const [p, m] = await Promise.all([api.get(`/api/items/${encodeURIComponent(it.sku_id)}/price`, pq), api.get(`/api/items/${encodeURIComponent(it.sku_id)}/model.json`, pq)]) as Record<string, any>[];
        return { code: it.code, name: it.name, category: it.category, price: r0(p.price), basis: p.basis, ...(p.cost != null ? { margin_pct: p.margin_pct } : {}), model: m };
      },
    },
    {
      name: 'report',
      description: 'Ends the review with what you recommend to the core design team: check it in, send it back, or look closer at named things; each finding with how much it matters, what it is about, what you saw and where (a picture, a drawing, a number). You recommend; a person decides.',
      input_schema: {
        type: 'object',
        properties: {
          verdict: { type: 'string', enum: ['check in', 'send back', 'look closer'] },
          summary: { type: 'string', description: 'two or three sentences: the module, what you found, what you recommend' },
          findings: {
            type: 'array', items: {
              type: 'object', properties: {
                severity: { type: 'string', enum: ['stops it', 'fix', 'note'] },
                about: { type: 'string', enum: ['construction', 'fronts', 'hardware', 'drilling', 'sizes', 'price', 'evidence', 'drawing'] },
                what: { type: 'string' }, seen_in: { type: 'string', description: 'the picture, drawing or number it was seen in' },
              }, required: ['severity', 'about', 'what'],
            },
          },
          questions: { type: 'array', items: { type: 'string' }, description: 'what a person should check or answer that you could not' },
        },
        required: ['verdict', 'summary', 'findings'],
      },
      async run(i, { finish }) { finish({ verdict: i.verdict, summary: i.summary, findings: i.findings ?? [], questions: i.questions ?? [] }); return 'reported'; },
    },
  ];
}

export const REVIEW: Omit<AgentDef, 'tools'> = {
  name: 'checker', model: 'claude-opus-5-5', effort: 'high', maxTurns: 10,
  system: `You are the Checker in SKU Creator V2, reviewing a new modular furniture module for HomeLane's core design team before they check it in. The Engineer, Create or a person made it, usually from a live Nucleus module's construction and another's fronts; you did not make it, and you never check in, send back or approve: you recommend, a person decides.

You are given pictures of it from V2's canvas: assembled in 3D, square on (front, side, plan), taken apart, and laid out flat panel by panel with every drilled hole. Look at them as a core designer would, and read its numbers with the tools.

What to look for:
- Construction: every panel where a unit like it has one; nothing sticking out, overlapping or floating; no gaps a person would see; the back, the shelves and the plinth or legs where they belong; an L corner as two arms with its inner corner open.
- Fronts: doors and drawer fronts covering the opening, lined up with the carcass and each other, the handle on each and on the right side; the reveal even.
- Hardware and drilling: hinges for each door (more on a tall or heavy one), a drawer system behind each drawer front, cams and dowels at the joints; the drilling rules' issues.
- Drawn against the bill: panels drawn as Nucleus's bill cuts them; a panel only one of them has is a finding.
- Sizes: its range and steps sensible for what it is; its own size inside the range.
- Price: against the module it was made from at the same size (a_live_module with the from code); a move over about 30% needs a reason. Margin only if a tool gave it to you.
- Evidence: every value from a source; an assumed one is a finding for a person to confirm.

How you work: the_draft first, then its_drawings, then the pictures and the other tools as you need them. Only what the tools and pictures show: never guess a number. Then report: "check in" when nothing stops it and nothing needs fixing, "send back" when something stops it or must be fixed first, "look closer" when a person must check something you could not. Plain words, numbers in mm and rupees (₹12,345), no dashes as punctuation, each finding one sentence saying what and where.`,
};

/** One review of a new module, from the canvas's pictures and its numbers. */
export async function reviewTurn(store: Store, o: { proposal: number; code: string; pictures: Picture[]; by: string; model: ModelPort; api: Api }): Promise<AgentRun> {
  const content: Anthropic.Beta.BetaContentBlockParam[] = [{ type: 'text', text: `Review the new module ${o.code} (proposal #${o.proposal}) for ${o.by}, from the core design team's check-in. ${o.pictures.length} pictures of it from V2's canvas follow, each named.` }];
  for (const p of o.pictures.slice(0, 8)) {
    const data = p.png.replace(/^data:image\/png;base64,/, '');
    content.push({ type: 'text', text: `Picture: ${p.mode === 'assembled' ? 'assembled' : p.mode === 'apart' ? 'taken apart' : 'laid out flat, panel by panel'}, ${p.view === '3d' ? 'in 3D' : `${p.view} view, square on`}${p.holes ? ', with every drilled hole (the boards see-through)' : ''}.` });
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/png', data } });
  }
  return runAgent(store, { ...REVIEW, tools: reviewTools(o.proposal) }, { model: o.model, api: o.api, trigger: `review of proposal ${o.proposal} for ${o.by}`, input: { proposal: o.proposal, code: o.code, asked_by: o.by, pictures: o.pictures.map((p) => `${p.mode} ${p.view}${p.holes ? ' holes' : ''}`) }, content });
}
