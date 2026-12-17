// SKU Creator V3, loop K13 on the page: a run solved and drawn, elevation over plan, from the same solver and checks as
// the loop (src/run.mjs, src/checks-run.mjs). Each unit is drawn as its box with its id and width; each unit's own build
// and checks are its loop's, on the units page.
import { solveRun } from '/src/run.mjs';
import { checkRun } from '/src/checks-run.mjs';
import { TEMPLATES, runOf, spanOf } from '/src/runs.mjs';
import { RUN } from '/src/rules/kitchen-run.mjs';

const $ = (s) => document.querySelector(s), ESC = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const S = { key: 'sinkHob', ends: ['wall', 'wall'], length: 0 };
const NAMES = { sinkHob: 'Sink, drawers, hob, shutter', tallSink: 'Tall housing, drawers, sink, shutters', hobRun: 'Shutters, hob, drawers, pantry', wallRow: 'Wall row: shutters, chimney, microwave, shutter' };
const fit = () => { const [a, b] = spanOf(S.key, S.ends); if (!S.length || S.length < a - 300 || S.length > b + 300) S.length = Math.round((a + b) / 2); return [a, b]; };

function controls() {
  const [a, b] = fit();
  $('#ctl').innerHTML = `<h3>Run</h3><div class="row">${Object.keys(TEMPLATES).map((k) => `<button data-key="${k}" aria-pressed="${S.key === k}">${ESC(NAMES[k])}</button>`).join('')}</div>
    <h3>Ends</h3>${[0, 1].map((i) => `<div class="row">${i ? 'Right' : 'Left'}: ${['wall', 'open'].map((e) => `<button data-end="${i}" data-v="${e}" aria-pressed="${S.ends[i] === e}">${e}</button>`).join('')}</div>`).join('')}
    <h3>Wall length</h3><p><b>${S.length.toLocaleString('en-IN')} mm</b> <span class="muted">(fills ${a.toLocaleString('en-IN')} to ${b.toLocaleString('en-IN')})</span></p>
    <input type="range" id="len" min="${a - 200}" max="${b + 200}" step="1" value="${S.length}" aria-label="Wall length">
    <p class="small muted">Fillers at a wall ${RUN.filler.minAtWall} to ${RUN.filler.max} mm (PD: at most ${RUN.filler.max}); drawer units at standard widths, the shutter units take the odd millimetres.</p>`;
}
function draw() {
  const r = solveRun(runOf(S.key, S.length, S.ends)), rs = checkRun(r), L = S.length, kind = r.kind;
  const Hmax = Math.max(...r.units.map((u) => u.H)), legs = kind === 'base' ? 100 : 0, top = kind === 'base' ? 40 : 0;
  const pad = 60, eh = Hmax + legs + top + 40, ph = 700, W = L + 2 * pad, Ht = eh + ph + 3 * pad;
  const y = (v) => pad + eh - v; // elevation: v up from the floor
  let s = `<svg viewBox="0 0 ${W} ${Ht}" role="img" aria-label="The run drawn: elevation and plan">`;
  s += `<line x1="${pad}" y1="${y(0)}" x2="${pad + L}" y2="${y(0)}" stroke="currentColor" stroke-width="3"/>`;
  r.ends.forEach((e, i) => { if (e === 'wall') { const x = i ? pad + L : pad - 30; s += `<rect x="${x}" y="${y(eh - 20)}" width="30" height="${eh - 20}" fill="#cfc8bb"/>`; } });
  for (const u of r.units) {
    const x = pad + u.x0, b = kind === 'base' || u.role === 'tall' ? legs : 0;
    s += `<rect x="${x}" y="${y(b + u.H)}" width="${u.W}" height="${u.H}" fill="${u.role === 'tall' ? '#dfe6ee' : '#ece7de'}" stroke="#555" stroke-width="3"/>`;
    s += `<text x="${x + u.W / 2}" y="${y(b + u.H / 2)}" font-size="64" text-anchor="middle">${ESC(u.id)}</text><text x="${x + u.W / 2}" y="${y(b + u.H / 2) + 80}" font-size="56" text-anchor="middle" fill="#666">${u.W}</text>`;
  }
  for (const f of r.fillers) s += `<rect x="${pad + f.x0}" y="${y(legs + Hmax)}" width="${f.w}" height="${Hmax}" fill="#b5532f" opacity=".7"><title>filler ${f.w} mm</title></rect><text x="${pad + f.x0 + f.w / 2}" y="${y(legs + Hmax) - 12}" font-size="48" text-anchor="middle" fill="#b5532f">${f.w}</text>`;
  for (const p of r.endPanels) s += `<rect x="${pad + p.x0}" y="${y(legs + p.h)}" width="${p.t}" height="${p.h + legs}" fill="#1d2126"><title>end panel ${p.t} × ${p.d} × ${p.h}</title></rect>`;
  if (r.skirting) s += `<rect x="${pad + (r.ends[0] === 'open' ? RUN.endPanel.t : 0)}" y="${y(legs)}" width="${r.skirting.front}" height="${legs}" fill="#8e8a82" opacity=".5"/>`;
  for (const c of r.counter ?? []) {
    const h = Math.max(...r.units.filter((u) => u.x0 >= c.x0 - 1 && u.x0 < c.x1).map((u) => u.H));
    s += `<rect x="${pad + c.x0}" y="${y(legs + h + top)}" width="${c.x1 - c.x0}" height="${top}" fill="#6b6257"/>`;
    for (const j of c.joints) s += `<line x1="${pad + j}" y1="${y(legs + h + top) - 30}" x2="${pad + j}" y2="${y(legs + h) + 10}" stroke="#b5532f" stroke-width="6"/>`;
  }
  // plan, below: depth down the page
  const py = pad * 2 + eh, D = kind === 'base' ? RUN.counter.depth : 350;
  s += `<line x1="${pad}" y1="${py}" x2="${pad + L}" y2="${py}" stroke="currentColor" stroke-width="6"/>`;
  for (const u of r.units) s += `<rect x="${pad + u.x0}" y="${py}" width="${u.W}" height="${u.D}" fill="none" stroke="#555" stroke-width="3"/>`;
  for (const c of r.counter ?? []) {
    s += `<rect x="${pad + c.x0}" y="${py}" width="${c.x1 - c.x0}" height="${D}" fill="#6b6257" opacity=".18"/>`;
    for (const k of c.cutouts) s += `<rect x="${pad + k.x0}" y="${py + (k.kind === 'hob' ? (D - RUN.counter.hob.d) / 2 : 80)}" width="${k.x1 - k.x0}" height="${k.kind === 'hob' ? RUN.counter.hob.d : 420}" fill="none" stroke="#284180" stroke-width="6" stroke-dasharray="${k.kind === 'hob' ? '' : '20 12'}"><title>${k.kind} cut-out</title></rect>`;
    for (const j of c.joints) s += `<line x1="${pad + j}" y1="${py}" x2="${pad + j}" y2="${py + D}" stroke="#b5532f" stroke-width="6"/>`;
  }
  for (const p of r.endPanels) s += `<rect x="${pad + p.x0}" y="${py}" width="${p.t}" height="${p.d}" fill="#1d2126"/>`;
  s += `<text x="${pad}" y="${Ht - 20}" font-size="48" fill="#666">Elevation above, plan below. ${r.ok ? '' : ESC(r.notes.join('; '))}</text></svg>`;
  $('#draw').innerHTML = s;
  $('#checks').innerHTML = `<table><thead><tr><th>Check</th><th></th><th>What it found</th></tr></thead><tbody>${rs.map((c) => `<tr><td>${c.id}</td><td class="${c.ok ? 'ok' : c.severity === 'must' ? 'bad' : 'warn'}">${c.ok ? 'holds' : c.severity === 'must' ? 'fails' : 'said'}</td><td>${ESC(c.what)}</td></tr>`).join('')}</tbody></table>
    <p class="small muted">Each unit is built and checked by its own loop at the width the run gives it (\`node src/loop.mjs K13\` does it for every run); here the run's own checks.</p>`;
}
document.addEventListener('click', (e) => {
  const k = e.target.closest('[data-key]'); if (k) { S.key = k.dataset.key; S.length = 0; controls(); draw(); return; }
  const n = e.target.closest('[data-end]'); if (n) { S.ends[+n.dataset.end] = n.dataset.v; controls(); draw(); }
});
document.addEventListener('input', (e) => { if (e.target.id === 'len') { S.length = +e.target.value; draw(); $('#ctl p b').textContent = `${S.length.toLocaleString('en-IN')} mm`; } });
controls(); draw();
