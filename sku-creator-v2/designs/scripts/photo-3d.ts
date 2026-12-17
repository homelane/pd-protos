// Bought items drawn to look like the real product, on Claude: the 3D platform's non-modular route (docs/3d-platform.md,
// section 5). First for TVs (PD, 14 Nov 2026: "Make the TVs look like the real products using Claude API Keys"), then
// ovens, microwaves and OTGs, then the detail pass on the larger model. Since 14 Nov 2026 (PD: what a pass learns
// "should already be baked into the tools ... Even if I run the same activity there directly, I get the same output")
// the drawing runs in V2's server (packages/server/src/models3d-claude.ts), the same run the 3D screen starts; this
// script asks the server for it, follows it, and then (as PD asked for each pass so far) proposes its results as a change
// set and, with --publish, checks, approves and publishes it as PD via Claude. Each item's design type follows its
// category (a TV, an oven, microwave or OTG, a refrigerator); the server says which items it can't draw yet.
// Runs are kept in .data/photo-3d/<run>/ (earlier ones in designs/photo-3d and designs/tv-3d); the spend in
// .data/3d-spend.jsonl, $3 a run unless V2_3D_CAP_USD says.
//
//   npx tsx designs/scripts/photo-3d.ts <code ...>             a run on a copy's server (V2_API, default :4199)
//   ... --model sonnet                                          the smaller model (default opus)
//   ... --propose                                               its results as a change set in New
//   ... --publish                                               checked, approved and published as PD via Claude (his ask)
//   --real                                                      V2's own server (:4192)
//   --from <run>                                                propose a run already made, without calling Claude again
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const argv = process.argv.slice(2), arg = (a: string) => argv.includes(a), val = (a: string) => { const i = argv.indexOf(a); return i >= 0 ? argv[i + 1] : undefined; };
const publish = arg('--publish'), propose = arg('--propose') || publish, real = arg('--real'), from = val('--from');
const API = process.env.V2_API ?? (real ? 'http://127.0.0.1:4192' : 'http://127.0.0.1:4199');
if (/:4192\b/.test(API) && !real) throw new Error("this runs on V2's own store: run it on a copy (V2_API), or say --real");
const TOKEN = fs.readFileSync(process.env.V2_TOKEN_FILE ?? path.join(ROOT, '.data/token'), 'utf8').trim();
const BY = '3D (Claude)', APPROVER = 'PD via Claude';
const DECIDED = process.env.V2_3D_DECIDED ?? 'PD, 14 Nov 2026: "Make the TVs look like the real products using Claude API Keys", then the ovens, microwaves and OTGs and "go ahead with the Claude detail pass"';
const codes = argv.filter((a, i) => !a.startsWith('--') && !['--from', '--model'].includes(argv[i - 1]));

async function call<T>(p: string, body?: object, by = BY): Promise<T> {
  const r = await fetch(API + p, { method: body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` }, body: body ? JSON.stringify({ by, ...body }) : undefined });
  const j = await r.json() as T & { error?: string };
  if (!r.ok) throw new Error(`${p}: ${j.error ?? r.status}`);
  return j;
}
type Run = { id: string; state: string; cost: number; current: string | null; error: string | null; set: number | null; model: string;
  items: { code: string }[]; results: { code: string; name: string; design: string; rounds: unknown[]; cost: number; seen: string; done: { cannot_show: string } | null; error?: string; assumed_size: unknown }[] };

let run: Run;
if (from) run = await call<Run>(`/api/models/claude/runs/${from}`);
else {
  if (!codes.length) throw new Error('say which items (their codes)');
  const info = await call<{ spent_usd: number; cap_usd: number }>('/api/models/claude');
  console.log(`V2's 3D spend before this run: $${info.spent_usd.toFixed(2)}; this run's cap $${info.cap_usd}`);
  const started = await call<Run & { cannot: { code: string; why: string }[] }>('/api/models/claude/runs', { skus: codes, model: val('--model') ?? 'opus' });
  for (const c of started.cannot) console.log(`passed over: ${c.code} (${c.why})`);
  let seen = 0;
  for (;;) {
    run = await call<Run>(`/api/models/claude/runs/${started.id}`);
    for (const r of run.results.slice(seen)) {
      if (r.error) console.log(`${r.code}: not drawn: ${r.error}`);
      else {
        console.log(`${r.code} ${r.name} (${r.design}): ${r.rounds.length} round(s), $${r.cost.toFixed(3)}${r.done ? '; done' : ''}`);
        console.log(`  seen: ${r.seen.replace(/\s+/g, ' ').slice(0, 300)}`);
        if (r.done) console.log(`  cannot show: ${r.done.cannot_show.replace(/\s+/g, ' ').slice(0, 200)}`);
      }
    }
    seen = run.results.length;
    if (run.state !== 'running') break;
    await new Promise((r) => setTimeout(r, 3000));
  }
  console.log(`run ${run.id} ${run.state}: $${run.cost.toFixed(3)} in all; .data/photo-3d/${run.id}${run.error ? `; ${run.error}` : ''}`);
}

if (propose) {
  const made = await call<{ set: number; items: number; skipped: { code: string; why: string }[] }>(`/api/models/claude/runs/${run.id}/propose`, { evidence: DECIDED });
  console.log(`change set #${made.set}: ${made.items} items${made.skipped.length ? `, ${made.skipped.length} passed over: ${made.skipped.map((x) => `${x.code} (${x.why})`).join('; ')}` : ''}`);
  if (publish) {
    const ck = await call<{ pass: number; fail: { code: string; stops: string[] }[] }>(`/api/sets/${made.set}/check`, {});
    console.log(`checked: ${ck.pass} pass, ${ck.fail.length} fail`);
    if (ck.fail.length) { for (const f of ck.fail) console.log(`  ${f.code}: ${f.stops.join('; ').slice(0, 240)}`); throw new Error(`change set #${made.set} is not approved: ${ck.fail.length} items fail their check`); }
    await call(`/api/sets/${made.set}/approve`, { reason: DECIDED }, APPROVER);
    await call(`/api/sets/${made.set}/publish`, { reason: DECIDED }, APPROVER);
    console.log(`published as ${APPROVER}`);
  }
}
