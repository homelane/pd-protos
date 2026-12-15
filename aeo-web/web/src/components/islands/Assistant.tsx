import { useEffect, useMemo, useRef, useState } from 'react';
import { answer, echo, isFlow, known, start, suggestions, typed, type Ask, type Card, type Data, type Flow, type FlowId, type Say, type Turn } from '../assistant/flows';
import CardView from '../assistant/Cards';
import { BRAND } from '../../brand';
import AskView from '../assistant/Asks';
import { clearProfile, updateProfile, useProfile } from '../../lib/profile';
import { track } from '../../lib/track';
import { nudgeFor } from '../../lib/nudges';

// The one place every widget lives: a conversation, opened from any button on any
// page (data-assistant="estimate|plan|ready|payments|visit|looks") or the launcher.
// The conversation is kept for this tab (sessionStorage), so it carries across pages;
// what the customer told us is kept on the device in the home profile.

type Msg = { id: number; from: 'bot' | 'me'; text?: string; card?: Card };
type State = { open: boolean; msgs: Msg[]; flow: Flow | null; ask: Ask | null; closed: boolean };
type Page = { path: string; kind: string; widgets: string[]; flow?: string | null };

const KEY = 'hl-assistant-v1';
const EMPTY: State = { open: false, msgs: [], flow: null, ask: null, closed: false };
const clone = <T,>(x: T): T => (x == null ? x : JSON.parse(JSON.stringify(x)));

export default function Assistant({ page }: { page?: Page }) {
  const [st, setSt] = useState<State>(EMPTY);
  const stRef = useRef(st);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [text, setText] = useState('');
  const [memOpen, setMemOpen] = useState(false);
  const dataRef = useRef<Promise<Data> | null>(null);
  const seq = useRef(Date.now());
  const mark = useRef<number | null>(null); // first message of the latest turn, kept in view
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const p = useProfile();
  const path = page?.path ?? '/';

  const update = (fn: (s: State) => State) => {
    const n = fn(stRef.current);
    stRef.current = n;
    setSt(n);
    try { sessionStorage.setItem(KEY, JSON.stringify({ ...n, msgs: n.msgs.slice(-80) })); } catch {}
  };
  const data = () => (dataRef.current ??= fetch('/assistant-data.json').then((r) => r.json()));
  const msg = (from: Msg['from'], s: Say): Msg => (typeof s === 'string' ? { id: ++seq.current, from, text: s } : { id: ++seq.current, from, card: s });

  /** Run one step of the conversation: show what they said, then what the assistant says back. */
  async function exec(fn: (d: Data) => Promise<Turn>, mine?: string) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const before = stRef.current;
    const me = mine ? msg('me', mine) : null;
    mark.current = me ? me.id : seq.current + 1;
    update((s) => ({ ...s, open: true, closed: false, ask: null, msgs: me ? [...s.msgs, me] : s.msgs }));
    let t: Turn;
    try {
      const [d] = await Promise.all([data(), new Promise((r) => setTimeout(r, 250))]);
      t = await fn(d);
    } catch {
      t = { say: ['Something went wrong on our side. Try that again?'], flow: before.flow, ask: before.ask };
    }
    update((s) => ({ ...s, flow: t.flow, ask: t.ask, msgs: [...s.msgs, ...t.say.map((x) => msg('bot', x))] }));
    busyRef.current = false;
    setBusy(false);
    if (t.focus) setTimeout(() => inputRef.current?.focus(), 50);
  }

  /** Open at a flow, from a button on the page. A tap on a page option counts as the first answer. */
  function openFlow(id: FlowId, o: { slot?: string; answer?: string; label?: string; scope?: string; look?: string; first?: string; from?: string } = {}) {
    const s = stRef.current;
    const ctx: Record<string, any> = { ...(o.scope ? { scope: o.scope } : {}), ...(o.first ? { first: o.first } : {}) };
    track('bot', { flow: id, action: 'open', from: o.from ?? (o.slot ? 'page-option' : 'button') });
    if (s.flow?.id === id && s.ask && !o.slot && !o.look && !o.scope && !o.first) return update((x) => ({ ...x, open: true, closed: false }));
    if (o.look) {
      return exec(async (d) => {
        const l = d.looks.find((x) => x.id === o.look);
        if (l) updateProfile((x) => { x.answers.picks = { ...(x.answers.picks ?? {}), [l.id]: { tier: l.tier, vote: 'yes' } }; });
        return start('looks', d, { from: 'page' });
      }, 'I like this one');
    }
    if (o.slot && o.answer) return exec((d) => answer({ id, ctx }, o.slot!, o.answer, d), o.label);
    return exec((d) => start(id, d, ctx));
  }

  function openLauncher() {
    const s = stRef.current;
    // A first open greets with this page's opening line (lib/nudges.ts), same as the bubble.
    if (!s.msgs.length) return exec((d) => start('menu', d, { hello: nudgeFor(page) }));
    update((x) => ({ ...x, open: true, closed: false }));
  }

  function close() {
    update((s) => ({ ...s, open: false, closed: true }));
  }

  function onAnswer(v: any) {
    const { flow, ask } = stRef.current;
    if (!ask) return;
    exec((d) => answer(clone(flow) ?? { id: 'menu', ctx: {} }, ask.slot, v, d), echo(ask, v));
  }

  function onSend(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText('');
    const { flow, ask } = stRef.current;
    exec((d) => typed(t, { flow: clone(flow), ask }, d), t);
  }

  async function clear() {
    if (!confirm('Clear your answers, and the number you shared, from this device?')) return;
    clearProfile();
    try { await fetch('/api/gate/status', { method: 'DELETE' }); } catch {}
    track('clear');
    update(() => ({ ...EMPTY, open: true }));
    setMemOpen(false);
    exec((d) => start('menu', d));
  }

  // Pick up this tab's conversation, take over the buttons, and answer the tap that loaded it.
  // (Page views and scroll depth are tracked by the layout, without React: lib/pageview.ts.)
  useEffect(() => {
    let saved: State | null = null;
    try { const raw = sessionStorage.getItem(KEY); if (raw) saved = { ...EMPTY, ...JSON.parse(raw) }; } catch {}
    if (saved) {
      // On a phone the panel covers the page, so a new page starts with it closed ("Carry on" reopens it).
      if (innerWidth < 768) saved.open = false;
      seq.current = Math.max(seq.current, ...saved.msgs.map((m) => m.id));
      stRef.current = saved;
      setSt(saved);
    }

    const fromTap = (d: Record<string, string | undefined>) => {
      if (isFlow(d.assistant)) openFlow(d.assistant, { slot: d.slot, answer: d.answer, label: d.label, scope: d.scope, look: d.look, first: d.first, from: d.from });
    };
    const onClick = (e: MouseEvent) => {
      // "Carry on" in the greeting bubble (the launcher button handles itself)
      const launch = (e.target as Element | null)?.closest?.('[data-assistant-launch]') as HTMLElement | null;
      if (launch && !launch.classList.contains('a-launch')) { e.preventDefault(); openLauncher(); return; }
      const el = (e.target as Element | null)?.closest?.('[data-assistant]') as HTMLElement | null;
      if (!el || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      if (!isFlow(el.dataset.assistant)) return;
      e.preventDefault();
      fromTap({ ...el.dataset, label: el.dataset.label ?? el.textContent?.trim() });
    };
    document.addEventListener('click', onClick);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && stRef.current.open) close(); };
    document.addEventListener('keydown', onKey);

    // The tap that loaded the assistant (client:assistant keeps it), else open on a tool page on a wide screen.
    const hand = ((window as any).__hlAssistant ??= { pending: null, ready: false });
    const pending = hand.pending;
    hand.pending = null;
    hand.ready = true;
    const flow = page?.flow;
    if (pending?.launcher) openLauncher();
    else if (pending) fromTap(pending);
    else if (isFlow(flow) && innerWidth >= 1024 && !saved?.closed) {
      if (saved?.flow?.id === flow) update((s) => ({ ...s, open: true }));
      else openFlow(flow);
    } else data().catch(() => { dataRef.current = null; });
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle('asst-open', st.open);
  }, [st.open]);

  // Keep the newest message in view: the start of a long card, not its end.
  const count = st.msgs.length;
  useEffect(() => {
    const box = listRef.current;
    if (!box || !st.open) return;
    const last = box.querySelector('[data-mark]') as HTMLElement | null;
    const bottom = box.scrollHeight - box.clientHeight;
    // A restored conversation jumps to the end; a new turn glides to its first message.
    box.scrollTo({ top: last ? Math.min(last.offsetTop - 12, bottom) : bottom, behavior: last ? 'smooth' : 'auto' });
  }, [count, busy, st.open]);

  const items = useMemo(() => (p ? known(p) : []), [p]);
  const ideas = useMemo(() => (p && !st.ask && !busy ? suggestions(null, 3) : []), [p, st.ask, busy]);

  if (!st.open) {
    return (
      <button type="button" className="a-launch" onClick={openLauncher} aria-label={`Open the ${BRAND.name} assistant`} data-assistant-launch="">
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" /></svg>
        <span>{st.ask ? 'Carry on' : `Ask ${BRAND.name}`}</span>
      </button>
    );
  }

  return (
    <aside className="a-panel" aria-label={`${BRAND.name} assistant`}>
      <header className="a-head">
        <img src={BRAND.icon} alt="" width="28" height="28" />
        <div className="a-head-t">
          <b>{BRAND.name}</b>
          <span>{BRAND.assistant.tagline}</span>
        </div>
        <button type="button" className="a-x" onClick={close} aria-label="Close the assistant">×</button>
      </header>
      {items.length > 0 && (
        <div className="a-mem">
          <button type="button" className="a-mem-t" onClick={() => setMemOpen(!memOpen)} aria-expanded={memOpen}>
            <span>I remember:</span> {items.slice(0, 2).join(' · ')}{items.length > 2 ? ` +${items.length - 2}` : ''}
          </button>
          {memOpen && <ul>{items.map((i) => <li key={i}>{i}</li>)}</ul>}
          <div className="a-mem-f">
            <span>Kept on this device so you never answer twice.</span>
            <button type="button" className="a-link" onClick={clear}>Clear my answers</button>
          </div>
        </div>
      )}
      <div className="a-list" ref={listRef} aria-live="polite">
        {st.msgs.map((m) => (
          <div key={m.id} className={m.from === 'me' ? 'a-me' : m.card ? 'a-bot a-has-card' : 'a-bot'} data-mark={m.id === mark.current ? '' : undefined}>
            {m.card ? <CardView c={m.card} path={path} /> : m.text}
          </div>
        ))}
        {busy && <div className="a-bot a-typing" aria-label="Typing"><span /><span /><span /></div>}
        {!busy && st.ask && <div className="a-ask"><AskView key={st.msgs.length} ask={st.ask} onAnswer={onAnswer} /></div>}
        {ideas.length > 0 && (
          <div className="a-ask">
            <div className="a-chips" role="group" aria-label="Things I can help with">
              {ideas.map((o) => <button key={o.id} type="button" className="chip" onClick={() => openFlow(o.id as FlowId)}>{o.label}</button>)}
            </div>
          </div>
        )}
      </div>
      <form className="a-compose" onSubmit={onSend}>
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask anything about your home" aria-label="Your question" enterKeyHint="send" />
        <button type="submit" aria-label="Send" disabled={!text.trim()}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 20.5 21 12 3 3.5v6.6l12 1.9-12 1.9v6.6Z" /></svg>
        </button>
      </form>
    </aside>
  );
}
