import { Fragment } from 'react';
import { fmtDay, inrShort, plural } from '../../lib.js';
import { Pill, Tier } from '../../ui.jsx';

const STATUS = { done: ['done', 'Done'], active: ['royal', 'Now'], next: ['', 'Next'] };
const num = (n) => (Number.isInteger(n) ? n : n.toFixed(1));

// The programme: how long All-Set-Go to handover needs, why, and what would shorten it. Above it, the three journeys.
export default function Programme({ plan, moveIn }) {
  const p = plan.programme;
  return (
    <div>
      <Journeys journeys={plan.journeys} programme={p} moveIn={moveIn} />
      <div className="grid two">
        <HowItAdds p={p} />
        <WhoIsOnSite p={p} />
      </div>
      <div className="grid two" style={{ marginTop: 24 }}>
        <Contract p={p} tier={plan.tier} />
        <Levers p={p} />
      </div>
    </div>
  );
}

function Journeys({ journeys, programme: p, moveIn }) {
  const [pre, design, build] = journeys;
  return (
    <div className="journeys">
      <section className={`journey ${pre.status}`}>
        <div className="row between"><h3>{pre.label}</h3><Pill kind={STATUS[pre.status][0]}>{STATUS[pre.status][1]}</Pill></div>
        <div className="small muted">{pre.question}</div>
        {pre.status === 'done'
          ? <div className="big">Booked {fmtDay(pre.actual)}</div>
          : moveIn && pre.latest
            ? <div className="big">Book by {fmtDay(pre.latest)}</div>
            : <div className="big">Pick a move-in date</div>}
        <div className="tiny muted" style={{ marginTop: 4 }}>The only deadline here is the booking. Nothing after it is fixed until the customer books.</div>
      </section>

      <section className={`journey ${design.status}`}>
        <div className="row between"><h3>{design.label}</h3><Pill kind={STATUS[design.status][0]}>{STATUS[design.status][1]}</Pill></div>
        <div className="small muted">{design.question}</div>
        {design.status === 'done'
          ? <div className="big">Signed off {fmtDay(design.actual)}</div>
          : <div className="big">{design.days} days{moveIn && design.latest ? `, by ${fmtDay(design.latest)}` : ''}</div>}
        {design.status !== 'done' && <div className="tiny muted" style={{ marginTop: 4 }}>
          {design.start ? `From ${fmtDay(design.start)}${design.status === 'next' ? ' if booked now' : ''}, earliest ${fmtDay(design.earliest)}.` : ''} Depends most on how fast the customer decides.
        </div>}
      </section>

      <section className={`journey ${build.status}`}>
        <div className="row between"><h3>{build.label}</h3><Pill kind={STATUS[build.status][0]}>{STATUS[build.status][1]}</Pill></div>
        <div className="small muted">{build.question}</div>
        <div className={`big${build.slipDays > 0 ? ' late' : ''}`}>
          {build.status === 'done' ? `Handed over ${fmtDay(build.actual)}` : build.committed ? `Committed ${fmtDay(build.committedTo)}` : `${p.exception ? '~' : ''}${build.days} days`}
        </div>
        <div className="tiny muted" style={{ marginTop: 4 }}>
          {build.status === 'done' ? '' : build.committed
            ? (build.slipDays > 0 ? `Forecast ${fmtDay(build.earliest)}: ${plural(build.slipDays, 'day')} past the commitment.` : 'Forecast is on or before the commitment.')
            : `Handover ${fmtDay(build.earliest)} at the earliest. The programme is committed the day All-Set-Go is done.`}
        </div>
      </section>
    </div>
  );
}

function HowItAdds({ p }) {
  const top = Math.max(p.buckets[p.buckets.length - 1], p.required) + 6;
  const at = (d) => `${(d / top) * 100}%`;
  const edges = [0, ...p.buckets];
  return (
    <section className="card">
      <h3 style={{ marginBottom: 4 }}>{p.exception ? `Beyond the ${p.buckets[2]}-day programme` : `${p.days}-day programme`}</h3>
      <p className="small muted" style={{ marginBottom: 8 }}>
        {p.exception
          ? `This work needs about ${p.days} days from All-Set-Go to ${p.endsAt === 'handover' ? 'handover' : 'installation done'}. No standard programme covers it, so it needs an explicit estimate from the project manager.`
          : `The smallest of ${p.buckets.join(' / ')} days that covers the work plus what is held back for risk${p.spare === 0 ? '. There is no spare: any more work moves it to the next programme' : `, with ${plural(p.spare, 'day')} spare`}.`}
      </p>
      <div className="scale" aria-hidden="true">
        {p.buckets.map((b, i) => <div key={b} className={`band${!p.exception && b === p.bucket ? ' on' : ''}`} style={{ left: at(edges[i]), width: at(b - edges[i]) }} />)}
        {p.buckets.map((b) => <div key={b} className="tick" style={{ left: at(b) }}>{b}</div>)}
        <div className="mark" style={{ left: at(p.required) }}><span>{num(p.required)}</span></div>
      </div>
      <div className="sum">
        <span>The work, in sequence</span><b className="num">{p.natural} days</b>
        {p.risk.items.map((i) => (
          <Fragment key={i.id}><span className="muted">+ {i.label}</span><span className="num muted">{num(i.days)} days</span></Fragment>
        ))}
        <span className="tot">Needs</span><span className="tot num">{p.required} days</span>
      </div>
      <p className="tiny muted" style={{ marginTop: 12 }}>
        The work in sequence is the task chain from All-Set-Go to {p.endsAt === 'handover' ? 'handover' : 'installation done'}: production and dispatch, each crew in turn with a day for the hand-off between crews, custom items made off-site, QC and handover. Price does not enter it.
      </p>
    </section>
  );
}

function WhoIsOnSite({ p }) {
  const { mix } = p;
  const c = mix.custom;
  const crews = mix.teams.filter((t) => t.coordinates);
  const install = mix.teams.find((t) => t.id === 'install');
  return (
    <section className="card">
      <h3 style={{ marginBottom: 4 }}>{mix.outside === 0 ? 'Only our own install team on site' : `${mix.outside} outside ${mix.outside === 1 ? 'crew' : 'crews'} on site, as well as our install team`}</h3>
      <p className="small muted" style={{ marginBottom: 8 }}>
        {Math.round(mix.modularShare * 100)}% of the quote is modular, {Math.round(mix.customShare * 100)}% custom work, {plural(mix.trades, 'other trade')}, {plural(mix.fittedRooms, 'room')} with fitted furniture.
      </p>
      {install && <div className="crew"><span><b>{install.label}</b><div className="tiny muted">Modular work and anything made in our factory</div></span><span /></div>}
      {crews.map((t) => (
        <div key={t.id} className="crew"><span><b>{t.label}</b><div className="tiny muted">{plural(t.lines, 'line')}</div></span><span className="num small">{inrShort(t.value)}</span></div>
      ))}
      {c.factory.count + c.site.count + c.vendor.count > 0 && (
        <div className="note" style={{ marginTop: 12 }}>
          <b>Custom work</b>
          {c.factory.count > 0 && <div>Made in a factory, then fitted: {plural(c.factory.count, 'line')}, {inrShort(c.factory.value)}. Runs beside production.</div>}
          {c.vendor.count > 0 && <div>Made off-site by a vendor to size (doors and windows): {plural(c.vendor.count, 'line')}, {inrShort(c.vendor.value)}.</div>}
          {c.site.count > 0 && <div>Built on site: {plural(c.site.count, 'line')}, {inrShort(c.site.value)}. Sits on the site path after the modular work. Where a line is made can be changed in Scope review.</div>}
        </div>
      )}
    </section>
  );
}

const CONTRACT_TEXT = {
  covered: 'The work mix is expected to keep this.',
  at_risk: 'The work mix puts this at risk once the risk allowance is counted.',
  will_miss: 'The work in sequence already runs past this.',
  no_guarantee: 'No guarantee: the T&C gives an estimated timeline for this kind of work.',
};

function Contract({ p, tier }) {
  const k = p.contract;
  return (
    <section className="card">
      <h3 style={{ marginBottom: 4 }}>What the quote promises</h3>
      <div className="row" style={{ gap: 8, marginBottom: 8 }}>
        <Tier tier={tier} long />
        {k.days && <Pill>{k.days} days to installation done</Pill>}
      </div>
      <p className="small" style={{ marginBottom: 8 }}>{CONTRACT_TEXT[k.status]}</p>
      <div className="sum">
        <span className="muted">The T&C counts to</span><span>installation done</span>
        <span className="muted">The work to installation done</span><span className="num">{k.naturalDays} days{k.riskDays ? `, + ${k.riskDays} risk` : ''}</span>
        {k.days && <><span className="muted">The quote promises</span><span className="num">{k.days} days</span></>}
        {k.exposureDays > 0 && <><span className="muted">Possible delay</span><b className="num" style={{ color: 'var(--crimson)' }}>{plural(k.exposureDays, 'day')}, about ₹{(k.exposure).toLocaleString('en-IN')} in penalty</b></>}
      </div>
      <p className="tiny muted" style={{ marginTop: 12 }}>
        The dates in this plan follow the {p.exception ? 'estimated' : `${p.days}-day`} programme, not the quote's tier. Where the two differ, look at the quote's promise before sign-off.
      </p>
    </section>
  );
}

function Levers({ p }) {
  const first = p.buckets[0];
  return (
    <section className="card">
      <h3 style={{ marginBottom: 4 }}>What would shorten it</h3>
      {p.levers.length === 0 ? (
        <p className="small muted">{!p.exception && p.bucket === first ? `Already the shortest programme (${first} days).` : 'No single crew taken out of the scope changes the days needed.'}</p>
      ) : (
        <>
          <p className="small muted" style={{ marginBottom: 8 }}>Taking crews' work out of the scope, to show what the work mix costs. It is not a suggestion to drop it.</p>
          {p.levers.map((l) => {
            const moves = l.exceptionAfter ? p.exception && l.daysAfter < p.days : l.bucketAfter < (p.bucket ?? Infinity);
            return (
              <div key={l.team} className="crew">
                <span><b>{l.team === 'all' ? 'Only the modular work' : `Without the ${l.label.toLowerCase()}`}</b><div className="tiny muted">{plural(l.lines, 'line')} · {inrShort(l.value)}</div></span>
                <span className="num small" style={{ textAlign: 'right' }}>{plural(l.daysSaved, 'day')} less<div className="tiny" style={moves ? { color: 'var(--royal)', fontWeight: 700 } : { color: 'var(--text-2)' }}>{l.exceptionAfter ? `still beyond ${p.buckets[2]} days` : `${moves ? 'moves to' : 'stays'} the ${l.bucketAfter}-day programme`}</div></span>
              </div>
            );
          })}
        </>
      )}
    </section>
  );
}
