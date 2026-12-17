// Change sets (6 Nov 2026): one change over many items, or a shade or finish retired with its replacement, as one
// proposal. A preview writes nothing; the set is then checked item by item, approved once and published once, and its
// publish is undone from Activity as one change.
import { useEffect, useMemo, useState } from 'react';
import { ask, get, post, type CardRow, type CardSheet, type ItemEditBody, type Master, type PolicyDone, type SetDetail, type SetPlan, type SetRow } from '../api';
import { Chip, Empty, ErrorLine, Field, inr, Panel, Stat, useAct, useData, useMe, when } from '../ui';

const STATE: Record<SetRow['state'], string> = { draft: 'Draft: check it', checked: 'Checked', approved: 'Approved: publish it', published: 'Live', refused: 'Refused', undone: 'Undone' };
const tone = (s: SetRow['state']) => (s === 'published' ? 'live' : s === 'refused' || s === 'undone' ? 'old' : s === 'approved' ? 'info' : 'new') as 'live' | 'old' | 'info' | 'new';
const moved = (a: number | null, b: number | null) => (a === b ? <span className="muted">{inr(b)}</span> : <><s className="muted">{inr(a)}</s> <b className={(b ?? 0) > (a ?? 0) ? 'up' : 'down'}>{inr(b)}</b></>);

/** What a set would do, or does: counts first, then each item's change and its price at its own setting. */
export function PlanView({ plan }: { plan: SetPlan }) {
  const [all, setAll] = useState(false);
  const rows = all ? plan.items : plan.items.slice(0, 60);
  if (plan.kind === 'masters') {
    const by = new Map<string, number>();
    for (const i of plan.items) { const k = i.code.split(':')[0]; by.set(k, (by.get(k) ?? 0) + 1); }
    return (
      <div data-testid="set-plan">
        <div className="stats">
          {[...by].map(([k, n]) => <Stat key={k} label={`New ${k}`} value={n} />)}
          <Stat label="In V2 already" value={plan.skipped.length} />
        </div>
        <div className="tablewrap"><table className="grid small">
          <thead><tr><th>Master</th><th>Kind</th><th>From</th></tr></thead>
          <tbody>{rows.map((i) => <tr key={i.code}><td><b>{i.name}</b><div className="mono muted">{i.code}</div></td><td>{i.category}</td><td>{i.changes[0]}</td></tr>)}</tbody>
        </table></div>
        {plan.items.length > rows.length && <button className="ghost sm" onClick={() => setAll(true)}>Show all {plan.items.length}</button>}
      </div>
    );
  }
  if (plan.kind === 'shades') {
    const known = (plan.card ?? []).filter((r) => r.state === 'known'), off = (plan.card ?? []).filter((r) => r.state === 'skip');
    const retire = known.filter((r) => /retire it/.test(r.why));
    return (
      <div data-testid="set-plan">
        <div className="stats">
          <Stat label="New shades" value={plan.items.length} sub={[...new Set(plan.items.map((i) => i.category))].join(', ') || 'none'} />
          <Stat label="In V2 already" value={known.length} sub="by HomeLane code, vendor number or name" />
          <Stat label="Passed over" value={off.length} sub={off.length ? [...new Set(off.map((r) => r.why))].slice(0, 2).join('; ') : 'none'} tone={off.some((r) => /no finish/.test(r.why)) ? 'warn' : undefined} />
          <Stat label="Card says discontinued" value={retire.length} sub={retire.length ? 'live in V2: retire them with a replacement' : 'none live in V2'} tone={retire.length ? 'warn' : undefined} />
        </div>
        {!plan.items.length ? <Empty>No new shade on the card.</Empty> : (
          <div className="tablewrap"><table className="grid small">
            <thead><tr><th>Shade</th><th>Finish</th><th>From the card</th></tr></thead>
            <tbody>{rows.map((i) => <tr key={i.code}><td><b>{i.name}</b><div className="mono muted">{i.code}</div></td><td>{i.category}</td><td>{i.changes[0]}</td></tr>)}</tbody>
          </table>{plan.items.length > rows.length && <button className="ghost sm" onClick={() => setAll(true)}>All {plan.items.length}</button>}</div>
        )}
        {known.length + off.length > 0 && <details className="small"><summary>{known.length} known, {off.length} passed over</summary><ul>{[...retire, ...off, ...known.filter((r) => !retire.includes(r))].slice(0, 300).map((r, k) => <li key={k}>{r.name} <span className="muted">({r.sheet}, row {r.row})</span>: {r.why}</li>)}</ul></details>}
      </div>
    );
  }
  return (
    <div data-testid="set-plan">
      <div className="stats">
        <Stat label="Items that change" value={plan.items.length} sub={plan.title.replace(/ \(\d+ items?\)$/, '')} />
        <Stat label="Prices that move" value={plan.prices.moved} sub={plan.prices.moved ? `${plan.prices.up} up, ${plan.prices.down} down, at their own settings` : 'at their own settings'} tone={plan.prices.moved ? 'warn' : undefined} />
        <Stat label="Passed over" value={plan.skipped.length} sub={plan.skipped.length ? plan.skipped.slice(0, 2).map((s) => s.code).join(', ') : 'none'} />
        <Stat label="Own proposals open" value={plan.open.length} sub={plan.open.length ? 'made before this: they still say what they said' : 'none'} tone={plan.open.length ? 'warn' : undefined} />
      </div>
      {plan.master && (
        <p className="small">
          {plan.master.kind} <b>{plan.master.name}</b> <span className="mono">{plan.master.code}</span> goes from {plan.master.state} to <b>{plan.master.to === 'closed' ? 'closed to new designs' : 'discontinued'}</b> when the set is published; every item here takes <b>{plan.master.replacement_name}</b> instead.
          {plan.master.needs_default > 0 && <span className="down"> {plan.master.needs_default} slot{plan.master.needs_default === 1 ? ' has' : 's have'} a {plan.master.code} shade as default: pick the {plan.master.replacement} shade in its place.</span>}
        </p>
      )}
      {!plan.items.length ? <Empty>Nothing would change.</Empty> : (
        <div className="tablewrap"><table className="grid small">
          <thead><tr><th>Item</th><th>What changes</th><th className="num">Price, own setting</th></tr></thead>
          <tbody>{rows.map((i) => (
            <tr key={i.sku_id}><td><span className="mono strong">{i.code}</span><div className="muted">{i.name}</div></td><td>{i.changes.map((c, k) => <div key={k}>{c}</div>)}</td><td className="num nowrap">{moved(i.price_before, i.price_after)}</td></tr>
          ))}</tbody>
        </table>{plan.items.length > rows.length && <button className="ghost sm" onClick={() => setAll(true)}>All {plan.items.length}</button>}</div>
      )}
      {plan.skipped.length > 0 && <details className="small"><summary>{plan.skipped.length} passed over</summary><ul>{plan.skipped.map((s) => <li key={s.code}><span className="mono">{s.code}</span>: {s.why}</li>)}</ul></details>}
    </div>
  );
}

export interface PickedItem { sku_id: string; code: string; category: string; slots: { key: string; label: string; finishes: string[] }[]; params: { key: string; label: string }[] }
type Line = { what: 'add' | 'remove' | 'default' | 'range'; key: string; finish: string; shade: string; min: string; max: string; step: string; def: string };
const LINE: Line = { what: 'add', key: '', finish: '', shade: '', min: '', max: '', step: '', def: '' };

/** One change over the items picked on Items: a finish offered or taken off a slot, a slot's default shade, a size
 *  setting's range or default. Previewed, then proposed as one change set. */
export function BulkPanel({ picked, onClose, onDone }: { picked: PickedItem[]; onClose: () => void; onDone: () => void }) {
  const { act, busy } = useAct();
  const shades = useData(() => get<Master[]>('/masters', { kind: 'shade' }), []);
  const finishes = useData(() => get<Master[]>('/masters', { kind: 'finish' }), []);
  const [lines, setLines] = useState<Line[]>([{ ...LINE }]);
  const [plan, setPlan] = useState<SetPlan | null>(null);
  const [reason, setReason] = useState('');
  // the slots and settings the picked items have, with how many have each
  const slots = useMemo(() => { const m = new Map<string, { label: string; n: number }>(); for (const p of picked) for (const s of p.slots) m.set(s.key, { label: s.label, n: (m.get(s.key)?.n ?? 0) + 1 }); return [...m].sort((a, b) => b[1].n - a[1].n); }, [picked]);
  const params = useMemo(() => { const m = new Map<string, { label: string; n: number }>(); for (const p of picked) for (const s of p.params) m.set(s.key, { label: s.label, n: (m.get(s.key)?.n ?? 0) + 1 }); return [...m].sort((a, b) => b[1].n - a[1].n); }, [picked]);
  const liveFinishes = (finishes.data ?? []).filter((f) => f.state === 'live');
  const set = (i: number, x: Partial<Line>) => { setLines(lines.map((l, k) => (k === i ? { ...l, ...x } : l))); setPlan(null); };
  const edit: ItemEditBody = {};
  for (const l of lines) {
    if (!l.key) continue;
    if (l.what === 'range') {
      const ch: Record<string, number | null> = {};
      for (const [f, v] of [['min_value', l.min], ['max_value', l.max], ['step', l.step], ['default_value', l.def]] as const) if (v !== '') ch[f] = Number(v);
      if (Object.keys(ch).length) (edit.params ??= {})[l.key] = { ...(edit.params?.[l.key] ?? {}), ...ch };
      continue;
    }
    const sl = ((edit.slots ??= {})[l.key] ??= {});
    if (l.what === 'add' && l.finish) (sl.add ??= []).push({ finish_code: l.finish, shade_code: null });
    if (l.what === 'remove' && l.finish) (sl.remove ??= []).push(l.finish);
    if (l.what === 'default' && l.shade) sl.default_shade_code = l.shade;
  }
  const ready = !!Object.keys(edit.slots ?? {}).some((k) => Object.keys(edit.slots![k]).length) || !!Object.keys(edit.params ?? {}).length;
  const spec = { skus: picked.map((p) => p.sku_id), edit };
  return (
    <Panel wide title={`Change ${picked.length} item${picked.length === 1 ? '' : 's'}`} sub={<span className="muted">one change set: checked item by item, approved and published once, undone as one</span>} onClose={onClose}>
      <div className="formgrid">
        {lines.map((l, i) => (
          <div key={i} className="row gap wrap bulk-line" data-testid={`bulk-line-${i}`}>
            <select value={l.what} onChange={(e) => set(i, { what: e.target.value as Line['what'], key: '' })} aria-label="What changes">
              <option value="add">Offer a finish on</option><option value="remove">Stop a finish on</option><option value="default">Default shade of</option><option value="range">A size setting</option>
            </select>
            <select value={l.key} onChange={(e) => set(i, { key: e.target.value })} aria-label={l.what === 'range' ? 'Setting' : 'Slot'} data-testid={`bulk-key-${i}`}>
              <option value="">{l.what === 'range' ? 'which setting' : 'which slot'}</option>
              {(l.what === 'range' ? params : slots).map(([k, x]) => <option key={k} value={k}>{x.label} ({x.n} of {picked.length})</option>)}
            </select>
            {(l.what === 'add' || l.what === 'remove') && (
              <select value={l.finish} onChange={(e) => set(i, { finish: e.target.value })} aria-label="Finish" data-testid={`bulk-finish-${i}`}>
                <option value="">which finish</option>{liveFinishes.map((f) => <option key={f.code} value={f.code}>{f.data.name}</option>)}
              </select>
            )}
            {l.what === 'default' && <>
              <select value={l.finish} onChange={(e) => set(i, { finish: e.target.value, shade: '' })} aria-label="Finish of the shade"><option value="">finish</option>{liveFinishes.map((f) => <option key={f.code} value={f.code}>{f.data.name}</option>)}</select>
              <select value={l.shade} onChange={(e) => set(i, { shade: e.target.value })} aria-label="Shade" disabled={!l.finish} data-testid={`bulk-shade-${i}`}>
                <option value="">shade</option>{(shades.data ?? []).filter((m) => m.state === 'live' && m.data.finish_code === l.finish).map((m) => <option key={m.code} value={m.code}>{m.data.name}</option>)}
              </select>
            </>}
            {l.what === 'range' && (['min', 'max', 'step', 'def'] as const).map((f) => <input key={f} className="num-in" type="number" value={l[f]} placeholder={{ min: 'least', max: 'most', step: 'step', def: 'default' }[f]} onChange={(e) => set(i, { [f]: e.target.value })} aria-label={f} />)}
            {lines.length > 1 && <button className="ghost sm" onClick={() => { setLines(lines.filter((_, k) => k !== i)); setPlan(null); }} aria-label="Take this change out">×</button>}
          </div>
        ))}
        <div className="row gap"><button className="ghost sm" onClick={() => setLines([...lines, { ...LINE }])}>Another change</button></div>
        <div className="row gap wrap">
          <button className="secondary" disabled={busy || !ready} onClick={() => act(() => ask<SetPlan>('/sets/preview', { kind: 'bulk', spec })).then((r) => r && setPlan(r))} data-testid="bulk-preview">Preview</button>
          {plan && plan.items.length > 0 && <>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="why" aria-label="Why" data-testid="bulk-reason" />
            <button className="primary" disabled={busy || !reason.trim()} onClick={() => act(() => post<{ set: number; items: number }>('/sets', { kind: 'bulk', spec, reason }), (r) => `Change set #${r.set}, ${r.items} items: check it on Approvals`).then((r) => { if (r) onDone(); })} data-testid="bulk-propose">Propose as one change set</button>
          </>}
        </div>
      </div>
      {plan && <PlanView plan={plan} />}
    </Panel>
  );
}

/** Retire a shade or finish live items use: every one of them takes its replacement, and it closes, in one change set. */
export function RetireBlock({ kind, m }: { kind: 'shade' | 'finish'; m: Master }) {
  const { act, busy } = useAct();
  const list = useData(() => get<Master[]>('/masters', { kind }), [kind]);
  const shades = useData(() => (kind === 'finish' ? get<Master[]>('/masters', { kind: 'shade' }) : Promise.resolve(null)), [kind]);
  const [q, setQ] = useState('');
  const [rep, setRep] = useState('');
  const [def, setDef] = useState('');
  const [to, setTo] = useState<'closed' | 'discontinued'>('closed');
  const [plan, setPlan] = useState<SetPlan | null>(null);
  const [reason, setReason] = useState('');
  // a shade's replacement: its own finish first
  const choices = (list.data ?? []).filter((x) => x.state === 'live' && x.code !== m.code && (!q || `${x.code} ${x.data.name} ${x.data.vendor ?? ''}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => Number(b.data.finish_code === m.data.finish_code) - Number(a.data.finish_code === m.data.finish_code)).slice(0, 200);
  const spec = { kind, code: m.code, replacement: rep, state: to, ...(def ? { default_shade: def } : {}) };
  const preview = () => act(() => ask<SetPlan>('/sets/preview', { kind: 'retire', spec })).then((r) => { if (r) { setPlan(r); if (r.master?.needs_default && !def && r.master.suggest_default) setDef(r.master.suggest_default); } });
  return (
    <div className="formgrid" data-testid="retire">
      <p className="small muted">Every live item using it takes the replacement, in one change set; it closes when the set is published. Saved designs keep what they were priced on.</p>
      <div className="row gap wrap">
        {kind === 'shade' && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="find a shade" aria-label="Find a replacement" />}
        <select value={rep} onChange={(e) => { setRep(e.target.value); setDef(''); setPlan(null); }} aria-label="Replacement" data-testid="retire-replacement">
          <option value="">replaced by</option>{choices.map((x) => <option key={x.code} value={x.code}>{x.data.name}{kind === 'shade' ? ` (${x.data.finish_code}, ${x.code})` : ''}</option>)}
        </select>
        <select value={to} onChange={(e) => { setTo(e.target.value as 'closed' | 'discontinued'); setPlan(null); }} aria-label="Closed or discontinued"><option value="closed">Close to new designs</option><option value="discontinued">Discontinue</option></select>
        <button className="secondary" disabled={busy || !rep} onClick={preview} data-testid="retire-preview">Preview</button>
      </div>
      {kind === 'finish' && rep && (plan?.master?.needs_default || def) ? (
        <div className="row gap wrap">
          <Field label={`The ${rep} shade in place of each ${m.code} default`}>
            <select value={def} onChange={(e) => setDef(e.target.value)} data-testid="retire-default">
              <option value="">pick one</option>{(shades.data ?? []).filter((x) => x.state === 'live' && x.data.finish_code === rep).map((x) => <option key={x.code} value={x.code}>{x.data.name}</option>)}
            </select>
          </Field>
          {plan?.master?.needs_default ? <button className="secondary sm" disabled={busy || !def} onClick={preview} data-testid="retire-preview-default">Preview with it</button> : null}
        </div>
      ) : null}
      {plan && <PlanView plan={plan} />}
      {plan && plan.items.length > 0 && !plan.master?.needs_default && (
        <div className="row gap wrap">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="why: a vendor dropped it, say" aria-label="Why" data-testid="retire-reason" />
          <button className="primary" disabled={busy || !reason.trim()} onClick={() => act(() => post<{ set: number; items: number }>('/sets', { kind: 'retire', spec, reason }), (r) => `Change set #${r.set}, ${r.items} items: check it on Approvals`).then((r) => { if (r) { setPlan(null); setReason(''); } })} data-testid="retire-propose">Propose as one change set</button>
        </div>
      )}
    </div>
  );
}

/** A set waiting for a person, and what can be done with it next; its items on demand. */
export function SetCard({ s }: { s: SetRow }) {
  const { act, busy } = useAct();
  const [why, setWhy] = useState('');
  const [open, setOpen] = useState(false);
  const detail = useData(() => (open ? get<SetDetail>(`/sets/${s.id}`) : Promise.resolve(null)), [open, s.id]);
  const { can } = useMe();
  const c = s.check;
  return (
    <div className="proposal" data-set={s.id} data-state={s.state}>
      <div className="row gap wrap">
        <b>Change set #{s.id}</b><Chip tone={tone(s.state)}>{STATE[s.state]}</Chip><Chip tone={s.kind === 'retire' ? 'warn' : 'plain'}>{s.kind}</Chip>
        <span className="muted small">{s.items} {s.kind === 'shades' ? 'shades' : s.kind === 'masters' ? 'masters' : 'items'}, by {s.made_by}, {when(s.made_at)}</span>
      </div>
      <div>{s.title}</div>
      {s.reason && <div className="small muted">{s.reason}</div>}
      {c && (() => {
        const worse = c.fail.filter((f) => !f.no_worse);
        return <>
          <div className="row gap wrap small">
            <Chip tone={worse.length ? (c.pass + c.no_worse ? 'warn' : 'error') : 'live'}>{c.pass} of {c.items} pass</Chip>
            {c.no_worse > 0 && <Chip tone="warn">{c.no_worse} fail today too, no worse: they go in</Chip>}
            <span className="muted">{(c.ms / 1000).toFixed(1)} s, against {c.against}</span>
            {worse.length > 0 && <span>{s.kind === 'retire' ? 'A retire goes whole: fix what it makes worse first, or refuse it.' : `${worse.length} made worse: left out when it is approved.`}</span>}
          </div>
          {worse.length > 0 && <ul className="stops">{worse.slice(0, 5).map((f) => <li key={f.sku_id}><span className="mono">{f.code}</span>: {f.new[0] ?? f.stops[0]}</li>)}</ul>}
          {c.no_worse > 0 && <div className="small muted">No worse: {c.fail.filter((f) => f.no_worse).slice(0, 6).map((f) => f.code).join(', ')}{c.no_worse > 6 ? ` and ${c.no_worse - 6} more` : ''} fail their check today, and this change adds nothing new to it.</div>}
        </>;
      })()}
      <div className="row gap wrap">
        {s.may_check && <button className="secondary sm" disabled={busy} onClick={() => act(() => post<{ pass: number; items: number; policy?: PolicyDone | null }>(`/sets/${s.id}/check`), (r) => `Checked: ${r.pass} of ${r.items} pass${r.policy?.done ? `; ${r.policy.done} under the approval policy` : ''}`)} data-testid={`set-check-${s.id}`}>{s.state === 'draft' ? 'Check' : 'Check again'}</button>}
        {s.may_approve && <button className="sm" disabled={busy} onClick={() => act(() => post<{ approved: number; left_out: string[] }>(`/sets/${s.id}/approve`, { reason: 'approved on Approvals' }), (r) => `Approved: ${r.approved} items${r.left_out.length ? `, ${r.left_out.length} left out` : ''}. Publish it`)} data-testid={`set-approve-${s.id}`}>Approve</button>}
        {s.state === 'checked' && s.yours && can('items.approve') && !can('approve.own') && <span className="muted small">You made it: someone else approves it.</span>}
        {s.may_publish && <button className="primary sm" disabled={busy} onClick={() => act(() => post<{ items: number }>(`/sets/${s.id}/publish`, {}), (r) => `${r.items} items live, every consumer told: undo it from Activity`)} data-testid={`set-publish-${s.id}`}>Publish</button>}
        {s.may_refuse && <span className="row gap"><input className="sm" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="why not" aria-label="Why it is refused" /><button className="ghost sm" disabled={busy || !why.trim()} onClick={() => act(() => post(`/sets/${s.id}/refuse`, { why }), s.yours ? 'Withdrawn' : 'Refused')}>{s.yours ? 'Withdraw' : 'Refuse'}</button></span>}
        <button className="ghost sm" onClick={() => setOpen(!open)} data-testid={`set-open-${s.id}`}>{open ? 'Hide' : 'See'} its {s.kind === 'shades' ? 'shades' : s.kind === 'masters' ? 'masters' : 'items'}</button>
      </div>
      {open && <SetItems d={detail.data} error={detail.error} />}
    </div>
  );
}

function SetItems({ d, error }: { d: SetDetail | null; error: string | null }) {
  if (error) return <ErrorLine error={error} />;
  if (!d) return <Empty>Loading</Empty>;
  if (d.kind === 'shades' || d.kind === 'masters') return (
    <div className="tablewrap"><table className="grid small">
      <thead><tr><th>{d.kind === 'shades' ? 'Shade' : 'Master'}</th><th>{d.kind === 'shades' ? 'Finish' : 'Kind'}</th><th>From {d.kind === 'shades' ? 'the card' : 'the import'}</th><th>Check</th></tr></thead>
      <tbody>{d.members.map((x) => <tr key={x.code}><td><b>{x.name}</b><div className="mono muted">{x.code}</div></td><td>{x.category}</td><td>{x.changes?.[0]}</td><td>{x.ok == null ? <span className="muted">{x.state}</span> : x.ok ? <Chip tone="live">can be added</Chip> : <><Chip tone="error">no</Chip><div className="small">{x.stops[0]}</div></>}</td></tr>)}</tbody>
    </table></div>
  );
  return (
    <div className="tablewrap"><table className="grid small">
      <thead><tr><th>Item</th><th>What changes</th><th className="num">Price, own setting</th><th>Check</th></tr></thead>
      <tbody>{d.members.map((x) => (
        <tr key={x.id}><td><a className="mono strong" href={`#/items/${encodeURIComponent(x.sku_id)}`}>{x.code}</a></td><td>{(x.changes ?? []).map((c, k) => <div key={k}>{c}</div>)}</td>
          <td className="num nowrap">{moved(x.price_before ?? null, x.price_after ?? null)}</td>
          <td>{x.ok == null ? <span className="muted">{x.state}</span> : x.ok ? <Chip tone="live">passes</Chip> : x.no_worse?.ok ? <><Chip tone="warn">fails today too, no worse</Chip><div className="small muted">{x.stops[0]}</div></> : <><Chip tone="error">worse</Chip><div className="small">{x.no_worse?.new[0] ?? x.stops[0]}</div></>}{x.refused_why && <div className="small muted">{x.refused_why}</div>}</td></tr>
      ))}</tbody>
    </table></div>
  );
}

interface CardFile { path: string; name: string; where: string; bytes: number; at: string }
interface CardRead { kind: 'sheet' | 'pdf'; file: string; pages: number; sheets: CardSheet[] }
interface RunState { run: { id: number; state: string; error: string | null; cost_usd: number; result: { summary?: string; rows?: CardRow[] } | null } }

/** A vendor's shade card into shades: a workbook read in code, sheet by sheet, each sheet given its finish; a PDF read by
 *  the Librarian. Previewed against what V2 holds, then its new shades proposed as one change set. */
export function ShadeCardPanel({ onClose }: { onClose: () => void }) {
  const { act, busy } = useAct();
  const { can } = useMe();
  const files = useData(() => get<{ inbox: string; files: CardFile[] }>('/shades/sources'), []);
  const finishes = useData(() => get<Master[]>('/masters', { kind: 'finish' }), []);
  const agents = useData(() => (can('see.agents') ? get<{ key: boolean }>('/agents') : Promise.resolve(null)), []);
  const [q, setQ] = useState('');
  const [file, setFile] = useState('');
  const [card, setCard] = useState<CardRead | null>(null);
  const [fin, setFin] = useState<Record<string, string>>({});
  const [pages, setPages] = useState('');
  const [run, setRun] = useState<number | null>(null);
  const [read, setRead] = useState<{ summary: string; rows: CardRow[]; cost: number } | null>(null);
  const [plan, setPlan] = useState<SetPlan | null>(null);
  const [reason, setReason] = useState('');
  const live = (finishes.data ?? []).filter((f) => f.state === 'live');
  const shown = (files.data?.files ?? []).filter((f) => !q || `${f.where} ${f.name}`.toLowerCase().includes(q.toLowerCase())).slice(0, 120);
  const source = card ? card.file : '';
  // the Librarian's run on a PDF: followed until it ends
  useEffect(() => {
    if (run == null) return;
    let live2 = true;
    const tick = async () => {
      const r = await get<RunState>(`/agents/runs/${run}`).catch(() => null);
      if (!live2) return;
      if (r && r.run.state !== 'running') { setRun(null); setRead(r.run.result?.rows ? { summary: r.run.result.summary ?? '', rows: r.run.result.rows, cost: r.run.cost_usd } : { summary: r.run.error ?? 'the run ended with no rows', rows: [], cost: r.run.cost_usd }); return; }
      setTimeout(tick, 2000);
    };
    void tick();
    return () => { live2 = false; };
  }, [run]);
  // a row naming its own finish keeps it; the sheet's finish is for the rest, and "leave out" leaves the whole sheet out
  const sheetFin = (sh: CardSheet) => fin[sh.name] ?? sh.finish ?? '';
  const rows: CardRow[] = card?.kind === 'pdf' ? read?.rows ?? [] : (card?.sheets ?? []).flatMap((sh) => (fin[sh.name] === '' ? [] : sh.rows.map((r) => ({ ...r, finish: r.finish ?? (sheetFin(sh) || null) }))));
  const upload = (f: File) => {
    const fr = new FileReader();
    fr.onload = () => act(() => post<{ path: string; name: string }>('/inbox', { name: f.name, data: String(fr.result).split(',')[1] }), (r) => `${r.name} is in V2's inbox`).then((r) => { if (r) { files.reload(); setFile(r.path); setCard(null); setPlan(null); } });
    fr.readAsDataURL(f);
  };
  return (
    <Panel wide title="Import a shade card" sub={<span className="muted">a vendor's card into new shades, as one change set: known shades are matched, discontinued ones never added</span>} onClose={onClose}>
      <div className="formgrid">
        <div className="row gap wrap">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="find a card" aria-label="Find a card" />
          <select className="card-file" value={file} onChange={(e) => { setFile(e.target.value); setCard(null); setPlan(null); setRead(null); }} aria-label="Card" data-testid="card-file">
            <option value="">{files.data ? `pick one of ${files.data.files.length} cards` : 'loading'}</option>
            {shown.map((f) => <option key={f.path} value={f.path}>{f.where === '.' ? '' : `${f.where} > `}{f.name}</option>)}
          </select>
          <label className="button secondary sm">Upload one<input type="file" accept=".xlsx,.csv,.pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} /></label>
          <button className="secondary" disabled={busy || !file} onClick={() => act(() => ask<CardRead>('/shades/read', { path: file })).then((r) => { if (r) { setCard(r); setFin({}); setPlan(null); setRead(null); } })} data-testid="card-read">Read it</button>
        </div>
        {card?.kind === 'sheet' && (
          <div className="tablewrap"><table className="grid small" data-testid="card-sheets">
            <thead><tr><th>Sheet</th><th className="num">Shades</th><th>Its categories</th><th>Finish, for rows that name none</th></tr></thead>
            <tbody>{card.sheets.map((sh) => (
              <tr key={sh.name}><td><b>{sh.name}</b><div className="muted">{sh.rows.slice(0, 3).map((r) => r.name).join(', ')}</div></td><td className="num">{sh.rows.length}</td><td className="small">{sh.categories.join(', ')}{sh.rows.some((r) => r.finish) && <div className="muted">{sh.rows.filter((r) => r.finish).length} name their own: {[...new Set(sh.rows.map((r) => r.finish).filter(Boolean))].join(', ')}</div>}</td>
                <td><select value={sheetFin(sh)} onChange={(e) => { setFin({ ...fin, [sh.name]: e.target.value }); setPlan(null); }} aria-label={`Finish of ${sh.name}`}>
                  <option value="">leave this sheet out</option>{live.map((f) => <option key={f.code} value={f.code}>{f.data.name}</option>)}
                </select></td></tr>
            ))}</tbody>
          </table>{!card.sheets.length && <Empty>No sheet with a shade name column.</Empty>}</div>
        )}
        {card?.kind === 'pdf' && (
          <div className="row gap wrap">
            <span>{card.pages} pages: the Librarian reads them on Claude, from V2's key{agents.data && !agents.data.key ? ' (not here yet)' : ''}.</span>
            <input value={pages} onChange={(e) => setPages(e.target.value)} placeholder={`pages, like 1-${Math.min(card.pages, 4)}`} aria-label="Pages" />
            {can('agents.run') && <button className="secondary" disabled={busy || run != null} onClick={() => act(() => post<{ run: number }>('/agents/run', { agent: 'shadecard', source: { path: file, ...(pages ? { pages } : {}) }, ask: `Report every shade on ${card.file}${pages ? `, pages ${pages}` : ''}.` }), 'The Librarian is reading it').then((r) => r && setRun(r.run))} data-testid="card-librarian">Ask the Librarian to read it</button>}
            {run != null && <span className="muted">reading (run #{run})</span>}
            {read && <span>{read.rows.length} shades read, ${read.cost.toFixed(2)}. <span className="muted">{read.summary}</span></span>}
          </div>
        )}
        {rows.length > 0 && <div className="row gap"><button className="secondary" disabled={busy} onClick={() => act(() => ask<SetPlan>('/sets/preview', { kind: 'shades', spec: { source, rows } })).then((r) => r && setPlan(r))} data-testid="card-preview">Preview {rows.length} rows against V2</button></div>}
        {plan && <PlanView plan={plan} />}
        {plan && plan.items.length > 0 && (
          <div className="row gap wrap">
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="why: the vendor's new range, say" aria-label="Why" data-testid="card-reason" />
            <button className="primary" disabled={busy || !reason.trim()} onClick={() => act(() => post<{ set: number; items: number }>('/sets', { kind: 'shades', spec: { source, rows }, reason }), (r) => `Change set #${r.set}, ${r.items} new shades: check it on Approvals`).then((r) => { if (r) onClose(); })} data-testid="card-propose">Propose {plan.items.length} new shades as one change set</button>
          </div>
        )}
      </div>
    </Panel>
  );
}
