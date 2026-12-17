// Create (PD, 7 Nov 2026; one flow since 8 Nov: "It should be a unified function whether you use AI or the form ...
// if you're putting it to the AI, you're actually also asking it to follow the exact same process"). One form makes a
// new module: built like a live module, fronts from another of the same kind, its code, name, sizes, shade, handle and
// why. A person fills it, or describes what they need and Claude fills the same form from V2's stored modules (finding
// first whether a live module already makes it), checks it with the form's own Check, and says why it chose each value;
// the person reviews it and drafts it. Claude never drafts. An item (SKU) has its form beside it.
import { useState } from 'react';
import { ask, get, type CreateData, type CreateTurn } from '../api';
import { Icon } from '../icons';
import { ErrorLine, inr, Loading, PageHead, useData } from '../ui';
import { hashOf, type Pick } from './Configurator';
import { ItemForm, ModuleForm, type Fill } from './New';

interface Row { sku_id: string; code: string; name: string; category: string; kind: string | null; price: number | null; closed?: unknown }
type Said = { who: 'person' | 'claude'; text: string; turn?: CreateTurn; error?: boolean };
const EXAMPLES = ['A 2-drawer base unit 800 wide, with pot-and-pan drawers', 'A wall unit with glass shutters, 900 wide', 'A tall pantry unit 600 wide with a drawer at the bottom'];

/** Describe it, and Claude fills the form below; or says which live module already makes it. */
function Describe({ onFill }: { onFill: (f: Fill) => void }) {
  const { data } = useData(() => get<CreateData>('/create'), []);
  const [msg, setMsg] = useState('');
  const [log, setLog] = useState<Said[]>([]);
  const [busy, setBusy] = useState(false);
  const send = async (text: string) => {
    text = text.trim();
    if (!text || busy) return;
    const history = log.filter((x) => !x.error).map((x) => ({ who: x.who, text: x.text }));
    setLog((l) => [...l, { who: 'person', text }]); setMsg(''); setBusy(true);
    try {
      const t = await ask<CreateTurn>('/create/chat', { message: text, history });
      setLog((l) => [...l, { who: 'claude', text: t.reply, turn: t }]);
      if (t.form) onFill({ n: Date.now(), form: t.form, why: t.why ?? {} });
    } catch (e) { setLog((l) => [...l, { who: 'claude', text: (e as Error).message, error: true }]); } finally { setBusy(false); }
  };
  if (data && !data.may) return <div className="assist off small muted"><Icon name="sparkle" size={14} /> Your role doesn't ask Claude (it needs "Start an agent"): fill the form yourself.</div>;
  if (data && !data.ready) return <div className="assist off small muted"><Icon name="sparkle" size={14} /> Claude can fill this form once V2's key is on this Mac. Fill it yourself meanwhile.</div>;
  return (
    <section className="assist" data-testid="create-describe">
      <div className="assist-head">
        <span className="assist-icon"><Icon name="sparkle" size={18} stroke={2} /></span>
        <div><b>Describe it, and Claude fills the form</b><div className="small muted">From V2's own modules. If one already makes it, Claude says which.</div></div>
      </div>
      {log.length > 0 && (
        <div className="assist-log">
          {log.map((x, i) => (
            <div key={i} className={`assist-line ${x.who} ${x.error ? 'error' : ''}`}>
              <span>{x.text}</span>
              {x.turn?.card?.kind === 'live' && x.turn.card.sku_id && (() => {
                const c = x.turn!.card!, st: Pick = { params: Object.fromEntries(Object.entries(c.setting ?? {}).map(([k, v]) => [k, String(v)])), picks: c.picks ?? {}, ...(c.drawer != null ? { drawer: String(c.drawer) } : {}), ...(c.product != null ? { product: String(c.product) } : {}) };
                return <span className="assist-live"><b className="mono">{c.code}</b> already makes it{c.price != null ? `, ${inr(c.price)}` : ''}. <a className="button sm" href={hashOf(c.sku_id!, st, 'configure')}>Open in the Configurator</a></span>;
              })()}
              {x.turn?.form && <span className="assist-filled"><Icon name="down" size={14} stroke={2} /> The form below is filled: review it, Check it and Draft it.</span>}
            </div>
          ))}
          {busy && <div className="assist-line claude"><span className="chat-typing"><i /><i /><i /></span></div>}
        </div>
      )}
      <form className="assist-ask" onSubmit={(e) => { e.preventDefault(); void send(msg); }}>
        <input value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={log.length ? 'Change something: "make it 900 wide", "glass shutters"' : 'A 2-drawer base unit 800 wide, with pot-and-pan drawers'} disabled={busy} data-testid="create-input" />
        <button type="submit" disabled={busy || !msg.trim()} data-testid="create-send"><Icon name="sparkle" size={15} stroke={2} />{busy ? 'Filling' : 'Fill the form'}</button>
      </form>
      {!log.length && <div className="row gap wrap">{EXAMPLES.map((x) => <button key={x} className="tab" disabled={busy} onClick={() => void send(x)}>{x}</button>)}</div>}
    </section>
  );
}

export default function Create({ tab }: { tab?: string }) {
  const { data, error } = useData(() => get<{ rows: Row[] }>('/items'), []);
  const [fill, setFill] = useState<Fill | null>(null);
  const t = tab === 'item' ? 'item' : 'module';
  return (
    <>
      <PageHead title="Create" line="A new module or item. Fill the form yourself, or describe it and Claude fills the same form." />
      <div className="filters">
        <span className="seg">
          <a className={`tab ${t === 'module' ? 'on' : ''}`} href="#/create/module" data-testid="new-tab-module"><Icon name="items" size={15} /> Module</a>
          <a className={`tab ${t === 'item' ? 'on' : ''}`} href="#/create/item" data-testid="new-tab-item"><Icon name="catalogue" size={15} /> Item (SKU)</a>
        </span>
        <span className="small muted">{t === 'module' ? "Made from Nucleus's dump: one module's carcass with another's fronts." : 'A fixed or bought item, made like one of its kind.'}</span>
      </div>
      <ErrorLine error={error} />
      {t === 'module' && <Describe onFill={setFill} />}
      {!data ? <Loading what="Reading the live items" /> : t === 'module' ? <ModuleForm rows={data.rows} fill={fill} /> : <ItemForm rows={data.rows} />}
    </>
  );
}
