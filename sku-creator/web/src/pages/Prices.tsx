import { formatINR, HL_CITIES } from '@sku/core';
import { useEffect, useMemo, useState } from 'react';
import { api, type PriceListFull, type PriceQuote } from '../lib/api';
import { useMeta } from '../lib/meta';
import { PageHead } from '../components/PageHead';

const STATUS: Record<PriceListFull['status'], string> = { draft: 'Draft', in_review: 'Waiting for a price owner', published: 'In force', retired: 'Retired' };
const today = () => new Date().toISOString().slice(0, 10);
const fmt = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Price lists by date and city (PD's list, 20 Oct 2026): the price owner sets a city's surcharges and a SKU's own price
 *  from a date; a price owner approves them. The list prices on the SKUs stay the Category team's. */
export function Prices() {
  const meta = useMeta();
  const [d, setD] = useState<Awaited<ReturnType<typeof api.prices>> | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = () => api.prices().then(setD).catch((e) => setError((e as Error).message));
  useEffect(() => { void load(); }, []);
  const run = async (f: () => Promise<PriceListFull>) => {
    setBusy(true); setError(null);
    try { const l = await f(); await load(); setOpen(l.id); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const [draft, setDraft] = useState({ name: '', city: '', from: today() });
  if (!d) return <div className="page wide"><p className="muted">{error ?? 'Loading the price lists...'}</p></div>;
  const n = (s: PriceListFull['status']) => d.lists.filter((l) => l.status === s).length;
  const sel = d.lists.find((l) => l.id === open) ?? null;

  return (
    <div className="page wide">
      <PageHead title="Prices" lede={<>Price lists by city and date. Price owners: {d.owners.map((o) => o.name).join(', ') || 'none yet'}.</>}
        about={<>Each list adds surcharges for a city (or every city) and a SKU&apos;s own price where the city needs one, from the day it takes effect. A price owner approves a list, not the Category check; a city price under its unit&apos;s margin floor is refused. With no list in force, every SKU sells at its list price everywhere.</>} />
      <div className="kpi-strip">
        <div className="kpi ok"><span className="kpi-n">{n('published')}</span><span className="kpi-label">In force</span><span className="kpi-sub">{new Set(d.lists.filter((l) => l.status === 'published').map((l) => l.city ?? 'All India')).size} cities</span></div>
        <div className={`kpi ${n('in_review') ? 'act' : ''}`}><span className="kpi-n">{n('in_review')}</span><span className="kpi-label">Waiting for a price owner</span></div>
        <div className="kpi"><span className="kpi-n">{n('draft')}</span><span className="kpi-label">Drafts</span></div>
        <div className="kpi"><span className="kpi-n">{n('retired')}</span><span className="kpi-label">Retired</span></div>
      </div>
      {error && <p className="bad">{error}</p>}

      <table className="tbl">
        <thead><tr><th>List</th><th>City</th><th>From</th><th>To</th><th>Status</th><th>Surcharges</th><th className="num">Own prices</th><th>Approved</th></tr></thead>
        <tbody>
          {d.lists.map((l) => (
            <tr key={l.id} className={`clickable ${open === l.id ? 'on' : ''}`} onClick={() => setOpen(open === l.id ? null : l.id)}>
              <td><b>{l.name}</b></td><td>{l.city ?? 'All India'}</td><td>{fmt(l.effective_from)}</td><td>{fmt(l.effective_to) || 'until replaced'}</td>
              <td><span className={`chip small ${l.status === 'published' ? 'on' : ''}`}>{STATUS[l.status]}</span></td>
              <td className="small">{l.surcharges.map((s) => `${s.pct ? `+${s.pct}%` : ''}${s.flat ? ` +${formatINR(s.flat)}` : ''} ${s.applies_to === 'all' ? 'all' : s.applies_to}`).join(', ')}</td>
              <td className="num">{l.lines.length || ''}</td><td className="small">{l.approved_by ? `${l.approved_by}, ${fmt(l.approved_at)}` : ''}</td>
            </tr>
          ))}
          {!d.lists.length && <tr><td colSpan={8} className="muted">No price lists yet: every SKU sells at its list price everywhere.</td></tr>}
        </tbody>
      </table>

      <div className="std-bar">
        <input placeholder="New list, e.g. Mumbai, Nov 2026" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        <select value={draft.city} onChange={(e) => setDraft({ ...draft, city: e.target.value })}>
          <option value="">All India</option>{HL_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input type="date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
        <button className="btn small" disabled={busy || !draft.name.trim()} onClick={() => void run(() => api.priceCreate({ name: draft.name.trim(), city: draft.city || null, effective_from: draft.from }))}>New price list</button>
      </div>

      {sel && <ListPanel key={sel.id} l={sel} busy={busy} run={run} categories={meta.categories.map((c) => ({ code: c.code, name: c.name }))} />}
      <PriceCheck />
    </div>
  );
}

function ListPanel({ l, busy, run, categories }: { l: PriceListFull; busy: boolean; run: (f: () => Promise<PriceListFull>) => Promise<void>; categories: { code: string; name: string }[] }) {
  const draft = l.status === 'draft';
  const [sur, setSur] = useState(l.surcharges.map(({ applies_to, pct, flat, reason }) => ({ applies_to, pct, flat, reason })));
  const [line, setLine] = useState({ sku: '', mrp: '', reason: '' });
  const [comment, setComment] = useState('');
  const dirty = useMemo(() => JSON.stringify(sur) !== JSON.stringify(l.surcharges.map(({ applies_to, pct, flat, reason }) => ({ applies_to, pct, flat, reason }))), [sur, l]);
  const num = (v: string) => (v.trim() === '' ? null : Number(v));
  return (
    <section className="card" style={{ marginTop: 12 }}>
      <h2>{l.name} <span className="muted small">{l.city ?? 'All India'} · from {fmt(l.effective_from)}{l.effective_to ? ` to ${fmt(l.effective_to)}` : ''} · {STATUS[l.status]}</span></h2>
      <p className="small muted">Made by {l.created_by}{l.submitted_by ? `, sent by ${l.submitted_by}` : ''}{l.approved_by ? `, approved by ${l.approved_by}` : ''}{l.comment ? `. Note: ${l.comment}` : ''}</p>
      <h3>Surcharges</h3>
      <table className="tbl">
        <thead><tr><th>On</th><th className="num">%</th><th className="num">₹ a unit</th><th>Why</th><th /></tr></thead>
        <tbody>
          {sur.map((s, i) => (
            <tr key={i}>
              <td><select disabled={!draft} value={s.applies_to} onChange={(e) => setSur(sur.map((x, k) => (k === i ? { ...x, applies_to: e.target.value } : x)))}>
                <option value="all">Every SKU</option>{categories.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select></td>
              <td className="num"><input style={{ width: 70 }} disabled={!draft} value={s.pct ?? ''} onChange={(e) => setSur(sur.map((x, k) => (k === i ? { ...x, pct: num(e.target.value) } : x)))} /></td>
              <td className="num"><input style={{ width: 90 }} disabled={!draft} value={s.flat ?? ''} onChange={(e) => setSur(sur.map((x, k) => (k === i ? { ...x, flat: num(e.target.value) } : x)))} /></td>
              <td><input disabled={!draft} value={s.reason} placeholder="labour, access, freight..." onChange={(e) => setSur(sur.map((x, k) => (k === i ? { ...x, reason: e.target.value } : x)))} /></td>
              <td>{draft && <button className="link-btn danger small" onClick={() => setSur(sur.filter((_, k) => k !== i))}>Remove</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {draft && <div className="std-bar">
        <button className="btn small ghost" onClick={() => setSur([...sur, { applies_to: 'all', pct: null, flat: null, reason: '' }])}>Add a surcharge</button>
        <button className="btn small" disabled={busy || !dirty} onClick={() => void run(() => api.priceSurcharges(l.id, sur))}>Save surcharges</button>
      </div>}
      <h3>Own prices</h3>
      <table className="tbl">
        <thead><tr><th>SKU</th><th className="num">List price</th><th className="num">In this list</th><th>Why</th><th /></tr></thead>
        <tbody>
          {l.lines.map((x) => <tr key={x.sku_id}><td><b>{x.code}</b> <span className="small muted">{x.name}</span></td><td className="num">{x.base ? formatINR(x.base) : ''}</td><td className="num">{formatINR(x.mrp)}</td><td className="small">{x.reason}</td>
            <td>{draft && <button className="link-btn danger small" onClick={() => void run(() => api.priceLine(l.id, x.code, 0, null))}>Remove</button>}</td></tr>)}
          {!l.lines.length && <tr><td colSpan={5} className="muted small">None: the surcharges set every price.</td></tr>}
        </tbody>
      </table>
      {draft && <div className="std-bar">
        <input placeholder="SKU code" value={line.sku} onChange={(e) => setLine({ ...line, sku: e.target.value.toUpperCase() })} />
        <input placeholder="Price (₹)" value={line.mrp} onChange={(e) => setLine({ ...line, mrp: e.target.value })} />
        <input placeholder="Why" value={line.reason} onChange={(e) => setLine({ ...line, reason: e.target.value })} />
        <button className="btn small ghost" disabled={busy || !line.sku || !(Number(line.mrp) > 0)} onClick={() => void run(() => api.priceLine(l.id, line.sku, Number(line.mrp), line.reason || null)).then(() => setLine({ sku: '', mrp: '', reason: '' }))}>Set its price</button>
      </div>}
      <div className="std-bar">
        {draft && <button className="btn small" disabled={busy || dirty} onClick={() => void run(() => api.priceStep(l.id, 'submit'))}>Send for approval</button>}
        {l.status === 'in_review' && <>
          <input placeholder="Note (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
          <button className="btn small" disabled={busy} onClick={() => void run(() => api.priceStep(l.id, 'publish', comment))}>Approve: in force from {fmt(l.effective_from)}</button>
          <button className="btn small ghost" disabled={busy} onClick={() => void run(() => api.priceStep(l.id, 'send-back', comment || 'Sent back'))}>Send back</button>
        </>}
        {(l.status === 'published' || draft) && <button className="link-btn danger small" disabled={busy} onClick={() => { const why = window.prompt('Why retire it?'); if (why) void run(() => api.priceStep(l.id, 'retire', why)); }}>Retire</button>}
      </div>
    </section>
  );
}

function PriceCheck() {
  const [q, setQ] = useState({ sku: '', city: '', on: today() });
  const [r, setR] = useState<PriceQuote | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <section className="card" style={{ marginTop: 12 }}>
      <h3>A SKU&apos;s price in a city on a day</h3>
      <div className="std-bar">
        <input placeholder="SKU code" value={q.sku} onChange={(e) => setQ({ ...q, sku: e.target.value.toUpperCase() })} />
        <select value={q.city} onChange={(e) => setQ({ ...q, city: e.target.value })}><option value="">No city</option>{HL_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <input type="date" value={q.on} onChange={(e) => setQ({ ...q, on: e.target.value })} />
        <button className="btn small" disabled={!q.sku} onClick={() => { setErr(null); api.priceQuote(q.sku, q.city || null, q.on).then(setR).catch((e) => { setR(null); setErr((e as Error).message); }); }}>Price it</button>
      </div>
      {err && <p className="bad small">{err}</p>}
      {r && <p><b>{r.sku.code}</b> {formatINR(r.mrp)} <span className="muted small">(list price {formatINR(r.base)}{r.in_force ? `; ${r.in_force}` : ''}): {r.how.join('; ')}</span></p>}
    </section>
  );
}
