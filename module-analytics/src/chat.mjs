// Module Analytics: a chat that finds modules (PD, 16 Dec 2026: "build it on this Mac, $50 cap"; "It should use only Haiku
// as the model behind it"). Claude Haiku reads the question and the conversation so far, looks modules up with two tools
// over this app's own search and descriptions (src/search.mjs, src/describe.mjs), and answers in a few lines with the
// modules that fit. It only reads: it sees each module's description and facts, never a price or a markup, and it changes
// nothing. V2's key (PD's pick for this app, 25 Nov 2026) through V2's own client, never printed or stored. Every call
// and its cost goes in this app's ledger (.data/claude-spend.jsonl, marked chat), and the chat stops at its cap: $50 in
// all, PD's (MA_CHAT_CAP_USD). This Mac only: the server offers it only with the sign-in off, and the Vercel build
// leaves this file out.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const MODEL = 'claude-haiku-5-5'; // PD: Haiku only
export const CAP = Number(process.env.MA_CHAT_CAP_USD ?? 50);
export const SPEND = process.env.MA_SPEND ?? path.resolve(import.meta.dirname, '../.data/claude-spend.jsonl');
const V2_CLIENT = path.resolve(import.meta.dirname, '../../SKU Creator V2/packages/agents/src/claude.ts');
const MAX_CALLS = 6; // tool rounds a question may take
const HISTORY = 8; // the last turns of the conversation sent with a question

/** what the chat has spent so far (only its own calls in the shared ledger) */
export function chatSpent(file = SPEND) {
  if (!fs.existsSync(file)) return 0;
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.chat).reduce((s, e) => s + e.cost, 0);
}

export const SYSTEM = `You help people at HomeLane and DesignCafe find modules in the Nucleus module catalogue (5,078 modules: kitchen base, wall and tall units, wardrobes, lofts, TV units, puja units and more).

How to work:
- Always look modules up with find_modules before answering; never answer from memory. Use get_module for a module's full description when you need to check or compare details.
- Search with short, plain queries (for example "2 drawer gola base", "sink unit 900 wide", "tall pantry"). Try another phrasing or a broader one if the first finds nothing fitting. A query can name a brand (HL, DC), "old" for modules no longer live, sizes in mm, and counts of drawers or doors.
- Answer only from what the tools return. If nothing fits, say so plainly and suggest the nearest thing found or what to ask instead. Never invent a module, a size or a fact.
- Never discuss prices, costs or markups: you do not have them.
- Write plain text: no markdown, no bold, no bullets, no headings.
- Keep the answer short: one to four sentences on what fits and why, naming modules by their code (for example Gola-B3DR). Say when HomeLane and DesignCafe both have one.
- The person may refer to modules from earlier in the conversation ("the DC one", "the second one"); use the conversation to work out which.
- End with one line, exactly: MODULES: followed by the Nucleus ids of the modules you recommend, best first, comma separated (at most 8), or MODULES: none.`;

export const TOOLS = [
  { name: 'find_modules', description: 'Search the module catalogue in plain words. Returns the best matches with their Nucleus id, code, brand, status, type, sizes, homes last year and a description written from the module\'s own data.', input_schema: { type: 'object', properties: { query: { type: 'string', description: 'plain words, e.g. "3 drawer gola base unit DC 600 wide"' }, limit: { type: 'integer', minimum: 1, maximum: 15, description: 'how many to return, 8 by default' } }, required: ['query'] } },
  { name: 'get_module', description: 'One module in full by its Nucleus id: its description, sizes, uses, twin in the other brand, status and dates.', input_schema: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] } },
];

/** run one question: ctx gives find(query, limit) and get(id), each returning plain data */
export async function ask({ question, history = [], ctx, api, spendFile = SPEND, cap = CAP }) {
  const before = chatSpent(spendFile);
  if (before >= cap - 0.01) return { refused: `The chat has reached its $${cap} cap ($${before.toFixed(2)} spent). Raising it is PD's call (MA_CHAT_CAP_USD).`, spent: before, cap };
  const messages = [];
  for (const t of history.slice(-HISTORY)) {
    messages.push({ role: 'user', content: String(t.q ?? '').slice(0, 2000) });
    messages.push({ role: 'assistant', content: `${String(t.a ?? '').slice(0, 2000)}\nMODULES: ${(t.ids ?? []).join(', ') || 'none'}` });
  }
  messages.push({ role: 'user', content: String(question).slice(0, 2000) });
  let cost = 0, calls = 0, text = '';
  const seen = new Map(); // id -> module row, from what the tools returned
  for (;;) {
    if (before + cost >= cap - 0.01) { text = text || `Stopped: the chat reached its $${cap} cap.`; break; }
    const res = await api.create({ model: MODEL, max_tokens: 1200, system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }], tools: TOOLS, messages });
    calls++;
    const { usageOf } = await client();
    const u = usageOf(MODEL, res.usage);
    cost += u.cost;
    fs.appendFileSync(spendFile, `${JSON.stringify({ at: new Date().toISOString(), chat: true, model: res.model ?? MODEL, in: u.in, out: u.out, cache_read: u.cache_read, cache_write: u.cache_write, cost: +u.cost.toFixed(6) })}\n`);
    messages.push({ role: 'assistant', content: res.content });
    const uses = res.content.filter((b) => b.type === 'tool_use');
    text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    if (res.stop_reason !== 'tool_use' || !uses.length) break;
    if (calls >= MAX_CALLS) { text = text || 'I could not settle on an answer in a few searches; try asking more specifically.'; break; }
    const results = [];
    for (const b of uses) {
      let out;
      try {
        if (b.name === 'find_modules') { out = ctx.find(String(b.input?.query ?? ''), Math.min(Number(b.input?.limit ?? 8), 15)); for (const r of out.rows) seen.set(r.id, r); }
        else if (b.name === 'get_module') { out = ctx.get(Number(b.input?.id)); if (out?.id) seen.set(out.id, out); }
        else out = { error: `no tool ${b.name}` };
      } catch (e) { out = { error: e.message }; }
      results.push({ type: 'tool_result', tool_use_id: b.id, content: JSON.stringify(out ?? { error: 'not found' }) });
    }
    messages.push({ role: 'user', content: results });
  }
  // the modules named on the last line, kept only if the tools really returned them
  const line = /MODULES:\s*([^\n]*)\s*$/i.exec(text);
  const ids = line ? [...new Set((line[1].match(/\d+/g) ?? []).map(Number))].filter((id) => seen.has(id) || ctx.get(id)?.id).slice(0, 8) : [];
  const answer = text.replace(/\n?MODULES:[^\n]*\s*$/i, '').replace(/\*\*|__|^#+\s*/gm, '').trim();
  return { answer, ids, cost: +cost.toFixed(5), calls, spent: +(before + cost).toFixed(4), cap, model: MODEL };
}

let _client = null;
/** V2's client (plain Node loads its TypeScript), once */
export async function client() {
  _client ??= await import(pathToFileURL(V2_CLIENT).href);
  return _client;
}
export async function liveApi() { return (await client()).claude(); }
