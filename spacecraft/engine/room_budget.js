/* ===================== SpaceCraft engine: the room budget rules =====================
   PD, 6 Dec 2026: "a dynamic rule set based on the data ... if you get a budget, and based on certain factors and
   parameters, you will be able to predict a certain budget for the kitchen for a particular home on your own. This is
   going to be living ... completely dynamic"; and the same day, through SKU Creator: use Atom's room budget model "for
   determining how much budget to put in a kitchen, a living room, and bedrooms, based on the configuration of the home
   and other factors, including the budget given by the customer".

   No share is written here. Every number comes from the homes HomeLane delivered last year (Atom's model, carried into
   SpaceCraft by engine/room-budgets.mjs as window.SC_ROOM_MODEL with the code that reads it, window.SCAllocation): rebuild
   the model and every split follows. What this file holds is how the numbers are used, the rules:

     R1 Homes like this one. The home is described by its city, BHK (its bedrooms), size, scope of work (which rooms are
        done) and budget. Its split is read from the most specific group of delivered homes with at least the model's
        minimum (30) like it, dropping the least telling factor first; every answer says which homes and how many.
     R2 The budget is the customer's. The rooms' shares are put on it in rupees. With no budget, homes like this one
        suggest one (their median), and the design says it was suggested.
     R3 A room's share is a target, with room either side. A room may move FLEX (5 points) from its homes' share: the gap
        PD set between the kitchen's 40% and 45% on 24 Oct 2026, now around the share homes like this one gave it. The
        cap stays at the share plus FLEX, whatever the plan does, so the reveal and the fit agree.
     R4 The plan's own kitchen. Homes that spent this much on a kitchen got a usual rupees per metre of base run. A plan
        whose run is much longer than theirs (under the lower quarter per metre) has its kitchen raised toward that rate,
        within FLEX; a much shorter run (over the upper quarter) gives the spare back, within FLEX. The difference goes to
        the bedrooms, else the living room.
     R5 Lean or rich. A budget outside the middle half of what homes like this one ordered is still split by the shares,
        and said to be lean (or rich) for this home.
     R6 Without the model (a Mac without Atom's data, the deployed build), the split is the old one: the kitchen at 40%,
        at most 45% (PD, 24 Oct 2026), and it says so.
     R7 Where the budget stands (PD, 6 Dec 2026: "build the outlier rules based on these numbers ... where 1 BHK rarely
        goes to 10.5, like in the actual thing ... see the min and the max"). Against every real home of its kind (scope
        and BHK, and its city where enough), the budget is placed among them: its percentile, the cheapest and the
        dearest, the middle half. Under the 5th or over the 95th percentile it is an outlier, and the design says how
        rare it is.
     R8 What homes at that budget contain. The kind's homes in five tiers by what they ordered (the cheapest tenth, the
        next 15%, the middle half, the next 15%, the dearest tenth), each with what its homes usually have: the kitchen's
        runs, tall units, lofts, drawers, glass and handleless; wardrobes and their run; the TV, crockery, foyer, puja and
        study units, beds, a vanity. A budget moved moves the tier, and the design can be read against it (Atom's
        scripts/home-profiles.mjs, carried as window.SC_HOME_PROFILES).

   What it does not change: a first design at most min(₹50,000, 5%) over its budget, the margin floor, the cut order and
   kept prices (js/budget_fit.js, js/kept_prices.js).

   Loaded in the browser after data/room_budgets.js (window.SCRoomBudget, through js/engine_room_budget.js), and in Node:
     const RB = require('./room_budget.js'); RB.split({ city, bhk, sqft, scope, budget, kitchenRunM }, { model, allocation }) */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SCRoomBudget = api;
})(typeof window !== 'undefined' ? window : globalThis, function (root) {
  'use strict';
  const RULES = {
    flex: 0.05,                                   // R3: how far a room's share may move from its homes' (PD's 40 and 45)
    fallback: { kitchen: 0.40, kitchenMax: 0.45 }, // R6: PD, 24 Oct 2026
    rooms: ['kitchen', 'bedrooms', 'living', 'other'],
  };
  const lakh = (v) => '₹' + (Math.round(v / 1e4) / 10).toLocaleString('en-IN') + 'L';
  const inr = (v) => '₹' + Math.round(v).toLocaleString('en-IN');
  const pct = (x) => Math.round(100 * x) + '%';
  const env = (e) => ({ model: (e && e.model) || root.SC_ROOM_MODEL || null, allocation: (e && e.allocation) || root.SCAllocation || null, profiles: (e && e.profiles) || root.SC_HOME_PROFILES || null });
  const SCOPE_WORDS = { full: 'full', klb: 'kitchen, living and some bedrooms', kb: 'kitchen and bedrooms', kl: 'kitchen and living', lb: 'living and bedrooms', k: 'kitchen-only', b: 'bedrooms-only', l: 'living-only', o: 'other rooms' };
  const Q_AT = [['min', 0], ['p5', 5], ['p10', 10], ['p25', 25], ['median', 50], ['p75', 75], ['p90', 90], ['p95', 95], ['max', 100]];
  /** the percentile of v among a spread (min, p5 ... max), between its known points */
  function percentile(sp, v) {
    const pts = Q_AT.map(([k, p]) => [sp[k], p]).filter(([x]) => x != null);
    if (v <= pts[0][0]) return 0; if (v >= pts[pts.length - 1][0]) return 100;
    for (let i = 1; i < pts.length; i++) if (v <= pts[i][0]) { const [x0, p0] = pts[i - 1], [x1, p1] = pts[i]; return Math.round(p0 + (x1 > x0 ? (v - x0) / (x1 - x0) : 0) * (p1 - p0)); }
    return 100;
  }
  /** R7 and R8: where a budget stands among real homes of its kind, and what homes at that budget contain. q: { scope,
      bhk, city, budget }. Null without the profiles. */
  function standing(q, e) {
    const P = env(e).profiles; if (!P || !P.kinds) return null;
    const A = env(e).allocation, bhk = A && A.bhkOf ? A.bhkOf(typeof q.bhk === 'number' ? q.bhk + ' BHK' : q.bhk).label : q.bhk, city = A && A.cityOf ? A.cityOf(q.city) : q.city;
    const scope = q.scope || 'full', b = +q.budget || 0, K = P.kinds;
    const kind = (bhk && K[`scope=${scope}|bhk=${bhk}`]) || K[`scope=${scope}`]; if (!kind || !kind.order) return null;
    const local = bhk && city && K[`scope=${scope}|bhk=${bhk}|city=${city}`];
    const sp = (local || kind).order, who = `${SCOPE_WORDS[scope] || scope} ${bhk && K[`scope=${scope}|bhk=${bhk}`] ? bhk + ' ' : ''}homes${local ? ' in ' + city : ''}`;
    const out = { who, homes: (local || kind).homes, spread: sp, sqft: (local || kind).sqft, cheapest: kind.cheapest, dearest: kind.dearest, tiers: kind.tiers };
    if (!b) return out;
    const pc = percentile(sp, b), tier = kind.tiers.find((t) => (t.from == null || b >= t.from) && (t.to == null || b < t.to)) || null;
    const outlier = b < sp.p5 ? 'low' : b > sp.p95 ? 'high' : null;
    Object.assign(out, { budget: b, percentile: pc, tier, outlier,
      says: outlier === 'high' ? `${lakh(b)} is rare for ${who}: only ${100 - pc < 1 ? 'under 1' : 100 - pc}% ordered more (the dearest ${lakh(sp.max)}; most ${lakh(sp.p25)} to ${lakh(sp.p75)}, ${(local || kind).homes.toLocaleString('en-IN')} homes).`
        : outlier === 'low' ? `${lakh(b)} is rare for ${who}: only ${pc < 1 ? 'under 1' : pc}% ordered less (the cheapest ${lakh(sp.min)}; most ${lakh(sp.p25)} to ${lakh(sp.p75)}, ${(local || kind).homes.toLocaleString('en-IN')} homes).`
        : pc >= 90 ? `${lakh(b)} is high for ${who}: only ${100 - pc}% ordered more (most ${lakh(sp.p25)} to ${lakh(sp.p75)}; the dearest ${lakh(sp.max)}, ${(local || kind).homes.toLocaleString('en-IN')} homes).`
        : pc <= 10 ? `${lakh(b)} is low for ${who}: only ${pc}% ordered less (most ${lakh(sp.p25)} to ${lakh(sp.p75)}; the cheapest ${lakh(sp.min)}, ${(local || kind).homes.toLocaleString('en-IN')} homes).`
        : `${lakh(b)} is at the ${pc}${pc%100>=11 && pc%100<=13 ? 'th' : ({1:'st', 2:'nd', 3:'rd'})[pc%10]||'th'} percentile of ${who} (most ${lakh(sp.p25)} to ${lakh(sp.p75)}; ${lakh(sp.min)} to ${lakh(sp.max)} in all, ${(local || kind).homes.toLocaleString('en-IN')} homes).` });
    if (tier) out.contains = containsWords(tier);
    return out;
  }
  const share = (x) => (x == null ? null : Math.round(x * 10));
  /** what a tier's homes usually have, in plain words */
  function containsWords(t) {
    const k = t.kitchen, b = t.bedrooms, h = t.has || {}, w = [];
    if (k) w.push(`a ${k.baseRunM} m base run and ${k.wallRunM} m of wall units`, k.withLofts >= 0.5 ? 'kitchen lofts' : 'no kitchen lofts', `a tall unit in ${share(k.withTall)} of 10`, `glass wall units in ${share(k.glass)} of 10`, `drawers in ${Math.round(100 * k.drawerShare)}% of base units`);
    if (b) w.push(`a ${b.wardrobeM} m wardrobe a bedroom${b.lofts >= 0.5 ? ' with its loft' : ''}`);
    const extras = Object.entries(h).filter(([n]) => n !== 'TV unit' && n !== 'Bathroom vanity').sort((x, y) => y[1] - x[1]).map(([n, v]) => `${n.toLowerCase()} ${share(v)} in 10`);
    if (h['TV unit'] != null) w.push(h['TV unit'] >= 0.5 ? 'a TV unit' : 'rarely a TV unit');
    return `Homes at this budget (${t.says}, ${t.homes.toLocaleString('en-IN')} homes) usually have about ${t.units} units: ${w.join(', ')}; ${extras.slice(0, 4).join(', ')}.`;
  }

  function fallback(q, why) {
    const b = +q.budget || 0, F = RULES.fallback;
    return { fallback: true, why, budget: { rs: b, given: !!b },
      rooms: { kitchen: { share: F.kitchen, max: F.kitchenMax, rs: Math.round(b * F.kitchen) } },
      steps: [`No room budget model on this Mac (${why}): the kitchen at about ${pct(F.kitchen)}, at most ${pct(F.kitchenMax)} (PD, 24 Oct 2026).`] };
  }

  /** The home's split. q: { city, bhk ("3 BHK" or 3), sqft, scope (full, klb, kb, kl, lb, k, b, l), budget (₹, after
      discount), kitchenRunM (the plan's kitchen base run, metres, when it is laid) }. */
  function split(q, e) {
    q = Object.assign({}, q); if (typeof q.bhk === 'number') q.bhk = q.bhk + ' BHK';
    const { model: M, allocation: A } = env(e);
    if (!M || !A) return fallback(q, 'npm run room-budgets');
    const a = A.allocate(M, q);
    if (a.error || !a.split) return fallback(q, a.error || 'no split');
    const B = a.budget.rs, flex = RULES.flex, steps = [];
    const rooms = {};
    for (const k of RULES.rooms) { const s = a.split.rooms[k]; rooms[k] = { share: s.share, homes: s.share, rs: s.rs, min: Math.max(0, s.share - flex), max: Math.min(1, s.share + flex) }; }
    steps.push(`R1 Homes like this one: ${a.split.basis.group} (${a.split.basis.homes.toLocaleString('en-IN')} homes${a.split.basis.dropped.length ? `; ${a.split.basis.dropped.join(', ')} left out for too few homes` : ''}).`);
    steps.push(a.budget.given ? `R2 The customer's ${lakh(B)}, split as they split theirs.` : `R2 No budget given: ${lakh(B)}, what homes like this one ordered (median; ${a.budget.basis.group}, ${a.budget.basis.homes} homes).`);

    // R4: the plan's kitchen run against what homes that spent this much got per metre
    const K = rooms.kitchen, run = +q.kitchenRunM || 0, R = a.kitchen && a.kitchen.rsPerBaseM;
    if (K.share > 0 && run > 0 && R && R.p25 && R.p75) {
      const per = K.rs / run; let rs = K.rs, why = null;
      if (per < R.p25) { rs = Math.min(run * R.p25, B * K.max); why = `the plan's ${run.toFixed(1)} m base run is longer than the ${a.kitchen.baseRunM.median} m homes got for that spend (${inr(per)} a metre against their usual ${inr(R.p25)} to ${inr(R.p75)}): raised toward ${inr(R.p25)} a metre`; }
      else if (per > R.p75) { rs = Math.max(run * R.p75, B * K.min); why = `the plan's ${run.toFixed(1)} m base run is shorter than the ${a.kitchen.baseRunM.median} m homes got for that spend (${inr(per)} a metre against their usual ${inr(R.p25)} to ${inr(R.p75)}): the spare given back`; }
      if (why && Math.abs(rs - K.rs) >= 1000) {
        const d = Math.round(rs - K.rs), to = rooms.bedrooms.share > 0 ? 'bedrooms' : rooms.living.share > 0 ? 'living' : 'other';
        K.rs += d; K.share = K.rs / B; rooms[to].rs -= d; rooms[to].share = rooms[to].rs / B;
        steps.push(`R4 Kitchen ${d > 0 ? 'up' : 'down'} ${inr(Math.abs(d))} to ${lakh(K.rs)} (${pct(K.share)}): ${why}; the difference ${d > 0 ? 'from' : 'to'} the ${to === 'living' ? 'living room' : to}.`);
      } else if (run) steps.push(`R4 The plan's ${run.toFixed(1)} m kitchen run is in line with what homes got for that spend (${inr(per)} a metre).`);
    }
    for (const k of RULES.rooms) rooms[k].rs = Math.round(rooms[k].rs);
    const said = [K.share > 0 ? `kitchen ${lakh(K.rs)}, about ${pct(K.share)} (homes like this one: ${pct(K.homes)}; R3: at most ${pct(K.max)})` : null,
      rooms.bedrooms.share > 0 ? `bedrooms ${lakh(rooms.bedrooms.rs)}${a.split.beds ? ` (${lakh(rooms.bedrooms.rs / a.split.beds)} each of ${a.split.beds})` : ''}` : null,
      rooms.living.share > 0 ? `living ${lakh(rooms.living.rs)}` : null].filter(Boolean);
    steps.push(`Split: ${said.join('; ')}.`);

    // R5: lean or rich for this home
    const U = a.budget.given && a.budget.usual, lean = U && B < U.range[0], rich = U && B > U.range[1];
    if (U) steps.push(`R5 ${lean ? 'Lean' : rich ? 'Rich' : 'Usual'} for this home: homes like it ordered ${lakh(U.range[0])} to ${lakh(U.range[1])} (middle half; ${U.basis.group}, ${U.basis.homes} homes).`);

    // R7 and R8: where the budget stands among real homes of its kind, and what homes at that budget contain
    const st = standing({ scope: a.input.scope, bhk: a.input.bhk, city: a.input.city, budget: B }, e);
    if (st && st.says) steps.push(`R7 ${st.says}`);
    if (st && st.contains) steps.push(`R8 ${st.contains}`);

    return {
      input: a.input, budget: a.budget, beds: a.split.beds, rooms, standing: st,
      perBedroomRs: a.split.beds ? Math.round(rooms.bedrooms.rs / a.split.beds) : null,
      fit: lean ? 'lean' : rich ? 'rich' : U ? 'usual' : null,
      kitchenRun: a.kitchen ? { baseRunM: a.kitchen.baseRunM, wallRunM: a.kitchen.wallRunM, talls: a.kitchen.talls, rsPerBaseM: a.kitchen.rsPerBaseM, planM: run || null, basis: a.kitchen.basis } : null,
      wardrobe: a.wardrobe || null, basis: a.split.basis, steps,
      model: { made: M.made, fingerprint: M.fingerprint || null, synced: M.synced || null },
    };
  }

  /** The kitchen's target and cap as js/budget_fit.js reads them (kitchenTarget, kitchenMax), with the split behind them. */
  function kitchenSplit(q, e) {
    const s = split(q, e), K = s.rooms.kitchen;
    return { kitchenTarget: K.share, kitchenMax: K.max, home: s };
  }

  return { RULES, split, kitchenSplit, standing, percentile, version: '2026-12-06' };
});
