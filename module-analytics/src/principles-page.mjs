// The construction principles as one HTML page (PD, 26 Nov 2026: "make the principles document an HTML page ... really
// comprehensive and covers all the modules that we have built in the system"). Every number is computed here from the
// modules (snapshot), their construction (npm run construct), the homes that quoted them (npm run utilisation) and the
// structures and sameness analyses; the prose around them is written to those numbers. No Claude.
//   npm run principles:page   writes docs/construction-principles.html (self-contained; also served at /principles)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { measure, principles, TOPICS } from './principles.mjs';
import { structures } from './structures.mjs';
import { familiesOf } from './families.mjs';
import { sameness } from './sameness.mjs';
import { TYPICAL } from './construct.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
export const PAGE = path.join(ROOT, 'docs/construction-principles.html');
const BR = ['HomeLane', 'DesignCafe'];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n) => Number(n || 0).toLocaleString('en-IN');
const pc = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '-');

/** what a module is, for the full count: a box, or which kind of piece */
export function classOf(m, b) {
  if (!b || !b.panels.length) return b?.shutterOnly || (b?.frontSizes ?? []).length ? 'Fronts sold alone' : 'Nothing to build';
  if (measure(m, b)) return 'Box';
  const s = `${m.name} ${m.remarks} ${m.type}`.toLowerCase();
  if (/corner|lc2s|blc|lc-|l shape/.test(s)) return 'Corner unit';
  if (/skirting|plinth/.test(s)) return 'Skirting';
  if (/filler/.test(s)) return 'Filler';
  if (/counter|worktop|\bct\b|ctop/.test(s)) return 'Counter top';
  if (/frame|lf&s|partition/.test(s)) return 'Frame or partition';
  if (/shelf|ledge|osh/.test(s)) return 'Shelf';
  if (/panel|\bep\b|-ep\b/.test(s)) return 'Panel';
  return 'Other piece';
}
export const CLASSES = ['Box', 'Corner unit', 'Panel', 'Shelf', 'Filler', 'Skirting', 'Counter top', 'Frame or partition', 'Other piece', 'Fronts sold alone', 'Nothing to build'];

/** the core principles a box follows, and which it breaks */
export function conform(m, r) {
  if (!r) return null;
  const breaks = [];
  if (r.board !== '18 mm') breaks.push(`board ${r.board}`);
  if (r.sides !== 'reach the top of the unit') breaks.push('sides stop below the top');
  if (!['between the sides', 'no bottom panel'].includes(r.bottom)) breaks.push(`bottom ${r.bottom}`);
  const topOk = m.kind === 'Base' || m.kind === 'Suspended' ? ['2 rails at the top, no full top', 'full top, between the sides'].includes(r.top) : r.top === 'full top, between the sides';
  if (!topOk) breaks.push(`top: ${r.top}`);
  if (r.back !== 'no back' && (r.backFit !== 'grooved into the sides' || r.backSet !== '10 mm in from the rear')) breaks.push(`back ${r.back}, ${r.backFit}, ${r.backSet}`);
  if (r.overlay && r.overlay !== 'full overlay (fronts cover the sides)') breaks.push(`fronts ${r.overlay}`);
  if (r.gap && r.gap !== '2 mm between fronts') breaks.push(r.gap);
  return breaks;
}

export function build() {
  const d = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, '.data', f), 'utf8'));
  const { modules: mods, dumped } = d('modules.json'), built = d('construction.json').modules;
  const util = fs.existsSync(path.join(ROOT, '.data/utilisation.json')) ? d('utilisation.json') : null;
  const quoted = (m) => util?.brands?.[m.group]?.modules?.[m.id]?.homes?.[0] ?? 0;
  const P = principles(mods, built, util);
  const sx = structures(mods, built), fam = familiesOf(mods, built), same = sameness(mods, built, fam, 'live');
  const live = (m) => m.status === 'live';

  // every module, classed and checked
  const rows = mods.map((m) => {
    const b = built[m.id], r = measure(m, b), cl = classOf(m, b), br = conform(m, r);
    return { m, cl, r, br, q: quoted(m) };
  });

  // ---- tables
  const cov = CLASSES.map((cl) => {
    const xs = rows.filter((x) => x.cl === cl), n = (g, l) => xs.filter((x) => x.m.group === g && live(x.m) === l).length;
    return `<tr><td>${cl}</td><td class="n">${num(n('HomeLane', true))}</td><td class="n mute">${num(n('HomeLane', false))}</td><td class="n">${num(n('DesignCafe', true))}</td><td class="n mute">${num(n('DesignCafe', false))}</td><td class="n">${num(xs.filter((x) => x.m.group === 'Other').length)}</td><td class="n"><b>${num(xs.length)}</b></td></tr>`;
  }).join('');
  const T = (g) => rows.filter((x) => x.m.group === g).length;
  const share = (k, kind, v, g, w = 'm') => { const vals = P.topics[k]?.[kind] ?? {}; let a = 0, t = 0; for (const [vv, s] of Object.entries(vals)) { const x = w === 'm' ? s[g] : s[`h${g}`]; t += x; if (vv === v) a += x; } return pc(a, t); };
  const pair = (k, kind, v, g) => `${share(k, kind, v, g)} <span class="q">(${share(k, kind, v, g, 'q')})</span>`;
  // one topic: for each kind, its principle (the most common value across both brands) and the variants after it
  const topicTable = (k) => {
    const kinds = Object.keys(P.topics[k] ?? {});
    return `<div class="tw"><table><thead><tr><th>Kind</th><th>The principle</th><th class="n hl">HomeLane</th><th class="n dc">DesignCafe</th><th>Variants (modules: HomeLane / DesignCafe, for example)</th></tr></thead><tbody>${kinds.map((kind) => {
      const vals = Object.entries(P.topics[k][kind]).sort((a, b) => (b[1].HomeLane + b[1].DesignCafe) - (a[1].HomeLane + a[1].DesignCafe));
      const [v0] = vals[0];
      const rest = vals.slice(1, 4).map(([v, s]) => `<li>${esc(v)}: ${num(s.HomeLane)} / ${num(s.DesignCafe)}${[...s.eg.HomeLane.slice(0, 2), ...s.eg.DesignCafe.slice(0, 1)].length ? ` <span class="eg">${esc([...s.eg.HomeLane.slice(0, 2), ...s.eg.DesignCafe.slice(0, 1)].join(', '))}</span>` : ''}</li>`).join('');
      return `<tr><td>${kind}</td><td><b>${esc(v0)}</b></td><td class="n">${pair(k, kind, v0, 'HomeLane')}</td><td class="n">${pair(k, kind, v0, 'DesignCafe')}</td><td><ul class="vl">${rest || '<li class="mute">none</li>'}</ul></td></tr>`;
    }).join('')}</tbody></table></div>`;
  };
  const label = Object.fromEntries(TOPICS);

  // pieces that are not boxes: what they are made of, their sizes, how often homes quote them
  const pieces = CLASSES.filter((c) => c !== 'Box').map((cl) => {
    const xs = rows.filter((x) => x.cl === cl && live(x.m) && BR.includes(x.m.group));
    if (!xs.length) return '';
    const boards = new Map(); for (const x of xs) for (const p of built[x.m.id]?.panels ?? []) boards.set(p[2], (boards.get(p[2]) ?? 0) + 1);
    const bd = [...boards].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t]) => `${t} mm`).join(', ') || '(fronts only)';
    const rng = (k) => { const lo = Math.min(...xs.map((x) => x.m.size[k][0])), hi = Math.max(...xs.map((x) => x.m.size[k][1])); return lo === hi ? num(lo) : `${num(lo)} to ${num(hi)}`; };
    const q = (g) => xs.filter((x) => x.m.group === g).reduce((s, x) => s + x.q, 0);
    const top = xs.slice().sort((a, b) => b.q - a.q).slice(0, 4).map((x) => `${x.m.name} (${num(x.q)})`).join(', ');
    return `<tr><td><b>${cl}</b></td><td class="n">${num(xs.filter((x) => x.m.group === 'HomeLane').length)}</td><td class="n">${num(xs.filter((x) => x.m.group === 'DesignCafe').length)}</td><td>${bd}</td><td>${rng('w')} W, ${rng('h')} H, ${rng('d')} D</td><td class="n">${num(q('HomeLane'))}</td><td class="n">${num(q('DesignCafe'))}</td><td class="eg">${esc(top)}</td></tr>`;
  }).join('');

  // sizes: the modules' own ranges, and the body sizes homes quoted most
  const mode = (a) => { const c = new Map(); for (const v of a) c.set(v, (c.get(v) ?? 0) + 1); return [...c].sort((x, y) => y[1] - x[1]).slice(0, 2).map(([v, n]) => `${v} <span class="mute">(${pc(n, a.length)})</span>`).join(', '); };
  const sizeRows = ['Base', 'Wall', 'Tall', 'Loft', 'Suspended'].flatMap((k) => BR.map((g) => {
    const xs = rows.filter((x) => x.cl === 'Box' && x.m.kind === k && x.m.group === g && live(x.m)).map((x) => x.m);
    if (!xs.length) return '';
    const f = (a) => (a[0] === a[1] ? `${a[0]}` : `${a[0]} to ${a[1]}`);
    return `<tr><td>${k}</td><td class="${g === 'HomeLane' ? 'hl' : 'dc'}">${g}</td><td class="n">${num(xs.length)}</td><td>${mode(xs.map((x) => f(x.size.h)))}</td><td>${mode(xs.map((x) => f(x.size.d)))}</td><td>${mode(xs.map((x) => (x.size.free.w ? `any, ${x.size.step.w || 1} mm steps` : 'set widths')))}</td></tr>`;
  })).join('');
  const quotedSizes = (g) => {
    if (!util?.brands?.[g]) return '<p class="mute">No quote counts loaded.</p>';
    const by = new Map(mods.map((m) => [m.id, m])), agg = {};
    for (const [id, v] of Object.entries(util.brands[g].modules)) {
      const x = by.get(Number(id)); if (!x || !['Base', 'Wall', 'Tall'].includes(x.kind)) continue;
      for (const [dim, n] of v.sizes) { const [, D, H] = dim.split('X').map(Number); if (!(D >= 250 && H >= 300)) continue; const key = `${x.kind}: ${H} high, ${D} deep`; agg[key] = (agg[key] ?? 0) + n; }
    }
    return `<ol class="sz">${Object.entries(agg).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `<li>${esc(k)} <span class="mute">(${num(n)} lines)</span></li>`).join('')}</ol>`;
  };

  // conformity: every live box against the core principles, by Nucleus type
  const boxes = rows.filter((x) => x.cl === 'Box' && BR.includes(x.m.group));
  const liveBoxes = boxes.filter((x) => live(x.m));
  const ok = (xs) => xs.filter((x) => !x.br.length).length;
  const okQ = (xs) => { const t = xs.reduce((s, x) => s + x.q, 0); return pc(xs.filter((x) => !x.br.length).reduce((s, x) => s + x.q, 0), t); };
  const types = [...new Set(mods.map((m) => m.type))].sort();
  const typeRows = types.map((t) => {
    const xs = rows.filter((x) => x.m.type === t), lb = xs.filter((x) => x.cl === 'Box' && live(x.m));
    const cls = [...new Set(xs.map((x) => x.cl))].join(', ');
    const n = (g, l) => xs.filter((x) => x.m.group === g && (l == null || live(x.m) === l)).length;
    const brk = new Map(); for (const x of lb) for (const b of x.br) { const k = b.split(':')[0].split(',')[0]; brk.set(k, (brk.get(k) ?? 0) + 1); }
    const q = (g) => xs.filter((x) => x.m.group === g).reduce((s, x) => s + x.q, 0);
    return `<tr data-k="${esc(xs[0].m.kind)}"><td>${esc(t)}</td><td>${esc(xs[0].m.kind)}</td><td>${esc(cls)}</td><td class="n">${num(n('HomeLane', true))}<span class="mute">/${num(n('HomeLane'))}</span></td><td class="n">${num(n('DesignCafe', true))}<span class="mute">/${num(n('DesignCafe'))}</span></td><td class="n">${lb.length ? pc(ok(lb), lb.length) : ''}</td><td class="eg">${esc([...brk].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, c]) => `${k} (${c})`).join('; '))}</td><td class="n">${q('HomeLane') ? num(q('HomeLane')) : ''}</td><td class="n">${q('DesignCafe') ? num(q('DesignCafe')) : ''}</td></tr>`;
  }).join('');

  // every module, for the index at the end (searched in the page)
  const index = rows.map((x) => [x.m.id, x.m.name, x.m.remarks ?? '', x.m.group, x.m.status, x.m.kind, x.m.type, x.cl, x.br == null ? '' : x.br.length ? x.br.join('; ') : 'follows', x.q]);

  const c = sx.counts, sc = same.counts;
  const L = (g) => liveBoxes.filter((x) => x.m.group === g);
  const facts = {
    total: mods.length, boxes: boxes.length, liveBoxes: liveBoxes.length, hlBoxes: L('HomeLane').length, dcBoxes: L('DesignCafe').length,
    okHL: pc(ok(L('HomeLane')), L('HomeLane').length), okDC: pc(ok(L('DesignCafe')), L('DesignCafe').length), okQHL: okQ(L('HomeLane')), okQDC: okQ(L('DesignCafe')),
  };

  const script = `(()=>{const D=JSON.parse(document.getElementById('idx').textContent);const q=document.getElementById('iq'),b=document.getElementById('ib'),s=document.getElementById('is'),c=document.getElementById('ic'),o=document.getElementById('io');
const e=(x)=>String(x).replace(/[&<>"]/g,(ch)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
function r(){const t=q.value.trim().toLowerCase(),g=b.value,st=s.value,cl=c.value;const L=D.filter((x)=>(!t||x[1].toLowerCase().includes(t)||x[2].toLowerCase().includes(t)||x[6].toLowerCase().includes(t))&&(g==='all'||x[3]===g)&&(st==='all'||(st==='live')===(x[4]==='live'))&&(cl==='all'||x[7]===cl||(cl==='breaks'&&x[8]&&x[8]!=='follows')));
document.getElementById('icount').textContent=L.length.toLocaleString('en-IN')+' modules';
o.innerHTML=L.slice(0,400).map((x)=>'<tr><td><b>'+e(x[1])+'</b><div class="eg">'+e(x[2])+'</div></td><td class="'+(x[3]==='HomeLane'?'hl':x[3]==='DesignCafe'?'dc':'')+'">'+e(x[3])+'</td><td>'+e(x[4])+'</td><td>'+e(x[5])+'</td><td>'+e(x[6])+'</td><td>'+e(x[7])+'</td><td class="'+(x[8]==='follows'?'ok':'')+'">'+e(x[8]||'')+'</td><td class="n">'+(x[9]?x[9].toLocaleString('en-IN'):'')+'</td></tr>').join('')+(L.length>400?'<tr><td colspan="8" class="mute">First 400 shown; narrow the search for the rest.</td></tr>':'');}
for(const el of [q,b,s,c])el.addEventListener('input',r);r();})();`;
  const hash = crypto.createHash('sha256').update(script).digest('base64');

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Homevista Construction Principles</title>
<style>
:root{--bg:#f7f6f3;--panel:#fff;--fg:#1d2126;--muted:#66707a;--line:#e2dfd8;--soft:#f0ede6;--hl:#b5361f;--dc:#1f5f8b;--ok:#2f7a43;--acc:#7a5a2a}
@media (prefers-color-scheme:dark){:root{--bg:#15171a;--panel:#1c1f23;--fg:#e8e6e3;--muted:#a0a7b0;--line:#2e3238;--soft:#23272c;--hl:#f0785e;--dc:#7fb3e0;--ok:#7fcf95;--acc:#d9b77a;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.55 -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif}
main{max-width:1120px;margin:0 auto;padding:28px max(16px,env(safe-area-inset-left)) 60px}
h1{font-size:28px;margin:0 0 4px;letter-spacing:-.01em}h2{font-size:20px;margin:40px 0 10px;padding-top:12px;border-top:1px solid var(--line)}h3{font-size:16px;margin:24px 0 8px}
p,li{max-width:78ch}.lede{font-size:17px}.mute{color:var(--muted)}.q{color:var(--muted);font-size:12px}.eg{color:var(--muted);font-size:12px}
.hl{color:var(--hl)}.dc{color:var(--dc)}.ok{color:var(--ok)}
.box{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin:14px 0}
.gov{border-left:4px solid var(--acc)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:14px 0}.card{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:12px 14px}.card b{display:block;font-size:24px;font-variant-numeric:tabular-nums}.card span{color:var(--muted);font-size:12px}
.tw{overflow-x:auto;background:var(--panel);border:1px solid var(--line);border-radius:10px;margin:10px 0}
table{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:7px 9px;border-bottom:1px solid var(--line);vertical-align:top}th{background:var(--soft);font-size:12px;color:var(--muted);font-weight:600;position:sticky;top:0}td.n,th.n{text-align:right;white-space:nowrap}
ul.vl{margin:0;padding-left:16px}ul.vl li{margin:0 0 2px}ol.sz{margin:6px 0;padding-left:20px}
nav.toc{columns:2;column-gap:28px;font-size:14px}nav.toc a{color:var(--dc);text-decoration:none}nav.toc a:hover{text-decoration:underline}
.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}@media (max-width:760px){.two{grid-template-columns:1fr}nav.toc{columns:1}}
.bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}select,input{height:34px;border:1px solid var(--line);border-radius:8px;padding:0 10px;font:inherit;font-size:14px;background:var(--panel);color:var(--fg)}input{min-width:240px}
.src{font-size:12px;color:var(--muted)}
</style></head><body><main>
<p class="mute" style="margin:0 0 6px">Homevista Module Analytics · PD's own side project, not a HomeLane system · made ${new Date().toISOString().slice(0, 10)} from the Nucleus dump of ${esc(dumped ?? '6 Nov 2026')}</p>
<h1>Construction principles</h1>
<p class="lede">How HomeLane and DesignCafe modules are built, measured on every module in Nucleus: ${num(facts.total)} in all, ${num(T('HomeLane'))} HomeLane, ${num(T('DesignCafe'))} DesignCafe and ${num(T('Other'))} under other brands.</p>

<div class="box gov"><p><b>Both brands build their modules on one set of principles:</b></p>
<ul><li>an 18 mm box;</li><li>sides that run to the top of the unit;</li><li>the bottom and top fitted between the sides;</li><li>a 9 mm back grooved into the sides, 10 mm in from the rear;</li><li>full-overlay fronts that start 1 mm in, with 2 mm between them.</li></ul>
<p>${facts.okHL} of HomeLane's live boxes and ${facts.okDC} of DesignCafe's follow every one of these. Weighted by the homes that quoted them in the last year, it is ${facts.okQHL} and ${facts.okQDC}.</p>
<p style="margin-bottom:0">The brands differ in their standard sizes, in how drawer boxes are made and in a handful of variants, not in how a box is made.</p></div>

<div class="cards"><div class="card"><b>${num(facts.total)}</b><span>modules in Nucleus, every one accounted for below</span></div><div class="card"><b>${num(facts.liveBoxes)}</b><span>live boxes measured for the principles (HomeLane ${num(facts.hlBoxes)}, DesignCafe ${num(facts.dcBoxes)})</span></div><div class="card"><b>${num(c.both)}</b><span>boxes (structures) used by both brands, carrying ${num(c.sharedModules.HomeLane)} HomeLane and ${num(c.sharedModules.DesignCafe)} DesignCafe modules</span></div><div class="card"><b>${num(sc.same.units)}</b><span>units the same in both brands, to 20 mm</span></div></div>

<nav class="toc box"><b>Contents</b><br><a href="#how">How to read this</a><br><a href="#all">1. Every module, accounted for</a><br><a href="#box">2. The box</a><br><a href="#fronts">3. The fronts</a><br><a href="#inside">4. Inside</a><br><a href="#pieces">5. Pieces that are not boxes</a><br><a href="#sizes">6. Standard sizes</a><br><a href="#differ">7. Where the brands differ</a><br><a href="#review">8. Variants to review</a><br><a href="#ties">9. How this ties to the other analyses</a><br><a href="#types">10. Every Nucleus module type</a><br><a href="#index">11. Every module, searchable</a><br><a href="#method">Sources and method</a></nav>

<h2 id="how">How to read this</h2>
<ul><li><b>Two shares go with each principle:</b> the share of live modules that follow it, and in brackets <span class="q">(the share of homes that quoted those modules in the last year)</span>. The second is what matters for the business: a variant can be common in the catalogue and rare in homes.</li>
<li><b>Homes quoted:</b> HomeLane at design start, DesignCafe at order booking, 26 Nov 2025 to 26 Nov 2026.</li>
<li><b>Each module is measured at its kind's typical size:</b> ${Object.entries(TYPICAL).map(([k, t]) => `${k} ${t.W} x ${t.H} x ${t.D} mm`).join('; ')} (width x height x depth).</li>
<li><b>The principle</b> for a kind is the build most modules of both brands share. The variants after it give their module counts (HomeLane / DesignCafe) and examples.</li></ul>

<h2 id="all">1. Every module, accounted for</h2>
<p>Every module in Nucleus falls into one of these classes. Boxes carry the principles in sections 2 to 4; the rest are covered in section 5. Grey columns are modules no longer live (disabled or past their end date).</p>
<div class="tw"><table><thead><tr><th>What it is</th><th class="n hl">HomeLane live</th><th class="n">not live</th><th class="n dc">DesignCafe live</th><th class="n">not live</th><th class="n">Other brands</th><th class="n">All</th></tr></thead><tbody>${cov}<tr><td><b>All modules</b></td><td class="n"><b>${num(rows.filter((x) => x.m.group === 'HomeLane' && live(x.m)).length)}</b></td><td class="n mute">${num(rows.filter((x) => x.m.group === 'HomeLane' && !live(x.m)).length)}</td><td class="n"><b>${num(rows.filter((x) => x.m.group === 'DesignCafe' && live(x.m)).length)}</b></td><td class="n mute">${num(rows.filter((x) => x.m.group === 'DesignCafe' && !live(x.m)).length)}</td><td class="n">${num(T('Other'))}</td><td class="n"><b>${num(facts.total)}</b></td></tr></tbody></table></div>
<p class="mute">A box has two sides and is measured for the principles. Fronts sold alone are shutters and panels without a carcass of their own. Nothing to build means Nucleus holds no construction for the module (accessory sets, legs).</p>

<h2 id="box">2. The box</h2>
${['board', 'sides', 'sideStart', 'bottom', 'top', 'back', 'backFit', 'backSet', 'plinth'].map((k) => `<h3>${esc(label[k])}</h3>${topicTable(k)}`).join('')}
<div class="box"><b>What this says</b><ul>
<li><b>18 mm is the carcass board everywhere.</b> The exceptions are special units: HomeLane's 25 mm base set (<span class="eg">ST1DR-25, STPDR-25</span>) and DesignCafe's thick bookshelf panels (<span class="eg">BMBKBLE-DC</span>).</li>
<li><b>Sides run to the top and stand on the unit's base.</b> Units on legs start their sides 10 mm up.</li>
<li><b>The bottom fits between the sides, never under them,</b> except in DesignCafe's lofts (<span class="eg">LBL-1S-DC</span>), which run it full width.</li>
<li><b>Units with no bottom are real designs:</b> sinks and gas cylinder units stand on rails instead.</li>
<li><b>Base units are open at the top with 2 rails, front and rear, under the counter.</b> Wall, tall and loft units have a full top between the sides. Gas cylinder and sink units carry a third rail.</li>
<li><b>The back is 9 mm, grooved into the sides and set 10 mm in from the rear</b>, leaving room for wiring and an uneven wall. Open units (<span class="eg">OB, OW</span>) take an 18 mm back between the sides. HomeLane's bar units (<span class="eg">BAR-T1AGS</span>) take a 6.2 mm back.</li>
<li><b>Wall, suspended and loft units hang with no plinth.</b> Base units are split between no plinth of their own and legs, and 100 mm or 150 mm skirting sits on gas cylinder and sink units.</li></ul></div>

<h2 id="fronts">3. The fronts</h2>
${['overlay', 'gap', 'edge', 'topGap', 'opening'].map((k) => `<h3>${esc(label[k])}</h3>${topicTable(k)}`).join('')}
<div class="box"><b>What this says</b><ul>
<li><b>Fronts cover the sides (full overlay), 2 mm apart, the first 1 mm in from the left.</b></li>
<li><b>The space above the fronts is set by the opening system, the same in both brands:</b> 1 mm with handles, 24 mm with a Gola profile (<span class="eg">Gola-B1S</span>), 37 mm with a G-profile handle (<span class="eg">GP-SB1S-DC</span>).</li>
<li><b>Handles are what homes choose.</b> Gola and G-profile are a large share of the catalogue but a small share of homes. DesignCafe homes almost never quote Gola.</li>
<li><b>Tall Gola and G-profile units are half overlay</b> (<span class="eg">Gola-T1S, GP-T1S-DC</span>).</li></ul></div>

<h2 id="inside">4. Inside</h2>
${topicTable('inside')}
<div class="box"><ul><li><b>Most base and wall units are empty boxes; tall units carry shelves.</b></li><li><b>Drawers are the one real build difference between the brands.</b> DesignCafe builds the drawer box as panels inside the module (<span class="eg">B1DR-430D-S-DC, S1DR-430D-DC</span>). HomeLane almost never does, and leaves the drawer box to the drawer hardware. Two drawer units that look alike therefore have different cut lists.</li></ul></div>

<h2 id="pieces">5. Pieces that are not boxes</h2>
<p>Live modules with no box of their own: what they are made of, the sizes Nucleus allows, and how many homes quoted them. These are among the most quoted modules in both brands, because every kitchen and wardrobe needs them.</p>
<div class="tw"><table><thead><tr><th>Piece</th><th class="n hl">HomeLane</th><th class="n dc">DesignCafe</th><th>Board</th><th>Sizes allowed (mm)</th><th class="n hl">Homes quoted</th><th class="n dc">Homes quoted</th><th>Most quoted (homes)</th></tr></thead><tbody>${pieces}</tbody></table></div>
<ul><li><b>Fillers, skirtings, end panels and counter tops are single 18 mm boards cut to the site</b>, in both brands.</li>
<li><b>Corner units are boxes with an L or blind return,</b> built from their own panel sets. They follow the same board, back and front rules as the boxes, but are not measured against the box principles.</li>
<li><b>Loft frames (LF&amp;S) are open 80 to 100 mm deep frames</b> that carry the loft shutters. DesignCafe's partitions sit here too.</li></ul>

<h2 id="sizes">6. Standard sizes</h2>
<p>The brands differ more in sizes than in construction. The two most common height and depth rules for each kind's live boxes:</p>
<div class="tw"><table><thead><tr><th>Kind</th><th>Brand</th><th class="n">Boxes</th><th>Height (mm)</th><th>Depth (mm)</th><th>Widths</th></tr></thead><tbody>${sizeRows}</tbody></table></div>
<div class="two"><div class="box"><b class="hl">HomeLane: body sizes homes quoted most</b>${quotedSizes('HomeLane')}</div><div class="box"><b class="dc">DesignCafe: body sizes homes quoted most</b>${quotedSizes('DesignCafe')}</div></div>
<p class="mute">Quoted at design finalised, width x depth x height as quoted; base units 2100 high are wardrobes, which Nucleus files as base units.</p>

<h2 id="differ">7. Where the brands differ</h2>
<ol><li><b>Wall units:</b> HomeLane 330 mm deep and 600 high; DesignCafe 300 deep and 580 high. This is why so many wall units match in construction but not in size.</li>
<li><b>Wardrobes:</b> 560 mm deep in HomeLane, 580 in DesignCafe.</li>
<li><b>Drawer boxes:</b> part of the module in DesignCafe, part of the hardware in HomeLane.</li>
<li><b>Loft bottoms:</b> between the sides in HomeLane, full width under them in DesignCafe.</li>
<li><b>Widths:</b> set widths more often in HomeLane; any width in 1 mm steps more often in DesignCafe.</li>
<li><b>Bar units with 6.2 mm backs</b> are HomeLane only.</li></ol>
<p>Everything else in sections 2 to 5 is the same in both brands, to the millimetre.</p>

<h2 id="review">8. Variants to review</h2>
<p>These break a principle and are seldom or never quoted, so they are the first candidates to close or to fold into the principle. Which of them to act on is a Category team decision; this page only lists them. Every module that breaks a principle can be listed in section 11 with the filter "Breaks a core principle".</p>
<ul><li><b>The 150 mm skirting versions</b> of the gas cylinder and sink units (<span class="eg">G1S-150, S1S-150</span> and their DesignCafe twins): no home quoted them in the year.</li>
<li><b>The 25 mm base set</b> (HomeLane): no home quoted it in the year.</li>
<li><b>Base units with a full top over the sides</b> (work-from-home desks and bookshelf units): a small share of homes.</li>
<li><b>Partial fronts on base units</b> (the 450 mm blind corners, work-from-home units): almost no homes.</li>
<li><b>A long tail of single modules</b> with an extra rail at the top, or a back not set 10 mm in.</li></ul>

<h2 id="ties">9. How this ties to the other analyses</h2>
<ul><li><b>Structures</b> (Extended like for like): live modules fall into ${num(c.structures)} distinct boxes. ${num(c.both)} of them are used by both brands and carry ${num(c.sharedModules.HomeLane)} HomeLane and ${num(c.sharedModules.DesignCafe)} DesignCafe modules, more than half of each brand's.</li>
<li><b>Facades:</b> ${num(c.facades)} front types. ${num(c.facadeBoth)} are used by both brands, ${num(c.facadeHomeLane)} by HomeLane only and ${num(c.facadeDesignCafe)} by DesignCafe only.</li>
<li><b>The same unit in both brands</b> (Like for like): ${num(sc.same.units)} units match on carcass, inside, fronts, opening and sizes. ${num(sc.partial.units)} more are partly similar, mostly differing in size (section 6).</li></ul>

<h2 id="types">10. Every Nucleus module type</h2>
<p>All ${num(types.length)} module types in Nucleus. For each: what its modules are, live and all modules per brand, the share of its live boxes that follow every core principle, the principles most often broken, and the homes that quoted it.</p>
<div class="tw" style="max-height:640px"><table><thead><tr><th>Type</th><th>Kind</th><th>What it is</th><th class="n hl">HomeLane live/all</th><th class="n dc">DesignCafe live/all</th><th class="n">Boxes that follow every principle</th><th>Most often broken</th><th class="n hl">Homes quoted</th><th class="n dc">Homes quoted</th></tr></thead><tbody>${typeRows}</tbody></table></div>

<h2 id="index">11. Every module, searchable</h2>
<p>All ${num(facts.total)} modules. For each: brand, status, kind, type, what it is, and for boxes whether it follows every core principle or which ones it breaks.</p>
<div class="bar"><input id="iq" placeholder="Search a module, remark or type"><select id="ib"><option value="all">Every brand</option><option>HomeLane</option><option>DesignCafe</option><option>Other</option></select><select id="is"><option value="all">Live or not</option><option value="live">Live</option><option value="not">Not live</option></select><select id="ic"><option value="all">Every kind of module</option>${CLASSES.map((x) => `<option>${x}</option>`).join('')}<option value="breaks">Breaks a core principle</option></select><span class="mute" id="icount"></span></div>
<div class="tw" style="max-height:640px"><table><thead><tr><th>Module</th><th>Brand</th><th>Status</th><th>Kind</th><th>Type</th><th>What it is</th><th>Core principles</th><th class="n">Homes quoted</th></tr></thead><tbody id="io"></tbody></table></div>

<h2 id="method">Sources and method</h2>
<ul class="src"><li><b>Construction:</b> the Nucleus config dump (preprod, ${esc(dumped ?? '6 Nov 2026')}), as SKU Creator V2 staged it. <code>cabinetconstructiontypeassemblies</code> for each box's panel formulas; <code>cabinetshuttersubtypes</code>, <code>shuttertypes</code> and <code>shuttersubtypedims</code> for the fronts; <code>cabinetsubtypes</code> and <code>cabinetsubtypesizes</code> for the modules and their sizes. Evaluated with SKU Creator V2's own code at each kind's typical size (<code>npm run construct</code>) and measured by <code>src/principles.mjs</code>.</li>
<li><b>Homes quoted:</b> Snowflake (HDW), <code>DATAMART.SC_PRO_CATEGORY_DATA</code> for HomeLane and <code>DATAMART.SC_PRO_CATEGORY_DATA_DC</code> for DesignCafe, matched on Nucleus's module id, 26 Nov 2025 to 26 Nov 2026. Counts only, no prices (<code>scripts/utilisation.sql</code>).</li>
<li><b>Core principles</b> checked on each box: 18 mm board; sides to the top; bottom between the sides or none; base and suspended units with 2 rails or a full top between the sides, the rest with a full top between the sides; back none, or grooved and 10 mm in; fronts full overlay with 2 mm gaps.</li>
<li><b>Limits:</b> each kind is measured at one typical size, so a rule that only shows at other sizes (an extra rail on wide units, say) is not caught. No Claude reading is used; the Claude reads cover 39 constructions so far, and a full read would add the reasons behind each variant.</li>
<li><b>Made again with</b> <code>npm run principles:page</code> in Module Analytics.</li></ul>
</main>
<footer style="color:var(--muted);font-size:12px;text-align:center;padding:18px 16px 28px;border-top:1px solid var(--line)">Copyright (c) Homevista Decor and Furnishings Private Limited</footer>
<script type="application/json" id="idx">${JSON.stringify(index).replace(/</g, '\\u003c')}</script>
<script>${script}</script>
</body></html>`;
  return { html, hash: `sha256-${hash}`, facts };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { html, facts } = build();
  fs.writeFileSync(PAGE, html);
  console.log(`${PAGE}: ${(html.length / 1024).toFixed(0)} KB; ${JSON.stringify(facts)}`);
}
