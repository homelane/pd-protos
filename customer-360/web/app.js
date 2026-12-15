// Customer 360, the screens. Every request carries the signed-in person's token; the server decides what comes back, so
// nothing here hides data the server did not already hold back. Text goes in through textContent, never innerHTML.
const $app = document.getElementById('app')
const LS = { get: (k) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch {} } }

// ---- small helpers
const h = (tag, a, ...kids) => {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(a || {})) {
    if (v == null || v === false) continue
    if (k === 'class') e.className = v
    else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v)) { if (x != null) p.startsWith('--') ? e.style.setProperty(p, x) : (e.style[p] = x) }
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else e.setAttribute(k, v === true ? '' : v)
  }
  for (const k of kids.flat(9)) { if (k == null || k === false) continue; e.append(k.nodeType ? k : document.createTextNode(String(k))) }
  return e
}
const ICONS = {
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2', users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z', user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0', message: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z', phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  video: 'M3 7h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H3zM16 10l5-3v10l-5-3', pin: 'M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5',
  bot: 'M12 8V4M8 4h8M5 8h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2M9 14h.01M15 14h.01', search: 'M21 21l-4.3-4.3M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0',
  check: 'M5 12l4 4 10-10', x: 'M6 6l12 12M18 6L6 18', alert: 'M12 4l9 16H3zM12 10v4M12 17.5h.01', send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z', back: 'M15 18l-6-6 6-6', lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6', book: 'M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2zM4 20a2 2 0 0 1 2-2h13v3H6a2 2 0 0 1-2-1', heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
}
const ic = (name) => { const s = h('span', { class: 'icon', 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICONS[name] || ICONS.user}"/></svg>`; return s }
const nf = (n) => Number(n || 0).toLocaleString('en-IN')
const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
const dayShort = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })
const timeOf = (d) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
const initials = (n) => n.replace(/[^A-Za-z. ]/g, '').split(/[ .]+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('')
const AV = ['#284180', '#3777B6', '#646363']
const avColor = (s) => AV[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % AV.length]
const MOOD = { delighted: 'Delighted', engaged: 'Engaged', calm: 'Calm', anxious: 'Anxious', frustrated: 'Frustrated' }
const CHAN = { call: ['phone', 'Call'], video: ['video', 'Video call'], in_person: ['pin', 'In person'], whatsapp: ['message', 'WhatsApp'], app: ['message', 'App chat'], bot: ['bot', 'Website chat'], customer_page: ['message', 'App chat'], google_space: ['message', 'Google Space'] }
const chan = (c) => CHAN[c] || ['message', c]
const moodChip = (m) => (m ? h('span', { class: `mood m-${m}` }, h('i', { class: 'dot' }), MOOD[m] || m) : null)
const stageChip = (r) => h('span', { class: `chip st-${r.stage}` }, h('i', { class: 'dot' }), r.stageLabel)
const levelChip = (l) => (l === 'deep' ? h('span', { class: 'chip chip--persona' }, ic('layers'), 'Persona built') : h('span', { class: 'chip chip--plain' }, 'Basic profile'))

// ---- state and api
const S = { token: null, user: null, caps: null, people: [], page: 'customers', sel: null, tab: 'persona', ref: null, list: { rows: [], total: 0, scope: 0, q: '', stage: '', level: '', flag: '' }, profile: null, chats: {}, expanded: new Set(), asOf: null }

async function api(path, opts = {}, retried = false) {
  const r = await fetch(path, { ...opts, headers: { 'content-type': 'application/json', ...(S.token ? { 'x-c360-token': S.token } : {}), ...(opts.headers || {}) }, body: opts.body ? JSON.stringify(opts.body) : undefined })
  if (r.status === 401 && !retried && LS.get('c360.user')) { await signIn(LS.get('c360.user')); return api(path, opts, true) }
  const j = await r.json().catch(() => ({}))
  if (!r.ok) { const e = new Error(j.error || `Error ${r.status}`); e.status = r.status; throw e }
  return j
}
async function signIn(userId) {
  const j = await api('/api/session', { method: 'POST', body: { userId } }, true)
  S.token = j.token; S.user = j.user; S.caps = j.caps
  LS.set('c360.user', userId)
  S.list = { rows: [], total: 0, scope: 0, q: '', stage: '', level: '', flag: '' }
  S.profile = null; S.sel = null; S.chats = {}
  S.asOf = (await api('/api/me')).asOf
}

// ---- who you are
const ROLE_CARDS = [
  { id: 'sc-01', icon: 'phone', role: 'Sales champ', sees: ['Their own customers', 'Persona and memory', 'Every conversation'] },
  { id: 'ds-01', icon: 'layers', role: 'Designer', sees: ['Their own customers', 'What sales already learned', 'Every conversation'] },
  { id: 'pm-01', icon: 'clock', role: 'Project manager', sees: ['Their own customers', 'Promises made and owed', 'Every conversation'] },
  { id: 'ld-01', icon: 'sparkle', role: 'Central function', sees: ['Everyone, as insight', 'Persona and memory', 'No conversations or contact'] },
  { id: 'ad-01', icon: 'eye', role: 'Admin', sees: ['Everyone', 'Every field', 'Every conversation'] },
]
function Gate() {
  return h('div', { class: 'gate' },
    h('div', { class: 'gate__box' },
      h('div', { class: 'brand', style: { padding: 0 } }, h('span', { class: 'brand__mark' }, ic('eye')), h('div', null, h('b', null, 'Customer 360'), h('small', null, 'Prototype'))),
      h('h1', null, 'Everything we know about a customer, for the person who needs it'),
      h('p', { class: 'lead' }, 'Every conversation is logged and remembered, and customers who show intent get a persona. Frontline teams see only the customers they manage. Leaders ask across everyone. Pick who you are.'),
      h('div', { class: 'gate__grid' }, ROLE_CARDS.map((c) => {
        const p = S.people.find((x) => x.id === c.id)
        return h('button', { class: 'role-card', onclick: () => start(c.id) },
          h('span', { class: 'badge' }, ic(c.icon)), h('b', null, c.role), h('span', { class: 'muted' }, p ? p.name : ''),
          h('span', { class: 'nums' }, p && p.customers != null ? `${nf(p.customers)} customers` : 'Everyone'),
          h('ul', null, c.sees.map((t) => h('li', null, t))))
      })),
      h('small', null, 'A prototype. Sign-in is a picker, and the customers are synthetic (Ben-T numbers, no names). You can switch person at any time, top right.')))
}
async function start(id) { await signIn(id); location.hash = id === 'ld-01' || id === 'ad-01' ? '#/overview' : '#/customers'; render() }

// ---- shell
const PAGES = (caps) => [
  { id: 'overview', label: 'Overview', icon: 'chart', title: caps.allCustomers ? 'Overview' : 'Your customers', sub: caps.allCustomers ? 'The whole book at a glance' : 'Where your customers are, and who needs a call' },
  { id: 'customers', label: 'Customers', icon: 'users', title: 'Customers', sub: caps.allCustomers ? (caps.seeRaw ? 'Every profile in the platform' : 'Every profile, as insight: no conversations or contact details') : 'The customers you manage, and only those' },
  { id: 'ask', label: 'Ask', icon: 'sparkle', title: 'Ask the records', sub: caps.allCustomers ? 'Questions across every customer, answered from what is recorded' : 'Questions across your own customers, answered from what is recorded' },
]
function Shell(content, page) {
  const pages = PAGES(S.caps)
  const cur = pages.find((p) => p.id === page) || pages[0]
  const sel = h('select', { 'aria-label': 'Viewing as', onchange: async (e) => { await signIn(e.target.value); location.hash = '#/' + PAGES(S.caps)[0].id; render() } },
    ['admin', 'leader', 'sales_champ', 'designer', 'project_manager'].map((role) => {
      const ps = S.people.filter((p) => p.role === role)
      return h('optgroup', { label: ps[0] ? ps[0].roleLabel : role }, ps.map((p) => h('option', { value: p.id, selected: p.id === S.user.id }, `${p.name}${p.customers != null ? ` · ${p.city}` : ''}`)))
    }))
  return h('div', { class: 'app' },
    h('aside', { class: 'rail' },
      h('div', { class: 'brand' }, h('span', { class: 'brand__mark' }, ic('eye')), h('div', null, h('b', null, 'Customer 360'), h('small', null, 'Prototype'))),
      h('nav', { class: 'nav', 'aria-label': 'Main' }, pages.map((p) => h('button', { 'aria-current': p.id === cur.id ? 'page' : null, onclick: () => { location.hash = '#/' + p.id } }, ic(p.icon), h('span', null, p.label)))),
      h('a', { class: 'nav-link', href: '/flow', target: '_blank', rel: 'noopener', title: 'How it works' }, ic('book'), h('span', null, 'How it works')),
      h('div', { class: 'rail__foot' }, 'A prototype with synthetic customers. Not HomeLane\'s system.')),
    h('div', { class: 'main' },
      h('header', { class: 'top' },
        h('div', { class: 'top__title' }, h('h1', null, cur.title), h('p', null, cur.sub)),
        h('div', { class: 'top__right' }, h('div', { class: 'who' }, h('span', { class: 'avatar', style: { '--av': avColor(S.user.id) } }, initials(S.user.name)), h('div', null, sel, h('small', null, `${S.user.title}${S.caps.allCustomers ? '' : ` · ${nf(S.caps.scope)} customers`}`))))),
      h('div', { class: `view ${page === 'customers' ? 'view--fill' : ''}` }, content)))
}

// ---- overview
const Bars = (items, total, color) => h('div', { class: 'bars' }, items.length ? items.map((x) => h('div', { class: 'bar' }, h('span', null, x.label), h('div', { class: 'bar__track' }, h('i', { style: { width: `${Math.max(2, (x.customers / Math.max(1, total)) * 100)}%`, '--c': color } })), h('span', { class: 'bar__n' }, h('b', null, nf(x.customers)), ` · ${Math.round((x.customers / Math.max(1, total)) * 100)}%`))) : h('span', { class: 'empty' }, 'Nothing yet'))
async function Overview() {
  const o = await api('/api/overview')
  const stat = (value, label, small) => h('div', { class: 'stat' }, h('b', null, nf(value)), h('span', null, label), h('small', null, small || ''))
  const top = o.funnel[0].n || 1
  return h('div', null,
    h('div', { class: 'grid grid--stats' },
      stat(o.customers, S.caps.allCustomers ? 'Customers' : 'Your customers', `${nf(o.customers - o.personas)} on a basic profile`),
      stat(o.personas, 'Personas built', `${Math.round((o.personas / Math.max(1, o.customers)) * 100)}% of customers`),
      stat(o.overdue, 'Promises overdue', 'made to customers, not yet kept'),
      stat(o.needLook, 'Need a look', 'overdue, tense or quiet')),
    h('div', { class: 'grid grid--two sec' },
      h('div', { class: 'card' }, h('h3', null, ic('layers'), 'From profile to persona'), h('p', { class: 'muted small', style: { marginBottom: '16px' } }, 'A persona is built once a customer has visited a studio or had three conversations.'),
        h('div', { class: 'bars' }, o.funnel.map((f) => h('div', { class: 'bar' }, h('span', null, f.label), h('div', { class: 'bar__track' }, h('i', { style: { width: `${Math.max(2, (f.n / top) * 100)}%`, '--c': f.label === 'Persona built' ? 'var(--crimson)' : 'var(--royal)' } })), h('span', { class: 'bar__n' }, h('b', null, nf(f.n)), ` · ${Math.round((f.n / top) * 100)}%`))))),
      h('div', { class: 'card' }, h('h3', null, ic('alert'), 'Needs a look today'),
        h('div', { class: 'attn' }, o.attention.length ? o.attention.map((r) => h('button', { onclick: () => { location.hash = `#/customers/${r.id}/memory` } }, h('b', null, r.id), h('small', null, `${r.config} · ${r.city} · ${r.stageLabel} · ${r.text}`))) : h('span', { class: 'empty' }, 'Nobody needs a look.')))),
    h('div', { class: 'grid grid--two sec' },
      h('div', { class: 'card' }, h('h3', null, ic('alert'), 'What they worry about'), Bars(o.concerns, o.personas, 'var(--royal)')),
      h('div', { class: 'card' }, h('h3', null, ic('heart'), 'How they live and what they like'), Bars(o.likes, o.personas, 'var(--curious)'))))
}

// ---- customers: list + profile
async function loadList(append) {
  const L = S.list
  const qs = new URLSearchParams({ limit: 60, offset: append ? L.rows.length : 0 })
  for (const k of ['q', 'stage', 'level', 'flag']) if (L[k]) qs.set(k, L[k])
  const j = await api(`/api/customers?${qs}`)
  L.rows = append ? [...L.rows, ...j.rows] : j.rows
  L.total = j.total; L.scope = j.scope
}
const STAGES = [['lead', 'New lead'], ['first_call', 'First call done'], ['visited', 'Visited studio'], ['designing', 'In design'], ['booked', 'Booked'], ['production', 'In production'], ['handed_over', 'Handed over']]

function Row(r) {
  const flag = r.overdue ? h('span', { class: 'chip chip--alert' }, ic('alert'), `${r.overdue} overdue`) : r.attention.length ? h('span', { class: 'chip chip--alert' }, ic('alert'), 'Look') : null
  return h('button', { class: 'row', role: 'option', 'aria-selected': S.sel === r.id ? 'true' : 'false', onclick: () => { location.hash = `#/customers/${r.id}/${S.tab}` } },
    h('div', { class: 'row__top' }, h('span', { class: 'row__id' }, r.id), stageChip(r)),
    h('div', { class: 'row__sub' }, `${r.config} · ${r.city}`),
    h('div', { class: 'row__foot' }, levelChip(r.level), flag, h('span', { class: 'tiny' }, `Last conversation ${dayShort(r.lastAt)}`)))
}
function CustomersPage() {
  const L = S.list
  const split = h('div', { class: `split ${S.sel ? 'has-sel' : ''}` })
  const rows = h('div', { class: 'rows', role: 'listbox', 'aria-label': 'Customers' })
  const meta = h('div', { class: 'listmeta' })
  const paint = () => {
    rows.replaceChildren(...L.rows.map(Row), L.rows.length < L.total ? h('button', { class: 'btn btn--sm loadmore', onclick: async (e) => { e.currentTarget.disabled = true; await loadList(true); paint() } }, `Show more (${nf(L.total - L.rows.length)} left)`) : null, !L.rows.length ? h('div', { class: 'skeleton' }, 'No customers match.') : null)
    meta.textContent = S.caps.allCustomers ? `${nf(L.total)} of ${nf(L.scope)} customers` : `${nf(L.total)} of your ${nf(L.scope)} customers`
  }
  const refresh = async () => { await loadList(); paint() }
  let timer
  const search = h('input', { type: 'search', placeholder: 'Search an ID, city, stage or person', value: L.q, 'aria-label': 'Search customers', oninput: (e) => { clearTimeout(timer); timer = setTimeout(() => { L.q = e.target.value; refresh() }, 220) } })
  const filter = (key, label, options) => h('select', { 'aria-label': label, onchange: (e) => { L[key] = e.target.value; refresh() } }, h('option', { value: '' }, label), options.map(([v, t]) => h('option', { value: v, selected: L[key] === v }, t)))
  const idBox = h('input', { type: 'text', placeholder: 'Open by ID: Ben-T-…', 'aria-label': 'Open a customer by ID' })
  const openId = () => { const v = idBox.value.trim(); if (v) location.hash = `#/customers/${encodeURIComponent(v)}/${S.tab}` }
  idBox.addEventListener('keydown', (e) => e.key === 'Enter' && openId())
  const list = h('div', { class: 'pane-list' },
    h('div', { class: 'pane-list__tools' },
      h('div', { class: 'searchbox' }, ic('search'), search),
      h('div', { class: 'filters' }, filter('stage', 'Any stage', STAGES), filter('level', 'Any persona', [['deep', 'Persona built'], ['basic', 'Basic profile']]),
        h('button', { class: 'pill-btn', 'aria-pressed': L.flag === 'attention' ? 'true' : 'false', onclick: (e) => { L.flag = L.flag === 'attention' ? '' : 'attention'; e.currentTarget.setAttribute('aria-pressed', L.flag === 'attention'); refresh() } }, 'Needs a look')),
      meta,
      h('div', { class: 'openid', title: 'Try an ID outside your view: the server refuses it' }, idBox, h('button', { class: 'btn btn--sm', onclick: openId }, 'Open'))),
    rows)
  const detail = h('div', { class: 'pane-detail', id: 'detail' }, DetailEmpty())
  split.append(list, detail)
  S.paintDetail = (node) => { detail.replaceChildren(node); detail.scrollTop = 0 }
  S.setSel = (on) => split.classList.toggle('has-sel', on)
  S.repaintRows = () => rows.querySelectorAll('.row').forEach((el, i) => el.setAttribute('aria-selected', L.rows[i] && L.rows[i].id === S.sel ? 'true' : 'false'))
  if (L.rows.length) paint(); else { rows.append(h('div', { class: 'skeleton' }, 'Loading customers…')); refresh() }
  return split
}
const DetailEmpty = () => h('div', { class: 'pane-empty' }, h('div', null, h('span', { class: 'badge' }, ic('users')), h('p', null, S.caps.allCustomers ? 'Choose a customer to see their persona, memory and conversations.' : 'Choose one of your customers to see their persona, memory and conversations.')))

async function openCustomer(id, tab, ref) {
  S.sel = id; S.tab = tab || 'persona'; S.ref = ref || null
  S.setSel && S.setSel(true); S.repaintRows && S.repaintRows()
  if (!S.profile || S.profile.id !== id) {
    S.paintDetail(h('div', { class: 'skeleton' }, `Loading ${id}…`))
    try { S.profile = await api(`/api/customers/${encodeURIComponent(id)}`) } catch (e) {
      S.profile = null
      S.paintDetail(h('div', { class: 'pane-empty' }, h('div', null, h('span', { class: 'badge', style: { color: 'var(--crimson)' } }, ic('lock')), h('p', { style: { fontWeight: 700, color: 'var(--text)' } }, e.status === 403 ? 'Not in your view' : 'Could not open'), h('p', null, e.message), h('button', { class: 'btn', style: { marginTop: '16px' }, onclick: () => { S.sel = null; location.hash = '#/customers'; S.setSel(false) } }, 'Back to customers'))))
      return
    }
  }
  paintProfile()
}
function promiseChip(p, overdue) {
  const [txt, cls] = p.kept === true ? ['Kept', ''] : p.kept === false ? ['Not kept', 'chip--alert'] : overdue ? ['Overdue', 'chip--alert'] : ['Open', 'chip--plain']
  return h('span', { class: `chip ${cls}` }, txt)
}
function paintProfile() {
  const p = S.profile
  const lastMood = p.moods.length ? p.moods[p.moods.length - 1].mood : null
  const tabs = [['persona', 'Persona', 'layers'], ['memory', 'Memory', 'clock'], ['conversations', 'Conversations', 'message'], ['ask', 'Ask', 'sparkle']]
  const body = h('div', { id: 'tabbody' })
  S.paintDetail(h('div', null,
    h('div', { class: 'phead' },
      h('button', { class: 'btn btn--sm back', onclick: () => { S.setSel(false); S.sel = null; location.hash = '#/customers' } }, ic('back'), 'All customers'),
      h('div', { class: 'phead__id' }, h('h2', null, p.id), stageChip(p), levelChip(p.level), p.anchor ? h('span', { class: 'chip chip--plain' }, p.anchor) : null),
      h('div', { class: 'phead__meta' }, h('span', null, `${p.config} · ${p.city} · Budget about ₹${p.budgetLakh}L`), p.phone ? h('span', null, p.phone) : h('span', null, ic('lock'), ' Contact hidden for central functions')),
      h('div', { class: 'team' }, [['Sales', p.team.sales], ['Designer', p.team.designer], ['Project manager', p.team.pm]].filter(([, n]) => n).map(([r, n]) => h('span', { class: 'person' }, h('span', { class: 'avatar avatar--sm', style: { '--av': avColor(n) } }, initials(n)), n, h('small', null, r))))),
    h('div', { class: 'grid grid--stats' },
      h('div', { class: 'stat' }, h('b', null, nf(p.conversations.length)), h('span', null, 'Conversations'), h('small', null, `${p.episodes.length} remembered as episodes`)),
      h('div', { class: 'stat' }, h('b', null, `${p.promises.kept} of ${p.promises.total}`), h('span', null, 'Promises kept'), h('small', null, `${p.promises.overdue} overdue`)),
      h('div', { class: 'stat' }, h('b', { style: { fontSize: '24px', lineHeight: '38px' } }, moodChip(lastMood) || '·'), h('span', null, 'Mood now'), h('small', null, 'in the last conversation'))),
    h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([id, label, icon]) => h('button', { class: 'tab', role: 'tab', 'aria-selected': S.tab === id ? 'true' : 'false', onclick: () => { location.hash = `#/customers/${p.id}/${id}` } }, ic(icon), label))),
    body))
  const fn = { persona: PersonaTab, memory: MemoryTab, conversations: ConversationsTab, ask: AskTab }[S.tab] || PersonaTab
  body.replaceChildren(fn(p))
  if (S.ref) { const el = document.getElementById(`ep-${S.ref}`); if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash') } S.ref = null }
}
const bullets = (xs) => (xs && xs.length ? h('ul', { class: 'list' }, xs.map((x) => h('li', null, x))) : h('span', { class: 'empty' }, 'Not known yet'))
function Before(p) {
  return h('div', { class: 'card before' }, h('h3', null, ic('book'), 'Before you talk to them'), p.before && p.before.length ? bullets(p.before) : h('span', { class: 'empty' }, 'Nothing recorded yet.'))
}
function PersonaTab(p) {
  const ps = p.persona
  if (!ps) return h('div', null,
    h('div', { class: 'card', style: { marginBottom: '16px' } }, h('h3', null, ic('layers'), 'Persona not built yet'), h('p', null, 'A persona is built after a studio visit, or after the third conversation.'),
      h('div', { class: 'progress' }, h('i', { style: { width: `${Math.min(100, (p.pending.conversations / p.pending.needed) * 100)}%` } })),
      h('p', { class: 'muted small' }, `${p.pending.conversations} of ${p.pending.needed} conversations · studio visit ${p.pending.visited ? 'done' : 'not yet'}`)),
    Before(p))
  return h('div', null,
    h('p', { class: 'headline' }, ps.headline),
    Before(p),
    h('div', { class: 'grid grid--cards' },
      h('div', { class: 'card' }, h('h3', null, ic('users'), 'Household'), h('p', null, ps.household || 'Not known yet')),
      h('div', { class: 'card' }, h('h3', null, ic('heart'), 'Budget and style'), h('dl', { class: 'kv' }, h('dt', null, 'Budget'), h('dd', null, ps.budget), h('dt', null, 'Style'), h('dd', null, ps.style || 'Not known yet'))),
      h('div', { class: 'card' }, h('h3', null, ic('check'), 'Must have'), bullets(ps.mustHave)),
      h('div', { class: 'card' }, h('h3', null, ic('x'), 'Avoid'), bullets(ps.avoid)),
      h('div', { class: 'card' }, h('h3', null, ic('message'), 'How to talk to them'), bullets(ps.howToTalk), h('p', { class: 'muted small', style: { marginTop: '12px' } }, `Reach them: ${ps.reach}`)),
      h('div', { class: 'card' }, h('h3', null, ic('alert'), 'Watch for'), bullets(ps.watchFor))))
}
function MemoryTab(p) {
  const eps = [...p.episodes].reverse()
  const asOf = new Date(S.asOf || Date.now())
  return h('div', null, h('p', { class: 'muted small', style: { marginBottom: '16px' } }, `${eps.length} episodes, newest first. Each is what one conversation added to the customer's memory.`),
    h('div', { class: 'timeline' }, eps.map((e) => {
      const [icn, chLabel] = chan(e.channel)
      return h('div', { class: `ep m-${e.mood || 'x'}`, id: `ep-${e.eid}` }, h('span', { class: 'ep__dot' }),
        h('b', null, e.title),
        h('div', { class: 'ep__meta' }, h('span', null, ic(icn), ' ', chLabel), h('span', { class: 'num' }, `${day(e.when)}, ${timeOf(e.when)}`), e.with && e.with.length ? h('span', null, e.with.join(', ')) : null, moodChip(e.mood)),
        h('p', null, e.summary),
        ...(e.customerSaid || []).slice(0, 2).map((t) => h('p', { class: 'quote' }, `“${t}”`)),
        h('div', { class: 'ep__rows' },
          e.decided && e.decided.length ? h('div', null, h('b', { style: { fontSize: '14px', color: 'var(--text)' } }, 'Decided: '), e.decided.join('; ')) : null,
          ...(e.promises || []).map((pr) => h('div', null, promiseChip(pr, pr.kept == null && pr.by && new Date(pr.by) < asOf), ' ', h('b', { style: { fontSize: '14px', color: 'var(--text)' } }, pr.name), `: ${pr.what}`, pr.by ? h('span', { class: 'muted' }, ` · by ${dayShort(pr.by)}`) : null, pr.keptNote ? h('span', { class: 'muted' }, ` · ${pr.keptNote}`) : null)),
          ...(e.aboutPeople || []).map((a) => h('div', { class: a.tone === 'complaint' ? '' : 'muted', style: a.tone === 'complaint' ? { color: 'var(--crimson)' } : null }, `${a.tone === 'praise' ? '+ ' : a.tone === 'complaint' ? '- ' : ''}About ${a.name || a.role}: ${a.said}`))))
    })))
}
function ConversationsTab(p) {
  const cs = [...p.conversations].reverse()
  const locked = cs.length && cs[0].lines === null
  return h('div', null,
    locked ? h('div', { class: 'locked', style: { marginBottom: '16px' } }, ic('lock'), h('div', null, h('b', { style: { color: 'var(--text)' } }, 'What was said is hidden for central functions'), h('p', null, `${cs.length} conversations are logged. The episodes in Memory and the persona carry what matters.`))) : h('p', { class: 'muted small', style: { marginBottom: '16px' } }, `${cs.length} conversations, newest first. Calls and visits are transcribed; chats are grouped by day.`),
    cs.map((c) => ConvoRow(c, !locked)))
}
function ConvoRow(c, canOpen) {
  const [icn, chLabel] = chan(c.channel)
  const root = h('div', { class: 'convo' })
  const paint = () => {
    const open = S.expanded.has(c.eid)
    root.replaceChildren(
      h('button', { class: 'convo__head', 'aria-expanded': open ? 'true' : 'false', disabled: !canOpen, onclick: () => { open ? S.expanded.delete(c.eid) : S.expanded.add(c.eid); paint() } },
        h('span', { class: 'convo__ico' }, ic(icn)),
        h('div', { style: { minWidth: 0, flex: 1 } }, h('div', { class: 'convo__title' }, c.title), h('div', { class: 'convo__sub' }, `${chLabel}${c.minutes ? ` · ${c.minutes} min` : ''} · ${day(c.at)}${c.with && c.with.length ? ` · ${c.with.slice(0, 3).join(', ')}` : ''}`)), moodChip(c.mood)),
      open && c.lines ? h('div', { class: 'convo__body' }, c.lines.map((l) => h('div', { class: `bubble bubble--${l.side}` }, h('small', null, l.who), l.text))) : null)
  }
  paint()
  return root
}

// ---- ask
const SUGGEST = {
  frontline: ['Which of my customers worry about handover dates?', 'Who in my book prefers WhatsApp?', 'Which of my customers are frustrated right now?', 'Who has an elder with limited mobility?'],
  central: ['What do customers in Bengaluru worry about most?', 'Which customers are worried about hidden costs?', 'How many families with young children want a clean, minimal look?', 'Who is anxious about the lease and handover in Hyderabad?'],
  one: ['What should I know before my next call?', 'What is still open or overdue?', 'What are they worried about?', 'How should I talk to them?'],
}
function renderAnswer(text, sources, onCite) {
  const lines = String(text).replace(/\*\*/g, '').split('\n').map((l) => l.trim()).filter(Boolean)
  const inline = (s) => {
    const out = []
    let last = 0
    for (const m of s.matchAll(/\[(\d{1,2})\]/g)) {
      if (m.index > last) out.push(s.slice(last, m.index))
      const n = Number(m[1])
      out.push(sources.some((c) => c.n === n) ? h('button', { class: 'cite', title: 'Show the source', onclick: () => onCite(n) }, n) : m[0])
      last = m.index + m[0].length
    }
    if (last < s.length) out.push(s.slice(last))
    return out
  }
  const nodes = []
  let ul = null
  for (const l of lines) {
    const b = l.match(/^[-•*]\s+(.*)$/)
    if (b) { if (!ul) { ul = h('ul'); nodes.push(ul) } ul.append(h('li', null, inline(b[1]))) } else { ul = null; nodes.push(h('p', null, inline(l))) }
  }
  return nodes
}
function Chat({ key, customerId, suggestions, scopeText }) {
  const st = (S.chats[key] ||= { msgs: [], busy: false })
  const root = h('div', { class: 'chat' })
  const thread = h('div', { class: 'thread' })
  const input = h('textarea', { rows: 1, placeholder: customerId ? `Ask about ${customerId}…` : 'Ask about your customers…', 'aria-label': 'Your question', onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); go() } }, oninput: () => { input.style.height = '48px'; input.style.height = Math.min(144, input.scrollHeight) + 'px' } })
  const sendBtn = h('button', { class: 'btn btn--primary', onclick: () => go() }, ic('send'), 'Ask')
  const paint = () => {
    thread.replaceChildren(...st.msgs.map((m) => {
      if (m.role === 'user') return h('div', { class: 'msg msg--user' }, h('div', { class: 'bubble' }, m.text))
      if (m.typing) return h('div', { class: 'typing', 'aria-label': 'Working on it' }, h('i'), h('i'), h('i'))
      const r = m.data
      const onCite = (n) => { const el = document.getElementById(`src-${key}-${m.id}-${n}`); if (el) { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash') } }
      return h('div', { class: 'msg' },
        h('div', { class: `answer ${r.mode === 'refused' ? 'answer--refused' : ''}` }, ...renderAnswer(r.answer, r.sources, onCite), r.note ? h('p', { class: 'note' }, r.note) : null),
        r.sources.length ? h('div', { class: 'sources' }, h('h4', null, `Sources (${r.sources.length})`), r.sources.map((c) => h('div', { class: 'source', id: `src-${key}-${m.id}-${c.n}` },
          h('span', { class: 'source__n' }, c.n),
          h('div', { class: 'source__main' }, h('b', null, c.cid), ` · ${c.city} · ${c.config} · ${c.kind} · ${dayShort(c.date)}`),
          h('button', { class: 'link', onclick: () => { location.hash = `#/customers/${c.cid}/${c.kind === 'conversation' ? 'conversations' : c.kind === 'episode' ? 'memory' : 'persona'}${c.kind === 'episode' && c.ref ? '/' + c.ref : ''}` } }, 'Open'),
          h('p', null, `${c.title}: ${c.snippet}`)))) : null)
    }), ...(!st.msgs.length ? [h('div', { class: 'suggest' }, suggestions.map((s) => h('button', { class: 'pill-btn', onclick: () => go(s) }, s)))] : []))
    sendBtn.disabled = st.busy
  }
  async function go(q) {
    const question = (q || input.value).trim()
    if (!question || st.busy) return
    input.value = ''; input.style.height = '48px'
    const history = st.msgs.filter((m) => !m.typing).slice(-4).map((m) => ({ role: m.role, text: m.role === 'user' ? m.text : m.data.answer }))
    st.msgs.push({ role: 'user', text: question }); const pending = { role: 'assistant', typing: true }; st.msgs.push(pending); st.busy = true; paint()
    try {
      const data = await api('/api/ask', { method: 'POST', body: { question, customerId, history } })
      st.msgs.splice(st.msgs.indexOf(pending), 1, { role: 'assistant', data, id: st.msgs.length })
    } catch (e) {
      st.msgs.splice(st.msgs.indexOf(pending), 1, { role: 'assistant', id: st.msgs.length, data: { answer: e.message, sources: [], mode: 'refused' } })
    }
    st.busy = false; paint()
    thread.lastElementChild && thread.lastElementChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }
  root.append(h('div', { class: 'chat__scope' }, ic('lock'), scopeText), thread, h('div', { class: 'composer' }, input, sendBtn))
  paint()
  return root
}
function AskPage() {
  const own = !S.caps.allCustomers
  return Chat({ key: 'global', customerId: null, suggestions: own ? SUGGEST.frontline : SUGGEST.central, scopeText: own ? `Searches only your ${nf(S.caps.scope)} customers.` : `Searches all ${nf(S.caps.scope)} customers${S.caps.seeRaw ? '' : ': persona and episodes, not conversations'}.` })
}
const AskTab = (p) => Chat({ key: `c:${p.id}`, customerId: p.id, suggestions: SUGGEST.one, scopeText: `Searches only ${p.id}.` })

// ---- routing
async function render() {
  if (!S.token) { $app.replaceChildren(Gate()); return }
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent)
  let page = parts[0] || PAGES(S.caps)[0].id
  if (!PAGES(S.caps).some((p) => p.id === page)) page = PAGES(S.caps)[0].id
  S.page = page
  let content
  try { content = page === 'overview' ? await Overview() : page === 'ask' ? AskPage() : CustomersPage() } catch (e) { content = h('div', { class: 'skeleton' }, e.message) }
  $app.replaceChildren(Shell(content, page))
  if (page === 'customers') {
    if (parts[1]) await openCustomer(parts[1], ['persona', 'memory', 'conversations', 'ask'].includes(parts[2]) ? parts[2] : 'persona', parts[3])
    else { S.sel = null; S.setSel && S.setSel(false) }
  }
}
window.addEventListener('hashchange', () => {
  if (!S.token) return
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent)
  // moving inside the customers page only repaints the profile, so the list keeps its place and its scroll
  if (S.page === 'customers' && parts[0] === 'customers' && document.getElementById('detail')) {
    if (parts[1]) openCustomer(parts[1], ['persona', 'memory', 'conversations', 'ask'].includes(parts[2]) ? parts[2] : 'persona', parts[3])
    else { S.sel = null; S.setSel(false); S.paintDetail(DetailEmpty()); S.repaintRows() }
  } else render()
})
;(async () => {
  S.people = await api('/api/people')
  const saved = LS.get('c360.user')
  if (saved && S.people.some((p) => p.id === saved)) { try { await signIn(saved) } catch {} }
  render()
})()
