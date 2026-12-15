import type { APIRoute } from 'astro';
import { hasAccess } from '../../server/gate';
import { sendPlan } from '../../server/roster';

export const prerender = false;

// The floor plan the customer shared in the assistant goes with their home to Roster, once their number is
// confirmed (the gate knows their home). Images and PDFs up to 10 MB.
const MAX = 10 * 1024 * 1024;
const MIME = /^(image\/(jpeg|png|webp|heic|heif)|application\/pdf)$/;

export const POST: APIRoute = async ({ request, cookies }) => {
  const access = hasAccess(cookies);
  if (!access?.homeId) return Response.json({ ok: false, reason: 'gate' }, { status: 401 });
  let body: any = null;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, reason: 'Send name, mime and data.' }, { status: 422 });
  }
  const data = typeof body?.data === 'string' ? body.data : '';
  if (!data || !MIME.test(String(body?.mime || '')) || data.length * 0.75 > MAX) return Response.json({ ok: false, reason: 'A JPG, PNG or PDF up to 10 MB.' }, { status: 422 });
  const r = await sendPlan(access.homeId, { name: String(body.name || ''), mime: String(body.mime), data }).catch(() => null);
  return Response.json({ ok: Boolean(r && r.ok), homeId: access.homeId });
};
