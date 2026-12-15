import type { APIRoute } from 'astro';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export const prerender = false;

// PD's decisions, recorded with his name and the date. Dev prototype only;
// in production this is an authenticated internal tool.
const FILE = resolve(process.cwd(), 'src/server/internal/decisions.json');

export const PATCH: APIRoute = async ({ request }) => {
  if (!import.meta.env.DEV) return Response.json({ error: 'Internal tools run in the dev prototype only.' }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const all = JSON.parse(await readFile(FILE, 'utf8'));
  const d = all.find((x: any) => x.id === body.id);
  if (!d) return Response.json({ error: 'Unknown decision' }, { status: 404 });
  if (body.action === 'reopen') {
    Object.assign(d, { status: 'open', decision: undefined, decidedBy: undefined, decidedOn: undefined, note: undefined });
  } else {
    if (!d.options.some((o: any) => o.id === body.option)) return Response.json({ error: 'Pick one of the options' }, { status: 400 });
    Object.assign(d, { status: 'decided', decision: body.option, decidedBy: 'PD', decidedOn: new Date().toISOString().slice(0, 10), note: String(body.note ?? '').slice(0, 500) || undefined });
  }
  await writeFile(FILE, JSON.stringify(all, null, 2) + '\n');
  return Response.json({ ok: true, decision: d });
};
