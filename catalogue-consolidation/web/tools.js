// Project Atom: the tools, apart from the analysis (PD, 29 Nov 2026: "These are all tools and need to be outside of the core
// analysis that we have done in the tools section").
//   tool-price     module pricing: a structure, its facade, inner set, finish and width, priced as Nucleus prices them; the
//                  price across its range, at its smallest and largest size, and its size steps (for the NSD programme)
//   tool-compare   the comparator: the closest laminates, prelam, boards or modules to one of them
//   tool-swaps     the swaps: for what sits low in a list, the closest one in the higher part of A
// Reads /api/tools/*; keeps nothing. Every result is a proposal.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
  const lakh = (n) => (n == null ? '' : n >= 1e7 ? `${(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `${(n / 1e5).toFixed(1)} L` : num(n));
  const rs = (n) => (n == null ? '' : `₹${num(n)}`);
  const pc = (x) => (x == null || !Number.isFinite(x) ? '' : x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.001 ? `${(x * 100).toFixed(1)}%` : x > 0 ? '<0.1%' : '0%');
  const chip = (c, title) => (c ? `<span class="cat cat-${c}"${title ? ` title="${ESC(title)}"` : ''}>${c}</span>` : '<span class="small muted">not used</span>');
  const CACHE = {}, get = (u) => (CACHE[u] ??= fetch(u).then(async (r) => { const j = await r.json(); if (!r.ok) { delete CACHE[u]; throw new Error(j.error); } return j; }));
  const ROOMS = [['all', 'All'], ['kitchen', 'Kitchen'], ['wardrobes', 'Wardrobes and storage'], ['other', 'Beds and the rest']];
  const LISTS = [['laminates', 'Laminates'], ['prelam', 'Prelam boards'], ['boards', 'Boards'], ['combinations', 'Modules']];
  const T = { set: 'all', q: '', cat: 'all', sort: 'units', dir: -1, sig: null, facade: null, inner: null, finish: null, w: null, more: 60 };
  const K = { list: 'laminates', key: null, only: 'all', q: '' };
  const W = { list: 'laminates', from: 'lower A', max: null, more: 60 };
  let H = null;

  // ---------- pictures: a module drawn in 3D as it comes into view, a material as its photo or colour
  const C3 = () => (window.Canvas3D ? Promise.resolve(window.Canvas3D) : new Promise((ok) => window.addEventListener('canvas3d-ready', () => ok(window.Canvas3D), { once: true })));
  let IO = null, busy = false; const QUEUE = [];
  async function pump() {
    if (busy) return; busy = true;
    try { const c3 = await C3(); while (QUEUE.length) { const el = QUEUE.shift(); if (!el.isConnected || el.dataset.done) continue; el.dataset.done = '1'; const url = await c3.snap(Number(el.dataset.snap), el.dataset.layer || 'all', 240, 180).catch(() => null); if (url) el.src = url; else el.replaceWith(Object.assign(document.createElement('div'), { className: 'nopic', textContent: 'no 3D yet' })); } } finally { busy = false; }
  }
  function pictures(root) {
    IO?.disconnect(); QUEUE.length = 0;
    IO = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { IO.unobserve(e.target); QUEUE.push(e.target); } pump(); }, { rootMargin: '300px' });
    for (const el of root.querySelectorAll('img[data-snap]')) IO.observe(el);
  }
  const snap = (id, layer = 'all') => (id ? `<img data-snap="${id}" data-mv="${id}" title="Open the module: 3D, sizes, what it carries" data-layer="${layer}" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">` : '<div class="nopic">no module</div>');
  const look = (x, list) => (list === 'combinations' ? snap(x.lead) : x.pic ? `<div class="uimg" style="background-image:url('/pictures/${ESC(x.pic)}')"></div>` : x.hex ? `<div class="uimg" style="background:${ESC(x.hex)}"></div>` : '<div class="nopic">no picture</div>');
  const seg = (id, opts, cur) => `<div class="seg" id="${id}">${opts.map(([k, l]) => `<button type="button" data-k="${ESC(k)}" aria-pressed="${cur === k}">${ESC(l)}</button>`).join('')}</div>`;
  const onSeg = (root, id, fn) => { const el = $(`#${id}`, root); if (el) el.onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) fn(b.dataset.k); }; };

  // ===================================================================== module pricing
  const LAYER_NAME = { box: 'Box (structure)', inner: 'Inner set', accessory: 'Accessories', drawer: 'Drawer boxes', 'drawer front': 'Drawer fronts', front: 'Fronts', filler: 'Fillers' };
  const BY_INNER = ['box', 'inner', 'accessory'], BY_FRONT = ['drawer', 'drawer front', 'front', 'filler'];

  async function priceList(m) {
    const d = await get('/api/tools/structures'), P = d.structures;
    const head = `<div class="crumb">Tools</div><h2 class="pg">Module pricing</h2>
      <p class="lede">Every structure in the catalogue, the box of ${num(d.counts.modules)} live cabinets, with the facades, inner sets and finishes it can take. Each is priced as Nucleus prices it: list price before discount, ${ESC(d.version)}, ${ESC(d.city)}; and costed at HomeLane's buying price for its materials. Pick one to price it at every size step, and to see its range, its smallest and largest size, and the sizes homes chose.</p>
      <div class="flt"><input type="search" id="tq" placeholder="Find a code or a box" value="${ESC(T.q)}">${seg('tset', ROOMS, T.set)}${seg('tcat', [['all', 'All'], ['A', 'A'], ['B', 'B'], ['C', 'C'], ['none', 'Not used']], T.cat)}</div>
      <div id="trows"></div>`;
    m.innerHTML = head;
    const COLS = [['code', 'Structure', false], ['c', 'Category', false], ['units', 'Board used', true], ['projects', 'Projects', true], ['modules', 'Modules', true], ['facades', 'Facades', true], ['inners', 'Inner sets', true], ['w', 'Widths', true], ['steps', 'Width steps', true], ['price', 'Price range', true], ['cost', 'Cost range', true]];
    const KEY = { code: (x) => x.code, c: (x) => ({ A: 3, B: 2, C: 1 }[x.c] ?? 0), units: (x) => x.units, projects: (x) => x.projects, modules: (x) => x.modules, facades: (x) => x.facades, inners: (x) => x.inners, w: (x) => x.widths[1] - x.widths[0], steps: (x) => x.steps, price: (x) => x.price?.[0] ?? -1, cost: (x) => x.cost?.[0] ?? -1 };
    const draw = () => {
      const q = T.q.trim().toLowerCase();
      const xs = P.filter((x) => (T.set === 'all' || x.sets.includes(T.set)) && (T.cat === 'all' || (T.cat === 'none' ? !x.c : x.c === T.cat)) && (!q || `${x.code} ${x.name} ${x.label}`.toLowerCase().includes(q)))
        .sort((a, b) => { const x = KEY[T.sort](a), y = KEY[T.sort](b); return (typeof x === 'string' ? T.dir * x.localeCompare(y) : T.dir * (x - y)) || b.units - a.units || a.code.localeCompare(b.code); });
      const th = ([k, l, n]) => `<th class="${n ? 'n ' : ''}srt" data-sort="${k}" aria-sort="${T.sort === k ? (T.dir < 0 ? 'descending' : 'ascending') : 'none'}">${l}<i>${T.sort === k ? (T.dir < 0 ? '▼' : '▲') : '↕'}</i></th>`;
      $('#trows').innerHTML = `<div class="tw"><table class="r2pt"><thead><tr><th class="n">#</th>${COLS.map(th).join('')}</tr></thead><tbody>
        ${xs.slice(0, T.more).map((x, i) => `<tr class="click${x.c === 'C' || !x.c ? ' tail' : ''}" data-sig="${ESC(x.sig)}"><td class="n">${i + 1}</td><td class="nm"><b>${ESC(x.code)}</b> <span class="muted small">${ESC(x.brands.join(', '))}</span><div class="why">${ESC(x.label)}</div></td><td>${chip(x.c)}</td>
          <td class="n">${x.units ? `${num(x.units)} sq ft` : ''}</td><td class="n">${num(x.projects) || ''}</td><td class="n">${num(x.modules)}</td><td class="n">${num(x.facades)}</td><td class="n">${num(x.inners)}</td><td class="n">${x.widths[0]} to ${x.widths[1]} mm</td><td class="n">${x.steps}</td><td class="n">${x.price ? `${rs(x.price[0])} to ${rs(x.price[1])}` : '<span class="muted small">no Nucleus price</span>'}</td><td class="n">${x.cost ? `${rs(x.cost[0])} to ${rs(x.cost[1])}` : ''}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="flt small"><span class="muted">${num(xs.length)} structures${xs.length > T.more ? `; the first ${num(T.more)}` : ''}. Board used and projects are the R2P year's, both brands; the category is the Utilisation list's. Cost is the materials in the bill at HomeLane's buying price (a DesignCafe structure has a cost without a list price).</span>${xs.length > T.more ? '<button type="button" class="btn ghost" id="tmore">Show more</button>' : ''}</div>`;
      const mo = $('#tmore'); if (mo) mo.onclick = () => { T.more += 200; draw(); };
    };
    onSeg(m, 'tset', (k) => { T.set = k; T.more = 60; priceList(m); });
    onSeg(m, 'tcat', (k) => { T.cat = k; T.more = 60; priceList(m); });
    let t = null; $('#tq').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { T.q = e.target.value; T.more = 60; draw(); }, 200); };
    $('#trows').onclick = (e) => {
      const h = e.target.closest('th[data-sort]'); if (h) { const k = h.dataset.sort; T.dir = T.sort === k ? -T.dir : k === 'code' ? 1 : -1; T.sort = k; draw(); return; }
      const r = e.target.closest('tr[data-sig]'); if (r) { Object.assign(T, { sig: r.dataset.sig, facade: null, inner: null, finish: null, w: null }); scrollTo(0, 0); priceOne(m); }
    };
    draw();
  }

  /** the modules a configuration is priced from: one module that carries both parts, priced if one is; else the box and
   *  inner set from one module and the fronts from another, each priced; else what exists, without a price */
  function sources(D, F, I) {
    const ms = D.modules, by = (a, b) => (b.priced - a.priced) || ((b.use?.pieces ?? 0) - (a.use?.pieces ?? 0)) || String(a.code).localeCompare(String(b.code));
    const both = ms.filter((x) => x.parts.facade === F && x.parts.inner === I).sort(by);
    if (both[0]?.priced) return { mode: 'module', module: both[0], inner: both[0], front: both[0] };
    const ip = ms.filter((x) => x.priced && x.parts.inner === I).sort(by)[0], fp = ms.filter((x) => x.priced && x.parts.facade === F).sort(by)[0];
    if (ip && fp) return { mode: both[0] ? 'stand-in' : 'composed', module: both[0] ?? null, inner: ip, front: fp };
    const any = both[0] ?? ms.filter((x) => x.parts.facade === F).sort(by)[0] ?? ms[0];
    return { mode: 'unpriced', module: both[0] ?? null, inner: any, front: any };
  }

  /** a configuration's price and cost, by structure, internals and facade, with each one's margin at list */
  const GROUPS = [['Structure', ['box']], ['Internals', ['inner', 'accessory']], ['Facade', ['drawer', 'drawer front', 'front', 'filler']]];
  function partsTable(p, priced, fin, finName, refName) {
    // a finish with no rate in Nucleus has no price; the cost stays, at the reference finish
    const P = priced && p.adj != null, sgn = (x) => (x == null ? '' : (x < 0 ? '−' : '') + rs(Math.abs(x))), mg = (pr, c) => (pr > 0 && c != null ? pc(1 - c / pr) : '');
    const cells = (pr, c, m, bold) => { const w = (x) => (bold ? `<b>${x}</b>` : x); return `${P ? `<td class="n">${w(pr)}</td>` : ''}<td class="n">${w(c)}</td>${P ? `<td class="n">${m}</td>` : ''}`; };
    const rows = [];
    for (const [g, ks] of GROUPS) {
      const fa = g === 'Facade', pr = ks.reduce((x, k) => x + (p.layers[k] ?? 0), 0) + (fa ? p.adj ?? 0 : 0), c = p.costs ? ks.reduce((x, k) => x + (p.costs[k] ?? 0), 0) + (fa ? p.cadj : 0) : null;
      if (!pr && !c) continue;
      rows.push(`<tr class="tpg"><td><b>${g}</b></td>${cells(rs(pr), c == null ? '' : rs(c), mg(pr, c))}</tr>`);
      const subs = ks.filter((k) => p.layers[k] || p.costs?.[k]).map((k) => [LAYER_NAME[k], p.layers[k], p.costs?.[k]]);
      const fin2 = fa && (p.adj || p.cadj); if (fin2) subs.push([`${finName(fin)} over ${refName}`, p.adj, p.cadj]);
      if (subs.length > 1 || fin2) for (const [nm, x, y] of subs) rows.push(`<tr class="tps"><td>${ESC(nm)}</td>${cells(sgn(x), sgn(y), '')}</tr>`);
    }
    rows.push(`<tr class="tpg tpt"><td><b>Total</b></td>${cells(rs(p.total), p.cost == null ? '' : rs(p.cost), mg(p.total, p.cost), true)}</tr>`);
    return `<table class="r2pt tpl"><thead><tr><th>Part</th>${P ? '<th class="n">List price</th>' : ''}<th class="n">Cost</th>${P ? '<th class="n">Margin at list</th>' : ''}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
  }

  async function priceOne(m) {
    let D; try { D = await get(`/api/tools/structure/${encodeURIComponent(T.sig)}`); } catch (e) { m.innerHTML = `<p class="err">${ESC(e.message)}</p>`; return; }
    const ROW = D.row, ix = (k) => ROW.indexOf(k), at = (mod, w) => mod.ladder.find((r) => r[0] === w) ?? null, hasCost = ix('box cost') >= 0;
    // the material margin, at list and after the median HomeLane home's discount (what homes paid over list on woodwork)
    const PAID = D.cost?.discount?.HL ?? null, mList = (p) => (p?.total && p.cost != null ? 1 - p.cost / p.total : null), mNet = (p) => (p?.total && p.cost != null && PAID ? 1 - p.cost / (p.total * PAID) : null);
    const useOf = (t, k) => (t === 'facade' ? D.use.facades[k] : D.use.inners[k]) ?? null;
    // the facades and inner sets on this structure, most used first
    const opts = (t) => { const g = new Map(); for (const x of D.modules) { const k = x.parts[t], cur = g.get(k) ?? { key: k, label: x.labels[t], mods: 0 }; cur.mods++; g.set(k, cur); } return [...g.values()].sort((a, b) => (useOf(t, b.key)?.units ?? 0) - (useOf(t, a.key)?.units ?? 0) || b.mods - a.mods); };
    const facades = opts('facade'), inners = opts('inner');
    const lead = D.modules.find((x) => x.id === D.lead) ?? D.modules[0];
    T.facade ??= lead.parts.facade; T.inner ??= lead.parts.inner;
    if (!facades.some((x) => x.key === T.facade)) T.facade = facades[0].key;
    if (!inners.some((x) => x.key === T.inner)) T.inner = inners[0].key;
    const S = sources(D, T.facade, T.inner), priced = S.mode !== 'unpriced';
    // the finishes the fronts' module allows, the reference one first
    const fl = (D.finishLists[S.front.finishes] ?? []).map((i) => D.finishes[i]).filter(Boolean);
    if (!fl.some((f) => f.id === T.finish)) T.finish = fl.some((f) => f.id === D.refFace.id) ? D.refFace.id : (fl.find((f) => f.rate != null) ?? fl[0])?.id ?? null;
    const fin = fl.find((f) => f.id === T.finish) ?? null, finName = (f) => (f ? `${f.type} ${f.name}` : ''), refName = finName(D.finishes[D.refFace.id] ?? { type: 'Laminate', name: D.refFace.name });
    const widths = S.inner.ladder.map((r) => r[0]).filter((w) => at(S.front, w));
    const topW = Number(String((S.module ?? S.front).use?.sizes?.[0]?.[0] ?? '').split(/x/i)[0]);
    if (!widths.includes(T.w)) T.w = widths.includes(topW) ? topW : widths[Math.floor(widths.length / 2)] ?? null;
    const listed = new Set([...(S.inner.size.widths ?? []), ...(S.front.size.widths ?? [])]);
    const others = new Set(D.modules.flatMap((x) => x.size.widths ?? [])), stepOf = (w) => (others.has(w) ? 'listed on another module' : 'a size step');
    /** a configuration's price from two bills at one size: the box and inner set from one, the fronts from the other; a
     *  finish moves the fronts by its rate over the reference finish's, by the square foot, at the fronts' markup */
    const priceOf = (a, b) => {
      if (!a || !b) return null;
      const layers = Object.fromEntries([...BY_INNER.map((k) => [k, a[ix(k)]]), ...BY_FRONT.map((k) => [k, b[ix(k)]])]);
      const base = Object.values(layers).reduce((x, y) => x + y, 0), sqft = b[ix('frontSqft')];
      const adj = !fin ? 0 : fin.rate == null ? null : Math.round(sqft * (fin.rate - D.refFace.rate) * (S.front.markup ?? 0));
      // its cost: each layer's materials at buying price; a finish at its buying price over the reference finish's, by the
      // square foot (one with no rate in Nucleus leaves the fronts at the reference finish, said so)
      const costs = hasCost ? Object.fromEntries([...BY_INNER.map((k) => [k, a[ix(`${k} cost`)]]), ...BY_FRONT.map((k) => [k, b[ix(`${k} cost`)]])]) : null;
      const cbase = costs ? Object.values(costs).reduce((x, y) => x + y, 0) : null;
      const cadj = !costs || !fin || fin.cost == null ? 0 : Math.round(sqft * (fin.cost - D.refFace.cost));
      const known = hasCost ? a[ix('known inner')] + b[ix('known front')] : null;
      return { layers, base, adj, total: adj == null ? null : base + adj, sqft, size: [a[0], a[1], a[2]], costs, cadj, cost: cbase == null ? null : cbase + cadj, costAtRef: !!fin && fin.cost == null, own: cbase ? known / cbase : null };
    };
    const now = priceOf(at(S.inner, T.w), at(S.front, T.w));
    const ladder = widths.map((w) => ({ w, p: priceOf(at(S.inner, w), at(S.front, w)) }));
    const corner = (k) => { const a = S.inner[k], b = S.front[k]; return a && b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2] ? priceOf(a, b) : null; };
    const small = corner('small'), large = corner('large');
    const totals = ladder.map((x) => x.p?.total).filter((x) => x != null), costsAll = ladder.map((x) => x.p?.cost).filter((x) => x != null);
    const sz = (S.module ?? S.front).size, axis = (k, nm) => `<tr><td>${nm}</td><td class="n">${sz[k][0]} to ${sz[k][1]} mm</td><td>${sz.free?.[k] ? `made to measure in ${sz.step?.[k] ?? 1} mm steps` : sz[k][0] === sz[k][1] ? 'one size' : 'fixed sizes'}${k === 'w' && sz.widths?.length ? `; ${sz.widths.length} listed widths: ${sz.widths.join(', ')}` : ''}</td></tr>`;
    // the sizes homes chose on this structure (each module's most chosen, on the R2P quotes of the year)
    const wAll = new Set(D.modules.flatMap((x) => x.size.widths ?? [])), wLo = Math.min(...D.modules.map((x) => x.size.w[0])), wHi = Math.max(...D.modules.map((x) => x.size.w[1]));
    const chosen = new Map(); for (const x of D.modules) for (const [s, n] of x.use?.sizes ?? []) chosen.set(s, (chosen.get(s) ?? 0) + n);
    const sizes = [...chosen.entries()].sort((a, b) => b[1] - a[1]), sizeTot = sizes.reduce((a, s) => a + s[1], 0);
    const kindOfW = (w) => (wAll.has(w) ? 'listed width' : w >= wLo && w <= wHi ? 'made to measure' : 'outside the range');
    const offList = sizes.filter(([s]) => kindOfW(Number(s.split(/x/i)[0])) !== 'listed width').reduce((a, s) => a + s[1], 0);
    const comboUse = (x) => D.use.combos.find((c) => c.inner === x.parts.inner && c.facade === x.parts.facade) ?? null;
    const optLabel = (t, o) => { const u = useOf(t, o.key), other = t === 'facade' ? T.inner : T.facade, fits = D.modules.some((x) => x.parts[t] === o.key && x.parts[t === 'facade' ? 'inner' : 'facade'] === other); return `${o.label}${u?.c ? ` · ${u.c}` : ''}${u?.units ? ` · ${lakh(u.units)} sq ft` : ''} · ${o.mods} module${o.mods === 1 ? '' : 's'}${fits ? '' : ' · composed'}`; };
    const types = [...new Set(fl.map((f) => f.type))];
    const modeSay = S.mode === 'module' ? `This is <b>${ESC(S.module.code)}</b> (${ESC(S.module.brand)}), priced on its own bill.`
      : S.mode === 'stand-in' ? `<b>${ESC(S.module.code)}</b> carries these parts but has no Nucleus price (${S.module.brand === 'DC' ? 'DesignCafe modules carry no markup in Nucleus' : 'no markup under its product'}); priced from <b>${ESC(S.inner.code)}</b> (box and inner set) and <b>${ESC(S.front.code)}</b> (fronts) on the same structure.`
      : S.mode === 'composed' ? `No module carries this inner set with this facade today: priced from <b>${ESC(S.inner.code)}</b> (box and inner set) and <b>${ESC(S.front.code)}</b> (fronts) on the same structure. A new configuration, not in the catalogue.`
      : `No module with these parts has a Nucleus price (${S.front.brand === 'DC' ? 'DesignCafe modules carry no markup in Nucleus' : 'no markup under its product'}), and none on this box carries both parts with a price to stand in.`;
    m.innerHTML = `<div class="crumb"><a href="#tool-price" id="tback">Module pricing</a> / ${ESC(D.code)}</div>
      <h2 class="pg">${ESC(D.code)} <span class="muted" style="font-weight:400">${ESC(D.label)}</span></h2>
      <p class="lede">${chip(D.use.structure?.c)} ${D.use.structure ? `${num(D.use.structure.units)} sq ft of board on the R2P year's quotes, in ${num(D.use.structure.projects)} projects` : 'not on the R2P year\'s quotes'} · ${num(D.modules.length)} live modules on this box (${ESC([...new Set(D.modules.map((x) => x.brand))].join(', '))}) · ${num(facades.length)} facades, ${num(inners.length)} inner sets · widths ${wLo} to ${wHi} mm.</p>
      <div class="tp">
        <div class="tppic"><figure>${snap(D.lead, 'structure')}<figcaption>The structure, on ${ESC(lead.code)}</figcaption></figure><figure>${snap((S.module ?? S.front).id)}<figcaption>${ESC((S.module ?? S.front).code)}${S.mode === 'composed' ? ' (its fronts)' : ''}</figcaption></figure></div>
        <div class="tpcfg">
          <label class="tpf">Facade<select id="tfac">${facades.map((o) => `<option value="${ESC(o.key)}"${o.key === T.facade ? ' selected' : ''}>${ESC(optLabel('facade', o))}</option>`).join('')}</select></label>
          <label class="tpf">Inner set<select id="tinn">${inners.map((o) => `<option value="${ESC(o.key)}"${o.key === T.inner ? ' selected' : ''}>${ESC(optLabel('inner', o))}</option>`).join('')}</select></label>
          <label class="tpf">Finish on the fronts<select id="tfin">${types.map((ty) => `<optgroup label="${ESC(ty)}">${fl.filter((f) => f.type === ty).map((f) => `<option value="${f.id}"${f.id === T.finish ? ' selected' : ''}>${ESC(f.name)}${f.rate != null ? ` · ₹${f.rate}/sq ft` : ' · no price in Nucleus'}${f.id === D.refFace.id ? ' (reference)' : ''}</option>`).join('')}</optgroup>`).join('')}</select></label>
          <div class="tpf">Width<div class="tpw">${widths.map((w) => `<button type="button" data-w="${w}" aria-pressed="${w === T.w}" class="${listed.has(w) ? 'lst' : ''}" title="${listed.has(w) ? 'a listed width' : stepOf(w)}">${w}</button>`).join('')}</div><span class="small muted">${widths.every((w) => listed.has(w)) ? 'Every step a listed width.' : widths.some((w) => listed.has(w)) ? 'Bold: a listed width; the rest are size steps (every 50 mm, and widths listed on other modules on this box).' : 'No listed widths: made to measure, shown every 50 mm.'} At ${now ? `${now.size[1]} high, ${now.size[2]} deep` : ''}, the size homes chose most on this box.</span></div>
          <div class="tpprice"><div>${priced && now?.total != null ? `<div class="big">${rs(now.total)}</div><div class="small muted">list price at ${T.w} mm, before discount${now.adj ? `; the finish ${now.adj > 0 ? 'adds' : 'takes off'} ${rs(Math.abs(now.adj))} on ${now.sqft.toFixed(1)} sq ft of fronts` : ''}</div>` : priced && now ? `<div class="big muted">no price</div><div class="small muted">${ESC(finName(fin) || 'this finish')} has no rate in Nucleus</div>` : '<div class="big muted">no list price</div><div class="small muted">Nucleus has no markup for it, so no list price</div>'}</div>
            ${now?.cost != null ? `<div class="tpcost"><div class="big">${rs(now.cost)}</div><div class="small muted">cost of its materials at buying price${now.costAtRef ? `, fronts at ${ESC(refName)} (this finish has no rate in Nucleus)` : ''}${mNet(now) != null ? `; material margin <b>${pc(mNet(now))}</b> after the usual discount, ${pc(mList(now))} at list` : ''}. ${now.own != null ? `${pc(now.own)} of it from items' own SAP buying prices, the rest at their type's measured ratio.` : ''}</div></div>` : ''}</div>
          <p class="small">${modeSay}</p>
          ${now ? partsTable(now, priced, fin, finName, refName) : ''}
        </div>
      </div>
      <div class="states" style="margin-top:14px">
        <div><h4>Across the range</h4><div class="big">${totals.length ? `${rs(Math.min(...totals))} to ${rs(Math.max(...totals))}` : '—'}</div><p>${widths.length ? `${widths[0]} to ${widths[widths.length - 1]} mm wide, ${widths.length} steps` : ''}</p>${costsAll.length ? `<p>cost ${rs(Math.min(...costsAll))} to ${rs(Math.max(...costsAll))}</p>` : ''}</div>
        <div><h4>Smallest size</h4><div class="big">${small?.total != null && priced ? rs(small.total) : '—'}</div><p>${small ? `${small.size[0]} x ${small.size[2]} x ${small.size[1]} mm (W x D x H)` : 'its parts come in different size ranges'}</p>${small?.cost != null ? `<p>cost ${rs(small.cost)}</p>` : ''}</div>
        <div><h4>Largest size</h4><div class="big">${large?.total != null && priced ? rs(large.total) : '—'}</div><p>${large ? `${large.size[0]} x ${large.size[2]} x ${large.size[1]} mm (W x D x H)` : 'its parts come in different size ranges'}</p>${large?.cost != null ? `<p>cost ${rs(large.cost)}</p>` : ''}</div>
        <div><h4>Sizes off the listed widths</h4><div class="big">${sizeTot ? pc(offList / sizeTot) : '—'}</div><p>of the pieces in the sizes homes chose most on this box</p></div>
      </div>
      <div class="tp2">
        <section><h3 class="sec">Every width step</h3>
          <div class="tw"><table class="r2pt"><thead><tr><th class="n">Width</th><th>Step</th><th class="n">Price</th><th class="n">Step jump</th><th class="n">Per 100 mm</th><th class="n">Cost</th></tr></thead><tbody>
          ${ladder.map((x, i) => { const p = x.p?.total, prev = ladder[i - 1]?.p?.total, dw = x.w - (ladder[i - 1]?.w ?? x.w); return `<tr${x.w === T.w ? ' class="on"' : ''}><td class="n"><b>${x.w}</b> mm</td><td class="small">${listed.has(x.w) ? 'listed' : `<span class="muted">${stepOf(x.w)}</span>`}</td><td class="n">${priced && p != null ? rs(p) : '—'}</td><td class="n">${priced && p != null && prev != null ? `+${rs(p - prev)}` : ''}</td><td class="n">${priced && p != null && prev != null && dw ? rs(((p - prev) / dw) * 100) : ''}</td><td class="n">${x.p?.cost != null ? rs(x.p.cost) : ''}</td></tr>`; }).join('')}
          </tbody></table></div></section>
        <section><h3 class="sec">Size steps</h3>
          <table class="r2pt"><tbody>${axis('w', 'Width')}${axis('h', 'Height')}${axis('d', 'Depth')}</tbody></table>
          <p class="small muted">Of ${ESC((S.module ?? S.front).code)}, as Nucleus lists them. Prices across the range are at ${now ? `${now.size[1]} mm high and ${now.size[2]} mm deep` : 'the box\'s usual height and depth'}; the smallest and largest sizes take every axis at its least and its most.</p>
          <h3 class="sec">Sizes homes chose on this box</h3>
          ${sizes.length ? `<table class="r2pt"><thead><tr><th>W x D x H (mm)</th><th class="n">Pieces</th><th>Width</th></tr></thead><tbody>${sizes.slice(0, 14).map(([s, n]) => { const k = kindOfW(Number(s.split(/x/i)[0])); return `<tr><td>${ESC(s.replace(/x/gi, ' x '))}</td><td class="n">${num(n)}</td><td class="small${k === 'listed width' ? ' muted' : ''}">${k}</td></tr>`; }).join('')}</tbody></table><p class="small muted">Each module's most chosen sizes on the R2P quotes of the year (up to 6 a module), so a guide to where homes go off the listed widths, not every piece.</p>` : '<p class="small muted">No home chose a module on this box in the year.</p>'}
        </section>
      </div>
      <h3 class="sec">The modules on this box</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th>Module</th><th>Facade</th><th>Inner set</th><th>Category</th><th class="n">Pieces</th><th class="n">Projects</th><th class="n">Widths</th><th class="n">From</th><th class="n">Cost from</th></tr></thead><tbody>
        ${D.modules.map((x) => { const u = comboUse(x), p0 = x.priced ? Math.min(...x.ladder.map((r) => D.layers.reduce((a, _, i) => a + r[3 + i], 0))) : null, c0 = hasCost ? Math.min(...x.ladder.map((r) => D.layers.reduce((a, k) => a + r[ix(`${k} cost`)], 0))) : null; return `<tr class="click${x.parts.facade === T.facade && x.parts.inner === T.inner ? ' on' : ''}" data-f="${ESC(x.parts.facade)}" data-i="${ESC(x.parts.inner)}"><td class="nm"><b>${ESC(x.code)}</b> <span class="muted small">${ESC(x.brand)}</span><div class="why">${ESC(x.name)}</div></td><td class="small">${ESC(x.labels.facade)}</td><td class="small">${ESC(x.labels.inner)}</td><td>${u ? chip(u.c) : '<span class="small muted">not used</span>'}</td><td class="n">${u ? num(u.units) : ''}</td><td class="n">${u ? num(u.projects) : ''}</td><td class="n">${x.size.w[0]} to ${x.size.w[1]}</td><td class="n">${p0 != null ? rs(p0) : '<span class="muted small">no price</span>'}</td><td class="n">${c0 != null ? rs(c0) : ''}</td></tr>`; }).join('')}
      </tbody></table></div>
      <p class="small muted">Prices: Nucleus's own bill (SKU Creator V2's code, read-only), ${ESC(D.version)}, ${ESC(D.city)}, list price before any discount, in ${ESC(D.config)}. A finish is priced the way Nucleus prices a laminate front, (core + finish + balancer) x markup x area, over ${ESC(refName)} at ₹${D.refFace.rate}/sq ft; glass, aluminium and membrane fronts are priced that way here too. Drawer systems and accessories Nucleus prices as add-ons are not in the bill.</p>
      ${D.cost ? `<p class="small muted">Cost: the materials in the same bill at HomeLane's buying price, as loop 2.3 measured it: SAP's valuation price for the item's own RM code where it gives it cleanly (${num(D.cost.items)} items, read on the R2P year's HomeLane quotes), else its type's measured ratio of buying price to Nucleus base rate (boards ${D.cost.ratios['Core Material']}, laminates ${D.cost.ratios['Family & Variant']}, hardware ${D.cost.ratios.Hardware}, edge bands ${D.cost.ratios.all}). A front's core, finish and balancer are each costed on their own; a finish without its own SAP price takes the laminates' ratio, an assumption for acrylic, PU, glass and the rest. Not in it: factory conversion, logistics, installation, design and overheads, so the gross margin is lower than this material margin. The usual discount is the median HomeLane home's (paid ${pc(PAID)} of list on woodwork). DesignCafe's cost is of the same bill at the reference board and finish, with no list price to set it against.</p>` : ''}`;
    $('#tback').onclick = (e) => { e.preventDefault(); T.sig = null; priceList(m); };
    const re = () => { const y = scrollY; priceOne(m).then(() => scrollTo(0, y)); };
    $('#tfac').onchange = (e) => { T.facade = e.target.value; re(); };
    $('#tinn').onchange = (e) => { T.inner = e.target.value; re(); };
    $('#tfin').onchange = (e) => { T.finish = Number(e.target.value); re(); };
    m.querySelector('.tpw').onclick = (e) => { const b = e.target.closest('button[data-w]'); if (b) { T.w = Number(b.dataset.w); re(); } };
    m.querySelectorAll('tr[data-f]').forEach((r) => { r.onclick = () => { T.facade = r.dataset.f; T.inner = r.dataset.i; scrollTo(0, 0); priceOne(m); }; });
    pictures(m);
  }

  // ===================================================================== the comparator
  const PLACE = { 'higher A': 'cat-A', 'lower A': 'cat-A lowA', B: 'cat-B', C: 'cat-C' };
  const place = (p) => `<span class="cat ${PLACE[p] ?? ''}" title="${ESC(p)}">${ESC(p)}</span>`;
  const amount = (x) => `${lakh(x.units)} ${ESC(x.unit ?? '')} · ${num(x.projects)} project${x.projects === 1 ? '' : 's'}`;
  const card = (x, list, extra = '') => `<div class="ccard ucard${x.c === 'C' ? ' tail' : ''}" data-key="${ESC(x.key)}"><span class="urk">${x.rank}</span>${look(x, list)}<span class="cl"><span class="uct">${place(x.place)}<b>${ESC(x.name)}</b></span>${x.sub && list !== 'combinations' ? `<span class="muted usub">${ESC(x.sub)}</span>` : ''}<span>${amount(x)}</span>${extra}</span></div>`;

  async function comparator(m) {
    const items = (await get(`/api/tools/items?list=${K.list}`)).items;
    if (!items.some((x) => x.key === K.key)) K.key = null;
    m.innerHTML = `<div class="crumb">Tools</div><h2 class="pg">Comparator</h2>
      <p class="lede">Pick an element and see the closest ones to it: a laminate or prelam by the colour of its photograph, its pattern and its surface; a board by its kind and thickness; a module by its structure, facade, inner set and widths. Where one higher in A comes close, it is a swap to consider (see <a href="#tool-swaps" data-go="tool-swaps">Swaps</a>).</p>
      <div class="flt">${seg('klist', LISTS, K.list)}<input type="search" id="kq" placeholder="Find one to compare" value="${ESC(K.q)}"></div>
      <div id="kpick"></div><div id="kres"></div>`;
    const pick = () => {
      const q = K.q.trim().toLowerCase(), xs = items.filter((x) => !q || `${x.name} ${x.sub ?? ''}`.toLowerCase().includes(q)).slice(0, K.key && !q ? 0 : 24);
      $('#kpick').innerHTML = xs.length ? `<p class="small muted">${q ? 'Matches' : 'The most used'}: pick one</p><div class="ugrid kpick">${xs.map((x) => card(x, K.list)).join('')}</div>` : '';
      pictures(m);
    };
    const show = async () => {
      if (!K.key) { $('#kres').innerHTML = ''; return; }
      const r = await get(`/api/tools/compare?list=${K.list}&key=${encodeURIComponent(K.key)}&only=${K.only}&n=16`);
      const it = r.item;
      $('#kres').innerHTML = `<div class="kme">${card(it, K.list)}<div><h3 class="sec" style="margin-top:0">${ESC(it.name)}</h3><p>${place(it.place)} #${it.rank} of ${num(items.length)} by ${K.list === 'combinations' ? 'pieces' : 'units'} · ${amount(it)}</p>${it.sub ? `<p class="small muted">${ESC(it.sub)}</p>` : ''}
          <div class="flt"><span class="small muted">Show</span>${seg('konly', [['all', 'All'], ['A', 'In A'], ['higherA', 'In higher A']], K.only)}</div></div></div>
        <h3 class="sec">Closest to it</h3>
        <div class="ugrid">${r.near.map((x) => card(x, K.list, `<span class="small">${x.higher ? '<b class="kswap">Higher in A: could take its place</b> · ' : ''}<span class="muted">${ESC(x.why.join('; '))}</span></span><span class="small muted">closeness ${x.d}</span>`)).join('') || '<p class="small muted">Nothing close.</p>'}</div>
        <p class="small muted">Closeness is a distance: 0 is the same, lower is closer. For finishes, photo colours 3 or less apart look the same and 8 or less close; a different pattern counts 25, a different surface 6. Higher A is the first half of A by units; lower A the rest of A.</p>`;
      onSeg(m, 'konly', (k) => { K.only = k; show(); });
      pictures(m);
    };
    onSeg(m, 'klist', (k) => { Object.assign(K, { list: k, key: null, q: '' }); comparator(m); });
    let t = null; $('#kq').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { K.q = e.target.value; pick(); }, 200); };
    const choose = (e) => { const c = e.target.closest('.ccard[data-key]'); if (!c || c.closest('.kme')) return; K.key = c.dataset.key; K.q = ''; $('#kq').value = ''; pick(); show().then(() => $('#kres').scrollIntoView({ block: 'start' })); };
    $('#kpick').onclick = choose; $('#kres').onclick = choose;
    pick(); await show();
  }

  // ===================================================================== the swaps
  async function swapsPage(m) {
    const qs = `list=${W.list}&from=${encodeURIComponent(W.from)}${W.max != null ? `&max=${W.max}` : ''}`;
    const r = await get(`/api/tools/swaps?${qs}`);
    W.max ??= r.max;
    const mini = (x) => `<div class="kmini">${look(x, W.list)}<div><span class="uct">${place(x.place)}<b>${ESC(x.name)}</b></span><div class="small muted">#${x.rank} · ${amount(x)}</div></div></div>`;
    m.innerHTML = `<div class="crumb">Tools</div><h2 class="pg">Swaps</h2>
      <p class="lede">For each element low in a list, the closest one in the higher part of A: if the two are close enough, homes could be offered the higher one instead, and the list gets shorter. Higher A is the first half of A by units. Proposals only: the category team decides each one.</p>
      <div class="flt">${seg('wlist', LISTS, W.list)}<span class="small muted">Look at</span>${seg('wfrom', [['lower A', 'Lower A'], ['B', 'B'], ['C', 'C'], ['all', 'All of them']], W.from)}
        <label class="usl" title="How close a swap must be: 0 is the same">Close within <input type="range" id="wmax" min="1" max="${W.list === 'combinations' ? 30 : 25}" step="1" value="${W.max}"><b>${W.max}</b></label></div>
      <div class="states">
        <div><h4>Looked at</h4><div class="big">${num(r.scope)}</div><p>${ESC(W.from === 'all' ? 'everything under higher A' : W.from)}</p></div>
        <div><h4>Swaps found</h4><div class="big">${num(r.pairs.length)}</div><p>into ${num(r.into)} of the ${num(r.higherA)} in higher A</p></div>
        <div><h4>${W.list === 'combinations' ? 'Pieces' : 'Units'} that would move</h4><div class="big">${lakh(r.moved)}</div><p>${pc(r.share)} of the list</p></div>
      </div>
      <div class="tw"><table class="r2pt wtab"><thead><tr><th>Swap this</th><th></th><th>For this</th><th class="n">Closeness</th><th>Why</th></tr></thead><tbody>
        ${r.pairs.slice(0, W.more).map((p) => `<tr><td>${mini(p.from)}</td><td class="muted">→</td><td>${mini(p.to)}</td><td class="n">${p.d}</td><td class="small">${ESC(p.why.join('; '))}<div><a href="#tool-compare" data-cmp="${ESC(p.from.key)}">compare</a></div></td></tr>`).join('') || `<tr><td colspan="5" class="small muted">No swap within ${W.max}. Widen the closeness to see more.</td></tr>`}
      </tbody></table></div>
      ${r.pairs.length > W.more ? '<button type="button" class="btn ghost" id="wmore">Show more</button>' : ''}`;
    onSeg(m, 'wlist', (k) => { Object.assign(W, { list: k, max: null, more: 60 }); swapsPage(m); });
    onSeg(m, 'wfrom', (k) => { W.from = k; W.more = 60; swapsPage(m); });
    const sl = $('#wmax'); sl.oninput = () => { sl.nextElementSibling.textContent = sl.value; }; sl.onchange = () => { W.max = Number(sl.value); swapsPage(m); };
    const mo = $('#wmore'); if (mo) mo.onclick = () => { W.more += 200; swapsPage(m); };
    m.querySelectorAll('[data-cmp]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); Object.assign(K, { list: W.list, key: a.dataset.cmp, q: '', only: 'all' }); H.go('tool-compare'); }; });
    pictures(m);
  }

  function wire(m) { m.querySelectorAll('[data-go]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); H.go(a.dataset.go); }; }); }
  async function render(id, m, h) {
    H = h;
    if (id === 'tool-price') await (T.sig ? priceOne(m) : priceList(m)); else if (id === 'tool-compare') await comparator(m); else await swapsPage(m);
    wire(m);
  }
  window.Tools = {
    owns: (id) => ['tool-price', 'tool-compare', 'tool-swaps'].includes(id),
    nav: () => [['tool-price', 'Module pricing'], ['tool-compare', 'Comparator'], ['tool-swaps', 'Swaps']],
    render,
    reset: () => {},
  };
})();
