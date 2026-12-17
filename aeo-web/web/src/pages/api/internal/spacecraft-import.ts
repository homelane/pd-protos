import type { APIRoute } from 'astro';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export const prerender = false;

// Dev-only bridge: the SpaceCraft tab (localhost:5199) posts the projects it
// generated and their plan images here. Project data carries prices, so it is
// written to the gated server folder; plan images go to public/spacecraft.
// Only SpaceCraft's own dev server may post here, by either local name.
const ORIGINS = ['http://localhost:5199', 'http://127.0.0.1:5199'];
const cors = (origin: string | null) => ({ 'access-control-allow-origin': origin && ORIGINS.includes(origin) ? origin : ORIGINS[0], 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type', vary: 'origin' });

export const OPTIONS: APIRoute = ({ request }) => (import.meta.env.DEV ? new Response(null, { status: 204, headers: cors(request.headers.get('origin')) }) : new Response(null, { status: 404 }));

export const POST: APIRoute = async ({ request }) => {
  if (!import.meta.env.DEV) return new Response('Not available', { status: 404 });
  const origin = request.headers.get('origin');
  if (!origin || !ORIGINS.includes(origin)) return new Response('Forbidden', { status: 403 });
  const CORS = cors(origin);
  const body = await request.json();
  if (body.kind === 'projects') {
    const file = resolve(process.cwd(), 'src/server/gated/spacecraft-projects.raw.json');
    await writeFile(file, JSON.stringify(body.data, null, 2) + '\n');
    return new Response('ok', { headers: CORS });
  }
  if (body.kind === 'image' && /^[a-z0-9-]{3,60}$/.test(body.id) && /^data:image\/jpeg;base64,/.test(body.dataUrl)) {
    const dir = resolve(process.cwd(), 'public/spacecraft');
    await mkdir(dir, { recursive: true });
    await writeFile(resolve(dir, `${body.id}.jpg`), Buffer.from(body.dataUrl.split(',')[1], 'base64'));
    return new Response('ok', { headers: CORS });
  }
  return new Response('Bad request', { status: 400, headers: CORS });
};
