// Forward and backward passes over the task network.
//   forward  → earliest done date for every task, from today and the actual dates already recorded
//   backward → latest done date for every task that still lets the target move-in date hold
// Slack = latest − earliest (calendar days). The driving chain is the path of binding predecessors.
import { add, sub, snapForward, snapBack, toDay, toIso } from './calendar.js';

function topoSort(tasks) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const indeg = new Map(tasks.map((t) => [t.id, t.deps.length]));
  const out = new Map(tasks.map((t) => [t.id, []]));
  for (const t of tasks) for (const d of t.deps) out.get(d.from).push({ to: t.id, gap: d.gap, window: d.window, cal: d.cal });
  const queue = tasks.filter((t) => t.deps.length === 0).map((t) => t.id);
  const order = [];
  while (queue.length) {
    const id = queue.shift();
    order.push(byId.get(id));
    for (const e of out.get(id)) {
      indeg.set(e.to, indeg.get(e.to) - 1);
      if (indeg.get(e.to) === 0) queue.push(e.to);
    }
  }
  if (order.length !== tasks.length) throw new Error('Task network has a cycle');
  return { order, out, byId };
}

/**
 * @param net      { tasks, windowEnd? } from buildNetwork (and withWindow, which sets windowEnd)
 * @param options  { today: iso, target: iso | null, actuals: { [taskId]: iso } }
 */
export function schedule(net, { today, target, actuals = {} }) {
  const { order, out, byId } = topoSort(net.tasks);
  const t0 = toDay(today);
  const es = {}, esBy = {}, lf = {}, lfBy = {};

  for (const t of order) {
    if (actuals[t.id]) { es[t.id] = toDay(actuals[t.id]); esBy[t.id] = { kind: 'actual' }; continue; }
    let best = null;
    for (const d of t.deps) {
      const cand = add(es[d.from], d.gap, d.cal ?? t.cal);
      if (!best || cand > best.day) best = { day: cand, kind: d.window ? 'window' : 'dep', from: d.from, gap: d.gap, cal: d.cal ?? t.cal };
    }
    // A site fact (the keys are not in hand yet) can hold a task back whatever its predecessors say.
    if (t.notBefore && (!best || toDay(t.notBefore) > best.day)) best = { day: toDay(t.notBefore), kind: 'notBefore', date: t.notBefore };
    const floor = snapForward(t0, t.cal);
    if (!best || best.day < floor) best = { day: floor, kind: 'today', from: best?.from ?? null, gap: best?.gap ?? 0 };
    es[t.id] = snapForward(best.day, t.cal);
    esBy[t.id] = best;
  }

  const hasTarget = Boolean(target);
  const tEnd = hasTarget ? toDay(target) : null;
  for (const t of [...order].reverse()) {
    let best = null;
    const succs = out.get(t.id);
    if (!succs.length) best = { day: hasTarget ? tEnd : es[t.id], kind: 'target' };
    for (const e of succs) {
      if (lf[e.to] === undefined) continue;
      const s = byId.get(e.to);
      const cal = e.cal ?? s.cal;
      const cand = sub(lf[e.to], e.gap, cal);
      if (!best || cand < best.day) best = { day: cand, kind: e.window ? 'window' : 'dep', to: e.to, gap: e.gap, cal };
    }
    lf[t.id] = snapBack(best.day, t.cal);
    lfBy[t.id] = best;
  }

  // The driving chain: walk binding predecessors back from move-in.
  const driving = [];
  let cur = 'move_in';
  while (cur && byId.has(cur)) {
    driving.unshift(cur);
    const b = esBy[cur];
    if (!b || b.kind === 'actual' || b.kind === 'today' || b.kind === 'notBefore' || !b.from) break;
    cur = b.from;
  }

  const rows = order.map((t) => {
    const done = Boolean(actuals[t.id]);
    const slack = lf[t.id] - es[t.id];
    const workStart = t.work ? sub(es[t.id], Math.max(0, t.work - (t.cal === 'site' ? 1 : 0)), t.cal) : es[t.id];
    return {
      ...t,
      earliest: toIso(es[t.id]),
      latest: toIso(lf[t.id]),
      // Pending work can't have started in the past; clamp the bar to today.
      barStart: toIso(done ? es[t.id] : Math.max(workStart, t0)),
      slack,
      done,
      actual: actuals[t.id] ?? null,
      lateActual: done && hasTarget && es[t.id] > lf[t.id],
      overdue: !done && hasTarget && lf[t.id] < t0,
      earliestBy: esBy[t.id],
      latestBy: lfBy[t.id],
      driving: driving.includes(t.id),
    };
  });

  const moveIn = rows.find((r) => r.id === 'move_in');
  return {
    rows,
    driving,
    earliestMoveIn: moveIn?.earliest ?? null,
    slackDays: hasTarget ? tEnd - es.move_in : null,
    feasible: hasTarget ? es.move_in <= tEnd : null,
    windowBinding: net.windowEnd ? esBy[net.windowEnd]?.kind === 'window' : false,
  };
}
