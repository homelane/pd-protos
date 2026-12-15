import { fmtDay } from '../../lib.js';
import { Icon, Status } from '../../ui.jsx';

export default function Todos({ plan }) {
  const icon = { payment: 'rupee', site: 'user', meeting: 'clock', customer_scope: 'alert' };
  return (
    <div className="card flush">
      {plan.todos.map((t, i) => (
        <div key={i} className="ms" style={{ gridTemplateColumns: '150px minmax(0,1fr) 150px 110px' }}>
          <div className={`date${t.done ? ' done' : t.overdue ? ' late' : ''}`}>{fmtDay(t.dueLatest)}</div>
          <div className="row top" style={{ gap: 10 }}>
            <span style={{ color: 'var(--royal)', marginTop: 2 }}><Icon name={icon[t.kind] || 'check'} /></span>
            <span>{t.text}</span>
          </div>
          <div className="alt">{t.done ? '' : `from ${fmtDay(t.dueEarliest)}`}</div>
          <div>{t.done ? <Status done /> : <Status late={t.overdue} />}</div>
        </div>
      ))}
    </div>
  );
}
