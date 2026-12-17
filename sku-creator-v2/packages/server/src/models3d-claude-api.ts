// The 3D screen's Claude route (models3d-claude.ts): what it can draw and costs, a run over chosen items (checks.run, as
// asking for models; it spends from V2's key, so its cost is said first and it stops at its cap), each run's progress,
// pictures and results, and a run's results put in New as a change set by the person who asks (items.draft, held to
// their categories). A run never proposes, approves or publishes by itself. One run at a time; each is kept in
// .data/photo-3d/<run>/ with its photos, renders and index.json, as the script's runs were.
import fs from 'node:fs';
import path from 'node:path';
import { claude, type ModelPort } from '@v2/agents';
import type { ParamValue } from '@v2/geometry';
import { need, needScope, proposeSet, type Actor, type Store } from '@v2/store';
import { COST_PER_ITEM, DESIGNS, designFor, drawToPhotos, editsOf, MODELS, spent, type PhotoItem, type PhotoResult } from './models3d-claude.ts';
import type { Models3D } from './models3d.ts';

type Body = Record<string, unknown>;
type Reply = { status?: number; type?: string; body: unknown; event?: boolean };
export interface ClaudeDeps {
  /** the item as GET /api/items/:sku shows it to this person (its size, evidence, design type and settings) */
  item: (sku: string, a: Actor) => Promise<{ name: string; size: PhotoItem['size']; evidence: PhotoItem['evidence']; generator: string | null; parameters: { key: string; default_value: ParamValue }[] }>;
  /** its nth photo in V2's catalogue, or null */
  photo: (sku: string, n: number) => Promise<Buffer | null>;
  /** a Claude port (tests pass their own) */
  port?: () => ModelPort | null;
}
export interface Run {
  id: string; by: string; model: string; state: 'running' | 'done' | 'failed'; at: string; done_at: string | null;
  cap: number; cost: number; current: string | null; error: string | null; set: number | null;
  items: { sku_id: string; code: string; name: string; category: string; design: string }[];
  results: PhotoResult[];
}

export const RUN_CAP_USD = Number(process.env.V2_3D_CAP_USD ?? process.env.TV3D_CAP_USD ?? 3);
export const RUN_MAX_ITEMS = 20;
const TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg' };

export function claudeRoutes(store: Store, m: Models3D, deps: ClaudeDeps) {
  const root = () => path.join(path.dirname(m.dir!), 'photo-3d');
  // V2's one ledger, whatever store or copy the server runs on: a copy's run spends from the same key
  const ledger = () => process.env.V2_3D_LEDGER ?? path.resolve(import.meta.dirname, '../../../.data/3d-spend.jsonl');
  let running: Run | null = null;
  const save = (r: Run) => fs.writeFileSync(path.join(root(), r.id, 'index.json'), JSON.stringify(r, null, 2));
  const load = (id: string): Run | null => {
    if (running?.id === id) return running;
    const f = path.join(root(), id, 'index.json');
    return /^[\w-]+$/.test(id) && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) as Run : null;
  };
  const runs = () => (fs.existsSync(root()) ? fs.readdirSync(root()).filter((d) => fs.existsSync(path.join(root(), d, 'index.json'))).sort().reverse().slice(0, 12)
    .map((d) => load(d)!).filter((r) => r.items).map(({ results: _r, ...r }) => ({ ...r, drawn: _r.filter((x) => !x.error).length })) : []);

  /** the chosen items, each with the design type it is drawn on, or why it can't be */
  async function plan(skus: string[]) {
    const rows = (await m.board()).rows, out: Run['items'] = [], cannot: { sku_id: string; code: string; why: string }[] = [];
    for (const sku of skus) {
      const r = rows.find((x) => x.sku_id === sku || x.code === sku);
      if (!r) { cannot.push({ sku_id: sku, code: sku, why: 'not a live item' }); continue; }
      const design = designFor(r.category_code, r.name);
      if (!design) { cannot.push({ sku_id: r.sku_id, code: r.code, why: `no design type on the Claude route for ${r.category_code} yet` }); continue; }
      out.push({ sku_id: r.sku_id, code: r.code, name: r.name, category: r.category_code, design });
    }
    return { items: out, cannot };
  }

  async function go(r: Run, a: Actor) {
    const port = (deps.port ?? claude)();
    let cost = 0;
    try {
      if (!port) throw new Error('no Claude key for V2 (~/.protos/sku-creator-v2.env)');
      for (const x of r.items) {
        r.current = x.code; save(r);
        try {
          const j = await deps.item(x.sku_id, a);
          const photos: Buffer[] = [];
          for (let n = 0; n < 8; n++) { const ph = await deps.photo(x.sku_id, n); if (!ph) break; photos.push(ph); }
          const sz = j.size, size = sz && sz.width_mm && sz.depth_mm && sz.height_mm ? sz : null;
          const it: PhotoItem = { sku_id: x.sku_id, code: x.code, name: j.name, category: x.category, size, evidence: j.evidence ?? [], photos, generator: j.generator,
            params: Object.fromEntries((j.parameters ?? []).map((p) => [p.key, p.default_value])) };
          const res = await drawToPhotos(it, x.design, { port, model: r.model, dir: path.join(root(), r.id), ledger: ledger(), cap: r.cap, spentSoFar: () => cost, addSpend: (u) => { cost += u; r.cost = Math.round(cost * 10000) / 10000; } });
          r.results.push(res);
        } catch (e) {
          const msg = (e as Error).message;
          r.results.push({ code: x.code, sku_id: x.sku_id, name: x.name, design: x.design, photos: 0, size: null, assumed_size: null, params: {}, seen: '', done: null, rounds: [], cost: 0, error: msg });
          if (/cap/.test(msg)) { r.error = msg; break; }
        }
        save(r);
      }
      r.state = r.results.some((x) => !x.error) ? 'done' : 'failed';
    } catch (e) { r.state = 'failed'; r.error = (e as Error).message; }
    r.current = null; r.done_at = new Date().toISOString(); r.cost = Math.round(cost * 10000) / 10000;
    save(r);
    if (running === r) running = null;
  }

  async function get(p: string, q: URLSearchParams): Promise<Reply | null> {
    if (p === '/api/models/claude') {
      return { body: { designs: Object.entries(DESIGNS).map(([key, d]) => ({ key, label: d.label })), models: Object.keys(MODELS), cost_per_item: COST_PER_ITEM,
        cap_usd: RUN_CAP_USD, max_items: RUN_MAX_ITEMS, spent_usd: Math.round(spent(ledger()) * 100) / 100, key: !!(deps.port ?? claude)(), running: running ? { ...running } : null, runs: runs() } };
    }
    if (p === '/api/models/claude/estimate') {
      const model = q.get('model') === 'sonnet' ? 'sonnet' : 'opus', pl = await plan((q.get('skus') ?? '').split(',').filter(Boolean));
      return { body: { ...pl, model, usd: Math.round(pl.items.length * COST_PER_ITEM[model] * 100) / 100, cap_usd: RUN_CAP_USD } };
    }
    const rm = p.match(/^\/api\/models\/claude\/runs\/([\w-]+)$/);
    if (rm) { const r = load(rm[1]); return r ? { body: r } : { status: 404, body: { error: `no run ${rm[1]}` } }; }
    const fm = p.match(/^\/api\/models\/claude\/runs\/([\w-]+)\/file\/([\w.-]+\.(png|jpg))$/);
    if (fm) {
      const f = path.join(root(), fm[1], fm[2]);
      if (!load(fm[1]) || !fs.existsSync(f)) return { status: 404, body: { error: 'no such file' } };
      return { type: TYPES[path.extname(f)], body: fs.readFileSync(f) };
    }
    return null;
  }

  async function post(p: string, b: Body, a: Actor): Promise<Reply | null> {
    if (p === '/api/models/claude/runs') {
      need(a, 'checks.run', 'draw items to their photos with Claude');
      if (running) throw new Error(`a run is going already (${running.id}, ${running.current ?? 'starting'}): one at a time`);
      const skus = (Array.isArray(b.skus) ? b.skus : []).map(String);
      if (!skus.length) throw new Error('say which items');
      if (skus.length > RUN_MAX_ITEMS) throw new Error(`at most ${RUN_MAX_ITEMS} items a run`);
      const pl = await plan(skus);
      if (!pl.items.length) throw new Error(`none of these can be drawn on Claude yet: ${pl.cannot.map((c) => `${c.code} (${c.why})`).join('; ')}`);
      for (const x of pl.items) needScope(a, x.category, x.code);
      const model = MODELS[String(b.model ?? 'opus')] ?? MODELS.opus;
      const id = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      fs.mkdirSync(path.join(root(), id), { recursive: true });
      const r: Run = { id, by: a.by, model, state: 'running', at: new Date().toISOString(), done_at: null, cap: Math.min(RUN_CAP_USD, Number(b.cap_usd ?? RUN_CAP_USD) || RUN_CAP_USD),
        cost: 0, current: null, error: null, set: null, items: pl.items, results: [] };
      running = r; save(r);
      void go(r, a);
      return { status: 201, body: { ...r, cannot: pl.cannot } };
    }
    const pm = p.match(/^\/api\/models\/claude\/runs\/([\w-]+)\/propose$/);
    if (pm) {
      need(a, 'items.draft', 'put a Claude run\'s models in New');
      const r = load(pm[1]);
      if (!r) throw new Error(`no run ${pm[1]}`);
      if (r.state === 'running') throw new Error('the run is still going');
      if (r.set) throw new Error(`its results are change set #${r.set} already`);
      const edits = editsOf(r.results, r.model), skus = Object.keys(edits);
      if (!skus.length) throw new Error('the run drew nothing to propose');
      for (const x of r.items.filter((i) => skus.includes(i.sku_id))) needScope(a, x.category, x.code);
      const kinds = [...new Set(r.items.filter((i) => skus.includes(i.sku_id)).map((i) => DESIGNS[i.design].label.toLowerCase()))].join(', ');
      const title = `3D drawn to the real product by Claude: ${skus.length} item${skus.length === 1 ? '' : 's'} (${kinds})`;
      const reason = b.reason == null ? title : String(b.reason);
      const made = await proposeSet(store, 'bulk', { skus, edit: {}, edits, title } as never, { by: a.by, reason, evidence: b.evidence == null ? `Claude run ${r.id} (${r.model}), $${r.cost.toFixed(2)}` : String(b.evidence) });
      r.set = made.set; save(r);
      return { status: 201, body: made };
    }
    return null;
  }
  return { get, post };
}
