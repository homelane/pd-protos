// One chat turn. Rules get the first look: a message they fully understand
// ("width 900", "₹65,000", "make 450 and 900 versions") is applied without a
// model call. Anything else goes to Claude, which loops with the tools until
// it replies. Either way the turn closes with a status made by rules: where
// each value came from, and what is still a template default.
//
// History is append-only, and each assistant turn is stored exactly as
// returned (apart from the fallback rule below), which preserved thinking requires.
// Thinking is signed against the turn's system prompt and tools: a later turn under
// changed instructions sends earlier turns without their thinking (apiMessages).

import type Anthropic from '@anthropic-ai/sdk';
import { config } from '../../config.js';
import { one, rows } from '../../db.js';
import { apiErrorMessage, costUsd, requestOptions, streamFinal, usageOf } from '../ai.js';
import { getBundle, HttpError, runWorkflow } from '../repo.js';
import { fieldLabel, needsCheck, SOURCE_CHECK, unconfirmedEstimate } from '@sku/core';
import { parseChatEdits, type ParsedEdits } from '../rules/chatEdits.js';
import { skuStatus, type SkuStatus } from '../rules/status.js';
import { fakeModel } from './fakeModel.js';
import { attachLinks, linksIn } from './links.js';
import { systemPrompt } from './prompt.js';
import {
  apiMessages, appendMessage, attachments, chatSkus, chatSpend, getSession, promptPrint, running, storedMessages,
  type AttachmentBlock, type AttachmentView, type ChatAction,
} from './session.js';
import { executeTool, LOOKUP_TOOLS, TOOLS, type ToolContext, type ToolOutcome } from './tools.js';

export type TurnEvent =
  | { type: 'status'; text: string }
  | { type: 'progress'; text: string }
  | { type: 'text'; text: string }
  | { type: 'action'; action: ChatAction }
  | { type: 'error'; message: string };

type BetaMessage = Anthropic.Beta.BetaMessage;
type Block = Anthropic.Beta.BetaContentBlock;

export interface ModelRequest {
  system: string;
  messages: Anthropic.Beta.BetaMessageParam[];
  tools: Anthropic.Beta.BetaTool[];
}
export type ModelCall = (req: ModelRequest) => Promise<BetaMessage>;

// Steps per turn. With several SKUs per chat a turn can make many tool calls; the chat budget is the real cap.
const MAX_STEPS = 30;

const claude: ModelCall = ({ system, messages, tools }) => streamFinal({
  model: config.ai.model,
  max_tokens: 16000,
  ...requestOptions(config.ai.model, config.ai.effort, { progress: true }),
  cache_control: { type: 'ephemeral' },
  system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
  tools,
  messages,
});

/** Which model answers: Claude, or the scripted stand-in when SKU_AI=fake. */
export function modelCall(): ModelCall {
  return config.ai.fake ? fakeModel : claude;
}

/**
 * After a mid-output fallback, blocks before the last `fallback` marker that
 * came from the declined model must not be echoed: thinking, redacted
 * thinking and tool_use. Everything else, and everything after it, stays.
 */
function echoable(content: Block[]): Block[] {
  const last = content.map((b) => b.type).lastIndexOf('fallback');
  if (last < 0) return content;
  return content.filter((b, i) => i >= last || !['thinking', 'redacted_thinking', 'tool_use', 'server_tool_use'].includes(b.type));
}

const friendly = (err: unknown) => apiErrorMessage(err) ?? 'Something went wrong while Claude was working. The server log has the details.';
const usd = (n: number) => `$${n.toFixed(2)}`;
const overBudget = (spent: number) => `This chat has used ${usd(spent)} of its ${usd(config.ai.chatBudgetUsd)} limit. Start a new chat, or raise SKU_CHAT_BUDGET_USD in server/.env. Plain edits like "width 900" still work here: rules apply them without AI.`;

/** SKU codes a tool call touched, read from its result. */
function touched(out: ToolOutcome): string[] {
  const r = out.result as { sku?: string | { code?: string }; made?: string[]; from?: string } | null;
  if (!r) return [];
  const sku = typeof r.sku === 'string' ? r.sku : r.sku?.code;
  return [...(sku ? [sku] : []), ...(r.made ?? []), ...(r.from ? [r.from] : [])];
}

async function statusFor(sessionId: string, codes: Set<string>, sent: Set<string> = new Set()): Promise<SkuStatus[]> {
  const skus = (await chatSkus(sessionId)).filter((k) => codes.has(k.code));
  return Promise.all(skus.map(async (k) => ({ ...skuStatus(await getBundle(k.id)), ...(sent.has(k.code) ? { sent: true } : {}) })));
}

/** What the chat made or changed this turn and finished goes for Category check by itself (PD, 11 Oct 2026: "I
 *  shouldn't have to confirm it ... simply push it through for approval"). A draft with nothing to fix is sent, with
 *  a note of what was checked against its source and what wasn't; the Category checker approves it or sends it back.
 *  Asking the chat to change it again takes it back first (creator tools, editable). */
async function sendFinished(sessionId: string, codes: Set<string>, actor: string, emit: (e: TurnEvent) => void): Promise<Set<string>> {
  const sent = new Set<string>();
  for (const k of (await chatSkus(sessionId)).filter((x) => codes.has(x.code))) {
    const b = await getBundle(k.id);
    if (b.version.state !== 'draft' || b.validation.some((v) => v.level === 'error')) continue;
    const ev = b.version.evidence, checked = ev.filter((e) => e.confirmed_by === SOURCE_CHECK).length, open = ev.filter(needsCheck).map((e) => fieldLabel(e.field_path));
    const est = ev.filter(unconfirmedEstimate).map((e) => `${fieldLabel(e.field_path)} about ${String(e.value)}`);
    const comment = `Sent by the chat when it finished: ${checked} value${checked === 1 ? '' : 's'} checked against ${checked === 1 ? 'its source' : 'their sources'}`
      + `${open.length ? `; not checked, for the Category checker: ${open.join(', ')}` : ''}`
      + `${est.length ? `; sizes estimated from a photo, to confirm before approving: ${est.join(', ')}` : ''}.`;
    try { await runWorkflow('submit', b.version.id, actor, comment); sent.add(k.code); emit({ type: 'status', text: `${k.code} sent for Category check` }); }
    catch (e) { console.warn(`[chat] ${k.code} not sent:`, (e as Error).message); }        // the rulebook found something: it stays a draft
  }
  return sent;
}

// ------------------------------------------------------------- rules turn --

/** What the rules would do with this message, or null when it needs Claude. */
async function rulesPlan(sessionId: string, text: string, files: AttachmentView[]): Promise<ParsedEdits | null> {
  if (files.length || !text.trim()) return null;
  const session = await getSession(sessionId);
  const list = await chatSkus(sessionId);
  if (!list.length) return null;
  const codes = list.map((k) => k.code);
  const shades = await rows<{ code: string; name: string }>(`select code, name from shade where status = 'current'`);
  const parse = async (skuId: string) => {
    const b = await getBundle(skuId);
    if (b.version.state !== 'draft') return null;
    return parseChatEdits(text, { kind: b.sku.kind, parameters: b.version.parameters, slots: b.version.slots, shades, codes });
  };
  let plan = session.sku_id ? await parse(session.sku_id) : null;
  // "MOD-GPT: width 900" names another SKU of this chat: read it against that SKU's parameters
  if (plan?.sku_code) {
    const other = list.find((k) => k.code === plan!.sku_code);
    if (other && other.id !== session.sku_id) plan = await parse(other.id);
  }
  return plan?.understood ? plan : null;
}

async function rulesTurn(sessionId: string, text: string, plan: ParsedEdits, actor: string, emit: (e: TurnEvent) => void) {
  const session = await getSession(sessionId);
  const runId = (await one<{ id: number }>(
    `insert into agent_run (sku_id, creator_session_id, agent, status, model, input, input_tokens, output_tokens, cost_usd)
     values ($1, $2, 'creator', 'running', 'rules', $3, 0, 0, 0) returning id`,
    [session.sku_id, sessionId, { session_id: sessionId, text: text.slice(0, 2000), attachments: [] }]))!.id;
  await one(`update creator_session set title = coalesce(title, $2) where id = $1`, [sessionId, text.trim().split(/\n/)[0].slice(0, 80)]);
  await appendMessage(sessionId, 'user', 'prompt', [{ type: 'text', text: text.trim() }], { text: text.trim(), attachments: [] }, runId);
  emit({ type: 'status', text: 'Applying with rules, no AI' });

  const ctx: ToolContext = { sessionId, actor, runId, by: 'rules' };
  const sku_code = plan.sku_code ?? undefined;
  const calls: [string, unknown][] = [];
  if (plan.variants) calls.push(['make_variants', { sku_code, widths: plan.variants.widths }]);
  if (plan.values.length) calls.push(['set_values', { sku_code, values: plan.values.map((v) => ({ field_path: v.field_path, value: v.value, source: 'user', locator: '', quote: v.quote, confidence: 'high' })) }]);
  if (plan.params.length) calls.push(['set_parameters', { sku_code, values: plan.params.map((p) => ({ key: p.key, value: p.value, source: 'user', reason: p.quote })) }]);
  for (const f of plan.finishes) calls.push(['set_finish', { sku_code, slot_key: f.slot_key, shade_code: f.shade_code, source: 'user' }]);

  const actions: ChatAction[] = [];
  const codes = new Set<string>();
  for (const [name, input] of calls) {
    const out = await executeTool(ctx, name, input);
    const action = { name, summary: out.summary, ok: out.ok };
    actions.push(action);
    emit({ type: 'action', action });
    touched(out).forEach((c) => codes.add(c));
  }
  const ok = actions.every((a) => a.ok);
  const reply = ok ? 'Done with rules, no AI used.' : 'Rules could not apply all of that; see the lines marked !. No AI was used.';
  // Claude reads this note in later turns, so it knows what changed
  await appendMessage(sessionId, 'user', 'note', [{ type: 'text', text: `[Applied by rules, no AI] ${actions.map((a) => a.summary).join('; ')}` }], { text: reply, actions, rules: true }, runId);
  emit({ type: 'text', text: reply });
  const sent = ok ? await sendFinished(sessionId, codes, actor, emit) : new Set<string>();
  const sku_status = await statusFor(sessionId, codes, sent);
  const s = await getSession(sessionId);
  await one(`update agent_run set status = 'succeeded', sku_id = $2, finished_at = now(), output = $3 where id = $1`,
    [runId, s.sku_id, { rules: true, tool_calls: calls.length, sku_status }]);
}

// ---------------------------------------------------------------- AI turn --

async function aiTurn(
  sessionId: string, input: { text: string; note?: string }, chosen: AttachmentView[], spentBefore: number, actor: string,
  emit: (e: TurnEvent) => void, call: ModelCall,
) {
  const session = await getSession(sessionId);
  const blocks: (Anthropic.Beta.BetaTextBlockParam | AttachmentBlock)[] = [];
  for (const a of chosen) blocks.push({ type: 'attachment', asset_id: a.asset_id, label: a.label, file_name: a.file_name, mime_type: a.mime_type });
  // with several SKUs, say which one the person has on screen (they can switch it on the page)
  const skus = await chatSkus(sessionId);
  const onScreen = skus.find((k) => k.current);
  if (skus.length > 1 && onScreen) blocks.push({ type: 'text', text: `[Chat context] The person is looking at ${onScreen.code} "${onScreen.name}". Edits without sku_code go to it.` });
  blocks.push({ type: 'text', text: [input.text.trim() || '(files attached)', input.note].filter(Boolean).join('\n\n') });

  const runId = (await one<{ id: number }>(
    `insert into agent_run (sku_id, creator_session_id, agent, status, model, input) values ($1, $2, 'creator', 'running', $3, $4) returning id`,
    [session.sku_id, sessionId, config.ai.model, { session_id: sessionId, text: input.text.slice(0, 2000), attachments: chosen.map((a) => a.label) }]))!.id;
  try {
    // a chat is named after its first message until it creates a SKU
    const title = (input.text.trim().split(/\n/)[0] || chosen[0]?.file_name || 'Files').slice(0, 80);
    await one(`update creator_session set title = coalesce(title, $2) where id = $1`, [sessionId, title]);
    await appendMessage(sessionId, 'user', 'prompt', blocks, {
      text: input.text.trim(),
      attachments: chosen.map((a) => ({ label: a.label, file_name: a.file_name, mime_type: a.mime_type, storage_key: a.storage_key })),
    }, runId);
    if (chosen.length) {
      await one(`update creator_attachment set prompted_at = now() where session_id = $1 and asset_id = any($2::uuid[])`, [sessionId, chosen.map((a) => a.asset_id)]);
    }

    const system = await systemPrompt();
    // the prompt this turn's thinking is bound to: earlier turns made under another one send no thinking (apiMessages)
    const print = promptPrint(system, TOOLS);
    await one(`update agent_run set output = coalesce(output, '{}'::jsonb) || $2 where id = $1`, [runId, { prompt_print: print }]);
    // all prompt tokens count: uncached input, cache writes and cache reads are all billed
    const usage = { input: 0, output: 0, uncached: 0, cache_write: 0, cache_read: 0, cost: 0, calls: 0 };
    const record = async () => one(`update agent_run set input_tokens = $2, output_tokens = $3, cost_usd = $4,
        output = coalesce(output, '{}'::jsonb) || $5 where id = $1`,
      [runId, usage.input, usage.output, Math.round(usage.cost * 10000) / 10000,
       { model_calls: usage.calls, uncached_input_tokens: usage.uncached, cache_write_tokens: usage.cache_write, cache_read_tokens: usage.cache_read }]);
    let toolCalls = 0, stop = '';
    // a model changed since it was last looked at: the turn can't finish until it is seen as it now is; and a model made
    // in this turn is looked at, corrected and looked at again (a first look nearly always shows something to fix)
    let unseen = false, made = false, looks = 0;
    const codes = new Set<string>();
    emit({ type: 'status', text: chosen.length ? `Reading ${chosen.length} file${chosen.length > 1 ? 's' : ''}` : 'Thinking' });

    for (let step = 0; step < MAX_STEPS; step++) {
      if (spentBefore + usage.cost >= config.ai.chatBudgetUsd) {
        emit({ type: 'error', message: `Stopped: this chat reached its ${usd(config.ai.chatBudgetUsd)} limit (${usd(spentBefore + usage.cost)} used). Start a new chat to continue, or raise SKU_CHAT_BUDGET_USD in server/.env.` });
        stop = 'budget';
        break;
      }
      const msg = await call({ system, messages: await apiMessages(sessionId, print), tools: TOOLS });
      const u = usageOf(msg.usage);
      usage.calls++;
      usage.uncached += u.uncached;
      usage.cache_write += u.cache_write;
      usage.cache_read += u.cache_read;
      usage.input += u.uncached + u.cache_write + u.cache_read;
      usage.output += u.output;
      usage.cost += costUsd(msg.model || config.ai.model, u);
      await record();
      stop = msg.stop_reason ?? '';

      let content = echoable(msg.content);
      if (stop === 'refusal') content = content.filter((b) => b.type === 'text' && b.text.trim());
      const progress = content.filter((b): b is Anthropic.Beta.BetaThinkingBlock => b.type === 'thinking' && !!b.thinking.trim()).map((b) => b.thinking.trim());
      const text = content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text').map((b) => b.text).join('\n\n').trim();
      if (content.length) await appendMessage(sessionId, 'assistant', 'reply', content, { text, progress }, runId);
      for (const p of progress) emit({ type: 'progress', text: p });
      if (text) emit({ type: 'text', text });

      if (stop === 'refusal') { emit({ type: 'error', message: 'Claude declined to continue with this request.' }); break; }
      const uses = content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
      if (!uses.length) break;
      if (stop === 'max_tokens') {
        // never run a tool whose input may be cut off; answer each call so the history stays valid
        await appendMessage(sessionId, 'user', 'tool_results',
          uses.map((x) => ({ type: 'tool_result', tool_use_id: x.id, is_error: true, content: 'Your response was cut off before this call finished. Make it again with fewer values.' })),
          null, runId);
        continue;
      }

      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      const actions: ChatAction[] = [];
      const outcomes: [Anthropic.Beta.BetaToolUseBlock, ToolOutcome][] = [];
      for (const x of uses.filter((x) => x.name !== 'finish')) {
        toolCalls++;
        const out = await executeTool({ sessionId, actor, runId, by: 'claude' }, x.name, x.input).catch((err): ToolOutcome => {
          console.error(err);
          return { ok: false, summary: `${x.name} failed`, result: { error: 'The tool failed on the server. Tell the person and stop.' } };
        });
        outcomes.push([x, out]);
        touched(out).forEach((c) => codes.add(c));
        const action: ChatAction = { name: x.name, summary: out.summary, ok: out.ok, ...(out.image ? { image: out.image } : {}), ...(out.reuse ? { reuse: out.reuse } : {}) };
        actions.push(action);
        emit({ type: 'action', action });
        results.push({
          type: 'tool_result', tool_use_id: x.id,
          content: (out.content as Anthropic.Beta.BetaToolResultBlockParam['content']) ?? JSON.stringify(out.result),
          ...(out.ok ? {} : { is_error: true }),
        });
      }

      for (const [x, o] of outcomes) {
        if (!o.ok) continue;
        if (x.name === 'set_recipe' || x.name === 'set_shape') { unseen = true; if ((o.result as { new_model?: boolean } | null)?.new_model) made = true; }
        if (x.name === 'look_at_model') { unseen = false; looks++; }
      }
      // finish: the reply comes with the last edits, so no extra model call is needed to say it
      const fin = uses.find((x) => x.name === 'finish');
      let reply = '';
      if (fin) {
        // a refused value means the prepared reply may claim something that did not happen
        const failed = outcomes.some(([, o]) => !o.ok || ((o.result as { rejected?: unknown[] } | null)?.rejected?.length ?? 0) > 0);
        const looked = outcomes.some(([x]) => LOOKUP_TOOLS.has(x.name));
        const once = made && looks < 2;
        reply = failed || looked || unseen || once ? '' : String((fin.input as { reply?: string })?.reply ?? '').trim();
        results.push({
          type: 'tool_result', tool_use_id: fin.id,
          content: reply ? 'Sent.' : failed ? 'Not sent: a call in this response failed or had values refused. Read why, fix what you can, then reply with finish.'
            : unseen ? 'Not sent: you changed the model since you last looked at it. Call look_at_model, compare it with the photo, then finish.'
            : once ? 'Not sent: you have looked at the model you made only once. List what differs from the photo (outline, proportions, base, legs or feet, colour), correct it with one set_recipe or set_shape, and look again.'
            : 'Not sent: reply after you have seen the pages or draft you asked for.',
          ...(reply ? {} : { is_error: true }),
        });
      }
      // all results for one assistant turn go back in a single user message
      await appendMessage(sessionId, 'user', 'tool_results', results, { actions, ...(reply ? { text: reply } : {}) }, runId);
      if (reply) { emit({ type: 'text', text: reply }); stop = 'finish'; break; }
      if (step === MAX_STEPS - 1) emit({ type: 'status', text: 'Stopped after many steps. Send another message to continue.' });
    }

    const s = await getSession(sessionId);
    const current = (await chatSkus(sessionId)).find((k) => k.current);
    if (current) codes.add(current.code);
    const sent = stop === 'finish' ? await sendFinished(sessionId, codes, actor, emit) : new Set<string>();   // a finished turn: what it made goes for Category check
    const sku_status = await statusFor(sessionId, codes, sent);
    await record();
    await one(`update agent_run set status = $3, sku_id = $2, finished_at = now(), error = $5,
        output = coalesce(output, '{}'::jsonb) || $4 where id = $1`,
      [runId, s.sku_id, stop === 'budget' ? 'failed' : 'succeeded', { stop_reason: stop, tool_calls: toolCalls, sku_status },
       stop === 'budget' ? `Stopped at the chat's ${usd(config.ai.chatBudgetUsd)} limit` : null]);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    console.error(err);
    const message = friendly(err);
    await one(`update agent_run set status = 'failed', error = $2, finished_at = now() where id = $1`, [runId, message]);
    emit({ type: 'error', message });
  }
}

// ------------------------------------------------------------------ turn --

export async function runTurn(
  sessionId: string, input: { text: string; attachment_ids: string[] }, actor: string, emit: (e: TurnEvent) => void,
  call: ModelCall = modelCall(),
): Promise<void> {
  if (running.has(sessionId)) throw new HttpError(409, 'Claude is still working on the last message in this chat.');
  await getSession(sessionId);
  if (!input.text.trim() && !input.attachment_ids.length) throw new HttpError(400, 'Write a message or attach a file.');
  running.add(sessionId);
  try {
    // A turn cut off between a tool call and its result would leave the history
    // invalid; close it with an error result before adding anything new.
    const history = await storedMessages(sessionId);
    const tail = history[history.length - 1];
    if (tail?.kind === 'reply') {
      const open = (tail.content as Block[]).filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
      if (open.length) {
        await appendMessage(sessionId, 'user', 'tool_results',
          open.map((b) => ({ type: 'tool_result', tool_use_id: b.id, is_error: true, content: 'Interrupted before this ran. Check the draft with get_draft.' })),
          null, null);
      }
    }

    const atts = await attachments(sessionId);
    const chosen = input.attachment_ids.map((id) => atts.find((a) => a.asset_id === id)).filter((a): a is AttachmentView => !!a);

    // Links in the message are read into the chat as files, so what comes from them is cited and checked.
    const links = linksIn(input.text);
    let note: string | undefined;
    if (links.length) {
      const got = await attachLinks(sessionId, input.text, actor, (text) => emit({ type: 'progress', text }));
      for (const a of got.added) if (!chosen.some((c) => c.asset_id === a.asset_id)) chosen.push(a);
      if (got.added.length) note = `[Links] Read into this chat: ${got.added.map((a) => a.label).join(', ')}. Cite values from a link by its label.`;
      if (got.failed.length) {
        for (const f of got.failed) emit({ type: 'progress', text: `Couldn't read ${new URL(f.url).hostname.replace(/^www\./, '')}: ${f.reason}` });
        note = [note, `[Links] Could not read ${got.failed.map((f) => `${f.url} (${f.reason})`).join('; ')}. Nothing from them is in this chat: ask the person to paste the sizes and price.`].filter(Boolean).join('\n');
      }
    }

    // Rules first: free, instant, and they work without an API key or over the limit. A message with links goes to Claude.
    const plan = links.length ? null : await rulesPlan(sessionId, input.text, chosen);
    if (plan) return await rulesTurn(sessionId, input.text, plan, actor, emit);

    if (!config.ai.enabled) throw new HttpError(412, `${config.ai.reason}. Plain edits like "width 900" or "price ₹65,000" work without it.`);
    const spentBefore = await chatSpend(sessionId);
    if (spentBefore >= config.ai.chatBudgetUsd) throw new HttpError(402, overBudget(spentBefore));
    await aiTurn(sessionId, { text: input.text, note }, chosen, spentBefore, actor, emit, call);
  } finally {
    running.delete(sessionId);
  }
}
