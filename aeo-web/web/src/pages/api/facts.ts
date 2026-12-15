import type { APIRoute } from 'astro';
import { BRAND } from '../../brand';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

export const prerender = false;

// Fact approval for the prototype: writes straight to the data files, and the
// content layer picks the change up. In production this is a Strapi workflow
// with a named approver; here the approver is PD.
const FILES: Record<string, { path: string; kind: 'list' | 'single' }> = {
  facts: { path: `${BRAND.contentDir}/data/facts.json`, kind: 'list' },
  studios: { path: `${BRAND.contentDir}/data/studios.json`, kind: 'list' },
  people: { path: `${BRAND.contentDir}/data/people.json`, kind: 'list' },
  rates: { path: 'src/server/gated/rates.json', kind: 'single' },
  designs: { path: 'src/server/gated/designs.json', kind: 'single' },
  'persona-rules': { path: 'src/server/internal/persona-status.json', kind: 'single' },
  'flow-rules': { path: 'src/server/internal/flow-status.json', kind: 'single' },
  'readiness-rules': { path: 'src/server/internal/readiness-status.json', kind: 'single' },
};

export const PATCH: APIRoute = async ({ request }) => {
  if (!import.meta.env.DEV) return Response.json({ error: 'Approvals run in the dev prototype only.' }, { status: 403 });
  const body = await request.json().catch(() => ({}));
  const target = FILES[body.file];
  if (!target) return Response.json({ error: 'Unknown file' }, { status: 400 });
  const action = body.action as 'approve' | 'needs-fix' | 'reset';
  if (!['approve', 'needs-fix', 'reset'].includes(action)) return Response.json({ error: 'Unknown action' }, { status: 400 });

  const path = resolve(process.cwd(), target.path);
  const data = JSON.parse(await readFile(path, 'utf8'));
  const rec = target.kind === 'list' ? data.find((r: any) => r.id === body.id) : data;
  if (!rec) return Response.json({ error: 'Unknown id' }, { status: 404 });

  if (typeof body.display === 'string' && Array.isArray(rec.candidates)) {
    const pick = rec.candidates.find((c: any) => c.display === body.display);
    if (!pick) return Response.json({ error: 'Pick one of the listed values' }, { status: 400 });
    rec.display = pick.display;
    const n = Number(pick.display.replace(/[^\d.]/g, ''));
    if (typeof rec.value === 'number' && Number.isFinite(n)) rec.value = n;
    if (rec.id === 'phone') rec.value = pick.display.replace(/\D/g, '');
    rec.source = pick.source;
  }

  const today = new Date().toISOString().slice(0, 10);
  if (action === 'approve') Object.assign(rec, { status: 'approved', approvedBy: 'PD', approvedOn: today, checked: today });
  if (action === 'needs-fix') Object.assign(rec, { status: 'needs-fix', approvedBy: undefined, approvedOn: undefined });
  if (action === 'reset') Object.assign(rec, { status: 'awaiting', approvedBy: undefined, approvedOn: undefined });

  await writeFile(path, JSON.stringify(data, null, 2) + '\n');
  return Response.json({ ok: true, record: rec });
};
