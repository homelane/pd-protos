// SKU Creator V2's screens (phase 4): one page per layer, each change made by a person here as an agent will make it
// through the same API, and each undone from Activity. Costs, policy and rule tiers change only in New; items and
// masters change on their own, through a check. Since 5 Nov 2026 a person signs in, and their role decides which
// pages and which actions they see (the server refuses the rest anyway); Approvals holds everything waiting for a yes,
// and Admin keeps people and roles.
import { lazy as reactLazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { get, onSignedOut, post, type Approvals as ApprovalsData, type Cap, type Me, type Overview, type SignInPerson } from './api';
import { Chip, Field, Loading, MeProvider, PageCtx, ToastProvider, useAct, useData, useMe, VersionTag } from './ui';
import { ChatDock } from './Chat';
import { PricesPick } from './prices';
import { PAGE_ICON, SECTIONS, sectionsOf, type Section } from './workspace';
import { Icon } from './icons';
// each screen loads when it is first opened: three.js and the heavier screens only where they are used (7 Nov 2026)
// a screen whose file a restart of V2 rebuilt away (a new chunk name) loads the page again, once
const lazy = <T,>(load: () => Promise<{ default: T }>) => reactLazy(() => load().then((m) => { try { sessionStorage.removeItem('v2.reloaded'); } catch { /* nothing kept */ } return m; }, (e) => {
  let again = false;
  try { again = !sessionStorage.getItem('v2.reloaded'); if (again) sessionStorage.setItem('v2.reloaded', '1'); } catch { /* nothing kept */ }
  if (again) { location.reload(); return new Promise<{ default: T }>(() => {}); }
  throw e;
}) as never);
const Items = lazy(() => import('./pages/Items'));
const Configurator = lazy(() => import('./pages/Configurator'));
const Drawings = lazy(() => import('./pages/Drawings'));
const Create = lazy(() => import('./pages/Create'));
const Checkin = lazy(() => import('./pages/Checkin'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Projects = lazy(() => import('./pages/Projects'));
const Masters = lazy(() => import('./pages/Masters'));
const Looks = lazy(() => import('./pages/Looks'));
const Costs = lazy(() => import('./pages/Costs'));
const Policy = lazy(() => import('./pages/Policy'));
const Pricebook = lazy(() => import('./pages/Pricebook'));
const Trials = lazy(() => import('./pages/Trials'));
const Models3D = lazy(() => import('./pages/Models3D'));
const Rules = lazy(() => import('./pages/Rules'));
const Versions = lazy(() => import('./pages/Versions'));
const Approvals = lazy(() => import('./pages/Approvals'));
const Activity = lazy(() => import('./pages/Activity'));
const Agents = lazy(() => import('./pages/Agents'));
const Admin = lazy(() => import('./pages/Admin'));
const Discounts = lazy(() => import('./pages/Discounts'));
const Accessories = lazy(() => import('./pages/Accessories'));
const Home = lazy(() => import('./pages/Home'));
const Catalogue = lazy(() => import('./pages/Catalogue'));

// each screen in the sections of work it is for (workspace.ts): a role sees its own sections first (PD, 8 Nov 2026)
const PAGES: { key: string; label: string; what: string; see?: Cap[]; sections: Section[] }[] = [
  { key: 'home', label: 'Home', what: 'your work: the numbers you look after and what waits for you', sections: [] },
  { key: 'catalogue', label: 'Catalogue', what: 'everything HomeLane offers, by department, group and family, for anyone in the organisation: no costs', sections: ['catalogue'] },
  { key: 'items', label: 'Items', what: 'every live item, its price and margin, edits as proposals', sections: ['items'] },
  { key: 'configure', label: 'Configurator', what: 'any item at any setting it allows, priced as it changes, and why not where the dump says no', sections: ['items', 'design'] },
  { key: 'drawings', label: 'Drawings', what: 'any item at any setting: 3D with every hole, elevations, a section, drill sheets, cut list and bill of materials', sections: ['design'] },
  { key: 'create', label: 'Create', what: 'a new module or item: fill the form, or describe it and Claude fills the same form', see: ['items.draft'], sections: ['items', 'design'] },
  { key: 'projects', label: 'Projects', what: "each design's profit as SpaceCraft quotes it, and the gross margin across them with cancellations", see: ['see.costs'], sections: ['pricing'] },
  { key: 'analytics', label: 'Analytics', what: 'only what V2 holds: the dump in V2, prices and margins, faults, check-ins, agents, the store, the dumps', sections: ['decide'] },
  { key: 'checkin', label: 'Check-in', what: "the core design team's: every new module, checked in or sent back before an approver passes it", sections: ['design'] },
  { key: 'masters', label: 'Masters', what: 'boards, finishes, shades, hardware', sections: ['buying', 'items'] },
  { key: 'accessories', label: 'Accessories', what: 'every kit part, drawer system and hinge or runner line: its make, the items with it, changed in bulk', sections: ['items', 'buying'] },
  { key: 'looks', label: 'Looks', what: 'each shade in 3D', sections: ['catalogue', 'items'] },
  { key: 'costs', label: 'Costs', what: 'what each unit costs us, by city', see: ['see.costs'], sections: ['buying', 'pricing'] },
  { key: 'policy', label: 'Policy', what: 'markups, layers, the offer, the fee', see: ['see.costs'], sections: ['pricing'] },
  { key: 'discounts', label: 'Discounts', what: 'the standard discount by quote value, and what a sample quote earns', see: ['discount.manage', 'discount.approve', 'prices.edit', 'see.costs'], sections: ['pricing'] },
  { key: 'pricebook', label: 'Cities and brands', what: "each brand's prices in each city: HomeLane's and DesignCafe's price lists on the base, edited into New", sections: ['pricing'] },
  { key: 'rules', label: 'Rules', what: 'each rule, must, good or off: the rulebook and the finishes each item offers', sections: ['design', 'items'] },
  { key: 'models', label: '3D models', what: "every live item's 3D: its status, kept models with thumbnails and checks, batches, and what needs no model", sections: ['design', 'catalogue'] },
  { key: 'trials', label: 'Design trials', what: 'the same sofa drawn by V1, Opus, Sonnet and Haiku from one brief, in every fabric', sections: ['design'] },
  { key: 'versions', label: 'Versions', what: 'New, Latest, Old: check and publish', sections: ['pricing'] },
  { key: 'approvals', label: 'Approvals', what: "everything waiting for a person's yes", sections: ['decide'] },
  { key: 'activity', label: 'Activity', what: 'every change, with undo', see: ['see.activity'], sections: ['decide'] },
  { key: 'agents', label: 'Agents', what: 'the Engineer, the Librarian, the Buyer, the ERP mapper: runs, steps, spend', see: ['see.agents'], sections: ['decide'] },
  { key: 'admin', label: 'Admin', what: 'people and roles: who may do what', see: ['people.manage', 'roles.manage'], sections: ['admin'] },
];

function useRoute() {
  const read = () => (location.hash.replace(/^#\/?/, '') || 'home').split('/').map(decodeURIComponent);
  const [r, setR] = useState(read);
  useEffect(() => { const f = () => setR(read()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  return r;
}

/** Who is working: each person picks their name, with their passcode if they set one. */
function SignIn({ people, onIn }: { people: SignInPerson[]; onIn: () => void }) {
  const { act, busy } = useAct();
  const [pick, setPick] = useState<SignInPerson | null>(null);
  const [code, setCode] = useState('');
  const go = (p: SignInPerson, passcode?: string) => act(() => post('/session', { id: p.id, passcode }), `Signed in as ${p.name}`).then((r) => r && onIn());
  return (
    <div className="signin">
      <div className="signin-card">
        <div className="brand">SKU Creator <span>V2</span></div>
        <h1>Who is working?</h1>
        <p className="muted">Every change keeps your name, and your role decides what you see and may do. PD's prototype, on this Mac only.</p>
        <div className="signin-people">
          {people.map((p) => (
            <button key={p.id} className={`person ${pick?.id === p.id ? 'on' : ''}`} disabled={busy} onClick={() => { setCode(''); if (p.passcode) setPick(p); else void go(p); }} data-person={p.id}>
              <b>{p.name}</b><span>{p.role}</span>{p.passcode && <small>passcode</small>}
            </button>
          ))}
        </div>
        {pick && (
          <form className="row gap wrap" onSubmit={(e) => { e.preventDefault(); void go(pick, code); }}>
            <Field label={`${pick.name}'s passcode`}><input type="password" autoFocus value={code} onChange={(e) => setCode(e.target.value)} autoComplete="current-password" /></Field>
            <button type="submit" className="primary" disabled={busy || !code}>Sign in</button>
          </form>
        )}
      </div>
    </div>
  );
}

/** Who is signed in: their role, their own passcode, signing out. */
/** A role previewed by an admin: its screens and menus, while the server still answers as the admin. */
export interface ViewAs { key: string; name: string; caps: Cap[]; scope: string[] }
const VIEW_KEY = 'v2.viewAs';
const readViewAs = (): ViewAs | null => { try { const x = localStorage.getItem(VIEW_KEY); return x ? JSON.parse(x) as ViewAs : null; } catch { return null; } };
const writeViewAs = (v: ViewAs | null) => { try { if (v) localStorage.setItem(VIEW_KEY, JSON.stringify(v)); else localStorage.removeItem(VIEW_KEY); } catch { /* the browser keeps nothing */ } };

/** An admin picks a role to see V2 as its members do (PD, 8 Nov 2026: "what does a procurement person see?"). */
function ViewAsPick({ view, setView }: { view: ViewAs | null; setView: (v: ViewAs | null) => void }) {
  const { data } = useData(() => get<{ roles: { key: string; name: string; caps: Cap[]; scope: string[]; state: string }[] }>('/admin/access'), []);
  const roles = (data?.roles ?? []).filter((r) => r.state === 'live' && r.key !== 'agent');
  return (
    <label className="small">See V2 as{' '}
      <select value={view?.key ?? ''} onChange={(e) => { const r = roles.find((x) => x.key === e.target.value); setView(r ? { key: r.key, name: r.name, caps: r.caps, scope: r.scope } : null); }} data-testid="viewas-pick">
        <option value="">yourself</option>
        {roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
      </select>
    </label>
  );
}

function MeMenu({ onOut, view, setView }: { onOut: () => void; view: ViewAs | null; setView: ((v: ViewAs | null) => void) | null }) {
  const { me } = useMe();
  const { act, busy } = useAct();
  const [open, setOpen] = useState(false);
  const [old, setOld] = useState('');
  const [code, setCode] = useState('');
  if (!me) return null;
  return (
    <div className="me">
      <button className="who" onClick={() => setOpen(!open)} title="Your role, your passcode, sign out" data-testid="me"><b>{me.name}</b> <span className="muted">{me.role_name}</span></button>
      {open && (
        <div className="me-pop">
          <div><b>{me.name}</b>, {me.role_name}</div>
          {setView && <ViewAsPick view={view} setView={(v) => { setView(v); setOpen(false); location.hash = '#/home'; }} />}
          <div className="small muted">{me.caps.length} capabilities{me.scope.length ? `, on ${me.scope.join(', ')} only` : ''}. {me.caps.includes('approve.own') ? 'Approves its own work.' : 'Someone else approves what you make.'}</div>
          <form className="formgrid" onSubmit={(e) => { e.preventDefault(); act(() => post('/me/passcode', { old: old || undefined, passcode: code || undefined }), code ? 'Passcode set: sign in with it next time' : 'Passcode cleared').then((r) => { if (r) { setOld(''); setCode(''); onOut(); } }); }}>
            {me.passcode && <Field label="Passcode now"><input type="password" value={old} onChange={(e) => setOld(e.target.value)} autoComplete="current-password" /></Field>}
            <Field label={me.passcode ? 'New passcode (empty clears it)' : 'Set a passcode'} hint="4 or more characters; asked when you sign in"><input type="password" value={code} onChange={(e) => setCode(e.target.value)} autoComplete="new-password" /></Field>
            <button type="submit" className="secondary sm" disabled={busy || (!code && !me.passcode)}>{code ? 'Save passcode' : 'Clear passcode'}</button>
          </form>
          <button className="ghost" onClick={() => act(() => post('/session/end'), 'Signed out').then(() => onOut())} data-testid="sign-out">Sign out</button>
        </div>
      )}
    </div>
  );
}

/** Latest, and New when one is open: what every price-layer change goes into, its check and its publish. */
function VersionBar({ o }: { o: Overview | null }) {
  const { act, busy } = useAct();
  const { can } = useMe();
  if (!o) return <div className="vbar" />;
  const n = o.new;
  return (
    <div className="vbar">
      {o.latest && <VersionTag id={o.latest.id} state="latest" />}
      {n ? (
        <>
          <VersionTag id={n.id} state="new" />
          <span className="vbar-n" data-testid="new-changes">{n.changes} change{n.changes === 1 ? '' : 's'}</span>
          {n.check ? (n.check.fresh ? <Chip tone={n.check.ok ? 'live' : 'error'}>{n.check.ok ? 'check passes' : 'check fails'}</Chip> : <Chip tone="warn">changed since its check</Chip>) : <Chip tone="warn">not checked</Chip>}
          {can('checks.run') && <button className="secondary sm" disabled={busy} onClick={() => act(() => post(`/versions/${encodeURIComponent(n.id)}/check`), 'Checked: see Versions')} data-testid="bar-check">Check</button>}
          <a className="button sm" href={`#/versions/${encodeURIComponent(n.id)}`}>{can('prices.publish') ? 'Review and publish' : 'Review'}</a>
        </>
      ) : <span className="muted">No New open{can('prices.edit') ? ': a change to a cost, the policy or a rule opens one' : ''}</span>}
    </div>
  );
}

/** How many things wait for this person to decide. */
const forMe = (a: ApprovalsData | null) => !a ? 0
  : a.items.filter((x) => x.may_approve || x.may_publish).length + a.masters.filter((r) => r.may_decide).length
  + (a.prices?.may_publish && a.prices.check?.ok && a.prices.check.fresh ? 1 : 0) + (a.erp.may_approve ? a.erp.ready : 0)
  + (a.sets ?? []).filter((x) => x.may_approve || x.may_publish).length;

function App({ onOut, view, setView }: { onOut: () => void; view: ViewAs | null; setView: ((v: ViewAs | null) => void) | null }) {
  const route = useRoute();
  const { can, me } = useMe();
  const pages = PAGES.filter((p) => !p.see || p.see.some(can));
  // the Module Platform became the Catalogue; a viewer lands on the catalogue (PD, 8 Nov 2026)
  // Add new became part of Create (one flow, 8 Nov 2026)
  // Offers became the Finishes tab of Rules (10 Nov 2026), so an old #/offers address lands there
  const key = route[0] === 'platform' ? 'catalogue' : route[0] === 'offers' ? 'rules' : route[0] === 'new' ? 'create' : (route[0] ?? 'home') === 'home' && me?.role === 'viewer' ? 'catalogue' : route[0];
  const page = pages.find((p) => p.key === key) ?? pages[0];
  // the sidebar: Home, then the role's own sections in its order, then everything else it may see, folded
  const sections = sectionsOf(me);
  const placed = new Set(['home']);
  const groups = sections.map((sec) => { const ps = pages.filter((p) => p.sections.includes(sec) && !placed.has(p.key)); ps.forEach((p) => placed.add(p.key)); return { sec, ps }; }).filter((g) => g.ps.length);
  const rest = pages.filter((p) => !placed.has(p.key));
  const [more, setMore] = useState(() => { try { return localStorage.getItem('v2.nav.more') === '1'; } catch { return false; } });
  const flipMore = () => setMore((m) => { try { localStorage.setItem('v2.nav.more', m ? '0' : '1'); } catch { /* the browser keeps nothing */ } return !m; });
  const ov = useData(() => get<Overview>('/overview'), []);
  const ap = useData(() => get<ApprovalsData>('/approvals'), []);
  const o = ov.data;
  const count: Record<string, number | undefined> = {
    items: o?.items, masters: o ? Object.values(o.masters).reduce((a, b) => a + b, 0) : undefined, looks: o?.masters.shade, rules: o?.rules,
  };
  const waiting = forMe(ap.data);
  const body = (() => {
    switch (page.key) {
      case 'home': return <Home pages={pages.filter((p) => p.key !== 'home')} sections={sections} overview={o} waiting={waiting} role={{ key: me?.role ?? 'viewer', name: me?.role_name ?? 'Viewer' }} />;
      case 'items': return <Items sku={route[1]} />;
      case 'configure': return <Configurator sku={route[1]} state={route[2]} />;
      case 'drawings': return <Drawings sku={route[1]} state={route[2]} />;
      case 'create': return <Create tab={route[1]} />;
      case 'catalogue': return <Catalogue path={route[0] === 'catalogue' ? route.slice(1) : []} />;
      case 'analytics': return <Analytics />;
      case 'projects': return <Projects id={route[1]} />;
      case 'checkin': return <Checkin id={route[1]} />;
      case 'accessories': return <Accessories />;
      case 'masters': return <Masters key={route[1] ?? 'shade'} kind={route[1]} code={route[2]} />;
      case 'looks': return <Looks code={route[1]} />;
      case 'costs': return <Costs overview={o} />;
      case 'policy': return <Policy overview={o} />;
      case 'discounts': return <Discounts tab={route[1]} />;
      case 'pricebook': return <Pricebook />;
      case 'trials': return <Trials />;
      case 'models': return <Models3D />;
      case 'rules': return <Rules overview={o} tab={route[0] === 'offers' ? 'finishes' : route[1]} />;
      case 'versions': return <Versions id={route[1]} overview={o} />;
      case 'approvals': return <Approvals />;
      case 'activity': return <Activity />;
      case 'agents': return <Agents run={route[1]} />;
      case 'admin': return <Admin tab={route[1]} />;
    }
  })();
  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="#/home"><span className="brand-mark"><Icon name="logo" size={18} stroke={2} /></span>SKU Creator <span>V2</span></a>
        <VersionBar o={o} />
        <PricesPick />
        <MeMenu onOut={onOut} view={view} setView={setView} />
      </header>
      {view && <div className="viewas" data-testid="viewas">Viewing as <b>{view.name}</b>: the screens and menus as a {view.name} member sees them. The server still answers as you. <button className="ghost sm" onClick={() => setView?.(null)}>Stop</button></div>}
      <ChatDock screen={page.label} />
      <div className="shell">
        <nav className="nav" aria-label="Layers">
          {(() => {
            const one = (p: (typeof pages)[number]) => (
              <a key={p.key} href={`#/${p.key}`} className={p.key === page.key ? 'on' : ''} title={p.what} data-testid={`nav-${p.key}`}>
              <span className="nav-label"><Icon name={PAGE_ICON[p.key] ?? 'more'} size={17} />{p.label}</span>
              {p.key === 'items' && o?.proposals ? <Chip tone="new">{o.proposals}</Chip> : p.key === 'approvals' ? (waiting ? <Chip tone="new">{waiting}</Chip> : null) : count[p.key] != null ? <small>{count[p.key]!.toLocaleString('en-IN')}</small> : null}
            </a>
            );
            return (
              <>
                {pages.filter((p) => p.key === 'home').map(one)}
                {groups.map((g) => (
                  <div key={g.sec} className="nav-sec" data-section={g.sec}>
                    <div className="nav-head" title={SECTIONS[g.sec].what}><i className="nav-dot" style={{ background: SECTIONS[g.sec].accent }} />{SECTIONS[g.sec].label}</div>
                    {g.ps.map(one)}
                  </div>
                ))}
                {rest.length > 0 && (
                  <div className="nav-sec">
                    <button className="nav-head nav-more" onClick={flipMore} aria-expanded={more} data-testid="nav-more">Everything else {more ? '▾' : '▸'} <small>{rest.length}</small></button>
                    {more && rest.map(one)}
                  </div>
                )}
              </>
            );
          })()}
          <p className="nav-foot" title="Each change is checked against its maker's role, and each can be undone.">PD's prototype, on this Mac</p>
        </nav>
        <main className="main"><PageCtx.Provider value={{ icon: PAGE_ICON[page.key] ?? 'more', accent: SECTIONS[page.sections.find((x) => sections.includes(x)) ?? page.sections[0] ?? 'catalogue']?.accent ?? '#284180' }}>{ov.error ? <div className="errorline">{ov.error}</div> : <Suspense fallback={<Loading />}>{body}</Suspense>}</PageCtx.Provider></main>
      </div>
    </div>
  );
}

function Root() {
  const [n, setN] = useState(0);
  const [view, setView] = useState<ViewAs | null>(readViewAs);
  const again = () => setN((x) => x + 1);
  useEffect(() => onSignedOut(again), []);
  const { data, error } = useData(() => get<{ me: Me | null; people?: SignInPerson[] }>('/me'), [n]);
  if (error) return <div className="signin"><div className="errorline">{error}</div></div>;
  if (!data) return null;
  if (!data.me) return <SignIn people={data.people ?? []} onIn={again} />;
  // an admin previewing a role sees its screens and menus; the server still answers as them
  const real = data.me, may = real.caps.includes('people.manage') || real.caps.includes('roles.manage');
  const shown = may && view ? { ...real, role: view.key, role_name: view.name, caps: view.caps, scope: view.scope } : real;
  return <MeProvider value={shown}><App onOut={again} key={`${real.name}|${shown.role}`} view={may ? view : null} setView={may ? (v) => { writeViewAs(v); setView(v); } : null} /></MeProvider>;
}

createRoot(document.getElementById('root')!).render(<ToastProvider><Root /></ToastProvider>);
