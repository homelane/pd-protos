(() => {
  const { esc, api } = SC
  const $ = (s) => document.querySelector(s)
  let all = [], shown = 0, timer = null, updating = false, lastUpdateAt = 0
  const EVERY = 10 // the copilot catches up every 10 lines (and when paused)
  SC.ready().catch(() => {})
  api('/api/copilot/lines').then((l) => { all = l; $('#progress').textContent = `${all.length} lines` })

  const team = (who) => /sales champ|designer|\(/i.test(who) && !/customer/i.test(who)
  function step() {
    if (shown >= all.length) return stop(true)
    const l = all[shown++]
    const el = document.createElement('div')
    el.className = `line ${team(l.who) ? 'team' : ''}`
    el.innerHTML = `${l.who ? `<b>${esc(l.who)}</b>` : ''}${esc(l.text)}`
    $('#lines').appendChild(el)
    $('#lines').scrollTop = $('#lines').scrollHeight
    $('#progress').textContent = `${shown} of ${all.length} lines`
    if (shown - lastUpdateAt >= EVERY) update()
  }
  function play() { if (timer) return stop(); $('#play').textContent = 'Pause'; timer = setInterval(step, Number($('#speed').value)) }
  function stop(done) { clearInterval(timer); timer = null; $('#play').textContent = done ? 'Done' : 'Play'; $('#wrap').disabled = shown < 20; if (shown > lastUpdateAt) update() }
  $('#play').addEventListener('click', play)
  $('#speed').addEventListener('change', () => { if (timer) { clearInterval(timer); timer = setInterval(step, Number($('#speed').value)) } })

  async function update() {
    if (updating) return
    updating = true
    lastUpdateAt = shown
    const head = $('#panel').querySelector('.state')
    if (head) head.innerHTML = '<span class="spin"></span>catching up'
    try {
      const r = await api('/api/copilot/update', { lines: all.slice(0, shown) })
      draw(r)
    } catch (e) { if (!$('#panel .err')) $('#panel').insertAdjacentHTML('beforeend', `<p class="muted err">${e.code === 'NO_KEY' ? 'Claude isn’t connected yet (see the note at the top).' : esc(e.message)}</p>`) }
    updating = false
  }
  function draw(r) {
    const b = r.brief
    const li = (xs) => (xs.length ? `<ul class="clean small">${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="small muted">Not yet.</p>')
    $('#panel').innerHTML = `<div class="row" style="justify-content:space-between"><h2 style="margin:0">Copilot</h2><span class="small muted state">as of line ${lastUpdateAt}</span></div>
      <p style="margin:8px 0 4px;font-weight:700">${esc(r.moment)}</p>
      <h3>Put on screen now</h3>${r.show_now.map((s) => `<div class="look">${SC.swatch(s.look.palette)}<div><b>${esc(s.look.name)}</b><div class="small muted">${esc(s.why)}</div></div></div>`).join('') || '<p class="small muted">Not yet.</p>'}
      <h3>Ask next</h3>${li(r.ask_next)}
      <h3>The brief so far</h3>
      <div class="small"><b>Household</b> ${esc(b.household) || '·'}<br><b>Budget</b> ${esc(b.budget) || '·'}<br><b>When</b> ${esc(b.timeline) || '·'}</div>
      <div class="grid g2" style="gap:8px;margin-top:6px"><div><b class="small">Must have</b>${li(b.must_haves)}</div><div><b class="small">Avoid</b>${li(b.avoid)}</div><div><b class="small">Likes</b>${li(b.likes)}</div><div><b class="small">Worries</b>${li(b.worries)}</div></div>
      <h3>Promises made</h3>${r.promises.length ? `<ul class="clean small">${r.promises.map((p) => `<li><b>${esc(p.who)}</b>: ${esc(p.what)}${p.by ? ` <span class="muted">(${esc(p.by)})</span>` : ''}</li>`).join('')}</ul>` : '<p class="small muted">None yet.</p>'}`
  }
  // SpaceCraft's design engine lays out the family's home from the brief the copilot kept, before anyone opens SpaceCraft
  async function draft(b) {
    const box = $('#draft')
    if (!b) return
    SC.busy(box, 'SpaceCraft is designing the family’s home from this brief…')
    try {
      const [{ brief, design: d }, looks] = await Promise.all([api('/api/copilot/design', { for_spacecraft: b }), api('/api/looks')])
      const pal = (looks.find((l) => l.name === d.kitchenLook) || {}).palette || null
      const mix = Object.entries(brief.persona_mix || {}).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', ')
      const budget = brief.budget.inr, over = budget ? d.payable - budget : null
      box.innerHTML = `<h2>SpaceCraft’s first draft, before the designer starts</h2>
        <p class="small muted">SpaceCraft’s design engine, given the copilot’s brief, on the family’s Type B3 plan, from today’s catalogue (release ${esc(d.catalogue)}). The designer opens this, not a blank plan.</p>
        <div class="grid g2"><div>${Plan.home(d.plan, { width: 520, palette: pal })}</div>
        <div><p style="font-size:22px;font-weight:800;margin:0">${SC.inr(d.payable)} <span class="small muted" style="font-weight:400">with GST, ${d.plan.units.length} units</span></p>
          ${budget ? `<p class="small">Their budget: ${SC.inr(budget)} (“${esc(brief.budget.said)}”) · <b>${over <= 0 ? `${SC.inr(-over)} under` : `${SC.inr(over)} over`}</b></p>` : ''}
          ${d.kitchenLook ? `<p class="small">${SC.swatch(pal)} Kitchen in <b>${esc(d.kitchenLook)}</b></p>` : ''}
          <p class="small">${esc(d.persona || '')}${mix ? ` <span class="muted">(how they decide: ${esc(mix)})</span>` : ''}</p>
          <h3>From the brief</h3><p class="small">${brief.needs.must_haves.map((x) => `<span class="pill">${esc(x)}</span>`).join(' ') || '<span class="muted">No must-haves said.</span>'}</p>
          <ul class="clean small">${d.rooms.filter((x) => x.room !== 'Other').slice(0, 7).map((x) => `<li><b>${esc(x.room)}</b> ${x.units} units <span class="muted num">${SC.inr(x.inr)}</span></li>`).join('')}</ul></div></div>`
    } catch (e) { SC.fail(box, e) }
  }
  $('#wrap').addEventListener('click', async () => {
    const box = $('#after')
    box.hidden = false
    SC.busy(box, 'Writing the follow-up…')
    try {
      const r = await api('/api/copilot/wrap', { lines: all.slice(0, shown) })
      box.innerHTML = `<div class="grid g2"><div><h2>Tonight’s WhatsApp to the family</h2><div class="msg them" style="max-width:100%">${esc(r.followup_whatsapp)}</div></div>
        <div><h2>For the designer</h2><p class="small">${esc(r.designer_handover)}</p><h3>Next meeting</h3><ul class="clean small">${r.next_meeting_agenda.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <h3>On the home’s record</h3><ul class="clean small">${r.records.map((x) => `<li><span class="pill">${esc(x.kind.replace('_', ' '))}</span> ${esc(x.text)}</li>`).join('')}</ul></div></div>
        <div id="draft" style="margin-top:16px"></div>`
      draft(r.for_spacecraft)
    } catch (e) { SC.fail(box, e) }
  })
})()
