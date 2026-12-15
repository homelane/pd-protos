// Project Atom, the scenario simulator (PD, 30 Nov 2026: "an editable platform that I can give to the category folks ... the
// simulation should be doable from first principles ... whoever has access to this tool should be able to build a scenario
// and compare other scenarios created by others"). Separate A, B and C for HomeLane and DesignCafe, the parts nobody sees
// one shared catalogue, and every rule under one of the three parameters: utilisation, ethos, running with the minimum
// (PD, 1 Dec 2026). Three pages: Scenarios, the workspace (a brand at a time: the result as rules change, every item with
// why, pins) and Compare. Numbers first; how each number is worked out sits in a fold. Runs on /api/sim/* (src/simapi.mjs,
// src/solver.mjs, src/ethos.mjs); a person's name, kept in this browser, is who saves.
(() => {
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
  const pc = (x) => (x == null || !Number.isFinite(x) ? '' : x >= 0.995 ? '100%' : x > 0 && x < 0.01 ? '<1%' : `${Math.round(x * 100)}%`);
  const qty = (q, u) => `${q >= 1e5 ? `${(q / 1e5).toFixed(1)} lakh` : num(q)}${u ? ` ${ESC(u)}` : ''}`;
  const PAGES = [['sim-home', 'Scenarios'], ['sim-edit', 'Workspace'], ['sim-compare', 'Compare']];
  const BR = { both: 'both brands', HL: 'HomeLane', DC: 'DesignCafe' }, TN = { A: 'A', B: 'B', C: 'C', T: 'Tail', X: 'Retired' };
  const VIEWS = [['HL', 'HomeLane'], ['DC', 'DesignCafe'], ['shared', 'Shared core']];
  const KIND = { check: 'Homes check', goal: 'Goal', volume: 'Volume', threshold: 'Threshold', cap: 'Cap', substitution: 'Stands in for', structure: 'Structure', tail: 'Tail', depth: 'Depth', size: 'Order size', gate: 'Stock gate', kits: 'Room kits', ethos: 'Principle' };
  const STK = { any: 'any stocking', MSL: 'MSL', JIT: 'JIT', DRP: 'DRP', unknown: 'unknown' };
  const inr = (v) => (v == null ? '' : v >= 1e7 ? `₹${(v / 1e7).toFixed(2)}Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(1)}L` : `₹${num(v)}`);
  const stk = (t) => (t == null ? '' : `<span class="st ${t === 'MSL' ? 'st-ok' : t === 'JIT' ? 'st-back' : ''}">${ESC(t)}</span>`);
  const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const S = { me: store.get('atom.sim.me', ''), id: store.get('atom.sim.id', ''), brand: store.get('atom.sim.brand', 'HL'), sel: [], meta: null, sc: null, rules: null, pins: null, list: 'laminates', t: 'all', q: '', n: 100, dirty: false, timer: null };
  const api = async (u, o) => { const r = await fetch(u, o), d = await r.json(); if (!r.ok) throw new Error(d.error ?? r.statusText); return d; };
  const post = (u, b) => api(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  const meta = async () => (S.meta ??= await api('/api/sim/meta'));
  const head = (cur, title) => `<div class="crumb">Scenarios</div><h2 class="pg">${ESC(title)}</h2><div class="seg ytabs">${PAGES.map(([id, l]) => `<button type="button" data-go="${id}" aria-pressed="${id === cur}">${ESC(l)}</button>`).join('')}</div>`;
  const chip = (t) => (t ? `<span class="abc ${t === 'T' || t === 'X' ? 'C' : t}" title="${TN[t]}">${t === 'T' ? 'T' : t === 'X' ? '×' : t}</span>` : '<span class="muted small">none</span>');
  const how = (html) => `<details class="cut"><summary class="small">How this is worked out</summary><div class="small">${html}</div></details>`;
  const meBox = () => `<div class="flt"><label class="small">Your name <input id="sme" value="${ESC(S.me)}" placeholder="Shown on what you save" style="width:220px"></label></div>`;
  const bindMe = (m) => { const f = m.querySelector('#sme'); if (f) f.oninput = () => { S.me = f.value.trim(); store.set('atom.sim.me', S.me); }; };
  const aCell = (bh) => `<b>${num(bh.totals.A)}</b> <span class="muted small">${pc(bh.served.A.n / bh.homes)} of homes</span>`;
  const goalChips = (gs) => gs.map((g) => `<span class="st ${g.met ? 'st-ok' : 'st-back'}" title="${g.tier === 'A' ? 'A' : 'A and B'}, ${BR[g.brand]}: ${pc(g.got)} of ${g.pct}%">${g.brand} ${g.tier === 'A' ? 'A' : 'A+B'} ${g.pct}%</span>`).join(' ');

  // ---------- Scenarios
  async function home(m, H) {
    const d = await api('/api/sim/scenarios');
    m.innerHTML = `${head('sim-home', 'Scenarios')}
      ${meBox()}
      <div class="flt"><button type="button" class="btn pri" id="snew">New from the platform's rules</button> <button type="button" class="btn" id="scmp">Compare the ticked</button> <span class="small muted" id="smsg"></span></div>
      ${d.scenarios.length ? `<div class="tw"><table class="r2pt"><thead><tr><th></th><th>Scenario</th><th class="n">HomeLane A</th><th class="n">DesignCafe A</th><th class="n">A and B, homes</th><th>Goals</th><th></th></tr></thead><tbody>
        ${d.scenarios.map((s) => { const b = s.brands; return `<tr><td><input type="checkbox" data-pick="${s.id}" ${S.sel.includes(s.id) ? 'checked' : ''} aria-label="Compare ${ESC(s.name)}"></td><td class="click" data-open="${s.id}"><b>${ESC(s.name)}</b><div class="why">${ESC(s.author)} · ${ESC(s.status)} · ${ESC(new Date(s.updated).toLocaleDateString('en-IN'))}${s.pins ? ` · ${num(s.pins)} pins` : ''}</div></td><td class="n">${aCell(b.HL)}</td><td class="n">${aCell(b.DC)}</td><td class="n small">HL ${pc(b.HL.served.AB.n / b.HL.homes)} · DC ${pc(b.DC.served.AB.n / b.DC.homes)}</td><td>${goalChips([...b.HL.goals, ...b.DC.goals])}</td><td><button type="button" class="btn" data-dup="${s.id}">Duplicate</button></td></tr>`; }).join('')}
      </tbody></table></div>` : '<p class="muted">No scenarios yet. Start one from the platform\'s rules.</p>'}`;
    bindMe(m);
    const msg = (t) => { m.querySelector('#smsg').textContent = t; };
    const make = async (from) => { if (!S.me) { msg('Enter your name first.'); m.querySelector('#sme').focus(); return; } try { const r = await post('/api/sim/scenarios', { as: S.me, from }); S.id = r.scenario.id; store.set('atom.sim.id', S.id); S.sc = null; H.go('sim-edit'); } catch (e) { msg(e.message); } };
    m.querySelector('#snew').onclick = () => make('default');
    m.querySelectorAll('[data-dup]').forEach((b) => { b.onclick = () => make(b.dataset.dup); });
    m.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => { S.id = b.dataset.open; store.set('atom.sim.id', S.id); S.sc = null; H.go('sim-edit'); }; });
    m.querySelectorAll('[data-pick]').forEach((b) => { b.onchange = () => { S.sel = b.checked ? [...new Set([...S.sel, b.dataset.pick])].slice(-4) : S.sel.filter((x) => x !== b.dataset.pick); }; });
    m.querySelector('#scmp').onclick = () => { if (S.sel.length < 2) { msg('Tick two to four scenarios.'); return; } H.go('sim-compare'); };
  }

  // ---------- rules as sentences, under the three parameters
  const listSel = (r, M, any = true) => `<select data-f="list">${[...(any ? [['all', 'every list'], ['unchecked', 'every list outside the homes check']] : []), ...M.lists.map((l) => [l.id, l.label])].map(([v, l]) => `<option value="${v}"${r.list === v ? ' selected' : ''}>${ESC(l)}</option>`).join('')}</select>`;
  const brandSel = (r) => `<select data-f="brand">${Object.entries(BR).map(([v, l]) => `<option value="${v}"${r.brand === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const n = (r, f, w = 64, ph = '') => `<input type="number" min="0" step="any" data-f="${f}" value="${r[f] ?? ''}" placeholder="${ph}" style="width:${w}px">`;
  const stockSel = (r) => `<select data-f="stock">${Object.entries(STK).map(([v, l]) => `<option value="${v}"${(r.stock ?? 'any') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  const tierSel = (r, opts) => `<select data-f="tier">${opts.map(([v, l]) => `<option value="${v}"${r.tier === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  function sentence(r, M) {
    switch (r.kind) {
      case 'check': return `A home counts as built in full when every item it used in ${M.lists.map((l) => `<label class="small srl"><input type="checkbox" data-chk="${l.id}" ${r.lists?.includes(l.id) ? 'checked' : ''}>${ESC(l.label)}</label>`).join(' ')} is in the catalogue`;
      case 'goal': return `${tierSel(r, [['A', 'A'], ['AB', 'A and B']])} builds at least ${n(r, 'pct')} % of ${brandSel(r)} homes in full`;
      case 'volume': return `${tierSel(r, [['A', 'A'], ['AB', 'A and B']])} carries at least ${n(r, 'pct')} % of the units of ${listSel(r, M)}, for ${brandSel(r)}`;
      case 'threshold': return `An item of ${listSel(r, M)} goes in ${tierSel(r, [['A', 'A'], ['B', 'B']])} when it meets <select data-f="mode"><option value="any"${r.mode !== 'all' ? ' selected' : ''}>any</option><option value="all"${r.mode === 'all' ? ' selected' : ''}>all</option></select> of: homes ≥ ${n(r, 'homes')} · units ≥ ${n(r, 'units', 80)} · in ≥ ${n(r, 'homesPct')} % of homes · inside the first ${n(r, 'unitsPct')} % of units, for ${brandSel(r)}; stocked as ${stockSel(r)}`;
      case 'cap': return `${tierSel(r, [['A', 'A'], ['B', 'B']])} holds at most ${n(r, 'max')} items of ${listSel(r, M)}, for ${brandSel(r)} (most homes first)`;
      case 'substitution': return `${listSel(r, M, false)}: ${r.list === 'cabinets' ? `a cabinet of the same family whose range fits the home's size stands in; <label class="small"><input type="checkbox" data-f="crossBrand" ${r.crossBrand !== false ? 'checked' : ''}> across brands</label>` : `a lookalike within closeness ${n(r, 'closeness')} stands in (0 to 15; 8 looks close, 3 looks the same)`}`;
      case 'structure': return `Boards: one board per <select data-f="by">${[['grade-job', 'grade and job (core, back, top)'], ['grade-thickness', 'grade and thickness'], ['grade', 'grade']].map(([v, l]) => `<option value="${v}"${r.by === v ? ' selected' : ''}>${l}</option>`).join('')}</select>; the others in its group stand in for it`;
      case 'tail': return `An item of ${listSel(r, M)} in the last ${n(r, 'unitsPct')} % of units and in under ${n(r, 'homesPct')} % of homes (or under ${n(r, 'homes')} homes) never holds a home back, for ${brandSel(r)}`;
      case 'depth': return `What ${brandSel(r)} uses thinly in ${listSel(r, M)} stays out of A: in the brand's last ${n(r, 'unitsPct')} % of units <select data-f="mode"><option value="any"${r.mode !== 'all' ? ' selected' : ''}>or</option><option value="all"${r.mode === 'all' ? ' selected' : ''}>and</option></select> under ${n(r, 'perHome')} units a home. It may still be in B`;
      case 'size': return `What ${brandSel(r)} homes chose mostly in larger orders, in ${listSel(r, M)}, stays out of A: at least ${n(r, 'pct')} % of the homes that chose it ordered <select data-f="from">${[4, 8, 12, 16].map((v) => `<option value="${v}"${Number(r.from ?? 12) === v ? ' selected' : ''}>₹${v}L</option>`).join('')}</select> or more after discount (items in ${n(r, 'homes')} homes or more). It may still be in B`;
      case 'gate': return `Items of ${listSel(r, M)} stocked as ${stockSel(r)} need ${n(r, 'homes')} homes (or ${n(r, 'homesPct')} % of homes), for ${brandSel(r)}, to be in ${tierSel(r, [['A', 'A'], ['AB', 'A or B']])}`;
      case 'kits': return `What the most common kitchens, bedrooms and living rooms of ${brandSel(r)} are built from goes in A: their modules, five main fronts, carcass board and laminate, and handles (the constructions that hold 80% of each room type; see Room kits)`;
      case 'ethos': { const p = M.principles.find((x) => x.id === r.principle); return p ? `<b>${BR[r.brand]}</b>: “${ESC(p.line)}” ${ESC(p.does)}` : ESC(r.principle); }
      default: return '';
    }
  }
  const paramOf = (r, M) => (r.kind === 'ethos' ? M.principles.find((p) => p.id === r.principle)?.param ?? 'ethos' : r.kind === 'gate' ? 'minimum' : 'use');
  const NEW = { kits: {}, goal: { tier: 'A', pct: 70 }, volume: { tier: 'A', pct: 90, list: 'laminates' }, threshold: { tier: 'A', list: 'laminates', homes: 500, mode: 'any' }, cap: { tier: 'A', list: 'laminates', max: 100 }, substitution: { list: 'laminates', closeness: 8 }, structure: { list: 'boards', by: 'grade-job' }, tail: { list: 'all', unitsPct: 1, homesPct: 1 }, depth: { list: 'all', unitsPct: 10, mode: 'any' }, size: { list: 'all', from: 12, pct: 60, homes: 20 }, gate: { tier: 'A', list: 'all', stock: 'JIT', homes: 100 } };

  // ---------- the workspace
  async function edit(m, H) {
    const M = await meta();
    if (!S.id) { m.innerHTML = `${head('sim-edit', 'Workspace')}<p class="muted">Open a scenario from <a href="#sim-home" data-go="sim-home">Scenarios</a>, or start a new one there.</p>`; return; }
    if (!S.sc || S.sc.id !== S.id) { const d = await api(`/api/sim/scenarios/${S.id}`); S.sc = d.scenario; S.rules = structuredClone(d.scenario.rules); S.pins = structuredClone(d.scenario.pins ?? {}); S.dirty = false; }
    const own = S.me && S.me === S.sc.author;
    m.innerHTML = `${head('sim-edit', S.sc.name)}
      <div class="flt"><input id="sname" value="${ESC(S.sc.name)}" ${own ? '' : 'disabled'} style="width:320px" aria-label="Scenario name"> <span class="small muted">${ESC(S.sc.author)} · ${ESC(S.sc.status)} · ${ESC(new Date(S.sc.updated).toLocaleString('en-IN'))}</span></div>
      <div class="flt">${own ? '<button type="button" class="btn pri" id="ssave">Save</button> <button type="button" class="btn" id="sshare">' + (S.sc.status === 'shared' ? 'Mark as draft' : 'Share with everyone') + '</button>' : `<span class="small">${ESC(S.sc.author)}'s scenario: try changes here, duplicate to keep them.</span>`} <button type="button" class="btn" id="sdup">Duplicate${S.dirty ? ' with these changes' : ''}</button> <button type="button" class="btn" id="sreset">Undo unsaved changes</button> <span class="small muted" id="smsg">${S.dirty ? 'Unsaved changes.' : ''}</span></div>
      ${meBox()}
      <div class="flt"><div class="seg" id="sview">${VIEWS.map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${S.brand === k}">${l}</button>`).join('')}</div></div>
      <div id="sres"></div>
      <h3 class="sec">The rules</h3>
      <div id="srules"></div>
      <div class="flt"><select id="skind">${Object.keys(NEW).map((k) => `<option value="${k}">${KIND[k]}</option>`).join('')}${M.principles.map((p) => `<option value="ethos:${p.id}">Principle: ${ESC(p.line)}</option>`).join('')}</select> <button type="button" class="btn" id="sadd">Add rule</button></div>
      ${how('Each brand is solved on its own homes. A rule for both brands applies to each by its own numbers. The goals are solved: the fewest items that reach them, keeping what thresholds, volume lines, principles and pins put in. Order: pins, depth, order size and stock gates, thresholds and volume, the tail, the goals, caps, one make per function; B from what A leaves; then what a brand protects. With one spec on, the parts nobody sees take the best tier either brand gives them, and each brand runs again holding them.')}
      ${M.orders ? how(`Order size: each home's order value after discount (HomeLane's woodwork and accessories, DesignCafe's modular amount), in the category team's buckets: HomeLane ${M.orders.bands.map((b, i) => `${ESC(b)} ${num(M.orders.homes.HL[i])}`).join(', ')} homes; DesignCafe ${M.orders.bands.map((b, i) => `${ESC(b)} ${num(M.orders.homes.DC[i])}`).join(', ')}. ${M.orders.team ? `The category team's SKU wise Monthly Bucket file (HomeLane, customers by dispatch month and bucket, ${num(M.orders.team.codes)} SAP codes) agrees: on the ${num(M.orders.team.matched)} items both count in 50 homes or more, the share of homes at ₹16L and over correlates at ${M.orders.team.corr}, and ${num(M.orders.team.within10)} are within 10 points.` : ''}`) : ''}
      <div id="sitems"></div>`;
    bindMe(m);
    const msg = (t) => { m.querySelector('#smsg').textContent = t; };
    const drawRules = () => {
      const box = m.querySelector('#srules'), order = Object.keys(KIND);
      box.innerHTML = M.parameters.map((P) => { const rs = S.rules.filter((r) => paramOf(r, M) === P.id).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)); return rs.length ? `<h4 class="small" style="margin:12px 0 2px">${ESC(P.name)} <span class="muted">${ESC(P.what)}</span></h4>${rs.map((r) => `<div class="srule${r.on === false ? ' off' : ''}" data-id="${ESC(r.id)}"><label class="small"><input type="checkbox" data-f="on" ${r.on !== false ? 'checked' : ''} aria-label="Rule on"></label><span class="sk">${KIND[r.kind]}</span><div class="ss">${sentence(r, M)}</div>${r.kind === 'check' ? '' : '<button type="button" class="btn sdel" aria-label="Remove rule">Remove</button>'}</div>`).join('')}` : ''; }).join('');
    };
    drawRules();
    const changed = () => { S.dirty = true; msg('Unsaved changes.'); clearTimeout(S.timer); S.timer = setTimeout(result, 350); };
    m.querySelector('#srules').oninput = m.querySelector('#srules').onchange = (e) => {
      const row = e.target.closest('.srule'); if (!row) return; const r = S.rules.find((x) => x.id === row.dataset.id), f = e.target.dataset.f;
      if (e.target.dataset.chk) { const l = e.target.dataset.chk; r.lists = e.target.checked ? [...new Set([...(r.lists ?? []), l])] : (r.lists ?? []).filter((x) => x !== l); }
      else if (f === 'on' || f === 'crossBrand') r[f] = e.target.checked;
      else if (f) { const v = e.target.value; r[f] = e.target.type === 'number' ? (v === '' ? null : Number(v)) : v; if (f === 'list' && r.kind === 'substitution') drawRules(); }
      changed();
    };
    m.querySelector('#srules').onclick = (e) => { const b = e.target.closest('.sdel'); if (!b) return; const id = b.closest('.srule').dataset.id; S.rules = S.rules.filter((x) => x.id !== id); drawRules(); changed(); };
    m.querySelector('#sadd').onclick = () => {
      const k = m.querySelector('#skind').value; let i = S.rules.length + 1; while (S.rules.some((x) => x.id === `r${i}`)) i++;
      if (k.startsWith('ethos:')) { const p = M.principles.find((x) => x.id === k.slice(6)); S.rules.push({ id: `r${i}`, kind: 'ethos', on: true, principle: p.id, brand: p.brand, list: 'all' }); }
      else S.rules.push({ id: `r${i}`, kind: k, on: true, brand: 'both', list: 'all', ...structuredClone(NEW[k]) });
      drawRules(); changed();
    };
    m.querySelector('#sview').onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; S.brand = b.dataset.v; store.set('atom.sim.brand', S.brand); m.querySelectorAll('#sview [data-v]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.v === S.brand))); S.t = 'all'; S.n = 100; result(); };
    m.querySelector('#sreset').onclick = () => { S.sc = null; edit(m, H); };
    m.querySelector('#sdup').onclick = async () => { if (!S.me) { msg('Enter your name first.'); return; } try { const r = await post('/api/sim/scenarios', { as: S.me, from: S.sc.id, rules: S.rules, pins: S.pins, name: `${S.sc.name}, ${S.me}'s copy` }); S.id = r.scenario.id; store.set('atom.sim.id', S.id); S.sc = null; edit(m, H); } catch (e) { msg(e.message); } };
    const save = async (extra = {}) => { try { const r = await post(`/api/sim/scenarios/${S.sc.id}`, { as: S.me, rules: S.rules, pins: S.pins, name: m.querySelector('#sname').value, ...extra }); S.sc = r.scenario; S.dirty = false; edit(m, H); } catch (e) { msg(e.message); } };
    if (own) { m.querySelector('#ssave').onclick = () => save(); m.querySelector('#sshare').onclick = () => save({ status: S.sc.status === 'shared' ? 'draft' : 'shared' }); }
    async function result() {
      const res = m.querySelector('#sres');
      let r; try { r = await post('/api/sim/run', { rules: S.rules, pins: S.pins, list: S.list, brand: S.brand, t: S.t, q: S.q, stock: S.stock ?? 'any' }); } catch (e) { res.innerHTML = `<p class="err">${ESC(e.message)}</p>`; return; }
      const sh = S.brand === 'shared';
      if (sh && !r.shared.lists.some((l) => l.id === S.list)) S.list = r.shared.lists[0]?.id ?? 'boards';
      if (!sh && !r.brands[S.brand].lists.some((l) => l.id === S.list)) S.list = 'laminates';
      res.innerHTML = sh ? sharedView(r) : brandView(r, r.brands[S.brand]);
      res.insertAdjacentHTML('beforeend', stocking(r.stocking));
      res.querySelectorAll('[data-l]').forEach((el) => { el.onclick = () => { S.list = el.dataset.l; S.n = 100; S.t = 'all'; result(); }; });
      const bindStock = () => { const mb = res.querySelector('#sskmore'); if (mb) mb.onclick = () => { S.skn += 100; res.querySelector('#sstock').outerHTML = stockList(r.stocking); bindStock(); }; res.querySelectorAll('[data-sk]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.sk === (S.sk ?? 'toMSL')))); };
      res.querySelectorAll('[data-sk]').forEach((b) => { b.onclick = () => { S.sk = b.dataset.sk; S.skn = 25; res.querySelector('#sstock').outerHTML = stockList(r.stocking); bindStock(); }; });
      bindStock();
      drawItems(r);
    }
    function brandView(r, B) {
      const card = (k, lab, cls) => `<div class="dcard ${cls}"><h4>${lab}</h4><div class="big">${pc(B.served[k].n / B.homes)}</div><p>of ${num(B.homes)} homes built in full. ${num(B.served[k].judge)} need a designer's call on a tail${k === 'A' ? ' or thin' : ''} item</p></div>`;
      return `<div class="sgoals">${goalChips(B.goals)}</div>
        <div class="dcards">${card('A', 'Catalogue A', 'a')}${card('AB', 'A and B', 'b')}<div class="dcard c"><h4>Items</h4><div class="big">${num(B.totals.A)}</div><p>in A, ${num(B.totals.B)} in B, ${num(B.totals.C)} in C, ${num(B.totals.tail)} in the tail${B.totals.retired ? `, ${num(B.totals.retired)} retired` : ''}</p></div></div>
        <div class="tw"><table class="r2pt"><thead><tr><th>List</th><th class="n">A</th><th class="n">B</th><th class="n">C</th><th class="n">Tail</th><th class="n">Units in A</th><th class="n">Smallest in A</th></tr></thead><tbody>
          ${B.lists.filter((l) => l.items).map((l) => `<tr class="click${S.list === l.id ? ' ysel' : ''}" data-l="${l.id}"><td><b>${ESC(l.label)}</b>${l.inCheck ? ' <span class="st st-ok">checked</span>' : ''}${l.held?.depth || l.held?.gate ? `<div class="why">${l.held.depth ? `${num(l.held.depth)} thin` : ''}${l.held.depth && l.held.gate ? ', ' : ''}${l.held.gate ? `${num(l.held.gate)} gated` : ''}, kept out of A</div>` : ''}</td><td class="n"><b>${num(l.A)}</b></td><td class="n">${num(l.B)}</td><td class="n">${num(l.C)}</td><td class="n">${num(l.tail)}</td><td class="n">${pc(l.unitsA)}</td><td class="n">${l.derived.A.minHomes != null ? `${num(l.derived.A.minHomes)} homes` : ''}</td></tr>`).join('')}
        </tbody></table></div>`;
    }
    function sharedView(r) {
      if (!r.shared.on) return '<p class="muted">One spec is off in this scenario: every list is in each brand\'s own catalogue.</p>';
      return `<div class="dcards"><div class="dcard a"><h4>Shared core</h4><div class="big">${num(r.shared.lists.reduce((s, l) => s + l.A, 0))}</div><p>in A for both brands, ${num(r.shared.lists.reduce((s, l) => s + l.B, 0))} in B: the parts nobody sees, one spec</p></div></div>
        <div class="tw"><table class="r2pt"><thead><tr><th>List</th><th class="n">A</th><th class="n">B</th><th class="n">C</th><th class="n">Tail</th></tr></thead><tbody>
          ${r.shared.lists.map((l) => `<tr class="click${S.list === l.id ? ' ysel' : ''}" data-l="${l.id}"><td><b>${ESC(l.label)}</b></td><td class="n"><b>${num(l.A)}</b></td><td class="n">${num(l.B)}</td><td class="n">${num(l.C)}</td><td class="n">${num(l.T)}</td></tr>`).join('')}
        </tbody></table></div>`;
    }
    // stocking follows from A: A items bought just in time move to MSL, MSL stock held outside A is released
    function stocking(st) {
      if (!st) return '<h3 class="sec">Stocking</h3><p class="muted small">No SAP stock pulled yet.</p>';
      const dc = st.release.dc;
      return `<h3 class="sec">Stocking, both brands</h3>
        <div class="dcards"><div class="dcard a"><h4>Move to MSL</h4><div class="big">${num(st.toMSL.n)}</div><p>A items bought just in time today${st.toMSL.hl != null ? `: ${num(st.toMSL.hl)} for HomeLane, ${num(st.toMSL.dc)} for DesignCafe${st.toMSL.both ? ` (${num(st.toMSL.both)} for both)` : ''}` : ''}</p></div><div class="dcard b"><h4>MSL stock outside A</h4><div class="big">${inr(st.release.valueB + st.release.valueC)}</div><p>HomeLane's SAP: ${inr(st.release.valueB)} for B, ${inr(st.release.valueC)} for C and the tail${dc ? `. DesignCafe: ${num(dc.n)} MSL items outside its A, ${num(dc.noMovement)} of them with no movement or very high stock (its file carries no value)` : ''}</p></div><div class="dcard c"><h4>A with no stocking type</h4><div class="big">${num(st.unknownA.n)}</div><p>${st.unknownA.dc != null ? `${num(st.unknownA.hl)} in HomeLane's A, ${num(st.unknownA.dc)} in DesignCafe's` : `${num(st.unknownA.hl)} used by HomeLane`}</p></div></div>
        <div class="flt"><div class="seg"><button type="button" data-sk="toMSL" aria-pressed="${(S.sk ?? 'toMSL') === 'toMSL'}">Move to MSL (${num(st.toMSL.n)})</button><button type="button" data-sk="release" aria-pressed="${S.sk === 'release'}">HomeLane MSL outside A (${num(st.release.n)})</button>${dc ? `<button type="button" data-sk="dcRelease" aria-pressed="${S.sk === 'dcRelease'}">DesignCafe MSL outside its A (${num(dc.n)})</button>` : ''}</div></div>
        ${stockList(st)}
        ${how(`HomeLane's SAP, pulled ${ESC(new Date(st.source?.made ?? Date.now()).toLocaleDateString('en-IN'))}: each item's purchasing group by the SAP codes on its quote lines (MSL when any is MSL); where SAP has none, the category team's stock type, then the catalogue's. ${st.sourceDC ? `DesignCafe's own JIT and MSL tagging (${ESC(st.sourceDC.source ?? 'its file')}, by its own codes, MSL when any location holds it to MSL) for ${num(st.sourceDC.elements)} items; DesignCafe's solve uses it first, then the above; the rest unknown, never guessed. Each brand by its own A: an item moves to MSL for the brand whose A it is in and which buys it just in time.` : "DesignCafe's items mostly have none: unknown, never guessed."} Values are HomeLane SAP's value of today's stock, code by code; a code any A item uses, in either brand, is not counted as held outside A. ${st.held ? 'The principle "A items held" is on.' : 'The principle "A items held" is off in this scenario.'}`)}`;
    }
    function stockList(st) {
      const k = S.sk === 'dcRelease' && !st.release.dc ? 'toMSL' : S.sk ?? 'toMSL', L = k === 'dcRelease' ? st.release.dc : st[k], xs = L.items, nn = S.skn ?? 25, lab = (l) => ESC(M.lists.find((x) => x.id === l)?.label ?? l);
      const last = (x) => (k === 'dcRelease' ? ESC(x.stockDC?.health ?? '') : `${inr(k === 'toMSL' ? x.stockValue : x.held)}${k === 'toMSL' && x.for ? `<div class="why">for ${x.for.map((b) => (b === 'HL' ? 'HomeLane' : 'DesignCafe')).join(' and ')}${x.for.includes('DC') && x.stockDC?.health ? `; ${ESC(x.stockDC.health)}` : ''}</div>` : ''}`);
      return `<div id="sstock"><div class="tw"><table class="r2pt"><thead><tr><th>HL · DC</th><th>Item</th><th class="n">Homes, HL · DC</th><th class="n">${k === 'toMSL' ? 'HomeLane stock today' : k === 'dcRelease' ? 'DesignCafe stock health' : 'MSL held'}</th></tr></thead><tbody>
        ${xs.slice(0, nn).map((x) => `<tr><td>${chip(x.HL)} ${chip(x.DC)}</td><td><b>${ESC(x.name)}</b><div class="why">${lab(x.list)}${x.sub ? ` · ${ESC(x.sub)}` : ''}</div></td><td class="n">${num(x.homes.HL)} · ${num(x.homes.DC)}</td><td class="n">${last(x)}</td></tr>`).join('')}
        </tbody></table></div>${xs.length > nn ? `<p><button type="button" class="btn" id="sskmore">Show more</button></p>` : L.n > xs.length ? `<p class="small muted">The first ${num(xs.length)} of ${num(L.n)}.</p>` : ''}</div>`;
    }
    function drawItems(r) {
      const box = m.querySelector('#sitems'), sh = S.brand === 'shared', L = sh ? r.shared.lists.find((x) => x.id === S.list) : r.brands[S.brand].lists.find((x) => x.id === S.list), its = r.items ?? [], mod = S.list === 'cabinets' || S.list === 'parts';
      if (!L) { box.innerHTML = ''; return; }
      const pk = (key) => (sh ? `${S.list}|${key}` : `${S.brand}:${S.list}|${key}`);
      box.innerHTML = `<h3 class="sec">${ESC(L.label)}, ${sh ? 'shared core' : BR[S.brand]}: item by item</h3>
        ${!sh && L.configs ? `<div class="tw"><table class="r2pt"><thead><tr><th>Board configuration</th><th class="n">Boards</th><th class="n">In A</th><th class="n">Homes</th></tr></thead><tbody>${L.configs.map((c) => `<tr><td>${ESC(c.group)}</td><td class="n">${num(c.items)}</td><td class="n"><b>${num(c.A)}</b></td><td class="n">${num(c.homes)}</td></tr>`).join('')}</tbody></table></div>` : ''}
        <div class="flt"><div class="seg" data-seg="st">${[['all', 'Every item'], ['A', 'A'], ['B', 'B'], ['C', 'C'], ['T', 'Tail'], ['X', 'Retired']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${S.t === k}">${l}</button>`).join('')}</div><input type="search" id="sq" placeholder="Find an item" value="${ESC(S.q)}"> <label class="small">Stocked as <select id="sstk">${Object.entries(STK).map(([v, l]) => `<option value="${v}"${(S.stock ?? 'any') === v ? ' selected' : ''}>${v === 'any' ? 'any, or none' : l}</option>`).join('')}</select></label></div>
        <div class="tw"><table class="r2pt"><thead><tr><th></th><th>Item</th><th class="n">Homes</th><th class="n">Units</th><th>Stock</th><th>Why</th><th>Pin</th></tr></thead><tbody>
          ${its.slice(0, S.n).map((x) => { const k = pk(x.key), p = S.pins[k]; return `<tr><td>${chip(x.t)}${!sh && x.other ? `<div class="why" title="${S.brand === 'HL' ? 'DesignCafe' : 'HomeLane'}">${S.brand === 'HL' ? 'DC' : 'HL'} ${x.other}</div>` : ''}</td><td${mod && x.module ? ` class="click" data-mv="${x.module}"` : ''}><b>${ESC(x.name)}</b>${x.sub ? `<div class="why">${ESC(x.sub)}</div>` : ''}${x.grade ? `<div class="why">${ESC(x.grade)}, ${ESC(x.job)}</div>` : ''}</td><td class="n"><b>${num(x.homes)}</b>${sh ? `<div class="why">HL ${num(x.hl)} · DC ${num(x.dc)}</div>` : ''}${x.big != null && x.big >= 0.4 ? `<div class="why" title="Share of the homes that chose it whose order after discount was ₹12L or more">${pc(x.big)} in ₹12L+ orders</div>` : ''}</td><td class="n">${qty(x.units, x.unit)}</td><td class="small">${x.stock ? `${stk(x.stock)}${x.stockSrc === 'dc' ? ' <span class="muted">DC</span>' : ''}${x.stockHealth ? `<div class="why">${ESC(x.stockHealth)}</div>` : x.stockValue ? `<div class="why">${inr(x.stockValue)}</div>` : ''}` : '<span class="muted">made</span>'}</td><td class="small">${ESC(x.why.join('; ') || (x.t === 'C' ? 'no rule puts it in A or B' : ''))}</td>
            <td><select data-pin="${ESC(k)}" aria-label="Pin ${ESC(x.name)}"><option value="">${p ? `pinned ${p.tier}` : 'no pin'}</option>${p ? '<option value="clear">clear pin</option>' : ''}<option value="A">pin to A</option><option value="B">pin to B</option><option value="C">pin to C</option><option value="retire">retire</option></select></td></tr>`; }).join('')}
        </tbody></table></div>${its.length > S.n ? `<p><button type="button" class="btn" id="smore">Show ${num(Math.min(100, its.length - S.n))} more of ${num(its.length)}</button></p>` : ''}`;
      box.querySelector('[data-seg="st"]').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) { S.t = b.dataset.k; S.n = 100; result(); } };
      const f = box.querySelector('#sq'); f.oninput = () => { S.q = f.value; clearTimeout(f.t); f.t = setTimeout(() => result().then(() => { const g = box.querySelector('#sq'); g.focus(); g.setSelectionRange(g.value.length, g.value.length); }), 300); };
      box.querySelector('#sstk').onchange = (e) => { S.stock = e.target.value; S.n = 100; result(); };
      const more = box.querySelector('#smore'); if (more) more.onclick = () => { S.n += 100; drawItems(r); };
      box.querySelectorAll('[data-pin]').forEach((sel) => { sel.onchange = () => { const k = sel.dataset.pin, v = sel.value; if (!v) return; if (v === 'clear') delete S.pins[k]; else { const reason = window.prompt('Why this pin? It is kept with the pin.', '') ?? ''; S.pins[k] = { tier: v, reason, by: S.me || null, at: new Date().toISOString() }; } changed(); }; });
    }
    await result();
  }

  // ---------- Compare
  async function compare(m, H) {
    if (S.sel.length < 2) { m.innerHTML = `${head('sim-compare', 'Compare')}<p class="muted">Tick two to four scenarios on <a href="#sim-home" data-go="sim-home">Scenarios</a>.</p>`; return; }
    const d = await api(`/api/sim/compare?ids=${S.sel.join(',')}`), ss = d.scenarios, B = S.brand === 'DC' ? 'DC' : 'HL';
    const row = (label, f) => `<tr><th scope="row">${label}</th>${ss.map((s) => `<td class="n">${f(s)}</td>`).join('')}</tr>`;
    const moved = d.moved.filter((x) => x.brand === B);
    m.innerHTML = `${head('sim-compare', 'Compare')}
      <div class="tw"><table class="r2pt"><thead><tr><th></th>${ss.map((s) => `<th class="n">${ESC(s.name)}<div class="why">${ESC(s.author)}</div></th>`).join('')}</tr></thead><tbody>
        ${['HL', 'DC'].map((b) => `${row(`<b>${BR[b]}</b>: items in A`, (s) => `<b>${num(s.brands[b].totals.A)}</b> <span class="muted small">B ${num(s.brands[b].totals.B)}</span>`)}${row('Homes in full by A', (s) => pc(s.brands[b].served.A.n / s.brands[b].homes))}${row('By A and B', (s) => pc(s.brands[b].served.AB.n / s.brands[b].homes))}${row('Goals', (s) => goalChips(s.brands[b].goals))}`).join('')}
        ${row('<b>Shared core</b> in A', (s) => (s.shared.on ? num(s.shared.lists.reduce((a, l) => a + l.A, 0)) : 'off'))}
        ${ss[0].stocking ? `${row('<b>Stocking</b>: move to MSL', (s) => num(s.stocking?.toMSL.n))}${row('MSL stock outside A', (s) => inr((s.stocking?.release.valueB ?? 0) + (s.stocking?.release.valueC ?? 0)))}` : ''}
      </tbody></table></div>
      <div class="flt"><div class="seg" id="cview">${[['HL', 'HomeLane'], ['DC', 'DesignCafe']].map(([k, l]) => `<button type="button" data-v="${k}" aria-pressed="${B === k}">${l}</button>`).join('')}</div></div>
      <h3 class="sec">${ESC(ss[0].name)} against ${ESC(ss[1].name)}, ${BR[B]}: ${num(d.movedCount[B])} items placed differently</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th>List</th><th>Moves</th></tr></thead><tbody>${Object.entries(d.moves[B]).map(([l, mv]) => `<tr><td>${ESC(ss[0].lists[B].find((x) => x.id === l)?.label ?? l)}</td><td class="small">${Object.entries(mv).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k.replace('>', ' to ').replace(/T/g, 'tail').replace(/X/g, 'retired').replace(/-/g, 'none')}: ${num(v)}`).join(' · ')}</td></tr>`).join('')}</tbody></table></div>
      <div class="tw"><table class="r2pt"><thead><tr><th>Item</th><th class="n">Homes</th><th>In ${ESC(ss[0].name)}</th><th>In ${ESC(ss[1].name)}</th></tr></thead><tbody>
        ${moved.slice(0, 200).map((x) => `<tr><td${x.module ? ` class="click" data-mv="${x.module}"` : ''}><b>${ESC(x.name)}</b><div class="why">${ESC(ss[0].lists[B].find((l) => l.id === x.list)?.label ?? x.list)}${x.sub ? ` · ${ESC(x.sub)}` : ''}</div></td><td class="n">${num(x.homes)}</td><td class="small">${chip(x.from)} ${ESC(x.whyFrom.join('; '))}</td><td class="small">${chip(x.to)} ${ESC(x.whyTo.join('; '))}</td></tr>`).join('')}
      </tbody></table></div>`;
    m.querySelector('#cview').onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; S.brand = b.dataset.v; store.set('atom.sim.brand', S.brand); compare(m, H); };
  }

  async function render(id, m, H) {
    try { if (id === 'sim-home') await home(m, H); else if (id === 'sim-edit') await edit(m, H); else await compare(m, H); }
    catch (e) { m.innerHTML = `${head(id, 'Scenarios')}<p class="err">${ESC(e.message)}</p>`; }
    m.querySelectorAll('.ytabs [data-go], p [data-go]').forEach((el) => { el.onclick = (e) => { e.preventDefault(); H.go(el.dataset.go); }; });
  }
  window.Studio = { owns: (id) => PAGES.some(([p]) => p === id), nav: () => PAGES, render, api, ESC, num, pc, inr, chip };
})();
