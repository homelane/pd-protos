import { formatINR } from '@sku/core';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, type StandardsData, type StdRule } from '../lib/api';
import { PageHead } from '../components/PageHead';

const TABS: [string, string][] = [['rules', 'Rules'], ['hardware', 'Hardware'], ['spacecraft', 'SpaceCraft planning'], ['standards', 'Standards on record'], ['spec', 'HomeLane specification'], ['costs', 'Units of cost and pricing']];
const TIER: Record<StdRule['tier'], string> = { must: 'Must-have', good: 'Good-to-have', sets: 'Sets a value' };
const pct = (n: number) => `${Math.round(n * 100)}%`;
const word = (k: string) => k.replace(/(Mm|Ft|Sqft)$/, (u) => ` ${u.toLowerCase().replace('sqft', 'sq ft')}`).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim().toLowerCase();
/** a rule's values as chips: a number or word each; a list of rows (sitting sizes, fridges) one chip a row */
function Values({ v }: { v: unknown }) {
  const one = (x: unknown, k = ''): string => x == null ? (k === 'roles' ? 'any' : 'no limit') : Array.isArray(x) ? x.map((y) => one(y)).join(', ')
    : typeof x === 'object' ? Object.entries(x as Record<string, unknown>).map(([kk, y]) => `${word(kk)} ${one(y, kk)}`).join(', ')
    : typeof x === 'boolean' ? (x ? 'yes' : 'no') : typeof x === 'number' && /budget/i.test(k) ? formatINR(x) : String(x);
  const chips = Array.isArray(v) ? v.map((x) => one(x)) : v && typeof v === 'object' ? Object.entries(v as Record<string, unknown>).flatMap(([k, y]) =>
    Array.isArray(y) && y.some((r) => r && typeof r === 'object' && !Array.isArray(r)) ? y.map((r) => `${word(k)}: ${one(r)}`) : [`${word(k)} ${one(y, k)}`]) : [one(v)];
  return <div className="std-values">{chips.map((c, i) => <span key={i} className="chip small">{c}</span>)}</div>;
}

/** The standards on record (PD, 19 Oct 2026), the must-haves and good-to-haves they set, and the live catalogue against
 *  each: a must-have blocks approval, a good-to-have warns. Every live library module and preset is checked. */
export function Standards() {
  const [d, setD] = useState<StandardsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') ?? 'rules';
  const [filter, setFilter] = useState<'all' | 'must' | 'good' | 'failing'>('all');
  const [open, setOpen] = useState<string | null>(null);
  const pick = (t: string) => { const p = new URLSearchParams(params); p.set('tab', t); setParams(p, { replace: true }); };

  useEffect(() => {
    let live = true, timer = 0;
    const load = () => api.standards().then((x) => { if (!live) return; setD(x); if (x.survey.updating || !x.survey.at) timer = window.setTimeout(load, 4000); }).catch((e) => live && setError((e as Error).message));
    load();
    return () => { live = false; clearTimeout(timer); };
  }, []);

  const rules = useMemo(() => (d?.rules ?? []).filter((r) => r.tier !== 'sets'), [d]);
  const shown = rules.filter((r) => filter === 'all' || (filter === 'failing' ? r.failing.length > 0 : r.tier === filter));
  const code = (id: string) => d?.standards.find((s) => s.id === id)?.code ?? id;
  if (error) return <div className="page wide"><p className="muted">{error}</p></div>;
  if (!d) return <div className="page wide"><p className="muted">Loading the standards...</p></div>;

  const must = rules.filter((r) => r.tier === 'must'), good = rules.filter((r) => r.tier === 'good');
  const mustFail = must.reduce((a, r) => a + r.failing.length, 0), goodFail = good.reduce((a, r) => a + r.failing.length, 0);
  const checked = Math.max(0, ...rules.map((r) => r.checked));

  return (
    <div className="page wide">
      <PageHead title="Standards" lede={<>What the catalogue is built and checked to: {d.standards.filter((s) => s.status === 'adopted').length} standards adopted on {d.adopted}, the rules they set, and every live module and preset against them.</>}>
        <span className="small muted">{d.survey.updating || !d.survey.at ? 'Checking the live catalogue...' : `Checked ${new Date(d.survey.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`}</span>
      </PageHead>
      <div className="kpi-strip">
        <button className={`kpi ${mustFail ? 'act' : 'ok'}`} onClick={() => { pick('rules'); setFilter('must'); }}><span className="kpi-n">{must.length}</span><span className="kpi-label">Must-haves</span><span className="kpi-sub">{mustFail ? `${mustFail} finding${mustFail === 1 ? '' : 's'} on live SKUs` : 'all live SKUs pass'}</span></button>
        <button className={`kpi ${goodFail ? 'review' : 'ok'}`} onClick={() => { pick('rules'); setFilter('good'); }}><span className="kpi-n">{good.length}</span><span className="kpi-label">Good-to-haves</span><span className="kpi-sub">{goodFail} finding{goodFail === 1 ? '' : 's'} on live SKUs</span></button>
        <button className="kpi" onClick={() => pick('standards')}><span className="kpi-n">{d.standards.length}</span><span className="kpi-label">Standards on record</span><span className="kpi-sub">{d.standards.filter((s) => s.status === 'adopted').length} adopted, {d.standards.filter((s) => s.status === 'reference').length} for reference</span></button>
        <button className="kpi" onClick={() => pick('rules')}><span className="kpi-n">{checked}</span><span className="kpi-label">Live SKUs checked</span><span className="kpi-sub">library modules and presets{d.survey.closed?.length ? `; ${d.survey.closed.length} closed to new designs not checked` : ''}</span></button>
        <button className={`kpi ${d.rates.issues.some((i) => i.level === 'error') ? 'act' : 'ok'}`} onClick={() => pick('costs')}><span className="kpi-n">{d.rates.contract.length}</span><span className="kpi-label">Units of cost</span><span className="kpi-sub">{d.rates.card.title}</span></button>
      </div>
      <div className="std-bar" role="tablist">
        {TABS.map(([k, label]) => <button key={k} role="tab" className={`chip ${tab === k ? 'on' : ''}`} onClick={() => pick(k)}>{label}</button>)}
      </div>

      {tab === 'rules' && (
        <>
          <div className="std-bar">
            {(['all', 'must', 'good', 'failing'] as const).map((f) => <button key={f} className={`chip ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>{f === 'all' ? 'All' : f === 'must' ? 'Must-haves' : f === 'good' ? 'Good-to-haves' : 'With findings'}</button>)}
          </div>
          <table className="tbl std-rules">
            <thead><tr><th>Tier</th><th>Rule</th><th>Area</th><th>From</th><th>Since</th><th className="num">Checked</th><th className="num">Findings</th></tr></thead>
            <tbody>
              {shown.map((r) => [
                <tr key={r.id} className={r.failing.length ? 'clickable' : ''} onClick={() => r.failing.length && setOpen(open === r.id ? null : r.id)}>
                  <td><span className={`std-tier ${r.tier}`}>{TIER[r.tier]}</span></td>
                  <td><b>{r.title}</b><div className="small muted">{r.why}</div><code className="small">{r.id}</code></td>
                  <td>{r.domain}</td>
                  <td className="small">{r.standards.length ? r.standards.map(code).join(', ') : r.source}</td>
                  <td className="small">{new Date(r.since).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td>
                  <td className="num">{r.checked}</td>
                  <td className="num">{r.failing.length ? <b className={r.tier === 'must' ? 'bad' : 'warn'}>{r.failing.length}</b> : <span className="good">0</span>}</td>
                </tr>,
                open === r.id ? (
                  <tr key={`${r.id}-f`}><td colSpan={7}>
                    <ul className="std-fails">{r.failing.map((f) => <li key={f.code}><Link to={`/sku/${f.sku_id}`}>{f.code}</Link> {f.message}</li>)}</ul>
                  </td></tr>
                ) : null,
              ])}
            </tbody>
          </table>
          <h3>Rule set {d.ruleset.version}</h3>
          <p className="small muted">{d.ruleset.rules} rules. Each version a SKU is sent for check or approved at records the rule set it passed. What changed:</p>
          <ul className="small std-log">{[...d.ruleset.log].reverse().map((l, i) => <li key={i}><b>{new Date(l.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</b> {l.what}{l.rules !== 'all' && l.rules.length ? <> <code>{l.rules.join(', ')}</code></> : null}{l.retired?.length ? <> retired <code>{l.retired.join(', ')}</code></> : null}</li>)}</ul>
          <p className="small muted">A must-have is an error: a SKU with one cannot be sent for Category check or approved. A good-to-have is a warning the maker and the checker see. Rules that set a value (board thickness, legs, plinth) are applied on save and not listed.</p>
        </>
      )}

      {tab === 'hardware' && (
        <>
          <p className="small muted">Each unit's drawer systems, lift-ups, hinges and runners by make and model, picked from what the module library fits it (rules <code>hw.drawers</code>, <code>hw.lift-ups</code>, <code>hw.hinges</code>). The other makes the library fits are the choices on the unit; a version records its picks with the make, model and part number, and Control knows which modules a brand switch-off reaches.</p>
          <table className="tbl">
            <thead><tr><th>Fitting</th><th>Default</th><th>From</th></tr></thead>
            <tbody>{d.hardware.defaults.map((x) => <tr key={x.component}><td><b>{x.component}</b></td><td>{x.pick}</td><td className="small">{x.source}</td></tr>)}</tbody>
          </table>
          <h3>Makes in the module library</h3>
          <table className="tbl">
            <thead><tr><th>Make</th><th className="num">Drawer systems</th><th className="num">Lift-ups</th><th className="num">Other accessories</th><th className="num">Hinges</th><th className="num">Runners</th></tr></thead>
            <tbody>{d.hardware.makes.map((m) => <tr key={m.code}><td><b>{m.name}</b></td><td className="num">{m.drawers || ''}</td><td className="num">{m.lifts || ''}</td><td className="num">{m.other || ''}</td><td className="num">{m.hinges || ''}</td><td className="num">{m.runners || ''}</td></tr>)}</tbody>
          </table>
        </>
      )}

      {tab === 'spacecraft' && (
        <>
          <p className="small muted">The numbers SpaceCraft plans with, on this one register: how a living room is laid out by its size and walking space, how a kitchen run is laid, and the least a unit may be made of. They go to SpaceCraft in the catalogue with each release, and a change to one is a rule change: <code>npm run check:rules -w server -- --designs</code> runs SpaceCraft's reference designs on it first.</p>
          <table className="tbl std-rules">
            <thead><tr><th>Rule</th><th>Values</th><th>Area</th><th>From</th><th>Since</th></tr></thead>
            <tbody>{d.spacecraft.rules.map((r) => (
              <tr key={r.id}>
                <td><b>{r.title}</b><div className="small muted">{r.why}</div><code className="small">{r.id}</code></td>
                <td><Values v={r.values} /></td>
                <td>{r.domain}</td>
                <td className="small">{r.source}</td>
                <td className="small">{new Date(r.since).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td>
              </tr>
            ))}</tbody>
          </table>
        </>
      )}

      {tab === 'standards' && (
        <table className="tbl">
          <thead><tr><th>Standard</th><th>What it covers</th><th>What HomeLane takes from it</th><th>Status</th></tr></thead>
          <tbody>
            {d.standards.map((s) => (
              <tr key={s.id}>
                <td><b>{s.code}</b><div className="small muted">{s.title} · {s.body}</div></td>
                <td className="small">{s.scope}</td>
                <td className="small"><ul className="std-takes">{s.takes.map((t, i) => <li key={i}>{t}</li>)}</ul>
                  <a className="small" href={s.source.url} target="_blank" rel="noreferrer">{s.source.verified ? 'Source' : 'Source (to confirm)'}</a>{s.source.note ? <span className="muted"> · {s.source.note}</span> : null}</td>
                <td><span className={`std-tier ${s.status === 'adopted' ? 'must' : 'sets'}`}>{s.status === 'adopted' ? 'Adopted' : 'Reference'}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {tab === 'spec' && <Spec d={d} />}

      {tab === 'costs' && (
        <div className="std-costs">
          <h3>Pricing principles</h3>
          {d.pricing ? (
            <ul className="std-takes">
              <li>Cost is built from what a unit uses: board by the sq ft cut (plus {''}wastage), faces by the sq ft, edge band by the metre, hardware by the piece, pair or set the drilling calls for, fabrication by the sq ft, then delivery and fitting.</li>
              <li>The list price carries {d.pricing.gst_pct}% GST. Discounts run {pct(d.pricing.policy.discount.min)} to {pct(d.pricing.policy.discount.max)}.</li>
              <li>The permissible margin range is measured at the deepest discount: {pct(d.pricing.policy.margin.floor)} to {pct(d.pricing.policy.margin.ceiling)}, ideally {pct(d.pricing.policy.margin.target)}. Each unit gets a price window: for a full cost of {formatINR(d.pricing.example.full)}, {formatINR(d.pricing.example.window.low)} to {formatINR(d.pricing.example.window.high)}, target {formatINR(d.pricing.example.window.target)}.</li>
              <li>A price outside its window is flagged on the unit (a good-to-have). A list price changes only through a new version and Category approval.</li>
            </ul>
          ) : <p className="muted">No pricing policy on this card.</p>}
          <h3>Rate card in use</h3>
          <p><b>{d.rates.card.title}</b> <span className="muted">({d.rates.card.id}, {d.rates.card.effective_from ? `in effect from ${d.rates.card.effective_from}` : `compiled ${d.rates.card.compiled}`})</span>{d.rates.issues.length ? ` · ${d.rates.issues.length} note${d.rates.issues.length === 1 ? '' : 's'}` : ' · passes the units-of-cost contract'}</p>
          {d.rates.issues.length > 0 && <ul className="std-takes">{d.rates.issues.map((i, k) => <li key={k} className={i.level === 'error' ? 'bad' : 'warn'}>{i.message}</li>)}</ul>}
          <p className="small muted">To ingest real rates: <code>npm run rates -w server -- template</code> writes this card as a CSV, one row a rate with its unit; fill in low, typical and high; then <code>npm run rates -w server -- ingest file.csv --id procurement-2026-11 --title "Procurement, Nov 2026" --effective 2026-11-01 --activate</code>. A wrong unit or range is refused and nothing changes.</p>
          <h3>Units of cost</h3>
          <table className="tbl">
            <thead><tr><th>Rate</th><th>Unit</th><th>One unit is</th><th>Required</th></tr></thead>
            <tbody>{d.rates.contract.map((c) => <tr key={c.path}><td><code className="small">{c.pattern ? c.path.replace(/^\^|\$$/g, '').replace(/\\\./g, '.') : c.path}</code></td><td>{c.unit}</td><td className="small">{c.per}</td><td>{c.required ? 'Yes' : ''}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Spec({ d }: { d: StandardsData }) {
  const s = d.spec as unknown as {
    boards: Record<string, { name: string; standard: string; grade: string; emission: string; wet: boolean }>;
    glass: { kind: string; standard: string; min_mm: number }; mirror: { kind: string; standard: string }; sheet: { label: string };
    system32: { pitch: number; setback: number; hole_mm: number; cup_mm: number }; hinges: [number, number][]; hingeWide: number;
    shelf: { limit: number; load_kg_dm2: { kitchen: number; wardrobe: number; heavy: number }; creep: number }; fittings: { hinge_cycles: number; standard: string };
    worktop: { min: number; max: number }; wallDepth: { min: number; max: number }; plinthMin: number; tallFrom: number;
    confirmed?: { by: string; at: string };
  };
  const name = (k: string) => s.boards[k]?.name ?? k;
  return (
    <div className="std-spec">
      {s.confirmed && <p className="muted small">Confirmed by {s.confirmed.by}, {new Date(s.confirmed.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}.</p>}
      <h3>Boards</h3>
      <table className="tbl"><thead><tr><th>Board</th><th>Standard</th><th>Grade</th><th>Formaldehyde</th><th>In a wet zone</th></tr></thead>
        <tbody>{Object.entries(s.boards).map(([k, b]) => { const w = d.board_rule.zones.wet; const wet = [w?.carcass.includes(k) && 'carcass', w?.shutter.includes(k) && 'fronts'].filter(Boolean).join(' and ');
          return <tr key={k}><td><b>{b.name}</b> <code className="small">{k}</code></td><td>{b.standard}</td><td>{b.grade}</td><td>{b.emission}</td><td>{wet ? wet[0].toUpperCase() + wet.slice(1) : ''}</td></tr>; })}</tbody></table>
      <div className="std-grid">
        <div><b>Sheet</b><span>{s.sheet.label}</span></div>
        <div><b>Glass</b><span>{s.glass.kind}, {s.glass.min_mm} mm or more: {s.glass.standard}</span></div>
        <div><b>Mirror</b><span>{s.mirror.kind}: {s.mirror.standard}</span></div>
        <div><b>Drilling</b><span>System 32: {s.system32.hole_mm} mm holes at {s.system32.pitch} mm, {s.system32.setback} mm from the front, {s.system32.cup_mm} mm hinge cups</span></div>
        <div><b>Hinges</b><span>{s.hinges.map(([h, n]) => `${n} up to ${h} mm`).join(', ')}; one more past {s.hingeWide} mm wide</span></div>
        <div><b>Shelves</b><span>Sag L/{Math.round(1 / s.shelf.limit)} at most under {s.shelf.load_kg_dm2.kitchen} kg/dm2 kitchen, {s.shelf.load_kg_dm2.wardrobe} wardrobe, {s.shelf.load_kg_dm2.heavy} books; creep allowance x{s.shelf.creep}; wider takes a support partition</span></div>
        <div><b>Fittings</b><span>Hinges and runners rated {s.fittings.hinge_cycles.toLocaleString('en-IN')} cycles ({s.fittings.standard})</span></div>
        <div><b>Held to the wall</b><span>Wall units on a pair of hanging brackets; tall units and wardrobes ({s.tallFrom} mm and up) fixed against tipping</span></div>
        <div><b>Worktop</b><span>{s.worktop.min} to {s.worktop.max} mm high</span></div>
        <div><b>Wall units</b><span>{s.wallDepth.min} to {s.wallDepth.max} mm deep</span></div>
        <div><b>Plinth</b><span>{s.plinthMin} mm or more</span></div>
      </div>
      <h3>Board options</h3>
      <p className="muted small">The boards a unit may be made of, by where it stands and the finish on its fronts. Each is priced by its own cost; SpaceCraft offers the same list on each unit.</p>
      <table className="tbl"><thead><tr><th>Zone</th><th>Carcass</th><th>Fronts</th><th>Why</th></tr></thead>
        <tbody>{Object.entries(d.board_rule.zones).map(([k, z]) => <tr key={k}><td><b>{z.label}</b></td><td>{z.carcass.map(name).join(', ')}</td><td>{z.shutter.map(name).join(', ')}</td><td className="small">{z.why}</td></tr>)}</tbody></table>
      <table className="tbl"><thead><tr><th>Front finish</th><th>Goes on</th><th>Why</th></tr></thead>
        <tbody>{d.board_rule.finishes.map((f) => <tr key={f.finishes.join()}><td><b>{f.finishes.join(', ')}</b></td><td>{f.boards ? f.boards.map(name).join(', ') : 'a frame, no board'}</td><td className="small">{f.why}</td></tr>)}</tbody></table>
    </div>
  );
}
