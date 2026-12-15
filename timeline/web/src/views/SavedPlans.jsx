import { useState } from 'react';
import { api, useAsync, href, fmtDay, fmtDayYear, plural } from '../lib.js';
import { Loading, ErrorBox, Tier, Icon } from '../ui.jsx';

export default function SavedPlans() {
  const [tick, setTick] = useState(0);
  const list = useAsync(() => api.plans(), [tick]);
  const [busy, setBusy] = useState(null);
  const [changes, setChanges] = useState({});
  const [error, setError] = useState(null);

  const rerun = async (p) => {
    setBusy(p.id); setError(null);
    try {
      const r = await api.rerunPlan(p.id);
      const before = r.previousRun?.earliestMoveIn;
      const after = r.plan.earliestMoveIn;
      setChanges((c) => ({ ...c, [p.id]: before && after && before !== after ? `Earliest move-in moved from ${fmtDay(before)} to ${fmtDay(after)}` : 'No change to the earliest move-in' }));
      setTick((t) => t + 1);
    } catch (e) { setError(e); }
    setBusy(null);
  };
  const remove = async (p) => {
    if (!window.confirm(`Delete the saved plan "${p.name}"? This cannot be undone.`)) return;
    try { await api.deletePlan(p.id); setTick((t) => t + 1); } catch (e) { setError(e); }
  };

  return (
    <main className="page">
      <h1 style={{ marginBottom: 6 }}>Saved plans</h1>
      <p className="small muted" style={{ marginBottom: 20 }}>A saved plan keeps the quote, the move-in date and your scope changes. Re-run it to plan again from today, with the latest actual dates and assumptions.</p>
      <ErrorBox error={error || list.error} />
      {list.loading && !list.data && <Loading lines={3} />}
      {list.data?.plans.length === 0 && <div className="card empty">No saved plans yet. Open a customer's quote and choose <b>Save plan</b>.</div>}
      {list.data?.plans.length > 0 && (
        <div className="card flush" style={{ overflow: 'hidden' }}>
          <table className="zebra">
            <thead><tr><th>Plan</th><th>Move-in</th><th>Last run</th><th>Result</th><th /></tr></thead>
            <tbody>
              {list.data.plans.map((p) => (
                <tr key={p.id}>
                  <td>
                    <a href={href(`/customer/${p.customerId}/plan/${p.quoteUuid}`, { moveIn: p.moveIn, saved: p.id })}><b>{p.name}</b></a>
                    <div className="tiny muted num">Customer ID {p.customerId}{Object.keys(p.overrides?.items || {}).length ? ` · ${plural(Object.keys(p.overrides.items).length, 'scope change')}` : ''}</div>
                  </td>
                  <td className="num nowrap">{fmtDayYear(p.moveIn)}</td>
                  <td className="num nowrap">{fmtDay(p.lastRun?.today)}<div className="tiny muted">saved {fmtDay(p.updatedAt)}</div></td>
                  <td>
                    <div className="row" style={{ gap: 8 }}>{p.lastRun && <Tier tier={p.lastRun.tier} />}<span className="small" style={{ color: p.lastRun?.verdict?.status === 'at_risk' ? 'var(--crimson)' : 'var(--royal)', fontWeight: 700 }}>{p.lastRun?.verdict?.headline}</span></div>
                    {changes[p.id] && <div className="tiny muted" style={{ marginTop: 4 }}>{changes[p.id]}</div>}
                  </td>
                  <td className="r nowrap">
                    <button type="button" className="btn sm" onClick={() => rerun(p)} disabled={busy === p.id}><Icon name="refresh" />{busy === p.id ? 'Running' : 'Re-run'}</button>{' '}
                    <button type="button" className="btn quiet sm" onClick={() => remove(p)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
