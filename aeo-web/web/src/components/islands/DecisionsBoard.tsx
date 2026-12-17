import { useState } from 'react';

type Decision = {
  id: string;
  question: string;
  why: string;
  affects: string;
  options: { id: string; label: string }[];
  recommendation: string;
  recommendationWhy: string;
  status: 'open' | 'decided' | 'parked';
  decision?: string;
  decidedBy?: string;
  decidedOn?: string;
  note?: string;
};

// Decisions waiting for PD's go-ahead. Each answer is recorded with his name and date.
export default function DecisionsBoard({ decisions: initial }: { decisions: Decision[] }) {
  const [items, setItems] = useState(initial);
  const [pick, setPick] = useState<Record<string, string>>(Object.fromEntries(initial.map((d) => [d.id, d.decision ?? d.recommendation])));
  const [note, setNote] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  async function send(id: string, body: object) {
    setError(null);
    const r = await fetch('/api/decisions', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, ...body }) });
    const j = await r.json();
    if (!r.ok) return setError(j.error ?? 'Could not save');
    setItems(items.map((d) => (d.id === id ? j.decision : d)));
  }

  const open = items.filter((d) => d.status === 'open');
  const done = items.filter((d) => d.status === 'decided');
  const parked = items.filter((d) => d.status === 'parked');

  const card = (d: Decision) => {
    const chosen = d.options.find((o) => o.id === d.decision);
    return (
      <article className={`card${d.status === 'open' ? ' emph' : ''}`} key={d.id}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'start' }}>
          <h3 style={{ margin: 0 }}>{d.question}</h3>
          <span className={`pill ${d.status === 'decided' ? 'approved' : 'awaiting'}`}>{d.status === 'open' ? 'Needs your go-ahead' : d.status === 'parked' ? 'Parked' : `Decided by ${d.decidedBy}, ${d.decidedOn}`}</span>
        </div>
        <p style={{ marginTop: 10 }}>{d.why}</p>
        <p className="meta">Affects: {d.affects}</p>
        {d.status === 'parked' ? (
          <>
            <p className="meta">{d.note}</p>
            <button className="btn btn-secondary" onClick={() => send(d.id, { action: 'reopen' })}>Bring it back now</button>
          </>
        ) : d.status === 'decided' ? (
          <>
            <p><b>Decision:</b> {chosen?.label}{d.note ? `. ${d.note}` : ''}</p>
            <button className="btn btn-secondary" onClick={() => send(d.id, { action: 'reopen' })}>Reopen</button>
          </>
        ) : (
          <>
            <fieldset style={{ border: 0, padding: 0, margin: '8px 0' }}>
              <legend className="sr-only">{d.question}</legend>
              {d.options.map((o) => (
                <label key={o.id} style={{ display: 'flex', gap: 8, alignItems: 'start', margin: '8px 0' }}>
                  <input type="radio" name={`d-${d.id}`} checked={pick[d.id] === o.id} onChange={() => setPick({ ...pick, [d.id]: o.id })} />
                  <span>{o.label}{o.id === d.recommendation && <span className="pill approved" style={{ marginLeft: 8 }}>Recommended</span>}</span>
                </label>
              ))}
            </fieldset>
            <p className="meta">Why we recommend it: {d.recommendationWhy}</p>
            <div className="field">
              <label htmlFor={`n-${d.id}`}>Note (optional)</label>
              <input id={`n-${d.id}`} value={note[d.id] ?? ''} onChange={(e) => setNote({ ...note, [d.id]: e.target.value })} />
            </div>
            <button className="btn btn-primary" onClick={() => send(d.id, { option: pick[d.id], note: note[d.id] })}>Record decision</button>
          </>
        )}
      </article>
    );
  };

  return (
    <div>
      {error && <p className="notice" role="alert">{error}</p>}
      <p className="lede">{open.length} waiting for you, {done.length} decided{parked.length ? `, ${parked.length} parked until you take this to the team` : ''}.</p>
      <div className="grid-2">{open.map(card)}</div>
      {parked.length > 0 && (
        <>
          <h3 style={{ marginTop: 28 }}>Parked until you take this to the team</h3>
          <div className="grid-2">{parked.map(card)}</div>
        </>
      )}
      {done.length > 0 && (
        <>
          <h3 style={{ marginTop: 28 }}>Decided</h3>
          <div className="grid-2">{done.map(card)}</div>
        </>
      )}
    </div>
  );
}
