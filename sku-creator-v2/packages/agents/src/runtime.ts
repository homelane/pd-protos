// The agent runtime (docs/v2-architecture.md, "The agents"): one loop for every agent. It records the run and each of
// its steps (every model call with its tokens and cost, every tool call with what it was given and returned), stops at
// the spend caps people set, at a refusal or at too many turns, and ends when the agent calls finish. Tools go through
// the same API the screens use, under the agent's own name; an agent can't approve, publish or undo (the store refuses).
import type Anthropic from '@anthropic-ai/sdk';
import { addStep, agentRun, caps, finishRun, overCap, startRun, type AgentRun, type Store } from '@v2/store';
import { usageOf, type Model, type ModelPort } from './claude.ts';
import { over, record } from './ledger.ts';

/** What tools reach: the screens' API, as the server serves it, called under the agent's name. */
export interface Api {
  get(path: string, q?: Record<string, string>): Promise<unknown>;
  post(path: string, body: Record<string, unknown>, by: string): Promise<unknown>;
}
export interface ToolCtx { store: Store; api: Api; run: number; by: string; finish(result: Record<string, unknown>): void }
export interface Tool {
  name: string; description: string; input_schema: Anthropic.Beta.BetaTool.InputSchema;
  run(input: Record<string, unknown>, ctx: ToolCtx): Promise<unknown>;
}
export interface AgentDef {
  name: string; model: Model; effort: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  system: string; tools: Tool[]; maxTurns: number;
}

/** A tool's answer as the model reads it: text, or the blocks a tool returns (a drawing's pages). */
function asContent(out: unknown): Anthropic.Beta.BetaToolResultBlockParam['content'] {
  if (out && typeof out === 'object' && 'blocks' in (out as object)) return (out as { blocks: Anthropic.Beta.BetaToolResultBlockParam['content'] }).blocks;
  return typeof out === 'string' ? out : JSON.stringify(out);
}
const short = (x: unknown) => { const s = typeof x === 'string' ? x : JSON.stringify(x); return s && s.length > 4000 ? `${s.slice(0, 4000)}... (${s.length} characters)` : x; };

export async function runAgent(store: Store, def: AgentDef, o: {
  model: ModelPort; api: Api; trigger: string; input: Record<string, unknown>; content: Anthropic.Beta.BetaContentBlockParam[];
  /** called once the run's row exists, before the first model call (the server answers with the run's id) */
  started?: (run: number) => void;
}): Promise<AgentRun> {
  const run = await startRun(store, { agent: def.name, model: def.model, trigger: o.trigger, input: o.input });
  o.started?.(run);
  const by = `agent:${def.name}`;
  let result: Record<string, unknown> | null = null;
  const ctx: ToolCtx = { store, api: o.api, run, by, finish: (r) => { result = r; } };
  const tools = def.tools.map((t): Anthropic.Beta.BetaTool => ({ name: t.name, description: t.description, input_schema: t.input_schema }));
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: o.content }];
  let cost = 0;
  try {
    for (let turn = 0; turn < def.maxTurns; turn++) {
      // stop before a call would pass a cap: real calls against the ledger of everything V2's key has spent, a script's
      // against this store's own runs
      const stop = o.model.name === 'anthropic' ? over(await caps(store), cost, 0.05) : await overCap(store, cost, 0.05);
      if (stop) { await finishRun(store, run, { state: 'stopped', error: `spend cap: ${stop}` }); return agentRun(store, run); }
      const t0 = performance.now();
      const msg = await o.model.create({
        model: def.model, max_tokens: 16000, system: def.system, tools, messages,
        output_config: { effort: def.effort }, cache_control: { type: 'ephemeral' },
      } as Parameters<ModelPort['create']>[0]);
      const u = usageOf(def.model, msg.usage);
      cost += u.cost;
      if (o.model.name === 'anthropic') record({ at: new Date().toISOString(), run, agent: def.name, model: def.model, cost: u.cost, store: store.where });
      const said = msg.content.filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text').map((b) => b.text).join('\n');
      await addStep(store, run, { kind: 'model', name: def.model, output: { stop: msg.stop_reason, said: short(said), tools: msg.content.filter((b) => b.type === 'tool_use').map((b) => (b as Anthropic.Beta.BetaToolUseBlock).name) }, ms: performance.now() - t0, usage: u });
      // the whole turn goes back as it came, thinking blocks and all
      messages.push({ role: 'assistant', content: msg.content as Anthropic.Beta.BetaContentBlockParam[] });
      if (msg.stop_reason === 'refusal') { await finishRun(store, run, { state: 'failed', error: `Claude declined: ${msg.stop_details?.category ?? 'no category'}` }); return agentRun(store, run); }
      if (msg.stop_reason === 'pause_turn') continue;
      const calls = msg.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
      if (!calls.length) {
        // it stopped without finishing: what it said is the result, and the run ends there
        await finishRun(store, run, { state: msg.stop_reason === 'max_tokens' ? 'failed' : 'done', result: result ?? { summary: said || 'ended without a summary' }, ...(msg.stop_reason === 'max_tokens' ? { error: 'ran out of output tokens' } : {}) });
        return agentRun(store, run);
      }
      // every call of the turn, answered in one message
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const c of calls) {
        const tool = def.tools.find((t) => t.name === c.name);
        const t1 = performance.now();
        let out: unknown, error = false;
        try {
          if (!tool) throw new Error(`no tool ${c.name}`);
          out = await tool.run((c.input ?? {}) as Record<string, unknown>, ctx);
        } catch (e) { out = `Error: ${(e as Error).message}`; error = true; }
        await addStep(store, run, { kind: 'tool', name: c.name, input: short(c.input), output: short(out && typeof out === 'object' && 'blocks' in (out as object) ? '(the pages asked for)' : out), ms: performance.now() - t1 });
        results.push({ type: 'tool_result', tool_use_id: c.id, content: asContent(out), ...(error ? { is_error: true } : {}) });
      }
      messages.push({ role: 'user', content: results });
      if (result) { await finishRun(store, run, { state: 'done', result }); return agentRun(store, run); }
    }
    await finishRun(store, run, { state: 'stopped', result: result ?? undefined, error: `stopped after ${def.maxTurns} turns` });
  } catch (e) {
    await finishRun(store, run, { state: 'failed', error: (e as Error).message }).catch(() => {});
  }
  return agentRun(store, run);
}
