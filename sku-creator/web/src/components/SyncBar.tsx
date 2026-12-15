import { useEffect, useState } from 'react';
import { useApp } from '../app';
import { api, type ReleaseRecord, type SyncStatus } from '../lib/api';
import { fmtDate } from '../lib/meta';

/** The live catalogue's push to SpaceCraft: the release it has, whether it is up to date, Sync now. `compact`: one small
 *  pill for a page header, the detail in its tooltip. */
export function SyncBar({ compact = false }: { compact?: boolean } = {}) {
  const { notify } = useApp();
  const [s, setS] = useState<SyncStatus | null>(null);
  const [may, setMay] = useState<{ allowed: boolean; why: string | null } | null>(null);
  const [list, setList] = useState<ReleaseRecord[] | null>(null);   // the releases, when shown (hooks before any early return)
  const load = () => api.catalogueSync().then(setS).catch(() => setS(null));
  useEffect(() => { void load(); api.mayRelease().then(setMay).catch(() => setMay(null)); }, []);
  useEffect(() => { const t = setInterval(load, s?.running ? 3000 : 30000); return () => clearInterval(t); }, [s?.running]);
  if (!s) return null;
  const r = s.last_release;
  // every release says why it goes out (its change record); a rollback sends an earlier release's versions again
  const syncNow = async (rollbackTo?: number) => {
    const reason = window.prompt(rollbackTo ? `Roll back to release ${rollbackTo}: why?` : 'What goes out in this release, and why?');
    if (!reason?.trim()) return;
    try { const x = await api.syncNow(reason.trim(), rollbackTo); if (!x.started) notify(x.reason ?? 'Not started', 'error'); await load(); }
    catch (e) { notify((e as Error).message, 'error'); }
  };
  if (compact) {
    const state = s.running ? 'Releasing' : s.up_to_date ? 'Up to date' : 'Changes waiting';
    const tip = `SpaceCraft has release ${r ? `${r.no ?? r.id}, ${fmtDate(r.at)}, ${r.count} SKUs` : 'none yet'}. Releases are cyclical: released when the team is ready to go live${may && !may.allowed ? ` (${may.why})` : ''}.${s.last_error ? ` Last error: ${s.last_error}` : ''}`;
    return (
      <span className={`sync-pill ${s.running ? 'running' : s.up_to_date ? 'ok' : 'pending'}`} role="status" title={tip}>
        <span className="sync-dot" aria-hidden="true" />SpaceCraft {r ? `r${r.no ?? r.id}` : ''} · {state}
        {!s.up_to_date && !s.running && may?.allowed && <button className="link-btn small" onClick={() => void syncNow()}>Release</button>}
      </span>
    );
  }
  return (
    <div className={`sync-bar ${s.running ? 'running' : s.up_to_date ? 'ok' : 'pending'}`} role="status">
      <span><b>SpaceCraft</b>{r ? <> has release <b>{r.no ?? r.id}</b> · {fmtDate(r.at)} · {r.count} SKUs{r.retired ? ` · ${r.retired} discontinued` : ''}</> : ' has no release yet'}</span>
      <span className="sync-state">
        {s.running ? 'Releasing the live catalogue to SpaceCraft…'
          : s.up_to_date ? 'Up to date'
          : 'Changes waiting for the next release'}
      </span>
      {s.last_error && <span className="error-text small">{s.last_error}</span>}
      <span className="small muted">Releases are cyclical: released when the team is ready to go live, on the approval path.</span>
      <button className="btn small" disabled={s.running || !may?.allowed} title={may?.allowed ? 'Release the live catalogue to SpaceCraft now' : may?.why ?? ''} onClick={() => void syncNow()}>{s.running ? 'Releasing…' : 'Release'}</button>
      <button className="link-btn small" onClick={() => (list ? setList(null) : void api.releases().then(setList))}>{list ? 'Hide releases' : 'Releases'}</button>
      {list && (
        <table className="tbl small" style={{ flexBasis: '100%' }}>
          <thead><tr><th>Release</th><th>When, by</th><th>Why</th><th className="num">Added</th><th className="num">Changed</th><th className="num">Removed</th><th className="num">SKUs</th><th /></tr></thead>
          <tbody>{list.map((x) => (
            <tr key={x.id}>
              <td><b>{x.no}</b>{x.rollback_of ? <span className="muted"> rolls back to {x.rollback_of}</span> : null}</td>
              <td>{fmtDate(x.created_at)}, {x.created_by}</td>
              <td>{x.reason ?? <span className="muted">not recorded</span>}</td>
              <td className="num">{x.changes.added.length || ''}</td><td className="num">{x.changes.changed.length || ''}</td><td className="num">{x.changes.removed.length || ''}</td><td className="num">{x.count}</td>
              <td>{x.id !== list[0].id && may?.allowed && !s.running && <button className="link-btn small" title={`Send release ${x.no}'s SKUs at the versions it sent, as a new release (a version failing a must-have today stays at today's)`} onClick={() => void syncNow(x.no)}>Roll back to it</button>}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </div>
  );
}
