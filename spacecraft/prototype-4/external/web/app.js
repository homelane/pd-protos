/* SpaceCraft v4 for visitors. Find your society among every one we know (open ones first), pick your flat or its layout,
 * tell us how you live in a minute (or skip it), and your home opens designed room by room and dressed from HomeLane's
 * catalogue, drawn in 3D by SpaceCraft v3 itself (the server bakes v3's scene; house3d.js lights it and walks it as v3
 * does). You change it by talking: a room's layout changes only in the conversation (PD, 2 Nov 2026), every change goes
 * on the trail above it, and a sofa, dining set, coffee table, easy chair or bed changes by saying yes to its photo.
 * Everything shown comes from this server's visitor routes: the societies' facts, layouts' shapes, the designed home's
 * rooms and pieces with plain names and photo ids, the looks' colours, one ballpark, the 3D scene. The page keeps each
 * room's layout only as the sealed token the server gave it. This browser keeps the visitor's answers and the last home
 * they opened (localStorage), nothing else.
 */
(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  // a call to this server; one that needs a signed-in visitor asks them to sign in, then goes again
  const api = async (path, body, again = true) => {
    const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {})
    const j = await r.json().catch(() => ({}))
    if (r.status === 401 && j.login && again) { setMe(null); if (await signIn()) return api(path, body, false) }
    if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Please try again.'), { status: r.status })
    return j
  }
  const L = (n) => `₹${(n / 1e5).toFixed(n % 1e5 ? 1 : 0)}L`
  const nf = (n) => Number(n).toLocaleString('en-IN')
  // a room's inside size, as the builder prints it: its plan runs on wall centre lines, half a 4.5 in wall each side
  const ftin = (mm) => { const i = Math.round((mm - 114) / 25.4); return `${Math.floor(i / 12)}'${i % 12}"` }
  const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem(`sc4x.${k}`); if (v === null) localStorage.removeItem(`sc4x.${k}`); else localStorage.setItem(`sc4x.${k}`, v) } catch { return null } }
  const prefJson = (k) => { try { return JSON.parse(pref(k) || 'null') } catch { return null } }
  const S = { societies: [], dir: [], looks: null, questions: null, soc: null, layout: null, flip: false, uses: {}, layouts: {}, options: {}, design: null, looksState: { combo: null, family: {}, room: {} },
    answers: prefJson('answers') || { level: 'complete' }, undo: [], trail: [], talk: [], focus: null, view: 'doll', house: null, hero: null, scene: null, loading: null, afterLoad: null, busy: false, seq: 0,
    light: pref('light') || 'day', city: pref('city') || 'Bengaluru', zone: null, area: null, q: '', f: { bhk: null, kind: null, open: false }, shown: 24, like: null, pieces: {} }
  const FAMILIES = ['kitchen', 'wardrobe', 'tv']
  const ROOMFILL = { bedroom: '#efe4d3', kitchen: '#e7e3dc', bathroom: '#dfe6e8', livingDining: '#f1ece4', living: '#f1ece4', dining: '#f1ece4', foyer: '#efe9e1', balcony: '#e7ece4', passage: '#f4f0ea', utility: '#e7e3dc', study: '#e9e7ef', dressing: '#efe4d3', store: '#eceae6', puja: '#f3e8d2' }
  const ORDER = ['livingDining', 'living', 'dining', 'kitchen', 'bedroom', 'study', 'dressing', 'puja', 'bathroom', 'foyer', 'utility', 'store', 'balcony']
  const lite = matchMedia('(max-width: 900px)').matches
  function show(id) {
    ['start', 'society', 'home'].forEach((s) => { $(s).hidden = s !== id })
    document.body.classList.toggle('at-home', id === 'home')
    S.hero?.setActive(id === 'start'); S.house?.setActive(id === 'home' && S.view !== 'plan')
    if (id !== 'home') window.scrollTo(0, 0)
  }
  function toast(text) { let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t) } t.textContent = text; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true }, 5000) }

  // ---------------------------------------------------------------- the 3D, as v3 draws it (three.js r137, v3's own)
  const script = (src) => new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error(src)); document.head.appendChild(s) })
  let threeP = null
  function three() {
    return (threeP ||= (async () => {
      const c = document.createElement('canvas'); if (!(c.getContext('webgl2') || c.getContext('webgl'))) throw new Error('no WebGL')
      if (!window.THREE) await script('/vendor/three.min.js')
      if (!window.THREE.OrbitControls) await script('/vendor/OrbitControls.js')
      if (!window.SC4X_HOUSE) await script('/house3d.js')
    })())
  }

  // ---------------------------------------------------------------- a society's picture: drawn from its facts
  // every society gets its own: towers for apartments (as many and as tall as its size suggests), pitched roofs for
  // villas, in the brand's blues under a warm sky. The same society always draws the same
  const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) } return h >>> 0 }
  const SKIES = [['#EAF4FB', '#ffffff', '#FFC766'], ['#FAF9F5', '#fdeee2', '#F18E48'], ['#eef3fa', '#f9fbfd', '#FFC766'], ['#fff6e6', '#fffdf8', '#F18E48']]
  const BLUES = ['#3777B6', '#8CC0E5', '#5b7fb8', '#a9c7e8', '#4a6fa8']
  function art(s, cls = '') {
    let h = hash(s.slug || s.name), rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0; h = (h ^ (h >>> 13)) >>> 0; return (h % 1000) / 1000 }
    const [a, b, sun] = SKIES[hash(s.name) % SKIES.length], W = 320, H = 200, ground = 168, out = []
    out.push(`<defs><linearGradient id="g${esc(s.slug)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="${W}" height="${H}" fill="url(#g${esc(s.slug)})"/>`)
    out.push(`<circle cx="${60 + rnd() * 200}" cy="${38 + rnd() * 26}" r="${16 + rnd() * 8}" fill="${sun}" opacity=".55"/>`)
    if (s.kind === 'villas') {
      const n = 3 + Math.floor(rnd() * 2), w = 64, gap = (W - n * w) / (n + 1)
      for (let i = 0; i < n; i++) {
        const x = gap + i * (w + gap), ht = 46 + rnd() * 18, top = ground - ht, roof = rnd() > 0.5 ? '#284180' : '#F18E48'
        out.push(`<rect x="${x}" y="${top}" width="${w}" height="${ht}" fill="#ffffff" stroke="#dfe4ec"/>`)
        out.push(`<path d="M${x - 6} ${top + 2} L${x + w / 2} ${top - 24} L${x + w + 6} ${top + 2} Z" fill="${roof}"/>`)
        for (let k = 0; k < 2; k++) out.push(`<rect x="${x + 10 + k * 26}" y="${top + 12}" width="16" height="14" fill="#8CC0E5" opacity=".7"/>`)
        out.push(`<rect x="${x + w / 2 - 7}" y="${ground - 22}" width="14" height="22" fill="#3777B6" opacity=".75"/>`)
      }
    } else {
      const n = Math.max(2, Math.min(6, Math.round(Math.log10(Math.max(30, s.homes || 300)) * 2 - 1))), span = W - 40, w = Math.min(46, span / n - 8)
      for (let i = 0; i < n; i++) {
        const x = 20 + i * (span / n) + rnd() * 6, ht = 70 + rnd() * 70 + (s.homes > 1500 ? 14 : 0), top = ground - ht, c = BLUES[Math.floor(rnd() * BLUES.length)]
        out.push(`<rect x="${x}" y="${top}" width="${w}" height="${ht}" rx="2" fill="${c}"/>`, rnd() > 0.6 ? `<rect x="${x + w * 0.3}" y="${top - 8}" width="${w * 0.4}" height="8" fill="${c}"/>` : '')
        for (let y = top + 8; y < ground - 8; y += 11) for (let k = 0; k < 3; k++) if (rnd() > 0.28) out.push(`<rect x="${x + 6 + k * ((w - 12) / 3)}" y="${y}" width="${(w - 12) / 3 - 3}" height="5" fill="#ffffff" opacity="${0.35 + rnd() * 0.45}"/>`)
      }
    }
    out.push(`<rect y="${ground}" width="${W}" height="${H - ground}" fill="#efe9df"/><rect y="${ground}" width="${W}" height="2" fill="#e0d8ca"/>`)
    return `<svg class="art ${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${out.join('')}</svg>`
  }
  // when its keys come, as the builder says it (possession date, launch)
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  function keys(s) {
    if (/new launch/i.test(s.status || '')) return 'New launch'
    if (s.possession) { const [y, m] = s.possession.split('-').map(Number); const d = new Date(y, m - 1, 1); return d <= new Date() ? 'Ready to move in' : `Keys ${MON[m - 1]} ${y}` }
    if (/ready|oc received|completed/i.test(s.status || '')) return 'Ready to move in'
    return null
  }
  const whereOf = (s) => [s.township, s.area && s.area !== s.locality ? s.area : s.locality, s.city].filter(Boolean).join(' · ')
  const bhkText = (b) => (b && b.length ? (b.length > 2 ? `${b[0]} to ${b[b.length - 1]} BHK` : `${b.join(' and ')} BHK`) : null)

  // ---------------------------------------------------------------- looks: their colours on the plan, their ids for the 3D
  const lookById = (fam, id) => S.looks[fam].find((l) => l.id === id)
  const combo = () => S.looks.combos.find((c) => c.id === S.looksState.combo) || S.looks.combos.find((c) => c.id === S.looks.default) || S.looks.combos[0]
  const roomOf = (id) => S.design.rooms.find((r) => r.id === id)
  // a room's look: its own pick, the family's, else the whole-home look's; in a theme (the look picked for the home by its
  // size, or one the visitor picked, PD 14 Nov 2026) each room's from the server's picks (each bedroom its own wardrobe)
  const lookFor = (roomId, fam) => lookById(fam, S.looksState.room[roomId]?.[fam] || S.looksState.family[fam] || (S.own && (S.own.room[roomId]?.[fam] || S.own[fam])) || combo()[fam])
  function paint(it) {
    if (!it.family || !it.place) return null
    const l = lookFor(it.room, it.family); if (!l) return null
    if (it.place === 'counter') return l.paint.counter || l.paint.base
    return l.paint[it.place] || Object.values(l.paint)[0]
  }
  const swatch = (cols) => `<span class="sw">${cols.filter(Boolean).map((c) => `<i style="background:${esc(c)}"></i>`).join('')}</span>`
  const lookCols = (fam, l) => fam === 'kitchen' ? [l.paint.base?.hex, l.paint.wall?.hex, l.paint.counter?.hex] : fam === 'wardrobe' ? [l.paint.shutter?.hex, l.paint.second?.hex, l.paint.loft?.hex] : [l.paint.base?.hex, l.paint.wall?.hex, l.paint.accent?.hex]
  // a look tried here, as the server applies one from the conversation (server/talk.mjs withLook)
  function withLook(st, look) {
    if (look.combo) return { combo: look.combo, family: {}, room: {} }
    const next = { combo: st.combo, family: { ...st.family }, room: JSON.parse(JSON.stringify(st.room)) }
    if (look.roomId) next.room[look.roomId] = { ...(next.room[look.roomId] || {}), [look.family]: look.look }
    else { next.family[look.family] = look.look; for (const r of Object.values(next.room)) delete r[look.family] }
    return next
  }
  // the looks on the 3D at once: each unit's finish from its room's look, else its family's, else the whole home's (the scene
  // brings every look's finishes: house3d paintLooks; PD, 22 Nov 2026, "the kitchen visual should change in 5 seconds")
  function lookNow() {
    if (!S.house || !S.house.hasLooks) return 0
    const st = S.looksState, combo = st.combo || S.looks.default
    return S.house.paintLooks((m) => [m.room && st.room[m.room] ? st.room[m.room][m.fam] : null, st.family[m.fam], combo].filter(Boolean), combo)
  }
  async function setLooks(change, label) {
    keep(); S.looksState = withLook(S.looksState, change); addTrail(label)
    drawPlan(); drawLooks(); remember()
    // the home stays as designed: the look is its finishes, swapped on the 3D here and now
    if (lookNow()) status(null)
    const seq = ++S.seq
    try { const r = await api('/api/home/design', req()); if (seq !== S.seq) return; relaid(r.design, r.layouts, r.options, r.answers, r.picked); if (r.scenes) loadScene(r.scenes, 'paint') } catch (e) { toast(e.message) }
  }

  // ---------------------------------------------------------------- 1. find your society
  // the search: every society by its name, its township, area, city or builder; a word misspelt by a letter still finds it
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
  // one letter off: one added, dropped or changed, or two side by side swapped ("whitefeild")
  const near1 = (a, b) => {
    if (Math.abs(a.length - b.length) > 1) return false
    if (a.length === b.length) { const d = [...a].map((c, i) => (c === b[i] ? -1 : i)).filter((i) => i >= 0); if (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]) return true }
    let i = 0, j = 0, e = 0
    while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue } if (++e > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++ } }
    return e + (a.length - i) + (b.length - j) <= 1
  }
  const words = new Map()
  const wordsOf = (s) => { if (!words.has(s.slug)) words.set(s.slug, norm([s.name, s.township, s.locality, s.area, s.city, s.builder, s.kind, s.forms?.join(' '), (s.bhk || []).map((b) => `${b}bhk`).join(' '), 'bhk'].join(' ')).split(' ')); return words.get(s.slug) }
  function score(s, q) {
    const toks = norm(q).split(' ').filter(Boolean); if (!toks.length) return 0
    let sc = 0
    for (const t of toks) {
      let best = 0
      for (const w of wordsOf(s)) { if (w === t) best = Math.max(best, 3); else if (w.startsWith(t)) best = Math.max(best, 2); else if (t.length >= 4 && (near1(w, t) || near1(w.slice(0, t.length), t))) best = Math.max(best, 1) }
      if (!best) return 0
      sc += best
    }
    const n = norm(s.name).replace(/^prestige /, '')
    return sc + (n.startsWith(norm(q)) || norm(s.name).startsWith(norm(q)) ? 4 : 0) + (s.open ? 1.5 : 0)
  }
  const searched = (q) => S.dir.map((s) => ({ s, k: score(s, q) })).filter((x) => x.k > 0).sort((a, b) => b.k - a.k || a.s.name.localeCompare(b.s.name)).map((x) => x.s)
  let pick = -1
  function suggest() {
    const q = $('soc-q').value.trim(), list = $('soc-list')
    if (!q) { list.hidden = true; $('search').setAttribute('aria-expanded', 'false'); return }
    const hits = searched(q).slice(0, 6)
    const areas = [...new Set(S.dir.filter((s) => norm(s.area).split(' ').some((w) => w.startsWith(norm(q).split(' ')[0]))).map((s) => `${s.area}|${s.city}`))].slice(0, 2)
    const rows = hits.map((s) => `<li role="option" data-slug="${esc(s.slug)}"><span class="thumb">${s.photo ? photoOf(s, false) : art(s)}</span><span class="txt"><b>${esc(s.name)}</b><span>${esc(whereOf(s))}</span></span><i class="st ${s.open ? 'open' : ''}">${s.open ? 'Open now' : esc(keys(s) || 'Coming soon')}</i></li>`)
    rows.push(...areas.map((a) => { const [area, city] = a.split('|'), n = S.dir.filter((s) => s.area === area && s.city === city).length; return `<li role="option" data-area="${esc(area)}" data-city="${esc(city)}"><span class="thumb pin" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 22s7-6.4 7-12a7 7 0 10-14 0c0 5.6 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/></svg></span><span class="txt"><b>${esc(area)}</b><span>${esc(city)} · ${n} ${n === 1 ? 'society' : 'societies'}</span></span></li>` }))
    const total = searched(q).length
    if (total > hits.length) rows.push(`<li role="option" class="all" data-all="1"><span class="txt"><b>See all ${total} results for “${esc(q)}”</b></span></li>`)
    list.innerHTML = rows.length ? rows.join('') : `<li class="none">No society called “${esc(q)}” yet. Try its area, or talk to a designer: we will plan your home with you.</li>`
    pick = rows.length ? 0 : -1
    list.querySelectorAll('li[role="option"]').forEach((li, i) => { li.id = `opt-${i}`; li.setAttribute('aria-selected', i === 0); li.addEventListener('mousedown', (e) => { e.preventDefault(); choose(li) }) })
    list.hidden = false; $('search').setAttribute('aria-expanded', 'true')
  }
  function choose(li) {
    $('soc-list').hidden = true
    if (li.dataset.slug) return go(`/${li.dataset.slug}`)
    if (li.dataset.area) { S.q = ''; $('soc-q').value = ''; setCity(li.dataset.city); S.area = li.dataset.area; S.zone = null; drawFind(); $('find').scrollIntoView({ behavior: 'smooth' }); return }
    S.q = $('soc-q').value.trim(); drawFind(); $('find').scrollIntoView({ behavior: 'smooth' })
  }
  $('soc-q').addEventListener('input', suggest)
  $('soc-q').addEventListener('focus', suggest)
  $('soc-q').addEventListener('blur', () => setTimeout(() => { $('soc-list').hidden = true; $('search').setAttribute('aria-expanded', 'false') }, 120))
  $('soc-q').addEventListener('keydown', (e) => {
    const items = [...$('soc-list').querySelectorAll('li[role="option"]')]
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!items.length) return; e.preventDefault(); pick = (pick + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length; items.forEach((li, i) => li.setAttribute('aria-selected', i === pick)); $('soc-q').setAttribute('aria-activedescendant', `opt-${pick}`) }
    if (e.key === 'Enter') { e.preventDefault(); if (items[pick]) choose(items[pick]); else if ($('soc-q').value.trim()) choose({ dataset: { all: '1' } }) }
    if (e.key === 'Escape') { $('soc-list').hidden = true; $('soc-q').blur() }
  })
  document.addEventListener('keydown', (e) => { if (e.key === '/' && !$('start').hidden && !/input|textarea|select/i.test(document.activeElement?.tagName || '')) { e.preventDefault(); $('soc-q').focus() } })

  // a society's building, the builder's own photograph (an open one's home in 3D set in its corner), else its drawn picture
  const photoOf = (s, lazy = true) => `<img class="bldg" src="/api/societies/${esc(s.slug)}/photo" alt="" data-slug="${esc(s.slug)}"${lazy ? ' loading="lazy"' : ''}>`
  const insideOf = (s) => `<span class="inside"><img class="in3d" src="/api/societies/${esc(s.slug)}/picture" alt="" loading="lazy"><em>Inside, in 3D</em></span>`
  function picOf(s) {
    if (s.photo) return photoOf(s) + (s.open && s.picture ? insideOf(s) : '')
    return s.open && s.picture ? `<img src="/api/societies/${esc(s.slug)}/picture" alt="" loading="lazy">` : art(s)
  }
  // a building's photo that doesn't come falls back to the drawn picture; a 3D picture that doesn't, to nothing
  document.addEventListener('error', (e) => {
    const img = e.target
    if (!(img instanceof HTMLImageElement)) return
    if (img.classList.contains('in3d')) return img.closest('.inside')?.remove()
    if (!img.classList.contains('bldg')) return
    const s = S.dir.find((x) => x.slug === img.dataset.slug)
    img.closest('.pic, .soc-art, .thumb')?.querySelector('.inside')?.remove()
    img.outerHTML = s ? art(s) : ''
  }, true)
  // a tile: a society's building, its home in 3D if it is open, and when its keys come if it isn't (an open one says
  // nothing on its picture, PD 11 Nov 2026: "We dont need the 'Open Now' tag on the images")
  function socTile(s) {
    const villas = s.kind === 'villas'
    return `<a class="tile soc" href="/${esc(s.slug)}"><div class="pic${s.photo ? ' has-photo' : ''}">${picOf(s)}${s.open ? '' : `<span class="badge">${esc(keys(s) || 'Coming soon')}</span>`}</div>
      <div class="body"><h3>${esc(s.name)}</h3><span class="sub">${esc(whereOf(s))}</span>
      <div class="facts">${bhkText(s.bhk) ? `<i><b>${esc(bhkText(s.bhk).replace(' BHK', ''))}</b> BHK</i>` : ''}<i>${villas ? 'Villas' : 'Apartments'}</i>${s.homes ? `<i><b>${nf(s.homes)}</b> homes</i>` : ''}${s.open ? `<i><b>${s.layouts}</b> ${villas ? 'villa types' : 'layouts'} in 3D</i>` : ''}</div></div></a>`
  }
  function drawOpen() {
    const open = S.dir.filter((s) => s.open)
    $('socs').innerHTML = open.map(socTile).join('')
    $('open-count').textContent = `${open.length} open now · more every week`
    const cities = new Set(S.dir.map((s) => s.city))
    const names = open.map((s) => s.name), said = names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] || ''
    $('hero-note').textContent = `${nf(S.dir.length)} societies across ${cities.size} cities. ${open.length} open to walk through today${said ? `: ${said}` : ''}.`
    heroPhotos(open.filter((s) => s.photo).slice(0, 6))
    // the areas people search most often: where the most societies are
    const areas = Object.entries(S.dir.filter((s) => s.city === 'Bengaluru' && s.zone).reduce((t, s) => ((t[s.area] = (t[s.area] || 0) + 1), t), {})).sort((a, b) => b[1] - a[1]).slice(0, 4)
    $('quick').innerHTML = `<span>Popular:</span>${areas.map(([a]) => `<button type="button" data-area="${esc(a)}">${esc(a)}</button>`).join('')}`
    $('quick').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { setCity('Bengaluru'); S.area = b.dataset.area; S.zone = null; S.q = ''; drawFind(); $('find').scrollIntoView({ behavior: 'smooth' }) }))
  }
  // the finder: a city, a part of it, an area; how many bedrooms, apartments or villas, open only; a search
  const ZONES = { north: ['North', 225, 315], east: ['East', 315, 372], 'south-east': ['South-East', 12, 78], south: ['South', 78, 150], west: ['West', 150, 225] }
  function setCity(c) { S.city = c; pref('city', c); S.zone = null; S.area = null; S.shown = 24 }
  function inFilters(s, skip = '') {
    if (S.f.bhk && !(s.bhk || []).some((b) => (S.f.bhk === 5 ? b >= 5 : b === S.f.bhk))) return false
    if (S.f.kind && s.kind !== S.f.kind) return false
    if (S.f.open && !s.open) return false
    if (S.q) return score(s, S.q) > 0
    if (s.city !== S.city) return false
    if (skip !== 'zone' && S.zone && s.zone !== S.zone) return false
    if (skip !== 'area' && S.area && s.area !== S.area) return false
    return true
  }
  function drawFind() {
    const cities = Object.entries(S.dir.reduce((t, s) => ((t[s.city] = (t[s.city] || 0) + 1), t), {})).sort((a, b) => b[1] - a[1])
    $('cities').innerHTML = cities.map(([c, n]) => `<button type="button" role="tab" aria-selected="${c === S.city && !S.q}" data-city="${esc(c)}">${esc(c)} <small>${n}</small></button>`).join('')
    $('cities').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { setCity(b.dataset.city); S.q = ''; drawFind() }))
    $('find-total').textContent = `${nf(S.dir.length)} societies · ${cities.length} cities`
    // the map: Bengaluru by its parts, each with how many societies; elsewhere the areas only
    const zoned = !S.q && S.dir.some((s) => s.city === S.city && s.zone)
    $('zonemap').toggleAttribute('hidden', !zoned); $('map-note').hidden = !zoned
    if (zoned) drawMap()
    const pool = S.dir.filter((s) => inFilters(s, 'area'))
    const areas = Object.entries(pool.reduce((t, s) => ((t[s.area] = (t[s.area] || 0) + 1), t), {})).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    $('areas').innerHTML = S.q ? '' : `<button type="button" data-area="" aria-pressed="${!S.area}">All areas <small>${pool.length}</small></button>` + areas.map(([a, n]) => `<button type="button" data-area="${esc(a)}" aria-pressed="${a === S.area}">${esc(a)} <small>${n}</small></button>`).join('')
    $('areas').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { S.area = b.dataset.area || null; S.shown = 24; drawFind() }))
    // the filters
    const chip = (v, label, on) => `<button type="button" data-v="${v}" aria-pressed="${on}">${label}</button>`
    $('f-bhk').innerHTML = [1, 2, 3, 4, 5].map((b) => chip(b, b === 5 ? '5+' : b, S.f.bhk === b)).join('')
    $('f-kind').innerHTML = chip('apartments', 'Apartments', S.f.kind === 'apartments') + chip('villas', 'Villas', S.f.kind === 'villas')
    $('f-bhk').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { S.f.bhk = S.f.bhk === Number(b.dataset.v) ? null : Number(b.dataset.v); S.shown = 24; drawFind() }))
    $('f-kind').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { S.f.kind = S.f.kind === b.dataset.v ? null : b.dataset.v; S.shown = 24; drawFind() }))
    $('f-open').checked = S.f.open
    $('f-clear').hidden = !(S.f.bhk || S.f.kind || S.f.open || S.zone || S.area || S.q)
    // the societies: open ones first, then by name
    const list = S.q ? searched(S.q).filter((s) => inFilters(s)) : S.dir.filter((s) => inFilters(s)).sort((a, b) => b.open - a.open || a.name.localeCompare(b.name))
    const where = S.q ? `for “${S.q}”` : [S.area || (S.zone && `${ZONES[S.zone][0]} ${S.city}`) || S.city].join('')
    $('found').innerHTML = `<b>${list.length}</b> ${list.length === 1 ? 'society' : 'societies'} ${esc(S.q ? where : `in ${where}`)}${S.q ? ' <button type="button" class="linkish" id="q-x">Clear search</button>' : ''}`
    $('q-x')?.addEventListener('click', () => { S.q = ''; $('soc-q').value = ''; drawFind() })
    $('all').innerHTML = list.slice(0, S.shown).map(socTile).join('')
    $('more').hidden = list.length <= S.shown
    $('more').textContent = `Show ${Math.min(24, list.length - S.shown)} more of ${list.length}`
    $('empty').hidden = list.length > 0
  }
  function drawMap() {
    const cx = 160, cy = 150, r0 = 48, r1 = 132, rad = (d) => (d * Math.PI) / 180
    const pt = (r, d) => [cx + r * Math.cos(rad(d)), cy + r * Math.sin(rad(d))]
    const count = (z) => S.dir.filter((s) => s.zone === z && inFilters(s, 'zone') && (!S.area || s.area === S.area || s.zone !== S.zone)).length
    const openIn = (z) => S.dir.some((s) => s.zone === z && s.open && s.city === S.city)
    const out = [`<circle cx="${cx}" cy="${cy}" r="${r1 + 10}" class="ring"/>`]
    for (const [z, [name, a, b]] of Object.entries(ZONES)) {
      const [x0, y0] = pt(r1, a), [x1, y1] = pt(r1, b), [x2, y2] = pt(r0 + 4, b), [x3, y3] = pt(r0 + 4, a), big = b - a > 180 ? 1 : 0
      const [lx, ly] = pt((r0 + r1) / 2 + 6, (a + b) / 2), n = count(z)
      out.push(`<g class="zone${S.zone === z ? ' on' : ''}${n ? '' : ' none'}" data-z="${z}" role="button" tabindex="0" aria-pressed="${S.zone === z}" aria-label="${name} Bengaluru, ${n} societies">
        <path d="M${x0} ${y0} A${r1} ${r1} 0 ${big} 1 ${x1} ${y1} L${x2} ${y2} A${r0 + 4} ${r0 + 4} 0 ${big} 0 ${x3} ${y3} Z"/>
        <text x="${lx}" y="${ly - 4}" text-anchor="middle">${name}</text><text class="n" x="${lx}" y="${ly + 14}" text-anchor="middle">${n}</text>
        ${openIn(z) ? `<circle class="pin" cx="${lx + 26}" cy="${ly - 14}" r="5"/>` : ''}</g>`)
    }
    const nc = count('central')
    out.push(`<g class="zone${S.zone === 'central' ? ' on' : ''}${nc ? '' : ' none'}" data-z="central" role="button" tabindex="0" aria-pressed="${S.zone === 'central'}" aria-label="Central Bengaluru, ${nc} societies"><circle cx="${cx}" cy="${cy}" r="${r0}"/><text x="${cx}" y="${cy - 4}" text-anchor="middle">Central</text><text class="n" x="${cx}" y="${cy + 14}" text-anchor="middle">${nc}</text></g>`)
    $('zonemap').innerHTML = out.join('')
    $('zonemap').querySelectorAll('.zone').forEach((g) => {
      const pickZone = () => { S.zone = S.zone === g.dataset.z ? null : g.dataset.z; S.area = null; S.shown = 24; drawFind() }
      g.addEventListener('click', pickZone); g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickZone() } })
    })
    $('map-note').innerHTML = S.zone ? `${esc(ZONES[S.zone]?.[0] || 'Central')} Bengaluru · <button type="button" class="linkish" id="z-x">whole city</button>` : '<i class="dot"></i> Open now · tap a part of the city'
    $('z-x')?.addEventListener('click', () => { S.zone = null; S.area = null; drawFind() })
  }
  $('f-open').addEventListener('change', () => { S.f.open = $('f-open').checked; S.shown = 24; drawFind() })
  $('f-clear').addEventListener('click', () => { S.f = { bhk: null, kind: null, open: false }; S.zone = null; S.area = null; S.q = ''; $('soc-q').value = ''; drawFind() })
  $('more').addEventListener('click', () => { S.shown += 24; drawFind() })
  // the last home this browser opened, to go back to
  function drawResume() {
    const last = prefJson('last')
    $('resume').hidden = !last || !last.path
    if ($('resume').hidden) return
    $('resume').innerHTML = `<a class="resume-card" href="${esc(last.path)}">${last.pic ? `<img src="${esc(last.pic)}" alt="" loading="lazy">` : ''}<span><small>Pick up where you left off</small><b>${esc(last.title)}</b><span>${esc(last.sub || '')}</span></span><span class="go">Open your home <span aria-hidden="true">&rarr;</span></span></a>`
  }
  // the hero, until a home is drawn: the open societies' buildings, each a few seconds, its name below
  let heroTimer = null
  function heroPhotos(list) {
    clearInterval(heroTimer)
    if (!list.length || !$('hero-pic').hidden) return
    $('hero-photos').innerHTML = list.map((s, i) => `<img src="/api/societies/${esc(s.slug)}/photo" alt="" class="${i ? '' : 'on'}"${i ? ' loading="lazy"' : ''}>`).join('')
    let i = 0
    const cap = () => { $('hero-cap').innerHTML = `<b>${esc(list[i].name)}</b> · ${esc(whereOf(list[i]))}` }
    cap()
    if (list.length > 1) heroTimer = setInterval(() => {
      if ($('start').hidden || document.hidden) return
      const imgs = $('hero-photos').children; imgs[i].classList.remove('on'); i = (i + 1) % imgs.length; imgs[i].classList.add('on'); cap()
    }, 5500)
  }
  // a real home of one of the societies, drawn ahead by v3, turning slowly
  async function heroHome(tries = 0) {
    let at
    try { at = await api('/api/showcase') } catch { return }
    if (!at.scene) { if (tries < 6) setTimeout(() => heroHome(tries + 1), 15000); return }
    const pic = $('hero-pic'); pic.src = `/api/home/scene/${at.scene}/picture`
    pic.onload = () => {
      pic.hidden = false; clearInterval(heroTimer); $('hero-photos').hidden = true
      if (at.society && at.layout) $('hero-cap').innerHTML = `<b>${esc(at.society)}</b> · ${esc(at.layout)}, designed room by room`
    }
    if (lite) return   // a phone keeps the picture
    try {
      await three()
      const scenes = at.scenes || [{ key: at.scene, level: 0, offset: [0, 0] }], metas = await Promise.all(scenes.map((x) => api(`/api/home/scene/${x.key}/meta`)))
      S.hero = window.SC4X_HOUSE.create($('hero-3d'), { hero: true, lite: true })
      S.hero.light('day')
      await S.hero.load(scenes.map((x, i) => ({ url: `/api/home/scene/${x.key}`, meta: metas[i], level: x.level, name: x.name, offset: x.offset })))
      S.hero.spin(true); S.hero.setActive(!$('start').hidden)
      $('hero-3d').classList.add('on')
    } catch { /* the picture stays */ }
  }

  // ---------------------------------------------------------------- 2. your society
  // a layout's plan from above, for its tile when it isn't drawn in 3D yet (not the room plan of miniPlan below)
  function layoutPlan(rooms) {
    const x1 = Math.max(...rooms.map((r) => r.x + r.w)), y1 = Math.max(...rooms.map((r) => r.y + r.d)), pad = 400
    return `<svg viewBox="${-pad} ${-pad} ${x1 + pad * 2} ${y1 + pad * 2}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${rooms.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.d}" fill="${ROOMFILL[r.type] || '#eee'}" stroke="#4b5058" stroke-width="80"/>`).join('')}</svg>`
  }
  function kpis(list) { $('soc-kpis').innerHTML = list.filter(Boolean).map(([v, k]) => `<div><dd>${esc(v)}</dd><dt>${esc(k)}</dt></div>`).join('') }
  async function openSociety(slug) {
    show('society')
    const { society: s } = await api(`/api/societies/${encodeURIComponent(slug)}`)
    S.soc = s
    const d = S.dir.find((x) => x.slug === s.slug) || {}
    $('soc-where').textContent = [s.township, s.locality, s.city].filter(Boolean).join(' · ')
    $('soc-name').textContent = s.name
    document.title = `${s.name}: your home, designed | HomeLane`
    $('soc-art').innerHTML = d.photo ? `${photoOf(d, false)}${s.open && d.picture ? insideOf(d) : ''}<figcaption class="credit">Photo: ${esc(d.builder || 'the builder')}</figcaption>`
      : s.open && d.picture ? `<img src="/api/societies/${esc(s.slug)}/picture" alt="">` : art({ ...d, ...s, kind: s.kind || d.kind })
    $('soc-open').hidden = !s.open; $('soc-closed').hidden = !!s.open
    document.querySelector('.stepper').hidden = !s.open
    if (!s.open) return closedSociety(s)
    const bhk = [...new Set(s.layouts.map((l) => l.bhk))].sort(), villas = s.kind === 'villas'
    // villas have no towers or flat numbers: a villa is found by its type
    $('flat').hidden = villas || !s.towers.length
    $('lay-h').textContent = villas ? 'Pick your villa' : s.towers.length ? 'Or pick your layout' : 'Pick your layout'
    $('soc-open').classList.toggle('one', $('flat').hidden)
    kpis([[s.layouts.length, villas ? (s.layouts.length === 1 ? 'villa type' : 'villa types') : s.layouts.length === 1 ? 'layout' : 'layouts'], [bhk.join(', '), 'BHK'], s.homes ? [nf(s.homes), villas ? 'villas' : 'homes'] : null,
      villas ? [Math.max(...s.layouts.map((l) => (l.levels || []).length || 1)), 'floors each'] : null,
      s.towers.length ? (s.buildings ? [s.towers.length, 'towers'] : [s.towers.length > 1 ? `${s.towers[0]} to ${s.towers[s.towers.length - 1]}` : s.towers[0], 'towers']) : null])
    // a society of several buildings numbers its towers within each (server/societies.mjs: building x 100 + tower)
    $('tower').innerHTML = s.towers.map((t) => `<option value="${t}">${s.buildings ? `Building ${Math.floor(t / 100)}, Tower ${t % 100}` : `Tower ${t}`}</option>`).join('')
    $('flat-why').textContent = ''
    $('lay-count').textContent = `${s.layouts.length} in this society`
    $('layouts').innerHTML = s.layouts.map((l) => `<a class="tile" id="lay-${esc(l.id)}" href="/${esc(s.slug)}/${esc(l.id)}"><div class="pic"><img src="/api/societies/${esc(s.slug)}/layouts/${esc(l.id)}/picture" alt="" loading="lazy" data-id="${esc(l.id)}"><span class="badge">Type ${esc(l.type)}</span></div>
      <div class="body"><h3>${esc(l.name)}</h3><div class="facts"><i><b>${nf(l.carpetSqft)}</b> sq ft carpet</i><i><b>${l.bhk}</b> BHK</i>${l.levels ? `<i><b>${l.levels.length}</b> floors</i>` : ''}</div>${l.where ? `<span class="sub">${esc(l.where[0].toUpperCase() + l.where.slice(1))}</span>` : ''}</div></a>`).join('')
    // a layout not drawn in 3D yet shows its plan
    $('layouts').querySelectorAll('img[data-id]').forEach((img) => img.addEventListener('error', () => { const l = s.layouts.find((x) => x.id === img.dataset.id); img.outerHTML = layoutPlan(l.rooms) }, { once: true }))
  }
  // a society not open yet: what we know, a home like theirs to open now, and asking for it
  function closedSociety(s) {
    const villas = s.kind === 'villas'
    kpis([bhkText(s.bhk) ? [s.bhk.join(', '), 'BHK'] : null, s.homes ? [nf(s.homes), villas ? 'villas' : 'homes'] : null, s.acres ? [s.acres, 'acres'] : null, keys(s) ? [keys(s).replace(/^Keys /, ''), /^Keys/.test(keys(s)) ? 'keys due' : 'status'] : null])
    $('closed-h').textContent = `${s.name} isn't open yet`
    $('closed-p').textContent = `We open societies one by one: each is drawn from the builder's own plans and checked by a person before residents see it. Until ${s.name} opens, walk through a home like yours.`
    const bhks = (s.bhk && s.bhk.length ? s.bhk : [3]).filter((b) => b >= 1 && b <= 5)
    $('like-bhk').innerHTML = bhks.map((b) => `<button type="button" class="cta ${bhks.length > 1 ? 'small' : ''}" data-b="${b}">Mine is a ${b} BHK${villas ? ' villa' : ''}</button>`).join('')
    $('like-bhk').querySelectorAll('button').forEach((b) => b.addEventListener('click', async () => {
      try { const { like } = await api(`/api/societies/${encodeURIComponent(s.slug)}/similar?bhk=${b.dataset.b}`); if (!like) return toast('No home like it is open yet.')
        S.like = { ...like, from: s.name, asked: Number(b.dataset.b) }; go(`/${like.society}/${like.layout}`) } catch (e) { toast(e.message) }
    }))
    $('ask-h').textContent = `Ask us to open ${s.name}`
    $('ask-b').textContent = 'Open my society'
    $('ask-note').hidden = true; $('ask-b').disabled = false
    // other societies near it: the same area first, then open ones
    const others = S.dir.filter((x) => x.slug !== s.slug && x.city === s.city && (x.area === (S.dir.find((d) => d.slug === s.slug) || {}).area)).slice(0, 3)
    const open = S.dir.filter((x) => x.open && x.slug !== s.slug && !others.includes(x))
    $('near').innerHTML = (others.length ? `<div class="row-head"><h2>Near ${esc(s.name)}</h2></div><div class="cards">${others.map(socTile).join('')}</div>` : '') + (open.length ? `<div class="row-head"><h2>Open now</h2></div><div class="cards">${open.map(socTile).join('')}</div>` : '')
  }
  $('ask-b').addEventListener('click', async () => {
    $('ask-b').disabled = true
    try { await api(`/api/societies/${encodeURIComponent(S.soc.slug)}/ask`, {}); $('ask-note').textContent = `Thank you. ${S.soc.name} is on our list; the societies asked for most open first.`; $('ask-note').hidden = false }
    catch (e) { $('ask-note').textContent = e.message; $('ask-note').hidden = false }
  })
  $('flat').addEventListener('submit', async (e) => {
    e.preventDefault()
    const r = await api(`/api/societies/${encodeURIComponent(S.soc.slug)}/flat?tower=${encodeURIComponent($('tower').value)}&number=${encodeURIComponent($('flatno').value)}`).catch((err) => ({ found: false, why: err.message }))
    document.querySelectorAll('#layouts .tile').forEach((c) => c.classList.remove('hit'))
    if (r.found) { go(`/${S.soc.slug}/${r.layout}${r.flip ? '/flip' : ''}`); return }
    $('flat-why').textContent = r.why
  })

  // ---------------------------------------------------------------- how you live: a minute, before the home opens
  const ICON = {
    couple: '<circle cx="9" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6M13 14.3c.9-.2 1.9-.3 3-.3 3.3 0 5 2.5 5 6"/>',
    kids: '<circle cx="8" cy="7" r="3"/><circle cx="17" cy="11" r="2.2"/><path d="M2.5 20c0-3.3 2.5-6 5.5-6s5.5 2.7 5.5 6M14 20c0-2.4 1.3-4.4 3-4.4s3 2 3 4.4"/>',
    parents: '<circle cx="12" cy="7" r="3"/><path d="M6 20c0-3.6 2.7-6.5 6-6.5s6 2.9 6 6.5M17.5 13.5l2 1.5v5"/>',
    wfh: '<rect x="3" y="5" width="18" height="11" rx="1.5"/><path d="M1.5 19h21M10 16v3M14 16v3"/>',
    host: '<path d="M4 9h13v5a5 5 0 01-5 5H9a5 5 0 01-5-5z"/><path d="M17 11h1.5a2.5 2.5 0 010 5H17M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3"/>',
    daily: '<path d="M4 12h16M6 12v6a2 2 0 002 2h8a2 2 0 002-2v-6M9 8c0-1.5 1-2 1-3.5M13 8c0-1.5 1-2 1-3.5"/>',
    bake: '<rect x="3" y="5" width="18" height="15" rx="2"/><rect x="6" y="10" width="12" height="7" rx="1"/><path d="M7 7.5h2M11 7.5h2"/>',
    light: '<path d="M5 13a7 7 0 0014 0z"/><path d="M3 13h18M15 6l3-3"/>',
    rare: '<path d="M7 4v16M17 4c-2 0-3 2-3 5s1 4 3 4v7"/>',
    dark: '<path d="M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z"/>',
    soft: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    essential: '<rect x="4" y="11" width="16" height="9" rx="1"/><path d="M4 15h16"/>',
    complete: '<rect x="4" y="11" width="16" height="9" rx="1"/><path d="M4 15h16M6 4h12v4H6zM12 8v3"/>',
    luxe: '<rect x="4" y="11" width="16" height="9" rx="1"/><path d="M4 15h16M3 4h18M6 4v4h12V4M12 8v3M9 20v-5M15 20v-5"/>',
  }
  const icon = (k) => (ICON[k] ? `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>` : '')
  const ABOUT = [
    { q: 'who', title: 'Who is moving in?', sub: 'Pick all that fit. A home with children gets more storage; someone working from home gets a desk.' },
    { q: 'cook', title: 'How do you cook?', sub: 'Your kitchen gets the hob, chimney and oven for it.' },
    { q: 'sleep', title: 'How do you like your bedroom at night?', sub: 'For the curtains in the bedrooms.' },
    { q: 'level', title: 'How finished should your home be?', sub: 'You can change this any time, just by asking.' },
    { kind: 'sofa', title: 'Pick a sofa you love', sub: 'From HomeLane\'s catalogue. It goes in your living room where it fits.' },
    { kind: 'dining', title: 'And a dining set', sub: 'Where your dining space has room for one.' },
    { kind: 'bed', title: 'A bed for the main bedroom', sub: 'The other bedrooms get beds sized to them.' },
    { q: 'budget', title: 'Roughly what would you like to spend?', sub: 'We fit the design to it, or leave it open and see the ballpark.' },
  ]
  const A = { at: 0, draft: null, then: null }
  function openAbout(at = 0, then = null) {
    A.at = at; A.draft = JSON.parse(JSON.stringify(S.answers || {})); A.then = then
    $('about').hidden = false; document.body.classList.add('sheet-open')
    drawAbout()
  }
  function closeAbout() { $('about').hidden = true; document.body.classList.remove('sheet-open') }
  async function piecesOf(kind) { return (S.pieces[kind] ||= api(`/api/pieces/${kind}`).then((r) => r.pieces).catch(() => [])) }
  const mOf = (mm) => `${(mm / 1000).toFixed(1)} m`
  function photoGrid(list, chosen, current) {
    return list.map((p) => `<button type="button" class="photo" data-id="${esc(p.id)}" aria-pressed="${p.id === chosen}"><img src="/api/photo/${esc(p.id)}" alt="" loading="lazy" onerror="this.classList.add('none')">
      <span class="ptag">${esc(p.tag || '')}<small>${p.w ? `${mOf(p.w)} wide` : ''}</small></span>${p.id === current ? '<i class="now">In your home</i>' : ''}<i class="heart" aria-hidden="true">&#9829;</i></button>`).join('')
  }
  async function drawAbout() {
    const st = ABOUT[A.at], Q = st.q && S.questions[st.q], d = A.draft
    $('about-dots').innerHTML = ABOUT.map((_, i) => `<i class="${i < A.at ? 'done' : i === A.at ? 'on' : ''}"></i>`).join('') + `<span>${A.at + 1} of ${ABOUT.length}</span>`
    $('about-back').hidden = A.at === 0
    $('about-next').textContent = A.at === ABOUT.length - 1 ? 'Design my home' : 'Next'
    $('about-note').textContent = ''
    let body = `<p class="eyebrow">Tell us how you live</p><h2 id="about-h">${esc(st.title)}</h2><p class="lead-s">${esc(st.sub)}</p>`
    if (Q) {
      const many = !!Q.many, on = (id) => (many ? (d.who || []).includes(id) : d[st.q] === id)
      body += `<div class="opts ${st.q === 'level' ? 'tall' : ''} ${st.q === 'budget' ? 'small' : ''}" role="${many ? 'group' : 'radiogroup'}">${Q.options.map(([id, label, more]) => `<button type="button" class="opt" data-id="${esc(id)}" role="${many ? 'checkbox' : 'radio'}" aria-checked="${on(id)}">${icon(id)}<b>${esc(label)}</b>${typeof more === 'string' ? `<small>${esc(more)}</small>` : ''}</button>`).join('')}</div>`
      $('about-body').innerHTML = body
      $('about-body').querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => {
        const id = b.dataset.id
        if (many) { const set = new Set(d.who || []); if (set.has(id)) set.delete(id); else set.add(id); if (id === 'couple' && set.has('couple')) set.delete('kids'); d.who = [...set] }
        else d[st.q] = d[st.q] === id && st.q !== 'level' ? undefined : id
        drawAbout()
      }))
    } else {
      $('about-body').innerHTML = body + '<div class="photos" aria-busy="true"><p class="muted">Bringing the photos in</p></div>'
      const list = await piecesOf(st.kind)
      if (ABOUT[A.at] !== st) return
      const chosen = d.liked?.[st.kind]
      $('about-body').querySelector('.photos').outerHTML = `<div class="photos">${photoGrid(list.slice(0, 12), chosen, null)}</div>`
      $('about-note').textContent = chosen ? 'Lovely choice.' : 'Tap one you like, or leave it to us.'
      $('about-body').querySelectorAll('.photo').forEach((b) => b.addEventListener('click', () => {
        d.liked = { ...(d.liked || {}) }; if (d.liked[st.kind] === b.dataset.id) delete d.liked[st.kind]; else d.liked[st.kind] = b.dataset.id
        $('about-body').querySelectorAll('.photo').forEach((x) => x.setAttribute('aria-pressed', x.dataset.id === d.liked[st.kind]))
        $('about-note').textContent = d.liked[st.kind] ? 'Lovely choice.' : 'Tap one you like, or leave it to us.'
      }))
    }
    $('about-body').scrollTop = 0
  }
  $('about-next').addEventListener('click', () => { if (A.at < ABOUT.length - 1) { A.at++; drawAbout() } else finishAbout(true) })
  $('about-back').addEventListener('click', () => { if (A.at > 0) { A.at--; drawAbout() } })
  $('about-skip').addEventListener('click', () => finishAbout(false))
  $('about').addEventListener('keydown', (e) => { if (e.key === 'Escape') finishAbout(false) })
  function finishAbout(done) {
    closeAbout(); pref('asked', '1')
    if (!done) { const f = A.then; A.then = null; f?.(false); return }
    const next = { level: A.draft.level || 'complete' }
    for (const k of ['cook', 'sleep', 'budget']) if (A.draft[k]) next[k] = A.draft[k]
    if (A.draft.who?.length) next.who = A.draft.who
    if (A.draft.liked && Object.keys(A.draft.liked).length) next.liked = A.draft.liked
    const changed = JSON.stringify(next) !== JSON.stringify(S.answers)
    S.answers = next; pref('answers', JSON.stringify(next))
    const f = A.then; A.then = null; f?.(changed)
  }

  // ---------------------------------------------------------------- photos of one kind, to change a piece
  const KIND_OF_ITEM = { sofa: 'sofa', dining: 'dining', 'coffee-table': 'coffee', chair: 'chair', bed: 'bed' }
  const KIND_NAME = { sofa: 'sofa', dining: 'dining set', coffee: 'coffee table', chair: 'easy chair', bed: 'bed', tvwall: 'TV wall', foyer: 'foyer unit' }
  async function openPicker(kind) {
    const cur = inHome().find((p) => p.kind === kind)
    $('picker-h').textContent = `Pick a ${KIND_NAME[kind]} you love`
    $('picker-p').textContent = kind === 'bed' ? 'For the main bedroom. Tap one and your home is designed again with it, where it fits.' : kind === 'tvwall' ? 'HomeLane\'s TV walls, each made as one design. Tap one and it goes on your living room\'s TV wall, where it fits.'
      : kind === 'foyer' ? 'HomeLane\'s foyer units, each made as one design and fitted to your foyer\'s wall. Tap one and it takes the shoe rack\'s place, where it fits.' : `Tap one and your home is designed again with it${cur ? ` in the ${cur.room.toLowerCase()}` : ''}, where it fits.`
    $('picker-list').innerHTML = '<p class="muted">Bringing the photos in</p>'
    $('picker').hidden = false; document.body.classList.add('sheet-open')
    const list = await piecesOf(kind)
    $('picker-list').innerHTML = photoGrid(list, cur?.photo, cur?.photo)
    $('picker-list').querySelectorAll('.photo').forEach((b) => b.addEventListener('click', () => { closePicker(); choosePiece(kind, b.dataset.id) }))
  }
  function closePicker() { $('picker').hidden = true; document.body.classList.remove('sheet-open') }
  $('picker-x').addEventListener('click', closePicker)
  $('picker').addEventListener('click', (e) => { if (e.target === $('picker')) closePicker() })
  $('picker').addEventListener('keydown', (e) => { if (e.key === 'Escape') closePicker() })
  function choosePiece(kind, id) {
    if (inHome().some((p) => p.kind === kind && p.photo === id)) return toast(`That ${KIND_NAME[kind]} is in your home already.`)
    S.answers = { ...S.answers, liked: { ...(S.answers.liked || {}), [kind]: id } }; pref('answers', JSON.stringify(S.answers))
    redesign(`A new ${KIND_NAME[kind]}`, `Placing your new ${KIND_NAME[kind]}`, kind)
  }

  // ---------------------------------------------------------------- Nest, the design agent (PD, 16 Nov 2026: "make it
  // feel like it's actually an intelligent pod that's running the platform ... a proactive pod instead of a reactive one").
  // Everything Nest says is this home's own: its plan as the builder drew it, the visitor's answers, and the decisions
  // the design made (design.highlights, what the panel lists as "What we planned"). Nothing invented, no codes or prices
  const NEST = 'Nest'
  const POD = (cls = '') => `<span class="nest-pod ${cls}" aria-hidden="true"><i></i><i></i><i></i></span>`
  const saidOf = (q, v) => (((S.questions || {})[q] || {}).options || []).find(([id]) => id === v)?.[1]
  const ftIn = (mm) => { const i = Math.round(mm / 25.4), f = Math.floor(i / 12), r = i % 12; return r ? `${f} ft ${r}` : `${f} ft` }
  // the veil's feed: each line in as Nest gets to it, the one before it ticked done
  function feed(text, done) {
    const ol = $('veil-feed'); if (!ol || !text) return
    ol.querySelectorAll('li:not(.done)').forEach((li) => li.classList.add('done'))
    const li = document.createElement('li'); li.textContent = text; if (done) li.classList.add('done'); ol.appendChild(li)
    while (ol.children.length > 5) ol.firstElementChild.remove()
  }
  // what Nest reads before the design is back: the builder's plan and how they said they live
  function readingLines(layout, a) {
    const rooms = layout.rooms || [], n = (t) => rooms.filter((r) => r.type === t), out = []
    out.push(`Reading the builder's plan: ${layout.bhk} bedrooms in ${nf(layout.carpetSqft)} sq ft`)
    const k = n('kitchen')[0]; if (k) out.push(`The kitchen is ${ftIn(Math.max(k.w, k.d))} by ${ftIn(Math.min(k.w, k.d))}: finding the best run for the hob and sink`)
    const liv = [...n('living'), ...n('dining')]; if (liv.length) { const area = Math.round(liv.reduce((t, r) => t + r.w * r.d, 0) / 92903); out.push(`Living and dining, about ${area} sq ft: where the TV wall and the sofa go`) }
    n('bedroom').sort((x, y) => y.w * y.d - x.w * x.d).forEach((b, i) => out.push(`${i ? `Bedroom ${i + 1}` : 'The main bedroom'}, ${ftIn(Math.max(b.w, b.d))} by ${ftIn(Math.min(b.w, b.d))}: the bed first, then the wardrobe`))
    const who = (a.who || []).map((w) => saidOf('who', w)).filter(Boolean); if (who.length) out.push(`Designing for ${who.join(', ').toLowerCase()}`)
    if (a.cook && saidOf('cook', a.cook)) out.push(`${saidOf('cook', a.cook)}: choosing the appliances for it`)
    out.push('Keeping every door and window clear')
    return out
  }
  // the design's own decisions, a room at a time (the panel's "What we planned")
  function decisionLines(d) {
    const seen = new Set(), out = []
    for (const h of d.highlights || []) { const r = roomOf(h.room), name = r ? roomName(r) : ''; const k = name + '|' + h.text; if (seen.has(k)) continue; seen.add(k); out.push(name ? `${name}: ${h.text}` : h.text) }
    return out.slice(0, 10)
  }
  let feedTimer = null, feedEnd = null
  // a run of lines, one every `every` ms; S.fed: when the last is in (the home comes in after Nest has said it)
  function feedRun(lines, every) { clearInterval(feedTimer); feedEnd?.(); let i = 0; S.fed = new Promise((res) => { feedEnd = res })
    const next = () => { if (i < lines.length) feed(lines[i++]); else { clearInterval(feedTimer); const e = feedEnd; feedEnd = null; setTimeout(() => e?.(), 500) } }; next(); feedTimer = setInterval(next, every) }
  // Nest's word on the stage: a room tip, a nudge, what it worked out; one at a time, gone on its own
  function nestSay(text, acts = [], ms = 10000) {
    const el = $('nest-say'); if (!el || !text) return
    el.innerHTML = `${POD('sm')}<div><b>${NEST}</b><p>${esc(text)}</p>${acts.length ? `<div class="ns-act">${acts.map((a, i) => `<button type="button" data-i="${i}">${esc(a.label)}</button>`).join('')}</div>` : ''}</div><button type="button" class="ns-x" aria-label="Close">&times;</button>`
    el.hidden = false; el.classList.remove('out')
    el.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { nestHide(); acts[Number(b.dataset.i)].go() }))
    el.querySelector('.ns-x').addEventListener('click', nestHide)
    clearTimeout(nestSay.t); if (ms) nestSay.t = setTimeout(nestHide, ms)
  }
  function nestHide() { const el = $('nest-say'); if (!el || el.hidden) return; el.classList.add('out'); setTimeout(() => { if (el.classList.contains('out')) el.hidden = true }, 400) }
  // the opening: what Nest noticed about this home and did about it, each with its next step
  function nestOpen() {
    const d = S.design, hl = d.highlights || [], rooms = d.rooms, items = []
    const pick = (type, act, prefer) => { const r = rooms.find((x) => x.type === type); if (!r) return; const mine = hl.filter((x) => roomOf(x.room) && roomKey(roomOf(x.room)) === roomKey(r)), h = (prefer && mine.find((x) => prefer.test(x.text))) || mine[0]; if (h) items.push({ r, text: h.text, act: act(r) }) }
    pick('kitchen', (r) => { const o = optionsFor(r); return o && o.list.length > 1 ? { label: `See ${o.list.length - 1} other kitchen${o.list.length > 2 ? 's' : ''}`, go: () => focus(r.id) } : { label: 'Walk into the kitchen', go: () => { S.focus = r.id; setView('walk') } } })
    pick('living', () => ({ label: 'Other TV walls', go: () => openPicker('tvwall') }), /TV|panel|sofa/i)
    const bed = rooms.filter((r) => r.type === 'bedroom').sort((a, b) => b.w * b.d - a.w * a.d)[0]
    if (bed) { const h = hl.find((x) => roomOf(x.room) && roomKey(roomOf(x.room)) === roomKey(bed)); if (h) items.push({ r: bed, text: h.text, act: { label: `Walk into ${roomName(bed).toLowerCase()}`, go: () => { S.focus = bed.id; setView('walk') } } }) }
    const m = document.createElement('div'); m.className = 'msg us nest-open'
    m.innerHTML = `<p>I designed your ${esc(S.layout.name)} at ${esc(S.soc.name)}, ${nf(S.layout.carpetSqft)} sq ft, room by room from HomeLane's catalogue. Here is what I noticed and did:</p>`
      + `<ul>${items.slice(0, 3).map((x, i) => `<li><b>${esc(roomName(x.r))}</b> ${esc(x.text)}<button type="button" class="linkish" data-i="${i}">${esc(x.act.label)}</button></li>`).join('')}</ul>`
      + `<p>I'm working out the other ways to lay your rooms now, so they're ready when you look. Tell me what matters most to you in this home.</p>`
    $('log').appendChild(m); $('log').scrollTop = $('log').scrollHeight
    m.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => items[Number(b.dataset.i)].act.go()))
    if (S.tab && S.tab !== 'talk' && !$('tab-talk').querySelector('.dot')) $('tab-talk').insertAdjacentHTML('beforeend', '<i class="dot" aria-label="new"></i>')
  }
  // working ahead: the other layouts of the rooms that take them, designed on the server one after another while the
  // visitor looks around (the same previews a room's card shows, kept for it), and said when ready
  async function workAhead(seq) {
    const rooms = S.design.rooms.filter((r) => ['kitchen', 'living', 'bedroom'].includes(r.type)).filter((r, i, all) => all.findIndex((x) => roomKey(x) === roomKey(r)) === i)
      .map((r) => ({ r, o: optionsFor(r) })).filter((x) => x.o && x.o.list.length > 1).sort((x, y) => ['kitchen', 'living', 'bedroom'].indexOf(x.r.type) - ['kitchen', 'living', 'bedroom'].indexOf(y.r.type)).slice(0, 3)
    if (!rooms.length) return
    S.prev ||= new Map(); const done = []
    for (const { r, o } of rooms) {
      const at = JSON.stringify([homePath(), S.flip, S.uses, S.layouts, S.answers, o.id]); let n = 0
      for (let i = 1; i < o.list.length; i++) {
        if (seq !== S.seq) return
        while (S.busy || S.loading) { await new Promise((res) => setTimeout(res, 1500)); if (seq !== S.seq) return }
        nestWork(`Working out other ways to lay your ${roomName(r).toLowerCase()} (${i} of ${o.list.length - 1})`)
        const k = `${at}|${i}`; if (!S.prev.get(k)) { try { const got = await api('/api/home/design', { ...req(), preview: true, ask: { room: o.id, index: i } }); if (got) S.prev.set(k, got) } catch {} }
        if (S.prev.get(k)) n++
      }
      if (n) done.push({ r, n })
    }
    nestWork(null)
    if (seq !== S.seq || !done.length) return
    const said_ = done.map((x) => `${x.n} for your ${roomName(x.r).toLowerCase()}`).join(', ')
    nestSay(`While you looked around I worked out other layouts: ${said_}. Tap one to try it in your home.`, done.slice(0, 2).map((x) => ({ label: roomName(x.r), go: () => focus(x.r.id) })), 14000)
    say('us', `I've worked out other layouts for you: ${said_}. Open a room to see them side by side.`)
  }
  function nestWork(t) { const el = $('nest-work'); if (!el) return; el.hidden = !t; if (t) el.querySelector('span:last-child').textContent = t }
  // a room tip as they walk in: once a room, the first thing the design did there, and its next step
  function roomTip(id) {
    if (S.view !== 'walk' || !S.design || S.loading) return
    const r = roomOf(id); if (!r) return; S.tipped ||= new Set(); const key = roomKey(r); if (S.tipped.has(key)) return; S.tipped.add(key)
    const hl = (S.design.highlights || []).filter((h) => roomOf(h.room) && roomKey(roomOf(h.room)) === key); if (!hl.length) return
    const o = optionsFor(r), acts = []
    if (o && o.list.length > 1) acts.push({ label: `${o.list.length - 1} other layout${o.list.length > 2 ? 's' : ''}`, go: () => focus(r.id) })
    acts.push({ label: 'Change something', go: () => { showTab('talk', true); $('q').value = `In ${roomName(r).toLowerCase()}, `; $('q').focus() } })
    nestSay(`${roomName(r)}: ${hl[0].text}${hl[1] ? `, and ${hl[1].text.charAt(0).toLowerCase() + hl[1].text.slice(1)}` : ''}.`.replace(/\.\./g, '.'), acts, 9000)
  }
  // a nudge after a quiet minute: something not yet tried, three a visit at most
  const idle = { at: Date.now(), n: 0 }
  ;['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((e) => addEventListener(e, () => { idle.at = Date.now() }, { passive: true }))
  setInterval(() => {
    if (!S.design || $('home').hidden || S.busy || S.loading || idle.n >= 3 || Date.now() - idle.at < 60000 || !$('nest-say').hidden) return
    idle.at = Date.now(); idle.n++
    const seen = S.seen || new Set(), r = S.design.rooms.filter((x) => ['bedroom', 'kitchen', 'living', 'dining', 'study'].includes(x.type)).find((x) => !seen.has(roomKey(x)))
    if (r) { const h = (S.design.highlights || []).find((x) => roomOf(x.room) && roomKey(roomOf(x.room)) === roomKey(r))
      return nestSay(`You haven't been into ${roomName(r).toLowerCase()} yet.${h ? ` I planned ${h.text.charAt(0).toLowerCase() + h.text.slice(1)} there.` : ''}`, [{ label: 'Take me there', go: () => { S.focus = r.id; setView(S.house && S.house.ready ? 'walk' : 'plan'); focus(r.id) } }], 12000) }
    if (!S.lookedLooks) return nestSay('Want to see this home in another look? I can repaint every room in one of eight themes.', [{ label: 'Show me looks', go: () => { S.lookedLooks = true; showTab('looks', true) } }], 12000)
    nestSay('Say yes to a sofa, a dining set or a TV wall you like, and I will design around it.', [{ label: 'Show me pieces', go: () => showTab('pieces', true) }], 12000)
  }, 15000)

  // ---------------------------------------------------------------- 3. your home
  const STEPS = ['Placing the beds first', 'Fitting wardrobes on clear walls', 'Laying out the kitchen', 'Hanging the curtains', 'Keeping doors and windows clear', 'Choosing the sofa', 'Lighting every room', 'Drawing it in 3D']
  const looksCopy = () => JSON.parse(JSON.stringify(S.looksState))
  const req = () => ({ society: S.soc.slug, layout: S.layout.id, flip: S.flip, uses: S.uses, layouts: S.layouts, looks: S.looksState, answers: S.answers })
  const snapshot = () => ({ uses: { ...S.uses }, flip: S.flip, layouts: { ...S.layouts }, looks: looksCopy(), answers: JSON.parse(JSON.stringify(S.answers)), design: S.design, options: S.options, own: S.own, scene: S.scene })
  function keep() { S.undo.push(snapshot()); if (S.undo.length > 30) S.undo.shift() }
  async function openHome(slug, id, flip, shared) {
    if (!S.soc || S.soc.slug !== slug || !S.soc.open) await openSociety(slug)
    S.layout = S.soc.layouts?.find((l) => l.id === id)
    if (!S.layout) { go(`/${slug}`, true); return }
    show('home')
    const like = S.like && S.like.society === slug && S.like.layout === id ? S.like : null; S.like = null
    const own = prefJson('last')?.path === location.pathname + location.search   // this browser's own design, refreshed
    Object.assign(S, { flip: !!flip, uses: {}, layouts: {}, options: {}, focus: null, undo: [], trail: [], talk: [], scene: null, looksState: { combo: S.looks.default, family: {}, room: {} } })
    // a design shared as a link (or the page refreshed): its rooms' uses and layouts, its looks and its answers (the server checks each)
    if (shared) { if (shared.u && typeof shared.u === 'object') S.uses = shared.u; if (shared.l && typeof shared.l === 'object') S.layouts = shared.l; if (shared.k && typeof shared.k === 'object') S.looksState = { combo: shared.k.combo || S.looks.default, family: shared.k.family || {}, room: shared.k.room || {} }; S.answers = shared.a && typeof shared.a === 'object' ? shared.a : { level: 'complete' } }
    $('home-title').textContent = `${S.soc.name} · ${S.layout.name}`
    S.real = null; realLoad()
    document.title = `${S.layout.name} at ${S.soc.name}, designed | HomeLane`
    subline()
    $('likebar').hidden = !like
    if (like) $('likebar').innerHTML = `<span>${like.bhk === like.asked ? `A home like yours: a ${like.bhk} BHK at ${esc(like.name)}.` : `The nearest open home to your ${like.asked} BHK: a ${like.bhk} BHK at ${esc(like.name)}.`} Yours opens when ${esc(like.from)} does.</span><button type="button" class="round" aria-label="Close">&times;</button>`
    $('likebar').querySelector('button')?.addEventListener('click', () => { $('likebar').hidden = true })
    $('flip').setAttribute('aria-pressed', S.flip)
    $('log').innerHTML = ''; drawTrail()
    // the panel while the home is designed: what will come there, not an empty list
    $('roomcard').innerHTML = '<div class="rc-head"><h2>Your home, room by room</h2></div><p class="rc-note">Designing it now. Each room, the layouts it takes and what we planned show here in a moment.</p>'; $('planned').innerHTML = ''; showTab('room')
    veil(`${NEST} is designing your home`, '', S.flip ? null : `/api/societies/${slug}/layouts/${id}/picture`)
    $('veil-feed').innerHTML = ''; feedRun(readingLines(S.layout, S.answers || {}), 1300)
    const tick = null
    // the first time here, how they live is asked while the home designs behind; the answers then design it again
    const askFirst = !shared && !pref('asked')
    const answered = askFirst ? new Promise((res) => openAbout(0, res)) : Promise.resolve(false)
    const seq = ++S.seq
    try {
      const [r] = await Promise.all([api('/api/home/design', req()), house().catch(() => null)])
      if (seq !== S.seq) return
      relaid(r.design, r.layouts, r.options, r.answers, r.picked); keepPreviews(r.previews)
      if (shared && !own) addTrail('Opened as it was shared')
      // its own decisions, as the home comes in
      $('veil-s').textContent = 'Here is what I decided'; feedRun([...workLines().slice(0, 12), 'Every piece placed by HomeLane\'s design rules', 'Bringing your home in 3D'], 360)
      nestOpen()
      drawChips(); remember()
      S.afterLoad = ((f) => () => { f?.(); setTimeout(() => workAhead(seq), 4000) })(S.afterLoad)
      // the 3D comes in a few seconds; while v3 is still drawing it (a busy minute), the plan shows, and the 3D takes over
      if (S.house && r.scenes) { S.picked = false; const key = r.scenes.map((x) => x.key).join('+')
        setTimeout(() => { if (S.loading === key && !$('veil').hidden) { veilOut(); setView('plan'); status('Drawing your home in 3D'); hint('Here is your plan while your home is drawn in 3D.') } }, 7000)
        await loadScene(r.scenes, 'first') } else { veilOut(); setView('plan') }
    } catch (e) { clearInterval(feedTimer); $('veil-t').textContent = 'That did not open'; $('veil-s').textContent = e.message } finally { if (tick) clearInterval(tick) }
    if (await answered) redesign('Designed for how you live', 'Designing it for how you live')
  }
  function subline() { $('home-sub').textContent = `${nf(S.layout.carpetSqft)} sq ft carpet · Type ${S.layout.type}${S.flip ? ' · mirror flat' : ''}` }
  // the home designed again on the server with what is on the page now (answers, a piece, the flip): drawn in 3D after
  async function redesign(label, statusText, kind = null, kept = false) {
    if (!S.design) return
    if (!kept) keep()
    addTrail(label); remember()
    status(statusText || 'Designing it again')
    const seq = ++S.seq
    try {
      const r = await api('/api/home/design', req())
      if (seq !== S.seq) return
      relaid(r.design, r.layouts, r.options, r.answers, r.picked); drawChips()
      if (kind && (r.design.missed || []).includes(kind)) toast(kind === 'tvwall' || kind === 'foyer' ? `That ${KIND_NAME[kind]} doesn't fit ${kind === 'foyer' ? 'your foyer' : 'your living room\'s TV wall'} clear of the doors, so it keeps what it has. Try another.` : `That ${KIND_NAME[kind]} is too big for ${kind === 'bed' ? 'the main bedroom' : 'its room'}, so the room keeps one that fits. Try another.`)
      if (r.scenes) loadScene(r.scenes, 'change'); else status(null)
    } catch (e) { status(null); toast(e.message) }
  }
  async function house() {
    if (S.house) return S.house
    await three()
    S.house = window.SC4X_HOUSE.create($('house'), { lite,
      onRoom: (id) => focus(id),
      onMode: (m) => { if (S.view !== 'plan') markView(m) },
      onHere: (id) => { S.focus = id; markRooms(); drawLooks(); drawPlanned(); if (S.design) { const r = roomOf(id); if (r) { (S.seen ||= new Set()).add(roomKey(r)); drawProgress() } } roomTip(id) },
      onLevel: () => drawFloors(),
      onLost: () => { setView('plan'); toast('The 3D view stopped on this device. Here is the plan.') } })
    S.house.minimap($('minimap'))
    S.house.light(S.light); drawLight()
    return S.house
  }
  // the scenes for the home as it is now (one, or one a floor of a villa): drawn on the server (a few seconds), then in
  async function loadScene(scenes, kind) {
    const key = Array.isArray(scenes) ? scenes.map((x) => x.key).join('+') : null
    if (key && key === S.scene) S.shown = S.design
    if (!key || !S.house || key === S.scene) { status(null); const f = S.afterLoad; S.afterLoad = null; f?.(); return }
    S.loading = key
    if (kind === 'first') { $('veil-t').textContent = scenes.length > 1 ? `${NEST} is drawing your villa in 3D, floor by floor` : `${NEST} is drawing your home in 3D` }
    else status(kind === 'paint' ? 'Painting your home' : 'Drawing the change in 3D')
    // a layout changed: the pieces drawn now go to their new places at once (house3d relay), the exact scene after it
    if (kind === 'change' && S.shown && S.design && S.house.relay) { try { const r = S.house.relay(S.shown.items, S.design.items); window.__relay = r; if (r) S.shown = S.design; if (r && (r.moved || r.added || r.hidden)) status('Your change is in. Finishing its details') } catch {} }
    try {
      const metas = await Promise.all(scenes.map((x) => api(`/api/home/scene/${x.key}/meta`)))
      if (S.loading !== key) return
      if (kind === 'first') $('veil-t').textContent = 'Bringing your home in'
      await S.house.load(scenes.map((x, i) => ({ url: `/api/home/scene/${x.key}`, meta: metas[i], level: x.level, name: x.name, offset: x.offset })), null, { onProgress: (f) => { $('veil-p').style.width = `${Math.round(f * 100)}%` } })
      if (S.loading !== key) return
      S.scene = key; S.loading = null; S.shown = S.design
      lookNow()   // the looks picked, on the scene just in
      if (kind === 'first' && S.fed) { await Promise.race([S.fed, new Promise((res) => setTimeout(res, 4500))]); if (S.loading !== null && S.loading !== key) return }
      veilOut(); clearInterval(feedTimer); status(null); drawFloors(); remember()
      if (kind === 'first') { if (!S.picked || S.view !== 'plan') setView('doll'); else toast('Your home is ready in 3D: tap Dollhouse or Walk through.') }
      const f = S.afterLoad; S.afterLoad = null; f?.()
    } catch (e) {
      if (S.loading !== key) return
      S.loading = null; status(null)
      if (kind === 'first') { veilOut(); setView('plan'); toast('The 3D view is not ready. Here is your plan; try again in a minute.') } else toast('That change is in the plan; the 3D view could not catch up just now.')
    }
  }
  function veil(t, s, pic) {
    $('veil').classList.remove('out'); $('veil').hidden = false; $('veil-t').textContent = t; $('veil-s').textContent = s || ''; $('veil-p').style.width = '0%'
    const img = $('veil-pic'); img.hidden = true; if (pic) { img.onload = () => { img.hidden = false }; img.onerror = () => { img.hidden = true }; img.src = pic }
  }
  function veilOut() { $('veil').classList.add('out'); setTimeout(() => { if ($('veil').classList.contains('out')) $('veil').hidden = true }, 650) }
  // Nest at work, always saying what it is on (PD, 22 Nov 2026: "I need it to be more chatty. It has to feel like Nest is an
  // agent that's always on and working"): the task first, then, line after line until it is done, what it decided in this
  // home and what it is doing with each piece (the design's own decisions and pieces, nothing invented)
  const lc = (t) => t.charAt(0).toLowerCase() + t.slice(1)
  function workLines() {
    const d = S.design; if (!d) return []
    const out = decisionLines(d).map((t) => t.replace(/\.$/, ''))
    const by = new Map(); for (const it of d.items || []) { const r = roomOf(it.room); if (!r || !ITEM_WORD[it.kind]) continue; const k = roomName(r); if (!by.has(k)) by.set(k, []); by.get(k).push(ITEM_WORD[it.kind]) }
    const verbs = ['Placing', 'Setting', 'Fitting', 'Lining up', 'Bringing in']
    let v = 0; for (const [room, kinds] of by) { const u = [...new Set(kinds)].slice(0, 3); out.push(`${room}: ${lc(verbs[v++ % verbs.length])} the ${u.join(', ')}`) }
    out.push('Checking every walkway stays clear', 'Matching the finishes room to room', 'Lighting each room and softening the shadows', 'Laying the floor and the skirting', 'Hanging the curtains to the floor')
    return out
  }
  const ITEM_WORD = { sofa: 'sofa', dining: 'dining set', 'coffee-table': 'centre table', chair: 'easy chair', bed: 'bed', 'tv-unit': 'TV unit', tv: 'TV', 'side-table': 'side table', curtain: 'curtains', fan: 'ceiling fan', ac: 'AC', cabinet: 'cabinets', wardrobe: 'wardrobes', panel: 'wall panels', vanity: 'vanity' }
  let statusTimer = null
  function status(t) {
    clearInterval(statusTimer); statusTimer = null
    $('status').hidden = !t; if (!t) { $('status-t').textContent = ''; return }
    const show = (x) => { const el = $('status-t'); el.classList.remove('in'); void el.offsetWidth; el.textContent = `${NEST}: ${lc(x)}`; el.classList.add('in') }
    show(t)
    const lines = workLines(); let i = 0
    if (lines.length) statusTimer = setInterval(() => { if ($('status').hidden) { clearInterval(statusTimer); return } show(lines[i++ % lines.length]) }, 1900)
  }
  // the design as it is now, in the page's address: a refresh keeps it, Share sends it; and the last home this browser opened
  const b64 = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  const unb64 = (t) => { try { return JSON.parse(decodeURIComponent(escape(atob(t.replace(/-/g, '+').replace(/_/g, '/'))))) } catch { return null } }
  const plainAnswers = () => JSON.stringify(S.answers) === JSON.stringify({ level: 'complete' })
  function homePath() {
    const st = { u: S.uses, l: S.layouts, k: S.looksState, ...(plainAnswers() ? {} : { a: S.answers }) }
    const plain = !Object.keys(S.uses).length && !Object.keys(S.layouts).length && S.looksState.combo === S.looks.default && !Object.keys(S.looksState.family).length && !Object.keys(S.looksState.room).length && plainAnswers()
    return `/${S.soc.slug}/${S.layout.id}${S.flip ? '/flip' : ''}${plain ? '' : `?d=${b64(st)}`}`
  }
  function remember() {
    if (!S.layout || $('home').hidden) return
    history.replaceState(null, '', homePath())
    const pic = S.scene ? `/api/home/scene/${S.scene.split('+')[0]}/picture` : null
    pref('last', JSON.stringify({ path: homePath(), title: `${S.layout.name} at ${S.soc.name}`, sub: `${S.layout.bhk} BHK · ${nf(S.layout.carpetSqft)} sq ft · ${S.trail.filter((t) => !t.undone).length ? 'with your changes' : 'as we designed it'}`, pic }))
  }
  function relaid(design, layouts, options, answers, own) {
    S.own = own || null; S.design = design; S.layouts = layouts || {}; if (options) S.options = options; if (answers) S.answers = answers
    // the home's own looks by its city's trend (server/trends.mjs): kept with the others to draw, never offered in a menu
    if (own && own.extra && S.looks) for (const fam of ['kitchen', 'wardrobe']) for (const l of own.extra[fam] || []) if (l && S.looks[fam] && !S.looks[fam].some((x) => x.id === l.id)) S.looks[fam].push({ ...l, own: true })
    remember()
    if (S.focus && !roomOf(S.focus)) S.focus = null
    drawPrice(); drawRooms(); drawLooks(); drawPlanned(); drawPlan(); drawInHome(); drawTold(); drawRoomCard(); drawProgress()
    if (S.me && S.real && S.real.at !== realQ()) realLoad()   // (the home turned round: its own views)
  }
  // the three ways to see it: the dollhouse, walking through, the plan
  const touch = matchMedia('(pointer: coarse)').matches
  const HINT = touch ? { doll: 'Drag to turn, pinch to zoom. Tap a room to look in.', walk: 'Drag to look. Tap the floor to walk there.', plan: 'Tap a room to see its looks.' }
    : { doll: 'Drag to turn, scroll to zoom. Tap a room to look in.', walk: 'Drag to look. Tap the floor to walk there, or use W A S D.', plan: 'Tap a room to see its looks.' }
  function markView(v) { S.view = v; document.querySelectorAll('.stage .seg button[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === v)); $('minimap').hidden = v !== 'walk'; hint(HINT[v]); drawFloors() }
  function setView(v) {
    if (v !== 'plan' && !(S.house && S.house.ready)) v = 'plan'
    markView(v)
    $('plan').toggleAttribute('hidden', v !== 'plan'); $('house').style.visibility = v === 'plan' ? 'hidden' : 'visible'   // an <svg> has no .hidden: its attribute
    S.house?.setActive(v !== 'plan')
    // the room to go to, taken before the walk starts: starting it says where you stand (inside the main door)
    const to = S.focus
    if (v === 'walk') { S.house.mode('walk'); if (to) S.house.goRoom(to) } else if (v === 'doll') { S.house.mode('doll'); S.house.focus(to) }
  }
  function hint(t) { $('hint').textContent = t; $('hint').style.opacity = '1'; clearTimeout(hint.t); hint.t = setTimeout(() => { $('hint').style.opacity = '0' }, 5000) }
  // the light, as v3's Light menu has it
  const LIGHT_NOTE = { day: 'Sun through the windows', eve: 'Dusk, warm lights on', neutral: 'Even light, to judge colours' }
  function drawLight() {
    const P = window.SC4X_HOUSE ? window.SC4X_HOUSE.PRESETS : { day: 'Daylight' }
    $('light-n').textContent = P[S.light] || 'Daylight'
    $('light-m').innerHTML = Object.entries(P).map(([k, n]) => `<button type="button" role="menuitemradio" data-l="${k}" aria-checked="${k === S.light}">${esc(n)}<small>${esc(LIGHT_NOTE[k] || '')}</small></button>`).join('')
  }
  $('light-b').addEventListener('click', () => { const m = $('light-m'); m.hidden = !m.hidden; $('light-b').setAttribute('aria-expanded', !m.hidden) })
  $('light-m').addEventListener('click', (e) => { const b = e.target.closest('[data-l]'); if (!b) return; S.light = b.dataset.l; pref('light', S.light); S.house?.light(S.light); drawLight(); $('light-m').hidden = true; $('light-b').setAttribute('aria-expanded', 'false') })
  document.addEventListener('pointerdown', (e) => { if (!$('light').contains(e.target)) { $('light-m').hidden = true; $('light-b').setAttribute('aria-expanded', 'false') } })

  function drawRooms() {
    // one chip a named space; a villa's by floor, each floor's under its name
    const floors = S.design.floors || [{ level: undefined, name: null }]
    const chips = floors.map((f) => {
      const rooms = S.design.rooms.filter((r) => f.level === undefined || r.floor === f.level)
        .filter((r, i, all) => ORDER.includes(r.type) && all.findIndex((x) => roomKey(x) === roomKey(r)) === i).sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || a.name.localeCompare(b.name))
      return (f.name ? `<span class="floor-tag">${esc(f.name)}</span>` : '') + rooms.map((r) => `<button type="button" data-id="${esc(r.id)}" aria-pressed="false">${esc(roomName(r))}</button>`).join('')
    }).join('')
    $('rooms').innerHTML = `<button type="button" data-id="" aria-pressed="${!S.focus}">${S.design.floors ? 'All rooms' : 'Whole home'}</button>` + chips
    $('rooms').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => focus(b.dataset.id || null)))
    markRooms()
  }
  // a room picked: its name's chip lit, wherever its parts are
  function markRooms() { const f = S.focus && roomOf(S.focus), key = f && roomKey(f); $('rooms').querySelectorAll('button').forEach((b) => { const r = b.dataset.id && roomOf(b.dataset.id); b.setAttribute('aria-pressed', b.dataset.id ? !!key && !!r && roomKey(r) === key : !S.focus) }) }
  // a villa's floors: the whole house, or a floor with those below it
  function drawFloors() {
    const box = $('floors'), lv = S.house && S.house.ready ? S.house.levels : []
    box.hidden = lv.length < 2 || S.view === 'plan'
    if (box.hidden) return
    const now = S.house.levelNow
    box.innerHTML = `<button type="button" data-l="" aria-pressed="${now == null}">Whole house</button>` + lv.map((x) => `<button type="button" data-l="${x.level}" aria-pressed="${now === x.level}">${esc(x.name || `Floor ${x.level}`)}</button>`).join('')
    box.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { S.house.level(b.dataset.l === '' ? null : Number(b.dataset.l)); drawFloors() }))
  }
  function focus(id) {
    S.focus = id || null
    if (S.focus && S.design) { const r = roomOf(S.focus); if (r) { (S.seen ||= new Set()).add(roomKey(r)); drawProgress() } }
    if (S.view === 'walk' && S.focus) S.house.goRoom(S.focus)
    else if (S.view === 'doll') S.house?.focus(S.focus)
    markRooms(); drawLooks(); drawPlanned(); drawPlan(); drawRoomCard()
    if (S.focus) showTab('room', true)   // a room tapped, in the house, the plan or its name: its card, its layouts
  }
  function drawPrice() {
    const b = S.design.ballpark, at = S.design.catalogue?.release, when = at ? new Date(`${at}T00:00:00`) : null
    $('price').innerHTML = (b
      ? `<h3>A ballpark for your home</h3><div class="amount">${L(b.from)} to ${L(b.to)}</div><p>For the woodwork you see: kitchen, wardrobes, panels and storage, with the design fee and GST, from the plainest finish to the finest. Furniture, curtains, appliances and lights are extra. Your designer confirms the price after measuring your home.</p>`
      : '<h3>A ballpark for your home</h3><p>Your designer shares the price after measuring your home.</p>') + (when ? `<p class="asof">Prices as of ${when.getDate()} ${MON[when.getMonth()]} ${when.getFullYear()}</p>` : '')
  }
  // a room's name, or a space's when it is one of several parts (a living, a dining and a passage in one): its living's
  function spaceName(id) {
    const r = roomOf(id); if (!r) return ''
    if (r.joins == null) return r.name
    const parts = S.design.rooms.filter((x) => x.joins === r.joins && (x.floor || 0) === (r.floor || 0))
    return (parts.find((x) => /^living/.test(x.type)) || parts.sort((a, b) => b.w * b.d - a.w * a.d)[0] || r).name
  }
  // the catalogue's pieces in the home: counted, and the ones with photos to change
  function inHome() {
    const beds = S.design.rooms.filter((r) => r.type === 'bedroom').sort((a, b) => b.w * b.d - a.w * a.d), master = beds[0]?.id
    const seen = new Set()
    return S.design.items.filter((i) => i.photo && KIND_OF_ITEM[i.kind]).map((i) => ({ kind: KIND_OF_ITEM[i.kind], photo: i.photo, room: spaceName(i.room), id: i.room, master: i.room === master }))
      .filter((p) => (p.kind !== 'bed' || p.master) && !seen.has(p.kind) && seen.add(p.kind))
  }
  function drawInHome() {
    const c = S.design.catalogue || {}, list = inHome()
    const counts = [[c.units, 'made for your walls'], [c.furniture, c.furniture === 1 ? 'piece of furniture' : 'pieces of furniture'], [c.curtains, c.curtains === 1 ? 'window dressed' : 'windows dressed'], [c.ceilings, c.ceilings === 1 ? 'false ceiling' : 'false ceilings'], [c.fixtures, 'fans, lights, ACs']].filter(([n]) => n)
    const order = ['sofa', 'dining', 'coffee', 'chair', 'bed']
    $('inhome').innerHTML = `<h3>In your home</h3><p class="muted">Every piece from HomeLane's catalogue, placed by our design rules. Tap one to see others like it.</p>
      <div class="counts">${counts.map(([n, t]) => `<div><b>${n}</b><span>${esc(t)}</span></div>`).join('')}</div>
      <div class="pieces">${order.map((k) => list.find((p) => p.kind === k)).filter(Boolean).map((p) => `<button type="button" class="piece" data-kind="${p.kind}"><img src="/api/photo/${esc(p.photo)}" alt="" loading="lazy"><span><b>${esc(KIND_NAME[p.kind][0].toUpperCase() + KIND_NAME[p.kind].slice(1))}</b><small>${esc(p.room)}</small></span><i>Change</i></button>`).join('')}
      ${!list.some((p) => p.kind === 'dining') && !(S.design.missed || []).includes('dining') && S.design.rooms.some((r) => /dining/i.test(r.type)) ? '<button type="button" class="piece add" data-kind="dining"><span><b>Dining set</b><small>Pick one; it goes in where there is room</small></span><i>Pick</i></button>' : ''}</div>`
    $('inhome').querySelectorAll('.piece').forEach((b) => b.addEventListener('click', () => openPicker(b.dataset.kind)))
  }
  // what they told us, to change any time
  const money = (b) => { const L = (n) => `₹${(n / 1e5).toFixed(1).replace(/\.0$/, '')}L`; return b.lo ? `${L(b.lo)} to ${L(b.hi)}` : `up to ${L(b.hi)}` }
  function drawTold() {
    const a = S.answers || {}, Q = S.questions, said = (q, v) => Q[q].options.find(([id]) => id === v)?.[1]
    const chips = [said('level', a.level || 'complete'), ...(a.who || []).map((w) => said('who', w)), a.cook && said('cook', a.cook), a.sleep && (a.sleep === 'dark' ? 'Dark bedrooms' : 'Soft-light bedrooms'), a.budgetRange ? `Budget ${money(a.budgetRange)}` : a.budget && a.budget !== 'open' && said('budget', a.budget), a.liked && `${Object.keys(a.liked).length} ${Object.keys(a.liked).length === 1 ? 'photo' : 'photos'} you liked`].filter(Boolean)
    $('told').innerHTML = `<h3>How you live</h3><div class="tchips">${chips.map((t) => `<span>${esc(t)}</span>`).join('')}</div><button type="button" class="linkish" id="told-edit">${pref('asked') ? 'Change your answers' : 'Tell us how you live'}</button>`
    $('told-edit').addEventListener('click', () => openAbout(0, (changed) => { if (changed) redesign('Designed for how you live', 'Designing it for how you live') }))
  }
  // ---------------------------------------------------------------- looks: a few to start, more by asking, a game
  // PD, 7 Nov 2026: "The colour options you're giving people are too many. You can start off with two or three of the most
  // popular options, and then, using the chat interface, people can request more ... Build this more like a rule-based chat
  // ... They can select certain cards ... gamify it completely". No popularity is known yet, so the three to start are
  // three far apart (the default first); the visitor's own pick stays among them. More come as cards in Ask, by rules (no
  // Claude): lighter, darker, more wood, bolder, calmer, a surprise, or all of them. Crisp white only when asked for.
  // the whole-home looks are v3's themes (PD, 14 Nov 2026: "enhance the baseline version significantly"; server/themes.mjs)
  const STARTERS = ['Japandi warm minimal', 'Earthy terracotta', 'Contemporary luxe']
  const MORE = { Lighter: ['Japandi warm minimal', 'Coastal Goan', 'Modern Indian, sage and cane', 'Crisp white'], Darker: ['Contemporary luxe', 'Urban industrial', 'South Indian heritage'],
    'More wood': ['South Indian heritage', 'Retro mid-century', 'Earthy terracotta'], Bolder: ['Retro mid-century', 'Contemporary luxe', 'Earthy terracotta'],
    Calmer: ['Japandi warm minimal', 'Modern Indian, sage and cane', 'Coastal Goan'] }
  const storyBy = (n) => S.looks.combos.find((c) => c.name === n)
  const storySw = (c) => swatch((c.picked && S.own && S.own.story) || c.story || FAMILIES.map((f) => lookCols(f, lookById(f, c[f]))[0]))
  const pickStory = (c, why) => { S.storyPicked = true; setLooks({ combo: c.id }, why || `Whole home in ${c.name}`); drawProgress() }
  function drawLooks() {
    if (!S.design) return
    const st = S.looksState, plain = !Object.keys(st.family).length && !Object.keys(st.room).length, cur = combo()
    const shown = STARTERS.map(storyBy).filter(Boolean); if (cur && !shown.includes(cur)) shown.unshift(cur)
    $('combos').innerHTML = shown.slice(0, 4).map((x) => `<button type="button" class="combo" data-id="${esc(x.id)}" aria-pressed="${x.id === cur.id && plain}">${storySw(x)}${esc(x.name)}</button>`).join('')
    $('combos').querySelectorAll('.combo').forEach((b) => b.addEventListener('click', () => pickStory(S.looks.combos.find((x) => x.id === b.dataset.id))))
    $('morelooks').innerHTML = [...Object.keys(MORE), 'Surprise me', 'Show me all'].map((k) => `<button type="button" class="rulecard" data-k="${esc(k)}">${esc(k)}</button>`).join('')
    $('morelooks').querySelectorAll('.rulecard').forEach((b) => b.addEventListener('click', () => askFor(b.dataset.k)))
    const r = S.focus && roomOf(S.focus), fam = r && r.family
    $('roombox').hidden = !r || !S.design.items.some((i) => i.room === r.id && i.family === fam)
    if ($('roombox').hidden) return
    $('roomlooks').textContent = `Looks for the ${roomName(r).toLowerCase()}`
    const now = lookFor(r.id, fam)?.id, all = S.looks[fam], few = [all.find((l) => l.id === now), ...all.filter((l) => l.id !== now && !l.white && !l.own)].filter(Boolean).slice(0, 3)
    $('looks').innerHTML = few.map((l) => `<button type="button" class="look" data-id="${esc(l.id)}" aria-pressed="${l.id === now}">${swatch(lookCols(fam, l))}${esc(l.name)}</button>`).join('')
      + (all.length > few.length ? `<button type="button" class="rulecard" id="morefam">More for the ${esc(roomName(r).toLowerCase())}</button>` : '')
    $('looks').querySelectorAll('.look').forEach((b) => b.addEventListener('click', () => { const l = lookById(fam, b.dataset.id); setLooks({ family: fam, look: l.id, roomId: r.id }, `${roomName(r)} in ${l.name}`) }))
    $('morefam')?.addEventListener('click', () => askForRoom(r, fam))
  }
  // a reply of cards in Ask: each a story (or a room's look) to tap
  function cardsMsg(text, cards) {
    const d = say('us', text); d.classList.add('cards-msg')
    const row = document.createElement('div'); row.className = 'storycards'
    row.innerHTML = cards.map((c, i) => `<button type="button" class="storycard" data-i="${i}">${c.sw}<b>${esc(c.name)}</b>${c.sub ? `<small>${esc(c.sub)}</small>` : ''}</button>`).join('')
    row.querySelectorAll('.storycard').forEach((b) => b.addEventListener('click', () => { row.querySelectorAll('.storycard').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); cards[Number(b.dataset.i)].go() }))
    d.appendChild(row); $('log').scrollTop = $('log').scrollHeight; return d
  }
  function askFor(k) {
    showTab('talk', true); say('me', k === 'Show me all' ? 'Show me all the colour stories' : k === 'Surprise me' ? 'Surprise me' : `${k}, please`)
    const cur = combo()
    if (k === 'Surprise me') { const pool = S.looks.combos.filter((c) => c.id !== cur.id && !c.white); const c = pool[Math.floor(Math.random() * pool.length)]; if (!c) return
      say('us', `How about ${c.name}? Laying it now. Tap Undo in your changes if it's not you.`); pickStory(c, `Whole home in ${c.name} (a surprise)`); return }
    const names = k === 'Show me all' ? S.looks.combos.map((c) => c.name) : MORE[k]
    const list = names.map(storyBy).filter((c) => c && c.id !== cur.id)
    cardsMsg(k === 'Show me all' ? 'Every colour story we have. Tap one to see your home in it.' : `${k}: ${list.length === 1 ? 'one that fits' : `${list.length} that fit`}. Tap one to see your home in it.`,
      list.map((c) => ({ name: c.name, sw: storySw(c), go: () => pickStory(c) })))
  }
  function askForRoom(r, fam) {
    showTab('talk', true); say('me', `More looks for the ${roomName(r).toLowerCase()}`)
    const now = lookFor(r.id, fam)?.id
    cardsMsg(`Every look we make for the ${roomName(r).toLowerCase()}. Tap one to see it.`, S.looks[fam].filter((l) => l.id !== now && !l.own).map((l) => ({ name: l.name, sw: swatch(lookCols(fam, l)), go: () => setLooks({ family: fam, look: l.id, roomId: r.id }, `${roomName(r)} in ${l.name}`) })))
  }
  // this or that: five rounds of two stories, the one picked most laid (ties: the later pick)
  const ROUNDS = [['Japandi warm minimal', 'Contemporary luxe'], ['Earthy terracotta', 'Coastal Goan'], ['Modern Indian, sage and cane', 'Urban industrial'], ['South Indian heritage', 'Retro mid-century'], ['Japandi warm minimal', 'Earthy terracotta'], ['Coastal Goan', 'Contemporary luxe']]
  function play() {
    const rounds = ROUNDS.map(([a, b]) => [storyBy(a), storyBy(b)]).filter(([a, b]) => a && b).slice(0, 5), tally = new Map(); let i = 0
    if (rounds.length < 3) return
    showTab('talk', true); say('me', "Let's find my style")
    const next = () => {
      if (i >= rounds.length) { const best = [...tally].sort((p, q) => q[1].n - p[1].n || q[1].at - p[1].at)[0][1].c
        cardsMsg(`You picked ${best.name} ${tally.get(best.id).n} times out of ${rounds.length}. That's your style.`, [{ name: `Lay my home in ${best.name}`, sw: storySw(best), sub: 'Tap to see it', go: () => pickStory(best, `Whole home in ${best.name} (your style)`) }]); return }
      const [a, b] = rounds[i]
      cardsMsg(`Round ${i + 1} of ${rounds.length}: which would you live with?`, [a, b].map((c) => ({ name: c.name, sw: storySw(c), go: () => { const t = tally.get(c.id) || { c, n: 0, at: 0 }; t.n++; t.at = i; tally.set(c.id, t); i++; setTimeout(next, 250) } })))
    }
    next()
  }
  $('play').addEventListener('click', play)
  // how far the home is the visitor's own: five steps, each a tap away, the next one offered
  function drawProgress() {
    if (!S.design || !$('progress')) return
    const rooms = S.design.rooms.filter((x, i, all) => ORDER.includes(x.type) && !['bathroom', 'balcony', 'utility', 'foyer', 'store', 'passage'].includes(x.type) && all.findIndex((y) => roomKey(y) === roomKey(x)) === i)
    const seen = rooms.filter((r) => (S.seen || new Set()).has(roomKey(r))).length
    const steps = [
      { done: !!(S.answers.who || []).length, part: 1, say: 'Tell us how you live', go: () => openAbout(0) },
      { done: !!S.storyPicked, part: 1, say: 'Pick a colour story', go: () => showTab('looks', true) },
      { done: rooms.length && seen >= rooms.length, part: rooms.length ? Math.min(1, seen / rooms.length) : 1, say: `Look into every room (${seen} of ${rooms.length})`, go: () => { const r = rooms.find((x) => !(S.seen || new Set()).has(roomKey(x))); if (r) focus(r.id) } },
      { done: !!Object.keys(S.answers.liked || {}).length, part: 1, say: 'Say yes to a piece you like', go: () => showTab('pieces', true) },
      { done: S.trail.some((t) => !t.undone && /^[^:]+: /.test(t.text || '') && !/^Whole home/.test(t.text || '')), part: 1, say: 'Lay a room your way', go: () => showTab('room', true) },
    ]
    const pct = Math.round(100 * steps.reduce((t, x) => t + (x.done ? 1 : x.part < 1 ? x.part : 0), 0) / steps.length), nx = steps.find((x) => !x.done)
    const R = 16, C = 2 * Math.PI * R
    $('progress').innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="${R}" class="ring-bg"/><circle cx="20" cy="20" r="${R}" class="ring" stroke-dasharray="${(C * pct / 100).toFixed(1)} ${C.toFixed(1)}"/></svg>`
      + `<div><b>Your home is ${pct}% yours</b>${nx ? `<button type="button" class="linkish" id="nextstep">Next: ${esc(nx.say)}</button>` : '<small>Every step done. A designer can take it from here.</small>'}</div>`
    $('nextstep')?.addEventListener('click', nx.go)
  }
  function drawPlanned() {
    const hl = S.design.highlights, r = S.focus && roomOf(S.focus), key = r && roomKey(r)
    // a living space's parts under its one name (PD, 7 Nov 2026: one room), each line once
    const list = (r ? hl.filter((h) => roomOf(h.room) && roomKey(roomOf(h.room)) === key) : hl).filter((h, i, all) => all.findIndex((x) => x.text === h.text && roomKey(roomOf(x.room) || {}) === roomKey(roomOf(h.room) || {})) === i)
    $('plannedtitle').textContent = r ? `What we planned in the ${roomName(r).toLowerCase()}` : 'What we planned'
    $('planned').innerHTML = list.length ? list.map((h) => `<li>${esc(h.text)}${r ? '' : ` <small>· ${esc(roomOf(h.room) ? roomName(roomOf(h.room)) : '')}</small>`}</li>`).join('') : '<li>Open space, kept clear.</li>'
  }
  // ---------------------------------------------------------------- the panel: one part at a time; on a phone a sheet
  // pulled up over the house's foot, to a peek, half or nearly all of the screen (PD, 7 Nov 2026: "seamless to use on a
  // mobile device ... very, very intuitive and simple")
  const phone = () => matchMedia('(max-width: 900px)').matches
  function sheet(state) { $('panel').dataset.sheet = state; document.body.dataset.sheet = state; $('grip').setAttribute('aria-label', state === 'full' ? 'Show less of the panel' : 'Show more of the panel') }
  function showTab(t, open) {
    S.tab = t
    document.querySelectorAll('#panel [role="tab"]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === t)))
    document.querySelectorAll('#panel .pane').forEach((p) => { p.hidden = p.dataset.pane !== t })
    if (t === 'talk') $('tab-talk').querySelector('.dot')?.remove()
    if (t === 'looks') S.lookedLooks = true
    if (open && phone() && $('panel').dataset.sheet === 'peek') sheet('half')
  }
  document.querySelectorAll('#panel [role="tab"]').forEach((b) => b.addEventListener('click', () => { if (!S.dragged) showTab(b.dataset.tab, true) }))
  $('grip').addEventListener('click', () => { if (S.dragged) return; const st = $('panel').dataset.sheet; sheet(st === 'peek' ? 'half' : st === 'half' ? 'full' : 'peek') })
  // dragged by its grip or its tabs, it settles at the nearest of its three heights
  ;(() => {
    const P = $('panel')
    let y0 = null, t0 = 0
    const stops = () => { const H = P.offsetHeight, peek = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--peek')) || 96; return { peek: H - peek, half: Math.max(0, H - innerHeight * 0.52), full: 0 } }
    const down = (e) => { if (!phone()) return; y0 = e.clientY; t0 = stops()[P.dataset.sheet] ?? 0; S.dragged = false }
    const move = (e) => {
      if (y0 == null) return
      const dy = e.clientY - y0
      if (!S.dragged && Math.abs(dy) < 8) return
      if (!S.dragged) { S.dragged = true; P.classList.add('dragging'); e.currentTarget.setPointerCapture?.(e.pointerId) }
      P.style.transform = `translateY(${Math.max(0, Math.min(stops().peek, t0 + dy))}px)`
    }
    const up = (e) => {
      if (y0 == null) return
      const o = stops(), at = Math.max(0, Math.min(o.peek, t0 + (e.clientY - y0))); y0 = null
      if (!S.dragged) return
      P.classList.remove('dragging'); P.style.transform = ''
      sheet(Object.keys(o).sort((a, b) => Math.abs(o[a] - at) - Math.abs(o[b] - at))[0])
      setTimeout(() => { S.dragged = false }, 0)   // the click that ends a drag is not a tap
    }
    for (const el of [$('grip'), P.querySelector('.tabs')]) { el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up) }
  })()

  // ---------------------------------------------------------------- a room's card: its size and the layouts it takes
  // (PD, 7 Nov 2026: "click on rooms ... to see the different layouts possible for a particular room. Then the room gets
  // repositioned based on what layout they choose"): each layout a plan of the room as SpaceCraft lays it, the one laid
  // now first; one tapped is laid in the home
  const sqftOf = (rooms) => Math.round(rooms.reduce((t, x) => t + x.w * x.d, 0) / 92903)
  const lvType = (t) => /^(living|livingDining|dining)$/.test(t)
  // a living space is one room (PD, 7 Nov 2026: "Living and dining is basically the same room ... unless there is a solid
  // wall separating them"): the parts of one open space, living, dining or a family area, under one name, its size their
  // area; every other room by its own name (a kitchen open to them stays the kitchen)
  const roomKey = (r) => (lvType(r.type) && r.joins != null ? `s${r.floor || 0}:${r.joins}` : `n${r.floor || 0}:${r.name}`)
  const spaceOf = (r) => (lvType(r.type) && r.joins != null ? S.design.rooms.filter((x) => (x.floor || 0) === (r.floor || 0) && x.joins === r.joins && lvType(x.type)) : [r])
  function roomName(r) {
    const names = [...new Set(spaceOf(r).map((x) => x.name.replace(/\s+\d+$/, '')))]
    if (names.length < 2) return r.name.replace(/\s+\d+$/, (m) => (spaceOf(r).length > 1 ? '' : m))
    const lv = names.find((n) => /^living/i.test(n)), dn = names.find((n) => /^dining/i.test(n)), rest = names.filter((n) => n !== lv && n !== dn)
    const list = [lv && dn ? 'Living and dining' : lv || dn, ...rest].filter(Boolean)
    return list.length === 1 ? list[0] : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1].toLowerCase()}`
  }
  const partsOf = (r) => S.design.rooms.filter((x) => (x.floor || 0) === (r.floor || 0) && (x.name === r.name || (r.joins != null && x.joins === r.joins && (!lvType(r.type) || lvType(x.type)))))
  const sizeOf = (r) => { const sp = spaceOf(r), own = sp.length > 1 ? sp : S.design.rooms.filter((x) => (x.floor || 0) === (r.floor || 0) && x.name === r.name); return own.length > 1 ? `${sqftOf(own)} sq ft` : `${ftin(r.w)} × ${ftin(r.d)}` }
  // a room's layouts: its own, or its open space's (a living's are its space's, by the part it is planned from)
  function optionsFor(r) {
    if (S.options[r.id]) return { id: r.id, ...S.options[r.id] }
    const near = partsOf(r).map((x) => x.id).find((id) => S.options[id])
    return near ? { id: near, ...S.options[near] } : null
  }
  const KIND_COL = { sofa: '#d9773a', chair: '#e3a36a', 'coffee-table': '#c99a3c', 'side-table': '#c99a3c', dining: '#3f8f63', bed: '#3d6fb0', wardrobe: '#8f96a3', cabinet: '#a5abb5', 'tv-unit': '#6b57b5', vanity: '#a5abb5', loft: '#c3c7ce', furniture: '#b7a58a', appliance: '#7d8591' }
  // a plan of a room (and its open space) from above: one floor, the walls round it (none on the lines between the parts
  // of one space, PD 7 Nov 2026: "Living and dining is basically the same room"), doorways open, windows in blue, and each
  // piece drawn as what it is, the sofa, TV and dining set named (PD, 7 Nov: "This layout piece looks very weird. I can't
  // see any layout here")
  const PIECE_NAME = { sofa: 'Sofa', 'tv-unit': 'TV', dining: 'Dining', bed: 'Bed', wardrobe: 'Wardrobe', chair: '' }
  function miniPlan(svg, slice, focusName, bare) {
    const R = slice.rooms; if (!R.length) return
    const x0 = Math.min(...R.map((q) => q.x)), y0 = Math.min(...R.map((q) => q.y)), x1 = Math.max(...R.map((q) => q.x + q.w)), y1 = Math.max(...R.map((q) => q.y + q.d))
    const pad = 260, W = x1 - x0 + 2 * pad, H = y1 - y0 + 2 * pad, k = Math.min(400 / W, 300 / H), ox = (400 - W * k) / 2 - (x0 - pad) * k, oy = (300 - H * k) / 2 - (y0 - pad) * k
    const X = (v) => +(ox + v * k).toFixed(1), Y = (v) => +(oy + v * k).toFixed(1), L = (v) => +(v * k).toFixed(1)
    let g = ''
    for (const q of R) g += `<rect x="${X(q.x)}" y="${Y(q.y)}" width="${L(q.w)}" height="${L(q.d)}" fill="#fffaf0"/>`
    // the walls: each part's edges less where another part of the space runs along them, less its doorways and openings
    const cut = (segs, a, b) => segs.flatMap(([p, q]) => (b <= p || a >= q ? [[p, q]] : [[p, Math.max(p, a)], [Math.min(q, b), q]].filter(([u, v]) => v - u > 20)))
    for (const q of R) for (const side of ['T', 'B', 'L', 'R']) {
      const hz = side === 'T' || side === 'B', at = side === 'T' ? q.y : side === 'B' ? q.y + q.d : side === 'L' ? q.x : q.x + q.w, s0 = hz ? q.x : q.y, len = hz ? q.w : q.d
      let segs = [[s0, s0 + len]]
      for (const o of R) { if (o === q) continue
        const oat = hz ? [o.y, o.y + o.d] : [o.x, o.x + o.w]; if (!oat.some((v) => Math.abs(v - at) < 30)) continue
        segs = cut(segs, hz ? o.x : o.y, hz ? o.x + o.w : o.y + o.d) }
      const wins = []
      for (const o of q.openings || []) { if (o.side !== side) continue; const a = s0 + o.at, b = a + o.w; if (o.kind === 'window') wins.push([a, b]); else segs = cut(segs, a, b) }
      const line = (a, b, c, wd) => { const [ax, ay, bx, by] = hz ? [a, at, b, at] : [at, a, at, b]; g += `<line x1="${X(ax)}" y1="${Y(ay)}" x2="${X(bx)}" y2="${Y(by)}" stroke="${c}" stroke-width="${wd}" stroke-linecap="square"/>` }
      segs.forEach(([a, b]) => line(a, b, '#3b4350', 4)); wins.forEach(([a, b]) => line(a, b, '#7fb0dc', 4))
    }
    if (bare) { svg.innerHTML = g; return }
    const labels = []
    for (const i of slice.items) { const c = KIND_COL[i.kind] || '#b9bec7', w = L(i.w), d = L(i.d)
      let body = `<rect x="${-w / 2}" y="${-d / 2}" width="${w}" height="${d}" rx="2" fill="${c}" fill-opacity=".9"/>`
      if (i.kind === 'sofa') body += `<rect x="${-w / 2}" y="${-d / 2}" width="${w}" height="${(d * 0.3).toFixed(1)}" rx="2" fill="#000" fill-opacity=".18"/>`
      else if (i.kind === 'bed') body += `<rect x="${(-w / 2 + 2).toFixed(1)}" y="${(-d / 2 + 2).toFixed(1)}" width="${(w - 4).toFixed(1)}" height="${(d * 0.16).toFixed(1)}" rx="1.5" fill="#fff" fill-opacity=".7"/>`
      else if (i.kind === 'dining') { const n = Math.max(1, Math.round(i.w / 600)); body = `<rect x="${(-w / 2 + 6).toFixed(1)}" y="${(-d / 2 + 6).toFixed(1)}" width="${(w - 12).toFixed(1)}" height="${(d - 12).toFixed(1)}" rx="2" fill="${c}"/>`
        for (let j = 0; j < n; j++) { const cx = (-w / 2 + 6 + (w - 12) * (j + 0.5) / n).toFixed(1); body += `<circle cx="${cx}" cy="${(-d / 2 + 3).toFixed(1)}" r="3" fill="${c}" fill-opacity=".6"/><circle cx="${cx}" cy="${(d / 2 - 3).toFixed(1)}" r="3" fill="${c}" fill-opacity=".6"/>` } }
      g += `<g transform="translate(${X(i.x)} ${Y(i.y)}) rotate(${i.rot || 0})">${body}</g>`
      const n = PIECE_NAME[i.kind]; if (n && !labels.some((l) => l.n === n && Math.hypot(l.x - X(i.x), l.y - Y(i.y)) < 30)) labels.push({ n, x: X(i.x), y: Y(i.y) })
    }
    for (const l of labels) g += `<text x="${l.x}" y="${l.y + 3.5}" text-anchor="middle" font-size="10" font-weight="700" fill="#1f2630" stroke="#fffaf0" stroke-width="3" paint-order="stroke">${l.n}</text>`
    svg.innerHTML = g
  }
  // ---------------------------------------------------------------- a room made real (PD, 10 Dec 2026: 5 room views a visitor)
  // Each room's view is made on our Mac from the design as it is now: a 360 photo of it (or a still made real by an image
  // model), one of the visitor's room views each, looked round and walked room to room through its doors (pano.js). The
  // queue says where theirs is and how far it has got. The server keeps them against the sign-in, for this visitor only
  const realQ = () => `society=${encodeURIComponent(S.soc.slug)}&layout=${encodeURIComponent(S.layout.id)}${S.flip ? '&flip=1' : ''}`
  const going = (j) => j.status === 'queued' || j.status === 'working'
  async function realLoad() {
    clearTimeout(S.realT); if (!S.soc || !S.layout || !S.me) return
    const at = realQ()
    try {
      const r = await api(`/api/renders?${at}`, null, false); if (at !== realQ()) return
      const was = S.real; S.real = r; r.at = at
      for (const j of (was && was.jobs) || []) if (going(j)) { const n = r.jobs.find((x) => x.id === j.id); if (!n) toast(`${j.name || 'Your room'} is ready. Open it from its card to look round.`); else if (n.status === 'failed') toast(n.error) }
      drawReal()
    } catch {}
    if (S.real && S.real.jobs.some(going)) S.realT = setTimeout(realLoad, 2500)
  }
  const realIds = (r) => new Set(partsOf(r).map((x) => x.id))
  const REAL_ROOMS = ['living', 'dining', 'livingDining', 'bedroom', 'kitchen', 'study', 'dressing', 'puja', 'foyer']
  function drawReal() {
    const box = $('rc-real'); if (!box || !S.design) return
    const r = S.focus && roomOf(S.focus), R = S.real; if (!r || !R) { box.innerHTML = ''; return }
    const ids = realIds(r), views = R.views.filter((v) => ids.has(v.room)), job = R.jobs.find((j) => ids.has(j.room) && going(j)), fail = R.jobs.find((j) => ids.has(j.room) && j.status === 'failed')
    const what = R.engine === 'ai' ? 'A photo of this room, made real from your design.' : 'A 360 photo of this room from your design. Look round it and walk on to the next room.'
    const left = `${R.credits} of ${R.start} room view${R.start === 1 ? '' : 's'} left`
    let body
    if (job) {
      const pct = Math.round((job.progress || 0) * 100)
      body = `<p class="rc-note">${job.status === 'queued' ? `In line: ${job.place === 1 ? 'next' : `number ${job.place}`}. Yours starts as soon as the one before is done.` : `${esc(job.step || 'Making it')}… ${pct}%`}</p>
        <div class="rc-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${Math.max(3, pct)}%"></span></div><p class="rc-note">A few minutes. You can keep changing your home meanwhile.</p>`
    } else if (views.length) {
      body = `<button type="button" class="rc-realbtn" id="rc-look">Look round it</button><p class="rc-note">${esc(left)}. ${R.credits ? '<button type="button" class="rc-again" id="rc-again">Changed it since? Make it again</button>' : ''}</p>`
    } else if (R.credits > 0) {
      body = `<button type="button" class="rc-realbtn" id="rc-ask">See it real</button><p class="rc-note">Uses one room view. ${esc(left)}.</p>${fail ? `<p class="rc-note rc-warn">${esc(fail.error)}</p>` : ''}`
    } else body = `<p class="rc-note rc-warn">You have used your ${R.start} room views. Talk to a designer to see more of your home made real.</p>`
    box.innerHTML = `<div class="rc-realhead"><h3>See it real</h3></div><p class="rc-note">${what}</p>${body}`
    box.querySelector('#rc-look')?.addEventListener('click', () => openReal(views[0].id))
    box.querySelector('#rc-ask')?.addEventListener('click', () => askReal(r))
    box.querySelector('#rc-again')?.addEventListener('click', () => askReal(r))
  }
  async function askReal(r) {
    if (S.realBusy) return; S.realBusy = true
    try { const out = await api('/api/renders', { ...req(), room: r.id, roomName: roomName(r) }); if (out.again) toast(out.job.status === 'done' ? 'This view already shows your room as it is now.' : 'This room is already on its way.') }
    catch (e) { toast(e.message) }
    finally { S.realBusy = false; await realLoad() }
  }
  async function openReal(start) {
    try { if (!window.THREE) await script('/vendor/three.min.js'); if (!window.SC4X_PANO) await script('/pano.js') } catch { return toast('This view could not open here. Try a newer browser.') }
    S.house?.setActive(false)
    window.SC4X_PANO.open({ views: S.real.views, start, onClose: () => S.house?.setActive(S.view !== 'plan') })
  }
  const sliceNow = (r) => { const rooms = partsOf(r), ids = new Set(rooms.map((x) => x.id)); return { rooms, items: S.design.items.filter((i) => ids.has(i.room) && (!(i.z > 300) || i.kind === 'tv-unit') && !/^(curtain|light|fan|ac|panel)$/.test(i.kind)) } }
  function drawRoomCard() {
    const el = $('roomcard'); if (!S.design) return
    const r = S.focus && roomOf(S.focus)
    if (!r) {
      const rooms = S.design.rooms.filter((x, i, all) => ORDER.includes(x.type) && !['bathroom', 'balcony', 'utility', 'foyer', 'store'].includes(x.type) && all.findIndex((y) => roomKey(y) === roomKey(x)) === i)
        .sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type) || a.name.localeCompare(b.name))
      el.innerHTML = `<div class="rc-head"><h2>Your home, room by room</h2></div><p class="rc-note">Tap a room, here or in the house, to see the layouts it takes and lay it another way.</p>
        <div class="roomlist">${rooms.map((x) => { const o = optionsFor(x); return `<button type="button" data-id="${esc(x.id)}"><b>${esc(roomName(x))}</b><small>${esc(sizeOf(x))}${o && o.list.length > 1 ? ` · ${o.list.length} layouts` : ''}</small></button>` }).join('')}</div>`
      el.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => focus(b.dataset.id)))
      return
    }
    const o = optionsFor(r), many = o && o.list.length > 1
    el.innerHTML = `<button type="button" class="rc-back" id="rc-back">&larr; All rooms</button><div class="rc-head"><h2>${esc(roomName(r))}</h2><span class="rc-size">${esc(sizeOf(r))}</span></div>` +
      (many ? `<p class="rc-note">${o.list.length} ways to lay it. Tap one to see it in your home.</p><div class="layouts">${o.list.map((n, i) => `<button type="button" class="lay${i ? ' wait' : ''}" data-i="${i}" aria-pressed="${i === 0}"><svg viewBox="0 0 400 300" role="img" aria-label="${esc(n)}"></svg><span>${esc(n)}</span><small>${i === 0 ? 'As it is now' : 'Tap to lay it'}</small></button>`).join('')}</div>`
        : `<p class="rc-note">${o ? 'This room is laid the one way it takes.' : 'Ask for anything in this room in Ask.'}</p><div class="layouts"><button type="button" class="lay" data-i="0" aria-pressed="true"><svg viewBox="0 0 400 300" role="img" aria-label="${esc(r.name)}"></svg><span>As it is now</span></button></div>`)
    if (REAL_ROOMS.includes(r.type)) { el.insertAdjacentHTML('beforeend', '<div class="rc-real" id="rc-real"></div>'); drawReal() }   // (a room we design: server.mjs REAL_ROOMS)
    $('rc-back').addEventListener('click', () => focus(null))
    miniPlan(el.querySelector('.lay[data-i="0"] svg'), sliceNow(r), r.name)
    // a layout still being drawn shows the room's walls and says so, never an empty card
    const atNow = o && JSON.stringify([homePath(), S.flip, S.uses, S.layouts, S.answers, o.id])
    el.querySelectorAll('.lay.wait').forEach((b) => { const got = S.prev && S.prev.get(`${atNow}|${b.dataset.i}`), s = b.querySelector('small')
      if (got && got.rooms?.length) { b.classList.remove('wait'); miniPlan(b.querySelector('svg'), got, r.name); if (s) s.textContent = 'Tap to lay it'; return }
      miniPlan(b.querySelector('svg'), sliceNow(r), r.name, true); if (s) s.textContent = 'Drawing it…' })
    el.querySelectorAll('.lay').forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.i); if (i > 0 && many) pickLayout(o.id, i, o.list[i], r.name) }))
    if (many) previews(r, o)
  }
  // the other layouts designed ahead with the home's first draft (PD, 22 Nov 2026: "Keep all the options pre-done"): kept
  // for the draft as it is, so a room's card shows them at once
  function keepPreviews(pre) {
    if (!pre || typeof pre !== 'object') return; S.prev ||= new Map()
    for (const [room, byI] of Object.entries(pre)) { const at = JSON.stringify([homePath(), S.flip, S.uses, S.layouts, S.answers, room])
      for (const [i, got] of Object.entries(byI || {})) if (got && got.rooms) S.prev.set(`${at}|${i}`, got) }
  }
  // the other layouts, designed on the server one after another (not drawn in 3D), kept for this design as it is now
  async function previews(r, o) {
    const at = JSON.stringify([homePath(), S.flip, S.uses, S.layouts, S.answers, o.id]); S.prev ||= new Map()
    for (let i = 1; i < o.list.length; i++) {
      const k = `${at}|${i}`
      let got = S.prev.get(k)
      if (!got) { try { got = await api('/api/home/design', { ...req(), preview: true, ask: { room: o.id, index: i } }) } catch { got = null } if (got) S.prev.set(k, got) }
      if (S.focus !== r.id) return
      const b = document.querySelector(`#roomcard .lay[data-i="${i}"]`); if (!b) return
      b.classList.remove('wait')
      if (got && got.rooms?.length) { miniPlan(b.querySelector('svg'), got, r.name); b.querySelector('small').textContent = 'Tap to lay it' } else { b.querySelector('small').textContent = 'Could not draw it. Tap to lay it anyway' }
    }
  }
  // a layout chosen: the home laid again with it, then drawn in 3D
  async function pickLayout(roomId, i, name, roomName) {
    keep(); addTrail(`${roomName}: ${name}`); remember()
    status(`Laying the ${roomName.toLowerCase()} again`)
    const seq = ++S.seq
    try {
      const r = await api('/api/home/design', { ...req(), ask: { room: roomId, index: i } })
      if (seq !== S.seq) return
      relaid(r.design, r.layouts, r.options, r.answers, r.picked); drawChips()
      if (r.scenes) loadScene(r.scenes, 'change'); else status(null)
    } catch (e) { status(null); toast(e.message) }
  }
  // ---------------------------------------------------------------- the plan as v3 draws it (js/editor.js renderWalls,
  // buildOpeningVisual; js/openings.js drawPassage; js/plantrace.js open edges): each room's walls on its sides, cut only
  // by its own doors, windows and openings (a door on a wall two rooms share is on both: v3's twins), a corner post at
  // each corner; a door's leaf and swing from the half that has the leaf, a sliding door's glass and panels, a window's
  // glass, an opening's jambs and dashed line (a lintel: dashed on both faces), and no wall at all where two parts of one
  // room meet (a faint dashed line). In mm, as the design is
  const WALL = 110, WALL_FILL = '#4b5058', INK = '#284180', GLASS = '#cfe6f5'
  const AXN = { T: [[1, 0], [0, 1]], B: [[1, 0], [0, -1]], L: [[0, 1], [1, 0]], R: [[0, 1], [-1, 0]] }   // along the side, into the room
  const solidRuns = (L, cuts) => { const out = []; let cur = 0; cuts.sort((a, b) => a[0] - b[0]).forEach(([a, b]) => { if (a > cur) out.push([cur, a]); cur = Math.max(cur, b) }); if (cur < L) out.push([cur, L]); return out }
  function walls2d(R) {
    const out = [], hh = WALL / 2, rect = (x, y, w, h, fill = WALL_FILL) => out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" pointer-events="none"/>`)
    const line = (pts, stroke, sw, extra = '') => out.push(`<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${stroke}" stroke-width="${sw}" ${extra} pointer-events="none"/>`)
    for (const r of R) {
      const on = (s) => r.openings.filter((o) => o.side === s).map((o) => [o.at, o.at + o.w])
      ;[[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.d], [r.x + r.w, r.y + r.d]].forEach(([cx, cy]) => rect(cx - hh, cy - hh, WALL, WALL))
      solidRuns(r.w, on('T')).forEach(([a, b]) => rect(r.x + a, r.y - hh, b - a, WALL))
      solidRuns(r.w, on('B')).forEach(([a, b]) => rect(r.x + a, r.y + r.d - hh, b - a, WALL))
      solidRuns(r.d, on('L')).forEach(([a, b]) => rect(r.x - hh, r.y + a, WALL, b - a))
      solidRuns(r.d, on('R')).forEach(([a, b]) => rect(r.x + r.w - hh, r.y + a, WALL, b - a))
    }
    for (const r of R) for (const o of r.openings) {
      const [[ax, ay], [nx, ny]] = AXN[o.side], c = o.at + o.w / 2, w = o.w
      const mid = o.side === 'T' ? [r.x + c, r.y] : o.side === 'B' ? [r.x + c, r.y + r.d] : o.side === 'L' ? [r.x, r.y + c] : [r.x + r.w, r.y + c]
      const P = (u, v) => [mid[0] + ax * u + nx * v, mid[1] + ay * u + ny * v]          // u along the wall from the middle, v into the room
      if (o.kind === 'edge') { line([P(-w / 2, 0), P(w / 2, 0)], '#c3cbe0', 14, 'stroke-dasharray="70 70"'); continue }
      if (o.kind === 'window') { const q = [P(-w / 2, -hh), P(w / 2, -hh), P(w / 2, hh), P(-w / 2, hh)]; out.push(`<polygon points="${q.map((p) => p.join(',')).join(' ')}" fill="${GLASS}" stroke="${INK}" stroke-width="16" pointer-events="none"/>`); line([P(-w / 2, 0), P(w / 2, 0)], INK, 16); continue }
      if (o.kind === 'sliding') { const g = hh + 10, q = [P(-w / 2, -g), P(w / 2, -g), P(w / 2, g), P(-w / 2, g)]; out.push(`<polygon points="${q.map((p) => p.join(',')).join(' ')}" fill="${GLASS}" stroke="${INK}" stroke-width="16" pointer-events="none"/>`)
        line([P(-w / 2, -hh / 2), P(w * 0.04, -hh / 2)], INK, 30); line([P(-w * 0.04, hh / 2), P(w / 2, hh / 2)], INK, 30); continue }
      if (o.kind === 'opening') { [-w / 2, w / 2].forEach((u) => line([P(u, -hh - 10), P(u, hh + 10)], INK, 30)); (o.lintel ? [-hh + 15, hh - 15] : [0]).forEach((v) => line([P(-w / 2, v), P(w / 2, v)], '#3777B6', 18, 'stroke-dasharray="80 55"')); continue }
      // a door: its leaf open at right angles from the hinge jamb, into the room it swings into, and its swing
      if (o.leaf === false) continue
      const hs = o.hinge === 'end' ? 1 : -1, into = o.swing === 'out' ? -1 : 1, hinge = P(hs * w / 2, 0), shut = P(-hs * w / 2, 0), tip = P(hs * w / 2, into * w)
      line([hinge, tip], INK, 30)
      const cross = (shut[0] - hinge[0]) * (tip[1] - hinge[1]) - (shut[1] - hinge[1]) * (tip[0] - hinge[0])
      out.push(`<path d="M${shut.join(',')} A${w},${w} 0 0 ${cross > 0 ? 1 : 0} ${tip.join(',')}" fill="none" stroke="#9fb0d0" stroke-width="22" pointer-events="none"/>`)
    }
    return out
  }
  function drawPlan() {
    if (!S.design) return
    // a villa: its floors side by side, each under its name
    const floors = S.design.floors || null, shiftX = new Map()
    let xs = 0
    for (const f of floors || []) { const rs = S.design.rooms.filter((r) => r.floor === f.level); shiftX.set(f.level, xs); xs += Math.max(...rs.map((r) => r.x + r.w)) + 2400 }
    const sx = (r) => (floors ? shiftX.get(r.floor) || 0 : 0)
    const R = S.design.rooms.map((r) => ({ ...r, x: r.x + sx(r) })), items = S.design.items.map((it) => ({ ...it, x: it.x + (floors ? shiftX.get(it.floor) || 0 : 0) }))
    const x1 = Math.max(...R.map((r) => r.x + r.w)), y1 = Math.max(...R.map((r) => r.y + r.d)), pad = 500, out = []
    if (floors) for (const f of floors) out.push(`<text x="${shiftX.get(f.level)}" y="-650" font-family="Lato, Arial, sans-serif" font-weight="900" font-size="420" fill="#E71C24">${esc(f.name)}</text>`)
    const fname = S.focus && roomOf(S.focus)?.name
    for (const r of R) out.push(`<g class="room" data-id="${esc(r.id)}"><rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.d}" fill="${fname && r.name === fname ? '#EAF4FB' : ROOMFILL[r.type] || '#eee'}"/></g>`)
    out.push(...walls2d(R))
    // a villa's staircase as plans draw one (v3, js/floors.js): its treads and landing, the line up it with UP; over it on
    // the floor above the opening, hatched, a rail on its open edges
    const fx = (f) => (floors ? shiftX.get(f) || 0 : 0), none = 'pointer-events="none"'
    if ((S.design.stairs || []).length) out.unshift('<defs><pattern id="sc4x-void" width="160" height="160" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="160" height="160" fill="rgba(40,65,128,.07)"/><line x1="0" y1="0" x2="0" y2="160" stroke="rgba(40,65,128,.28)" stroke-width="18"/></pattern>'
      + '<marker id="sc4x-up" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#284180"/></marker></defs>')
    for (const v of S.design.voids || []) { const dx = fx(v.floor); if (!v.rects.length) continue
      for (const q of v.rects) out.push(`<rect x="${q.x + dx}" y="${q.y}" width="${q.w}" height="${q.d}" fill="url(#sc4x-void)" stroke="#284180" stroke-width="14" stroke-dasharray="60 45" ${none}/>`)
      for (const e of v.open) out.push(`<line x1="${e[0] + dx}" y1="${e[1]}" x2="${e[2] + dx}" y2="${e[3]}" stroke="#3d4552" stroke-width="45" stroke-linecap="round" ${none}/>`)
      const big = v.rects.reduce((a, q) => (q.w * q.d > a.w * a.d ? q : a))
      // along its lower edge, clear of the room's own name in its middle
      out.push(`<text x="${big.x + dx + big.w / 2}" y="${big.y + big.d - 110}" text-anchor="middle" font-family="Lato, Arial, sans-serif" font-weight="700" font-size="150" fill="#284180" paint-order="stroke" stroke="#fff" stroke-width="40" ${none}>Open to below</text>`)
    }
    for (const st of S.design.stairs || []) { const dx = fx(st.floor)
      for (const q of st.steps) out.push(`<rect x="${q.x + dx}" y="${q.y}" width="${q.w}" height="${q.d}" fill="${q.landing ? '#e4dccd' : '#f6f1e8'}" stroke="#9a8d7c" stroke-width="12" ${none}/>`)
      if (st.line.length > 1) {
        out.push(`<polyline points="${st.line.map(([x, y]) => `${x + dx},${y}`).join(' ')}" fill="none" stroke="#284180" stroke-width="24" stroke-linejoin="round" marker-end="url(#sc4x-up)" ${none}/>`)
        out.push(`<text x="${st.line[0][0] + dx}" y="${st.line[0][1] + 60}" text-anchor="middle" font-family="Lato, Arial, sans-serif" font-weight="900" font-size="170" fill="#284180" paint-order="stroke" stroke="#f6f1e8" stroke-width="40" ${none}>UP</text>`)
      }
    }
    // a washroom's WC and shower area as the builder's sheet draws them (the vanity is laid by them), under what is planned
    for (const r of S.design.rooms) for (const f of r.fixtures || []) { const x = f.x + sx(r), cx = x + f.w / 2, cy = f.y + f.d / 2
      if (f.kind === 'shower') out.push(`<g ${none}><rect x="${x}" y="${f.y}" width="${f.w}" height="${f.d}" fill="rgba(55,119,182,.10)" stroke="#3777B6" stroke-width="14" stroke-dasharray="60 45"/><text x="${cx}" y="${cy + 45}" text-anchor="middle" font-family="Lato, Arial, sans-serif" font-weight="700" font-size="${Math.round(Math.min(150, Math.max(90, f.w / 6)))}" fill="#3777B6">Shower</text></g>`)
      else out.push(`<g ${none}><rect x="${x}" y="${f.y}" width="${f.w}" height="${f.d}" rx="40" fill="#fff" stroke="#8a8f96" stroke-width="14"/><ellipse cx="${cx}" cy="${cy}" rx="${Math.round(f.w * 0.3)}" ry="${Math.round(f.d * 0.32)}" fill="none" stroke="#8a8f96" stroke-width="14"/><text x="${cx}" y="${cy + 40}" text-anchor="middle" font-family="Lato, Arial, sans-serif" font-weight="700" font-size="${Math.round(Math.min(120, Math.max(70, Math.min(f.w, f.d) / 4)))}" fill="#646363">WC</text></g>`)
    }
    for (const it of items) {
      if (['decor', 'appliance', 'fan', 'light', 'ac'].includes(it.kind) || it.z > 1300) continue
      // hung over a WC: dashed, as a plan draws what is overhead, so the WC under it shows
      if (/over the WC$/.test(it.name)) { out.push(`<rect x="${it.x - it.w / 2}" y="${it.y - it.d / 2}" width="${it.w}" height="${it.d}" fill="none" stroke="#6b4a33" stroke-width="16" stroke-dasharray="50 35" transform="rotate(${it.rot} ${it.x} ${it.y})"><title>${esc(it.name)}</title></rect>`); continue }
      const p = paint(it), fill = p?.hex || ({ bed: '#d8cdbb', sofa: '#cdbfa9', dining: '#b08b62', 'coffee-table': '#6b4a33', 'side-table': '#6b4a33', tv: '#222', fridge: '#b9bec4', plant: '#8CC0E5', chair: '#b56a48', curtain: '#b9a58c', panel: '#8a6a4a' }[it.kind] || '#c9c2b6')
      out.push(`<rect x="${it.x - it.w / 2}" y="${it.y - it.d / 2}" width="${it.w}" height="${it.d}" rx="30" fill="${esc(fill)}" stroke="rgba(0,0,0,.35)" stroke-width="18" transform="rotate(${it.rot} ${it.x} ${it.y})"><title>${esc(it.name)}</title></rect>`)
    }
    // one name a space, with its size: a room in pieces is named once, on its biggest piece
    const named = new Map()
    for (const r of R) { const k = r.joins != null && R.some((x) => x !== r && x.joins === r.joins && x.name === r.name && x.floor === r.floor) ? `j${r.floor || 0}.${r.joins}` : r.id; const b = named.get(k); if (!b || r.w * r.d > b.w * b.d) named.set(k, r) }
    for (const r of named.values()) {
      const fs = Math.max(190, Math.min(300, r.w / 9)) * (floors ? 1.2 : 1)
      out.push(`<text x="${r.x + r.w / 2}" y="${r.y + r.d / 2}" text-anchor="middle" font-family="Lato, Arial, sans-serif" font-weight="900" font-size="${fs}" fill="#284180" paint-order="stroke" stroke="#fff" stroke-width="60" pointer-events="none">${esc(r.name)}<tspan x="${r.x + r.w / 2}" dy="${fs * 1.15}" font-weight="700" font-size="${fs * 0.8}" fill="#646363">${ftin(r.w)} × ${ftin(r.d)}</tspan></text>`)
    }
    const svg = $('plan'); svg.setAttribute('viewBox', `${-pad} ${-pad - 900} ${x1 + pad * 2} ${y1 + pad * 2 + 1800}`); svg.innerHTML = out.join('')
    svg.querySelectorAll('.room').forEach((g) => g.addEventListener('click', () => focus(g.dataset.id === S.focus ? null : g.dataset.id)))
  }

  // ---------------------------------------------------------------- the trail of changes
  // each change keeps the home as it was before it (keep() pushed it just before), so any one can be taken back
  function addTrail(text, before = S.undo[S.undo.length - 1] || null) { if (!text) return; S.trail.push({ text, undone: false, before }); drawTrail() }
  function undoTrail() { const t = [...S.trail].reverse().find((x) => !x.undone); if (t) t.undone = true; drawTrail() }
  // back to before a change: it and every change after it taken back (a change further back asks first, on its row)
  async function goBack(i) {
    const t = S.trail[i]; if (!t || t.undone || !t.before || S.busy) return
    const b = t.before
    S.trail.forEach((x, k) => { if (k >= i) x.undone = true })
    while (S.undo.length && S.undo[S.undo.length - 1] !== b) S.undo.pop(); S.undo.pop()
    S.uses = { ...b.uses }; S.flip = !!b.flip; S.layouts = { ...b.layouts }; S.looksState = JSON.parse(JSON.stringify(b.looks)); S.answers = JSON.parse(JSON.stringify(b.answers)); pref('answers', JSON.stringify(S.answers))
    S.pending = null; document.querySelectorAll('.card[data-mode="ask"]').forEach((c) => settle(c, 'Not made'))
    $('flip').setAttribute('aria-pressed', S.flip); subline(); drawTrail(); remember()
    if (b.design) relaid(b.design, b.layouts, b.options, b.answers, b.own)
    status('Putting it back'); const seq = ++S.seq
    try { const r = await api('/api/home/design', req()); if (seq !== S.seq) return; relaid(r.design, r.layouts, r.options, r.answers, r.picked); drawChips(); if (r.scenes) loadScene(r.scenes, 'change'); else status(null) } catch (e) { status(null); toast(e.message) }
    document.querySelectorAll('.card [data-act="undo"]').forEach((x) => x.remove())
  }
  function drawTrail() {
    const live = S.trail.map((t, i) => (t.undone ? -1 : i)).filter((i) => i >= 0), last = live[live.length - 1]
    const from = Math.max(0, S.trail.length - 12)
    $('trail-list').innerHTML = S.trail.slice(from).map((t, k) => { const i = from + k, after = live.filter((x) => x > i).length
      return `<li class="${t.undone ? 'undone' : ''}"><span>${esc(t.text)}</span>${!t.undone && t.before ? `<button type="button" class="linkish" data-back="${i}" data-after="${after}">${i === last ? 'Undo' : 'Back to before this'}</button>` : ''}</li>` }).join('')
    $('trail-list').querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.back), after = Number(b.dataset.after)
      if (!after || b.dataset.sure) return goBack(i)
      b.dataset.sure = '1'; b.textContent = `This also takes back ${after === 1 ? 'the change after it' : `the ${after} changes after it`}. Go back?` }))
    $('trail-none').hidden = !!S.trail.length
    $('trail').scrollTop = $('trail').scrollHeight
  }

  // ---------------------------------------------------------------- talking with your home
  function say(who, text) { const d = document.createElement('div'); d.className = `msg ${who}`; d.textContent = String(text).replace(/\*\*([^*]+)\*\*/g, '$1'); $('log').appendChild(d); $('log').scrollTop = $('log').scrollHeight
    if (who !== 'me' && S.tab && S.tab !== 'talk' && !$('tab-talk').querySelector('.dot')) $('tab-talk').insertAdjacentHTML('beforeend', '<i class="dot" aria-label="new"></i>')   // a reply waiting in Ask
    return d }
  // photos the conversation offers, under its reply: tap one to have it
  function offerPhotos(offer) {
    const cur = inHome().find((p) => p.kind === offer.kind)?.photo
    const d = document.createElement('div'); d.className = 'msg us strip'
    d.innerHTML = `<div class="photos row">${photoGrid(offer.pieces.slice(0, 10), null, cur)}</div><button type="button" class="linkish">See all ${offer.pieces.length}</button>`
    d.querySelectorAll('.photo').forEach((b) => b.addEventListener('click', () => choosePiece(offer.kind, b.dataset.id)))
    d.querySelector('.linkish').addEventListener('click', () => openPicker(offer.kind))
    $('log').appendChild(d); $('log').scrollTop = $('log').scrollHeight
  }
  const WHY = { whole: 'This designs your whole home again.', several: 'Several changes at once.', unsure: 'I want to be sure this is what you meant.', removes: 'This takes something out of your home.', range: 'This moves your woodwork range by more than ₹1L.' }
  const Lk = (n) => `₹${(n / 1e5).toFixed(1).replace(/\.0$/, '')}L`
  function drawCard(card, proposal) {
    if (!card || card.mode === 'dropped') return null
    const d = document.createElement('div'); d.className = 'msg us card'; d.dataset.mode = card.mode
    const lines = card.lines.slice(0, 6), more = card.lines.length - lines.length
    d.innerHTML = `<div class="card-h">${esc(card.title)}</div>`
      + (lines.length ? `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join('')}${more > 0 ? `<li class="muted">and ${more} more ${more === 1 ? 'change' : 'changes'}</li>` : ''}</ul>` : '')
      + (card.range ? `<div class="card-range">Woodwork ${Lk(card.range.after[0])} to ${Lk(card.range.after[1])}<small>was ${Lk(card.range.before[0])} to ${Lk(card.range.before[1])}</small></div>` : '')
      + (card.notes && card.notes.length ? `<p class="card-note">${esc(card.notes.join(' '))}</p>` : '')
      + (card.mode === 'ask' ? `${card.why ? `<p class="card-why">${esc(WHY[card.why] || '')}</p>` : ''}<div class="card-act"><button type="button" class="cta small" data-act="make">Make this change</button><button type="button" class="ghost" data-act="not">Not this</button></div>`
        : card.mode === 'did' ? '<div class="card-act"><button type="button" class="ghost" data-act="undo">Undo</button></div>' : '')
    $('log').appendChild(d); $('log').scrollTop = $('log').scrollHeight
    d.querySelector('[data-act="make"]')?.addEventListener('click', () => makeProposal(proposal, d))
    d.querySelector('[data-act="not"]')?.addEventListener('click', () => { S.pending = null; settle(d, 'Left as it is'); S.talk.push({ role: 'user', text: `(I left it as it is: ${proposal.label})` }) })
    d.querySelector('[data-act="undo"]')?.addEventListener('click', () => { const i = S.trail.map((t, k) => (t.undone ? -1 : k)).filter((k) => k >= 0).pop(); if (i != null) goBack(i) })
    return d
  }
  // a card done with: its buttons gone, a word on what became of it
  function settle(d, word) { d.querySelector('.card-act')?.remove(); d.querySelector('.card-why')?.remove(); d.dataset.mode = 'settled'; const w = document.createElement('p'); w.className = 'card-done'; w.textContent = word; d.appendChild(w) }
  // a change made from its card: the home it makes, designed (SpaceCraft checked it already: quick), shown, in the list
  async function makeProposal(p, d) {
    if (!p || S.busy) return
    S.pending = null; settle(d, 'Made')
    const before = snapshot(); S.undo.push(before); if (S.undo.length > 30) S.undo.shift()
    S.uses = { ...p.state.uses }; S.flip = !!p.state.flip; S.layouts = { ...p.state.layouts }; S.looksState = JSON.parse(JSON.stringify(p.state.looks)); S.answers = JSON.parse(JSON.stringify(p.state.answers)); pref('answers', JSON.stringify(S.answers))
    $('flip').setAttribute('aria-pressed', S.flip); subline()
    S.talk.push({ role: 'user', text: `(I made the change: ${p.label})` })
    if (p.room) S.afterLoad = () => showRoom({ room: p.room, how: 'above' })
    await redesign(p.label, 'Making the change', null, true)
    const k = d.querySelector('.card-done'); if (k) { k.innerHTML = 'Made. <button type="button" class="linkish" data-act="undo">Undo</button>'; k.querySelector('button').addEventListener('click', () => { const i = S.trail.map((t, j) => (t.undone ? -1 : j)).filter((j) => j >= 0).pop(); if (i != null) goBack(i) }) }
  }
  // a question with choices: tap one to answer
  function offerChoices(ch) {
    const d = document.createElement('div'); d.className = 'msg us choices'
    d.innerHTML = ch.options.map((o) => `<button type="button">${esc(o)}</button>`).join('')
    d.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { d.remove(); ask(b.textContent) }))
    $('log').appendChild(d); $('log').scrollTop = $('log').scrollHeight
  }
  function showRoom(sh) {
    if (!sh || !S.house || !S.house.ready) return
    if (sh.how === 'walk' && sh.room) { S.focus = sh.room; setView('walk') } else { S.focus = sh.room || null; setView('doll') }
    markRooms(); drawLooks(); drawPlanned()
  }
  async function ask(text) {
    text = String(text || '').trim(); if (!text || S.busy || !S.design) return
    S.busy = true; $('send').disabled = true
    say('me', text); $('q').value = ''
    const wait = say('us busy', ''); wait.innerHTML = `${POD('xs')}<span class="nest-think">${NEST} is thinking<i>.</i><i>.</i><i>.</i></span>`
    const before = snapshot(), top = S.undo[S.undo.length - 1]
    try {
      const r = await api('/api/home/talk', { ...req(), message: text, history: S.talk.slice(-12), back: top ? { uses: top.uses, flip: top.flip, layouts: top.layouts, looks: top.looks, answers: top.answers } : null, pending: S.pending })
      wait.remove()
      // made now (a small change, a yes said in words, an undo): the home after it; waiting on its card: the home as it was
      const made = r.card && r.card.mode === 'did'
      if (made || (r.card && r.card.mode === 'dropped') || r.proposal) { S.pending = null; document.querySelectorAll('.card[data-mode="ask"]').forEach((c) => settle(c, r.card.mode === 'dropped' ? 'Left as it is' : r.confirmed ? 'Made' : 'Not made')) }
      if (r.undone) { const i = S.trail.map((t, k) => (t.undone ? -1 : k)).filter((k) => k >= 0).pop(); S.undo.pop(); if (i != null) S.trail[i].undone = true; drawTrail() }
      else if (made) { S.undo.push(before); if (S.undo.length > 30) S.undo.shift() }
      if (made || !r.proposal) { S.uses = r.uses || {}; S.flip = !!r.flip; if (r.looks) S.looksState = r.looks; if (r.answers) { S.answers = r.answers; pref('answers', JSON.stringify(S.answers)) } }
      $('flip').setAttribute('aria-pressed', S.flip); subline()
      if (r.design) relaid(r.design, r.layouts, r.options, r.answers, r.picked); else { if (r.options) S.options = r.options; drawPlan(); drawLooks(); drawTold() }
      if (made && !r.undone) for (const c of r.changes || []) addTrail(c, before)
      remember()
      say('us', r.reply)
      if (r.proposal) S.pending = r.proposal
      drawCard(r.card, r.proposal)
      if (r.choices) offerChoices(r.choices)
      if (r.offer) offerPhotos(r.offer)
      S.talk.push({ role: 'user', text }, { role: 'assistant', text: r.reply })
      drawChips()
      if (r.show) S.afterLoad = () => showRoom(r.show)
      const k = r.scenes && r.scenes.map((x) => x.key).join('+')
      // a look asked for in words swaps the finishes on the scene already here, as a look tapped does (PD, 23 Nov 2026, Avalon Park
      // G2: "I changed it to modern Indian sage and cane, but that colour actually did not change on the front")
      if (k && k !== S.scene) loadScene(r.scenes, r.design ? 'change' : 'paint'); else { lookNow(); const f = S.afterLoad; S.afterLoad = null; f?.() }
    } catch (e) { wait.remove(); say('us', e.message) } finally { S.busy = false; $('send').disabled = false; $('q').focus({ preventScroll: true }) }
  }
  // what to ask: drawn from this home's rooms, the layouts each can take, and what is in it
  function drawChips() {
    const rooms = S.design.rooms, opt = S.options, c = []
    const kitchen = rooms.find((r) => r.type === 'kitchen'), ko = kitchen && opt[kitchen.id]
    if (ko && ko.list.length > 1) { const other = ko.list.slice(1).find((n) => /U-shaped|L-shaped|Parallel/.test(n) && !n.includes('another way'))
      c.push(other ? `Try ${/^L-/.test(other) ? 'an' : 'a'} ${/^[LU]-/.test(other) ? other : other.toLowerCase()}` : 'What could my kitchen look like?') }
    c.push(rooms.some((r) => r.type === 'foyer') && !S.answers.liked?.foyer ? 'Show me foyer units' : rooms.some((r) => /living/.test(r.type)) && !S.answers.liked?.tvwall ? 'Show me other TV walls' : 'Show me other sofas')
    const beds = rooms.filter((r) => r.type === 'bedroom').sort((a, b) => b.w * b.d - a.w * a.d)
    if (beds[0]) c.push(`Walk me into ${beds[0].name.toLowerCase()}`)
    if (!S.answers.budgetRange && !(S.answers.budget && S.answers.budget !== 'open')) c.push('Design it to my budget')
    if (beds.length > 2) c.push(`Use ${beds[beds.length - 1].name.toLowerCase()} as a study`)
    if ((S.answers.level || 'complete') !== 'luxe') c.push('Finish every room, the works')
    if (S.trail.some((t) => !t.undone)) c.push('Undo the last change')
    $('chips').innerHTML = c.slice(0, 5).map((t) => `<button type="button">${esc(t)}</button>`).join('')
    $('chips').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => ask(b.textContent)))
  }

  // ---------------------------------------------------------------- signing in: a mobile number, then a one-time code
  // (a prototype: the code is always 1234 and no SMS goes out). Asked before a society or a home opens, and by any call
  // the server refuses for want of it. The server keeps nothing but a signed cookie for this browser session
  function setMe(phone) {
    S.me = phone || null
    if (!S.me) { S.real = null; clearTimeout(S.realT) } else if (S.soc && S.layout && !S.real) realLoad()
    $('signin').hidden = !!S.me; $('me-menu').hidden = !S.me; $('me-phone').textContent = S.me || ''
  }
  const LG = { waiting: null, phone: null, timer: null }
  function signIn(slug) {
    if (LG.waiting) return LG.waiting.p
    const d = slug && S.dir.find((x) => x.slug === slug)
    $('login-h').textContent = d ? `Sign in to open ${d.name}` : 'Sign in to open your home'
    $('login-eyebrow').textContent = d ? [d.township, d.area || d.locality].filter(Boolean).join(' · ') : 'Your home, designed'
    $('login-pic').innerHTML = d && d.photo ? photoOf(d, false) + (d.open && d.picture ? insideOf(d) : '') : d && d.open && d.picture ? `<img src="/api/societies/${esc(d.slug)}/picture" alt="">` : d ? art(d) : (S.dir.find((x) => x.open && x.picture) ? `<img src="/api/societies/${esc(S.dir.find((x) => x.open && x.picture).slug)}/picture" alt="">` : '')
    loginStep('phone')
    $('login').hidden = false; document.body.classList.add('sheet-open')
    setTimeout(() => $('phone').focus(), 60)
    let done; const p = new Promise((res) => { done = res })
    LG.waiting = { p, done }
    return p
  }
  function endSignIn(ok) {
    $('login').hidden = true; if ($('about').hidden && $('picker').hidden) document.body.classList.remove('sheet-open')
    clearInterval(LG.timer); const w = LG.waiting; LG.waiting = null; w?.done(ok)
  }
  function loginStep(step) {
    $('login-phone').hidden = step !== 'phone'; $('login-otp').hidden = step !== 'otp'
    $('phone-why').textContent = ''; $('otp-why').textContent = ''
    if (step === 'phone') { $('login-sub').textContent = 'Your mobile number keeps your home and your answers yours.'; $('phone-go').disabled = false }
    else { otpBoxes().forEach((b) => { b.value = '' }); $('otp-go').disabled = false; $('login-sub').textContent = 'We\'ve sent a 4-digit code by SMS.'; setTimeout(() => otpBoxes()[0].focus(), 60) }
  }
  const digits = (v) => String(v || '').replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '')
  $('phone').addEventListener('input', () => { const d = digits($('phone').value).slice(0, 10); $('phone').value = d.length > 5 ? `${d.slice(0, 5)} ${d.slice(5)}` : d; $('phone-why').textContent = '' })
  $('login-phone').addEventListener('submit', async (e) => {
    e.preventDefault()
    const d = digits($('phone').value)
    if (!/^[6-9]\d{9}$/.test(d)) { $('phone-why').textContent = 'Enter your 10-digit mobile number.'; $('phone').focus(); return }
    $('phone-go').disabled = true
    try { const r = await api('/api/auth/otp', { phone: d }, false); LG.phone = d; $('otp-to').textContent = r.to; loginStep('otp'); resendIn(r.resendIn || 30) }
    catch (err) { $('phone-why').textContent = err.message; $('phone-go').disabled = false }
  })
  function resendIn(sec) {
    clearInterval(LG.timer); const b = $('otp-resend'); let n = sec
    const tick = () => { b.disabled = n > 0; b.textContent = n > 0 ? `Resend code in ${n}s` : 'Resend code'; n-- ; if (n < -1) clearInterval(LG.timer) }
    tick(); LG.timer = setInterval(tick, 1000)
  }
  $('otp-resend').addEventListener('click', async () => { try { const r = await api('/api/auth/otp', { phone: LG.phone }, false); toast(`We've sent a new code to ${r.to}.`); resendIn(r.resendIn || 30) } catch (err) { $('otp-why').textContent = err.message } })
  $('otp-change').addEventListener('click', () => { clearInterval(LG.timer); loginStep('phone'); $('phone').focus() })
  const otpBoxes = () => [...$('otp').querySelectorAll('input')]
  // the code's boxes: a digit moves on, backspace moves back, a pasted or autofilled code fills them all and goes
  otpBoxes().forEach((box, i, all) => {
    box.addEventListener('input', () => {
      const v = box.value.replace(/\D/g, '')
      if (v.length > 1) { [...v.slice(0, all.length)].forEach((c, k) => { all[k].value = c }); all[Math.min(v.length, all.length) - 1].focus() } else { box.value = v; if (v && all[i + 1]) all[i + 1].focus() }
      $('otp-why').textContent = ''
      if (all.every((b) => b.value)) $('login-otp').requestSubmit()
    })
    box.addEventListener('keydown', (e) => { if (e.key === 'Backspace' && !box.value && all[i - 1]) { all[i - 1].focus(); all[i - 1].value = '' } if (e.key === 'ArrowLeft' && all[i - 1]) all[i - 1].focus(); if (e.key === 'ArrowRight' && all[i + 1]) all[i + 1].focus() })
    box.addEventListener('paste', (e) => { const v = (e.clipboardData?.getData('text') || '').replace(/\D/g, ''); if (v) { e.preventDefault(); box.value = v; box.dispatchEvent(new Event('input')) } })
  })
  $('login-otp').addEventListener('submit', async (e) => {
    e.preventDefault()
    const otp = otpBoxes().map((b) => b.value).join('')
    if (otp.length < otpBoxes().length) { $('otp-why').textContent = 'Enter the 4-digit code.'; otpBoxes().find((b) => !b.value)?.focus(); return }
    $('otp-go').disabled = true
    try { const r = await api('/api/auth/verify', { phone: LG.phone, otp }, false); setMe(r.phone); toast(`Signed in as ${r.phone}`); endSignIn(true) }
    catch (err) { $('otp-why').textContent = err.message; $('otp-go').disabled = false; otpBoxes().forEach((b) => { b.value = '' }); otpBoxes()[0].focus(); $('otp').classList.remove('shake'); void $('otp').offsetWidth; $('otp').classList.add('shake') }
  })
  $('login-x').addEventListener('click', () => endSignIn(false))
  $('login').addEventListener('keydown', (e) => { if (e.key === 'Escape') endSignIn(false) })
  $('signin').addEventListener('click', () => signIn())
  $('me-b').addEventListener('click', () => { const m = $('me-drop'); m.hidden = !m.hidden; $('me-b').setAttribute('aria-expanded', !m.hidden) })
  document.addEventListener('pointerdown', (e) => { if (!$('me-menu').contains(e.target)) { $('me-drop').hidden = true; $('me-b').setAttribute('aria-expanded', 'false') } })
  $('signout').addEventListener('click', async () => { $('me-drop').hidden = true; try { await api('/api/auth/logout', {}, false) } catch {} setMe(null); toast('Signed out.'); go('/') })

  // ---------------------------------------------------------------- wiring
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)))
  document.querySelectorAll('.stage .seg button[data-view]').forEach((b) => b.addEventListener('click', () => {
    S.picked = true
    if (b.dataset.view !== 'plan' && !(S.house && S.house.ready)) return toast(S.loading ? 'Your home is still being drawn in 3D. It shows here in a moment.' : 'The 3D view is not ready on this device. Here is the plan.')
    setView(b.dataset.view) }))
  $('home-back').addEventListener('click', () => go(`/${S.soc.slug}`))
  $('flip').addEventListener('click', () => {
    if (S.busy || !S.design) return
    S.flip = !S.flip; S.layouts = {}; $('flip').setAttribute('aria-pressed', S.flip); subline()
    redesign(S.flip ? 'Flipped, as the mirror flats' : 'The plan as drawn', 'Designing the mirror flat')
  })
  $('ask').addEventListener('submit', (e) => { e.preventDefault(); ask($('q').value) })
  const thanks = () => { const on = S.me ? ` on ${S.me}` : ''; $('ctanote').textContent = `Thank you. A designer will call you${on} to plan your home together.`; $('ctanote').hidden = false; toast(`Thank you. A designer will call you${on} to plan your home together.`) }
  document.addEventListener('click', (e) => { if (e.target.closest('[data-cta]') || e.target.id === 'nav-cta') thanks() })
  document.addEventListener('visibilitychange', () => { const on = !document.hidden; S.hero?.setActive(on && !$('start').hidden); S.house?.setActive(on && !$('home').hidden && S.view !== 'plan') })
  // the page's addresses: / , /<society>, /<society>/<layout>[/flip][?d=<the design>]. Links in the page move without
  // a reload; the browser's back and forward walk them. An old #/ address is moved to its path
  function go(p, replace) { if (p !== location.pathname + location.search + location.hash) history[replace ? 'replaceState' : 'pushState'](null, '', p); route() }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="/"]'); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return
    e.preventDefault()
    const href = a.getAttribute('href')
    if (href.startsWith('/#')) { if (location.pathname !== '/') go('/'); setTimeout(() => $(href.slice(2))?.scrollIntoView({ behavior: 'smooth' }), 30); return }
    go(href)
  })
  async function route() {
    const old = location.hash.match(/^#\/(?:s\/([a-z0-9-]+)|h\/([a-z0-9-]+)\/([a-z0-9-]+)(\/flip)?)$/)
    if (old) history.replaceState(null, '', old[1] ? `/${old[1]}` : `/${old[2]}/${old[3]}${old[4] || ''}`)
    const p = location.pathname.replace(/\/+$/, '') || '/'
    closePicker(); if (!$('about').hidden) closeAbout()
    // a society, a home or a shared link opens only for a signed-in visitor: the finder stays behind the sign-in
    if (p !== '/' && /^\/[a-z0-9-]+(\/[a-z0-9-]+(\/flip)?)?$/.test(p) && !S.me) {
      show('start'); drawResume(); drawFind(); document.title = 'Your home, designed | HomeLane'
      if (!(await signIn(p.split('/')[1]))) { history.replaceState(null, '', '/'); return }
    }
    try {
      let m
      if ((m = p.match(/^\/([a-z0-9-]+)\/([a-z0-9-]+)(\/flip)?$/))) {
        const d = new URLSearchParams(location.search).get('d')
        if (S.layout && S.soc?.slug === m[1] && S.layout.id === m[2] && !$('home').hidden && !!m[3] === S.flip) return   // the address only took in the design
        return await openHome(m[1], m[2], !!m[3], d ? unb64(d) : null)
      }
      if ((m = p.match(/^\/([a-z0-9-]+)$/))) return await openSociety(m[1])
      show('start'); drawResume(); drawFind(); document.title = 'Your home, designed | HomeLane'
      if (location.hash === '#how' || location.hash === '#find') $(location.hash.slice(1)).scrollIntoView({ behavior: 'smooth' })
    } catch (e) { show('start'); drawResume(); drawFind(); toast(e.status === 404 ? 'We don\'t have that home yet. Find your society below.' : e.message) }
  }
  window.addEventListener('popstate', route)
  // Share: this design as a link (the phone's share sheet, else copied)
  $('share').addEventListener('click', async () => {
    const url = location.origin + homePath(), title = `${S.layout.name} at ${S.soc.name}`
    try { if (navigator.share) { await navigator.share({ title, text: `My home at ${S.soc.name}, designed by HomeLane`, url }); return } } catch { return }
    try { await navigator.clipboard.writeText(url); toast('Link copied. Anyone you send it to sees this design.') } catch { prompt('Copy this link', url) }
  })
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) window.SC4X_DEBUG = { S }   // this Mac only: the page's state, to look into
  Promise.all([api('/api/societies'), api('/api/directory'), fetch('/api/auth/me').then((r) => r.json()).catch(() => ({}))]).then(([j, d, me]) => {
    setMe(me.signedIn ? me.phone : null)
    S.societies = j.societies; S.looks = j.looks; S.questions = j.questions; S.dir = d.societies
    if (!S.dir.some((s) => s.city === S.city)) S.city = 'Bengaluru'
    drawOpen(); route(); heroHome()
  }).catch((e) => { $('socs').textContent = e.message })
})()
