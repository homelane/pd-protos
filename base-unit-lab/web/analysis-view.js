// Base Unit Lab: can one box make them all? The analysis (src/analysis.mjs) laid out: the answer first, then each way of
// drilling the side panels and how many different panels it needs, which configurations share each panel (a cell opens
// the unit in 3D), the panels themselves, how line boring fits each drawer and hinge, what else in the box changes, and
// the box's place among every kitchen base unit homes chose.
import { sideSheet } from '/sheets.js';

const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
const pc = (a, b) => `${((100 * a) / Math.max(1, b)).toFixed(a / b >= 0.1 ? 0 : 1)}%`;
const V = { runner: 'doublewall', st: 'order' };

export function renderSystem(el, ctx) {
  const { CAT, RULES, SOURCES, sourced, analysisFor, buildUnit, open } = ctx;
  const A = analysisFor(V.runner), S = Object.fromEntries(A.strategies.map((s) => [s.key, s]));
  const cov = CAT.coverage, best = S.one, order = S.order, F = A.fitOne;
  const sys = RULES.runner.systems[V.runner];
  const panelSheet = (st, P, px = 150) => {
    const s = P.sample, u = buildUnit(CAT.layouts.find((L) => L.label === s.layout), { opening: s.opening, hand: s.hand, inside: s.inside, runner: V.runner, origin: A.origin, ...stratCfg(st.key, RULES) });
    return sideSheet(u.side[s.side], { H: u.H, D: u.D, side: s.side, px, title: `Panel ${P.letter}, as the ${s.side === 'L' ? 'left' : 'right'} side`, rows: px > 120 });
  };
  const sens = A.sensitivity.find((x) => x.key === 'all');
  const tightest = A.fitOne.rows.filter((r) => r.clear != null).sort((a, b) => a.clear - b.clear)[0];
  el.innerHTML = `<h2>Can one box and a set of rules make every standard base unit we sell?</h2>
    <div class="lead"><p><b>${F.unfit.length ? `Not yet: ${num(F.unfit.length)} configurations have a drawer no grid line fits.` : best.panels === 1 ? 'Yes, height by height: at each height the box is sold at, one side panel, line-bored on a 32 mm grid, makes every configuration homes chose there.' : `Nearly: line-bored, ${num(best.panels)} side panels make every configuration.`}</b> At ${num(CAT.H)} mm high, the height ${Math.round((100 * CAT.sold.heights[0][1]) / CAT.sold.pieces)}% of the box's pieces are made at, drilled as each unit needs it, as today, the ${num(A.configs)} configurations homes chose on the standard box need <b>${num(order.panels)}</b> different side panels (a left and a right side are different panels unless one turned top to bottom is the other). Line-bored on one grid, <b>${num(S.line.panels)}</b>, told apart by the Gola notches and by left and right. With no notches and the front rail in one place, <b>${num(S['line++'].panels)}</b>: a left and a right. With the grid and the joints mirrored top to bottom, <b>${num(best.panels)}</b> for both sides. Every other height is a panel of its own: the ${A.heights.length} heights that carry 1% or more of the pieces need ${num(A.heights.reduce((a, h) => a + (h.order ?? 0), 0))} side panels today, ${num(A.heights.reduce((a, h) => a + (h.one ?? 0), 0))} on these rules.</p>
      <ul>
        <li>Width does not change the side panel, except where a door is over ${RULES.hinge.wideOver} mm wide and takes one more hinge (${A.widths.changed ? A.widths.where.map(ESC).join('; ') : 'none in the catalogue'}); on the grid that needs no other panel.</li>
        <li>The rest of the box is one drilling each at every width: the bottom (${A.rest.bottom}), the front rail (${A.rest.railF}), the rear rail (${A.rest.railR}), the back (${A.rest.back}). They are cut to width; nothing else about them changes.</li>
        <li>On the one panel's grid (from ${num(F.origin)} mm up, every 32 mm), every hinge and runner of every layout finds a line: the most any one moves is <b>${F.max} mm</b>; ${F.unfit.length ? `<span class="flag">${F.unfit.length} configurations have a drawer no line fits</span>` : 'every drawer box still clears the bottom, the box below and above, the rail and any channel'}${F.lowered.length ? (() => { const ls = [...new Set(F.lowered.map((r) => `${r.layout}, ${r.opening}`))]; return ` (${ls.length} configuration${ls.length === 1 ? '' : 's'} with a drawer box one side height lower: ${ls.map(ESC).join('; ')})`; })() : ''}${tightest ? `; the tightest gap left is ${num(tightest.clear)} mm (${ESC(tightest.layout)}, ${ESC(tightest.opening)})` : ''}. Each front's fixing and each hinge cup is drilled to suit, so the fronts sit where they do today.</li>
        <li>The variety moves to the fronts, which are made to order anyway: ${Object.entries(A.fronts).map(([op, hs]) => `${ESC(op)} ${hs.length} front heights`).join(', ')}.</li>
        <li>With every drawer system and every inside for a shutter (nothing, a fixed shelf, shelf pins): ${num(sens.order)} panels drilled as needed, ${num(sens.one)} as one line-bored panel for both sides. A fixed shelf brings its own joint at its own height, a panel for each; on shelf pins it adds none.</li>
        <li>The standard box carries ${pc(cov.standardPieces, cov.pieces)} of the kitchen base pieces homes took to R2P last year. The same two sides with a choice of top, bottom and back carry ${pc(cov.familyPieces, cov.pieces)}; the rest are L corners, frame-and-shutter units and specials.</li>
      </ul></div>
    <div class="cards">${A.strategies.map((s) => `<div class="card${s.key === 'one' ? ' on' : ''}"><b>${num(s.panels)}</b><span>side panels: ${ESC(s.label.toLowerCase())}</span></div>`).join('')}</div>
    <div class="row"><span class="small"><b>Drawers on</b></span><div class="seg" data-a="runner">${Object.entries(RULES.runner.systems).map(([k, v]) => `<button type="button" data-v="${k}" aria-pressed="${V.runner === k}">${ESC(v.short)}</button>`).join('')}</div><span class="small muted">${ESC(sys.label)}: the runner row ${sys.row === 'box' ? 'at the middle of the drawer box\'s side' : `${sys.above} mm above the front's bottom edge`} (${ESC(SOURCES[sys.src])}).</span></div>

    <h3>Every height the box is sold at</h3>
    <p class="small muted">A side panel is fixed by its height and depth: each height is a panel of its own. ${num(CAT.D)} mm deep for ${Math.round((100 * CAT.sold.depths[0][1]) / CAT.sold.pieces)}% of the box's pieces; the heights below carry 1% or more of them. In System 32 a carcass is sized so the top and bottom joints are a whole number of 32 mm apart and lie on the line-boring grid: with a ${RULES.board.carcass} mm board that is a height of 656, 688, 720 or 752 mm, none of which the box is sold at.</p>
    <div class="tw"><table><thead><tr><th class="n">Height</th><th class="n">Share of pieces</th><th class="n">Configurations</th><th class="n">Side panels as today</th><th class="n">On the one-panel rules</th><th class="n">Most a hinge or runner moves</th><th class="n">Joints apart</th></tr></thead><tbody>
      ${A.heights.map((h) => `<tr class="${h.H === CAT.H ? 'best' : ''}"><td class="n"><b>${num(h.H)} mm</b></td><td class="n">${Math.round(h.share * 100)}%</td><td class="n">${num(h.configs)}</td><td class="n">${num(h.order)}</td><td class="n">${num(h.one)}${h.unfit ? ` <span class="flag">${h.unfit} unfit</span>` : ''}</td><td class="n">${num(h.max)} mm</td><td class="n">${num(h.between)} mm${h.joints ? ' <span class="ok">on the grid</span>' : ''}</td></tr>`).join('')}
      <tr><td class="n"><b>Together</b></td><td class="n">${Math.round(A.heights.reduce((a, h) => a + h.share, 0) * 100)}%</td><td></td><td class="n"><b>${num(A.heights.reduce((a, h) => a + (h.order ?? 0), 0))}</b></td><td class="n"><b>${num(A.heights.reduce((a, h) => a + (h.one ?? 0), 0))}</b></td><td></td><td></td></tr>
    </tbody></table></div>
    <p class="small muted">The rest of the box's pieces (${Math.round((1 - A.heights.reduce((a, h) => a + h.share, 0)) * 100)}%) are made at ${num(CAT.sold.heights.length - A.heights.length)} other heights, each a panel of its own.</p>

    <h3>Each way of drilling the side panels, at ${num(CAT.H)} mm</h3>
    <div class="tw"><table><thead><tr><th>Drilling</th><th>What it means</th><th class="n">Side panels</th><th class="n">Drillings</th><th class="n">Cuts</th><th class="n">Holes a side</th></tr></thead><tbody>
      ${A.strategies.map((s) => `<tr class="${s.key === 'one' ? 'best' : ''}"><td><b>${ESC(s.label)}</b></td><td class="small">${ESC(s.says)}</td><td class="n"><b>${num(s.panels)}</b></td><td class="n">${num(s.drillParts)}</td><td class="n">${num(s.cuts)}</td><td class="n">${num(s.holes.min)} to ${num(s.holes.max)}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="small muted">A side panel is a drilling and a cut together, read as it sits on the left. A board is drilled on one face and banded on its front edge, so it serves the right side only turned top to bottom: a left and a right side with mirror-image drilling are two panels, unless the drilling reads the same turned over. Cuts: the groove for the back (on every panel) and a notch wherever a Gola channel passes.</p>

    <h3>Which panel each configuration takes</h3>
    <div class="row"><span class="small"><b>Drilled</b></span><div class="seg" data-a="st">${A.strategies.map((s) => `<button type="button" data-v="${s.key}" aria-pressed="${V.st === s.key}">${ESC(s.label)}</button>`).join('')}</div></div>
    ${matrix(A, S[V.st], CAT)}
    <h3>The ${num(S[V.st].panels)} side panels, drilled ${ESC(S[V.st].label.toLowerCase())}</h3>
    <div class="gal">${S[V.st].list.map((P) => `<div class="sheet">${panelSheet(S[V.st], P, 150)}<b>Panel ${P.letter}</b> <span class="small muted">${num(P.homes)} homes · ${num(P.holes)} holes${P.notches ? ` · ${P.notches} notches` : ''}${P.uses.some((x) => / · left/.test(x)) && P.uses.some((x) => / · right/.test(x)) ? ' · both sides' : ''}</span><div class="small">${P.uses.slice(0, 4).map(ESC).join('<br>')}${P.uses.length > 4 ? `<br><span class="muted">and ${P.uses.length - 4} more</span>` : ''}</div></div>`).join('')}</div>

    <h3>The one panel's grid: where each hinge and runner lands</h3>
    <p class="small muted">The grid: 5 mm holes every 32 mm, in rows ${RULES.system32.rows.join(', ')} mm from the front and ${RULES.system32.rearRow} mm from the back, from ${num(F.origin)} mm up to ${num(RULES.box.H - F.origin)} mm, the same from the top as from the bottom. (A grid placed for the most holes as they are today, from ${A.origin} mm, moves them at most ${A.fit.max} mm, but is not the same turned over.) Each runner takes the nearest line where its drawer box still clears the bottom, the box below and above, the top rail and any Gola channel; each hinge plate the nearest line, its cup drilled in the door to suit.</p>
    <div class="tw"><table><thead><tr><th>Configuration</th><th class="n">Homes</th><th>Runners and hinges: wanted → grid line (moves)</th><th class="n">Most</th><th class="n">Tightest box clearance</th></tr></thead><tbody>
      ${F.rows.map((r) => `<tr><td>${ESC(r.layout)} · ${ESC(r.opening)}${r.hand === 'R' ? ' · hinged right' : ''}</td><td class="n">${num(r.homes)}</td><td class="small">${r.shifts.map((s) => `${ESC(s.what.replace(/, hinge at \d+/, ' hinge').replace(/, runner/, ''))}: ${num(s.wanted)} → ${s.at == null ? '<span class="flag">none</span>' : num(s.at)} (${s.shift > 0 ? '+' : ''}${s.shift ?? ''})${s.lower ? ' <span class="flag">box side lowered</span>' : ''}`).join('<br>')}</td><td class="n">${num(r.max)} mm</td><td class="n">${r.clear == null ? '' : `${num(r.clear)} mm`}</td></tr>`).join('')}
    </tbody></table></div>

    <h3>Every drawer system, every inside</h3>
    <div class="tw"><table><thead><tr><th>Configurations counted</th><th class="n">Configurations</th>${A.strategies.map((s) => `<th class="n">${ESC(s.label)}</th>`).join('')}</tr></thead><tbody>
      ${A.sensitivity.map((x) => `<tr><td>${ESC(x.what)}</td><td class="n">${num(x.configs)}</td>${A.strategies.map((s) => `<td class="n">${num(x[s.key])}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>

    <h3>The standard box among every kitchen base unit</h3>
    <p class="small">${num(cov.homes)} homes took a kitchen base unit to R2P last year, ${num(cov.pieces)} pieces. The standard box carries ${num(cov.standardPieces)} pieces (${pc(cov.standardPieces, cov.pieces)}); with its family (the same two sides, a choice of top, bottom and back) ${num(cov.familyPieces)} (${pc(cov.familyPieces, cov.pieces)}), and the family serves ${num(cov.family)} homes (${pc(cov.family, cov.homes)}) with every base unit they had. A home almost always has a sink or a hob, so the standard box alone serves ${num(cov.standardAlone)} homes in full.</p>
    <div class="tw"><table><thead><tr><th>Carcass type</th><th class="n">Codes</th><th class="n">Pieces</th><th class="n">Homes</th><th>What would make it the standard box</th></tr></thead><tbody>
      ${cov.types.filter((t) => t.pieces).map((t) => `<tr class="${t.standard ? 'best' : ''}"><td><b>${ESC(t.id)}</b> ${ESC(t.name)}</td><td class="n">${num(t.codes)}</td><td class="n">${num(t.pieces)}</td><td class="n">${num(t.homes.all)}</td><td class="small">${t.standard ? 'It is the standard box' : `${t.family ? '<span class="ok">same sides:</span> ' : '<span class="flag">another box:</span> '}${t.changes.map(ESC).join('; ')}`}</td></tr>`).join('')}
    </tbody></table></div>

    <details class="more"><summary>What the numbers rest on</summary>
      <ul class="small">${Object.entries(SOURCES).map(([k, v]) => `<li><b>${ESC(k)}</b>: ${ESC(v)}</li>`).join('')}</ul>
      <p class="small"><b>Assumed</b> (a typical figure until the factory and the hardware makers give theirs): ${sourced(RULES).filter(([, , s]) => s === 'assumed').map(([p, v]) => `${ESC(p)} ${ESC(Array.isArray(v) ? v.join('/') : v)}`).join(' · ')}</p>
      <p class="small">The fronts are Nucleus's own formulas, from each layout's most used unit in each opening, worked out at the height the box is sold at most (${num(CAT.H)} mm, ${Math.round((100 * CAT.sold.heights[0][1]) / CAT.sold.pieces)}% of its pieces); homes are those that reached R2P in the last year (${ESC(CAT.rule)}). The analysis counts layouts homes chose with nothing inside a shutter; the table above adds the rest. Drilling positions are SKU Creator V2's typical System 32 positions, not a CID or a hardware maker's template.</p>
    </details>`;
  el.querySelectorAll('.seg[data-a]').forEach((g) => { g.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; V[g.dataset.a] = b.dataset.v; renderSystem(el, ctx); }; });
  el.querySelectorAll('td.cell').forEach((td) => { td.onclick = () => open({ ...JSON.parse(td.dataset.c), runner: V.runner, strategy: stratCfg(V.st, RULES) }); });
}

function stratCfg(key, RULES) {
  return { order: { drilling: 'order' }, both: { drilling: 'both' }, line: { drilling: 'line' }, 'line+': { drilling: 'line', golaNotch: false }, 'line++': { drilling: 'line', golaNotch: false, railBack: RULES.gola.top.depth }, one: { drilling: 'line', golaNotch: false, railBack: RULES.gola.top.depth, mirror: true } }[key];
}

function matrix(A, st, CAT) {
  const ops = ['Handle', 'G-profile', 'Gola'], rows = CAT.layouts.filter((L) => st.cells.some((c) => c.layout === L.label));
  const cellOf = (L, op) => st.cells.filter((c) => c.layout === L.label && c.opening === op);
  return `<div class="tw"><table><thead><tr><th>Front layout</th><th class="n">Homes</th>${ops.map((o) => `<th>${o}</th>`).join('')}</tr></thead><tbody>
    ${rows.map((L) => `<tr><td>${ESC(L.label)}</td><td class="n">${num(L.homes.all)}</td>${ops.map((op) => { const cs = cellOf(L, op); if (!cs.length) return '<td class="muted small">not made</td>'; return `<td class="cell" data-c='${ESC(JSON.stringify({ layout: L.label, opening: op, hand: cs[0].hand, inside: cs[0].inside }))}' title="Open in 3D">${cs.map((c) => `<span class="pat">${c.L}</span> <span class="pat">${c.R}</span>${cs.length > 1 ? ` <span class="small muted">${c.hand === 'L' ? 'hinged left' : 'hinged right'}</span>` : ''}`).join('<br>')}</td>`; }).join('')}</tr>`).join('')}
  </tbody></table></div><p class="small muted">Each cell: the left side's panel, then the right side's. Click one to see it in 3D.</p>`;
}
