import { useEffect, useMemo, useRef, useState } from 'react';
import type { Durations } from '../../lib/schedule';
import { myPlan, shortDate } from '../../lib/myplan';
import { markSeen, setAnswers, useProfile } from '../../lib/profile';
import { track } from '../../lib/track';
import rules from '../../lib/rules/readiness.json';
import { BRAND } from '../../brand';
import { gateStatus } from './api';
import Gate from './Gate';
import QuickDates from './QuickDates';

type Ans = 'yes' | 'no' | 'unsure';
const LABEL: Record<Ans, string> = { yes: 'Yes', no: 'Not yet', unsure: 'Not sure' };

// "Is my home ready for interiors?" Nine questions in the customer's words, grouped
// by when they matter, with dates from their own plan when we have them.
export default function ReadinessCheck({ d, phone }: { d: Durations; phone: string }) {
  const p = useProfile();
  const [ans, setAns] = useState<Record<string, Ans>>({});
  const [want, setWant] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const [sent, setSent] = useState(false);
  const loaded = useRef(false);

  useEffect(() => { gateStatus().then(setUnlocked); }, []);
  // Pick up earlier answers; the keys question answers itself from the plan.
  useEffect(() => {
    if (!p || loaded.current) return;
    loaded.current = true;
    const prior = { ...(p.answers.ready ?? {}) } as Record<string, Ans>;
    if (!prior.keys && p.answers.keys) prior.keys = 'yes';
    setAns(prior);
  }, [p]);

  const plan = useMemo(() => myPlan(p, d), [p]);
  const answered = Object.keys(ans).length;
  const ready = Object.values(ans).filter((v) => v === 'yes').length;
  const total = rules.items.length;

  function answer(id: string, v: Ans) {
    const next = { ...ans, [id]: v };
    if (answered === 0) track('widget', { id: 'readiness', action: 'start' });
    setAns(next);
    setAnswers({ ready: next });
    if (Object.keys(next).length >= 5 && !p?.seen.ready) { markSeen('ready'); track('widget', { id: 'readiness', action: 'finish' }); }
  }

  async function send() {
    await fetch('/api/plan-reminder', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ page: location.pathname, checklist: rules.items.filter((i) => ans[i.id] !== 'yes').map((i) => i.id) }),
    });
    setSent(true);
  }
  useEffect(() => { if (unlocked && want && !sent) send(); }, [unlocked, want]);

  const when = (stage: string) => {
    if (!plan) return null;
    return stage === 'measure' ? plan.marks.measure : plan.marks.siteReady;
  };
  const todo = rules.items.filter((i) => ans[i.id] === 'no' || ans[i.id] === 'unsure');

  return (
    <div className="tool" id="readiness">
      <div className="sofar-progress" aria-label={`${ready} of ${total} ready`} style={{ marginBottom: 6 }}>
        {rules.items.map((i) => <span key={i.id} data-on={ans[i.id] === 'yes'} />)}
      </div>
      <p className="meta" style={{ marginTop: 0 }}>{answered ? `${ready} of ${total} ready` : `${total} questions, about a minute`}</p>

      {Object.entries(rules.stages).map(([key, st]) => {
        const due = when(key);
        return (
          <section key={key} style={{ marginTop: 18 }}>
            <h3 style={{ marginBottom: 2 }}>{st.label}{due ? `, by ${shortDate(due)}` : ''}</h3>
            {rules.items.filter((i) => i.stage === key).map((i) => (
              <div key={i.id} className="ready-item">
                <p className="ready-q">{i.q}</p>
                <div className="chips" role="group" aria-label={i.q} style={{ marginBottom: 0 }}>
                  {(['yes', 'no', 'unsure'] as Ans[]).map((v) => (
                    <button key={v} type="button" className="chip" aria-pressed={ans[i.id] === v} onClick={() => answer(i.id, v)}>{LABEL[v]}</button>
                  ))}
                </div>
                {ans[i.id] && ans[i.id] !== 'yes' && <p className="ready-todo"><b>What to do:</b> {i.todo.replace(/\bdesigner\b/g, BRAND.person)} <span className="meta">{i.why}</span></p>}
              </div>
            ))}
          </section>
        );
      })}

      <section className="result">
        <h3>After installation, we take care of</h3>
        <ul>{rules.after.map((a) => <li key={a}>{a}</li>)}</ul>
      </section>

      {!plan && (
        <section className="result">
          <QuickDates lead="Add your dates and each list gets its own deadline." />
        </section>
      )}

      {answered >= 5 && (
        <section className="result" aria-live="polite">
          {todo.length === 0 ? (
            <p><b>Your home looks ready.</b> Your {BRAND.person} will confirm it at the measurement visit.</p>
          ) : (
            <p><b>{todo.length} thing{todo.length > 1 ? 's' : ''} to sort out:</b> {todo.map((t) => t.short).join(', ')}.</p>
          )}
          {sent ? (
            <div className="ok-panel" role="status">Done. We will WhatsApp you this list from {phone}, with a reminder before each deadline.</div>
          ) : !want ? (
            <button type="button" className="btn btn-secondary" onClick={() => setWant(true)}>Get this list on WhatsApp</button>
          ) : !unlocked ? (
            <><p className="q">Where should we send it?</p><Gate onUnlocked={() => setUnlocked(true)} /></>
          ) : null}
        </section>
      )}
    </div>
  );
}
