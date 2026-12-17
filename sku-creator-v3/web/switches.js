// SKU Creator V3: Availability (PD, 11 Dec 2026: "see all my abilities and configurations, and switch off and on things in
// bulk, significantly easily"; "everything on to start"). Reads /api/switches; a set is previewed, then made by a named
// person (/api/switches), and undone as one (/api/switches/undo).
const $ = (s) => document.querySelector(s);
const ESC = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const N = (x) => Number(x ?? 0).toLocaleString('en-IN');
const day = (t) => new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const LAYERS = [['', 'Every layer'], ['carcass', 'Carcass'], ['facade', 'Facade'], ['accessories', 'Accessories'], ['material', 'Boards'], ['front', 'Front type']];
const S = { where: '', layer: '', q: '', onlyOff: false, picked: new Map(), D: null, pending: null };
const rk = (r) => `${r.carcass ?? '*'}|${r.key}|${JSON.stringify(r.value)}`;
try { $('#by').value = localStorage.getItem('v3.by') ?? ''; } catch {}

async function load() {
  S.D = await fetch('/api/switches', { cache: 'no-store' }).then((r) => r.json());
  if ($('#where').options.length === 1) $('#where').insertAdjacentHTML('beforeend', S.D.carcasses.map((c) => `<option value="${ESC(c.id)}">${ESC(c.label)} (${ESC(c.loops.join(', '))})</option>`).join(''));
  render();
}
function shown() {
  const q = S.q.trim().toLowerCase(), keyLabel = Object.fromEntries(S.D.keys.map((k) => [k.key, k.label]));
  return S.D.rows.filter((r) => (r.carcass ?? '') === S.where && (!S.layer || r.layer === S.layer) && (!S.onlyOff || r.off > 0) && (!q || `${keyLabel[r.key]} ${r.label}`.toLowerCase().includes(q)));
}
function render() {
  const D = S.D, byId = new Map(D.switches.map((s) => [s.id, s]));
  $('#counts').innerHTML = [[D.total, 'Configurations'], [D.on, 'On'], [D.off, 'Off'], [D.switches.length, 'Switches'], [D.sets.filter((s) => !s.undone).length, 'Sets standing']].map(([n, l]) => `<div><b>${N(n)}</b><span>${l}</span></div>`).join('');
  $('#layers').innerHTML = LAYERS.map(([k, l]) => `<button type="button" data-layer="${k}" aria-pressed="${S.layer === k}">${l}</button>`).join('');
  const rows = shown(), keyLabel = Object.fromEntries(D.keys.map((k) => [k.key, k.label]));
  let last = null, html = '';
  for (const r of rows) {
    if (r.key !== last) { html += `<tr class="grp"><td></td><td colspan="5">${ESC(keyLabel[r.key])}</td></tr>`; last = r.key; }
    const sw = r.switch ? byId.get(r.switch) : null;
    const state = sw ? `<span class="st off">Off</span> <span class="who">${ESC(sw.by)}, ${day(sw.at)}${sw.why ? `: ${ESC(sw.why)}` : ''}</span>`
      : r.off === r.n ? '<span class="st off">Off</span> <span class="who">by other switches</span>'
        : r.off ? `<span class="st part">Partly off</span> <span class="who">${N(r.off)} by other switches</span>` : '<span class="st on">On</span>';
    html += `<tr class="${sw || r.off === r.n ? 'offrow' : ''}"><td><input type="checkbox" data-k="${ESC(rk(r))}" ${S.picked.has(rk(r)) ? 'checked' : ''} aria-label="Pick ${ESC(r.label)}"></td><td class="opt">${ESC(r.label)}</td><td class="n">${N(r.n)}</td><td class="n">${N(r.on)}</td><td class="n">${r.homes == null ? '<span class="muted">·</span>' : `<span title="${r.homesBy ? `${N(r.homesBy.HL)} HomeLane, ${N(r.homesBy.DC)} DesignCafe` : ''}">${N(r.homes)}</span>`}${r.default ? ` <span class="def" title="${r.default === 'pd' ? "PD's default" : r.default === 'use' ? 'the default: most used last year, until decided' : 'the default by rule'}">default</span>` : ''}</td><td>${state}</td></tr>`;
  }
  $('#grid').hidden = !(S.layer === 'material' && !S.where);
  $('#tblwrap').hidden = S.layer === 'material' && !S.where;
  if (S.layer === 'material' && !S.where) grid();
  $('#rows').innerHTML = html || '<tr><td></td><td colspan="5" class="muted">Nothing here.</td></tr>';
  $('#all').checked = rows.length > 0 && rows.every((r) => S.picked.has(rk(r)));
  $('#shown').textContent = `${N(rows.length)} options${S.where ? ` on the ${D.carcasses.find((c) => c.id === S.where).label.toLowerCase()}` : ', switched everywhere'}`;
  $('#bar').hidden = !S.picked.size;
  $('#picked').textContent = `${S.picked.size} picked`;
  $('#sets').innerHTML = D.sets.length ? D.sets.map((s) => `<li>${day(s.at)} · <b>${ESC(s.by)}</b> switched ${s.action} ${s.items.length} option${s.items.length === 1 ? '' : 's'}${s.why ? `: ${ESC(s.why)}` : ''} <span class="who">(${ESC(s.items.map((i) => `${keyLabel[i.key]} ${D.rows.find((r) => r.key === i.key && JSON.stringify(r.value) === JSON.stringify(i.value) && !r.carcass)?.label ?? i.value}${i.carcass ? ` on ${D.carcasses.find((c) => c.id === i.carcass)?.label.toLowerCase()}` : ''}`).join('; '))})</span>${s.undone ? ` <span class="who">undone by ${ESC(s.undone.by)}, ${day(s.undone.at)}</span>` : ` <button type="button" data-undo="${ESC(s.id)}">Undo</button>`}</li>`).join('') : '<li class="muted">None yet: everything is on.</li>';
}
// the boards by kind of unit: one grid (PD, 11 Dec 2026: "add or remove a material to a particular type of unit based on
// where its utilisation is"). Each cell is one board on one kind of unit: last year's homes, on or off, the default marked;
// a click picks it for the bar below, which switches every picked cell at once
function grid() {
  const D = S.D, byId = new Map(D.switches.map((s) => [s.id, s]));
  const mats = D.rows.filter((r) => r.layer === 'material' && r.carcass);
  const cols = [...new Map(mats.map((r) => [`${r.key}|${r.value}`, r])).values()];
  let h = `<thead><tr><th>Kind of unit</th>${cols.map((c) => `<th class="n">${ESC(c.label)}</th>`).join('')}</tr></thead><tbody>`;
  for (const car of D.carcasses) {
    h += `<tr><td class="opt">${ESC(car.label)}</td>`;
    for (const c of cols) {
      const r = mats.find((x) => x.carcass === car.id && x.key === c.key && x.value === c.value);
      if (!r) { h += '<td class="n muted" title="no 6 mm back on this kind of unit">·</td>'; continue; }
      const sw = r.switch ? byId.get(r.switch) : null, off = !!sw || r.off === r.n;
      h += `<td class="n"><button type="button" class="cell${off ? ' off' : ''}" data-cell="${ESC(rk(r))}" aria-pressed="${S.picked.has(rk(r))}" title="${ESC(`${car.label}: ${r.label}. ${off ? `Off${sw ? `, ${sw.by}, ${day(sw.at)}${sw.why ? `: ${sw.why}` : ''}` : ''}` : 'On'}. Last year: ${r.homesBy ? `${N(r.homesBy.HL)} HomeLane, ${N(r.homesBy.DC)} DesignCafe homes` : 'no homes'}${r.default ? `. The default${r.default === 'pd' ? " (PD's)" : r.default === 'use' ? ' (most used)' : ''}` : ''}`)}">${N(r.homes ?? 0)}${r.default ? '<i>default</i>' : ''}${off ? '<i>off</i>' : ''}</button></td>`;
    }
    h += '</tr>';
  }
  $('#gridt').innerHTML = `${h}</tbody>`;
}
$('#grid').addEventListener('click', (e) => { const b = e.target.closest('[data-cell]'); if (!b) return; const r = S.D.rows.find((x) => rk(x) === b.dataset.cell); if (S.picked.has(rk(r))) S.picked.delete(rk(r)); else S.picked.set(rk(r), r); render(); });

const post = (u, b) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error); return j; });
const items = () => [...S.picked.values()].map((r) => ({ key: r.key, value: r.value, carcass: r.carcass }));

async function previewSet(action) {
  $('#err').textContent = '';
  const p = await post('/api/switches/preview', { action, items: items() });
  S.pending = action;
  const names = Object.fromEntries(S.D.carcasses.map((c) => [c.id, c.label]));
  $('#preview').innerHTML = `<h3>Switch ${action} ${p.items.length} option${p.items.length === 1 ? '' : 's'}</h3>
    <ul>${p.items.map((i) => `<li>${ESC(i.label)}, ${ESC(i.where)}</li>`).join('')}</ul>
    <p class="small"><b>${N(p.changed)}</b> configurations ${action === 'off' ? 'go off' : 'come back on'}${p.changed ? ':' : ' (they are already so, or other switches hold them).'}</p>
    ${p.changed ? `<ul>${Object.entries(p.byCarcass).map(([c, n]) => `<li>${ESC(names[c])}: ${N(n)}</li>`).join('')}</ul>` : ''}
    ${p.boards?.length ? `<p class="small">Boards left:</p><ul>${p.boards.map((b) => `<li>${ESC(b.where)}, ${ESC(b.label.toLowerCase())}: ${b.none ? '<b>none: this kind of unit can\'t be made</b>' : ESC(b.left.join(', '))}${!b.none && b.defaultOff ? ' (its default goes: the first left is used)' : ''}</li>`).join('')}</ul>` : ''}
    ${action === 'off' ? (p.designs.length ? `<p class="small"><b>${p.designs.length}</b> saved SpaceCraft design${p.designs.length === 1 ? ' uses' : 's use'} units this turns off. They keep them; only new units are refused.</p><ul>${p.designs.slice(0, 12).map((d) => `<li>${ESC(d.home)}: ${ESC(d.codes.join(', '))}</li>`).join('')}</ul>` : '<p class="small muted">No saved SpaceCraft design uses a unit this turns off.</p>') : ''}
    <div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="go" id="confirm" style="border:1px solid var(--ink);background:var(--ink);color:#fff;border-radius:7px;padding:6px 12px;cursor:pointer">Switch ${action}</button><button type="button" id="cancel" style="border:1px solid var(--line);background:var(--panel);border-radius:7px;padding:6px 12px;cursor:pointer">Cancel</button></div>`;
  $('#preview').hidden = false;
}
async function make() {
  const by = $('#by').value.trim();
  if (!by) { $('#err').textContent = 'Say who is switching: your name.'; $('#by').focus(); return; }
  try { localStorage.setItem('v3.by', by); } catch {}
  try { await post('/api/switches', { action: S.pending, items: items(), by, why: $('#why').value }); S.picked.clear(); $('#why').value = ''; $('#preview').hidden = true; await load(); }
  catch (e) { $('#err').textContent = e.message; }
}

$('#where').addEventListener('change', (e) => { S.where = e.target.value; render(); });
$('#layers').addEventListener('click', (e) => { const b = e.target.closest('[data-layer]'); if (!b) return; S.layer = b.dataset.layer; render(); });
$('#q').addEventListener('input', (e) => { S.q = e.target.value; render(); });
$('#onlyOff').addEventListener('change', (e) => { S.onlyOff = e.target.checked; render(); });
$('#rows').addEventListener('change', (e) => { const c = e.target.closest('[data-k]'); if (!c) return; const r = S.D.rows.find((x) => rk(x) === c.dataset.k); if (c.checked) S.picked.set(rk(r), r); else S.picked.delete(rk(r)); render(); });
$('#all').addEventListener('change', (e) => { for (const r of shown()) if (e.target.checked) S.picked.set(rk(r), r); else S.picked.delete(rk(r)); render(); });
$('#bar').addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b) previewSet(b.dataset.act).catch((x) => { $('#err').textContent = x.message; }); });
$('#clear').addEventListener('click', () => { S.picked.clear(); $('#preview').hidden = true; render(); });
$('#preview').addEventListener('click', (e) => { if (e.target.id === 'confirm') make(); if (e.target.id === 'cancel') $('#preview').hidden = true; });
$('#sets').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-undo]'); if (!b) return;
  const by = $('#by').value.trim() || (() => { try { return localStorage.getItem('v3.by'); } catch { return ''; } })();
  if (!by) { S.picked.size || ($('#bar').hidden = false); $('#err').textContent = 'Say who is undoing: your name.'; $('#by').focus(); return; }
  try { await post('/api/switches/undo', { set: b.dataset.undo, by }); await load(); } catch (x) { $('#bar').hidden = false; $('#err').textContent = x.message; }
});
$('#rows').innerHTML = '<tr><td></td><td colspan="5" class="muted">Working out every configuration from the rules…</td></tr>';
load();
