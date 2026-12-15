import { useState } from 'react';
import { inr, inrRange } from '../../lib/format';
import { book, type Estimate } from './api';
import { markSeen } from '../../lib/profile';
import { track } from '../../lib/track';
import { now } from '../../lib/clock';

const TIER_NAMES: Record<string, string> = { essential: 'Essential', comfort: 'Comfort', luxury: 'Luxury' };

function nextDays(n: number) {
  const out: string[] = [];
  const d = now();
  for (let i = 1; out.length < n; i++) {
    const x = new Date(d.getTime() + i * 86_400_000);
    out.push(x.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }));
  }
  return out;
}

// The "after the number" view: real values for a home like theirs.
export default function Values({ data, homeLabel, phone, studio }: { data: Estimate; homeLabel: string; phone: string; studio: { id: string; name: string } }) {
  const [mode, setMode] = useState<'studio' | 'video'>('studio');
  const [day, setDay] = useState<string | null>(null);
  const [booked, setBooked] = useState(false);
  const chosen = data.byTier[data.tier];
  const days = nextDays(5);

  async function confirm() {
    if (!day) return;
    const r = await book({ mode, day, studio: mode === 'studio' ? studio.id : undefined, context: { tier: data.tier, lo: chosen.lo, hi: chosen.hi, home: homeLabel } });
    if (r.ok) { setBooked(true); markSeen('visit'); track('ladder', { level: 6, via: 'booking' }); }
  }

  return (
    <div className="result" aria-live="polite">
      <p className="eyebrow">Your estimate · {homeLabel}</p>
      <p className="big-range">{inrRange(chosen.lo, chosen.hi)}</p>
      <p>
        {TIER_NAMES[data.tier]} tier, including {data.gst}% GST and our design fee. Made-to-measure units for the rooms you picked, priced against{' '}
        {data.basis} home{data.basis === 1 ? '' : 's'} of your size that we have designed at this tier. Your designer turns this range into one quote once they
        have your floor plan.
      </p>

      <div className="tier-compare" role="list" aria-label="All three tiers for this home">
        {(Object.keys(data.byTier) as (keyof typeof data.byTier)[]).map((t) => (
          <div key={t} role="listitem" data-on={t === data.tier}>
            <b>{TIER_NAMES[t]}</b>
            {inrRange(data.byTier[t].lo, data.byTier[t].hi)}
          </div>
        ))}
      </div>

      <h3>Room by room</h3>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Room</th><th>{TIER_NAMES[data.tier]} range</th></tr></thead>
          <tbody>
            {data.split.map((s) => (
              <tr key={s.room}><td>{s.room}{s.qty > 1 ? ` × ${s.qty}` : ''}</td><td>{inrRange(s.lo, s.hi)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>What you pay, and when</h3>
      <div className="table-wrap">
        <table>
          <caption>Based on the middle of your range. Made-to-measure units only, so decor shares are left out.</caption>
          <thead><tr><th>Step</th><th>Share</th><th>About</th></tr></thead>
          <tbody>
            {data.schedule.map((s) => (
              <tr key={s.step}><td>{s.step}</td><td>{s.share}%</td><td>{inr(s.amount)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <h3>Homes like yours, designed and estimated</h3>
      <p className="meta">Designed in SpaceCraft, our design software, on real floor plans. Estimates, not quotes.</p>
      <div className="homes">
        {data.similar.map((h) => (
          <figure className="home-card" key={h.id} style={{ margin: 0 }}>
            <img src={h.image} alt={`Floor plan of a ${h.bhk}BHK designed by HomeLane, ${TIER_NAMES[h.tier]} tier`} width={1200} height={860} loading="lazy" decoding="async" style={{ borderRadius: 8, aspectRatio: '4 / 3', objectFit: 'contain', background: 'var(--bg-subtle)', marginBottom: 10 }} />
            <figcaption>
              <div className="meta">{h.bhk}BHK · {h.sqft.toLocaleString('en-IN')} sq ft · {TIER_NAMES[h.tier]}</div>
              <div className="total">{inr(h.units)}</div>
              <div className="meta" style={{ marginBottom: 8 }}>for the made-to-measure units · {inr(h.full)} with appliances, painting and furniture as designed</div>
              <p style={{ margin: '0 0 6px' }}>{h.brief}.</p>
              <ul>{h.rooms.map((r) => <li key={r}>{r}</li>)}</ul>
            </figcaption>
          </figure>
        ))}
      </div>

      <div className="result">
        {booked ? (
          <div className="ok-panel" role="status">
            <h3>Booked for {day}</h3>
            <p>
              Your designer will call you from <b>{phone}</b> within the hour to confirm the time. Save the number so you know it is us.
              {mode === 'studio' ? ` We will see you at ${studio.name}.` : ' The video link comes on WhatsApp.'}
            </p>
          </div>
        ) : (
          <>
            <h3>Turn this range into one quote</h3>
            <p>A designer measures up, builds your home in 3D and fixes the number.</p>
            <div className="chips" role="group" aria-label="How to meet">
              <button type="button" className="chip" aria-pressed={mode === 'studio'} onClick={() => setMode('studio')}>Visit {studio.name}</button>
              <button type="button" className="chip" aria-pressed={mode === 'video'} onClick={() => setMode('video')}>Video call</button>
            </div>
            <div className="chips" role="group" aria-label="Pick a day">
              {days.map((d) => (
                <button type="button" key={d} className="chip" aria-pressed={day === d} onClick={() => setDay(d)}>{d}</button>
              ))}
            </div>
            <div className="btn-row">
              <button type="button" className="btn btn-primary" disabled={!day} onClick={confirm}>Book a design session</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
