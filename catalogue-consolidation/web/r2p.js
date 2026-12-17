// Project Atom: materials on R2P projects (PD, 28 Nov 2026: "focus on the R2P projects only ... the distribution of all
// the materials used, such that we are able to cover 100% of the cost price of 100% of the projects ... and then you match
// whether the data that we have right now is equivalent to that and correct"). One page: the whole bill of materials of
// every home that reached R2P in 12 months, read on its R2P quote, by category and item; how few items carry the cost;
// every project's own bill; and whether the catalogue baseline holds what those homes used.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => (n == null ? '' : Math.abs(n) >= 1e7 ? `₹${(n / 1e7).toFixed(Math.abs(n) >= 1e9 ? 0 : 1)} Cr` : Math.abs(n) >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : `₹${Math.round(n).toLocaleString('en-IN')}`);
  const num = (n) => Math.round(n ?? 0).toLocaleString('en-IN');
  const qty = (n) => (n == null ? '' : n >= 1e5 ? `${(n / 1e5).toFixed(1)} L` : num(n));
  const pc = (x) => (x == null || !Number.isFinite(x) ? '' : x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.001 ? `${(x * 100).toFixed(1)}%` : x > 0 ? '<0.1%' : '0%');
  const UNIT = { boards: 'sq ft', prelam: 'sq ft', laminates: 'sq ft', fronts: 'sq ft', edgebands: 'm', handles: 'pieces', glass: '', hardware: '' };
  const STATUS = { live: ['keep', 'in the baseline'], off: ['review', 'already discontinued'], none: ['disc', 'not in the baseline'] };
  const SRC = { s: 'SAP buying price', r: 'type ratio', a: 'assumed', v: 'at its price', d: "DesignCafe's buying price", e: "DesignCafe's ratio" };
  const CALLCLS = { Keep: 'keep', Merge: 'merge', 'Close to new designs': 'close', Review: 'review', Discontinue: 'disc' };
  const CLASSES = [['board', 'Boards'], ['finish', 'Laminates, finishes'], ['edge', 'Edge bands'], ['hardware', 'Hardware'], ['handle', 'Handles'], ['glass', 'Glass'], ['rest', 'Legs, profiles, other']];
  const F = { br: 'HL', cat: null, more: 100, hsort: 'material', hq: '', hpage: 0 };
  let S = null; const ITEMS = {};

  async function load() { if (!S) { const r = await fetch('/api/r2p'); if (!r.ok) throw new Error((await r.json()).error); S = await r.json(); } return S; }
  async function items(cat) { if (!ITEMS[cat]) { const r = await fetch(`/api/r2p/items?cat=${encodeURIComponent(cat)}`); ITEMS[cat] = (await r.json()).items; } return ITEMS[cat]; }

  /** the cumulative share of cost against items, most costly first, with the 80, 95 and 99% marks */
  function curve(c, steps) {
    if (!c?.length) return '';
    const W = 560, Hh = 220, PL = 44, PR = 14, PT = 10, PB = 34, iw = W - PL - PR, ih = Hh - PT - PB, n = c.length;
    const X = (i) => PL + (Math.log10(i + 1) / Math.log10(n + 1)) * iw, Y = (v) => PT + ih - v * ih;
    const pts = c.map((v, i) => `${X(i + 1).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
    const marks = steps.filter((s) => s.share < 1).map((s) => `<line x1="${X(s.items)}" y1="${Y(s.share)}" x2="${X(s.items)}" y2="${PT + ih}" class="cmark"/><line x1="${PL}" y1="${Y(s.share)}" x2="${X(s.items)}" y2="${Y(s.share)}" class="cmark"/><circle cx="${X(s.items)}" cy="${Y(s.share)}" r="3.5" class="cdot"/>${[0.5, 0.8, 0.95].includes(s.share) ? `<text x="${s.share >= 0.95 ? X(s.items) - 7 : X(s.items) + 6}" y="${Y(s.share) + (s.share >= 0.95 ? -5 : 13)}" class="clab" text-anchor="${s.share >= 0.95 ? 'end' : 'start'}">${num(s.items)} items, ${Math.round(s.share * 100)}%</text>` : ''}`).join('');
    const ticks = [1, 10, 100, 1000].filter((t) => t <= n).map((t) => `<text x="${X(t)}" y="${PT + ih + 14}" class="ax" text-anchor="middle">${num(t)}</text>`).join('') + `<text x="${X(n)}" y="${PT + ih + 14}" class="ax" text-anchor="end">${num(n)}</text>`;
    const yt = [0, 0.5, 1].map((v) => `<text x="${PL - 6}" y="${Y(v) + 3}" class="ax" text-anchor="end">${v * 100}%</text>`).join('');
    return `<svg class="ccurve" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Share of material cost against the number of items"><rect x="${PL}" y="${PT}" width="${iw}" height="${ih}" class="plot"/>${marks}<polyline points="${pts}" class="cline"/>${ticks}${yt}
      <text x="${PL + iw / 2}" y="${Hh - 4}" class="ax" text-anchor="middle">items, most costly first (log scale)</text></svg>`;
  }

  const statusChip = (s) => `<span class="cl cl-${STATUS[s][0]}">${ESC(STATUS[s][1])}</span>`;
  const callChip = (c) => (c ? `<span class="cl cl-${CALLCLS[c] ?? 'review'}" title="Atom's recommendation">${ESC(c)}</span>` : '');

  async function render(id, m, H) {
    await load();
    const b = F.br, B = S.brands[b], O = S.overall[b], st = (sh) => O.steps.find((x) => x.share === sh)?.items ?? 0;
    const cats = S.cats.filter((c) => !c.service), svc = S.cats.find((c) => c.service);
    const M = S.match[b], mt = M.live + M.off + M.none, D = S.homes?.dist?.[b];
    const top = (S.top[b] ?? []).slice(0, st(0.5));
    m.innerHTML = `<div class="crumb">Evidence / Materials on R2P projects</div><h2 class="pg">What R2P projects were made of</h2>
      <p class="lede">Every home that reached R2P in the 12 months to 28 Nov 2026, read on its R2P quote. Each quote is broken into its modules, and each module into its input lines: boards, laminates, edge bands, hardware, handles and glass. Every line is costed at its buying price, so the lines add up to 100% of the cost of 100% of these projects. Then each line is matched to the catalogue baseline, to see whether the data we hold is what these homes actually used.</p>
      <div class="flt"><div class="seg" id="rbr">${['HL', 'DC'].map((x) => `<button type="button" data-k="${x}" aria-pressed="${b === x}">${x === 'HL' ? 'HomeLane' : 'DesignCafe'}</button>`).join('')}</div></div>
      <div class="states">
        <div><h4>Projects</h4><div class="big">${num(B.homes)}</div><p>of ${num(B.r2pHomes)} homes that reached R2P${B.noLines ? `; ${B.noLines} have an R2P quote with no lines` : ''}; ${num(B.lines)} quote lines, ${num(B.modules)} distinct modules</p></div>
        <div><h4>Paid after discount</h4><div class="big">${money(B.net)}</div><p>list ${money(B.list)}; discount from each home's own figure for ${num(B.own)} of them, the median for the rest</p></div>
        <div class="ours"><h4>Materials at buying cost</h4><div class="big">${money(B.material)}</div><p>${pc(B.material / B.net)} of what homes paid${B.service ? `; plus ${money(B.service)} of installation and processing, a service, kept apart` : ''}</p></div>
        <div><h4>Items used</h4><div class="big">${num(O.items)}</div><p><b>${num(st(0.8))}</b> carry 80% of the cost, <b>${num(st(0.95))}</b> carry 95%, <b>${num(st(0.99))}</b> carry 99%</p></div>
      </div>
      <h3 class="sec">How few items carry the cost</h3>
      <div class="r2pgrid"><div>${curve(S.curve[b], O.steps)}</div>
        <div><p class="small"><b>${num(st(0.5))} items carry half of all material cost</b>${top.length ? ':' : '.'}</p><ol class="topl">${top.map((it) => `<li><b>${ESC(it.name)}</b> <span class="muted small">${ESC(S.cats.find((c) => c.id === it.cat)?.label ?? it.cat)} · ${money(it.by[b].cost)} · ${pc(it.by[b].all.share)}</span></li>`).join('')}</ol></div></div>
      <h3 class="sec">By category</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th>Category</th><th class="n">Buying cost</th><th class="n">Share</th><th class="n">Paid after discount</th><th class="n">Quantity</th><th class="n">Items used</th><th class="n">Items for 80%</th><th class="n">Items for 95%</th><th class="n">On live baseline items</th><th>Cost from</th></tr></thead><tbody>
        ${cats.map((c) => { const x = c[b], p = x.pareto; return `<tr${F.cat === c.id ? ' class="on"' : ''}><td><a href="#" data-cat="${c.id}"><b>${ESC(c.label)}</b></a></td><td class="n">${money(x.cost)}</td><td class="n"><span class="bar"><i style="width:${(x.share * 100).toFixed(1)}%"></i></span> ${pc(x.share)}</td><td class="n">${money(x.net)}</td>
          <td class="n">${UNIT[c.id] && x.q ? `${qty(x.q)} ${UNIT[c.id]}` : '<span class="muted">mixed units</span>'}</td><td class="n">${num(x.items)}</td><td class="n">${num(p?.steps[1].items)}</td><td class="n">${num(p?.steps[3].items)}</td><td class="n">${pc(x.cost ? x.live / x.cost : 0)}</td>
          <td class="small">${Object.entries(x.src).filter(([, v]) => v > 0).sort((p1, p2) => p2[1] - p1[1]).map(([k, v]) => `${SRC[k]} ${pc(v / x.cost)}`).join(', ')}</td></tr>`; }).join('')}
        <tr class="tot"><td><b>All materials</b></td><td class="n"><b>${money(B.material)}</b></td><td class="n">100%</td><td class="n">${money(cats.reduce((a, c) => a + c[b].net, 0))}</td><td></td><td class="n">${num(O.items)}</td><td class="n">${num(st(0.8))}</td><td class="n">${num(st(0.95))}</td><td class="n">${pc(M.live / mt)}</td><td></td></tr>
        ${svc?.[b]?.cost ? `<tr class="muted"><td>${ESC(svc.label)}</td><td class="n">${money(svc[b].cost)}</td><td colspan="8" class="small">a line on every DesignCafe quote (INSTALLATION COST-DC), priced by area; not a material, so outside the shares above</td></tr>` : ''}
      </tbody></table></div>
      <p class="sub">Click a category for every item in it. HomeLane's buying cost is SAP's valuation price by the line's RM code where it gives one, else the line's type ratio of buying cost to Nucleus's base rate; edge bands carry no RM code of their own, so their cost is assumed at the all-type ratio. DesignCafe's is its own buying price from its SKU Insights (April to October 2026), matched by its codes or, for boards, laminates and edge bands, by kind, thickness and shade code; else its own ratio for the class; acrylic, membrane, PU and aluminium fronts stay at HomeLane's ratio (assumed).</p>
      <div id="rcat"></div>
      <h3 class="sec">Every project</h3>
      ${D ? `<div class="states">
        <div><h4>Materials a project</h4><div class="big">${money(D.material.find((x) => x[0] === 0.5)[1])}</div><p>the median; a quarter under ${money(D.material.find((x) => x[0] === 0.25)[1])}, a quarter over ${money(D.material.find((x) => x[0] === 0.75)[1])}, the largest ${money(D.material.find((x) => x[0] === 1)[1])}</p></div>
        <div class="ours"><h4>Projects fully in the baseline</h4><div class="big">${num(D.full)} of ${num(D.n)}</div><p>every rupee of material on a live baseline item; ${num(D.over99)} at 99% or more, ${num(D.over95)} at 95% or more</p></div>
        <div><h4>The least covered</h4><div class="big">${pc(D.covered[0][1])}</div><p>the lowest share of one project's material on live baseline items; 1 in 20 projects is under ${pc(D.covered.find((x) => x[0] === 0.05)[1])}</p></div>
      </div>` : '<p class="sub">The project extract is not loaded yet.</p>'}
      <div class="flt"><input type="search" id="rhq" placeholder="Find a project ID" value="${ESC(F.hq)}">
        <div class="seg" id="rhs"><span class="small muted" style="padding:0 6px">Sort by</span>${[['material', 'Material cost'], ['covered', 'Least covered'], ['lines', 'Lines'], ['r2p', 'R2P date']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${F.hsort === k}">${l}</button>`).join('')}</div></div>
      <div id="rhomes"><p class="sub">Loading projects…</p></div>
      <h3 class="sec">Does the data we hold match?</h3>
      <div class="states">
        <div class="ours"><h4>On live baseline items</h4><div class="big">${pc(M.live / mt)}</div><p>${money(M.live)} of material cost</p></div>
        <div><h4>Already discontinued</h4><div class="big">${pc(M.off / mt)}</div><p>${money(M.off)}: items the baseline holds, used on R2P quotes this year, that Nucleus has since switched off</p></div>
        <div><h4>Not in the baseline</h4><div class="big">${pc(M.none / mt)}</div><p>${money(M.none)}: lines with no Nucleus ID, or an ID the baseline has no item for</p></div>
        <div><h4>Against the design-finalised quotes</h4><div class="big">${B.df ? `${B.net >= B.df.net ? '+' : ''}${pc(B.net / B.df.net - 1)}` : ''}</div><p>paid after discount on R2P quotes against the design-finalised quotes the tool read before 28 Nov 2026 (${money(B.df?.net)})</p></div>
      </div>
      <ol class="steps">${S.checks.filter((c) => c.t.startsWith(`${b}:`)).map((x) => `<li><span class="ic ${x.ok === true ? 'ok' : x.ok === false ? 'no' : 'na'}">${x.ok === true ? '✓' : x.ok === false ? '!' : '·'}</span><span class="t">${ESC(x.t.slice(4))}</span><span class="s">${ESC(x.say)}</span></li>`).join('')}</ol>
      <p class="sub">Read with care: DesignCafe's quote lines carry RM codes SAP does not price, so its costs are by type ratio, not SAP. Every R2P home also has a design-finalised quote; for 6 in 10 the two differ by more than 2% in value, so since 28 Nov 2026 every part of Atom (utilisation, breadth and depth, pricing, the recommendations) reads the R2P quote. Built ${ESC(S.made.slice(0, 16).replace('T', ' '))} from the extract of ${ESC((S.extract ?? '').slice(0, 10))}.</p>`;
    $('#rbr').onclick = (e) => { const x = e.target.closest('button[data-k]'); if (x) { F.br = x.dataset.k; F.hpage = 0; render(id, m, H); } };
    m.querySelectorAll('[data-cat]').forEach((a) => { a.onclick = async (e) => { e.preventDefault(); F.cat = F.cat === a.dataset.cat ? null : a.dataset.cat; F.more = 100; await catView(); $('#rcat').scrollIntoView({ behavior: 'smooth', block: 'start' }); }; });
    $('#rhs').onclick = (e) => { const x = e.target.closest('button[data-k]'); if (x) { F.hsort = x.dataset.k; F.hpage = 0; homesView(); } };
    let tq = null; $('#rhq').oninput = (e) => { clearTimeout(tq); tq = setTimeout(() => { F.hq = e.target.value; F.hpage = 0; homesView(); }, 250); };
    if (F.cat) await catView();
    homesView();
  }

  async function catView() {
    const el = $('#rcat'); if (!el) return;
    if (!F.cat) { el.innerHTML = ''; return; }
    const b = F.br, c = S.cats.find((x) => x.id === F.cat), xs = (await items(F.cat)).filter((it) => it.by[b]?.cost > 0).sort((p, q) => q.by[b].cost - p.by[b].cost);
    const tot = xs.reduce((a, it) => a + it.by[b].cost, 0), homes = S.brands[b].homes; let run = 0;
    const rows = xs.map((it, i) => { const x = it.by[b]; run += x.cost; return { it, x, i, cum: tot ? run / tot : 0 }; });
    el.innerHTML = `<h3 class="sec">${ESC(c.label)}: every item <span class="muted small">${num(xs.length)} used by ${b === 'HL' ? 'HomeLane' : 'DesignCafe'}, most costly first</span></h3>
      <div class="tw"><table class="r2pt"><thead><tr><th class="n">#</th><th>Item</th><th>In the baseline</th><th class="n">Homes</th><th class="n">Quantity</th><th class="n">Paid after discount</th><th class="n">Buying cost</th><th class="n">Share</th><th class="n">Running total</th><th>Cost from</th><th class="n" title="Homes that chose it on their design-finalised quote, as the tool read them before 28 Nov 2026">Homes on design-finalised quotes</th></tr></thead><tbody>
      ${rows.slice(0, F.more).map(({ it, x, i, cum }) => `<tr${cum - x.cost / tot >= 0.95 ? ' class="tail"' : ''}><td class="n">${i + 1}</td><td class="nm"><b>${ESC(it.name)}</b>${it.sub ? `<div class="why">${ESC(it.sub)}</div>` : ''}${it.keys > 1 ? `<div class="why">${it.keys} Nucleus listings as one</div>` : ''}</td>
        <td>${statusChip(it.match)} ${callChip(it.call)}</td><td class="n">${num(x.h)} <span class="muted small">${pc(x.h / homes)}</span></td><td class="n">${x.q ? `${qty(x.q)} ${ESC(UNIT[F.cat] || x.u || '')}` : ''}</td><td class="n">${money(x.net)}</td><td class="n"><b>${money(x.cost)}</b></td><td class="n">${pc(x.cost / tot)}</td><td class="n">${pc(cum)}</td>
        <td class="small">${ESC(SRC[x.src] ?? '')}</td><td class="n">${x.df ? `${num(x.df.h)}${x.df.h !== x.h ? ` <span class="muted small">${x.h > x.df.h ? '+' : ''}${num(x.h - x.df.h)} on R2P</span>` : ''}` : '<span class="muted">not on them</span>'}</td></tr>`).join('')}
      </tbody></table></div>
      ${rows.length > F.more ? `<p><button type="button" class="btn ghost" id="rmore">Show ${num(Math.min(200, rows.length - F.more))} more of ${num(rows.length - F.more)}</button></p>` : ''}
      <p class="sub">Rows in grey sit past 95% of the category's cost. A row can hold several Nucleus listings of one item (the same laminate under several finish types, for example).</p>`;
    const mo = $('#rmore'); if (mo) mo.onclick = () => { F.more += 200; catView(); };
  }

  async function homesView() {
    const el = $('#rhomes'); if (!el || !S.homes) return;
    const b = F.br, r = await fetch(`/api/r2p/homes?br=${b}&sort=${F.hsort}&q=${encodeURIComponent(F.hq)}&page=${F.hpage}`).then((x) => x.json());
    const bars = (h) => { const parts = [['board', h.c.board], ['finish', h.c.finish], ['edge', h.c.edge], ['hardware', h.c.hardware + h.c.accessory], ['handle', h.c.handle], ['glass', h.c.glass], ['rest', h.c.legs + h.c.profile + h.c.other]]; const t = h.material || 1; return `<span class="sbar" title="${parts.map(([k, v]) => `${CLASSES.find((c) => c[0] === k)[1]} ${money(v)}`).join(', ')}">${parts.map(([k, v]) => (v > 0 ? `<i class="s-${k}" style="width:${((100 * v) / t).toFixed(1)}%"></i>` : '')).join('')}</span>`; };
    el.innerHTML = `<div class="legend small">${CLASSES.map(([k, l]) => `<span><i class="s-${k}"></i>${ESC(l)}</span>`).join('')}</div>
      <div class="tw"><table class="r2pt"><thead><tr><th>Project</th><th>R2P</th><th class="n">Lines</th><th class="n">Modules</th><th class="n">Paid after discount</th><th class="n">Material cost</th><th style="width:26%">Its bill</th><th class="n">On live baseline items</th></tr></thead><tbody>
      ${r.rows.map((h) => { const cov = h.material > 0 ? 1 - (h.off + h.none) / h.material : 1; return `<tr><td class="nm"><code>${ESC(h.id)}</code></td><td class="small">${ESC(h.r2p)}</td><td class="n">${num(h.n)}</td><td class="n">${num(h.mods)}</td><td class="n">${money(h.net)}</td><td class="n"><b>${money(h.material)}</b>${h.c.processing ? `<div class="why">+ ${money(h.c.processing)} installation</div>` : ''}</td><td>${bars(h)}</td>
        <td class="n">${pc(cov)}${h.off ? `<div class="why">${money(h.off)} switched off</div>` : ''}${h.none ? `<div class="why">${money(h.none)} not in the baseline</div>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div>
      <div class="flt small"><span class="muted">${num(r.total)} projects; showing ${num(r.page * 50 + 1)} to ${num(Math.min(r.total, r.page * 50 + 50))}</span>${r.page ? '<button type="button" class="btn ghost" data-pg="-1">Previous</button>' : ''}${(r.page + 1) * 50 < r.total ? '<button type="button" class="btn ghost" data-pg="1">Next</button>' : ''}</div>`;
    el.querySelectorAll('[data-pg]').forEach((x) => { x.onclick = () => { F.hpage += Number(x.dataset.pg); homesView(); }; });
  }

  window.R2P = { owns: (id) => id === 'r2p', render, reset: () => { S = null; for (const k of Object.keys(ITEMS)) delete ITEMS[k]; } };
})();
