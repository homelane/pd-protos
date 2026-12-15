import { fmtDay } from '../../lib.js';
import { Icon } from '../../ui.jsx';

export default function Verdict({ plan, moveIn, onUseEarliest }) {
  const m = Object.fromEntries(plan.milestones.map((x) => [x.id, x]));
  const tight = plan.feasible && plan.slackDays !== null && plan.slackDays <= 3;
  const cls = plan.verdict.status === 'at_risk' ? 'at_risk' : tight ? 'tight' : '';
  const booked = m.booking?.done;
  const r2pDone = m.r2p?.done;
  return (
    <section className={`verdict ${cls}`} aria-live="polite">
      <div style={{ color: cls === 'at_risk' ? 'var(--crimson)' : cls === 'tight' ? 'var(--orange)' : 'var(--royal)' }}>
        <Icon name={cls === 'at_risk' ? 'alert' : cls === 'tight' ? 'clock' : 'check'} size={32} />
      </div>
      <div>
        <div className="headline">{plan.verdict.headline}</div>
        <div className="small" style={{ marginTop: 2 }}>{plan.verdict.detail}</div>
        {plan.verdict.status === 'at_risk' && (
          <button type="button" className="btn sm" style={{ marginTop: 10 }} onClick={onUseEarliest}>Plan for {fmtDay(plan.earliestMoveIn)} instead</button>
        )}
        <div className="tiny muted" style={{ marginTop: 6 }}>
          {plan.programme.exception
            ? `Needs about ${plan.programme.days} days from All-Set-Go to ${plan.window.endsAt === 'handover' ? 'handover' : 'installation done'}: beyond the ${plan.programme.buckets[2]}-day programme, so it needs an explicit estimate`
            : `${plan.programme.days}-day programme from All-Set-Go to ${plan.window.endsAt === 'handover' ? 'handover' : 'installation done'}, worked out from the work mix`}
          {' · '}quote's T&C: Type {plan.tier}{plan.programme.contract.days ? `, ${plan.programme.contract.days} days to installation done` : ', no guarantee'}
          {!plan.window.applied && ' · planning on task durations only'}
          {' · '}planned as of {fmtDay(plan.today)}
        </div>
      </div>
      <div className="facts">
        {!booked
          ? <Fact k="Book by" v={moveIn ? fmtDay(m.booking.latest) : '·'} late={m.booking?.overdue} />
          : <Fact k="Booked" v={fmtDay(m.booking.actual)} />}
        {!r2pDone
          ? <Fact k="All-Set-Go by" v={moveIn ? fmtDay(m.r2p.latest) : '·'} late={m.r2p?.overdue} />
          : <Fact k="All-Set-Go" v={fmtDay(m.r2p.actual)} />}
        <Fact k="Material at site" v={fmtDay(m.delivery?.earliest)} />
        <Fact k="Earliest move-in" v={fmtDay(plan.earliestMoveIn)} />
      </div>
    </section>
  );
}
const Fact = ({ k, v, late }) => (
  <div className="fact"><div className="v" style={late ? { color: 'var(--crimson)' } : undefined}>{v}</div><div className="k">{k}</div></div>
);
