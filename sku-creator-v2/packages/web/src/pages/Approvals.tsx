// Approvals: everything that waits for a person's yes, in one place. Items checked and waiting, change sets (one change
// over many items, or a shade or finish retired with its replacement, decided once), changes to masters asked
// by someone whose role doesn't approve its own, New waiting to be published, SAP mappings ready. Each row says whether
// this person may decide it; what they made themselves is someone else's to approve, unless their role approves its own.
// The approval policy (6 Nov 2026) sits on top: rules, all off to start, that let low-risk work go live without a person.
import { useState } from 'react';
import { get, post, type ApprovalRule, type Approvals as Data, type MasterRequest, type PolicyDone, type PolicyWaiting } from '../api';
import { brief, Chip, Empty, ErrorLine, PageHead, Stat, useAct, useData, useMe, when } from '../ui';
import { SetCard } from './Sets';

const STATE: Record<string, string> = { live: 'Live', closed: 'Closed to new designs', discontinued: 'Discontinued' };

/** What a master request changes, field by field: what it was, what it would be. */
function asked(r: MasterRequest) {
  const was = r.change.was ?? {};
  const rows = Object.entries(r.change.data ?? {}).map(([k, v]) => ({ k, was: r.change.is_new ? null : was[k] ?? null, is: v }));
  if (r.change.state) rows.push({ k: 'state', was: r.change.is_new ? null : (STATE[String(was.state)] ?? was.state ?? null), is: STATE[r.change.state] ?? r.change.state });
  return rows;
}

function MasterRow({ r }: { r: MasterRequest }) {
  const { act, busy } = useAct();
  const [why, setWhy] = useState('');
  return (
    <tr data-request={r.id}>
      <td className="num muted">#{r.id}</td>
      <td><span className="mono">{r.kind} {r.code}</span>{r.change.is_new ? <Chip tone="new">new</Chip> : null}<div className="small muted">{r.reason ?? ''}</div></td>
      <td className="small">{asked(r).map((x) => <div key={x.k}><span className="muted">{x.k.replace(/_/g, ' ')}:</span> {x.was != null && <><s className="muted">{brief(x.was)}</s> </>}<b>{brief(x.is)}</b></div>)}</td>
      <td className="small nowrap">{r.made_by}<div className="muted">{when(r.made_at)}</div></td>
      <td className="why small">{r.source}</td>
      <td className="nowrap right">
        {r.may_decide ? (
          <span className="row gap">
            <button className="sm" disabled={busy} onClick={() => act(() => post(`/masters/requests/${r.id}/approve`, {}), `Request #${r.id} approved: ${r.kind} ${r.code} ${r.change.is_new ? 'added' : 'changed'}`)} data-testid={`req-approve-${r.id}`}>Approve</button>
            <input className="sm" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="why not" aria-label="Why it is refused" />
            <button className="ghost sm" disabled={busy || !why.trim()} onClick={() => act(() => post(`/masters/requests/${r.id}/refuse`, { why }), `Request #${r.id} refused`)}>Refuse</button>
          </span>
        ) : r.yours ? (
          <span className="row gap"><span className="muted small">yours: someone else approves it</span><button className="ghost sm" disabled={busy} onClick={() => act(() => post(`/masters/requests/${r.id}/withdraw`, {}), `Request #${r.id} withdrawn`)}>Withdraw</button></span>
        ) : <span className="muted small">for an approver</span>}
      </td>
    </tr>
  );
}

/** The approval policy: each rule on or off with its numbers, and what waits now that the rules that are on would take. */
function Policy() {
  const { data, error } = useData(() => get<{ rules: ApprovalRule[]; waiting: PolicyWaiting[]; may: boolean }>('/approval-policy'), []);
  const { act, busy } = useAct();
  const [vals, setVals] = useState<Record<string, string>>({});
  const [sure, setSure] = useState(false);
  if (!data) return <ErrorLine error={error} />;
  const on = data.rules.filter((r) => r.on).length, take = data.waiting.filter((w) => w.rule);
  const label = (k: string | null) => data.rules.find((r) => r.key === k)?.label ?? '';
  return (
    <section className="block" data-testid="policy">
      <h3>Approval policy <span className="muted small">{on ? `${on} of ${data.rules.length} rules on` : 'every rule off: a person approves everything'}</span></h3>
      <p className="small muted">Low-risk work a rule that is on covers goes live as soon as it is checked, under the policy's name, and is undone like any change. Anything else waits for a person.</p>
      <div className="tablewrap"><table className="grid">
        <thead><tr><th>Rule</th><th>What it lets through</th><th>Its number</th><th>On</th><th>Changed</th></tr></thead>
        <tbody>{data.rules.map((r) => (
          <tr key={r.key} data-rule={r.key}>
            <td><b>{r.label}</b></td><td className="why">{r.what}</td>
            <td className="nowrap">{Object.entries(r.params ?? {}).map(([k, p]) => (
              <span key={k} className="row gap">{data.may ? <><input className="num-in" type="number" min={0} max={100} value={vals[`${r.key}.${k}`] ?? String(r.values[k])} onChange={(e) => setVals({ ...vals, [`${r.key}.${k}`]: e.target.value })} aria-label={`${r.label}: ${p.label}`} />{p.unit}
                {vals[`${r.key}.${k}`] != null && Number(vals[`${r.key}.${k}`]) !== r.values[k] && <button className="secondary sm" disabled={busy} onClick={() => act(() => post('/approval-policy/rule', { key: r.key, values: { [k]: Number(vals[`${r.key}.${k}`]) } }), `${r.label}: ${vals[`${r.key}.${k}`]}${p.unit}`).then((x) => { if (x) { const n = { ...vals }; delete n[`${r.key}.${k}`]; setVals(n); } })}>Save</button>}</>
                : <span>{r.values[k]}{p.unit}</span>}</span>
            ))}</td>
            <td>{data.may ? <button className={r.on ? 'sm' : 'secondary sm'} disabled={busy} onClick={() => act(() => post('/approval-policy/rule', { key: r.key, on: !r.on }), `${r.label}: ${r.on ? 'off' : 'on'}`)} data-testid={`rule-${r.key}`}>{r.on ? 'On' : 'Off'}</button> : <Chip tone={r.on ? 'live' : 'plain'}>{r.on ? 'on' : 'off'}</Chip>}</td>
            <td className="small muted nowrap">{r.changed_by ? <>{r.changed_by}<div>{when(r.changed_at)}</div></> : 'never'}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <div className="row gap wrap">
        <span>{data.waiting.length} waiting for a person; <b>{take.length}</b> the rules that are on would take now.</span>
        {data.may && take.length > 0 && (sure
          ? <span className="confirm"><button className="primary sm" disabled={busy} onClick={() => act(() => post<{ done: (PolicyDone & { label: string })[] }>('/approval-policy/apply', { expect: take.length }), (r) => `${r.done.filter((d) => d.done).length} went live under the policy`).then(() => setSure(false))} data-testid="policy-apply">Put {take.length} live under the policy</button><button className="ghost sm" onClick={() => setSure(false)}>Keep</button></span>
          : <button className="secondary sm" onClick={() => setSure(true)}>Take what waits now</button>)}
      </div>
      {data.waiting.length > 0 && <details className="small"><summary>What the policy says of each</summary><ul>{data.waiting.map((w) => <li key={`${w.target.kind}${w.target.id}`}>{w.label}: {w.rule ? <b>{label(w.rule)}</b> : <span className="muted">waits</span>}, {w.why}</li>)}</ul></details>}
    </section>
  );
}

export default function Approvals() {
  const { data, error } = useData(() => get<Data>('/approvals'), []);
  const { act, busy } = useAct();
  const { me } = useMe();
  if (!data) return <><PageHead title="Approvals" /><ErrorLine error={error} /></>;
  const items = data.items, mayItems = items.filter((x) => x.may_approve || x.may_publish).length;
  const mayMasters = data.masters.filter((r) => r.may_decide).length;
  const sets = data.sets ?? [], maySets = sets.filter((x) => x.may_approve || x.may_publish).length;
  const prices = data.prices;
  const own = data.may.own;
  return (
    <>
      <PageHead title="Approvals" line={<>What waits for a person's yes. {own ? 'Your role approves its own work.' : 'What you made is approved by someone else: four eyes.'} {me && <span>Signed in as <b>{me.name}</b>, {me.role_name}.</span>}</>} />
      <div className="stats">
        <Stat label="Items" value={items.length} sub={data.may.items ? `${mayItems} for you to decide` : 'for an approver'} tone={mayItems ? 'warn' : undefined} />
        <Stat label="Change sets" value={sets.length} sub={sets.length ? `${[['items', sets.filter((x) => x.kind === 'bulk' || x.kind === 'retire' || x.kind === 'items' || x.kind === 'withdraw')], ['shades', sets.filter((x) => x.kind === 'shades')], ['masters', sets.filter((x) => x.kind === 'masters')]].filter(([, xs]) => (xs as typeof sets).length).map(([w, xs]) => `${(xs as typeof sets).reduce((n, x) => n + x.items, 0)} ${w}`).join(', ')} in all, ${maySets} for you to decide` : 'none open'} tone={maySets ? 'warn' : undefined} />
        <Stat label="Master requests" value={data.masters.length} sub={data.may.masters ? `${mayMasters} for you to decide` : 'for an approver'} tone={mayMasters ? 'warn' : undefined} />
        <Stat label="New" value={prices ? `${prices.changes} change${prices.changes === 1 ? '' : 's'}` : 'none open'} sub={prices ? (prices.may_publish ? 'for you to publish' : prices.yours && data.may.prices ? 'has your changes: someone else publishes it' : 'for the price owner') : 'nothing waits'} />
        <Stat label="SAP mappings" value={`${data.erp.ready} of ${data.erp.waiting}`} sub="ready to approve, of those waiting" />
      </div>

      <Policy />

      <section className="block">
        <h3>Items <span className="muted small">a draft is checked first; a checked one is approved, then published</span></h3>
        {!items.length ? <Empty>No item waits.</Empty> : (
          <div className="tablewrap"><table className="grid" data-testid="approve-items">
            <thead><tr><th>#</th><th>Item</th><th>State</th><th>Made</th><th>Risk</th><th>Category</th><th /></tr></thead>
            <tbody>{items.map((x) => (
              <tr key={x.id}>
                <td className="num muted">#{x.id}</td>
                <td><a className="mono strong" href={`#/items/${encodeURIComponent(x.sku_id)}`}>{x.code}</a><div className="small muted">{x.reason ?? ''}</div></td>
                <td><Chip tone={x.state === 'approved' ? 'info' : 'new'}>{x.state}</Chip>{x.checkin === 'waiting' ? <Chip tone="warn">waits for check-in</Chip> : x.checkin ? <Chip tone="live" title={`checked in by ${x.checkin.by}`}>checked in</Chip> : null}{x.check_ok === false && (x.no_worse ? <Chip tone="warn">fails today too, no worse</Chip> : <Chip tone="error">check stops it</Chip>)}</td>
                <td className="small nowrap">{x.made_by}<div className="muted">{when(x.made_at)}</div></td>
                <td>{x.risk && <Chip tone={x.risk === 'low' ? 'live' : x.risk === 'medium' ? 'warn' : 'error'}>{x.risk}</Chip>}</td>
                <td className="small muted">{x.category}</td>
                <td className="nowrap right">
                  {x.may_approve && <button className="sm" disabled={busy} onClick={() => act(() => post(`/proposals/${x.id}/approve`, { reason: 'approved on Approvals' }), `${x.code} approved: publish it`)}>Approve</button>}
                  {x.may_publish && <button className="primary sm" disabled={busy} onClick={() => act(() => post(`/proposals/${x.id}/publish`, { reason: 'published on Approvals' }), `${x.code} is live: every consumer is told`)}>Publish</button>}
                  {!x.may_approve && !x.may_publish && (x.checkin === 'waiting'
                    ? <a className="small" href={`#/checkin/${x.id}`}>for the core design team</a>
                    : <span className="muted small">{x.yours && x.state === 'checked' ? 'yours: someone else approves it' : x.state === 'draft' ? 'check it first' : 'for an approver'}</span>)}
                  {' '}<a className="small" href={`#/items/${encodeURIComponent(x.sku_id)}`}>open</a>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="block">
        <h3>Change sets <span className="muted small">one change over many items, checked item by item, approved and published once</span></h3>
        {!sets.length ? <Empty>No change set waits. Pick items on Items to change them as one, or retire a shade or finish on Masters.</Empty> : <div data-testid="approve-sets">{sets.map((x) => <SetCard key={x.id} s={x} />)}</div>}
      </section>

      <section className="block">
        <h3>Masters <span className="muted small">a board, finish, shade or hardware added, changed, closed or put back</span></h3>
        {!data.masters.length ? <Empty>No request waits.</Empty> : (
          <div className="tablewrap"><table className="grid" data-testid="approve-masters">
            <thead><tr><th>#</th><th>Master</th><th>Asks</th><th>Made</th><th>Source</th><th /></tr></thead>
            <tbody>{data.masters.map((r) => <MasterRow key={r.id} r={r} />)}</tbody>
          </table></div>
        )}
      </section>

      <section className="block">
        <h3>Prices <span className="muted small">costs, the policy and the rules change in New; Latest changes when New is published</span></h3>
        {!prices ? <Empty>No New is open.</Empty> : (
          <div className="row gap wrap">
            <a className="vtag new" href={`#/versions/${encodeURIComponent(prices.id)}`}><code>{prices.id}</code><span>New</span></a>
            <span>{prices.changes} change{prices.changes === 1 ? '' : 's'} by {prices.makers.join(', ') || 'nobody yet'}</span>
            {prices.check ? (prices.check.fresh ? <Chip tone={prices.check.ok ? 'live' : 'error'}>{prices.check.ok ? `check passes, ${prices.check.changed} prices move` : 'check fails'}</Chip> : <Chip tone="warn">changed since its check</Chip>) : <Chip tone="warn">not checked</Chip>}
            {prices.may_publish ? <a className="button sm" href={`#/versions/${encodeURIComponent(prices.id)}`}>Review and publish</a> : <span className="muted small">{prices.yours && data.may.prices ? 'it has your changes: someone else publishes it' : 'for the price owner'}</span>}
          </div>
        )}
      </section>

      <section className="block">
        <h3>SAP mappings <span className="muted small">code fills each item's on publish; the ERP mapper fills the gaps; a person approves an item whole</span></h3>
        {!data.erp.waiting ? <Empty>No mapping waits.</Empty> : (
          <div className="tablewrap"><table className="grid small">
            <thead><tr><th>#</th><th>Item</th><th>Made</th><th>Empty</th><th /></tr></thead>
            <tbody>{data.erp.rows.map((m) => (
              <tr key={m.id}>
                <td className="num muted">#{m.id}</td><td><a className="mono" href={`#/items/${encodeURIComponent(m.sku_id)}`}>{m.code}</a></td>
                <td className="nowrap">{m.made_by}<div className="muted">{when(m.made_at)}</div></td>
                <td>{m.empty.length ? m.empty.map((f) => <Chip key={f} tone="warn">{f.replace(/_/g, ' ')}</Chip>) : <Chip tone="live">complete</Chip>}</td>
                <td className="right">{data.erp.may_approve && !m.empty.length && <button className="sm" disabled={busy} onClick={() => act(() => post(`/erp/${m.id}/approve`), `${m.code}: SAP mapping approved`)}>Approve</button>}</td>
              </tr>
            ))}</tbody>
          </table>{data.erp.waiting > data.erp.rows.length && <p className="muted small">The first {data.erp.rows.length} of {data.erp.waiting}.</p>}</div>
        )}
      </section>

      {data.decided.length > 0 && (
        <section className="block">
          <h3>Master requests decided lately</h3>
          <div className="tablewrap"><table className="grid small"><tbody>{data.decided.map((r) => (
            <tr key={r.id}><td className="num muted">#{r.id}</td><td className="mono">{r.kind} {r.code}</td><td><Chip tone={r.state === 'approved' ? 'live' : 'old'}>{r.state}</Chip></td><td>{r.made_by}</td><td>{r.decided_by}<div className="muted">{when(r.decided_at)}</div></td><td className="why">{r.why ?? ''}</td></tr>
          ))}</tbody></table></div>
        </section>
      )}
    </>
  );
}
