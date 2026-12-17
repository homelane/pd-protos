// The city report as one page (PD, 16 Dec 2026: "give me that entire data as a separate interface that I want to deploy
// and share ... with our team"). Reads .data/export/city-report.json (node scripts/city-report.mjs) and writes
// .data/export/city-report/index.html with the data inside it: no server, no other file. HomeLane's look (Lato, palette).
//   node scripts/city-report-page.mjs
import fs from 'node:fs';
import path from 'node:path';

const DIR = path.resolve(import.meta.dirname, '../.data/export'), OUT = path.join(DIR, 'city-report/index.html');
const data = JSON.parse(fs.readFileSync(path.join(DIR, 'city-report.json'), 'utf8'));
// the page carries aggregates only: refuse it if a cost, margin or a customer's mark slipped in
const raw = JSON.stringify(data);
if (/"(cost|margin|markup|customer|phone|email|quote_?id)"/i.test(raw) || /Ben-[PT]-\d/.test(raw)) throw new Error('city report holds more than aggregates; not written');

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>City Report: R2P Homes</title>
<meta name="claude:search" content="City-wise report of last year's R2P homes for HomeLane and DesignCafe: full homes and kitchen-only projects, their average budget, home size, kitchen runs and the 50 most common modules room by room. Pick a city in the table to see its detail, and download or copy the data as CSV.">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lato:wght@300;400;700;900&display=swap">
<style>
:root { --bg:#ffffff; --panel:#FAF9F5; --fg:#000000; --muted:#646363; --line:#e3e1da; --red:#E71C24; --blue:#284180; --blue2:#3777B6; --soft:#EAF4FB; --bar:#8CC0E5; --warn:#F18E48; color-scheme: light; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg:#14161c; --panel:#1c1f27; --fg:#ecebe6; --muted:#a3a29f; --line:#2e323c; --red:#ff4a50; --blue:#8fa8e6; --blue2:#8CC0E5; --soft:#1f2a3d; --bar:#3777B6; --warn:#F18E48; color-scheme: dark; } }
:root[data-theme="dark"] { --bg:#14161c; --panel:#1c1f27; --fg:#ecebe6; --muted:#a3a29f; --line:#2e323c; --red:#ff4a50; --blue:#8fa8e6; --blue2:#8CC0E5; --soft:#1f2a3d; --bar:#3777B6; --warn:#F18E48; color-scheme: dark; }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--fg); font:15px/1.5 Lato, Arial, Helvetica, sans-serif; }
.wrap { max-width:1180px; margin:0 auto; padding-block:24px 48px; padding-left:max(16px, env(safe-area-inset-left, 0px)); padding-right:max(16px, env(safe-area-inset-right, 0px)); }
h1 { font-weight:900; color:var(--red); font-size:28px; margin:0 0 4px; text-wrap:balance; }
h2 { font-weight:700; color:var(--blue); font-size:20px; margin:28px 0 10px; text-wrap:balance; }
h3 { font-weight:700; color:var(--blue); font-size:16px; margin:18px 0 8px; }
.sub { color:var(--muted); margin:0 0 16px; max-width:75ch; }
.bar { display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin:12px 0; }
.seg { display:inline-flex; border:1px solid var(--line); border-radius:6px; overflow:hidden; }
.seg button { border:0; background:transparent; color:var(--fg); font:inherit; padding:6px 14px; cursor:pointer; }
.seg button.on { background:var(--blue); color:#fff; }
.chips { display:flex; flex-wrap:wrap; gap:6px; }
.chip { border:1px solid var(--line); background:var(--bg); color:var(--fg); border-radius:16px; padding:4px 12px; font:inherit; font-size:14px; cursor:pointer; }
.chip.on { border-color:var(--red); color:var(--red); font-weight:700; }
.scroll { overflow-x:auto; border:1px solid var(--line); border-radius:8px; }
table { border-collapse:collapse; width:100%; font-size:14px; }
th { text-align:left; font-weight:700; color:var(--blue); background:var(--soft); padding:8px 10px; white-space:nowrap; }
td { padding:7px 10px; border-top:1px solid var(--line); vertical-align:top; }
td.n, th.n { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
tr.click { cursor:pointer; } tr.click:hover td { background:var(--panel); }
tr.sel td { background:var(--soft); }
.grid2 { display:grid; grid-template-columns:repeat(auto-fit, minmax(min(100%, 520px), 1fr)); gap:16px; }
.panel { background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:14px 16px; min-width:0; }
.panel h2 { margin-top:0; }
.cards { display:grid; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:10px; margin:8px 0 4px; }
.card { background:var(--bg); border:1px solid var(--line); border-radius:8px; padding:10px 12px; }
.card .v { font-size:22px; font-weight:900; color:var(--blue); font-variant-numeric:tabular-nums; }
.card .l { font-size:13px; color:var(--muted); }
.card .s { font-size:12px; color:var(--muted); margin-top:2px; }
.note { color:var(--muted); font-size:13px; }
.warn { color:var(--warn); font-size:13px; font-weight:700; }
.sw { display:inline-block; width:12px; height:12px; border-radius:3px; border:1px solid var(--line); margin-right:6px; vertical-align:-1px; }
.share { display:flex; align-items:center; gap:8px; min-width:120px; }
.share i { display:block; height:8px; background:var(--bar); border-radius:4px; }
.code { font-weight:700; white-space:nowrap; }
details { margin-top:24px; } summary { cursor:pointer; color:var(--blue); font-weight:700; }
.btn { border:1px solid var(--blue); background:var(--bg); color:var(--blue); border-radius:5px; padding:6px 12px; font:inherit; font-size:14px; font-weight:700; cursor:pointer; min-height:36px; }
.btn:hover { background:var(--soft); }
.btn.small { font-size:13px; padding:3px 10px; min-height:30px; }
footer { margin-top:32px; color:var(--muted); font-size:12px; }
</style></head><body><div class="wrap">
<h1>City report: last year's R2P homes</h1>
<p class="sub" id="lede"></p>
<div class="bar"><span class="seg" id="brand"></span><span style="flex:1"></span><button class="btn" id="dl-sum">City summary CSV</button><button class="btn" id="dl-mod">Top SKUs CSV</button></div><p class="note" id="dl-msg"></p>
<h2>Cities at a glance</h2>
<p class="note">Click a city to see its full homes and kitchen-only homes in detail. Budget is the order value after discount.</p>
<div class="scroll"><table id="overview"></table></div>
<div id="city"></div>
<details><summary>How these numbers are read</summary><ul id="rules" class="note"></ul></details>
<footer id="foot"></footer>
</div>
<script>
const D = ${raw.replace(/</g, '\\u003c')};
let brand = 'HL', city = 'All cities', cabinetsOnly = true, room = {}, tab = {};
const TABS = [['modules', 'Modules'], ['finishes', 'Finishes'], ['carcass', 'Carcass'], ['handles', 'Handles'], ['accessories', 'Accessories']];
const TAB_NOUN = { modules: 'module', finishes: 'finish', carcass: 'carcass material', handles: 'handle', accessories: 'accessory or fitting' };
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const num = (n) => n == null ? '-' : Number(n).toLocaleString('en-IN');
const lakh = (n) => n == null ? '-' : '₹' + (n / 1e5).toFixed(n >= 1e7 ? 0 : 1) + 'L';
const m = (x, d = 1) => x == null ? '-' : Number(x).toFixed(d) + ' m';
const pct = (x) => Math.round(x * 100) + '%';
function card(v, l, s) { return '<div class="card"><div class="v">' + v + '</div><div class="l">' + l + '</div>' + (s ? '<div class="s">' + s + '</div>' : '') + '</div>'; }
function small(n) { return n < 30 ? ' <span class="warn">small sample</span>' : ''; }
function drawBrand() {
  $('#brand').innerHTML = Object.entries(D.brands).map(([k, b]) => '<button data-b="' + k + '" class="' + (k === brand ? 'on' : '') + '">' + b.label + '</button>').join('');
  $('#brand').querySelectorAll('button').forEach((b) => b.onclick = () => { brand = b.dataset.b; if (!D.brands[brand].cities[city]) city = 'All cities'; draw(); });
}
function drawOverview() {
  const B = D.brands[brand];
  $('#lede').textContent = B.label + ': ' + num(B.homes) + ' homes reached R2P in the 12 months to 28 Nov 2026. For each city: full homes and kitchen-only projects, what they spent, how big the home and kitchen were, and the modules, finishes, carcass materials, handles and accessories most of them used.';
  const rows = Object.entries(B.cities).map(([c, x]) => {
    const f = x.full, k = x.kitchenOnly;
    return '<tr class="click' + (c === city ? ' sel' : '') + '" data-c="' + esc(c) + '"><td><b>' + esc(c) + '</b></td><td class="n">' + num(x.homes) + '</td>'
      + '<td class="n">' + num(f.homes) + '</td><td class="n">' + lakh(f.budget?.mean) + '</td><td class="n">' + lakh(f.budget?.median) + '</td><td class="n">' + num(f.sqft?.median) + '</td>'
      + '<td class="n">' + num(k.homes) + '</td><td class="n">' + lakh(k.budget?.mean) + '</td><td class="n">' + lakh(k.budget?.median) + '</td><td class="n">' + m(k.kitchen.baseM?.median) + '</td><td class="n">' + m(k.kitchen.wallM?.median) + '</td></tr>';
  }).join('');
  $('#overview').innerHTML = '<tr><th rowspan="2">City</th><th class="n" rowspan="2">R2P homes</th><th colspan="4" style="text-align:center">Full homes</th><th colspan="5" style="text-align:center">Kitchen only</th></tr>'
    + '<tr><th class="n">Homes</th><th class="n">Average budget</th><th class="n">Median budget</th><th class="n">Home size, sq ft</th><th class="n">Homes</th><th class="n">Average budget</th><th class="n">Median budget</th><th class="n">Base run</th><th class="n">Wall run</th></tr>' + rows;
  $('#overview').querySelectorAll('tr[data-c]').forEach((tr) => tr.onclick = () => { city = tr.dataset.c; draw(); document.getElementById('city').scrollIntoView({ behavior: 'smooth' }); });
}
function modTable(list, total, t) {
  const rows = list.filter((x) => !cabinetsOnly || x.box).sort((a, b) => b.homes - a.homes).slice(0, 50 * (cabinetsOnly ? 1 : 2));
  if (!rows.length) return '<p class="note">Not on any of these quotes in this room.</p>';
  const max = rows[0].share;
  if (t !== 'modules') return '<div class="scroll"><table><tr><th class="n">#</th><th>' + esc(TAB_NOUN[t][0].toUpperCase() + TAB_NOUN[t].slice(1)) + '</th><th>Kind</th><th>Share of homes</th><th class="n">Homes</th><th class="n">Quantity a home</th></tr>'
    + rows.map((x, i) => '<tr><td class="n">' + (i + 1) + '</td><td>' + (x.hex ? '<span class="sw" style="background:' + esc(x.hex) + '"></span>' : '') + '<span class="code">' + esc(x.code) + '</span>' + (x.name ? '<br><span class="note">' + esc(x.name) + '</span>' : '') + '</td><td class="note">' + esc(x.kind) + '</td><td><div class="share"><i style="width:' + Math.max(4, 80 * x.share / max) + 'px"></i>' + pct(x.share) + '</div></td><td class="n">' + num(x.homes) + '</td><td class="n">' + (x.qty != null ? num(x.qty) + ' ' + esc(x.unit ?? '') : '-') + '</td></tr>').join('') + '</table></div>';
  return '<div class="scroll"><table><tr><th class="n">#</th><th>Module</th><th>Share of homes</th><th class="n">Homes</th><th class="n">Pieces a home</th><th class="n">Usual width</th></tr>'
    + rows.map((x, i) => '<tr><td class="n">' + (i + 1) + '</td><td><span class="code">' + esc(x.code) + '</span><br><span class="note">' + esc(x.name) + '</span></td><td><div class="share"><i style="width:' + Math.max(4, 80 * x.share / max) + 'px"></i>' + pct(x.share) + '</div></td><td class="n">' + num(x.homes) + '</td><td class="n">' + x.perHome + '</td><td class="n">' + (x.width ? num(x.width) + ' mm' : '-') + '</td></tr>').join('') + '</table></div>';
}
function scopePanel(key, title, x, rooms) {
  if (!x.homes) return '<div class="panel"><h2>' + title + '</h2><p class="note">No homes of this kind in this city.</p></div>';
  const r = room[key] && rooms.includes(room[key]) ? room[key] : rooms[0];
  const b = x.budget, k = x.kitchen;
  let h = '<div class="panel"><h2>' + title + ': ' + num(x.homes) + ' homes' + small(x.homes) + '</h2><div class="cards">'
    + card(lakh(b?.mean), 'average budget', 'median ' + lakh(b?.median) + ', middle half ' + lakh(b?.p25) + ' to ' + lakh(b?.p75))
    + card(x.sqft ? num(x.sqft.median) + ' sq ft' : '-', 'typical home size', x.sqft ? 'middle half ' + num(x.sqft.p25) + ' to ' + num(x.sqft.p75) + ', from ' + num(x.sqft.n) + ' homes' : 'not recorded')
    + card(m(k.baseM?.median), 'kitchen base run', k.baseM ? 'middle half ' + m(k.baseM.p25) + ' to ' + m(k.baseM.p75) : '')
    + card(m(k.wallM?.median), 'kitchen wall run', k.wallM ? 'middle half ' + m(k.wallM.p25) + ' to ' + m(k.wallM.p75) : '')
    + card(k.withTall ? pct(k.withTall.share) : '-', 'kitchens with a tall unit', k.talls ? 'those have ' + k.talls.mean.toFixed(1) + ' on average' : '')
    + (key === 'full' ? card(m(x.wardrobeM?.median), 'wardrobe run a bedroom', x.wardrobeM ? 'middle half ' + m(x.wardrobeM.p25) + ' to ' + m(x.wardrobeM.p75) : '') : '')
    + '</div>';
  if (key === 'full' && x.byBhk.length) h += '<h3>By BHK</h3><div class="scroll"><table><tr><th>BHK</th><th class="n">Homes</th><th class="n">Average budget</th><th class="n">Median budget</th><th class="n">Home size, sq ft</th></tr>'
    + x.byBhk.map((y) => '<tr><td>' + esc(y.bhk) + '</td><td class="n">' + num(y.homes) + '</td><td class="n">' + lakh(y.budget?.mean) + '</td><td class="n">' + lakh(y.budget?.median) + '</td><td class="n">' + num(y.sqft?.median) + '</td></tr>').join('') + '</table></div>';
  const t = tab[key] ?? 'modules', tr = t === 'accessories' ? ['Whole home'] : rooms, r2 = tr.includes(r) ? r : tr[0];
  h += '<h3>Most used, top 50</h3><div class="bar"><span class="seg">' + TABS.map(([id, label]) => '<button data-k="' + key + '" data-t="' + id + '" class="' + (id === t ? 'on' : '') + '">' + label + '</button>').join('') + '</span></div><div class="bar">'
    + (tr.length > 1 ? '<span class="seg">' + tr.map((rm) => '<button data-k="' + key + '" data-r="' + rm + '" class="' + (rm === r2 ? 'on' : '') + '">' + rm + '</button>').join('') + '</span>' : '<span class="note">' + (t === 'accessories' ? 'Whole home: the quote holds hardware for the home, not for a room.' : r2) + '</span>')
    + '<span style="flex:1"></span><button class="btn small" data-csv="' + key + '|' + t + '|' + r2 + '">' + (dl ? 'Download' : 'Copy') + ' this list as CSV</button>'
    + '</div><p class="note" id="msg-' + key + '"></p>' + modTable(x[t]?.[r2] ?? [], x.homes, t) + '</div>';
  return h;
}
function drawCity() {
  const x = D.brands[brand].cities[city];
  const sc = Object.entries(x.scopes).sort((a, b) => b[1] - a[1]);
  const LABEL = { full: 'full home', klb: 'kitchen, living, some bedrooms', kb: 'kitchen and bedrooms', kl: 'kitchen and living', lb: 'living and bedrooms', k: 'kitchen only', b: 'bedrooms only', l: 'living only', o: 'other rooms only' };
  $('#city').innerHTML = '<h2>' + esc(city) + ' (' + D.brands[brand].label + ')</h2>'
    + '<div class="chips">' + Object.keys(D.brands[brand].cities).map((c) => '<button class="chip' + (c === city ? ' on' : '') + '" data-c="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>'
    + '<p class="note">' + num(x.homes) + ' R2P homes: ' + sc.map(([k, n]) => num(n) + ' ' + LABEL[k] + ' (' + pct(n / x.homes) + ')').join(', ') + '.' + (x.otherCities ? ' Other cities: ' + esc(x.otherCities.join(', ')) + '.' : '') + '</p>'
    + '<div class="bar"><span class="seg" id="cab"><button data-v="1" class="' + (cabinetsOnly ? 'on' : '') + '">Main items only</button><button data-v="0" class="' + (cabinetsOnly ? '' : 'on') + '">With fillers, panels, screws and small parts</button></span></div>'
    + '<div class="grid2">' + scopePanel('k', 'Kitchen only', x.kitchenOnly, ['Kitchen']) + scopePanel('full', 'Full homes', x.full, ['Kitchen', 'Bedroom', 'Living']) + '</div>';
  $('#city').querySelectorAll('.chip').forEach((b) => b.onclick = () => { city = b.dataset.c; draw(); });
  $('#cab').querySelectorAll('button').forEach((b) => b.onclick = () => { cabinetsOnly = b.dataset.v === '1'; drawCity(); });
  $('#city').querySelectorAll('button[data-t]').forEach((b) => b.onclick = () => { tab[b.dataset.k] = b.dataset.t; drawCity(); });
  $('#city').querySelectorAll('button[data-r]').forEach((b) => b.onclick = () => { room[b.dataset.k] = b.dataset.r; drawCity(); });
  $('#city').querySelectorAll('button[data-csv]').forEach((b) => b.onclick = () => {
    const [k, t, rm] = b.dataset.csv.split('|'), kk = k === 'k' ? 'kitchenOnly' : 'full', bl = D.brands[brand].label;
    const rows = moduleRows((B, c, k2, r2, t2) => B.label === bl && c === city && k2 === kk && r2 === rm && t2 === t).filter((r, i) => i === 0 || !cabinetsOnly || r[9] === 'yes');
    give(('city-report-' + city + '-' + SCOPE_NAME[kk] + '-' + t + '-' + rm).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.csv', rows, document.getElementById('msg-' + k));
  });
}
const SCOPE_NAME = { full: 'Full home', kitchenOnly: 'Kitchen only' };
const csvCell = (v) => { const t = v == null ? '' : String(v); return /[",\\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\\n') + '\\n';
function summaryRows() {
  const rows = [['Brand', 'City', 'Kind of home', 'BHK', 'Homes', 'Average budget (Rs)', 'Median budget (Rs)', 'Budget 25th percentile (Rs)', 'Budget 75th percentile (Rs)', 'Home size median (sq ft)', 'Homes with a size', 'Kitchen base run median (m)', 'Kitchen wall run median (m)', 'Kitchens with a tall unit (share)', 'Tall units in those kitchens (average)', 'Wardrobe run a bedroom median (m)']];
  for (const [b, B] of Object.entries(D.brands)) for (const [c, x] of Object.entries(B.cities)) for (const k of ['full', 'kitchenOnly']) {
    const y = x[k];
    rows.push([B.label, c, SCOPE_NAME[k], 'All', y.homes, y.budget?.mean, y.budget?.median, y.budget?.p25, y.budget?.p75, y.sqft?.median, y.sqft?.n, y.kitchen.baseM?.median, y.kitchen.wallM?.median, y.kitchen.withTall?.share, y.kitchen.talls?.mean, k === 'full' ? y.wardrobeM?.median : '']);
    if (k === 'full') for (const z of y.byBhk) rows.push([B.label, c, SCOPE_NAME[k], z.bhk, z.homes, z.budget?.mean, z.budget?.median, z.budget?.p25, z.budget?.p75, z.sqft?.median, z.sqft?.n, '', '', '', '', '']);
  }
  return rows;
}
function moduleRows(only) {
  const rows = [['Brand', 'City', 'Kind of home', 'Tab', 'Room', 'Rank', 'SKU or module code', 'Description', 'Kind', 'Main item', 'Homes with it', 'Homes of this kind', 'Share of homes', 'Pieces a home (modules)', 'Usual width mm (modules)', 'Quantity a home, whole home (median)', 'Unit']];
  for (const [b, B] of Object.entries(D.brands)) for (const [c, x] of Object.entries(B.cities)) for (const k of ['full', 'kitchenOnly']) for (const [t, label] of TABS) for (const [rm, list] of Object.entries(x[k][t] ?? {})) {
    if (only && !only(B, c, k, rm, t)) continue;
    let main = 0, part = 0;
    for (const mo of list) rows.push([B.label, c, SCOPE_NAME[k], label, rm, mo.box ? ++main : ++part, mo.code, mo.name, t === 'modules' ? (mo.box ? 'Cabinet' : 'Filler, panel or part') : mo.kind, mo.box ? 'yes' : 'no', mo.homes, x[k].homes, mo.share, t === 'modules' ? mo.perHome : '', t === 'modules' ? mo.width : '', t === 'modules' ? '' : mo.qty, t === 'modules' ? 'pieces' : mo.unit]);
  }
  return rows;
}
let dl = null;
async function give(filename, rows, msgEl) {
  const text = toCsv(rows), say = (t) => { if (msgEl) msgEl.textContent = t; };
  if (dl) {
    try { await dl.save({ filename, data: text }); say('Saved ' + filename + '.'); return; }
    catch (e) { if (e && e.code === 'declined') { say('Not saved.'); return; } }
  }
  try { await navigator.clipboard.writeText(text); say('Copied ' + (rows.length - 1) + ' rows as CSV: paste them into a sheet.'); }
  catch { say('This view cannot save or copy files; select the table and copy it instead.'); }
}
$('#dl-sum').onclick = () => give('city-report-summary.csv', summaryRows(), $('#dl-msg'));
$('#dl-mod').onclick = () => give('city-report-top-skus.csv', moduleRows(), $('#dl-msg'));
(async () => {
  try { dl = window.claude?.use ? await window.claude.use('downloads') : null; } catch { dl = null; }
  if (!dl) { $('#dl-sum').textContent = 'Copy city summary CSV'; $('#dl-mod').textContent = 'Copy top SKUs CSV'; } else drawCity();
})();
function draw() { drawBrand(); drawOverview(); drawCity(); }
$('#rules').innerHTML = Object.values(D.rule).map((t) => '<li>' + esc(t) + '</li>').join('') + '<li>Average is the mean; median is the middle home; the middle half runs from the 25th to the 75th percentile. A city or kind of home with under 30 homes is marked as a small sample.</li><li>Main items only leaves out, for modules, fillers, end panels, loft panels and other parts cut to the site, and for accessories, screws, joinery, brackets and other small fixing parts: most homes carry them, so they would fill the top of every list. Each list keeps its own top 50 of each.</li><li>Quantity a home is the median a home used across the whole home, in the unit the quote uses (sq ft for boards and laminates, sq m for glass, pieces for handles and fittings).</li>';
$('#foot').textContent = 'From HomeLane and DesignCafe quotes at R2P. Counts, averages and module names only: no home, customer, cost or margin. Built ' + D.made.slice(0, 10) + '.';
draw();
</script></body></html>`;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html);
console.log(JSON.stringify({ file: path.relative(process.cwd(), OUT), kb: Math.round(html.length / 1024) }));
