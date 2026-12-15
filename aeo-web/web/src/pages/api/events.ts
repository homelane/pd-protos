import type { APIRoute } from 'astro';
import { appendFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { dataFile } from '../../server/datadir';

export const prerender = false;

// Funnel events, one JSON line each, on this Mac only (.data/events.jsonl).
const FILE = dataFile('events.jsonl');
const ALLOWED = new Set(['page_view', 'scroll', 'widget', 'next_step', 'ladder', 'clear', 'bot']);

export const POST: APIRoute = async ({ request }) => {
  const e = await request.json().catch(() => null);
  if (!e || !ALLOWED.has(e.event)) return new Response(null, { status: 204 });
  const clean = {
    at: String(e.at ?? new Date().toISOString()).slice(0, 30),
    vid: String(e.vid ?? '').slice(0, 24),
    sid: String(e.sid ?? '').slice(0, 24),
    page: String(e.page ?? '').slice(0, 120),
    event: e.event,
    data: typeof e.data === 'object' && e.data && JSON.stringify(e.data).length <= 500 ? e.data : {},
    ladder: Number(e.ladder) || 0,
    top: String(e.top ?? '').slice(0, 12),
    mix: typeof e.mix === 'object' ? e.mix : {},
  };
  await mkdir(dirname(FILE), { recursive: true });
  await appendFile(FILE, JSON.stringify(clean) + '\n');
  return new Response(null, { status: 204 });
};
