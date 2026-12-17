// Rules: every construction, catalogue and preset rule the item check runs, with its basis and source. A rule's tier
// is a row in the price version: a must-have stops an item that breaks it, a good-to-have warns, off is not run. A
// change goes into New; its check runs the rules over every live item and stops the publish if one now breaks a
// must-have. The rules' own numbers stay in code until phase 6.
import { lazy, Suspense, useState } from 'react';
import { get, post, type Overview, type VersionRecord } from '../api';
import { Chip, Empty, ErrorLine, PageHead, useAct, useData, useMe, VersionTag } from '../ui';

interface Rule {
  id: string; set: string; kind: string; basis: string; tier: 'must' | 'good' | null; title: string; why: string; source: { title: string; doc?: string; quote?: string; locator?: string };
  changeable: boolean; version_tier: 'must' | 'good' | 'off' | null; latest_tier: 'must' | 'good' | 'off' | null;
}
const label = (t: string | null, basis: string) => (t === 'must' ? 'Must-have' : t === 'good' ? 'Good-to-have' : t === 'off' ? 'Off' : basis === 'convention' ? 'Advises' : 'As its check says');

interface Param { key: string; label: string; unit: string; rule: string; source: string; default: number; version_value: number | null; latest_value: number | null }

/** The rules' numbers (phase 6): code's values, the version's where it sets its own; a change goes into New. */
function Numbers({ params, isNew }: { params: Param[]; isNew: boolean }) {
  const { act, busy } = useAct();
  const editable = useMe().can('prices.edit');
  const [edit, setEdit] = useState<{ key: string; value: string; source: string } | null>(null);
  return (
    <section className="block">
      <h3>The rules' numbers <span className="muted small">rows in the price version: code's value until a version sets its own</span></h3>
      <div className="tablewrap">
        <table className="grid" data-testid="rule-numbers">
          <thead><tr><th>Number</th><th>Rule</th><th className="num">Code's</th><th className="num">This version</th><th>Source</th><th /></tr></thead>
          <tbody>{params.map((p) => {
            const now = p.version_value ?? p.default, moved = isNew && (p.version_value ?? null) !== (p.latest_value ?? null);
            return [
              <tr key={p.key} className={moved ? 'moved' : ''}>
                <td><b>{p.label}</b> <span className="mono muted small">{p.key}</span></td><td className="mono small">{p.rule}</td>
                <td className="num">{p.default} {p.unit}</td><td className="num strong">{now} {p.unit}{moved && <div className="muted small">Latest: {p.latest_value ?? p.default}</div>}</td>
                <td className="why small">{p.source}</td>
                <td>{editable && <button className="secondary sm" onClick={() => setEdit(edit?.key === p.key ? null : { key: p.key, value: String(now), source: '' })} data-testid={`param-${p.key}`}>Change</button>}</td>
              </tr>,
              edit?.key === p.key && (
                <tr key={`${p.key}-e`} className="editing"><td colSpan={6}>
                  <form className="row gap wrap" onSubmit={(e) => { e.preventDefault(); act(() => post('/rules/param', { key: p.key, value: Number(edit.value), source: edit.source }), `${p.label}: ${edit.value} ${p.unit} in New`).then((r) => r && setEdit(null)); }}>
                    <input type="number" value={edit.value} onChange={(e) => setEdit({ ...edit, value: e.target.value })} style={{ width: 110 }} data-testid="param-value" />
                    <input value={edit.source} onChange={(e) => setEdit({ ...edit, source: e.target.value })} placeholder="why: a document, a decision" style={{ minWidth: 280 }} data-testid="param-source" />
                    <button type="submit" className="primary" disabled={busy || !edit.source.trim()} data-testid="param-save">Put in New</button>
                    <button type="button" className="ghost" onClick={() => setEdit(null)}>Cancel</button>
                  </form>
                </td></tr>
              ),
            ];
          })}</tbody>
        </table>
      </div>
    </section>
  );
}

const Finishes = lazy(() => import('./Offers'));

/** The Rules screen: the rulebook, and the finish rules (the old Offers screen, moved here 10 Nov 2026) as a tab beside it. */
export default function Rules({ overview, tab }: { overview: Overview | null; tab?: string }) {
  const on = tab === 'finishes' ? 'finishes' : 'rulebook';
  const go = (t: string) => { location.hash = t === 'finishes' ? '#/rules/finishes' : '#/rules'; };
  return (
    <>
      <div className="filters" role="tablist">
        <button role="tab" className={`tab ${on === 'rulebook' ? 'on' : ''}`} onClick={() => go('rulebook')} data-testid="rules-tab-rulebook">Rulebook</button>
        <button role="tab" className={`tab ${on === 'finishes' ? 'on' : ''}`} onClick={() => go('finishes')} data-testid="rules-tab-finishes">Finishes</button>
      </div>
      {on === 'finishes' ? <Suspense fallback={null}><Finishes embedded /></Suspense> : <Rulebook overview={overview} />}
    </>
  );
}

function Rulebook({ overview }: { overview: Overview | null }) {
  const v = overview?.new?.id ?? overview?.latest?.id;
  const { data, error } = useData(() => (v ? get<{ version: VersionRecord; rules: Rule[]; params: Param[] }>('/rules', { version: v }) : Promise.resolve(null)), [v]);
  const { act, busy } = useAct();
  const [set, setSet] = useState('');
  const [q, setQ] = useState('');
  const [pending, setPending] = useState<{ id: string; tier: string } | null>(null);
  const [why, setWhy] = useState('');
  const editable = useMe().can('prices.edit');
  // the ones with a tier to change first; the ones that work a value out after
  const rules = (data?.rules ?? []).filter((r) => (!set || r.set === set) && (!q || `${r.id} ${r.title} ${r.why} ${r.source.title}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => Number(b.changeable) - Number(a.changeable));
  const changed = (data?.rules ?? []).filter((r) => (r.version_tier ?? null) !== (r.latest_tier ?? null)).length;
  return (
    <>
      <PageHead title="Rules" line="What the item check enforces. A must-have stops an item that breaks it; a good-to-have warns; a rule turned off is not run. A change goes into New, and New's check runs every live item through the rules again." />
      <ErrorLine error={error} />
      {data && (
        <div className="row gap wrap meta">
          <VersionTag id={data.version.id} state={data.version.state} />
          <span className="muted">{data.rules.length} rules, {data.rules.filter((r) => r.version_tier).length} graded differently from the rulebook</span>
          {data.version.state === 'new' && changed > 0 && <Chip tone="new">{changed} changed in New</Chip>}
          <input className="search" placeholder="Find a rule" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      )}
      {data && <Numbers params={data.params} isNew={data.version.state === 'new'} />}
      <div className="filters">{[['', 'All'], ['construction', 'Construction'], ['catalogue', 'Catalogue'], ['preset', 'Presets']].map(([k, l]) => <button key={k} className={`tab ${set === k ? 'on' : ''}`} onClick={() => setSet(k)}>{l}</button>)}</div>
      {data && !rules.length && <Empty>No rule matches.</Empty>}
      <div className="tablewrap">
        <table className="grid rules" data-testid="rules">
          <thead><tr><th>Rule</th><th>Basis</th><th>Rulebook</th><th>This version</th><th>Source</th></tr></thead>
          <tbody>
            {rules.map((r) => {
              const now = r.version_tier ?? r.tier;
              const moved = (r.version_tier ?? null) !== (r.latest_tier ?? null);
              return [
                <tr key={r.id} className={moved ? 'moved' : ''} data-rule={r.id}>
                  <td><b>{r.title}</b> <span className="mono muted small">{r.id}</span><div className="small muted">{r.why}</div></td>
                  <td>{r.basis}<div className="muted small">{r.kind}</div></td>
                  <td>{r.changeable ? label(r.tier, r.basis) : 'Works a value out'}</td>
                  <td>
                    {r.changeable && !editable ? <b>{label(now, r.basis)}</b> : r.changeable ? (
                      <select value={pending?.id === r.id ? pending.tier : now ?? ''} onChange={(e) => { setPending({ id: r.id, tier: e.target.value }); setWhy(''); }} aria-label={`Tier of ${r.id}`} data-testid={`tier-${r.id}`}>
                        {!r.tier && <option value="">As its check says</option>}
                        <option value="must">Must-have</option><option value="good">Good-to-have</option><option value="off">Off</option>
                      </select>
                    ) : <span className="muted">no tier</span>}
                    {moved && <div className="small muted">Latest: {label(r.latest_tier ?? r.tier, r.basis)}</div>}
                  </td>
                  <td className="small">{r.source.title}{r.source.quote && <div className="muted">"{r.source.quote}"</div>}</td>
                </tr>,
                pending?.id === r.id && (
                  <tr key={`${r.id}-e`} className="editing"><td colSpan={5}>
                    <form className="row gap wrap" onSubmit={(e) => { e.preventDefault(); act(() => post('/rules', { id: r.id, tier: pending.tier || r.tier, source: why, reason: `${r.id} made ${pending.tier || 'as the rulebook'}` }), `${r.title}: ${label(pending.tier || r.tier, r.basis)} in New`).then((x) => { if (x) setPending(null); }); }}>
                      <span>{r.title} becomes <b>{label(pending.tier || r.tier, r.basis)}</b> in New.</span>
                      <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="why: a document, a decision" aria-label="Why" data-testid="rule-why" />
                      <button type="submit" className="primary" disabled={busy || !why.trim()} data-testid="rule-save">Put in New</button>
                      <button type="button" className="ghost" onClick={() => setPending(null)}>Cancel</button>
                    </form>
                  </td></tr>
                ),
              ];
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
