// Project Atom, the dashboard: how many of the year's projects a catalogue serves in full (PD, 29 Nov 2026: "based on
// what we are classifying as catalogue A, B, and C, what percent of last year's projects we would be able to cater
// completely with catalogue A, completely with catalogue A plus B, and completely with catalogue A plus B plus C ... It
// just will give us a sense of what's at stake here").
// A project is served in full by a catalogue when every element it used, in every list that gets A, B and C (boards,
// prelam, laminates, structures, inner sets, facades, panels and parts), is in that catalogue. So a project is as good as
// its weakest element: one laminate in B takes it out of "A alone". A module is its structure, inner set and facade, so
// the modules list adds nothing to a project's weakest element and is shown on its own. C holds the rest of what homes
// used, so A, B and C together serve every project; the share that needs C is what rides on C. The lists on hold (other
// fronts, edge bands, handles, hardware, glass) carry no category yet and are not in the check.
// Reads .data/coverage.json (npm run consumption) and the categories at the lines in force (src/consumption.mjs).
const RANK = { A: 0, B: 1, C: 2 };
/** how far off: the number of a project's elements outside a catalogue, counted up to these */
export const NEAR = [0, 1, 2, 3, 5];
const DERIVED = new Set(['combinations']);

/** the share of projects each catalogue serves in full, how close the rest come, and list by list where the gap is */
export function coverage(cov, cats) {
  const L = cov.lists, rank = L.map((id) => Uint8Array.from(cov.keys[id], (k) => RANK[cats?.[id]?.get(k)?.c ?? 'C']));
  const n = cov.projects.length, at = [0, 0, 0], offA = [], offAB = [], used = [];
  const by = L.map(() => ({ used: 0, a: 0, ab: 0, onlyA: 0, onlyAB: 0 }));
  for (const p of cov.projects) {
    let worst = 0, outA = 0, outAB = 0, all = 0; const ws = new Uint8Array(L.length);
    for (let li = 0; li < L.length; li++) {
      const xs = p[li + 1]; if (!xs.length) continue;
      let w = 0; for (const i of xs) { const r = rank[li][i]; if (r > w) w = r; if (!DERIVED.has(L[li])) { all++; if (r > 0) outA++; if (r > 1) outAB++; } }
      ws[li] = w; by[li].used++; if (w === 0) by[li].a++; if (w <= 1) by[li].ab++;
      if (!DERIVED.has(L[li]) && w > worst) worst = w;
    }
    at[worst]++; offA.push(outA); offAB.push(outAB); used.push(all);
    // the one list keeping a project out of A (or out of A and B): put its elements in, and the project is served in full
    const lA = [], lAB = []; for (let li = 0; li < L.length; li++) { if (DERIVED.has(L[li])) continue; if (ws[li] > 0) lA.push(li); if (ws[li] > 1) lAB.push(li); }
    if (lA.length === 1) by[lA[0]].onlyA++;
    if (lAB.length === 1) by[lAB[0]].onlyAB++;
  }
  const share = (x) => (n ? x / n : 0), med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
  const near = (xs) => NEAR.map((k) => { const c = xs.filter((x) => x <= k).length; return { k, projects: c, share: share(c) }; });
  return {
    projects: n,
    A: { projects: at[0], share: share(at[0]) },
    AB: { projects: at[0] + at[1], share: share(at[0] + at[1]) },
    ABC: { projects: n, share: n ? 1 : 0 },
    needC: { projects: at[2], share: share(at[2]) },
    elements: { median: med(used), outA: med(offA), outAB: med(offAB) },
    near: { A: near(offA), AB: near(offAB) },
    lists: L.map((id, li) => ({ id, derived: DERIVED.has(id), ...by[li], elements: cov.keys[id].length, n: Object.fromEntries(['A', 'B', 'C'].map((c) => [c, rank[li].filter((r) => r === RANK[c]).length])) })),
  };
}
