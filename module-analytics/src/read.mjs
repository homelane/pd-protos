// Claude reads each module's construction (PD, 25 Nov 2026: "a platform using the Claude key ... passing every single
// nucleus module through it"), with V2's own key (PD's pick, 25 Nov 2026) through V2's own client, read from
// ~/.protos/sku-creator-v2.env and never printed or stored. A construction already read (the same carcass and fronts
// as written, the same kind) is not read again; its modules share the reading. Every call and its cost goes in this
// app's own ledger (.data/claude-spend.jsonl), and a run stops at its cap.
//   npm run read -- --trial            about 50 modules across both brands, $5 cap
//   npm run read -- --all --cap 80     every module, under a cap PD sets
//   npm run read -- --ids 1,2,3 --cap 1
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { OUT as BUILT, V2_DIR } from './construct.mjs';
import { SYSTEM, TOOL, prompt } from './reading.mjs';

export const READINGS = path.resolve(import.meta.dirname, '../.data/readings.json');
export const SPEND = path.resolve(import.meta.dirname, '../.data/claude-spend.jsonl');
const MODULES = path.resolve(import.meta.dirname, '../.data/modules.json');
export const MODEL = process.env.MA_MODEL ?? 'claude-opus-5-5';

const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1] ?? true; };
export const spentSoFar = () => (fs.existsSync(SPEND) ? fs.readFileSync(SPEND, 'utf8').split('\n').filter(Boolean).reduce((s, l) => s + JSON.parse(l).cost, 0) : 0);

/** The trial: name twins across brands, the B-series base family, then a spread over brand and kind, live first. */
export function trialIds(modules, n = 50) {
  const live = modules.filter((m) => m.status === 'live');
  const pick = new Set();
  const byId = new Map(modules.map((m) => [m.id, m]));
  // 1. 8 twin pairs, across kinds
  const dc = live.filter((m) => m.group === 'DesignCafe' && m.twin.length);
  for (const kind of ['Base', 'Wall', 'Tall', 'Loft', 'Base', 'Wall', 'Tall', 'Base']) {
    const d = dc.find((m) => m.kind === kind && !pick.has(m.id) && byId.get(m.twin[0])?.status === 'live');
    if (d) { pick.add(d.id); pick.add(d.twin[0]); }
  }
  // 2. the base family B1S, B2S, B1DR, B2DR, B3DR, and their DesignCafe namesakes
  for (const name of ['B1S', 'B2S', 'B1DR', 'B2DR', 'B3DR', 'B1S1DR']) for (const m of live.filter((x) => x.name.replace(/-DC$/i, '') === name)) pick.add(m.id);
  // 3. a spread over the rest, every 37th so it reaches across brands and kinds
  const rest = live.filter((m) => !pick.has(m.id));
  for (let i = 0; pick.size < n && i < rest.length * 37; i += 37) pick.add(rest[i % rest.length].id);
  return [...pick].slice(0, n);
}

async function main() {
  const { modules } = JSON.parse(fs.readFileSync(MODULES, 'utf8'));
  const built = JSON.parse(fs.readFileSync(BUILT, 'utf8')).modules;
  const readings = fs.existsSync(READINGS) ? JSON.parse(fs.readFileSync(READINGS, 'utf8')) : { model: MODEL, byKey: {}, modules: {} };
  const ids = arg('--trial') ? trialIds(modules) : arg('--all') ? modules.map((m) => m.id) : String(arg('--ids') ?? '').split(',').filter(Boolean).map(Number);
  if (!ids.length) { console.log('say --trial, --all or --ids'); return; }
  const cap = Number(arg('--cap') ?? (arg('--trial') ? 5 : NaN));
  if (!Number.isFinite(cap)) { console.log('a run other than the trial needs --cap <dollars>'); return; }
  const byId = new Map(modules.map((m) => [m.id, m]));
  // the modules each unread construction stands for; the first is the one sent
  const todo = new Map();
  for (const id of ids) {
    const c = built[id]; if (!c) continue;
    readings.modules[id] = c.readKey;
    if (readings.byKey[c.readKey]) continue;
    todo.set(c.readKey, [...(todo.get(c.readKey) ?? []), id]);
  }
  console.log(`${ids.length} modules, ${new Set(ids.map((i) => built[i]?.readKey)).size} constructions, ${todo.size} not read yet; cap $${cap}; model ${MODEL}`);
  if (arg('--plan')) return;
  const { claude, usageOf } = await import(pathToFileURL(path.join(V2_DIR, 'packages/agents/src/claude.ts')).href);
  const api = claude();
  if (!api) { console.log("V2's key file is not there: ~/.protos/sku-creator-v2.env"); return; }

  let runCost = 0, done = 0, failed = 0, stop = null;
  const save = () => fs.writeFileSync(READINGS, JSON.stringify(readings));
  const queue = [...todo];
  async function worker() {
    while (queue.length && !stop) {
      if (runCost + 0.08 > cap) { stop = `the run reached its $${cap} cap`; break; }
      const [key, mids] = queue.shift();
      const m = byId.get(mids[0]), c = built[mids[0]];
      try {
        const res = await api.create({
          model: MODEL, max_tokens: 5000,
          system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
          tools: [TOOL], tool_choice: { type: 'auto' },
          messages: [{ role: 'user', content: prompt(m, c) }],
        });
        const u = usageOf(MODEL, res.usage);
        runCost += u.cost;
        fs.appendFileSync(SPEND, `${JSON.stringify({ at: new Date().toISOString(), module: m.id, key, model: res.model ?? MODEL, in: u.in, out: u.out, cache_read: u.cache_read, cache_write: u.cache_write, cost: +u.cost.toFixed(6) })}\n`);
        const t = res.content.find((b) => b.type === 'tool_use');
        if (!t || res.stop_reason === 'max_tokens') throw new Error(`no complete reading (${res.stop_reason})`);
        readings.byKey[key] = { ...t.input, read: new Date().toISOString(), from: m.id, cost: +u.cost.toFixed(5) };
        done++;
        if (done % 10 === 0) { save(); console.log(`  ${done} read, $${runCost.toFixed(2)}`); }
      } catch (e) {
        failed++;
        console.log(`  ${m.name}: ${String(e.message ?? e).slice(0, 160)}`);
      }
    }
  }
  await Promise.all(Array.from({ length: Number(arg('--parallel') ?? 6) }, worker));
  readings.model = MODEL; save();
  const covered = ids.filter((i) => readings.byKey[built[i]?.readKey]).length;
  console.log(`${done} constructions read, ${failed} failed, $${runCost.toFixed(3)} this run ($${spentSoFar().toFixed(2)} in all); ${covered} of ${ids.length} modules now have a reading${stop ? `; stopped: ${stop}` : ''}`);
  if (done) console.log(`about $${(runCost / done).toFixed(4)} a construction`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
