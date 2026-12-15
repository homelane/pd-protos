import { useState, useEffect } from 'react';
import { api, useAsync, useAction, href, fmtDay, inrShort, plural, titleCase } from '../lib.js';
import { Loading, ErrorBox, Pill, Tier, Icon } from '../ui.jsx';
import { useApp } from '../context.js';
import Gantt from '../components/Gantt.jsx';
import ScopeReview from '../components/ScopeReview.jsx';
import Verdict from './plan/Verdict.jsx';
import Milestones from './plan/Milestones.jsx';
import Drivers from './plan/Drivers.jsx';
import Programme from './plan/Programme.jsx';
import Payments from './plan/Payments.jsx';
import Todos from './plan/Todos.jsx';
import { CustomerTimeline } from './CustomerPrint.jsx';

const TABS = {
  designer: ['milestones', 'programme', 'drivers', 'scope', 'payments', 'todos', 'gantt'],
  planner: ['gantt', 'milestones', 'programme', 'payments', 'todos', 'scope', 'drivers'],
};
const TAB_LABEL = { milestones: 'Dates to hit', programme: 'Programme', drivers: 'What sets the date', scope: 'Scope review', payments: 'Payments', todos: 'Customer to-dos', gantt: 'Gantt' };

export default function PlanView({ customerId, quoteUuid, query }) {
  const { role, asOf } = useApp();
  const [moveIn, setMoveIn] = useState(query.moveIn || '');
  const [overrides, setOverrides] = useState({ items: {}, toggles: {} });
  const [savedMeta, setSavedMeta] = useState(null);
  const [tab, setTab] = useState(null);
  const [saving, runSave] = useAction();
  const [pub, runPublish] = useAction();

  // A saved plan brings its own overrides and move-in date.
  useEffect(() => {
    if (!query.saved) return;
    api.savedPlan(query.saved).then((p) => {
      setSavedMeta(p);
      setOverrides({ items: p.overrides?.items ?? {}, toggles: p.overrides?.toggles ?? {}, snagOrders: p.overrides?.snagOrders, site: p.overrides?.site });
      if (p.moveIn) setMoveIn(p.moveIn);
    }).catch(() => setSavedMeta(null));
  }, [query.saved]);

  const res = useAsync(() => api.plan({ quoteUuid, moveIn: moveIn || null, asOf, overrides }), [quoteUuid, moveIn, asOf, JSON.stringify(overrides)]);
  const data = res.data;
  useEffect(() => { if (!moveIn && data?.customer?.moveInDate) setMoveIn(data.customer.moveInDate); }, [data?.customer?.moveInDate]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the move-in date in the URL (without a reload) so the page can be shared or refreshed.
  useEffect(() => { if (query.moveIn && query.moveIn !== moveIn) setMoveIn(query.moveIn); }, [query.moveIn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!moveIn) return;
    const next = href(`/customer/${customerId}/plan/${quoteUuid}`, { ...query, moveIn });
    if (window.location.hash !== next) window.history.replaceState(null, '', next);
  }, [moveIn]); // eslint-disable-line react-hooks/exhaustive-deps

  // Site facts and what-ifs ride along in the overrides, so a saved plan keeps them.
  const setSite = (patch) => setOverrides((o) => {
    const site = { ...(o.site || {}), ...patch };
    if (!site.possession) delete site.possession;
    if (site.measurementAllowed !== false) delete site.measurementAllowed;
    const next = { ...o, site };
    if (!Object.keys(site).length) delete next.site;
    return next;
  });
  const setSnag = (on) => setOverrides((o) => { const next = { ...o, snagOrders: on }; if (!on) delete next.snagOrders; return next; });
  const whatIfs = (overrides.site?.possession ? 1 : 0) + (overrides.site?.measurementAllowed === false ? 1 : 0) + (overrides.snagOrders ? 1 : 0);

  const tabs = TABS[role] ?? TABS.designer;
  const current = tab && tabs.includes(tab) ? tab : tabs[0];

  // Timeline owns the plan: publishing makes this plan the plan of record on Homebook for a booked home.
  const publish = () => runPublish(async () => {
    const r = await api.publish({ quoteUuid, moveIn: moveIn || null, overrides });
    return `Published to Homebook: ${r.tasks} tasks, handover ${fmtDay(r.handover)}`;
  });

  const save = () => runSave(async () => {
    const p = await api.savePlan({ id: savedMeta?.id, quoteUuid, moveIn: moveIn || null, overrides });
    setSavedMeta(p);
    return `Saved as "${p.name}"`;
  });

  if (res.loading && !data) return <main className="page"><Loading lines={5} /></main>;
  if (res.error && !data) return <main className="page"><ErrorBox error={res.error} /></main>;
  const { plan, quote, customer } = data;
  const reviewCount = plan.classification.counts.needsReview;
  // A booked home's move-in date is agreed with the customer and lives in Homebook: other dates here are what-ifs.
  const agreed = customer?.actuals?.booking ? customer?.moveInDate || null : null;
  const offAgreed = !!agreed && moveIn !== agreed;

  return (
    <main className="page wide">
      <div className="crumbs no-print">
        <span><a href="#/">Customers</a></span>
        <span><a href={href(`/customer/${customerId}`, { moveIn })}>{titleCase(quote.customerName) || customerId}</a></span>
        <span>{quote.versionLabel || 'Quote'}</span>
      </div>

      <div className="row between top wrap" style={{ marginBottom: 20 }}>
        <div className="stack" style={{ gap: 4 }}>
          <h1>{quote.versionLabel || 'Quote'}</h1>
          <div className="small muted num">
            {titleCase(quote.customerName)} · Customer ID {quote.customerId} · {quote.property?.name}, {quote.property?.config} · {inrShort(quote.summary?.finalQuoteValue)}
          </div>
          <div className="row wrap" style={{ gap: 8, marginTop: 6 }}>
            <Tier tier={plan.tier} long />
            <Pill kind={plan.programme.exception ? 'risk' : 'royal'} title="Days from All-Set-Go to handover this work mix needs: 45, 55 or 75, worked out from the trades, crews and custom work. Not from the price.">
              {plan.programme.exception ? `Exception: about ${plan.programme.days} days` : `${plan.programme.days}-day programme`}
            </Pill>
            {['at_risk', 'will_miss'].includes(plan.programme.contract.status) && <Pill kind="warn" title="The quote's own guarantee is shorter than what this work mix is expected to need">Quote's promise at risk</Pill>}
            {customer && <Pill kind="royal">{customer.stageLabel}</Pill>}
            {!quote.checks.allRoomsReconcile && <Pill kind="warn" title="Some rooms' line items don't add up to the printed room total">Check the parsed scope</Pill>}
            {reviewCount > 0 && <button type="button" className="pill warn" style={{ cursor: 'pointer' }} onClick={() => setTab('scope')}>{plural(reviewCount, 'line')} to review</button>}
            {savedMeta && <Pill>Saved plan</Pill>}
          </div>
        </div>
        <div className="row wrap" style={{ alignItems: 'flex-end', gap: 12 }}>
          <div className="field">
            <label htmlFor="mi">Move-in date</label>
            <input id="mi" type="date" value={moveIn} onChange={(e) => setMoveIn(e.target.value)} />
            {agreed && (moveIn === agreed
              ? <small className="muted">Agreed with the customer at booking (Homebook)</small>
              : <small className="muted">What-if. Agreed: {agreed} <button type="button" className="btn sm" onClick={() => setMoveIn(agreed)}>Use it</button></small>)}
          </div>
          <button type="button" className="btn" onClick={save} disabled={saving.busy}><Icon name="save" />{savedMeta ? 'Update saved plan' : 'Save plan'}</button>
          {customer?.roster && <button type="button" className="btn" onClick={publish} disabled={pub.busy || !customer.actuals?.booking || offAgreed} title={!customer.actuals?.booking ? 'Book first: the plan becomes the plan of record at booking' : offAgreed ? `The plan of record is built on the agreed move-in date (${agreed}). Move it in Homebook first.` : 'Make this the plan of record on Homebook'}>{pub.busy ? 'Publishing…' : 'Publish to Homebook'}</button>}
          <a className="btn primary" href={href(`/print/${quoteUuid}`, { moveIn, saved: savedMeta?.id })}><Icon name="print" />Customer timeline</a>
        </div>
      </div>
      {saving.msg && <div className="note" style={{ marginBottom: 16 }}>{saving.msg}. Find it under <a href="#/plans">Saved plans</a>.</div>}
      {pub.msg && <div className="note" style={{ marginBottom: 16 }}>{pub.msg}.</div>}
      {plan?.rosterContext?.applied?.length > 0 && <div className="note" style={{ marginBottom: 16 }}>Homebook context v{plan.rosterContext.version} adds float where its homes kept slipping: {plan.rosterContext.applied.map((x) => `${x.days} ${x.days === 1 ? 'day' : 'days'} before ${x.task.replace(/_/g, ' ')}`).join('; ')}.</div>}
      <ErrorBox error={saving.error || pub.error || res.error} />

      <details className="whatif no-print">
        <summary>Site facts and what-ifs{whatIfs ? ` (${whatIfs} set)` : ''}</summary>
        <div className="grid three">
          <div className="field">
            <label htmlFor="poss">Keys in hand from</label>
            <input id="poss" type="date" value={overrides.site?.possession || ''} onChange={(e) => setSite({ possession: e.target.value })} />
            <span className="help">Nothing that needs the home is planned before this date.</span>
          </div>
          <label className="toggle-row">
            <input type="checkbox" checked={overrides.site?.measurementAllowed === false} onChange={(e) => setSite({ measurementAllowed: !e.target.checked })} />
            <span><span className="small"><b>We may not measure before the keys</b></span><br /><span className="tiny muted">Measurement then waits for the date on the left.</span></span>
          </label>
          <label className="toggle-row">
            <input type="checkbox" checked={Boolean(overrides.snagOrders)} onChange={(e) => setSnag(e.target.checked)} />
            <span><span className="small"><b>QC finds a part that must be re-ordered</b></span><br /><span className="tiny muted">A snag order: re-made, shipped and fitted before handover. The programme already holds back an allowance for one.</span></span>
          </label>
        </div>
      </details>

      <div className={res.loading ? 'loading-frame' : ''}>
        <Verdict plan={plan} moveIn={moveIn} onUseEarliest={() => setMoveIn(plan.earliestMoveIn)} />

        {role === 'customer' ? (
          <div style={{ marginTop: 24 }}>
            <div className="note" style={{ marginBottom: 16 }}>This is what the customer sees. <a href={href(`/print/${quoteUuid}`, { moveIn, saved: savedMeta?.id })}>Open the printable page</a> to print it or save it as PDF.</div>
            <div className="print-page"><CustomerTimeline plan={plan} quote={quote} moveIn={moveIn} /></div>
          </div>
        ) : (
          <div style={{ marginTop: 24 }}>
            <div className="tabs" role="tablist">
              {tabs.map((t) => (
                <button key={t} role="tab" type="button" aria-selected={current === t} onClick={() => setTab(t)}>
                  {TAB_LABEL[t]}
                  {t === 'scope' && <span className="count">{plan.classification.counts.lines}</span>}
                  {t === 'todos' && <span className="count">{plan.todos.length}</span>}
                </button>
              ))}
            </div>
            {current === 'milestones' && <Milestones plan={plan} role={role} />}
            {current === 'programme' && <Programme plan={plan} moveIn={moveIn} />}
            {current === 'drivers' && <Drivers plan={plan} />}
            {current === 'scope' && <ScopeReview plan={plan} quote={quote} overrides={overrides} setOverrides={setOverrides} />}
            {current === 'payments' && <Payments plan={plan} />}
            {current === 'todos' && <Todos plan={plan} />}
            {current === 'gantt' && <div className="card"><Gantt plan={plan} moveIn={moveIn} /></div>}
          </div>
        )}
      </div>
    </main>
  );
}
