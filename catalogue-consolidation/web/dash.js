// Project Atom: the dashboard (PD, 29 Nov 2026: "an overarching dashboard ... cards which state that, based on what we are
// classifying as catalogue A, B, and C, what percent of last year's projects we would be able to cater completely with
// catalogue A, completely with catalogue A plus B, and completely with catalogue A plus B plus C ... It just will give us a
// sense of what's at stake here").
// Reads /api/coverage at the lines being tried on Utilisation, else the saved ones, else the platform's. Keeps nothing.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
  const pc = (x) => (x == null || !Number.isFinite(x) ? '' : x >= 0.995 ? '100%' : x >= 0.1 ? `${Math.round(x * 100)}%` : x > 0 ? `${(x * 100).toFixed(1)}%` : '0%');
  const day = (s) => (s ? new Date(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const NAME = { boards: 'Boards', prelam: 'Prelam boards', laminates: 'Laminates and finishes', structures: 'Structures', inners: 'Inner sets', facades: 'Facades', combinations: 'Modules', panels: 'Panels and parts' };

  async function render(id, m, { go }) {
    const lq = window.Use?.lq?.() ?? '';
    const r = await fetch(`/api/coverage${lq ? `?${lq}` : ''}`), D = await r.json();
    if (!r.ok) throw new Error(D.error);
    const n = D.projects, of = (x) => `${num(x)} of ${num(n)} projects`;
    const lines = D.trying ? 'the lines being tried on Utilisation, not saved' : D.saved ? `the lines saved by ${ESC(D.saved.by)} on ${ESC(day(D.saved.at))}` : "the platform's lines (nobody has saved lines yet)";
    const nearRow = (k, label) => `<tr><th scope="row">${label}</th>${D.near[k].map((x) => `<td class="n"><b>${pc(x.share)}</b><div class="small muted">${num(x.projects)}</div></td>`).join('')}</tr>`;
    const used = (l) => (l.used ? l.used : 1);
    m.innerHTML = `<div class="crumb">Overview</div><h2 class="pg">The dashboard</h2>
      <p class="lede">What rides on the catalogue: of the year's ${num(n)} R2P projects (HomeLane ${num(D.homes?.HL)}, DesignCafe ${num(D.homes?.DC)}), how many could be made entirely from A, from A and B, and from A, B and C. A project counts only if <b>every</b> element it used is in the catalogue.</p>
      <div class="dcards">
        <div class="dcard a"><h4>Catalogue A alone</h4><div class="big">${pc(D.A.share)}</div><p>${of(D.A.projects)} served in full</p></div>
        <div class="dcard b"><h4>Catalogue A and B</h4><div class="big">${pc(D.AB.share)}</div><p>${of(D.AB.projects)} served in full</p></div>
        <div class="dcard c"><h4>Catalogue A, B and C</h4><div class="big">${pc(D.ABC.share)}</div><p>every project: C holds the rest of what homes used. <b>${pc(D.needC.share)}</b> of projects (${num(D.needC.projects)}) need at least one C element</p></div>
      </div>
      <p class="small muted">At ${lines}. Change them on <a href="#use" data-go="use">Utilisation</a>, and these cards follow.</p>

      <h3 class="sec">How close the rest come</h3>
      <p>The median project used <b>${num(D.elements.median)}</b> elements across these lists: <b>${num(D.elements.outA)}</b> of them outside A, and <b>${num(D.elements.outAB)}</b> in C. A project one or two elements short is a different conversation from one twenty short.</p>
      <div class="tw"><table class="r2pt dnear"><thead><tr><th>Elements a project used outside the catalogue</th>${D.near.A.map((x) => `<th class="n">${x.k === 0 ? 'None' : `${x.k} or fewer`}</th>`).join('')}</tr></thead><tbody>
        ${nearRow('A', 'Catalogue A alone')}${nearRow('AB', 'Catalogue A and B')}
      </tbody></table></div>
      <p class="small muted">The share of projects, and how many, whose elements outside the catalogue number no more than the column says. "None" is the card above.</p>

      <h3 class="sec">Where the gap is</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th>List</th><th class="n">A</th><th class="n">B</th><th class="n">C</th><th class="n">Projects using it</th><th class="n">All in A</th><th class="n">All in A or B</th><th class="n">The only list keeping them out of A</th><th class="n">The only list keeping them out of A and B</th></tr></thead><tbody>
        ${D.lists.map((l) => `<tr class="click${l.derived ? ' tail' : ''}" data-go="use-${ESC(l.id)}"><td><b>${ESC(NAME[l.id] ?? l.id)}</b>${l.derived ? '<div class="why">a module is its structure, inner set and facade: shown, not counted again</div>' : ''}</td>
          <td class="n">${num(l.n.A)}</td><td class="n">${num(l.n.B)}</td><td class="n">${num(l.n.C)}</td><td class="n">${num(l.used)}</td>
          <td class="n">${pc(l.a / used(l))}</td><td class="n">${pc(l.ab / used(l))}</td><td class="n">${l.derived ? '' : num(l.onlyA)}</td><td class="n">${l.derived ? '' : num(l.onlyAB)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="small muted">A, B and C: the elements of each list in each category. All in A: of the projects that used the list, the share whose elements in it were all in A. The only list keeping them out: the projects that would be served in full if this list's elements were all in the catalogue, with every other list already there.</p>

      <p class="small muted">How it is worked out: every project that reached R2P in the 12 months, on its R2P quote, both brands together; each element it used in the lists that get A, B and C (boards, prelam boards, laminates and finishes, structures, inner sets, facades, panels and parts), at each list's own lines. A project is as good as its weakest element. The lists on hold (other fronts, edge bands, handles, hardware, glass) carry no category yet and are not in the check, so a project served in full here still needs those. Built ${ESC(day(D.made))}.</p>`;
    m.querySelectorAll('[data-go]').forEach((el) => { el.onclick = (e) => { e.preventDefault(); go(el.dataset.go); }; });
  }

  window.Dash = {
    owns: (id) => id === 'dashboard',
    nav: () => [['dashboard', 'The dashboard']],
    render,
  };
})();
