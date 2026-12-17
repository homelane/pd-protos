// Check-in (PD, 7 Nov 2026, docs/app-structure.md): every new module an agent or a person makes waits here for the core
// design team before an approver can pass it. One opens over the page with what a check-in reads: its drawings, its
// price and check, its grade, and the source of every value; it is checked in, or sent back with a reason.
import { useRef, useState } from 'react';
import { ask, get, post, type CheckinItem, type Drawings } from '../api';
import { Chip, Empty, ErrorLine, inr, Loading, PageHead, Panel, Stat, useData, useMe, useToast, when } from '../ui';
import { Canvas, type CanvasApi, type Shot } from '../canvas';
import { hashOf } from './Configurator';

interface Finding { severity: 'stops it' | 'fix' | 'note'; about: string; what: string; seen_in?: string }
interface Review { run: number; state: string; by: string; at: string; cost_usd: number; result: { verdict?: string; summary?: string; findings?: Finding[]; questions?: string[] } | null; error: string | null }
// the pictures the Checker reads: the module as a core designer turns it over
const SHOTS: Shot[] = [{ view: '3d', mode: 'assembled' }, { view: 'front', mode: 'assembled' }, { view: 'side', mode: 'assembled' }, { view: 'plan', mode: 'assembled' }, { view: '3d', mode: 'apart' }, { view: 'plan', mode: 'flat' }];

/** The Checker's review (PD, 8 Nov 2026): Claude reads the canvas's pictures and the module's numbers, and recommends;
 *  the core design team decides. */
function CheckerReview({ id, canvas }: { id: number; canvas: { current: CanvasApi | null } }) {
  const { data, reload } = useData(() => get<{ review: Review | null }>(`/proposals/${id}/review`), [id]);
  const { can } = useMe();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const r = data?.review ?? null, res = r?.result ?? null;
  const go = async () => {
    setBusy(true); setErr(null);
    try {
      const pictures = (await canvas.current?.snap(SHOTS)) ?? [];
      if (!pictures.length) throw new Error('the canvas has not drawn the module yet');
      await ask(`/proposals/${id}/review`, { pictures });
      reload();
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  const order = { 'stops it': 0, fix: 1, note: 2 } as const;
  return (
    <section className="review" data-testid="checker-review">
      <div className="row gap wrap">
        <h3>The Checker's review</h3>
        {res?.verdict && <Chip tone={res.verdict === 'check in' ? 'live' : res.verdict === 'send back' ? 'error' : 'warn'}>{res.verdict}</Chip>}
        <span className="grow" />
        {can('checks.run') && <button className="secondary sm" onClick={go} disabled={busy} data-testid="review-go">{busy ? 'Reviewing (a minute or so)' : r ? 'Review again' : 'Review with Claude'}</button>}
      </div>
      <ErrorLine error={err} />
      {!r && !busy && <div className="small muted">Claude looks at it as you would: six pictures from the canvas (assembled, square on, taken apart, laid out) and its drawings, drilling, price against the module it was made from, and the source of every value. It recommends; you decide.</div>}
      {r && r.error && <div className="conf-stop">The review stopped: {r.error}</div>}
      {res?.summary && <p>{res.summary}</p>}
      {res?.findings && res.findings.length > 0 && (
        <ul className="review-findings">{[...res.findings].sort((a, b) => order[a.severity] - order[b.severity]).map((f, i) => (
          <li key={i}><Chip tone={f.severity === 'stops it' ? 'error' : f.severity === 'fix' ? 'warn' : undefined}>{f.severity}</Chip> <b>{f.about}</b>: {f.what}{f.seen_in ? <span className="small muted"> ({f.seen_in})</span> : null}</li>
        ))}</ul>
      )}
      {res?.questions && res.questions.length > 0 && <details className="small" open><summary>For you to check</summary><ul>{res.questions.map((q) => <li key={q}>{q}</li>)}</ul></details>}
      {r && <div className="small muted">Run #{r.run}, asked by {r.by}, {when(r.at)}, ${r.cost_usd.toFixed(2)} of V2's Claude budget. A recommendation, not a check-in.</div>}
    </section>
  );
}

const tone = (s: CheckinItem['state']) => (s === 'waiting' ? 'warn' : s === 'checked in' ? 'live' : s === 'sent back' ? 'old' : 'new');

function Detail({ x, onDone }: { x: CheckinItem; onDone: () => void }) {
  const { data: d, error } = useData(() => get<Drawings>(`/items/${encodeURIComponent(x.sku_id)}/drawings`, { version: x.version_id }), [x.sku_id, x.version_id]);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const say = useToast();
  const act = async (f: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await f(); say(done); onDone(); } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };
  const drawings = hashOf(x.sku_id, { params: {}, picks: {}, version: x.version_id }, 'drawings');
  const canvas = useRef<CanvasApi | null>(null);
  return (
    <>
      <div className="stats">
        <Stat label="Nucleus's price" value={inr(x.check?.price)} sub="at its own setting" tone={x.check?.price == null ? 'error' : undefined} />
        <Stat label="Check" value={!x.check ? 'not yet' : x.check.ok ? 'passes' : 'stops it'} tone={!x.check ? undefined : x.check.ok ? 'live' : 'error'} sub={x.check ? `${x.check.settings} settings, ${x.check.priced} of ${x.check.finishes} finishes priced` : undefined} />
        <Stat label="Risk" value={x.risk ?? 'ungraded'} tone={x.risk === 'high' ? 'error' : x.risk === 'medium' ? 'warn' : x.risk === 'low' ? 'live' : undefined} sub="the Checker's grade" />
        {d?.agree && <Stat label="Drawn as the bill cuts it" value={`${d.agree.same} of ${d.agree.of}`} sub="panels at their size and thickness" tone={d.agree.same < d.agree.of ? 'warn' : 'live'} />}
      </div>
      {x.reason && <p className="small">Asked: {x.reason}</p>}
      <p className="small muted">Made by {x.made_by} from {x.from_code ?? 'no family'}, {when(x.made_at)}{x.run ? `, run #${x.run}` : ''}.</p>
      {x.check && x.check.stops.length > 0 && <div className="conf-stop"><b>The check stops it</b><ul>{x.check.stops.map((s) => <li key={s}>{s}</li>)}</ul></div>}
      {x.findings.length > 0 && <details className="small"><summary>{x.findings.length} thing{x.findings.length === 1 ? '' : 's'} the Checker found</summary><ul>{x.findings.map((f) => <li key={f}>{f}</li>)}</ul></details>}

      <h3>Its drawings <a className="small" href={drawings}>all of them</a></h3>
      <ErrorLine error={error} />
      {d?.views && <Canvas src={`/api/items/${encodeURIComponent(x.sku_id)}/drawings/inspect.glb?version=${encodeURIComponent(x.version_id)}`} height={380} sheets={d.drilling?.sheets ?? null} api={canvas} />}
      {d?.views && <CheckerReview id={x.id} canvas={canvas} />}
      {!d ? <Empty>Drawing</Empty> : d.views ? (
        <div className="drw-views">
          {(['front', 'side', 'section'] as const).map((k) => (
            <figure key={k} className="drw-sheet"><figcaption>{k === 'front' ? 'Front elevation' : k === 'side' ? 'Side elevation' : 'Section A-A'}</figcaption><div className="drw-svg" dangerouslySetInnerHTML={{ __html: d.views![k] }} /></figure>
          ))}
        </div>
      ) : <Empty>No model.</Empty>}
      {d?.cut_list && <p className="small muted">{d.cut_list.totals.panels} panels, {d.cut_list.totals.area_sqm} m² of board, {d.drilling?.holes ?? 0} holes{d.bom ? `; ${d.bom.coded} of ${d.bom.of} bill of materials lines with a SAP code` : ''}.</p>}

      <h3>Where every value comes from</h3>
      <div className="tablewrap"><table className="grid small" data-testid="checkin-evidence">
        <thead><tr><th>Value</th><th>Source</th><th>Where in it</th></tr></thead>
        <tbody>{x.evidence.map((e, i) => (
          <tr key={i}>
            <td><span className="mono">{e.field}</span>{e.value !== undefined && <div className="muted">{typeof e.value === 'object' ? JSON.stringify(e.value) : String(e.value)}</div>}{e.assumed && <Chip tone="warn">assumed</Chip>}</td>
            <td>{e.source}</td>
            <td>{e.locator}{e.quote && <div className="muted">"{e.quote}"</div>}</td>
          </tr>
        ))}</tbody>
      </table></div>

      {x.sent_back && <div className="notice">Sent back by {x.sent_back.by}: {x.sent_back.why.replace(/^sent back by the core design team: /, '')}</div>}
      {x.checked_in && <div className="notice">Checked in by {x.checked_in.by}, {when(x.checked_in.at)}: it waits for an approver on <a href="#/approvals">Approvals</a>.</div>}
      {(x.may_checkin || x.may_send_back) && (
        <section className="block row gap wrap checkin-act">
          {x.may_checkin && <button className="primary" disabled={busy} onClick={() => act(() => post(`/proposals/${x.id}/checkin`, { reason: 'checked in on Check-in' }), `${x.code} checked in: an approver passes it next`)} data-testid="checkin-yes">Check in</button>}
          {x.may_send_back && <>
            <input className="grow" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why it goes back" data-testid="checkin-why" />
            <button className="secondary" disabled={busy || !why.trim()} onClick={() => act(() => post(`/proposals/${x.id}/send-back`, { why }), `${x.code} sent back`)} data-testid="checkin-back">Send back</button>
          </>}
        </section>
      )}
      {x.yours && x.state === 'waiting' && <p className="small muted">Yours: someone else in the core design team checks it in.</p>}
    </>
  );
}

export default function Checkin({ id }: { id?: string }) {
  const { data, error, reload } = useData(() => get<{ items: CheckinItem[]; may: boolean }>('/checkin'), []);
  const [tab, setTab] = useState<'waiting' | 'all'>('waiting');
  const items = data?.items ?? [];
  const shown = items.filter((x) => tab === 'all' || x.state === 'waiting' || x.state === 'not checked yet');
  const open = id ? items.find((x) => String(x.id) === id) : undefined;
  const close = () => { location.hash = '#/checkin'; };
  return (
    <>
      <PageHead title="Check-in" line="Every new module an agent or a person makes waits here for the core design team, before an approver can pass it: its drawings, its price and the source of every value. Checked in, or sent back with a reason." />
      <ErrorLine error={error} />
      {data && !data.may && <div className="notice">Your role doesn't check modules in: that is the core design team's.</div>}
      <div className="filters">
        <button className={`tab ${tab === 'waiting' ? 'on' : ''}`} onClick={() => setTab('waiting')}>Waiting <small>{items.filter((x) => x.state === 'waiting' || x.state === 'not checked yet').length}</small></button>
        <button className={`tab ${tab === 'all' ? 'on' : ''}`} onClick={() => setTab('all')}>All <small>{items.length}</small></button>
      </div>
      {!data ? <Loading /> : !shown.length ? <Empty>{tab === 'waiting' ? 'No new module waits for check-in.' : 'No new modules yet.'}</Empty> : (
        <div className="tablewrap"><table className="grid" data-testid="checkin-items">
          <thead><tr><th>Module</th><th>Where it stands</th><th className="num">Price</th><th>Check</th><th>Made by</th></tr></thead>
          <tbody>{shown.map((x) => (
            <tr key={x.id} className="click" onClick={() => { location.hash = `#/checkin/${x.id}`; }} data-checkin={x.code}>
              <td><span className="mono strong">{x.code}</span><div className="small muted">{x.name}</div></td>
              <td><Chip tone={tone(x.state)}>{x.state}</Chip></td>
              <td className="num">{inr(x.check?.price)}</td>
              <td>{!x.check ? <span className="muted small">not yet</span> : x.check.ok ? <Chip tone="live">passes</Chip> : <Chip tone="error">stops it</Chip>}{x.risk && <Chip tone={x.risk === 'low' ? 'live' : x.risk === 'medium' ? 'warn' : 'error'}>{x.risk}</Chip>}</td>
              <td className="small nowrap">{x.made_by}<div className="muted">{when(x.made_at)}</div></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {open && (
        <Panel title={<><span className="mono">{open.code}</span> {open.name}</>} sub={<Chip tone={tone(open.state)}>{open.state}</Chip>} onClose={close} wide>
          <Detail x={open} onDone={() => { reload(); }} />
        </Panel>
      )}
    </>
  );
}
