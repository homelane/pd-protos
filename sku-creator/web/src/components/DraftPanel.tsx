// The draft beside the chat: live 3D / plan, the key facts Claude has set,
// and what still stands between it and review.

import { buildGeometry, computePrice, drilling, elevationSvg, formatINR, getGenerator, hasCutList, needsCheck, planSvg, resolveParams, toDraft, CATALOGUE_INFO, catalogueOf } from '@sku/core';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Bundle, ChatSku } from '../lib/api';
import { CONCEPT_NOTE, KIND_INFO, makeColorFor, STATE_LABEL, useMeta } from '../lib/meta';
import { Viewer3D } from '../three/Viewer3D';

/** The chat's SKUs, when there are several. Picking one shows it here and makes it the one Claude edits next. */
function SkuSwitcher({ skus, onPick, switching }: { skus: ChatSku[]; onPick?: (id: string) => void; switching?: boolean }) {
  if (skus.length < 2) return null;
  return (
    <div className="sku-switch" role="tablist" aria-label="SKUs in this chat">
      <div className="small muted">{skus.length} SKUs in this chat. Claude edits the one shown.</div>
      <div className="sku-switch-list">
        {skus.map((x) => (
          <button key={x.id} role="tab" aria-selected={x.current} className={`sku-pill ${x.current ? 'on' : ''}`} disabled={switching && !x.current}
            onClick={() => onPick?.(x.id)} title={`${x.name}: v${x.version_no} ${STATE_LABEL[x.state]}${x.errors ? `, ${x.errors} to fix` : ', ready for review'}`}>
            <span className="mono">{x.code}</span>
            <span className={`tick ${x.errors ? 'todo' : 'ok'}`}>{x.errors ? x.errors : '✓'}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function DraftPanel({ bundle, skus = [], onPick, switching }: { bundle: Bundle | null; skus?: ChatSku[]; onPick?: (id: string) => void; switching?: boolean }) {
  const meta = useMeta();
  const [view, setView] = useState<'3d' | 'plan' | 'elevation'>('3d');
  const draft = useMemo(() => (bundle ? toDraft(bundle.sku, bundle.version) : null), [bundle]);
  const ir = useMemo(() => (draft ? buildGeometry(draft.body) : null), [draft]);
  const colorFor = useMemo(
    () => makeColorFor(meta, Object.fromEntries((draft?.body.slots ?? []).map((s) => [s.slot_key, s.default_shade_code]))),
    [meta, draft],
  );

  if (!bundle || !draft) {
    return (
      <div className="card draft-panel empty-draft">
        <h2>Your draft appears here</h2>
        <p className="muted">Claude creates the SKU as soon as it can tell what the item is, then fills in what your files and messages state. You'll see it take shape in 3D, with its size, price and what's still missing.</p>
      </div>
    );
  }

  const { sku, version } = bundle;
  const b = draft.body;
  const gen = getGenerator(b.generator_key);
  const hidden = new Set(gen?.hiddenParams?.(resolveParams(b.parameters)) ?? []);
  const price = computePrice(b.pricing_model, b.pricing, ir?.metrics ?? { units: 1 });
  const toConfirm = b.evidence.filter(needsCheck);
  const errors = bundle.validation.filter((v) => v.level === 'error');
  const model = b.geometry.model;
  const shade = (code?: string | null) => meta.shades.find((s) => s.code === code);
  const size = sku.kind === 'hosted' || (sku.kind === 'site' && !gen?.usesStatedDims) ? 'from the room'
    : b.width_mm || b.depth_mm || b.height_mm ? `${b.width_mm ?? '?'} x ${b.depth_mm ?? '?'} x ${b.height_mm ?? '?'} mm` : 'not stated';

  return (
    <div className="card draft-panel">
      <SkuSwitcher skus={skus} onPick={onPick} switching={switching} />
      <div className="section">
        <div className="row" style={{ alignItems: 'center', gap: 8 }}>
          <span className="code mono muted">{sku.code}</span>
          <span className={`badge cat-${catalogueOf(sku.kind)}`}>{CATALOGUE_INFO[catalogueOf(sku.kind)].label}</span>
          <span className={`badge kind-${sku.kind}`}>{KIND_INFO[sku.kind].label}</span>
          {sku.origin === 'concept' && <span className="badge concept" title={CONCEPT_NOTE}>Concept</span>}
          <span className={`badge state-${version.state}`}>v{version.version_no} {STATE_LABEL[version.state]}</span>
        </div>
        <h2 style={{ marginTop: 6 }}>{sku.name}</h2>
        <div className="small muted">{sku.category_name}{sku.brand ? ` · ${sku.brand}` : ''}{gen ? ` · ${gen.label}` : ''}</div>
      </div>
      <div className="tabs">
        <button className={`tab ${view === '3d' ? 'on' : ''}`} onClick={() => setView('3d')}>3D</button>
        <button className={`tab ${view === 'plan' ? 'on' : ''}`} onClick={() => setView('plan')} disabled={!ir}>{ir?.planStyle === 'rcp' ? 'Ceiling plan' : 'Plan'}</button>
        {ir?.planStyle !== 'rcp' && <button className={`tab ${view === 'elevation' ? 'on' : ''}`} onClick={() => setView('elevation')} disabled={!ir}>Elevation</button>}
      </div>
      <div className="stage" style={{ height: 280 }}>
        <div style={{ display: view === '3d' ? 'block' : 'none', width: '100%', height: '100%' }}>
          <Viewer3D ir={ir} colorFor={colorFor} fitKey={`${version.id}|${b.generator_key}|${!!model}|${Math.round((ir?.bounds.w ?? 0) / 300)}`}
            model={model ? { url: `/files/${model.storage_key}`, uniform_scale: model.uniform_scale, rot_y_deg: model.rot_y_deg } : null} />
        </div>
        {view === 'plan' && ir && <div className="svg-view" dangerouslySetInnerHTML={{ __html: planSvg(ir, { colorFor }) }} />}
        {view === 'elevation' && ir && <div className="svg-view" dangerouslySetInnerHTML={{ __html: elevationSvg(ir, { colorFor, drilling: hasCutList(ir) ? drilling(ir) : null }) }} />}
      </div>
      <div className="section">
        <table className="facts">
          <tbody>
            <tr><th>Size</th><td>{size}</td></tr>
            <tr><th>Price</th><td>{price.complete ? `${formatINR(price.total)}${b.pricing_model === 'per_length' ? ` at default size (${formatINR(b.pricing.rate_per_rft ?? 0)}/rft)` : b.pricing_model === 'per_area' ? ' per preview area' : ''}` : 'not stated'}</td></tr>
            {b.parameters.filter((p) => p.type !== 'text' && !hidden.has(p.key) && p.scope !== 'host').map((p) => (
              <tr key={p.key}><th>{p.label}</th><td>{p.type === 'enum' ? p.options?.find((o) => o.value === p.default_value)?.label ?? String(p.default_value) : p.type === 'boolean' ? (p.default_value ? 'Yes' : 'No') : `${p.default_value}${p.unit && p.unit !== 'count' ? ` ${p.unit}` : ''}`}</td></tr>
            ))}
            {b.slots.map((s) => (
              <tr key={s.slot_key}><th>{s.label}</th><td>
                {shade(s.default_shade_code) ? <><span className="dot" style={{ background: shade(s.default_shade_code)?.preview_hex ?? '#eee' }} /> {shade(s.default_shade_code)?.name}</> : 'not set'}
              </td></tr>
            ))}
            {b.interfaces.map((i) => (
              <tr key={`${i.interface_code}-${i.role}`}><th>{i.role === 'requires' ? 'Needs' : 'Provides'}</th><td>{meta.interface_types.find((t) => t.code === i.interface_code)?.name}: {Object.entries(i.spec).map(([k, v]) => `${k.replace('_mm', '')} ${v}`).join(', ') || 'size not stated'}</td></tr>
            ))}
            {b.evidence.filter((e) => e.field_path.startsWith('spec.')).map((e) => (
              <tr key={e.field_path}><th>{e.field_path.slice(5).replace(/_/g, ' ')}</th><td>{String(e.value)}</td></tr>
            ))}
            <tr><th>Sources</th><td>{bundle.references.map((r, i) => `R${i + 1} ${r.title}`).join(', ') || 'none'}</td></tr>
          </tbody>
        </table>
      </div>
      <div className="section">
        {toConfirm.length > 0 && <p className="small" style={{ margin: '0 0 6px', color: '#9A4D12' }}><b>{toConfirm.length}</b> value{toConfirm.length === 1 ? '' : 's'} read from a photo, a drawing or an estimate: not checked against a source. The Category checker sees {toConfirm.length === 1 ? 'it' : 'them'}; nothing for you to confirm.</p>}
        {errors.length === 0 ? <p className="small" style={{ margin: 0, color: 'var(--royal)' }}>Ready for review.</p> : (
          <ul className="checks">
            {errors.slice(0, 6).map((e, i) => <li key={i}>{e.message}</li>)}
            {errors.length > 6 && <li className="muted">and {errors.length - 6} more</li>}
          </ul>
        )}
        <Link className="btn solid small" style={{ marginTop: 10 }} to={`/sku/${sku.id}`}>Open in editor</Link>
      </div>
    </div>
  );
}
