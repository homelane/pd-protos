import { useState, useMemo, useEffect, Fragment } from 'react'
import { initDb, modelToday, personaOptions, connectLedger, LEDGER } from './lib/api.js'
import { useHashRoute, go } from './lib/router.js'
import { scopeFor, effectiveScope, crumbsFor, useNarrow } from './lib/scope.js'
import { DemoBar } from './components/DemoBar.jsx'
import { JustHappened } from './components/JustHappened.jsx'
import { AppShell } from './components/AppShell.jsx'
import { CommandPalette } from './components/CommandPalette.jsx'
import { Overview } from './views/Overview.jsx'
import { Analysis } from './views/Analysis.jsx'
import { Prediction } from './views/Prediction.jsx'
import { Homes } from './views/Homes.jsx'
import { Attention } from './views/Attention.jsx'
import { Planning } from './views/Planning.jsx'
import { Flow } from './views/Flow.jsx'
import { Learning } from './views/Learning.jsx'
import { Queue } from './views/Queue.jsx'
import { Profile } from './views/Profile.jsx'
import { Ask } from './views/Ask.jsx'
import { Team } from './views/Team.jsx'
import { BrandGate } from './components/BrandGate.jsx'

// The OMS. The prototype strip above it stands in for login and device; it is
// not part of the product. Intelligence is one section among the role's own.
export default function App() {
  useMemo(() => initDb(), [])
  // the ledger service: when it runs, its live events join the book and every action goes through it
  const [ledgerTick, setLedgerTick] = useState(0)
  useEffect(() => {
    connectLedger(() => setLedgerTick((t) => t + 1)).then(() => setLedgerTick((t) => t + 1))
  }, [])
  // the sandbox's clock can move; the day follows it
  const todayDate = useMemo(() => modelToday(), [ledgerTick])
  // a link can open Roster already in a brand and as a role: ?brand=homelane&as=control_tower
  const linked = useMemo(() => new URLSearchParams(window.location.search), [])
  const [brand, setBrandChoice] = useState(() => {
    if (linked.get('brand')) return linked.get('brand')
    try {
      return sessionStorage.getItem('oms.brand') || null
    } catch (e) {
      return null
    }
  })
  const chooseBrand = (b) => {
    try {
      if (b) sessionStorage.setItem('oms.brand', b)
      else sessionStorage.removeItem('oms.brand')
    } catch (e) {}
    setBrandChoice(b)
    setPersona('leadership')
    go('#/overview')
  }
  // Field roles (project manager, installation manager, site inspector, measurement executive) work in InsitePro, not here.
  const options = useMemo(
    () =>
      personaOptions(brand).filter((o) => !/^(project_manager|installation_manager|site_inspector|measurement_executive):/.test(o.value)),
    [brand, ledgerTick]
  )
  const route = useHashRoute()
  const [persona, setPersona] = useState(() => linked.get('as') || 'leadership')
  const scope = useMemo(() => scopeFor(persona, brand), [persona, brand])
  const eff = useMemo(() => effectiveScope(scope, route), [scope, route])
  const [device, setDevice] = useState('laptop')
  const narrow = useNarrow(device)
  const [collapsed, setCollapsed] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [palette, setPalette] = useState(false)
  const [orderInfo, setOrderInfo] = useState(null)
  const changePersona = (p) => {
    const s = scopeFor(p, brand)
    setPersona(p)
    setOrderInfo(null)
    go(s.landing)
  }
  useEffect(() => {
    if (
      route.path === 'today' ||
      route.path === 'home' ||
      !['overview', 'analysis', 'prediction', 'planning', 'flow', 'learning', 'team', 'homes', 'attention', 'queue', 'order', 'ask'].includes(
        route.path
      )
    )
      go(scope.landing)
    else if (!scope.nav.includes(route.path) && route.path !== 'order') go(scope.landing)
  }, [route.path, scope.landing])
  useEffect(() => {
    document.documentElement.dataset.brand = brand || 'homelane'
  }, [brand])
  useEffect(() => {
    setDrawer(false)
    window.scrollTo(0, 0)
  }, [window.location.hash])
  useEffect(() => {
    setDrawer(false)
  }, [narrow])
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette((p) => !p)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const crumbs = crumbsFor(scope, route, orderInfo && route.path === 'order' && orderInfo.id === route.id ? orderInfo : null)
  const note = {
    leadership: 'Every city, every brand. A summary, then distillation.',
    city_head: 'One city, every home in it.',
    order_desk: 'Every order. Sees money in full.',
    designer: 'Own homes. Sees own tranches, not totals.',
    community_manager: 'Own homes, design chapter.',
    planner: 'Factory view.',
    project_manager: 'Own homes, on a phone. Sees gates, not amounts.',
    install_qc: 'Own homes, installation only.',
  }[scope.personaId]
  const ledgerNote = LEDGER.sandbox
    ? LEDGER.online
      ? `Sandbox · today ${LEDGER.today} · ${LEDGER.applied} events`
      : 'Sandbox ledger not running · start it with npm run sandbox in the server folder'
    : LEDGER.online
      ? `Ledger connected · ${LEDGER.applied} live events`
      : LEDGER.mode === 'snapshot'
        ? `Ledger not running · the test set as bundled`
        : 'Ledger offline · local data'
  if (!brand) return <BrandGate onPick={chooseBrand} />
  return (
    <div className={`stage stage--${device}`}>
      <DemoBar
        persona={persona}
        onPersona={changePersona}
        device={device}
        onDevice={setDevice}
        options={options}
        note={`${note || ''} · ${ledgerNote}`}
        brand={brand}
        onSwitchBrand={() => chooseBrand(null)}
      />
      <JustHappened />
      <AppShell
        brand={brand}
        onSwitchBrand={() => chooseBrand(null)}
        scope={eff}
        route={route}
        crumbs={crumbs}
        collapsed={collapsed}
        narrow={narrow}
        onToggle={() => (narrow ? setDrawer((d) => !d) : setCollapsed((c) => !c))}
        drawer={drawer}
        onDrawer={setDrawer}
        todayDate={todayDate}
        onPalette={() => setPalette(true)}>
        <Fragment key={ledgerTick}>
          {route.path === 'overview' && <Overview scope={eff} query={route.query} />}
          {route.path === 'analysis' && <Analysis scope={eff} query={route.query} />}
          {route.path === 'prediction' && <Prediction scope={eff} query={route.query} />}
          {route.path === 'homes' && <Homes scope={eff} query={route.query} narrow={narrow} />}
          {route.path === 'attention' && <Attention scope={eff} query={route.query} />}
          {route.path === 'queue' && <Queue scope={eff} todayDate={todayDate} narrow={narrow} />}
          {route.path === 'order' && (
            <Profile id={route.id} todayDate={todayDate} onInfo={setOrderInfo} scope={eff} narrow={narrow} query={route.query} />
          )}
          {route.path === 'planning' && <Planning scope={eff} query={route.query} />}
          {route.path === 'flow' && <Flow scope={eff} query={route.query} />}
          {route.path === 'learning' && <Learning scope={eff} query={route.query} />}
          {route.path === 'team' && <Team scope={eff} query={route.query} />}
          {route.path === 'ask' && <Ask scope={eff} todayDate={todayDate} narrow={narrow} query={route.query} />}
        </Fragment>
        <CommandPalette open={palette} onClose={() => setPalette(false)} scope={eff} />
      </AppShell>
    </div>
  )
}
