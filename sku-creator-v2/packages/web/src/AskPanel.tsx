// Ask V2 beside every screen (PD, 8 Nov 2026: "users want to query"): anyone signed in asks about the catalogue in plain
// words. Claude reads V2 as the person asking (a role that sees no cost is sent none) and writes nothing; the items an
// answer names are links. The conversation stays while the person moves between screens.
import { useEffect, useRef, useState } from 'react';
import { ask, get, post } from './api';
import { Chip } from './ui';
import { useMe } from './ui';

type Proposal = { kind: string; spec: Record<string, unknown>; title: string; preview: { items: number; skipped: number; open: number; prices: { moved: number; up: number; down: number }; sample: string[] } };
type Turn = { run: number; state: string; cost_usd: number; reply: string; items: { code: string; sku_id: string; name: string }[]; proposal: Proposal | null };
type Line = { who: 'person' | 'claude'; text: string; turn?: Turn; error?: boolean };

// what to ask, by what the role can see
const STARTERS = {
  everyone: ['Which base units can be made 900 mm wide, cheapest first?', 'What does a B2S cost at 900 mm with no handle?', 'Show me 3-seater sofas under ₹60,000', 'Which wardrobe shutters come in acrylic?'],
  costs: ['Which kitchen units make the lowest margin?', 'What is the gross margin across projects?'],
  work: ['What is waiting for me to approve?', 'What changed in the catalogue today?'],
  make: ['Stop offering glass on every loft shutter', 'Close the store\'s plastic chairs to new designs'],
};

// **this** as bold, kept as text (never HTML): the answer is Claude's words
const bold = (t: string) => t.split(/(\*\*[^*\n]+\*\*)/).map((part, i) => /^\*\*[^*\n]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : part);

export function AskPanel({ open, onClose, screen }: { open: boolean; onClose: () => void; screen: string }) {
  const { can } = useMe();
  const [log, setLog] = useState<Line[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<boolean | null>(null);
  const [made, setMade] = useState<Record<number, string>>({});
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    if (ready == null) get<{ ask?: { ready: boolean } }>('/me').then((m) => setReady(!!m.ask?.ready)).catch(() => setReady(false));
    setTimeout(() => input.current?.focus(), 50);
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  const send = async (text: string) => {
    text = text.trim();
    if (!text || busy) return;
    const history = log.filter((x) => !x.error).map((x) => ({ who: x.who, text: x.text }));
    setLog((l) => [...l, { who: 'person', text }]); setMsg(''); setBusy(true);
    try { const t = await ask<Turn>('/ask', { message: text, history, screen }); setLog((l) => [...l, { who: 'claude', text: t.reply, turn: t }]); }
    catch (e) { setLog((l) => [...l, { who: 'claude', text: (e as Error).message, error: true }]); }
    finally { setBusy(false); setTimeout(() => end.current?.scrollIntoView({ block: 'end' }), 50); }
  };
  const starters = [...STARTERS.everyone, ...(can('see.costs') ? STARTERS.costs : []), ...(can('see.activity') ? STARTERS.work : []), ...(can('items.draft') ? STARTERS.make : [])];
  const asked = (i: number) => [...log.slice(0, i)].reverse().find((x) => x.who === 'person')?.text ?? '';
  const make = async (i: number, p: Proposal) => {
    try { const r = await post<{ set: number; items: number }>('/sets', { kind: p.kind, spec: p.spec, reason: p.title.slice(0, 200), evidence: `asked in Ask V2: ${asked(i)}`.slice(0, 500) }); setMade({ ...made, [i]: `Change set #${r.set} made, ${r.items} items: check and approve it on Approvals` }); }
    catch (e) { setMade({ ...made, [i]: (e as Error).message }); }
  };
  if (!open) return null;
  return (
    <aside className="ask" role="dialog" aria-label="Ask V2" data-testid="ask">
      <div className="ask-h">
        <h3>Ask V2</h3>
        <button className="ghost sm" onClick={() => setLog([])} disabled={!log.length || busy}>New</button>
        <button className="ghost sm" onClick={onClose} aria-label="Close">×</button>
      </div>
      <p className="small muted">Ask about any item, size, finish or price in plain words. Claude answers from V2's own data, as your role sees it{can('see.costs') ? '' : ' (no costs or margins)'}, and changes nothing{can('items.draft') ? ': a change over many items comes back as a change set for you to make' : ''}.</p>
      {ready === false && <div className="notice">Ask runs on Claude, and V2's key is not on this Mac yet.</div>}
      <div className="chat-log">
        {!log.length && (
          <div className="ask-starters">
            {starters.map((s) => <button key={s} className="ghost sm" disabled={!ready || busy} onClick={() => void send(s)}>{s}</button>)}
          </div>
        )}
        {log.map((x, i) => (
          <div key={i} className={`msg ${x.who} ${x.error ? 'error' : ''}`}>
            <div className="ask-text">{x.who === 'claude' ? bold(x.text) : x.text}</div>
            {!!x.turn?.items.length && (
              <div className="ask-items">{x.turn.items.map((it) => <a key={it.sku_id} className="mono" href={`#/items/${encodeURIComponent(it.sku_id)}`} title={it.name}>{it.code}</a>)}</div>
            )}
            {x.turn?.proposal && (
              <div className="card-proposal" data-testid="ask-proposal">
                <b className="small">{x.turn.proposal.title}</b>
                <div className="row gap wrap small">
                  <Chip tone="new">{x.turn.proposal.preview.items} items change</Chip>
                  {x.turn.proposal.preview.prices.moved > 0 && <Chip tone="warn">{x.turn.proposal.preview.prices.moved} prices move</Chip>}
                  {x.turn.proposal.preview.skipped > 0 && <Chip tone="old">{x.turn.proposal.preview.skipped} left out</Chip>}
                </div>
                <ul className="small">{x.turn.proposal.preview.sample.map((t) => <li key={t}>{t}</li>)}</ul>
                {made[i] ? <span className="small muted">{made[i].startsWith('Change set') ? <a href="#/approvals">{made[i]}</a> : made[i]}</span> : (
                  <span className="row gap">
                    <button className="primary sm" disabled={busy} onClick={() => void make(i, x.turn!.proposal!)} data-testid="ask-make">Make this change set</button>
                    <button className="ghost sm" onClick={() => setMade({ ...made, [i]: 'Not used' })}>Not this</button>
                  </span>
                )}
              </div>
            )}
            {x.turn && <div className="small muted">{x.turn.state === 'done' ? '' : `${x.turn.state} · `}run #{x.turn.run}, ${x.turn.cost_usd.toFixed(3)}</div>}
          </div>
        ))}
        {busy && <div className="msg claude muted">Looking it up in V2</div>}
        <div ref={end} />
      </div>
      <form className="row gap" onSubmit={(e) => { e.preventDefault(); void send(msg); }}>
        <input ref={input} className="grow" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={ready === false ? 'Waits for V2\'s key' : 'Ask about the catalogue'} disabled={ready === false || busy} data-testid="ask-input" />
        <button type="submit" disabled={ready === false || busy || !msg.trim()}>Ask</button>
      </form>
    </aside>
  );
}
