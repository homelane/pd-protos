import { buildGeometry } from '@sku/core';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type ModelCheckRow } from '../lib/api';
import { makeColorFor, STATE_LABEL, useMeta } from '../lib/meta';
import { snapshot } from '../three/snapshot';

/**
 * Every live library module drawn as it is built now, with what the construction rules find on it: where
 * the handles land, a drawer behind every drawer face, a closed top unless a counter top goes over it,
 * fronts inside their unit. Category reads the pictures; the rules read the geometry.
 */
export function ModelCheck({ q }: { q: string }) {
  const meta = useMeta();
  const [rows, setRows] = useState<ModelCheckRow[] | null>(null);
  const [pics, setPics] = useState<Record<string, string>>({});
  const [only, setOnly] = useState<'all' | 'problems'>('all');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { api.modelCheck().then(setRows).catch((e) => setError(e.message)); }, []);
  // draw the models one at a time, so the page stays responsive while they come in
  useEffect(() => {
    if (!rows) return;
    let stop = false, i = 0;
    const next = () => {
      if (stop || i >= rows.length) return;
      const r = rows[i++];
      try {
        const ir = buildGeometry(r.build as Parameters<typeof buildGeometry>[0]);
        if (ir) { const url = snapshot(ir, makeColorFor(meta, r.build.shades)); setPics((p) => ({ ...p, [r.sku_id]: url })); }
      } catch { /* a model that fails to build shows no picture; its findings still list */ }
      setTimeout(next, 0);
    };
    next();
    return () => { stop = true; };
  }, [rows, meta]);

  const errorsOf = (r: ModelCheckRow) => r.findings.filter((f) => f.level === 'error');
  const shown = useMemo(() => (rows ?? [])
    .filter((r) => !q || `${r.code} ${r.name} ${r.module_class ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .filter((r) => only === 'all' || r.findings.length > 0), [rows, q, only]);
  const bad = (rows ?? []).filter((r) => errorsOf(r).length).length, warn = (rows ?? []).filter((r) => !errorsOf(r).length && r.findings.length).length;

  if (error) return <div className="card card-pad error-text">{error}</div>;
  if (!rows) return <div className="grid">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 300 }} />)}</div>;
  return (
    <>
      <div className="mc-summary">
        <span><b>{rows.length}</b> live models checked</span>
        <span className={bad ? 'mc-bad' : ''}><b>{bad}</b> break a construction rule</span>
        <span><b>{warn}</b> with advice</span>
        <span className="small muted">Built now from each approved definition: handle positions, a drawer behind every drawer face, closed tops, counter tops, fronts inside the unit, plus the kitchen rules.</span>
        <span className="spacer" style={{ flex: 1 }} />
        <div className="seg" role="group" aria-label="Show">
          <button className={`chip ${only === 'all' ? 'on' : ''}`} onClick={() => setOnly('all')}>All</button>
          <button className={`chip ${only === 'problems' ? 'on' : ''}`} onClick={() => setOnly('problems')}>With findings</button>
        </div>
      </div>
      {shown.length === 0 ? <div className="card empty"><h2>Nothing to show</h2><p>Every live model passes.</p></div> : (
        <div className="grid mc-grid">
          {shown.map((r) => {
            const errs = errorsOf(r), rest = r.findings.filter((f) => f.level !== 'error');
            return (
              <Link key={r.sku_id} to={`/sku/${r.sku_id}`} className={`card sku-card mc-card ${errs.length ? 'mc-card-bad' : rest.length ? 'mc-card-warn' : 'mc-card-ok'}`}>
                <div className="mc-pic">{pics[r.sku_id] ? <img src={pics[r.sku_id]} alt={`${r.code} model`} /> : <span className="small muted">Drawing…</span>}</div>
                <div className="sku-body">
                  <span className="code">{r.code}</span>
                  <span className="name">{r.name}</span>
                  <span className="small muted">{r.module_class}{r.size ? ` · ${r.size.join(' x ')} mm` : ''}</span>
                  {r.counter_top && <span className="small">Under {r.counter_top}</span>}
                  <div className="meta">
                    <span className="badge state-published">Live v{r.version_no}</span>
                    {r.latest_state !== 'published' && <span className={`badge state-${r.latest_state}`}>Newer version: {STATE_LABEL[r.latest_state as keyof typeof STATE_LABEL] ?? r.latest_state}</span>}
                    {!r.findings.length && <span className="badge mc-pass">Passes</span>}
                  </div>
                  {r.findings.length > 0 && (
                    <ul className="mc-findings">
                      {[...errs, ...rest].slice(0, 4).map((f, i) => <li key={i} className={f.level === 'error' ? 'error-text' : 'warn-text'}><b>{f.rule}:</b> {f.message}</li>)}
                      {r.findings.length > 4 && <li className="small muted">and {r.findings.length - 4} more in the SKU's checks</li>}
                    </ul>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
