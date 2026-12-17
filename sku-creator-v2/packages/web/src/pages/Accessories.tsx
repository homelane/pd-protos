// Accessories (PD, 8 Nov 2026: "I can't see how we can see accessories, add them or remove them in bulk directly, by
// brand or using the ChatBot"). Every part in the modules' kits, every drawer system they offer and every hinge or runner
// line, with its make and how many live items have it; picked by make, kind or name; and changed in bulk: removed from
// every item that has it, replaced by another of its kind, or added to a category's items. A change is a bulk change set,
// shown before it is made: each item checked, no worse, and an approver passes it on Approvals. Ask V2 does the same.
import { useMemo, useState } from 'react';
import { ask, get, post } from '../api';
import { Chip, Empty, ErrorLine, Loading, PageHead, Panel, Stat, useData, useMe, useToast } from '../ui';

interface Acc { key: string; kind: 'part' | 'drawer' | 'fitting'; name: string; make: string | null; category: string | null; items: number; in: { category: string; items: number }[]; priced: boolean }
interface List { rows: Acc[]; makes: { make: string; accessories: number }[] }
interface Plan { title: string; items: { code: string; changes: string[]; price_before: number | null; price_after: number | null }[]; skipped: { code: string; why: string }[] }
interface Edit { remove?: string[]; add?: { key: string; qty?: number }[]; replace?: { from: string; to: string }[] }
const KINDS: [string, string][] = [['', 'All'], ['part', 'Kit parts'], ['drawer', 'Drawer systems'], ['fitting', 'Hinges and runners']];
const KIND_WORD: Record<Acc['kind'], string> = { part: 'kit part', drawer: 'drawer system', fitting: 'hinge or runner line' };
const n = (x: number) => x.toLocaleString('en-IN');

/** A bulk change, shown before it is made: the items it reaches, what changes on each, and what it passes over. */
function Change({ edit, where, onDone }: { edit: Edit; where: { has?: string | string[]; category?: string }; onDone: () => void }) {
  const spec = { skus: [], edit: { accessories: edit }, where };
  const { data: plan, error } = useData(() => ask<Plan>('/sets/preview', { kind: 'bulk', spec }), [JSON.stringify(spec)]);
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const say = useToast();
  const make = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await post<{ set: number; items: number }>('/sets', { kind: 'bulk', spec, reason: why.trim() || plan?.title, evidence: 'the Accessories screen' });
      say(`Change set #${r.set} made, ${n(r.items)} items: check it and send it for approval on Approvals`);
      onDone();
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  return (
    <div className="acc-change" data-testid="acc-change">
      <ErrorLine error={error ?? err} />
      {!plan && !error && <div className="small muted">Working out what it reaches</div>}
      {plan && <>
        <div><b>{plan.title}</b></div>
        <div className="stats">
          <Stat label="Items it changes" value={n(plan.items.length)} />
          <Stat label="Passed over" value={n(plan.skipped.length)} sub={plan.skipped[0] ? plan.skipped[0].why : undefined} />
        </div>
        {plan.items.slice(0, 6).map((x) => <div key={x.code} className="small"><span className="mono">{x.code}</span>: {x.changes.join('; ')}</div>)}
        {plan.items.length > 6 && <div className="small muted">and {n(plan.items.length - 6)} more</div>}
        <div className="row gap wrap">
          <input className="grow" placeholder="Why (goes with the change set)" value={why} onChange={(e) => setWhy(e.target.value)} aria-label="Why" />
          <button onClick={make} disabled={busy || !plan.items.length} data-testid="acc-make">Make the change set</button>
        </div>
        <div className="small muted">Each item is checked against the rules and its price, and goes in only when no worse; an approver passes it.</div>
      </>}
    </div>
  );
}

/** One accessory: the items with it, and what to do with it. */
function Detail({ a, all, cats, onDone }: { a: Acc; all: Acc[]; cats: string[]; onDone: () => void }) {
  const { data } = useData(() => get<{ items: { sku_id: string; code: string; name: string; category: string; qty: number }[] }>('/accessories/items', { key: a.key }), [a.key]);
  const { can } = useMe();
  const [act, setAct] = useState<'replace' | 'remove' | 'add' | null>(null);
  const [to, setTo] = useState<string>('');
  const [make, setMake] = useState(a.make ?? '');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [qty, setQty] = useState('1');
  const like = all.filter((x) => x.kind === a.kind && x.key !== a.key && (!make || x.make === make) && (!q || `${x.name} ${x.key}`.toLowerCase().includes(q.toLowerCase()))).slice(0, 40);
  const makes = [...new Set(all.filter((x) => x.kind === a.kind && x.make).map((x) => x.make!))].sort();
  return (
    <div className="acc-detail">
      <div className="stats">
        <Stat label="Items with it" value={n(a.items)} />
        <Stat label="Make" value={a.make ?? 'not said'} />
        <Stat label="Priced" value={a.priced ? 'yes' : 'no'} tone={a.priced ? 'live' : 'warn'} sub={a.priced ? 'the version in force prices it' : 'no rate: an item with it has no price'} />
      </div>
      <div className="small muted mono">{a.key}</div>
      {a.in.length > 0 && <div className="row gap wrap">{a.in.slice(0, 8).map((c) => <Chip key={c.category}>{c.category} {c.items}</Chip>)}</div>}
      {can('items.draft') && (
        <div className="row gap wrap">
          {a.items > 0 && <button className={`tab ${act === 'replace' ? 'on' : ''}`} onClick={() => setAct('replace')} data-testid="acc-replace">Replace with another</button>}
          {a.items > 0 && <button className={`tab ${act === 'remove' ? 'on' : ''}`} onClick={() => setAct('remove')} data-testid="acc-remove">Remove</button>}
          <button className={`tab ${act === 'add' ? 'on' : ''}`} onClick={() => setAct('add')} data-testid="acc-add">Add to items</button>
        </div>
      )}
      {act === 'replace' && <>
        <div className="row gap wrap">
          <select value={make} onChange={(e) => { setMake(e.target.value); setTo(''); }} aria-label="Make"><option value="">Any make</option>{makes.map((m) => <option key={m} value={m}>{m}</option>)}</select>
          <input className="grow" placeholder={`Find a ${KIND_WORD[a.kind]}`} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="acc-pick">{like.map((x) => (
          <button key={x.key} className={`acc-opt ${to === x.key ? 'on' : ''}`} onClick={() => setTo(x.key)} data-key={x.key}>
            <span>{x.name}</span><small>{x.make ?? ''} · {n(x.items)} items{x.priced ? '' : ' · not priced'}</small>
          </button>
        ))}{!like.length && <span className="small muted">None of its kind{make ? ` by ${make}` : ''}.</span>}</div>
        {to && <Change edit={{ replace: [{ from: a.key, to }] }} where={{ has: a.key, category: cat || undefined }} onDone={onDone} />}
      </>}
      {act === 'remove' && <>
        <div className="row gap wrap"><span className="small">From</span>
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category"><option value="">every item that has it</option>{a.in.map((c) => <option key={c.category} value={c.category}>{c.category} ({c.items})</option>)}</select>
        </div>
        <Change edit={{ remove: [a.key] }} where={{ has: a.key, category: cat || undefined }} onDone={onDone} />
      </>}
      {act === 'add' && <>
        <div className="row gap wrap"><span className="small">To every live item in</span>
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category"><option value="">pick a category</option>{cats.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          {a.kind === 'part' && <><span className="small">how many on each</span><input type="number" className="sm" min={0} value={qty} onChange={(e) => setQty(e.target.value)} aria-label="How many" /></>}
        </div>
        {cat && <Change edit={{ add: [{ key: a.key, qty: Number(qty) || 1 }] }} where={{ category: cat }} onDone={onDone} />}
      </>}
      <h4>Items with it</h4>
      {!data ? <Empty>Finding them</Empty> : !data.items.length ? <div className="small muted">No live item has it yet.</div> : (
        <div className="tablewrap"><table className="grid small"><thead><tr><th>Code</th><th>Name</th><th>Category</th><th className="num">How many</th></tr></thead>
          <tbody>{data.items.slice(0, 100).map((x) => <tr key={x.sku_id} className="click" onClick={() => { location.hash = `#/configure/${encodeURIComponent(x.sku_id)}`; }}><td className="mono">{x.code}</td><td>{x.name}</td><td className="small muted">{x.category}</td><td className="num">{x.qty}</td></tr>)}</tbody></table>
          {data.items.length > 100 && <div className="small muted">The first 100 of {n(data.items.length)}.</div>}</div>
      )}
    </div>
  );
}

export default function Accessories() {
  const { data, error, reload } = useData(() => get<List>('/accessories'), []);
  const { can } = useMe();
  const [kind, setKind] = useState('');
  const [makes, setMakes] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [used, setUsed] = useState(true);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Acc | null>(null);
  const [bulk, setBulk] = useState(false);
  const rows = data?.rows ?? [];
  const shown = rows.filter((r) => (!kind || r.kind === kind) && (!makes.size || (r.make != null && makes.has(r.make))) && (!used || r.items > 0)
    && (!q || `${r.name} ${r.make ?? ''} ${r.key} ${r.category ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  const cats = useMemo(() => [...new Set(rows.flatMap((r) => r.in.map((c) => c.category)))].sort(), [rows]);
  const inUse = rows.filter((r) => r.items > 0);
  const flip = <T,>(s: Set<T>, x: T) => { const m = new Set(s); if (m.has(x)) m.delete(x); else m.add(x); return m; };
  const done = () => { setOpen(null); setBulk(false); setSel(new Set()); reload(); };
  return (
    <>
      <PageHead title="Accessories" line="Every kit part, drawer system and hinge or runner line on the live modules: its make, the items with it, and changes in bulk as a change set, by make or by name. Ask V2 does the same." />
      <ErrorLine error={error} />
      {!data && !error && <Loading what="Reading every live module" />}
      {data && <>
        <div className="stats">
          <Stat label="In use" value={n(inUse.length)} sub={`${n(inUse.filter((r) => r.kind === 'part').length)} kit parts, ${n(inUse.filter((r) => r.kind === 'drawer').length)} drawer systems, ${n(inUse.filter((r) => r.kind === 'fitting').length)} hinge and runner lines`} />
          <Stat label="Makes" value={n(data.makes.length)} />
          <Stat label="In use, not priced" value={n(inUse.filter((r) => !r.priced).length)} tone={inUse.some((r) => !r.priced) ? 'warn' : 'live'} sub="an item with one has no price" />
          <Stat label="Not on any item yet" value={n(rows.length - inUse.length)} sub="to add" />
        </div>
        <div className="filters">
          {KINDS.map(([k, l]) => <button key={k} className={`tab ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)} data-kind={k || 'all'}>{l}</button>)}
          <label className="small"><input type="checkbox" checked={used} onChange={(e) => setUsed(e.target.checked)} /> in use only</label>
          <input className="search" placeholder="Find a name, make or code" value={q} onChange={(e) => setQ(e.target.value)} data-testid="acc-search" />
        </div>
        <div className="filters">{data.makes.map((m) => <button key={m.make} className={`chip-toggle ${makes.size && !makes.has(m.make) ? 'off' : ''}`} onClick={() => setMakes((s) => flip(s, m.make))} data-make={m.make}>{m.make.charAt(0).toUpperCase() + m.make.slice(1)} <small>{m.accessories}</small></button>)}
          {makes.size > 0 && <button className="ghost sm" onClick={() => setMakes(new Set())}>Every make</button>}</div>
        {can('items.draft') && sel.size > 0 && (
          <div className="notice row gap wrap" data-testid="acc-bulk">
            <b>{sel.size} picked</b>
            <button className="sm" onClick={() => setBulk(true)}>Remove them from every item that has them</button>
            <button className="ghost sm" onClick={() => setSel(new Set())}>Clear</button>
          </div>
        )}
        {!shown.length ? <Empty>No accessory matches.</Empty> : (
          <div className="tablewrap">
            <table className="grid" data-testid="acc-table">
              <thead><tr>{can('items.draft') && <th><input type="checkbox" aria-label="Pick every one shown" checked={shown.every((r) => sel.has(r.key))} onChange={(e) => setSel(e.target.checked ? new Set([...sel, ...shown.filter((r) => r.items > 0).map((r) => r.key)]) : new Set())} /></th>}
                <th>Accessory</th><th>Make</th><th>Kind</th><th className="num">Items</th><th>Mostly in</th><th /></tr></thead>
              <tbody>{shown.slice(0, 300).map((r) => (
                <tr key={r.key} className="click" onClick={() => setOpen(r)} data-acc={r.key}>
                  {can('items.draft') && <td onClick={(e) => e.stopPropagation()}><input type="checkbox" disabled={!r.items} checked={sel.has(r.key)} onChange={() => setSel((s) => flip(s, r.key))} aria-label={`Pick ${r.name}`} /></td>}
                  <td>{r.name}<div className="small muted mono">{r.key}</div></td>
                  <td>{r.make ?? <span className="muted">not said</span>}</td>
                  <td className="small">{r.kind === 'part' ? r.category ?? 'kit part' : KIND_WORD[r.kind]}</td>
                  <td className="num">{n(r.items)}</td>
                  <td className="small muted">{r.in.slice(0, 2).map((c) => `${c.category.split('.').pop()} ${c.items}`).join(', ')}</td>
                  <td>{!r.priced && <Chip tone="warn" title="The version in force has no rate for it">not priced</Chip>}</td>
                </tr>
              ))}</tbody>
            </table>
            {shown.length > 300 && <p className="small muted">The first 300 of {n(shown.length)}: pick a make or find a name to narrow.</p>}
          </div>
        )}
      </>}
      {open && <Panel title={open.name} sub={`${KIND_WORD[open.kind]}${open.make ? `, ${open.make}` : ''}`} onClose={() => setOpen(null)} wide><Detail a={open} all={rows} cats={cats} onDone={done} /></Panel>}
      {bulk && <Panel title={`Remove ${sel.size} accessories`} sub="from every live item that has any of them" onClose={() => setBulk(false)} wide>
        <div className="small">{rows.filter((r) => sel.has(r.key)).map((r) => r.name).join(', ')}</div>
        <Change edit={{ remove: [...sel] }} where={{ has: [...sel] }} onDone={done} />
      </Panel>}
    </>
  );
}
