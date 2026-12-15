// Project Atom: Room kits (PD, 1 Dec 2026: "these were our most prominent kitchen constructions. That includes the module, the
// colour finish, material, everything, for, say, this size of this particular region or city ... construct a visual 3D of a
// kitchen, which, when opening, gives you the view of what this catalogue is offering"). Two pages on the room library
// (src/rooms.mjs, /api/sim/rooms): the Kit library (each brand's most common kitchens, bedrooms and living rooms in a scope,
// each with its modules, fronts, board and handle, how well its kit builds last year's rooms, and the real room closest to
// its core in 3D) and Front palettes (each room type's main fronts and two-tone pairs). No customer is named.
(() => {
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (n == null ? '' : Math.round(n).toLocaleString('en-IN'));
  const pc = (x) => (x == null || !Number.isFinite(x) ? '' : x >= 0.995 ? '100%' : x > 0 && x < 0.01 ? '<1%' : `${Math.round(x * 100)}%`);
  const mm = (w) => (w == null ? '' : w >= 1000 ? `${(w / 1000).toFixed(1)} m` : `${num(w)} mm`);
  const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const api = async (u) => { const r = await fetch(u), d = await r.json(); if (!r.ok) throw new Error(d.error ?? r.statusText); return d; };
  const BR = { HL: 'HomeLane', DC: 'DesignCafe' }, RT = [['Kitchen', 'Kitchens'], ['Bedroom', 'Bedrooms'], ['Living', 'Living rooms']];
  const S = { br: store.get('atom.rooms.br', 'HL'), rt: store.get('atom.rooms.rt', 'Kitchen'), scope: 'All', sel: 0 };
  const PAGES = [['rooms', 'Kit library'], ['palettes', 'Front palettes'], ['room-check', 'Room check'], ['room-tail', 'Long tail in kitchens']];
  const how = (html) => `<details class="cut"><summary class="small">How this is worked out</summary><div class="small">${html}</div></details>`;
  const sw = (x, big) => (x ? `<span class="rsw${big ? ' big' : ''}" title="${ESC(x.name)}" style="${x.pic ? `background-image:url('/pictures/${ESC(x.pic)}')` : x.hex ? `background:${ESC(x.hex)}` : ''}">${x.pic || x.hex ? '' : '?'}</span>` : '');
  const fitBar = (f) => { const t = f.rooms || 1, seg = [['exact', 'ok', 'built exactly'], ['near', 'ok2', 'with a stand-in of the same family'], ['short2', 'mid', 'one or two cabinets short'], ['none', 'no', 'three or more short']]; return `<div class="rfit">${seg.map(([k, c, l]) => (f[k] ? `<span class="${c}" style="width:${(100 * f[k]) / t}%" title="${pc(f[k] / t)} ${l}"></span>` : '')).join('')}</div>`; };
  const controls = (scopes) => `<div class="flt"><div class="seg" id="rbr">${Object.entries(BR).map(([k, l]) => `<button type="button" data-b="${k}" aria-pressed="${S.br === k}">${l}</button>`).join('')}</div> <div class="seg" id="rrt">${RT.map(([k, l]) => `<button type="button" data-r="${k}" aria-pressed="${S.rt === k}">${l}</button>`).join('')}</div> <label class="small">Where <select id="rsc">${scopes.map((s) => `<option value="${ESC(s.scope)}"${s.scope === S.scope ? ' selected' : ''}>${ESC(s.scope === 'All' ? 'Every city' : s.scope.replace(/^(Region|City): /, ''))} (${num(s.rooms)})</option>`).join('')}</select></label></div>`;
  const style = `<style>.rsw{display:inline-block;width:22px;height:22px;border-radius:4px;border:1px solid var(--line);background-size:cover;vertical-align:middle;margin-right:3px;font-size:10px;text-align:center;line-height:20px;color:var(--muted)}.rsw.big{width:34px;height:34px}.rfit{display:flex;height:8px;border-radius:4px;overflow:hidden;background:var(--line);margin:6px 0}.rfit span.ok{background:#2f8a4a}.rfit span.ok2{background:#7fbf8f}.rfit span.mid{background:#e0b04a}.rfit span.no{background:#d66a5a}.rgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px;margin:10px 0}.rcard{border:1px solid var(--line);border-radius:10px;padding:10px 12px;background:var(--surface);cursor:pointer}.rcard[aria-pressed=true]{outline:2px solid var(--accent,#284180)}.rcard h4{margin:0 0 4px;font-size:14px}.r3d{min-height:340px;border:1px solid var(--line);border-radius:10px;margin:8px 0}</style>`;

  async function bind(m, H, again) {
    m.querySelector('#rbr').onclick = (e) => { const b = e.target.closest('[data-b]'); if (!b) return; S.br = b.dataset.b; store.set('atom.rooms.br', S.br); S.scope = 'All'; S.sel = 0; again(); };
    m.querySelector('#rrt').onclick = (e) => { const b = e.target.closest('[data-r]'); if (!b) return; S.rt = b.dataset.r; store.set('atom.rooms.rt', S.rt); S.sel = 0; again(); };
    m.querySelector('#rsc').onchange = (e) => { S.scope = e.target.value; S.sel = 0; again(); };
  }

  // ---------- the Kit library
  async function library(m, H) {
    const idx = await api('/api/sim/rooms'), scopes = (idx.scopes[`${S.br}|${S.rt}`] ?? []).sort((a, b) => (a.scope === 'All' ? -1 : b.scope === 'All' ? 1 : b.rooms - a.rooms));
    if (!scopes.some((s) => s.scope === S.scope)) S.scope = 'All';
    const L = await api(`/api/sim/rooms/lib?br=${S.br}&rt=${S.rt}&scope=${encodeURIComponent(S.scope)}`), C = L.constructions, c = C[S.sel] ?? C[0];
    const tot = C.reduce((a, x) => ({ rooms: a.rooms + x.fit.rooms, ok: a.ok + x.fit.exact + x.fit.near, short2: a.short2 + x.fit.short2, pal: a.pal + x.fit.palette, wf: a.wf + x.fit.withFront }), { rooms: 0, ok: 0, short2: 0, pal: 0, wf: 0 });
    m.innerHTML = `${style}<div class="crumb">Room kits</div><h2 class="pg">Kit library</h2>${controls(scopes)}
      <div class="dcards"><div class="dcard c"><h4>${ESC(RT.find(([k]) => k === S.rt)[1])}</h4><div class="big">${num(L.rooms)}</div><p>last year; ${num(L.shown)} in the ${num(C.length)} constructions below</p></div>
        <div class="dcard a"><h4>Built by their kit</h4><div class="big">${pc(tot.ok / (tot.rooms || 1))}</div><p>exactly or with a stand-in of the same family; ${pc(tot.short2 / (tot.rooms || 1))} more are one or two cabinets short</p></div>
        <div class="dcard b"><h4>Front in the kit's palette</h4><div class="big">${pc(tot.pal / (tot.wf || 1))}</div><p>of rooms with a decorative front, its five main fronts or a lookalike</p></div></div>
      <div class="rgrid">${C.map((x, i) => `<div class="rcard" data-i="${i}" aria-pressed="${x === c}"><h4>${ESC(x.type)}</h4><div class="small"><b>${num(x.rooms)}</b> rooms · ${pc(x.rooms / (L.typed || 1))} · median ${mm(x.size)}</div><div style="margin-top:6px">${x.fronts.map((f) => sw(f)).join('')}</div>${fitBar(x.fit)}<div class="small muted">${pc((x.fit.exact + x.fit.near) / x.fit.rooms)} built by the kit</div></div>`).join('')}</div>
      ${c ? detail(c) : '<p class="muted">No constructions in this scope.</p>'}
      ${how(`A room's construction: ${S.rt === 'Kitchen' ? 'its base run (base cabinet widths added up) and its shape from its corner cabinets (none: straight or parallel, which the quote cannot tell apart; one: L; two or more: U); utility rooms apart' : S.rt === 'Bedroom' ? "its wardrobe, hinged or sliding, and the wardrobe's width added up" : "its TV unit's width"}. A kit is the modules in ${pc(idx.rule.kitMin)} of the construction's rooms or more (core: ${pc(idx.rule.coreMin)}) and its ${idx.rule.palette} main fronts (decorative laminates, acrylic, membrane and PU; never carcass or liner). Built by the kit: every cabinet the room used is in the kit, or a cabinet of the same family is. The 3D is the real room closest to the kit's core, its cabinets in their quote order: floor units in one row, wall units above, lofts above those.${S.rt === 'Kitchen' ? " An L or U kitchen stands on 2 or 3 walls: each corner cabinet on the floor turns the run onto the next wall (a blind corner whose blind side is on its right ends its wall, any other corner cabinet starts the next one); wall units and lofts follow their own corner units, or else fill each wall in order up to its floor run. Its example is the closest room whose quote order turns where its shape says. V2 draws each cabinet at its standard height and depth; only the width is the quote's." : ''} Cities with ${num(idx.rule.cityMin)} or more of a brand's homes stand alone; the rest are counted in their region. Last year's R2P quotes, built ${ESC(new Date(idx.made).toLocaleDateString('en-IN'))}.`)}`;
    bind(m, H, () => library(m, H));
    m.querySelectorAll('.rcard').forEach((el) => { el.onclick = () => { S.sel = Number(el.dataset.i); library(m, H); }; });
    const tc = m.querySelector('#rtocheck'); if (tc) tc.onclick = () => { CK.type = c.type; CK.pick = 'closest'; H.go ? H.go('room-check') : (location.hash = 'room-check'); };
    if (c) draw(m, c);
  }
  function detail(c) {
    const share = (x) => (x == null ? '' : pc(x));
    const facts = [['Rooms', num(c.rooms)], ['Median size', mm(c.size)], ['Cabinets a room', num(c.cabinets)], ...(S.rt === 'Kitchen' ? [['With wall units', share(c.wall)], ['With a tall unit', share(c.tall)]] : S.rt === 'Bedroom' ? [['With a loft', share(c.loft)], ['Sliding', share(c.sliding)]] : [['With wall units', share(c.wall)]]), ['Two-tone', share(c.twoTone)]];
    const line = (xs, lab) => (xs.length ? `<tr><th scope="row">${lab}</th><td>${xs.map((x) => `${sw(x)}${ESC(x.name)} <span class="muted small">${pc(x.share)}</span>`).join('<br>')}</td></tr>` : '');
    return `<h3 class="sec">${ESC(c.type)}</h3>
      <div class="flt small">${facts.map(([k, v]) => `<span><b>${v}</b> ${k.toLowerCase()}</span>`).join(' · ')}</div>
      ${c.samples?.length ? `<div class="flt"><button type="button" class="btn" id="rtocheck">Check this kitchen's long tail in SpaceCraft</button> <span class="small muted">${num(c.samples.length)} real kitchens of this construction, laid by SpaceCraft's rules</span></div>` : ''}
      <div class="r3d" id="r3d"></div>
      <div class="tw"><table class="r2pt"><tbody>${line(c.fronts, 'Main fronts')}${c.pairs.length ? `<tr><th scope="row">Two-tone pairs</th><td>${c.pairs.map((p) => `${p.fronts.map((f) => sw(f)).join('')}${p.fronts.map((f) => ESC(f?.name)).join(' with ')} <span class="muted small">${pc(p.share)}</span>`).join('<br>')}</td></tr>` : ''}${line(c.boards, 'Carcass board')}${line(c.carcass, 'Carcass laminate')}${line(c.handles, 'Handle')}</tbody></table></div>
      <h3 class="sec">The kit: ${num(c.modules.length)} modules</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th>Module</th><th class="n">In rooms</th><th class="n">Width</th></tr></thead><tbody>
        ${c.modules.map((x) => `<tr><td${x.has3d ? ` class="click" data-mv="${x.id}"` : ''}><b>${ESC(x.code)}</b>${x.core ? ' <span class="st st-ok">core</span>' : ''}${x.part ? ' <span class="st">part</span>' : ''}<div class="why">${ESC(x.name)}</div></td><td class="n">${pc(x.share)}</td><td class="n">${x.part ? '' : mm(x.width)}</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  async function draw(m, c) {
    const host = m.querySelector('#r3d'); if (!host) return;
    const cab = (x) => ({ structure: x.mod, inner: x.mod, facade: x.mod, width: x.w }), has = c.example.filter((x) => x.has3d), cabs = has.map(cab);
    if (!cabs.length || !window.Canvas3D) { host.innerHTML = '<p class="small muted" style="padding:10px">No 3D for this room yet.</p>'; return; }
    const hex = c.fronts[0]?.hex, tint = hex ? { front: parseInt(hex.slice(1), 16), drawer: parseInt(hex.slice(1), 16) } : undefined;
    // an L or U kitchen on its walls (src/rooms.mjs wallsOf): each wall's cabinets, and which wall runs into each corner
    const n = c.walls?.n ?? 1, floor = (k) => c.example.filter((x) => x.leg === k && x.v !== 'Wall');
    const walls = n > 1 ? Array.from({ length: n }, (_, k) => ({ cabs: has.filter((x) => x.leg === k).map(cab), startsCorner: floor(k)[0]?.corner === 'start', endsCorner: floor(k).at(-1)?.corner === 'end' })) : null;
    const laid = walls ? `, on ${n} walls as its quote orders them, turning at each corner cabinet` : c.walls?.want > 1 ? ', drawn straight: its quote order does not say where it turns' : '';
    try { await window.Canvas3D.system(host, cabs, { height: walls ? 440 : 380, tint, walls, ...(walls ? { el: 0.55, az: -0.45, distance: 2.2 } : {}) }); host.insertAdjacentHTML('beforeend', `<p class="small muted" style="padding:0 10px 8px">A real ${ESC(S.rt.toLowerCase())} from last year closest to this kit's core${laid}: ${num(cabs.length)} cabinets${c.example.length > cabs.length ? ` (${num(c.example.length - cabs.length)} without 3D yet)` : ''}, fronts in ${ESC(c.fronts[0]?.name ?? 'the default colour')}.</p>`); }
    catch (e) { host.innerHTML = `<p class="err">${ESC(e.message)}</p>`; }
  }

  // ---------- Front palettes
  async function palettes(m, H) {
    const idx = await api('/api/sim/rooms'), scopes = (idx.scopes[`${S.br}|${S.rt}`] ?? []).sort((a, b) => (a.scope === 'All' ? -1 : b.scope === 'All' ? 1 : b.rooms - a.rooms));
    if (!scopes.some((s) => s.scope === S.scope)) S.scope = 'All';
    const L = await api(`/api/sim/rooms/lib?br=${S.br}&rt=${S.rt}&scope=${encodeURIComponent(S.scope)}`), P = L.palette;
    let run = 0;
    m.innerHTML = `${style}<div class="crumb">Room kits</div><h2 class="pg">Front palettes</h2>${controls(scopes)}
      <div class="dcards"><div class="dcard c"><h4>Rooms with a decorative front</h4><div class="big">${num(P.withFront)}</div><p>of ${num(L.rooms)}; the rest carry none on the quote (prelam fronts, most likely)</p></div><div class="dcard b"><h4>Two-tone</h4><div class="big">${pc(P.twoTone)}</div><p>a second front on two or more modules</p></div></div>
      <div class="tw"><table class="r2pt"><thead><tr><th></th><th>Front</th><th class="n">Main front in</th><th class="n">Running total</th></tr></thead><tbody>
        ${P.fronts.map((f) => { run += f.share; return `<tr><td>${sw(f, true)}</td><td><b>${ESC(f.name)}</b><div class="why">${ESC(f.sub ?? '')}</div></td><td class="n">${pc(f.share)} <span class="muted small">${num(f.rooms)}</span></td><td class="n">${pc(run)}</td></tr>`; }).join('')}
      </tbody></table></div>
      <h3 class="sec">Two-tone pairs</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th></th><th>Pair</th><th class="n">Rooms</th></tr></thead><tbody>
        ${P.pairs.map((p) => `<tr><td>${p.fronts.map((f) => sw(f, true)).join('')}</td><td>${p.fronts.map((f) => ESC(f?.name)).join(' with ')}</td><td class="n">${pc(p.share)} <span class="muted small">${num(p.rooms)}</span></td></tr>`).join('')}
      </tbody></table></div>
      ${how('Each room\'s main front is the decorative laminate, acrylic, membrane or PU on most of its modules; a second front on two or more modules makes it two-tone. Carcass and liner laminates are left out.')}`;
    bind(m, H, () => palettes(m, H));
  }

  // ---------- Room check (PD, 1 Dec 2026: "Pick some diverse quotes and fit those to the models ... point out what the
  // long-tail items are in that particular room. First, point them out visually ... Tell what we can do as alternates, or
  // whether it is not possible to build a kitchen without those alternates"): 3 real kitchens for each common kitchen
  // construction (closest to its kit, 1 or 2 cabinets short of it, further off), each laid out in SpaceCraft's canvas, its
  // long-tail items marked, and for each what in A stands in for it (src/roomfit.mjs)
  const TIER = { A: 'In A', B: 'B', C: 'C', T: 'Long tail', X: 'Retired', '-': 'Not used' };
  const KIND = { same: 'Same build', close: 'Close', split: 'Two cabinets', filler: 'With a filler', look: 'Lookalike', 'same type': 'Same kind', none: 'No stand-in in A' };
  const PICK = { closest: 'Closest to the kit', short: '1 or 2 cabinets short', far: 'Further off' };
  const LISTN = { fronts: 'Front', laminates: 'Laminate', prelam: 'Prelam', handles: 'Handle', boards: 'Board', edgebands: 'Edge band', hardware: 'Fitting', glass: 'Glass' };
  const CK = { id: store.get('atom.check.id', 'default'), type: null, pick: 'closest', stand: false, view: store.get('atom.check.view', 'sc') };
  const tierTag = (t) => `<span class="st ${t === 'A' ? 'st-ok' : t === 'B' ? 'st-mid' : 'st-no'}">${ESC(TIER[t] ?? t ?? 'n/a')}</span>`;
  const altCell = (a) => (!a ? '' : `<span class="st ${a.kind === 'none' ? 'st-no' : 'st-ok'}">${ESC(KIND[a.kind] ?? a.kind)}</span> ${a.use ? a.use.map((u) => `<b>${ESC(u.code ?? u.name)}</b>${u.w ? ` ${num(u.w)} mm` : ''}`).join(' + ') : ''}<div class="why">${ESC(a.note ?? '')}</div>`);
  const ckStyle = '<style>.st-mid{background:#f6e3b4;color:#6b4b00}.st-no{background:#f6d2cc;color:#7a2416}.ckpick{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.ckleg{display:flex;flex-wrap:wrap;gap:14px;margin:6px 10px}.ckleg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-1px}tr.tail td{background:color-mix(in srgb,#d66a5a 7%,transparent)}</style>';
  async function scenOpts() { try { const d = await api('/api/sim/scenarios'); return [{ id: 'default', name: "The platform's rules" }, ...d.scenarios]; } catch { return [{ id: 'default', name: "The platform's rules" }]; } }
  async function check(m, H) {
    const scens = await scenOpts(); if (!scens.some((x) => x.id === CK.id)) CK.id = 'default';
    const L = await api(`/api/sim/rooms/lib?br=${S.br}&rt=Kitchen&scope=All`), cons = L.constructions.filter((c) => c.samples?.length);
    if (!cons.some((c) => c.type === CK.type)) CK.type = cons[0]?.type ?? null;
    const con = cons.find((c) => c.type === CK.type); if (!con?.samples.some((x) => x.pick === CK.pick)) CK.pick = con?.samples[0]?.pick ?? 'closest';
    const d = await api(`/api/sim/rooms/check?br=${S.br}&id=${encodeURIComponent(CK.id)}&type=${encodeURIComponent(CK.type ?? '')}&pick=${CK.pick}`), V = d.verdict;
    const tailCab = d.cabinets.filter((c) => c.t !== 'A'), tailMat = d.materials.filter((x) => x.t !== 'A'), none = [...tailCab, ...tailMat].filter((x) => x.alt?.kind === 'none');
    const say = V.asIs ? 'Built from A as it is.' : !V.blockers ? `Built from A with ${num(V.standIn)} stand-in${V.standIn === 1 ? '' : 's'}.` : `Not built from A without ${none.map((x) => ESC(x.code ?? x.name)).join(', ')}.`;
    m.innerHTML = `${style}${ckStyle}<div class="crumb">Room kits</div><h2 class="pg">Room check</h2>
      <div class="flt"><div class="seg" id="rbr">${Object.entries(BR).map(([k, l]) => `<button type="button" data-b="${k}" aria-pressed="${S.br === k}">${l}</button>`).join('')}</div>
        <label class="small">Kitchen <select id="cktype">${cons.map((c) => `<option${c.type === CK.type ? ' selected' : ''}>${ESC(c.type)}</option>`).join('')}</select></label>
        <label class="small">Catalogue from <select id="ckid">${scens.map((x) => `<option value="${ESC(x.id)}"${x.id === CK.id ? ' selected' : ''}>${ESC(x.name)}</option>`).join('')}</select></label></div>
      <div class="ckpick">${(con?.samples ?? []).map((x) => `<button type="button" class="btn${x.pick === CK.pick ? ' pri' : ''}" data-pk="${x.pick}">${ESC(PICK[x.pick])} <span class="small">${ESC(x.city ?? '')}, ${num(x.cabinets.length)} cabinets</span></button>`).join('')}</div>
      <div class="dcards"><div class="dcard ${V.blockers ? 'c' : 'a'}"><h4>This kitchen</h4><div class="big">${V.asIs ? 'All A' : num(V.tail)}</div><p>${V.asIs ? '' : `long-tail item${V.tail === 1 ? '' : 's'}: ${num(V.cabinets)} cabinet${V.cabinets === 1 ? '' : 's'}, ${num(V.materials)} material${V.materials === 1 ? '' : 's'}. `}${say}</p></div>
        <div class="dcard a"><h4>A stands in</h4><div class="big">${num(V.standIn)}</div><p>the same build, a close one, two cabinets or a lookalike</p></div>
        <div class="dcard b"><h4>No stand-in in A</h4><div class="big">${num(V.blockers)}</div><p>${V.blockers ? 'the case for keeping each in A, or changing how this kitchen is designed' : 'nothing here needs a long-tail item'}</p></div></div>
      <div class="flt"><div class="seg" id="ckview"><button type="button" data-v="sc" aria-pressed="${CK.view === 'sc'}">In SpaceCraft</button><button type="button" data-v="atom" aria-pressed="${CK.view === 'atom'}">Module parts</button></div> <label class="small"><input type="checkbox" id="ckstand"${CK.stand ? ' checked' : ''}> Show it with A's stand-ins</label></div>
      <div class="r3d" id="ck3d"></div>
      <h3 class="sec">Cabinets, in quote order</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th class="n">#</th><th>Cabinet</th><th class="n">Width</th><th>Tier</th><th>Stand-in from A</th></tr></thead><tbody>
        ${d.cabinets.map((c) => `<tr class="${c.t !== 'A' ? 'tail' : ''}"><td class="n">${c.i + 1}</td><td${c.has3d ? ` class="click" data-mv="${c.mod}"` : ''}><b>${ESC(c.code)}</b> <span class="muted small">${ESC(c.job ?? '')}${d.walls?.n > 1 ? `, wall ${c.leg + 1}` : ''}</span><div class="why">${ESC(c.name)}</div></td><td class="n">${num(c.w)} mm</td><td>${tierTag(c.t)}<div class="why">${num(c.homes)} homes</div></td><td>${altCell(c.alt)}</td></tr>`).join('')}
      </tbody></table></div>
      <h3 class="sec">Materials outside A</h3>
      ${tailMat.length ? `<div class="tw"><table class="r2pt"><thead><tr><th></th><th>Item</th><th>On</th><th>Tier</th><th>Stand-in from A</th></tr></thead><tbody>
        ${tailMat.map((x) => `<tr><td>${sw(x)}</td><td><b>${ESC(x.name)}</b> <span class="muted small">${ESC(LISTN[x.list] ?? x.list)}</span></td><td class="small">${x.on.length ? x.on.map((i) => i + 1).join(', ') : 'the room'}</td><td>${tierTag(x.t)}<div class="why">${num(x.homes)} homes</div></td><td>${altCell(x.alt)}${x.alt?.use?.[0] ? ` ${sw(x.alt.use[0])}` : ''}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted small">Every material this kitchen used is in A.</p>'}
      ${d.parts.length ? `<p class="small muted">Parts cut to the site: ${d.parts.map((p) => `${ESC(p.code)} (${ESC(TIER[p.t] ?? p.t ?? 'n/a')})`).join(', ')}.</p>` : ''}
      ${how(`Each common ${BR[S.br]} kitchen construction has 3 real kitchens from last year's R2P quotes: the one closest to its kit, one that is 1 or 2 cabinets short of it and one further off, from different cities where there are. Each is laid out in SpaceCraft's canvas (its walls, corner units, wall units and lofts as SpaceCraft places them) and every cabinet and material it was built from is checked against the brand's catalogue in the scenario chosen. For each item outside A, what in A stands in for it: the same build (the same family, its Nucleus range covering the size, which the solver already counts as built from A); a close one (the same job in the same group, handleless or not as the original, its range covering the width; what differs is said); two cabinets of that job filling the width; a lookalike laminate or prelam (closeness 8 or less); a handle, board or fitting of the same kind. When nothing in A does its job at its size, the kitchen cannot be built from A without it: that is the case for keeping it in A, or for designing that kitchen another way. No cost or price is used.`)}`;
    m.querySelector('#rbr').onclick = (e) => { const b = e.target.closest('[data-b]'); if (!b) return; S.br = b.dataset.b; store.set('atom.rooms.br', S.br); CK.type = null; check(m, H); };
    m.querySelector('#cktype').onchange = (e) => { CK.type = e.target.value; CK.pick = 'closest'; check(m, H); };
    m.querySelector('#ckid').onchange = (e) => { CK.id = e.target.value; store.set('atom.check.id', CK.id); check(m, H); };
    m.querySelectorAll('[data-pk]').forEach((b) => { b.onclick = () => { CK.pick = b.dataset.pk; check(m, H); }; });
    m.querySelector('#ckstand').onchange = (e) => { CK.stand = e.target.checked; drawCheck(m.querySelector('#ck3d'), d); };
    m.querySelector('#ckview').onclick = (e) => { const b = e.target.closest('[data-v]'); if (!b) return; CK.view = b.dataset.v; store.set('atom.check.view', CK.view); m.querySelectorAll('#ckview [data-v]').forEach((x) => x.setAttribute('aria-pressed', x === b)); drawCheck(m.querySelector('#ck3d'), d); };
    drawCheck(m.querySelector('#ck3d'), d);
  }
  // the long tail across the sampled kitchens: the case for each item, kitchen by kitchen
  async function tail(m, H) {
    const scens = await scenOpts(); if (!scens.some((x) => x.id === CK.id)) CK.id = 'default';
    const d = await api(`/api/sim/rooms/checks?br=${S.br}&id=${encodeURIComponent(CK.id)}`), K = d.kitchens;
    const asIs = K.filter((k) => k.verdict.asIs).length, ok = K.filter((k) => !k.verdict.asIs && !k.verdict.blockers).length, no = K.length - asIs - ok;
    const blocking = d.tail.filter((x) => x.none), cab = (x) => x.list === 'cabinets';
    m.innerHTML = `${style}${ckStyle}<div class="crumb">Room kits</div><h2 class="pg">Long tail in kitchens</h2>
      <div class="flt"><div class="seg" id="rbr">${Object.entries(BR).map(([k, l]) => `<button type="button" data-b="${k}" aria-pressed="${S.br === k}">${l}</button>`).join('')}</div>
        <label class="small">Catalogue from <select id="ckid">${scens.map((x) => `<option value="${ESC(x.id)}"${x.id === CK.id ? ' selected' : ''}>${ESC(x.name)}</option>`).join('')}</select></label></div>
      <div class="dcards"><div class="dcard a"><h4>Built from A as they are</h4><div class="big">${num(asIs)}</div><p>of ${num(K.length)} sampled kitchens</p></div>
        <div class="dcard b"><h4>With A's stand-ins</h4><div class="big">${num(ok)}</div><p>every long-tail item has one</p></div>
        <div class="dcard c"><h4>Not without the long tail</h4><div class="big">${num(no)}</div><p>${num(blocking.length)} item${blocking.length === 1 ? '' : 's'} with no stand-in in A</p></div></div>
      <h3 class="sec">No stand-in in A: the case to keep each in A</h3>
      ${blocking.length ? `<div class="tw"><table class="r2pt"><thead><tr><th>Item</th><th>Tier</th><th class="n">Sampled kitchens</th><th class="n">With no stand-in</th><th class="n">Homes last year</th></tr></thead><tbody>
        ${blocking.map((x) => `<tr><td${cab(x) ? ` class="click" data-mv="${ESC(x.key)}"` : ''}><b>${ESC(x.name)}</b> <span class="muted small">${ESC(cab(x) ? 'Cabinet' : LISTN[x.list] ?? x.list)}</span><div class="why">${ESC(x.sub ?? '')}</div></td><td>${tierTag(x.t)}</td><td class="n">${num(x.kitchens)}</td><td class="n">${num(x.none)}</td><td class="n">${num(x.homes)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted small">Every long-tail item in these kitchens has a stand-in in A.</p>'}
      <h3 class="sec">Stood in for by A: the case to leave each out</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th>Item</th><th>Tier</th><th class="n">Sampled kitchens</th><th>Stand-in from A</th></tr></thead><tbody>
        ${d.tail.filter((x) => !x.none).map((x) => `<tr><td${cab(x) ? ` class="click" data-mv="${ESC(x.key)}"` : ''}><b>${ESC(x.name)}</b> <span class="muted small">${ESC(cab(x) ? 'Cabinet' : LISTN[x.list] ?? x.list)}</span></td><td>${tierTag(x.t)}</td><td class="n">${num(x.kitchens)}</td><td class="small">${x.alt.map((a) => ESC(a.replace(/^(\w[\w ]*?):/, (k, w) => `${KIND[w] ?? w}:`))).join('<br>')}</td></tr>`).join('')}
      </tbody></table></div>
      <h3 class="sec">The kitchens</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th>Kitchen</th><th>Sample</th><th class="n">Cabinets</th><th class="n">Long tail</th><th class="n">No stand-in</th></tr></thead><tbody>
        ${K.map((k) => `<tr class="click" data-ck="${ESC(k.type)}|${k.pick}"><td>${ESC(k.type)}</td><td>${ESC(PICK[k.pick])}, ${ESC(k.city ?? '')}</td><td class="n">${num(k.cabinets)}</td><td class="n">${num(k.verdict.tail)}</td><td class="n">${k.verdict.blockers ? `<b>${num(k.verdict.blockers)}</b>` : '0'}</td></tr>`).join('')}
      </tbody></table></div>
      ${how('The 3 sampled kitchens of each common construction (Room check), each checked against the brand\'s catalogue in the scenario chosen. An item with no stand-in in A in some kitchen is the case for keeping it in A: those kitchens cannot be built from A without it. An item that A always stands in for is the case for leaving it out. A sample is not the whole year: the counts say how many of these kitchens, and the homes column how many homes used the item last year.')}`;
    m.querySelector('#rbr').onclick = (e) => { const b = e.target.closest('[data-b]'); if (!b) return; S.br = b.dataset.b; store.set('atom.rooms.br', S.br); tail(m, H); };
    m.querySelector('#ckid').onchange = (e) => { CK.id = e.target.value; store.set('atom.check.id', CK.id); tail(m, H); };
    m.querySelectorAll('[data-ck]').forEach((r) => { r.onclick = () => { const [t, pk] = r.dataset.ck.split('|'); CK.type = t; CK.pick = pk; H.go ? H.go('room-check') : (location.hash = 'room-check'); }; });
  }
  // ---------- the kitchen in SpaceCraft v3's own canvas (src/sckitchen.mjs): its own cabinets laid by SpaceCraft's kitchen
  // rules, opened as SpaceCraft opens a saved home, its long-tail units numbered and marked in the plan and in 3D. The page
  // is SpaceCraft's, served here from its folder; nothing it does is saved
  const HEXM = { B: '#3777b6', out: '#d6453a', stand: '#4f9a64' };
  // run inside SpaceCraft's page (its own globals: the plan's layer, FT, the 3D scene): marks the units the check names
  const BRIDGE = `window.ATOM_MARK = function (drawn, label) {
    const HEX = ${JSON.stringify(HEXM)};
    const gs = layer.find('.modular'), used = new Set();
    const pick = (d) => { let best = null, bd = 1e9; for (const g of gs) { if (used.has(g) || g.getAttr('modType') !== d.t) continue; const dd = Math.hypot(g.x() / FT - d.x, g.y() / FT - d.y); if (dd < bd) { bd = dd; best = g; } } if (best && bd < 2.5) { used.add(best); return best; } return null; };
    const pairs = drawn.map((d) => ({ d, g: pick(d) })).filter((x) => x.g && x.d.mark !== 'A');
    layer.find('.atomMark').forEach((n) => n.destroy());
    for (const { d, g } of pairs) {
      const r = g.getClientRect({ relativeTo: layer }), col = HEX[d.mark], grp = new Konva.Group({ name: 'atomMark', listening: false });
      grp.add(new Konva.Rect({ x: r.x - 2, y: r.y - 2, width: r.width + 4, height: r.height + 4, stroke: col, strokeWidth: 3, dash: d.row === 'floor' ? [] : [6, 4], fill: col + '26' }));
      grp.add(new Konva.Circle({ x: r.x + r.width / 2, y: r.y + r.height / 2, radius: 10, fill: col, stroke: '#fff', strokeWidth: 2 }));
      grp.add(new Konva.Text({ x: r.x + r.width / 2 - 10, y: r.y + r.height / 2 - 6, width: 20, align: 'center', text: label(d), fontSize: 11, fontStyle: 'bold', fill: '#fff' }));
      layer.add(grp);
    }
    layer.batchDraw();
    window.ATOM_3D = () => {
      if (typeof v3_scene === 'undefined' || !v3_scene) return 0; let n = 0;
      for (const { d, g } of pairs) {
        const o = v3_scene.children.find((x) => x.userData && x.userData.node === g); if (!o) continue; n++;
        const c = new THREE.Color(HEX[d.mark]);
        o.traverse((m) => { if (!m.isMesh || m.userData.atom) return; m.userData.atom = 1; m.material = Array.isArray(m.material) ? m.material.map((x) => x.clone()) : m.material.clone(); for (const x of [].concat(m.material)) { if (x.color) x.color.lerp(c, 0.85); if (x.map) x.map = null; if (x.transparent && x.opacity < 0.6) x.opacity = 0.6; if (x.emissive) { x.emissive.copy(c); x.emissiveIntensity = 0.35; } x.needsUpdate = true; } });
        const b = new THREE.Box3().setFromObject(o), cv = document.createElement('canvas'); cv.width = cv.height = 96; const k = cv.getContext('2d');
        k.fillStyle = HEX[d.mark]; k.beginPath(); k.arc(48, 48, 42, 0, 7); k.fill(); k.lineWidth = 6; k.strokeStyle = '#fff'; k.stroke(); k.fillStyle = '#fff'; k.font = 'bold 44px Lato, Arial'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(label(d), 48, 50);
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false })); sp.scale.set(0.9, 0.9, 1); sp.renderOrder = 30; sp.position.set((b.min.x + b.max.x) / 2, b.max.y + 0.5, (b.min.z + b.max.z) / 2); v3_scene.add(sp);
      }
      // the camera on the cabinets, from the room's open side, a little above (low enough that SpaceCraft's dollhouse cuts the near walls away)
      const box = new THREE.Box3(); v3_scene.children.forEach((o) => { const t = o.userData && o.userData.node && o.userData.node.getAttr && o.userData.node.getAttr('modType'); if (t && /^hl_/.test(t)) box.expandByObject(o); });
      if (!box.isEmpty() && v3_cam && v3_controls) {
        // as SpaceCraft frames its dollhouse picture: from the front right, above, as near as keeps every corner in view
        const c = box.getCenter(new THREE.Vector3()), dir = new THREE.Vector3(0.42, 0.55, 1).normalize(), q = new THREE.Vector3(), pts = [];
        for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) pts.push(new THREE.Vector3(x, y, z));
        let lo = 1, hi = 400; for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; v3_cam.position.copy(c).addScaledVector(dir, mid); v3_cam.lookAt(c); v3_cam.updateMatrixWorld(); if (pts.every((p) => { q.copy(p).project(v3_cam); return Math.abs(q.x) <= 0.85 && Math.abs(q.y) <= 0.8 && q.z < 1; })) hi = mid; else lo = mid; }
        v3_cam.position.copy(c).addScaledVector(dir, hi); v3_controls.target.copy(c); v3_controls.update(); }
      return n;
    };
    if (!window.ATOM_VIEW) { window.ATOM_VIEW = window.setView; window.setView = (v) => { window.ATOM_VIEW(v); if (v === '3d') setTimeout(() => window.ATOM_3D && window.ATOM_3D(), 250); }; }
    return pairs.length;
  };`;
  const SC_CSS = '#scChatFab{display:none!important}.ed-top>*:not(.view-seg){display:none!important}.ed-app{grid-template-rows:46px 1fr!important}.ed-main,.ed-app.lib-off .ed-main{grid-template-columns:minmax(0,1fr)!important}.ed-tools,.ed-lib,.ed-side{display:none!important}';
  async function drawSC(host, d) {
    host.innerHTML = '<p class="small muted" style="padding:10px">Opening SpaceCraft…</p>';
    let sc; try { sc = await api(`/api/sim/rooms/sc?br=${S.br}&id=${encodeURIComponent(CK.id)}&type=${encodeURIComponent(CK.type ?? '')}&pick=${CK.pick}&stand=${CK.stand ? 1 : 0}`); }
    catch (e) { host.innerHTML = `<p class="err">${ESC(e.message)}</p>`; return; }
    const tl = d.cabinets.filter((c) => c.t !== 'A').length, as = sc.drawn.filter((x) => x.as);
    host.innerHTML = `<iframe id="scf" title="SpaceCraft canvas" src="/sc/editor.html?home=${encodeURIComponent(sc.home)}&ledger=${encodeURIComponent('http://127.0.0.1:9')}&catalogue=v2" style="width:100%;height:620px;border:0;border-radius:10px;display:block"></iframe>
      <div class="ckleg small"><span><i style="background:#3777b6"></i>In B</span><span><i style="background:#d6453a"></i>In C or the long tail</span>${CK.stand ? '<span><i style="background:#4f9a64"></i>A\'s stand-in</span>' : ''}<span class="muted" id="scmsg">${tl ? `${num(tl)} cabinet${tl === 1 ? '' : 's'} outside A, numbered as in the table` : 'every cabinet is in A'}; ${ESC(sc.walls.length === 1 ? 'one wall' : `${sc.walls.length} walls (${sc.walls.join(', ')})`)}, top line ${num(sc.topLine)} mm${sc.window ? ', a window over the sink' : ''}. The 2D plan and the 3D view are SpaceCraft's own buttons above it.</span></div>
      <div class="small" style="margin:6px 10px">${sc.moves.length ? `<b>What SpaceCraft's rules moved:</b> ${sc.moves.map(ESC).join('; ')}.` : "<b>SpaceCraft's rules kept the quote's order</b> on each wall."}${sc.notes.length ? ` <b>Notes:</b> ${sc.notes.map(ESC).join('; ')}.` : ''}${as.length ? ` <span class="muted">${num(as.length)} unit${as.length === 1 ? ' SpaceCraft has no unit of its own for is' : 's SpaceCraft has no unit of their own for are'} drawn as the unit doing the same job: ${[...new Set(as.map((x) => x.as))].slice(0, 6).map(ESC).join(', ')}.</span>` : ''}</div>`;
    const f = host.querySelector('#scf'), msg = host.querySelector('#scmsg');
    f.addEventListener('load', async () => {
      const w = f.contentWindow; if (!w) return;
      try { const st = w.document.createElement('style'); st.textContent = SC_CSS; w.document.head.appendChild(st); w.dispatchEvent(new w.Event('resize')); } catch {}
      // wait for SpaceCraft's catalogue and the kitchen to open (it opens a home 0.3 s after its scripts)
      const until = async (f2, ms) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (f2()) return true; } catch {} await new Promise((r) => setTimeout(r, 250)); } return false; };
      const opened = await until(() => w.eval("typeof layer!=='undefined' && layer.find('.modular').length > 0"), 60000);
      if (!opened) { msg.textContent = 'SpaceCraft did not open this kitchen.'; return; }
      await new Promise((r) => setTimeout(r, 900));
      try {
        w.eval(BRIDGE);
        const lab = (x) => String(x.i + 1);
        w.ATOM_MARK(sc.drawn, lab);
        w.setView('3d');
        await until(() => w.eval('typeof v3_scene!=="undefined" && !!v3_scene'), 20000);
        await new Promise((r) => setTimeout(r, 400)); w.ATOM_3D();
      } catch (e) { msg.textContent = `SpaceCraft opened it, but marking failed: ${e.message}`; }
    }, { once: true });
  }
  // the kitchen in 3D, each cabinet numbered as in the table: long-tail ones marked, or swapped for A's stand-ins
  const MARK = { B: 0x3777b6, out: 0xd6453a, stand: 0x4f9a64 }, PLAIN = 0xdcd6c8;
  async function drawCheck(host, d) {
    if (CK.view === 'sc') return drawSC(host, d);
    if (!window.Canvas3D) { host.innerHTML = '<p class="small muted" style="padding:10px">No 3D canvas.</p>'; return; }
    const fr = d.front?.hex ? parseInt(d.front.hex.slice(1), 16) : PLAIN, tint = { front: fr, drawer: fr };
    const one = (mod, w, label, mark) => ({ structure: mod, inner: mod, facade: mod, width: w, label, ...(mark != null ? { mark } : {}) });
    const cabsOf = (c) => {
      if (c.t === 'A') return [one(c.mod, c.w, c.i + 1)];
      if (CK.stand && c.alt?.use?.length) return c.alt.use.map((u) => one(u.mod, u.w, c.i + 1, MARK.stand));
      return [one(c.mod, c.w, c.i + 1, c.t === 'B' ? MARK.B : MARK.out)];
    };
    const n = d.walls?.n ?? 1, floor = (k) => d.cabinets.filter((x) => x.leg === k && x.v !== 'Wall');
    const walls = n > 1 ? Array.from({ length: n }, (_, k) => ({ cabs: d.cabinets.filter((x) => x.leg === k).flatMap(cabsOf), startsCorner: floor(k)[0]?.corner === 'start', endsCorner: floor(k).at(-1)?.corner === 'end' })) : null;
    try {
      await window.Canvas3D.system(host, d.cabinets.flatMap(cabsOf), { height: 460, tint, walls, el: 0.55, az: -0.45, distance: walls ? 2.2 : 1.9 });
      const tl = d.cabinets.filter((c) => c.t !== 'A').length;
      host.insertAdjacentHTML('beforeend', `<div class="ckleg small"><span><i style="background:${d.front?.hex ?? '#dcd6c8'}"></i>In A${d.front?.name ? ` (fronts in ${ESC(d.front.name)})` : ''}</span><span><i style="background:#3777b6"></i>In B</span><span><i style="background:#d6453a"></i>In C or the long tail</span>${CK.stand ? '<span><i style="background:#4f9a64"></i>A\'s stand-in</span>' : ''}<span class="muted">${tl ? `${num(tl)} cabinet${tl === 1 ? '' : 's'} outside A, numbered as in the table` : 'every cabinet is in A'}${n > 1 ? `; on ${n} walls, turning at each corner cabinet` : ''}</span></div>`);
    } catch (e) { host.innerHTML = `<p class="err">${ESC(e.message)}</p>`; }
  }

  async function render(id, m, H) {
    try { if (id === 'rooms') await library(m, H); else if (id === 'palettes') await palettes(m, H); else if (id === 'room-check') await check(m, H); else await tail(m, H); }
    catch (e) { m.innerHTML = `<div class="crumb">Room kits</div><p class="err">${ESC(e.message)}</p>`; }
  }
  window.Rooms = { owns: (id) => PAGES.some(([p]) => p === id), nav: () => PAGES, render };
})();
