// Analytics (PD, 7 Nov 2026): only what V2 really holds, nothing simulated (no made-up sales or usage). The catalogue
// and where it comes from; the dump's modules in V2 and held, each by its rule; prices, and against HomeLane's own costs
// for a role that sees them; the faults V2's standards find; check-ins; agents' runs and spend; the store's prices between
// reads; what changed between two dumps. Each says where its numbers come from, and says so when there is nothing yet.
import { get } from '../api';
import { Chip, Empty, ErrorLine, inr, num, PageHead, Stat, useData, useMe, when } from '../ui';

type T = { key: string; n: number };
interface Data {
  version: string; at: string; listed_at: string;
  catalogue: {
    live: number; withdrawn: number;
    nucleus: { live: number; open: number; closed: number; priced: number }; store: { live: number; open: number; closed: number; priced: number }; v2: { live: number; open: number; closed: number; priced: number };
    rooms: { room: string; items: number; nucleus: number; store: number; closed: number }[]; closed_by: T[];
    dump: { stage: string; modules: number; by_state: T[]; by_rule: T[]; held: { nucleus: string; name: string; rule: string; detail: string }[]; held_count: number } | null;
  };
  prices: {
    priced: number; unpriced: number; by_room: { room: string; items: number; median: number | null }[]; by_basis: T[];
    margins: { floor: number; by_basis: { basis: string; items: number; median: number | null; under_floor: number }[]; bands: { band: string; items: number }[]; by_room: { room: string; items: number; median: number | null; under_floor: number }[];
      lowest: { sku_id: string; code: string; name: string; basis: string | null; price: number | null; cost: number | null; margin_pct: number | null }[] } | null;
  };
  faults: { sweep: number; at: string; version: string; items: number; counts: Record<string, number>; by_rule: T[]; sample: { code: string; detail: string }[] } | null;
  checkins: { new_modules: number; waiting: number; checked_in: number; sent_back: number; live: number; median_hours: number | null; by_maker: T[]; sent_back_why: { code: string; by: string; why: string }[] };
  agents: { by_agent: { agent: string; runs: number; done: number; failed: number; stopped: number; cost: number; last: string }[]; key: { total: number; today: number; calls: number }; caps: Record<string, number> } | null;
  store_prices: { last_read: string | null; rows: number; reads: { day: string; n: number }[]; moved: number; up: number; down: number; biggest: { code: string; name: string | null; was: number; now: number; at: string }[] };
  dumps: { stages: string[]; watch: { from: string; to: string; changes: number; by_kind: T[]; proposes: T[] } | null };
}

const words = (s: string) => s.replace(/[-_.]+/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase());
const pc = (x: number | null) => (x == null ? 'none' : `${x}%`);
/** where a price comes from, in words */
const BASIS: Record<string, string> = { nucleus: "Nucleus's price", store: "The store's price", made: "V2's own costing", inputs: 'Its own cost inputs', bought: 'Its buying price', recipe: 'A recipe', parts: 'Its parts', none: 'None' };
const KIND: Record<string, string> = { no_price: 'no price', under_floor: 'under the floor', rule_broken: 'a rule broken', cost_assumed: 'cost assumed', no_erp: 'no SAP mapping' };

function Tally({ rows, head, label = (k: string) => k }: { rows: T[]; head: [string, string]; label?: (k: string) => string }) {
  return rows.length ? (
    <table className="grid small"><thead><tr><th>{head[0]}</th><th className="num">{head[1]}</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.key}><td>{label(r.key)}</td><td className="num">{num(r.n, 0)}</td></tr>)}</tbody></table>
  ) : <Empty>None.</Empty>;
}

export default function Analytics() {
  const { data: d, error, reload, loading } = useData(() => get<Data>('/analytics'), []);
  const { can } = useMe();
  const again = async () => { await get('/analytics', { fresh: '1' }); reload(); };
  return (
    <>
      <PageHead title="Analytics" line="Only what V2 holds: the catalogue and where it comes from, the dump's modules and why some are held, prices and margins, faults, check-ins, agents, the store's prices and the dumps. Nothing simulated." />
      <ErrorLine error={error} />
      {!d ? <Empty>Working it out over every live item</Empty> : (
        <>
          <div className="row gap wrap small muted an-head">Worked out {when(d.at)} on {d.version}, from the prices worked out {when(d.listed_at)}. <button className="ghost sm" disabled={loading} onClick={() => void again()}>Work it out again</button></div>

          <section className="block" data-testid="an-catalogue">
            <h3>The catalogue</h3>
            <div className="stats">
              <Stat label="Live items" value={num(d.catalogue.live, 0)} sub={`${num(d.catalogue.live - d.catalogue.nucleus.closed - d.catalogue.store.closed - d.catalogue.v2.closed, 0)} open to new designs`} />
              <Stat label="Nucleus modules" value={num(d.catalogue.nucleus.live, 0)} sub={`${num(d.catalogue.nucleus.closed, 0)} closed, ${num(d.catalogue.nucleus.priced, 0)} priced`} />
              <Stat label="HomeLane Store items" value={num(d.catalogue.store.live, 0)} sub={`${num(d.catalogue.store.priced, 0)} at the store's price`} />
              {d.catalogue.v2.live > 0 && <Stat label="V2's own" value={num(d.catalogue.v2.live, 0)} sub="neither the dump's nor the store's" tone="warn" />}
              <Stat label="Withdrawn" value={num(d.catalogue.withdrawn, 0)} sub="in neither the dump nor the store" />
            </div>
            <div className="an-two">
              <table className="grid small"><thead><tr><th>Room</th><th className="num">Items</th><th className="num">Nucleus</th><th className="num">Store</th><th className="num">Closed</th></tr></thead>
                <tbody>{d.catalogue.rooms.map((r) => <tr key={r.room}><td>{words(r.room)}</td><td className="num">{num(r.items, 0)}</td><td className="num">{num(r.nucleus, 0)}</td><td className="num">{num(r.store, 0)}</td><td className="num">{r.closed || ''}</td></tr>)}</tbody></table>
              <div><h4>Closed to new designs, by rule</h4><Tally rows={d.catalogue.closed_by} head={['Rule', 'Items']} label={(k) => k} /></div>
            </div>
          </section>

          <section className="block" data-testid="an-dump">
            <h3>Nucleus's modules</h3>
            {!d.catalogue.dump ? <Empty>No dump is staged on this Mac.</Empty> : (
              <>
                <p className="small muted">From the dump {d.catalogue.dump.stage}: each module HomeLane has in Nucleus, in V2 or held, by the rule that decided it.</p>
                <div className="stats">
                  <Stat label="Modules in the dump" value={num(d.catalogue.dump.modules, 0)} />
                  {d.catalogue.dump.by_state.map((s) => <Stat key={s.key} label={s.key === 'new' ? 'New families in V2' : s.key === 'known' ? 'Already in V2' : s.key === 'held' ? 'Held' : s.key} value={num(s.n, 0)} tone={s.key === 'held' ? 'warn' : undefined} />)}
                </div>
                <div className="an-two">
                  <Tally rows={d.catalogue.dump.by_rule} head={['State and rule', 'Modules']} />
                  {d.catalogue.dump.held.length > 0 && <div><h4>Held ({d.catalogue.dump.held_count})</h4>
                    <table className="grid small"><tbody>{d.catalogue.dump.held.slice(0, 15).map((h) => <tr key={h.nucleus}><td className="nowrap">{h.name}<div className="muted mono">{h.rule}</div></td><td className="why">{h.detail}</td></tr>)}</tbody></table></div>}
                </div>
              </>
            )}
          </section>

          <section className="block" data-testid="an-prices">
            <h3>Prices</h3>
            <div className="stats">
              <Stat label="Priced" value={num(d.prices.priced, 0)} sub="open items, at their own setting" />
              <Stat label="Not priced" value={num(d.prices.unpriced, 0)} tone={d.prices.unpriced ? 'warn' : undefined} sub="open to new designs, no price" />
              {d.prices.by_basis.map((b) => <Stat key={b.key} label={BASIS[b.key] ?? b.key} value={num(b.n, 0)} sub="items priced by it" />)}
            </div>
            <div className="an-two">
              <table className="grid small"><thead><tr><th>Room</th><th className="num">Priced</th><th className="num">Median price</th></tr></thead>
                <tbody>{d.prices.by_room.map((r) => <tr key={r.room}><td>{words(r.room)}</td><td className="num">{num(r.items, 0)}</td><td className="num">{inr(r.median)}</td></tr>)}</tbody></table>
              {d.prices.margins ? (
                <div>
                  <h4>Against HomeLane's own costs <Chip tone="info">margins only</Chip></h4>
                  <table className="grid small"><thead><tr><th>Price from</th><th className="num">Items</th><th className="num">Median margin</th><th className="num">Under {d.prices.margins.floor}%</th></tr></thead>
                    <tbody>{d.prices.margins.by_basis.map((b) => <tr key={b.basis}><td>{BASIS[b.basis] ?? b.basis}</td><td className="num">{num(b.items, 0)}</td><td className="num">{pc(b.median)}</td><td className="num">{num(b.under_floor, 0)}</td></tr>)}</tbody></table>
                  <table className="grid small"><thead><tr><th>Margin</th><th className="num">Items</th></tr></thead>
                    <tbody>{d.prices.margins.bands.map((b) => <tr key={b.band}><td>{b.band}</td><td className="num">{num(b.items, 0)}</td></tr>)}</tbody></table>
                </div>
              ) : <p className="small muted">Margins are for roles that see costs.</p>}
            </div>
            {d.prices.margins && (
              <div className="an-two">
                <table className="grid small"><thead><tr><th>Room</th><th className="num">Median margin</th><th className="num">Under {d.prices.margins.floor}%</th></tr></thead>
                  <tbody>{d.prices.margins.by_room.map((r) => <tr key={r.room}><td>{words(r.room)}</td><td className="num">{pc(r.median)}</td><td className="num">{num(r.under_floor, 0)}</td></tr>)}</tbody></table>
                <div><h4>Lowest margins</h4>
                  <table className="grid small"><thead><tr><th>Item</th><th className="num">Price</th><th className="num">Costs us</th><th className="num">Margin</th></tr></thead>
                    <tbody>{d.prices.margins.lowest.map((r) => <tr key={r.sku_id}><td><a className="mono" href={`#/items/${encodeURIComponent(r.sku_id)}`}>{r.code}</a></td><td className="num">{inr(r.price)}</td><td className="num">{inr(r.cost)}</td><td className="num">{pc(r.margin_pct)}</td></tr>)}</tbody></table></div>
              </div>
            )}
          </section>

          <section className="block" data-testid="an-faults">
            <h3>Faults V2's standards find</h3>
            {!d.faults ? <Empty>The Checker hasn't swept this store yet: a sweep is started from Agents.</Empty> : (
              <>
                <p className="small muted">The Checker's sweep #{d.faults.sweep}, {when(d.faults.at)}, over {num(d.faults.items, 0)} live items on {d.faults.version}.</p>
                <div className="stats">{Object.entries(d.faults.counts).map(([k, n]) => <Stat key={k} label={KIND[k] ?? k} value={num(n, 0)} tone={n ? 'warn' : 'live'} />)}</div>
                <div className="an-two">
                  <Tally rows={d.faults.by_rule} head={['Rule broken', 'Items']} />
                  <table className="grid small"><tbody>{d.faults.sample.map((f, i) => <tr key={i}><td className="mono">{f.code}</td><td className="why">{f.detail}</td></tr>)}</tbody></table>
                </div>
              </>
            )}
          </section>

          <section className="block" data-testid="an-checkins">
            <h3>Check-ins</h3>
            <div className="stats">
              <Stat label="New modules made" value={num(d.checkins.new_modules, 0)} sub="by people and agents, outside the dump's change sets" />
              <Stat label="Waiting" value={num(d.checkins.waiting, 0)} tone={d.checkins.waiting ? 'warn' : undefined} sub={<a href="#/checkin">on Check-in</a>} />
              <Stat label="Checked in" value={num(d.checkins.checked_in, 0)} sub={d.checkins.median_hours == null ? 'none yet' : `median ${d.checkins.median_hours} h after it was made`} />
              <Stat label="Sent back" value={num(d.checkins.sent_back, 0)} />
              <Stat label="Live" value={num(d.checkins.live, 0)} />
            </div>
            <div className="an-two">
              <Tally rows={d.checkins.by_maker} head={['Made by', 'Modules']} />
              {d.checkins.sent_back_why.length > 0 && <table className="grid small"><thead><tr><th>Sent back</th><th>Why</th></tr></thead><tbody>{d.checkins.sent_back_why.map((x) => <tr key={x.code}><td className="mono">{x.code}</td><td className="why">{x.why}</td></tr>)}</tbody></table>}
            </div>
          </section>

          {d.agents && can('see.agents') && (
            <section className="block" data-testid="an-agents">
              <h3>Agents</h3>
              <div className="stats">
                <Stat label="V2's key has spent" value={`$${num(d.agents.key.total, 2)}`} sub={`${num(d.agents.key.calls, 0)} calls on any store, $${num(d.agents.key.today, 2)} today`} />
                {Object.entries(d.agents.caps).map(([k, v]) => <Stat key={k} label={`Cap: ${k.replace(/_/g, ' ')}`} value={`$${num(v, 2)}`} />)}
              </div>
              {!d.agents.by_agent.length ? <Empty>No agent has run on this store.</Empty> : (
                <table className="grid small"><thead><tr><th>Agent</th><th className="num">Runs</th><th className="num">Done</th><th className="num">Failed</th><th className="num">Stopped</th><th className="num">Spent</th><th>Last</th></tr></thead>
                  <tbody>{d.agents.by_agent.map((a) => <tr key={a.agent}><td>{a.agent}</td><td className="num">{a.runs}</td><td className="num">{a.done}</td><td className="num">{a.failed || ''}</td><td className="num">{a.stopped || ''}</td><td className="num">${num(a.cost, 2)}</td><td className="muted nowrap">{when(a.last)}</td></tr>)}</tbody></table>
              )}
            </section>
          )}

          <section className="block" data-testid="an-store">
            <h3>The HomeLane Store's prices</h3>
            <div className="stats">
              <Stat label="Last read" value={d.store_prices.last_read ?? 'never'} sub={`${num(d.store_prices.rows, 0)} prices read from homelanestore.com`} />
              <Stat label="Reads into V2" value={num(d.store_prices.reads.length, 0)} sub={d.store_prices.reads.map((r) => `${r.day}: ${r.n}`).join(', ') || 'none'} />
              <Stat label="Prices moved" value={num(d.store_prices.moved, 0)} sub={d.store_prices.moved ? `${d.store_prices.up} up, ${d.store_prices.down} down` : 'one read so far: moves show from the next'} />
            </div>
            {d.store_prices.biggest.length > 0 && (
              <table className="grid small"><thead><tr><th>Item</th><th className="num">Was</th><th className="num">Now</th><th>Read</th></tr></thead>
                <tbody>{d.store_prices.biggest.map((m) => <tr key={m.code}><td><span className="mono">{m.code}</span> {m.name}</td><td className="num">{inr(m.was)}</td><td className="num">{inr(m.now)}</td><td className="muted">{when(m.at)}</td></tr>)}</tbody></table>
            )}
          </section>

          <section className="block" data-testid="an-dumps">
            <h3>Between dumps</h3>
            {!d.dumps.watch ? (
              <p className="small">{d.dumps.stages.length ? `${d.dumps.stages.length === 1 ? 'One dump so far' : `${d.dumps.stages.length} dumps`} (${d.dumps.stages.join(', ')}): the watch shows what changed from the next one staged.` : 'No dump is staged on this Mac.'}</p>
            ) : (
              <>
                <p className="small muted">{d.dumps.watch.from} to {d.dumps.watch.to}: {num(d.dumps.watch.changes, 0)} changes.</p>
                <div className="an-two"><Tally rows={d.dumps.watch.by_kind} head={['What changed', 'Count']} /><Tally rows={d.dumps.watch.proposes} head={['Which stage takes it', 'Count']} /></div>
              </>
            )}
          </section>
        </>
      )}
    </>
  );
}
