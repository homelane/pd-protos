// Switching many items in one go (PD, 26 Oct 2026: "If I want to discontinue X number of items together, then I can do
// that ... across the entire system"). Anything picked on any page (SKUs, parts, handles, shades) goes through the same
// impact check as a single switch: nothing is discontinued while a project between booking and installation has it, and
// those can be closed to new designs instead. The Category team (Checker mode) switches at once; a maker proposes them.

import { useState } from 'react';
import { useApp } from '../app';
import { api, type CtlBulkResult, type CtlState } from '../lib/api';
import { LOOK } from '../lib/look';
import { STATE } from './bits';
import { useCatalogue } from './context';

const CHUNK = 20;
const VERB: Record<CtlState, string> = { closed_new: 'Close to new designs', discontinued: 'Discontinue', live: 'Put back' };

/** a pick box for one item, on a tile or a row: it never opens the item */
export function PickBox({ refId, label }: { refId: string; label?: string }) {
  const { picked, pick } = useCatalogue();
  const on = picked.has(refId);
  if (LOOK) return null;   // look only: nothing to switch
  return (
    <label className={`pick-box ${on ? 'on' : ''}`} onClick={(e) => e.stopPropagation()} title={on ? 'Picked' : 'Pick it, to switch many in one go'}>
      <input type="checkbox" checked={on} onChange={(e) => pick(refId, e.target.checked)} aria-label={`Pick ${label ?? refId}`} />
    </label>
  );
}

/** the work a bulk switch is done in: a chunk at a time, so a long list shows its progress */
async function inChunks(refs: string[], each: (part: string[]) => Promise<CtlBulkResult[]>, onProgress: (n: number) => void) {
  const out: CtlBulkResult[] = [];
  for (let i = 0; i < refs.length; i += CHUNK) { out.push(...(await each(refs.slice(i, i + CHUNK)))); onProgress(Math.min(refs.length, i + CHUNK)); }
  return out;
}

export function BulkBar() {
  const { notify, isChecker, mode } = useApp();
  const { picked, clearPicks, source, reload, labelOf } = useCatalogue();
  const [to, setTo] = useState<CtlState | null>(null);
  const [checked, setChecked] = useState<CtlBulkResult[] | null>(null);
  const [reason, setReason] = useState('');
  const [closeInstead, setCloseInstead] = useState(true);
  const [busy, setBusy] = useState<{ what: string; done: number; of: number } | null>(null);
  const canMake = isChecker() && mode === 'checker';
  const refs = [...picked];
  if (!refs.length) return null;

  const start = async (t: CtlState) => {
    setTo(t); setChecked(null); setBusy({ what: 'Checking', done: 0, of: refs.length });
    try { setChecked(await inChunks(refs, async (part) => (await api.controlBulk(part, t, null, source, { check_only: true })).results, (n) => setBusy({ what: 'Checking', done: n, of: refs.length }))); }
    catch (e) { notify((e as Error).message, 'error'); setTo(null); }
    setBusy(null);
  };
  // what the check found: can go, already so, and refused (with whether it can be closed instead)
  const ok = (checked ?? []).filter((r) => r.ok && r.status === 'checked');
  const same = (checked ?? []).filter((r) => r.status === 'unchanged');
  const refused = (checked ?? []).filter((r) => r.status === 'refused');
  const go = ok.length ? async () => {
    if (!to) return;
    const why = reason.trim() || null;
    const closing = to === 'discontinued' && closeInstead ? refused.filter((r) => r.can_close).map((r) => r.ref) : [];
    const all = ok.length + closing.length;
    setBusy({ what: canMake ? 'Switching' : 'Proposing', done: 0, of: all });
    try {
      const done = await inChunks(ok.map((r) => r.ref), async (part) => (await api.controlBulk(part, to, why, source, { make: canMake })).results, (n) => setBusy((b) => b && { ...b, done: n }));
      const closed = closing.length ? await inChunks(closing, async (part) => (await api.controlBulk(part, 'closed_new', why, source, { make: canMake })).results, (n) => setBusy((b) => b && { ...b, done: ok.length + n })) : [];
      const good = [...done, ...closed].filter((r) => r.status === 'made' || r.status === 'proposed'), bad = [...done, ...closed].filter((r) => r.status === 'refused');
      notify(`${good.length} ${canMake ? 'switched' : 'proposed for the Category check'}${closed.length ? ` (${closed.filter((r) => r.status !== 'refused').length} closed to new designs instead)` : ''}${bad.length ? `; ${bad.length} refused: ${bad[0].message}` : ''}. SpaceCraft picks the switches up with the next catalogue release.`, bad.length ? 'error' : 'info');
      clearPicks(); setTo(null); reload();
    } catch (e) { notify((e as Error).message, 'error'); }
    setBusy(null);
  } : null;

  const closing = to === 'discontinued' && closeInstead ? refused.filter((r) => r.can_close).length : 0;
  const kinds = [...new Set(refs.map((r) => ({ sku: 'SKUs', shade: 'shades', handle: 'handles' } as Record<string, string>)[r.split(':')[0]] ?? 'parts'))];

  return (
    <>
      <div className="bulk-bar" role="region" aria-label="Picked items">
        <b>{refs.length} picked</b><span className="small muted">{kinds.join(', ')}</span>
        <span style={{ flex: 1 }} />
        {(['closed_new', 'discontinued', 'live'] as CtlState[]).map((t) => (
          <button key={t} className={`btn small ${t === 'discontinued' ? 'primary' : ''}`} disabled={!!busy} onClick={() => void start(t)}>{VERB[t]}…</button>
        ))}
        <button className="link-btn small" onClick={clearPicks} disabled={!!busy}>Clear</button>
      </div>
      {to && (
        <div className="bulk-wrap" onClick={() => !busy && setTo(null)}>
          <div className="bulk-panel" role="dialog" aria-label={`${VERB[to]}: ${refs.length} items`} onClick={(e) => e.stopPropagation()}>
            <h2>{VERB[to]}: {refs.length} {refs.length === 1 ? 'item' : 'items'}</h2>
            {busy && <p className="small">{busy.what}… {busy.done} of {busy.of}</p>}
            {checked && (
              <>
                <div className="bulk-kpis">
                  <div className="kpi ok"><span className="kpi-n">{ok.length}</span><span className="kpi-label">{to === 'live' ? 'can be put back' : `can be ${STATE[to].toLowerCase()}`}</span></div>
                  {same.length > 0 && <div className="kpi"><span className="kpi-n">{same.length}</span><span className="kpi-label">{STATE[to].toLowerCase()} already</span></div>}
                  {refused.length > 0 && <div className="kpi warn"><span className="kpi-n">{refused.length}</span><span className="kpi-label">not yet</span></div>}
                </div>
                {refused.length > 0 && (
                  <>
                    <ul className="small bulk-refused">{refused.slice(0, 8).map((r) => <li key={r.ref}><b>{labelOf(r.ref)}</b>: {r.message}</li>)}{refused.length > 8 && <li>and {refused.length - 8} more</li>}</ul>
                    {to === 'discontinued' && refused.some((r) => r.can_close) && (
                      <label className="small"><input type="checkbox" checked={closeInstead} onChange={(e) => setCloseInstead(e.target.checked)} /> Close {refused.filter((r) => r.can_close).length} of them to new designs instead: they go once their projects are installed</label>
                    )}
                  </>
                )}
                <label className="bulk-reason">Why <span className="small muted">(the team sees this, on every item)</span>
                  <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. the vendor stopped making them" /></label>
                <div className="row" style={{ gap: 8 }}>
                  <button className="btn primary" disabled={!go || !!busy} onClick={() => void go?.()}>
                    {canMake ? `${VERB[to]} ${ok.length}${closing ? `, close ${closing}` : ''}` : `Propose ${ok.length + closing} for the Category check`}</button>
                  <button className="btn ghost" disabled={!!busy} onClick={() => setTo(null)}>Cancel</button>
                  {!canMake && <span className="small muted">Checker mode switches them at once (the Category team).</span>}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
