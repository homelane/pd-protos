/* ER.html (npm run er): draws the data tools/er.mjs embedded. Plain script, no libraries. */
(() => {
  const D = JSON.parse(document.getElementById('er-data').textContent)
  const $ = (s, el = document) => el.querySelector(s)
  const $$ = (s, el = document) => [...el.querySelectorAll(s)]
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const fmt = (n) => (n == null ? '' : Number(n).toLocaleString('en-IN'))
  const prefs = (() => { try { return JSON.parse(localStorage.getItem('protos-er') || '{}') } catch { return {} } })()
  const keep = (k, v) => { prefs[k] = v; try { localStorage.setItem('protos-er', JSON.stringify(prefs)) } catch {} }
  const PROV = new Set(['src_system', 'src_ref', 'src_hash', 'run_id', 'raw'])
  const TABS = [['overview', 'Overview'], ['aicore', 'AICore'], ['homebook', 'Homebook'], ['sku', 'SKU Creator'], ['skuv2', 'SKU Creator V2'], ['files', 'Files']]
  const KINDS = { fk: 'Declared keys', logical: 'Undeclared links', view: 'What views read', fold: 'Folded from', prov: 'Provenance' }
  const KIND_BADGE = { fk: 'key', logical: 'by name', view: 'view reads', fold: 'folded', prov: 'provenance' }
  const T = D.totals
  const tableCount = (id) => {
    if (id === 'files') return D.files.length
    const s = D.stores[id]
    return s ? Object.keys(s.tables).length : null
  }
  const when = new Date(D.generated).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

  const app = document.getElementById('app')
  app.innerHTML = `<header class="top"><div class="top__in">
      <h1>Protos data model</h1>
      <p class="sub">${T.tables} tables, ${T.views} views and ${T.links} links in ${T.databases || 3} databases · ${T.entities} Homebook entities from ${T.events} event types · ${T.files} file stores · generated ${esc(when)} by <code>npm run er</code></p>
      <nav class="tabs" role="tablist">${TABS.map(([id, label]) => `<button class="tab" role="tab" data-tab="${id}" aria-selected="false">${label}${tableCount(id) != null ? `<span class="n">${tableCount(id)}</span>` : ''}</button>`).join('')}</nav>
    </div></header>
    <main>${TABS.map(([id]) => `<section class="page" id="p-${id}" hidden></section>`).join('')}</main>
    <aside class="drawer" aria-hidden="true"><div class="drawer__h"><div><div class="muted small" id="d-kind"></div><h2 id="d-name"></h2></div><button class="x" type="button" aria-label="Close">×</button></div><div class="drawer__b" id="d-body"></div></aside>`

  // ---------------------------------------------------------------- routing
  const rendered = {}
  const ctxs = {}
  let current = null
  function show(tab, table) {
    if (!TABS.some(([id]) => id === tab)) tab = 'overview'
    current = tab
    $$('.tab').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)))
    $$('.page').forEach((p) => (p.hidden = p.id !== `p-${tab}`))
    if (!rendered[tab]) { rendered[tab] = true; RENDER[tab]() }
    if (ctxs[tab]) { layout(ctxs[tab]); if (table) select(ctxs[tab], table, true) }
    else if (!table) closeDrawer()
    keep('tab', tab)
    const hash = `#${tab}${table ? `/${encodeURIComponent(table)}` : ''}`
    if (location.hash !== hash) history.replaceState(null, '', hash)
  }
  $$('.tab').forEach((b) => b.addEventListener('click', () => { closeDrawer(); show(b.dataset.tab) }))
  window.addEventListener('hashchange', () => fromHash())
  function fromHash() {
    const [tab, table] = location.hash.slice(1).split('/')
    show(tab || prefs.tab || 'overview', table ? decodeURIComponent(table) : null)
  }
  const go = (tab, table) => show(tab, table)

  // ---------------------------------------------------------------- overview
  function renderOverview() {
    const p = $('#p-overview')
    const sys = Object.fromEntries(D.systems.map((s) => [s.id, s]))
    p.innerHTML = `<p class="lede">Everything Protos keeps, drawn from each store’s own schema. Four databases: <b>Homebook</b>, the ledger every app writes to; <b>AICore</b>, the read-only copy of every app built for querying; <b>SKU Creator</b>, where the catalogue comes from; and <b>SKU Creator V2</b>, the next catalogue engine on its own Postgres, which SpaceCraft v3 prices on when its Catalogue menu says V2. SpaceCraft, Timeline and the website keep files. Pick a tab for its tables, and click a table for its columns and links.</p>
      <div class="stats">
        ${stat(T.tables, `tables in ${T.databases || 3} databases`)}${stat(T.views, 'AICore views')}${stat(T.links, 'keys and links between tables')}
        ${stat(T.events, `Homebook event types, in ${T.entities} entities`)}${stat(T.files, 'file stores')}
      </div>
      <div class="mapwrap">
        <div class="card"><h2>How the apps hand off</h2><p class="muted small" style="margin:0 0 6px">Solid: an app writes to another. Dashed: AICore reads, never writes back. Click a store to open its tables.</p><div id="sysmap"></div></div>
        <div class="card"><h2>Hand-offs</h2><ol class="flows">${D.flows.map(([a, b, what], i) => `<li data-f="${i}"><span class="ft">${esc(sys[a].name)} → ${esc(sys[b].name)}</span><span></span><span class="fw">${esc(what)}</span></li>`).join('')}</ol></div>
      </div>
      <h3>The ids that join the apps</h3>
      <div class="card" style="overflow-x:auto"><table class="tbl-keys"><tbody>${D.keys.map(([what, form, where]) => `<tr><th>${esc(what)}<div class="muted small" style="font-weight:400">${esc(form)}</div></th><td>${where.map(([app, col]) => `<div><span class="muted">${esc(app)}</span> <code>${esc(col)}</code></div>`).join('')}</td></tr>`).join('')}</tbody></table></div>
      <h3>How to read the diagrams</h3>
      <div class="card legend">
        <span>${legendSvg('fk')} a declared foreign key: many rows on the forked end, one on the barred end</span>
        <span>${legendSvg('logical')} a link the schema doesn’t declare, joined by a column’s value</span>
        <span>${legendSvg('view')} what a view reads, or what an entity is folded from</span>
        <span><b class="col__k" style="color:var(--pk);background:var(--pk-bg);padding:0 4px;border-radius:4px;font-size:10px">PK</b> primary key <b class="col__k" style="color:var(--fk);background:var(--fk-bg);padding:0 4px;border-radius:4px;font-size:10px;margin-left:6px">FK</b> refers to another table <b class="col__k" style="background:var(--soft);padding:0 4px;border-radius:4px;font-size:10px;margin-left:6px">UQ</b> unique</span>
        <span>Every AICore row also says which source and run wrote it (<code>src_system</code>, <code>src_ref</code>, <code>src_hash</code>, <code>run_id</code>, <code>raw</code>): hidden until you tick Provenance.</span>
      </div>
      <p class="foot">Generated by <code>npm run er</code> (tools/er.mjs) from AICore’s migrations, SKU Creator’s schema and migrations, SKU Creator V2’s schema (packages/store/src/schema.ts), Homebook’s ledger tables and event vocabulary, and the newest file in each file store. Links a schema doesn’t declare are listed in tools/er.mjs with what they join. Edit the schemas, not this page.</p>`
    drawSystems($('#sysmap'))
  }
  const stat = (n, label) => `<div class="stat"><b>${fmt(n)}</b><span>${esc(label)}</span></div>`
  function legendSvg(kind) {
    const dash = kind === 'logical' ? ' stroke-dasharray="6 4"' : kind === 'view' ? ' stroke-dasharray="1.5 4" stroke-linecap="round"' : ''
    const col = kind === 'view' ? 'var(--view)' : 'var(--edge)'
    const mk = kind === 'view' ? `<path d="M56 7 L49 3 L49 11 Z" fill="${col}"/>` : `<path d="M2 2 L12 7 M2 7 L12 7 M2 12 L12 7 M50 2 L50 12" stroke="${col}" stroke-width="1.4" fill="none"/>`
    return `<svg width="58" height="14" viewBox="0 0 58 14" aria-hidden="true"><path d="M2 7 L56 7" stroke="${col}" stroke-width="1.6"${dash}/>${mk}</svg>`
  }

  function drawSystems(host) {
    const W = 1300, H = 590, NW = 200, NH = 76
    const POS = { website: [40, 40], spacecraft: [40, 262], v5: [40, 484], homebook: [380, 110], engine: [380, 330], timeline: [720, 40], sku: [720, 262], aicore: [720, 484], showcase: [380, 500], skuv2: [1060, 150] }
    const sys = Object.fromEntries(D.systems.map((s) => [s.id, s]))
    const box = (id) => { const [x, y] = POS[id]; return { x, y, cx: x + NW / 2, cy: y + NH / 2 } }
    // pick the sides an edge leaves and enters by, then spread the edges that share a side along it
    const ends = D.flows.map(([a, b], i) => {
      const A = box(a), B = box(b), dx = B.cx - A.cx, dy = B.cy - A.cy
      const horiz = Math.abs(dx) * (NH / NW) > Math.abs(dy) * 0.8
      const sa = horiz ? (dx > 0 ? 'r' : 'l') : dy > 0 ? 'b' : 't'
      const sb = horiz ? (dx > 0 ? 'l' : 'r') : dy > 0 ? 't' : 'b'
      return { i, a, b, sa, sb }
    })
    const slots = {}
    const add = (node, side, i, other) => ((slots[`${node}|${side}`] = slots[`${node}|${side}`] || []).push({ i, other }))
    ends.forEach((e) => { add(e.a, e.sa, e.i, e.b); add(e.b, e.sb, e.i, e.a) })
    const at = {}
    for (const [k, list] of Object.entries(slots)) {
      const [node, side] = k.split('|')
      const vertical = side === 'l' || side === 'r'
      list.sort((p, q) => (vertical ? box(p.other).cy - box(q.other).cy : box(p.other).cx - box(q.other).cx))
      const B = box(node)
      list.forEach((s, j) => {
        const f = (j + 1) / (list.length + 1)
        const pt = side === 'l' ? [B.x, B.y + NH * f] : side === 'r' ? [B.x + NW, B.y + NH * f] : side === 't' ? [B.x + NW * f, B.y] : [B.x + NW * f, B.y + NH]
        at[`${s.i}|${node}`] = { pt, side }
      })
    }
    const N = { l: [-1, 0], r: [1, 0], t: [0, -1], b: [0, 1] }
    const paths = ends.map((e) => {
      const s = at[`${e.i}|${e.a}`], t = at[`${e.i}|${e.b}`]
      const [x1, y1] = s.pt, [x2, y2] = t.pt
      const d = Math.max(40, Math.hypot(x2 - x1, y2 - y1) * 0.38)
      const c1 = [x1 + N[s.side][0] * d, y1 + N[s.side][1] * d], c2 = [x2 + N[t.side][0] * d, y2 + N[t.side][1] * d]
      // the arrowhead points into the node, against the side's normal
      const [nx, ny] = N[t.side], hx = x2 + nx * 9, hy = y2 + ny * 9
      const head = `M${x2} ${y2} L${hx - ny * 4.5} ${hy + nx * 4.5} L${hx + ny * 4.5} ${hy - nx * 4.5} Z`
      const read = e.b === 'aicore'
      return `<g data-f="${e.i}"><path class="flow${read ? ' read' : ''}" d="M${x1} ${y1} C${c1[0]} ${c1[1]}, ${c2[0]} ${c2[1]}, ${x2} ${y2}"/><path class="head" d="${head}"/></g>`
    })
    const nodes = D.systems.map((s) => {
      const [x, y] = POS[s.id]
      const db = /PGlite/.test(s.store)
      const tabs = s.tab ? ` data-tab="${s.tab}"` : ''
      return `<g class="node${db ? ' is-db' : ''}" data-n="${s.id}"${tabs} tabindex="${s.tab ? 0 : -1}" role="${s.tab ? 'link' : 'img'}" aria-label="${esc(s.name)}"><rect x="${x}" y="${y}" width="${NW}" height="${NH}" rx="12"/>
        <text class="t" x="${x + 14}" y="${y + 30}">${esc(s.name)}</text><text class="s" x="${x + 14}" y="${y + 51}">${esc(s.store)}</text><text class="s" x="${x + 14}" y="${y + 67}">${esc(s.port)}</text></g>`
    })
    host.innerHTML = `<svg class="sysmap" viewBox="0 0 ${W} ${H}" role="img" aria-label="How the apps hand off data">${paths.join('')}${nodes.join('')}</svg>`
    const svg = $('svg', host)
    const on = (fs) => {
      $$('[data-f]', svg).forEach((g) => { const hit = fs.includes(Number(g.dataset.f)); $$('path', g).forEach((p) => p.classList.toggle('on', hit)) })
      $$('.flows li').forEach((li) => li.classList.toggle('on', fs.includes(Number(li.dataset.f))))
    }
    $$('.node', svg).forEach((n) => {
      const fs = D.flows.map((f, i) => (f[0] === n.dataset.n || f[1] === n.dataset.n ? i : -1)).filter((i) => i >= 0)
      n.addEventListener('mouseenter', () => { n.classList.add('on'); on(fs) })
      n.addEventListener('mouseleave', () => { n.classList.remove('on'); on([]) })
      const open = () => n.dataset.tab && go(n.dataset.tab)
      n.addEventListener('click', open)
      n.addEventListener('keydown', (e) => { if (e.key === 'Enter') open() })
    })
    $$('.flows li').forEach((li) => {
      li.addEventListener('mouseenter', () => on([Number(li.dataset.f)]))
      li.addEventListener('mouseleave', () => on([]))
    })
  }

  // ---------------------------------------------------------------- a store's diagram
  function renderStore(id) {
    const S = D.stores[id]
    const p = $(`#p-${id}`)
    const kinds = [...new Set(S.links.map((l) => l.kind))].filter((k) => KINDS[k])
    const saved = prefs[`kinds-${id}`] || {}
    const ctx = { id, S, zoom: prefs[`zoom-${id}`] || 1, cols: prefs[`cols-${id}`] || 'keys', kinds: Object.fromEntries(kinds.map((k) => [k, saved[k] ?? !['prov', 'view'].includes(k)])), pinned: null, cards: new Map(), laneOf: {} }
    ctxs[id] = ctx
    const meta = analyse(S)
    ctx.meta = meta
    const n = Object.values(S.tables)
    const counts = [
      n.filter((t) => !t.view && !t.entity).length && `${n.filter((t) => !t.view && !t.entity).length} tables`,
      n.filter((t) => t.view).length && `${n.filter((t) => t.view).length} views`,
      n.filter((t) => t.entity).length && `${n.filter((t) => t.entity).length} entities`,
      `${S.links.filter((l) => l.kind === 'fk').length} declared keys`,
      `${S.links.filter((l) => l.kind === 'logical').length} undeclared links`,
    ].filter(Boolean).join(', ')
    p.innerHTML = `<div class="store__head"><h2>${esc(S.name)}</h2><p>${esc(S.blurb)}</p></div>
      <p class="store__meta">${esc(S.kind)} · <code>${esc(S.where)}</code> · ${counts}${S.counts.note ? ` · ${esc(S.counts.note)}` : ''}</p>
      <div class="toolbar">
        <input class="search" type="search" placeholder="Find a table, column or event" aria-label="Find a table, column or event">
        <div class="seg" role="group" aria-label="Columns"><button type="button" data-cols="keys">Keys</button><button type="button" data-cols="all">All columns</button></div>
        ${kinds.map((k) => `<label class="chk"><input type="checkbox" data-kind="${k}"${ctx.kinds[k] ? ' checked' : ''}> ${KINDS[k]}</label>`).join('')}
        <div class="zoom"><button type="button" data-z="-" aria-label="Zoom out">−</button><output>100%</output><button type="button" data-z="+" aria-label="Zoom in">+</button><button type="button" class="fit" data-z="fit">Fit</button></div>
      </div>
      <div class="viewport"><div class="sizer"><div class="canvas"><svg class="edges" xmlns="http://www.w3.org/2000/svg"></svg>
        <div class="lanes">${S.lanes.map((ln) => `<div class="lane"><div class="lane__h"><b>${esc(ln.title)}</b>${ln.note ? `<span>${esc(ln.note)}</span>` : ''}</div><div class="lane__list">${ln.items.map((t) => { ctx.laneOf[t] = ln.title; return card(S, meta, S.tables[t]) }).join('')}</div></div>`).join('')}</div>
      </div></div></div>`
    ctx.vp = $('.viewport', p); ctx.sizer = $('.sizer', p); ctx.canvas = $('.canvas', p); ctx.svg = $('.edges', p)
    $$('.tbl', p).forEach((el) => ctx.cards.set(el.dataset.t, el))
    setCols(ctx, ctx.cols)
    $$('[data-cols]', p).forEach((b) => b.addEventListener('click', () => { setCols(ctx, b.dataset.cols); layout(ctx) }))
    $$('[data-kind]', p).forEach((c) => c.addEventListener('change', () => {
      ctx.kinds[c.dataset.kind] = c.checked
      keep(`kinds-${id}`, ctx.kinds)
      if (c.dataset.kind === 'prov') ctx.canvas.classList.toggle('prov', c.checked)
      layout(ctx)
    }))
    ctx.canvas.classList.toggle('prov', !!ctx.kinds.prov)
    $$('[data-z]', p).forEach((b) => b.addEventListener('click', () => zoom(ctx, b.dataset.z)))
    ctx.vp.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(ctx, e.deltaY < 0 ? '+' : '-') } }, { passive: false })
    const search = $('.search', p)
    search.addEventListener('input', () => find(ctx, search.value))
    search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const hit = [...ctx.cards.values()].find((c) => c.classList.contains('hit')); if (hit) select(ctx, hit.dataset.t, true) } if (e.key === 'Escape') { search.value = ''; find(ctx, '') } })
    // hover traces a table's links; a click pins it and opens its details
    ctx.cards.forEach((el, name) => {
      el.addEventListener('mouseenter', () => { if (!ctx.pinned) focus(ctx, name) })
      el.addEventListener('mouseleave', () => { if (!ctx.pinned) focus(ctx, null) })
      el.addEventListener('click', (e) => { e.stopPropagation(); if (ctx.moved) return; ctx.pinned === name ? unpin(ctx) : select(ctx, name, false) })
    })
    ctx.svg.addEventListener('mouseover', (e) => { const g = e.target.closest('g[data-i]'); if (g && !ctx.pinned) focusLink(ctx, Number(g.dataset.i)) })
    ctx.svg.addEventListener('mouseout', (e) => { if (e.target.closest('g[data-i]') && !ctx.pinned) focus(ctx, null) })
    ctx.svg.addEventListener('click', (e) => { const g = e.target.closest('g[data-i]'); if (g) { e.stopPropagation(); const l = S.links[Number(g.dataset.i)]; select(ctx, l.from, true) } })
    pan(ctx)
  }

  /** Which columns are keys, refer elsewhere or are unique, and the links of each table. */
  function analyse(S) {
    const fk = {}, lfk = {}, linksOf = {}
    S.links.forEach((l, i) => {
      if (l.kind === 'fk') for (const c of l.fromCols) (fk[l.from] = fk[l.from] || new Set()).add(c)
      if (l.kind === 'logical') for (const c of l.fromCols) (lfk[l.from] = lfk[l.from] || new Set()).add(c)
      ;(linksOf[l.from] = linksOf[l.from] || []).push(i)
      if (l.to !== l.from) (linksOf[l.to] = linksOf[l.to] || []).push(i)
    })
    return { fk, lfk, linksOf }
  }
  function colInfo(meta, t, c) {
    const pk = (t.pk || []).includes(c.name)
    const f = meta.fk[t.name] && meta.fk[t.name].has(c.name)
    const lf = !f && meta.lfk[t.name] && meta.lfk[t.name].has(c.name)
    const uq = !pk && (t.uniques || []).some((u) => u.length === 1 && u[0] === c.name)
    return { pk, f, lf, uq, key: pk || f || lf || uq || t.entity, prov: PROV.has(c.name) && !t.entity && !t.view }
  }
  function card(S, meta, t) {
    const rows = t.entity ? t.columns.reduce((a, c) => a + (c.count || 0), 0) : S.counts.rows ? S.counts.rows[t.name] : null
    const rowsTxt = t.entity ? (t.columns.some((c) => c.count != null) ? `${fmt(rows)} events` : '') : t.view ? 'view' : rows != null ? `${fmt(rows)} rows` : ''
    let hiddenKeys = 0, prov = 0
    const lis = t.columns.map((c) => {
      const k = colInfo(meta, t, c)
      if (!k.key && !k.prov) hiddenKeys++
      if (k.prov) prov++
      const tag = k.pk ? 'PK' : k.f || k.lf ? 'FK' : k.uq ? 'UQ' : ''
      const cls = ['col', k.pk && 'col--pk', (k.f || k.lf) && 'col--fk', k.uq && 'col--uq', k.key && 'col--key', k.prov && 'col--prov', t.entity && 'col--ev'].filter(Boolean).join(' ')
      const type = t.entity ? (c.count != null ? fmt(c.count) : '') : c.type
      return `<li class="${cls}" data-c="${esc(c.name)}" title="${esc(c.comment || '')}"><span class="col__k">${tag}</span><span class="col__n">${esc(c.name)}</span><span class="col__t">${esc(type)}</span></li>`
    })
    const label = t.label || t.name
    const reads = t.view && t.reads && t.reads.length ? `reads ${t.reads.join(', ')}` : ''
    return `<article class="tbl${t.view ? ' tbl--view' : ''}${t.entity ? ' tbl--entity' : ''}" data-t="${esc(t.name)}" tabindex="0">
      <header class="tbl__h"><span class="tbl__name">${esc(label)}</span><span class="tbl__rows">${esc(rowsTxt)}</span></header>
      ${t.entity && t.state ? `<div class="tbl__state">${esc(t.state)}</div>` : ''}
      <ul class="cols">${lis.join('')}</ul>
      <div class="tbl__more"><span class="m-keys">${hiddenKeys ? `+ ${hiddenKeys} more column${hiddenKeys === 1 ? '' : 's'}` : ''}${reads ? `${hiddenKeys ? ' · ' : ''}${esc(reads)}` : ''}</span><span class="m-all">${prov ? `+ ${prov} provenance columns` : ''}</span></div>
    </article>`
  }
  function setCols(ctx, mode) {
    ctx.cols = mode
    keep(`cols-${ctx.id}`, mode)
    ctx.canvas.classList.toggle('keys', mode === 'keys')
    $$(`#p-${ctx.id} [data-cols]`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cols === mode)))
  }

  // ---- layout: size the canvas for the zoom, then draw the links
  function layout(ctx) {
    if ($(`#p-${ctx.id}`).hidden) return
    ctx.canvas.style.transform = `scale(${ctx.zoom})`
    ctx.natural = { w: ctx.canvas.offsetWidth, h: ctx.canvas.offsetHeight }
    ctx.sizer.style.width = `${ctx.natural.w * ctx.zoom}px`
    ctx.sizer.style.height = `${ctx.natural.h * ctx.zoom}px`
    $('output', $(`#p-${ctx.id}`)).textContent = `${Math.round(ctx.zoom * 100)}%`
    drawLinks(ctx)
    if (ctx.pinned) focus(ctx, ctx.pinned)
  }
  function zoom(ctx, how) {
    const steps = [0.25, 0.33, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5]
    const vp = ctx.vp, old = ctx.zoom
    const cx = (vp.scrollLeft + vp.clientWidth / 2) / old, cy = (vp.scrollTop + vp.clientHeight / 2) / old
    if (how === 'fit') ctx.zoom = Math.max(0.25, Math.min(1, (vp.clientWidth - 6) / ctx.natural.w))
    else {
      const i = steps.findIndex((s) => s >= old - 1e-6)
      ctx.zoom = how === '+' ? steps[Math.min(steps.length - 1, (steps[i] > old + 1e-6 ? i : i + 1))] : steps[Math.max(0, i - 1)]
    }
    keep(`zoom-${ctx.id}`, ctx.zoom)
    layout(ctx)
    vp.scrollLeft = cx * ctx.zoom - vp.clientWidth / 2
    vp.scrollTop = how === 'fit' ? 0 : cy * ctx.zoom - vp.clientHeight / 2
  }
  function pan(ctx) {
    const vp = ctx.vp
    let start = null
    vp.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('.tbl') || e.target.closest('g[data-i]')) return
      start = { x: e.clientX, y: e.clientY, l: vp.scrollLeft, t: vp.scrollTop }
      ctx.moved = false
    })
    window.addEventListener('pointermove', (e) => {
      if (!start) return
      const dx = e.clientX - start.x, dy = e.clientY - start.y
      if (Math.abs(dx) + Math.abs(dy) > 4) { ctx.moved = true; vp.classList.add('drag') }
      vp.scrollLeft = start.l - dx; vp.scrollTop = start.t - dy
    })
    window.addEventListener('pointerup', () => {
      if (start && !ctx.moved && ctx.pinned) unpin(ctx)
      start = null; vp.classList.remove('drag')
      setTimeout(() => (ctx.moved = false), 0)
    })
  }

  // ---- links: horizontal curves from the referring column to the referred one; crow's foot on the many end
  function drawLinks(ctx) {
    const { S, canvas, svg } = ctx
    const z = ctx.zoom, cr = canvas.getBoundingClientRect()
    const box = (el) => { const r = el.getBoundingClientRect(); return { l: (r.left - cr.left) / z, t: (r.top - cr.top) / z, w: r.width / z, h: r.height / z } }
    const rowOf = (cardEl, cols) => {
      for (const c of cols || []) {
        const li = cardEl.querySelector(`li[data-c="${CSS.escape(c)}"]`)
        if (li && li.offsetParent !== null) return li
      }
      return cardEl.querySelector('.tbl__h')
    }
    const out = []
    const loops = {}
    S.links.forEach((l, i) => {
      if (!ctx.kinds[l.kind]) return
      const a = ctx.cards.get(l.from), b = ctx.cards.get(l.to)
      if (!a || !b) return
      const A = box(a), B = box(b), ra = box(rowOf(a, l.fromCols)), rb = box(rowOf(b, l.toCols))
      const ya = ra.t + ra.h / 2, yb = rb.t + rb.h / 2
      const acx = A.l + A.w / 2, bcx = B.l + B.w / 2
      let d, sx, ex, ds, de
      if (Math.abs(acx - bcx) < 4) {
        // same lane (or the same table): out on the right and back
        const k = (loops[l.from + l.to] = (loops[l.from + l.to] || 0) + 1)
        sx = A.l + A.w; ex = B.l + B.w; ds = 1; de = -1
        const outX = Math.max(sx, ex) + 22 + ((i * 7) % 28) + k * 4
        const y2 = l.from === l.to ? Math.min(yb, ya - 14) : yb
        d = `M${sx} ${ya} C${outX} ${ya}, ${outX} ${y2}, ${ex} ${y2}`
        return out.push(group(l, i, d, sx, ya, ds, ex, y2, de))
      }
      if (bcx > acx) { sx = A.l + A.w; ex = B.l; ds = 1; de = 1 } else { sx = A.l; ex = B.l + B.w; ds = -1; de = -1 }
      const dx = Math.max(36, Math.abs(ex - sx) * 0.45)
      d = `M${sx} ${ya} C${sx + ds * dx} ${ya}, ${ex - de * dx} ${yb}, ${ex} ${yb}`
      out.push(group(l, i, d, sx, ya, ds, ex, yb, de))
    })
    svg.setAttribute('width', ctx.natural.w)
    svg.setAttribute('height', ctx.natural.h)
    svg.innerHTML = out.join('')
  }
  function group(l, i, d, sx, sy, ds, ex, ey, de) {
    let mk
    if (l.kind === 'view' || l.kind === 'fold') {
      const hx = ex - de * 8
      mk = `<path class="mk" d="M${ex} ${ey} L${hx} ${ey - 4} L${hx} ${ey + 4} Z"/>`
    } else {
      // many at the referring end: three prongs meeting 10px out; one at the referred end: a bar
      const fx = sx + ds * 10, bx = ex - de * 7
      mk = `<path class="mk" d="M${sx} ${sy - 5} L${fx} ${sy} M${sx} ${sy} L${fx} ${sy} M${sx} ${sy + 5} L${fx} ${sy} M${bx} ${ey - 5} L${bx} ${ey + 5}"/>`
    }
    const title = `${l.from}${l.fromCols.length ? ` (${l.fromCols.join(', ')})` : ''} → ${l.to}${l.toCols.length ? ` (${l.toCols.join(', ')})` : ''}${l.label ? `: ${l.label}` : ''}`
    return `<g class="k-${l.kind}" data-i="${i}"><title>${esc(title.replace(/^e:/, '').replace(/→ e:/, '→ '))}</title><path class="hit" d="${d}"/><path class="ln" d="${d}"/>${mk}</g>`
  }

  // ---- focus, select, find
  function focus(ctx, name) {
    const { canvas, svg, meta, S } = ctx
    ctx.cards.forEach((el) => el.classList.remove('on', 'near'))
    $$('g[data-i]', svg).forEach((g) => g.classList.remove('on'))
    if (!name) { canvas.classList.remove('focus'); return }
    canvas.classList.add('focus')
    const el = ctx.cards.get(name)
    if (el) el.classList.add('on')
    for (const i of meta.linksOf[name] || []) {
      const l = S.links[i]
      if (!ctx.kinds[l.kind]) continue
      const g = svg.querySelector(`g[data-i="${i}"]`)
      if (g) g.classList.add('on')
      const other = l.from === name ? l.to : l.from
      const o = ctx.cards.get(other)
      if (o && other !== name) o.classList.add('near')
    }
  }
  function focusLink(ctx, i) {
    const l = ctx.S.links[i]
    focus(ctx, null)
    ctx.canvas.classList.add('focus')
    const g = ctx.svg.querySelector(`g[data-i="${i}"]`)
    if (g) g.classList.add('on')
    ;[l.from, l.to].forEach((t) => { const el = ctx.cards.get(t); if (el) el.classList.add('on') })
  }
  function select(ctx, name, scroll) {
    if (!ctx.S.tables[name]) return
    ctx.pinned = name
    focus(ctx, name)
    openTable(ctx, name)
    history.replaceState(null, '', `#${ctx.id}/${encodeURIComponent(name)}`)
    if (scroll) {
      const el = ctx.cards.get(name)
      const vp = ctx.vp, cr = ctx.canvas.getBoundingClientRect(), r = el.getBoundingClientRect()
      vp.scrollTo({ left: vp.scrollLeft + (r.left - vp.getBoundingClientRect().left) - 60, top: vp.scrollTop + (r.top - vp.getBoundingClientRect().top) - 50, behavior: 'smooth' })
      void cr
    }
  }
  function unpin(ctx) {
    ctx.pinned = null
    focus(ctx, null)
    closeDrawer()
    history.replaceState(null, '', `#${ctx.id}`)
  }
  function find(ctx, q) {
    q = q.trim().toLowerCase()
    ctx.canvas.classList.toggle('searching', !!q)
    ctx.cards.forEach((el, name) => {
      const t = ctx.S.tables[name]
      const hit = !!q && [(t.label || t.name), ...t.columns.map((c) => c.name), t.comment || ''].some((s) => String(s).toLowerCase().includes(q))
      el.classList.toggle('hit', hit)
    })
  }

  // ---- the details drawer
  const drawer = $('.drawer')
  $('.x', drawer).addEventListener('click', () => { const c = ctxs[current]; c ? unpin(c) : closeDrawer() })
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drawer.classList.contains('open')) { const c = ctxs[current]; c ? unpin(c) : closeDrawer() } })
  function closeDrawer() { drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true') }
  function openTable(ctx, name) {
    const { S, meta } = ctx
    const t = S.tables[name]
    const label = t.label || t.name
    $('#d-kind').textContent = `${S.name} · ${ctx.laneOf[name] || ''}${t.view ? ' · view' : t.entity ? ' · folded from events' : ''}`
    $('#d-name').textContent = label
    const rows = S.counts.rows ? S.counts.rows[name] : null
    const sources = S.counts.sources ? S.counts.sources[name] : null
    const kv = [
      rows != null && ['Rows', fmt(rows)],
      sources && sources.length && ['Written by', sources.map((s) => `${esc(s.system)} (${fmt(s.rows)})`).join(', ')],
      t.pk && t.pk.length && ['Primary key', `<code>${esc(t.pk.join(', '))}</code>`],
      t.uniques && t.uniques.length && ['Unique', t.uniques.map((u) => `<code>${esc(u.join(', '))}</code>`).join(' ')],
      t.state && ['Kept in deriveOrder as', `<code>${esc(t.state)}</code>`],
      t.reads && t.reads.length && ['Reads', t.reads.map((r) => `<a data-go="${esc(r)}">${esc(r)}</a>`).join(', ')],
      t.onDisk && ['On disk', `<code>${esc(t.onDisk)}</code>`],
    ].filter(Boolean)
    const colRows = t.columns.map((c) => {
      const k = colInfo(meta, t, c)
      const tag = k.pk ? '<span class="badge">PK</span>' : k.f ? '<span class="badge fk">FK</span>' : k.lf ? '<span class="badge logical">FK</span>' : k.uq ? '<span class="badge">UQ</span>' : ''
      const type = t.entity ? `${esc(c.type)}${c.count != null ? ` · ${fmt(c.count)} now` : ''}` : esc(c.type) + (c.notnull ? '' : '')
      return `<tr><td class="n">${tag}${esc(c.name)}</td><td class="t">${type}</td></tr>${c.comment ? `<tr><td class="c" colspan="2">${esc(c.comment)}</td></tr>` : ''}`
    }).join('')
    // what it refers to and what refers to it; the views that read it apart; provenance only when it is ticked
    const rel = (meta.linksOf[name] || []).map((i) => S.links[i]).filter((l) => l.kind !== 'prov' || ctx.kinds.prov)
    const outs = rel.filter((l) => l.from === name && l.kind !== 'view'), ins = rel.filter((l) => l.to === name && l.from !== name && l.kind !== 'view')
    const readBy = rel.filter((l) => l.kind === 'view' && l.from === name).map((l) => l.to)
    if (readBy.length) kv.push(['Read by views', readBy.map((r) => `<a data-go="${esc(r)}">${esc(r)}</a>`).join(', ')])
    const show = (n) => esc((S.tables[n] && S.tables[n].label) || n)
    const li = (l, other, dir) => `<li><span class="badge ${l.kind}">${KIND_BADGE[l.kind]}</span>${dir} <a data-go="${esc(other)}">${show(other)}</a>${l.fromCols.length || l.toCols.length ? ` <span class="muted mono">${esc(l.fromCols.join(', '))}${l.toCols.length ? ` → ${esc(l.toCols.join(', '))}` : ''}</span>` : ''}${l.label ? `<div class="muted small">${esc(l.label)}</div>` : ''}</li>`
    $('#d-body').innerHTML = `${t.comment ? `<p>${esc(t.comment)}</p>` : ''}
      ${kv.length ? `<dl class="kv">${kv.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}
      ${outs.length ? `<h3>Refers to</h3><ul class="rel">${outs.map((l) => li(l, l.to, '→')).join('')}</ul>` : ''}
      ${ins.length ? `<h3>Referred to by</h3><ul class="rel">${ins.map((l) => li(l, l.from, '←')).join('')}</ul>` : ''}
      <h3>${t.entity ? `Event types (${t.columns.length})` : `Columns (${t.columns.length})`}</h3>
      <table class="dcols"><tbody>${colRows}</tbody></table>`
    $$('#d-body [data-go]').forEach((a) => a.addEventListener('click', () => select(ctx, a.dataset.go, true)))
    drawer.classList.add('open')
    drawer.setAttribute('aria-hidden', 'false')
  }

  // ---------------------------------------------------------------- files
  function renderFiles() {
    const p = $('#p-files')
    const LANES = [['spacecraft', 'SpaceCraft'], ['catalogue', 'Catalogue export'], ['timeline', 'Timeline'], ['web', 'Website'], ['homebook', 'Homebook’s files']]
    const evEntity = {}
    const hb = D.stores.homebook
    for (const t of Object.values(hb.tables)) if (t.entity) for (const c of t.columns) evEntity[c.name] = t.name
    p.innerHTML = `<p class="lede">The stores that are files, not databases. Each card shows where the files are, the keys of the newest one, the AICore tables it is read into and the Homebook events it reaches Homebook as. Click a table or event to open it.</p>
      ${LANES.map(([id, title]) => {
        const docs = D.files.filter((d) => d.lane === id)
        if (!docs.length) return ''
        return `<h3>${esc(title)}</h3><div class="docs">${docs.map((d) => `<div class="card doc">
          <h4>${esc(d.name)}</h4><div class="path">${esc(d.where)}</div>
          <p>${esc(d.note)}</p>
          ${d.files > 1 ? `<div class="muted small">${fmt(d.files)} files${d.file ? `; newest <code>${esc(d.file.split('/').pop())}</code>` : ''}</div>` : ''}
          ${d.aicore.length ? `<div class="chips"><span class="lbl">Read into AICore:</span>${d.aicore.map((t) => `<button type="button" class="chip" data-ai="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : '<div class="chips"><span class="lbl">Not read into AICore</span></div>'}
          ${d.homebook.length ? `<div class="chips"><span class="lbl">Reaches Homebook as:</span>${d.homebook.map((e) => `<button type="button" class="chip" data-ev="${esc(e)}"${evEntity[e] ? ` data-ent="${esc(evEntity[e])}"` : ''}>${esc(e)}</button>`).join('')}</div>` : ''}
          ${d.shape ? `<details class="keys"><summary>Keys of the ${d.files > 1 ? 'newest file' : 'file'}</summary><div class="tree">${tree(d.shape)}</div></details>` : ''}
        </div>`).join('')}</div>`
      }).join('')}
      <p class="foot">Keys only: values are never copied here. A file store with no sample file shows no keys.</p>`
    $$('[data-ai]', p).forEach((b) => b.addEventListener('click', () => go('aicore', b.dataset.ai)))
    $$('[data-ent]', p).forEach((b) => b.addEventListener('click', () => go('homebook', b.dataset.ent)))
  }
  function tree(s) {
    const ty = (x) => (x.t === 'list' ? `list${x.n != null ? ` of ${fmt(x.n)}` : ''}` : x.t === 'object' ? (x.keys ? '' : `object of ${x.n} keys`) : x.t)
    const body = (x) => {
      if (x.t === 'object' && x.keys) return `<ul>${x.keys.map(([k, v]) => `<li>${esc(k)} <span class="ty">${esc(ty(v))}</span>${sub(v)}</li>`).join('')}</ul>`
      return ''
    }
    const sub = (v) => (v.t === 'object' ? body(v) : v.t === 'list' && v.of && typeof v.of === 'object' ? body(v.of) : '')
    return s.t === 'list' ? `<div class="ty">list of ${fmt(s.n)}</div>${sub(s)}` : body(s)
  }

  const RENDER = { overview: renderOverview, aicore: () => renderStore('aicore'), homebook: () => renderStore('homebook'), sku: () => renderStore('sku'), skuv2: () => renderStore('skuv2'), files: renderFiles }
  fromHash()
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (ctxs[current]) layout(ctxs[current]) })
  let rz
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => ctxs[current] && layout(ctxs[current]), 120) })
})()
