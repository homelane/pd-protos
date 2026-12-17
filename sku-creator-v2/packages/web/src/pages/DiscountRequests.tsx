// Discounts, Requests (discount system step 4, 10 Nov 2026): the inbox for the signed-in manager (what waits for them,
// for how long, and the quote value), with approve, counter and decline; the grants given; the ledger; and, for the
// discount master, the flow rule (routing, how long an approver has, how long a grant lasts). A Sales Champ has no
// screen: they ask and see the answer in Homebook.
import { Fragment, useState } from 'react';
import { get, post, type AuthorityData, type DiscountEvent, type DiscountGrant, type DiscountRequest, type FlowRule, type RequestDetail, type RequestsData } from '../api';
import { Chip, Empty, ErrorLine, Field, inr, Stat, useAct, useData, useMe } from '../ui';

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const left = (iso: string | null) => {
  if (!iso) return '';
  const h = (Date.parse(iso) - Date.now()) / 3600_000;
  return h >= 0 ? `${h < 1 ? '<1' : Math.round(h)} h left` : `${Math.round(-h)} h late`;
};
const STATE: Record<string, { tone?: 'new' | 'warn' | 'error'; label: string }> = { pending: { tone: 'new', label: 'waiting' }, granted: { label: 'granted' }, declined: { tone: 'error', label: 'declined' }, cancelled: { label: 'taken back' }, refused: { tone: 'error', label: 'refused' } };
const KIND: Record<string, string> = { asked: 'asked', routed: 'sent to', approved: 'approved', countered: 'countered', declined: 'declined', granted: 'granted', escalated: 'passed up', escalated_late: 'went up, late', late: 'late', cancelled: 'taken back', refused: 'refused', expired: 'expired', void: 'ended' };

function Decide({ r, done }: { r: DiscountRequest; done: () => void }) {
  const { act, busy } = useAct();
  const [mode, setMode] = useState<'' | 'counter' | 'decline'>('');
  const [amount, setAmount] = useState(String(Math.round(r.amount / 2)));
  const [why, setWhy] = useState('');
  const send = (body: object, msg: string) => act(() => post(`/discount/requests/${r.id}/decide`, body), msg).then((x) => { if (x) { setMode(''); done(); } });
  return (
    <div className="row gap wrap" data-testid={`decide-${r.id}`}>
      <button className="primary sm" disabled={busy} onClick={() => send({ action: 'approve' }, `${inr(r.amount)} granted`)}>Approve {inr(r.amount)}</button>
      <button className="secondary sm" onClick={() => setMode(mode === 'counter' ? '' : 'counter')}>Counter</button>
      <button className="ghost sm" onClick={() => setMode(mode === 'decline' ? '' : 'decline')}>Decline</button>
      <button className="ghost sm" disabled={busy} onClick={() => act(() => post(`/discount/requests/${r.id}/escalate`, {}), 'Passed up').then((x) => x && done())}>Pass up</button>
      {mode === 'counter' && <form className="row gap" onSubmit={(e) => { e.preventDefault(); send({ action: 'counter', amount: Number(amount) }, `Countered at ${inr(Number(amount))}`); }}>
        <input type="number" min={1} max={r.amount - 1} value={amount} onChange={(e) => setAmount(e.target.value)} style={{ width: 110 }} aria-label="Counter amount" />
        <button type="submit" className="primary sm" disabled={busy || !(Number(amount) > 0 && Number(amount) < r.amount)}>Counter at {inr(Number(amount) || 0)}</button></form>}
      {mode === 'decline' && <form className="row gap" onSubmit={(e) => { e.preventDefault(); send({ action: 'decline', decline_reason: why }, 'Declined'); }}>
        <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="why (needed)" style={{ minWidth: 220 }} aria-label="Reason for declining" />
        <button type="submit" className="primary sm" disabled={busy || !why.trim()}>Decline</button></form>}
    </div>
  );
}

function Detail({ id, may, reload }: { id: number; may: boolean; reload: () => void }) {
  const { data, error, reload: again } = useData(() => get<RequestDetail>(`/discount/requests/${id}`), [id]);
  if (error) return <ErrorLine error={error} />;
  if (!data) return <Empty>Loading</Empty>;
  const r = data.request;
  return (
    <div className="block" data-testid="request-detail">
      <p className="small">{r.requester_name} asked for <b>{inr(r.amount)}</b> ({+(r.pct * 100).toFixed(2)}% of {inr(r.value)}) on <b>{r.quote}</b>: {r.reason_code}{r.reason_text ? `, ${r.reason_text}` : ''}.</p>
      {r.state === 'pending' && may && <Decide r={r} done={() => { reload(); again(); }} />}
      {r.decline_reason && <p className="small">Declined: {r.decline_reason}</p>}
      {r.refused_why && <p className="small">Refused: {r.refused_why}</p>}
      <div className="tablewrap"><table className="grid"><thead><tr><th>When</th><th>Step</th><th>By</th><th>Note</th><th>Rule</th></tr></thead>
        <tbody>{data.events.map((e) => <tr key={e.id}><td className="small">{when(e.at)}</td><td>{KIND[e.kind] ?? e.kind}</td><td>{e.actor}</td><td className="small">{e.note}</td><td className="small muted">{e.rule}</td></tr>)}</tbody></table></div>
      {data.grants.map((g) => <p key={g.id} className="small">Grant {g.id}: {inr(g.amount)} to {g.member_name}, from {g.given_by_name}, until {when(g.expires_at)} <Chip tone={g.state === 'active' ? 'new' : undefined}>{g.state}</Chip></p>)}
    </div>
  );
}

function FlowBox() {
  const { data, error, reload } = useData(() => get<AuthorityData>('/discount/authority'), []);
  const { act, busy } = useAct();
  const [d, setD] = useState<{ routing: string; sla_hours: string; grant_days: string; tolerance_pct: string; reasons: string } | null>(null);
  const [source, setSource] = useState('');
  if (error || !data) return null;
  const f = data.flow ?? data.start.flow;
  const edit = () => setD({ routing: f.routing, sla_hours: String(f.sla_hours), grant_days: String(f.grant_days), tolerance_pct: String(f.tolerance_pct), reasons: f.reasons.join(', ') });
  const save = () => act(() => post<{ version: string }>('/discount/authority', { flow: { routing: d!.routing, sla_hours: Number(d!.sla_hours), grant_days: Number(d!.grant_days), tolerance_pct: Number(d!.tolerance_pct), reasons: d!.reasons.split(',').map((x) => x.trim()).filter(Boolean), ...(data.flow?.decided ? { decided: data.flow.decided } : {}) }, source }), (r) => `Flow rule in ${r.version}`).then((r) => { if (r) { setD(null); setSource(''); reload(); } });
  return (
    <section className="block" data-testid="flow-rule">
      <div className="row gap wrap"><h3>Request rule <span className="muted small">how a request is routed and how long things last, on {data.version}</span></h3>
        {JSON.stringify(data.flow) !== JSON.stringify(data.latest.flow) && data.flow && <Chip tone="new">changed in New</Chip>}
        {!data.latest.flow && !data.flow && <Chip title="no flow rule is published, so requests use these placeholder numbers">placeholder, not published</Chip>}
        {data.flow?.decided && <Chip title={data.flow.note}>{data.flow.decided}</Chip>}</div>
      {!d && <div className="stats">
        <Stat label="Routing" value={f.routing === 'lowest_able' ? 'Lowest who can' : 'Direct manager first'} sub={f.routing === 'lowest_able' ? 'straight to the lowest manager whose limit covers it' : 'they may pass it up'} />
        <Stat label="An approver has" value={`${f.sla_hours} h`} sub="then it goes up a level, flagged" />
        <Stat label="A grant lasts" value={`${f.grant_days} days`} sub="unapplied, then its quota goes back" />
        <Stat label="Quote may move" value={`${f.tolerance_pct}%`} sub="before a grant is checked again" />
      </div>}
      {!d && <p className="small muted">Reasons a champ can pick: {f.reasons.join(', ')}.</p>}
      {d && (
        <form className="row gap wrap" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <Field label="Routing"><select value={d.routing} onChange={(e) => setD({ ...d, routing: e.target.value })}><option value="lowest_able">lowest manager who can give it</option><option value="direct_first">direct manager first</option></select></Field>
          <Field label="Approver has (hours)"><input type="number" min={1} value={d.sla_hours} onChange={(e) => setD({ ...d, sla_hours: e.target.value })} style={{ width: 90 }} /></Field>
          <Field label="Grant lasts (days)"><input type="number" min={1} value={d.grant_days} onChange={(e) => setD({ ...d, grant_days: e.target.value })} style={{ width: 90 }} /></Field>
          <Field label="Tolerance (%)"><input type="number" min={0} max={50} value={d.tolerance_pct} onChange={(e) => setD({ ...d, tolerance_pct: e.target.value })} style={{ width: 90 }} /></Field>
          <Field label="Reasons (comma separated)"><input value={d.reasons} onChange={(e) => setD({ ...d, reasons: e.target.value })} style={{ minWidth: 320 }} /></Field>
          <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="why: a decision, a document" style={{ minWidth: 240 }} data-testid="flow-source" />
          <button type="submit" className="primary" disabled={busy || !source.trim()} data-testid="flow-save">Put in New</button>
          <button type="button" className="ghost" onClick={() => setD(null)}>Cancel</button>
        </form>
      )}
      {!d && data.may_edit && <div className="row gap"><button className="secondary" onClick={edit} data-testid="flow-edit">{data.flow ? 'Change the rule' : 'Set the rule'}</button></div>}
    </section>
  );
}

export function Requests() {
  const { can } = useMe();
  const [show, setShow] = useState<'mine' | 'pending' | 'all'>('pending');
  const { data, error, reload } = useData(() => get<RequestsData>(`/discount/requests${show === 'all' ? '' : show === 'pending' ? '?state=pending' : '?state=pending&approver=me'}`), [show]);
  const [open, setOpen] = useState<number | null>(null);
  const grants = useData(() => get<{ grants: DiscountGrant[] }>('/discount/grants?state=active'), []);
  const led = useData(() => get<{ events: DiscountEvent[] }>('/discount/ledger'), []);
  const [tab, setTab] = useState<'requests' | 'grants' | 'ledger'>('requests');
  if (error) return <ErrorLine error={error} />;
  if (!data) return <Empty>Loading</Empty>;
  const rows = data.requests, waiting = rows.filter((r) => r.state === 'pending');
  const refresh = () => { reload(); grants.reload(); led.reload(); };
  return (
    <>
      <div className="stats">
        <Stat label="Waiting" value={waiting.length} sub={data.me ? `${waiting.filter((r) => r.approver === data.me).length} for you` : undefined} />
        <Stat label="Late" value={waiting.filter((r) => r.flagged || (r.due_at && Date.parse(r.due_at) < Date.now())).length} tone={waiting.some((r) => r.flagged) ? 'warn' : undefined} sub="past their time" />
        <Stat label="Asked for" value={inr(waiting.reduce((a, r) => a + r.amount, 0))} sub="across what waits" />
        <Stat label="Grants active" value={grants.data?.grants.length ?? '-'} />
      </div>
      <div className="filters" role="tablist">
        {([['requests', 'Requests'], ['grants', 'Grants'], ['ledger', 'Ledger']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === 'requests' && <section className="block" data-testid="requests">
        <div className="row gap wrap">
          <select value={show} onChange={(e) => setShow(e.target.value as typeof show)} aria-label="Show"><option value="pending">Waiting</option>{data.me && <option value="mine">Waiting for me</option>}<option value="all">Everything</option></select>
          {!data.flow_published && <Chip title="no flow rule is published yet">placeholder rule</Chip>}
        </div>
        {!rows.length && <Empty>{show === 'all' ? 'No request has been made yet. A champ asks in Homebook.' : 'Nothing waits.'}</Empty>}
        {!!rows.length && <div className="tablewrap"><table className="grid">
          <thead><tr><th>Quote</th><th>Asked by</th><th className="num">Wants</th><th className="num">On a quote of</th><th>Why</th><th>With</th><th>Time</th><th /></tr></thead>
          <tbody>{rows.map((r) => (
            <Fragment key={r.id}>
              <tr className={r.flagged ? 'moved' : ''} onClick={() => setOpen(open === r.id ? null : r.id)} style={{ cursor: 'pointer' }} data-testid={`request-${r.id}`}>
                <td className="mono">{r.quote}</td><td>{r.requester_name}</td><td className="num strong">{inr(r.decided_amount ?? r.amount)}{r.decision === 'countered' && <span className="muted small"> of {inr(r.amount)}</span>}</td><td className="num">{inr(r.value)}</td>
                <td className="small">{r.reason_code}</td><td>{r.approver_name ?? ''}</td>
                <td className="small">{r.state === 'pending' ? <>{left(r.due_at)}{r.escalations > 0 && <> · passed up {r.escalations}×</>}</> : when(r.decided_at ?? r.raised_at)}</td>
                <td><Chip tone={STATE[r.state].tone}>{STATE[r.state].label}</Chip>{r.flagged && <Chip tone="warn">late</Chip>}</td>
              </tr>
              {open === r.id && <tr><td colSpan={8}><Detail id={r.id} may={data.may_decide && (r.approver === data.me || can('discount.approve'))} reload={refresh} /></td></tr>}
            </Fragment>
          ))}</tbody></table></div>}
        <p className="small muted">A champ asks in Homebook. Inside their own quota it is granted at once; otherwise it goes to the lowest manager above them who may give it. An approval is drawn from the approver's quota. Nobody decides their own request.</p>
      </section>}
      {tab === 'grants' && <section className="block" data-testid="grants">
        {!grants.data?.grants.length ? <Empty>No active grants.</Empty> : <div className="tablewrap"><table className="grid">
          <thead><tr><th>Quote</th><th>For</th><th className="num">Amount</th><th className="num">On a quote of</th><th>Given by</th><th>Until</th><th /></tr></thead>
          <tbody>{grants.data.grants.map((g) => (
            <tr key={g.id}><td className="mono">{g.quote}</td><td>{g.member_name}</td><td className="num strong">{inr(g.amount)}</td><td className="num">{inr(g.quote_value)}</td><td>{g.given_by_name}</td><td className="small">{when(g.expires_at)}</td>
              <td>{can('discount.manage') && <VoidButton id={g.id} done={refresh} />}</td></tr>
          ))}</tbody></table></div>}
      </section>}
      {tab === 'ledger' && <section className="block" data-testid="ledger">
        {!led.data?.events.length ? <Empty>Nothing in the ledger yet.</Empty> : <div className="tablewrap"><table className="grid">
          <thead><tr><th>When</th><th>Quote</th><th>For</th><th>Step</th><th>By</th><th>Note</th><th>Rule</th></tr></thead>
          <tbody>{led.data.events.map((e) => <tr key={e.id}><td className="small">{when(e.at)}</td><td className="mono">{e.quote}</td><td>{e.requester_name}</td><td>{KIND[e.kind] ?? e.kind}</td><td>{e.actor}</td><td className="small">{e.note}</td><td className="small muted">{e.rule}</td></tr>)}</tbody></table></div>}
      </section>}
      {can('discount.manage') && <FlowBox />}
    </>
  );
}

function VoidButton({ id, done }: { id: number; done: () => void }) {
  const { act, busy } = useAct();
  const [why, setWhy] = useState('');
  const [on, setOn] = useState(false);
  if (!on) return <button className="ghost sm" onClick={() => setOn(true)}>End</button>;
  return <form className="row gap" onSubmit={(e) => { e.preventDefault(); act(() => post(`/discount/grants/${id}/void`, { reason: why }), 'Grant ended, quota given back').then((r) => { if (r) { setOn(false); done(); } }); }}>
    <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="why" style={{ width: 160 }} aria-label="Why it is ended" />
    <button type="submit" className="primary sm" disabled={busy || !why.trim()}>End it</button></form>;
}
