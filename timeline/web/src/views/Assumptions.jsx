import { useEffect, useState } from 'react';
import { api, inr, useAction } from '../lib.js';
import { Loading, ErrorBox, Source } from '../ui.jsx';

const UNIT = { cal: 'days', site: 'site days', '₹': '', '%': '%' };

export default function Assumptions() {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState({});
  const [state, run] = useAction();
  const [filter, setFilter] = useState('all');

  useEffect(() => { run(async () => { setData(await api.assumptions()); }); }, [run]);
  if (!data) return <main className="page">{state.error ? <ErrorBox error={state.error} /> : <Loading lines={6} />}</main>;

  const values = data.values;
  const dirty = Object.keys(draft).filter((k) => draft[k] !== values[k].value);
  const save = () => run(async () => {
    const next = await api.saveAssumptions(Object.fromEntries(dirty.map((k) => [k, draft[k]])));
    setData(next); setDraft({});
    return `Saved ${dirty.length} change${dirty.length === 1 ? '' : 's'}. Every plan now uses them.`;
  });
  const reset = () => run(async () => {
    setData(await api.resetAssumptions()); setDraft({});
    return 'Back to the defaults.';
  });
  const counts = Object.values(values).reduce((m, v) => ({ ...m, [v.source]: (m[v.source] || 0) + 1 }), {});

  return (
    <main className="page">
      <div className="row between top wrap" style={{ marginBottom: 20 }}>
        <div style={{ maxWidth: 760 }}>
          <h1>Assumptions</h1>
          <p className="small muted" style={{ marginTop: 6 }}>
            Every duration the planner uses, with where it comes from. The catalogue has no lead times for finishes or materials, so anything marked <Source source="assumed" /> is a starting point for ops to correct. Changes apply to every plan on this machine.
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn quiet" onClick={reset} disabled={state.busy}>Reset to defaults</button>
          <button type="button" className="btn primary" onClick={save} disabled={state.busy || dirty.length === 0}>Save {dirty.length || ''} change{dirty.length === 1 ? '' : 's'}</button>
        </div>
      </div>
      {state.msg && <div className="note" style={{ marginBottom: 16 }}>{state.msg}</div>}
      <ErrorBox error={state.error} />

      <div className="seg" role="group" aria-label="Show" style={{ marginBottom: 16 }}>
        {[['all', `All (${Object.keys(values).length})`], ['tc', `Quote T&C (${counts.tc || 0})`], ['oms', `OMS template (${counts.oms || 0})`], ['sop', `Homevista SOP (${counts.sop || 0})`], ['assumed', `Assumed (${counts.assumed || 0})`]].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
        ))}
      </div>

      {data.groups.map((g) => {
        const rows = Object.entries(values).filter(([, v]) => v.group === g.id && (filter === 'all' || v.source === filter));
        if (!rows.length) return null;
        return (
          <section key={g.id} className="card flush" style={{ marginBottom: 20, overflow: 'hidden' }}>
            <h3 style={{ padding: '16px 20px 8px' }}>{g.label}</h3>
            <table>
              <tbody>
                {rows.map(([k, v]) => {
                  const val = k in draft ? draft[k] : v.value;
                  const changed = k in draft && draft[k] !== v.value;
                  return (
                    <tr key={k}>
                      <td style={{ width: '48%' }}>
                        <label htmlFor={`a-${k}`}><b>{v.label}</b></label>
                        {v.note && <div className="tiny muted">{v.note}</div>}
                      </td>
                      <td style={{ width: 120 }}><Source source={v.source} /></td>
                      <td>
                        <div className="row" style={{ gap: 8 }}>
                          {v.options ? (
                            <select id={`a-${k}`} value={val} onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}>
                              {v.options.map((o) => <option key={o} value={o}>{o}</option>)}
                            </select>
                          ) : (
                            <input id={`a-${k}`} type="number" min="0" step={k === 'installPerRoom' ? 0.1 : v.defaultValue % 1 !== 0 ? 0.5 : 1} value={val}
                              style={v.unit === '₹' ? { width: 140 } : undefined}
                              onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value === '' ? '' : Number(e.target.value) }))} />
                          )}
                          <span className="small muted">{v.unit === '₹' ? inr(val) : UNIT[v.unit] ?? ''}</span>
                          {(v.edited || changed) && <span className="tiny muted">default {v.unit === '₹' ? inr(v.defaultValue) : v.defaultValue}</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
    </main>
  );
}
