(() => {
  const { esc, api, inr } = SC
  const $ = (s) => document.querySelector(s)
  let S = null, looks = []
  SC.ready().catch(() => {})
  Promise.all([api('/api/society'), api('/api/looks')]).then(([s, l]) => {
    S = s; looks = l
    const so = S.society
    $('#lede').innerHTML = `<b>${esc(so.name)}</b>, ${esc(so.place)}: ${so.towers} towers, ${so.homes} homes, handover ${esc(so.handover)}. Every unit type designed at three budgets before sales walks in, so a buyer sees their own home finished on the first call.`
    $('#types').innerHTML = S.types.map((t, i) => `<button class="chip ${i === 0 ? 'on' : ''}" data-t="${esc(t.id)}">${esc(t.name)} · ${esc(t.bhk)}</button>`).join('')
    document.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { document.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); show(b.dataset.t) }))
    show(S.types[0].id)
  })
  const paletteFor = (name) => (looks.find((l) => l.name === name) || {}).palette || null
  function show(id) {
    const t = S.types.find((x) => x.id === id)
    $('#type').innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:10px"><div><h2 style="margin:0">${esc(t.name)}: ${esc(t.bhk)}, ${esc(t.area)}</h2><p class="muted small" style="margin:2px 0 0">Usually bought by: ${esc(t.who)}</p></div><div class="row"><button class="btn" id="pitch">Write the pitch</button></div></div>
      <div class="grid g3">${t.designs.map((d) => `<div class="card"><div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(d.label)}</h2><b class="num" style="font-size:20px">${inr(d.payable)}</b></div>
        <p class="small muted">${d.plan.units.length} units · ${d.kitchenLook ? `${SC.swatch(paletteFor(d.kitchenLook))} ${esc(d.kitchenLook)} kitchen` : ''}</p>
        ${Plan.home(d.plan, { width: 360, palette: paletteFor(d.kitchenLook) })}
        <ul class="clean small" style="margin-top:8px">${d.rooms.filter((r) => r.room !== 'Other').slice(0, 6).map((r) => `<li><b>${esc(r.room)}</b> ${r.units} units <span class="muted num">${inr(r.inr)}</span></li>`).join('')}</ul>
        <p class="small muted">Woodwork ${inr(d.modules)} · services ${inr(d.services)} · design fee ${inr(d.designFee)}</p></div>`).join('')}</div>
      <div class="card" id="pitch-out" style="margin-top:16px" hidden></div>`
    $('#pitch').addEventListener('click', async () => {
      const box = $('#pitch-out')
      box.hidden = false
      SC.busy(box, 'Writing the pitch…')
      try {
        const p = await api('/api/society/pitch', { typeId: id })
        box.innerHTML = `<h2>${esc(p.headline)}</h2><div class="grid g2"><div><h3>WhatsApp to a buyer</h3><div class="msg them" style="max-width:100%">${esc(p.whatsapp)}</div></div><div><h3>Each design in a line</h3><ul class="clean small">${p.per_tier.map((x) => `<li><b>${esc(x.tier)}</b>: ${esc(x.line)}</li>`).join('')}</ul></div></div>`
      } catch (e) { SC.fail(box, e) }
    })
  }
})()
