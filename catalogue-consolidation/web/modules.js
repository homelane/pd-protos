// Catalogue Consolidation, step 2: the modules, one set at a time (loop 2.1 kitchen units, loop 2.2 wardrobes, lofts and
// storage). Every module of a set on the box it is built on
// (PD, 28 Nov 2026: "if there is no change ... on the side, base, or top ... the carcase remains the same"), each opening
// to its layers (box, inner set, accessories, drawer box and fronts, fronts), every piece with its material, Nucleus's
// own bill at the size homes chose most, the price across its widths and cities, and what quotes show: homes, rupees by
// layer, sizes, front shades. A second page lists every material on a set's quotes with its SAP code, low usage marked;
// a third the construction principles each set adds to.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  let H = null, L = null, I = null, S = null, SET = 'kitchen';
  const LS = {}, PS = {}, CS = {};
  let QD = null;
  const CALL_ORDER = ['Keep', 'Merge', 'Close to new designs', 'Review', 'Discontinue'];
  const CALL_CLS = { Keep: 'ok', Merge: 'wait', 'Close to new designs': 'wait', Review: 'back', Discontinue: 'back' };
  const callChip = (c) => (window.Atom ? window.Atom.chip(c) : `<span class="st st-${CALL_CLS[c] ?? 'todo'}">${H.esc(c)}</span>`);
  const loadCalls = async () => { if (!CS[SET]) { const r = await fetch(`/api/calls?set=${SET}`); if (!r.ok) throw new Error((await r.json()).error ?? 'could not load the calls'); CS[SET] = await r.json(); } return CS[SET]; };
  const MS = { kind: { kitchen: 'all', wardrobes: 'all', other: 'all' }, brand: 'all', q: '', mat: 'Core Material', mbrand: 'all', mq: '', msort: 'low', pbrand: 'HL', pq: '', iq: '', ityp: 'all', cbrand: 'HL', ccall: 'all', cq: '', crep: false, qbrand: 'all', qorder: 'high', qsort: 'value', qtype: 'all', qq: '' };
  const pct = (m) => (m == null ? 'n/a' : `${Math.round(m * 100)}%`);
  const cr = (n) => `₹${(n / 1e7).toLocaleString('en-IN', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} Cr`;
  const loadPricing = async () => { if (!PS[SET]) { const r = await fetch(`/api/pricing?set=${SET}`); if (!r.ok) throw new Error((await r.json()).error ?? 'could not load pricing'); PS[SET] = await r.json(); } return PS[SET]; };
  const floors = () => ({ floor: S?.settings?.margins?.floor ?? 0, target: S?.settings?.margins?.target ?? 0 }); // defaults: value removed for the public copy
  const LAYER = { box: 'Box (carcass)', inner: 'Inner set', accessory: 'Accessories', drawer: 'Drawer box', 'drawer front': 'Drawer fronts', front: 'Fronts', filler: 'Fillers', service: 'Service' };
  const ORDER = Object.keys(LAYER);
  const BR = { HL: 'HomeLane', DC: 'DesignCafe', QP: 'QP' };
  const KINDS = [['all', 'Every kind'], ['Base', 'Base'], ['Wall', 'Wall'], ['Tall', 'Tall'], ['panels', 'Panels and fillers']];
  // the sets: their page, loop and words
  const SETS = {
    kitchen: { page: 'mod-kitchen', title: 'Kitchen units', crumb: 'Kitchen', loop: '2.1', noun: 'kitchen', had: 'a kitchen', kinds: KINDS },
    wardrobes: { page: 'mod-wardrobes', title: 'Wardrobes, lofts and storage', crumb: 'Wardrobes, lofts and storage', loop: '2.2', noun: 'wardrobe, loft and storage', had: 'a wardrobe, loft or storage unit',
      kinds: [['all', 'Every group'], ['Wardrobes', 'Wardrobes'], ['Lofts', 'Lofts'], ['Storage', 'Storage'], ['panels', 'Skirting, fillers and panels']] },
    other: { page: 'mod-other', title: 'Beds, jaali and everything else', crumb: 'Beds, jaali and the rest', loop: '2.4', noun: 'bed, jaali and other', had: 'one of these pieces',
      kinds: [['all', 'Every group'], ['Beds', 'Beds'], ['Kids', 'Kids (HL Junior)'], ['Jaali', 'Jaali and screens'], ['Other', 'Other'], ['panels', 'Panels and parts']] },
  };
  const SI = () => SETS[SET];
  // the loop's last review, as the Loops page keeps it
  const loopChip = (loop) => { const r = [...(S?.loops?.reviews ?? [])].reverse().find((x) => x.loop === loop && x.pass === 'build'); return r ? `<span class="st st-${r.verdict === 'accepted' ? 'ok' : 'back'}">${r.verdict === 'accepted' ? 'Accepted' : 'Sent back'}</span>` : '<span class="st st-wait">Waiting for review</span>'; };
  const MATS = [['Core Material', 'Boards (cores)'], ['Family & Variant', 'Laminates and finishes'], ['Edgeband', 'Edge bands'], ['Hardware', 'Hardware']];
  const tg = (b) => `<span class="tg tg-${b === 'HL' ? 'h' : 'd'}">${H.esc(b)}</span>`;
  const rng = (a, b) => (a == null ? 'n/a' : a === b ? H.rs(a) : `${H.rs(a)} to ${H.rs(b)}`);
  const share = (m) => (m.use ? m.use.homes / Math.max(1, L.homesTotal[m.brand === 'HL' ? 'HL' : 'DC']) : 0);
  const trend = (u) => { if (!u || u.homes < 20) return ''; const t = (u.h2 / u.homes) / 0.5; return t > 1.15 ? ' <span class="up">rising</span>' : t < 0.87 ? ' <span class="down">falling</span>' : ''; };
  const homes = (m) => (m.use ? `${H.fmt(m.use.homes)} <span class="muted">(${(100 * share(m)).toFixed(share(m) < 0.1 ? 1 : 0)}%)</span>${trend(m.use)}` : '<span class="muted small">none</span>');

  async function load() {
    if (!LS[SET]) { const r = await fetch(`/api/modules?set=${SET}`); if (!r.ok) throw new Error((await r.json()).error ?? 'could not load the modules'); LS[SET] = await r.json(); }
    L = LS[SET];
    if (!I) I = await fetch('/api/inputs').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    S = await fetch('/api/state').then((r) => r.json());
  }
  const kindOf = (m) => (!m.carcass ? 'panels' : SET !== 'kitchen' ? m.group : m.kind === 'Suspended' ? 'Wall' : m.kind);
  const kindLabel = (k) => (SI().kinds.find(([x]) => x === k)?.[1] ?? k);
  // the set switch on the materials and principles pages
  const setSeg = () => `<div class="seg" id="mset">${Object.entries(SETS).map(([k, v]) => `<button type="button" data-k="${k}" aria-pressed="${SET === k}" ${S?.modules?.[k] ? '' : 'disabled'}>${v.title}</button>`).join('')}</div>`;
  const onSet = (m, page) => { const b = m.querySelector('#mset'); if (b) b.onclick = (e) => { const x = e.target.closest('button'); if (x && !x.disabled && x.dataset.k !== SET) { SET = x.dataset.k; m.innerHTML = '<p class="sub">Loading…</p>'; load().then(() => page(m)); } }; };
  // a box another set has too
  const alsoText = (v) => { const a = v.flatMap((x) => x.alsoBox ?? []); if (!a.length) return ''; const by = {}; for (const y of a) (by[y.scope] ??= new Set(y.codes)); return Object.entries(by).map(([sc, cs]) => `also the box of ${sc}: ${[...cs].slice(0, 3).join(', ')}`).join('; '); };
  const shown = () => L.modules.filter((m) => m.live && (MS.brand === 'all' || (MS.brand === 'HL' ? m.brand === 'HL' : m.brand !== 'HL')));
  const esBtns = (key) => { const v = S.settings?.endState?.modules?.[key]?.value; return `<div class="es" data-es="${H.esc(key)}"><button type="button" class="esb${v === 'keep' ? ' on-keep' : ''}" data-v="keep" aria-pressed="${v === 'keep'}">Keep</button><button type="button" class="esb${v === 'discard' ? ' on-discard' : ''}" data-v="discard" aria-pressed="${v === 'discard'}">Discard</button></div>`; };
  async function onEs(e) {
    const b = e.target.closest('.esb'); if (!b) return;
    const key = b.closest('[data-es]').dataset.es, cur = S.settings?.endState?.modules?.[key]?.value, v = cur === b.dataset.v ? 'clear' : b.dataset.v;
    const r = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cat: 'modules', endState: { keys: [key], value: v } }) });
    if (r.ok) { S.settings = await r.json(); b.closest('[data-es]').outerHTML = esBtns(key); }
  }

  // ---------- a set's page: boxes, each with the modules built on it
  function kitchen(m) {
    const si = SI(), kind = MS.kind[SET];
    const all = shown(), car = all.filter((x) => x.carcass), boxes = new Map();
    for (const x of car) boxes.set(x.box, [...(boxes.get(x.box) ?? []), x]);
    const folded = [...boxes.values()].filter((v) => v.length > 1);
    const used = all.filter((x) => x.use), q = MS.q.trim().toLowerCase();
    const match = (x) => !q || `${x.code} ${x.name} ${x.type} ${x.boxDesc}`.toLowerCase().includes(q);
    const rows = [...boxes.entries()].filter(([, v]) => (kind === 'all' || kindOf(v[0]) === kind) && v.some(match))
      .map(([id, v]) => ({ id, v, pcs: { HL: v.filter((x) => x.brand === 'HL').reduce((a, x) => a + (x.use?.pieces ?? 0), 0), DC: v.filter((x) => x.brand !== 'HL').reduce((a, x) => a + (x.use?.pieces ?? 0), 0) } }))
      .sort((a, b) => b.pcs.HL + b.pcs.DC - (a.pcs.HL + a.pcs.DC));
    const panels = all.filter((x) => !x.carcass && match(x)).sort((a, b) => (b.use?.pieces ?? 0) - (a.use?.pieces ?? 0));
    const prices = (v) => { const p = v.map((x) => x.price).filter((x) => x != null), c = v.map((x) => x.cost).filter((x) => x != null); return { p: p.length ? [Math.min(...p), Math.max(...p)] : null, c: c.length ? [Math.min(...c), Math.max(...c)] : null }; };
    const presets = (v) => [...v].sort((a, b) => (b.use?.homes ?? 0) - (a.use?.homes ?? 0)).slice(0, 5).map((x) => `${H.esc(x.code)}${x.use ? ` <span class="muted">${H.fmt(x.use.homes)}</span>` : ''}`).join(', ') + (v.length > 5 ? ` and ${v.length - 5} more` : '');
    const cross = all.filter((x) => x.alsoBox?.length);
    m.innerHTML = `<div class="crumb">Modules / ${H.esc(si.crumb)}</div><h2 class="pg">${H.esc(si.title)}</h2>
      <p class="lede">Every live ${H.esc(si.noun)} module in Nucleus, on the <b>box</b> it is built on: the same sides, bottom, back and top (or rails), whatever its inner set, drawers or fronts. Each opens to its layers and every piece, with its material, Nucleus's own bill and what homes chose. Prices in Bengaluru on the ${H.esc(L.version)} version, in the B1S sample's configuration (its board, laminate, hinge and handle); other cities as multiples. DesignCafe modules carry no markup in Nucleus, so they show cost from the bill and price from DesignCafe's quotes.${SET !== 'kitchen' ? ' A module is in the set its quotes mostly put it in, so a kitchen loft quoted with wardrobes is here, and a storage unit on a kitchen box says so.' : ''}</p>
      <div class="loopstrip"><b>Loop ${si.loop}</b><span>${H.esc(si.title)}, build pass ${loopChip(si.loop)}</span><button type="button" class="btn" id="mrev">Review</button></div>
      <div class="states">
        <div><h4>Today</h4><div class="big">${H.fmt(all.length)}</div><p>live ${H.esc(si.noun)} modules (HomeLane ${H.fmt(all.filter((x) => x.brand === 'HL').length)}, DesignCafe ${H.fmt(all.filter((x) => x.brand === 'DC').length)}, QP ${H.fmt(all.filter((x) => x.brand === 'QP').length)}), of which ${H.fmt(all.length - car.length)} are panels and fillers</p></div>
        <div><h4>On one box</h4><div class="big">${H.fmt(boxes.size)} boxes</div><p>carry the ${H.fmt(car.length)} cabinets; ${H.fmt(folded.length)} boxes carry ${H.fmt(folded.reduce((a, v) => a + v.length, 0))} modules that differ only inside or in front</p></div>
        <div><h4>On quotes</h4><div class="big">${H.fmt(used.length)}</div><p>modules homes chose in 12 months; ${H.fmt(all.length - used.length)} live modules no home chose${cross.length ? `; ${H.fmt(cross.length)} sit on a box another set has too` : ''}</p></div>
        <div class="ours"><h4>Recommended</h4><div class="big small2">Not yet</div><p>pricing and margins are in (loop 2.3); the system's recommendations, and the final calls, are on the Decide pages. Keep or Discard records the end state</p></div>
      </div>
      <div class="flt"><div class="seg" id="mkind">${si.kinds.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${kind === k}">${l}</button>`).join('')}</div>
        <div class="seg" id="mbr">${[['all', 'Every brand'], ['HL', 'HomeLane'], ['DC', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${MS.brand === k}">${l}</button>`).join('')}</div>
        <input type="search" id="mq" placeholder="Search a code, name or box" value="${H.esc(MS.q)}"></div>
      ${kind === 'panels' ? panelTable(panels) : `<div class="tw tall"><table class="tree"><thead><tr><th>Box</th><th>Modules on it (most chosen first)</th><th class="n">Pieces on quotes (HL / DC)</th><th>Price, Bengaluru</th><th>Cost (bill)</th></tr></thead><tbody>
        ${rows.map((r) => { const v = r.v, pr = prices(v), x = v[0]; return `<tr class="click" data-box="${H.esc(r.id)}"><td><b>${H.esc(kindLabel(kindOf(x)))}: ${H.esc(x.boxDesc)}</b><div class="why">${H.esc(mostBuilt(v))} · ${H.fmt(v.length)} module${v.length > 1 ? 's' : ''} · ${[...new Set(v.map((y) => y.brand))].map(tg).join(' ')}</div>${alsoText(v) ? `<div class="why">${H.esc(alsoText(v))}</div>` : ''}</td><td class="small">${presets(v)}</td><td class="n">${H.fmt(r.pcs.HL)} / ${H.fmt(r.pcs.DC)}</td><td class="small">${pr.p ? rng(...pr.p) : '<span class="muted">from quotes</span>'}</td><td class="small">${pr.c ? rng(...pr.c) : 'n/a'}</td></tr>`; }).join('')}
      </tbody></table></div>`}
      <p class="sub" style="margin-top:8px">Pieces: module units on the quotes of homes that reached R2P in the 12 months (${H.esc(L.useRule ?? '')}); ${H.fmt(L.homesTotal.HL)} HomeLane and ${H.fmt(L.homesTotal.DC)} DesignCafe homes had ${H.esc(si.had)}. A module's pieces quoted under another set's category count with it (${H.fmt(L.elsewhere?.added ?? 0)} pieces). Each module is priced at the size homes chose most (else its kind's typical size). Drawer systems and accessories are outside Nucleus's module bill; the quotes show what they added.</p>
      ${srcs()}`;
    $('#mkind').onclick = (e) => { const b = e.target.closest('button'); if (b) { MS.kind[SET] = b.dataset.k; kitchen(m); } };
    $('#mbr').onclick = (e) => { const b = e.target.closest('button'); if (b) { MS.brand = b.dataset.k; kitchen(m); } };
    $('#mq').oninput = (e) => { MS.q = e.target.value; clearTimeout(kitchen.t); kitchen.t = setTimeout(() => { kitchen(m); const i = $('#mq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    $('#mrev').onclick = () => H.go('loops');
    m.querySelectorAll('[data-box]').forEach((tr) => tr.addEventListener('click', () => boxDrawer(boxes.get(tr.dataset.box))));
    m.querySelectorAll('[data-mod]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); moduleDrawer(Number(a.dataset.mod)); }));
    m.addEventListener('click', onEs);
  }
  // a box's construction, as the module homes chose most names it
  const mostBuilt = (v) => [...v].sort((a, b) => (b.use?.homes ?? 0) - (a.use?.homes ?? 0))[0]?.built ?? '';
  // one SAP code, or how many a material's quote lines carry (edge-band lines repeat the codes of the panels they edge)
  const sapText = (codes) => (!codes?.length ? '' : codes.length === 1 ? codes[0] : `${codes.length} codes on quotes`);
  // a bill line's SAP code, from the quote lines (45 + core rate, 21 + edge band, 25 + hardware, 24 + handle, 27 + leg)
  function sapOf(key) {
    const [k, id] = String(key).split('.'), pre = { core: '45', eb: '21', hw: '25', handle: '24', leg: '27', front: '45' }[k];
    if (!pre) return '';
    const nid = Number(`${pre}${k === 'front' ? id.split('+')[0] : id}`), hit = L.materials.find((r) => r.nid === nid && r.sap.length);
    return hit ? sapText(hit.sap) : '';
  }
  const panelTable = (v) => `<div class="tw tall"><table class="tree"><thead><tr><th>Module</th><th>Homes</th><th>Price at its size</th><th>Cost</th><th>End state</th></tr></thead><tbody>
    ${v.map((x) => `<tr><td>${tg(x.brand)} <a href="#" data-mod="${x.id}"><b>${H.esc(x.code)}</b></a> ${H.esc(x.name)}<div class="why">${H.esc(x.type)}</div></td><td>${homes(x)}</td><td>${x.price != null ? H.rs(x.price) : x.use?.sp ? `${H.rs(x.use.sp)} <span class="muted small">quotes</span>` : 'n/a'}</td><td>${x.cost != null ? H.rs(x.cost) : 'n/a'}</td><td>${esBtns(x.key)}</td></tr>`).join('')}</tbody></table></div>`;

  function boxDrawer(v) {
    const x = v[0], sorted = [...v].sort((a, b) => (b.use?.homes ?? 0) - (a.use?.homes ?? 0));
    const body = `<p class="sub">${H.esc(kindLabel(kindOf(x)))} box: ${H.esc(x.boxDesc)}. ${H.fmt(v.length)} modules are built on it; they differ only in their inner set, drawers or fronts, so by rule M4 they are one module with those as its configuration. The most chosen ones are the natural configurations.${alsoText(v) ? ` It is ${H.esc(alsoText(v))}: one module across rooms.` : ''}</p>
      <div class="tw"><table><thead><tr><th>Module</th><th>Homes</th><th>Inner set</th><th>Fronts</th><th>Price at its size</th><th>Across its widths</th><th>Quotes, a piece</th><th>End state</th></tr></thead><tbody>
      ${sorted.map((y) => `<tr><td>${tg(y.brand)} <a href="#" data-mod="${y.id}"><b>${H.esc(y.code)}</b></a><div class="why">${H.esc(y.name)}</div></td><td>${homes(y)}</td><td class="small">${H.esc(y.innerSet.join(', ') || 'none')}${y.drawers ? `<div class="why">${y.drawers} drawer${y.drawers > 1 ? 's' : ''}</div>` : ''}</td><td class="small">${H.esc(y.frontSet.join(', ') || 'none')}</td>
        <td class="small">${y.price != null ? H.rs(y.price) : '<span class="muted">no markup</span>'}<div class="why">cost ${H.rs(y.cost)} · ${y.ref.W} x ${y.ref.D} x ${y.ref.H}</div></td><td class="small">${y.range ? `${y.range.w[0]} to ${y.range.w[1]} mm: ${y.range.price ? rng(...y.range.price) : `cost ${rng(...y.range.cost)}`}` : 'n/a'}</td>
        <td class="small">${y.use?.sp ? `${H.rs(y.use.sp)}<div class="why">cost ${H.rs(y.use.cost)}</div>` : '<span class="muted">none</span>'}</td><td>${esBtns(y.key)}</td></tr>`).join('')}</tbody></table></div>`;
    H.openDrawer(`Modules / ${SI().crumb} / a box`, `${kindLabel(kindOf(x))}: ${x.boxDesc}`, body);
    const dw = $('#dwBody');
    dw.querySelectorAll('[data-mod]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); moduleDrawer(Number(a.dataset.mod)); }));
    dw.onclick = onEs;
  }

  // a bill line's material, named from the baseline where it can be
  function materialName(key) {
    const [k, id] = String(key).split('.'), n = Number(id);
    const C = I?.categories ?? {};
    if (k === 'core') { const b = C.boards?.items?.find((x) => Number(x.id) === n); return b ? b.name : `Board ${n}`; }
    if (k === 'eb') { const r = C.edgebands?.rows?.find((x) => Number(x.id) === n); return r ? r.name : `Edge band ${n}`; }
    if (k === 'hw') { const r = C.hardware?.rows?.find((x) => Number(x.id) === n) ?? C.accessories?.rows?.find((x) => Number(x.id) === n); return r ? r.name : `Hardware ${n}`; }
    if (k === 'handle') { const r = C.handles?.rows?.find((x) => Number(x.id) === n); return r ? r.name : `Handle ${n}`; }
    if (k === 'leg') { const r = C.glass?.rows?.find((x) => x.key === `legs:${n}`); return r ? r.name : `Leg ${n}`; }
    if (k === 'front') { const [core, face, back] = id.split('+').map(Number); const b = C.boards?.items?.find((x) => Number(x.id) === core); const s = (f) => C.shades?.rows?.find((r) => r.series?.id === f)?.series?.name ?? `series ${f}`; return `${b?.name ?? `core ${core}`}, face ${s(face)}, back ${s(back)}`; }
    return key;
  }
  // a front shade from a quote ("series id|name_maker code"), with its picture from the laminate list
  function shadeCell(k, h, brand) {
    const sn = k.split('|').slice(1).join('|'), i = sn.lastIndexOf('_'), name = i > 0 ? sn.slice(0, i) : sn, code = i > 0 ? sn.slice(i + 1) : '';
    const ph = I?.categories?.shades?.phys ? Object.values(I.categories.shades.phys).find((p) => code && String(p.code).toUpperCase().startsWith(code.toUpperCase())) : null;
    const sw = ph?.picture ? `<img class="sw" src="/pictures/${H.esc(ph.picture.file)}" alt="" loading="lazy">` : ph?.colour?.hex ? `<span class="sw" style="background:${H.esc(ph.colour.hex)}"></span>` : '<span class="sw none"></span>';
    return `<tr><td>${sw} ${H.esc(name)} <span class="muted">${H.esc(code)}</span></td><td class="n">${H.fmt(h)}</td></tr>`;
  }

  // a module's price and material margin, from the pricing build when it is there
  let PX = null;
  function priceBlock(x) {
    const p = PX?.modules?.[x.id]; if (!p) return '';
    const qq = p.quote, b = p.bill, f = floors();
    const tag = (m) => (m == null ? '' : m * 100 < f.floor ? ' <span class="down">under the floor</span>' : m * 100 < f.target ? ' <span class="muted">under the target</span>' : '');
    return `<h3 class="sec">Price and margin</h3>
      <div class="kpis">${qq ? `${H.kpi(H.rs(qq.perPiece?.list), 'quoted list, a piece')}${H.kpi(H.rs(qq.perPiece?.net), `paid after discount (${pct(qq.discount)} off)`)}${H.kpi(H.rs(qq.perPiece?.cost), `materials at ${qq.dcOwn != null ? 'DesignCafe\'s ' : ''}buying price${qq.assumed ? ', assumed' : ''}`)}${H.kpi(pct(qq.margin), 'material margin after discount')}${qq.afterConv != null ? H.kpi(pct(qq.afterConv), 'after factory, installation and logistics') : ''}` : H.kpi('n/a', 'not on quotes')}${b?.list ? H.kpi(pct(b.marginNet), `Nucleus's bill: ${H.rs(b.list)} list, materials ${H.rs(b.buy)}, at the brand's median discount`) : ''}</div>
      ${qq ? `<p class="sub">Material margin after discount ${pct(qq.margin)}${tag(qq.margin)}; at list ${pct(qq.listMargin)}. Hardware is ${pct(qq.hwShare)} of its list. ${qq.afterConv != null ? `After DesignCafe's factory processing, installation and logistics (${H.rs(qq.conv)} on what homes paid for it, spread by value from its SKU Insights) ${pct(qq.afterConv)}.${qq.dcOwn != null ? ` ${pct(qq.dcOwn)} of its material cost is at DesignCafe's own buying price.` : ''}` : 'Gross margin is lower by factory, logistics and installation, which no source here carries.'}${qq.service ? ` Labour lines (assembly and installation) of ${H.rs(qq.service)} are kept apart.` : ''}</p>
      <div class="tw"><table><thead><tr><th>Layer</th><th class="n">Paid after discount</th><th class="n">Materials</th><th class="n">Material margin</th></tr></thead><tbody>${ORDER.filter((k) => qq.layers[k]).map((k) => `<tr><td>${H.esc(LAYER[k])}</td><td class="n">${H.rs(qq.layers[k].net)}</td><td class="n">${H.rs(qq.layers[k].cost)}</td><td class="n">${pct(qq.layers[k].margin)}${tag(qq.layers[k].margin)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${b?.widths?.length ? `<p class="sub">Across its widths, at the median discount: ${b.widths.map(([w, m]) => `${w} mm ${pct(m)}`).join(', ')}.</p>` : ''}`;
  }

  let CX = null;
  const callBlock = (x) => { const c = CX?.modules?.[x.id]; return c ? `<div class="bnote"><b>Recommended:</b> ${callChip(c.call)} ${H.esc(c.reason)}${c.flags.length ? `<br><span class="small">${c.flags.map(H.esc).join('; ')}</span>` : ''}</div>` : ''; };
  async function moduleDrawer(id) {
    PX = S?.pricing ? await loadPricing().catch(() => null) : null;
    CX = S?.calls ? await loadCalls().catch(() => null) : null;
    H.openDrawer(`Modules / ${SI().crumb} / a module`, 'Loading…', '<p class="sub">Loading…</p>');
    const x = await fetch(`/api/module/${id}?set=${SET}`).then((r) => r.json()), lite = L.modules.find((y) => y.id === id), u = x.use, b = x.bill;
    const per = (v) => (u?.pieces ? Math.round(v / u.pieces) : null);
    const layers = ORDER.filter((k) => x.pieces.some((p) => p.layer === k) || b?.split?.[k] || u?.layers?.[k]);
    const twins = (x.twin ?? []).map((t) => L.modules.find((y) => y.id === t)).filter(Boolean);
    const body = `<p class="sub">${tg(x.brand)} ${H.esc(x.name)}. ${H.esc(x.type)}; ${H.esc(x.construction ?? '')}; fronts ${H.esc(x.frontCombo ?? 'n/a')}. Box: ${H.esc(x.boxDesc || 'not a carcass')}${x.boxMates > 1 ? `, shared with ${x.boxMates - 1} other modules` : ''}. Sizes: width ${x.size.w.join(' to ')}, height ${x.size.h.join(' to ')}, depth ${x.size.d.join(' to ')} mm.${twins.length ? ` Twin: ${twins.map((t) => `<a href="#" data-mod="${t.id}">${H.esc(t.code)}</a>`).join(', ')}.` : ''}${x.alsoBox?.length ? ` Its box is ${H.esc(alsoText([x]))}.` : ''}${x.use?.alsoIn?.length ? ` Its quotes include pieces quoted under ${H.esc([...new Set(x.use.alsoIn)].join(', '))}.` : ''}${x.cat ? ` In this set as ${H.esc(x.cat)} (by ${H.esc(x.catFrom ?? '')}).` : SET === 'other' ? ' In this set because no quote placed it and its type names no other set.' : ''}</p>
      <div class="kpis">${H.kpi(b?.total != null ? H.rs(b.total) : 'n/a', `price at ${b?.size.W} x ${b?.size.D} x ${b?.size.H} (${b?.size.from === 'quotes' ? 'most chosen' : 'typical'}), ${H.esc(x.product?.name ?? 'no markup')}`)}${H.kpi(H.rs(b?.cost), 'cost: quantities x base rates')}${H.kpi(u ? H.rs(per(Object.values(u.layers).reduce((a, l) => a + l.sp, 0))) : 'n/a', 'quotes: average price a piece')}${H.kpi(u ? H.fmt(u.homes) : '0', `homes (${u ? H.fmt(u.pieces) : 0} pieces)`)}</div>
      ${esBtns(x.key)}
      <h3 class="sec">Layers</h3><div class="tw"><table><thead><tr><th>Layer</th><th>Pieces (thickness, size in mm)</th><th class="n">Bill price</th><th class="n">Bill cost</th><th class="n">Quotes, a piece</th></tr></thead><tbody>
      ${layers.map((k) => `<tr><td><b>${H.esc(LAYER[k])}</b></td><td class="small">${x.pieces.filter((p) => p.layer === k).map((p) => `${H.esc(p.name)}${p.t ? ` <span class="muted">${p.t} mm, ${p.size.join(' x ')}</span>` : p.type ? ` <span class="muted">${H.esc(p.type)}</span>` : ''}`).join('<br>') || '<span class="muted">from quotes only</span>'}</td>
        <td class="n">${b?.split?.[k]?.price != null ? H.rs(b.split[k].price) : ''}</td><td class="n">${b?.split?.[k] ? H.rs(b.split[k].cost) : ''}</td><td class="n">${u?.layers?.[k] ? `${H.rs(per(u.layers[k].sp))}<div class="why">cost ${H.rs(per(u.layers[k].cost))}</div>` : ''}</td></tr>`).join('')}</tbody></table></div>
      ${callBlock(x)}${priceBlock(x)}
      <h3 class="sec">Every line of Nucleus's bill</h3><div class="tw tall"><table><thead><tr><th>Layer</th><th>Part</th><th>Material</th><th>SAP code</th><th class="n">Quantity</th><th class="n">Base rate</th><th class="n">Markup</th><th class="n">Amount</th><th class="n">Cost</th></tr></thead><tbody>
      ${(b?.lines ?? []).map((l) => `<tr><td class="small">${H.esc(LAYER[l.layer])}</td><td class="small">${H.esc(l.part)}</td><td class="small">${H.esc(materialName(l.key))}</td><td class="small">${H.esc(sapOf(l.key))}</td><td class="n">${l.qty} ${H.esc(l.unit)}</td><td class="n">${H.rs(l.rate)}</td><td class="n">${l.group === 'Panel' ? l.markup.toFixed(2) : '1'}</td><td class="n">${x.product ? H.rs(l.amount) : ''}</td><td class="n">${H.rs(l.cost)}</td></tr>`).join('')}</tbody></table></div>
      ${b?.missing?.length || b?.assumed?.length ? `<p class="sub">${[...(b.missing ?? []).map((s) => `Missing: ${s}`), ...(b.assumed ?? []).map((s) => `Assumed: ${s}`)].map(H.esc).join('<br>')}</p>` : ''}
      <div class="two"><div><h3 class="sec">Across its widths</h3><div class="tw"><table><thead><tr><th class="n">Width</th><th class="n">Price</th><th class="n">Cost</th></tr></thead><tbody>${(x.byWidth ?? []).map(([w, p, c]) => `<tr><td class="n">${w}</td><td class="n">${p != null ? H.rs(p) : ''}</td><td class="n">${H.rs(c)}</td></tr>`).join('')}</tbody></table></div></div>
        <div><h3 class="sec">Other cities, as a multiple of Bengaluru</h3>${x.cityFactors?.length ? `<div class="tw"><table><tbody>${[...x.cityFactors].sort((a, c) => c[1] - a[1]).map(([c, f]) => `<tr><td>${H.esc(c)}</td><td class="n">${f.toFixed(3)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="sub">No markup in Nucleus (every DesignCafe module): priced from quotes.</p>'}</div></div>
      <div class="two"><div><h3 class="sec">Sizes homes chose (W x D x H)</h3>${u?.sizes?.length ? `<div class="tw"><table><tbody>${u.sizes.map(([s, n]) => `<tr><td>${H.esc(s)}</td><td class="n">${H.fmt(n)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="sub">No home chose it in the 12 months.</p>'}</div>
        <div><h3 class="sec">Front shades homes chose</h3>${u?.shades?.length ? `<div class="tw"><table><thead><tr><th>Shade</th><th class="n">Homes</th></tr></thead><tbody>${u.shades.map(([k, h]) => shadeCell(k, h, x.brand)).join('')}</tbody></table></div>` : '<p class="sub">None on quotes.</p>'}</div></div>`;
    H.openDrawer(`Modules / ${SI().crumb} / a module`, `${x.code}: ${x.name}`, body);
    const dw = $('#dwBody');
    dw.querySelectorAll('[data-mod]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); moduleDrawer(Number(a.dataset.mod)); }));
    dw.onclick = onEs;
    void lite;
  }

  // ---------- materials: every board, laminate, edge band and hardware part on a set's quotes
  function materials(m) {
    const si = SI();
    const q = MS.mq.trim().toLowerCase(), tot = L.homesTotal;
    const rows = L.materials.filter((r) => r.type === MS.mat && (MS.mbrand === 'all' || r.br === MS.mbrand) && (!q || `${r.name} ${r.sap.join(' ')} ${r.nid}`.toLowerCase().includes(q)))
      .map((r) => ({ ...r, share: r.homes / Math.max(1, tot[r.br]) })).sort((a, b) => (MS.msort === 'low' ? a.homes - b.homes : b.homes - a.homes));
    const low = (r) => r.share < 0.01;
    const all = L.materials.filter((r) => r.type === MS.mat && (MS.mbrand === 'all' || r.br === MS.mbrand));
    m.innerHTML = `<div class="crumb">Modules / Materials</div><h2 class="pg">Materials</h2>
      <div class="flt">${setSeg()}</div>
      <p class="lede">Every board, laminate, edge band and hardware part on the ${H.esc(si.noun)} quotes of homes that reached R2P in the 12 months, with its SAP material code where the quote line carries one, the homes and modules it went into, and the quantity. <b>Low usage</b> marks a material in under 1% of the brand's homes with ${H.esc(si.had)}. The 1% line stays until the thresholds are set.</p>
      <div class="states">
        <div><h4>${H.esc(MATS.find(([k]) => k === MS.mat)[1])}</h4><div class="big">${H.fmt(all.length)}</div><p>on ${H.esc(si.noun)} quotes${MS.mbrand === 'all' ? ', both brands' : ''}</p></div>
        <div><h4>With a SAP code</h4><div class="big">${H.fmt(all.filter((r) => r.sap.length).length)}</div><p>HomeLane's lines carry the RM code; DesignCafe's only on hardware</p></div>
        <div><h4>Low usage</h4><div class="big">${H.fmt(all.filter((r) => r.homes / Math.max(1, tot[r.br]) < 0.01).length)}</div><p>in under 1% of the brand's homes with ${H.esc(si.had)}</p></div>
        <div class="ours"><h4>Recommended</h4><div class="big small2">Not yet</div><p>the material lists (loops 1.1 to 1.7) carry the calls</p></div>
      </div>
      <div class="flt"><div class="seg" id="mmat">${MATS.map(([k, l]) => `<button type="button" data-k="${H.esc(k)}" aria-pressed="${MS.mat === k}">${l}</button>`).join('')}</div>
        <div class="seg" id="mmbr">${[['all', 'Every brand'], ['HL', 'HomeLane'], ['DC', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${MS.mbrand === k}">${l}</button>`).join('')}</div>
        <div class="seg" id="msort">${[['low', 'Least used first'], ['high', 'Most used first']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${MS.msort === k}">${l}</button>`).join('')}</div>
        <input type="search" id="mmq" placeholder="Search a name or SAP code" value="${H.esc(MS.mq)}"></div>
      <div class="tw tall"><table><thead><tr><th>Material</th><th>SAP code</th><th class="n">Homes</th><th class="n">Modules</th><th class="n">Quantity</th><th class="n">Cost</th></tr></thead><tbody>
      ${rows.slice(0, 600).map((r) => `<tr><td>${tg(r.br)} ${H.esc(r.name)}<div class="why">Nucleus ${r.nid}</div></td><td class="small" title="${H.esc(r.sap.join(', '))}">${H.esc(sapText(r.sap) || 'none on the line')}</td><td class="n">${H.fmt(r.homes)} <span class="muted">(${(100 * r.share).toFixed(r.share < 0.1 ? 1 : 0)}%)</span>${low(r) ? ' <span class="down">low usage</span>' : ''}</td><td class="n">${H.fmt(r.modules)}</td><td class="n">${H.fmt(r.qty)} ${H.esc(r.unit || (r.type === 'Edgeband' ? 'm' : 'sq ft'))}</td><td class="n">${H.rs(r.cost)}</td></tr>`).join('')}</tbody></table></div>
      ${rows.length > 600 ? `<p class="sub">Showing 600 of ${H.fmt(rows.length)}; search to narrow.</p>` : ''}${srcs()}`;
    onSet(m, materials);
    $('#mmat').onclick = (e) => { const b = e.target.closest('button'); if (b) { MS.mat = b.dataset.k; materials(m); } };
    $('#mmbr').onclick = (e) => { const b = e.target.closest('button'); if (b) { MS.mbrand = b.dataset.k; materials(m); } };
    $('#msort').onclick = (e) => { const b = e.target.closest('button'); if (b) { MS.msort = b.dataset.k; materials(m); } };
    $('#mmq').oninput = (e) => { MS.mq = e.target.value; clearTimeout(materials.t); materials.t = setTimeout(() => { materials(m); const i = $('#mmq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  }

  // ---------- construction principles: what the configuration tool will follow, kitchen units first
  function principlesPage(m) {
    const R = L.principles, areas = [...new Set(R.principles.map((p) => p.area))];
    const si = SI();
    m.innerHTML = `<div class="crumb">Modules / Construction principles</div><h2 class="pg">Construction principles</h2>
      <div class="flt">${setSeg()}</div>
      <p class="lede">The rules the configuration tool will follow, built up as each set of modules is listed: kitchen units (K), then wardrobes (W), lofts (L) and storage (S), then beds (B), kids' furniture (C), jaali (J) and panels (O); pricing (P) is on the pricing page. Each is a plain rule with its evidence and its exceptions, and stays a <b>draft until its owners confirm it</b>. ${SET === 'kitchen' ? 'Measured facts come from Module Analytics\' reading of every module of the kind' : 'Measured facts come from this loop\'s own modules, weighted by the pieces homes chose'}; the unbundling rules (one module a box, the front a choice, one inner set, the drawer box its own module) are the system's construction rules.</p>
      <div class="states">
        <div><h4>Principles</h4><div class="big">${H.fmt(R.principles.length)}</div><p>${areas.map((a) => `${H.esc(a)} ${R.principles.filter((p) => p.area === a).length}`).join(', ')}</p></div>
        <div><h4>${H.esc(si.title)}</h4><div class="big">${H.fmt(R.totals.modules)}</div><p>live modules${R.totals.cabinets != null ? `: ${H.fmt(R.totals.cabinets)} cabinets` : ''} on ${H.fmt(R.totals.boxes)} boxes</p></div>
        <div><h4>Status</h4><div class="big small2">All draft</div><p>confirmed or changed by their owners before the tool is built on them</p></div>
      </div>
      ${areas.map((a) => `<h3 class="sec">${H.esc(a)}</h3><div class="tw"><table><thead><tr><th style="width:24%">Principle</th><th>Rule</th><th>Evidence</th><th style="width:18%">Exceptions</th></tr></thead><tbody>
        ${R.principles.filter((p) => p.area === a).map((p) => `<tr><td><b>${H.esc(p.id)}. ${H.esc(p.title)}</b><div class="why">${H.esc(p.source)} · ${H.esc(p.status)}</div></td><td>${H.esc(p.rule)}</td><td class="small">${H.esc(p.evidence)}</td><td class="small">${H.esc(p.exceptions || 'none recorded')}</td></tr>`).join('')}</tbody></table></div>`).join('')}
      ${srcs()}`;
    onSet(m, principlesPage);
  }

  // ---------- pricing and margins: what every module sells for, what its materials cost, after each home's discount
  async function pricingPage(m) {
    const P = await loadPricing(), si = SI(), br = MS.pbrand, f = floors();
    const t = P.totals[br]?.all, mods = Object.values(P.modules).filter((x) => (x.brand === 'HL') === (br === 'HL') && x.quote);
    const under = mods.filter((x) => x.quote.margin * 100 < f.floor), belowT = mods.filter((x) => x.quote.margin * 100 >= f.floor && x.quote.margin * 100 < f.target);
    const q = MS.pq.trim().toLowerCase(), shown = [...under, ...belowT].filter((x) => !q || `${x.code} ${x.name}`.toLowerCase().includes(q)).sort((a, b) => b.quote.net - a.quote.net);
    const bar = (v, max) => `<span class="pbar"><span style="width:${Math.max(1, Math.round((100 * v) / Math.max(1, max)))}%"></span></span>`;
    const table = (o, label, order) => { const e = Object.entries(o ?? {}); if (order) e.sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])); const mx = Math.max(...e.map(([, v]) => v.net)); return `<div class="tw"><table><thead><tr><th>${label}</th><th class="n">Modules</th><th class="n">Paid after discount</th><th></th><th class="n">Materials</th><th class="n">Material margin</th></tr></thead><tbody>${e.map(([k, v]) => `<tr><td>${H.esc(LAYER[k] ?? k)}</td><td class="n">${H.fmt(v.modules)}</td><td class="n">${cr(v.net)}</td><td>${bar(v.net, mx)}</td><td class="n">${cr(v.cost)}</td><td class="n"><b>${pct(v.margin)}</b></td></tr>`).join('')}</tbody></table></div>`; };
    const BANDS = ['under 30%', '30 to 40%', '40 to 50%', '50 to 60%', '60 to 70%', '70 to 80%', '80% and over'], HW = ['under 10%', '10 to 25%', '25 to 50%', '50% and over', 'unknown'];
    const iq = MS.iq.trim().toLowerCase(), items = P.items.filter((i) => (MS.ityp === 'all' || i.type === MS.ityp) && (!iq || `${i.name ?? ''} ${i.nid} ${i.rm.join(' ')}`.toLowerCase().includes(iq))).sort((a, b) => a.ratio - b.ratio);
    m.innerHTML = `<div class="crumb">Modules / Pricing and margins</div><h2 class="pg">Pricing and margins</h2>
      <div class="flt">${setSeg()}<div class="seg" id="pbr">${[['HL', 'HomeLane'], ['DC', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${br === k}">${l}</button>`).join('')}</div></div>
      <p class="lede">What every ${H.esc(si.noun)} module sold for in the 12 months, what homes paid after their own discount, and what its materials cost at <b>buying prices</b> (SAP's valuation price for the item where its code gives it, else its type's measured ratio). The <b>material margin</b> is paid less materials, over paid. Gross margin is lower by factory conversion, logistics, installation and overheads${br === 'DC' && P.designcafe ? `: DesignCafe's own figures for these are taken off as the margin <b>after factory, installation and logistics</b>; its materials are at its own buying prices from its SKU Insights` : ', which no source here carries for HomeLane'}, so a module under the floor on materials is under it on gross margin too.</p>
      <div class="loopstrip"><b>Loop 2.3</b><span>Pricing and margins, build pass ${loopChip('2.3')}</span><button type="button" class="btn" id="mrev">Review</button></div>
      <div class="states">
        <div><h4>Quoted list</h4><div class="big">${cr(t.list)}</div><p>${H.fmt(t.modules)} modules on ${br === 'HL' ? 'HomeLane' : 'DesignCafe'} quotes, ${H.fmt(t.pieces)} pieces</p></div>
        <div><h4>Paid after discount</h4><div class="big">${cr(t.net)}</div><p>${pct(t.discount)} off list, each home's own discount${t.service ? `; labour lines of ${cr(t.service)} kept apart` : ''}</p></div>
        <div><h4>Materials at buying price</h4><div class="big">${cr(t.cost)}</div><p>${pct(t.cost / t.net)} of what homes paid; ${br === 'HL' ? `${pct(t.known / t.cost)} from items' own buying prices` : P.designcafe ? `${pct(t.known / t.cost)} at DesignCafe's own buying prices (its SKU Insights, ${H.esc(P.designcafe.conversion?.period ?? '')}), the rest at its own ratio for the class or HomeLane's` : 'at HomeLane\'s ratios (assumed)'}</p></div>
        <div class="ours"><h4>Material margin</h4><div class="big">${pct(t.margin)}</div><p>${H.fmt(under.length)} modules under the ${f.floor}% floor, ${H.fmt(belowT.length)} more under the ${f.target}% target</p></div>
        ${br === 'DC' && t.afterConv != null ? (() => { const c = P.designcafe.conversion; return `<div><h4>After factory, installation and logistics</h4><div class="big">${pct(t.afterConv)}</div><p>DesignCafe's own: factory processing ${pct(c.ofModular.factory)}, installation ${pct(c.ofModular.installation)}, logistics ${pct(c.ofModular.logistics)} of modular value (${cr(c.all)} over ${H.fmt(c.homes)} homes handed over, ${H.esc(c.period)}), spread on modules by what homes paid</p></div>`; })() : ''}
      </div>
      <form class="flt" id="pfloor"><span class="small muted">Mark modules against: floor</span><input type="number" id="pf" min="0" max="95" value="${f.floor}" style="width:70px" aria-label="Floor, per cent"><span class="small muted">% and target</span><input type="number" id="pt" min="0" max="95" value="${f.target}" style="width:70px" aria-label="Target, per cent"><span class="small muted">%</span><button type="submit" class="btn ghost">Save</button><span class="small muted" id="pmsg" role="status">${S?.settings?.margins ? '' : 'the default floor and target, until their owners set them for the catalogue'}</span></form>
      <div class="bnote"><b>How a price is made:</b> each panel's board and laminates at their Nucleus base rate times the module's markup; edge band and hardware at their base rate, no markup. <b>The base rate is not the cost:</b> boards buy at ${P.ratios['Core Material']} of it, laminates ${P.ratios['Family & Variant']}, hardware ${P.ratios.Hardware}. So a module's margin falls as its hardware share rises.</div>
      <div class="two"><div><h3 class="sec">By layer</h3>${table(P.layers[br], 'Layer', ORDER)}</div><div><h3 class="sec">By group</h3>${table(P.groups[br], 'Group')}</div></div>
      <div class="two"><div><h3 class="sec">Modules by material margin</h3>${table(P.bands[br], 'Material margin', BANDS)}</div><div><h3 class="sec">By hardware share of list</h3>${table(P.hwBands[br], 'Hardware share', HW)}</div></div>
      <h3 class="sec">Under the floor or the target (${H.fmt(under.length + belowT.length)})</h3>
      <div class="flt"><input type="search" id="ppq" placeholder="Search a code or name" value="${H.esc(MS.pq)}"></div>
      <div class="tw tall"><table><thead><tr><th>Module</th><th>Group</th><th class="n">Pieces</th><th class="n">List, a piece</th><th class="n">Paid, a piece</th><th class="n">Materials, a piece</th><th class="n">Material margin</th><th class="n">Hardware share</th></tr></thead><tbody>
      ${shown.slice(0, 300).map((x) => `<tr><td>${tg(x.brand)} <a href="#" data-mod="${x.id}"><b>${H.esc(x.code)}</b></a><div class="why">${H.esc(x.name)}</div></td><td class="small">${H.esc(x.carcass ? x.group : 'Panels and fillers')}</td><td class="n">${H.fmt(x.quote.pieces)}</td><td class="n">${H.rs(x.quote.perPiece?.list)}</td><td class="n">${H.rs(x.quote.perPiece?.net)}</td><td class="n">${H.rs(x.quote.perPiece?.cost)}${x.quote.assumed ? ' <span class="muted small">assumed</span>' : ''}</td><td class="n"><b>${pct(x.quote.margin)}</b> ${x.quote.margin * 100 < f.floor ? '<span class="down">under the floor</span>' : '<span class="muted">under the target</span>'}</td><td class="n">${pct(x.quote.hwShare)}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">None.</td></tr>'}</tbody></table></div>
      <h3 class="sec">Boxes, most paid first</h3><div class="tw tall"><table><thead><tr><th>Box</th><th class="n">Modules on quotes</th><th class="n">Paid after discount</th><th class="n">Material margin</th><th class="n">Its modules, lowest to highest</th></tr></thead><tbody>
      ${P.boxes.filter((b) => b.group !== 'Panels and fillers').slice(0, 40).map((b) => `<tr><td><b>${H.esc(kindLabel(b.group))}: ${H.esc(b.desc)}</b><div class="why">${H.esc(b.top.join(', '))}</div></td><td class="n">${H.fmt(b.used)} of ${H.fmt(b.modules)}</td><td class="n">${cr(b.net)}</td><td class="n"><b>${pct(b.margin)}</b></td><td class="n">${pct(b.lo)} to ${pct(b.hi)}</td></tr>`).join('')}</tbody></table></div>
      <h3 class="sec">Buying prices against Nucleus's base rate (${H.fmt(P.items.length)} items)</h3>
      <div class="flt"><div class="seg" id="pit">${[['all', 'Every type'], ['Core Material', 'Boards'], ['Family & Variant', 'Laminates'], ['Hardware', 'Hardware']].map(([k, l]) => `<button type="button" data-k="${H.esc(k)}" aria-pressed="${MS.ityp === k}">${l}</button>`).join('')}</div><input type="search" id="piq" placeholder="Search a name, Nucleus ID or SAP code" value="${H.esc(MS.iq)}"></div>
      <div class="tw tall"><table><thead><tr><th>Item</th><th>SAP code</th><th class="n">Nucleus base rate</th><th class="n">Buying price</th><th class="n">Buying over base</th></tr></thead><tbody>
      ${items.slice(0, 400).map((i) => `<tr><td>${H.esc(i.name ?? `Nucleus ${i.nid}`)}<div class="why">${H.esc(i.type)} · Nucleus ${i.nid}</div></td><td class="small">${H.esc(i.rm.join(', '))}</td><td class="n">${H.rs(i.base)}</td><td class="n">${H.rs(i.buy)}</td><td class="n">${i.ratio.toFixed(2)}</td></tr>`).join('')}</tbody></table></div>
      ${items.length > 400 ? `<p class="sub">Showing 400 of ${H.fmt(items.length)}; search to narrow.</p>` : ''}
      <h3 class="sec">Pricing principles (draft)</h3><div class="tw"><table><thead><tr><th style="width:22%">Principle</th><th>Rule</th><th>Evidence</th><th style="width:18%">Exceptions</th></tr></thead><tbody>
      ${P.principles.map((p) => `<tr><td><b>${H.esc(p.id)}. ${H.esc(p.title)}</b><div class="why">${H.esc(p.source)} · ${H.esc(p.status)}</div></td><td>${H.esc(p.rule)}</td><td class="small">${H.esc(p.evidence)}</td><td class="small">${H.esc(p.exceptions || 'none recorded')}</td></tr>`).join('')}</tbody></table></div>
      <div class="srcs"><b>Sources</b><ul>
        <li>Snowflake quote lines (scripts/modules-margins.sql): every line of the set's modules on the R2P quote of each home that reached R2P in the 12 months, its list price and Nucleus base rate</li>
        <li>Each home's discount: HomeLane's woodwork before and after discount (CATEGORY_WW_AND_ACC); DesignCafe's current modular value against its quoted list (DC_LEAD_CATEGORY_HANDOVER_DATA)</li>
        <li>Buying prices: SAP's valuation price (stock value over stock quantity, used as a unit price only; no stock figure is kept), for the line's own item by its RM code; boards and laminates a sheet over its size</li>
        <li>Nucleus's bill (loops 2.1 and 2.2), costed line by line at the same buying prices</li></ul>
        ${H.esc(P.rule)}. Built ${H.esc(P.made.slice(0, 16).replace('T', ' '))}. Every keep or discontinue is a proposal: the catalogue leaders make the final call.</div>`;
    onSet(m, pricingPage);
    $('#pbr').onclick = (e) => { const b = e.target.closest('button'); if (b) { MS.pbrand = b.dataset.k; pricingPage(m); } };
    $('#pit').onclick = (e) => { const b = e.target.closest('button'); if (b) { MS.ityp = b.dataset.k; pricingPage(m); } };
    const typed = (id, key) => { $(id).oninput = (e) => { MS[key] = e.target.value; clearTimeout(pricingPage.t); pricingPage.t = setTimeout(async () => { await pricingPage(m); const i = $(id); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); }; };
    typed('#ppq', 'pq'); typed('#piq', 'iq');
    $('#mrev').onclick = () => H.go('loops');
    $('#pfloor').onsubmit = async (e) => {
      e.preventDefault();
      const r = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cat: 'pricing', margins: { floor: Number($('#pf').value), target: Number($('#pt').value) } }) });
      if (r.ok) { S.settings = await r.json(); pricingPage(m); } else $('#pmsg').textContent = (await r.json()).error;
    };
    m.querySelectorAll('[data-mod]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); moduleDrawer(Number(a.dataset.mod)); }));
  }

  // ---------- our draft keep or discard call on every module
  async function callsPage(m) {
    const C = await loadCalls(), si = SI(), br = MS.cbrand, sm = C.summary[br], R = C.rules;
    const all = Object.values(C.modules).filter((x) => (x.brand === 'HL') === (br === 'HL'));
    const q = MS.cq.trim().toLowerCase(), rows = all.filter((x) => (MS.ccall === 'all' || x.call === MS.ccall) && (!MS.crep || x.flags.some((f) => f.startsWith('reprice'))) && (!q || `${x.code} ${x.name} ${x.into ?? ''}`.toLowerCase().includes(q)))
      .sort((a, b) => CALL_ORDER.indexOf(a.call) - CALL_ORDER.indexOf(b.call) || b.pieces - a.pieces);
    const pc = (v) => `${Math.round(v * 100)}%`;
    m.innerHTML = `<div class="crumb">Modules / Module calls</div><h2 class="pg">Keep or discard: modules</h2>
      <div class="flt">${setSeg()}<div class="seg" id="cbr">${[['HL', 'HomeLane'], ['DC', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${br === k}">${l}</button>`).join('')}</div></div>
      <p class="lede">The system's recommendation on every live ${H.esc(si.noun)} module, from what homes chose in the 12 months to R2P, the box rule (M4: modules on one box are one module, its most chosen configurations kept) and the margins. It comes from the rules below, applied the same way to every module. <b>People record the final call</b> with Keep or Discard, and the Category team makes each switch through the impact check.</p>
      <div class="loopstrip"><b>Loop 2.5</b><span>Module calls, build pass ${loopChip('2.5')}</span><button type="button" class="btn" id="mrev">Review</button></div>
      <div class="states">
        <div><h4>Today</h4><div class="big">${H.fmt(sm.all.modules)}</div><p>live modules</p></div>
        <div class="ours"><h4>After the calls</h4><div class="big">${H.fmt(sm.after.modules)}</div><p>modules on ${H.fmt(sm.after.boxes)} boxes, plus the configurations merged into them</p></div>
        <div><h4>Under the floor</h4><div class="big">${H.fmt(sm.all.reprice)}</div><p>kept or merged, flagged to reprice (margin never cuts a module)</p></div>
      </div>
      <div class="tw"><table><thead><tr><th>Recommended</th><th class="n">Modules</th><th class="n">Pieces homes chose</th><th class="n">Of what homes paid</th></tr></thead><tbody>
      ${CALL_ORDER.map((k) => `<tr class="click" data-call="${H.esc(k)}"><td>${callChip(k)}</td><td class="n">${H.fmt(sm[k].modules)}</td><td class="n">${H.fmt(sm[k].pieces)} <span class="muted">(${pc(sm[k].share)})</span></td><td class="n">${pc(sm[k].netShare)}</td></tr>`).join('')}</tbody></table></div>
      <div class="flt"><div class="seg" id="ccall">${[['all', 'Every call'], ...CALL_ORDER.map((k) => [k, k])].map(([k, l]) => `<button type="button" data-k="${H.esc(k)}" aria-pressed="${MS.ccall === k}">${H.esc(l)}</button>`).join('')}</div>
        <label class="small"><input type="checkbox" id="crep" ${MS.crep ? 'checked' : ''}> Under the floor only</label>
        <input type="search" id="ccq" placeholder="Search a code, name or configuration" value="${H.esc(MS.cq)}"></div>
      <div class="tw tall"><table><thead><tr><th>Module</th><th>Recommended</th><th>Why</th><th class="n">Homes</th><th class="n">Pieces</th><th class="n">Material margin</th><th>End state</th></tr></thead><tbody>
      ${rows.slice(0, 400).map((x) => `<tr><td>${tg(x.brand)} <a href="#" data-mod="${x.id}"><b>${H.esc(x.code)}</b></a><div class="why">${H.esc(x.name)} · ${H.esc(kindLabel(x.group))}</div></td><td>${callChip(x.call)}${x.into ? `<div class="why">into ${H.esc(x.into)}</div>` : ''}</td><td class="small">${H.esc(x.reason)}${x.flags.length ? `<div class="why">${x.flags.map(H.esc).join('; ')}</div>` : ''}</td><td class="n">${H.fmt(x.homes)}</td><td class="n">${H.fmt(x.pieces)}</td><td class="n">${x.margin == null ? '' : pct(x.margin)}</td><td>${esBtns(`module:${x.id}`)}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">None.</td></tr>'}</tbody></table></div>
      ${rows.length > 400 ? `<p class="sub">Showing 400 of ${H.fmt(rows.length)}; search or pick a call to narrow.</p>` : ''}
      <h3 class="sec">The rules, in order</h3><ol class="plain small">
        <li><b>No home chose it in 12 months:</b> Discontinue if it has been in Nucleus over 6 months (since before ${H.esc(R.newSince)}), else Keep, too new to judge.</li>
        <li><b>A storage or loft module on a kitchen box, under the same code:</b> Merge into the kitchen's module, one module across rooms.</li>
        <li><b>On a box with other modules:</b> its configurations (inner set, drawers, number of fronts) ranked by the pieces homes chose; the most chosen are its main configurations (up to ${R.presetMax}, until they carry ${Math.round(R.presetCover * 100)}% of the box's pieces), each kept under its most chosen plain code. A front variant (G-profile, push-to-open, glass, aluminium glass) merges into its main configuration; any other module merges into the box as a configuration. Gola is a box of its own (K9).</li>
        <li><b>Its own design:</b> Close to new designs if no home chose it in the last 6 months (homes from earlier may still be in production); Keep at or above ${R.lowShare * 100}% of the brand's homes in the set (the artifact's demand line); else Review.</li>
        <li><b>Margin never cuts:</b> a kept or merged module under the ${Math.round(R.floor * 100)}% floor${R.floorSet ? '' : ' (the default marker until its owners set it)'} is flagged to reprice.</li></ol>
      <h3 class="sec">Checked by code</h3><ol class="steps">${C.checks.map((x) => `<li><span class="ic ${x.ok === true ? 'ok' : x.ok === false ? 'no' : 'na'}">${x.ok === true ? '✓' : x.ok === false ? '!' : '·'}</span><span class="t">${H.esc(x.t)}</span><span class="s">${H.esc(x.say)}</span></li>`).join('')}</ol>
      ${srcs()}`;
    onSet(m, callsPage);
    $('#cbr').onclick = (e) => { const b = e.target.closest('button'); if (b) { MS.cbrand = b.dataset.k; callsPage(m); } };
    $('#ccall').onclick = (e) => { const b = e.target.closest('button'); if (b) { MS.ccall = b.dataset.k; callsPage(m); } };
    m.querySelectorAll('tr[data-call]').forEach((tr) => tr.addEventListener('click', () => { MS.ccall = tr.dataset.call; callsPage(m); }));
    $('#crep').onchange = (e) => { MS.crep = e.target.checked; callsPage(m); };
    $('#ccq').oninput = (e) => { MS.cq = e.target.value; clearTimeout(callsPage.t); callsPage.t = setTimeout(async () => { await callsPage(m); const i = $('#ccq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    $('#mrev').onclick = () => H.go('loops');
    m.querySelectorAll('[data-mod]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); moduleDrawer(Number(a.dataset.mod)); }));
    m.addEventListener('click', onEs);
  }

  // ---------- the year's quotes: how many, how far they got, and what they were made of
  async function quotesPage(m) {
    if (!QD) { const r = await fetch('/api/quotes'); if (!r.ok) throw new Error((await r.json()).error ?? 'could not load the quotes'); QD = await r.json(); }
    const D = QD, br = MS.qbrand, inB = (b) => br === 'all' || b === br, pc = (a, b) => (b ? `${((100 * a) / b).toFixed(a / b < 0.01 ? 2 : 1)}%` : '');
    const STAGES = [['design_start', 'Booked (design start)'], ['design_finalized', 'Design finalised'], ['measurement_start', 'Measurement'], ['production_start', 'R2P (production start)'], ['delivery_of_material', 'Material delivered'], ['handover', 'Handed over']];
    const f = (b, st) => D.funnel.find((x) => x.br === b && x.stage === st);
    const T = { homes: 0, value: 0, pieces: 0 }; for (const b of ['HL', 'DC']) if (inB(b)) { T.homes += D.totals[b].homes; T.value += D.totals[b].value; T.pieces += D.totals[b].pieces; }
    const sortv = (a, b) => (MS.qorder === 'high' ? b.value - a.value : a.value - b.value);
    // quantity, in each line's own unit (PD, 28 Nov 2026: a cheap item many homes used in numbers can't really go)
    const qn = (n) => (n == null ? '' : n >= 1e5 ? `${(n / 1e5).toLocaleString('en-IN', { maximumFractionDigits: 1 })} L` : n >= 100 ? Math.round(n).toLocaleString('en-IN') : n.toLocaleString('en-IN', { maximumFractionDigits: 1 }));
    const qu = (o) => Object.entries(o ?? {}).sort((a, b) => b[1] - a[1]).map(([u, n]) => `${qn(n)} ${H.esc(u)}`).join(' · ');
    const typeQ = (type) => { const o = {}; for (const b of ['HL', 'DC']) if (inB(b)) for (const [u, n] of Object.entries(D.typeQty?.[b]?.[type] ?? {})) o[u] = (o[u] ?? 0) + n; return o; };
    const sortItems = MS.qsort === 'q' ? (a, b) => (MS.qorder === 'high' ? 1 : -1) * ((b.q ?? 0) - (a.q ?? 0)) : MS.qsort === 'homes' ? (a, b) => (MS.qorder === 'high' ? 1 : -1) * (b.homes - a.homes) : sortv;
    const cats = Object.values(D.cats.filter((c) => inB(c.br)).reduce((o, c) => { const k = c.cat, x = (o[k] ??= { cat: k, homes: 0, value: 0, pieces: 0, modules: 0 }); x.homes += c.homes; x.value += c.value; x.pieces += c.pieces; x.modules += c.modules; return o; }, {})).sort(sortv);
    const types = Object.values(D.types.filter((c) => inB(c.br)).reduce((o, c) => { const x = (o[c.type] ??= { type: c.type, homes: 0, value: 0 }); x.homes += c.homes; x.value += c.value; return o; }, {})).sort(sortv);
    const TN = { 'Core Material': 'Boards (cores)', 'Family & Variant': 'Laminates and finishes', Edgeband: 'Edge bands', Hardware: 'Hardware' };
    const iq = MS.qq.trim().toLowerCase(), items = D.items.filter((i) => inB(i.br) && (MS.qtype === 'all' || i.type === MS.qtype) && (!iq || `${i.name} ${i.nid}`.toLowerCase().includes(iq))).sort(sortItems);
    const itot = items.reduce((a, i) => a + i.value, 0);
    let run = 0;
    const bar = (v, max) => `<span class="pbar"><span style="width:${Math.max(1, Math.round((100 * v) / Math.max(1, max)))}%"></span></span>`;
    const cmax = Math.max(...cats.map((c) => c.value)), tmax = Math.max(...types.map((c) => c.value));
    m.innerHTML = `<div class="crumb">Modules / Quotes, 12 months</div><h2 class="pg">Quotes in the last 12 months</h2>
      <p class="lede">Every SpaceCraft Pro quote of the 12 months to 28 Nov 2026, both brands: how many there were, how far their homes got, and what the quotes of the homes that reached R2P were made of. Everything in Atom is read from those R2P quotes, one a home (its R2P quote, the latest production start quote on or before its R2P date).</p>
      <div class="states">
        <div><h4>HomeLane quotes</h4><div class="big">${H.fmt(D.all.HL.quotes)}</div><p>for ${H.fmt(D.all.HL.homes)} homes; ${H.fmt(f('HL', 'design_start').homes)} booked, ${H.fmt(f('HL', 'production_start').homes)} reached R2P</p></div>
        <div><h4>DesignCafe quotes</h4><div class="big">${H.fmt(D.all.DC.quotes)}</div><p>for ${H.fmt(D.all.DC.homes)} homes; ${H.fmt(f('DC', 'design_start').homes)} booked, ${H.fmt(f('DC', 'production_start').homes)} reached R2P</p></div>
        <div class="ours"><h4>Quotes we read</h4><div class="big">${H.fmt(D.looked.HL + D.looked.DC)}</div><p>one a home that reached R2P: HomeLane ${H.fmt(D.looked.HL)}, DesignCafe ${H.fmt(D.looked.DC)}; ${cr(D.totals.HL.value)} and ${cr(D.totals.DC.value)} at list</p></div>
      </div>
      <h3 class="sec">How far the year's quotes got</h3>
      <div class="tw"><table><thead><tr><th>Stage</th><th class="n">HomeLane quotes</th><th class="n">HomeLane homes</th><th class="n">DesignCafe quotes</th><th class="n">DesignCafe homes</th></tr></thead><tbody>
      ${STAGES.map(([k, l]) => `<tr><td>${H.esc(l)}</td>${['HL', 'DC'].map((b) => { const x = f(b, k); return `<td class="n">${x ? H.fmt(x.quotes) : '<span class="muted">not used</span>'}</td><td class="n">${x ? H.fmt(x.homes) : ''}</td>`; }).join('')}</tr>`).join('')}
      <tr><td><b>Every quote of the year</b></td>${['HL', 'DC'].map((b) => `<td class="n"><b>${H.fmt(D.all[b].quotes)}</b></td><td class="n"><b>${H.fmt(D.all[b].homes)}</b></td>`).join('')}</tr></tbody></table></div>
      <p class="sub">${H.esc(D.rule)} A home can have several quotes at a stage (versions); homes are counted once a stage.</p>
      <h3 class="sec">What the R2P quotes were made of</h3>
      <div class="flt"><div class="seg" id="qbr">${[['all', 'Both brands'], ['HL', 'HomeLane'], ['DC', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${br === k}">${l}</button>`).join('')}</div>
        <div class="seg" id="qord">${[['high', 'Highest first'], ['low', 'Lowest first']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${MS.qorder === k}">${l}</button>`).join('')}</div></div>
      <p class="sub">${H.fmt(T.homes)} homes, ${H.fmt(T.pieces)} module pieces, ${cr(T.value)} at list. Shares are of the list value; "of homes" is how many of the homes had it.</p>
      <div class="two"><div><h4>By room category</h4><div class="tw"><table><thead><tr><th>Category</th><th class="n">Of value</th><th></th><th class="n">Of homes</th><th class="n">Pieces</th><th class="n">Modules</th></tr></thead><tbody>
        ${cats.map((c) => `<tr><td>${H.esc(c.cat)}</td><td class="n"><b>${pc(c.value, T.value)}</b></td><td>${bar(c.value, cmax)}</td><td class="n">${pc(c.homes, T.homes)}</td><td class="n">${H.fmt(c.pieces)}</td><td class="n">${H.fmt(c.modules)}</td></tr>`).join('')}</tbody></table></div></div>
        <div><h4>By line type</h4><div class="tw"><table><thead><tr><th>Type</th><th class="n">Of value</th><th></th><th class="n">List value</th><th class="n">Quantity</th></tr></thead><tbody>
        ${types.map((c) => `<tr><td>${H.esc(TN[c.type] ?? c.type)}</td><td class="n"><b>${pc(c.value, T.value)}</b></td><td>${bar(c.value, tmax)}</td><td class="n">${cr(c.value)}</td><td class="n small">${qu(typeQ(c.type))}</td></tr>`).join('')}</tbody></table></div></div></div>
      <h4>By SKU (every Nucleus item on the R2P quotes)</h4>
      <div class="flt"><div class="seg" id="qtyp">${[['all', 'Every type'], ...Object.entries(TN)].map(([k, l]) => `<button type="button" data-k="${H.esc(k)}" aria-pressed="${MS.qtype === k}">${H.esc(l)}</button>`).join('')}</div><div class="seg" id="qsrt"><span class="small muted" style="padding:0 6px">Sort by</span>${[['value', 'Value'], ['q', 'Quantity'], ['homes', 'Homes']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${MS.qsort === k}">${l}</button>`).join('')}</div><input type="search" id="qqq" placeholder="Search a name or Nucleus ID" value="${H.esc(MS.qq)}"></div>
      ${MS.qtype !== 'all' ? `<p class="sub">${H.esc(TN[MS.qtype] ?? MS.qtype)} on the R2P quotes: <b>${qu(typeQ(MS.qtype)) || 'no quantity'}</b>${MS.qtype === 'Hardware' ? ', each part in its own unit (most in pieces)' : ''}.</p>` : ''}
      <div class="tw tall"><table><thead><tr><th>Item</th><th>Type</th><th class="n">Of homes</th><th class="n">Of value</th><th class="n">Running total</th><th class="n">List value</th><th class="n">Quantity</th></tr></thead><tbody>
        ${items.slice(0, 400).map((i) => { run += i.value; const hb = br === 'all' ? D.totals[i.br].homes : T.homes; return `<tr><td>${tg(i.br)} ${H.esc(i.name)}<div class="why">Nucleus ${i.nid}</div></td><td class="small">${H.esc(TN[i.type] ?? i.type)}</td><td class="n">${pc(i.homes, hb)}</td><td class="n"><b>${pc(i.value, itot)}</b></td><td class="n">${pc(run, itot)}</td><td class="n">${H.rs(i.value)}</td><td class="n">${i.q != null ? `${qn(i.q)} <span class="muted small">${H.esc(i.u)}</span>` : '<span class="muted">-</span>'}</td></tr>`; }).join('')}</tbody></table></div>
      <p class="sub">${H.fmt(items.length)} items${items.length > 400 ? `; showing 400, search or pick a type to narrow` : ''}. "Of homes" is of the item's own brand's R2P homes. Quantity is in each line's own unit: boards and laminates in sq ft, edge bands in metres, hardware as Nucleus counts it (pieces, sets, or a length or area; profiles and rails marked mm are shown as recorded, and most read as metres or whole lengths), the total on every R2P quote of the year.${MS.qsort === 'q' && MS.qtype === 'all' ? ' Sorting by quantity mixes units across types: pick a type to compare like with like.' : ''}</p>
      <div class="srcs"><b>Sources</b><ul><li>Snowflake: SCPRO_SKU_QUOTES_2 and SCPRO_SKU_QUOTES_DC (every quote, its stage and date), and their lines (each quote's modules and items with their list prices); counts and amounts only, no customer data</li><li>Quantities: scripts/depth.sql, the same R2P quote lines with each line's quantity in its own unit</li></ul>Built ${H.esc(D.made)}.</div>`;
    const seg = (id, key) => { $(id).onclick = (e) => { const b = e.target.closest('button'); if (b) { MS[key] = b.dataset.k; quotesPage(m); } }; };
    seg('#qbr', 'qbrand'); seg('#qord', 'qorder'); seg('#qtyp', 'qtype'); seg('#qsrt', 'qsort');
    $('#qqq').oninput = (e) => { MS.qq = e.target.value; clearTimeout(quotesPage.t); quotesPage.t = setTimeout(async () => { await quotesPage(m); const i = $('#qqq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  }

  const srcs = () => `<div class="srcs"><b>Sources</b><ul>
    <li>Nucleus config dump, preprod, 6 Nov 2026, as SKU Creator V2 staged it (read-only): each module's construction rows, shutter subtype and hardware kit</li>
    <li>SKU Creator V2's own code for Nucleus's bill (packages/nucleus construction.ts, families.ts, boq.ts), run read-only: panels, cores as Nucleus picks them, edge band, kit, legs, fronts, hinges and handles</li>
    <li>Nucleus Pricing, ${H.esc(L.version)}: base rates and each module's markup under its product, by city</li>
    <li>Snowflake quote lines (scripts/modules-use.sql): every line of the ${H.esc(SI().noun)} modules on the R2P quote of each home that reached R2P in the 12 months, with quantity, base price, markup, selling price and the SAP code</li>
    <li>Module Analytics' snapshot of the same dump: names, brands, types, size ranges and HomeLane to DesignCafe twins</li></ul>
    Built ${H.esc(L.made.slice(0, 16).replace('T', ' '))}. Every keep or discontinue is a proposal: the catalogue leaders make the final call.</div>`;

  window.Modules = {
    // the full record of a module, from the recommendation pages
    async openModule(id, set, helpers) { H = H ?? helpers; SET = set; await load(); await moduleDrawer(id); },
    owns: (id) => ['mod-quotes', 'mod-kitchen', 'mod-wardrobes', 'mod-other', 'mod-materials', 'mod-pricing', 'mod-calls', 'mod-principles'].includes(id),
    nav: () => [['mod-quotes', 'Quotes, 12 months'], ['mod-kitchen', 'Kitchen units'], ['mod-wardrobes', 'Wardrobes, lofts and storage'], ['mod-other', 'Beds, jaali and the rest'], ['mod-materials', 'Materials'], ['mod-pricing', 'Pricing and margins'], ['mod-calls', 'Module calls'], ['mod-principles', 'Construction principles']],
    render(id, m, helpers) {
      H = helpers; m.innerHTML = '<p class="sub">Loading…</p>';
      const own = Object.entries(SETS).find(([, v]) => v.page === id); if (own) SET = own[0];
      if (id === 'mod-quotes') { quotesPage(m).then(() => window.scrollTo(0, 0)).catch((e) => { m.innerHTML = `<p class="sub">${H.esc(e.message)}</p>`; }); return; }
      load().then(() => { if (id === 'mod-pricing') return pricingPage(m); if (id === 'mod-calls') return callsPage(m); if (id === 'mod-materials') materials(m); else if (id === 'mod-principles') principlesPage(m); else kitchen(m); window.scrollTo(0, 0); }).catch((e) => { m.innerHTML = `<p class="sub">${H.esc(e.message)}</p>`; });
    },
  };
})();
