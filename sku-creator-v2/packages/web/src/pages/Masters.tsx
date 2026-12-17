// Masters: every board, finish, shade and hardware make, with its codes, vendor and how many live items use it. A
// change writes a new row and moves the pointer; undo moves it back. Nothing a live item uses can be closed or
// discontinued on its own: a shade or finish in use is retired with a replacement, every item using it taking that in
// one change set (6 Nov 2026). A role that doesn't approve its own work asks: the change waits on Approvals.
import { Fragment, useState } from 'react';
import { get, post, type Change, type Master, type MasterRequest, type PolicyDone } from '../api';
import { Chip, Empty, ErrorLine, Field, PageHead, Panel, UndoButton, useAct, useData, useMe, when } from '../ui';
import { RetireBlock, ShadeCardPanel } from './Sets';

const KINDS = [{ key: 'shade', label: 'Shades' }, { key: 'finish', label: 'Finishes' }, { key: 'material', label: 'Boards' }, { key: 'hardware', label: 'Hardware' }] as const;
const STATE = { live: 'Live', closed: 'Closed to new designs', discontinued: 'Discontinued' } as const;
const tone = (s: Master['state']) => (s === 'live' ? 'live' : s === 'closed' ? 'warn' : 'old');
const FIELDS: Record<string, { k: keyof Master['data']; label: string }[]> = {
  shade: [{ k: 'name', label: 'Name' }, { k: 'finish_code', label: 'Finish' }, { k: 'hl_code', label: 'HomeLane code' }, { k: 'erp_code', label: 'ERP code' }, { k: 'vendor', label: 'Vendor' }, { k: 'shade_no', label: "Vendor's number" }, { k: 'family', label: 'Family' }, { k: 'availability', label: 'Where sold' }],
  finish: [{ k: 'name', label: 'Name' }], material: [{ k: 'name', label: 'Name' }, { k: 'family', label: 'Family' }], hardware: [{ k: 'name', label: 'Name' }],
};

export function Swatch({ m, size = 28 }: { m: Pick<Master, 'data'>; size?: number }) {
  const t = m.data.texture, hex = m.data.hex;
  return <span className="swatch" style={{ width: size, height: size, background: t ? `url(/media/${t}) center/cover` : hex ?? 'repeating-linear-gradient(45deg,#eee 0 4px,#fff 4px 8px)' }} title={hex ?? 'no colour yet'} />;
}

export function MasterPanel({ kind, code, onClose }: { kind: string; code: string | null; onClose: () => void }) {
  const isNew = !code;
  const { data, error } = useData(() => (code ? get<{ master: Master; history: Master[]; changes: Change[]; waiting: MasterRequest[] }>(`/masters/${kind}/${encodeURIComponent(code)}`) : Promise.resolve(null)), [kind, code]);
  const { act, busy } = useAct();
  const { can } = useMe();
  // a role that approves its own work changes a master at once; anyone else's change is a request
  const direct = can('masters.approve') && can('approve.own');
  const waiting = data?.waiting?.[0];
  const m = data?.master;
  const [d, setD] = useState<Record<string, string>>({});
  const [newCode, setNewCode] = useState('');
  const [source, setSource] = useState('');
  const [retiring, setRetiring] = useState(false);
  const val = (k: string) => d[k] ?? (m?.data[k as keyof Master['data']] as string | undefined) ?? '';
  const changes = Object.fromEntries(Object.entries(d).filter(([k, v]) => v !== ((m?.data[k as keyof Master['data']] as string | undefined) ?? '')).map(([k, v]) => [k, v || null]));
  const save = (state?: Master['state']) => act(() => post<{ request?: number; policy?: PolicyDone | null }>('/masters', { kind, code: code ?? newCode, data: isNew ? { ...d } : changes, ...(state ? { state } : {}), source: source || (state ? `${STATE[state]} on Masters` : ''), reason: state ? `${STATE[state]}` : isNew ? 'added on Masters' : 'changed on Masters' }),
    (r) => (r.policy?.done ? `${code ?? newCode} saved under the approval policy` : r.request ? `Request #${r.request} sent: it waits for an approver on Approvals` : state ? `${code}: ${STATE[state]}` : isNew ? `${newCode} added` : `${code} saved`)).then((r) => { if (r) { setD({}); setSource(''); if (isNew) onClose(); } });
  const editable = can('masters.edit') && !waiting;
  return (
    <Panel wide={retiring} title={isNew ? `A new ${kind}` : m ? m.data.name : code} sub={m && <><span className="mono">{kind} {m.code}</span> <Chip tone={tone(m.state)}>{STATE[m.state]}</Chip></>} onClose={onClose}>
      <ErrorLine error={error} />
      {m && kind === 'shade' && <div className="row gap"><Swatch m={m} size={72} /><div className="small">{m.data.surface && <div>{m.data.surface}</div>}{m.data.hex && <div className="mono">{m.data.hex}</div>}<a href={`#/looks/${encodeURIComponent(m.code)}`}>See it in 3D, change its look</a></div></div>}
      {waiting && <div className="notice">Request #{waiting.id} by {waiting.made_by} waits for an approver ({waiting.change.state ? STATE[waiting.change.state as Master['state']] : Object.keys(waiting.change.data ?? {}).join(', ')}). <a href="#/approvals">Approvals</a></div>}
      <form className="formgrid" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        {isNew && <Field label="Code" hint="lower case letters, digits and dashes"><input value={newCode} onChange={(e) => setNewCode(e.target.value)} data-testid="master-code" /></Field>}
        {FIELDS[kind].map((f) => <Field key={f.k} label={f.label}><input value={val(f.k)} readOnly={!editable} onChange={(e) => setD({ ...d, [f.k]: e.target.value })} data-testid={`master-${f.k}`} /></Field>)}
        {editable && <Field label="Source"><input value={source} onChange={(e) => setSource(e.target.value)} placeholder="a vendor sheet, the Core Finish Sheet" data-testid="master-source" /></Field>}
        {editable && <div className="row gap"><button type="submit" className="primary" disabled={busy || !source.trim() || (isNew ? !newCode || !d.name : !Object.keys(changes).length)} data-testid="master-save">{direct ? (isNew ? 'Add' : 'Save') : isNew ? 'Ask to add' : 'Ask to change'}</button>{!direct && <span className="muted small">An approver passes it on Approvals.</span>}</div>}
      </form>
      {m && (
        <section className="block">
          <h3>State</h3>
          <p className="small muted">{m.uses ? `${m.uses} live items use it: retire it with a replacement, and they all take it in one change set.` : 'Closed: kept for designs that have it, not offered for new ones. Discontinued: gone.'}</p>
          {can('masters.retire') && !waiting && <div className="row gap">
            {m.state !== 'live' && <button className="secondary" disabled={busy} onClick={() => save('live')}>Put back live</button>}
            {m.state === 'live' && !m.uses && <button className="secondary" disabled={busy} onClick={() => save('closed')} data-testid="master-close">Close to new designs</button>}
            {m.state !== 'discontinued' && !m.uses && <button className="ghost" disabled={busy} onClick={() => save('discontinued')}>Discontinue</button>}
            {!direct && <span className="muted small">A request: an approver passes it.</span>}
          </div>}
          {m.state !== 'discontinued' && (m.uses ?? 0) > 0 && (kind === 'shade' || kind === 'finish') && can('masters.retire') && can('items.draft') && (
            retiring ? <RetireBlock kind={kind} m={m} /> : <button className="secondary" onClick={() => setRetiring(true)} data-testid="master-retire">Retire with a replacement</button>
          )}
        </section>
      )}
      {data && can('see.activity') && (
        <section className="block">
          <h3>Its changes</h3>
          {!data.changes.length ? <Empty>None since the import.</Empty> : (
            <table className="grid"><tbody>{data.changes.map((c) => <tr key={c.id}><td className="nowrap">{when(c.at)}</td><td>{c.who}</td><td><Chip>{c.action}</Chip></td><td className="small">{c.reason}</td><td className="right"><UndoButton c={c} small /></td></tr>)}</tbody></table>
          )}
          <p className="small muted">{data.history.length} rows in all; the current one is #{m?.id}.</p>
        </section>
      )}
    </Panel>
  );
}

/** a shade's colour family, from its colour: what a designer looks for first */
export function colourFamily(hex?: string | null): string {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return 'No colour yet';
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  const h = d === 0 ? 0 : mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4), hue = (h + 360) % 360;
  if (l > 0.86) return 'Whites and creams';
  if (l < 0.16) return 'Blacks and charcoals';
  if (s < 0.14) return 'Greys';
  if (hue >= 15 && hue < 48 && l < 0.62) return 'Woods and browns';
  if (hue < 15 || hue >= 330) return 'Reds and pinks';
  if (hue < 70) return 'Yellows, beiges and oranges';
  if (hue < 170) return 'Greens';
  if (hue < 260) return 'Blues and teals';
  return 'Purples';
}
const titled = (x: string) => x.replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
/** what each kind can be grouped by (PD, 9 Nov 2026: "why can't these also be grouped by either families ... the sorting
 *  should also be available based on that"), its first the one shown */
const GROUPS: Record<string, { key: string; label: string; of: (m: Master) => string }[]> = {
  shade: [
    { key: 'finish', label: 'Finish', of: (m) => titled(m.data.finish_code ?? 'No finish') },
    { key: 'family', label: 'Family', of: (m) => m.data.family ?? 'No family' },
    { key: 'colour', label: 'Colour', of: (m) => colourFamily(m.data.hex) },
    { key: 'vendor', label: 'Vendor', of: (m) => m.data.vendor ?? 'No vendor' },
    { key: 'surface', label: 'Surface', of: (m) => m.data.surface ?? 'No surface named' },
    { key: 'sold', label: 'Where sold', of: (m) => ({ all_cities: 'Every city', select_cities: 'Some cities', ending: 'Being phased out' } as Record<string, string>)[m.data.availability ?? ''] ?? 'Not said' },
  ],
  finish: [{ key: 'used', label: 'In use', of: (m) => ((m.uses ?? 0) > 0 ? 'Used by live items' : 'Not used yet') }],
  material: [{ key: 'family', label: 'Family', of: (m) => titled(m.data.family ?? 'No family') }],
  hardware: [
    { key: 'make', label: 'Make', of: (m) => titled(m.data.make ?? 'No make') },
    { key: 'category', label: 'Kind', of: (m) => m.data.category ?? 'No kind' },
  ],
};
const SORTS: { key: string; label: string; by: (a: Master, b: Master) => number }[] = [
  { key: 'name', label: 'Name', by: (a, b) => a.data.name.localeCompare(b.data.name) },
  { key: 'uses', label: 'Most used', by: (a, b) => (b.uses ?? 0) - (a.uses ?? 0) || a.data.name.localeCompare(b.data.name) },
  { key: 'code', label: 'Code', by: (a, b) => a.code.localeCompare(b.code) },
];

export default function Masters({ kind = 'shade', code }: { kind?: string; code?: string }) {
  const { data, error } = useData(() => get<Master[]>('/masters', { kind }), [kind]);
  const [q, setQ] = useState('');
  const [state, setState] = useState<'live' | 'all'>('live');
  const [adding, setAdding] = useState(false);
  const [card, setCard] = useState(false);
  const { can } = useMe();
  const groupsOf = GROUPS[kind] ?? [];
  const [groupKey, setGroupKey] = useState<string>(() => groupsOf[0]?.key ?? 'none');
  const [sortKey, setSortKey] = useState('name');
  const [shut, setShut] = useState<Set<string>>(new Set());
  const grouping = groupsOf.find((g) => g.key === groupKey) ?? null;
  const sort = SORTS.find((x) => x.key === sortKey) ?? SORTS[0];
  const rows = (data ?? []).filter((m) => (state === 'all' || m.state !== 'discontinued') && (!q || `${m.code} ${m.data.name} ${m.data.vendor ?? ''} ${m.data.erp_code ?? ''} ${m.data.finish_code ?? ''} ${m.data.family ?? ''} ${m.data.make ?? ''} ${m.data.category ?? ''}`.toLowerCase().includes(q.toLowerCase()))).sort(sort.by);
  // the groups, largest first, each with its rows in the order picked
  const groups = grouping ? [...rows.reduce((acc, m) => { const g = grouping.of(m); acc.set(g, [...(acc.get(g) ?? []), m]); return acc; }, new Map<string, Master[]>())].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])) : [['', rows] as [string, Master[]]];
  const flip = (g: string) => setShut((x) => { const n = new Set(x); if (n.has(g)) n.delete(g); else n.add(g); return n; });
  const cols = kind === 'shade' ? 10 : kind === 'hardware' ? 6 : 4;
  const go = (c: string | null) => { location.hash = `#/masters/${kind}${c ? `/${encodeURIComponent(c)}` : ''}`; };
  return (
    <>
      <PageHead title="Masters" line="Every board, finish, shade and hardware make an item can use, with its codes and where it comes from. Nothing a live item uses can be closed." right={can('masters.edit') && <span className="row gap">{kind === 'shade' && <button className="secondary" onClick={() => setCard(true)} data-testid="card-open">Import a shade card</button>}<button onClick={() => setAdding(true)} data-testid="master-add">Add a {kind}</button></span>} />
      <div className="filters">
        <span className="seg">{KINDS.map((k) => <a key={k.key} className={`tab ${kind === k.key ? 'on' : ''}`} href={`#/masters/${k.key}`}>{k.label}</a>)}</span>
        <span className="seg"><button className={`tab ${state === 'live' ? 'on' : ''}`} onClick={() => setState('live')}>In use</button><button className={`tab ${state === 'all' ? 'on' : ''}`} onClick={() => setState('all')}>With discontinued</button></span>
        <input className="search" placeholder="Find a name, code, vendor, family" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="filters masters-view">
        <label className="inline-pick">Group by
          <select value={groupKey} onChange={(e) => { setGroupKey(e.target.value); setShut(new Set()); }} data-testid="masters-group">
            {groupsOf.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}<option value="none">Nothing: one list</option>
          </select>
        </label>
        <label className="inline-pick">Sort by
          <select value={sortKey} onChange={(e) => setSortKey(e.target.value)} data-testid="masters-sort">{SORTS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
        </label>
        {grouping && <span className="small muted">{groups.length} {grouping.label.toLowerCase()} groups, {rows.length} {kind === 'material' ? 'boards' : `${kind}s`}</span>}
        {grouping && groups.length > 1 && <button className="ghost sm" onClick={() => setShut(shut.size ? new Set() : new Set(groups.map(([g]) => g)))}>{shut.size ? 'Open every group' : 'Close every group'}</button>}
      </div>
      <ErrorLine error={error} />
      {data && !rows.length && <Empty>Nothing matches.</Empty>}
      {rows.length > 0 && (
        <div className="tablewrap">
          <table className="grid" data-testid="masters">
            <thead><tr>{kind === 'shade' && <th />}<th>Name</th><th>Code</th>{kind === 'shade' && <><th>Finish</th><th>Family</th><th>Surface</th><th>Vendor</th><th>ERP</th></>}{kind === 'hardware' && <><th>Make</th><th>Kind</th></>}<th className="num">Live items</th><th>State</th></tr></thead>
            <tbody>
              {groups.map(([g, ms]) => (
                <Fragment key={g || '*'}>
                  {grouping && (
                    <tr className="mgroup click" onClick={() => flip(g)} data-group={g}>
                      <td colSpan={cols}>
                        <span className="mgroup-name">{kind === 'shade' && <span className="mgroup-swatches">{ms.slice(0, 6).map((m) => <Swatch key={m.code} m={m} size={16} />)}</span>}<b>{g}</b></span>
                        <span className="small muted">{ms.length.toLocaleString('en-IN')}{ms.some((m) => m.uses) ? ` · used by ${ms.reduce((n, m) => n + (m.uses ?? 0), 0).toLocaleString('en-IN')} live items` : ''}</span>
                        <span className="mgroup-caret">{shut.has(g) ? 'Show' : 'Hide'}</span>
                      </td>
                    </tr>
                  )}
                  {!shut.has(g) && ms.slice(0, grouping ? 300 : 500).map((m) => (
                    <tr key={m.code} className="click" onClick={() => go(m.code)} data-master={m.code}>
                      {kind === 'shade' && <td><Swatch m={m} /></td>}
                      <td><b>{m.data.name}</b></td><td className="mono small">{m.code}</td>
                      {kind === 'shade' && <><td>{titled(m.data.finish_code ?? '')}</td><td className="small">{m.data.family}</td><td className="small">{m.data.surface}</td><td className="small">{m.data.vendor}</td><td className="mono small">{m.data.erp_code ?? ''}</td></>}
                      {kind === 'hardware' && <><td>{titled(m.data.make ?? '')}</td><td className="small">{m.data.category}</td></>}
                      <td className="num">{m.uses || ''}</td>
                      <td><Chip tone={tone(m.state)}>{STATE[m.state]}</Chip></td>
                    </tr>
                  ))}
                  {!shut.has(g) && ms.length > (grouping ? 300 : 500) && <tr><td colSpan={cols} className="muted small">and {ms.length - (grouping ? 300 : 500)} more: find to narrow.</td></tr>}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {code && <MasterPanel kind={kind} code={code} onClose={() => go(null)} key={code} />}
      {adding && <MasterPanel kind={kind} code={null} onClose={() => setAdding(false)} />}
      {card && <ShadeCardPanel onClose={() => setCard(false)} />}
    </>
  );
}
