// Project Atom: one module view, opened the same way from every page (PD, 30 Nov 2026: "for each module, it should be the
// same 3D canvas that opens up across different sections, so that it is fully connected ... hooking that overarching view
// of a module to that single opening, wherever it is being called out, so that people can relate to and understand the
// shape and structure of it"). The canvas is web/canvas3d.js (the parts Module Analytics drew with V2's generator); beside
// it, the module's year on R2P quotes from /api/year/module/<id> (src/year.mjs): homes, pieces, spaces, its sizes against
// those Nucleus lists, and what it carries. Any element with data-mv="<module id>" opens it, on any page. Reads only.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
  const money = (v) => (v == null ? '' : v >= 1e7 ? `₹${(v / 1e7).toFixed(2)}Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(1)}L` : `₹${num(v)}`);
  const pc = (x) => (x == null || !Number.isFinite(x) ? '' : x >= 0.995 ? '100%' : x > 0 && x < 0.01 ? '<1%' : `${Math.round(x * 100)}%`);
  const C3 = () => (window.Canvas3D ? Promise.resolve(window.Canvas3D) : new Promise((ok) => window.addEventListener('canvas3d-ready', () => ok(window.Canvas3D), { once: true })));
  const BAND = { std: ['st-ok', 'listed size'], range: ['st-wait', 'made to measure, in range'], nonstd: ['st-back', 'outside its range'], part: ['', 'cut to the site'], unlisted: ['', 'no sizes listed'] };
  const SPACE_ORDER = ['Kitchen', 'Living', 'Bedroom', 'Bathroom', 'Other'];
  const CATN = { boards: 'Boards', prelam: 'Prelam boards', laminates: 'Laminates and finishes', fronts: 'Acrylic, membrane, PU and other fronts', handles: 'Handles', hardware: 'Accessories and fittings', glass: 'Glass and legs', edgebands: 'Edge bands' };
  const CACHE = new Map();
  const get = (id) => { if (!CACHE.has(id)) CACHE.set(id, fetch(`/api/year/module/${id}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)); return CACHE.get(id); };

  // the app's drawer, opened here so any page can call the view without its own helpers
  function drawer(crumb, title, body) {
    $('#dwCrumb').textContent = crumb; $('#dwTitle').textContent = title; $('#dwBody').innerHTML = body;
    $('#drawer').classList.add('wide'); $('#drawer').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); $('#scrim').classList.add('on');
  }
  const band = (k) => `<span class="st ${BAND[k]?.[0] ?? ''}">${ESC(BAND[k]?.[1] ?? k)}</span>`;
  const swatch = (x) => (x.pic ? `<span class="mvsw" style="background-image:url('/pictures/${ESC(x.pic)}')"></span>` : x.hex ? `<span class="mvsw" style="background:${ESC(x.hex)}"></span>` : '<span class="mvsw"></span>');

  async function open(id, opts = {}) {
    id = Number(id);
    drawer(opts.crumb ?? 'Module', `Module ${id}`, '<p class="muted">Loading the module…</p>');
    const d = await get(id), m = d?.module;
    const title = m ? `${m.code}${m.name ? ` · ${m.name}` : ''}` : `Module ${id}`;
    const homes = m ? m.homes.HL + m.homes.DC : 0, cab = m && !m.part;
    const sizeAll = m ? m.std + m.range + m.nonstd + m.unlisted : 0;
    const spaces = m ? SPACE_ORDER.filter((s) => m.spaces[s]).map((s) => `${s} ${num(m.spaces[s])}`).join(' · ') : '';
    const span = m?.span ? `width ${m.span[0][0] === m.span[0][1] ? m.span[0][0] : `${m.span[0][0]} to ${m.span[0][1]}`}, depth ${m.span[1][0] === m.span[1][1] ? m.span[1][0] : `${m.span[1][0]} to ${m.span[1][1]}`}, height ${m.span[2][0] === m.span[2][1] ? m.span[2][0] : `${m.span[2][0]} to ${m.span[2][1]}`} mm` : 'none listed';
    const facts = m ? `<dl class="facts">
        <dt>What it is</dt><dd>${ESC([m.cat, m.sub, m.group, m.kind].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(' · '))}${m.part ? ' · a part cut to the site, no box' : ''}${m.live === false ? ' · switched off in Nucleus' : ''}</dd>
        <dt>Homes</dt><dd><b>${num(homes)}</b> (HomeLane ${num(m.homes.HL)}, DesignCafe ${num(m.homes.DC)})</dd>
        <dt>Pieces</dt><dd><b>${num(m.pieces)}</b> on R2P quotes of the year</dd>
        <dt>By space</dt><dd>${ESC(spaces)}</dd>
        <dt>Value</dt><dd>${money(m.value)} <span class="muted small">at Nucleus selling price, before discount</span></dd>
        <dt>Sizes Nucleus lists</dt><dd>${num(m.listed)}${m.listed ? `: ${ESC(span)}` : ''}</dd>
        ${cab ? `<dt>Sizes on quotes</dt><dd>${num(m.sizes)} different; ${pc(m.std / (sizeAll || 1))} at a listed size, ${pc(m.range / (sizeAll || 1))} made to measure in range, ${pc(m.nonstd / (sizeAll || 1))} outside its range</dd>` : `<dt>Sizes on quotes</dt><dd>${num(m.sizes)} different, each cut to the site</dd>`}
      </dl>` : '<p class="muted">Not on an R2P quote of the last 12 months: the canvas only.</p>';
    const dims = m ? `<h4>The sizes homes chose</h4><div class="tw"><table class="r2pt"><thead><tr><th>Width x depth x height (mm)</th><th class="n">Pieces</th><th>Size</th></tr></thead><tbody>${m.dims.map(([dm, n, k]) => `<tr><td>${ESC(dm)}</td><td class="n">${num(n)}</td><td>${band(k)}</td></tr>`).join('')}</tbody></table></div>${m.sizes > m.dims.length ? `<p class="small muted">The ${num(m.dims.length)} most chosen of ${num(m.sizes)} sizes.</p>` : ''}` : '';
    const carries = m && Object.keys(m.carries).length ? `<h4>What it carries</h4><p class="small muted">Its boards, finishes, handle, accessories, glass, legs and profiles on the quotes, most chosen first, with the pieces of this module that carried each.</p>
      <div class="mvcar">${Object.entries(m.carries).map(([cat, xs]) => `<div><h5>${ESC(CATN[cat] ?? cat)}</h5>${xs.map((x) => `<div class="mvit" title="${ESC(x.sub ?? '')}">${swatch(x)}<span>${ESC(x.name)}</span><span class="muted">${num(x.pieces)}</span></div>`).join('')}</div>`).join('')}</div>` : '';
    drawer(opts.crumb ?? 'Module', title, `<div class="mvgrid"><div><div id="mvcanvas"></div><p class="small muted">Drag to turn, wheel to zoom; take it apart, or show its structure, inner set or facade alone. Its parts as V2's generator builds them at the module's reference size.</p></div><div>${facts}</div></div>${dims}${carries}`);
    const host = $('#mvcanvas');
    if (m && !m.has3d) { host.innerHTML = '<div class="nopic">No 3D for this module yet: Module Analytics has not drawn its parts.</div>'; return; }
    try { const c3 = await C3(); await c3.panel(host, id, { layer: 'all', height: 340 }); } catch { host.innerHTML = '<div class="nopic">The 3D canvas could not open.</div>'; }
  }

  // still pictures for cards: <img data-mvsnap="<id>">, drawn a few at a time as they scroll into view
  const QUEUE = []; let busy = false;
  async function drain() {
    if (busy) return; busy = true;
    try { const c3 = await C3(); while (QUEUE.length) { const el = QUEUE.shift(); if (!el.isConnected || el.dataset.done) continue; el.dataset.done = '1'; const url = await c3.snap(Number(el.dataset.mvsnap), 'all', 240, 180).catch(() => null); if (url) el.src = url; else el.replaceWith(Object.assign(document.createElement('div'), { className: 'nopic', textContent: 'no 3D yet' })); } } finally { busy = false; }
  }
  const IO = 'IntersectionObserver' in window ? new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { IO.unobserve(e.target); QUEUE.push(e.target); } drain(); }, { rootMargin: '200px' }) : null;
  function thumbs(root) { for (const el of root.querySelectorAll('img[data-mvsnap]')) { if (IO) IO.observe(el); else QUEUE.push(el); } if (!IO) drain(); }

  // any data-mv anywhere opens the one view
  document.addEventListener('click', (e) => { const el = e.target.closest('[data-mv]'); if (!el) return; e.preventDefault(); e.stopPropagation(); open(el.dataset.mv, { crumb: el.dataset.mvCrumb }); }, true);
  window.ModuleView = { open, thumbs };
})();
