import { useState, useEffect } from 'react';
import { api, useAsync, href, go, fmtDay, fmtDayYear, inrShort, titleCase } from '../lib.js';
import { Loading, ErrorBox, Pill, Tier, Icon } from '../ui.jsx';
import { useApp } from '../context.js';

export default function Customer({ customerId, query }) {
  const { asOf } = useApp();
  const cust = useAsync(() => api.customer(customerId), [customerId]);
  const c = cust.data;
  const [moveIn, setMoveIn] = useState(query.moveIn || '');
  useEffect(() => { if (!moveIn && c?.moveInDate) setMoveIn(c.moveInDate); }, [c]); // eslint-disable-line react-hooks/exhaustive-deps

  const quotes = c?.quotes ?? [];
  const plans = useAsync(
    () => (quotes.length ? Promise.all(quotes.map((q) => api.plan({ quoteUuid: q.quoteUuid, moveIn: moveIn || null, asOf }))) : Promise.resolve([])),
    [c?.customerId, quotes.length, moveIn, asOf],
  );
  const [picked, setPicked] = useState([]);
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= 3 ? p : [...p, id]));

  if (cust.loading && !c) return <main className="page"><Loading /></main>;
  if (cust.error) return <main className="page"><ErrorBox error={cust.error} /></main>;
  const done = Object.entries(c.actuals || {}).sort((a, b) => a[1].localeCompare(b[1]));

  return (
    <main className="page">
      <div className="crumbs"><span><a href="#/">Customers</a></span><span>{titleCase(c.name) || c.customerId}</span></div>
      <div className="row between top wrap" style={{ marginBottom: 24 }}>
        <div className="stack" style={{ gap: 4 }}>
          <h1>{titleCase(c.name) || 'Customer'}</h1>
          <div className="small muted num">Customer ID {c.customerId} · {c.property?.name} · {c.property?.config} · {c.property?.city}</div>
          <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
            <Pill kind="royal">{c.stageLabel}</Pill>
            {done.length > 0 && <span className="small muted">{done.length} steps done, last on {fmtDay(done[done.length - 1][1])}</span>}
          </div>
        </div>
        <div className="card" style={{ padding: 16, minWidth: 300 }}>
          <div className="field">
            <label htmlFor="movein">Move-in date</label>
            <input id="movein" type="date" value={moveIn} onChange={(e) => setMoveIn(e.target.value)} />
            <span className="help">{c.moveInDate ? `On file: ${fmtDayYear(c.moveInDate)}${c.moveInReason ? `, ${c.moveInReason.toLowerCase()}` : ''}` : 'The day the family wants to move in'}</span>
          </div>
        </div>
      </div>

      <section className="card flush">
        <div className="row between wrap" style={{ padding: '18px 24px' }}>
          <div>
            <h2>Quote versions</h2>
            <p className="small muted">
              {c.comparisonOpen
                ? 'Open one for its plan, or tick two or three to compare them against the move-in date.'
                : 'All-Set-Go is done, so the plan follows the booked quote. Comparison closes at R2P.'}
            </p>
          </div>
          {c.comparisonOpen && quotes.length > 1 && (
            <button type="button" className="btn" disabled={picked.length < 2}
              onClick={() => go(`/customer/${c.customerId}/compare`, { q: picked.join(','), moveIn })}>
              Compare {picked.length >= 2 ? picked.length : ''} selected
            </button>
          )}
        </div>
        {plans.error && <div style={{ padding: '0 24px 16px' }}><ErrorBox error={plans.error} /></div>}
        {quotes.map((q, i) => {
          const p = plans.data?.[i]?.plan;
          const locked = !c.comparisonOpen && !q.booked;
          const bookBy = p?.milestones.find((m) => m.id === 'booking');
          return (
            <div key={q.quoteUuid} className={`version${plans.loading ? ' loading-frame' : ''}`} style={locked ? { opacity: 0.55 } : undefined}>
              {c.comparisonOpen && quotes.length > 1
                ? <input type="checkbox" aria-label={`Compare ${q.versionLabel}`} checked={picked.includes(q.quoteUuid)} onChange={() => toggle(q.quoteUuid)} />
                : <span style={{ width: 18 }} />}
              <div>
                <div className="row wrap" style={{ gap: 8 }}>
                  <b>{q.versionLabel || 'Quote'}</b>
                  {q.booked && <Pill kind="royal">Booked quote</Pill>}
                  {q.source === 'upload' && <Pill>Uploaded</Pill>}
                </div>
                <div className="small muted num">{inrShort(q.finalQuoteValue)} · {q.rooms} rooms · price version {q.priceVersion} · created {fmtDay(q.createdAt)}</div>
                {p && (
                  <div className="small" style={{ marginTop: 4 }}>
                    <span className="row wrap" style={{ gap: 8, display: 'inline-flex' }}>
                      <Tier tier={p.tier} long />
                      <span className="muted">·</span>
                      {p.verdict.status === 'at_risk'
                        ? <span style={{ color: 'var(--crimson)', fontWeight: 700 }}>{p.verdict.headline}. Earliest {fmtDay(p.earliestMoveIn)}</span>
                        : p.verdict.status === 'on_track'
                          ? <span><b style={{ color: 'var(--royal)' }}>{p.verdict.headline}.</b>{!bookBy?.done && <> Book by <b className="num">{fmtDay(bookBy?.latest)}</b></>}</span>
                          : <span>Earliest move-in <b className="num">{fmtDay(p.earliestMoveIn)}</b></span>}
                    </span>
                  </div>
                )}
              </div>
              <span />
              {locked
                ? <span className="small muted">Not booked</span>
                : <a className="btn sm" href={href(`/customer/${c.customerId}/plan/${q.quoteUuid}`, { moveIn })}>Open plan <Icon name="chev" /></a>}
            </div>
          );
        })}
      </section>
    </main>
  );
}
