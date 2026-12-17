// The Category check's pre-review and PD's approval policy, over the page (PD, 21 Oct 2026: "You set the rules (for
// example, a price rise to the margin floor within 10% goes through), the agent sorts the rest by risk, and only
// exceptions reach you. The policy stays yours to set"). Every rule is off until a checker switches it on here;
// nothing is approved until a checker previews and confirms the count.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../app';
import { api, type PolicyApprovalRow, type ReviewItem, type ReviewQueue } from '../lib/api';
import { fmtDate } from '../lib/meta';

const RULE_NAME: Record<string, string> = { price_to_rule: 'Price to the rule', cost_inputs_only: 'Cost inputs only', store_look: "A store piece's look", boards_stated: 'Boards stated' };
const n = (x: number) => x.toLocaleString('en-IN');

export function GradeBadge({ grade }: { grade: ReviewItem['grade'] }) {
  if (!grade) return null;
  return <span className={`badge risk-${grade}`}>{grade === 'high' ? 'High risk' : grade === 'medium' ? 'Medium' : 'Low risk'}</span>;
}

export function ReviewPolicyPanel({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const { notify, isChecker } = useApp();
  const checker = isChecker();
  const [q, setQ] = useState<ReviewQueue | null>(null);
  const [approvals, setApprovals] = useState<PolicyApprovalRow[] | null>(null);
  const [preview, setPreview] = useState<{ count: number; by_rules: Record<string, number>; rules_on: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [rise, setRise] = useState<string>('');

  const load = useCallback(() => {
    api.reviewQueue().then((x) => { setQ(x); setRise((r) => r || String(x.rules.find((y) => y.id === 'price_to_rule')?.params.max_rise_pct ?? 10)); }).catch((e) => setErr(e.message));
    api.policyApprovals().then(setApprovals).catch(() => setApprovals([]));
  }, []);
  useEffect(load, [load]);
  // while the pre-review is being worked out, or the policy applied, look again every few seconds
  useEffect(() => {
    if (!q || (!q.stale && !q.job.running)) return;
    const t = setTimeout(load, 3000);
    return () => clearTimeout(t);
  }, [q, load]);

  const wouldOnly = (id: string) => q?.would_by_rules[id] ?? 0;
  const wouldOf = (id: string) => Object.entries(q?.would_by_rules ?? {}).filter(([k]) => k.split(' + ').includes(id)).reduce((a, [, v]) => a + v, 0);
  const exceptions = useMemo(() => (q?.items ?? []).filter((x) => !x.covered_by), [q]);

  const toggle = async (id: string, enabled: boolean) => {
    setBusy(true); setPreview(null);
    try { await api.setPolicyRule(id, { enabled }); load(); }
    catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const saveRise = async () => {
    const m = Number(rise);
    if (!(m >= 0 && m <= 100)) { notify('The rise allowed is a percentage from 0 to 100.', 'error'); return; }
    setBusy(true); setPreview(null);
    try { await api.setPolicyRule('price_to_rule', { params: { max_rise_pct: m } }); load(); }
    catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const doPreview = async () => {
    setBusy(true);
    try { setPreview(await api.previewPolicy()); } catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const doApply = async () => {
    if (!preview?.count) return;
    if (!confirm(`Approve ${n(preview.count)} versions into the live catalogue under your approval policy?\n\n${preview.rules_on.join('\n')}\n\nEach goes through the system check and is recorded as approved under the policy; you can undo any of them while it is still live.`)) return;
    setBusy(true);
    try { const r = await api.applyPolicy(preview.count); notify(`Approving ${n(r.started)} under your policy...`); setPreview(null); load(); onChanged(); }
    catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const undo = async (a: PolicyApprovalRow) => {
    if (!confirm(`Undo the approval of ${a.code} v${a.version_no}? It goes back to the version live before, and this change waits for a Category check again.`)) return;
    setBusy(true);
    try { await api.undoPolicyApproval(a.id); notify(`${a.code}: back to its earlier version; its change is waiting for a check again`); load(); onChanged(); }
    catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
  };
  const askClaude = async () => {
    const ids = exceptions.filter((x) => x.fresh && x.grade !== 'low' && !x.agent_review).slice(0, 25).map((x) => x.version_id);
    if (!ids.length) { notify('Nothing medium or high risk left without a review.'); return; }
    if (!confirm(`Ask Claude for a one-line review of the ${ids.length} riskiest versions without one? It costs a few cents; the cost is shown after.`)) return;
    setBusy(true);
    try { const r = await api.agentReview(ids); notify(`Claude reviewed ${r.reviews.length} (US$${r.cost_usd.toFixed(3)})`); load(); }
    catch (e) { notify((e as Error).message, 'error'); } finally { setBusy(false); }
  };

  const job = q?.job;
  return (
    <div className="ct-drawer-wrap" onClick={onClose}>
      <aside className="ct-drawer rp-drawer" onClick={(e) => e.stopPropagation()} aria-label="Pre-review and approval policy">
        <button className="ct-close" onClick={onClose} aria-label="Close">×</button>
        <h2>Pre-review and approval policy</h2>
        <p className="small muted">Every version waiting for a Category check is graded by what it changes against its live version. Your policy lets through only the kinds of change you switch on; the rest are the exceptions you check by hand. Nothing is approved until you preview and confirm.</p>
        {err && <p className="error-text">{err}</p>}
        {!q ? <p className="muted">Loading…</p> : <>
          <div className="rp-nums">
            <div><b>{n(q.total)}</b><span>waiting</span></div>
            <div className="risk-high"><b>{n(q.grades.high)}</b><span>high risk</span></div>
            <div className="risk-medium"><b>{n(q.grades.medium)}</b><span>medium</span></div>
            <div className="risk-low"><b>{n(q.grades.low)}</b><span>low risk</span></div>
            <div><b>{n(q.covered_now)}</b><span>your policy lets through</span></div>
          </div>
          {(q.stale > 0 || job?.running) && <p className="small muted">{job?.kind === 'apply' ? `Approving under your policy: ${n(job.done)} of ${n(job.total)}` : `Working out the pre-review: ${n(job?.done ?? 0)} of ${n(job?.total || q.stale)}`}…</p>}
          {job && !job.running && job.kind === 'apply' && job.finished_at && <p className="small">Last applied by {job.by}: {n(job.approved)} approved{job.failed.length ? `, ${job.failed.length} not (${job.failed.slice(0, 3).join('; ')})` : ''}.</p>}

          <h3>Your policy</h3>
          <div className="rp-rules">
            {q.rules.map((r) => (
              <div key={r.id} className={`rp-rule ${r.enabled ? 'on' : ''}`}>
                <label className="rp-switch">
                  <input type="checkbox" checked={r.enabled} disabled={!checker || busy} onChange={(e) => toggle(r.id, e.target.checked)} />
                  <b>{RULE_NAME[r.id] ?? r.label}</b>
                </label>
                <span className="rp-would">{n(wouldOnly(r.id))} pass with it alone{wouldOf(r.id) > wouldOnly(r.id) ? `, ${n(wouldOf(r.id) - wouldOnly(r.id))} more with another rule` : ''}</span>
                <p className="small muted">{r.why}</p>
                {r.id === 'price_to_rule' && (
                  <p className="small">Rise allowed up to <input type="number" min={0} max={100} value={rise} disabled={!checker || busy} onChange={(e) => setRise(e.target.value)} style={{ width: 60 }} />%
                    {Number(rise) !== Number(r.params.max_rise_pct) && <button className="btn small" disabled={busy} onClick={saveRise}>Set</button>}</p>
                )}
                <p className="small muted">{r.enabled ? `On, set by ${r.set_by} ${fmtDate(r.set_at)}` : r.set_at ? `Off, set by ${r.set_by} ${fmtDate(r.set_at)}` : 'Off'}</p>
              </div>
            ))}
          </div>
          {!checker && <p className="small muted">Only the Category team switches the policy on.</p>}
          <div className="rp-apply">
            <button className="btn" disabled={busy || !checker || q.stale > 0} onClick={doPreview}>Preview</button>
            {preview && <span>{preview.rules_on.length ? <>Your policy would approve <b>{n(preview.count)}</b>{Object.entries(preview.by_rules).map(([k, v]) => ` · ${k.split(' + ').map((x) => RULE_NAME[x] ?? x).join(' + ')} ${n(v)}`).join('')}</> : 'No rule is switched on: nothing would be approved.'}</span>}
            {preview && preview.count > 0 && <button className="btn primary" disabled={busy} onClick={doApply}>Approve {n(preview.count)} under policy</button>}
          </div>

          <h3>Exceptions <span className="muted small">({n(exceptions.length)}, riskiest first)</span></h3>
          <p className="small"><button className="btn small" disabled={busy || !checker} onClick={askClaude}>Ask Claude about the riskiest 25</button> <span className="muted">One line each, never automatic.</span></p>
          <div className="rp-list">
            {exceptions.slice(0, 60).map((x) => (
              <Link key={x.version_id} to={`/sku/${x.sku_id}`} className="rp-item">
                <span className="rp-top"><GradeBadge grade={x.grade} /><span className="code">{x.code}</span><span className="small muted">v{x.version_no}</span>
                  {x.would.length > 0 && <span className="small muted">· {x.would.map((w) => RULE_NAME[w] ?? w).join(' + ')} would pass it</span>}</span>
                <span className="small">{x.reason ?? 'Pre-review not worked out yet'}</span>
                {x.agent_review && <span className="small rp-agent">Claude: {x.agent_review}</span>}
              </Link>
            ))}
            {exceptions.length > 60 && <p className="small muted">and {n(exceptions.length - 60)} more in the Category check column, sorted the same way.</p>}
          </div>

          <h3>Approved under your policy</h3>
          {!approvals?.length ? <p className="small muted">None yet.</p> : (
            <div className="rp-list">
              {approvals.slice(0, 100).map((a) => (
                <div key={a.id} className="rp-item">
                  <span className="rp-top"><span className="code">{a.code}</span><span className="small muted">v{a.version_no} · {a.rules.map((w) => RULE_NAME[w] ?? w).join(' + ')} · {a.approved_by} {fmtDate(a.approved_at)}</span>
                    {a.undone_at ? <span className="small muted">Undone by {a.undone_by}</span> : a.can_undo ? <button className="btn small" disabled={busy || !checker} onClick={() => undo(a)}>Undo</button> : <span className="small muted">Changed since: no undo</span>}</span>
                  {a.reason && <span className="small muted">{a.reason}</span>}
                </div>
              ))}
            </div>
          )}
        </>}
      </aside>
    </div>
  );
}
