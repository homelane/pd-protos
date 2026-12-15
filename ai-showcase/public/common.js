/* Shared by every showcase page: the API, the "connect Claude" banner, rupees, and turning a video or photo into frames. */
window.SC = (() => {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  async function api(path, body) {
    const r = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) { const e = new Error(j.error || r.statusText); e.code = j.code; throw e }
    return j
  }
  const inr = (n) => (n == null ? '·' : n >= 1e5 ? `₹${(n / 1e5).toFixed(n >= 1e6 ? 1 : 2).replace(/\.?0+$/, '')}L` : `₹${Math.round(n).toLocaleString('en-IN')}`)
  let health = null
  async function ready() {
    health = await api('/api/health')
    const b = document.querySelector('.banner')
    if (b && !health.ai) { b.hidden = false; b.innerHTML = `Claude isn’t connected yet, so the AI steps are off. Put <code>ANTHROPIC_API_KEY=…</code> in <code>${esc(health.keyFile)}</code> and restart the showcase.` }
    return health
  }
  /** A picture file as a JPEG data URL, longest side at most max px. */
  function imageToDataUrl(src, max = 1024) {
    return new Promise((ok, fail) => {
      const img = new Image()
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
        const c = document.createElement('canvas')
        c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k)
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
        ok(c.toDataURL('image/jpeg', 0.85))
      }
      img.onerror = () => fail(new Error('That picture could not be read.'))
      img.src = src
    })
  }
  const fileToDataUrl = (file, max) => imageToDataUrl(URL.createObjectURL(file), max)
  /** n frames spread evenly through a video file, as JPEG data URLs. */
  function videoFrames(file, n = 8, max = 960) {
    return new Promise((ok, fail) => {
      const v = document.createElement('video')
      v.muted = true; v.playsInline = true; v.preload = 'auto'
      v.src = URL.createObjectURL(file)
      const frames = []
      v.onerror = () => fail(new Error('That video could not be read in this browser.'))
      v.onloadedmetadata = async () => {
        const d = v.duration || 1
        const c = document.createElement('canvas')
        const k = Math.min(1, max / Math.max(v.videoWidth, v.videoHeight))
        c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k)
        for (let i = 0; i < n; i++) {
          await new Promise((r) => { v.onseeked = r; v.currentTime = Math.min(d - 0.05, (d * (i + 0.5)) / n) })
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height)
          frames.push(c.toDataURL('image/jpeg', 0.82))
        }
        ok(frames)
      }
    })
  }
  const busy = (el, text) => { el.innerHTML = `<p class="muted"><span class="spin"></span>${esc(text)}</p>` }
  const fail = (el, e) => { el.innerHTML = `<p class="muted">${e.code === 'NO_KEY' ? 'Claude isn’t connected yet (see the note at the top).' : esc(e.message)}</p>` }
  const swatch = (p) => (p ? `<span class="swatch">${['base', 'wall', 'tall', 'accent'].filter((k) => p[k]).map((k) => `<span style="background:${esc(p[k])}"></span>`).join('')}</span>` : '')
  /** The other prototypes: Homebook (up or not, its day, journey 10) and SpaceCraft (built in). */
  let links = null
  const linksNow = (fresh) => (links && !fresh ? links : (links = api('/api/links').catch(() => ({ homebook: { up: false, why: 'not checked' }, spacecraft: { up: false } }))))
  const go = (l, which) => `<span class="go">${which.filter(([k]) => l && l[k]).map(([k, label]) => `<a href="${esc(l[k])}" target="_blank" rel="noopener">${esc(label)} ↗</a>`).join('')}</span>`
  /** What a hand-off to Homebook did, with where to see it. */
  function homebookNote(hb, what, item = 'This') {
    if (!hb) return ''
    if (!hb.recorded) return `<div class="linked off">${esc(item)} stays here: ${esc(hb.why || 'Homebook did not answer')}. Start Homebook (<code>npm run up</code> in Protos) and send it again.</div>`
    const day = new Date(`${hb.day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    return `<div class="linked">In <b>Homebook</b> on journey 10 (${esc(hb.home)}), on its day ${esc(day)}: ${what}${go(hb.links, [['homebook', 'Homebook'], ['insitepro', 'Project manager’s InsitePro'], ['customer', 'Family’s app']])}</div>`
  }
  return { esc, api, inr, ready, links: linksNow, go, homebookNote, fileToDataUrl, imageToDataUrl, videoFrames, busy, fail, swatch, get health() { return health } }
})()
