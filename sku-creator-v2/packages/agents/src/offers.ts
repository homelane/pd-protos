// Finishes offered by rule, by conversation (PD, 5 Nov 2026: "enable it via conversation"). A person says what they want
// offered or withheld ("offer veneer on every kitchen shutter", "no glass in the lofts"); the agent reads the rules and
// the names they can use, previews the change over the whole catalogue and proposes it. It never writes: what it
// proposes comes back as a card, and the person puts it in New with one press, under their own name and role. A question
// gets an answer and no card.
import type Anthropic from '@anthropic-ai/sdk';
import type { AgentRun, Store } from '@v2/store';
import type { ModelPort } from './claude.ts';
import { runAgent, type AgentDef, type Api, type Tool } from './runtime.ts';

type Rule = { name: string; on?: boolean; action: 'offer' | 'withhold'; finishes: string[]; shades?: string[]; where: Record<string, string[]>; note?: string };
type Change = { id: string; rule: Rule | null };
const words = (q: string) => q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);

const ruleObject = {
  type: 'object',
  description: 'the rule whole, as it should be after the change',
  properties: {
    name: { type: 'string', description: 'what it does, in plain words: "Kitchen shutters offer veneer"' },
    on: { type: 'boolean' },
    action: { type: 'string', enum: ['offer', 'withhold'] },
    finishes: { type: 'array', items: { type: 'string' }, description: 'finish codes from offer_rules' },
    shades: { type: 'array', items: { type: 'string' }, description: 'only these shades of those finishes (codes from find_shades); leave out for every shade' },
    where: {
      type: 'object', description: 'what it reaches; a list left out reaches everything',
      properties: {
        categories: { type: 'array', items: { type: 'string' }, description: 'category prefixes: kitchen, bedroom-wardrobe, furniture.beds' },
        slots: { type: 'array', items: { type: 'string' }, description: 'slot keys from offer_rules: shutter, carcass, body...' },
        substrates: { type: 'array', items: { type: 'string' }, description: 'the board under the slot: hdhmr, bwr-plywood' },
        items: { type: 'array', items: { type: 'string' }, description: 'these item codes only' },
        except: { type: 'array', items: { type: 'string' }, description: 'never these item codes' },
      },
    },
    note: { type: 'string' },
  },
  required: ['name', 'action', 'finishes', 'where'],
};
const ruleSchema = { anyOf: [ruleObject, { type: 'null', description: 'takes the rule out' }] };
const changesSchema = {
  type: 'array' as const,
  description: 'each rule added, changed or taken out: { id, rule }. Keep an existing rule\'s id to change it; a new id (lower case, digits, dashes) adds one',
  items: { type: 'object', properties: { id: { type: 'string' }, rule: ruleSchema }, required: ['id', 'rule'] },
};

export function offersTools(): Tool[] {
  return [
    {
      name: 'offer_rules',
      description: 'The finish rules held now (New\'s if one is open, else Latest\'s), each with what it reaches; the slot keys items have, the categories and the finishes, with their codes. Read it first.',
      input_schema: { type: 'object', properties: {} },
      async run(_i, { api }) {
        const r = await api.get('/api/offers') as { version: { id: string; state: string }; rules: (Rule & { id: string; reach?: { items: number; added: number; withheld: number } })[]; known: { slots: { key: string; items: number; labels: string[]; substrates: string[] }[]; categories: { key: string; items: number }[]; finishes: { code: string; name: string; shades: number }[] } };
        return {
          held_in: `${r.version.id} (${r.version.state})`,
          rules: r.rules.map(({ reach, ...x }) => ({ ...x, reaches_items: reach?.items ?? 0, adds: reach?.added ?? 0, takes_away: reach?.withheld ?? 0 })),
          slots: r.known.slots.map((s) => `${s.key}: ${s.items} items (${s.labels.join(' / ')})${s.substrates.length ? `, on ${s.substrates.join(', ')}` : ''}`),
          categories: r.known.categories.map((c) => `${c.key} (${c.items})`),
          finishes: r.known.finishes.map((f) => `${f.code}: ${f.name}, ${f.shades} shades`),
        };
      },
    },
    {
      name: 'find_shades',
      description: 'Shades by words in their name, code, vendor, family or finish ("merino silk", "walnut veneer"): up to 40, with their finish. For a rule that offers some shades only.',
      input_schema: { type: 'object', properties: { query: { type: 'string' }, finish: { type: 'string', description: 'a finish code to keep to' } }, required: ['query'] },
      async run(i, { api }) {
        const all = await api.get('/api/masters', { kind: 'shade' }) as { code: string; state: string; data: { name: string; finish_code?: string; vendor?: string | null; family?: string | null } }[];
        const ws = words(String(i.query));
        const hits = all.filter((m) => m.state !== 'discontinued' && (!i.finish || m.data.finish_code === i.finish) && ws.every((w) => `${m.code} ${m.data.name} ${m.data.vendor ?? ''} ${m.data.family ?? ''} ${m.data.finish_code ?? ''}`.toLowerCase().includes(w)));
        return { found: hits.length, shades: hits.slice(0, 40).map((m) => ({ code: m.code, name: m.data.name, finish: m.data.finish_code, vendor: m.data.vendor ?? null, family: m.data.family ?? null, state: m.state })) };
      },
    },
    {
      name: 'preview',
      description: 'What a set of changes would do over every live item, writing nothing: items that gain or lose a finish, by rule; and any finish newly offered that an item can\'t be priced in (that would stop the publish). Preview before you propose.',
      input_schema: { type: 'object', properties: { changes: changesSchema }, required: ['changes'] },
      async run(i, { api, by }) {
        const r = await api.post('/api/offers/preview', { changes: i.changes as Change[] }, by) as { items: number; added: number; withheld: number; changed: { code: string; slot: string; added: string[]; withheld: string[] }[]; unpriced: { code: string; slot: string; finish: string; why: string }[]; rules: Record<string, { items: number; added: number; withheld: number }> };
        return { items_changed: r.items, finishes_added: r.added, finishes_taken_away: r.withheld, by_rule: r.rules, sample: r.changed.slice(0, 15), unpriced: r.unpriced.slice(0, 10), unpriced_count: r.unpriced.length };
      },
    },
    {
      name: 'propose',
      description: 'Ends the turn with the changes for the person to put in New with one press. Say in summary what changes, in plain words, with the counts the preview gave. Propose only what you previewed.',
      input_schema: { type: 'object', properties: { summary: { type: 'string' }, changes: changesSchema }, required: ['summary', 'changes'] },
      async run(i, { api, by, finish }) {
        const changes = i.changes as Change[];
        const p = await api.post('/api/offers/preview', { changes }, by) as { items: number; added: number; withheld: number; unpriced: unknown[] };
        finish({ summary: String(i.summary), changes, preview: { items: p.items, added: p.added, withheld: p.withheld, unpriced: p.unpriced.length } });
        return 'proposed: the person sees it as a card and decides';
      },
    },
    {
      name: 'answer',
      description: 'Ends the turn with an answer and no change: a question answered, or a question back when what is asked is not clear.',
      input_schema: { type: 'object', properties: { reply: { type: 'string' } }, required: ['reply'] },
      async run(i, { finish }) { finish({ summary: String(i.reply) }); return 'answered'; },
    },
  ];
}

export const OFFERS: Omit<AgentDef, 'tools'> = {
  name: 'offers', model: 'claude-opus-5-5', effort: 'medium', maxTurns: 10,
  system: `You keep the finish rules of HomeLane's catalogue in SKU Creator V2, in conversation with a person on its Offers screen.

A rule says which finishes the slots of which items offer (action "offer") or withhold ("withhold"). Each item has slots (shutter, carcass, body, legs...), each with its own list of finishes; a rule reaches every live item that matches it, now and later, and adds to or takes from that list. Offers apply first, then withholds. A rule reaches by category prefix, slot key, the board under the slot, and item codes (only these, or never these); a list left out reaches everything. A rule may offer only some shades of a finish.

How you work:
- Read offer_rules first. Use only the slot keys, categories and finish codes it gives; find_shades for shade codes. Never invent a name.
- Change an existing rule (keep its id) rather than add one that overlaps it. Give each rule whole, as it should be after the change.
- Preview before you propose. If a finish newly offered can't be priced in some items, say so in the summary, and propose without them (an except list or a narrower rule) unless the person asked for it as it is.
- End every turn with propose (a change) or answer (a question answered, or one asked back when the ask is unclear). Never both.
- You never write: the person puts what you propose in New with one press, an approver publishes it. So a summary says what the change would do ("This rule would take glass off..."), never that you made it.
- Speak to the person as "you", never by their name.
- Plain words, short. Say counts: how many items gain or lose which finish. No dashes as punctuation.`,
};

/** One turn of the conversation: what was said before, then what the person says now. */
export async function offersTurn(store: Store, o: { message: string; history?: { who: 'person' | 'claude'; text: string }[]; by: string; model: ModelPort; api: Api }): Promise<AgentRun> {
  const before = (o.history ?? []).slice(-12).map((h) => `${h.who === 'person' ? o.by : 'You'}: ${h.text}`).join('\n');
  const content: Anthropic.Beta.BetaContentBlockParam[] = [{ type: 'text', text: `${before ? `Earlier in this conversation:\n${before}\n\n` : ''}${o.by} says: ${o.message}` }];
  return runAgent(store, { ...OFFERS, tools: offersTools() }, { model: o.model, api: o.api, trigger: `${o.by}: ${o.message}`, input: { ask: o.message, history: (o.history ?? []).length }, content });
}
