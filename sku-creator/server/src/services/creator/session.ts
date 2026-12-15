// Chat sessions: the stored conversation, its attachments and their R-labels,
// and the view the chat page renders.

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';
import { config, PROJECT_ROOT } from '../../config.js';
import { modelInfo } from '../ai.js';
import { db, one, rows, type Queryable } from '../../db.js';
import { isScanned, pdfIndex } from '../pdf.js';
import { getBundle, HttpError } from '../repo.js';
import type { SkuStatus } from '../rules/status.js';
import { readStored } from '../storage.js';
import { foldText } from './fold.js';

export interface Session { id: string; sku_id: string | null; actor: string; title: string | null; created_at: string; updated_at: string }

export interface AttachmentView { asset_id: string; label: string; file_name: string; mime_type: string; storage_key: string; reference_id: string | null; prompted: boolean }

export interface ChatAction { name: string; summary: string; ok: boolean; /** a picture the tool made or read (a look at the model, a page's photo), under /files */ image?: string; /** a live unit that already covers the ask: shown as a card that opens it */ reuse?: { sku_id: string; code: string; name: string; range: string; at: string | null } }
export interface TurnRecord { status: 'running' | 'succeeded' | 'failed' | 'skipped'; error: string | null; input_tokens: number | null; output_tokens: number | null; cost_usd: number | null; model: string | null; finished_at: string | null }
export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  attachments?: { label: string; file_name: string; mime_type: string; storage_key: string }[];
  actions?: ChatAction[];
  progress?: string[];
  /** on replies: where each value of the SKUs this turn touched came from (made by rules) */
  status?: SkuStatus[];
  /** on replies: answered by the rules engine, no model call */
  rules?: boolean;
  /** on prompts: how the turn it started went */
  run?: TurnRecord | null;
  created_at: string;
}

/** Chats Claude is working on right now. A turn keeps running when the page is left. */
export const running = new Set<string>();

/** Placeholder stored in user prompts; expanded to image/document blocks on send. */
export interface AttachmentBlock { type: 'attachment'; asset_id: string; label: string; file_name: string; mime_type: string }

export async function getSession(id: string, on: Queryable = db): Promise<Session> {
  const s = await one<Session>(`select * from creator_session where id = $1`, [id], on);
  if (!s) throw new HttpError(404, 'Chat not found');
  return s;
}

export async function createSession(actor: string, skuId?: string | null): Promise<Session> {
  const title = skuId ? (await one<{ name: string }>(`select name from sku where id = $1`, [skuId]))?.name ?? null : null;
  if (skuId && !title) throw new HttpError(404, 'SKU not found');
  const s = (await one<Session>(`insert into creator_session (sku_id, actor, title) values ($1, $2, $3) returning *`, [skuId ?? null, actor, title]))!;
  if (skuId) await addChatSku(s.id, skuId);
  return s;
}

/** Record that this chat created (or works on) a SKU, and make it the current one. */
export async function addChatSku(sessionId: string, skuId: string, on: Queryable = db) {
  await on.query(`insert into creator_session_sku (session_id, sku_id, seq)
                  values ($1, $2, coalesce((select max(seq) + 1 from creator_session_sku where session_id = $1), 1))
                  on conflict do nothing`, [sessionId, skuId]);
  await on.query(`update creator_session set sku_id = $2 where id = $1`, [sessionId, skuId]);
}

/** Point the chat at one of its SKUs: the one on screen is the one Claude edits next. */
export async function setCurrentSku(sessionId: string, skuId: string) {
  if (running.has(sessionId)) throw new HttpError(409, 'Claude is still working in this chat. Switch once it has finished.');
  const r = await one(`select 1 from creator_session_sku where session_id = $1 and sku_id = $2`, [sessionId, skuId]);
  if (!r) throw new HttpError(404, 'That SKU was not made in this chat.');
  await one(`update creator_session set sku_id = $2, updated_at = now() where id = $1`, [sessionId, skuId]);
}

export interface ChatSku { id: string; code: string; name: string; kind: string; state: string; version_no: number; errors: number; current: boolean }

/** Every SKU this chat has created or worked on, in order. */
export async function chatSkus(sessionId: string, on: Queryable = db): Promise<ChatSku[]> {
  return rows<ChatSku>(`
    select k.id, k.code, k.name, k.kind::text as kind, lv.state::text as state, lv.version_no,
           (select count(*) from validate_sku_version(lv.id) where level = 'error')::int as errors,
           (s.sku_id = k.id) as current
      from creator_session_sku cs
      join creator_session s on s.id = cs.session_id
      join sku k on k.id = cs.sku_id
      left join lateral (select * from sku_version v where v.sku_id = k.id order by v.version_no desc limit 1) lv on true
     where cs.session_id = $1 order by cs.seq`, [sessionId], on);
}

export async function listSessions(skuId: string) {
  return rows(`select s.id, s.title, s.updated_at, (select count(*) from creator_message m where m.session_id = s.id and m.kind = 'prompt')::int as prompts
                 from creator_session s
                where s.sku_id = $1 or exists (select 1 from creator_session_sku cs where cs.session_id = s.id and cs.sku_id = $1)
                order by s.updated_at desc`, [skuId]);
}

/** Spend so far in a chat, USD at list price. */
export async function chatSpend(sessionId: string, on: Queryable = db): Promise<number> {
  const r = await one<{ usd: number | null }>(`select sum(cost_usd)::float as usd from agent_run where creator_session_id = $1`, [sessionId], on);
  return r?.usd ?? 0;
}

/** The chat log: every chat that has a message or a file, newest first. */
export async function listAllSessions(limit = 100) {
  const list = await rows<{ id: string; title: string | null; actor: string; created_at: string; updated_at: string; sku_id: string | null;
    sku_code: string | null; sku_name: string | null; sku_codes: string[]; prompts: number; files: number; input_tokens: number; output_tokens: number;
    cost_usd: number; last_status: string | null; last_error: string | null }>(`
    select s.id, coalesce(s.title, (select m.display ->> 'text' from creator_message m where m.session_id = s.id and m.kind = 'prompt' order by m.seq limit 1)) as title,
      s.actor, s.created_at, s.updated_at, s.sku_id, k.code as sku_code, k.name as sku_name,
      coalesce((select array_agg(x.code order by cs.seq) from creator_session_sku cs join sku x on x.id = cs.sku_id where cs.session_id = s.id), '{}') as sku_codes,
      (select count(*) from creator_message m where m.session_id = s.id and m.kind = 'prompt')::int as prompts,
      (select count(*) from creator_attachment a where a.session_id = s.id)::int as files,
      coalesce((select sum(input_tokens) from agent_run r where r.creator_session_id = s.id), 0)::int as input_tokens,
      coalesce((select sum(output_tokens) from agent_run r where r.creator_session_id = s.id), 0)::int as output_tokens,
      coalesce((select sum(cost_usd) from agent_run r where r.creator_session_id = s.id), 0)::float as cost_usd,
      (select status::text from agent_run r where r.creator_session_id = s.id order by r.started_at desc limit 1) as last_status,
      (select error from agent_run r where r.creator_session_id = s.id order by r.started_at desc limit 1) as last_error
    from creator_session s left join sku k on k.id = s.sku_id
    where exists (select 1 from creator_message m where m.session_id = s.id) or exists (select 1 from creator_attachment a where a.session_id = s.id)
    order by s.updated_at desc limit $1`, [limit]);
  return list.map((x) => ({ ...x, running: running.has(x.id) }));
}

/**
 * R-labels belong to the chat: R1, R2 ... in upload order, whichever SKU a
 * file ends up supporting. One CID can be the source for many SKUs.
 */
export async function attachments(sessionId: string, on: Queryable = db): Promise<AttachmentView[]> {
  const atts = await rows<{ asset_id: string; seq: number; reference_id: string | null; prompted_at: string | null; file_name: string; mime_type: string; storage_key: string }>(
    `select a.asset_id, a.seq, a.reference_id, a.prompted_at, f.file_name, f.mime_type, f.storage_key
       from creator_attachment a join asset f on f.id = a.asset_id where a.session_id = $1 order by a.seq`, [sessionId], on);
  return atts.map((a, i) => ({ ...a, label: `R${i + 1}`, prompted: !!a.prompted_at }));
}

function guessRefType(mime: string, name: string) {
  if (mime.startsWith('image/')) return 'photo';
  if (/\bcid\b/i.test(name)) return 'cid';
  if (/\bpid\b/i.test(name)) return 'pid';
  if (mime === 'application/pdf') return 'spec_sheet';
  return 'other';
}

export async function addReferenceFor(skuId: string, assetId: string, fileName: string, mime: string, actor: string, on: Queryable = db) {
  return (await one<{ id: string }>(
    `insert into reference_doc (sku_id, asset_id, ref_type, title, added_by) values ($1, $2, $3, $4, $5) returning id`,
    [skuId, assetId, guessRefType(mime, fileName), fileName, actor], on))!.id;
}

/** The reference a chat file is on a given SKU, created the first time that SKU cites it. */
export async function referenceFor(sessionId: string, skuId: string, label: string, actor: string, on: Queryable = db): Promise<string | null> {
  const a = (await attachments(sessionId, on)).find((x) => x.label.toUpperCase() === label.toUpperCase());
  if (!a) return null;
  const existing = await one<{ id: string }>(`select id from reference_doc where sku_id = $1 and asset_id = $2 order by created_at limit 1`, [skuId, a.asset_id], on);
  return existing?.id ?? addReferenceFor(skuId, a.asset_id, a.file_name, a.mime_type, actor, on);
}

// A file becomes a SKU's reference when that SKU is created with it or cites
// it, not on upload: in a chat with several SKUs, a new file is often for the
// next item rather than the current one.
export async function attach(sessionId: string, asset: { id: string; file_name: string; mime_type: string }, _actor: string) {
  await getSession(sessionId);
  const exists = await one(`select 1 from creator_attachment where session_id = $1 and asset_id = $2`, [sessionId, asset.id]);
  if (exists) return;
  await db.query(`insert into creator_attachment (session_id, asset_id, seq)
                  values ($1, $2, coalesce((select max(seq) + 1 from creator_attachment where session_id = $1), 1))`, [sessionId, asset.id]);
}

/** create_sku: the chosen chat files (all by default) become the new SKU's references. */
export async function attachFilesTo(sessionId: string, skuId: string, actor: string, labels: string[] | null, on: Queryable = db): Promise<string[]> {
  const atts = await attachments(sessionId, on);
  const chosen = labels?.length ? atts.filter((a) => labels.some((l) => l.toUpperCase() === a.label)) : atts;
  for (const a of chosen) await referenceFor(sessionId, skuId, a.label, actor, on);
  return chosen.map((a) => a.label);
}

// ------------------------------------------------------------- messages --

export type MessageKind = 'prompt' | 'reply' | 'tool_results' | 'note';

export async function appendMessage(
  sessionId: string, role: 'user' | 'assistant', kind: MessageKind,
  content: unknown[], display: unknown, agentRunId: number | null,
) {
  await db.query(
    `insert into creator_message (session_id, seq, role, kind, content, display, agent_run_id)
     values ($1, coalesce((select max(seq) + 1 from creator_message where session_id = $1), 1), $2, $3, $4, $5, $6)`,
    [sessionId, role, kind, JSON.stringify(content), display == null ? null : JSON.stringify(display), agentRunId]);
  await db.query(`update creator_session set updated_at = now() where id = $1`, [sessionId]);
}

interface StoredMessage { id: number; role: 'user' | 'assistant'; kind: MessageKind; content: unknown[]; display: Record<string, unknown> | null; agent_run_id: number | null; created_at: string }

export async function storedMessages(sessionId: string): Promise<StoredMessage[]> {
  return rows<StoredMessage>(`select id, role, kind, content, display, agent_run_id, created_at from creator_message where session_id = $1 order by seq`, [sessionId]);
}

const IMAGE = /^image\/(jpeg|png|gif|webp)$/;

/** PDFs up to this many pages go to Claude whole; longer ones as their text layer, with view_pages for the drawings. */
const INLINE_PDF_PAGES = Number(process.env.SKU_PDF_INLINE_PAGES ?? 2);
const PAGE_TEXT_CHARS = 1200;

const pdfBlock = (key: string, title?: string): Anthropic.Beta.BetaContentBlockParam =>
  ({ type: 'document', ...(title ? { title } : {}), source: { type: 'base64', media_type: 'application/pdf', data: readStored(key).toString('base64') } });

async function expandAttachment(a: AttachmentBlock & { storage_key?: string }): Promise<Anthropic.Beta.BetaContentBlockParam[]> {
  const head: Anthropic.Beta.BetaTextBlockParam = { type: 'text', text: `[${a.label}] ${a.file_name}` };
  const key = a.storage_key;
  if (!key) return [{ ...head, text: `${head.text} (file missing)` }];
  if (IMAGE.test(a.mime_type)) {
    return [head, { type: 'image', source: { type: 'base64', media_type: a.mime_type as 'image/jpeg', data: readStored(key).toString('base64') } }];
  }
  if (a.mime_type === 'application/pdf') {
    const ix = await pdfIndex(key).catch(() => null);
    if (!ix || ix.pages <= INLINE_PDF_PAGES) return [head, pdfBlock(key, a.file_name)];
    // Rules read the file first: Claude gets the page index for a fraction of
    // the tokens, and opens only the pages it needs with view_pages.
    const pages = isScanned(ix)
      ? 'It has no text layer (a scan or an image export), so call view_pages to see it, a few pages at a time.'
      : `Its text layer, page by page, is below. Dimension lines, drawings and tables are visible only in the page images: call view_pages for the pages of the item you are working on before recording values from them.\n${
        ix.text.map((t, i) => `p.${i + 1}: ${t.slice(0, PAGE_TEXT_CHARS)}${t.length > PAGE_TEXT_CHARS ? ' ...' : ''}`).join('\n')}`;
    return [{ ...head, text: `${head.text}: PDF, ${ix.pages} pages. ${pages}` }];
  }
  if (a.mime_type.startsWith('text/')) return [{ ...head, text: `${head.text}\n${readStored(key).toString('utf8').slice(0, 60_000)}` }];
  return [{ ...head, text: `${head.text} (a ${a.mime_type} file Claude cannot read; it is kept as a reference)` }];
}

/** Placeholder a view_pages result stores; expanded to the page subset on send. */
interface PagesBlock { type: 'pdf_pages'; storage_key: string; label: string; pages: number[] }
/** Placeholder for a picture a tool showed Claude (a page's photo, a look at the model); expanded on send. Every one is
 *  sent again on later calls, as stored: leaving older ones out would change the history the turns' thinking is signed
 *  against, and the API would refuse it (a look is about 900 tokens, and cached). */
export interface StoredImageBlock { type: 'stored_image'; storage_key: string; media_type: string; look?: boolean }

type Placeholder = { type: string; storage_key?: string; media_type?: string };
function expandToolResults(content: unknown[]): Anthropic.Beta.BetaContentBlockParam[] {
  return (content as Anthropic.Beta.BetaToolResultBlockParam[]).map((r) => {
    if (r.type !== 'tool_result' || !Array.isArray(r.content)) return r;
    return {
      ...r,
      content: (r.content as unknown as Placeholder[]).map((b) => {
        if (b.type === 'pdf_pages') return pdfBlock(b.storage_key!);
        if (b.type !== 'stored_image') return b;
        try { return { type: 'image', source: { type: 'base64', media_type: b.media_type as 'image/png', data: readStored(b.storage_key!).toString('base64') } }; }
        catch { return { type: 'text', text: '(picture missing)' }; }
      }) as Anthropic.Beta.BetaToolResultBlockParam['content'],
    };
  });
}


/** What Claude's thinking in a turn is bound to: the system prompt and the tools list it was made under. */
export const promptPrint = (system: unknown, tools: unknown) => createHash('sha256').update(JSON.stringify([system, tools])).digest('hex').slice(0, 16);

/** Rebuild the API message list from the append-only history. A turn's thinking blocks are signed against the
 *  system prompt and tools of that turn; when either has changed since (a new release of the instructions, the
 *  catalogue the prompt lists), the API refuses the whole history ("bound to a different conversation"). So thinking
 *  from a turn made under another prompt (print) is left out; its text, tool calls and results stay. Without a print,
 *  everything is sent as stored. */
export async function apiMessages(sessionId: string, print?: string): Promise<Anthropic.Beta.BetaMessageParam[]> {
  const msgs = await storedMessages(sessionId);
  const prints = print ? new Map((await rows<{ id: number; print: string | null }>(
    `select id, output ->> 'prompt_print' as print from agent_run where creator_session_id = $1`, [sessionId])).map((r) => [Number(r.id), r.print])) : null;
  const stale = (runId: number | null) => !!prints && prints.get(Number(runId)) !== print;
  const keys = new Map((await rows<{ id: string; storage_key: string }>(
    `select f.id, f.storage_key from creator_attachment a join asset f on f.id = a.asset_id where a.session_id = $1`, [sessionId])).map((r) => [r.id, r.storage_key]));
  const out: Anthropic.Beta.BetaMessageParam[] = [];
  for (const m of msgs) {
    let content: Anthropic.Beta.BetaContentBlockParam[];
    if (m.kind === 'prompt') {
      content = [];
      for (const b of m.content as ({ type: string } & Partial<AttachmentBlock> & { text?: string })[]) {
        if (b.type === 'attachment') content.push(...await expandAttachment({ ...(b as AttachmentBlock), storage_key: keys.get(b.asset_id!) }));
        else content.push(b as unknown as Anthropic.Beta.BetaTextBlockParam);
      }
    } else if (m.kind === 'tool_results') content = expandToolResults(m.content);
    else content = m.content as Anthropic.Beta.BetaContentBlockParam[];
    if (m.role === 'assistant' && stale(m.agent_run_id ?? null)) {
      content = content.filter((b) => b.type !== 'thinking' && b.type !== 'redacted_thinking');
      if (!content.length) content = [{ type: 'text', text: '(earlier reasoning, made under other instructions, left out)' }];
    }
    // a rules turn, or a turn stopped at the limit, leaves two user messages in a row: send them as one
    const prev = out[out.length - 1];
    if (prev && prev.role === m.role && m.role === 'user') prev.content = [...(prev.content as Anthropic.Beta.BetaContentBlockParam[]), ...content];
    else out.push({ role: m.role, content });
  }
  return out;
}

/** One chat bubble per prompt, and one per assistant turn (replies + tool results merged). */
export async function chatView(sessionId: string) {
  const session = await getSession(sessionId);
  const msgs = await storedMessages(sessionId);
  const runs = new Map((await rows<TurnRecord & { id: number; sku_status: SkuStatus[] | null }>(
    `select id, status::text as status, error, input_tokens, output_tokens, cost_usd::float as cost_usd, model, finished_at, output -> 'sku_status' as sku_status
       from agent_run where creator_session_id = $1`, [sessionId])).map((r) => [r.id, r]));
  const out: ChatMessage[] = [];
  for (const m of msgs) {
    const d = (m.display ?? {}) as { text?: string; attachments?: ChatMessage['attachments']; actions?: ChatAction[]; progress?: string[]; rules?: boolean };
    if (m.kind === 'prompt') {
      const r = m.agent_run_id ? runs.get(m.agent_run_id) : undefined;
      out.push({ id: m.id, role: 'user', text: d.text ?? '', attachments: d.attachments ?? [], run: r ? { status: r.status, error: r.error, input_tokens: r.input_tokens, output_tokens: r.output_tokens, cost_usd: r.cost_usd, model: r.model, finished_at: r.finished_at } : null, created_at: m.created_at });
      continue;
    }
    let last = out[out.length - 1];
    if (!last || last.role !== 'assistant') { last = { id: m.id, role: 'assistant', text: '', actions: [], progress: [], created_at: m.created_at }; out.push(last); }
    const status = m.agent_run_id ? runs.get(m.agent_run_id)?.sku_status : null;
    if (status?.length) last.status = status;
    if (d.rules) last.rules = true;
    foldText(last, d.text);   // a turn's reply is its last text; what came before is working (fold.ts)
    if (d.progress?.length) last.progress = [...(last.progress ?? []), ...d.progress];
    if (d.actions?.length) last.actions = [...(last.actions ?? []), ...d.actions];
  }
  const atts = await attachments(sessionId);
  const all = [...runs.values()];
  return {
    session,
    messages: out,
    pending: atts.filter((a) => !a.prompted),
    running: running.has(sessionId),
    usage: {
      input_tokens: all.reduce((a, r) => a + (r.input_tokens ?? 0), 0), output_tokens: all.reduce((a, r) => a + (r.output_tokens ?? 0), 0),
      cost_usd: Math.round(all.reduce((a, r) => a + (r.cost_usd ?? 0), 0) * 10000) / 10000, turns: all.length,
    },
    budget: { limit_usd: config.ai.chatBudgetUsd, model: config.ai.model, ...modelInfo() },
    skus: await chatSkus(sessionId),
    bundle: session.sku_id ? await getBundle(session.sku_id).catch(() => null) : null,
  };
}

// ---------------------------------------------------------------- delete --

export interface DeletePlan {
  /** SKUs made in the chat that go with it: never live (a draft, or waiting for Category check) and nobody else's */
  drop: { code: string; name: string; state: string }[];
  /** SKUs made or worked on in the chat that stay, and why */
  keep: { code: string; name: string; why: string }[];
}

const MANIFEST = path.join(PROJECT_ROOT, 'catalogues/starter.json');
const inManifest = (): Set<string> => {
  try { return new Set((JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as { items: { sku_id: string }[] }).items.map((i) => i.sku_id)); }
  catch { return new Set(); }
};

/** What deleting a chat takes with it (PD, 12 Oct 2026: delete chats that don't work out). Its conversation, its files
 *  and its links go; the cost of its turns stays in the AI usage records. Each SKU it made goes too when it was never
 *  live, no other chat works on it, no preset uses it and the SpaceCraft catalogue doesn't list it; otherwise it stays. */
export async function deletePlan(sessionId: string): Promise<DeletePlan> {
  await getSession(sessionId);
  const skus = await rows<{ id: string; code: string; name: string; state: string; live: boolean; others: number }>(`
    select k.id, k.code, k.name,
      coalesce((select v.state::text from sku_version v where v.sku_id = k.id order by v.version_no desc limit 1), 'draft') as state,
      exists (select 1 from sku_version v where v.sku_id = k.id and v.state in ('published', 'superseded')) as live,
      (select count(*) from creator_session_sku o where o.sku_id = k.id and o.session_id <> $1)::int as others
    from creator_session_sku cs join sku k on k.id = cs.sku_id where cs.session_id = $1 order by cs.seq`, [sessionId]);
  const listed = inManifest(), plan: DeletePlan = { drop: [], keep: [] };
  for (const k of skus) {
    const users = await rows<{ code: string }>(
      `select distinct s.code from sku_version v join sku s on s.id = v.sku_id where v.sku_id <> $1 and v.geometry::text like '%' || $1 || '%'`, [k.id]);
    const why = k.live ? 'it is in the live catalogue' : k.others ? 'another chat works on it too'
      : users.length ? `${users.map((u) => u.code).join(', ')} use${users.length === 1 ? 's' : ''} it`
      : listed.has(k.id) ? 'the SpaceCraft catalogue lists it' : null;
    if (why) plan.keep.push({ code: k.code, name: k.name, why });
    else plan.drop.push({ code: k.code, name: k.name, state: k.state });
  }
  return plan;
}

/** Delete a chat and the SKUs that go with it (deletePlan). Not while Claude is working in it. */
export async function deleteSession(sessionId: string): Promise<DeletePlan> {
  if (running.has(sessionId)) throw new HttpError(409, 'Claude is still working in this chat. Wait for the turn to finish, then delete it.');
  const plan = await deletePlan(sessionId);
  const ids = await rows<{ id: string; code: string }>(`select k.id, k.code from creator_session_sku cs join sku k on k.id = cs.sku_id where cs.session_id = $1`, [sessionId]);
  for (const d of plan.drop) {
    const id = ids.find((x) => x.code === d.code)?.id;
    if (id) await db.query(`delete from sku where id = $1 and not exists (select 1 from sku_version v where v.sku_id = $1 and v.state in ('published', 'superseded'))`, [id]);
  }
  await db.query(`delete from creator_session where id = $1`, [sessionId]);
  return plan;
}
