// The live catalogue, kept in SKU Creator and pushed to SpaceCraft as numbered releases.
//
// A release is one run of the SpaceCraft export (server/src/scripts/export-spacecraft.ts): what went out, each SKU
// at its live version and price, what changed since the release before it, and every SKU released once that isn't
// live any more (retired), with the version it last went out at. The export writes the catalogue, a small release
// manifest SpaceCraft polls, and which saved homes use a retired SKU (by designer), so the designer replaces it.
//
// Releases are cyclical (PD, 19 Oct 2026: "We don't need to keep automatic releases every 10 minutes. We will just
// have cyclical releases as and when we are ready to go live"): nothing is pushed by itself. Someone the approval
// path allows (release.publish, services/approvals.ts) releases the changes waiting. Every CATALOGUE_SYNC_MINUTES
// (default 10; 0 turns it off) the server only brings the homes to act on up to date. One export at a time.

import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import path from 'node:path';
import { currentRuleSet } from '@sku/core';
import { one, rows } from '../db.js';
import { HttpError } from './repo.js';

import { diffRelease, type ReleaseChanges, type ReleaseEntry, type RetiredEntry } from './releaseDiff.js';
export type { ReleaseEntry, RetiredEntry };
export interface Release {
  id: number; no: number; created_at: string; created_by: string; trigger: string; fingerprint: string;
  entries: ReleaseEntry[]; changes: ReleaseChanges; retired: RetiredEntry[];
  /** the rule set it went out under (rules/ruleset.ts) */
  rules: string | null;
}

/** What the live catalogue is now: every live SKU at its live version, every approved kitchen style as last changed,
 *  and every colour the Category team has given its Core Finish Sheet code (a change to any of them makes a new release). */
export async function liveFingerprint(): Promise<string> {
  const live = await rows<{ code: string; v: string }>(
    `select code, current_version_id::text as v from sku where status = 'current' and current_version_id is not null
     union all select 'style:' || code, updated_at::text from kitchen_style where status = 'approved'
     union all select 'sheet:' || code, sheet_code from shade where sheet_code is not null
     union all select 'switch:' || ref, state from (select distinct on (ref) ref, state from catalogue_switch where status = 'made' order by ref, decided_at desc, id desc) sw
     order by 1`);   // a colour given its sheet code changes the styles that use it; a switch in SKU Creator's catalogue closes or reopens SKUs
  return crypto.createHash('sha1').update(live.map((r) => `${r.code}:${r.v}`).join('|')).digest('hex').slice(0, 16);
}

export const lastRelease = () => one<Release>(`select * from catalogue_release order by id desc limit 1`);

/** Record a release from what the export put out; works out the changes and the retired SKUs. */
export async function recordRelease(entries: ReleaseEntry[], actor: string, trigger: string, reason: string | null = null, rollbackOf: number | null = null): Promise<Release> {
  const prev = await lastRelease();
  const gone = (prev?.entries ?? []).filter((e) => !entries.some((x) => x.code === e.code));
  // why each removed SKU left: discontinued, or no longer live (its SKU gone, or taken off the canvas)
  const status = new Map((await rows<{ id: string; status: string }>(`select id::text, status from sku where id::text = any($1)`, [gone.map((e) => e.sku_id)])).map((r) => [r.id, r.status]));
  const reasonOf = (e: ReleaseEntry) => (status.get(e.sku_id) === 'discontinued' ? 'discontinued' : status.has(e.sku_id) ? 'not live' : 'removed');
  const fingerprint = await liveFingerprint();
  // the release number people read: one more than the last (ids can skip)
  // and the rule set it goes out under: a home on this release passed these rules
  // and why it went out (a change record), and the release it rolls back to, if it does
  const r = await one<{ id: number; no: number }>(`insert into catalogue_release (no, created_by, trigger, fingerprint, entries, changes, retired, rules, reason, rollback_of)
      values ((select coalesce(max(no), 0) + 1 from catalogue_release), $1, $2, $3, $4, '{}', '[]', $5, $6, $7) returning id, no`,
    [actor, trigger, fingerprint, JSON.stringify(entries), currentRuleSet().version, reason, rollbackOf]);
  const { changes, retired } = diffRelease(prev ?? null, entries, r!.no, reasonOf);
  await one(`update catalogue_release set changes = $2, retired = $3 where id = $1 returning id`, [r!.id, JSON.stringify(changes), JSON.stringify(retired)]);
  return (await one<Release>(`select * from catalogue_release where id = $1`, [r!.id]))!;
}

export async function releases(limit = 20) {
  return rows<Pick<Release, 'id' | 'no' | 'created_at' | 'created_by' | 'trigger' | 'changes' | 'rules'> & { count: number; retired_count: number; reason: string | null; rollback_of: number | null }>(
    `select id, no, created_at, created_by, trigger, changes, rules, reason, rollback_of, jsonb_array_length(entries) as count, jsonb_array_length(retired) as retired_count
       from catalogue_release order by id desc limit $1`, [limit]);
}

/** One release by its number, with what it sent (a rollback re-sends these). */
export async function releaseNo(no: number) {
  const r = await one<Release & { reason: string | null; rollback_of: number | null }>(`select * from catalogue_release where no = $1`, [no]);
  if (!r) throw new HttpError(404, `No release ${no}`);
  return r;
}

// ------------------------------------------------------------------ the push to SpaceCraft
const SERVER_ROOT = path.resolve(import.meta.dirname, '../..');
const EVERY_MIN = Number(process.env.CATALOGUE_SYNC_MINUTES ?? 10);
const state = { running: false, started_at: null as string | null, finished_at: null as string | null, last_error: null as string | null, output: [] as string[], next_check_at: null as string | null, trigger: null as string | null };

/** Run the SpaceCraft export now (one at a time). Resolves when it has started. */
export function runSync(trigger: 'schedule' | 'manual', actor: string, ledger?: string, record: { reason?: string; rollbackTo?: number } = {}): { started: boolean; reason?: string } {
  if (state.running) return { started: false, reason: 'A sync is already running.' };
  Object.assign(state, { running: true, started_at: new Date().toISOString(), finished_at: null, last_error: null, output: [], trigger });
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/scripts/export-spacecraft.ts'], {
    cwd: SERVER_ROOT, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, SYNC_TRIGGER: trigger, SYNC_ACTOR: actor, ...(ledger ? { SYNC_LEDGER: ledger } : {}),
      ...(record.reason ? { SYNC_REASON: record.reason } : {}), ...(record.rollbackTo ? { ROLLBACK_TO: String(record.rollbackTo) } : {}) },
  });
  const keep = (b: Buffer) => { state.output.push(...b.toString().split('\n').filter(Boolean)); state.output = state.output.slice(-40); };
  child.stdout.on('data', keep); child.stderr.on('data', keep);
  child.on('close', (code) => {
    Object.assign(state, { running: false, finished_at: new Date().toISOString(), last_error: code === 0 ? null : `The export stopped (exit ${code}): ${state.output.slice(-3).join(' / ')}` });
  });
  return { started: true };
}

/** Push a release when the live catalogue has changed since the last one; otherwise bring the homes to act on (and
 *  their designers' asks in Roster) up to date, so a designer's fix clears without waiting for a release. */
async function check() {
  try {
    // no release goes out by itself: changes wait for someone to release them
    if (!state.running) await (await import('./catalogueImpact.js')).refreshImpact();
  } catch (e) { state.last_error = `Scheduled check failed: ${(e as Error).message}`; }
  state.next_check_at = new Date(Date.now() + EVERY_MIN * 60_000).toISOString();
}

export function startCatalogueSync(log: (msg: string) => void) {
  if (!(EVERY_MIN > 0)) { log('Catalogue sync to SpaceCraft is off (CATALOGUE_SYNC_MINUTES=0)'); return; }
  state.next_check_at = new Date(Date.now() + 60_000).toISOString();
  setTimeout(() => { void check(); setInterval(() => { void check(); }, EVERY_MIN * 60_000).unref(); }, 60_000).unref();
  log(`Catalogue releases to SpaceCraft are cyclical: released from SKU Creator when the team is ready; the homes to act on refresh every ${EVERY_MIN} min`);
}

export async function syncStatus() {
  const last = await lastRelease();
  const fp = await liveFingerprint();
  const impact = (await import('./catalogueImpact.js')).impactStatus();
  return {
    impact, every_min: null, auto: false, running: state.running, trigger: state.trigger, started_at: state.started_at, finished_at: state.finished_at,
    last_error: state.last_error, output: state.output.slice(-8), next_check_at: state.next_check_at,
    up_to_date: !!last && last.fingerprint === fp,
    last_release: last ? { id: last.id, no: last.no, at: last.created_at, by: last.created_by, trigger: last.trigger, count: last.entries.length, retired: last.retired.length,
      reason: (last as { reason?: string | null }).reason ?? null, rollback_of: (last as { rollback_of?: number | null }).rollback_of ?? null,
      added: last.changes.added.length, changed: last.changes.changed.length, removed: last.changes.removed.length } : null,
  };
}
