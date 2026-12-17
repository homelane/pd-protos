// The module agent beside the Configurator (PD, 9 Nov 2026: "an agent available here on this page for a particular
// module to check its construction principle alignment and more ... something that talks to people and gets changes
// done"). The person asks; Claude looks at the canvas's pictures of the module at the setting on screen and reads its
// numbers, answers with what it found, and proposes each change as a card. A card is made only by the person's press,
// in the form their own change takes (a size's steps, or an edit of the item), and waits for its check and an approver.
import { useState } from 'react';
import { ask } from '../api';
import type { CanvasApi, Shot } from '../canvas';
import { Icon } from '../icons';
import { Chip, inr, useMe, useToast } from '../ui';

interface Card { title: string; why: string; kind: 'steps' | 'edit'; steps?: { axis: string; step: number; scope: 'item' | 'category'; moves?: number }; edit?: Record<string, unknown>; preview?: { changes: string[]; price_before: number | null; price_after: number | null } }
interface Finding { severity: 'stops it' | 'fix' | 'note' | 'good'; about: string; what: string; seen_in?: string }
interface Turn { run: number; state: string; cost_usd: number; reply: string; findings: Finding[]; questions: string[]; cards: Card[] }
type Said = { who: 'person' | 'claude'; text: string; turn?: Turn; error?: boolean };
// what the agent is shown of the module: as the Checker sees a new one
const SHOTS: Shot[] = [{ view: '3d', mode: 'assembled' }, { view: 'front', mode: 'assembled' }, { view: 'side', mode: 'assembled' }, { view: 'plan', mode: 'assembled' }, { view: '3d', mode: 'apart' }, { view: 'plan', mode: 'flat', holes: true }];
const ASKS = ['Check its construction', 'Is its drilling and hardware right?', 'Are its sizes and steps sensible?'];
const TONE: Record<Finding['severity'], 'error' | 'warn' | 'plain' | 'live'> = { 'stops it': 'error', fix: 'warn', note: 'plain', good: 'live' };
const axisWord = (a: string) => a.replace('_mm', '');

export function ModuleAgent({ sku, code, setting, canvas }: { sku: string; code: string; setting: Record<string, string | undefined>; canvas: { current: CanvasApi | null } }) {
  const { can } = useMe();
  const say = useToast();
  const [log, setLog] = useState<Said[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [seen, setSeen] = useState(false);
  const [made, setMade] = useState<Record<string, string>>({});
  if (!can('agents.run')) return null;
  const send = async (text: string, look = false) => {
    text = text.trim();
    if (!text || busy) return;
    const history = log.filter((x) => !x.error).map((x) => ({ who: x.who, text: x.text }));
    setLog((l) => [...l, { who: 'person', text }]); setMsg(''); setBusy(true);
    try {
      // the pictures go with the first question, and whenever it is asked to look again
      const pictures = !seen || look ? (await canvas.current?.snap(SHOTS)) ?? [] : [];
      const t = await ask<Turn>(`/items/${encodeURIComponent(sku)}/agent`, { message: text, history, setting: Object.fromEntries(Object.entries(setting).filter(([, v]) => v != null)), pictures });
      if (pictures.length) setSeen(true);
      setLog((l) => [...l, { who: 'claude', text: t.reply, turn: t }]);
    } catch (e) { setLog((l) => [...l, { who: 'claude', text: (e as Error).message, error: true }]); } finally { setBusy(false); }
  };
  const make = async (c: Card, key: string) => {
    try {
      const r = c.kind === 'steps'
        ? await ask<{ set?: number; title?: string }>(`/items/${encodeURIComponent(sku)}/steps`, { axis: c.steps!.axis, step: c.steps!.step, scope: c.steps!.scope, reason: `${c.why} (the module agent's card, made by the person)` })
        : await ask<{ proposal?: number }>(`/items/${encodeURIComponent(sku)}/edit`, { edit: c.edit, reason: `${c.why} (the module agent's card, made by the person)` });
      const said = 'set' in r && r.set ? `change set #${r.set}` : 'proposal' in r && r.proposal ? `proposal #${r.proposal}` : 'a proposal';
      setMade((m) => ({ ...m, [key]: `${said}: it waits for its check and an approver` }));
      say(`${c.title}: ${said} made, waiting on Approvals`);
    } catch (e) { setMade((m) => ({ ...m, [key]: `not made: ${(e as Error).message}` })); }
  };
  const spent = log.reduce((n, x) => n + (x.turn?.cost_usd ?? 0), 0);
  return (
    <section className="assist module-agent" data-testid="module-agent">
      <div className="assist-head">
        <span className="assist-icon"><Icon name="agents" size={18} stroke={2} /></span>
        <div><b>The module agent</b><div className="small muted">Checks {code} against HomeLane's construction rules from the canvas and its numbers. Proposes changes; you make them.</div></div>
        <span className="grow" />
        {seen && <button className="ghost sm" disabled={busy} onClick={() => void send('Look at it again as it is now', true)} title="New pictures from the canvas, at the setting on screen">Look again</button>}
      </div>
      {log.length > 0 && (
        <div className="assist-log module-log">
          {log.map((x, i) => (
            <div key={i} className={`assist-line ${x.who} ${x.error ? 'error' : ''}`}>
              <span>{x.text}</span>
              {x.turn && x.turn.findings.length > 0 && (
                <ul className="agent-findings">{[...x.turn.findings].sort((a, b) => ['stops it', 'fix', 'note', 'good'].indexOf(a.severity) - ['stops it', 'fix', 'note', 'good'].indexOf(b.severity)).map((f, j) => (
                  <li key={j}><Chip tone={TONE[f.severity]}>{f.severity}</Chip> <span className="small muted">{f.about}</span> {f.what}{f.seen_in ? <span className="small muted"> ({f.seen_in})</span> : null}</li>
                ))}</ul>
              )}
              {x.turn && x.turn.questions.length > 0 && <div className="small"><b>For a person to check:</b> {x.turn.questions.join(' ')}</div>}
              {x.turn?.cards.map((c, j) => {
                const key = `${i}-${j}`;
                return (
                  <div key={key} className="agent-card" data-testid="agent-card">
                    <div><b>{c.title}</b> <Chip tone="info">{c.kind === 'steps' ? `${axisWord(c.steps!.axis)} in ${c.steps!.step} mm steps${c.steps!.scope === 'category' ? ', its whole category' : ''}` : 'an edit of the item'}</Chip></div>
                    <div className="small">{c.why}{c.steps?.moves ? ` Moves ${c.steps.moves} item${c.steps.moves === 1 ? '' : 's'}.` : ''}</div>
                    {c.preview ? <ul className="small agent-changes">{c.preview.changes.map((x) => <li key={x}>{x}</li>)}{c.preview.price_before !== c.preview.price_after && <li>Price {inr(c.preview.price_before)} to <b>{inr(c.preview.price_after)}</b></li>}</ul>
                      : c.edit && <code className="small agent-edit">{JSON.stringify(c.edit)}</code>}
                    {made[key] ? <div className="small strong">{made[key]}</div>
                      : can('items.draft') ? <button className="secondary sm" onClick={() => void make(c, key)} data-testid="agent-make"><Icon name="checkin" size={14} />Propose it</button>
                      : <div className="small muted">Your role doesn't change items: pass it to someone who does.</div>}
                  </div>
                );
              })}
              {x.turn && <span className="small muted">${x.turn.cost_usd.toFixed(2)}</span>}
            </div>
          ))}
          {busy && <div className="assist-line claude"><span className="chat-typing"><i /><i /><i /></span></div>}
        </div>
      )}
      <form className="assist-ask" onSubmit={(e) => { e.preventDefault(); void send(msg); }}>
        <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={log.length ? 'Ask about it, or ask for a change' : 'Ask about this module'} disabled={busy} data-testid="agent-input" />
        <button type="submit" disabled={busy || !msg.trim()} data-testid="agent-send"><Icon name="send" size={15} stroke={2} />{busy ? 'Looking' : 'Ask'}</button>
      </form>
      {!log.length && <div className="row gap wrap">{ASKS.map((x) => <button key={x} className="tab" disabled={busy} onClick={() => void send(x)} data-testid="agent-quick">{x}</button>)}</div>}
      {spent > 0 && <div className="small muted">This conversation: ${spent.toFixed(2)} of V2's Claude spend.</div>}
    </section>
  );
}
