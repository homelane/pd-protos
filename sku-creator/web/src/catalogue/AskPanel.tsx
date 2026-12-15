// Ask the catalogue: Claude beside any page, reading the same working the pages show. Items it names open in the item
// panel; a part it shows is in 3D right under its answer; a switch it proposes waits here for the Category team.

import { useEffect, useRef, useState } from 'react';
import { useApp } from '../app';
import { api, type CtlState } from '../lib/api';
import { useMeta } from '../lib/meta';
import { CloseUp, type Focus } from '../three/CloseUp';
import { Answer, STATE } from './bits';
import { useCatalogue } from './context';

const STARTERS = [
  'What should we review this month, and why?',
  'Show me how the hinge works on a wall unit',
  'Which kitchen modules are barely used in six months?',
  'What happens if we discontinue acrylic shutters?',
  'Show me the drawer runner on the 3-drawer base unit',
  'Where is the catalogue thin for a whole home?',
];

export function AskPanel() {
  const meta = useMeta();
  const { notify, isChecker, mode } = useApp();
  const { turns, busy, ask, clear, open, setAskOpen, labelOf, ov, source, reload } = useCatalogue();
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [turns, busy]);
  const canMake = isChecker() && mode === 'checker';
  const make = async (id: number) => {
    try { await api.controlDecide(id, 'make', null, source); notify('Switched. SpaceCraft picks it up with the next catalogue sync.'); reload(); } catch (e) { notify((e as Error).message, 'error'); }
  };
  const send = () => { const q = text; setText(''); void ask(q); };
  return (
    <aside className="ask-panel" aria-label="Ask the catalogue">
      <div className="ask-head">
        <h2>Ask the catalogue</h2>
        <span className="small muted">{meta.ai.enabled ? `Claude, on the same data as the pages${ov?.simulated ? ' (usage: simulated book)' : ''}` : meta.ai.reason}</span>
        <span className="spacer" />
        {turns.length > 0 && <button className="link-btn small" onClick={clear}>Clear</button>}
        <button className="ct-close static" onClick={() => setAskOpen(false)} aria-label="Close">×</button>
      </div>
      <div className="ask-body">
        {!turns.length && (
          <div className="ct-starters">
            <p className="small muted">Ask about anything the catalogue holds: what's used, what a part goes into, what a switch-off would touch. Ask to see a part and it shows it in 3D. Claude can propose a switch; someone on the Category team makes it.</p>
            {STARTERS.map((q) => <button key={q} className="ct-starter" disabled={!meta.ai.enabled || busy} onClick={() => void ask(q)}>{q}</button>)}
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className={`ct-turn ${t.role}`}>
            {t.role === 'user' ? <p>{t.text}</p> : <Answer text={t.text} labelOf={labelOf} open={(r) => open(r)} />}
            {t.meta?.closeups.map((c, j) => (
              <div key={j} className="ask-3d">
                <CloseUp skuId={c.sku_id} versionId={c.version_id} focus={c.part as Focus} height={250} caption={`on ${c.code}`} />
                <button className="link-btn small" onClick={() => open(`sku:${c.code}`, { tab: '3d' })}>Open {c.code} larger</button>
              </div>
            ))}
            {t.meta && t.meta.steps.length > 0 && (
              <div className="ct-steps small muted">Looked at: {t.meta.steps.map((s) => `${s.tool}${s.input.ref ? ` ${String(s.input.ref).split(':')[1]}` : s.input.query ? ` "${s.input.query}"` : ''}`).join(' · ')}{t.meta.cost_usd ? ` · $${t.meta.cost_usd.toFixed(3)}` : ''}</div>
            )}
            {t.meta?.proposals.map((p) => {
              const sw = ov?.switches.find((x) => x.id === p.id);
              return (
                <div key={p.id} className="ct-proposal">
                  <b>Proposed: {p.label} → {STATE[p.to as CtlState]}</b>
                  <span className="small muted">{sw?.status === 'made' ? `Made by ${sw.decided_by}` : sw?.status === 'declined' ? `Declined by ${sw.decided_by}` : 'Waiting for a Category check'}</span>
                  {sw?.status === 'proposed' && canMake && <button className="btn small solid" onClick={() => void make(p.id)}>Make it</button>}
                  <button className="btn small ghost" onClick={() => open(p.ref)}>Open</button>
                </div>
              );
            })}
          </div>
        ))}
        {busy && <div className="ct-turn assistant"><p className="muted">Looking through the catalogue…</p></div>}
        <div ref={end} />
      </div>
      <form className="ct-ask-input" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <textarea value={text} rows={2} placeholder={meta.ai.enabled ? 'Ask about a SKU, a finish, a hinge, a room…' : 'Claude is off'} disabled={!meta.ai.enabled}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <button className="btn solid" disabled={!meta.ai.enabled || busy || !text.trim()}>Ask</button>
      </form>
    </aside>
  );
}
