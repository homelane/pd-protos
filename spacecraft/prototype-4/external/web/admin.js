/* The societies admin (this Mac only): every society and its layouts, each layout's builder sheet beside the plan traced
 * from it, its checks, and what to do next: Claude's first cut, correcting it in v5's plan lab (/lab), making it public.
 */
(() => {
  const $ = (id) => document.getElementById(id)
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const api = async (p, body) => { const r = await fetch(p, body !== undefined ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status); return j }
  const FILL = { bedroom: '#efe4d3', kitchen: '#e7e3dc', bathroom: '#dfe6e8', livingDining: '#f1ece4', living: '#f1ece4', dining: '#f1ece4', foyer: '#efe9e1', balcony: '#e5ead9', passage: '#f4f0ea', utility: '#e7e3dc', study: '#e9e4ef', store: '#eceae6' }
  const STATUS = { untraced: 'Not traced', draft: 'Draft: check it in the lab', checked: 'Public', hidden: 'Hidden' }
  const say = (t) => { $('msg').textContent = t || '' }
  const mini = (rooms) => { if (!rooms) return '<svg></svg>'; const x1 = Math.max(...rooms.map((r) => r.x + r.w)), y1 = Math.max(...rooms.map((r) => r.y + r.d)), p = 300
    return `<svg viewBox="${-p} ${-p} ${x1 + 2 * p} ${y1 + 2 * p}" preserveAspectRatio="xMidYMid meet">${rooms.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.d}" fill="${FILL[r.type] || '#eee'}" stroke="#4b5058" stroke-width="70"/>`).join('')}</svg>` }

  function card(s, l) {
    const c = l.check, area = c && c.byCarpet != null ? `<i class="${Math.abs(c.byCarpet) > 9 ? 'warn' : ''}" title="Rooms on wall centre lines, against the sheet's carpet area: a few per cent over is normal">${c.roomsSqft} sq ft (${c.byCarpet > 0 ? '+' : ''}${c.byCarpet}% on carpet)</i>` : ''
    return `<div class="lay" data-s="${esc(s.slug)}" data-l="${esc(l.id)}">
      <div class="pics">${l.sheet ? `<img src="/api/admin/societies/${esc(s.slug)}/layouts/${esc(l.id)}/sheet" alt="The builder's sheet" loading="lazy">` : '<svg></svg>'}${mini(l.plan)}</div>
      <div><b>${esc(l.name || 'Unnamed layout')}</b>${l.type ? ` · Type ${esc(l.type)}` : ''} <span class="st ${esc(l.status)}">${esc(STATUS[l.status] || l.status)}</span></div>
      <div class="meta">${l.carpetSqft ? `${l.carpetSqft} sq ft carpet · ` : ''}${esc(l.where || 'which flats: not read yet')}${l.tracedBy ? ` · traced by ${esc(l.tracedBy === 'claude' ? 'Claude' : 'hand')} ${esc(new Date(l.tracedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }))}` : ''}${l.checkedBy ? ` · <b>checked by ${esc(l.checkedBy)}</b>` : ''}</div>
      ${c ? `<div class="nums">${area}<i>${c.bedrooms} bed</i><i>${c.bathrooms} bath</i><i>${c.kitchens} kitchen</i><i>${c.doors} doors</i><i class="${c.windows ? '' : 'warn'}">${c.windows} windows</i>${c.noWayIn && c.noWayIn.length ? `<i class="warn" title="No door, opening or open edge reaches these rooms: the walk through can't get there. Add the missing door in the lab">No way in: ${esc(c.noWayIn.join(', '))}</i>` : ''}${c.noStairs && c.noStairs.length ? `<i class="warn" title="No stair hall here takes one of SpaceCraft's staircases (straight, L or U) clear of the doors, with its opening inside the hall above: the 3D shows the floors with no stairs between them. Check the stair halls in the lab">No staircase: ${esc(c.noStairs.join(', '))}</i>` : ''}</div>` : ''}
      ${l.notes && l.status !== 'checked' ? `<span class="note">Claude: ${esc(l.notes)}</span>` : ''}
      <div class="acts">
        ${l.status !== 'checked' ? `<button data-a="firstcut">${l.plan ? 'Claude: trace again' : 'Claude: first cut'}</button>` : ''}
        ${l.plan || l.status === 'draft' ? `<a href="/lab#${esc(l.lab)}" target="_blank" rel="noopener" class="${l.status === 'draft' ? 'go' : ''}">Correct in the plan lab</a>` : ''}
        ${l.status === 'draft' && l.plan ? '<button data-a="checked">Make public</button>' : ''}
        ${l.status === 'checked' ? `<a href="/#/h/${esc(s.slug)}/${esc(l.id)}" target="_blank" rel="noopener">Open as a visitor</a><button data-a="draft">Back to draft</button>` : ''}
        ${l.status !== 'hidden' && l.status !== 'checked' ? '<button data-a="hidden">Hide</button>' : ''}${l.status === 'hidden' ? '<button data-a="draft">Show</button>' : ''}
      </div></div>`
  }
  async function draw() {
    const { societies } = await api('/api/admin/societies')
    $('list').innerHTML = societies.map((s) => {
      const pub = s.layouts.filter((l) => l.status === 'checked').length
      return `<section class="soc"><h2>${esc(s.name)}</h2><div class="sub">${esc([s.township, s.locality, s.city].filter(Boolean).join(', '))} · ${s.layouts.length} layouts, ${pub} public${s.source?.page ? ` · <a href="${esc(s.source.page)}" target="_blank" rel="noopener">builder's page</a>` : ''}</div>
        <div class="grid">${s.layouts.map((l) => card(s, l)).join('')}</div>
        <div class="acts" style="margin-top:12px">${s.layouts.some((l) => l.status === 'untraced') ? `<button data-all="${esc(s.slug)}">Claude: first cut of every untraced layout</button>` : ''}
          <label class="ghost" style="cursor:pointer">Upload a sheet<input type="file" accept="image/jpeg,image/png" data-up="${esc(s.slug)}" hidden></label></div></section>`
    }).join('') || '<p class="muted">No societies yet.</p>'
  }
  async function act(slug, id, a, el) {
    el?.classList.add('busy')
    try {
      if (a === 'firstcut') { say('Claude is reading the sheet (about a minute)…'); const r = await api(`/api/admin/societies/${slug}/layouts/${id}/firstcut`, {}); say(`Traced: ${r.layout.rooms} rooms, ${r.layout.openings} doors and windows, ${r.scale.used} px a foot (${r.tokens.in + r.tokens.out} tokens).`) }
      else { await api(`/api/admin/societies/${slug}/layouts/${id}/status`, { status: a }); say('') }
    } catch (e) { say(e.message) } finally { await draw() }
  }
  $('list').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return
    if (b.dataset.all) {
      const { societies } = await api('/api/admin/societies'), s = societies.find((x) => x.slug === b.dataset.all)
      const todo = s.layouts.filter((l) => l.status === 'untraced')
      for (const [i, l] of todo.entries()) { say(`Claude: ${i + 1} of ${todo.length}, ${l.name || l.id}…`); try { await api(`/api/admin/societies/${s.slug}/layouts/${l.id}/firstcut`, {}) } catch (err) { say(`${l.id}: ${err.message}`) } await draw() }
      say(`Done: ${todo.length} first cuts. Check each in the plan lab.`); return
    }
    const card = b.closest('.lay'); if (card && b.dataset.a) act(card.dataset.s, card.dataset.l, b.dataset.a, card)
  })
  $('list').addEventListener('change', (e) => {
    const inp = e.target.closest('input[data-up]'); if (!inp || !inp.files[0]) return
    const f = inp.files[0], rd = new FileReader()
    rd.onload = async () => { try { say('Adding the sheet…'); await api(`/api/admin/societies/${inp.dataset.up}/layouts`, { image: rd.result, name: f.name.replace(/\.[a-z]+$/i, '') }); say('Added. Claude can make its first cut now.') } catch (err) { say(err.message) } draw() }
    rd.readAsDataURL(f)
  })
  $('import').addEventListener('click', async () => {
    try { say('Adding…'); const r = await api('/api/admin/import', { project: $('proj').value }); say(`Added ${r.society.name}: ${r.society.layouts.length} layouts to trace.`); await draw(); await loadCorpus() } catch (e) { say(e.message) }
  })
  $('addhand').addEventListener('click', async () => {
    try { await api('/api/admin/societies', { name: $('hname').value, locality: $('hloc').value }); $('hname').value = ''; $('hloc').value = ''; await draw() } catch (e) { say(e.message) }
  })
  async function loadCorpus() {
    const { projects } = await api('/api/admin/corpus')
    $('proj').innerHTML = projects.filter((p) => !p.added).map((p) => `<option value="${esc(p.project)}">${esc(p.name)} · ${esc(p.city)} · ${p.units} plans (${esc(p.bhk.join(', '))})</option>`).join('')
  }
  // the societies visitors asked us to open (a count, nobody's details), most first: what to trace next
  async function loadAsks() {
    const { asks } = await api('/api/admin/asks')
    $('asks').hidden = !asks.length
    $('asks').innerHTML = `<b>Asked for by visitors</b>${asks.slice(0, 12).map((a) => `<span class="muted">${esc(a.name)}${a.city ? ` · ${esc(a.city)}` : ''} · <b>${a.count}</b> ${a.count === 1 ? 'ask' : 'asks'}${a.plans ? ` · ${a.plans} sheets in the corpus` : ' · no sheets yet'}</span>`).join('')}`
  }
  draw().catch((e) => say(e.message)); loadCorpus().catch(() => {}); loadAsks().catch(() => {})
})()
