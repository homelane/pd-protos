// The chat (PD, 8 Nov 2026: "make the bot chat function something that persists for somebody to engage ... a complete
// chatbot that, on the bottom right side of the screen, you can invoke whenever you want"). A button at the bottom
// right of every screen opens a chat window that stays open across screens and keeps each person's conversations in
// this browser, to pick up again; the screen they are on goes with each question. It answers from V2 as the person's
// role sees it (Claude, through the same reads as Ask; no cost for a role that sees none) and, for a person who makes
// items, proposes a change set as a card they make with one press. It writes nothing on its own.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ask, get, post } from './api';
import { Icon } from './icons';
import { Chip, useMe } from './ui';

type Proposal = { kind: string; spec: Record<string, unknown>; title: string; preview: { items: number; skipped: number; open: number; prices: { moved: number; up: number; down: number }; sample: string[] } };
type Turn = { run: number; state: string; cost_usd: number; reply: string; items: { code: string; sku_id: string; name: string }[]; proposal: Proposal | null };
type Line = { who: 'person' | 'claude'; text: string; at: string; screen?: string; turn?: Turn; error?: boolean; made?: string };
interface Conversation { id: string; title: string; at: string; lines: Line[] }
interface Saved { chats: Conversation[]; current: string | null; open: boolean; big: boolean }

const KEEP = 20;   // conversations kept, newest first
// what to ask, by what the role does
const STARTERS: Record<string, string[]> = {
  everyone: ['Which base units can be made 900 mm wide, cheapest first?', 'Show me 3-seater sofas under ₹60,000', 'Which wardrobe shutters come in acrylic?'],
  costs: ['Which kitchen units make the lowest margin?', 'What is the gross margin across projects?'],
  work: ['What is waiting for me to approve?', 'What changed in the catalogue today?'],
  make: ['Which accessories by Hettich are on the most items?', 'Stop offering glass on every loft shutter'],
};

// **bold**, lists and line breaks from Claude's words, kept as text (never HTML)
const bold = (t: string) => t.split(/(\*\*[^*\n]+\*\*)/).map((part, i) => (/^\*\*[^*\n]+\*\*$/.test(part) ? <strong key={i}>{part.slice(2, -2)}</strong> : part));
function Words({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  return (
    <>
      {blocks.map((b, i) => {
        const lines = b.split('\n');
        if (lines.every((l) => /^\s*([-*]|\d+[.)])\s+/.test(l))) {
          const ordered = /^\s*\d/.test(lines[0]);
          const items = lines.map((l, j) => <li key={j}>{bold(l.replace(/^\s*([-*]|\d+[.)])\s+/, ''))}</li>);
          return ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
        }
        return <p key={i}>{lines.map((l, j) => <span key={j}>{j > 0 && <br />}{bold(l)}</span>)}</p>;
      })}
    </>
  );
}
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export function ChatDock({ screen }: { screen: string }) {
  const { me, can } = useMe();
  const key = `v2.chat.${me?.name ?? 'someone'}`;
  const [saved, setSaved] = useState<Saved>(() => {
    try { const x = localStorage.getItem(key); if (x) return JSON.parse(x) as Saved; } catch { /* nothing kept */ }
    return { chats: [], current: null, open: false, big: false };
  });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<boolean | null>(null);
  const [past, setPast] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  // kept in this browser, for this person, as they go
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(saved)); } catch { /* the browser keeps nothing */ } }, [saved, key]);
  useEffect(() => {
    if (!saved.open) return;
    if (ready == null) get<{ ask?: { ready: boolean } }>('/me').then((m) => setReady(!!m.ask?.ready)).catch(() => setReady(false));
    setTimeout(() => { input.current?.focus(); end.current?.scrollIntoView({ block: 'end' }); }, 60);
  }, [saved.open, saved.current]); // eslint-disable-line react-hooks/exhaustive-deps
  const chat = saved.chats.find((c) => c.id === saved.current) ?? null;
  const lines = chat?.lines ?? [];
  const set = (f: (s: Saved) => Saved) => setSaved((s) => f(s));
  const setOpen = (open: boolean) => set((s) => ({ ...s, open }));
  const fresh = () => { set((s) => ({ ...s, current: null })); setPast(false); setMsg(''); };
  const update = (id: string, f: (c: Conversation) => Conversation) => set((s) => ({ ...s, chats: s.chats.map((c) => (c.id === id ? f(c) : c)) }));

  const send = async (text: string) => {
    text = text.trim();
    if (!text || busy) return;
    const at = new Date().toISOString();
    let id = saved.current;
    if (!chat) {
      id = `c${Date.now()}`;
      const c: Conversation = { id, title: text.slice(0, 60), at, lines: [] };
      set((s) => ({ ...s, current: id, chats: [c, ...s.chats].slice(0, KEEP) }));
    }
    const history = lines.filter((x) => !x.error).map((x) => ({ who: x.who, text: x.text }));
    update(id!, (c) => ({ ...c, at, lines: [...c.lines, { who: 'person', text, at, screen }] }));
    setMsg(''); setBusy(true);
    setTimeout(() => end.current?.scrollIntoView({ block: 'end' }), 50);
    try {
      const t = await ask<Turn>('/ask', { message: text, history, screen });
      update(id!, (c) => ({ ...c, lines: [...c.lines, { who: 'claude', text: t.reply, at: new Date().toISOString(), turn: t }] }));
    } catch (e) {
      update(id!, (c) => ({ ...c, lines: [...c.lines, { who: 'claude', text: (e as Error).message, at: new Date().toISOString(), error: true }] }));
    } finally { setBusy(false); setTimeout(() => end.current?.scrollIntoView({ block: 'end' }), 60); }
  };
  const make = async (i: number, p: Proposal) => {
    const askedIt = [...lines.slice(0, i)].reverse().find((x) => x.who === 'person')?.text ?? '';
    let said: string;
    try {
      const r = await post<{ set: number; items: number }>('/sets', { kind: p.kind, spec: p.spec, reason: p.title.slice(0, 200), evidence: `asked in V2's chat: ${askedIt}`.slice(0, 500) });
      said = `Change set #${r.set} made, ${r.items} items: check and approve it on Approvals`;
    } catch (e) { said = (e as Error).message; }
    update(chat!.id, (c) => ({ ...c, lines: c.lines.map((l, j) => (j === i ? { ...l, made: said } : l)) }));
  };
  const starters = useMemo(() => [...STARTERS.everyone, ...(can('see.costs') ? STARTERS.costs : []), ...(can('see.activity') ? STARTERS.work : []), ...(can('items.draft') ? STARTERS.make : [])], [can]);
  const unseen = !saved.open && lines.length > 0 && lines[lines.length - 1].who === 'claude';

  if (!saved.open) {
    return (
      <button className={`chat-launch ${unseen ? 'unseen' : ''}`} onClick={() => setOpen(true)} title="Chat with V2" data-testid="chat-open">
        <Icon name="chat" size={22} stroke={2} /><span>Chat</span>
      </button>
    );
  }
  return (
    <section className={`chat-dock ${saved.big ? 'big' : ''}`} role="dialog" aria-label="Chat with V2" data-testid="chat">
      <header className="chat-head">
        <span className="chat-avatar"><Icon name="sparkle" size={18} stroke={2} /></span>
        <div className="chat-title"><b>V2 assistant</b><span>{me?.role_name ?? ''} · answers as your role sees V2</span></div>
        <button className="chat-icon" onClick={() => setPast(!past)} title="Your conversations" data-testid="chat-past"><Icon name="clock" size={17} /></button>
        <button className="chat-icon" onClick={fresh} title="New conversation" data-testid="chat-new"><Icon name="plus" size={17} /></button>
        <button className="chat-icon" onClick={() => set((s) => ({ ...s, big: !s.big }))} title={saved.big ? 'Smaller' : 'Larger'}><Icon name="expand" size={16} /></button>
        <button className="chat-icon" onClick={() => setOpen(false)} title="Close (it keeps the conversation)" data-testid="chat-close"><Icon name="down" size={18} /></button>
      </header>
      {past ? (
        <div className="chat-past">
          {!saved.chats.length && <p className="small muted">No conversations yet.</p>}
          {saved.chats.map((c) => (
            <button key={c.id} className={`chat-past-row ${c.id === saved.current ? 'on' : ''}`} onClick={() => { set((s) => ({ ...s, current: c.id })); setPast(false); }}>
              <b>{c.title}</b><span>{dayOf(c.at)} · {c.lines.length} messages</span>
            </button>
          ))}
          {saved.chats.length > 0 && <button className="ghost sm" onClick={() => set((s) => ({ ...s, chats: [], current: null }))}>Clear every conversation</button>}
        </div>
      ) : (
        <div className="chat-body">
          {ready === false && <div className="notice small">The chat runs on Claude, and V2's key is not on this Mac yet.</div>}
          {!lines.length && (
            <div className="chat-hello">
              <span className="chat-hello-icon"><Icon name="chat" size={26} stroke={1.8} /></span>
              <b>Hi {me?.name?.split(' ')[0] ?? ''}, what do you need?</b>
              <span className="small muted">Items, sizes, finishes, prices, accessories, what waits for you{can('items.draft') ? ', or a change over many items' : ''}.</span>
              <div className="chat-starters">{starters.map((s) => <button key={s} disabled={!ready || busy} onClick={() => void send(s)}>{s}</button>)}</div>
            </div>
          )}
          {lines.map((x, i) => (
            <div key={i} className={`chat-msg ${x.who} ${x.error ? 'error' : ''}`}>
              <div className="chat-bubble">
                {x.who === 'claude' ? <Words text={x.text} /> : x.text}
                {!!x.turn?.items.length && <div className="chat-items">{x.turn.items.map((it) => <a key={it.sku_id} href={`#/items/${encodeURIComponent(it.sku_id)}`} title={it.name}>{it.code}</a>)}</div>}
                {x.turn?.proposal && (
                  <div className="chat-card" data-testid="chat-proposal">
                    <b>{x.turn.proposal.title}</b>
                    <div className="row gap wrap">
                      <Chip tone="new">{x.turn.proposal.preview.items} items change</Chip>
                      {x.turn.proposal.preview.prices.moved > 0 && <Chip tone="warn">{x.turn.proposal.preview.prices.moved} prices move</Chip>}
                      {x.turn.proposal.preview.skipped > 0 && <Chip tone="old">{x.turn.proposal.preview.skipped} left out</Chip>}
                    </div>
                    <ul>{x.turn.proposal.preview.sample.slice(0, 4).map((t) => <li key={t}>{t}</li>)}</ul>
                    {x.made ? <span className="small">{x.made.startsWith('Change set') ? <a href="#/approvals">{x.made}</a> : x.made}</span> : <button className="primary sm" onClick={() => void make(i, x.turn!.proposal!)} data-testid="chat-make">Make this change set</button>}
                  </div>
                )}
              </div>
              <div className="chat-meta">{timeOf(x.at)}{x.who === 'person' && x.screen ? ` · on ${x.screen}` : ''}</div>
            </div>
          ))}
          {busy && <div className="chat-msg claude"><div className="chat-bubble chat-typing"><i /><i /><i /></div></div>}
          <div ref={end} />
        </div>
      )}
      <form className="chat-compose" onSubmit={(e) => { e.preventDefault(); void send(msg); }}>
        <span className="chat-where" title="The screen you are on goes with your question"><Icon name="info" size={13} />{screen}</span>
        <div className="chat-input">
          <textarea ref={input} rows={1} value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(msg); } }}
            placeholder={ready === false ? "Waits for V2's key" : 'Ask anything about the catalogue'} disabled={ready === false} data-testid="chat-input" />
          <button type="submit" className="chat-send" disabled={busy || !msg.trim() || ready === false} title="Send" data-testid="chat-send"><Icon name="send" size={17} stroke={2} /></button>
        </div>
      </form>
    </section>
  );
}
