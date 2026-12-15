import type { APIRoute } from 'astro';
import { hasAccess } from '../../server/gate';
import { record } from '../../server/leads';

export const prerender = false;

// "Ask a designer to call me": a question the assistant could not answer from our pages.
export const POST: APIRoute = async ({ request, cookies }) => {
  const access = hasAccess(cookies);
  if (!access) return Response.json({ locked: true }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  await record({ at: new Date().toISOString(), kind: 'callback', phoneLast4: access.last4, page: String(body.page ?? ''), detail: { question: String(body.question ?? '').slice(0, 300) } });
  return Response.json({ ok: true });
};
