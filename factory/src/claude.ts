// Claude for the planner's agents (the verifier, the nesting agent): one key, one spend log, one cap. The key is the Claude
// key in ~/.protos/claude.env (ANTHROPIC_API_KEY), read here and never printed. Every call is logged with its agent,
// tokens and cost in .data/verifier-spend.jsonl, and no call starts once that log reaches the cap
// (FACTORY_VERIFIER_CAP_USD, $10 by default: PD's, 12 Nov 2026).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Anthropic from '../../SKU Creator V2/node_modules/@anthropic-ai/sdk/index.mjs';
import { ROOT } from './paths.ts';

export const MODEL = 'claude-opus-5-5';
const PRICE = { input: 4 / 1e6, output: 20 / 1e6, cache_read: 0.2 / 1e6 };
export const SPEND = path.join(ROOT, '.data', 'verifier-spend.jsonl');
export const CAP = () => Number(process.env.FACTORY_VERIFIER_CAP_USD ?? 10);

function key() {
  if (process.env.ANTHROPIC_API_KEY) return;
  const f = path.join(os.homedir(), '.protos', 'claude.env');
  if (!fs.existsSync(f)) throw new Error(`No Claude key: put ANTHROPIC_API_KEY=... in ${f}.`);
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) { const m = line.match(/^\s*ANTHROPIC_API_KEY\s*=\s*(.+?)\s*$/); if (m) process.env.ANTHROPIC_API_KEY = m[1].replace(/^['"]|['"]$/g, ''); }
  if (!process.env.ANTHROPIC_API_KEY) throw new Error(`No ANTHROPIC_API_KEY line in ${f}.`);
}
export const spent = () => (fs.existsSync(SPEND) ? fs.readFileSync(SPEND, 'utf8').trim().split('\n').filter(Boolean).reduce((a, l) => a + (JSON.parse(l).usd ?? 0), 0) : 0);

/** One call with a fixed answer shape (structured output), streamed, logged and capped. */
export async function ask<T>(o: { agent: string; about: string; system: string; user: string; schema: object; effort?: 'low' | 'medium' | 'high'; maxTokens?: number }) {
  key();
  const before = spent();
  if (before >= CAP()) throw new Error(`The planner's agents have spent $${before.toFixed(2)} of their $${CAP()} cap (${SPEND}); raising FACTORY_VERIFIER_CAP_USD is PD's call.`);
  const client = new Anthropic();
  const stream = client.beta.messages.stream({
    model: MODEL, max_tokens: o.maxTokens ?? 64000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: o.system,
    output_config: { effort: o.effort ?? 'high', format: { type: 'json_schema', schema: o.schema } },
    messages: [{ role: 'user', content: o.user }],
  } as unknown as Parameters<typeof client.beta.messages.stream>[0]);
  const msg = await stream.finalMessage();
  const u = msg.usage as { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null };
  const usd = u.input_tokens * PRICE.input + u.output_tokens * PRICE.output + (u.cache_read_input_tokens ?? 0) * PRICE.cache_read;
  fs.mkdirSync(path.dirname(SPEND), { recursive: true });
  fs.appendFileSync(SPEND, JSON.stringify({ at: new Date().toISOString(), agent: o.agent, scenario: o.about, model: msg.model, input: u.input_tokens, output: u.output_tokens, usd: Math.round(usd * 10000) / 10000 }) + '\n');
  if (msg.stop_reason === 'refusal') throw new Error(`The ${o.agent} declined ${o.about}.`);
  if (msg.stop_reason === 'max_tokens') throw new Error(`The ${o.agent} ran out of room on ${o.about}.`);
  const text = msg.content.map((b: { type: string; text?: string }) => (b.type === 'text' ? b.text ?? '' : '')).join('');
  return { model: msg.model as string, usd, tokens: { input: u.input_tokens, output: u.output_tokens }, result: JSON.parse(text) as T };
}
