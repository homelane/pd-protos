// Items: every live item priced on Latest, with what it costs us and its margin. An item's panel shows it in 3D, its
// settings and finishes, its bill of quantities and its versions. A change to it is a new version, proposed: it goes
// live only through its own check (every setting, finish, city and brand) and a person's yes, and its publish can be
// undone, bringing the version before back.
import { useMemo, useState } from 'react';
import { get, post, type BoqLine, type Change, type Master, type PolicyDone, type Priced, type Proposal } from '../api';
import { Chip, Empty, ErrorLine, Field, inr, Loading, num, PageHead, Panel, Stat, UndoButton, useAct, useData, useMe, when } from '../ui';
import { Viewer } from '../viewer';
import { ChangeRows } from './Activity';
import { BulkPanel } from './Sets';
import { useAtPrice } from '../prices';

interface Row { sku_id: string; version_id: string; code: string; name: string; category: string; version_no: number; kind: string | null; price: number | null; cost: number | null; margin_pct: number | null; basis: string | null; class: string | null; missing: number; proposal: string | null; slots: { key: string; label: string; finishes: string[] }[]; params: { key: string; label: string }[]; family?: string; family_name?: string }
interface Param { key: string; label: string; type: string; unit?: string | null; min_value?: number | null; max_value?: number | null; step?: number | null; default_value: number | string | boolean; options?: { value: string; label: string }[] | null }
interface Slot { slot_key: string; label: string; substrate_code?: string | null; default_shade_code?: string | null; options: { finish_code: string; shade_code: string | null }[] }
interface Detail {
  item: { sku_id: string; version_id: string; code: string; name: string; category: string; version_no: number; generator: string | null; live: boolean; parameters: Param[]; slots: Slot[]; model: boolean };
  versions: { version_id: string; version_no: number; live: boolean; created_at: string; created_by: string | null }[];
  price: Priced; latest: string; proposals: Proposal[]; changes: Change[];
  /** its finishes as Latest's rules leave them (5 Nov 2026) */
  offered: { slots: Slot[]; by: Record<string, { added: { finish: string; rule: string }[]; withheld: { finish: string; rule: string }[] }>; names: Record<string, string> } | null;
}
const STATE: Record<Proposal['state'], string> = { draft: 'Draft: check it', checked: 'Checked', approved: 'Approved: publish it', published: 'Live', refused: 'Refused' };
const tone = (s: Proposal['state']) => (s === 'published' ? 'live' : s === 'refused' ? 'old' : s === 'approved' ? 'info' : 'new') as 'live' | 'old' | 'info' | 'new';

/** A proposal and what can be done with it next: check, approve or refuse, publish. */
export function ProposalCard({ p, category }: { p: Proposal; category?: string | null }) {
  const { act, busy } = useAct();
  const { me, can, reaches } = useMe();
  const [why, setWhy] = useState('');
  const c = p.check_result;
  const mine = p.made_by === me?.name, inReach = category === undefined || reaches(category);
  // four eyes: a role that doesn't approve its own work leaves its own proposals to someone else
  const mayApprove = can('items.approve') && inReach && (!mine || can('approve.own'));
  // it may go live when it passes, or fails today too and the change makes it no worse (PD, 6 Nov 2026)
  const goes = !!c && (c.ok || !!c.no_worse?.ok);
  return (
    <div className="proposal" data-proposal={p.id} data-state={p.state}>
      <div className="row gap wrap">
        <b className="mono">{p.code}</b><Chip tone={tone(p.state)}>{STATE[p.state]}</Chip>
        <span className="muted small">#{p.id} by {p.made_by}, {when(p.made_at)}{p.from_code && p.from_code !== p.code ? `, made from ${p.from_code}` : ''}</span>
        {p.reason && <span className="small">{p.reason}</span>}
        {p.risk && <Chip tone={p.risk === 'low' ? 'live' : p.risk === 'medium' ? 'warn' : 'error'}>{p.risk} risk</Chip>}
        {p.run_id && <a className="small" href={`#/agents/${p.run_id}`}>run #{p.run_id}</a>}
      </div>
      {!!p.findings?.length && <ul className="stops findings">{p.findings.slice(0, 6).map((f, i) => <li key={i}>{f}</li>)}</ul>}
      {!!p.evidence?.length && (
        <details className="evidence"><summary className="small">Evidence for {p.evidence.length} value{p.evidence.length > 1 ? 's' : ''}</summary>
          <table className="grid small"><tbody>{p.evidence.map((e, i) => <tr key={i}><td className="mono">{e.field}</td><td>{typeof e.value === 'object' ? JSON.stringify(e.value) : String(e.value ?? '')}</td><td>{e.assumed ? <Chip tone="warn">assumed</Chip> : null} {e.source}{e.locator ? `, ${e.locator}` : ''}</td><td className="why">{e.quote ? `"${e.quote}"` : ''}</td></tr>)}</tbody></table>
        </details>
      )}
      {c && (
        <div className="row gap wrap small">
          <Chip tone={c.ok ? 'live' : c.no_worse?.ok ? 'warn' : 'error'}>{c.ok ? 'check passes' : c.no_worse?.ok ? 'fails today too, no worse' : 'check stops it'}</Chip>
          <span>{c.settings} settings, {c.finishes} finishes, {c.priced} prices, {(c.ms / 1000).toFixed(1)} s, against {c.against}</span>
          {c.prices[0] && <span>at its own setting <b>{inr(c.prices[0].price)}</b></span>}
        </div>
      )}
      {c && !c.ok && !p.findings && (c.no_worse ? (c.no_worse.ok ? <div className="small muted">The live version fails the same way ({c.no_worse.live_stops.length} stop{c.no_worse.live_stops.length === 1 ? '' : 's'}): this change adds nothing new, so it may go live.</div>
        : <ul className="stops">{c.no_worse.new.slice(0, 5).map((s, i) => <li key={i}>new: {s}</li>)}</ul>) : <ul className="stops">{c.stops.slice(0, 5).map((s, i) => <li key={i}>{s}</li>)}</ul>)}
      {c && c.rules.filter((r) => r.level === 'warning').length > 0 && <div className="small muted">{c.rules.filter((r) => r.level === 'warning').length} warnings from good-to-have rules</div>}
      {p.set_id ? <div className="small">One item of <a href="#/approvals">change set #{p.set_id}</a>: checked, approved and published with its set.</div> : <div className="row gap wrap">
        {['draft', 'checked'].includes(p.state) && (can('checks.run') || (mine && can('items.draft'))) && <button className="secondary sm" disabled={busy} onClick={() => act(() => post<{ policy?: PolicyDone | null }>(`/proposals/${p.id}/check`), (r) => (r.policy?.done ? `Checked: ${r.policy.done} under the approval policy` : 'Checked'))} data-testid={`p-check-${p.id}`}>{p.state === 'draft' ? 'Check' : 'Check again'}</button>}
        {p.state === 'checked' && goes && mayApprove && <button className="sm" disabled={busy} onClick={() => act(() => post(`/proposals/${p.id}/approve`, { reason: 'approved on Items' }), 'Approved')} data-testid={`p-approve-${p.id}`}>Approve</button>}
        {p.state === 'checked' && goes && mine && can('items.approve') && !can('approve.own') && <span className="muted small">You made it: someone else approves it.</span>}
        {p.state === 'approved' && can('items.publish') && inReach && <button className="primary sm" disabled={busy} onClick={() => act(() => post(`/proposals/${p.id}/publish`, { reason: 'published on Items' }), `${p.code} is live: every consumer is told`)} data-testid={`p-publish-${p.id}`}>Publish</button>}
        {['draft', 'checked', 'approved'].includes(p.state) && ((can('items.approve') && inReach) || (mine && can('items.draft'))) && (
          <span className="row gap"><input className="sm" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="why not" aria-label="Why it is refused" /><button className="ghost sm" disabled={busy || !why.trim()} onClick={() => act(() => post(`/proposals/${p.id}/refuse`, { why }), mine ? 'Withdrawn' : 'Refused')}>{mine ? 'Withdraw' : 'Refuse'}</button></span>
        )}
      </div>}
    </div>
  );
}

interface Erp { id: number; state: string; made_by: string; made_at: string; fields: Record<string, { value: string | number | null; basis: string; source?: string; assumed?: boolean }> }
/** The item's SAP fields: code's, the ERP mapper's over them; a person approves them whole. */
function ErpBlock({ sku }: { sku: string }) {
  const { data } = useData(() => get<Erp[]>('/erp', { sku }), [sku]);
  const { act, busy } = useAct();
  const { can } = useMe();
  const m = (data ?? []).find((x) => x.state === 'proposed') ?? (data ?? []).find((x) => x.state === 'approved');
  if (!m) return <Empty>No ERP mapping yet: one is made when it is published.</Empty>;
  const empty = Object.values(m.fields).filter((f) => f.value == null).length;
  return (
    <div>
      <div className="row gap wrap"><Chip tone={m.state === 'approved' ? 'live' : 'new'}>{m.state}</Chip><span className="muted small">by {m.made_by}, {when(m.made_at)}</span>
        {m.state === 'proposed' && can('erp.approve') && <button className="sm" disabled={busy || empty > 0} title={empty ? 'an item goes to SAP whole' : undefined} onClick={() => act(() => post(`/erp/${m.id}/approve`), 'ERP mapping approved')}>Approve{empty ? ` (${empty} empty)` : ''}</button>}</div>
      <table className="grid small"><tbody>{Object.entries(m.fields).map(([k, f]) => <tr key={k}><td>{k.replace(/_/g, ' ')}</td><td className="mono">{f.value ?? <span className="muted">empty</span>}</td><td className="why">{f.assumed && <Chip tone="warn">assumed</Chip>} {f.basis}{f.source ? ` (${f.source})` : ''}</td></tr>)}</tbody></table>
    </div>
  );
}

interface Factory { made: boolean; cut_list: { totals: { panels: number; board_area_sqm: number; sheet_share: number; edge_band_m: number }; boards: { material: string; thickness: number; finish: string; area_sqm: number; sheets: number }[] } | null; drilling: { panels: number; holes: number } | null; sap: { lines: { material: string | null; description: string; qty: number; uom: string; basis: string }[]; coded: number; of: number } }
/** What the factory gets for it at its own setting: the cut list, its panels drilled (a DXF), and its SAP lines. */
function FactoryBlock({ sku }: { sku: string }) {
  const [open, setOpen] = useState(false);
  const { data, error } = useData(() => (open ? get<Factory>(`/items/${encodeURIComponent(sku)}/factory.json`) : Promise.resolve(null)), [open, sku]);
  if (!open) return (
    <div className="row gap">
      <a className="button sm" href={`#/drawings/${encodeURIComponent(sku)}`} data-testid="item-drawings">Its drawings</a>
      <button className="ghost" onClick={() => setOpen(true)} data-testid="factory">Its cut list, DXF and SAP lines</button>
    </div>
  );
  if (error) return <ErrorLine error={error} />;
  if (!data) return <Empty>Building</Empty>;
  if (!data.made) return <Empty>A bought piece: no cut list. {data.sap.of} SAP lines, {data.sap.coded} with a code.</Empty>;
  const cl = data.cut_list!;
  return (
    <div>
      <div className="stats">
        <Stat label="Panels" value={cl.totals.panels} sub={`${num(cl.totals.board_area_sqm, 2)} m² of board, ${num(cl.totals.edge_band_m, 1)} m of edge band`} />
        <Stat label="Holes" value={data.drilling?.holes ?? 0} sub={`on ${data.drilling?.panels ?? 0} panels`} />
        <Stat label="SAP lines" value={`${data.sap.coded} of ${data.sap.of}`} sub="with a SAP code" />
      </div>
      <div className="row gap"><a className="button secondary sm" href={`/api/items/${encodeURIComponent(sku)}/factory.dxf`} download>DXF of its panels</a><a className="button secondary sm" href={`/api/items/${encodeURIComponent(sku)}/factory.csv`} download>Cut list (CSV)</a></div>
      <table className="grid small"><thead><tr><th>SAP material</th><th>What</th><th className="num">Qty</th><th>Basis</th></tr></thead>
        <tbody>{data.sap.lines.map((l, i) => <tr key={i}><td className="mono">{l.material ?? <span className="muted">no code</span>}</td><td>{l.description}</td><td className="num">{num(l.qty, 3)} {l.uom}</td><td className="why">{l.basis}</td></tr>)}</tbody></table>
    </div>
  );
}

function Boq({ lines }: { lines: BoqLine[] }) {
  const [open, setOpen] = useState(false);
  const costs = useMe().can('see.costs');
  if (!open) return <button className="ghost" onClick={() => setOpen(true)}>Its {lines.length} lines{costs ? ', cost and price' : ' and price'}</button>;
  if (!costs) return (
    <div className="tablewrap">
      <table className="grid small">
        <thead><tr><th>Line</th><th className="num">Qty</th><th className="num">Price</th></tr></thead>
        <tbody>{lines.map((l, i) => <tr key={i}><td>{l.item}{l.part && <span className="muted"> {l.part}</span>}</td><td className="num">{num(l.qty, 3)} {l.unit}</td><td className="num">{inr(l.price, true)}</td></tr>)}</tbody>
      </table>
    </div>
  );
  return (
    <div className="tablewrap">
      <table className="grid small">
        <thead><tr><th>Line</th><th>Rate key</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Cost</th><th className="num">Markup</th><th className="num">Price</th></tr></thead>
        <tbody>{lines.map((l, i) => <tr key={i}><td>{l.item}{l.part && <span className="muted"> {l.part}</span>}</td><td className="mono">{l.key}</td><td className="num">{num(l.qty, 3)} {l.unit}</td><td className="num">{inr(l.rate, true)}</td><td className="num">{inr(l.cost, true)}</td><td className="num">× {num(l.markup, 3)}</td><td className="num">{inr(l.price, true)}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function ItemPanel({ sku, onClose }: { sku: string; onClose: () => void }) {
  const { data, error } = useData(() => get<Detail>(`/items/${encodeURIComponent(sku)}`), [sku]);
  const shades = useData(() => get<Master[]>('/masters', { kind: 'shade' }), []);
  const { act, busy } = useAct();
  const [front, setFront] = useState('');
  const [name, setName] = useState<string | null>(null);
  const [params, setParams] = useState<Record<string, Record<string, string>>>({});
  const [slots, setSlots] = useState<Record<string, { default_shade_code?: string; add: string[]; remove: string[] }>>({});
  const [addFinish, setAddFinish] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [trial, setTrial] = useState<Record<string, string>>({});
  const [tried, setTried] = useState<Priced | null>(null);
  const { can, reaches } = useMe();
  const byCode = useMemo(() => new Map((shades.data ?? []).map((m) => [m.code, m])), [shades.data]);
  const finishes = useMemo(() => [...new Set((shades.data ?? []).filter((m) => m.state === 'live').map((m) => m.data.finish_code ?? ''))].sort(), [shades.data]);
  if (error) return <Panel title={sku} onClose={onClose}><ErrorLine error={error} /></Panel>;
  if (!data) return <Panel title="Loading" onClose={onClose}><Loading /></Panel>;
  const it = data.item, pr = data.price;
  // the fronts it can be seen in: what it offers as Latest's finish rules leave it
  const shutter = (data.offered?.slots ?? it.slots).find((s) => /shutter|front|door/.test(s.slot_key));
  const edit = {
    ...(name != null && name !== it.name ? { name } : {}),
    params: Object.fromEntries(Object.entries(params).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([f, x]) => [f, f === 'default_value' && it.parameters.find((p) => p.key === k)?.type !== 'number' ? x : x === '' ? null : Number(x)]))])),
    slots: Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, { ...(v.default_shade_code !== undefined ? { default_shade_code: v.default_shade_code } : {}), add: v.add.map((f) => ({ finish_code: f, shade_code: null })), remove: v.remove }])),
  };
  const dirty = !!edit.name || Object.keys(edit.params).length > 0 || Object.keys(edit.slots).length > 0;
  const setP = (k: string, f: string, v: string) => setParams({ ...params, [k]: { ...(params[k] ?? {}), [f]: v } });
  const slotOf = (k: string) => slots[k] ?? { add: [], remove: [] };
  const open = data.proposals.filter((p) => ['draft', 'checked', 'approved'].includes(p.state));
  return (
    <Panel wide title={<>{it.code} <span className="muted">{it.name}</span></>} sub={<><Chip tone={it.live ? 'live' : 'new'}>{it.live ? `version ${it.version_no} live` : `version ${it.version_no}`}</Chip> <span className="muted">{it.category}, priced on {data.latest}</span></>} onClose={onClose}>
      <div className="stats">
        <Stat label={pr.basis === 'nucleus' ? "Price, Nucleus's" : 'Price, with GST'} value={inr(pr.price)} sub={pr.missing.length ? `${pr.missing.length} rates missing` : pr.basis === 'nucleus' ? `Nucleus's bill, ${pr.nucleus?.product_name ?? 'its product'}` : `${pr.basis}, ${pr.class}`} tone={pr.missing.length ? 'error' : undefined} />
        {can('see.costs') && <Stat label="Costs us" value={inr(pr.cost)} sub="made or bought, delivered, fitted" />}
        {can('see.costs') && <Stat label="Margin" value={pr.margin_pct == null ? 'none' : `${pr.margin_pct}%`} sub={pr.basis === 'nucleus' && (pr.margin_pct ?? 100) < 50 ? "under the floor: Nucleus's price stands" : 'before any discount'} tone={pr.basis === 'nucleus' && (pr.margin_pct ?? 100) < 50 ? 'warn' : undefined} />}
        {pr.basis === 'nucleus' && can('see.costs') && <Stat label="Nucleus markup" value={pr.nucleus?.markup == null ? 'none' : `${+pr.nucleus.markup.toFixed(4)}`} sub={`under ${pr.nucleus?.product_name ?? 'its product'}`} />}
        {pr.basis !== 'nucleus' && pr.window && can('see.costs') && <Stat label="Floor to ceiling" value={`${inr(pr.window.low)} to ${inr(pr.window.high)}`} sub="at the deepest discount" />}
      </div>
      {pr.nucleus && (pr.nucleus.why || pr.nucleus.assumed.length > 0) && (
        <p className="small muted" data-testid="nucleus-note">{pr.nucleus.why ? `V2's own price, not Nucleus's: ${pr.nucleus.why}.` : `Priced by Nucleus's bill; a rule assumed: ${pr.nucleus.assumed.join('; ')}.`}</p>
      )}
      {open.length > 0 && <section className="block"><h3>Waiting</h3>{open.map((p) => <ProposalCard key={p.id} p={p} category={it.category} />)}</section>}
      <div className="looks-split">
        <div>
          {it.model ? <Viewer src={`/api/items/${encodeURIComponent(sku)}/model.glb${front ? `?shade=${encodeURIComponent(front)}` : ''}`} height={300} /> : <Empty>A bought piece: no model made from its geometry here.</Empty>}
          {shutter && it.model && (
            <Field label="Fronts in">
              <select value={front} onChange={(e) => setFront(e.target.value)}>
                <option value="">its own shade</option>
                {shutter.options.flatMap((o) => (o.shade_code ? [o.shade_code] : (shades.data ?? []).filter((m) => m.state === 'live' && m.data.finish_code === o.finish_code).slice(0, 12).map((m) => m.code)))
                  .map((c) => <option key={c} value={c}>{byCode.get(c)?.data.name ?? c} ({byCode.get(c)?.data.finish_code})</option>)}
              </select>
            </Field>
          )}
          <Boq lines={pr.lines} />
        </div>
        <div>
          {can('items.draft') && reaches(it.category) ? <>
          <h3>Change it</h3>
          <p className="small muted">Every change is a new version, proposed: it is checked at every setting, finish, city and brand, and goes live only with a person's yes.</p>
          <Field label="Name"><input value={name ?? it.name} onChange={(e) => setName(e.target.value)} data-testid="item-name" /></Field>
          {it.parameters.length > 0 && (
            <table className="grid small params">
              <thead><tr><th>Setting</th><th>Least</th><th>Most</th><th>Step</th><th>Default</th></tr></thead>
              <tbody>{it.parameters.map((p) => (
                <tr key={p.key}><td>{p.label}{p.unit ? ` (${p.unit})` : ''}</td>
                  {p.type === 'number' ? (['min_value', 'max_value', 'step'] as const).map((f) => <td key={f}><input type="number" value={params[p.key]?.[f] ?? String(p[f] ?? '')} onChange={(e) => setP(p.key, f, e.target.value)} data-testid={`param-${p.key}-${f}`} /></td>) : <td colSpan={3} className="muted">{p.options?.map((o) => o.label).join(', ')}</td>}
                  <td>{p.type === 'enum' ? <select value={params[p.key]?.default_value ?? String(p.default_value)} onChange={(e) => setP(p.key, 'default_value', e.target.value)}>{p.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
                    : <input value={params[p.key]?.default_value ?? String(p.default_value)} onChange={(e) => setP(p.key, 'default_value', e.target.value)} />}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
          {it.slots.map((s) => {
            const sl = slotOf(s.slot_key);
            const opts = [...s.options.map((o) => o.finish_code).filter((f) => !sl.remove.includes(f)), ...sl.add];
            return (
              <div key={s.slot_key} className="slot">
                <div className="row gap wrap"><b>{s.label || s.slot_key}</b>{s.substrate_code && <span className="muted small">on {s.substrate_code}</span>}</div>
                {data.offered?.by[s.slot_key] && (
                  <div className="small">By rule: {data.offered.by[s.slot_key].added.map((x) => <span key={`a${x.finish}`} className="chip live" title={data.offered!.names[x.rule]}>+{x.finish}</span>)}
                    {data.offered.by[s.slot_key].withheld.map((x) => <span key={`w${x.finish}`} className="chip warn" title={data.offered!.names[x.rule]}>-{x.finish}</span>)} <a href="#/offers">Offers</a></div>
                )}
                <Field label="Default shade">
                  <select value={sl.default_shade_code ?? s.default_shade_code ?? ''} onChange={(e) => setSlots({ ...slots, [s.slot_key]: { ...sl, default_shade_code: e.target.value } })}>
                    {s.default_shade_code && <option value={s.default_shade_code}>{byCode.get(s.default_shade_code)?.data.name ?? s.default_shade_code}</option>}
                    {(shades.data ?? []).filter((m) => m.state === 'live' && opts.includes(m.data.finish_code ?? '') && m.code !== s.default_shade_code).slice(0, 200).map((m) => <option key={m.code} value={m.code}>{m.data.name} ({m.data.finish_code})</option>)}
                  </select>
                </Field>
                <div className="row gap wrap">
                  {[...new Set(opts)].map((f) => <span key={f} className="chip plain">{f} <button className="x" aria-label={`Take ${f} off`} onClick={() => setSlots({ ...slots, [s.slot_key]: { ...sl, remove: [...sl.remove, f], add: sl.add.filter((x) => x !== f) } })}>×</button></span>)}
                  <select value={addFinish[s.slot_key] ?? ''} onChange={(e) => setAddFinish({ ...addFinish, [s.slot_key]: e.target.value })} aria-label="Add a finish">
                    <option value="">add a finish</option>{finishes.filter((f) => !opts.includes(f)).map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                  <button className="ghost sm" disabled={!addFinish[s.slot_key]} onClick={() => { setSlots({ ...slots, [s.slot_key]: { ...sl, add: [...sl.add, addFinish[s.slot_key]], remove: sl.remove.filter((x) => x !== addFinish[s.slot_key]) } }); setAddFinish({ ...addFinish, [s.slot_key]: '' }); }}>Add</button>
                </div>
              </div>
            );
          })}
          <div className="row gap wrap">
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="why" aria-label="Why" data-testid="item-reason" />
            <button className="primary" disabled={busy || !dirty || !reason.trim()} onClick={() => act(() => post<{ proposal: number }>(`/items/${encodeURIComponent(sku)}/edit`, { edit, reason }), (r) => `Proposal #${r.proposal}: check it, then approve`).then((r) => { if (r) { setParams({}); setSlots({}); setName(null); setReason(''); } })} data-testid="item-propose">Propose this change</button>
          </div>
          </> : <p className="small muted">{can('items.draft') ? 'Your role does not reach this category.' : 'Your role sees this item; a creator changes it.'}</p>}
          {it.parameters.some((p) => p.type === 'number') && (
            <div className="trial">
              <h4>Price it at another setting</h4>
              <div className="row gap wrap">
                {it.parameters.filter((p) => p.type === 'number').slice(0, 4).map((p) => <Field key={p.key} label={p.label}><input type="number" value={trial[p.key] ?? ''} placeholder={String(p.default_value)} onChange={(e) => setTrial({ ...trial, [p.key]: e.target.value })} /></Field>)}
                <button className="secondary" onClick={() => act(() => get<Priced>(`/items/${encodeURIComponent(sku)}/price`, { params: JSON.stringify(Object.fromEntries(Object.entries(trial).filter(([, v]) => v !== '').map(([k, v]) => [k, Number(v)]))) })).then((r) => r && setTried(r))}>Price it</button>
                {tried && <span><b>{inr(tried.price)}</b> {can('see.costs') && <span className="muted">costs {inr(tried.cost)}, margin {tried.margin_pct}%</span>}</span>}
                {tried?.off_size?.length ? <Chip tone="warn" title={tried.off_size.join('; ')}>not one of its sizes{tried.at ? `: priced at ${Object.entries(tried.at).map(([k, x]) => `${k.replace('_mm', '')} ${x}`).join(', ')} mm` : ''}</Chip> : null}
              </div>
            </div>
          )}
        </div>
      </div>
      <section className="block"><h3>ERP</h3><ErpBlock sku={sku} /></section>
      {can('see.factory') && <section className="block"><h3>Factory</h3><FactoryBlock sku={sku} /></section>}
      <section className="block">
        <h3>Versions</h3>
        <table className="grid small"><tbody>{data.versions.map((v) => <tr key={v.version_id}><td>version {v.version_no}</td><td>{v.live ? <Chip tone="live">live</Chip> : <Chip>not live</Chip>}</td><td>{v.created_by ?? ''}</td><td className="muted">{when(v.created_at)}</td></tr>)}</tbody></table>
      </section>
      {data.proposals.some((p) => !['draft', 'checked', 'approved'].includes(p.state)) && <section className="block"><h3>Proposals before</h3>{data.proposals.filter((p) => !['draft', 'checked', 'approved'].includes(p.state)).map((p) => <ProposalCard key={p.id} p={p} category={it.category} />)}</section>}
      {can('see.activity') && <section className="block"><h3>Its changes</h3><ChangeRows rows={data.changes} compact /></section>}
    </Panel>
  );
}

interface Twin { why: string; keep: string; fold: string[]; items: { sku_id: string; code: string; name: string; price: number | null }[] }
/** Twins the Checker found: one family each; a person folds a twin into the code it keeps. */
function Twins() {
  const [open, setOpen] = useState(false);
  const { data } = useData(() => (open ? get<Twin[]>('/families/twins') : Promise.resolve(null)), [open]);
  const { act, busy } = useAct();
  const { can } = useMe();
  return (
    <section className={open ? 'block' : 'twins-closed'}>
      <button className="ghost sm" onClick={() => setOpen(!open)} data-testid="twins" title="Live items that build the same under different codes">{open ? 'Hide twins' : 'Twins'}</button>
      {open && data && (data.length ? (
        <div className="tablewrap"><table className="grid small"><thead><tr><th>Why</th><th>Keeps</th><th>Folds in</th><th className="num">Price</th><th /></tr></thead>
          <tbody>{data.flatMap((g) => g.fold.map((f) => (
            <tr key={`${g.keep}-${f}`}><td>{g.why}</td><td className="mono">{g.keep}</td><td className="mono">{f}<div className="muted">{g.items.find((x) => x.code === f)?.name}</div></td><td className="num">{inr(g.items.find((x) => x.code === f)?.price)}</td>
              <td>{can('items.publish') && <button className="secondary sm" disabled={busy} onClick={() => act(() => post('/families/fold', { code: f, into: g.keep, reason: `the same build as ${g.keep}` }), `${f} folded into ${g.keep}: undo it from Activity`)}>Fold into {g.keep}</button>}</td></tr>
          )))}</tbody></table></div>
      ) : <Empty>No twins.</Empty>)}
    </section>
  );
}

/** a real 3D model of it (a design or a module, not a proxy box) */
const has3d = (r: { kind: string | null }) => !!r.kind && !/^proxy\./.test(r.kind);

export default function Items({ sku }: { sku?: string }) {
  const { data, error } = useData(() => get<{ version: string; rows: Row[] }>('/items'), []);
  const waiting = useData(() => get<Proposal[]>('/proposals', { open: '1' }), []);
  const [q, setQ] = useState('');
  // a group: a top category ("kitchen") or one of its groups ("kitchen.floor-standing-handles-kitchen")
  const [cat, setCat] = useState('');
  // as items, or as families (PD, 8 Nov 2026: "If I want to see something by families, by groups, it should also be easy")
  const [asFam, setAsFam] = useState(() => { try { return localStorage.getItem('v2.items.families') === '1'; } catch { return false; } });
  const flipFam = (on: boolean) => { setAsFam(on); try { localStorage.setItem('v2.items.families', on ? '1' : '0'); } catch { /* the browser keeps nothing */ } };
  const [openFam, setOpenFam] = useState<string | null>(null);
  // whose prices: the top bar's brand and city (PD, 9 Nov 2026); the base is HomeLane's in Bengaluru
  const at = useAtPrice();
  const rows = useMemo(() => (data?.rows ?? []).map((r) => { const price = at.price(r.price, r.code, r.category); return price === r.price ? r : { ...r, price, margin_pct: at.margin(price, r.cost, r.margin_pct) }; }), [data, at]);
  const tree = useMemo(() => {
    const t = new Map<string, Map<string, number>>();
    for (const r of rows) { const [top, sub = ''] = r.category.split('.'); const m = t.get(top) ?? new Map<string, number>(); m.set(sub, (m.get(sub) ?? 0) + 1); t.set(top, m); }
    return [...t].map(([top, subs]) => ({ top, n: [...subs.values()].reduce((a, b) => a + b, 0), subs: [...subs].filter(([k]) => k).sort((a, b) => b[1] - a[1]) })).sort((a, b) => b.n - a.n);
  }, [rows]);
  const inGroup = (c: string) => !cat || c === cat || c.startsWith(`${cat}.`);
  // what can be seen in 3D first (PD, 9 Nov 2026: "make sure that those show up first in the list"), or only those
  const [only3d, setOnly3d] = useState(false);
  const shown = useMemo(() => rows.filter((r) => inGroup(r.category) && (!only3d || has3d(r)) && (!q || `${r.code} ${r.name} ${r.category} ${r.family_name ?? ''}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => Number(has3d(b)) - Number(has3d(a))), [rows, cat, q, only3d]); // eslint-disable-line react-hooks/exhaustive-deps
  const families = useMemo(() => {
    if (!asFam) return [];
    const m = new Map<string, Row[]>();
    for (const r of shown) { const k = r.family ?? `i:${r.sku_id}`; m.set(k, [...(m.get(k) ?? []), r]); }
    return [...m].map(([key, xs]) => {
      const ps = xs.map((x) => x.price).filter((x): x is number => x != null), ms = xs.map((x) => x.margin_pct).filter((x): x is number => x != null);
      return { key, name: xs[0].family_name ?? xs[0].name, category: xs[0].category, items: xs, lo: ps.length ? Math.min(...ps) : null, hi: ps.length ? Math.max(...ps) : null, mlo: ms.length ? Math.min(...ms) : null, mhi: ms.length ? Math.max(...ms) : null, missing: xs.reduce((a, x) => a + x.missing, 0), open: xs.some((x) => x.proposal) };
    }).sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name));
  }, [asFam, shown]);
  const words = (x: string) => x.replace(/[-_]+/g, ' ');
  const open = (waiting.data ?? []).filter((p) => ['draft', 'checked', 'approved'].includes(p.state) && !p.set_id);
  const go = (s: string | null) => { location.hash = `#/items${s ? `/${encodeURIComponent(s)}` : ''}`; };
  const { can, reaches } = useMe();
  const costs = can('see.costs');
  // items picked for one change over all of them (a change set)
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState(false);
  const mayPick = can('items.draft');
  const pickable = shown.filter((r) => reaches(r.category));
  const allPicked = pickable.length > 0 && pickable.every((r) => picked.has(r.sku_id));
  const toggle = (sku: string) => { const n = new Set(picked); if (n.has(sku)) n.delete(sku); else n.add(sku); setPicked(n); };
  return (
    <>
      <PageHead title="Items" right={can('items.draft') ? <span className="row gap"><a className="button sm" href="#/create/module" data-testid="items-new-module">New module</a><a className="button secondary sm" href="#/create/item" data-testid="items-new-item">New item</a></span> : undefined} line={data ? `${rows.length.toLocaleString('en-IN')} live items, each priced on ${data.version} at its own setting${at.said ? ` for ${at.said}` : ''}: ${costs ? 'what it costs us, the price with GST and the margin before any discount' : 'the price with GST'}.` : 'Loading'} />
      <Twins />
      {open.length > 0 && <section className="block waiting"><h3>Waiting for a person <Chip tone="new">{open.length}</Chip></h3>{open.map((p) => <ProposalCard key={p.id} p={p} />)}</section>}
      <div className="filters">
        <span className="seg"><button className={`tab ${!asFam ? 'on' : ''}`} onClick={() => flipFam(false)} data-testid="as-items">Items</button><button className={`tab ${asFam ? 'on' : ''}`} onClick={() => flipFam(true)} data-testid="as-families">Families</button></span>
        {cat && <span className="small">in <b>{words(cat.replace('.', ': '))}</b> <button className="ghost sm" onClick={() => setCat('')}>every group</button></span>}
        <button className={`tab ${only3d ? 'on' : ''}`} onClick={() => setOnly3d((x) => !x)} data-testid="items-3d" title="Only what has a real 3D model, ready to place in SpaceCraft">In 3D <small>{rows.filter(has3d).length.toLocaleString('en-IN')}</small></button>
        <input className="search" placeholder="Find a code, name or family" value={q} onChange={(e) => setQ(e.target.value)} data-testid="items-search" />
        <span className="small muted">{asFam ? `${families.length.toLocaleString('en-IN')} families, ${shown.length.toLocaleString('en-IN')} items` : `${shown.length.toLocaleString('en-IN')} items`}</span>
      </div>
      {mayPick && picked.size > 0 && (
        <div className="pickbar" data-testid="pickbar">
          <b>{picked.size} picked</b><span className="muted small">{[...new Set(rows.filter((r) => picked.has(r.sku_id)).map((r) => r.category.split('.')[0]))].join(', ')}</span>
          <button className="primary sm" onClick={() => setBulk(true)} data-testid="bulk-open">Change them as one</button>
          <button className="ghost sm" onClick={() => setPicked(new Set())}>Clear</button>
        </div>
      )}
      <ErrorLine error={error} />
      <div className="items-layout">
      <nav className="groups-rail" aria-label="Groups" data-testid="groups-rail">
        <button className={`grp ${!cat ? 'on' : ''}`} onClick={() => setCat('')}>Every group <small>{rows.length.toLocaleString('en-IN')}</small></button>
        {tree.map((g) => (
          <div key={g.top}>
            <button className={`grp grp-top ${cat === g.top ? 'on' : ''}`} onClick={() => setCat(cat === g.top ? '' : g.top)} data-group={g.top}>{words(g.top)} <small>{g.n.toLocaleString('en-IN')}</small></button>
            {(cat === g.top || cat.startsWith(`${g.top}.`)) && g.subs.map(([sub, n]) => <button key={sub} className={`grp sub ${cat === `${g.top}.${sub}` ? 'on' : ''}`} onClick={() => setCat(`${g.top}.${sub}`)} data-group={`${g.top}.${sub}`}>{words(sub)} <small>{n.toLocaleString('en-IN')}</small></button>)}
          </div>
        ))}
      </nav>
      <div className="items-main">
      {data && !shown.length && <Empty>No item matches.</Empty>}
      {asFam && families.length > 0 && (
        <div className="tablewrap">
          <table className="grid" data-testid="families">
            <thead><tr>{mayPick && <th className="pick" />}<th>Family</th><th>Group</th><th className="num">Items</th><th className="num">Price</th>{costs && <th className="num">Margin</th>}<th /></tr></thead>
            <tbody>
              {families.slice(0, 300).flatMap((f) => {
                const all = f.items.filter((r) => reaches(r.category)), on = all.length > 0 && all.every((r) => picked.has(r.sku_id));
                const range = (lo: number | null, hi: number | null, fmt: (x: number) => string) => (lo == null ? '' : lo === hi ? fmt(lo) : `${fmt(lo)} to ${fmt(hi!)}`);
                const head = (
                  <tr key={f.key} className={`click fam ${openFam === f.key ? 'open' : ''}`} onClick={() => (f.items.length === 1 ? go(f.items[0].sku_id) : setOpenFam(openFam === f.key ? null : f.key))} data-family={f.key}>
                    {mayPick && <td className="pick" onClick={(e) => e.stopPropagation()}>{all.length > 0 && <input type="checkbox" checked={on} onChange={() => { const n = new Set(picked); for (const r of all) { if (on) n.delete(r.sku_id); else n.add(r.sku_id); } setPicked(n); }} aria-label={`Pick every item of ${f.name}`} />}</td>}
                    <td><b>{f.name}</b>{f.items.length > 1 && <span className="small muted"> {openFam === f.key ? '▾' : '▸'}</span>}<div className="small muted mono">{f.items.length === 1 ? f.items[0].code : f.key.startsWith('s:') ? 'store family' : ''}</div></td>
                    <td className="small muted">{words(f.category.replace('.', ': '))}</td>
                    <td className="num">{f.items.length.toLocaleString('en-IN')}</td>
                    <td className="num strong">{range(f.lo, f.hi, (x) => inr(x))}</td>
                    {costs && <td className="num">{range(f.mlo, f.mhi, (x) => `${x}%`)}</td>}
                    <td>{f.open && <Chip tone="new">proposal</Chip>}{f.missing > 0 && <Chip tone="error">{f.missing} missing</Chip>}</td>
                  </tr>
                );
                if (openFam !== f.key || f.items.length === 1) return [head];
                return [head, ...f.items.slice(0, 100).map((r) => (
                  <tr key={r.sku_id} className={`click fam-item ${picked.has(r.sku_id) ? 'picked' : ''}`} onClick={() => go(r.sku_id)} data-item={r.code}>
                    {mayPick && <td className="pick" onClick={(e) => e.stopPropagation()}>{reaches(r.category) && <input type="checkbox" checked={picked.has(r.sku_id)} onChange={() => toggle(r.sku_id)} aria-label={`Pick ${r.code}`} />}</td>}
                    <td className="small"><span className="mono">{r.code}</span> {r.name !== f.name && <span className="muted">{r.name}</span>}</td><td /><td />
                    <td className="num">{inr(r.price)}</td>{costs && <td className="num">{r.margin_pct == null ? '' : `${r.margin_pct}%`}</td>}
                    <td>{r.proposal && <Chip tone="new">{r.proposal}</Chip>}{r.missing > 0 && <Chip tone="error">{r.missing} missing</Chip>}</td>
                  </tr>
                ))];
              })}
            </tbody>
          </table>
          {families.length > 300 && <p className="muted small">The first 300 of {families.length.toLocaleString('en-IN')} families: pick a group or find to narrow.</p>}
        </div>
      )}
      {!asFam && shown.length > 0 && (
        <div className="tablewrap">
          <table className="grid" data-testid="items">
            <thead><tr>{mayPick && <th className="pick"><input type="checkbox" checked={allPicked} onChange={() => { const n = new Set(picked); for (const r of pickable) { if (allPicked) n.delete(r.sku_id); else n.add(r.sku_id); } setPicked(n); }} aria-label={`Pick all ${pickable.length} shown`} title={`all ${pickable.length} shown`} data-testid="pick-all" /></th>}<th>Code</th><th>Name</th><th>Category</th><th className="num">v</th><th className="num">Price</th>{costs && <><th className="num">Costs us</th><th className="num">Margin</th></>}<th /></tr></thead>
            <tbody>
              {shown.slice(0, 300).map((r) => (
                <tr key={r.sku_id} className={`click ${picked.has(r.sku_id) ? 'picked' : ''}`} onClick={() => go(r.sku_id)} data-item={r.code}>
                  {mayPick && <td className="pick" onClick={(e) => e.stopPropagation()}>{reaches(r.category) && <input type="checkbox" checked={picked.has(r.sku_id)} onChange={() => toggle(r.sku_id)} aria-label={`Pick ${r.code}`} />}</td>}
                  <td className="mono strong">{r.code}</td><td>{r.name}{has3d(r) && <span className="tag-3d" title="Has a 3D model">3D</span>}</td><td className="small muted">{r.category}</td><td className="num muted">{r.version_no}</td>
                  <td className="num strong">{inr(r.price)}</td>
                  {costs && <><td className="num">{inr(r.cost)}</td>
                  <td className={`num ${r.margin_pct != null && r.margin_pct < 50 && r.class === 'modular' ? 'down' : ''}`}>{r.margin_pct == null ? '' : `${r.margin_pct}%`}</td></>}
                  <td>{r.proposal && <Chip tone="new">{r.proposal}</Chip>}{r.missing > 0 && <Chip tone="error">{r.missing} missing</Chip>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length > 300 && <p className="muted small">The first 300 of {shown.length}: find to narrow{mayPick ? ', or pick all shown with the box at the top' : ''}.</p>}
        </div>
      )}
      </div>
      </div>
      {sku && <ItemPanel sku={sku} onClose={() => go(null)} key={sku} />}
      {bulk && <BulkPanel picked={rows.filter((r) => picked.has(r.sku_id))} onClose={() => setBulk(false)} onDone={() => { setBulk(false); setPicked(new Set()); }} />}
    </>
  );
}
