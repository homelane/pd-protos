import { NAV_ITEMS } from '../lib/scope.js'
import { fmtDayYear } from '../lib/format.js'

const LOGOS = {
  homelane: { src: '/brand/HomeLane_Logo_Primary_FullColor.svg', name: 'HomeLane' },
  designcafe: { src: '/brand/DesignCafe_Logo_FullColor.svg', name: 'DesignCafe' },
}
export const BRAND_LOGOS = LOGOS

// The shell: sidebar on desktop (brand, sections, who you are), a drawer on a
// phone; a top bar with where you are, search and today. Role switching is
// not here: it lives in the prototype strip above the app.
export function AppShell({
  brand,
  onSwitchBrand,
  scope,
  route,
  crumbs,
  collapsed,
  narrow,
  onToggle,
  drawer,
  onDrawer,
  todayDate,
  onPalette,
  children,
}) {
  const b = LOGOS[brand] || LOGOS.homelane
  return (
    <div
      className={`shell ${collapsed && !narrow ? 'shell--collapsed' : ''} ${drawer ? 'shell--drawer' : ''} ${narrow ? 'shell--narrow' : ''}`}>
      <aside className="side" aria-label="Sections">
        <div className="side__brand">
          <img className={`side__logo ${brand === 'designcafe' ? 'side__logo--dc' : ''}`} src={b.src} alt={b.name} />
          <span className="side__mark">{b.name.slice(0, 2)}</span>
        </div>
        <nav className="side__nav">
          {scope.nav.map((k) => {
            const item = NAV_ITEMS[k]
            if (!item) return null
            const active = route.path === k || (k === 'homes' && route.path === 'order')
            return (
              <a
                key={k}
                href={item.href}
                className={`${active ? 'is-active' : ''} ${k === 'ask' ? 'side__intel' : ''}`}
                onClick={() => onDrawer(false)}
                title={item.label}>
                <span className="side__icon">{item.icon}</span>
                <span className="side__label">{item.label}</span>
              </a>
            )
          })}
        </nav>
        <div className="side__foot">
          <span className="side__avatar">{(scope.label || '').slice(0, 1)}</span>
          <span className="side__who">
            <b>{scope.label}</b>
            <small>
              {scope.personaId.replace('_', ' ')}
              {scope.cities && scope.personaId !== 'city_head' ? ` · ${scope.cities[0]}` : ''}
            </small>
            <button type="button" className="side__switch" onClick={onSwitchBrand}>
              Switch brand
            </button>
          </span>
        </div>
      </aside>
      {drawer && <div className="scrim" onClick={() => onDrawer(false)} />}
      <div className="main">
        <header className="topbar">
          <button className="iconbtn" onClick={onToggle} aria-label="Toggle navigation">
            <span className="burger" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          </button>
          <span className="wordmark">
            <span className="wordmark__mark" aria-hidden="true">
              ▣
            </span>
            Roster
          </span>
          <nav className="crumbs" aria-label="Where you are">
            {crumbs.map((c, i) => (
              <span key={i} className="crumbs__item">
                {i > 0 && (
                  <span className="crumbs__sep" aria-hidden="true">
                    ›
                  </span>
                )}
                {i < crumbs.length - 1 ? <a href={c.href}>{c.label}</a> : <b aria-current="page">{c.label}</b>}
              </span>
            ))}
          </nav>
          <span className="spacer" />
          <button className="palette-btn" onClick={onPalette} aria-label="Search (Cmd K)">
            <span className="palette-btn__txt">Search</span>
            <kbd>⌘K</kbd>
          </button>
          <span className="topbar__date">
            <span className="eyebrow">Today</span> <b className="num">{fmtDayYear(todayDate)}</b>
          </span>
        </header>
        <main className="content">{children}</main>
      </div>
    </div>
  )
}
