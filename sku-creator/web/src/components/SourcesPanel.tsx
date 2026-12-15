import { getGenerator, type ExtractedField, type ExtractionResult } from '@sku/core';
import { useRef, useState } from 'react';
import { api, type Bundle } from '../lib/api';
import { fieldLabel } from '../lib/draft';
import { fmtDate, useMeta } from '../lib/meta';

interface Props {
  bundle: Bundle;
  editable: boolean;
  onBundle: (b: Bundle) => void;
  onApply: (f: ExtractedField, method: 'ai_extracted' | 'heuristic', runId: number | null) => boolean;
  onApplyParam: (key: string, value: string) => boolean;
  onSetGenerator: (key: string) => void;
  currentGenerator: string | null;
  notify: (msg: string, kind?: 'error' | 'info') => void;
  dirty: boolean;
}

const TYPE_LABEL: Record<string, string> = {
  cid: 'CID', pid: 'PID', spec_sheet: 'Spec', photo: 'Photo', brochure: 'Brochure', drawing: 'Drawing',
  url: 'URL', catalogue_doc: 'KB doc', sample: 'Sample', other: 'File',
};

export function SourcesPanel({ bundle, editable, onBundle, onApply, onApplyParam, onSetGenerator, currentGenerator, notify, dirty }: Props) {
  const meta = useMeta();
  const fileInput = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [link, setLink] = useState({ open: false, ref_type: 'url', title: '', url: '', source_path: '' });
  const [paste, setPaste] = useState({ open: false, text: '', ref: '' });
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [applied, setApplied] = useState<Set<string>>(new Set());
  const refs = bundle.references;

  const upload = async (files: FileList | File[]) => {
    for (const f of Array.from(files)) {
      setBusy(`Uploading ${f.name}`);
      try { onBundle(await api.uploadReference(bundle.sku.id, f)); }
      catch (e) { notify((e as Error).message, 'error'); }
    }
    setBusy(null);
  };

  const addLink = async () => {
    setBusy('Adding');
    try {
      onBundle(await api.addReference(bundle.sku.id, {
        ref_type: link.ref_type, title: link.title || link.url || link.source_path,
        ...(link.ref_type === 'catalogue_doc' ? { source_path: link.source_path } : { url: link.url }),
      }));
      setLink({ open: false, ref_type: 'url', title: '', url: '', source_path: '' });
    } catch (e) { notify((e as Error).message, 'error'); }
    setBusy(null);
  };

  const extract = async (mode: 'ai' | 'heuristic') => {
    setBusy(mode === 'ai' ? 'Claude is reading the references' : 'Looking for values');
    setResult(null);
    setApplied(new Set());
    try {
      const r = await api.extract(bundle.version.id, mode, paste.text || undefined, paste.ref || refs[0]?.id || null);
      setResult(r);
    } catch (e) { notify((e as Error).message, 'error'); }
    setBusy(null);
  };

  const apply = (f: ExtractedField) => {
    if (!result) return;
    if (onApply(f, result.method, result.agent_run_id)) setApplied((s) => new Set(s).add(f.field_path));
    else notify(`${fieldLabel(f.field_path)} does not apply to this SKU`, 'error');
  };

  const sg = result?.suggestion;
  const sgGen = getGenerator(sg?.generator_key);

  return (
    <div className="card">
      <div className="section">
        <div className="section-head"><h2>Sources</h2><span className="sub">{refs.length} reference{refs.length === 1 ? '' : 's'}</span></div>
        <div className="ref-list">
          {refs.map((r, i) => (
            <div className="ref" key={r.id}>
              {r.storage_key && r.mime_type?.startsWith('image/')
                ? <img src={`/files/${r.storage_key}`} alt="" />
                : <span className="tag">R{i + 1}</span>}
              <div className="ref-main">
                {r.storage_key
                  ? <a className="ref-title" href={`/files/${r.storage_key}`} target="_blank" rel="noreferrer">{r.title}</a>
                  : r.url ? <a className="ref-title" href={r.url} target="_blank" rel="noreferrer">{r.title}</a>
                  : <span className="ref-title">{r.title}</span>}
                <div className="ref-sub">
                  {r.storage_key && r.mime_type?.startsWith('image/') ? `R${i + 1} · ` : ''}{TYPE_LABEL[r.ref_type] ?? r.ref_type}
                  {r.pages ? ` · ${r.pages} pages` : ''}{r.byte_size ? ` · ${Math.max(1, Math.round(r.byte_size / 1024))} KB` : ''}
                  {r.source_path && !r.storage_key ? ` · ${r.source_path}` : ''}
                </div>
              </div>
              <button className="link-btn danger small" title="Remove reference" onClick={async () => {
                try { onBundle(await api.deleteReference(r.id)); } catch (e) { notify((e as Error).message, 'error'); }
              }}>Remove</button>
            </div>
          ))}
          <div
            className={`drop ${over ? 'over' : ''}`}
            onClick={() => fileInput.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}
            role="button" tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && fileInput.current?.click()}
          >
            {busy?.startsWith('Uploading') ? busy : 'Drop CID/PID drawings, spec sheets or product photos, or click to choose'}
            <input ref={fileInput} type="file" multiple hidden accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.txt,.md,.dwg,.dxf,.glb"
              onChange={(e) => e.target.files && upload(e.target.files)} />
          </div>
          {!link.open ? (
            <button className="link-btn small" onClick={() => setLink({ ...link, open: true })}>Add a product URL or catalogue KB doc</button>
          ) : (
            <div className="slot">
              <div className="row">
                <select value={link.ref_type} onChange={(e) => setLink({ ...link, ref_type: e.target.value })}>
                  <option value="url">Product URL</option>
                  <option value="catalogue_doc">Catalogue KB doc</option>
                </select>
              </div>
              {link.ref_type === 'url'
                ? <input placeholder="https://..." value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} />
                : <input placeholder="data/catalogue-docs/spacecraft-pro/....md" value={link.source_path} onChange={(e) => setLink({ ...link, source_path: e.target.value })} />}
              <input placeholder="Title (optional)" value={link.title} onChange={(e) => setLink({ ...link, title: e.target.value })} />
              <div className="row">
                <button className="btn small" onClick={addLink} disabled={!(link.url || link.source_path)}>Add</button>
                <button className="link-btn small" onClick={() => setLink({ ...link, open: false })}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="section">
        <div className="section-head"><h2>Extract</h2><span className="sub">Proposes values. You apply and confirm them.</span></div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn small solid" disabled={!meta.ai.enabled || !!busy || !refs.length || !editable} title={meta.ai.enabled ? `Reads every reference with ${meta.ai.model_label ?? meta.ai.model}` : meta.ai.reason}
            onClick={() => extract('ai')}>Read with Claude</button>
          <button className="btn small" disabled={!!busy || !editable} onClick={() => extract('heuristic')}>Find values in text</button>
        </div>
        {!meta.ai.enabled && <p className="small muted" style={{ margin: '8px 0 0' }}>{meta.ai.reason}. Until then, "Find values in text" pattern-matches PDFs and pasted text.</p>}
        {!editable && <p className="small muted" style={{ margin: '8px 0 0' }}>Extraction writes to drafts only.</p>}
        <div style={{ marginTop: 8 }}>
          {!paste.open
            ? <button className="link-btn small" onClick={() => setPaste({ ...paste, open: true })}>Paste spec text from a product page</button>
            : (
              <div className="slot">
                <textarea rows={5} placeholder="Dimensions (W x H x D): 595 x 595 x 548 mm ..." value={paste.text} onChange={(e) => setPaste({ ...paste, text: e.target.value })} />
                <label className="field">Came from
                  <select value={paste.ref} onChange={(e) => setPaste({ ...paste, ref: e.target.value })}>
                    {refs.map((r, i) => <option key={r.id} value={r.id}>R{i + 1} {r.title}</option>)}
                  </select>
                </label>
              </div>
            )}
        </div>
        {busy && !busy.startsWith('Uploading') && <p className="small muted">{busy}...</p>}
        {result && (
          <div className="ref-list" style={{ marginTop: 12 }}>
            {result.notes.map((n, i) => <p key={i} className="small muted" style={{ margin: 0 }}>{n}</p>)}
            {sg && (sg.generator_key || sg.rationale) && (
              <div className="proposal">
                <div className="path">Suggested model</div>
                <div className="small">{[sg.kind, sg.category_code, sgGen?.label].filter(Boolean).join(' · ')}</div>
                {sg.rationale && <div className="quote">{sg.rationale}</div>}
                {sgGen && sgGen.key !== currentGenerator && editable && (
                  <button className="btn small" onClick={() => onSetGenerator(sgGen.key)}>Use {sgGen.label}</button>
                )}
                {(sg.generator_params ?? []).map((p) => (
                  <div className="top" key={p.key}>
                    <span className="small"><b>{p.key}</b> = <span className="val">{p.value}</span> <span className="muted">{p.reason}</span></span>
                    {editable && <button className="btn small ghost" onClick={() => onApplyParam(p.key, p.value) || notify(`No parameter ${p.key} on this SKU`, 'error')}>Apply</button>}
                  </div>
                ))}
              </div>
            )}
            {result.fields.length > 1 && editable && (
              <button className="btn small" onClick={() => result.fields.forEach((f) => !applied.has(f.field_path) && apply(f))}>Apply all {result.fields.length}</button>
            )}
            {result.fields.map((f) => {
              const r = refs.find((x) => x.id === f.reference_id);
              return (
                <div key={f.field_path} className={`proposal ${applied.has(f.field_path) ? 'applied' : ''}`}>
                  <div className="top">
                    <span className="path">{fieldLabel(f.field_path)}</span>
                    <span className={`conf conf-${f.confidence}`}>{f.confidence}</span>
                  </div>
                  <div className="top">
                    <span className="val">{String(f.value)}{f.unit && f.unit !== 'INR' ? ` ${f.unit}` : ''}</span>
                    {editable && (applied.has(f.field_path)
                      ? <span className="small muted">Applied</span>
                      : <button className="btn small ghost" onClick={() => apply(f)}>Apply</button>)}
                  </div>
                  {f.quote && <div className="quote">"{f.quote}"</div>}
                  <div className="small muted">{r ? `R${refs.indexOf(r) + 1} ${r.title}` : 'No source'}{(() => { const loc = (f.locator ?? '').replace(r?.title ?? '\u0000', '').replace(/^,\s*/, '').trim(); return loc ? `, ${loc}` : ''; })()}</div>
                </div>
              );
            })}
            {applied.size > 0 && dirty && <p className="small muted" style={{ margin: 0 }}>Applied values are in the draft. Save, then confirm each one against its source.</p>}
          </div>
        )}
      </div>

      <div className="section">
        <div className="section-head"><h2>Activity</h2></div>
        <div className="timeline">
          {bundle.events.slice(0, 12).map((e) => (
            <div className="ev-row" key={e.id}>
              <span className="when">{fmtDate(e.created_at)}</span>
              <span><b>{e.actor}</b> {e.action.replace('_', ' ')}{e.version_no ? ` v${e.version_no}` : ''}{e.comment ? `: ${e.comment}` : ''}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
