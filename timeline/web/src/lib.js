import { useEffect, useState, useCallback } from 'react';

// ---------- API ----------
async function request(method, url, body) {
  const init = { method, headers: {} };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['content-type'] = 'application/json'; }
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || data.message || `Request failed (${res.status})`), { status: res.status });
  return data;
}
export const api = {
  customers: (q = '') => request('GET', `/api/customers?q=${encodeURIComponent(q)}`),
  customer: (id) => request('GET', `/api/customers/${encodeURIComponent(id)}`),
  plan: (body) => request('POST', '/api/plan', body),
  compare: (body) => request('POST', '/api/compare', body),
  upload: (file) => { const fd = new FormData(); fd.append('file', file); return request('POST', '/api/quotes/upload', fd); },
  rulebook: () => request('GET', '/api/rulebook'),
  assumptions: () => request('GET', '/api/assumptions'),
  saveAssumptions: (values) => request('PUT', '/api/assumptions', { values }),
  resetAssumptions: () => request('POST', '/api/assumptions/reset', {}),
  plans: () => request('GET', '/api/plans'),
  savedPlan: (id) => request('GET', `/api/plans/${id}`),
  savePlan: (body) => request('POST', '/api/plans', body),
  rerunPlan: (id) => request('POST', `/api/plans/${id}/rerun`, {}),
  deletePlan: (id) => request('DELETE', `/api/plans/${id}`),
  publish: (body) => request('POST', '/api/roster/publish', body),
};

// ---------- formatting (HomeLane: no space after ₹, Indian numbering, no en/em dashes) ----------
const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayYearFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const shortFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const longFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const d = (iso) => new Date(`${String(iso).slice(0, 10)}T00:00:00Z`);
export const fmtDay = (iso) => (iso ? dayFmt.format(d(iso)).replace(',', '') : '');
export const fmtDayYear = (iso) => (iso ? dayYearFmt.format(d(iso)).replace(',', '') : '');
export const fmtShort = (iso) => (iso ? shortFmt.format(d(iso)) : '');
export const fmtLong = (iso) => (iso ? longFmt.format(d(iso)) : '');
export const daysBetween = (a, b) => Math.round((d(b) - d(a)) / 86400000);
export const addDaysIso = (iso, n) => new Date(d(iso).getTime() + n * 86400000).toISOString().slice(0, 10);

export function inr(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return '';
  return `₹${Math.round(n).toLocaleString('en-IN')}`;
}
export function inrShort(n) {
  if (!n && n !== 0) return '';
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2).replace(/\.?0+$/, '')}Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1).replace(/\.0$/, '')}L`;
  return inr(n);
}
// "A, B and C" (or "A, B, C and more") for room lists in plain-language copy.
export const joinRooms = (rooms, max = 3) => {
  const list = rooms.slice(0, max);
  const tail = rooms.length > max ? ' and more' : '';
  if (list.length <= 1) return `${list.join('')}${tail}`;
  return tail ? `${list.join(', ')}${tail}` : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
};
// "ASHA RAO" → "Asha Rao" (names print in capitals on quotes).
export const titleCase = (s) => String(s || '').toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
export const plural = (n, one, many = `${one}s`) => `${n} ${Math.abs(n) === 1 ? one : many}`;
export const SOURCE_LABEL = { tc: 'Quote T&C', oms: 'OMS template', sop: 'SOP', assumed: 'Assumed' };

// ---------- tiny hash router ----------
function parseHash() {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const [path, qs = ''] = raw.split('?');
  return { path, parts: path.split('/').filter(Boolean).map(decodeURIComponent), query: Object.fromEntries(new URLSearchParams(qs)) };
}
export function useRoute() {
  const [route, setRoute] = useState(parseHash);
  useEffect(() => {
    const on = () => { setRoute(parseHash()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
export function href(path, query) {
  const qs = query ? new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString() : '';
  return `#${path}${qs ? `?${qs}` : ''}`;
}
export const go = (path, query) => { window.location.hash = href(path, query).slice(1); };

// ---------- per-viewer preferences (localStorage, guarded) ----------
export function usePref(key, initial) {
  const [value, setValue] = useState(() => {
    try { const v = localStorage.getItem(`timeline.${key}`); return v === null ? initial : JSON.parse(v); } catch { return initial; }
  });
  const set = useCallback((v) => {
    setValue(v);
    try { localStorage.setItem(`timeline.${key}`, JSON.stringify(v)); } catch { /* storage unavailable */ }
  }, [key]);
  return [value, set];
}

// ---------- async data hook ----------
export function useAsync(fn, deps) {
  const [state, setState] = useState({ loading: true, data: null, error: null });
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn().then((data) => live && setState({ loading: false, data, error: null }))
      .catch((error) => live && setState((s) => ({ loading: false, data: s.data, error })));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

// An action that can be pending, finish with a message, or fail: the pattern behind Save, Publish and Reset.
// run(fn): fn does the work and returns the message to show (or nothing).
export function useAction() {
  const [state, setState] = useState({ busy: false, msg: null, error: null });
  const run = useCallback(async (fn) => {
    setState({ busy: true, msg: null, error: null });
    try { setState({ busy: false, msg: (await fn()) ?? null, error: null }); }
    catch (error) { setState({ busy: false, msg: null, error }); }
  }, []);
  return [state, run];
}
