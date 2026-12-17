// Discounts: the standard discount (PD, 10 Nov 2026, docs/discount-system.md). A quote of this value earns this much off,
// by class, with no approval; a line is lowered where it has less room before its margin floor. The schedule is a row of
// the price version (changed in New, checked, published); the simulator tries a sample quote. The authority ladder, the
// quotas and the requests come in the steps after this one.
import { useMemo, useState } from 'react';
import { ask, get, post, type DiscountBand, type DiscountSchedule, type ScheduleData, type SimResult } from '../api';
import { Authority, Quotas } from './DiscountAuthority';
import { Requests } from './DiscountRequests';
import { Chip, Empty, ErrorLine, Field, inr, PageHead, Panel, Stat, useAct, useData, useMe } from '../ui';

type Draft = Record<string, { from: string; pct: string }[]>;
const toDraft = (s: DiscountSchedule | null): Draft => Object.fromEntries(Object.entries(s?.bands ?? {}).map(([c, bs]) => [c, bs.map((b) => ({ from: String(b.from), pct: String(+(b.pct * 100).toFixed(2)) }))]));
const fromDraft = (d: Draft): Record<string, DiscountBand[]> => Object.fromEntries(Object.entries(d).map(([c, bs]) => [c, bs.map((b) => ({ from: Number(b.from), pct: Number(b.pct) / 100 }))]));
const p1 = (x: number | null | undefined) => (x == null ? 'none' : `${+(x * 100).toFixed(1)}%`);

function Schedule({ data, reload }: { data: ScheduleData; reload: () => void }) {
  const { act, busy } = useAct();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [source, setSource] = useState('');
  const editing = draft != null;
  const shown = draft ?? toDraft(data.schedule);
  const latest = useMemo(() => JSON.stringify(data.latest?.bands ?? null), [data]);
  const moved = data.schedule != null && JSON.stringify(data.schedule.bands) !== latest;
  const set = (c: string, i: number, k: 'from' | 'pct', v: string) => setDraft({ ...shown, [c]: shown[c].map((b, j) => (j === i ? { ...b, [k]: v } : b)) });
  const addClass = (c: string) => c && !shown[c] && setDraft({ ...shown, [c]: [{ from: '0', pct: '0' }] });
  const problemsAt = (c: string, from: number) => data.problems.filter((p) => p.class === c && p.from === from);
  const save = () => act(() => post<{ version: string; problems: unknown[] }>('/discount/schedule', { schedule: { bands: fromDraft(draft!), ...(data.schedule?.decided ? { decided: data.schedule.decided } : {}) }, source }),
    (r) => `Schedule in ${r.version}${r.problems.length ? `: ${r.problems.length} to fix before it can be published` : ''}`).then((r) => { if (r) { setDraft(null); setSource(''); reload(); } });
  return (
    <section className="block" data-testid="schedule">
      <div className="row gap wrap">
        <h3>Schedule <span className="muted small">the standard discount by quote value, on {data.version}</span></h3>
        {moved && <Chip tone="new">changed in New</Chip>}
        {data.schedule?.decided && <Chip title={data.schedule.note}>{data.schedule.decided}</Chip>}
      </div>
      {!data.schedule && !editing && <Empty>No schedule yet: a quote has no standard discount. {data.may_edit ? 'Start from the offer’s own bands, or write your own.' : 'The discount master sets it.'}</Empty>}
      {Object.entries(shown).map(([c, bands]) => (
        <div key={c} className="tablewrap" style={{ marginTop: 8 }}>
          <table className="grid" data-testid={`bands-${c}`}>
            <thead><tr><th>{c === '*' ? 'Any other class' : c}</th><th className="num">A quote of at least</th><th className="num">earns</th><th /></tr></thead>
            <tbody>{bands.map((b, i) => {
              const bad = !editing ? problemsAt(c, Number(b.from)) : [];
              return (
                <tr key={i} className={bad.length ? 'moved' : ''}>
                  <td className="muted small">{i === 0 ? 'from the first rupee' : `band ${i + 1}`}</td>
                  <td className="num">{editing && i > 0 ? <input type="number" min={0} step={10000} value={b.from} onChange={(e) => set(c, i, 'from', e.target.value)} style={{ width: 120 }} aria-label={`${c} band ${i + 1} from`} /> : inr(Number(b.from))}</td>
                  <td className="num">{editing ? <span><input type="number" min={0} max={60} step={0.5} value={b.pct} onChange={(e) => set(c, i, 'pct', e.target.value)} style={{ width: 80 }} aria-label={`${c} band ${i + 1} percent`} /> %</span> : <b>{b.pct}%</b>}</td>
                  <td className="small">{bad.map((p) => <Chip key={p.why} tone="error" title={p.why}>{p.why}</Chip>)}{editing && i > 0 && <button type="button" className="ghost sm" onClick={() => setDraft({ ...shown, [c]: bands.filter((_, j) => j !== i) })}>Remove</button>}</td>
                </tr>
              );
            })}</tbody>
          </table>
          {editing && <button type="button" className="ghost sm" onClick={() => setDraft({ ...shown, [c]: [...bands, { from: String((Number(bands[bands.length - 1]?.from) || 0) + 100000), pct: bands[bands.length - 1]?.pct ?? '0' }] })}>Add a band to {c}</button>}
        </div>
      ))}
      {data.may_edit && !editing && (
        <div className="row gap" style={{ marginTop: 8 }}>
          <button className="secondary" onClick={() => setDraft(toDraft(data.schedule ?? data.from_offer))} data-testid="schedule-edit">{data.schedule ? 'Change the schedule' : 'Start from the offer’s bands'}</button>
        </div>
      )}
      {editing && (
        <form className="row gap wrap" style={{ marginTop: 8 }} onSubmit={(e) => { e.preventDefault(); save(); }}>
          <select value="" onChange={(e) => addClass(e.target.value)} aria-label="Add a class"><option value="">Add a class…</option>{['*', ...data.classes].filter((c) => !shown[c]).map((c) => <option key={c} value={c}>{c === '*' ? 'any other class' : c}</option>)}</select>
          <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="why: a decision, a document" style={{ minWidth: 280 }} data-testid="schedule-source" />
          <button type="submit" className="primary" disabled={busy || !source.trim()} data-testid="schedule-save">Put in New</button>
          <button type="button" className="ghost" onClick={() => setDraft(null)}>Cancel</button>
        </form>
      )}
      {!!data.problems.length && !editing && <p className="small" role="alert">This schedule cannot be published until {data.problems.length === 1 ? 'one band is' : `${data.problems.length} bands are`} fixed: V2 will not take a unit under its margin floor.</p>}
    </section>
  );
}

type Row = { kind: 'item' | 'class'; code: string; qty: string; cls: string; mrp: string };
const blank = (kind: Row['kind']): Row => ({ kind, code: '', qty: '1', cls: 'modular', mrp: '' });

function Simulator({ data }: { data: ScheduleData }) {
  const { can } = useMe();
  const { act, busy } = useAct();
  const [rows, setRows] = useState<Row[]>([{ ...blank('class'), mrp: '450000' }]);
  const [res, setRes] = useState<SimResult | null>(null);
  const upd = (i: number, p: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const run = () => act(() => ask<SimResult>('/discount/simulate', { version: data.version, lines: rows.map((r) => (r.kind === 'item' ? { code: r.code.trim().toUpperCase(), qty: Number(r.qty) || 1 } : { class: r.cls, mrp: Number(r.mrp), qty: Number(r.qty) || 1 })) })).then((r) => r && setRes(r));
  const costs = can('see.costs');
  return (
    <section className="block" data-testid="simulator">
      <h3>Try a quote <span className="muted small">what the schedule gives it, line by line</span></h3>
      <form onSubmit={(e) => { e.preventDefault(); run(); }}>
        {rows.map((r, i) => (
          <div key={i} className="row gap wrap" style={{ marginBottom: 6 }}>
            <select value={r.kind} onChange={(e) => upd(i, { kind: e.target.value as Row['kind'] })} aria-label="Line kind"><option value="class">a class and its MRP</option><option value="item">an item by code</option></select>
            {r.kind === 'item'
              ? <input value={r.code} onChange={(e) => upd(i, { code: e.target.value })} placeholder="B2S" style={{ width: 130 }} aria-label="Item code" />
              : <><select value={r.cls} onChange={(e) => upd(i, { cls: e.target.value })} aria-label="Class">{data.classes.map((c) => <option key={c}>{c}</option>)}</select>
                <input type="number" min={0} step={1000} value={r.mrp} onChange={(e) => upd(i, { mrp: e.target.value })} placeholder="MRP, ₹" style={{ width: 130 }} aria-label="MRP" /></>}
            <input type="number" min={1} value={r.qty} onChange={(e) => upd(i, { qty: e.target.value })} style={{ width: 70 }} aria-label="Quantity" />
            {rows.length > 1 && <button type="button" className="ghost sm" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button>}
          </div>
        ))}
        <div className="row gap">
          <button type="button" className="ghost sm" onClick={() => setRows([...rows, blank('class')])}>Add a line</button>
          <button type="submit" className="primary" disabled={busy} data-testid="simulate">Work it out</button>
        </div>
      </form>
      {res && (
        <div data-testid="sim-result" style={{ marginTop: 12 }}>
          <div className="stats">
            <Stat label="Quote value" value={inr(res.value)} />
            <Stat label="Standard discount" value={res.scheduled ? p1(res.overall) : 'none'} sub={res.scheduled ? undefined : 'no schedule on this version'} />
            <Stat label="Off" value={inr(res.off)} />
            <Stat label="Lines lowered" value={res.capped} sub="to hold their margin floor" tone={res.capped ? 'warn' : undefined} />
          </div>
          <div className="tablewrap">
            <table className="grid">
              <thead><tr><th>Line</th><th>Class</th><th className="num">MRP</th><th className="num">Scheduled</th>{costs && <th className="num">Room before its floor</th>}<th className="num">Given</th><th /></tr></thead>
              <tbody>{res.lines.map((l, i) => (
                <tr key={i}><td className="mono">{l.id ?? ''}</td><td>{l.class}</td><td className="num">{inr(l.mrp)}</td><td className="num">{p1(l.scheduled)}</td>{costs && <td className="num">{l.headroom == null ? 'unknown' : p1(l.headroom)}</td>}
                  <td className="num strong">{p1(l.applied)}</td>
                  <td>{l.capped && <Chip tone="warn" title="lowered so the sale holds its margin floor">lowered</Chip>}{l.uncosted && <Chip title="no cost known here, so the scheduled discount is given as it stands">not checked against its cost</Chip>}</td></tr>
              ))}</tbody>
            </table>
          </div>
          {!!res.unpriced.length && <p className="small muted">Left out: {res.unpriced.join('; ')}</p>}
        </div>
      )}
    </section>
  );
}

export default function Discounts({ tab }: { tab?: string }) {
  const on = tab === 'authority' || tab === 'quotas' || tab === 'requests' ? tab : 'schedule';
  const { data, error, reload } = useData(() => get<ScheduleData>('/discount/schedule'), []);
  const go = (t: string) => { location.hash = t === 'schedule' ? '#/discounts' : `#/discounts/${t}`; };
  return (
    <>
      <PageHead title="Discounts" line="The standard discount by quote value, who may give more, each person's quota, and the requests for more." />
      <div className="filters" role="tablist">
        {([['schedule', 'Schedule'], ['authority', 'Authority'], ['quotas', 'Quotas'], ['requests', 'Requests']] as const).map(([k, label]) => <button key={k} role="tab" aria-selected={on === k} className={`tab ${on === k ? 'on' : ''}`} onClick={() => go(k)}>{label}</button>)}
      </div>
      {on === 'authority' && <Authority />}
      {on === 'quotas' && <Quotas />}
      {on === 'requests' && <Requests />}
      {on === 'schedule' && <>
        <ErrorLine error={error} />
        {data && <><Schedule data={data} reload={reload} key={data.version + JSON.stringify(data.schedule)} /><Simulator data={data} /></>}
        {!data && !error && <Empty>Loading</Empty>}
      </>}
    </>
  );
}
