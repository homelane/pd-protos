// The Module Platform (PD, 7 Nov 2026: "storefront, call it Module Platform"): every live module and store item for anyone
// at HomeLane (not customers), by room, category and product: what it is, its sizes, its fronts and finishes, and its
// price at its own setting (Nucleus's or the store's). What the core design team checked in lately is marked. No cost or
// margin, nothing closed to new designs. Each opens over the page with its 3D, and goes on to the Configurator or the
// Drawings.
import { useMemo, useState } from 'react';
import { get } from '../api';
import { Chip, Empty, ErrorLine, inr, PageHead, Panel, Stat, useData } from '../ui';
import { Viewer } from '../viewer';

interface Row {
  sku_id: string; code: string; name: string; category: string; room: string; source: 'nucleus' | 'store' | 'v2'; product: string | null;
  w: [number, number] | null; d: [number, number] | null; h: [number, number] | null; fronts: string | null; finishes: string[];
  price: number | null; basis: string | null; checked_in: { at: string; by: string } | null;
  /** what its card shows: its photo, its model drawn, or nothing yet */
  pic: 'photo' | 'drawn' | 'none';
}
interface Data { version: string; at: string; rows: Row[]; rooms: { key: string; n: number }[]; products: { key: string; n: number }[]; sources: { key: string; n: number }[]; closed: number }

const SOURCE: Record<string, string> = { nucleus: 'Nucleus module', store: 'HomeLane Store', v2: "V2's own" };
const words = (s: string) => s.replace(/[-_.]+/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());
const span = (x: [number, number] | null) => (!x ? null : x[0] === x[1] ? `${x[0]}` : `${x[0]} to ${x[1]}`);
const sizeLine = (r: Row) => [['W', r.w], ['D', r.d], ['H', r.h]].filter(([, x]) => x).map(([k, x]) => `${k} ${span(x as [number, number])}`).join(' · ');
const PAGE = 60;

function Item({ r, onClose }: { r: Row; onClose: () => void }) {
  return (
    <Panel title={r.name} sub={<><span className="mono small">{r.code}</span><Chip tone="info">{SOURCE[r.source]}</Chip>{r.checked_in && <Chip tone="live">checked in</Chip>}</>} onClose={onClose} wide>
      <Viewer src={`/api/platform/${encodeURIComponent(r.sku_id)}.glb`} height={360} key={r.sku_id} />
      <div className="stats">
        <Stat label={r.basis === 'store' ? "The store's price" : r.basis === 'nucleus' ? "Nucleus's price" : 'Price'} value={inr(r.price)} sub={r.price == null ? 'not priced at its own setting' : 'at its own setting'} />
        <Stat label="Sizes, mm" value={<span className="plat-sizes">{sizeLine(r) || 'as it is'}</span>} sub={r.source === 'nucleus' ? 'made to measure inside these' : 'as sold'} />
        {r.fronts && <Stat label="Fronts" value={<span className="plat-sizes">{r.fronts}</span>} />}
      </div>
      <div className="small"><b>Room and category:</b> {words(r.category)}</div>
      {r.product && <div className="small"><b>Placed as:</b> {r.product}</div>}
      {r.finishes.length > 0 && <div className="row gap wrap plat-finishes">{r.finishes.map((f) => <Chip key={f}>{f}</Chip>)}</div>}
      {r.checked_in && <p className="small muted">Checked in by {r.checked_in.by}.</p>}
      <div className="row gap">
        {r.source !== 'store' && <a className="button primary sm" href={`#/configure/${encodeURIComponent(r.sku_id)}`}>Configure it</a>}
        {r.source === 'store' && <a className="button primary sm" href={`#/configure/${encodeURIComponent(r.sku_id)}`}>Its price and page</a>}
        <a className="button secondary sm" href={`#/drawings/${encodeURIComponent(r.sku_id)}`}>Its drawings</a>
      </div>
    </Panel>
  );
}

export default function Platform({ sku }: { sku?: string }) {
  const { data, error } = useData(() => get<Data>('/platform'), []);
  const [q, setQ] = useState('');
  const [room, setRoom] = useState('');
  const [source, setSource] = useState('');
  const [product, setProduct] = useState('');
  const [fresh, setFresh] = useState(false);
  const [sort, setSort] = useState<'name' | 'low' | 'high'>('name');
  const [shown, setShown] = useState(PAGE);
  const rows = data?.rows ?? [];
  const hits = useMemo(() => {
    const ws = q.toLowerCase().split(/\s+/).filter(Boolean);
    const xs = rows.filter((r) => (!room || r.room === room) && (!source || r.source === source) && (!product || r.product === product) && (!fresh || r.checked_in)
      && ws.every((w) => `${r.code} ${r.name} ${r.category} ${r.fronts ?? ''} ${r.finishes.join(' ')}`.toLowerCase().includes(w)));
    const price = (r: Row) => r.price ?? (sort === 'low' ? Infinity : -Infinity);
    return sort === 'name' ? [...xs].sort((a, b) => a.name.localeCompare(b.name)) : [...xs].sort((a, b) => (sort === 'low' ? price(a) - price(b) : price(b) - price(a)));
  }, [rows, q, room, source, product, fresh, sort]);
  const open = sku ? rows.find((r) => r.sku_id === sku) : undefined;
  const reset = (f: () => void) => { f(); setShown(PAGE); };
  const freshN = rows.filter((r) => r.checked_in).length;
  return (
    <>
      <PageHead title="Module Platform" line="Every live module and HomeLane Store item, for anyone at HomeLane: what it is, its sizes, fronts and finishes, and its price at its own setting. Nothing closed to new designs; no costs." />
      <ErrorLine error={error} />
      {!data ? <Empty>Loading every live item</Empty> : (
        <>
          <div className="filters">
            <button className={`tab ${!room ? 'on' : ''}`} onClick={() => reset(() => setRoom(''))}>Every room <small>{rows.length}</small></button>
            {data.rooms.map((x) => <button key={x.key} className={`tab ${room === x.key ? 'on' : ''}`} onClick={() => reset(() => setRoom(x.key))} data-room={x.key}>{words(x.key)} <small>{x.n}</small></button>)}
          </div>
          <div className="filters">
            <input className="search" placeholder="Find a code, a name, a finish" value={q} onChange={(e) => reset(() => setQ(e.target.value))} data-testid="plat-search" />
            <select value={source} onChange={(e) => reset(() => setSource(e.target.value))} aria-label="From">
              <option value="">From anywhere</option>
              {data.sources.map((x) => <option key={x.key} value={x.key}>{SOURCE[x.key]} ({x.n})</option>)}
            </select>
            <select value={product} onChange={(e) => reset(() => setProduct(e.target.value))} aria-label="Placed as">
              <option value="">Placed as anything</option>
              {data.products.map((x) => <option key={x.key} value={x.key}>{x.key} ({x.n})</option>)}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort">
              <option value="name">By name</option><option value="low">Price, lowest first</option><option value="high">Price, highest first</option>
            </select>
            <button className={`tab ${fresh ? 'on' : ''}`} onClick={() => reset(() => setFresh(!fresh))} disabled={!freshN} title="new modules the core design team checked in, in the last 30 days">Checked in lately <small>{freshN}</small></button>
          </div>
          <p className="small muted">{hits.length} of {rows.length} items · priced on {data.version}{data.closed ? ` · ${data.closed} closed to new designs not shown` : ''}</p>
          {!hits.length ? <Empty>Nothing matches.</Empty> : (
            <div className="plat-grid" data-testid="plat-grid">
              {hits.slice(0, shown).map((r) => (
                <a key={r.sku_id} className="plat-card" href={`#/platform/${encodeURIComponent(r.sku_id)}`} data-item={r.code}>
                  <div className="plat-pic">{r.pic === 'none' ? <span className="plat-nopic small muted">No picture yet</span>
                    : <img src={`/api/platform/${encodeURIComponent(r.sku_id)}.${r.pic === 'photo' ? 'jpg' : 'svg'}`} alt="" loading="lazy" />}</div>
                  <div className="plat-body">
                    <div className="row gap wrap"><span className="mono small muted">{r.code}</span>{r.checked_in && <Chip tone="live">checked in</Chip>}</div>
                    <div className="plat-name">{r.name}</div>
                    <div className="small muted">{sizeLine(r)}{r.fronts ? ` · ${r.fronts}` : ''}</div>
                    <div className="row gap wrap small">{r.product && <Chip>{r.product}</Chip>}{r.source === 'store' && <Chip tone="info">HomeLane Store</Chip>}</div>
                    <div className="plat-price">{r.price == null ? <span className="muted small">not priced</span> : inr(r.price)}</div>
                  </div>
                </a>
              ))}
            </div>
          )}
          {hits.length > shown && <div className="row"><button className="secondary" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, hits.length - shown)} more</button></div>}
          {open && <Item r={open} onClose={() => { location.hash = '#/platform'; }} />}
        </>
      )}
    </>
  );
}
