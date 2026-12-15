import { useState, useRef } from 'react';
import { api, useAsync, href, go, fmtDayYear, fmtDay, titleCase } from '../lib.js';
import { Icon, Loading, ErrorBox, Pill, Tier } from '../ui.jsx';

const STAGE_KIND = { alignment: 'royal', design: 'warn', production: 'done' };

export default function Home() {
  const [q, setQ] = useState('');
  const customers = useAsync(() => api.customers(q), [q]);
  const saved = useAsync(() => api.plans(), []);

  return (
    <main className="page">
      <div className="stack" style={{ marginBottom: 32 }}>
        <h1 style={{ color: 'var(--crimson)' }}>Plan a home back from its move-in date</h1>
        <p className="muted" style={{ maxWidth: 720 }}>
          Pick a customer and a quote. Give the day they want to move in. You get the date each step has to happen by, from booking to handover, and whether the date can be met from today.
        </p>
      </div>

      <div className="grid side">
        <section className="card flush" aria-labelledby="find">
          <div style={{ padding: '20px 24px 12px' }}>
            <h2 id="find">Find a customer</h2>
            <p className="small muted">Quotes come from the quote backend (a mock of SpaceCraft and the OMS in this prototype).</p>
            <div className="row" style={{ marginTop: 12 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <span style={{ position: 'absolute', left: 12, top: 12, color: 'var(--grey-text)' }}><Icon name="search" /></span>
                <input
                  type="search" aria-label="Customer ID, name or property" placeholder="Customer ID, name or property, e.g. Ben-T-3020000099"
                  value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%', paddingLeft: 38 }}
                />
              </div>
            </div>
          </div>
          <div className={customers.loading && customers.data ? 'loading-frame' : ''}>
            {customers.loading && !customers.data && <div style={{ padding: 24 }}><Loading /></div>}
            <ErrorBox error={customers.error} />
            {customers.data?.customers.length === 0 && <div className="empty">No customer matches "{q}". Try the customer ID printed on the quote.</div>}
            {customers.data?.customers.map((c) => (
              <a key={c.customerId} className="cust" href={href(`/customer/${c.customerId}`)}>
                <div>
                  <div className="row wrap" style={{ gap: 10 }}>
                    <span className="name">{titleCase(c.name)}</span>
                    <span className="small muted num">Customer ID {c.customerId}</span>
                  </div>
                  <div className="small muted">{c.property?.name} · {c.property?.config} · {c.property?.city}</div>
                  <div className="row wrap" style={{ gap: 8, marginTop: 6 }}>
                    <Pill kind={STAGE_KIND[c.stage] ?? ''}>{c.stageLabel}</Pill>
                    {c.moveInDate && <span className="small muted">Move-in on file: <b className="num" style={{ color: 'var(--black)' }}>{fmtDayYear(c.moveInDate)}</b>{c.moveInReason ? ` (${c.moveInReason.toLowerCase()})` : ''}</span>}
                  </div>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <span className="small muted">{c.quoteCount} quote{c.quoteCount === 1 ? '' : 's'}</span>
                  <Icon name="chev" />
                </div>
              </a>
            ))}
          </div>
        </section>

        <aside className="stack">
          <Upload />
          <section className="card">
            <div className="row between" style={{ marginBottom: 8 }}>
              <h3>Saved plans</h3>
              <a className="small" href={href('/plans')}>All</a>
            </div>
            {saved.loading && !saved.data && <Loading lines={2} />}
            {saved.data?.plans.length === 0 && <p className="small muted">Plans you save show here, so you can re-run them as the dates move.</p>}
            {saved.data?.plans.slice(0, 4).map((p) => (
              <a key={p.id} href={href(`/customer/${p.customerId}/plan/${p.quoteUuid}`, { moveIn: p.moveIn, saved: p.id })} className="cust" style={{ padding: '10px 0', gridTemplateColumns: '1fr auto' }}>
                <div>
                  <div className="name small">{p.name}</div>
                  <div className="tiny muted">Move-in {fmtDay(p.moveIn)} · last run {fmtDay(p.lastRun?.today)}</div>
                </div>
                {p.lastRun && <Tier tier={p.lastRun.tier} />}
              </a>
            ))}
          </section>
        </aside>
      </div>
    </main>
  );
}

function Upload() {
  const [over, setOver] = useState(false);
  const [state, setState] = useState({ busy: false, error: null });
  const input = useRef(null);
  const send = async (file) => {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name)) { setState({ busy: false, error: new Error('Choose the quotation PDF downloaded from SpaceCraft.') }); return; }
    setState({ busy: true, error: null });
    try {
      const r = await api.upload(file);
      go(`/customer/${r.quote.customerId}/plan/${r.quote.quoteUuid}`, r.customer?.moveInDate ? { moveIn: r.customer.moveInDate } : undefined);
    } catch (error) { setState({ busy: false, error }); }
  };
  return (
    <section className="card">
      <h3 style={{ marginBottom: 4 }}>Or upload a quotation PDF</h3>
      <p className="small muted" style={{ marginBottom: 12 }}>For a quote that isn't in the system yet. It is read here and kept only if you save a plan.</p>
      <div
        className={`drop${over ? ' over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); send(e.dataTransfer.files?.[0]); }}
      >
        {state.busy ? (
          <p className="small"><b>Reading the quote…</b><br /><span className="muted">Rooms, modules, services and payment terms</span></p>
        ) : (
          <>
            <p className="small muted" style={{ marginBottom: 10 }}>Drop the PDF here</p>
            <button type="button" className="btn sm" onClick={() => input.current?.click()}><Icon name="upload" />Choose PDF</button>
          </>
        )}
        <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => send(e.target.files?.[0])} />
      </div>
      {state.error && <div style={{ marginTop: 12 }}><ErrorBox error={state.error} /></div>}
    </section>
  );
}

