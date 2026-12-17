import type { APIRoute } from 'astro';
import { checkOtp, grant, normalisePhone } from '../../../server/gate';
import { record } from '../../../server/leads';
import { createHome } from '../../../server/roster';

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies }) => {
  const body = await request.json().catch(() => ({}));
  const phone = normalisePhone(body.phone);
  if (!phone || !checkOtp(phone, body.code)) {
    return Response.json({ ok: false, error: 'That code did not match. Check it and try again.' }, { status: 400 });
  }
  // a confirmed number is a lead: a new home on Roster's ledger, when it runs
  const homeId = await createHome(phone);
  grant(cookies, phone, homeId);
  await record({ at: new Date().toISOString(), kind: 'gate-verified', phoneLast4: phone.slice(-4), page: String(body.page ?? '') });
  return Response.json({ ok: true });
};
