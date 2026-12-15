import { useEffect, useMemo, useRef, useState } from 'react';
import { fmtDay, fmtShort, daysBetween, addDaysIso, plural, SOURCE_LABEL } from '../lib.js';

const LABEL_W = 260;
const ROW_H = 28;
const BAR_H = 12;
const HEAD_H = 40;
const COLORS = { driving: '#284180', other: '#3777B6', done: '#B9B9B9', late: '#E71C24' };

export default function Gantt({ plan, moveIn }) {
  const wrap = useRef(null);
  const [width, setWidth] = useState(1100);
  const [tip, setTip] = useState(null);
  const [asTable, setAsTable] = useState(false);

  useEffect(() => {
    if (!wrap.current) return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  const tasks = plan.tasks;
  const { start, end } = useMemo(() => {
    const dates = tasks.flatMap((t) => [t.barStart, t.earliest, t.latest]).concat([plan.today, moveIn].filter(Boolean));
    const lo = dates.reduce((a, b) => (b < a ? b : a));
    const hi = dates.reduce((a, b) => (b > a ? b : a));
    return { start: addDaysIso(lo, -3), end: addDaysIso(hi, 5) };
  }, [tasks, plan.today, moveIn]);

  const span = daysBetween(start, end);
  const trackW = Math.max(720, width - LABEL_W);
  const ppd = trackW / span;
  const x = (iso) => daysBetween(start, iso) * ppd;

  const lanes = plan.phases.map((p) => ({ ...p, tasks: tasks.filter((t) => t.phase === p.id) })).filter((l) => l.tasks.length);
  const rows = lanes.flatMap((l) => [{ lane: l }, ...l.tasks.map((t) => ({ task: t }))]);
  const height = rows.length * ROW_H;

  const months = [];
  const weeks = [];
  for (let i = 0; i <= span; i++) {
    const iso = addDaysIso(start, i);
    const dt = new Date(`${iso}T00:00:00Z`);
    if (dt.getUTCDate() === 1 || i === 0) months.push(iso);
    if (dt.getUTCDay() === 1) weeks.push(iso);
  }

  // Label the partial first month only if the next month's label won't collide with it.
  if (months.length > 1 && daysBetween(months[0], months[1]) * ppd < 70) months.shift();

  const r2p = tasks.find((t) => t.id === 'r2p');
  const done = tasks.find((t) => t.id === (plan.window.endsAt || 'install_complete'));
  const colorOf = (t) => (t.done ? COLORS.done : t.driving ? COLORS.driving : COLORS.other);
  const late = (t) => !t.done && t.earliest > t.latest;

  const showTip = (t, e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = e.clientX ?? r.right;
    const py = e.clientY ?? r.bottom;
    setTip({ t, x: Math.min(px + 14, window.innerWidth - 340), y: Math.min(py + 14, window.innerHeight - 200) });
  };

  return (
    <div ref={wrap}>
      <div className="row between wrap" style={{ marginBottom: 12 }}>
        <div className="gantt-legend" aria-label="Legend">
          <span className="key"><span className="sw" style={{ background: COLORS.driving }} />Sets the move-in date</span>
          <span className="key"><span className="sw" style={{ background: COLORS.other }} />Other work</span>
          <span className="key"><span className="sw" style={{ background: COLORS.done }} />Done</span>
          <span className="key"><span className="sw" style={{ background: `repeating-linear-gradient(135deg, ${COLORS.other} 0 3px, #fff 3px 5px)` }} />Estimate</span>
          <span className="key"><span style={{ width: 2, height: 14, background: '#646363', display: 'inline-block' }} />Latest by</span>
          <span className="key"><span style={{ width: 2, height: 14, background: COLORS.late, display: 'inline-block' }} />Past its latest date</span>
          {plan.window.applied && <span className="key"><span className="sw" style={{ background: '#EAF4FB', border: '1px solid #CFE3F3' }} />Programme window</span>}
        </div>
        <div className="seg" role="group" aria-label="Display">
          <button type="button" aria-pressed={!asTable} onClick={() => setAsTable(false)}>Chart</button>
          <button type="button" aria-pressed={asTable} onClick={() => setAsTable(true)}>Table</button>
        </div>
      </div>

      {asTable ? <TaskTable tasks={tasks} phases={plan.phases} /> : (
        <div className="gantt-wrap">
          <div className="gantt" style={{ width: LABEL_W + trackW }} onPointerLeave={() => setTip(null)}>
            {/* time axis */}
            <div style={{ position: 'relative', height: HEAD_H, marginLeft: LABEL_W, borderBottom: '1px solid #E5E5E5' }}>
              {months.map((m) => (
                <div key={m} style={{ position: 'absolute', left: x(m), top: 4, fontSize: 12, fontWeight: 700, color: '#284180', whiteSpace: 'nowrap' }}>
                  {new Date(`${m}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric', timeZone: 'UTC' })}
                </div>
              ))}
              {weeks.map((w) => (
                <div key={w} style={{ position: 'absolute', left: x(w), bottom: 4, fontSize: 11, color: '#646363' }}>{new Date(`${w}T00:00:00Z`).getUTCDate()}</div>
              ))}
            </div>

            <div style={{ position: 'relative' }}>
              {/* recessive grid, window band, today and target lines */}
              <div aria-hidden="true" style={{ position: 'absolute', left: LABEL_W, top: 0, width: trackW, height, pointerEvents: 'none' }}>
                {weeks.map((w) => <div key={w} style={{ position: 'absolute', left: x(w), top: 0, bottom: 0, width: 1, background: '#F1F1F1' }} />)}
                {plan.window.applied && r2p && done && (
                  <div style={{ position: 'absolute', left: x(r2p.earliest) + ppd, width: Math.max(0, x(done.earliest) - x(r2p.earliest)), top: 0, bottom: 0, background: '#EAF4FB' }}>
                    <div style={{ position: 'absolute', top: 4, left: 6, fontSize: 11, fontWeight: 700, color: '#284180', whiteSpace: 'nowrap' }}>
                      {plan.window.exception ? 'Estimated programme' : 'Programme'}: {plan.window.days} days
                    </div>
                  </div>
                )}
                <Line at={x(plan.today)} color="#646363" label={`Today, ${fmtShort(plan.today)}`} dashed flip={x(plan.today) > trackW - 150} />
                {moveIn && <Line at={x(moveIn) + ppd / 2} color="#284180" label={`Move-in target, ${fmtShort(moveIn)}`} dashed strong flip={x(moveIn) > trackW - 170} />}
              </div>

              {rows.map((r, i) => r.lane ? (
                <div key={`lane-${r.lane.id}`} style={{ height: ROW_H, display: 'flex', alignItems: 'flex-end' }}>
                  <div className="lane-title" style={{ width: LABEL_W, padding: '0 12px 4px 0' }}>{r.lane.label}</div>
                </div>
              ) : (
                <div key={r.task.id} style={{ height: ROW_H, display: 'flex', alignItems: 'center', position: 'relative' }}>
                  <div style={{ width: LABEL_W, paddingRight: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: r.task.done ? '#646363' : '#000', fontWeight: r.task.driving && !r.task.done ? 700 : 400 }} title={r.task.label}>
                    {r.task.short || r.task.label}
                  </div>
                  <div style={{ position: 'relative', width: trackW, height: ROW_H }}>
                    <Bar t={r.task} x={x} ppd={ppd} color={colorOf(r.task)} late={late(r.task)} onTip={showTip} onLeave={() => setTip(null)} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tip && <Tip {...tip} />}
    </div>
  );
}

function Line({ at, color, label, dashed, strong, flip }) {
  return (
    <div style={{ position: 'absolute', left: at, top: -HEAD_H + 22, bottom: 0, width: 0, borderLeft: `${strong ? 2 : 1}px ${dashed ? 'dashed' : 'solid'} ${color}` }}>
      <div style={{ position: 'absolute', top: -2, ...(flip ? { right: 4 } : { left: 4 }), fontSize: 11, fontWeight: 700, color, whiteSpace: 'nowrap', background: 'rgba(255,255,255,0.9)', padding: '0 3px', borderRadius: 3 }}>{label}</div>
    </div>
  );
}

function Bar({ t, x, ppd, color, late, onTip, onLeave }) {
  const top = (ROW_H - BAR_H) / 2;
  const handlers = { onPointerMove: (e) => onTip(t, e), onPointerLeave: onLeave, onFocus: (e) => onTip(t, e), onBlur: onLeave };
  const latestX = x(t.latest) + ppd;
  const aria = `${t.label}: ${t.done ? `done ${fmtDay(t.actual)}` : `expected ${fmtDay(t.earliest)}, latest ${fmtDay(t.latest)}`}`;
  if (t.milestone || !t.work) {
    const cx = x(t.earliest) + ppd / 2;
    return (
      <>
        {!t.done && <div aria-hidden="true" style={{ position: 'absolute', left: latestX - 1, top: 5, width: 2, height: ROW_H - 10, background: late ? '#E71C24' : '#646363', borderRadius: 1 }} />}
        <button type="button" aria-label={aria} {...handlers}
          style={{ position: 'absolute', left: cx - 12, top: ROW_H / 2 - 12, width: 24, height: 24, padding: 0, border: 0, background: 'transparent', cursor: 'default' }}>
          <span style={{ display: 'block', width: 11, height: 11, margin: '0 auto', transform: 'rotate(45deg)', background: color, borderRadius: 2, boxShadow: '0 0 0 2px #fff' }} />
        </button>
        <span aria-hidden="true" style={{ position: 'absolute', left: cx + 10, top: ROW_H / 2 - 8, fontSize: 11, color: '#646363', whiteSpace: 'nowrap' }}>{fmtShort(t.done ? t.actual : t.earliest)}</span>
      </>
    );
  }
  const left = x(t.barStart);
  const w = Math.max(ppd, x(t.earliest) + ppd - left);
  const fill = t.estimate && !t.done ? `repeating-linear-gradient(135deg, ${color} 0 3px, #ffffff 3px 5px)` : color;
  return (
    <>
      {!t.done && <div aria-hidden="true" style={{ position: 'absolute', left: latestX - 1, top: 5, width: 2, height: ROW_H - 10, background: late ? '#E71C24' : '#646363', borderRadius: 1 }} />}
      <button type="button" aria-label={aria} {...handlers}
        style={{ position: 'absolute', left: left - 2, top: 2, width: w + 4, height: ROW_H - 4, padding: 0, border: 0, background: 'transparent', cursor: 'default' }}>
        <span style={{ position: 'absolute', left: 2, top: top - 2, width: w, height: BAR_H, background: fill, borderRadius: 4, boxShadow: late ? '0 0 0 2px #E71C24' : 'none' }} />
      </button>
    </>
  );
}

function Tip({ t, x, y }) {
  return (
    <div className="gantt-tip" style={{ left: x, top: y }} role="status">
      <div className="t">{t.label}</div>
      <div className="kv">
        {t.done ? (<><span>Done</span><b>{fmtDay(t.actual)}</b></>) : (
          <>
            <span>Expected</span><b>{fmtDay(t.earliest)}</b>
            <span>Latest by</span><b style={t.earliest > t.latest ? { color: '#E71C24' } : undefined}>{fmtDay(t.latest)}</b>
            <span>Slack</span><b>{t.slack >= 0 ? plural(t.slack, 'day') : `${plural(-t.slack, 'day')} short`}</b>
          </>
        )}
        {t.work > 0 && <><span>Work</span><span>{plural(t.work, t.cal === 'site' ? 'site day' : 'day')}</span></>}
        <span>Owner</span><span>{t.owner}</span>
        {t.source && <><span>Source</span><span>{SOURCE_LABEL[t.source]}</span></>}
      </div>
      {!t.done && t.earliestReason && <div className="tiny muted" style={{ marginTop: 6 }}>{t.earliestReason}</div>}
    </div>
  );
}

function TaskTable({ tasks, phases }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="zebra">
        <thead><tr><th>Phase</th><th>Task</th><th>Expected</th><th>Latest by</th><th className="r">Slack</th><th>Owner</th><th>Source</th></tr></thead>
        <tbody>
          {phases.flatMap((p) => tasks.filter((t) => t.phase === p.id).map((t) => (
            <tr key={t.id} className={t.done ? 'is-done' : t.earliest > t.latest ? 'is-late' : t.driving ? 'is-driving' : ''}>
              <td className="small muted">{p.label}</td>
              <td>{t.label}{t.estimate ? ' (estimate)' : ''}</td>
              <td className="num nowrap">{t.done ? `done ${fmtDay(t.actual)}` : fmtDay(t.earliest)}</td>
              <td className="num nowrap">{t.done ? '' : fmtDay(t.latest)}</td>
              <td className="r num">{t.done ? '' : t.slack}</td>
              <td className="small">{t.owner}</td>
              <td className="small">{SOURCE_LABEL[t.source] ?? ''}</td>
            </tr>
          )))}
        </tbody>
      </table>
    </div>
  );
}
