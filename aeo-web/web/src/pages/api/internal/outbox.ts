import type { APIRoute } from 'astro';
import { DUMMY_CODE, outbox } from '../../../server/gate';

export const prerender = false;

// Prototype stand-in for the SMS provider's log. Dev only.
export const GET: APIRoute = () => {
  if (!import.meta.env.DEV) return Response.json({ error: 'Not available' }, { status: 404 });
  return Response.json({ messages: outbox, dummy: DUMMY_CODE }, { headers: { 'cache-control': 'no-store' } });
};
