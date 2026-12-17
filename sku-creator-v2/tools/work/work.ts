// Prototype work on Claude's API, not PD's Claude account (PD, 9 Nov 2026: "move whatever task or work is doable with
// the API to using the API instead of using my regular credits for the prototypes ... it has to be model-specific. We
// cannot be using Opus 5.5 for everything. Only for the high-end, very accurate, forward-looking thinking work will we use
// Opus. For others, we will decide whether to use Sonnet or Haiku"). A job is a brief and a tier; the worker runs it as an
// agent on that tier's model with a few plain tools, and keeps every call's cost in its own ledger.
//
//   tier    model              for
//   opus    claude-opus-5-5    high-end, very accurate, forward-looking work: designs new from photos, engine and
//                              architecture, specs and plans, reviews that decide what ships
//   sonnet  claude-sonnet-5-5  rounds on existing work (fixes against review notes, tuning against photos), routine code,
//                              tests, scripts, docs and SPEC updates, data mapping
//   haiku   claude-haiku-5-5   reading and sorting: colours and materials off photos, extraction, classification,
//                              summaries, bulk per-item checks
//
// Key: V2's (~/.protos/sku-creator-v2.env, PD 9 Nov 2026: "V2's key for now"), read by @v2/agents and never printed. Spend:
// its own ledger and cap ($50, PD), ~/.protos/claude-work/spend.jsonl, apart from V2's own agents' ledger and their $20.
// A job reads anything in Protos but keys, tokens and database addresses; writes only the files its brief allows; runs
// only the commands its brief allows (no shell: no pipes, no chaining). Its transcript and report go to
// ~/.protos/claude-work/runs/<run>/.
//
//   npx tsx tools/work/work.ts --tier sonnet --brief <brief.md> --cwd <dir> --write '<glob>' [--write ...]
//       [--allow '<command prefix>' ...] [--name <label>] [--max-turns 80] [--budget <$ for this run>]
//   npx tsx tools/work/work.ts --spent        what the work has spent, by tier and by run
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';
import { claude, usageOf, type Model } from '@v2/agents';
import { SECRET, allowedPath, commandOk, dropOldImages, globRe, stopFor, within, words } from './guard.ts';

export const TIERS: Record<string, Model> = { opus: 'claude-opus-5-5', sonnet: 'claude-sonnet-5-5', haiku: 'claude-haiku-5-5' };
const CAP = Number(process.env.CLAUDE_WORK_CAP ?? 50);
const HOME = process.env.CLAUDE_WORK_HOME ?? path.join(os.homedir(), '.protos/claude-work');
const LEDGER = path.join(HOME, 'spend.jsonl');
const PROTOS = path.resolve(import.meta.dirname, '../../..');

const arg = (k: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : undefined; };
const args = (k: string) => process.argv.flatMap((a, i) => (a === `--${k}` ? [process.argv[i + 1]] : []));

interface Line { at: string; run: string; name: string; tier: string; model: string; cost: number; in: number; out: number; cache_read: number; cache_write: number }
export function spent(): { total: number; lines: Line[] } {
  if (!fs.existsSync(LEDGER)) return { total: 0, lines: [] };
  const lines = fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Line);
  return { total: lines.reduce((a, l) => a + l.cost, 0), lines };
}

if (process.argv.includes('--spent')) {
  const { total, lines } = spent(), by = (k: keyof Line) => [...lines.reduce((m, l) => m.set(String(l[k]), (m.get(String(l[k])) ?? 0) + l.cost), new Map<string, number>())];
  console.log(`$${total.toFixed(2)} of $${CAP} in ${lines.length} calls`);
  for (const [k, v] of by('tier')) console.log(`  ${k.padEnd(8)} $${v.toFixed(2)}`);
  for (const [k, v] of by('run')) console.log(`  ${k.padEnd(40)} $${v.toFixed(2)}`);
  process.exit(0);
}

const tier = arg('tier') ?? '', model = TIERS[tier];
const briefFile = arg('brief'), cwd = path.resolve(arg('cwd') ?? process.cwd());
if (!model || !briefFile) { console.error('Usage: work.ts --tier opus|sonnet|haiku --brief <file> --cwd <dir> --write <glob> [--allow <command>] [--name <label>]'); process.exit(1); }
if (!within(PROTOS, cwd)) throw new Error(`a job works inside Protos, not ${cwd}`);
const brief = fs.readFileSync(briefFile, 'utf8');
const writable = args('write').map((g) => globRe(path.resolve(cwd, g)));
const allowed = args('allow');
const name = arg('name') ?? path.basename(briefFile, path.extname(briefFile));
const maxTurns = Number(arg('max-turns') ?? 80), budget = Number(arg('budget') ?? CAP);
const run = `${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}-${name}`;
const dir = path.join(HOME, 'runs', run);
fs.mkdirSync(dir, { recursive: true });
const port = claude();
if (!port) throw new Error("V2's key is not on this Mac");

const inside = (p: string) => allowedPath(PROTOS, cwd, p);

// ------------------------------------------------------------------------------------------------- the tools --
const TOOLS: Anthropic.Beta.BetaTool[] = [
  { name: 'read_file', description: 'Read a file. Text comes back with line numbers (offset and limit in lines); a .png, .jpg or .jpeg comes back as the image itself, so you can look at photos and renders.',
    input_schema: { type: 'object', properties: { path: { type: 'string' }, offset: { type: 'number' }, limit: { type: 'number' } }, required: ['path'] } },
  { name: 'list_files', description: 'List a folder, or the files under it matching a glob (** for any depth).',
    input_schema: { type: 'object', properties: { dir: { type: 'string' }, glob: { type: 'string' } }, required: ['dir'] } },
  { name: 'grep', description: 'Lines matching a regular expression in a file or under a folder (up to 200).',
    input_schema: { type: 'object', properties: { pattern: { type: 'string' }, path: { type: 'string' } }, required: ['pattern', 'path'] } },
  { name: 'write_file', description: 'Write a whole file. Only the files your brief allows.',
    input_schema: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] } },
  { name: 'edit_file', description: 'Replace old_string with new_string in a file (old_string must occur once, unless replace_all). Only the files your brief allows.',
    input_schema: { type: 'object', properties: { path: { type: 'string' }, old_string: { type: 'string' }, new_string: { type: 'string' }, replace_all: { type: 'boolean' } }, required: ['path', 'old_string', 'new_string'] } },
  { name: 'run', description: `Run a command (no shell: no pipes, redirects or chaining). Allowed: ${allowed.length ? allowed.map((a) => `"${a} ..."`).join(', ') : 'none'}.`,
    input_schema: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'] } },
  { name: 'finish', description: 'End the job with your report (plain words: what you did, what you checked, what is left).',
    input_schema: { type: 'object', properties: { report: { type: 'string' } }, required: ['report'] } },
];


async function use(name: string, x: Record<string, unknown>): Promise<string | Anthropic.Beta.BetaToolResultBlockParam['content']> {
  if (name === 'read_file') {
    const p = inside(String(x.path));
    if (/\.(png|jpe?g)$/i.test(p)) {
      let file = p;
      // a large picture is sent at most 1400 px across
      if (fs.statSync(p).size > 900_000) { file = path.join(os.tmpdir(), `cw-${process.pid}-${path.basename(p)}`); await new Promise((r) => execFile('sips', ['-Z', '1400', p, '--out', file], () => r(null))); }
      return [{ type: 'text', text: `${String(x.path)}:` }, { type: 'image', source: { type: 'base64', media_type: /\.png$/i.test(p) ? 'image/png' : 'image/jpeg', data: fs.readFileSync(file).toString('base64') } }];
    }
    const lines = fs.readFileSync(p, 'utf8').split('\n'), from = Math.max(0, Number(x.offset ?? 1) - 1), n = Number(x.limit ?? 2000);
    return lines.slice(from, from + n).map((l, i) => `${String(from + i + 1).padStart(5)}  ${l}`).join('\n') + (from + n < lines.length ? `\n(${lines.length - from - n} more lines)` : '');
  }
  if (name === 'list_files') {
    const d = inside(String(x.dir)), re = x.glob ? globRe(path.resolve(d, String(x.glob))) : null, out: string[] = [];
    const walk = (p: string, depth: number) => { for (const e of fs.readdirSync(p, { withFileTypes: true })) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const f = path.join(p, e.name);
      if (!re) { out.push(path.relative(d, f) + (e.isDirectory() ? '/' : '')); continue; }
      if (e.isDirectory() && depth < 8) walk(f, depth + 1); else if (re.test(f)) out.push(path.relative(d, f));
      if (out.length > 500) return;
    } };
    walk(d, 0);
    return out.slice(0, 500).join('\n') || '(nothing)';
  }
  if (name === 'grep') {
    const p = inside(String(x.path)), re = new RegExp(String(x.pattern)), out: string[] = [];
    const scan = (f: string) => { if (SECRET.test(f) || !/\.(ts|tsx|js|mjs|cjs|json|md|html|css|csv|txt)$/.test(f)) return; fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (out.length < 200 && re.test(l)) out.push(`${path.relative(cwd, f)}:${i + 1}: ${l.slice(0, 300)}`); }); };
    const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name === 'node_modules' || e.name === '.git' || e.name === '.data') continue; const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else scan(f); } };
    if (fs.statSync(p).isDirectory()) walk(p); else scan(p);
    return out.join('\n') || '(no match)';
  }
  if (name === 'write_file' || name === 'edit_file') {
    const p = inside(String(x.path));
    if (!writable.some((re) => re.test(p))) throw new Error(`${String(x.path)} is not a file this brief may change`);
    if (name === 'write_file') { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, String(x.content)); return `wrote ${String(x.path)}`; }
    const s = fs.readFileSync(p, 'utf8'), a = String(x.old_string), n = s.split(a).length - 1;
    if (!n) throw new Error('old_string is not in the file');
    if (n > 1 && !x.replace_all) throw new Error(`old_string is in the file ${n} times: give more of it, or replace_all`);
    fs.writeFileSync(p, x.replace_all ? s.split(a).join(String(x.new_string)) : s.replace(a, () => String(x.new_string)));
    return `edited ${String(x.path)}`;
  }
  if (name === 'run') {
    const c = String(x.command).trim(), w = words(c);
    if (!w || !commandOk(PROTOS, cwd, c, allowed, w)) throw new Error(`not an allowed command, or a path it names is outside Protos or a secret: ${c}`);
    return new Promise((resolve) => execFile(w[0], w.slice(1), { cwd, timeout: 5 * 60 * 1000, maxBuffer: 8 << 20, env: { ...process.env, ANTHROPIC_API_KEY: '' } }, (err, out, errOut) => {
      const text = `${out}${errOut ? `\n${errOut}` : ''}`.trim();
      resolve(`${err ? `exit ${err.code ?? 'error'}\n` : ''}${text.length > 12000 ? `${text.slice(0, 4000)}\n...\n${text.slice(-8000)}` : text || '(no output)'}`);
    }));
  }
  throw new Error(`no tool ${name}`);
}

// ------------------------------------------------------------------------------------------------- the loop --
const SYSTEM = `You do one job on PD's private prototypes (Protos, on his Mac), working in ${cwd}, with the tools given.
Do the job your brief sets, as well as it can be done, and nothing outside it. Read before you change; check your work
with the commands you are allowed. Plain words in anything you write, no em or en dashes. When the job is done, or you
cannot go further, call finish with a report: what you did, what you checked, what is left or uncertain.`;

const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: brief }];
const log = (o: unknown) => fs.appendFileSync(path.join(dir, 'transcript.jsonl'), `${JSON.stringify(o)}\n`);
// the least a call of each tier can cost before it is made; after a call, the last call's cost (with room for growth) is
// the estimate when it is larger, since a long job's calls grow with their conversation
const margin: Record<string, number> = { opus: 0.6, sonnet: 0.3, haiku: 0.03 };
let lastCost = 0;
let runCost = 0, report: string | null = null;
log({ run, tier, model, cwd, write: args('write'), allow: allowed, brief });
console.log(`${run}: ${tier} (${model}), cap $${CAP}, spent so far $${spent().total.toFixed(2)}`);

for (let turn = 0; turn < maxTurns && report === null; turn++) {
  const stop = stopFor(spent().total, runCost, Math.max(margin[tier], lastCost * 1.5), CAP, budget);
  if (stop) { report = stop; break; }
  dropOldImages(messages);
  // the brief, the tools and everything up to the latest turn are cached between calls
  // the brief, the tools and everything up to the latest turn are cached between calls: the mark goes on the last text or
  // tool result (a thinking block cannot carry it)
  const cacheAt = (() => {
    const c = messages[messages.length - 1]?.content;
    if (!Array.isArray(c)) return null;
    for (let k = c.length - 1; k >= 0; k--) if (c[k]!.type === 'tool_result' || c[k]!.type === 'text') return c[k] as unknown as { cache_control?: unknown };
    return null;
  })();
  if (cacheAt) cacheAt.cache_control = { type: 'ephemeral' };
  const p = {
    model, max_tokens: tier === 'haiku' ? 16000 : 32000, system: [{ type: 'text' as const, text: SYSTEM, cache_control: { type: 'ephemeral' as const } }], tools: TOOLS, messages,
    ...(tier === 'haiku' ? {} : { thinking: { type: 'adaptive' as const }, output_config: { effort: tier === 'opus' ? 'high' : 'medium' } }),
  } as Parameters<NonNullable<typeof port>['create']>[0];
  let msg: Anthropic.Beta.BetaMessage;
  try { msg = await port.create(p); }
  catch (e) { if (!/effort|output_config/i.test(String((e as Error).message))) throw e; const { output_config: _o, ...q } = p as typeof p & { output_config?: unknown }; msg = await port.create(q); }
  if (cacheAt) delete cacheAt.cache_control;
  const u = usageOf(model, msg.usage);
  runCost += u.cost;
  lastCost = u.cost;
  fs.mkdirSync(HOME, { recursive: true });
  fs.appendFileSync(LEDGER, `${JSON.stringify({ at: new Date().toISOString(), run, name, tier, model, ...u } satisfies Line)}\n`);
  messages.push({ role: 'assistant', content: msg.content as Anthropic.Beta.BetaContentBlockParam[] });
  log({ turn, stop: msg.stop_reason, cost: u.cost, content: msg.content.filter((b) => b.type !== 'thinking') });
  const calls = msg.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use');
  if (!calls.length) {
    // a reply with no tool call: the job goes on with a nudge (a reply that ran out of room while reasoning gets one too)
    messages.push({ role: 'user', content: msg.stop_reason === 'end_turn' ? 'Carry on with the job, or call finish with your report.' : 'Your reply ran out of room before a tool call. Make one tool call now, or call finish with your report.' });
    continue;
  }
  const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
  for (const c of calls) {
    if (c.name === 'finish') { report = String((c.input as { report?: string }).report ?? ''); results.push({ type: 'tool_result', tool_use_id: c.id, content: 'done' }); continue; }
    try { const out = await use(c.name, c.input as Record<string, unknown>); results.push({ type: 'tool_result', tool_use_id: c.id, content: out }); log({ tool: c.name, input: c.input, ok: true }); }
    catch (e) { results.push({ type: 'tool_result', tool_use_id: c.id, content: String((e as Error).message), is_error: true }); log({ tool: c.name, input: c.input, error: String((e as Error).message) }); }
  }
  messages.push({ role: 'user', content: results });
  process.stdout.write(`  turn ${turn + 1}: ${calls.map((c) => c.name).join(', ')} ($${runCost.toFixed(3)})\n`);
}

const out = report ?? `Stopped after ${maxTurns} turns without a report.`;
fs.writeFileSync(path.join(dir, 'report.md'), `# ${run}\n\n${tier} (${model}), $${runCost.toFixed(2)}\n\n${out}\n`);
console.log(`\n${out}\n\n${tier}: $${runCost.toFixed(2)} this run; the work $${spent().total.toFixed(2)} of $${CAP}. Report: ${path.join(dir, 'report.md')}`);
