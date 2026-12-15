// A scripted stand-in for Claude, used only when SKU_AI=fake. It reads the
// person's words with simple patterns and calls the same tools, so the chat
// flow, persistence and UI can be tested without API calls. It does not look
// at images. Never a substitute for the real model.

import type Anthropic from '@anthropic-ai/sdk';
import type { ModelCall } from './agent.js';

type Param = Anthropic.Beta.BetaMessageParam;

const GUESS: [RegExp, { kind: string; category: string; generator: string }][] = [
  [/sofa|couch|seater/i, { kind: 'fixed', category: 'furniture.sofas', generator: 'proxy.sofa@1' }],
  [/dining table|coffee table|\btable\b/i, { kind: 'fixed', category: 'furniture.dining-tables', generator: 'proxy.table@1' }],
  [/oven/i, { kind: 'fixed', category: 'appliances.built-in-ovens', generator: 'proxy.appliance@1' }],
  [/fridge|refrigerator/i, { kind: 'fixed', category: 'appliances.refrigerators', generator: 'proxy.appliance@1' }],
  [/\bhob\b|cooktop/i, { kind: 'fixed', category: 'appliances.hobs', generator: 'proxy.appliance@1' }],
  [/wardrobe/i, { kind: 'parametric', category: 'bedroom-wardrobe.hinged-wardrobes', generator: 'modular.wardrobe@1' }],
  [/base unit|kitchen unit|drawer unit/i, { kind: 'parametric', category: 'kitchen.kitchen-new-modules', generator: 'modular.baseUnit@1' }],
  [/false ceiling|ceiling/i, { kind: 'hosted', category: 'ceiling.false-ceiling', generator: 'ceiling.falseCeiling@1' }],
  [/paint/i, { kind: 'surface', category: 'surfaces.paint', generator: 'surface.swatch@1' }],
];

const textOf = (m: Param) => (Array.isArray(m.content) ? m.content : [])
  .filter((b): b is Anthropic.Beta.BetaTextBlockParam => b.type === 'text' && !/^\[(R\d+|Chat context|Applied by rules)/.test(b.text)).map((b) => b.text).join(' ');

// Rough token counts (4 characters a token) so cost logging and the chat limit can be tested.
let promptChars = 0;
function reply(content: Anthropic.Beta.BetaContentBlock[], stop: 'tool_use' | 'end_turn'): Anthropic.Beta.BetaMessage {
  return {
    id: `msg_fake_${Date.now()}`, type: 'message', role: 'assistant', model: 'test-model (scripted)', content,
    stop_reason: stop, stop_sequence: null,
    usage: { input_tokens: Math.ceil(promptChars / 4), output_tokens: Math.ceil(JSON.stringify(content).length / 4), cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  } as unknown as Anthropic.Beta.BetaMessage;
}

let n = 0;
const use = (name: string, input: unknown): Anthropic.Beta.BetaContentBlock =>
  ({ type: 'tool_use', id: `toolu_fake_${Date.now()}_${n++}`, name, input }) as Anthropic.Beta.BetaContentBlock;

function valuesFrom(text: string, source = 'user') {
  const values: { field_path: string; value: string; source: string; locator: string; quote: string; confidence: string }[] = [];
  const params: { key: string; value: string; source: string; reason: string }[] = [];
  const add = (field_path: string, value: string, quote: string) => values.push({ field_path, value, source, locator: '', quote, confidence: 'high' });
  const dims = /(\d{2,4})\s*[x×]\s*(\d{2,4})\s*[x×]\s*(\d{2,4})/i.exec(text);
  if (dims) { add('width_mm', dims[1], dims[0]); add('depth_mm', dims[2], dims[0]); add('height_mm', dims[3], dims[0]); }
  for (const [re, path] of [[/width\s*(?:is|of|:)?\s*(\d{2,4})/i, 'width_mm'], [/depth\s*(?:is|of|:)?\s*(\d{2,4})/i, 'depth_mm'], [/height\s*(?:is|of|:)?\s*(\d{2,4})/i, 'height_mm']] as const) {
    const m = re.exec(text); if (m) add(path, m[1], m[0]);
  }
  const price = /(?:₹|rs\.?|inr|price|mrp)\s*(?:is|of|:)?\s*₹?\s*([\d,]{3,})(\s*k)?/i.exec(text);
  if (price) add('pricing.mrp', String(Number(price[1].replace(/,/g, '')) * (price[2] ? 1000 : 1)), price[0]);
  const seats = /(\d)\s*-?\s*seat/i.exec(text);
  if (seats) params.push({ key: 'seats', value: seats[1], source, reason: seats[0] });
  const arms = /(rolled|track|armless)/i.exec(text);
  if (arms) params.push({ key: 'arm_style', value: arms[1].toLowerCase() === 'armless' ? 'none' : arms[1].toLowerCase(), source, reason: arms[0] });
  return { values, params };
}

// a text file attached to a message (a page read into the chat, a spec sheet as text): the values in it cite it, so
// the server checks them against it as it does Claude's (the source check)
const filesOf = (m: Param) => (Array.isArray(m.content) ? m.content : [])
  .filter((b): b is Anthropic.Beta.BetaTextBlockParam => b.type === 'text' && /^\[R\d+\][^\n]*\n/.test(b.text))
  .map((b) => ({ label: /^\[(R\d+)\]/.exec(b.text)![1], text: b.text.replace(/^[^\n]*\n/, '') }));

// SKU_AI_FAKE_DELAY_MS slows each step, to test leaving the page mid-turn
const DELAY = Number(process.env.SKU_AI_FAKE_DELAY_MS ?? 0);

// "another sofa", "next: a built-in oven" and the like start a new SKU in the same chat
const NEXT = /\b(another|next|also create|new sku)\b/i;

export const fakeModel: ModelCall = async ({ system, messages }) => {
  if (DELAY > 0) await new Promise((r) => setTimeout(r, DELAY));
  promptChars = system.length + JSON.stringify(messages).length;
  const last = messages[messages.length - 1];
  const prompts = messages.filter((m) => m.role === 'user' && textOf(m));
  const said = prompts.length ? textOf(prompts[prompts.length - 1]) : '';
  const created = messages.some((m) => m.role === 'assistant' && Array.isArray(m.content) && m.content.some((b) => b.type === 'tool_use' && b.name === 'create_sku'));
  const lastResults = Array.isArray(last.content) ? last.content.filter((b): b is Anthropic.Beta.BetaToolResultBlockParam => b.type === 'tool_result') : [];

  // a new message from the person (the history puts it after the last turn's tool results, in the same message)
  if (!lastResults.length || textOf(last)) {
    // a fresh message from the person: one response does the work and replies (create_sku with values, then finish)
    const own = valuesFrom(said), fromFiles = prompts.length ? filesOf(prompts[prompts.length - 1]).map((f) => valuesFrom(f.text, f.label)) : [];
    const values = [...fromFiles.flatMap((x) => x.values), ...own.values.filter((v) => !fromFiles.some((x) => x.values.some((w) => w.field_path === v.field_path)))];
    const params = [...fromFiles.flatMap((x) => x.params), ...own.params];
    if (!created || NEXT.test(said)) {
      const g = GUESS.find(([re]) => re.test(said))?.[1];
      if (!g) return reply([{ type: 'text', text: '[Test model] What is this item? For example "a 3-seater sofa" or "a built-in oven".', citations: null } as Anthropic.Beta.BetaContentBlock], 'end_turn');
      const name = said.split(/[.\n]/)[0].replace(NEXT, '').replace(/^[\s:,-]+/, '').trim().slice(0, 80) || 'New item';
      return reply([
        use('create_sku', { kind: g.kind, category_code: g.category, generator_key: g.generator, name, brand: '', code: '', values, parameters: params }),
        use('finish', { reply: `[Test model] Created it${values.length + params.length ? ` and set ${values.length + params.length} values` : ''}.` }),
      ], 'tool_use');
    }
    const calls = [...(values.length ? [use('set_values', { values })] : []), ...(params.length ? [use('set_parameters', { values: params })] : [])];
    if (calls.length) return reply([...calls, use('finish', { reply: '[Test model] Updated.' })], 'tool_use');
    return reply([{ type: 'text', text: '[Test model] I did not find a value to set in that message. Try "width 2100" or "price 98000".', citations: null } as Anthropic.Beta.BetaContentBlock], 'end_turn');
  }

  // tool results came back (finish was refused because a call failed): say what is left
  const body = typeof lastResults[lastResults.length - 1].content === 'string' ? lastResults[lastResults.length - 1].content as string : '{}';
  let state: { draft?: { checklist?: string[] }; checklist?: string[] } = {};
  try { state = JSON.parse(body); } catch { /* keep empty */ }
  const checklist = state.draft?.checklist ?? state.checklist ?? [];
  const text = checklist.length
    ? `[Test model] Done. Still to fix: ${checklist.slice(0, 3).join('; ')}${checklist.length > 3 ? ` and ${checklist.length - 3} more` : ''}.`
    : '[Test model] Done. The checklist is clear.';
  return reply([{ type: 'text', text, citations: null } as Anthropic.Beta.BetaContentBlock], 'end_turn');
};
