// The storefront: every live SKU, filed by group and type, sortable and filterable by family, group, type, who makes it,
// how it is priced, its offer price and what it has to look at (PD, 21 Oct 2026). Each price shows its MRP struck out and
// its offer price: the discount every client gets, on orders of the offer's minimum and above. A unit opens over the page
// with its picture, its 3D, its family, sizes and finishes, why it costs what it costs, its checks and its card as text.
// data/index.json holds every card light; data/cards/<code>.json each in full (storefront/build.mjs).
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const inr = (n) => (n == null || !isFinite(n) ? '' : `₹${Math.round(n).toLocaleString('en-IN')}`);
const lakh = (n) => (n >= 1e5 ? `₹${(Math.round(n / 1e4) / 10).toString().replace(/\.0$/, '')}L` : inr(n));
const mm = (n) => (typeof n === 'number' ? Math.round(n).toLocaleString('en-IN') : esc(n));
const r1 = (n) => Math.round(n * 10) / 10;
const pctOf = (x) => `${Math.round(x * 100)}%`;
// served by SKU Creator itself at /storefront/ (PD, 22 Oct 2026: one application), else alone (serve.mjs, :5260)
const INSIDE = location.pathname.includes('/storefront/'), EMBEDDED = window.top !== window;
// look only (SKU Creator's server/src/lookOnly.ts sets it): for colleagues, never what a unit costs us, its checks or margins
const LOOK = !!window.SF_LOOK;
const SKU_CREATOR = INSIDE ? '' : 'http://localhost:5195';
if (EMBEDDED) document.documentElement.classList.add('embedded');   // inside SKU Creator's Storefront page: its own bar is above
const PAGE = 60, PER_TYPE = 8;

const D = await (await fetch('data/index.json', { cache: 'no-cache' })).json();
const OFFER = D.meta.offer;
const byCode = new Map(D.cards.map((c) => [c.code, c]));
const typeOf = new Map(D.types.map((t) => [t.key, t]));
const typeRank = new Map(D.types.map((t, i) => [t.key, i]));
for (const c of D.cards) { c._name = c.name.toLowerCase(); c._find = c.find.toLowerCase(); }
const S = { group: 'all', type: '', made: '', shape: '', price: '', sort: 'rec', family: '', perFamily: false, flags: false, closed: false, q: '', open: new Set(), limit: PAGE, list: [] };

const MADE = [['', 'Anyone'], ['Made in our factory', 'Made in our factory'], ['Done on site', 'Done on site'], ['Made to order', 'Made to order'], ['Bought', 'Bought']];
const SHAPES = [['', 'Any way'], ['made', 'Made to measure or to size'], ['one', 'One size'], ['bought', 'Ready-made'], ['rate', 'By a rate'], ['set', 'A set of units']];
const PRICES = [['', 'Any price', 0, Infinity], ['u10', 'Under ₹10K', 0, 1e4], ['10-25', '₹10K to ₹25K', 1e4, 2.5e4], ['25-50', '₹25K to ₹50K', 2.5e4, 5e4], ['50-1l', '₹50K to ₹1L', 5e4, 1e5], ['1-2l', '₹1L to ₹2L', 1e5, 2e5], ['o2l', 'Over ₹2L', 2e5, Infinity]];
const SORTS = [['rec', 'Recommended'], ['low', 'Offer price, low to high'], ['high', 'Offer price, high to low'], ['name', 'Name, A to Z'], ['flags', 'Most to look at'], ['family', 'Biggest families first']].filter(([k]) => !LOOK || k !== 'flags');
const opt = (list, v) => list.map(([k, l]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(l)}</option>`).join('');

// ---- the header
const pol = D.meta.policy.classes;
$('#meta').innerHTML = `<b>${D.meta.units.toLocaleString('en-IN')}</b> live SKUs, every one · <b>${Object.keys(D.families).length.toLocaleString('en-IN')}</b> families · ${D.types.length} types · release ${esc(D.meta.release?.id ?? '')}<br>
  ${LOOK ? '' : '<a href="data/catalogue.txt" target="_blank">The catalogue as text, for an LLM</a> · '}built ${new Date(D.meta.built_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
$('#offer').innerHTML = `<b>Prices, one price version for every app.</b> The MRP is struck out. Each unit shows its <b>${esc(OFFER.label.toLowerCase())}</b>: the discount every client gets by default (${pctOf(pol.modular.discount.min)} off woodwork, ${pctOf(pol.services.discount.min)} off everything else) on an order of <b>${lakh(OFFER.min_order)}</b> or more, and half that discount on an order under it. The design fee is ${pctOf(D.meta.design_fee.pct)} of the order${D.meta.design_fee.large_from ? `, ${pctOf(D.meta.design_fee.large_pct)} from ${lakh(D.meta.design_fee.large_from)}` : ''}, at most ${lakh(D.meta.design_fee.cap)}.${LOOK ? ' These are PD pricing v1: PD\'s prototype prices, not HomeLane\'s.' : ` Set in ${esc(OFFER.from)}; ${esc(OFFER.decided)}.`}`;

// ---- what is shown
const inGroup = (c) => S.group === 'all' || c.group === S.group;
function passes(c) {
  if (!inGroup(c)) return false;
  if (S.type && c.type !== S.type) return false;
  if (S.made && c.made_by !== S.made) return false;
  if (S.shape && c.shape.key !== S.shape) return false;
  if (S.price) { const [, , lo, hi] = PRICES.find((p) => p[0] === S.price); if (c.offer == null || c.unit || c.offer < lo || c.offer >= hi) return false; }
  if (S.family && c.family !== S.family) return false;
  if (S.flags && !(c.fail || c.warn)) return false;
  if (S.closed && !c.closed) return false;
  return true;
}
const STOP = new Set(['with', 'and', 'the', 'for', 'of', 'in', 'on', 'to', 'a', 'an', 'or', 'by', 'at']);
const norm = (s) => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function searchScore(c, toks, whole) {
  let score = 0, hit = 0;
  for (const t of toks) { const w = c.code.toLowerCase() === t ? 30 : c._name.includes(t) ? 3 : c._find.includes(t) ? 1 : 0; if (w) hit++; score += w; }
  if (whole.length > 3 && (c._name.includes(whole) || c._find.includes(whole))) score += 4;
  return { score, every: hit === toks.length && hit > 0, any: hit > 0 };
}
function matching() {
  let cs = D.cards.filter(passes);
  if (S.q.trim()) {
    const all = norm(S.q).split(' ').filter((t) => t.length > 1), toks = all.filter((t) => !STOP.has(t)).length ? all.filter((t) => !STOP.has(t)) : all, whole = norm(S.q);
    const scored = cs.map((c) => ({ c, ...searchScore(c, toks, whole) })).filter((x) => x.any);
    const best = scored.some((x) => x.every) ? scored.filter((x) => x.every) : scored;
    cs = best.sort((a, b) => b.score - a.score).map((x) => x.c);
  }
  if (S.perFamily) { const seen = new Set(); cs = cs.filter((c) => (seen.has(c.family) ? false : seen.add(c.family))); }
  const by = { low: (a, b) => (a.offer ?? 1e12) - (b.offer ?? 1e12), high: (a, b) => (b.offer ?? -1) - (a.offer ?? -1), name: (a, b) => a.name.localeCompare(b.name),
    flags: (a, b) => (b.fail * 10 + b.warn) - (a.fail * 10 + a.warn), family: (a, b) => (D.families[b.family]?.n ?? 1) - (D.families[a.family]?.n ?? 1) || a.name.localeCompare(b.name) }[S.sort];
  if (by) cs = cs.slice().sort(by);
  return cs;
}

// ---- a card
function img(c) {
  const fallback = c.photo ? `this.onerror=null;this.src='${c.photo}'` : "this.onerror=null;this.replaceWith(Object.assign(document.createElement('div'),{className:'none',textContent:'No picture yet'}))";
  if (c.shot) return `<img loading="lazy" src="${c.shot}" alt="" onerror="${fallback}">`;
  if (c.photo) return `<img loading="lazy" src="${c.photo}" alt="">`;
  return '<div class="none"><div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></svg>A service: no picture</div></div>';
}
function priceHTML(c) {
  if (c.mrp == null) return '<span class="np">Not sold: a styling piece</span>';
  const per = c.unit ? `<span class="per"> a ${esc(c.unit)}</span>` : '';
  return `<s>${inr(c.mrp)}</s><b>${inr(c.offer)}</b>${per}<span class="off">${pctOf(c.offer_pct)} off</span>${c.small != null ? `<span class="small">${inr(c.small)} on an order under ${lakh(OFFER.min_order)}</span>` : ''}`;
}
const shapeClass = (c) => ({ made: 'made', bought: 'bought', rate: 'rate', set: 'set' })[c.shape.key] ?? '';
function cardHTML(c, withType) {
  const fam = D.families[c.family], famChip = S.perFamily && fam?.n > 1 ? `<span class="chip fam">${fam.n} in this family</span>` : '';
  const atLine = c.shape.key === 'made' && c.at ? c.at.replace(/, in .*$/, '') : c.at ?? '';
  return `<button class="card" data-code="${esc(c.code)}">
    <div class="img">${img(c)}${c.fail ? `<span class="flag fail" title="${c.fail} failing">${c.fail + c.warn}</span>` : c.warn ? `<span class="flag warn" title="${c.warn} to look at">${c.warn}</span>` : ''}${c.closed ? '<span class="closedtag">Closed to new designs</span>' : ''}</div>
    <div class="body">
      ${withType ? `<div class="tl">${esc(typeOf.get(c.type)?.label ?? '')}</div>` : ''}
      <div class="nm">${esc(c.name)}</div>
      <div class="code">${esc(c.code)} · v${c.version_no}</div>
      <div class="chips"><span class="chip ${shapeClass(c)}">${esc(c.shape.label)}</span><span class="chip">${esc(c.made_by)}</span>${famChip}</div>
      <div class="price">${priceHTML(c)}</div>
      <div class="range">${esc(S.perFamily && fam?.n > 1 && fam.from != null ? `${inr(fam.from)} to ${inr(fam.to)} across the family` : c.range ? `${c.range} mm` : atLine || (c.dims?.w ? `${mm(c.dims.w)} × ${mm(c.dims.h)}${c.dims.d ? ` × ${mm(c.dims.d)}` : ''} mm` : ''))}</div>
    </div></button>`;
}

// ---- the page
const BOUGHT_NOTE = "Bought pieces: each buying price is assumed, worked back from the piece's own price at its class's margin floor (PD, 21 Oct 2026, on the lower side), so their price checks pass by construction until procurement gives real buying prices.";
function controls(n) {
  const groupCards = D.cards.filter(inGroup);
  const types = D.types.filter((t) => groupCards.some((c) => c.type === t.key));
  const fam = S.family ? D.families[S.family] : null;
  $('#filters').innerHTML = `
    <label class="sel"><span>Type</span><select data-k="type"><option value="">Every type</option>${types.map((t) => `<option value="${t.key}" ${S.type === t.key ? 'selected' : ''}>${esc(t.label)} (${groupCards.filter((c) => c.type === t.key).length})</option>`).join('')}</select></label>
    <label class="sel"><span>Made by</span><select data-k="made">${opt(MADE, S.made)}</select></label>
    <label class="sel"><span>Priced</span><select data-k="shape">${opt(SHAPES, S.shape)}</select></label>
    <label class="sel"><span>Offer price</span><select data-k="price">${opt(PRICES.map((p) => [p[0], p[1]]), S.price)}</select></label>
    <label class="sel"><span>Sort</span><select data-k="sort">${opt(SORTS, S.sort)}</select></label>
    <button class="fchip ${S.perFamily ? 'on' : ''}" data-t="perFamily">One card per family</button>
    ${LOOK ? '' : `<button class="fchip ${S.flags ? 'on' : ''}" data-t="flags"><i style="background:var(--warn)"></i>Has something to look at</button>`}
    <button class="fchip ${S.closed ? 'on' : ''}" data-t="closed">Closed to new designs</button>
    <span class="count"><b>${n.toLocaleString('en-IN')}</b> shown${S.type || S.made || S.shape || S.price || S.family || S.flags || S.closed || S.perFamily || S.sort !== 'rec' ? ' · <button class="link" data-clear>Clear</button>' : ''}</span>
    ${fam ? `<div class="famband">Family: <b>${esc(fam.name)}</b>, ${fam.n} SKUs${fam.from != null ? `, ${inr(fam.from)} to ${inr(fam.to)}` : ''} <button class="link" data-unfam>Show every family</button></div>` : ''}`;
}
function render() {
  const n = (g) => D.cards.filter((c) => g === 'all' || c.group === g).length;
  $('#groups').innerHTML = [{ key: 'all', label: 'Everything' }, ...D.groups].map((g) => `<button data-g="${g.key}" class="${S.group === g.key ? 'on' : ''}">${esc(g.label)}<span>${n(g.key).toLocaleString('en-IN')}</span></button>`).join('');
  const cs = matching();
  controls(cs.length);
  const main = $('#main');
  // a search, a sort or a family: one grid, a page at a time
  if (S.q.trim() || S.sort !== 'rec' || S.family) {
    S.list = cs.map((c) => c.code);
    const shown = cs.slice(0, S.limit);
    main.innerHTML = (S.q.trim() ? `<p class="results-h"><b>${cs.length.toLocaleString('en-IN')}</b> ${cs.length === 1 ? 'unit matches' : 'units match'} “${esc(S.q)}”</p>` : '') +
      (cs.length ? `<div class="grid">${shown.map((c) => cardHTML(c, true)).join('')}</div>${cs.length > shown.length ? `<p class="more"><button class="ib" data-more>Show ${Math.min(PAGE, cs.length - shown.length)} more of ${(cs.length - shown.length).toLocaleString('en-IN')}</button></p>` : ''}`
        : '<p class="empty">Nothing matches. Try fewer words or filters, or the kind of thing (base cabinet, wardrobe, ceiling).</p>');
    return;
  }
  // recommended: by group and type, the units each type shows first, then the rest on asking
  let html = '', list = [];
  const groups = S.group === 'all' ? D.groups : D.groups.filter((g) => g.key === S.group);
  for (const g of groups) {
    const types = D.types.filter((t) => t.group === g.key).map((t) => ({ t, cs: cs.filter((c) => c.type === t.key) })).filter((x) => x.cs.length);
    if (!types.length) continue;
    html += `<h1 class="group-h">${esc(g.label)} <span>${types.reduce((a, x) => a + x.cs.length, 0).toLocaleString('en-IN')}</span></h1>`;
    if (!LOOK && (g.key === 'furniture' || g.key === 'appliances')) html += `<div class="banner">${esc(BOUGHT_NOTE)}</div>`;
    for (const { t, cs: tcs } of types) {
      const open = S.open.has(t.key) || S.type === t.key, shown = open ? tcs.slice(0, Math.max(S.limit, PER_TYPE)) : tcs.slice(0, PER_TYPE);
      list.push(...shown.map((c) => c.code));
      html += `<section class="type"><div class="type-h"><h2>${esc(t.label)}</h2><span class="n">${tcs.length.toLocaleString('en-IN')}${tcs.length !== t.n ? ` of ${t.n.toLocaleString('en-IN')}` : ''}</span><p>${esc(t.what)}</p></div>
        <div class="grid">${shown.map((c) => cardHTML(c)).join('')}</div>
        ${tcs.length > shown.length ? `<p class="more"><button class="ib" data-type="${t.key}">${open ? `Show ${Math.min(PAGE, tcs.length - shown.length)} more` : `Show all ${tcs.length.toLocaleString('en-IN')} ${esc(t.label.toLowerCase())}`}</button></p>` : ''}</section>`;
    }
  }
  S.list = list;
  main.innerHTML = html || '<p class="empty">Nothing here with these filters.</p>';
}

// ---- a unit, over the page
const cache = new Map();
const full = async (code) => cache.get(code) ?? cache.set(code, await (await fetch(`data/cards/${encodeURIComponent(code)}.json`)).json()).get(code);
function windowBar(w) {
  if (!w || !w.window?.low || !w.stated) return '';
  const { low, target, high } = w.window, lo = Math.min(low * 0.85, w.stated * 0.95), hi = Math.max(high * 1.12, w.stated * 1.05), at = (x) => `${((x - lo) / (hi - lo)) * 100}%`;
  return `<div class="window" style="--lo:${at(low)};--hi:${at(high)}">
    <div class="track"></div>
    <div class="tick" style="left:${at(low)}">floor ${inr(low)}</div><div class="tick" style="left:${at(target)}">target ${inr(target)}</div><div class="tick" style="left:${at(high)}">ceiling ${inr(high)}</div>
    <div class="mark" style="left:${at(w.stated)}" title="MRP"></div><div class="mlabel" style="left:${at(w.stated)}">MRP ${inr(w.stated)}</div></div>
    <p class="src" style="margin:-6px 0 12px">The window is for the MRP: at its floor the unit still earns its margin floor at the deepest discount.</p>`;
}
function costTable(w) {
  if (!w?.lines?.length) return '';
  const order = ['Board', 'Finish', 'Edge band', 'Hardware', 'Fabrication', 'Site work', 'Fabric, stitching and fitting', 'Bought in', 'Buying price', 'Other', 'Delivery and fitting'];
  const groups = [...new Set(w.lines.map((l) => l.group))].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const multi = new Set(w.lines.map((l) => l.class)).size > 1;
  let rows = '';
  for (const g of groups) {
    const ls = w.lines.filter((l) => l.group === g), sum = ls.reduce((a, l) => a + l.amount, 0);
    rows += `<tr class="g"><td colspan="3">${esc(g)}</td><td class="n">${inr(sum)}</td><td></td></tr>`;
    for (const l of ls) {
      const rc = l.rate_card, range = rc && rc.low != null && rc.high != null && rc.low !== rc.high ? `market ${inr(rc.low)} to ${inr(rc.high)}, typical ${inr(rc.typical)}` : rc?.note ?? '';
      rows += `<tr><td>${esc(l.label)}${rc?.assumed ? '<span class="pill assumed">assumed</span>' : ''}${multi ? `<span class="pill cls">${esc(l.class === 'modular' ? 'woodwork' : l.class)}</span>` : ''}</td>
        <td class="n">${r1(l.qty)} ${esc(l.unit)}</td><td class="n">${l.rate < 100 && l.rate % 1 ? `₹${l.rate.toFixed(2)}` : inr(l.rate)}</td><td class="n">${inr(l.amount)}</td>
        <td><span class="src" title="${esc(range)}">${rc?.link ? `<a href="${esc(rc.link)}" target="_blank" rel="noopener">${esc(l.source && !/^https?:/.test(l.source) ? l.source : 'source')}</a>` : esc((l.source ?? '').slice(0, 40))}</span></td></tr>`;
    }
  }
  const markups = (w.by_class ?? []).map((x) => `<tr><td colspan="3">${esc(x.label)}: ${inr(x.cost)} × ${x.markup}</td><td class="n">${inr(x.price)}</td><td></td></tr>`).join('');
  return `<table class="t"><thead><tr><th>What it costs us</th><th class="n">Qty</th><th class="n">Rate</th><th class="n">₹</th><th>Rate from</th></tr></thead><tbody>${rows}
    <tr class="tot"><td colspan="3">Full cost, made${w.basis === 'made' ? ', delivered and fitted' : ' or bought, done and fitted'}</td><td class="n">${inr(w.full)}</td><td></td></tr>
    ${markups}<tr class="tot"><td colspan="3">The rule's price (MRP)</td><td class="n">${inr(w.rule_price)}</td><td></td></tr>
    <tr class="tot"><td colspan="3">MRP as listed${w.diff != null && Math.abs(w.diff) >= 0.01 ? ` (${w.diff > 0 ? '+' : ''}${r1(w.diff * 100)}% on the rule)` : ''}</td><td class="n">${inr(w.stated)}</td><td></td></tr></tbody></table>`;
}
function sizesTable(c) {
  if (!c.sizes.length) return '';
  const off = c.price.offer_pct ?? 0, o = (x) => (x == null ? null : Math.round(x * (1 - off)));
  return `<div class="sec"><h3>Sizes</h3><table class="t"><thead><tr><th></th><th class="n">From</th><th class="n">To</th><th class="n">Steps</th><th class="n">Catalogue size</th><th class="n">Offer price across it</th></tr></thead><tbody>
    ${c.sizes.map((z) => `<tr><td>${esc(z.label)}</td><td class="n">${mm(z.min)}</td><td class="n">${mm(z.max)}</td><td class="n">${z.step ? mm(z.step) : ''}</td><td class="n">${mm(z.ref ?? '')}</td><td class="n">${z.at_min != null && z.at_min !== z.at_max ? `${inr(o(z.at_min))} to ${inr(o(z.at_max))}` : ''}</td></tr>`).join('')}
    </tbody></table><p class="src" style="margin:6px 0 0">In mm. Priced across each by ${esc(c.sizes[0].by)}, as SpaceCraft prices it.</p></div>`;
}
function finishes(c) {
  const f = c.facts.finishes;
  if (!f) return '';
  const off = c.price.offer_pct ?? 0, max = Math.max(...f.ladder.map((x) => x.price)), min = Math.min(...f.ladder.map((x) => x.price));
  return `<div class="sec"><h3>Offer price in every front finish</h3><div class="ladder">${f.ladder.map((x) => `<div class="rung ${x.base ? 'base' : ''}"><span>${esc(x.label)} ${x.base ? '<small>priced in</small>' : x.offered ? '<small>offered</small>' : ''}</span>
    <div class="bar" style="width:${20 + ((x.price - min) / Math.max(1, max - min)) * 80}%"></div><span class="n">${inr(x.price * (1 - off))} <s>${inr(x.price)}</s></span></div>`).join('')}</div>
    <p class="src" style="margin:8px 0 0">Each on the board that finish goes on here, at its catalogue size. "Offered" finishes are the ones its shutter slot lists; the rest come from the finish library.</p></div>`;
}
function boards(c) {
  const b = c.facts.boards;
  if (!b) return '';
  const name = { 'bwr-plywood': 'BWR plywood', 'bwp-plywood': 'BWP plywood', hdhmr: 'HDHMR', mdf: 'MDF', 'particle-board': 'Pre-lam particle board' };
  const cell = (k, d, opts) => `<div class="stat"><div class="k">${k}</div><div class="v" style="font-size:16px">${esc(name[d] ?? d ?? 'not stated')}</div><div class="s">${opts.filter((o) => o !== d).length ? `or ${opts.filter((o) => o !== d).map((o) => name[o] ?? o).join(', ')}` : 'no other board'}</div></div>`;
  return `<div class="sec"><h3>Boards (${esc(b.zone)} zone)</h3><div class="boards">${cell('Carcass', b.carcass, b.carcass_options)}${b.shutter ? cell('Shutters', b.shutter, b.shutter_options) : ''}</div></div>`;
}
function checks(c) {
  const ic = { fail: '✕', warn: '!', pass: '✓', info: 'i' }, order = { fail: 0, warn: 1, pass: 2, info: 3 };
  return `<div class="sec"><h3>Checks</h3><ul class="checks">${c.checks.slice().sort((a, b) => order[a.level] - order[b.level]).map((x) => `<li class="${x.level}"><span class="ic">${ic[x.level]}</span><span>${esc(x.text)}</span></li>`).join('') || '<li class="pass"><span class="ic">✓</span><span>Nothing to look at.</span></li>'}</ul></div>`;
}
function family(c) {
  if (!(c.family_n > 1)) return '';
  return `<div class="sec"><div class="row"><h3>Its family: ${esc(c.family_name)}, ${c.family_n} SKUs</h3><button class="ib" data-fam="${esc(c.family)}">Show the family</button></div>
    <div class="members">${c.family_members.map((m) => `<button class="member ${m.code === c.code ? 'on' : ''}" data-go="${esc(m.code)}"><span>${esc(m.name)}</span><small>${esc(m.code)}${m.offer != null ? ` · ${inr(m.offer)}` : ''}</small></button>`).join('')}${c.family_n > c.family_members.length ? `<span class="src">and ${c.family_n - c.family_members.length} more</span>` : ''}</div></div>`;
}
let tab = 'room';
function media(c) {
  const tabs = [c.shot && ['room', 'In a room'], c.photo && ['photo', 'Store photo'], c.model && ['3d', 'Turn in 3D']].filter(Boolean);
  if (!tabs.length) return '';
  if (!tabs.some(([k]) => k === tab)) tab = tabs[0][0];
  const body = tab === '3d' ? `<iframe src="room.html?code=${encodeURIComponent(c.code)}&i=1" title="3D"></iframe>` : `<img src="${tab === 'photo' ? c.photo : c.shot}" alt="" onerror="this.onerror=null;${c.photo ? `this.src='${c.photo}'` : "this.style.visibility='hidden'"}">`;
  return `<div class="media">${body}${tabs.length > 1 ? `<div class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}</div>`;
}
async function open(code) {
  if (!byCode.has(code)) return;
  const c = await full(code), w = c.why, p = c.price, i = S.list.indexOf(code);
  const fail = (c.checks ?? []).filter((x) => x.level === 'fail').length, warn = (c.checks ?? []).filter((x) => x.level === 'warn').length;
  const sizes = c.sizes.find((z) => z.at_min != null && z.at_min !== z.at_max), per = p.unit ? ` <small>a ${esc(p.unit)}</small>` : '';
  $('#panelIn').innerHTML = `
    <div class="p-bar"><span class="crumb">${esc(c.group_label)} › ${esc(c.type_label)}</span><span class="btns">
      <button class="ib" data-nav="-1" ${i <= 0 ? 'disabled' : ''} title="Previous">‹</button><button class="ib" data-nav="1" ${i < 0 || i >= S.list.length - 1 ? 'disabled' : ''} title="Next">›</button>
      <button class="ib" data-close title="Close (Esc)">✕</button></span></div>
    ${media(c)}
    <div class="sec"><h1>${esc(c.name)}</h1>
      <div class="idline"><code>${esc(c.code)}</code>${c.aliases?.length ? `<span>also ${esc(c.aliases.join(', '))}</span>` : ''}<span>SKU Creator v${c.version_no}</span><span>${c.closed ? 'closed to new designs' : 'live'}</span><span>${esc(c.category ?? '')}</span>
        ${LOOK ? '' : `<a href="${SKU_CREATOR}/sku/${esc(c.sku_id)}" ${EMBEDDED ? `target="_top" data-app="/sku/${esc(c.sku_id)}"` : 'target="_blank" rel="noopener"'}>Open in SKU Creator</a>`}</div>
      <div class="idline" style="margin-top:4px"><span class="pill ${c.named === 'by rule' ? 'assumed' : 'cls'}">${{ proposed: 'proposed name', 'by rule': 'name by rule', store: 'store name' }[c.named] ?? c.named}</span>${c.store_name && c.store_name !== c.name ? `<span>Catalogue name: ${esc(c.store_name)}</span>` : ''}</div>
      <div class="chips" style="margin-top:10px"><span class="chip ${shapeClass(c)}">${esc(c.shape.label)}</span><span class="chip">${esc(c.made_by)}</span>${w ? `<span class="chip">${esc(w.class_label)} ×${w.policy?.markup ?? ''}</span>` : ''}${fail ? `<span class="chip" style="background:#fde3e3;color:#a2141a">${fail} failing</span>` : ''}${warn ? `<span class="chip" style="background:#fff0e3;color:#a2541a">${warn} to look at</span>` : ''}</div>
      <div class="bigprice">
        ${p.mrp == null ? '<div class="stat"><div class="k">Price</div><div class="v">Not sold</div><div class="s">a styling piece</div></div>' : `
        <div class="stat"><div class="k">MRP</div><div class="v"><s>${inr(p.mrp)}</s>${per}</div><div class="s">struck out</div></div>
        <div class="stat hl"><div class="k">${esc(OFFER.label)}</div><div class="v">${inr(p.offer)}${per}</div><div class="s">${pctOf(p.offer_pct)} off, every client, on orders of ${lakh(p.min_order)} and above${p.at ? `; ${esc(p.at)}` : ''}</div></div>
        ${p.small != null ? `<div class="stat"><div class="k">Order under ${lakh(p.min_order)}</div><div class="v">${inr(p.small)}${per}</div><div class="s">${r1(p.small_pct * 100)}% off: half the discount</div></div>` : ''}
        ${LOOK ? '' : `<div class="stat"><div class="k">Deepest discount</div><div class="v">${inr(p.deepest)}${per}</div><div class="s">${pctOf(p.discount_max)} off: as far as SpaceCraft goes to fit a budget, on an order of ${lakh(p.min_order)} or more</div></div>`}
        ${w?.full ? `<div class="stat"><div class="k">What it costs us</div><div class="v">${inr(w.full)}</div><div class="s">${w.basis === 'made' ? 'made, delivered and fitted' : 'bought or done, and fitted'}${p.offer_margin != null ? `; a ${pctOf(p.offer_margin)} margin at the offer price` : ''}</div></div>` : ''}`}
        ${sizes ? `<div class="stat"><div class="k">Across its ${esc(sizes.label.toLowerCase())}</div><div class="v" style="font-size:16px">${inr(sizes.at_min * (1 - (p.offer_pct ?? 0)))} to ${inr(sizes.at_max * (1 - (p.offer_pct ?? 0)))}</div><div class="s">offer price, ${mm(sizes.min)} to ${mm(sizes.max)} mm</div></div>` : ''}
      </div></div>
    <div class="sec"><h3>What it is</h3><p class="desc">${esc(c.description)}</p></div>
    ${family(c)}${sizesTable(c)}${finishes(c)}${boards(c)}
    ${w ? `<div class="sec"><h3>Why its MRP is ${p.mrp == null ? 'what it is' : inr(w.stated)}</h3><p class="summary">${esc(w.summary)}</p>${windowBar(w)}${costTable(w)}</div>` : ''}
    ${LOOK ? '' : checks(c)}
    ${LOOK ? '' : `<div class="sec"><div class="row"><h3>As an LLM reads it</h3><button class="ib" data-copy>Copy</button></div><pre class="text">${esc(c.text)}</pre></div>`}
    <div class="foot">${LOOK ? `The catalogue as at SpaceCraft's release ${esc(D.meta.release?.id ?? '')}. Prices are PD pricing v1: PD's prototype prices, not HomeLane's.`
      : `Written from SKU Creator's data (its live version and the price rule) and SpaceCraft's release ${esc(D.meta.release?.id ?? '')}. Internal: shows what each unit costs us.`}</div>`;
  $('#panel').classList.add('open'); $('#panel').setAttribute('aria-hidden', 'false'); $('#scrim').hidden = false; $('#panel').scrollTop = 0;
  if (decodeURIComponent(location.hash.slice(1)) !== code) history.replaceState(null, '', `#${encodeURIComponent(code)}`);
  if (EMBEDDED) window.parent.postMessage({ type: 'sku-creator:card', code }, location.origin);   // SKU Creator's address follows the card
  $('#panel').dataset.code = code;
}
function close() {
  $('#panel').classList.remove('open'); $('#panel').setAttribute('aria-hidden', 'true'); $('#scrim').hidden = true;
  $('#panelIn').innerHTML = ''; history.replaceState(null, '', location.pathname + location.search);
  if (EMBEDDED) window.parent.postMessage({ type: 'sku-creator:card', code: null }, location.origin);
}

// ---- events
const reset = () => { S.limit = PAGE; };
$('#groups').addEventListener('click', (e) => { const b = e.target.closest('button[data-g]'); if (!b) return; S.group = b.dataset.g; S.type = ''; reset(); render(); scrollTo({ top: 0 }); });
$('#filters').addEventListener('change', (e) => { const s = e.target.closest('select[data-k]'); if (!s) return; S[s.dataset.k] = s.value; reset(); render(); });
$('#filters').addEventListener('click', (e) => {
  const t = e.target.closest('[data-t]'); if (t) { S[t.dataset.t] = !S[t.dataset.t]; reset(); render(); return; }
  if (e.target.closest('[data-clear]')) { Object.assign(S, { type: '', made: '', shape: '', price: '', sort: 'rec', family: '', perFamily: false, flags: false, closed: false }); reset(); render(); return; }
  if (e.target.closest('[data-unfam]')) { S.family = ''; reset(); render(); }
});
$('#main').addEventListener('click', (e) => {
  const more = e.target.closest('[data-more]'); if (more) { S.limit += PAGE; render(); return; }
  const tb = e.target.closest('[data-type]'); if (tb) { if (S.open.has(tb.dataset.type)) S.limit += PAGE; else { S.open.add(tb.dataset.type); S.limit = PAGE; } render(); return; }
  const b = e.target.closest('.card'); if (b) open(b.dataset.code);
});
let typing = 0;
$('#q').addEventListener('input', (e) => { clearTimeout(typing); typing = setTimeout(() => { S.q = e.target.value; reset(); render(); }, 140); });
$('#scrim').addEventListener('click', close);
$('#panel').addEventListener('click', async (e) => {
  if (e.target.closest('[data-close]')) return close();
  const nav = e.target.closest('[data-nav]');
  if (nav) { const i = S.list.indexOf($('#panel').dataset.code) + Number(nav.dataset.nav); if (S.list[i]) open(S.list[i]); return; }
  const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; open($('#panel').dataset.code); return; }
  const go = e.target.closest('[data-go]'); if (go) { open(go.dataset.go); return; }
  const fam = e.target.closest('[data-fam]'); if (fam) { S.family = fam.dataset.fam; S.group = 'all'; S.q = ''; $('#q').value = ''; reset(); close(); render(); scrollTo({ top: 0 }); return; }
  const cp = e.target.closest('[data-copy]');
  if (cp) { try { await navigator.clipboard.writeText((await full($('#panel').dataset.code)).text); cp.textContent = 'Copied'; } catch { cp.textContent = 'Select and copy'; } setTimeout(() => { cp.textContent = 'Copy'; }, 1400); }
});
addEventListener('keydown', (e) => {
  if (e.key === '/' && document.activeElement !== $('#q')) { e.preventDefault(); $('#q').focus(); }
  if (e.key === 'Escape') { if ($('#panel').classList.contains('open')) close(); else if (S.q) { S.q = ''; $('#q').value = ''; render(); } }
  if ($('#panel').classList.contains('open') && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !['INPUT', 'SELECT'].includes(document.activeElement?.tagName)) {
    const i = S.list.indexOf($('#panel').dataset.code) + (e.key === 'ArrowRight' ? 1 : -1); if (S.list[i]) open(S.list[i]);
  }
});

// inside SKU Creator, its own links open in the app without reloading it (web/src/pages/Storefront.tsx listens)
document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[data-app]');
  if (a && EMBEDDED) { e.preventDefault(); window.parent.postMessage({ type: 'sku-creator:navigate', path: a.dataset.app }, location.origin); } });

render();
const fromHash = () => { const k = decodeURIComponent(location.hash.slice(1)); if (k && byCode.has(k)) open(k); };
addEventListener('hashchange', fromHash);
fromHash();
