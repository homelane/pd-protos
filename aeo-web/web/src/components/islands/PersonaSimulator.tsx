import { useMemo, useState } from 'react';
import { blend, emptyProfile, ladder, nextStep, situation, toSpaceCraftBrief, type FlowRules, type PageCtx, type PersonaRules, type Tier } from '../../lib/engine';
import personaRules from '../../lib/rules/persona.json';
import flowRules from '../../lib/rules/flow.json';

const PAGES: PageCtx[] = [
  { path: '/', kind: 'home', widgets: ['tier', 'estimate'] },
  { path: '/cost/3bhk', kind: 'cost', widgets: ['tier', 'estimate'] },
  { path: '/modular-kitchen', kind: 'service', widgets: ['tier', 'estimate'] },
  { path: '/plan-your-move-in', kind: 'tool', widgets: ['plan'] },
  { path: '/studios/bengaluru-hsr-layout', kind: 'studio', widgets: ['tier', 'estimate', 'visit'] },
];
const KINDS = ['cost', 'guide', 'service', 'tool', 'studio'];
const TYPES = ['saver', 'analyst', 'visionary', 'sprinter'] as const;

// Internal: set signals, see the blend, the rung, and what each page would offer, with reasons.
export default function PersonaSimulator() {
  const [pages, setPages] = useState<Record<string, number>>({ cost: 0, guide: 0, service: 0, tool: 0, studio: 0 });
  const [deep, setDeep] = useState(0);
  const [purpose, setPurpose] = useState<Tier | ''>('');
  const [bhk, setBhk] = useState(0);
  const [picks, setPicks] = useState({ luxury: 0, comfort: 0, essential: 0 });
  const [move, setMove] = useState<'' | 'asap' | '3' | '5' | '9'>('');
  const [keys, setKeys] = useState<'' | 'have' | 'later'>('');
  const [kitchenOnly, setKitchenOnly] = useState(false);
  const [civil, setCivil] = useState(false);
  const [loose, setLoose] = useState(false);
  const [phone, setPhone] = useState(false);
  const [estimate, setEstimate] = useState(false);

  const out = useMemo(() => {
    const p = emptyProfile('sim');
    KINDS.forEach((k) => { for (let i = 0; i < pages[k]; i++) p.seen.paths[`/${k}/${i}`] = k; });
    p.seen.deep = Array.from({ length: deep }, (_, i) => `/deep/${i}`);
    const a = p.answers;
    if (purpose) a.purpose = purpose;
    if (bhk) a.bhk = bhk;
    let n = 0;
    (['luxury', 'comfort', 'essential'] as const).forEach((t) => { for (let i = 0; i < picks[t]; i++) (a.picks ??= {})[`${t}${n++}`] = { tier: t, vote: 'yes' }; });
    const t = new Date();
    if (move === 'asap') a.moveIn = 'asap';
    else if (move) a.moveIn = new Date(t.getTime() + Number(move) * 30.4 * 86_400_000).toISOString().slice(0, 10);
    if (keys === 'have') a.keys = 'have';
    else if (keys === 'later') a.keys = new Date(t.getTime() + 60 * 86_400_000).toISOString().slice(0, 10);
    if (kitchenOnly) a.rooms = { kitchen: true, wardrobes: 0, living: false, vanities: 0 };
    a.civil = civil; a.loose = loose;
    p.seen.phone = phone; p.seen.estimate = estimate;
    const b = blend(p, personaRules as PersonaRules);
    return { b, level: ladder(p), sit: situation(p), brief: toSpaceCraftBrief(p, b), rows: PAGES.map((pg) => ({ pg, n: nextStep(p, b, pg, flowRules as FlowRules) })) };
  }, [pages, deep, purpose, bhk, picks, move, keys, kitchenOnly, civil, loose, phone, estimate]);

  const num = (v: number, set: (n: number) => void, max = 4) => (
    <span className="stepper"><button type="button" onClick={() => set(Math.max(0, v - 1))}>−</button><output>{v}</output><button type="button" onClick={() => set(Math.min(max, v + 1))}>+</button></span>
  );
  const chips = <T extends string>(val: T, set: (v: T) => void, opts: [T, string][]) => (
    <div className="chips">{opts.map(([v, l]) => <button key={v} type="button" className="chip" aria-pressed={val === v} onClick={() => set(v)}>{l}</button>)}</div>
  );

  return (
    <div className="grid-2" style={{ alignItems: 'start' }}>
      <div className="card">
        <h3>Signals</h3>
        <p className="meta">Pages read (unique)</p>
        {KINDS.map((k) => <div className="row-q" key={k}><span>{k}</span>{num(pages[k], (n) => setPages({ ...pages, [k]: n }), 3)}</div>)}
        <div className="row-q"><span>Read to the end (cost or guide)</span>{num(deep, setDeep)}</div>
        <p className="meta" style={{ marginTop: 12 }}>What the home is for</p>
        {chips(purpose, setPurpose, [['', 'Not said'], ['essential', 'Rent out'], ['comfort', 'Live in, practical'], ['luxury', 'Feel special']])}
        <p className="meta">Home size</p>
        {chips(String(bhk), (v) => setBhk(Number(v)), [['0', 'Not said'], ['1', '1BHK'], ['2', '2BHK'], ['3', '3BHK'], ['4', '4+']])}
        <p className="meta">Photo picker: yes to</p>
        {(['luxury', 'comfort', 'essential'] as const).map((t) => <div className="row-q" key={t}><span>{t}</span>{num(picks[t], (n) => setPicks({ ...picks, [t]: n }))}</div>)}
        <p className="meta" style={{ marginTop: 12 }}>Move in</p>
        {chips(move, setMove, [['', 'Not said'], ['asap', 'As soon as possible'], ['3', 'In 3 months'], ['5', 'In 5 months'], ['9', 'In 9 months']])}
        <p className="meta">Keys</p>
        {chips(keys, setKeys, [['', 'Not said'], ['have', 'Has them'], ['later', 'In 2 months']])}
        {[['Kitchen only', kitchenOnly, setKitchenOnly], ['Moving walls or plumbing', civil, setCivil], ['Furniture from us', loose, setLoose], ['Shared number', phone, setPhone], ['Saw estimates', estimate, setEstimate]].map(([l, v, s]: any) => (
          <div className="check-row" key={l} style={{ color: 'var(--text)' }}><input type="checkbox" checked={v} onChange={(e) => s(e.target.checked)} id={`sim-${l}`} /><label htmlFor={`sim-${l}`}>{l}</label></div>
        ))}
      </div>
      <div>
        <div className="card">
          <h3>Blend: {out.b.top} · rung {out.level} · {out.sit}</h3>
          {TYPES.map((t) => (
            <div key={t} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 44px', gap: 8, alignItems: 'center', margin: '6px 0' }}>
              <span>{t}</span>
              <span style={{ background: 'var(--border)', borderRadius: 4, height: 10 }}><span style={{ display: 'block', height: 10, borderRadius: 4, width: `${out.b.mix[t] * 100}%`, background: t === out.b.top ? 'var(--cta)' : 'var(--heading)' }} /></span>
              <span>{Math.round(out.b.mix[t] * 100)}%</span>
            </div>
          ))}
          {out.b.because.length > 0 && <ul className="meta">{out.b.because.map((x) => <li key={x.when}>{x.when}{x.times > 1 ? ` ×${x.times}` : ''}: {Object.entries(x.add).map(([k, v]) => `${k} +${v}`).join(', ')}</li>)}</ul>}
        </div>
        <div className="card" style={{ marginTop: 16 }}>
          <h3>What each page would offer</h3>
          <div className="table-wrap"><table>
            <thead><tr><th>Page</th><th>Next step</th><th>Why</th></tr></thead>
            <tbody>{out.rows.map(({ pg, n }) => (
              <tr key={pg.path}><td>{pg.path}</td><td>{n ? <><b>{n.label}</b>{n.onPage ? ' (on this page)' : ''}</> : 'Nothing: all done'}</td><td className="meta">{n?.why.join(' ')}</td></tr>
            ))}</tbody>
          </table></div>
        </div>
        <div className="card" style={{ marginTop: 16 }}>
          <h3>What goes to SpaceCraft with the lead</h3>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: '.8125rem', margin: 0 }}>{JSON.stringify(out.brief, null, 2)}</pre>
        </div>
      </div>
    </div>
  );
}
