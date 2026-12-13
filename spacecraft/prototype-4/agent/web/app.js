// SpaceCraft v4 web: chat, voice (browser speech), images (picker, paste, drop). No build, no libraries.
const $ = (id) => document.getElementById(id)
const log = $('log'), text = $('text'), send = $('send')
let sid = null, pending = [], busy = false
const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN')

function bubble(cls, t, imgs = []) {
  const d = document.createElement('div'); d.className = 'm ' + cls; d.textContent = t
  imgs.forEach((src) => { const i = document.createElement('img'); i.src = src; d.appendChild(i) })
  log.appendChild(d); log.scrollTop = log.scrollHeight; return d
}

function render(state) {
  $('empty').hidden = state.rooms.length > 0
  $('rooms').innerHTML = state.rooms.map((r) => `<div class="room">${r.svg}<small>${r.basis === 'stated' ? 'measurements as you told us' : 'measurements ' + r.basis + ' — please confirm'}</small></div>`).join('')
  const q = state.quote
  $('quote').innerHTML = q.list_total ? `<div class="room"><b>Estimate at list price</b><table>${q.rooms.filter((r) => r.units).map((r) => `<tr><td>${r.room} · ${r.units} units</td><td>${inr(r.list_total)}</td></tr>`).join('')}<tr><td><b>Total</b></td><td><b>${inr(q.list_total)}</b></td></tr></table>${q.caveats.map((c) => `<p class="cav">${c}</p>`).join('')}</div>` : ''
}

function speak(t) {
  if (!$('speak').checked || !window.speechSynthesis) return
  speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(t))
}

async function start() {
  const h = await (await fetch('/api/health')).json()
  $('cat').textContent = `${h.catalogue.units} live units · release ${h.catalogue.release}${h.key ? '' : ' · no Claude key'}`
  sid = localStorage.getItem('sc4.session')
  let r = sid && (await fetch('/api/sessions/' + sid))
  if (!r || !r.ok) { r = await fetch('/api/sessions', { method: 'POST' }) }
  const state = await r.json(); sid = state.id; localStorage.setItem('sc4.session', sid)
  state.log.forEach((m) => bubble(m.who === 'you' ? 'you' : '', m.text || (m.images ? `(${m.images} image)` : '')))
  if (!state.log.length) bubble('', "Hi, I'm SpaceCraft. Tell me about your home and how you live in it, or send a floor plan or a photo, and we'll design it together.")
  render(state)
}

async function submit(e) {
  e.preventDefault()
  const t = text.value.trim()
  if (busy || (!t && !pending.length)) return
  busy = true; send.disabled = true
  const imgs = pending; pending = []; $('thumbs').innerHTML = ''; text.value = ''
  bubble('you', t || '(image)', imgs.map((i) => `data:${i.media_type};base64,${i.data}`))
  const wait = bubble('step', 'Thinking…')
  try {
    const res = await fetch(`/api/sessions/${sid}/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: t, images: imgs }) })
    const reader = res.body.getReader(), dec = new TextDecoder(); let buf = ''
    for (;;) {
      const { value, done } = await reader.read(); if (done) break
      buf += dec.decode(value, { stream: true })
      let k; while ((k = buf.indexOf('\n\n')) >= 0) {
        const ev = JSON.parse(buf.slice(buf.indexOf('data: ') + 6, k)); buf = buf.slice(k + 2)
        if (ev.type === 'text') { wait.before(Object.assign(document.createElement('div'), { className: 'm', textContent: ev.text })); speak(ev.text) }
        else if (ev.type === 'tool') wait.textContent = ev.ok ? `Working: ${ev.name.replace(/_/g, ' ')}…` : `Adjusting: ${ev.name.replace(/_/g, ' ')} was rejected, trying again…`
        else if (ev.type === 'done') render(ev.state)
        else if (ev.type === 'error') bubble('', ev.message)
        log.scrollTop = log.scrollHeight
      }
    }
  } catch (err) { bubble('', 'I lost the connection. Is the server still running?') }
  wait.remove(); busy = false; send.disabled = false; text.focus()
}

// ---- images: picker, paste, drop. Downscaled so a phone photo or a big plan stays well under the API limit.
async function addImage(f) {
  if (!/^image\//.test(f.type)) return
  const bmp = await createImageBitmap(f), s = Math.min(1, 1800 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s)
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
  const url = c.toDataURL('image/jpeg', 0.85)
  pending.push({ media_type: 'image/jpeg', data: url.split(',')[1] })
  const i = document.createElement('img'); i.src = url; $('thumbs').appendChild(i)
}
$('photo').onclick = () => $('file').click()
$('file').onchange = (e) => { [...e.target.files].forEach(addImage); e.target.value = '' }
document.addEventListener('paste', (e) => [...(e.clipboardData?.files || [])].forEach(addImage))
document.addEventListener('dragover', (e) => e.preventDefault())
document.addEventListener('drop', (e) => { e.preventDefault(); [...e.dataTransfer.files].forEach(addImage) })

// ---- voice in: the browser's speech recognition (Chrome, Safari). Sends when you stop talking.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition
if (!SR) $('mic').hidden = true
else {
  const rec = new SR(); rec.lang = 'en-IN'; rec.interimResults = true; rec.continuous = false
  rec.onresult = (e) => { text.value = [...e.results].map((r) => r[0].transcript).join(' ') }
  rec.onend = () => { $('mic').setAttribute('aria-pressed', 'false'); if (text.value.trim()) $('form').requestSubmit() }
  $('mic').onclick = () => { if ($('mic').getAttribute('aria-pressed') === 'true') return rec.stop(); speechSynthesis?.cancel(); text.value = ''; $('mic').setAttribute('aria-pressed', 'true'); rec.start() }
}

text.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('form').requestSubmit() } })
$('form').addEventListener('submit', submit)
start()
