import { useEffect, useMemo, useState } from 'react';
import { ics, isoDate, parseDate, type Durations } from '../../lib/schedule';
import { myPlan, shortDate } from '../../lib/myplan';
import { markSeen, setAnswers, useProfile } from '../../lib/profile';
import type { Profile } from '../../lib/engine';
import { track } from '../../lib/track';
import { book, gateStatus } from './api';
import Gate from './Gate';
import { now } from '../../lib/clock';

type Studio = { id: string; name: string; address: string; opens: string; closes: string; map: string };
const TIER = { essential: 'Essential', comfort: 'Comfort', luxury: 'Luxury' } as const;

function slots(opens: string, closes: string) {
  const [oh, om] = opens.split(':').map(Number), [ch, cm] = closes.split(':').map(Number);
  const out: string[] = [];
  for (let t = oh * 60 + om; t + 90 <= ch * 60 + cm; t += 90) out.push(`${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`);
  return out;
}
const t12 = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h >= 12 ? 'pm' : 'am'}`; };

/** What to bring, from what they have told us. */
function bringList(p: Profile | null): string[] {
  const a = p?.answers ?? {};
  const out = [a.bhk ? `The floor plan of your ${a.bhk === 4 ? '4+' : a.bhk}BHK, or photos of each room with rough measurements` : 'Your floor plan, or photos of each room with rough measurements'];
  out.push('Whoever else is deciding, so choices get made in one visit');
  if (!a.rooms || a.rooms.kitchen) out.push('What you will keep in the kitchen: fridge size, hob, chimney, oven');
  if (a.civil) out.push('Notes on the walls or plumbing you want moved');
  const liked = Object.values(a.picks ?? {}).filter((x) => x.vote === 'yes').length;
  out.push(liked ? `Nothing for looks: the ${liked} designs you liked will be ready` : 'Photos of homes you like, if you have any');
  if (a.ready && a.ready.society !== 'yes') out.push("Your society's rules for interior work, if you have them");
  return out;
}

/** What the designer will already know, so nobody asks twice. */
function knownList(p: Profile | null, planVisitBy?: string): string[] {
  const a = p?.answers ?? {}, out: string[] = [];
  if (a.bhk) out.push(`${a.bhk === 4 ? '4+' : a.bhk}BHK${a.purpose ? `, ${TIER[a.purpose]} tier` : ''}`);
  if (a.rooms) out.push([a.rooms.kitchen && 'kitchen', a.rooms.wardrobes && `${a.rooms.wardrobes} wardrobes`, a.rooms.living && 'living', a.rooms.vanities && `${a.rooms.vanities} vanities`].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()));
  if (a.moveIn) out.push(a.moveIn === 'asap' ? 'Moving in as soon as possible' : `Moving in ${shortDate(parseDate(a.moveIn)!)}`);
  if (a.keys) out.push(a.keys === 'have' ? 'Keys in hand' : `Keys on ${shortDate(parseDate(a.keys)!)}`);
  const liked = Object.values(a.picks ?? {}).filter((x) => x.vote === 'yes').length;
  if (liked) out.push(`${liked} designs you liked`);
  if (a.ready) out.push(`Home readiness: ${Object.values(a.ready).filter((v) => v === 'yes').length} of 9 ready`);
  if (planVisitBy) out.push(`Your plan says visit by ${planVisitBy}`);
  return out;
}

export default function StudioVisit({ studio, d, phone }: { studio: Studio; d: Durations; phone: string }) {
  const p = useProfile();
  const plan = useMemo(() => myPlan(p, d), [p]);
  const visitBy = plan?.steps.find((s) => s.id === 'visit')?.date;
  const [mode, setMode] = useState<'studio' | 'video'>('studio');
  const [day, setDay] = useState<string | null>(null);
  const [time, setTime] = useState<string | null>(null);
  const [people, setPeople] = useState(2);
  const [unlocked, setUnlocked] = useState(false);
  const [want, setWant] = useState(false);
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  useEffect(() => { gateStatus().then(setUnlocked); }, []);
  const booked = p?.seen.visit && p.answers.visit ? p.answers.visit : null;

  const days = useMemo(() => Array.from({ length: 10 }, (_, i) => { const x = now(); x.setDate(x.getDate() + i + 1); x.setHours(12, 0, 0, 0); return x; }), []);
  const times = slots(studio.opens, studio.closes);

  async function confirm() {
    if (!day || !time) return;
    const r = await book({ mode, day, studio: mode === 'studio' ? studio.id : undefined, context: { time, people } } as any);
    if (!r.ok) return;
    setAnswers({ visit: { mode, day, time, people } });
    markSeen('visit');
    track('ladder', { level: 6, via: 'studio-visit' });
  }
  useEffect(() => { if (want && unlocked) confirm(); }, [want, unlocked]);

  function calendar() {
    if (!booked) return;
    const date = parseDate(booked.day)!;
    const url = URL.createObjectURL(new Blob([ics([{ id: 'visit', date, label: booked.mode === 'studio' ? `Studio visit, ${t12(booked.time)}` : `Video design session, ${t12(booked.time)}`, detail: 'Bring your floor plan and whoever else is deciding.' }], booked.mode === 'studio' ? `${studio.name}, ${studio.address}` : 'Video call (link on WhatsApp)')], { type: 'text/calendar' }));
    const el = document.createElement('a'); el.href = url; el.download = 'HomeLane-studio-visit.ics'; el.click(); URL.revokeObjectURL(url);
  }

  const bring = bringList(p);
  const known = knownList(p, visitBy ? shortDate(visitBy) : undefined);

  return (
    <div className="tool" id="visit">
      <h3>What to bring</h3>
      <ul className="bring">
        {bring.map((b) => (
          <li key={b}>
            <label><input type="checkbox" checked={Boolean(checked[b])} onChange={(e) => setChecked({ ...checked, [b]: e.target.checked })} /> {b}</label>
          </li>
        ))}
      </ul>

      {booked ? (
        <div className="ok-panel result" role="status" style={{ marginTop: 18 }}>
          <h3>{booked.mode === 'studio' ? 'Your studio visit is booked' : 'Your video session is booked'}</h3>
          <p><b>{shortDate(parseDate(booked.day)!)}, {t12(booked.time)}</b>{booked.mode === 'studio' ? ` at ${studio.name}, ${studio.address}.` : '. The link comes on WhatsApp.'} Your designer will call from <b>{phone}</b> to confirm. Save the number so you know it is us.</p>
          {known.length > 0 && <><p style={{ marginBottom: 4 }}><b>Your designer will already know:</b></p><ul>{known.map((k) => <li key={k}>{k}</li>)}</ul></>}
          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={calendar}>Add to my calendar</button>
            {booked.mode === 'studio' && <a className="btn btn-secondary" href={studio.map} rel="noopener">Directions</a>}
          </div>
        </div>
      ) : (
        <section className="result">
          <h3>Book your visit</h3>
          {visitBy && <p className="meta">Your plan says visit by {shortDate(visitBy)}. Days on or before it are marked.</p>}
          <div className="chips" role="group" aria-label="Where">
            <button type="button" className="chip" aria-pressed={mode === 'studio'} onClick={() => setMode('studio')}>{studio.name}</button>
            <button type="button" className="chip" aria-pressed={mode === 'video'} onClick={() => setMode('video')}>Video call</button>
          </div>
          <div className="chips" role="group" aria-label="Day">
            {days.map((x) => {
              const iso = isoDate(x), inTime = !visitBy || x <= visitBy;
              return <button key={iso} type="button" className={`chip${inTime && visitBy ? ' in-time' : ''}`} aria-pressed={day === iso} onClick={() => { setDay(iso); if (!day) track('widget', { id: 'visit', action: 'start' }); }}>{shortDate(x)}</button>;
            })}
          </div>
          {day && (
            <div className="chips" role="group" aria-label="Time">
              {times.map((t) => <button key={t} type="button" className="chip" aria-pressed={time === t} onClick={() => setTime(t)}>{t12(t)}</button>)}
            </div>
          )}
          {day && time && (
            <>
              <div className="chips" role="group" aria-label="Who is coming">
                {[1, 2, 3].map((n) => <button key={n} type="button" className="chip" aria-pressed={people === n} onClick={() => setPeople(n)}>{n === 3 ? '3 or more' : n === 1 ? 'Just me' : '2 of us'}</button>)}
              </div>
              {!want ? (
                <button type="button" className="btn btn-primary" onClick={() => setWant(true)}>Book {shortDate(parseDate(day)!)}, {t12(time)}</button>
              ) : !unlocked ? (
                <><p className="q">Where should we confirm it?</p><Gate onUnlocked={() => setUnlocked(true)} /></>
              ) : null}
            </>
          )}
        </section>
      )}
    </div>
  );
}
