// Claude for V2's agents. The key is V2's own (PD, 4 Nov 2026: its own file, not the one AI Showcase and Business
// Intelligence share), read from ~/.protos/sku-creator-v2.env (or V2_CLAUDE_ENV) when an agent runs; it is never
// logged, stored or sent anywhere but Anthropic's API. Each call's tokens are priced here, so a run can stop at its cap.
// Server-side fallbacks are on ("default"): a request Claude declines on safety grounds is retried on the model the API
// picks for that category, inside the same call.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';

export type Model = 'claude-opus-5-5' | 'claude-sonnet-5-5' | 'claude-haiku-5-5';
/** $ per million tokens: input, output, cache reads, cache writes (5 minutes: 1.25 times input) */
export const PRICES: Record<Model, { in: number; out: number; cache_read: number; cache_write: number }> = {
  'claude-opus-5-5': { in: 4, out: 20, cache_read: 0.2, cache_write: 5 },
  'claude-sonnet-5-5': { in: 2, out: 10, cache_read: 0.2, cache_write: 2.5 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5, cache_read: 0.01, cache_write: 0.125 },
};

export interface Usage { in: number; out: number; cache_read: number; cache_write: number; cost: number }
export function usageOf(model: string, u: Anthropic.Beta.BetaUsage): Usage {
  const p = PRICES[model as Model] ?? PRICES['claude-opus-5-5'];
  const x = { in: u.input_tokens ?? 0, out: u.output_tokens ?? 0, cache_read: u.cache_read_input_tokens ?? 0, cache_write: u.cache_creation_input_tokens ?? 0 };
  return { ...x, cost: (x.in * p.in + x.out * p.out + x.cache_read * p.cache_read + x.cache_write * p.cache_write) / 1e6 };
}

export type CreateParams = Omit<Anthropic.Beta.MessageCreateParamsNonStreaming, 'betas' | 'fallbacks'>;
/** What the runtime calls: the real API, or a script of answers in tests. */
export interface ModelPort { readonly name: string; create(p: CreateParams): Promise<Anthropic.Beta.BetaMessage> }

export const KEY_FILE = process.env.V2_CLAUDE_ENV ?? path.join(os.homedir(), '.protos/sku-creator-v2.env');
function readKey(): string | null {
  if (!fs.existsSync(KEY_FILE)) return null;
  const m = /^\s*ANTHROPIC_API_KEY\s*=\s*(\S+)\s*$/m.exec(fs.readFileSync(KEY_FILE, 'utf8'));
  return m?.[1] && !m[1].startsWith('<') ? m[1] : null;
}
export const hasKey = () => !!readKey();

/** The real API, with V2's key; null when its key file is not there yet. */
export function claude(): ModelPort | null {
  const apiKey = readKey();
  if (!apiKey) return null;
  const client = new Anthropic({ apiKey, maxRetries: 3, timeout: 10 * 60 * 1000 });
  return {
    name: 'anthropic',
    async create(p) {
      return client.beta.messages.create({ ...p, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
    },
  };
}

/** A script of answers, for the offline tests: each call gets the next one, and sees the request it answers. */
export function scripted(answers: ((p: CreateParams) => Partial<Anthropic.Beta.BetaMessage>)[]): ModelPort & { seen: CreateParams[] } {
  const seen: CreateParams[] = [];
  return {
    name: 'scripted', seen,
    async create(p) {
      seen.push(structuredClone(p));
      const f = answers[seen.length - 1];
      if (!f) throw new Error(`the script has no answer ${seen.length}`);
      const a = f(p);
      return {
        id: `msg_test_${seen.length}`, type: 'message', role: 'assistant', model: p.model, stop_reason: 'end_turn', stop_sequence: null, container: null, context_management: null,
        usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } as Anthropic.Beta.BetaUsage,
        content: [], ...a,
      } as Anthropic.Beta.BetaMessage;
    },
  };
}
