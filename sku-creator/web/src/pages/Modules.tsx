// The module library: every module the design platform defines (the Nucleus
// export). Pick one, set its size inside the module's own range, and build a
// SKU from it: carcass, fronts, cut list and drilling come with it. No AI.

import { Spark, UseChip } from '../catalogue/bits';
import { useOverview } from '../catalogue/context';
import { buildGeometry, costSku, counterTopOf, cutList, cutListContext, drilling, elevationSvg, formatINR, hasCutList, MARKET_RATES, planSvg, type GeometryIR } from '@sku/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../app';
import { modulesApi, moduleSpecOf, type LibraryModule, type LibraryModuleDetail } from '../lib/api';
import { makeColorFor, useMeta } from '../lib/meta';
import { Viewer3D } from '../three/Viewer3D';

const BRANDS: [string, string][] = [['HOMELANE', 'HomeLane'], ['LUXE', 'Luxe'], ['DC', 'DesignCafe'], ['DOOWUP', 'Doowup'], ['DEALER', 'Dealer'], ['', 'All brands']];
const PAGE = 60;
const SHADES = { shutter: 'laminate-solid-textured', carcass: 'prelam-frosty-white' };

type Size = { width_mm: number; height_mm: number; depth_mm: number };

const clamp = (v: number, lo: number | null, hi: number | null) => Math.min(hi ?? v, Math.max(lo ?? v, v));
function defaultSize(m: LibraryModule): Size {
  const tall = m.flags.tall || /tall/i.test(m.module_class);
  return {
    width_mm: m.flags.corner ? m.max_w ?? 950 : clamp(600, m.min_w, m.max_w),
    height_mm: clamp(tall ? 2100 : 720, m.min_h, m.max_h),
    depth_mm: m.max_d ?? m.min_d ?? 560,
  };
}
const range = (lo: number | null, hi: number | null) => (lo == null && hi == null ? '-' : lo === hi ? `${lo}` : `${lo}-${hi}`);

function build(m: LibraryModule, size: Size, ownTop = false): GeometryIR | null {
  return buildGeometry({ generator_key: 'nucleus.module@1', parameters: [], geometry: { module: { ...moduleSpecOf(m), ...(ownTop ? { own_top: true } : {}) } } }, size);
}

function Thumb({ m }: { m: LibraryModule }) {
  const meta = useMeta();
  const svg = useMemo(() => {
    const ir = build(m, defaultSize(m));
    return ir ? elevationSvg(ir, { colorFor: makeColorFor(meta, SHADES), showDims: false, caption: '' }) : '';
  }, [m, meta]);
  return <div className="mod-thumb" dangerouslySetInnerHTML={{ __html: svg }} />;
}

function SizeInput({ label, value, lo, hi, step, onChange }: { label: string; value: number; lo: number | null; hi: number | null; step: number | null; onChange: (v: number) => void }) {
  const fixed = lo != null && hi != null && lo === hi;
  return (
    <label className="mod-size">
      <span>{label} <span className="muted small">{fixed ? `${lo} mm, fixed` : `${lo}-${hi} mm${step && step > 1 ? `, steps of ${step}` : ''}`}</span></span>
      <span className="row" style={{ gap: 8, alignItems: 'center' }}>
        <input type="range" min={lo ?? 0} max={hi ?? 3000} step={step ?? 1} value={value} disabled={fixed} onChange={(e) => onChange(Number(e.target.value))} />
        <input type="number" className="num" min={lo ?? 0} max={hi ?? 3000} step={step ?? 1} value={value} disabled={fixed}
          onChange={(e) => onChange(Number(e.target.value))} onBlur={(e) => onChange(clamp(Number(e.target.value), lo, hi))} />
      </span>
    </label>
  );
}

function Detail({ id, onClose }: { id: number; onClose: () => void }) {
  const meta = useMeta();
  const nav = useNavigate();
  const { notify, hideGone } = useApp();
  const { ov, open } = useOverview();
  const [m, setM] = useState<LibraryModuleDetail | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  const [view, setView] = useState<'3d' | 'elevation' | 'plan'>('3d');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  // a kitchen base unit made for another room closes with its own counter top (ModuleSpec.own_top)
  const [ownTop, setOwnTop] = useState(false);
  // which of the module's front layouts (the library lists some modules in several: plain, aluminium frame, wooden ...)
  const [combo, setCombo] = useState<string | undefined>(undefined);
  useEffect(() => { setCombo(undefined); }, [id]);

  useEffect(() => {
    setM(null);
    modulesApi.get(id, combo).then((d) => { setM(d); setSize(defaultSize(d)); setName(''); setOwnTop(false); }).catch((e) => notify(e.message, 'error'));
  }, [id, combo, notify]);

  const kitchenTop = useMemo(() => !!(m && counterTopOf(moduleSpecOf(m))), [m]);
  const ir = useMemo(() => (m && size ? build(m, size, ownTop && kitchenTop) : null), [m, size, ownTop, kitchenTop]);
  const colorFor = useMemo(() => makeColorFor(meta, SHADES), [meta]);
  // the price a SKU of this module starts with: typical market rates on its own cut list
  const price = useMemo(() => {
    if (!ir || !hasCutList(ir)) return null;
    const slots = [{ slot_key: 'carcass', substrate_code: 'bwr-plywood', default_shade_code: SHADES.carcass }, { slot_key: 'shutter', substrate_code: null, default_shade_code: SHADES.shutter }];
    return costSku(ir, cutList(ir, cutListContext(meta, slots)), drilling(ir), MARKET_RATES);
  }, [ir, meta]);
  if (!m || !size || !ir) return <div className="card mod-detail"><p className="muted" style={{ padding: 16 }}>Loading module...</p></div>;

  const svg = view === 'elevation' ? elevationSvg(ir, { colorFor }) : view === 'plan' ? planSvg(ir, { colorFor }) : '';
  const create = async () => {
    setBusy(true);
    try {
      const r = await modulesApi.createSku(m.id, { ...size, front_combo: m.front_combo, ...(name.trim() ? { name: name.trim() } : {}), ...(ownTop && kitchenTop ? { own_top: true, category_code: 'storage-other-modules' } : {}) });
      notify(`Created ${r.code}`);
      nav(`/sku/${r.sku_id}`);
    } catch (e) { notify((e as Error).message, 'error'); }
    finally { setBusy(false); }
  };

  return (
    <div className="card mod-detail">
      <div className="section">
        <div className="row" style={{ alignItems: 'center', gap: 8 }}>
          <span className="code mono">{m.code}</span>
          <span className="badge">{m.module_class}</span>
          {m.flags.gola && <span className="badge state-published">Gola</span>}
          {m.flags.corner && <span className="badge">Corner</span>}
          <span className="spacer" />
          <button className="btn small ghost" onClick={onClose} aria-label="Close">Close</button>
        </div>
        <h2 style={{ margin: '6px 0 2px' }}>{m.name}</h2>
        <div className="small muted">{m.construction} · {m.layout} · fronts {m.front_combo}</div>
        {m.layouts?.length > 1 && (
          <div className="seg" role="group" aria-label="Front layout" style={{ marginTop: 8, flexWrap: 'wrap' }}>
            {m.layouts.map((l, i) => (
              <button key={l.combo} className={`chip small ${l.combo === m.front_combo ? 'on' : ''}`} aria-pressed={l.combo === m.front_combo} onClick={() => setCombo(l.combo)}
                title={`${l.fronts || l.layout}${i === 0 ? ' (the library\'s first)' : ''}`}>{l.combo}</button>))}
          </div>
        )}
      </div>
      {(() => {
        // the SKUs made from this module in this layout: their use and state, and the switch, as in the catalogue
        const made = (ov?.skus ?? []).filter((s) => s.module_id === m.id && (!s.module_combo || s.module_combo === m.front_combo) && (!hideGone || s.state !== 'discontinued'));
        return (
          <div className="section mod-made">
            <h3>In the catalogue {ov && <span className="small muted">{made.length ? `${made.length} SKU${made.length === 1 ? '' : 's'} made from it` : 'no live SKU made from it yet'}</span>}</h3>
            {made.length > 0 && (
              <div className="cat-tiles">{made.map((s) => (
                <div key={s.code} className={`cat-tile ${s.state} ${s.flag ?? ''}`}>
                  <button className="cat-tile-main" onClick={() => open(`sku:${s.code}`)}>
                    {s.thumbnail ? <img src={s.thumbnail} alt="" loading="lazy" /> : <span className="ct-noimg" />}
                    <span className="cat-tile-code">{s.code}</span>
                    <span className="cat-tile-use"><Spark months={s.usage.months} /> {s.usage.projects}{s.usage.in_flight ? ` · ${s.usage.in_flight} in flight` : ''}</span>
                    <span className="cat-tile-chips"><UseChip state={s.state} flag={s.flag} because={s.because_label} /></span>
                  </button>
                  <div className="mod-made-acts">
                    {s.state === 'live' ? <button className="link-btn small" onClick={() => open(`sku:${s.code}`, { check: 'discontinued' })}>Discontinue…</button>
                      : <button className="link-btn small" onClick={() => open(`sku:${s.code}`, { check: 'live' })}>Continue it…</button>}
                    {s.state === 'live' && <button className="link-btn small" onClick={() => open(`sku:${s.code}`, { check: 'closed_new' })}>Close to new…</button>}
                  </div>
                </div>))}</div>
            )}
          </div>
        );
      })()}
      <div className="tabs">
        {(['3d', 'elevation', 'plan'] as const).map((v) => <button key={v} className={`tab ${view === v ? 'on' : ''}`} onClick={() => setView(v)}>{v === '3d' ? '3D' : v === 'elevation' ? 'Elevation' : 'Plan'}</button>)}
      </div>
      <div className="stage" style={{ height: 320 }}>
        <div style={{ display: view === '3d' ? 'block' : 'none', width: '100%', height: '100%' }}>
          <Viewer3D ir={ir} colorFor={colorFor} fitKey={`${m.id}|${Math.round(size.width_mm / 300)}|${Math.round(size.height_mm / 300)}`} />
        </div>
        {view !== '3d' && <div className="svg-view" dangerouslySetInnerHTML={{ __html: svg }} />}
      </div>
      <div className="section mod-sizes">
        <SizeInput label="Width" value={size.width_mm} lo={m.min_w} hi={m.max_w} step={m.steps.w} onChange={(v) => setSize({ ...size, width_mm: v })} />
        <SizeInput label="Height" value={size.height_mm} lo={m.min_h} hi={m.max_h} step={m.steps.h} onChange={(v) => setSize({ ...size, height_mm: v })} />
        <SizeInput label="Depth" value={size.depth_mm} lo={m.min_d} hi={m.max_d} step={m.steps.d} onChange={(v) => setSize({ ...size, depth_mm: v })} />
        <label className="mod-size"><span>Name <span className="muted small">optional</span></span>
          <input value={name} placeholder={`${m.name}${(m.layout_code ?? m.code) !== m.code ? `, ${m.fronts.map((f) => f.name).filter((n, i, a) => a.indexOf(n) === i && !/no shutter/i.test(n)).join(' and ').toLowerCase()}` : ''}${ownTop && kitchenTop ? ', with its own top' : ''} (${m.layout_code ?? m.code})`} onChange={(e) => setName(e.target.value)} />
        </label>
        {kitchenTop && (
          <label className="row small" style={{ gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={ownTop} onChange={(e) => setOwnTop(e.target.checked)} />
            <span>For another room: its own counter top in the shutter finish (a sideboard, a TV console), filed under Storage and other modules. In the kitchen it stands open under the kitchen counter.</span>
          </label>
        )}
        {price && (
          <div className="mod-price">
            <b>Indicative MRP {formatINR(price.mrp)}</b>{price.per_rft != null && <span> · {formatINR(price.per_rft)}/rft</span>}
            <span className="small muted"> · material {formatINR(price.material)} + fabrication {formatINR(price.fabrication)}, x {price.multiplier}, incl GST</span>
            {price.check && <div className={`small ${price.check.ok ? 'muted' : 'warn-text'}`}>{price.check.label}: {price.check.detail}</div>}
            <div className="small muted">Typical Indian market rates, October 2026 (laminate fronts on HDHMR, BWR ply carcass). The SKU starts with this rate, flagged to confirm; its Costing tab shows every line and source.</div>
          </div>
        )}
        <div className="row" style={{ gap: 8, alignItems: 'center', marginTop: 4 }}>
          <button className="btn primary" disabled={busy || !m.enabled} onClick={create}>{busy ? 'Creating...' : 'Create a draft SKU'}</button>
          <span className="small muted">Opens it in the editor with its cut list and drilling.</span>
        </div>
        {ir.notes && ir.notes.length > 1 && <ul className="cut-notes" style={{ marginTop: 10 }}>{ir.notes.slice(1).map((n, i) => <li key={i}>{n}</li>)}</ul>}
      </div>
      <div className="section">
        <details>
          <summary className="small"><b>Fronts</b> · {m.fronts.length} rows from the library</summary>
          <table className="tbl cut-table">
            <thead><tr><th>Front</th><th>Type</th><th>Width</th><th>Height</th><th>X</th><th>Z</th></tr></thead>
            <tbody>{m.fronts.map((f, i) => <tr key={i}><td>{f.name}</td><td className="mono">{f.type}</td><td className="mono">{f.w}</td><td className="mono">{f.h}</td><td className="mono">{f.x}</td><td className="mono">{f.z}</td></tr>)}</tbody>
          </table>
        </details>
        {m.accessories.length > 0 && (
          <details>
            <summary className="small"><b>Accessories that fit</b> · {m.accessories.length}</summary>
            <ul className="small mod-acc">{m.accessories.slice(0, 80).map((a) => <li key={a.id}>{a.name}{a.make ? ` · ${a.make}` : ''}{a.data.CabinetMinWidth ? ` · cabinet W ${a.data.CabinetMinWidth}-${a.data.CabinetMaxWidth}` : ''}</li>)}</ul>
          </details>
        )}
        <p className="small muted" style={{ margin: '8px 0 0' }}>From the Nucleus module library{m.exported ? `, export of ${m.exported}` : ''}. Brands: {m.brands.join(', ') || 'none'}. Sizes outside the module's range are refused.</p>
      </div>
    </div>
  );
}

export function Modules() {
  const [search, setSearch] = useSearchParams();
  const { notify } = useApp();
  const q = search.get('q') ?? '';
  const brand = search.get('brand') ?? 'HOMELANE';
  const cls = search.get('class') ?? '';
  const picked = Number(search.get('m')) || null;
  const [text, setText] = useState(q);
  const [rows, setRows] = useState<LibraryModule[] | null>(null);
  const [total, setTotal] = useState(0);
  const [classes, setClasses] = useState<{ module_class: string; count: number }[]>([]);
  const [status, setStatus] = useState<Awaited<ReturnType<typeof modulesApi.status>> | null>(null);
  const [offset, setOffset] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const set = (k: string, v: string | null) => {
    const n = new URLSearchParams(search);
    if (v) n.set(k, v); else n.delete(k);
    setSearch(n, { replace: true });
  };

  useEffect(() => { modulesApi.status().then(setStatus).catch(() => undefined); }, []);
  useEffect(() => { modulesApi.classes(brand || undefined).then(setClasses).catch(() => setClasses([])); }, [brand]);
  useEffect(() => {
    setOffset(0);
    modulesApi.search({ q, brand: brand || undefined, module_class: cls || undefined, limit: PAGE })
      .then((r) => { setRows(r.rows); setTotal(r.total); }).catch((e) => notify(e.message, 'error'));
  }, [q, brand, cls, notify]);
  const more = () => {
    const next = offset + PAGE;
    modulesApi.search({ q, brand: brand || undefined, module_class: cls || undefined, limit: PAGE, offset: next })
      .then((r) => { setRows((x) => [...(x ?? []), ...r.rows]); setOffset(next); }).catch((e) => notify(e.message, 'error'));
  };

  const empty = status && !status.last;
  return (
    <div className={`modules-layout ${picked ? 'picked' : ''}`}>
      <div className="card mod-list">
        <div className="section">
          <h1 style={{ margin: 0 }}>Module templates <span className="badge source-tag">Source · not live</span></h1>
          <p className="small muted" style={{ margin: '2px 0 10px' }}>
            The design platform's module definitions (Nucleus): where made-to-measure SKUs start, not the catalogue customers see. Pick one, size it and create a draft SKU with its carcass, fronts, cut list and drilling. It reaches the <a href="/live">live catalogue</a> only after the system check and a Category check.
            {status?.last && <> {status.last.counts.modules?.toLocaleString('en-IN')} templates, export of {status.last.exported_on}.</>}
          </p>
          {empty && <div className="readonly-note review" style={{ margin: '0 0 10px' }}>The library is empty. Put the Nucleus export at <code>{status!.dir}</code> or set <code>SKU_NUCLEUS_DIR</code>, then restart.</div>}
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <input className="grow" value={text} placeholder='Search: "base 2 drawer", "gola wall lift up", B2DR' autoFocus
              onChange={(e) => { setText(e.target.value); clearTimeout(timer.current); const v = e.target.value; timer.current = setTimeout(() => set('q', v.trim() || null), 250); }} />
            <select value={brand} onChange={(e) => set('brand', e.target.value || null)} aria-label="Brand">
              {BRANDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            <select value={cls} onChange={(e) => set('class', e.target.value || null)} aria-label="Module class" style={{ maxWidth: 260 }}>
              <option value="">All classes</option>
              {classes.map((c) => <option key={c.module_class} value={c.module_class}>{c.module_class} ({c.count})</option>)}
            </select>
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>{rows ? `${total.toLocaleString('en-IN')} module${total === 1 ? '' : 's'}` : 'Loading...'}</div>
        </div>
        <div className="mod-grid">
          {rows?.map((m) => (
            <button key={m.id} className={`mod-card ${picked === m.id ? 'on' : ''}`} onClick={() => set('m', String(m.id))}>
              <Thumb m={m} />
              <span className="mod-meta">
                <span className="mono small">{m.code}</span>
                <b>{m.name}</b>
                <span className="small muted">{m.layout}</span>
                <span className="small muted">W {range(m.min_w, m.max_w)} · H {range(m.min_h, m.max_h)} · D {range(m.min_d, m.max_d)}</span>
              </span>
            </button>
          ))}
        </div>
        {rows && rows.length < total && <div className="section"><button className="btn small" onClick={more}>Show more</button></div>}
      </div>
      {picked && <div className="sticky"><Detail id={picked} onClose={() => set('m', null)} /></div>}
    </div>
  );
}
