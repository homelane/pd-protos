// The one way the catalogue scripts talk to a running SKU Creator API (they were each carrying their own copy).
//   SKU_API   where it is listening (default http://127.0.0.1:4100)
//   ACTOR     who the script acts as, recorded on every change and review event (default "PD via Claude")
// The Category team approves, never the maker: a script submits as ACTOR, and publishes only as a checker named
// by its own CHECKER setting (see category-approvals-are-pd).

import fs from 'node:fs';
import path from 'node:path';

export const API = (process.env.SKU_API ?? 'http://127.0.0.1:4100').replace(/\/$/, '');
// with sign-in on (services/auth.ts), a local script acts with the server's service token: SKU_SERVICE_TOKEN, else the
// file the server keeps beside its database
const TOKEN_FILE = process.env.SKU_SERVICE_TOKEN_FILE ?? path.resolve(import.meta.dirname, '../../../.data/service-token');
export const SERVICE_TOKEN = process.env.SKU_SERVICE_TOKEN ?? (() => { try { return fs.readFileSync(TOKEN_FILE, 'utf8').trim(); } catch { return ''; } })();
export const authHeaders = (): Record<string, string> => (SERVICE_TOKEN ? { 'x-service-token': SERVICE_TOKEN } : {});
export const ACTOR = process.env.ACTOR ?? 'PD via Claude';

/** One JSON call. `actor` acts as someone else for this call (a checker publishing what a maker submitted).
 *  A call with no body still sends '{}' unless it is a GET: the server refuses an empty JSON body. */
export async function call<T>(method: string, url: string, body?: unknown, actor = ACTOR): Promise<T> {
  const r = await fetch(API + url, {
    method, headers: { 'content-type': 'application/json', 'x-actor': actor, ...authHeaders() },
    body: body === undefined ? (method === 'GET' ? undefined : '{}') : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${url}: ${(data as { error?: string }).error ?? r.status}`);
  return data as T;
}
