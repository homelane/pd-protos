import {
  buildGeometry, generatorsFor, getGenerator, makeCode, PROP_ZONES, resolveParams, type Evidence, type GeneratorOutput, type MountType, type Parameter, type PricingModel, type PropZone, type VersionBody,
} from '@sku/core';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { api, type Bundle } from '../lib/api';
import { attest, evFor, upsertEv, type Draft } from '../lib/draft';
import { useMeta } from '../lib/meta';
import { EvidenceChip } from './Evidence';

const ZONE_LABEL: Record<PropZone, string> = { kitchen: 'Kitchen', living: 'Living room', bedroom: 'Bedroom', bath: 'Bathroom', wall: 'On a wall', stair: 'Staircase' };

interface Props {
  bundle: Bundle;
  draft: Draft;
  update: (fn: (d: Draft) => void) => void;
  editable: boolean;
  ir: GeneratorOutput | null;
  actor: string;
  onBundle: (b: Bundle) => void;
  notify: (msg: string, kind?: 'error' | 'info') => void;
  dirty: boolean;
  /** show only this tab's sections (the editor's tabs); all of them when unset */
  tab?: DefTab;
}

/** The editor's tabs over the definition, and the sections each one shows. */
export type DefTab = 'basics' | 'size' | 'options' | 'finishes' | 'fits' | 'price' | 'specs';
export const DEF_TABS: { key: DefTab; label: string; sections: string[] }[] = [
  { key: 'basics', label: 'Basics', sections: ['identity', 'notes'] },
  { key: 'size', label: 'Size & model', sections: ['geometry', 'placement'] },
  { key: 'options', label: 'Options', sections: ['parameters'] },
  { key: 'finishes', label: 'Finishes', sections: ['slots'] },
  { key: 'fits', label: 'Hardware & fits', sections: ['hardware', 'interfaces'] },
  { key: 'price', label: 'Price', sections: ['pricing'] },
  { key: 'specs', label: 'Specs', sections: ['specs'] },
];
/** The tab a field is edited on (for the checklist and the tab counts). */
export function tabOfField(field: string | null | undefined): DefTab | null {
  if (!field) return null;
  if (/^(width|depth|height)_mm|^geometry|^generator|^mount|^placement/.test(field)) return 'size';
  if (field.startsWith('param.')) return 'options';
  if (field.startsWith('slot')) return 'finishes';
  if (field.startsWith('interface') || field.startsWith('hardware')) return 'fits';
  if (field.startsWith('pricing')) return 'price';
  if (field.startsWith('spec.')) return 'specs';
  if (/^(name|code|category|kind|brand|label|notes)/.test(field)) return 'basics';
  return null;
}
const TabCtx = createContext<DefTab | undefined>(undefined);

const MOUNTS: [MountType, string][] = [['floor', 'Floor'], ['wall', 'Wall'], ['ceiling', 'Ceiling'], ['countertop', 'Countertop'], ['hosted', 'Hosted in another SKU or the room'], ['none', 'None (surface)']];
const PRICING: [PricingModel, string][] = [['fixed', 'Fixed price (MRP)'], ['per_length', 'Per running foot'], ['per_area', 'Per square foot'], ['composite', 'Built up from quantities']];

function Section({ id, title, sub, children, action }: { id: string; title: string; sub?: string; children: ReactNode; action?: ReactNode }) {
  const tab = useContext(TabCtx);
  if (tab && !DEF_TABS.find((t) => t.key === tab)?.sections.includes(id)) return null;
  return (
    <div className="section" id={`sec-${id}`}>
      <div className="section-head"><h2>{title}{sub && <span className="sub"> · {sub}</span>}</h2>{action}</div>
      {children}
    </div>
  );
}

const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s));

export function DefinitionPanel({ bundle, draft, update, editable, ir, actor, onBundle, notify, dirty, tab }: Props) {
  const meta = useMeta();
  const { sku } = bundle;
  const b = draft.body;
  const gen = getGenerator(b.generator_key);
  const generated = (() => {
    if (sku.kind !== 'parametric' || !gen) return null;
    try { const ir = buildGeometry(b); return ir ? { width_mm: Math.round(ir.bounds.w), depth_mm: Math.round(ir.bounds.d), height_mm: Math.round(ir.bounds.h) } : null; } catch { return null; }
  })();
  const modelInput = useRef<HTMLInputElement>(null);
  const [newSlot, setNewSlot] = useState('');

  const chip = (path: string, value?: unknown) => (
    <EvidenceChip ev={evFor(b, path)} refs={bundle.references} editable={editable} path={path} value={value} actor={actor}
      onConfirm={() => update((d) => { const e = evFor(d.body, path); if (e) upsertEv(d.body, { ...e, confirmed_by: actor, confirmed_at: new Date().toISOString() }); })}
      onChange={(e: Evidence) => update((d) => upsertEv(d.body, e))}
      onRemove={() => update((d) => { d.body.evidence = d.body.evidence.filter((x) => x.field_path !== path); })} />
  );

  const cats = meta.categories.filter((c) => c.parent_id !== null || !meta.categories.some((x) => x.parent_id === c.id));
  const parents = new Map(meta.categories.map((c) => [c.id, c.name]));
  const specFacts = b.evidence.filter((e) => e.field_path.startsWith('spec.'));
  const model = b.geometry.model;
  const metricKeys = Object.keys(ir?.metrics ?? {});

  const setDim = (key: 'width_mm' | 'depth_mm' | 'height_mm', v: number | null) =>
    update((d) => { d.body[key] = v; if (v == null) d.body.evidence = d.body.evidence.filter((e) => e.field_path !== key); else attest(d.body, key, v, actor); });

  const hidden = new Set(gen?.hiddenParams?.(resolveParams(b.parameters)) ?? []);
  const setParam = (i: number, patch: Partial<Parameter>) => update((d) => {
    d.body.parameters[i] = { ...d.body.parameters[i], ...patch };
    const g = getGenerator(d.body.generator_key);
    if (g?.mountFor && 'default_value' in patch) d.body.mount = g.mountFor(resolveParams(d.body.parameters));
  });

  const switchGenerator = (key: string) => update((d) => {
    const g = getGenerator(key);
    d.body.generator_key = key || null;
    if (g) {
      d.body.parameters = structuredClone(g.params);
      const keep = new Map(d.body.slots.map((s) => [s.slot_key, s]));
      d.body.slots = g.slots.map((s, i) => keep.get(s.slot_key) ?? { slot_key: s.slot_key, label: s.label, substrate_code: s.substrate_code ?? null, default_shade_code: null, options: [], sort_order: i });
      if (key === 'modular.wallUnit@1') d.body.mount = 'wall';
    }
  });

  const uploadModel = async (f: File) => {
    if (dirty) { notify('Save your changes before uploading a model', 'error'); return; }
    try { onBundle(await api.uploadModel(bundle.version.id, f)); notify('Model uploaded and checked against the stated size'); }
    catch (e) { notify((e as Error).message, 'error'); }
  };

  return (
    <TabCtx.Provider value={tab}>
    <div className="card">
      <Section id="identity" title="Identity">
        <div className="form-grid">
          <label className="field">Code<input value={sku.code} disabled /></label>
          <label className="field">Version label <span className="hint">upstream label, e.g. V3 2026</span>
            <input value={b.label ?? ''} disabled={!editable} onChange={(e) => update((d) => { d.body.label = e.target.value; })} />
          </label>
          <label className="field full">Name {evFor(b, 'name') && chip('name')}
            <input value={draft.sku.name} disabled={!editable} onChange={(e) => update((d) => { d.sku.name = e.target.value; if (evFor(d.body, 'name')) attest(d.body, 'name', e.target.value, actor); })} />
          </label>
          <label className="field">Category
            <select value={draft.sku.category_code} disabled={!editable} onChange={(e) => update((d) => { d.sku.category_code = e.target.value; })}>
              {cats.map((c) => <option key={c.code} value={c.code}>{c.parent_id ? `${parents.get(c.parent_id)} / ` : ''}{c.name}</option>)}
            </select>
          </label>
          <label className="field">Product line
            <select value={draft.sku.product_line_code ?? ''} disabled={!editable} onChange={(e) => update((d) => { d.sku.product_line_code = e.target.value || null; })}>
              <option value="">Not set</option>
              {meta.product_lines.map((p) => <option key={p.code} value={p.code}>{p.name}</option>)}
            </select>
          </label>
          <label className="field">Brand {evFor(b, 'brand') && chip('brand')}
            <input value={draft.sku.brand ?? ''} disabled={!editable} onChange={(e) => update((d) => { d.sku.brand = e.target.value || null; if (evFor(d.body, 'brand')) attest(d.body, 'brand', e.target.value, actor); })} />
          </label>
          <label className="field">Family code <span className="hint">groups size or colour variants</span>
            <input value={draft.sku.family_code ?? ''} disabled={!editable} onChange={(e) => update((d) => { d.sku.family_code = e.target.value || null; })} />
          </label>
          <label className="field full">Catalogue KB id <span className="hint">FinishedGood in the ontology, e.g. fg:sp-kit-float-kitchen-2024</span>
            <input value={draft.sku.ontology_id ?? ''} disabled={!editable} onChange={(e) => update((d) => { d.sku.ontology_id = e.target.value || null; })} />
          </label>
        </div>
      </Section>

      <Section id="geometry" title="Geometry" sub={gen?.label ?? 'no generator'}>
        <div className="form-grid">
          <label className="field full">Generator
            <select value={b.generator_key ?? ''} disabled={!editable} onChange={(e) => switchGenerator(e.target.value)}>
              <option value="">{sku.kind === 'fixed' ? 'None (uploaded model only)' : 'Choose a generator'}</option>
              {generatorsFor(sku.kind).map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
            </select>
            {gen && <span className="hint">{gen.description}</span>}
          </label>
          <label className="field">Mount
            <select value={b.mount} disabled={!editable} onChange={(e) => update((d) => { d.body.mount = e.target.value as MountType; })}>
              {MOUNTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
        </div>
        {(sku.kind === 'fixed' || sku.kind === 'parametric' || (sku.kind === 'site' && gen?.usesStatedDims)) && (
          <div style={{ marginTop: 12 }}>
            <div className="dims">
              {(['width_mm', 'depth_mm', 'height_mm'] as const).map((k) => {
                // made to measure: the size its parameters make now, worked out here (saved with the version), never asked for
                const made = sku.kind === 'parametric' ? generated?.[k] ?? null : null;
                return (
                  <div className="dim" key={k}>
                    <span className="lbl">{k.replace('_mm', '').replace(/^./, (c) => c.toUpperCase())} (mm)</span>
                    <input type="number" value={made ?? b[k] ?? ''} disabled={!editable || sku.kind === 'parametric'}
                      placeholder={sku.kind === 'parametric' ? 'from its parameters' : 'not stated'} onChange={(e) => setDim(k, numOrNull(e.target.value))} />
                    {sku.kind === 'parametric' ? <span className="ev-generated" title="Worked out from the generator at its default parameters">From its parameters</span> : chip(k, b[k])}
                  </div>
                );
              })}
            </div>
            {sku.kind === 'parametric' && <p className="small muted">The nominal size is the size the generator makes at the default parameters: change them in Options and it follows.</p>}
          </div>
        )}
        {(sku.kind === 'hosted' || (sku.kind === 'site' && !gen?.usesStatedDims)) && <p className="small muted">Size comes from the room at placement. Room parameters below are preview values only.</p>}
        {sku.kind === 'fixed' && (
          <div className="slot" style={{ marginTop: 12 }}>
            <div className="slot-head">
              <h3 className="grow">3D model</h3>
              {model && editable && <button className="link-btn danger small" onClick={async () => onBundle(await api.deleteAsset(bundle.version.id, 'model'))}>Remove</button>}
            </div>
            {model ? (
              <>
                <div className="small">
                  Model box {Math.round(model.bbox_m.x * 1000)} x {Math.round(model.bbox_m.y * 1000)} x {Math.round(model.bbox_m.z * 1000)} mm (W x H x D as authored)
                  {model.uniform_scale !== 1 && <>, scaled x{model.uniform_scale}</>}
                </div>
                <div className={`small ${model.max_mismatch_pct != null && model.max_mismatch_pct > 5 ? 'error-text' : 'muted'}`}>
                  {model.max_mismatch_pct == null ? 'State W, H and D to check the model against them.'
                    : `Off the stated size by up to ${model.max_mismatch_pct}% (W ${model.mismatch_pct.w ?? '-'}%, H ${model.mismatch_pct.h ?? '-'}%, D ${model.mismatch_pct.d ?? '-'}%).`}
                </div>
                <label className="field" style={{ maxWidth: 220 }}>Facing (turn about vertical)
                  <select value={model.rot_y_deg} disabled={!editable} onChange={(e) => update((d) => { d.body.geometry = { ...d.body.geometry, model: { ...d.body.geometry.model!, rot_y_deg: Number(e.target.value) } }; })}>
                    {[0, 90, 180, 270].map((r) => <option key={r} value={r}>{r}°</option>)}
                  </select>
                </label>
              </>
            ) : <p className="small muted" style={{ margin: 0 }}>No model yet. The proxy stands in. Upload a brand GLB or an image-to-3D result.</p>}
            {editable && (
              <div>
                <button className="btn small" onClick={() => modelInput.current?.click()}>{model ? 'Replace model' : 'Upload .glb'}</button>
                <input ref={modelInput} type="file" accept=".glb" hidden onChange={(e) => e.target.files?.[0] && uploadModel(e.target.files[0])} />
              </div>
            )}
          </div>
        )}
      </Section>

      {b.parameters.length > 0 && (
        <Section id="parameters" title="Parameters" sub="ranges the room builder may use"
          action={editable && gen ? <button className="link-btn small" onClick={() => switchGenerator(gen.key)}>Reset to generator defaults</button> : undefined}>
          <table className="tbl">
            <thead><tr><th>Parameter</th><th>Min</th><th>Max</th><th>Step</th><th>Default</th></tr></thead>
            <tbody>
              {b.parameters.map((p, i) => (
                <tr key={p.key} className={p.scope === 'host' ? 'scope-host' : ''} style={hidden.has(p.key) ? { opacity: 0.45 } : undefined}
                  title={hidden.has(p.key) ? 'Not used at the current defaults' : undefined}>
                  <td>
                    <div><b>{p.label}</b>{p.unit && p.unit !== 'count' ? <span className="muted"> ({p.unit})</span> : ''}</div>
                    <div className="small muted">{p.scope === 'host' ? 'Set by the room' : p.key}{evFor(b, `param.${p.key}`) ? ' · ' : ''}{evFor(b, `param.${p.key}`) && chip(`param.${p.key}`)}</div>
                  </td>
                  {p.type === 'number' ? (
                    <>
                      {(['min_value', 'max_value', 'step'] as const).map((k) => (
                        <td className="num" key={k}><input type="number" value={p[k] ?? ''} disabled={!editable} onChange={(e) => setParam(i, { [k]: numOrNull(e.target.value) })} /></td>
                      ))}
                      <td className="num"><input type="number" value={Number(p.default_value)} disabled={!editable}
                        onChange={(e) => { setParam(i, { default_value: Number(e.target.value) }); if (evFor(b, `param.${p.key}`)) update((d) => attest(d.body, `param.${p.key}`, Number(e.target.value), actor)); }} /></td>
                    </>
                  ) : p.type === 'enum' ? (
                    <>
                      <td colSpan={3} className="small muted">{p.options?.map((o) => o.label).join(', ')}</td>
                      <td><select value={String(p.default_value)} disabled={!editable} onChange={(e) => setParam(i, { default_value: e.target.value })}>
                        {p.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select></td>
                    </>
                  ) : (
                    <>
                      <td colSpan={3} className="small muted">Yes / no</td>
                      <td><select value={String(p.default_value)} disabled={!editable} onChange={(e) => setParam(i, { default_value: e.target.value === 'true' })}>
                        <option value="true">Yes</option><option value="false">No</option>
                      </select></td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      <Section id="slots" title="Finishes" sub="what each surface may be finished in"
        action={editable ? (
          <span className="row" style={{ gap: 6 }}>
            <input placeholder="new slot key" value={newSlot} style={{ width: 120, padding: '4px 8px', fontSize: 12 }} onChange={(e) => setNewSlot(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))} />
            <button className="btn small ghost" disabled={!/^[a-z][a-z0-9_]*$/.test(newSlot) || b.slots.some((s) => s.slot_key === newSlot)}
              onClick={() => { update((d) => { d.body.slots.push({ slot_key: newSlot, label: newSlot.replace(/_/g, ' '), default_shade_code: null, substrate_code: null, options: [] }); }); setNewSlot(''); }}>Add slot</button>
          </span>
        ) : undefined}>
        {b.slots.length === 0 && <p className="small muted">No finish slots. Traded goods usually have none; their colour is part of the product.</p>}
        <div className="ref-list">
          {b.slots.map((s, si) => {
            const allowed = meta.shades.filter((sh) => s.options.some((o) => o.finish_code === sh.finish_code && (!o.shade_code || o.shade_code === sh.code)));
            return (
              <div className="slot" key={s.slot_key}>
                <div className="slot-head">
                  <input value={s.label} disabled={!editable} style={{ fontWeight: 700, flex: 1 }} onChange={(e) => update((d) => { d.body.slots[si].label = e.target.value; })} />
                  <select value={s.substrate_code ?? ''} disabled={!editable} title="Substrate" onChange={(e) => update((d) => { d.body.slots[si].substrate_code = e.target.value || null; })}>
                    <option value="">Substrate not stated</option>
                    {meta.materials.map((m) => <option key={m.code} value={m.code}>{m.name}</option>)}
                  </select>
                  {editable && <button className="link-btn danger small" onClick={() => update((d) => { d.body.slots.splice(si, 1); })}>Remove</button>}
                </div>
                {evFor(b, `slot.${s.slot_key}`) && <div>{chip(`slot.${s.slot_key}`, s.default_shade_code)}</div>}
                <div className="finish-tags">
                  {s.options.map((o, oi) => (
                    <span className="finish-tag" key={`${o.finish_code}-${o.shade_code}`}>
                      {meta.finishes.find((f) => f.code === o.finish_code)?.name ?? o.finish_code}{o.shade_code ? `: ${meta.shades.find((x) => x.code === o.shade_code)?.name}` : ' (all shades)'}
                      {editable && <button aria-label="Remove finish" onClick={() => update((d) => { d.body.slots[si].options.splice(oi, 1); })}>×</button>}
                    </span>
                  ))}
                  {editable && (
                    <select value="" style={{ padding: '2px 6px', fontSize: 12 }} onChange={(e) => {
                      const [finish_code, shade_code] = e.target.value.split('|');
                      if (finish_code) update((d) => { d.body.slots[si].options.push({ finish_code, shade_code: shade_code || null }); });
                    }}>
                      <option value="">+ finish</option>
                      {meta.finishes.filter((f) => { const allowed = gen?.slots.find((t) => t.slot_key === s.slot_key)?.finishes; return !allowed || allowed.includes(f.code); }).map((f) => (
                        <optgroup key={f.code} label={f.name}>
                          <option value={`${f.code}|`}>{f.name}, all shades</option>
                          {meta.shades.filter((sh) => sh.finish_code === f.code).map((sh) => <option key={sh.code} value={`${f.code}|${sh.code}`}>{sh.name}</option>)}
                        </optgroup>
                      ))}
                    </select>
                  )}
                </div>
                {allowed.length > 0 && (
                  <div>
                    <div className="small muted" style={{ marginBottom: 4 }}>Default shade: {meta.shades.find((x) => x.code === s.default_shade_code)?.name ?? 'none'}</div>
                    <div className="swatches">
                      {allowed.map((sh) => (
                        <button key={sh.code} className={`swatch ${s.default_shade_code === sh.code ? 'on' : ''}`} title={`${sh.name}${sh.preview_hex ? '' : ' (no preview colour)'}`}
                          style={{ background: sh.preview_hex ?? 'repeating-linear-gradient(45deg,#eee,#eee 4px,#fff 4px,#fff 8px)' }}
                          disabled={!editable} onClick={() => update((d) => { d.body.slots[si].default_shade_code = sh.code; })} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Section>

      {(sku.kind === 'parametric' || b.hardware.length > 0) && (() => {
        // hardware by make and model (rules/hardware.ts): the rule's picks, and the other makes the library fits
        const results = bundle.rules?.results ?? [];
        const ruled = results.filter((r) => r.rule.id.startsWith('hw.')).flatMap((r) => r.derived.filter((d) => d.field.startsWith('hardware.')));
        const choices = new Map(results.filter((r) => r.rule.id === 'hw.choices').flatMap((r) => r.allowed).map((a) => [a.field.slice('hardware.'.length), a.options]));
        const choose = (i: number, component: string, v: string) => update((d) => {
          const [make, ...rest] = v.split('|'), model = rest.join('|');
          d.body.hardware[i] = { ...d.body.hardware[i], hardware_code: makeCode(make) ?? d.body.hardware[i].hardware_code, model, part_no: null };
          // a person's choice among what the library fits: kept on save (the rule doesn't write over it)
          upsertEv(d.body, { field_path: `hardware.${component}`, value: { make, model }, reference_id: null, locator: 'chosen: hw.choices', quote: null,
            method: 'manual', confidence: 'high', confirmed_by: actor, confirmed_at: new Date().toISOString() });
        });
        return (
        <Section id="hardware" title="Hardware" sub="by make and model"
          action={editable ? <button className="btn small ghost" onClick={() => update((d) => { d.body.hardware.push({ hardware_code: meta.hardware[0]?.code ?? '', component: 'Hinge', qty_rule: '' }); })}>Add</button> : undefined}>
          {b.hardware.length === 0 ? (ruled.length
            ? <><p className="small muted">From the module library, recorded with the next version saved:</p>
                <ul className="small">{ruled.map((d) => <li key={d.field}><b>{d.label}</b> {d.display}</li>)}</ul></>
            : <p className="small muted">Not stated.</p>) : (
            <table className="tbl">
              <thead><tr><th>Make</th><th>Component</th><th>Model</th><th>Quantity</th><th /></tr></thead>
              <tbody>
                {b.hardware.map((h, i) => {
                  const opts = choices.get(h.component) ?? [];
                  const cur = String(opts.find((o) => String(o.value).toLowerCase() === `${meta.hardware.find((x) => x.code === h.hardware_code)?.name ?? ''}|${h.model ?? ''}`.toLowerCase())?.value ?? '');
                  return (
                  <tr key={i}>
                    <td><select value={h.hardware_code} disabled={!editable} onChange={(e) => update((d) => { d.body.hardware[i].hardware_code = e.target.value; })}>
                      {meta.hardware.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
                    </select></td>
                    <td><input value={h.component} disabled={!editable} onChange={(e) => update((d) => { d.body.hardware[i].component = e.target.value; })} /></td>
                    <td>{opts.length > 1 && editable
                      ? <select value={cur} onChange={(e) => choose(i, h.component, String(e.target.value))}>
                          {!cur && <option value="">{h.model ?? 'Choose'}</option>}
                          {opts.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
                        </select>
                      : <input value={h.model ?? ''} disabled={!editable} onChange={(e) => update((d) => { d.body.hardware[i].model = e.target.value; })} />}
                      {h.part_no ? <div className="small muted">Part {h.part_no}</div> : null}</td>
                    <td><input value={h.qty_rule ?? ''} disabled={!editable} onChange={(e) => update((d) => { d.body.hardware[i].qty_rule = e.target.value; })} /></td>
                    <td>{editable && <button className="link-btn danger small" onClick={() => update((d) => { d.body.hardware.splice(i, 1); })}>Remove</button>}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </Section>
        );
      })()}

      <Section id="interfaces" title="Fits with other SKUs" sub="cutouts and niches"
        action={editable ? <button className="btn small ghost" onClick={() => update((d) => { d.body.interfaces.push({ interface_code: meta.interface_types[0].code, role: 'requires', spec: {} }); })}>Add</button> : undefined}>
        {b.interfaces.length === 0 && <p className="small muted">None. Built-in appliances need a cutout; units with a niche provide one.</p>}
        <div className="ref-list">
          {b.interfaces.map((it, i) => {
            const type = meta.interface_types.find((t) => t.code === it.interface_code);
            const path = `interface.${it.interface_code}.${it.role}`;
            const derived = evFor(b, path)?.method === 'derived';
            return (
              <div className="slot" key={`${it.interface_code}-${it.role}-${i}`}>
                <div className="slot-head">
                  <select value={it.role} disabled={!editable || derived} onChange={(e) => update((d) => { d.body.interfaces[i].role = e.target.value as 'provides' | 'requires'; })}>
                    <option value="requires">Needs</option><option value="provides">Provides</option>
                  </select>
                  <select className="grow" value={it.interface_code} disabled={!editable || derived} onChange={(e) => update((d) => { d.body.interfaces[i].interface_code = e.target.value; })}>
                    {meta.interface_types.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
                  </select>
                  {editable && !derived && <button className="link-btn danger small" onClick={() => update((d) => { d.body.interfaces.splice(i, 1); })}>Remove</button>}
                </div>
                <div className="dims">
                  {(type?.spec_keys ?? []).map((k) => (
                    <div className="dim" key={k}>
                      <span className="lbl">{({ w_mm: 'Width', h_mm: 'Height', d_mm: 'Depth' } as Record<string, string>)[k] ?? k} (mm)</span>
                      <input type="number" value={it.spec[k] ?? ''} disabled={!editable || derived} placeholder="not stated"
                        onChange={(e) => update((d) => {
                          const v = numOrNull(e.target.value);
                          const spec = { ...d.body.interfaces[i].spec };
                          if (v == null) delete spec[k]; else spec[k] = v;
                          d.body.interfaces[i].spec = spec;
                          attest(d.body, path, spec, actor);
                        })} />
                    </div>
                  ))}
                </div>
                <div>{chip(path, it.spec)}</div>
              </div>
            );
          })}
          {bundle.matches.map((m) => (
            <div key={`${m.role}-${m.other_sku_id}-${m.interface_code}`} className={`match ${m.fits ? 'fit' : 'nofit'}`}>
              <span className="mark">{m.fits ? '✓' : '✕'}</span>
              <span>
                {m.role === 'requires' ? 'Fits into' : 'Takes'} <a href={`/sku/${m.other_sku_id}`}>{m.other_code}</a> {m.other_name} <span className="muted">({m.other_state.replace('_', ' ')})</span>
                <br /><span className="muted">{Object.entries(m.detail ?? {}).map(([k, v]) => `${k.replace('_mm', '')} ${v.required ?? '?'} needs ${v.provided ?? '?'}`).join(' · ').replace(/needs/g, m.role === 'requires' ? 'into' : 'from')}</span>
              </span>
            </div>
          ))}
          {dirty && b.interfaces.length > 0 && <p className="small muted" style={{ margin: 0 }}>Matches refresh when you save.</p>}
        </div>
      </Section>

      <Section id="pricing" title="Pricing" sub="INR">
        <div className="form-grid">
          <label className="field">Model
            <select value={b.pricing_model ?? ''} disabled={!editable} onChange={(e) => update((d) => { d.body.pricing_model = (e.target.value || null) as PricingModel | null; })}>
              <option value="">Not set</option>
              {PRICING.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          {b.pricing_model && b.pricing_model !== 'composite' && (() => {
            const key = ({ fixed: 'mrp', per_length: 'rate_per_rft', per_area: 'rate_per_sqft' } as const)[b.pricing_model];
            return (
              <label className="field">{({ mrp: 'MRP', rate_per_rft: 'Rate per running foot', rate_per_sqft: 'Rate per square foot' } as const)[key]}
                <input type="number" value={b.pricing[key] ?? ''} disabled={!editable} onChange={(e) => update((d) => {
                  d.body.pricing = { ...d.body.pricing, [key]: numOrNull(e.target.value) ?? undefined };
                  attest(d.body, 'pricing', d.body.pricing, actor);
                })} />
              </label>
            );
          })()}
        </div>
        {b.pricing_model === 'composite' && (
          <table className="tbl" style={{ marginTop: 12 }}>
            <thead><tr><th>Line</th><th>Quantity from</th><th>Rate</th><th /></tr></thead>
            <tbody>
              {(b.pricing.terms ?? []).map((t, i) => (
                <tr key={i}>
                  <td><input value={t.label} disabled={!editable} onChange={(e) => update((d) => { d.body.pricing.terms![i].label = e.target.value; attest(d.body, 'pricing', d.body.pricing, actor); })} /></td>
                  <td><select value={t.metric} disabled={!editable} onChange={(e) => update((d) => { d.body.pricing.terms![i].metric = e.target.value; attest(d.body, 'pricing', d.body.pricing, actor); })}>
                    {[...new Set([t.metric, ...metricKeys])].map((k) => <option key={k} value={k}>{k}</option>)}
                  </select></td>
                  <td className="num"><input type="number" value={t.rate} disabled={!editable} onChange={(e) => update((d) => { d.body.pricing.terms![i].rate = Number(e.target.value); attest(d.body, 'pricing', d.body.pricing, actor); })} /></td>
                  <td>{editable && <button className="link-btn danger small" onClick={() => update((d) => { d.body.pricing.terms!.splice(i, 1); })}>Remove</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {b.pricing_model === 'composite' && editable && (
          <button className="btn small ghost" style={{ marginTop: 8 }} onClick={() => update((d) => { d.body.pricing = { ...d.body.pricing, terms: [...(d.body.pricing.terms ?? []), { label: 'New line', metric: metricKeys[0] ?? 'units', rate: 0 }] }; })}>Add line</button>
        )}
        <div style={{ marginTop: 8 }}>{chip('pricing', b.pricing)}</div>
      </Section>

      <Section id="placement" title="Placement" sub="rules the room builder applies">
        {sku.kind === 'fixed' && draft.sku.category_code === 'furniture.decor' && (
          <label className="field" style={{ maxWidth: 320, marginBottom: 10 }}>Room it styles in SpaceCraft
            <select value={b.placement.zone ?? ''} disabled={!editable} onChange={(e) => update((d) => { d.body.placement = { ...d.body.placement, zone: (e.target.value || undefined) as PropZone | undefined }; })}>
              <option value="">From its name and mounting</option>
              {PROP_ZONES.map((z) => <option key={z} value={z}>{ZONE_LABEL[z]}</option>)}
            </select>
          </label>
        )}
        <div className="dims" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          {(['front', 'sides', 'top', 'back'] as const).map((k) => (
            <div className="dim" key={k}>
              <span className="lbl">Clear {k} (mm)</span>
              <input type="number" value={b.placement.clearance_mm?.[k] ?? ''} disabled={!editable} placeholder="none"
                onChange={(e) => update((d) => { d.body.placement = { ...d.body.placement, clearance_mm: { ...d.body.placement.clearance_mm, [k]: numOrNull(e.target.value) ?? undefined } }; })} />
            </div>
          ))}
        </div>
      </Section>

      {specFacts.length > 0 && (
        <Section id="specs" title="Spec facts" sub="stated values with their sources">
          <table className="tbl">
            <tbody>
              {specFacts.map((e) => (
                <tr key={e.field_path}>
                  <td><b>{e.field_path.slice(5).replace(/_/g, ' ')}</b></td>
                  <td className="mono">{String(e.value)}</td>
                  <td>{chip(e.field_path, e.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      <Section id="notes" title="Notes">
        <textarea rows={3} style={{ width: '100%' }} value={b.notes ?? ''} disabled={!editable} placeholder="Anything a reviewer or the room builder team should know"
          onChange={(e) => update((d) => { d.body.notes = e.target.value; })} />
      </Section>
    </div>
    </TabCtx.Provider>
  );
}

export type { VersionBody };
