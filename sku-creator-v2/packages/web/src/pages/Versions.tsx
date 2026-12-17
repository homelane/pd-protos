// Versions: New, Latest and the Old ones. New's difference against Latest, row by row; its check (every live item
// priced on both, selling rates proved, the rules run again when a tier changed); publish, by the price owner, or drop.
// A published version's undo is a New that puts back every row it changed.
import { useState } from 'react';
import { get, post, type Change, type CheckResult, type Overview, type VersionRecord } from '../api';
import { brief, Chip, Empty, ErrorLine, Field, inr, num, PageHead, pct, Stat, UndoButton, useAct, useData, useMe, VersionTag, when } from '../ui';
import { ChangeRows } from './Activity';

type Full = { record: VersionRecord; check: CheckResult | null; fresh: boolean; diff: { rates: { key: string; city: string; unit?: string; label: string | null; before: number | null; after: number | null }[]; policy: { layer: string; key: string; before: unknown; after: unknown }[] } | null };

function CheckView({ c, fresh }: { c: CheckResult; fresh: boolean }) {
  const broken = c.rules_newly_broken ?? [];
  return (
    <section className="block">
      <h3>The check {fresh ? '' : <Chip tone="warn">New has changed since: check again</Chip>}</h3>
      <div className="stats">
        <Stat label="Result" value={c.ok ? 'Passes' : 'Fails'} tone={c.ok ? 'live' : 'error'} sub={when(c.at)} />
        <Stat label="Live items" value={num(c.items, 0)} sub={`${num(c.priced.after, 0)} priced`} />
        <Stat label="Prices that move" value={num(c.summary.changed, 0)} sub={c.summary.median_pct == null ? 'none' : `median ${pct(c.summary.median_pct)}, ${pct(c.summary.p10_pct)} to ${pct(c.summary.p90_pct)}`} />
        <Stat label="Lose their price" value={num(c.lost_price.length, 0)} tone={c.lost_price.length ? 'error' : undefined} />
        <Stat label="Selling rates off" value={num(c.selling_differs.length, 0)} tone={c.selling_differs.length ? 'error' : undefined} sub="against costs, to the rupee" />
        {c.rules_sweep && <Stat label="Now break a must-have" value={num(broken.length, 0)} tone={broken.length ? 'error' : undefined} sub={`${c.rules_sweep.items} items through the rules, ${(c.rules_sweep.ms / 1000).toFixed(1)} s`} />}
        {c.offers && <Stat label="Offer differently" value={num(c.offers.items, 0)} tone={c.offers.unpriced.some((u) => u.tier !== 'good') ? 'error' : c.offers.unpriced.length ? 'warn' : undefined} sub={`+${c.offers.added} finishes, -${c.offers.withheld}; ${c.offers.unpriced.length} can't be priced`} />}
      </div>
      {!!c.offers?.unpriced.length && <table className="grid"><thead><tr><th>Item</th><th>Slot</th><th>Finish offered</th><th>Tier</th><th>Why it can't be priced</th></tr></thead><tbody>{c.offers.unpriced.slice(0, 50).map((u, i) => <tr key={i}><td className="mono">{u.code}</td><td>{u.slot}</td><td>{u.finish}</td><td>{u.tier === 'good' ? 'Good-to-have' : 'Must-have'}</td><td className="why">{u.why}</td></tr>)}</tbody></table>}
      {broken.length > 0 && <table className="grid"><thead><tr><th>Item</th><th>Rule</th><th>What it breaks</th></tr></thead><tbody>{broken.slice(0, 50).map((b, i) => <tr key={i}><td className="mono">{b.code}</td><td className="mono">{b.rule}</td><td>{b.message}</td></tr>)}</tbody></table>}
      {c.lost_price.length > 0 && <table className="grid"><thead><tr><th>Item</th><th>City</th><th>Missing</th></tr></thead><tbody>{c.lost_price.slice(0, 50).map((b, i) => <tr key={i}><td className="mono">{b.code}</td><td>{b.city}</td><td className="mono">{b.missing}</td></tr>)}</tbody></table>}
      {c.moves.length > 0 && (
        <>
          <h4>Biggest moves</h4>
          <table className="grid"><thead><tr><th>Item</th><th>Category</th><th className="num">Before</th><th className="num">After</th><th className="num">Move</th></tr></thead>
            <tbody>{[...c.moves].sort((a, b) => Math.abs(b.pct ?? 0) - Math.abs(a.pct ?? 0)).slice(0, 12).map((m) => <tr key={m.code}><td className="mono">{m.code}</td><td>{m.category}</td><td className="num">{inr(m.before)}</td><td className="num">{inr(m.after)}</td><td className={`num ${(m.pct ?? 0) > 0 ? 'up' : 'down'}`}>{pct(m.pct)}</td></tr>)}</tbody></table>
        </>
      )}
    </section>
  );
}

function One({ id }: { id: string }) {
  const { act, busy } = useAct();
  const { me, can } = useMe();
  const [reason, setReason] = useState('');
  const { data, error } = useData(() => get<Full>(`/versions/${encodeURIComponent(id)}`), [id]);
  const ch = useData(() => (can('see.activity') ? get<Change[]>('/activity', { limit: '400' }) : Promise.resolve([])), [id]);
  if (error) return <ErrorLine error={error} />;
  if (!data) return <Empty>Loading</Empty>;
  const { record: r, check, fresh, diff } = data;
  // a role that doesn't see costs is sent what changed, not the values
  const hidden = !!(diff as { hidden?: string } | null)?.hidden;
  const mine = (ch.data ?? []).filter((c) => c.version_id === id && c.action !== 'version.check');
  const publish = (ch.data ?? []).find((c) => c.action === 'version.publish' && c.version_id === id);
  return (
    <div className="version">
      <div className="version-head">
        <VersionTag id={r.id} state={r.state} />
        <span className="muted">{r.reason}</span>
      </div>
      <div className="stats">
        <Stat label="Made" value={r.made_by} sub={when(r.made_at)} />
        <Stat label="From" value={r.parent ?? 'nothing before it'} />
        <Stat label="Cities" value={r.cities.map((c) => (c === '*' ? 'all India' : c)).join(', ')} />
        {r.published_by && <Stat label="Published" value={r.published_by} sub={when(r.published_at)} />}
      </div>
      {r.state === 'new' && (can('checks.run') || can('prices.publish')) && (
        <section className="block actions-block">
          <div className="row gap">
            {can('checks.run') && <button disabled={busy} onClick={() => act(() => post(`/versions/${encodeURIComponent(id)}/check`), (x: unknown) => ((x as CheckResult).ok ? 'The check passes' : 'The check fails: see why below'))} data-testid="check">Check New</button>}
            {can('prices.publish') && <><Field label="Why it is published"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="what changes and why" data-testid="publish-reason" /></Field>
            <button className="primary" disabled={busy || !reason.trim() || !check?.ok || !fresh} onClick={() => act(() => post(`/versions/${encodeURIComponent(id)}/publish`, { reason }), `${id} is Latest`).then(() => setReason(''))} data-testid="publish">Publish as Latest</button>
            <button className="ghost" disabled={busy} onClick={() => act(() => post(`/versions/${encodeURIComponent(id)}/drop`, { reason: 'dropped on Versions' }), `${id} dropped: undo it from Activity`).then(() => { location.hash = '#/versions'; })} data-testid="drop">Drop New</button></>}
          </div>
          {can('prices.publish') && !can('approve.own') && mine.some((c) => c.who === me?.name && !c.undone_by && !c.undoes) && <p className="small up">You made some of New's changes, and your role doesn't approve its own work: someone else publishes it.</p>}
          <p className="muted small">Publishing makes it Latest; Latest becomes Old. It needs a passing check of New as it is now. Nothing is overwritten: every version stays readable, and saved designs keep the one they were priced on.</p>
        </section>
      )}
      {r.state !== 'new' && publish && (
        <section className="block">
          <div className="row gap"><span>Undo this publish: a New that puts back every row it changed, checked, for the price owner to publish.</span><UndoButton c={publish} /></div>
        </section>
      )}
      {diff && (
        <section className="block">
          <h3>Against {r.parent}</h3>
          {!diff.rates.length && !diff.policy.length ? <Empty>The same rows as {r.parent}.</Empty> : (
            <table className="grid" data-testid="diff">
              <thead><tr><th>Layer</th><th>What</th><th>City</th><th className="num">Was</th><th className="num">Is</th></tr></thead>
              <tbody>
                {diff.rates.map((x) => <tr key={`${x.key}|${x.city}`}><td>Cost</td><td><span className="mono">{x.key}</span>{x.label && <span className="muted"> {x.label}</span>}</td><td>{x.city === '*' ? 'all India' : x.city}</td><td className="num">{hidden ? 'not shown' : x.before == null ? 'none' : `${inr(x.before, true)} / ${x.unit}`}</td><td className="num">{hidden ? 'not shown' : x.after == null ? 'taken out' : `${inr(x.after, true)} / ${x.unit}`}</td></tr>)}
                {diff.policy.map((x) => <tr key={`${x.layer}|${x.key}`}><td>{x.layer === 'rule' ? 'Rule' : x.layer === 'offer' ? 'Offer' : 'Policy'}</td><td className="mono">{x.layer === 'rule' || x.layer === 'offer' ? x.key : `${x.layer} ${x.key}`}</td><td /><td className="num">{hidden && x.layer !== 'rule' && x.layer !== 'offer' ? 'not shown' : x.layer === 'rule' && x.before == null ? "the rulebook's" : brief(x.before)}</td><td className="num">{hidden && x.layer !== 'rule' && x.layer !== 'offer' ? 'not shown' : x.layer === 'rule' && x.after == null ? "the rulebook's" : brief(x.after)}</td></tr>)}
              </tbody>
            </table>
          )}
        </section>
      )}
      {check ? <CheckView c={check} fresh={fresh} /> : r.state === 'new' && <Empty>Not checked yet.</Empty>}
      {can('see.activity') && <section className="block"><h3>Changes in it</h3><ChangeRows rows={mine} compact /></section>}
    </div>
  );
}

export default function Versions({ id, overview }: { id?: string; overview: Overview | null }) {
  const canOpen = useMe().can('prices.edit');
  const { data, error } = useData(() => get<(VersionRecord & { check: { ok: boolean; changed: number; median_pct: number | null } | null })[]>('/versions'), []);
  const { act, busy } = useAct();
  const sel = id ?? overview?.new?.id ?? overview?.latest?.id;
  return (
    <>
      <PageHead title="Versions" line="Costs, the policy and rule tiers are frozen together in a price version. Changes go into New only; Latest is what everything prices on; Old stay readable for every design priced on them."
        right={!overview?.new && canOpen && <button disabled={busy} onClick={() => act(() => post<{ version: string }>('/versions/new', { reason: 'opened on Versions' }), (r) => `${r.version} is New`)} data-testid="new-version">Open New from Latest</button>} />
      <ErrorLine error={error} />
      <div className="split">
        <ul className="vlist">
          {(data ?? []).map((v) => (
            <li key={v.id} className={v.id === sel ? 'on' : ''}>
              <a href={`#/versions/${encodeURIComponent(v.id)}`}>
                <VersionTag id={v.id} state={v.state} />
                <span className="muted small">{v.reason}</span>
                {v.check && <span className="small">{v.check.ok ? 'check passes' : 'check fails'}{v.check.changed ? `, ${v.check.changed} prices move` : ''}</span>}
              </a>
            </li>
          ))}
        </ul>
        <div className="split-main">{sel ? <One id={sel} key={sel} /> : <Empty>No versions.</Empty>}</div>
      </div>
    </>
  );
}
