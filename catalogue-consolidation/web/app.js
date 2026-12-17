// Catalogue Consolidation: the page (PD, 27 Nov 2026: "using the front that the artefact has, we build a click-through
// system that helps us understand what we are looking to keep, what we are discontinuing, and what the logic of that is").
// Summary → a group → an item, each item opening a drawer with its decision, the logic step by step and the evidence.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n == null || isNaN(n) ? 'n/a' : Math.round(n).toLocaleString('en-IN'));
  const rs = (n) => (n == null ? 'n/a' : `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: n < 10 ? 2 : 0 })}`);
  const pctc = (a, b) => (a == null || !b ? '' : `${a >= b ? '+' : ''}${((a / b - 1) * 100).toFixed(Math.abs(a / b - 1) < 0.1 ? 1 : 0)}%`);
  const BR = { H: 'HomeLane', C: 'DesignCafe' };
  const VERDICTS = ['Keep', 'Merge', 'Cross-list', 'Review', 'Close to new designs', 'Discontinue', 'Discontinued'];
  const vcls = (v) => (v ?? '').split(' ')[0];
  const tag = (v, big) => (v ? `<span class="tag v-${vcls(v)}${big ? ' verd' : ''}">${esc(v)}</span>` : '<span class="muted small">n/a</span>');
  let D = null, SCEN = 'rec', CUR = 'catalogue';
  const F = { brand: 'all', verdict: 'all', sub: 'all', q: '', shown: 0, mbrand: 'all', mverdict: 'all', mkind: 'all', mq: '', mA: false, mshown: 0 };

  const sidesOf = (g) => D.items.filter((i) => !g || i.g === g).flatMap((i) => Object.entries(i.sides).map(([b, s]) => ({ i, b, s, d: s.dec[SCEN] })));
  const count = (rows) => { const c = Object.fromEntries(VERDICTS.map((v) => [v, 0])); for (const r of rows) if (r.d?.verdict) c[r.d.verdict] = (c[r.d.verdict] ?? 0) + 1; return c; };
  const vbar = (c, onclick) => { const tot = VERDICTS.reduce((s, v) => s + (c[v] ?? 0), 0) || 1; return `<div class="vb">${VERDICTS.filter((v) => c[v]).map((v) => `<span class="c-${vcls(v)}" style="width:${(100 * c[v]) / tot}%" data-v="${esc(v)}" ${onclick ? `data-go="${onclick}"` : ''} title="${esc(v)}: ${fmt(c[v])}">${c[v] / tot > 0.06 ? fmt(c[v]) : ''}</span>`).join('')}</div>`; };
  const key = () => `<div class="key">${VERDICTS.map((v) => `<span><i class="c-${vcls(v)}"></i>${esc(v)}</span>`).join('')}</div>`;
  const kpi = (v, l, c = '') => `<div class="kpi ${c}"><div class="v">${v}</div><div class="l">${l}</div></div>`;

  // ---------- navigation (PD, 28 Nov 2026: the flow built around the recommendation): the recommendation, the areas to
  // decide, the evidence, the detail, then the artifact's own view; the working tools at the foot
  const NAV = () => {
    const A = window.Atom?.nav();
    if (!A) return [['Overview', [['summary', 'Summary'], ['logic', 'The logic']]], ['Modules', [['modules', 'Modules'], ['structures', 'Structures']]]];
    // PD, 29 Nov 2026: "put all of the details behind the system, but what we expose at the front is basically the
    // results": the recommended catalogues and the module system in front; tuning, deciding and the evidence fold away
    const fold = true;
    // PD, 29 Nov 2026: "We need a smaller layout ... the utilisation of total quantum and the number of projects as the
    // primary factors ... from each list of modules, laminates, boards, and prelam ... category A, category B, and category
    // C ... it should automatically start flowing into the actual catalogues ... Everything else, let's just put on hold."
    // In front: utilisation and the catalogue it makes; every other page folds under On hold, each still reachable
    // PD, 1 Dec 2026: "I like this new structure": what we did last year, the scenarios that make A, B and C (each brand
    // apart, on utilisation, ethos and running with the minimum), the catalogue they make; every earlier page in the Archive
    if (window.Outcome) return [
      ['Overview', [['start', 'Overview'], ['decide', 'How we decide']]],
      ...(window.Ask ? [['Ask Atom', window.Ask.nav()]] : []),
      ['Last year', [['year-overview', 'Homes and orders'], ['year-modules', 'Modules by room'], ['year-sizes', 'Standard and made to measure'], ['year-materials', 'Materials']]],
      // PD, 6 Dec 2026: budget by room, read by scope of work, BHK, city and size; homes like a new one (web/budgets.js)
      ...(window.Budgets ? [['Room budgets', window.Budgets.nav()]] : []),
      ...(window.Rooms ? [['Room kits', window.Rooms.nav()]] : []),
      ...(window.Studio ? [['Scenarios', window.Studio.nav()]] : []),
      ['Catalogue', [['cat-abc', 'A, B and C'], ['catalogue-out', 'From a scenario']]],
      // PD, 3 Dec 2026: every base unit on one page, those that look alike bundled together (web/baseunits.js)
      ...(window.BaseUnits ? [['Modules', window.BaseUnits.nav()]] : []),
      ...(window.Tools ? [['Tools', window.Tools.nav()]] : []),
      ['Archive', [['archive', 'Everything else']]],
    ];
    if (window.Use) return [
      // the dashboard first (PD, 29 Nov 2026: "an overarching dashboard ... what's at stake here")
      ...(window.Dash ? [['Overview', window.Dash.nav()]] : []),
      // last year's R2P from the stored quotes (PD, 30 Nov 2026: "the last year's R2P data ... let's select the subtab for it")
      // the scenario simulator (PD, 30 Nov 2026: "build a scenario and compare other scenarios created by others")
      ...(window.Studio ? [['Simulator', window.Studio.nav()]] : []),
      ...(window.Year ? [["Last year's R2P", window.Year.nav()]] : []),
      ['Utilisation', window.Use.nav()],
      ['The catalogue', [['catalogue-abc', 'A, B and C']]],
      // the tools, apart from the analysis (PD, 29 Nov 2026: "These are all tools and need to be outside of the core analysis")
      ...(window.Tools ? [['Tools', window.Tools.nav()]] : []),
      ['On hold', [['catalogue', 'The catalogue, by brand'], ['modsys', 'The module system'], ['why', 'Why these decisions'], ['abc', 'Stock and offer'], ['kit', 'The module kit: lines and 3D'], ['config', 'The configurator'], ['equiv', 'Same look, another maker'], ['calls', 'Final calls'], ...window.Use.hold(),
        ['rules', 'Rules and principles'], ['sim', 'Cut simulator'], ['mod-kitchen', 'Boxes: kitchen'], ['mod-wardrobes', 'Boxes: wardrobes, lofts, storage'], ['mod-other', 'Boxes: beds and the rest'], ['mod-materials', 'Materials on quotes'], ['mod-principles', 'Construction principles'], ['summary', "The artifact's view"], ['logic', "The artifact's logic"], ['modules', "The artifact's modules"], ['structures', "The artifact's structures"], ['overview', 'The story in numbers'], ['mod-quotes', 'Quotes, 12 months'], ['r2p', 'Materials on R2P projects, by brand'], ['mod-pricing', 'Pricing and margins'], ...A.ins.map(([id, l]) => [id, `Input calls: ${l}`])], fold],
    ];
    return [
      ['The recommendation', [['catalogue', 'The catalogue'], ['modsys', 'The module system'], ['why', 'Why these decisions']]],
      ['Tune and decide', [['abc', 'Stock and offer'], ['kit', 'The module kit: lines and 3D'], ['config', 'The configurator'], ['equiv', 'Same look, another maker'], ['calls', 'Final calls']], fold],
      ['The evidence', [['r2p', 'Materials on R2P projects']], fold],
      ['Working', [['rules', 'Rules and principles'], ['sim', 'Cut simulator'], ['mod-kitchen', 'Boxes: kitchen'], ['mod-wardrobes', 'Boxes: wardrobes, lofts, storage'], ['mod-other', 'Boxes: beds and the rest'], ['mod-materials', 'Materials on quotes'], ['mod-principles', 'Construction principles'], ['summary', "The artifact's view"], ['logic', "The artifact's logic"], ['modules', "The artifact's modules"], ['structures', "The artifact's structures"], ['overview', 'The story in numbers'], ['mod-quotes', 'Quotes, 12 months'], ['r2p', 'Materials on R2P projects, by brand'], ['mod-pricing', 'Pricing and margins'], ...A.ins.map(([id, l]) => [id, `Input calls: ${l}`])]],
    ];
  };
  function buildNav() {
    // the working tools fold away unless one of them is open
    const navHtml = (l) => l.map(([id, lab]) => { const g = id.startsWith('g-') ? id.slice(2) : null; const n = g ? count(sidesOf(g)).Discontinue : id === 'modules' ? D.modules.filter((m) => m.verdict === 'Discontinue').length : null; return `<button type="button" data-nav="${id}"${id === CUR ? ' aria-current="page"' : ''}>${esc(lab)}${n != null ? `<span class="ov" title="to discontinue">${fmt(n)}</span>` : ''}</button>`; }).join('');
    const parts = NAV(), FOLD = parts.some(([h]) => h === 'On hold') ? 'On hold' : 'Working', work = parts.find(([h]) => h === FOLD);
    if (work) {
      const folded = (h, l, extra = '') => `<details class="navwork"${l.some(([id]) => id === CUR) || (h === FOLD && ['loops', 'disabled'].includes(CUR)) ? ' open' : ''}><summary><h5>${esc(h)}</h5></summary>${navHtml(l)}${extra}</details>`;
      $('#side').innerHTML = parts.map(([h, l, f]) => (h === FOLD ? folded(h, l, window.Baseline ? navHtml([['loops', 'Loops and review'], ['disabled', 'Disabled']]) : '') : f ? folded(h, l) : `<h5>${esc(h)}</h5>${navHtml(l)}`)).join('');
      return;
    }
    $('#side').innerHTML = NAV().map(([h, l]) => `<h5>${esc(h)}</h5>${l.map(([id, lab]) => { const g = id.startsWith('g-') ? id.slice(2) : null; const n = g ? count(sidesOf(g)).Discontinue : id === 'modules' ? D.modules.filter((m) => m.verdict === 'Discontinue').length : null; return `<button type="button" data-nav="${id}"${id === CUR ? ' aria-current="page"' : ''}>${esc(lab)}${n != null ? `<span class="ov" title="to discontinue">${fmt(n)}</span>` : ''}</button>`; }).join('')}`).join('')
      + (window.Baseline && !window.Outcome ? `<div class="navfoot">${[['loops', 'Loops and review'], ['disabled', 'Disabled']].map(([id, l]) => `<button type="button" data-nav="${id}"${CUR === id ? ' aria-current="page"' : ''}>${l}</button>`).join('')}</div>` : '');
  }
  $('#side').addEventListener('click', (e) => { const b = e.target.closest('[data-nav]'); if (b) { go(b.dataset.nav); $('#side').classList.remove('open'); } });
  $('#menuBtn').addEventListener('click', () => $('#side').classList.toggle('open'));
  function go(id, keep) {
    CUR = id; if (!keep) { Object.assign(F, { brand: 'all', verdict: 'all', sub: 'all', q: '', mverdict: 'all', mbrand: 'all', mkind: 'all', mq: '', mA: false }); window.Atom?.reset(); window.Use?.reset(); }
    try { history.replaceState(null, '', `#${id}`); } catch {}
    buildNav(); render(); window.scrollTo(0, 0);
  }
  function render() {
    const m = $('#main');
    // the scenario switch belongs to the artifact's own pages; the recommendation pages are the recommendation
    const sel = document.querySelector('.scenSel'); if (sel) sel.hidden = !(['summary', 'logic', 'modules', 'structures'].includes(CUR) || CUR.startsWith('g-'));
    if (window.Budgets?.owns(CUR)) { window.Budgets.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }); return; }
    if (window.BaseUnits?.owns(CUR)) { window.BaseUnits.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }).catch((e) => { m.innerHTML = `<p class="err">${esc(e.message)}</p>`; }); return; }
    if (window.Catalogue?.owns(CUR)) { window.Catalogue.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }); return; }
    if (window.Ask?.owns(CUR)) { window.Ask.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }); return; }
    if (window.Rooms?.owns(CUR)) { window.Rooms.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }); return; }
    if (window.Desk?.owns(CUR)) { window.Desk.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }); return; }
    if (window.Outcome?.owns(CUR)) { window.Outcome.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }); return; }
    if (window.Configurator?.owns(CUR)) { window.Configurator.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }); return; }
    if (window.Atom?.owns(CUR)) { window.Atom.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }); return; }
    if (window.Kit?.owns(CUR)) { window.Kit.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }).catch((e) => { m.innerHTML = `<p class="err">${esc(e.message)}</p>`; }); return; }
    if (window.Sim?.owns(CUR)) { window.Sim.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }); return; }
    if (window.Studio?.owns(CUR)) { window.Studio.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }); return; }
    if (window.Year?.owns(CUR)) { window.Year.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }); return; }
    if (window.Dash?.owns(CUR)) { window.Dash.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }).catch((e) => { m.innerHTML = `<p class="err">${esc(e.message)}</p>`; }); return; }
    if (window.Tools?.owns(CUR)) { window.Tools.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }).catch((e) => { m.innerHTML = `<p class="err">${esc(e.message)}</p>`; }); return; }
    if (window.Use?.owns(CUR)) { window.Use.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }).catch((e) => { m.innerHTML = `<p class="err">${esc(e.message)}</p>`; }); return; }
    if (window.R2P?.owns(CUR)) { window.R2P.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }).catch((e) => { m.innerHTML = `<p class="err">${esc(e.message)}</p>`; }); return; }
    if (window.Baseline?.owns(CUR)) { window.Baseline.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }); return; }
    if (window.Modules?.owns(CUR)) { window.Modules.render(CUR, m, { esc, fmt, rs, kpi, openDrawer, go }); return; }
    if (CUR === 'summary') summary(m); else if (CUR === 'logic') logic(m); else if (CUR === 'modules') modules(m); else if (CUR === 'structures') structuresPage(m); else if (CUR.startsWith('g-')) group(m, CUR.slice(2)); else summary(m);
    m.insertAdjacentHTML('beforeend', sources());
    m.querySelectorAll('[data-go]').forEach((el) => el.addEventListener('click', (e) => { const [id, b, v] = el.dataset.go.split('|'); const vv = e.target.closest('[data-v]')?.dataset.v ?? v; if (id === 'modules') { go('modules'); Object.assign(F, { mbrand: b ?? 'all', mverdict: vv ?? 'all' }); render(); } else { go(id); Object.assign(F, { brand: b ?? 'all', verdict: vv ?? 'all' }); render(); } }));
  }
  const sources = () => `<div class="srcs"><b>Sources</b><ul>${Object.entries(D.sources).map(([k, v]) => `<li><b>${esc({ artifact: 'Supply and the scenario rules', demand: 'Demand', catalogue: 'Catalogue', cost: 'Input costs', modules: 'Modules' }[k] ?? k)}:</b> ${esc(v)}</li>`).join('')}</ul>Scenario shown: ${esc(D.scenarios.find(([k]) => k === SCEN)[1])}. Every decision is a proposal: the Category team makes each switch, through the impact check.</div>`;

  // ---------- Summary
  function summary(m) {
    const all = sidesOf(), H = all.filter((r) => r.b === 'H'), C = all.filter((r) => r.b === 'C'), cH = count(H), cC = count(C);
    const changed = all.filter((r) => r.d && r.d.tests.some((t) => t.t === 'Demand overrides' || t.t === 'In flight'));
    const mods = D.modules.filter((x) => x.status === 'live'), cm = (g) => count(mods.filter((x) => x.group === g).map((x) => ({ d: { verdict: x.verdict } })));
    m.innerHTML = `<h2 class="pg">What we keep, and what we discontinue</h2>
      <p class="lede">The consolidation artifact's ${esc(D.scenarios.find(([k]) => k === SCEN)[1].toLowerCase())}, item by item, <b>checked against what homes actually chose</b> in the last year, what is in Nucleus, and what each input costs. Click any bar or row to see the logic.</p>
      <div class="kpis">${kpi(fmt(H.length), 'HomeLane catalogue items', 'h')}${kpi(fmt(cH.Discontinue), 'HomeLane items to discontinue', 'r')}${kpi(fmt(C.length), 'DesignCafe catalogue items', 'd')}${kpi(fmt(cC.Discontinue), 'DesignCafe items to discontinue', 'r')}${kpi(fmt(changed.length), 'items the demand evidence changed', 's')}${kpi(fmt(mods.filter((x) => x.verdict === 'Discontinue').length), 'live modules to discontinue', 'r')}</div>
      <div class="callout" style="margin:12px 0"><b>What the evidence adds to the artifact:</b> ${fmt(all.filter((r) => r.d?.tests.some((t) => t.t === 'Demand overrides')).length)} items the artifact would discontinue on 90-day consumption were chosen by many homes in the last year, so they move to <b>Review</b>; ${fmt(all.filter((r) => r.d?.tests.some((t) => t.t === 'In flight')).length)} are in homes now in production, so they are <b>closed to new designs</b> rather than discontinued, until those homes are installed.</div>
      <h3 class="sec">Materials, by group</h3>${key()}
      <div class="strip">${D.families.filter((f) => f.id !== 'mod').flatMap((f) => f.groups).map((g) => { const rows = sidesOf(g); return ['H', 'C'].map((b) => { const r = rows.filter((x) => x.b === b); if (!r.length) return ''; return `<div class="srow"><div class="lab">${esc(D.groups[g]?.name ?? g)}<small>${BR[b]} · ${fmt(r.length)} items</small></div>${vbar(count(r), `g-${g}|${b}`)}<div class="pv">${fmt(count(r).Discontinue)}<small>to discontinue</small></div></div>`; }).join(''); }).join('')}</div>
      <h3 class="sec">Modules</h3><p class="sub">Every live module, decided on the homes that quoted it in the last year, its structure, the construction principles and its opening system (from Module Analytics).</p>
      <div class="strip">${['HomeLane', 'DesignCafe'].map((g) => { const c = cm(g); const n = mods.filter((x) => x.group === g).length; return `<div class="srow"><div class="lab">${g} modules<small>${fmt(n)} live</small></div>${vbar(c, `modules|${g}`)}<div class="pv">${fmt(c.Discontinue)}<small>to discontinue</small></div></div>`; }).join('')}</div>`;
  }

  // ---------- The logic
  function logic(m) {
    const all = sidesOf(), n = (t) => all.filter((r) => r.d?.tests.some((x) => x.t === t)).length;
    const mods = D.modules.filter((x) => x.status === 'live'), mc = (v) => mods.filter((x) => x.verdict === v).length;
    m.innerHTML = `<h2 class="pg">The logic</h2><p class="lede">Every decision runs the same steps, in this order. <b>The artifact's rule comes first; the evidence can only make it more careful</b>, never cut more.</p>
      <h3 class="sec">1. The artifact's scenario rules (${esc(D.scenarios.find(([k]) => k === SCEN)[1])})</h3>
      <ul class="plain">${D.rules[SCEN].map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
      <p class="sub">Consumption is the last 90 days, all locations; ABC per brand: A is the first 70% of consumption, B the next 20%, C the last 10%. Change the scenario at the top to see each.</p>
      <h3 class="sec">2. Evidence tests on materials</h3>
      <div class="tw"><table><thead><tr><th>Test</th><th>What it checks</th><th>What it does</th><th class="n">Items it moved</th></tr></thead><tbody>
        <tr><td><b>Homes chose it</b></td><td>Homes whose design used the item in the last year, by brand, at R2P (shades by shade and series over every finish type; boards by carcass; accessories by name)</td><td>Shown on every item; feeds the next two tests</td><td class="n">${fmt(n('Homes chose it'))} measured</td></tr>
        <tr><td><b>Demand overrides</b></td><td>The artifact would discontinue it, but at least 0.1% of the brand's homes chose it (Medium or High use)</td><td>Discontinue becomes <b>Review</b></td><td class="n">${fmt(n('Demand overrides'))}</td></tr>
        <tr><td><b>In flight</b></td><td>The artifact would discontinue it, use is Low, but homes in production in the last 90 days use it</td><td>Discontinue becomes <b>Close to new designs</b> (your rule: nothing is discontinued while a project uses it)</td><td class="n">${fmt(n('In flight'))}</td></tr>
        <tr><td><b>In Nucleus</b></td><td>Found in the Nucleus catalogue by maker code or name</td><td>A flag only: not found may mean it is already out of the design tool</td><td class="n">${fmt(all.filter((r) => r.s.cat === null).length)} not found</td></tr>
        <tr><td><b>Unused but kept</b></td><td>Kept by the scenario, yet no consumption and no home</td><td>A flag only: kept by the selection floor</td><td class="n">${fmt(n('Unused but kept'))}</td></tr></tbody></table></div>
      <h3 class="sec">3. Modules</h3>
      <div class="tw"><table><thead><tr><th>Rule, in order</th><th>Decision</th><th class="n">Live modules</th></tr></thead><tbody>
        <tr><td>High or Medium use: at least 0.1% of the brand's homes reached the last stage with it</td><td>${tag('Keep')}</td><td class="n">${fmt(mods.filter((x) => x.verdict === 'Keep' && /use/.test(x.why)).length)}</td></tr>
        <tr><td>No new quotes in the year, but homes booked earlier still in production</td><td>${tag('Close to new designs')}</td><td class="n">${fmt(mc('Close to new designs'))}</td></tr>
        <tr><td>No home at any stage in 12 months, created more than 6 months ago</td><td>${tag('Discontinue')}</td><td class="n">${fmt(mc('Discontinue'))}</td></tr>
        <tr><td>No home, but created in the last 6 months: too new to judge</td><td>${tag('Keep')}</td><td class="n">${fmt(mods.filter((x) => /too new/.test(x.why)).length)}</td></tr>
        <tr><td>Low use and a Gola, G-profile or push-to-open copy of a handle module</td><td>${tag('Merge')} into a facade setting</td><td class="n">${fmt(mc('Merge'))}</td></tr>
        <tr><td>Low use otherwise (and whether it breaks the construction principles)</td><td>${tag('Review')}</td><td class="n">${fmt(mc('Review'))}</td></tr></tbody></table></div>
      <p class="sub">Category A: the fewest structures that carry 80% of each brand's quoted lines. Each module's drawer shows its structure, principles and opening.</p>`;
  }

  // ---------- A group
  function group(m, g, more = false) {
    const G = D.groups[g] ?? { name: g }, rows = sidesOf(g), q = F.q.trim().toLowerCase();
    const subs = [...new Set(rows.map((r) => r.s.sub || r.i.sub))].filter(Boolean).sort();
    const list = rows.filter((r) => (F.brand === 'all' || r.b === F.brand) && (F.verdict === 'all' || r.d?.verdict === F.verdict) && (F.sub === 'all' || (r.s.sub || r.i.sub) === F.sub) && (!q || `${r.s.name} ${r.s.code} ${r.s.make}`.toLowerCase().includes(q)))
      .sort((a, b) => VERDICTS.indexOf(a.d?.verdict) - VERDICTS.indexOf(b.d?.verdict) || (b.s.demand?.homes ?? 0) - (a.s.demand?.homes ?? 0) || (b.s.q ?? 0) - (a.s.q ?? 0));
    if (!more) F.shown = 0;
    const page = list.slice(F.shown, F.shown + 250);
    const rowHtml = page.map((r) => `<tr class="click" data-i="${r.i.id}" data-b="${r.b}"><td><b>${esc(r.s.name)}</b><div class="why">${esc([r.s.code, r.s.make].filter(Boolean).join(' · '))}</div></td><td><span class="tag ${r.b === 'H' ? 't-h' : 't-d'}">${r.b === 'H' ? 'HL' : 'DC'}</span>${r.i.st && !/only/.test(r.i.st) ? `<div class="why">${esc(r.i.st)}</div>` : ''}</td><td class="small">${esc(r.s.sub || r.i.sub)}</td><td>${tag(r.d?.verdict)}<div class="why">${esc(r.d?.tests.find((t) => t.t === 'Demand overrides' || t.t === 'In flight')?.say ?? r.d?.tests[0]?.say.replace(/^[^:]+: /, '') ?? '')}</div></td><td class="n">${r.s.q == null ? '<span class="muted">n/a</span>' : fmt(r.s.q)}${r.s.abc ? ` <span class="abc ${r.s.abc}">${r.s.abc}</span>` : ''}</td><td class="n">${r.s.demand ? `${fmt(r.s.demand.homes)}<div class="why">${esc(r.s.demand.level)}</div>` : '<span class="muted">n/a</span>'}</td><td class="n">${r.s.cost ? `${rs(r.s.cost.now)}<div class="why">${esc(pctc(r.s.cost.now, r.s.cost.first))} since ${esc(r.s.cost.firstVersion)}</div>` : '<span class="muted">n/a</span>'}</td></tr>`).join('');
    if (more) { $('#rows').insertAdjacentHTML('beforeend', rowHtml); }
    else {
      const cH = count(rows.filter((r) => r.b === 'H')), cC = count(rows.filter((r) => r.b === 'C'));
      m.innerHTML = `<div class="crumb"><button type="button" data-nav2="summary">Summary</button> / ${esc(G.name)}</div><h2 class="pg">${esc(G.name)}</h2>
        ${G.hl || G.dc ? `<div class="lens" style="margin:8px 0 14px"><div><h4 class="hlc">HomeLane</h4><p>${esc(G.hl ?? '')}</p></div><div><h4 class="dcc">DesignCafe</h4><p>${esc(G.dc ?? '')}</p></div><div><h4>Shared</h4><p>${esc(G.dec ?? '')}</p></div></div>` : ''}
        ${key()}<div class="strip"><div class="srow"><div class="lab">HomeLane<small>${fmt(rows.filter((r) => r.b === 'H').length)} items</small></div>${vbar(cH, `g-${g}|H`)}<div class="pv">${fmt(cH.Discontinue)}<small>to discontinue</small></div></div><div class="srow"><div class="lab">DesignCafe<small>${fmt(rows.filter((r) => r.b === 'C').length)} items</small></div>${vbar(cC, `g-${g}|C`)}<div class="pv">${fmt(cC.Discontinue)}<small>to discontinue</small></div></div></div>
        <div class="flt"><div class="seg" id="fb">${[['all', 'Both brands'], ['H', 'HomeLane'], ['C', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${F.brand === k}">${l}</button>`).join('')}</div>
          <div class="chips" id="fv">${['all', ...VERDICTS].filter((v) => v === 'all' || rows.some((r) => r.d?.verdict === v)).map((v) => `<button type="button" class="chip" data-v="${esc(v)}" aria-pressed="${F.verdict === v}">${v === 'all' ? 'Every decision' : esc(v)}</button>`).join('')}</div>
          <select id="fs"><option value="all">Every sub-group</option>${subs.map((s) => `<option${F.sub === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>
          <input type="search" id="fq" placeholder="Search a name, code or make" value="${esc(F.q)}"><span class="small muted" id="cnt"></span></div>
        <div class="tw tall"><table><thead><tr><th>Item</th><th>Brand</th><th>Sub-group</th><th>Decision and why</th><th class="n">Consumption, 90 days</th><th class="n">Homes, 12 months</th><th class="n">Cost now</th></tr></thead><tbody id="rows">${rowHtml || '<tr><td colspan="7" class="muted">Nothing matches.</td></tr>'}</tbody></table></div><div id="more"></div>
        <p class="sub" style="margin-top:8px">Consumption in ${esc(G.unit ?? 'units')}, as the artifact counts it. Homes: homes whose design used it, at R2P. Cost: the Nucleus base price in the current price version (HomeLane only: the pricing dump holds no DesignCafe prices). Click a row for the logic.</p>`;
      $('[data-nav2]')?.addEventListener('click', () => go('summary'));
      $('#fb').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { F.brand = b.dataset.k; group(m, g); } });
      $('#fv').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { F.verdict = b.dataset.v; group(m, g); } });
      $('#fs').addEventListener('change', (e) => { F.sub = e.target.value; group(m, g); });
      let t; $('#fq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value; group(m, g); const i = $('#fq'); i.focus(); i.setSelectionRange(F.q.length, F.q.length); }, 250); });
      $('#rows').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-i]'); if (tr) itemDrawer(D.items[Number(tr.dataset.i)], tr.dataset.b); });
      m.querySelectorAll('.vb [data-v]').forEach((s) => s.addEventListener('click', () => { F.verdict = s.dataset.v; F.brand = s.closest('[data-go]').dataset.go.split('|')[1]; group(m, g); }));
    }
    F.shown += page.length;
    $('#cnt').textContent = `${fmt(list.length)} items`;
    $('#more').innerHTML = F.shown < list.length ? `<p><button class="btn" id="mbtn" type="button">Show the next ${fmt(Math.min(250, list.length - F.shown))} of ${fmt(list.length - F.shown)}</button></p>` : '';
    $('#mbtn')?.addEventListener('click', () => group(m, g, true));
  }

  // ---------- the drawer
  const steps = (tests) => `<ol class="steps">${tests.map((t) => `<li><span class="ic ${t.ok === true ? 'ok' : t.ok === false ? 'no' : 'na'}">${t.ok === true ? '✓' : t.ok === false ? '!' : '·'}</span><span class="t">${esc(t.t)}</span><span class="s">${esc(t.say)}</span></li>`).join('')}</ol>`;
  // a drawer; `wide` for the module canvas and side by side (PD, 28 Nov 2026: "The flyby can be wider")
  function openDrawer(crumb, title, body, wide = false) {
    $('#dwCrumb').textContent = crumb; $('#dwTitle').textContent = title; $('#dwBody').innerHTML = body;
    $('#drawer').classList.toggle('wide', !!wide);
    $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); $('#scrim').classList.add('on');
  }
  const closeDrawer = () => { $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); $('#scrim').classList.remove('on'); };
  $('#dwClose').addEventListener('click', closeDrawer); $('#scrim').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
  function itemDrawer(i, b) {
    const s = i.sides[b], d = s.dec[SCEN], other = i.sides[b === 'H' ? 'C' : 'H'], G = D.groups[i.g] ?? { name: i.g };
    const sup = `<div><h4>Supply</h4><div class="big">${s.q == null ? 'n/a' : fmt(s.q)}</div><p>${esc(G.unit ?? 'units')} in 90 days${s.abc ? `, <span class="abc ${s.abc}">${s.abc}</span>` : ''}</p>${s.jit ? `<p>${esc(s.jit)}</p>` : ''}${i.eb ? `<p class="why">${esc(i.eb)}</p>` : ''}</div>`;
    const dem = s.demand ? `<div><h4>Demand</h4><div class="big">${fmt(s.demand.homes)}</div><p>homes in 12 months (${esc(s.demand.level)}, ${(100 * s.demand.share).toFixed(2)}%)</p><p>${fmt(s.demand.inFlight)} in production in the last 90 days</p><p class="why">matched ${esc(s.demand.how)}</p></div>` : '<div><h4>Demand</h4><div class="big">n/a</div><p>no quote record links to this item</p></div>';
    const cat = `<div><h4>Catalogue and cost</h4>${s.cat ? `<p><b>${esc(s.cat.name)}</b></p><p>${esc([s.cat.series, s.cat.make, s.cat.code].filter(Boolean).join(' · '))}</p>` : '<p>not found in Nucleus</p>'}${s.cost ? `<div class="big">${rs(s.cost.now)}</div><p>${esc(s.cost.unit)} in ${esc(s.cost.version)}; ${esc(pctc(s.cost.now, s.cost.first))} since ${esc(s.cost.firstVersion)}</p>` : `<p class="why">${b === 'C' ? 'no DesignCafe prices in the Nucleus pricing dump' : 'no input price found'}</p>`}</div>`;
    const scen = `<div class="tw" style="margin:6px 0"><table><thead><tr><th>Scenario</th><th>Artifact</th><th>With the evidence</th></tr></thead><tbody>${D.scenarios.map(([k, l]) => { const x = s.dec[k]; const art = x?.tests[0]?.say.split(':')[0]; return `<tr style="${k === SCEN ? 'font-weight:700' : ''}"><td>${esc(l)}</td><td>${esc(art ?? 'n/a')}</td><td>${tag(x?.verdict)}</td></tr>`; }).join('')}</tbody></table></div>`;
    openDrawer(`${G.name} · ${BR[b]}${i.st ? ` · ${i.st}` : ''}`, s.name, `<p>${tag(d?.verdict, true)}</p>
      <h4 style="margin-top:14px">The logic, step by step</h4>${d ? steps(d.tests) : '<p class="muted">No decision in this scenario.</p>'}
      <div class="views">${sup}${dem}${cat}</div>
      ${other ? `<div class="callout"><b>${BR[b === 'H' ? 'C' : 'H']} side (${esc(i.st)}):</b> ${esc(other.name)} ${esc(other.code ?? '')}, ${tag(other.dec[SCEN]?.verdict)}</div>` : ''}
      <h4 style="margin-top:14px">By scenario</h4>${scen}
      ${i.flags?.length ? `<div class="bnote" style="margin-top:10px"><b>To validate (from the artifact):</b><ul class="plain small">${i.flags.map((f) => `<li>${esc(f)}</li>`).join('')}</ul></div>` : ''}`);
  }

  // ---------- Modules
  function modules(m, more = false) {
    const live = D.modules, q = F.mq.trim().toLowerCase();
    const kinds = [...new Set(live.map((x) => x.kind))].sort();
    const list = live.filter((x) => (F.mbrand === 'all' || x.group === F.mbrand) && (F.mverdict === 'all' || x.verdict === F.mverdict) && (F.mkind === 'all' || x.kind === F.mkind) && (!F.mA || x.catA) && (!q || `${x.name} ${x.remarks}`.toLowerCase().includes(q)))
      .sort((a, b) => VERDICTS.indexOf(a.verdict) - VERDICTS.indexOf(b.verdict) || (b.homes[0] ?? 0) - (a.homes[0] ?? 0));
    if (!more) F.mshown = 0;
    const page = list.slice(F.mshown, F.mshown + 250);
    const rowHtml = page.map((x) => `<tr class="click" data-m="${x.id}"><td><b>${esc(x.name)}</b><div class="why">${esc(x.remarks || x.type)}</div></td><td><span class="tag ${x.group === 'HomeLane' ? 't-h' : 't-d'}">${x.group === 'HomeLane' ? 'HL' : 'DC'}</span>${x.status !== 'live' ? `<div class="why">${esc(x.status)}</div>` : ''}</td><td class="small">${esc(x.kind)}</td><td>${tag(x.verdict)}<div class="why">${esc(x.why)}</div></td><td class="n">${fmt(x.homes[0] ?? 0)}<div class="why">${esc(x.level)}</div></td><td class="small">${x.structure ? `${x.catA ? '<span class="abc A">A</span> ' : ''}${x.structure}${x.shared ? ' · both' : ''}` : ''}</td><td class="small">${esc(x.open ?? '')}</td></tr>`).join('');
    if (more) { $('#mrows').insertAdjacentHTML('beforeend', rowHtml); }
    else {
      const c = (g) => count(live.filter((x) => x.group === g).map((x) => ({ d: { verdict: x.verdict } })));
      m.innerHTML = `<h2 class="pg">Modules</h2><p class="lede">Every HomeLane and DesignCafe module, <b>decided on what homes quoted in the last year</b>, its structure, the construction principles and how it opens.</p>${key()}
        <div class="strip">${['HomeLane', 'DesignCafe'].map((g) => `<div class="srow"><div class="lab">${g}<small>${fmt(live.filter((x) => x.group === g).length)} modules</small></div>${vbar(c(g), `modules|${g}`)}<div class="pv">${fmt(c(g).Discontinue)}<small>to discontinue</small></div></div>`).join('')}</div>
        <div class="flt"><div class="seg" id="mb">${[['all', 'Both brands'], ['HomeLane', 'HomeLane'], ['DesignCafe', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${F.mbrand === k}">${l}</button>`).join('')}</div>
          <div class="chips" id="mv">${['all', ...VERDICTS].map((v) => `<button type="button" class="chip" data-v="${esc(v)}" aria-pressed="${F.mverdict === v}">${v === 'all' ? 'Every decision' : esc(v)}</button>`).join('')}</div>
          <select id="mk"><option value="all">Every kind</option>${kinds.map((k) => `<option${F.mkind === k ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>
          <label class="chk"><input type="checkbox" id="ma" ${F.mA ? 'checked' : ''}> Category A structures only</label>
          <input type="search" id="mq" placeholder="Search a module" value="${esc(F.mq)}"><span class="small muted" id="mcnt"></span></div>
        <div class="tw tall"><table><thead><tr><th>Module</th><th>Brand</th><th>Kind</th><th>Decision and why</th><th class="n">Homes quoted, 12 months</th><th>Structure</th><th>Opening</th></tr></thead><tbody id="mrows">${rowHtml || '<tr><td colspan="7" class="muted">Nothing matches.</td></tr>'}</tbody></table></div><div id="mmore"></div>`;
      $('#mb').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { F.mbrand = b.dataset.k; modules(m); } });
      $('#mv').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { F.mverdict = b.dataset.v; modules(m); } });
      $('#mk').addEventListener('change', (e) => { F.mkind = e.target.value; modules(m); });
      $('#ma').addEventListener('change', (e) => { F.mA = e.target.checked; modules(m); });
      let t; $('#mq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { F.mq = e.target.value; modules(m); const i = $('#mq'); i.focus(); i.setSelectionRange(F.mq.length, F.mq.length); }, 250); });
      $('#mrows').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-m]'); if (tr) moduleDrawer(D.modules.find((x) => x.id === Number(tr.dataset.m))); });
      m.querySelectorAll('.vb [data-v]').forEach((s) => s.addEventListener('click', () => { F.mverdict = s.dataset.v; F.mbrand = s.closest('[data-go]').dataset.go.split('|')[1]; modules(m); }));
    }
    F.mshown += page.length;
    $('#mcnt').textContent = `${fmt(list.length)} modules`;
    $('#mmore').innerHTML = F.mshown < list.length ? `<p><button class="btn" id="mmb" type="button">Show the next ${fmt(Math.min(250, list.length - F.mshown))} of ${fmt(list.length - F.mshown)}</button></p>` : '';
    $('#mmb')?.addEventListener('click', () => modules(m, true));
  }
  function moduleDrawer(x) {
    const stages = x.group === 'HomeLane' ? ['Design start', 'Measurement', 'Design finalised', 'Production', 'Delivery', 'Handover'] : ['Order booking', 'Design finalised', 'Production'];
    openDrawer(`Modules · ${x.group} · ${x.kind}`, `${x.name}`, `<p>${tag(x.verdict, true)} <span class="muted small">${esc(x.remarks ?? '')}</span></p>
      <h4 style="margin-top:14px">The logic, step by step</h4>${steps(x.tests)}
      <h4 style="margin-top:14px">Homes at each stage, last 12 months</h4><div class="tw"><table><thead><tr>${stages.map((s) => `<th class="n">${s}</th>`).join('')}</tr></thead><tbody><tr>${stages.map((_, k) => `<td class="n">${fmt(x.homes[k] ?? 0)}</td>`).join('')}</tr></tbody></table></div>
      <p class="sub" style="margin-top:8px">Nucleus type ${esc(x.type)}; ${x.created ? `created ${esc(x.created)}` : ''}. Open it in Module Analytics (127.0.0.1:5286) for its drawings and 3D.</p>`);
  }

  // ---------- Structures
  function structuresPage(m) {
    const by = new Map();
    for (const x of D.modules) { if (!x.structure || x.status !== 'live') continue; const s = by.get(x.structure) ?? { id: x.structure, catA: x.catA, shared: x.shared, kind: x.kind, n: 0, HomeLane: 0, DesignCafe: 0, homes: 0, v: {} }; s.n++; s[x.group]++; s.homes += x.homes[0] ?? 0; s.v[x.verdict] = (s.v[x.verdict] ?? 0) + 1; by.set(x.structure, s); }
    const list = [...by.values()].sort((a, b) => b.homes - a.homes);
    const A = list.filter((s) => s.catA);
    m.innerHTML = `<h2 class="pg">Structures</h2><p class="lede"><b>${fmt(A.length)} structures carry 80% of each brand's quoted lines</b> (Category A). These are the boxes to keep and build the catalogue on; the modules on the rest are where most of the discontinuing happens.</p>
      <div class="kpis">${kpi(fmt(list.length), 'structures with live modules')}${kpi(fmt(A.length), 'Category A structures', 'h')}${kpi(fmt(list.filter((s) => s.shared).length), 'shared by both brands', 'd')}${kpi(fmt(list.filter((s) => !s.catA && !(s.v.Keep)).length), 'with no module to keep', 'r')}</div>${key()}
      <div class="tw tall"><table><thead><tr><th>Structure</th><th>Kind</th><th>In</th><th class="n">Modules (HL / DC)</th><th class="n">Homes quoted</th><th>Its modules' decisions</th></tr></thead><tbody>
      ${list.map((s) => `<tr class="click" data-s="${s.id}"><td>${s.catA ? '<span class="abc A">A</span> ' : ''}<b>Structure ${s.id}</b></td><td>${esc(s.kind)}</td><td>${s.shared ? 'both brands' : s.HomeLane ? 'HomeLane only' : 'DesignCafe only'}</td><td class="n">${fmt(s.HomeLane)} / ${fmt(s.DesignCafe)}</td><td class="n">${fmt(s.homes)}</td><td style="min-width:220px">${vbar(s.v)}</td></tr>`).join('')}</tbody></table></div>
      <p class="sub" style="margin-top:8px">Click a structure for its modules.</p>`;
    m.querySelectorAll('tr[data-s]').forEach((tr) => tr.addEventListener('click', () => { const id = Number(tr.dataset.s); const ms = D.modules.filter((x) => x.structure === id && x.status === 'live').sort((a, b) => (b.homes[0] ?? 0) - (a.homes[0] ?? 0));
      openDrawer('Structures', `Structure ${id}`, `<p>${ms[0]?.catA ? '<span class="abc A">A</span> Category A' : ''}</p><div class="tw"><table><thead><tr><th>Module</th><th>Brand</th><th>Decision</th><th class="n">Homes</th></tr></thead><tbody>${ms.map((x) => `<tr class="click" data-m="${x.id}"><td>${esc(x.name)}</td><td>${x.group === 'HomeLane' ? 'HL' : 'DC'}</td><td>${tag(x.verdict)}</td><td class="n">${fmt(x.homes[0] ?? 0)}</td></tr>`).join('')}</tbody></table></div>`);
      $('#dwBody').querySelectorAll('tr[data-m]').forEach((r) => r.addEventListener('click', () => moduleDrawer(D.modules.find((x) => x.id === Number(r.dataset.m)))));
    }));
  }

  // ---------- scenario, theme, start
  function buildScen() {
    $('#scen').innerHTML = D.scenarios.map(([k, l]) => `<button type="button" data-scen="${k}" aria-pressed="${k === SCEN}">${esc(l.replace(' consolidation', ''))}</button>`).join('');
  }
  $('#scen').addEventListener('click', (e) => { const b = e.target.closest('[data-scen]'); if (b) { SCEN = b.dataset.scen; buildScen(); buildNav(); render(); } });
  fetch('/api/decisions').then((r) => r.json()).then((j) => {
    if (j.error) throw new Error(j.error);
    // two scenarios (PD, 28 Nov 2026: "keep it as today and recommend it. There is no moderate"): today, and our recommendation
    j.scenarios = j.scenarios.filter(([k]) => k !== 'mod').map(([k, l]) => [k, k === 'bau' ? 'Today' : l]);
    D = j; buildScen();
    const h = location.hash.slice(1).replace(/^g:/, 'g-');
    CUR = ['summary', 'logic', 'modules', 'structures'].includes(h) || (h.startsWith('g-') && D.groups[h.slice(2)]) || window.Atom?.owns(h) || window.Baseline?.owns(h) || window.Modules?.owns(h) || window.R2P?.owns(h) || window.Sim?.owns(h) || window.Kit?.owns(h) || window.Catalogue?.owns(h) || window.Configurator?.owns(h) || window.Use?.owns(h) || window.Tools?.owns(h) || window.Dash?.owns(h) || window.Year?.owns(h) || window.Studio?.owns(h) || window.Outcome?.owns(h) || window.Desk?.owns(h) || window.Rooms?.owns(h) || window.Ask?.owns(h) ? h : window.Outcome ? 'start' : window.Dash ? 'dashboard' : window.Use ? 'use' : window.Catalogue ? 'catalogue' : window.Atom ? 'overview' : 'summary';
    buildNav(); render();
  }).catch((e) => { $('#main').innerHTML = `<p class="sub">${esc(e.message)}</p>`; });
})();
