// Discounts, Authority and Quotas (discount system step 3, 10 Nov 2026): the ladder (the most each level may approve on
// one quote, as a percent of MRP and in rupees, whichever is lower), the quota rule (what each level holds a period),
// and each person's quota as the ledger has it. A person's own cap is set on Admin, Sales organisation; the lower of
// theirs and their layer's applies.
import { useState } from 'react';
import { get, post, type AuthorityData, type Ladder, type QuotaData, type QuotaRule } from '../api';
import { Chip, Empty, ErrorLine, Field, inr, Stat, useAct, useData } from '../ui';

const LEVEL = { '1': 'Sales Champ', '2': 'Sales or Business Manager', '3': 'Business Unit Head', '4': 'SVP Business' } as Record<string, string>;
type LDraft = Record<string, { pct: string; rs: string }>;
const toL = (l: Ladder): LDraft => Object.fromEntries(Object.entries(l.levels).map(([k, r]) => [k, { pct: String(+(r.pct * 100).toFixed(2)), rs: r.rs == null ? '' : String(r.rs) }]));
type QDraft = { period: 'month' | 'quarter'; per_level: Record<string, string>; rollover: boolean };
const toQ = (q: QuotaRule): QDraft => ({ period: q.period, rollover: q.rollover, per_level: Object.fromEntries(Object.entries(q.per_level).map(([k, v]) => [k, String(v)])) });

export function Authority() {
  const { data, error, reload } = useData(() => get<AuthorityData>('/discount/authority'), []);
  const { act, busy } = useAct();
  const [l, setL] = useState<LDraft | null>(null);
  const [q, setQ] = useState<QDraft | null>(null);
  const [source, setSource] = useState('');
  if (error) return <ErrorLine error={error} />;
  if (!data) return <Empty>Loading</Empty>;
  const editing = l != null || q != null;
  const ladder = l ?? (data.ladder ? toL(data.ladder) : null), quota = q ?? (data.quota ? toQ(data.quota) : null);
  const start = () => { setL(toL(data.ladder ?? data.start.ladder)); setQ(toQ(data.quota ?? data.start.quota)); };
  const moved = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
  const save = () => act(() => post<{ version: string; problems: unknown[] }>('/discount/authority', {
    ladder: l ? { levels: Object.fromEntries(Object.entries(l).map(([k, r]) => [k, { pct: Number(r.pct) / 100, rs: r.rs === '' ? null : Number(r.rs) }])), floor_override: data.ladder?.floor_override ?? [], ...(data.ladder?.decided ? { decided: data.ladder.decided } : {}) } : undefined,
    quota: q ? { period: q.period, rollover: q.rollover, per_level: Object.fromEntries(Object.entries(q.per_level).map(([k, v]) => [k, Number(v)])), ...(data.quota?.decided ? { decided: data.quota.decided } : {}) } : undefined,
    source,
  }), (r) => `In ${r.version}${r.problems.length ? `: ${r.problems.length} to fix before it can be published` : ''}`).then((r) => { if (r) { setL(null); setQ(null); setSource(''); reload(); } });
  return (
    <>
      <section className="block" data-testid="ladder">
        <div className="row gap wrap"><h3>Authority <span className="muted small">the most each level may approve on one quote, on {data.version}</span></h3>
          {data.ladder && moved(data.ladder, data.latest.ladder) && <Chip tone="new">changed in New</Chip>}
          {data.ladder?.decided && <Chip title={data.ladder.note}>{data.ladder.decided}</Chip>}</div>
        {!ladder && !editing && <Empty>No ladder yet: nobody may approve an additional discount. {data.may_edit ? 'Start from the placeholder numbers, then set the real ones.' : 'The discount master sets it.'}</Empty>}
        {ladder && (
          <div className="tablewrap"><table className="grid">
            <thead><tr><th>Level</th><th className="num">Percent of the quote's MRP</th><th className="num">Or rupees, whichever is lower</th><th /></tr></thead>
            <tbody>{['2', '3', '4'].map((k) => (
              <tr key={k}><td><b>{LEVEL[k]}</b> <span className="muted small">level {k}</span></td>
                <td className="num">{l ? <span><input type="number" min={0} max={60} step={0.5} value={ladder[k].pct} onChange={(e) => setL({ ...l, [k]: { ...l[k], pct: e.target.value } })} style={{ width: 80 }} aria-label={`level ${k} percent`} /> %</span> : <b>{ladder[k].pct}%</b>}</td>
                <td className="num">{l ? <input type="number" min={0} step={5000} value={ladder[k].rs} placeholder="no cap" onChange={(e) => setL({ ...l, [k]: { ...l[k], rs: e.target.value } })} style={{ width: 120 }} aria-label={`level ${k} rupees`} /> : ladder[k].rs === '' ? 'no rupee cap' : inr(Number(ladder[k].rs))}</td>
                <td>{data.problems.filter((p) => p.level === Number(k) && !l).map((p) => <Chip key={p.why} tone="error" title={p.why}>{p.why}</Chip>)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
        {ladder && <p className="small muted">A Sales Champ approves nothing. No level may take a unit under its margin floor{(data.ladder?.floor_override.length ?? 0) ? `, except level ${data.ladder!.floor_override.join(', ')}` : ' (the override is off)'}. A manager's own cap, set on Admin, is never above their level's, and the lower of the two applies.</p>}
      </section>
      <section className="block" data-testid="quota-rule">
        <div className="row gap wrap"><h3>Quota rule <span className="muted small">what each level holds in a period, in rupees of discount</span></h3>
          {data.quota && moved(data.quota, data.latest.quota) && <Chip tone="new">changed in New</Chip>}
          {data.quota?.decided && <Chip title={data.quota.note}>{data.quota.decided}</Chip>}</div>
        {!quota && !editing && <Empty>No quota rule yet: no one holds a quota.</Empty>}
        {quota && (
          <div className="tablewrap"><table className="grid">
            <thead><tr><th>Level</th><th className="num">Holds each {quota.period}</th></tr></thead>
            <tbody>{['1', '2', '3', '4'].map((k) => (
              <tr key={k}><td><b>{LEVEL[k]}</b></td><td className="num">{q ? <input type="number" min={0} step={5000} value={q.per_level[k]} onChange={(e) => setQ({ ...q, per_level: { ...q.per_level, [k]: e.target.value } })} style={{ width: 130 }} aria-label={`level ${k} quota`} /> : inr(Number(quota.per_level[k]))}</td></tr>
            ))}</tbody>
          </table></div>
        )}
        {q && (
          <div className="row gap wrap" style={{ marginTop: 6 }}>
            <Field label="Period"><select value={q.period} onChange={(e) => setQ({ ...q, period: e.target.value as 'month' | 'quarter' })}><option value="month">a month</option><option value="quarter">a quarter</option></select></Field>
            <Field label="Unused quota"><select value={q.rollover ? 'yes' : 'no'} onChange={(e) => setQ({ ...q, rollover: e.target.value === 'yes' })}><option value="no">does not roll over</option><option value="yes">rolls over</option></select></Field>
          </div>
        )}
        {!q && quota && <p className="small muted">Unused quota {data.quota?.rollover ? 'rolls over into the next period' : 'does not roll over'}. What each person has used is the ledger, on the Quotas tab.</p>}
      </section>
      {data.may_edit && !editing && <div className="row gap"><button className="secondary" onClick={start} data-testid="authority-edit">{data.ladder || data.quota ? 'Change the authority and quotas' : 'Start from the placeholders'}</button></div>}
      {editing && (
        <form className="row gap wrap" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="why: a decision, a document" style={{ minWidth: 280 }} data-testid="authority-source" />
          <button type="submit" className="primary" disabled={busy || !source.trim()} data-testid="authority-save">Put in New</button>
          <button type="button" className="ghost" onClick={() => { setL(null); setQ(null); }}>Cancel</button>
        </form>
      )}
      {!!data.problems.length && !editing && <p className="small" role="alert">This cannot be published until {data.problems.length === 1 ? 'one person\'s cap is' : `${data.problems.length} people's caps are`} brought under their layer's, on Admin, Sales organisation.</p>}
    </>
  );
}

export function Quotas() {
  const { data, error, reload } = useData(() => get<QuotaData>('/discount/quota'), []);
  const { act, busy } = useAct();
  const [t, setT] = useState({ from: '', to: '', amount: '', reason: '' });
  if (error) return <ErrorLine error={error} />;
  if (!data) return <Empty>Loading</Empty>;
  if (!data.rule) return <Empty>No quota rule is published yet, so no one holds a quota. The discount master puts one in New on the Authority tab.</Empty>;
  const pools = data.rows.filter((r) => r.level >= 2 && (data.me == null || r.member === data.me));
  const total = data.rows.reduce((a, r) => ({ allocated: a.allocated + r.allocated, used: a.used + r.used }), { allocated: 0, used: 0 });
  const below = (from: string) => data.rows.filter((r) => r.member !== from && r.level < (data.rows.find((x) => x.member === from)?.level ?? 0));
  const go = () => act(() => post('/discount/quota/transfer', { from: t.from, to: t.to, amount: Number(t.amount), reason: t.reason || undefined }), `₹${t.amount} moved`).then((r) => { if (r) { setT({ from: '', to: '', amount: '', reason: '' }); reload(); } });
  return (
    <section className="block" data-testid="quotas">
      <div className="stats">
        <Stat label="Period" value={data.rows[0]?.period ?? '-'} sub={`a ${data.rule.period}`} />
        <Stat label="Held" value={inr(total.allocated)} />
        <Stat label="Used" value={inr(total.used)} />
        <Stat label="Left" value={inr(total.allocated - total.used)} />
      </div>
      <div className="tablewrap"><table className="grid">
        <thead><tr><th>Person</th><th>Level</th><th className="num">Holds</th><th className="num">Used</th><th className="num">Left</th></tr></thead>
        <tbody>{data.rows.map((r) => <tr key={r.member}><td><b>{r.name}</b></td><td className="small">{LEVEL[String(r.level)]}</td><td className="num">{inr(r.allocated)}</td><td className="num">{inr(r.used)}</td><td className="num strong">{inr(r.left)}{r.virtual && <span className="muted small"> not used yet</span>}</td></tr>)}</tbody>
      </table></div>
      {data.may_transfer && pools.length > 0 && (
        <form className="row gap wrap" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); go(); }}>
          <strong>Top up</strong>
          <select value={t.from} onChange={(e) => setT({ ...t, from: e.target.value, to: '' })} aria-label="From a pool"><option value="">from a pool…</option>{pools.map((r) => <option key={r.member} value={r.member}>{r.name} ({inr(r.left)} left)</option>)}</select>
          <select value={t.to} onChange={(e) => setT({ ...t, to: e.target.value })} aria-label="To"><option value="">to someone below…</option>{below(t.from).map((r) => <option key={r.member} value={r.member}>{r.name}</option>)}</select>
          <input type="number" min={1} value={t.amount} onChange={(e) => setT({ ...t, amount: e.target.value })} placeholder="₹" style={{ width: 110 }} aria-label="Amount" />
          <input value={t.reason} onChange={(e) => setT({ ...t, reason: e.target.value })} placeholder="why" style={{ minWidth: 200 }} aria-label="Why" />
          <button type="submit" className="primary" disabled={busy || !t.from || !t.to || !(Number(t.amount) > 0)} data-testid="topup">Move it</button>
        </form>
      )}
      <p className="small muted">A top-up is a transfer from a manager's own pool to someone below them, recorded on both sides. It is never an edit of the number.</p>
    </section>
  );
}
