// Cities and brands (PD, 9 Nov 2026: "a different sheet to manage the price versions of the different cities we run the
// business in, separately for Homelane and separately for DesignCafe"; then "I could also go inside specific categories
// and modify price universally as a percentage for that category ... all you have to tell teams to do is maintain a
// standard Bangalore price"). Teams keep one price, Bengaluru's. Every other price is a percentage on it at four levels
// that multiply (engine lists.ts): every brand everywhere, one brand in every city, every brand in one city, one brand in
// one city. Each level drills down: everything, a room, a category, a SKU, the narrowest winning. A change goes into New,
// where Versions checks every price it moves and an approver publishes it; Nucleus's 32 other cities come in for a brand
// with one press, into New.
import { Fragment, useMemo, useState } from 'react';
import { get, post, setPricesAt } from '../api';
import { Icon } from '../icons';
import { listsFor, stackFactor, type PriceList, type PriceLists } from '../../../engine/src/lists';
import { Chip, Empty, ErrorLine, Field, inr, Loading, PageHead, Panel, Stat, useAct, useData, useMe } from '../ui';

type Listed = PriceList & { id: string; state: 'live' | 'new' | 'changed' | 'removed' };
interface NxCity { name: string; factor: number | null; follows: number; rows: number; exceptions: number; not_sold: number }
interface Book { base: { brand: string; city: string }; latest: string; new: string | null; brands: { key: string; name: string; factor: number | null; factor_new: number | null }[]; cities: string[]; lists: Listed[]; live_lists: PriceLists; gst_pct: number; nucleus: { stage: string | null; cities: NxCity[] } }
interface Row { sku_id: string; code: string; name: string; category: string; price: number | null; closed?: unknown }
const STATE: Record<Listed['state'], [string, 'live' | 'new' | 'warn' | 'old']> = { live: ['live', 'live'], new: ['in New', 'new'], changed: ['changed in New', 'warn'], removed: ['out in New', 'old'] };
const slug = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** a level's list id, as the server makes it: 'all-everywhere', 'designcafe-everywhere', 'all-hyderabad', 'designcafe-hyderabad' */
const listId = (brand?: string, city?: string) => `${brand ?? 'all'}-${city ? slug(city) : 'everywhere'}`;
/** 1.05 → "+5", 0.97 → "-3" */
const pctOf = (m: number | null | undefined) => (m == null ? '' : `${m >= 1 ? '+' : ''}${+((m - 1) * 100).toFixed(2)}`);
/** "+5", "5", "5%", "-3" → 1.05, 0.97; empty → null */
const mOf = (x: string) => { const t = x.replace(/[%\s]/g, ''); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? Math.round((1 + n / 100) * 10000) / 10000 : NaN; };
const pctSaid = (m: number) => (Math.abs(m - 1) < 0.00005 ? 'the standard' : `${m > 1 ? '+' : ''}${+((m - 1) * 100).toFixed(1)}%`);
const words = (code: string) => { const w = code.split('.').at(-1)!.replace(/[-_]+/g, ' '); return w.charAt(0).toUpperCase() + w.slice(1); };
const where = (book: Book, brand?: string, city?: string) => `${brand ? book.brands.find((b) => b.key === brand)?.name ?? brand : 'Every brand'}, ${city ?? 'every city'}`;
/** New's lists as they stand (Latest's where New holds none): every one not taken out */
const listsInNew = (book: Book): PriceLists => Object.fromEntries(book.lists.filter((l) => l.state !== 'removed').map(({ id, state: _s, ...l }) => [id, l]));

interface Draft { name: string; from: string; all: string; cats: Record<string, string>; skus: Record<string, string> }
const draftOf = (l: PriceList | undefined, name: string): Draft => ({
  name: l?.name ?? name, from: l?.from ?? '', all: pctOf(l?.all),
  cats: Object.fromEntries(Object.entries(l?.categories ?? {}).map(([k, v]) => [k, pctOf(v)])),
  skus: Object.fromEntries(Object.entries(l?.items ?? {}).map(([k, v]) => [k, pctOf(v)])),
});
/** the list a draft writes, or null when it sets nothing (taken out) */
function listOfDraft(d: Draft, brand?: string, city?: string): PriceList | null {
  const ent = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => [k.trim(), mOf(v)] as const).filter((x): x is readonly [string, number] => !!x[0] && x[1] != null);
  const all = mOf(d.all), cats = ent(d.cats), skus = ent(d.skus).map(([k, v]) => [k.toUpperCase(), v] as const);
  if (all == null && !cats.length && !skus.length) return null;
  return { name: d.name.trim(), ...(brand ? { brand } : {}), ...(city ? { city } : {}), ...(d.from ? { from: d.from } : {}), ...(all != null ? { all } : {}),
    ...(cats.length ? { categories: Object.fromEntries(cats) } : {}), ...(skus.length ? { items: Object.fromEntries(skus) } : {}) };
}
const badOf = (d: Draft) => [['Everything', d.all] as const, ...Object.entries(d.cats), ...Object.entries(d.skus)].filter(([, v]) => { const m = mOf(v); return m != null && !(m > 0 && m < 10); }).map(([k]) => k);

/** A percentage at one level for one row: its own, or what it takes from above (shown faint) */
function Pct({ value, inherit, onChange, edit, testid }: { value: string; inherit: string; onChange: (x: string) => void; edit: boolean; testid?: string }) {
  return <input className={`pb-pct ${value ? 'own' : ''}`} value={value} placeholder={inherit} onChange={(e) => onChange(e.target.value)} disabled={!edit} inputMode="decimal" data-testid={testid} title="A percentage on the standard: +5, -3. Empty: what it takes from above" />;
}

/** One level in one place, drilled down: everything, each room, its categories, their SKUs; a percentage at any of them. */
function DrillPanel({ book, rows, brand, city, onClose }: { book: Book; rows: Row[]; brand?: string; city?: string; onClose: () => void }) {
  const { can } = useMe();
  const { act, busy } = useAct();
  const id = listId(brand, city), own = book.lists.find((l) => l.id === id);
  const [d, setD] = useState<Draft>(() => draftOf(own && own.state !== 'removed' ? own : undefined, where(book, brand, city)));
  const [why, setWhy] = useState('');
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [more, setMore] = useState<Record<string, number>>({});
  const [q, setQ] = useState('');
  const edit = can('prices.edit');
  const nx = city ? book.nucleus.cities.find((c) => c.name === city) : undefined;
  const bk = brand ? book.brands.find((b) => b.key === brand) : undefined;
  const layer = bk ? bk.factor_new ?? bk.factor ?? 1 : 1;

  // the levels this place prices on, in New, with this draft in place of its own list: what every price here comes to
  const draft = listOfDraft(d, brand, city);
  const key = JSON.stringify(draft);
  const stack = useMemo(() => {
    const all = listsInNew(book);
    delete all[id];
    if (draft) all[id] = { ...draft, from: undefined };
    return listsFor(all, { brand, city });
  }, [book, id, key, brand, city]); // eslint-disable-line react-hooks/exhaustive-deps
  const others = stack.filter((x) => x.id !== id);
  // an item's listed price is the standard with Latest's every-brand list everywhere: back to the standard
  const everywhere = useMemo(() => listsFor(book.live_lists, {}), [book]);
  const standard = (r: Row) => (r.price == null ? null : r.price / stackFactor(everywhere, { code: r.code, category_code: r.category }));
  const here = (r: Row) => { const s = standard(r); return s == null ? null : s * layer * stackFactor(stack, { code: r.code, category_code: r.category }); };
  const eff = (code: string, category: string) => layer * stackFactor(stack, { code, category_code: category });

  const live = useMemo(() => rows.filter((r) => !r.closed), [rows]);
  const tree = useMemo(() => {
    const rooms = new Map<string, Map<string, Row[]>>();
    for (const r of live) {
      const room = r.category.split('.')[0], cats = rooms.get(room) ?? new Map<string, Row[]>();
      cats.set(r.category, [...(cats.get(r.category) ?? []), r]);
      rooms.set(room, cats);
    }
    return [...rooms.entries()].map(([room, cats]) => ({ room, n: [...cats.values()].reduce((a, x) => a + x.length, 0), cats: [...cats.entries()].map(([code, items]) => ({ code, items: items.sort((a, b) => a.code.localeCompare(b.code)) })).sort((a, b) => b.items.length - a.items.length) })).sort((a, b) => b.n - a.n);
  }, [live]);
  const found = useMemo(() => { const t = q.trim().toLowerCase(); return t.length < 2 ? [] : live.filter((r) => r.code.toLowerCase().includes(t) || r.name.toLowerCase().includes(t)).slice(0, 30); }, [live, q]);

  const toggle = (k: string) => setOpen((o) => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const setCat = (k: string, v: string) => setD((x) => ({ ...x, cats: { ...x.cats, [k]: v } }));
  const setSku = (k: string, v: string) => setD((x) => ({ ...x, skus: { ...x.skus, [k]: v } }));
  // what a row takes from above at this level, as its placeholder: its category's, its room's, everything's
  const above = (cat?: string) => {
    if (cat && mOf(d.cats[cat] ?? '') != null) return d.cats[cat];
    const room = cat?.split('.')[0];
    if (room && mOf(d.cats[room] ?? '') != null) return d.cats[room];
    return d.all || '0';
  };
  const aboveCat = (cat: string) => { const room = cat.split('.')[0]; return cat !== room && mOf(d.cats[room] ?? '') != null ? d.cats[room] : d.all || '0'; };
  const set = Object.values(d.cats).filter((v) => mOf(v) != null).length + Object.values(d.skus).filter((v) => mOf(v) != null).length;
  const bad = badOf(d);
  const save = () => act(() => post('/policy', { layer: 'list', key: id, value: draft, reason: why.trim() || `${d.name.trim()} set on Cities and brands`, source: 'the Cities and brands sheet' }),
    `${d.name.trim()} is in New: check and publish it on Versions`).then((r) => r && onClose());
  const drop = () => act(() => post('/policy', { layer: 'list', key: id, value: null, reason: why.trim() || `${d.name.trim()} taken out on Cities and brands`, source: 'the Cities and brands sheet' }),
    `${d.name.trim()} taken out in New`).then((r) => r && onClose());

  const skuRow = (r: Row, depth: number) => {
    const p = here(r), s = standard(r);
    return (
      <tr key={r.sku_id} className="pb-sku">
        <td className={`l${depth}`}><span className="mono">{r.code}</span> <span className="small muted">{r.name}</span></td>
        <td />
        <td><Pct value={d.skus[r.code] ?? ''} inherit={above(r.category)} onChange={(v) => setSku(r.code, v)} edit={edit} testid={`pb-sku-${r.code}`} /></td>
        <td className="num pb-eff">{pctSaid(eff(r.code, r.category))}</td>
        <td className="num small" data-testid={`pb-price-${r.code}`}>{s == null ? '' : <>{inr(s)} <Icon name="chevron" size={11} /> <b>{inr(p)}</b></>}</td>
      </tr>
    );
  };
  return (
    <Panel title={where(book, brand, city)} wide onClose={onClose}
      sub={<><span className="mono small">{id}</span> {own ? <Chip tone={STATE[own.state][1]}>{STATE[own.state][0]}</Chip> : <Chip>no list yet</Chip>} {set > 0 && <Chip tone="info">{set} set below everything</Chip>}</>}>
      <div className="pb-stack small" data-testid="pb-stack">
        <b>Standard</b> (Bengaluru)
        {layer !== 1 && <> <Icon name="chevron" size={12} /> {bk?.name}'s layer {pctSaid(layer)}</>}
        {others.map((x) => <span key={x.id}> <Icon name="chevron" size={12} /> {x.list.name}{x.list.all != null ? ` ${pctSaid(x.list.all)}` : ''}</span>)}
        <> <Icon name="chevron" size={12} /> <b>this level</b></>
        {nx?.factor != null && <span className="muted"> · Nucleus's factor for {city}: {pctSaid(nx.factor)}{edit && <> <button className="ghost sm" onClick={() => setD((x) => ({ ...x, all: pctOf(nx.factor) }))}>Use it for everything</button></>}</span>}
      </div>
      <div className="nf-grid">
        <Field label="Name"><input value={d.name} onChange={(e) => setD((x) => ({ ...x, name: e.target.value }))} disabled={!edit} /></Field>
        <Field label="In force from" hint="Empty: as soon as it is published"><input type="date" value={d.from} onChange={(e) => setD((x) => ({ ...x, from: e.target.value }))} disabled={!edit} /></Field>
        <Field label="Find a SKU"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="A code or a name" data-testid="pb-find" /></Field>
      </div>
      <div className="tablewrap">
        <table className="grid pb-tree" data-testid="pb-tree">
          <thead><tr><th>Room, category, SKU</th><th className="num">Items</th><th>This level %</th><th className="num">Every level</th><th className="num">Standard <Icon name="chevron" size={11} /> here</th></tr></thead>
          <tbody>
            {found.length > 0 && <>{found.map((r) => skuRow(r, 0))}<tr><td colSpan={5} className="pb-gap" /></tr></>}
            <tr className="pb-all">
              <td><b>Everything</b></td><td className="num">{live.length.toLocaleString('en-IN')}</td>
              <td><Pct value={d.all} inherit="0" onChange={(v) => setD((x) => ({ ...x, all: v }))} edit={edit} testid="pb-all" /></td>
              <td className="num pb-eff">{pctSaid(eff('', ''))}</td><td />
            </tr>
            {tree.map((t) => (
              <Fragment key={t.room}>
                <tr className="pb-room click" onClick={(e) => { if ((e.target as HTMLElement).tagName !== 'INPUT') toggle(t.room); }} data-room={t.room}>
                  <td className="l1"><Icon name={open.has(t.room) ? 'down' : 'chevron'} size={13} /> <b>{words(t.room)}</b></td>
                  <td className="num">{t.n.toLocaleString('en-IN')}</td>
                  <td><Pct value={d.cats[t.room] ?? ''} inherit={d.all || '0'} onChange={(v) => setCat(t.room, v)} edit={edit} testid={`pb-cat-${t.room}`} /></td>
                  <td className="num pb-eff">{pctSaid(eff('', t.room))}</td><td />
                </tr>
                {open.has(t.room) && t.cats.map((c) => {
                  const flat = c.code === t.room, shown = flat || open.has(c.code), n = more[c.code] ?? 25;
                  return (
                    <Fragment key={c.code}>
                      {!flat && (
                        <tr className="pb-cat click" onClick={(e) => { if ((e.target as HTMLElement).tagName !== 'INPUT') toggle(c.code); }} data-cat={c.code}>
                          <td className="l2"><Icon name={open.has(c.code) ? 'down' : 'chevron'} size={12} /> {words(c.code)} <span className="mono small muted">{c.code}</span></td>
                          <td className="num">{c.items.length.toLocaleString('en-IN')}</td>
                          <td><Pct value={d.cats[c.code] ?? ''} inherit={aboveCat(c.code)} onChange={(v) => setCat(c.code, v)} edit={edit} testid={`pb-cat-${c.code}`} /></td>
                          <td className="num pb-eff">{pctSaid(eff('', c.code))}</td><td />
                        </tr>
                      )}
                      {shown && c.items.slice(0, n).map((r) => skuRow(r, 3))}
                      {shown && c.items.length > n && <tr><td className="l3" colSpan={5}><button className="ghost sm" onClick={() => setMore((m) => ({ ...m, [c.code]: n + 100 }))}>{c.items.length - n} more</button></td></tr>}
                    </Fragment>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {bad.length > 0 && <p className="error small">Not a percentage above -100: {bad.join(', ')}</p>}
      {edit && (
        <div className="row gap wrap pb-save">
          <input className="grow" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why (goes with the change)" />
          <button className="primary" disabled={busy || !d.name.trim() || bad.length > 0 || (!draft && !own)} onClick={draft ? save : drop} data-testid="pb-save"><Icon name="versions" size={15} stroke={2} />{draft ? 'Put in New' : 'Take it out in New'}</button>
          {own && own.state !== 'removed' && draft && <button className="danger" disabled={busy} onClick={drop}>Take it out</button>}
          {brand && <button className="ghost sm" onClick={() => { setPricesAt({ brand, city: city ?? book.base.city }); location.hash = '#/catalogue'; }}><Icon name="catalogue" size={14} />See the catalogue as {bk?.name}, {city ?? book.base.city}</button>}
        </div>
      )}
      <p className="small muted">Prices here are worked out from the standard by every level: the engine prices each one exactly once it is in New, and Versions checks every price it moves against its margin floor.</p>
    </Panel>
  );
}

export default function Pricebook() {
  const { data, error } = useData(() => get<Book>('/pricebook'), []);
  const { data: items } = useData(() => get<{ rows: Row[] }>('/items'), []);
  const { can } = useMe();
  const { act, busy } = useAct();
  const [brand, setBrand] = useState<string>('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<{ city?: string } | null>(null);
  const [sure, setSure] = useState(false);
  if (!data) return <><PageHead title="Cities and brands" /><ErrorLine error={error} /></>;
  const b = brand === 'all' ? undefined : brand;
  const bk = b ? data.brands.find((x) => x.key === b) : undefined;
  const bName = bk?.name ?? 'Every brand';
  const inNew = listsInNew(data);
  const nx = new Map(data.nucleus.cities.map((c) => [c.name, c]));
  const byId = new Map(data.lists.map((l) => [l.id, l]));
  const layer = bk ? bk.factor_new ?? bk.factor ?? 1 : 1;
  const places = [undefined, ...data.cities.filter((c) => c !== data.base.city && (!q || c.toLowerCase().includes(q.toLowerCase())))];
  const rows = places.map((city) => ({ city, own: byId.get(listId(b, city)), every: layer * stackFactor(listsFor(inNew, { brand: b, city }), { code: '', category_code: '' }), nx: city ? nx.get(city) ?? null : null }));
  const mine = data.lists.filter((l) => (l.brand ?? 'all') === brand);
  const live = mine.filter((l) => l.state === 'live').length, pending = mine.filter((l) => l.state !== 'live').length;
  const bringIn = () => act(() => post<{ lists: number; exceptions: number }>('/pricebook/nucleus', { brand: b, reason: `${bName}'s city price lists from Nucleus's markups` }),
    (r) => `${r.lists} city lists for ${bName} in New, ${r.exceptions} SKU multipliers: check and publish them on Versions`).then(() => setSure(false));
  const count = (l?: PriceList) => (l ? Object.keys(l.categories ?? {}).length + Object.keys(l.items ?? {}).length : 0);
  return (
    <>
      <PageHead title="Cities and brands" line="Teams keep the Bengaluru price. Every other price is a percentage on it, for every brand or one, everywhere or in a city, down to a category or a SKU." />
      <div className="filters">
        <span className="seg">{[{ key: 'all', name: 'Every brand' }, ...data.brands].map((x) => <button key={x.key} className={`tab ${brand === x.key ? 'on' : ''}`} onClick={() => { setBrand(x.key); setOpen(null); }} data-testid={`pb-${x.key}`}>{x.name}</button>)}</span>
        <input className="search" placeholder="Find a city" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="grow" />
        {b && can('prices.edit') && data.nucleus.cities.length > 0 && (sure
          ? <span className="row gap"><span className="small">Put Nucleus's {data.nucleus.cities.length} city factors into New as {bName}'s lists?</span><button className="primary sm" disabled={busy} onClick={bringIn} data-testid="pb-nucleus-go">Yes, into New</button><button className="ghost sm" onClick={() => setSure(false)}>No</button></span>
          : <button className="secondary sm" onClick={() => setSure(true)} data-testid="pb-nucleus"><Icon name="factory" size={15} />Bring in Nucleus's {data.nucleus.cities.length} cities</button>)}
      </div>
      <div className="pb-levels small">
        <span><b>Standard</b>: Bengaluru, kept by teams</span><Icon name="chevron" size={12} />
        <span className={!b ? 'on' : ''}>every brand, every city</span><Icon name="chevron" size={12} />
        <span className={b ? 'on' : ''}>a brand, every city</span><Icon name="chevron" size={12} />
        <span className={!b ? 'on' : ''}>every brand, a city</span><Icon name="chevron" size={12} />
        <span className={b ? 'on' : ''}>a brand, a city</span>
        <span className="muted">· each a percentage on everything, a room, a category or a SKU; the levels multiply</span>
      </div>
      <div className="stats">
        <Stat label="Lists live" value={String(live)} sub={`${bName}'s, of ${places.length} places`} icon="approvals" accent="#E71C24" />
        <Stat label="In New" value={String(pending)} sub={data.new ? `${data.new}: check and publish on Versions` : 'nothing waiting'} icon="versions" accent="#E71C24" tone={pending ? 'warn' : undefined} />
        <Stat label="At the standard" value={String(rows.filter((r) => Math.abs(r.every - 1) < 0.00005).length)} sub="places whose everything is Bengaluru's" icon="city" accent="#E71C24" />
        {bk && <Stat label={`${bName}'s layer`} value={pctSaid(layer)} sub="on every price, set on Policy" icon="tag" accent="#E71C24" />}
      </div>
      <div className="tablewrap">
        <table className="grid" data-testid="pb-cities">
          <thead><tr><th>Where</th><th>This level's list</th><th className="num">Everything</th><th className="num">Set below it</th><th>From</th><th>State</th><th className="num">With every level</th><th className="num">Nucleus's factor</th></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.city ?? '*'} className="click" onClick={() => setOpen({ city: r.city })} data-city={r.city ?? '*'}>
              <td><b>{r.city ?? 'Every city'}</b>{!r.city && <span className="small muted"> with Bengaluru</span>}</td>
              <td>{r.own ? r.own.name : <span className="muted">none</span>}</td>
              <td className="num">{r.own?.all != null ? pctSaid(r.own.all) : ''}</td>
              <td className="num">{count(r.own) || ''}</td>
              <td className="small">{r.own?.from ?? ''}</td>
              <td>{r.own && <Chip tone={STATE[r.own.state][1]}>{STATE[r.own.state][0]}</Chip>}</td>
              <td className="num strong">{pctSaid(r.every)}</td>
              <td className="num muted">{r.nx?.factor != null ? pctSaid(r.nx.factor) : ''}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {data.nucleus.stage && <p className="small muted">Nucleus's factors from its {data.nucleus.stage} dump: each city's markups against Bengaluru's. "With every level" is what everything comes to there in New, before any room, category or SKU of its own.</p>}
      {open && items && <DrillPanel key={`${brand}|${open.city ?? '*'}`} book={data} rows={items.rows} brand={b} city={open.city} onClose={() => setOpen(null)} />}
      {open && !items && <Loading what="Reading the live items" />}
    </>
  );
}
