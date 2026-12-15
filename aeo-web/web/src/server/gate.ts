// The phone gate. A visitor shares a number, confirms a one-time code, and
// gets a signed cookie. Only then do the estimate endpoints return price values.
// Prototype: the code is shown on screen instead of sent by SMS.
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import type { AstroCookies } from 'astro';

const SECRET = process.env.GATE_SECRET ?? 'prototype-only-secret-change-me';
export const COOKIE = 'hl_gate';
const MAX_AGE_DAYS = 30;

const pending = new Map<string, { code: string; expires: number }>();

/** Prototype stand-in for the SMS provider: shown on the internal page only. */
export const outbox: { at: string; to: string; code: string }[] = [];

export const normalisePhone = (raw: string) => {
  const digits = String(raw ?? '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
};

export function startOtp(phone: string) {
  const code = String(randomInt(1000, 10000));
  pending.set(phone, { code, expires: Date.now() + 10 * 60_000 });
  outbox.unshift({ at: new Date().toISOString(), to: `+91 ••••••${phone.slice(-4)}`, code });
  outbox.length = Math.min(outbox.length, 20);
  return code;
}

/** PD's decision (9 Oct): dummy codes for now. This one works for any number after "Send code". */
export const DUMMY_CODE = process.env.GATE_DUMMY_CODE ?? '1234';

// On Vercel, sending and confirming a code can run on different machines that share no memory,
// so the dummy code is accepted on its own there.
const STATELESS = typeof __DEPLOY__ !== 'undefined' && __DEPLOY__ === 'vercel';

export function checkOtp(phone: string, code: string) {
  const p = pending.get(phone);
  const given = String(code).trim();
  if (STATELESS && given === DUMMY_CODE) { pending.delete(phone); return true; }
  if (!p || p.expires < Date.now()) return false;
  const ok = p.code === given || given === DUMMY_CODE;
  if (ok) pending.delete(phone);
  return ok;
}

const sign = (payload: string) => createHmac('sha256', SECRET).update(payload).digest('base64url');

/** h: the customer ID on Roster's ledger, when one was created for this number. */
export function grant(cookies: AstroCookies, phone: string, homeId: string | null = null) {
  const payload = Buffer.from(JSON.stringify({ p: phone.slice(-4), t: Date.now(), h: homeId })).toString('base64url');
  cookies.set(COOKIE, `${payload}.${sign(payload)}`, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
    maxAge: MAX_AGE_DAYS * 86_400,
  });
}

export function hasAccess(cookies: AstroCookies): { last4: string; homeId: string | null } | null {
  const raw = cookies.get(COOKIE)?.value;
  if (!raw) return null;
  const [payload, sig] = raw.split('.');
  if (!payload || !sig) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const { p, t, h } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (Date.now() - t > MAX_AGE_DAYS * 86_400_000) return null;
    return { last4: p, homeId: h ?? null };
  } catch {
    return null;
  }
}
