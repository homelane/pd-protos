import { SOURCE_LABEL } from './lib.js';

export const TIER_TEXT = {
  A: '45-day guarantee',
  B: '45 + 10 day guarantee',
  C: 'Estimated timeline',
};

export function Tier({ tier, long = false }) {
  return (
    <span className="row" style={{ gap: 6, display: 'inline-flex' }}>
      <span className={`tier ${tier}`} title={`Type ${tier}: ${TIER_TEXT[tier]}`}>{tier}</span>
      {long && <span className="small">{TIER_TEXT[tier]}</span>}
    </span>
  );
}

export function Source({ source }) {
  if (!source) return null;
  return <span className={`src ${source}`}>{SOURCE_LABEL[source] ?? source}</span>;
}

export function Pill({ kind = '', children, title }) {
  return <span className={`pill ${kind}`} title={title}>{children}</span>;
}

export function Icon({ name, size = 16 }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', className: 'icon', 'aria-hidden': true };
  switch (name) {
    case 'check': return <svg {...p}><path d="M20 6 9 17l-5-5" /></svg>;
    case 'alert': return <svg {...p}><path d="M12 9v4M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></svg>;
    case 'clock': return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 3" /></svg>;
    case 'chev': return <svg {...p}><path d="m9 18 6-6-6-6" /></svg>;
    case 'upload': return <svg {...p}><path d="M12 16V4M6 10l6-6 6 6" /><path d="M4 20h16" /></svg>;
    case 'print': return <svg {...p}><path d="M6 9V3h12v6" /><rect x="6" y="14" width="12" height="7" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /></svg>;
    case 'save': return <svg {...p}><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><path d="M17 21v-8H7v8M7 3v5h8" /></svg>;
    case 'search': return <svg {...p}><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>;
    case 'user': return <svg {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>;
    case 'refresh': return <svg {...p}><path d="M21 12a9 9 0 1 1-3-6.7L21 8" /><path d="M21 3v5h-5" /></svg>;
    case 'rupee': return <svg {...p}><path d="M6 3h12M6 8h12M6 13l8.5 8M6 13h3a5 5 0 0 0 0-10" /></svg>;
    default: return null;
  }
}

export function Status({ done, late, tight }) {
  if (done) return <Pill kind="done"><Icon name="check" size={12} />Done</Pill>;
  if (late) return <Pill kind="risk"><Icon name="alert" size={12} />Late</Pill>;
  if (tight) return <Pill kind="warn"><Icon name="clock" size={12} />Tight</Pill>;
  return <Pill kind="royal">On track</Pill>;
}

export function Loading({ lines = 3 }) {
  return (
    <div className="stack" aria-busy="true" aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => <div key={i} className="skeleton" style={{ height: i === 0 ? 72 : 44 }} />)}
    </div>
  );
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return <div className="error" role="alert">{error.message || String(error)}</div>;
}
