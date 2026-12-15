// Small pieces every catalogue screen shares: an item's state, its six months of use, the stages of the projects that
// have it, Claude's answer text (with items as chips), the impact of a switch, and a flag the system raised.

import { Fragment, useState } from 'react';
import type { CtlFlag, CtlImpact, CtlStage, CtlState, CtlUsage } from '../lib/api';
import { useMeta } from '../lib/meta';

export const STATE: Record<CtlState, string> = { live: 'Live', closed_new: 'Closed to new designs', discontinued: 'Discontinued' };
export const STAGE_ORDER: CtlStage[] = ['designing', 'booked', 'production', 'installation', 'handed', 'quoted'];
export const SHORT_STAGE: Record<CtlStage, string> = { designing: 'Designing', booked: 'Booked', production: 'Production', installation: 'Installing', handed: 'Handed over', cancelled: 'Cancelled', quoted: 'Quoted' };
export const BASIS: Record<string, string> = { simulated: 'Simulated book', real: 'HomeLane data', catalogue: 'The catalogue itself', test: 'Test homes' };
export const day = (d: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: d.slice(0, 4) === '2026' ? undefined : 'numeric' }) : 'never');
export const inr = (v: number | null) => (v == null ? '' : v >= 1e5 ? `₹${(v / 1e5).toFixed(2).replace(/\.?0+$/, '')}L` : `₹${Math.round(v).toLocaleString('en-IN')}`);
export const num = (n: number) => (Number.isInteger(n) ? n.toLocaleString('en-IN') : n.toFixed(1));

export function StateChip({ s, because }: { s: CtlState; because?: string | null }) {
  return <span className={`ct-state ${s}`} title={because ? `Because ${because} is switched off` : undefined}>{STATE[s]}{because ? ' (with its part)' : ''}</span>;
}
/** live, or what its use says: not used, barely used */
export function UseChip({ state, flag, because }: { state: CtlState; flag: 'not_used' | 'barely' | null; because?: string | null }) {
  if (state !== 'live') return <StateChip s={state} because={because} />;
  if (flag === 'not_used') return <span className="ct-flagchip not_used">Not used</span>;
  if (flag === 'barely') return <span className="ct-flagchip barely">Barely used</span>;
  return <span className="ct-state live">Live</span>;
}
export function Spark({ months }: { months: number[] }) {
  const max = Math.max(1, ...months);
  return <span className="ct-spark" aria-label={`By month: ${months.join(', ')}`}>{months.map((m, i) => <i key={i} style={{ height: `${Math.max(m ? 12 : 4, (m / max) * 100)}%` }} className={m ? '' : 'zero'} />)}</span>;
}
export function Stages({ u, stages }: { u: CtlUsage; stages: Record<string, string> }) {
  const total = STAGE_ORDER.reduce((t, s) => t + (u.by_stage[s] ?? 0), 0);
  if (!total) return <div className="ct-stages empty">No project or design uses it in the window.</div>;
  return (
    <div>
      <div className="ct-stages">{STAGE_ORDER.filter((s) => u.by_stage[s]).map((s) => <span key={s} className={`st-${s}`} style={{ flex: u.by_stage[s] }} title={`${stages[s]}: ${u.by_stage[s]}`} />)}</div>
      <div className="ct-stage-key">{STAGE_ORDER.filter((s) => u.by_stage[s]).map((s) => <span key={s}><i className={`st-${s}`} />{SHORT_STAGE[s]} {u.by_stage[s]}</span>)}</div>
    </div>
  );
}

/** Text from Claude: paragraphs and bullets, **bold**, and [[ref]] as a chip that opens the item. */
export function Answer({ text, labelOf, open }: { text: string; labelOf: (ref: string) => string; open: (ref: string) => void }) {
  const inline = (s: string, k: string) => s.split(/(\[\[[^\]]+\]\]|\*\*[^*]+\*\*)/g).map((part, i) => {
    const ref = part.match(/^\[\[(.+)\]\]$/)?.[1];
    if (ref) return <button key={`${k}${i}`} className="ct-ref" onClick={() => open(ref)} title={ref}>{labelOf(ref)}</button>;
    const b = part.match(/^\*\*(.+)\*\*$/)?.[1];
    return b ? <b key={`${k}${i}`}>{b}</b> : <Fragment key={`${k}${i}`}>{part}</Fragment>;
  });
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split('\n')) {
    const l = raw.trim();
    if (!l) continue;
    const li = /^([-*•]|\d+[.)])\s+/.test(l);
    const last = blocks[blocks.length - 1];
    if (li && last?.list) last.lines.push(l.replace(/^([-*•]|\d+[.)])\s+/, ''));
    else blocks.push({ list: li, lines: [li ? l.replace(/^([-*•]|\d+[.)])\s+/, '') : l] });
  }
  return <div className="ct-answer">{blocks.map((b, i) => (b.list ? <ul key={i}>{b.lines.map((l, j) => <li key={j}>{inline(l, `${i}.${j}.`)}</li>)}</ul> : <p key={i}>{inline(b.lines[0], `${i}.`)}</p>))}</div>;
}

export const verdictOf = (imp: CtlImpact) => (imp.to === 'discontinued' ? imp.verdict.discontinued : imp.to === 'closed_new' ? imp.verdict.closed_new : imp.verdict.live);

export function ImpactView({ imp }: { imp: CtlImpact }) {
  const [more, setMore] = useState(false);
  const v = verdictOf(imp);
  return (
    <div className={`ct-impact ${v.ok ? 'ok' : 'blocked'}`}>
      <div className="ct-impact-head">{v.ok ? (imp.to === 'live' ? 'Can be put back' : 'Allowed') : 'Not allowed now'}: {STATE[imp.to]}{imp.simulated && <span className="ct-sim-tag">simulated usage</span>}</div>
      <ul>{v.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      {imp.to === 'discontinued' && imp.verdict.closed_new.lines.length > 1 && <ul className="small">{imp.verdict.closed_new.lines.slice(1).map((l, i) => <li key={i}>{l}</li>)}</ul>}
      {(imp.close.length > 0 || imp.in_flight_projects.length > 0) && <button className="link-btn small" onClick={() => setMore(!more)}>{more ? 'Less' : 'Show what it touches'}</button>}
      {more && (
        <div className="ct-impact-more">
          {imp.close.length > 0 && <><h4>SKUs that close with it ({imp.close.length})</h4><p className="small">{imp.close.map((s) => `${s.code}${s.in_flight ? ` (${s.in_flight} in flight)` : ''}`).join(', ')}</p></>}
          {imp.in_flight_projects.length > 0 && <><h4>Projects in flight that have it{imp.usage.in_flight > imp.in_flight_projects.length ? ` (latest ${imp.in_flight_projects.length} of ${imp.usage.in_flight})` : ''}</h4>
            <table className="ct-mini"><tbody>{imp.in_flight_projects.map((p) => <tr key={p.id}><td className="mono">{p.id}</td><td>{p.stage_label}</td><td>booked {day(p.date)}</td><td>install by {day(p.install_by)}</td></tr>)}</tbody></table></>}
        </div>
      )}
    </div>
  );
}

export function FlagCard({ f, onShow, onAsk, onOpen, labelOf }: { f: CtlFlag; onShow: () => void; onAsk: () => void; onOpen?: (ref: string) => void; labelOf?: (ref: string) => string }) {
  const meta = useMeta();
  const [why, setWhy] = useState(false);
  // the count leads ("21 live SKUs not used in six months" is 21 and what they are); a few of the items as chips; the
  // working behind it only when asked for
  const m = /^(\d[\d,]*)\s+(.*)$/.exec(f.title);
  const shown = f.refs.filter((r) => r.startsWith('sku:') || r.startsWith('need:')).slice(0, 3);
  return (
    <article className={`ct-flag card ${f.tone}`}>
      <div className="ct-flag-top">
        {m && <span className="ct-flag-n">{m[1]}</span>}
        <span className="ct-flag-title">{m ? m[2] : f.title}</span>
      </div>
      {shown.length > 0 && (
        <div className="ct-flag-refs">
          {shown.map((r) => <button key={r} className="ct-ref" onClick={() => (onOpen && r.startsWith('sku:') ? onOpen(r) : onShow())}>{r.startsWith('sku:') ? r.slice(4) : labelOf?.(r) ?? r}</button>)}
          {f.refs.length > shown.length && <span className="small muted">+{f.refs.length - shown.length}</span>}
        </div>
      )}
      {why && <p className="small ct-flag-why">{f.detail}</p>}
      <div className="ct-flag-foot">
        <span className={`ct-basis ${f.basis}`}>{BASIS[f.basis]}</span>
        <button className="link-btn small" onClick={() => setWhy(!why)} aria-expanded={why}>{why ? 'Less' : 'Why'}</button>
        <span className="spacer" />
        {f.refs.length > 0 && <button className="btn small ghost" onClick={onShow}>Show</button>}
        <button className="btn small" disabled={!meta.ai.enabled} onClick={onAsk}>Ask</button>
      </div>
    </article>
  );
}
