import type { Evidence } from '@sku/core';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Bundle } from '../lib/api';
import { needsCheck } from '../lib/draft';

interface Props {
  ev?: Evidence;
  refs: Bundle['references'];
  editable: boolean;
  onConfirm?: () => void;
  onChange?: (e: Evidence) => void;
  onRemove?: () => void;
  /** placeholder path for a new citation */
  path: string;
  value?: unknown;
  actor: string;
}

/** Shows where a value came from, and lets a person cite, confirm or clear it. */
export function EvidenceChip({ ev, refs, editable, onConfirm, onChange, onRemove, path, value, actor }: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    // the popover floats over the page, so it closes when the panel under it scrolls away
    const onScroll = (e: Event) => { if (!pop.current?.contains(e.target as Node)) setOpen(false); };
    const onResize = () => setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onResize); };
  }, [open]);
  // placed against the viewport (the editor's panels scroll and would clip it): below the chip, or above when there's no room
  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const chip = box.current?.getBoundingClientRect(), h = pop.current?.offsetHeight ?? 0;
    if (!chip) return;
    const below = chip.bottom + 4, room = window.innerHeight - 72;
    setPos({ top: below + h > room && chip.top - h - 4 > 8 ? chip.top - h - 4 : below, left: Math.max(8, Math.min(chip.left, window.innerWidth - 316)) });
  }, [open]);

  const ref = refs.find((r) => r.id === ev?.reference_id);
  const refIdx = ref ? refs.indexOf(ref) + 1 : 0;
  let cls = 'ev none', label = 'Not stated';
  if (ev?.method === 'derived') { cls = 'ev derived'; label = 'From geometry'; }
  else if (ev?.method === 'estimated') { cls = ev.confirmed_by ? 'ev cited' : 'ev check'; label = ev.confirmed_by ? `Estimated from the photo · confirmed by ${ev.confirmed_by}` : 'Estimated from the photo: confirmed at Category check'; }
  else if (ev?.locator === 'chat' && !ev.reference_id) { cls = 'ev cited'; label = `Told in chat · ${ev.confirmed_by ?? 'someone'}`; }
  else if (needsCheck(ev)) { cls = 'ev check'; label = `${ev!.method === 'heuristic' ? (ev!.field_path === 'pricing' ? 'Estimate' : 'Pattern match') : 'AI'}: not checked`; }
  else if (ev && ref) {
    const loc = (ev.locator ?? '').replace(ref.title, '').replace(/^,\s*/, '').trim();
    cls = 'ev cited';
    label = `R${refIdx} · ${loc || ref.title}${ev.method === 'manual' && ev.confirmed_by ? ` · ${ev.confirmed_by}` : ev.confirmed_by === 'source check' ? ' · found in it' : ''}`;
  }
  else if (ev) { cls = 'ev cited'; label = `Entered by ${ev.confirmed_by ?? 'someone'}`; }

  const setRef = (id: string) => onChange?.({
    ...(ev ?? { field_path: path, value, method: 'manual', confirmed_by: actor, confirmed_at: new Date().toISOString() }),
    reference_id: id || null,
  } as Evidence);

  return (
    <div className="ev-wrap" ref={box}>
      <button type="button" className={cls} onClick={() => ev?.method !== 'derived' && setOpen((o) => !o)} title={ev?.quote ?? undefined}>{label}</button>
      {open && (
        <div className="ev-pop" role="dialog" ref={pop} style={pos ?? { visibility: 'hidden' }}>
          {ev ? (
            <>
              <div><b>{ev.method.replace('_', ' ')}</b>{ev.confidence ? `, ${ev.confidence} confidence` : ''}</div>
              {ref && <div>Source: R{refIdx} {ref.title}{ev.locator ? ` (${ev.locator})` : ''}</div>}
              {ev.quote && <div className="muted"><i>"{ev.quote}"</i></div>}
              {ev.confirmed_by && <div className="muted">Confirmed by {ev.confirmed_by}</div>}
            </>
          ) : <div className="muted">No source yet. Link the reference this value came from.</div>}
          {editable && (
            <>
              <label className="field">Source
                <select value={ev?.reference_id ?? ''} onChange={(e) => setRef(e.target.value)}>
                  <option value="">No reference (entered by hand)</option>
                  {refs.map((r, i) => <option key={r.id} value={r.id}>R{i + 1} {r.title}</option>)}
                </select>
              </label>
              {ev && (
                <label className="field">Where in the source
                  <input value={ev.locator ?? ''} placeholder="p.2, Dimensions table" onChange={(e) => onChange?.({ ...ev, locator: e.target.value })} />
                </label>
              )}
              <div className="row">
                {needsCheck(ev) && <button className="btn small solid" onClick={() => { onConfirm?.(); setOpen(false); }}>Confirm value</button>}
                {ev && <button className="link-btn danger small" onClick={() => { onRemove?.(); setOpen(false); }}>Remove source</button>}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
