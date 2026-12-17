// The 3D screen's API (docs/3d-platform.md, sections 3 and 6). Reads need only a sign-in: nothing in them is a cost.
// Asking for models (a batch, a repair) is running a check (checks.run); marking what needs no model is drafting
// (items.draft, held to the role's categories); agreeing a drawn model of a non-modular item is approving
// (items.approve, held to its categories). Every mark is a change in Activity.
import fs from 'node:fs';
import { enqueue, jobs, job, keepUpload, keptOf, marks3d, need, needScope, queueSummary, setMark3d, STATUSES, type Actor, type ModelReport, type Row3D, type Status3D, type Store } from '@v2/store';
import type { Models3D } from './models3d.ts';
import { claudeRoutes, type ClaudeDeps } from './models3d-claude-api.ts';

type Body = Record<string, unknown>;
type Reply = { status?: number; type?: string; body: unknown; event?: boolean };
const TYPES: Record<string, string> = { '.glb': 'model/gltf-binary', '.png': 'image/png' };

/** categories where every live item has no design type, under "services" or "custom": offered on the screen as ones a
 *  person may mark as needing no model. Never marked by code. */
function suggestions(rows: Row3D[]) {
  const by = new Map<string, { n: number; none: number }>();
  for (const r of rows) { const c = by.get(r.category_code) ?? { n: 0, none: 0 }; c.n++; if (r.route === 'none' && r.status === 'none') c.none++; by.set(r.category_code, c); }
  return [...by].filter(([k, c]) => /^(services|custom)\./.test(k) && c.n === c.none).map(([k, c]) => ({ category: k, items: c.n })).sort((a, b) => b.items - a.items);
}

const pick = (rows: Row3D[], q: { category?: string | null; status?: string | null; q?: string | null; route?: string | null; has?: string | null }) => {
  const want = q.status ? new Set(q.status.split(',')) : null, words = (q.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return rows.filter((r) => (!q.category || r.category_code === q.category || r.category_code.startsWith(`${q.category}.`))
    && (!want || want.has(r.status)) && (!q.route || r.route === q.route) && (q.has !== 'model' || !!r.model)
    && words.every((w) => r.code.toLowerCase().includes(w) || r.name.toLowerCase().includes(w)));
};

export function models3dRoutes(store: Store, m: Models3D, deps?: ClaudeDeps) {
  const off = (): Reply => ({ status: 503, body: { error: 'the 3D platform is off on this server (no folder for its files)' } });
  // the Claude route (models3d-claude-api.ts): bought items drawn to their photos
  const cl = deps ? claudeRoutes(store, m, deps) : null;

  async function get(p: string, q: URLSearchParams): Promise<Reply | null> {
    if (!p.startsWith('/api/models/')) return null;
    if (cl && p.startsWith('/api/models/claude')) { if (!m.on) return off(); const r = await cl.get(p, q); if (r) return r; }
    const fm = p.match(/^\/api\/models\/file\/([0-9a-f]{64})\/([a-z0-9-]+\.(glb|png))$/);
    if (fm) {
      const f = m.filePath(fm[1], fm[2]);
      if (!f) return { status: 404, body: { error: 'no such file' } };
      return { type: TYPES[`.${fm[3]}`], body: fs.readFileSync(f) };
    }
    if (!m.on) return off();
    if (p === '/api/models/board') {
      const b = await m.board();
      const cats = Object.entries(b.by).map(([category, c]) => ({ category, ...c })).sort((x, y) => x.category.localeCompare(y.category));
      return { body: { statuses: STATUSES, totals: b.totals, categories: cats, queue: await queueSummary(store), worker: m.state(), marks: b.marks, suggest_not_needed: suggestions(b.rows) } };
    }
    if (p === '/api/models/items') {
      const rows = pick((await m.board()).rows, { category: q.get('category'), status: q.get('status'), q: q.get('q'), route: q.get('route'), has: q.get('has') });
      const offset = Number(q.get('offset') ?? 0), limit = Math.min(Number(q.get('limit') ?? 200), 1000);
      return { body: { total: rows.length, rows: rows.slice(offset, offset + limit) } };
    }
    if (p === '/api/models/estimate') {
      const plan = await planBatch(q.get('category'), q.get('status'), q.get('q'));
      return { body: plan.summary };
    }
    const im = p.match(/^\/api\/models\/item\/([^/]+)$/);
    if (im) {
      const sku = decodeURIComponent(im[1]);
      const row = (await m.board()).rows.find((r) => r.sku_id === sku);
      if (!row) return { status: 404, body: { error: `no live item ${sku}` } };
      return { body: { row, kept: await keptOf(store, sku), jobs: await jobs(store, { sku, limit: 20 }), marks: (await marks3d(store)).filter((x) => x.key === sku || row.category_code === x.key || row.category_code.startsWith(`${x.key}.`)) } };
    }
    if (p === '/api/models/jobs') return { body: { jobs: await jobs(store, { state: q.get('state') ?? undefined, batch: q.get('batch') ?? undefined, limit: Number(q.get('limit') ?? 100) }), queue: await queueSummary(store), worker: m.state() } };
    return { status: 404, body: { error: 'not found' } };
  }

  /** what a batch would ask for: the live items in a category (and statuses) that have a design type, and what it costs */
  async function planBatch(category?: string | null, status?: string | null, words?: string | null) {
    const rows = pick((await m.board()).rows, { category, status: status ?? 'drawn', q: words })
      .filter((r) => r.route === 'modular' || r.route === 'designed');
    const qs = await queueSummary(store);
    const per = qs.ms_per_job ?? 600;
    return { rows, summary: { items: rows.length, modular: rows.filter((r) => r.route === 'modular').length, designed: rows.filter((r) => r.route === 'designed').length, ms_per_item: per, minutes: Math.ceil((rows.length * per) / 60000), spend_usd: 0, waiting_now: Object.values(qs.waiting).reduce((a, b) => a + b, 0) } };
  }

  async function post(p: string, b: Body, a: Actor): Promise<Reply | null> {
    if (!p.startsWith('/api/models/')) return null;
    if (!m.on) return off();
    if (cl && p.startsWith('/api/models/claude')) { const r = await cl.post(p, b, a); if (r) return r; }
    const reason = b.reason == null ? undefined : String(b.reason);
    // the Configurator opening an item: its own model asked for if not kept (a preview, first in the queue), and its status
    if (p === '/api/models/preview') {
      const sku = String(b.sku ?? '');
      const it = (await store.liveItems()).live.find((x) => x.sku_id === sku);
      if (!it) throw new Error(`no live item ${sku}`);
      const before = await jobs(store, { sku, state: 'queued', limit: 1 });
      const kept = await m.keptOrAsk(it, a.by);
      const row = (await m.board()).rows.find((r) => r.sku_id === sku)!;
      const asked = !kept && (before.length > 0 || (await jobs(store, { sku, state: 'queued', limit: 1 })).length > 0 || (await jobs(store, { sku, state: 'running', limit: 1 })).length > 0);
      return { body: { status: row.status, why: row.why, model: row.model, asked } };
    }
    if (p === '/api/models/batch') {
      need(a, 'checks.run', 'ask for 3D models');
      const statuses = b.status == null ? 'drawn' : String(b.status);
      for (const s of statuses.split(',')) if (!STATUSES.includes(s as Status3D)) throw new Error(`no 3D status ${s}`);
      const plan = await planBatch(b.category == null ? null : String(b.category), statuses, b.q == null ? null : String(b.q));
      if (!plan.rows.length) return { body: { ...plan.summary, queued: 0, skipped: 0, batch: null } };
      const items = await store.itemsHeld();
      const batch = `b-${store.now().replace(/[^0-9]/g, '').slice(0, 14)}`;
      const r = await m.queue(plan.rows.map((x) => items.get(`${x.sku_id}|${x.version_id}`)!).filter(Boolean), 'batch', a.by, batch);
      m.nudge();
      return { status: 201, body: { ...plan.summary, ...r, batch } };
    }
    const rm = p.match(/^\/api\/models\/jobs\/(\d+)\/retry$/);
    if (rm) {
      need(a, 'checks.run', 'ask for a 3D model again');
      const j = await job(store, Number(rm[1]));
      if (!j) throw new Error(`no 3D job ${rm[1]}`);
      const it = (await store.itemsHeld()).get(`${j.sku_id}|${j.version_id}`);
      if (!it) throw new Error('the item version is gone');
      const r = await enqueue(store, [{ sku_id: j.sku_id, version_id: j.version_id, code: j.code, setting: j.setting, target: null }], { why: 'repair', by: a.by });
      m.nudge();
      return { status: 201, body: r };
    }
    // an uploaded model (PD, 23 Nov 2026: "let V2 keep uploaded GLBs and swap in real beds"): a GLB made elsewhere (3D
    // Studio's real beds) for a live item's version, kept with what made it and its checks, and shown in place of the
    // platform's own (a mark, a change in Activity: undone, the item shows its own model again). Drafting, held to the
    // role's categories, as marking what needs a model is
    if (p === '/api/models/upload') {
      const sku = String(b.sku ?? ''), glb = Buffer.from(String(b.glb ?? ''), 'base64');
      const row = (await m.board()).rows.find((r) => r.sku_id === sku);
      if (!row) throw new Error(`no live item ${sku}`);
      need(a, 'items.draft', 'upload a 3D model'); needScope(a, row.category_code, row.code);
      if (b.version_id != null && String(b.version_id) !== row.version_id) throw new Error(`${row.code}'s live version is ${row.version_id}, not ${String(b.version_id)}: made for an older version`);
      if (glb.length < 20 || glb.toString('latin1', 0, 4) !== 'glTF' || glb.readUInt32LE(4) !== 2) throw new Error('not a binary glTF 2.0 file (.glb)');
      if (glb.length > 40e6) throw new Error(`${(glb.length / 1e6).toFixed(1)} MB: a model is 40 MB at most`);
      const source = String(b.source ?? a.by).slice(0, 60);
      const rep = (b.report ?? {}) as Partial<ModelReport>;
      const report: ModelReport = { ok: b.ok !== false, checks: Array.isArray(rep.checks) ? rep.checks : [], bounds_mm: rep.bounds_mm ?? { w: 0, d: 0, h: 0 },
        expected_mm: rep.expected_mm ?? { param: { w: null, d: null, h: null }, stated: { w: null, d: null, h: null } }, parts: Number(rep.parts ?? 0), triangles: Number(rep.triangles ?? 0),
        from: { generator: `upload:${source}`, setting: {} }, spend_usd: 0 };
      const hash = m.saveUpload(glb);
      await keepUpload(store, { hash, sku_id: row.sku_id, version_id: row.version_id, source, ok: report.ok, report, files: { 'model.glb': 'model.glb' }, by: a.by });
      if (b.show === false) return { status: 201, body: { hash, shown: false } };
      const change = await setMark3d(store, { scope: 'item', key: row.sku_id, kind: 'upload', value: hash, version_id: row.version_id }, { by: a.by, reason: reason ?? `uploaded by ${source}`, subject: `3D ${row.code}` });
      return { status: 201, body: { hash, shown: true, change } };
    }
    if (p === '/api/models/mark') {
      const scope = String(b.scope ?? ''), key = String(b.key ?? ''), kind = String(b.kind ?? 'need'), value = b.value == null || b.value === '' ? null : String(b.value);
      if (scope !== 'category' && scope !== 'item') throw new Error('a mark is on a category or an item');
      let version_id: string | null = null, subject = `3D ${scope} ${key}`;
      if (scope === 'item') {
        const row = (await m.board()).rows.find((r) => r.sku_id === key);
        if (!row) throw new Error(`no live item ${key}`);
        subject = `3D ${row.code}`;
        needScope(a, row.category_code, row.code);
        if (kind === 'upload') {
          need(a, 'items.draft', 'choose which uploaded 3D model an item shows');
          version_id = row.version_id;
        } else if (kind === 'approval') {
          need(a, 'items.approve', 'agree a 3D model');
          if (value && row.route !== 'designed') throw new Error(`${row.code} is ${row.route}: ${row.route === 'modular' ? 'its model is its cut list, checked by code; nothing to agree' : 'there is no drawn model to agree'}`);
          if (value && row.status !== 'checked') throw new Error(`${row.code} is ${row.status}: a model is agreed once every check has passed`);
          version_id = row.version_id;
        } else need(a, 'items.draft', 'mark what needs a 3D model');
      } else {
        if (kind !== 'need') throw new Error('a model is agreed item by item');
        need(a, 'items.draft', 'mark what needs a 3D model');
        needScope(a, key, `category ${key}`);
      }
      const change = await setMark3d(store, { scope, key, kind: kind as 'need' | 'approval' | 'upload', value, version_id }, { by: a.by, reason, subject });
      return { body: { change } };
    }
    return { status: 404, body: { error: 'not found' } };
  }

  return { get, post };
}
