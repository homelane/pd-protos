// Phase 2's scripts share: where the store lives, reading v1's catalogue from the copy (phase0 clone on :4191, never
// v1 itself), and writing each published version down as a file people can read (data/versions/, tracked).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { VersionFull } from '@v2/geometry';
import type { Vocab } from '@v2/engine';
import { lastCheck, type Store } from '@v2/store';

export const ROOT = path.resolve(import.meta.dirname, '../..');
export const STORE_DIR = process.env.V2_STORE ?? path.join(ROOT, '.data/store');
const API = process.env.CLONE_API ?? 'http://127.0.0.1:4191';
const get = async <T>(u: string): Promise<T> => { const r = await fetch(API + u); if (!r.ok) throw new Error(`${API}${u}: ${r.status}`); return r.json() as Promise<T>; };

interface Row { id: string; code: string; status: string; current_version_id: string | null }
interface Bundle { sku: { id: string; code: string; name: string; category_code: string }; version: VersionFull }

/** Every live SKU's current version, and every version a preset reaches, from the copy of v1. */
export async function fromClone() {
  const [library, meta] = await Promise.all([get<Row[]>('/api/skus'), get<Vocab & Record<string, unknown>>('/api/meta')]);
  const vocab: Vocab = {
    materials: meta.materials.map(({ code, name }) => ({ code, name })),
    shades: meta.shades.map(({ code, name, finish_code }) => ({ code, name, finish_code })),
    finishes: meta.finishes.map(({ code, name }) => ({ code, name })),
    hardware: (meta.hardware ?? []).map(({ code, name }) => ({ code, name })),
  };
  const out = new Map<string, Bundle & { live: boolean }>();
  const load = async (s: string, v: string, live: boolean) => {
    const k = `${s}|${v}`;
    if (out.has(k)) { if (live) out.get(k)!.live = true; return; }
    const b = await get<Bundle>(`/api/skus/${s}?version=${v}`);
    out.set(k, { ...b, live });
    for (const c of (b.version.geometry as { preset?: { components?: { sku_id: string; version_id: string }[] } } | null)?.preset?.components ?? []) await load(c.sku_id, c.version_id, false);
  };
  for (const r of library.filter((x) => x.status === 'current' && x.current_version_id)) await load(r.id, r.current_version_id!, true);
  const items = [...out.values()].map((b) => ({ sku_id: b.sku.id, version_id: b.version.id, code: b.sku.code, name: b.sku.name, category_code: b.sku.category_code, version: b.version, live: b.live }));
  return { vocab, items };
}

/** A version as a readable file: its record, its check's summary, its policy and card rates in full, and its items'
 *  own cost rows by count and content (they are rebuilt from the copy of v1 by the seed). */
export async function exportVersion(store: Store, id: string) {
  const rec = await store.record(id);
  const [rows, pol, check] = await Promise.all([store.costRows(id), store.policyRows(id), lastCheck(store, id)]);
  const card = rows.filter((r) => !r.key.startsWith('item.')), own = rows.filter((r) => r.key.startsWith('item.'));
  const file = path.join(ROOT, 'data/versions', `${id}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const { sha256 } = await import('@v2/store');
  fs.writeFileSync(file, JSON.stringify({
    ...rec,
    content: await store.content(id),
    check: check && { at: check.at, ok: check.ok, against: check.against, items: check.items, priced: check.priced, lost_price: check.lost_price.length, selling_differs: check.selling_differs.length,
      rates_changed: check.rates_changed, policy_changed: check.policy_changed, summary: check.summary, not_yet: check.not_yet },
    policy: pol.map(({ layer, key, value, source, made_by, made_at }) => ({ layer, key, value, source, made_by, made_at })),
    rates: card.map(({ key, unit, city, value, from, source, label, assumed, made_by, made_at }) => ({ key, unit, city, value, from, source, label, ...(assumed ? { assumed } : {}), made_by, made_at })),
    item_rows: { count: own.length, content: sha256(own.map((r) => [r.key, r.city, r.unit, r.value])) },
  }, null, 1));
  return file;
}

/** Latest's snapshot beside the bundle, for consumers (SpaceCraft reads it from phase 3). */
export async function writeLatestSnapshot(store: Store) {
  const id = await store.latestId();
  if (!id) return null;
  const rec = await store.record(id);
  const r = await store.db.query<{ data: unknown; bytes: number }>(`select data, bytes from snapshot where id = $1`, [rec.snapshot]);
  const file = path.join(ROOT, 'dist', `snapshot-${id}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(r.rows[0].data));
  return { file, mb: +(r.rows[0].bytes / 1e6).toFixed(2) };
}

/** A copy of v2's store for a script or a test to work on: refused while a server holds it, recovered first if a
 *  process left it without closing. */
export async function copyStore(dest: string) {
  const { Store } = await import('@v2/store');
  // V2's store on its Postgres (7 Nov 2026): cloned while its server runs, into a database dropped when the copy closes
  const { cloneDb, realUrl } = await import('../../tools/pg-lib.ts');
  const real = realUrl();
  const pgUp = real && await import('pg').then(async ({ default: pg }) => { const c = new pg.Client({ connectionString: real }); try { await c.connect(); await c.end(); return true; } catch { return false; } });
  if (real && pgUp && !process.env.V2_STORE) {
    const c = await cloneDb(real, `v2c_${crypto.randomBytes(6).toString('hex')}`);
    return Store.open(c.url, { dropOnClose: true });
  }
  if (fs.existsSync(`${STORE_DIR}.lock`)) {
    const pid = Number(fs.readFileSync(`${STORE_DIR}.lock`, 'utf8'));
    let alive = false;
    try { process.kill(pid, 0); alive = true; } catch { /* gone */ }
    if (alive) throw new Error(`v2's store is open in process ${pid} (its server?): stop it first, this runs on a copy`);
    await (await Store.open(STORE_DIR)).close();
  }
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(STORE_DIR, dest, { recursive: true });
  return Store.open(dest);
}
