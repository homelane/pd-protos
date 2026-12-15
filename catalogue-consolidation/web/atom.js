// Project Atom: the platform as a recommending system (PD, 28 Nov 2026: "this platform is an intelligent system that has
// built a whole set of recommendations based on certain rules and guiding principles. We show the rules and guiding
// principles to people. We show the decisions made"). Four parts:
//   1. Overview: what the system recommends, today against recommended for every area, the biggest moves drawn
//   2. Rules and principles: every rule the system applies (each with how many items it decided) and every guiding
//      principle (pricing, construction)
//   3. Decide: one page per area, all alike: each item with the system's recommendation, the rule behind it, its reason,
//      what it touches and the people's final call; modules drawn
//   4. One drawer for every item: the recommendation and its rule first, then the module drawn in 2D and 3D (a merge shown
//      as the module beside what it merges into; a laminate's listings becoming one), use, price and margin, where it sits
// One set of words and colours for every call: Keep, Merge, Close to new designs, Review, Discontinue.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let H = null, O = null, S = null;
  const AR = {}, F = { brand: 'all', call: 'all', show: 'all', q: '', rep: false, rule: null, more: {}, sort: 'weight', basis: 'net' };
  // the materials' lines a page is trying, as query values (null: the saved ones, or the platform's)
  let ML = null;
  const LQ = () => (ML ? `?${new URLSearchParams(ML)}` : '');
  const CALLS = ['Keep', 'Merge', 'Close to new designs', 'Review', 'Discontinue'];
  const CLS = { Keep: 'keep', Merge: 'merge', 'Close to new designs': 'close', Review: 'review', Discontinue: 'disc', 'Follows its modules': 'review' };
  const SAY = { Keep: 'stays as it is', Merge: 'folds into another', 'Close to new designs': 'no new designs; goes once homes in flight are installed', Review: 'for the category team to look at', Discontinue: 'goes' };
  // on screen, four words (PD, 28 Nov 2026): Keep, Merge, Take out (Close to new designs, or Discontinue when no home chose
  // it), Decide (Review, or the palette); the underlying call stays in the tooltip and the drawer
  const SHOW = { Keep: 'Keep', Merge: 'Merge', 'Close to new designs': 'Take out', Discontinue: 'Take out', Review: 'Decide' };
  const SHOWCLS = { Keep: 'keep', Merge: 'merge', 'Take out': 'disc', Decide: 'review' };
  const SAYS = { Keep: 'stays', Merge: 'a duplicate: becomes one with another', 'Take out': 'closed to new designs, gone once the homes in flight are installed (at once, if no home chose it)', Decide: 'for the leaders to decide, or the palette' };
  /** a call in the four words and their colours; `orig` is the loop's own word, kept as a tooltip */
  const chip = (c, orig) => { const w = SHOW[c] ?? c; return `<span class="cl cl-${SHOWCLS[w] ?? CLS[c] ?? 'review'}" title="${ESC(`${c !== w ? `${c}: ` : ''}${SAYS[w] ?? ''}${orig && orig !== c ? ` (the rule's own word: ${orig})` : ''}`)}">${ESC(w)}</span>`; };
  const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '');
  const pc1 = (x) => (x == null ? '' : x >= 0.1 ? `${Math.round(x * 100)}%` : x >= 0.001 ? `${(x * 100).toFixed(1)}%` : x >= 0.0001 ? `${(x * 100).toFixed(2)}%` : x > 0 ? '<0.01%' : '0%');
  /** rupees in lakh and crore */
  const money = (n) => (n == null ? '' : n >= 1e7 ? `₹${(n / 1e7).toFixed(n >= 1e9 ? 0 : 1)} Cr` : n >= 1e5 ? `₹${(n / 1e5).toFixed(1)} L` : `₹${Math.round(n).toLocaleString('en-IN')}`);
  const qty = (n, u) => (n == null ? '' : `${n >= 1e5 ? `${(n / 1e5).toFixed(1)} L` : Math.round(n).toLocaleString('en-IN')} ${u ?? ''}`.trim());
  const RULES = new Map();
  const homesOf = (r, b) => Math.max(r.homes?.[b] ?? 0, r.kind === 'input' ? (r.depth?.[b]?.h ?? 0) : 0);
  const MODS = ['kitchen', 'wardrobes', 'other'], INS = ['boards', 'prelam', 'shades', 'edgebands', 'handles', 'hardware', 'accessories', 'glass'];
  // where an area's calls and rules live: every module under modules, every other area under its own name
  const catOf = (a) => (MODS.includes(a) ? 'modules' : a);
  const secOf = catOf;
  const BR = (b) => `<span class="tg tg-${b === 'HL' ? 'h' : b === 'DC' ? 'd' : 'b'}">${b === 'both' ? 'HL+DC' : ESC(b)}</span>`;
  // the cost line's rules (C1 to C4) are one section for every area
  const secFor = (area, id) => (/^[CU]\d$/.test(id ?? '') ? 'line' : /^T\d$/.test(id ?? '') ? 'tiers' : secOf(area));
  const ruleChip = (area, id) => (id ? `<a href="#" class="rid" data-rule="${ESC(secFor(area, id))}:${ESC(id)}" title="${ESC(RULES.get(`${secFor(area, id)}:${id}`) ?? 'The rule behind this recommendation')}">${ESC(id)}</a>` : '');
  // where an item stands against the cost line, in a few words
  const LS = { line: ['in', 'inside the cost line'], breadth: ['in', 'kept: enough homes'], quantity: ['in', 'kept: quantity'], build: ['in', 'kept: inside a module\'s build'], edge: ['in', 'kept: its colour stays'], isNew: ['in', 'kept: too new to judge'], palette: ['pal', 'past the line: the palette decides'], cut: ['cut', 'past the cost line'], freed: ['cut', 'only on cabinets past the line'], follows: ['', 'follows its cabinets'], gone: ['', 'already discontinued'] };
  const lineChip = (r) => {
    if (!r.line) return '';
    if (r.kind === 'module') { const l = LS[r.line.s]; return l ? `<span class="lc lc-${l[0]}" title="${ESC(r.line.costShare != null ? `${pc1(r.line.costShare)} of its set's cabinet cost, ${pc1(r.line.homeShare)} of its homes` : '')}">${ESC(l[1])}</span>` : ''; }
    return ['HL', 'DC'].filter((b) => r.line[b]).map((b) => { const l = LS[r.line[b].s]; return l ? `<span class="lc lc-${l[0]}" title="${ESC(r.line[b].costShare != null ? `${pc1(r.line[b].costShare)} of its category's cost, ${pc1(r.line[b].homeShare)} of homes` : '')}">${b}: ${ESC(l[1])}</span>` : ''; }).join(' ');
  };
  const beforeLine = (area, r) => (r.before ? `<div class="before">Before the cost line: ${ESC(r.before.call)} ${ruleChip(area, r.before.rule)}</div>` : '');

  /** the recommendation's overview and the page state; `inForce` asks for it at the saved (or platform's) lines, never at
   * lines a materials page is only trying */
  async function loadO(inForce = false) {
    const [o, s] = await Promise.all([fetch(`/api/recommend${inForce ? '' : LQ()}`).then((r) => r.json()), fetch('/api/state').then((r) => r.json())]);
    if (o.error) throw new Error(o.error); O = o; S = s;
    RULES.clear(); for (const sec of O.rulebook ?? []) for (const r of sec.rules) RULES.set(`${sec.id}:${r.id}`, `${r.id}. ${r.t}: ${r.say}`);
  }
  async function loadArea(a) { if (!AR[a]) { const r = await fetch(`/api/recommend/${a}${LQ()}`); if (!r.ok) throw new Error((await r.json()).error); AR[a] = await r.json(); } return AR[a]; }
  const endOf = (area, key) => S.settings?.endState?.[catOf(area)]?.[key]?.value ?? null;
  // the call (PD, 28 Nov 2026: "Keep, Merge, or Discard, and whatever is our choice is already preselected. A human can
  // come in right on top of it"): the platform's choice is in force until a person picks another; clicking a person's
  // pick again goes back to the platform's. Decide (Review, or the palette) has no platform choice: a person picks.
  // then (PD, 29 Nov 2026: "separate A | B | C lists for both brands"): the call is the item's category, A, B or C, or
  // Merge for a duplicate; the platform's is preselected and a person's goes on top of it, one call for both brands
  const platOf = (r) => (r.call === 'Merge' ? 'merge' : r.tier?.cat ?? null);
  const callIn = (area, r) => endOf(area, r.key) ?? platOf(r) ?? null;
  const VWORD = { A: 'A', B: 'B', C: 'C', merge: 'Merge' };
  const esBtns = (area, key, plat) => {
    const v = endOf(area, key), now = v ?? plat;
    const by = v ? (plat && v === plat ? 'confirmed by a person' : `set by a person; the platform: ${VWORD[plat] ?? 'none'}`) : plat ? 'the platform\'s call' : 'to decide';
    return `<div class="es" data-es="${ESC(key)}" data-area="${ESC(area)}" data-plat="${ESC(plat ?? '')}"><span class="call3">${[['A', 'A'], ['B', 'B'], ['C', 'C'], ['merge', 'Merge']].map(([k, l]) => `<button type="button" data-v="${k}" class="${now === k ? `on-${k}` : ''}${plat === k ? ' plat' : ''}" aria-pressed="${now === k}" title="${ESC(CATSAY[k])}">${l}</button>`).join('')}</span><span class="callby">${ESC(by)}</span></div>`;
  };
  const CATSAY = { A: 'Category A: the few that carry 95% of the volume, held in stock, in the standard production cycle', B: 'Category B: the rest of real demand, offered with more lead time or at a higher price', C: 'Category C: rare; taken out by default (closed to new designs while homes in flight use it)', merge: 'Merge: a duplicate becomes one with another' };
  /** an item's category for each brand, as chips, with why */
  const catChip = (c, b) => `<span class="cat cat-${ESC(c)}" title="${ESC(CATSAY[c] ?? '')}">${b ? `${ESC(b)} ` : ''}${ESC(c)}</span>`;
  const catCell = (r) => {
    const by = r.tier?.by ?? {}, bs = ['HL', 'DC'].filter((b) => by[b]);
    const flags = [r.tier?.held ? `<span class="lc lc-pal" title="${ESC(r.tier.issue ?? '')}">procurement to fix</span>` : '', r.tier?.rule === 'T4' ? `<span class="lc lc-pal" title="${ESC(r.tier.issue ?? '')}">from A: ${ESC(r.tier.issue ?? '')}</span>` : '', r.tier?.stock ? `<span class="lc lc-cut" title="${ESC(r.tier.stock)}">out of stock today</span>` : ''].filter(Boolean).join(' ');
    const OW = { default: 'by default', request: 'on request' }, offer = r.offer && (r.offer.HL || r.offer.DC) ? `<div class="why">Offered: ${['HL', 'DC'].map((b) => `${b} ${OW[r.offer[b]] ?? 'no'}`).join(' · ')}</div>` : '';
    return `<span class="small muted">stock</span> ${catChip(r.tier?.cat ?? 'C')} <span class="small muted">· each brand's need</span> ${bs.length ? bs.map((b) => catChip(by[b].c, b)).join(' ') : '<span class="small muted">none</span>'} ${ruleChip(r.area, r.tier?.rule)}${offer}<div class="why">${ESC(bs.length ? bs.map((b) => `${b}: ${by[b].why}${by[b].sh ? ` (${pc1(by[b].sh)} of its ${by[b].u})` : ''}`).join('; ') : r.tier?.why ?? '')}</div>${flags ? `<div>${flags}</div>` : ''}${r.sap ? `<div class="why">SAP: ${ESC({ MSL: 'held at MSL', JIT: 'bought for each order (JIT)', DRP: 'shipped by the maker (DRP)', none: 'no purchasing group', unmapped: 'not mapped' }[r.sap.g] ?? r.sap.g)}${r.sap.inSap ? `, ${H.fmt(r.sap.stock)} in stock` : ''}</div>` : ''}`;
  };
  /** what a category holds in an area, both brands */
  const tierSay = (a, c) => { const t = a.tiers; if (!t) return ''; return ['HL', 'DC'].map((b) => { const g = t[b]?.main; return g?.tot ? `${b} ${H.fmt(t[b][c])}, ${pc1(g[c].share)} of its ${ESC(g.u)}` : ''; }).filter(Boolean).join(' · '); };
  async function onEs(e) {
    const b = e.target.closest('.call3 button'); if (!b || !b.closest('[data-es]')) return false;
    const box = b.closest('[data-es]'), key = box.dataset.es, area = box.dataset.area, plat = box.dataset.plat || null, cur = endOf(area, key), v = cur === b.dataset.v ? 'clear' : b.dataset.v;
    const r = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cat: catOf(area), endState: { keys: [key], value: v } }) });
    if (r.ok) { S.settings = await r.json(); document.querySelectorAll(`[data-es="${CSS.escape(key)}"]`).forEach((el) => { el.outerHTML = esBtns(area, key, plat); }); }
    return true;
  }
  /** a rule link: open the rulebook at that rule */
  function onRule(e) {
    const a = e.target.closest('[data-rule]'); if (!a) return false;
    e.preventDefault(); const [sec, id] = a.dataset.rule.split(':'); RULE_AT = `${sec}-${id}`; H.go('rules'); return true;
  }
  let RULE_AT = null;

  // ---------- drawings: Module Analytics' front view of a module (2D), filled in after a page renders
  const DRAW = new Map();
  async function drawings(ids) {
    const want = [...new Set(ids)].filter((id) => id && !DRAW.has(id));
    for (let i = 0; i < want.length; i += 300) {
      const r = await fetch(`/api/draw?ids=${want.slice(i, i + 300).join(',')}`); if (!r.ok) return;
      const d = await r.json(); for (const id of want.slice(i, i + 300)) DRAW.set(id, d[id] ?? null);
    }
  }
  const front = (id, box = 90) => { const c = DRAW.get(id); return c && window.drawModule ? window.drawModule(c, { box, only: 'front' }) : '<span class="nodraw">no drawing</span>'; };
  const views = (id, box = 150) => { const c = DRAW.get(id); return c && window.drawModule ? window.drawModule(c, { box }) : '<p class="sub">No drawing for this module.</p>'; };
  async function fillThumbs(root, box = 64) {
    const els = [...root.querySelectorAll('[data-th]')]; if (!els.length) return;
    await drawings(els.map((el) => Number(el.dataset.th)));
    for (const el of els) el.innerHTML = front(Number(el.dataset.th), box);
  }
  /** a module card for a merge: its front, its code and where it is */
  const card = (id, code, label) => `<figure class="mcard"><div class="mfig" data-th="${id}"></div><figcaption><b>${ESC(code)}</b>${label ? `<span>${ESC(label)}</span>` : ''}</figcaption></figure>`;

  // ---------- 1. Overview (PD, 28 Nov 2026: the platform for catalogue leaders deciding, in four parts): the story in four
  // steps, the lines in force, the materials kind by kind, and what is already discontinued
  async function overview(m) {
    await loadO(true); if (ML) O.trying = true;
    const [r2p, kitS, fin] = await Promise.all(['/api/r2p', '/api/kit?summary=1', '/api/final'].map((u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
    const A = O.areas, sum = (ids, f) => ids.reduce((x, id) => x + (A[id] ? f(A[id]) : 0), 0);
    const by = (w) => sum(INS, (a) => CALLS.filter((c) => SHOW[c] === w).reduce((x, c) => x + a.byCall[c].n, 0));
    const ks = kitS ? Object.values(kitS.sets).reduce((x, s) => ({ cab: x.cab + s.cabinets, p: x.p + s.outcome.preset, s: x.s + s.outcome.same, b: x.b + s.outcome.buildable, o: x.o + s.outcome.out }), { cab: 0, p: 0, s: 0, b: 0, o: 0 }) : null;
    const fa = fin ? fin.areas.reduce((x, a) => ({ items: x.items + a.items, person: x.person + a.byPerson, differ: x.differ + a.differ, open: x.open + a.open, A: x.A + a.A, B: x.B + a.B, C: x.C + a.C, merge: x.merge + a.merge }), { items: 0, person: 0, differ: 0, open: 0, A: 0, B: 0, C: 0, merge: 0 }) : null;
    const fm = fin ? fin.areas.filter((a) => a.kind === 'materials').reduce((x, a) => ({ A: x.A + a.A, B: x.B + a.B, C: x.C + a.C, merge: x.merge + a.merge, kit: x.kit + (a.kitParts ?? 0) }), { A: 0, B: 0, C: 0, merge: 0, kit: 0 }) : null;
    const offD = (b, id) => fin?.areas.find((a) => a.id === id)?.offer?.[b]?.default ?? 0;
    const finOf = (id) => fin?.areas.find((a) => a.id === id) ?? null;
    const B = r2p?.brands, L = O.lines, ul = L.used, kl = kitS?.lines;
    const step = (n, go, t, big, p) => `<a href="#" class="stepc" data-go2="${go}"><span class="stepn">${n}</span><h4>${ESC(t)}</h4><div class="big small2">${big}</div><p>${p}</p></a>`;
    const tableRow = (id) => { const a = A[id], f2 = finOf(id); if (!a) return ''; const sh = (b) => { const g = a.tiers?.[b]?.main; return g?.tot ? pc1(g.A.share) : '-'; }; return `<tr><td><a href="#" data-dec="${id}"><b>${ESC(a.title)}</b></a></td><td class="n">${H.fmt(a.today)}</td>${['A', 'B', 'C', 'merge'].map((w) => `<td class="n">${f2?.[w] ? `<a href="#" data-dec="${id}" data-show="${w}">${H.fmt(f2[w])}</a>` : '<span class="muted">0</span>'}</td>`).join('')}<td class="n">${sh('HL')}</td><td class="n">${sh('DC')}</td><td class="n">${H.fmt(f2?.offer?.HL?.default ?? 0)}</td><td class="n">${H.fmt(f2?.offer?.DC?.default ?? 0)}</td><td class="n">${H.fmt(O.endStates?.[id] ?? 0)}</td></tr>`; };
    const rec = O.line?.alreadyDiscontinued?.record;
    m.innerHTML = `<div class="crumb">Project Atom</div><h2 class="pg">What the catalogue keeps</h2>
      <p class="lede">One year of R2P quotes, broken down into the modules homes chose and everything else on them, and every module into its raw materials. From that, the platform recommends which materials stay and which go, and a module kit of structures, inner sets and facades that rebuilds what homes chose. The lines behind both are the platform's to start with; the catalogue leaders can move them, save their own, and record the final call.</p>
      <div class="steps4">
        ${step(1, 'use', 'What homes used', B ? `${H.fmt(B.HL.homes + B.DC.homes)} homes` : 'R2P quotes', B ? `reached R2P in the 12 months (HomeLane ${H.fmt(B.HL.homes)}, DesignCafe ${H.fmt(B.DC.homes)}); ${money(B.HL.material + B.DC.material)} of materials at buying cost on their R2P quotes, on ${H.fmt((r2p.overall.HL?.items ?? 0) + (r2p.overall.DC?.items ?? 0))} items` : 'every home that reached R2P, on its R2P quote')}
        ${step(2, 'abc', 'Stock and offer', fm ? `${H.fmt(sum(INS, (a) => a.today))} → ${H.fmt(fm.A + fm.B)}` : `${H.fmt(sum(INS, (a) => a.today))}`, fm ? `materials live today, and in stock after the recommendation: ${H.fmt(fm.A)} in A, ${H.fmt(fm.B)} in B${fm.kit ? ` (${H.fmt(fm.kit)} of them parts inside module kits)` : ''}; ${H.fmt(fm.C)} in C go, ${H.fmt(fm.merge)} merge. By default HomeLane offers ${H.fmt(offD('HL', 'shades'))} laminates and ${H.fmt(offD('HL', 'handles'))} handles; DesignCafe ${H.fmt(offD('DC', 'shades'))} and ${H.fmt(offD('DC', 'handles'))}` : '')}
        ${step(3, 'kit', 'The module kit', kitS ? `${H.fmt(kitS.kit.structure)} structures · ${H.fmt(kitS.kit.inner)} inner sets · ${H.fmt(kitS.kit.facade)} facades` : 'the kit', ks ? `today's ${H.fmt(ks.cab)} cabinets become ${H.fmt(ks.p)} configurations; ${H.fmt(ks.s)} are the same as a configuration, ${H.fmt(ks.b)} buildable from the kit, ${H.fmt(ks.o)} out` : '')}
        ${step(4, 'calls', 'Final calls', fa ? `${H.fmt(fa.items - fa.open)} of ${H.fmt(fa.items)}` : 'final calls', fa ? `have a call in force, the platform's or a person's on top of it: A ${H.fmt(fa.A)}, B ${H.fmt(fa.B)}, C ${H.fmt(fa.C)}, Merge ${H.fmt(fa.merge)} (${H.fmt(fa.person)} set by a person${fa.differ ? `, ${H.fmt(fa.differ)} differing from the platform` : ''})` : '')}
      </div>
      <h3 class="sec">The lines in force</h3>
      ${ML ? '<p class="sub"><b>The materials pages are trying other lines, not saved.</b> This page shows the lines in force; save the others on a materials page, or go back to these.</p>' : ''}
      <div class="lineb"><p><b>Materials</b>: ${L.saved ? `saved by ${ESC(L.saved.by)} on ${ESC(L.saved.at.slice(0, 10))}` : 'the platform\'s'}. Per brand and kind, what carries ${+(ul.aLine * 100).toFixed(1)}% of the quantity is A (never under ${+(ul.aFloor * 100).toFixed(1)}% once SAP has moved what it cannot keep easily), to ${+(ul.bLine * 100).toFixed(1)}% is B, past it is C; anything ${+(ul.breadth * 100).toFixed(1)}% or more of a brand's homes chose is never C; ${ul.palette.length ? `the palette decides the C of ${ESC(ul.palette.join(' and '))}` : 'no kind goes to the palette'}. HomeLane offers its own A${ul.wideHL?.length ? `, wider in ${ESC(ul.wideHL.map((k) => KN[k] ?? k).join(', '))}` : ''}; DesignCafe its own A, wider in ${ESC((ul.wideDC ?? []).map((k) => KN[k] ?? k).join(', ') || 'nothing')}${ul.ownBDC ? ', with its own B' : ''}. <a href="#" data-go2="abc">Change them</a></p>
        ${kl ? `<p><b>The module kit</b>: ${kl.saved ? `saved by ${ESC(kl.saved.by)} on ${ESC(kl.saved.at.slice(0, 10))}` : 'the platform\'s'}. Structures, inner sets and facades inside the ${+(kl.used.structureLine * 100).toFixed(1)}% line of ${ESC({ cost: 'cost', pieces: 'quantity', homes: 'projects' }[kl.used.basis])}, or chosen by ${+(kl.used.breadth * 100).toFixed(1)}% of a brand's homes; configurations carry ${+(kl.used.presetShare * 100).toFixed(1)}% of each structure's pieces${kl.used.presetMax ? `, at most ${kl.used.presetMax}` : ''}. <a href="#" data-go2="kit">Change them</a></p>` : ''}</div>
      <h3 class="sec">Materials, kind by kind <span class="muted small">the platform's calls</span></h3>
      <div class="tw"><table class="ovt"><thead><tr><th>Kind</th><th class="n">Live today</th>${['A', 'B', 'C'].map((c) => `<th class="n">${catChip(c)}</th>`).join('')}<th class="n">Merge</th><th class="n" title="the share of the kind's quantity on HomeLane's R2P quotes that Category A carries">A's share, HL</th><th class="n" title="the same for DesignCafe">A's share, DC</th><th class="n" title="what HomeLane offers by default">HL default</th><th class="n" title="what DesignCafe offers by default">DC default</th><th class="n">Set by a person</th></tr></thead><tbody>${INS.map(tableRow).join('')}</tbody></table></div>
      <p class="sub"><b>A</b>: the few that carry ${+(ul.aLine * 100).toFixed(1)}% of a kind's quantity and that SAP holds in stock. <b>B</b>: the rest of real demand, offered with more lead time or at a higher price. <b>C</b>: the rare, taken out by default (closed to new designs while homes in flight use them). <b>Merge</b>: a duplicate becomes one with another. HL and DC default: what each brand shows by default from the stock. <a href="#" data-go2="abc">Stock and offer</a></p>
      ${rec ? `<h3 class="sec">Already discontinued, kept apart</h3><p class="sub">Switched off in Nucleus already, though homes used them on R2P quotes in the year: HomeLane ${H.fmt(rec.HL.modules)} modules and ${H.fmt(rec.HL.materials)} materials, DesignCafe ${H.fmt(rec.DC.modules)} and ${H.fmt(rec.DC.materials)} (${money(rec.HL.moduleCost + rec.HL.materialCost + rec.DC.moduleCost + rec.DC.materialCost)} of cost). They are not on these lists; nothing to decide.</p>` : ''}
      <details class="cut"><summary><b>Checked by code</b> <span class="small muted">${O.checks.filter((c) => c.ok === true).length} of ${O.checks.length} pass</span></summary><ol class="steps">${O.checks.map((x) => `<li><span class="ic ${x.ok === true ? 'ok' : x.ok === false ? 'no' : 'na'}">${x.ok === true ? '✓' : x.ok === false ? '!' : '·'}</span><span class="t">${ESC(x.t)}</span><span class="s">${ESC(x.say)}</span></li>`).join('')}</ol></details>
      <p class="sub">Built ${ESC(O.made.slice(0, 16).replace('T', ' '))}. Every recommendation is the platform's, from its rules and lines; the catalogue leaders make the final call, and the Category team makes each switch through the impact check.</p>`;
    m.onclick = (e) => {
      if (onRule(e)) return;
      const d = e.target.closest('[data-dec]'); if (d) { e.preventDefault(); Object.assign(F, { show: d.dataset.show ?? 'all', brand: 'all', q: '', rule: null, more: {} }); H.go(`dec-${d.dataset.dec}`, true); return; }
      const g = e.target.closest('[data-go2]'); if (g) { e.preventDefault(); H.go(g.dataset.go2); }
    };
  }

  // ---------- 2. Rules and principles
  async function rules(m) {
    if (!O) await loadO();
    const R = O.rulebook, areaOf = (sec) => (sec.areas ?? [])[0];
    m.innerHTML = `<div class="crumb">Working / Rules and principles</div><h2 class="pg">How the system decides</h2>
      <p class="lede">Every recommendation comes from one of these <b>rules</b>, applied in order, the same way to every item; each rule says how many items it decided, and a click shows them. The <b>guiding principles</b> are how a price is made and how every module is built: the evidence the rules lean on, and the rulebook the configuration tool will follow. A rule or principle changes only when the people who own it change it, and the recommendations are rebuilt from it.</p>
      <div class="rtoc">${R.map((s) => `<a href="#" data-to="${ESC(s.id)}">${ESC(s.title)} <span class="muted">${s.rules.length}</span></a>`).join('')}</div>
      ${R.map((s) => `<section class="rsec" id="r-${ESC(s.id)}"><h3 class="sec">${ESC(s.title)} <span class="muted small">${s.kind === 'rules' ? 'rules, in order' : 'guiding principles'}</span></h3><p class="sub">${ESC(s.intro ?? '')}</p>
        <div class="tw"><table class="rt"><thead><tr><th style="width:70px">Rule</th><th style="width:26%">What it says</th><th>How it is applied</th><th style="width:120px" class="n">${s.kind === 'rules' ? 'Items it decided' : 'Evidence'}</th></tr></thead><tbody>
        ${s.rules.map((r) => `<tr id="rule-${ESC(s.id)}-${ESC(r.id)}"><td><b class="rid">${ESC(r.id)}</b></td><td><b>${ESC(r.t)}</b>${r.set ? `<div class="why">${ESC(r.set)}${r.area ? ` · ${ESC(r.area)}` : ''}</div>` : ''}</td><td class="small">${ESC(r.say)}${s.kind === 'principles' && r.evidence ? `<details><summary class="small">Evidence</summary><p class="small">${ESC(r.evidence)}</p></details>` : ''}</td>
          <td class="n">${s.kind === 'rules' ? (r.n ? (r.byArea && Object.keys(r.byArea).length > 1 ? `<b>${H.fmt(r.n)}</b><div class="small">${Object.entries(r.byArea).map(([a, n]) => `<a href="#" data-show="${ESC(a)}|${ESC(r.id)}">${ESC(O.areas[a]?.title ?? a)} ${H.fmt(n)}</a>`).join('<br>')}</div>` : `<a href="#" data-show="${ESC(Object.keys(r.byArea ?? {})[0] ?? areaOf(s))}|${ESC(r.id)}">${H.fmt(r.n)}</a>`) : '<span class="muted">0</span>') : '<span class="muted small">draft</span>'}</td></tr>`).join('')}</tbody></table></div></section>`).join('')}`;
    m.onclick = (e) => {
      const t = e.target.closest('[data-to]'); if (t) { e.preventDefault(); $(`#r-${CSS.escape(t.dataset.to)}`)?.scrollIntoView({ behavior: 'smooth' }); return; }
      const sh = e.target.closest('[data-show]'); if (sh) { e.preventDefault(); const [area, id] = sh.dataset.show.split('|'); Object.assign(F, { call: 'all', brand: 'all', q: '', rule: id, more: {} }); H.go(`dec-${area}`, true); }
    };
    if (RULE_AT) { const el = document.getElementById(`rule-${RULE_AT}`); RULE_AT = null; if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('hit'); return true; } }
  }

  // ---------- 3. Decide: one page per area, all alike
  async function decide(area, m) {
    const [x] = await Promise.all([loadArea(area), O ? null : loadO()]);
    const a = x.area, items = x.items, isMod = a.kind === 'modules', q = F.q.trim().toLowerCase();
    const inBrand = (r) => F.brand === 'all' || r.brand === F.brand || r.brand === 'both';
    const shown = items.filter((r) => inBrand(r) && (F.call === 'all' || r.call === F.call) && (!F.rule || r.rule === F.rule) && (!F.rep || r.flags.some((f) => f.startsWith('reprice'))) && (!q || `${r.name} ${r.sub} ${r.into ?? ''} ${r.reason}`.toLowerCase().includes(q)));
    const weight = (r) => (isMod ? r.pieces : r.homes.HL + r.homes.DC);
    const vOf = (r) => (r.depth?.HL?.net ?? 0) + (r.depth?.DC?.net ?? 0), qOf = (r) => (r.depth?.HL?.q ?? 0) + (r.depth?.DC?.q ?? 0);
    const key = F.sort === 'value' ? vOf : F.sort === 'qty' ? qOf : weight;
    const byCall = Object.fromEntries(CALLS.map((c) => [c, shown.filter((r) => r.call === c).sort((p, s) => key(s) - key(p))]));
    // breadth (homes) and depth (quantity, value, its share of the area's value) for each brand it is used in
    const line = (r, b) => { const d = r.depth?.[b], h = homesOf(r, b), hs = a.homes?.[b] ? h / a.homes[b] : null; if (!h && !d) return ''; return `<div class="dl">${BR(b)} <b>${H.fmt(h)}</b> homes${hs != null ? ` <span class="muted">${pc1(hs)}</span>` : ''}${d ? ` · <b>${money(d.net)}</b> paid <span class="muted">${pc1(d.share)} of ${ESC(a.noun)}</span>${d.q && !isMod ? ` · ${qty(d.q, d.u)}` : ''}${isMod && d.projects ? ` · <span class="muted">${pc1(d.net / d.projects)} of its projects</span>` : ''}${d.via ? ` <span class="muted">(through ${ESC(d.via)})</span>` : ''}` : ''}</div>`; };
    const touches = (r) => `${['HL', 'DC'].map((b) => line(r, b)).join('') || '<span class="muted">not on R2P quotes</span>'}${isMod ? `<div class="why">${H.fmt(r.pieces)} pieces${r.margin != null ? ` · margin ${Math.round(r.margin * 100)}%` : ''}</div>` : r.team ? `<div class="why">team: ${ESC(r.team)}</div>` : ''}`;
    const sw = (r) => (r.picture ? `<img class="sw" src="/pictures/${ESC(r.picture)}" alt="" loading="lazy">` : r.hex ? `<span class="sw" style="background:${ESC(r.hex)}"></span>` : '');
    const rowHtml = (r) => `<tr>${isMod ? `<td class="thc"><div class="th" data-th="${r.id}"></div></td>` : ''}<td>${isMod ? '' : sw(r)}${BR(r.brand)} <a href="#" data-item="${ESC(r.key)}"><b>${ESC(r.name)}</b></a><div class="why">${ESC(r.sub ?? '')}</div></td>
      <td>${chip(r.call)}${r.into ? `<div class="why">into ${ESC(r.into)}</div>` : ''}</td>
      <td class="small">${ruleChip(area, r.rule)} ${ESC(r.reason)}${r.flags.length ? `<div class="why">${r.flags.map(ESC).join('; ')}</div>` : ''}${beforeLine(area, r)}<div>${lineChip(r)}</div></td>
      <td class="small">${touches(r)}</td><td>${esBtns(area, r.key, platOf(r))}</td></tr>`;
    const LIM = 100, cols = isMod ? 6 : 5;
    const section = (c) => { const rs = byCall[c]; if (!rs.length) return ''; const lim = F.more[c] ?? LIM; return `<tr class="grp"><td colspan="${cols}">${chip(c)} <b>${H.fmt(rs.length)}</b> <span class="muted small">${ESC(SAY[c])}</span></td></tr>${rs.slice(0, lim).map(rowHtml).join('')}${rs.length > lim ? `<tr><td colspan="${cols}"><button type="button" class="btn ghost" data-more="${ESC(c)}">Show ${H.fmt(Math.min(LIM, rs.length - lim))} more of ${H.fmt(rs.length - lim)}</button></td></tr>` : ''}`; };
    const detail = isMod ? [`mod-${area}`, 'the boxes and every module\'s bill'] : [`in-${area === 'prelam' ? 'shades' : area}`, `the full ${area === 'prelam' || area === 'shades' ? 'shade' : a.noun} list with groups, prices and pictures`];
    const rulesHere = [...(O.rulebook.find((s) => s.id === secOf(area))?.rules ?? []), ...(O.rulebook.find((s) => s.id === 'line')?.rules ?? [])].filter((r) => items.some((i) => i.rule === r.id));
    m.innerHTML = `<div class="crumb">Decide / ${isMod ? 'Modules' : 'Inputs'} / ${ESC(a.title)}</div><h2 class="pg">${ESC(a.title)}</h2>
      ${area === 'prelam' ? '<p class="lede">A prelam board comes already laminated from the mill, so its colour is part of the board: each colour here lists the boards it comes on (core, thickness, size). Laminates pressed on in our factories are under Laminates and finishes.</p>' : ''}
      <div class="states">
        <div><h4>Today</h4><div class="big">${H.fmt(a.today)}</div><p>live ${ESC(a.noun)}${a.apart ? `; ${H.fmt(a.apart)} more in the team's list only, not in Nucleus` : ''}</p></div>
        <div class="ours"><h4>Recommended</h4><div class="big">${H.fmt(a.after)}</div><p>after merges and discontinues${a.knock ? `; ${H.fmt(a.knock)} kit parts follow their modules` : ''}</p></div>
        <div><h4>Final calls recorded</h4><div class="big">${H.fmt(O.endStates?.[area] ?? 0)}</div><p>of ${H.fmt(a.today)}</p></div>
        <div><h4>What a home chose</h4><div class="big small2">${a.cutUsed ? `${H.fmt(a.cutUsed)} to look at` : 'Nothing cut'}</div><p>${a.cutUsed ? 'discontinued by their rule though a home chose them: see their reasons' : 'nothing a home chose in 12 months is discontinued'}</p></div>
      </div>
      <p class="sub">The rules behind these recommendations: ${rulesHere.map((r) => `${ruleChip(area, r.id)} ${ESC(r.t)}`).join(' · ') || 'none'}.</p>
      <div class="flt"><div class="seg" id="dcall"><button type="button" data-k="all" aria-pressed="${F.call === 'all'}">Every call <span class="muted">${H.fmt(items.filter(inBrand).length)}</span></button>${CALLS.map((c) => `<button type="button" data-k="${ESC(c)}" aria-pressed="${F.call === c}">${chip(c)} <span class="muted">${H.fmt(items.filter((r) => inBrand(r) && r.call === c).length)}</span></button>`).join('')}</div>
        <div class="seg" id="dbr">${[['all', 'Both brands'], ['HL', 'HomeLane'], ['DC', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${F.brand === k}">${l}</button>`).join('')}</div>
        ${isMod ? `<label class="small"><input type="checkbox" id="drep" ${F.rep ? 'checked' : ''}> Under the margin floor</label>` : ''}
        ${F.rule ? `<button type="button" class="btn ghost" id="drule">Rule ${ESC(F.rule)} only ✕</button>` : ''}
        <input type="search" id="dq" placeholder="Search a name, code or reason" value="${ESC(F.q)}">
        <div class="seg" id="dsort"><span class="small muted" style="padding:0 6px">Sort by</span>${[['weight', 'Homes'], ['value', 'Value'], ['qty', 'Quantity']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${F.sort === k}">${l}</button>`).join('')}</div></div>
      ${linePanel(area, a, items, isMod)}
      <div class="bulk" id="dbulk"><span class="small muted">Final call for the ${H.fmt(shown.length)} shown:</span> <button type="button" class="btn ghost" data-bulk="A">A</button> <button type="button" class="btn ghost" data-bulk="B">B</button> <button type="button" class="btn ghost" data-bulk="C">C</button> <button type="button" class="btn ghost" data-bulk="merge">Merge</button> <button type="button" class="btn ghost" data-bulk="clear">The platform's call</button> <span class="small" id="dbulkmsg" role="status"></span></div>
      <div class="tw"><table class="dect"><thead><tr>${isMod ? '<th style="width:78px">Drawn</th>' : ''}<th style="width:22%">${isMod ? 'Module' : 'Item'}</th><th style="width:12%">Recommended</th><th>Rule and reason</th><th style="width:24%">Breadth and depth</th><th style="width:130px">Final call</th></tr></thead><tbody>
        ${CALLS.map(section).join('') || `<tr><td colspan="${cols}" class="muted">Nothing here with these filters.</td></tr>`}</tbody></table></div>
      <p class="sub">Each row's ${isMod ? 'pieces are module units on R2P quotes' : 'homes are homes whose R2P quote used it'} in the 12 months. For more: <a href="#" data-go2="${detail[0]}">${ESC(detail[1])}</a>${isMod ? ', <a href="#" data-go2="mod-pricing">pricing and margins</a>' : ''}, <a href="#" data-go2="rules">every rule</a>.</p>`;
    const seg = (id, key) => { $(id).onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) { F[key] = b.dataset.k; F.more = {}; decide(area, m); } }; };
    seg('#dcall', 'call'); seg('#dbr', 'brand'); seg('#dsort', 'sort');
    wireLine();
    // the final call on every row shown, in one go: a second click records it
    let armed = null;
    $('#dbulk').onclick = async (e) => {
      const b = e.target.closest('[data-bulk]'); if (!b) return;
      const msg = $('#dbulkmsg'), v = b.dataset.bulk;
      if (armed !== v) { armed = v; msg.textContent = `Click again to record ${v === 'clear' ? 'no final call' : VWORD[v] ?? v} on all ${shown.length.toLocaleString('en-IN')} rows shown.`; return; }
      armed = null; const keys = shown.map((r) => r.key);
      const r = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cat: catOf(area), endState: { keys, value: v } }) });
      if (r.ok) { S.settings = await r.json(); await loadO(); decide(area, m); } else msg.textContent = (await r.json()).error;
    };
    if (isMod) $('#drep').onchange = (e) => { F.rep = e.target.checked; decide(area, m); };
    if (F.rule) $('#drule').onclick = () => { F.rule = null; decide(area, m); };
    $('#dq').oninput = (e) => { F.q = e.target.value; clearTimeout(decide.t); decide.t = setTimeout(async () => { await decide(area, m); const i = $('#dq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    m.onclick = async (e) => {
      if (onRule(e)) return;
      if (await onEs(e)) return;
      const mo = e.target.closest('[data-more]'); if (mo) { F.more[mo.dataset.more] = (F.more[mo.dataset.more] ?? LIM) + LIM; decide(area, m); return; }
      const it = e.target.closest('[data-item]'); if (it) { e.preventDefault(); drawer(area, items.find((r) => r.key === it.dataset.item)); return; }
      const g = e.target.closest('[data-go2]'); if (g) { e.preventDefault(); H.go(g.dataset.go2); }
    };
    if (isMod) fillThumbs(m, 64);
  }

  // ---------- the cost line (PD, 28 Nov 2026: "use 99% and let the palette decide laminates and handles"): on the
  // overview, what it decided; on each area, where every item sits, cost against homes, brand by brand
  function lineScatter(b, pts, guard, isMod) {
    const W = 440, Hh = 230, PL = 50, PR = 16, PB = 32, PT = 6, iw = W - PL - PR, ih = Hh - PB - PT;
    const X = (v) => PL + ((Math.log10(Math.max(v, 1e-4)) + 4) / 4) * iw, Y = (v) => PT + ih - ((Math.log10(Math.max(v, 1e-6)) + 6) / 6) * ih;
    const cls = (x) => (LS[x.s]?.[0] === 'cut' ? 'pt-disc pt-cut' : LS[x.s]?.[0] === 'pal' ? 'pt-review' : x.s === 'line' ? 'pt-keep' : 'pt-merge');
    const dots = pts.slice(0, 2000).map(({ r, x }) => `<circle cx="${X(x.homeShare).toFixed(1)}" cy="${Y(x.costShare).toFixed(1)}" r="2.8" class="pt ${cls(x)}"><title>${ESC(r.name)}: ${pc1(x.homeShare)} of homes, ${pc1(x.costShare)} of the cost; ${ESC(LS[x.s]?.[1] ?? x.s)}; recommended ${ESC(r.call)}</title></circle>`).join('');
    const gx = X(guard), tx = (v, f) => `<text x="${X(v)}" y="${PT + ih + 12}" class="ax" text-anchor="middle">${f}</text>`, ty = (v, f) => `<text x="${PL - 4}" y="${Y(v) + 3}" class="ax" text-anchor="end">${f}</text>`;
    return `<svg class="scat" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${b === 'HL' ? 'HomeLane' : 'DesignCafe'}: share of homes against share of cost"><rect x="${PL}" y="${PT}" width="${iw}" height="${ih}" class="plot"/>
      <rect x="${gx}" y="${PT}" width="${PL + iw - gx}" height="${ih}" class="keepzone"/><line x1="${gx}" y1="${PT}" x2="${gx}" y2="${PT + ih}" class="cutline"/>${dots}
      ${tx(1e-3, '0.1%')}${tx(1e-2, '1%')}${tx(1e-1, '10%')}${tx(1, '100%')}${ty(1e-5, '0.001%')}${ty(1e-3, '0.1%')}${ty(1e-1, '10%')}
      <text x="${PL + iw / 2}" y="${Hh - 3}" class="ax" text-anchor="middle">share of ${isMod ? 'the set\'s' : 'the brand\'s'} homes</text><text x="9" y="${PT + ih / 2}" class="ax" transform="rotate(-90 9 ${PT + ih / 2})" text-anchor="middle">share of the cost</text></svg>`;
  }
  function linePanel(area, a, items, isMod) {
    if (!O.line || !a.line) return '';
    const s = O.line.settings, guard = isMod ? s.moduleBreadth : s.breadth;
    const per = ['HL', 'DC'].map((b) => ({ b, pts: items.flatMap((r) => { const x = isMod ? (r.brand === b ? r.line : null) : r.line?.[b]; return x && x.costShare != null ? [{ r, x }] : []; }) })).filter((x) => x.pts.length);
    const count = (pts, k) => pts.filter(({ x }) => LS[x.s]?.[0] === k).length;
    return `<details class="cut" id="dcut"${F.cutOpen ? ' open' : ''}><summary><b>The cost line</b> <span class="small muted">${H.fmt(a.line.closed)} closed by it here${a.line.palette ? `, ${H.fmt(a.line.palette)} to the palette` : ''}${a.line.past ? `; ${H.fmt(a.line.past)} past it already merge, close or go by their rule` : ''}</span></summary>
      <div class="cutc"><p class="small">${isMod ? `Cabinets, per brand and set, ranked by their material cost on R2P quotes: those that together carry ${s.moduleLine * 100}% of it stay, and so does any cabinet ${s.moduleBreadth * 100}% or more of the set's homes chose. Fillers, end panels and shelves follow their cabinets.` : `Per brand and category, ranked by cost on R2P quotes: what carries ${s.materialLine * 100}% of it stays, and so does anything ${s.breadth * 100}% or more of the brand's homes chose, anything inside a module's build, the edge band of a colour that stays, or anything launched after ${ESC(s.newSince)}.${['shades', 'handles', 'prelam'].includes(area) ? ' Laminates and handles past the line go to the palette.' : ''}`}</p>
        <div class="cutgrid">${per.map(({ b, pts }) => `<div class="cutb"><h4>${b === 'HL' ? 'HomeLane' : 'DesignCafe'}</h4>${lineScatter(b, pts, guard, isMod)}
          <dl class="facts"><dt>Inside the line or kept</dt><dd><b>${H.fmt(count(pts, 'in'))}</b> of ${H.fmt(pts.length)} on R2P quotes</dd><dt>Past the line</dt><dd><b>${H.fmt(count(pts, 'cut'))}</b>${count(pts, 'pal') ? `, and ${H.fmt(count(pts, 'pal'))} to the palette` : ''}</dd></dl></div>`).join('') || '<p class="sub">Nothing here was on the R2P quotes.</p>'}</div>
        <p class="small muted">Each dot is one ${ESC(a.noun.replace(/s$/, ''))} on R2P quotes: blue inside the cost line, orange kept by a guard, amber to the palette, red past the line. The shaded band is the breadth guard. <a href="#" data-go2="sim">Try other lines</a> to move them.</p></div></details>`;
  }
  function wireLine() { const box = $('#dcut'); if (box) box.ontoggle = () => { F.cutOpen = box.open; }; }

  // ---------- 2. Materials: one page per kind, in one template, the lines on top (PD, 28 Nov 2026: "a set of
  // recommendations from the platform, based on certain variable thresholds we have created, which are editable. They can
  // move them around to determine what goes out and what stays"). Moving a line asks the server again at those lines; the
  // leaders save them on their own click, or go back to the platform's.
  const KN = { shades: 'laminates', prelam: 'prelam', handles: 'handles', boards: 'boards', hardware: 'hardware', accessories: 'accessories', glass: 'glass' };
  const EKINDS = [['shades', 'Laminates'], ['prelam', 'Prelam'], ['handles', 'Handles'], ['boards', 'Boards'], ['hardware', 'Hardware'], ['accessories', 'Accessories'], ['glass', 'Glass']];
  const MCATS = [['laminates', 'Laminates'], ['handles', 'Handles'], ['boards', 'Boards'], ['prelam', 'Prelam boards'], ['fronts', 'Acrylic, PU and other fronts'], ['edgebands', 'Edge bands'], ['hardware', 'Hardware and accessories'], ['glass', 'Glass and legs']];
  const toQ = (o) => ({ ml: +(o.moduleLine * 100).toFixed(2), mb: +(o.moduleBreadth * 100).toFixed(2), cab: o.cabinetsOnly ? '1' : '0', xl: +(o.materialLine * 100).toFixed(2), xb: +(o.breadth * 100).toFixed(2), ql: +(o.quantityLine * 100).toFixed(2), pal: [...o.palette].sort().join(','), new: o.newSince, al: +((o.aLine ?? 0.95) * 100).toFixed(2), af: +((o.aFloor ?? 0.9) * 100).toFixed(2), bl: +((o.bLine ?? 0.97) * 100).toFixed(2), hw: [...(o.wideHL ?? [])].sort().join(','), dw: [...(o.wideDC ?? ['handles', 'prelam', 'shades'])].sort().join(','), hb: o.ownBHL ? '1' : '0', db: o.ownBDC === false ? '0' : '1' });
  const normQ = (v) => ({ ml: +v.ml, mb: +v.mb, cab: String(v.cab), xl: +v.xl, xb: +v.xb, ql: +v.ql, pal: String(v.pal ?? '').split(',').filter(Boolean).sort().join(','), new: String(v.new), al: +(v.al ?? 95), af: +(v.af ?? 90), bl: +(v.bl ?? 97), hw: String(v.hw ?? '').split(',').filter(Boolean).sort().join(','), dw: String(v.dw ?? 'handles,prelam,shades').split(',').filter(Boolean).sort().join(','), hb: String(v.hb ?? '0'), db: String(v.db ?? '1') });
  const sameQ = (a, b) => !!a && !!b && JSON.stringify(normQ(a)) === JSON.stringify(normQ(b));
  const refresh = () => { for (const k of Object.keys(AR)) delete AR[k]; O = null; };
  function linesBar(L) {
    const cur = ML ?? toQ(L.used), plat = toQ(L.platform), saved = L.saved?.values ?? null;
    const status = L.trying ? 'Trying these lines: not saved.' : L.saved ? `Saved lines: by ${ESC(L.saved.by)}, ${ESC(L.saved.at.slice(0, 10))}.` : 'The platform\'s lines.';
    const s1 = (id, label, min, max, step, v, fmt, help) => `<div class="sl"><label for="${id}"><span>${ESC(label)}</span><b id="${id}v">${fmt(v)}</b></label><input type="range" id="${id}" data-k="${id.slice(2)}" min="${min}" max="${max}" step="${step}" value="${v}"><div class="small muted">${help}</div></div>`;
    const pal = String(cur.pal).split(',');
    return `<details class="cut" id="mlines" ${F.linesOpen === false ? '' : 'open'}><summary><b>The lines</b> <span class="small muted">${status} They apply to every kind of material, both brands.</span></summary>
      <div class="simc">
        <fieldset><legend>Category A, B and C: these set the call</legend>
          ${s1('mlal', 'A line', 80, 100, 0.5, cur.al, (v) => `${v}%`, 'Per brand and kind, the items that together carry this share of the quantity homes used (sq ft, metres, pieces) are A, most used first.')}
          ${s1('mlaf', 'A never under', 70, 100, 0.5, cur.af, (v) => `${v}%`, 'An A item SAP cannot keep easily (bought for each order where its kind is held at MSL, or shipped by the maker) moves to B, but never so far that A carries less than this.')}
          ${s1('mlbl', 'B line', 90, 100, 0.1, cur.bl, (v) => `${v}%`, 'Past the A line and within this one is B; past it is C, taken out by default.')}
          ${s1('mlxb', 'High use', 0, 5, 0.1, cur.xb, (v) => `${v}%`, 'Anything at least this share of a brand\'s homes, or of both, chose is never C.')}
          <label class="small" for="mlnew">Too new to judge (B): launched after <input type="date" id="mlnew" value="${ESC(cur.new)}" min="2024-01-01" max="2026-11-28"></label></fieldset>
        <fieldset><legend>What each brand offers by default</legend><p class="small muted" style="margin:0 0 6px">By default a brand shows its own A. In the kinds ticked for it, it shows every stocked A, the other brand's too, and its own B if set. Everything else in stock is on request.</p>
          ${[['h', 'HomeLane'], ['d', 'DesignCafe']].map(([b, l]) => `<div class="small" style="margin:4px 0"><b>${l}</b>, wider in: ${EKINDS.map(([k, n2]) => `<label><input type="checkbox" data-mwide="${b}" value="${k}" ${String(cur[`${b}w`]).split(',').includes(k) ? 'checked' : ''}> ${ESC(n2)}</label>`).join(' ')} <label><input type="checkbox" data-mownb="${b}" ${cur[`${b}b`] === '1' ? 'checked' : ''}> and its own B</label></div>`).join('')}</fieldset>
        <fieldset><legend>Category C that goes to the palette</legend><p class="small muted" style="margin:0 0 6px">Kinds whose Category C homes chose goes to the palette instead of being closed to new designs.</p>
          <div class="pal">${MCATS.map(([k, l]) => `<label class="small"><input type="checkbox" data-mpal="${k}" ${pal.includes(k) ? 'checked' : ''}> ${ESC(l)}</label>`).join('')}</div>
          <details class="small" style="margin-top:8px"><summary class="muted">The cost line, shown on each item for reference</summary>
          ${s1('mlxl', 'Cost line', 80, 100, 0.5, cur.xl, (v) => `${v}%`, 'Per brand and kind, the materials that together carry this share of the cost. The categories decide the call; this shows where an item sits by cost.')}
          ${s1('mlql', 'Quantity line', 0, 100, 1, cur.ql, (v) => (Number(v) ? `${v}%` : 'off'), 'The cost line\'s own quantity guard. Off at 0.')}</details>
          <p class="small muted" style="margin-top:8px">Always: a merge takes its target's category; an edge band is never below the colour it edges; kit parts follow their modules.</p></fieldset>
      </div>
      <div class="flt"><button type="button" class="btn" id="mlsave" ${L.trying && !sameQ(cur, saved) ? '' : 'disabled'}>Save these lines</button>
        ${L.trying && saved ? '<button type="button" class="btn ghost" id="mlback">Back to the saved lines</button>' : ''}
        <button type="button" class="btn ghost" id="mlplat" ${(L.saved || L.trying) && !sameQ(cur, plat) || L.saved ? '' : 'disabled'}>Back to the platform's lines</button>
        <span class="small" id="mlmsg" role="status" aria-live="polite"></span></div></details>`;
  }
  function wireLines(area, m, L, again = () => materials(area, m)) {
    const cur = () => ML ?? toQ(L.used), saved = L.saved?.values ?? null, plat = toQ(L.platform);
    const go = (next) => { ML = sameQ(next, saved ?? plat) ? null : next; refresh(); again(); };
    const box = $('#mlines'); box.ontoggle = () => { F.linesOpen = box.open; };
    for (const el of m.querySelectorAll('#mlines input[type=range]')) {
      const k = el.dataset.k, f = k === 'ql' ? (v) => (Number(v) ? `${v}%` : 'off') : (v) => `${v}%`;
      el.oninput = () => { $(`#${el.id}v`).textContent = f(el.value); };
      el.onchange = () => go({ ...cur(), [k]: Number(el.value) });
    }
    $('#mlnew').onchange = (e) => { if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) go({ ...cur(), new: e.target.value }); };
    m.querySelectorAll('[data-mwide]').forEach((el) => { el.onchange = () => { const b = el.dataset.mwide; go({ ...cur(), [`${b}w`]: [...m.querySelectorAll(`[data-mwide="${b}"]:checked`)].map((x) => x.value).sort().join(',') }); }; });
    m.querySelectorAll('[data-mownb]').forEach((el) => { el.onchange = () => go({ ...cur(), [`${el.dataset.mownb}b`]: el.checked ? '1' : '0' }); });
    m.querySelectorAll('[data-mpal]').forEach((el) => { el.onchange = () => go({ ...cur(), pal: [...m.querySelectorAll('[data-mpal]:checked')].map((x) => x.dataset.mpal).join(',') }); });
    const post = async (values) => { const r = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cat: 'lines', lines: { which: 'materials', values } }) }); if (!r.ok) { $('#mlmsg').textContent = (await r.json()).error; return false; } return true; };
    const sv = $('#mlsave'); if (sv) sv.onclick = async () => { if (await post(cur())) { ML = null; refresh(); again(); } };
    const bk = $('#mlback'); if (bk) bk.onclick = () => { ML = null; refresh(); again(); };
    const pl = $('#mlplat'); if (pl) pl.onclick = async () => { if (L.saved && !(await post(null))) return; ML = null; refresh(); again(); };
  }
  /** the exercise's recommendation for boards (PD, 28 Nov 2026): five grades for both brands, one board at each kept
   * thickness */
  function boardPlan(plan, items) {
    const five = plan.filter((g) => !g.prelamOnly), skus = five.reduce((x, g) => x + g.skus, 0), boards = five.reduce((x, g) => x + g.thicknesses.length, 0);
    return `<div class="lineb"><h4>The recommendation: five grades, one board each, for both brands</h4>
      <p class="small">From this exercise: HDHMR, BWP ply, MDF-R, commercial ply and BWR ply. Each grade keeps the thicknesses 1% or more of either brand's homes chose, and at each thickness the one board most homes chose; every other board of the grade merges into it. The five grades' ${H.fmt(skus)} board SKUs become ${H.fmt(boards)} boards. <a href="#" data-go2="why">Why</a></p>
      <div class="tw"><table><thead><tr><th>Grade</th><th>What it does</th><th>The one board at each thickness</th><th class="n">SKUs today</th></tr></thead><tbody>
      ${plan.map((g) => `<tr><td><b>${ESC(g.name)}</b></td><td class="small">${ESC(g.job)}</td><td class="small">${g.prelamOnly || !g.thicknesses.length ? '<span class="muted">bought only as prelam: decided on Prelam, colour by colour</span>' : g.thicknesses.map((t) => `<div><b>${t.t} mm</b>: ${ESC(t.name)} <span class="muted">(${t.homes.HL ? `HomeLane ${H.fmt(t.homes.HL)}` : ''}${t.homes.HL && t.homes.DC ? ', ' : ''}${t.homes.DC ? `DesignCafe ${H.fmt(t.homes.DC)}` : ''} homes${t.skus > 1 ? `; ${t.skus - 1} more merge into it` : ''}${t.folds.length ? `; ${t.folds.join(', ')} mm fold in` : ''})</span>${t.missing ? ' <span class="lc lc-pal">MDF-R not yet listed at this thickness</span>' : ''}</div>`).join('')}</td><td class="n">${H.fmt(g.skus)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="small muted">Boards outside the five (QP's standard board, solid and rubber wood, particle board, acrylic, WPC, birch ply, 4 mm HDF) keep their own rules. Each board's call below carries this recommendation preselected.</p></div>`;
  }
  const short = (t) => { const x = String(t ?? '').split(/(?<=[.;])\s/)[0]; return x.length > 160 ? `${x.slice(0, 157)}…` : x; };
  async function materials(area, m) {
    const [x] = await Promise.all([loadArea(area), O ? null : loadO()]);
    const a = x.area, items = x.items, L = x.lines, q = F.q.trim().toLowerCase(), show = F.show ?? 'all';
    const inBrand = (r) => F.brand === 'all' || r.brand === F.brand || r.brand === 'both';
    const homesT = (r) => (r.homes?.HL ?? 0) + (r.homes?.DC ?? 0), costT = (r) => (r.depth?.HL?.cost ?? 0) + (r.depth?.DC?.cost ?? 0);
    const qOf = (r) => { const us = ['HL', 'DC'].map((b) => r.depth?.[b]).filter(Boolean); if (!us.length) return null; const u = us[0].u; return us.every((d) => d.u === u) ? { q: us.reduce((s2, d) => s2 + (d.q ?? 0), 0), u } : { q: us[0].q, u }; };
    const key = F.sort === 'qty' ? (r) => qOf(r)?.q ?? 0 : F.sort === 'cost' ? costT : homesT;
    const inForce = (r) => callIn(area, r) ?? 'open';
    const shown = items.filter((r) => inBrand(r) && (show === 'all' || inForce(r) === show) && (!q || `${r.name} ${r.sub} ${r.reason}`.toLowerCase().includes(q))).sort((p, s2) => key(s2) - key(p));
    const n = (w) => items.filter((r) => inBrand(r) && inForce(r) === w).length;
    const CALL3 = [['A', 'A'], ['B', 'B'], ['C', 'C'], ['merge', 'Merge']];
    const lim = F.more.mat ?? 100;
    // the boards page opens grade by grade (PD, 28 Nov 2026: "show the boards page, grade by grade"): the category team's
    // grades first, each opening to its boards by thickness, then the groups outside their list
    const gradeView = area === 'boards' && F.bview !== 'all';
    // prelam opens by where the colour goes (PD, 28 Nov 2026: "separate the exterior-facing prelims"): the panels its boards
    // were cut into on R2P quotes, outside (what customers see) or inside the carcass
    const faceView = (area === 'prelam' || area === 'shades') && F.pview !== 'all';
    const row = (r) => { const qq = qOf(r); return `<tr>
      <td>${r.picture ? `<img class="sw" src="/pictures/${ESC(r.picture)}" alt="" loading="lazy">` : r.hex ? `<span class="sw" style="background:${ESC(r.hex)}"></span>` : ''}${BR(r.brand)} <a href="#" data-item="${ESC(r.key)}"><b>${ESC(r.name)}</b></a><div class="why">${ESC(r.sub ?? '')}</div>${r.faces?.share != null ? `<div class="why">${Math.round(r.faces.share * 100)}% outside, on faces customers see; ${100 - Math.round(r.faces.share * 100)}% inside the carcass</div>` : ''}</td>
      <td class="n">${r.homes?.HL ? `<div>${BR('HL')} ${H.fmt(r.homes.HL)}</div>` : ''}${r.homes?.DC ? `<div>${BR('DC')} ${H.fmt(r.homes.DC)}</div>` : ''}${!homesT(r) ? '<span class="muted">none</span>' : ''}</td>
      <td class="n">${qq ? `${qty(qq.q)} <span class="muted small">${ESC(qq.u ?? '')}</span>` : '<span class="muted">-</span>'}</td>
      <td class="n">${costT(r) ? money(costT(r)) : '<span class="muted">-</span>'}</td>
      <td class="small">${catCell(r)}</td>
      <td>${esBtns(area, r.key, platOf(r))}<div class="why">${ESC(short(r.reason))}</div></td></tr>`; };
    function faceGroups() {
      const PG = [['outside', area === 'shades' ? 'Outside: what customers see' : 'Outside: the colours customers see', 'cut mostly into shutters, drawer facias, end panels, fillers, skirting, bed heads and wall panels'], ['both', 'Both outside and inside', 'between a quarter and 60% of it on faces customers see'], ['inside', area === 'shades' ? 'Inside: cut into the carcass' : 'Inside: the carcass colours', 'cut mostly into carcass sides, tops, bottoms, backs and shelves'], ['none', 'Not cut on R2P quotes', area === 'shades' ? 'a listing no home chose on R2P quotes' : 'a listing only, or no home chose its boards']];
      const sideOf = (r) => r.faces?.side ?? 'none', WORD = { A: 'A', B: 'B', C: 'C', merge: 'Merge', open: 'To decide' };
      const filtering = !!q || show !== 'all';
      return PG.map(([key, label, tip]) => {
        const all = items.filter((r) => inBrand(r) && sideOf(r) === key), rs = shown.filter((r) => sideOf(r) === key);
        if (!all.length || (filtering && !rs.length)) return '';
        const open = filtering || F.popen?.[key] !== false, cost = all.reduce((x, r) => x + costT(r), 0);
        const cs = all.map(costT).filter((v) => v > 0).sort((p2, q2) => q2 - p2), tot = cs.reduce((x, v) => x + v, 0), at = (f) => { let run = 0, k = 0; for (const v of cs) { run += v; k++; if (run >= f * tot - 1e-6) break; } return k; };
        const cnt = (w) => all.filter((r) => inForce(r) === w).length;
        return `<tr class="grp gradeh" data-pgroup="${key}"><td colspan="6"><span class="gtog" aria-hidden="true">${open ? '▾' : '▸'}</span> <b>${ESC(label)}</b> <span class="small">${H.fmt(all.length)} ${area === 'shades' ? 'items' : 'colours'}${cost ? ` · ${money(cost)} of cost${cs.length > 3 ? ` · ${H.fmt(at(0.8))} carry 80% of it, ${H.fmt(at(0.95))} carry 95%` : ''}` : ''}</span>
          <div class="small"><span class="muted">${ESC(tip)}</span> · ${['A', 'B', 'C', 'merge', 'open'].filter((w) => cnt(w)).map((w) => `${WORD[w]} ${H.fmt(cnt(w))}`).join(' · ')}</div></td></tr>${open ? rs.map(row).join('') : ''}`;
      }).join('');
    }
    function grades() {
      const G = a.grades ?? [], group = (rs) => { const mp = new Map(); for (const r of rs) (mp.get(r.variant) ?? mp.set(r.variant, []).get(r.variant)).push(r); return mp; };
      const byV = group(shown), allBy = group(items.filter(inBrand)), filtering = !!q || show !== 'all';
      const WORD = { A: 'A', B: 'B', C: 'C', merge: 'Merge', open: 'To decide' };
      let html = G.map((g) => {
        const all = allBy.get(g.key) ?? [], rs = (byV.get(g.key) ?? []).sort((p, s2) => (p.thickness ?? 0) - (s2.thickness ?? 0) || homesT(s2) - homesT(p));
        if ((!g.team && !all.length) || (filtering && !rs.length)) return '';
        const open = filtering || !!F.gopen?.[g.key], boards = new Set(all.map((r) => r.board)).size, th = [...new Set(all.map((r) => r.thickness).filter((v) => v != null))].sort((p, s2) => p - s2);
        const cnt = (w) => all.filter((r) => inForce(r) === w).length, top = [...all].sort((p, s2) => homesT(s2) - homesT(p))[0];
        return `<tr class="grp gradeh" data-grade="${ESC(g.key)}"><td colspan="6"><span class="gtog" aria-hidden="true">${all.length ? (open ? '▾' : '▸') : '·'}</span> <b>${ESC(g.label)}</b> <span class="tg ${g.team ? 'tg-h' : 'tg-o'}">${g.team ? 'the team\'s' : 'outside the team\'s list'}</span>
          <span class="small">${all.length ? `${H.fmt(all.length)} SKU${all.length > 1 ? 's' : ''} · ${H.fmt(boards)} board${boards > 1 ? 's' : ''} · ${th.join(', ')} mm${top && homesT(top) ? ` · most chosen: ${ESC(top.name)}, ${H.fmt(homesT(top))} homes` : ''}` : 'no plain board: bought only as prelam, under Prelam boards'}</span>
          ${all.length ? `<div class="small">${['A', 'B', 'C', 'merge', 'open'].filter((w) => cnt(w)).map((w) => `${WORD[w]} ${H.fmt(cnt(w))}`).join(' · ')}${g.teamCall ? ` <span class="muted">· the team's call: HomeLane ${ESC(g.teamCall.HL ?? 'not listed')}, DesignCafe ${ESC(g.teamCall.DC ?? 'not listed')}${g.teamCall.note ? `; ${ESC(g.teamCall.note)}` : ''}</span>` : ''}</div>` : ''}</td></tr>${open ? rs.map(row).join('') : ''}`;
      }).join('');
      const none = shown.filter((r) => !G.some((g) => g.key === r.variant));
      if (none.length) html += `<tr class="grp"><td colspan="6"><b>No grade</b></td></tr>${none.map(row).join('')}`;
      return html;
    }
    m.innerHTML = `<div class="crumb">2. Materials / ${ESC(a.title)}</div><h2 class="pg">${ESC(a.title)}</h2>
      ${area === 'prelam' ? '<p class="lede">Prelam is a colour on a board: each row is one colour, with every board it comes on beneath it and the board most homes chose as its default. Its homes, quantity and cost are its boards\' together (a two-colour board shared between its colours). Laminates pressed on in our factories are under Laminates and finishes; plain boards under Boards.</p>' : area === 'boards' ? '<p class="lede">Plain boards, the cores: ply, MDF, HDHMR, particle board and the rest. Boards that come laminated from the mill are under Prelam, by colour.</p>' : ''}
      ${area === 'boards' && a.plan ? boardPlan(a.plan, items) : ''}
      ${linesBar(L)}
      ${(() => { // how few carry the volume (PD, 29 Nov 2026: "Quantity for volume"): per brand, the items in A, B and C and the share of the quantity each carries
        const t = a.tiers; if (!t) return '';
        const one = (b) => { const g = t[b]?.main; return g?.tot ? `<b>${b === 'HL' ? 'HomeLane' : 'DesignCafe'}</b>: ${H.fmt(g.A.n)} carry ${pc1(g.A.share)} of its ${ESC(g.u)} (A), ${H.fmt(g.B.n)} ${pc1(g.B.share)} (B), ${H.fmt(g.C.n)} ${pc1(g.C.share)} (C)` : ''; };
        return `<p class="sub"><b>Volume, by quantity:</b> ${['HL', 'DC'].map(one).filter(Boolean).join('; ')}. HL and DC default: what each brand shows by default from the stock. <a href="#" data-go2="abc">Stock and offer</a></p>`; })()}
      <div class="states">
        <div><h4>Live today</h4><div class="big">${H.fmt(a.today)}</div><p>${ESC(a.noun)} in Nucleus${a.apart ? `; ${H.fmt(a.apart)} more only in the team's list` : ''}</p></div>
        <div class="ours"><h4>Category A</h4><div class="big">${H.fmt(n('A'))}</div><p>${tierSay(a, 'A')}</p></div>
        <div><h4>Category B</h4><div class="big">${H.fmt(n('B'))}</div><p>${tierSay(a, 'B')}</p></div>
        <div><h4>Category C</h4><div class="big">${H.fmt(n('C'))}</div><p>${tierSay(a, 'C')}; ${H.fmt(n('merge'))} merge into another</p></div>
        <div><h4>Set by a person</h4><div class="big">${H.fmt(O.endStates?.[area] ?? 0)}</div><p>of ${H.fmt(a.today)}; the rest carry the platform's call</p></div>
      </div>
      <div class="flt"><div class="seg" id="mshow"><button type="button" data-k="all" aria-pressed="${show === 'all'}">Every one <span class="muted">${H.fmt(items.filter(inBrand).length)}</span></button>${CALL3.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${show === k}">${l} <span class="muted">${H.fmt(n(k))}</span></button>`).join('')}</div>
        <div class="seg" id="mbr">${[['all', 'Both brands'], ['HL', 'HomeLane'], ['DC', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${F.brand === k}">${l}</button>`).join('')}</div>
        <input type="search" id="mq" placeholder="Search a name or reason" value="${ESC(F.q)}">
        ${area === 'prelam' || area === 'shades' ? `<div class="seg" id="mpview">${[['face', 'By where it goes'], ['all', 'Every one']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${(F.pview === 'all' ? 'all' : 'face') === k}">${l}</button>`).join('')}</div>` : ''}
        ${area === 'boards' ? `<div class="seg" id="mview">${[['grade', 'Grade by grade'], ['all', 'Every board']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${(F.bview === 'all' ? 'all' : 'grade') === k}">${l}</button>`).join('')}</div>${gradeView ? `<button type="button" class="btn ghost" id="mgall">${Object.values(F.gopen ?? {}).some(Boolean) ? 'Close every grade' : 'Open every grade'}</button>` : ''}` : ''}
        <div class="seg" id="msort"${gradeView ? ' hidden' : ''}><span class="small muted" style="padding:0 6px">Sort by</span>${[['homes', 'Projects'], ['qty', 'Quantity'], ['cost', 'Cost']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${(F.sort === 'qty' || F.sort === 'cost' ? F.sort : 'homes') === k}">${l}</button>`).join('')}</div></div>
      <div class="bulk" id="mbulk"><span class="small muted">Set the ${H.fmt(shown.length)} shown to:</span> <button type="button" class="btn ghost" data-bulk="A">A</button> <button type="button" class="btn ghost" data-bulk="B">B</button> <button type="button" class="btn ghost" data-bulk="C">C</button> <button type="button" class="btn ghost" data-bulk="merge">Merge</button> <button type="button" class="btn ghost" data-bulk="clear">The platform's call</button> <span class="small" id="mbulkmsg" role="status"></span></div>
      <div class="tw"><table class="dect"><thead><tr><th style="width:24%">Item</th><th class="n">Projects</th><th class="n">Quantity</th><th class="n">Cost</th><th style="width:19%">Category, per brand</th><th style="width:22%">The call</th></tr></thead><tbody>
        ${(gradeView ? grades() : faceView ? faceGroups() : shown.slice(0, lim).map(row).join('')) || '<tr><td colspan="6" class="muted">Nothing here with these filters.</td></tr>'}</tbody></table></div>
      ${!gradeView && !faceView && shown.length > lim ? `<p><button type="button" class="btn ghost" id="mmore">Show ${H.fmt(Math.min(100, shown.length - lim))} more of ${H.fmt(shown.length - lim)}</button></p>` : ''}
      <p class="sub">Projects are homes whose R2P quote used it in the 12 months; quantity is the year's total on those quotes, in its own unit; cost is at buying cost. The call is the item's category, A, B or C (Merge for a duplicate), one for both brands; it starts as the platform's (outlined): click another to set it, and click a person's pick again to go back to the platform's. Click a name for the rule behind the platform's call and its full record. <a href="#" data-go2="in-${area === 'prelam' ? 'shades' : catOf(area)}">The full ${area === 'prelam' || area === 'shades' ? 'shade' : ESC(a.noun.replace(/s$/, ''))} list</a>.</p>`;
    wireLines(area, m, L);
    const seg = (id, k) => { $(id).onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) { F[k] = b.dataset.k; F.more = {}; materials(area, m); } }; };
    seg('#mshow', 'show'); seg('#mbr', 'brand'); seg('#msort', 'sort');
    if (area === 'prelam' || area === 'shades') seg('#mpview', 'pview');
    if (area === 'boards') { seg('#mview', 'bview'); const ga = $('#mgall'); if (ga) ga.onclick = () => { const anyOpen = Object.values(F.gopen ?? {}).some(Boolean); F.gopen = anyOpen ? {} : Object.fromEntries((a.grades ?? []).map((g) => [g.key, true])); materials(area, m); }; }
    $('#mq').oninput = (e) => { F.q = e.target.value; clearTimeout(materials.t); materials.t = setTimeout(async () => { await materials(area, m); const i = $('#mq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    const mo = $('#mmore'); if (mo) mo.onclick = () => { F.more.mat = lim + 100; materials(area, m); };
    let armed = null;
    $('#mbulk').onclick = async (e) => {
      const b = e.target.closest('[data-bulk]'); if (!b) return;
      const msg = $('#mbulkmsg'), v = b.dataset.bulk;
      if (armed !== v) { armed = v; msg.textContent = `Click again to set all ${shown.length.toLocaleString('en-IN')} shown to ${v === 'clear' ? 'the platform\'s call' : VWORD[v] ?? v}.`; return; }
      armed = null;
      const r = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cat: catOf(area), endState: { keys: shown.map((r2) => r2.key), value: v } }) });
      if (r.ok) { S.settings = await r.json(); O = null; materials(area, m); } else msg.textContent = (await r.json()).error;
    };
    m.onclick = async (e) => {
      if (onRule(e)) return;
      if (await onEs(e)) return;
      const it = e.target.closest('[data-item]'); if (it) { e.preventDefault(); drawer(area, items.find((r) => r.key === it.dataset.item)); return; }
      const pg = e.target.closest('[data-pgroup]'); if (pg) { F.popen = { ...(F.popen ?? {}), [pg.dataset.pgroup]: F.popen?.[pg.dataset.pgroup] === false }; materials(area, m); return; }
      const gh = e.target.closest('[data-grade]'); if (gh) { F.gopen = { ...(F.gopen ?? {}), [gh.dataset.grade]: !F.gopen?.[gh.dataset.grade] }; materials(area, m); return; }
      const g = e.target.closest('[data-go2]'); if (g) { e.preventDefault(); H.go(g.dataset.go2); }
    };
  }

  // ---------- the carcass colour, one decision (PD, 28 Nov 2026: "make a carcass one decision"): the inside of the carcass
  // comes as prelam boards or as a raw core with a liner laminate; both routes together, brand by brand, by inside area
  async function carcassPage(m) {
    await loadO(true);
    const C = O.carcass; if (!C) throw new Error('not built yet: npm run atom');
    const band = (x) => (x.at < 0.9 - 1e-9 ? 'A' : x.at < 0.99 - 1e-9 ? 'B' : 'C');
    const brand = (b) => { const c = C.brands[b], v = c.colours, k = (t) => v.filter((x) => band(x) === t).length;
      return `<div><h4>${b === 'HL' ? 'HomeLane' : 'DesignCafe'} <span class="muted small">${qty(c.area)} sq ft of inside panels, ${H.fmt(v.length)} colours</span></h4>
        <p class="small">${k('A')} colour${k('A') > 1 ? 's' : ''} carry 90% of it, ${k('A') + k('B')} carry 99%.</p>
        <div class="tw"><table><thead><tr><th>Colour</th><th class="n">As prelam</th><th class="n">As liner laminate</th><th class="n">Share</th><th class="n">Running</th><th class="n">Homes</th><th>Band</th></tr></thead><tbody>
        ${v.slice(0, 30).map((x) => `<tr><td><b>${ESC(x.name)}</b></td><td class="n">${x.prelam ? qty(x.prelam) : '<span class="muted">-</span>'}</td><td class="n">${x.laminate ? qty(x.laminate) : '<span class="muted">-</span>'}</td><td class="n">${pc1(x.share)}</td><td class="n">${pc1(x.at + x.share)}</td><td class="n">${H.fmt(x.homes)}</td><td><span class="cl cl-${band(x) === 'A' ? 'keep' : band(x) === 'B' ? 'review' : 'disc'}">${band(x)}</span></td></tr>`).join('')}
        </tbody></table></div>${v.length > 30 ? `<p class="sub">and ${H.fmt(v.length - 30)} more, each under ${pc1(v[30].share)}</p>` : ''}</div>`; };
    m.innerHTML = `<div class="crumb">2. Materials / Carcass colours</div><h2 class="pg">Carcass colours</h2>
      <p class="lede">The inside of the carcass (its sides, top, bottom, back and shelves) comes in a colour two ways: a prelam board bought laminated from the mill, or a raw core with a liner laminate pressed on in the factory. It is one decision, so here the two routes are added together, colour by colour, by the area each was cut into inside panels on the R2P quotes of the 12 months.</p>
      <div class="lineb"><h4>The decision</h4><p class="small">A carcass colour is not a customer's choice in most homes: it is the standard inside. ${(() => { const a = (b) => C.brands[b].colours.filter((x) => band(x) === 'A').map((x) => x.name); return `HomeLane's inside is ${ESC(a('HL').join(', '))}; DesignCafe's is ${ESC(a('DC').join(', '))}.`; })()} The bands below are a first cut: <b>A</b> the colours that together carry 90% of the inside area, <b>B</b> the next ones to 99%, <b>C</b> the rest, which would be made only on request. Whether both brands should share one carcass standard is the question to settle.</p></div>
      <div class="two">${brand('HL')}${brand('DC')}</div>
      <p class="sub">Inside panels are those the quotes name as carcass sides, tops, bottoms, backs, shelves, partitions, rippers, supports and drawer boxes; a two-colour prelam board counts half under each of its colours. Decorative laminates cut onto inside panels (a wardrobe laminated inside and out) are not counted here: they are a design choice, on the Laminates page.</p>`;
  }

  // ---------- why these decisions (PD, 28 Nov 2026: "an overall justification tab that justifies the decisions made in
  // plain text in a simple way"): every decision of the exercise, why, and what is not settled, with the numbers in force
  async function why(m) {
    await loadO(true);
    const [r2p, kitS, bx] = await Promise.all(['/api/r2p', '/api/kit?summary=1', '/api/recommend/boards'].map((u) => fetch(u).then((r) => (r.ok ? r.json() : null)).catch(() => null)));
    const A = O.areas, L = O.lines.used, line = O.line, B = r2p?.brands, plan = bx?.area?.plan ?? [];
    const pct = (x) => `${+(x * 100).toFixed(1)}%`, n = (x) => H.fmt(x);
    const ks = kitS ? Object.values(kitS.sets).reduce((x, s2) => ({ cab: x.cab + s2.cabinets, p: x.p + s2.outcome.preset, s: x.s + s2.outcome.same, b: x.b + s2.outcome.buildable, o: x.o + s2.outcome.out, used: x.used + s2.usedOut, kept: x.kept + s2.piecesKept, pieces: x.pieces + s2.pieces }), { cab: 0, p: 0, s: 0, b: 0, o: 0, used: 0, kept: 0, pieces: 0 }) : null;
    const five = plan.filter((g) => !g.prelamOnly), boardsAfter = five.reduce((x, g) => x + g.thicknesses.length, 0), boardSkus = five.reduce((x, g) => x + g.skus, 0);
    const rec = line?.alreadyDiscontinued?.record, tl = A.shades?.tiers?.HL?.main;
    const sec2 = (t, body) => `<section class="why"><h3 class="sec">${ESC(t)}</h3>${body}</section>`;
    const ul = (xs) => `<ul class="plain">${xs.filter(Boolean).map((x) => `<li>${x}</li>`).join('')}</ul>`;
    m.innerHTML = `<div class="crumb">Project Atom / Why these decisions</div><h2 class="pg">Why these decisions</h2>
      <p class="lede">The catalogue keeps what homes actually chose, in one catalogue for HomeLane and DesignCafe, and lets go of the long tail that few homes chose. Every decision below follows from that, and each is a proposal: the catalogue leaders make the final call.</p>
      ${sec2('What the platform looked at', ul([
        B ? `${n(B.HL.homes + B.DC.homes)} homes that reached R2P in the 12 months to 28 Nov 2026: HomeLane ${n(B.HL.homes)}, DesignCafe ${n(B.DC.homes)}. Each home is read on its R2P quote, the latest production-start quote on or before its R2P date, because that is what was actually made.` : 'Every home that reached R2P in the 12 months, each read on its R2P quote.',
        `Every quote is broken into its modules and its other lines, and every module into its raw materials, each costed at buying cost${B ? `: ${money(B.HL.material + B.DC.material)} of materials` : ''}.`,
        'Each item is judged three ways: how many projects chose it, how much of it went into homes (sq ft, metres, pieces), and what it cost.',
      ]))}
      ${sec2('Category A, B and C: a tight catalogue for most homes, the rest at a price', ul([
        `<b>The idea.</b> Most homes should be served from a small catalogue that is the most used, the easiest to get and never at risk of running out. That is Category A. Slightly rarer variants that take an item out of the standard production cycle are Category B, offered with more lead time or at a higher price. Everything else is Category C, which in most cases we stop offering. A and B are what we run as a business.`,
        `<b>Volume is quantity.</b> Per brand and kind, items are ranked by the quantity homes used on R2P quotes: sq ft of boards, prelam and laminates, metres of edge band, pieces of hardware, a module's pieces. Quantity, not cost, because a cheap part used in many homes is exactly what has to be in stock.`,
        `<b>A</b> is the few items that together carry ${pct(L.aLine)} of that quantity${tl ? ` (for HomeLane laminates, ${n(tl.A.n)} of ${n(tl.A.n + tl.B.n + tl.C.n)})` : ''}. <b>B</b> is the rest of real demand, to ${pct(L.bLine)}, plus anything ${pct(L.breadth)} or more of a brand's homes, or of both, chose. <b>C</b> is past that and rare for both brands.`,
        `<b>SAP decides how easy an A item is to keep.</b> An A item that SAP buys for each order (JIT) where most of its kind is held at a minimum stock level (MSL), or that the maker ships for each order, moves to B, smallest first, as long as A still carries ${pct(L.aFloor)}. Past that it stays in A and is flagged for procurement to hold it at MSL. A stock-out today is flagged, never a reason to change the catalogue, because stock is a snapshot.`,
        '<b>One stock list, two offers.</b> HomeLane and DesignCafe are each ranked on their own R2P quotes, and the stock takes what either brand needs: an item is A when either brand needs it in its own 95%, so each brand\'s volume stays covered. What a brand shows its customers is a separate choice. HomeLane, whose promise is predictability, shows its own A by default. DesignCafe, whose ethos is walking with the customer, shows every stocked A finish and handle, the other brand\'s too, and its own B. Those are already held because of the other brand\'s volume, so the variety costs no extra stock. Everything else in stock is on request.',
        '<b>The two brands choose different finishes and handles.</b> Of the laminates each needs in A only a few are the same item, of the handles none. The platform proposes pairs that may look the same, from another maker or under another code; a pair a person confirms becomes one item, which shrinks the stock and makes the shared range real.',
        '<b>What follows something else.</b> A duplicate merges into the item it duplicates and takes its category, its quantity counted with it. An edge band is never below the colour it edges. Kit parts follow their modules. A module is A when it is a configuration among those carrying 95% of a room\'s pieces, B when it is another configuration or something the kit can still build, and C when it needs a part outside the kit.',
        `<b>C means closed to new designs.</b> Nothing goes while a home between booking and installation uses it; it goes once those homes are installed, and at once only if no home chose it in 12 months. ${L.palette.length ? `The C of ${ESC(L.palette.join(' and '))} goes to the palette instead, because a colour or a handle is a design choice as much as a volume.` : ''} A few C items may come back as made to order, only when paid for.`,
        rec ? `<b>Already discontinued items are kept apart.</b> HomeLane ${n(rec.HL.modules)} modules and ${n(rec.HL.materials)} materials, DesignCafe ${n(rec.DC.modules)} and ${n(rec.DC.materials)}, are switched off in Nucleus already though homes used them; there is nothing to decide about them.` : '',
      ]))}
      ${sec2('Boards: five grades, one board each, for both brands', ul([
        (() => { const team = new Set((bx?.area?.grades ?? []).filter((g) => g.team).map((g) => g.key)), tr = (bx?.items ?? []).filter((r) => team.has(r.variant)); return `A board is never seen by the customer, so the same board should exist once. Today the same board is listed again for each brand, channel and maker's name: of our ${n(bx?.items?.length ?? 0)} plain board SKUs, ${n(tr.length)} under the category team's grades are ${n(new Set(tr.map((r) => r.board)).size)} physical boards, and ${n((bx?.items?.length ?? 0) - tr.length)} sit outside their grades.`; })(),
        `<b>Five grades</b>, each with one job: ${five.map((g) => `${ESC(g.name)} (${ESC(g.job)})`).join('; ')}; and BWR ply, bought only as prelam, decided with its colours.`,
        `<b>Thicknesses.</b> Each grade keeps the thicknesses ${pct(L.breadth)} or more of either brand's homes chose; a thickness fewer homes chose folds into the nearest kept one. At each thickness, the board most homes chose is the one board for both brands, and the rest merge into it: the five grades' ${n(boardSkus)} SKUs become ${n(boardsAfter)} boards.`,
        '<b>Commercial ply stays.</b> It is DesignCafe\'s main carcass board (its largest by area), both brands\' backs, and HomeLane\'s 23.5 mm. Moving it to another grade would change cost and quality, not just tidy the list.',
        '<b>MDF-R is the one MDF.</b> It is moisture resistant and already HomeLane\'s largest board by area; one MDF then serves both the carcass and the core for acrylic, PU and membrane fronts. Nucleus does not list a plain MDF-R at 18 mm or in a thin board yet, so the most chosen plain MDF stays at those thicknesses until it is.',
        'Boards outside the five (QP\'s standard board, solid and rubber wood, particle board, acrylic, WPC, birch ply) keep their own rules.',
      ]))}
      ${sec2('Prelam: a colour on a board, decided colour by colour', ul([
        'A prelam board comes laminated from the mill, so its colour is part of the board: the colour is the choice, the board comes with it. Prelam is kept apart from plain boards.',
        `So prelam is decided colour by colour: ${n(A.prelam?.today ?? 0)} colours, each with the boards it comes on and the board most homes chose as its default. A colour stays while homes choose it, and is past the cost line only when every board it comes on is.`,
      ]))}
      ${sec2('Modules: a kit of structures, inner sets and facades', ul([
        'Every cabinet is one structure (the box), one inner set (what sits inside it) and one facade (the whole front: shutters, and drawers with their boxes). Finish is not part of it: every facade takes the finishes allowed for its type.',
        kitS ? `The kit keeps the structures, inner sets and facades that carry ${pct(kitS.lines.used.structureLine)} of what homes chose in each room, or ${pct(kitS.lines.used.breadth)} of either brand's homes: ${n(kitS.kit.structure)} structures, ${n(kitS.kit.inner)} inner sets and ${n(kitS.kit.facade)} facades, one kit for both brands.` : '',
        ks ? `Today's ${n(ks.cab)} cabinets become ${n(ks.p)} configurations (each structure's most chosen fabrications, until they carry ${pct(kitS.lines.used.presetShare)} of its pieces, as many as that takes). ${n(ks.s)} are the same as a configuration and fold into it, ${n(ks.b)} can still be built from the kit, and ${n(ks.o)} need a part outside the kit and are taken out. The kit still makes ${pct(ks.kept / ks.pieces)} of the cabinet pieces homes chose.` : '',
        'Most of today\'s modules are the same box with a different front or inside, listed again as a new code. A kit keeps every choice a home makes possible with far fewer codes.',
        'A module chosen by 1% or more of a brand\'s homes cannot go out: each of its parts is chosen at least as often, so each is kept.',
      ]))}
      ${sec2('The calls: the platform proposes, people decide', ul([
        'Every material and every module carries one call: its category, A, B or C, or Merge for a duplicate. The platform\'s call is preselected; a person sets another on top of it.',
        'The lines behind every call (the A and B lines, the floor under A, the high-use guard, each brand\'s wider range, the palette, the kit\'s lines) can be moved and saved by the leaders; every call follows the saved lines. The cost line no longer changes a call: it only shows where an item sits by cost.',
        'The Category team makes each switch through the impact check.',
      ]))}
      ${sec2('What is not settled yet', ul([
        'Purchase lead times and vendors are not read yet: they are in SAP\'s purchase orders (ME2N), which this login cannot read. With them, a long lead time could also move an item from A to B.',
        'Which processes take an item out of the standard production cycle (PU, acrylic, membrane, glass, aluminium, Gola, a non-standard size) is to be agreed; until then B comes from the data alone.',
        'DesignCafe\'s buying costs come from a ratio to its prices, not from SAP; HomeLane\'s from SAP where it has them.',
        'Edge band costs are assumed from their price.',
        'Finish on a plain board (raw, one side or both sides laminated) is treated as a finish, like prelam.',
        'MDF-R is not yet listed in Nucleus at 18 mm or as a thin board.',
        'The 3D of a module exists only where Module Analytics has taken it apart.',
        'Everything reads the 12 months to 28 Nov 2026; it is refreshed when the window moves on.',
      ]))}`;
    m.onclick = (e) => { const g = e.target.closest('[data-go2]'); if (g) { e.preventDefault(); H.go(g.dataset.go2); } };
  }

  // ---------- Stock and what each brand offers (PD, 29 Nov 2026: "separate A | B | C lists for both brands"; then "yes,
  // build the split"): one stock list for the business, kind by kind, then what each brand offers from it by its ethos,
  // then one brand's lists: by default, on request, not offered
  const KINDS = [['kitchen', 'Kitchen units'], ['wardrobes', 'Wardrobes, lofts and storage'], ['other', 'Beds, jaali and the rest'], ['boards', 'Boards'], ['prelam', 'Prelam'], ['shades', 'Laminates and finishes'], ['edgebands', 'Edge bands'], ['handles', 'Handles'], ['hardware', 'Hardware'], ['accessories', 'Accessories'], ['glass', 'Glass and legs']];
  const TB = {};
  async function abc(m, again = false) {
    const br = F.abcBrand ?? 'DC', qs = LQ();
    const cur = await (TB[`${br}${qs}`] ??= fetch(`/api/tiers?brand=${br}${qs ? `&${qs.slice(1)}` : ''}`).then((r) => r.json()));
    if (cur.error) throw new Error(cur.error);
    const L = cur.lines, li = cur.linesInfo, pl = (x) => `${+(x * 100).toFixed(1)}%`, E = L.ethos;
    const byId = (id) => cur.areas.find((a) => a.id === id);
    const wideOf = (b, id) => E[b].wide.includes(id);
    const stockRow = ([id, label]) => { const a = byId(id); if (!a) return ''; return `<tr><td><b>${ESC(label)}</b></td>${['A', 'B', 'C'].map((c) => `<td class="n">${H.fmt(a.stock[c])}</td>`).join('')}<td class="n">${a.stock.merge ? H.fmt(a.stock.merge) : '<span class="muted">0</span>'}</td></tr>`; };
    const offerRow = ([id, label]) => { const a = byId(id); if (!a) return ''; const cell = (b) => `<td class="n">${wideOf(b, id) ? '<b>' : ''}${H.fmt(a.offer[b].default)}${wideOf(b, id) ? '</b>' : ''}</td><td class="n muted">${H.fmt(a.offer[b].request)}</td>`; return `<tr${wideOf('DC', id) || wideOf('HL', id) ? ' class="wide"' : ''}><td><a href="#" data-abck="${id}"><b>${ESC(label)}</b></a>${wideOf('DC', id) ? ' <span class="small muted">DesignCafe wider</span>' : ''}${wideOf('HL', id) ? ' <span class="small muted">HomeLane wider</span>' : ''}</td>${cell('HL')}${cell('DC')}</tr>`; };
    const A = cur.areas.filter((a) => KINDS.some(([k]) => k === a.id)), open = F.abcOpen ?? 'shades', lim = F.more.abc ?? 25;
    const OFF = [['default', 'Offered by default', (a) => wideOf(br, a.id) ? `its own A${E[br].ownB ? ' and B' : ''}, and every other stocked A` : 'its own A'], ['request', 'On request', () => 'in stock, not in its default range'], ['none', 'Not offered', () => 'Category C, or merged into another']];
    const colOf = (x) => x.offer ?? 'none';
    const list = (a, k) => {
      const q = F.q.trim().toLowerCase(), rows = a.rows.filter((x) => colOf(x) === k && (!q || `${x.name} ${x.sub}`.toLowerCase().includes(q))), mod = MODS.includes(a.id);
      return `<ol>${rows.slice(0, lim).map((x) => `<li><a href="#" data-abci="${ESC(a.id)}|${ESC(x.key)}"><b>${ESC(x.name)}</b></a> ${x.stock && x.stock !== 'merge' ? catChip(x.stock) : ''}${x.c && x.c !== x.stock ? ` <span class="small muted">its own ${ESC(x.c)}</span>` : !x.c ? ' <span class="small muted">the other brand\'s</span>' : ''}${x.merge ? ` <span class="small muted">merges into ${ESC(x.merge)}</span>` : x.q ? ` <span class="small muted">${pc1(x.sh)} · ${qty(x.q, mod ? 'pieces' : x.u)}</span>` : ''}${x.held ? ` <span class="lc lc-pal" title="${ESC(x.issue ?? '')}">procurement to fix</span>` : ''}${x.moved ? ` <span class="lc lc-pal" title="${ESC(x.issue ?? '')}">from A</span>` : ''}${x.stock2 ? ` <span class="lc lc-cut" title="${ESC(x.stock2)}">out of stock today</span>` : ''}${x.person ? ` <span class="small"><b>a person: ${ESC(VWORD[x.person] ?? x.person)}</b></span>` : ''}</li>`).join('')}</ol>${rows.length > lim ? `<p class="small muted">and ${H.fmt(rows.length - lim)} more · <a href="#" data-abcmore="1">show more</a></p>` : rows.length ? '' : '<p class="small muted">none</p>'}`;
    };
    const kind = (a) => {
      const g = a.tiers?.main, isOpen = open === a.id, n = (k) => a.rows.filter((x) => colOf(x) === k).length;
      const head = `<tr class="grp gradeh" data-abck="${a.id}"><td colspan="4"><span class="gtog" aria-hidden="true">${isOpen ? '▾' : '▸'}</span> <b>${ESC(a.title)}</b> <span class="small">by default ${H.fmt(n('default'))} · on request ${H.fmt(n('request'))} · not offered ${H.fmt(n('none'))}${g?.tot ? ` · its own A carries ${pc1(g.A.share)} of its ${ESC(g.u)}` : ''}</span></td></tr>`;
      if (!isOpen) return head;
      return `${head}<tr><td colspan="4"><div class="abcg">${OFF.map(([k, t, sub]) => `<div><h4>${ESC(t)} <span class="small muted">${H.fmt(n(k))}</span></h4><div class="small muted">${ESC(sub(a))}</div>${list(a, k)}</div>`).join('')}</div></td></tr>`;
    };
    m.innerHTML = `<div class="crumb">Project Atom / Stock and offer</div><h2 class="pg">Stock, and what each brand offers</h2>
      <p class="lede">The business keeps one stock list. <b>A</b>: what either brand needs in its own ${pl(L.aLine)} of a kind's quantity, held in stock (A always carries at least ${pl(L.aFloor)} of each brand's volume once SAP has moved what it cannot keep easily). <b>B</b>: the rest of real demand, to ${pl(L.bLine)}, or anything ${pl(L.breadth)} of a brand's homes chose. <b>C</b>: taken out by default. Each brand then offers from that stock by its own ethos: HomeLane its own A; DesignCafe, walking with the customer, every stocked A finish and handle${E.DC.ownB ? ' and its own B' : ''}. Everything else in stock is on request.</p>
      ${linesBar(li)}
      <div class="tw2">
      <section><h3 class="sec">The stock: one list for the business</h3>
      <div class="tw"><table class="ovt"><thead><tr><th>Kind</th>${['A', 'B', 'C'].map((c) => `<th class="n">${catChip(c)}</th>`).join('')}<th class="n">Merge</th></tr></thead><tbody>${KINDS.map(stockRow).join('')}</tbody></table></div></section>
      <section><h3 class="sec">What each brand offers <span class="muted small">by default, and on request</span></h3>
      <div class="tw"><table class="ovt"><thead><tr><th rowspan="2">Kind</th><th class="n" colspan="2">HomeLane</th><th class="n" colspan="2">DesignCafe</th></tr><tr><th class="n">Default</th><th class="n">Request</th><th class="n">Default</th><th class="n">Request</th></tr></thead><tbody>${KINDS.map(offerRow).join('')}</tbody></table></div></section>
      </div>
      ${cur.equivApplied ? `<p class="sub">${H.fmt(cur.equivApplied)} items are merged into the same look from the other brand, as people confirmed. <a href="#" data-go2="equiv">Same look, another maker</a></p>` : `<p class="sub">Laminates and handles that may look the same across the two brands are on <a href="#" data-go2="equiv">Same look, another maker</a>: a pair a person confirms becomes one item.</p>`}
      <h3 class="sec">The lists</h3>
      <div class="flt"><div class="seg" id="abcbr">${[['HL', 'HomeLane'], ['DC', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${br === k}">${l}</button>`).join('')}</div>
        <input type="search" id="abcq" placeholder="Search a name" value="${ESC(F.q)}"></div>
      <div class="tw"><table class="dect"><tbody>${A.map(kind).join('')}</tbody></table></div>
      <p class="sub">Each item shows its stock category and, where it differs, the brand's own need (from its own R2P quotes; "the other brand's" when only the other brand chose it). Quantity is the brand's total on its R2P quotes in the 12 months, in the kind's own unit. The call on each item is its stock category, set on its kind's page or on the module kit; click a name to open it.</p>`;
    wireLines('abc', m, li, () => { for (const k of Object.keys(TB)) delete TB[k]; abc(m, true); });
    $('#abcbr').onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) { F.abcBrand = b.dataset.k; F.more = {}; abc(m, true); } };
    $('#abcq').oninput = (e) => { F.q = e.target.value; clearTimeout(abc.t); abc.t = setTimeout(async () => { await abc(m, true); const i = $('#abcq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    m.onclick = async (e) => {
      if (onRule(e)) return;
      const k = e.target.closest('[data-abck]'); if (k) { e.preventDefault(); F.abcOpen = open === k.dataset.abck ? null : k.dataset.abck; F.more = {}; abc(m, true); return; }
      if (e.target.closest('[data-abcmore]')) { e.preventDefault(); F.more.abc = lim + 50; abc(m, true); return; }
      const it = e.target.closest('[data-abci]'); if (it) { e.preventDefault(); const [area, ...rest] = it.dataset.abci.split('|'), key = rest.join('|'); const x = await loadArea(area); const r = x.items.find((y) => y.key === key); if (r) drawer(area, r); return; }
      const g = e.target.closest('[data-go2]'); if (g) { e.preventDefault(); H.go(g.dataset.go2); }
    };
    return again;
  }

  // ---------- Same look, another maker (PD, 29 Nov 2026: the split, step 4): the platform's proposed pairs, laminates and
  // handles one brand chose against the other brand's, and a person's word on each; only "Same" merges them
  async function equivPage(m, again = false) {
    const d = await fetch('/api/equiv').then((r) => r.json()); if (d.error) throw new Error(d.error);
    const kind = F.eqKind ?? 'shades', lvl = F.eqLvl ?? 'all', q = F.q.trim().toLowerCase(), lim = F.more.eq ?? 60;
    const all = d[kind] ?? [], shown = all.filter((x) => (lvl === 'all' || x.level === lvl || (lvl === 'decided' && x.person)) && (!q || `${x.an} ${x.bn}`.toLowerCase().includes(q)));
    const n = (k, f) => (d[k] ?? []).filter(f).length;
    const sw = (pic, hex) => (pic ? `<img class="sw" src="/pictures/${ESC(pic)}" alt="" loading="lazy">` : hex ? `<span class="sw" style="background:${ESC(hex)}"></span>` : '<span class="sw"></span>');
    const side = (b, name, make, code, cat, qn, h, pic, hex, u) => `${sw(pic, hex)}${BR(b)} <b>${ESC(name)}</b><div class="why">${ESC([make, code].filter(Boolean).join(' · '))}${cat ? ` · ${b}'s own ${ESC(cat)}` : ''} · ${H.fmt(h)} homes${qn ? `, ${qty(qn, u ?? (kind === 'handles' ? 'pieces' : 'sq ft'))}` : ''}</div>`;
    const btns = (x) => `<span class="call3" data-eq="${ESC(x.id)}">${[['same', 'Same'], ['different', 'Not the same']].map(([v, l]) => `<button type="button" data-v="${v}" class="${x.person === v ? (v === 'same' ? 'on-A' : 'on-C') : ''}" aria-pressed="${x.person === v}">${l}</button>`).join('')}</span><span class="callby">${x.person ? `${x.person === 'same' ? 'one item' : 'kept apart'}: a person, ${ESC(String(x.at ?? '').slice(0, 10))}` : 'not decided: kept apart until a person says Same'}</span>`;
    m.innerHTML = `<div class="crumb">Project Atom / Same look, another maker</div><h2 class="pg">Same look, another maker</h2>
      <p class="lede">The two brands choose different finishes and handles: of the laminates each needs in Category A only a few are the same item, of the handles none. Items with the same maker code are already one. These are the next layer: a laminate or handle one brand chose and one the other brand chose that may look the same, from another maker or under another code. The platform only proposes; a pair becomes one item when a person says Same, and the one fewer homes chose then merges into the other.</p>
      <div class="states">
        <div class="ours"><h4>Laminates</h4><div class="big">${H.fmt(n('shades', () => true))}</div><p>${H.fmt(n('shades', (x) => x.level === 'strong'))} look the same (same pattern and surface, photo colours 3 or less apart, or the same name), ${H.fmt(n('shades', (x) => x.level === 'likely'))} close</p></div>
        <div><h4>Handles</h4><div class="big">${H.fmt(n('handles', () => true))}</div><p>the same kind, size and finish, in another design or make: close, for a person to judge; ${H.fmt(n('handles', (x) => x.level === 'strong'))} look the same in their photos</p></div>
        <div><h4>Decided by a person</h4><div class="big">${H.fmt(n('shades', (x) => x.person) + n('handles', (x) => x.person))}</div><p>${H.fmt(n('shades', (x) => x.person === 'same') + n('handles', (x) => x.person === 'same'))} the same, now one item; ${H.fmt(d.applied ?? 0)} merged in the recommendation</p></div>
      </div>
      <div class="flt"><div class="seg" id="eqk">${[['shades', 'Laminates'], ['handles', 'Handles']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${kind === k}">${l} <span class="muted">${H.fmt((d[k] ?? []).length)}</span></button>`).join('')}</div>
        <div class="seg" id="eql">${[['all', 'Every pair'], ['strong', 'Look the same'], ['likely', 'Close'], ['decided', 'Decided']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${lvl === k}">${l}</button>`).join('')}</div>
        <input type="search" id="eqq" placeholder="Search a name" value="${ESC(F.q)}"></div>
      <div class="tw"><table class="dect"><thead><tr><th style="width:27%">HomeLane chose</th><th style="width:27%">DesignCafe chose</th><th>Why they may be the same</th><th style="width:20%">A person's word</th></tr></thead><tbody>
        ${shown.slice(0, lim).map((x) => `<tr><td>${side('HL', x.an, x.am, x.ac, x.acat, x.aq, x.ah, x.apic, x.ahex, x.u)}</td><td>${side('DC', x.bn, x.bm, x.bc, x.bcat, x.bq, x.bh, x.bpic, x.bhex, x.u)}</td><td class="small"><span class="lc ${x.level === 'strong' ? 'lc-in' : 'lc-pal'}">${x.level === 'strong' ? 'look the same' : 'close'}</span> ${ESC(x.why.join('; '))}</td><td><div class="es">${btns(x)}</div></td></tr>`).join('') || '<tr><td colspan="4" class="muted">No pairs with these filters.</td></tr>'}
      </tbody></table></div>
      ${shown.length > lim ? `<p><button type="button" class="btn ghost" id="eqmore">Show ${H.fmt(Math.min(60, shown.length - lim))} more of ${H.fmt(shown.length - lim)}</button></p>` : ''}
      <p class="sub">Only items in stock are paired (Category A or B for the brand that chose them). Laminates pair within one finish family and pattern, with the same surface where both are known; colour comes from each laminate's photograph. Handles pair on kind, size and finish family; most handles have no photograph colour, so a person judges the look.</p>`;
    const seg = (id, k) => { $(id).onclick = (e) => { const b = e.target.closest('button[data-k]'); if (b) { F[k] = b.dataset.k; F.more = {}; equivPage(m, true); } }; };
    seg('#eqk', 'eqKind'); seg('#eql', 'eqLvl');
    $('#eqq').oninput = (e) => { F.q = e.target.value; clearTimeout(equivPage.t); equivPage.t = setTimeout(async () => { await equivPage(m, true); const i = $('#eqq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
    const mo = $('#eqmore'); if (mo) mo.onclick = () => { F.more.eq = lim + 60; equivPage(m, true); };
    m.onclick = async (e) => {
      const b = e.target.closest('[data-eq] button'); if (!b) return;
      const id = b.closest('[data-eq]').dataset.eq, x = all.find((y) => y.id === id), v = x?.person === b.dataset.v ? 'clear' : b.dataset.v;
      const r = await fetch('/api/settings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ cat: 'equiv', equivalents: { pairs: [id], value: v } }) });
      if (r.ok) { for (const k of Object.keys(TB)) delete TB[k]; refresh(); equivPage(m, true); }
    };
    return again;
  }

  // ---------- 4. Final calls: the call in force for every item, kind by kind and room by room: the platform's, or a
  // person's on top of it, and where they differ
  async function finalCalls(m) {
    const f = await fetch('/api/final').then((r) => r.json()); if (f.error) throw new Error(f.error);
    const tot = f.areas.reduce((x, a) => ({ items: x.items + a.items, A: x.A + a.A, B: x.B + a.B, C: x.C + a.C, merge: x.merge + a.merge, open: x.open + a.open, person: x.person + a.byPerson, differ: x.differ + a.differ }), { items: 0, A: 0, B: 0, C: 0, merge: 0, open: 0, person: 0, differ: 0 });
    const go = (a) => (a.kind === 'kit' ? 'kit' : `dec-${a.id}`);
    const row = (a) => `<tr><td><a href="#" data-go3="${go(a)}"><b>${ESC(a.title)}</b></a></td><td class="n">${H.fmt(a.items)}</td>${['A', 'B', 'C', 'merge'].map((k) => `<td class="n">${a[k] ? H.fmt(a[k]) : '<span class="muted">0</span>'}</td>`).join('')}<td class="n">${H.fmt(a.offer?.HL?.default ?? 0)}</td><td class="n">${H.fmt(a.offer?.DC?.default ?? 0)}</td><td class="n">${H.fmt(a.byPerson)}</td><td class="n">${a.differ ? `<b>${H.fmt(a.differ)}</b>` : '<span class="muted">0</span>'}</td></tr>`;
    m.innerHTML = `<div class="crumb">4. Final calls</div><h2 class="pg">Final calls</h2>
      <p class="lede">Every item carries a call: its stock category, A, B or C, or Merge for a duplicate. The platform's call is in force until a person sets another on a kind's page or on the module kit. A and B are what we run as a business; C is taken out by default. What each brand offers by default follows from the call in force and the brand's ethos. The Category team then makes each switch through the impact check.</p>
      <div class="states">
        <div class="ours"><h4>What we run as a business</h4><div class="big">${H.fmt(tot.A + tot.B)}</div><p>${catChip('A')} ${H.fmt(tot.A)} and ${catChip('B')} ${H.fmt(tot.B)} of ${H.fmt(tot.items)} items</p></div>
        <div><h4>Taken out by default</h4><div class="big">${H.fmt(tot.C)}</div><p>${catChip('C')} closed to new designs while homes in flight use them; ${H.fmt(tot.merge)} more merge into another</p></div>
        <div><h4>Set by a person</h4><div class="big">${H.fmt(tot.person)}</div><p>${H.fmt(tot.differ)} of them differ from the platform</p></div>
      </div>
      <div class="tw"><table><thead><tr><th>Kind or room</th><th class="n">Items</th><th class="n">${catChip('A')}</th><th class="n">${catChip('B')}</th><th class="n">${catChip('C')}</th><th class="n">Merge</th><th class="n" title="offered by HomeLane by default">HL default</th><th class="n" title="offered by DesignCafe by default">DC default</th><th class="n">Set by a person</th><th class="n">Differ</th></tr></thead><tbody>
        <tr class="grp"><td colspan="10"><b>2. Materials</b></td></tr>${f.areas.filter((a) => a.kind === 'materials').map(row).join('')}
        <tr class="grp"><td colspan="10"><b>3. The module kit</b> <span class="small muted">today's modules: a configuration A or B by the pieces it carries, the same as a configuration or buildable merges, out C</span></td></tr>${f.areas.filter((a) => a.kind === 'kit').map(row).join('')}
      </tbody></table></div>
      <h3 class="sec">Where a person's call differs from the platform's</h3>
      ${f.differ.length ? `<div class="tw"><table><thead><tr><th>Item</th><th>Kind or room</th><th>The platform</th><th>A person</th><th>When</th></tr></thead><tbody>${f.differ.map((d) => `<tr><td>${BR(d.brand)} <b>${ESC(d.name)}</b></td><td class="small">${ESC(d.title)}</td><td class="small">${ESC(VWORD[d.platform] ?? d.platform)}</td><td><b>${ESC(VWORD[d.recorded] ?? d.recorded)}</b></td><td class="small">${ESC(String(d.at ?? '').slice(0, 10))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="sub">None yet: every call a person has set agrees with the platform.</p>'}`;
    m.onclick = (e) => { const g = e.target.closest('[data-go3]'); if (g) { e.preventDefault(); Object.assign(F, { show: 'all', brand: 'all', q: '', more: {} }); H.go(g.dataset.go3, true); } };
  }

  // ---------- 4. One drawer for every item
  async function drawer(area, r) {
    const a = O.areas[area], isMod = r.kind === 'module', items = AR[area]?.items ?? [];
    const dl = (rows) => `<dl class="facts">${rows.filter(([, v]) => v != null && v !== '').map(([k, v]) => `<dt>${ESC(k)}</dt><dd>${v}</dd>`).join('')}</dl>`;
    const pp = r.perPiece;
    // a module: drawn in 2D, a 3D view on a click; a merge as the module beside what it merges into; a preset with the
    // modules that fold into it
    let visual = '';
    if (isMod) {
      const folded = items.filter((x) => (x.intoIds ?? []).some((t) => t.id === r.id));
      await drawings([r.id, ...(r.intoIds ?? []).map((t) => t.id), ...folded.slice(0, 12).map((x) => x.id)]);
      visual = `<h4>How it is built</h4><div class="vis2d">${views(r.id)}</div>
        <p><button type="button" class="btn ghost" id="dw3d">Show in 3D</button> <span class="small muted">drag to turn, wheel to zoom</span></p><div class="v3d" id="v3d"></div>
        ${r.call === 'Merge' && r.intoIds?.length ? `<h4>The merge</h4><div class="merge">${card(r.id, r.name, (r.reason.match(/with (an? [^:]+? front)/) ?? [])[1] ?? 'this module')}<span class="arrow" aria-hidden="true">→</span>${r.intoIds.map((t) => card(t.id, t.code, t.set === area ? 'kept: its configuration' : `kept in ${O.areas[t.set]?.title ?? t.set}`)).join('')}</div>
          <p><button type="button" class="btn ghost" id="dwcmp">Compare in 3D</button></p><div class="v3dpair" id="v3dpair"></div>` : ''}
        ${folded.length ? `<h4>What folds into it (${H.fmt(folded.length)})</h4><div class="merge wrap">${folded.slice(0, 12).map((x) => card(x.id, x.name, x.ruleKey === 'front' ? 'its front a choice' : 'a configuration')).join('')}${folded.length > 12 ? `<span class="muted small">and ${H.fmt(folded.length - 12)} more</span>` : ''}</div>` : ''}`;
    } else if (r.phys?.length) {
      // a laminate or prelam colour: every maker's code and every Nucleus listing that becomes this one
      const listings = r.phys.reduce((n, p) => n + p.listings.length, 0);
      const swatch = (p) => (p.pic ? `<img class="swl" src="/pictures/${ESC(p.pic)}" alt="">` : p.hex ? `<span class="swl" style="background:${ESC(p.hex)}"></span>` : '<span class="swl none"></span>');
      visual = `<h4>${listings > 1 || r.phys.length > 1 ? `What becomes one: ${H.fmt(listings)} Nucleus listings${r.phys.length > 1 ? ` under ${r.phys.length} makers' codes` : ''}` : 'Its listing'}</h4>
        <div class="lmerge"><div class="lsrc">${r.phys.map((p) => `<div class="lphys">${swatch(p)}<div><b>${ESC(p.code)}</b>${p.make ? ` <span class="muted small">${ESC(p.make)}</span>` : ''}<div class="lrows">${p.listings.map((l) => `<span class="lrow">${BR(l.brand)} ${ESC(l.name)}${l.series ? ` · ${ESC(l.series)}` : ''}${l.finish ? ` <span class="muted">${ESC(l.finish)}</span>` : ''}</span>`).join('')}</div></div></div>`).join('')}</div>
          ${listings > 1 || r.phys.length > 1 ? `<span class="arrow" aria-hidden="true">→</span><div class="ldst">${swatch(r.phys[0].pic || r.phys[0].hex ? r.phys[0] : { pic: r.picture, hex: r.hex })}<b>${ESC(r.name)}</b><span class="muted small">one ${area === 'prelam' ? 'prelam colour' : 'laminate'}</span></div>` : ''}</div>
        ${r.boards?.length ? `<h4>The boards it comes on (${H.fmt(r.boards.length)})</h4><div class="tw"><table><thead><tr><th>Board</th><th>Core</th><th class="n">Thickness</th><th class="n">HomeLane homes</th><th class="n">DesignCafe homes</th><th class="n">Sq ft</th><th class="n">Cost</th><th class="n" title="Its quantity cut into faces customers see">Outside</th></tr></thead><tbody>${r.boards.map((b) => `<tr><td>${ESC(b.name)}${b.default ? ' <span class="lc lc-in">default board</span>' : ''}${b.sides > 1 ? ' <span class="muted small">(two colours: shared)</span>' : ''}</td><td class="small">${ESC(b.core ?? b.type ?? '')}</td><td class="n">${b.thickness ?? ''} mm</td><td class="n">${b.homes ? H.fmt(b.homes.HL) : ''}</td><td class="n">${b.homes ? H.fmt(b.homes.DC) : ''}</td><td class="n">${b.q != null ? qty(b.q) : ''}</td><td class="n">${b.cost ? money(b.cost) : ''}</td><td class="n">${b.faces && b.faces.outside + b.faces.inside ? `${Math.round((100 * b.faces.outside) / (b.faces.outside + b.faces.inside))}%` : ''}</td></tr>`).join('')}</tbody></table></div>` : area === 'prelam' ? '<p class="sub">No live prelam board in this colour: it is only listed as a colour.</p>' : ''}`;
    }
    const lineFacts = !r.line ? '' : isMod ? (r.line.costShare != null ? `${pc1(r.line.costShare)} of its set's cabinet cost on R2P quotes (${money(r.line.cost)}), sitting after the cabinets that carry ${pc1(r.line.at)}; ${H.fmt(r.line.homes)} homes, ${pc1(r.line.homeShare)} of the set's${r.line.alt ? `. Its alternate: <b>${ESC(r.line.alt.code)}</b> (${ESC(r.line.alt.how)}, ${H.fmt(r.line.alt.homes)} homes)` : ''}` : 'a filler, end panel or shelf: follows its cabinets')
      : ['HL', 'DC'].filter((b) => r.line[b]).map((b) => { const x = r.line[b]; return `${b === 'HL' ? 'HomeLane' : 'DesignCafe'}: ${ESC(LS[x.s]?.[1] ?? x.s)}${x.costShare != null ? `, ${pc1(x.costShare)} of its category's cost (${money(x.cost)}), after items carrying ${pc1(x.at)}` : ''}; ${H.fmt(x.homes)} homes`; }).join('<br>') + (r.line.alt ? `<br>A kept one like it: <b>${ESC(r.line.alt.name)}</b> (${H.fmt(r.line.alt.homes)} homes${r.line.alt.close ? '' : ', not a close match'})` : '');
    const body = `<div class="bnote"><b>Recommended:</b> ${chip(r.call)} ${ruleChip(area, r.rule)} ${ESC(r.reason)}${r.into ? `<br>Into: <b>${ESC(r.into)}</b>` : ''}${r.flags.length ? `<br><span class="small">${r.flags.map(ESC).join('; ')}</span>` : ''}${r.before ? `<br><span class="small">Before the cost line: ${ESC(r.before.call)} ${ruleChip(area, r.before.rule)} ${ESC(r.before.reason)}</span>` : ''}</div>
      ${lineFacts ? `<h4>The cost line</h4><p class="small">${lineFacts}</p>` : ''}
      <h4>The call</h4>${esBtns(area, r.key, platOf(r))}
      ${visual}
      <h4>Use, 12 months to R2P</h4>${dl(isMod ? [['Homes', H.fmt(Object.values(r.homes)[0] ?? 0)], ['Pieces', H.fmt(r.pieces)], ['In Nucleus since', ESC(r.created ?? '')]] : [['HomeLane homes', `${H.fmt(r.homes.HL)}${r.share?.HL ? ` (${(100 * r.share.HL).toFixed(1)}% of HomeLane homes)` : ''}`], ['DesignCafe homes', `${H.fmt(r.homes.DC)}${r.share?.DC ? ` (${(100 * r.share.DC).toFixed(1)}%)` : ''}`]])}
      <h4>Price and margin</h4>${isMod ? (pp ? dl([['Quoted list, a piece', H.rs(pp.list)], ['Paid after discount, a piece', H.rs(pp.net)], ['Materials at buying price, a piece', H.rs(pp.cost)], ['Material margin after discount', r.margin != null ? `${Math.round(r.margin * 100)}%` : '']]) : '<p class="sub">Not on R2P quotes in the 12 months.</p>') : dl([['Nucleus base rate', r.base != null ? H.rs(r.base) : 'not in the pricing dump']])}
      <h4>Where it sits</h4>${dl(isMod ? [['Area', ESC(a.title)], ['Group', ESC(r.group)], ['Box', ESC(r.box ?? 'not a box (a panel, filler or part)')]] : [['Area', ESC(a.title)], ['Group', ESC(r.sub)], ["Category team's call", ESC(r.team ?? 'not in its list')]])}
      ${!isMod && r.picture && !r.phys?.length ? `<img class="dwpic" src="/pictures/${ESC(r.picture)}" alt="">${r.picSay ? `<p class="small muted">Picture: ${ESC(r.picSay)}</p>` : ''}` : ''}
      <p><button type="button" class="btn" id="dwfull">Open the full record</button> <span class="small muted">${isMod ? 'its layers, every line of Nucleus\'s bill, widths, cities, sizes and shades' : 'its makes, codes, rows in Nucleus, prices and sources'}</span></p>`;
    H.openDrawer(`${a.title} · the system's recommendation`, r.name, body);
    const dw = $('#dwBody');
    dw.onclick = (e) => { if (onRule(e)) return; onEs(e); };
    if (isMod) { fillThumbs(dw, 120); }
    const b3 = $('#dw3d'); if (b3) b3.onclick = () => { b3.remove(); window.Module3D?.show($('#v3d'), r.id, { height: 280 }); };
    const bc = $('#dwcmp'); if (bc) bc.onclick = () => { bc.remove(); const box = $('#v3dpair'); box.innerHTML = [r.id, r.intoIds[0].id].map((id, i) => `<figure><div class="v3d" id="v3dp${i}"></div><figcaption class="small">${ESC(i ? r.intoIds[0].code : r.name)}</figcaption></figure>`).join(''); window.Module3D?.show($('#v3dp0'), r.id, { height: 220 }); window.Module3D?.show($('#v3dp1'), r.intoIds[0].id, { height: 220 }); };
    // a prelam colour's full record is its first listing (a shade), else its default board
    $('#dwfull').onclick = () => (isMod ? window.Modules?.openModule(r.id, area, H) : area === 'prelam' ? (r.listings?.length ? window.Baseline?.openItem('shades', r.listings[0], H) : r.boards?.length ? window.Baseline?.openItem('boards', r.boards[0].key, H) : null) : window.Baseline?.openItem(catOf(area), r.key, H));
  }

  window.Atom = {
    chip,
    /** an item's record in the drawer, from another page (the catalogue) */
    async openItem(area, key, helpers) { if (!H) H = helpers; if (!O) await loadO(true); const x = await loadArea(area); const r = x.items.find((y) => y.key === key); if (r) drawer(area, r); },
    owns: (id) => id === 'overview' || id === 'abc' || id === 'equiv' || id === 'why' || id === 'rules' || id === 'calls' || id === 'carcass' || /^dec-/.test(id),
    nav: () => ({
      rec: [['overview', 'The story in numbers'], ['abc', 'Stock and offer'], ['equiv', 'Same look, another maker'], ['why', 'Why these decisions']],
      mods: [['dec-kitchen', 'Module calls: kitchen'], ['dec-wardrobes', 'Module calls: wardrobes'], ['dec-other', 'Module calls: the rest']],
      ins: [['dec-boards', 'Boards'], ['dec-prelam', 'Prelam'], ['carcass', 'Carcass colours'], ['dec-shades', 'Laminates and finishes'], ['dec-edgebands', 'Edge bands'], ['dec-handles', 'Handles'], ['dec-hardware', 'Hardware'], ['dec-accessories', 'Accessories'], ['dec-glass', 'Glass and legs']],
    }),
    render(id, m, helpers) {
      H = helpers; m.innerHTML = '<p class="sub">Loading…</p>';
      const area = id.slice(4), run = id === 'overview' ? overview(m) : id === 'abc' ? abc(m) : id === 'equiv' ? equivPage(m) : id === 'why' ? why(m) : id === 'carcass' ? carcassPage(m) : id === 'rules' ? rules(m) : id === 'calls' ? finalCalls(m) : INS.includes(area) ? materials(area, m) : decide(area, m);
      run.then((kept) => { if (!kept) window.scrollTo(0, 0); }).catch((e) => { m.innerHTML = `<p class="sub">${ESC(e.message)}</p>`; });
    },
    reset() { Object.assign(F, { call: 'all', show: 'all', brand: 'all', q: '', rep: false, rule: null, more: {} }); },
  };
})();
