import { useEffect, useMemo, useRef } from 'react';
import { blend, nextStep, type FlowRules, type PageCtx, type PersonaRules } from '../../lib/engine';
import { updateProfile, useProfile } from '../../lib/profile';
import { track } from '../../lib/track';
import personaRules from '../../lib/rules/persona.json';
import flowRules from '../../lib/rules/flow.json';

type Default = { label: string; sub: string; href: string; eyebrow?: string };

// One next step, one rung up from where this customer is. The server renders a
// default for everyone (and for crawlers); the browser swaps in the customer's own.
// Note: the prop is `place`, not `slot`: Astro treats `slot` as a named-slot target and drops the island.
export default function NextStep({ page, fallback, place }: { page: PageCtx; fallback: Default; place: 'mid' | 'end' }) {
  const p = useProfile();
  const next = useMemo(() => {
    if (!p) return null;
    return nextStep(p, blend(p, personaRules as PersonaRules), page, flowRules as FlowRules);
  }, [p]);
  const shown = useRef<string | null>(null);

  useEffect(() => {
    if (next && shown.current !== next.rung.id) {
      shown.current = next.rung.id;
      track('next_step', { action: 'shown', id: next.rung.id, slot: place });
    }
  }, [next]);

  const show = next ? { label: next.label, sub: next.sub, href: next.href, eyebrow: next.onPage ? 'On this page' : 'Your next step' } : fallback;
  if (p && !next) return null; // everything done

  return (
    <aside className="next-step" aria-label="Your next step">
      <div>
        <p className="eyebrow">{show.eyebrow ?? 'Your next step'}</p>
        <p className="ns-label">{show.label}</p>
        <p className="ns-sub">{show.sub}</p>
      </div>
      <div className="btn-row">
        <a className="btn btn-primary" href={show.href} onClick={() => next && track('next_step', { action: 'clicked', id: next.rung.id, slot: place })}>
          {next?.onPage ? 'Show me' : 'Go'}
        </a>
        {next && (
          <button type="button" className="ns-later" onClick={() => { updateProfile((x) => { x.dismissed = [...x.dismissed, next.rung.id]; }); track('next_step', { action: 'dismissed', id: next.rung.id, slot: place }); }}>
            Not now
          </button>
        )}
      </div>
    </aside>
  );
}
