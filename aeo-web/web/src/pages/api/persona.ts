import type { APIRoute } from 'astro';
import { hasAccess } from '../../server/gate';
import { sendPersona } from '../../server/roster';

export const prerender = false;

// The assistant's dates and readiness answers go to Roster, once the customer has a home there.
export const POST: APIRoute = async ({ request, cookies }) => {
  const access = hasAccess(cookies);
  if (!access) return Response.json({ locked: true }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const iso = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const moveIn = body.moveIn === 'asap' ? 'asap' : iso(body.moveIn);
  const keys = body.keys === 'have' ? 'have' : iso(body.keys);
  const readiness = Array.isArray(body.readiness)
    ? body.readiness.slice(0, 12).filter((r: any) => r && typeof r.item === 'string' && ['yes', 'no', 'unsure'].includes(r.answer)).map((r: any) => ({ item: r.item.slice(0, 20), answer: r.answer }))
    : undefined;
  if (access.homeId) await sendPersona(access.homeId, { moveIn, keys, readiness }).catch(() => null);
  return Response.json({ ok: true, sent: Boolean(access.homeId) });
};
