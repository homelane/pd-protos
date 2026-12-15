// Project Atom: the pages around the scenarios (PD, 1 Dec 2026: "I like this new structure"): the Overview (last year and the
// catalogue a scenario makes), How we decide (the three parameters, the Brand Key, the principles), the Catalogue (each
// brand's A, B and C and the shared core, from one scenario, with a download) and the Archive (every earlier page, one link
// away). A, B and C are worked out only in the scenarios (src/solver.mjs); these pages read them. The scenario shown is the
// one picked here, remembered by the browser; first the latest shared one, else the platform's rules.
(() => {
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
  const pc = (x) => (x == null || !Number.isFinite(x) ? '' : x >= 0.995 ? '100%' : x > 0 && x < 0.01 ? '<1%' : `${Math.round(x * 100)}%`);
  const inr = (v) => (v == null ? '' : v >= 1e7 ? `₹${(v / 1e7).toFixed(v >= 1e9 ? 0 : 2)}Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(1)}L` : `₹${num(v)}`);
  const qty = (q, u) => `${q >= 1e5 ? `${(q / 1e5).toFixed(1)} lakh` : num(q)}${u ? ` ${ESC(u)}` : ''}`;
  const chip = (t) => (t ? `<span class="abc ${t === 'T' || t === 'X' ? 'C' : t}">${t === 'T' ? 'T' : t === 'X' ? '×' : t}</span>` : '');
  const BR = { HL: 'HomeLane', DC: 'DesignCafe', both: 'Both brands', shared: 'Shared core' };
  const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const api = async (u, o) => { const r = await fetch(u, o), d = await r.json(); if (!r.ok) throw new Error(d.error ?? r.statusText); return d; };
  const post = (u, b) => api(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  const S = { sc: store.get('atom.cat.sc', ''), brand: store.get('atom.cat.brand', 'HL'), list: null, t: 'A', n: 100, meta: null };
  const how = (html) => `<details class="cut"><summary class="small">How this is worked out</summary><div class="small">${html}</div></details>`;
  const PAGES = [['start', 'Overview'], ['decide', 'How we decide'], ['catalogue-out', 'From a scenario'], ['archive', 'Everything else']];

  // ---------- the scenario a page reads
  async function scenarios() { const [M, L] = await Promise.all([S.meta ??= api('/api/sim/meta'), api('/api/sim/scenarios')]); S.meta = M; return { M, list: L.scenarios }; }
  const pickId = (list) => (S.sc && (S.sc === 'default' || list.some((s) => s.id === S.sc)) ? S.sc : list.find((s) => s.status === 'shared')?.id ?? 'default');
  async function resultOf(id, M, q = {}) {
    if (id === 'default') return post('/api/sim/run', { rules: M.defaults, pins: {}, ...q });
    const d = await api(`/api/sim/scenarios/${id}`);
    if (!q.list) return d.result;
    const it = await api(`/api/sim/items?id=${id}&list=${encodeURIComponent(q.list)}&brand=${q.brand}&t=${q.t ?? 'all'}`);
    return { ...d.result, items: it.items };
  }
  const picker = (list, id) => `<label class="small">Scenario <select id="osc">${[['default', "The platform's rules"], ...list.map((s) => [s.id, `${s.name} (${s.author}${s.status === 'shared' ? ', shared' : ''})`])].map(([v, l]) => `<option value="${ESC(v)}"${v === id ? ' selected' : ''}>${ESC(l)}</option>`).join('')}</select></label>`;
  const bindPicker = (m, again) => { const s = m.querySelector('#osc'); if (s) s.onchange = () => { S.sc = s.value; store.set('atom.cat.sc', S.sc); again(); }; };

  // ---------- Overview
  async function start(m, H) {
    const [{ M, list }, Y] = await Promise.all([scenarios(), api('/api/year')]), id = pickId(list), r = await resultOf(id, M), o = Y.overview;
    const brandCard = (b) => { const B = r.brands[b]; return `<div class="dcard ${b === 'HL' ? 'a' : 'b'}"><h4>${BR[b]}: catalogue A</h4><div class="big">${num(B.totals.A)}</div><p>items. Builds ${pc(B.served.A.n / B.homes)} of last year's ${num(B.homes)} homes in full; A and B ${pc(B.served.AB.n / B.homes)}</p></div>`; };
    m.innerHTML = `<div class="crumb">Overview</div><h2 class="pg">Project Atom</h2>
      <h3 class="sec">Last year</h3>
      <div class="dcards">
        <div class="dcard c"><h4>Homes to R2P</h4><div class="big">${num(o.homes.all)}</div><p>HomeLane ${num(o.homes.HL)}, DesignCafe ${num(o.homes.DC)}</p></div>
        <div class="dcard c"><h4>Orders</h4><div class="big">${inr(o.order.HL.sum + o.order.DC.sum)}</div><p>median HomeLane ${inr(o.order.HL.median)}, DesignCafe ${inr(o.order.DC.median)}</p></div>
        <div class="dcard c"><h4>Homes with a kitchen</h4><div class="big">${num(o.spacesInHomes.Kitchen.all)}</div><p>bedrooms in ${num(o.spacesInHomes.Bedroom.all)}, living in ${num(o.spacesInHomes.Living.all)}</p></div>
        <div class="dcard c"><h4>Modules a home</h4><div class="big">${num(o.modulesPerHome.all?.median ?? o.modulesPerHome.HL.median)}</div><p>median; ${num(o.modulesPerHome.HL.sum + o.modulesPerHome.DC.sum)} in all</p></div>
      </div>
      <h3 class="sec">The catalogue</h3>
      <div class="flt">${picker(list, id)} <a href="#cat-abc" data-go="cat-abc" class="small">Open the working catalogue</a> · <a href="#catalogue-out" data-go="catalogue-out" class="small">this scenario's catalogue</a></div>
      <div class="dcards">${brandCard('HL')}${brandCard('DC')}
        <div class="dcard c"><h4>Shared core</h4><div class="big">${r.shared.on ? num(r.shared.lists.reduce((s, l) => s + l.A, 0)) : 'off'}</div><p>parts nobody sees, one spec for both brands</p></div>
        ${r.stocking ? `<div class="dcard c"><h4>Stocking</h4><div class="big">${num(r.stocking.toMSL.n)}</div><p>A items to move to MSL${r.stocking.toMSL.hl != null ? ` (HomeLane ${num(r.stocking.toMSL.hl)}, DesignCafe ${num(r.stocking.toMSL.dc)}${r.stocking.toMSL.both ? `, ${num(r.stocking.toMSL.both)} of them for both` : ''})` : ''}; ${inr(r.stocking.release.valueB + r.stocking.release.valueC)} of HomeLane's MSL stock sits outside A${r.stocking.release.dc ? `, and ${num(r.stocking.release.dc.n)} of DesignCafe's MSL items sit outside its A` : ''}</p></div>` : ''}
      </div>
      <h3 class="sec">How we decide</h3>
      <div class="dcards">${M.parameters.map((p) => `<div class="dcard c click" data-go="decide"><h4>${ESC(p.name)}</h4><p>${ESC(p.what)}</p></div>`).join('')}</div>`;
    bindPicker(m, () => start(m, H));
  }

  // ---------- How we decide
  async function decide(m) {
    const E = await api('/api/sim/ethos'), PN = Object.fromEntries(E.parameters.map((p) => [p.id, p.name]));
    m.innerHTML = `<div class="crumb">Overview</div><h2 class="pg">How we decide</h2>
      <div class="dcards">${E.parameters.map((p) => `<div class="dcard c"><h4>${ESC(p.name)}</h4><p>${ESC(p.what)}</p></div>`).join('')}</div>
      <h3 class="sec">The Brand Key</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th></th><th>HomeLane</th><th>DesignCafe</th><th>What it means for the catalogue</th></tr></thead><tbody>
        ${E.brandKey.rows.map((r) => `<tr><td><b>${ESC(r[0])}</b></td><td class="small">${ESC(r[1])}</td><td class="small">${ESC(r[2])}</td><td class="small">${ESC(r[3])}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="small muted">${ESC(E.brandKey.source)}.</p>
      <h3 class="sec">The principles</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th>Principle</th><th>Brand</th><th>What it does</th><th>Reaches</th></tr></thead><tbody>
        ${E.principles.map((p) => `<tr><td><b>${ESC(p.line)}</b><div class="why">${ESC(PN[p.param])}</div></td><td class="small">${BR[p.brand]}</td><td class="small">${ESC(p.does)}</td><td class="small">${p.reaches.map((x) => `${num(x.items)} ${ESC(x.what)}`).join('<br>')}</td></tr>`).join('')}
      </tbody></table></div>
      ${how(`${ESC(E.note)} Each principle is a rule in every scenario, on by default, and can be switched off or added in a scenario's workspace. Every item a principle moves carries the principle in its reasons. Market availability is left out until we have data on it.`)}`;
  }

  // ---------- the Catalogue: each brand's A, B and C, and the shared core
  async function catalogue(m, H) {
    const { M, list } = await scenarios(), id = pickId(list), sh = S.brand === 'shared';
    const r0 = await resultOf(id, M), lists = sh ? r0.shared.lists : r0.brands[S.brand].lists.filter((l) => l.items);
    if (!S.list || !lists.some((l) => l.id === S.list)) S.list = lists.find((l) => l.id === 'laminates')?.id ?? lists[0]?.id;
    const r = S.list ? await resultOf(id, M, { list: S.list, brand: S.brand, t: 'all' }) : r0, its = (r.items ?? []).filter((x) => S.t === 'all' || x.t === S.t);
    const B = sh ? null : r0.brands[S.brand], L = lists.find((l) => l.id === S.list);
    m.innerHTML = `<div class="crumb">Catalogue</div><h2 class="pg">From a scenario</h2>
      <div class="flt">${picker(list, id)} <div class="seg" id="obr">${['HL', 'DC', 'shared'].map((b) => `<button type="button" data-b="${b}" aria-pressed="${S.brand === b}">${BR[b]}</button>`).join('')}</div> <button type="button" class="btn" id="ocsv">Download ${ESC(BR[S.brand])} (CSV)</button> <span class="small muted" id="omsg"></span></div>
      ${sh ? (r0.shared.on ? '' : '<p class="muted">One spec is off in this scenario.</p>') : `<div class="dcards"><div class="dcard a"><h4>A</h4><div class="big">${num(B.totals.A)}</div><p>items; ${pc(B.served.A.n / B.homes)} of homes built in full</p></div><div class="dcard b"><h4>B</h4><div class="big">${num(B.totals.B)}</div><p>items; with A, ${pc(B.served.AB.n / B.homes)} of homes</p></div><div class="dcard c"><h4>C and the tail</h4><div class="big">${num(B.totals.C + B.totals.tail)}</div><p>items, made or bought to order</p></div></div>`}
      <div class="tw"><table class="r2pt"><thead><tr><th>List</th><th class="n">A</th><th class="n">B</th><th class="n">C and tail</th>${sh ? '' : '<th class="n">Units in A</th>'}</tr></thead><tbody>
        ${lists.map((l) => `<tr class="click${S.list === l.id ? ' ysel' : ''}" data-l="${l.id}"><td><b>${ESC(l.label)}</b></td><td class="n"><b>${num(l.A)}</b></td><td class="n">${num(l.B)}</td><td class="n">${num(l.C + (l.tail ?? l.T ?? 0))}</td>${sh ? '' : `<td class="n">${pc(l.unitsA)}</td>`}</tr>`).join('')}
      </tbody></table></div>
      ${L ? `<h3 class="sec">${ESC(L.label)}</h3>
      <div class="flt"><div class="seg" id="ot">${[['A', 'A'], ['B', 'B'], ['C', 'C'], ['T', 'Tail'], ['all', 'Every item']].map(([k, l]) => `<button type="button" data-t="${k}" aria-pressed="${S.t === k}">${l}</button>`).join('')}</div></div>
      <div class="tw"><table class="r2pt"><thead><tr><th></th><th>Item</th><th class="n">Homes</th><th class="n">Units</th><th>Why</th></tr></thead><tbody>
        ${its.slice(0, S.n).map((x) => `<tr><td>${chip(x.t)}</td><td${x.module ? ` class="click" data-mv="${x.module}"` : ''}><b>${ESC(x.name)}</b>${x.sub ? `<div class="why">${ESC(x.sub)}</div>` : ''}</td><td class="n">${num(x.homes)}</td><td class="n">${qty(x.units, x.unit)}</td><td class="small">${ESC(x.why[0] ?? '')}${x.why.length > 1 ? ` <span class="muted">+${x.why.length - 1}</span>` : ''}</td></tr>`).join('')}
      </tbody></table></div>${its.length > S.n ? `<p><button type="button" class="btn" id="omore">Show more of ${num(its.length)}</button></p>` : ''}` : ''}
      ${how('A, B and C come from the scenario picked above, each brand solved on its own homes; the shared core is the parts nobody sees, one spec for both brands. Why gives the first reason; the scenario\'s workspace shows them all and lets you change the rules.')}`;
    bindPicker(m, () => catalogue(m, H));
    m.querySelector('#obr').onclick = (e) => { const b = e.target.closest('[data-b]'); if (!b) return; S.brand = b.dataset.b; store.set('atom.cat.brand', S.brand); S.list = null; catalogue(m, H); };
    m.querySelectorAll('[data-l]').forEach((el) => { el.onclick = () => { S.list = el.dataset.l; S.n = 100; catalogue(m, H); }; });
    m.querySelector('#ot')?.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; S.t = b.dataset.t; S.n = 100; catalogue(m, H); });
    const more = m.querySelector('#omore'); if (more) more.onclick = () => { S.n += 200; catalogue(m, H); };
    m.querySelector('#ocsv').onclick = async () => {
      const msg = m.querySelector('#omsg'); msg.textContent = 'Preparing…';
      try {
        const rows = [['Brand', 'List', 'Tier', 'Item', 'Detail', 'Homes', 'Units', 'Unit', 'Stocked as', 'Why']];
        for (const l of lists) { const x = await resultOf(id, M, { list: l.id, brand: S.brand, t: 'all' }); for (const it of x.items) rows.push([BR[S.brand], l.label, it.t, it.name, it.sub ?? '', it.homes, Math.round(it.units * 100) / 100, it.unit ?? '', it.stock ?? '', it.why.join('; ')]); }
        const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'), a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `atom-${S.brand}-${id === 'default' ? 'platform' : id}.csv`; a.click(); msg.textContent = `${num(rows.length - 1)} items.`;
      } catch (e) { msg.textContent = e.message; }
    };
  }

  // ---------- the Archive: every earlier page, one link away
  const ARCHIVE = [
    ['Earlier A, B and C (fixed lines, before the scenarios)', [['dashboard', 'The dashboard'], ['year-lines', "Last year's A, B and C"], ['use', 'Utilisation'], ['use-boards', 'Utilisation: Boards'], ['use-prelam', 'Utilisation: Prelam boards'], ['use-laminates', 'Utilisation: Laminates and finishes'], ['use-structures', 'Utilisation: Structures'], ['use-inners', 'Utilisation: Inners'], ['use-facades', 'Utilisation: Facades'], ['use-combinations', 'Utilisation: Modules'], ['use-panels', 'Utilisation: Panels and parts'], ['catalogue-abc', 'The catalogue: A, B and C'], ['sim', 'Cut simulator']]],
    ['The recommendation and calls', [['catalogue', 'The catalogue, by brand'], ['modsys', 'The module system'], ['why', 'Why these decisions'], ['abc', 'Stock and offer'], ['calls', 'Final calls'], ['rules', 'Rules and principles'], ['equiv', 'Same look, another maker']]],
    ['Modules', [['kit', 'The module kit: lines and 3D'], ['config', 'The configurator'], ['mod-kitchen', 'Boxes: kitchen'], ['mod-wardrobes', 'Boxes: wardrobes, lofts, storage'], ['mod-other', 'Boxes: beds and the rest'], ['mod-materials', 'Materials on quotes'], ['mod-principles', 'Construction principles'], ['mod-quotes', 'Quotes, 12 months'], ['mod-pricing', 'Pricing and margins']]],
    ['Input calls', [['dec-boards', 'Boards'], ['dec-prelam', 'Prelam'], ['carcass', 'Carcass colours'], ['dec-shades', 'Laminates and finishes'], ['dec-edgebands', 'Edge bands'], ['dec-handles', 'Handles'], ['dec-hardware', 'Hardware'], ['dec-accessories', 'Accessories'], ['dec-glass', 'Glass and legs']]],
    ["The category team's artifact", [['summary', 'Its view'], ['logic', 'Its logic'], ['modules', 'Its modules'], ['structures', 'Its structures'], ['overview', 'The story in numbers'], ['r2p', 'Materials on R2P projects, by brand']]],
    ['The baseline', [['loops', 'Loops and review'], ['disabled', 'Disabled']]],
  ];
  function archive(m) {
    m.innerHTML = `<div class="crumb">Archive</div><h2 class="pg">Everything else</h2>
      ${ARCHIVE.map(([h, l]) => `<h3 class="sec">${ESC(h)}</h3><div class="flt">${l.map(([id, lab]) => `<a href="#${id}" data-go="${id}" class="btn">${ESC(lab)}</a>`).join(' ')}</div>`).join('')}`;
  }

  async function render(id, m, H) {
    try { if (id === 'start') await start(m, H); else if (id === 'decide') await decide(m, H); else if (id === 'catalogue-out') await catalogue(m, H); else archive(m, H); }
    catch (e) { m.innerHTML = `<p class="err">${ESC(e.message)}</p>`; }
    m.querySelectorAll('[data-go]').forEach((el) => { el.onclick = (e) => { e.preventDefault(); H.go(el.dataset.go); }; });
  }
  window.Outcome = { owns: (id) => PAGES.some(([p]) => p === id), render };
})();
