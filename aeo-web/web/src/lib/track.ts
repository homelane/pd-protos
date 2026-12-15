// Events for the funnel on /internal. Stored on this Mac only; no personal data:
// a random device id, the page, what happened, the ladder rung and persona blend.
import { blend, ladder } from './engine';
import { loadProfile } from './profile-core';
import personaRules from './rules/persona.json';

const sid = () => {
  try {
    let s = sessionStorage.getItem('hl-sid');
    if (!s) { s = Math.random().toString(36).slice(2, 10); sessionStorage.setItem('hl-sid', s); }
    return s;
  } catch { return 'nosession'; }
};

export function track(event: string, data: Record<string, unknown> = {}) {
  if (typeof window === 'undefined') return;
  const p = loadProfile();
  const b = blend(p, personaRules as any);
  const body = JSON.stringify({
    at: new Date().toISOString(),
    vid: p.vid,
    sid: sid(),
    page: location.pathname,
    event,
    data,
    ladder: ladder(p),
    top: b.top,
    mix: Object.fromEntries(Object.entries(b.mix).map(([k, v]) => [k, +v.toFixed(2)])),
  });
  try {
    if (!navigator.sendBeacon?.('/api/events', new Blob([body], { type: 'application/json' }))) {
      fetch('/api/events', { method: 'POST', headers: { 'content-type': 'application/json' }, body, keepalive: true });
    }
  } catch {}
}
