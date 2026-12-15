// "Ask the catalogue": Claude in SKU Creator's catalogue, for the Category team. It reads the same working as the page (what is
// used, what each SKU is made of, what a switch-off would touch, where the catalogue is thin) and answers in plain words,
// citing items as [[ref]] so the page can open them. It never switches anything: it can only propose a switch, which waits
// for someone on the Category team to make it. Usage from the simulated book is said to be simulated, every time.

import type Anthropic from '@anthropic-ai/sdk';
import { config } from '../../config.js';
import { apiErrorMessage, costUsd, requestOptions, streamFinal, usageOf, type Usage as TokenUsage } from '../ai.js';
import { HttpError } from '../repo.js';
import { impactOf, item, overview, propose, showcaseOf, type State } from './model.js';
import { closeupsOf, parts } from './parts.js';
import { aggOf, usage, type Source } from './usage.js';

type Block = Anthropic.Beta.BetaContentBlock;
type Param = Anthropic.Beta.BetaMessageParam;
export interface AskTurn { role: 'user' | 'assistant'; text: string }
export interface Closeup { sku_id: string; version_id: string; code: string; name: string; part: string }
export interface AskResult { text: string; steps: { tool: string; input: Record<string, unknown> }[]; proposals: { id: number; ref: string; label: string; to: string }[];
  closeups: Closeup[]; model: string; cost_usd: number }

const REF = { type: 'string', description: "An item's ref: sku:<code>, or an input: board:…, finish:…, glass:…, shade:…, edge:…, hardware:…, profile:…, brand:…" };
const TOOLS: Anthropic.Beta.BetaTool[] = [
  { name: 'find', description: 'Search the catalogue for SKUs and inputs by words (name, code, category, finish). Returns refs with state and six-month use.',
    input_schema: { type: 'object', properties: { query: { type: 'string' }, only: { type: 'string', enum: ['sku', 'input', 'any'] } }, required: ['query'] } },
  { name: 'look', description: "One item in full: its state, six-month use by stage, the projects in flight. A SKU: its parts list, what it offers, its group and the same-group swaps. An input: every SKU that is built with it or offers it, the styles that use it, and for a shade the nearest live shades.",
    input_schema: { type: 'object', properties: { ref: REF }, required: ['ref'] } },
  { name: 'impact', description: 'What switching an item to a state would touch: SKUs that close with it, defaults that move, styles, groups left with no swap, needs of a home left with nothing, designs and projects that have it, and whether it is allowed now.',
    input_schema: { type: 'object', properties: { ref: REF, to: { type: 'string', enum: ['closed_new', 'discontinued', 'live'] } }, required: ['ref', 'to'] } },
  { name: 'flagged', description: 'What the system raises for the team (flags), and the live SKUs not used or barely used in six months, optionally in one category (words match the category name or code).',
    input_schema: { type: 'object', properties: { category: { type: 'string' } } } },
  { name: 'ranking', description: 'Most or least used SKUs or inputs over six months, optionally in a category or an input class (board, finish, glass, shade, edge, hardware, profile, brand).',
    input_schema: { type: 'object', properties: { of: { type: 'string', enum: ['sku', 'board', 'finish', 'glass', 'shade', 'edge', 'hardware', 'profile', 'brand'] }, category: { type: 'string' },
      order: { type: 'string', enum: ['most', 'least'] }, limit: { type: 'number' } }, required: ['of'] } },
  { name: 'coverage', description: "What a home needs, room by room, and how many live SKUs give each (gap: none, thin: one).",
    input_schema: { type: 'object', properties: { room: { type: 'string' } } } },
  { name: 'show_closeup', description: 'Show a part in 3D under your answer, close up and moving: a hinge with its door swinging open on it, a drawer running out on its runners, a handle, a knob, a handleless (Gola) channel in section, a glass front. Give a SKU (sku:CODE) and the part, or an input (hardware:hinge, hardware:drawer-runner, hardware:handle, profile:gola-m ...) to see it on the unit that uses it most. Use it whenever someone wants to see a part, or asks how it looks or works.',
    input_schema: { type: 'object', properties: { ref: REF, part: { type: 'string', enum: ['hinge', 'runner', 'handle', 'knob', 'gola', 'glass', 'whole'] } }, required: ['ref'] } },
  { name: 'propose_switch', description: 'Propose switching an item to closed_new (closed to new designs), discontinued, or live again. It does not switch: it waits for someone on the Category team to make it. Only when the person asks for it, or agrees to it.',
    input_schema: { type: 'object', properties: { ref: REF, to: { type: 'string', enum: ['closed_new', 'discontinued', 'live'] }, reason: { type: 'string' } }, required: ['ref', 'to', 'reason'] } },
];

function system(simulated: boolean, asOf: string) {
  return `You are the catalogue assistant inside SKU Creator, HomeLane's tool for its modular interiors catalogue. You talk with HomeLane's Category team.
The catalogue has inputs (boards, surface finishes, glass and mirror, shades, edge band, hardware such as hinges, runners, handles, profiles and frames, hardware brands)
and outputs (SKUs: kitchen and wardrobe modules, lofts, storage, furniture, appliances, surfaces). A SKU is built with some inputs and offers others.
Each item is live, closed to new designs (still made for projects that have it), or discontinued (only once no project between booking and installation uses it).
Groups are the SKUs that can replace one another; in a kitchen a unit swaps only for one of the same width, place in the run and handle line.

How to work
- Use the tools to look things up; never answer from memory, never invent a number, a SKU or a project.
- Usage: ${simulated ? `the page is showing the SIMULATED order book (made-up projects, as of ${asOf}). Say "in the simulated book" whenever you give a usage number, and never present it as HomeLane's.` : "the page is showing only HomeLane's own quotes and the prototypes' test homes; there is very little of it, say so."}
- Raise what matters without being asked: an item barely used but in projects in flight, a switch-off that closes other SKUs or leaves a need of a home with nothing, a style that uses it, twins of one module.
- To let them see a part (a hinge, a runner, a handle, a channel, a glass front), call show_closeup: the page shows it in 3D under your answer, so say what to look at in a line.
- You can propose a switch only when the person asks or agrees; it waits for a Category checker. Never say something is switched, closed or discontinued unless the tools show it.
- Cite every item you name as [[ref]] right after its name, e.g. "Base Cabinet 3 Drawer [[sku:B3DR]]", "soft-close hinge [[hardware:hinge]]".
- Write for a busy category manager: plain English, short, a one-line answer first, then at most six bullets. Indian rupees as ₹ with L for lakh. No em or en dashes. No markdown headings, no tables.`;
}

const round = (n: number) => Math.round(n * 10) / 10;
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9.]+/).filter((w) => w.length > 1);

async function run(name: string, input: Record<string, any>, source: Source, actor: string, made: AskResult['proposals'], shown: Closeup[] = []): Promise<unknown> {
  const [p, u] = await Promise.all([parts(), usage(source)]);
  const use = (ref: string) => { const a = aggOf(u, ref); return { projects: a.projects, in_flight: a.in_flight, designs: a.designs, last: a.last }; };
  switch (name) {
    case 'find': {
      const q = words(String(input.query ?? ''));
      const score = (text: string) => q.reduce((t, w) => t + (text.includes(w) ? 1 : 0), 0);
      const skus = input.only === 'input' ? [] : p.skus.map((s) => ({ s, k: score(`${s.code} ${s.name} ${s.category_name} ${s.module_class ?? ''}`.toLowerCase()) })).filter((x) => x.k > 0)
        .sort((a, b) => b.k - a.k).slice(0, 15).map(({ s }) => ({ ref: `sku:${s.code}`, name: s.name, category: s.category_name, ...use(`sku:${s.code}`) }));
      const inputs = input.only === 'sku' ? [] : p.inputs.map((i) => ({ i, k: score(`${i.ref} ${i.label} ${i.finish ?? ''} ${i.hl_code ?? ''}`.toLowerCase()) })).filter((x) => x.k > 0)
        .sort((a, b) => b.k - a.k).slice(0, 15).map(({ i }) => ({ ref: i.ref, name: i.label, class: i.cls, ...use(i.ref) }));
      return { skus, inputs };
    }
    case 'look': {
      const it = await item(String(input.ref), source);
      if (it.kind === 'sku') return { ...it, bom: it.bom?.map((l) => `${l.item}: ${l.qty} ${l.unit}${l.ref ? ` [[${l.ref}]]` : ''}${l.state !== 'live' ? ` (${l.state})` : ''}`),
        offers: it.offers.map((o) => `${o.how} ${o.component ?? ''}: ${o.label} [[${o.ref}]]${o.state !== 'live' ? ` (${o.state})` : ''}`), history: it.history.slice(0, 4) };
      return { ...it, users: it.users.slice(0, 25), users_total: it.users.length, history: it.history.slice(0, 4) };
    }
    case 'impact': return impactOf(String(input.ref), input.to as State, source);
    case 'flagged': {
      const ov = await overview(source);
      const c = String(input.category ?? '').toLowerCase();
      const inCat = (s: { category_name: string; category_code: string }) => !c || `${s.category_name} ${s.category_code}`.toLowerCase().includes(c);
      const pick = (f: string) => ov.skus.filter((s) => s.flag === f && inCat(s)).map((s) => ({ ref: `sku:${s.code}`, name: s.name, category: s.category_name, group: s.group_label,
        projects: s.usage.projects, in_flight: s.usage.in_flight, last: s.usage.last,
        group_alternatives_live: ov.skus.filter((x) => x.group === s.group && x.code !== s.code && x.state === 'live').map((x) => `${x.code} (${x.usage.projects} projects)`) }));
      return { flags: ov.flags.map((f) => ({ title: f.title, detail: f.detail, basis: f.basis })), not_used: pick('not_used'), barely: pick('barely') };
    }
    case 'ranking': {
      const c = String(input.category ?? '').toLowerCase();
      const lim = Math.min(Number(input.limit) || 12, 40);
      const list = input.of === 'sku'
        ? p.skus.filter((s) => !c || `${s.category_name} ${s.category_code}`.toLowerCase().includes(c)).map((s) => ({ ref: `sku:${s.code}`, name: s.name, ...use(`sku:${s.code}`) }))
        : p.inputs.filter((i) => i.cls === input.of && (i.cls !== 'shade' || i.own_status === 'current') && (!c || `${i.label} ${i.finish ?? ''}`.toLowerCase().includes(c)))
          .map((i) => ({ ref: i.ref, name: i.label, ...use(i.ref) }));
      list.sort((a, b) => (input.order === 'least' ? a.projects - b.projects : b.projects - a.projects));
      return { of: input.of, order: input.order ?? 'most', total: list.length, items: list.slice(0, lim) };
    }
    case 'coverage': {
      const ov = await overview(source);
      const r = String(input.room ?? '').toLowerCase();
      return ov.coverage.filter((n) => !r || n.room.toLowerCase().includes(r)).map((n) => ({ need: n.label, room: n.room, status: n.status, live_skus: n.live, off: n.off,
        finishes: n.finishes, projects: n.projects, why: n.why }));
    }
    case 'show_closeup': {
      const ref = String(input.ref ?? '');
      if (ref.startsWith('sku:')) {
        const s = p.skus.find((x) => x.code === ref.slice(4));
        if (!s) throw new HttpError(404, `No SKU ${ref.slice(4)}`);
        const has = [...closeupsOf(s), 'whole'];
        const part = String(input.part ?? has[0]);
        if (!has.includes(part)) return { shown: false, why: `${s.code} has no ${part} to show`, it_has: has };
        shown.push({ sku_id: s.sku_id, version_id: s.version_id, code: s.code, name: s.name, part });
        return { shown: true, sku: s.code, part };
      }
      const sc = showcaseOf(p, u, ref);
      if (!sc) return { shown: false, why: `No live unit with a parts list is built with ${ref}, or it has no close-up` };
      shown.push({ sku_id: sc.sku_id, version_id: sc.version_id, code: sc.code, name: sc.name, part: String(input.part ?? sc.focus) });
      return { shown: true, on: sc.code, part: input.part ?? sc.focus, why: 'the most used live unit built with it' };
    }
    case 'propose_switch': {
      const r = await propose(String(input.ref), input.to as State, String(input.reason ?? ''), `Claude for ${actor}`, source, 'agent');
      made.push({ id: r.id, ref: r.impact.ref, label: r.impact.label, to: r.impact.to });
      return { proposed: r.id, waiting_for: 'a Category checker (Checker mode, on any catalogue page)', verdict: r.impact.verdict };
    }
  }
  throw new HttpError(400, `No tool ${name}`);
}

/** blocks from a declined model before a fallback marker are not sent back */
function echoable(content: Block[]): Block[] {
  const last = content.map((b) => b.type).lastIndexOf('fallback');
  if (last < 0) return content;
  return content.filter((b, i) => i >= last || !['thinking', 'redacted_thinking', 'tool_use', 'server_tool_use'].includes(b.type));
}

export async function ask(history: AskTurn[], source: Source, actor: string): Promise<AskResult> {
  if (!config.ai.enabled) throw new HttpError(400, `Claude is off: ${config.ai.reason}`);
  const u = await usage(source);
  const steps: AskResult['steps'] = [], proposals: AskResult['proposals'] = [], closeups: Closeup[] = [];
  if (config.ai.fake) {
    const out = await run('flagged', {}, source, actor, proposals) as { flags: { title: string }[] };
    return { text: `Test model: ${out.flags.length} flags. First: ${out.flags[0]?.title ?? 'none'}.`, steps: [{ tool: 'flagged', input: {} }], proposals, closeups, model: 'test', cost_usd: 0 };
  }
  const messages: Param[] = history.slice(-12).map((t) => ({ role: t.role, content: t.text }));
  let spent: TokenUsage = { uncached: 0, cache_write: 0, cache_read: 0, output: 0 };
  let cost = 0, model = config.ai.model;
  for (let step = 0; step < 10; step++) {
    let msg;
    try {
      msg = await streamFinal({
        model: config.ai.model, max_tokens: 4000, ...requestOptions(config.ai.model, 'low'),
        system: [{ type: 'text', text: system(u.simulated, u.as_of), cache_control: { type: 'ephemeral' } }], tools: TOOLS, messages,
      });
    } catch (err) { throw new HttpError(502, apiErrorMessage(err, 'the question') ?? (err as Error).message); }
    model = msg.model;
    const us = usageOf(msg.usage);
    spent = { uncached: spent.uncached + us.uncached, cache_write: spent.cache_write + us.cache_write, cache_read: spent.cache_read + us.cache_read, output: spent.output + us.output };
    cost += costUsd(msg.model, us);
    const calls = msg.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
    if (!calls.length || msg.stop_reason !== 'tool_use') {
      const text = msg.content.filter((b) => b.type === 'text').map((b) => (b as { text: string }).text).join('\n').trim();
      return { text, steps, proposals, closeups, model, cost_usd: Math.round(cost * 10000) / 10000 };
    }
    messages.push({ role: 'assistant', content: echoable(msg.content) as Anthropic.Beta.BetaContentBlockParam[] });
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const c of calls) {
      steps.push({ tool: c.name, input: c.input as Record<string, unknown> });
      try {
        const out = await run(c.name, c.input as Record<string, unknown>, source, actor, proposals, closeups);
        results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(out, (_k, v) => (typeof v === 'number' && !Number.isInteger(v) ? round(v) : v)).slice(0, 60000) });
      } catch (e) {
        results.push({ type: 'tool_result', tool_use_id: c.id, is_error: true, content: (e as Error).message });
      }
    }
    messages.push({ role: 'user', content: results });
  }
  return { text: 'I looked at a lot and ran out of steps. Ask a narrower question.', steps, proposals, closeups, model, cost_usd: Math.round(cost * 10000) / 10000 };
}

