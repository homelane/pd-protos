// Runs on every customer page once the browser is idle: notes the page for the persona
// blend (pages read, read to the end) and sends the funnel events. No React.
import { updateProfile } from './profile-core';
import { track } from './track';

const DEEP_KINDS = new Set(['cost', 'guide']);

export function pageView(page: { path: string; kind: string }) {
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
  onScroll();
}
