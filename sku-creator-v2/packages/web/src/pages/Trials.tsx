// Design trials (PD, 9 Nov 2026: "Can this 3D drawing be done by a Haiku or a Sonnet model as well, with an equal degree
// of precision? ... In the sofa category, I would want to see all the fabric options created by Sonnet and Haiku"). Each
// sofa side by side as V1's live design draws it and as Opus, Sonnet and Haiku drew it from the same brief, turned in 3D
// in one fabric picked for all of them; then every fabric of its range for each, front on. What each run cost and how
// close each came to the size asked.
import { lazy, Suspense, useMemo, useState } from 'react';
import { get } from '../api';
import { Chip, Empty, ErrorLine, Loading, PageHead, Stat, useData } from '../ui';

const Viewer = lazy(() => import('../viewer').then((m) => ({ default: m.Viewer })));
const Thumbs3D = lazy(() => import('./Thumbs3D'));
interface Round { round: number; ok: boolean; error: string | null; parts: number; bounds: Size | null; cost: number; out_tokens: number }
interface Size { w: number; h: number; d: number }
interface Res { by: string; label: string; ok: boolean; error: string | null; cost: number; parts: number; bounds: Size | null; rounds: Round[] }
interface Fabric { id: string; name: string; collection: string; hex: string; kind: string }
interface Design { id: string; name: string; design: string; range: string; config: string; asked: Size; fabrics: Fabric[]; results: Res[] }
interface Run { run: string; at: string; rounds: number; designs: Design[] }
const CONFIG: Record<string, string> = { '1s': '1 seater', '2s': '2 seater', '3s': '3 seater' };
/** how far its size is from the size asked: the largest of the three, in per cent */
const off = (b: Size | null, a: Size) => (b ? Math.max(Math.abs(b.w - a.w) / a.w, Math.abs(b.d - a.d) / a.d, Math.abs(b.h - a.h) / a.h) * 100 : null);
const mm = (s: Size | null) => (s ? `${Math.round(s.w)} x ${Math.round(s.d)} x ${Math.round(s.h)}` : '');

export default function Trials() {
  const { data, error } = useData(() => get<{ runs: Run[] }>('/trials'), []);
  const [runAt, setRunAt] = useState(0);
  const [di, setDi] = useState(0);
  const [fab, setFab] = useState<Record<string, string>>({});
  // whose sofa to see in every fabric in 3D: Haiku's to start with (PD: "Let me also see Haiku's work")
  const [whose, setWhose] = useState('haiku');
  const run = data?.runs[runAt];
  const d = run?.designs[di];
  const fabric = d ? fab[d.id] ?? d.fabrics[0]?.id : undefined;
  // across the run: each model's sofas, cost and how close it came to the size asked
  const totals = useMemo(() => {
    if (!run) return [];
    const by = new Map<string, { label: string; ok: number; n: number; cost: number; offs: number[]; rounds: number }>();
    for (const x of run.designs) for (const r of x.results) {
      const t = by.get(r.by) ?? { label: r.label, ok: 0, n: 0, cost: 0, offs: [], rounds: 0 };
      t.n++; t.cost += r.cost; t.rounds += r.rounds.length; if (r.ok) t.ok++;
      const o = off(r.bounds, x.asked); if (o != null) t.offs.push(o);
      by.set(r.by, t);
    }
    return [...by.entries()];
  }, [run]);
  if (!data) return <><PageHead title="Design trials" /><ErrorLine error={error} />{!error && <Loading />}</>;
  if (!run) return <><PageHead title="Design trials" /><Empty>No trial yet: <span className="mono">npm run designs:trial</span> makes one.</Empty></>;
  const src = (by: string, what: 'model.glb' | 'front.svg', f?: string) => `/api/trials/${encodeURIComponent(run.run)}/${encodeURIComponent(d!.id)}/${encodeURIComponent(by)}/${what}${f ? `?fabric=${encodeURIComponent(f)}` : ''}`;
  return (
    <>
      <PageHead title="Design trials" line="The same sofa drawn by V1's live design and by Opus, Sonnet and Haiku from one brief, in every fabric it is sold in." />
      <div className="filters">
        {data.runs.length > 1 && <select value={runAt} onChange={(e) => { setRunAt(Number(e.target.value)); setDi(0); }}>{data.runs.map((r, i) => <option key={r.run} value={i}>{r.run}</option>)}</select>}
        <span className="seg">{run.designs.map((x, i) => <button key={x.id} className={`tab ${i === di ? 'on' : ''}`} onClick={() => setDi(i)} data-testid={`trial-${x.id}`}>{x.name}</button>)}</span>
        <span className="small muted">{run.rounds} fix round{run.rounds === 1 ? '' : 's'} after the first draft, run {new Date(run.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</span>
      </div>
      <div className="stats">
        {totals.map(([by, t]) => (
          <Stat key={by} label={t.label} value={`${t.ok} of ${t.n}`} icon={by === 'v1' ? 'checkin' : 'sparkle'} accent={by === 'v1' ? '#17804F' : by === 'opus' ? '#284180' : by === 'sonnet' ? '#3777B6' : '#F18E48'}
            sub={`${by === 'v1' ? 'live, refined over sessions' : `$${t.cost.toFixed(2)}`}${t.offs.length ? ` · size within ${Math.max(...t.offs).toFixed(1)}%` : ''}`} />
        ))}
      </div>
      {d && (
        <section className="trial">
          <div className="trial-head">
            <div><h2>{d.name} <span className="muted small">{CONFIG[d.config] ?? d.config}, {d.design}'s design</span></h2>
              <div className="small muted">Asked {mm(d.asked)} mm · {d.fabrics.length} fabrics ({[...new Set(d.fabrics.map((f) => f.collection))].join(', ')})</div></div>
          </div>
          <div className="trial-fabrics" role="listbox" aria-label="Fabric">
            {d.fabrics.map((f) => (
              <button key={f.id} className={`trial-swatch ${f.id === fabric ? 'on' : ''}`} onClick={() => setFab({ ...fab, [d.id]: f.id })} title={`${f.name} (${f.collection}, ${f.kind})`} role="option" aria-selected={f.id === fabric}>
                <span style={{ background: f.hex }} /><small>{f.name}</small>
              </button>
            ))}
          </div>
          <div className="trial-grid">
            {d.results.map((r) => {
              const o = off(r.bounds, d.asked);
              return (
                <div key={r.by} className={`trial-card ${r.ok ? '' : 'failed'}`} data-by={r.by}>
                  <div className="trial-card-head">
                    <b>{r.label}</b>
                    {r.by !== 'v1' && <span className="small muted">${r.cost.toFixed(3)}</span>}
                    {r.ok ? <Chip tone={o != null && o <= 3 ? 'live' : 'warn'}>{o == null ? '' : `size ${o.toFixed(1)}% off`}</Chip> : <Chip tone="error">no sofa</Chip>}
                  </div>
                  {r.ok
                    ? <div className="trial-stage"><Suspense fallback={<Loading what="Loading the model" />}><Viewer src={src(r.by, 'model.glb', fabric)} height={300} key={`${r.by}|${fabric}`} /></Suspense></div>
                    : <div className="trial-stage trial-none"><p className="small">{r.error}</p></div>}
                  <div className="small muted trial-meta">
                    {r.ok && <span>{r.parts} parts · {mm(r.bounds)} mm</span>}
                    {r.rounds.map((x) => <span key={x.round}>{x.round === 0 ? 'Draft' : `Fix ${x.round}`}: {x.ok ? `${x.parts} parts` : 'did not run'}{x.out_tokens ? `, ${x.out_tokens.toLocaleString('en-IN')} tokens out` : ''}</span>)}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="row gap wrap trial-h3">
            <h3>Every fabric in 3D</h3>
            <span className="seg">{d.results.filter((r) => r.ok).map((r) => <button key={r.by} className={`tab ${whose === r.by ? 'on' : ''}`} onClick={() => setWhose(r.by)} data-testid={`whose-${r.by}`}>{r.label}</button>)}</span>
            <span className="small muted">{d.fabrics.length} fabrics, each kept with the sofa so it can be shown again</span>
          </div>
          {d.results.some((r) => r.by === whose && r.ok)
            ? <Suspense fallback={<Loading what="Drawing every fabric" />}><Thumbs3D key={`${d.id}|${whose}`} shots={d.fabrics.map((f) => ({ key: f.id, src: src(whose, 'model.glb', f.id), label: f.name, sub: `${f.collection}, ${f.kind}` }))} /></Suspense>
            : <Empty>No sofa from this model.</Empty>}
          <h3 className="trial-h3">Every fabric, front on</h3>
          <div className="tablewrap">
            <table className="grid trial-sheet">
              <thead><tr><th>Fabric</th>{d.results.map((r) => <th key={r.by}>{r.label}</th>)}</tr></thead>
              <tbody>{d.fabrics.map((f) => (
                <tr key={f.id} className={f.id === fabric ? 'on' : ''}>
                  <td><button className="trial-fab" onClick={() => setFab({ ...fab, [d.id]: f.id })}><span style={{ background: f.hex }} /><b>{f.name}</b><small>{f.collection}, {f.kind}</small></button></td>
                  {d.results.map((r) => <td key={r.by}>{r.ok ? <img src={src(r.by, 'front.svg', f.id)} alt={`${r.label}, ${f.name}`} loading="lazy" /> : ''}</td>)}
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
