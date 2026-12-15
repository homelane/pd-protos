// Project Atom: base units, bundled by look (PD, 3 Dec 2026: "add all of these modules and base models on the page, and
// also bundle the modules that look similar together"; then "make them in 3Ds or keep the 3Ds ready in the same flow.
// Also, utilisation for each of these units across the homes we've done R2Ps for").
// Every live kitchen base unit in the catalogue Atom holds, HomeLane and DesignCafe, from /api/base-units
// (src/baseunits.mjs: the look from Module Analytics' construction, src/looks.mjs; the use on last year's R2P quotes).
// Each unit in 3D, its picture made ahead (scripts/base-units-3d.mjs), else drawn here from the one 3D canvas; or drawn
// from the front (Module Analytics' draw.js); any unit opens the one module view. Two views: by look, or every unit by
// its use. A look is a bundle to see, not a call to merge: the Category team makes every switch. Reads only.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
  const pc = (x) => (!x ? '0%' : x >= 0.995 ? '100%' : x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.001 ? `${(x * 100).toFixed(1)}%` : '<0.1%');
  const PAGES = [['base-units', 'Base units, by look']];
  const GRIPS = [['Handle', 'Handle'], ['G-profile', 'G-profile'], ['Gola', 'Gola'], ['None', 'No front']];
  const S = { view: 'looks', pic: '3d', brand: 'all', grip: 'all', q: '', open: new Set(), first: true, sort: 'homes', dir: -1, n: 200, dmode: 'set', ms: { hand: true, grip: true, use: true, brand: false, build: false, target: 1 } };
  let D = null, U = null, PICS = null, OPENS = null, BOXES = null, DT = null, CA = null, H = null, LASTC = null, MS = null, HOMES = null, DRAW = new Map();

  async function load() {
    if (D) return;
    const r = await fetch('/api/base-units'), d = await r.json();
    if (!r.ok) throw new Error(d.error ?? 'could not load the base units');
    D = d; U = new Map(d.units.map((u) => [u.id, u])); PICS = new Set(d.pics); OPENS = new Set(d.opens ?? []); BOXES = new Set(d.boxes ?? []);
    D.byKey = new Map(d.looks.map((g) => [g.key, g]));
    // the most used units in detail (src/details.mjs), and the units by carcass with the rules (src/carcass.mjs), if built
    [DT, CA] = await Promise.all(['/api/base-units/detail', '/api/base-units/carcass'].map((u) => fetch(u).then((x) => (x.ok ? x.json() : null)).catch(() => null)));
  }
  // the front drawings, fetched when first shown
  async function drawings(ids) {
    const want = [...new Set(ids)].filter((id) => !DRAW.has(id));
    for (let i = 0; i < want.length; i += 300) {
      const part = want.slice(i, i + 300), d = await fetch(`/api/draw?ids=${part.join(',')}`).then((x) => (x.ok ? x.json() : {})).catch(() => ({}));
      for (const id of part) DRAW.set(id, d[id] ?? null);
    }
  }
  const front = (id, box) => { const c = DRAW.get(id); return c && window.drawModule ? window.drawModule(c, { box, only: 'front' }) : '<span class="nodraw">no drawing</span>'; };
  const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';
  /** a unit's picture: its 3D picture made ahead (closed, with the one taken apart over it on hover; or taken apart), else
   *  one drawn here; or its front */
  const pic = (id, box = 96, kind = S.pic) => {
    if (kind === 'front') return `<span class="bufront" data-fr="${id}"></span>`;
    if (kind === 'open' && OPENS.has(id)) return `<img class="bu3d" data-id="${id}" src="/api/base-units/3d/${id}-open.png" alt="" loading="lazy">`;
    if (PICS.has(id)) return `<img class="bu3d" data-id="${id}" src="/api/base-units/3d/${id}.png" alt="" loading="lazy">${OPENS.has(id) ? `<img class="bu3d buopen" data-open="/api/base-units/3d/${id}-open.png" alt="" src="${BLANK}">` : ''}`;
    return U.get(id)?.has3d ? `<img class="bu3d" data-mvsnap="${id}" alt="" src="${BLANK}">` : '<span class="nopic">no 3D yet</span>';
  };
  async function fill(root) {
    const els = [...root.querySelectorAll('[data-fr]')];
    if (els.length) { await drawings(els.map((el) => Number(el.dataset.fr))); for (const el of els) el.innerHTML = front(Number(el.dataset.fr), Number(el.dataset.box ?? 96)); }
    // a picture that will not load is drawn here instead
    for (const img of root.querySelectorAll('img.bu3d[data-id]')) img.addEventListener('error', () => { const id = img.dataset.id; img.removeAttribute('data-id'); img.dataset.mvsnap = id; img.src = BLANK; window.ModuleView?.thumbs(img.parentElement); }, { once: true });
    // the picture taken apart, fetched the first time a unit is hovered
    for (const img of root.querySelectorAll('img.buopen[data-open]')) (img.closest('.bucard, .bulead, tr') ?? img.parentElement).addEventListener('mouseenter', () => { if (img.dataset.open) { img.src = img.dataset.open; delete img.dataset.open; } }, { once: true });
    window.ModuleView?.thumbs(root);
  }

  const isHL = (u) => u.brand === 'HL';
  const own = (u) => (isHL(u) ? u.homes.HL : u.homes.DC), all = (u) => u.homes.HL + u.homes.DC;
  const brandTag = (u) => `<span class="tg tg-${isHL(u) ? 'h' : 'd'}">${ESC(u.brand)}</span>`;
  const shows = (u) => {
    if (S.brand !== 'all' && (S.brand === 'HL') !== isHL(u)) return false;
    if (S.grip !== 'all' && u.grip !== S.grip) return false;
    const q = S.q.trim().toLowerCase();
    return !q || `${u.code} ${u.name} ${u.type ?? ''} ${u.construction ?? ''}`.toLowerCase().includes(q);
  };
  const split2 = (us) => { const h = us.filter(isHL).length; return `HomeLane ${num(h)}, DesignCafe ${num(us.length - h)}`; };
  const notes = (u) => [u.pullout && 'pull-out', u.semi && 'semi-modular', u.nbb && 'no bottom, no back'].filter(Boolean);
  const bar = (x, max) => `<span class="pbar"><span style="width:${Math.min(100, Math.round((100 * x) / Math.max(max, 1e-9)))}%"></span></span>`;
  const useLine = (u) => (all(u) ? `<b>${num(all(u))}</b> homes · ${pc(u.share)} of ${isHL(u) ? 'HomeLane' : 'DesignCafe'}'s R2P · ${num(u.pieces)} pieces` : '<span class="muted">in no R2P home last year</span>');
  // the minimum set at the rules set on its view (PD, 3 Dec 2026: "shortlist these units and move them up as kept. The rest,
  // move them down as not kept. Use the same family structure"): in each look the units kept first, the rest after, each
  // with the kept unit that stands in for it
  let KS = null, KSK = '';
  function keepState() {
    if (!MS || !HOMES) return null;
    const k = JSON.stringify(S.ms); if (KSK === k) return KS;
    const r = MS.minimumSet(D.units, HOMES, S.ms), id = (i) => D.units[i].id;
    KS = { kept: new Set(r.keep.map(id)), by: new Map([...r.standIn].map(([i, j]) => [id(i), D.units[j]])), dropped: new Map(r.dropped.flatMap((g) => g.units.map((i) => [id(i), g.homes.HL + g.homes.DC]))), n: r.keep.length, served: r.served, homes: r.homes };
    KSK = k; return KS;
  }
  const kept = (u) => !!keepState()?.kept.has(u.id);
  const keptWhy = (u) => { const k = keepState(), b = k?.by.get(u.id); return b ? `${b.code} stands in for it` : k?.dropped.has(u.id) ? `left out: its group serves ${num(k.dropped.get(u.id))} homes` : 'no home used its group last year'; };
  const status = (u) => (!keepState() ? '' : kept(u) ? '<span class="kst kept">Kept</span>' : `<span class="kst">Not kept</span><span class="small muted">${ESC(keptWhy(u))}</span>`);
  const card = (u) => `<button type="button" class="bucard${keepState() && !kept(u) ? ' nk' : ''}" data-mv="${u.id}" data-mv-crumb="Base units, by look" title="Open ${ESC(u.code)}: 3D, sizes, what it carries">
      <span class="bufig">${pic(u.id)}</span>
      <span class="bucap"><span><b>${ESC(u.code)}</b> ${brandTag(u)}</span>${status(u)}<span class="muted">${ESC(u.name)}</span>
        <span class="small">${useLine(u)}</span>${all(u) ? bar(u.share, 0.25) : ''}
        ${notes(u).length ? `<span class="small muted">${ESC(notes(u).join(', '))}</span>` : ''}</span></button>`;
  function body(us) {
    const k = keepState(); if (!k) return byGrip(us);
    const a = us.filter(kept).sort((x, y) => all(y) - all(x)), b = us.filter((u) => !kept(u));
    return `${a.length ? `<h4 class="buset kept">Kept <span>${num(a.length)}</span></h4>${byGrip(a)}` : '<p class="small muted">No unit of this look is kept.</p>'}${b.length ? `<h4 class="buset">Not kept <span>${num(b.length)}</span></h4>${byGrip(b)}` : ''}`;
  }
  function byGrip(us) {
    return GRIPS.map(([gk, gl]) => {
      const xs = us.filter((u) => u.grip === gk); if (!xs.length) return '';
      const used = xs.filter(all).length;
      return `<h4 class="bugrip">${ESC(gl)} <span class="muted small">${num(xs.length)}: ${split2(xs)} · ${num(used)} used last year</span></h4><div class="bugrid">${xs.map(card).join('')}</div>`;
    }).join('');
  }
  const lookShare = (g, us) => {
    const hl = us.some(isHL), dc = us.some((u) => !isHL(u));
    const parts = [hl && `HomeLane ${num(g.homes.HL)} (${pc(g.share.HL)})`, dc && `DesignCafe ${num(g.homes.DC)} (${pc(g.share.DC)})`].filter(Boolean).join(', ');
    return `In <b>${num((hl ? g.homes.HL : 0) + (dc ? g.homes.DC : 0))}</b> R2P homes: ${parts}`;
  };
  function look(g) {
    const us = g.units.map((id) => U.get(id)).filter(shows); if (!us.length) return '';
    const ks = us.filter(kept), lead = ks.sort((a, b) => all(b) - all(a))[0] ?? us[0], used = us.filter(all).length, pieces = us.reduce((s, u) => s + u.pieces, 0);
    const hl = us.filter(isHL).length, both = hl && hl < us.length;
    const grips = GRIPS.map(([gk, gl]) => [gl, us.filter((u) => u.grip === gk).length]).filter(([, n]) => n).map(([gl, n]) => `${gl} ${num(n)}`).join(' · ');
    const open = S.open.has(g.key);
    return `<details class="bulook" data-k="${ESC(g.key)}"${open ? ' open' : ''}><summary>
        <span class="buhead">
          <span class="bulead" data-mv="${lead.id}" title="Open ${ESC(lead.code)}">${pic(lead.id, 120, '3d')}</span>
          <span class="bulead2" data-mv="${lead.id}" title="${ESC(lead.code)} from the front"><span class="bufront" data-fr="${lead.id}" data-box="110"></span></span>
          <span class="butxt"><span class="bun">Look ${g.n}${keepState() ? ` <span class="kst${ks.length ? ' kept' : ''}">${ks.length ? `${num(ks.length)} kept` : 'nothing kept'}</span>` : ''}</span><b>${ESC(g.label)}</b>
            <span><b>${num(us.length)}</b> base unit${us.length === 1 ? '' : 's'}: ${split2(us)}${both ? ' <span class="st st-ok">both brands</span>' : ''}</span>
            <span>${lookShare(g, us)} ${bar(g.share.all, 1)}</span>
            <span class="small muted">${num(used)} of its units used last year · ${num(pieces)} pieces · ${ks.length ? `kept: ${ESC(ks.slice(0, 4).map((u) => u.code).join(', '))}${ks.length > 4 ? ` and ${num(ks.length - 4)} more` : ''}` : `most used: ${ESC(lead.code)}`}</span>
            <span class="small muted">${grips}</span></span>
        </span></summary>
        <div class="bubody">${open ? body(us) : ''}</div></details>`;
  }

  // ---------- every unit, by its use
  const COLS = [['code', 'Unit', (u) => u.code], ['brand', 'Brand', (u) => u.brand], ['look', 'Look', (u) => D.byKey.get(u.look)?.n ?? 999], ['grip', 'Opens by', (u) => u.grip],
    ['homes', 'R2P homes', all], ['share', "Share of its brand's R2P homes", (u) => u.share], ['pieces', 'Pieces', (u) => u.pieces], ['kept', 'In the set', (u) => (kept(u) ? 0 : 1)]];
  function table(us) {
    const col = COLS.find(([k]) => k === S.sort) ?? COLS[4], f = col[2];
    // the units kept first, then the rest, each part in the order asked for
    const rows = [...us].sort((a, b) => { const x = f(a), y = f(b); return (keepState() ? kept(b) - kept(a) : 0) || (typeof x === 'string' ? x.localeCompare(y) : x - y) * S.dir || all(b) - all(a); });
    const max = Math.max(...rows.map((u) => u.share), 1e-9);
    return `<div class="tw"><table class="butab"><thead><tr><th></th>${COLS.map(([k, l]) => `<th${['homes', 'share', 'pieces'].includes(k) ? ' class="n"' : ''}><button type="button" class="sortb" data-sort="${k}">${l}${S.sort === k ? (S.dir < 0 ? ' ▾' : ' ▴') : ''}</button></th>`).join('')}</tr></thead><tbody>
      ${rows.slice(0, S.n).map((u) => { const g = D.byKey.get(u.look); return `<tr class="click" data-mv="${u.id}" data-mv-crumb="Base units, by use"><td class="buthumb">${pic(u.id)}</td><td><b>${ESC(u.code)}</b><div class="why">${ESC(u.name)}</div></td><td>${brandTag(u)}</td><td class="small">Look ${g?.n ?? ''}<div class="why">${ESC(g?.label ?? '')}</div></td><td>${ESC(GRIPS.find(([k]) => k === u.grip)?.[1] ?? u.grip)}</td><td class="n"><b>${num(all(u))}</b></td><td class="n">${pc(u.share)} ${bar(u.share, max)}</td><td class="n">${num(u.pieces)}</td><td class="small">${keepState() ? (kept(u) ? '<span class="kst kept">Kept</span>' : `<span class="kst">Not kept</span><div class="why">${ESC(keptWhy(u))}</div>`) : ''}</td></tr>`; }).join('')}
      </tbody></table></div>${rows.length > S.n ? `<p><button type="button" class="btn small" id="bumore">Show all ${num(rows.length)}</button></p>` : ''}`;
  }

  // ---------- the most used units in detail (PD, 3 Dec 2026: "the runner or the channel ... the hinge ... the pattern of the
  // drill and everything else ... what similarities there are and what differences ... the kind of variations that we'll
  // have to maintain"): each panel role a row, each unit a column, each panel's drill sheet in its cell; the same letter in
  // a row is the same drilling, hole for hole from the panel's nearest edges
  const HOLEC = { 'joint cam': '#d2452f', 'joint bolt': '#e8875f', dowel: '#2f6fd2', 'hinge cup': '#7b2fd2', 'hinge plate': '#b67be8', 'shelf pin': '#2f9a4a', runner: '#d28a2f', handle: '#333333' };
  const UPRIGHT = /^(Side panel|Door|Drawer front|Pull-out front|Back)/;
  const LETTER = ['#dff0e6', '#fde9c8', '#dbe7f7', '#f7dde0', '#e9e1f7', '#e2f2f3', '#f1ecd9', '#ececec'];
  /** a panel's face as drawn, its holes where they are (each end-bored hole a square on its edge) */
  function sheet(p, px = 110) {
    if (!p?.length || !p.width) return '<span class="muted small">no holes</span>';
    const up = UPRIGHT.test(p.role), L = p.length, W = p.width, s = px / Math.max(L, W), pad = 4;
    const w = (up ? W : L) * s, h = (up ? L : W) * s;
    const at = (a, b) => (up ? [pad + b * s, pad + (L - a) * s] : [pad + a * s, pad + b * s]);
    const marks = p.ops.map(([pur, face, a, b, dia, depth]) => {
      const [x, y] = at(a, b), c = HOLEC[pur] ?? '#c00', t = `<title>${ESC(pur)}, ${ESC(face)}: ${num(a)} x ${num(b)} mm, ${num(dia)} mm across, ${num(depth)} mm deep</title>`;
      return /end/.test(face) ? `<rect x="${(x - 2).toFixed(1)}" y="${(y - 2).toFixed(1)}" width="4" height="4" fill="${c}">${t}</rect>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.max((dia / 2) * s, 1.5).toFixed(1)}" fill="${c}" fill-opacity=".85">${t}</circle>`;
    }).join('');
    return `<svg class="dsheet" viewBox="0 0 ${(w + pad * 2).toFixed(0)} ${(h + pad * 2).toFixed(0)}" width="${(w + pad * 2).toFixed(0)}" height="${(h + pad * 2).toFixed(0)}" role="img" aria-label="${ESC(p.name)} drilling"><rect x="${pad}" y="${pad}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" class="dpanel"/>${marks}</svg>`;
  }
  const holeWords = (pattern) => { if (!pattern) return 'no holes'; const c = {}; for (const h of pattern.split('|')) { const k = h.split(':')[0]; c[k] = (c[k] ?? 0) + 1; } return Object.entries(c).map(([k, n]) => `${n} ${k}`).join(', '); };
  // the drillings each panel role takes across a set of units, the most shared first, lettered A, B ... Z, AA ...
  const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : letter(Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26)));
  const ROLE_ORDER = ['Side panel, left', 'Side panel, right', 'Bottom', 'Top', 'Top rail, rear', 'Top rail, front', 'Back', 'Door', 'Door, left', 'Door, right', 'Drawer front', 'Pull-out front'];
  function compare(us) {
    return ROLE_ORDER.map((role) => {
      const by = new Map();
      for (const u of us) for (const p of u.panels.filter((x) => x.role === role)) { if (!by.has(p.pattern)) by.set(p.pattern, []); if (!by.get(p.pattern).includes(u)) by.get(p.pattern).push(u); }
      const patterns = [...by.entries()].sort((a, b) => b[1].length - a[1].length).map(([pattern, units], i) => ({ letter: letter(i), pattern, units }));
      return { role, patterns, units: new Set(patterns.flatMap((p) => p.units)).size };
    }).filter((r) => r.units);
  }
  const hwLine = (u) => [u.hinges ? `${u.hinges} hinges` : '', u.runners ? `${u.runners} pairs of runners` : '', u.drawerSystem ? u.drawerSystem.replace(/^Drawer side /, 'drawer sides ') : '', u.handle ?? '', u.channel.length ? 'handleless channel' : ''].filter(Boolean);
  const chipOf = (p, i) => `<span class="dlet" style="background:${LETTER[i % LETTER.length]}">${p.letter}</span>`;
  const codeChip = (u) => `<span class="dcode" data-mv="${u.id}" data-mv-crumb="Base units in detail" title="Open ${ESC(u.code)} in 3D">${ESC(u.code)}</span>`;
  function detailView() {
    const all = DT.units.filter((u) => !u.missing), top = new Set(DT.top ?? []), setMode = DT.set === 'minimum' && S.dmode !== 'top';
    const us = setMode ? all : all.filter((u) => !top.size || top.has(u.id)), C = compare(us); LASTC = C;
    const hw = new Map(); for (const u of us) { const k = hwLine(u).join(' · ') || 'no hinge, runner or handle'; hw.set(k, [...(hw.get(k) ?? []), u]); }
    const modes = DT.set === 'minimum' ? `<div class="seg" data-f="dmode"><button type="button" data-v="set" aria-pressed="${setMode}">The minimum set: ${num(all.length)} units, by drilling</button><button type="button" data-v="top" aria-pressed="${!setMode}">The ${num(top.size)} most used, side by side</button></div>` : '';
    const intro = `<div class="dintro">${modes}<p>${setMode ? `The <b>${num(us.length)} base units the minimum set keeps</b> (at its starting rules: the same look, use and way of opening stand in for each other; every home served), with the units over ${num(DT.min)} pieces: for each panel, <b>the drillings it takes across them</b>, the most shared first, and the hardware sets. These are the variations the configurator would maintain.` : `The <b>${num(us.length)} base units</b> with more than ${num(DT.min)} pieces on last year's R2P quotes, side by side.`} Each panel's drill pattern, and the hardware drawn where its holes are (each hinge's cup in the door, its arm and mounting plate on the side panel; each drawer's runners, the cabinet member on the side panel and the drawer member that slides out with the drawer). <b>The same letter is the same drilling</b>, hole for hole, each hole measured from the panel's nearest edges, so a 600 and a 900 panel drilled alike read alike. Click a sheet for its holes, a unit for its 3D (Drilled holes shows them; Fly by opens it with its hardware).</p>
        <div class="dkpis">${C.filter((r) => r.units > 1).map((r) => `<div><b>${num(r.patterns.length)}</b><span>${ESC(r.role.toLowerCase())} drilling${r.patterns.length === 1 ? '' : 's'} across ${num(r.units)} units</span></div>`).join('')}<div><b>${num(hw.size)}</b><span>hardware sets across ${num(us.length)} units</span></div></div>
        <p class="small muted">${DT.notes.map(ESC).join(' ')} ${(() => { const g = us.filter((u) => u.gaps.length); return g.length ? `A pull-out has no runner holes in the drilling, so no runner is drawn (${num(g.length)} unit${g.length === 1 ? '' : 's'}).` : ''; })()}</p>
        <div class="dkey">${Object.entries(HOLEC).map(([k, c]) => `<span><i style="background:${c}"></i>${ESC(k)}</span>`).join('')}<span><i class="sq"></i>bored into an end</span></div></div>`;
    if (setMode) {
      return `${intro}${C.map((r, ri) => `<details class="drole"${ri < 2 ? ' open' : ''}><summary><b>${ESC(r.role)}</b> <span class="muted small">${num(r.patterns.length)} drilling${r.patterns.length === 1 ? '' : 's'} across ${num(r.units)} units; the most shared, ${r.patterns[0].letter}, on ${num(r.patterns[0].units.length)}</span></summary>
          <div class="dpats">${r.patterns.map((p, i) => { const twin = r.patterns.find((x) => x !== p && holeWords(x.pattern) === holeWords(p.pattern)); return `<div class="dpat"><button type="button" class="dcell" data-dsheet="${p.units[0].id}|${ESC(r.role)}">${sheet(p.units[0].panels.find((x) => x.role === r.role))}</button>
            <span>${chipOf(p, i)} <span class="small muted">${ESC(holeWords(p.pattern))}</span></span>${twin ? `<span class="small">the same holes as ${twin.letter}, at other places</span>` : ''}
            <span class="small"><b>${num(p.units.length)}</b> unit${p.units.length === 1 ? '' : 's'}</span><span class="dcodes">${p.units.slice(0, 12).map(codeChip).join('')}${p.units.length > 12 ? `<span class="muted small">and ${num(p.units.length - 12)} more</span>` : ''}</span></div>`; }).join('')}</div></details>`).join('')}
        <h3 class="sec">Hardware sets</h3><div class="tw"><table><thead><tr><th>Hinges, runners, drawer system, handle</th><th class="n">Units</th><th>Which</th></tr></thead><tbody>${[...hw].sort((a, b) => b[1].length - a[1].length).map(([k, v]) => `<tr><td>${ESC(k)}</td><td class="n">${num(v.length)}</td><td class="dcodes">${v.slice(0, 16).map(codeChip).join('')}${v.length > 16 ? `<span class="muted small">and ${num(v.length - 16)} more</span>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
    }
    const letterOf = new Map(); C.forEach((r) => r.patterns.forEach((p, i) => p.units.forEach((u) => letterOf.set(`${r.role}|${u.id}`, [p, i]))));
    return `${intro}
      <div class="tw"><table class="dtab"><thead><tr><th></th>${us.map((u) => `<th><button type="button" class="dhead" data-mv="${u.id}" data-mv-crumb="Base units in detail" title="Open ${ESC(u.code)} in 3D"><img src="/api/base-units/3d/${u.id}-detail.png" alt="" loading="lazy"><b>${ESC(u.code)}</b> <span class="tg tg-${u.brand === 'HL' ? 'h' : 'd'}">${ESC(u.brand)}</span><span class="why">${ESC(u.kind)} · ${ESC(u.grip)} · ${num(u.pieces)} pieces</span></button></th>`).join('')}</tr></thead><tbody>
        <tr><th>Hardware</th>${us.map((u) => `<td class="small">${hwLine(u).map(ESC).join('<br>') || '<span class="muted">none</span>'}${u.gaps.length ? `<div class="kmiss">no runner drawn: none in the drilling</div>` : ''}</td>`).join('')}</tr>
        ${C.map((r) => `<tr><th>${ESC(r.role)}<div class="why">${num(r.patterns.length)} drilling${r.patterns.length === 1 ? '' : 's'}</div></th>${us.map((u) => {
          const ps = u.panels.filter((p) => p.role === r.role); if (!ps.length) return '<td class="muted small">none</td>';
          const [p, i] = letterOf.get(`${r.role}|${u.id}`) ?? [];
          const twin = p ? r.patterns.find((x) => x !== p && holeWords(x.pattern) === holeWords(p.pattern)) : null;
          return `<td><button type="button" class="dcell" data-dsheet="${u.id}|${ESC(r.role)}">${sheet(ps[0])}<span>${p ? chipOf(p, i) : ''} <span class="small muted">${ESC(holeWords(ps[0].pattern))}</span></span>${twin ? `<span class="small">the same holes as ${twin.letter}, at other places</span>` : ''}</button></td>`;
        }).join('')}</tr>`).join('')}
      </tbody></table></div>`;
  }
  function sheetDrawer(key) {
    const [id, role] = key.split('|'), u = DT.units.find((x) => String(x.id) === id), p = u?.panels.find((x) => x.role === role); if (!p || !H?.openDrawer) return;
    const r = (LASTC ?? []).find((x) => x.role === role), pat = r?.patterns.find((x) => x.units.some((y) => y.id === u.id)), shown = r ? r.units : DT.units.length;
    const same = pat ? pat.units.filter((x) => x.id !== u.id).map((x) => x.code) : [];
    H.openDrawer(`${u.code} · drill sheet`, `${role}: ${p.name}`, `<p class="small">${num(p.length)} x ${num(p.width)} x ${num(p.thickness)} mm · ${ESC(holeWords(p.pattern))}. ${pat ? `Drilling ${pat.letter}${same.length ? `, the same on ${same.slice(0, 40).map(ESC).join(', ')}${same.length > 40 ? ` and ${num(same.length - 40)} more` : ''}` : `, on this unit only of the ${num(shown)}`}.` : ''}</p>
      <div class="dbig">${sheet(p, 520)}</div>
      <div class="tw"><table><thead><tr><th>Hole</th><th>Face</th><th class="n">Along</th><th class="n">Across</th><th class="n">Across, mm</th><th class="n">Deep, mm</th></tr></thead><tbody>${p.ops.map(([pur, face, a, b, dia, depth]) => `<tr><td><i class="ddot" style="background:${HOLEC[pur] ?? '#c00'}"></i>${ESC(pur)}</td><td>${ESC(face)}</td><td class="n">${num(a)}</td><td class="n">${num(b)}</td><td class="n">${num(dia)}</td><td class="n">${num(depth)}</td></tr>`).join('')}</tbody></table></div>
      <p class="small muted">Along is from the panel's ${UPRIGHT.test(role) ? 'bottom' : 'first'} end, across from its ${/Side panel/.test(role) ? 'back' : 'first'} edge. ${DT.notes.map(ESC).join(' ')}</p>`, true);
  }

  // ---------- the minimum set (PD, 3 Dec 2026: "make a choice, saying that, out of all of these units, this is the minimum
  // set that we should continue with in our configurator (so that we can pretty much serve every home that we want to
  // serve) ... this gives us a visual experience of it"): src/minset.mjs run here on every R2P home's base units, its
  // rules switched on the page; each unit kept, what it stands in for, the groups left out and the homes they cost
  async function ensureMin() {
    if (!MS) MS = await import('/minset.mjs');
    if (!HOMES) { const r = await fetch('/api/base-units/homes'), d = await r.json(); if (!r.ok) throw new Error(d.error ?? 'could not load the homes'); HOMES = d.homes; }
  }
  const TARGETS = [[1, 'Every home'], [0.999, '99.9%'], [0.995, '99.5%'], [0.99, '99%'], [0.98, '98%']];
  const SWITCHES = [['hand', 'left and right hand (a left blind corner is not a right one)'], ['grip', 'how it opens (handle, G-profile, Gola)'], ['use', 'what it is for (sink, hob, cylinder, pull-out ...)'], ['brand', 'the brand'], ['build', 'how the box is built (modular, semi-modular, Doowup)']];
  const groupLabel = (key) => { const [look, use, grip, brand, build, hand] = key.split('|'); return [D.byKey.get(look)?.label ?? look, use, grip === 'None' ? 'no front' : grip, brand && (brand === 'HL' ? 'HomeLane' : 'DesignCafe'), build, hand && (hand === 'L' ? 'left hand' : 'right hand')].filter(Boolean).join(' · '); };
  const thumb = (u) => (PICS.has(u.id) ? `<img class="msth" src="/api/base-units/3d/${u.id}.png" alt="" loading="lazy" data-mv="${u.id}" data-mv-crumb="The minimum set" title="${ESC(u.code)}: ${num(all(u))} homes">` : `<span class="dcode" data-mv="${u.id}" data-mv-crumb="The minimum set">${ESC(u.code)}</span>`);
  function minimumView() {
    const us = D.units, r = MS.minimumSet(us, HOMES, S.ms), keep = r.keep.map((i) => us[i]);
    const by = new Map(); for (const [i, j] of r.standIn) by.set(j, [...(by.get(j) ?? []), us[i]]);
    const nth = new Map(); for (const g of r.keptGroups) g.kept.forEach((j, n) => nth.set(j, n));
    const lostUnits = r.dropped.reduce((t, g) => t + g.units.length, 0), atStart = Object.keys(MS.DEFAULTS).every((k) => S.ms[k] === MS.DEFAULTS[k]);
    const card = (i) => {
      const u = us[i], si = (by.get(i) ?? []).sort((a, b) => all(b) - all(a));
      return `<div class="mscard"><span class="bufig" data-mv="${u.id}" data-mv-crumb="The minimum set" title="Open ${ESC(u.code)} in 3D">${pic(u.id)}</span>
        <span class="bucap"><span><b>${ESC(u.code)}</b> ${brandTag(u)}</span><span class="muted">${ESC(u.name)}</span>
          <span class="small">${ESC(u.use)} · ${ESC(GRIPS.find(([k]) => k === u.grip)?.[1] ?? u.grip)} · ${ESC(u.build)}${u.w ? ` · ${num(u.w[0])} to ${num(u.w[1])} mm wide` : ''}</span>
          <span class="small">${useLine(u)}</span>${nth.get(i) ? '<span class="small kmiss">kept as well, for widths the first one is not made in</span>' : ''}
          ${si.length ? `<span class="small">stands in for <b>${num(si.length)}</b> unit${si.length === 1 ? '' : 's'}${si.some(all) ? `, ${num(si.filter(all).length)} of them used last year` : ''}</span><span class="msths">${si.slice(0, 8).map(thumb).join('')}${si.length > 8 ? `<span class="muted small">+${num(si.length - 8)}</span>` : ''}</span>` : ''}</span></div>`;
    };
    const looks = D.looks.map((g) => ({ g, ks: r.keep.filter((i) => us[i].look === g.key).sort((a, b) => all(us[b]) - all(us[a])) })).filter((x) => x.ks.length);
    const unused = r.keptGroups.length + r.dropped.length < r.groups ? us.filter((u, i) => !r.keep.includes(i) && !r.standIn.has(i) && !r.dropped.some((g) => g.units.includes(i))) : [];
    return `<div class="dintro"><p><b>The fewest base units that still serve the homes we take to R2P.</b> Units that do the same job for a home stand in for each other: the same look, and by default the same use, the same way of opening and the same hand (left or right), whichever brand they carry and however the box is built. In each group the unit most homes chose stays, and a second only where homes ordered widths the first is not made in. A home is served when every base unit it had at R2P last year has a stand-in kept. Switch what has to match, or how many homes to serve in full; the set follows.</p>
      <div class="msctl"><span class="small"><b>Keep apart by</b></span>${SWITCHES.map(([k, l]) => `<label class="small"><input type="checkbox" data-ms="${k}"${S.ms[k] ? ' checked' : ''}> ${ESC(l)}</label>`).join('')}</div>
      <div class="flt"><span class="small"><b>Serve in full</b></span><div class="seg" data-mt>${TARGETS.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${S.ms.target === v}">${l}</button>`).join('')}</div></div></div>
      ${(() => {
        // the two decisions the business makes (PD, 3 Dec 2026): may one brand's unit stand in for the other's, and one way of
        // building the box for another; each combination's count, at the target being tried, the rest of the switches as set
        const runs = [[false, false], [true, false], [false, true], [true, true]].map(([brand, build]) => ({ brand, build, n: brand === S.ms.brand && build === S.ms.build ? keep.length : MS.minimumSet(us, HOMES, { ...S.ms, brand, build }).keep.length }));
        const lab = (x) => (x.brand && x.build ? 'brands apart and builds apart' : x.brand ? 'brands apart' : x.build ? 'builds apart' : 'brands and builds stand in for each other');
        return `<div class="msdec"><span class="small"><b>The two decisions</b> (at ${ESC(TARGETS.find(([v]) => v === S.ms.target)?.[1].toLowerCase() ?? '')}, the other switches as set):</span>${runs.map((x) => `<button type="button" class="msdecb" data-dec="${x.brand ? 1 : 0}${x.build ? 1 : 0}" aria-pressed="${x.brand === S.ms.brand && x.build === S.ms.build}"><b>${num(x.n)}</b><span>${lab(x)}</span></button>`).join('')}</div>`;
      })()}
      <div class="kpis">
        <div class="kpi s"><div class="v">${num(keep.length)}</div><div class="l">base units kept, of ${num(us.length)}: ${split2(keep)}</div></div>
        <div class="kpi"><div class="v">${pc(r.served / Math.max(1, r.homes))}</div><div class="l">of ${num(r.homes)} R2P homes served in full: HomeLane ${num(r.servedBy.HL)} of ${num(D.withBase.HL)}, DesignCafe ${num(r.servedBy.DC)} of ${num(D.withBase.DC)}</div></div>
        <div class="kpi h"><div class="v">${num(r.standIn.size)}</div><div class="l">units a kept one stands in for</div></div>
        <div class="kpi"><div class="v">${num(r.unused)}</div><div class="l">units in groups no home used last year: no loss</div></div>
        ${r.dropped.length ? `<div class="kpi d"><div class="v">${num(lostUnits)}</div><div class="l">units in the ${num(r.dropped.length)} groups left out: ${num(r.homes - r.served)} homes not served in full</div></div>` : ''}
      </div>
      <p class="small muted">${num(r.kept)} groups kept, of the ${num(r.used)} groups homes used (${num(r.groups)} groups in all). Widths are checked against the sizes each unit is made in and the widths homes ordered most (the quotes' top sizes per unit). The set is a proposal to see, not a call: the Category team makes every switch. ${atStart ? `<a href="#" data-goview="detail">The kept set in detail: hardware and drillings</a>.` : 'The detail view shows the set at its starting rules.'}</p>
      ${looks.map(({ g, ks }) => `<section class="mslook"><h3 class="sec">Look ${g.n}: ${ESC(g.label)} <span class="muted small">${num(ks.length)} kept of ${num(g.units.length)}</span></h3><div class="msgrid">${ks.map(card).join('')}</div></section>`).join('')}
      ${r.dropped.length ? `<h3 class="sec">Left out to reach ${ESC(TARGETS.find(([v]) => v === S.ms.target)?.[1] ?? '')}</h3><div class="tw"><table><thead><tr><th>Group</th><th class="n">Units</th><th class="n">Homes that use it</th><th>Units in it</th></tr></thead><tbody>${r.dropped.sort((a, b) => b.homes.HL + b.homes.DC - (a.homes.HL + a.homes.DC)).map((g) => `<tr><td>${ESC(groupLabel(g.key))}</td><td class="n">${num(g.units.length)}</td><td class="n">${num(g.homes.HL + g.homes.DC)}<div class="why">HL ${num(g.homes.HL)} · DC ${num(g.homes.DC)}</div></td><td class="dcodes">${g.units.map((i) => us[i]).sort((a, b) => all(b) - all(a)).slice(0, 10).map(codeChip).join('')}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <details class="cut"><summary><b>${num(r.unused)} units no home used last year</b> <span class="muted small">left out with no loss</span></summary><div class="dcodes">${unused.map(codeChip).join('')}</div></details>`;
  }

  // ---------- by carcass, and the rules (PD, 4 Dec 2026: "Using the way we have built out the modules, can we put together
  // the rules file and do a carcase-level count? For the kitchen base units only"): src/carcass.mjs. A carcass type is the
  // box (sides, top, bottom, back); a rule is one front layout on one type, with the settings today's units take it in
  const tal = (xs, n = 6) => xs.slice(0, n).map(([k, v]) => `<span class="nw">${ESC(k)} <span class="muted">${num(v)}</span></span>`).join(' · ') + (xs.length > n ? ` · <span class="muted">and ${num(xs.length - n)} more</span>` : '');
  const mm = (r) => (!r ? '' : r[0] === r[1] ? `${num(r[0])}` : `${num(r[0])} to ${num(r[1])}`);
  const boxPic = (id) => (BOXES.has(id) ? `<img src="/api/base-units/3d/${id}-box.png" alt="" loading="lazy">` : pic(id, 220, '3d'));
  function carcassView() {
    const L = CA.levels, C = CA.combos, st = CA.steps, served = CA.served, of = CA.homes;
    const at = (n) => served[Math.min(n, served.length) - 1]?.homes ?? 0, usedN = L.types.used, pcs = (x) => `${(100 * x / Math.max(1, of)).toFixed(1)}%`;
    const step = (v, l, s, on) => `<div${on ? ' class="on"' : ''}><b>${num(v.n)}</b><span>${l}</span><small>${num(v.used)} used last year${s ? `. ${s}` : ''}</small></div>`;
    const ruleRow = (r) => {
      const lead = U.get(r.lead), codes = r.codes.map((id) => U.get(id)).filter(Boolean).sort((a, b) => all(b) - all(a));
      const hands = r.hand.filter(([k]) => k !== 'no hand');
      return `<tr><td><b>${ESC(r.id)}</b></td><td class="cclook"><span class="cclk" data-mv="${r.lead}" data-mv-crumb="By carcass" title="Open ${ESC(lead?.code ?? '')} in 3D">${PICS.has(r.lead) ? `<img src="/api/base-units/3d/${r.lead}.png" alt="" loading="lazy">` : ''}<span>${r.lookN ? `Look ${r.lookN}: ` : ''}<b>${ESC(r.label)}</b><span class="why">for ${tal(r.uses, 3)}</span></span></span></td>
        <td class="small ccst"><div><i>Opens by</i> ${tal(r.opening)}</div><div><i>Plinth</i> ${tal(r.plinth)}</div><div><i>Built</i> ${tal(r.build)}</div>${hands.length ? `<div><i>Hand</i> ${tal(hands)}</div>` : ''}</td>
        <td class="n">${mm(r.w)}<div class="why">most ordered: ${r.widths.slice(0, 3).map(([w]) => num(w)).join(', ') || 'none'}</div></td>
        <td class="n"><b>${num(r.codes.length)}</b><div class="why">${num(r.used)} used</div></td><td class="n"><b>${num(r.homes.all)}</b><div class="why">HL ${num(r.homes.HL)} · DC ${num(r.homes.DC)}</div></td>
        <td class="n">${r.kept ? `<span class="kst kept">${num(r.kept)}</span>` : '<span class="muted">0</span>'}</td><td class="n">${num(r.combos.today)}<div class="why">${num(r.combos.allowed)} if free</div></td>
        <td class="dcodes">${codes.slice(0, 6).map(codeChip).join('')}${codes.length > 6 ? `<span class="muted small">and ${num(codes.length - 6)} more</span>` : ''}</td></tr>`;
    };
    const card = (t, i) => {
      const lead = U.get(t.lead), rs = CA.rules.filter((r) => r.type === t.id);
      return `<section class="cctype${t.used ? '' : ' nu'}" id="cc-${t.id}"><div class="cchead">
          <span class="ccfig" data-mv="${t.lead}" data-mv-crumb="By carcass" title="${ESC(lead?.code ?? '')}: the box in focus">${boxPic(t.lead)}</span>
          <div class="cctxt"><span class="bun">${ESC(t.id)}${t.kept ? ` <span class="kst kept">${num(t.kept)} kept in the minimum set</span>` : ''}</span><h3>${ESC(t.name)}</h3><span class="muted">${ESC(t.describe)}</span>
            <span><b>${num(t.codes.length)}</b> codes, ${num(t.used)} used last year · in <b>${num(t.homes.all)}</b> R2P homes (HomeLane ${num(t.homes.HL)}, DesignCafe ${num(t.homes.DC)}) · <b>${num(t.looks)}</b> front layout${t.looks === 1 ? '' : 's'}, ${num(t.usedRules)} used</span>
            <dl class="ccset"><dt>For</dt><dd>${tal(t.uses)}</dd><dt>Plinth</dt><dd>${tal(t.plinth)}</dd><dt>Built</dt><dd>${tal(t.build)}</dd><dt>Opens by</dt><dd>${tal(t.opening)}</dd>
              ${t.hand.some(([k]) => k !== 'no hand') ? `<dt>Hand</dt><dd>${tal(t.hand)}</dd>` : ''}<dt>Size, mm</dt><dd>${mm(t.w)} wide · ${mm(t.h)} high · ${mm(t.d)} deep</dd><dt>Inside</dt><dd>${tal(t.inside, 4)}</dd>
              <dt>Drilling</dt><dd>${t.drill.of ? `side panels drilled ${num(t.drill.all)} ways across its ${num(t.drill.of)} units: <b>${num(t.drill.box)}</b> for the box's own joints, <b>${num(t.drill.fronts)}</b> for what the fronts add, ${num(t.drill.shelves)} for shelf pins` : '<span class="muted">no side panel drilling in the generator</span>'}</dd>
              <dt>In Nucleus</dt><dd>${num(t.constructions)} construction${t.constructions === 1 ? '' : 's'}, ${num(t.families)} box famil${t.families === 1 ? 'y' : 'ies'}</dd></dl></div></div>
        <details class="ccrules"${i < 2 ? ' open' : ''}><summary><b>${num(rs.length)} rule${rs.length === 1 ? '' : 's'}</b> <span class="muted">(a front layout on this box, with the settings today's units take it in): ${num(t.combos.today)} configured units today, ${num(t.combos.rules)} if each rule's settings were free, ${num(t.combos.open)} if any front layout took any setting</span></summary>
          <div class="tw"><table class="ccrt"><thead><tr><th>Rule</th><th>Front layout</th><th>Settings today's units take</th><th class="n">Width, mm</th><th class="n">Codes</th><th class="n">R2P homes</th><th class="n">Kept</th><th class="n">Configured</th><th>Codes it makes</th></tr></thead>
          <tbody>${rs.map(ruleRow).join('')}</tbody></table></div></details></section>`;
    };
    const used = CA.types.filter((t) => t.used), unused = CA.types.filter((t) => !t.used);
    return `<div class="dintro"><p><b>Every kitchen base unit, counted by its box.</b> A carcass type is the box alone: its sides, its top, its bottom and its back, read from each unit's own construction in Nucleus. What sits inside it (partitions, shelves, drawer boxes, a blind corner's panel) and the fronts on its face don't change the type, and nor do its settings: the plinth, how the box is built, how it opens, its hand and its size. <b>A rule is one front layout on one carcass type</b>, with the settings and widths today's units take it in: the rules make today's catalogue, nothing more.</p>
      <div class="ccladder">${step(L.codes, 'codes in the catalogue')}${step(L.constructions, 'constructions Nucleus writes', 'The same panel formulas')}${step(L.families, 'box families', 'The same box within 20 mm, on the same plinth')}${step(L.types, 'carcass types', 'The same sides, top, bottom and back', true)}${step(L.rules, 'rules', 'A front layout on a carcass type')}${step(L.configured, 'configured units', 'A rule at one set of settings')}</div>
      <p><b>${num(usedN)} carcass types</b> carry every base unit an R2P home had last year. In order of homes, the first 10 serve <b>${pcs(at(10))}</b> of the ${num(of)} homes in full (every base unit the home had is on one of them), 12 serve ${pcs(at(12))}, 14 serve ${pcs(at(14))}, and all ${num(usedN)} serve every home.</p>
      <div class="ccserve">${served.slice(0, usedN).map((s) => `<span${s.n === 10 ? ' class="ten"' : ''} title="The first ${s.n} types, to ${ESC(s.type)}"><b>${pcs(s.homes)}</b>${num(s.n)}</span>`).join('')}</div>
      <p class="small">How far the rules would open the catalogue: <b>${num(C.today)}</b> configured units today; <b>${num(C.rules)}</b> if each rule's settings were free (any of its openings, plinths, builds and hands together); <b>${num(C.open)}</b> if any front layout on a type took any setting the type takes. Widths homes ordered: ${(100 * st.x50 / st.pieces).toFixed(1)}% of ${num(st.pieces)} pieces at a multiple of 50 mm, ${(100 * st.x10 / st.pieces).toFixed(1)}% at another multiple of 10, ${(100 * (st.x5 + st.other) / st.pieces).toFixed(1)}% at anything finer.</p>
      <p><a class="btn" href="/api/base-units/rules.xlsx">Download the rules file</a> <span class="small muted">A workbook: the count, one row per carcass type, one per rule, and every code with its rule.</span></p>
      <details class="cut"><summary><b>Read with care</b></summary><ul class="plain">${CA.notes.map((n) => `<li>${ESC(n)}</li>`).join('')}<li>Drilling: what the fronts add follows from the front layout and its settings; the box's own joints follow from how Nucleus writes the box (its construction) and the width. A type with many box drillings is one Nucleus writes many ways.</li><li>The carcass types and rules are a way to see the catalogue, not a decision: the Category team makes every switch.</li></ul></details></div>
      ${used.map(card).join('')}
      ${unused.length ? `<h3 class="sec">Carcass types no home used last year <span class="muted small">${num(unused.length)}, ${num(unused.reduce((s, t) => s + t.codes.length, 0))} codes: ${ESC((() => { const j = unused.filter((t) => t.recipe.joined), f = unused.filter((t) => !t.recipe.joined && t.recipe.side === 'frame'), o = unused.length - j.length - f.length; return [j.length && `${j.length} of joined boxes (composites)`, f.length && `${f.length} of side frames`, o && `${o} other`].filter(Boolean).join(', '); })())}</span></h3>${unused.map((t) => card(t, 99)).join('')}` : ''}`;
  }

  async function render(id, m, h) {
    H = h;
    m.innerHTML = '<div class="crumb">Modules</div><h2 class="pg">Base units, by look</h2><p class="sub">Loading every base unit…</p>';
    await load();
    try { await ensureMin(); } catch { /* the list still shows, without kept marks */ }
    if (S.first) { S.first = false; D.looks.slice(0, 3).forEach((g) => S.open.add(g.key)); }
    paint(m);
  }
  /** the looks with a unit kept first, the looks with none after */
  function listOf(looks) {
    const k = keepState(); if (!k) return looks.map(look).join('');
    const hasKept = (g) => g.units.some((id) => k.kept.has(id) && shows(U.get(id))), a = looks.filter(hasKept), b = looks.filter((g) => !hasKept(g));
    const shown = D.units.filter(shows), n = shown.filter(kept).length, rule = SWITCHES.filter(([sk]) => S.ms[sk]).map(([, l]) => l.replace(/ \(.*\)$/, '')).join(', ');
    return `<div class="kline"><b>${num(n)} kept</b>, ${num(shown.length - n)} not kept: the minimum set at its rules (matched on ${ESC(rule)}; ${ESC(TARGETS.find(([v]) => v === S.ms.target)?.[1].toLowerCase() ?? '')} served in full). In each look the units kept come first. <a href="#" data-goview="minimum">Change the rules</a>.</div>
      ${a.map(look).join('')}${b.length ? `<h3 class="sec">Looks with nothing kept <span class="muted small">${num(b.length)}: no home used their units last year${S.ms.target < 1 ? ', or they were left out to reach the target' : ''}</span></h3>${b.map(look).join('')}` : ''}`;
  }
  function paint(m) {
    const vis = D.units.filter(shows), looks = D.looks.filter((g) => g.units.some((id) => shows(U.get(id))));
    const bothL = looks.filter((g) => { const us = g.units.map((id) => U.get(id)).filter(shows), h = us.filter(isHL).length; return h && h < us.length; });
    const seg = (k, opts) => `<div class="seg" data-f="${k}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${S[k] === v}">${ESC(l)}</button>`).join('')}</div>`;
    const R = D.homes, used = vis.filter(all).length;
    const made = D.pics.filter((id) => U.has(id)).length, of = D.units.filter((u) => u.has3d).length;
    m.innerHTML = `<div class="crumb">Modules</div><h2 class="pg">Base units, by look</h2>
      <p class="lede">Every live kitchen base unit in the catalogue, HomeLane and DesignCafe, in 3D, <b>bundled by look</b> (base units whose fronts sit the same way are one look), each with its use across the homes that reached R2P last year. Hover a unit to see it opened up (its drawers and pull-outs out whole, its doors open on their hinges); click it to turn it in 3D, where Fly by moves it the same way.</p>
      <div class="kpis">
        <div class="kpi"><div class="v">${num(vis.length)}</div><div class="l">base units shown</div></div>
        <div class="kpi h"><div class="v">${num(vis.filter(isHL).length)}</div><div class="l">HomeLane</div></div>
        <div class="kpi d"><div class="v">${num(vis.filter((x) => !isHL(x)).length)}</div><div class="l">DesignCafe${vis.some((x) => x.brand === 'QP') ? `, ${num(vis.filter((x) => x.brand === 'QP').length)} of them QP` : ''}</div></div>
        <div class="kpi s"><div class="v">${num(looks.length)}</div><div class="l">looks${S.brand === 'all' ? `, ${num(bothL.length)} both brands carry` : ''}</div></div>
        <div class="kpi"><div class="v">${num(used)}</div><div class="l">used in an R2P home last year (${pc(used / Math.max(vis.length, 1))})</div></div>
      </div>
      <p class="small muted">R2P homes last year: HomeLane ${num(R.HL)}, DesignCafe ${num(R.DC)}; with any base unit: HomeLane ${num(D.withBase.HL)}, DesignCafe ${num(D.withBase.DC)}. A share is of the brand's R2P homes. 3D pictures made ahead: ${num(made)} of ${num(of)}${made < of ? ' (the rest are drawn as you scroll; npm run baseunits:3d makes them)' : ''}.</p>
      <details class="cut"><summary><b>How a look is made</b></summary><ul class="plain">
        <li>A look is how a unit's fronts sit, read from its own construction in Nucleus: its shutters, drawers, glass, flaps, a blind corner's hidden side and any open space, in rows and bays.</li>
        <li>A left and a right version (mirror images) are one look. A skirting drawer is one, whatever its height. Drawers in a stack are equal or graduated. An L corner is read by row.</li>
        <li>How a front opens (handle, G-profile or Gola), what is inside, how the box is built, the sizes and the brand don't split a look; inside each look the units are listed by how they open.</li>
        <li>A look's homes count a home once, however many of its units the home has; a unit's homes are the homes whose R2P quote has it.</li>
        <li>Taken apart, the structure and its inner set stay where they are: each drawer slides out whole (its front, handle and box), each pull-out the same way, every door swings open on its hinge side (the side its hinge cups are drilled on), a flap folds down, and fillers and a blind corner's panel, fixed to the box, stay. A pull-out's basket is not among its parts, so it is drawn as a plain frame to show how it moves.</li>
        <li>A look is a bundle to see the catalogue by, not a call to merge its units: they can still differ inside, in the box and in size. The Category team makes every switch.</li>
      </ul></details>
      <div class="flt">${seg('view', [['looks', 'By look'], ['units', 'Every unit, by use'], ['minimum', 'The minimum set'], ...(CA ? [['carcass', 'By carcass, with the rules']] : []), ...(DT ? [['detail', 'In detail']] : [])])}${S.view === 'detail' || S.view === 'carcass' ? '' : seg('pic', [['3d', '3D'], ['open', '3D, taken apart'], ['front', 'From the front']])}</div>
      ${S.view === 'detail' || S.view === 'minimum' || S.view === 'carcass' ? '' : `<div class="flt">${seg('brand', [['all', 'Both brands'], ['HL', 'HomeLane'], ['DC', 'DesignCafe']])}${seg('grip', [['all', 'Every opening'], ...GRIPS])}
        <input type="search" id="buq" placeholder="Search a code or name" value="${ESC(S.q)}" aria-label="Search base units">
        ${S.view === 'looks' ? '<button type="button" class="btn small" id="buall">Open all</button><button type="button" class="btn small" id="bunone">Close all</button>' : ''}</div>`}
      <div id="bulooks">${S.view === 'minimum' ? (MS && HOMES ? minimumView() : '<p class="sub">Loading every home\'s base units…</p>') : S.view === 'carcass' && CA ? carcassView() : S.view === 'detail' && DT ? detailView() : S.view === 'units' ? table(vis) : listOf(looks) || '<p class="sub">No base unit matches.</p>'}</div>
      <div class="srcs"><b>Sources</b><ul>
        <li><b>Base units:</b> the Nucleus catalogue Atom holds (${ESC(D.version ?? '')}), its kitchen set: every module live in Nucleus, built on a box, of kind Base (src/modules.mjs; src/baseunits.mjs, npm run baseunits).</li>
        <li><b>Looks and drawings:</b> Module Analytics' construction of each module from Nucleus's own formulas, at the size it was drawn (src/looks.mjs); 3D from its parts, the pictures made ahead on this Mac (npm run baseunits:3d).</li>
        <li><b>Use:</b> ${ESC(D.rule ?? '')} (HomeLane ${num(R.HL)}, DesignCafe ${num(R.DC)} homes).</li>
      </ul></div>`;
    m.querySelectorAll('.seg[data-f]').forEach((el) => { el.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; S[el.dataset.f] = b.dataset.v; paint(m); }; });
    m.querySelectorAll('[data-dsheet]').forEach((el) => el.addEventListener('click', () => sheetDrawer(el.dataset.dsheet)));
    m.querySelectorAll('[data-ms]').forEach((el) => el.addEventListener('change', () => { S.ms[el.dataset.ms] = el.checked; paint(m); }));
    m.querySelectorAll('[data-dec]').forEach((b) => b.addEventListener('click', () => { S.ms.brand = b.dataset.dec[0] === '1'; S.ms.build = b.dataset.dec[1] === '1'; paint(m); }));
    m.querySelector('[data-mt]')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { S.ms.target = Number(b.dataset.v); paint(m); } });
    m.querySelectorAll('[data-goview]').forEach((el) => el.addEventListener('click', (e) => { e.preventDefault(); S.view = el.dataset.goview; S.dmode = 'set'; paint(m); window.scrollTo(0, 0); }));
    if (S.view === 'minimum' && !(MS && HOMES)) ensureMin().then(() => paint(m)).catch((e) => { $('#bulooks', m).innerHTML = `<p class="err">${ESC(e.message)}</p>`; });
    const q = $('#buq', m); if (q) q.oninput = () => { S.q = q.value; clearTimeout(q.t); q.t = setTimeout(() => { const at = q.selectionStart; paint(m); const q2 = $('#buq', m); q2.focus(); q2.setSelectionRange(at, at); }, 200); };
    $('#buall', m)?.addEventListener('click', () => { looks.forEach((g) => S.open.add(g.key)); paint(m); });
    $('#bunone', m)?.addEventListener('click', () => { S.open.clear(); paint(m); });
    $('#bumore', m)?.addEventListener('click', () => { S.n = 1e9; paint(m); });
    m.querySelectorAll('[data-sort]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const k = b.dataset.sort; S.dir = S.sort === k ? -S.dir : ['code', 'brand', 'grip', 'look'].includes(k) ? 1 : -1; S.sort = k; paint(m); }));
    m.querySelectorAll('details.bulook').forEach((d) => d.addEventListener('toggle', () => {
      const g = D.byKey.get(d.dataset.k);
      if (d.open) { S.open.add(g.key); const b = $('.bubody', d); if (!b.innerHTML) { b.innerHTML = body(g.units.map((id) => U.get(id)).filter(shows)); fill(b); } } else S.open.delete(g.key);
    }));
    // a click on a look's lead picture opens the unit, not the bundle
    m.querySelectorAll('summary [data-mv]').forEach((el) => el.addEventListener('click', (e) => e.preventDefault()));
    fill(m);
  }

  window.BaseUnits = { owns: (id) => PAGES.some(([p]) => p === id), nav: () => PAGES, render };
})();
