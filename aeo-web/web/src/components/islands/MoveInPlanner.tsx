import { useEffect, useMemo, useState } from 'react';
import { ics, isoDate, longDate, parseDate, schedule, type Durations } from '../../lib/schedule';
import { gateStatus } from './api';
import Gate from './Gate';
import { loadProfile, markSeen, setAnswers } from '../../lib/profile';
import { track } from '../../lib/track';
import { now } from '../../lib/clock';

type Props = { d: Durations; studio: { name: string; href: string; hours: string }; phone: string };

const inMonths = (n: number) => { const x = now(); x.setMonth(x.getMonth() + n); return isoDate(x); };

// Plan from the move-in date: when to visit a studio, when to book, when the keys
// are needed, and whether the date can be met. Public: no prices.
export default function MoveInPlanner({ d, studio, phone }: Props) {
  const [moveIn, setMoveIn] = useState('');
  const [hasKeys, setHasKeys] = useState<boolean | null>(null);
  const [keys, setKeys] = useState('');
  const [civil, setCivil] = useState(false);
  const [loose, setLoose] = useState(false);
  const [copied, setCopied] = useState(false);
  const [wantReminders, setWantReminders] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [reminded, setReminded] = useState(false);

  // A shared link opens with the same plan.
  // A shared link wins; otherwise pick up what the customer told us before.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const a = loadProfile().answers;
    const shared = q.has('keys') || q.has('movein');
    const mv = shared ? q.get('movein') : a.moveIn && a.moveIn !== 'asap' ? a.moveIn : null;
    const ky = shared ? q.get('keys') : a.keys ?? null;
    if (mv) setMoveIn(mv);
    if (ky === 'have') setHasKeys(true);
    else if (parseDate(ky)) { setHasKeys(false); setKeys(ky!); }
    setCivil(shared ? q.get('civil') === '1' : Boolean(a.civil));
    setLoose(shared ? q.get('loose') === '1' : Boolean(a.loose));
    gateStatus().then(setUnlocked);
  }, []);

  const ready = hasKeys === true || (hasKeys === false && parseDate(keys));
  const plan = useMemo(
    () => (ready ? schedule({ today: now(), moveIn: parseDate(moveIn), keys: hasKeys ? null : parseDate(keys), civil, loose }, d) : null),
    [moveIn, hasKeys, keys, civil, loose, ready],
  );

  const link = () => {
    const q = new URLSearchParams();
    if (moveIn) q.set('movein', moveIn);
    q.set('keys', hasKeys ? 'have' : keys);
    if (civil) q.set('civil', '1');
    if (loose) q.set('loose', '1');
    return `${location.origin}${location.pathname}?${q}#planner`;
  };

  useEffect(() => {
    if (!plan) return;
    history.replaceState(null, '', link());
    const visit = plan.steps.find((s) => s.id === 'visit');
    setAnswers({ moveIn: moveIn || 'asap', keys: hasKeys ? 'have' : keys, civil, loose, visitBy: visit ? isoDate(visit.date) : undefined });
    track('widget', { id: 'planner', action: 'finish', status: plan.status });
  }, [plan]);

  async function reminders() {
    if (!plan) return;
    await fetch('/api/plan-reminder', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ page: location.pathname, plan: plan.steps.map((s) => ({ id: s.id, date: isoDate(s.date) })) }),
    });
    setReminded(true);
    markSeen('reminders');
  }
  useEffect(() => { if (unlocked && wantReminders && !reminded) reminders(); }, [unlocked, wantReminders]);

  function download() {
    if (!plan) return;
    const url = URL.createObjectURL(new Blob([ics(plan.steps, studio.name)], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'HomeLane-move-in-plan.ics';
    a.click();
    URL.revokeObjectURL(url);
  }

  const visit = plan?.steps.find((s) => s.id === 'visit');

  return (
    <div className="tool" id="planner">
      <p className="q">When do you want to move in?</p>
      <div className="chips" role="group" aria-label="Move-in date">
        {[3, 4, 6].map((n) => (
          <button key={n} type="button" className="chip" aria-pressed={moveIn === inMonths(n)} onClick={() => setMoveIn(inMonths(n))}>In {n} months</button>
        ))}
        <button type="button" className="chip" aria-pressed={moveIn === ''} onClick={() => setMoveIn('')}>As soon as possible</button>
      </div>
      <div className="field" style={{ maxWidth: 260 }}>
        <label htmlFor="pl-movein">Or pick a date</label>
        <input id="pl-movein" type="date" min={isoDate(now())} value={moveIn} onChange={(e) => setMoveIn(e.target.value)} />
      </div>

      <p className="q">When do you get the keys?</p>
      <div className="chips" role="group" aria-label="Keys">
        <button type="button" className="chip" aria-pressed={hasKeys === true} onClick={() => setHasKeys(true)}>I have them</button>
        <button type="button" className="chip" aria-pressed={hasKeys === false} onClick={() => setHasKeys(false)}>On a date</button>
      </div>
      {hasKeys === false && (
        <div className="field" style={{ maxWidth: 260 }}>
          <label htmlFor="pl-keys">Keys date</label>
          <input id="pl-keys" type="date" value={keys} onChange={(e) => setKeys(e.target.value)} />
        </div>
      )}

      <p className="q">Anything else in your plans?</p>
      <div className="check-row" style={{ color: 'var(--text)' }}>
        <input id="pl-civil" type="checkbox" checked={civil} onChange={(e) => setCivil(e.target.checked)} />
        <label htmlFor="pl-civil">Moving walls or plumbing</label>
      </div>
      <div className="check-row" style={{ color: 'var(--text)' }}>
        <input id="pl-loose" type="checkbox" checked={loose} onChange={(e) => setLoose(e.target.checked)} />
        <label htmlFor="pl-loose">Buying beds, sofas or a dining set from us too</label>
      </div>

      {plan && (
        <section className="result" aria-live="polite">
          {plan.status === 'comfortable' && (
            <p className="eyebrow">On track · you have about {Math.round(plan.slackDays! / 7)} weeks to spare</p>
          )}
          {plan.status === 'tight' && <p className="eyebrow">Tight · start this week to make your date</p>}
          {plan.status === 'late' && (
            <div className="ok-panel" style={{ background: '#FCE9E9', marginBottom: 14 }}>
              <b>{longDate(parseDate(moveIn)!)} is too soon.</b>{' '}
              {plan.reason === 'keys'
                ? `Measuring and the final drawings need the home, about ${Math.round(d.afterKeys / 7)} weeks after the keys, and making and installing follows that.`
                : 'Design, making and installing need more time than that.'}{' '}
              The earliest you could move in is <b>{longDate(plan.earliestMoveIn)}</b>, with the plan below.
            </div>
          )}
          {plan.status === 'open' && <p className="eyebrow">Your earliest move-in, starting this week</p>}

          <h3 style={{ marginTop: 4 }}>
            {visit && visit.date.getTime() - Date.now() > 6 * 86_400_000 ? `Visit an Experience Centre by ${longDate(visit.date)}` : 'Visit an Experience Centre this week'}
          </h3>
          <p>
            {studio.name} is open {studio.hours}. From your first visit to moving in takes about {plan.totalWeeks} weeks.
          </p>

          <ol className="timeline-list" style={{ marginTop: 14 }}>
            {plan.steps.map((s) => (
              <li key={s.id} style={s.id === 'visit' ? { background: 'var(--bg-tint)', borderRadius: 10, padding: '8px 10px', margin: '0 -10px' } : undefined}>
                <span className="when">{longDate(s.date)}</span>
                <span><b>{s.label}.</b> {s.detail}</span>
              </li>
            ))}
          </ol>

          <div className="btn-row" style={{ marginTop: 16 }}>
            <a className="btn btn-primary" href={studio.href}>Plan your studio visit</a>
            <button type="button" className="btn btn-secondary" onClick={download}>Add dates to my calendar</button>
            <button type="button" className="btn btn-secondary" onClick={async () => { await navigator.clipboard.writeText(link()); setCopied(true); setTimeout(() => setCopied(false), 2500); }}>
              {copied ? 'Link copied' : 'Copy link to share'}
            </button>
          </div>

          <div className="result">
            {reminded ? (
              <div className="ok-panel" role="status">
                <b>Done.</b> We will WhatsApp you these dates, and a reminder a week before your studio visit, from {phone}.
              </div>
            ) : !wantReminders ? (
              <button type="button" className="btn btn-secondary" onClick={() => setWantReminders(true)}>Get reminders on WhatsApp</button>
            ) : !unlocked ? (
              <>
                <p className="q">Where should we send the reminders?</p>
                <Gate onUnlocked={() => setUnlocked(true)} />
              </>
            ) : null}
          </div>
        </section>
      )}
    </div>
  );
}
