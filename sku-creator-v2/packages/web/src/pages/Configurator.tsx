// Configurator (PD, 7 Nov 2026: "configures a module based on what's allowed and what's available"): any live item,
// every option V2 holds for it (Nucleus's dump for a module, the HomeLane Store for a store item), priced as it changes,
// with the bill line by line. An option the dump doesn't allow or can't price shows the rule that says why, and is not
// picked. A configuration is kept in the address: copy it, and it opens the same anywhere on this Mac.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ask, BASE_AT, get, post, pricesAt, type BoqLine, type Configuration, type ConfShade } from '../api';
import { Chip, Empty, ErrorLine, inr, Loading, num, PageHead, Stat, useData, useMe, useToast } from '../ui';
import { Canvas, GROUP, ORDER, type CanvasApi, type Part, type Sheet } from '../canvas';
import { ModuleAgent } from './ModuleAgent';
import { useAtPrice } from '../prices';

interface Row { sku_id: string; code: string; name: string; category: string; price: number | null; basis: string | null; kind: string | null; closed?: { why: string } | null }
/** what is picked, as the address keeps it: p.<setting>, s.<slot>, t.<size>'s steps tried, and the product, drawer system,
 *  city and version */
export interface Pick { on?: string; product?: string; drawer?: string; city?: string; /** a version not live yet (a draft, on Drawings) */ version?: string; params: Record<string, string>; picks: Record<string, string>; steps?: Record<string, string> }

export const parse = (s?: string): Pick => {
  const st: Pick = { params: {}, picks: {} };
  for (const [k, v] of new URLSearchParams(s ?? '')) {
    if (k.startsWith('p.')) st.params[k.slice(2)] = v;
    else if (k.startsWith('s.')) st.picks[k.slice(2)] = v;
    else if (k.startsWith('t.')) (st.steps ??= {})[k.slice(2)] = v;
    else if (k === 'on' || k === 'product' || k === 'drawer' || k === 'city' || k === 'version') st[k] = v;
  }
  return st;
};
export const encode = (st: Pick) => {
  const q = new URLSearchParams();
  for (const k of ['on', 'product', 'drawer', 'city', 'version'] as const) if (st[k]) q.set(k, st[k]!);
  for (const [k, v] of Object.entries(st.params)) q.set(`p.${k}`, v);
  for (const [k, v] of Object.entries(st.picks)) q.set(`s.${k}`, v);
  for (const [k, v] of Object.entries(st.steps ?? {})) q.set(`t.${k}`, v);
  return q.toString();
};
/** the address of an item at a setting, on the Configurator or the Drawings */
export const hashOf = (sku: string | null, st?: Pick, page = 'configure') => {
  const qs = st ? encode(st) : '';
  return `#/${page}${sku ? `/${encodeURIComponent(sku)}${qs ? `/${encodeURIComponent(qs)}` : ''}` : ''}`;
};
const go = (sku: string | null, st?: Pick, page = 'configure') => { location.hash = hashOf(sku, st, page); };
// a setting as the engine takes it: a size is a number, a choice its value
export const asValue = (v: string) => (v === 'true' ? true : v === 'false' ? false : v !== '' && Number.isFinite(Number(v)) ? Number(v) : v);

/** The setting as the API reads it: the version, product, drawer system and city, and the sizes and picks as JSON. */
export const settingQuery = (st: Pick) => ({
  // priced for the brand and city chosen in the top bar, unless the setting names its own city
  on: st.on, product: st.product, drawer: st.drawer, city: st.city ?? (pricesAt().city === BASE_AT.city ? undefined : pricesAt().city), brand: pricesAt().brand, version: st.version,
  params: Object.keys(st.params).length ? JSON.stringify(Object.fromEntries(Object.entries(st.params).map(([k, v]) => [k, asValue(v)]))) : undefined,
  picks: Object.keys(st.picks).length ? JSON.stringify(st.picks) : undefined,
  steps: Object.keys(st.steps ?? {}).length ? JSON.stringify(Object.fromEntries(Object.entries(st.steps!).map(([k, v]) => [k, Number(v)]))) : undefined,
});

/** Pick an item: every live one, found by code or name; it opens on the Configurator, or on the Drawings. */
export function Picker({ page = 'configure' }: { page?: string }) {
  const { data, error } = useData(() => get<{ version: string; rows: Row[] }>('/items'), []);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const rows = data?.rows ?? [];
  const cats = useMemo(() => { const c: Record<string, number> = {}; for (const r of rows) { const k = r.category.split('.')[0]; c[k] = (c[k] ?? 0) + 1; } return Object.entries(c).sort((a, b) => b[1] - a[1]); }, [rows]);
  const shown = rows.filter((r) => (!cat || r.category.split('.')[0] === cat) && (!q || `${r.code} ${r.name} ${r.category}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <div className="filters">
        <button className={`tab ${!cat ? 'on' : ''}`} onClick={() => setCat('')}>All</button>
        {cats.slice(0, 10).map(([c, n]) => <button key={c} className={`tab ${cat === c ? 'on' : ''}`} onClick={() => setCat(c)}>{c} <small>{n}</small></button>)}
        <input className="search" placeholder="Find a code or name" value={q} onChange={(e) => setQ(e.target.value)} autoFocus data-testid="conf-search" />
      </div>
      <ErrorLine error={error} />
      {!data && !error && <Loading what="Reading every live item" />}
      {data && !shown.length && <Empty>No item matches.</Empty>}
      {shown.length > 0 && (
        <div className="tablewrap">
          <table className="grid" data-testid="conf-items">
            <thead><tr><th>Code</th><th>Name</th><th>Category</th><th>Made from</th><th className="num">Price on {data!.version}</th><th /></tr></thead>
            <tbody>{shown.slice(0, 200).map((r) => (
              <tr key={r.sku_id} className="click" onClick={() => go(r.sku_id, undefined, page)} data-item={r.code}>
                <td className="mono strong">{r.code}</td><td>{r.name}</td><td className="small muted">{r.category}</td>
                <td className="small">{r.kind === 'nucleus.module@1' ? "Nucleus's dump" : /^HLS-/.test(r.code) ? 'HomeLane Store' : r.kind ?? ''}</td>
                <td className="num">{inr(r.price)}</td><td>{r.closed && <Chip tone="old" title={r.closed.why}>closed</Chip>}</td>
              </tr>
            ))}</tbody>
          </table>
          {shown.length > 200 && <p className="muted small">The first 200 of {shown.length.toLocaleString('en-IN')}: find to narrow.</p>}
        </div>
      )}
    </>
  );
}

/** A size: typed or slid, kept once it settles; its range and steps beside it, and why not where it isn't one. Its steps
 *  are a field of their own (PD, 8 Nov 2026: "a field to change the step jump"): another step is tried here, priced as
 *  it changes, and kept for the item, or every item like it, as a change set an approver passes. */
function SizeField({ s, onSet, onStep, onKeep, showSource }: { s: Configuration['options']['sizes'][number]; onSet: (v: string) => void; onStep: (v: string | null) => void; onKeep: (() => void) | null; showSource: boolean }) {
  const [v, setV] = useState(String(s.value));
  const [t, setT] = useState(String(s.step ?? ''));
  useEffect(() => setV(String(s.value)), [s.value]);
  useEffect(() => setT(String(s.step ?? '')), [s.step]);
  useEffect(() => { if (v === String(s.value) || v === '') return; const h = setTimeout(() => onSet(v), 450); return () => clearTimeout(h); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (t === String(s.step ?? '') || t === '' || !(Number(t) > 0)) return; const h = setTimeout(() => onStep(t), 450); return () => clearTimeout(h); }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  const unit = s.unit ? ` ${s.unit}` : '';
  const ranged = s.min != null && s.max != null && s.max > s.min;
  const stepper = /^(width|height|depth)_mm$/.test(s.key) && (ranged || !!s.own);
  return (
    <div className="conf-size" data-size={s.key}>
      <div className="row gap wrap">
        <b>{s.label}</b>
        <input type="number" value={v} min={s.min ?? undefined} max={s.max ?? undefined} step={s.step ?? undefined} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') onSet(v); }} aria-label={s.label} data-testid={`size-${s.key}`} />
        <span className="small muted">{s.min != null && s.max != null ? (s.min === s.max ? `one size, ${s.min}${unit}` : `${num(s.min, 1)} to ${num(s.max, 1)}${unit}${s.step ? ` at ${num(s.step, 1)}${unit}` : ''}`) : 'any'}; its own {String(s.default)}{unit}</span>
      </div>
      {stepper && (
        <div className="row gap wrap conf-steps">
          <span className="small">Steps of</span>
          <input type="number" className="sm" min={1} value={t} disabled={!!s.lock && !s.own} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && Number(t) > 0) onStep(t); }} aria-label={`${s.label} steps`} data-testid={`steps-${s.key}`} title={s.lock ? `Its steps stay its own: ${s.lock}` : 'Try another step: the sizes move on it, priced as they change'} />
          <span className="small muted">{s.unit ?? 'mm'}</span>
          {!s.lock && [5, 10, 25, 50, 100].filter((x) => x !== s.step && (s.own?.max ?? s.max ?? 0) - (s.own?.min ?? s.min ?? 0) >= x).map((x) => <button key={x} className="tab" onClick={() => onStep(String(x))} data-step={`${s.key}-${x}`}>{x}</button>)}
          {s.own && <><Chip tone="info" title={`Its own: ${s.own.min} to ${s.own.max} at ${s.own.step ?? 1}${unit}, ${String(s.own.default)}${unit} standard`}>trying {num(s.step ?? 0, 1)}{unit}, its own {num(s.own.step ?? 1, 1)}{unit}</Chip>
            <button className="ghost sm" onClick={() => onStep(null)}>Its own steps</button>
            {onKeep && !s.step_why && <button className="sm" onClick={onKeep} data-testid={`keep-${s.key}`}>Keep these steps</button>}</>}
          {s.lock && !s.own && s.lock !== 'one size' && <span className="small muted">Its steps stay its own: {s.lock}.</span>}
        </div>
      )}
      {s.step_why && <div className="conf-why">Steps: {s.step_why}</div>}
      {s.off_rule && <div className="conf-why">{s.off_rule}.</div>}
      {s.min != null && s.max != null && s.max > s.min && <input type="range" className="conf-range" min={s.min} max={s.max} step={s.step ?? 1} value={Number.isFinite(Number(v)) ? Number(v) : s.min} onChange={(e) => setV(e.target.value)} aria-label={`${s.label} slider`} />}
      {s.why && <div className="conf-why">Not made at {v}{unit}: {s.why}</div>}
      {s.source && showSource && <div className="small muted" title={s.source}>From {s.source.split(',')[0]}</div>}
    </div>
  );
}

/** A slot's finishes and shades: each shade Nucleus can price picked by a tap; one it can't, greyed with the rule. */
function SlotPicker({ s, onPick }: { s: Configuration['options']['slots'][number]; onPick: (code: string) => void }) {
  const own = s.finishes.find((f) => f.shades.some((x) => x.code === s.value))?.code ?? s.finishes[0]?.code;
  const [fin, setFin] = useState(own);
  const [q, setQ] = useState('');
  useEffect(() => setFin(own), [own]);
  const f = s.finishes.find((x) => x.code === fin) ?? s.finishes[0];
  const picked = s.finishes.flatMap((x) => x.shades).find((x) => x.code === s.value);
  const shades = (f?.shades ?? []).filter((x) => !q || x.name.toLowerCase().includes(q.toLowerCase()) || x.code.includes(q.toLowerCase()));
  // the same rule for many shades is said once
  const whys = Object.entries((f?.shades ?? []).filter((x) => x.why).reduce<Record<string, number>>((a, x) => ({ ...a, [x.why!]: (a[x.why!] ?? 0) + 1 }), {}));
  return (
    <div className="conf-slot" data-slot={s.key}>
      <div className="row gap wrap">
        <h4>{s.label}</h4>{s.board && <span className="small muted">on {s.board}</span>}
        {!s.in_bill && <Chip title="Nucleus's bill prices the front and the carcass">not in Nucleus's bill</Chip>}
        {picked && <span className="small"><span className="swatch" style={{ width: 12, height: 12, background: picked.hex ?? '#ddd' }} /> <b>{picked.name}</b>{s.value === s.own ? ' (its own)' : ''}{picked.why ? <Chip tone="old" title={picked.why}>{picked.state === 'closed' ? 'closed' : picked.state === 'discontinued' ? 'discontinued' : 'not priced'}</Chip> : null}</span>}
      </div>
      {picked?.note && <div className="small muted">{picked.note}</div>}
      <div className="filters">
        {s.finishes.map((x) => <button key={x.code} className={`tab ${x.code === f?.code ? 'on' : ''}`} onClick={() => setFin(x.code)} data-finish={x.code}>{x.name} <small>{x.priced == null ? x.shades.length : `${x.priced} of ${x.shades.length}`}</small></button>)}
        {(f?.shades.length ?? 0) > 24 && <input className="sm" placeholder="Find a shade" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a shade" />}
      </div>
      <div className="conf-shades">
        {shades.map((x: ConfShade) => (
          <button key={x.code} className={`conf-shade ${x.code === s.value ? 'on' : ''} ${x.why ? 'no' : ''}`} disabled={!!x.why && x.code !== s.value} title={x.why ?? x.note ?? x.code} onClick={() => onPick(x.code)} data-shade={x.code}>
            <span className="swatch" style={{ background: x.hex ?? '#e8e4dc' }} /><span>{x.name}</span>{x.code === s.own && <small>its own</small>}
          </button>
        ))}
      </div>
      {whys.map(([w, n]) => <div key={w} className="conf-why">{n} shade{n === 1 ? '' : 's'}: {w}</div>)}
      {f && f.closed > 0 && <div className="small muted">{f.closed} more closed to new designs, not offered (decision 19).</div>}
      {s.withheld.length > 0 && <div className="small muted">Taken off by rule: {s.withheld.map((w) => `${w.name} (${w.rule})`).join(', ')}.</div>}
      {s.added.length > 0 && <div className="small muted">Added by rule: {s.added.map((w) => `${w.finish} (${w.rule})`).join(', ')}.</div>}
    </div>
  );
}

/** Nucleus's bill (or the item's own), part by part: what each panel and each piece of hardware comes to. */
function Bill({ lines, total }: { lines: BoqLine[]; total: number | null }) {
  const costs = useMe().can('see.costs');
  const parts = useMemo(() => {
    const m = new Map<string, BoqLine[]>();
    // each panel its own part; the hardware together
    for (const l of lines) { const k = /^hardware \d+$/.test(l.part ?? '') ? 'Hardware' : l.part ?? l.group; m.set(k, [...(m.get(k) ?? []), l]); }
    return [...m];
  }, [lines]);
  if (!lines.length) return null;
  return (
    <div className="tablewrap">
      <table className="grid small" data-testid="conf-bill">
        <thead><tr><th>Part</th><th>Line</th><th className="num">Qty</th>{costs && <><th className="num">Rate</th><th className="num">Markup</th></>}<th className="num">Price</th></tr></thead>
        <tbody>
          {parts.flatMap(([part, ls]) => ls.map((l, i) => (
            <tr key={`${part}-${i}`} className={i === 0 ? 'conf-part' : ''}>
              <td>{i === 0 ? <b>{part}</b> : ''}</td><td>{l.item.replace(`${part}: `, '')}</td><td className="num">{num(l.qty, 3)} {l.unit}</td>
              {costs && <><td className="num">{inr(l.rate, true)}</td><td className="num">× {num(l.markup, 4)}</td></>}
              <td className="num">{inr(l.price, true)}</td>
            </tr>
          )))}
          <tr className="conf-total"><td colSpan={costs ? 5 : 3}><b>The price</b> <span className="muted small">{lines.length} lines, rounded as the bill rounds</span></td><td className="num"><b>{inr(total, true)}</b></td></tr>
        </tbody>
      </table>
    </div>
  );
}

/** A step tried, kept: for this item, or for every live item in its category, as one change set. What it would move is
 *  shown first; it goes to Approvals, where each item is checked against the rules and an approver passes it. */
function KeepSteps({ sku, size, code, category, onDone }: { sku: string; size: Configuration['options']['sizes'][number]; code: string; category: string; onDone: () => void }) {
  const [scope, setScope] = useState<'item' | 'category'>('item');
  const [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  const say = useToast();
  const body = { axis: size.key, step: size.step, scope };
  // a preview changes nothing, so the screens don't reload for it
  const { data: pv, error } = useData(() => ask<{ items: number; moved: number; examples: { code: string; from: string; to: string }[]; stays: Record<string, number> }>(`/items/${encodeURIComponent(sku)}/steps/preview`, body), [sku, size.key, size.step, scope]);
  const make = async () => {
    setBusy(true); setErr(null);
    try {
      const r = await post<{ set: number; items: number }>(`/items/${encodeURIComponent(sku)}/steps`, { ...body, reason: why.trim() || undefined });
      say(`Change set #${r.set} made, ${r.items} item${r.items === 1 ? '' : 's'}: check it and send it for approval on Approvals`);
      onDone();
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  return (
    <div className="conf-keep" data-testid="keep-steps">
      <div className="row gap wrap">
        <b>Keep {size.label.toLowerCase()} steps of {num(size.step ?? 0, 1)} {size.unit ?? 'mm'}</b>
        <button className={`tab ${scope === 'item' ? 'on' : ''}`} onClick={() => setScope('item')}>{code} only</button>
        <button className={`tab ${scope === 'category' ? 'on' : ''}`} onClick={() => setScope('category')} data-testid="keep-category" title="Only items on coarser steps move: one already on finer steps that hold these sizes stays">Every item in {category} on coarser steps</button>
      </div>
      <ErrorLine error={error ?? err} />
      {pv && <div className="small">{pv.moved} of {pv.items} item{pv.items === 1 ? '' : 's'} move{pv.moved === 1 ? 's' : ''}{pv.examples.length ? `: ${pv.examples.map((x) => `${x.code}, ${x.from}, becomes ${x.to}`).join('; ')}${pv.moved > pv.examples.length ? '; ...' : ''}` : ''}.
        {Object.keys(pv.stays).length > 0 && <span className="muted"> Stay as they are: {Object.entries(pv.stays).map(([w, n]) => `${n} ${w}`).join(', ')}.</span>}</div>}
      <div className="row gap wrap">
        <input className="grow" placeholder="Why (goes with the change set)" value={why} onChange={(e) => setWhy(e.target.value)} aria-label="Why" />
        <button onClick={make} disabled={busy || !pv?.moved} data-testid="keep-make">Make the change set</button>
        <button className="ghost" onClick={onDone}>Not now</button>
      </div>
      <div className="small muted">Each item is checked against the rules in the change set and goes in only when no worse; an approver passes it.</div>
    </div>
  );
}

/** a cut list's row, as the drawings give it (a role that sees factory files) */
interface CutRow { name: string; qty: number; length: number; width: number; thickness: number | null; board: string; finish: string; band: string; band_m?: number; inside: string | null }
/** a part's row in the cut list: by its name, else by its sizes either way round */
const cutOf = (p: Part, rows: CutRow[] | undefined) => {
  if (!rows?.length) return null;
  const n = p.name.toLowerCase(), near = (a: number, b: number) => Math.abs(a - b) <= 1;
  const sized = (r: CutRow) => ((near(r.length, p.length) && near(r.width, p.width)) || (near(r.length, p.width) && near(r.width, p.length))) && (r.thickness == null || !p.thickness || near(r.thickness, p.thickness));
  return rows.find((r) => r.name.toLowerCase() === n && sized(r)) ?? rows.find(sized) ?? null;
};

/** Every part of the model at this setting, tied to the canvas (PD, 9 Nov 2026: "The canvas and the dimensions should
 *  not be disconnected"): a row picks its part there, a part picked there lights its row, a double-click opens its large
 *  view. Its holes from its drill sheet, its board and edge band from the cut list, for a role that sees them. */
function Parts({ parts, sheets, cuts, sel, onPick, onOpen }: { parts: Part[]; sheets: Sheet[] | null; cuts: CutRow[] | undefined; sel: number | null; onPick: (k: number) => void; onOpen: (k: number) => void }) {
  const rows = useRef(new Map<number, HTMLTableRowElement>());
  useEffect(() => { if (sel != null) rows.current.get(sel)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [sel]);
  if (!parts.length) return null;
  const rank = (g: string) => { const i = ORDER.indexOf(g); return i < 0 ? 99 : i; };
  const sorted = [...parts].sort((a, b) => rank(a.group) - rank(b.group) || b.length * b.width - a.length * a.width);
  const sheetOf = (k: number) => sheets?.find((x) => x.k === k) ?? null;
  const boards = sorted.filter((p) => !['hardware', 'fitting', 'other'].includes(p.group));
  return (
    <details className="conf-parts" open data-testid="conf-parts">
      <summary><b>Parts</b> <span className="small muted">{boards.length} boards{sorted.length > boards.length ? `, ${sorted.length - boards.length} hardware and fittings` : ''}; click one to find it in the canvas, double-click for its large view</span></summary>
      <div className="tablewrap conf-parts-scroll">
        <table className="grid small">
          <thead><tr><th>Part</th><th>Kind</th><th className="num">Length</th><th className="num">Width</th><th className="num">Thick</th><th className="num">Holes</th>{cuts && <><th>Board</th><th>Edge band</th></>}<th>Where</th></tr></thead>
          <tbody>{sorted.map((p) => {
            const sh = sheetOf(p.k), c = cutOf(p, cuts);
            return (
              <tr key={p.k} ref={(el) => { if (el) rows.current.set(p.k, el); else rows.current.delete(p.k); }} className={`click ${sel === p.k ? 'on' : ''}`} onClick={() => onPick(p.k)} onDoubleClick={() => onOpen(p.k)} data-part={p.k}>
                <td><b>{p.name}</b>{sh && sh.ref.toLowerCase() !== p.name.toLowerCase() && <span className="mono small muted"> {sh.ref}</span>}</td>
                <td className="muted">{GROUP[p.group] ?? p.group}</td>
                <td className="num">{p.length}</td><td className="num">{p.width}</td><td className="num">{p.thickness}</td>
                <td className="num">{sh ? sh.holes ?? 0 : ''}</td>
                {cuts && <><td>{c ? `${c.board}${c.finish && c.finish !== 'not stated' ? `, ${c.finish}` : ''}` : ''}</td><td className="small">{c?.band ?? ''}</td></>}
                <td className="small muted">{p.hidden ? 'inside' : ''}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </details>
  );
}

/** Its 3D status, from the 3D platform (docs/3d-platform.md): opening an item asks for its own model to be kept (a
 *  preview, first in the platform's queue) when it has none yet; the chip opens the 3D screen. */
const MODEL_LABEL: Record<string, string> = { none: 'no 3D', 'not-needed': '3D not needed', 'stand-in': '3D stand-in', drawn: '3D drawn', checked: '3D checked', approved: '3D agreed' };
function Model3DChip({ sku }: { sku: string }) {
  const [r, setR] = useState<{ status: string; why: string; asked: boolean } | null>(null);
  useEffect(() => { let live = true; setR(null); ask<{ status: string; why: string; asked: boolean }>('/models/preview', { sku }).then((x) => live && setR(x), () => live && setR(null)); return () => { live = false; }; }, [sku]);
  if (!r) return null;
  return <a href="#/models" data-testid="conf-3d"><Chip tone={r.status === 'checked' || r.status === 'approved' ? 'live' : r.status === 'none' ? 'error' : r.status === 'stand-in' ? 'warn' : 'info'} title={`${r.why}${r.asked ? '; its model is being made and checked now' : ''}`}>{MODEL_LABEL[r.status] ?? r.status}</Chip></a>;
}

/** One item, configured. */
function Configure({ sku, st }: { sku: string; st: Pick }) {
  const qs = encode(st);
  const { data, error, loading } = useData(() => get<Configuration>(`/items/${encodeURIComponent(sku)}/configure`, settingQuery(st)), [sku, qs]);
  const { can } = useMe();
  // its drill sheets and cut list at this setting, for a role that sees factory files: the canvas's parts are tied to them
  const factory = can('see.factory');
  const { data: dr } = useData(() => (factory ? get<{ drilling?: { sheets?: Sheet[] | null } | null; cut_list?: { panels?: CutRow[] } | null }>(`/items/${encodeURIComponent(sku)}/drawings`, settingQuery(st)).catch(() => null) : Promise.resolve(null)), [sku, qs, factory]);
  const capi = useRef<CanvasApi | null>(null);
  const [parts, setParts] = useState<Part[]>([]);
  const [sel, setSel] = useState<number | null>(null);
  // the canvas across the page, as tall as most of the window (PD: "the canvas should just be able to take the entire width")
  const [canvasH] = useState(() => Math.round(Math.min(760, Math.max(460, window.innerHeight * 0.62))));
  // whose prices (the top bar's brand and city): said under the price, so a DesignCafe price never reads as HomeLane's
  const at = useAtPrice();
  const say = useToast();
  const set = (f: (x: Pick) => void) => { const n: Pick = { ...st, params: { ...st.params }, picks: { ...st.picks }, steps: { ...(st.steps ?? {}) } }; f(n); if (!Object.keys(n.steps!).length) delete n.steps; go(sku, n); };
  const [keep, setKeep] = useState<string | null>(null);
  if (error && !data) return <><a href="#/configure">Every item</a><ErrorLine error={error} /></>;
  if (!data) return <Loading what="Configuring" />;
  const d = data, o = d.options, pr = d.price, it = d.item;
  // a setting that can't be read at all keeps what was shown, and says why
  // the canvas: the unit at this setting, as it is drawn for inspection (its internals, each part named, its holes)
  const sq = settingQuery(st);
  const model = `/api/items/${encodeURIComponent(sku)}/drawings/inspect.glb?${Object.entries(sq).filter(([, v]) => v != null && v !== '').map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&')}`;
  const copy = () => {
    const url = location.href;
    navigator.clipboard?.writeText(url).then(() => say('Link to this configuration copied'), () => say(url));
  };
  const changed = qs.replace(/(^|&)on=[^&]*/, '') !== '';
  // one source for every size is said once
  const sameSource = o.sizes.length > 1 && !!o.sizes[0].source && o.sizes.every((s) => s.source === o.sizes[0].source);
  return (
    <>
      <div className="row gap wrap conf-head">
        <a href="#/configure" className="small">Every item</a>
        <h2><span className="mono">{it.code}</span> {it.name}</h2>
        <Chip>{it.category}</Chip>
        <Chip tone="info">{it.generator === 'nucleus.module@1' ? `Nucleus module ${d.module?.id ?? ''}` : d.store ? 'HomeLane Store' : it.generator ?? 'bought'}</Chip>
        {it.closed && <Chip tone="old" title={it.closed.why}>closed to new designs</Chip>}
        <Model3DChip sku={sku} />
        {loading && <span className="small muted">pricing</span>}
        <span className="grow" />
        <button className="secondary sm" onClick={copy} data-testid="conf-link">Copy link</button>
        {changed && <button className="ghost sm" onClick={() => go(sku, { on: st.on, params: {}, picks: {} })}>Back to its own</button>}
        {it.model && <a className="button sm" href={hashOf(sku, st, 'drawings')} data-testid="conf-drawings">Drawings</a>}
        <a className="button ghost sm" href={`#/items/${encodeURIComponent(sku)}`}>Open in Items</a>
      </div>
      <ErrorLine error={error} />
      {it.closed && <div className="notice">Closed to new designs: {it.closed.why}. It stays for designs that have it.</div>}
      {it.model && (
        <section className="conf-canvas" data-testid="conf-canvas">
          <Canvas src={model} height={canvasH} sheets={dr?.drilling?.sheets ?? null} api={capi} onPick={setSel} onParts={setParts}
            extra={(p): ReactNode => { const c = cutOf(p, dr?.cut_list?.panels); return c ? <><dt>Board</dt><dd>{c.board}</dd>{c.finish && c.finish !== 'not stated' && <><dt>Finish</dt><dd>{c.finish}</dd></>}<dt>Edge band</dt><dd>{c.band || 'none'}{c.band_m ? `, ${num(c.band_m)} m` : ''}</dd></> : null; }} />
          <Parts parts={parts} sheets={dr?.drilling?.sheets ?? null} cuts={dr?.cut_list?.panels} sel={sel} onPick={(k) => capi.current?.pick?.(k)} onOpen={(k) => capi.current?.open?.(k)} />
        </section>
      )}
      <div className="conf">
        <div className="conf-left conf-left-flow">
          {!it.model && <Empty>No model of its own: a bought piece.</Empty>}
          <div className="stats">
            <Stat label={pr?.basis === 'nucleus' ? "Price, Nucleus's" : pr?.basis === 'store' ? "Price, the Store's" : 'Price'} value={inr(pr?.price)} tone={!pr || pr.price == null ? 'error' : undefined}
              sub={!pr ? 'not a setting it is made at' : `${pr.basis === 'nucleus' ? (pr.nucleus?.product_name ? `under ${pr.nucleus.product_name}, ${d.nucleus_city ?? ''}` : 'no Nucleus price') : pr.basis === 'store' ? 'its selling price' : `${pr.basis}, ${pr.class}`}${at.said ? `; for ${at.said}` : ''}`} />
            {can('see.costs') && pr && <Stat label="Costs us" value={inr(pr.cost)} sub="HomeLane's own costs, for the margin only" />}
            {can('see.costs') && pr && <Stat label="Margin" value={pr.margin_pct == null ? 'none' : `${pr.margin_pct}%`} tone={pr.margin_pct != null && pr.margin_pct < 50 ? 'warn' : undefined} sub={pr.basis === 'nucleus' && (pr.margin_pct ?? 100) < 50 ? "under the floor: Nucleus's price stands" : 'before any discount'} />}
          </div>
          {d.blocked.length > 0 && <div className="conf-stop" data-testid="conf-blocked"><b>Not a setting it is made at</b><ul>{d.blocked.map((b) => <li key={b}>{b}</li>)}</ul></div>}
          {pr && pr.price == null && pr.missing.length > 0 && <div className="conf-stop" data-testid="conf-noprice"><b>No price</b><ul>{pr.missing.slice(0, 6).map((m) => <li key={m}>{m}</li>)}</ul></div>}
          {pr?.nucleus && pr.nucleus.assumed.length > 0 && (
            <details className="small"><summary>{pr.nucleus.assumed.length} thing{pr.nucleus.assumed.length === 1 ? '' : 's'} a rule assumed</summary><ul>{pr.nucleus.assumed.map((a) => <li key={a}>{a}</li>)}</ul></details>
          )}
          {d.store && <p className="small" data-testid="conf-store">{d.store.why ? `No store price: ${d.store.why}.` : d.store.source}</p>}
          <p className="small muted">Priced on {d.version}{d.on === 'new' ? ' (New, not yet published)' : ' (Latest)'}{d.module ? `; module ${d.module.code}, ${d.module.panels} panel rows, ${d.module.fronts} fronts, ${d.module.kit} kit parts` : ''}.</p>
          <ModuleAgent sku={sku} code={it.code} setting={sq} canvas={capi} />
        </div>
        <div className="conf-right">
          {d.new && (
            <div className="filters">
              <span className="small muted">Priced on</span>
              <button className={`tab ${d.on === 'latest' ? 'on' : ''}`} onClick={() => set((x) => { x.on = 'latest'; })} data-testid="on-latest">Latest {d.latest}</button>
              <button className={`tab ${d.on === 'new' ? 'on' : ''}`} onClick={() => set((x) => { x.on = 'new'; })} data-testid="on-new">New {d.new}</button>
              {d.module && !d.nucleus_on.latest && d.nucleus_on.new && <span className="small muted">Nucleus's prices are in New only, until it is published.</span>}
            </div>
          )}
          {d.store && <section className="conf-sec" data-testid="conf-sold"><h3>Sold as it is</h3><div className="small">A HomeLane Store item: it has no options here, and its price is the store's own selling price{d.store.why ? '' : ', read from its page'}.</div></section>}
          {d.nucleus_why && <div className="conf-stop"><b>No Nucleus price, whatever is picked</b><div>{d.nucleus_why}</div></div>}
          {o.sizes.length > 0 && <section className="conf-sec"><h3>Size</h3>{o.sizes.map((s) => <SizeField key={s.key} s={s} showSource={!sameSource} onSet={(v) => set((x) => { x.params[s.key] = v; })}
              onStep={(v) => set((x) => { if (v == null) delete x.steps![s.key]; else x.steps![s.key] = v; })} onKeep={can('items.draft') ? () => setKeep(s.key) : null} />)}
            {keep && o.sizes.find((s) => s.key === keep)?.own && <KeepSteps sku={sku} size={o.sizes.find((s) => s.key === keep)!} code={it.code} category={it.category} onDone={() => setKeep(null)} />}
            {sameSource && <div className="small muted" title={o.sizes[0].source!}>Sizes from {o.sizes[0].source!.split(',')[0]}</div>}</section>}
          {o.choices.map((c) => (
            <section className="conf-sec" key={c.key}>
              <h3>{c.label}</h3>
              <div className="row gap wrap">{c.options.map((x) => (
                <button key={x.value} className={`tab ${x.value === c.value ? 'on' : ''}`} disabled={!!x.why && x.value !== c.value} title={x.why ?? x.note ?? undefined} onClick={() => set((s) => { s.params[c.key] = x.value; })} data-choice={`${c.key}-${x.value}`}>{x.label}</button>
              ))}</div>
              {c.options.filter((x) => x.why).map((x) => <div key={x.value} className="conf-why">{x.label}: {x.why}</div>)}
              {c.options.find((x) => x.note)?.note && <div className="small muted">{c.options.find((x) => x.note)!.note}</div>}
            </section>
          ))}
          {o.products.length > 0 && (
            <section className="conf-sec"><h3>Placed as</h3>
              <div className="row gap wrap">{o.products.map((p) => (
                <button key={p.id} className={`tab ${p.id === d.setting.product ? 'on' : ''}`} onClick={() => set((s) => { s.product = p.own ? undefined : String(p.id); })} data-product={p.id}>
                  {p.name}{p.own ? ' (its own)' : ''}{can('see.costs') && p.markup != null ? <small> × {num(p.markup, 3)}</small> : null}
                </button>
              ))}</div>
              <div className="small muted">Every product Nucleus gives it a markup under in {d.nucleus_city}; another isn't offered.</div>
            </section>
          )}
          {o.slots.map((s) => <section className="conf-sec" key={s.key}><SlotPicker s={s} onPick={(code) => set((x) => { if (code === s.own) delete x.picks[s.key]; else x.picks[s.key] = code; })} /></section>)}
          {o.hinge && <section className="conf-sec"><h3>Hinge</h3><div className="small">{o.hinge.make} {o.hinge.model ?? ''} <span className="mono">{o.hinge.part_no}</span>{o.hinge.priced ? `: ${o.hinge.priced}` : ''}</div></section>}
          {o.drawers.length > 0 && (
            <section className="conf-sec"><h3>Drawer system</h3>
              <div className="small muted">Drawer fronts here: {o.drawer_fronts.map((f) => `${f.name} ${f.h} mm`).join(', ') || 'none'}. By rule: the item's own runner make where one fits, else the one HomeLane's modules offer most.</div>
              <table className="grid small conf-drawers"><tbody>
                <tr className={d.setting.drawer == null ? 'on' : ''}><td><input type="radio" name="drawer" checked={d.setting.drawer == null} onChange={() => set((s) => { delete s.drawer; })} aria-label="By rule" /></td><td colSpan={3}><b>By rule</b>{d.setting.drawer == null && pr?.nucleus?.drawers?.length ? `: ${[...new Set(pr.nucleus.drawers.map((x) => x.name))].join(', ')}` : ''}</td></tr>
                {o.drawers.filter((x) => !x.why).map((x) => (
                  <tr key={x.id} data-drawer={x.id}>
                    <td><input type="radio" name="drawer" checked={d.setting.drawer === x.id} onChange={() => set((s) => { s.drawer = String(x.id); })} aria-label={x.name} /></td>
                    <td>{x.name}{x.ruled && <Chip tone="info">by rule</Chip>}</td><td>{x.make}</td>
                    <td className="why">behind {x.fits.join(', ')}</td>
                  </tr>
                ))}
              </tbody></table>
              {o.drawers.some((x) => x.why) && (
                <details className="small"><summary>{o.drawers.filter((x) => x.why).length} more the module offers that don't fit here</summary>
                  <table className="grid small conf-drawers"><tbody>{o.drawers.filter((x) => x.why).map((x) => (
                    <tr key={x.id} className="muted" data-drawer={x.id}><td>{x.name}</td><td>{x.make}</td><td className="why">{x.why}</td></tr>
                  ))}</tbody></table>
                </details>
              )}
              {!o.drawers.some((x) => !x.why) && <div className="conf-why">None of them fits a drawer front at this size.</div>}
            </section>
          )}
          {o.internals.length > 0 && (
            <section className="conf-sec"><h3>Internals</h3>
              {o.internals.map((s) => (
                <div key={s.section} className="small">
                  <b>{s.section}</b>: {s.own ? <Chip tone="live">{s.own.name}</Chip> : <span className="muted">none it holds the rows of</span>}
                  {s.options.length > 0 && <details><summary>{s.options.length} other set{s.options.length === 1 ? '' : 's'} Nucleus offers</summary><div className="row gap wrap">{s.options.map((x) => <Chip key={x.set} title={x.why}>{x.name}</Chip>)}</div><div className="conf-why">{s.options[0].why}</div></details>}
                </div>
              ))}
            </section>
          )}
          {o.cities.length > 1 && (
            <section className="conf-sec"><h3>City</h3>
              <select value={d.setting.city ?? ''} onChange={(e) => set((s) => { s.city = e.target.value || undefined; })}>{['', ...o.cities].map((c) => <option key={c} value={c}>{c || 'its own'}</option>)}</select>
            </section>
          )}
        </div>
      </div>
      {pr && pr.lines.length > 0 && <section className="block"><h3>{pr.basis === 'nucleus' ? "Nucleus's bill" : 'The bill'}, line by line</h3><Bill lines={pr.lines} total={pr.price} /></section>}
    </>
  );
}

export default function Configurator({ sku, state }: { sku?: string; state?: string }) {
  const st = useMemo(() => parse(state), [state]);
  return (
    <>
      <PageHead title="Configurator" line="Any live item, every option it allows: a module from Nucleus's dump, a store item from the HomeLane Store. Priced as it changes; an option the dump doesn't allow says why." />
      {sku ? <Configure sku={sku} st={st} key={sku} /> : <Picker />}
    </>
  );
}
