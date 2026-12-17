// Projects (PD, 7 Nov 2026: "calculate the project-level profit and, at an aggregate level, also take in what happens
// when projects are cancelled. What is the gross margin for the same?"). Each design SpaceCraft sends (or a script)
// priced as quoted and costed as V2 costs it, every cost with its basis; across them, the gross margin if every one is
// delivered, as things are, and as expected with the cancellation model, whose every share is an assumption until
// HomeLane's terms and real cancellations replace it (decision 25). For the roles that see costs.
import { useState } from 'react';
import { get, post } from '../api';
import { Chip, Empty, ErrorLine, Field, inr, num, PageHead, Stat, useAct, useData, useMe, when } from '../ui';

type Bucket = 'modular' | 'services' | 'furniture' | 'furnishings' | 'appliances' | 'design_fee';
interface Sum { revenue: number; cost: number; margin: number; gm_pct: number | null }
// the run rule (PD, 12 Nov 2026): each room's skirting, counter top and fillers against what the lines carry
interface Run { room: string; kind: 'skirting' | 'countertop' | 'filler'; place?: string; needed_m: number; lengths?: number; buy_m?: number; in_price_m?: number; sqm?: number; sent: number; short: boolean; why: string }
interface Totals extends Sum { uncosted_revenue: number; lines: number; costed: number; assumed_cost_pct: number | null; by_bucket: Partial<Record<Bucket, Sum>>; by_room: Record<string, Sum>; runs?: Run[]; runs_short?: number }
interface Row { id: string; name: string | null; source: string; stage: string; cancelled: boolean; totals: Totals; price_version: string; at: string }
interface Stage { stage: string; label: string; cancelled: number; paid: number; refunded: number; cost_spent: number; basis: string; source: string; at: string; by: string }
interface Agg { projects: number; cancelled: number; open: number; delivered: Sum; actual: Sum; expected: Sum; margin_lost: number; assumed: string | null }
interface Line { name: string; room: string | null; bucket: Bucket; code: string | null; qty: number; list: number | null; discount: number; revenue: number; cost: number | null; margin: number | null; basis: string; why: string }

const STAGES = ['quoted', 'booked', 'measured', 'designed', 'production', 'dispatched', 'installed'];
const STAGE_WORDS: Record<string, string> = { quoted: 'Quoted', booked: 'Booked', measured: 'Measured', designed: 'Design finalised', production: 'In production', dispatched: 'Dispatched', installed: 'Installed' };
const BUCKET_WORDS: Record<Bucket, string> = { modular: 'Woodwork', services: 'Services', furniture: 'Furniture', furnishings: 'Furnishings', appliances: 'Appliances', design_fee: 'Design fee' };
const BASIS_WORDS: Record<string, string> = { nucleus: "inputs, Nucleus's bill", inputs: 'inputs', 'store-assumed': 'assumed, HDS line', 'hds-assumed': 'assumed, HDS line', v1: "v1's cost", 'design-fee': 'no cost (assumed)', 'run-rule': 'the run rule, in no price', none: 'no cost' };
const RUN_WORDS = { skirting: 'Skirting', countertop: 'Counter top', filler: 'Fillers' } as const;
const pc = (x: number | null) => (x == null ? 'none' : `${x}%`);
const sh = (x: number) => `${+(Number(x) * 100).toFixed(1)}%`;

function ModelRow({ s, onDone }: { s: Stage; onDone: () => void }) {
  const { can } = useMe();
  const { act, busy } = useAct();
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ cancelled: sh(s.cancelled), paid: sh(s.paid), refunded: sh(s.refunded), cost_spent: sh(s.cost_spent), source: '' });
  const f = (x: string) => Number(x.replace('%', '')) / 100;
  return (
    <>
      <tr>
        <td>{s.label}</td><td className="num">{sh(s.cancelled)}</td><td className="num">{sh(s.paid)}</td><td className="num">{sh(s.refunded)}</td><td className="num">{sh(s.cost_spent)}</td>
        <td>{s.basis === 'assumed' ? <Chip tone="warn" title={s.source}>assumed</Chip> : <Chip tone="live" title={s.source}>{s.basis}</Chip>}</td>
        <td>{can('prices.edit') && <button className="secondary sm" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Change'}</button>}</td>
      </tr>
      {open && (
        <tr><td colSpan={7}>
          <form className="row gap wrap editbox" onSubmit={(e) => { e.preventDefault(); act(() => post('/cancel-model', { stage: s.stage, cancelled: f(v.cancelled), paid: f(v.paid), refunded: f(v.refunded), cost_spent: f(v.cost_spent), source: v.source, reason: `the cancellation model's ${s.stage} changed on Projects` }), 'Changed').then((r) => { if (r) { setOpen(false); onDone(); } }); }}>
            {(['cancelled', 'paid', 'refunded', 'cost_spent'] as const).map((k) => <Field key={k} label={{ cancelled: 'Cancelled here', paid: 'Paid by then', refunded: 'Of it refunded', cost_spent: 'Cost spent' }[k]}><input value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></Field>)}
            <Field label="Source"><input value={v.source} onChange={(e) => setV({ ...v, source: e.target.value })} placeholder="HomeLane's terms, a report, who said" /></Field>
            <button className="primary" disabled={busy || !v.source.trim()}>Save</button>
          </form>
        </td></tr>
      )}
    </>
  );
}

function Project({ id, onBack }: { id: string; onBack: () => void }) {
  const { can } = useMe();
  const { act, busy } = useAct();
  const { data, error, reload } = useData(() => get<Row & { lines: Line[] }>(`/projects/${encodeURIComponent(id)}`), [id]);
  if (!data) return <><PageHead title="Project" /><ErrorLine error={error} /></>;
  const t = data.totals;
  return (
    <>
      <PageHead title={data.name ?? data.id} line={`${data.source} · worked out ${when(data.at)} on ${data.price_version} · revenue before GST, after its discounts`} />
      <div className="row gap"><button className="ghost" onClick={onBack}>All projects</button>
        {can('prices.edit') && <label className="row gap small">Where it is
          <select value={`${data.stage}${data.cancelled ? ':x' : ''}`} disabled={busy} onChange={(e) => { const [stage, x] = e.target.value.split(':'); act(() => post(`/projects/${encodeURIComponent(id)}/stage`, { stage, cancelled: x === 'x', reason: 'set on Projects' }), 'Saved').then((r) => r && reload()); }}>
            {STAGES.map((s) => <option key={s} value={s}>{STAGE_WORDS[s]}</option>)}
            {STAGES.slice(1, 6).map((s) => <option key={`${s}:x`} value={`${s}:x`}>Cancelled: {STAGE_WORDS[s].toLowerCase()}</option>)}
          </select></label>}
      </div>
      <div className="stats">
        <Stat label="Revenue" value={inr(t.revenue)} sub={`${t.costed} of ${t.lines} lines costed`} />
        <Stat label="Cost" value={inr(t.cost)} sub={t.assumed_cost_pct != null ? `${t.assumed_cost_pct}% of it assumed or v1's` : undefined} tone={t.assumed_cost_pct && t.assumed_cost_pct > 50 ? 'warn' : undefined} />
        <Stat label="Gross margin" value={pc(t.gm_pct)} sub={inr(t.margin)} />
        {t.uncosted_revenue > 0 && <Stat label="Not costed" value={inr(t.uncosted_revenue)} sub="outside the margin" tone="warn" />}
        {t.runs_short ? <Stat label="Run items missing" value={String(t.runs_short)} sub="skirting, counter top or fillers" tone="warn" /> : null}
      </div>
      {t.runs?.length ? (
        <section className="block"><h3>Skirting, counter top and fillers <span className="muted small">items of their own, bought by the run and cut on site</span></h3>
          <table className="grid small"><thead><tr><th>Room</th><th>Run item</th><th className="num">Units need</th><th className="num">To buy</th><th className="num">Lines sent</th><th></th></tr></thead>
            <tbody>{t.runs.map((x, i) => (
              <tr key={i}><td>{x.room}</td><td>{RUN_WORDS[x.kind]}{x.place ? <span className="muted small"> · {x.place} run</span> : null}</td>
                <td className="num">{x.kind === 'filler' ? '' : `${num(x.needed_m, 2)} m`}{x.sqm ? <div className="muted small">{num(x.sqm, 2)} sq m</div> : null}</td>
                <td className="num">{x.lengths ? `${x.lengths} × ${num((x.buy_m ?? 0) / x.lengths, 1)} m` : ''}</td>
                <td className="num">{x.sent}</td>
                <td title={x.why}>{x.short ? <Chip tone="warn" title={x.why}>missing</Chip> : <span className="muted small">{x.why}</span>}</td></tr>
            ))}</tbody></table>
        </section>
      ) : null}
      <section className="block"><h3>By part of the quote</h3>
        <table className="grid small"><thead><tr><th>Part</th><th className="num">Revenue</th><th className="num">Cost</th><th className="num">Margin</th></tr></thead>
          <tbody>{Object.entries(t.by_bucket).map(([k, s]) => <tr key={k}><td>{BUCKET_WORDS[k as Bucket] ?? k}</td><td className="num">{inr(s!.revenue)}</td><td className="num">{inr(s!.cost)}</td><td className="num">{pc(s!.gm_pct)}</td></tr>)}</tbody></table>
      </section>
      <section className="block"><h3>Every line</h3>
        <table className="grid small"><thead><tr><th>Line</th><th>Room</th><th className="num">List</th><th className="num">Discount</th><th className="num">Revenue</th><th className="num">Cost</th><th className="num">Margin</th><th>Cost from</th></tr></thead>
          <tbody>{data.lines.map((l, i) => (
            <tr key={i}><td>{l.name}{l.code && <div className="muted small">{l.code}{l.qty !== 1 ? ` × ${l.qty}` : ''}</div>}</td><td>{l.room ?? ''}</td><td className="num">{inr(l.list)}</td><td className="num">{num(l.discount * 100, 1)}%</td>
              <td className="num">{inr(l.revenue)}</td><td className="num">{inr(l.cost)}</td><td className="num">{l.margin == null ? 'none' : pc(l.revenue > 0 ? +((l.margin / l.revenue) * 100).toFixed(1) : null)}</td>
              <td title={l.why}>{/assumed|none|v1|run-rule/.test(l.basis) ? <Chip tone="warn" title={l.why}>{BASIS_WORDS[l.basis] ?? l.basis}</Chip> : BASIS_WORDS[l.basis] ?? l.basis}</td></tr>
          ))}</tbody></table>
      </section>
    </>
  );
}

export default function Projects({ id }: { id?: string }) {
  const { data, error, reload } = useData(() => get<{ rows: Row[]; model: Stage[]; aggregate: Agg }>('/projects'), []);
  if (id) return <Project id={id} onBack={() => { location.hash = '#/projects'; }} />;
  if (!data) return <><PageHead title="Projects" /><ErrorLine error={error} /></>;
  const g = data.aggregate;
  return (
    <>
      <PageHead title="Projects" line="Each design SpaceCraft sends, priced as quoted and costed as V2 costs it; across them, the gross margin with what cancellations do. Revenue is before GST." />
      <div className="stats">
        <Stat label="Projects" value={num(g.projects, 0)} sub={`${g.cancelled} cancelled, ${g.open} open`} />
        <Stat label="If all are delivered" value={pc(g.delivered.gm_pct)} sub={inr(g.delivered.margin)} />
        <Stat label="As things are" value={pc(g.actual.gm_pct)} sub={inr(g.actual.margin)} />
        <Stat label="Expected, with cancellations" value={pc(g.expected.gm_pct)} sub={`${inr(g.expected.margin)}; ${inr(g.margin_lost)} lost`} tone={g.assumed ? 'warn' : undefined} />
      </div>
      {g.assumed && <p className="muted small"><Chip tone="warn">assumed</Chip> The expected figures run on the cancellation model below, whose shares are assumptions until HomeLane's refund terms and real cancellations replace them. A project cancelled early can raise the margin's share of what is kept (a forfeited booking costs little) while the margin itself falls.</p>}
      <section className="block"><h3>Every project</h3>
        {data.rows.length ? (
          <table className="grid"><thead><tr><th>Project</th><th>Where it is</th><th className="num">Revenue</th><th className="num">Cost</th><th className="num">Margin</th><th className="num">Assumed cost</th><th>Worked out</th></tr></thead>
            <tbody>{data.rows.map((r) => (
              <tr key={r.id} className="click" onClick={() => { location.hash = `#/projects/${encodeURIComponent(r.id)}`; }}>
                <td><b>{r.name ?? r.id}</b><div className="muted small">{r.source}</div></td>
                <td>{r.cancelled ? <Chip tone="error">Cancelled: {STAGE_WORDS[r.stage]?.toLowerCase()}</Chip> : STAGE_WORDS[r.stage] ?? r.stage}</td>
                <td className="num">{inr(r.totals.revenue)}</td><td className="num">{inr(r.totals.cost)}</td><td className="num">{pc(r.totals.gm_pct)}</td>
                <td className="num">{pc(r.totals.assumed_cost_pct)}</td><td className="muted small">{when(r.at)}</td>
              </tr>
            ))}</tbody></table>
        ) : <Empty>None yet. Open a home in SpaceCraft with ?catalogue=v2 and its profit is worked out here as it is designed.</Empty>}
      </section>
      <section className="block"><h3>The cancellation model <span className="muted small">of the projects that reach each stage</span></h3>
        <table className="grid small"><thead><tr><th>Stage</th><th className="num">Cancelled here</th><th className="num">Paid by then</th><th className="num">Of it refunded</th><th className="num">Cost spent</th><th>Basis</th><th /></tr></thead>
          <tbody>{data.model.map((s) => <ModelRow key={s.stage} s={s} onDone={reload} />)}</tbody></table>
        <p className="muted small">{data.model[0]?.source}</p>
      </section>
    </>
  );
}
