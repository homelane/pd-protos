import { CATALOGUE_INFO, CATALOGUE_LINES, catalogueOf } from '@sku/core';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApp } from '../app';
import { Spark, StateChip, UseChip, day, inr } from '../catalogue/bits';
import { PickBox } from '../catalogue/BulkBar';
import { useOverview } from '../catalogue/context';
import { ModelCheck } from '../components/ModelCheck';
import { SkuThumb } from '../components/SkuThumb';
import { SyncBar } from '../components/SyncBar';
import { api, type CtlSku, type CtlState, type LibraryRow } from '../lib/api';
import { LOOK } from '../lib/look';
import { STATE_LABEL } from '../lib/meta';
import { CatalogueFeed } from './Catalogue';

/** the catalogue's top-level sections, in the order a home is walked through */
const SECTIONS: [string, string][] = [
  ['kitchen', 'Kitchen'], ['bedroom-wardrobe', 'Wardrobes'], ['loft', 'Lofts'], ['storage-other-modules', 'Storage and living'], ['vanity', 'Vanity'],
  ['presets', 'Presets'], ['ceiling', 'Ceilings and panelling'], ['surfaces', 'Paint and wallpaper'], ['site-work', 'Site work'], ['furniture', 'Furniture'],
  ['appliances', 'Appliances'], ['miscellaneous-hardware', 'Other'],
];
const sectionOf = (code: string) => SECTIONS.find(([k]) => code === k || code.startsWith(`${k}.`))?.[0] ?? 'miscellaneous-hardware';
const FOCUS_ICON: Record<string, string> = { hinge: 'Hinge', runner: 'Runner', handle: 'Handle', knob: 'Knob', gola: 'Gola', glass: 'Glass' };
type Filter = 'all' | 'not_used' | 'barely' | 'flight' | 'off';
type View = 'groups' | 'list' | 'check' | 'feed';

function Tile({ s, onOpen, onCheck, row }: { s: CtlSku; onOpen: () => void; onCheck: (to: CtlState) => void; row: LibraryRow | undefined }) {
  const building = row && row.latest_state !== 'published' ? row : undefined;
  const [menu, setMenu] = useState(false);
  return (
    <div className={`cat-tile ${s.state} ${s.flag ?? ''}`}>
      {!LOOK && <PickBox refId={`sku:${s.code}`} label={s.code} />}
      <button className="cat-tile-main" onClick={onOpen} title={LOOK ? s.name : `${s.name}: ${s.usage.projects} projects in six months`}>
        {row ? <SkuThumb row={row} live small /> : s.thumbnail ? <img src={s.thumbnail} alt="" loading="lazy" /> : <span className="ct-noimg" />}
        <span className="cat-tile-code">{s.code}</span>
        <span className="cat-tile-name">{s.name.split(',')[0].replace(/\s*\([^)]*\)\s*$/, '')}</span>
        {LOOK ? <span className="cat-tile-use">{s.price ? inr(s.price) : ''}</span>
          : <span className="cat-tile-use"><Spark months={s.usage.months} /> {s.usage.projects}{s.usage.in_flight ? ` · ${s.usage.in_flight} in flight` : ''}</span>}
        <span className="cat-tile-chips">
          <UseChip state={s.state} flag={s.flag} because={s.because_label} />
          {building && <span className={`badge state-${building.latest_state}`} title="A newer version is being made or checked">v{building.latest_version_no} {STATE_LABEL[building.latest_state]}</span>}
          {s.closeups.length > 0 && <span className="cat-3d" title={`In 3D: ${s.closeups.map((c) => FOCUS_ICON[c]).join(', ')}`}>3D</span>}
        </span>
      </button>
      {!LOOK && <button className="cat-tile-more" aria-label={`Switch ${s.code}`} onClick={() => setMenu(!menu)}>⋯</button>}
      {!LOOK && menu && (
        <div className="cat-menu" onMouseLeave={() => setMenu(false)}>
          {s.state === 'live' && <button onClick={() => { setMenu(false); onCheck('closed_new'); }}>Close to new designs…</button>}
          {s.state !== 'discontinued' && <button onClick={() => { setMenu(false); onCheck('discontinued'); }}>Discontinue…</button>}
          {s.state !== 'live' && <button onClick={() => { setMenu(false); onCheck('live'); }}>Put it back…</button>}
          <button onClick={() => { setMenu(false); onOpen(); }}>Details</button>
        </div>
      )}
    </div>
  );
}

/** The catalogue: every SKU by category and group (the SKUs that can stand in for one another), with how much each is
 *  used and its state; any SKU opens in the item panel, and switches from its tile. Also the model check and the feed. */
export function Products() {
  const { ov, error, open, source, setSource, focus, setFocus, picked, pickAll } = useOverview();
  const { hideGone, setHideGone } = useApp();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [lib, setLib] = useState<Map<string, LibraryRow>>(new Map());
  const section = params.get('s') ?? 'kitchen';
  const view = (params.get('view') as View) ?? 'groups';
  const set = (k: string, v: string | null) => { const p = new URLSearchParams(params); if (v) p.set(k, v); else p.delete(k); setParams(p, { replace: true }); };
  useEffect(() => { api.library({}).then((r) => setLib(new Map(r.filter((x) => x.live_version_no != null).map((x) => [x.code, x])))).catch(() => undefined); }, []);

  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const pass = (s: CtlSku) => (!focus || focus.refs.has(`sku:${s.code}`))
    && (filter === 'all' || (filter === 'off' ? s.state !== 'live' : filter === 'flight' ? s.usage.in_flight > 0 : s.flag === filter))
    && words.every((w) => `${s.code} ${s.name} ${s.group_label} ${s.category_name}`.toLowerCase().includes(w));
  const searching = words.length > 0 || !!focus || filter !== 'all';
  // Hide discontinued: only what is live today, open to new designs or closed to them (kept in saved designs)
  const all = useMemo(() => (ov?.skus ?? []).filter((s) => !hideGone || s.state !== 'discontinued'), [ov, hideGone]);
  const gone = (ov?.skus ?? []).filter((s) => s.state === 'discontinued').length;
  const skus = useMemo(() => all.filter(pass), [all, q, filter, focus]);   // eslint-disable-line react-hooks/exhaustive-deps
  const bySection = useMemo(() => {
    const m = new Map<string, CtlSku[]>();
    for (const s of all) m.set(sectionOf(s.category_code), [...(m.get(sectionOf(s.category_code)) ?? []), s]);
    return m;
  }, [all]);
  const inView = searching ? skus : skus.filter((s) => sectionOf(s.category_code) === section);
  const cats = [...new Map(inView.map((s) => [s.category_code, s.category_name])).entries()];
  const live = all.filter((s) => s.state === 'live');

  return (
    <div className="page wide cat-page">
      <div className="cat-head">
        <div>
          <h1><span className="live-mark" aria-hidden="true" />Catalogue</h1>
          <p className="muted">{LOOK ? `${live.length} live SKUs. Open one for what it is made of, its finishes and what can replace it.`
            : `${live.length} live SKUs.${hideGone && gone ? ` ${gone.toLocaleString('en-IN')} discontinued hidden.` : ''} Open one for its parts, swaps and history.`}</p>
        </div>
        {!LOOK && <div className="cat-head-side">
          <SyncBar compact />
          <label className={`usage-pill ${ov?.simulated ? 'sim' : ''}`}
            title={ov?.simulated ? `Usage is simulated: ${ov.totals.projects} made-up projects over six months to ${day(ov.as_of)}, until HomeLane's order lines are connected. Never quote these numbers. Everything else is the real catalogue.` : "Usage from HomeLane's own data and the test journeys only"}>
            Usage
            <select value={source} onChange={(e) => setSource(e.target.value as typeof source)} aria-label="Usage from">
              <option value="sim">Simulated book</option>
              <option value="data">HomeLane and test data</option>
            </select>
          </label>
        </div>}
      </div>
      {error && <p className="error-text">{error}</p>}

      <div className="cat-toolbar">
        <input className="cat-search" placeholder="Search code, name or type" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        <div className="seg" role="group" aria-label="Show">
          {((LOOK ? [['all', 'All'], ['off', 'Closed to new designs']] : [['all', 'All'], ['not_used', 'Not used'], ['barely', 'Barely used'], ['flight', 'In flight'], ['off', 'Switched off']]) as [Filter, string][]).map(([k, l]) =>
            <button key={k} className={`chip small ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}{ov && k !== 'all' ? <span className="muted"> {all.filter((s) => (k === 'off' ? s.state !== 'live' : k === 'flight' ? s.usage.in_flight > 0 : s.flag === k)).length}</span> : null}</button>)}
        </div>
        {!LOOK && <button className={`chip small ${hideGone ? 'on' : ''}`} aria-pressed={hideGone} onClick={() => setHideGone(!hideGone)}
          title="Hide every discontinued SKU across SKU Creator (search, groups, templates, shades too): only what is live today, open to new designs or closed to them">
          Hide discontinued{ov ? <span className="muted"> {gone}</span> : null}</button>}
        <span style={{ flex: 1 }} />
        <div className="seg" role="group" aria-label="View">
          {([['groups', 'Grid'], ['list', 'List']] as [View, string][]).map(([k, l]) =>
            <button key={k} className={`chip small ${view === k ? 'on' : ''}`} onClick={() => set('view', k === 'groups' ? null : k)}>{l}</button>)}
        </div>
        {!LOOK && ov && (view === 'groups' || view === 'list') && (searching ? skus : inView).length > 0 && (
          <button className="link-btn small" onClick={() => pickAll((view === 'list' ? skus.slice(0, 500) : searching ? skus : inView).map((s) => `sku:${s.code}`))}
            title="Pick every SKU shown, to close, discontinue or put them back in one go">Pick all shown ({(view === 'list' ? skus.slice(0, 500) : searching ? skus : inView).length})</button>
        )}
        {!LOOK && <span className="cat-tools small">
          <button className={`link-btn small ${view === 'check' ? 'on' : ''}`} onClick={() => set('view', 'check')}>Model check</button>
          <button className={`link-btn small ${view === 'feed' ? 'on' : ''}`} onClick={() => set('view', 'feed')}>Feed</button>
        </span>}
      </div>
      {focus && <div className="ct-only small">Showing: {focus.title} <button className="link-btn small" onClick={() => setFocus(null)}>Show all</button></div>}

      {!LOOK && view === 'check' ? <ModelCheck q={q} /> : !LOOK && view === 'feed' ? <CatalogueFeed line="" q={q} /> : !ov ? <p className="muted">{LOOK ? 'Loading the catalogue…' : 'Working it out: costing every live SKU, reading the book…'}</p> : (
        <div className={view === 'groups' ? 'cat-layout' : ''}>
          {view === 'groups' && (
            <nav className="cat-rail" aria-label="Sections">
              <div className="cat-rail-stats small">
                {CATALOGUE_LINES.map((l) => <span key={l}><b>{live.filter((s) => catalogueOf(s.kind as never) === l).length}</b> {CATALOGUE_INFO[l].label}</span>)}
              </div>
              {SECTIONS.filter(([k]) => bySection.has(k)).map(([k, label]) => {
                const list = bySection.get(k)!, flagged = list.filter((s) => s.flag).length, off = list.filter((s) => s.state !== 'live').length;
                return (
                  <button key={k} className={`cat-rail-item ${!searching && section === k ? 'on' : ''}`} onClick={() => { setFocus(null); setQ(''); setFilter('all'); set('s', k); }}>
                    <span>{label}</span><span className="cat-rail-n">{list.length}</span>
                    {!LOOK && (flagged > 0 || off > 0) && <span className="cat-rail-sub">{flagged ? `${flagged} to review` : ''}{flagged && off ? ' · ' : ''}{off ? `${off} off` : ''}</span>}
                  </button>
                );
              })}
            </nav>
          )}
          <div className="cat-main">
            {view === 'list' ? (
              <table className="ct-table">
                <thead><tr>{!LOOK && <th aria-label="Pick" />}<th>SKU</th><th>Group</th><th className="num">Price</th>{!LOOK && <><th className="num">Projects</th><th>Six months</th><th className="num">In flight</th><th>Last used</th></>}<th>State</th></tr></thead>
                <tbody>{skus.slice(0, 500).map((s) => (
                  <tr key={s.code} onClick={() => open(`sku:${s.code}`)} className={`${s.state !== 'live' ? 'off' : ''} ${picked.has(`sku:${s.code}`) ? 'picked' : ''}`}>
                    {!LOOK && <td className="pick-cell"><PickBox refId={`sku:${s.code}`} label={s.code} /></td>}
                    <td><div className="ct-sku">{s.thumbnail ? <img src={s.thumbnail} alt="" loading="lazy" /> : <span className="ct-noimg" />}<div><b className="mono">{s.code}</b><div className="small muted">{s.name.split(',')[0]}</div></div></div></td>
                    <td className="small">{s.group_label}</td><td className="num small">{inr(s.price)}</td>
                    {!LOOK && <><td className="num">{s.usage.projects}</td><td><Spark months={s.usage.months} /></td><td className="num">{s.usage.in_flight || ''}</td>
                    <td className="small">{day(s.usage.last)}</td></>}<td><UseChip state={s.state} flag={s.flag} because={s.because_label} /></td>
                  </tr>))}</tbody>
              </table>
            ) : (
              <>
                {searching && <p className="small muted">{skus.length} match, across every section.</p>}
                {!inView.length && <div className="card empty"><h2>Nothing matches</h2><p>{LOOK ? 'Try another word, or All.' : 'Drafts and SKUs waiting for a Category check are under In progress.'}</p></div>}
                {cats.map(([code, name]) => {
                  const inCat = inView.filter((s) => s.category_code === code);
                  // one even grid, by type then width (the group order); fillers, cut to the gap on site, last
                  const order = new Map(ov.groups.filter((g) => g.category_code === code)
                    .sort((a, b) => Number(a.key.endsWith('|filler')) - Number(b.key.endsWith('|filler')) || a.label.localeCompare(b.label, 'en', { numeric: true }))
                    .map((g, i) => [g.key, i]));
                  const tiles = [...inCat].sort((a, b) => (order.get(a.group) ?? 999) - (order.get(b.group) ?? 999) || a.code.localeCompare(b.code, 'en', { numeric: true }));
                  return (
                    <section key={code} className="cat-section">
                      <h2>{name} <span className="cat-count">{inCat.length}</span></h2>
                      <div className="cat-grid">
                        {tiles.map((s) => <Tile key={s.code} s={s} row={lib.get(s.code)} onOpen={() => open(`sku:${s.code}`)} onCheck={(to) => open(`sku:${s.code}`, { check: to })} />)}
                      </div>
                    </section>
                  );
                })}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export { StateChip };
