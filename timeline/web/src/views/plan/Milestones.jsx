import { fmtDay, plural } from '../../lib.js';
import { Source, Status } from '../../ui.jsx';

export default function Milestones({ plan, role }) {
  const planner = role === 'planner';
  return (
    <div className="card flush">
      <div className="ms head">
        <span>{planner ? 'Expected' : 'Latest by'}</span><span>Step</span><span>{planner ? 'Latest by' : 'Earliest possible'}</span><span>Status</span>
      </div>
      {plan.milestones.map((m) => {
        const late = !m.done && (m.overdue || m.slack < 0);
        const primary = m.done ? m.actual : planner ? m.earliest : m.latest;
        const secondary = planner ? m.latest : m.earliest;
        return (
          <div key={m.id} className={`ms${m.driving && !m.done ? ' driving' : ''}${late ? ' late' : ''}`}>
            <div>
              <div className={`date${m.done ? ' done' : late && !planner ? ' late' : ''}`}>{fmtDay(primary)}</div>
              {m.done && <div className="tiny muted">done</div>}
              {!m.done && m.overdue && !planner && <div className="tiny" style={{ color: 'var(--crimson)' }}>already past</div>}
            </div>
            <div>
              <div className="what">{m.label}{m.estimate && <span className="pill warn" style={{ marginLeft: 8 }}>estimate</span>}</div>
              {!m.done && <div className="why">{planner ? m.earliestReason : m.latestReason} <Source source={m.source} /></div>}
            </div>
            <div className="alt">{m.done ? '' : fmtDay(secondary)}{!m.done && <div className="tiny">{planner ? m.latestReason ? 'to keep the move-in date' : '' : m.earliestReason}</div>}</div>
            <div>{m.done ? <Status done /> : <Status late={late} tight={!late && m.slack <= 3} />}{!m.done && <div className="tiny muted num" style={{ marginTop: 4 }}>{m.slack >= 0 ? `${plural(m.slack, 'day')} spare` : `${plural(-m.slack, 'day')} short`}</div>}</div>
          </div>
        );
      })}
    </div>
  );
}
