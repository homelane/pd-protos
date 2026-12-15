// Project Atom: the configurator (PD, 29 Nov 2026: "allow for a configurator where people can choose the structure, the
// possible and relevant facades, and the inners in a single simulation. You can just add one after the other and build
// and see complete systems in the three.js canvas, including mesh internals and dimensions"). A cabinet is put together
// from the kit: a structure, then a facade and an inner set that fit it, first those homes put on that structure (drawn
// from a module that carries them on it), then the kit's others for the same kind of cabinet (drawn from their own module
// and fitted to the box, said so). Cabinets are added one after another into a run, all in one canvas, with the shared
// tools (take apart, mesh, drilled holes, views) and the dimensions. Keeps nothing; reads /api/configurator.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = (n) => Math.round(n ?? 0).toLocaleString('en-IN');
  const C3 = () => (window.Canvas3D ? Promise.resolve(window.Canvas3D) : new Promise((ok) => window.addEventListener('canvas3d-ready', () => ok(window.Canvas3D), { once: true })));
  const CACHE = {}, get = (u) => (CACHE[u] ??= fetch(u).then((r) => r.json()).then((j) => { if (j.error) { delete CACHE[u]; throw new Error(j.error); } return j; }));
  const ROOMS = [['kitchen', 'Kitchen'], ['wardrobes', 'Wardrobes and storage'], ['other', 'Beds and the rest']];
  const S = { room: 'kitchen', q: '', s: null, inner: null, facade: null, width: null, run: [], showAll: false };
  let H = null, LIVE = null, D = null, timer = 0;

  const chips = (c) => ['HL', 'DC'].map((b) => (c?.[b] ? `<span class="cfb"><span class="muted">${b === 'HL' ? 'HomeLane' : 'DesignCafe'}</span> <span class="cat cat-${ESC(c[b])}">${ESC(c[b])}</span></span>` : '')).join(' ');
  const struct = () => D?.structures.find((x) => x.key === S.s) ?? null;
  // the kit's own keys for no inner set and no front: the page's empty choices
  const NONE = { inner: '[]', facade: 'open|0' }, keyOf = (t) => (t === 'inner' ? S.inner : S.facade) ?? NONE[t], pageKey = (t, k) => (k === NONE[t] ? null : k);
  /** the choices for a part type on the chosen structure: those homes put on it, then the kit's others for its kind */
  function choices(t) {
    const s = struct(); if (!s) return { on: [], more: [] };
    const dict = t === 'inner' ? D.inners : D.facades, on = (t === 'inner' ? s.innerOn : s.facadeOn).filter((x) => x.inKit && x.key !== NONE[t]);
    const seen = new Set(on.map((x) => x.key));
    const more = (D.kinds[s.kind]?.[t] ?? []).filter((k) => !seen.has(k) && dict[k] && k !== NONE[t]).map((k) => ({ key: k, mod: dict[k].lead, pieces: dict[k].pieces, fitted: true }));
    return { on: on.map((x) => ({ ...x, fitted: false })), more };
  }
  const labelOf = (t, k) => (t === 'inner' ? (k === '[]' ? 'No inner set' : D.inners[k]?.label) : D.facades[k]?.label) ?? k;
  /** the module to draw each part from: the configuration's own module when the three make one, else each part's */
  function cabinet() {
    const s = struct(); if (!s) return null;
    const ci = choices('inner'), cf = choices('facade'), find = (c, k) => [...c.on, ...c.more].find((x) => x.key === k);
    const cfg = s.configs.find((f) => f.inner === keyOf('inner') && f.facade === keyOf('facade'));
    const i = S.inner != null ? find(ci, S.inner) : null, f = S.facade != null ? find(cf, S.facade) : null;
    return { structure: cfg?.id ?? s.lead, inner: S.inner == null ? null : cfg?.id ?? i?.mod ?? null, facade: S.facade == null ? null : cfg?.id ?? f?.mod ?? null, width: S.width || null,
      title: cfg ? cfg.code : `${s.code || 'Structure'} + ${S.facade ? labelOf('facade', S.facade) : 'no facade'}`, cfg, fitted: !cfg && ((i?.fitted ?? false) || (f?.fitted ?? false)), s };
  }

  function list(t) {
    const c = choices(t), cur = t === 'inner' ? S.inner : S.facade, dict = t === 'inner' ? D.inners : D.facades;
    const row = (x) => `<button type="button" class="cfo${cur === x.key ? ' on' : ''}" data-pick="${t}|${ESC(x.key)}"><b>${ESC(labelOf(t, x.key))}</b><span class="muted small">${x.fitted ? 'from another cabinet of this kind, fitted to the box' : `${fmt(x.pieces)} pieces on this structure`}</span>${chips(dict[x.key]?.c)}</button>`;
    const lim = S.showAll ? 999 : 8;
    return `${c.on.length ? `<p class="clab">On this structure today</p>${c.on.slice(0, lim).map(row).join('')}` : `<p class="small muted">Homes put no ${t === 'inner' ? 'inner set' : 'facade'} from the kit on this structure.</p>`}
      ${c.more.length ? `<p class="clab">Also in the kit for this kind of cabinet</p>${c.more.slice(0, lim).map(row).join('')}` : ''}
      ${(c.on.length > lim || c.more.length > lim) ? '<button type="button" class="btn ghost small" data-all="1">Show all</button>' : ''}
      <button type="button" class="cfo${cur == null ? ' on' : ''}" data-pick="${t}|"><b>${t === 'inner' ? 'No inner set' : 'No facade'}</b><span class="muted small">${t === 'inner' ? 'an empty box' : 'the box open, to see inside'}</span></button>`;
  }

  async function page(m) {
    D = await get(`/api/configurator?set=${S.room}`);
    if (!struct()) { S.s = D.structures[0]?.key ?? null; pickDefaults(); }
    const s = struct(), q = S.q.trim().toLowerCase();
    const shown = D.structures.filter((x) => !q || `${x.label} ${x.name} ${x.code} ${x.configs.map((f) => f.code).join(' ')}`.toLowerCase().includes(q)).slice(0, 60);
    const cab = cabinet(), w = s?.widths;
    m.innerHTML = `<div class="crumb">Tune and decide</div><h2 class="pg">The configurator</h2>
      <p class="lede">Put a cabinet together from the kit: a <b>structure</b> (the box), then a <b>facade</b> (the whole front, drawers included) and an <b>inner set</b> that fit it, and see it in 3D. Add cabinets one after another to see a whole run.</p>
      <div class="flt"><div class="seg" id="cfroom">${ROOMS.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${S.room === k}">${l}</button>`).join('')}</div></div>
      <div class="cfg">
        <div class="cfl">
          <h4>1. Structure <span class="muted small">${fmt(D.structures.length)} in the kit</span></h4>
          <input type="search" id="cfq" placeholder="Search a box, module code or configuration" value="${ESC(S.q)}">
          <div class="cfs">${shown.map((x) => `<button type="button" class="cfo${x.key === S.s ? ' on' : ''}" data-s="${ESC(x.key)}"><b>${ESC(x.label)}</b><span class="muted small">${ESC(x.code)} ${ESC(x.name)}${x.widths ? ` · ${fmt(x.widths[0])} to ${fmt(x.widths[1])} mm wide` : ''} · ${fmt(x.configs.length)} configuration${x.configs.length === 1 ? '' : 's'}</span>${chips(x.c)}</button>`).join('')}</div>
          ${s ? `<h4>2. Facade</h4>${list('facade')}<h4>3. Inner set</h4>${list('inner')}
          <h4>4. Width</h4><p class="small">${w ? `<input type="number" id="cfw" min="${w[0]}" max="${w[1]}" step="5" value="${S.width ?? ''}" placeholder="as drawn"> mm, between ${fmt(w[0])} and ${fmt(w[1])}` : 'as drawn'}<br><span class="muted">A width other than the drawn one stretches the drawing; panels keep their thickness, the holes move with it.</span></p>` : ''}
        </div>
        <div class="cfr">
          <div class="cfnow">${cab ? (cab.cfg ? `This is the configuration <b>${ESC(cab.cfg.code)}</b> (${ESC(cab.cfg.name)}), ${fmt(cab.cfg.pieces)} pieces homes chose.` : `A new combination: every part is in the kit, so it can be built, but it is not one of today's configurations${cab.fitted ? '; a part drawn from another cabinet is fitted to this box, so its look is close, not exact' : ''}.`) : ''}</div>
          <div class="cfbtns"><button type="button" class="btn" id="cfadd" ${cab ? '' : 'disabled'}>Add to the run</button> <button type="button" class="btn ghost" id="cfclear" ${S.run.length ? '' : 'disabled'}>Clear the run</button></div>
          ${S.run.length ? `<ol class="cfrun">${S.run.map((r, i) => `<li><b>${ESC(r.title)}</b> <span class="muted small">${r.width ? `${fmt(r.width)} mm` : 'as drawn'}</span> <button type="button" class="btn ghost small" data-rm="${i}" aria-label="Take it out of the run">Remove</button></li>`).join('')}<li class="muted">and the cabinet you are putting together</li></ol>` : ''}
          <div id="cfcanvas"></div>
          <p class="small muted" id="cfsum"></p>
        </div>
      </div>`;
    await draw();
  }
  function pickDefaults() {
    const s = struct(); if (!s) return;
    const top = s.configs[0];
    S.facade = pageKey('facade', top?.facade ?? s.facadeOn.find((x) => x.inKit)?.key ?? null);
    S.inner = pageKey('inner', top?.inner ?? s.innerOn.find((x) => x.inKit)?.key ?? null);
    S.width = null;
  }
  async function draw() {
    const host = $('#cfcanvas'); if (!host) return;
    const cab = cabinet(), cabs = [...S.run, ...(cab ? [cab] : [])];
    LIVE?.t?.dispose?.(); LIVE = null;
    if (!cabs.length) { host.innerHTML = '<p class="sub">Pick a structure.</p>'; return; }
    const c3 = await C3(); LIVE = await c3.system(host, cabs, { layer: 'all' });
    const cells = LIVE.cells ?? [], row = (r) => cells.filter((c) => c.row === r).reduce((a, c) => a + c.w, 0), W = Math.max(row('floor'), row('wall'), row('loft')), Hh = Math.max(0, ...cells.map((c) => c.y0 + c.h)) - Math.min(...cells.map((c) => c.y0), 0), Dd = Math.max(0, ...cells.map((c) => c.d));
    const miss = cells.filter((c) => c.missing?.length);
    $('#cfsum').textContent = `${cells.length} cabinet${cells.length === 1 ? '' : 's'}${cells.some((c) => c.row === 'wall') && cells.some((c) => c.row === 'floor') ? ' (wall units hang above the floor run, as on a kitchen wall)' : ''}: ${fmt(W)} mm wide, ${fmt(Hh)} mm high, ${fmt(Dd)} mm deep, as drawn by V2's generator at each module's standard size${S.width ? ' (the last stretched to its width)' : ''}.${miss.length ? ` ${miss.length} cabinet${miss.length === 1 ? ' has' : 's have'} a part with no 3D yet.` : ''}`;
  }
  const redraw = () => { clearTimeout(timer); timer = setTimeout(draw, 250); };

  function wire(m) {
    m.onclick = async (e) => {
      const r = e.target.closest('#cfroom button[data-k]'); if (r) { S.room = r.dataset.k; S.s = null; S.q = ''; S.run = []; return page(m); }
      const sb = e.target.closest('[data-s]'); if (sb) { S.s = sb.dataset.s; pickDefaults(); return page(m); }
      const pk = e.target.closest('[data-pick]'); if (pk) { const [t, ...k] = pk.dataset.pick.split('|'); const key = k.join('|') || null; if (t === 'inner') S.inner = key; else S.facade = key; return page(m); }
      if (e.target.closest('[data-all]')) { S.showAll = true; return page(m); }
      if (e.target.closest('#cfadd')) { const c = cabinet(); if (c) { S.run.push({ ...c }); S.width = null; } return page(m); }
      if (e.target.closest('#cfclear')) { S.run = []; return page(m); }
      const rm = e.target.closest('[data-rm]'); if (rm) { S.run.splice(Number(rm.dataset.rm), 1); return page(m); }
    };
    m.oninput = (e) => {
      if (e.target.id === 'cfq') { S.q = e.target.value; clearTimeout(timer); timer = setTimeout(() => page(m).then(() => { const i = $('#cfq'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }), 300); }
      if (e.target.id === 'cfw') { const v = Number(e.target.value), w = struct()?.widths; S.width = v && w && v >= w[0] && v <= w[1] ? v : null; redraw(); }
    };
  }

  window.Configurator = {
    owns: (id) => id === 'config',
    render(id, m, helpers) {
      H = helpers; void H; m.innerHTML = '<p class="sub">Loading…</p>'; wire(m);
      page(m).catch((e) => { m.innerHTML = `<p class="sub">${ESC(e.message)}</p>`; });
    },
  };
})();
