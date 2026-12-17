// What every screen shares: loading that follows every change, numbers in rupees, the panel that opens over the page,
// the note that says what just happened, the Undo button, and who is signed in with what their role may do.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { onChange, post, type Cap, type Change, type Me } from './api';
import { Icon } from './icons';

// --- who is signed in: the screens show a member only what their role may do (the server refuses the rest anyway)
const MeCtx = createContext<Me | null>(null);
export const MeProvider = MeCtx.Provider;
export function useMe() {
  const me = useContext(MeCtx);
  const can = useCallback((c: Cap) => !!me?.caps.includes(c), [me]);
  /** whether their role reaches an item's category */
  const reaches = useCallback((category: string | null | undefined) => !me?.scope.length || (!!category && me.scope.some((s) => category === s || category.startsWith(`${s}.`))), [me]);
  return { me, can, reaches };
}
/** Shown only to a role that holds the capability. */
export function Can({ cap, children, else: other = null }: { cap: Cap; children: ReactNode; else?: ReactNode }) {
  return <>{useMe().can(cap) ? children : other}</>;
}

/** Load something, and again whenever anything changes. */
export function useData<T>(load: () => Promise<T>, deps: unknown[]): { data: T | null; error: string | null; reload: () => void; loading: boolean } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [n, setN] = useState(0);
  const reload = useCallback(() => setN((x) => x + 1), []);
  useEffect(() => onChange(reload), [reload]);
  useEffect(() => {
    let live = true;
    setLoading(true);
    load().then((d) => { if (live) { setData(d); setError(null); } }).catch((e: Error) => { if (live) setError(e.message); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  return { data, error, reload, loading };
}

const INR = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const INR2 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
export const inr = (n: number | null | undefined, exact = false) => (n == null ? 'none' : `₹${(exact ? INR2 : INR).format(n)}`);
export const num = (n: number | null | undefined, d = 2) => (n == null ? 'none' : new Intl.NumberFormat('en-IN', { maximumFractionDigits: d }).format(n));
export const pct = (n: number | null | undefined) => (n == null ? 'none' : `${n > 0 ? '+' : ''}${n.toFixed(1)}%`);
export const when = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
};

// --- the note at the foot of the page
const ToastCtx = createContext<(msg: string, kind?: 'info' | 'error') => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ msg: string; kind: string; id: number } | null>(null);
  const say = useCallback((msg: string, kind: 'info' | 'error' = 'info') => {
    const id = Date.now();
    setT({ msg, kind, id });
    setTimeout(() => setT((x) => (x?.id === id ? null : x)), kind === 'error' ? 9000 : 4500);
  }, []);
  return <ToastCtx.Provider value={say}>{children}{t && <div className={`toast ${t.kind}`} role="status" onClick={() => setT(null)}>{t.msg}</div>}</ToastCtx.Provider>;
}

/** Run a write, say what happened (or why not). */
export function useAct() {
  const say = useToast();
  const [busy, setBusy] = useState(false);
  const act = useCallback(async <T,>(f: () => Promise<T>, done?: string | ((r: T) => string)): Promise<T | null> => {
    setBusy(true);
    try { const r = await f(); if (done) say(typeof done === 'function' ? done(r) : done); return r; }
    catch (e) { say((e as Error).message, 'error'); return null; }
    finally { setBusy(false); }
  }, [say]);
  return { act, busy };
}

/** The screen open now: its icon and its section's colour, for its heading (main.tsx sets it). */
export const PageCtx = createContext<{ icon: string; accent: string } | null>(null);
/** A screen's heading: its icon, its name and what it is for in one line; the rest of the line on hover (PD, 8 Nov
 *  2026: "clean out wherever there's extra text written"). */
export function PageHead({ title, line, right }: { title: string; line?: ReactNode; right?: ReactNode }) {
  const pg = useContext(PageCtx);
  const text = typeof line === 'string' ? line : null;
  const cut = text ? (/^(.{20,140}?[.:;])\s/.exec(text)?.[1] ?? text) : null;
  const short = cut ? cut.replace(/[:;]$/, '.') : null;
  return (
    <div className="pagehead">
      <div className="pagehead-main">
        {pg && <span className="pagehead-icon" style={{ background: pg.accent }}><Icon name={pg.icon} size={22} stroke={2} /></span>}
        <div className="pagehead-text"><h1>{title}</h1>{line && <p className="line" title={text && short !== text ? text : undefined}>{short ?? line}</p>}</div>
      </div>
      {right && <div className="pagehead-right">{right}</div>}
    </div>
  );
}

/** A panel over the page, from the right: the page under it stays as it was. Its actions, if it has any, stay at its
 *  foot while its body scrolls. */
export function Panel({ title, sub, onClose, children, wide, foot }: { title: ReactNode; sub?: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean; foot?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className={`panel ${wide ? 'wide' : ''}`} ref={ref} tabIndex={-1} role="dialog" aria-label={typeof title === 'string' ? title : undefined}>
        <header className="panel-head"><div><h2>{title}</h2>{sub && <div className="sub">{sub}</div>}</div><button className="icon-btn" onClick={onClose} aria-label="Close" title="Close (Esc)"><Icon name="x" size={18} stroke={2} /></button></header>
        <div className="panel-body">{children}</div>
        {foot && <footer className="panel-foot">{foot}</footer>}
      </aside>
    </div>
  );
}

export function Chip({ tone = 'plain', children, title }: { tone?: 'plain' | 'live' | 'new' | 'old' | 'warn' | 'error' | 'info'; children: ReactNode; title?: string }) {
  return <span className={`chip ${tone}`} title={title}>{children}</span>;
}

export function Stat({ label, value, sub, tone, icon, accent }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'error' | 'live' | 'warn'; icon?: string; accent?: string }) {
  return (
    <div className={`stat ${tone ?? ''} ${icon ? 'has-icon' : ''}`} style={accent ? { ['--accent' as string]: accent } : undefined}>
      {icon && <span className="stat-icon"><Icon name={icon} size={18} stroke={2} /></span>}
      <div className="stat-label">{label}</div><div className="stat-value">{value}</div>{sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

export function Field({ label, children, hint, optional, wide }: { label: string; children: ReactNode; hint?: ReactNode; optional?: boolean; wide?: boolean }) {
  return <label className={`field ${wide ? 'field-wide' : ''}`}><span className="field-label">{label}{optional && <span className="opt">optional</span>}</span>{children}{hint && <span className="field-hint">{hint}</span>}</label>;
}

/** One part of a form: its step, what it asks for in a line, and whether it is filled; its fields under it. */
export function FormSection({ n, title, line, done, children, aside }: { n: number; title: string; line?: ReactNode; done?: boolean; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className={`fs ${done ? 'done' : ''}`} data-step={n}>
      <header className="fs-head">
        <span className="fs-n">{done ? <Icon name="check" size={15} stroke={2.5} /> : n}</span>
        <div className="fs-title"><h3>{title}</h3>{line && <p>{line}</p>}</div>
        {aside && <div className="fs-aside">{aside}</div>}
      </header>
      <div className="fs-body">{children}</div>
    </section>
  );
}

/** What a change was and is, said short: a value, a tier, a version. */
export function brief(x: unknown): string {
  if (x == null) return 'none';
  if (typeof x === 'number') return num(x, 4);
  if (typeof x !== 'object') return String(x);
  const o = x as Record<string, unknown>;
  if ('value' in o) return brief(o.value);
  if ('tier' in o && Object.keys(o).length === 1) return String(o.tier);
  if ('version_id' in o) return o.version_id ? `version ${String(o.version_id).slice(0, 12)}` : 'withdrawn';
  if ('state' in o && 'row' in o) { const rest = Object.entries(o).filter(([k]) => !['row', 'state'].includes(k)); return [o.state, ...rest.map(([k, v]) => `${k} ${brief(v)}`)].join(', '); }
  if ('finishes' in o && 'action' in o) {
    const w = (o.where ?? {}) as Record<string, string[]>;
    const at = [w.categories?.join(', '), w.slots?.join(', '), w.substrates?.length ? `on ${w.substrates.join(', ')}` : '', w.items?.length ? `${w.items.length} items` : ''].filter(Boolean).join(' · ');
    return `${o.on === false ? 'off: ' : ''}${o.action === 'withhold' ? 'withholds' : 'offers'} ${(o.finishes as string[]).join(', ')}${at ? ` (${at})` : ' (everywhere)'}`;
  }
  if ('discount' in o && 'margin' in o) { const d = o.discount as { min: number; max: number }, m = o.margin as { floor: number; target: number }; return `discount ${d.min}-${d.max}%, margin ${m.floor}-${m.target}%`; }
  const s = JSON.stringify(x);
  return s.length > 80 ? `${s.slice(0, 77)}...` : s;
}

/** One side of a change, as a phrase: what the log keeps, said for the action it was. */
export function said(action: string, x: unknown): string {
  if (x == null) return '';
  const o = (typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const short = (v: unknown) => (typeof v === 'string' ? v.replace(/^ver-/, '').slice(0, 8) : String(v));
  switch (action) {
    case 'version.publish': return 'latest' in o ? `Latest was ${o.latest ?? 'none'}` : `${o.changed ?? 0} prices move`;
    case 'version.new': return 'from' in o ? `made from ${o.from}` : '';
    case 'version.drop': return Array.isArray(o.rates) ? `${(o.rates as unknown[]).length} cost rows, ${(o.policy as unknown[]).length} policy rows` : '';
    case 'version.cities': return Array.isArray(x) ? (x as string[]).map((c) => (c === '*' ? 'all India' : c)).join(', ') : '';
    case 'item.publish': case 'item.withdraw': return 'version_id' in o ? (o.version_id ? `version ${short(o.version_id)}` : 'withdrawn') : '';
    case 'item.check': return 'ok' in o ? `${o.ok ? 'passes' : 'stops it'}, ${o.settings} settings` : '';
    case 'item.propose': case 'item.approve': case 'item.refuse': case 'item.unapprove': case 'item.reopen': return 'proposal' in o ? `proposal #${o.proposal}${o.state ? `, ${o.state}` : ''}` : 'state' in o ? String(o.state) : '';
    case 'snapshot.refresh': return 'snapshot' in o ? `snapshot ${String(o.snapshot).slice(7, 15)}` : '';
    case 'set.propose': return 'items' in o ? `${o.items} items${o.skipped ? `, ${o.skipped} passed over` : ''}` : '';
    case 'set.check': return 'pass' in o ? `${o.pass} pass${o.fail ? `, ${o.fail} fail` : ''}` : '';
    case 'set.approve': return 'approved' in o ? `${o.approved} approved${(o.left_out as string[])?.length ? `, ${(o.left_out as string[]).length} left out` : ''}` : '';
    case 'set.publish': case 'set.unpublish': if (Array.isArray(o.masters)) return `${(o.masters as unknown[]).length} masters added`; if ('masters_removed' in o) return `${o.masters_removed} masters taken out`; return 'versions' in o ? `${Object.keys(o.versions as object).length} items${(o.master as { kind?: string; code?: string; state?: string } | null)?.code ? `, ${(o.master as { kind: string }).kind} ${(o.master as { code: string }).code} ${(o.master as { state: string }).state}` : ''}` : '';
    case 'cost.bulk': {
      if (!Array.isArray(o.rows)) return typeof o.rows === 'number' ? (o.rows ? `${o.rows} rates it replaced` : 'none of them held') : '';
      const rows = o.rows as { key: string; value?: number; pointed?: boolean; was?: number | null }[];
      if (rows.some((r) => r.pointed)) return `${rows.length} rates put back as they were`;
      const moved = rows.filter((r) => r.was != null).length;
      return `${rows.length} rates${moved ? `, ${moved} changed` : ', all new'}: ${rows.slice(0, 2).map((r) => `${r.key} ${r.value}`).join(', ')}${rows.length > 2 ? '...' : ''}`;
    }
    case 'policy.bulk': {
      // many policy rows of a layer at once (Nucleus's pricing): counted by what they are
      if (!Array.isArray(o.rows)) return typeof o.rows === 'number' ? (o.rows ? `${o.rows} rows it replaced` : 'none of them held') : '';
      const rows = o.rows as { key: string; row: number | null; before?: number | null; pointed?: boolean }[];
      if (rows.some((r) => r.pointed)) return `${rows.length} ${String(o.layer ?? '')} rows put back as they were`;
      const by = new Map<string, number>();
      for (const r of rows) { const k = r.key.split(':')[0]; by.set(k, (by.get(k) ?? 0) + 1); }
      return `${rows.length} ${String(o.layer ?? '')} rows: ${[...by].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${n} ${k}`).join(', ')}${by.size > 4 ? '...' : ''}`;
    }
    case 'set.refuse': case 'set.unapprove': return 'state' in o ? String(o.state) : '';
    case 'policy.rule': return 'on' in o ? `${o.on ? 'on' : 'off'}${Object.keys((o.values ?? {}) as object).length ? `, ${Object.entries(o.values as Record<string, number>).map(([k, v]) => `${k.replace(/_pct$/, '')} ${v}%`).join(', ')}` : ''}` : '';
    case 'master.import': case 'version.create': return Object.entries(o).map(([k, v]) => `${v} ${k}`).join(', ');
  }
  return brief(x);
}

/** Undo a change: it becomes a change of its own. Offered only where the role may undo it. */
export function UndoButton({ c, small }: { c: Pick<Change, 'id' | 'why_not' | 'undone_by'> & Partial<Pick<Change, 'who' | 'action'>>; small?: boolean }) {
  const { act, busy } = useAct();
  const { me, can } = useMe();
  const [sure, setSure] = useState(false);
  if (c.undone_by) return <span className="muted">undone by #{c.undone_by}</span>;
  if (c.why_not) return <span className="muted" title={c.why_not}>{small ? '' : c.why_not}</span>;
  const may = c.action?.startsWith('role.') ? can('roles.manage') : c.action?.startsWith('person.') ? can('people.manage') : can('undo.any') || (can('undo.own') && c.who === me?.name);
  if (!may) return null;
  if (!sure) return <button className={`secondary ${small ? 'sm' : ''}`} onClick={() => setSure(true)}>Undo</button>;
  return (
    <span className="confirm">
      <button className={`danger ${small ? 'sm' : ''}`} disabled={busy} onClick={() => act(() => post<{ note: string }>(`/changes/${c.id}/undo`), (r) => r.note).then(() => setSure(false))}>Undo #{c.id}</button>
      <button className={`ghost ${small ? 'sm' : ''}`} onClick={() => setSure(false)}>Keep</button>
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) { return <div className="empty">{children}</div>; }
/** Something being read: a spinner and what it is reading. */
export function Loading({ what = 'Loading' }: { what?: string }) { return <div className="loading" role="status"><span className="spinner" />{what}</div>; }
/** What went wrong: a message, or an error thrown by a read or a write. */
export function ErrorLine({ error }: { error: unknown }) {
  const said = error == null || error === '' ? null : typeof error === 'string' ? error : error instanceof Error ? error.message : String(error);
  return said ? <div className="errorline">{said}</div> : null;
}

/** A version's id, coloured by its state. */
export function VersionTag({ id, state }: { id: string; state?: string }) {
  return <a className={`vtag ${state ?? ''}`} href={`#/versions/${encodeURIComponent(id)}`}><code>{id}</code>{state && <span>{state === 'new' ? 'New' : state === 'latest' ? 'Latest' : 'Old'}</span>}</a>;
}
