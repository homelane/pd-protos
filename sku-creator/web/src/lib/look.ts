// Look only (PD, 26 Oct 2026): the page built with VITE_LOOK_ONLY=1 for colleagues at /catalogue on SpaceCraft's address.
// The catalogue, the storefront, the styles and the parts to browse, as at the last release; nothing to make, check,
// switch or ask, and no cost, margin or made-up usage on screen. The server (server/src/lookOnly.ts) holds the same line.

/** this page is the look-only one */
export const LOOK = import.meta.env.VITE_LOOK_ONLY === '1';
/** the address it is served under ('' at the root; '/catalogue' look only) */
export const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
/** a server address (/api/..., /files/..., /storefront/...) where this page is served */
export const at = (p: string) => (p.startsWith('/') && !p.startsWith(`${BASE}/`) ? `${BASE}${p}` : p);
/** the prices it shows are PD's prototype prices, as SpaceCraft's deployed build labels them */
export const PRICING_LABEL = 'PD pricing v1';
