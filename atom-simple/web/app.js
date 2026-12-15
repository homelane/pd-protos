// Atom Simple: the page (PD, 2 Dec 2026: "a separate, simpler version ... all the utilisation data, the catalogue based on
// the utilisation data, and just the key sections that are confirmed and fixed ... the visual section of the modules and the
// structure ... the internals become a separate section of their own, and the structure sits with the facade only").
//   Utilisation   Homes · Modules by room · Standard and made to measure · Materials   (/api/overview, rooms, sizes, materials)
//   Catalogue     the confirmed sections of Atom's working catalogue, read-only        (/api/catalogue)
//   Modules       Structure and facade · Internals, in 3D           (/api/kit, web/split3d.js; the split: src/split.mjs)
// Each brand apart (the brand switch at the top); projects and quantities only. Reads only.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
  const pc = (x) => (x == null || !Number.isFinite(x) ? '' : x >= 0.995 ? '100%' : x > 0 && x < 0.01 ? '<1%' : `${Math.round(x * 100)}%`);
  const qty = (q, u) => `${q >= 1e5 ? `${(q / 1e5).toFixed(1)} lakh` : num(q)}${u ? ` ${ESC(u)}` : ''}`;
  const plural = (n, one, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
  const BR = { HL: 'HomeLane', DC: 'DesignCafe' }, SPACES = ['Kitchen', 'Living', 'Bedroom', 'Bathroom'];
  const SETN = { kitchen: 'Kitchen', wardrobes: 'Wardrobes and storage', other: 'Other furniture', all: 'Every room set' };
  const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const S = { brand: store.get('simple.brand', 'HL') === 'DC' ? 'DC' : 'HL', space: 'Kitchen', mq: '', mall: false, sizeSort: 'nonstd', cat: 'laminates', mspace: 'all', grp: 'all', q: '', n: 150, set: 'kitchen', stN: 20, inN: 48 };
  const NAV = [
    ['Utilisation', [['homes', 'Homes'], ['rooms', 'Modules by room'], ['sizes', 'Standard and made to measure'], ['materials', 'Materials']]],
    ['Catalogue', [['catalogue', 'A, B or none']]],
    ['Modules', [['structures', 'Structures and every facade'], ['sf', 'Structure and facade, as chosen'], ['internals', 'Internals']]],
  ];
  const PAGE = Object.fromEntries(NAV.flatMap(([g, ps]) => ps.map(([id, l]) => [id, { group: g, label: l }])));
  let CUR = 'homes';
  const api = async (u) => { const r = await fetch(u), d = await r.json(); if (!r.ok) throw new Error(d.error ?? r.statusText); return d; };
  const kpi = (v, l, c = '') => `<div class="kpi ${c}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const seg = (name, cur, items) => `<div class="seg" data-seg="${name}">${items.map(([k, l]) => `<button type="button" data-k="${ESC(k)}" aria-pressed="${k === cur}">${l}</button>`).join('')}</div>`;
  const onSeg = (m, name, f) => { const el = m.querySelector(`[data-seg="${name}"]`); if (el) el.onclick = (e) => { const b = e.target.closest('[data-k]'); if (b) f(b.dataset.k); }; };
  const bar = (x, cls = '') => `<span class="ybar ${cls}"><i style="width:${Math.max(0, Math.min(100, x * 100)).toFixed(1)}%"></i></span>`;
  const swatch = (x, cls = 'mvsw') => (x?.pic ? `<span class="${cls}" style="background-image:url('/pictures/${ESC(x.pic)}')"></span>` : x?.hex ? `<span class="${cls}" style="background:${ESC(x.hex)}"></span>` : `<span class="${cls}"></span>`);
  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  const snapImg = (id, mode = 'all') => `<img data-snap="${id}" data-mode="${mode}" alt="" src="${BLANK}">`;
  const sizeBar = (m) => { const all = m.std + m.range + m.nonstd + m.unlisted; return m.part ? '<span class="muted">cut to the site</span>' : all ? `<span class="ysz"><i class="a" style="width:${(100 * m.std / all).toFixed(1)}%"></i><i class="b" style="width:${(100 * m.range / all).toFixed(1)}%"></i><i class="c" style="width:${(100 * m.nonstd / all).toFixed(1)}%"></i></span> ${pc(m.std / all)} listed` : ''; };
  const sizeKey = '<div class="legend"><span><i style="background:var(--hl)"></i>At a size Nucleus lists</span><span><i style="background:#E8B341"></i>Made to measure, in range</span><span><i style="background:var(--red)"></i>Outside its range</span></div>';
  const S3 = () => (window.Split3D ? Promise.resolve(window.Split3D) : new Promise((ok) => window.addEventListener('split3d-ready', () => ok(window.Split3D), { once: true })));
  const thumbs = (root) => S3().then((s) => s.thumbs(root));
  const src = (D) => `<p class="srcline">From Project Atom's quote store: ${ESC(D.rule)}. Counts are homes (projects) and pieces or quantities on those quotes; no order value is shown. Each module's list price and material cost by size are on the module pages. Built ${ESC(String(D.made).slice(0, 10))}.</p>`;
  // the brand switch sits in the heading of a page whose numbers change by brand (PD, 2 Dec 2026: the switch in the header
  // did nothing on the pages that show both brands); a page that shows both passes brand = false and gets none
  const brandSwitch = () => `<div class="seg bsw" data-seg="brand" role="group" aria-label="Brand">${Object.entries(BR).map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${k === S.brand}">${l}</button>`).join('')}</div>`;
  const head = (title, lede, brand) => `<div class="crumb">${ESC(PAGE[CUR].group)}</div><div class="pghead"><h2 class="pg">${ESC(title)}</h2>${brand === false ? '' : brandSwitch()}</div>${groupTabs()}<p class="lede">${lede}</p>`;
  const groupTabs = () => { const g = NAV.find(([n]) => n === PAGE[CUR].group)[1]; return g.length > 1 ? `<div class="seg" data-seg="tabs">${g.map(([id, l]) => `<button type="button" data-k="${id}" aria-pressed="${id === CUR}">${ESC(l)}</button>`).join('')}</div>` : ''; };

  // ---------- the frame: sections, brand, drawer
  function nav() {
    $('#side').innerHTML = NAV.map(([g, ps]) => `<h5>${ESC(g)}</h5>${ps.map(([id, l]) => `<button type="button" data-go="${id}"${id === CUR ? ' aria-current="page"' : ''}>${ESC(l)}</button>`).join('')}`).join('');
  }
  $('#side').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) { go(b.dataset.go); $('#side').classList.remove('open'); } });
  // one listener for every page's brand switch, however often the page draws itself again
  $('#main').addEventListener('click', (e) => { const b = e.target.closest('[data-seg="brand"] [data-k]'); if (!b || b.dataset.k === S.brand) return; S.brand = b.dataset.k; store.set('simple.brand', S.brand); S.n = 150; S.stN = 20; S.inN = 48; go(CUR); });
  $('#menuBtn').addEventListener('click', () => $('#side').classList.toggle('open'));
  function drawer(crumb, title, body) {
    $('#dwCrumb').textContent = crumb; $('#dwTitle').textContent = title; $('#dwBody').innerHTML = body; $('#dwBody').scrollTop = 0;
    $('#drawer').classList.add('wide', 'open'); $('#drawer').setAttribute('aria-hidden', 'false'); $('#scrim').classList.add('on');
  }
  const closeDrawer = () => { $('#drawer').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); $('#scrim').classList.remove('on'); $('#dwBody').innerHTML = ''; };
  $('#dwClose').addEventListener('click', closeDrawer); $('#scrim').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });
  function go(id, keepHash) {
    CUR = PAGE[id] ? id : 'homes'; if (CUR !== 'structures') S.stSel = null;
    const want = `#${CUR}${CUR === 'structures' && S.stSel ? `/${encodeURIComponent(S.stSel)}` : ''}`; if (!keepHash && location.hash !== want) history.replaceState(null, '', want);
    nav(); document.body.dataset.brand = S.brand; const m = $('#main'); m.innerHTML = '<p class="muted">Loading…</p>'; window.scrollTo(0, 0);
    PAGES[CUR](m).then(() => onSeg(m, 'tabs', (k) => go(k))).catch((e) => { m.innerHTML = `<p class="err">${ESC(e.message)}</p>`; });
  }
  window.addEventListener('hashchange', () => { const [id, sub] = location.hash.slice(1).split('/'); if (!PAGE[id]) return; if (id === 'structures') S.stSel = sub ? decodeURIComponent(sub) : null; if (id !== CUR || id === 'structures') go(id, true); });

  // ======================================================= Utilisation
  // ---------- Homes: both brands side by side
  async function homes(m) {
    const D = await api('/api/overview'), H = D.brands.HL, C = D.brands.DC, all = H.homes + C.homes;
    const row = (label, f, fmt = num) => `<tr><th scope="row">${label}</th><td class="n">${fmt(f(H), H)}</td><td class="n">${fmt(f(C), C)}</td></tr>`;
    const share = (k) => (v, B) => `${num(v)} <span class="muted">${pc(v / B.homes)}</span>`;
    const cities = new Map(); for (const [b, B] of [['HL', H], ['DC', C]]) for (const c of B.cities) { const x = cities.get(c.city) ?? { city: c.city, HL: 0, DC: 0 }; x[b] = c.homes; cities.set(c.city, x); }
    const cs = [...cities.values()].sort((a, b) => b.HL + b.DC - (a.HL + a.DC)), cmax = Math.max(...cs.map((c) => c.HL + c.DC));
    const bh = new Map(); for (const [b, B] of [['HL', H], ['DC', C]]) for (const x of B.bhk) { const y = bh.get(x.bhk) ?? { bhk: x.bhk, HL: 0, DC: 0 }; y[b] = x.homes; bh.set(x.bhk, y); }
    const bhk = [...bh.values()].sort((a, b) => b.HL + b.DC - (a.HL + a.DC));
    m.innerHTML = `${head('Homes', 'Every home that reached R2P in the 12 months to 28 Nov 2026, on its R2P quote: how many, where and how big, each brand apart. Open <a href="#rooms" data-go2="rooms">Modules by room</a> for what went into them. Order values are left out.', false)}
      <div class="kpis">${kpi(num(all), 'homes reached R2P', '')}${kpi(num(H.homes), 'HomeLane', 'h')}${kpi(num(C.homes), 'DesignCafe', 'd')}${kpi(num(H.modulesPerHome?.median), 'modules in the median HomeLane home', 'h')}${kpi(num(C.modulesPerHome?.median), 'modules in the median DesignCafe home', 'd')}</div>
      <h3 class="sec">Each brand</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th></th><th class="n">HomeLane</th><th class="n">DesignCafe</th></tr></thead><tbody>
        ${row('Homes that reached R2P', (B) => B.homes)}
        ${row('Modules in the median home', (B) => B.modulesPerHome?.median)}
        ${row('1 in 10 homes has more than', (B) => B.modulesPerHome?.p90)}
        ${SPACES.map((s) => row(`Homes with ${s.toLowerCase()} modules`, (B) => B.spacesInHomes[s] ?? 0, share(s))).join('')}
        ${row('Different cabinets homes chose', (B) => B.kit.cabinets)}
        ${row('Different boxes (structures) under them', (B) => B.kit.structures)}
        ${row('Different inside sets (internals)', (B) => B.kit.internals)}
      </tbody></table></div>
      <div class="two"><div><h3 class="sec">By city</h3>
        <div class="tw"><table class="r2pt"><thead><tr><th>City</th><th class="n">HomeLane</th><th class="n">DesignCafe</th><th class="n">Homes</th><th></th></tr></thead><tbody>${cs.slice(0, 30).map((c) => `<tr><td>${ESC(c.city)}</td><td class="n">${num(c.HL)}</td><td class="n">${num(c.DC)}</td><td class="n"><b>${num(c.HL + c.DC)}</b></td><td>${bar((c.HL + c.DC) / cmax)}</td></tr>`).join('')}</tbody></table></div>
        ${cs.length > 30 ? `<p class="small muted">And ${num(cs.length - 30)} more cities with ${num(cs.slice(30).reduce((a, c) => a + c.HL + c.DC, 0))} homes. City: where the home is installed, from its quote.</p>` : ''}</div>
        <div><h3 class="sec">By size of home</h3>
        <div class="tw"><table class="r2pt"><thead><tr><th>BHK</th><th class="n">HomeLane</th><th class="n">DesignCafe</th><th class="n">Homes</th></tr></thead><tbody>${bhk.map((b) => `<tr><td>${ESC(b.bhk)}</td><td class="n">${num(b.HL)}</td><td class="n">${num(b.DC)}</td><td class="n"><b>${num(b.HL + b.DC)}</b></td></tr>`).join('')}</tbody></table></div>
        <h3 class="sec">Pieces by room</h3>
        <div class="tw"><table class="r2pt"><thead><tr><th>Room</th><th class="n">HomeLane</th><th class="n">DesignCafe</th></tr></thead><tbody>${[...SPACES, 'Other'].filter((s) => H.spaces.some((x) => x.space === s) || C.spaces.some((x) => x.space === s)).map((s) => `<tr class="click" data-space="${s}"><td>${s}</td><td class="n">${num(H.spaces.find((x) => x.space === s)?.pieces ?? 0)}</td><td class="n">${num(C.spaces.find((x) => x.space === s)?.pieces ?? 0)}</td></tr>`).join('')}</tbody></table></div>
        <p class="small muted">Pieces: every module on the quotes, cabinets and parts cut to the site.</p></div></div>
      ${src(D)}`;
    m.querySelectorAll('[data-space]').forEach((el) => { el.onclick = () => { S.space = el.dataset.space; go('rooms'); }; });
    m.querySelectorAll('[data-go2]').forEach((el) => { el.onclick = (e) => { e.preventDefault(); go(el.dataset.go2); }; });
  }

  // ---------- Modules by room
  const card = (x, sub, mode = 'all') => `<button type="button" class="ccard" data-mv="${x.id}" title="Open ${ESC(x.code)}">${x.has3d ? snapImg(x.id, mode) : '<div class="nopic">no 3D yet</div>'}<span class="cl"><b>${ESC(x.code)}</b><span>${ESC(x.name ?? '')}</span><span class="muted">${sub}</span></span></button>`;
  async function rooms(m) {
    const D = await api(`/api/rooms?brand=${S.brand}`);
    const sp = D.spaces.find((x) => x.space === S.space) ?? D.spaces[0]; S.space = sp.space;
    const cab = sp.std + sp.range + sp.nonstd + sp.unlisted;
    const q = S.mq.trim().toLowerCase(), inSpace = D.modules.filter((x) => x.spaces[S.space]).sort((a, b) => b.spaces[S.space] - a.spaces[S.space]);
    const rows = inSpace.filter((x) => (S.mall || !x.part) && (!q || `${x.code} ${x.name} ${x.sub} ${x.cat}`.toLowerCase().includes(q)));
    m.innerHTML = `${head('Modules by room', `The modules ${BR[S.brand]}'s homes chose, room by room, grouped as the quotes group them, most chosen first. Click any module for its 3D, its sizes and what it carries.`)}
      ${seg('space', S.space, D.spaces.map((x) => [x.space, `${x.space} <span class="muted">${num(x.pieces)}</span>`]))}
      <div class="kpis">${kpi(num(sp.homes), `homes with modules here, of ${num(D.homes)}`, '')}${kpi(num(sp.pieces), 'pieces', '')}${kpi(num(sp.modules), 'different modules', '')}${kpi(pc(sp.std / (cab || 1)), 'of cabinets at a listed size', 'h')}${kpi(num(sp.part), 'parts cut to the site', '')}</div>
      ${sp.subs.slice(0, 12).map((b) => `<h3 class="sec">${ESC(b.sub)} <span class="muted small">${num(b.cabPieces)} cabinets of ${num(b.cabinets)} kinds in ${num(b.homes)} homes${b.partPieces ? `, and ${num(b.partPieces)} parts cut to the site` : ''}</span></h3>
        ${b.top.length ? `<div class="cgrid">${b.top.map((x) => card(x, `${num(x.n)} pieces here`)).join('')}</div>` : ''}
        ${b.parts.length ? `<p class="small"><span class="muted">Parts cut to the site:</span> ${b.parts.map((x) => `<a href="#" data-mv="${x.id}">${ESC(x.code)}</a> <span class="muted">${ESC(x.name)} ${num(x.n)}</span>`).join(' · ')}</p>` : ''}`).join('')}
      ${sp.subs.length > 12 ? `<p class="small muted">And ${num(sp.subs.length - 12)} smaller groups: ${ESC(sp.subs.slice(12).map((b) => `${b.sub} (${num(b.pieces)})`).join(', '))}.</p>` : ''}
      <h3 class="sec">Every module in the ${ESC(S.space.toLowerCase())} <span class="muted small">${num(rows.length)}</span></h3>
      <div class="flt"><input type="search" id="ymq" placeholder="Find a module by code, name or group" value="${ESC(S.mq)}"> <label class="small"><input type="checkbox" id="ymall" ${S.mall ? 'checked' : ''}> With parts cut to the site</label></div>
      ${sizeKey}
      <div class="tw"><table class="r2pt"><thead><tr><th>Module</th><th>Group</th><th class="n">Pieces here</th><th class="n">Pieces, every room</th><th class="n">Homes</th><th>Sizes</th><th></th></tr></thead><tbody>
        ${rows.slice(0, S.n).map((x) => `<tr class="click" data-mv="${x.id}"><td><b>${ESC(x.code)}</b><div class="why">${ESC(x.name)}${x.live === false ? ' · switched off in Nucleus' : ''}</div></td><td>${ESC([x.cat, x.sub].filter(Boolean).join(' · '))}</td><td class="n"><b>${num(x.spaces[S.space])}</b></td><td class="n">${num(x.pieces)}</td><td class="n">${num(x.homes)}</td><td>${sizeBar(x)}</td><td>${x.has3d ? '3D' : ''}</td></tr>`).join('')}
      </tbody></table></div>${rows.length > S.n ? `<p><button type="button" class="btn" id="ymore">Show ${num(Math.min(150, rows.length - S.n))} more</button></p>` : ''}
      ${src(D)}`;
    onSeg(m, 'space', (k) => { S.space = k; S.n = 150; rooms(m).then(() => onSeg(m, 'tabs', go)); });
    const f = m.querySelector('#ymq'); f.oninput = () => { S.mq = f.value; clearTimeout(f.t); f.t = setTimeout(() => rooms(m).then(() => { onSeg(m, 'tabs', go); const g = m.querySelector('#ymq'); g.focus(); g.setSelectionRange(g.value.length, g.value.length); }), 250); };
    m.querySelector('#ymall').onchange = (e) => { S.mall = e.target.checked; rooms(m).then(() => onSeg(m, 'tabs', go)); };
    const more = m.querySelector('#ymore'); if (more) more.onclick = () => { S.n += 150; rooms(m).then(() => onSeg(m, 'tabs', go)); };
    thumbs(m);
  }

  // ---------- Standard and made to measure
  async function sizes(m) {
    const D = await api(`/api/sizes?brand=${S.brand}`), Z = D.sizes;
    const thead = '<thead><tr><th></th><th class="n">Cabinets</th><th class="n">At a listed size</th><th class="n">Made to measure, in range</th><th class="n">Outside its range</th><th></th><th class="n">Parts cut to the site</th></tr></thead>';
    const row = (label, t, cls = '') => { const c = t.std + t.range + t.nonstd + t.unlisted; return `<tr class="${cls}"><th scope="row">${ESC(label)}</th><td class="n">${num(c)}</td><td class="n">${num(t.std)} <span class="muted">${pc(t.std / (c || 1))}</span></td><td class="n">${num(t.range)} <span class="muted">${pc(t.range / (c || 1))}</span></td><td class="n">${num(t.nonstd)} <span class="muted">${pc(t.nonstd / (c || 1))}</span></td><td><span class="ysz wide"><i class="a" style="width:${(100 * t.std / (c || 1)).toFixed(1)}%"></i><i class="b" style="width:${(100 * t.range / (c || 1)).toFixed(1)}%"></i><i class="c" style="width:${(100 * t.nonstd / (c || 1)).toFixed(1)}%"></i></span></td><td class="n">${num(t.part)}</td></tr>`; };
    const tot = Object.values(Z.space).reduce((a, t) => { for (const k of ['std', 'range', 'nonstd', 'unlisted', 'part']) a[k] += t[k]; return a; }, { std: 0, range: 0, nonstd: 0, unlisted: 0, part: 0 });
    const all = tot.std + tot.range + tot.nonstd + tot.unlisted;
    const cabs = [...D.cabinets].sort((a, b) => (S.sizeSort === 'pieces' ? b.pieces - a.pieces : b[S.sizeSort] - a[S.sizeSort] || b.pieces - a.pieces));
    m.innerHTML = `${head('Standard and made to measure', `For every cabinet on ${BR[S.brand]}'s R2P quotes of the year: whether the size homes chose is one Nucleus lists for it, made to measure inside the span its listed sizes cover, or outside that span. Parts cut to the site (loft frames, fillers, skirting, end panels, countertops) are counted apart.`)}
      <div class="kpis">${kpi(num(all), 'cabinets', '')}${kpi(pc(tot.std / (all || 1)), 'at a listed size', 'h')}${kpi(pc(tot.range / (all || 1)), 'made to measure, in range', '')}${kpi(pc(tot.nonstd / (all || 1)), 'outside their range', 'r')}${kpi(num(tot.part), 'parts cut to the site', '')}</div>
      <p class="small muted">A cabinet is at a listed size when its width, depth and height on the quote are one of the sizes Nucleus lists for it; made to measure in range when each of the three sits inside the span its listed sizes cover; outside its range when any one is beyond that span. Unlisted: a cabinet Nucleus lists no size for.</p>
      <h3 class="sec">By room</h3><div class="tw"><table class="r2pt">${thead}<tbody>${[...SPACES, 'Other'].filter((s) => Z.space[s]).map((s) => row(s, Z.space[s])).join('')}${row('Every room', tot, 'tot')}</tbody></table></div>
      <h3 class="sec">By category</h3><div class="tw"><table class="r2pt">${thead}<tbody>${Object.entries(Z.cat).sort((a, b) => (b[1].std + b[1].range + b[1].nonstd + b[1].part) - (a[1].std + a[1].range + a[1].nonstd + a[1].part)).map(([c, t]) => row(c, t)).join('')}</tbody></table></div>
      <p class="small muted">Of the ${num(tot.nonstd)} cabinets outside their range: ${num(Z.offDim.w)} beyond it in width, ${num(Z.offDim.d)} in depth, ${num(Z.offDim.h)} in height (a cabinet can be beyond in more than one).</p>
      <h3 class="sec">Cabinet by cabinet</h3>
      ${seg('sort', S.sizeSort, [['nonstd', 'Most outside their range'], ['range', 'Most made to measure'], ['std', 'Most at a listed size'], ['pieces', 'Most chosen']])}
      <div class="tw"><table class="r2pt"><thead><tr><th>Module</th><th>Group</th><th class="n">Pieces</th><th class="n">Listed</th><th class="n">In range</th><th class="n">Outside</th><th>Span Nucleus lists (W, D, H mm)</th><th>Most chosen size</th></tr></thead><tbody>
        ${cabs.slice(0, 120).map((x) => { const s = x.span ? x.span.map(([a, b]) => (a === b ? `${a}` : `${a} to ${b}`)).join(', ') : ''; return `<tr class="click" data-mv="${x.id}"><td><b>${ESC(x.code)}</b><div class="why">${ESC(x.name)}</div></td><td>${ESC([x.cat, x.sub].filter(Boolean).join(' · '))}</td><td class="n">${num(x.pieces)}</td><td class="n">${num(x.std)}</td><td class="n">${num(x.range)}</td><td class="n"><b>${num(x.nonstd)}</b></td><td class="small">${ESC(s)}${x.listed ? ` <span class="muted">(${num(x.listed)} listed)</span>` : ''}</td><td class="small">${x.top ? `${ESC(x.top[0])} <span class="muted">${num(x.top[1])}</span>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div><p class="small muted">The first 120 cabinets in this order. Click one for every size homes chose against what Nucleus lists.</p>
      ${src(D)}`;
    onSeg(m, 'sort', (k) => { S.sizeSort = k; sizes(m).then(() => onSeg(m, 'tabs', go)); });
  }

  // ---------- Materials
  const GN = { dec: 'Decorative laminate', car: 'Carcass and liner laminate', acr: 'Acrylic', mem: 'Membrane', pu: 'PU', ftc: 'Floor to ceiling', pre: 'Prelam colour', oth: 'Other finish' };
  const grpOf = (x) => { const g = String(x.sub ?? '').split(' · ')[0]; return GN[g] ?? (g || 'Other'); };
  async function materials(m) {
    const D = await api(`/api/materials?brand=${S.brand}&cat=${encodeURIComponent(S.cat)}`);
    const cat = D.cats.find((c) => c.id === S.cat) ?? D.cats[0], hmax = Math.max(...D.cats.map((c) => c.homes), 1);
    const gc = {}; for (const x of D.rows) gc[grpOf(x)] = (gc[grpOf(x)] ?? 0) + 1;
    const groups = Object.entries(gc).sort((a, b) => b[1] - a[1]).slice(0, 10); if (!groups.some(([g]) => g === S.grp)) S.grp = 'all';
    const q = S.q.trim().toLowerCase(), sp = S.mspace;
    let rows = D.rows.filter((x) => (S.grp === 'all' || grpOf(x) === S.grp) && (!q || `${x.name} ${x.sub ?? ''}`.toLowerCase().includes(q)));
    if (sp !== 'all') rows = rows.filter((x) => x.spaces[sp]).sort((a, b) => b.spaces[sp].pieces - a.spaces[sp].pieces);
    const pic = (x) => (x.pic ? `<div class="ysw" style="background-image:url('/pictures/${ESC(x.pic)}')"></div>` : x.hex ? `<div class="ysw" style="background:${ESC(x.hex)}"></div>` : '');
    m.innerHTML = `${head('Materials', `Every input on ${BR[S.brand]}'s R2P quotes of the year, as Atom's Utilisation names it: how many homes used each and how much, and for what sits on a module (boards, finishes, handles, accessories, glass), which rooms and which modules carry it. Most used first.`)}
      <div class="yfun">${D.cats.map((c) => `<button type="button" class="yfr" data-cat="${c.id}" aria-pressed="${c.id === cat.id}"><span>${ESC(c.label)}</span><b>${num(c.items)}</b><span class="yh"><i style="width:${(100 * c.homes / hmax).toFixed(1)}%"></i></span><span class="muted small">${num(c.homes)} homes, ${pc(c.homes / D.homes)}</span><span class="muted small">items</span></button>`).join('')}</div>
      ${cat.tracked ? seg('mspace', sp, [['all', 'Every room'], ...SPACES.map((s) => [s, s])]) : '<p class="small muted">Edge bands and most hardware are counted per home on the quotes, not per module: no split by room.</p>'}
      ${groups.length > 1 ? seg('grp', S.grp, [['all', 'Every group'], ...groups.map(([g, n]) => [g, `${ESC(g)} <span class="muted">${num(n)}</span>`])]) : ''}
      <div class="flt"><input type="search" id="ymatq" placeholder="Find by name, code or range" value="${ESC(S.q)}"></div>
      <div class="tw"><table class="r2pt"><thead><tr><th></th><th>${ESC(cat.label)}</th><th class="n">Homes</th><th class="n">Share of homes</th><th></th><th class="n">Quantity</th>${cat.tracked ? `<th class="n">On modules${sp === 'all' ? '' : `, ${ESC(sp.toLowerCase())}`}</th><th>Kitchen · Living · Bedroom · Bathroom</th><th>Most on</th>` : ''}</tr></thead><tbody>
        ${rows.slice(0, S.n).map((x) => `<tr class="click" data-mat="${ESC(x.key)}"><td>${pic(x)}</td><td><b>${ESC(x.name)}</b>${x.sub ? `<div class="why">${ESC(x.sub)}</div>` : ''}</td><td class="n">${num(x.homes)}</td><td class="n">${pc(x.homes / D.homes)}</td><td>${bar(x.homes / D.homes, S.brand === 'DC' ? 'd' : '')}</td><td class="n">${qty(x.qty, x.unit)}${x.mixed ? ' <span class="muted" title="also in other units">+</span>' : ''}</td>${cat.tracked ? `<td class="n">${num(sp === 'all' ? x.onModules : x.spaces[sp]?.pieces)}</td><td class="small">${SPACES.map((s) => num(x.spaces[s]?.pieces ?? 0)).join(' · ')}</td><td>${x.top ? `<a href="#" data-mv="${x.top.id}">${ESC(x.top.code)}</a>` : ''}</td>` : ''}</tr>`).join('')}
      </tbody></table></div>${rows.length > S.n ? `<p><button type="button" class="btn" id="ymatmore">Show ${num(Math.min(150, rows.length - S.n))} more of ${num(rows.length)}</button></p>` : ''}
      ${src(D)}`;
    const again = () => materials(m).then(() => onSeg(m, 'tabs', go));
    m.querySelector('.yfun').onclick = (e) => { const b = e.target.closest('[data-cat]'); if (b) { S.cat = b.dataset.cat; S.grp = 'all'; S.n = 150; again(); } };
    onSeg(m, 'grp', (k) => { S.grp = k; S.n = 150; again(); });
    onSeg(m, 'mspace', (k) => { S.mspace = k; again(); });
    const f = m.querySelector('#ymatq'); f.oninput = () => { S.q = f.value; clearTimeout(f.t); f.t = setTimeout(() => again().then(() => { const g = m.querySelector('#ymatq'); g.focus(); g.setSelectionRange(g.value.length, g.value.length); }), 250); };
    const more = m.querySelector('#ymatmore'); if (more) more.onclick = () => { S.n += 150; again(); };
    m.querySelectorAll('[data-mat]').forEach((el) => { el.onclick = (e) => { if (e.target.closest('[data-mv]')) return; material(el.dataset.mat); }; });
  }
  async function material(key) {
    drawer(`Materials · ${BR[S.brand]}`, 'Loading…', '<p class="muted">Loading…</p>');
    const D = await api(`/api/material?brand=${S.brand}&key=${encodeURIComponent(key)}`), x = D.material;
    drawer(`Materials · ${BR[S.brand]}${x.sub ? ` · ${x.sub}` : ''}`, x.name, `${x.pic ? `<div class="ybig" style="background-image:url('/pictures/${ESC(x.pic)}')"></div>` : x.hex ? `<div class="ybig" style="background:${ESC(x.hex)}"></div>` : ''}
      <dl class="facts"><dt>Homes</dt><dd><b>${num(x.homes)}</b> of ${num(D.homes)} ${BR[S.brand]} homes (${pc(x.homes / D.homes)})</dd><dt>Quantity</dt><dd>${qty(x.qty, x.unit)}${x.mixed ? ', and more in other units' : ''}</dd>
      ${x.onModules ? `<dt>On modules</dt><dd>${num(x.onModules)} pieces: ${SPACES.filter((s) => x.spaces[s]).map((s) => `${s} ${num(x.spaces[s].pieces)} in ${num(x.spaces[s].homes)} homes`).join(' · ')}</dd>` : '<dt>On modules</dt><dd class="muted">Counted per home on the quotes, not per module.</dd>'}</dl>
      ${x.mods.length ? `<h4>The cabinets that carry it most</h4><div class="cgrid">${x.mods.map((y) => card(y, `${num(y.n)} pieces with it`)).join('')}</div>` : ''}
      ${x.partMods.length ? `<p class="small"><span class="muted">Parts cut to the site with it:</span> ${x.partMods.map((y) => `<a href="#" data-mv="${y.id}">${ESC(y.code)}</a> <span class="muted">${num(y.n)}</span>`).join(' · ')}</p>` : ''}`);
    thumbs($('#dwBody'));
  }

  // ---------- one module, opened the same way from every page
  // prices: rupees, the Indian way, no space after the sign
  const rs = (n) => (n == null ? '' : `₹${Math.round(n).toLocaleString('en-IN')}`);
  const rng = (a, b) => (a == null ? '' : a === b ? rs(a) : `${rs(a)} to ${rs(b)}`);
  /** a module's list price and material cost at every width step, split into structure and facade and internals */
  function priceBlock(m) {
    const P = m?.price;
    if (!P) return m && !m.part ? '<h4>Price by size</h4><p class="small muted">No price: Atom\'s module pricing has no bill for this module.</p>' : '';
    const top = Number(String(m.dims?.[0]?.[0] ?? '').split('x')[0]) || null, has = (r) => r[3] != null;
    const cell = (l, c) => `<td class="n">${l != null ? rs(l) : '<span class="muted">none</span>'}</td><td class="n">${rs(c)}</td>`;
    const row = (r, label, on) => `<tr${on ? ' class="on"' : ''}><td class="n"><b>${r[0]}</b>${label ? ` <span class="muted small">${label}</span>` : ''}</td><td class="small">${r[0]} x ${r[2]} x ${r[1]}</td>${cell(has(r) ? r[3] + r[4] : null, r[5] + r[6])}${cell(has(r) ? r[3] : null, r[5])}${cell(has(r) ? r[4] : null, r[6])}</tr>`;
    const L = P.steps.filter(has).map((r) => r[3] + r[4]), C = P.steps.map((r) => r[5] + r[6]);
    return `<h4>Price by size</h4>
      <p class="small">${P.listed ? `List price <b>${rng(Math.min(...L), Math.max(...L))}</b> across its widths; material cost <b>${rng(Math.min(...C), Math.max(...C))}</b>.` : `No list price: DesignCafe's modules carry no markup in Nucleus. Material cost <b>${rng(Math.min(...C), Math.max(...C))}</b> across its widths.`}${top ? ` The width homes chose most, ${top} mm, is marked.` : ''}</p>
      <div class="tw"><table class="r2pt prt"><thead><tr><th class="n">Width (mm)</th><th>W x D x H (mm)</th><th class="n">List price</th><th class="n">Material cost</th><th class="n">Structure and facade, list</th><th class="n">cost</th><th class="n">Internals, list</th><th class="n">cost</th></tr></thead><tbody>
        ${P.steps.map((r) => row(r, '', r[0] === top)).join('')}
        ${P.small ? row(P.small, 'smallest') : ''}${P.large ? row(P.large, 'largest') : ''}
      </tbody></table></div>
      <p class="small muted">List price: Nucleus's own bill, ${ESC(P.version)}, ${ESC(P.city)}, before any discount, in ${ESC(P.config)}, at each width at the height and depth shown. Material cost: the materials in that bill at HomeLane's buying price, as the bill counts them: no wastage, factory work, logistics or installation. Structure and facade: the box, its fronts and fillers, every drawer whole (its front and its box, with its channels or drawer system) and the hardware on them such as hinges; internals: the inner set and its accessories (pull-outs, baskets, inserts, corner units: Atom's prices keep them as one layer).</p>`;
  }
  const BAND = { std: ['st-ok', 'listed size'], range: ['st-wait', 'made to measure, in range'], nonstd: ['st-back', 'outside its range'], part: ['', 'cut to the site'], unlisted: ['', 'no sizes listed'] };
  const CATN = { boards: 'Boards', prelam: 'Prelam boards', laminates: 'Laminates and finishes', fronts: 'Acrylic, membrane, PU and other fronts', handles: 'Handles', hardware: 'Accessories and fittings', glass: 'Glass and legs', edgebands: 'Edge bands' };
  async function moduleView(id) {
    drawer('Module', `Module ${id}`, '<p class="muted">Loading the module…</p>');
    const D = await api(`/api/module/${id}?brand=${S.brand}`).catch(() => null), m = D?.module, b = D?.brand ?? S.brand;
    const title = m ? `${m.code}${m.name ? ` · ${m.name}` : ''}` : `Module ${id}`;
    const all = m ? m.std + m.range + m.nonstd + m.unlisted : 0, span = (r) => (r[0] === r[1] ? `${r[0]}` : `${r[0]} to ${r[1]}`);
    const facts = m ? `<dl class="facts">
        <dt>What it is</dt><dd>${ESC([m.cat, m.sub, m.group, m.kind].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(' · '))}${m.part ? ' · a part cut to the site, no box' : ''}${m.live === false ? ' · switched off in Nucleus' : ''}</dd>
        <dt>Brand</dt><dd>${BR[b]}</dd>
        <dt>Homes</dt><dd><b>${num(m.homes)}</b> of ${num(m.brandHomes)} (${pc(m.homes / m.brandHomes)})</dd>
        <dt>Pieces</dt><dd><b>${num(m.pieces)}</b>: ${[...SPACES, 'Other'].filter((s) => m.spaces[s]).map((s) => `${s} ${num(m.spaces[s])}`).join(' · ')}</dd>
        <dt>Sizes Nucleus lists</dt><dd>${num(m.listed)}${m.span ? `: width ${span(m.span[0])}, depth ${span(m.span[1])}, height ${span(m.span[2])} mm` : ''}</dd>
        <dt>Sizes on quotes</dt><dd>${num(m.sizes)} different${m.part ? ', each cut to the site' : `; ${pc(m.std / (all || 1))} at a listed size, ${pc(m.range / (all || 1))} made to measure in range, ${pc(m.nonstd / (all || 1))} outside its range`}</dd>
      </dl>
      ${m.labels ? `<div class="splitbox"><b>Structure and facade:</b> ${ESC(m.labels.structure)}, with ${ESC(m.labels.facade)} <a href="#" data-open="sf" data-key="${ESC(m.sf)}">see it</a><br><b>Internals:</b> ${ESC(m.labels.internals)}${m.labels.internals !== 'No internals' ? ` <a href="#" data-open="in" data-key="${ESC(m.in)}">see them</a>` : ''}</div>` : ''}` : '<p class="muted">Not on an R2P quote of the last 12 months: the 3D only.</p>';
    const dims = m ? `<h4>The sizes homes chose</h4><div class="tw"><table class="r2pt"><thead><tr><th>Width x depth x height (mm)</th><th class="n">Pieces</th><th>Size</th></tr></thead><tbody>${m.dims.map(([dm, n, k]) => `<tr><td>${ESC(dm)}</td><td class="n">${num(n)}</td><td><span class="st ${BAND[k]?.[0] ?? ''}">${ESC(BAND[k]?.[1] ?? k)}</span></td></tr>`).join('')}</tbody></table></div>${m.sizes > m.dims.length ? `<p class="small muted">The ${num(m.dims.length)} most chosen of ${num(m.sizes)} sizes.</p>` : ''}` : '';
    const carries = m && Object.keys(m.carries).length ? `<h4>What it carries</h4><p class="small muted">Its boards, finishes, handle, accessories, glass, legs and profiles on the quotes, most chosen first, with the pieces of this module that carried each.</p>
      <div class="mvcar">${Object.entries(m.carries).map(([cat, xs]) => `<div><h5>${ESC(CATN[cat] ?? cat)}</h5>${xs.map((x) => `<div class="mvit" title="${ESC(x.sub ?? '')}">${swatch(x)}<span>${ESC(x.name)}</span><span class="muted">${num(x.pieces)}</span></div>`).join('')}</div>`).join('')}</div>` : '';
    drawer(`Module · ${BR[b]}`, title, `<div class="mvgrid"><div><div id="mvcanvas"></div><p class="small muted">The whole module. Drag to turn, wheel to zoom; Fly by or Take apart to see it come apart (each drawer and pull-out slides out whole, each shutter swings open on its hinges, fillers and blind panels stay with the box and its inner set), or show its structure, inner set or facade alone. Its parts as V2's generator builds them at the module's reference size.</p></div><div>${facts}</div></div>${priceBlock(m)}${dims}${carries}`);
    const host = $('#mvcanvas');
    if (m && !m.has3d) { host.innerHTML = '<div class="nopic">No 3D for this module yet: Module Analytics has not drawn its parts.</div>'; return; }
    try { await (await S3()).show(host, id, 'all', { height: 340 }); } catch { host.innerHTML = '<div class="nopic">The 3D canvas could not open.</div>'; }
  }
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-mv]'); if (el) { e.preventDefault(); e.stopPropagation(); moduleView(el.dataset.mv); return; }
    const o = e.target.closest('[data-open]'); if (o) { e.preventDefault(); openGroup(o.dataset.open, o.dataset.key); }
  }, true);

  // ======================================================= Catalogue: every category, A, B or none for each brand
  const NONE = '<span class="muted">none last year</span>';
  const day = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
  const SHOW = [['all', 'Every row'], ['inHL', 'HomeLane A or B'], ['inDC', 'DesignCafe A or B'], ['usedHL', 'Used by HomeLane'], ['usedDC', 'Used by DesignCafe'], ['changed', 'Chosen by the team']];
  Object.assign(S, { cat: null, cq: '', cshow: 'all', cpage: 0 });
  let CAT = null, SUM = null;
  const tierCell = (r, j, status) => {
    const b = ['HL', 'DC'][j], cur = r.tier[j] ?? 'none', ch = r.changed[j], firm = !!ch || status === 'confirmed';
    const base = status === 'confirmed' ? 'confirmed' : 'pre-work';
    // the deployed copy is view only: the tier as it stands, and who set it
    if (SUM?.readOnly) return `${cur === 'none' ? '<span class="muted">none</span>' : `<span class="tier ${cur}">${cur}</span>`}<span class="chg${ch ? ' on' : ''}">${ch ? `${ESC(ch.by)}, ${ESC(day(ch.at))}` : status === 'confirmed' ? 'confirmed' : 'proposed'}</span>`;
    return `<div class="tsel${firm ? '' : ' prop'}${b === 'DC' ? ' dc' : ''}" data-key="${ESC(r.k)}" data-b="${b}">${['A', 'B', 'none'].map((v) => `<button type="button" data-t="${v}" aria-pressed="${cur === v}" title="${v === 'none' ? 'Not in the catalogue' : `Catalogue ${v}`} for ${BR[b]}">${v}</button>`).join('')}${ch ? `<button type="button" class="rst" data-t="reset" title="Back to the ${base} (${r.pre[j] ?? 'none'})">undo</button>` : ''}</div>
      <span class="chg${ch ? ' on' : ''}">${ch ? `${ESC(ch.by)}, ${ESC(day(ch.at))}${ch.src === 'atom' ? ', in Atom' : ''}${(r.pre[j] ?? 'none') !== cur ? ` (${base}: ${r.pre[j] ?? 'none'})` : ''}` : status === 'confirmed' ? 'confirmed' : 'proposed'}</span>`;
  };
  const catCard = (c) => `<button type="button" class="catc" data-cat="${ESC(c.id)}" aria-pressed="${c.id === S.cat}"><span class="cst ${c.status}">${c.status === 'confirmed' ? `Confirmed ${ESC(c.confirmed)}` : 'Proposal'}</span><b>${ESC(c.label)}</b><span class="muted small">${num(c.rows)} items</span><span class="small"><span class="tier A">A</span> ${num(c.count.HL.A)} <span class="tier B">B</span> ${num(c.count.HL.B)} HomeLane</span><span class="small dc"><span class="tier A">A</span> ${num(c.count.DC.A)} <span class="tier B">B</span> ${num(c.count.DC.B)} DesignCafe</span>${c.changed ? `<span class="chgc">${num(c.changed)} chosen by the team</span>` : ''}</button>`;
  const logRows = (log) => (log.length ? `<div class="tw"><table class="r2pt"><thead><tr><th>When</th><th>Who</th><th>Item</th><th>Brand</th><th>From</th><th>To</th></tr></thead><tbody>${log.map((x) => `<tr><td class="small">${ESC(day(x.at))}</td><td>${ESC(x.by)}${x.src === 'atom' ? ' <span class="muted small">in Atom</span>' : ''}</td><td>${ESC(x.name ?? x.key)}<div class="why">${ESC(x.cat ?? '')}</div></td><td>${BR[x.brand] ?? x.brand}</td><td>${ESC(x.from ?? 'none')}</td><td><b>${ESC(x.to ?? 'none')}</b></td></tr>`).join('')}</tbody></table></div>` : '<p class="small muted">No choices yet.</p>');
  // the totals across every category: what goes into each brand's catalogue (A and B), and how much of it PD has confirmed
  const totCards = () => {
    const t = { HL: { A: 0, B: 0, firm: 0 }, DC: { A: 0, B: 0, firm: 0 } }; let rows = 0;
    for (const c of SUM.cats) { rows += c.rows; for (const b of ['HL', 'DC']) { t[b].A += c.count[b].A; t[b].B += c.count[b].B; if (c.status === 'confirmed') t[b].firm += c.count[b].A + c.count[b].B; } }
    const card = (b) => { const x = t[b], n = x.A + x.B; return `<div${b === 'DC' ? ' class="d"' : ''}><small>${BR[b]}'s catalogue</small><span class="big">${num(n)} items</span><small><span class="tier A">A</span> ${num(x.A)} held in stock · <span class="tier B">B</span> ${num(x.B)} extended</small><small>${num(x.firm)} in confirmed sections; ${num(n - x.firm)} proposed</small></div>`; };
    return `${card('HL')}${card('DC')}<div class="s"><small>Items in every category</small><span class="big">${num(rows)}</span><small>last year's, both brands; each in A, B or none for each brand</small></div>`;
  };
  async function catalogue(m) {
    SUM = await api('/api/catalogue'); const H = SUM.homes ?? { HL: 1, DC: 1 };
    if (!SUM.cats.some((c) => c.id === S.cat)) S.cat = SUM.cats[0]?.id;
    m.innerHTML = `${head('The catalogue', `Every category of Project Atom's working catalogue, each item A, B or none for HomeLane and for DesignCafe. Confirmed sections show the decision; every other section shows Atom's pre-work as a proposal until the category team chooses. Projects: the homes that used it on their R2P quote in the 12 months to 28 Nov 2026 (HomeLane ${num(H.HL)}, DesignCafe ${num(H.DC)}).`, false)}
      ${SUM.readOnly ? `<div class="namebar"><span class="small muted">View only: the catalogue as it stood on ${ESC(String(SUM.made ?? '').slice(0, 10))}, with the category team's choices to then. Choices are made on the team's own copy.</span><a class="btn" href="/api/catalogue.csv">Download the catalogue (CSV)</a></div>` : `<div class="namebar"><label>Your name <input id="me" type="text" maxlength="60" placeholder="for the record" value="${ESC(store.get('simple.name', ''))}"></label><span class="small muted">Each choice is kept on this server with your name and the time; the latest counts.</span><a class="btn" href="/api/catalogue.csv">Download the catalogue (CSV)</a></div>`}
      <div class="cbig" id="cattot">${totCards()}</div>
      <div class="catg">${SUM.cats.map(catCard).join('')}</div>
      <div id="catsec"><p class="muted">Loading…</p></div>
      <h3 class="sec">Recent choices</h3><div id="catlog">${logRows(SUM.log)}</div>
      <p class="srcline">From Atom's working catalogue (${ESC(SUM.rule)}), made ${ESC(String(SUM.made ?? '').slice(0, 10))}. Choices made here: ${num(SUM.changes.here)}; on Atom's own page: ${num(SUM.changes.atom)}. No cost or price is shown here; each module's prices are on the module pages.</p>`;
    const me = m.querySelector('#me'); if (me) me.oninput = () => store.set('simple.name', me.value.trim());
    m.querySelector('.catg').onclick = (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; S.cat = b.dataset.cat; S.cpage = 0; S.cq = ''; S.cshow = 'all'; m.querySelectorAll('.catc').forEach((x) => x.setAttribute('aria-pressed', x.dataset.cat === S.cat)); loadCat(m); };
    await loadCat(m);
  }
  async function loadCat(m) {
    const host = m.querySelector('#catsec'); host.innerHTML = '<p class="muted">Loading…</p>';
    CAT = await api(`/api/catalogue?cat=${encodeURIComponent(S.cat)}`); drawCat(m);
  }
  function drawCat(m) {
    const C = CAT, H = C.homes ?? { HL: 1, DC: 1 }, host = m.querySelector('#catsec'), q = S.cq.trim().toLowerCase();
    const keep = { all: () => true, inHL: (r) => ['A', 'B'].includes(r.tier[0]), inDC: (r) => ['A', 'B'].includes(r.tier[1]), usedHL: (r) => r.h[0] > 0, usedDC: (r) => r.h[1] > 0, changed: (r) => r.changed.some(Boolean) }[S.cshow];
    const rows = C.items.filter((r) => keep(r) && (!q || `${r.n} ${r.d} ${(r.of ?? []).join(' ')} ${(r.v ?? []).join(' ')}`.toLowerCase().includes(q)));
    const PAGE_N = 100, pages = Math.max(1, Math.ceil(rows.length / PAGE_N)); S.cpage = Math.min(S.cpage, pages - 1);
    const anyPic = C.items.some((r) => r.img || r.hex), shown = rows.slice(S.cpage * PAGE_N, (S.cpage + 1) * PAGE_N);
    const why = (r) => [...new Set(r.w.filter(Boolean))].join(' ');
    host.innerHTML = `<section class="csec"><h3>${ESC(C.label)} ${C.status === 'confirmed' ? `<span class="okd">Confirmed ${ESC(C.confirmed)}</span>` : '<span class="prp">Proposal, not decided</span>'}</h3>
      <p>${C.status === 'confirmed' ? ESC(C.rule) : `Atom's pre-work: ${ESC(C.note)} ${C.linesSaved ? `Tiered at the lines ${ESC(C.linesSaved.by ?? 'a person')} saved in Atom${C.linesSaved.at ? ` on ${ESC(day(C.linesSaved.at))}` : ''}: ${['HL', 'DC'].map((b) => `${BR[b]} A to ${Math.round(100 * C.linesSaved.lines[b].A)}%, B to ${Math.round(100 * C.linesSaved.lines[b].B)}%`).join('; ')} of each brand's use. ` : ''}${C.waiting ? ESC(C.waiting) : ''} The tiers marked proposed are its starting point; the team's choices replace them.`}</p>
      <div class="cbig"><div><small>HomeLane</small><span class="big">${num(C.count.HL.A)} A, ${num(C.count.HL.B)} B</span><small>${num(C.count.HL.none)} none</small></div><div class="d"><small>DesignCafe</small><span class="big">${num(C.count.DC.A)} A, ${num(C.count.DC.B)} B</span><small>${num(C.count.DC.none)} none</small></div><div class="s"><small>Chosen by the team</small><span class="big">${num(C.changed)}</span><small>of ${num(C.rows)} items</small></div></div>
      <div class="flt"><input type="search" id="cq" placeholder="Find by name, code, vendor or range" value="${ESC(S.cq)}">${seg('cshow', S.cshow, SHOW)}</div>
      <p class="small muted">${num(rows.length)} items${rows.length > PAGE_N ? `, ${num(S.cpage * PAGE_N + 1)} to ${num(Math.min(rows.length, (S.cpage + 1) * PAGE_N))} shown` : ''}. Most used across both brands first.</p>
      <div class="tw"><table class="r2pt ctab"><thead><tr>${anyPic ? '<th></th>' : ''}<th>Item</th><th>HomeLane</th><th>DesignCafe</th><th class="n">HomeLane projects</th><th class="n">DesignCafe projects</th><th class="n">HomeLane use</th><th class="n">DesignCafe use</th></tr></thead><tbody>
        ${shown.map((r) => `<tr data-row="${ESC(r.k)}">${anyPic ? `<td>${r.img ? `<div class="ysw" style="background-image:url('/pictures/${ESC(r.img)}')"></div>` : r.hex ? `<div class="ysw" style="background:${ESC(r.hex)}"></div>` : ''}</td>` : ''}
          <td class="nm"><b>${ESC(r.n)}</b>${r.d ? `<div class="why">${ESC(r.d)}</div>` : ''}${r.v ? `<div class="why">${ESC([...new Set(r.v.filter(Boolean))].join(', '))}</div>` : ''}${why(r) ? `<div class="why" title="${ESC(why(r))}">${ESC(why(r).slice(0, 140))}${why(r).length > 140 ? '…' : ''}</div>` : ''}${r.of.length ? `<details class="of"><summary>Folds in ${plural(r.of.length, 'code')}</summary><ul>${r.of.map((x) => `<li>${ESC(x)}</li>`).join('')}</ul></details>` : ''}</td>
          ${[0, 1].map((j) => `<td class="tc">${tierCell(r, j, C.status)}</td>`).join('')}
          ${[0, 1].map((j) => `<td class="n">${r.h[j] ? `${num(r.h[j])} <span class="muted">${pc(r.h[j] / H[['HL', 'DC'][j]])}</span>` : NONE}</td>`).join('')}
          ${[0, 1].map((j) => `<td class="n">${r.u[j] ? qty(r.u[j], C.unit) : NONE}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
      ${pages > 1 ? `<p class="pager">${Array.from({ length: pages }, (_, i) => `<button type="button" class="btn${i === S.cpage ? ' pri' : ''}" data-page="${i}">${i + 1}</button>`).join(' ')}</p>` : ''}</section>`;
    const f = host.querySelector('#cq'); f.oninput = () => { S.cq = f.value; S.cpage = 0; clearTimeout(f.t); f.t = setTimeout(() => { drawCat(m); const g = host.querySelector('#cq'); g.focus(); g.setSelectionRange(g.value.length, g.value.length); }, 250); };
    onSeg(host, 'cshow', (k) => { S.cshow = k; S.cpage = 0; drawCat(m); });
    host.querySelectorAll('[data-page]').forEach((b) => { b.onclick = () => { S.cpage = Number(b.dataset.page); drawCat(m); host.scrollIntoView(); }; });
    host.querySelector('tbody').onclick = (e) => { const b = e.target.closest('.tsel [data-t]'); if (b) choose(m, b); };
  }
  async function choose(m, b) {
    const box = b.closest('.tsel'), me = m.querySelector('#me'), name = me.value.trim();
    if (!name) { me.focus(); me.classList.add('need'); setTimeout(() => me.classList.remove('need'), 1600); return; }
    const t = b.dataset.t, body = { key: box.dataset.key, brand: box.dataset.b, as: name, ...(t === 'reset' ? { reset: true } : { tier: t === 'none' ? null : t }) };
    box.classList.add('busy');
    try {
      const r = await fetch('/api/choice', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), d = await r.json();
      if (!r.ok) throw new Error(d.error ?? r.statusText);
      const i = CAT.items.findIndex((x) => x.k === body.key); if (i >= 0 && d.row) CAT.items[i] = d.row;
      CAT.count = d.count ?? CAT.count; CAT.changed = CAT.items.filter((x) => x.changed.some(Boolean)).length;
      const c = SUM.cats.find((x) => x.id === CAT.id); if (c) { c.count = CAT.count; c.changed = CAT.changed; const card = m.querySelector(`.catc[data-cat="${CSS.escape(c.id)}"]`); if (card) card.outerHTML = catCard(c); }
      m.querySelector('#catlog').innerHTML = logRows(d.log ?? []); m.querySelector('#cattot').innerHTML = totCards();
      drawCat(m);
    } catch (e) { box.classList.remove('busy'); box.insertAdjacentHTML('afterend', `<span class="err small">${ESC(e.message)}</span>`); }
  }

  // ======================================================= Structures and every facade Nucleus allows on them
  const KINDS = ['Shutters', 'Drawers', 'Shutters and drawers', 'Glass shutters', 'Aluminium frame with glass', 'Lift up and flap down', 'Sliding shutters', 'Jaali', 'Open, no front', 'Panels and fillers'];
  const FAMS = ['Laminate', 'Acrylic', 'Membrane', 'PU', 'Veneer', 'Prelam', 'Aluminium frame', 'Floor to ceiling', 'Jaali', 'Mirror'];
  const GLASS_TINT = { Clear: 0xd6edf3, Frosted: 0xf3f5f5, Tinted: 0x5f6266, Fluted: 0xc4dde3, Lacquered: 0x9a8f86, Mirror: 0xd5dade, Fabric: 0xd9cbb0, Cane: 0xc9a46c, 'Other glass': 0xd6edf3 };
  const hexNum = (h) => (h ? Number.parseInt(String(h).replace('#', ''), 16) : null);
  const spanTxt = (r) => (r ? (r[0] === r[1] ? `${num(r[0])}` : `${num(r[0])} to ${num(r[1])}`) : '');
  const brTags = (bs) => bs.map((b) => `<span class="tg tg-${b === 'HL' ? 'h' : 'd'}">${b === 'HL' ? 'HomeLane' : 'DesignCafe'}</span>`).join('');
  Object.assign(S, { sq: '', stSel: null });
  async function structures(m) { return S.stSel ? structureOne(m, S.stSel) : structureList(m); }
  async function structureList(m) {
    const D = await api(`/api/structures?set=${S.set}`), q = S.sq.trim().toLowerCase();
    const list = D.structures.filter((x) => !q || `${x.label} ${x.group ?? ''}`.toLowerCase().includes(q)), groups = [...new Set(list.map((x) => x.group ?? 'Other'))];
    m.innerHTML = `${head('Structures and every facade', `The structures for the new system, picked by Atom's module kit on what homes chose last year: per room set, the boxes whose cabinets carry 99% of the pieces, or that 1% or more of either brand's homes in that room chose. Open one for every facade Nucleus allows on it, both brands: shutters, drawers, glass in aluminium frames, lift ups, jaali, in every finish (laminate, acrylic, membrane, PU, veneer, prelam) and every glass (clear, frosted, tinted, fluted, lacquered, mirror), with what homes chose last year.`, false)}
      ${setSeg()}<div class="flt"><input type="search" id="sq" placeholder="Find a structure by its box or group" value="${ESC(S.sq)}"></div>
      <div class="kpis">${kpi(num(D.structures.length), `structures picked${S.set === 'all' ? '' : `, ${SETN[S.set].toLowerCase()}`}`, 'h')}${kpi(num(D.structures.reduce((a, x) => a + x.fronts, 0)), 'sets of fronts possible on them', '')}${kpi(num(D.total), 'structures in the list, every room set', '')}</div>
      ${groups.map((g) => { const xs = list.filter((x) => (x.group ?? 'Other') === g); return `<h3 class="sec">${ESC(g)} <span class="muted small">${plural(xs.length, 'structure')}</span></h3><div class="cgrid">${xs.map((x) => `<button type="button" class="ccard" data-st="${ESC(x.s)}">${D.mods[x.lead]?.has3d ? snapImg(x.lead, 'st') : '<div class="nopic">no 3D yet</div>'}<span class="cl"><b>${ESC(x.label.replace(/^.*? box: /, ''))}</b><span class="muted">as ${ESC(D.mods[x.lead]?.code ?? '')}; ${x.sizes.h ? `${spanTxt(x.sizes.h)} high` : ''}${x.sizes.d ? `, ${spanTxt(x.sizes.d)} deep` : ''}</span><span>${plural(x.fronts, 'set of fronts', 'sets of fronts')} · ${plural(x.families.length, 'finish', 'finishes')}</span><span class="muted">HomeLane ${num(x.homes.HL)} · DesignCafe ${num(x.homes.DC)} homes</span>${x.why === 'breadth' ? '<span class="muted">kept by breadth</span>' : ''}</span></button>`).join('')}</div>`; }).join('')}
      <p class="srcline">${ESC(D.rule)}. Built ${ESC(String(D.made).slice(0, 10))}. No cost or price is shown here; each module's prices are on the module pages.</p>`;
    onSeg(m, 'set', (k) => { S.set = k; go('structures'); });
    const f = m.querySelector('#sq'); f.oninput = () => { S.sq = f.value; clearTimeout(f.t); f.t = setTimeout(() => structureList(m).then(() => { onSeg(m, 'tabs', go); const g = m.querySelector('#sq'); g.focus(); g.setSelectionRange(g.value.length, g.value.length); }), 250); };
    m.querySelectorAll('[data-st]').forEach((el) => { el.onclick = () => openStructure(el.dataset.st); });
    thumbs(m);
  }
  function openStructure(sig) { S.stSel = sig; history.pushState(null, '', `#structures/${encodeURIComponent(sig)}`); go('structures', true); }
  async function structureOne(m, sig) {
    let D; try { D = await api(`/api/structure?s=${encodeURIComponent(sig)}`); } catch { S.stSel = null; return structureList(m); }
    const x = D.structure, M = D.mods, fr = x.fronts, glassy = fr.some((f) => f.glass), fams = FAMS.filter((f) => x.families.includes(f));
    const famCount = Object.fromEntries(fams.map((f) => [f, fr.filter((y) => y.finishes[f]).length]));
    const cell = (f, fam) => { const v = f.finishes[fam]; if (!v) return '<td class="c muted">·</td>'; return `<td class="c" title="${ESC(v.types.join(', '))}"><span class="okc">✓</span>${v.brands.length === 1 ? ` <span class="muted small">${v.brands[0]}</span>` : ''}${v.series ? `<div class="muted small">${num(v.series)}</div>` : ''}</td>`; };
    const glassCell = (f) => (f.glass ? `<td class="small">${Object.entries(f.glass).map(([k, ns]) => `${ESC(k)}${ns.length > 1 ? ` <span class="muted">${num(ns.length)}</span>` : ''}`).join(', ')}</td>` : '<td class="muted">·</td>');
    m.innerHTML = `<div class="crumb">Modules · <a href="#structures" id="stback">Structures and every facade</a></div><h2 class="pg">${ESC(x.label)}</h2>
      <p class="lede">Every facade Nucleus allows on this structure, both brands: ${plural(fr.length, 'set of fronts', 'sets of fronts')} in ${plural(Object.keys(x.kinds).length, 'kind')}, ${fams.length} finish families${glassy ? ', and the glass on its glass and aluminium fronts' : ''}. Click a row to see it in 3D, in a finish or a glass.</p>
      <div class="mvgrid"><div><div id="stcanvas"></div><p class="small muted">The structure alone: the box, without its fronts or what sits inside, at its most chosen module's reference size.</p></div>
        <div><dl class="facts"><dt>Room set</dt><dd>${Object.keys(x.sets).map((s) => ESC(SETN[s])).join(', ')}</dd><dt>Why it is picked</dt><dd>${x.why === 'line' ? 'Inside the 99% line of pieces homes chose' : 'Chosen by 1% or more of a brand\'s homes in its room'}</dd>
          <dt>Sizes its modules span</dt><dd>width ${spanTxt(x.sizes.w)}, height ${spanTxt(x.sizes.h)}, depth ${spanTxt(x.sizes.d)} mm</dd><dt>Live modules on it</dt><dd>${num(x.modules)}</dd>
          <dt>Last year</dt><dd>HomeLane ${num(x.pieces.HL)} pieces in ${num(x.homes.HL)} homes; DesignCafe ${num(x.pieces.DC)} pieces in ${num(x.homes.DC)} homes</dd></dl>
          <h4>Kinds of front</h4><p>${Object.entries(x.kinds).map(([k, n]) => `<span class="chip">${ESC(k)} <b>${num(n)}</b></span>`).join(' ')}</p>
          <h4>Finishes</h4><p>${fams.map((f) => `<span class="chip">${ESC(f)} <b>${num(famCount[f])}</b></span>`).join(' ')}</p><p class="small muted">The number is how many of its sets of fronts take each.</p></div></div>
      <h3 class="sec">The universe of facades</h3>
      <p class="small muted">✓: Nucleus allows the finish on these fronts (the small number is how many finish series); a brand alone where only its modules allow it. Glass: the glasses its glass and aluminium fronts take, by kind (lacquered glass in many colours). Pieces and homes: last year's R2P quotes.</p>
      ${KINDS.filter((k) => fr.some((f) => f.kind === k)).map((k) => { const fs = fr.filter((f) => f.kind === k); return `<h4>${ESC(k)} <span class="muted small">${num(fs.length)}</span></h4>
        <div class="tw"><table class="r2pt ftab"><thead><tr><th></th><th>Fronts</th><th>Opens</th>${fams.map((f) => `<th class="c">${ESC(f)}</th>`).join('')}${glassy ? '<th>Glass</th>' : ''}<th class="n">Pieces</th><th class="n">Homes</th></tr></thead><tbody>
          ${fs.map((f) => `<tr class="click" data-front="${ESC(f.key)}"><td class="th">${M[f.lead]?.has3d ? snapImg(f.lead, 'sf') : '<div class="nopic">no 3D</div>'}</td><td><b>${ESC(f.label)}</b><div class="why">${brTags(f.brands)} ${plural(f.modules.length, 'module')}</div></td><td class="small">${ESC(f.opening)}${f.frame ? `<div class="why">${ESC(f.frame)}</div>` : ''}</td>${fams.map((fam) => cell(f, fam)).join('')}${glassy ? glassCell(f) : ''}<td class="n">${num(f.pieces.HL + f.pieces.DC)}<div class="why">HL ${num(f.pieces.HL)} · DC ${num(f.pieces.DC)}</div></td><td class="n">${num(f.homes.HL + f.homes.DC)}</td></tr>`).join('')}
        </tbody></table></div>`; }).join('')}
      <p class="srcline">${ESC(D.rule)}. Finishes and glass from Nucleus (cabinetfinishtypes, cabinetfinishseriestypes, glassfamilies, glassfinishtypeseries), names and links only. No cost or price is shown here; each module's prices are on the module pages.</p>`;
    m.querySelector('#stback').onclick = (e) => { e.preventDefault(); S.stSel = null; history.pushState(null, '', '#structures'); go('structures', true); };
    m.querySelectorAll('[data-front]').forEach((el) => { el.onclick = () => frontOpen(x, fr.find((f) => f.key === el.dataset.front), M); });
    thumbs(m);
    const host = m.querySelector('#stcanvas');
    if (!M[x.lead]?.has3d) host.innerHTML = '<div class="nopic">No 3D for this structure yet.</div>'; else (await S3()).show(host, x.lead, 'st', { height: 300 }).catch(() => { host.innerHTML = '<div class="nopic">The 3D canvas could not open.</div>'; });
  }
  async function frontOpen(x, f, M) {
    const T = { front: null, glass: null }, sw = (it, attr) => `<button type="button" class="swb" ${attr} title="${ESC(it.name)}${it.sub ? ` · ${ESC(it.sub)}` : ''}">${swatch(it)}<span>${ESC(it.name)}</span><span class="muted">${num(it.n)}</span></button>`;
    const famBlocks = Object.entries(f.finishes).map(([fam, v]) => { const ch = f.chosen[fam]; return `<div class="fitk"><h5>${ESC(fam)} ${v.brands.length === 1 ? brTags(v.brands) : ''}</h5><p class="why">${v.series ? `${num(v.series)} finish series in Nucleus. ` : ''}${ESC(v.types.join(', '))}</p>${ch ? `<p class="small">Chosen on these fronts last year, ${num(ch.pieces)} pieces:</p><div class="swg">${ch.top.map((it) => sw(it, it.hex ? `data-tf="${ESC(it.hex)}"` : '')).join('')}</div>` : '<p class="small muted">Not chosen on these fronts last year.</p>'}</div>`; }).join('');
    const glassChosen = Object.entries(f.chosen).filter(([k]) => k.startsWith('Glass: '));
    const glassBlock = f.glass ? `<h4>Glass these fronts take</h4><div class="fitg">${Object.entries(f.glass).map(([k, ns]) => { const ch = f.chosen[`Glass: ${k}`]; return `<div class="fitk"><h5><button type="button" class="kbtn" data-tg="${k}"><span class="mvsw" style="background:#${GLASS_TINT[k].toString(16).padStart(6, '0')}"></span> ${ESC(k)}</button> <span class="muted small">${num(ns.length)}</span></h5><p class="why">${ESC(ns.slice(0, 14).join(', '))}${ns.length > 14 ? ` and ${num(ns.length - 14)} more` : ''}</p>${ch ? `<p class="small">Chosen last year: ${num(ch.pieces)} pieces</p>` : ''}</div>`; }).join('')}</div>` : glassChosen.length ? `<h4>Glass and mirror chosen on these fronts last year</h4><p class="small">${glassChosen.map(([k, c]) => `${ESC(k.slice(7))} ${num(c.pieces)}`).join(' · ')}</p>` : '';
    const other = f.chosen['Other front finish'];
    drawer(`Structures · ${x.label}`, f.label, `<div class="mvgrid"><div><div id="fcanvas"></div><p class="small muted">On ${ESC(M[f.lead]?.code ?? '')}, this set of fronts' most chosen module drawn in 3D, without what sits inside. Click a finish or a glass to see the fronts in it; <button type="button" class="linkb" id="tclear">back to plain</button>.</p></div>
      <div><dl class="facts"><dt>Kind</dt><dd>${ESC(f.kind)}</dd><dt>Opens</dt><dd>${ESC(f.opening)}${f.frame ? `, ${ESC(f.frame.toLowerCase())}` : ''}</dd><dt>Brands</dt><dd>${brTags(f.brands)}</dd><dt>Front codes</dt><dd>${ESC(f.codes.join(', ') || 'none')}</dd>
        <dt>Last year</dt><dd>HomeLane ${num(f.pieces.HL)} pieces in ${num(f.homes.HL)} homes; DesignCafe ${num(f.pieces.DC)} pieces in ${num(f.homes.DC)} homes</dd></dl></div></div>
      <h4>Finishes these fronts take</h4><div class="fitg">${famBlocks || '<p class="small muted">No front finish listed in Nucleus.</p>'}</div>
      ${glassBlock}${other ? `<p class="small muted">Also on the quotes, ${num(other.pieces)} pieces in finishes Utilisation could not place in a family.</p>` : ''}
      <h4>Its modules</h4><div class="tw"><table class="r2pt"><thead><tr><th>Module</th><th>Brand</th><th class="n">Pieces</th><th class="n">Homes</th><th class="n">List price, by size</th><th class="n">Material cost</th></tr></thead><tbody>${f.modules.slice(0, 60).map((id) => { const y = M[id] ?? {}; return `<tr class="click" data-mv="${id}"><td><b>${ESC(y.code ?? id)}</b><div class="why">${ESC(y.name ?? '')}</div></td><td>${y.brand === 'HL' ? 'HomeLane' : 'DesignCafe'}</td><td class="n">${num(y.pieces)}</td><td class="n">${num(y.homes)}</td>${prCells(y.pr)}</tr>`; }).join('')}</tbody></table></div>${f.modules.length > 60 ? `<p class="small muted">The 60 most chosen of ${num(f.modules.length)}.</p>` : ''}`);
    const host = $('#fcanvas'), draw = async () => { if (!M[f.lead]?.has3d) { host.innerHTML = '<div class="nopic">No 3D for these fronts yet: Module Analytics has not drawn their module.</div>'; return; } const tint = {}; if (T.front != null) tint.front = T.front; if (T.glass != null) tint.glass = T.glass; try { await (await S3()).show(host, f.lead, 'sf', { height: 340, ...(Object.keys(tint).length ? { tint } : {}) }); } catch { host.innerHTML = '<div class="nopic">The 3D canvas could not open.</div>'; } };
    $('#dwBody').onclick = (e) => { const a = e.target.closest('[data-tf]'), g = e.target.closest('[data-tg]'); if (a) { T.front = hexNum(a.dataset.tf); draw(); } else if (g) { T.glass = GLASS_TINT[g.dataset.tg]; draw(); } else if (e.target.closest('#tclear')) { T.front = null; T.glass = null; draw(); } };
    await draw();
  }

  // ======================================================= Modules
  let KIT = null;
  const kit = async () => { const k = `${S.brand}|${S.set}`; if (!KIT || KIT.k !== k) KIT = { k, d: await api(`/api/kit?brand=${S.brand}&set=${S.set}`) }; return KIT.d; };
  const setSeg = () => seg('set', S.set, ['kitchen', 'wardrobes', 'other', 'all'].map((s) => [s, SETN[s]]));
  const fitBlock = (list, D) => `<div class="fitg">${list.map((f) => `<div class="fitk"><h5>${ESC(f.kind)}</h5><p class="why">${num(f.homes)} homes (${pc(f.homes / D.homes)}), ${plural(f.items, 'item')}</p>${f.top.slice(0, 4).map((x) => `<div class="mvit" title="${ESC(x.sub ?? '')}">${swatch(x)}<span>${ESC(x.name)}</span><span class="muted">${num(x.homes)} homes</span></div>`).join('')}</div>`).join('')}</div>`;
  const prCells = (pr) => `<td class="n small">${pr ? (pr[0] != null ? rng(pr[0], pr[1]) : '<span class="muted">none</span>') : '<span class="muted">no price</span>'}</td><td class="n small">${pr ? rng(pr[2], pr[3]) : ''}</td>`;
  const modTable = (ids, D) => `<div class="tw"><table class="r2pt"><thead><tr><th>Module</th><th class="n">Pieces</th><th class="n">Homes</th><th class="n">List price, by size</th><th class="n">Material cost</th><th>Room set</th></tr></thead><tbody>${ids.slice(0, 60).map((id) => { const x = D.mods[id]; return `<tr class="click" data-mv="${id}"><td><b>${ESC(x.code)}</b><div class="why">${ESC(x.name)}${x.live === false ? ' · switched off in Nucleus' : ''}</div></td><td class="n">${num(x.pieces)}</td><td class="n">${num(x.homes)}</td>${prCells(x.pr)}<td>${ESC(SETN[x.set] ?? '')}</td></tr>`; }).join('')}</tbody></table></div>${ids.length > 60 ? `<p class="small muted">The 60 most chosen of ${num(ids.length)} modules.</p>` : ''}`;
  const kitKey = '<p class="small muted"><span class="keyc" style="background:#c9a77c"></span>box <span class="keyc" style="background:#b9b2a6"></span>back <span class="keyc" style="background:#e3c25a"></span>fronts <span class="keyc" style="background:#a9c28f"></span>internals <span class="keyc" style="background:#d9b48a"></span>drawer boxes <span class="keyc" style="background:#50545a"></span>hardware</p>';

  async function sf(m) {
    const D = await kit(), byKey = new Map(D.sf.map((g) => [g.key, g]));
    const pieces = D.sf.reduce((a, g) => a + g.pieces, 0), sts = D.structures.slice(0, S.stN);
    m.innerHTML = `${head('Structure and facade', `The box with its fronts, as the customer sees it from the room: every structure (the box: sides, top, bottom, back, rails, legs) ${BR[S.brand]}'s homes chose last year, with each set of fronts (shutters, flaps, fillers, glass, profiles, handles, and every drawer and pull-out whole, its box with it) it was chosen with. The internals sit apart, on <a href="#internals" data-go2="internals">Internals</a>. Most chosen first; click a pair for it in 3D and its modules: Fly by or Take apart slides each drawer and pull-out out whole and swings each shutter open on its hinges; the box, its fillers and blind panels stay where they are.`)}
      ${setSeg()}
      <div class="kpis">${kpi(num(D.structures.length), 'structures (boxes)', 'h')}${kpi(num(D.sf.length), 'structure and facade pairs', '')}${kpi(num(new Set(D.sf.flatMap((g) => g.modules)).size), 'cabinet modules on them', '')}${kpi(num(pieces), 'pieces homes chose', '')}</div>
      ${kitKey}
      ${sts.map((st) => { const gs = st.groups.map((k) => byKey.get(k)).filter(Boolean); return `<div class="stblk"><h4>${ESC(st.label)}</h4><p class="why">${num(st.pieces)} pieces in ${num(st.homes)} homes (${pc(st.homes / D.homes)}) · ${plural(gs.length, 'facade')} · ${plural(st.modules, 'module')}${S.set === 'all' ? ` · ${ESC(SETN[st.set])}` : ''}</p>
        <div class="cgrid">${gs.slice(0, 12).map((g) => `<button type="button" class="ccard" data-open="sf" data-key="${ESC(g.key)}">${D.mods[g.lead]?.has3d ? snapImg(g.lead, 'sf') : '<div class="nopic">no 3D yet</div>'}<span class="cl"><b>${ESC(g.facade)}</b><span class="muted">${num(g.pieces)} pieces · ${num(g.homes)} homes</span><span class="muted">${ESC(g.modules.slice(0, 3).map((id) => D.mods[id]?.code).join(', '))}${g.modules.length > 3 ? ` and ${num(g.modules.length - 3)} more` : ''}</span></span></button>`).join('')}</div>
        ${gs.length > 12 ? `<p class="small muted">And ${num(gs.length - 12)} more facades on this box: ${ESC(gs.slice(12).map((g) => `${g.facade} (${num(g.pieces)})`).join(', '))}.</p>` : ''}</div>`; }).join('')}
      ${D.structures.length > S.stN ? `<p><button type="button" class="btn" id="stmore">Show ${num(Math.min(20, D.structures.length - S.stN))} more of ${num(D.structures.length)} structures</button></p>` : ''}
      <h3 class="sec">Fittings of the box and fronts</h3>
      <p class="small muted">The hardware on the quotes that holds the box together or works its fronts and drawers (hinges, lift ups, handleless profiles, sliding and rolling systems, locks, drawer systems and channels, joinery, brackets, legs, skirting), by kind, for every room together: the quotes count it per home, not per module.</p>
      ${fitBlock(D.fittings.box, D)}
      ${src(D)}`;
    onSeg(m, 'set', (k) => { S.set = k; S.stN = 20; go('sf'); });
    const more = m.querySelector('#stmore'); if (more) more.onclick = () => { S.stN += 20; sf(m).then(() => onSeg(m, 'tabs', go)); };
    m.querySelectorAll('[data-go2]').forEach((el) => { el.onclick = (e) => { e.preventDefault(); go(el.dataset.go2); }; });
    thumbs(m);
  }

  async function internals(m) {
    const D = await kit(), gs = D.internals, pieces = gs.reduce((a, g) => a + g.pieces, 0), cabPieces = pieces + (D.none?.pieces ?? 0);
    m.innerHTML = `${head('Internals', `What sits inside the box and stays there when it comes apart, on its own: shelves, partitions, vertical panels, and drawers or trays with no front of their own on the facade (inner drawers behind a shutter), as each cabinet ${BR[S.brand]}'s homes chose last year carried them, and the fittings inside (baskets, pull outs, inserts, corner units, bins). In 3D the internals are green in the box drawn faint, without its fronts. A drawer with its front on the facade goes out whole, its box with it, on <a href="#sf" data-go2="sf">Structure and facade</a>.`)}
      ${setSeg()}
      <div class="kpis">${kpi(num(gs.length), 'different inside sets', 'h')}${kpi(num(pieces), 'pieces with internals', '')}${kpi(pc(pieces / (cabPieces || 1)), 'of cabinet pieces have them', '')}${kpi(num(D.none?.pieces ?? 0), 'pieces with no internals', '')}</div>
      <div class="cgrid">${gs.slice(0, S.inN).map((g) => `<button type="button" class="ccard" data-open="in" data-key="${ESC(g.key)}">${D.mods[g.lead]?.has3d ? snapImg(g.lead, 'in') : '<div class="nopic">no 3D yet</div>'}<span class="cl"><b>${ESC(g.label)}</b><span class="muted">${num(g.pieces)} pieces · ${num(g.homes)} homes</span><span class="muted">in ${plural(g.structures, 'box', 'boxes')} · ${plural(g.modules.length, 'module')}${S.set === 'all' ? ` · ${ESC(SETN[g.set])}` : ''}</span></span></button>`).join('')}</div>
      ${gs.length > S.inN ? `<p><button type="button" class="btn" id="inmore">Show ${num(Math.min(48, gs.length - S.inN))} more of ${num(gs.length)}</button></p>` : ''}
      <h3 class="sec">Fittings inside</h3>
      <p class="small muted">The hardware on the quotes that goes inside the box, by kind, for every room together: the quotes count it per home, not per module. Pull-outs and baskets are counted here, as Atom's layers keep them, though in 3D a pull-out's frame goes out with its front: a quote line does not say whether a basket hangs on a front or sits behind a shutter. Wall racks, midway rails, lights and unnamed hardware stay on the Materials page only.</p>
      ${fitBlock(D.fittings.internals, D)}
      ${src(D)}`;
    onSeg(m, 'set', (k) => { S.set = k; S.inN = 48; go('internals'); });
    const more = m.querySelector('#inmore'); if (more) more.onclick = () => { S.inN += 48; internals(m).then(() => onSeg(m, 'tabs', go)); };
    m.querySelectorAll('[data-go2]').forEach((el) => { el.onclick = (e) => { e.preventDefault(); go(el.dataset.go2); }; });
    thumbs(m);
  }

  /** a structure-and-facade pair or an inside set: in 3D, its numbers and its modules */
  async function openGroup(kind, key) {
    // a module's own pair may be in another room set than the page's: look in every set
    let D = await kit(), g = (kind === 'sf' ? D.sf : D.internals).find((x) => x.key === key);
    if (!g) { D = await api(`/api/kit?brand=${S.brand}&set=all`); g = (kind === 'sf' ? D.sf : D.internals).find((x) => x.key === key); }
    if (!g) return;
    if (kind === 'sf') {
      const inner = g.internals.map(([k, n]) => `<li>${ESC(D.inLabels[k] ?? k)} <span class="muted">${num(n)} pieces</span></li>`).join('');
      drawer(`Structure and facade · ${BR[S.brand]}`, `${g.structure}, with ${g.facade}`, `<div class="mvgrid"><div><div id="gcanvas"></div><p class="small muted">The box and its fronts, every drawer and pull-out whole, without what sits inside. Shown on ${ESC(D.mods[g.lead]?.code ?? '')}, its most chosen module drawn in 3D, at its reference size.</p></div>
        <div><dl class="facts"><dt>Structure</dt><dd>${ESC(g.structure)}</dd><dt>Facade</dt><dd>${ESC(g.facade)}</dd><dt>Pieces</dt><dd><b>${num(g.pieces)}</b></dd><dt>Homes</dt><dd><b>${num(g.homes)}</b> of ${num(D.homes)} (${pc(g.homes / D.homes)})</dd><dt>Room set</dt><dd>${ESC(SETN[g.set])}</dd></dl>
        <h4>The internals it came with</h4><ul class="small">${inner}</ul><p class="small"><a href="#structures/${encodeURIComponent(g.s)}" data-stlink="${ESC(g.s)}">Every facade possible on this box</a></p></div></div>
        <h4>Its modules</h4>${modTable(g.modules, D)}`);
      $('#dwBody').querySelector('[data-stlink]')?.addEventListener('click', (e) => { e.preventDefault(); closeDrawer(); openStructure(e.currentTarget.dataset.stlink); });
      try { await (await S3()).show($('#gcanvas'), g.lead, 'sf', { height: 340 }); } catch { $('#gcanvas').innerHTML = '<div class="nopic">The 3D canvas could not open.</div>'; }
    } else {
      drawer(`Internals · ${BR[S.brand]}`, g.label, `<div class="mvgrid"><div><div id="gcanvas"></div><p class="small muted">The internals in green, in the box drawn faint, without its fronts. Shown on ${ESC(D.mods[g.lead]?.code ?? '')}, its most chosen module drawn in 3D, at its reference size.</p></div>
        <div><dl class="facts"><dt>Inside set</dt><dd>${ESC(g.label)}</dd><dt>Pieces</dt><dd><b>${num(g.pieces)}</b></dd><dt>Homes</dt><dd><b>${num(g.homes)}</b> of ${num(D.homes)} (${pc(g.homes / D.homes)})</dd><dt>In</dt><dd>${plural(g.structures, 'box', 'boxes')}, ${plural(g.modules.length, 'module')}</dd><dt>Room set</dt><dd>${ESC(SETN[g.set])}</dd></dl></div></div>
        <h4>Its modules</h4>${modTable(g.modules, D)}`);
      try { await (await S3()).show($('#gcanvas'), g.lead, 'in', { height: 340 }); } catch { $('#gcanvas').innerHTML = '<div class="nopic">The 3D canvas could not open.</div>'; }
    }
  }

  const PAGES = { homes, rooms, sizes, materials, catalogue, structures, sf, internals };
  const fromHash = () => { const [id, sub] = location.hash.slice(1).split('/'); if (id === 'structures') S.stSel = sub ? decodeURIComponent(sub) : null; return id || 'homes'; };
  window.addEventListener('popstate', () => { const id = fromHash(); if (PAGE[id]) go(id, true); });
  go(fromHash());
})();
