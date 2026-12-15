import {
  arrangePreset, buildGeometry, evaluatePresetRules, formatINR, nicheOf, partLabel, PLACE_LABEL, presetFacts,
  type PresetComponent, type PresetPlace, type PresetSpec, type RuleContext,
} from '@sku/core';
import { useEffect, useMemo, useState } from 'react';
import { api, type Bundle, type PresetPartHit } from '../lib/api';
import type { Draft } from '../lib/draft';
import { useMeta } from '../lib/meta';

const ROOMS = ['Living', 'Bedroom', 'Kitchen', 'Bathroom'];
const ROLES = ['tvWall', 'wardrobeStudy', 'wardrobeDresser', 'wardrobeLoft', 'ovenTower'];
const PLACES: PresetPlace['at'][] = ['right', 'left', 'above', 'wall', 'inside', 'on'];
const BASIS: Record<string, string> = { cid: 'Construction doc', library: 'Live catalogue', convention: 'Convention' };

/**
 * The preset builder: SKUs put together as one unit. Add parts (live SKUs, or SKUs still being made: those go live first), place each against
 * an earlier one (beside, on top, on the wall over, inside its opening); the rules price it from the parts and
 * check the fit. Parts stay at the version they were added at until refreshed.
 */
export function PresetPanel({ bundle, draft, update, editable }: {
  bundle: Bundle; draft: Draft; update: (fn: (d: Draft) => void) => void; editable: boolean;
}) {
  const meta = useMeta();
  const spec: PresetSpec = draft.body.geometry?.preset ?? { components: [] };
  const placed = useMemo(() => arrangePreset(spec), [spec]);
  // the server says which parts are live now; a part added since the last save was live when it was added
  const context: RuleContext = useMemo(() => ({
    preset: { ...Object.fromEntries(spec.components.map((c) => [c.sku_id, { version_id: c.version_id, version_no: c.version_no, price: c.price, status: 'current' }])), ...(bundle.rule_context?.preset ?? {}) },
  }), [spec, bundle.rule_context]);
  const outcome = useMemo(() => evaluatePresetRules(presetFacts(bundle.sku, draft.body, context)), [bundle.sku, draft.body, context]);
  const price = outcome.results.find((r) => r.rule.id === 'ps.price')?.derived[0];
  const findings = outcome.results.flatMap((r) => r.findings.map((x) => ({ r, x })));
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<PresetPartHit[] | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!q.trim()) { setHits(null); return; }
    const t = setTimeout(() => { api.presetParts(q).then(setHits).catch((e) => setError(e.message)); }, 200);
    return () => clearTimeout(t);
  }, [q]);

  const setSpec = (fn: (s: PresetSpec) => void) => update((d) => {
    const s: PresetSpec = structuredClone(d.body.geometry?.preset ?? { components: [] });
    fn(s);
    d.body.geometry = { ...d.body.geometry, preset: s };
  });
  const box = (i: number) => placed.find((p) => p.index === i);
  const size = (i: number) => { const b = box(i); return b ? [b.max[0] - b.min[0], b.max[2] - b.min[2], b.max[1] - b.min[1]].map(Math.round).join(' x ') : ''; };

  // where a new part goes by default: an appliance into a unit's opening, a wall piece over the floor units, else beside the last
  const defaultPlace = (c: PresetComponent): PresetPlace => {
    const n = spec.components.length;
    if (!n) return { at: 'start' };
    if (c.interfaces?.some((x) => x.role === 'requires' && /^cutout\.|^niche\./.test(x.interface_code))) {
      const host = placed.find((p) => nicheOf(p));
      if (host) return { at: 'inside', of: host.index };
    }
    const floor = placed.filter((p) => p.min[1] < 150);
    const ir = buildGeometry({ ...c.build, parameters: c.build.parameters ?? [] });
    const lowest = ir ? Math.min(...ir.parts.filter((p) => !p.context).map((p) => p.at[1] - p.size[1] / 2)) : 0;
    if (lowest > 300 && floor.length) return { at: 'wall', of: Math.min(...floor.map((p) => p.index)), ...(floor.length > 1 ? { to: Math.max(...floor.map((p) => p.index)) } : {}) };
    const last = [...placed].sort((a, b) => b.max[0] - a.max[0])[0];
    return { at: 'right', of: last?.index ?? n - 1 };
  };
  const add = async (code: string) => {
    setAdding(code); setError(null);
    try {
      const c = await api.presetPart(code);
      setSpec((s) => { s.components.push({ ...c, place: defaultPlace(c) }); });
      setQ(''); setHits(null);
    } catch (e) { setError((e as Error).message); }
    setAdding(null);
  };
  const remove = (i: number) => setSpec((s) => {
    s.components.splice(i, 1);
    // parts placed against it go against the one before it; later references move down one
    s.components = s.components.map((c, k) => {
      if (c.place.at === 'start') return c;
      if (k === 0) return { ...c, place: { at: 'start' } };
      const p = { ...c.place } as Exclude<PresetPlace, { at: 'start' }>;
      if (p.of === i) p.of = Math.max(0, i - 1); else if (p.of > i) p.of -= 1;
      if ('to' in p && p.to != null) { if (p.to === i) delete p.to; else if (p.to > i) p.to -= 1; }
      return { ...c, place: p };
    });
  });
  const refresh = async (i: number) => {
    const c = spec.components[i];
    try { const fresh = await api.presetPart(c.code); setSpec((s) => { s.components[i] = { ...fresh, place: c.place, ...(c.y != null ? { y: c.y } : {}) }; }); }
    catch (e) { setError((e as Error).message); }
  };
  const setPlace = (i: number, patch: Partial<Record<string, number | string | undefined>>) => setSpec((s) => {
    const c = s.components[i];
    const at = (patch.at as PresetPlace['at']) ?? c.place.at;
    const prev = c.place as Partial<{ of: number; to: number; gap: number; dx: number }>;
    const val = (k: string) => (k in patch ? patch[k] as number | undefined : prev[k as keyof typeof prev]);
    const of = Math.min(i - 1, Math.max(0, Number(val('of') ?? i - 1)));
    const next: Record<string, unknown> = { at, of };
    if ((at === 'right' || at === 'left' || at === 'above') && val('gap')) next.gap = val('gap');
    if ((at === 'above' || at === 'wall') && val('to') != null && Number(val('to')) !== of) next.to = val('to');
    if ((at === 'above' || at === 'wall' || at === 'inside') && val('dx')) next.dx = val('dx');
    c.place = next as PresetPlace;
  });
  const setY = (i: number, y: string) => setSpec((s) => { const c = s.components[i]; if (y === '') delete c.y; else c.y = Number(y); });
  const room = spec.room ?? '';
  const setRoom = (r: string) => update((d) => {
    d.body.geometry = { ...d.body.geometry, preset: { ...(d.body.geometry?.preset ?? { components: [] }), room: r || undefined } };
    if (r) d.sku.category_code = `presets.${r.toLowerCase()}`;
  });
  const setRole = (r: string) => setSpec((s) => { if (r) s.role = r; else delete s.role; });
  const shadesFor = (slotKey: string) => {
    const slot = draft.body.slots.find((s) => s.slot_key === slotKey);
    return slot ? meta.shades.filter((sh) => slot.options.some((o) => o.finish_code === sh.finish_code && (!o.shade_code || o.shade_code === sh.code))) : [];
  };

  return (
    <div className="guided preset">
      <div className="guided-summary">
        {spec.components.length ? <>{spec.components.length} SKU{spec.components.length > 1 ? 's' : ''} put together{price ? <> · <b>{formatINR(Number(price.value))}</b>, the sum of their prices</> : ''}</> : 'No parts yet: add SKUs below.'}
        {findings.length > 0 && <> · <span className={findings.some((f) => f.x.level === 'error') ? 'error-text' : 'warn-text'}>{findings.length} finding{findings.length > 1 ? 's' : ''}</span></>}
      </div>

      <section className="card guided-step">
        <h2><span className="g-num">1</span>Parts</h2>
        <p className="small muted" style={{ margin: '0 0 8px' }}>Each part is a SKU at its approved version, or at the version still being made (approved first, then the preset). Place every part after the first against an earlier one.</p>
        {spec.components.length === 0 ? <p className="small muted">Search the live catalogue below: a TV unit and a wall panel, a wardrobe and a study table or dresser, a tall unit and its built-in oven.</p> : (
          <ol className="ps-parts">
            {spec.components.map((c, i) => {
              const p = c.place as Partial<{ of: number; to: number; gap: number; dx: number }> & { at: PresetPlace['at'] };
              const live = bundle.rule_context?.preset?.[c.sku_id];
              const newer = live && live.version_id !== c.version_id;
              return (
                <li key={`${c.sku_id}-${i}`}>
                  <div className="ps-head">
                    <span className="ps-n">{i}</span>
                    <span className="ps-name"><b>{partLabel(spec, i)}</b> v{c.version_no} · {c.name}<span className="small muted"> · {size(i)} mm · {c.price ? formatINR(c.price) : 'no price'}</span></span>
                    {editable && newer && <button type="button" className="link-btn small" onClick={() => refresh(i)}>Refresh to v{live!.version_no}</button>}
                    {editable && <button type="button" className="link-btn small danger" onClick={() => remove(i)}>Remove</button>}
                  </div>
                  {i > 0 && (
                    <div className="ps-place">
                      <select value={p.at} disabled={!editable} onChange={(e) => setPlace(i, { at: e.target.value })} aria-label="Where it goes">
                        {PLACES.map((a) => <option key={a} value={a}>{PLACE_LABEL[a]}</option>)}
                      </select>
                      <select value={p.of ?? i - 1} disabled={!editable} onChange={(e) => setPlace(i, { of: Number(e.target.value) })} aria-label="Against part">
                        {spec.components.slice(0, i).map((x, k) => <option key={k} value={k}>{k}: {partLabel(spec, k)}</option>)}
                      </select>
                      {(p.at === 'above' || p.at === 'wall') && i > 1 && (
                        <label className="small">to
                          <select value={p.to ?? ''} disabled={!editable} onChange={(e) => setPlace(i, { to: e.target.value === '' ? undefined : Number(e.target.value) })} aria-label="Over a run to part">
                            <option value="">(that part only)</option>
                            {spec.components.slice(0, i).map((x, k) => <option key={k} value={k}>{k}: {partLabel(spec, k)}</option>)}
                          </select>
                        </label>
                      )}
                      {(p.at === 'right' || p.at === 'left' || p.at === 'above') && (
                        <label className="small">gap <input type="number" min={0} value={p.gap ?? 0} disabled={!editable} onChange={(e) => setPlace(i, { gap: Number(e.target.value) || undefined })} style={{ width: 64 }} /> mm</label>
                      )}
                      {(p.at === 'above' || p.at === 'wall' || p.at === 'inside') && (
                        <label className="small">move <input type="number" value={p.dx ?? 0} disabled={!editable} onChange={(e) => setPlace(i, { dx: Number(e.target.value) || undefined })} style={{ width: 64 }} /> mm right</label>
                      )}
                      {p.at !== 'inside' && (
                        <label className="small">underside <input type="number" min={0} placeholder="own" value={c.y ?? ''} disabled={!editable} onChange={(e) => setY(i, e.target.value)} style={{ width: 64 }} /> mm up</label>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
        {editable && (
          <div className="ps-add">
            <input placeholder="Add a SKU: tv unit, wall panel, wardrobe, dresser, glass cabinet, built-in oven ..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search the catalogue for parts" />
            {error && <div className="error-text">{error}</div>}
            {hits && (hits.length === 0 ? <p className="small muted">Nothing matches. Create the part from Module templates, then add it here.</p> : (
              <ul className="ps-hits">
                {hits.map((h) => (
                  <li key={h.code}>
                    <span><b>{h.code}</b>{h.live === false ? <span className="badge" style={{ marginLeft: 6 }}>being made</span> : null} · {h.name}<span className="small muted"> · {h.used_as ?? h.category} · {h.size_mm.filter(Boolean).join(' x ')} mm · {h.price ? formatINR(h.price) : 'no price'}</span></span>
                    <button type="button" className="btn small" disabled={!!adding} onClick={() => add(h.code)}>{adding === h.code ? 'Adding' : 'Add'}</button>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        )}
      </section>

      <section className="card guided-step">
        <h2><span className="g-num">2</span>Where it goes</h2>
        <div className="g-choices">
          <label className="field">Room
            <select value={room} disabled={!editable} onChange={(e) => setRoom(e.target.value)}>
              <option value="">Choose</option>
              {ROOMS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
          <label className="field">On the design canvas, it is a <span className="small muted">(optional)</span>
            <input list="preset-roles" value={spec.role ?? ''} disabled={!editable} placeholder="tvWall, wardrobeStudy ..." onChange={(e) => setRole(e.target.value.trim())} />
            <datalist id="preset-roles">{ROLES.map((r) => <option key={r} value={r} />)}</datalist>
          </label>
          {draft.body.slots.filter((s) => s.slot_key === 'shutter' || s.slot_key === 'carcass').map((s) => (
            <label key={s.slot_key} className="field">{s.label} <span className="small muted">(one finish across the parts)</span>
              <select value={s.default_shade_code ?? ''} disabled={!editable}
                onChange={(e) => update((d) => { const x = d.body.slots.find((y) => y.slot_key === s.slot_key); if (x) x.default_shade_code = e.target.value || null; })}>
                {shadesFor(s.slot_key).map((sh) => <option key={sh.code} value={sh.code}>{sh.name}</option>)}
              </select>
            </label>
          ))}
        </div>
      </section>

      <section className="card guided-step">
        <h2><span className="g-num">!</span>Checks</h2>
        {price && <p className="small" style={{ margin: '0 0 6px' }}>Price {price.display}</p>}
        {findings.length === 0 ? <p className="small ok-text" style={{ margin: 0 }}>The parts are live, fit together and are priced.</p> : (
          <ul className="g-findings">
            {findings.map(({ r, x }, i) => (
              <li key={i} className={x.level}>
                <span className={`lvl ${x.level}`}>{x.level === 'error' ? 'Fix' : 'Note'}</span>
                <span>{x.message}<span className="g-why">{r.rule.title} · {BASIS[r.rule.basis]} · {r.rule.source.title}</span></span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card guided-step g-send">
        <h2><span className="g-num">3</span>Send for check</h2>
        <p className="small muted" style={{ margin: 0 }}>Save, then <b>Send for Category check</b> below. The size, the price and a source for each part are worked out on save.</p>
      </section>
    </div>
  );
}
