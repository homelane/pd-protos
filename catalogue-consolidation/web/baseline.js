// Catalogue Consolidation: the catalogue baseline (PD, 28 Nov 2026). Step 1 is every input SKU, one category a loop, in
// 4 passes (list, describe, picture, match), each checked by code and reviewed here before the next; then the modules.
// Every view shows all the data, and picked rows (or one row) can be changed together: today, the unit price for cost.
(() => {
  const PLAN = [
    { loop: '1.1', cat: 'boards', label: 'Boards', passes: ['list', 'describe', 'picture', 'match'] },
    { loop: '1.2', cat: 'shades', label: 'Laminates and other shades', passes: ['list', 'describe', 'picture', 'match'] },
    { loop: '1.3', cat: 'edgebands', label: 'Edge bands', passes: ['list', 'describe', 'picture', 'match'] },
    { loop: '1.4', cat: 'handles', label: 'Handles', passes: ['list', 'describe', 'picture', 'match'] },
    { loop: '1.5', cat: 'hardware', label: 'Hardware', passes: ['list', 'describe', 'match'] },
    { loop: '1.6', cat: 'accessories', label: 'Accessories and add-ons', passes: ['list', 'describe', 'match'] },
    { loop: '1.7', cat: 'glass', label: 'Glass and legs', passes: ['list', 'describe', 'picture', 'match'] },
    { loop: '2.1', cat: 'modules', set: 'kitchen', page: 'mod-kitchen', label: 'Modules, kitchen units first: every piece by layer, its material and SAP code, bill, cost, price range, cities, homes and shades', passes: ['build'] },
    { loop: '2.2', cat: 'modules', set: 'wardrobes', page: 'mod-wardrobes', label: 'Modules: wardrobes, lofts and storage, the same build, each module in one set, boxes matched across sets', passes: ['build'] },
    { loop: '2.4', cat: 'modules', set: 'other', page: 'mod-other', label: 'Modules: beds, kids\' furniture, jaali and everything else, so every live module sits in one set', passes: ['build'] },
    { loop: '2.5', cat: 'calls', page: 'mod-calls', label: 'Module calls: our draft keep, merge, close, review or discontinue on every live module, by use, box and margin', passes: ['build'] },
    { loop: '2.3', cat: 'pricing', page: 'mod-pricing', label: 'Pricing and margins: list, paid after each home\'s discount, materials at buying prices, material margin by module, layer, box and brand', passes: ['build'] },
    { loop: '3.1', cat: 'use', label: 'Utilisation on the baseline', passes: ['build'] },
  ];
  const PASS = { list: 'List', describe: 'Describe', picture: 'Picture', match: 'Match', build: 'Build' };
  const BRAND = { HOMELANE: 'HomeLane', LUXE: 'Luxe', HLVALUE: 'HL Value', BRIGADE: 'Brigade', HLBRIGADE: 'HL Brigade', DOOWUP: 'Doowup', DEALER: 'Dealer', DC: 'DesignCafe', QP: 'QP' };
  const FAMS = ['HomeLane', 'DesignCafe', 'Doowup', 'Dealer'];
  const SRCNAME = { nucleus: 'Nucleus base price', purchase: 'purchase price', manual: 'set by hand' };
  let I = null, S = null, H = null;
  const F = { fam: 'all', type: 'all', q: '', flag: 'all', view: 'variants', shown: 0, rules: false };
  const SEL = new Set();
  let RV = null;
  const $ = (s, r = document) => r.querySelector(s);

  async function load(force) {
    if (I && !force) return;
    const [a, b] = await Promise.all([fetch('/api/inputs').then((r) => r.json()), fetch('/api/state').then((r) => r.json())]);
    if (a.error) throw new Error(a.error);
    I = a; S = b;
  }
  const refreshState = async () => { S = await fetch('/api/state').then((r) => r.json()); };
  async function post(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json(); if (!r.ok) throw new Error(j.error ?? 'could not save'); return j;
  }

  // ---------- loop state: the latest review of each pass
  const review = (loop, pass) => [...(S?.loops?.reviews ?? [])].reverse().find((r) => r.loop === loop && r.pass === pass) ?? null;
  const built = (p, pass) => {
    if (p.cat === 'modules') return pass === 'build' && !!S?.modules?.[p.set];
    if (p.cat === 'pricing') return pass === 'build' && !!S?.pricing;
    if (p.cat === 'calls') return pass === 'build' && !!S?.calls;
    const c = I?.categories?.[p.cat]; if (!c) return false;
    const its = c.items ?? [];
    if (pass === 'list') return true;
    if (pass === 'describe') return its.some((i) => i.text);
    if (pass === 'picture') return its.some((i) => i.picture) || Object.values(c.phys ?? {}).some((x) => x.picture);
    return false;
  };
  function status(p, pass) {
    const r = review(p.loop, pass);
    if (r) return { k: r.verdict === 'accepted' ? 'ok' : 'back', label: r.verdict === 'accepted' ? 'Accepted' : 'Sent back', r };
    return built(p, pass) ? { k: 'wait', label: 'Waiting for review' } : { k: 'todo', label: 'Not built yet' };
  }
  const chip = (s) => `<span class="st st-${s.k}">${H.esc(s.label)}</span>`;

  // ---------- the unit price used for cost, from the page's choices
  function used(item, cat) {
    const o = S?.settings?.unitPrice?.items?.[item.key], d = S?.settings?.unitPrice?.defaults?.[cat]?.source ?? 'nucleus';
    const want = o?.source ?? d;
    const val = (s) => (s === 'nucleus' ? item.nucleus?.v ?? null : s === 'purchase' ? item.purchase?.perSqft ?? null : s === 'manual' ? o?.value ?? null : null);
    let v = val(want), src = want, fell = false;
    // the chosen price missing: the other one (Nucleus or purchase), marked as a fallback
    if (v == null) { const alt = want === 'purchase' || want === 'manual' ? 'nucleus' : 'purchase'; const av = val(alt); if (av != null) { v = av; src = alt; fell = true; } }
    return { v, src, fell, own: !!o };
  }
  const tags = (i) => `${i.families.map((f) => `<span class="tg tg-${f === 'HomeLane' ? 'h' : f === 'DesignCafe' ? 'd' : 'o'}" title="${H.esc(i.tags.map((t) => BRAND[t] ?? t).join(', '))}">${H.esc(f === 'HomeLane' ? 'HL' : f === 'DesignCafe' ? 'DC' : f)}</span>`).join('')}${(() => { const sub = i.tags.map((t) => BRAND[t] ?? t).filter((l) => !FAMS.includes(l)); return sub.length ? `<div class="why">also ${H.esc(sub.join(', '))}</div>` : ''; })()}`;
  const swatch = (pic, colour, big) => (pic ? `<img class="sw${big ? ' big' : ''}" src="/pictures/${H.esc(pic.file)}" alt="" loading="lazy">` : colour?.hex ? `<span class="sw${big ? ' big' : ''}" style="background:${H.esc(colour.hex)}" title="a measured colour, no picture"></span>` : `<span class="sw none${big ? ' big' : ''}" title="no picture yet"></span>`);
  const forAI = (cat) => `<span class="forai">For AI: <a href="/api/export.jsonl?cat=${cat}">JSON lines</a> · <a href="/api/export.md?cat=${cat}">Markdown</a> · <a href="/api/export.md">everything</a></span>`;
  const srcLine = (c, k) => `<p class="srcline">Source: ${H.esc(c.sources[k] ?? '')}</p>`;

  // ---------- a category (boards today)
  function category(cat, m, more = false) {
    if (['shades', 'edgebands', 'handles', 'hardware', 'accessories', 'glass'].includes(cat) && I.categories[cat]) return groupedPage(I.categories[cat], cat, m, more);
    const c = I.categories[cat];
    if (!c) { const p = PLAN.find((x) => x.cat === cat); m.innerHTML = `<h2 class="pg">${H.esc(p?.label ?? cat)}</h2><p class="sub">Not built yet: this category comes after the loop before it is accepted.</p>`; return; }
    const p = PLAN.find((x) => x.cat === cat), live = c.items.filter((i) => i.live), q = F.q.trim().toLowerCase();
    const list = (F.view === 'skus' ? live : []).filter((i) => (F.fam === 'all' || i.families.includes(F.fam)) && (F.type === 'all' || String(i.type.id) === F.type)
      && (F.flag === 'all' || (F.flag === 'noprice' && !i.nucleus) || (F.flag === 'nosap' && !i.sap.codes.length) || (F.flag === 'purchase' && i.purchase) || (F.flag === 'hand' && S.settings?.unitPrice?.items?.[i.key]) || (F.flag === 'copy' && i.dupOf) || (F.flag === 'keep' && i.ours?.action === 'Keep') || (F.flag === 'cut' && i.ours && i.ours.action !== 'Keep'))
      && (!q || `${i.name} ${i.mfg} ${i.sap.desc ?? ''} ${i.sap.codes.map((x) => x.code).join(' ')}`.toLowerCase().includes(q)))
      .sort((a, b) => a.type.name.localeCompare(b.type.name) || (a.thickness ?? 0) - (b.thickness ?? 0) || a.colour.localeCompare(b.colour));
    if (!more) F.shown = 0;
    const page = list.slice(F.shown, F.shown + 250);
    const row = (i) => { const u = used(i, cat); return `<tr class="click" data-k="${i.key}"><td class="pick"><input type="checkbox" data-pick="${i.key}" ${SEL.has(i.key) ? 'checked' : ''} aria-label="Pick ${H.esc(i.name)}"></td>
      <td><b>${H.esc(i.name)}</b><div class="why">${H.esc([i.type.name, i.mfg && i.mfg !== '-' ? `maker code ${i.mfg}` : ''].filter(Boolean).join(' · '))}</div></td>
      <td>${tags(i)}</td>
      <td class="n">${i.nucleus ? `${H.rs(i.nucleus.v)}${i.nucleus.proc ? `<div class="why">+ ${H.rs(i.nucleus.proc)} processing</div>` : ''}` : '<span class="muted small">not in source</span>'}</td>
      <td class="n">${i.purchase ? `${H.rs(i.purchase.perSqft)}<div class="why">${H.rs(i.purchase.perBoard)} a board</div>` : '<span class="muted small">none</span>'}</td>
      <td class="n">${u.v == null ? '<span class="muted small">none</span>' : `<b>${H.rs(u.v)}</b>`}<div class="why">${H.esc(SRCNAME[u.src])}${u.fell ? ' (fallback)' : ''}${u.own ? ' · this item' : ''}</div></td>
      <td class="small">${i.sap.codes.length ? i.sap.codes.map((x) => H.esc(x.code)).join('<br>') : i.sap.candidates.length ? `<span class="muted">${i.sap.candidates.length} candidate${i.sap.candidates.length > 1 ? 's' : ''}</span>` : '<span class="muted">none</span>'}</td>
      <td class="small">${teamOurs(i)}</td>
      <td class="n">${i.c90 == null ? '<span class="muted small">n/a</span>' : H.fmt(i.c90)}</td></tr>`; };
    if (more) { $('#brows').insertAdjacentHTML('beforeend', page.map(row).join('')); }
    else {
      const fam = (f) => live.filter((i) => i.families.includes(f)).length;
      const def = S.settings?.unitPrice?.defaults?.[cat]?.source ?? 'nucleus';
      const types = [...new Map(live.map((i) => [i.type.id, i.type.name])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
      m.innerHTML = `<div class="crumb">Baseline / ${H.esc(c.label)}</div><h2 class="pg">${H.esc(c.label)}</h2>
        <p class="lede">Every live board in Nucleus, by brand, with its SAP code, its prices and where it sits: <b>today, on the category team's recommended path, and on ours</b>. The unit price used for cost is your choice, for the category or per board.</p>
        ${states(c, cat)}
        <div class="loopstrip"><b>Loop ${p.loop}</b>${p.passes.map((x) => `<span>${PASS[x]} ${chip(status(p, x))}</span>`).join('')}${forAI('boards')}<button type="button" class="btn" data-go2="loops">Review</button></div>
        <div class="kpis">${H.kpi(H.fmt(live.length), 'live boards', 'h')}${H.kpi(H.fmt(c.types.filter((t) => t.live).length), 'live board types')}${H.kpi(H.fmt(fam('HomeLane')), 'HomeLane family')}${H.kpi(H.fmt(fam('DesignCafe')), 'DesignCafe', 'd')}${H.kpi(H.fmt(live.filter((i) => i.nucleus).length), `with a Nucleus price (${H.esc(c.version)})`)}${H.kpi(H.fmt(live.filter((i) => i.sap.codes.length).length), 'with their SAP code')}${H.kpi(H.fmt(live.filter((i) => i.purchase).length), 'with a purchase price', 's')}</div>
        <div class="flt"><span class="small muted">Unit price for cost, by default:</span><div class="seg" id="bdef">${[['nucleus', 'Nucleus base price'], ['purchase', 'Purchase price']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${def === k}">${l}</button>`).join('')}</div><span class="small muted">rupees a sq ft; a board without the chosen price takes the other one, marked as a fallback</span></div>
        <div class="flt"><div class="seg" id="bview">${[['variants', "The team's 13"], ['skus', 'Every board'], ['types', 'Board types']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${F.view === k}">${l}</button>`).join('')}</div>
          <div class="seg" id="bfam">${[['all', 'Every brand'], ...FAMS.map((f) => [f, f])].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${F.fam === k}">${l}</button>`).join('')}</div>
          <select id="btype"><option value="all">Every board type</option>${types.map(([id, n]) => `<option value="${id}"${F.type === String(id) ? ' selected' : ''}>${H.esc(n)}${types.filter((x) => x[1] === n).length > 1 ? ` (${id})` : ''}</option>`).join('')}</select>
          <div class="chips" id="bflag">${[['all', 'All'], ['keep', 'We keep'], ['cut', 'We merge, move or cut'], ['copy', 'Copies another board'], ['noprice', 'No Nucleus price'], ['nosap', 'No SAP code'], ['purchase', 'Has a purchase price'], ['hand', 'Price set per board']].map(([k, l]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${F.flag === k}">${l}</button>`).join('')}</div>
          <input type="search" id="bq" placeholder="Search a name, code or SAP code" value="${H.esc(F.q)}"><span class="small muted" id="bcnt"></span></div>
        <div class="bulk" id="bulk" hidden></div>
        <div id="bbody"></div>`;
      if (F.view === 'types') typesTable(c);
      else if (F.view === 'variants') variantsTable(c, cat, m);
      else {
        $('#bbody').innerHTML = `<div class="tw tall"><table><thead><tr><th class="pick"><input type="checkbox" id="pickall" aria-label="Pick every row shown"></th><th>Board</th><th>Brands</th><th class="n">Nucleus base, a sq ft</th><th class="n">Purchase, a sq ft</th><th class="n">Unit price used</th><th>SAP code</th><th>Team / ours</th><th class="n">SAP use, 90 days</th></tr></thead><tbody id="brows">${page.map(row).join('') || '<tr><td colspan="9" class="muted">Nothing matches.</td></tr>'}</tbody></table></div><div id="bmore"></div>`;
        $('#pickall').addEventListener('change', (e) => { for (const i of list) e.target.checked ? SEL.add(i.key) : SEL.delete(i.key); category(cat, m); });
        $('#brows').addEventListener('click', (e) => { if (e.target.matches('[data-pick]')) { e.target.checked ? SEL.add(e.target.dataset.pick) : SEL.delete(e.target.dataset.pick); bulkBar(cat, m); return; } const tr = e.target.closest('tr[data-k]'); if (tr) itemDrawer(cat, c.items.find((x) => x.key === tr.dataset.k), m); });
      }
      $('[data-go2]').addEventListener('click', () => H.go('loops'));
      $('#bdef').addEventListener('click', async (e) => { const b = e.target.closest('button'); if (!b) return; await post('/api/settings', { cat, default: b.dataset.k }); await refreshState(); category(cat, m); });
      $('#bview').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { F.view = b.dataset.k; category(cat, m); } });
      $('#bfam').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { F.fam = b.dataset.k; category(cat, m); } });
      $('#btype').addEventListener('change', (e) => { F.type = e.target.value; category(cat, m); });
      $('#bflag').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { F.flag = b.dataset.k; category(cat, m); } });
      let t; $('#bq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value; category(cat, m); const x = $('#bq'); x.focus(); x.setSelectionRange(F.q.length, F.q.length); }, 250); });
      bulkBar(cat, m);
    }
    F.shown += page.length;
    if (!more) $('#rulesBtn')?.addEventListener('click', () => { F.rules = !F.rules; category(cat, m); });
    if (F.view === 'skus') {
      $('#bcnt').textContent = `${H.fmt(list.length)} boards`;
      $('#bmore').innerHTML = F.shown < list.length ? `<p><button class="btn" id="bmb" type="button">Show the next ${H.fmt(Math.min(250, list.length - F.shown))} of ${H.fmt(list.length - F.shown)}</button></p>` : '';
      $('#bmb')?.addEventListener('click', () => category(cat, m, true));
    }
    if (!more) m.insertAdjacentHTML('beforeend', sources(c));
  }


  // ---------- today, the team's path and ours
  const ACT = { Keep: 'ok', 'Keep for now': 'ok', Merge: 'wait', Move: 'wait', 'Decide later': 'todo', 'Not decided here': 'todo', 'Not in Nucleus': 'todo', Discontinue: 'back', Retain: 'ok', Consolidate: 'wait', Review: 'wait', New: 'ok', 'Close to new designs': 'wait' };
  // our draft in the words every page uses (Project Atom's shared calls); the team's own words stay as they are
  const SHARED = { 'Keep for now': 'Keep', 'Decide later': 'Review', Move: 'Merge', 'Not decided here': 'Follows its modules' };
  const act = (a, extra) => (!a ? '<span class="muted small">n/a</span>' : window.Atom && (SHARED[a] || ['Keep', 'Merge', 'Review', 'Discontinue', 'Close to new designs'].includes(a)) ? `${window.Atom.chip(SHARED[a] ?? a, a)}${extra ? ` <span class="small">${H.esc(extra)}</span>` : ''}` : `<span class="st st-${ACT[a] ?? 'todo'}">${H.esc(a)}${extra ? ` ${H.esc(extra)}` : ''}</span>`);
  const oursExtra = (o) => (!o?.target ? '' : o.action === 'Keep' ? `as ${o.target}` : o.action === 'Discontinue' ? `, homes to ${o.target}` : `into ${o.target}`);
  const teamOurs = (i) => `${i.team ? `<div>Team: ${act(i.team.H ?? i.team.C)}</div>` : '<div class="muted">Team: outside its 13</div>'}<div>Ours: ${act(i.ours?.action, i.ours?.action === 'Keep' ? '' : oursExtra(i.ours))}</div>`;
  function states(c, cat) {
    const f = c.frame; if (!f) return '';
    return `<div class="states">
      <div><h4>Today</h4><div class="big">${H.fmt(f.current.rows)}</div><p>live boards in Nucleus, which are <b>${H.fmt(f.current.physical)} physical boards</b> and <b>${H.fmt(f.current.variants)} variants</b> (the team's ${H.fmt(f.current.teamVariants)}, plus ${H.fmt(f.current.outside)} grades their list leaves out)</p></div>
      <div><h4>The category team's recommended path</h4><div class="big">${H.fmt(f.team.variants)} of ${H.fmt(f.team.of)}</div><p>variants kept (${H.esc(f.team.source)}): only BWP Pro Max at 6 mm goes</p></div>
      <div><h4>End state (Keep or Discard)</h4><div class="big small2" id="estally">${tally(c, cat)}</div><p>your call on each variant, once the whole journey is done; open until you choose</p></div>
      <div class="ours"><h4>Our recommended path (draft)</h4><div class="big">${H.fmt(f.ours.variants)}</div><p>${f.ours.targets.map((t) => H.esc(t)).join(', ')}</p><p><button type="button" class="btn" id="rulesBtn">${F.rules ? 'Hide' : 'Show'} our rules</button></p></div>
    </div>
    ${F.rules ? `<div class="rules"><p class="small muted">${H.esc(f.ours.version)}. Each board takes the first rule that applies.</p><ol class="steps">${f.ours.rules.map((r) => `<li><span class="ic na">${H.esc(r.id)}</span><span class="t">${H.esc(r.t)}</span><span class="s">${H.esc(r.say)}</span></li>`).join('')}</ol></div>` : ''}`;
  }
  // ---------- the category team's 13 (and what their list leaves out), each opening to the boards merged into it
  const OPEN = new Set();
  const pct = (u) => (u ? `${H.fmt(u.homes)} <span class="muted">(${(100 * u.share).toFixed(u.share < 0.1 ? 1 : 0)}%)</span>${u.front != null ? `<div class="why">${H.fmt(u.front)} on fronts</div>` : ''}${u.via ? `<div class="why">${u.lower ? 'at least, ' : ''}through ${H.esc(u.via)}</div>` : ''}${u.trend != null && u.trend > 1.15 ? ' <span title="rising: a bigger share of homes in the last 6 months" class="up">rising</span>' : u.trend != null && u.trend < 0.87 ? ' <span title="falling: a smaller share of homes in the last 6 months" class="down">falling</span>' : ''}` : '<span class="muted small">none</span>');
  const clash = (o, use) => { const hi = ['HL', 'DC'].filter((b) => (use?.[b]?.share ?? 0) >= 0.1); return o && ['Discontinue', 'Merge'].includes(o.action) && hi.length ? `<div class="clash">Check: in ${hi.map((b) => `${Math.round(100 * use[b].share)}% of ${b === 'HL' ? 'HomeLane' : 'DesignCafe'} homes`).join(' and ')}</div>` : ''; };
  const esBtns = (cat, key) => { const v = S.settings?.endState?.[cat]?.[key]?.value; return `<div class="es" data-es="${H.esc(key)}"><button type="button" class="esb${v === 'keep' ? ' on-keep' : ''}" data-v="keep" aria-pressed="${v === 'keep'}">Keep</button><button type="button" class="esb${v === 'discard' ? ' on-discard' : ''}" data-v="discard" aria-pressed="${v === 'discard'}">Discard</button></div>`; };
  function variantsTable(c, cat, m) {
    const nodes = [...c.tree, null, ...c.outside].filter((n) => n === null || F.fam === 'all' || n.lenses.design.brands.includes(F.fam));
    const teamCell = (t) => (t ? `<div>HL ${t.H ? `${act(t.H.action)}${t.H.abc ? ` <span class="abc ${H.esc(t.H.abc)}">${H.esc(t.H.abc)}</span>` : ''}` : '<span class="muted small">not offered</span>'}</div><div>DC ${t.C ? `${act(t.C.action)}${t.C.abc ? ` <span class="abc ${H.esc(t.C.abc)}">${H.esc(t.C.abc)}</span>` : ''}` : '<span class="muted small">not offered</span>'}</div>` : '<span class="muted small">outside its 13</span>');
    const row = (n) => `<tr class="vrow" data-node="${H.esc(n.key)}"><td><button type="button" class="exp" data-exp="${H.esc(n.key)}" aria-expanded="${OPEN.has(n.key)}" aria-label="Show the boards merged into ${H.esc(n.name)}">${OPEN.has(n.key) ? '▾' : '▸'}</button> <a href="#" class="vname" data-open="${H.esc(n.key)}"><b>${H.esc(n.name)}</b></a><div class="why">${H.esc(n.grade)}${n.sure ? '' : ' · grade to confirm'} · ${H.fmt(n.rows)} rows, ${H.fmt(n.physical.length)} physical boards</div></td>
        <td>${pct(n.lenses.use.HL)}</td><td>${pct(n.lenses.use.DC)}</td><td class="small">${teamCell(n.team)}</td>
        <td>${act(n.ours.action, oursExtra(n.ours))}<div class="why">${H.esc(n.ours.rule)}: ${H.esc(n.ours.why)}</div>${clash(n.ours, n.lenses.use)}</td><td>${esBtns(cat, n.key)}</td></tr>
      ${OPEN.has(n.key) ? n.physical.map((p) => `<tr class="sub"><td><span class="indent"></span>${H.esc(p.name)}<div class="why">${p.keys.length > 1 ? `${H.fmt(p.keys.length)} rows merged: ${p.keys.map((k) => H.esc(c.items.find((x) => x.key === k)?.type.name ?? k)).join(', ')}` : H.esc(c.items.find((x) => x.key === p.keys[0])?.type.name ?? '')}</div></td>
        <td>${pct(p.use.HL)}</td><td>${pct(p.use.DC)}</td><td class="small">${p.families.map((f) => `<span class="tg tg-${f === 'HomeLane' ? 'h' : f === 'DesignCafe' ? 'd' : 'o'}">${H.esc(f === 'HomeLane' ? 'HL' : f === 'DesignCafe' ? 'DC' : f)}</span>`).join('')}</td>
        <td>${act(p.ours?.action, p.ours?.action === 'Keep' ? '' : oursExtra(p.ours))}${clash(p.ours, p.use)}</td><td>${esBtns(cat, `phys:${p.key}`)}</td></tr>`).join('') : ''}`;
    $('#bbody').innerHTML = `<div class="tw tall"><table class="tree"><thead><tr><th>The team's variant, and the boards merged into it</th><th>HomeLane homes</th><th>DesignCafe homes</th><th>Team (V1.1)</th><th>Recommended</th><th>End state</th></tr></thead><tbody>
      ${nodes.map((n) => (n === null ? `<tr class="sep"><td colspan="6"><b>Outside the team's 13</b> <span class="muted small">grades in Nucleus their list leaves out</span></td></tr>` : row(n))).join('')}</tbody></table></div>
      <p class="sub" style="margin-top:8px">Homes: ${H.esc(c.useRule ?? '')}; ${H.fmt(c.homesTotal.HL)} HomeLane and ${H.fmt(c.homesTotal.DC)} DesignCafe homes. A variant's homes count each home once, whichever of its boards it used. Rising or falling: the share of homes in the last 6 months against the 6 before. Keep and Discard are the end state, once the whole journey is done; nothing is decided by them today.</p>`;
    $('#bcnt').textContent = `${H.fmt(c.tree.length)} team variants, ${H.fmt(c.outside.length)} outside`;
    const body = $('#bbody');
    body.onclick = async (e) => {
      const ex = e.target.closest('[data-exp]'); if (ex) { const k = ex.dataset.exp; OPEN.has(k) ? OPEN.delete(k) : OPEN.add(k); variantsTable(c, cat, m); return; }
      const op = e.target.closest('[data-open]'); if (op) { e.preventDefault(); variantDrawer(c, cat, m, [...c.tree, ...c.outside].find((n) => n.key === op.dataset.open)); return; }
      const b = e.target.closest('.es button'); if (b) {
        const key = b.closest('[data-es]').dataset.es, cur = S.settings?.endState?.[cat]?.[key]?.value;
        try { await post('/api/settings', { cat, endState: { keys: [key], value: cur === b.dataset.v ? 'clear' : b.dataset.v } }); await refreshState(); variantsTable(c, cat, m); states2(c, cat); } catch (err) { alertLine(err.message); }
      }
    };
  }
  const alertLine = (t) => { const el = $('#bcnt'); if (el) el.textContent = t; };
  function states2(c, cat) { const el = $('#estally'); if (el) el.innerHTML = tally(c, cat); }
  function tally(c, cat) {
    const ES = S.settings?.endState?.[cat] ?? {}, keys = [...c.tree, ...c.outside].map((n) => n.key);
    const k = keys.filter((x) => ES[x]?.value === 'keep').length, d = keys.filter((x) => ES[x]?.value === 'discard').length;
    return `<b>${H.fmt(k)}</b> keep · <b>${H.fmt(d)}</b> discard · <b>${H.fmt(keys.length - k - d)}</b> open`;
  }
  function variantDrawer(c, cat, m, n) {
    const L = n.lenses, u = (b) => (L.use[b] ? `${H.fmt(L.use[b].homes)} of ${H.fmt(c.homesTotal[b])} homes (${(100 * L.use[b].share).toFixed(1)}%)` : 'no homes');
    const t = n.team;
    H.openDrawer(`${c.label} · ${t ? 'the team\'s variant' : 'outside the team\'s 13'}`, n.name, `
      <p>${H.esc(n.text ?? '')}</p>
      <p>${act(n.ours.action, oursExtra(n.ours))} <span class="small">${H.esc(n.ours.rule)}: ${H.esc(n.ours.why)}</span></p>${clash(n.ours, L.use)}
      <div class="lens3">
        <div><h4>Utilisation</h4><p><b>HomeLane:</b> ${u('HL')}</p><p><b>DesignCafe:</b> ${u('DC')}</p>${t ? `<p class="why">Team (6 months' consumption): HL ${t.H?.q != null ? H.fmt(t.H.q) : 'n/a'}${t.H?.abc ? `, ${H.esc(t.H.abc)}` : ''}; DC ${t.C?.q != null ? H.fmt(t.C.q) : 'n/a'}${t.C?.abc ? `, ${H.esc(t.C.abc)}` : ''}</p>` : ''}</div>
        <div><h4>Design and brand ethos</h4><p>${H.esc(L.design.use)}</p><p>Offered by: ${H.esc(L.design.brands.join(', ') || 'no brand')}</p>${L.design.team.map((x) => `<p class="why">${H.esc(x)}</p>`).join('')}</div>
        <div><h4>Procurement</h4><p>SAP codes found: ${H.fmt(L.procure.sapCodes)}${L.procure.groups.length ? ` (${H.esc(L.procure.groups.join(', '))})` : ''}</p>${L.procure.stock ? `<p>Stock codes: HL ${L.procure.stock.HL ?? 'n/a'}, DC ${L.procure.stock.DC ?? 'n/a'}</p>` : ''}${L.procure.price ? `<p>Main board: HL ${L.procure.price.HL ? H.rs(L.procure.price.HL) : 'n/a'}, DC ${L.procure.price.DC ? H.rs(L.procure.price.DC) : 'n/a'} a board</p>` : ''}${L.procure.nucleus ? `<p>Nucleus base: ${H.rs(L.procure.nucleus.min)} to ${H.rs(L.procure.nucleus.max)} a sq ft</p>` : ''}${L.procure.jit ? `<p>HomeLane holds it as ${H.esc(L.procure.jit)}</p>` : ''}</div>
      </div>
      <div class="bnote"><b>Waits for, before any call:</b> the modules that use it (${H.fmt(L.waits.modules.HomeLane)} HomeLane and ${H.fmt(L.waits.modules.DesignCafe)} DesignCafe live modules can), its ${H.esc(L.waits.pricing)}, and ${H.esc(L.waits.margins)}.</div>
      ${t ? `<h4>The category team (V1.1, Recommended)</h4><p>HomeLane: ${t.H ? `${H.esc(t.H.action)}, ${H.esc(t.H.why)}` : 'not offered'}; DesignCafe: ${t.C ? `${H.esc(t.C.action)}, ${H.esc(t.C.why)}` : 'not offered'}</p>${t.note ? `<p class="why">${H.esc(t.note)}</p>` : ''}` : ''}
      <h4>The ${H.fmt(n.physical.length)} physical boards in it</h4><div class="tw"><table><thead><tr><th>Board</th><th>HL homes</th><th>DC homes</th></tr></thead><tbody>${n.physical.map((p) => `<tr><td>${H.esc(p.name)}<div class="why">${p.keys.map((k) => H.esc(c.items.find((x) => x.key === k)?.type.name ?? k)).join(', ')}</div></td><td>${pct(p.use.HL)}</td><td>${pct(p.use.DC)}</td></tr>`).join('')}</tbody></table></div>`);
  }


  // ---------- loop 1.2: laminates, prelam and the other shades, in the team's groups
  const SFS = {}; let SF = null;
  const SOPEN = new Set();
  function groupedPage(c, cat, m, more = false) {
    SF = SFS[cat] ??= { group: null, fam: 'all', team: 'all', ours: 'all', q: '', shown: 0, notTeam: false };
    const N = c.nouns ?? { item: 'item', items: 'items', phys: 'item', physs: 'items', listed: 'rows', group: 'group' };
    if (!SF.group) return groupedGroups(c, cat, m);
    const hasTeam = c.groups.some((x) => x.teamItems);
    const oursKinds = ['all', ...new Set(['Keep for now', 'Discontinue', 'Merge', 'Not in Nucleus', 'Not decided here'].filter((k) => c.items.some((i) => i.ours.action === k)))];
    const g = c.groups.find((x) => x.key === SF.group), q = SF.q.trim().toLowerCase();
    const list = c.items.filter((i) => i.group === SF.group && (SF.fam === 'all' || i.families.includes(SF.fam)) && (!SF.notTeam || !i.team)
      && (SF.team === 'all' || (SF.team === 'disc' ? Object.values(i.team ?? {}).some((x) => x?.verdict === 'Discontinue') : Object.values(i.team ?? {}).some((x) => x?.verdict && x.verdict !== 'Discontinue')))
      && (SF.ours === 'all' || i.ours.action === SF.ours) && (!q || `${i.name} ${i.sub} ${Object.values(i.team ?? {}).map((x) => `${x?.code} ${x?.name}`).join(' ')} ${i.physical.map((k) => c.phys[k]?.code).join(' ')}`.toLowerCase().includes(q)))
      .sort((a, b) => ((b.use.HL?.homes ?? 0) + (b.use.DC?.homes ?? 0)) - ((a.use.HL?.homes ?? 0) + (a.use.DC?.homes ?? 0)));
    if (!more) SF.shown = 0;
    const page = list.slice(SF.shown, SF.shown + 200);
    const side = (x) => (x ? `${act(x.verdict === 'Discontinue' ? 'Discontinue' : x.verdict === 'Merge' ? 'Merge' : 'Retain')}${x.abc ? ` <span class="abc ${H.esc(x.abc)}">${H.esc(x.abc)}</span>` : ''}` : '<span class="muted small">not offered</span>');
    const row = (i) => `<tr class="vrow"><td><button type="button" class="exp" data-exp="${H.esc(i.key)}" aria-expanded="${SOPEN.has(i.key)}" aria-label="Show what is merged into ${H.esc(i.name)}">${SOPEN.has(i.key) ? '▾' : '▸'}</button> ${swatch(i.picture, i.colour)} <a href="#" class="vname" data-open="${H.esc(i.key)}"><b>${H.esc(i.name || '(no name)')}</b></a><div class="why">${H.esc(i.sub)}${i.team ? ` · ${['HL', 'DC'].filter((b) => i.team[b]).map((b) => `${b} ${i.team[b].code}${i.team[b].make ? ` (${i.team[b].make})` : ''}`).join(', ')}` : ''} · ${H.fmt(i.physical.length)} ${i.physical.length === 1 ? N.phys : N.physs}, ${H.fmt(i.rows)} ${i.rows === 1 ? 'row' : 'rows'}</div></td>
      <td>${pct(i.use.HL)}</td><td>${pct(i.use.DC)}</td><td class="small">${i.team ? `<div>HL ${side(i.team.HL)}</div><div>DC ${side(i.team.DC)}</div>` : '<span class="muted small">not in its list</span>'}</td>
      <td>${act(i.ours.action)}<div class="why">${H.esc(i.ours.rule ? `${i.ours.rule}: ` : '')}${H.esc(i.ours.why)}</div>${clash(i.ours, i.use)}</td><td>${esBtns(cat, i.key)}</td></tr>
      ${SOPEN.has(i.key) ? i.physical.map((k) => { const p = c.phys[k]; if (!p) return ''; return `<tr class="sub"><td><span class="indent"></span>${swatch(p.picture, p.colour)} ${H.esc(p.code)} <span class="muted">${H.esc(p.make || '')}</span> · ${H.esc(p.name)}<div class="why">${H.fmt(p.keys.length)} row${p.keys.length === 1 ? '' : 's'}: ${H.esc((p.finishTypes ?? p.listed ?? []).slice(0, 6).join(', '))}</div></td><td>${pct(p.use.HL)}</td><td>${pct(p.use.DC)}</td><td class="small">${p.families.map((f) => `<span class="tg tg-${f === 'HomeLane' ? 'h' : f === 'DesignCafe' ? 'd' : 'o'}">${H.esc(f === 'HomeLane' ? 'HL' : f === 'DesignCafe' ? 'DC' : f)}</span>`).join('')}</td><td class="small">${p.price ? `${H.rs(p.price.min)}${p.price.max !== p.price.min ? ` to ${H.rs(p.price.max)}` : ''} a sq ft` : '<span class="muted">no Nucleus price</span>'}</td><td>${esBtns(cat, `phys:${p.key}`)}</td></tr>`; }).join('') : ''}`;
    if (more) { $('#srows').insertAdjacentHTML('beforeend', page.map(row).join('')); }
    else {
      m.innerHTML = `<div class="crumb"><a href="#" id="sback">${H.esc(c.label)}</a> / ${H.esc(g.label)}</div><h2 class="pg">${H.esc(g.label)}</h2>
        <p class="lede">${H.fmt(g.items)} ${N.items}${hasTeam ? `: ${H.fmt(g.teamItems)} from the category team's list, ${H.fmt(g.notInTeam)} that are in Nucleus but not in their list` : ', none in the category team\'s list (it has no group for them)'}. Each opens to the ${N.physs} merged into it and the ${N.listed} each is listed under.</p>
        <div class="flt"><div class="seg" id="sfam">${[['all', 'Every brand'], ['HomeLane', 'HomeLane'], ['DesignCafe', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${SF.fam === k}">${l}</button>`).join('')}</div>
          <div class="chips" id="sours">${oursKinds.map((k) => `<button type="button" class="chip" data-k="${H.esc(k)}" aria-pressed="${SF.ours === k}">${k === 'all' ? 'Ours: all' : `Ours: ${H.esc(k)}`}</button>`).join('')}</div>
          ${hasTeam ? `<div class="chips" id="steam">${[['all', 'Team: all'], ['keep', 'Team keeps'], ['disc', 'Team discontinues']].map(([k, l]) => `<button type="button" class="chip" data-k="${k}" aria-pressed="${SF.team === k}">${l}</button>`).join('')}</div>
          <label class="chk"><input type="checkbox" id="snot" ${SF.notTeam ? 'checked' : ''}> Not in the team's list only</label>` : ''}
          <input type="search" id="sq" placeholder="Search a name or code" value="${H.esc(SF.q)}"><span class="small muted" id="scnt"></span></div>
        <div class="tw tall"><table class="tree"><thead><tr><th>${H.esc(N.item.charAt(0).toUpperCase() + N.item.slice(1))}, and what is merged into it</th><th>HomeLane homes</th><th>DesignCafe homes</th><th>Team (V1.1)</th><th>Recommended</th><th>End state</th></tr></thead><tbody id="srows">${page.map(row).join('') || '<tr><td colspan="6" class="muted">Nothing matches.</td></tr>'}</tbody></table></div><div id="smore"></div>
        <p class="sub" style="margin-top:8px">Homes: ${H.esc(c.useRule ?? '')}; ${H.fmt(c.homesTotal.HL)} HomeLane and ${H.fmt(c.homesTotal.DC)} DesignCafe homes. An item's homes are its brand side's ${N.phys}${c.nouns ? '' : ''}. Keep and Discard are the end state; nothing is decided by them today.</p>`;
      $('#sback').addEventListener('click', (e) => { e.preventDefault(); SF.group = null; groupedPage(c, cat, m); });
      $('#sfam').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { SF.fam = b.dataset.k; groupedPage(c, cat, m); } });
      $('#sours').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { SF.ours = b.dataset.k; groupedPage(c, cat, m); } });
      $('#steam')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { SF.team = b.dataset.k; groupedPage(c, cat, m); } });
      $('#snot')?.addEventListener('change', (e) => { SF.notTeam = e.target.checked; groupedPage(c, cat, m); });
      let t; $('#sq').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { SF.q = e.target.value; groupedPage(c, cat, m); const x = $('#sq'); x.focus(); x.setSelectionRange(SF.q.length, SF.q.length); }, 250); });
      $('#srows').onclick = async (e) => {
        const ex = e.target.closest('[data-exp]'); if (ex) { const k = ex.dataset.exp; SOPEN.has(k) ? SOPEN.delete(k) : SOPEN.add(k); groupedPage(c, cat, m); return; }
        const op = e.target.closest('[data-open]'); if (op) { e.preventDefault(); groupedDrawer(c, c.items.find((x) => x.key === op.dataset.open)); return; }
        const b = e.target.closest('.es button'); if (b) { const key = b.closest('[data-es]').dataset.es, cur = S.settings?.endState?.[cat]?.[key]?.value; try { await post('/api/settings', { cat, endState: { keys: [key], value: cur === b.dataset.v ? 'clear' : b.dataset.v } }); await refreshState(); groupedPage(c, cat, m); } catch (err) { $('#scnt').textContent = err.message; } }
      };
    }
    SF.shown += page.length;
    $('#scnt').textContent = `${H.fmt(list.length)} ${N.items}`;
    $('#smore').innerHTML = SF.shown < list.length ? `<p><button class="btn" id="smb" type="button">Show the next ${H.fmt(Math.min(200, list.length - SF.shown))} of ${H.fmt(list.length - SF.shown)}</button></p>` : '';
    $('#smb')?.addEventListener('click', () => groupedPage(c, cat, m, true));
    if (!more) m.insertAdjacentHTML('beforeend', sources(c));
  }
  function groupedGroups(c, cat, m) {
    const p = PLAN.find((x) => x.cat === cat), ES = S.settings?.endState?.[cat] ?? {}, N = c.nouns ?? { items: 'items', physs: 'items', listed: 'rows', group: 'group' };
    const live = c.rows.filter((r) => r.live), nPhys = new Set(live.map((r) => r.physical)).size;
    const oc = {}; for (const i of c.items) oc[i.ours.action] = (oc[i.ours.action] ?? 0) + 1;
    const teamIts = c.items.filter((i) => i.team), tk = (b) => teamIts.filter((i) => i.team[b] && i.team[b].verdict !== 'Discontinue').length, tn = (b) => teamIts.filter((i) => i.team[b]).length;
    const keep = Object.values(ES).filter((x) => x.value === 'keep').length, disc = Object.values(ES).filter((x) => x.value === 'discard').length;
    m.innerHTML = `<div class="crumb">Baseline / ${H.esc(c.label)}</div><h2 class="pg">${H.esc(c.label)}</h2>
      <p class="lede">${({ shades: 'Every live shade in Nucleus (laminates, prelam colours, acrylic, membrane, PU, floor to ceiling), in the <b>category team\'s groups</b>.', edgebands: 'Every live edge band in Nucleus, by <b>thickness and width</b> (the team\'s list has no edge band group), with the shades each is matched to.', handles: 'Every live handle in Nucleus, in the <b>category team\'s groups</b> (their makes).', hardware: 'Every live hardware part in Nucleus, in the <b>category team\'s hardware sub-groups</b>. Hardware kits per module, consumables and services are listed but not decided here: they follow the modules.', accessories: 'Every live accessory part in Nucleus, in the <b>category team\'s accessory sub-groups</b>. A part\'s homes come through the accessories customers choose that carry it.', glass: 'Every live glass and leg in Nucleus, by <b>kind</b> (the team\'s list has no glass or leg group). The same lacquered glass is listed under each wardrobe system; here it is one.' })[cat] ?? ''} Each ${H.esc(N.item ?? 'item')} opens to the ${H.esc(N.physs)} merged into it. Utilisation by the agreed rule, the team's call, the system's recommendation and the final call (Keep or Discard).</p>
      <div class="loopstrip"><b>Loop ${p.loop}</b>${p.passes.map((x) => `<span>${PASS[x]} ${chip(status(p, x))}</span>`).join('')}${forAI(cat)}<button type="button" class="btn" data-go2="loops">Review</button></div>
      <div class="states">
        <div><h4>Today</h4><div class="big">${H.fmt(live.length)}</div><p>live rows in Nucleus, which are <b>${H.fmt(nPhys)} ${H.esc(N.physs)}</b>: the same one is often listed more than once</p></div>
        <div><h4>The category team's recommended path</h4><div class="big">${tn('HL') || tn('DC') ? `${H.fmt(tk('HL'))} of ${H.fmt(tn('HL'))}` : 'n/a'}</div><p>${tn('HL') || tn('DC') ? `HomeLane items kept; DesignCafe ${H.fmt(tk('DC'))} of ${H.fmt(tn('DC'))} (V1.1, Recommended)` : `the team\'s list has no ${cat === 'glass' ? 'glass or leg' : 'edge band'} group`}</p></div>
        <div><h4>End state (Keep or Discard)</h4><div class="big small2">${H.fmt(keep)} keep · ${H.fmt(disc)} discard</div><p>your call, once the whole journey is done</p></div>
        <div class="ours"><h4>Our recommended path (draft)</h4><div class="big">${H.fmt(oc['Discontinue'] ?? 0)}</div><p>${H.esc(N.items)} to discontinue; ${H.fmt(oc['Keep for now'] ?? 0)} kept for now until the cut-off is set</p><p><button type="button" class="btn" id="srules">${F.rules ? 'Hide' : 'Show'} our rules</button></p></div>
      </div>
      ${F.rules ? `<div class="rules"><p class="small muted">${H.esc(c.frame.ours.version)}.</p><ol class="steps">${c.frame.ours.rules.map((r) => `<li><span class="ic na">${H.esc(r.id)}</span><span class="t">${H.esc(r.t)}</span><span class="s">${H.esc(r.say)}</span></li>`).join('')}</ol></div>` : ''}
      <div class="tw"><table class="tree"><thead><tr><th>${cat === 'edgebands' ? 'Thickness and width' : cat === 'glass' ? 'Kind' : ['hardware', 'accessories'].includes(cat) ? 'The team\'s sub-group' : 'The team\'s group'}</th><th class="n">Live rows / ${H.esc(N.physs)}</th><th class="n">${H.esc(N.items.charAt(0).toUpperCase() + N.items.slice(1))}</th><th class="n">Used by homes (HL / DC)</th><th>The team keeps (HL / DC)</th><th>Recommended</th></tr></thead><tbody>
      ${c.groups.map((x) => `<tr class="click" data-g="${x.key}"><td><b>${H.esc(x.label)}</b>${c.groups.some((g) => g.teamItems) ? `<div class="why">${H.fmt(x.teamItems)} in the team's list, ${H.fmt(x.notInTeam)} not</div>` : ''}</td><td class="n">${H.fmt(x.rows)} / ${H.fmt(x.physical)}</td><td class="n">${H.fmt(x.items)}</td><td class="n">${H.fmt(x.used.HL)} / ${H.fmt(x.used.DC)}</td><td class="small">${x.teamItems ? `${H.fmt(x.team.keptHL)} of ${H.fmt(x.team.HL)} / ${H.fmt(x.team.keptDC)} of ${H.fmt(x.team.DC)}` : '<span class="muted">not in their list</span>'}</td><td class="small">${Object.entries(x.ours).map(([k, v]) => `${act(k)} ${H.fmt(v)}`).join(' ')}</td></tr>`).join('')}</tbody></table></div>
      <p class="sub" style="margin-top:8px">Click a group for its ${H.esc(N.items)}. The system recommends discontinuing only what no home chose in 12 months${cat === 'edgebands' ? ' (or what follows a discontinued shade)' : ''}; the rest waits for the cut-off by share of homes, once every material is listed, and for modules, pricing and margins.</p>`;
    $('[data-go2]').addEventListener('click', () => H.go('loops'));
    $('#srules').addEventListener('click', () => { F.rules = !F.rules; groupedGroups(c, cat, m); });
    m.querySelectorAll('tr[data-g]').forEach((tr) => tr.addEventListener('click', () => { SF.group = tr.dataset.g; Object.assign(SF, { fam: 'all', team: 'all', ours: 'all', q: '', notTeam: false }); groupedPage(c, cat, m); window.scrollTo(0, 0); }));
    m.insertAdjacentHTML('beforeend', sources(c));
  }
  function groupedDrawer(c, i) {
    const N = c.nouns ?? { physs: 'items', listed: 'rows' };
    const u = (b) => (i.use[b] ? `${H.fmt(i.use[b].homes)} of ${H.fmt(c.homesTotal[b])} homes (${(100 * i.use[b].share).toFixed(1)}%), ${H.fmt(i.use[b].front ?? 0)} of them on fronts` : 'no homes');
    const ph = i.physical.map((k) => c.phys[k]).filter(Boolean);
    const prices = ph.map((p) => p.price).filter(Boolean);
    H.openDrawer(`${c.label} · ${c.groups.find((g) => g.key === i.group)?.label ?? ''}`, i.name || '(no name)', `
      <div class="pic">${swatch(i.picture, i.colour, true)}<div><p>${H.esc(i.text ?? '')}</p><p class="why">${H.esc(i.imageText ?? '')}</p></div></div>
      <p>${act(i.ours.action)} <span class="small">${H.esc(i.ours.rule ? `${i.ours.rule}: ` : '')}${H.esc(i.ours.why)}</span></p>${clash(i.ours, i.use)}
      <div class="lens3">
        <div><h4>Utilisation</h4><p><b>HomeLane:</b> ${u('HL')}</p><p><b>DesignCafe:</b> ${u('DC')}</p>${i.team ? `<p class="why">Team (6 months' consumption): ${['HL', 'DC'].filter((b) => i.team[b]).map((b) => `${b} ${i.team[b].q != null ? H.fmt(i.team[b].q) : 'n/a'}${i.team[b].abc ? `, ${H.esc(i.team[b].abc)}` : ''}`).join('; ')}</p>` : ''}</div>
        <div><h4>Design and brand ethos</h4><p>${H.esc(i.sub)}</p><p>Offered by: ${H.esc(i.families.join(', ') || 'no brand')}</p>${i.team ? `<p class="why">${H.esc(i.st ?? '')}${['HL', 'DC'].filter((b) => i.team[b]?.sub).map((b) => ` · ${b} ${i.team[b].sub}`).join('')}</p>` : ''}</div>
        <div><h4>Procurement</h4><p>Makes: ${H.esc([...new Set(ph.map((p) => p.make).filter(Boolean))].join(', ') || 'not stated')}</p><p>Maker codes: ${H.esc(ph.map((p) => p.code).join(', '))}</p>${prices.length ? (() => { const lo = Math.min(...prices.map((x) => x.min)), hi = Math.max(...prices.map((x) => x.max)); return `<p>Nucleus base: ${H.rs(lo)}${hi !== lo ? ` to ${H.rs(hi)}` : ''} a sq ft</p>`; })() : '<p class="why">no Nucleus price (DesignCafe finishes are not in the pricing dump)</p>'}${i.team ? `<p>${['HL', 'DC'].filter((b) => i.team[b]?.jit).map((b) => `${b} holds it as ${H.esc(i.team[b].jit)}`).join('; ')}</p>` : ''}</div>
      </div>
      ${i.teamAlso?.length ? `<p class="why">Also in the team's list as: ${H.esc(i.teamAlso.join('; '))}</p>` : ''}<div class="bnote"><b>Waits for, before any call:</b> the modules and fronts that use it, their cost and price (step 2), and margins.</div>
      <h4>${H.fmt(ph.length)} merged into it</h4><div class="tw"><table><thead><tr><th>${H.esc(N.phys ?? 'Item')}</th><th>${H.esc(N.listed)}</th><th>HL homes</th><th>DC homes</th></tr></thead><tbody>${ph.map((p) => `<tr><td>${swatch(p.picture, p.colour)} ${H.esc(p.code)} <span class="muted">${H.esc(p.make)}</span><div class="why">${H.esc(p.name)}</div><div class="why">${H.esc(p.imageText ?? '')}</div></td><td class="small">${H.esc((p.finishTypes ?? p.listed ?? []).slice(0, 8).join(', '))} (${H.fmt(p.keys.length)} rows)</td><td>${pct(p.use.HL)}</td><td>${pct(p.use.DC)}</td></tr>`).join('')}</tbody></table></div>`);
  }
  function loopsShades(m, c, cur, items, lst, smp) {
    $('#rv').innerHTML = `<h3 class="sec">Waiting for review: loop ${cur.p.loop}, ${PASS[cur.x]} (${H.esc(c.label)})</h3>
      ${cur.s.k === 'back' ? `<div class="bnote"><b>Sent back:</b> ${H.esc(cur.s.r.note)}</div>` : ''}
      <h4>Checked by code</h4><ol class="steps">${c.checks.map((x) => `<li><span class="ic ${x.ok === true ? 'ok' : x.ok === false ? 'no' : 'na'}">${x.ok === true ? '✓' : x.ok === false ? '!' : '·'}</span><span class="t">${H.esc(x.t)}</span><span class="s">${H.esc(x.say)}${lst((x.keys ?? []).slice(0, 80).map((k) => c.rows.find((r) => r.key === k)?.name ?? k))}</span></li>`).join('')}</ol>
      <h4>10 to check by eye</h4><div class="tw"><table><thead><tr><th>${H.esc((c.nouns?.item ?? 'item').replace(/^./, (x) => x.toUpperCase()))}</th><th>HL homes</th><th>DC homes</th><th>Team</th><th>Recommended</th></tr></thead><tbody>${smp.map((i) => `<tr class="click" data-k="${H.esc(i.key)}"><td><b>${H.esc(i.name)}</b><div class="why">${H.esc(c.groups.find((g) => g.key === i.group)?.label ?? '')} · ${H.esc(i.sub)}</div></td><td>${pct(i.use.HL)}</td><td>${pct(i.use.DC)}</td><td class="small">${i.team ? ['HL', 'DC'].filter((b) => i.team[b]).map((b) => `${b} ${H.esc(i.team[b].verdict ?? '')}`).join(', ') : 'not in its list'}</td><td>${act(i.ours.action)}</td></tr>`).join('')}</tbody></table></div>
      <div class="review"><label for="rnote">Note (needed to send it back)</label><textarea id="rnote" rows="3" placeholder="What to fix, or anything to remember"></textarea>
      <p><button type="button" class="btn" data-v="accepted">Accept this pass</button> <button type="button" class="btn ghost" data-v="sent back">Send it back</button> <span class="small" id="rmsg" role="status"></span></p></div>`;
    $('#rv').querySelectorAll('tr[data-k]').forEach((tr) => tr.addEventListener('click', () => groupedDrawer(c, c.items.find((x) => x.key === tr.dataset.k))));
    $('#rv .review').onclick = async (e) => { const b = e.target.closest('button[data-v]'); if (!b) return; try { await post('/api/loops', { loop: cur.p.loop, pass: cur.x, verdict: b.dataset.v, note: $('#rnote').value }); await refreshState(); loops(m); } catch (err) { $('#rmsg').textContent = err.message; } };
  }

  function typesTable(c) {
    const yes = (b) => (b ? '✓' : '');
    $('#bbody').innerHTML = `<div class="tw tall"><table><thead><tr><th>Board type</th><th class="n">Live boards</th><th class="n">Switched off</th><th>Cabinet</th><th>Shutter</th><th>Post-lam</th><th>Finishes allowed</th><th>Products</th><th class="n">Live modules (HL / DC)</th></tr></thead><tbody>
      ${c.types.filter((t) => t.live).sort((a, b) => b.skus.live - a.skus.live).map((t) => `<tr><td><b>${H.esc(t.display || t.name)}</b>${t.display && t.display !== t.name ? `<div class="why">${H.esc(t.name)}</div>` : ''}</td><td class="n">${H.fmt(t.skus.live)}</td><td class="n">${H.fmt(t.skus.off)}</td><td>${yes(t.cabinet)}</td><td>${yes(t.shutter)}</td><td>${yes(t.postLam)}</td><td class="small">${H.esc(t.finishes.join(', '))}</td><td class="small">${H.esc(t.products.join(', '))}</td><td class="n">${H.fmt(t.modules.HomeLane)} / ${H.fmt(t.modules.DesignCafe)}</td></tr>`).join('')}</tbody></table></div>
      <p class="sub" style="margin-top:8px">${H.fmt(c.types.filter((t) => !t.live).length)} board types switched off in Nucleus are on the Disabled tab.</p>`;
    $('#bcnt').textContent = `${H.fmt(c.types.filter((t) => t.live).length)} live board types`;
  }

  function bulkBar(cat, m) {
    const el = $('#bulk'); if (!el) return;
    const keys = [...SEL].filter((k) => k.startsWith(`${cat}:`));
    el.hidden = !keys.length;
    if (!keys.length) { el.innerHTML = ''; return; }
    el.innerHTML = `<b>${H.fmt(keys.length)} picked.</b> Unit price for cost from: <button type="button" class="btn" data-s="nucleus">Nucleus base price</button><button type="button" class="btn" data-s="purchase">Purchase price</button>
      <span class="manual"><input type="number" min="0" step="0.01" id="mval" placeholder="₹ a sq ft" aria-label="Rupees a sq ft"><button type="button" class="btn" data-s="manual">Set by hand</button></span><button type="button" class="btn" data-s="default">Back to the default</button><button type="button" class="btn ghost" data-clear>Clear the picks</button><span class="small" id="bmsg" role="status"></span>`;
    el.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-clear')) { SEL.clear(); category(cat, m); return; }
      try { await post('/api/settings', { cat, keys, source: b.dataset.s, ...(b.dataset.s === 'manual' ? { value: $('#mval').value } : {}) }); await refreshState(); category(cat, m); }
      catch (err) { $('#bmsg').textContent = err.message; }
    };
  }

  function itemDrawer(cat, i, m) {
    const c = I.categories[cat], u = used(i, cat), dl = (rows) => `<dl class="facts">${rows.filter(([, v]) => v != null && v !== '').map(([k, v]) => `<dt>${H.esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
    const t = c.types.find((x) => x.id === i.type.id);
    H.openDrawer(`${c.label} · ${i.live ? 'live' : 'switched off'}`, i.name, `
      <div class="pic">${i.picture ? swatch(i.picture, null, true) : ''}<div><p>${H.esc(i.text ?? '')}</p>${i.picture ? `<p class="why">Picture: ${H.esc(i.picture.closeness)}; ${H.esc(i.picture.source)}.</p>` : ''}</div></div>
      <h4>The board</h4>${dl([['Type', H.esc(i.type.name)], ['Colour', H.esc(i.colour)], ['Thickness', i.thickness != null ? `${i.thickness} mm` : ''], ['Finish', H.esc(i.finish)], ['Size', H.esc(i.size)], ['Maker code', H.esc(i.mfg)], ['Finish group', H.esc(i.group)], ['Grain', i.grain ? 'yes' : ''], ['Back panel', i.backPanel ? 'yes' : ''], ['Used for', [i.cabinet ? 'cabinet' : '', i.shutter ? 'shutter' : ''].filter(Boolean).join(', ')], ['Post-lam type', i.postLam ? 'yes' : ''], ['Cities switched on', H.fmt(i.cities)], ['Created', H.esc(i.created)], ['Last changed', H.esc(i.changed)], ['Nucleus ID', `${i.id} (45${i.id} on quote lines)`]])}${srcLine(c, 'sku')}
      <h4>Where it sits</h4>${dl([['Grade', `${H.esc(i.grade)}${i.gradeSure ? '' : ` <span class="muted">(to confirm: ${H.esc(i.gradeWhy ?? '')})</span>`}`], ['Band', i.band === '6 mm' ? 'thin (the 6 mm band)' : 'regular'], ['Team (V1.1)', i.team ? `${H.esc(i.team.name)}: HomeLane ${H.esc(i.team.H ?? 'not offered')}, DesignCafe ${H.esc(i.team.C ?? 'not offered')}` : 'outside the team\'s 13'], ['Recommended', i.ours ? `${act(i.ours.action)} ${H.esc(i.ours.target ?? '')}: ${H.esc(i.ours.rule)}, ${H.esc(i.ours.why)}` : ''], ['Same physical board as', (i.same ?? []).map((k) => H.esc(c.items.find((x) => x.key === k)?.name ?? k)).join('<br>')]])}
      <h4>Brands</h4><p>${i.tags.length ? i.tags.map((x) => `<span class="tg tg-${(BRAND[x] ?? x) === 'DesignCafe' || x === 'QP' ? 'd' : ['DOOWUP', 'DEALER'].includes(x) ? 'o' : 'h'}">${H.esc(BRAND[x] ?? x)}</span>`).join(' ') : '<span class="muted">none in Nucleus</span>'}</p>${srcLine(c, 'brand')}
      <h4>Price</h4>${dl([['Nucleus base price', i.nucleus ? `${H.rs(i.nucleus.v)} a sq ft in ${H.esc(i.nucleus.version)}${i.nucleus.proc ? `, plus ${H.rs(i.nucleus.proc)} processing` : ''}${i.nucleus.first != null && i.nucleus.firstVersion !== i.nucleus.version ? `; ${H.rs(i.nucleus.first)} when first priced (${H.esc(i.nucleus.firstVersion)})` : ''}` : 'not in the pricing dump'], ['Purchase price', i.purchase ? `${H.rs(i.purchase.perBoard)} a board, ${H.rs(i.purchase.perSqft)} a sq ft (${i.purchase.sqft} sq ft); ${H.esc(i.purchase.how)}` : 'none in the workbook'], ['Unit price used', u.v == null ? 'none' : `<b>${H.rs(u.v)}</b> a sq ft, ${H.esc(SRCNAME[u.src])}${u.fell ? ' (the chosen price is missing, so this one)' : ''}${u.own ? ', set for this board' : ', the category default'}`]])}
      <p class="drbtns">This board's unit price from: <button type="button" class="btn" data-s="nucleus">Nucleus</button><button type="button" class="btn" data-s="purchase">Purchase</button><input type="number" min="0" step="0.01" id="dval" placeholder="₹ a sq ft" aria-label="Rupees a sq ft"><button type="button" class="btn" data-s="manual">By hand</button><button type="button" class="btn ghost" data-s="default">Default</button> <span class="small" id="dmsg" role="status"></span></p>${srcLine(c, 'nucleus')}${srcLine(c, 'purchase')}
      <h4>SAP</h4>${dl([['SAP description', H.esc(i.sap.desc ?? '')], ['SAP code', i.sap.codes.map((x) => `${H.esc(x.code)}${x.sub ? ` <span class="muted">(${H.esc(x.cat)}, ${H.esc(x.sub)})</span>` : ''}${x.c90 != null ? `, ${H.fmt(x.c90)} used in 90 days` : ''}`).join('<br>')], ['Candidate codes', i.sap.candidates.map((x) => `${H.esc(x.code)} ${H.esc(x.descr)}${x.c6m != null ? `, ${H.fmt(x.c6m)} in 6 months` : ''}`).join('<br>')], ['How matched', H.esc(i.sap.how)], ['Purchasing group', H.esc(i.sap.pg ?? '')], ['MRP type', H.esc(i.sap.mrp ?? '')], ['Material type', H.esc(i.sap.mtype ?? '')], ['Material group', H.esc(i.sap.mgroup ?? '')], ['HSN', H.esc(i.sap.hsn ?? '')]])}${srcLine(c, 'sap')}
      ${i.wb ? `<h4>Finishes workbook</h4>${dl([['Variant', H.esc(`${i.wb.variant} (${i.wb.sub})`)], ['Consumed, 6 months', H.fmt(i.wb.c6m)], ['How the workbook grouped it', H.esc(i.wb.grouped)]])}${srcLine(c, 'consumption')}` : ''}
      ${t ? `<h4>Its board type</h4>${dl([['Finishes allowed', H.esc(t.finishes.join(', '))], ['Products', H.esc(t.products.join(', '))], ['Live modules that can use it', `${H.fmt(t.modules.HomeLane)} HomeLane, ${H.fmt(t.modules.DesignCafe)} DesignCafe`]])}${srcLine(c, 'modules')}` : ''}`);
    $('#dwBody .drbtns').onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      try { await post('/api/settings', { cat, keys: [i.key], source: b.dataset.s, ...(b.dataset.s === 'manual' ? { value: $('#dval').value } : {}) }); await refreshState(); itemDrawer(cat, i, m); category(cat, m); }
      catch (err) { $('#dmsg').textContent = err.message; }
    };
  }

  // ---------- Loops and review
  function loops(m) {
    const waiting = PLAN.flatMap((p) => p.passes.map((x) => ({ p, x, s: status(p, x) }))).filter((r) => r.s.k === 'wait' || r.s.k === 'back');
    const cur = waiting.find((r) => `${r.p.loop}:${r.x}` === RV) ?? waiting[0];
    m.innerHTML = `<div class="crumb">Baseline / Loops</div><h2 class="pg">Loops and review</h2>
      <p class="lede">Every slice is built, <b>checked by code</b>, then reviewed here. Only an accepted pass opens the next one. Each review is logged with its note.</p>
      <div class="tw"><table><thead><tr><th>Loop</th><th>Slice</th>${['list', 'describe', 'picture', 'match', 'build'].map((x) => `<th>${PASS[x]}</th>`).join('')}</tr></thead><tbody>
      ${PLAN.map((p) => `<tr><td class="n">${p.loop}</td><td>${H.esc(p.label)}</td>${['list', 'describe', 'picture', 'match', 'build'].map((x) => `<td>${p.passes.includes(x) ? chip(status(p, x)) : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div id="rv"></div>
      <h3 class="sec">Review history</h3>${(S.loops?.reviews ?? []).length ? `<ul class="plain small">${[...S.loops.reviews].reverse().map((r) => `<li><b>Loop ${H.esc(r.loop)}, ${H.esc(PASS[r.pass] ?? r.pass)}:</b> ${H.esc(r.verdict)}, ${H.esc(r.at.slice(0, 16).replace('T', ' '))}${r.note ? `: ${H.esc(r.note)}` : ''}</li>`).join('')}</ul>` : '<p class="sub">No reviews yet.</p>'}`;
    if (!cur) { $('#rv').innerHTML = '<p class="sub">Nothing is waiting for review.</p>'; return; }
    if (waiting.length > 1) { $('#rv').insertAdjacentHTML('beforebegin', `<div class="flt"><span class="small muted">Waiting for review:</span><div class="seg" id="rvpick">${waiting.map((r) => `<button type="button" data-k="${r.p.loop}:${r.x}" aria-pressed="${r === cur}">Loop ${r.p.loop}, ${PASS[r.x]}: ${H.esc(r.p.label)}</button>`).join('')}</div></div>`); $('#rvpick').onclick = (e) => { const b = e.target.closest('button'); if (b) { RV = b.dataset.k; loops(m); } }; }
    if (['modules', 'pricing', 'calls'].includes(cur.p.cat)) return loopsModules(m, cur);
    const c = I.categories[cur.p.cat], byKey = new Map(c.items.map((i) => [i.key, i]));
    const items = (keys) => keys?.length ? `<details><summary>${H.fmt(keys.length)} to look at</summary><ul class="plain small">${keys.slice(0, 60).map((k) => `<li>${H.esc(byKey.get(k)?.name ?? k)}</li>`).join('')}${keys.length > 60 ? `<li>and ${H.fmt(keys.length - 60)} more</li>` : ''}</ul></details>` : '';
    const lst = (l) => l?.length ? `<details><summary>${H.fmt(l.length)} to look at</summary><ul class="plain small">${l.slice(0, 80).map((x) => `<li>${H.esc(x)}</li>`).join('')}</ul></details>` : '';
    const smp = c.sample.map((k) => byKey.get(k)).filter(Boolean);
    if (['shades', 'edgebands', 'handles', 'hardware', 'accessories', 'glass'].includes(cur.p.cat)) return loopsShades(m, c, cur, items, lst, smp);
    $('#rv').innerHTML = `<h3 class="sec">Waiting for review: loop ${cur.p.loop}, ${PASS[cur.x]} (${H.esc(c.label)})</h3>
      ${cur.s.k === 'back' ? `<div class="bnote"><b>Sent back:</b> ${H.esc(cur.s.r.note)}</div>` : ''}
      <h4>Checked by code</h4><ol class="steps">${c.checks.map((x) => `<li><span class="ic ${x.ok === true ? 'ok' : x.ok === false ? 'no' : 'na'}">${x.ok === true ? '✓' : x.ok === false ? '!' : '·'}</span><span class="t">${H.esc(x.t)}</span><span class="s">${H.esc(x.say)}${items(x.keys)}${lst(x.list)}</span></li>`).join('')}</ol>
      <h4>10 boards to check by eye, with their sources</h4>
      <div class="tw"><table><thead><tr><th>Board</th><th>Brands</th><th class="n">Nucleus base</th><th>SAP code and how</th><th class="n">Purchase</th></tr></thead><tbody>${smp.map((i) => `<tr class="click" data-k="${i.key}"><td><b>${H.esc(i.name)}</b><div class="why">Nucleus ID ${i.id}</div></td><td>${tags(i)}</td><td class="n">${i.nucleus ? H.rs(i.nucleus.v) : '<span class="muted small">not in source</span>'}</td><td class="small">${i.sap.codes.map((x) => H.esc(x.code)).join(', ') || '<span class="muted">none</span>'}<div class="why">${H.esc(i.sap.how)}</div></td><td class="n">${i.purchase ? H.rs(i.purchase.perSqft) : '<span class="muted small">none</span>'}</td></tr>`).join('')}</tbody></table></div>
      <div class="review"><label for="rnote">Note (needed to send it back)</label><textarea id="rnote" rows="3" placeholder="What to fix, or anything to remember"></textarea>
      <p><button type="button" class="btn" data-v="accepted">Accept this pass</button> <button type="button" class="btn ghost" data-v="sent back">Send it back</button> <span class="small" id="rmsg" role="status"></span></p></div>`;
    $('#rv').querySelectorAll('tr[data-k]').forEach((tr) => tr.addEventListener('click', () => itemDrawer(cur.p.cat, byKey.get(tr.dataset.k), m)));
    $('#rv .review').onclick = async (e) => {
      const b = e.target.closest('button[data-v]'); if (!b) return;
      try { await post('/api/loops', { loop: cur.p.loop, pass: cur.x, verdict: b.dataset.v, note: $('#rnote').value }); await refreshState(); loops(m); }
      catch (err) { $('#rmsg').textContent = err.message; }
    };
  }

  // a module set's review: its checks by code, the page to look at, and the same review buttons
  async function loopsModules(m, cur) {
    $('#rv').innerHTML = '<p class="sub">Loading…</p>';
    const url = { pricing: '/api/pricing', calls: '/api/calls' }[cur.p.cat] ?? `/api/modules?set=${cur.p.set}`;
    const r = await fetch(url).then((x) => (x.ok ? x.json() : null)).catch(() => null);
    if (!r) { $('#rv').innerHTML = `<p class="sub">Not built yet: ${{ pricing: 'npm run pricing', calls: 'npm run calls' }[cur.p.cat] ?? `npm run modules -- ${H.esc(cur.p.set)}`}</p>`; return; }
    if (cur.p.cat === 'pricing') r.scope = 'pricing and margins';
    if (cur.p.cat === 'calls') r.scope = 'module calls';
    const lst = (l) => l?.length ? `<details><summary>${H.fmt(l.length)} to look at</summary><ul class="plain small">${l.slice(0, 80).map((x) => `<li>${H.esc(x)}</li>`).join('')}</ul></details>` : '';
    $('#rv').innerHTML = `<h3 class="sec">Waiting for review: loop ${cur.p.loop}, ${PASS[cur.x]} (${H.esc(r.scope)})</h3>
      ${cur.s.k === 'back' ? `<div class="bnote"><b>Sent back:</b> ${H.esc(cur.s.r.note)}</div>` : ''}
      <h4>Checked by code</h4><ol class="steps">${(r.checks ?? []).map((x) => `<li><span class="ic ${x.ok === true ? 'ok' : x.ok === false ? 'no' : 'na'}">${x.ok === true ? '✓' : x.ok === false ? '!' : '·'}</span><span class="t">${H.esc(x.t)}</span><span class="s">${H.esc(x.say)}${lst(x.list)}</span></li>`).join('')}</ol>
      <h4>To look at by eye</h4><p class="sub">${cur.p.cat === 'calls' ? 'Each call with its reason, the configurations each box keeps, and what is merged into them.' : `The boxes and their modules, a few module bills line by line, the materials list and the ${H.fmt((r.principles?.principles ?? r.principles)?.length ?? 0)} draft principles.`} <button type="button" class="btn ghost" id="rvgo">Open ${H.esc(r.scope)}</button> <button type="button" class="btn ghost" id="rvpr">Open the principles</button></p>
      <div class="review"><label for="rnote">Note (needed to send it back)</label><textarea id="rnote" rows="3" placeholder="What to fix, or anything to remember"></textarea>
      <p><button type="button" class="btn" data-v="accepted">Accept this pass</button> <button type="button" class="btn ghost" data-v="sent back">Send it back</button> <span class="small" id="rmsg" role="status"></span></p></div>`;
    $('#rvgo').onclick = () => H.go(cur.p.page);
    $('#rvpr').onclick = () => H.go(cur.p.cat === 'pricing' ? 'mod-pricing' : cur.p.cat === 'calls' ? 'mod-calls' : 'mod-principles');
    $('#rv .review').onclick = async (e) => {
      const b = e.target.closest('button[data-v]'); if (!b) return;
      try { await post('/api/loops', { loop: cur.p.loop, pass: cur.x, verdict: b.dataset.v, note: $('#rnote').value }); await refreshState(); loops(m); }
      catch (err) { $('#rmsg').textContent = err.message; }
    };
  }

  // ---------- Disabled: switched off in Nucleus, for the record only
  function disabled(m) {
    const cats = Object.entries(I.categories);
    m.innerHTML = `<div class="crumb">Baseline / Disabled</div><h2 class="pg">Disabled</h2><p class="lede">Everything switched off in Nucleus, with the date it was last changed (the dump keeps no separate date for switching off). Kept for the record: <b>nothing here needs a decision</b>.</p>
      ${cats.map(([k, c]) => { const off = (c.rows ?? c.items).filter((i) => !i.live).sort((a, b) => b.changed.localeCompare(a.changed)); const toff = c.types?.filter((t) => !t.live) ?? [];
        return `<h3 class="sec">${H.esc(c.label)}: ${H.fmt(off.length)}</h3><div class="tw tall"><table><thead><tr><th>Item</th><th>Why it is off</th><th>Brands</th><th>Last changed</th></tr></thead><tbody>${off.map((i) => `<tr><td>${H.esc(i.name)}<div class="why">Nucleus ID ${i.id}</div></td><td class="small">${H.esc(i.why)}</td><td>${i.tags ? tags(i) : ''}</td><td class="small">${H.esc(i.changed)}</td></tr>`).join('')}</tbody></table></div>
        ${toff.length ? `<p class="sub" style="margin-top:6px">Types switched off: ${toff.map((t) => `${H.esc(t.name)} (${H.esc(t.changed)})`).join(', ')}</p>` : ''}`; }).join('')}`;
  }

  const sources = (c) => `<div class="srcs"><b>Sources</b><ul>${Object.values(c.sources).map((v) => `<li>${H.esc(v)}</li>`).join('')}${Object.values(I.sources).map((v) => `<li>${H.esc(v)}</li>`).join('')}</ul>Built ${H.esc(I.made.slice(0, 16).replace('T', ' '))}. Every keep or discontinue is a proposal: the catalogue leaders make the final call.</div>`;

  window.Baseline = {
    // the full record of an input, from the recommendation pages
    async openItem(cat, key, helpers) { H = H ?? helpers; await load(); const c = I.categories[cat], i = c?.items.find((x) => x.key === key); if (!i) return; if (cat === 'boards') itemDrawer(cat, i, document.createElement('div')); else groupedDrawer(c, i); },
    owns: (id) => id.startsWith('in-') || id === 'loops' || id === 'disabled',
    nav: () => [['in-boards', 'Boards'], ['in-shades', 'Laminates and prelam'], ['in-edgebands', 'Edge bands'], ['in-handles', 'Handles'], ['in-hardware', 'Hardware'], ['in-accessories', 'Accessories'], ['in-glass', 'Glass and legs'], ['loops', 'Loops and review']],
    render(id, m, helpers) {
      H = helpers; m.innerHTML = '<p class="sub">Loading…</p>';
      load().then(() => { if (id === 'loops') loops(m); else if (id === 'disabled') disabled(m); else category(id.slice(3), m); window.scrollTo(0, 0); })
        .catch((e) => { m.innerHTML = `<p class="sub">${H.esc(e.message)}</p>`; });
    },
  };
})();
