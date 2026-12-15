import { CATALOGUE_INFO, CATALOGUE_LINES, catalogueOf, type CatalogueLine } from '@sku/core';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../app';
import { NewSkuDialog } from '../components/NewSkuDialog';
import { NewPresetButton } from '../components/NewPresetButton';
import { PageHead } from '../components/PageHead';
import { GradeBadge, ReviewPolicyPanel } from '../components/ReviewPolicyPanel';
import { SkuThumb } from '../components/SkuThumb';
import { api, type LibraryRow, type ReviewQueue } from '../lib/api';
import { fmtDate, KIND_INFO, useMeta } from '../lib/meta';

const RECENT_DAYS = 14;
const isMine = (r: LibraryRow, me: string) => !!me && [r.maker, r.submitted_by, ...(r.edited_by ?? [])].some((x) => x?.toLowerCase() === me.toLowerCase());

/** In progress: every SKU being made or changed, by where it is in the maker-checker flow. */
export function Workbench() {
  const meta = useMeta();
  const nav = useNavigate();
  const { rawActor, isChecker, notify, canSelfApprove, mode } = useApp();
  const me = rawActor.trim();
  const checker = isChecker();
  const [rows, setRows] = useState<LibraryRow[] | null>(null);
  const [q, setQ] = useState('');
  const [line, setLine] = useState<CatalogueLine | ''>('');
  const [mine, setMine] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // the Category check column: versions picked to approve together
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [approving, setApproving] = useState(false);
  // a bulk approval goes to the server in batches (it takes 200 versions a request): how far it has got
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [reload, setReload] = useState(0);
  // the pre-review of what waits for a check, and PD's approval policy (components/ReviewPolicyPanel)
  const [review, setReview] = useState<ReviewQueue | null>(null);
  const [policyOpen, setPolicyOpen] = useState(false);
  useEffect(() => { api.reviewQueue().then(setReview).catch(() => setReview(null)); }, [reload]);
  useEffect(() => {
    if (!review || (!review.stale && !review.job.running)) return;
    const t = setTimeout(() => api.reviewQueue().then(setReview).catch(() => undefined), 5000);
    return () => clearTimeout(t);
  }, [review]);
  const reviewOf = useMemo(() => new Map((review?.items ?? []).map((x, i) => [x.version_id, { ...x, order: i }])), [review]);

  useEffect(() => {
    const t = setTimeout(() => { api.library({ q, catalogue: line }).then(setRows).catch((e) => setError(e.message)); }, q ? 200 : 0);
    return () => clearTimeout(t);
  }, [q, line, reload]);

  const cols = useMemo(() => {
    const all = (rows ?? []).filter((r) => r.status !== 'discontinued' && (!mine || isMine(r, me)));
    const drafts = all.filter((r) => r.latest_state === 'draft');
    const since = Date.now() - RECENT_DAYS * 864e5;
    return {
      work: drafts.filter((r) => r.sent_back || r.error_count > 0).sort((a, b) => Number(b.sent_back) - Number(a.sent_back)),
      ready: drafts.filter((r) => !r.sent_back && r.error_count === 0),
      // exceptions first, riskiest first, once the pre-review has graded them (else oldest first)
      check: all.filter((r) => r.latest_state === 'in_review').sort((a, b) => (reviewOf.get(a.latest_version_id)?.order ?? 1e9) - (reviewOf.get(b.latest_version_id)?.order ?? 1e9) || String(a.submitted_at).localeCompare(String(b.submitted_at))),
      live: all.filter((r) => r.latest_state === 'published' && r.live_at && Date.parse(r.live_at) > since)
        .sort((a, b) => String(b.live_at).localeCompare(String(a.live_at))),
    };
  }, [rows, mine, me, reviewOf]);

  const card = (r: LibraryRow, info: React.ReactNode, cta?: React.ReactNode) => (
    <Link key={r.id} to={`/sku/${r.id}`} className="wb-card">
      <SkuThumb row={r} small />
      <span className="wb-body">
        <span className="wb-top"><span className="code">{r.code}</span><span className={`badge cat-${catalogueOf(r.kind)}`}>{CATALOGUE_INFO[catalogueOf(r.kind)].label}</span></span>
        <span className="name">{r.name}</span>
        <span className="small muted">{KIND_INFO[r.kind].label} · v{r.latest_version_no}{r.live_version_no && r.latest_state !== 'published' ? ` · changes live v${r.live_version_no}` : ''}</span>
        <span className="wb-info">{info}</span>
        {cta}
      </span>
    </Link>
  );
  const maker = (r: LibraryRow) => r.maker ? <span className="small muted">Maker: {r.maker}</span> : null;

  // what this checker may approve here: versions waiting for a check that they didn't work on, and their own too
  // when the team lets them approve their own work and they wear the Checker hat
  const checking = checker && mode === 'checker';
  const ownOk = checking && canSelfApprove();
  const checkable = checking ? cols.check.filter((r) => ownOk || !isMine(r, me)) : [];
  const pickedHere = checkable.filter((r) => picked.has(r.latest_version_id));
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const BATCH = 200;   // the most the server approves in one request
  const approvePicked = async () => {
    const codes = pickedHere.map((r) => r.code);
    if (!pickedHere.length || !confirm(`Approve ${pickedHere.length.toLocaleString('en-IN')} into the live catalogue?\n\n${codes.slice(0, 30).join(', ')}${codes.length > 30 ? ` and ${codes.length - 30} more` : ''}${pickedHere.length > BATCH ? `\n\nThey go in ${Math.ceil(pickedHere.length / BATCH)} batches of up to ${BATCH}.` : ''}`)) return;
    setApproving(true);
    // presets after their parts, so a preset finds its parts live (the server orders each batch the same way)
    const ids = [...pickedHere].sort((a, b) => Number(a.build?.generator_key === 'preset.assembly@1') - Number(b.build?.generator_key === 'preset.assembly@1')).map((x) => x.latest_version_id);
    let approved = 0;
    const failed: string[] = [];
    try {
      for (let i = 0; i < ids.length; i += BATCH) {
        setProgress({ done: i, of: ids.length });
        const r = await api.publishMany(ids.slice(i, i + BATCH));
        approved += r.approved;
        failed.push(...r.results.filter((x) => !x.ok).map((x) => `${x.code} (${x.error})`));
      }
      notify(failed.length ? `Approved ${approved}; not approved ${failed.length}: ${failed.slice(0, 10).join('; ')}${failed.length > 10 ? ` and ${failed.length - 10} more` : ''}` : `Approved ${approved}: live in the catalogue now`, failed.length ? 'error' : 'info');
    } catch (e) { notify(`Approved ${approved} before it stopped: ${(e as Error).message}`, 'error'); }
    finally { setPicked(new Set()); setReload((n) => n + 1); setApproving(false); setProgress(null); }
  };

  const column = (key: string, title: string, who: string, list: LibraryRow[], render: (r: LibraryRow) => React.ReactNode, empty: string, tools?: React.ReactNode) => (
    <section className={`wb-col wb-${key}`} aria-label={title}>
      <header><b>{title}</b><span className="wb-count">{rows ? list.length : '…'}</span><span className="wb-who">{who}</span>{tools}</header>
      <div className="wb-list">
        {!rows ? [0, 1].map((i) => <div key={i} className="skeleton" style={{ height: 96 }} />)
          : list.length ? list.map(render) : <p className="small muted wb-empty">{empty}</p>}
      </div>
    </section>
  );

  return (
    <div className="page wide">
      <PageHead title="In progress" lede="Every SKU being made or changed, from draft to live."
        about={<>Anyone can make one. It goes live only after the <b>system check</b> passes and someone from the <b>Category team</b> approves it, never the person who made it.</>}>
        <button className={`btn ${meta.ai.enabled ? 'primary' : ''}`} onClick={() => nav('/create')}>Create with Claude</button>
        <button className={`btn ${meta.ai.enabled ? 'ghost' : 'primary'}`} onClick={() => setCreating(true)}>Use a form</button>
        <NewPresetButton className="btn ghost" />
      </PageHead>
      <div className="filters">
        <input placeholder="Search code, name or category" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 260 }} aria-label="Search" />
        {/* one catalogue since 20 Oct 2026: a line filter shows only if there are ever two again */}
        {CATALOGUE_LINES.length > 1 && <>
          <button className={`chip ${line === '' ? 'on' : ''}`} onClick={() => setLine('')}>All</button>
          {CATALOGUE_LINES.map((l) => <button key={l} className={`chip ${line === l ? 'on' : ''}`} title={CATALOGUE_INFO[l].desc} onClick={() => setLine(l)}>{CATALOGUE_INFO[l].label}</button>)}
          <span className="line-sep" />
        </>}
        <button className={`chip ${mine ? 'on' : ''}`} disabled={!me} title={me ? '' : 'Type your name in Working as first'} onClick={() => setMine((m) => !m)}>Only mine{me ? ` (${me})` : ''}</button>
      </div>
      {error && <div className="card card-pad error-text">{error}</div>}

      <div className="wb-board">
        {column('work', 'Draft: needs work', 'Maker', cols.work, (r) => card(r,
          r.sent_back && r.last_sent_back
            ? <span className="sent-back-tag"><b>Sent back by {r.last_sent_back.actor}:</b> {r.last_sent_back.comment}</span>
            : <span className="error-text">{r.error_count} to fix for the system check</span>), 'Nothing waiting on fixes.')}
        {column('ready', 'Draft: ready to send', 'Maker', cols.ready, (r) => card(r,
          <><span className="ok-text">Passes the system check</span>{maker(r)}</>), 'No drafts ready to send.')}
        {column('check', 'Category check', 'Checker: Category team', cols.check, (r) => {
          const made = isMine(r, me);
          const mayPick = checking && (!made || ownOk);
          return (
            <div key={r.id} className={`wb-pick ${mayPick ? '' : 'no-pick'}`}>
              {mayPick && <input type="checkbox" className="wb-pick-box" checked={picked.has(r.latest_version_id)} onChange={() => toggle(r.latest_version_id)} aria-label={`Pick ${r.code} to approve`} />}
              {card(r,
                <><span>Sent by {r.submitted_by ?? r.maker} · {fmtDate(r.submitted_at)}</span>
                  {(() => { const x = reviewOf.get(r.latest_version_id); return x?.grade ? <span className="wb-review"><GradeBadge grade={x.grade} />{x.covered_by ? <span className="badge risk-pass">Your policy passes it</span> : null}<span className="small">{x.reason}</span></span> : null; })()}</>,
                mayPick ? <span className="btn small solid wb-cta">Check it</span>
                  : checker && !checking && (!made || canSelfApprove()) ? <span className="small muted">Switch to Checker to approve it</span>
                  : checker && made ? <span className="small muted">You made it, so another checker approves it</span> : null)}
            </div>
          );
        }, 'Nothing waiting for a Category check.', <>
          <button className="btn small" onClick={() => setPolicyOpen(true)} title="Each waiting version graded by what it changes; your approval policy">
            Pre-review{review ? `: ${review.grades.high.toLocaleString('en-IN')} high, ${review.covered_now.toLocaleString('en-IN')} pass` : ''}
          </button>
          {checkable.length > 0 ? (
          <span className="wb-bulk">
            <button className="link-btn small" onClick={() => setPicked(pickedHere.length === checkable.length ? new Set() : new Set(checkable.map((r) => r.latest_version_id)))}>
              {pickedHere.length === checkable.length ? 'Clear' : `Select all ${checkable.length.toLocaleString('en-IN')}`}
            </button>
            <button className="btn small primary" disabled={!pickedHere.length || approving} onClick={approvePicked}>
              {approving ? (progress && progress.of > BATCH ? `Approving ${progress.done.toLocaleString('en-IN')} of ${progress.of.toLocaleString('en-IN')}...` : 'Approving...') : `Approve ${pickedHere.length ? pickedHere.length.toLocaleString('en-IN') : ''}`.trim()}
            </button>
          </span>
        ) : null}</>)}
        {column('live', `Live in the last ${RECENT_DAYS} days`, 'In the live catalogue', cols.live.slice(0, 12), (r) => card(r,
          <span className="live-text">Approved by {r.approved_by ?? '—'} · {fmtDate(r.live_at)}</span>), 'Nothing went live recently.')}
      </div>
      {cols.live.length > 12 && <p className="small" style={{ textAlign: 'right' }}><Link to="/live">All {rows?.filter((r) => r.live_version_no).length} live SKUs in the live catalogue →</Link></p>}
      {creating && <NewSkuDialog onClose={() => setCreating(false)} />}
      {policyOpen && <ReviewPolicyPanel onClose={() => setPolicyOpen(false)} onChanged={() => setReload((x) => x + 1)} />}
    </div>
  );
}
