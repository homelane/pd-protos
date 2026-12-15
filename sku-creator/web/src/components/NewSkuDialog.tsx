import { CATALOGUE_INFO, CATALOGUE_LINES, COMPOSED_KEY, generatorsFor, SKU_KINDS, type SkuKind } from '@sku/core';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../app';
import { api } from '../lib/api';
import { CONCEPT_NOTE, KIND_INFO, useMeta } from '../lib/meta';

const PREFIX: Record<string, string> = { modular: 'MOD', ceiling: 'FC', appliances: 'APL', furniture: 'LF', surfaces: 'SRF', 'site-work': 'SW' };
const APPLIANCE: [RegExp, string][] = [
  [/oven/, 'oven'], [/microwave/, 'microwave'], [/refrigerator/, 'refrigerator'], [/hob/, 'hob'],
  [/chimney/, 'chimney'], [/dishwasher/, 'dishwasher'], [/washing/, 'washing_machine'],
];

function suggestGenerator(kind: SkuKind, cat: string): string | null {
  if (kind === 'hosted') return 'ceiling.falseCeiling@1';
  if (kind === 'surface') return 'surface.swatch@1';
  if (kind === 'site') return /ceiling/.test(cat) ? 'ceiling.falseCeiling@1' : COMPOSED_KEY;
  if (kind === 'parametric') return /wardrobe/.test(cat) ? 'modular.wardrobe@1' : 'modular.baseUnit@1';
  if (APPLIANCE.some(([re]) => re.test(cat))) return 'proxy.appliance@1';
  if (/sofa/.test(cat)) return 'proxy.sofa@1';
  if (/table/.test(cat)) return 'proxy.table@1';
  return 'proxy.box@1';
}

export function NewSkuDialog({ onClose }: { onClose: () => void }) {
  const meta = useMeta();
  const nav = useNavigate();
  const { notify } = useApp();
  const [kind, setKind] = useState<SkuKind | null>(null);
  const [cat, setCat] = useState('');
  const [gen, setGen] = useState<string>('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeTouched, setCodeTouched] = useState(false);
  const [brand, setBrand] = useState('');
  const [concept, setConcept] = useState(false);
  const [busy, setBusy] = useState(false);

  const byId = new Map(meta.categories.map((c) => [c.id, c]));
  const rootOf = (c: (typeof meta.categories)[number]) => { let x = c; while (x.parent_id && byId.get(x.parent_id)) x = byId.get(x.parent_id)!; return x; };
  const options = useMemo(() => meta.categories.filter((c) => c.default_kind === kind && (c.parent_id !== null || !meta.categories.some((x) => x.parent_id === c.id))), [kind, meta.categories]);

  useEffect(() => { setCat(options[0]?.code ?? ''); }, [options]);
  useEffect(() => { if (kind) setGen(suggestGenerator(kind, cat) ?? ''); }, [kind, cat]);
  useEffect(() => {
    if (codeTouched || !cat) return;
    const c = meta.categories.find((x) => x.code === cat);
    const pre = c ? PREFIX[rootOf(c).code] ?? 'SKU' : 'SKU';
    const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
    const mid = words.length ? words.slice(0, 3).map((w) => (/^\d+$/.test(w) ? w : w[0])).join('') : 'NEW';
    setCode(`${pre}-${mid}`.slice(0, 40));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat, name, codeTouched]);

  const create = async () => {
    if (!kind) return;
    setBusy(true);
    try {
      const appliance = APPLIANCE.find(([re]) => re.test(cat))?.[1];
      const b = await api.create({ code, name, kind, category_code: cat, generator_key: gen || null, brand: brand || null, origin: concept ? 'concept' : 'catalogue', ...(appliance && gen === 'proxy.appliance@1' ? { param_defaults: { appliance } } : {}) } as Parameters<typeof api.create>[0]);
      onClose();
      nav(`/sku/${b.sku.id}`);
    } catch (e) { notify((e as Error).message, 'error'); }
    setBusy(false);
  };

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="new-sku-title">
        <div className="dialog-head">
          <h1 id="new-sku-title">New SKU</h1>
          <button className="btn ghost" onClick={onClose} aria-label="Close">Close</button>
        </div>
        <div className="dialog-body">
          <div>
            <h3 style={{ marginBottom: 8 }}>What kind of item is it?</h3>
            {CATALOGUE_LINES.map((l) => (
              <div key={l} style={{ marginBottom: 10 }}>
                {CATALOGUE_LINES.length > 1 && <div className="line-head"><span className={`badge cat-${l}`}>{CATALOGUE_INFO[l].label}</span><span className="small">{CATALOGUE_INFO[l].tagline}: {CATALOGUE_INFO[l].desc}</span></div>}
                <div className="kinds">
                  {SKU_KINDS.filter((k) => CATALOGUE_INFO[l].kinds.includes(k)).map((k) => (
                    <button key={k} className={`kind-card ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>
                      <span className="k-title"><span className={`badge kind-${k}`}>{KIND_INFO[k].label}</span></span>
                      <span className="k-desc">{KIND_INFO[k].desc}</span>
                      <span className="k-eg">{KIND_INFO[k].eg}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          {kind && (
            <div className="form-grid">
              <label className="field">Category
                <select value={cat} onChange={(e) => setCat(e.target.value)}>
                  {options.map((c) => <option key={c.code} value={c.code}>{c.parent_id ? `${byId.get(c.parent_id)?.name} / ` : ''}{c.name}</option>)}
                </select>
              </label>
              <label className="field">Geometry
                <select value={gen} onChange={(e) => setGen(e.target.value)}>
                  {kind === 'fixed' && <option value="">None (upload a model later)</option>}
                  {generatorsFor(kind).map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
                </select>
              </label>
              <label className="field full">Name
                <input autoFocus value={name} placeholder="Built-in oven 60 cm, black glass" onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="field">Code <span className="hint">unique, uppercase</span>
                <input value={code} onChange={(e) => { setCodeTouched(true); setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '')); }} />
              </label>
              <label className="field">Brand <span className="hint">traded goods</span>
                <input value={brand} onChange={(e) => setBrand(e.target.value)} />
              </label>
              {(kind === 'fixed' || kind === 'site') && (
                <label className="field full check-row" title={CONCEPT_NOTE}>
                  <input type="checkbox" checked={concept} onChange={(e) => { setConcept(e.target.checked); setGen(e.target.checked ? COMPOSED_KEY : suggestGenerator(kind, cat) ?? ''); }} />
                  <span>Concept from an outside photo <span className="hint">not a HomeLane product; its size and price still come from a link or you</span></span>
                </label>
              )}
            </div>
          )}
        </div>
        <div className="dialog-foot">
          <button className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={!kind || !cat || !name.trim() || code.length < 3 || busy} onClick={create}>Create draft</button>
        </div>
      </div>
    </div>
  );
}
