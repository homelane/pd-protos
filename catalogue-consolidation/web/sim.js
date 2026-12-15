// Project Atom: try other lines (PD, 28 Nov 2026: "build it into the recommendation and the page"; a simulation page with
// sliders for the two lines and the guards, so the catalogue leaders can try cuts themselves). Every move of a slider runs
// src/simulate.mjs on this Mac (GET /api/simulate, on the cube in .data/cube) and shows what that cut would close, set by
// set and category by category, each closed cabinet's alternate, and the difference from the recommendation's own lines.
// Nothing here changes the recommendation or is kept: leaving the page and coming back keeps the sliders until a reload.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => Math.round(n ?? 0).toLocaleString('en-IN');
  const money = (n) => (n == null ? '' : Math.abs(n) >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : Math.abs(n) >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : `₹${Math.round(n).toLocaleString('en-IN')}`);
  const qty = (n) => (n == null ? '' : n >= 1e5 ? `${(n / 1e5).toFixed(1)} L` : n >= 100 ? num(n) : (Math.round(n * 10) / 10).toLocaleString('en-IN'));
  const pc = (x) => (x == null || !Number.isFinite(x) ? '' : x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.001 ? `${(x * 100).toFixed(1)}%` : x > 0 ? `${(x * 100).toFixed(2)}%` : '0%');
  const BN = { HL: 'HomeLane', DC: 'DesignCafe' }, SETN = { kitchen: 'Kitchen', wardrobes: 'Wardrobes, lofts, storage', other: 'The rest' };
  const CATS = [['boards', 'Boards'], ['prelam', 'Prelam boards'], ['laminates', 'Laminates'], ['fronts', 'Acrylic, PU and other fronts'], ['edgebands', 'Edge bands'], ['hardware', 'Hardware and accessories'], ['handles', 'Handles'], ['glass', 'Glass and legs']];
  const CATN = Object.fromEntries(CATS);
  const tg = (b) => `<span class="tg tg-${b === 'HL' ? 'h' : 'd'}">${ESC(b)}</span>`;
  // the sliders, in the page's own words; values in percent
  const DEF = { ml: 99, mb: 1, xl: 99, xb: 1, ql: 0, pal: ['laminates', 'handles'], cab: true, new: '2026-05-28', disc: false };
  const F = { ...DEF, pal: [...DEF.pal], tab: 'cabinets', br: 'all', more: 100 };
  let R = null, SEQ = 0, H = null;

  const query = () => new URLSearchParams({ ml: F.ml, mb: F.mb, xl: F.xl, xb: F.xb, ql: F.ql, pal: F.pal.join(','), cab: F.cab ? '1' : '0', new: F.new, disc: F.disc ? '1' : '0' }).toString();
  const atDefaults = () => ['ml', 'mb', 'xl', 'xb', 'ql', 'cab', 'new', 'disc'].every((k) => F[k] === DEF[k]) && F.pal.slice().sort().join() === DEF.pal.slice().sort().join();

  async function run(m) {
    const seq = ++SEQ, st = $('#simst'); if (st) st.textContent = 'Working it out…';
    const r = await fetch(`/api/simulate?${query()}`), j = await r.json();
    if (seq !== SEQ) return; // a later move of a slider has already asked again
    if (!r.ok) { if (st) st.textContent = j.error ?? 'could not run'; return; }
    R = j; results(m);
  }

  // what moved against the recommendation: a small +n or -n
  const delta = (v, b, f = num, more = 'more') => { if (b == null || v === b) return '<span class="muted small">as recommended</span>'; const d = v - b; return `<span class="small ${d > 0 ? 'down' : 'up'}">${d > 0 ? '+' : '−'}${f(Math.abs(d))}</span> <span class="muted small">against ${f(b)}</span>`; };

  function slider(id, label, min, max, step, v, fmt, help) {
    return `<div class="sl"><label for="${id}"><span>${ESC(label)}</span><b id="${id}v">${fmt(v)}</b></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"><div class="small muted">${help}</div></div>`;
  }
  function controls() {
    const p1 = (v) => `${v}%`, ql = (v) => (Number(v) ? `${v}%` : 'off');
    return `<div class="simc">
      <fieldset><legend>Cabinets</legend>
        ${slider('sml', 'Cost line', 80, 100, 0.5, F.ml, p1, 'Per brand and set, keep the cabinets that together carry this share of the material cost on R2P quotes, most costly first.')}
        ${slider('smb', 'Breadth guard', 0, 5, 0.1, F.mb, p1, 'And keep any cabinet past the line that at least this share of the set\'s homes chose.')}
        <label class="small"><input type="checkbox" id="scab" ${F.cab ? 'checked' : ''}> Rank cabinets only: fillers, end panels and shelves follow their cabinets</label></fieldset>
      <fieldset><legend>Materials</legend>
        ${slider('sxl', 'Cost line', 80, 100, 0.5, F.xl, p1, 'Per brand and category, keep the materials that together carry this share of the cost.')}
        ${slider('sxb', 'Breadth guard', 0, 5, 0.1, F.xb, p1, 'And keep any material past the line that at least this share of the brand\'s homes chose.')}
        ${slider('sql', 'Quantity line', 0, 100, 1, F.ql, ql, 'And keep any material inside this share of its category\'s quantity (sq ft, metres, pieces), most used first: cheap parts used in numbers. Off at 0, as the recommendation has it.')}
        <label class="small" for="snew">Too new to judge: launched after <input type="date" id="snew" value="${ESC(F.new)}" min="2024-01-01" max="2026-11-28"></label></fieldset>
      <fieldset><legend>The palette decides</legend><p class="small muted" style="margin:0 0 6px">Categories past the line that go to the palette instead of being cut.</p>
        <div class="pal">${CATS.map(([k, l]) => `<label class="small"><input type="checkbox" data-pal="${k}" ${F.pal.includes(k) ? 'checked' : ''}> ${ESC(l)}</label>`).join('')}</div>
        <label class="small" style="display:block;margin-top:10px"><input type="checkbox" id="sdisc" ${F.disc ? 'checked' : ''}> Put items already discontinued back in the lists (as the first runs had them)</label></fieldset>
      </div>
      <div class="flt"><button type="button" class="btn ghost" id="sreset" ${atDefaults() ? 'disabled' : ''}>Back to the recommendation's lines</button><span class="small" id="simst" role="status" aria-live="polite"></span></div>`;
  }

  function results(m) {
    const box = $('#simres'); if (!box || !R) return;
    const T = R.totals, B = R.base, mats = (t, b) => t.materials[b];
    const st = $('#simst'); if (st) st.textContent = `${atDefaults() ? 'The recommendation\'s lines.' : 'Your lines, against the recommendation\'s.'} Worked out in ${num(R.ms)} ms on ${num(R.cube.homes)} homes.`;
    const rs = $('#sreset'); if (rs) rs.disabled = atDefaults();
    const rec = R.alreadyDiscontinued.record;
    const stat = Object.entries(R.modules.stat);
    const brOk = (b) => F.br === 'all' || F.br === b;
    // the lists, by tab
    const lists = {
      cabinets: { t: 'Cabinets closed', n: R.modules.cut.n, rows: R.modules.cut.rows, head: ['Cabinet', 'Set', 'Homes', 'Material cost', 'Its alternate'],
        row: (x) => `<td>${tg(x.br)} <b>${ESC(x.code)}</b><div class="why">${ESC(x.name ?? '')}</div></td><td class="small">${ESC(SETN[x.set] ?? x.set)}</td><td class="n">${num(x.homes)} <span class="muted small">${pc(x.share)}</span></td><td class="n">${money(x.cost)}</td><td class="small">${x.alt ? `<b>${ESC(x.alt.code)}</b> <span class="muted">${ESC(x.alt.how)}, ${num(x.alt.homes)} homes</span>` : '<span class="muted">none found</span>'}</td>` },
      materials: { t: 'Materials closed', n: R.materialCut.n, rows: R.materialCut.rows, head: ['Material', 'Category', 'Homes', 'Quantity', 'Cost', 'A kept one like it'],
        row: (x) => `<td>${tg(x.br)} <b>${ESC(x.name)}</b>${x.notInBaseline ? '<div class="why">not in the baseline</div>' : ''}</td><td class="small">${ESC(CATN[x.cat] ?? x.cat)}</td><td class="n">${num(x.homes)} <span class="muted small">${pc(x.share)}</span></td><td class="n">${x.q != null ? `${qty(x.q)} <span class="muted small">${ESC(x.u)}</span>` : ''}</td><td class="n">${money(x.cost)}</td><td class="small">${x.alt ? `${ESC(x.alt.name)} <span class="muted">${num(x.alt.homes)} homes${x.alt.close ? '' : ', not a close match'}</span>` : '<span class="muted">none found</span>'}</td>` },
      palette: { t: 'To the palette', n: R.palette.n, rows: R.palette.rows, head: ['Item', 'Category', 'Homes', 'Quantity', 'Cost'],
        row: (x) => `<td>${tg(x.br)} <b>${ESC(x.name)}</b></td><td class="small">${ESC(CATN[x.cat] ?? x.cat)}</td><td class="n">${num(x.homes)} <span class="muted small">${pc(x.share)}</span></td><td class="n">${x.q != null ? `${qty(x.q)} <span class="muted small">${ESC(x.u)}</span>` : ''}</td><td class="n">${money(x.cost)}</td>` },
      freed: { t: 'Go with the cabinets', n: R.freed.n, rows: R.freed.rows, head: ['Input', 'Category', 'Homes', 'Cost'],
        row: (x) => `<td>${tg(x.br)} <b>${ESC(x.name)}</b></td><td class="small">${ESC(CATN[x.cat] ?? x.cat)}</td><td class="n">${num(x.homes)}</td><td class="n">${money(x.cost)}</td>` },
      gone: { t: 'Already discontinued', n: R.alreadyDiscontinued.modules.n + R.alreadyDiscontinued.materials.n, rows: [...R.alreadyDiscontinued.modules.rows.map((x) => ({ ...x, mod: true })), ...R.alreadyDiscontinued.materials.rows], head: ['Item', 'Kind', 'Homes', 'Cost'],
        row: (x) => `<td>${tg(x.br)} <b>${ESC(x.mod ? x.code : x.name)}</b>${x.mod ? `<div class="why">${ESC(x.name ?? '')}</div>` : ''}</td><td class="small">${x.mod ? `${x.cabinet ? 'cabinet' : 'module'}, ${ESC(SETN[x.set] ?? x.set)}` : ESC(CATN[x.cat] ?? x.cat)}</td><td class="n">${num(x.homes)}</td><td class="n">${money(x.cost)}</td>` },
    };
    const L = lists[F.tab], rows = L.rows.filter((x) => brOk(x.br)), shown = rows.slice(0, F.more);
    const matRows = (b) => CATS.filter(([c]) => R.material[b]?.[c]?.used).map(([c, l]) => { const x = R.material[b][c]; return `<tr><td>${ESC(l)}</td><td class="n">${num(x.used)}</td><td class="n">${num(x.line)}</td><td class="n">${x.quantity ? num(x.quantity) : '<span class="muted">0</span>'}</td><td class="n">${num(x.breadth)}</td><td class="n">${num(x.build + x.edge + x.isNew)}</td><td class="n">${x.palette ? num(x.palette) : '<span class="muted">0</span>'}</td><td class="n"><b>${num(x.cut)}</b></td><td class="n">${money(x.cutCost)}</td><td class="n">${num(x.used - x.cut)}</td></tr>`; }).join('');
    box.innerHTML = `
      <div class="states">
        <div class="ours"><h4>Cabinets closed</h4><div class="big">${num(T.cabinets)}</div><p>${money(T.cabinetCost)} of cost a year; ${delta(T.cabinets, B.cabinets)}</p><p class="small muted">of ${num(T.ranked)} ranked; ${num(T.keptByBreadth)} more past the line kept by breadth</p></div>
        <div><h4>Homes with a closed cabinet</h4><div class="big">${pc(T.homesTouched.HL / R.homes.HL)} · ${pc(T.homesTouched.DC / R.homes.DC)}</div><p>HomeLane ${num(T.homesTouched.HL)} of ${num(R.homes.HL)}; DesignCafe ${num(T.homesTouched.DC)} of ${num(R.homes.DC)}</p><p class="small">${delta(T.homesTouched.HL + T.homesTouched.DC, B.homesTouched.HL + B.homesTouched.DC)}</p></div>
        <div><h4>Their alternates</h4><div class="big small2">${num(T.alternates.sameBox)} same box · ${num(T.alternates.preset)} configuration · ${num(T.alternates.sameKind)} same kind</div><p>${num(T.alternates.none)} closed cabinets have no kept alternate used by more homes</p></div>
        <div class="ours"><h4>Materials closed</h4><div class="big">${num(mats(T, 'HL').cut + mats(T, 'DC').cut)}</div><p>HomeLane ${num(mats(T, 'HL').cut)} (${money(mats(T, 'HL').cost)}), DesignCafe ${num(mats(T, 'DC').cut)} (${money(mats(T, 'DC').cost)})</p><p class="small">${delta(mats(T, 'HL').cut + mats(T, 'DC').cut, mats(B, 'HL').cut + mats(B, 'DC').cut)}; ${num(T.freed)} more go with the cabinets</p></div>
        <div><h4>To the palette</h4><div class="big">${num(mats(T, 'HL').palette + mats(T, 'DC').palette)}</div><p>HomeLane ${num(mats(T, 'HL').palette)}, DesignCafe ${num(mats(T, 'DC').palette)}: ${F.pal.length ? ESC(F.pal.map((c) => CATN[c].toLowerCase()).join(', ')) : 'no category'} past the line</p><p class="small">${delta(mats(T, 'HL').palette + mats(T, 'DC').palette, mats(B, 'HL').palette + mats(B, 'DC').palette)}</p></div>
        <div><h4>Already discontinued, kept apart</h4><div class="big small2">HomeLane ${num(rec.HL.modules)} modules, ${num(rec.HL.materials)} materials · DesignCafe ${num(rec.DC.modules)}, ${num(rec.DC.materials)}</div><p>switched off in Nucleus already, though homes used them in the year: ${money(rec.HL.moduleCost + rec.DC.moduleCost + rec.HL.materialCost + rec.DC.materialCost)} of cost${R.settings.withDiscontinued ? '; in the lists on this run' : '; nothing to decide'}</p></div>
      </div>
      <h3 class="sec">Cabinets, set by set</h3>
      <div class="tw"><table><thead><tr><th>Set</th><th class="n">On quotes</th><th class="n">Ranked</th><th class="n">Past the line</th><th class="n">Kept by breadth</th><th class="n">Closed</th><th class="n">Their cost</th><th class="n">Homes touched</th><th class="n">Already discontinued</th></tr></thead><tbody>
        ${stat.map(([k, x]) => { const [b, s] = k.split(' '); return `<tr><td>${tg(b)} ${ESC(SETN[s] ?? s)}</td><td class="n">${num(x.onQuotes)}</td><td class="n">${num(x.ranked)}${x.panels ? ` <span class="muted small">+${num(x.panels)} that follow</span>` : ''}</td><td class="n">${num(x.below)}</td><td class="n">${num(x.keptByBreadth)}</td><td class="n"><b>${num(x.cut)}</b></td><td class="n">${money(x.cutCost)}</td><td class="n">${num(x.homesTouched ?? 0)} <span class="muted small">of ${num(x.homes)}, ${pc((x.homesTouched ?? 0) / x.homes)}</span></td><td class="n">${num(x.alreadyDiscontinued)}</td></tr>`; }).join('')}</tbody></table></div>
      <h3 class="sec">Materials, category by category</h3>
      <div class="two">${['HL', 'DC'].map((b) => `<div><h4>${BN[b]}</h4><div class="tw"><table><thead><tr><th>Category</th><th class="n">Used</th><th class="n" title="Inside the cost line">Inside</th><th class="n" title="Kept by the quantity line">Qty</th><th class="n" title="Kept by the breadth guard">Breadth</th><th class="n" title="Inside a module's build, the edge band of a colour that stays, or launched recently">Other guards</th><th class="n">Palette</th><th class="n">Closed</th><th class="n">Their cost</th><th class="n">After</th></tr></thead><tbody>${matRows(b)}</tbody></table></div></div>`).join('')}</div>
      <h3 class="sec">The lists</h3>
      <div class="flt"><div class="seg" id="stab">${Object.entries(lists).map(([k, x]) => `<button type="button" data-k="${k}" aria-pressed="${F.tab === k}">${ESC(x.t)} <span class="muted">${num(x.n)}</span></button>`).join('')}</div>
        <div class="seg" id="sbr">${[['all', 'Both brands'], ['HL', 'HomeLane'], ['DC', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${F.br === k}">${l}</button>`).join('')}</div></div>
      <div class="tw"><table><thead><tr>${L.head.map((h, i) => `<th${i > 1 ? ' class="n"' : ''}>${ESC(h)}</th>`).join('')}</tr></thead><tbody>
        ${shown.map((x) => `<tr>${L.row(x)}</tr>`).join('') || `<tr><td colspan="${L.head.length}" class="muted">Nothing on this list with these lines.</td></tr>`}</tbody></table></div>
      ${rows.length > shown.length ? `<p><button type="button" class="btn ghost" id="smore">Show ${num(Math.min(100, rows.length - shown.length))} more of ${num(rows.length - shown.length)}</button></p>` : ''}
      <p class="sub">Most homes first. ${L.n > L.rows.length ? `The page holds the first ${num(L.rows.length)} of ${num(L.n)}; ` : ''}A closed cabinet's alternate is a kept module of the same brand used by more homes: on the same box, the configuration it folds into, or the same kind and widths. A closed material's is the kept one in its group most like it by name (by colour for prelam and fronts).</p>
      <p class="sub">${ESC(R.cube.rule)}: ${num(R.cube.homes)} homes, ${num(R.cube.modules)} modules and ${num(R.cube.keys)} inputs, saved on this Mac ${ESC(String(R.cube.made).slice(0, 10))}. Costs are buying costs on those quotes (SAP's valuation price, else the type's ratio); DesignCafe's come from a ratio. A cut here closes to new designs; nothing is discontinued while a home between booking and installation uses it.</p>`;
    $('#stab').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) { F.tab = b.dataset.k; F.more = 100; results(m); } };
    $('#sbr').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) { F.br = b.dataset.k; F.more = 100; results(m); } };
    const mo = $('#smore'); if (mo) mo.onclick = () => { F.more += 100; results(m); };
  }

  function render(id, m, helpers) {
    H = helpers;
    m.innerHTML = `<div class="crumb">Working / Cut simulator</div><h2 class="pg">Cut simulator</h2>
      <p class="lede">The recommendation ranks every cabinet and material by what it cost on the R2P quotes of the 12 months. It keeps those inside the 99% cost line of their set or category, and any that 1% or more of homes chose; the palette decides laminates and handles. Move the lines to see, across every room and kind at once, what another cut would close, which homes it touches and what each closed cabinet's alternate is. Nothing here changes the recommendation or is saved: the lines that count are set on each material kind's page and on the module kit.</p>
      ${controls()}<div id="simres"><p class="sub">Working it out…</p></div>`;
    const t = () => { clearTimeout(render.t); render.t = setTimeout(() => run(m), 250); };
    for (const [id2, k, f] of [['sml', 'ml', (v) => `${v}%`], ['smb', 'mb', (v) => `${v}%`], ['sxl', 'xl', (v) => `${v}%`], ['sxb', 'xb', (v) => `${v}%`], ['sql', 'ql', (v) => (Number(v) ? `${v}%` : 'off')]]) {
      $(`#${id2}`).oninput = (e) => { F[k] = Number(e.target.value); $(`#${id2}v`).textContent = f(F[k]); t(); };
    }
    $('#scab').onchange = (e) => { F.cab = e.target.checked; t(); };
    $('#sdisc').onchange = (e) => { F.disc = e.target.checked; t(); };
    $('#snew').onchange = (e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) { F.new = e.target.value; t(); } };
    m.querySelectorAll('[data-pal]').forEach((el) => { el.onchange = () => { F.pal = [...m.querySelectorAll('[data-pal]:checked')].map((x) => x.dataset.pal); t(); }; });
    $('#sreset').onclick = () => { Object.assign(F, { ...DEF, pal: [...DEF.pal] }); render(id, m, helpers); };
    run(m);
  }

  window.Sim = { owns: (id) => id === 'sim', render };
})();
