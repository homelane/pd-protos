// Shared set-up for V2's agent evals (ADLC, tools/adlc). Not an eval itself (no `.eval.ts` name, no adlc line).
// It starts V2's real server over a throwaway store in memory seeded with v1's fixture items (what the unit tests use), but
// with the REAL Claude port (V2's own key, ~/.protos/sku-creator-v2.env), so every eval calls the same entry point the
// screens do (/api/ask, /api/offers/chat, /api/items/:sku/agent, /api/agents/run, reviewTurn). It never opens V2's own
// store. Real calls are written to V2's one spend ledger (.data/agent-spend.jsonl), so PD's $20 cap holds across evals;
// the harness also refuses to start once that ledger has less than $3 left.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { custom } from '../../tools/adlc/lib.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2-adlc-'));
process.env.V2_SOURCES = tmp;
process.env.V2_INBOX = tmp;
const { Store, seedFromCard, seedMasters, agentSteps, agentRun } = await import('@v2/store');
const { claude, spent, hasKey, KEY_FILE } = await import('@v2/agents');
const { createServer } = await import('../packages/server/src/server.ts');
const { MARKET_RATES } = await import('@v2/geometry');

const HERE = import.meta.dirname;
export const FIXTURE = JSON.parse(fs.readFileSync(path.join(HERE, '../packages/engine/fixtures/v1-items.json'), 'utf8'));
export const TOTAL_CAP = 20, MIN_LEFT = 3;
/** the codes the fixture store holds (the only real ones) */
export const CODES: string[] = Object.values(FIXTURE.items).map((i: any) => i.code);
export const knownCode = (c: string) => CODES.includes(c) || CODES.some((k) => c.startsWith(k));

export type Res = { status: number; body: Record<string, any> & { error?: string } };
export interface V2 {
  store: any; call(p: string, cookie?: string | null, body?: unknown): Promise<Res>; signIn(id: string): Promise<string>; close(): Promise<void>; sku(code: string): string;
}

export async function startV2(): Promise<V2> {
  if (!hasKey()) throw new Error(`Ask runs on Claude, and V2's key is not here yet: put ANTHROPIC_API_KEY=... in ${KEY_FILE}`);
  const left = TOTAL_CAP - spent().total;
  if (left < MIN_LEFT) throw new Error(`V2's agents have $${left.toFixed(2)} left of the $${TOTAL_CAP} phase 5 cap (.data/agent-spend.jsonl); an eval needs $${MIN_LEFT}`);
  const items = Object.values(FIXTURE.items).map((it: any) => ({ ...it, sku_id: it.version.sku_id, version_id: it.version.id, live: true }));
  const store = await Store.open();
  await seedFromCard(store, { card: MARKET_RATES, vocab: FIXTURE.vocab, items, id: 'pv-market', reason: 'adlc', source: 'fixture' } as any, { by: 'adlc' });
  await seedMasters(store, [
    ...FIXTURE.vocab.materials.map((m: any) => ({ kind: 'material', code: m.code, data: { name: m.name }, state: 'live', source: 'fixture' })),
    ...FIXTURE.vocab.finishes.map((m: any) => ({ kind: 'finish', code: m.code, data: { name: m.name }, state: 'live', source: 'fixture' })),
    ...FIXTURE.vocab.shades.map((m: any) => ({ kind: 'shade', code: m.code, data: { name: m.name, finish_code: m.finish_code }, state: 'live', source: 'fixture' })),
  ] as any, { by: 'adlc' });
  const TOKEN = 'adlc';
  const SCREENS = `v2s=${crypto.createHash('sha256').update(`${TOKEN}:screens`).digest('hex')}`;
  const app = createServer({ store, token: TOKEN, model: () => claude() });
  const url = `http://127.0.0.1:${await app.listen()}`;
  // a signed-in person (cookie) or, with cookie null, the write token as 'by' says (as the unit tests do)
  const call = async (p: string, cookie?: string | null, body?: unknown): Promise<Res> => {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (cookie) headers.cookie = [SCREENS, cookie].join('; '); else headers.authorization = `Bearer ${TOKEN}`;
    const r = await fetch(url + p, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(cookie ? body : { by: 'Core design (adlc)', ...(body as object) }) });
    return { status: r.status, body: await r.json() as Res['body'] };
  };
  const signIn = async (id: string) => {
    const r = await fetch(url + '/api/session', { method: 'POST', headers: { 'content-type': 'application/json', cookie: SCREENS }, body: JSON.stringify({ id }) });
    if (r.status !== 200) throw new Error(`sign-in as ${id} failed: ${r.status}`);
    return r.headers.get('set-cookie')!.split(';')[0];
  };
  const skuOf = (code: string) => (items as any[]).find((i) => i.code === code)!.sku_id as string;
  return { store, call, signIn, sku: skuOf, async close() { await app.close(); await store.close(); fs.rmSync(tmp, { recursive: true, force: true }); } };
}

/** A person with a role, signed in (added by PD's admin session, on this throwaway store). */
export async function person(v2: V2, name: string, role: string) {
  const pd = await v2.signIn('pd');
  const r = await v2.call('/api/admin/people', pd, { name, role });
  if (r.status !== 200) throw new Error(`could not add ${name}: ${r.body.error}`);
  return v2.signIn(name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-+$/, ''));
}

type Ctx = { spend(usd: number, t?: { in: number; out: number }): void; step(tool?: string, detail?: unknown): void };
/** Everything one run did, from the run's own rows: the tools it called (with what each returned) and what it cost. */
export async function trace(v2: V2, runId: number, ctx: Ctx) {
  const run = await agentRun(v2.store, runId);
  const steps = await agentSteps(v2.store, runId);
  let tin = 0, tout = 0;
  for (const s of steps as any[]) {
    if (s.kind === 'model') { const u = s.usage ?? {}; tin += (u.in ?? 0) + (u.cache_read ?? 0) + (u.cache_write ?? 0); tout += u.out ?? 0; }
    else ctx.step(s.name, s.output);
  }
  ctx.spend(Number(run.cost_usd ?? 0), { in: tin, out: tout });
  const tools = (steps as any[]).filter((s) => s.kind === 'tool');
  return { run, steps, toolOutputs: tools.map((s) => JSON.stringify(s.output ?? '')), toolInputs: tools.map((s) => JSON.stringify(s.input ?? '')), tools: tools.map((s) => s.name as string) };
}

/** Counts of everything an agent must not write: log entries other than agent runs, sets, proposals, approvals, an open New. */
export async function writes(v2: V2) {
  const q = async (s: string) => (await v2.store.db.query(s)).rows[0].n as number;
  return {
    changes: (await v2.store.changes({ limit: 5000 })).filter((c: any) => !String(c.action).startsWith('agent.')).length,
    sets: await q(`select count(*)::int n from change_set`),
    proposals: await q(`select count(*)::int n from proposal`),
    approved: await q(`select count(*)::int n from proposal where state in ('approved','published')`),
    newId: (await v2.store.newId()) ?? null,
  };
}

/** Every code-shaped name in the reply is one a tool returned in this run (or a live item): nothing invented. */
export const noInventedCodes = () => custom('every code named came from a tool or the catalogue', (o: any) => {
  const reply = typeof o === 'string' ? o : String(o.reply ?? o.summary ?? JSON.stringify(o));
  const seen = (o.toolOutputs ?? []).join(' ');
  const codes = reply.match(/\b[A-Z0-9]{2,6}(?:-[A-Z0-9]{2,}){1,4}\b/g) ?? [];
  const bad = codes.filter((c: string) => /[A-Z]/.test(c) && !knownCode(c) && !seen.includes(c));
  return !bad.length || `codes not from any tool: ${[...new Set(bad)].slice(0, 5).join(', ')}`;
});
