import { formatINR } from '@sku/core';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type StoreRow, type StoreSummary } from '../lib/api';

const fmt = (d: string | null) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '');

/** The HomeLane Store as a source (PD, 20 Oct 2026): its Spacecraft collection read into SKU Creator, and ready-made SKUs
 *  made from it in bulk, each at the store's size and selling price, citing its page. The Category team approves them. */
export function Store() {
  const [d, setD] = useState<StoreSummary | null>(null);
  const [rows, setRows] = useState<StoreRow[]>([]);
  const [f, setF] = useState<{ q: string; section: string; state: '' | 'made' | 'new' | 'skipped' }>({ q: '', section: '', state: '' });
  const [error, setError] = useState<string | null>(null);
  const load = () => api.storeSummary().then(setD).catch((e) => setError((e as Error).message));
  useEffect(() => { void load(); }, []);
  useEffect(() => { if (!d?.job.running) return; const t = setInterval(load, 3000); return () => clearInterval(t); }, [d?.job.running]);
  useEffect(() => {
    const t = setTimeout(() => { api.storeRows({ q: f.q || undefined, section: f.section || undefined, state: f.state || undefined, limit: 200 }).then(setRows).catch((e) => setError((e as Error).message)); }, 200);
    return () => clearTimeout(t);
  }, [f, d?.job.finished_at]);
  if (!d) return <div className="page wide"><p className="muted">{error ?? 'Loading the store...'}</p></div>;
  const run = (p: Promise<unknown>) => p.then(load).catch((e) => setError((e as Error).message));
  const total = d.by.reduce((a, r) => a + r.n, 0), sized = d.by.reduce((a, r) => a + r.sized, 0), made = d.by.reduce((a, r) => a + r.made, 0), live = d.by.reduce((a, r) => a + r.live, 0);
  const read = d.by.map((r) => r.read_at).filter(Boolean).sort().pop() ?? null;
  const j = d.job;

  return (
    <div className="page wide">
      <div className="cat-head">
        <div>
          <h1>HomeLane Store <span className="nav-tag">source</span></h1>
          <p className="muted">The store&apos;s Spacecraft collection, read from homelanestore.com{read ? ` on ${fmt(read)}` : ''}: each product and size option with its brand, selling price, MRP and stated size. Make SKUs makes a ready-made SKU of each with a size and no SKU yet, in our category, drawn at the store&apos;s size, priced at its selling price and citing its page, and sends it for Category check. Wallpapers, curtains, mattresses, headboards and services are not read.</p>
        </div>
        <div className="cat-head-side">
          <button className="btn small ghost" disabled={j.running} onClick={() => void run(api.storeRead(null))}>Read the store again</button>
          <button className="btn small" disabled={j.running || !total} onClick={() => void run(api.storeMake({ send: true }))}>Make SKUs and send them</button>
        </div>
      </div>
      <div className="kpi-strip">
        <div className="kpi"><span className="kpi-n">{total.toLocaleString('en-IN')}</span><span className="kpi-label">Read</span><span className="kpi-sub">products and size options</span></div>
        <div className="kpi"><span className="kpi-n">{sized.toLocaleString('en-IN')}</span><span className="kpi-label">With a size</span><span className="kpi-sub">{total - sized} state none</span></div>
        <div className="kpi ok"><span className="kpi-n">{made.toLocaleString('en-IN')}</span><span className="kpi-label">SKUs made</span><span className="kpi-sub">{live} live</span></div>
        <div className={`kpi ${j.running ? 'act' : ''}`}><span className="kpi-n">{j.running ? `${j.done}/${j.total}` : j.kind ? 'Done' : 'Idle'}</span><span className="kpi-label">{j.kind === 'make' ? 'Making SKUs' : j.kind === 'read' ? 'Reading the store' : 'Jobs'}</span><span className="kpi-sub">{j.note ?? (j.running ? `${j.made} so far` : '')}</span></div>
      </div>
      {error && <p className="bad">{error}</p>}
      {j.errors.length > 0 && <ul className="small std-fails">{j.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
      <table className="tbl">
        <thead><tr><th>Store section</th><th>Our category</th><th className="num">Read</th><th className="num">With a size</th><th className="num">Made</th><th className="num">Live</th><th className="num">Skipped</th><th /></tr></thead>
        <tbody>{d.by.map((r) => (
          <tr key={`${r.section}|${r.category_code}`}>
            <td>{d.sections.find((s) => s.path === r.section)?.label ?? r.section}</td><td><code className="small">{r.category_code}</code></td>
            <td className="num">{r.n}</td><td className="num">{r.sized}</td><td className="num">{r.made || ''}</td><td className="num">{r.live || ''}</td><td className="num">{r.skipped || ''}</td>
            <td><button className="link-btn small" disabled={j.running} onClick={() => void run(api.storeMake({ sections: [r.section], send: true }))}>Make these</button></td>
          </tr>))}</tbody>
      </table>
      {d.why.length > 0 && <p className="small muted">Skipped: {d.why.map((w) => `${w.why} ${w.n}`).join(' · ')}</p>}
      <div className="std-bar">
        <input placeholder="Search name, store SKU or brand" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <select value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })}><option value="">Every section</option>{d.sections.map((s) => <option key={s.path} value={s.path}>{s.label}</option>)}</select>
        {(['', 'new', 'made', 'skipped'] as const).map((s) => <button key={s} className={`chip ${f.state === s ? 'on' : ''}`} onClick={() => setF({ ...f, state: s })}>{s === '' ? 'All' : s === 'new' ? 'Not made' : s === 'made' ? 'Made' : 'Skipped'}</button>)}
      </div>
      <table className="tbl small">
        <thead><tr><th>Product</th><th>Brand</th><th className="num">Price</th><th>Size (mm)</th><th>SKU</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.sku}>
            <td><a href={r.url} target="_blank" rel="noreferrer">{r.name}</a> <span className="muted">{r.sku}</span></td><td>{r.brand}</td>
            <td className="num">{r.price ? formatINR(r.price) : ''}{r.mrp && r.price && r.mrp > r.price ? <div className="muted">MRP {formatINR(r.mrp)}</div> : null}</td>
            <td>{r.w_mm ? `${r.w_mm} x ${r.d_mm} x ${r.h_mm}` : <span className="muted">{r.dims_text ?? 'none stated'}</span>}</td>
            <td>{r.sku_id ? <Link to={`/sku/${r.sku_id}`}>{r.sku_code}</Link> : null} {r.sku_status && r.sku_status !== 'current' ? <span className="muted">{r.sku_status}</span> : null}{r.skipped && !r.sku_id ? <span className="muted">{r.skipped}</span> : null}</td>
          </tr>))}</tbody>
      </table>
    </div>
  );
}
