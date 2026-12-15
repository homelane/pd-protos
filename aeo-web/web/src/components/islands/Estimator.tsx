import { useEffect, useMemo, useRef, useState } from 'react';
import { KEYS_OPTIONS, dayMonth, monthYear, plan, type KeysWhen, type TimelineFacts } from '../../lib/timeline';
import { PURPOSES, gateStatus, getEstimate, roomsFor, type Estimate, type Rooms, type Tier, type TierInfo } from './api';
import Gate from './Gate';
import Values from './Values';
import { loadProfile, markSeen, setAnswers } from '../../lib/profile';
import { track } from '../../lib/track';

type Props = {
  variant: 'full' | 'compact';
  scope: 'home' | 'kitchen' | 'wardrobe';
  presetBhk?: number;
  heading?: string;
  tl: TimelineFacts & { phone: string; buildDaysB: number };
  tiers: TierInfo[];
  notIncluded: string[];
  studio: { id: string; name: string };
};

const BHK = [1, 2, 3, 4];

// Stage 1 (public): timing, home, the tier that fits, what is not included.
// Stage 2 (after the phone): real price values from the server.
export default function Estimator({ variant, scope, presetBhk, heading, tl, tiers, notIncluded, studio }: Props) {
  const [keys, setKeys] = useState<KeysWhen | null>(null);
  const [bhk, setBhk] = useState<number | null>(presetBhk ?? null);
  const [rooms, setRooms] = useState<Rooms | null>(presetBhk ? roomsFor(scope, presetBhk) : null);
  const [tier, setTier] = useState<Tier | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [wantNumbers, setWantNumbers] = useState(false);
  const [data, setData] = useState<Estimate | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { gateStatus().then(setUnlocked); }, []);

  // Pick up what the customer already told us, on any page.
  useEffect(() => {
    const a = loadProfile().answers;
    if (!presetBhk && a.bhk) { setBhk(a.bhk); setRooms(a.rooms && scope === 'home' ? a.rooms : roomsFor(scope, a.bhk)); }
    if (a.purpose) setTier(a.purpose);
    if (a.keys === 'have' && variant === 'full') setKeys('have');
  }, []);
  const started = useRef(false);
  const start = () => {
    if (started.current) return;
    started.current = true;
    track('widget', { id: 'estimator', action: 'start' });
    // Their first tap confirms a page's preset home size as their answer.
    if (bhk && rooms) setAnswers(scope === 'home' ? { bhk, rooms } : { bhk });
  };
  // Only what the customer actually chose is written back, never a page's preset.
  useEffect(() => { if (started.current && bhk && rooms) setAnswers(scope === 'home' ? { bhk, rooms } : { bhk }); }, [bhk, rooms]);
  useEffect(() => { if (started.current && tier) { setAnswers({ purpose: tier }); track('widget', { id: 'estimator', action: 'tier' }); } }, [tier]);
  useEffect(() => { if (data) { markSeen('estimate'); track('widget', { id: 'estimator', action: 'finish' }); } }, [data]);

  const p = useMemo(() => (keys ? plan(keys, tl) : null), [keys, tl]);
  const showHome = variant === 'compact' || keys !== null;
  const ready = bhk !== null && rooms !== null && tier !== null;
  const tierInfo = tiers.find((t) => t.id === tier);
  const homeLabel = bhk ? `${bhk === 4 ? '4+' : bhk}BHK, ${describe(scope, rooms)}` : '';

  function pickBhk(n: number) {
    start();
    setBhk(n);
    setRooms(roomsFor(scope, n));
    setData(null);
  }

  async function load() {
    if (!ready) return;
    setError(null);
    const r = await getEstimate({ bhk: bhk!, rooms: rooms!, tier: tier! });
    if (r === 'locked') return setUnlocked(false);
    if ('error' in r) return setError(r.error);
    setData(r);
  }

  useEffect(() => {
    if (unlocked && wantNumbers && ready) load();
  }, [unlocked, wantNumbers, bhk, rooms, tier]);

  return (
    <div className="tool">
      {heading && <h3>{heading}</h3>}

      {variant === 'full' && (
        <section aria-label="Timing">
          <p className="q">When do you get the keys?</p>
          <div className="chips" role="group">
            {KEYS_OPTIONS.map((o) => (
              <button key={o.id} type="button" className="chip" aria-pressed={keys === o.id} onClick={() => { start(); setKeys(o.id); if (o.id === 'have') setAnswers({ keys: 'have' }); }}>{o.label}</button>
            ))}
          </div>
          {p && (
            <div className="ok-panel" style={{ marginBottom: 18 }}>
              <ul className="timeline-list">
                {p.designBeforeKeys && <li><span className="when">By {dayMonth(p.startDesignBy)}</span><span>Start design. Layouts and 3D need only your floor plan.</span></li>}
                {!p.designBeforeKeys && <li><span className="when">This week</span><span>Start design. A designer measures your home and builds it in 3D.</span></li>}
                <li><span className="when">{dayMonth(p.signOff)}</span><span>Design signed off. Factory work starts.</span></li>
                <li><span className="when">{dayMonth(p.installed)}</span><span>Installation done, within the {tl.buildDays}-day guarantee for most items.</span></li>
                <li><span className="when">{monthYear(p.handover)}</span><span>Checks, snags closed, handover. About {p.weeksFromKeys} weeks after the keys.</span></li>
              </ul>
              <p className="meta" style={{ margin: 0 }}>
                Painted (PU) doors and loose furniture take up to {tl.buildDaysB} days.
              </p>
            </div>
          )}
        </section>
      )}

      {showHome && (
        <section aria-label="Your home">
          <p className="q">{scope === 'kitchen' ? 'How big is the home the kitchen is in?' : 'How big is your home?'}</p>
          <div className="chips" role="group">
            {BHK.map((n) => (
              <button key={n} type="button" className="chip" aria-pressed={bhk === n} onClick={() => pickBhk(n)}>{n === 4 ? '4+ BHK' : `${n} BHK`}</button>
            ))}
          </div>

          {bhk !== null && rooms !== null && scope === 'home' && (
            <div style={{ marginBottom: 18 }}>
              <div className="row-q"><label htmlFor="r-k">Kitchen</label><input id="r-k" type="checkbox" checked={rooms.kitchen} onChange={(e) => { start(); setRooms({ ...rooms, kitchen: e.target.checked }); }} /></div>
              <Stepper label="Bedroom wardrobes" value={rooms.wardrobes} max={6} onChange={(v) => { start(); setRooms({ ...rooms, wardrobes: v }); }} />
              <div className="row-q"><label htmlFor="r-l">Living and dining storage</label><input id="r-l" type="checkbox" checked={rooms.living} onChange={(e) => { start(); setRooms({ ...rooms, living: e.target.checked }); }} /></div>
              <Stepper label="Bathroom vanities" value={rooms.vanities} max={6} onChange={(v) => { start(); setRooms({ ...rooms, vanities: v }); }} />
            </div>
          )}

          {bhk !== null && (
            <>
              <p className="q">What is the home for?</p>
              <div className="chips" role="group">
                {PURPOSES.map((o) => (
                  <button key={o.id} type="button" className="chip" aria-pressed={tier === o.id} onClick={() => { start(); setTier(o.id); }}>{o.label}</button>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {ready && tierInfo && (
        <section className="result" aria-live="polite">
          <p className="eyebrow">The tier that fits</p>
          <h3>{tierInfo.name}: {tierInfo.line.toLowerCase()}</h3>
          <ul>{tierInfo.detail.map((d) => <li key={d}>{d}</li>)}</ul>
          <p className="meta">Not in the estimate, priced once a designer has seen your home: {notIncluded.map((n) => n.split(':')[0].toLowerCase()).join('; ')}.</p>

          {!data && !wantNumbers && (
            <div className="btn-row" style={{ marginTop: 8 }}>
              <button type="button" className="btn btn-primary" onClick={() => setWantNumbers(true)}>See real numbers for a home like yours</button>
            </div>
          )}
          {!data && wantNumbers && !unlocked && (
            <div className="result">
              <p className="q">Where should we send your numbers?</p>
              <Gate onUnlocked={() => setUnlocked(true)} />
            </div>
          )}
          {error && <p className="err" role="alert">{error}</p>}
          {data && <Values data={data} homeLabel={homeLabel} phone={tl.phone} studio={studio} />}
        </section>
      )}
    </div>
  );
}

function Stepper({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="row-q">
      <span style={{ fontWeight: 600 }}>{label}</span>
      <span className="stepper">
        <button type="button" aria-label={`Fewer ${label.toLowerCase()}`} onClick={() => onChange(Math.max(0, value - 1))}>−</button>
        <output aria-live="polite">{value}</output>
        <button type="button" aria-label={`More ${label.toLowerCase()}`} onClick={() => onChange(Math.min(max, value + 1))}>+</button>
      </span>
    </div>
  );
}

function describe(scope: Props['scope'], r: Rooms | null) {
  if (!r) return '';
  if (scope === 'kitchen') return 'kitchen only';
  if (scope === 'wardrobe') return `${r.wardrobes} wardrobe${r.wardrobes === 1 ? '' : 's'}`;
  const parts = [r.kitchen && 'kitchen', r.wardrobes && `${r.wardrobes} wardrobe${r.wardrobes === 1 ? '' : 's'}`, r.living && 'living', r.vanities && `${r.vanities} vanit${r.vanities === 1 ? 'y' : 'ies'}`].filter(Boolean);
  return parts.join(', ');
}
