import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../app';
import { FlagCard, STATE, day } from '../catalogue/bits';
import { useOverview } from '../catalogue/context';
import { api, type CtlFlag } from '../lib/api';
import { Next } from './Next';

const TABS: [string, string][] = [['raised', 'Raised for the team'], ['coverage', 'Coverage of a home'], ['next', 'What to build next'], ['switches', 'Switches']];

/** Insights: what the system raises for the Category team (each saying what backs it), how far the catalogue covers a
 *  whole home, what to build next, and the switches proposed and made. Every item opens in the item panel. */
export function Insights() {
  const { notify, isChecker, mode } = useApp();
  const { ov, error, open, ask, setFocus, source, reload, labelOf } = useOverview();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'raised';
  const pick = (t: string) => { const p = new URLSearchParams(params); p.set('tab', t); setParams(p, { replace: true }); };
  const waiting = ov?.switches.filter((s) => s.status === 'proposed') ?? [];
  const canMake = isChecker() && mode === 'checker';
  const show = (f: CtlFlag) => {
    if (f.refs.some((r) => r.startsWith('need:'))) return pick('coverage');
    if (['proposals', 'ready', 'waiting'].includes(f.id)) return pick('switches');
    setFocus({ title: f.title, refs: new Set(f.refs) });
    nav(f.refs.every((r) => r.startsWith('sku:')) ? '/live' : '/parts');
  };
  const decide = async (id: number, d: 'make' | 'decline' | 'withdraw') => {
    const note = d === 'make' ? null : prompt(d === 'decline' ? 'Why not? (optional)' : 'Withdraw: a note (optional)', '');
    if (note === null && d !== 'make') return;
    try { await api.controlDecide(id, d, note || null, source); notify(d === 'make' ? 'Switched. SpaceCraft picks it up with the next catalogue sync.' : d === 'decline' ? 'Declined.' : 'Withdrawn.'); reload(); }
    catch (e) { notify((e as Error).message, 'error'); }
  };

  return (
    <div className="page wide">
      <div className="cat-head">
        <h1>Insights</h1>
        {ov?.simulated && <span className="usage-pill sim" title={`Usage is simulated: ${ov.totals.projects} made-up projects to ${day(ov.as_of)}, until HomeLane's order lines are connected. Never quote these numbers.`}>Usage</span>}
      </div>
      {ov && (() => {
        // the numbers at a glance; each opens its tab
        const need = ov.coverage, gaps = need.filter((n) => n.status === 'gap').length, thin = need.filter((n) => n.status === 'thin').length;
        const kpis: { n: number | string; label: string; tone: string; tab: string; sub?: string }[] = [
          { n: ov.flags.filter((f) => f.tone === 'act').length, label: 'to act on', tone: 'act', tab: 'raised' },
          { n: ov.flags.filter((f) => f.tone === 'review').length, label: 'to review', tone: 'review', tab: 'raised' },
          { n: `${need.length - gaps}/${need.length}`, label: 'home needs met', tone: gaps ? 'review' : 'ok', tab: 'coverage', sub: `${gaps} gap${gaps === 1 ? '' : 's'} · ${thin} one only` },
          { n: ov.skus.filter((x) => x.flag === 'not_used').length, label: 'live SKUs not used', tone: 'info', tab: 'raised', sub: ov.simulated ? 'simulated book' : 'six months' },
          { n: waiting.length, label: 'switches waiting', tone: waiting.length ? 'act' : 'ok', tab: 'switches' },
        ];
        return (
          <div className="kpi-strip">
            {kpis.map((k) => (
              <button key={k.label} className={`kpi ${k.tone}`} onClick={() => pick(k.tab)}>
                <span className="kpi-n">{k.n}</span><span className="kpi-label">{k.label}</span>{k.sub && <span className="kpi-sub">{k.sub}</span>}
              </button>
            ))}
          </div>
        );
      })()}
      <div className="ct-tabs" role="tablist">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`ct-tab ${tab === k ? 'on' : ''}`} onClick={() => pick(k)}>
          {l}{k === 'raised' && ov ? <span className="muted"> {ov.flags.length}</span> : null}{k === 'switches' && waiting.length ? <span className="nav-count alert">{waiting.length} waiting</span> : null}</button>)}
      </div>
      {error && <p className="error-text">{error}</p>}
      {tab === 'next' ? <Next embedded /> : !ov ? <p className="muted">Working it out…</p> : (
        <>
          {tab === 'raised' && <div className="ct-flags">{ov.flags.map((f) => <FlagCard key={f.id} f={f} onShow={() => show(f)} onAsk={() => ask(f.ask)} onOpen={(r) => open(r)} labelOf={(r) => (r.startsWith('need:') ? ov.coverage.find((n) => `need:${n.id}` === r)?.label ?? r : labelOf(r))} />)}</div>}

          {tab === 'coverage' && (
            <section>
              <div className="cov-legend small"><span className="cov-dot covered" />Two or more SKUs <span className="cov-dot thin" />One only <span className="cov-dot gap" />Gap
                <span className="muted" title="The team's list of what a home needs, room by room: a list to grow, not a HomeLane standard"> · the team's list of what a home needs</span></div>
              {[...new Set(ov.coverage.map((n) => n.room))].map((room) => {
                const list = ov.coverage.filter((n) => n.room === room);
                return (
                  <div key={room} className="cov-room">
                    <h3>{room} <span className="cat-count">{list.filter((n) => n.status !== 'gap').length}/{list.length}</span></h3>
                    <div className="cov-grid">
                      {list.map((n) => (
                        <button key={n.id} className={`cov-tile ${n.status}`}
                          title={[n.why, n.finishes.length ? `${n.finishes.length} finishes` : '', n.projects ? `${n.projects} projects` : '', n.off ? `${n.off} switched off` : '', n.codes.join(', ')].filter(Boolean).join(' · ')}
                          onClick={() => (n.status === 'gap' ? ask(`The catalogue has no live SKU for "${n.label}" (${n.room}). What is the closest we have, and should we make one? Look at the module templates too.`)
                            : n.codes.length === 1 ? open(`sku:${n.codes[0]}`)
                            : (setFocus({ title: n.label, refs: new Set(n.codes.map((c) => `sku:${c}`)) }), nav('/live')))}>
                          <span className="cov-n">{n.live}</span>
                          <span className="cov-label">{n.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {tab === 'switches' && (
            <section>
              {!ov.switches.length && <p className="muted">No switches yet. Open any SKU or part to check what switching it off would touch.</p>}
              {ov.switches.map((s) => (
                <div key={s.id} className={`ct-sw card ${s.status}`}>
                  <div className="ct-sw-head"><b>{s.label}</b> → {STATE[s.state]} <span className={`ct-sw-status ${s.status}`}>{s.status === 'proposed' ? 'Waiting for a Category check' : s.status}</span></div>
                  <div className="small muted">Proposed by {s.proposed_by}{s.via === 'agent' ? ' (Claude)' : ''}, {new Date(s.proposed_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{s.decided_by ? ` · ${s.status} by ${s.decided_by}` : ''}{s.reason ? ` · ${s.reason}` : ''}{s.source === 'sim' ? ' · checked on the simulated book' : ''}</div>
                  {s.verdict && <ul className="small">{(s.state === 'discontinued' ? s.verdict.discontinued : s.state === 'closed_new' ? s.verdict.closed_new : s.verdict.live).lines.map((l, i) => <li key={i}>{l}</li>)}</ul>}
                  <div className="ct-switch-row">
                    <button className="btn small ghost" onClick={() => open(s.ref)}>Open</button>
                    {s.status === 'proposed' && canMake && <><button className="btn small solid" onClick={() => void decide(s.id, 'make')}>Make it</button><button className="btn small" onClick={() => void decide(s.id, 'decline')}>Decline</button></>}
                    {s.status === 'proposed' && !canMake && <button className="btn small ghost" onClick={() => void decide(s.id, 'withdraw')}>Withdraw</button>}
                  </div>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
