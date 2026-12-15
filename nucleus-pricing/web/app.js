// Nucleus Pricing: the page (PD, 27 Nov 2026: "as cleanly, as simply, as clearly as possible"). Everything is worked
// out here from /api/pricing, the snapshot: HomeLane's pricing dump (price versions, input prices, markups) and, beside
// it since 30 Nov 2026, DesignCafe's price export in the same shape (one export, no price versions).
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (n, d = 0) => (n == null ? '' : Number(n).toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d }));
  const rs = (n) => (n == null ? '' : `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: n < 10 ? 2 : 0 })}`);
  const x = (m) => (m == null ? '' : `${Number(m).toFixed(2)}×`);
  const chg = (a, b) => (a == null || b == null || !b ? '' : (() => { const c = (a / b - 1) * 100; return `<span class="${c > 0.05 ? 'up' : c < -0.05 ? 'down' : 'mute'}">${c > 0 ? '+' : ''}${c.toFixed(Math.abs(c) < 10 ? 1 : 0)}%</span>`; })());
  const pctTxt = (c) => `${c > 0 ? '+' : ''}${c.toFixed(0)}%`;
  const date = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const brandName = (b) => ({ DC: 'DesignCafe', QP: 'QP' })[b] ?? b[0] + b.slice(1).toLowerCase();
  const short = (I) => I.label.split(' (')[0];
  // ALL: the snapshot (HomeLane at its top, DesignCafe under .designcafe); P: the brand on show
  let ALL = null, P = null, brand = 'homelane', tab = 'overview';
  const S = { type: 'boards', q: '', changed: false, shared: false, shown: 0, mq: '', odd: false, mshown: 0 };
  const data = (b) => (b === 'designcafe' ? ALL.designcafe : ALL);
  const other = () => data(brand === 'designcafe' ? 'homelane' : 'designcafe');
  const one = () => P.versions.length === 1;
  const asOf = (B) => (B.versions.length === 1 ? `${B.versions[0].name} export` : `${B.versions[B.latest].name} version`);

  const median = (a) => { const s = a.filter((v) => v != null && Number.isFinite(v)).sort((p, q) => p - q); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  // the version about a year before the current one
  const yearAgo = () => { const t = new Date(P.versions[P.latest].created) - 365 * 864e5; let best = 0; P.versions.forEach((v, i) => { if (i < P.latest && Math.abs(new Date(v.created) - t) < Math.abs(new Date(P.versions[best].created) - t)) best = i; }); return best; };
  const changes = (items, v) => { let c = 0, n = 0, gone = 0; if (v < 1) return { c, n, gone }; for (const it of items) { const a = it.prices[v], b = it.prices[v - 1]; if (a != null && b != null && a !== b) c++; else if (a != null && b == null) n++; else if (a == null && b != null) gone++; } return { c, n, gone }; };
  /** the same item in both brands (Nucleus's ids are shared): HomeLane's current price against DesignCafe's, per kind */
  function pair(key) {
    const H = ALL, D = ALL.designcafe, hI = H.inputs.find((i) => i.key === key), dI = D?.inputs.find((i) => i.key === key);
    const h = new Map(hI.items.filter((it) => it.prices[H.latest] != null).map((it) => [it.id, it.prices[H.latest]]));
    const d = new Map((dI?.items ?? []).filter((it) => it.prices[D.latest] != null).map((it) => [it.id, it.prices[D.latest]]));
    const r = []; let both = 0, same = 0, higher = 0, lower = 0;
    for (const [id, dp] of d) { const hp = h.get(id); if (hp == null) continue; both++; if (dp === hp) same++; else { if (dp > hp) higher++; else lower++; if (dp > 0.01 && hp > 0.01) r.push(dp / hp - 1); } }
    return { key, label: short(hI), h: h.size, d: d.size, both, same, higher, lower, med: r.length ? median(r) * 100 : null };
  }

  function chart(series, opts = {}) {
    // series: [{ label, values (per version), colour, band: [lo[], hi[]] }]
    const vs = opts.versions ?? P.versions, W = 760, H = opts.h ?? 220, pl = 44, pr = 12, pt = 12, pb = 34, V = vs.length;
    if (V < 2) return '';
    const all = series.flatMap((s) => [...s.values, ...(s.band ? [...s.band[0], ...s.band[1]] : [])]).filter((v) => v != null);
    let lo = Math.min(...all), hi = Math.max(...all); if (opts.from0) lo = Math.min(0, lo); const pad = (hi - lo) * 0.08 || 0.5; lo -= pad; hi += pad;
    const X = (i) => pl + (i * (W - pl - pr)) / (V - 1), Y = (v) => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
    const line = (vals) => vals.map((v, i) => (v == null ? null : `${X(i).toFixed(1)},${Y(v).toFixed(1)}`)).filter(Boolean).join(' ');
    const ticks = 4, grid = Array.from({ length: ticks + 1 }, (_, k) => lo + ((hi - lo) * k) / ticks);
    const xl = vs.map((v, i) => (i % 3 === 0 || i === V - 1 ? `<text x="${X(i)}" y="${H - 12}" text-anchor="middle">${esc(v.name.replace(/(\w{3})\w*\s(\d{2})(\d{2})/, '$1 $3'))}</text>` : '')).join('');
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(opts.label ?? '')}">
      ${grid.map((g) => `<line x1="${pl}" x2="${W - pr}" y1="${Y(g)}" y2="${Y(g)}" stroke="var(--line)"/><text x="${pl - 6}" y="${Y(g) + 4}" text-anchor="end">${opts.fmt ? opts.fmt(g) : g.toFixed(2)}</text>`).join('')}
      ${series.map((s) => s.band ? `<polygon fill="${s.colour}" opacity=".14" points="${[...s.band[1].map((v, i) => `${X(i)},${Y(v)}`), ...s.band[0].map((v, i) => `${X(i)},${Y(v)}`).reverse()].join(' ')}"/>` : '').join('')}
      ${series.map((s) => `<polyline fill="none" stroke="${s.colour}" stroke-width="2" points="${line(s.values)}"/>`).join('')}${xl}</svg>
      ${series.length > 1 ? `<div class="note">${series.map((s) => `<span style="color:${s.colour}">■</span> ${esc(s.label)}`).join(' &nbsp; ')}</div>` : ''}`;
  }
  const spark = (vals) => { const v = vals.map((p, i) => [i, p]).filter(([, p]) => p != null); if (v.length < 2) return ''; const lo = Math.min(...v.map((a) => a[1])), hi = Math.max(...v.map((a) => a[1])) || 1, n = vals.length - 1; return `<svg width="90" height="22" viewBox="0 0 90 22"><polyline fill="none" stroke="var(--acc)" stroke-width="1.5" points="${v.map(([i, p]) => `${(i / n) * 88 + 1},${hi === lo ? 11 : 20 - ((p - lo) / (hi - lo)) * 18}`).join(' ')}"/></svg>`; };
  const card = (n, l) => `<div class="card"><div class="n">${n}</div><div class="l">${l}</div></div>`;
  const COLOURS = ['#1f5f8b', '#b5361f', '#2f7a43', '#8a5a00', '#6b4aa0', '#0f7b7b', '#a0466e', '#5d6570'];

  // ---------- Overview
  function overview() {
    if (one()) return overviewExport();
    const V = P.versions, L = P.latest, cur = V[L], first = V[0], vm = P.markups.variant, mNow = vm.trend[L], m0 = vm.trend[0];
    const inputsNow = P.inputs.reduce((s, i) => s + i.items.filter((it) => it.prices[L] != null).length, 0);
    // each kind of input: how many items' prices moved since first priced, and by how much
    const moved = P.inputs.map((I) => { const r = []; let n = 0; for (const it of I.items) { const f = it.prices.findIndex((p) => p != null && p > 0), now = it.prices[L]; if (f < 0 || f >= L || now == null) continue; n++; if (now !== it.prices[f]) r.push(now / it.prices[f] - 1); } const up = r.filter((c) => c > 0).length; return { I, n, changed: r.length, up, down: r.length - up, med: r.length ? median(r) * 100 : null, now: changes(I.items, L).c }; });
    const isOdd = (m) => m.raw.median < 1 || m.raw.median > 10, odd = vm.latest.module.filter(isOdd).length, withOdd = vm.latest.module.filter((m) => m.placeholders).length;
    const cities = vm.latest.city.slice().sort((a, b) => a.median - b.median);
    $('#main').innerHTML = `<div class="cards">
      ${card(V.length, `price versions, ${esc(first.name)} to ${esc(cur.name)}`)}
      ${card(esc(cur.name), `current version, published ${date(cur.published)}`)}
      ${card(cur.cities.length, `cities priced (${first.cities.length} in ${esc(first.name)})`)}
      ${card(esc(cur.brands.map(brandName).join(', ')), `brands priced${ALL.designcafe ? ' (DesignCafe has its own export)' : ' (no DesignCafe)'}`)}
      ${card(num(inputsNow), 'input items priced in the current version')}
      ${card(x(mNow.median), `median markup now (${x(m0.median)} in ${esc(first.name)})`)}</div>
      <div class="key"><b>What the data says</b><ul>
        <li><b>A selling price in Nucleus is cost × markup.</b> The cost comes from the module's bill of materials priced at the input prices; the markup is a multiplier set for each product, module and city in each price version.</li>
        <li><b>Markups have gone up:</b> the median is ${x(mNow.median)} in ${esc(cur.name)}, against ${x(m0.median)} in ${esc(first.name)} (${pctTxt((mNow.median / m0.median - 1) * 100)}). 80% of all markups now sit between ${x(mNow.p10)} and ${x(mNow.p90)}.</li>
        <li><b>Cities differ by up to ${pctTxt((cities.at(-1).median / cities[0].median - 1) * 100)}:</b> ${esc(cities[0].name)} is lowest at ${x(cities[0].median)}, ${esc(cities.at(-1).name)} highest at ${x(cities.at(-1).median)}.</li>
        <li><b>Markups do not change with the finish, the design or the board</b> in the current version: one value each. The separate city markups and wardrobe markups are all 1.00, so they change nothing.</li>
        <li><b>${num(mNow.placeholders)} markups, in ${num(withOdd)} modules, are below 1× or above 10×</b>, such as 999×: placeholders rather than prices, left out of the figures here. For ${num(odd)} modules most markups are placeholders (see Markups). There were ${num(m0.placeholders)} in ${esc(first.name)}.</li>
        <li><b>Input prices barely move:</b> most items cost the same today as when first priced. Finishes moved most (${num(moved[1].changed)} of ${num(moved[1].n)}), then boards (${num(moved[0].changed)} of ${num(moved[0].n)}); edge band, legs and sub-designs have not changed at all. So price rises have come through the markups, not the costs.</li></ul></div>
      <div class="two"><div class="panel"><h2 style="margin-top:0">Markup over time</h2>${chart([{ label: 'median markup', values: vm.trend.map((s) => s.median), colour: COLOURS[0], band: [vm.trend.map((s) => s.p10), vm.trend.map((s) => s.p90)] }], { label: 'median markup by version', fmt: (g) => `${g.toFixed(1)}×` })}
        <p class="note">The line is the median markup across every product, module and city in each version; the shaded band holds the middle 80%. Placeholder markups (below 1× or above 10×) are left out.</p></div>
      <div class="panel"><h2 style="margin-top:0">Input prices: what has moved</h2><div class="wrap"><table><thead><tr><th>Input</th><th class="n">Items</th><th class="n">Changed since first priced</th><th class="n">Up / down</th><th class="n">Median change, of those</th><th class="n">Changed in ${esc(cur.name)}</th></tr></thead><tbody>
        ${moved.map((m) => `<tr><td>${esc(short(m.I))}</td><td class="n">${num(m.n)}</td><td class="n">${num(m.changed)} <span class="mute">(${m.n ? Math.round((100 * m.changed) / m.n) : 0}%)</span></td><td class="n">${m.changed ? `<span class="up">${num(m.up)}</span> / <span class="down">${num(m.down)}</span>` : ''}</td><td class="n">${m.med == null ? '' : pctTxt(m.med)}</td><td class="n">${num(m.now)}</td></tr>`).join('')}</tbody></table></div>
        <p class="note">Items priced in the first version they appear and now. A change compares today's base price with the first one.</p></div></div>
      <p class="src">Source: Nucleus's pricing database (nucleus_prices_preprod_8080), MySQL dump of 6 Nov 2026, all 15 tables; names from the Nucleus config dump of the same day as SKU Creator V2 staged it. Read-only, summarised by npm run snapshot. Snapshot made ${date(ALL.made.slice(0, 10))}.</p>`;
  }

  // a brand with one export and no price versions (DesignCafe): what it holds, and against HomeLane
  function overviewExport() {
    const cur = P.versions[0], vm = P.markups.variant, now = vm.trend[0], F = { ...P.facts, values: Array.isArray(P.facts?.values) ? P.facts.values : null }, H = ALL, hNow = H.markups.variant.trend[H.latest];
    const priced = P.inputs.reduce((s, I) => s + I.items.length, 0), off = P.inputs.reduce((s, I) => s + I.items.filter((it) => it.off).length, 0), cent = P.inputs.reduce((s, I) => s + I.items.filter((it) => it.prices[0] <= 0.01).length, 0);
    const pairs = P.inputs.map((I) => pair(I.key)), cities = vm.latest.city.slice().sort((a, b) => a.median - b.median);
    const bvm = F.boardVsModule, topCity = bvm ? Object.entries(bvm.cities).sort((a, b) => b[1] - a[1])[0] : null;
    const allOne = (m) => m && m.rows && m.byVersion[0].min === 1 && m.byVersion[0].max === 1;
    const anyFD = ['finish', 'design'].every((d) => (vm.latest[d] ?? []).length === 1 && vm.latest[d][0].key === '0');
    const sharedTxt = pairs.filter((p) => p.both).map((p) => `${esc(p.label.toLowerCase())} ${num(p.both)} (${num(p.same)} at the same price${p.med != null ? `; of the rest, DesignCafe's median is ${pctTxt(p.med)} against HomeLane's` : ''})`).join('; ');
    $('#main').innerHTML = `<div class="cards">
      ${card(esc(cur.name), 'DesignCafe’s price export; the files carry no price version')}
      ${card(cur.cities.length, 'cities priced')}
      ${card(esc(cur.brands.map(brandName).join(', ')), 'brands, from its categories (-DC, -QP)')}
      ${card(num(priced), `input items priced (${num(off)} switched off in Nucleus)`)}
      ${card(x(now.median), `median markup (HomeLane ${x(hNow.median)} in ${esc(H.versions[H.latest].name)})`)}
      ${card(num(now.placeholders), 'placeholder markups (below 1× or above 10×)')}</div>
      <div class="key"><b>What the data says</b><ul>
        <li><b>One export, no history.</b> DesignCafe's files are Nucleus's own price export of ${esc(cur.name)}, with no price version, so nothing here shows a change over time. Its ids are Nucleus's own, the same as HomeLane's, so its names come from the same config dump.</li>
        <li><b>Markups sit in a narrow band:</b> the median is ${x(now.median)}, 80% sit between ${x(now.p10)} and ${x(now.p90)}, all between ${x(now.min)} and ${x(now.max)}${F.values ? `, using just ${num(F.values.length)} values` : ''}. HomeLane's median is ${x(hNow.median)}.</li>
        <li><b>${F.byCity && F.byCity.vary === F.byCity.keys ? 'No module has the same markup in every city' : `${num(F.byCity?.vary)} of ${num(F.byCity?.keys)} module markups differ between cities`}</b>${cities.length ? `; the city medians run from ${x(cities[0].median)} (${esc(cities[0].name)}) to ${x(cities.at(-1).median)} (${esc(cities.at(-1).name)})` : ''}.</li>
        ${bvm ? `<li><b>Board markups ${bvm.differ ? 'mostly match' : 'match'} the module markups</b>: ${num(bvm.same)} rows are the same${bvm.differ ? `, ${num(bvm.differ)} differ, most in ${esc(topCity[0])} (${num(topCity[1])})` : ''}. HomeLane's board markups are the same as its module markups.</li>` : ''}
        <li><b>${anyFD ? 'Every markup is for any finish and any design' : 'Markups vary by finish or design'}</b>${anyFD ? ': one value per product, module and city' : ''}.${allOne(P.markups.wardrobe) && P.markups.city.every((c) => c.markup === 1) ? ' The city markups and the wardrobe internal set markups are all 1.00, so they change nothing.' : ''}</li>
        <li><b>${num(cent)} input items are priced at ₹0.01</b> (${P.inputs.filter((I) => I.items.some((it) => it.prices[0] <= 0.01)).map((I) => `${esc(short(I).toLowerCase())} ${num(I.items.filter((it) => it.prices[0] <= 0.01).length)}`).join(', ')}), and ${num(off)} are switched off in Nucleus.</li>
        ${sharedTxt ? `<li><b>Some inputs are the same Nucleus items HomeLane prices:</b> ${sharedTxt}. See Side by side.</li>` : ''}</ul></div>
      <div class="two"><div class="panel"><h2 style="margin-top:0">Input prices, and the same items at HomeLane</h2><div class="wrap"><table><thead><tr><th>Input</th><th class="n">Items</th><th class="n">Switched off</th><th class="n">At ₹0.01</th><th class="n">HomeLane prices it too</th><th class="n">Same price</th><th class="n">DesignCafe against HomeLane</th></tr></thead><tbody>
        ${P.inputs.map((I, k) => { const p = pairs[k]; return `<tr><td>${esc(short(I))}</td><td class="n">${num(I.items.length)}</td><td class="n">${num(I.items.filter((it) => it.off).length)}</td><td class="n">${num(I.items.filter((it) => it.prices[0] <= 0.01).length)}</td><td class="n">${p.both ? num(p.both) : ''}</td><td class="n">${p.both ? num(p.same) : ''}</td><td class="n">${p.med == null ? '' : pctTxt(p.med)}</td></tr>`; }).join('')}</tbody></table></div>
        <p class="note">HomeLane's price is its current version's (${esc(H.versions[H.latest].name)}). The last column is the median difference among items whose prices differ, leaving out ₹0.01 prices.</p></div>
      <div class="panel"><h2 style="margin-top:0">The markups it uses</h2><div class="wrap" style="max-height:420px"><table><thead><tr><th class="n">Markup</th><th class="n">Rows</th><th>Share</th></tr></thead><tbody>
        ${(F.values ?? []).map((v) => `<tr><td class="n"><b>${Number(v.markup.toFixed(4))}×</b></td><td class="n">${num(v.n)}</td><td><span class="hb" style="width:${Math.max(2, Math.round((v.n / vm.rows) * 200))}px"></span>${Math.round((100 * v.n) / vm.rows)}%</td></tr>`).join('')}</tbody></table></div>
        <p class="note">Every value in the module markups (${num(vm.rows)} rows: product, module and city), with how many rows use it.</p></div></div>
      <p class="src">Source: ${esc(P.source.dump)}, in ${esc(P.source.folder)}, read-only by npm run snapshot; names from ${esc(P.source.names)}. What each file held and what could not be placed: Price versions. Snapshot made ${date(ALL.made.slice(0, 10))}.</p>`;
  }

  // ---------- Input prices
  function inputs(more = false) {
    const I = P.inputs.find((i) => i.key === S.type), L = P.latest, q = S.q.trim().toLowerCase(), single = one();
    const Y = single ? 0 : yearAgo(), O = other(), oI = O?.inputs.find((i) => i.key === S.type), OL = O?.latest;
    const oMap = new Map((oI?.items ?? []).filter((it) => it.prices[OL] != null).map((it) => [it.id, it.prices[OL]]));
    const list = I.items.filter((it) => it.prices[L] != null && (!q || it.name.toLowerCase().includes(q) || it.group.toLowerCase().includes(q)) && (single || !S.changed || (it.prices[L - 1] != null && it.prices[L - 1] !== it.prices[L])) && (!S.shared || oMap.has(it.id)));
    if (!more) S.shown = 0;
    const page = list.slice(S.shown, S.shown + 200), ncol = single ? 5 : O ? 8 : 7;
    const ch = changes(I.items, L), first = (it) => it.prices.findIndex((p) => p != null);
    const vname = esc(P.versions[L].name), oname = O ? esc(O.label) : '', oas = O ? esc(asOf(O)) : '';
    const cards = single
      ? `${card(num(I.items.length), `${esc(I.label.toLowerCase())} priced in the ${vname} export`)}${card(num(I.items.filter((it) => it.off).length), 'switched off in Nucleus')}${card(num(I.items.filter((it) => it.prices[L] <= 0.01).length), 'priced at ₹0.01')}${card(num(I.items.filter((it) => oMap.has(it.id)).length), `priced by ${oname} too`)}`
      : `${card(num(I.items.filter((it) => it.prices[L] != null).length), `${esc(I.label.toLowerCase())} priced in ${vname}`)}${card(num(ch.c), `prices changed from ${esc(P.versions[L - 1].name)}`)}${card(num(ch.n), 'new in this version')}${card(num(ch.gone), 'dropped in this version')}`;
    const head = single
      ? `<th>Item</th><th>Group</th><th class="n">Price (${vname})</th><th class="n">${oname} now (${oas})</th><th class="n">${esc(P.label)} against ${oname}</th>`
      : `<th>Item</th><th>Group</th><th class="n">Now (${vname})</th><th class="n">Change from ${esc(P.versions[L - 1].name)}</th><th class="n">Change from ${esc(P.versions[Y].name)}</th><th class="n">Change since first priced</th>${O ? `<th class="n">${oname} (${oas})</th>` : ''}<th>All versions</th>`;
    const table = single ? { boards: 'Core Material Prices', finishes: 'Family Variant Prices', hardware: 'Hardware Prices', handles: 'Handle Prices', glass: 'Glass Prices', edgeband: 'Edgeband Prices', legs: 'Leg Prices', subdesigns: 'SubDesign Prices' }[I.key] : { boards: 'corematerialprices', finishes: 'variantprices', hardware: 'hardwareprices', handles: 'handleprices', glass: 'glassprices', edgeband: 'edgebandprices', legs: 'legprices', subdesigns: 'subdesignprices' }[I.key];
    if (!more) $('#main').innerHTML = `<div class="bar"><span class="seg" id="types">${P.inputs.map((i) => `<button data-k="${i.key}">${esc(short(i))}</button>`).join('')}</span></div>
      <div class="cards">${cards}</div>
      <div class="bar"><input id="q" placeholder="Search a name or group" value="${esc(S.q)}">${single ? '' : `<label class="note"><input type="checkbox" id="ch" ${S.changed ? 'checked' : ''} style="min-width:0;height:auto"> Only prices changed in this version</label>`}${O ? `<label class="note"><input type="checkbox" id="sh" ${S.shared ? 'checked' : ''} style="min-width:0;height:auto"> Only items ${oname} prices too</label>` : ''}<span class="note" id="cnt"></span></div>
      <div class="wrap"><table><thead><tr>${head}</tr></thead><tbody id="rows"></tbody></table></div><div id="morebox"></div>
      <p class="src">Source: ${single ? `${esc(table)} in DesignCafe's price export of ${vname}, each item's base price; names and groups from the config dump (the workbook's own where the config lacks the id). An item marked off is switched off in Nucleus.` : `${esc(table)} in the pricing dump, base prices per item in each price version; names and groups from the config dump.`}${O ? ` ${oname}'s price is for the same Nucleus item, in its ${oas}; the percentage is ${esc(single ? P.label : O.label)} against ${esc(single ? O.label : P.label)}.` : ''} Click a row for ${single ? 'its details' : 'its price in every version'}.</p>`;
    const html = page.map((it) => {
      const f = first(it), o = oMap.get(it.id), off = it.off ? ' <span class="tag">off</span>' : '';
      if (single) return `<tr class="click" data-id="${esc(it.id)}"><td>${esc(it.name)}${off}</td><td class="mute">${esc(it.group)}</td><td class="n"><b>${rs(it.prices[L])}</b></td><td class="n">${rs(o)}</td><td class="n">${chg(it.prices[L], o)}</td></tr>`;
      return `<tr class="click" data-id="${esc(it.id)}"><td>${esc(it.name)}${off}</td><td class="mute">${esc(it.group)}</td><td class="n"><b>${rs(it.prices[L])}</b></td><td class="n">${chg(it.prices[L], it.prices[L - 1])}</td><td class="n">${chg(it.prices[L], it.prices[Y])}</td><td class="n">${f >= 0 && f < L ? chg(it.prices[L], it.prices[f]) : ''}</td>${O ? `<td class="n">${o == null ? '' : `${rs(o)} ${chg(o, it.prices[L])}`}</td>` : ''}<td>${spark(it.prices)}</td></tr>`;
    }).join('');
    if (more) $('#rows').insertAdjacentHTML('beforeend', html); else $('#rows').innerHTML = html || `<tr><td colspan="${ncol}" class="mute">Nothing matches.</td></tr>`;
    S.shown += page.length;
    $('#cnt').textContent = `${num(list.length)} items`;
    $('#morebox').innerHTML = S.shown < list.length ? `<div class="more"><button class="link" id="more">Show the next ${num(Math.min(200, list.length - S.shown))} of ${num(list.length - S.shown)}</button></div>` : '';
    $('#more')?.addEventListener('click', () => inputs(true));
    document.querySelectorAll('#types button').forEach((b) => b.classList.toggle('on', b.dataset.k === S.type));
    if (!more) {
      $('#types').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { S.type = b.dataset.k; S.q = ''; inputs(); } });
      let t; $('#q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { S.q = e.target.value; inputs(); $('#q').focus(); $('#q').setSelectionRange(S.q.length, S.q.length); }, 250); });
      $('#ch')?.addEventListener('change', (e) => { S.changed = e.target.checked; inputs(); });
      $('#sh')?.addEventListener('change', (e) => { S.shared = e.target.checked; inputs(); });
      $('#rows').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) priceHistory(I, I.items.find((it) => it.id === tr.dataset.id), tr, ncol); });
    }
  }
  function priceHistory(I, it, tr, ncol) {
    const open = tr.nextElementSibling?.classList.contains('hist');
    document.querySelectorAll('tr.hist').forEach((r) => r.remove());
    if (open) return;
    const LABEL = { customer: 'Customer price', processing: 'Processing' };
    const extra = Object.keys(it).filter((k) => !['id', 'name', 'group', 'prices', 'off'].includes(k));
    const O = other(), oit = O?.inputs.find((i) => i.key === I.key)?.items.find((o) => o.id === it.id && o.prices.some((p) => p != null));
    // a table of an item's price in each version of a brand, newest first
    const history = (B, item) => { const ex = Object.keys(item).filter((k) => !['id', 'name', 'group', 'prices', 'off'].includes(k)); const rows = B.versions.map((v, i) => [v, i]).filter(([, i]) => item.prices[i] != null).reverse();
      return `<div class="wrap" style="max-height:220px"><table><thead><tr><th>${esc(B.label)} version</th><th class="n">Price</th>${B.versions.length > 1 ? '<th class="n">Change</th>' : ''}${ex.map((e) => `<th class="n">${LABEL[e] ?? e}</th>`).join('')}</tr></thead><tbody>
        ${rows.map(([v, i]) => { const prev = item.prices.slice(0, i).findLast?.((p) => p != null) ?? null; return `<tr><td>${esc(v.name)}</td><td class="n">${rs(item.prices[i])}</td>${B.versions.length > 1 ? `<td class="n">${chg(item.prices[i], prev)}</td>` : ''}${ex.map((e) => `<td class="n">${rs(item[e][i])}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`; };
    let body;
    if (one()) {
      body = `<p class="note" style="margin:6px 0">${esc(P.label)} prices it at <b>${rs(it.prices[0])}</b> in its ${esc(P.versions[0].name)} export${extra.map((e) => `, ${(LABEL[e] ?? e).toLowerCase()} ${rs(it[e][0])}`).join('')}.${it.off ? ' It is switched off in Nucleus.' : ''}${oit ? ` ${esc(O.label)} prices the same Nucleus item: its price in every version below.` : ` ${esc(O?.label ?? '')} does not price it.`}</p>
        ${oit ? `<div class="two"><div>${chart([{ label: 'price', values: oit.prices, colour: COLOURS[0] }], { h: 180, fmt: (g) => rs(g), label: 'price by version', versions: O.versions })}</div>${history(O, oit)}</div>` : ''}`;
    } else {
      body = `<div class="two" style="margin-top:8px"><div>${chart([{ label: 'price', values: it.prices, colour: COLOURS[0] }], { h: 180, fmt: (g) => rs(g), label: 'price by version' })}</div>${history(P, it)}</div>
        ${oit ? `<p class="note">${esc(O.label)} prices the same Nucleus item at <b>${rs(oit.prices[O.latest])}</b> in its ${esc(asOf(O))}${it.prices[P.latest] != null ? ` (${chg(oit.prices[O.latest], it.prices[P.latest])} against ${esc(P.label)} now)` : ''}${oit.off ? ', switched off there' : ''}.</p>` : ''}`;
    }
    tr.insertAdjacentHTML('afterend', `<tr class="hist"><td colspan="${ncol}"><div class="panel" style="margin:4px 0"><b>${esc(it.name)}</b> <span class="mute">${esc(it.group)}</span>${body}</div></td></tr>`);
  }

  // ---------- Markups
  function markups(more = false) {
    const vm = P.markups.variant, L = P.latest, now = vm.trend[L], q = S.mq.trim().toLowerCase(), single = one();
    const bar = (m, max) => `<span class="hb" style="width:${Math.max(2, Math.round((m / max) * 120))}px"></span>${x(m)}`;
    const cities = vm.latest.city.slice().sort((a, b) => b.median - a.median), cmax = cities[0].median;
    const isOdd = (m) => m.raw.median < 1 || m.raw.median > 10;
    const prods = vm.latest.product.filter((p) => !isOdd(p)).sort((a, b) => b.median - a.median), pmax = prods[0]?.median ?? 1;
    const oddP = vm.latest.product.filter(isOdd);
    const mods = vm.latest.module.filter((m) => (!q || m.name.toLowerCase().includes(q)) && (!S.odd || isOdd(m) || m.placeholders)).sort((a, b) => b.raw.n - a.raw.n);
    if (!more) S.mshown = 0;
    const page = mods.slice(S.mshown, S.mshown + 200);
    const modRows = page.map((m) => `<tr><td>${esc(m.name)}</td><td class="n"><b>${m.n ? x(m.median) : `<span class="up">${x(m.raw.median)}</span>`}</b></td><td class="n mute">${m.n ? `${x(m.p10)} to ${x(m.p90)}` : ''}</td><td class="n mute">${x(m.raw.min)} to ${x(m.raw.max)}</td><td class="n">${m.placeholders ? `<span class="up">${num(m.placeholders)}</span>` : ''}</td><td class="n mute">${num(m.raw.n)}</td></tr>`).join('');
    const whose = single ? `DesignCafe's markups in its export of ${esc(P.versions[0].name)}` : `the ${esc(P.versions[L].name)} version's markups, the current one`;
    if (more) { $('#mrows').insertAdjacentHTML('beforeend', modRows); }
    else $('#main').innerHTML = `<div class="key"><b>How to read a markup:</b> it is a multiplier on cost. A markup of ${x(now.median)} means the selling price, before discounts and tax, is ${now.median.toFixed(2)} times the cost Nucleus works out from the module's bill of materials. These are ${whose}.</div>
      <div class="cards">${card(x(now.median), `median markup across ${num(now.n)} markups`)}${card(`${x(now.p10)} to ${x(now.p90)}`, 'the middle 80% of markups')}${card(num(vm.latest.module.length), 'modules with a markup')}${card(num(now.placeholders), 'placeholder markups (below 1× or above 10×), left out of these figures')}</div>
      <div class="two"><div><h2>By city</h2><div class="wrap"><table><thead><tr><th>City</th><th>Median markup</th><th class="n">Middle 80%</th></tr></thead><tbody>${cities.map((c) => `<tr><td>${esc(c.name)}</td><td>${bar(c.median, cmax)}</td><td class="n mute">${x(c.p10)} to ${x(c.p90)}</td></tr>`).join('')}</tbody></table></div></div>
      <div><h2>By product (room)</h2><div class="wrap" style="max-height:760px"><table><thead><tr><th>Product</th><th>Median markup</th><th class="n">Markups</th></tr></thead><tbody>${prods.map((p) => `<tr><td>${esc(p.name)}</td><td>${bar(p.median, pmax)}</td><td class="n mute">${num(p.n)}</td></tr>`).join('')}</tbody></table></div>
      ${oddP.length ? `<p class="note">${oddP.length} more product${oddP.length > 1 ? 's' : ''} with a median below 1× or above 10× (placeholders, not prices): ${oddP.map((p) => `${esc(p.name)} ${x(p.raw.median)}`).join(', ')}.</p>` : ''}</div></div>
      <h2>By module</h2><div class="bar"><input id="mq" placeholder="Search a module" value="${esc(S.mq)}"><label class="note"><input type="checkbox" id="odd" ${S.odd ? 'checked' : ''} style="min-width:0;height:auto"> Only modules with placeholder markups (below 1× or above 10×)</label><span class="note" id="mcnt"></span></div>
      <div class="wrap"><table><thead><tr><th>Module</th><th class="n">Median markup</th><th class="n">Middle 80%</th><th class="n">Lowest to highest</th><th class="n">Placeholders</th><th class="n">Markups (products × cities)</th></tr></thead><tbody id="mrows">${modRows}</tbody></table></div><div id="mmore"></div>
      <div class="panel" style="margin-top:14px"><b>What else is in the markup tables</b><ul class="note" style="margin:6px 0 0;padding-left:18px">${single ? markupNotesExport() : `
        <li>Board markups (corematerialmarkups, ${num(P.markups.board.rows)} rows) carry the same values as the module markups: one per product, module and city, the same for every board.</li>
        <li>Finish and design: the module markups hold one value whatever the finish series or design in the current version.</li>
        <li>Wardrobe markups (wismarkups, ${num(P.markups.wardrobe.rows)} rows, by wardrobe type, line, lifestyle, board and city) are all 1.00 in every version.</li>
        <li>City markups (citymarkups) are all 1.00 in the ${new Set(P.markups.city.map((c) => c.v)).size} versions that have them.</li>`}</ul></div>
      <p class="src">Source: ${single ? `Family Variant Markups (${num(vm.rows)} rows), Core Material Markups, Wardrobe Internal Set Markups and City Markups in DesignCafe's price export` : `variantmarkups (${num(vm.rows)} rows), corematerialmarkups, wismarkups and citymarkups in the pricing dump`}, summarised by npm run snapshot (median, middle 80%, lowest and highest); names from the config dump.</p>`;
    S.mshown += page.length;
    $('#mcnt').textContent = `${num(mods.length)} modules`;
    $('#mmore').innerHTML = S.mshown < mods.length ? `<div class="more"><button class="link" id="mm">Show the next ${num(Math.min(200, mods.length - S.mshown))} of ${num(mods.length - S.mshown)}</button></div>` : '';
    $('#mm')?.addEventListener('click', () => markups(true));
    if (!more) {
      let t; $('#mq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { S.mq = e.target.value; markups(); const i = $('#mq'); i.focus(); i.setSelectionRange(S.mq.length, S.mq.length); }, 250); });
      $('#odd').addEventListener('change', (e) => { S.odd = e.target.checked; markups(); });
    }
  }
  // what DesignCafe's markup files hold beyond the module markups, worked out from the snapshot
  function markupNotesExport() {
    const M = P.markups, F = P.facts ?? {}, b = F.boardVsModule, vm = M.variant;
    const ones = (m) => m.rows && m.byVersion[0].min === 1 && m.byVersion[0].max === 1;
    const anyF = (vm.latest.finish ?? []).length === 1 && vm.latest.finish[0].key === '0', anyD = (vm.latest.design ?? []).length === 1 && vm.latest.design[0].key === '0';
    const cities = b ? Object.entries(b.cities).sort((p, q) => q[1] - p[1]) : [];
    return [
      b && `<li>Board markups (Core Material Markups, ${num(M.board.rows)} rows, every one for any board) match the module markups in ${num(b.same)} rows and differ in ${num(b.differ)}${cities.length ? `: ${cities.slice(0, 5).map(([c, n]) => `${esc(c)} ${num(n)}`).join(', ')}${cities.length > 5 ? `, and ${cities.length - 5} more cities` : ''}` : ''}. HomeLane's are the same as its module markups.</li>`,
      `<li>Finish and design: ${anyF && anyD ? 'every module markup is for any finish and any design (FTSID and DesignID 0), so one value per product, module and city' : 'the module markups vary by finish or design'}.</li>`,
      `<li>Wardrobe internal set markups (${num(M.wardrobe.rows)} rows, by wardrobe type, line, lifestyle, board and city) ${ones(M.wardrobe) ? 'are all 1.00' : `run from ${x(M.wardrobe.byVersion[0].min)} to ${x(M.wardrobe.byVersion[0].max)}`}.</li>`,
      `<li>City markups ${M.city.length && M.city.every((c) => c.markup === 1) ? `are all 1.00 in the ${M.city.length} cities` : `run from ${x(Math.min(...M.city.map((c) => c.markup)))} to ${x(Math.max(...M.city.map((c) => c.markup)))}`}.</li>`,
    ].filter(Boolean).join('');
  }

  // ---------- Price versions
  function versions() {
    const V = P.versions, vm = P.markups.variant, single = one();
    const rows = V.map((v, i) => {
      const ch = i ? P.inputs.reduce((s, I) => { const c = changes(I.items, i); return { c: s.c + c.c, n: s.n + c.n, gone: s.gone + c.gone }; }, { c: 0, n: 0, gone: 0 }) : null;
      const days = v.published ? Math.round((new Date(v.published) - new Date(v.created)) / 864e5) : null;
      const added = i ? v.cities.filter((c) => !V[i - 1].cities.includes(c)) : [];
      return `<tr><td><b>${esc(v.name)}</b>${single ? ' export' : ''}</td><td>${v.state === 'Latest' ? '<b>current</b>' : esc(v.state.toLowerCase())}</td><td>${date(v.created)}</td><td>${date(v.published)}</td><td class="n">${days == null ? '' : num(days)}</td><td class="n">${v.cities.length}${added.length ? ` <span class="mute">+${esc(added.join(', '))}</span>` : ''}</td><td class="n">${x(vm.trend[i].median)}</td><td class="n">${num(vm.trend[i].placeholders)}</td><td class="n">${ch ? num(ch.c) : ''}</td><td class="n">${ch ? num(ch.n) : ''}</td><td class="n">${ch ? num(ch.gone) : ''}</td></tr>`;
    }).reverse().join('');
    $('#main').innerHTML = `<p class="note">${single ? `DesignCafe's files carry no price version: they are one export, of ${esc(V[0].name)}, shown here as one version. Its input prices and markups cannot be compared with an earlier DesignCafe version.` : 'Every price version in the dump, newest first. A version is created, worked on, then published; publishing makes it the one Nucleus prices with. Input changes count items whose base price differs from the version before, across all eight kinds of input.'}</p>
      <div class="wrap"><table><thead><tr><th>Version</th><th>State</th><th>Created</th><th>Published</th><th class="n">Days to publish</th><th class="n">Cities</th><th class="n">Median markup</th><th class="n">Placeholder markups</th><th class="n">Input prices changed</th><th class="n">New inputs</th><th class="n">Dropped inputs</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="note">${single ? 'The export is' : 'Every version is'} for the brands ${esc(V.at(-1).brands.map(brandName).join(', '))}. Cities in ${esc(V.at(-1).name)}: ${esc(V.at(-1).cities.join(', '))}.</p>
      ${single ? sourceFiles() : '<p class="src">Source: priceversions in the pricing dump (names, states, dates, cities, brands), with each version\'s input prices and markups. The publish log in the dump is empty.</p>'}`;
  }
  // DesignCafe's files: what each became, and every sheet or column that could not be placed
  function sourceFiles() {
    const fs = P.files ?? [], PLACE = { placed: 'placed', named: 'names (the config’s are shown; these where it lacks the id)', described: 'the item’s own description, also in the config dump; not shown', empty: 'empty in every row', unplaced: 'not placed' };
    const notPlaced = fs.flatMap((f) => (f.became ? f.columns.filter((c) => c.place === 'unplaced').map((c) => ({ f, c })) : [{ f, c: null }]));
    const nameNote = (n) => (n ? [n.workbook && `${num(n.workbook)} named from the workbook (not in the config)`, n.renamed && `${num(n.renamed)} named differently in the workbook`, n.repeated && `${num(n.repeated)} repeated ids (the last kept)`, n.noPrice && `${num(n.noPrice)} rows without a number for a price (left out)`].filter(Boolean).join('; ') : '');
    return `<h2>What DesignCafe's files hold</h2>
      <div class="wrap"><table><thead><tr><th>File</th><th>Sheet</th><th>Dated</th><th class="n">Rows</th><th>Became</th><th>Names</th><th class="n">Columns not placed</th></tr></thead><tbody>
      ${fs.map((f) => `<tr><td>${esc(f.file.replace(/\s+-\s+\d{2}-\d{2}-\d{2}\s+\d{4}\.xlsx$/i, ''))}</td><td class="mute">${esc(f.sheet)}</td><td>${date(f.date)}</td><td class="n">${num(f.rows)}</td><td>${f.became ? esc(f.became) : '<span class="up">not placed</span>'}</td><td class="mute">${esc(nameNote(f.names))}</td><td class="n">${f.became ? num(f.columns.filter((c) => c.place === 'unplaced').length || null) : 'all'}</td></tr>`).join('')}</tbody></table></div>
      ${P.missing?.length ? `<p class="note up">Expected and not found: ${esc(P.missing.join(', '))}.</p>` : ''}
      <div class="panel" style="margin-top:14px"><b>Not placed (${num(notPlaced.length)})</b><ul class="note" style="margin:6px 0 0;padding-left:18px">
      ${notPlaced.map(({ f, c }) => (c ? `<li><b>${esc(f.file)}</b>, column <b>${esc(c.name)}</b> (${esc(c.summary)}): ${esc(c.why)}.</li>` : `<li><b>${esc(f.file)}</b>, sheet <b>${esc(f.sheet)}</b> (${num(f.rows)} rows; ${esc(f.columns.map((k) => k.name).join(', '))}): ${esc(f.why)}.</li>`)).join('')}</ul></div>
      <details class="panel"><summary><b>Every column, and where it went</b></summary>
      ${fs.filter((f) => f.became).map((f) => `<h2 style="font-size:13px">${esc(f.file)} · ${esc(f.sheet)}</h2><div class="wrap"><table><thead><tr><th>Column</th><th>Place</th><th>Holds</th></tr></thead><tbody>${f.columns.map((c) => `<tr><td>${esc(c.name)}</td><td>${c.place === 'unplaced' ? '<span class="up">not placed</span>' : esc(c.as ?? c.note ?? PLACE[c.place])}</td><td class="mute">${esc(c.summary)}</td></tr>`).join('')}</tbody></table></div>`).join('')}</details>
      <p class="src">Source: the ${num(new Set(fs.map((f) => f.file)).size)} Excel files in ${esc(P.source.folder)}, read read-only by npm run snapshot (openpyxl in isolated Python, cell values only).</p>`;
  }

  // ---------- Side by side: HomeLane and DesignCafe
  function compare() {
    const H = ALL, D = ALL.designcafe;
    if (!D) { $('#main').innerHTML = '<p class="note">No DesignCafe export in the snapshot: put it in DC_Nucleus Price dump and run npm run snapshot.</p>'; return; }
    const hv = H.versions[H.latest], dv = D.versions[0], hm = H.markups.variant.trend[H.latest], dm = D.markups.variant.trend[0];
    const hCity = new Map(H.markups.variant.latest.city.map((c) => [c.name, c])), dCity = new Map(D.markups.variant.latest.city.map((c) => [c.name, c]));
    const both = [...hCity.keys()].filter((c) => dCity.has(c)).sort(), hOnly = [...hCity.keys()].filter((c) => !dCity.has(c)).sort(), dOnly = [...dCity.keys()].filter((c) => !hCity.has(c)).sort();
    const pairs = H.inputs.map((I) => pair(I.key));
    const priced = (B) => B.inputs.reduce((s, I) => s + I.items.filter((it) => it.prices[B.latest] != null).length, 0);
    const hMods = new Set(H.markups.variant.latest.module.map((m) => m.key)), sharedMods = D.markups.variant.latest.module.filter((m) => hMods.has(m.key)).length;
    const row = (l, a, b) => `<tr><td>${l}</td><td class="n">${a}</td><td class="n">${b}</td></tr>`;
    $('#main').innerHTML = `<p class="note">HomeLane's current price version beside DesignCafe's price export. Both are Nucleus's: an id means the same item in both, so the same hardware, handle or sub-design can be compared directly.</p>
      <div class="two"><div><h2>At a glance</h2><div class="wrap"><table><thead><tr><th></th><th class="n">HomeLane</th><th class="n">DesignCafe</th></tr></thead><tbody>
        ${row('Prices as of', `${esc(hv.name)} version, published ${date(hv.published)}`, `${esc(dv.name)} export`)}
        ${row('Price versions', `${num(H.versions.length)} (${esc(H.versions[0].name)} to ${esc(hv.name)})`, 'none: one export')}
        ${row('Brands', esc(hv.brands.map(brandName).join(', ')), esc(dv.brands.map(brandName).join(', ')))}
        ${row('Cities priced', num(hv.cities.length), `${num(dv.cities.length)} <span class="mute">(${num(both.length)} in both)</span>`)}
        ${row('Input items priced', num(priced(H)), num(priced(D)))}
        ${row('Modules with a markup', num(H.markups.variant.latest.module.length), `${num(D.markups.variant.latest.module.length)} <span class="mute">(${num(sharedMods)} in both)</span>`)}
        ${row('Median markup', `<b>${x(hm.median)}</b>`, `<b>${x(dm.median)}</b>`)}
        ${row('Middle 80% of markups', `${x(hm.p10)} to ${x(hm.p90)}`, `${x(dm.p10)} to ${x(dm.p90)}`)}
        ${row('Lowest to highest (placeholders left out)', `${x(hm.min)} to ${x(hm.max)}`, `${x(dm.min)} to ${x(dm.max)}`)}
        ${row('Placeholder markups (below 1× or above 10×)', num(hm.placeholders), num(dm.placeholders))}</tbody></table></div>
        <p class="note">Markup figures are over every product, module and city in each brand. ${sharedMods ? '' : 'DesignCafe\'s modules (-DC and -QP) are its own: none has a HomeLane markup, so modules compare only through these figures.'}</p></div>
      <div><h2>Markups by city</h2><div class="wrap" style="max-height:520px"><table><thead><tr><th>City</th><th class="n">HomeLane median</th><th class="n">DesignCafe median</th><th class="n">DesignCafe against HomeLane</th></tr></thead><tbody>
        ${[...both, ...dOnly, ...hOnly].map((c) => { const h = hCity.get(c), d = dCity.get(c); return `<tr><td>${esc(c)}</td><td class="n">${h ? x(h.median) : '<span class="mute">not priced</span>'}</td><td class="n">${d ? x(d.median) : '<span class="mute">not priced</span>'}</td><td class="n">${h && d ? chg(d.median, h.median) : ''}</td></tr>`; }).join('')}</tbody></table></div></div></div>
      <h2>The same input items in both</h2><div class="wrap"><table><thead><tr><th>Input</th><th class="n">HomeLane items</th><th class="n">DesignCafe items</th><th class="n">In both</th><th class="n">Same price</th><th class="n">DesignCafe higher / lower</th><th class="n">DesignCafe against HomeLane, median of those that differ</th></tr></thead><tbody>
        ${pairs.map((p) => `<tr><td>${esc(p.label)}</td><td class="n">${num(p.h)}</td><td class="n">${num(p.d)}</td><td class="n">${p.both ? num(p.both) : ''}</td><td class="n">${p.both ? num(p.same) : ''}</td><td class="n">${p.higher + p.lower ? `<span class="up">${num(p.higher)}</span> / <span class="down">${num(p.lower)}</span>` : ''}</td><td class="n">${p.med == null ? '' : pctTxt(p.med)}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">An item is in both when HomeLane's current version and DesignCafe's export price the same Nucleus id. The median leaves out ₹0.01 prices. Input prices tab, "Only items … prices too", lists them item by item.</p>
      <p class="src">Source: HomeLane's pricing dump (6 Nov 2026) and DesignCafe's price export (${esc(dv.name)}), both summarised by npm run snapshot; names from the same config dump.</p>`;
  }

  const TABS = { overview, inputs, markups, versions, compare };
  function setTab(t) {
    tab = t;
    document.querySelectorAll('#tabs button[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    document.querySelectorAll('#brand button').forEach((b) => { b.classList.toggle('on', t !== 'compare' && b.dataset.b === brand); b.disabled = t === 'compare'; });
    $('#sub').textContent = t === 'compare' ? 'HomeLane and DesignCafe side by side' : P === ALL ? `Nucleus pricing dump of 6 Nov 2026 · ${P.versions.length} price versions · current ${P.versions[P.latest].name}` : `DesignCafe's Nucleus price export of ${P.versions[0].name} · no price versions`;
    try { history.replaceState?.(null, '', `#${t === 'compare' ? t : `${brand}/${t}`}`); } catch {}
    TABS[t]();
  }
  function setBrand(b) { if (b === 'designcafe' && !ALL.designcafe) return; brand = b; P = data(b); S.q = ''; S.mq = ''; setTab(tab); }
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-t]'); if (b) setTab(b.dataset.t); });
  $('#brand').addEventListener('click', (e) => { const b = e.target.closest('button[data-b]'); if (b && !b.disabled) setBrand(b.dataset.b); });
  fetch('/api/pricing').then((r) => r.json()).then((j) => {
    if (j.error) throw new Error(j.error);
    ALL = j; ALL.label ??= 'HomeLane'; P = ALL;
    if (!ALL.designcafe) { $('#brand').hidden = true; $('#tabs button[data-t="compare"]').hidden = true; }
    // #designcafe/markups, #homelane/inputs, #compare, or the old #markups (HomeLane)
    const [a, b] = location.hash.slice(1).split('/');
    if (a === 'designcafe' && ALL.designcafe) { brand = a; P = ALL.designcafe; }
    const start = a === 'homelane' || a === 'designcafe' ? b : a;
    setTab(start in TABS && (start !== 'compare' || ALL.designcafe) ? start : 'overview');
  }).catch((e) => { $('#main').innerHTML = `<p class="note">${esc(e.message)}</p>`; });
})();
