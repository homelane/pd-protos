(() => {
  const { esc, api } = SC
  const $ = (s) => document.querySelector(s)
  let mode = 'progress', images = [], rooms = []
  SC.ready().catch(() => {})
  api('/api/photos/rooms').then((r) => {
    rooms = r
    $('#room').innerHTML = r.map((x) => `<option>${esc(x.room)}</option>`).join('')
    $('#room').value = r.find((x) => /kitchen/i.test(x.room)) ? r.find((x) => /kitchen/i.test(x.room)).room : r[0].room
    showExpected()
  })
  const showExpected = () => { const r = rooms.find((x) => x.room === $('#room').value); $('#expected').textContent = r ? `${r.units} units in the design, e.g. ${r.sample.join('; ')}` : '' }
  $('#room').addEventListener('change', showExpected)
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; document.querySelectorAll('[data-mode]').forEach((x) => x.classList.toggle('on', x === b)) }))
  const thumbs = () => { $('#thumbs').innerHTML = images.map((f) => `<img src="${f}" alt="">`).join(''); $('#check').disabled = !images.length }
  $('#file').addEventListener('change', async (e) => { images = []; for (const f of [...e.target.files].slice(0, 4)) images.push(await SC.fileToDataUrl(f, 1280)); thumbs() })
  document.querySelectorAll('[data-sample]').forEach((b) => b.addEventListener('click', async () => {
    images = [await SC.imageToDataUrl(`/samples/${b.dataset.sample}`, 1280)]
    if (b.dataset.sample.startsWith('bedroom')) { const m = rooms.find((x) => /bed/i.test(x.room)); if (m) { $('#room').value = m.room; showExpected() } }
    thumbs()
  }))
  $('#check').addEventListener('click', async () => {
    const asked = { mode, room: $('#room').value, image: images[0] }
    SC.busy($('#result'), 'Claude is checking the photo…')
    try {
      const r = await api('/api/photos/check', { mode: asked.mode, room: asked.room, images })
      const v = { all_good: ['good', 'All good'], issues_found: ['bad', 'Issues found'], cannot_tell: ['warn', 'Can’t tell from this photo'] }[r.verdict]
      $('#result').innerHTML = `<h2>2. What Claude finds</h2>
        <p><span class="pill ${v[0]}">${v[1]}</span> <span class="pill">${esc(r.confidence)} confidence</span></p>
        ${r.progress_pct != null ? `<p style="margin:10px 0 4px"><b class="num" style="font-size:22px">${r.progress_pct}%</b> done</p><div style="height:10px;background:var(--soft);border-radius:6px;overflow:hidden"><div style="height:100%;width:${r.progress_pct}%;background:var(--accent)"></div></div>` : ''}
        <h3>What I see</h3><ul class="clean small">${r.what_i_see.map((x) => `<li>${esc(x.item)} <span class="muted">× ${x.count}</span>${x.condition !== 'good' ? ` <span class="pill ${x.condition === 'damaged' ? 'bad' : 'warn'}">${esc(x.condition)}</span>` : ''}</li>`).join('')}</ul>
        ${r.missing.length ? `<h3>Not in the photo</h3><ul class="clean small">${r.missing.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${r.damaged.length ? `<h3>Damaged</h3><ul class="clean small">${r.damaged.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${r.remaining.length ? `<h3>Still to do</h3><ul class="clean small">${r.remaining.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        <h3>Next step</h3><p class="small">${esc(r.next_step)}</p>
        <h3>The family gets</h3><div class="msg them" style="max-width:100%">${esc(r.for_the_customer)}</div>
        <p style="margin-top:14px"><button class="btn" id="send">Send to Homebook</button> <span class="small muted">the photo, what it shows${r.missing.length + r.damaged.length ? `, and ${r.missing.length + r.damaged.length} item request${r.missing.length + r.damaged.length === 1 ? '' : 's'} for the project manager` : ''}</span></p><div id="sent"></div>`
      const checked = { ...asked, result: r }
      $('#send').addEventListener('click', async () => {
        $('#send').disabled = true
        SC.busy($('#sent'), 'Sending…')
        try {
          const hb = await api('/api/photos/send', checked)
          const what = hb.recorded ? `the photo is on the home’s record${hb.items.length ? ` with ${hb.items.map((i) => `<b>${esc(i.id)}</b> ${esc(i.type === 'missing' ? 'missing' : 'damaged')}: ${esc(i.part)}`).join('; ')}` : ''}.` : ''
          $('#sent').innerHTML = SC.homebookNote(hb, what, 'This check')
          if (!hb.recorded) $('#send').disabled = false
        } catch (e) { SC.fail($('#sent'), e); $('#send').disabled = false }
      })
    } catch (e) { SC.fail($('#result'), e) }
  })
})()
