// Costs: what a unit of each thing costs us, ex GST, by city and date, with its source. A change goes into New (opened
// from Latest if none is), never into Latest: Latest changes only when New is checked and published.
import { useMemo, useState } from 'react';
import { get, post, type Overview, type VersionRecord } from '../api';
import { Chip, Empty, ErrorLine, Field, inr, PageHead, useAct, useData, VersionTag, when , useMe } from '../ui';

interface Row { id: number; key: string; unit: string; city: string; value: number; from: string; source: string; label?: string; assumed?: boolean; made_by: string; made_at: string; latest?: number | null }
const SECTION: Record<string, string> = {
  boards: 'Boards', finishes: 'Finishes', edge_band: 'Edge band', hardware: 'Hardware', liner: 'Liner', stone: 'Stone', labour: 'Fabrication', site: 'Site work',
  soft: 'Soft furnishing', bought: 'Bought in', delivery: 'Delivery and fitting', item: "Items' own", nx: 'Nucleus base',
};

function Editor({ row, onDone }: { row: Partial<Row> & { key: string }; onDone: () => void }) {
  const { act, busy } = useAct();
  const [value, setValue] = useState(row.value != null ? String(row.value) : '');
  const [city, setCity] = useState(row.city ?? '*');
  const [source, setSource] = useState('');
  const [reason, setReason] = useState('');
  return (
    <tr className="editing"><td colSpan={8}>
      <form className="row gap wrap" onSubmit={(e) => { e.preventDefault(); act(() => post<{ version: string }>('/costs', { key: row.key, city, value: Number(value), source, reason: reason || undefined }), (r) => `${row.key} is ₹${value} in ${r.version}`).then((r) => r && onDone()); }}>
        <Field label={`Cost per ${row.unit ?? 'unit'}, ex GST`}><input type="number" step="any" min="0" value={value} onChange={(e) => setValue(e.target.value)} autoFocus data-testid="cost-value" /></Field>
        <Field label="City" hint="* is all India; a city's own row beats it there"><input value={city} onChange={(e) => setCity(e.target.value)} /></Field>
        <Field label="Source"><input value={source} onChange={(e) => setSource(e.target.value)} placeholder="a vendor sheet, a PO, a quote" data-testid="cost-source" /></Field>
        <Field label="Why"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="optional" /></Field>
        <button type="submit" className="primary" disabled={busy || value === '' || !source.trim()} data-testid="cost-save">Put in New</button>
        <button type="button" className="ghost" onClick={onDone}>Cancel</button>
      </form>
    </td></tr>
  );
}

export default function Costs({ overview }: { overview: Overview | null }) {
  const open = overview?.new?.id, latest = overview?.latest?.id;
  const [view, setView] = useState<'new' | 'latest' | null>(null);
  const v = view === 'latest' ? latest : view === 'new' ? open ?? latest : open ?? latest;
  const { data, error } = useData(() => (v ? get<{ version: VersionRecord; rows: Row[]; removed: string[] }>('/costs', { version: v }) : Promise.resolve(null)), [v]);
  const [section, setSection] = useState('boards');
  const [q, setQ] = useState('');
  const editable = useMe().can('prices.edit');
  const [editing, setEditing] = useState<string | null>(null);
  const { act, busy } = useAct();
  const rows = data?.rows ?? [];
  const counts = useMemo(() => { const c: Record<string, number> = {}; for (const r of rows) { const s = r.key.split('.')[0]; c[s] = (c[s] ?? 0) + 1; } return c; }, [rows]);
  const changed = rows.filter((r) => r.latest !== undefined && r.latest !== r.value).length + (data?.removed.length ?? 0);
  const shown = rows.filter((r) => r.key.split('.')[0] === section || (section === '*changed' && r.latest !== undefined && r.latest !== r.value))
    .filter((r) => !q || `${r.key} ${r.label ?? ''} ${r.source}`.toLowerCase().includes(q.toLowerCase()));
  const isNew = data?.version.state === 'new';
  return (
    <>
      <PageHead title="Costs" line="What each unit costs us, ex GST: per sq ft, running ft or piece, by city and date. A change goes into New, which is checked against the whole catalogue before it is published. Latest never changes in place."
        right={<div className="row gap">{open && <button className={`tab ${v === open ? 'on' : ''}`} onClick={() => setView('new')}>New</button>}<button className={`tab ${v === latest ? 'on' : ''}`} onClick={() => setView('latest')}>Latest</button></div>} />
      <ErrorLine error={error} />
      <div className="notice small" data-testid="costs-margins-only">For margins only (PD, 7 Nov 2026): every price comes from Nucleus's dump or the HomeLane Store's selling price. HomeLane's raw-material list and each item's own cost show what a price leaves as margin; no price is made from them. The Nucleus base rows are the dump's own and do price modules.</div>
      {data && (
        <div className="row gap wrap meta">
          <VersionTag id={data.version.id} state={data.version.state} />
          <span className="muted">{rows.length.toLocaleString('en-IN')} rows</span>
          {isNew && <Chip tone={changed ? 'new' : 'plain'}>{changed} differ from Latest</Chip>}
          <input className="search" placeholder="Find a key, a label or a source" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      )}
      <div className="filters">
        {Object.keys(SECTION).filter((s) => counts[s]).map((s) => <button key={s} className={`tab ${section === s ? 'on' : ''}`} onClick={() => setSection(s)}>{SECTION[s]} <small>{counts[s]}</small></button>)}
        {isNew && <button className={`tab ${section === '*changed' ? 'on' : ''}`} onClick={() => setSection('*changed')}>Changed in New <small>{changed}</small></button>}
      </div>
      {data && !shown.length && <Empty>Nothing here.</Empty>}
      {shown.length > 0 && (
        <div className="tablewrap">
          <table className="grid" data-testid="costs">
            <thead><tr><th>What</th><th>Unit</th><th>City</th><th className="num">Cost</th>{isNew && <th className="num">Latest</th>}<th>Source</th><th>Made</th><th /></tr></thead>
            <tbody>
              {shown.slice(0, 400).map((r) => {
                const k = `${r.key}|${r.city}`;
                const moved = r.latest !== undefined && r.latest !== r.value;
                return [
                  <tr key={k} className={moved ? 'moved' : ''} data-key={r.key}>
                    <td><span className="mono">{r.key}</span>{r.label && <div className="muted small">{r.label}</div>}{r.assumed && <Chip tone="warn">assumed</Chip>}</td>
                    <td>{r.unit}</td>
                    <td>{r.city === '*' ? 'all India' : r.city}</td>
                    <td className="num strong">{inr(r.value, true)}</td>
                    {isNew && <td className="num muted">{r.latest === null ? 'new' : moved ? inr(r.latest, true) : ''}</td>}
                    <td className="why small">{r.source}<div className="muted">from {r.from}</div></td>
                    <td className="small nowrap">{r.made_by}<div className="muted">{when(r.made_at)}</div></td>
                    <td className="nowrap right">
                      {editable && <button className="secondary sm" onClick={() => setEditing(editing === k ? null : k)} data-testid={`edit-${r.key}`}>Change</button>}
                      {isNew && editable && <button className="ghost sm" disabled={busy} onClick={() => act(() => post('/costs/remove', { key: r.key, city: r.city, reason: 'taken out on Costs' }), `${r.key} taken out of New`)}>Take out</button>}
                    </td>
                  </tr>,
                  editing === k && editable && <Editor key={`${k}-e`} row={r} onDone={() => { setEditing(null); setView('new'); }} />,
                ];
              })}
            </tbody>
          </table>
          {shown.length > 400 && <p className="muted small">The first 400 of {shown.length}: find to narrow.</p>}
        </div>
      )}
    </>
  );
}
