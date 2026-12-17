// Project Atom: Ask Atom and its budget (PD, 1 Dec 2026: "an agent on top of this platform that anybody that I share this
// with can use to interact with or query this system, or talk to it and ask about how it decided this and that ... Cap the
// spend at about $100 right now, and give me a section where I can increase the budget"). The conversation stays in this
// browser; each question goes to /api/agent/ask (src/agent.mjs), which answers from the platform's own record and never
// saves anything. The Budget page shows what is spent and lets a person raise the cap; who raised it is kept.
(() => {
  const ESC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const usd = (x) => `$${Number(x ?? 0).toFixed(x >= 100 ? 0 : 2)}`;
  const store = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const api = async (u, o) => { const r = await fetch(u, o), d = await r.json(); if (!r.ok) throw new Error(d.error ?? r.statusText); return d; };
  const post = (u, b) => api(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  const PAGES = [['ask', 'Ask'], ['agent-budget', 'Budget']];
  const TOOLN = { last_year: 'last year', list_scenarios: 'the scenarios', catalogue: 'the catalogue', find_items: 'items', explain_item: "an item's reasons", rules_and_ethos: 'the rules and the Brand Key', rooms: 'the room library', stocking: 'stocking', try_change: 'a draft change' };
  let CHAT = []; try { CHAT = JSON.parse(store.get('atom.ask.chat', '[]')); } catch { CHAT = []; }
  const save = () => store.set('atom.ask.chat', JSON.stringify(CHAT.slice(-30)));
  const SUGGEST = ["Why is Ivory Frost in HomeLane's A?", "What are DesignCafe's most common kitchens in Mumbai, and what are they built from?", "How does the Brand Key change DesignCafe's catalogue?", 'What happens to HomeLane if A has to build only 60% of its homes in full?', 'Which A items would have to move to MSL?'];
  // the answer as plain text with bullets and bold kept, nothing else
  const fmt = (t) => ESC(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').split('\n').map((l) => (/^\s*[-*•]\s+/.test(l) ? `<li>${l.replace(/^\s*[-*•]\s+/, '')}</li>` : l.trim() ? `<p>${l}</p>` : '')).join('').replace(/(<li>.*?<\/li>)+/g, (m) => `<ul>${m}</ul>`);
  const style = '<style>.achat{display:flex;flex-direction:column;gap:10px;margin:12px 0}.amsg{border:1px solid var(--line);border-radius:10px;padding:10px 14px;max-width:820px}.amsg.u{align-self:flex-end;background:var(--surface);max-width:620px}.amsg p{margin:4px 0}.amsg ul{margin:4px 0 4px 18px;padding:0}.amsg .why{margin-top:6px}.abox{display:flex;gap:8px;align-items:flex-end;max-width:820px}.abox textarea{flex:1;min-height:56px;font:inherit;padding:8px;border:1px solid var(--line);border-radius:8px}.asug{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}</style>';

  async function ask(m, H) {
    const st = await api('/api/agent/status');
    m.innerHTML = `${style}<div class="crumb">Ask Atom</div><h2 class="pg">Ask</h2>
      <p class="small muted">Atom answers from its own record: the scenarios, the room library and the Brand Key. It can try a change as a draft; it never saves one. ${st.on ? `${usd(st.left)} of ${usd(st.cap)} left.` : ESC(st.why)}</p>
      <div class="achat" id="achat">${CHAT.map(bubble).join('')}</div>
      ${CHAT.length ? '' : `<div class="asug">${SUGGEST.map((q) => `<button type="button" class="btn" data-q="${ESC(q)}">${ESC(q)}</button>`).join('')}</div>`}
      <div class="abox"><textarea id="aq" placeholder="Ask how the catalogue was decided, what a room is built from, or what a change would do" ${st.on && st.left > 0 ? '' : 'disabled'}></textarea><button type="button" class="btn pri" id="ago" ${st.on && st.left > 0 ? '' : 'disabled'}>Ask</button></div>
      <div class="flt"><label class="small">Your name <input id="ame" value="${ESC(store.get('atom.sim.me', ''))}" style="width:200px"></label> ${CHAT.length ? '<button type="button" class="btn" id="aclear">Start again</button>' : ''} <span class="small muted" id="amsg"></span></div>`;
    const box = m.querySelector('#achat'), q = m.querySelector('#aq'), msg = m.querySelector('#amsg');
    m.querySelector('#ame').oninput = (e) => store.set('atom.sim.me', e.target.value.trim());
    const go = async (text) => {
      const t = String(text ?? q.value).trim(); if (!t) return;
      CHAT.push({ role: 'user', content: t }); save(); q.value = ''; box.insertAdjacentHTML('beforeend', bubble(CHAT.at(-1))); m.querySelector('.asug')?.remove();
      box.insertAdjacentHTML('beforeend', '<div class="amsg" id="await"><span class="muted">Looking it up…</span></div>'); m.querySelector('#ago').disabled = true;
      try { const r = await post('/api/agent/ask', { messages: CHAT, as: store.get('atom.sim.me', '') }); CHAT.push({ role: 'assistant', content: r.answer, tools: r.tools.map((x) => x.name), usd: r.usd }); save(); msg.textContent = `${usd(r.status.left)} of ${usd(r.status.cap)} left`; }
      catch (e) { CHAT.pop(); save(); msg.textContent = e.message; q.value = t; }
      m.querySelector('#await')?.remove(); box.innerHTML = CHAT.map(bubble).join(''); m.querySelector('#ago').disabled = false; box.lastElementChild?.scrollIntoView({ block: 'nearest' });
    };
    m.querySelector('#ago').onclick = () => go();
    q.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go(); } };
    m.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => go(b.dataset.q); });
    const cl = m.querySelector('#aclear'); if (cl) cl.onclick = () => { CHAT = []; save(); ask(m, H); };
  }
  const bubble = (x) => (x.role === 'user' ? `<div class="amsg u">${ESC(x.content)}</div>` : `<div class="amsg">${fmt(x.content)}${x.tools?.length ? `<div class="why">From ${[...new Set(x.tools)].map((t) => TOOLN[t] ?? t).join(', ')} · ${usd(x.usd)}</div>` : ''}</div>`);

  async function budget(m, H) {
    const d = await api('/api/agent/budget'), s = d.status;
    m.innerHTML = `<div class="crumb">Ask Atom</div><h2 class="pg">Budget</h2>
      <div class="dcards"><div class="dcard a"><h4>Spent</h4><div class="big">${usd(s.spent)}</div><p>${s.asks} questions, ${s.calls} calls to Claude (${ESC(s.model)})</p></div><div class="dcard b"><h4>Budget</h4><div class="big">${usd(s.cap)}</div><p>${usd(s.left)} left. Atom stops answering when it is spent</p></div></div>
      <div class="flt"><label class="small">New budget, $ <input type="number" id="bcap" min="${Math.ceil(s.spent)}" step="10" value="${s.cap}" style="width:100px"></label> <label class="small">Your name <input id="bme" value="${ESC(store.get('atom.sim.me', ''))}" style="width:180px"></label> <button type="button" class="btn pri" id="bset">Set the budget</button> <span class="small muted" id="bmsg"></span></div>
      <h3 class="sec">Changes</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th>When</th><th>By</th><th class="n">From</th><th class="n">To</th></tr></thead><tbody>${[...(d.budget.history ?? [])].reverse().map((h) => `<tr><td class="small">${h.at ? ESC(new Date(h.at).toLocaleString('en-IN')) : 'the start'}</td><td>${ESC(h.by)}</td><td class="n">${h.from != null ? usd(h.from) : ''}</td><td class="n">${usd(h.to)}</td></tr>`).join('')}</tbody></table></div>
      <h3 class="sec">The latest calls</h3>
      <div class="tw"><table class="r2pt"><thead><tr><th>When</th><th>Who</th><th class="n">Tokens in · out</th><th class="n">Cost</th></tr></thead><tbody>${d.recent.map((x) => `<tr><td class="small">${ESC(new Date(x.at).toLocaleString('en-IN'))}</td><td>${ESC(x.who ?? '')}</td><td class="n small">${(x.input + x.cacheWrite + x.cacheRead).toLocaleString('en-IN')} · ${x.output.toLocaleString('en-IN')}</td><td class="n">${usd(x.usd)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">No calls yet.</td></tr>'}</tbody></table></div>
      <details class="cut"><summary class="small">How this is worked out</summary><div class="small">Each call is priced at the published per-token rates for ${ESC(s.model)} (input, output, cache writes and reads); a call a fallback model served is priced at the dearer of the two. Every call is kept on this Mac with its tokens and cost.</div></details>`;
    m.querySelector('#bme').oninput = (e) => store.set('atom.sim.me', e.target.value.trim());
    m.querySelector('#bset').onclick = async () => { const msg = m.querySelector('#bmsg'); try { await post('/api/agent/budget', { capUsd: Number(m.querySelector('#bcap').value), as: m.querySelector('#bme').value }); budget(m, H); } catch (e) { msg.textContent = e.message; } };
  }

  async function render(id, m, H) {
    try { if (id === 'ask') await ask(m, H); else await budget(m, H); }
    catch (e) { m.innerHTML = `<div class="crumb">Ask Atom</div><p class="err">${ESC(e.message)}</p>`; }
  }
  window.Ask = { owns: (id) => PAGES.some(([p]) => p === id), nav: () => PAGES, render };
})();
