// One catalogue across the app: the working every screen reads (inputs, SKUs, usage, groups, coverage, flags, switches),
// one item panel any screen opens (open('sku:B3DR'), open('hardware:hinge')), and one conversation with Claude that
// stays as you move between pages. Usage comes from the simulated book or HomeLane's own data, chosen once for all.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useApp } from '../app';
import { api, type CtlAnswer, type CtlOverview, type CtlSource, type CtlState } from '../lib/api';
import { AskPanel } from './AskPanel';
import { ItemPanel } from './ItemPanel';

export interface Turn { role: 'user' | 'assistant'; text: string; meta?: CtlAnswer }
export interface OpenOpts { check?: CtlState; tab?: string }
interface Ctx {
  source: CtlSource; setSource: (s: CtlSource) => void;
  ov: CtlOverview | null; error: string | null; reload: () => void; need: () => void;
  open: (ref: string, opts?: OpenOpts) => void;
  ask: (q: string) => void; askOpen: boolean; setAskOpen: (b: boolean) => void;
  turns: Turn[]; clear: () => void; busy: boolean;
  /** items a flag pointed at, for the catalogue or parts page to show */
  focus: { title: string; refs: Set<string> } | null; setFocus: (f: { title: string; refs: Set<string> } | null) => void;
  labelOf: (ref: string) => string;
  /** items picked to switch in one go (PD, 26 Oct 2026: "discontinue X number of items together"), on any page */
  picked: Set<string>; pick: (ref: string, on: boolean) => void; pickAll: (refs: string[]) => void; clearPicks: () => void;
}
const C = createContext<Ctx | null>(null);

export function CatalogueProvider({ children }: { children: ReactNode }) {
  const { notify } = useApp();
  const [source, setSourceState] = useState<CtlSource>(() => { try { return (localStorage.getItem('ctl.source') as CtlSource) || 'sim'; } catch { return 'sim'; } });
  const [wanted, setWanted] = useState(false);
  const [ov, setOv] = useState<CtlOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [item, setItem] = useState<{ ref: string; opts: OpenOpts; n: number } | null>(null);
  // Ask opens over the page when it is asked for, and starts closed: it never squeezes the page
  const [askOpen, setAskOpenState] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const [focus, setFocus] = useState<Ctx['focus']>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const pick = useCallback((ref: string, on: boolean) => setPicked((p) => { const n = new Set(p); if (on) n.add(ref); else n.delete(ref); return n; }), []);
  const pickAll = useCallback((refs: string[]) => setPicked((p) => new Set([...p, ...refs])), []);
  const clearPicks = useCallback(() => setPicked(new Set()), []);
  const seq = useRef(0);

  const reload = useCallback(() => {
    const n = ++seq.current;
    api.control(source).then((d) => { if (n === seq.current) { setOv(d); setError(null); } }).catch((e) => { if (n === seq.current) setError(e.message); });
  }, [source]);
  useEffect(() => { if (wanted) reload(); }, [wanted, reload]);
  const need = useCallback(() => setWanted(true), []);
  const setSource = (s: CtlSource) => { try { localStorage.setItem('ctl.source', s); } catch { /* private window */ } setOv(null); setSourceState(s); };
  const setAskOpen = (b: boolean) => { setAskOpenState(b); if (b) setWanted(true); };
  const open = useCallback((ref: string, opts: OpenOpts = {}) => { setWanted(true); setItem((it) => ({ ref, opts, n: (it?.n ?? 0) + 1 })); }, []);

  const labelOf = useCallback((ref: string) => {
    if (ref.startsWith('sku:')) return ref.slice(4);
    const i = ov?.inputs.find((x) => x.ref === ref);
    return i ? i.label.split(':').pop()!.trim() : ref.split(':')[1] ?? ref;
  }, [ov]);

  const turnsRef = useRef(turns); turnsRef.current = turns;
  const ask = useCallback(async (q: string) => {
    if (!q.trim()) return;
    setAskOpen(true);
    const next: Turn[] = [...turnsRef.current, { role: 'user', text: q.trim() }];
    setTurns(next); setBusy(true);
    try {
      const a = await api.controlAsk(next.map(({ role, text }) => ({ role, text })), source);
      setTurns([...next, { role: 'assistant', text: a.text, meta: a }]);
      if (a.proposals.length) reload();
    } catch (e) { notify((e as Error).message, 'error'); setTurns(turnsRef.current.filter((t) => t !== next[next.length - 1])); }
    setBusy(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, reload, notify]);

  const value: Ctx = { source, setSource, ov, error, reload, need, open, ask, askOpen, setAskOpen, turns, clear: () => setTurns([]), busy, focus, setFocus, labelOf, picked, pick, pickAll, clearPicks };
  return (
    <C.Provider value={value}>
      {children}
      {askOpen && <AskPanel />}
      {item && <ItemPanel key={item.n} refId={item.ref} opts={item.opts} onClose={() => setItem(null)} />}
    </C.Provider>
  );
}

/** the pages: they make room for Ask the catalogue when it is open */
export function CatalogueMain({ children }: { children: ReactNode }) {
  return <main>{children}</main>;
}

export function useCatalogue(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error('useCatalogue outside CatalogueProvider');
  return c;
}
/** the catalogue's working, loaded the first time a screen asks for it */
export function useOverview(): Ctx {
  const c = useCatalogue();
  useEffect(() => { c.need(); }, [c.need]);   // eslint-disable-line react-hooks/exhaustive-deps
  return c;
}
