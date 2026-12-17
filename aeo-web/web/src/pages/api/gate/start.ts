import type { APIRoute } from 'astro';
import { normalisePhone, startOtp } from '../../../server/gate';
import { aiSource, record } from '../../../server/leads';
import { rememberLead } from '../../../server/roster';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  const body = await request.json().catch(() => ({}));
  const phone = normalisePhone(body.phone);
  if (!phone) return Response.json({ ok: false, error: 'Enter a 10-digit Indian mobile number.' }, { status: 400 });
  if (!body.consent) return Response.json({ ok: false, error: 'Please agree to be contacted about your home.' }, { status: 400 });
  startOtp(phone);
  const utm = body.utm && typeof body.utm === 'object' ? body.utm : {};
  await record({
    at: new Date().toISOString(),
    kind: 'gate-start',
    phoneLast4: phone.slice(-4),
    whatsapp: Boolean(body.whatsapp),
    page: String(body.page ?? ''),
    source: { referrer: String(body.referrer ?? ''), utm, ai: aiSource(body.referrer, utm.utm_source) },
    detail: body.brief && JSON.stringify(body.brief).length < 4000 ? { brief: body.brief } : undefined,
  });
  rememberLead(phone, { brief: body.brief ?? null, whatsapp: Boolean(body.whatsapp), ai: aiSource(body.referrer, utm.utm_source), page: String(body.page ?? '') });
  // The code goes to the SMS provider; in the prototype, to the outbox on /internal.
  return Response.json({ ok: true });
};
