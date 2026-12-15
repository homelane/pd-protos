import { useEffect, useMemo, useState } from 'react';
import { blend, ladder, nextStep, type FlowRules, type PageCtx, type PersonaRules, type Profile } from '../../lib/engine';
import { clearProfile, hasAnswers, updateProfile, useProfile } from '../../lib/profile';
import { track } from '../../lib/track';
import personaRules from '../../lib/rules/persona.json';
import flowRules from '../../lib/rules/flow.json';

const TIER = { essential: 'Essential', comfort: 'Comfort', luxury: 'Luxury' } as const;
const month = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const DEEP_KINDS = new Set(['cost', 'guide']);

/** What we know, in the customer's words. */
function known(p: Profile): string[] {
  const a = p.answers, out: string[] = [];
  if (a.bhk) out.push(`${a.bhk === 4 ? '4+' : a.bhk}BHK`);
  const yes = Object.values(a.picks ?? {}).filter((x) => x.vote === 'yes');
  const tier = a.purpose ?? (yes.length ? (['luxury', 'comfort', 'essential'] as const).find((t) => yes.filter((x) => x.tier === t).length * 2 >= yes.length) : undefined);
  if (tier) out.push(`${TIER[tier]} tier`);
  if (a.rooms) {
    const r = a.rooms;
    const parts = [r.kitchen && 'kitchen', r.wardrobes && `${r.wardrobes} wardrobe${r.wardrobes > 1 ? 's' : ''}`, r.living && 'living', r.vanities && `${r.vanities} vanit${r.vanities > 1 ? 'ies' : 'y'}`].filter(Boolean) as string[];
    if (parts.length) out.push(parts.length === 1 && r.kitchen ? 'Kitchen only' : parts.join(', ').replace(/^./, (c) => c.toUpperCase()));
  }
  if (a.moveIn) out.push(a.moveIn === 'asap' ? 'Moving in as soon as possible' : `Move in ${month(a.moveIn)}`);
  if (a.keys) out.push(a.keys === 'have' ? 'Keys in hand' : `Keys ${day(a.keys)}`);
  if (a.ready && Object.keys(a.ready).length) out.push(`Home readiness: ${Object.values(a.ready).filter((v) => v === 'yes').length} of 9 ready`);
  if (p.seen.visit && a.visit) out.push(`${a.visit.mode === 'studio' ? 'Studio visit' : 'Video session'} ${day(a.visit.day)}, ${a.visit.time}`);
  else if (a.visitBy) out.push(`Studio visit by ${day(a.visitBy)}`);
  if (p.seen.phone) out.push('Number shared');
  return out;
}

// Site shell: notes which pages are read (for the persona blend), how far, and
// shows "your home so far" with one next step and "Clear my answers".
export default function HomeSoFar({ page }: { page: PageCtx }) {
  const p = useProfile();
  const [open, setOpen] = useState(false);
  const [min, setMin] = useState(false);

  useEffect(() => {
    try { setMin(sessionStorage.getItem('hl-sofar-min') === '1'); } catch {}
    updateProfile((x) => { x.seen.paths = { ...x.seen.paths, [page.path]: page.kind }; });
    track('page_view', { kind: page.kind });
    const marks = [25, 50, 75, 100], hit = new Set<number>();
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      const pct = max > 0 ? (scrollY / max) * 100 : 100;
      for (const m of marks) if (pct >= m - 2 && !hit.has(m)) {
        hit.add(m);
        track('scroll', { depth: m });
        if (m === 100 && DEEP_KINDS.has(page.kind)) updateProfile((x) => { if (!x.seen.deep.includes(page.path)) x.seen.deep = [...x.seen.deep, page.path]; });
      }
    };
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, []);

  const view = useMemo(() => {
    if (!p) return null;
    const b = blend(p, personaRules as PersonaRules);
    return { items: known(p), level: ladder(p), next: nextStep(p, b, page, flowRules as FlowRules) };
  }, [p]);

  const visible = Boolean(p && view && hasAnswers(p) && view.items.length);
  useEffect(() => { document.body.classList.toggle('has-sofar', visible && !min); }, [visible, min]);
  if (!p || !view || !visible) return null;

  const minimise = (v: boolean) => { setMin(v); try { sessionStorage.setItem('hl-sofar-min', v ? '1' : '0'); } catch {} };
  const clear = async () => {
    if (!confirm('Clear your answers, and the number you shared, from this device?')) return;
    clearProfile();
    try { await fetch('/api/gate/status', { method: 'DELETE' }); } catch {}
    track('clear');
    setOpen(false);
  };

  if (min) {
    return (
      <button type="button" className="sofar-pill" onClick={() => minimise(false)} aria-label="Show your home so far">
        Your home so far · {view.items.length}
      </button>
    );
  }

  return (
    <aside className={`sofar${open ? ' open' : ''}`} aria-label="Your home so far">
      <div className="sofar-row">
        <button type="button" className="sofar-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="sofar-title">Your home so far</span>
          <span className="sofar-summary">{view.items.slice(0, 3).join(' · ')}</span>
        </button>
        {view.next && (
          <a className="btn btn-primary sofar-go" href={view.next.href} onClick={() => track('next_step', { action: 'clicked', id: view.next!.rung.id, slot: 'sofar' })}>
            {view.next.label}
          </a>
        )}
        <button type="button" className="sofar-x" onClick={() => minimise(true)} aria-label="Minimise">×</button>
      </div>
      <div className="sofar-foot">
        <span>Kept on this device so you never answer twice.</span>
        <button type="button" className="sofar-clear" onClick={clear}>Clear my answers</button>
      </div>
      {open && (
        <div className="sofar-body">
          <div className="sofar-progress" aria-label={`Step ${view.level} of 6`}>
            {[1, 2, 3, 4, 5, 6].map((n) => <span key={n} data-on={n <= view.level} />)}
          </div>
          <ul>{view.items.map((i) => <li key={i}>{i}</li>)}</ul>
          {view.next && <p className="meta">Next: {view.next.sub}</p>}
        </div>
      )}
    </aside>
  );
}
