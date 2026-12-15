// What each Claude model accepts, and what it costs. Requests are shaped per
// model so switching SKU_AI_MODEL never sends a parameter the model rejects.
// Prices: USD per million tokens at list price (Claude API, 2026-09); cache
// writes are the 5-minute rate (1.25x input). Update here if pricing changes.

import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config.js';

export interface ModelProfile {
  label: string;
  /** adaptive thinking with between-tool progress notes */
  thinking: boolean;
  /** output_config.effort */
  effort: boolean;
  /** server-side refusal fallback ("default" form) */
  fallbacks: boolean;
  price: { input: number; output: number; cache_write: number; cache_read: number };
}

const PROFILES: Record<string, ModelProfile> = {
  'claude-opus-5-5': { label: 'Claude Opus 5.5', thinking: true, effort: true, fallbacks: true, price: { input: 4, output: 20, cache_write: 5, cache_read: 0.2 } },
  'claude-sonnet-5-5': { label: 'Claude Sonnet 5.5', thinking: true, effort: true, fallbacks: true, price: { input: 2, output: 10, cache_write: 2.5, cache_read: 0.2 } },
  // Haiku 4.5 takes no adaptive thinking, no effort and no server-side fallback
  'claude-haiku-4-5': { label: 'Claude Haiku 4.5', thinking: false, effort: false, fallbacks: false, price: { input: 1, output: 5, cache_write: 1.25, cache_read: 0.1 } },
};

/** Unknown models get no optional features and are costed at the highest rate we know, to stay on the safe side of the budget. */
const UNKNOWN: ModelProfile = { label: 'Unknown model', thinking: false, effort: false, fallbacks: false, price: PROFILES['claude-opus-5-5'].price };

export function profileFor(model: string): ModelProfile {
  const key = Object.keys(PROFILES).find((k) => model === k || model.startsWith(`${k}-`));
  return key ? PROFILES[key] : UNKNOWN;
}

export const KNOWN_MODELS = Object.keys(PROFILES);

type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max';

/**
 * The optional request fields this model accepts: thinking, effort, the
 * server-side fallback, and a JSON output format when one is wanted.
 * `progress` asks for short between-tool progress notes (the chat shows them).
 */
export function requestOptions(model: string, effort: Effort, opts: { progress?: boolean; format?: Record<string, unknown> } = {}) {
  const p = profileFor(model);
  const betas: Anthropic.Beta.AnthropicBeta[] = [];
  if (p.fallbacks) betas.push('server-side-fallback-2026-07-01');
  if (p.thinking && opts.progress) betas.push('thinking-display-updates-2026-08-18');
  const output_config = {
    ...(p.effort ? { effort } : {}),
    ...(opts.format ? { format: { type: 'json_schema' as const, schema: opts.format } } : {}),
  };
  return {
    ...(betas.length ? { betas } : {}),
    ...(p.fallbacks ? { fallbacks: 'default' as const } : {}),
    ...(p.thinking ? { thinking: opts.progress ? { type: 'adaptive' as const, display: 'updates' as const } : { type: 'adaptive' as const } } : {}),
    ...(Object.keys(output_config).length ? { output_config } : {}),
  };
}

let client: Anthropic | null = null;

/**
 * One streamed request, returned whole. Tool inputs stream eagerly, and an
 * input that does not parse rejects finalMessage(): only that case is retried.
 * API errors go to the caller.
 */
export async function streamFinal(params: Anthropic.Beta.MessageCreateParamsNonStreaming): Promise<Anthropic.Beta.BetaMessage> {
  client ??= new Anthropic();
  for (let retries = 0; ; retries++) {
    try {
      return await client.beta.messages.stream(params).finalMessage();
    } catch (err) {
      if (err instanceof Anthropic.APIError || retries >= 2) throw err;
    }
  }
}

export interface Usage { uncached: number; cache_write: number; cache_read: number; output: number }

export function usageOf(u: Anthropic.Beta.BetaUsage): Usage {
  return { uncached: u.input_tokens, cache_write: u.cache_creation_input_tokens ?? 0, cache_read: u.cache_read_input_tokens ?? 0, output: u.output_tokens };
}

/** USD for one call, priced by the model that actually answered (a fallback may differ from the one requested). */
export function costUsd(model: string, u: Usage): number {
  const p = profileFor(model).price;
  return (u.uncached * p.input + u.cache_write * p.cache_write + u.cache_read * p.cache_read + u.output * p.output) / 1e6;
}

/** The configured model, as shown on screen. */
export function modelInfo() {
  if (config.ai.fake) return { model_label: 'Test model (scripted, no API calls)', price: null };
  const p = profileFor(config.ai.model);
  return { model_label: p === UNKNOWN ? config.ai.model : p.label, price: { input: p.price.input, output: p.price.output } };
}

/** A plain-language message for a Claude API error, or null when it is not one. */
export function apiErrorMessage(err: unknown, what = 'this request'): string | null {
  if (err instanceof Anthropic.AuthenticationError) return 'Claude rejected the API key. Check ANTHROPIC_API_KEY in server/.env.';
  if (err instanceof Anthropic.PermissionDeniedError) return 'This API key is not allowed to use the configured model.';
  if (err instanceof Anthropic.RateLimitError) return 'Claude is rate-limiting requests. Wait a minute and try again.';
  if (err instanceof Anthropic.BadRequestError) return `Claude could not process ${what}: ${err.message}`;
  if (err instanceof Anthropic.APIConnectionError) return 'Could not reach the Claude API. Check the network.';
  if (err instanceof Anthropic.APIError) return `Claude API error${err.status ? ` ${err.status}` : ''}. Try again shortly.`;
  return null;
}
