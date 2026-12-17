// SKU Creator V3: the front types one unit offers, for SpaceCraft (loop FX). A unit is asked for by its loop, layout and
// opening, with its width, height and maker where given; the loop's own configuration nearest that is built, then every
// front type is laid on (src/fronts.mjs). The answer lists only what the unit's class takes: a type a person can't be
// offered is left out, and one this unit can't take at this size is offered: false with why in plain words.
import { LOOPS } from './loop.mjs';
import { offerFor } from './fronts.mjs';
import { classOf } from './rules/fronts-offer.mjs';

export function configFor(q) {
  const L = LOOPS[q.loop]; if (!L || !classOf(q.loop)) throw new Error(`no front types on loop ${q.loop ?? '(none)'}`);
  const all = L.configs().filter((c) => (!q.layout || c.layout === q.layout) && (!q.opening || c.opening === q.opening));
  if (!all.length) throw new Error(`loop ${q.loop} builds no ${q.layout ?? ''} ${q.opening ?? ''} unit`);
  const W = Number(q.W) || null, H = Number(q.H) || null;
  const near = (c) => (W ? Math.abs((c.W ?? 0) - W) : 0) + (H ? 10 * Math.abs((c.H ?? 0) - H) : 0) + (q.maker && c.maker !== q.maker ? 1e6 : 0);
  const c = all.reduce((a, b) => (near(b) < near(a) ? b : a));
  return { L, c: { ...c, ...(W && c.W != null ? { W } : {}) } };
}
export function offer(q) {
  const { L, c } = configFor(q);
  let o; try { o = offerFor(q.loop, L, c); } catch { o = offerFor(q.loop, L, configFor({ ...q, W: null }).c); }
  return { ...o, unit: c, types: o.types.filter((t) => !t.hidden) };
}
