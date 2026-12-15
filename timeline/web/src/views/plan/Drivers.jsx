import { fmtDay, inrShort, plural, joinRooms } from '../../lib.js';
import { Tier, TIER_TEXT } from '../../ui.jsx';

export default function Drivers({ plan }) {
  const { drivers, window: win } = plan;
  const chain = plan.tasks.filter((t) => t.driving);
  const each = drivers?.each ?? [];
  return (
    <div className="grid two">
      <section className="card">
        <h3 style={{ marginBottom: 8 }}>Why the quote is Type {plan.tier}</h3>
        <p className="small muted" style={{ marginBottom: 12 }}>
          {plan.tier === 'A'
            ? 'Nothing in this quote falls outside the 45-day guarantee.'
            : `The quote takes the slowest tier among its lines. These put it at Type ${plan.tier} (${TIER_TEXT[plan.tier]}).`}
        </p>
        {each.map((d) => (
          <div key={d.id} className="driver">
            <Tier tier={d.tier} />
            <div>
              <div><b>{d.label}</b>{d.count > 0 && <span className="small muted"> · {plural(d.count, 'line')} · {inrShort(d.value)}</span>}</div>
              {d.rooms.length > 0 && <div className="small muted">{d.rooms.join(', ')}</div>}
              <div className="tiny muted" style={{ marginTop: 2 }}>{d.tc}</div>
              <div className="tiny" style={{ marginTop: 4 }}>For the customer: <i>"{sentence(d)}"</i></div>
            </div>
            <div className={`save${d.daysSaved > 0 ? '' : ' zero'}`} title="Days the earliest move-in would move if this alone came out of the quote">
              {d.daysSaved > 0 ? `${d.daysSaved} days` : 'no change alone'}
            </div>
          </div>
        ))}
        {(drivers?.groups ?? []).map((g) => (
          <div key={g.id} className="note" style={{ marginTop: 12 }}>
            <b>{g.label}:</b> earliest move-in {fmtDay(g.earliestMoveIn)}, {g.daysSaved > 0 ? `${plural(g.daysSaved, 'day')} sooner` : 'no sooner'} (Type {g.tierAfter}).
          </div>
        ))}
      </section>
      <section className="card">
        <h3 style={{ marginBottom: 8 }}>The chain that sets the earliest move-in</h3>
        <p className="small muted" style={{ marginBottom: 12 }}>
          {plan.windowBinding
            ? `The programme is the binding link: handover is ${win.days} days after All-Set-Go, though the work in sequence takes ${plan.programme.natural}. Dispatch is timed for it, so installation, QC and handover run straight through; the room left for this work mix's risk sits before dispatch.`
            : 'The work itself is the binding link: the task chain below runs longer than the programme.'}
        </p>
        <ol style={{ margin: 0, paddingLeft: 20 }}>
          {chain.map((t) => (
            <li key={t.id} style={{ padding: '4px 0' }}>
              <span className="small"><b>{t.short || t.label}</b> <span className="muted num">{t.done ? `done ${fmtDay(t.actual)}` : fmtDay(t.earliest)}</span></span>
              {!t.done && t.earliestReason && <div className="tiny muted">{t.earliestReason}</div>}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

// Plain words for the customer: what the item does, never the trade name.
function sentence(d) {
  const where = d.rooms.length ? ` in ${joinRooms(d.rooms)}` : '';
  const what = d.customerText ? d.customerText.charAt(0).toUpperCase() + d.customerText.slice(1) : d.label;
  const adds = d.daysSaved > 0 ? `, and adds about ${d.daysSaved} days` : '';
  if (d.tier === 'C') return `${what}${where} has no fixed timeline, so its dates are an estimate${adds}.`;
  return `${what}${where} takes a little longer to arrange${d.daysSaved > 0 ? `, about ${d.daysSaved} days` : ''}.`;
}
