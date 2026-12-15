// Project Atom: the module kit (PD, 28 Nov 2026: "You can basically construct modules using a certain set of structures, a
// certain set of inners, and a variety of facades ... a separate recommendation ... today's models actually become like
// fabrications of presets"). One page per room set: the lines (editable, the platform's own to start), what the kit keeps
// (structures, inner sets, facades), and every module today as a preset, the same as a preset, buildable from the kit, or
// out with its nearest preset. Every move of a line runs src/kit.mjs on this Mac (GET /api/kit); nothing is kept.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => Math.round(n ?? 0).toLocaleString('en-IN');
  const money = (n) => (n == null ? '' : Math.abs(n) >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr` : Math.abs(n) >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : `₹${Math.round(n).toLocaleString('en-IN')}`);
  const qn = (n) => (n == null ? '' : n >= 1e5 ? `${(n / 1e5).toFixed(1)} L` : num(n));
  const pc = (x) => (x == null || !Number.isFinite(x) ? '' : x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.001 ? `${(x * 100).toFixed(1)}%` : x > 0 ? `${(x * 100).toFixed(2)}%` : '0%');
  const tg = (b) => `<span class="tg tg-${b === 'HL' ? 'h' : 'd'}">${ESC(b)}</span>`;
  const ROOMS = [['kitchen', 'Kitchen'], ['wardrobes', 'Wardrobes, lofts and storage'], ['other', 'Beds, jaali and the rest']];
  const TYPES = [['structure', 'Structures', 'structure'], ['inner', 'Inner sets', 'inner set'], ['facade', 'Facades', 'facade']];
  const OUT = { preset: ['keep', 'Configuration'], same: ['merge', 'Same as a configuration'], buildable: ['build', 'Buildable from the kit'], out: ['disc', 'Out'] };
  const PST = { line: ['keep', 'In the kit'], breadth: ['keep', 'In the kit: enough homes'], out: ['disc', 'Out'] };
  const BASIS = [['cost', 'Cost'], ['pieces', 'Quantity'], ['homes', 'Projects']];
  // presets: at most pm a structure; the slider's last stop (21) is no cap, sent as 0
  const DEF = { basis: 'cost', sl: 99, il: 99, fl: 99, b: 1, ps: 99, pm: 21 };
  const capName = (v) => (v >= 21 ? 'no cap' : `${v} a structure`);
  const K = { ...DEF, set: 'kitchen', tab: 'structure', out: 'all', br: 'all', q: '', more: 100, pmore: 60 };
  const MODS = {}; let V = null, SEQ = 0, H = null, SAVED = null, SAVEDAT = null, INIT = false, ST = null;
  // the lines in the page's own terms, from the server's (percent; presets' cap 21 is no cap)
  const toK = (o) => ({ basis: o.basis, sl: +(o.structureLine * 100).toFixed(2), il: +(o.innerLine * 100).toFixed(2), fl: +(o.facadeLine * 100).toFixed(2), b: +(o.breadth * 100).toFixed(2), ps: +(o.presetShare * 100).toFixed(2), pm: o.presetMax ? o.presetMax : 21 });
  const same = (a, b) => !!a && !!b && Object.keys(DEF).every((k) => String(a[k]) === String(b[k]));
  const values = () => ({ basis: K.basis, sl: K.sl, il: K.il, fl: K.fl, b: K.b, ps: K.ps, pm: K.pm >= 21 ? 0 : K.pm });
  // a person's call on a module (PD's end state), on top of the platform's
  const endOf = (id) => ST?.settings?.endState?.modules?.[`module:${id}`]?.value ?? null;
  const chip = (cls, t) => `<span class="cl cl-${cls}">${ESC(t)}</span>`;
  const atDefaults = () => same(K, SAVED ?? DEF);
  const query = () => new URLSearchParams({ set: K.set, basis: K.basis, sl: K.sl, il: K.il, fl: K.fl, b: K.b, ps: K.ps, pm: K.pm >= 21 ? 0 : K.pm }).toString();

  // ---------- drawings: Module Analytics' front view of a module
  const DRAW = new Map();
  async function drawings(ids) {
    const want = [...new Set(ids)].filter((id) => id && !DRAW.has(id));
    for (let i = 0; i < want.length; i += 300) { const r = await fetch(`/api/draw?ids=${want.slice(i, i + 300).join(',')}`); if (!r.ok) return; const d = await r.json(); for (const id of want.slice(i, i + 300)) DRAW.set(id, d[id] ?? null); }
  }
  const front = (id, box) => { const c = DRAW.get(id); return c && window.drawModule ? window.drawModule(c, { box, only: 'front' }) : '<span class="nodraw">no drawing</span>'; };
  async function thumbs(root, box) { const els = [...root.querySelectorAll('[data-th]')]; if (!els.length) return; await drawings(els.map((el) => Number(el.dataset.th))); for (const el of els) el.innerHTML = front(Number(el.dataset.th), box); }
  const card = (id, code, label) => `<figure class="mcard"><div class="mfig" data-th="${id}"></div><figcaption><b>${ESC(code)}</b>${label ? `<span>${ESC(label)}</span>` : ''}</figcaption></figure>`;

  // ---------- the canvas (web/canvas3d.js): still pictures in the tables, the live canvas in a drawer, and side by side
  const C3 = () => (window.Canvas3D ? Promise.resolve(window.Canvas3D) : new Promise((ok) => window.addEventListener('canvas3d-ready', () => ok(window.Canvas3D), { once: true })));
  async function snaps(root) {
    const els = [...root.querySelectorAll('img[data-snap]')]; if (!els.length) return;
    const c3 = await C3();
    for (const el of els) { if (!el.isConnected) return; const url = await c3.snap(Number(el.dataset.snap), el.dataset.layer, 192, 144); if (url) el.src = url; else el.replaceWith(Object.assign(document.createElement('span'), { className: 'nodraw', textContent: 'no 3D yet' })); }
  }
  // the platform's call (PD, 29 Nov 2026: A | B | C): a preset takes its category from the recommendation (A when it is
  // among those carrying 95% of the room's pieces, else B); the same as a preset and buildable merge; out is C
  const KP = { same: 'merge', buildable: 'merge', out: 'C' };
  const platOf = (id) => { const o = V.outcomes[id]?.[0]; return o === 'preset' ? V.cats?.[id] ?? 'A' : KP[o] ?? null; };
  const VWORD = { A: 'A', B: 'B', C: 'C', merge: 'Merge' };
  const LNAME = { structure: 'structure', inner: 'inner set', facade: 'facade', all: 'module' };
  // what is picked to see side by side: up to three modules, structures, inner sets or facades
  const SEL = [];
  const selKey = (x) => `${x.kind}|${x.key}`;
  const isSel = (kind, key) => SEL.some((x) => x.kind === kind && x.key === key);
  const cmpBtn = (kind, key) => `<button type="button" class="cmp" data-cmp="${ESC(kind)}|${ESC(key)}" aria-pressed="${isSel(kind, key)}">${isSel(kind, key) ? 'Comparing' : 'Compare'}</button>`;
  function tray() {
    let t = $('#ktray');
    if (!SEL.length) { t?.remove(); return; }
    if (!t) { t = document.createElement('div'); t.id = 'ktray'; t.className = 'tray'; $('#kitres')?.after(t); }
    t.innerHTML = `<b class="small">Side by side (${SEL.length} of 3):</b> ${SEL.map((x) => `<span class="lc">${ESC(x.title)} <span class="muted">${ESC(LNAME[x.layer])}</span></span>`).join(' ')} <button type="button" class="btn" id="kcmp" ${SEL.length < 2 ? 'disabled' : ''}>See them side by side</button> <button type="button" class="btn ghost" id="kcmpx">Clear</button>`;
    $('#kcmp').onclick = () => compareDrawer();
    $('#kcmpx').onclick = () => { SEL.length = 0; tray(); document.querySelectorAll('[data-cmp]').forEach((b) => { b.setAttribute('aria-pressed', 'false'); b.textContent = 'Compare'; }); };
  }
  function toggleSel(kind, key) {
    const i = SEL.findIndex((x) => x.kind === kind && x.key === key);
    if (i >= 0) SEL.splice(i, 1);
    else {
      if (SEL.length >= 3) SEL.shift();
      if (kind === 'module') { const x = MODS[K.set].modules.find((y) => String(y.id) === key); SEL.push({ kind, key, id: x.id, title: x.code, sub: x.name, layer: 'all' }); }
      else { const p = V.parts[kind].find((y) => y.key === key); if (!p?.lead) return; const lead = MODS[K.set].modules.find((y) => y.id === p.lead); SEL.push({ kind, key, id: p.lead, title: p.label, sub: `on ${lead?.code ?? 'its most chosen module'}`, layer: kind }); }
    }
    document.querySelectorAll('[data-cmp]').forEach((b) => { const [k2, ...rest] = b.dataset.cmp.split('|'), on = isSel(k2, rest.join('|')); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Comparing' : 'Compare'; });
    tray();
  }
  async function compareDrawer() {
    H.openDrawer(`The module kit · side by side`, SEL.map((x) => x.title).join('  ·  '), `<p class="small muted">One set of controls turns, takes apart and isolates all of them at once. Click a part on any of them for its size and holes.</p><div id="kcmpbox"></div><h4>In 2D</h4><div class="c3grid c3n${SEL.length}" id="kcmp2d">${SEL.map((x) => `<figure class="c3cell"><figcaption class="small"><b>${ESC(x.title)}</b></figcaption><div class="vis2d" data-views="${x.id}"></div></figure>`).join('')}</div>`, true);
    const c3 = await C3(); await c3.compare($('#kcmpbox'), SEL.map((x) => ({ id: x.id, title: x.title, sub: x.sub, layer: x.layer })), { height: SEL.length === 3 ? 320 : 380 });
    await views2d($('#dwBody'));
  }
  // the 2D views (front, side, top) from Module Analytics' construction
  async function views2d(root, box = 140) {
    const els = [...root.querySelectorAll('[data-views]')]; if (!els.length) return;
    await drawings(els.map((el) => Number(el.dataset.views)));
    for (const el of els) { const c = DRAW.get(Number(el.dataset.views)); el.innerHTML = c && window.drawModule ? window.drawModule(c, { box }) : '<p class="sub">No 2D drawing for this module.</p>'; }
  }
  // a module's call: A, B, C or Merge, the platform's (from its outcome and category) preselected, a person's on top of it
  const callBtns = (id) => {
    const plat = platOf(id), v = endOf(id), now = v ?? plat;
    const by = v ? (v === plat ? 'confirmed by a person' : `set by a person; the platform: ${VWORD[plat] ?? 'none'}`) : 'the platform\'s call';
    return `<div class="es" data-kes="${id}"><span class="call3">${[['A', 'A'], ['B', 'B'], ['C', 'C'], ['merge', 'Merge']].map(([k, l]) => `<button type="button" data-v="${k}" class="${now === k ? `on-${k}` : ''}${plat === k ? ' plat' : ''}" aria-pressed="${now === k}">${l}</button>`).join('')}</span><span class="callby">${ESC(by)}</span></div>`;
  };
  async function onCall(e) {
    const b = e.target.closest('[data-kes] .call3 button'); if (!b) return false;
    const box = b.closest('[data-kes]'), id = Number(box.dataset.kes), v = endOf(id) === b.dataset.v ? 'clear' : b.dataset.v;
    const r = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cat: 'modules', endState: { keys: [`module:${id}`], value: v } }) });
    if (r.ok) { ST.settings = await r.json(); document.querySelectorAll(`[data-kes="${id}"]`).forEach((el) => { el.outerHTML = callBtns(id); }); }
    return true;
  }

  async function mods(set) { if (!MODS[set]) { const r = await fetch(`/api/kit/modules?set=${set}`); const j = await r.json(); if (!r.ok) throw new Error(j.error); MODS[set] = j; } return MODS[set]; }
  async function run(m) {
    const seq = ++SEQ, st = $('#kitst'); if (st) st.textContent = 'Working it out…';
    const [r] = await Promise.all([fetch(`/api/kit?${query()}`), mods(K.set)]), j = await r.json();
    if (seq !== SEQ) return;
    if (!r.ok) { if (st) st.textContent = j.error ?? 'could not run'; return; }
    V = j; results(m);
  }

  function slider(id, label, min, max, step, v, fmt, help) {
    return `<div class="sl"><label for="${id}"><span>${ESC(label)}</span><b id="${id}v">${fmt(v)}</b></label><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"><div class="small muted">${help}</div></div>`;
  }
  function controls() {
    const p1 = (v) => `${v}%`;
    return `<div class="simc">
      <fieldset><legend>What the kit keeps</legend>
        <div class="flt" style="margin:2px 0 8px"><span class="small">Rank by</span><div class="seg" id="kbasis">${BASIS.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${K.basis === k}">${l}</button>`).join('')}</div></div>
        ${slider('ksl', 'Structures line', 80, 100, 0.5, K.sl, p1, 'Keep the structures that together carry this share of what the room\'s cabinets carried on R2P quotes, most first.')}
        ${slider('kil', 'Inner sets line', 80, 100, 0.5, K.il, p1, 'The same for inner sets: shelves, panels, baskets inside the box.')}
        ${slider('kfl', 'Facades line', 80, 100, 0.5, K.fl, p1, 'The same for facades: the whole front, shutters and drawers with their boxes.')}
        ${slider('kb', 'Breadth guard', 0, 5, 0.1, K.b, p1, 'And keep any structure, inner set or facade that at least this share of either brand\'s homes in the room chose.')}</fieldset>
      <fieldset><legend>Configurations</legend><p class="small muted" style="margin:0 0 6px">On each structure, its most chosen fabrications (inner set and facade together), by the pieces homes chose, keep their code as configurations. Every other fabrication of kit parts can still be built.</p>
        ${slider('kps', 'Configurations carry', 10, 100, 5, K.ps, p1, 'Configurations are added, most chosen first, until they carry this share of the structure\'s pieces.')}
        ${slider('kpm', 'At most', 1, 21, 1, K.pm, capName, 'No cap unless you set one: a structure has as many configurations as it takes to carry that share.')}</fieldset>
    </div>
    <div class="flt"><button type="button" class="btn" id="ksave" ${atDefaults() ? 'disabled' : ''}>Save these lines</button>${SAVED ? `<button type="button" class="btn ghost" id="kback" ${atDefaults() ? 'disabled' : ''}>Back to the saved lines</button>` : ''}<button type="button" class="btn ghost" id="kreset" ${!SAVED && same(K, DEF) ? 'disabled' : ''}>Back to the platform's lines</button><span class="small" id="kitst" role="status" aria-live="polite"></span></div>
    <div class="flt"><div class="seg" id="kroom">${ROOMS.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${K.set === k}">${ESC(l)}</button>`).join('')}</div></div>`;
  }

  const delta = (v, b) => (b == null || v === b ? '' : `; <b class="small">${v > b ? '+' : '−'}${num(Math.abs(v - b))}</b> <span class="muted small">against the platform's ${num(b)}</span>`);

  function results(m) {
    const box = $('#kitres'); if (!box || !V) return;
    const S = V.sets[K.set], B = V.base.sets[K.set], M = MODS[K.set], NM = M.names;
    const st = $('#kitst'); if (st) st.textContent = `${atDefaults() ? (SAVED ? `Saved lines, ${SAVEDAT}.` : 'The platform\'s lines.') : 'Trying these lines: not saved.'} Worked out in ${num(V.ms)} ms.`;
    for (const [id2, off] of [['#ksave', atDefaults()], ['#kback', atDefaults()], ['#kreset', !SAVED && same(K, DEF)]]) { const b = $(id2); if (b) b.disabled = off; }
    const P = S.parts, O = S.outcome, oc = (id) => V.outcomes[id] ?? ['follows', '', null, null, null];
    const roomName = ROOMS.find(([k]) => k === K.set)[1];
    // the kit's parts, one tab per kind
    const rows = V.parts[K.tab], bv = (p) => (K.basis === 'pieces' ? p.pieces : K.basis === 'homes' ? p.homes.HL + p.homes.DC : p.cost);
    const partRow = (p) => `<tr class="click" data-part="${ESC(p.key)}"><td class="thc">${p.lead ? `<img class="kitpic" data-snap="${p.lead}" data-mv="${p.lead}" title="Open the module: 3D, sizes, what it carries" data-layer="${K.tab}" alt="">` : ''}</td><td><b>${ESC(p.label)}</b>${K.tab === 'structure' && p.widths?.[0] != null ? `<div class="why">${num(p.widths[0])} to ${num(p.widths[1])} mm wide</div>` : ''}${p.lead ? `<div>${cmpBtn(K.tab, p.key)}</div>` : ''}</td>
      <td class="n">${num(p.modules)}</td><td class="n">${num(p.homes.HL)} <span class="muted small">${pc(p.share.HL)}</span></td><td class="n">${num(p.homes.DC)} <span class="muted small">${pc(p.share.DC)}</span></td><td class="n">${qn(p.pieces)}</td><td class="n">${money(p.cost)}</td><td class="n">${pc(p.of)}</td>
      <td>${chip(...PST[p.status])}${K.tab === 'structure' && p.presets ? `<div class="why">${num(p.presets)} configuration${p.presets > 1 ? 's' : ''}</div>` : ''}</td></tr>`;
    // today's modules
    const q = K.q.trim().toLowerCase();
    const list = M.modules.filter((x) => (K.out === 'all' || oc(x.id)[0] === K.out) && (K.br === 'all' || x.brand === K.br) && (!q || `${x.code} ${x.name}`.toLowerCase().includes(q)));
    const partCell = (x, t, k) => { const miss = oc(x.id)[1].split(',').includes(t); return `<div class="${miss ? 'kmiss' : ''}"><span class="muted small">${ESC(t === 'structure' ? 'Box' : t === 'inner' ? 'Inner' : 'Front')}:</span> ${ESC(NM[k] ?? k)}${miss ? ' <b class="small">not in the kit</b>' : ''}</div>`; };
    const modRow = (x) => { const o = oc(x.id); return `<tr class="click" data-mod="${x.id}"><td class="thc"><div class="th" data-th="${x.id}"></div></td><td>${tg(x.brand)} <b>${ESC(x.code)}</b><div class="why">${ESC(x.name ?? '')}</div><div>${cmpBtn('module', String(x.id))}</div></td>
      <td class="small">${partCell(x, 'structure', x.s)}${partCell(x, 'inner', x.i)}${partCell(x, 'facade', x.f)}</td><td class="n">${num(x.homes)}</td><td class="n">${qn(x.pieces)}</td>
      <td>${callBtns(x.id)}<div class="why"><b>${ESC(OUT[o[0]][1])}</b>${o[3] ? `: ${o[0] === 'same' ? 'folds into' : 'nearest configuration'} <b>${ESC(o[3])}</b>${o[0] === 'out' && o[4] ? ` (${ESC(o[4])})` : ''}` : o[0] === 'out' ? ': no configuration near it' : ''}</div></td></tr>`; };
    const shown = list.slice(0, K.more), pshown = rows.slice(0, K.pmore);
    box.innerHTML = `
      <div class="states">
        <div class="ours"><h4>The kit for ${ESC(roomName.toLowerCase())}</h4><div class="big small2">${num(P.structure.kit)} structures · ${num(P.inner.kit)} inner sets · ${num(P.facade.kit)} facades</div><p>of ${num(P.structure.used)}, ${num(P.inner.used)} and ${num(P.facade.used)} that homes chose on R2P quotes${delta(P.structure.kit + P.inner.kit + P.facade.kit, B.parts.structure.kit + B.parts.inner.kit + B.parts.facade.kit)}</p></div>
        <div class="ours"><h4>Today's ${num(S.cabinets)} cabinets become</h4><div class="big small2">${num(O.preset)} configurations</div><p>${num(O.same)} the same as a configuration, ${num(O.buildable)} buildable from the kit, <b>${num(O.out)} out</b> (${num(S.usedOut)} of them homes chose)${delta(O.preset, B.outcome.preset)}</p></div>
        <div><h4>Pieces the kit still makes</h4><div class="big">${pc(S.piecesKept / S.pieces)}</div><p>of the ${qn(S.pieces)} cabinet pieces homes chose in the room on R2P quotes</p></div>
        <div><h4>Homes with a cabinet that goes</h4><div class="big small2">HomeLane ${pc(S.outHomes.HL / S.homes.HL)} · DesignCafe ${pc(S.outHomes.DC / S.homes.DC)}</div><p>${num(S.outHomes.HL)} of ${num(S.homes.HL)} and ${num(S.outHomes.DC)} of ${num(S.homes.DC)} homes with a cabinet in the room${delta(S.outHomes.HL + S.outHomes.DC, B.outHomes.HL + B.outHomes.DC)}</p></div>
      </div>
      <p class="sub">The whole kit, every room: ${num(V.kit.structure)} structures, ${num(V.kit.inner)} inner sets, ${num(V.kit.facade)} facades and ${num(V.presets)} configurations. A structure, inner set or facade kept for one room is in the kit for all; one kit for both brands. ${num(S.follows)} fillers, end panels and shelves in this room follow their cabinets. Finishes are not part of the kit: every facade takes the finishes allowed for its type.</p>
      <h3 class="sec">The kit</h3>
      <div class="flt"><div class="seg" id="ktab">${TYPES.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${K.tab === k}">${l} <span class="muted">${num(P[k].kit)} of ${num(P[k].today)}</span></button>`).join('')}</div></div>
      <div class="tw"><table><thead><tr><th style="width:110px">In 3D</th><th>${ESC(TYPES.find(([k]) => k === K.tab)[1].replace(/s$/, ''))}</th><th class="n">Modules on it</th><th class="n">HomeLane homes</th><th class="n">DesignCafe homes</th><th class="n">Pieces</th><th class="n">Cost</th><th class="n" title="Its share of the room's ${ESC(BASIS.find(([k]) => k === K.basis)[1].toLowerCase())}">Share</th><th>In the kit</th></tr></thead><tbody>
        ${pshown.map(partRow).join('')}</tbody></table></div>
      ${rows.length > pshown.length ? `<p><button type="button" class="btn ghost" id="kpmore">Show ${num(Math.min(60, rows.length - pshown.length))} more of ${num(rows.length - pshown.length)}</button></p>` : ''}
      <p class="sub">Ranked by ${ESC(BASIS.find(([k]) => k === K.basis)[1].toLowerCase())}, most first. Pieces are module units on the R2P quotes of the 12 months; cost is their materials at buying cost. ${K.tab === 'structure' ? 'A structure is the box: its sides, top, back and base, at any width. Click one to see its configurations.' : K.tab === 'inner' ? 'An inner set is what sits inside the box. Most kitchen cabinets have none in Nucleus.' : 'A facade is the complete front: its shutters by type and number, and its drawers with their fronts and boxes.'}</p>
      <h3 class="sec">Today's modules</h3>
      <div class="flt"><div class="seg" id="kout"><button type="button" data-k="all" aria-pressed="${K.out === 'all'}">Every module <span class="muted">${num(S.cabinets)}</span></button>${Object.entries(OUT).map(([k, [c, l]]) => `<button type="button" data-k="${k}" aria-pressed="${K.out === k}">${chip(c, l)} <span class="muted">${num(O[k])}</span></button>`).join('')}</div>
        <div class="seg" id="kbr">${[['all', 'Both brands'], ['HL', 'HomeLane'], ['DC', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${K.br === k}">${l}</button>`).join('')}</div>
        <input type="search" id="kq" placeholder="Search a code or name" value="${ESC(K.q)}"></div>
      <div class="tw"><table><thead><tr><th style="width:78px">Drawn</th><th style="width:22%">Module</th><th>Structure, inner set, facade</th><th class="n">Homes</th><th class="n">Pieces</th><th style="width:24%">The call</th></tr></thead><tbody>
        ${shown.map(modRow).join('') || '<tr><td colspan="6" class="muted">Nothing with these filters.</td></tr>'}</tbody></table></div>
      ${list.length > shown.length ? `<p><button type="button" class="btn ghost" id="kmore">Show ${num(Math.min(100, list.length - shown.length))} more of ${num(list.length - shown.length)}</button></p>` : ''}
      <p class="sub">Most chosen first. <b>Configuration</b>: its parts are in the kit and it is one of its structure's most chosen; it keeps its code. <b>Same as a configuration</b>: the same structure, inner set and facade as a configuration (a twin in the other brand, a copy in another room, another width range); it folds into it. <b>Buildable</b>: its parts are in the kit, so it can still be put together, but it is not a configuration. <b>Out</b>: a part is not in the kit; the nearest configuration is named. The call starts as the platform's (outlined): a configuration A when it is among those carrying 95% of the room's pieces, otherwise B; the same as a configuration or buildable Merge; out C. Click another to set it, or a person's pick again to go back. Compare any two or three modules, structures, inner sets or facades side by side.</p>`;
    const seg = (id, key, reset) => { $(id).onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) { K[key] = b.dataset.k; Object.assign(K, reset); results(m); } }; };
    seg('#ktab', 'tab', { pmore: 60 }); seg('#kout', 'out', { more: 100 }); seg('#kbr', 'br', { more: 100 });
    const pm = $('#kpmore'); if (pm) pm.onclick = () => { K.pmore += 60; results(m); };
    const mo = $('#kmore'); if (mo) mo.onclick = () => { K.more += 100; results(m); };
    $('#kq').oninput = (e) => { K.q = e.target.value; clearTimeout(results.t); results.t = setTimeout(() => { results(m); const i = $('#kq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    box.onclick = async (e) => {
      if (await onCall(e)) return;
      const cb = e.target.closest('[data-cmp]'); if (cb) { const [k2, ...rest] = cb.dataset.cmp.split('|'); toggleSel(k2, rest.join('|')); return; }
      const pr = e.target.closest('[data-part]'); if (pr) { (K.tab === 'structure' ? structureDrawer : partDrawer)(pr.dataset.part); return; }
      const mr = e.target.closest('[data-mod]'); if (mr) moduleDrawer(Number(mr.dataset.mod));
    };
    thumbs(box, 64); snaps(box); tray();
  }

  // ---------- a structure: drawn, and its fabrications (presets, then buildable), and the modules on it that go
  async function structureDrawer(key) {
    const p = V.parts.structure.find((x) => x.key === key), M = MODS[K.set], NM = M.names, fabs = V.fabrications[key] ?? [];
    const out = M.modules.filter((x) => x.s === key && V.outcomes[x.id]?.[0] === 'out');
    const fl = (f) => `${NM[f.f] ?? f.f}${NM[f.i] && NM[f.i] !== 'no inner set' ? `, ${NM[f.i]}` : ''}`;
    const body = `<div class="bnote">${chip(...PST[p.status])} ${ESC(p.label)}${p.widths?.[0] != null ? `, ${num(p.widths[0])} to ${num(p.widths[1])} mm wide` : ''}. ${num(p.modules)} modules on it; ${num(p.homes.HL)} HomeLane and ${num(p.homes.DC)} DesignCafe homes chose one (${qn(p.pieces)} pieces, ${money(p.cost)} of materials).</div>
      <h4>Configurations (${num(fabs.filter((f) => f.preset).length)})</h4>${fabs.some((f) => f.preset) ? `<div class="merge wrap">${fabs.filter((f) => f.preset).map((f) => card(f.lead.id, f.lead.code, `${fl(f)} · ${qn(f.pieces)} pieces`)).join('')}</div>` : '<p class="sub">None: the structure is out, or no fabrication on it was chosen.</p>'}
      ${fabs.some((f) => !f.preset) ? `<h4>Buildable from the kit (${num(fabs.filter((f) => !f.preset).length)})</h4><div class="tw"><table><thead><tr><th>Fabrication</th><th>Today's module</th><th class="n">Pieces</th><th class="n">Homes</th></tr></thead><tbody>${fabs.filter((f) => !f.preset).map((f) => `<tr><td class="small">${ESC(fl(f))}</td><td>${tg(f.lead.brand)} ${ESC(f.lead.code)}${f.modules > 1 ? ` <span class="muted small">and ${num(f.modules - 1)} more</span>` : ''}</td><td class="n">${qn(f.pieces)}</td><td class="n">${num(f.homes)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      ${out.length ? `<h4>Out (${num(out.length)})</h4><p class="small">${out.slice(0, 40).map((x) => `${ESC(x.code)} <span class="muted">(${ESC((V.outcomes[x.id]?.[1] ?? '').replace('structure', 'box').replace('inner', 'inner set').replace(/,/g, ', '))} not in the kit)</span>`).join('; ')}${out.length > 40 ? `; and ${num(out.length - 40)} more` : ''}</p>` : ''}`;
    const lead = M.modules.find((y) => y.id === p.lead);
    H.openDrawer(`The module kit · ${ROOMS.find(([k]) => k === K.set)[1]} · a structure`, p.label, `<p class="small muted">The structure on its most chosen module, ${ESC(lead?.code ?? '')}: switch to the whole module, its inner set or its facade above the canvas, or show the rest faintly. ${cmpBtn('structure', key)}</p><div id="kcanvas"></div><h4>In 2D, on ${ESC(lead?.code ?? '')}</h4><div class="vis2d" data-views="${p.lead}"></div>${body}`, true);
    const dw = $('#dwBody');
    if (p.lead) { const c3 = await C3(); await c3.panel($('#kcanvas'), p.lead, { layer: 'structure' }); }
    views2d(dw); thumbs(dw, 110);
    dw.onclick = (e) => { const fig = e.target.closest('.mcard [data-th]'); if (fig) moduleDrawer(Number(fig.dataset.th)); const cb = e.target.closest('[data-cmp]'); if (cb) { const [k2, ...rest] = cb.dataset.cmp.split('|'); toggleSel(k2, rest.join('|')); } };
  }
  // ---------- an inner set or a facade: on its most chosen module, alone (the rest faint on a click), and the modules on it
  async function partDrawer(key) {
    const t = K.tab, p = V.parts[t].find((x) => x.key === key), M = MODS[K.set], lead = M.modules.find((y) => y.id === p.lead);
    const on = M.modules.filter((x) => (t === 'inner' ? x.i : x.f) === key).sort((a, b) => b.pieces - a.pieces);
    const body = `<div class="bnote">${chip(...PST[p.status])} ${ESC(p.label)}. On ${num(p.modules)} modules; ${num(p.homes.HL)} HomeLane and ${num(p.homes.DC)} DesignCafe homes chose one (${qn(p.pieces)} pieces, ${money(p.cost)} of materials).</div>
      <p class="small muted">The ${ESC(LNAME[t])} alone, on ${ESC(lead?.code ?? 'its most chosen module')}: tick "The rest, faint" to see it in its box. ${cmpBtn(t, key)}</p><div id="kcanvas"></div>
      <h4>The modules with this ${ESC(LNAME[t])} (${num(on.length)})</h4><div class="tw"><table><thead><tr><th>Module</th><th class="n">Pieces</th><th class="n">Homes</th><th>In the kit</th></tr></thead><tbody>${on.slice(0, 40).map((x) => { const o = V.outcomes[x.id] ?? ['follows']; return `<tr class="click" data-mod2="${x.id}"><td>${tg(x.brand)} <b>${ESC(x.code)}</b> <span class="muted small">${ESC(x.name ?? '')}</span></td><td class="n">${qn(x.pieces)}</td><td class="n">${num(x.homes)}</td><td>${chip(...(OUT[o[0]] ?? ['close', o[0]]))}</td></tr>`; }).join('')}</tbody></table></div>${on.length > 40 ? `<p class="sub">and ${num(on.length - 40)} more</p>` : ''}`;
    H.openDrawer(`The module kit · ${ROOMS.find(([k]) => k === K.set)[1]} · ${LNAME[t]}`, p.label, body, true);
    const dw = $('#dwBody');
    if (p.lead) { const c3 = await C3(); await c3.panel($('#kcanvas'), p.lead, { layer: t }); }
    dw.onclick = (e) => { const r = e.target.closest('[data-mod2]'); if (r) moduleDrawer(Number(r.dataset.mod2)); const cb = e.target.closest('[data-cmp]'); if (cb) { const [k2, ...rest] = cb.dataset.cmp.split('|'); toggleSel(k2, rest.join('|')); } };
  }
  // ---------- a module: its three parts, its outcome and where it goes
  async function moduleDrawer(id) {
    const x = MODS[K.set].modules.find((y) => y.id === id), NM = MODS[K.set].names, o = V.outcomes[id];
    const st = (t, k) => { const p = V.parts[t].find((y) => y.key === k); const miss = o[1].split(',').includes(t); return `<dt>${t === 'structure' ? 'Structure' : t === 'inner' ? 'Inner set' : 'Facade'}</dt><dd>${ESC(NM[k] ?? k)} ${miss ? chip('disc', 'Out') : chip('keep', p ? PST[p.status][1] : 'In the kit, for another room')}</dd>`; };
    const body = `<div class="bnote">${chip(...OUT[o[0]])} ${o[3] ? `${o[0] === 'same' ? 'Folds into' : 'Nearest configuration:'} <b>${ESC(o[3])}</b>${o[4] && o[0] === 'out' ? ` (${ESC(o[4])})` : ''}.` : ''} ${o[0] === 'preset' ? 'Its parts are in the kit and it is one of its structure\'s most chosen: it keeps its code.' : o[0] === 'buildable' ? 'Its parts are in the kit, so it can still be put together; it is not a configuration.' : o[0] === 'out' ? 'A part it needs is not in the kit.' : ''}</div>
      <div class="merge">${card(x.id, x.code, 'this module')}${o[2] ? `<span class="arrow" aria-hidden="true">→</span>${card(o[2], o[3], o[0] === 'same' ? 'the configuration' : 'nearest configuration')}` : ''}</div>
      <h4>Its parts</h4><dl class="facts">${st('structure', x.s)}${st('inner', x.i)}${st('facade', x.f)}</dl>
      <h4>Use, R2P quotes of the 12 months</h4><dl class="facts"><dt>Homes</dt><dd>${num(x.homes)}</dd><dt>Pieces</dt><dd>${qn(x.pieces)}</dd><dt>Materials at buying cost</dt><dd>${money(x.cost)}</dd></dl>
      <p><button type="button" class="btn" id="kfull">Open the full record</button> <button type="button" class="btn" data-mv="${x.id}">The module view: its year on R2P quotes</button></p>`;
    H.openDrawer(`The module kit · ${ROOMS.find(([k]) => k === K.set)[1]} · a module`, `${x.code} · ${x.name ?? ''}`, `<h4>The call</h4>${callBtns(id)}<p class="small muted">Take it apart, see its mesh and drilled holes, or isolate its structure, inner set or facade. ${cmpBtn('module', String(id))}</p><div id="kcanvas"></div><h4>In 2D</h4><div class="vis2d" data-views="${id}"></div>${body}`, true);
    const dw = $('#dwBody');
    const c3 = await C3(); await c3.panel($('#kcanvas'), id, { layer: 'all' });
    views2d(dw); thumbs(dw, 120);
    dw.onclick = async (e) => { if (await onCall(e)) return; const cb = e.target.closest('[data-cmp]'); if (cb) { const [k2, ...rest] = cb.dataset.cmp.split('|'); toggleSel(k2, rest.join('|')); } };
    $('#kfull').onclick = () => window.Modules?.openModule(x.id, K.set, H);
  }

  async function render(id, m, helpers) {
    H = helpers;
    // the first time: the saved lines, if any, and the final calls recorded
    if (!INIT) {
      const [sum, st] = await Promise.all([fetch('/api/kit?summary=1').then((r) => r.json()), fetch('/api/state').then((r) => r.json())]);
      ST = st; INIT = true;
      if (sum.lines?.saved) { SAVED = toK(sum.lines.used); SAVEDAT = `by ${sum.lines.saved.by}, ${sum.lines.saved.at.slice(0, 10)}`; Object.assign(K, SAVED); }
    }
    m.innerHTML = `<div class="crumb">3. The module kit</div><h2 class="pg">The module kit</h2>
      <p class="lede">Every cabinet is one structure, one inner set and one facade. The structure is the box; the inner set is what sits inside it; the facade is the complete front, shutters and drawers with their boxes. The kit keeps the structures, inner sets and facades that carry what homes chose on the R2P quotes of the 12 months, and today's modules become configurations put together from it. The lines below are the platform's to start with: move them to see what stays and what goes, and save your own; every structure, inner set, facade and module opens in 3D and 2D; compare two or three side by side; and set the call on each module.</p>
      ${controls()}<div id="kitres"><p class="sub">Working it out…</p></div>`;
    const t = () => { clearTimeout(render.t); render.t = setTimeout(() => run(m), 250); };
    for (const [id2, k, f] of [['ksl', 'sl', (v) => `${v}%`], ['kil', 'il', (v) => `${v}%`], ['kfl', 'fl', (v) => `${v}%`], ['kb', 'b', (v) => `${v}%`], ['kps', 'ps', (v) => `${v}%`], ['kpm', 'pm', capName]]) {
      $(`#${id2}`).oninput = (e) => { K[k] = Number(e.target.value); $(`#${id2}v`).textContent = f(K[k]); t(); };
    }
    $('#kbasis').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; K.basis = b.dataset.k; m.querySelectorAll('#kbasis button').forEach((x) => x.setAttribute('aria-pressed', x === b)); t(); };
    $('#kroom').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; Object.assign(K, { set: b.dataset.k, out: 'all', q: '', more: 100, pmore: 60 }); m.querySelectorAll('#kroom button').forEach((x) => x.setAttribute('aria-pressed', x === b)); run(m); };
    const post = async (vals) => { const r = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cat: 'lines', lines: { which: 'kit', values: vals } }) }); if (!r.ok) { $('#kitst').textContent = (await r.json()).error; return null; } return r.json(); };
    $('#ksave').onclick = async () => { const s2 = await post(values()); if (s2) { SAVED = { ...K }; SAVEDAT = `by ${s2.lines.kit.by}, ${s2.lines.kit.at.slice(0, 10)}`; render(id, m, helpers); } };
    const kb = $('#kback'); if (kb) kb.onclick = () => { Object.assign(K, SAVED); render(id, m, helpers); };
    $('#kreset').onclick = async () => { if (SAVED && !(await post(null))) return; SAVED = null; SAVEDAT = null; Object.assign(K, DEF); render(id, m, helpers); };
    run(m).catch((e) => { $('#kitres').innerHTML = `<p class="sub">${ESC(e.message)}</p>`; });
  }

  window.Kit = { owns: (id) => id === 'kit', render };
})();
