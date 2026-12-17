import { computePrice, drilling, elevationSvg, formatINR, getGenerator, hasCutList, planSvg, resolveParams, type GeneratorOutput, type ParamValue, type Part } from '@sku/core';
import { useMemo, useRef, useState } from 'react';
import { api, type Bundle } from '../lib/api';
import type { Draft } from '../lib/draft';
import { useMeta } from '../lib/meta';
import { Viewer3D, type ViewerHandle } from '../three/Viewer3D';
import { CutListView } from './CutListView';

interface Props {
  bundle: Bundle;
  draft: Draft;
  ir: GeneratorOutput | null;
  colorFor: (p: Part) => string;
  tryValues: Record<string, ParamValue>;
  setTry: (k: string, v: ParamValue | undefined) => void;
  picks: Record<string, string>;
  setPick: (slot: string, shade: string) => void;
  editable: boolean;
  dirty: boolean;
  onBundle: (b: Bundle) => void;
  notify: (msg: string, kind?: 'error' | 'info') => void;
}

type View = '3d' | 'plan' | 'elevation' | 'cut';

export function PreviewPanel({ bundle, draft, ir, colorFor, tryValues, setTry, picks, setPick, editable, dirty, onBundle, notify }: Props) {
  const meta = useMeta();
  const [view, setView] = useState<View>('3d');
  const [useModel, setUseModel] = useState(true);
  const [holes, setHoles] = useState(true);
  const [status, setStatus] = useState<string | null>(null);
  const viewer = useRef<ViewerHandle>(null);
  const b = draft.body;
  const model = b.geometry.model;
  const showModel = !!model && useModel;

  const svg = useMemo(() => {
    if (!ir || view === '3d' || view === 'cut') return '';
    return view === 'plan' ? planSvg(ir, { colorFor }) : elevationSvg(ir, { colorFor, drilling: holes && hasCutList(ir) ? drilling(ir) : null });
  }, [ir, view, colorFor, holes]);

  const price = useMemo(() => computePrice(b.pricing_model, b.pricing, ir?.metrics ?? { units: 1 }), [b.pricing_model, b.pricing, ir]);
  const fitKey = `${bundle.version.id}|${b.generator_key}|${showModel}|${ir?.planStyle}|${Math.round((ir?.bounds.w ?? 0) / 400)}|${Math.round((ir?.bounds.h ?? 0) / 400)}`;

  const capture = async () => {
    const url = viewer.current?.capture();
    if (!url) return;
    try { onBundle(await api.thumbnail(bundle.version.id, url)); notify('Thumbnail saved'); }
    catch (e) { notify((e as Error).message, 'error'); }
  };

  const gen = getGenerator(b.generator_key);
  const hidden = new Set(gen?.hiddenParams?.(resolveParams(b.parameters, tryValues)) ?? []);
  const params = b.parameters.filter((p) => p.type !== 'text' && !hidden.has(p.key));

  return (
    <div className="card preview">
      <div className="tabs" role="tablist">
        {(['3d', 'plan', 'elevation', ...(hasCutList(ir) ? ['cut'] : [])] as View[]).map((v) => (
          <button key={v} role="tab" aria-selected={view === v} className={`tab ${view === v ? 'on' : ''}`} onClick={() => setView(v)}>
            {v === '3d' ? '3D' : v === 'plan' ? (ir?.planStyle === 'rcp' ? 'Ceiling plan' : 'Plan') : v === 'cut' ? 'Cut list' : 'Elevation'}
          </button>
        ))}
        <span className="spacer" />
        {model && view === '3d' && ir && (
          <button className="btn small ghost" onClick={() => setUseModel((m) => !m)}>{useModel ? 'Show proxy' : 'Show model'}</button>
        )}
        {view === '3d' && <button className="btn small ghost" onClick={() => viewer.current?.fit()}>Fit</button>}
        {view === 'elevation' && hasCutList(ir) && (
          <label className="small row" style={{ gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={holes} onChange={(e) => setHoles(e.target.checked)} /> Hinges
          </label>
        )}
      </div>
      {view === 'cut' && ir && (
        <CutListView ir={ir} slots={b.slots} picks={picks} hardware={b.hardware} title={`${bundle.sku.code} v${bundle.version.version_no}`} colorFor={colorFor}
          bundle={bundle} editable={editable && !dirty} onBundle={onBundle} notify={notify} />
      )}
      <div className="stage" style={view === 'cut' ? { display: 'none' } : undefined}>
        <div style={{ display: view === '3d' ? 'block' : 'none', width: '100%', height: '100%' }}>
          <Viewer3D ref={viewer} ir={ir} colorFor={colorFor} fitKey={fitKey} onStatus={setStatus}
            model={showModel ? { url: `/files/${model!.storage_key}`, uniform_scale: model!.uniform_scale, rot_y_deg: model!.rot_y_deg } : null} />
        </div>
        {view !== '3d' && (ir ? <div className="svg-view" dangerouslySetInnerHTML={{ __html: svg }} /> : <div className="empty">No generator, so no drawing.</div>)}
        {(status || (view === '3d' && showModel)) && <div className="overlay">{status ?? 'Uploaded model'}</div>}
      </div>

      {params.length > 0 && (
        <div className="try">
          {params.map((p) => {
            const v = tryValues[p.key] ?? p.default_value;
            return (
              <div key={p.key} className={`ctl ${p.scope === 'host' ? 'host' : ''}`}>
                <div className="lbl">{p.label}{p.type === 'number' && <span>{String(v)}{p.unit && p.unit !== 'count' ? ` ${p.unit}` : ''}</span>}</div>
                {p.type === 'number' ? (
                  <input type="range" min={p.min_value ?? 0} max={p.max_value ?? 100} step={p.step ?? 1} value={Number(v)}
                    onChange={(e) => setTry(p.key, Number(e.target.value))} aria-label={p.label} />
                ) : p.type === 'enum' ? (
                  <select value={String(v)} onChange={(e) => setTry(p.key, e.target.value)} aria-label={p.label}>
                    {p.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : (
                  <select value={String(v)} onChange={(e) => setTry(p.key, e.target.value === 'true')} aria-label={p.label}>
                    <option value="true">Yes</option><option value="false">No</option>
                  </select>
                )}
              </div>
            );
          })}
          {Object.keys(tryValues).length > 0 && (
            <div className="ctl"><button className="link-btn small" style={{ textAlign: 'left' }} onClick={() => params.forEach((p) => setTry(p.key, undefined))}>Back to defaults</button></div>
          )}
        </div>
      )}

      {b.slots.length > 0 && (
        <div className="try" style={{ gridTemplateColumns: '1fr' }}>
          {b.slots.map((s) => {
            const allowed = meta.shades.filter((sh) => s.options.some((o) => o.finish_code === sh.finish_code && (!o.shade_code || o.shade_code === sh.code)));
            const cur = picks[s.slot_key] ?? s.default_shade_code;
            return (
              <div className="ctl" key={s.slot_key}>
                <div className="lbl">{s.label}<span>{meta.shades.find((x) => x.code === cur)?.name ?? 'none'}</span></div>
                <div className="swatches">
                  {allowed.map((sh) => (
                    <button key={sh.code} className={`swatch ${cur === sh.code ? 'on' : ''}`} title={sh.name} aria-label={sh.name}
                      style={{ background: sh.preview_hex ?? '#eee' }} onClick={() => setPick(s.slot_key, sh.code)} />
                  ))}
                </div>
              </div>
            );
          })}
          <div className="small muted">Preview colours are approximate. The finish sheet is not digitised yet.</div>
        </div>
      )}

      <div className="price">
        <div className="row" style={{ alignItems: 'baseline', justifyContent: 'space-between' }}>
          <span className="total">{price.complete ? formatINR(price.total) : 'No price yet'}</span>
          <span className="small muted">{draft.body.pricing_model === 'per_area' ? 'for the preview area' : 'as configured above'}</span>
        </div>
        {price.lines.length > 1 && (
          <div className="lines">{price.lines.map((l) => `${l.label}: ${l.qty} ${l.unit} x ${formatINR(l.rate)}`).join(' · ')}</div>
        )}
        {ir && (
          <div className="metrics">
            <span className="metric">{Math.round(ir.bounds.w)} x {Math.round(ir.bounds.d)} x {Math.round(ir.bounds.h)} mm</span>
            {Object.entries(ir.metrics).filter(([k]) => k !== 'units').map(([k, v]) => <span className="metric" key={k}>{k} {Math.round(v * 10) / 10}</span>)}
          </div>
        )}
      </div>
      {ir?.notes?.length ? <div className="notes">{ir.notes.join(' ')}</div> : null}
      <div className="tabs" style={{ borderTop: '1px solid var(--border)', borderBottom: 'none' }}>
        {editable && view === '3d' && <button className="btn small" disabled={dirty} title={dirty ? 'Save first' : 'Use this 3D view as the library thumbnail'} onClick={capture}>Capture thumbnail</button>}
        <span className="spacer" />
        <a className="btn small ghost" href={`/api/versions/${bundle.version.id}/model.glb`}>Download GLB</a>
        {ir && <a className="btn small ghost" href={`/api/versions/${bundle.version.id}/plan.svg`} target="_blank" rel="noreferrer">Plan SVG</a>}
      </div>
    </div>
  );
}
