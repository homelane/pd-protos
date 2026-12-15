import { useMemo, useState } from 'react';
import { api, useAsync, inr, inrShort, plural } from '../lib.js';
import { Tier, Icon, Pill } from '../ui.jsx';

const SECTION = { fitted: 'Modular', loose: 'Loose furniture', appliances: 'Appliances & décor', services: 'Services' };
const FILTERS = [
  { id: 'all', label: 'All lines' },
  { id: 'raised', label: 'Type B and C' },
  { id: 'review', label: 'Needs review' },
  { id: 'changed', label: 'Changed' },
];

export default function ScopeReview({ plan, overrides, setOverrides }) {
  const cls = plan.classification;
  const [filter, setFilter] = useState(cls.counts.needsReview ? 'review' : 'raised');
  const [openAll, setOpenAll] = useState(false);
  const rulebook = useAsync(() => api.rulebook(), []);
  const toggles = rulebook.data?.toggles ?? DEFAULT_TOGGLES;

  const rooms = useMemo(() => {
    const map = new Map();
    for (const l of cls.lines) {
      const r = map.get(l.room) ?? { name: l.room, lines: [], tier: 'A', value: 0 };
      r.lines.push(l); r.value += l.price;
      if (!l.excluded && ({ A: 0, B: 1, C: 2 })[l.tier] > ({ A: 0, B: 1, C: 2 })[r.tier]) r.tier = l.tier;
      map.set(l.room, r);
    }
    return [...map.values()];
  }, [cls.lines]);

  const keep = (l) => filter === 'all'
    || (filter === 'raised' && l.tier !== 'A')
    || (filter === 'review' && (l.flags.includes('unmatched') || l.flags.includes('check') || l.flags.includes('where_check')))
    || (filter === 'changed' && (l.overridden || l.excluded || l.whereBy === 'override'));

  const setItem = (id, patch) => setOverrides((o) => {
    const cur = { ...(o.items?.[id] || {}), ...patch };
    if (!cur.tier) delete cur.tier;
    if (!cur.excluded) delete cur.excluded;
    if (!cur.where) delete cur.where;
    const items = { ...(o.items || {}) };
    if (Object.keys(cur).length) items[id] = cur; else delete items[id];
    return { ...o, items };
  });
  const setToggle = (id, on) => setOverrides((o) => ({ ...o, toggles: { ...(o.toggles || {}), [id]: on } }));
  const changed = Object.keys(overrides.items || {}).length + Object.values(overrides.toggles || {}).filter(Boolean).length;

  return (
    <div className="grid side">
      <section className="card flush">
        <div className="row between wrap" style={{ padding: '16px 24px' }}>
          <div className="seg" role="group" aria-label="Show">
            {FILTERS.map((f) => <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label}</button>)}
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" className="btn quiet sm" onClick={() => setOpenAll((v) => !v)}>{openAll ? 'Collapse rooms' : 'Expand rooms'}</button>
            {changed > 0 && <button type="button" className="btn sm" onClick={() => setOverrides({ items: {}, toggles: {} })}>Undo {plural(changed, 'change')}</button>}
          </div>
        </div>
        {rooms.map((r) => {
          const lines = r.lines.filter(keep);
          if (!lines.length && filter !== 'all') return null;
          return (
            <details key={r.name} className="room" open={openAll || filter !== 'all'}>
              <summary>
                <span className="chev"><Icon name="chev" /></span>
                <b>{r.name}</b>
                <span className="small muted">{plural(r.lines.length, 'line')} · {inrShort(r.value)}</span>
                <span style={{ flex: 1 }} />
                {filter !== 'all' && <span className="small muted">{lines.length} shown</span>}
                <Tier tier={r.tier} />
              </summary>
              {lines.map((l) => (
                <div key={l.id} className={`line${l.excluded ? ' excluded' : ''}`}>
                  <div>
                    <div className="nm">{l.name}</div>
                    <div className="reason">
                      {SECTION[l.section]} · {l.group}{l.finish ? ` · ${l.finish}` : ''}
                    </div>
                    <div className="reason" style={{ marginTop: 2 }}>
                      <b style={{ color: 'var(--royal)' }}>{l.label}</b>: {l.tc}
                      {l.flags.includes('unmatched') && <Pill kind="warn">no rule matched, check</Pill>}
                      {l.flags.includes('check') && <> <Pill kind="warn">check this rule</Pill></>}
                      {l.flags.includes('where_check') && <> <Pill kind="warn">where it is made isn't stated</Pill></>}
                    </div>
                    {(l.where === 'factory' || l.where === 'site') && (
                      <div className="reason" style={{ marginTop: 4 }}>
                        <label htmlFor={`w-${l.id}`}>Made </label>
                        <select id={`w-${l.id}`} value={overrides.items?.[l.id]?.where ?? ''} onChange={(e) => setItem(l.id, { where: e.target.value || null })}>
                          <option value="">{l.ruleWhere === 'factory' ? 'Rule: in a factory, then fitted' : l.whereBy === 'default' ? 'Assumed: on site' : 'Rule: on site'}</option>
                          <option value="factory">In a factory, then fitted</option>
                          <option value="site">On site</option>
                        </select>
                      </div>
                    )}
                    {l.catalogue && <div className="reason" style={{ marginTop: 2 }}>Catalogue: {l.catalogue}</div>}
                  </div>
                  <div className="num small" style={{ textAlign: 'right' }}>{inr(l.price)}{l.qty && l.unit && l.unit !== 'no' ? <div className="tiny muted">{l.qty} {l.unit}</div> : null}</div>
                  <div>
                    <label className="sr-only" htmlFor={`t-${l.id}`}>Tier for {l.name}</label>
                    <select id={`t-${l.id}`} value={overrides.items?.[l.id]?.tier ?? ''} onChange={(e) => setItem(l.id, { tier: e.target.value || null })}>
                      <option value="">Rule: Type {l.ruleTier}</option>
                      <option value="A">Set Type A</option>
                      <option value="B">Set Type B</option>
                      <option value="C">Set Type C</option>
                    </select>
                  </div>
                  <label className="small row" style={{ gap: 6 }}>
                    <input type="checkbox" checked={Boolean(l.excluded)} onChange={(e) => setItem(l.id, { excluded: e.target.checked })} />
                    Leave out
                  </label>
                </div>
              ))}
            </details>
          );
        })}
      </section>

      <aside className="stack">
        <section className="card">
          <h3 style={{ marginBottom: 6 }}>Things a quote can't show</h3>
          <p className="small muted" style={{ marginBottom: 8 }}>Each of these puts the order at Type B in the T&C, and some add a to-do for the customer.</p>
          {toggles.map((t) => (
            <label key={t.id} className="toggle-row">
              <input type="checkbox" checked={Boolean(overrides.toggles?.[t.id])} onChange={(e) => setToggle(t.id, e.target.checked)} />
              <span><span className="small"><b>{t.label}</b></span><br /><span className="tiny muted">{t.tc}</span></span>
            </label>
          ))}
        </section>
        <section className="card">
          <h3 style={{ marginBottom: 8 }}>This quote</h3>
          <div className="small stack" style={{ gap: 6 }}>
            <div className="row between"><span className="muted">Lines</span><b className="num">{cls.counts.lines}</b></div>
            <div className="row between"><span className="muted">Type A / B / C</span><b className="num">{cls.counts.byTier.A} / {cls.counts.byTier.B} / {cls.counts.byTier.C}</b></div>
            <div className="row between"><span className="muted">Left out</span><b className="num">{cls.counts.excluded}</b></div>
            <div className="row between"><span className="muted">Woodwork ({cls.woodwork.basis === 'payable' ? 'after discount' : 'before discount'})</span><b className="num">{inrShort(cls.woodwork.value)}</b></div>
            <div className="tiny muted">Over ₹15L moves the quote to Type B. The T&C also says, in clause 13, that no guarantee applies at ₹15L or more; this app follows Type B until ops or legal settle it.</div>
            <div className="row between"><span className="muted">Rooms with modular work</span><b className="num">{cls.fittedRoomCount}</b></div>
            <div className="row between"><span className="muted">Modular installation</span><b className="num">{plural(plan.modularDays, 'site day')}</b></div>
          </div>
        </section>
      </aside>
    </div>
  );
}

// Fallback while the rulebook loads; the server's data/rulebook.json "toggles" is the source.
const DEFAULT_TOGGLES = [
  { id: 'customer_hob_chimney', label: 'Customer supplies the hob or chimney', tc: "Type B: Hob and Chimney Supply or Installation in customer's scope" },
  { id: 'customer_granite', label: 'Customer supplies the granite or countertop', tc: "Type B: Granite in customer's scope" },
  { id: 'customer_electrical_shift', label: "Electrical point shifting in the customer's scope", tc: "Type B: Electrical Point shifting in customer's scope" },
  { id: 'working_hours_restriction', label: 'Working-hours restriction at the site', tc: 'Type B: Working hours restriction at the Site' },
];
