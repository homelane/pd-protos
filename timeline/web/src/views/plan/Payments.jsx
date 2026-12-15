import { fmtDay, inr } from '../../lib.js';
import { Status } from '../../ui.jsx';

export default function Payments({ plan }) {
  return (
    <div className="card flush" style={{ overflow: 'hidden' }}>
      <table className="zebra">
        <thead><tr><th>Stage</th><th className="r">Amount</th><th className="r">Paid by then</th><th>Due by</th><th>Earliest</th><th>Unlocks</th><th>Status</th></tr></thead>
        <tbody>
          {plan.payments.map((p) => (
            <tr key={p.stage} className={p.done ? 'is-done' : p.overdue ? 'is-late' : ''}>
              <td><b>{p.stage}</b></td>
              <td className="r num">{inr(p.amount)}</td>
              <td className="r num">{p.woodworkPct}%{p.decorPct && p.decorPct !== p.woodworkPct ? ` / ${p.decorPct}%` : ''}</td>
              <td className="num nowrap"><b>{fmtDay(p.dueLatest)}</b></td>
              <td className="num nowrap muted">{fmtDay(p.dueEarliest)}</td>
              <td className="small">{p.unlocks}</td>
              <td>{p.done ? <Status done /> : <Status late={p.overdue} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="tiny muted" style={{ padding: '10px 14px' }}>Amounts and percentages come from the quote's Payment Options table (woodwork / décor services). Due dates are the latest dates that keep the move-in date.</p>
    </div>
  );
}
