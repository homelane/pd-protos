// Drawing bought items to their photos on Claude, in the studio (forked 18 Nov 2026 from V2's models3d-claude-api.ts,
// which keeps working in V2 untouched). A run takes up to 20 items, draws each on its design type from its photos and
// size (draw.ts), renders and compares over a few rounds, and keeps photos, renders and index.json in
// .data/runs/<run>/. It spends from V2's key (PD, 18 Nov 2026: "V2's key"), counted in V2's own 3D ledger
// (.data/3d-spend.jsonl in SKU Creator V2), and stops at its cap. One run at a time.
// A run's results go to V2 only when a person asks: as a change set in V2's New, proposed as "3D Studio", which a
// person checks, approves and publishes on V2's screens. The studio never approves or publishes.
import fs from 'node:fs';
import path from 'node:path';
import { claude, type ModelPort } from './claude.ts';
import { getGenerator as v2Generator } from '../../SKU Creator V2/packages/geometry/src/index.ts';
import { COST_PER_ITEM, DESIGNS, designFor, drawToPhotos, editsOf, MODELS, spent, type PhotoItem, type PhotoResult } from './draw.ts';
import * as v2 from './v2.ts';

export const RUN_CAP_USD = Number(process.env.STUDIO_3D_CAP_USD ?? process.env.V2_3D_CAP_USD ?? 3);
export const RUN_MAX_ITEMS = 20;
export const LEDGER = process.env.V2_3D_LEDGER ?? path.join(v2.V2_DIR, '.data/3d-spend.jsonl');

export interface Run {
  id: string; by: string; model: string; state: 'running' | 'done' | 'failed'; at: string; done_at: string | null;
  cap: number; cost: number; current: string | null; error: string | null; set: number | null;
  items: { sku_id: string; code: string; name: string; category: string; design: string }[];
  results: PhotoResult[];
}

export function runs(dataDir: string, port: () => ModelPort | null = claude) {
  const root = path.join(dataDir, 'runs');
  let running: Run | null = null;
  const save = (r: Run) => { fs.mkdirSync(path.join(root, r.id), { recursive: true }); fs.writeFileSync(path.join(root, r.id, 'index.json'), JSON.stringify(r, null, 2)); };
  const load = (id: string): Run | null => {
    if (running?.id === id) return running;
    const f = path.join(root, id, 'index.json');
    return /^[\w-]+$/.test(id) && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) as Run : null;
  };
  const list = () => (fs.existsSync(root) ? fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'index.json'))).sort().reverse().slice(0, 20)
    .map((d) => load(d)!).map(({ results, ...r }) => ({ ...r, drawn: results.filter((x) => !x.error).length })) : []);

  /** the chosen items, each with the design type it is drawn on, or why it can't be */
  async function plan(ids: string[]) {
    const out: Run['items'] = [], cannot: { code: string; why: string }[] = [];
    for (const id of ids) {
      const r = await v2.row(id);
      if (!r) { cannot.push({ code: id, why: 'not a live item in V2' }); continue; }
      const design = designFor(r.category_code, r.name);
      if (!design) { cannot.push({ code: r.code, why: `no design type on the Claude route for ${r.category_code} yet` }); continue; }
      out.push({ sku_id: r.sku_id, code: r.code, name: r.name, category: r.category_code, design });
    }
    return { items: out, cannot };
  }

  async function go(r: Run) {
    const p = port();
    let cost = 0;
    try {
      if (!p) throw new Error('no Claude key: V2\'s key file (~/.protos/sku-creator-v2.env) is not there');
      for (const x of r.items) {
        r.current = x.code; save(r);
        try {
          const j = await v2.item(x.sku_id) as { name: string; size: PhotoItem['size']; evidence: PhotoItem['evidence']; generator: string | null; parameters: { key: string; default_value: never }[] };
          const photos: Buffer[] = [];
          for (let n = 0; n < 8; n++) { const ph = await v2.photo(x.sku_id, n); if (!ph) break; photos.push(ph); }
          const sz = j.size, size = sz && sz.width_mm && sz.depth_mm && sz.height_mm ? sz : null;
          const it: PhotoItem = { sku_id: x.sku_id, code: x.code, name: j.name, category: x.category, size, evidence: j.evidence ?? [], photos, generator: j.generator,
            params: Object.fromEntries((j.parameters ?? []).map((q) => [q.key, q.default_value])) };
          r.results.push(await drawToPhotos(it, x.design, { port: p, model: r.model, dir: path.join(root, r.id), ledger: LEDGER, cap: r.cap, spentSoFar: () => cost, addSpend: (u) => { cost += u; r.cost = Math.round(cost * 10000) / 10000; } }));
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

  return {
    root, load,
    info: () => ({ designs: Object.entries(DESIGNS).map(([key, d]) => ({ key, label: d.label })), models: Object.keys(MODELS), cost_per_item: COST_PER_ITEM,
      cap_usd: RUN_CAP_USD, max_items: RUN_MAX_ITEMS, spent_usd: Math.round(spent(LEDGER) * 100) / 100, key: !!port(), running: running ? { ...running } : null, runs: list() }),
    async estimate(ids: string[], model: string) {
      const m = model === 'sonnet' ? 'sonnet' : 'opus', pl = await plan(ids);
      return { ...pl, model: m, usd: Math.round(pl.items.length * COST_PER_ITEM[m] * 100) / 100, cap_usd: RUN_CAP_USD };
    },
    async start(ids: string[], model: string, by: string, capUsd?: number) {
      if (running) throw new Error(`a run is going already (${running.id}, ${running.current ?? 'starting'}): one at a time`);
      if (!ids.length) throw new Error('say which items');
      if (ids.length > RUN_MAX_ITEMS) throw new Error(`at most ${RUN_MAX_ITEMS} items a run`);
      const pl = await plan(ids);
      if (!pl.items.length) throw new Error(`none of these can be drawn on Claude yet: ${pl.cannot.map((c) => `${c.code} (${c.why})`).join('; ')}`);
      const id = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const r: Run = { id, by, model: MODELS[model] ?? MODELS.opus, state: 'running', at: new Date().toISOString(), done_at: null,
        cap: Math.min(RUN_CAP_USD, capUsd || RUN_CAP_USD), cost: 0, current: null, error: null, set: null, items: pl.items, results: [] };
      running = r; save(r);
      void go(r);
      return { ...r, cannot: pl.cannot };
    },
    /** a run's results into V2's New as one change set (a person's ask); only design types V2 also has, since V2 draws
     *  an item from its design type and settings with its own code */
    async propose(id: string, reason?: string) {
      const r = load(id);
      if (!r) throw new Error(`no run ${id}`);
      if (r.state === 'running') throw new Error('the run is still going');
      if (r.set) throw new Error(`its results are V2 change set #${r.set} already`);
      const all = editsOf(r.results, r.model) as Record<string, { design: { generator: string } }>;
      const edits = Object.fromEntries(Object.entries(all).filter(([, e]) => !!v2Generator(e.design.generator)));
      const skus = Object.keys(edits);
      if (!skus.length) throw new Error(Object.keys(all).length ? 'none of its design types is in V2 yet: V2 can\'t draw them' : 'the run drew nothing to propose');
      const kinds = [...new Set(r.items.filter((i) => skus.includes(i.sku_id)).map((i) => DESIGNS[i.design].label.toLowerCase()))].join(', ');
      const title = `3D drawn to the real product by Claude, from the 3D Studio: ${skus.length} item${skus.length === 1 ? '' : 's'} (${kinds})`;
      const made = await v2.propose({ kind: 'bulk', spec: { skus, edit: {}, edits, title }, reason: reason ?? title, evidence: `3D Studio run ${r.id} (${r.model}), $${r.cost.toFixed(2)}` });
      r.set = made.set; save(r);
      return made;
    },
  };
}
