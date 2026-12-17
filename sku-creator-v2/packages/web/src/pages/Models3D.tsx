// The 3D screen (docs/3d-platform.md, step 3; PD 14 Nov 2026): every live item's 3D status by category, the queue and
// what it is doing, a batch asked for with its size and cost shown first, each item's kept model (its thumbnails and its
// check report), and the marks: a category or an item that needs no model, and a person's yes to a drawn model of a
// non-modular item. Every mark is a change in Activity.
import { useEffect, useMemo, useState } from 'react';
import { get, post } from '../api';
import { Can, Chip, Empty, ErrorLine, Loading, PageHead, Panel, Stat, useAct, useData, when } from '../ui';

type Status = 'none' | 'not-needed' | 'stand-in' | 'drawn' | 'checked' | 'approved';
type Route = 'modular' | 'designed' | 'stand-in' | 'none';
interface Counts { none: number; 'not-needed': number; 'stand-in': number; drawn: number; checked: number; approved: number; total: number; stale: number }
interface Mark { scope: 'category' | 'item'; key: string; kind: 'need' | 'approval'; value: string; version_id: string | null; by: string; at: string; reason: string | null }
interface Board {
  statuses: Status[]; totals: Counts; categories: (Counts & { category: string })[];
  queue: { states: Record<string, number>; waiting: Record<string, number>; ms_per_job: number | null };
  worker: { on: boolean; running: boolean; current: { id: number; code: string; why: string } | null; last_error: string | null; rev: string };
  marks: Mark[]; suggest_not_needed: { category: string; items: number }[];
}
interface Row { sku_id: string; version_id: string; code: string; name: string; category_code: string; generator_key: string | null; route: Route; status: Status; why: string; model: string | null; ok: boolean | null; stale: boolean; made_at: string | null; failed: string[] }
interface Check { id: string; ok: boolean; what: string }
interface Kept { hash: string; version_id: string; rev: string; ok: boolean; made_at: string; ms: number; report: { checks: Check[]; bounds_mm: { w: number; d: number; h: number }; parts: number; triangles: number; from: { generator: string; nucleus_layer?: string } } }
interface Job { id: number; code: string; why: string; state: string; by: string; at: string; done_at: string | null; ms: number | null; error: string | null; batch: string | null }
interface ClaudeInfo { designs: { key: string; label: string }[]; cost_per_item: Record<string, number>; cap_usd: number; max_items: number; spent_usd: number; key: boolean; running: Run | null; runs: (Omit<Run, 'results'> & { drawn: number })[] }
interface Result { code: string; sku_id: string; name: string; design: string; photos: number; assumed_size: { width_mm: number; depth_mm: number; height_mm: number } | null; seen: string; done: { matches: string; cannot_show: string } | null; rounds: unknown[]; cost: number; error?: string }
interface Run { id: string; by: string; model: string; state: 'running' | 'done' | 'failed'; at: string; done_at: string | null; cap: number; cost: number; current: string | null; error: string | null; set: number | null; items: { sku_id: string; code: string; name: string; design: string }[]; results: Result[] }
interface ClaudePlan { items: { sku_id: string; code: string; name: string; design: string }[]; cannot: { code: string; why: string }[]; model: string; usd: number; cap_usd: number }
interface Estimate { items: number; modular: number; designed: number; ms_per_item: number; minutes: number; spend_usd: number; waiting_now: number }

/** what each status means, in a line */
const STATUS: Record<Status, { label: string; tone: 'plain' | 'live' | 'new' | 'old' | 'warn' | 'error' | 'info'; what: string; accent: string }> = {
  none: { label: 'No 3D', tone: 'error', what: 'no design type draws it', accent: '#E71C24' },
  'not-needed': { label: 'Not needed', tone: 'old', what: 'a service or a charge: marked as needing no model', accent: '#646363' },
  'stand-in': { label: 'Stand-in', tone: 'warn', what: 'a shape at its size until it has a model of its own', accent: '#F18E48' },
  drawn: { label: 'Drawn', tone: 'info', what: 'drawn on request; not yet kept, or a check not passed', accent: '#3777B6' },
  checked: { label: 'Checked', tone: 'live', what: 'kept, and every check passed', accent: '#17804F' },
  approved: { label: 'Agreed', tone: 'live', what: 'a drawn model a person has agreed, for this version', accent: '#284180' },
};
const ROUTE: Record<Route, string> = { modular: 'Modular (code)', designed: 'Designed', 'stand-in': 'Stand-in', none: 'None' };
const file = (hash: string, name: string) => `/api/models/file/${hash}/${name}`;
const short = (c: string) => c.split('.').slice(1).join('.') || c;
const PAGE = 60;

export default function Models3D() {
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<Status | ''>('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  // cards by default, those with a model first (PD, 14 Nov 2026: "it should just be like cards so that you can see the ones in 3D")
  const [only3d, setOnly3d] = useState(true);
  const [view, setView] = useState<'cards' | 'list'>(() => { try { return localStorage.getItem('v2.models.view') === 'list' ? 'list' : 'cards'; } catch { return 'cards'; } });
  const pickView = (v: 'cards' | 'list') => { setView(v); try { localStorage.setItem('v2.models.view', v); } catch { /* the choice just isn't kept */ } };
  const [open, setOpen] = useState<string | null>(null);
  const [plan, setPlan] = useState<Estimate | null>(null);
  const [cplan, setCplan] = useState<ClaudePlan | null>(null);
  const [runOpen, setRunOpen] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const { act, busy } = useAct();
  const board = useData(() => get<Board>('/models/board'), [tick]);
  const cinfo = useData(() => get<ClaudeInfo>('/models/claude'), [tick]);
  const list = useData(() => get<{ total: number; rows: Row[] }>('/models/items', { category, status, q, has: only3d ? 'model' : '', offset: String(page * PAGE), limit: String(PAGE) }), [category, status, q, only3d, page, tick]);
  const b = board.data;
  // while the queue has work, look again every few seconds
  const busyQueue = (!!b && (b.queue.states.queued ?? 0) + (b.queue.states.running ?? 0) > 0) || !!cinfo.data?.running;
  useEffect(() => { if (!busyQueue) return; const t = setInterval(() => setTick((x) => x + 1), 4000); return () => clearInterval(t); }, [busyQueue]);
  useEffect(() => { setPage(0); setPlan(null); setCplan(null); }, [category, status, q, only3d]);

  const tops = useMemo(() => {
    const by = new Map<string, Counts & { category: string }>();
    for (const c of b?.categories ?? []) {
      const top = c.category.split('.')[0], t = by.get(top) ?? { category: top, none: 0, 'not-needed': 0, 'stand-in': 0, drawn: 0, checked: 0, approved: 0, total: 0, stale: 0 };
      for (const k of ['none', 'not-needed', 'stand-in', 'drawn', 'checked', 'approved', 'total', 'stale'] as const) t[k] += c[k];
      by.set(top, t);
    }
    return [...by.values()].sort((x, y) => y.total - x.total);
  }, [b]);
  const catMark = (key: string) => b?.marks.find((m) => m.scope === 'category' && m.kind === 'need' && m.key === key);
  const mark = (body: Record<string, unknown>, done: string) => act(() => post('/models/mark', body), done).then(() => setTick((x) => x + 1));

  if (!b) return <><PageHead title="3D models" /><ErrorLine error={board.error} />{!board.error && <Loading />}</>;
  if (!b.worker.on) return <><PageHead title="3D models" /><Empty>The 3D platform is off on this server.</Empty></>;
  const waiting = Object.values(b.queue.waiting).reduce((a, x) => a + x, 0);
  const sub = category || status || q ? 'these' : 'all';
  return (
    <>
      <PageHead title="3D models" line="Every live item's 3D: made by code for modular items, kept with its thumbnails and checks, and asked for in batches." />
      <div className="stats" data-testid="models-stats">
        {b.statuses.map((s) => (
          <button key={s} className="stat-btn" onClick={() => setStatus(status === s ? '' : s)} data-testid={`models-stat-${s}`}>
            <Stat label={STATUS[s].label} value={b.totals[s].toLocaleString('en-IN')} sub={STATUS[s].what} accent={STATUS[s].accent} tone={status === s ? 'live' : undefined} />
          </button>
        ))}
        <Stat label="Queue" value={waiting.toLocaleString('en-IN')} accent="#C99A2E" icon="clock"
          sub={b.worker.current ? `making ${b.worker.current.code} (${b.worker.current.why})` : waiting ? 'waiting' : `idle${b.totals.stale ? `; ${b.totals.stale} on older code` : ''}`} />
      </div>
      {b.worker.last_error && <div className="notice small">The 3D loop's last error: {b.worker.last_error}</div>}

      <div className="filters">
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category" data-testid="models-category">
          <option value="">Every category</option>
          {tops.map((t) => (
            <optgroup key={t.category} label={`${t.category} (${t.total})`}>
              <option value={t.category}>All of {t.category}</option>
              {b.categories.filter((c) => c.category.split('.')[0] === t.category).map((c) => <option key={c.category} value={c.category}>{short(c.category)} ({c.total})</option>)}
            </optgroup>
          ))}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value as Status | '')} aria-label="Status">
          <option value="">Any status</option>
          {b.statuses.map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
        </select>
        <input type="search" placeholder="Code or name" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="row gap small" style={{ alignItems: 'center' }}>
          <input type="checkbox" checked={only3d} onChange={(e) => setOnly3d(e.target.checked)} data-testid="models-only3d" /> Only items with a 3D model
        </label>
        <div className="seg" role="group" aria-label="View">
          <button className={`tab${view === 'cards' ? ' on' : ''}`} onClick={() => pickView('cards')} data-testid="models-view-cards">Cards</button>
          <button className={`tab${view === 'list' ? ' on' : ''}`} onClick={() => pickView('list')} data-testid="models-view-list">List</button>
        </div>
        <Can cap="checks.run">
          <button className="primary" disabled={busy} data-testid="models-plan"
            onClick={() => act(() => get<Estimate>('/models/estimate', { category, status: status || 'drawn', q })).then((r) => r && setPlan(r))}>
            Ask for models
          </button>
          <button className="secondary" disabled={busy || !list.data?.rows.length || !!cinfo.data?.running} data-testid="models-claude-plan"
            title="Bought items drawn to their store photos by Claude: what it would draw here and its cost, before anything is spent"
            onClick={() => act(() => get<ClaudePlan>('/models/claude/estimate', { skus: (list.data?.rows ?? []).slice(0, cinfo.data?.max_items ?? 20).map((r) => r.sku_id).join(',') })).then((r) => r && setCplan(r))}>
            Draw to photos with Claude
          </button>
        </Can>
      </div>
      {plan && (
        <div className="notice" data-testid="models-estimate">
          <b>{plan.items.toLocaleString('en-IN')}</b> {status ? STATUS[status].label.toLowerCase() : 'drawn'} item{plan.items === 1 ? '' : 's'} in {sub === 'all' ? 'every category' : 'this view'} would be made and checked ({plan.modular} modular, {plan.designed} designed):
          about {plan.minutes} minute{plan.minutes === 1 ? '' : 's'} at {(plan.ms_per_item / 1000).toFixed(1)} s each, $0 spent (code only){plan.waiting_now ? `, after the ${plan.waiting_now} already waiting` : ''}.
          {' '}<button className="primary sm" disabled={busy || !plan.items} data-testid="models-start"
            onClick={() => act(() => post<{ queued: number; skipped: number }>('/models/batch', { category, status: status || 'drawn', q }), (r) => `${r.queued} asked for${r.skipped ? `, ${r.skipped} kept or waiting already` : ''}`).then(() => { setPlan(null); setTick((x) => x + 1); })}>Start</button>
          {' '}<button className="ghost sm" onClick={() => setPlan(null)}>Cancel</button>
        </div>
      )}

      {cplan && (
        <div className="notice" data-testid="models-claude-estimate">
          {cplan.items.length ? <>
            Claude would draw <b>{cplan.items.length}</b> of the first {cplan.items.length + cplan.cannot.length} items here to their store photos
            ({[...new Set(cplan.items.map((i) => cinfo.data?.designs.find((d) => d.key === i.design)?.label ?? i.design))].join(', ')}): about <b>${cplan.usd.toFixed(2)}</b> on V2's key ({cplan.model}), the run stopped at ${cplan.cap_usd}.
            {' '}Nothing goes live: the run's models wait for you to put them in New as a change set.
            {cplan.cannot.length ? <span className="muted small"> {cplan.cannot.length} can't be drawn on Claude yet (no design type for them).</span> : null}
            {' '}<button className="primary sm" disabled={busy || !!cinfo.data?.running} data-testid="models-claude-start"
              onClick={() => act(() => post<Run>('/models/claude/runs', { skus: cplan.items.map((i) => i.sku_id) }), (r) => `Claude is drawing ${r.items.length} item${r.items.length === 1 ? '' : 's'}`).then((r) => { setCplan(null); if (r) setRunOpen(r.id); setTick((x) => x + 1); })}>Start</button>
          </> : <>None of the first items here can be drawn on Claude yet: {[...new Set(cplan.cannot.map((c) => c.why))].join('; ')}.</>}
          {' '}<button className="ghost sm" onClick={() => setCplan(null)}>Cancel</button>
        </div>
      )}
      {!!cinfo.data?.runs.length && (
        <details className="models-bycat" open={!!cinfo.data.running}>
          <summary className="section-title">Claude runs <span className="muted small">${cinfo.data.spent_usd.toFixed(2)} spent on 3D in all</span></summary>
          <div className="tablewrap"><table className="grid small" data-testid="models-claude-runs">
            <thead><tr><th>Run</th><th>By</th><th>Items</th><th>State</th><th className="num">Cost</th><th>Change set</th></tr></thead>
            <tbody>{cinfo.data.runs.map((r) => (
              <tr key={r.id} className="click" onClick={() => setRunOpen(r.id)}>
                <td className="mono">{r.id}</td><td>{r.by}</td><td>{r.drawn} of {r.items.length}{r.current ? <span className="muted"> (drawing {r.current})</span> : null}</td>
                <td><Chip tone={r.state === 'done' ? 'live' : r.state === 'failed' ? 'error' : 'info'}>{r.state}</Chip></td><td className="num">${r.cost.toFixed(2)}</td>
                <td>{r.set ? <a href="#/approvals" onClick={(e) => e.stopPropagation()}>#{r.set}</a> : <span className="muted">not yet</span>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        </details>
      )}
      {!!b.suggest_not_needed.length && (
        <Can cap="items.draft">
          <details className="notice">
            <summary>{b.suggest_not_needed.length} categories of services and custom work have no design type at all: mark them as needing no model?</summary>
            <div className="row gap wrap" style={{ marginTop: 8 }}>
              {b.suggest_not_needed.map((s) => (
                <button key={s.category} className="ghost sm" disabled={busy} data-testid={`models-suggest-${s.category}`}
                  onClick={() => mark({ scope: 'category', key: s.category, kind: 'need', value: 'not-needed', reason: 'a service or a charge: nothing to draw' }, `${s.category}: needs no model`)}>
                  {short(s.category)} ({s.items})
                </button>
              ))}
            </div>
          </details>
        </Can>
      )}

      <details className="models-bycat" open={!!category}>
      <summary className="section-title">By category</summary>
      <div className="tablewrap"><table className="grid small" data-testid="models-categories">
        <thead><tr><th>Category</th><th className="num">Items</th>{b.statuses.map((s) => <th key={s} className="num">{STATUS[s].label}</th>)}<th>Needs a model?</th></tr></thead>
        <tbody>
          {(category ? b.categories.filter((c) => c.category === category || c.category.startsWith(`${category}.`)) : tops).map((c) => {
            const m = catMark(c.category);
            return (
              <tr key={c.category}>
                <td><button className="ghost sm" onClick={() => setCategory(c.category)}>{c.category}</button></td>
                <td className="num">{c.total.toLocaleString('en-IN')}</td>
                {b.statuses.map((s) => <td key={s} className="num">{c[s] ? c[s].toLocaleString('en-IN') : ''}</td>)}
                <td>
                  {m ? <Chip tone={m.value === 'not-needed' ? 'old' : 'info'} title={`${m.by}, ${when(m.at)}${m.reason ? `: ${m.reason}` : ''}`}>{m.value === 'not-needed' ? 'Not needed' : 'Needed'}</Chip> : null}
                  <Can cap="items.draft">
                    {m ? <button className="ghost sm" disabled={busy} onClick={() => mark({ scope: 'category', key: c.category, kind: 'need', value: null }, `${c.category}: mark cleared`)}>Clear</button>
                      : <button className="ghost sm" disabled={busy} onClick={() => mark({ scope: 'category', key: c.category, kind: 'need', value: 'not-needed', reason: 'marked on the 3D screen' }, `${c.category}: needs no model`)}>Not needed</button>}
                  </Can>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table></div>
      </details>

      <h3 className="section-title">Items {list.data ? <span className="muted small">{list.data.total.toLocaleString('en-IN')}</span> : null}</h3>
      <ErrorLine error={list.error} />
      {list.data && !list.data.rows.length && <Empty>{only3d ? 'No item here has a 3D model yet. Untick "Only items with a 3D model" to see them all.' : 'No live item here.'}</Empty>}
      {!!list.data?.rows.length && view === 'cards' && (
        <div className="model-cards" data-testid="models-cards">
          {list.data.rows.map((r) => (
            <button key={r.sku_id} className="model-card" onClick={() => setOpen(r.sku_id)} data-sku={r.code}>
              <div className="model-card-pic">
                {r.model ? <img src={file(r.model, '3q-sm.png')} srcSet={`${file(r.model, '3q-sm.png')} 1x, ${file(r.model, '3q.png')} 2x`} alt={r.name} loading="lazy" />
                  : <span className="muted small">{r.route === 'modular' || r.route === 'designed' ? 'Drawn on request' : 'No 3D yet'}</span>}
              </div>
              <div className="model-card-body">
                <div className="model-card-name">{r.name}</div>
                <div className="mono small muted">{r.code}</div>
                <div className="row gap wrap small">
                  <Chip tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Chip>
                  {r.stale && <Chip tone="plain" title="made on older code: being made again">older code</Chip>}
                  <span className="muted">{short(r.category_code)}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
      {!!list.data?.rows.length && view === 'list' && (
        <div className="tablewrap"><table className="grid small" data-testid="models-items">
          <thead><tr><th></th><th>Code</th><th>Name</th><th>Category</th><th>Route</th><th>3D</th><th>Why</th></tr></thead>
          <tbody>
            {list.data.rows.map((r) => (
              <tr key={r.sku_id} className="click" onClick={() => setOpen(r.sku_id)} data-sku={r.code}>
                <td className="thumbcell">{r.model ? <img src={file(r.model, '3q-sm.png')} alt="" width={60} height={45} loading="lazy" /> : null}</td>
                <td className="mono">{r.code}</td>
                <td>{r.name}</td>
                <td className="muted">{r.category_code}</td>
                <td>{ROUTE[r.route]}</td>
                <td><Chip tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Chip>{r.stale && <Chip tone="plain" title="made on older code: being made again">older code</Chip>}</td>
                <td className="muted small">{r.why}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      {list.data && list.data.total > PAGE && (
        <div className="row gap" style={{ marginTop: 8 }}>
          <button className="ghost sm" disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="small muted">{page * PAGE + 1} to {Math.min((page + 1) * PAGE, list.data.total)} of {list.data.total.toLocaleString('en-IN')}</span>
          <button className="ghost sm" disabled={(page + 1) * PAGE >= list.data.total} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
      {open && <ItemPanel sku={open} onClose={() => setOpen(null)} tick={tick} onChanged={() => setTick((x) => x + 1)} onRun={(id) => { setOpen(null); setRunOpen(id); }} />}
      {runOpen && <RunPanel id={runOpen} tick={tick} onClose={() => setRunOpen(null)} onChanged={() => setTick((x) => x + 1)} />}
    </>
  );
}

function ItemPanel({ sku, onClose, tick, onChanged, onRun }: { sku: string; onClose: () => void; tick: number; onChanged: () => void; onRun: (id: string) => void }) {
  const { data, error } = useData(() => get<{ row: Row; kept: Kept[]; jobs: Job[]; marks: Mark[] }>(`/models/item/${encodeURIComponent(sku)}`), [sku, tick]);
  const cl = useData(() => get<ClaudePlan>('/models/claude/estimate', { skus: sku }), [sku]);
  const { act, busy } = useAct();
  if (!data) return <Panel title="3D" onClose={onClose}><ErrorLine error={error} />{!error && <Loading />}</Panel>;
  const { row, kept, jobs, marks } = data;
  const k = kept.find((x) => x.hash === row.model) ?? kept[0];
  const own = marks.find((m) => m.scope === 'item' && m.kind === 'need');
  const mark = (body: Record<string, unknown>, done: string) => act(() => post('/models/mark', { scope: 'item', key: sku, ...body }), done).then(onChanged);
  return (
    <Panel wide title={<>{row.code} <span className="muted">{row.name}</span></>} onClose={onClose}
      sub={<><Chip tone={STATUS[row.status].tone}>{STATUS[row.status].label}</Chip><span>{ROUTE[row.route]}</span><span className="mono small">{row.generator_key ?? 'no design type'}</span></>}
      foot={<>
        <a className="ghost" href={`#/configure/${encodeURIComponent(sku)}`}>Open in the Configurator</a>
        {!!cl.data?.items.length && (
          <Can cap="checks.run">
            <button className="secondary" disabled={busy} data-testid="models-claude-one" title={`Claude reads its store photos and sets its ${cl.data.items[0].design} settings, then compares renders with the photos; nothing goes live until you put the result in New`}
              onClick={() => act(() => post<Run>('/models/claude/runs', { skus: [sku] }), 'Claude is drawing it').then((r) => r && onRun(r.id))}>
              Draw to its photos with Claude (about ${cl.data.usd.toFixed(2)})
            </button>
          </Can>
        )}
        <Can cap="items.draft">
          {own ? <button className="ghost" disabled={busy} onClick={() => mark({ kind: 'need', value: null }, 'Mark cleared')}>Clear "{own.value}"</button>
            : row.status === 'not-needed' ? <button className="ghost" disabled={busy} onClick={() => mark({ kind: 'need', value: 'needed', reason: 'this one needs a model' }, `${row.code} needs a model`)}>This one needs a model</button>
              : <button className="ghost" disabled={busy} onClick={() => mark({ kind: 'need', value: 'not-needed', reason: 'marked on the 3D screen' }, `${row.code} needs no model`)}>Needs no model</button>}
        </Can>
        {row.route === 'designed' && (
          <Can cap="items.approve">
            {row.status === 'approved' ? <button className="ghost" disabled={busy} onClick={() => mark({ kind: 'approval', value: null }, 'Agreement taken back')}>Take back the agreement</button>
              : <button className="primary" disabled={busy || row.status !== 'checked'} title={row.status !== 'checked' ? 'a model is agreed once every check has passed' : undefined}
                onClick={() => mark({ kind: 'approval', value: 'approved', reason: 'agreed on the 3D screen' }, `${row.code}'s model agreed`)} data-testid="models-agree">Agree this model</button>}
          </Can>
        )}
      </>}>
      <p className="muted">{row.why}</p>
      {k ? (
        <>
          <div className="row gap wrap" data-testid="models-thumbs">
            {['3q.png', 'front.png', 'side.png'].map((n) => <img key={n} src={file(k.hash, n)} alt={n.replace('.png', '')} width={280} height={210} style={{ borderRadius: 8, border: '1px solid var(--line)' }} />)}
          </div>
          <div className="row gap wrap small" style={{ margin: '10px 0' }}>
            <a className="ghost sm" href={file(k.hash, 'model.glb')} download={`${row.code}.glb`}>GLB</a>
            <span className="muted">{k.report.bounds_mm.w} x {k.report.bounds_mm.d} x {k.report.bounds_mm.h} mm, {k.report.parts} parts, {k.report.triangles.toLocaleString('en-IN')} triangles; made {when(k.made_at)} in {(k.ms / 1000).toFixed(1)} s on code {k.rev}{k.report.from.nucleus_layer ? `, Nucleus layer ${k.report.from.nucleus_layer}` : ''}</span>
          </div>
          <table className="grid small" data-testid="models-checks">
            <thead><tr><th>Check</th><th></th><th>What it found</th></tr></thead>
            <tbody>{k.report.checks.map((c) => <tr key={c.id}><td>{c.id}</td><td>{c.ok ? <Chip tone="live">passed</Chip> : <Chip tone="error">not passed</Chip>}</td><td>{c.what}</td></tr>)}</tbody>
          </table>
        </>
      ) : <Empty>{row.route === 'modular' || row.route === 'designed' ? 'No model kept yet: it is drawn on request until a batch, a publish or a preview keeps one.' : 'Nothing to build: no design of its own yet.'}</Empty>}
      {!!jobs.length && (
        <>
          <h3 className="section-title">Jobs</h3>
          <table className="grid small" data-testid="models-jobs">
            <thead><tr><th>#</th><th>Why</th><th>State</th><th>Asked</th><th>Took</th><th></th></tr></thead>
            <tbody>
              {jobs.map((j) => (
                <tr key={j.id}>
                  <td>{j.id}</td><td>{j.why}{j.batch ? <span className="muted small"> {j.batch}</span> : null}</td>
                  <td><Chip tone={j.state === 'done' ? 'live' : j.state === 'failed' ? 'error' : j.state === 'skipped' ? 'old' : 'info'} title={j.error ?? undefined}>{j.state}</Chip>{j.error && <div className="small muted">{j.error}</div>}</td>
                  <td className="small">{j.by}, {when(j.at)}</td><td className="small">{j.ms != null ? `${(j.ms / 1000).toFixed(1)} s` : ''}</td>
                  <td>{j.state === 'failed' && <Can cap="checks.run"><button className="ghost sm" disabled={busy} onClick={() => act(() => post(`/models/jobs/${j.id}/retry`), 'Asked for again').then(onChanged)}>Again</button></Can>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Panel>
  );
}

/** a Claude run: each item's store photo beside its model's render, what Claude read off the photos and what the design
 *  type can't show; its models put in New as one change set by the person who asks */
function RunPanel({ id, tick, onClose, onChanged }: { id: string; tick: number; onClose: () => void; onChanged: () => void }) {
  const [t, setT] = useState(0);
  const { data, error } = useData(() => get<Run>(`/models/claude/runs/${id}`), [id, tick, t]);
  const { act, busy } = useAct();
  useEffect(() => { if (data?.state !== 'running') return; const x = setInterval(() => setT((n) => n + 1), 3000); return () => clearInterval(x); }, [data?.state]);
  if (!data) return <Panel title="Claude run" onClose={onClose}><ErrorLine error={error} />{!error && <Loading />}</Panel>;
  const f = (name: string) => `/api/models/claude/runs/${id}/file/${name}`;
  const ok = data.results.filter((r) => !r.error);
  return (
    <Panel wide title={<>Claude run <span className="mono muted">{data.id}</span></>} onClose={onClose}
      sub={<><Chip tone={data.state === 'done' ? 'live' : data.state === 'failed' ? 'error' : 'info'}>{data.state}</Chip><span>{data.results.length} of {data.items.length}{data.current ? `, drawing ${data.current}` : ''}</span><span>${data.cost.toFixed(2)} of ${data.cap}</span><span className="muted small">{data.model}, by {data.by}</span></>}
      foot={<>
        {data.set ? <a className="ghost" href="#/approvals">Change set #{data.set} on Approvals</a> : (
          <Can cap="items.draft">
            <button className="primary" disabled={busy || data.state === 'running' || !ok.length} data-testid="models-claude-propose"
              onClick={() => act(() => post<{ set: number; items: number }>(`/models/claude/runs/${id}/propose`, {}), (r) => `Change set #${r.set}: ${r.items} item${r.items === 1 ? '' : 's'} in New, to check and publish`).then(() => { setT((n) => n + 1); onChanged(); })}>
              Put {ok.length} in New as a change set
            </button>
          </Can>
        )}
      </>}>
      {data.error && <div className="notice small">{data.error}</div>}
      <div className="claude-results" data-testid="models-claude-results">
        {data.results.map((r) => {
          const last = r.rounds.length;
          return (
            <div key={r.code} className="claude-result">
              <div className="claude-pics">
                {r.photos ? <img src={f(`${r.code}-photo-0.jpg`)} alt="store photo" /> : <div className="claude-nophoto muted small">No photo in V2: set from the model named</div>}
                {last ? <img src={f(`${r.code}-r${last}-3q.png`)} alt="model" /> : <div className="claude-nophoto muted small">Not drawn</div>}
              </div>
              <div className="claude-text">
                <div><b>{r.name}</b> <span className="mono small muted">{r.code}</span></div>
                {r.error ? <div className="small" style={{ color: 'var(--crimson)' }}>{r.error}</div> : <>
                  <div className="small muted">{r.design}, {last} round{last === 1 ? '' : 's'}, ${r.cost.toFixed(3)}{r.assumed_size ? `; its size assumed by Claude (${r.assumed_size.width_mm} x ${r.assumed_size.depth_mm} x ${r.assumed_size.height_mm} mm)` : ''}</div>
                  <div className="small"><b>Seen:</b> {r.seen}</div>
                  {r.done && <div className="small muted"><b>Can't show:</b> {r.done.cannot_show}</div>}
                </>}
              </div>
            </div>
          );
        })}
        {data.items.filter((i) => !data.results.some((r) => r.code === i.code)).map((i) => <div key={i.code} className="claude-result muted small">{i.code} {i.name}: {data.current === i.code ? 'drawing now' : 'waiting'}</div>)}
      </div>
    </Panel>
  );
}
