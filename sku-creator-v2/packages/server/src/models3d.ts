// The 3D platform (docs/3d-platform.md, PD 14 Nov 2026): one way in (a job: an item version, a setting, why), one way out
// (its GLB, thumbnails, check report and 3D status, kept by what makes it). It runs in V2's server process, the one that
// holds the store: a loop takes jobs from the queue and builds each in a worker thread, so screens never wait on it.
// Jobs come from:
//   - a person opening an item's model on the Configurator (a preview: first in the queue);
//   - a change going live: it follows the store's outbox as any consumer does, and asks for each item a publish touched;
//   - a person asking for a group on the 3D screen (a batch), or asking again for one that failed (a repair);
//   - the geometry code changing: every live item's model made on older code is made again, last in the queue.
// The modular route only, so far: no Claude, nothing spent. A stand-in or an item with no design type is not built.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { nucleusDrawn } from '@v2/engine';
import type { ParamValue, VersionFull } from '@v2/geometry';
import {
  ack, board3d, cursors, endJob, enqueue, feed, keepModel, keptByHash, keptDefaults, masters, requeueRunning, routeOf, settingHash, takeJob, sha256, uploadsShown,
  type Item3D, type Job3D, type JobWhy, type ModelReport, type Store, type StoredItem,
} from '@v2/store';
import { buildModel, FILES, type BuildIn, type BuildOut } from './models3d-build.ts';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const CONSUMER = 'models3d';

/** The revision of the code a model is drawn by: every file of the geometry package and the engine's Nucleus cutting
 *  (configure.ts). A change to any of them makes every kept model older than the code, to be made again. */
export function geometryRev(root = ROOT): string {
  const h = crypto.createHash('sha256');
  const walk = (d: string) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p); else if (/\.ts$/.test(f.name)) h.update(path.relative(root, p)).update(fs.readFileSync(p));
    }
  };
  walk(path.join(root, 'packages/geometry/src'));
  h.update(fs.readFileSync(path.join(root, 'packages/engine/src/configure.ts')));
  // the pictures too (PD, 14 Nov 2026: sharper thumbnails): a change to the renderer or the thumbnail sizes makes them again
  for (const f of ['packages/server/src/render.ts', 'packages/server/src/models3d-build.ts']) h.update(fs.readFileSync(path.join(root, f)));
  return h.digest('hex').slice(0, 16);
}

export const item3d = (it: StoredItem): Item3D => ({ sku_id: it.sku_id, version_id: it.version_id, code: it.code, name: it.name, category_code: it.category_code, generator_key: it.version.generator_key ?? null });

export interface Models3DOptions {
  /** where the files are kept (.data/models); none switches the platform off */
  dir: string | null;
  /** the code's revision (geometryRev(), or a test's own) */
  rev?: string;
  /** build in a worker thread (the server) or in the same thread (tests) */
  thread?: boolean;
  /** how often to look for new jobs and new events when idle, ms */
  idleMs?: number;
}

export type Models3D = ReturnType<typeof models3d>;

export function models3d(store: Store, o: Models3DOptions) {
  const rev = o.rev ?? (o.dir ? geometryRev() : 'off');
  const dir = o.dir;
  let running = false, timer: NodeJS.Timeout | null = null, current: Job3D | null = null, worker: Worker | null = null, lastError: string | null = null;
  const waiting = new Map<number, { ok: (x: BuildOut) => void; no: (e: Error) => void }>();
  let seq = 0;

  // what a Nucleus module is cut by: Latest's Nucleus layer, by its hash (worked out once for each Latest)
  let layerFor: { latest: string; layer: unknown; hash: string | null } | null = null;
  const nucleusLayer = async () => {
    const latest = await store.latestId();
    if (!latest) return { layer: null, hash: null };
    if (layerFor?.latest !== latest) {
      const layer = (await store.version(latest)).policy.nucleus ?? null;
      layerFor = { latest, layer, hash: layer ? sha256(layer).slice(0, 16) : null };
    }
    return layerFor;
  };

  /** What a model of this item at this setting is made from, and the hash it is kept by. */
  async function target(it: StoredItem, setting: Record<string, ParamValue> = {}) {
    const v = it.version as VersionFull;
    let drawn = v, layer: string | null = null;
    if (v.generator_key === 'nucleus.module@1') {
      const nx = await nucleusLayer();
      if (nx.layer) { drawn = nucleusDrawn(v, { params: setting }, await store.vocab(), nx.layer as never); layer = nx.hash; }
    }
    const sh = settingHash(setting);
    return { drawn, setting, setting_hash: sh, layer, hash: sha256({ version: it.version_id, setting: sh, generator: v.generator_key ?? null, rev, nucleus: layer }) };
  }

  /** a model built off the main thread (or in it, for tests) */
  function build(input: BuildIn): Promise<BuildOut> {
    if (!o.thread) return buildModel(input);
    if (!worker) {
      worker = new Worker(new URL('./models3d-thread.ts', import.meta.url), { execArgv: ['--import', 'tsx'] });
      worker.unref();
      worker.on('message', (m: { id: number; out?: BuildOut; error?: string }) => {
        const w = waiting.get(m.id); waiting.delete(m.id);
        if (w) (m.error ? w.no(new Error(m.error)) : w.ok(m.out!));
      });
      worker.on('error', (e) => { for (const w of waiting.values()) w.no(e); waiting.clear(); worker = null; });
      worker.on('exit', () => { for (const w of waiting.values()) w.no(new Error('the 3D worker stopped')); waiting.clear(); worker = null; });
    }
    const id = ++seq;
    return new Promise((ok, no) => { waiting.set(id, { ok, no }); worker!.postMessage({ id, input }); });
  }

  const fileDir = (hash: string) => path.join(dir!, hash.slice(0, 2), hash);
  /** a kept model's file, if it is there */
  const filePath = (hash: string, name: string) => {
    if (!dir || !/^[0-9a-f]{64}$/.test(hash) || !FILES.has(name)) return null;
    const f = path.join(fileDir(hash), name);
    return fs.existsSync(f) ? f : null;
  };

  /** One job: built, checked, its files written and the model kept. A stand-in, an item with no design type, or a model
   *  already kept (unless it is a repair) is skipped, with why. */
  async function run(j: Job3D) {
    const t0 = performance.now();
    const items = await store.itemsHeld();
    const it = items.get(`${j.sku_id}|${j.version_id}`);
    if (!it) return endJob(store, j.id, { state: 'skipped', ms: 0, error: 'the item version is gone' });
    const route = routeOf(it.version.generator_key);
    if (route === 'none' || route === 'stand-in') return endJob(store, j.id, { state: 'skipped', ms: 0, error: route === 'none' ? 'no design type draws it' : 'a stand-in shape: not built until it has a design of its own' });
    const t = await target(it, j.setting as Record<string, ParamValue>);
    const had = await keptByHash(store, t.hash);
    if (had && j.why !== 'repair') return endJob(store, j.id, { state: 'skipped', ms: 0, model: t.hash, error: 'already kept' });
    const hex = Object.fromEntries((await masters(store, 'shade')).map((m) => [m.code, (m.data as { hex?: string }).hex ?? null]));
    const out = await build({ code: it.code, version: t.drawn, setting: t.setting, hex });
    const files: Record<string, string> = {};
    if (Object.keys(out.files).length) {
      fs.mkdirSync(fileDir(t.hash), { recursive: true });
      for (const [name, bytes] of Object.entries(out.files)) { fs.writeFileSync(path.join(fileDir(t.hash), name), bytes); files[name] = name; }
    }
    const report: ModelReport = {
      ok: out.ok, checks: out.checks, bounds_mm: out.bounds_mm, expected_mm: out.expected_mm, parts: out.parts, triangles: out.triangles,
      from: { generator: it.version.generator_key!, setting: t.setting, ...(t.layer ? { nucleus_layer: t.layer } : {}) }, spend_usd: 0,
    };
    const ms = performance.now() - t0;
    await keepModel(store, { hash: t.hash, sku_id: it.sku_id, version_id: it.version_id, setting_hash: t.setting_hash, generator_key: it.version.generator_key!, rev, route, ok: out.ok, report, files, made_by: 'code (3D platform)', made_at: store.now(), ms });
    await endJob(store, j.id, { state: out.ok ? 'done' : 'failed', ms, model: t.hash, error: out.ok ? null : out.checks.filter((c) => !c.ok).map((c) => `${c.id}: ${c.what}`).join('; ') });
  }

  /** what went live since it last looked: each item version a publish or a change set put live, asked for */
  async function follow() {
    const mine = (await cursors(store)).find((c) => c.consumer === CONSUMER);
    // the first time: from now, not the whole history
    if (!mine) { const top = (await store.db.query<{ id: number | null }>(`select max(id) as id from outbox`)).rows[0]?.id ?? 0; await ack(store, CONSUMER, top); return 0; }
    const ev = await feed(store, mine.last_id, 200);
    if (!ev.length) return 0;
    const items = await store.itemsHeld(), ask: StoredItem[] = [];
    for (const e of ev) {
      const p = e.payload as { sku_id?: string; version_id?: string | null; items?: { sku_id: string; version_id: string | null }[] };
      const list = e.kind === 'item.published' ? [{ sku_id: p.sku_id!, version_id: p.version_id ?? null }] : e.kind === 'set.published' ? p.items ?? [] : [];
      for (const x of list) { const it = x.version_id ? items.get(`${x.sku_id}|${x.version_id}`) : null; if (it && ['modular', 'designed'].includes(routeOf(it.version.generator_key))) ask.push(it); }
    }
    if (ask.length) await queue(ask, 'publish', 'code (on publish)');
    await ack(store, CONSUMER, ev[ev.length - 1].id);
    return ask.length;
  }

  /** item versions into the queue at their own setting, each with the model it would make */
  async function queue(list: StoredItem[], why: JobWhy, by: string, batch?: string) {
    const jobs = [];
    for (const it of list) jobs.push({ sku_id: it.sku_id, version_id: it.version_id, code: it.code, setting: {}, target: (await target(it)).hash });
    return enqueue(store, jobs, { why, by, batch });
  }

  /** every live item's kept model made on older code, asked for again (last in the queue) */
  async function rebuildStale() {
    const kept = await keptDefaults(store), { live } = await store.liveItems();
    const stale = live.filter((it) => { const k = kept.get(it.version_id); return k && k.rev !== rev; });
    return stale.length ? queue(stale, 'rebuild', 'code (the geometry code changed)') : { queued: 0, skipped: 0, ids: [] };
  }

  const nudge = () => { if (running && !current) { if (timer) clearTimeout(timer); timer = setTimeout(tick, 0); timer.unref?.(); } };

  async function tick() {
    if (!running) return;
    let busy = false;
    try {
      await follow();
      const j = await takeJob(store);
      if (j) {
        busy = true; current = j;
        try { await run(j); } catch (e) { lastError = (e as Error).message; await endJob(store, j.id, { state: 'failed', ms: 0, error: lastError }); }
        current = null;
      }
    } catch (e) { lastError = (e as Error).message; }
    if (running) { timer = setTimeout(tick, busy ? 0 : o.idleMs ?? 3000); timer.unref?.(); }
  }

  return {
    rev,
    get on() { return !!dir; },
    /** the folder its files are kept in (the Claude runs keep theirs beside it) */
    get dir() { return dir; },
    /** the loop started: a job left running by a server that stopped waits again, and models on older code are asked for */
    async start() {
      if (!dir || running) return;
      fs.mkdirSync(dir, { recursive: true });
      running = true;
      await requeueRunning(store);
      await rebuildStale().catch((e) => { lastError = (e as Error).message; });
      timer = setTimeout(tick, 0); timer.unref?.();
    },
    async stop() { running = false; if (timer) clearTimeout(timer); timer = null; if (worker) { await worker.terminate(); worker = null; } },
    /** the loop told something changed: look now rather than at the next idle tick */
    nudge,
    state: () => ({ on: !!dir, running, current: current ? { id: current.id, code: current.code, why: current.why } : null, last_error: lastError, rev }),
    target, queue, follow, rebuildStale, filePath,
    /** a job run now, in this call (tests and scripts; the loop does the same) */
    runOne: async () => { await follow(); const j = await takeJob(store); if (j) await run(j); return j; },
    /** an uploaded model's file kept under its own hash (the file's sha256), as the platform keeps its own */
    saveUpload(glb: Buffer): string {
      if (!dir) throw new Error('the 3D platform is off on this server (no folder for its files)');
      const hash = crypto.createHash('sha256').update(glb).digest('hex');
      fs.mkdirSync(fileDir(hash), { recursive: true });
      const f = path.join(fileDir(hash), 'model.glb');
      if (!fs.existsSync(f)) fs.writeFileSync(f, glb);
      return hash;
    },
    /** the uploaded model this item version shows (PD, 23 Nov 2026: real beds), its file, if there is one */
    async uploadShown(version_id: string) {
      if (!dir) return null;
      const k = (await uploadsShown(store)).get(version_id);
      const f = k ? filePath(k.hash, 'model.glb') : null;
      return k && f ? { hash: k.hash, file: f, by: k.made_by } : null;
    },
    /** this item's model at its own setting: an uploaded one it shows, else the one kept on this code; asked for (a
     *  preview) when neither */
    async keptOrAsk(it: StoredItem, by: string) {
      if (!dir) return null;
      const up = (await uploadsShown(store)).get(it.version_id), upFile = up ? filePath(up.hash, 'model.glb') : null;
      if (upFile) return upFile;
      if (!['modular', 'designed'].includes(routeOf(it.version.generator_key))) return null;
      const t = await target(it);
      const k = await keptByHash(store, t.hash);
      if (k?.ok) return filePath(k.hash, 'model.glb');
      if (!k) { await queue([it], 'preview', by); nudge(); }
      return null;
    },
    board: async () => board3d(store, (await store.liveItems()).live.map(item3d), rev),
  };
}
