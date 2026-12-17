(() => {
  const { esc, api } = SC
  const $ = (s) => document.querySelector(s)
  const sessionId = `s${Date.now()}`
  let home = null, days = [], pending = null
  const fmt = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  const now = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  SC.ready().catch(() => {})

  const ASK = {
    before: ['When is my measurement?', 'What does the booking amount cover?', 'Can I add a shoe rack?'],
    build: ['Where is my kitchen right now?', 'Why were the panels crushed? Will it delay us?', 'ನನ್ನ ಅಡುಗೆಮನೆ ಯಾವಾಗ ಸಿದ್ಧವಾಗುತ್ತದೆ?', 'Can I add a shoe rack near the door?'],
    after: ['How do I look after the tangerine panel?', 'A drawer has stopped closing softly', 'What does my warranty cover?'],
  }
  function setDay(i) {
    const d = days[i]
    $('#today-label').textContent = fmt(d)
    const phase = d < '2026-08-25' ? 'before' : d < '2026-10-10' ? 'build' : 'after'
    $('#try').innerHTML = ASK[phase].map((q) => `<button class="chip">${esc(q)}</button>`).join('')
    $('#try').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => send(b.textContent)))
    $('#events').innerHTML = home.events.filter((e) => e.date <= d).reverse().slice(0, 8).map((e) => `<li><b>${fmt(e.date)}</b> ${esc(e.text)}</li>`).join('') || '<li>Nothing yet.</li>'
  }
  api('/api/concierge/home').then((h) => {
    home = h
    const start = new Date('2026-06-24T12:00:00Z'), end = new Date('2026-10-17T12:00:00Z')
    for (let d = new Date(start); d <= end; d.setUTCDate(d.getUTCDate() + 1)) days.push(d.toISOString().slice(0, 10))
    const r = $('#today')
    r.max = days.length - 1
    r.value = days.indexOf('2026-09-18')
    r.addEventListener('input', () => { setDay(Number(r.value)); api('/api/concierge/reset', { sessionId }) })
    setDay(Number(r.value))
    SC.links().then(({ homebook: h }) => {
      $('#hb').innerHTML = h.up
        ? `<div class="linked">Snags raised here go onto this home’s record in <b>Homebook</b> (journey 10), where the project manager sees them. Homebook’s day is ${esc(fmt(h.today))}. <button class="chip" id="hbday">Chat on Homebook’s day</button>${SC.go(h.links, [['homebook', 'Homebook'], ['insitepro', 'Project manager’s InsitePro'], ['customer', 'Family’s app']])}</div>`
        : '<div class="linked off">Homebook isn’t running, so snags stay in this chat. Start it with <code>npm run up</code> in Protos and reload.</div>'
      const b = $('#hbday')
      if (b) b.addEventListener('click', () => { const i = days.indexOf(String(h.today).slice(0, 10)); if (i >= 0) { r.value = i; setDay(i); api('/api/concierge/reset', { sessionId }) } })
    })
    bubble('them', 'Hi! I’m HomeLane’s assistant for your home. Ask me anything: where things are, payments, your design, or send a photo if something looks wrong.')
  })

  function bubble(who, text, { img, looked } = {}) {
    const el = document.createElement('div')
    el.className = `msg ${who}`
    el.innerHTML = `${img ? `<img src="${img}" alt="">` : ''}${esc(text)}${looked && looked.length ? `<span class="looked">looked up: ${looked.map((l) => esc(l.tool.replace(/_/g, ' '))).join(', ')}</span>` : ''}<span class="t">${now()}${who === 'me' ? ' ✓✓' : ''}</span>`
    $('#chat').appendChild(el)
    $('#chat').scrollTop = $('#chat').scrollHeight
    return el
  }
  async function send(textIn) {
    const text = (textIn ?? $('#text').value).trim()
    const photos = pending ? [pending] : []
    if (!text && !photos.length) return
    bubble('me', text || '', { img: pending })
    $('#text').value = ''
    pending = null
    const wait = bubble('them', '…typing')
    try {
      const r = await api('/api/concierge/reply', { sessionId, today: days[Number($('#today').value)], text, photos })
      wait.remove()
      bubble('them', r.reply || '…', { looked: r.looked })
      $('#snags').innerHTML = r.snags.length ? r.snags.map((s) => `<div class="panel-item"><b>${esc(s.id)}</b> ${esc(s.room)}${s.unit ? `, ${esc(s.unit)}` : ''}: ${esc(s.problem)}<br><span class="muted">Visit ${esc(s.visit)} · fixed by ${esc(s.fixBy)}</span>${SC.homebookNote(s.homebook, `snag ${esc(s.id)} is open for the project manager${s.homebook && s.homebook.photo ? ', with the family’s photo' : ''}.`, 'This snag')}</div>`).join('') : 'None yet.'
    } catch (e) {
      wait.remove()
      bubble('them', e.code === 'NO_KEY' ? 'I’m not connected to Claude yet (see the note at the top of the page).' : `Sorry, something went wrong: ${e.message}`)
    }
  }
  $('#send').addEventListener('click', () => send())
  $('#text').addEventListener('keydown', (e) => { if (e.key === 'Enter') send() })
  $('#photo').addEventListener('change', async (e) => { const f = e.target.files[0]; if (!f) return; pending = await SC.fileToDataUrl(f, 1024); $('#text').placeholder = 'Photo attached: add a message and send'; $('#text').focus() })
  document.querySelectorAll('[data-sample]').forEach((b) => b.addEventListener('click', async () => {
    pending = await SC.imageToDataUrl(`/samples/${b.dataset.sample}`, 1024)
    send(b.dataset.sample.startsWith('kitchen') ? 'One of the kitchen shutters looks out of line, see the photo' : 'This wardrobe door doesn’t close flush')
  }))
})()
