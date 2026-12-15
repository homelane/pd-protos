import type { APIRoute } from 'astro';
import { hasAccess } from '../../server/gate';
import { record } from '../../server/leads';

export const prerender = false;

// Reminders for a move-in plan go to the number shared at the phone step.
export const POST: APIRoute = async ({ request, cookies }) => {
  const access = hasAccess(cookies);
  if (!access) return Response.json({ locked: true }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const plan = Array.isArray(body.plan) ? body.plan.slice(0, 10).map((s: any) => ({ id: String(s.id).slice(0, 20), date: String(s.date).slice(0, 10) })) : [];
  const checklist = Array.isArray(body.checklist) ? body.checklist.slice(0, 20).map((x: any) => String(x).slice(0, 20)) : undefined;
  await record({ at: new Date().toISOString(), kind: 'plan-reminder', phoneLast4: access.last4, page: String(body.page ?? ''), detail: { plan, checklist } });
  return Response.json({ ok: true });
};
