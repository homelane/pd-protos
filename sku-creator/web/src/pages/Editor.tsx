import { useOverview } from '../catalogue/context';
import { buildGeometry, CATALOGUE_INFO, catalogueOf, getGenerator, PRESET_KEY, type ExtractedField, type ParamValue } from '@sku/core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useApp } from '../app';
import { DEF_TABS, DefinitionPanel, tabOfField, type DefTab } from '../components/DefinitionPanel';
import { FlowSteps } from '../components/FlowSteps';
import { GuidedPanel } from '../components/GuidedPanel';
import { PresetPanel } from '../components/PresetPanel';
import { PreviewPanel } from '../components/PreviewPanel';
import { SourcesPanel } from '../components/SourcesPanel';
import { api, creatorApi, type Bundle } from '../lib/api';
import { applyExtracted, clone, draftFrom, evFor, fieldLabel, needsCheck, upsertEv, type Draft } from '../lib/draft';
import { CONCEPT_NOTE, KIND_INFO, makeColorFor, makersOf, STATE_LABEL, useMeta } from '../lib/meta';

export function Editor() {
  const { id } = useParams<{ id: string }>();
  const [search, setSearch] = useSearchParams();
  const vParam = search.get('v') ?? undefined;
  const nav = useNavigate();
  const meta = useMeta();
  const { actor, rawActor, notify, isChecker, canSelfApprove, mode } = useApp();
  const { open: openItem, ov } = useOverview();
  const [bundle, setBundle] = useState<Bundle | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const [tryValues, setTryValues] = useState<Record<string, ParamValue>>({});
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [showChecks, setShowChecks] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // guided (rules decide, you choose what's left) or every field; remembered per browser
  const [view, setViewState] = useState<'guided' | 'all'>(() => { try { return localStorage.getItem('sku-creator.view') === 'all' ? 'all' : 'guided'; } catch { return 'guided'; } });
  const setView = (v: 'guided' | 'all') => { setViewState(v); try { localStorage.setItem('sku-creator.view', v); } catch { /* private mode */ } };
  // every field, one tab at a time (sources, then the definition's tabs); remembered per browser
  type EditTab = 'sources' | DefTab;
  const [tab, setTabState] = useState<EditTab>(() => { try { return (localStorage.getItem('sku-creator.tab') as EditTab) || 'basics'; } catch { return 'basics'; } });
  const setTab = (t: EditTab) => { setTabState(t); try { localStorage.setItem('sku-creator.tab', t); } catch { /* private mode */ } };

  const accept = useCallback((b: Bundle, keepDraft = false) => {
    setBundle(b);
    if (keepDraft) {
      // keep unsaved edits; take only what the server changed outside the draft
      setDraft((d) => (d ? { ...d, body: { ...d.body, geometry: b.version.geometry } } : draftFrom(b)));
    } else {
      setDraft(draftFrom(b));
      setDirty(false);
    }
  }, []);

  useEffect(() => {
    if (!id) return;
    setLoadError(null);
    api.bundle(id, vParam).then((b) => { accept(b); setTryValues({}); setPicks({}); }).catch((e) => setLoadError(e.message));
  }, [id, vParam, accept]);

  const update = useCallback((fn: (d: Draft) => void) => {
    setDraft((d) => { if (!d) return d; const n = clone(d); fn(n); return n; });
    setDirty(true);
  }, []);

  const save = useCallback(async (quiet = false): Promise<Bundle | null> => {
    if (!bundle || !draft) return null;
    setBusy('Saving');
    try { const b = await api.save(bundle.version.id, draft.sku, draft.body); accept(b); if (!quiet) notify('Saved'); return b; }
    catch (e) { notify(`Not saved: ${(e as Error).message}`, 'error'); return null; }
    finally { setBusy(null); }
  }, [bundle, draft, accept, notify]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); if (dirty) save(); } };
    const onLeave = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); } };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onLeave);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', onLeave); };
  }, [dirty, save]);

  const ir = useMemo(() => (draft ? buildGeometry(draft.body, tryValues) : null), [draft, tryValues]);
  const defaults = useMemo(() => Object.fromEntries((draft?.body.slots ?? []).map((s) => [s.slot_key, s.default_shade_code])), [draft?.body.slots]);
  const colorFor = useMemo(() => makeColorFor(meta, defaults, picks), [meta, defaults, picks]);

  if (loadError) return <div className="page"><div className="card card-pad">{loadError}</div></div>;
  if (!bundle || !draft) return <div className="page"><div className="skeleton" /></div>;

  const { sku, version } = bundle;
  const ctlRow = ov?.skus.find((x) => x.code === sku.code), ctlState = ctlRow?.state ?? null, ctlBecause = ctlRow?.because_label ?? null;
  const editable = version.state === 'draft';
  // The server checks the last save. An unsaved confirmation (a person typed or
  // confirmed the value) already settles "confirm this", so count it as fixed.
  const fixedInDraft = (v: Bundle['validation'][number]) =>
    dirty && v.code === 'E_UNCONFIRMED' && !!v.field && !needsCheck(evFor(draft.body, v.field));
  const errors = bundle.validation.filter((v) => v.level === 'error' && !fixedInDraft(v));
  const warnings = bundle.validation.filter((v) => v.level === 'warning');
  const openVersion = bundle.versions.find((v) => v.state === 'draft' || v.state === 'in_review');
  // maker-checker: the makers of this version; a Category checker who isn't one of them approves it
  const makers = makersOf(version, bundle.events);
  const me = (rawActor || actor).trim().toLowerCase();
  const isMaker = makers.some((m) => m.toLowerCase() === me);
  const checker = isChecker();
  // a checker the team lets approve their own work checks their own versions too, when wearing the Checker hat
  const ownCheck = checker && isMaker && canSelfApprove();
  const checking = checker && mode === 'checker';
  const mayCheck = checking && (!isMaker || ownCheck);
  const liveNo = bundle.versions.find((v) => v.state === 'published' && v.id !== version.id)?.version_no ?? null;
  const isLive = version.state === 'published' || version.state === 'superseded';
  // the guided creator, where a rule family covers the SKU (kitchen base units first)
  // presets open in their builder the same way
  const isPreset = draft.body.generator_key === PRESET_KEY;
  const canGuide = bundle.rules?.family === 'kitchen-base' || isPreset;
  const guided = canGuide && view === 'guided';

  const act = async (label: string, fn: () => Promise<Bundle>, done?: string) => {
    setBusy(label);
    try {
      const b = await fn();
      if (b.version.id !== version.id) setSearch({ v: b.version.id }); else accept(b);
      if (done) notify(done);
    } catch (e) { notify((e as Error).message, 'error'); }
    setBusy(null);
  };

  const onApply = (f: ExtractedField, method: 'ai_extracted' | 'heuristic', runId: number | null) => {
    let ok = false;
    update((d) => { ok = applyExtracted(d, f, method, runId, sku.kind, meta); });
    return ok || applyExtracted(clone(draft), f, method, runId, sku.kind, meta);
  };
  const onApplyParam = (key: string, value: string) => {
    const p = draft.body.parameters.find((x) => x.key === key);
    if (!p) return false;
    const v: ParamValue = p.type === 'number' ? Number(value) : p.type === 'boolean' ? value === 'true' : value;
    update((d) => {
      const q = d.body.parameters.find((x) => x.key === key)!;
      q.default_value = v;
      upsertEv(d.body, { field_path: `param.${key}`, value: v, method: 'ai_extracted', confidence: 'medium', reference_id: bundle.references[0]?.id ?? null, locator: 'suggested from references', confirmed_by: null, confirmed_at: null });
    });
    return true;
  };
  const onSetGenerator = (key: string) => update((d) => {
    const g = getGenerator(key);
    if (!g || !g.kinds.includes(sku.kind)) return;
    d.body.generator_key = key;
    d.body.parameters = structuredClone(g.params);
  });

  // the tabs this SKU has, and how many things to fix on each
  const tabs: { key: EditTab; label: string }[] = [{ key: 'sources', label: 'Sources' }, ...DEF_TABS.filter((t) =>
    t.key === 'options' ? draft.body.parameters.length > 0
      : t.key === 'specs' ? draft.body.evidence.some((e) => e.field_path.startsWith('spec.'))
      : true)];
  const shownTab: EditTab = tabs.some((t) => t.key === tab) ? tab : 'basics';
  const toFix: Record<string, number> = {};
  for (const v of errors) { const t = tabOfField(v.field); if (t) toFix[t] = (toFix[t] ?? 0) + 1; }

  // a checklist item opens the tab its field is edited on
  const jump = (field: string | null) => {
    const t = tabOfField(field);
    if (t) { if (guided) setView('all'); setTab(t); }
    setShowChecks(false);
  };

  return (
    <div className="editor-page">
      <div className="editor-head">
        <button className="btn ghost small" onClick={() => nav(isLive ? '/live' : '/')}>{isLive ? '← Catalogue' : '← In progress'}</button>
        <span className="code">{sku.code}</span>
        <h1>{draft.sku.name}</h1>
        <span className={`badge cat-${catalogueOf(sku.kind)}`} title={CATALOGUE_INFO[catalogueOf(sku.kind)].desc}>{CATALOGUE_INFO[catalogueOf(sku.kind)].label}</span>
        {isPreset ? <span className="badge kind-preset">Preset</span> : <span className={`badge kind-${sku.kind}`}>{KIND_INFO[sku.kind].label}</span>}
        <span className={`badge state-${version.state}`}>v{version.version_no} {STATE_LABEL[version.state]}</span>
        {sku.origin === 'concept' && <span className="badge concept" title={CONCEPT_NOTE}>Concept</span>}
        {sku.status === 'discontinued' && <span className="badge status-discontinued">Discontinued</span>}
        {ctlState === 'closed_new' && <span className="badge status-closed" title={ctlBecause ? `With ${ctlBecause}` : 'Not offered for new designs; made for the projects that have it'}>Closed to new designs</span>}
        <span className="spacer" />
        {sku.status === 'current' && <button className="btn small ghost" onClick={() => nav(`/shop?code=${encodeURIComponent(sku.code)}`)}
          title="Its card in the storefront: photo, 3D, offer price and why it costs what it does">In the storefront</button>}
        <button className="btn small" onClick={async () => {
          const chats = await creatorApi.forSku(sku.id).catch(() => []);
          nav(chats[0] ? `/create/${chats[0].id}?sku=${sku.id}` : `/create?sku=${sku.id}`);
        }}>Chat with Claude</button>
        {canGuide && (
          <div className="seg" role="group" aria-label="View">
            <button className={`chip ${guided ? 'on' : ''}`} onClick={() => setView('guided')}>{isPreset ? 'Preset' : 'Guided'}</button>
            <button className={`chip ${!guided ? 'on' : ''}`} onClick={() => setView('all')}>All fields</button>
          </div>
        )}
        {bundle.versions.length > 1 && (
          <select value={version.id} onChange={(e) => setSearch({ v: e.target.value })} aria-label="Version">
            {bundle.versions.map((v) => <option key={v.id} value={v.id}>v{v.version_no} {STATE_LABEL[v.state]}</option>)}
          </select>
        )}
      </div>
      <FlowSteps state={version.state} versionNo={version.version_no} errors={errors.length} makers={makers} events={bundle.events}
        checker={checker} isMaker={isMaker && !mayCheck} liveNo={liveNo} />
      {version.state === 'in_review' && (
        <div className="readonly-note review">
          {(() => { const open = warnings.filter((w) => w.code === 'W_UNCHECKED'), checked = version.evidence.filter((e) => e.confirmed_by === 'source check').length;
            return (checked > 0 || open.length > 0) && <div className="small" style={{ marginBottom: 6 }}>
              {checked > 0 && <span>{checked} value{checked === 1 ? '' : 's'} read from {checked === 1 ? 'its source was' : 'their sources were'} found stated there (source check). </span>}
              {open.length > 0 && <><b>Not checked against a source</b>: {open.map((w) => w.message.replace(/^Not checked against a source: /, '')).join('; ')}.</>}
            </div>; })()}
          {(() => { const est = version.evidence.filter((e) => e.method === 'estimated' && !e.confirmed_by);
            return est.length > 0 && <div className="small" style={{ marginBottom: 6 }}>
              <b>Sizes estimated from a photo</b>: {est.map((e) => `${fieldLabel(e.field_path)} about ${String(e.value)} mm${e.quote ? ` (${e.quote})` : ''}`).join('; ')}.
              {' '}It goes live only once these are confirmed. {mayCheck
                ? <>Check them against the photo: <button className="btn small" disabled={!!busy} onClick={() => act('Confirming', () => api.confirmEstimates(version.id), 'Estimated sizes confirmed')}>Confirm sizes</button> or Send back with the right sizes.</>
                : 'The Category checker confirms them.'}
            </div>; })()}
          {mayCheck ? `Your Category check${isMaker ? ' of your own change' : ''}: look it over, then approve it into the live catalogue or send it back with what to change.${isMaker ? ' The approval is recorded as approving your own change.' : ''}`
            : checker && !checking && (!isMaker || ownCheck) ? 'Switch to Checker in the top bar to check it and approve it.'
            : checker ? 'You worked on this version, so another Category checker has to approve it.'
            : 'Waiting for the Category team. A Category checker approves it into the live catalogue or sends it back. It can\'t be edited meanwhile.'}
        </div>
      )}
      {isLive && (
        <div className="readonly-note live">
          {version.state === 'published' ? 'Live: quotes and SpaceCraft use this version, so it can\'t be edited.' : 'Replaced by a newer version.'}
          {openVersion ? <> A change is under way: <a href={`?v=${openVersion.id}`}>v{openVersion.version_no} {STATE_LABEL[openVersion.state]}</a>.</> : ' To change it, start a new version; this one stays live until the change is approved.'}
        </div>
      )}

      {/* each panel scrolls on its own, so the wheel moves the panel under the pointer
          (sources and definition share one scroll when the window is too narrow for three) */}
      <div className={`editor ${guided ? 'guided-layout' : 'tabbed-layout'}`}>
        {guided ? (
          <div className="col">
            {isPreset ? <PresetPanel bundle={bundle} draft={draft} update={update} editable={editable} />
              : <GuidedPanel bundle={bundle} draft={draft} update={update} editable={editable} actor={actor} dirty={dirty} onApply={() => { void save(); }} />}
          </div>
        ) : (
        <div className="col tabbed">
          <div className="edit-tabs" role="tablist" aria-label="What to edit">
            {tabs.map((t) => (
              <button key={t.key} role="tab" aria-selected={shownTab === t.key} className={`edit-tab ${shownTab === t.key ? 'on' : ''}`} onClick={() => setTab(t.key)}>
                {t.label}{toFix[t.key] ? <span className="tab-count" title={`${toFix[t.key]} to fix`}>{toFix[t.key]}</span> : null}
              </button>
            ))}
          </div>
          <div className="edit-tab-body" role="tabpanel">
            {shownTab === 'sources'
              ? <SourcesPanel bundle={bundle} editable={editable} onBundle={(b) => accept(b, dirty)} onApply={onApply} onApplyParam={onApplyParam}
                  onSetGenerator={onSetGenerator} currentGenerator={draft.body.generator_key ?? null} notify={notify} dirty={dirty} />
              : <DefinitionPanel bundle={bundle} draft={draft} update={update} editable={editable} ir={ir} actor={actor} onBundle={(b) => accept(b, dirty)} notify={notify} dirty={dirty} tab={shownTab} />}
          </div>
        </div>
        )}
        <div className="col">
          <PreviewPanel bundle={bundle} draft={draft} ir={ir} colorFor={colorFor} tryValues={tryValues}
            setTry={(k, v) => setTryValues((t) => { const n = { ...t }; if (v === undefined) delete n[k]; else n[k] = v; return n; })}
            picks={picks} setPick={(s, sh) => setPicks((p) => ({ ...p, [s]: sh }))} editable={editable} dirty={dirty} onBundle={(b) => accept(b, dirty)} notify={notify} />
        </div>
      </div>

      <div className="actionbar">
        <div className="check-sum">
          <button className="btn small ghost" onClick={() => setShowChecks((s) => !s)} aria-expanded={showChecks}>
            {errors.length ? <span className="error-text" style={{ fontSize: 13 }}>System check: <b>{errors.length}</b> to fix</span> : <span className="ok-text">System check passes</span>}
            {warnings.length > 0 && <span className="muted"> · {warnings.length} note{warnings.length === 1 ? '' : 's'}</span>}
          </button>
          {dirty && <span className="small muted"><span className="dirty-dot" /> Unsaved changes</span>}
          {busy && <span className="small muted">{busy}...</span>}
        </div>
        {showChecks && (
          <div className="checklist">
            {bundle.validation.length === 0 && <div className="issue">Nothing to fix.</div>}
            {bundle.validation.map((v, i) => (
              <button key={i} className="issue link-btn" style={{ width: '100%', textAlign: 'left', color: 'var(--text)' }} onClick={() => jump(v.field)}>
                {fixedInDraft(v) ? <span className="lvl fixed">Fixed</span> : <span className={`lvl ${v.level}`}>{v.level === 'error' ? 'Fix' : 'Note'}</span>}
                <span>{v.message}{fixedInDraft(v) ? ' (confirmed in your unsaved changes)' : ''}</span>
              </button>
            ))}
          </div>
        )}
        {editable && (
          <>
            {sku.current_version_id == null && bundle.versions.length === 1 && (
              <button className="link-btn danger small" onClick={async () => { if (confirm(`Delete draft ${sku.code}? This can't be undone.`)) { await api.deleteSku(sku.id); nav('/'); } }}>Delete draft</button>
            )}
            <button className="btn" disabled={!dirty || !!busy} onClick={() => save()}>Save</button>
            <button className="btn solid" disabled={errors.length > 0 || !!busy} title={errors.length ? 'The system check has to pass first: open the checklist' : 'The Category team approves it or sends it back'}
              onClick={async () => {
                if (dirty && !(await save(true))) return;
                act('Sending', () => api.workflow(version.id, 'submit'), 'Sent for Category check');
              }}>{dirty ? 'Save and send for Category check' : 'Send for Category check'}</button>
          </>
        )}
        {version.state === 'in_review' && isMaker && !mayCheck && (
          <button className="btn" disabled={!!busy} title="Take it back from Category check to change it; send it again when done"
            onClick={() => act('Taking back', () => api.workflow(version.id, 'recall'), 'Taken back: it is a draft again')}>Take back to edit</button>
        )}
        {version.state === 'in_review' && (mayCheck ? (
          <>
            <button className="btn" disabled={!!busy} onClick={() => { const c = prompt('What should the maker change?'); if (c) act('Sending back', () => api.workflow(version.id, 'reject', c), 'Sent back to the maker'); }}>Send back</button>
            <button className="btn primary" disabled={!!busy || errors.length > 0} onClick={() => act('Approving', () => api.workflow(version.id, 'publish'), 'Approved: it is in the live catalogue now')}>Approve and make live</button>
          </>
        ) : <span className="small muted">{checker && !checking && (!isMaker || ownCheck) ? 'Switch to Checker in the top bar to approve it' : checker ? 'Another Category checker approves this one' : 'Waiting for the Category team'}</span>)}
        {version.state === 'published' && !openVersion && (
          <>
            {/* closing to new designs, discontinuing and putting back: the catalogue's one switch, with its impact checked (catalogue/ItemPanel) */}
            <button className="btn" onClick={() => openItem(`sku:${sku.code}`, { tab: 'overview' })} title="Close it to new designs, discontinue it or put it back, with what it touches checked first">
              {sku.status === 'discontinued' ? 'Put it back…' : ctlState === 'closed_new' ? 'Closed to new designs: switch…' : 'Close or discontinue…'}
            </button>
            {(sku.kind === 'fixed' || sku.kind === 'site') && (
              <>
                {/* a better model for a live piece: a new version with it, which replaces it everywhere once approved */}
                <button className="btn" disabled={!!busy} title="Starts a new version with the model you pick; once approved it replaces this one in SpaceCraft, in every home" onClick={() => replaceInput.current?.click()}>Replace model</button>
                <input ref={replaceInput} type="file" accept=".glb" hidden onChange={(e) => {
                  const f = e.target.files?.[0]; e.target.value = '';
                  if (f) act('Replacing the model', async () => api.uploadModel((await api.newVersion(sku.id)).version.id, f), 'New version with the new model: send it for Category check to make it live');
                }} />
              </>
            )}
            <button className="btn solid" disabled={!!busy} onClick={() => act('Starting a new version', () => api.newVersion(sku.id), 'New draft version started')}>Start new version</button>
          </>
        )}
      </div>
    </div>
  );
}
