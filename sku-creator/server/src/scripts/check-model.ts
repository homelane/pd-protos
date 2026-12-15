// Sends one tiny request in the same shape the chat uses (tools, caching and
// the model's optional features), to prove the configured model accepts it.
// Costs a fraction of a cent. Usage: npm run check:model [-- <model id>]

import type Anthropic from '@anthropic-ai/sdk';
import { config } from '../config.js';
import { apiErrorMessage, costUsd, profileFor, requestOptions, streamFinal, usageOf } from '../services/ai.js';

const model = process.argv[2] ?? config.ai.model;
if (config.ai.fake) { console.log('SKU_AI=fake: the scripted test model answers, nothing to check.'); process.exit(0); }
if (!config.ai.enabled) { console.log(config.ai.reason); process.exit(1); }

const p = profileFor(model);
console.log(`Checking ${model} (${p.label}); thinking ${p.thinking ? 'on' : 'off'}, effort ${p.effort ? config.ai.effort : 'not sent'}`);
try {
  const msg = await streamFinal({
    model,
    max_tokens: 2000,
    ...requestOptions(model, config.ai.effort, { progress: true }),
    cache_control: { type: 'ephemeral' },
    system: [{ type: 'text', text: 'You are a connectivity check. Answer in one word.' }],
    tools: [{ name: 'get_draft', description: 'Read the current draft.', eager_input_streaming: true, input_schema: { type: 'object', properties: {}, required: [] } }],
    messages: [{ role: 'user', content: 'Reply with the single word OK. Do not call a tool.' }],
  });
  const u = usageOf(msg.usage);
  const text = msg.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text').map((b) => b.text).join('').trim();
  console.log(`OK: answered by ${msg.model}, stop ${msg.stop_reason}, said "${text.slice(0, 40)}"`);
  console.log(`Tokens: ${u.uncached + u.cache_write + u.cache_read} in, ${u.output} out; cost $${costUsd(msg.model || model, u).toFixed(5)}`);
} catch (err) {
  console.error(apiErrorMessage(err) ? `Failed: ${apiErrorMessage(err)}` : err);
  process.exit(1);
}
