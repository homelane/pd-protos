import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './app';
import { SignInDialog } from './components/SignInDialog';
import { TeamDialog } from './components/TeamDialog';
import { CommandPalette } from './components/CommandPalette';
import { api, type Pipeline } from './lib/api';
import { BASE, LOOK, PRICING_LABEL } from './lib/look';
import { MetaProvider, useMeta } from './lib/meta';
import { BulkBar } from './catalogue/BulkBar';
import { CatalogueMain, CatalogueProvider, useCatalogue } from './catalogue/context';
import { Chat } from './pages/Chat';
import { Editor } from './pages/Editor';
import { Insights } from './pages/Insights';
import { Prices } from './pages/Prices';
import { Store } from './pages/Store';
import { Storefront } from './pages/Storefront';
import { Standards } from './pages/Standards';
import { KitchenStyles } from './pages/KitchenStyles';
import { Modules } from './pages/Modules';
import { Parts } from './pages/Parts';
import { Products } from './pages/Products';
import { Workbench } from './pages/Workbench';
import './styles.css';

/** Who is working and as what, in one chip: the name (or sign-in), Maker or Checker, and the Category team. */
function UserChip() {
  const { rawActor, setActor, isChecker, canSelfApprove, mode, setMode, auth, reloadAuth, notify } = useApp();
  const [open, setOpen] = useState(false);
  const [showSignIn, setShowSignIn] = useState(false);
  const [showTeam, setShowTeam] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', off); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', off); document.removeEventListener('keydown', esc); };
  }, [open]);
  const checker = isChecker(), checking = checker && mode === 'checker';
  const name = auth?.required ? auth.name : rawActor.trim();
  const initials = (name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <span className="user" ref={box}>
      <button className={`user-chip ${checking ? 'checker' : ''} ${name ? '' : 'nameless'}`} onClick={() => setOpen(!open)} aria-expanded={open}
        title={name ? `Working as ${name}, as ${checking ? 'Checker' : 'Maker'}` : 'Say who you are: your changes carry your name'}>
        <span className="user-av" aria-hidden="true">{initials}</span>
        <span className="user-nm">{name || 'Your name'}</span>
        <span className="user-role">{checking ? 'Checker' : 'Maker'}</span>
      </button>
      {open && (
        <div className="menu user-menu" role="menu">
          {auth?.required
            ? (auth.name
              ? <div className="menu-row">Signed in as <b>{auth.name}</b><button className="link-btn small" onClick={() => void api.signOut().then(reloadAuth).catch((e) => notify((e as Error).message, 'error'))}>Sign out</button></div>
              : <button className="btn small" onClick={() => { setOpen(false); setShowSignIn(true); }}>Sign in to make changes</button>)
            : <label className="menu-field">Working as<input autoFocus={!name} value={rawActor} placeholder="your name" onChange={(e) => setActor(e.target.value)} /></label>}
          <div className="menu-label">Your role</div>
          {/* one hat at a time: make as Maker, check as Checker (checking needs someone on the Category team) */}
          <div className="seg" role="group" aria-label="Your role">
            <button className={!checking ? 'on' : ''} aria-pressed={!checking} onClick={() => setMode('maker')} title="Make and change SKUs, and send them for Category check">Maker</button>
            <button className={checking ? 'on' : ''} aria-pressed={checking} onClick={() => { if (checker) setMode('checker'); else { setOpen(false); setShowTeam(true); } }}
              title={checker ? `Check versions and approve them into the live catalogue${canSelfApprove() ? ', your own changes too (recorded as approving your own change)' : ''}` : 'Checking is for the Category team: pick who you are checking as'}>Checker</button>
          </div>
          <p className="menu-note">{checking ? 'You check versions and approve them into the live catalogue.' : 'You make and change SKUs and send them for the Category check.'}</p>
          <button className="menu-item" onClick={() => { setOpen(false); setShowTeam(true); }}>The Category team…</button>
        </div>
      )}
      {showTeam && <TeamDialog onClose={() => setShowTeam(false)} />}
      {showSignIn && <SignInDialog onClose={() => setShowSignIn(false)} />}
    </span>
  );
}

/** The two sources SKUs are made from, out of the way of the everyday tabs. */
function SourcesMenu() {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const open = !!at, setOpen = (o: boolean) => setAt(o && box.current ? (({ left, bottom }) => ({ left, top: bottom + 6 }))(box.current.getBoundingClientRect()) : null);
  const loc = useLocation(), box = useRef<HTMLSpanElement>(null);
  useEffect(() => { setAt(null); }, [loc.pathname]);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', off); return () => document.removeEventListener('mousedown', off);
  }, [open]);
  const on = loc.pathname.startsWith('/templates') || loc.pathname.startsWith('/store');
  return (
    <span className="nav-more" ref={box}>
      <button className={`nav-tab ${on ? 'active' : ''}`} onClick={() => setOpen(!open)} aria-expanded={open} title="Where SKUs are made from: not live">Sources ▾</button>
      {open && (
        <div className="menu nav-menu" role="menu" style={at ?? undefined}>   {/* fixed: the tab row scrolls, and would clip it */}
          <NavLink to="/templates" className="menu-item" title="The design platform's module definitions: where made-to-measure SKUs start. Not live.">Templates<span>the design platform's modules</span></NavLink>
          <NavLink to="/store" className="menu-item" title="The HomeLane Store's Spacecraft collection: where ready-made SKUs are made from in bulk. Not live.">HomeLane Store<span>ready-made pieces, in bulk</span></NavLink>
        </div>
      )}
    </span>
  );
}

function TopBar() {
  const meta = useMeta();
  const { rawActor, isChecker, team, mode } = useApp();
  const { askOpen, setAskOpen } = useCatalogue();
  const loc = useLocation();
  const [pipe, setPipe] = useState<Pipeline | null>(null);
  const [finding, setFinding] = useState(false);
  // counts follow the page and the person working
  useEffect(() => {
    const t = setTimeout(() => { api.pipeline().then(setPipe).catch(() => setPipe(null)); }, 250);
    return () => clearTimeout(t);
  }, [loc.pathname, rawActor, team]);
  // ⌘K (Ctrl+K), or / outside a field, opens the search
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null, typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setFinding((f) => !f); }
      else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); setFinding(true); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  const checking = isChecker() && mode === 'checker';
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <header className="topbar">
      <NavLink to="/" className="brand" style={{ textDecoration: 'none' }}>
        <img src="/logo.svg" alt="HomeLane" />
        <span className="divider" />
        <span className="app">SKU Creator</span>
      </NavLink>
      <nav className="nav" aria-label="Sections">
        {/* making: what is in progress, and making something new */}
        <NavLink to="/" end className="nav-tab" title="Drafts and SKUs waiting for a check">
          In progress
          {pipe && (checking && pipe.to_check
            ? <span className="nav-count alert" title="Waiting for your Category check">{pipe.to_check} to check</span>
            : <span className="nav-count">{pipe.drafts + pipe.in_check}</span>)}
        </NavLink>
        <NavLink to="/create" className="nav-tab" title="Make a new SKU with Claude or a form">Create</NavLink>
        <span className="nav-sep" aria-hidden="true" />
        {/* the catalogue: the live SKUs, as a shop, and what they are made of */}
        <NavLink to="/live" className="nav-tab nav-live" title="Every live SKU by category and group: how much each is used, its parts and hardware in 3D, its swaps, and switching it">
          <span className="live-mark" aria-hidden="true" />Catalogue{pipe && <span className="nav-count">{pipe.live}</span>}
        </NavLink>
        <NavLink to="/shop" className="nav-tab" title="Every live SKU as a shop for HomeLane's teams: its photo, 3D, offer price and why it costs what it does">Storefront</NavLink>
        <NavLink to="/styles" className="nav-tab" title="Which shade goes where in a kitchen or a wardrobe, from HomeLane designs: SpaceCraft paints by the approved ones">Styles</NavLink>
        <NavLink to="/parts" className="nav-tab" title="What the catalogue is made of: hardware, boards, finishes, glass, profiles and the Core Finish Sheet's shades">Parts</NavLink>
        <span className="nav-sep" aria-hidden="true" />
        {/* the rules it keeps to, its prices, and what the system raises */}
        <NavLink to="/standards" className="nav-tab" title="The standards on record, the must-haves and good-to-haves they set, and every live SKU against them">Standards</NavLink>
        <NavLink to="/prices" className="nav-tab" title="Price lists by city and date: surcharges and a SKU's own price, approved by a price owner">Prices</NavLink>
        <NavLink to="/insights" className="nav-tab" title="What the system raises for the team, coverage of a home, what to build next, and the switches">Insights</NavLink>
        <SourcesMenu />
      </nav>
      <span className="spacer" />
      <button className="find-btn" onClick={() => setFinding(true)} title="Find a SKU, a page or something to do; or ask a question">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m20 20-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        <span className="find-txt">Search</span><kbd>{mac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      {/* Claude's state rides on the Ask button: a green dot when it is on, "off" when not */}
      <button className={`ask-btn ${askOpen ? 'on' : ''}`} onClick={() => setAskOpen(!askOpen)}
        title={`Ask the catalogue: Claude, on the catalogue's data: ask about anything, see a part in 3D, propose a switch. ${meta.ai.enabled ? `Claude is on: ${meta.ai.model_label ?? meta.ai.model}${meta.ai.reason ? ` · ${meta.ai.reason}` : ''}` : meta.ai.reason}`}>
        <span className={`ai-dot ${meta.ai.enabled ? 'on' : ''}`} aria-hidden="true" />Ask{!meta.ai.enabled && <span className="ai-off"> · off</span>}
      </button>
      <UserChip />
      {finding && <CommandPalette onClose={() => setFinding(false)} />}
    </header>
  );
}

/** Look only (lib/look.ts): the four screens to browse, the search, and which release and prices it shows. */
function LookBar() {
  const [rel, setRel] = useState<number | null>(null);
  const [live, setLive] = useState<number | null>(null);
  const [finding, setFinding] = useState(false);
  useEffect(() => {
    api.catalogueSync().then((s) => setRel(s.last_release?.no ?? null)).catch(() => undefined);
    api.pipeline().then((p) => setLive(p.live)).catch(() => undefined);
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null, typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setFinding((f) => !f); }
      else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); setFinding(true); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <header className="topbar">
      <NavLink to="/live" className="brand" style={{ textDecoration: 'none' }}>
        <img src={`${BASE}/logo.svg`} alt="HomeLane" />
        <span className="divider" />
        <span className="app">Catalogue</span>
      </NavLink>
      <nav className="nav" aria-label="Sections">
        <NavLink to="/live" className="nav-tab nav-live" title="Every live SKU by category and group"><span className="live-mark" aria-hidden="true" />Catalogue{live != null && <span className="nav-count">{live}</span>}</NavLink>
        <NavLink to="/shop" className="nav-tab" title="Every live SKU as a shop: its photo, 3D and offer price">Storefront</NavLink>
        <NavLink to="/styles" className="nav-tab" title="Which shade goes where in a kitchen, a wardrobe or a TV unit">Styles</NavLink>
        <NavLink to="/parts" className="nav-tab" title="What the catalogue is made of: hardware, handles, boards, finishes, glass and the Core Finish Sheet's shades">Parts</NavLink>
      </nav>
      <span className="spacer" />
      <button className="find-btn" onClick={() => setFinding(true)} title="Find a SKU or a page">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" /><path d="m20 20-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        <span className="find-txt">Search</span><kbd>{mac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      <span className="look-chip" title={`The catalogue as at SpaceCraft's release ${rel ?? ''}, to look at: nothing here can be changed. Prices are ${PRICING_LABEL}: PD's prototype prices, not HomeLane's.`}>
        Look only{rel != null ? ` · release ${rel}` : ''} · {PRICING_LABEL}</span>
      <a className="link-btn small" href="/editor.html" title="Back to SpaceCraft">SpaceCraft</a>
      {finding && <CommandPalette onClose={() => setFinding(false)} />}
    </header>
  );
}

function App() {
  return (
    <AppProvider>
      <MetaProvider>
        <CatalogueProvider>
        {LOOK ? <LookBar /> : <TopBar />}
        <CatalogueMain>
        {LOOK ? (
        <Routes>
          <Route path="/live" element={<Products />} />
          <Route path="/shop" element={<Storefront />} />
          <Route path="/styles" element={<KitchenStyles />} />
          <Route path="/parts" element={<Parts />} />
          <Route path="*" element={<Navigate to="/live" replace />} />
        </Routes>
        ) : (
        <Routes>
          <Route path="/" element={<Workbench />} />
          <Route path="/sku/:id" element={<Editor />} />
          <Route path="/live" element={<Products />} />
          <Route path="/parts" element={<Parts />} />
          <Route path="/styles" element={<KitchenStyles />} />
          <Route path="/insights" element={<Insights />} />
          <Route path="/standards" element={<Standards />} />
          <Route path="/prices" element={<Prices />} />
          <Route path="/store" element={<Store />} />
          <Route path="/shop" element={<Storefront />} />
          <Route path="/finishes" element={<Navigate to="/parts?tab=shade" replace />} />
          <Route path="/next" element={<Navigate to="/insights?tab=next" replace />} />
          <Route path="/control" element={<Navigate to="/insights" replace />} />
          <Route path="/templates" element={<Modules />} />
          <Route path="/create" element={<Chat />} />
          <Route path="/create/:id" element={<Chat />} />
          {/* the old names */}
          <Route path="/catalogue" element={<Navigate to="/live" replace />} />
          <Route path="/modules" element={<Navigate to={`/templates${window.location.search}`} replace />} />
        </Routes>
        )}
        </CatalogueMain>
        {!LOOK && <BulkBar />}
        </CatalogueProvider>
      </MetaProvider>
    </AppProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter basename={BASE || undefined}><App /></BrowserRouter>
  </React.StrictMode>,
);
