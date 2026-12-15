import type { APIRoute } from 'astro';
import { hasAccess } from '../../server/gate';
import { estimate, sanitise } from '../../server/estimate';
import { sendEstimate } from '../../server/roster';
import { BRAND } from '../../brand';

export const prerender = false;

// Price values leave the server only through this endpoint, and only for a
// session that has shared and confirmed a phone number.
export const POST: APIRoute = async ({ request, cookies }) => {
  // A brand without a rate card (src/brand.ts) gives no personal numbers; its designers prepare a proposal.
  if (!BRAND.estimates) return Response.json({ error: 'Your designer prepares a personalised design proposal for your home.' }, { status: 404 });
  const access = hasAccess(cookies);
  if (!access) return Response.json({ locked: true }, { status: 401, headers: { 'cache-control': 'no-store' } });
  const input = sanitise(await request.json().catch(() => null));
  if (!input) return Response.json({ error: 'Pick a home size and at least one room.' }, { status: 400 });
  const out = estimate(input);
  // the estimate the customer saw goes to their home on Roster's ledger
  if (access.homeId) await sendEstimate(access.homeId, input, out).catch(() => null);
  return Response.json(out, { headers: { 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
};
