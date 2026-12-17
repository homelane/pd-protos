// Offers: the finishes each kind of item offers, by rule (PD, 5 Nov 2026: "each one configurable ... configuration
// that's kept ... bulk edit as and when required ... applies universally ... also via conversation"). A rule reaches
// every item it matches, now and later, on top of each item's own list. Rules change in New, many at once, and go live
// when New is published; each change is undone from Activity. Beside them, a conversation that proposes changes as a card
// the person puts in New with one press.
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { ask, get, post, type ChatTurn, type OfferChange, type OfferPreview, type OfferRule, type OffersData } from '../api';
import { brief, Chip, Empty, ErrorLine, Field, Loading, PageHead, Panel, Stat, useAct, useData, useMe, VersionTag } from '../ui';

type Row = OffersData['rules'][number];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'rule';
const reachText = (w: OfferRule['where']) => {
  const xs = [w.categories?.length ? w.categories.join(', ') : 'every category', w.slots?.length ? w.slots.join(', ') : 'every slot'];
  if (w.substrates?.length) xs.push(`on ${w.substrates.join(', ')}`);
  if (w.items?.length) xs.push(`only ${w.items.join(', ')}`);
  if (w.except?.length) xs.push(`not ${w.except.join(', ')}`);
  return xs.join(' · ');
};
const strip = (r: Row): OfferRule => { const { id: _i, reach: _r, latest: _l, ...x } = r; return x; };

/** Many-of chips: tick the names a rule uses. */
function Pick({ all, chosen, onChange, max = 40 }: { all: { key: string; n?: number; title?: string }[]; chosen: string[]; onChange: (x: string[]) => void; max?: number }) {
  return (
    <div className="row gap wrap">
      {all.slice(0, max).map((x) => (
        <button type="button" key={x.key} title={x.title} className={`tab ${chosen.includes(x.key) ? 'on' : ''}`} onClick={() => onChange(chosen.includes(x.key) ? chosen.filter((k) => k !== x.key) : [...chosen, x.key])}>
          {x.key}{x.n != null && <small>{x.n}</small>}
        </button>
      ))}
    </div>
  );
}

/** What a set of changes does, before it is put in New: items that gain or lose a finish, and any it can't be priced in. */
function PreviewView({ p }: { p: OfferPreview }) {
  return (
    <div className="preview">
      <div className="row gap wrap">
        <Chip tone={p.items ? 'new' : 'plain'}>{p.items} item{p.items === 1 ? '' : 's'} change</Chip>
        {p.added > 0 && <Chip tone="live">{p.added} finishes added</Chip>}
        {p.withheld > 0 && <Chip tone="warn">{p.withheld} taken away</Chip>}
        {p.unpriced.some((u) => u.tier !== 'good') ? <Chip tone="error">{p.unpriced.filter((u) => u.tier !== 'good').length} can't be priced: the check will stop it</Chip> : null}{p.unpriced.some((u) => u.tier === 'good') ? <Chip tone="warn">{p.unpriced.filter((u) => u.tier === 'good').length} can't be priced: a warning only</Chip> : null}
      </div>
      {p.unpriced.length > 0 && <ul className="stops">{p.unpriced.slice(0, 6).map((u, i) => <li key={i}><b className="mono">{u.code}</b> {u.slot} in {u.finish}: {u.why}</li>)}</ul>}
      {p.changed.length > 0 && (
        <details><summary className="small">Which items</summary>
          <table className="grid small"><tbody>{p.changed.slice(0, 60).map((c, i) => <tr key={i}><td className="mono">{c.code}</td><td>{c.slot}</td><td className="down">{c.added.map((f) => `+${f}`).join(' ')}</td><td className="up">{c.withheld.map((f) => `-${f}`).join(' ')}</td></tr>)}</tbody></table>
          {p.changed.length > 60 && <p className="muted small">and {p.changed.length - 60} more</p>}
        </details>
      )}
    </div>
  );
}

/** A set of changes on its way into New: previewed first, then put in with one press. */
function Staged({ title, changes, onDone, evidence }: { title: ReactNode; changes: OfferChange[]; onDone: () => void; evidence?: string }) {
  const { act, busy } = useAct();
  const { data: p, error } = useData(() => ask<OfferPreview>('/offers/preview', { changes }), [JSON.stringify(changes)]);
  return (
    <div className="staged" data-testid="staged">
      <div className="row gap wrap"><b>{title}</b><span className="grow" />
        <button className="primary sm" disabled={busy || !p} onClick={() => act(() => post<{ version: string; changed: string[] }>('/offers', { changes, reason: typeof title === 'string' ? title : 'changed on Offers', evidence }), (r) => `${r.changed.length} rule${r.changed.length === 1 ? '' : 's'} in ${r.version}: check and publish it on Versions`).then((r) => r && onDone())} data-testid="offers-put">Put in New</button>
        <button className="ghost sm" onClick={onDone}>Not now</button>
      </div>
      <ErrorLine error={error} />
      {p ? <PreviewView p={p} /> : !error && <span className="muted small">Working out what it does over every item</span>}
    </div>
  );
}

/** One rule, added or changed. */
function RulePanel({ row, d, onClose }: { row: Row | null; d: OffersData; onClose: () => void }) {
  const [r, setR] = useState<OfferRule>(row ? strip(row) : { name: '', on: true, action: 'offer', finishes: [], where: {} });
  const [id, setId] = useState(row?.id ?? '');
  const [staged, setStaged] = useState<OfferChange[] | null>(null);
  const set = (x: Partial<OfferRule>) => { setR({ ...r, ...x }); setStaged(null); };
  const where = (k: keyof OfferRule['where'], v: string[]) => set({ where: { ...r.where, [k]: v.length ? v : undefined } });
  const codes = (s: string) => s.split(/[\s,]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
  const substrates = [...new Set(d.known.slots.flatMap((s) => s.substrates))];
  const rid = row?.id ?? (id || slug(r.name));
  return (
    <Panel wide title={row ? row.name : 'A new rule'} sub={row && <><span className="mono">{row.id}</span>{row.reach && <span className="muted">reaches {row.reach.items} items</span>}</>} onClose={onClose}>
      <div className="formgrid">
        <Field label="Name" hint="what it does, in plain words"><input value={r.name} onChange={(e) => set({ name: e.target.value })} placeholder="Kitchen shutters offer veneer" data-testid="rule-name" /></Field>
        {!row && <Field label="Id" hint="kept with the rule; from the name if left empty"><input value={id} onChange={(e) => setId(slug(e.target.value))} placeholder={slug(r.name || 'rule')} /></Field>}
        <Field label="Tier" hint="must-have stops a publish if a finish it adds cannot be priced; good-to-have only warns">
          <span className="row gap">
            <button type="button" className={`tab ${r.tier !== 'good' ? 'on' : ''}`} onClick={() => set({ tier: undefined })} data-testid="rule-tier-must">Must-have</button>
            <button type="button" className={`tab ${r.tier === 'good' ? 'on' : ''}`} onClick={() => set({ tier: 'good' })} data-testid="rule-tier-good">Good-to-have</button>
          </span>
        </Field>
        <div className="row gap wrap">
          <button type="button" className={`tab ${r.action === 'offer' ? 'on' : ''}`} onClick={() => set({ action: 'offer' })}>Offers</button>
          <button type="button" className={`tab ${r.action === 'withhold' ? 'on' : ''}`} onClick={() => set({ action: 'withhold' })}>Withholds</button>
          <span className="grow" />
          <label className="row gap small"><input type="checkbox" checked={r.on} onChange={(e) => set({ on: e.target.checked })} /> On</label>
        </div>
        <Field label="Finishes"><Pick all={d.known.finishes.map((f) => ({ key: f.code, n: f.shades, title: f.name }))} chosen={r.finishes} onChange={(v) => set({ finishes: v })} /></Field>
        <Field label="Only these shades" hint="shade codes; empty is every shade of those finishes"><input value={(r.shades ?? []).join(', ')} onChange={(e) => set({ shades: e.target.value.split(/[\s,]+/).filter(Boolean) })} /></Field>
        <Field label="Categories" hint={r.where.categories?.length ? '' : 'every category'}><Pick all={d.known.categories.map((c) => ({ key: c.key, n: c.items }))} chosen={r.where.categories ?? []} onChange={(v) => where('categories', v)} /></Field>
        <Field label="Slots" hint={r.where.slots?.length ? '' : 'every slot'}><Pick all={d.known.slots.map((s) => ({ key: s.key, n: s.items, title: s.labels.join(' / ') }))} chosen={r.where.slots ?? []} onChange={(v) => where('slots', v)} /></Field>
        {substrates.length > 0 && <Field label="On the board" hint={r.where.substrates?.length ? '' : 'any board'}><Pick all={substrates.map((s) => ({ key: s }))} chosen={r.where.substrates ?? []} onChange={(v) => where('substrates', v)} /></Field>}
        <div className="row gap wrap">
          <Field label="Only these items" hint="codes"><input value={(r.where.items ?? []).join(', ')} onChange={(e) => where('items', codes(e.target.value))} /></Field>
          <Field label="Never these items" hint="codes"><input value={(r.where.except ?? []).join(', ')} onChange={(e) => where('except', codes(e.target.value))} /></Field>
        </div>
        <Field label="Note"><input value={r.note ?? ''} onChange={(e) => set({ note: e.target.value || undefined })} placeholder="who decided, from what" /></Field>
        {!staged ? (
          <div className="row gap">
            <button className="secondary" disabled={!r.name.trim() || !r.finishes.length} onClick={() => setStaged([{ id: rid, rule: r }])} data-testid="rule-preview">See what it does</button>
            {row && <button className="ghost" onClick={() => setStaged([{ id: row.id, rule: null }])}>Take it out</button>}
          </div>
        ) : <Staged title={staged[0].rule ? `${row ? 'Changed' : 'New'}: ${r.name}` : `Taken out: ${row?.name}`} changes={staged} onDone={onClose} />}
      </div>
    </Panel>
  );
}

/** What a proposal does, as the reason its changes keep in Activity: the rules by name, then the counts (Claude's reply
 *  is talk, and stays in the conversation). */
const proposalReason = (p: NonNullable<ChatTurn['proposal']>) => {
  const did = [p.preview.withheld && `${p.preview.withheld} finish${p.preview.withheld === 1 ? '' : 'es'} taken away`, p.preview.added && `${p.preview.added} added`].filter(Boolean).join(', ');
  return `${p.changes.map((c) => c.rule ? c.rule.name : `${c.id} taken out`).join('; ')}: ${p.preview.items} item${p.preview.items === 1 ? '' : 's'} change${did ? `, ${did}` : ''}`.slice(0, 200);
};

/** The conversation: say what to offer, get a card to put in New. */
function Conversation({ ready }: { ready: boolean }) {
  const [log, setLog] = useState<{ who: 'person' | 'claude'; text: string; turn?: ChatTurn; error?: boolean }[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [used, setUsed] = useState<Record<number, string>>({});
  const end = useRef<HTMLDivElement>(null);
  const send = async () => {
    const text = msg.trim();
    if (!text) return;
    const history = log.filter((x) => !x.error).map((x) => ({ who: x.who, text: x.turn?.proposal ? `${x.text}\n(proposed: ${JSON.stringify(x.turn.proposal.changes)})` : x.text }));
    setLog((l) => [...l, { who: 'person', text }]); setMsg(''); setBusy(true);
    try { const t = await ask<ChatTurn>('/offers/chat', { message: text, history }); setLog((l) => [...l, { who: 'claude', text: t.reply, turn: t }]); }
    catch (e) { setLog((l) => [...l, { who: 'claude', text: (e as Error).message, error: true }]); }
    finally { setBusy(false); setTimeout(() => end.current?.scrollIntoView({ block: 'end' }), 50); }
  };
  const asked = (i: number) => [...log.slice(0, i)].reverse().find((x) => x.who === 'person')?.text;
  return (
    <aside className="chat" data-testid="offers-chat">
      <h3>Say what to offer</h3>
      <p className="small muted">"Offer veneer on every kitchen shutter", "no glass in the lofts", "which wardrobes don't offer acrylic?" Claude reads the rules, works out what the change does and proposes it; nothing changes until you put it in New.</p>
      {!ready && <div className="notice">The conversation runs on Claude, and V2's key is not on this Mac yet.</div>}
      <div className="chat-log">
        {log.map((x, i) => (
          <div key={i} className={`msg ${x.who} ${x.error ? 'error' : ''}`}>
            <div>{x.text}</div>
            {x.turn?.proposal && (
              <div className="card-proposal">
                <div className="row gap wrap small">
                  <Chip tone="new">{x.turn.proposal.preview.items} items change</Chip>
                  {x.turn.proposal.preview.added > 0 && <Chip tone="live">+{x.turn.proposal.preview.added}</Chip>}
                  {x.turn.proposal.preview.withheld > 0 && <Chip tone="warn">-{x.turn.proposal.preview.withheld}</Chip>}
                  {x.turn.proposal.preview.unpriced > 0 && <Chip tone="error">{x.turn.proposal.preview.unpriced} can't be priced</Chip>}
                </div>
                <ul className="small">{x.turn.proposal.changes.map((c) => <li key={c.id}><span className="mono">{c.id}</span>: {c.rule ? `${c.rule.name}, ${brief(c.rule)}` : 'taken out'}</li>)}</ul>
                {used[i] ? <span className="small muted">{used[i]}</span> : (
                  <span className="row gap">
                    <button className="primary sm" disabled={busy} onClick={async () => {
                      try { const r = await post<{ version: string }>('/offers', { changes: x.turn!.proposal!.changes, reason: proposalReason(x.turn!.proposal!), evidence: `said on Offers: ${asked(i) ?? ''}`.slice(0, 500) }); setUsed({ ...used, [i]: `In ${r.version}: check and publish it on Versions` }); }
                      catch (e) { setUsed({ ...used, [i]: (e as Error).message }); }
                    }} data-testid="chat-put">Put in New</button>
                    <button className="ghost sm" onClick={() => setUsed({ ...used, [i]: 'Not used' })}>Not this</button>
                  </span>
                )}
              </div>
            )}
            {x.turn && <div className="small muted">run #{x.turn.run}, ${x.turn.cost_usd.toFixed(3)}</div>}
          </div>
        ))}
        {busy && <div className="msg claude muted">Reading the rules and working it out</div>}
        <div ref={end} />
      </div>
      <form className="row gap" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input className="grow" value={msg} onChange={(e) => setMsg(e.target.value)} placeholder={ready ? 'What should be offered, or withheld?' : 'Waits for V2\'s key'} disabled={!ready || busy} data-testid="chat-input" />
        <button type="submit" disabled={!ready || busy || !msg.trim()}>Send</button>
      </form>
    </aside>
  );
}

export default function Offers({ embedded = false }: { embedded?: boolean } = {}) {
  const { data: d, error } = useData(() => get<OffersData>('/offers'), []);
  const { can } = useMe();
  const editable = can('prices.edit');
  const [chosen, setChosen] = useState<string[]>([]);
  const [open, setOpen] = useState<Row | 'new' | null>(null);
  const [staged, setStaged] = useState<{ title: string; changes: OfferChange[] } | null>(null);
  const [bulkFinish, setBulkFinish] = useState('');
  const [suggest, setSuggest] = useState(false);
  const sug = useData(() => (suggest ? get<{ id: string; rule: OfferRule; why: string; held: boolean; reach?: { items: number; added: number } }[]>('/offers/suggest') : Promise.resolve(null)), [suggest]);
  const [pickSug, setPickSug] = useState<string[]>([]);
  const rows = d?.rules ?? [];
  const sel = useMemo(() => rows.filter((r) => chosen.includes(r.id)), [rows, chosen]);
  if (!d) return <>{!embedded && <PageHead title="Finish rules" />}<ErrorLine error={error} /></>;
  const isNew = d.version.state === 'new';
  const bulk = (title: string, f: (r: OfferRule) => OfferRule | null) => setStaged({ title, changes: sel.map((r) => ({ id: r.id, rule: f(strip(r)) })) });
  const on = rows.filter((r) => r.on);
  return (
    <>
      {!embedded && <PageHead title="Finish rules" line="Which finishes each kind of item offers, by rule." />}
      <p className="muted small">A rule reaches every item it matches, now and later, on top of each item's own list. A <b>must-have</b> rule stops a publish if a finish it adds cannot be priced; a <b>good-to-have</b> rule only warns. Rules change in New and go live when New is published; each change is undone from Activity.</p>
      <div className="row gap wrap meta">
        <VersionTag id={d.version.id} state={d.version.state} />
        {isNew && d.against_latest && <Chip tone={d.against_latest.items ? 'new' : 'plain'}>{d.against_latest.items} items offer differently from Latest</Chip>}
        {!isNew && editable && <span className="muted small">A change opens New from Latest.</span>}
      </div>
      <div className="offers-split">
        <div className="offers-main">
          <div className="stats">
            <Stat label="Rules" value={rows.length} sub={`${on.length} on`} />
            <Stat label="Finishes added" value={on.reduce((n, r) => n + (r.reach?.added ?? 0), 0)} sub="beyond items' own lists" />
            <Stat label="Taken away" value={on.reduce((n, r) => n + (r.reach?.withheld ?? 0), 0)} sub="by withhold rules" />
            <Stat label="Items offering differently" value={d.against_latest?.items ?? 0} sub={isNew ? 'in New, from Latest' : 'nothing in New'} />
          </div>
          {editable && (
            <div className="row gap wrap">
              <button onClick={() => setOpen('new')} data-testid="rule-add">A new rule</button>
              <button className="secondary" onClick={() => { setSuggest(!suggest); setPickSug([]); }} data-testid="rule-suggest">{suggest ? 'Hide suggestions' : 'Suggest from today\'s catalogue'}</button>
            </div>
          )}
          {suggest && (
            <section className="block">
              <h3>Drafted from what items list today</h3>
              {sug.error && <ErrorLine error={sug.error} />}
              {!sug.data ? !sug.error && <Loading what="Reading every item" /> : !sug.data.length ? <Empty>Nothing common enough to draft.</Empty> : (
                <>
                  <table className="grid small"><tbody>{sug.data.map((x) => (
                    <tr key={x.id}><td><input type="checkbox" disabled={x.held} checked={pickSug.includes(x.id)} onChange={() => setPickSug(pickSug.includes(x.id) ? pickSug.filter((k) => k !== x.id) : [...pickSug, x.id])} aria-label={x.rule.name} /></td>
                      <td><b>{x.rule.name}</b><div className="muted">{x.why}</div></td><td className="nowrap">{x.reach ? `${x.reach.items} items, +${x.reach.added}` : ''}</td><td>{x.held && <Chip>held</Chip>}</td></tr>
                  ))}</tbody></table>
                  <button className="secondary sm" disabled={!pickSug.length} onClick={() => setStaged({ title: `${pickSug.length} rule${pickSug.length === 1 ? '' : 's'} drafted from today's catalogue`, changes: sug.data!.filter((x) => pickSug.includes(x.id)).map((x) => ({ id: x.id, rule: x.rule })) })}>Stage the chosen</button>
                </>
              )}
            </section>
          )}
          {staged && <Staged title={staged.title} changes={staged.changes} onDone={() => { setStaged(null); setChosen([]); }} />}
          {editable && sel.length > 0 && !staged && (
            <div className="bulkbar" data-testid="bulkbar">
              <b>{sel.length} chosen</b>
              <button className="secondary sm" onClick={() => bulk(`${sel.length} rules switched on`, (r) => ({ ...r, on: true }))}>Switch on</button>
              <button className="secondary sm" onClick={() => bulk(`${sel.length} rules switched off`, (r) => ({ ...r, on: false }))}>Switch off</button>
              <select className="sm" value={bulkFinish} onChange={(e) => setBulkFinish(e.target.value)} aria-label="A finish"><option value="">a finish</option>{d.known.finishes.map((f) => <option key={f.code} value={f.code}>{f.code}</option>)}</select>
              <button className="secondary sm" disabled={!bulkFinish} onClick={() => bulk(`${bulkFinish} added to ${sel.length} rules`, (r) => ({ ...r, finishes: [...new Set([...r.finishes, bulkFinish])] }))}>Add it</button>
              <button className="secondary sm" disabled={!bulkFinish} onClick={() => bulk(`${bulkFinish} taken off ${sel.length} rules`, (r) => (r.finishes.filter((f) => f !== bulkFinish).length ? { ...r, finishes: r.finishes.filter((f) => f !== bulkFinish) } : null))}>Take it off</button>
              <button className="ghost sm" onClick={() => bulk(`${sel.length} rules taken out`, () => null)}>Take out</button>
              <button className="ghost sm" onClick={() => setChosen([])}>Clear</button>
            </div>
          )}
          {!rows.length ? <Empty>No rules yet: each item offers only its own list. {editable ? 'Add one, draft them from today\'s catalogue, or say what to offer.' : ''}</Empty> : (
            <div className="tablewrap">
              <table className="grid" data-testid="offer-rules">
                <thead><tr>{editable && <th><input type="checkbox" checked={chosen.length === rows.length} onChange={(e) => setChosen(e.target.checked ? rows.map((r) => r.id) : [])} aria-label="Choose every rule" /></th>}<th>Rule</th><th>Tier</th><th>Finishes</th><th>Reaches</th><th className="num">Items</th><th /></tr></thead>
                <tbody>{rows.map((r) => {
                  const moved = isNew && JSON.stringify(strip(r)) !== JSON.stringify(r.latest);
                  return (
                    <tr key={r.id} className={`${moved ? 'moved' : ''} ${r.on ? '' : 'undone'}`} data-rule={r.id}>
                      {editable && <td><input type="checkbox" checked={chosen.includes(r.id)} onChange={() => setChosen(chosen.includes(r.id) ? chosen.filter((k) => k !== r.id) : [...chosen, r.id])} aria-label={`Choose ${r.name}`} /></td>}
                      <td><b>{r.name}</b> <Chip tone={r.action === 'offer' ? 'live' : 'warn'}>{r.action === 'offer' ? 'offers' : 'withholds'}</Chip>{!r.on && <Chip>off</Chip>}{moved && <Chip tone="new">{r.latest ? 'changed in New' : 'new in New'}</Chip>}
                        <div className="small muted mono">{r.id}{r.note ? ` · ${r.note}` : ''}</div></td>
                      <td>{r.tier === 'good' ? 'Good-to-have' : 'Must-have'}</td>
                      <td>{r.finishes.map((f) => <span key={f} className="chip plain">{f}</span>)}{r.shades?.length ? <div className="small muted">{r.shades.length} shades only</div> : null}</td>
                      <td className="small">{reachText(r.where)}</td>
                      <td className="num">{r.reach?.items ?? 0}<div className="small muted">{r.reach?.added ? `+${r.reach.added}` : ''}{r.reach?.withheld ? ` -${r.reach.withheld}` : ''}</div></td>
                      <td className="right">{editable ? <button className="secondary sm" onClick={() => setOpen(r)}>Change</button> : null}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
          {d.removed.length > 0 && <p className="small muted">Taken out in New: {d.removed.map((r) => r.name).join(', ')}.</p>}
        </div>
        {editable && can('agents.run') && <Conversation ready={d.chat.ready} />}
      </div>
      {open && <RulePanel row={open === 'new' ? null : open} d={d} onClose={() => setOpen(null)} />}
    </>
  );
}
