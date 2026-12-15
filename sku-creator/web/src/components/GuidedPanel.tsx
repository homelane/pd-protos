import { evaluateRules, factsFor, OVERRIDE, RULEBOOK, type Derived, type RuleOutcome, type RuleResult } from '@sku/core';
import { useMemo } from 'react';
import type { Bundle } from '../lib/api';
import { upsertEv, type Draft } from '../lib/draft';
import { useMeta } from '../lib/meta';

interface Props {
  bundle: Bundle;
  draft: Draft;
  update: (fn: (d: Draft) => void) => void;
  editable: boolean;
  actor: string;
  dirty: boolean;
  /** save the draft: the server writes the rules' values in */
  onApply: () => void;
}

// current shutter finish families (Finishes & Colours reference); carcass, wall and furniture finishes are not shutters
const SHUTTER_FAMILIES = ['laminate', 'acrylic', 'pu', 'membrane', 'glass', 'veneer', 'ral'];
const BASIS: Record<string, { label: string; title: string }> = {
  cid: { label: 'Construction doc', title: 'Stated by a current construction document (CID/PID): enforced' },
  library: { label: 'Module library', title: "The module's own definition in the design platform" },
  convention: { label: 'Convention', title: 'HomeLane practice inferred from quotes and SpaceCraft: advice until Category approves the rule' },
  standard: { label: 'Standard', title: 'A standard on record (Standards): a must-have blocks approval, a good-to-have warns' },
  policy: { label: 'Policy', title: "HomeLane's catalogue policy (Standards)" },
};
const basisOf = (b: string) => BASIS[b] ?? { label: b, title: b };
const LINE: Record<string, string> = { handle: 'Handle kitchen', gola: 'Gola kitchen (handleless)', gprofile: 'G-profile kitchen (handleless)' };

/** The creator for SKUs a rule family covers: the rules work out what the construction documents settle,
 *  the maker decides only what is left (what is it, what's different), then sends it for check. */
export function GuidedPanel({ bundle, draft, update, editable, actor, dirty, onApply }: Props) {
  const meta = useMeta();
  const finishOf = useMemo(() => Object.fromEntries(meta.shades.map((s) => [s.code, s.finish_code])), [meta]);
  // the rules again on the unsaved draft, with what the server knew (line height, price sources)
  const outcome: RuleOutcome | null = useMemo(() => {
    const f = factsFor(bundle.sku, draft.body, { ...(bundle.rule_context ?? {}), finishOf });
    return f ? evaluateRules(f, RULEBOOK) : bundle.rules ?? null;
  }, [draft, bundle, finishOf]);
  if (!outcome) return null;

  const body = draft.body;
  const spec = (body.geometry as { module?: { code: string; name: string; construction?: string } }).module;
  const param = (k: string) => body.parameters.find((p) => p.key === k);
  const width = param('width_mm'), hinge = param('hinge_side');
  const shutter = body.slots.find((s) => s.slot_key === 'shutter');
  const offered = new Set((shutter?.options ?? []).filter((o) => !o.shade_code).map((o) => o.finish_code));
  const families = meta.finishes.filter((f) => SHUTTER_FAMILIES.includes(f.code) && meta.shades.some((s) => s.finish_code === f.code));
  // shades with a colour to show (the Core Finish Sheet's without a swatch yet would draw as blanks)
  const showcase = meta.shades.filter((s) => s.preview_hex && shutter?.options.some((o) => o.finish_code === s.finish_code && (!o.shade_code || o.shade_code === s.code)));
  const derived = outcome.results.flatMap((r) => r.derived.map((d) => ({ r, d })));
  const findings = outcome.results.flatMap((r) => r.findings.map((x) => ({ r, x })));
  const decided = derived.filter(({ d }) => !d.field.startsWith('info.')).length;

  const stated = (field: string) => body.evidence.find((e) => e.field_path === field && e.method === 'manual');
  const currentOf = (d: Derived): string => {
    const [head, key, sub] = d.field.split('.');
    if (head === 'param') return String(param(key)?.default_value ?? '');
    if (head === 'slot' && sub === 'substrate') return meta.materials.find((m) => m.code === body.slots.find((s) => s.slot_key === key)?.substrate_code)?.name ?? '';
    if (head === 'pricing') return body.pricing?.mrp ? `₹${Number(body.pricing.mrp).toLocaleString('en-IN')}` : '';
    const e = body.evidence.find((x) => x.field_path === d.field);
    return e ? String(e.value ?? '') : '';
  };
  // rule values this draft doesn't carry yet (a rule added or changed since it was saved); a save writes them in
  const pending = editable ? derived.filter(({ d }) => {
    if (d.field.startsWith('info.') || stated(d.field)) return false;
    const [head, key, sub] = d.field.split('.');
    if (head === 'param') return String(param(key)?.default_value) !== String(d.value);
    if (head === 'slot' && sub === 'substrate') return body.slots.find((s) => s.slot_key === key)?.substrate_code !== d.value;
    const e = body.evidence.find((x) => x.field_path === d.field);
    if (head === 'pricing') return !e || Number(body.pricing?.mrp) !== Number(d.value);
    return !e || String(e.value) !== String(d.value);
  }) : [];
  const override = (r: RuleResult, d: Derived) => {
    const v = prompt(`New value for ${d.label}`, currentOf(d).replace(/[₹,]/g, ''));
    if (v == null || !v.trim()) return;
    const why = prompt('Why does this SKU differ from the rule? The Category checker sees this.');
    if (!why?.trim()) return;
    update((dr) => {
      const [head, key, sub] = d.field.split('.');
      let value: unknown = v.trim();
      if (head === 'param') {
        const p = dr.body.parameters.find((x) => x.key === key);
        if (!p) return;
        value = p.type === 'number' ? Number(v) : v.trim();
        p.default_value = value as never;
      } else if (head === 'slot' && sub === 'substrate') {
        const s = dr.body.slots.find((x) => x.slot_key === key);
        const m = meta.materials.find((x) => x.code === v.trim() || x.name.toLowerCase() === v.trim().toLowerCase());
        if (!s || !m) { alert(`No board called "${v}"`); return; }
        s.substrate_code = m.code; value = m.code;
      } else if (head === 'pricing') {
        value = { mrp: Number(v.replace(/[^\d.]/g, '')) };
        dr.body.pricing_model = 'fixed'; dr.body.pricing = value as never;
      }
      upsertEv(dr.body, { field_path: d.field, value, reference_id: null, locator: `${OVERRIDE} ${r.rule.id}`, quote: why.trim(),
        method: 'manual', confidence: 'high', confirmed_by: actor, confirmed_at: new Date().toISOString() });
    });
  };
  const backToRule = (field: string) => update((dr) => { dr.body.evidence = dr.body.evidence.filter((e) => !(e.field_path === field && e.method === 'manual')); });
  const toggleFamily = (code: string) => update((dr) => {
    const s = dr.body.slots.find((x) => x.slot_key === 'shutter');
    if (!s) return;
    const on = s.options.some((o) => o.finish_code === code && !o.shade_code);
    s.options = on ? s.options.filter((o) => o.finish_code !== code) : [...s.options, { finish_code: code, shade_code: null }];
    if (on && s.default_shade_code && finishOf[s.default_shade_code] === code) s.default_shade_code = meta.shades.find((x) => s.options.some((o) => o.finish_code === x.finish_code))?.code ?? null;
  });

  return (
    <div className="guided">
      <div className="guided-summary">
        <b>{decided}</b> values set by the construction rules · you decide <b>{2 + (hinge ? 1 : 0)}</b>
        {findings.length > 0 && <> · <span className={findings.some((f) => f.x.level === 'error') ? 'error-text' : 'warn-text'}>{findings.length} finding{findings.length > 1 ? 's' : ''}</span></>}
      </div>
      {pending.length > 0 && (
        <div className="readonly-note review" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ flex: 1 }}>{pending.length} rule value{pending.length > 1 ? 's are' : ' is'} not in this draft yet: {pending.map(({ d }) => `${d.label} ${d.display}`).join(', ')}.</span>
          <button type="button" className="btn small solid" onClick={onApply}>Apply and save</button>
        </div>
      )}

      <section className="card guided-step">
        <h2><span className="g-num">1</span>What is it</h2>
        <div className="g-what">
          <div><span className="g-label">Template</span><b>{spec?.code}</b> · {spec?.name}</div>
          <div><span className="g-label">Line</span>{outcome.line ? LINE[outcome.line] : 'Library module'}</div>
          <div><span className="g-label">Sources</span>{bundle.references.map((r) => r.title).join(' · ') || 'None yet'}</div>
        </div>
      </section>

      <section className="card guided-step">
        <h2><span className="g-num">2</span>What's different</h2>
        <p className="small muted" style={{ margin: '0 0 10px' }}>Only what the rules leave open. Everything else follows the construction documents.</p>
        <div className="g-choices">
          {width && (
            <label className="field">Default width
              <span className="row" style={{ gap: 8 }}>
                <input type="number" value={Number(width.default_value)} min={width.min_value ?? undefined} max={width.max_value ?? undefined} step={width.step ?? 1}
                  disabled={!editable} style={{ width: 120 }}
                  onChange={(e) => { const v = Number(e.target.value); update((d) => { const p = d.body.parameters.find((x) => x.key === 'width_mm'); if (p) p.default_value = v; }); }} />
                <span className="small muted">{width.min_value} to {width.max_value} mm. The room builder sizes it to the wall.</span>
              </span>
            </label>
          )}
          {hinge && (
            <label className="field">Hinge side
              <select value={String(hinge.default_value)} disabled={!editable}
                onChange={(e) => update((d) => { const p = d.body.parameters.find((x) => x.key === 'hinge_side'); if (p) p.default_value = e.target.value; })}>
                {(hinge.options ?? []).map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
              </select>
            </label>
          )}
          {shutter && (
            <div className="field">Finishes customers can choose
              <div className="g-families">
                {families.map((f) => (
                  <button key={f.code} type="button" className={`chip ${offered.has(f.code) ? 'on' : ''}`} disabled={!editable} onClick={() => toggleFamily(f.code)}>{f.name}</button>
                ))}
              </div>
              <span className="small muted">Every shade of a family is offered; the customer picks the colour.</span>
            </div>
          )}
          {shutter && showcase.length > 0 && (
            <div className="field">Showcase colour <span className="small muted">(for pictures only)</span>
              <div className="swatches">
                {showcase.map((sh) => (
                  <button key={sh.code} type="button" className={`swatch ${shutter.default_shade_code === sh.code ? 'on' : ''}`} title={sh.name}
                    style={{ background: sh.preview_hex ?? '#eee' }} disabled={!editable}
                    onClick={() => update((d) => { const s = d.body.slots.find((x) => x.slot_key === 'shutter'); if (s) s.default_shade_code = sh.code; })} />
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="card guided-step">
        <h2><span className="g-num">✓</span>Set by the rules</h2>
        <p className="small muted" style={{ margin: '0 0 8px' }}>{dirty ? 'Re-worked as you change things; the price updates when you save.' : 'Each value cites the rule and the document it comes from.'}</p>
        <ul className="g-rules">
          {derived.map(({ r, d }) => {
            const own = stated(d.field), isOverride = !!own && (own.locator ?? '').startsWith(OVERRIDE);
            const norm = (x: string) => x.replace(/[₹,\s]/g, '').replace(/\.0+$/, '').toLowerCase();
            const differs = !!own && !!currentOf(d) && norm(currentOf(d)) !== norm(String(d.value));
            return (
              <li key={`${r.rule.id}-${d.field}`} className={isOverride ? 'overridden' : ''}>
                <span className="g-rule-label">{d.label}</span>
                <span className="g-rule-value">
                  {isOverride ? <><b>{currentOf(d)}</b> <span className="small">overridden by {own!.confirmed_by}: {own!.quote}</span></>
                    : own && differs ? <><b>{currentOf(d)}</b> <span className="small muted">stated by {own.confirmed_by}; the rule gives {d.display}</span></>
                    : <b>{d.display}</b>}
                  <span className="g-why">{r.rule.why} <span className={`g-basis ${r.rule.basis}`} title={basisOf(r.rule.basis).title}>{basisOf(r.rule.basis).label}</span> <span className="muted">{r.rule.source.title}{r.rule.source.locator ? `, ${r.rule.source.locator}` : ''}</span></span>
                </span>
                {editable && !d.field.startsWith('info.') && (isOverride
                  ? <button type="button" className="link-btn small" onClick={() => backToRule(d.field)}>Back to the rule</button>
                  : <button type="button" className="link-btn small" onClick={() => override(r, d)}>Override</button>)}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card guided-step">
        <h2><span className="g-num">!</span>Checks</h2>
        {findings.length === 0 ? <p className="small ok-text" style={{ margin: 0 }}>Every construction rule passes.</p> : (
          <ul className="g-findings">
            {findings.map(({ r, x }, i) => (
              <li key={i} className={x.level}>
                <span className={`lvl ${x.level}`}>{x.level === 'error' ? 'Fix' : 'Note'}</span>
                <span>{x.message}<span className="g-why">{r.rule.title} · {r.rule.source.title}</span></span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card guided-step g-send">
        <h2><span className="g-num">3</span>Send for check</h2>
        <p className="small muted" style={{ margin: 0 }}>Save, then <b>Send for Category check</b> below. The system check includes these rules; a Category checker approves it into the live catalogue.</p>
      </section>
    </div>
  );
}
