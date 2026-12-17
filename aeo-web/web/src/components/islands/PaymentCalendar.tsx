import { useEffect, useMemo, useState } from 'react';
import { inr } from '../../lib/format';
import { ics, type Durations } from '../../lib/schedule';
import { myPlan, shortDate } from '../../lib/myplan';
import { markSeen, setAnswers, useProfile } from '../../lib/profile';
import { track } from '../../lib/track';
import { PURPOSES, gateStatus, getEstimate, roomsFor, type Estimate } from './api';
import Gate from './Gate';
import QuickDates from './QuickDates';

type Share = { label: string; share: string; starts: string };

// "What do I pay, and when?" The four payments on the customer's own plan:
// shares before the phone step, rupees after it (from their estimate).
export default function PaymentCalendar({ d, shares }: { d: Durations; shares: Share[] }) {
  const p = useProfile();
  const plan = useMemo(() => myPlan(p, d), [p]);
  const [unlocked, setUnlocked] = useState(false);
  const [want, setWant] = useState(false);
  const [est, setEst] = useState<Estimate | null>(null);

  useEffect(() => { gateStatus().then(setUnlocked); }, []);
  useEffect(() => { if (plan) track('widget', { id: 'payments', action: 'dates' }); }, [Boolean(plan)]);

  const a = p?.answers;
  const canPrice = Boolean(a?.bhk && a?.purpose);
  useEffect(() => {
    if (!(unlocked && (want || p?.seen.payments) && canPrice)) return;
    getEstimate({ bhk: a!.bhk!, rooms: a!.rooms ?? roomsFor('home', a!.bhk!), tier: a!.purpose! }).then((r) => {
      if (r === 'locked') setUnlocked(false);
      else if (!('error' in r)) { setEst(r); markSeen('payments'); track('widget', { id: 'payments', action: 'finish' }); }
    });
  }, [unlocked, want, canPrice, a?.bhk, a?.purpose]);

  if (!p) return <div className="tool" id="payments" />;
  if (!plan) {
    return (
      <div className="tool" id="payments">
        <QuickDates lead="Two questions, and we put each payment on a date." />
      </div>
    );
  }

  const m = plan.marks;
  const dates = [m.book, m.designPay, m.signOff, m.dispatch];
  const rows = shares.map((s, i) => ({ ...s, date: dates[i], amount: est?.schedule[i]?.amount }));

  function download() {
    const events = rows.map((r, i) => ({ id: `pay${i + 1}`, date: r.date, label: `${r.label}: pay ${r.share}`, detail: r.starts }));
    const url = URL.createObjectURL(new Blob([ics(events, 'HomeLane')], { type: 'text/calendar' }));
    const el = document.createElement('a');
    el.href = url; el.download = 'HomeLane-payment-dates.ics'; el.click(); URL.revokeObjectURL(url);
  }

  return (
    <div className="tool" id="payments">
      <ol className="pay-cal">
        {rows.map((r) => (
          <li key={r.label}>
            <span className="when">{shortDate(r.date)}</span>
            <span className="what"><b>{r.label}.</b> {r.starts}</span>
            <span className="share">{r.amount ? <><b>{inr(r.amount)}</b><span className="meta"> · {r.share}</span></> : r.share}</span>
          </li>
        ))}
      </ol>
      <p className="meta">Dates follow your plan: {plan.status === 'late' ? `the earliest move-in is ${shortDate(plan.earliestMoveIn)}` : `move in ${shortDate(plan.steps[plan.steps.length - 1].date)}`}. Change them on the planner and these move with it.</p>

      {est ? (
        <p className="meta">Amounts are for the made-to-measure units in your estimate ({est.tier} tier, including GST and our design fee), worked out from the middle of your range. Decor and services follow their own shares.</p>
      ) : (
        <div className="result">
          {!want ? (
            <button type="button" className="btn btn-primary" onClick={() => { setWant(true); track('widget', { id: 'payments', action: 'start' }); }}>See the amounts in rupees</button>
          ) : !canPrice ? (
            <>
              <p className="q">How big is your home, and what is it for?</p>
              <div className="chips">{[1, 2, 3, 4].map((n) => <button key={n} type="button" className="chip" aria-pressed={a?.bhk === n} onClick={() => setAnswers({ bhk: n, rooms: roomsFor('home', n) })}>{n === 4 ? '4+ BHK' : `${n} BHK`}</button>)}</div>
              <div className="chips">{PURPOSES.map((o) => <button key={o.id} type="button" className="chip" aria-pressed={a?.purpose === o.id} onClick={() => setAnswers({ purpose: o.id })}>{o.label}</button>)}</div>
            </>
          ) : !unlocked ? (
            <><p className="q">Where should we send your amounts?</p><Gate onUnlocked={() => setUnlocked(true)} /></>
          ) : (
            <p className="meta">Working out your amounts…</p>
          )}
        </div>
      )}

      <div className="btn-row" style={{ marginTop: 14 }}>
        <button type="button" className="btn btn-secondary" onClick={download}>Add payment dates to my calendar</button>
      </div>
    </div>
  );
}
