// Module Analytics: the screen. The text tabs, and the modules built from Nucleus's own construction and read by Claude:
// like for like and families (drawings from web/draw.js).
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (n) => Number(n || 0).toLocaleString('en-IN');
  const pct = (x) => `${(x * 100).toFixed(x > 0 && x < 0.01 ? 1 : 0)}%`;
  const api = async (p) => { const r = await fetch(p); const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status); return j; };
  const mm = (a) => (a[0] === a[1] ? `${num(a[0])}` : `${num(a[0])} to ${num(a[1])}`);
  let tab = 'overview', dims = [];
  const state = { dim: 'type', status: 'live', q: '', group: 'all', mstatus: 'live', mdim: '', mval: '' };

  function setTab(t) {
    tab = t;
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    try { history.replaceState(null, '', `#${t}`); } catch {}
    ({ overview, find, compare, modules, twins, structures, utilisation, qc, accessories, dump })[t]().catch((e) => { $('#main').innerHTML = `<p class="note">${esc(e.message)}</p>`; });
  }
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setTab(b.dataset.t); });
  // the build checks sit off the main bar (PD, 26 Nov 2026), behind a small link at the top
  $('#go-qc').addEventListener('click', () => setTab('qc'));
  // on the deployed build, a way to sign out
  api('/api/health').then((h) => { if (h.signedIn) $('#go-qc').insertAdjacentHTML('afterend', ' <a class="link" href="/__logout" style="font-size:12px">Sign out</a>'); }).catch(() => {});

  // what each card counts, shown on its info icon (PD, 26 Nov 2026: "definitions ... with info icons for most of the cards")
  const DEFS = [
    [/^modules in the dump/, 'Every row of Nucleus\'s module table (cabinetsubtypes) in the dump, whatever its status.'],
    [/^live \(enabled/, 'Enabled in Nucleus and not past its end date on the day of the dump (6 Nov 2026).'],
    [/^disabled/, 'Switched off in Nucleus (its enabled flag is off).'],
    [/^past their end date/, 'Still enabled, but its end date in Nucleus is before the day of the dump.'],
    [/priced/, 'Live modules that at least one product carries a markup for, in at least one city (variantmarkups). Only whether it is priced is read, never the value.'],
    [/same name/, 'Live DesignCafe modules whose name, with the DC mark taken off, matches a HomeLane module\'s name (V2\'s own rule). A first cut by name only; the Like for like tab compares how they are built.'],
    [/SKU Creator V2/, 'HomeLane modules that SKU Creator V2\'s Nucleus ingest of 7 Nov 2026 took into its catalogue.'],
    [/median widest/, 'The middle value of each live module\'s largest allowed width, per brand.'],
    [/taken apart by V2/, 'Modules built part by part by SKU Creator V2\'s library-module generator from their Nucleus rows, then drilled and checked.'],
    [/^pass every check/, 'Built at its typical, least and most size, passed V2\'s model rules and drilling review, and its panels match Nucleus\'s.'],
    [/^pass with warnings/, 'Built and passed, with something worth a look (for example a blind panel left open).'],
    [/^with errors/, 'Failed at least one check: a size it cannot build at, a drilling clash, or panels that differ from Nucleus\'s.'],
    [/^holes drilled/, 'Every hole V2\'s drilling rules put in the taken-apart modules: joints, dowels, hinge cups, shelf pins, runners and handles.'],
    [/cut exactly/, 'Modules whose cut list from V2 matches Nucleus\'s own panels in count and size.'],
    [/^units that are the same/, 'One carcass (the same family), the same inside, the same fronts (each the same kind, within 20 mm), opened the same way, and sizes that overlap.'],
    [/partly similar/, 'No same unit on the other side, but one that differs in at most 2 of: carcass, inside, fronts, opening and sizes.'],
    [/^standalone/, 'Nothing on the other side that close: the nearest differs in more than 2 of carcass, inside, fronts, opening and sizes.'],
    [/^not compared/, 'Modules with no construction in Nucleus to build them from, so they cannot be compared.'],
    [/^distinct structures/, 'Groups of live modules whose box (sides, back, bottom, top, rails) matches panel for panel within 20 mm at the kind\'s typical size. Shelves, partitions, drawer boxes and the plinth are left out; sizes need not match.'],
    [/^structures in both brands/, 'Structures that at least one HomeLane and one DesignCafe module are built on.'],
    [/^structures only in HomeLane/, 'Structures no DesignCafe module is built on.'],
    [/^structures only in DesignCafe/, 'Structures no HomeLane module is built on.'],
    [/^distinct facades/, 'Each Nucleus front type (PS, DF, FL, GPRPS ...) used on a live module: a shutter, drawer front, filler, lift-up or glass piece, counted once whatever its size.'],
    [/that reached (handover|production)/, 'Live modules at least one home had in its quote when it reached this brand\'s last recorded stage in the year. High: 1% or more of that brand\'s homes at that stage; Medium: 0.1% to 1%; Low: under 0.1%.'],
    [/quoted, never reached/, 'Live modules some home quoted in the year, but no home reached the last stage with it.'],
    [/no home quoted/, 'Live modules that no home of this brand had in a quote in the year: candidates to close.'],
    [/not live in Nucleus still/, 'Modules disabled or past their end date in the dump that homes still reached the last stage with: older versions quoted before they ended.'],
    [/groups of modules built alike/, 'Modules Claude read as built the same way: same kind, same carcass, the same fronts fitted the same way, sizes that overlap.'],
  ];
  const card = (n, l, split, def = DEFS.find(([re]) => re.test(String(l)))?.[1]) => `<div class="card"><div class="n">${n}</div><div class="l">${l}${def ? ` <span class="info" tabindex="0" role="img" aria-label="${esc(def)}" data-def="${esc(def)}">i</span>` : ''}</div>${split ? `<div class="split">${split}</div>` : ''}</div>`;
  // where a page's numbers come from, in small type (PD: "clearly mention which tables they are picked from")
  const srcline = (t) => `<p class="srcline"><b>Source:</b> ${t}</p>`;
  const hd = (o) => `<span class="hl">HomeLane ${num(o.HomeLane)}</span> · <span class="dc">DesignCafe ${num(o.DesignCafe)}</span>${o.Other ? ` · <span class="ot">other ${num(o.Other)}</span>` : ''}`;

  async function overview() {
    const s = await api('/api/summary');
    $('#src').textContent = `${s.source}, dumped ${s.dumped}`;
    const live = s.live.HomeLane + s.live.DesignCafe + s.live.Other;
    let h = `<div class="cards">
      ${card(num(s.total), 'modules in the dump', hd(s.all))}
      ${card(num(live), 'live (enabled, not ended)', hd(s.live))}
      ${card(num(s.disabled.HomeLane + s.disabled.DesignCafe + s.disabled.Other), 'disabled', hd(s.disabled))}
      ${card(num(s.ended.HomeLane + s.ended.DesignCafe + s.ended.Other), 'past their end date', hd(s.ended))}
      ${card(num(s.priced.HomeLane), 'live HomeLane modules priced (a product\'s markup in some city)', `<span class="dc">DesignCafe: ${num(s.priced.DesignCafe)} (no markups in this dump)</span>`)}
      ${card(num(s.twins.withHomeLaneTwin), 'live DesignCafe modules with a HomeLane module of the same name', `<span class="dc">${num(s.twins.designCafeOnly)} DesignCafe only</span>`)}
      ${card(num(s.inV2), 'HomeLane modules taken into SKU Creator V2 at the ingest (7 Nov 2026)', '')}
      ${card(`${num(s.sizeRange.HomeLane.medianMaxWidth)} / ${num(s.sizeRange.DesignCafe.medianMaxWidth)} mm`, 'median widest size, HomeLane / DesignCafe (live)', '')}
    </div>`;
    h += `<p class="note">A module is a row of Nucleus's module table (cabinetsubtypes). Its brand list decides HomeLane or DesignCafe: no module carries both. HomeLane's are often sold under its other brands too (Luxe, Dealer, HL Value, Doowup, Brigade). The twin match is by name with DesignCafe's DC mark taken off, V2's own rule, so it is a first cut. The splits below and on Compare count live modules.</p>`;
    const want = ['kind', 'line', 'brands', 'v2'];
    const bs = await Promise.all(want.map((k) => api(`/api/breakdown?dim=${k}&status=live`)));
    h += `<div class="cols2">${bs.map((b) => `<div><h2>${esc(b.label)}</h2>${table(b, 8, true)}</div>`).join('')}</div>`;
    h += srcline('Nucleus config dump, as SKU Creator V2 staged it (preprod, 6 Nov 2026): cabinetsubtypes (the modules, their brands, status and dates), cabinettypes, cabinetsubtypesizes, cabinetconstructiontypes, cabinetshuttertypes, shuttersubtypes, shuttercombinations, products, cities and citymodules; variantmarkups for whether a module is priced (never the value). V2\'s ingest decisions from SKU Creator V2\'s own store.');
    $('#main').innerHTML = h;
    bindMore();
  }

  function table(b, limit, fit = false) {
    const rows = limit ? b.rows.slice(0, limit) : b.rows;
    return `<div class="wrap"><table${fit ? ' class="fit"' : ''}><thead><tr><th>${esc(b.label)}</th><th class="num hl">HomeLane</th><th class="num hl">share</th><th class="num dc">DesignCafe</th><th class="num dc">share</th>${b.totals.Other ? '<th class="num">Other</th>' : ''}<th class="num">Total</th></tr></thead><tbody>
      ${rows.map((r) => `<tr class="click" data-dim="${esc(b.key)}" data-val="${esc(r.value)}"><td>${esc(r.value)}</td><td class="num">${num(r.HomeLane)}</td><td class="num">${pct(r.share.HomeLane)}</td><td class="num">${num(r.DesignCafe)}</td><td class="num">${pct(r.share.DesignCafe)}</td>${b.totals.Other ? `<td class="num">${num(r.Other)}</td>` : ''}<td class="num">${num(r.total)}</td></tr>`).join('')}
      </tbody></table></div>${limit && b.rows.length > limit ? `<div class="more"><button class="link" data-goto="${esc(b.key)}">All ${b.rows.length} on Compare</button></div>` : ''}
      <p class="note">${b.multi ? 'A module can have several of these, so the column adds to more than the modules. ' : ''}Share is of the brand's own ${state.status === 'all' ? '' : 'live '}modules. Click a row for its modules.</p>`;
  }
  function bindMore() {
    document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => { state.dim = b.dataset.goto; setTab('compare'); }));
    document.querySelectorAll('tr[data-dim]').forEach((tr) => tr.addEventListener('click', () => { Object.assign(state, { mdim: tr.dataset.dim, mval: tr.dataset.val, mstatus: state.status || 'live', group: 'all', q: '' }); setTab('modules'); }));
  }

  async function compare() {
    if (!dims.length) dims = await api('/api/dimensions');
    const b = await api(`/api/breakdown?dim=${encodeURIComponent(state.dim)}&status=${state.status}`);
    $('#main').innerHTML = `<div class="bar"><label>Split by <select id="dim">${dims.map((d) => `<option value="${d.key}" ${d.key === state.dim ? 'selected' : ''}>${esc(d.label)}</option>`).join('')}</select></label>
      <label>Modules <select id="st"><option value="live">Live</option><option value="all">All</option><option value="disabled">Disabled</option><option value="ended">Ended</option></select></label>
      <span class="note">${b.rows.length} values · <span class="hl">HomeLane ${num(b.totals.HomeLane)}</span> · <span class="dc">DesignCafe ${num(b.totals.DesignCafe)}</span> modules</span></div>${table(b)}`;
    $('#st').value = state.status;
    $('#dim').addEventListener('change', (e) => { state.dim = e.target.value; compare(); });
    $('#st').addEventListener('change', (e) => { state.status = e.target.value; compare(); });
    bindMore();
  }

  // ---------- Modules: cards with the unit drawn in 2D or 3D, grouped and filtered by family ----------
  // PD, 26 Nov 2026: "make the modules tab visual ... filtering them by families ... default all selected ... do the
  // family-based grouping in the modules tab itself". A family is one carcass from Nucleus's own panel formulas and plinth;
  // its cards are its front sets. Every family starts selected.
  Object.assign(state, { view: '2D', fams: null, famq: '' });
  let mod = null; // the last /api/modules answer
  const thumbs = new Map(); // `${view}:${id}` -> html
  async function modules() {
    if (!dims.length) dims = await api('/api/dimensions');
    const p = new URLSearchParams({ q: state.q, group: state.group, status: state.mstatus, dim: state.mdim, value: state.mval, limit: 6000 });
    mod = await api(`/api/modules?${p}`);
    const dl = dims.find((d) => d.key === state.mdim);
    $('#main').innerHTML = `<div class="mlayout"><aside class="fampane">
        <div class="famtop"><b>Families</b><span class="note">${num(mod.families.length)}</span></div>
        <input id="famq" placeholder="Find a family" value="${esc(state.famq)}">
        <label class="famrow famall"><input type="checkbox" id="famAll"><span>All families</span><span class="n">${num(mod.total)}</span></label>
        <div id="famlist"></div>
        <p class="note">A family is one carcass: the same kind and plinth, overlapping sizes, and a box (sides, top, bottom, back) that matches panel for panel within 20 mm at the kind's typical size. Shelves, partitions and drawer boxes go with the fronts, as the set each card shows. Click a name to see that family alone.</p>
      </aside><section class="mright">
      <div class="bar"><input id="q" placeholder="Search name, remarks or type" value="${esc(state.q)}">
        <select id="g"><option value="all">Both brands</option><option>HomeLane</option><option>DesignCafe</option><option>Other</option></select>
        <select id="ms"><option value="live">Live</option><option value="all">All</option><option value="disabled">Disabled</option><option value="ended">Ended</option></select>
        <span class="seg" id="vw"><button data-v="2D">2D</button><button data-v="3D">3D</button></span>
        ${dl ? `<span class="pill">${esc(dl.label)}: ${esc(state.mval)} <button class="link" id="clr">clear</button></span>` : ''}
        <span class="note" id="mcount"></span></div>
      <div id="cards"></div></section></div>`;
    $('#g').value = state.group; $('#ms').value = state.mstatus;
    let t; $('#q').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { state.q = e.target.value; modules().then(() => { const i = $('#q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }); }, 250); });
    $('#g').addEventListener('change', (e) => { state.group = e.target.value; modules(); });
    $('#ms').addEventListener('change', (e) => { state.mstatus = e.target.value; modules(); });
    $('#clr')?.addEventListener('click', () => { state.mdim = ''; state.mval = ''; modules(); });
    $('#vw').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.view = b.dataset.v; cards(); });
    $('#famq').addEventListener('input', (e) => { state.famq = e.target.value; famList(); });
    $('#famAll').addEventListener('change', (e) => { state.fams = e.target.checked ? null : new Set(); famList(); cards(); });
    famList(); cards();
  }
  const famOn = (id) => !state.fams || state.fams.has(id);
  function famList() {
    const q = state.famq.trim().toLowerCase();
    const shown = mod.families.filter((f) => !q || f.label.toLowerCase().includes(q));
    $('#famAll').checked = !state.fams;
    $('#famAll').indeterminate = !!state.fams && state.fams.size > 0;
    $('#famlist').innerHTML = shown.slice(0, 400).map((f) => `<label class="famrow"><input type="checkbox" data-f="${f.id}" ${famOn(f.id) ? 'checked' : ''}><button class="link fname" data-only="${f.id}" title="${esc(f.label)}">${esc(f.label)}</button><span class="n">${num(f.n)}</span></label>`).join('')
      + (shown.length > 400 ? `<p class="note">${num(shown.length - 400)} more: find them by name.</p>` : '');
    $('#famlist').querySelectorAll('input[data-f]').forEach((c) => c.addEventListener('change', () => {
      const id = Number(c.dataset.f);
      if (!state.fams) state.fams = new Set(mod.families.map((f) => f.id));
      c.checked ? state.fams.add(id) : state.fams.delete(id);
      if (state.fams.size === mod.families.length) state.fams = null;
      famList(); cards();
    }));
    $('#famlist').querySelectorAll('[data-only]').forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); state.fams = new Set([Number(b.dataset.only)]); famList(); cards(); }));
  }
  let pageFams = 0, io = null;
  function cards(more = false) {
    document.querySelectorAll('#vw button').forEach((b) => b.classList.toggle('on', b.dataset.v === state.view));
    const fams = mod.families.filter((f) => famOn(f.id));
    const by = new Map(fams.map((f) => [f.id, []]));
    for (const m of mod.rows) by.get(m.fam)?.push(m);
    const n = fams.reduce((s, f) => s + by.get(f.id).length, 0);
    $('#mcount').textContent = `${num(n)} modules in ${num(fams.length)} famil${fams.length === 1 ? 'y' : 'ies'}`;
    // as many families as make about 300 cards, then a button for the next
    if (!more) pageFams = 0;
    let end = pageFams, shown = 0;
    while (end < fams.length && (shown < 300 || end === pageFams)) shown += by.get(fams[end++].id).length;
    const html = fams.slice(pageFams, end).map((f) => {
      const ms = by.get(f.id).sort((a, b) => a.front.localeCompare(b.front) || a.name.localeCompare(b.name));
      return `<div class="fgroup"><div class="fhead"><b>${esc(f.label)}</b><span class="note">${num(f.n)} module${f.n > 1 ? 's' : ''} · ${num(f.fronts)} set${f.fronts > 1 ? 's' : ''} of fronts${f.carcasses > 1 ? ` · ${num(f.carcasses)} near-identical carcasses merged` : ''}${f.plinth && !(f.plinth === 'no plinth' && /wall|loft|suspended/i.test(f.kind)) ? ` · ${esc(f.plinth)}` : ''}${f.size ? ` · drawn at ${f.size.W} x ${f.size.H} x ${f.size.D} mm` : ''} · ${f.HomeLane ? `<span class="hl">HomeLane ${num(f.HomeLane)}</span>` : ''}${f.HomeLane && f.DesignCafe ? ' · ' : ''}${f.DesignCafe ? `<span class="dc">DesignCafe ${num(f.DesignCafe)}</span>` : ''}</span></div>
        <div class="mgrid">${ms.map((m) => `<button class="mcard" data-id="${m.id}"><div class="thumb" data-id="${m.id}">${thumbs.get(`${state.view}:${m.id}`) ?? '<span class="note">…</span>'}</div>
          <div class="mname"><b>${esc(m.name)}</b> <span class="pill ${m.group}">${m.group === 'DesignCafe' ? 'DC' : m.group === 'HomeLane' ? 'HL' : esc(m.group)}</span>${m.status !== 'live' ? ` <span class="pill">${m.status}</span>` : ''}</div>
          <div class="mmeta">${esc(m.remarks || m.type)}</div><div class="mmeta">${mm(m.w)} wide</div></button>`).join('')}</div></div>`;
    }).join('');
    const box = $('#cards');
    if (more) { box.querySelector('.morefams')?.remove(); box.insertAdjacentHTML('beforeend', html); } else box.innerHTML = html || '<p class="note">No family selected. Tick All families, or a family on the left.</p>';
    pageFams = end;
    if (end < fams.length) { box.insertAdjacentHTML('beforeend', `<button class="morefams">Show the next families (${num(fams.length - end)} more)</button>`); box.querySelector('.morefams').addEventListener('click', () => cards(true)); }
    box.querySelectorAll('.mcard:not([data-b])').forEach((c) => { c.dataset.b = 1; c.addEventListener('click', () => detail(c.dataset.id)); });
    observeThumbs(box);
  }
  function observeThumbs(root) {
    io?.disconnect();
    io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); want(e.target.dataset.id); } }, { rootMargin: '300px' });
    root.querySelectorAll('.thumb').forEach((t) => { if (!thumbs.has(`${state.view}:${t.dataset.id}`)) io.observe(t); });
  }
  const thumb = (id) => `<div class="thumb" data-id="${id}">${thumbs.get(`${state.view}:${id}`) ?? '<span class="note">…</span>'}</div>`;
  // the pictures, drawn when a card comes into view: 2D in batches from the construction, 3D one by one from V2's parts
  let q2 = new Set(), t2 = 0, q3 = [], busy3 = 0;
  const put = (key, id, html) => { thumbs.set(key, html); if (key.startsWith(state.view)) document.querySelectorAll(`.thumb[data-id="${id}"]`).forEach((t) => (t.innerHTML = html)); };
  function want(id) {
    if (state.view === '2D') { q2.add(id); clearTimeout(t2); t2 = setTimeout(flush2, 60); } else { q3.push(id); pump3(); }
  }
  async function flush2() {
    const ids = [...q2].slice(0, 200); ids.forEach((i) => q2.delete(i));
    if (!ids.length) return;
    const j = await api(`/api/thumbs?ids=${ids.join(',')}`).catch(() => ({}));
    for (const id of ids) put(`2D:${id}`, id, j[id] && (j[id].panels.length || j[id].fronts.length) ? drawModule(j[id], { box: 180, only: 'front' }) : '<span class="note">Nothing in Nucleus to draw</span>');
    if (q2.size) flush2();
  }
  async function pump3() {
    while (busy3 < 4 && q3.length) {
      const id = q3.shift(); busy3++;
      (async () => {
        let html = '<span class="note">Not taken apart</span>';
        try {
          const d = await api(`/api/parts/${id}`);
          if (!window.snapModule) await new Promise((r) => window.addEventListener('fly-ready', r, { once: true }));
          const url = window.snapModule(d, 320, 240);
          if (url) html = `<img alt="" src="${url}">`;
        } catch {}
        put(`3D:${id}`, id, html);
      })().finally(() => { busy3--; pump3(); });
    }
  }

  async function detail(id) {
    const box = openDrawer();
    box.innerHTML = '<p class="note">Opening…</p>';
    const m = await api(`/api/modules/${id}`);
    const yn = (b) => (b ? 'yes' : 'no');
    const s = m.size, c = m.construction;
    const tag = (f) => (f.listed === 'kit' ? '<span class="tag kit">in Nucleus\'s kit</span>' : f.listed === 'accessories' ? '<span class="tag acc">in its Nucleus accessories</span>' : f.basis === 'rule' ? '<span class="tag rule">by rule, not stated in Nucleus</span>' : '<span class="tag kit">Nucleus</span>');
    const accBy = {};
    for (const a of m.accessoryRows ?? []) (accBy[a.kind] ??= []).push(a);
    const fitsHtml = `<div class="panel"><h2 style="margin-top:0">Fittings and accessories</h2>
      <h3>Fittings it needs</h3>${m.fittings?.length ? `<ul class="fit-list">${m.fittings.map((f) => `<li><b>${esc(f.fitting)}</b>: ${esc(f.need)}${tag(f)}</li>`).join('')}</ul>` : '<p class="note">None worked out: it has no fronts or box in Nucleus.</p>'}
      <p class="note">By rule: what any carpenter fits to these fronts and this box (hinges by shutter height are the makers' usual guidance, so typical, not Nucleus's). Each line says whether Nucleus lists it for this module.</p>
      <h3>Accessories it can take in Nucleus (${num((m.accessoryRows ?? []).length)})</h3>
      ${Object.keys(accBy).length ? Object.entries(accBy).sort((x, y) => y[1].length - x[1].length).map(([k, list]) => `<p><b>${esc(k)}</b> (${list.length}): ${list.map((a) => `<button class="link" data-acc="${a.id}">${esc(a.name)}</button>${a.make ? ` <span class="note">${esc(a.make)}</span>` : ''}${a.enabled ? '' : ' <span class="note">(disabled)</span>'}`).join(', ')}</p>`).join('') : `<p class="note">None linked in Nucleus${m.accessories?.max ? `, though the module allows ${m.accessories.min} to ${m.accessories.max}` : ''}.</p>`}
      <h3>Hardware in Nucleus's kit for it (${num((m.nucleusKit ?? []).length)})</h3>
      ${m.nucleusKit?.length ? `<table class="fit"><tr><th>Part</th><th>Make</th><th>Category</th><th>Qty</th></tr>${m.nucleusKit.map((h) => `<tr><td>${esc(h.name)}</td><td>${esc(h.make ?? '')}</td><td>${esc(h.category ?? '')}${h.fitting ? ` <span class="note">(${esc(h.fitting)})</span>` : ''}</td><td>${h.qty ?? ''}${h.formula ? ` <span class="note">${esc(h.formula)}</span>` : ''}</td></tr>`).join('')}</table>` : '<p class="note">No hardware kit on its construction in Nucleus.</p>'}
      ${m.handleRows?.length ? `<p><b>Handles in Nucleus:</b> ${m.handleRows.map((h) => esc(`${h.name}${h.make ? ` (${h.make})` : ''}`)).join(', ')}</p>` : ''}
      <p class="srcline"><b>Source:</b> acccabinets, accessories, cabinetconstructiontypehardwares, subassemblies, shuttersubtypehardware, hardwares (names and makes only)</p></div>`;
    const facts = `${m.description ? `<div class="panel"><h2 style="margin-top:0">In words</h2><p class="words">${esc(m.description)}</p></div>` : ''}${fitsHtml}<div class="panel"><h2 style="margin-top:0">The module in Nucleus</h2>
      <div class="cols"><dl>
        <dt>Nucleus id</dt><dd>${m.id}</dd><dt>Remarks</dt><dd>${esc(m.remarks) || '(none)'}${m.more ? `; ${esc(m.more)}` : ''}</dd>
        <dt>Sold under</dt><dd>${esc(m.brands.join(', '))}</dd><dt>Product line</dt><dd>${esc(m.line)}</dd>
        <dt>Type</dt><dd>${esc(m.type)} (${esc(m.kind)})</dd><dt>Category</dt><dd>${esc(m.category ?? '(not mapped)')}${m.subcategory ? `, ${esc(m.subcategory)}` : ''}</dd>
        <dt>Shutters</dt><dd>${esc(m.shutters)}${m.shutterSubtype && m.shutterSubtype !== '(none)' ? ` (${esc(m.shutterSubtype)})` : ''}</dd>
        <dt>Construction</dt><dd>${c ? `${esc(c.name)}${c.wardrobe ? '; a wardrobe' : ''}${c.sliding ? ', sliding' : ''}${c.sections ? `; ${c.sections} sections` : ''}${c.filler ? '; a filler' : ''}` : '(none)'}</dd>
        <dt>Used as</dt><dd>${esc(m.uses.join(', ') || '(none)')}</dd><dt>Features</dt><dd>${esc(m.features.join(', ') || '(none)')}</dd>
        <dt>Accessories</dt><dd>${m.accessories.max ? `${m.accessories.min} to ${m.accessories.max}` : 'none'}</dd>${m.skirt ? `<dt>Skirting height</dt><dd>${esc(m.skirt)} mm</dd>` : ''}
      </dl><dl>
        <dt>Width</dt><dd>${mm(s.w)} mm${s.free.w ? `, any width in ${s.step.w} mm steps` : ', set widths only'}</dd>
        <dt>Height</dt><dd>${mm(s.h)} mm${s.free.h ? `, any height in ${s.step.h} mm steps` : ', set heights only'}</dd>
        <dt>Depth</dt><dd>${mm(s.d)} mm${s.free.d ? `, any depth in ${s.step.d} mm steps` : ', set depths only'}</dd>
        <dt>Standard sizes</dt><dd>${num(s.standard)} listed, ${num(s.widthCount)} widths${s.widths.length ? `: ${s.widths.slice(0, 30).join(', ')}${s.widthCount > 30 ? ' …' : ''}` : ''}</dd>
        <dt>Priced</dt><dd>${m.pricedCities ? `in ${m.pricedCities} cities, by ${esc(m.pricedBy.join(', '))}` : 'no markup in this dump'}</dd>
        <dt>City switches</dt><dd>${m.cities.length ? esc(m.cities.join(', ')) : 'none (no city-by-city switch)'}</dd>
        <dt>Dates</dt><dd>created ${esc(m.created ?? '?')}, changed ${esc(m.modified ?? '?')}${m.start ? `, from ${esc(m.start)}` : ''}${m.end ? `, ends ${esc(m.end)}` : ''}</dd>
        <dt>V2 ingest</dt><dd>${m.v2 ? `${esc(m.v2.fate)}${m.v2.rule && m.v2.rule !== m.v2.fate ? ` (${esc(m.v2.rule)})` : ''}${m.v2.detail ? `: ${esc(m.v2.detail)}` : ''}` : '(no decision)'}</dd>
        <dt>${m.group === 'DesignCafe' ? 'HomeLane twin' : 'DesignCafe twin'}</dt><dd>${m.twins.length ? m.twins.map((t) => `<button class="link" data-id="${t.id}">${esc(t.name)}</button> (${t.status})`).join(', ') : 'none by name'}</dd>
      </dl></div></div>`;
    const [apart, build] = await Promise.all([apartHtml(id), buildHtml(id)]);
    // the 3D fly-by first, then the facts, then the drawing and Claude's reading, all in a panel over the page
    box.innerHTML = `<div class="dhead"><h2>${esc(m.name)} <span class="pill ${m.group}">${m.group}</span> <span class="pill ${m.status}">${m.status}</span></h2><button class="dclose" aria-label="Close">Close ✕</button></div>
      <div class="panel" id="apart">${apart}</div>${facts}<div class="panel" id="build">${build}</div>`;
    box.scrollTop = 0;
    box.querySelector('.dclose').addEventListener('click', closeDrawer);
    box.querySelectorAll('button[data-id]').forEach((b) => b.addEventListener('click', () => detail(b.dataset.id)));
    box.querySelectorAll('button[data-acc]').forEach((b) => b.addEventListener('click', () => accDetail(b.dataset.acc)));
    startFly(id);
  }
  // ---------- find a module: ask in plain words, get modules back (PD, 16 Dec 2026) ----------
  const chat = [];
  const TRIES = ['3 drawer Gola base unit', 'handleless 2 drawer DesignCafe', 'sink unit 900 wide', 'tall pantry unit', 'wardrobe with external drawers', 'loft over a wardrobe', 'TV unit with drawers', 'puja unit', 'blind corner base unit', 'glass wall unit 2 doors', 'old 2 shutter wall unit'];
  function readLine(a) {
    const out = [a.brand ? a.brand : 'both brands', a.status === 'live' ? 'live only' : a.status === 'notlive' ? 'ended or disabled only' : 'any status'];
    for (const z of a.sizes) out.push(`made at ${num(z.v)} mm ${({ w: 'wide', h: 'high', d: 'deep' })[z.k]}`);
    if (a.words.length) out.push(`words: ${a.words.map((w) => w.replace(/^(\d)(drawer|shutter|flap)$/, '$1 $2')).join(', ')}`);
    return out.join(' · ');
  }
  const hitHtml = (x) => `<button class="hit" data-id="${x.id}">${thumb(x.id)}<div style="min-width:0"><div class="hname">${esc(x.name)} <span class="pill ${x.group}">${x.group}</span> <span class="pill ${x.status}">${x.status}</span></div><div class="mmeta">${esc(x.type)} · ${mm(x.w)} × ${mm(x.h)} × ${mm(x.d)} mm${x.homes ? ` · ${num(x.homes)} homes last year` : ''}${x.missing?.length ? ` · no match for: ${esc(x.missing.join(', '))}` : ''}</div><div class="desc">${esc(x.description)}</div></div></button>`;
  function renderChat() {
    const box = $('#chatlog'); if (!box) return;
    box.innerHTML = chat.map((t, i) => `<div class="turn"><div class="you">${esc(t.q)}</div><div class="ans">${t.error ? `<p class="note">${esc(t.error)}</p>` : !t.r ? `<p class="note">${t.mode === 'chat' ? 'Claude is looking…' : 'Looking…'}</p>` : t.mode === 'chat' ? `
      <div class="words">${esc(t.r.answer || t.r.refused || '')}</div>
      ${t.r.rows?.length ? t.r.rows.map(hitHtml).join('') : ''}
      <div class="read">Claude Haiku · ${t.r.calls ?? 0} steps · $${Number(t.r.cost ?? 0).toFixed(4)} · $${Number(t.r.spent ?? 0).toFixed(2)} of the $${t.r.cap} cap spent</div>` : `
      <div class="read">Read as: ${esc(readLine(t.r.ask))}. ${t.r.total ? `${num(t.r.total)} modules match; the best ${t.r.rows.length}, most homes first among equals.` : 'No module matches all of that. Try fewer words, the other brand, or "old" to include modules no longer live.'}</div>
      ${t.r.rows.map((x) => `<button class="hit" data-id="${x.id}">${thumb(x.id)}<div style="min-width:0"><div class="hname">${esc(x.name)} <span class="pill ${x.group}">${x.group}</span> <span class="pill ${x.status}">${x.status}</span></div><div class="mmeta">${esc(x.type)} · ${mm(x.w)} × ${mm(x.h)} × ${mm(x.d)} mm${x.homes ? ` · ${num(x.homes)} homes last year` : ''}${x.missing.length ? ` · no match for: ${esc(x.missing.join(', '))}` : ''}</div><div class="desc">${esc(x.description)}</div></div></button>`).join('')}`}</div></div>`).join('');
    box.querySelectorAll('button.hit').forEach((b) => b.addEventListener('click', () => detail(b.dataset.id)));
    observeThumbs(box);
  }
  // the chat (Claude Haiku, this Mac only) or the quick search (free, everywhere)
  let chatOn = null, mode = 'search';
  async function ask(text) {
    const q = String(text ?? '').trim(); if (!q) return;
    const t = { q, r: null, mode }; chat.unshift(t); renderChat();
    try {
      if (mode === 'chat') {
        // the conversation so far, oldest first: each earlier chat question, its answer and the modules it gave
        const history = chat.slice(1).filter((x) => x.mode === 'chat' && x.r?.answer).reverse().map((x) => ({ q: x.q, a: x.r.answer, ids: x.r.ids }));
        const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q, history }) });
        const j = await r.json(); if (!r.ok) throw new Error(j.error || r.status);
        t.r = j; if (chatOn) chatOn.spent = j.spent;
      } else t.r = await api(`/api/search?q=${encodeURIComponent(q)}&limit=12`);
    } catch (e) { t.error = e.message; }
    renderChat(); modeBar();
  }
  function modeBar() {
    const el = $('#modes'); if (!el) return;
    if (!chatOn?.on) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="seg"><button type="button" data-mode="chat" class="${mode === 'chat' ? 'on' : ''}">Chat (Claude Haiku)</button><button type="button" data-mode="search" class="${mode === 'search' ? 'on' : ''}">Quick search (free)</button></div>
      <span class="note">${mode === 'chat' ? `Ask follow-ups; it remembers this conversation. $${Number(chatOn.spent).toFixed(2)} of $${chatOn.cap} spent. This Mac only.` : 'Word match over every module\'s description; no Claude.'}</span>
      ${chat.length ? '<button type="button" class="link" id="newchat">New conversation</button>' : ''}`;
    el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; modeBar(); $('#askq').focus(); }));
    $('#newchat')?.addEventListener('click', () => { chat.length = 0; renderChat(); modeBar(); });
  }
  async function find() {
    state.view ??= '2D';
    $('#main').innerHTML = `<div class="chat">
      <p class="note">Ask for a module the way you would describe it: what it is, how it opens, how many drawers or doors, the brand, a size. Every module in the Nucleus dump has a description written from its own data (what Nucleus, its construction, last year's quotes and the build check say), and the answer is the modules that fit best. Nothing is sent outside this tool.</p>
      <div class="bar" id="modes"></div>
      <form class="ask" id="askf"><input id="askq" placeholder="For example: 3 drawer Gola base unit, 600 wide" autocomplete="off" aria-label="Ask for a module"><button>Find</button></form>
      <div class="tries">${TRIES.map((x) => `<button type="button" data-try="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <div id="chatlog"></div>
      ${srcline('module descriptions written by code from each module\'s Nucleus row, its construction, last year\'s quotes and its build check (src/describe.mjs); search over the code, Nucleus remarks, type, uses and description (src/search.mjs)')}</div>`;
    $('#askf').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#askq').value; $('#askq').value = ''; ask(v); });
    document.querySelectorAll('[data-try]').forEach((b) => b.addEventListener('click', () => ask(b.dataset.try)));
    renderChat();
    $('#askq').focus();
    if (chatOn === null) { chatOn = await api('/api/chat/status').catch(() => ({ on: false })); if (chatOn.on) mode = 'chat'; }
    modeBar();
  }

  // a module opens in a panel that slides in from the side, over the list, so nothing needs scrolling to reach it
  function openDrawer() {
    if (!$('#scrim')) {
      document.body.insertAdjacentHTML('beforeend', '<div id="scrim"></div><aside id="detail" aria-label="Module"></aside>');
      $('#scrim').addEventListener('click', closeDrawer);
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('drawer')) closeDrawer(); });
    }
    flyView?.dispose?.(); flyView = null; flyPair.forEach((v) => v?.dispose?.()); flyPair = [];
    document.body.classList.add('drawer');
    return $('#detail');
  }
  function closeDrawer() {
    flyView?.dispose?.(); flyView = null; flyPair.forEach((v) => v?.dispose?.()); flyPair = [];
    document.body.classList.remove('drawer');
  }

  // ---------- taken apart by V2's generator: 3D, panels, drilling, QC ----------
  let flyData = null, flyView = null, flyPair = [];
  const HOLE_KEY = [['joint cam', '#d2452f', 'joint cam and bolt'], ['dowel', '#2f6fd2', 'dowel'], ['hinge cup', '#8a2fd2', 'hinge'], ['shelf pin', '#2f9a4a', 'shelf pin'], ['runner', '#d28a2f', 'runner'], ['handle', '#222', 'handle']];
  async function apartHtml(id) {
    let d;
    try { d = await api(`/api/parts/${id}`); } catch (e) { return `<p class="note">${esc(e.message)}</p>`; }
    flyData = d;
    const q = d.qc;
    const verdict = !q ? '' : q.status === 'pass' ? '<span class="ok">passes every check</span>' : q.status === 'warn' ? `<span class="meh">passes, with ${q.warnings.length} warning${q.warnings.length > 1 ? 's' : ''}</span>` : `<span class="bad">${q.errors.length} error${q.errors.length > 1 ? 's' : ''}</span>`;
    if (!d.parts) return `<h2 style="margin-top:0">Taken apart</h2><p>${verdict}</p><ul class="plain">${q.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`;
    const dr = d.drilling, holes = dr.panels.reduce((s, p) => s + p.ops.length, 0);
    const cut = d.parts.filter((p) => p.cut && p.cut.group !== 'hardware');
    const hw = d.parts.filter((p) => p.cut && p.cut.group === 'hardware');
    const count = (xs) => Object.entries(xs.reduce((m, x) => ((m[x] = (m[x] || 0) + 1), m), {})).map(([k, n]) => `${n} ${esc(k)}`).join(', ');
    const sz = (p) => p.size.map((x) => Math.round(x)).join(' x ');
    return `<h2 style="margin-top:0">Taken apart, as V2 builds it</h2>
      <p>${d.parts.length} parts at ${d.size.W} x ${d.size.H} x ${d.size.D} mm: ${cut.length} cut panels, ${hw.length} pieces of hardware; ${dr.panels.length} panels drilled, ${num(holes)} holes, ${dr.hinges} hinges. QC: ${verdict}.</p>
      <div class="flybar"><button data-fly="fly">Fly by</button><button data-view="front">Front</button><button data-view="side">Side</button><button data-view="top">Top</button><button data-view="corner">Corner</button>
        <label>Apart <input type="range" id="explode" min="0" max="100" value="0"></label>
        <label><input type="checkbox" data-show="holes" checked> Holes</label><label><input type="checkbox" data-show="fronts" checked> Fronts</label><label><input type="checkbox" data-show="hardware" checked> Hardware</label></div>
      <div class="fly" id="fly"></div>
      <div class="key">${HOLE_KEY.map(([, c, l]) => `<span><i style="background:${c}"></i>${l}</span>`).join('')}<span>Drag to turn, wheel to zoom, click a part.</span></div>
      <div class="pick" id="pick"></div>
      ${q.errors.length || q.warnings.length ? `<h2>QC findings</h2><ul class="plain">${q.errors.map((e) => `<li class="bad">${esc(e)}</li>`).join('')}${q.warnings.map((e) => `<li class="meh">${esc(e)}</li>`).join('')}</ul>` : ''}
      <div class="cols"><div><h2>Drilled panels (${dr.panels.length})</h2><div class="wrap"><table><thead><tr><th>Panel</th><th class="num">Size, mm</th><th>Holes</th></tr></thead><tbody>
        ${dr.panels.map((p) => `<tr><td>${esc(p.ref)}</td><td class="num">${Math.round(p.length)} x ${Math.round(p.width)} x ${p.thickness}</td><td>${count(p.ops.map((o) => o[0]))}</td></tr>`).join('')}</tbody></table></div></div>
      <div><h2>Cut list (${cut.length})</h2><div class="wrap"><table><thead><tr><th>Part</th><th>Group</th><th class="num">Size, mm</th><th>Edging, grain</th></tr></thead><tbody>
        ${cut.map((p) => `<tr><td>${esc(p.cut.name)}</td><td>${esc(p.cut.group)}</td><td class="num">${sz(p)}</td><td>${p.cut.band ? Object.entries(p.cut.band).map(([k, v]) => `${v} on ${k}`).join(', ') : ''}${p.cut.grain ? ` · grain ${p.cut.grain}` : ''}</td></tr>`).join('')}</tbody></table></div>
        ${hw.length ? `<p class="note">Hardware: ${count(hw.map((p) => p.cut.name))}</p>` : ''}</div></div>
      <p class="note">Built by V2's library-module generator from the module's Nucleus spec and construction rows, drilled by V2's drilling rules (System 32, cam and dowel joints, hinges, runners, handles). The drilling programs have not been run on a factory machine.${dr.notes?.length ? ` ${esc(dr.notes.join(' '))}` : ''}</p>`;
  }
  function startFly(id) {
    const host = $('#fly');
    if (!host || !flyData?.parts) return;
    const go = () => {
      flyView?.dispose?.();
      flyView = window.flyModule(host, flyData, (x) => {
        $('#pick').innerHTML = !x ? '' : `<b>${esc(x.part.cut?.name ?? x.part.shape)}</b> (${esc(x.part.cut?.group ?? '')}): ${x.part.size.map((v) => Math.round(v)).join(' x ')} mm${x.part.cut?.band ? `, edged ${Object.entries(x.part.cut.band).map(([k, v]) => `${v} on ${k}`).join(', ')}` : ''}${x.part.cut?.grain ? `, grain ${x.part.cut.grain}` : ''}${x.part.cut?.hinge ? `, hinged ${x.part.cut.hinge}` : ''}.
          ${x.drilled ? `${x.drilled.ops.length} holes: ${x.drilled.ops.map((o) => `${esc(o[0])} Ø${o[4]} x ${o[5]} at ${Math.round(o[2])}, ${Math.round(o[3])} (${esc(o[1])})`).join('; ')}` : 'No holes.'}`;
      });
      const bar = $('#apart');
      bar.querySelector('[data-fly]').addEventListener('click', () => flyView.fly());
      bar.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => flyView.view(b.dataset.view)));
      $('#explode').addEventListener('input', (e) => flyView.apart(e.target.value / 100));
      bar.querySelectorAll('[data-show]').forEach((c) => c.addEventListener('change', () => flyView.show(c.dataset.show, c.checked)));
      flyView.fly();
    };
    if (window.flyModule) go(); else window.addEventListener('fly-ready', go, { once: true });
  }

  async function qc() {
    const j = await api('/api/qc');
    const t = j.totals;
    let h = `<div class="cards">${card(num(t.modules), 'modules taken apart by V2\'s generator')}${card(`<span class="ok">${num(t.pass)}</span>`, 'pass every check')}${card(`<span class="meh">${num(t.warn)}</span>`, 'pass with warnings')}${card(`<span class="bad">${num(t.fail)}</span>`, 'with errors')}${card(num(t.holes), 'holes drilled', `on ${num(t.drilled)} panels`)}${card(`${num(t.exact)} of ${num(t.withRows)}`, 'cut exactly as Nucleus\'s own panels')}</div>
      <p class="note">Each module is built by V2's library-module generator from its Nucleus spec and rows, drilled by V2's drilling rules, and checked: it builds at a typical size and at its least and most; V2's model rules; the drilling review; its panels against Nucleus's. QC ran every 200 modules (PD, 25 Nov 2026): a batch stops the run if the code breaks on a module, a rebuild differs, a file doesn't read back, or a new kind of error is on more than 5 modules; each stop was looked at before going on. Click a module for its 3D, panels, drilling and cut list.</p>
      <h2>By brand and status</h2><div class="wrap"><table><thead><tr><th>Brand</th><th>Status</th><th class="num">Pass</th><th class="num">Warnings</th><th class="num">Errors</th></tr></thead><tbody>
      ${j.byBrand.sort((a, b) => a.group.localeCompare(b.group) || a.status.localeCompare(b.status)).map((r) => `<tr><td><span class="pill ${r.group}">${r.group}</span></td><td>${r.status}</td><td class="num">${num(r.pass)}</td><td class="num">${num(r.warn)}</td><td class="num">${num(r.fail)}</td></tr>`).join('')}</tbody></table></div>
      <h2>The errors, by kind</h2><div class="wrap"><table><thead><tr><th>Kind</th><th class="num hl">HomeLane</th><th class="num dc">DesignCafe</th><th class="num">Live</th><th class="num">Modules</th></tr></thead><tbody>
      ${j.kinds.map((k, i) => `<tr><td>${esc(k.kind)}</td><td class="num">${num(k.HomeLane)}</td><td class="num">${num(k.DesignCafe)}</td><td class="num">${num(k.live)}</td><td class="num"><button class="link" data-kind="${i}">${num(k.modules.length)}</button></td></tr>`).join('')}</tbody></table></div><div id="list"></div>
      <h2>QC batches</h2><div class="wrap"><table><thead><tr><th>Batch</th><th>Modules</th><th class="num">Pass</th><th class="num">Warnings</th><th class="num">Errors</th><th class="num">Holes</th><th>Gate</th></tr></thead><tbody>
      ${j.batches.map((b) => `<tr><td>${b.n}</td><td>${b.from + 1} to ${b.to + 1}</td><td class="num">${num(b.pass)}</td><td class="num">${num(b.warn)}</td><td class="num">${num(b.fail)}</td><td class="num">${num(b.holes)}</td><td>${b.gate.pass ? (b.accepted ? 'passed, after its new kinds of error were looked at' : 'passed') : `<span class="bad">stopped: ${esc(b.gate.why.join('; '))}</span>`}</td></tr>`).join('')}</tbody></table></div>`;
    $('#main').innerHTML = h;
    $('#main').querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('click', () => {
      $('#list').innerHTML = `<div class="grp">${modButtons(j.kinds[Number(b.dataset.kind)].modules)}</div>`;
      bindMods($('#list'));
    }));
  }

  // ---------- built from Nucleus's construction, read by Claude ----------
  const words = (s) => String(s).replace(/_/g, ' ');
  async function buildHtml(id, short = false) {
    let b;
    try { b = await api(`/api/build/${id}`); } catch (e) { return `<p class="note">${esc(e.message)}</p>`; }
    const r = b.reading;
    const head = short ? `<h2 style="margin-top:0">${esc(b.module.name)} <span class="pill ${b.module.group}">${b.module.group}</span></h2><p class="note">${esc(b.module.remarks)}</p>` : '<h2 style="margin-top:0">As Nucleus builds it</h2>';
    let h = `${head}${drawModule(b, { box: short ? 200 : 240 })}
      <p class="note">Drawn at ${b.size.W} x ${b.size.H} x ${b.size.D} mm (a typical size for a ${esc(b.module.kind.toLowerCase())} unit, inside its own ranges) from its ${b.panels.length} carcass panels and ${b.fronts.length} fronts${b.legs ? `, on ${b.legs} legs` : ''}. Hover a part for its size.${b.skipped.length ? ` Not drawn: ${esc(b.skipped.join('; '))}.` : ''}</p>`;
    if (!r) return `${h}<p class="note">Not read by Claude yet.</p>`;
    h += `<p><b>${esc(r.summary)}</b></p><dl>
      <dt>Carcass</dt><dd>${esc(r.carcass)}</dd>
      <dt>Fronts</dt><dd>${esc(r.fronts.layout)}${r.fronts.count ? `; ${esc(words(r.fronts_fit))}${r.gap_mm ? `, ${r.gap_mm} mm gaps` : ''}; opening: ${esc(words(r.handle))}` : ''}</dd>
      <dt>What it is</dt><dd>${esc(words(r.role))}</dd>
      ${short ? '' : `<dt>Principles</dt><dd><ul class="plain">${r.principles.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></dd>
      <dt>Looks wrong or unusual</dt><dd>${r.anomalies.length ? `<ul class="plain">${r.anomalies.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : 'nothing'}</dd>`}
      </dl>`;
    if (!short && b.sameConstruction.length) h += `<p class="note">Built exactly the same way (the same panel and front formulas): ${b.sameConstruction.map((x) => `<button class="link" data-id="${x.id}">${esc(x.name)}</button>`).join(', ')}</p>`;
    return h;
  }
  const statusLine = (s) => `<div class="status"><span><b>${num(s.read)}</b> of ${num(s.built)} modules read by Claude</span><span><b>${num(s.readConstructions)}</b> of ${num(s.constructions)} distinct constructions</span><span><b>$${s.spent}</b> spent on ${num(s.calls)} calls (${esc(s.model ?? '')}, V2's key)</span>${s.perConstruction ? `<span>about <b>$${s.perConstruction}</b> a construction</span>` : ''}</div>`;
  const modButtons = (ms) => `<div class="mods">${ms.map((m) => `<button class="${m.group}" data-id="${m.id}" title="${esc(m.remarks)}">${esc(m.name)}</button>`).join('')}</div>`;
  function bindMods(root) {
    root.querySelectorAll('.mods button[data-id]').forEach((b) => b.addEventListener('click', () => detail(b.dataset.id)));
  }

  // ---------- Like for like: DesignCafe against HomeLane, unit by unit (src/sameness.mjs) ----------
  // PD, 26 Nov 2026: this tab is now called Like for like; the Claude-read like-for-like tab was taken out
  // PD, 26 Nov 2026: the units called the same, side by side with a fly-by and the reasons; the partly similar; and the
  // standalone ones with nothing comparable on the other side.
  Object.assign(state, { cmp: 'same', ckind: 'all', cq: '', cbrand: 'all' });
  let cmp = null, cmpShown = 0;
  async function twins() {
    cmp = await api('/api/sameness');
    const c = cmp.counts;
    const hd2 = (o) => `<span class="hl">HomeLane ${num(o.HomeLane)}</span> · <span class="dc">DesignCafe ${num(o.DesignCafe)}</span>`;
    const kinds = [...new Set([...cmp.same, ...cmp.partial, ...cmp.standalone].map((x) => x.kind))].sort();
    $('#main').innerHTML = `<div class="cards">${card(num(c.same.units), 'units that are the same in both brands', hd2(c.same))}${card(num(c.partial.units), 'units partly similar to one on the other side', hd2(c.partial))}${card(num(c.standalone.HomeLane + c.standalone.DesignCafe), 'standalone: nothing comparable on the other side', hd2(c.standalone))}${card(num(c.none.HomeLane + c.none.DesignCafe), 'not compared: nothing in Nucleus to build', hd2(c.none))}</div>
      ${srcline('Nucleus config dump (6 Nov 2026): cabinetsubtypes for the modules; cabinetconstructiontypeassemblies for each carcass\'s panel formulas; cabinetshuttersubtypes, shuttertypes and shuttersubtypedims for the fronts; built at each kind\'s typical size by SKU Creator V2\'s own evaluator (npm run construct).')}<p class="note">Live modules, compared on how Nucleus builds them, at each kind's typical size. <b>The same unit</b>: one carcass (the same family), the same inside, the same fronts (each the same kind, within 20 mm in size and place), opened the same way, and sizes that overlap. <b>Partly similar</b>: no same unit on the other side, but one with the same carcass, or the same fronts and inside on a carcass built differently, differing in at most 2 of carcass, inside, fronts, opening and sizes. <b>Standalone</b>: nothing on the other side that close. Names play no part in the call; the reasons say when the names also match. Click a pair to fly by them side by side.</p>
      <div class="bar"><span class="seg" id="cmpseg"><button data-c="same">The same (${num(c.same.units)})</button><button data-c="partial">Partly similar (${num(c.partial.units)})</button><button data-c="standalone">Standalone (${num(c.standalone.HomeLane + c.standalone.DesignCafe)})</button></span>
        <select id="cb"><option value="all">Both brands</option><option value="HomeLane">HomeLane only</option><option value="DesignCafe">DesignCafe only</option></select>
        <select id="ck"><option value="all">Every kind</option>${kinds.map((k) => `<option>${esc(k)}</option>`).join('')}</select>
        <input id="cq" placeholder="Search a module name" value="${esc(state.cq)}">
        <span class="seg" id="vw"><button data-v="2D">2D</button><button data-v="3D">3D</button></span><span class="note" id="ccount"></span></div>
      <div id="clist"></div>`;
    $('#ck').value = state.ckind; $('#cb').value = state.cbrand;
    $('#cb').addEventListener('change', (e) => { state.cbrand = e.target.value; cmpList(); });
    $('#cmpseg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.cmp = b.dataset.c; cmpList(); } });
    $('#ck').addEventListener('change', (e) => { state.ckind = e.target.value; cmpList(); });
    let t; $('#cq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { state.cq = e.target.value; cmpList(); }, 200); });
    $('#vw').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.view = b.dataset.v; cmpList(); } });
    cmpList();
  }
  const chips = (ms) => `<div class="mods">${ms.map((m) => `<button class="${m.group}" data-id="${m.id}" title="${esc(m.remarks)}">${esc(m.name)}</button>`).join('')}</div>`;
  function cmpList(more = false) {
    document.querySelectorAll('#cmpseg button').forEach((b) => b.classList.toggle('on', b.dataset.c === state.cmp));
    document.querySelectorAll('#vw button').forEach((b) => b.classList.toggle('on', b.dataset.v === state.view));
    const q = state.cq.trim().toLowerCase();
    const hit = (ms) => !q || ms.some((m) => m.name.toLowerCase().includes(q));
    const kindOk = (x) => state.ckind === 'all' || x.kind === state.ckind;
    // the brand filter: whose standalone modules, or whose side of a partly similar pair (the same unit is in both)
    $('#cb').hidden = state.cmp === 'same';
    const brandOk = (g) => state.cmp === 'same' || state.cbrand === 'all' || g === state.cbrand;
    const list = state.cmp === 'same' ? cmp.same.filter((x) => kindOk(x) && hit([...x.HomeLane, ...x.DesignCafe]))
      : state.cmp === 'partial' ? cmp.partial.filter((x) => kindOk(x) && brandOk(x.side) && hit([...x.modules, ...x.nearest]))
      : cmp.standalone.filter((x) => kindOk(x) && brandOk(x.group) && hit([x]));
    if (!more) cmpShown = 0;
    const page = list.slice(cmpShown, cmpShown + 120);
    const side = (brand, ms, id, label) => `<div class="pside"><div class="pbrand ${brand === 'HomeLane' ? 'hl' : 'dc'}">${label ?? brand}</div>${thumb(id)}${chips(ms)}</div>`;
    let html;
    if (state.cmp === 'same') html = page.map((x) => `<div class="pair" data-pair="same:${x.id}"><div class="pgrid">${side('HomeLane', x.HomeLane, x.pair[0])}${side('DesignCafe', x.DesignCafe, x.pair[1])}</div>
        <p class="pwhy"><b>${esc(x.family)}</b> · ${esc(x.why[2].replace(/^The same fronts: /, ''))}</p><button class="link" data-open="same:${x.id}">Fly by side by side, with the reasons</button></div>`).join('');
    else if (state.cmp === 'partial') html = page.map((x) => {
      const mine = x.side, other = mine === 'HomeLane' ? 'DesignCafe' : 'HomeLane';
      const [hl, dc] = mine === 'HomeLane' ? [x.modules, x.nearest] : [x.nearest, x.modules];
      return `<div class="pair" data-pair="partial:${x.id}"><div class="pgrid">${side('HomeLane', hl, x.pair[0], mine === 'HomeLane' ? 'HomeLane' : 'HomeLane, nearest')}${side('DesignCafe', dc, x.pair[1], mine === 'DesignCafe' ? 'DesignCafe' : 'DesignCafe, nearest')}</div>
        <p class="pwhy">Only in ${mine}; nearest in ${other} by ${esc(x.how)}. <span class="bad">Differs:</span> ${esc(x.differ.map((d) => d.split(':')[0]).join(', ').toLowerCase())}.</p><button class="link" data-open="partial:${x.id}">Fly by side by side, with what differs</button></div>`;
    }).join('');
    else html = `<div class="mgrid">${page.map((m) => `<button class="mcard" data-id="${m.id}">${thumb(m.id)}<div class="mname"><b>${esc(m.name)}</b> <span class="pill ${m.group}">${m.group === 'DesignCafe' ? 'DC' : 'HL'}</span></div><div class="mmeta">${esc(m.fronts)}, ${esc(m.open)}</div><div class="mmeta">${esc(m.family)}</div></button>`).join('')}</div>`;
    const box = $('#clist');
    if (more) { box.querySelector('.morefams')?.remove(); box.insertAdjacentHTML('beforeend', html); } else box.innerHTML = html || '<p class="note">Nothing here for this search.</p>';
    cmpShown += page.length;
    $('#ccount').textContent = `${num(list.length)} ${state.cmp === 'standalone' ? 'modules' : 'units'}`;
    if (cmpShown < list.length) { box.insertAdjacentHTML('beforeend', `<button class="morefams">Show the next ${num(Math.min(120, list.length - cmpShown))} (${num(list.length - cmpShown)} more)</button>`); box.querySelector('.morefams').addEventListener('click', () => cmpList(true)); }
    box.querySelectorAll('.mods button[data-id]:not([data-b]), .mcard:not([data-b])').forEach((b) => { b.dataset.b = 1; b.addEventListener('click', (e) => { e.stopPropagation(); detail(b.dataset.id); }); });
    box.querySelectorAll('[data-open]:not([data-b])').forEach((b) => { b.dataset.b = 1; b.addEventListener('click', () => openPair(b.dataset.open)); });
    box.querySelectorAll('.pair .thumb').forEach((t) => { if (!t.dataset.b) { t.dataset.b = 1; t.addEventListener('click', () => openPair(t.closest('.pair').dataset.pair)); } });
    observeThumbs(box);
  }
  // two modules side by side, each in 3D, flown together, with why they are the same or what differs
  async function openPair(key) {
    const [kind, n] = key.split(':'), x = (kind === 'same' ? cmp.same : cmp.partial).find((y) => y.id === Number(n));
    const all = kind === 'same' ? [...x.HomeLane, ...x.DesignCafe] : [...x.modules, ...x.nearest];
    const nameOf = (id) => all.find((m) => m.id === id)?.name ?? id;
    const box = openDrawer();
    box.innerHTML = '<p class="note">Opening…</p>';
    const [a, b] = await Promise.all(x.pair.map((id) => api(`/api/parts/${id}`).catch(() => null)));
    const [hl, dc] = kind === 'same' ? [x.HomeLane, x.DesignCafe] : x.side === 'HomeLane' ? [x.modules, x.nearest] : [x.nearest, x.modules];
    const reasons = kind === 'same' ? `<h2>Why they are the same unit</h2><ul class="plain">${x.why.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`
      : `<h2>What is the same</h2><ul class="plain">${x.alike.map((w) => `<li class="ok">${esc(w)}</li>`).join('') || '<li>nothing</li>'}</ul><h2>What differs</h2><ul class="plain">${x.differ.map((w) => `<li class="bad">${esc(w)}</li>`).join('')}</ul>`;
    const col = (brand, id, d) => `<div class="pcol"><div class="pbrand ${brand === 'HomeLane' ? 'hl' : 'dc'}">${brand}: <button class="link" data-id="${id}">${esc(nameOf(id))}</button></div>${d?.parts ? `<div class="fly" id="fly-${brand}"></div><p class="note">${d.parts.length} parts at ${d.size.W} x ${d.size.H} x ${d.size.D} mm</p>` : '<p class="note">Not taken apart: nothing for V2 to build.</p>'}</div>`;
    box.innerHTML = `<div class="dhead"><h2>${kind === 'same' ? 'The same unit' : 'Partly similar'}: ${esc(nameOf(x.pair[0]))} and ${esc(nameOf(x.pair[1]))}</h2><button class="dclose">Close ✕</button></div>
      <div class="panel"><div class="flybar"><button data-fly="fly">Fly by both</button><button data-view="front">Front</button><button data-view="side">Side</button><button data-view="top">Top</button><button data-view="corner">Corner</button>
        <label>Apart <input type="range" id="explode2" min="0" max="100" value="0"></label><label><input type="checkbox" data-show="fronts" checked> Fronts</label><label><input type="checkbox" data-show="holes"> Holes</label></div>
        <div class="pgrid">${col('HomeLane', x.pair[0], a)}${col('DesignCafe', x.pair[1], b)}</div>
        <p class="note">Each drawn as V2 builds it, at its own typical size. The two turn and come apart together.</p></div>
      <div class="panel">${reasons}<p class="note">${esc(x.family ? `Family: ${x.family}.` : '')}</p>
        <div class="pgrid"><div><h2 class="hl">HomeLane (${hl.length})</h2>${chips(hl)}</div><div><h2 class="dc">DesignCafe (${dc.length})</h2>${chips(dc)}</div></div></div>`;
    box.querySelector('.dclose').addEventListener('click', closeDrawer);
    box.querySelectorAll('button[data-id]').forEach((el) => el.addEventListener('click', () => detail(el.dataset.id)));
    const go = () => {
      flyPair = [[a, 'HomeLane'], [b, 'DesignCafe']].map(([d, g]) => (d?.parts ? window.flyModule($(`#fly-${g}`), d) : null));
      const all2 = (f) => flyPair.forEach((v) => v && f(v));
      box.querySelector('[data-fly]').addEventListener('click', () => all2((v) => v.fly()));
      box.querySelectorAll('[data-view]').forEach((el) => el.addEventListener('click', () => all2((v) => v.view(el.dataset.view))));
      $('#explode2').addEventListener('input', (e) => all2((v) => v.apart(e.target.value / 100)));
      box.querySelectorAll('[data-show]').forEach((c) => c.addEventListener('change', () => all2((v) => v.show(c.dataset.show, c.checked))));
      all2((v) => v.show('holes', false));
      all2((v) => v.fly());
    };
    if (window.flyModule) go(); else window.addEventListener('fly-ready', go, { once: true });
  }

  // ---------- Extended like for like (src/structures.mjs) ----------
  // PD, 26 Nov 2026: split every module into its structure (sides, back, bottom, top) and its facade (shutter, drawer
  // front, filler ...). Structures compared across the brands; facades listed with who uses them and their sizes.
  Object.assign(state, { sx: 'structures', sbrand: 'all', skind: 'all', sq: '', frole: 'all', sview: '2D' });
  let sx = null, sxShown = 0;
  const pics = new Map(), pics3 = new Map();
  // a structure in 3D (PD, 26 Nov 2026): its first module as V2's generator built it, with only the box kept (the
  // carcass and back panels; fronts, shelves, drawers, hardware and plinth taken off), drawn from the corner
  let q3s = [], busy3s = 0;
  const box3 = (sid) => { const x = sx.structures.find((y) => y.id === sid); return x.lead[0] ?? x.lead[1]; };
  function pump3s() {
    while (busy3s < 4 && q3s.length) {
      const sid = q3s.shift(); busy3s++;
      (async () => {
        let html = '<span class="note">Not taken apart: no 3D for this one</span>';
        try {
          const d = await api(`/api/parts/${box3(sid)}`);
          const parts = d.parts.filter((p) => ['carcass', 'back'].includes(p.cut?.group ?? (p.slot === 'shutter' ? 'front' : 'carcass')));
          if (!window.snapModule) await new Promise((r) => window.addEventListener('fly-ready', r, { once: true }));
          const url = parts.length && window.snapModule({ ...d, parts, drilling: null }, 360, 270);
          if (url) html = `<img class="sx3" alt="" src="${url}">`;
        } catch {}
        pics3.set(sid, html);
        document.querySelectorAll(`.sxpic[data-sid="${sid}"]`).forEach((el) => (el.innerHTML = html));
      })().finally(() => { busy3s--; pump3s(); });
    }
  }
  async function structures() {
    sx = await api('/api/structures');
    const c = sx.counts;
    const kinds = [...new Set(sx.structures.map((x) => x.kind))].sort();
    $('#main').innerHTML = `<div class="cards">${card(num(c.structures), 'distinct structures in live modules', `<span class="hl">HomeLane ${num(c.modules.HomeLane)}</span> · <span class="dc">DesignCafe ${num(c.modules.DesignCafe)}</span> modules`)}${card(num(c.both), 'structures in both brands', `<span class="hl">HomeLane ${num(c.sharedModules.HomeLane)}</span> · <span class="dc">DesignCafe ${num(c.sharedModules.DesignCafe)}</span> modules on them`)}${card(num(c.HomeLane), 'structures only in HomeLane', `<span class="hl">${num(c.modules.HomeLane - c.sharedModules.HomeLane)} modules</span>`)}${card(num(c.DesignCafe), 'structures only in DesignCafe', `<span class="dc">${num(c.modules.DesignCafe - c.sharedModules.DesignCafe)} modules</span>`)}${card(num(c.facades), 'distinct facades', `both ${num(c.facadeBoth)} · <span class="hl">HomeLane only ${num(c.facadeHomeLane)}</span> · <span class="dc">DesignCafe only ${num(c.facadeDesignCafe)}</span>`)}</div>
      <p class="note">Live modules, each split in two. <b>The structure</b> is the box: the sides, back, bottom, top and the rails between them, built at the kind's typical size from Nucleus's own formulas. Shelves, partitions and drawer boxes are left out, and so is the plinth or skirting. Two modules share a structure when they are the same kind and their box panels match panel for panel within 20 mm; their sizes need not match, so a 600 and a 900 unit built the same way are one structure. <b>The facade</b> is every piece outside the box (shutter, drawer front, filler, lift-up, glass), one per Nucleus front type, with its sizes over the size ranges of the modules that carry it. ${num(sx.none.HomeLane + sx.none.DesignCafe)} modules have nothing in Nucleus to build and are left out.</p>
      <div class="bar"><span class="seg" id="sxseg"><button data-s="structures">Structures (${num(c.structures)})</button><button data-s="facades">Facades (${num(c.facades)})</button></span>
        <span class="seg" id="sxv"><button data-v="2D">2D</button><button data-v="3D">3D</button></span>
        <select id="sb"><option value="all">Both brands and either</option><option value="both">In both brands</option><option value="HomeLane">HomeLane only</option><option value="DesignCafe">DesignCafe only</option></select>
        <select id="sk"><option value="all">Every kind</option>${kinds.map((k) => `<option>${esc(k)}</option>`).join('')}</select>
        <select id="sr"><option value="all">Every kind of facade</option>${c.roles.map(([r, n]) => `<option value="${esc(r)}">${esc(r)} (${n})</option>`).join('')}</select>
        <input id="sq" placeholder="Search a module or front type" value="${esc(state.sq)}"><span class="note" id="scount"></span></div>
      <div id="slist"></div>${srcline('Nucleus config dump (6 Nov 2026): cabinetconstructiontypeassemblies (the box panels), cabinetshuttersubtypes, shuttertypes and shuttersubtypedims (the fronts and their size formulas), cabinetsubtypes and cabinetsubtypesizes (the modules and their size ranges); evaluated with SKU Creator V2\'s code. 3D from V2\'s library-module generator (Taken apart).')}`;
    $('#sb').value = state.sbrand; $('#sk').value = state.skind; $('#sr').value = state.frole;
    $('#sxv').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.sview = b.dataset.v; sxList(); } });
    $('#sxseg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.sx = b.dataset.s; sxList(); } });
    $('#sb').addEventListener('change', (e) => { state.sbrand = e.target.value; sxList(); });
    $('#sk').addEventListener('change', (e) => { state.skind = e.target.value; sxList(); });
    $('#sr').addEventListener('change', (e) => { state.frole = e.target.value; sxList(); });
    let t; $('#sq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { state.sq = e.target.value; sxList(); }, 200); });
    sxList();
  }
  const range2 = (a) => (a[0] === a[1] ? `${num(a[0])}` : `${num(a[0])} to ${num(a[1])}`);
  const who = (b) => (b === 'both' ? '<span class="pill">both</span>' : `<span class="pill ${b}">${b === 'HomeLane' ? 'HL only' : 'DC only'}</span>`);
  function sxList(more = false) {
    document.querySelectorAll('#sxseg button').forEach((b) => b.classList.toggle('on', b.dataset.s === state.sx));
    const isS = state.sx === 'structures';
    $('#sk').hidden = !isS; $('#sr').hidden = isS;
    const q = state.sq.trim().toLowerCase();
    const hit = (x) => !q || (x.type ?? '').toLowerCase().includes(q) || [...x.HomeLane, ...x.DesignCafe].some((m) => m.name.toLowerCase().includes(q)) || (x.names ?? x.constructions).some((n) => n.toLowerCase().includes(q));
    const list = (isS ? sx.structures : sx.facades).filter((x) => (state.sbrand === 'all' || x.brand === state.sbrand) && (isS ? state.skind === 'all' || x.kind === state.skind : state.frole === 'all' || x.role === state.frole) && hit(x));
    if (!more) sxShown = 0;
    const page = list.slice(sxShown, sxShown + (isS ? 60 : 200));
    let html;
    if (isS) html = page.map((x) => {
      if (!pics.has(x.id)) pics.set(x.id, drawModule(x.draw, { box: 130 }));
      const pic = state.sview === '3D' ? pics3.get(x.id) ?? '<span class="note">Drawing in 3D…</span>' : pics.get(x.id);
      return `<div class="pair"><div class="sxrow"><div class="sxpic" data-sid="${x.id}">${pic}</div><div class="sxtext">
        <div><b>Structure ${x.id}</b> · ${esc(x.kind)} · ${who(x.brand)} · <span class="hl">HomeLane ${num(x.HomeLane.length)}</span> · <span class="dc">DesignCafe ${num(x.DesignCafe.length)}</span></div>
        <div class="mmeta">${esc(x.panels)}${x.merged > 1 ? ` · ${x.merged} near-identical builds merged` : ''} · drawn at ${x.draw.size.W} x ${x.draw.size.H} x ${x.draw.size.D} mm</div>
        <div class="mmeta">Sizes across its modules: ${range2(x.w)} wide, ${range2(x.h)} high, ${range2(x.d)} deep</div>
        <div class="mmeta">Built in Nucleus as: ${esc(x.constructions.slice(0, 3).join('; '))}${x.constructions.length > 3 ? ` and ${x.constructions.length - 3} more` : ''}</div>
        <div class="mmeta">Facades on it: ${x.facades.slice(0, 8).map((f) => `<button class="link" data-fac="${esc(f.type)}">${esc(f.type)}</button> (${f.n})`).join(', ') || 'none'}${x.facades.length > 8 ? `, ${x.facades.length - 8} more` : ''}${x.noFacade ? ` · ${x.noFacade} open (no facade)` : ''}</div>
        <details><summary>The modules</summary><div class="pgrid"><div><h2 class="hl">HomeLane (${x.HomeLane.length})</h2>${chips(x.HomeLane)}</div><div><h2 class="dc">DesignCafe (${x.DesignCafe.length})</h2>${chips(x.DesignCafe)}</div></div></details>
      </div></div></div>`;
    }).join('');
    else html = `<div class="wrap"><table><thead><tr><th>Facade (Nucleus type)</th><th>What it is</th><th>Named in Nucleus</th><th>Used by</th><th class="num">HomeLane modules</th><th class="num">DesignCafe modules</th><th class="num">Pieces</th><th>Widths (mm)</th><th>Heights (mm)</th><th>On</th></tr></thead><tbody>${page.map((f) => `<tr>
        <td><b>${esc(f.type)}</b></td><td>${esc(f.role)}</td><td>${esc(f.names.join(', '))}</td><td>${who(f.brand)}</td>
        <td class="num">${f.HomeLane.length ? `<button class="link" data-mods="${esc(f.type)}|HomeLane">${num(f.HomeLane.length)}</button>` : '0'}</td><td class="num">${f.DesignCafe.length ? `<button class="link" data-mods="${esc(f.type)}|DesignCafe">${num(f.DesignCafe.length)}</button>` : '0'}</td>
        <td class="num">${num(f.pieces)}</td><td>${range2(f.w)}</td><td>${range2(f.h)}</td><td class="mmeta">${esc(f.kinds.join(', '))}</td></tr>`).join('')}</tbody></table></div>`;
    const box = $('#slist');
    if (more) { box.querySelector('.morefams')?.remove(); box.insertAdjacentHTML('beforeend', html); } else box.innerHTML = html || '<p class="note">Nothing here for this filter.</p>';
    sxShown += page.length;
    $('#scount').textContent = `${num(list.length)} ${isS ? 'structures' : 'facades'}`;
    if (sxShown < list.length) { box.insertAdjacentHTML('beforeend', `<button class="morefams">Show more (${num(list.length - sxShown)} left)</button>`); box.querySelector('.morefams').addEventListener('click', () => sxList(true)); }
    box.querySelectorAll('.mods button[data-id]:not([data-b])').forEach((b) => { b.dataset.b = 1; b.addEventListener('click', () => detail(b.dataset.id)); });
    box.querySelectorAll('[data-fac]:not([data-b])').forEach((b) => { b.dataset.b = 1; b.addEventListener('click', () => { state.sx = 'facades'; state.sq = b.dataset.fac; state.sbrand = 'all'; state.frole = 'all'; $('#sq').value = state.sq; $('#sb').value = 'all'; $('#sr').value = 'all'; sxList(); }); });
    document.querySelectorAll('#sxv button').forEach((b) => b.classList.toggle('on', b.dataset.v === state.sview));
    $('#sxv').hidden = !isS;
    if (isS && state.sview === '3D') { box.querySelectorAll('.sxpic[data-sid]').forEach((el) => { const sid = Number(el.dataset.sid); if (!pics3.has(sid) && !q3s.includes(sid)) q3s.push(sid); }); pump3s(); }
    box.querySelectorAll('[data-mods]:not([data-b])').forEach((b) => { b.dataset.b = 1; b.addEventListener('click', () => facadeMods(...b.dataset.mods.split('|'))); });
  }
  // a facade's modules for one brand, in the side drawer
  function facadeMods(type, brand) {
    const f = sx.facades.find((x) => x.type === type), box = openDrawer();
    box.innerHTML = `<div class="dhead"><h2>${esc(type)} (${esc(f.role)}): ${brand}, ${num(f[brand].length)} modules</h2><button class="dclose">Close ✕</button></div>
      <div class="panel"><p class="note">Named in Nucleus as ${esc(f.names.join(', '))}. Across both brands it comes ${range2(f.w)} mm wide and ${range2(f.h)} mm high.</p>${chips(f[brand])}</div>`;
    box.querySelector('.dclose').addEventListener('click', closeDrawer);
    box.querySelectorAll('button[data-id]').forEach((el) => el.addEventListener('click', () => detail(el.dataset.id)));
  }

  // ---------- Utilisation (src/utilisation.mjs) ----------
  // PD, 26 Nov 2026: which modules were used, and at what levels, in the last year, from the quotes in Snowflake; then
  // DesignCafe's own quotes too. Each brand keeps its own stages (HomeLane 6, DesignCafe 3); Every brand compares them on
  // the stages both record (quoted, design finalised, production).
  Object.assign(state, { ux: 'modules', ubrand: 'all', ustatus: 'all', ukind: 'all', ulevel: 'all', uq: '', usort: 0 });
  let ut = null, utShown = 0;
  const brandOf = (r) => r.quotedAs ?? r.group;
  // ---------- accessories and hardware (PD, 16 Dec 2026) ----------
  let accData = null, accFilter = { q: '', kind: 'all', link: 'all' };
  async function accessories() {
    accData ??= await api('/api/accessories');
    const A = accData, rows = A.accessories;
    const notLinked = rows.filter((a) => !a.linked), notLinkedOn = notLinked.filter((a) => a.enabled);
    const linkedOnlyOff = rows.filter((a) => a.linked && a.modules && a.liveModules === 0 && a.enabled);
    $('#main').innerHTML = `<p class="note">Every accessory in the Nucleus dump, the kind it is, the modules it is linked to, and the hardware Nucleus keeps for fittings. Names and makes only: no price, cost or margin is read. Kinds are worked out from the hardware Nucleus builds each accessory from, then its name.</p>
      <div class="cards">${card(num(rows.length), 'accessories in the dump', `${num(rows.filter((a) => a.enabled).length)} enabled`)}${card(num(A.modulesWithAccessories), 'modules with accessories linked')}
        ${card(num(notLinked.length), 'accessories linked to nothing', `${num(notLinkedOn.length)} of them enabled`)}${card(num(linkedOnlyOff.length), 'enabled, linked only to modules not live')}
        ${card(num(A.allowButNone.length), 'live modules that allow accessories but have none linked')}${card(num(A.hardware.total), 'hardware items', `${num(A.hardware.enabled)} enabled · ${num(A.hardware.unlinked.length)} enabled and used nowhere`)}
        ${card(num(A.wardrobeSets.total), 'wardrobe internal sets', `${num(A.wardrobeSets.withAccessories)} carry accessories`)}</div>
      <div class="panel"><h2 style="margin-top:0">Accessories by kind</h2><table class="fit"><tr><th>Kind</th><th>Accessories</th><th>Enabled</th><th>Linked</th><th>Makes</th></tr>${A.kinds.map((k) => `<tr><td><button class="link" data-kind="${esc(k.kind)}">${esc(k.kind)}</button></td><td>${num(k.total)}</td><td>${num(k.enabled)}</td><td>${num(k.linked)}</td><td>${esc(k.makes.join(', '))}</td></tr>`).join('')}</table></div>
      <div class="panel"><h2 style="margin-top:0">Fittings: what Nucleus has for each</h2><p class="note">The hardware Nucleus keeps for the fittings a module needs (hinges, channels, push to open, lift-ups and so on), counted by kind. A module's own panel says which it needs.</p>
        <table class="fit"><tr><th>Fitting</th><th>In Nucleus</th><th>Enabled</th><th>Makes</th></tr>${A.fittings.map((f) => `<tr><td><details><summary>${esc(f.name)}</summary><p class="note">${f.items.slice(0, 120).map((i) => esc(`${i.name}${i.make ? ` (${i.make})` : ''}`)).join('; ')}${f.items.length > 120 ? ' …' : ''}</p></details></td><td>${num(f.total)}</td><td>${num(f.enabled)}</td><td>${esc(f.makes.join(', '))}</td></tr>`).join('')}</table></div>
      <div class="panel"><h2 style="margin-top:0">All accessories</h2>
        <div class="bar"><input id="aq" placeholder="Search a name or make" value="${esc(accFilter.q)}" style="min-width:220px">
          <select id="ak"><option value="all">Every kind</option>${A.kinds.map((k) => `<option ${accFilter.kind === k.kind ? 'selected' : ''}>${esc(k.kind)}</option>`).join('')}</select>
          <select id="al"><option value="all">Linked or not</option><option value="linked" ${accFilter.link === 'linked' ? 'selected' : ''}>Linked to a module, set or main accessory</option><option value="none" ${accFilter.link === 'none' ? 'selected' : ''}>Linked to nothing</option><option value="offlive" ${accFilter.link === 'offlive' ? 'selected' : ''}>Enabled, linked only to modules not live</option></select></div>
        <div id="alist"></div></div>
      <div class="panel"><h2 style="margin-top:0">Hardware by Nucleus's category</h2><table class="fit"><tr><th>Category</th><th>Type</th><th>Items</th><th>Enabled</th><th>Used by a kit, accessory or set</th></tr>${A.hardware.categories.map((c) => `<tr><td>${esc(c.category)}</td><td>${esc(c.type)}</td><td>${num(c.total)}</td><td>${num(c.enabled)}</td><td>${num(c.linked)}</td></tr>`).join('')}</table>
        <details><summary>${num(A.hardware.unlinked.length)} enabled hardware items used by nothing</summary><p class="note">${A.hardware.unlinked.map((h) => esc(`${h.name}${h.make ? ` (${h.make})` : ''} [${h.category ?? ''}]`)).join('; ')}</p></details></div>
      <div class="panel"><h2 style="margin-top:0">Live modules that allow accessories but have none linked (${num(A.allowButNone.length)})</h2><p class="note">${A.allowButNone.slice(0, 400).map((m) => `<button class="link" data-id="${m.id}">${esc(m.name)}</button>`).join(', ')}${A.allowButNone.length > 400 ? ' …' : ''}</p></div>
      ${srcline(`${esc(A.source)} (dump of ${esc(A.dumped)}): accessories, acccabinets, addonaccessories, acchardwares, wardrobeinternalsetaccessories, hardwares, subassemblies`)}`;
    const list = () => {
      const q = accFilter.q.trim().toLowerCase();
      const r = rows.filter((a) => (accFilter.kind === 'all' || a.kind === accFilter.kind) && (accFilter.link === 'all' || (accFilter.link === 'linked' ? a.linked : accFilter.link === 'none' ? !a.linked : a.linked && a.modules && !a.liveModules && a.enabled)) && (!q || `${a.name} ${a.make ?? ''}`.toLowerCase().includes(q)));
      $('#alist').innerHTML = `<p class="note">${num(r.length)} accessories${r.length > 500 ? ', the first 500' : ''}</p><table class="fit"><tr><th>Accessory</th><th>Kind</th><th>Make</th><th>Fits</th><th>Modules (live)</th><th>Status</th></tr>${r.slice(0, 500).map((a) => `<tr><td><button class="link" data-acc="${a.id}">${esc(a.name)}</button></td><td>${esc(a.kind)}</td><td>${esc(a.make ?? '')}</td><td>${esc([...a.applies, ...a.on].join(', '))}${a.width ? `, ${num(a.width)} mm wide` : ''}</td><td>${num(a.modules)} (${num(a.liveModules)})${a.addonTo.length ? ` · add-on to ${a.addonTo.length}` : ''}${a.wardrobeSets ? ` · ${num(a.wardrobeSets)} wardrobe sets` : ''}</td><td>${a.enabled ? 'enabled' : 'disabled'}${a.linked ? '' : ', linked to nothing'}</td></tr>`).join('')}</table>`;
      $('#alist').querySelectorAll('button[data-acc]').forEach((b) => b.addEventListener('click', () => accDetail(b.dataset.acc)));
    };
    list();
    $('#aq').addEventListener('input', (e) => { accFilter.q = e.target.value; list(); });
    $('#ak').addEventListener('change', (e) => { accFilter.kind = e.target.value; list(); });
    $('#al').addEventListener('change', (e) => { accFilter.link = e.target.value; list(); });
    $('#main').querySelectorAll('button[data-kind]').forEach((b) => b.addEventListener('click', () => { accFilter.kind = b.dataset.kind; $('#ak').value = b.dataset.kind; list(); $('#alist').scrollIntoView({ behavior: 'smooth' }); }));
    $('#main').querySelectorAll('button[data-id]').forEach((b) => b.addEventListener('click', () => detail(b.dataset.id)));
  }
  async function accDetail(id) {
    const box = openDrawer();
    box.innerHTML = '<p class="note">Opening…</p>';
    const a = await api(`/api/accessories/${id}`);
    const rng = (r) => (r ? `${num(r[0])} to ${num(r[1])} mm` : 'not stated');
    box.innerHTML = `<div class="dhead"><h2>${esc(a.name)}</h2><button class="dclose" aria-label="Close">Close ✕</button></div>
      <div class="panel"><div class="cols"><dl><dt>Kind</dt><dd>${esc(a.kind)}</dd><dt>Make</dt><dd>${esc(a.make ?? 'not stated')}</dd><dt>Status</dt><dd>${a.enabled ? 'enabled' : 'disabled'} in Nucleus</dd>
        <dt>Fits</dt><dd>${esc([...a.applies, ...a.on].join(', ') || 'not stated')}</dd><dt>Width</dt><dd>${a.width ? `${num(a.width)} mm` : rng(a.widthRange)}</dd><dt>Height</dt><dd>${rng(a.height)}</dd><dt>Depth</dt><dd>${rng(a.depth)}</dd>
        <dt>Cabinet height</dt><dd>${rng(a.cabinetHeight)}</dd><dt>Quantity</dt><dd>${a.qty ? `${a.qty[0]} to ${a.qty[1]}` : 'not stated'}</dd>${a.motion ? `<dt>Motion</dt><dd>${esc(a.motion)}${a.channelMake ? `, ${esc(a.channelMake)}` : ''}</dd>` : ''}
        ${a.addonTo.length ? `<dt>Add-on to</dt><dd>${a.addonTo.map((x) => esc(x.name)).join(', ')}</dd>` : ''}${a.wardrobeSets ? `<dt>Wardrobe sets</dt><dd>${num(a.wardrobeSets)}</dd>` : ''}</dl></div></div>
      <div class="panel"><h2 style="margin-top:0">What Nucleus builds it from (${a.hardware.length})</h2>${a.hardware.length ? `<table class="fit"><tr><th>Part</th><th>Make</th><th>Category</th><th>Qty</th></tr>${a.hardware.map((h) => `<tr><td>${esc(h.name)}</td><td>${esc(h.make ?? '')}</td><td>${esc(h.category ?? '')}</td><td>${h.qty ?? ''}</td></tr>`).join('')}</table>` : '<p class="note">No hardware listed.</p>'}</div>
      <div class="panel"><h2 style="margin-top:0">Modules it is linked to (${num(a.moduleRows.length)})</h2>${a.moduleRows.length ? `<p>${a.moduleRows.map((m) => `<button class="link" data-id="${m.id}">${esc(m.name)}</button> <span class="note">${m.group}, ${m.status}</span>`).join(' · ')}</p>` : '<p class="note">None.</p>'}</div>`;
    box.scrollTop = 0;
    box.querySelector('.dclose').addEventListener('click', closeDrawer);
    box.querySelectorAll('button[data-id]').forEach((b) => b.addEventListener('click', () => detail(b.dataset.id)));
  }
  // ---------- the whole dump at a glance (PD, 16 Dec 2026: "so that we know what the overall data is") ----------
  async function dump() {
    const D = await api('/api/dump');
    const areas = {};
    for (const t of D.tables) (areas[t.area] ??= []).push(t);
    const read = D.tables.filter((t) => t.readBy.length), empty = D.tables.filter((t) => !t.rows);
    $('#main').innerHTML = `<p class="note">Every table in the Nucleus config dump (${esc(D.source)}, dumped ${esc(D.dumped)}), grouped by what it is about, with its rows and whether this app reads it. Tables marked money hold a price, cost, margin, tax or markup column: this app never reads those values (it only notes, for modules, whether a markup exists). ${D.leftOut.length ? `${D.leftOut.length} login or credential tables are left out by name.` : 'No login or credential table is in the staged dump.'}</p>
      <div class="cards">${card(num(D.tables.length), 'tables in the dump')}${card(num(read.length), 'tables this app reads')}${card(num(D.tables.length - read.length - empty.length), 'tables with rows not read yet')}${card(num(empty.length), 'empty tables')}${card(num(D.tables.filter((t) => t.money).length), 'tables holding money columns')}</div>
      ${Object.entries(areas).sort((x, y) => y[1].length - x[1].length).map(([area, list]) => `<div class="panel"><h2 style="margin-top:0">${esc(area)} <span class="note">${list.length} tables, ${num(list.reduce((s, t) => s + t.rows, 0))} rows</span></h2>
        <table class="fit"><tr><th>Table</th><th>Rows</th><th>Columns</th><th>Read by this app</th></tr>${list.sort((x, y) => y.rows - x.rows).map((t) => `<tr><td>${esc(t.name)}${t.money ? ' <span class="tag">money</span>' : ''}</td><td>${num(t.rows)}</td><td>${num(t.columns)}</td><td>${t.readBy.length ? esc(t.readBy.join(', ')) : '<span class="note">no</span>'}</td></tr>`).join('')}</table></div>`).join('')}`;
  }

  async function utilisation() {
    ut = await api('/api/utilisation');
    const L = ut.levels, kinds = [...new Set(ut.rows.map((r) => r.kind))].sort();
    const brandBlock = (g) => {
      const b = ut.brands[g];
      if (!b) return `<div class="panel"><h2 class="${g === 'HomeLane' ? 'hl' : 'dc'}">${g}</h2><p class="note">No quote counts loaded for ${g}.</p></div>`;
      const live = ut.byLevel.live[g] ?? {}, nl = ut.byLevel.notLive[g] ?? {}, last = b.stages.at(-1).label.toLowerCase();
      return `<div class="panel"><h2 class="${g === 'HomeLane' ? 'hl' : 'dc'}" style="margin-top:0">${g}: ${num(b.quoted)} modules quoted</h2>
        <div class="funnel">${b.stages.map((s) => `<div><span class="note">${esc(s.label)}</span><b>${num(s.homes)}</b><span class="note">homes</span></div>`).join('')}</div>
        <div class="cards">${card(num((live.High ?? 0) + (live.Medium ?? 0) + (live.Low ?? 0)), `live modules that reached ${last}`, `High ${num(live.High ?? 0)} · Medium ${num(live.Medium ?? 0)} · Low ${num(live.Low ?? 0)}`)}
          ${card(num(live['Quoted only'] ?? 0), `live modules quoted, never reached ${last}`)}${card(num(live['Not quoted'] ?? 0), 'live modules no home quoted')}
          ${card(num((nl.High ?? 0) + (nl.Medium ?? 0) + (nl.Low ?? 0)), `modules not live in Nucleus still reached ${last}`, 'ended or disabled since')}</div>
        <p class="note">Level: homes at ${last} as a share of the ${num(b.stages.at(-1).homes)} ${g} homes at ${last}; High 1% or more, Medium 0.1% to 1%, Low under 0.1%.</p><p class="srcline"><b>Source:</b> ${esc(b.source)} (Snowflake)</p></div>`;
    };
    $('#main').innerHTML = `<p class="note">Homes whose quote held each module, ${esc(ut.from)} to ${esc(ut.to)}, from each brand's quotes in Snowflake, matched on Nucleus's module id. Counts of homes and pieces only, no prices. A module sold under neither brand counts with the brand whose quotes used it. Structures and facades add up their modules' homes, so a home with two such modules counts twice.</p>
      <div class="pgrid">${brandBlock('HomeLane')}${brandBlock('DesignCafe')}</div>
      <div class="bar"><span class="seg" id="useg"><button data-u="modules">Modules</button><button data-u="structures">Structures</button><button data-u="facades">Facades</button></span>
        <select id="ub"><option value="all">Both brands</option><option value="HomeLane">HomeLane</option><option value="DesignCafe">DesignCafe</option></select>
        <select id="us"><option value="all">Live or not</option><option value="live">Live in Nucleus</option><option value="notlive">Not live in Nucleus</option></select>
        <select id="uk"><option value="all">Every kind</option>${kinds.map((k) => `<option>${esc(k)}</option>`).join('')}</select>
        <select id="ul"><option value="all">Every level</option>${L.map((l) => `<option>${esc(l)}</option>`).join('')}</select>
        <input id="uq" placeholder="Search a module" value="${esc(state.uq)}"><span class="note" id="ucount"></span></div>
      <p class="note" id="uhint"></p><div id="ulist"></div>${srcline('Snowflake (HDW): HomeLane from DATAMART.SC_PRO_CATEGORY_DATA, DesignCafe from DATAMART.SC_PRO_CATEGORY_DATA_DC; MODULE_ID, STAGES, REACHED_DATE, MAIN_ORDER_CUSTOMER_ID, QUANTITY and DIMENSION only. Matched to the Nucleus dump\'s cabinetsubtypes by module id. Queries in scripts/utilisation.sql.')}`;
    $('#ub').value = state.ubrand; $('#us').value = state.ustatus; $('#uk').value = state.ukind; $('#ul').value = state.ulevel;
    $('#useg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.ux = b.dataset.u; utList(); } });
    for (const [id, k] of [['ub', 'ubrand'], ['us', 'ustatus'], ['uk', 'ukind'], ['ul', 'ulevel']]) $(`#${id}`).addEventListener('change', (e) => { state[k] = e.target.value; if (k === 'ubrand') state.usort = 0; utList(); });
    let t; $('#uq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { state.uq = e.target.value; utList(); }, 200); });
    utList();
  }
  const upct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '');
  function utList(more = false) {
    document.querySelectorAll('#useg button').forEach((b) => b.classList.toggle('on', b.dataset.u === state.ux));
    const isM = state.ux === 'modules', one = state.ubrand !== 'all' && ut.brands[state.ubrand];
    for (const id of ['us', 'ul']) $(`#${id}`).hidden = !isM;
    $('#uk').hidden = state.ux === 'facades';
    const q = state.uq.trim().toLowerCase();
    // the stage columns: the brand's own, or the stages both brands record
    const cols = one ? one.stages.map((s) => s.label) : ut.common;
    const val = (r) => (one ? r.homes : r.common);
    const lastLabel = cols.at(-1).toLowerCase();
    $('#uhint').textContent = isM ? (one ? `${state.ubrand}'s own ${cols.length} stages.` : 'Both brands on the stages both record: quoted (HomeLane design start, DesignCafe order booking), design finalised and production. Pick a brand for all its stages.') : 'Homes quoted and at production, each module in its own brand.';
    let list, html;
    if (isM) {
      if (state.usort >= cols.length) state.usort = 0;
      const stageHead = cols.map((c, i) => `<th class="num"><button class="link" data-sort="${i}">${esc(c)}${state.usort === i ? ' ↓' : ''}</button></th>`).join('');
      list = ut.rows.filter((r) => (state.ubrand === 'all' || brandOf(r) === state.ubrand) && (state.ustatus === 'all' || (state.ustatus === 'live') === (r.status === 'live')) && (state.ukind === 'all' || r.kind === state.ukind) && (state.ulevel === 'all' || r.level === state.ulevel) && (!q || r.name.toLowerCase().includes(q) || (r.remarks ?? '').toLowerCase().includes(q)))
        .sort((a, b) => val(b)[state.usort] - val(a)[state.usort] || val(b)[0] - val(a)[0] || a.name.localeCompare(b.name));
      if (!more) utShown = 0;
      const page = list.slice(utShown, utShown + 300);
      html = `<table class="ut"><thead><tr><th class="ucol-name">Module</th><th>Brand, status</th><th>Kind</th><th>Level</th>${stageHead}<th class="num">Reached ${esc(lastLabel)} of quoted</th><th class="num">Pieces quoted</th><th>Most quoted sizes (W x D x H)</th></tr></thead><tbody>${page.map((r) => { const v = val(r); return `<tr>
        <td class="ucol-name"><button class="link" data-id="${r.id}"><b>${esc(r.name)}</b></button><div class="mmeta">${esc(r.remarks || r.type)}</div></td>
        <td><span class="pill ${r.group}">${r.group === 'DesignCafe' ? 'DC' : r.group === 'HomeLane' ? 'HL' : esc(r.group)}</span>${r.status !== 'live' ? ` <span class="pill">${esc(r.status)}</span>` : ''}${r.group !== brandOf(r) ? `<div class="mmeta">quoted by ${esc(brandOf(r))}</div>` : ''}</td><td>${esc(r.kind)}</td>
        <td><span class="lv lv-${r.level.split(' ')[0]}">${esc(r.level)}</span></td>${v.map((h) => `<td class="num">${h ? num(h) : ''}</td>`).join('')}
        <td class="num">${upct(v.at(-1), v[0])}</td><td class="num">${r.pieces[0] ? num(r.pieces[0]) : ''}</td><td class="mmeta ucol-sizes">${r.sizes.map(([d, n]) => `${esc(d)} (${num(n)})`).join(', ')}</td></tr>`; }).join('')}</tbody></table>`;
      utShown += page.length;
    } else {
      const src = state.ux === 'structures' ? ut.structures : ut.facades;
      const pick = (x) => (state.ubrand === 'all' ? x.all : x[state.ubrand]);
      list = src.filter((x) => pick(x).n && (state.ux === 'facades' || state.ukind === 'all' || x.kind === state.ukind) && (!q || (x.type ?? x.name).toLowerCase().includes(q) || (x.names ?? []).some((n) => n.toLowerCase().includes(q))))
        .sort((a, b) => pick(b).quoted - pick(a).quoted || pick(b).production - pick(a).production);
      if (!more) utShown = 0;
      const page = list.slice(utShown, utShown + 300);
      const split = (x, k) => (state.ubrand === 'all' && x.HomeLane[k] && x.DesignCafe[k] ? `<div class="mmeta"><span class="hl">${num(x.HomeLane[k])}</span> · <span class="dc">${num(x.DesignCafe[k])}</span></div>` : '');
      html = `<table class="ut"><thead><tr><th>${state.ux === 'structures' ? 'Structure' : 'Facade'}</th><th>What it is</th><th>In</th><th class="num">Modules</th><th class="num">Used in the year</th><th class="num">Homes quoted</th><th class="num">Homes at production</th><th class="num">Production of quoted</th></tr></thead><tbody>${page.map((x) => { const p = pick(x); return `<tr>
        <td><b>${state.ux === 'structures' ? `Structure ${x.id}` : esc(x.type)}</b></td><td>${state.ux === 'structures' ? `${esc(x.kind)}: ${esc(x.name)}<div class="mmeta">${esc(x.panels)}</div>` : `${esc(x.role)}<div class="mmeta">${esc(x.names.join(', '))}; ${num(x.w[0])} to ${num(x.w[1])} wide, ${num(x.h[0])} to ${num(x.h[1])} high</div>`}</td>
        <td>${x.brand === 'both' ? 'both brands' : x.brand}</td><td class="num">${num(p.n)}</td><td class="num">${num(p.used)}</td><td class="num">${p.quoted ? num(p.quoted) : ''}${split(x, 'quoted')}</td><td class="num">${p.production ? num(p.production) : ''}${split(x, 'production')}</td><td class="num">${upct(p.production, p.quoted)}</td></tr>`; }).join('')}</tbody></table>`;
      utShown += page.length;
    }
    const box = $('#ulist');
    const wrapped = `<div class="wrap">${html}</div>`;
    if (more) { box.querySelector('.morefams')?.remove(); box.insertAdjacentHTML('beforeend', wrapped); } else box.innerHTML = list.length ? wrapped : '<p class="note">Nothing here for this filter.</p>';
    $('#ucount').textContent = `${num(list.length)} ${state.ux}`;
    if (utShown < list.length) { box.insertAdjacentHTML('beforeend', `<button class="morefams">Show more (${num(list.length - utShown)} left)</button>`); box.querySelector('.morefams').addEventListener('click', () => utList(true)); }
    box.querySelectorAll('[data-sort]').forEach((b) => b.addEventListener('click', () => { state.usort = Number(b.dataset.sort); utList(); }));
    box.querySelectorAll('button[data-id]:not([data-b])').forEach((b) => { b.dataset.b = 1; b.addEventListener('click', () => detail(b.dataset.id)); });
  }

  const start = location.hash.slice(1);
  setTab((start === 'families' ? 'modules' : start === 'likes' ? 'twins' : ['overview', 'find', 'compare', 'modules', 'twins', 'structures', 'utilisation', 'qc', 'accessories', 'dump'].includes(start) ? start : 'overview'));
})();
