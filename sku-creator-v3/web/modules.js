// SKU Creator V3: every HomeLane and DesignCafe module with the V3 module closest to it (PD, 11 Dec 2026), from
// data/module-links.json (scripts/catalogue-map.mjs). Reads only.
const $ = (s) => document.querySelector(s);
const ESC = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const N = (x) => Number(x ?? 0).toLocaleString('en-IN');
const KINDS = [
  ['built', 'Built in V3', 'built'], ['built with a difference', 'Built, with a difference', 'diff'], ['not built yet', 'Chosen, not built yet', 'yet'],
  ['part of the run', 'A part of the run', 'diff'], ['not a V3 module', 'Not a V3 module', 'dep'], ['deprecated', 'Deprecated: 9 or fewer homes', 'dep'], ['ended', 'Ended in Nucleus', 'dep'],
];
const S = { kind: '', q: '', brand: '', room: '', limit: 400 };
const D = await fetch('/data/module-links.json', { cache: 'no-store' }).then((r) => r.json());
$('#made').textContent = `made ${new Date(D.made).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.`;
const rooms = [...new Set(D.modules.map((m) => m.room).filter(Boolean))].sort();
$('#room').insertAdjacentHTML('beforeend', rooms.map((r) => `<option>${ESC(r)}</option>`).join(''));
const rank = Object.fromEntries(KINDS.map(([k], i) => [k, i]));
const all = D.modules.slice().sort((a, b) => (b.homes ?? 0) - (a.homes ?? 0) || rank[a.v3] - rank[b.v3] || String(a.code).localeCompare(b.code));

function list() {
  const q = S.q.trim().toLowerCase();
  return all.filter((m) => (!S.brand || m.brand === S.brand) && (!S.room || m.room === S.room) && (!q || `${m.code} ${m.name}`.toLowerCase().includes(q)));
}
function render() {
  const base = list(), rows = S.kind ? base.filter((m) => m.v3 === S.kind) : base;
  $('#counts').innerHTML = `<button type="button" data-kind="" aria-pressed="${!S.kind}"><b>${N(base.length)}</b><span>Every module</span></button>` +
    KINDS.map(([k, label]) => `<button type="button" data-kind="${k}" aria-pressed="${S.kind === k}"><b>${N(base.filter((m) => m.v3 === k).length)}</b><span>${label}</span></button>`).join('');
  const cls = Object.fromEntries(KINDS.map(([k, l, c]) => [k, [l, c]]));
  $('#rows').innerHTML = rows.slice(0, S.limit).map((m) => {
    const M = m.module, [label, c] = cls[m.v3] ?? [m.v3, 'dep'];
    const v3 = M ? `<a href="${ESC(M.href)}">${ESC(M.loop)}${M.label ? ` · ${ESC(M.label)}` : ''}${M.opening && M.opening !== 'Handle' ? `, ${ESC(M.opening)}` : ''}</a> <span class="small muted">${ESC(M.title ?? '')}</span>${M.live ? ' <span class="pill live">live</span>' : M.loop && m.v3 !== 'part of the run' ? ' <span class="pill">not live yet</span>' : ''}${M.layers?.length ? ` <span class="small muted">+ ${M.layers.map((x) => ({ FX: 'front types', WF: 'front types', WI: 'internals' })[x] ?? x).join(', ')}</span>` : ''}` : '<span class="muted">none</span>';
    return `<tr><td>${m.brand === 'HL' ? 'HomeLane' : 'DesignCafe'}</td><td><code>${ESC(m.code)}</code></td><td>${ESC(m.name)}</td><td>${ESC(m.room ?? '')}</td><td class="n">${N(m.homes)}</td><td class="n">${N(m.pieces)}</td><td><span class="st ${c}">${ESC(label)}</span></td><td class="v3">${v3}</td><td class="why">${ESC(m.why ?? '')}</td></tr>`;
  }).join('');
  $('#shown').textContent = `${N(Math.min(rows.length, S.limit))} of ${N(rows.length)} shown`;
  $('#more').hidden = rows.length <= S.limit;
}
$('#counts').addEventListener('click', (e) => { const b = e.target.closest('[data-kind]'); if (!b) return; S.kind = b.dataset.kind; S.limit = 400; render(); });
$('#q').addEventListener('input', (e) => { S.q = e.target.value; S.limit = 400; render(); });
$('#brand').addEventListener('change', (e) => { S.brand = e.target.value; render(); });
$('#room').addEventListener('change', (e) => { S.room = e.target.value; render(); });
$('#more').addEventListener('click', () => { S.limit += 1000; render(); });
render();
