// SKU Creator V3: Ask V3 and the agents, beside the 3D (src/agents.mjs on the server; V2's key, V3's own $250 cap).
// Ask reads the rulebook, makers and loops and may propose a configuration to open; Review sends pictures of the unit as
// it is on the canvas; the agents build a loop in a working copy or read a maker's sheets. Nothing here changes a rule or
// makes a loop live: a person takes a build run's change (npm run agent -- apply <run>), and going live stays PD's.
const box = document.getElementById('claude'), btn = document.getElementById('claudeBtn');
const ESC = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const T = { history: [], busy: false, review: null, runs: [], spend: null };
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
const pageNow = () => { const m = window.V3?.model?.(); return m ? `${location.hash.slice(1)}: ${m.label ?? ''}, ${m.W} x ${m.H} x ${m.D} mm, ${m.makerName ?? ''}` : location.hash.slice(1); };

function draw() {
  const s = T.spend;
  box.innerHTML = `
    <div class="row" style="justify-content:space-between"><b>Ask V3</b><span class="muted">${s ? `$${s.usd.toFixed(2)} of $${s.cap} spent${s.key ? '' : ' · no key'}` : ''}</span><button type="button" data-x="close">Close</button></div>
    <div class="msgs">${T.history.map((h) => `<div class="msg ${h.who === 'You' ? 'me' : ''}">${ESC(h.text)}${h.open ? `<div class="row"><button type="button" data-open="${ESC(h.open)}">Open ${ESC(h.open)}</button></div>` : ''}</div>`).join('') || '<p class="muted">Ask about any unit, rule, maker or check. Answers say where each number comes from.</p>'}</div>
    <textarea id="q" rows="2" placeholder="Why does the AvanTech YOU drawer take a 500 mm runner here?"></textarea>
    <div class="row"><button type="button" data-x="ask" ${T.busy ? 'disabled' : ''}>${T.busy === 'ask' ? 'Thinking…' : 'Ask'}</button>
      <button type="button" data-x="review" ${T.busy ? 'disabled' : ''}>${T.busy === 'review' ? 'Looking…' : 'Review this view'}</button></div>
    ${T.review ? `<h3>Review</h3><p>${ESC(T.review.summary)}</p><ul>${(T.review.findings ?? []).map((f) => `<li class="find ${ESC(f.severity)}"><b>${ESC(f.severity)}</b> ${ESC(f.what)} <span class="muted">(${ESC(f.where)})</span></li>`).join('')}</ul>` : ''}
    <h3>Agents</h3>
    <div class="row"><input id="unit" placeholder="Loop to build, e.g. W4" style="width:120px"><input id="brief" placeholder="Brief (optional)" style="flex:1"><button type="button" data-x="build">Build in a copy</button></div>
    <div class="row"><input id="maker" placeholder="Maker, e.g. Spitze" style="width:120px"><input id="domains" placeholder="Sites, e.g. spitze.in" style="flex:1"><button type="button" data-x="sheets">Read its sheets</button></div>
    <p class="muted">A build runs in a working copy; take it with <code>npm run agent -- diff|apply &lt;run&gt;</code>. Nothing goes live from here.</p>
    <div class="runs">${T.runs.slice(0, 12).map((r) => `<div class="run"><b>${ESC(r.agent)}</b> · ${ESC(r.state)} · $${(r.cost ?? 0).toFixed(2)} · ${r.steps} steps<br><span class="muted">${ESC(r.id)}</span>${r.summary ? `<br>${ESC(r.summary)}` : ''}</div>`).join('')}</div>`;
}
async function refresh() { [T.spend, T.runs] = await Promise.all([fetch('/api/claude').then((r) => r.json()), fetch('/api/agents').then((r) => r.json()).then((d) => d.runs)]); if (!box.hidden) draw(); }

box.addEventListener('click', async (e) => {
  const o = e.target.closest('[data-open]'); if (o) { location.hash = o.dataset.open; location.reload(); return; }
  const x = e.target.closest('[data-x]')?.dataset.x; if (!x) return;
  if (x === 'close') { box.hidden = true; return; }
  if (x === 'ask') {
    const q = box.querySelector('#q').value.trim(); if (!q) return;
    T.history.push({ who: 'You', text: q }); T.busy = 'ask'; draw();
    const r = await post('/api/ask', { question: q, history: T.history.slice(0, -1), page: pageNow() }).catch((err) => ({ error: err.message }));
    const text = r.answer || r.error || 'No answer', m = /^OPEN\s+(\S+)\s*$/m.exec(text);
    T.history.push({ who: 'V3', text: text.replace(/^OPEN\s+\S+\s*$/m, '').trim(), open: m?.[1] }); T.busy = false; refresh(); draw();
  }
  if (x === 'review') {
    T.busy = 'review'; draw();
    const shots = []; for (const v of ['corner', 'front', 'left']) { window.V3.view(v); await new Promise((r) => setTimeout(r, 250)); shots.push(window.V3.snap(1000, 760)); }
    window.V3.view('corner');
    T.review = await post('/api/review', { images: shots, about: `SKU Creator V3's 3D of ${pageNow()}, from the corner, the front and inside the left side` }).catch((err) => ({ summary: err.message })); T.busy = false; refresh(); draw();
  }
  if (x === 'build') { const unit = box.querySelector('#unit').value.trim(); if (unit) { await post('/api/agents/build', { unit, brief: box.querySelector('#brief').value }); setTimeout(refresh, 800); } }
  if (x === 'sheets') { const maker = box.querySelector('#maker').value.trim(); if (maker) { await post('/api/agents/sheets', { maker, domains: box.querySelector('#domains').value.split(/[\s,]+/).filter(Boolean) }); setTimeout(refresh, 800); } }
});
box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && e.target.id === 'q') { e.preventDefault(); box.querySelector('[data-x="ask"]').click(); } });
btn?.addEventListener('click', () => { box.hidden = !box.hidden; if (!box.hidden) { draw(); refresh(); } });
setInterval(() => { if (!box.hidden && T.runs.some((r) => r.state === 'running')) refresh(); }, 5000);
