import { useEffect, useMemo, useRef, useState } from 'react';
import { LOOK } from '../lib/look';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../app';
import { useCatalogue } from '../catalogue/context';
import { api, type LibraryRow } from '../lib/api';
import { useMeta } from '../lib/meta';
import { NewSkuDialog } from './NewSkuDialog';

/** Every place in SKU Creator, the views a tab or a link hides included, with the words people look for them by. */
export const PLACES: { path: string; label: string; hint: string; words?: string }[] = [
  { path: '/', label: 'In progress', hint: 'Drafts and SKUs waiting for a check', words: 'drafts workbench queue check approve' },
  { path: '/create', label: 'Create with Claude', hint: 'Make a new SKU from a description, drawings or a spec sheet', words: 'new make chat' },
  { path: '/live', label: 'Catalogue', hint: 'Every live SKU by group, how much each is used', words: 'live skus products' },
  { path: '/shop', label: 'Storefront', hint: 'Every live SKU as a shop: photo, 3D, offer price, why it costs that', words: 'shop store browse offer price photos' },
  { path: '/styles', label: 'Styles', hint: 'Which shade goes where in a kitchen, wardrobe or TV unit', words: 'kitchen colours shades' },
  { path: '/parts', label: 'Parts', hint: 'Hardware, boards, finishes, glass, profiles', words: 'hardware hinges boards' },
  { path: '/parts?tab=shade', label: 'Core finish shades', hint: 'The Core Finish Sheet, shade by shade', words: 'laminate colours finishes' },
  { path: '/standards', label: 'Standards', hint: 'The standards on record and every live SKU against them', words: 'rules must-have' },
  { path: '/prices', label: 'Prices', hint: 'Price lists by city and date', words: 'city surcharge price list' },
  { path: '/insights', label: 'Insights', hint: 'What the system raises for the team, and the switches', words: 'flags switches' },
  { path: '/insights?tab=next', label: 'What to build next', hint: 'Ranked gaps in the catalogue', words: 'gaps next build' },
  { path: '/insights?tab=coverage', label: 'Coverage of a home', hint: 'How far the catalogue furnishes a whole home', words: 'coverage needs' },
  { path: '/live?view=check', label: 'Model check', hint: 'Every live SKU drawn: what its 3D gets wrong', words: '3d models check' },
  { path: '/live?view=feed', label: 'Catalogue feed', hint: 'The catalogue as a table', words: 'table export feed' },
  { path: '/templates', label: 'Templates (source)', hint: "The design platform's module definitions", words: 'modules nucleus' },
  { path: '/store', label: 'HomeLane Store (source)', hint: "The store's collection, where ready-made SKUs come from", words: 'store import' },
];

type Item = { key: string; group: string; label: string; hint?: string; tag?: string; words?: string; run: (alt: boolean) => void };
const RECENT = 'sku.recent';
const readRecent = (): { path: string; label: string; hint?: string }[] => { try { return JSON.parse(localStorage.getItem(RECENT) || '[]'); } catch { return []; } };
const remember = (r: { path: string; label: string; hint?: string }) => {
  try { localStorage.setItem(RECENT, JSON.stringify([r, ...readRecent().filter((x) => x.path !== r.path)].slice(0, 6))); } catch { /* private window */ }
};
const words = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean);
const matches = (q: string, ...hay: (string | undefined)[]) => { const h = hay.join(' ').toLowerCase(); return words(q).every((w) => h.includes(w)); };

/** One box for everything (⌘K, or / anywhere outside a field): jump to a page or a hidden view, open any SKU by its code
 *  or name (Alt+Enter: its card in the storefront), start a new SKU or preset, rebuild the storefront, and anything it
 *  can't find goes to Claude as a question. What you opened from here comes first next time. */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const meta = useMeta();
  const { notify, hideGone, setHideGone } = useApp();
  const { ask, open } = useCatalogue();
  const [q, setQ] = useState('');
  const [skus, setSkus] = useState<LibraryRow[] | null>(null);
  const [at, setAt] = useState(0);
  const [creating, setCreating] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  // SKUs by code or name, as you type
  useEffect(() => {
    const s = q.trim(); if (s.length < 2) { setSkus(null); return; }
    let live = true;
    // the code typed first, then codes that start with it, then the rest as the server orders them
    const u = s.toUpperCase(), rank = (r: LibraryRow) => (r.code.toUpperCase() === u ? 0 : r.code.toUpperCase().startsWith(u) ? 1 : r.code.toUpperCase().includes(u) ? 2 : 3);
    const t = setTimeout(() => { api.library({ q: s }).then((r) => { if (live) setSkus(r.filter((x) => !hideGone || x.status !== 'discontinued').map((x, i) => [x, i] as const).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([x]) => x).slice(0, 8)); }).catch(() => { if (live) setSkus([]); }); }, 160);
    return () => { live = false; clearTimeout(t); };
  }, [q, hideGone]);

  const go = (path: string, label: string, hint?: string) => { remember({ path, label, hint }); onClose(); nav(path); };
  const items = useMemo<Item[]>(() => {
    const s = q.trim(), out: Item[] = [];
    if (!s) readRecent().forEach((r) => out.push({ key: `r:${r.path}`, group: 'Recent', label: r.label, hint: r.hint, run: () => go(r.path, r.label, r.hint) }));
    (skus ?? []).forEach((r) => {
      const live = r.status === 'current' && !!r.current_version_id;
      out.push({ key: `s:${r.id}`, group: 'SKUs', label: `${r.code} · ${r.name}`, hint: r.category_name, tag: LOOK ? undefined : live ? 'Alt+Enter: storefront' : r.latest_state,
        run: (alt) => (LOOK ? (onClose(), open(`sku:${r.code}`)) : alt && live ? go(`/shop?code=${encodeURIComponent(r.code)}`, `${r.code} in the storefront`, r.name) : go(`/sku/${r.id}`, `${r.code} · ${r.name}`, r.category_name)) });
    });
    PLACES.filter((p) => !LOOK || /^\/(live|shop|styles|parts)(\?tab=(shade|handle))?$/.test(p.path)).filter((p) => !s || matches(s, p.label, p.hint, p.words)).forEach((p) => out.push({ key: `p:${p.path}`, group: 'Go to', label: p.label, hint: p.hint, run: () => go(p.path, p.label, p.hint) }));
    const acts: Item[] = [
      { key: 'a:form', group: 'Do', label: 'New SKU with a form', hint: 'Fill in its sizes, build and sources yourself', run: () => setCreating(true) },
      { key: 'a:preset', group: 'Do', label: 'Put together a preset', hint: 'Live SKUs as one unit: a TV wall, a wardrobe with a study table', run: async () => {
        const name = prompt('Name the preset, e.g. "TV wall: two TV units with a Linea panel"'); if (!name?.trim()) return;
        try { const b = await api.createPreset({ name: name.trim(), parts: [] }); onClose(); nav(`/sku/${b.sku.id}`); } catch (e) { notify((e as Error).message, 'error'); } } },
      { key: 'a:gone', group: 'Do', label: hideGone ? 'Show discontinued SKUs' : 'Hide discontinued SKUs', hint: hideGone ? 'Discontinued SKUs are hidden across SKU Creator' : 'Only what is live today, open to new designs or closed to them', words: 'live only', run: () => { setHideGone(!hideGone); onClose(); } },
      { key: 'a:rebuild', group: 'Do', label: 'Rebuild the storefront', hint: 'From the live catalogue: the cards, then the photos of what changed', run: async () => {
        try { await api.storefrontBuild(true); notify('Building the storefront: the cards first (about 15 s), then the photos of what changed.'); onClose(); nav('/shop'); } catch (e) { notify((e as Error).message, 'error'); } } },
    ];
    if (!LOOK) acts.filter((a) => !s || matches(s, a.label, a.hint, a.words)).forEach((a) => out.push(a));
    if (s && !LOOK) out.push({ key: 'a:ask', group: 'Ask', label: `Ask the catalogue: “${s}”`, hint: meta.ai.enabled ? 'Claude answers from the catalogue’s data' : 'Claude is off: the rules answer what they can',
      run: () => { onClose(); ask(s); } });
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, skus, meta.ai.enabled, hideGone]);

  useEffect(() => { setAt(0); }, [q, skus]);
  useEffect(() => { list.current?.querySelector('.cmdk-item.on')?.scrollIntoView({ block: 'nearest' }); }, [at]);
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt((i) => Math.min(items.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    else if (e.key === 'Enter') { e.preventDefault(); items[at]?.run(e.altKey); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  if (creating) return <NewSkuDialog onClose={() => { setCreating(false); onClose(); }} />;
  let last = '';
  return (
    <div className="cmdk-wrap" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="cmdk" role="dialog" aria-label="Search SKU Creator">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={key} placeholder="Find a SKU by code or name, a page, or something to do; or ask a question"
          aria-label="Search" spellCheck={false} />
        <div className="cmdk-list" ref={list} role="listbox">
          {items.map((it, i) => {
            const head = it.group !== last ? (last = it.group) : null;
            return (
              <div key={it.key}>
                {head && <div className="cmdk-group">{head}</div>}
                <div role="option" aria-selected={i === at} className={`cmdk-item ${i === at ? 'on' : ''}`} onMouseEnter={() => setAt(i)} onClick={(e) => it.run(e.altKey)}>
                  <span className="cmdk-label">{it.label}</span>
                  {it.hint && <span className="cmdk-hint">{it.hint}</span>}
                  {it.tag && <span className="cmdk-tag">{it.tag}</span>}
                </div>
              </div>
            );
          })}
          {q.trim().length >= 2 && skus === null && <div className="cmdk-group">Looking for SKUs…</div>}
        </div>
        <div className="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Alt</kbd>+<kbd>Enter</kbd> in the storefront</span><span><kbd>Esc</kbd> close</span></div>
      </div>
    </div>
  );
}
