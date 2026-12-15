import type { APIRoute } from 'astro';
import { aiReady, ask } from '../../server/ask';

export const prerender = false;

// A typed question our pages don't answer word for word: Claude answers it from what we have published and approved
// (src/server/ask.ts). { ok: false } when there is no key, no answer, or too many questions this minute; the assistant
// then offers a designer's call, as it always has.
let published: Promise<any[]> | null = null;
const recent: number[] = [];

export const POST: APIRoute = async ({ request }) => {
  if (!aiReady()) return Response.json({ ok: false, reason: 'off' });
  const now = Date.now();
  while (recent.length && now - recent[0] > 60000) recent.shift();
  if (recent.length >= 30) return Response.json({ ok: false, reason: 'busy' });
  recent.push(now);
  let q = '';
  try {
    q = String((await request.json())?.q ?? '').slice(0, 500);
  } catch {}
  if (!q.trim()) return Response.json({ ok: false });
  published ??= fetch(new URL('/assistant-data.json', request.url))
    .then((r) => r.json())
    .then((d) => d.qa ?? [])
    .catch(() => {
      published = null;
      return [];
    });
  const r = await ask(q, await published);
  return Response.json(r ? { ok: true, ...r } : { ok: false });
};
