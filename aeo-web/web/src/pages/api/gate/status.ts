import type { APIRoute } from 'astro';
import { COOKIE, hasAccess } from '../../../server/gate';
import { homeExists } from '../../../server/roster';

export const prerender = false;

export const GET: APIRoute = async ({ cookies }) => {
  const access = hasAccess(cookies);
  // the home this number made on Roster's ledger is gone (a sandbox save point was restored): ask for the number again
  if (access?.homeId && !(await homeExists(access.homeId))) {
    cookies.delete(COOKIE, { path: '/' });
    return Response.json({ unlocked: false, last4: null }, { headers: { 'cache-control': 'no-store' } });
  }
  return Response.json({ unlocked: Boolean(access), last4: access?.last4 ?? null }, { headers: { 'cache-control': 'no-store' } });
};

/** Prototype helper: forget the number so the gate can be tried again. */
export const DELETE: APIRoute = ({ cookies }) => {
  cookies.delete(COOKIE, { path: '/' });
  return Response.json({ ok: true });
};
