import { useState } from 'react';

type Item = {
  file: 'facts' | 'studios' | 'people' | 'rates' | 'designs' | 'persona-rules' | 'flow-rules' | 'readiness-rules';
  id: string;
  group: string;
  label: string;
  display: string;
  source: string;
  sourceUrl?: string;
  note?: string;
  detail?: string[];
  status: 'awaiting' | 'approved' | 'needs-fix';
  approvedBy?: string;
  approvedOn?: string;
  candidates?: { display: string; source: string }[];
  gated?: boolean;
  usedOn?: number;
};

// PD's approval queue. Each click writes the data file; pages pick it up.
export default function FactsReview({ items: initial }: { items: Item[] }) {
  const [items, setItems] = useState(initial);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(it: Item, action: 'approve' | 'needs-fix' | 'reset') {
    setBusy(it.id);
    setError(null);
    const display = it.candidates ? pick[it.id] ?? it.display : undefined;
    const r = await fetch('/api/facts', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ file: it.file, id: it.id, action, display }) });
    const j = await r.json();
    setBusy(null);
    if (!r.ok) return setError(j.error ?? 'Could not save');
    setItems(items.map((x) => (x.file === it.file && x.id === it.id ? { ...x, ...j.record, file: x.file, gated: x.gated } : x)));
  }

  const ORDER = ['Brand', 'Promise', 'Timeline', 'Payments', 'Pricing rules', 'Tiers', 'Studios', 'People', 'Gated prices', 'Flow rules'];
  const groups = [...new Set(items.map((i) => i.group))].sort((a, b) => (ORDER.indexOf(a) + 99) % 99 - (ORDER.indexOf(b) + 99) % 99);
  const inGroup = (g: string) => items.filter((i) => i.group === g).sort((a, b) => Number(Boolean(b.candidates)) - Number(Boolean(a.candidates)));
  const counts = { approved: items.filter((i) => i.status === 'approved').length, total: items.length };

  return (
    <div>
      <p className="lede">{counts.approved} of {counts.total} approved. Approving writes the value, your name and today's date into the data file, and every page, answer and structured-data block that uses it updates.</p>
      {error && <p className="notice" role="alert">{error}</p>}
      {groups.map((g) => (
        <section key={g} style={{ marginTop: 32 }}>
          <h2>{g}</h2>
          <div className="grid-2">
            {inGroup(g).map((it) => (
              <article className={`card${it.status === 'approved' ? '' : ' emph'}`} key={it.file + it.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'start' }}>
                  <h3 style={{ margin: 0 }}>{it.label}</h3>
                  <span className={`pill ${it.status}`}>{it.status === 'approved' ? `Approved by ${it.approvedBy}, ${it.approvedOn}` : it.status === 'needs-fix' ? 'Needs fix' : 'Awaiting PD'}</span>
                </div>
                {it.gated && <p style={{ margin: '8px 0 0' }}><span className="pill gated">Gated: shown only after the phone number</span></p>}
                {!it.candidates && <p style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--heading)', margin: '10px 0 4px' }}>{it.display}</p>}
                {it.candidates && (
                  <fieldset style={{ border: 0, padding: 0, margin: '10px 0' }}>
                    <legend className="meta">Sources disagree. Pick the right value:</legend>
                    {it.candidates.map((c) => (
                      <label key={c.display} style={{ display: 'flex', gap: 8, alignItems: 'start', margin: '6px 0' }}>
                        <input type="radio" name={`c-${it.id}`} checked={(pick[it.id] ?? it.display) === c.display} onChange={() => setPick({ ...pick, [it.id]: c.display })} />
                        <span><b>{c.display}</b> <span className="meta">{c.source}</span></span>
                      </label>
                    ))}
                  </fieldset>
                )}
                {it.detail && <ul>{it.detail.map((d) => <li key={d}>{d}</li>)}</ul>}
                {it.note && <p className="meta">{it.note}</p>}
                <p className="meta">Source: {it.sourceUrl ? <a href={it.sourceUrl}>{it.source}</a> : it.source}{it.usedOn ? ` · used on ${it.usedOn} page${it.usedOn === 1 ? '' : 's'}` : ''}</p>
                <div className="btn-row">
                  {it.status !== 'approved' && <button className="btn btn-primary" disabled={busy === it.id} onClick={() => act(it, 'approve')}>Approve</button>}
                  {it.status !== 'needs-fix' && <button className="btn btn-secondary" disabled={busy === it.id} onClick={() => act(it, 'needs-fix')}>Needs fix</button>}
                  {it.status !== 'awaiting' && <button className="btn btn-secondary" disabled={busy === it.id} onClick={() => act(it, 'reset')}>Reset</button>}
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
