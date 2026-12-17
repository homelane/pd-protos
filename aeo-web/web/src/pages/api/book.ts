import type { APIRoute } from 'astro';
import { hasAccess } from '../../server/gate';
import { record } from '../../server/leads';
import { sendVisit } from '../../server/roster';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies }) => {
  const access = hasAccess(cookies);
  if (!access) return Response.json({ locked: true }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const mode = body.mode === 'video' ? 'video' : 'studio';
  const day = String(body.day ?? '').slice(0, 40);
  await record({
    at: new Date().toISOString(),
    kind: 'booking',
    phoneLast4: access.last4,
    page: String(body.page ?? ''),
    detail: { mode, day, time: String(body.context?.time ?? '').slice(0, 5) || null, people: Number(body.context?.people) || null, studio: body.studio ?? null, estimate: body.context?.tier ? body.context : null },
  });
  if (access.homeId) await sendVisit(access.homeId, { mode, day, studio: body.studio ?? null, time: body.context?.time ?? null }).catch(() => null);
  return Response.json({ ok: true, mode, day });
};
