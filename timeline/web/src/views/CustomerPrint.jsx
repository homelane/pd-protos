import { useEffect, useState } from 'react';
import { api, useAsync, href, fmtDay, fmtDayYear, fmtLong, inr, plural, joinRooms, titleCase } from '../lib.js';
import { Loading, ErrorBox, Icon } from '../ui.jsx';
import { useApp } from '../context.js';

// Customer-facing steps, in plain words. Internal steps (QC, file review) are left out on purpose.
const STEPS = [
  ['booking', 'Book your order', true],
  ['measurement', 'We measure your home', true],
  ['design_final', 'Final design walkthrough with you', true],
  ['design_payment', 'Second payment', true],
  ['masking', 'We mark the layout on your walls and floor', true],
  ['r2p', 'You sign off the design and the works contract', true],
  ['production_start', 'We start making your furniture', false],
  ['civil', 'Tiling and masonry at your home', false],
  ['electrical', 'Electrical work at your home', false],
  ['false_ceiling', 'False ceiling', false],
  ['site_ready', 'Your home is ready for delivery', true],
  ['balance', 'Final payment', true],
  ['delivery', 'Your furniture arrives', false],
  ['modular_done', 'Your furniture is fitted', false],
  ['countertop', 'Kitchen countertop fitted', false],
  ['custom_install', 'Made-to-order carpentry fitted', false],
  ['custom_site', 'Made-to-order carpentry built at your home', false],
  ['painting', 'Painting', false],
  ['wallpaper', 'Wallpaper', false],
  ['wall_cladding', 'Wall panels and décor', false],
  ['fixtures', 'Lights and fixtures', false],
  ['loose_placement', 'Loose furniture placed', false],
  ['install_complete', 'Everything installed', false],
  ['handover', 'Handover of your home', true],
  ['move_in', 'You move in', true],
];

export function CustomerTimeline({ plan, quote, moveIn }) {
  const t = Object.fromEntries(plan.tasks.map((x) => [x.id, x]));
  const booked = t.booking?.done;
  const byLatest = !booked && plan.feasible && Boolean(moveIn);
  const dateOf = (task) => (task.done ? task.actual : byLatest ? task.latest : task.earliest);
  const name = titleCase(quote.customerName);
  const drivers = (plan.drivers?.each ?? []).filter((d) => d.daysSaved > 0).slice(0, 2);

  let summary;
  if (!moveIn) summary = <>The earliest we can have your home ready for you to move in is <b>{fmtLong(plan.earliestMoveIn)}</b>.</>;
  else if (plan.feasible && !booked) summary = <>To move in on <b>{fmtLong(moveIn)}</b>, we need to book your order by <b>{fmtLong(t.booking.latest)}</b> and have your final design signed off by <b>{fmtLong(t.r2p.latest)}</b>. Here is how the rest follows.</>;
  else if (plan.feasible) summary = <>Your home is on track for your move-in on <b>{fmtLong(moveIn)}</b>. We expect to hand it over on <b>{fmtLong(t.handover.earliest)}</b>.</>;
  else summary = <>The earliest we can have your home ready is <b>{fmtLong(plan.earliestMoveIn)}</b>, {plural(-plan.slackDays, 'day')} after the {fmtLong(moveIn)} you asked for.{drivers.length > 0 && <> {drivers.map((d) => plainDriver(d)).join(' ')}</>} Your designer will talk you through the options.</>;

  // The guarantee is the quote's own, and only where the work is expected to keep it; otherwise these are our plan.
  const k = plan.programme.contract;
  const guarantee = plan.programme.exception || k.status === 'no_guarantee'
    ? 'Parts of your home are made to order, so these dates are an estimate rather than a guarantee.'
    : k.status === 'covered'
      ? `Your order comes with our ${k.days}-day delivery guarantee, counted from the day your design is signed off, the works contract is signed and the production payment is made.`
      : `We plan your home for handover ${plan.programme.days} days after your design is signed off, the works contract is signed and the production payment is made.`;

  return (
    <div>
      <div className="row between top">
        <img src="/HomeLane_Logo_Primary_FullColor.svg" alt="HomeLane" style={{ width: 170, height: 'auto' }} />
        <div className="tiny muted" style={{ textAlign: 'right' }}>Prepared {fmtDayYear(plan.today)}<br />Customer ID {quote.customerId}</div>
      </div>
      <h1 style={{ marginTop: 28 }}>Your home timeline</h1>
      <div className="muted" style={{ marginTop: 4 }}>{name} &amp; family · {quote.property?.name}</div>
      <div className="rule" />
      <p style={{ fontSize: 16 }}>{summary}</p>
      <p className="small muted" style={{ marginTop: 8 }}>{guarantee}</p>

      <h2>How it will go</h2>
      <div className="step tiny muted" style={{ borderBottom: '1px solid var(--royal)', paddingTop: 0 }}>
        <span>{byLatest ? 'By' : 'Expected'}</span><span>What happens</span>
      </div>
      {STEPS.filter(([id]) => t[id]).map(([id, text, you]) => {
        const task = t[id];
        return (
          <div key={id} className={`step${you && !task.done ? ' you' : ''}`}>
            <span className="d">{task.done ? `Done ${fmtDay(task.actual)}` : fmtDay(dateOf(task))}</span>
            <span>{text}{you && !task.done && id !== 'move_in' && id !== 'handover' ? <span className="tiny muted"> · needs you</span> : null}</span>
          </div>
        );
      })}

      <h2>What we need from you</h2>
      {plan.todos.filter((x) => !x.done).map((x, i) => (
        <div key={i} className="step you">
          <span className="d">{fmtDay(byLatest ? x.dueLatest : x.dueEarliest)}</span>
          <span>{x.text}</span>
        </div>
      ))}
      {plan.todos.every((x) => x.done) && <p className="small muted">Nothing right now. We will let you know.</p>}

      <h2>Payments</h2>
      {plan.payments.map((p) => (
        <div key={p.stage} className="step">
          <span className="d">{p.done ? 'Paid' : fmtDay(byLatest ? p.dueLatest : p.dueEarliest)}</span>
          <span>{paymentName(p.stage)}: <b className="num">{inr(p.amount)}</b></span>
        </div>
      ))}

      <div className="foot">
        {byLatest
          ? 'Dates are the latest each step can happen and still keep your move-in date. If a step moves, we will tell you what it changes.'
          : 'Dates are when we expect each step to happen. If a step moves, we will tell you what it changes.'}
        {' '}Work at your home runs Monday to Saturday. Based on your quote{quote.versionLabel ? ` "${quote.versionLabel}"` : ''}, valid till {fmtDayYear(quote.validTill)}.
      </div>
    </div>
  );
}

function plainDriver(d) {
  const what = d.customerText ? d.customerText.charAt(0).toUpperCase() + d.customerText.slice(1) : d.label;
  const where = d.rooms.length ? ` in ${joinRooms(d.rooms, 2)}` : '';
  return d.tier === 'C'
    ? `${what}${where} has no fixed timeline and adds about ${d.daysSaved} days.`
    : `${what}${where} adds about ${d.daysSaved} days.`;
}
const paymentName = (s) => ({ 'Book Order': 'Booking', 'Design Validation': 'Design stage', 'Production Start': 'Before production', 'Delivery of Materials': 'Before delivery' }[s] ?? s);

export default function CustomerPrint({ quoteUuid, query }) {
  const { asOf } = useApp();
  const [overrides, setOverrides] = useState(null);
  useEffect(() => {
    if (!query.saved) { setOverrides({}); return; }
    api.savedPlan(query.saved).then((p) => setOverrides(p.overrides || {})).catch(() => setOverrides({}));
  }, [query.saved]);
  const res = useAsync(() => (overrides ? api.plan({ quoteUuid, moveIn: query.moveIn || null, asOf, overrides }) : new Promise(() => {})), [quoteUuid, query.moveIn, asOf, JSON.stringify(overrides)]);
  const data = res.data;
  return (
    <main className="page">
      <div className="print-toolbar">
        {data && <a className="btn quiet" href={href(`/customer/${data.quote.customerId}/plan/${quoteUuid}`, { moveIn: query.moveIn, saved: query.saved })}>Back to the plan</a>}
        <button type="button" className="btn primary" onClick={() => window.print()} disabled={!data}><Icon name="print" />Print or save as PDF</button>
      </div>
      <ErrorBox error={res.error} />
      {!data ? <Loading lines={6} /> : <article className="print-page"><CustomerTimeline plan={data.plan} quote={data.quote} moveIn={query.moveIn} /></article>}
    </main>
  );
}
