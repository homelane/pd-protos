// Project Atom: last year's R2P (PD, 30 Nov 2026: "What I want the last year's R2P data to be is: let's select the subtab
// for it"). Four tabs, from the stored quotes (src/year.mjs, /api/year):
//   Homes and orders            homes by brand, city and BHK; order value, the smallest and largest orders
//   Modules by space            for the kitchen, living room, bedrooms and bathrooms, the modules homes chose, as pictures
//   Standard and non-standard   cabinets at a listed size, made to measure in range, or outside it; parts cut to the site
//   Input materials             boards, prelam, laminates, fronts, edge bands, hardware, handles, glass: homes, quantity,
//                               value, and for what sits on a module, which spaces and which modules carry it
//   A, B and C                  each list's lines for A and B (homes, units, shares, a cap); what falls where, and the
//                               homes A alone and A and B serve in full; saved only on the page's own Save
// Every module opens the one module view (web/moduleview.js).
(() => {
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
  const money = (v) => (v == null ? '' : v >= 1e7 ? `₹${(v / 1e7).toFixed(2)}Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(1)}L` : `₹${num(v)}`);
  const pc = (x) => (x == null || !Number.isFinite(x) ? '' : x >= 0.995 ? '100%' : x > 0 && x < 0.01 ? '<1%' : `${Math.round(x * 100)}%`);
  const qty = (q, u) => `${q >= 1e5 ? `${(q / 1e5).toFixed(1)} lakh` : num(q)}${u ? ` ${ESC(u)}` : ''}`;
  // PD, 1 Dec 2026: A, B and C come only from the scenarios now; the fixed-line tab stays reachable from the Archive
  const TABS = [['year-overview', 'Homes and orders'], ['year-modules', 'Modules by room'], ['year-sizes', 'Standard and made to measure'], ['year-materials', 'Materials']], OWN = [...TABS, ['year-lines', "Last year's A, B and C"]];
  const SPACES = ['Kitchen', 'Living', 'Bedroom', 'Bathroom'];
  const CATS = [['boards', 'Boards'], ['prelam', 'Prelam'], ['laminates', 'Laminates and finishes'], ['fronts', 'Acrylic, membrane, PU'], ['edgebands', 'Edge bands'], ['hardware', 'Hardware and accessories'], ['handles', 'Handles'], ['glass', 'Glass and legs']];
  const S = { space: 'Kitchen', mq: '', mall: false, sizeSort: 'nonstd', cat: 'laminates', mspace: 'all', grp: 'all', q: '', n: 150 };
  let Y = null, MODS = null;
  const year = () => (Y ??= fetch('/api/year').then(async (r) => { const d = await r.json(); if (!r.ok) { Y = null; throw new Error(d.error); } return d; }));
  const mods = () => (MODS ??= fetch('/api/year/modules').then((r) => r.json()).then((d) => d.modules));
  const tabs = (cur) => `<div class="seg ytabs" role="tablist">${TABS.map(([id, l]) => `<button type="button" role="tab" data-go="${id}" aria-pressed="${id === cur}">${ESC(l)}</button>`).join('')}</div>`;
  const head = (cur, title, lede) => `<div class="crumb">Last year's R2P</div><h2 class="pg">${ESC(title)}</h2>${tabs(cur)}<p class="lede">${lede}</p>`;
  const bar = (x, cls = '') => `<span class="ybar ${cls}"><i style="width:${Math.max(0, Math.min(100, x * 100)).toFixed(1)}%"></i></span>`;
  const seg = (name, cur, items) => `<div class="seg" data-seg="${name}">${items.map(([k, l]) => `<button type="button" data-k="${ESC(k)}" aria-pressed="${k === cur}">${l}</button>`).join('')}</div>`;
  const card = (x, sub) => `<button type="button" class="ccard ymc" data-mv="${x.id}" title="Open ${ESC(x.code)}">${x.has3d ? `<img data-mvsnap="${x.id}" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">` : '<div class="nopic">no 3D yet</div>'}<span class="cl"><b>${ESC(x.code)}</b><span>${ESC(x.name ?? '')}</span><span class="muted">${sub}</span></span></button>`;
  const sizeCell = (m) => { const all = m.std + m.range + m.nonstd + m.unlisted; return m.part ? '<span class="muted">cut to the site</span>' : all ? `<span class="ysz"><i class="a" style="width:${(100 * m.std / all).toFixed(1)}%"></i><i class="b" style="width:${(100 * m.range / all).toFixed(1)}%"></i><i class="c" style="width:${(100 * m.nonstd / all).toFixed(1)}%"></i></span> ${pc(m.std / all)} listed` : ''; };
  const src = (Y) => `<p class="small muted srcline">From the stored quotes: ${ESC(Y.rule)}. ${ESC(Y.notes.value)} ${ESC(Y.notes.spaces)}</p>`;

  // ---------- Homes and orders
  async function overview(m, H) {
    const Y = await year(), O = Y.overview, all = O.order.all, n = O.homes.all;
    const statRow = (k, label) => { const s = O.order[k]; return s ? `<tr><th scope="row">${label}</th><td class="n">${num(s.n)}</td><td class="n">${money(s.min)}</td><td class="n">${money(s.p10)}</td><td class="n">${money(s.p25)}</td><td class="n"><b>${money(s.median)}</b></td><td class="n">${money(s.mean)}</td><td class="n">${money(s.p75)}</td><td class="n">${money(s.p90)}</td><td class="n">${money(s.max)}</td><td class="n">${money(s.sum)}</td></tr>` : ''; };
    const hmax = Math.max(...O.orderHist.HL, ...O.orderHist.DC);
    const cmax = Math.max(...O.cities.map((c) => c.all));
    const pick = (rows) => rows.map((h) => `<tr><td>${ESC(h.id)}</td><td>${h.br === 'HL' ? 'HomeLane' : 'DesignCafe'}</td><td>${ESC(h.city)}</td><td>${ESC(h.bhk)}</td><td class="n"><b>${money(h.order)}</b></td><td class="n">${money(h.sp)}</td><td class="n">${num(h.modules)}</td></tr>`).join('');
    const pickHead = '<thead><tr><th>Home</th><th>Brand</th><th>City</th><th>BHK</th><th class="n">Order</th><th class="n">Quote before discount</th><th class="n">Modules</th></tr></thead>';
    m.innerHTML = `${head('year-overview', 'Homes and orders', `Every home that reached R2P in the 12 months to 28 Nov 2026, on its R2P quote: how many, where, how big, and what they ordered. Open <a href="#year-modules" data-go="year-modules">Modules by space</a> for what went into them.`)}
      <div class="kpis">${H.kpi(num(n), 'homes reached R2P', '')}${H.kpi(num(O.homes.HL), 'HomeLane', 'h')}${H.kpi(num(O.homes.DC), 'DesignCafe', 'd')}${H.kpi(money(all?.median), 'median order', '')}${H.kpi(money(all?.min), 'smallest order', '')}${H.kpi(money(all?.max), 'largest order', '')}${H.kpi(num(O.modulesPerHome.all?.median), 'modules in the median home', '')}</div>
      <h3 class="sec">Order value</h3>
      <p class="small muted">${ESC(Y.notes.order)} ${num(O.withOrder.all)} of ${num(n)} homes have one (HomeLane ${num(O.withOrder.HL)}, DesignCafe ${num(O.withOrder.DC)}).</p>
      <div class="tw"><table class="r2pt"><thead><tr><th></th><th class="n">Homes</th><th class="n">Smallest</th><th class="n">1 in 10 under</th><th class="n">1 in 4 under</th><th class="n">Median</th><th class="n">Average</th><th class="n">1 in 4 over</th><th class="n">1 in 10 over</th><th class="n">Largest</th><th class="n">All orders</th></tr></thead><tbody>${statRow('all', 'Both brands')}${statRow('HL', 'HomeLane')}${statRow('DC', 'DesignCafe')}</tbody></table></div>
      <div class="yhist">${O.orderHist.labels.map((l, i) => `<div class="yhr"><span class="yl">${ESC(l)}</span><span class="yh"><i class="h" style="width:${(100 * O.orderHist.HL[i] / hmax).toFixed(1)}%"></i><b>${num(O.orderHist.HL[i])}</b></span><span class="yh"><i class="d" style="width:${(100 * O.orderHist.DC[i] / hmax).toFixed(1)}%"></i><b>${num(O.orderHist.DC[i])}</b></span></div>`).join('')}<div class="yhr ylg"><span></span><span><i class="dot h"></i> HomeLane homes</span><span><i class="dot d"></i> DesignCafe homes</span></div></div>
      <h3 class="sec">The smallest orders</h3><div class="tw"><table class="r2pt">${pickHead}<tbody>${pick(O.smallest)}</tbody></table></div>
      ${O.oddOrder.all ? `<p class="small muted">Left out: ${num(O.oddOrder.all)} homes whose order record is under a tenth of their own quote before discount (HomeLane ${num(O.oddOrder.HL)}, DesignCafe ${num(O.oddOrder.DC)}), most of them a few rupees: a part of the order or a placeholder, not the order.</p>` : ''}
      <h3 class="sec">The largest orders</h3><div class="tw"><table class="r2pt">${pickHead}<tbody>${pick(O.largest)}</tbody></table></div>
      <h3 class="sec">By city</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th>City</th><th class="n">HomeLane</th><th class="n">DesignCafe</th><th class="n">Homes</th><th></th><th class="n">Share</th><th class="n">Median order</th><th class="n">All orders</th></tr></thead><tbody>${O.cities.slice(0, 30).map((c) => `<tr><td>${ESC(c.city)}</td><td class="n">${num(c.HL)}</td><td class="n">${num(c.DC)}</td><td class="n"><b>${num(c.all)}</b></td><td>${bar(c.all / cmax)}</td><td class="n">${pc(c.all / n)}</td><td class="n">${money(c.median)}</td><td class="n">${money(c.value)}</td></tr>`).join('')}</tbody></table></div>
      ${O.cities.length > 30 ? `<p class="small muted">And ${num(O.cities.length - 30)} more cities with ${num(O.cities.slice(30).reduce((a, c) => a + c.all, 0))} homes. City: where the home is installed, from its quote, else from the customer's other quotes.</p>` : ''}
      <div class="two"><div><h3 class="sec">By size of home</h3><div class="tw"><table class="r2pt"><thead><tr><th>BHK</th><th class="n">HomeLane</th><th class="n">DesignCafe</th><th class="n">Homes</th><th class="n">Median order</th></tr></thead><tbody>${O.bhk.map((b) => `<tr><td>${ESC(b.bhk)}</td><td class="n">${num(b.HL)}</td><td class="n">${num(b.DC)}</td><td class="n"><b>${num(b.all)}</b></td><td class="n">${money(b.median)}</td></tr>`).join('')}</tbody></table></div></div>
        <div><h3 class="sec">What the homes had</h3><div class="tw"><table class="r2pt"><thead><tr><th>Space</th><th class="n">Homes with modules there</th><th class="n">Share</th></tr></thead><tbody>${SPACES.map((s) => `<tr class="click" data-space="${s}"><td>${s}</td><td class="n">${num(O.spacesInHomes[s]?.all)}</td><td class="n">${pc((O.spacesInHomes[s]?.all ?? 0) / n)}</td></tr>`).join('')}</tbody></table></div>
        <p class="small muted">The quote before discount, for every home: median ${money(O.quote.all?.median)}, from ${money(O.quote.all?.min)} to ${money(O.quote.all?.max)}. Modules in a home: median ${num(O.modulesPerHome.all?.median)}, 1 in 10 over ${num(O.modulesPerHome.all?.p90)}.</p></div></div>
      ${src(Y)}`;
    m.querySelectorAll('[data-space]').forEach((el) => { el.onclick = () => { S.space = el.dataset.space; H.go('year-modules'); }; });
  }

  // ---------- Modules by space
  async function modules(m, H) {
    const [Y, M] = await Promise.all([year(), mods()]);
    const sp = Y.spaces.find((x) => x.space === S.space) ?? Y.spaces[0], cab = sp.std + sp.range + sp.nonstd + sp.unlisted;
    const inSpace = M.filter((x) => x.spaces[S.space]).sort((a, b) => b.spaces[S.space] - a.spaces[S.space]);
    const q = S.mq.trim().toLowerCase(), rows = inSpace.filter((x) => (S.mall || !x.part) && (!q || `${x.code} ${x.name} ${x.sub} ${x.cat}`.toLowerCase().includes(q)));
    m.innerHTML = `${head('year-modules', 'Modules by space', 'The modules homes chose, space by space, grouped as the quotes group them, most chosen first. Click any module for its 3D, its sizes and what it carries.')}
      ${seg('space', S.space, Y.spaces.map((x) => [x.space, `${x.space} <span class="muted">${num(x.pieces)}</span>`]))}
      <div class="kpis">${H.kpi(num(sp.homes), 'homes with modules here', '')}${H.kpi(num(sp.pieces), 'pieces', '')}${H.kpi(num(sp.modules), 'different modules', '')}${H.kpi(money(sp.value), 'value before discount', '')}${H.kpi(pc(sp.std / (cab || 1)), 'of cabinets at a listed size', 'h')}${H.kpi(num(sp.part), 'parts cut to the site', '')}</div>
      ${sp.subs.slice(0, 14).map((b) => `<h3 class="sec">${ESC(b.sub)} <span class="muted small">${num(b.cabPieces)} cabinets of ${num(b.cabinets)} kinds in ${num(b.homes)} homes${b.partPieces ? `, and ${num(b.partPieces)} parts cut to the site` : ''}</span></h3>
        ${b.top.length ? `<div class="cgrid">${b.top.map((x) => card(x, `${num(x.n)} pieces here`)).join('')}</div>` : ''}
        ${b.parts.length ? `<p class="small ypart"><span class="muted">Parts cut to the site:</span> ${b.parts.map((x) => `<a href="#" data-mv="${x.id}">${ESC(x.code)}</a> <span class="muted">${ESC(x.name)} ${num(x.n)}</span>`).join(' · ')}</p>` : ''}`).join('')}
      ${sp.subs.length > 14 ? `<p class="small muted">And ${num(sp.subs.length - 14)} smaller groups: ${ESC(sp.subs.slice(14).map((b) => `${b.sub} (${num(b.pieces)})`).join(', '))}.</p>` : ''}
      <h3 class="sec">Every module in the ${ESC(S.space.toLowerCase())} <span class="muted small">${num(rows.length)}</span></h3>
      <div class="flt"><input type="search" id="ymq" placeholder="Find a module by code, name or group" value="${ESC(S.mq)}"> <label class="small"><input type="checkbox" id="ymall" ${S.mall ? 'checked' : ''}> With parts cut to the site</label></div>
      <div class="tw"><table class="r2pt"><thead><tr><th>Module</th><th>Group</th><th class="n">Pieces here</th><th class="n">Pieces, all spaces</th><th class="n">Homes</th><th class="n">Value</th><th>Sizes</th><th></th></tr></thead><tbody>
        ${rows.slice(0, S.n).map((x) => `<tr class="click" data-mv="${x.id}"><td><b>${ESC(x.code)}</b><div class="why">${ESC(x.name)}</div></td><td>${ESC([x.cat, x.sub].filter(Boolean).join(' · '))}</td><td class="n"><b>${num(x.spaces[S.space])}</b></td><td class="n">${num(x.pieces)}</td><td class="n">${num(x.homes.HL + x.homes.DC)}</td><td class="n">${money(x.value)}</td><td>${sizeCell(x)}</td><td>${x.has3d ? '3D' : ''}</td></tr>`).join('')}
      </tbody></table></div>${rows.length > S.n ? `<p><button type="button" class="btn" id="ymore">Show ${num(Math.min(150, rows.length - S.n))} more</button></p>` : ''}
      ${src(Y)}`;
    m.querySelector('[data-seg="space"]').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) { S.space = b.dataset.k; S.n = 150; modules(m, H); } };
    const f = m.querySelector('#ymq'); f.oninput = () => { S.mq = f.value; clearTimeout(f.t); f.t = setTimeout(() => modules(m, H).then(() => { const g = m.querySelector('#ymq'); g.focus(); g.setSelectionRange(g.value.length, g.value.length); }), 250); };
    m.querySelector('#ymall').onchange = (e) => { S.mall = e.target.checked; modules(m, H); };
    const more = m.querySelector('#ymore'); if (more) more.onclick = () => { S.n += 150; modules(m, H); };
    window.ModuleView?.thumbs(m);
  }

  // ---------- Standard and non-standard
  async function sizes(m, H) {
    const [Y, M] = await Promise.all([year(), mods()]), Z = Y.sizes;
    const row = (label, t) => { const c = t.std + t.range + t.nonstd + t.unlisted; return `<tr><th scope="row">${ESC(label)}</th><td class="n">${num(c)}</td><td class="n">${num(t.std)} <span class="muted">${pc(t.std / (c || 1))}</span></td><td class="n">${num(t.range)} <span class="muted">${pc(t.range / (c || 1))}</span></td><td class="n">${num(t.nonstd)} <span class="muted">${pc(t.nonstd / (c || 1))}</span></td><td><span class="ysz wide"><i class="a" style="width:${(100 * t.std / (c || 1)).toFixed(1)}%"></i><i class="b" style="width:${(100 * t.range / (c || 1)).toFixed(1)}%"></i><i class="c" style="width:${(100 * t.nonstd / (c || 1)).toFixed(1)}%"></i></span></td><td class="n">${num(t.part)}</td></tr>`; };
    const thead = '<thead><tr><th></th><th class="n">Cabinets</th><th class="n">At a listed size</th><th class="n">Made to measure, in range</th><th class="n">Outside its range</th><th></th><th class="n">Parts cut to the site</th></tr></thead>';
    const tot = Object.values(Z.brand).reduce((a, t) => { for (const k of ['std', 'range', 'nonstd', 'unlisted', 'part']) a[k] += t[k]; return a; }, { std: 0, range: 0, nonstd: 0, unlisted: 0, part: 0 });
    const cabs = M.filter((x) => !x.part && x.std + x.range + x.nonstd > 0).sort((a, b) => b[S.sizeSort] - a[S.sizeSort] || b.pieces - a.pieces);
    const all = tot.std + tot.range + tot.nonstd + tot.unlisted;
    m.innerHTML = `${head('year-sizes', 'Standard and non-standard', 'For every cabinet on the year\'s R2P quotes, whether the size homes chose is one Nucleus lists for it, made to measure inside the range its listed sizes span, or outside that range. Parts cut to the site (loft frames, fillers, skirting, end panels, countertops) are counted apart.')}
      <div class="kpis">${H.kpi(num(all), 'cabinets', '')}${H.kpi(pc(tot.std / all), 'at a listed size', 'h')}${H.kpi(pc(tot.range / all), 'made to measure, in range', '')}${H.kpi(pc(tot.nonstd / all), 'outside their range', 'r')}${H.kpi(num(tot.part), 'parts cut to the site', '')}</div>
      <p class="small muted">${ESC(Y.notes.standard)}</p>
      <h3 class="sec">By space</h3><div class="tw"><table class="r2pt">${thead}<tbody>${SPACES.filter((s) => Z.space[s]).map((s) => row(s, Z.space[s])).join('')}${row('Every space', tot)}</tbody></table></div>
      <h3 class="sec">By brand</h3><div class="tw"><table class="r2pt">${thead}<tbody>${row('HomeLane', Z.brand.HL)}${row('DesignCafe', Z.brand.DC)}</tbody></table></div>
      <h3 class="sec">By category</h3><div class="tw"><table class="r2pt">${thead}<tbody>${Object.entries(Z.cat).sort((a, b) => (b[1].std + b[1].range + b[1].nonstd) - (a[1].std + a[1].range + a[1].nonstd)).map(([c, t]) => row(c, t)).join('')}</tbody></table></div>
      <p class="small muted">Of the ${num(tot.nonstd)} cabinets outside their range: ${num(Z.offDim.w)} beyond it in width, ${num(Z.offDim.d)} in depth, ${num(Z.offDim.h)} in height (a cabinet can be beyond in more than one).</p>
      <h3 class="sec">Cabinet by cabinet</h3>
      ${seg('sort', S.sizeSort, [['nonstd', 'Most outside their range'], ['range', 'Most made to measure'], ['std', 'Most at a listed size'], ['pieces', 'Most chosen']])}
      <div class="tw"><table class="r2pt"><thead><tr><th>Module</th><th>Group</th><th class="n">Pieces</th><th class="n">Listed</th><th class="n">In range</th><th class="n">Outside</th><th>Range Nucleus lists (W, D, H mm)</th><th>Most chosen size</th></tr></thead><tbody>
        ${cabs.slice(0, 120).map((x) => { const s = x.span ? x.span.map(([a, b]) => (a === b ? `${a}` : `${a} to ${b}`)).join(', ') : ''; return `<tr class="click" data-mv="${x.id}"><td><b>${ESC(x.code)}</b><div class="why">${ESC(x.name)}</div></td><td>${ESC([x.cat, x.sub].filter(Boolean).join(' · '))}</td><td class="n">${num(x.pieces)}</td><td class="n">${num(x.std)}</td><td class="n">${num(x.range)}</td><td class="n"><b>${num(x.nonstd)}</b></td><td class="small">${ESC(s)}${x.listed ? ` <span class="muted">(${num(x.listed)} listed)</span>` : ''}</td><td class="small">${x.top ? `${ESC(x.top[0])} <span class="muted">${num(x.top[1])}</span>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div><p class="small muted">The first 120 cabinets in this order. Click one for every size homes chose, against what Nucleus lists.</p>
      ${src(Y)}`;
    m.querySelector('[data-seg="sort"]').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) { S.sizeSort = b.dataset.k; sizes(m, H); } };
  }

  // ---------- Input materials
  async function materials(m, H) {
    const Y = await year(), r = await fetch(`/api/year/materials?cat=${encodeURIComponent(S.cat)}`), D = await r.json();
    const cat = Y.catTotals.find((c) => c.id === S.cat), vmax = Math.max(...Y.catTotals.map((c) => c.value)), totalV = Y.catTotals.reduce((a, c) => a + c.value, 0);
    const q = S.q.trim().toLowerCase(), sp = S.mspace;
    // the groups inside a category (decorative or carcass laminate, prelam colour; a fitting's kind), from each item's own line
    const GN = { dec: 'Decorative laminate', car: 'Carcass and liner laminate', acr: 'Acrylic', mem: 'Membrane', pu: 'PU', ftc: 'Floor to ceiling', pre: 'Prelam colour', oth: 'Other finish' };
    const grpOf = (x) => { const g = String(x.sub ?? '').split(' · ')[0]; return GN[g] ?? (g || 'Other'); }, gc = {}; for (const x of D.rows) gc[grpOf(x)] = (gc[grpOf(x)] ?? 0) + x.value;
    const groups = Object.entries(gc).sort((a, b) => b[1] - a[1]).slice(0, 8); if (!groups.some(([g]) => g === S.grp)) S.grp = 'all';
    let rows = D.rows.filter((x) => (S.grp === 'all' || grpOf(x) === S.grp) && (!q || `${x.name} ${x.sub ?? ''}`.toLowerCase().includes(q)));
    if (sp !== 'all') rows = rows.filter((x) => x.spaces[sp]).sort((a, b) => b.spaces[sp].pieces - a.spaces[sp].pieces);
    const tracked = cat?.tracked, catV = rows.reduce((a, x) => a + x.value, 0) || 1, homesAll = Y.overview.homes.all;
    const pic = (x) => (x.pic ? `<div class="uimg ysw" style="background-image:url('/pictures/${ESC(x.pic)}')"></div>` : x.hex ? `<div class="uimg ysw" style="background:${ESC(x.hex)}"></div>` : '');
    m.innerHTML = `${head('year-materials', 'Input materials', 'Every input on the year\'s R2P quotes, as Utilisation names them: how many homes used each, how much, its value, and for what sits on a module (boards, finishes, handles, accessories, glass), which spaces and which modules carry it.')}
      <div class="yfun">${Y.catTotals.map((c) => `<button type="button" class="yfr" data-cat="${c.id}" aria-pressed="${c.id === S.cat}"><span>${ESC(c.label)}</span><span class="yh"><i class="h" style="width:${(100 * c.value / vmax).toFixed(1)}%"></i></span><b>${money(c.value)}</b><span class="muted small">${pc(c.value / totalV)} · ${num(c.items)} items</span></button>`).join('')}</div>
      <p class="small muted">Value at Nucleus selling price on the quotes, before discount; installation and processing are a service and are left out.</p>
      ${tracked ? seg('mspace', sp, [['all', 'Every space'], ...SPACES.map((s) => [s, s])]) : '<p class="small muted">Edge bands are counted per home on the quotes, not per module: no split by space.</p>'}
      ${groups.length > 1 ? seg('grp', S.grp, [['all', 'Every group'], ...groups.map(([g]) => [g, ESC(g)])]) : ''}
      <div class="flt"><input type="search" id="ymatq" placeholder="Find by name, code or range" value="${ESC(S.q)}"></div>
      <div class="tw"><table class="r2pt"><thead><tr><th></th><th>${ESC(cat?.label ?? '')}</th><th class="n">Homes</th><th class="n">Share of homes</th><th class="n">Quantity</th><th class="n">Value</th><th></th>${tracked ? `<th class="n">On modules${sp === 'all' ? '' : `, ${ESC(sp.toLowerCase())}`}</th><th>Kitchen · Living · Bedroom · Bathroom</th><th>Most on, every space</th>` : ''}</tr></thead><tbody>
        ${rows.slice(0, S.n).map((x) => { const h = x.homes.HL + x.homes.DC; return `<tr class="click" data-mat="${ESC(x.key)}"><td>${pic(x)}</td><td><b>${ESC(x.name)}</b>${x.sub ? `<div class="why">${ESC(x.sub)}</div>` : ''}</td><td class="n">${num(h)}<div class="why">HL ${num(x.homes.HL)} · DC ${num(x.homes.DC)}</div></td><td class="n">${pc(h / homesAll)}</td><td class="n">${qty(x.qty, x.unit)}${x.mixed ? ' <span class="muted" title="also in other units">+</span>' : ''}</td><td class="n">${money(x.value)}</td><td>${bar(x.value / catV * 4)}</td>${tracked ? `<td class="n">${num(sp === 'all' ? x.onModules : x.spaces[sp]?.pieces)}</td><td class="small">${SPACES.map((s) => num(x.spaces[s]?.pieces ?? 0)).join(' · ')}</td><td>${x.top ? `<a href="#" data-mv="${x.top.id}">${ESC(x.top.code)}</a>` : ''}</td>` : ''}</tr>`; }).join('')}
      </tbody></table></div>${rows.length > S.n ? `<p><button type="button" class="btn" id="ymatmore">Show ${num(Math.min(150, rows.length - S.n))} more of ${num(rows.length)}</button></p>` : ''}
      ${src(Y)}`;
    m.querySelector('.yfun').onclick = (e) => { const b = e.target.closest('[data-cat]'); if (b) { S.cat = b.dataset.cat; S.grp = 'all'; S.n = 150; materials(m, H); } };
    const gg = m.querySelector('[data-seg="grp"]'); if (gg) gg.onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) { S.grp = b.dataset.k; S.n = 150; materials(m, H); } };
    const sg = m.querySelector('[data-seg="mspace"]'); if (sg) sg.onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) { S.mspace = b.dataset.k; materials(m, H); } };
    const f = m.querySelector('#ymatq'); f.oninput = () => { S.q = f.value; clearTimeout(f.t); f.t = setTimeout(() => materials(m, H).then(() => { const g = m.querySelector('#ymatq'); g.focus(); g.setSelectionRange(g.value.length, g.value.length); }), 250); };
    const more = m.querySelector('#ymatmore'); if (more) more.onclick = () => { S.n += 150; materials(m, H); };
    m.querySelectorAll('[data-mat]').forEach((el) => { el.onclick = () => material(el.dataset.mat, H); });
  }
  /** one material: its homes and value, the spaces and modules that carry it */
  async function material(key, H) {
    const r = await fetch(`/api/year/material?key=${encodeURIComponent(key)}`), d = await r.json(); if (!r.ok) return;
    const x = d.material, h = x.homes.HL + x.homes.DC, tot = SPACES.reduce((a, s) => a + (x.spaces[s]?.pieces ?? 0), 0);
    H.openDrawer(`Last year's R2P · ${CATS.find(([k]) => k === x.cat)?.[1] ?? x.cat}`, x.name, `${x.pic ? `<div class="uimg ybig" style="background-image:url('/pictures/${ESC(x.pic)}')"></div>` : x.hex ? `<div class="uimg ybig" style="background:${ESC(x.hex)}"></div>` : ''}
      <dl class="facts">${x.sub ? `<dt>What it is</dt><dd>${ESC(x.sub)}</dd>` : ''}<dt>Homes</dt><dd><b>${num(h)}</b> (HomeLane ${num(x.homes.HL)}, DesignCafe ${num(x.homes.DC)})</dd><dt>Quantity</dt><dd>${qty(x.qty, x.unit)}</dd><dt>Value</dt><dd>${money(x.value)} <span class="muted small">before discount</span></dd>${tot ? `<dt>On modules</dt><dd>${num(x.onModules)} pieces</dd>` : ''}</dl>
      ${tot ? `<h4>By space</h4><div class="tw"><table class="r2pt"><thead><tr><th>Space</th><th class="n">Pieces carrying it</th><th class="n">Homes</th><th></th></tr></thead><tbody>${SPACES.map((s) => `<tr><td>${s}</td><td class="n">${num(x.spaces[s]?.pieces ?? 0)}</td><td class="n">${num(x.spaces[s]?.homes ?? 0)}</td><td>${bar((x.spaces[s]?.pieces ?? 0) / tot)}</td></tr>`).join('')}</tbody></table></div>
      <h4>The cabinets that carry it most</h4><div class="cgrid">${x.mods.map((mm) => card(mm, `${num(mm.n)} pieces`)).join('')}</div>${x.partMods?.length ? `<p class="small ypart"><span class="muted">And on parts cut to the site:</span> ${x.partMods.map((mm) => `<a href="#" data-mv="${mm.id}">${ESC(mm.code)}</a> <span class="muted">${ESC(mm.name)} ${num(mm.n)}</span>`).join(' · ')}</p>` : ''}` : '<p class="small muted">Counted per home on the quotes, not per module.</p>'}`, true);
    window.ModuleView?.thumbs(document.querySelector('#dwBody'));
  }

  // ---------- A, B and C at lines a person sets (src/lines.mjs, /api/year/lines; PD, 30 Nov 2026: "set thresholds on what
  // can go into A, B and C ... the number of projects, the number of units used ... or a percentage ... cap")
  const LS = { L: null, inc: null, sel: 'laminates', tier: 'all', q: '', n: 200, t: null, base: null };
  const FIELDS = [['homes', 'Homes, at least', 'number of homes'], ['units', 'Units, at least', "in the list's unit"], ['unitsPct', 'Inside % of units', 'most used first'], ['homesPct', '% of homes, at least', ''], ['cap', 'Cap, items', 'most homes first']];
  const qs = () => `l=${encodeURIComponent(JSON.stringify(LS.L))}&inc=${encodeURIComponent(LS.inc.join(','))}`;
  const tierChip = (c) => `<span class="abc ${c}">${c}</span>`;
  function editorRow(id, label, unit) {
    const l = LS.L[id], inp = (t, k) => `<input class="yln" type="number" min="0" ${/Pct$/.test(k) ? 'max="100" step="0.1"' : 'step="1"'} data-l="${id}" data-t="${t}" data-k="${k}" value="${l[t][k] ?? ''}" aria-label="${ESC(label)} ${t} ${k}">`;
    const mode = (t) => `<select class="yln" data-l="${id}" data-t="${t}" data-k="mode" aria-label="${ESC(label)} ${t} met"><option value="any"${l[t].mode === 'any' ? ' selected' : ''}>any</option><option value="all"${l[t].mode === 'all' ? ' selected' : ''}>all</option></select>`;
    return `<tr><th scope="row"><b>${ESC(label)}</b><div class="why">${ESC(unit ?? '')}</div></th>
      <td><select class="yln" data-l="${id}" data-k="brand" aria-label="${ESC(label)} homes counted"><option value="both"${l.brand === 'both' ? ' selected' : ''}>both brands</option><option value="either"${l.brand === 'either' ? ' selected' : ''}>either brand</option></select></td>
      ${['A', 'B'].map((t) => FIELDS.map(([k]) => `<td class="${t === 'A' ? 'ya' : 'yb'}">${inp(t, k)}</td>`).join('') + `<td class="${t === 'A' ? 'ya' : 'yb'}">${mode(t)}</td>`).join('')}</tr>`;
  }
  async function linesPage(m, H) {
    if (!LS.L) { const r0 = await fetch('/api/year/lines'), d0 = await r0.json(); if (!r0.ok) throw new Error(d0.error); LS.L = d0.lines; LS.inc = d0.include; LS.base = d0; }
    const D = LS.base;
    m.innerHTML = `${head('year-lines', 'A, B and C', 'Set the lines for each list and see what comes out: which items fall in A, B and C, how much of each list they carry, and how many of the year\'s homes A alone, and A and B, could be built from in full. Nothing is kept until you save.')}
      <div id="ylres"></div>
      <h3 class="sec">The lines</h3>
      <p class="small muted">For each list, A and then B: an item goes in when it meets <b>any</b> (or <b>all</b>) of the lines you fill in; blank lines are not used. Homes count both brands together, or in either brand on its own. A cap keeps the tier to that many items, most homes first; the rest fall to the next tier. B is drawn from what A leaves; C is the rest.</p>
      <div class="tw"><table class="r2pt ylt"><thead><tr><th rowspan="2">List</th><th rowspan="2">Homes counted</th><th colspan="6" class="ya">Catalogue A</th><th colspan="6" class="yb">Catalogue B</th></tr>
        <tr>${['A', 'B'].map((t) => FIELDS.map(([, l, h]) => `<th class="${t === 'A' ? 'ya' : 'yb'}" title="${ESC(h)}">${ESC(l)}</th>`).join('') + `<th class="${t === 'A' ? 'ya' : 'yb'}">Met</th>`).join('')}</tr></thead>
        <tbody>${D.names.map(([id, label]) => editorRow(id, label, ({ boards: 'sq ft', prelam: 'sq ft', laminates: 'sq ft', fronts: 'sq ft', edgebands: 'metres', hardware: 'pieces', handles: 'pieces', glass: 'pieces', cabinets: 'pieces', parts: 'pieces' })[id])).join('')}</tbody></table></div>
      <div class="flt"><button type="button" class="btn" id="ylall">Set every list to the first list's lines</button> <button type="button" class="btn" id="ylplat">Back to the platform's lines</button> <button type="button" class="btn pri" id="ylsave">Save these lines</button> <span class="small muted" id="ylsaved">${D.saved ? `Saved by ${ESC(D.saved.by)} on ${ESC(new Date(D.saved.at).toLocaleString('en-IN'))}.` : 'Nothing saved yet: the platform\'s lines until you save.'}</span></div>
      <div id="yldet"></div>`;
    const res = m.querySelector('#ylres'), det = m.querySelector('#yldet');
    async function refresh() {
      const r = await fetch(`/api/year/lines?${qs()}`), d = await r.json();
      if (!r.ok) { res.innerHTML = `<p class="err">${ESC(d.error)}</p>`; return; }
      const C = d.check, card = (k, lab, cls) => `<div class="dcard ${cls}"><h4>${lab}</h4><div class="big">${pc(C.both[k].share)}</div><p>${num(C.both[k].projects)} of ${num(C.both.projects)} homes served in full. HomeLane ${pc(C.HL[k].share)}, DesignCafe ${pc(C.DC[k].share)}</p></div>`;
      res.innerHTML = `${C ? `<div class="dcards">${card('A', 'Catalogue A alone', 'a')}${card('AB', 'Catalogue A and B', 'b')}<div class="dcard c"><h4>A home one or two short</h4><div class="big">${pc(C.both.near.A[2].share)}</div><p>of homes have at most 2 items outside A; ${pc(C.both.near.AB[2].share)} at most 2 outside A and B</p></div></div>
        <p class="small muted">The homes check counts the lists ticked below (${ESC(d.include.map((x) => d.lists.find((l) => l.id === x)?.label ?? x).join(', '))}): a home is served in full when every item it used in them is in the catalogue. Exact items only: lookalikes and cabinets that fit are not counted here.</p>` : '<p class="muted">Tick at least one list for the homes check.</p>'}
        <div class="tw"><table class="r2pt"><thead><tr><th>In the homes check</th><th>List</th><th class="n">Items</th><th class="n">A</th><th class="n">B</th><th class="n">C</th><th class="n">Units in A</th><th class="n">Units in A and B</th><th class="n">Value in A</th><th class="n">Homes held back by this list alone</th></tr></thead><tbody>
          ${d.lists.map((l) => { const g = C?.both.lists.find((x) => x.id === l.id); return `<tr class="click${LS.sel === l.id ? ' ysel' : ''}" data-sel="${l.id}"><td><input type="checkbox" data-inc="${l.id}" ${l.inCheck ? 'checked' : ''} aria-label="${ESC(l.label)} in the homes check"></td><td><b>${ESC(l.label)}</b></td><td class="n">${num(l.items)}</td><td class="n"><b>${num(l.A)}</b></td><td class="n">${num(l.B)}</td><td class="n">${num(l.C)}</td><td class="n">${pc(l.unitsA)}</td><td class="n">${pc(l.unitsAB)}</td><td class="n">${pc(l.valueA)}</td><td class="n">${g ? num(g.onlyA) : ''}</td></tr>`; }).join('')}
          <tr class="ytot"><td></td><td><b>Every list</b></td><td class="n">${num(d.lists.reduce((a, l) => a + l.items, 0))}</td><td class="n"><b>${num(d.lists.reduce((a, l) => a + l.A, 0))}</b></td><td class="n">${num(d.lists.reduce((a, l) => a + l.B, 0))}</td><td class="n">${num(d.lists.reduce((a, l) => a + l.C, 0))}</td><td colspan="4"></td></tr>
        </tbody></table></div>
        <p class="small muted">Units in A: the share of the list's own units (sq ft, metres, pieces) the items in A carry. Homes held back by this list alone: homes that would be served in full by A if this list's items were all in A, every other list already there.</p>`;
      res.querySelectorAll('[data-inc]').forEach((el) => { el.onclick = (e) => e.stopPropagation(); el.onchange = () => { LS.inc = el.checked ? [...new Set([...LS.inc, el.dataset.inc])] : LS.inc.filter((x) => x !== el.dataset.inc); later(); }; });
      res.querySelectorAll('[data-sel]').forEach((el) => { el.onclick = () => { LS.sel = el.dataset.sel; LS.n = 200; refresh(); }; });
      await detail();
    }
    async function detail() {
      const r = await fetch(`/api/year/lines/items?list=${LS.sel}&${qs()}`), d = await r.json(); if (!r.ok) { det.innerHTML = `<p class="err">${ESC(d.error)}</p>`; return; }
      const label = d.names.find(([id]) => id === LS.sel)?.[1] ?? LS.sel, q = LS.q.trim().toLowerCase();
      const rows = d.items.filter((x) => (LS.tier === 'all' || x.c === LS.tier) && (!q || `${x.name} ${x.sub ?? ''}`.toLowerCase().includes(q)));
      const n = { A: 0, B: 0, C: 0 }; for (const x of d.items) n[x.c]++;
      const mod = LS.sel === 'cabinets' || LS.sel === 'parts';
      det.innerHTML = `<h3 class="sec">${ESC(label)}: item by item</h3>
        <div class="flt">${seg('ytier', LS.tier, [['all', `Every item ${num(d.items.length)}`], ['A', `A ${num(n.A)}`], ['B', `B ${num(n.B)}`], ['C', `C ${num(n.C)}`]])}<input type="search" id="ylq" placeholder="Find an item" value="${ESC(LS.q)}"></div>
        <div class="tw"><table class="r2pt"><thead><tr><th></th><th>Item</th><th class="n">Homes</th><th class="n">HomeLane</th><th class="n">DesignCafe</th><th class="n">Units</th><th class="n">Share of units</th><th class="n">Starts at</th><th>Why</th></tr></thead><tbody>
          ${rows.slice(0, LS.n).map((x) => `<tr${mod ? ` class="click" data-mv="${x.module}"` : ''}><td>${tierChip(x.c)}</td><td><b>${ESC(x.name)}</b>${x.sub ? `<div class="why">${ESC(x.sub)}</div>` : ''}</td><td class="n"><b>${num(x.homes.HL + x.homes.DC)}</b></td><td class="n">${num(x.homes.HL)}</td><td class="n">${num(x.homes.DC)}</td><td class="n">${qty(x.units, x.unit)}</td><td class="n">${(100 * x.share).toFixed(x.share < 0.001 ? 3 : 2)}%</td><td class="n">${(100 * x.startsAt).toFixed(1)}%</td><td class="small">${ESC(x.why.join('; ') || (x.c === 'C' ? 'meets no line for A or B' : ''))}</td></tr>`).join('')}
        </tbody></table></div>${rows.length > LS.n ? `<p><button type="button" class="btn" id="ylmore">Show ${num(Math.min(200, rows.length - LS.n))} more of ${num(rows.length)}</button></p>` : ''}
        <p class="small muted">Starts at: where the item begins in the list's running total of units, most used first (the line "inside % of units" keeps those that start before it).</p>`;
      det.querySelector('[data-seg="ytier"]').onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) { LS.tier = b.dataset.k; LS.n = 200; detail(); } };
      const f = det.querySelector('#ylq'); f.oninput = () => { LS.q = f.value; clearTimeout(f.t); f.t = setTimeout(() => detail().then(() => { const g = det.querySelector('#ylq'); g.focus(); g.setSelectionRange(g.value.length, g.value.length); }), 250); };
      const more = det.querySelector('#ylmore'); if (more) more.onclick = () => { LS.n += 200; detail(); };
    }
    const later = () => { clearTimeout(LS.t); LS.t = setTimeout(refresh, 350); };
    m.querySelector('.ylt').oninput = (e) => {
      const el = e.target.closest('.yln'); if (!el) return; const l = LS.L[el.dataset.l];
      if (el.dataset.k === 'brand') l.brand = el.value; else if (el.dataset.k === 'mode') l[el.dataset.t].mode = el.value; else l[el.dataset.t][el.dataset.k] = el.value === '' ? null : Number(el.value);
      later();
    };
    m.querySelector('#ylall').onclick = () => { const first = JSON.stringify(LS.L[D.names[0][0]]); for (const [id] of D.names) LS.L[id] = JSON.parse(first); linesPage(m, H); };
    m.querySelector('#ylplat').onclick = () => { for (const [id] of D.names) LS.L[id] = structuredClone(D.platform); linesPage(m, H); };
    m.querySelector('#ylsave').onclick = async () => {
      const r = await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lines: { which: 'year', values: { lines: LS.L, include: LS.inc } } }) }), d = await r.json();
      m.querySelector('#ylsaved').textContent = r.ok ? `Saved on ${new Date(d.lines?.year?.at ?? Date.now()).toLocaleString('en-IN')}.` : `Not saved: ${d.error}`;
      if (r.ok) LS.base = { ...LS.base, saved: { by: d.lines.year.by, at: d.lines.year.at } };
    };
    await refresh();
  }

  async function render(id, m, H) {
    try {
      if (id === 'year-overview') await overview(m, H);
      else if (id === 'year-modules') await modules(m, H);
      else if (id === 'year-sizes') await sizes(m, H);
      else if (id === 'year-lines') await linesPage(m, H);
      else await materials(m, H);
      m.querySelectorAll('.ytabs [data-go], .lede [data-go]').forEach((el) => { el.onclick = (e) => { e.preventDefault(); H.go(el.dataset.go); }; });
    } catch (e) { m.innerHTML = `${head(id, 'Last year\'s R2P', '')}<p class="err">${ESC(e.message)}</p>`; }
  }
  window.Year = { owns: (id) => OWN.some(([t]) => t === id), nav: () => TABS, render };
})();
