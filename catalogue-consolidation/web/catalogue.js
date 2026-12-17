// Project Atom: the results at the front (PD, 29 Nov 2026: "put all of the details behind the system, but what we expose
// at the front is basically the results ... showcase the module's new system with structure, inner and facade
// separately ... which ones go in A, B, and C for HomeLane DesignCafe ... what does this future catalogue or catalogues of
// HomeLane and DesignCafe look like? ... build it like a catalogue for A B ... the visual that they use to say, okay,
// this is what's selected"). Two pages:
//   The catalogue: one brand's recommended catalogue, kind by kind, its standard range (A) and its extended range (B),
//   with pictures; modules as structures, inner sets and facades.
//   The module system: a module taken apart into structure, inner set and facade, and every part in A, B or C for each
//   brand, room by room.
// Every number, rule and line behind them stays on the pages folded under "Tune and decide" and "The evidence".
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let H = null;
  const S = { brand: 'HL', room: 'kitchen', more: {} }, CACHE = {};
  const BN = { HL: 'HomeLane', DC: 'DesignCafe' }, TN = { structure: 'Structures', inner: 'Inner sets', facade: 'Facades' }, TS = { structure: 'the box: sides, top, bottom and back', inner: 'what sits inside: shelves, baskets, drawers inside', facade: 'the whole front: shutters, and drawers with their fronts' };
  const pc = (x) => (x == null ? '' : x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.001 ? `${(x * 100).toFixed(1)}%` : x > 0 ? '<0.1%' : '');
  const fmt = (n) => Math.round(n ?? 0).toLocaleString('en-IN');
  const get = (u) => (CACHE[u] ??= fetch(u).then((r) => r.json()).then((j) => { if (j.error) { delete CACHE[u]; throw new Error(j.error); } return j; }));
  const cat = (c) => `<span class="cat cat-${ESC(c)}">${ESC(c)}</span>`;
  const seg = (id, opts, cur) => `<div class="seg" id="${id}">${opts.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${cur === k}">${l}</button>`).join('')}</div>`;

  // ---------- pictures: 3D stills of a part on its module, drawn as they come into view, one at a time
  const C3 = () => (window.Canvas3D ? Promise.resolve(window.Canvas3D) : new Promise((ok) => window.addEventListener('canvas3d-ready', () => ok(window.Canvas3D), { once: true })));
  let IO = null; const QUEUE = []; let busy = false;
  async function pump() {
    if (busy) return; busy = true;
    try { const c3 = await C3(); while (QUEUE.length) { const el = QUEUE.shift(); if (!el.isConnected || el.dataset.done) continue; el.dataset.done = '1'; const url = await c3.snap(Number(el.dataset.snap), el.dataset.layer || 'all', 240, 180).catch(() => null); if (url) el.src = url; else el.replaceWith(Object.assign(document.createElement('div'), { className: 'nopic', textContent: 'no 3D yet' })); } } finally { busy = false; }
  }
  function pictures(root) {
    IO?.disconnect(); QUEUE.length = 0;
    IO = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { IO.unobserve(e.target); QUEUE.push(e.target); } pump(); }, { rootMargin: '300px' });
    for (const el of root.querySelectorAll('img[data-snap]')) IO.observe(el);
  }
  const shot = (id, layer) => (id ? `<img data-snap="${id}" data-mv="${id}" title="Open the module: 3D, sizes, what it carries" data-layer="${layer}" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">` : '<div class="nopic">no module</div>');

  /** a part of the module kit as a card: its picture, its name, its share of the brand's pieces in the room */
  const partCard = (x, t, room, small) => `<button type="button" class="ccard${small ? ' sm' : ''}" data-part="${ESC(room)}|${ESC(t)}|${ESC(x.key)}">${shot(x.lead, t)}<span class="cl"><b>${ESC(x.label)}</b><span class="muted">${x.sh ? `${pc(x.sh)} of the pieces` : ''}${t === 'structure' && x.presets ? ` · ${fmt(x.presets)} configuration${x.presets > 1 ? 's' : ''}` : ''}</span></span></button>`;
  /** a finish or another input as a swatch or a card */
  const tile = (x) => (x.pic ? `<span class="swt" style="background-image:url('/pictures/${ESC(x.pic)}')"></span>` : x.hex ? `<span class="swt" style="background:${ESC(x.hex)}"></span>` : `<span class="swt none">${ESC(String(x.name).slice(0, 2))}</span>`);
  const swatch = (area, x, c, br) => `<button type="button" class="swc" data-item="${ESC(area)}|${ESC(x.key)}">${tile(x)}<span class="cl"><b>${ESC(x.name)}</b><span class="muted">${[x.theirs ? `from ${BN[br === 'HL' ? 'DC' : 'HL']}'s range` : x.sh ? pc(x.sh) : '', c === 'B' ? 'B' : ''].filter(Boolean).join(' · ')}</span></span></button>`;
  // a list line: in a list where any item has a picture (accessories, fittings, boards), a small picture or an empty
  // place for one, then its name and its share
  const line = (area, x, br, pics) => { const share = `<span class="muted small">${x.theirs ? `from ${BN[br === 'HL' ? 'DC' : 'HL']}'s range` : x.sh ? pc(x.sh) : ''}</span>`, a = `<a href="#" data-item="${ESC(area)}|${ESC(x.key)}">${ESC(x.name)}</a>`;
    return pics ? `<li class="withpic"><span class="lt${x.pic ? '' : ' none'}"${x.pic ? ` style="background-image:url('/pictures/${ESC(x.pic)}')"` : ''}></span><span>${a} ${share}</span></li>` : `<li>${a} ${share}</li>`; };

  // ---------- the catalogue, one brand at a time
  async function catalogue(m, again) {
    const br = S.brand, d = await get(`/api/catalogue?brand=${br}`), other = br === 'HL' ? 'DC' : 'HL';
    const area = (id) => d.areas.find((a) => a.id === id);
    const nA = d.areas.filter((a) => a.id !== 'edgebands').reduce((x, a) => x + a.A.length, 0) + d.mods.reduce((x, r) => x + Object.values(r.types).reduce((y, t) => y + t.A.length, 0), 0);
    const nB = d.areas.filter((a) => a.id !== 'edgebands').reduce((x, a) => x + a.B.length, 0) + d.mods.reduce((x, r) => x + Object.values(r.types).reduce((y, t) => y + t.B.length, 0), 0);
    const nToday = d.areas.filter((a) => a.id !== 'edgebands').reduce((x, a) => x + a.chosen, 0) + d.mods.reduce((x, r) => x + Object.values(r.types).reduce((y, t) => y + t.used, 0), 0);
    const jump = [...d.mods.map((r) => [`c-${r.id}`, r.title.split(',')[0], Object.values(r.types).reduce((y, t) => y + t.A.length, 0), Object.values(r.types).reduce((y, t) => y + t.B.length, 0)]), ...d.areas.filter((a) => a.id !== 'edgebands').map((a) => [`c-${a.id}`, a.title, a.A.length, a.B.length])];
    const room = (r) => `<section class="csec" id="c-${r.id}"><h3>${ESC(r.title)}</h3><p class="sub">Every cabinet is a structure, an inner set and a facade from these. ${fmt(r.cabinets)} cabinets today become ${fmt(r.presets)} configurations across both brands; any other combination of kit parts can still be built.</p>
      ${['structure', 'inner', 'facade'].map((t) => { const x = r.types[t]; if (!x) return ''; const k = `${r.id}|${t}`, lim = S.more[k] ?? 12;
        return `<div class="cblock"><h4>${TN[t]} <span class="muted small">${TS[t]}</span></h4>
          <div class="crow"><span class="clab">${cat('A')} Standard range <b>${fmt(x.A.length)}</b></span><div class="cgrid">${x.A.slice(0, lim).map((p) => partCard(p, t, r.id)).join('')}</div>${x.A.length > lim ? `<button type="button" class="btn ghost small" data-more="${ESC(k)}">Show all ${fmt(x.A.length)}</button>` : ''}</div>
          ${x.B.length ? `<div class="crow"><span class="clab">${cat('B')} Extended range <b>${fmt(x.B.length)}</b></span><div class="cgrid">${x.B.slice(0, S.more[`${k}|B`] ?? 8).map((p) => partCard(p, t, r.id, true)).join('')}</div>${x.B.length > (S.more[`${k}|B`] ?? 8) ? `<button type="button" class="btn ghost small" data-more="${ESC(k)}|B">Show all ${fmt(x.B.length)}</button>` : ''}</div>` : ''}
          <p class="small muted">Not in ${BN[br]}'s catalogue: ${fmt(x.C)} in C, out of the kit${x.other ? `; ${fmt(x.other)} more in the kit for ${BN[other]} only` : ''}.</p></div>`; }).join('')}</section>`;
    const byGroup = (a) => { const n = new Map(); for (const x of [...a.A, ...a.B]) n.set(x.group, (n.get(x.group) ?? 0) + 1); return [...n.keys()].sort((p, q) => n.get(q) - n.get(p)); };
    const swatches = (a, w) => { const groups = byGroup(a); const lim = S.more[a.id] ?? 48;
      return groups.map((g) => { const A = a.A.filter((x) => x.group === g), B = a.B.filter((x) => x.group === g); return `<div class="cblock"><h4>${ESC(g || a.title)} <span class="muted small">${cat('A')} ${fmt(A.length)} · ${cat('B')} ${fmt(B.length)}</span></h4><div class="sgrid">${A.slice(0, lim).map((x) => swatch(a.id, x, 'A', br)).join('')}${B.slice(0, Math.max(0, lim - A.length)).map((x) => swatch(a.id, x, 'B', br)).join('')}</div>${A.length + B.length > lim ? `<button type="button" class="btn ghost small" data-more="${ESC(a.id)}">Show all ${fmt(A.length + B.length)}</button>` : ''}</div>`; }).join(''); };
    const lists = (a) => { const groups = byGroup(a); const lim = S.more[a.id] ?? 10, pics = [...a.A, ...a.B].some((x) => x.pic);
      return `<div class="clist">${groups.map((g) => { const A = a.A.filter((x) => x.group === g), B = a.B.filter((x) => x.group === g); return `<div><h4>${ESC(g || a.title)}</h4>${A.length ? `<p class="clab">${cat('A')} ${fmt(A.length)}</p><ol${pics ? ' class="pics"' : ''}>${A.slice(0, lim).map((x) => line(a.id, x, br, pics)).join('')}</ol>` : ''}${B.length ? `<p class="clab">${cat('B')} ${fmt(B.length)}</p><ol${pics ? ' class="pics"' : ''}>${B.slice(0, lim).map((x) => line(a.id, x, br, pics)).join('')}</ol>` : ''}${A.length > lim || B.length > lim ? `<button type="button" class="btn ghost small" data-more="${ESC(a.id)}">Show all</button>` : ''}</div>`; }).join('')}</div>`; };
    const inputs = (id, how) => { const a = area(id); if (!a) return ''; return `<section class="csec" id="c-${a.id}"><h3>${ESC(a.title)}</h3><p class="sub">${cat('A')} ${fmt(a.A.length)} in the standard range, ${cat('B')} ${fmt(a.B.length)} in the extended range, from ${fmt(a.chosen)} ${BN[br]} homes chose in the year${a.wide ? `; ${BN[br]} shows every stocked A here, ${BN[other]}'s too` : ''}${a.fromOther ? `; ${fmt(a.fromOther)} more from ${BN[other]}'s range on request` : ''}${a.kitParts ? `; ${fmt(a.kitParts)} parts inside module kits come with their modules` : ''}.</p>${how(a)}</section>`; };
    const eb = area('edgebands');
    m.innerHTML = `<div class="crumb">The recommendation</div>
      <div class="chead"><h2 class="pg">The ${BN[br]} catalogue</h2>${seg('cbr', [['HL', 'HomeLane'], ['DC', 'DesignCafe']], br)}</div>
      <p class="lede">What we recommend ${BN[br]} offers: the <b>standard range</b> (Category A: the few that carry most of what homes choose, held in stock) and the <b>extended range</b> (Category B: the rest of real demand, with more lead time or at a higher price). Everything else is out by default.</p>
      <div class="cbig"><div><span>${fmt(nToday)}</span><small>items ${BN[br]} homes chose in the year</small></div><div class="ours"><span>${fmt(nA)}</span><small>in the standard range ${cat('A')}</small></div><div><span>${fmt(nB)}</span><small>in the extended range ${cat('B')}</small></div></div>
      <nav class="cjump">${jump.map(([id, l, a, b]) => `<a href="#" data-jump="${id}"><b>${ESC(l)}</b><span>${cat('A')} ${fmt(a)} ${cat('B')} ${fmt(b)}</span></a>`).join('')}</nav>
      ${d.mods.map(room).join('')}
      ${inputs('shades', (a) => swatches(a))}
      ${inputs('prelam', (a) => swatches(a))}
      ${eb ? `<p class="sub">Edge bands follow each colour: ${cat('A')} ${fmt(eb.A.length)}, ${cat('B')} ${fmt(eb.B.length)}.</p>` : ''}
      ${inputs('handles', (a) => swatches(a))}
      ${inputs('boards', (a) => lists(a))}
      ${inputs('hardware', (a) => lists(a))}
      ${inputs('accessories', (a) => lists(a))}
      ${inputs('glass', (a) => swatches(a))}
      <p class="sub">Click any item for its record. The numbers, the rules and the lines behind this catalogue are under Tune and decide (<a href="#" data-go="abc">Stock and offer</a>, <a href="#" data-go="kit">the module kit</a>) and <a href="#" data-go="why">Why these decisions</a>.</p>`;
    pictures(m);
    $('#cbr').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) { S.brand = b.dataset.k; S.more = {}; catalogue(m, true); } };
    m.onclick = (e) => onClick(e, m, () => catalogue(m, true), d);
    return again;
  }

  // ---------- the module system: a module taken apart, and every part in A, B or C for each brand, room by room
  async function modsys(m, again) {
    const d = await get('/api/modsys'), rm = d.sets.find((s) => s.id === S.room) ?? d.sets[0], br = S.brand;
    const n = (t, b, c) => (rm?.types[t] ?? []).filter((x) => x.c[b] === c).length, both = (t) => (rm?.types[t] ?? []).filter((x) => x.c.HL === 'A' && x.c.DC === 'A').length;
    const ex = d.example, cab = d.sets.reduce((x, s) => x + s.cabinets, 0);
    const card = (x, t, small) => partCard({ ...x, lead: x.lead[br] ?? x.lead.HL ?? x.lead.DC, sh: x.sh[br] }, t, rm.id, small);
    const block = (t) => { const ps = rm.types[t] ?? [], A = ps.filter((x) => x.c[br] === 'A'), B = ps.filter((x) => x.c[br] === 'B'), C = ps.filter((x) => x.c[br] === 'C'), k = `ms|${rm.id}|${t}`;
      return `<div class="cblock"><h4>${TN[t]} <span class="muted small">${TS[t]}</span></h4>
        <div class="abcg"><div><h4>${cat('A')} <span>${fmt(A.length)}</span></h4><div class="small muted">standard: held in stock, the most chosen</div><div class="cgrid">${A.slice(0, S.more[k] ?? 9).map((x) => card(x, t)).join('')}</div>${A.length > (S.more[k] ?? 9) ? `<button type="button" class="btn ghost small" data-more="${ESC(k)}">Show all ${fmt(A.length)}</button>` : ''}</div>
        <div><h4>${cat('B')} <span>${fmt(B.length)}</span></h4><div class="small muted">extended: in the kit, less chosen</div><div class="cgrid">${B.slice(0, S.more[`${k}|B`] ?? 6).map((x) => card(x, t, true)).join('')}</div>${B.length > (S.more[`${k}|B`] ?? 6) ? `<button type="button" class="btn ghost small" data-more="${ESC(k)}|B">Show all ${fmt(B.length)}</button>` : ''}</div>
        <div><h4>${cat('C')} <span>${fmt(C.length)}</span></h4><div class="small muted">out of the kit: closed to new designs</div><ol class="small">${C.slice(0, S.more[`${k}|C`] ?? 8).map((x) => `<li>${ESC(x.label)} <span class="muted">${pc(x.sh[br])}</span></li>`).join('')}</ol>${C.length > (S.more[`${k}|C`] ?? 8) ? `<button type="button" class="btn ghost small" data-more="${ESC(k)}|C">Show all ${fmt(C.length)}</button>` : ''}</div></div></div>`; };
    m.innerHTML = `<div class="crumb">The recommendation</div><h2 class="pg">The module system</h2>
      <p class="lede">Every cabinet is three parts: a <b>structure</b> (the box), an <b>inner set</b> (what sits inside) and a <b>facade</b> (the whole front, drawers included). Finish is not part of it. The kit keeps the parts that carry what homes chose, one kit for both brands, and today's modules become configurations put together from it.</p>
      ${ex ? `<div class="apart"><figure>${shot(ex.id, 'all')}<figcaption><b>${ESC(ex.code)}</b> a configuration</figcaption></figure><span class="op">=</span><figure>${shot(ex.id, 'structure')}<figcaption>Structure</figcaption></figure><span class="op">+</span><figure>${shot(ex.id, 'inner')}<figcaption>Inner set</figcaption></figure><span class="op">+</span><figure>${shot(ex.id, 'facade')}<figcaption>Facade</figcaption></figure></div>` : ''}
      <div class="cbig"><div><span>${fmt(cab)}</span><small>cabinets live today</small></div><div class="ours"><span>${fmt(d.kit?.structure)} · ${fmt(d.kit?.inner)} · ${fmt(d.kit?.facade)}</span><small>structures, inner sets and facades in the kit</small></div><div><span>${fmt(d.presets)}</span><small>configurations: today's most chosen modules, kept by their code</small></div></div>
      <div class="flt">${seg('msroom', d.sets.map((s) => [s.id, s.title.split(',')[0]]), rm.id)}</div>
      <div class="tw"><table class="ovt"><thead><tr><th rowspan="2">${ESC(rm.title)}</th><th class="n" colspan="3">HomeLane</th><th class="n" colspan="3">DesignCafe</th><th class="n" rowspan="2">A for both</th></tr><tr>${['A', 'B', 'C', 'A', 'B', 'C'].map((c) => `<th class="n">${cat(c)}</th>`).join('')}</tr></thead><tbody>
        ${['structure', 'inner', 'facade'].map((t) => `<tr><td><b>${TN[t]}</b></td>${['HL', 'DC'].map((b) => ['A', 'B', 'C'].map((c) => `<td class="n">${fmt(n(t, b, c))}</td>`).join('')).join('')}<td class="n"><b>${fmt(both(t))}</b></td></tr>`).join('')}</tbody></table></div>
      <p class="sub">Per brand, parts are ranked by the pieces its cabinets on them carried on R2P quotes in the 12 months: A carries ${pc(d.lines.aLine)} of them, B is the rest of the kit, C is out of the kit. One kit serves both brands, so a part either brand needs in A is held for both.</p>
      <div class="flt">${seg('msbr', [['HL', 'HomeLane'], ['DC', 'DesignCafe']], br)}</div>
      ${['structure', 'inner', 'facade'].map(block).join('')}
      <p class="sub">Click a part to take it apart in 3D. Put your own cabinets together from these parts, and see a whole run with its dimensions, in <a href="#" data-go="config">the configurator</a>. How the kit is cut (the lines) and every module's outcome are on <a href="#" data-go="kit">the module kit</a>.</p>`;
    pictures(m);
    $('#msroom').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) { S.room = b.dataset.k; S.more = {}; modsys(m, true); } };
    $('#msbr').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) { S.brand = b.dataset.k; S.more = {}; modsys(m, true); } };
    m.onclick = (e) => onClick(e, m, () => modsys(m, true), null, d);
    return again;
  }

  /** clicks on either page: show more, jump to a section, open an item's record or a part in 3D, go to a page */
  async function onClick(e, m, again, cat2, ms) {
    const more = e.target.closest('[data-more]'); if (more) { e.preventDefault(); S.more[more.dataset.more] = 9999; again(); return; }
    const j = e.target.closest('[data-jump]'); if (j) { e.preventDefault(); document.getElementById(j.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const g = e.target.closest('[data-go]'); if (g) { e.preventDefault(); H.go(g.dataset.go); return; }
    const it = e.target.closest('[data-item]'); if (it) { e.preventDefault(); const [area, ...k] = it.dataset.item.split('|'); window.Atom?.openItem(area, k.join('|'), H); return; }
    const pt = e.target.closest('[data-part]'); if (pt) {
      e.preventDefault(); const [room, t, key] = pt.dataset.part.split('|');
      let x = null;
      if (cat2) { const r = cat2.mods.find((y) => y.id === room); x = [...(r?.types[t]?.A ?? []), ...(r?.types[t]?.B ?? [])].find((y) => y.key === key); }
      if (ms) { const r = ms.sets.find((y) => y.id === room), y = r?.types[t]?.find((z) => z.key === key); if (y) x = { ...y, lead: y.lead[S.brand] ?? y.lead.HL ?? y.lead.DC, sh: y.sh[S.brand], cAll: y.c, pAll: y.pieces }; }
      if (!x) return;
      H.openDrawer(`The module system · ${TN[t].replace(/s$/, '')}`, x.label, `<div id="ccanvas"></div><dl class="facts">${x.cAll ? `<dt>HomeLane</dt><dd>${x.cAll.HL ? cat(x.cAll.HL) : 'not used'} ${x.pAll?.HL ? `${fmt(x.pAll.HL)} pieces` : ''}</dd><dt>DesignCafe</dt><dd>${x.cAll.DC ? cat(x.cAll.DC) : 'not used'} ${x.pAll?.DC ? `${fmt(x.pAll.DC)} pieces` : ''}</dd>` : `<dt>Share</dt><dd>${pc(x.sh)} of ${BN[S.brand]}'s pieces in the room</dd>`}${t === 'structure' && x.presets ? `<dt>Configurations on it</dt><dd>${fmt(x.presets)}${x.top?.length ? `: ${x.top.map(ESC).join(', ')}` : ''}</dd>` : ''}</dl><p class="small muted">Shown on the module that carries it most. Take it apart, see its mesh and drilled holes, or isolate it.</p>`, true);
      if (x.lead) { const c3 = await C3(); await c3.panel($('#ccanvas'), x.lead, { layer: t }); }
    }
  }

  window.Catalogue = {
    owns: (id) => id === 'catalogue' || id === 'modsys',
    render(id, m, helpers) {
      H = helpers; m.innerHTML = '<p class="sub">Loading…</p>';
      (id === 'catalogue' ? catalogue(m) : modsys(m)).then((kept) => { if (!kept) window.scrollTo(0, 0); }).catch((e) => { m.innerHTML = `<p class="sub">${ESC(e.message)}</p>`; });
    },
  };
})();
