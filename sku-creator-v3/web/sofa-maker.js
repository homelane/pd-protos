// SKU Creator V3, the sofa maker's page (src/sofa-maker.mjs): start a job from photos, follow its proposal and passes, approve.
const $ = (s) => document.querySelector(s), ESC = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const api = async (p, body) => { const r = await fetch(p, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}); const j = await r.json(); if (!r.ok && r.status !== 202) throw new Error(j.error ?? r.status); return j; };
const b64url = (o) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
let open = new URLSearchParams(location.search).get('job'), timer = null;
const me = () => $('#f-by').value.trim() || localStorage.getItem('v3-name') || '';
$('#f-by').value = localStorage.getItem('v3-name') ?? '';

async function jobs() {
  const [{ jobs }, c] = await Promise.all([api('/api/sofa/maker'), api('/api/claude').catch(() => null)]);
  $('#jobs').innerHTML = jobs.length ? jobs.map((j) => `<button class="job" data-id="${j.id}" aria-pressed="${j.id === open}"><b>${ESC(j.name)}</b><br><span class="small muted">${ESC(j.state)} · ${j.passes} pass${j.passes === 1 ? '' : 'es'}${j.score != null ? ` · score ${j.score}` : ''} · $${j.spent.toFixed(2)}${j.approved ? ` · approved by ${ESC(j.approved.by)}` : ''}</span></button>`).join('') : '<p class="small muted">None yet.</p>';
  $('#jobs').querySelectorAll('.job').forEach((b) => (b.onclick = () => { open = b.dataset.id; history.replaceState(null, '', `?job=${open}`); jobs(); show(); }));
  if (c) $('#spend').textContent = `V3's Claude: $${c.usd.toFixed(2)} of $${c.cap} spent. Each job is capped at $6.`;
}

$('#f-go').onclick = async () => {
  const files = [...$('#f-photos').files].slice(0, 10), msg = $('#f-msg');
  try {
    if (!$('#f-by').value.trim()) throw new Error('your name, please');
    if (!files.length) throw new Error('at least one photo');
    localStorage.setItem('v3-name', $('#f-by').value.trim());
    msg.textContent = 'Uploading…';
    const photos = await Promise.all(files.map((f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok({ name: f.name, data: r.result }); r.onerror = no; r.readAsDataURL(f); })));
    const dims = Object.fromEntries(['seats', 'W', 'D', 'H', 'seatH'].map((k) => [k, $(`#f-${k}`).value]));
    const j = await api('/api/sofa/maker', { name: $('#f-name').value, by: $('#f-by').value, photos, dims, notes: $('#f-notes').value });
    msg.textContent = ''; open = j.id; history.replaceState(null, '', `?job=${open}`);
    await api(`/api/sofa/maker/${j.id}/propose`, {});
    jobs(); show();
  } catch (e) { msg.textContent = e.message; msg.className = 'small no'; }
};

const file = (id, rel) => `/api/sofa/maker/${id}/file/${rel}`;
function cfgTable(c) {
  const rows = ['seats', 'cushions', 'W', 'D', 'H', 'seatH', 'arm', 'seat', 'back', 'legs', 'legFinish', 'fabric', 'shade', 'accent', 'throws'].map((k) => `<tr><td class="muted">${k}</td><td>${ESC(c[k])}</td></tr>`).join('');
  return `<table class="cfg">${rows}${c.tune ? `<tr><td class="muted">tuned</td><td><code class="small">${ESC(JSON.stringify(c.tune))}</code></td></tr>` : ''}</table>`;
}
async function show() {
  clearTimeout(timer);
  if (!open) return;
  let j; try { j = await api(`/api/sofa/maker/${open}`); } catch (e) { $('#job').innerHTML = `<p class="no">${ESC(e.message)}</p>`; return; }
  const busy = j.state === 'proposing' || !!j.running, views = j.proposal?.views ?? [];
  $('#job').innerHTML = `<h2 style="margin:0">${ESC(j.name)}</h2>
    <p class="small muted">Started by ${ESC(j.by)} · ${ESC(j.state)}${j.running ? ` · ${ESC(j.running.what)} running since ${new Date(j.running.since).toLocaleTimeString()}` : ''} · rules ${ESC(j.rulesVersion)}</p>
    <div class="photos">${j.photos.map((p, i) => `<img src="${file(j.id, 'photos/' + p.file)}" alt="Photo ${i + 1}" title="Photo ${i + 1}${views.find((v) => v.photo === i + 1) ? `: ${views.find((v) => v.photo === i + 1).camera}` : ''}">`).join('')}</div>
    <div class="bar">
      <button id="b-prop" ${busy ? 'disabled' : ''}>${j.proposal ? 'Propose again' : 'Propose'}</button>
      <button class="go" id="b-pass" ${busy || !j.config || j.approved ? 'disabled' : ''}>Run a pass</button>
      ${j.config ? `<a href="/sofa.html?cfg=${b64url(j.config)}" target="_blank" rel="noopener">Open in 3D</a>` : ''}
      <span style="flex:1"></span>
      ${j.approved ? `<span class="ok">Approved by ${ESC(j.approved.by)} at pass ${j.approved.pass}</span>${j.glb ? ` · <a href="${file(j.id, 'model.glb')}" download="${ESC(j.id)}.glb">GLB, ${j.glb.mb} MB</a>` : ''}`
        : `<button id="b-ok" ${busy || !j.passes.length ? 'disabled' : ''}>Approve as ${ESC(me() || '…')}</button>`}
    </div>
    ${j.proposal ? `<h3>The configuration now</h3>${cfgTable(j.config)}
      ${j.proposal.gaps?.length ? `<p class="small"><b>What the kinds can't show:</b></p><ul class="tight">${j.proposal.gaps.map((g) => `<li>${ESC(g)}</li>`).join('')}</ul>` : ''}
      ${j.proposal.notes ? `<p class="small muted">${ESC(j.proposal.notes)}</p>` : ''}
      ${j.proposal.must?.length ? `<p class="small no">Must rules not met by the proposal: ${ESC(j.proposal.must.join(', '))}</p>` : ''}
      <p class="small muted">Sources: ${ESC(Object.entries(j.proposal.sources ?? {}).map(([k, v]) => `${k} ${v}`).join(', '))}</p>` : ''}
    ${j.passes.slice().reverse().map((p) => `<div class="pass"><b>Pass ${p.n}</b> <span class="small muted">score ${p.score ?? '?'} · $${(p.cost ?? 0).toFixed(2)} · ${p.kept ? 'changes kept' : `<span class="no">changes refused: ${ESC((p.refused ?? []).join(', '))}</span>`}</span>
      <ul class="tight">${(p.changes ?? []).map((c) => `<li>${ESC(c.what)} <span class="muted">${ESC(c.why)}</span></li>`).join('')}</ul>
      <div class="pairs">${views.filter((v) => p.cameras.includes(v.camera)).map((v) => `<div class="pair"><img src="${file(j.id, 'photos/' + j.photos[v.photo - 1].file)}" alt="Photo ${v.photo}"><img src="${file(j.id, `renders/pass-${p.n}/${v.camera}.png`)}" alt="Pass ${p.n}, ${v.camera}"></div>`).join('')}</div></div>`).join('')}
    <h3>Log</h3><ul class="tight">${j.log.slice().reverse().map((l) => `<li class="small">${new Date(l.at).toLocaleString()}: ${ESC(l.what)}${l.cost ? ` ($${l.cost.toFixed(2)})` : ''}</li>`).join('')}</ul>`;
  const act = (fn) => async () => { try { await fn(); } catch (e) { alert(e.message); } jobs(); show(); };
  $('#b-prop') && ($('#b-prop').onclick = act(() => api(`/api/sofa/maker/${j.id}/propose`, {})));
  $('#b-pass') && ($('#b-pass').onclick = act(() => api(`/api/sofa/maker/${j.id}/pass`, {})));
  $('#b-ok') && ($('#b-ok').onclick = act(() => { if (!me()) throw new Error('put your name in the form first'); return api(`/api/sofa/maker/${j.id}/approve`, { by: me() }); }));
  if (busy || (j.approved && !j.glb && j.running)) timer = setTimeout(() => { show(); jobs(); }, 4000);
}
jobs(); show();
