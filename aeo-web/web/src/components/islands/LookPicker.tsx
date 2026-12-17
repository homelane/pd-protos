import { useEffect, useMemo, useState } from 'react';
import { gateStatus, getEstimate, roomsFor, type Estimate, type Tier, type TierInfo } from './api';
import Gate from './Gate';
import Values from './Values';
import { loadProfile, markSeen, setAnswers } from '../../lib/profile';
import { track } from '../../lib/track';

type Look = { id: string; room: string; name: string; img: string; alt: string; tier: Tier };

// Option C: say yes or no to photos of HomeLane designs. The picks decide the tier;
// the customer never names a material.
export default function LookPicker({ looks, tiers, phone, studio }: { looks: Look[]; tiers: TierInfo[]; phone: string; studio: { id: string; name: string } }) {
  const [votes, setVotes] = useState<Record<string, 'yes' | 'no'>>({});
  const [bhk, setBhk] = useState<number | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [want, setWant] = useState(false);
  const [data, setData] = useState<Estimate | null>(null);

  useEffect(() => { gateStatus().then(setUnlocked); }, []);
  useEffect(() => {
    const a = loadProfile().answers;
    if (a.picks) setVotes(Object.fromEntries(Object.entries(a.picks).filter(([id]) => looks.some((l) => l.id === id)).map(([id, v]) => [id, v.vote])));
    if (a.bhk) setBhk(a.bhk);
  }, []);
  useEffect(() => { if (data) { markSeen('estimate'); track('widget', { id: 'looks', action: 'finish' }); } }, [data]);

  const yes = looks.filter((l) => votes[l.id] === 'yes');
  const answered = Object.keys(votes).length;
  const tier: Tier | null = useMemo(() => {
    if (yes.length === 0) return null;
    const score = { essential: 0, comfort: 0, luxury: 0 } as Record<Tier, number>;
    yes.forEach((l) => score[l.tier]++);
    return (Object.keys(score) as Tier[]).sort((a, b) => score[b] - score[a] || ['luxury', 'comfort', 'essential'].indexOf(a) - ['luxury', 'comfort', 'essential'].indexOf(b))[0];
  }, [votes]);
  const info = tiers.find((t) => t.id === tier);

  useEffect(() => {
    if (!(unlocked && want && tier && bhk)) return;
    getEstimate({ bhk, rooms: roomsFor('home', bhk), tier }).then((r) => {
      if (r === 'locked') setUnlocked(false);
      else if (!('error' in r)) setData(r);
    });
  }, [unlocked, want, tier, bhk]);

  const vote = (id: string, v: 'yes' | 'no') => {
    const next = { ...votes, [id]: v };
    setVotes(next);
    setData(null);
    if (Object.keys(votes).length === 0) track('widget', { id: 'looks', action: 'start' });
    const prev = loadProfile().answers.picks ?? {};
    setAnswers({ picks: { ...prev, ...Object.fromEntries(Object.entries(next).map(([k, val]) => [k, { tier: looks.find((l) => l.id === k)!.tier, vote: val }])) } });
  };

  return (
    <div>
      <div className="looks">
        {looks.map((l) => (
          <figure className="look" key={l.id} data-vote={votes[l.id]} style={{ margin: 0 }}>
            <img src={l.img} alt={l.alt.split('. ')[0]} width={800} height={600} loading="lazy" decoding="async" />
            <figcaption className="sr-only">{l.name}</figcaption>
            <div className="vote" role="group" aria-label={`Would you want ${l.name} in your home?`}>
              <button type="button" aria-pressed={votes[l.id] === 'yes'} onClick={() => vote(l.id, 'yes')}>Yes</button>
              <button type="button" aria-pressed={votes[l.id] === 'no'} onClick={() => vote(l.id, 'no')}>No</button>
            </div>
          </figure>
        ))}
      </div>

      <div className="tool" style={{ marginTop: 20 }} aria-live="polite">
        {answered < 4 && <p className="q" style={{ margin: 0 }}>Say yes or no to at least four homes. {answered ? `${answered} so far.` : ''}</p>}
        {answered >= 4 && !info && <p className="q" style={{ margin: 0 }}>Nothing caught your eye yet. Try a few more, or start from your timeline instead on the <a href="/estimate">estimate page</a>.</p>}
        {answered >= 4 && info && (
          <>
            <p className="eyebrow">Your yeses sit mostly in</p>
            <h3>{info.name}: {info.line.toLowerCase()}</h3>
            <ul>{info.detail.map((d) => <li key={d}>{d}</li>)}</ul>
            <p className="q">How big is your home?</p>
            <div className="chips" role="group">
              {[1, 2, 3, 4].map((n) => (
                <button key={n} type="button" className="chip" aria-pressed={bhk === n} onClick={() => { setBhk(n); setData(null); setAnswers({ bhk: n }); }}>{n === 4 ? '4+ BHK' : `${n} BHK`}</button>
              ))}
            </div>
            {bhk && !want && !data && <button type="button" className="btn btn-primary" onClick={() => setWant(true)}>See what these looks cost</button>}
            {bhk && want && !unlocked && <div className="result"><p className="q">Where should we send your numbers?</p><Gate onUnlocked={() => setUnlocked(true)} /></div>}
            {data && bhk && <Values data={data} homeLabel={`${bhk === 4 ? '4+' : bhk}BHK, the looks you picked`} phone={phone} studio={studio} />}
          </>
        )}
      </div>
    </div>
  );
}
