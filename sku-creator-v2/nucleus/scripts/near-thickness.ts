// A board with no rate at a thickness (PD, 15 Nov 2026: "Nearest thickness"; rule nx.price.near-thickness): items closed
// to new designs because Nucleus's dump has no core rate at the thickness a panel is cut from (decision 18) are priced
// from the same board's rate at its nearest thickness, by the millimetre, marked assumed. This turns the rule on in New
// (the Nucleus layer's general:near_thickness), prices every item closed for a core rate on New, publishes New, and opens
// again those it prices whole, as one change set. One it still can't price (a hardware part Nucleus doesn't price, a
// drawer system that doesn't fit) stays closed, listed (PD: "Keep closed, list it").
//   npm run nucleus:near-thickness                  what it would do, on a copy (V2_API, default :4199)
//   npm run nucleus:near-thickness -- --publish     and do it there (as PD via Claude, his decision of 15 Nov 2026)
//   --real                                          on V2's own store (:4192)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib.ts';

const arg = (a: string) => process.argv.includes(a);
const publish = arg('--publish'), real = arg('--real');
const API = process.env.V2_API ?? (real ? 'http://127.0.0.1:4192' : 'http://127.0.0.1:4199');
if (publish && /:4192\b/.test(API) && !real) throw new Error("this writes V2's own store: run it on a copy (V2_API), or say --real");
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const BY = 'Nucleus near thickness (Claude)', APPROVER = 'PD via Claude';
const DECIDED = 'PD, 15 Nov 2026: "Nearest thickness" (a board with no rate at a thickness priced from its nearest, by the mm, marked assumed; nx.price.near-thickness)';
async function call<T>(p: string, body?: object, by = BY): Promise<T> {
  const r = await fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body ? JSON.stringify({ by, ...body }) : undefined });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}
type Row = { sku_id: string; code: string; name: string; closed: unknown };
const CORE = /no [\d.]+ mm core rate/;

// the items closed for a core rate the dump lacks
const rows = (await call<{ rows: Row[] }>('/api/items')).rows.filter((r) => r.closed);
const closed: (Row & { why: string })[] = [];
for (let i = 0; i < rows.length; i += 24)
  closed.push(...(await Promise.all(rows.slice(i, i + 24).map(async (r) => {
    const v = (await call<{ version: { closed?: { why?: string } | null } }>(`/api/items/${encodeURIComponent(r.sku_id)}/version`)).version;
    return { ...r, why: v.closed?.why ?? '' };
  }))).filter((r) => CORE.test(r.why)));
console.log(`${closed.length} items closed for a core rate Nucleus's dump lacks`);

// the rule on in New (a New already open with nothing in it is taken; one with changes in it is left alone)
const ov = await call<{ new: { id: string; changes: number; made_by: string } | null }>('/api/overview');
// New holding this rule's row alone (a run without --publish left it there) goes on from it
const nxRows = async (v?: string) => (await call<{ nucleus_rows: number }>(`/api/policy${v ? `?version=${encodeURIComponent(v)}` : ''}`)).nucleus_rows;
const ours = !!ov.new && ov.new.changes === 1 && (await nxRows(ov.new.id)) === (await nxRows()) + 1;
if (ov.new && ov.new.changes && !ours) throw new Error(`New (${ov.new.id}, opened by ${ov.new.made_by}) has ${ov.new.changes} changes: publish or drop it first`);
const row = { key: 'general:near_thickness', value: true, source: DECIDED };
const nv = ours ? { version: ov.new!.id } : await call<{ version: string }>('/api/policy/bulk', { layer: 'nucleus', rows: [row], reason: 'A board with no rate at a thickness: its nearest thickness, by the mm (nx.price.near-thickness)', subject: 'nx.price.near-thickness', evidence: DECIDED });
console.log(`the rule on in New (${nv.version}${ours ? ', from the last run' : ''})`);

// each priced on New: whole, or what it still misses
const opens: string[] = [], stays: { code: string; why: string }[] = [], lines = ['code,name,on_new,still_missing'];
for (let i = 0; i < closed.length; i += 12)
  await Promise.all(closed.slice(i, i + 12).map(async (r) => {
    const pr = await call<{ price: number | null; missing: string[] | null }>(`/api/items/${encodeURIComponent(r.sku_id)}/price?on=new`);
    const miss = (pr.missing ?? []).join('; ');
    if (pr.price != null && !miss) opens.push(r.sku_id); else stays.push({ code: r.code, why: miss || 'no price' });
    lines.push([r.code, `"${r.name.replace(/"/g, '""')}"`, pr.price ?? '', `"${miss.replace(/"/g, '""')}"`].join(','));
  }));
fs.writeFileSync(path.join(ROOT, 'nucleus/near-thickness.csv'), lines.join('\n') + '\n');
console.log(`priced whole on New: ${opens.length}; still not: ${stays.length} (nucleus/near-thickness.csv)`);
const left = new Map<string, number>();
for (const s of stays) for (const m of s.why.split('; ')) { const k = m.replace(/^.*?misses /, '').replace(/^[^:]*: /, '').replace(/\d+(\.\d+)?/g, '#'); left.set(k, (left.get(k) ?? 0) + 1); }
console.log('what the rest still miss:', Object.fromEntries([...left].sort((a, b) => b[1] - a[1]).slice(0, 8)));
if (!publish) { console.log('(New holds the rule; say --publish to publish it and open the items)'); process.exit(0); }

// New checked and published, then the items opened again as one change set
const vc = await call<{ ok?: boolean; summary: unknown }>(`/api/versions/${encodeURIComponent(nv.version)}/check`, {});
console.log(`${nv.version}'s check:`, JSON.stringify(vc.summary).slice(0, 300), 'ok', vc.ok);
const pv = await call<{ version: string }>(`/api/versions/${encodeURIComponent(nv.version)}/publish`, { reason: 'A board with no rate at a thickness: its nearest thickness, by the mm', note: DECIDED }, APPROVER);
console.log('published', pv.version ?? nv.version);
if (!opens.length) process.exit(0);
const made = await call<{ set: number; items: number }>('/api/sets', { kind: 'close', spec: { skus: opens, open: true, why: `priced again: ${DECIDED}`, title: `Open ${opens.length} items again: their boards priced at the nearest thickness` }, reason: DECIDED });
const ck = await call<{ pass: unknown[]; fail: { code: string; no_worse?: boolean }[] }>(`/api/sets/${made.set}/check`, {});
const worse = ck.fail.filter((x) => !x.no_worse);
console.log(`change set #${made.set}: ${made.items} items; its check: ${ck.fail.length} fail, ${worse.length} made worse`);
if (worse.length) throw new Error(`${worse.length} items would be made worse: not published (${worse.slice(0, 5).map((x) => x.code).join(', ')})`);
await call(`/api/sets/${made.set}/approve`, { reason: DECIDED }, APPROVER);
const pub = await call<Record<string, unknown>>(`/api/sets/${made.set}/publish`, { reason: DECIDED }, APPROVER);
console.log(`change set #${made.set} published:`, JSON.stringify(pub).slice(0, 300));
