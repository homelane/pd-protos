// Add new, by form (PD, 8 Nov 2026: "I also need the completely manual path, which is more form-based"): a new module
// or a new item made by filling in a form, with no Claude. A module is made from Nucleus's dump as Create makes one (a
// live module's construction with another's fronts, sizes inside both, a shade and a handle it offers); an item is made
// like a live item of its kind, with its own code, name, size, finishes and what it costs, each value with where it comes
// from. Either is a draft: the Checker grades it, a new module waits for the core design team's check-in, and an
// approver puts it live. The server refuses what can't be made.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ask, get, post, type Configuration } from '../api';
import { Icon } from '../icons';
import { Chip, Empty, ErrorLine, Field, FormSection, inr, PageHead, useData, useMe } from '../ui';
import { hashOf } from './Configurator';

interface Row { sku_id: string; code: string; name: string; category: string; kind: string | null; price: number | null; closed?: unknown }
interface Param { key: string; label: string; type: string; min_value?: number | null; max_value?: number | null; step?: number | null; default_value: unknown }
interface Ver { code: string; name: string; category_code: string; version: { parameters: Param[]; generator_key?: string | null } }
/** The form as Claude filled it, and why each value (PD, 8 Nov 2026: one flow, by form or by asking Claude) */
export interface Fill { n: number; form: { from_sku: string; fronts_from: string; code: string; name: string; reason: string; sizes?: Record<string, { min?: number; max?: number; step?: number; default?: number }>; shades?: Record<string, string>; handle?: string }; why: Record<string, string> }
interface Checked { ok: boolean; error?: string; evidence?: { field: string; value?: unknown; source: string; locator?: string }[] }
interface Made { proposal: number; sku_id: string; version_id: string; price: number | null; risk: string; check: { ok: boolean; stops: string[]; warnings?: string[] } }
const AXES = [['width_mm', 'Width'], ['height_mm', 'Height'], ['depth_mm', 'Depth']] as const;
type Axis = (typeof AXES)[number][0];
type Range = { min: string; max: string; step: string; def: string };
const words = (c: string) => c.replace(/[-_]+/g, ' ').replace('.', ': ');

/** Pick one live item by its code or name: a search, the matches dropping under it, the one picked as a card. */
function Pick({ label, rows, value, onPick, hint }: { label: string; rows: Row[]; value: Row | null; onPick: (r: Row | null) => void; hint?: string }) {
  const [q, setQ] = useState('');
  const hits = useMemo(() => (q.trim().length < 2 ? [] : rows.filter((r) => `${r.code} ${r.name}`.toLowerCase().includes(q.toLowerCase())).slice(0, 12)), [q, rows]);
  if (value) return (
    <div className="nf-chosen" data-testid={`picked-${label}`}>
      <span className="nf-chosen-code mono">{value.code}</span>
      <div className="nf-chosen-text"><b>{value.name}</b><span>{words(value.category)}{value.price != null ? ` · ${inr(value.price)}` : ''}</span></div>
      <button type="button" className="secondary sm" onClick={() => onPick(null)}>Change</button>
    </div>
  );
  return (
    <div className="nf-pick">
      <div className="nf-search"><Icon name="search" size={16} /><input placeholder="Search by code or name" value={q} onChange={(e) => setQ(e.target.value)} data-testid={`pick-${label}`} aria-label={label} /></div>
      {hint && <span className="field-hint">{hint}</span>}
      {hits.length > 0 && <div className="nf-hits" role="listbox">{hits.map((r) => (
        <button type="button" role="option" key={r.sku_id} onClick={() => { onPick(r); setQ(''); }}><b className="mono">{r.code}</b><span>{r.name}</span><small>{words(r.category)}{r.price != null ? ` · ${inr(r.price)}` : ''}</small></button>
      ))}</div>}
      {q.trim().length >= 2 && !hits.length && <span className="field-hint">Nothing live matches "{q.trim()}".</span>}
    </div>
  );
}

/** The form beside its summary: what is filled, what is left, and its actions, kept in view. */
function Summary({ title, rows, actions, note, children }: { title: string; rows: [string, ReactNode | null][]; actions: ReactNode; note?: string; children?: ReactNode }) {
  const left = rows.filter(([, v]) => v == null || v === '').length;
  return (
    <aside className="nf-aside">
      <div className="nf-sum">
        <div className="nf-sum-head"><b>{title}</b><Chip tone={left ? 'plain' : 'live'}>{left ? `${left} to fill` : 'ready'}</Chip></div>
        <dl>{rows.map(([k, v]) => <div key={k} className={v == null || v === '' ? 'todo' : ''}><dt>{k}</dt><dd>{v == null || v === '' ? 'not yet' : v}</dd></div>)}</dl>
        {children}
        <div className="nf-sum-go">{actions}</div>
        {note && <p className="nf-sum-note">{note}</p>}
      </div>
    </aside>
  );
}

/** Why Claude chose a value, beside its field. */
const ByClaude = ({ why }: { why?: string }) => (why ? <span className="nf-claude" title={why}><Icon name="sparkle" size={12} stroke={2} />{why}</span> : null);

/** What was made, and where it goes next. */
function Done({ m, kind }: { m: Made; kind: 'module' | 'item' }) {
  return (
    <div className="nf-done" data-testid="new-made">
      <span className="nf-done-icon"><Icon name="approvals" size={22} stroke={2} /></span>
      <div>
        <b>Drafted: proposal #{m.proposal}</b>
        <div className="row gap wrap small">
          <span>{m.price == null ? 'No price yet' : inr(m.price)}</span>
          <Chip tone={m.check.ok ? 'live' : 'error'}>{m.check.ok ? 'check passes' : 'check stops it'}</Chip>
          <Chip tone={m.risk === 'high' ? 'error' : m.risk === 'medium' ? 'warn' : 'live'}>{m.risk} risk</Chip>
        </div>
        {m.check.stops.length > 0 && <ul className="small">{m.check.stops.slice(0, 4).map((s) => <li key={s}>{s}</li>)}</ul>}
        <div className="row gap wrap">
          {kind === 'module' && <a className="button sm" href={`#/checkin/${m.proposal}`}>Open on Check-in</a>}
          <a className="button secondary sm" href={hashOf(m.sku_id, { params: {}, picks: {}, version: m.version_id }, 'drawings')}>Its drawings</a>
          <a className="button ghost sm" href={`#/items/${encodeURIComponent(m.sku_id)}`}>On Items</a>
        </div>
        <div className="small muted">Next: {kind === 'module' ? 'the core design team checks it in, then ' : ''}an approver approves and publishes it on Approvals.</div>
      </div>
    </div>
  );
}

export function ModuleForm({ rows, fill }: { rows: Row[]; fill?: Fill | null }) {
  const mods = useMemo(() => rows.filter((r) => r.kind === 'nucleus.module@1' && !r.closed), [rows]);
  const [from, setFrom] = useState<Row | null>(null);
  const [fronts, setFronts] = useState<Row | null>(null);
  const fv = useData(() => (from ? get<Ver>(`/items/${encodeURIComponent(from.sku_id)}/version`) : Promise.resolve(null)), [from?.sku_id]);
  const tv = useData(() => (fronts ? get<Ver>(`/items/${encodeURIComponent(fronts.sku_id)}/version`) : Promise.resolve(null)), [fronts?.sku_id]);
  const conf = useData(() => (fronts ? get<Configuration>(`/items/${encodeURIComponent(fronts.sku_id)}/configure`) : Promise.resolve(null)), [fronts?.sku_id]);
  const [sizes, setSizes] = useState<Partial<Record<Axis, Range>>>({});
  const [code, setCode] = useState(''), [name, setName] = useState(''), [handle, setHandle] = useState(''), [whyText, setWhy] = useState('');
  // a default shade by slot (the fronts', the carcass'), as Claude or the person set it
  const [shades, setShades] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false), [err, setErr] = useState<unknown>(null), [made, setMade] = useState<Made | null>(null);
  const [checked, setChecked] = useState<Checked | null>(null);
  // Claude's filling: the same fields, each with why; its sizes wait for both modules to be read
  const pending = useRef<Fill['form']['sizes'] | null>(null);
  const why = fill?.why ?? {};
  useEffect(() => {
    if (!fill) return;
    const f = fill.form, byId = (id: string) => rows.find((r) => r.sku_id === id) ?? null;
    setFrom(byId(f.from_sku)); setFronts(byId(f.fronts_from)); setCode(f.code ?? ''); setName(f.name ?? ''); setWhy(f.reason ?? '');
    setShades({ ...(f.shades ?? {}) }); setHandle(f.handle ?? ''); setMade(null); setChecked(null);
    pending.current = f.sizes ?? null;
  }, [fill?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  // the sizes both modules can be made at, to start from (or Claude's, inside them): once for each pair picked
  const sized = useRef('');
  useEffect(() => {
    if (!fv.data || !tv.data || !from || !fronts) return;
    const pair = `${from.sku_id}|${fronts.sku_id}|${fill?.n ?? 0}`;
    if (sized.current === pair) return;
    sized.current = pair;
    const out: Partial<Record<Axis, Range>> = {};
    for (const [k] of AXES) {
      const a = fv.data.version.parameters.find((p) => p.key === k), b = tv.data.version.parameters.find((p) => p.key === k);
      if (a?.min_value == null || a.max_value == null) continue;
      const lo = Math.max(a.min_value, b?.min_value ?? a.min_value), hi = Math.min(a.max_value, b?.max_value ?? a.max_value);
      const step = Math.max(a.step ?? 1, b?.step ?? 1), def = Math.min(hi, Math.max(lo, Number(a.default_value)));
      const c = pending.current?.[k];
      out[k] = { min: String(c?.min ?? lo), max: String(c?.max ?? hi), step: String(c?.step ?? step), def: String(c?.default ?? def) };
    }
    pending.current = null;
    setSizes(out);
  }, [fv.data, tv.data]);
  const ranges = (v: Ver | null, k: Axis) => { const p = v?.version.parameters.find((x) => x.key === k); return p?.min_value == null ? '' : `${p.min_value} to ${p.max_value} at ${p.step ?? 1}`; };
  const shutter = conf.data?.options.slots.find((s) => s.key === 'shutter') ?? conf.data?.options.slots[0];
  const handles = conf.data?.options.choices.find((c) => c.key === 'handle');
  const sameKind = useMemo(() => (from ? mods.filter((r) => r.sku_id !== from.sku_id && r.category.split('.')[0] === from.category.split('.')[0]) : mods), [from, mods]);
  const spec = () => {
    const sz = Object.fromEntries(Object.entries(sizes).map(([k, r]) => [k, { min: Number(r!.min), max: Number(r!.max), step: Number(r!.step), default: Number(r!.def) }]));
    const sh = Object.fromEntries(Object.entries(shades).filter(([, v]) => v));
    return { from_sku: from!.sku_id, fronts_from: fronts!.sku_id, code: code.trim(), name: name.trim(), sizes: sz, ...(Object.keys(sh).length ? { shades: sh } : {}), ...(handle ? { handle } : {}), reason: whyText.trim() };
  };
  // the form's Check: the same one Claude runs before it fills the form, writing nothing
  const check = async () => {
    setBusy(true); setErr(null);
    try { setChecked(await ask<Checked>('/create/check', { spec: spec() })); } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  const submit = async () => {
    setBusy(true); setErr(null); setMade(null);
    try { setMade(await post<Made>('/create/draft', { spec: spec() })); } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  const ready = from && fronts && code.trim() && name.trim() && whyText.trim();
  const sizeSaid = Object.entries(sizes).map(([k, r]) => `${k[0].toUpperCase()} ${r!.min} to ${r!.max}`).join(', ');
  let n = 0;
  return (
    <div className="nf-layout">
      <div className="nf">
        <FormSection n={++n} title="Built like" line="The live module whose carcass the new one is built on." done={!!from}>
          <Pick label="Built like" rows={mods} value={from} onPick={(r) => { setFrom(r); setFronts(null); setChecked(null); }} />
          <ByClaude why={from ? why.from_sku : undefined} />
        </FormSection>
        <FormSection n={++n} title="Fronts from" line={from ? `A live module of the same kind (${words(from.category.split('.')[0])}) whose fronts it takes.` : 'Pick what it is built like first.'} done={!!fronts}>
          {from ? <Pick label="Fronts from" rows={sameKind} value={fronts} onPick={(r) => { setFronts(r); setChecked(null); }} /> : <div className="nf-wait">Waiting for step 1</div>}
          <ByClaude why={fronts ? why.fronts_from : undefined} />
        </FormSection>
        <FormSection n={++n} title="Code and name" line="How it is known in the catalogue." done={!!(code.trim() && name.trim())}>
          <div className="nf-grid">
            <Field label="Code" hint="Capitals, numbers and dashes"><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="B2DR-PNP" data-testid="new-code" /></Field>
            <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Base unit, 2 pot-and-pan drawers" data-testid="new-name" /></Field>
          </div>
          <ByClaude why={why.code ?? why.name} />
        </FormSection>
        {from && fronts && (
          <FormSection n={++n} title="Sizes" line="In mm, inside what both modules can be made at." done={Object.keys(sizes).length > 0} aside={<ByClaude why={why.sizes} />}>
            {fv.loading || tv.loading ? <div className="nf-wait">Reading both modules</div> : (
              <div className="tablewrap flat"><table className="grid nf-sizes"><thead><tr><th /><th className="num">Least</th><th className="num">Most</th><th className="num">Step</th><th className="num">Standard</th><th>{from.code} makes</th><th>{fronts.code} makes</th></tr></thead>
                <tbody>{AXES.filter(([k]) => sizes[k]).map(([k, l]) => (
                  <tr key={k}><td><b>{l}</b></td>
                    {(['min', 'max', 'step', 'def'] as const).map((f) => <td key={f} className="num"><input type="number" className="sm" value={sizes[k]![f]} onChange={(e) => setSizes({ ...sizes, [k]: { ...sizes[k]!, [f]: e.target.value } })} aria-label={`${l} ${f}`} /></td>)}
                    <td className="muted small">{ranges(fv.data, k)}</td><td className="muted small">{ranges(tv.data, k)}</td></tr>
                ))}</tbody></table></div>
            )}
          </FormSection>
        )}
        {fronts && (
          <FormSection n={++n} title="Finish and handle" line="Optional: its own unless you pick one its fronts offer and Nucleus prices." done={!!(handle || Object.values(shades).some(Boolean))}>
            <div className="nf-grid">
              <Field label="Front shade" optional>
                <select value={shades[shutter?.key ?? 'shutter'] ?? ''} onChange={(e) => setShades({ ...shades, [shutter?.key ?? 'shutter']: e.target.value })}><option value="">Its own</option>
                  {shutter?.finishes.map((f) => <optgroup key={f.code} label={f.name}>{f.shades.filter((x) => !x.why).map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</optgroup>)}
                </select>
              </Field>
              {handles && <Field label="Handle" optional>
                <select value={handle} onChange={(e) => setHandle(e.target.value)}><option value="">Its own</option>{handles.options.filter((o) => !o.why).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
              </Field>}
              {Object.entries(shades).filter(([k, v]) => v && k !== (shutter?.key ?? 'shutter')).map(([k, v]) => <Field key={k} label={`${k} shade`}><span className="row gap"><span className="mono small">{v}</span><button type="button" className="ghost sm" onClick={() => setShades({ ...shades, [k]: '' })}>Its own</button></span></Field>)}
            </div>
          </FormSection>
        )}
        <FormSection n={++n} title="Why it is needed" line="Goes with the proposal, for the core design team and the approver." done={!!whyText.trim()}>
          <Field label="Reason"><textarea rows={2} value={whyText} onChange={(e) => setWhy(e.target.value)} placeholder="Kitchens asked for pot-and-pan drawers at 800" data-testid="new-why" /></Field>
        </FormSection>
        <ErrorLine error={err} />
        {made && <Done m={made} kind="module" />}
      </div>
      <Summary title="New module" note="Check writes nothing. Draft makes the proposal: the Checker grades it, the core design team checks it in, an approver publishes it."
        rows={[['Built like', from && <span className="mono">{from.code}</span>], ['Fronts from', fronts && <span className="mono">{fronts.code}</span>], ['Code', code.trim() && <span className="mono">{code.trim()}</span>], ['Name', name.trim() || null], ['Sizes', from && fronts ? sizeSaid || null : null], ['Why', whyText.trim() || null]]}
        actions={<>
          <button className="secondary" disabled={!ready || busy} onClick={check} data-testid="new-module-check"><Icon name="approvals" size={16} stroke={2} />Check</button>
          <button className="primary" disabled={!ready || busy} onClick={submit} data-testid="new-module-go"><Icon name="plus" size={16} stroke={2} />{busy ? 'Working' : 'Draft the module'}</button>
        </>}>
        {checked && (checked.ok
          ? <div className="nf-check ok" data-testid="new-checked"><b><Icon name="approvals" size={15} stroke={2} /> It can be made from the dump.</b><ul>{(checked.evidence ?? []).map((e, i) => <li key={i}><span className="mono">{e.field}</span>: {e.locator ?? String(e.value ?? '')}</li>)}</ul></div>
          : <div className="nf-check no" data-testid="new-checked"><b><Icon name="alert" size={15} stroke={2} /> It can't be made as it is.</b> {checked.error}</div>)}
      </Summary>
    </div>
  );
}

export function ItemForm({ rows }: { rows: Row[] }) {
  const { can } = useMe();
  const live = useMemo(() => rows.filter((r) => !r.closed), [rows]);
  const cats = useMemo(() => [...new Set(rows.map((r) => r.category))].sort(), [rows]);
  const [like, setLike] = useState<Row | null>(null);
  const lv = useData(() => (like ? get<Ver>(`/items/${encodeURIComponent(like.sku_id)}/version`) : Promise.resolve(null)), [like?.sku_id]);
  const conf = useData(() => (like && !/^HLS-/.test(like.code) ? get<Configuration>(`/items/${encodeURIComponent(like.sku_id)}/configure`) : Promise.resolve(null)), [like?.sku_id]);
  const [cat, setCat] = useState(''), [code, setCode] = useState(''), [name, setName] = useState('');
  const [size, setSize] = useState<Partial<Record<Axis, string>>>({});
  const [shades, setShades] = useState<Record<string, string>>({});
  const [costKind, setCostKind] = useState<'buy' | 'mrp'>('buy'), [cost, setCost] = useState(''), [source, setSource] = useState(''), [why, setWhy] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState<unknown>(null), [made, setMade] = useState<Made | null>(null);
  useEffect(() => {
    if (!like) return;
    setCat(like.category);
    const ps = lv.data?.version.parameters ?? [];
    setSize(Object.fromEntries(AXES.flatMap(([k]) => { const p = ps.find((x) => x.key === k); return p ? [[k, String(p.default_value ?? '')]] : []; })));
  }, [like, lv.data]);
  const submit = async () => {
    setBusy(true); setErr(null); setMade(null);
    const src = source.trim();
    const sz = Object.fromEntries(Object.entries(size).filter(([, v]) => v && Number(v) > 0).map(([k, v]) => [k, Number(v)]));
    const slots = Object.fromEntries(Object.entries(shades).filter(([, v]) => v).map(([k, v]) => [k, { default_shade_code: v }]));
    const evidence = [
      { field: 'code', value: code.trim(), source: src }, { field: 'name', value: name.trim(), source: src }, { field: 'category', value: cat, source: src },
      ...Object.entries(sz).map(([k, v]) => ({ field: `size.${k}`, value: v, source: src })),
      ...(cost ? [{ field: costKind === 'buy' ? 'cost.buy' : 'cost.mrp', value: Number(cost), source: src }] : []),
    ];
    try {
      const m = await post<Made>('/items/draft', { draft: { from_sku: like!.sku_id, code: code.trim(), name: name.trim(), category_code: cat, ...(Object.keys(sz).length ? { size: sz } : {}), ...(Object.keys(slots).length ? { slots } : {}),
        ...(cost ? { cost: { [costKind]: Number(cost), source: src } } : {}), evidence, reason: why.trim() } });
      setMade(m);
    } catch (e) { setErr(e); } finally { setBusy(false); }
  };
  const ready = like && code.trim() && name.trim() && cat && source.trim() && why.trim();
  const slots = conf.data?.options.slots ?? [];
  let n = 0;
  return (
    <div className="nf-layout">
      <div className="nf">
        <FormSection n={++n} title="Made like" line="A live item of the same kind: its build, settings and finishes are the new one's to start from." done={!!like}>
          <Pick label="Made like" rows={live} value={like} onPick={setLike} />
        </FormSection>
        <FormSection n={++n} title="Code, name and group" line="How it is known and where it sits in the catalogue." done={!!(code.trim() && name.trim() && cat)}>
          <div className="nf-grid">
            <Field label="Code" hint="Capitals, numbers and dashes"><input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="BED-QS-OAK" data-testid="new-item-code" /></Field>
            <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Queen bed, oak, with storage" data-testid="new-item-name" /></Field>
            <Field label="Group"><select value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Pick a group</option>{cats.map((c) => <option key={c} value={c}>{words(c)}</option>)}</select></Field>
          </div>
        </FormSection>
        {like && Object.keys(size).length > 0 && (
          <FormSection n={++n} title="Size" line="In mm, its standard size." done={Object.values(size).some((v) => Number(v) > 0)}>
            <div className="nf-grid nf-grid-3">{AXES.filter(([k]) => k in size).map(([k, l]) => <Field key={k} label={l}><div className="nf-unit"><input type="number" value={size[k] ?? ''} onChange={(e) => setSize({ ...size, [k]: e.target.value })} /><span>mm</span></div></Field>)}</div>
          </FormSection>
        )}
        {slots.length > 0 && (
          <FormSection n={++n} title="Finishes" line="Optional: its own unless you pick another it offers." done={Object.values(shades).some(Boolean)}>
            <div className="nf-grid">{slots.map((s2) => (
              <Field key={s2.key} label={`${s2.label} shade`} optional>
                <select value={shades[s2.key] ?? ''} onChange={(e) => setShades({ ...shades, [s2.key]: e.target.value })}><option value="">Its own</option>
                  {s2.finishes.map((f) => <optgroup key={f.code} label={f.name}>{f.shades.filter((x) => !x.why).slice(0, 80).map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}</optgroup>)}
                </select>
              </Field>
            ))}</div>
          </FormSection>
        )}
        <FormSection n={++n} title="What it costs, and where from" line="Every value keeps its source: a quote, a catalogue page, a drawing." done={!!source.trim()}>
          <div className="nf-grid">
            <Field label="What it costs" optional hint={costKind === 'buy' ? 'Buying price before GST' : 'Its MRP with GST: a cost is assumed from it'}>
              <div className="nf-joined"><select value={costKind} onChange={(e) => setCostKind(e.target.value as 'buy' | 'mrp')}><option value="buy">Buying price</option><option value="mrp">MRP</option></select>
                <input type="number" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="₹" disabled={!can('see.costs') && costKind === 'buy'} /></div>
            </Field>
            <Field label="Source"><input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Vendor quote, 8 Nov 2026" data-testid="new-item-source" /></Field>
          </div>
        </FormSection>
        <FormSection n={++n} title="Why it is needed" line="Goes with the proposal, for the approver." done={!!why.trim()}>
          <Field label="Reason"><textarea rows={2} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="The bedroom range has no oak storage bed" /></Field>
        </FormSection>
        <ErrorLine error={err} />
        {made && <Done m={made} kind="item" />}
      </div>
      <Summary title="New item" note="The Checker grades it at every setting, finish, city and brand; an approver publishes it."
        rows={[['Made like', like && <span className="mono">{like.code}</span>], ['Code', code.trim() && <span className="mono">{code.trim()}</span>], ['Name', name.trim() || null], ['Group', cat ? words(cat) : null], ['Source', source.trim() || null], ['Why', why.trim() || null]]}
        actions={<button className="primary" disabled={!ready || busy} onClick={submit} data-testid="new-item-go"><Icon name="plus" size={16} stroke={2} />{busy ? 'Drafting' : 'Draft the item'}</button>} />
    </div>
  );
}
