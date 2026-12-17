// Base Unit Lab: the export for the team to verify (PD: "export the entire data of how many units this is, along with
// some photos of them and reference text and notes, so that I can send it to the team to verify and check").
// Writes .data/export/: a report (base-unit-lab.html and .pdf: the context, the answer, what the team should check, then
// every configuration with its photos and drilling, every side panel, the one panel, the box, the rulebook and the
// sources) and the data (base-unit-lab.xlsx, through scripts/export-xlsx.py). The photos are taken from the lab's own
// page in a headless Chrome on this Mac (Protos' tools/release/chrome.mjs); the lab's server is started here on a free
// 127.0.0.1 port and stopped after. Homes, pieces, codes and sizes only: no cost or price.
//   npm run export
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { launch, hasChrome } from '../../tools/release/chrome.mjs';
import { server } from '../src/server.mjs';
import { RULES, SOURCES, sourced } from '../src/rules.mjs';
import { buildUnit } from '../src/unit.mjs';
import { analyse, STRATEGIES } from '../src/analysis.mjs';
import { sideSheet, sectionDetail, HOLE_WORDS } from '../web/sheets.js';

const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, '.data', 'export');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
const pc = (a, b) => `${Math.round((100 * a) / Math.max(1, b))}%`;

const CAT = JSON.parse(fs.readFileSync(path.join(ROOT, '.data', 'catalogue.json'), 'utf8'));
const A = analyse(CAT);
const S = Object.fromEntries(A.strategies.map((s) => [s.key, s]));
const CFG = Object.fromEntries(STRATEGIES.map((s) => [s.key, s.cfg]));
const layoutOf = (label) => CAT.layouts.find((L) => L.label === label);
// every configuration counted, and the layouts and openings photographed (a door alone photographed hinged left)
const confs = S.order.cells.map((c) => ({ ...c, letters: Object.fromEntries(A.strategies.map((s) => { const x = s.cells.find((y) => y.layout === c.layout && y.opening === c.opening && y.hand === c.hand); return [s.key, x ? [x.L, x.R] : null]; })) }));
const shots = [...new Map(confs.map((c) => [`${c.layout}|${c.opening}`, c])).values()];

// ---------- the photos
async function photos() {
  if (!hasChrome()) throw new Error('Google Chrome is not installed in /Applications');
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'base-unit-lab-export-'));
  const page = await launch({ profile, width: 1400, height: 900 });
  const out = {};
  try {
    await page.go(url);
    if (!(await page.until('!!(window.Lab && window.Lab.ready)', { timeoutMs: 60000 }))) throw new Error('the lab page did not load');
    const snap = async (key, state, size = { w: 900, h: 680 }) => { out[key] = await page.eval(`window.Lab.snap(${JSON.stringify(state)}, ${JSON.stringify(size)})`, { timeoutMs: 60000 }); };
    await snap('structure', { layout: '1 shutter', opening: 'Handle', fronts: false, view: 'corner' });
    await snap('section', { layout: '1 shutter', opening: 'Handle', view: 'section', cut: 300 });
    await snap('apart', { layout: '3 drawers, graduated', opening: 'Handle', explode: 0.75, view: 'corner' });
    await snap('onepanel', { layout: '3 drawers, graduated', opening: 'Handle', drilling: 'line', golaNotch: false, railOne: true, mirror: true, view: 'left' });
    await snap('asneeded', { layout: '3 drawers, graduated', opening: 'Handle', view: 'left' });
    await snap('golanotch', { layout: '3 drawers, graduated', opening: 'Gola', view: 'notch' });
    for (const c of shots) {
      const k = `${c.layout}|${c.opening}`;
      await snap(`${k}|closed`, { layout: c.layout, opening: c.opening, view: 'corner' }, { w: 720, h: 560 });
      await snap(`${k}|open`, { layout: c.layout, opening: c.opening, view: 'corner', open: 0.6 }, { w: 720, h: 560 });
    }
    if (page.errors?.length) console.log(JSON.stringify({ pageErrors: page.errors.slice(0, 5) }));
  } finally { await page.close(); fs.rmSync(profile, { recursive: true, force: true }); server.close(); }
  return out;
}

// ---------- the report
function report(P) {
  const one = S.one, order = S.order, F = A.fitOne, cov = CAT.coverage;
  const sens = A.sensitivity.find((x) => x.key === 'all');
  const lowered = [...new Set(F.lowered.map((r) => `${r.layout}, ${r.opening}`))];
  const tight = F.rows.filter((r) => r.clear != null).sort((a, b) => a.clear - b.clear)[0];
  const img = (k, cls = '') => (P[k] ? `<img class="${cls}" src="${P[k]}" alt="">` : '');
  const unitFor = (c, key) => buildUnit(layoutOf(c.layout), { opening: c.opening, hand: c.hand, runner: A.runner, origin: A.origin, ...CFG[key] });
  const sheetOf = (st, Pn, px) => { const s = Pn.sample, u = buildUnit(layoutOf(s.layout), { opening: s.opening, hand: s.hand, inside: s.inside, runner: A.runner, origin: A.origin, ...CFG[st] }); return sideSheet(u.side[s.side], { H: u.H, D: u.D, side: s.side, px, title: `Panel ${Pn.letter}, as the ${s.side === 'L' ? 'left' : 'right'} side` }); };
  // the layouts made at the box's height; those made only at other heights (a skirting drawer under the box, two bays) after
  const atH = (o) => o?.homes?.all && (o.heights ?? []).some(([h]) => h === A.H);
  const here = CAT.layouts.filter((L) => L.homes.all && Object.values(L.openings).some(atH)), other = CAT.layouts.filter((L) => L.homes.all && !here.includes(L));
  const layoutsTable = `<table><thead><tr><th>Front layout</th><th class="n">Homes</th><th>Handle</th><th>G-profile</th><th>Gola</th></tr></thead><tbody>${here.map((L) => `<tr><td>${ESC(L.label)}</td><td class="n">${num(L.homes.all)}</td>${['Handle', 'G-profile', 'Gola'].map((op) => { const o = L.openings[op]; return `<td>${atH(o) ? `${ESC(o.code)} <span class="m">(${num(o.homes.all)})</span>` : '<span class="m">not made at this height</span>'}</td>`; }).join('')}</tr>`).join('')}</tbody></table>
  ${other.length ? `<p class="m">Made only at other heights, so not in the ${num(A.H)} mm count: ${other.map((L) => `${ESC(L.label)} (${num(L.homes.all)} home${L.homes.all === 1 ? "" : "s"}, ${[...new Set(Object.values(L.openings).flatMap((o) => (o.heights ?? []).slice(0, 1).map(([h]) => h)))].join(' or ')} mm)`).join('; ')}.</p>` : ''}`;
  const strategyTable = `<table><thead><tr><th>How the side panels are drilled</th><th>What it means</th><th class="n">Side panels</th><th class="n">Holes a side</th></tr></thead><tbody>${A.strategies.map((s) => `<tr class="${s.key === 'one' ? 'best' : ''}"><td><b>${ESC(s.label)}</b></td><td>${ESC(s.says)}</td><td class="n"><b>${num(s.panels)}</b></td><td class="n">${num(s.holes.min)} to ${num(s.holes.max)}</td></tr>`).join('')}</tbody></table>`;
  const confBlock = (c) => {
    const L = layoutOf(c.layout), o = L.openings[c.opening], uo = unitFor(c, 'order'), k = `${c.layout}|${c.opening}`;
    const hands = confs.filter((x) => x.layout === c.layout && x.opening === c.opening);
    const fit = F.rows.filter((r) => r.layout === c.layout && r.opening === c.opening);
    return `<section class="conf"><h3>${ESC(c.layout)} · ${ESC(c.opening)}</h3>
      <div class="pair">${img(`${k}|closed`)}${img(`${k}|open`)}<div>${sideSheet(uo.side.L, { H: uo.H, D: uo.D, side: 'L', px: 150, title: `Left side · ${hands[0].letters.order[0]}` })}</div><div>${sideSheet(uo.side.R, { H: uo.H, D: uo.D, side: 'R', px: 150, title: `Right side · ${hands[0].letters.order[1]}` })}</div></div>
      <table class="facts"><tbody>
        <tr><th>Follows</th><td>${ESC(o.code)}, its fronts as Nucleus writes them, at ${num(A.H)} mm high; made ${o.w ? `${num(o.w[0])} to ${num(o.w[1])} mm wide` : ''} in ${num(o.codes)} code${o.codes === 1 ? '' : 's'}</td></tr>
        <tr><th>Homes</th><td>${num(o.homes.all)} that reached R2P last year (HomeLane ${num(o.homes.HL)}, DesignCafe ${num(o.homes.DC)}); ${num(o.pieces)} pieces</td></tr>
        <tr><th>Fronts</th><td>${uo.fronts.map((f) => `${f.kind} ${f.h} mm`).join(', ')}${uo.channels.length ? `; Gola ${uo.channels.map((x) => `${x.kind} channel ${x.y0} to ${x.y1}`).join(', ')}` : ''}</td></tr>
        ${uo.doors.length ? `<tr><th>Hinges</th><td>${uo.doors.map((d) => `${d.hinges.length} a door, plates at ${d.hinges.map((v) => `${v - 16} and ${v + 16}`).join('; ')} mm up`).join(' · ')}</td></tr>` : ''}
        ${uo.drawers.length ? `<tr><th>Runner rows</th><td>${uo.drawers.map((d) => d.row).sort((a, b) => a - b).join(', ')} mm up (double-wall drawers)</td></tr>` : ''}
        <tr><th>Side panels as today</th><td>${hands.map((h) => `${hands.length > 1 ? (h.hand === 'L' ? 'hinged left: ' : 'hinged right: ') : ''}left <b>${h.letters.order[0]}</b>, right <b>${h.letters.order[1]}</b>`).join('; ')}</td></tr>
        <tr><th>On the one panel</th><td>${fit.map((r) => r.shifts.map((s) => `${ESC(s.what.replace(/, hinge at \d+/, ' hinge').replace(/, runner/, ' runner'))} ${s.wanted} to ${s.at} (${s.shift > 0 ? '+' : ''}${s.shift})${s.lower ? ', box one size lower' : ''}`).join('; ')).filter(Boolean)[0] ?? 'nothing moves'}</td></tr>
      </tbody></table></section>`;
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>One box and a set of rules: the standard kitchen base unit</title><style>
    @page { size: A4; margin: 13mm 12mm; }
    * { box-sizing: border-box; } body { margin: 0; font: 10pt/1.45 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #1d2126; }
    h1 { font-size: 21pt; margin: 0 0 4pt; } h2 { font-size: 14pt; margin: 16pt 0 6pt; border-bottom: 1.5pt solid #1d2126; padding-bottom: 2pt; } h3 { font-size: 11.5pt; margin: 10pt 0 4pt; }
    p { margin: 4pt 0; } ul, ol { margin: 4pt 0; padding-left: 16pt; } li { margin: 2pt 0; }
    .ctx { border: 1pt solid #d9d3c8; background: #f6f4ef; padding: 7pt 9pt; border-radius: 5pt; font-size: 9.5pt; }
    .gov { font-size: 12.5pt; font-weight: 700; margin: 10pt 0; }
    .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6pt; margin: 8pt 0; } .cards div { border: 1pt solid #d9d3c8; border-radius: 5pt; padding: 6pt 8pt; } .cards b { display: block; font-size: 18pt; } .cards span { font-size: 8.5pt; color: #5d6570; } .cards .on { border-color: #1a7f37; background: #e3f3e7; }
    .trio { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6pt; } .trio figure, .duo figure { margin: 0; } img { width: 100%; border: 0.75pt solid #e2ded6; border-radius: 4pt; display: block; } figcaption { font-size: 8.5pt; color: #5d6570; margin-top: 2pt; }
    .duo { display: grid; grid-template-columns: 1fr 1fr; gap: 6pt; }
    table { border-collapse: collapse; width: 100%; font-size: 8.8pt; margin: 4pt 0; } th, td { border-bottom: 0.6pt solid #e2ded6; padding: 3pt 5pt; text-align: left; vertical-align: top; } th { background: #efece6; color: #3c434b; } td.n, th.n { text-align: right; white-space: nowrap; } tr.best td { background: #e3f3e7; }
    .m { color: #6b7280; } .brk { break-before: page; }
    .conf { break-inside: avoid; border-top: 1pt solid #d9d3c8; padding-top: 4pt; margin-top: 6pt; } .pair { display: grid; grid-template-columns: 1.35fr 1.35fr 1fr 1fr; gap: 5pt; align-items: start; } .pair svg { width: 100%; height: auto; }
    table.facts th { width: 26%; background: none; color: #5d6570; font-weight: 600; } table.facts td, table.facts th { padding: 2pt 4pt; }
    .sheets { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5pt; } .sheets svg { width: 100%; height: auto; }
    .gal { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6pt; } .gal > div { break-inside: avoid; border: 0.6pt solid #e2ded6; border-radius: 4pt; padding: 4pt; font-size: 7.8pt; } .gal svg { width: 100%; height: auto; }
    .detail { max-width: 62%; margin: 6pt auto; } .detail svg { width: 100%; height: auto; } .ask li { margin: 3pt 0; }
  </style></head><body>
  <h1>One box and a set of rules: the standard kitchen base unit</h1>
  <div class="ctx"><b>What this is.</b> Base Unit Lab is a working prototype Priyadeep Sinha built to test one question: can a single standard base box, with a set of rules, make every configuration we sell on it? It is not a HomeLane system. It builds the box from a rulebook, takes each front layout from the Nucleus catalogue as it is today, and counts the side panels each way of drilling needs. Hole positions are typical System 32 positions, not factory drawings: this pack is for the category, design engineering and factory teams to check.</div>
  <p class="gov">At ${num(A.H)} mm high, where ${pc(CAT.sold.heights[0][1], CAT.sold.pieces)} of the standard kitchen base unit is made, one side panel line-bored on a 32 mm grid can make all ${num(A.configs)} configurations homes chose; drilled as each unit needs it, they need ${num(order.panels)} different side panels. Each other height is a panel of its own.</p>
  <div class="trio"><figure>${img('structure')}<figcaption>The box: 16 mm sides, bottom and rails, a 6 mm back in its groove</figcaption></figure><figure>${img('apart')}<figcaption>Taken apart: the box's five boards, the drawers out whole</figcaption></figure><figure>${img('onepanel')}<figcaption>The one panel from inside: the 32 mm grid, each runner on a grid line</figcaption></figure></div>
  <div class="cards"><div><b>${num(A.configs)}</b><span>configurations homes chose: ${num(A.layouts)} front layouts, handle, G-profile and Gola, both hands for a door alone</span></div><div><b>${num(order.panels)}</b><span>side panels drilled as each unit needs it, as today</span></div><div><b>${num(S.line.panels)}</b><span>side panels line-bored on one 32 mm grid</span></div><div class="on"><b>${num(one.panels)}</b><span>side panel for both sides, with the four rules below</span></div></div>

  <h2>What we counted</h2>
  <ul>
    <li>The standard base box: two 16 mm sides, a bottom, two flat top rails and a 6 mm back in a groove; ${num(RULES.box.widthMin)} to ${num(RULES.box.widthMax)} wide, on legs. It is the box ${pc(cov.standardPieces, cov.pieces)} of kitchen base pieces taken to R2P last year were built on.</li>
    <li>At the size it is sold at most: ${num(A.H)} mm high (${pc(CAT.sold.heights[0][1], CAT.sold.pieces)} of its pieces) and ${num(A.D)} deep (${pc(CAT.sold.depths[0][1], CAT.sold.pieces)}). A side panel is fixed by its height and depth, so every other height is a panel of its own: see Every height, below.</li>
    <li>Every front layout homes chose on it last year, in each way of opening it, at the front heights Nucleus draws its most used unit. A door alone across the box is counted hinged left and hinged right.</li>
    <li>Double-wall drawers (as InnoTech) and nothing inside a shutter. Every other drawer system and inside is in the table further down.</li>
  </ul>
  ${layoutsTable}
  <p class="m">Each cell: the Nucleus code the fronts follow, and the homes that chose that layout in that opening.</p>

  <h2>Every height the box is sold at</h2>
  <p>A side panel is fixed by its height and depth, so each height the box is made at is a panel of its own. The box is ${num(A.D)} mm deep for ${pc(CAT.sold.depths[0][1], CAT.sold.pieces)} of its pieces; the heights below carry 1% or more of them.</p>
  <table><thead><tr><th class="n">Height</th><th class="n">Share of pieces</th><th class="n">Configurations</th><th class="n">Side panels as today</th><th class="n">On the one-panel rules</th><th class="n">Most a hinge or runner moves</th><th class="n">Bottom to top joint</th></tr></thead><tbody>${A.heights.map((h) => `<tr class="${h.H === A.H ? 'best' : ''}"><td class="n"><b>${num(h.H)} mm</b></td><td class="n">${pc(h.pieces, CAT.sold.pieces)}</td><td class="n">${num(h.configs)}</td><td class="n">${num(h.order)}</td><td class="n">${num(h.one)}</td><td class="n">${num(h.max)} mm</td><td class="n">${num(h.between)} mm</td></tr>`).join('')}<tr><td class="n"><b>Together</b></td><td class="n">${pc(A.heights.reduce((a, h) => a + h.pieces, 0), CAT.sold.pieces)}</td><td></td><td class="n"><b>${num(A.heights.reduce((a, h) => a + (h.order ?? 0), 0))}</b></td><td class="n"><b>${num(A.heights.reduce((a, h) => a + (h.one ?? 0), 0))}</b></td><td></td><td></td></tr></tbody></table>
  <p class="m">The rest of the pieces are made at ${num(CAT.sold.heights.length - A.heights.length)} other heights, each a panel of its own. In System 32 a carcass is sized so its bottom and top joints are a whole number of 32 mm apart and sit on the line-boring grid: with a ${RULES.board.carcass} mm board, a height of 656, 688, 720 or 752 mm. None of the heights the box is sold at does this, so on the grid the joints are drilled apart from the line boring.</p>

  <h2>The answer at ${num(A.H)} mm, by way of drilling</h2>
  ${strategyTable}
  <p class="m">A side panel is a drilling and a cut together. A board is drilled on one face and banded on its front edge, so it serves the other side only turned top to bottom: a left and a right side drilled as mirror images are two panels.</p>

  <h3>The four rules that get it to one panel</h3>
  <ol>
    <li>Line-bore every side panel on one 32 mm grid: 5 mm holes in rows ${RULES.system32.rows.join(', ')} mm from the front edge and ${RULES.system32.rearRow} mm from the back, from ${num(F.origin)} mm up to ${num(RULES.box.H - F.origin)} mm, every 32 mm.</li>
    <li>Fit the Gola channel between the sides, so no side is notched.</li>
    <li>Set the front top rail back by ${RULES.gola.top.depth} mm, the Gola channel's depth, in every box, handle and G-profile too.</li>
    <li>Put the bottom's cam-and-dowel joints where the rails' joints are, so the panel reads the same turned top to bottom and serves both sides.</li>
  </ol>
  <h3>What follows from them</h3>
  <ul>
    <li>Each hinge and runner takes the nearest grid line its drawer box clears: the most any one moves is ${F.max} mm. The hinge cup and the front's fixing are drilled to suit, so the fronts sit where they do today.</li>
    <li>${lowered.length ? `${lowered.length} Gola configurations need a drawer box one size lower: ${lowered.map(ESC).join('; ')}.` : 'No drawer box changes size.'} The tightest gap left between drawer boxes is ${num(tight?.clear)} mm.</li>
    <li>Width does not change the side panel, except a door over ${RULES.hinge.wideOver} mm wide, which takes one more hinge; on the grid that needs no other panel.</li>
    <li>The bottom, the two rails and the back are one drilling each at every width: they are only cut to size.</li>
    <li>The variety moves to the fronts, which are made to order anyway: ${Object.entries(A.fronts).map(([op, hs]) => `${op} ${hs.length} front heights`).join(', ')}.</li>
    <li>Across every drawer system and every inside for a shutter: ${num(sens.order)} side panels drilled as needed, ${num(sens.one)} on the one-panel rules. A fixed shelf brings its own joint at its own height, a panel for each; shelf pins on the grid add none.</li>
  </ul>

  <h2>What we need the team to check</h2>
  <ol class="ask">
    <li><b>Factory:</b> are the hole positions right for our drilling machines and hardware? Cam-and-bolt and dowels 37 mm in from each end of a joint, hinge plates 37 mm from the front, runner holes at 37, 261 and 485 mm. They are typical System 32 positions, not taken from a CID.</li>
    <li><b>Factory:</b> can every side panel be line-bored on the 32 mm grid, and does one panel for both sides hold with the bottom's joints moved to the rails' places?</li>
    <li><b>Hardware:</b> the runner heights for undermount and telescopic drawers, and the drawer box heights, are assumed. What are our makers' figures?</li>
    <li><b>Design engineering:</b> can the Gola channel sit between the sides, and can the front rail sit ${RULES.gola.top.depth} mm back in handle and G-profile units?</li>
    <li><b>Category:</b> are these ${num(A.layouts)} front layouts in three openings every standard base unit we need? Skirting drawers (800 mm high), blind corners and two-bay units are outside the standard box.</li>
    <li><b>Category and design:</b> is a line of 32 mm holes inside a shutter unit acceptable to the customer, bare or with caps?</li>
    <li><b>All:</b> the box at 16 mm with a 6 mm back; Nucleus builds it today at 18 mm with a 9 mm back.</li>
    <li><b>Category and factory:</b> should the box keep ${num(A.H)} mm and its other heights, or move to a height whose joints sit on the 32 mm grid (688 or 720 mm with a 16 mm board)? And should the heights it is made at be fixed to a few, since each is a side panel of its own?</li>
  </ol>

  <h2 class="brk">Every configuration</h2>
  <p>Each layout and opening homes chose: closed and opened, its two side panels as drilled today (seen from inside the box, lettered as in the next section), its fronts, hinges and runner rows, and where its hinges and runners land on the one panel's grid. The one panel is the same for every configuration; it is drawn once, in its own section.</p>
  ${shots.map(confBlock).join('')}

  <h2 class="brk">The ${num(order.panels)} side panels, drilled as each unit needs it</h2>
  <p class="m">Lettered from the most homes down. Each drawn as seen from inside the box, every hole in its purpose's colour; the dashed band is the groove for the back.</p>
  <div class="gal">${order.list.map((Pn) => `<div>${sheetOf('order', Pn, 160)}<b>${num(Pn.homes)} homes</b> · ${num(Pn.holes)} holes${Pn.notches ? ` · ${Pn.notches} notches` : ''}<br>${Pn.uses.slice(0, 5).map(ESC).join('<br>')}${Pn.uses.length > 5 ? `<br>and ${Pn.uses.length - 5} more` : ''}</div>`).join('')}</div>

  <h2 class="brk">The one panel</h2>
  <div class="duo"><figure>${img('asneeded')}<figcaption>A 3-drawer unit's left side as today</figcaption></figure><figure>${img('onepanel')}<figcaption>The same on the one panel: the grid, each runner on a line</figcaption></figure></div>
  <div class="duo"><div>${sheetOf('one', one.list[0], 300)}</div><div><p>Every side panel, left or right, of every configuration: 5 mm holes every 32 mm in rows ${RULES.system32.rows.join(', ')} mm from the front edge and ${RULES.system32.rearRow} mm from the back, from ${num(F.origin)} mm up to ${num(RULES.box.H - F.origin)} mm, with the cam-and-dowel joints at the bottom and top. It reads the same turned top to bottom, so it serves both sides.</p></div></div>
  <h3>Where each hinge and runner lands on it</h3><table><thead><tr><th>Configuration</th><th>Wanted, then the grid line (moves, mm)</th></tr></thead><tbody>${F.rows.filter((r) => r.hand === 'L').map((r) => `<tr><td>${ESC(r.layout)} · ${ESC(r.opening)}</td><td>${r.shifts.map((s) => `${s.wanted} to ${s.at} (${s.shift > 0 ? '+' : ''}${s.shift})${s.lower ? ' box lower' : ''}`).join(', ')}</td></tr>`).join('')}</tbody></table>

  <h2 class="brk">The box</h2>
  <div class="duo"><figure>${img('apart')}<figcaption>Taken apart: sides, bottom, rails, back, drawers out whole</figcaption></figure><figure>${img('golanotch')}<figcaption>A Gola channel in the notch it needs when it runs across the sides</figcaption></figure></div>
  <div class="detail">${sectionDetail({ t: RULES.board.carcass, tb: RULES.board.back, groove: RULES.back.groove, skin: RULES.finish.skin, px: 8 })}</div>
  <p class="m">Board make-up as drawn: a ${RULES.finish.skin} mm decor skin on each face of the core (assumed), the box's front edges banded ${RULES.finish.edgeBand} mm.</p>

  <h2>The standard box among every kitchen base unit</h2>
  <p>${num(cov.homes)} homes took a kitchen base unit to R2P last year, ${num(cov.pieces)} pieces. The standard box carries ${pc(cov.standardPieces, cov.pieces)}; the same two sides with a choice of top, bottom and back carry ${pc(cov.familyPieces, cov.pieces)}. The rest are L corners, frame-and-shutter units and specials.</p>
  <table><thead><tr><th>Carcass type</th><th class="n">Codes</th><th class="n">Pieces</th><th class="n">Homes</th><th>What would make it the standard box</th></tr></thead><tbody>${cov.types.filter((t) => t.pieces).map((t) => `<tr class="${t.standard ? 'best' : ''}"><td>${ESC(t.id)} ${ESC(t.name)}</td><td class="n">${num(t.codes)}</td><td class="n">${num(t.pieces)}</td><td class="n">${num(t.homes.all)}</td><td>${t.standard ? 'It is the standard box' : `${t.family ? 'Same sides: ' : 'Another box: '}${t.changes.map(ESC).join('; ')}`}</td></tr>`).join('')}</tbody></table>

  <h2>Every drawer system, every inside</h2>
  <table><thead><tr><th>Configurations counted</th><th class="n">Configurations</th>${A.strategies.map((s) => `<th class="n">${ESC(s.label)}</th>`).join('')}</tr></thead><tbody>${A.sensitivity.map((x) => `<tr><td>${ESC(x.what)}</td><td class="n">${num(x.configs)}</td>${A.strategies.map((s) => `<td class="n">${num(x[s.key])}</td>`).join('')}</tr>`).join('')}</tbody></table>

  <h2 class="brk">The rulebook</h2>
  <p class="m">Every number the box is built and drilled with, and where it comes from.</p>
  <table><thead><tr><th>Rule</th><th>Value</th><th>Source</th></tr></thead><tbody>${sourced(RULES).map(([p, v, s]) => `<tr><td>${ESC(p)}</td><td>${ESC(Array.isArray(v) ? JSON.stringify(v) : v)}</td><td>${ESC(s)}</td></tr>`).join('')}</tbody></table>

  <h2>Sources</h2>
  <ul>
    <li>The front layouts and their fronts: the Nucleus catalogue's own formulas for each layout's most used unit (read with SKU Creator V2's reader, a prototype), worked out at each height.</li>
    <li>The sizes the box is sold at: the width, depth and height on each R2P quote's line (Project Atom).</li>
    <li>Homes and pieces: the homes that reached R2P in the last 12 months, read from their R2P quotes (Project Atom, a prototype); a home counted once in each layout.</li>
    <li>The carcass types: Project Atom's reading of each unit's box from its Nucleus panels.</li>
    <li>Hole positions: SKU Creator V2's drilling rules (a prototype), typical System 32 and cam-and-dowel conventions, not a CID or a hardware maker's template.</li>
    ${Object.entries(SOURCES).map(([k, v]) => `<li><b>${ESC(k)}</b> in the rulebook: ${ESC(v)}</li>`).join('')}
  </ul>
  </body></html>`;
}

// ---------- the data, for the workbook
function data() {
  const holesOf = (st, Pn) => { const s = Pn.sample, u = buildUnit(layoutOf(s.layout), { opening: s.opening, hand: s.hand, inside: s.inside, runner: A.runner, origin: A.origin, ...CFG[st] }); return u.side[s.side].holes.map((h) => ({ Panel: Pn.letter, 'Fitted on': s.side === 'L' ? 'the left' : 'the right', Hole: HOLE_WORDS[h.purpose] ?? h.purpose, 'From the front edge (mm)': h.u, 'Up from the bottom edge (mm)': h.v, 'Diameter (mm)': h.dia, 'Depth (mm)': h.depth })); };
  return {
    answer: `At ${A.H} mm high, where most of the standard kitchen base unit is made, one side panel line-bored on a 32 mm grid can make all ${A.configs} configurations homes chose; drilled as each unit needs it, they need ${S.order.panels} different side panels. Each other height is a panel of its own (sheet Every height).`,
    heights: A.heights.map((h) => ({ 'Height (mm)': h.H, 'Share of pieces': Math.round(h.share * 1000) / 10, Configurations: h.configs, 'Side panels as today': h.order, 'On the one-panel rules': h.one, 'Most a hinge or runner moves (mm)': h.max, 'Bottom to top joint (mm)': h.between })),
    context: 'Base Unit Lab is a working prototype Priyadeep Sinha built to test whether a single standard base box, with a set of rules, can make every configuration we sell on it. It is not a HomeLane system. Hole positions are typical System 32 positions, not factory drawings.',
    strategies: A.strategies.map((s) => ({ 'How the side panels are drilled': s.label, 'What it means': s.says, 'Side panels': s.panels, Drillings: s.drillParts, Cuts: s.cuts, 'Holes a side, fewest': s.holes.min, 'Holes a side, most': s.holes.max })),
    configurations: confs.map((c) => {
      const L = layoutOf(c.layout), o = L.openings[c.opening], uo = buildUnit(L, { opening: c.opening, hand: c.hand, runner: A.runner }), fit = F1(c);
      return { 'Front layout': c.layout, 'Opens by': c.opening, 'Door hinged': uo.doors.some((d) => d.w >= uo.IW - 4) ? (c.hand === 'L' ? 'left' : 'right') : '', 'Nucleus code followed': o.code, 'Codes in the layout and opening': o.codes, 'Width from (mm)': o.w?.[0] ?? null, 'Width to (mm)': o.w?.[1] ?? null,
        Homes: o.homes.all, 'Homes, HomeLane': o.homes.HL, 'Homes, DesignCafe': o.homes.DC, Pieces: o.pieces,
        'Fronts (mm high)': uo.fronts.map((f) => `${f.kind} ${f.h}`).join(', '), 'Hinge centres (mm up)': uo.doors.map((d) => d.hinges.join(' / ')).join('; '), 'Runner rows (mm up)': uo.drawers.map((d) => d.row).sort((x, y) => x - y).join(', '), 'Gola channels (mm up)': uo.channels.map((x) => `${x.kind} ${x.y0} to ${x.y1}`).join(', '),
        ...Object.fromEntries(A.strategies.flatMap((s) => [[`${s.label}: left side`, c.letters[s.key]?.[0] ?? ''], [`${s.label}: right side`, c.letters[s.key]?.[1] ?? '']])),
        'One panel: most a hinge or runner moves (mm)': fit?.max ?? null, 'One panel: drawer boxes one size lower': fit?.lowered ?? 0 };
    }),
    panelsToday: S.order.list.map((Pn) => ({ Panel: Pn.letter, Homes: Pn.homes, Holes: Pn.holes, Notches: Pn.notches, 'Used by': Pn.uses.join('; ') })),
    holesToday: S.order.list.flatMap((Pn) => holesOf('order', Pn)),
    holesOne: S.one.list.flatMap((Pn) => holesOf('one', Pn)),
    gridFit: A.fitOne.rows.flatMap((r) => r.shifts.map((x) => ({ 'Front layout': r.layout, 'Opens by': r.opening, 'Door hinged': r.hand === 'R' ? 'right' : 'left', What: x.what, 'Wanted (mm up)': x.wanted, 'Grid line (mm up)': x.at, 'Moves (mm)': x.shift, 'Drawer box one size lower': x.lower ? 'yes' : '' }))),
    sensitivity: A.sensitivity.map((x) => ({ 'Configurations counted': x.what, Configurations: x.configs, ...Object.fromEntries(A.strategies.map((s) => [s.label, x[s.key]])) })),
    coverage: CAT.coverage.types.map((t) => ({ 'Carcass type': t.id, 'The box': t.name, Codes: t.codes, Pieces: t.pieces, Homes: t.homes.all, 'The standard box': t.standard ? 'yes' : '', 'Same two sides': t.family ? 'yes' : '', 'What would make it the standard box': t.changes.join('; ') })),
    rules: sourced(RULES).map(([p, v, src]) => ({ Rule: p, Value: Array.isArray(v) ? JSON.stringify(v) : v, Source: src, 'What the source means': SOURCES[src] })),
    totals: { configs: A.configs, layouts: A.layouts, gridFrom: A.fitOne.origin, maxMove: A.fitOne.max, homes: CAT.coverage.homes, pieces: CAT.coverage.pieces, standardPieces: CAT.coverage.standardPieces, familyPieces: CAT.coverage.familyPieces },
  };
}
const F1 = (c) => A.fitOne.rows.find((r) => r.layout === c.layout && r.opening === c.opening && r.hand === c.hand);

fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
const P = await photos();
const html = report(P), htmlFile = path.join(OUT, 'base-unit-lab.html'), pdfFile = path.join(OUT, 'base-unit-lab.pdf');
fs.writeFileSync(htmlFile, html);
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'base-unit-lab-pdf-'));
try { execFileSync(CHROME, ['--headless=new', '--disable-gpu', `--user-data-dir=${prof}`, '--no-pdf-header-footer', `--print-to-pdf=${pdfFile}`, `file://${htmlFile}`], { stdio: 'pipe', timeout: 180000 }); } finally { fs.rmSync(prof, { recursive: true, force: true }); }
fs.writeFileSync(path.join(OUT, 'base-unit-lab-data.json'), JSON.stringify(data(), null, 1));
execFileSync('python3', ['-I', path.join(ROOT, 'scripts', 'export-xlsx.py')], { stdio: 'inherit' });
console.log(JSON.stringify({ msg: 'exported', photos: Object.keys(P).length, html: path.relative(ROOT, htmlFile), pdf: path.relative(ROOT, pdfFile), pdfKB: Math.round(fs.statSync(pdfFile).size / 1024), seconds: Math.round((Date.now() - t0) / 1000) }));
