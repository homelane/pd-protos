// Which saved SpaceCraft homes use a SKU the catalogue has retired (discontinued, or off the canvas), and telling
// their designers: the report SpaceCraft shows (data/catalogue_impact.json: its start screen's "Needs attention", a
// banner in the home) and, for a Roster home, an ask on the home in Roster for its designer (action.raised, closed
// with action.closed once the design no longer uses it). Run after every release, and on every scheduled check, so
// a designer's fix clears the ask without waiting for the next release.

import fs from 'node:fs';
import path from 'node:path';
import { one, rows } from '../db.js';
import { lastRelease } from './catalogue.js';
import { impactOf, rosterActionId, type HomeLike, type ImpactHome } from './releaseDiff.js';

const SERVER_ROOT = path.resolve(import.meta.dirname, '../..');
const SC_DIR = path.resolve(process.env.SPACECRAFT_DIR ?? path.join(SERVER_ROOT, '../../SpaceCraft Alterego/prototype-3'));
const HOMES_DIR = path.resolve(SC_DIR, '../spacecraft-homes');
const DATA_DIR = path.join(SC_DIR, 'data');
/** Roster's ledger every app uses (the sandbox); '' or 'off' leaves Roster out */
export const DEFAULT_LEDGER = process.env.ROSTER_LEDGER ?? 'http://127.0.0.1:5280';

function readHomes(): { file: string; home: HomeLike }[] {
  if (!fs.existsSync(HOMES_DIR)) return [];
  return fs.readdirSync(HOMES_DIR).filter((n) => n.endsWith('.json')).flatMap((file) => {
    try { return [{ file, home: JSON.parse(fs.readFileSync(path.join(HOMES_DIR, file), 'utf8')) as HomeLike }]; } catch { return []; }
  });
}

async function post(ledger: string, body: unknown): Promise<{ ok: boolean; reason?: string; duplicate?: boolean }> {
  const r = await fetch(`${ledger}/api/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
  return r.json().catch(() => ({ ok: false, reason: `ledger answered ${r.status}` })) as Promise<{ ok: boolean; reason?: string; duplicate?: boolean }>;
}

/** Raise an ask on each Roster home for each retired SKU it uses; close the asks whose SKU the design no longer uses. */
async function syncRoster(ledger: string, impact: ImpactHome[], release: number | null) {
  const out = { raised: 0, closed: 0, failed: [] as string[] };
  const want = impact.filter((h) => h.roster_id).flatMap((h) => h.items.map((it) => ({
    roster_id: h.roster_id!, action_id: rosterActionId(it.code, it.since), code: it.code,
    title: `Replace ${it.name} (${it.code}) in the design: discontinued in the catalogue${release ? ` (release ${release})` : ''}; ${it.count} in the design${h.locked ? ', and in a locked quotation' : ''}`,
  })));
  const open = await rows<{ roster_id: string; action_id: string }>(`select roster_id, action_id from catalogue_roster_action where ledger = $1 and closed_at is null`, [ledger]);
  const isOpen = (w: { roster_id: string; action_id: string }) => open.some((o) => o.roster_id === w.roster_id && o.action_id === w.action_id);
  for (const w of want.filter((x) => !isOpen(x))) {
    try {
      const r = await post(ledger, { orderId: w.roster_id, source: 'spacecraft', event: {
        id: `cat-raise-${w.roster_id}-${w.action_id}`, type: 'action.raised', actor: 'sys:spacecraft',
        data: { actionId: w.action_id, obligationId: 'replace_discontinued_sku', role: 'designer_1', title: w.title, due: new Date(Date.now() + 2 * 864e5).toISOString() },
      } });
      if (!r.ok) { out.failed.push(`${w.roster_id} ${w.code}: ${r.reason}`); continue; }
      await one(`insert into catalogue_roster_action (ledger, roster_id, action_id, code, title) values ($1, $2, $3, $4, $5)
                 on conflict (ledger, roster_id, action_id) do update set closed_at = null returning action_id`, [ledger, w.roster_id, w.action_id, w.code, w.title]);
      out.raised++;
    } catch (e) { out.failed.push(`${w.roster_id} ${w.code}: ${(e as Error).message}`); }
  }
  for (const o of open.filter((x) => !want.some((w) => w.roster_id === x.roster_id && w.action_id === x.action_id))) {
    try {
      const r = await post(ledger, { orderId: o.roster_id, source: 'spacecraft', event: {
        id: `cat-close-${o.roster_id}-${o.action_id}`, type: 'action.closed', actor: 'sys:spacecraft', data: { actionId: o.action_id },
      } });
      if (!r.ok) { out.failed.push(`${o.roster_id} close ${o.action_id}: ${r.reason}`); continue; }
      await one(`update catalogue_roster_action set closed_at = now() where ledger = $1 and roster_id = $2 and action_id = $3 returning action_id`, [ledger, o.roster_id, o.action_id]);
      out.closed++;
    } catch (e) { out.failed.push(`${o.roster_id} close ${o.action_id}: ${(e as Error).message}`); }
  }
  return out;
}

const last = { at: null as string | null, homes: 0, roster: null as null | { ledger: string; raised: number; closed: number; failed: string[] } };

/** Work out the homes to act on from the last release, write the report, and keep Roster's asks in step. */
export async function refreshImpact(opts: { ledger?: string } = {}) {
  const rel = await lastRelease();
  const impact = impactOf(readHomes(), rel?.retired ?? []);
  const at = new Date().toISOString();
  if (fs.existsSync(DATA_DIR)) {
    const file = path.join(DATA_DIR, 'catalogue_impact.json');
    const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    const next = JSON.stringify({ release: rel?.no ?? null, at, homes: impact }, null, 1);
    // rewrite only when the homes changed, so SpaceCraft sees a new report only when there is news
    if (before.replace(/"at": "[^"]*"/, '') !== next.replace(/"at": "[^"]*"/, '')) fs.writeFileSync(file, next);
    const mf = path.join(DATA_DIR, 'hl_catalogue_release.json');
    if (fs.existsSync(mf)) {
      try { const m = JSON.parse(fs.readFileSync(mf, 'utf8')); if (m.homes_to_act_on !== impact.length) { m.homes_to_act_on = impact.length; fs.writeFileSync(mf, JSON.stringify(m, null, 1)); } } catch { /* leave it */ }
    }
  }
  const ledger = (opts.ledger ?? DEFAULT_LEDGER).replace(/\/$/, '');
  const roster = ledger && ledger !== 'off' ? { ledger, ...(await syncRoster(ledger, impact, rel?.no ?? null)) } : null;
  Object.assign(last, { at, homes: impact.length, roster });
  return { release: rel?.no ?? null, at, homes: impact, roster };
}

export const impactStatus = () => ({ ...last });
