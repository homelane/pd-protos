// Project Atom: the working catalogue, A and B for each brand (PD, 1 Dec 2026: "the overarching count for catalogue A/B for
// HomeLane and catalogue A/B for DesignCafe, for each of the categories, in cards ... a list of all the different
// categories ... The count should update based on the selection that has been made ... somebody from category should be
// able to add, delete from that, and take it forward ... based on the count of projects where it was used").
// Subtabs: the Overview (a card per category) and one list per category, its rows in order of the projects that used them
// in both brands. Each row's tier for each brand (A, B or none) starts at the pre-work (src/abc.mjs) and is changed here by
// a named person; every change is kept with the name and the time, and can be taken back to the pre-work.
(() => {
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
  const qty = (q, u) => `${q >= 1e5 ? `${(q / 1e5).toFixed(1)} lakh` : num(q)}${u ? ` ${ESC(u)}` : ''}`;
  const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const api = async (u, o) => { const r = await fetch(u, o), d = await r.json(); if (!r.ok) throw new Error(d.error ?? r.statusText); return d; };
  const post = (u, b) => api(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  const BR = ['HL', 'DC'], BN = { HL: 'HomeLane', DC: 'DesignCafe' };
  // the name is the one the scenarios use, so a person names themselves once
  const S = { me: store.get('atom.sim.me', ''), tab: store.get('atom.abc.tab', 'overview'), q: '', show: 'all', vendor: '', n: 100, d: null, trying: {} };
  const chip = (t) => (t ? `<span class="abc ${t}">${t}</span>` : '<span class="small muted">none</span>');

  // ---------- the tier a row has now: a person's change, else the pre-work
  const eff = (r, b) => { const c = S.d.choices[r.k]?.[b]; return c ? c.t : r.p[BR.indexOf(b)]; };
  const changedBy = (r, b) => S.d.choices[r.k]?.[b] ?? null;
  function counts(c) {
    const o = { HL: { A: 0, B: 0 }, DC: { A: 0, B: 0 }, none: 0, rows: c.rows.length, changed: 0, used: 0 };
    for (const r of c.rows) { let any = false; for (const b of BR) { const t = eff(r, b); if (t) { o[b][t]++; any = true; } } if (!any) o.none++; if (S.d.choices[r.k]) o.changed++; if (r.h[0] + r.h[1]) o.used++; }
    return o;
  }
  const total = () => { const o = { HL: { A: 0, B: 0 }, DC: { A: 0, B: 0 }, changed: 0 }; for (const c of S.d.cats) { const k = counts(c); for (const b of BR) { o[b].A += k[b].A; o[b].B += k[b].B; } o.changed += k.changed; } return o; };

  // ---------- the parts every subtab shares
  const tabs = () => `<div class="seg" id="xtabs" role="tablist">${[['overview', 'Overview'], ...S.d.cats.map((c) => [c.id, c.label])].map(([id, l]) => `<button type="button" role="tab" data-tab="${ESC(id)}" aria-pressed="${S.tab === id}">${ESC(l)}</button>`).join('')}</div>`;
  const nameBar = () => `<div class="flt"><label class="small">Your name <input id="xme" value="${ESC(S.me)}" placeholder="needed to change a row" style="width:200px"></label> <button type="button" class="btn" id="xcsv">Download the catalogue (CSV)</button> <span class="small muted" id="xmsg"></span></div>`;
  const brandCards = (k, big = true) => `<div class="dcards">
      <div class="dcard a"><h4>HomeLane: A</h4><div class="big">${num(k.HL.A)}</div>${big ? '<p>the standard range, held in stock</p>' : ''}</div>
      <div class="dcard b"><h4>HomeLane: B</h4><div class="big">${num(k.HL.B)}</div>${big ? '<p>the extended range</p>' : ''}</div>
      <div class="dcard a"><h4>DesignCafe: A</h4><div class="big">${num(k.DC.A)}</div>${big ? '<p>the standard range, held in stock</p>' : ''}</div>
      <div class="dcard b"><h4>DesignCafe: B</h4><div class="big">${num(k.DC.B)}</div>${big ? '<p>the extended range</p>' : ''}</div>
      ${k.none != null ? `<div class="dcard c"><h4>Not selected</h4><div class="big">${num(k.none)}</div><p>of ${num(k.rows)}: in neither brand's A or B</p></div>` : ''}
    </div>`;

  // ---------- the Overview: a card per category
  function overview(m) {
    const T = total(), log = S.d.log.slice().reverse().slice(0, 12), rowOf = new Map(S.d.cats.flatMap((c) => c.rows.map((r) => [r.k, [c, r]])));
    m.innerHTML = `<div class="crumb">Catalogue</div><h2 class="pg">A, B and C</h2>${tabs()}${nameBar()}
      <p class="lede">The working catalogue for both brands, category by category. Each list starts from the pre-work (the 6 boards and one prelam range from the 1 Dec review; decorative laminates and fronts by the laminate rule of 2 Dec, each brand on its own homes, with vendors and swatches; everything else from the 70% scenario) and is set here by the category team: anything not in A or B is C. Rows are in order of the projects that used them last year, both brands together.</p>
      <h3 class="sec">Across every category</h3>${brandCards(T)}
      <p class="small muted">${num(T.changed)} rows changed from the pre-work. Projects: every home that reached R2P in the 12 months to 28 Nov 2026 (HomeLane ${num(S.d.homes.HL)}, DesignCafe ${num(S.d.homes.DC)}), on its R2P quote.</p>
      <h3 class="sec">By category</h3>
      <div class="xcats">${S.d.cats.map((c) => { const k = counts(c); return `<button type="button" class="xcat" data-tab="${ESC(c.id)}"><b>${ESC(c.label)}</b>
        <span class="xrow"><span class="tg tg-h">HL</span> A <b>${num(k.HL.A)}</b> · B <b>${num(k.HL.B)}</b></span>
        <span class="xrow"><span class="tg tg-d">DC</span> A <b>${num(k.DC.A)}</b> · B <b>${num(k.DC.B)}</b></span>
        <span class="small muted">${num(k.none)} not selected, of ${num(k.rows)}${k.changed ? ` · ${num(k.changed)} changed` : ''}</span></button>`; }).join('')}</div>
      ${log.length ? `<h3 class="sec">Latest changes</h3><div class="tw"><table class="r2pt"><thead><tr><th>When</th><th>Who</th><th>Item</th><th>Brand</th><th>Change</th></tr></thead><tbody>${log.map((x) => { const [c, r] = rowOf.get(x.key) ?? [null, null]; return `<tr><td class="small">${ESC(new Date(x.at).toLocaleString('en-IN'))}</td><td>${ESC(x.by)}</td><td><b>${ESC(r?.n ?? x.key)}</b>${c ? `<div class="why">${ESC(c.label)}</div>` : ''}</td><td>${BN[x.brand]}</td><td class="small">${ESC(x.from ?? 'none')} → ${ESC(x.to ?? 'none')}</td></tr>`; }).join('')}</tbody></table></div>` : ''}`;
  }

  // ---------- a category: its counts and its rows
  const why = (r, b) => (Array.isArray(r.w) ? r.w[BR.indexOf(b)] : r.w);
  function cell(r, b) {
    const t = eff(r, b), ch = changedBy(r, b), pre = r.p[BR.indexOf(b)];
    return `<div class="seg xsel" data-k="${ESC(r.k)}" data-b="${b}" aria-label="${BN[b]}">${['A', 'B', ''].map((v) => `<button type="button" data-t="${v}" aria-pressed="${(t ?? '') === v}">${v || '–'}</button>`).join('')}</div>${ch ? `<div class="why">${ESC(ch.by)}, ${ESC(new Date(ch.at).toLocaleDateString('en-IN'))} · was ${ESC(pre ?? 'none')} · <a href="#" data-undo="${ESC(r.k)}" data-ub="${b}">undo</a></div>` : ''}`;
  }
  // a decorative row's vendor, range and the category team's ABC, each brand's where it has one
  const pair = (x, used) => { if (!x) return ''; const [a, b] = x; if (a && b && a === b) return ESC(a); return [a && used[0] ? `${ESC(a)} (HL)` : '', b && used[1] ? `${ESC(b)} (DC)` : ''].filter(Boolean).join(' · ') || [a, b].filter(Boolean).map(ESC).join(' · '); };
  function meta(r) {
    if (!r.v) return ''; const used = [r.h[0] > 0, r.h[1] > 0], v = pair(r.v, used), g = pair(r.rg, used), t = r.t && (r.t[0] || r.t[1]) ? [r.t[0] ? `HL ${ESC(r.t[0])}` : '', r.t[1] ? `DC ${ESC(r.t[1])}` : ''].filter(Boolean).join(' · ') : '';
    return `<div class="xmeta">${[v ? `Vendor <b>${v}</b>` : 'Vendor not stated', g ? `Range ${g}` : '', t ? `Team's ABC ${t}` : ''].filter(Boolean).join(' · ')}</div>`;
  }
  // the laminate rule's summary: the lines (variables, PD 2 Dec 2026), each brand's A and B, the homes they build in full,
  // and the vendors behind them. A line moved here works the pre-work out again on the server; Save keeps it for everyone.
  const P100 = (x) => Math.round(x * 1000) / 10;
  function linesBox(c) {
    const L = c.rule.lines, sv = c.saved, trying = !!S.trying[c.id];
    const inp = (b, t) => `<label class="small">${t} <input type="number" class="xln" id="ln-${b}-${t}" data-b="${b}" data-t="${t}" min="30" max="${t === 'A' ? 99 : 99.9}" step="0.5" value="${P100(L[b][t])}" style="width:72px">%</label>`;
    return `<div class="xlines"><b>The lines</b> <span class="small muted">An item's use is half its share of the brand's projects and half its share of its sq ft. A until the A line of each brand's use, B until the B line.</span>
      <div class="flt">${BR.map((b) => `<span class="xlb"><span class="tg tg-${b === 'HL' ? 'h' : 'd'}">${b}</span> ${inp(b, 'A')} ${inp(b, 'B')}</span>`).join('')}
        <button type="button" class="btn" id="xlsave"${trying ? '' : ' disabled'}>Save these lines</button> <button type="button" class="btn" id="xlreset"${sv || trying ? '' : ' disabled'}>Back to the starting lines</button></div>
      <div class="small muted" id="xlmsg">${trying ? 'Trying these lines: the pre-work below follows them; not saved.' : sv ? `Saved by ${ESC(sv.by)}, ${ESC(new Date(sv.at).toLocaleString('en-IN'))}.` : 'The starting lines: 70% and 90% for HomeLane, 70% and 95% for DesignCafe.'} Rows a person has set keep their setting.</div></div>`;
  }
  function summary(c) {
    const s = c.summary; if (!s) return '';
    const pc = (x) => (x == null ? '' : `${x}%`);
    return `${linesBox(c)}<div class="xsum">${BR.map((b) => { const x = s.brands[b]; return `<div><h4>${BN[b]}</h4>
      <div class="small">${num(x.used)} ${c.id === 'fronts' ? 'fronts' : 'laminates'} chosen last year, by ${num(x.homes)} homes.</div>
      <div class="small">A <b>${num(x.A)}</b>: ${pc(x.picksA)} of projects' choices, ${pc(x.sqftA)} of sq ft. A and B <b>${num(x.A + x.B)}</b>: ${pc(x.picksAB)} and ${pc(x.sqftAB)}. C ${num(x.C)}.</div>
      <div class="small">Homes built in full from A: <b>${pc(x.fullA)}</b>; from A and B: <b>${pc(x.fullAB)}</b>.</div>
      <table><thead><tr><th>Vendor</th><th class="n">A</th><th class="n">B</th><th class="n">Projects</th><th class="n">Sq ft</th></tr></thead><tbody>${x.vendors.map((v) => `<tr><td>${ESC(v.v)}</td><td class="n">${num(v.A)}</td><td class="n">${num(v.B)}</td><td class="n">${pc(v.share)}</td><td class="n">${pc(v.sqft)}</td></tr>`).join('')}</tbody></table></div>`; }).join('')}</div>
      <p class="small muted">In both brands' A or B: ${num(s.both)}. Vendors in both brands' lists: ${s.sharedVendors.map(ESC).join(', ') || 'none'}.${s.folded ? ` ${num(s.folded)} old Nucleus codes fold into the code the team's offering keeps.` : ''}</p>
      <details class="cut"><summary class="small">The rule behind the pre-work (${ESC(c.rule?.version ?? '')})</summary><div class="small">${(c.rule.explain ?? []).map(ESC).join('<br>')}<br>Vendors from the category team's finishes workbook (Sub-category Map, All Decorative, Nucleus HL clean-up, Consumed not in offering), else the maker in Nucleus. Swatches from HomeLane's catalogue folder, HomeLane's material library, and the makers' sites and e-catalogues.</div></details>`;
  }
  // a tab's rows and summary at the lines the server worked out
  function applyLines(c, r) {
    const at = new Map(r.rows.map(([k, p, w, sh]) => [k, { p, w, sh }]));
    for (const row of c.rows) { const x = at.get(row.k); if (x) Object.assign(row, x); }
    c.summary = r.summary; c.rule.lines = r.lines; c.saved = r.saved;
  }
  function rowHtml(r, c) {
    const ws = BR.map((b) => (eff(r, b) && !changedBy(r, b) ? why(r, b) : '')).filter(Boolean), wtxt = [...new Set(ws)].join(' · ') || (!Array.isArray(r.w) && !eff(r, 'HL') && !eff(r, 'DC') ? r.w : '');
    const sw = r.img ? `<img class="xsw" src="/pictures/${ESC(r.img)}" alt="" loading="lazy">` : r.hex ? `<span class="xsw" style="background:${ESC(r.hex)}" aria-hidden="true"></span>` : '';
    return `<tr data-row="${ESC(r.k)}"><td><div class="xit">${sw}<div><b>${ESC(r.n)}</b>${r.d ? `<div class="why">${ESC(r.d)}</div>` : ''}${meta(r)}${r.nt ? `<div class="xnote">${ESC(r.nt)}</div>` : ''}${r.of ? `<details class="xof"><summary class="small">folds in ${num(r.of.length)}</summary><div class="small">${r.of.map(ESC).join('<br>')}</div></details>` : ''}${wtxt ? `<div class="why">${ESC(wtxt)}</div>` : ''}</div></div></td>
      <td class="n">${num(r.h[0])}</td><td class="n">${num(r.h[1])}</td><td class="n"><b>${num(r.h[0] + r.h[1])}</b></td><td class="n small">${qty(r.u[0] + r.u[1], c.unit)}</td><td>${cell(r, 'HL')}</td><td>${cell(r, 'DC')}</td></tr>`;
  }
  const match = (r) => {
    if (S.q && !`${r.n} ${r.d} ${(r.v ?? []).join(' ')} ${(r.rg ?? []).join(' ')}`.toLowerCase().includes(S.q.toLowerCase())) return false;
    if (S.vendor && !(r.v ?? []).includes(S.vendor)) return false;
    const a = eff(r, 'HL'), b = eff(r, 'DC');
    return S.show === 'all' || (S.show === 'sel' && (a || b)) || (S.show === 'none' && !a && !b) || (S.show === 'changed' && !!S.d.choices[r.k]) || (S.show === 'HLA' && a === 'A') || (S.show === 'DCA' && b === 'A');
  };
  function list(m, c) {
    const k = counts(c), rows = c.rows.filter(match), vendors = [...new Set(c.rows.flatMap((r) => r.v ?? []).filter(Boolean))].sort();
    m.innerHTML = `<div class="crumb">Catalogue · A, B and C</div><h2 class="pg">${ESC(c.label)}</h2>${tabs()}${nameBar()}
      <p class="lede">${ESC(c.note)} Set each row for HomeLane and DesignCafe: A, B or none (–). Anything not in A or B is C.</p>
      <div id="xcounts">${brandCards(k, false)}</div>${summary(c)}
      <div class="flt"><input type="search" id="xq" placeholder="Search a name, vendor or range" value="${ESC(S.q)}">${vendors.length ? ` <select id="xvend" aria-label="Vendor"><option value="">Every vendor</option>${vendors.map((v) => `<option${S.vendor === v ? ' selected' : ''}>${ESC(v)}</option>`).join('')}</select>` : ''} <div class="seg" id="xshow">${[['all', 'Every row'], ['sel', 'In A or B'], ['HLA', 'HomeLane A'], ['DCA', 'DesignCafe A'], ['none', 'Not selected'], ['changed', 'Changed']].map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${S.show === v}">${l}</button>`).join('')}</div> <span class="small muted">${num(rows.length)} rows</span></div>
      <div class="tw"><table class="r2pt xtab"><thead><tr><th>Item</th><th class="n">HomeLane projects</th><th class="n">DesignCafe projects</th><th class="n">Both</th><th class="n">Use</th><th>HomeLane</th><th>DesignCafe</th></tr></thead><tbody>
        ${rows.slice(0, S.n).map((r) => rowHtml(r, c)).join('')}
      </tbody></table></div>${rows.length > S.n ? `<p><button type="button" class="btn" id="xmore">Show more of ${num(rows.length)}</button></p>` : ''}
      <details class="cut"><summary class="small">How this is worked out</summary><div class="small">Projects are the homes that used the row on their R2P quote, each counted once (a row that folds in several codes counts a home once). Use is last year's quantity, both brands together. The pre-work is a starting point, not a decision: the category team sets each row here, and every change is kept with its name and time.</div></details>`;
    const msg = (t) => { const e = m.querySelector('#xmsg'); if (e) e.textContent = t; };
    const refreshCounts = () => { m.querySelector('#xcounts').innerHTML = brandCards(counts(c), false); };
    const setRow = async (key, b, body) => {
      if (!S.me.trim()) { msg('Enter your name first.'); m.querySelector('#xme').focus(); return; }
      try { const r = await post('/api/abc', { key, brand: b, as: S.me, ...body }); if (r.row) S.d.choices[key] = r.row; else delete S.d.choices[key]; S.d.log = r.log;
        const row = c.rows.find((x) => x.k === key), tr = m.querySelector(`tr[data-row="${CSS.escape(key)}"]`); if (row && tr) { tr.outerHTML = rowHtml(row, c); } refreshCounts(); msg('Saved.'); }
      catch (e) { msg(e.message); }
    };
    m.querySelector('.xtab').addEventListener('click', (e) => {
      const u = e.target.closest('[data-undo]'); if (u) { e.preventDefault(); setRow(u.dataset.undo, u.dataset.ub, { reset: true }); return; }
      const t = e.target.closest('.xsel button[data-t]'); if (!t) return; const s = t.closest('.xsel'); setRow(s.dataset.k, s.dataset.b, { tier: t.dataset.t || null });
    });
    m.querySelector('#xq').oninput = (e) => { S.q = e.target.value; clearTimeout(list.t); list.t = setTimeout(() => { list(m, c); bind(m); const i = m.querySelector('#xq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    const vs = m.querySelector('#xvend'); if (vs) vs.onchange = () => { S.vendor = vs.value; S.n = 100; list(m, c); bind(m); };
    // the lines: try on every change (after a pause), save with a name, or go back to the starting lines
    const redraw = (focusId) => { list(m, c); bind(m); const i = focusId && m.querySelector(`#${focusId}`); if (i) { i.focus(); try { i.select(); } catch {} } };
    const lmsg = (t) => { const e = m.querySelector('#xlmsg'); if (e) e.textContent = t; };
    const send = async (body, focusId) => { try { const r = await post('/api/abc/lines', { cat: c.id, as: S.me, ...body }); applyLines(c, r); S.trying[c.id] = !body.save && !body.reset; redraw(focusId); } catch (e) { lmsg(e.message); } };
    m.querySelectorAll('.xln').forEach((el) => { el.oninput = () => { clearTimeout(list.lt); list.lt = setTimeout(() => {
      const lines = {}; m.querySelectorAll('.xln').forEach((x) => { (lines[x.dataset.b] ??= {})[x.dataset.t] = Number(x.value) / 100; });
      send({ lines }, el.id); }, 450); }; });
    const need = () => { if (!S.me.trim()) { lmsg('Enter your name first.'); m.querySelector('#xme').focus(); return false; } return true; };
    const ls = m.querySelector('#xlsave'); if (ls) ls.onclick = () => { if (need()) send({ lines: c.rule.lines, save: true }); };
    const lr = m.querySelector('#xlreset'); if (lr) lr.onclick = () => { if (!c.saved) { S.trying[c.id] = false; send({ lines: { HL: { A: 0.7, B: 0.9 }, DC: { A: 0.7, B: 0.95 } } }).then(() => { S.trying[c.id] = false; redraw(); }); return; } if (need()) send({ reset: true }); };
    m.querySelector('#xshow').onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; S.show = b.dataset.v; S.n = 100; list(m, c); bind(m); };
    const more = m.querySelector('#xmore'); if (more) more.onclick = () => { S.n += 200; list(m, c); bind(m); };
  }

  // ---------- the download: every row, its tier for each brand now, its pre-work and who changed it
  function csv() {
    const out = [['Category', 'Item', 'Detail', 'HomeLane projects', 'DesignCafe projects', 'Both', 'Use', 'Unit', 'HomeLane', 'DesignCafe', 'Pre-work HomeLane', 'Pre-work DesignCafe', 'Changed by', 'Why (pre-work)', 'Folds in', 'Vendor HomeLane', 'Vendor DesignCafe', 'Range HomeLane', 'Range DesignCafe', "Team's ABC HomeLane", "Team's ABC DesignCafe", 'Note']];
    for (const c of S.d.cats) for (const r of c.rows) { const by = BR.map((b) => changedBy(r, b)).filter(Boolean).map((x) => `${x.by} ${x.at.slice(0, 10)}`).join('; '); out.push([c.label, r.n, r.d, r.h[0], r.h[1], r.h[0] + r.h[1], Math.round(r.u[0] + r.u[1]), c.unit, eff(r, 'HL') ?? 'C', eff(r, 'DC') ?? 'C', r.p[0] ?? 'C', r.p[1] ?? 'C', by, Array.isArray(r.w) ? r.w.filter(Boolean).join(' / ') : r.w, (r.of ?? []).join('; '), r.v?.[0] ?? '', r.v?.[1] ?? '', r.rg?.[0] ?? '', r.rg?.[1] ?? '', r.t?.[0] ?? '', r.t?.[1] ?? '', r.nt ?? '']); }
    const text = out.map((r) => r.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n'), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); a.download = `atom-catalogue-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    return out.length - 1;
  }

  function bind(m) {
    m.querySelector('#xtabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (!b) return; go(m, b.dataset.tab); };
    m.querySelectorAll('.xcat[data-tab]').forEach((el) => { el.onclick = () => go(m, el.dataset.tab); });
    const me = m.querySelector('#xme'); me.oninput = () => { S.me = me.value; store.set('atom.sim.me', S.me.trim()); };
    m.querySelector('#xcsv').onclick = () => { const n = csv(); const e = m.querySelector('#xmsg'); if (e) e.textContent = `${num(n)} rows.`; };
  }
  function go(m, tab) { S.tab = tab; store.set('atom.abc.tab', tab); S.q = ''; S.show = 'all'; S.vendor = ''; S.n = 100; draw(m); window.scrollTo(0, 0); }
  function draw(m) {
    const c = S.d.cats.find((x) => x.id === S.tab);
    if (!c) { S.tab = 'overview'; overview(m); } else list(m, c);
    bind(m);
  }
  async function render(id, m) {
    try { S.d = await api('/api/abc'); draw(m); }
    catch (e) { m.innerHTML = `<div class="crumb">Catalogue</div><h2 class="pg">A, B and C</h2><p class="err">${ESC(e.message)}</p>`; }
  }
  window.Desk = { owns: (id) => id === 'cat-abc', render };
})();
