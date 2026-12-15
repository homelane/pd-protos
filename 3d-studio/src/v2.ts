// SKU Creator V2, as the studio sees it (PD, 18 Nov 2026: the 3D creator forked out of V2, V2 untouched). The studio
// reads V2's live items, their versions, photos and shades over V2's own API, with V2's token, acting as "3D Studio".
// It writes one thing back: a change set in New, which a person checks, approves and publishes on V2's screens. It
// never approves or publishes, and never reads or shows a cost.
//
// The token is V2's .data/token (V2_TOKEN_FILE elsewhere): read here, sent only to V2 on this Mac, never printed.
import fs from 'node:fs';
import path from 'node:path';

export const V2_DIR = process.env.STUDIO_V2_DIR ?? path.resolve(import.meta.dirname, '../../SKU Creator V2');
export const V2_URL = process.env.STUDIO_V2 ?? 'http://127.0.0.1:4192';
export const BY = '3D Studio';
const TOKEN_FILE = process.env.V2_TOKEN_FILE ?? path.join(V2_DIR, '.data/token');
const token = () => fs.readFileSync(TOKEN_FILE, 'utf8').trim();

async function call(p: string, init?: { body?: object; raw?: boolean }) {
  // a read is tried three times (a connection V2 closed between requests fails once); a write once
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(V2_URL + p, { method: init?.body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token()}`, ...(init?.body ? { 'content-type': 'application/json' } : {}) }, body: init?.body ? JSON.stringify({ by: BY, ...init.body }) : undefined });
    } catch {
      if (init?.body || attempt >= 2) throw Object.assign(new Error(`SKU Creator V2 is not answering at ${V2_URL} (npm start in SKU Creator V2)`), { status: 503 });
      await new Promise((ok) => setTimeout(ok, 400 * (attempt + 1)));
    }
  }
}
async function json<T>(p: string, body?: object): Promise<T> {
  const r = await call(p, { body });
  const j = await r.json().catch(() => ({})) as T & { error?: string };
  if (!r.ok) throw Object.assign(new Error(`V2 ${p}: ${j.error ?? r.status}`), { status: r.status });
  return j;
}

/** One row of V2's 3D board: what the item is and its 3D status there. */
export interface Row { sku_id: string; version_id: string; code: string; name: string; category_code: string; generator_key: string | null; route: string; status: string; why: string; model: string | null }
export interface Board { statuses: string[]; totals: Record<string, number>; categories: ({ category: string } & Record<string, number | string>)[] }

export const board = () => json<Board>('/api/models/board');
export function items(q: { q?: string; category?: string; status?: string; route?: string; limit?: number; offset?: number }) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v != null && v !== '') s.set(k, String(v));
  return json<{ total: number; rows: Row[] }>(`/api/models/items?${s}`).then((j) => { for (const r of j.rows) seenRows.set(r.sku_id, r); return j; });
}
/** a row by its code or sku id */
const seenRows = new Map<string, Row>();
export async function row(id: string): Promise<Row | null> {
  const { rows } = await items({ q: id, limit: 50 });
  for (const r of rows) seenRows.set(r.sku_id, r);
  return rows.find((r) => r.code === id || r.sku_id === id) ?? seenRows.get(id) ?? null;
}

// what the studio keeps of an item: what it is, its size and its design, never a price or a cost
const KEEP = ['sku_id', 'version_id', 'code', 'name', 'category_code', 'generator_key', 'width_mm', 'depth_mm', 'height_mm', 'parameters', 'slots', 'evidence', 'brand', 'description'];
const strip = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([k]) => KEEP.includes(k) || !/cost|price|margin|mrp|rate|bill/i.test(k))) as T;

/** The item's live version as V2 draws it (its design type, settings and slots). */
export async function version(sku: string): Promise<Record<string, unknown>> {
  const j = await json<{ version: Record<string, unknown> }>(`/api/items/${encodeURIComponent(sku)}/version`);
  return strip(j.version);
}
/** The item as the photo drawing reads it: name, size, evidence, design type and its settings' defaults. */
export async function item(sku: string) {
  const j = await json<{ item: Record<string, unknown> }>(`/api/items/${encodeURIComponent(sku)}`);
  return strip(j.item) as never;
}
/** Its nth photo in V2's catalogue (a JPEG), or null. */
export async function photo(sku: string, n: number): Promise<Buffer | null> {
  const r = await call(`/api/catalogue/photo/${encodeURIComponent(sku)}/${n}.jpg`);
  return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
}
/** V2's own model of the item (the modular route: drawn from the geometry its cut list comes from). */
export async function v2Model(sku: string): Promise<Buffer | null> {
  const r = await call(`/api/items/${encodeURIComponent(sku)}/model.glb`);
  return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
}
let shadeCache: { at: number; hex: Record<string, string | null> } | null = null;
/** each shade's colour, by its code (kept a minute) */
export async function shades(): Promise<Record<string, string | null>> {
  if (shadeCache && Date.now() - shadeCache.at < 60_000) return shadeCache.hex;
  const ms = await json<{ code: string; data: { hex?: string } }[]>('/api/masters?kind=shade');
  shadeCache = { at: Date.now(), hex: Object.fromEntries(ms.map((m) => [m.code, m.data?.hex ?? null])) };
  return shadeCache.hex;
}
/** A change set in V2's New, proposed as "3D Studio": a person checks, approves and publishes it there. */
export const propose = (b: { kind: 'bulk'; spec: object; reason: string; evidence: string }) => json<{ set: number }>('/api/sets', b);
/** V2's 3D record of an item: its row and every model kept of it (made by its platform, or uploaded) */
export const modelItem = (sku: string) => json<{ row: Row; kept: { hash: string; setting_hash: string; generator_key: string; ok: boolean; report: { bounds_mm: { w: number; d: number; h: number } } }[] }>(`/api/models/item/${encodeURIComponent(sku)}`);
/** a model uploaded to V2 for a live item's version, kept there and shown in place of V2's own (PD, 23 Nov 2026: "let V2
 *  keep uploaded GLBs and swap in real beds"); a change in V2's Activity, undone there */
export const upload = (b: { sku: string; version_id: string; glb: string; source: string; ok: boolean; report: object; reason: string; show?: boolean }) =>
  json<{ hash: string; shown: boolean; change?: number }>('/api/models/upload', b);
/** which uploaded model a V2 item shows: an upload's hash, or null for V2's own model again (a change in V2's Activity) */
export const showUpload = (sku: string, hash: string | null, reason: string, by = BY) =>
  json<{ change: number }>('/api/models/mark', { by, scope: 'item', key: sku, kind: 'upload', value: hash, reason });
export async function up(): Promise<boolean> { try { return (await call('/health')).ok; } catch { return false; } }
