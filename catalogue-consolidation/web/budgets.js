// Project Atom: room budgets (PD, 6 Dec 2026: "The factors are: budget, scope of work: only living room, only kitchen, or
// complete home ... a city mix ... the dimensions of the house ... I wanted to do that complete mix and match").
// Two pages, from last year's R2P homes (scripts/budget-split.mjs, /api/budgets; src/allocation.mjs, /api/budgets/allocate):
//   Homes like this one      pick a city, BHK, scope, size and budget (any left out): what homes like it spent, room by
//                            room, their kitchen runs and wardrobe per bedroom, and which homes each answer came from
//   Scope, BHK and city      the scope mix inside each order band; each scope's budget and split; full homes by BHK and by
//                            budget; each city's sizes and budgets
(() => {
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
  const money = (v) => (v == null ? '' : v >= 1e7 ? `₹${(v / 1e7).toFixed(2)}Cr` : v >= 1e5 ? `₹${(v / 1e5).toFixed(1)}L` : `₹${num(v)}`);
  const pc = (x) => (x == null || !Number.isFinite(x) ? '' : x >= 0.995 ? '100%' : x > 0 && x < 0.01 ? '<1%' : `${Math.round(x * 100)}%`);
  const m1 = (x) => (x == null ? '' : `${x.toFixed(1)} m`);
  const PAGES = [['bud-ask', 'Homes like this one'], ['bud-mix', 'Scope, BHK and city']];
  const S = { city: 'Bengaluru', bhk: '2 BHK', scope: 'full', sqft: '', budget: '', brand: 'both' };
  let B = null;
  const data = () => (B ??= fetch('/api/budgets').then(async (r) => { const d = await r.json(); if (!r.ok) { B = null; throw new Error(d.error); } return d; }));
  const tabs = (cur) => `<div class="seg ytabs" role="tablist">${PAGES.map(([id, l]) => `<button type="button" role="tab" data-go="${id}" aria-pressed="${id === cur}">${ESC(l)}</button>`).join('')}</div>`;
  const head = (cur, title, lede) => `<div class="crumb">Room budgets</div><h2 class="pg">${ESC(title)}</h2>${tabs(cur)}<p class="lede">${lede}</p>`;
  const wire = (m, H) => m.querySelectorAll('[data-go]').forEach((el) => { el.onclick = (e) => { e.preventDefault(); H.go(el.dataset.go); }; });
  const from = (b) => (b ? `<span class="small muted">From ${num(b.homes)} homes: ${ESC(b.group)}${b.dropped?.length ? `. Too few homes with the ${b.dropped.map((d) => ({ city: 'city', size: 'size', bhk: 'BHK', band: 'budget' }[d] ?? d)).join(' and ')} as well, so read without ${b.dropped.length > 1 ? 'them' : 'it'}` : ''}.</span>` : '');

  // ---------- Homes like this one
  async function ask(m, H) {
    const q = new URLSearchParams(Object.entries({ city: S.city, bhk: S.bhk, scope: S.scope, sqft: S.sqft, budget: S.budget ? Math.round(Number(S.budget) * 1e5) : '' }).filter(([, v]) => v !== ''));
    const r = await fetch(`/api/budgets/allocate?${q}`), a = await r.json(); if (!r.ok) throw new Error(a.error);
    const cities = a.cities.filter((c) => c.homes >= a.min);
    const opt = (v, l, cur) => `<option value="${ESC(v)}"${v === cur ? ' selected' : ''}>${ESC(l)}</option>`;
    const form = `<div class="bgf">
      <label class="tpf">City<select data-f="city">${cities.map((c) => opt(c.city, `${c.city} (${num(c.homes)} homes)`, S.city)).join('')}${opt('', 'Another city', S.city)}</select></label>
      <label class="tpf">BHK<select data-f="bhk">${a.bhks.map((b) => opt(b, b, S.bhk)).join('')}</select></label>
      <label class="tpf">Scope of work<select data-f="scope">${a.scopes.map(([id, l]) => opt(id, l, S.scope)).join('')}</select></label>
      <label class="tpf">Floor plan size, sq ft<input type="number" min="300" max="6000" step="50" data-f="sqft" value="${ESC(S.sqft)}" placeholder="not known"></label>
      <label class="tpf">Budget, ₹ lakh<input type="number" min="0.5" max="100" step="0.5" data-f="budget" value="${ESC(S.budget)}" placeholder="not known"></label>
    </div>`;
    let body = '';
    if (a.error) body = `<p class="err">${ESC(a.error)}</p>`;
    else {
      const R = a.split.rooms, u = a.budget.usual;
      const room = (k, label, extra = '') => (R[k].share > 0.005 ? `<tr><th scope="row">${label}</th><td class="n">${pc(R[k].share)}</td><td class="n"><b>${money(R[k].rs)}</b></td><td>${extra}</td></tr>` : '');
      body = `<div class="dcards">
          <div class="dcard a"><h4>Budget</h4><div class="big">${money(a.budget.rs)}</div><p>${a.budget.given ? (u ? `As given. Homes like this one ordered ${money(u.median)}, the middle half ${money(u.range[0])} to ${money(u.range[1])}.` : 'As given.') : `What homes like this one ordered; the middle half ${money(a.budget.range[0])} to ${money(a.budget.range[1])}.`}</p><p>${from(a.budget.given ? u?.basis : a.budget.basis)}</p></div>
          <div class="dcard"><h4>Home size</h4><div class="big">${a.size ? `${num(a.size.sqft)}` : 'n/a'}<span style="font-size:16px;font-weight:700"> sq ft</span></div><p>${a.size?.given ? 'As given.' : a.size ? `The median for ${ESC(a.input.city ?? 'every city')}, ${ESC(a.input.bhk ?? 'every BHK')}; the middle half ${num(a.size.range[0])} to ${num(a.size.range[1])} sq ft.` : ''}</p>${a.size?.given ? '' : `<p>${from(a.size?.basis)}</p>`}</div>
          ${a.kitchen ? `<div class="dcard"><h4>Kitchen</h4><div class="big">${m1(a.kitchen.baseRunM.median)}</div><p>of base units (middle half ${m1(a.kitchen.baseRunM.p25)} to ${m1(a.kitchen.baseRunM.p75)}), ${m1(a.kitchen.wallRunM.median)} of wall units, ${a.kitchen.talls ? `${num(a.kitchen.talls)} tall unit${a.kitchen.talls > 1 ? 's' : ''}` : 'no tall unit'}; ${money(a.kitchen.rsPerBaseM.median)} per metre of base run.</p><p>${from(a.kitchen.basis)}</p></div>` : ''}
          ${a.wardrobe ? `<div class="dcard"><h4>Wardrobe per bedroom</h4><div class="big">${m1(a.wardrobe.perBedroomM.median)}</div><p>wide (middle half ${m1(a.wardrobe.perBedroomM.p25)} to ${m1(a.wardrobe.perBedroomM.p75)}), lofts apart.</p><p>${from(a.wardrobe.basis)}</p></div>` : ''}
        </div>
        <h3 class="sec">The budget, room by room</h3>
        <div class="tw"><table class="r2pt bgt"><thead><tr><th>Room</th><th class="n">Share</th><th class="n">Amount</th><th></th></tr></thead><tbody>
          ${room('kitchen', 'Kitchen')}${room('bedrooms', 'Bedrooms', a.split.beds ? `${num(a.split.beds)} bedroom${a.split.beds > 1 ? 's' : ''}, ${money(a.split.perBedroomRs)} each` : '')}${room('living', 'Living room', 'with dining, foyer and pooja as designers file them')}${room('other', 'Other rooms', 'bathroom vanities and the like')}
          <tr class="tot"><th scope="row">Budget</th><td class="n">100%</td><td class="n"><b>${money(a.budget.rs)}</b></td><td></td></tr>
        </tbody></table></div>
        <p>${from(a.split.basis)}</p>`;
    }
    m.innerHTML = `${head('bud-ask', 'Homes like this one', 'Pick what you know about a home; leave the size or the budget empty and they are read from homes like it. Every answer comes from the closest group of last year\'s R2P homes with at least ' + a.min + ' homes in it, and says which group and how many.')}
      ${form}${body}
      <p class="small muted srcline">From last year's R2P homes, HomeLane and DesignCafe. Budget is the order value after discount, modular woodwork and accessories, no HDS services; each home's quote is split by the room its modules were filed under and put on its order value, so the discount is taken to fall evenly across rooms. A full home did the kitchen, the living room and every bedroom its BHK has, bedrooms counted by room name. Floor plan size as recorded on the quote (carpet or built-up not said). A kitchen run adds up the widths of its base or wall box units; a corner unit adds its own width. The same answers for SpaceCraft: <a href="/api/budgets/model.json">the model</a> (counts and medians only, no home or customer) and src/allocation.mjs.</p>`;
    wire(m, H);
    m.querySelectorAll('[data-f]').forEach((el) => { el.onchange = () => { S[el.dataset.f] = el.value; ask(m, H).catch((e) => { m.innerHTML = `<p class="err">${ESC(e.message)}</p>`; }); }; });
  }

  // ---------- Scope, BHK and city
  async function mix(m, H) {
    const D = await data(), G = D.groups[S.brand], SC = D.scopes;
    const short = { full: 'Full home', klb: 'K, L, some bed', kb: 'K and bed', kl: 'K and L', lb: 'L and bed', k: 'Kitchen only', b: 'Bedrooms only', l: 'Living only', o: 'Other' };
    const scopeCols = SC.filter((s) => s.id !== 'o');
    const bandRows = G.bandScope.map((b) => `<tr><th scope="row">${ESC(b.band)}</th><td class="n">${num(b.homes)}</td>${scopeCols.map((s) => { const x = b.homes ? b.scopes[s.id] / b.homes : 0; return `<td class="n${x >= 0.25 ? ' bgh' : ''}">${pc(x)}</td>`; }).join('')}</tr>`).join('');
    const split = (x) => `<td class="n">${pc(x.share.kitchen?.mean)}</td><td class="n">${pc(x.share.bedrooms?.mean)}</td><td class="n">${pc(x.share.living?.mean)}</td>`;
    const scopeRows = G.scopes.filter((s) => s.homes && s.id !== 'o').map((s) => `<tr><th scope="row">${ESC(s.label)}</th><td class="n">${num(s.homes)}</td><td class="n"><b>${money(s.order?.median)}</b></td><td class="n">${money(s.order?.p25)} to ${money(s.order?.p75)}</td>${split(s)}<td class="n">${num(s.sqft?.median)}</td></tr>`).join('');
    const fullRows = G.full.map((f) => { const x = f.fullHome; return `<tr><th scope="row">${ESC(f.bhk)}</th><td class="n">${num(f.homes)}</td><td class="n">${num(x.homes)} (${pc(x.homes / f.homes)})</td><td class="n"><b>${money(x.order?.median)}</b></td><td class="n">${money(x.order?.p25)} to ${money(x.order?.p75)}</td>${split(x)}<td class="n">${money(x.rupees.perBedroom?.median)}</td><td class="n">${num(x.sqft?.median)}</td><td class="n">${m1(x.kitchenSize.baseRunM?.median)}</td><td class="n">${m1(x.kitchenSize.wallRunM?.median)}</td><td class="n">${m1(x.wardrobePerBedM?.median)}</td></tr>`; }).join('');
    const byBudget = G.full.map((f) => `<details class="bgd"><summary>${ESC(f.bhk)}, full homes by budget</summary><div class="tw"><table class="r2pt bgt"><thead><tr><th>Budget</th><th class="n">Homes</th><th class="n">Kitchen</th><th class="n">Bedrooms</th><th class="n">Living</th><th class="n">Per bedroom</th><th class="n">Kitchen base run</th><th class="n">Size, sq ft</th></tr></thead><tbody>${f.byBudget.map((b) => `<tr${b.homes < 30 ? ' class="tail"' : ''}><th scope="row">${ESC(b.band)}</th><td class="n">${num(b.homes)}</td>${split(b)}<td class="n">${money(b.rupees.perBedroom?.median)}</td><td class="n">${m1(b.kitchenSize.baseRunM?.median)}</td><td class="n">${num(b.sqft?.median)}</td></tr>`).join('')}</tbody></table></div></details>`).join('');
    const cityCell = (c, bk) => { const x = c.byBhk.find((b) => b.bhk === bk), f = x?.full; return `<td class="n">${num(x?.sqft?.median)}</td><td class="n"><b>${f?.homes >= 30 ? money(f.order?.median) : ''}</b></td><td class="n">${f?.homes >= 30 ? pc(f.share.kitchen?.mean) : ''}</td><td class="n">${f?.homes >= 30 ? m1(f.kitchenSize.baseRunM?.median) : ''}</td>`; };
    const cityRows = G.cities.map((c) => `<tr${c.city === 'Other cities' ? ' class="tail"' : ''}><th scope="row">${ESC(c.city)}</th><td class="n">${num(c.homes)}</td><td class="n">${money(c.order?.median)}</td><td class="n">${pc(c.scopeMix.full / c.homes)}</td><td class="n">${pc(c.scopeMix.k / c.homes)}</td>${cityCell(c, '2 BHK')}${cityCell(c, '3 BHK')}</tr>`).join('');
    const brand = `<div class="seg" data-seg="brand">${[['both', 'Both brands'], ['HL', 'HomeLane'], ['DC', 'DesignCafe']].map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${k === S.brand}">${l}</button>`).join('')}</div>`;
    m.innerHTML = `${head('bud-mix', 'Scope, BHK and city', `Last year's ${num(G.all.homes)} R2P homes with an order value, read by the rooms they did, their BHK and their city. Try any mix on <a href="#bud-ask" data-go="bud-ask">Homes like this one</a>.`)}
      ${brand}
      <h3 class="sec">What each budget band holds</h3>
      <p class="small muted">The share of each band's homes by scope of work. Under ₹4L most homes did a kitchen or bedrooms alone, so a band is read within its scope.</p>
      <div class="tw"><table class="r2pt bgt"><thead><tr><th>Budget</th><th class="n">Homes</th>${scopeCols.map((s) => `<th class="n" title="${ESC(s.label)}">${ESC(short[s.id])}</th>`).join('')}</tr></thead><tbody>${bandRows}</tbody></table></div>
      <h3 class="sec">Each scope of work</h3>
      <div class="tw"><table class="r2pt bgt"><thead><tr><th>Scope</th><th class="n">Homes</th><th class="n">Median budget</th><th class="n">Middle half</th><th class="n">Kitchen</th><th class="n">Bedrooms</th><th class="n">Living</th><th class="n">Size, sq ft</th></tr></thead><tbody>${scopeRows}</tbody></table></div>
      <h3 class="sec">Full homes by BHK</h3>
      <p class="small muted">A full home did the kitchen, the living room and every bedroom its BHK has. Once the BHK is fixed, the split hardly moves with budget: a larger budget goes into every room alike.</p>
      <div class="tw"><table class="r2pt bgt"><thead><tr><th>BHK</th><th class="n">Homes</th><th class="n">Full homes</th><th class="n">Median budget</th><th class="n">Middle half</th><th class="n">Kitchen</th><th class="n">Bedrooms</th><th class="n">Living</th><th class="n">Per bedroom</th><th class="n">Size, sq ft</th><th class="n">Base run</th><th class="n">Wall run</th><th class="n">Wardrobe per bedroom</th></tr></thead><tbody>${fullRows}</tbody></table></div>
      ${byBudget}
      <h3 class="sec">By city</h3>
      <p class="small muted">Size is the median floor plan size of every home of that BHK in the city; the budget, kitchen share and base run are for its full homes, shown with at least 30 of them. Cities with fewer than 250 homes are read together.</p>
      <div class="tw"><table class="r2pt bgt"><thead><tr><th rowspan="2">City</th><th class="n" rowspan="2">Homes</th><th class="n" rowspan="2">Median order</th><th class="n" rowspan="2">Full homes</th><th class="n" rowspan="2">Kitchen only</th><th colspan="4" class="bgc">2 BHK</th><th colspan="4" class="bgc">3 BHK</th></tr><tr>${['2', '3'].map(() => '<th class="n">Size, sq ft</th><th class="n">Full home</th><th class="n">Kitchen</th><th class="n">Base run</th>').join('')}</tr></thead><tbody>${cityRows}</tbody></table></div>
      <p class="small muted srcline">${ESC(D.rule)}. ${D.notes.map(ESC).join(' ')}</p>`;
    wire(m, H);
    m.querySelectorAll('[data-seg="brand"] button').forEach((b) => { b.onclick = () => { S.brand = b.dataset.k; mix(m, H); }; });
  }

  async function render(id, m, H) {
    m.innerHTML = '<p class="muted">Loading…</p>';
    try { await (id === 'bud-ask' ? ask(m, H) : mix(m, H)); } catch (e) { m.innerHTML = `<p class="err">${ESC(e.message)}</p>`; }
  }
  window.Budgets = { owns: (id) => PAGES.some(([p]) => p === id), nav: () => PAGES, render };
})();
