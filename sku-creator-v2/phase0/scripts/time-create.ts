// Phase 0: how long v1's Create takes to make a new item from its source, end to end on the clone (:4191).
// Runs v1's own chat (Claude) through its API, as a maker named "Phase0 maker". Nothing is approved: approval is a
// person's step, timed separately from v1's own records. Costs are Claude's, shown per chat.
//   "<v1>/node_modules/.bin/tsx" phase0/scripts/time-create.ts [case ...]
import fs from 'node:fs';
import path from 'node:path';

const API = process.env.CLONE_API ?? 'http://127.0.0.1:4191';
const ACTOR = 'Phase0 maker';
const OUT = path.resolve(import.meta.dirname, '../work/create-timing.json');
const HL = process.env.V2_HLCATALOG ?? path.resolve(import.meta.dirname, '../../../HLCatalog');
const CASES: Record<string, { label: string; file: string; ask: string }> = {
  module: {
    label: 'A new module from its CID: a Nera vanity unit',
    file: `${HL}/HomeLane Designers_ Folder/1. HL- Design/Spacecraft-Pro/1. (CID)-Construction and installation Document /5. Vanity/1. Nera Collection/Nera Vanity Units  - CID.pdf`,
    ask: 'This is HomeLane\'s CID for the Nera vanity units. Make the first vanity unit it describes as a SKU, with the sizes, construction, finishes and hardware the drawing states, and send it for the Category check.',
  },
  fixed: {
    label: 'A new fixed item from its CID: Decko\'s Aalaya puja unit',
    file: `${HL}/HomeLane Designers_ Folder/2. Decko - Design /Construction and Installation documents/Loose furniture/Pooja mandir/DECKO Aalaya Puja unit - CID Final.pdf`,
    ask: 'This is the CID for Decko\'s Aalaya puja unit. Make it as a SKU at the size the drawing states, and send it for the Category check.',
  },
};
const NUDGE = 'Make it now from what the drawing states, mark anything it does not state as assumed, and send it for the Category check.';

const now = () => performance.now();
const s = (ms: number) => Math.round(ms / 100) / 10;
async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const r = await fetch(API + url, { method, headers: { 'content-type': 'application/json', 'x-actor': ACTOR }, body: body === undefined ? (method === 'GET' ? undefined : '{}') : JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${url}: ${(data as { error?: string }).error ?? r.status}`);
  return data as T;
}
interface View { session: { id: string }; pending: { id: string; asset_id?: string }[]; usage: { cost_usd: number; input_tokens: number; output_tokens: number; turns: number }; budget: { model: string }; skus: { id: string; code: string; name: string; state?: string; latest_state?: string; latest_version_id?: string }[] }

/** one turn, streamed; returns its events with times from the turn's start */
async function turn(id: string, text: string, attachment_ids: string[] = []) {
  const t0 = now();
  const r = await fetch(`${API}/api/creator/sessions/${id}/turn`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-actor': ACTOR }, body: JSON.stringify({ text, attachment_ids }) });
  if (!r.ok) throw new Error(`turn refused: ${r.status} ${await r.text()}`);
  const events: { at_s: number; type: string; text?: string }[] = [];
  let buf = '', view: View | null = null;
  const dec = new TextDecoder();
  for await (const chunk of r.body as unknown as AsyncIterable<Uint8Array>) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      if (!line.trim()) continue;
      const e = JSON.parse(line);
      if (e.type === 'done') { view = e.view; continue; }
      events.push({ at_s: s(now() - t0), type: e.type, text: (e.text ?? e.message ?? e.action?.summary ?? '').slice(0, 160) });
    }
  }
  if (!view) throw new Error(`the turn ended without its view: ${JSON.stringify(events.slice(-3))}`);
  return { secs: s(now() - t0), events, view };
}

const results: Record<string, unknown>[] = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : [];
for (const key of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(CASES)) {
  const c = CASES[key];
  const t0 = now();
  const v0 = await call<View>('POST', '/api/creator/sessions', {});
  const id = v0.session.id;
  // the file, as a person drops it into the chat
  const form = new FormData();
  form.append('file', new Blob([fs.readFileSync(c.file)], { type: 'application/pdf' }), path.basename(c.file));
  const up = await fetch(`${API}/api/creator/sessions/${id}/attachments`, { method: 'POST', headers: { 'x-actor': ACTOR }, body: form });
  const v1 = (await up.json()) as View;
  const att = v1.pending.map((p) => p.asset_id!).filter(Boolean);
  if (!att.length) throw new Error(`${key}: the file did not attach`);
  const turns = [] as { text: string; secs: number; events: { at_s: number; type: string; text?: string }[] }[];
  let t = await turn(id, c.ask, att);
  turns.push({ text: c.ask, secs: t.secs, events: t.events });
  // a chat that stops to ask gets one plain go-ahead, as a maker would give (twice at most)
  for (let n = 0; n < 2 && !t.view.skus.some((k) => ['in_review', 'published'].includes(k.latest_state ?? k.state ?? '')); n++) {
    t = await turn(id, NUDGE);
    turns.push({ text: NUDGE, secs: t.secs, events: t.events });
  }
  const made = t.view.skus;
  const chatSecs = s(now() - t0);
  // the system check on each draft: the bundle the editor opens (it carries the check), then send if not yet sent
  const checks: Record<string, unknown>[] = [];
  for (const k of made) {
    const a = now();
    const b = await call<{ version: { id: string; state: string }; validation: { level: string }[] }>('GET', `/api/skus/${k.id}`);
    const bundleSecs = s(now() - a);
    let sentSecs: number | null = null, sendError: string | null = null;
    if (b.version.state === 'draft') {
      const x = now();
      try { await call('POST', `/api/versions/${b.version.id}/submit`, { comment: 'Phase 0 timing' }); sentSecs = s(now() - x); } catch (e) { sendError = (e as Error).message; }
    }
    checks.push({ code: k.code, name: k.name, state: b.version.state, errors: b.validation.filter((x) => x.level === 'error').length, warnings: b.validation.filter((x) => x.level === 'warning').length, open_secs: bundleSecs, send_secs: sentSecs, send_error: sendError });
  }
  const r = { case: key, label: c.label, at: new Date().toISOString(), model: t.view.budget?.model, chat_secs: chatSecs, total_secs: s(now() - t0), turns: turns.map((x) => ({ text: x.text, secs: x.secs, events: x.events })), skus: checks, usage: t.view.usage, session: id };
  results.push(r);
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
  console.log(`${c.label}: ${r.total_secs} s, ${turns.length} turn(s), ${made.length} SKU(s) ${made.map((k) => k.code).join(', ')}; $${t.view.usage.cost_usd}`);
}
