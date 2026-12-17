// One day for every app. When Roster's sandbox ledger runs, the website works on the sandbox's day, so a visit
// booked "the day after tomorrow" is the same day on every screen. Otherwise it is today. The layout reads the
// day once, before the page's scripts run (window.__SANDBOX_TODAY); the time of day stays the real one.
export function now(): Date {
  const day = typeof window !== 'undefined' ? (window as any).__SANDBOX_TODAY : null;
  const n = new Date();
  if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return n;
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, n.getHours(), n.getMinutes(), n.getSeconds());
}
