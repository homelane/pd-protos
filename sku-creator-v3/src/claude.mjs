// SKU Creator V3: Claude, on SKU Creator V2's key (PD, 11 Dec 2026: "SKU Creator V2's key", cap $250). The key is read
// from ~/.protos/sku-creator-v2.env (or V3_CLAUDE_ENV) only when a call is made; it is never logged, stored or sent
// anywhere but Anthropic's API. Every call's tokens are priced and written to V3's own ledger (.data/claude-spend.jsonl,
// apart from V2's phase 5 ledger), and a call that would pass the cap is not made. Agents propose; they never approve,
// change the live rules or make a loop live (those are a person's, PD's for going live).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SDK = process.env.V3_ANTHROPIC_SDK ?? path.resolve(ROOT, '../SKU Creator V2/node_modules/@anthropic-ai/sdk/index.mjs');
export const KEY_FILE = process.env.V3_CLAUDE_ENV ?? path.join(os.homedir(), '.protos/sku-creator-v2.env');
export const LEDGER = path.join(ROOT, '.data/claude-spend.jsonl');
export const RUNS = path.join(ROOT, '.data/agent-runs');
/** PD's cap for V3's Claude calls, all uses together (11 Dec 2026). An env value may lower it, never raise it. */
export const CAP_USD = Math.min(250, Number(process.env.V3_CLAUDE_CAP_USD ?? 250));
export const MODEL = 'claude-opus-5-5';
/** $ per million tokens: input, output, cache reads, cache writes (as V2's agents price them) */
export const PRICES = {
  'claude-opus-5-5': { in: 4, out: 20, cache_read: 0.2, cache_write: 5 },
  'claude-sonnet-5-5': { in: 2, out: 10, cache_read: 0.2, cache_write: 2.5 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5, cache_read: 0.01, cache_write: 0.125 },
};
/** server tools are billed apart: $10 per 1,000 web searches (fetches carry only their tokens) */
const SEARCH_USD = 0.01;

function readKey() {
  if (!fs.existsSync(KEY_FILE)) return null;
  const m = /^\s*ANTHROPIC_API_KEY\s*=\s*(\S+)\s*$/m.exec(fs.readFileSync(KEY_FILE, 'utf8'));
  return m?.[1] && !m[1].startsWith('<') ? m[1] : null;
}
export const hasKey = () => !!readKey();

export function usageCost(model, u = {}) {
  const p = PRICES[model] ?? PRICES[MODEL];
  const x = { in: u.input_tokens ?? 0, out: u.output_tokens ?? 0, cache_read: u.cache_read_input_tokens ?? 0, cache_write: u.cache_creation_input_tokens ?? 0, searches: u.server_tool_use?.web_search_requests ?? 0 };
  return { ...x, cost: (x.in * p.in + x.out * p.out + x.cache_read * p.cache_read + x.cache_write * p.cache_write) / 1e6 + x.searches * SEARCH_USD };
}
/** everything V3's calls have spent so far, from its ledger */
export function spent() {
  if (!fs.existsSync(LEDGER)) return { usd: 0, calls: 0, byUse: {} };
  const rows = fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const byUse = {};
  for (const r of rows) byUse[r.use] = (byUse[r.use] ?? 0) + r.cost;
  return { usd: rows.reduce((s, r) => s + r.cost, 0), calls: rows.length, byUse };
}
const record = (row) => { fs.mkdirSync(path.dirname(LEDGER), { recursive: true }); fs.appendFileSync(LEDGER, JSON.stringify(row) + '\n'); };

let client = null;
async function api() {
  const key = readKey();
  if (!key) throw new Error(`no key: V3 uses SKU Creator V2's key file (${KEY_FILE.replace(os.homedir(), '~')}), which is not there`);
  if (!client) { const { default: Anthropic } = await import(pathToFileURL(SDK).href); client = new Anthropic({ apiKey: key, maxRetries: 3, timeout: 15 * 60 * 1000 }); }
  return client;
}

/** one model call, priced, recorded and held to the cap (streamed, so long answers do not time out) */
export async function call(params, { use, run = null } = {}) {
  const before = spent().usd;
  if (before + 0.05 > CAP_USD) throw new Error(`spend cap: V3 has spent $${before.toFixed(2)} of its $${CAP_USD}`);
  const c = await api();
  const msg = await c.beta.messages.stream({ model: MODEL, max_tokens: 32000, thinking: { type: 'adaptive' }, ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }).finalMessage();
  const u = usageCost(params.model ?? MODEL, msg.usage);
  record({ at: new Date().toISOString(), use, run, model: msg.model, ...u });
  return { msg, usage: u };
}

const short = (x, n = 3000) => { const s = typeof x === 'string' ? x : JSON.stringify(x); return s && s.length > n ? `${s.slice(0, n)}... (${s.length} characters)` : s; };
const newId = (name) => `${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}-${name}`;
export const runFile = (id) => path.join(RUNS, `${id}.json`);
const save = (r) => { fs.mkdirSync(RUNS, { recursive: true }); fs.writeFileSync(runFile(r.id), JSON.stringify(r, null, 1)); };

/**
 * An agent: Claude with tools, turn by turn, until it calls `finish` or stops. `tools` are { name, description,
 * input_schema, run(input, ctx) }; server tools (web search and fetch) may be passed in `serverTools`. The run, every
 * step and its cost are kept in .data/agent-runs/<id>.json, so the page can follow it.
 */
export async function runAgent({ name, system, content, tools = [], serverTools = [], maxTurns = 40, effort = 'high', use = name, id = newId(name), onStep }) {
  const r = { id, agent: name, started: new Date().toISOString(), state: 'running', steps: [], cost: 0, result: null };
  save(r);
  const step = (s) => { r.steps.push({ at: new Date().toISOString(), ...s }); save(r); onStep?.(s); };
  let finished = null;
  const ctx = { run: id, finish: (x) => { finished = x; } };
  const all = [...tools, { name: 'finish', description: 'End the run with its result: a short summary for the person, and anything it proposes (they decide).', input_schema: { type: 'object', properties: { summary: { type: 'string' }, proposal: { type: 'object', description: 'what is proposed, if anything' } }, required: ['summary'] }, run: (x, c) => { c.finish(x); return 'finished'; } }];
  const messages = [{ role: 'user', content }];
  try {
    for (let turn = 0; turn < maxTurns; turn++) {
      const { msg, usage } = await call({ system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }], tools: [...all.map(({ run, ...t }) => t), ...serverTools], messages, output_config: { effort } }, { use, run: id });
      r.cost += usage.cost;
      const said = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
      step({ kind: 'model', said: short(said), tools: msg.content.filter((b) => b.type === 'tool_use').map((b) => b.name), cost: usage.cost });
      messages.push({ role: 'assistant', content: msg.content }); // the whole turn goes back as it came, thinking and all
      if (msg.stop_reason === 'refusal') throw new Error('Claude declined this request');
      if (msg.stop_reason === 'pause_turn') continue;
      const calls = msg.content.filter((b) => b.type === 'tool_use');
      if (!calls.length) { r.result = finished ?? { summary: said || 'ended without a summary' }; r.state = msg.stop_reason === 'max_tokens' ? 'failed' : 'done'; break; }
      const results = [];
      for (const c of calls) {
        const t = all.find((x) => x.name === c.name);
        let out, error = false;
        try { if (!t) throw new Error(`no tool ${c.name}`); out = await t.run(c.input ?? {}, ctx); } catch (e) { out = `Error: ${e.message}`; error = true; }
        step({ kind: 'tool', name: c.name, input: short(c.input, 600), output: short(Array.isArray(out) ? '(images)' : out, 600), error });
        results.push({ type: 'tool_result', tool_use_id: c.id, content: Array.isArray(out) ? out : typeof out === 'string' ? out : JSON.stringify(out), ...(error ? { is_error: true } : {}) });
      }
      messages.push({ role: 'user', content: results });
      if (finished) { r.result = finished; r.state = 'done'; break; }
    }
    if (r.state === 'running') { r.state = 'stopped'; r.error = `stopped after ${maxTurns} turns`; }
  } catch (e) { r.state = 'failed'; r.error = e.message; }
  r.ended = new Date().toISOString(); save(r);
  return r;
}
