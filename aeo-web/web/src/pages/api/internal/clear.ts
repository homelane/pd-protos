import type { APIRoute } from 'astro';
import { rm } from 'node:fs/promises';
import { dataFile } from '../../../server/datadir';

export const prerender = false;

// PD's reset for the prototype: empties the funnel events and mock leads.
export const POST: APIRoute = async () => {
  if (!import.meta.env.DEV) return new Response('Not available', { status: 404 });
  await rm(dataFile('events.jsonl'), { force: true });
  await rm(dataFile('leads.json'), { force: true });
  return Response.json({ ok: true });
};
