// Base Unit Lab: the page. The unit in 3D with its controls and its side panels' drill sheets, and the analysis (whether
// one box and a set of rules can make every configuration homes chose). Everything is worked out here from the rulebook
// and the model (src/rules.mjs, src/unit.mjs, src/analysis.mjs) on the business's use of the box (/data/catalogue.json).
import { RULES, SOURCES, sourced } from '/src/rules.mjs';
import { buildUnit, gridOrigin, frontsOf, OPENINGS, DRILLINGS } from '/src/unit.mjs';
import { analyse } from '/src/analysis.mjs';
import { createView } from '/view3d.js';
import { sideSheet, sectionDetail, layoutIcon, HOLE_COLOURS, HOLE_WORDS } from '/sheets.js';
import { renderSystem } from '/analysis-view.js';

const $ = (s, r = document) => r.querySelector(s);
const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
const S = { li: 0, W: 600, H: 700, opening: 'Handle', runner: 'doublewall', hand: 'L', inside: 'none', drilling: 'order', golaNotch: true, railOne: false, mirror: false, carcass: 16, back: 6, fronts: true, boxes: true, hardware: true, holes: true, purpose: true, dims: true, explode: 0, open: 0, view: 'corner', cut: 300 };
let CAT = null, VIEW = null, ORIGIN = null, MODEL = null;
const AN = new Map(); // the analysis, by drawer system

const layout = () => CAT.layouts[S.li];
const analysisFor = (runner, H = CAT.H) => { const k = `${runner}|${H}`; if (!AN.has(k)) AN.set(k, analyse(CAT, { runner, H })); return AN.get(k); };
const cfg = () => ({ W: S.W, H: S.H, opening: S.opening, runner: S.runner, hand: S.hand, inside: S.inside, drilling: S.drilling, golaNotch: S.golaNotch, railBack: S.railOne ? RULES.gola.top.depth : undefined, mirror: S.drilling === 'line' && S.mirror, carcass: S.carcass, back: S.back, origin: S.H === CAT.H ? ORIGIN : analysisFor(S.runner, S.H).origin });
const strategyKey = () => (S.drilling !== 'line' ? S.drilling : !S.golaNotch && S.railOne && S.mirror ? 'one' : !S.golaNotch && S.railOne && !S.mirror ? 'line++' : !S.golaNotch && !S.mirror ? 'line+' : !S.mirror ? 'line' : 'none');

async function main() {
  const r = await fetch('/data/catalogue.json');
  if (!r.ok) { document.body.innerHTML = `<p style="padding:20px">${ESC((await r.json()).error)}</p>`; return; }
  CAT = await r.json();
  S.H = CAT.H;
  ORIGIN = analysisFor('doublewall', CAT.H).origin;
  VIEW = createView($('#canvas'), $('#labels'));
  for (const b of document.querySelectorAll('.tabs button')) b.onclick = () => tab(b.dataset.tab);
  paint(true);
}

function tab(name) {
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-pressed', String(b.dataset.tab === name));
  $('#unit').hidden = name !== 'unit'; $('#system').hidden = name !== 'system';
  if (name === 'system') renderSystem($('#system'), { CAT, RULES, SOURCES, sourced, analysisFor, buildUnit, origin: ORIGIN, open: openConfig });
}
/** from the analysis: show one configuration in 3D */
function openConfig({ layout: label, opening, hand, inside, runner, strategy }) {
  const i = CAT.layouts.findIndex((L) => L.label === label); if (i < 0) return;
  Object.assign(S, { li: i, opening, hand: hand ?? 'L', inside: inside ?? 'none', runner: runner ?? S.runner });
  if (strategy) Object.assign(S, { drilling: strategy.drilling, golaNotch: strategy.golaNotch ?? true, railOne: !!strategy.railBack, mirror: !!strategy.mirror });
  const op = layout().openings[opening]; if (op?.refW) S.W = Math.min(Math.max(op.refW, RULES.box.widthMin), RULES.box.widthMax);
  tab('unit'); paint(true);
}

const seg = (key, opts, disabled = () => false) => `<div class="seg" data-k="${key}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" aria-pressed="${String(S[key]) === String(v)}"${disabled(v) ? ' disabled' : ''}>${ESC(l)}</button>`).join('')}</div>`;
const check = (key, l) => `<label><input type="checkbox" data-c="${key}"${S[key] ? ' checked' : ''}> ${ESC(l)}</label>`;

function controls(m) {
  const L = layout(), sysOpts = Object.entries(RULES.runner.systems).map(([k, v]) => [k, v.short]);
  const alone = m.doors.some((d) => d.w >= m.IW - 4);
  return `<h3>Front layout <span class="muted small">(homes at R2P last year)</span></h3>
    <div class="lays">${CAT.layouts.map((x, i) => `<button type="button" class="lay" data-li="${i}" aria-pressed="${i === S.li}">${layoutIcon(frontsOf(x, x.openings[S.opening] ? S.opening : Object.keys(x.openings)[0], 600, 'L', RULES, S.H), S.H, 600)}<b>${ESC(x.label)}</b><span>${x.homes.all ? `${num(x.homes.all)} homes` : 'no home last year'}</span></button>`).join('')}</div>
    <h3>Opens by</h3>${seg('opening', OPENINGS.map((o) => [o, o]), (v) => !L.openings[v])}
    <p class="small muted">${ESC(L.openings[S.opening]?.code ?? '')}: its fronts as Nucleus writes them, worked out at ${num(S.H)} mm high.</p>
    <h3>Height <b>${num(S.H)} mm</b></h3>${seg('H', CAT.sold.heights.slice(0, 5).map(([h, n]) => [h, `${h} (${Math.round((100 * n) / CAT.sold.pieces)}%)`]))}
    <p class="small muted">The heights the box is sold at, by its pieces at R2P last year. Each height is a side panel of its own; ${S.H - RULES.board.carcass} mm between the bottom and top joints is ${(S.H - RULES.board.carcass) % RULES.system32.pitch ? 'not a multiple of 32, so the joints sit off the line-boring grid' : 'a multiple of 32, so the joints sit on the line-boring grid'}.</p>
    <h3>Width <b>${num(S.W)} mm</b></h3><input type="range" data-r="W" min="${RULES.box.widthMin}" max="${RULES.box.widthMax}" step="${RULES.box.widthStep}" value="${S.W}">
    <p class="small muted">${L.openings[S.opening]?.w ? `Made ${num(L.openings[S.opening].w[0])} to ${num(L.openings[S.opening].w[1])} mm wide in the catalogue.` : ''} The side panels never change with width, but for a door over ${RULES.hinge.wideOver} mm, which takes one more hinge.</p>
    ${m.drawers.length ? `<h3>Drawer system</h3>${seg('runner', sysOpts)}` : ''}
    ${alone ? `<h3>Hinged on</h3>${seg('hand', [['L', 'Left'], ['R', 'Right']])}` : ''}
    ${m.doors.length ? `<h3>Inside the shutter</h3>${seg('inside', [['none', 'Nothing'], ['fixed', 'Fixed shelf'], ['pins', 'Shelf pins']])}` : ''}
    <h3>Side panel drilling</h3>${seg('drilling', Object.entries(DRILLINGS).map(([k, v]) => [k, v]))}
    ${S.opening === 'Gola' || S.drilling === 'line' ? `<div class="row">${S.opening === 'Gola' ? seg('golaNotch', [['true', 'Sides notched for the channel'], ['false', 'Channel between the sides']]) : ''}</div>` : ''}
    ${S.drilling === 'line' ? `<div class="row">${seg('railOne', [['false', 'Front rail where the opening needs it'], ['true', 'Front rail in one place']])}</div><div class="row">${seg('mirror', [['false', 'Left and right apart'], ['true', 'One panel for both sides']])}</div>` : ''}
    <h3>Boards</h3><div class="row">${seg('carcass', [[16, '16 mm box'], [18, '18 mm (Nucleus today)']])}${seg('back', [[6, '6 mm back'], [9, '9 mm']])}</div>
    <h3>Show</h3><div class="row">${check('fronts', 'Fronts')}${check('boxes', 'Drawer boxes')}${check('hardware', 'Fittings')}${check('holes', 'Holes')}${check('purpose', 'Hole colours')}${check('dims', 'Sizes')}</div>
    <h3>Take apart</h3><input type="range" data-r="explode" min="0" max="1" step="0.01" value="${S.explode}">
    <h3>Open the fronts</h3><input type="range" data-r="open" min="0" max="1" step="0.01" value="${S.open}">`;
}

function viewbar(m) {
  const views = [['corner', '¾ view'], ['front', 'Front'], ['left', 'Inside: the left side'], ['section', 'Section: 16 and 6'], ['top', 'Top'], ...(m.side.L.notches.length ? [['notch', 'A Gola notch']] : [])];
  return `${views.map(([k, l]) => `<button type="button" class="vb" data-view="${k}" aria-pressed="${S.view === k}">${l}</button>`).join('')}${S.view === 'section' ? `<label class="small">cut at <b>${S.cut}</b> mm <input type="range" data-r="cut" min="40" max="${m.H - 30}" step="2" value="${S.cut}" style="width:140px"></label>` : ''}`;
}

function legend(m) {
  const used = new Set([...m.side.L.holes, ...m.side.R.holes, ...m.holes].map((h) => h.purpose));
  return Object.entries(HOLE_COLOURS).filter(([k]) => used.has(k)).map(([k, c]) => `<span><i style="background:${c}"></i>${ESC(HOLE_WORDS[k] ?? k)}</span>`).join('');
}

function info(m) {
  const A = analysisFor(S.runner, S.H), st = A.strategies.find((x) => x.key === strategyKey());
  const cell = A.empty ? null : st?.cells.find((c) => c.layout === m.label && c.opening === m.opening && (c.hand === S.hand || !m.doors.some((d) => d.w >= m.IW - 4)) && c.inside === S.inside);
  const atDefault = S.carcass === RULES.board.carcass && S.back === RULES.board.back;
  const pat = cell && atDefault ? `<p>Left side <span class="pat">${cell.L}</span> · right side <span class="pat">${cell.R}</span>, of <b>${num(st.panels)}</b> different side panels when every configuration homes chose is drilled <b>${ESC(st.label.toLowerCase())}</b> (${num(A.configs)} configurations). The letters run from the most homes down.</p>`
    : `<p class="small muted">This configuration is outside the set the analysis counts (it counts the catalogue's layouts, nothing inside a shutter, the ${RULES.board.carcass} mm box).</p>`;
  const per = (s) => { const c = {}; for (const h of m.side[s].holes) c[h.purpose] = (c[h.purpose] ?? 0) + 1; return Object.entries(c).map(([k, n]) => `${n} ${HOLE_WORDS[k] ?? k}`).join(', '); };
  const shifts = m.shifts.length ? `<h3>On the 32 mm grid</h3><table><thead><tr><th>What</th><th class="n">Wanted</th><th class="n">Grid</th><th class="n">Moves</th></tr></thead><tbody>${m.shifts.map((s) => `<tr><td class="small">${ESC(s.what.replace(/, hinge at \d+/, ', hinge'))}${s.lower ? ' <span class="flag">box side lowered</span>' : ''}${s.fit === false ? ' <span class="flag">no grid line fits</span>' : ''}</td><td class="n">${num(s.wanted)}</td><td class="n">${num(s.at)}</td><td class="n">${s.shift > 0 ? '+' : ''}${s.shift}</td></tr>`).join('')}</tbody></table><p class="small muted">A runner moves with its drawer box; the front's fixing is drilled to suit, so the fronts sit where they did. A hinge moves its cup in the door the same way. The grid's first line is ${Math.min(...m.side.L.holes.filter((h) => h.purpose === 'line bore').map((h) => h.v))} mm up${S.mirror ? ', as far from the top as from the bottom' : ', placed to fit the most homes\' hinges and runners as they are'}.</p>` : '';
  return `<h3>${ESC(m.label)} · ${ESC(m.opening)} · ${num(m.W)} mm</h3>
    <dl class="kv"><dt>Box</dt><dd>${m.W} × ${m.H} × ${m.D} mm, ${m.t} mm sides, bottom and rails, a ${m.tb} mm back in a ${RULES.back.groove.width} × ${RULES.back.groove.depth} mm groove</dd>
      <dt>Fronts</dt><dd>${m.fronts.map((f) => `${f.kind === 'door' ? `door ${f.h}` : `drawer ${f.h}`}`).join(', ')} mm high</dd>
      ${m.doors.length ? `<dt>Hinges</dt><dd>${m.doors.map((d) => `${d.hinges.length} on the ${d.hinge === 'L' ? 'left' : 'right'}, at ${d.hinges.map(num).join(' and ')} mm`).join('; ')}</dd>` : ''}
      ${m.drawers.length ? `<dt>Runners</dt><dd>${ESC(RULES.runner.systems[m.runner].label)}: rows at ${m.drawers.map((d) => num(d.row)).sort((a, b) => a - b).join(', ')} mm</dd>` : ''}
      ${m.channels.length ? `<dt>Gola</dt><dd>${m.channels.map((c) => `${c.kind} channel ${num(c.y0)} to ${num(c.y1)}`).join(', ')}${m.side.L.notches.length ? '; the sides notched where each passes' : '; fitted between the sides'}</dd>` : ''}
      <dt>Left side</dt><dd>${per('L')}</dd><dt>Right side</dt><dd>${per('R')}</dd></dl>
    ${pat}
    <div class="sheets"><div class="sheet">${sideSheet(m.side.L, { H: m.H, D: m.D, side: 'L', letter: cell && atDefault ? cell.L : '', px: 250 })}</div><div class="sheet">${sideSheet(m.side.R, { H: m.H, D: m.D, side: 'R', letter: cell && atDefault ? cell.R : '', px: 250 })}</div></div>
    <p class="small muted">Each side as seen from inside the box. Hover a hole for where it is. Joint holes are where the bottom and rails meet the side; the rest come from the fronts.</p>
    ${m.notes.map((n) => `<div class="note">${ESC(n)}</div>`).join('')}
    ${shifts}
    <h3>The back corner, in plan</h3><div class="detail">${sectionDetail({ t: m.t, tb: m.tb, groove: RULES.back.groove, skin: RULES.finish.skin })}</div>
    <p class="small muted">Board make-up as drawn: a ${RULES.finish.skin} mm decor skin on each face (assumed), the box's front edges banded ${RULES.finish.edgeBand} mm. Hole positions are SKU Creator V2's typical System 32 positions, not a CID: check before machining.</p>`;
}

function paint(rebuild = true, camera = null) {
  const L = layout();
  if (!L.openings[S.opening]) S.opening = Object.keys(L.openings)[0];
  MODEL = buildUnit(L, cfg());
  $('#ctl').innerHTML = controls(MODEL); $('#viewbar').innerHTML = viewbar(MODEL); $('#legend').innerHTML = legend(MODEL); $('#info').innerHTML = info(MODEL);
  VIEW.update(MODEL, { ...S, skin: RULES.finish.skin, band: RULES.finish.edgeBand, member: (sys) => RULES.runner.systems[sys].member }, { rebuild, camera });
  wire();
}

function wire() {
  for (const b of document.querySelectorAll('.lay')) b.onclick = () => { S.li = Number(b.dataset.li); const op = layout().openings[S.opening] ?? Object.values(layout().openings)[0]; if (op.refW) S.W = op.refW; paint(); };
  for (const g of document.querySelectorAll('.seg[data-k]')) g.onclick = (e) => { const b = e.target.closest('button'); if (!b || b.disabled) return; const k = g.dataset.k, v = b.dataset.v; S[k] = v === 'true' ? true : v === 'false' ? false : /^\d+$/.test(v) ? Number(v) : v; paint(); };
  for (const c of document.querySelectorAll('[data-c]')) c.onchange = () => { S[c.dataset.c] = c.checked; paint(); };
  for (const r of document.querySelectorAll('[data-r]')) r.oninput = () => {
    const k = r.dataset.r; S[k] = Number(r.value);
    if (k === 'explode' || k === 'open') { VIEW.update(MODEL, { ...S, skin: RULES.finish.skin, band: RULES.finish.edgeBand, member: (sys) => RULES.runner.systems[sys].member }, { rebuild: false }); return; }
    if (k === 'cut') { VIEW.update(MODEL, { ...S, skin: RULES.finish.skin, band: RULES.finish.edgeBand, member: (sys) => RULES.runner.systems[sys].member }, { rebuild: true, camera: 'section' }); r.previousElementSibling.textContent = r.value; return; }
    clearTimeout(r.t); r.t = setTimeout(() => paint(), 60);
  };
  for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => { S.view = b.dataset.view; paint(true, S.view); };
}

// the export's hook (scripts/export.mjs): any configuration, any view, as a photo
const START = { ...S };
window.Lab = {
  layouts: () => CAT.layouts.map((L) => ({ label: L.label, openings: Object.keys(L.openings) })),
  async snap(state = {}, { w = 900, h = 680 } = {}) {
    Object.keys(S).forEach((k) => { S[k] = START[k]; }); Object.assign(S, state);
    const i = CAT.layouts.findIndex((L) => L.label === state.layout); if (i >= 0) S.li = i;
    const op = layout().openings[S.opening] ?? Object.values(layout().openings)[0]; if (!state.W && op?.refW) S.W = op.refW;
    paint(true, S.view);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return VIEW.snap(w, h);
  },
};

main().then(() => { window.Lab.ready = true; });
