// The catalogue (PD, 8 Nov 2026: "an e-commerce-like web interface ... to see and track what modules are available in
// the catalogue ... different categories separately, making it very easy for someone to navigate and track ... guides,
// filters, and more. Think more like how Amazon catalogues"). Anyone at HomeLane, not customers: every live item open to
// new designs, by Department, then Group, then Family, then Item, with a search that suggests as you type, filters with
// their counts, and each family's variants, pictures, sizes and finishes. List prices with GST; no cost or margin.
//   #/catalogue                 departments, the search, what the core design team checked in lately
//   #/catalogue/d/<dept>        a department's groups, then every family in it
//   #/catalogue/g/<category>    a group's families
//   #/catalogue/s/<words>       a search
//   #/catalogue/f/<family id>   one family (m:<sku> a module, s:<store family> a store family, i:<sku> any other)
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { get } from '../api';
import { Chip, Empty, ErrorLine, inr, Loading, useData } from '../ui';
import { usePricesAt } from '../prices';

// the 3D viewer (three.js) loads only when a family with a model is opened
const Viewer = lazy(() => import('../viewer').then((m) => ({ default: m.Viewer })));

type Range = [number, number] | null;
type Source = 'nucleus' | 'store' | 'v2';
interface Card {
  id: string; kind: 'module' | 'store' | 'item'; name: string; code: string; dept: string; dept_name: string; group: string; group_name: string;
  source: Source; source_name: string; brand: string | null; product: string | null; fronts: string | null; pic: string | null;
  price_from: number | null; price_to: number | null; unit: string | null; items: number; sizes_n: number | null; step: number | null;
  w: Range; d: Range; h: Range; finishes: number; checked_in: { at: string; by: string } | null;
  /** how many of its variants have a real 3D model */
  three?: number;
}
interface Group { code: string; name: string; families: number; items: number; pic: string | null; price_from: number | null }
interface Dept { key: string; name: string; order: number; about: string | null; families: number; items: number; groups: Group[]; pic: string | null }
interface Home { version: string; at: string; totals: { departments: number; groups: number; families: number; items: number }; departments: Dept[]; checked_in: Card[]; closed: number }
interface Facet { key: string; label: string; n: number; min?: number; max?: number | null }
type FacetKey = 'dept' | 'group' | 'source' | 'brand' | 'price' | 'width' | 'finish' | 'product';
interface Families { version: string; total: number; items: number; offset: number; limit: number; rows: Card[]; facets: Partial<Record<FacetKey, Facet[]>>; said: { dept?: string; group?: string; finish?: string } }
interface Axis { key: string; label: string; min: number; max: number; step: number | null; default: number }
interface VariantRow { sku_id: string; code: string; name: string; cells: Record<string, string>; size: string | null; price: number | null; unit: string | null; pic: string | null;
  /** its own 3D, in its own fabric, and a swatch of that fabric */
  model?: string | null; swatch?: string | null }
interface FamilyData {
  version: string;
  family: Card & { sizes: Axis[]; slots: { label: string; finishes: string[] }[]; store_url: string | null };
  dept: { key: string; name: string }; group: { code: string; name: string };
  pictures: { src: string; caption: string | null }[]; model: string | null; drawing: string | null;
  variants: { kind: 'options' | 'widths' | 'one'; columns: { key: string; label: string }[]; rows: VariantRow[]; note: string | null };
  details: { label: string; value: string }[]; related: Card[];
  links: { configure: string; drawings: string | null; store: string | null };
}
type Sort = 'relevance' | 'price_up' | 'price_down' | 'name' | 'newest';
/** the filters a person picks in the rail; a price band carries its own from and to */
interface Picked { dept?: string; group?: string; source?: string; brand?: string; price?: { key: string; min: number; max: number | null; label: string }; width?: string; finish?: string; product?: string }

const PAGE = 48;
const n0 = (n: number) => n.toLocaleString('en-IN');
const plural = (n: number, one: string, many = `${one}s`) => `${n0(n)} ${n === 1 ? one : many}`;
const span = (x: Range) => (!x ? null : x[0] === x[1] ? n0(x[0]) : `${n0(x[0])} to ${n0(x[1])}`);
const sizeLine = (c: Pick<Card, 'w' | 'd' | 'h'>) => [['W', c.w], ['D', c.d], ['H', c.h]].filter(([, x]) => x).map(([k, x]) => `${k} ${span(x as Range)}`).join(' · ');
const famHref = (id: string) => `#/catalogue/f/${encodeURIComponent(id)}`;
const groupHref = (code: string) => `#/catalogue/g/${encodeURIComponent(code)}`;
const deptHref = (key: string) => `#/catalogue/d/${encodeURIComponent(key)}`;
const searchHref = (q: string) => `#/catalogue/s/${encodeURIComponent(q)}`;
const words = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean);
const per = (unit: string | null) => (unit ? ` per ${unit}` : '');
const SOURCE_TONE: Record<Source, 'info' | 'new' | 'plain'> = { nucleus: 'info', store: 'new', v2: 'plain' };

/** A card's price: from the lowest of its variants; a module's at its own size. */
function priceOf(c: Card): ReactNode {
  if (c.price_from == null) return <span className="muted small">Not priced</span>;
  if (c.price_to != null && c.price_to > c.price_from) return <><small>from </small>{inr(c.price_from)}<small>{per(c.unit)}</small></>;
  return <>{inr(c.price_from)}<small>{per(c.unit)}</small></>;
}
function countOf(c: Card): string | null {
  if (c.kind === 'module' && c.sizes_n && c.sizes_n > 1) return `${plural(c.sizes_n, 'width')}, made to measure`;
  if (c.kind === 'module' && c.w && c.w[0] < c.w[1]) return 'Made to measure';
  if (c.items > 1) return plural(c.items, 'variant');
  return null;
}

function Pic({ src, alt = '' }: { src: string | null; alt?: string }) {
  const [bad, setBad] = useState(false);
  return <div className="cat-pic">{src && !bad ? <img src={src} alt={alt} loading="lazy" onError={() => setBad(true)} /> : <span className="cat-nopic">No picture yet</span>}</div>;
}

function FamilyCard({ c, showGroup = true }: { c: Card; showGroup?: boolean }) {
  const count = countOf(c), size = sizeLine(c);
  return (
    <a className="cat-card" href={famHref(c.id)} data-family={c.id}>
      <div className="cat-pic-wrap"><Pic src={c.pic} />{c.three ? <span className="cat-3d" title={`${c.three} of its ${c.items} variant${c.items === 1 ? '' : 's'} in 3D, ready for SpaceCraft`}>3D</span> : null}</div>
      <div className="cat-card-body">
        <div className="cat-card-name" title={c.name}>{c.name}</div>
        <div className="small muted cat-card-sub">{[showGroup ? c.group_name : null, c.brand].filter(Boolean).join(' · ') || c.code}</div>
        {size && <div className="small muted">{size} mm</div>}
        <div className="cat-price">{priceOf(c)}</div>
        {count && <div className="small">{count}</div>}
        <div className="row wrap cat-chips">
          <Chip tone={SOURCE_TONE[c.source]}>{c.source_name}</Chip>
          {c.checked_in && <Chip tone="live" title={`Checked in by ${c.checked_in.by}`}>Checked in lately</Chip>}
        </div>
      </div>
    </a>
  );
}

function Crumbs({ trail }: { trail: [string, string | null][] }) {
  return (
    <nav className="cat-crumbs" aria-label="Where you are">
      {trail.map(([label, href], i) => (
        <span key={i}>{i > 0 && <span className="cat-sep" aria-hidden>›</span>}{href ? <a href={href}>{label}</a> : <b>{label}</b>}</span>
      ))}
    </nav>
  );
}

// ---------------------------------------------------------------------------------- the search, with suggestions --

type Suggestion = { kind: 'dept' | 'group' | 'family' | 'search'; label: string; sub: string; href: string; pic?: string | null };
function Search({ home, big, initial = '' }: { home: Home | null; big?: boolean; initial?: string }) {
  const [text, setText] = useState(initial);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const [fams, setFams] = useState<Card[]>([]);
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => { setText(initial); }, [initial]);
  // families matching the words, asked a moment after typing stops
  useEffect(() => {
    const q = text.trim();
    if (q.length < 2) { setFams([]); return; }
    let live = true;
    const t = setTimeout(() => { get<Families>('/catalogue/families', { q, limit: '6' }).then((r) => { if (live) setFams(r.rows); }).catch(() => { if (live) setFams([]); }); }, 180);
    return () => { live = false; clearTimeout(t); };
  }, [text]);
  useEffect(() => {
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, []);
  const list = useMemo((): Suggestion[] => {
    const ws = words(text);
    if (!ws.length || !home) return [];
    const has = (s: string) => ws.every((w) => s.toLowerCase().includes(w));
    const depts = home.departments.filter((d) => has(d.name)).slice(0, 3).map((d): Suggestion => ({ kind: 'dept', label: d.name, sub: `Department · ${plural(d.families, 'family', 'families')}`, href: deptHref(d.key), pic: d.pic }));
    const groups = home.departments.flatMap((d) => d.groups.map((g) => ({ g, d }))).filter(({ g }) => has(`${g.name} ${g.code}`)).sort((x, y) => y.g.items - x.g.items).slice(0, 5)
      .map(({ g, d }): Suggestion => ({ kind: 'group', label: g.name, sub: `${d.name} · ${plural(g.families, 'family', 'families')}`, href: groupHref(g.code), pic: g.pic }));
    const families = fams.map((c): Suggestion => ({ kind: 'family', label: c.name, sub: `${c.group_name}${c.brand ? ` · ${c.brand}` : ''} · ${c.code}`, href: famHref(c.id), pic: c.pic }));
    return [{ kind: 'search', label: `Search for "${text.trim()}"`, sub: 'every department', href: searchHref(text.trim()) }, ...depts, ...groups, ...families];
  }, [text, home, fams]);
  const go = (href: string) => { setOpen(false); location.hash = href; };
  return (
    <form ref={box} className={`cat-search ${big ? 'big' : ''}`} role="search" onSubmit={(e) => { e.preventDefault(); const q = text.trim(); if (at > 0 && list[at]) go(list[at].href); else if (q) go(searchHref(q)); }}>
      <input value={text} placeholder="Find a module, a code, a brand, a group" aria-label="Search the catalogue" autoComplete="off" data-testid="cat-search"
        onChange={(e) => { setText(e.target.value); setOpen(true); setAt(-1); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAt((x) => Math.min(list.length - 1, x + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((x) => Math.max(-1, x - 1)); }
          else if (e.key === 'Escape') setOpen(false);
        }} />
      <button type="submit" className="cat-search-go" aria-label="Search">Search</button>
      {open && list.length > 0 && (
        <ul className="cat-suggest" role="listbox">
          {list.map((s, i) => (
            <li key={`${s.kind}|${s.href}`} role="option" aria-selected={i === at}>
              <a href={s.href} className={i === at ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.preventDefault(); go(s.href); }}>
                {s.kind === 'search' ? <span className="cat-sug-icon" aria-hidden>⌕</span> : s.pic ? <img src={s.pic} alt="" loading="lazy" /> : <span className="cat-sug-icon" aria-hidden />}
                <span className="cat-sug-text"><b>{s.label}</b><small>{s.sub}</small></span>
                {s.kind !== 'search' && <span className="cat-sug-kind">{s.kind === 'dept' ? 'Department' : s.kind === 'group' ? 'Group' : 'Family'}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

/** The search and the departments, across the top of every catalogue page. */
function Bar({ home, dept, initial }: { home: Home | null; dept?: string; initial?: string }) {
  return (
    <div className="cat-bar">
      <div className="cat-bar-top"><a className="cat-home-link" href="#/catalogue">Catalogue</a><Search home={home} initial={initial} /></div>
      <nav className="cat-belt" aria-label="Departments">
        <a href="#/catalogue" className={!dept ? 'on' : ''}>All departments</a>
        {home?.departments.map((d) => <a key={d.key} href={deptHref(d.key)} className={dept === d.key ? 'on' : ''}>{d.name}</a>)}
      </nav>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------- the home --

function HomePage({ home }: { home: Home }) {
  const t = home.totals;
  return (
    <>
      <section className="cat-hero">
        <h1>Catalogue</h1>
        <p>Every live module and HomeLane Store item, by department, group and family. List prices with GST; no costs; nothing closed to new designs.</p>
        <Search home={home} big />
        <div className="cat-totals" data-testid="cat-totals">
          <span><b>{n0(t.departments)}</b> departments</span><span><b>{n0(t.groups)}</b> groups</span><span><b>{n0(t.families)}</b> families</span><span><b>{n0(t.items)}</b> items</span>
        </div>
      </section>
      <h2 className="cat-h2">Browse by department</h2>
      <div className="cat-depts" data-testid="cat-depts">
        {home.departments.map((d) => {
          const top = d.groups.slice(0, 4);
          return (
            <section key={d.key} className="cat-dept" data-dept={d.key}>
              <a className="cat-dept-head" href={deptHref(d.key)}><h3>{d.name}</h3><span className="small muted">{plural(d.families, 'family', 'families')} · {plural(d.items, 'item')}</span></a>
              <div className={`cat-dept-grid n${top.length}`}>
                {top.map((g) => (
                  <a key={g.code} href={groupHref(g.code)} className="cat-mini">
                    <Pic src={g.pic} />
                    <span className="cat-mini-name">{g.name}</span>
                    <span className="small muted">{plural(g.items, 'item')}</span>
                  </a>
                ))}
              </div>
              <a className="cat-dept-all small" href={deptHref(d.key)}>{d.groups.length > 4 ? `See all ${d.groups.length} groups` : `See everything in ${d.name}`}</a>
            </section>
          );
        })}
      </div>
      {home.checked_in.length > 0 && (
        <>
          <h2 className="cat-h2">Checked in lately <small className="muted">new modules the core design team checked in, in the last 30 days</small></h2>
          <div className="cat-grid">{home.checked_in.map((c) => <FamilyCard key={c.id} c={c} />)}</div>
        </>
      )}
      <p className="small muted cat-foot">Priced on {home.version}{home.closed ? ` · ${n0(home.closed)} items closed to new designs not shown` : ''}. Departments and group names are set in data/catalogue/departments.json.</p>
    </>
  );
}

// --------------------------------------------------------------------------------------------- a department page --

function DeptPage({ home, d }: { home: Home; d: Dept }) {
  const [order, setOrder] = useState<'size' | 'name'>('size');
  const groups = order === 'size' ? d.groups : [...d.groups].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <Crumbs trail={[['Catalogue', '#/catalogue'], [d.name, null]]} />
      <div className="cat-head">
        <div><h1>{d.name}</h1><p className="muted">{plural(d.groups.length, 'group')} · {plural(d.families, 'family', 'families')} · {plural(d.items, 'item')}</p></div>
        <div className="seg cat-seg" role="group" aria-label="Order the groups">
          <button className={`tab ${order === 'size' ? 'on' : ''}`} onClick={() => setOrder('size')}>Biggest first</button>
          <button className={`tab ${order === 'name' ? 'on' : ''}`} onClick={() => setOrder('name')}>A to Z</button>
        </div>
      </div>
      <div className="cat-tiles" data-testid="cat-groups">
        {groups.map((g) => (
          <a key={g.code} className="cat-tile" href={groupHref(g.code)} data-group={g.code}>
            <Pic src={g.pic} />
            <div className="cat-tile-body">
              <b>{g.name}</b>
              <span className="small muted">{plural(g.families, 'family', 'families')} · {plural(g.items, 'item')}</span>
              {g.price_from != null && <span className="small">from <b>{inr(g.price_from)}</b></span>}
            </div>
          </a>
        ))}
      </div>
      <h2 className="cat-h2">Every family in {d.name}</h2>
      <Listing key={`d|${d.key}`} base={{ dept: d.key }} home={home} />
    </>
  );
}

// -------------------------------------------------------------------------------- a listing: rail, sort and grid --

const SORTS: [Sort, string][] = [['relevance', 'Best match'], ['price_up', 'Price, low to high'], ['price_down', 'Price, high to low'], ['name', 'Name, A to Z'], ['newest', 'Newest checked in']];
const RAIL: { key: FacetKey; title: string; many?: number }[] = [
  { key: 'dept', title: 'Department' }, { key: 'group', title: 'Group', many: 8 }, { key: 'source', title: 'From' }, { key: 'brand', title: 'Brand', many: 8 },
  { key: 'price', title: 'Price' }, { key: 'width', title: 'Width, mm' }, { key: 'finish', title: 'Finish', many: 8 }, { key: 'product', title: 'Placed as', many: 8 },
];

function RailSection({ title, facets, on, many, onPick }: { title: string; facets: Facet[]; on: string | undefined; many?: number; onPick: (f: Facet | null) => void }) {
  const [all, setAll] = useState(false);
  const [find, setFind] = useState('');
  const shown = facets.filter((f) => !find || f.label.toLowerCase().includes(find.toLowerCase()));
  const cut = many && !all && !find ? shown.slice(0, many) : shown;
  // what is picked stays in view even past the cut
  const picked = on ? facets.find((f) => f.key === on) : undefined;
  const list = picked && !cut.includes(picked) ? [picked, ...cut] : cut;
  return (
    <section className="cat-rail-sec">
      <h4>{title}{on && <button className="cat-clear" onClick={() => onPick(null)}>Clear</button>}</h4>
      {many && facets.length > 12 && <input className="cat-rail-find" placeholder={`Find a ${title.toLowerCase()}`} value={find} onChange={(e) => setFind(e.target.value)} />}
      {list.map((f) => (
        <button key={f.key} className={`cat-opt ${on === f.key ? 'on' : ''}`} onClick={() => onPick(on === f.key ? null : f)} aria-pressed={on === f.key}>
          <span className="cat-box" aria-hidden />
          <span className="cat-opt-label">{f.label}</span>
          <small>{n0(f.n)}</small>
        </button>
      ))}
      {many && !find && shown.length > many && <button className="cat-more" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${shown.length - many} more`}</button>}
    </section>
  );
}

function Listing({ base, home }: { base: { dept?: string; group?: string; q?: string }; home: Home }) {
  const [picked, setPicked] = useState<Picked>({});
  const [sort, setSort] = useState<Sort>('relevance');
  const [data, setData] = useState<Families | null>(null);
  const [rows, setRows] = useState<Card[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rail, setRail] = useState(false);
  const query = (offset: number): Record<string, string | undefined> => ({
    dept: base.dept ?? picked.dept, group: base.group ?? picked.group, q: base.q, source: picked.source, brand: picked.brand,
    price_min: picked.price ? String(picked.price.min) : undefined, price_max: picked.price?.max != null ? String(picked.price.max) : undefined,
    width: picked.width, finish: picked.finish, product: picked.product, sort, offset: String(offset), limit: String(PAGE),
  });
  // read again when whose prices changes (the top bar's brand and city)
  const prices = usePricesAt();
  const key = JSON.stringify(query(0)) + prices.key;
  useEffect(() => {
    let live = true;
    setBusy(true);
    get<Families>('/catalogue/families', query(0))
      .then((r) => { if (live) { setData(r); setRows(r.rows); setError(null); } })
      .catch((e: Error) => { if (live) setError(e.message); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const more = () => { setBusy(true); get<Families>('/catalogue/families', query(rows.length)).then((r) => setRows((x) => [...x, ...r.rows])).catch((e: Error) => setError(e.message)).finally(() => setBusy(false)); };
  const pick = (k: FacetKey) => (f: Facet | null) => setPicked((p) => {
    const next = { ...p };
    if (k === 'price') next.price = f ? { key: f.key, min: f.min ?? 0, max: f.max ?? null, label: f.label } : undefined;
    else next[k] = f?.key;
    // a group belongs to its department: a new department lets go of the group
    if (k === 'dept') next.group = undefined;
    return next;
  });
  const fixed = new Set<FacetKey>([...(base.dept ? ['dept' as const] : []), ...(base.group ? ['dept' as const, 'group' as const] : [])]);
  const labelOf = (k: FacetKey, v: string) => data?.facets[k]?.find((f) => f.key === v)?.label ?? (k === 'dept' ? home.departments.find((d) => d.key === v)?.name : null) ?? v;
  const chips: [FacetKey, string][] = (['dept', 'group', 'source', 'brand', 'width', 'finish', 'product'] as const).filter((k) => !fixed.has(k) && picked[k]).map((k) => [k, k === 'width' ? `${picked.width} mm wide` : labelOf(k, picked[k] as string)]);
  if (picked.price) chips.push(['price', picked.price.label]);
  const sections = RAIL.filter((s) => !fixed.has(s.key) && data?.facets[s.key]?.length);
  return (
    <div className="cat-listing">
      <aside className={`cat-rail ${rail ? 'open' : ''}`} aria-label="Filters">
        <div className="cat-rail-head"><b>Filters</b>{chips.length > 0 && <button className="cat-clear" onClick={() => setPicked({})}>Clear all</button>}<button className="ghost sm cat-rail-close" onClick={() => setRail(false)}>Done</button></div>
        {!data ? <p className="small muted">Loading</p> : !sections.length ? <p className="small muted">Nothing to narrow by here.</p>
          : sections.map((s) => <RailSection key={s.key} title={s.title} facets={data.facets[s.key]!} many={s.many} on={s.key === 'price' ? picked.price?.key : (picked[s.key] as string | undefined)} onPick={pick(s.key)} />)}
      </aside>
      <div className="cat-results">
        <div className="cat-results-bar">
          <div className="cat-count" data-testid="cat-count">
            {data ? <><b>{n0(data.total)}</b> {data.total === 1 ? 'family' : 'families'} <span className="muted">· {plural(data.items, 'item')}</span></> : <span className="muted">Loading</span>}
            {busy && data && <span className="muted small"> · updating</span>}
          </div>
          <button className="secondary sm cat-rail-open" onClick={() => setRail(true)}>Filters{chips.length ? ` (${chips.length})` : ''}</button>
          <label className="cat-sort small">Sort <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        </div>
        {chips.length > 0 && (
          <div className="cat-picked">
            {chips.map(([k, label]) => <button key={k} className="cat-pchip" onClick={() => pick(k)(null)} aria-label={`Take off ${label}`}>{label} <span aria-hidden>×</span></button>)}
            <button className="cat-clear" onClick={() => setPicked({})}>Clear all</button>
          </div>
        )}
        <ErrorLine error={error} />
        {data && !rows.length ? (
          <Empty>
            Nothing matches{base.q ? ` "${base.q}"` : ''}{chips.length ? ' with these filters' : ''}.
            {chips.length > 0 && <> <button className="secondary sm" onClick={() => setPicked({})}>Clear the filters</button></>}
            {base.q && !chips.length && <> Try fewer words, or a code.</>}
          </Empty>
        ) : (
          <div className="cat-grid" data-testid="cat-grid">{rows.map((c) => <FamilyCard key={c.id} c={c} showGroup={!base.group} />)}</div>
        )}
        {data && rows.length < data.total && (
          <div className="cat-more-row"><button className="secondary" disabled={busy} onClick={more}>Show {n0(Math.min(PAGE, data.total - rows.length))} more <span className="muted">of {n0(data.total - rows.length)} left</span></button></div>
        )}
      </div>
      {rail && <div className="cat-rail-scrim" onClick={() => setRail(false)} />}
    </div>
  );
}

// ------------------------------------------------------------------------------------------------ a family's page --

function Gallery({ f, model, photo }: { f: FamilyData; model: string | null; photo: string | null }) {
  type View = { kind: '3d' } | { kind: 'img'; src: string; caption: string | null };
  // the 3D first where the variant picked has one (PD, 9 Nov 2026: each variant in its own colour), then its photo, then the rest
  const views = useMemo(() => {
    const vs: View[] = [], seen = new Set<string>();
    const add = (src: string, caption: string | null) => { if (!seen.has(src)) { seen.add(src); vs.push({ kind: 'img', src, caption }); } };
    if (model) vs.push({ kind: '3d' });
    if (photo) add(photo, null);
    f.pictures.filter((p) => !p.src.endsWith('.svg')).forEach((p) => add(p.src, p.caption));
    if (f.drawing && !model) add(f.drawing, 'Front, drawn');
    f.pictures.filter((p) => p.src.endsWith('.svg')).forEach((p) => add(p.src, p.caption));
    return vs;
  }, [f, model, photo]);
  const [at, setAt] = useState(0);
  useEffect(() => { setAt(0); }, [model, photo]);
  const v = views[Math.min(at, views.length - 1)];
  if (!v) return <div className="cat-gallery"><div className="cat-stage"><span className="cat-nopic">No picture yet</span></div></div>;
  return (
    <div className="cat-gallery">
      <div className="cat-stage">
        {v.kind === '3d'
          ? <Suspense fallback={<span className="cat-nopic">Loading the model</span>}><Viewer src={model!} height={380} key={model!} /></Suspense>
          : <img src={v.src} alt={v.caption ?? f.family.name} />}
        {v.kind === 'img' && v.caption && <div className="cat-caption small">{v.caption}</div>}
      </div>
      {views.length > 1 && (
        <div className="cat-thumbs" role="tablist" aria-label="Pictures">
          {views.map((x, i) => (
            <button key={i} className={`cat-thumb ${i === at ? 'on' : ''}`} onClick={() => setAt(i)} role="tab" aria-selected={i === at} title={x.kind === '3d' ? 'Turn it in 3D' : x.caption ?? undefined}>
              {x.kind === '3d' ? <span className="cat-thumb-3d">3D</span> : <img src={x.src} alt="" loading="lazy" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A store family's variants picked as a shop picks them (PD, 9 Nov 2026: "blue is not going to be the sofa for all types,
 *  right? It can be any colour"): each option its own row of choices, a colour or fabric as a swatch; the variant picked
 *  is the one shown in 3D and priced. */
function VariantPicker({ f, cur, onPick }: { f: FamilyData; cur: VariantRow | null; onPick: (sku: string) => void }) {
  const v = f.variants;
  if (v.kind !== 'options' || v.rows.length < 2 || !cur) return null;
  const colourish = (k: string) => /colou?r|fabric|finish|shade/i.test(k);
  const pick = (key: string, value: string) => {
    const want = { ...cur.cells, [key]: value };
    const row = v.rows.find((r) => v.columns.every((c) => (r.cells[c.key] ?? '') === (want[c.key] ?? ''))) ?? v.rows.find((r) => r.cells[key] === value && r.model) ?? v.rows.find((r) => r.cells[key] === value);
    if (row) onPick(row.sku_id);
  };
  const inThree = v.rows.filter((r) => r.model).length;
  return (
    <div className="cat-block cat-pick" data-testid="cat-picker">
      {v.columns.map((c) => {
        const values = [...new Set(v.rows.map((r) => r.cells[c.key]).filter((x): x is string => !!x))];
        if (values.length < 2) return null;
        return (
          <div key={c.key} className="cat-pick-row">
            <div className="small"><b>{c.label}</b>: {cur.cells[c.key] ?? 'none'}</div>
            <div className="cat-pick-opts">{values.map((x) => {
              const row = v.rows.find((r) => r.cells[c.key] === x), on = cur.cells[c.key] === x;
              return colourish(c.key)
                ? <button key={x} className={`cat-swatch ${on ? 'on' : ''}`} onClick={() => pick(c.key, x)} title={x} aria-label={x} aria-pressed={on}><span style={{ background: row?.swatch ?? '#d8d2c8' }} /></button>
                : <button key={x} className={`tab ${on ? 'on' : ''}`} onClick={() => pick(c.key, x)}>{x}</button>;
            })}</div>
          </div>
        );
      })}
      <div className="small muted">{inThree === v.rows.length ? `Every one of its ${v.rows.length} variants in 3D` : `${inThree} of its ${v.rows.length} variants in 3D`}</div>
    </div>
  );
}

function Variants({ f, cur, onPick }: { f: FamilyData; cur: VariantRow | null; onPick: (sku: string) => void }) {
  const [all, setAll] = useState(false);
  const v = f.variants, rows = all ? v.rows : v.rows.slice(0, 50);
  if (v.kind === 'one') return null;
  const hasSize = v.rows.some((r) => r.size);
  return (
    <section className="cat-sec" data-testid="cat-variants">
      <h2 className="cat-h2">{v.kind === 'widths' ? 'Widths and prices' : `${plural(v.rows.length, 'variant')}`}</h2>
      {v.note && <p className="small muted">{v.note}</p>}
      <div className="tablewrap">
        <table className="grid cat-vtable">
          <thead><tr>
            {v.kind === 'options' && <th aria-label="Picture" />}
            {v.kind === 'options' && <th>Code</th>}
            {v.columns.map((c) => <th key={c.key}>{c.label}</th>)}
            {hasSize && <th>Size, mm</th>}
            <th className="num">Price</th>
          </tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={`${r.sku_id}|${i}`} className={`${v.kind === 'options' ? 'click' : ''} ${cur?.sku_id === r.sku_id && v.kind === 'options' ? 'on' : ''}`} onClick={v.kind === 'options' ? () => { onPick(r.sku_id); window.scrollTo({ top: 0, behavior: 'smooth' }); } : undefined}>
                {v.kind === 'options' && <td className="cat-vpic">{r.pic ? <img src={r.pic} alt="" loading="lazy" /> : null}{r.swatch && <span className="cat-vswatch" style={{ background: r.swatch }} title="Its fabric" />}{r.model && <span className="tag-3d">3D</span>}</td>}
                {v.kind === 'options' && <td className="mono nowrap"><a href={`#/configure/${encodeURIComponent(r.sku_id)}`} title="Its price and settings">{r.code}</a></td>}
                {v.columns.map((c) => <td key={c.key}>{r.cells[c.key] ?? <span className="muted">none</span>}</td>)}
                {hasSize && <td className="nowrap">{r.size ?? <span className="muted">not given</span>}</td>}
                <td className="num nowrap"><b>{r.price == null ? <span className="muted">not priced</span> : inr(r.price)}</b>{r.unit && <small className="muted">{per(r.unit)}</small>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {v.rows.length > 50 && <div className="cat-more-row"><button className="secondary sm" onClick={() => setAll(!all)}>{all ? 'Show the first 50' : `Show all ${n0(v.rows.length)}`}</button></div>}
    </section>
  );
}

function FamilyPage({ id, onDept }: { id: string; onDept: (dept: string | undefined) => void }) {
  const { data, error } = useData(() => get<FamilyData>(`/catalogue/family/${encodeURIComponent(id)}`), [id]);
  useEffect(() => { onDept(data?.dept.key); }, [data?.dept.key, onDept]);
  // the variant picked (its 3D, photo and price shown)
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => { setSel(null); }, [id]);
  if (error) return <><Crumbs trail={[['Catalogue', '#/catalogue'], ['Family', null]]} /><ErrorLine error={error} /></>;
  if (!data) return <Loading what="Loading the family" />;
  const f = data.family, count = countOf(f);
  // the variant picked: the one chosen, else the first in 3D, else the first
  const rows = data.variants.kind === 'options' ? data.variants.rows : [];
  const cur = rows.find((r) => r.sku_id === sel) ?? rows.find((r) => r.model) ?? rows[0] ?? null;
  const priceSub = f.kind === 'store' ? 'As the HomeLane Store sells it in Bangalore, with GST' : f.kind === 'module' && f.w && f.w[0] < f.w[1] ? 'At its own size, with GST; each width below' : 'At its own setting, with GST';
  return (
    <>
      <Crumbs trail={[['Catalogue', '#/catalogue'], [data.dept.name, deptHref(data.dept.key)], [data.group.name, groupHref(data.group.code)], [f.name, null]]} />
      <div className="cat-fam" data-testid="cat-family">
        <Gallery f={data} model={cur?.model ?? data.model} photo={cur?.pic?.endsWith('.jpg') ? cur.pic : null} />
        <div className="cat-info">
          <div className="small muted mono">{f.code}</div>
          <h1 className="cat-title">{f.name}</h1>
          <div className="row wrap cat-chips">
            <Chip tone={SOURCE_TONE[f.source]}>{f.source_name}</Chip>
            {f.brand && <Chip>{f.brand}</Chip>}
            {f.product && <Chip title="Nucleus places it as">{f.product}</Chip>}
            {f.checked_in && <Chip tone="live">Checked in by {f.checked_in.by}</Chip>}
          </div>
          <div className="cat-bigprice">
            {f.price_from == null ? <span className="muted">Not priced</span> : f.price_to != null && f.price_to > f.price_from ? <>{inr(f.price_from)} <small>to</small> {inr(f.price_to)}</> : inr(f.price_from)}
            {f.unit && <small>{per(f.unit)}</small>}
          </div>
          <div className="small muted">{priceSub}</div>
          {cur && rows.length > 1 && <div className="cat-cur"><span className="mono small">{cur.code}</span> {cur.price != null && <b>{inr(cur.price)}</b>}<span className="small muted"> {Object.values(cur.cells).join(' · ')}</span></div>}
          <VariantPicker f={data} cur={cur} onPick={setSel} />
          <div className="stats cat-stats">
            {count && <div className="stat"><div className="stat-label">{f.kind === 'module' ? 'Sizes' : 'Variants'}</div><div className="stat-value">{f.kind === 'module' ? (f.sizes_n ? n0(f.sizes_n) : 'Any') : n0(f.items)}</div><div className="stat-sub">{f.kind === 'module' ? (f.step ? `widths on ${f.step} mm steps` : 'made to measure') : 'open to new designs'}</div></div>}
            {sizeLine(f) && <div className="stat"><div className="stat-label">Size, mm</div><div className="stat-value cat-stat-size">{sizeLine(f)}</div></div>}
            {f.fronts && <div className="stat"><div className="stat-label">Fronts</div><div className="stat-value cat-stat-size">{f.fronts}</div></div>}
          </div>
          {f.sizes.some((a) => a.min < a.max) && (
            <div className="cat-block">
              <h4>Made to measure</h4>
              <ul className="cat-sizes">{f.sizes.map((a) => <li key={a.key}><b>{a.label}</b> {a.min < a.max ? `${n0(a.min)} to ${n0(a.max)} mm${a.step ? `, ${a.step} mm steps` : ''}` : `${n0(a.min)} mm`}<span className="muted"> · its own {n0(a.default)}</span></li>)}</ul>
            </div>
          )}
          {f.slots.length > 0 && (
            <div className="cat-block">
              <h4>Finishes</h4>
              {f.slots.map((s) => <div key={s.label} className="cat-slot"><span className="small muted">{s.label}</span><div className="row wrap cat-chips">{s.finishes.map((x) => <Chip key={x}>{x}</Chip>)}</div></div>)}
            </div>
          )}
          <div className="row wrap gap cat-actions">
            <a className="button primary" href={data.links.configure}>{f.kind === 'store' ? 'Its price and settings' : 'Configure it'}</a>
            {data.links.drawings && <a className="button secondary" href={data.links.drawings}>Drawings</a>}
            {data.links.store && <a className="button secondary" href={data.links.store} target="_blank" rel="noopener noreferrer">On the HomeLane Store</a>}
          </div>
          {data.details.length > 0 && (
            <div className="cat-block">
              <h4>About it</h4>
              <dl className="cat-details">{data.details.map((d) => <div key={d.label}><dt>{d.label}</dt><dd>{d.value}</dd></div>)}</dl>
            </div>
          )}
        </div>
      </div>
      <Variants f={data} cur={cur} onPick={setSel} />
      {data.related.length > 0 && (
        <section className="cat-sec">
          <h2 className="cat-h2">More in {data.group.name} <a className="small" href={groupHref(data.group.code)}>See all</a></h2>
          <div className="cat-grid">{data.related.map((c) => <FamilyCard key={c.id} c={c} showGroup={false} />)}</div>
        </section>
      )}
    </>
  );
}

// ------------------------------------------------------------------------------------------------------ the page --

export default function Catalogue({ path }: { path: string[] }) {
  // the route after #/catalogue (the leading "catalogue" taken off if it is passed)
  const p = path[0] === 'catalogue' ? path.slice(1) : path;
  const [kind, ...rest] = p;
  const arg = rest.join('/');
  const { data: home, error } = useData(() => get<Home>('/catalogue'), []);
  // a family's department, once its page says it, for the departments across the top
  const [famDept, setFamDept] = useState<string | undefined>();
  useEffect(() => { window.scrollTo(0, 0); if (kind !== 'f') setFamDept(undefined); }, [kind, arg]);
  const dept = kind === 'd' ? home?.departments.find((d) => d.key === arg) : undefined;
  const group = kind === 'g' ? home?.departments.flatMap((d) => d.groups.map((g) => ({ g, d }))).find((x) => x.g.code === arg) : undefined;
  const body = (() => {
    if (!home) return error ? null : <Empty>Loading the catalogue</Empty>;
    switch (kind) {
      case undefined: case '': return <HomePage home={home} />;
      case 'd':
        if (!dept) return <><Crumbs trail={[['Catalogue', '#/catalogue'], [arg, null]]} /><Empty>No department {arg} holds anything open to new designs.</Empty></>;
        return <DeptPage home={home} d={dept} />;
      case 'g':
        return (
          <>
            <Crumbs trail={[['Catalogue', '#/catalogue'], ...(group ? [[group.d.name, deptHref(group.d.key)] as [string, string]] : []), [group?.g.name ?? arg, null]]} />
            <div className="cat-head"><div><h1>{group?.g.name ?? arg}</h1><p className="muted"><span className="mono small">{arg}</span>{group ? ` · ${plural(group.g.families, 'family', 'families')} · ${plural(group.g.items, 'item')}` : ''}</p></div></div>
            <Listing key={`g|${arg}`} base={{ group: arg }} home={home} />
          </>
        );
      case 's':
        return (
          <>
            <Crumbs trail={[['Catalogue', '#/catalogue'], ['Search', null]]} />
            <div className="cat-head"><div><h1>Results for "{arg}"</h1></div></div>
            <Listing key={`s|${arg}`} base={{ q: arg }} home={home} />
          </>
        );
      case 'f': return <FamilyPage key={arg} id={arg} onDept={setFamDept} />;
      default: return <Empty>No such catalogue page. <a href="#/catalogue">Back to the catalogue</a></Empty>;
    }
  })();
  return (
    <div className="cat" data-testid="catalogue">
      {kind && <Bar home={home} dept={dept?.key ?? group?.d.key ?? (kind === 'f' ? famDept : undefined)} initial={kind === 's' ? arg : ''} />}
      <ErrorLine error={error} />
      {body}
    </div>
  );
}
