import { useRoute, usePref, href } from './lib.js';
import { AppCtx } from './context.js';
import Home from './views/Home.jsx';
import Customer from './views/Customer.jsx';
import PlanView from './views/PlanView.jsx';
import Compare from './views/Compare.jsx';
import CustomerPrint from './views/CustomerPrint.jsx';
import Assumptions from './views/Assumptions.jsx';
import SavedPlans from './views/SavedPlans.jsx';

export const ROLES = [
  { id: 'designer', label: 'Designer', hint: 'Before booking: dates to hit, compare options' },
  { id: 'planner', label: 'Planner', hint: 'After booking: the task plan' },
  { id: 'customer', label: 'Customer', hint: 'The printable timeline for the customer' },
];

export default function App() {
  const route = useRoute();
  const [role, setRole] = usePref('role', 'designer');
  const [asOf, setAsOf] = usePref('asOf', '');
  const [p0, p1, p2, p3] = route.parts;

  let view;
  if (!p0) view = <Home />;
  else if (p0 === 'customer' && p1 && p2 === 'plan' && p3) view = <PlanView key={`${p3}|${route.query.saved ?? ''}`} customerId={p1} quoteUuid={p3} query={route.query} />;
  else if (p0 === 'customer' && p1 && p2 === 'compare') view = <Compare key={`${p1}|${route.query.q ?? ''}`} customerId={p1} query={route.query} />;
  else if (p0 === 'customer' && p1) view = <Customer key={p1} customerId={p1} query={route.query} />;
  else if (p0 === 'print' && p1) view = <CustomerPrint key={`${p1}|${route.query.moveIn ?? ''}|${route.query.saved ?? ''}`} quoteUuid={p1} query={route.query} />;
  else if (p0 === 'assumptions') view = <Assumptions />;
  else if (p0 === 'plans') view = <SavedPlans />;
  else view = <div className="page"><div className="empty">That page doesn't exist. <a href="#/">Find a customer</a></div></div>;

  const active = p0 === 'plans' ? 'plans' : p0 === 'assumptions' ? 'assumptions' : 'customers';
  return (
    <AppCtx.Provider value={{ role, setRole, asOf: asOf || null, setAsOf }}>
      <header className="topbar">
        <a className="brand" href="#/" aria-label="Home timeline: home">
          <img src="/HomeLane_Logo_Primary_FullColor.svg" alt="HomeLane" />
          <span className="app-name">Home Timeline</span>
        </a>
        <nav aria-label="Main">
          <a href={href('/')} className={active === 'customers' ? 'active' : ''}>Customers</a>
          <a href={href('/plans')} className={active === 'plans' ? 'active' : ''}>Saved plans</a>
          <a href={href('/assumptions')} className={active === 'assumptions' ? 'active' : ''}>Assumptions</a>
        </nav>
        <div className="spacer" />
        <div className="seg" role="group" aria-label="View as">
          {ROLES.map((r) => (
            <button key={r.id} type="button" aria-pressed={role === r.id} title={r.hint} onClick={() => setRole(r.id)}>{r.label}</button>
          ))}
        </div>
        <div className="asof">
          <label htmlFor="asof">Plan as of</label>
          <input id="asof" type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} title="Leave empty to plan from today" />
          {asOf && <button type="button" className="btn quiet sm" onClick={() => setAsOf('')}>Today</button>}
        </div>
      </header>
      {view}
    </AppCtx.Provider>
  );
}
