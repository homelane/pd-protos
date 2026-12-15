import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../app';
import { api, type NextData, type NextOpportunity } from '../lib/api';
import { useMeta } from '../lib/meta';

const BASIS: Record<string, { label: string; title: string }> = {
  real: { label: 'HomeLane data', title: "HomeLane's own quotes, module library, Townhall decks or Core Finish Sheet" },
  estimate: { label: 'Our estimate', title: "SKU Creator's own working: market-rate costs and the margin check" },
  test: { label: 'Test journeys', title: "The prototypes' sample and test homes: shows the shape of the signal, not real customers" },
  collected: { label: 'Collected asks', title: 'What designers and customers looked for and the catalogue could not give them, as the apps report it' },
};
const TIER: Record<string, { label: string; lead: string }> = {
  now: { label: 'Now', lead: 'Backed by HomeLane data with ₹2L or more on it, or by a theme weighted up.' },
  next: { label: 'Next', lead: 'Smaller, resting on our own estimates, or on direction alone.' },
  watch: { label: 'Watch', lead: 'Only test journeys or a few collected asks so far: worth watching until real data agrees.' },
};
const KIND: Record<string, string> = { build: 'Build', carpentry: 'Build', price: 'Price', direction: 'Direction', finish: 'Finishes', demand: 'Demand', quality: 'Quality' };
const STAKE: Record<string, string> = { build: 'quoted, no SKU', carpentry: 'quoted as carpentry', price: 'to hold the floor', direction: '', finish: 'quoted in them', demand: 'cut from designs', quality: '' };
const CALL: Record<string, string> = { doing: 'Doing it', not_now: 'Not now', done: 'Done' };
const WEIGHTS = [0, 0.5, 1, 2, 3];
const inr = (v: number) => (v >= 1e5 ? `₹${(v / 1e5).toFixed(v >= 1e6 ? 1 : 2).replace(/\.?0+$/, '')}L` : `₹${Math.round(v).toLocaleString('en-IN')}`);
const when = (at: string) => new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

function Card({ o, onChanged }: { o: NextOpportunity; onChanged: () => void }) {
  const { notify } = useApp();
  const [open, setOpen] = useState(false);
  const call = async (c: string | null) => {
    const note = c ? prompt(`${c === 'doing' ? 'Doing it' : c === 'done' ? 'Done' : 'Not now'}: a note for the team (optional)`, o.call?.note ?? '') : null;
    if (c && note === null) return;
    try { await api.nextCall(o.id, c, note); onChanged(); } catch (e) { notify((e as Error).message, 'error'); }
  };
  return (
    <article className={`nx-card card ${o.call ? `called ${o.call.call}` : ''}`}>
      <button className="nx-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="nx-kind">{KIND[o.kind]} · {o.area}</span>
        <span className="nx-title">{o.title}</span>
        {o.stake_inr != null && <span className="nx-stake">{inr(o.stake_inr)}<small>{STAKE[o.kind]}</small></span>}
      </button>
      {open && <p className="nx-summary">{o.summary}</p>}
      <div className="nx-chips">
        <span className={`nx-basis ${o.basis}`} title={BASIS[o.basis].title}>{BASIS[o.basis].label}</span>
        {o.themes.map((t) => <span key={t.id} className="nx-theme" title={`Townhall theme, counts ${t.weight}x`}>{t.title.split(':')[0]}</span>)}
        {o.call && <span className={`nx-call ${o.call.call}`} title={o.call.note ?? ''}>{CALL[o.call.call]}: {o.call.by_name}, {when(o.call.at)}{o.call.note ? ` · ${o.call.note}` : ''}</span>}
      </div>
      {open && (
        <div className="nx-body">
          <ul className="nx-evidence">
            {o.evidence.map((e, i) => <li key={i}><span className={`nx-dot ${e.basis}`} title={BASIS[e.basis].label} />{e.text} <span className="muted small">{e.source}</span></li>)}
          </ul>
          {o.items.length > 0 && (
            <table className="nx-items"><tbody>
              {o.items.map((it, i) => (
                <tr key={i}>
                  <td><b>{it.label}</b>{it.detail && <div className="small muted">{it.detail}</div>}</td>
                  <td className="num">{it.value ? inr(it.value) : ''}</td>
                  <td className="act">
                    {it.module_id && <Link className="btn small" to={`/templates?m=${it.module_id}&brand=&q=${encodeURIComponent(it.detail?.split(' ')[0] ?? '')}`}>Open the module</Link>}
                    {it.sku_id && <Link className="btn small ghost" to={`/sku/${it.sku_id}`}>Open SKU</Link>}
                    {it.shade && <Link className="btn small ghost" to="/finishes">On the board</Link>}
                  </td>
                </tr>
              ))}
            </tbody></table>
          )}
          <div className="ks-actions">
            {o.actions.map((a) => <Link key={a.href} className="btn small" to={a.href}>{a.label}</Link>)}
            <span className="nx-sep" />
            {(['doing', 'not_now', 'done'] as const).map((c) => (
              <button key={c} className={`btn small ${o.call?.call === c ? 'solid' : 'ghost'}`} onClick={() => call(o.call?.call === c ? null : c)}>{CALL[c]}</button>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}

/** Next: what the catalogue should make, fix or look at next, worked out from HomeLane's quotes, the module library,
 *  the Townhall decks and the Core Finish Sheet, with what the apps report designers could not find. Each suggestion
 *  says what backs it and how far to trust that; the calls on them and the themes' weights are the team's. */
export function Next({ embedded = false }: { embedded?: boolean } = {}) {
  const meta = useMeta();
  const { notify } = useApp();
  const [data, setData] = useState<NextData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState('');
  const [hide, setHide] = useState(true);
  const [brief, setBrief] = useState<{ text: string; model: string; cost_usd: number } | null>(null);
  const [writing, setWriting] = useState(false);
  // the themes' weights and what it reads sit behind a toggle, so the suggestions lead
  const [side, setSide] = useState(!embedded);
  const load = () => api.next().then(setData).catch((e) => setError(e.message));
  useEffect(() => { void load(); }, []);
  const ops = (data?.opportunities ?? []).filter((o) => (!kind || KIND[o.kind] === kind) && (!hide || !o.call || o.call.call === 'doing'));
  const hidden = (data?.opportunities ?? []).filter((o) => o.call && o.call.call !== 'doing').length;
  const weigh = async (id: string, w: number | null) => { try { await api.nextTheme(id, w); void load(); } catch (e) { notify((e as Error).message, 'error'); } };

  return (
    <div className={embedded ? 'embedded' : 'page wide'}>
      <div className="page-head">
        <div>
          {embedded ? <h2>What to build next</h2> : <h1>What to build next</h1>}
          {!embedded && (
            <p className="muted" style={{ maxWidth: 860 }}>
              Where the catalogue should go next, from HomeLane's quotes, the Townhall decks, the Core Finish Sheet and what designers could not find. Open one for the evidence.
            </p>
          )}
        </div>
        <div style={{ textAlign: 'right', display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <button className={`btn ${side ? '' : 'ghost'}`} onClick={() => setSide(!side)} aria-expanded={side}>{side ? 'Hide weights' : 'Theme weights'}</button>
          <div>
          <button className="btn solid" disabled={!meta.ai.enabled || writing} title={meta.ai.enabled ? 'A short brief from Claude on the suggestions as they stand' : meta.ai.reason}
            onClick={async () => { setWriting(true); try { setBrief(await api.nextBrief()); } catch (e) { notify((e as Error).message, 'error'); } setWriting(false); }}>
            {writing ? 'Writing…' : 'Write a brief'}
          </button>
          {data && <div className="small muted" style={{ marginTop: 6 }}>Worked out {new Date(data.at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} <button className="link-btn small" onClick={() => void load()}>Again</button></div>}
          </div>
        </div>
      </div>
      {error && <p className="error-text">{error}</p>}
      {brief && (
        <section className="card nx-brief">
          <div className="nx-brief-head"><b>Brief</b><span className="small muted">{brief.model}{brief.cost_usd ? ` · $${brief.cost_usd.toFixed(3)}` : ''} · written from the suggestions below only</span><button className="link-btn small" onClick={() => setBrief(null)}>Close</button></div>
          <div className="nx-brief-text">{brief.text.split('\n').filter((l) => l.trim()).map((l, i) => <p key={i}>{l.split(/\*\*(.+?)\*\*/g).map((part, j) => (j % 2 ? <b key={j}>{part}</b> : part))}</p>)}</div>
        </section>
      )}
      <div className={side ? 'nx-layout' : ''}>
        <div>
          <div className="filters">
            {['', 'Build', 'Direction', 'Finishes', 'Price', 'Demand', 'Quality'].map((k) => (
              <button key={k || 'all'} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>
                {k || 'All'} <span className="muted">{(data?.opportunities ?? []).filter((o) => !k || KIND[o.kind] === k).length}</span>
              </button>
            ))}
            {hidden > 0 && <label className="small"><input type="checkbox" checked={!hide} onChange={(e) => setHide(!e.target.checked)} /> Show done and not now ({hidden})</label>}
          </div>
          {(['now', 'next', 'watch'] as const).map((t) => {
            const list = ops.filter((o) => o.tier === t);
            return list.length ? (
              <section key={t} className="nx-tier">
                <h2 title={TIER[t].lead}>{TIER[t].label} <span className="cat-count">{list.length}</span></h2>
                {list.map((o) => <Card key={o.id} o={o} onChanged={() => void load()} />)}
              </section>
            ) : null;
          })}
          {data && !ops.length && <p className="muted">Nothing here with these filters.</p>}
        </div>
        {side && <aside className="nx-side">
          <section className="card card-pad">
            <h3>Where the business is going</h3>
            <p className="small muted">The Townhall decks' themes. A suggestion that serves one counts 1.5 times its weight. How much each counts is PD's call.</p>
            {(data?.themes ?? []).map((t) => (
              <div key={t.id} className="nx-weight">
                <div className="small"><b>{t.title.split(':')[0]}</b>{t.weight_by && <span className="muted"> · set by {t.weight_by}</span>}</div>
                <div className="nx-weights" role="group" aria-label={`Weight for ${t.title}`}>
                  {WEIGHTS.map((w) => <button key={w} className={`chip small ${t.weight === w ? 'on' : ''}`} title={w === 0 ? 'Hold' : `${w}x`} onClick={() => weigh(t.id, w === 1 ? null : w)}>{w === 0 ? 'Hold' : `${w}x`}</button>)}
                </div>
              </div>
            ))}
            {data?.direction_source && <p className="small muted" style={{ marginBottom: 0 }}>{data.direction_source}</p>}
          </section>
          <section className="card card-pad">
            <h3>What it reads</h3>
            <ul className="nx-sources">
              {(data?.sources ?? []).map((s) => (
                <li key={s.id}><span className={`nx-dot ${s.basis}`} title={BASIS[s.basis].label} /><b>{s.label}</b>{!s.ok && <span className="warn-text"> · not read</span>}<div className="small muted">{s.detail}</div></li>
              ))}
            </ul>
            <p className="small muted" style={{ marginBottom: 0 }}>How it ranks: Now, Next, Watch by what backs a suggestion; then the ₹ at stake, a colour's ₹ counted at a quarter (it is the value of designs in it, not a sale lost), demand at a half.</p>
          </section>
        </aside>}
      </div>
    </div>
  );
}
