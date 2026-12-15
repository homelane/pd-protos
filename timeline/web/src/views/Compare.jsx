import { useState } from 'react';
import { api, useAsync, href, fmtDay, inrShort, plural, titleCase } from '../lib.js';
import { Loading, ErrorBox, Tier, Icon, TIER_TEXT } from '../ui.jsx';
import { useApp } from '../context.js';

export default function Compare({ customerId, query }) {
  const { asOf } = useApp();
  const ids = (query.q || '').split(',').filter(Boolean);
  const [moveIn, setMoveIn] = useState(query.moveIn || '');
  const res = useAsync(() => api.compare({ quoteUuids: ids, moveIn: moveIn || null, asOf }), [ids.join(','), moveIn, asOf]);
  const data = res.data;

  if (res.loading && !data) return <main className="page"><Loading lines={6} /></main>;
  if (res.error && !data) {
    return (
      <main className="page">
        <div className="crumbs"><span><a href="#/">Customers</a></span><span><a href={href(`/customer/${customerId}`)}>{customerId}</a></span><span>Compare</span></div>
        <ErrorBox error={res.error} />
      </main>
    );
  }
  const opts = data.options;
  // Only call one option the soonest if it is strictly earlier than every other.
  const soonest = opts.reduce((a, b) => (b.earliestMoveIn < a.earliestMoveIn ? b : a));
  const best = opts.filter((o) => o.earliestMoveIn === soonest.earliestMoveIn).length === 1 ? soonest : null;
  const cols = `200px repeat(${opts.length}, minmax(0, 1fr))`;
  const date = (o, k, which = 'latest') => {
    const v = o.dates[k];
    if (!v) return <span className="muted">Not in scope</span>;
    if (v.done) return <span className="muted">Done</span>;
    return <b className="num" style={o.feasible === false && which === 'latest' ? { color: 'var(--crimson)' } : undefined}>{fmtDay(v[which])}</b>;
  };
  const Row = ({ k, children, h, mark }) => (
    <>
      <div className={`c k${h ? ' h' : ''}`}>{k}</div>
      {opts.map((o, i) => <div key={o.quote.quoteUuid} className={`c${h ? ' h' : ''}${mark && o === best ? ' best' : ''}`}>{children(o, i)}</div>)}
    </>
  );

  return (
    <main className="page wide">
      <div className="crumbs"><span><a href="#/">Customers</a></span><span><a href={href(`/customer/${customerId}`, { moveIn })}>{titleCase(opts[0].quote && data.customer?.name) || customerId}</a></span><span>Compare options</span></div>
      <div className="row between top wrap" style={{ marginBottom: 20 }}>
        <div>
          <h1>Compare options against the move-in date</h1>
          <p className="small muted" style={{ marginTop: 4 }}>Same customer, same move-in date, same assumptions. Only the quote changes. Open until All-Set-Go.</p>
        </div>
        <div className="field">
          <label htmlFor="cmi">Move-in date</label>
          <input id="cmi" type="date" value={moveIn} onChange={(e) => setMoveIn(e.target.value)} />
        </div>
      </div>
      <ErrorBox error={res.error} />

      <div className={`cmp${res.loading ? ' loading-frame' : ''}`} style={{ gridTemplateColumns: cols }}>
        <Row k="Option" h>{(o) => o.quote.versionLabel}</Row>
        <Row k="Quote value">{(o) => <span className="num">{inrShort(o.quote.finalQuoteValue)} · {o.quote.rooms} rooms</span>}</Row>
        <Row k="Quote's tier (T&C)">{(o) => <span className="row" style={{ gap: 8 }}><Tier tier={o.tier} /><span className="small">{TIER_TEXT[o.tier]}</span></span>}</Row>
        <Row k="Programme">{(o) => (
          <span className="small">
            <b className="num" style={o.programme.exception ? { color: 'var(--crimson)' } : undefined}>{o.programme.exception ? `Exception, about ${o.programme.days} days` : `${o.programme.days} days`}</b>
            <span className="muted"> · {o.programme.natural} work + {o.programme.risk} risk, {plural(o.programme.outside, 'outside crew')}</span>
          </span>
        )}</Row>
        <Row k="Verdict">{(o) => <span style={{ fontWeight: 700, color: o.verdict.status === 'at_risk' ? 'var(--crimson)' : 'var(--royal)' }}>{o.verdict.headline}</span>}</Row>
        <Row k="Earliest move-in" mark>{(o) => <span><b className="num">{fmtDay(o.earliestMoveIn)}</b>{o === best && <span className="tiny muted"> · soonest</span>}{!best && <span className="tiny muted"> · same for all</span>}</span>}</Row>
        <Row k="Book by">{(o) => date(o, 'booking')}</Row>
        <Row k="Masking by">{(o) => date(o, 'masking')}</Row>
        <Row k="All-Set-Go by">{(o) => date(o, 'r2p')}</Row>
        <Row k="Material at site (expected)">{(o) => date(o, 'delivery', 'earliest')}</Row>
        <Row k="Installation complete (expected)">{(o) => date(o, 'install_complete', 'earliest')}</Row>
        <Row k="Handover (expected)">{(o) => date(o, 'handover', 'earliest')}</Row>
        <Row k="What sets the tier">{(o) => (
          <div className="stack" style={{ gap: 6 }}>
            {o.drivers.length === 0 && <span className="small muted">Nothing above Type A</span>}
            {o.drivers.slice(0, 4).map((d) => (
              <div key={d.id} className="small row top" style={{ gap: 6 }}>
                <Tier tier={d.tier} />
                <span>{d.label}{d.daysSaved > 0 && <span className="muted">, {plural(d.daysSaved, 'day')}</span>}</span>
              </div>
            ))}
          </div>
        )}</Row>
        <Row k="What would pull it in">{(o) => (
          <div className="stack" style={{ gap: 6 }}>
            {o.groups.length === 0 && <span className="small muted">Already the fastest tier</span>}
            {o.groups.map((g) => <div key={g.id} className="small">{g.label}: <b className="num">{fmtDay(g.earliestMoveIn)}</b> <span className="muted">({g.daysSaved > 0 ? `${g.daysSaved} days sooner` : 'no change'})</span></div>)}
          </div>
        )}</Row>
        <Row k="">{(o) => (
          <div className="row wrap" style={{ gap: 8 }}>
            <a className="btn sm" href={href(`/customer/${customerId}/plan/${o.quote.quoteUuid}`, { moveIn })}>Open plan <Icon name="chev" /></a>
            <a className="btn quiet sm" href={href(`/print/${o.quote.quoteUuid}`, { moveIn })}>Customer timeline</a>
          </div>
        )}</Row>
      </div>
    </main>
  );
}
