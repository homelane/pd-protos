// client:assistant — hydrates the assistant only when it is needed, so pages ship no React
// until then: the first tap on anything that opens it ([data-assistant] or the launcher),
// a tool page on a wide screen (the directive's value is that page's tool), or a
// conversation this tab left open on a wide screen. A tap made before it is ready is kept
// in window.__hlAssistant.pending and replayed by the assistant when it mounts.
export default (load, opts) => {
  const w = window;
  const hand = (w.__hlAssistant ??= { pending: null, ready: false });
  let started = false;
  const go = async () => {
    if (started) return;
    started = true;
    // The sandbox's day for every date the assistant shows (src/lib/clock.ts). No sandbox: today.
    const day = fetch('/api/clock', { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (j && j.today) w.__SANDBOX_TODAY = j.today; })
      .catch(() => {});
    const [hydrate] = await Promise.all([load(), day]);
    await hydrate();
  };
  document.addEventListener('click', (e) => {
    if (hand.ready) return;
    const t = e.target && e.target.closest ? e.target.closest('[data-assistant],[data-assistant-launch]') : null;
    if (!t || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    hand.pending = t.hasAttribute('data-assistant-launch') ? { launcher: true } : { ...t.dataset, label: t.dataset.label || (t.textContent || '').trim() };
    go();
  }, true);
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('hl-assistant-v1') || 'null'); } catch {}
  if ((opts.value && innerWidth >= 1024 && !(saved && saved.closed)) || (saved && saved.open && innerWidth >= 768)) go();
};
