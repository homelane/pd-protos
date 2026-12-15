// Sign-in (db/migrations/044; PD's list, 20 Oct 2026). Off until someone sets a passphrase: until then a request acts as
// the name the header sends (x-actor), as it always has. Once anyone has one, sign-in is on: a signed-in request acts as
// its person whatever it sends, a request that isn't signed in may only read (as "guest"), and a local script acts with
// the service token the server writes to .data/service-token (readable only by this user). Sessions last 12 hours.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../config.js';
import { one, rows } from '../db.js';
import { HttpError } from './repo.js';

const COOKIE = 'sku_session';
const HOURS = 12;
export const SERVICE_TOKEN_FILE = path.join(path.dirname(config.dataDir), 'service-token');

let serviceToken: string | null = null;
/** The token local scripts send (x-service-token): made once, kept in .data/service-token. */
export function ensureServiceToken(): string {
  if (serviceToken) return serviceToken;
  try { serviceToken = fs.readFileSync(SERVICE_TOKEN_FILE, 'utf8').trim() || null; } catch { serviceToken = null; }
  if (!serviceToken) {
    serviceToken = crypto.randomBytes(24).toString('hex');
    fs.mkdirSync(path.dirname(SERVICE_TOKEN_FILE), { recursive: true });
    fs.writeFileSync(SERVICE_TOKEN_FILE, `${serviceToken}\n`, { mode: 0o600 });
  }
  return serviceToken;
}

let required: { at: number; on: boolean } | null = null;
/** Is sign-in on: does anyone have a passphrase (read again every few seconds, and at once after a change). */
export async function signInRequired(): Promise<boolean> {
  if (required && Date.now() - required.at < 5000) return required.on;
  const r = await one<{ on: boolean }>(`select exists (select 1 from person where passphrase_hash is not null) as on`);
  required = { at: Date.now(), on: !!r?.on };
  return required.on;
}

function hash(pass: string, salt = crypto.randomBytes(16).toString('hex')): string {
  return `scrypt$${salt}$${crypto.scryptSync(pass, salt, 32).toString('hex')}`;
}
function matches(pass: string, stored: string | null): boolean {
  const [kind, salt, h] = (stored ?? '').split('$');
  if (kind !== 'scrypt' || !salt || !h) return false;
  const a = Buffer.from(h, 'hex'), b = crypto.scryptSync(pass, salt, 32);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const cookieOf = (req: FastifyRequest) => Object.fromEntries((req.headers.cookie ?? '').split(';').map((c) => c.trim().split('=').map(decodeURIComponent)).filter((p) => p.length === 2))[COOKIE] as string | undefined;
const sameToken = (a: string, b: string) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Who is acting on this request. */
export async function identify(req: FastifyRequest): Promise<{ mode: 'open' } | { mode: 'service' } | { mode: 'signed-in'; name: string } | { mode: 'guest' }> {
  const tok = String(req.headers['x-service-token'] ?? '');
  if (tok && sameToken(tok, ensureServiceToken())) return { mode: 'service' };
  const sid = cookieOf(req);
  if (sid) {
    const s = await one<{ name: string }>(`select name from auth_session where token = $1 and expires_at > now()`, [sid]);
    if (s) return { mode: 'signed-in', name: s.name };
  }
  return (await signInRequired()) ? { mode: 'guest' } : { mode: 'open' };
}

/** Every API request: a signed-in person acts as themselves; with sign-in on, someone not signed in only reads. */
export async function authHook(req: FastifyRequest, reply: FastifyReply) {
  if (!req.url.startsWith('/api/') || req.url.startsWith('/api/auth/')) return;
  const who = await identify(req);
  if (who.mode === 'signed-in') { req.headers['x-actor'] = who.name; return; }
  if (who.mode !== 'guest') return;
  if (req.method !== 'GET' && req.method !== 'HEAD') return reply.code(401).send({ error: 'Sign in to make changes: SKU Creator has sign-in on.' });
  req.headers['x-actor'] = 'guest';
}

/** The people, whether each has a passphrase, and who this request is. */
export async function me(req: FastifyRequest) {
  const who = await identify(req);
  const team = await rows<{ name: string }>(`select name from category_checker union select name from price_owner order by 1`);
  const people = await rows<{ name: string; has_passphrase: boolean; last_sign_in: string | null }>(`select name, passphrase_hash is not null as has_passphrase, last_sign_in from person order by lower(name)`);
  return { required: await signInRequired(), name: who.mode === 'signed-in' ? who.name : null, mode: who.mode,
    people: [...new Set([...team.map((t) => t.name), ...people.map((p) => p.name)])].map((n) => ({ name: n, has_passphrase: !!people.find((p) => p.name.toLowerCase() === n.toLowerCase())?.has_passphrase })) };
}

/** Set a passphrase: your own (signed in as yourself, or by your name while sign-in is off), or, as a Category checker,
 *  someone else's to let them in. The first passphrase set turns sign-in on. */
export async function setPassphrase(req: FastifyRequest, name: string, pass: string) {
  const who = await identify(req);
  const actor = who.mode === 'signed-in' ? who.name : String(req.headers['x-actor'] ?? '').trim();
  const own = actor.toLowerCase() === name.trim().toLowerCase();
  const checker = !!(await one<{ ok: boolean }>(`select is_category_checker($1) as ok`, [actor]))?.ok;
  if (who.mode === 'guest') throw new HttpError(401, 'Sign in first.');
  if (!own && !checker && who.mode !== 'service') throw new HttpError(403, 'Only you, or someone on the Category team, can set your passphrase.');
  if (pass.length < 10) throw new HttpError(422, 'A passphrase is at least 10 characters.');
  await one(`insert into person (name, passphrase_hash, set_by) values ($1, $2, $3)
    on conflict (name) do update set passphrase_hash = excluded.passphrase_hash, set_by = excluded.set_by returning name`, [name.trim(), hash(pass), actor || 'service']);
  await one(`delete from auth_session where lower(name) = lower($1) returning token`, [name.trim()]);
  required = null;
  return me(req);
}

/** Take a passphrase off (yours, or as a Category checker anyone's): when none is left, sign-in is off again. */
export async function clearPassphrase(req: FastifyRequest, name: string) {
  const who = await identify(req);
  const actor = who.mode === 'signed-in' ? who.name : String(req.headers['x-actor'] ?? '').trim();
  const checker = !!(await one<{ ok: boolean }>(`select is_category_checker($1) as ok`, [actor]))?.ok;
  if (who.mode === 'guest') throw new HttpError(401, 'Sign in first.');
  if (actor.toLowerCase() !== name.trim().toLowerCase() && !checker && who.mode !== 'service') throw new HttpError(403, 'Only you, or someone on the Category team, can do this.');
  await one(`update person set passphrase_hash = null where lower(name) = lower($1) returning name`, [name.trim()]);
  await one(`delete from auth_session where lower(name) = lower($1) returning token`, [name.trim()]);
  required = null;
  return me(req);
}

export async function signIn(req: FastifyRequest, reply: FastifyReply, name: string, pass: string) {
  const p = await one<{ name: string; passphrase_hash: string | null }>(`select name, passphrase_hash from person where lower(name) = lower($1)`, [name.trim()]);
  // the same answer, and the same work, whether the name is wrong or the passphrase is
  const ok = matches(pass, p?.passphrase_hash ?? hash('x'));
  if (!p || !ok) throw new HttpError(401, 'That name and passphrase do not match.');
  const token = crypto.randomBytes(32).toString('hex');
  await one(`insert into auth_session (token, name, expires_at) values ($1, $2, now() + make_interval(hours => $3)) returning token`, [token, p.name, HOURS]);
  await one(`update person set last_sign_in = now() where name = $1 returning name`, [p.name]);
  await one(`delete from auth_session where expires_at < now() returning token`).catch(() => undefined);
  reply.header('set-cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${HOURS * 3600}`);
  return { name: p.name };
}

export async function signOut(req: FastifyRequest, reply: FastifyReply) {
  const sid = cookieOf(req);
  if (sid) await one(`delete from auth_session where token = $1 returning token`, [sid]);
  reply.header('set-cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
  return { ok: true };
}
