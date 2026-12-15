// Project Atom: utilisation, the categories it makes, and the catalogue that follows (PD, 29 Nov 2026: "the utilisation of
// total quantum and the number of projects as the primary factors ... for HL and DC combined. Using that, from each list
// of modules, laminates, boards, and prelam, we are going to make category A, category B, and category C ... it should
// automatically start flowing into the actual catalogues"; modules by their three parts, "structures, facades, and inners
// separately, calling out both the quantum of usage in terms of square feet and the number of [projects]").
//   use              the year's R2P quotes, the lines, and each list's A, B and C
//   use-<list>       every element of a list with its category, projects, units and cost
//   catalogue-abc    the catalogue: each list's A and B as cards, C out by default; it follows the lines
// Data: src/consumption.mjs (npm run consumption), served with the categories at the lines by /api/consumption.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
  const lakh = (n) => (n == null ? '' : n >= 1e7 ? `${(n / 1e7).toFixed(2)} Cr` : n >= 1e5 ? `${(n / 1e5).toFixed(1)} L` : num(n));
  const money = (n) => (n == null ? '' : n >= 1e7 ? `₹${(n / 1e7).toFixed(1)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : `₹${num(n)}`);
  const day = (s) => { const d = new Date(s); return Number.isNaN(+d) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };
  const pc = (x) => (x == null || !Number.isFinite(x) ? '' : x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.001 ? `${(x * 100).toFixed(1)}%` : x > 0 ? '<0.1%' : '0%');
  const chip = (c, title) => (c ? `<span class="cat cat-${c}"${title ? ` title="${ESC(title)}"` : ''}>${c}</span>` : '');
  // the lists that get A, B and C, in the order they read; then the lists on hold (no category yet)
  const LISTS = [['boards', 'Boards'], ['prelam', 'Prelam boards'], ['laminates', 'Laminates and finishes'], ['structures', 'Structures'], ['inners', 'Inners'], ['facades', 'Facades'], ['combinations', 'Modules'], ['panels', 'Panels and parts']];
  const HOLD = [['fronts', 'Acrylic, membrane and PU fronts'], ['edgebands', 'Edge bands'], ['handles', 'Handles'], ['hardware', 'Hardware and accessories'], ['glass', 'Glass and legs']];
  const label = (id) => [...LISTS, ...HOLD].find((x) => x[0] === id)?.[1] ?? id;
  const PARTS = ['structures', 'inners', 'facades'], NAME = { structure: 'structure', inner: 'inner set', facade: 'facade' };
  // a list reads as a table or as cards (PD, 29 Nov 2026: "switch between card and list view. Card view is good for being able
  // to see images"); the choice holds from list to list and is remembered in this browser
  const VIEW_KEY = 'atom.use.view', saved = (() => { try { return localStorage.getItem(VIEW_KEY); } catch { return null; } })();
  const F = { sort: 'q', dir: -1, cat: 'all', q: '', more: 100, lines: null, show: {}, view: saved === 'cards' ? 'cards' : 'list' };
  let S = null, H = null; const ROWS = {};

  // the lists with lines of their own (a module takes its parts'); F.lines holds every list's lines once a slider moves
  const LINE_LISTS = LISTS.map(([k]) => k).filter((k) => k !== 'combinations');
  const lq = () => (F.lines ? LINE_LISTS.flatMap((id) => ['a', 'pa', 'b', 'pb'].map((k) => `${id}.${k}=${F.lines[id][k]}`)).join('&') : '');
  async function load() { if (!S || S.lq !== lq()) { const r = await fetch(`/api/consumption?${lq()}`); const j = await r.json(); if (!r.ok) throw new Error(j.error); S = { ...j, lq: lq() }; for (const k of Object.keys(ROWS)) delete ROWS[k]; } return S; }
  async function rows(id) { if (!ROWS[id]) { const r = await fetch(`/api/consumption/rows?cat=${encodeURIComponent(id)}&${lq()}`); const j = await r.json(); if (!r.ok) throw new Error(j.error); ROWS[id] = j.rows; } return ROWS[id]; }
  const qty = (x, short) => (x.units == null ? '<span class="muted">mixed units</span>' : `${short ? lakh(x.units) : num(x.units)} ${ESC(x.unit ?? '')}`);
  const linesSay = (L) => `A: inside ${L.a}% of the list's units${L.pa ? `, or used by ${L.pa}% of projects` : ''}; B: inside ${L.b}%${L.pb ? `, or used by ${L.pb}% of projects` : ''}; C: the rest`;
  const why = (r, L = {}) => (r.by === 'quantity' ? `inside the ${r.c} line of units (starts at ${pc(r.at)} of the list)` : r.by === 'projects' ? `used by ${pc(r.projects / S.total.projects)} of projects, at or over the ${r.c} projects line (${r.c === 'A' ? L.pa : L.pb}%)` : r.by === 'its parts' ? `as its weakest part: structure ${r.parts.structure}, inner set ${r.parts.inner}, facade ${r.parts.facade}` : 'past both lines');

  // ---------- 3D pictures of a module or one of its parts, drawn as they come into view (as the old catalogue does)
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
  const LAYER = { structures: 'structure', inners: 'inner', facades: 'facade', combinations: 'all', panels: 'all' }, PICS3D = Object.keys(LAYER);
  // the sorts: Units and Projects on the bar, every column from its heading
  const BAR = ['q', 'projects'], SORTS = { name: 'Element', c: 'Category', projects: 'Projects', q: 'Units', run: 'Running share', pieces: 'Pieces', sqft: 'Board', cost: 'Cost' };

  // ---------- the lines, list by list (PD, 29 Nov 2026: "The sliders can be different for different types of goods or
  // materials"): tried live on a slider's release, saved only on a person's click
  const RANGE = { a: [50, 100, 0.5], b: [50, 100, 0.5], pa: [0, 30, 0.25], pb: [0, 30, 0.25] };
  const TIP = { a: "A: inside this share of the list's units", pa: 'A: or used by at least this share of projects (0 is off)', b: "B: inside this share of the list's units", pb: 'B: or used by at least this share of projects (0 is off)' };
  const slider = (id, k, v) => { const [min, max, step] = RANGE[k]; return `<label class="usl" title="${ESC(TIP[k])}"><input type="range" data-l="${id}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}"><b>${v}%</b></label>`; };
  const sliders = (id) => { const L = S.lines[id]; return `<div class="uls"><span class="ulg">${chip('A')} ${slider(id, 'a', L.a)} of units, or ${slider(id, 'pa', L.pa)} of projects</span><span class="ulg">${chip('B')} ${slider(id, 'b', L.b)} of units, or ${slider(id, 'pb', L.pb)} of projects</span></div>`; };
  function linesBar() {
    const state = S.trying ? '<b>Trying these lines</b>: not saved; the lists and the catalogue show them until the page is reloaded' : S.saved ? `Saved by ${ESC(S.saved.by)} on ${ESC(day(S.saved.at))}` : "The platform's lines: nobody has saved lines yet";
    return `<div class="flt"><button type="button" class="btn" id="ulsave"${S.trying ? '' : ' disabled'}>Save these lines</button><button type="button" class="btn ghost" id="ulback">Back to the platform's lines</button><span class="small muted" id="ulmsg">${state}</span></div>`;
  }
  function wireLines(root, rerender) {
    const msg = (t) => { const el = $('#ulmsg'); if (el) el.textContent = t; };
    const set = (id, k, v) => { const el = root.querySelector(`input[data-l="${id}"][data-k="${k}"]`); if (el) { el.value = v; el.nextElementSibling.textContent = `${v}%`; } };
    root.querySelectorAll('input[type=range][data-l]').forEach((el) => {
      // keep each list's lines in order as a slider moves: B's quantity line at or above A's, B's projects line at or under A's
      el.oninput = () => {
        const id = el.dataset.l, k = el.dataset.k, v = Number(el.value), get = (x) => Number(root.querySelector(`input[data-l="${id}"][data-k="${x}"]`).value);
        el.nextElementSibling.textContent = `${v}%`;
        if (k === 'a' && v > get('b')) set(id, 'b', v); if (k === 'b' && v < get('a')) set(id, 'a', v);
        if (k === 'pb' && get('pa') && v > get('pa')) set(id, 'pa', v); if (k === 'pa' && v && v < get('pb')) set(id, 'pb', v);
      };
      el.onchange = async () => {
        const id = el.dataset.l;
        F.lines ??= JSON.parse(JSON.stringify(S.lines));
        for (const k of ['a', 'pa', 'b', 'pb']) F.lines[id][k] = Number(root.querySelector(`input[data-l="${id}"][data-k="${k}"]`).value);
        const y = window.scrollY;
        try { await load(); await rerender(); window.scrollTo(0, y); } catch (e) { msg(e.message); }
      };
    });
    const sv = $('#ulsave'); if (sv) sv.onclick = async () => {
      const values = Object.fromEntries(LINE_LISTS.flatMap((id) => ['a', 'pa', 'b', 'pb'].map((k) => [`${id}.${k}`, S.lines[id][k]])));
      const r = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lines: { which: 'utilisation', values } }) });
      if (!r.ok) { msg((await r.json()).error ?? 'not saved'); return; }
      F.lines = null; S = null; await load(); await rerender();
    };
    const bk = $('#ulback'); if (bk) bk.onclick = async () => {
      const r = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lines: { which: 'utilisation', values: null } }) });
      if (!r.ok) { msg((await r.json()).error ?? 'not changed'); return; }
      F.lines = null; S = null; await load(); await rerender();
    };
  }

  // ---------- the year's R2P quotes and every list's categories
  async function overview(m) {
    await load();
    const T = S.total, P = T.projects, A = S.abc, cat = (id) => S.cats.find((c) => c.id === id);
    const line = (id) => { const c = cat(id), x = A[id]; return `<tr><td><a href="#use-${id}" data-go="use-${id}"><b>${ESC(label(id))}</b></a>${id === 'combinations' ? '<div class="why">a structure, an inner set and a facade homes chose together; as good as its weakest part</div>' : ''}</td><td class="n">${num(c.elements)}</td><td class="n">${num(c.projects)}</td><td class="n">${qty(c, true)}</td>
      <td class="n">${chip('A')} ${num(x.A)}</td><td class="n">${chip('B')} ${num(x.B)}</td><td class="n">${chip('C')} ${num(x.C)}</td><td class="n">${pc(x.shareA)}</td><td class="n">${pc(x.shareAB)}</td></tr>
      ${LINE_LISTS.includes(id) ? `<tr class="ulines"><td colspan="9">${sliders(id)}</td></tr>` : ''}`; };
    const sA = A.structures.A, iA = A.inners.A, fA = A.facades.A;
    m.innerHTML = `<div class="crumb">Utilisation</div><h2 class="pg">What R2P projects used, and what that makes A, B and C</h2>
      <p class="lede">Every home that reached R2P in the 12 months to 28 Nov 2026, read on its R2P quote, HomeLane and DesignCafe together. How much of an element homes used, and in how many projects, decide its category: A is the standard range, B the extended range, C out by default. <a href="#catalogue-abc" data-go="catalogue-abc">The catalogue</a> follows.</p>
      <div class="states">
        <div><h4>Projects</h4><div class="big">${num(P)}</div><p>HomeLane ${num(T.homes.HL)}, DesignCafe ${num(T.homes.DC)}</p></div>
        <div><h4>Board</h4><div class="big">${lakh(T.board)} sq ft</div><p>boards and prelam on the quotes; ${lakh(T.cabinets.parts)} sq ft in cabinets' structures, inners and facades</p></div>
        <div><h4>Module pieces</h4><div class="big">${lakh(T.pieces)}</div><p>${lakh(T.cabinets.pieces)} cabinets, ${lakh(T.panels.pieces)} panels and parts</p></div>
        <div><h4>Material at buying cost</h4><div class="big">${money(T.material)}</div><p>every input line of every R2P quote</p></div>
      </div>
      <h3 class="sec">The lists, each with its own lines</h3>
      <p class="small muted">A list is ranked by units, most first: square feet for boards, prelam, laminates, structures, inners and facades; pieces for panels and parts. ${chip('A')} is inside its A share of the units, or used by its A share of projects; ${chip('B')} the same at its B lines; ${chip('C')} the rest, out by default. Move a slider to try a list's lines; the list, its counts and the catalogue follow. The platform starts every list at A 90% or 10% of projects, B 97% or 1% (the units lines and the 1% are the lines in force for materials; 10% for A is a starting line).</p>
      ${linesBar()}
      <div class="tw"><table class="r2pt"><thead><tr><th>List</th><th class="n">Elements used</th><th class="n">Projects</th><th class="n">Units</th><th class="n">A</th><th class="n">B</th><th class="n">C</th><th class="n">A's share of units</th><th class="n">A and B's share</th></tr></thead><tbody>
        ${['boards', 'prelam', 'laminates'].map(line).join('')}
        <tr class="sep"><td colspan="9" class="small muted"><b>Modules</b>, by their three parts</td></tr>
        ${['structures', 'inners', 'facades', 'combinations', 'panels'].map(line).join('')}
      </tbody></table></div>
      <p class="sub">With A's ${num(sA)} structures, ${num(iA)} inner sets and ${num(fA)} facades, homes chose <b>${num(A.combinations.A)}</b> combinations that are A all through; with B's parts too, <b>${num(A.combinations.A + A.combinations.B)}</b> of the ${num(cat('combinations').elements)} combinations homes chose. Structures, inners and facades are measured by the board they took, in square feet; a module by its pieces. Panels and parts with no box (chimney panels, fillers, skirting) are ranked by their pieces.</p>
      <p class="sub">On hold for now: fronts, edge bands, handles, hardware, glass, and the rest of the tool (under On hold). Built ${ESC(day(S.made))} from the R2P extract of ${ESC(day(S.extract))}.</p>`;
    wireLines(m, () => overview(m).then(() => wire(m)));
  }

  // ---------- one list: every element with its category
  async function list(id, m) {
    await load();
    const c = S.cats.find((x) => x.id === id);
    if (!c) { m.innerHTML = `<p class="sub">No list ${ESC(id)}.</p>`; return; }
    const all = await rows(id), P = S.total.projects, abc = S.abc[id], part = PARTS.includes(id), combo = id === 'combinations', L = S.lines[id] ?? null;
    const head = `<div class="crumb"><a href="#use" data-go="use">Utilisation</a> / ${ESC(label(id))}</div><h2 class="pg">${ESC(label(id))}</h2>
      <p class="lede"><b>${num(c.elements)}</b> used by <b>${num(c.projects)}</b> of ${num(P)} projects (${pc(c.projects / P)}); ${c.units == null ? 'counted in more than one unit' : `${num(c.units)} ${ESC(c.unit)}`}${part ? ` of board, ${num(c.pieces)} cabinet pieces` : combo ? `, ${num(all.reduce((a, r) => a + (r.sqft ?? 0), 0))} sq ft of board` : ''}; ${money(c.cost)} at buying cost.</p>
      ${abc ? `<p>${chip('A')} <b>${num(abc.A)}</b> &nbsp; ${chip('B')} <b>${num(abc.B)}</b> &nbsp; ${chip('C')} <b>${num(abc.C)}</b> <span class="small muted">&nbsp;A's share of the units ${pc(abc.shareA)}, with B ${pc(abc.shareAB)}${combo ? '; each combination as good as its weakest part: set the lines on structures, inners and facades' : ''} · <a href="#catalogue-abc" data-go="catalogue-abc">in the catalogue</a></span></p>
        ${L ? `<div class="ulbox">${sliders(id)}${linesBar()}</div>` : ''}` : '<p class="small muted">On hold: no category yet.</p>'}
      <div class="flt"><input type="search" id="uq" placeholder="Find" value="${ESC(F.q)}">
        ${abc ? `<div class="seg" id="uc">${[['all', 'All'], ['A', 'A'], ['B', 'B'], ['C', 'C']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${F.cat === k}">${l}</button>`).join('')}</div>` : ''}
        <div class="seg" id="us"><span class="small muted" style="padding:0 6px">Sort by</span>${[['q', 'Units'], ['projects', 'Projects']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${F.sort === k}">${l}</button>`).join('')}</div>
        <button type="button" class="btn ghost" id="udir" title="Turn the order round"></button>
        <div class="seg" id="uv"><span class="small muted" style="padding:0 6px">View</span>${[['list', 'List'], ['cards', 'Cards']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${F.view === k}">${l}</button>`).join('')}</div></div>
      <div id="urows"></div>`;
    m.innerHTML = head;
    if (L) wireLines(m, () => list(id, m).then(() => wire(m)));
    // every column sorts: a first click puts the highest first, a second the lowest; Units, then Projects, lead
    const RANK = { A: 3, B: 2, C: 1 };
    const KEY = { name: (r) => r.name, c: (r) => RANK[r.c] ?? 0, projects: (r) => r.projects, q: (r) => r.q ?? r.units ?? -1, run: (r) => (r.at != null && r.q ? r.at + r.share : -1), pieces: (r) => r.pieces ?? 0, sqft: (r) => r.sqft ?? 0, cost: (r) => r.cost };
    const th = (k, l, n = true) => `<th class="${n ? 'n ' : ''}srt" data-sort="${k}" aria-sort="${F.sort === k ? (F.dir < 0 ? 'descending' : 'ascending') : 'none'}" title="Sort by ${ESC(l.toLowerCase())}">${l}<i>${F.sort === k ? (F.dir < 0 ? '▼' : '▲') : '↕'}</i></th>`;
    const draw = () => {
      const q = F.q.trim().toLowerCase(), key = KEY[F.sort] ?? KEY.q, d = F.dir;
      const cmp = (a, b) => { const x = key(a), y = key(b); return typeof x === 'string' ? d * x.localeCompare(y) : d * (x - y); };
      const xs = all.filter((r) => (F.cat === 'all' || r.c === F.cat) && (!q || `${r.name} ${r.sub ?? ''} ${(r.codes ?? []).join(' ')}`.toLowerCase().includes(q))).sort((a, b) => cmp(a, b) || KEY.q(b) - KEY.q(a) || b.projects - a.projects);
      const cols = combo ? th('q', 'Units') + th('sqft', 'Board') : part ? th('q', 'Units') + th('run', 'Running share') + th('pieces', 'Pieces') : th('q', 'Units') + th('run', 'Running share');
      const cells = (r) => combo ? `<td class="n">${num(r.units)} pieces</td><td class="n">${num(r.sqft)} sq ft</td>` : `<td class="n">${qty(r)}${r.mixed ? ' <span class="muted small" title="some lines count in another unit">and more</span>' : ''}</td><td class="n">${r.at != null && r.q ? pc(r.at + r.share) : ''}</td>${part ? `<td class="n">${num(r.pieces)}</td>` : ''}`;
      const table = () => `<div class="tw"><table class="r2pt"><thead><tr><th class="n">#</th>${th('name', 'Element', false)}${abc ? th('c', 'Category', false) : ''}${th('projects', 'Projects')}${th('projects', 'Share of projects')}${cols}${th('cost', 'Cost')}</tr></thead><tbody>
        ${xs.slice(0, F.more).map((r, i) => `<tr${r.c === 'C' ? ' class="tail"' : ''}><td class="n">${i + 1}</td><td class="nm"><b>${ESC(r.name)}</b>${r.sub ? `<div class="why">${ESC(r.sub)}</div>` : ''}${combo && r.codes?.length > 1 ? `<div class="why">also ${ESC(r.codes.slice(1).join(', '))}${r.modules > r.codes.length ? ` and ${r.modules - r.codes.length} more` : ''}</div>` : ''}</td>
          ${abc ? `<td>${chip(r.c, why(r, L))}${combo && r.parts ? ` <span class="small muted">${['structure', 'inner', 'facade'].map((t) => `${NAME[t]} ${r.parts[t]}`).join(', ')}</span>` : r.by === 'projects' ? ' <span class="small muted">by projects</span>' : ''}</td>` : ''}
          <td class="n">${num(r.projects)}</td><td class="n">${pc(r.projects / P)}</td>${cells(r)}<td class="n">${money(r.cost)}</td></tr>`).join('')}
      </tbody></table></div>`;
      // cards: the same elements in the same order, each with its picture (a module's part drawn in 3D, a board or finish
      // as its photo or colour), its category, units and projects
      const cards = () => `<div class="ugrid">${xs.slice(0, F.more).map((r, i) => {
        const pic = PICS3D.includes(id) ? (r.lead ? `<img data-snap="${r.lead}" data-mv="${r.lead}" title="Open the module: 3D, sizes, what it carries" data-layer="${LAYER[id]}" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">` : '<div class="nopic">no module</div>')
          : r.pic ? `<div class="uimg" style="background-image:url('/pictures/${ESC(r.pic)}')"></div>` : r.hex ? `<div class="uimg" style="background:${ESC(r.hex)}"></div>` : '<div class="nopic">no picture</div>';
        const lead = id === 'structures' && r.leadCode, title = lead ? r.leadCode : r.name, under = lead ? r.name.replace(/ \([^)]*\)$/, '') : '';
        const amount = combo ? `${num(r.units)} pieces · ${num(r.sqft)} sq ft` : qty(r);
        return `<div class="ccard ucard${r.c === 'C' ? ' tail' : ''}"><span class="urk">${i + 1}</span>${pic}<span class="cl">
          <span class="uct">${abc ? chip(r.c, why(r, L)) : ''}<b>${ESC(title)}</b></span>${under ? `<span>${ESC(under)}</span>` : ''}${r.sub && !combo ? `<span class="muted usub" title="${ESC(r.sub)}">${ESC(r.sub)}</span>` : ''}
          <span class="uqty"><b>${amount}</b></span><span>${num(r.projects)} project${r.projects === 1 ? '' : 's'} (${pc(r.projects / P)})</span>
          <span class="muted">${money(r.cost)}${part ? ` · ${num(r.pieces)} pieces` : ''}${combo && r.parts ? ` · ${['structure', 'inner', 'facade'].map((t) => `${NAME[t]} ${r.parts[t]}`).join(', ')}` : ''}</span></span></div>`;
      }).join('')}</div>`;
      $('#urows').innerHTML = `${F.view === 'cards' ? cards() : table()}
      <div class="flt small"><span class="muted">${num(xs.length)} ${q || F.cat !== 'all' ? 'shown' : 'used'}${xs.length > F.more ? `; the first ${num(F.more)}` : ''}</span>${xs.length > F.more ? `<button type="button" class="btn ghost" id="umore">Show ${num(Math.min(200, xs.length - F.more))} more</button>` : ''}</div>`;
      const mo = $('#umore'); if (mo) mo.onclick = () => { F.more += 200; draw(); };
      const dir = $('#udir'), sayK = BAR.includes(F.sort) ? '' : `${SORTS[F.sort]}, `;
      const say = `${sayK}${F.sort === 'name' ? (F.dir > 0 ? 'A to Z' : 'Z to A') : F.sort === 'c' ? (F.dir < 0 ? 'A first' : 'C first') : F.dir < 0 ? 'highest first' : 'lowest first'}`;
      dir.textContent = `${F.dir < 0 ? '↓' : '↑'} ${say[0].toUpperCase()}${say.slice(1)}`;
      if (F.view === 'cards') pictures($('#urows'));
    };
    const seg = (sel, k) => { const el = $(sel); if (el) el.onclick = (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; F[k] = b.dataset.k; F.more = 100; el.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); }; };
    seg('#uc', 'cat');
    // Units or Projects from the bar, highest first; any column from its heading, again to turn it round (names A to Z first)
    const sortBy = (k, flip) => { F.dir = flip && F.sort === k ? -F.dir : k === 'name' ? 1 : -1; F.sort = k; F.more = 100; $('#us').querySelectorAll('button[data-k]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.k === k)); draw(); };
    $('#us').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) sortBy(b.dataset.k, false); };
    $('#udir').onclick = () => { F.dir = -F.dir; F.more = 100; draw(); };
    $('#uv').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; F.view = b.dataset.k; try { localStorage.setItem(VIEW_KEY, F.view); } catch {} $('#uv').querySelectorAll('button[data-k]').forEach((x) => x.setAttribute('aria-pressed', x === b)); draw(); };
    $('#urows').onclick = (e) => { const h = e.target.closest('th[data-sort]'); if (h) sortBy(h.dataset.sort, true); };
    let t = null; $('#uq').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { F.q = e.target.value; F.more = 100; draw(); }, 200); };
    draw();
  }

  // ---------- the catalogue: each list's A and B, C out by default
  const tile = (r) => (r.pic ? `<span class="swt" style="background-image:url('/pictures/${ESC(r.pic)}')"></span>` : r.hex ? `<span class="swt" style="background:${ESC(r.hex)}"></span>` : `<span class="swt none">${ESC(String(r.name).slice(0, 2))}</span>`);
  const swatch = (r) => `<div class="swc">${tile(r)}<span class="cl"><b>${ESC(r.name)}</b><span class="muted">${lakh(r.units)} ${ESC(r.unit ?? '')} · ${num(r.projects)} projects</span></span></div>`;
  const card = (id, r, small) => `<div class="ccard${small ? ' sm' : ''}">${r.lead ? `<img data-snap="${r.lead}" data-mv="${r.lead}" title="Open the module: 3D, sizes, what it carries" data-layer="${LAYER[id]}" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">` : '<div class="nopic">no module</div>'}<span class="cl"><b>${ESC(id === 'structures' && r.leadCode ? r.leadCode : r.name)}</b>${id === 'structures' && r.leadCode ? `<span>${ESC(r.name.replace(/ \([^)]*\)$/, ''))}</span>` : ''}<span class="muted">${id === 'combinations' || id === 'panels' ? `${num(r.units)} pieces` : `${lakh(r.units)} sq ft`} · ${num(r.projects)} projects</span></span></div>`;
  async function catalogue(m) {
    await load();
    const got = Object.fromEntries(await Promise.all(LISTS.map(async ([id]) => [id, await rows(id)])));
    const LIM = F.view === 'list' ? { A: 50, B: 25, C: 25 } : { A: 24, B: 12 }, P = S.total.projects;
    // the list view: a range as a table, most units first (PD, 29 Nov 2026: "make the catalogue A, B, C page switchable too")
    const table = (id, xs) => { const part = PARTS.includes(id), combo = id === 'combinations';
      return `<div class="tw"><table class="r2pt ctab"><thead><tr><th class="n">#</th><th>Element</th><th class="n">Units</th>${combo ? '<th class="n">Board</th>' : part ? '<th class="n">Pieces</th>' : ''}<th class="n">Projects</th><th class="n">Share of projects</th><th class="n">Cost</th></tr></thead><tbody>${xs.map((r, i) => `<tr><td class="n">${i + 1}</td><td class="nm"><b>${ESC(r.name)}</b>${r.sub && !combo ? `<div class="why">${ESC(r.sub)}</div>` : ''}</td><td class="n">${combo ? `${num(r.units)} pieces` : qty(r)}</td>${combo ? `<td class="n">${num(r.sqft)} sq ft</td>` : part ? `<td class="n">${num(r.pieces)}</td>` : ''}<td class="n">${num(r.projects)}</td><td class="n">${pc(r.projects / P)}</td><td class="n">${money(r.cost)}</td></tr>`).join('')}</tbody></table></div>`; };
    const block = (id) => {
      const rs = got[id], by = (c) => rs.filter((r) => r.c === c).sort((a, b) => (b.q ?? b.units ?? 0) - (a.q ?? a.units ?? 0) || b.projects - a.projects);
      const A = by('A'), B = by('B'), C = by('C'), pics = !['boards', 'prelam', 'laminates'].includes(id);
      const grid = (xs, c) => { const k = `${id}|${c}`, n = F.show[k] ?? LIM[c]; return `${F.view === 'list' ? table(id, xs.slice(0, n)) : `<div class="${pics ? 'cgrid' : 'sgrid'}">${xs.slice(0, n).map((r) => (pics ? card(id, r, c === 'B') : swatch(r))).join('')}</div>`}${xs.length > n ? `<button type="button" class="btn ghost" data-more="${k}">Show all ${num(xs.length)}</button>` : ''}`; };
      return `<section class="ucat"><h3 class="sec">${ESC(label(id))} <span class="small muted">${chip('A')} ${num(A.length)} &nbsp;${chip('B')} ${num(B.length)} &nbsp;${chip('C')} ${num(C.length)} · ${S.lines[id] ? ESC(linesSay(S.lines[id])) : 'from its parts'} · <a href="#use-${id}" data-go="use-${id}">the list and its lines</a></span></h3>
        ${id === 'combinations' ? `<p class="small muted">Each module is a structure, an inner set and a facade homes chose together, shown on its most chosen code; A when all three parts are A.</p>` : ''}
        <div class="crow"><span class="clab">${chip('A')} Standard range: held in stock <b>${num(A.length)}</b></span>${grid(A, 'A')}</div>
        ${B.length ? `<div class="crow"><span class="clab">${chip('B')} Extended range: more lead time <b>${num(B.length)}</b></span>${grid(B, 'B')}</div>` : ''}
        ${C.length ? `<details class="crow" data-id="${id}"><summary class="clab">${chip('C')} Out by default <b>${num(C.length)}</b></summary>${F.view === 'list' ? grid(C, 'C') : `<p class="small">${C.slice(0, 400).map((r) => ESC(r.name)).join(' · ')}${C.length > 400 ? ` and ${num(C.length - 400)} more` : ''}</p>`}</details>` : ''}</section>`;
    };
    m.innerHTML = `<div class="crumb">The catalogue</div><h2 class="pg">The catalogue: A, B and C</h2>
      <p class="lede">One catalogue for HomeLane and DesignCafe, made from what R2P projects used in the year. A is the standard range, held in stock; B the extended range; C out by default. It follows each list's own lines on <a href="#use" data-go="use">Utilisation</a>${S.trying ? ', being tried and not saved' : ''}.</p>
      <div class="flt"><div class="seg" id="cv"><span class="small muted" style="padding:0 6px">View</span>${[['cards', 'Cards'], ['list', 'List']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${F.view === k}">${l}</button>`).join('')}</div></div>
      ${['boards', 'prelam', 'laminates'].map(block).join('')}
      <h3 class="sec" style="margin-top:22px">Modules, by their three parts</h3>
      ${['structures', 'inners', 'facades', 'combinations', 'panels'].map(block).join('')}`;
    // a redraw keeps the page where it was; an open C stays open
    const redraw = () => { const y = scrollY, open = [...m.querySelectorAll('details[open]')].map((d) => d.dataset.id); catalogue(m).then(() => { wire(m); open.forEach((k) => { const d = m.querySelector(`details[data-id="${k}"]`); if (d) d.open = true; }); scrollTo(0, y); }); };
    m.querySelectorAll('[data-more]').forEach((b) => { b.onclick = () => { F.show[b.dataset.more] = 1e9; redraw(); }; });
    $('#cv', m).onclick = (e) => { const b = e.target.closest('button[data-k]'); if (!b || F.view === b.dataset.k) return; F.view = b.dataset.k; try { localStorage.setItem(VIEW_KEY, F.view); } catch {} redraw(); };
    if (F.view !== 'list') pictures(m);
  }

  function wire(m) { m.querySelectorAll('[data-go]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); H.go(a.dataset.go); }; }); }
  async function render(id, m, h) {
    H = h;
    if (id === 'use') await overview(m); else if (id === 'catalogue-abc') await catalogue(m); else await list(id.slice(4), m);
    wire(m);
  }

  window.Use = {
    owns: (id) => id === 'use' || id === 'catalogue-abc' || [...LISTS, ...HOLD].some(([k]) => id === `use-${k}`),
    nav: () => [['use', "The year's R2P quotes"], ...LISTS.map(([k, l]) => [`use-${k}`, l])],
    hold: () => HOLD.map(([k, l]) => [`use-${k}`, `Utilisation: ${l}`]),
    render,
    // the lines being tried, as a query, for the pages that follow them (the dashboard)
    lq,
    // the lines being tried stay while moving between these pages; a person's filters reset
    reset: () => { Object.assign(F, { sort: 'q', dir: -1, cat: 'all', q: '', more: 100, show: {} }); },
  };
})();
