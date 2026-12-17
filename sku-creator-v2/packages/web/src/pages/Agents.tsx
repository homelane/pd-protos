// Agents: who they are, what they have spent against the caps people set, a run started on a drawing or a sheet, and
// every run with each of its steps: the model's turns (tokens, cost, what it said) and its tool calls (what it asked,
// what it got). What a run drafts waits on Items for a person, graded by the Checker.
import { useState } from 'react';
import { get, post, type Proposal } from '../api';
import { Can, Chip, Empty, ErrorLine, Field, Loading, num, PageHead, Panel, Stat, useAct, useData, when } from '../ui';
import { ProposalCard } from './Items';

interface Run { id: number; agent: string; model: string; trigger: string; input: { source?: { path?: string; pages?: string; text?: string; read?: { file?: string; pages?: number[] } }; ask?: string }; state: string; started_at: string; ended_at: string | null; turns: number; tokens_in: number; tokens_out: number; cache_read: number; cache_write: number; cost_usd: number; result: { proposal?: number | null; summary?: string; look_at?: string[] } | null; error: string | null }
interface Step { id: number; n: number; at: string; kind: 'model' | 'tool'; name: string | null; input: unknown; output: unknown; ms: number; cost_usd: number }
interface Info { key: boolean; key_file: string; sources: string[]; spend: { total: number; today: number; runs: number; caps: { run_usd: number; day_usd: number; total_usd: number } }; agents: { name: string; model: string; effort: string; max_turns: number }[] }
const usd = (n: number) => `$${n.toFixed(n < 1 ? 3 : 2)}`;
const tone = (s: string) => (s === 'done' ? 'live' : s === 'running' ? 'new' : s === 'failed' ? 'error' : 'warn') as 'live' | 'new' | 'error' | 'warn';
const secs = (r: Run) => (r.ended_at ? ((new Date(r.ended_at).getTime() - new Date(r.started_at).getTime()) / 1000).toFixed(0) + ' s' : 'running');

function RunPanel({ id, onClose }: { id: number; onClose: () => void }) {
  const { data, error } = useData(() => get<{ run: Run; steps: Step[]; proposals: Proposal[] }>(`/agents/runs/${id}`), [id]);
  const [open, setOpen] = useState<number | null>(null);
  if (!data) return <Panel title={`Run #${id}`} onClose={onClose}><ErrorLine error={error} />{!error && <Loading />}</Panel>;
  const r = data.run;
  return (
    <Panel wide title={<>Run #{r.id}: the {r.agent}</>} sub={<><Chip tone={tone(r.state)}>{r.state}</Chip> <span className="muted">{r.model}, {when(r.started_at)}, {secs(r)}</span></>} onClose={onClose}>
      <div className="stats">
        <Stat label="Cost" value={usd(r.cost_usd)} sub={`${r.turns} turns`} />
        <Stat label="Tokens in" value={num(r.tokens_in + r.cache_read + r.cache_write, 0)} sub={`${num(r.cache_read, 0)} read from the cache`} />
        <Stat label="Tokens out" value={num(r.tokens_out, 0)} />
        <Stat label="Source" value={r.input.source?.read?.file ?? (r.input.source?.text ? 'text' : '')} sub={r.input.source?.read?.pages ? `pages ${r.input.source.read.pages.join(', ')}` : undefined} />
      </div>
      <p><b>Asked:</b> {r.input.ask}</p>
      {r.error && <div className="errorline">{r.error}</div>}
      {r.result?.summary && <section className="block"><h3>What it says</h3><p>{r.result.summary}</p>{!!r.result.look_at?.length && <ul>{r.result.look_at.map((x, i) => <li key={i}>{x}</li>)}</ul>}</section>}
      {data.proposals.length > 0 && <section className="block"><h3>What it drafted</h3>{data.proposals.map((p) => <ProposalCard key={p.id} p={p} />)}</section>}
      <section className="block">
        <h3>Each step</h3>
        <div className="tablewrap">
          <table className="grid small" data-testid="steps">
            <thead><tr><th>#</th><th>What</th><th>Time</th><th className="num">Cost</th><th>Detail</th></tr></thead>
            <tbody>
              {data.steps.map((s) => (
                <tr key={s.id} className="click" onClick={() => setOpen(open === s.id ? null : s.id)}>
                  <td className="num muted">{s.n}</td>
                  <td>{s.kind === 'model' ? <Chip tone="info">Claude</Chip> : <Chip>{s.name}</Chip>}</td>
                  <td className="nowrap">{(s.ms / 1000).toFixed(1)} s</td>
                  <td className="num">{s.cost_usd ? usd(s.cost_usd) : ''}</td>
                  <td className="why">{open === s.id ? <pre className="mono small">{JSON.stringify({ input: s.input, output: s.output }, null, 1)}</pre>
                    : s.kind === 'model' ? String((s.output as { said?: string })?.said ?? '').slice(0, 160) || (s.output as { tools?: string[] })?.tools?.join(', ') : JSON.stringify(s.input ?? '').slice(0, 140)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </Panel>
  );
}

interface Sweep { id: number; at: string; version_id: string; ms: number; items: number; counts: Record<string, number> }
const KINDS: Record<string, string> = { no_price: 'No price or a rate missing', under_floor: 'Under the margin floor', rule_broken: 'Breaks a must-have', cost_assumed: 'Cost assumed from its MRP', no_erp: 'No approved ERP mapping' };

/** The Checker's sweep: the whole catalogue priced on Latest, and what needs a person. Code, no model. */
function SweepBlock() {
  const { data } = useData(() => get<Sweep[]>('/checker/sweeps'), []);
  const [open, setOpen] = useState<number | null>(null);
  const found = useData(() => (open ? get<{ kind: string; code: string; sku_id: string; detail: string }[]>(`/checker/sweeps/${open}`) : Promise.resolve(null)), [open]);
  const { act, busy } = useAct();
  const last = data?.[0];
  return (
    <section className="block">
      <h3>The Checker's sweep <span className="muted small">code, no model: every live item priced on Latest</span></h3>
      <div className="row gap wrap">
        <Can cap="checks.run"><button className="secondary" disabled={busy} onClick={() => act(() => post<{ items: number; new: number; ms: number }>('/checker/sweep', {}), (r) => `Swept ${r.items} items in ${(r.ms / 1000).toFixed(1)} s: ${r.new} new findings`)} data-testid="sweep">Sweep now</button></Can>
        {last && <span className="muted small">last on {when(last.at)}, {last.items} items, {(last.ms / 1000).toFixed(1)} s, on {last.version_id}</span>}
      </div>
      {last && (
        <div className="stats">
          {Object.keys(KINDS).map((k) => <button key={k} className="stat linkish" onClick={() => setOpen(open === last.id ? null : last.id)}><div className="stat-label">{KINDS[k]}</div><div className="stat-value">{num(last.counts[k] ?? 0, 0)}</div></button>)}
        </div>
      )}
      {found.data && (
        <div className="tablewrap"><table className="grid small"><thead><tr><th>What</th><th>Item</th><th>Detail</th></tr></thead>
          <tbody>{found.data.filter((f) => f.kind !== 'no_erp').slice(0, 200).map((f, i) => <tr key={i}><td>{KINDS[f.kind]}</td><td className="mono"><a href={`#/items/${encodeURIComponent(f.sku_id)}`}>{f.code}</a></td><td className="why">{f.detail}</td></tr>)}</tbody></table></div>
      )}
    </section>
  );
}

export default function Agents({ run }: { run?: string }) {
  const info = useData(() => get<Info>('/agents'), []);
  const runs = useData(() => get<Run[]>('/agents/runs'), []);
  const { act, busy } = useAct();
  const [agent, setAgent] = useState('engineer');
  const [path, setPath] = useState('');
  const [pages, setPages] = useState('');
  const [ask, setAsk] = useState('');
  const [sku, setSku] = useState('');
  const i = info.data;
  const go = (id: number | null) => { location.hash = `#/agents${id ? `/${id}` : ''}`; };
  return (
    <>
      <PageHead title="Agents" line="The Engineer drafts a made-to-measure module from a drawing; the Librarian a fixed item from a product sheet; the Buyer puts a rate card's costs into New; the ERP mapper fills an item's SAP fields. Each gives evidence for every value; the Checker checks and grades what they make; a person approves. Agents never approve, publish or undo." />
      <ErrorLine error={info.error} />
      {i && (
        <div className="stats">
          <Stat label="Claude key" value={i.key ? 'Ready' : 'Not yet'} tone={i.key ? 'live' : 'warn'} sub={i.key ? "V2's own" : `put ANTHROPIC_API_KEY=... in ${i.key_file}`} />
          <Stat label="Spent in all" value={usd(i.spend.total)} sub={`of the ${usd(i.spend.caps.total_usd)} cap`} tone={i.spend.total > i.spend.caps.total_usd * 0.8 ? 'warn' : undefined} />
          <Stat label="Today" value={usd(i.spend.today)} sub={`of ${usd(i.spend.caps.day_usd)} a day; ${usd(i.spend.caps.run_usd)} a run`} />
          <Stat label="Runs" value={num(i.spend.runs, 0)} sub={i.agents.map((a) => `${a.name}: ${a.model}, ${a.effort}`).join('; ')} />
        </div>
      )}
      <Can cap="agents.run"><section className="block actions-block">
        <h3>Run an agent</h3>
        <form className="row gap wrap" onSubmit={(e) => { e.preventDefault(); act(() => post<{ run: number }>('/agents/run', agent === 'erp' ? { agent, sku_id: sku, ...(ask ? { ask } : {}) } : { agent, source: { path, ...(pages ? { pages } : {}) }, ask }), (r) => `Run #${r.run} started`).then((r) => r && go(r.run)); }}>
          <Field label="Agent"><select value={agent} onChange={(e) => setAgent(e.target.value)} data-testid="agent">{(i?.agents ?? []).map((a) => <option key={a.name} value={a.name}>{a.name}</option>)}</select></Field>
          {agent === 'erp' ? <Field label="Item" hint="its sku_id (an item's panel shows it)"><input value={sku} onChange={(e) => setSku(e.target.value)} style={{ minWidth: 320 }} /></Field> : (<>
          <Field label="Source file" hint={i ? `under ${i.sources.join(' or ')}` : undefined}><input value={path} onChange={(e) => setPath(e.target.value)} placeholder={agent === 'buyer' ? 'the rate card: PDF, CSV or text' : 'the PDF, photo or text file'} style={{ minWidth: 380 }} data-testid="agent-path" /></Field>
          <Field label="Pages"><input value={pages} onChange={(e) => setPages(e.target.value)} placeholder="like 5-6,9" style={{ width: 110 }} /></Field></>)}
          <Field label="What to draft"><input value={ask} onChange={(e) => setAsk(e.target.value)} placeholder="the module or piece, as the source names it" style={{ minWidth: 320 }} data-testid="agent-ask" /></Field>
          <button type="submit" className="primary" disabled={busy || !i?.key || (agent === 'erp' ? !sku.trim() : !path.trim() || !ask.trim())} data-testid="agent-run">Run</button>
        </form>
      </section></Can>
      <SweepBlock />
      <ErrorLine error={runs.error} />
      {runs.data && !runs.data.length && <Empty>No runs yet.</Empty>}
      {!!runs.data?.length && (
        <div className="tablewrap">
          <table className="grid" data-testid="runs">
            <thead><tr><th>#</th><th>Agent</th><th>State</th><th>Asked</th><th>Started</th><th>Took</th><th className="num">Turns</th><th className="num">Cost</th><th>Drafted</th></tr></thead>
            <tbody>
              {runs.data.map((r) => (
                <tr key={r.id} className="click" onClick={() => go(r.id)} data-run={r.id}>
                  <td className="num muted">{r.id}</td><td>{r.agent}</td><td><Chip tone={tone(r.state)}>{r.state}</Chip></td>
                  <td className="why">{r.input.ask}<div className="muted small">{r.input.source?.read?.file}{r.input.source?.read?.pages ? `, pages ${r.input.source.read.pages.join(', ')}` : ''}</div></td>
                  <td className="nowrap">{when(r.started_at)}</td><td>{secs(r)}</td><td className="num">{r.turns}</td><td className="num">{usd(r.cost_usd)}</td>
                  <td>{r.result?.proposal ? `#${r.result.proposal}` : r.error ? <span className="muted small">{r.error.slice(0, 60)}</span> : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {run && <RunPanel id={Number(run)} onClose={() => go(null)} key={run} />}
    </>
  );
}
